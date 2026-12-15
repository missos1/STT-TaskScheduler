"""FastAPI backend cho Meeting Assistant.

Luong chay:
  Extension (mic rieng, PCM 16 kHz) --WS--> WAV rieng tung nguoi
  Host dong phien -> STT + LLM (pipeline.py) -> SQLite
  Side panel -> GET /summary + POST /tasks/confirm

Bam theo api_contract_and_roadmap.md cua nhom.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import secrets
import struct
import time
import wave
from datetime import datetime
from typing import Dict, Optional

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from . import calendar_sync, db, pipeline, streaming
from .config import (
    AUDIO_DIR,
    OPEN_STATUSES,
    ROLE_HOST,
    SRC_VOICE,
    STATUS_PROCESSING,
    STATUS_READY,
    STATUS_RECORDING,
    STATUS_WAITING,
    TASK_STATUS_CONFIRMED,
    TASK_STATUS_SYNCED,
)

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("meeting-assistant")

app = FastAPI(title="STT Task Scheduler")

# Side panel cua extension chay o origin chrome-extension:// nen phai mo CORS.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

SAMPLE_RATE = 16000
FRAME_HEADER = 8  # float64 timestamp ms, little-endian
TASK_ID_RE = re.compile(r"^task_(\d+)$")
MEET_CODE_RE = re.compile(r"^[a-z]{3}-[a-z]{4}-[a-z]{3}$")


def _normalize_meet_code(raw: Optional[str]) -> Optional[str]:
    code = (raw or "").strip().lower()
    if MEET_CODE_RE.match(code):
        return code
    return None

# Ket noi dang song theo phien: session_id -> user_id -> _Peer
_peers: Dict[str, Dict[str, "_Peer"]] = {}
# Cache trang thai phong trong RAM de _handle_audio khong phai query DB moi 100 ms.
_room_status: Dict[str, str] = {}
# Task nen phai duoc giu tham chieu, neu khong event loop se thu hoi.
_background: set = set()
# Hang doi cac phat ngon da cat, cho worker phien am.
_utterances: "asyncio.Queue" = asyncio.Queue()


class _Peer:
    """Mot nguoi dang ket noi trong phong: WebSocket + file WAV (mo khi bat dau ghi)."""

    def __init__(self, session, user_id: str, user_name: str = ""):
        self.session_id = session.session_id
        self.user_id = user_id
        self.user_name = user_name or user_id
        self.ws: Optional[WebSocket] = None
        self._session_epoch = _iso_to_epoch(session.created_at)
        self._first_frame_at: Optional[float] = None
        # Cắt phát ngôn ngay khi audio đang chảy để phiên âm trực tiếp.
        self._segmenter = streaming.UtteranceSegmenter(self._on_utterance)
        self.path = AUDIO_DIR / self.session_id / f"{user_id}.wav"
        self._wav: Optional[wave.Wave_write] = None

    def _ensure_wav(self) -> wave.Wave_write:
        if self._wav is None:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            wav = wave.open(str(self.path), "wb")
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(SAMPLE_RATE)
            self._wav = wav
        return self._wav

    def write(self, pcm: bytes, timestamp_ms: float) -> None:
        # Frame dau tien danh dau luc nguoi nay bat dau duoc ghi. Phai luu lai:
        # nguoi vao muon co file WAV bat dau tre hon, khong cong offset nay thi
        # moi cau cua ho se bi danh dau som hon thuc te.
        if self._first_frame_at is None:
            self._first_frame_at = time.time()
            db.set_participant_start_offset(
                self.session_id,
                self.user_id,
                max(0.0, (self._first_frame_at - self._session_epoch) * 1000),
            )
        self._ensure_wav().writeframes(pcm)
        # Mốc thời gian lấy từ chính gói tin, không dùng chung mốc frame đầu.
        self._segmenter.feed(pcm, timestamp_ms)

    def _on_utterance(self, pcm: bytes, start_ms: float, duration_ms: float) -> None:
        _utterances.put_nowait(
            (self.session_id, self.user_id, self.user_name, pcm, start_ms)
        )

    def close(self) -> None:
        # Ép cắt phần còn lại để câu cuối không bị mất.
        if self._wav is not None:
            try:
                self._segmenter.flush()
            except Exception:  # noqa: BLE001
                pass
            try:
                self._wav.close()
            except Exception:  # noqa: BLE001
                pass
            self._wav = None


def _spawn(coro) -> None:
    task = asyncio.create_task(coro)
    _background.add(task)
    task.add_done_callback(_background.discard)


async def _broadcast(session_id: str, payload: dict) -> None:
    """Gửi một message JSON tới mọi người đang trong phòng."""
    for peer in list(_peers.get(session_id, {}).values()):
        try:
            if peer.ws is not None:
                await peer.ws.send_json(payload)
        except Exception:  # noqa: BLE001
            pass


async def _transcribe_worker() -> None:
    """Phiên âm từng phát ngôn vừa cắt và đẩy phụ đề xuống client.

    Gipformer là thư viện đồng bộ nên phải chạy trong thread, nếu không sẽ
    chặn event loop và cả server đứng trong lúc phiên âm.
    """
    while True:
        session_id, user_id, user_name, pcm, start_ms = await _utterances.get()
        try:
            text = await asyncio.to_thread(pipeline.transcribe_pcm, pcm)
            if not text:
                continue

            entry = db.add_transcript_entry(
                session_id=session_id,
                user_id=user_id,
                user_name=user_name,
                timestamp_ms=start_ms,
                text=text,
                source=SRC_VOICE,
            )
            await _broadcast(
                session_id, {"type": "transcript", **_serialize_entry(entry)}
            )
        except Exception as exc:  # noqa: BLE001
            log.warning("Lỗi phiên âm trực tiếp (%s): %s", user_id, exc)
        finally:
            _utterances.task_done()


# ------------------------------------------------------------------- models
class LoginUser(BaseModel):
    user_id: str
    user_name: str
    email: str

class CreateRoomRequest(BaseModel):
    host_user_id: str
    host_name: str
    title: Optional[str] = None
    meet_code: Optional[str] = None


class JoinRoomRequest(BaseModel):
    user_id: str
    user_name: str


class StartRoomRequest(BaseModel):
    host_user_id: str
    host_token: str


class CloseRoomRequest(BaseModel):
    host_user_id: str
    host_token: str


class SetMeetCodeRequest(BaseModel):
    host_user_id: str
    host_token: str
    meet_code: str

class TaskPayload(BaseModel):
    id: str
    task_description: Optional[str] = None
    assignee: Optional[str] = None
    assignee_user_id: Optional[str] = None
    due_date_iso: Optional[str] = None
    priority: Optional[str] = None


class UpdateTaskRequest(BaseModel):
    task_description: Optional[str] = None
    assignee: Optional[str] = None
    assignee_user_id: Optional[str] = None
    due_date_iso: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None
    edit_duration_ms: Optional[int] = None


class ConfirmTasksRequest(BaseModel):
    targets: list[str] = []
    tasks: list[TaskPayload]
    google_access_token: Optional[str] = None


# ------------------------------------------------------------------ helpers
def _iso_to_epoch(iso: str) -> float:
    try:
        return datetime.fromisoformat(iso).timestamp()
    except (TypeError, ValueError):
        return time.time()


def _task_id_to_int(task_id: str) -> int:
    match = TASK_ID_RE.match(str(task_id))
    if not match:
        raise HTTPException(400, f"Task id không hợp lệ: {task_id}")
    return int(match.group(1))


def _serialize_task(task) -> dict:
    try:
        raw_source_ids = json.loads(getattr(task, "source_transcript_ids_json", "[]") or "[]")
    except (TypeError, ValueError):
        raw_source_ids = []
    source_ids = [f"seg_{tid:03d}" for tid in raw_source_ids if isinstance(tid, int)]

    return {
        # Hop dong dung id dang chuoi "task_01"; DB dung khoa so nguyen.
        "id": f"task_{task.id:02d}",
        "task_description": task.task_description,
        "assignee": task.assignee,
        "assignee_user_id": getattr(task, "assignee_user_id", None),
        "due_date_iso": task.due_date_iso,
        "priority": task.priority,
        "status": task.status,
        "confidence": getattr(task, "confidence", "medium") or "medium",
        "source_transcript_ids": source_ids,
    }


def _task_snapshot(task) -> dict:
    """Ảnh chụp các trường của task để ghi vào nhật ký trước/sau khi sửa."""
    if task is None:
        return {}
    return {
        "task_description": task.task_description,
        "assignee": task.assignee,
        "due_date_iso": task.due_date_iso,
        "priority": task.priority,
        "status": task.status,
    }


def _serialize_entry(entry) -> dict:
    return {
        "id": f"seg_{entry.id:03d}",
        "user_id": entry.user_id,
        "user_name": entry.user_name,
        "timestamp_ms": entry.timestamp_ms,
        "text": entry.text,
    }


def _serialize_participant(participant, user=None, online: bool = False) -> dict:
    return {
        "user_id": participant.user_id,
        "user_name": user.user_name if user else participant.user_id,
        "role": participant.role,
        "online": online,
    }


def _build_room_state(
    session_id: str, status_override: Optional[str] = None
) -> Optional[dict]:
    """ Tra ve trang thai phong qua websocket, hoac None neu phong khong ton tai."""
    session = db.get_session(session_id)
    if session is None:
        return None
    online_ids = set(_peers.get(session.session_id, {}).keys())
    host_user = db.get_user(session.host_user_id)
    return {
        "type": "room_state",
        "session_id": session.session_id,
        "status": status_override or session.status,
        "title": session.title,
        "meet_code": session.meet_code,
        "host_user_id": session.host_user_id,
        "host_name": host_user.user_name if host_user else session.host_user_id,
        "participants": [
            _serialize_participant(p, u, online=(p.user_id in online_ids))
            for p, u in db.get_participants(session.session_id)
        ],
    }


async def _broadcast_room_state(
    session_id: str, status_override: Optional[str] = None
) -> None:
    payload = _build_room_state(session_id, status_override=status_override)
    if payload is not None:
        await _broadcast(session_id, payload)


async def _start_room(session_id: str, host_user_id: str, host_token: str) -> str:
    """Chuyen phong tu waiting -> recording va broadcast trang thai cho moi nguoi."""
    sid = (session_id or "").strip()
    session = db.get_session(sid)
    if session is None:
        raise HTTPException(404, "Room not found")

    if (
        not host_token
        or host_user_id != session.host_user_id
        or not secrets.compare_digest(session.host_token, host_token)
    ):
        raise HTTPException(403, "Invalid host token")

    if session.status == STATUS_RECORDING:
        if session.session_id in _peers:
            _room_status[session.session_id] = STATUS_RECORDING
        return STATUS_RECORDING

    if session.status != STATUS_WAITING:
        raise HTTPException(409, f"Cannot start room in status '{session.status}'")

    db.update_session_status(session.session_id, STATUS_RECORDING)
    if session.session_id in _peers:
        _room_status[session.session_id] = STATUS_RECORDING
    log.info("Bắt đầu ghi phòng %s", session.session_id)
    await _broadcast_room_state(session.session_id)
    return STATUS_RECORDING


# --------------------------------------------------------------------- API
@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "asr": "ready" if pipeline._asr is not None else "chưa khởi tạo",
        "llm": "ready" if pipeline._llm is not None else "chưa khởi tạo",
    }

@app.post("/api/login")
def login(payload: LoginUser):
    data = {k: v.strip() for k, v in payload.model_dump().items()}
    if not all(data.values()):
        raise HTTPException(400, "user_id, user_name, and email are required")
    return db.upsert_user(**data)


@app.get("/api/users/{user_id}/rooms")
def list_user_rooms(user_id: str, limit: int = Query(20, ge=1, le=100)):
    uid = (user_id or "").strip()
    if not uid:
        raise HTTPException(400, "user_id is required")

    rows = db.get_user_sessions(uid, limit=limit)
    rooms = []
    for session, participant in rows:
        host_user = db.get_user(session.host_user_id)
        rooms.append(
            {
                "session_id": session.session_id,
                "title": session.title,
                "status": session.status,
                "role": participant.role,
                "host_name": host_user.user_name if host_user else "Chủ trì",
                "created_at": session.created_at,
            }
        )
    return {"rooms": rooms}

@app.post("/api/rooms/create", status_code=201)
def create_room(payload: CreateRoomRequest):
    host_user_id = (payload.host_user_id or "").strip()
    host_name = (payload.host_name or "").strip()
    title = (payload.title or "").strip() or None
    meet_code = _normalize_meet_code(payload.meet_code)
    if not host_user_id:
        raise HTTPException(400, "host_user_id is required")
    if not db.get_user(host_user_id):
        raise HTTPException(404, "Invalid user ID. Make sure to login first.")

    session = db.create_session(
        host_user_id=host_user_id,
        host_token=secrets.token_urlsafe(16),
        meet_code=meet_code,
        title=title,
    )

    db.upsert_participant(session.session_id, host_user_id, role=ROLE_HOST)
    log.info("Tạo phòng session %s (host %s)", session.session_id, host_name)

    return {
        "session_id": session.session_id,
        "status": session.status,
        "host_token": session.host_token,
        "host_user_id": host_user_id,
        "title": session.title,
    }


@app.get("/api/rooms/{session_id}")
def check_room(session_id: str):
    """Luôn 200 để side panel polling mà không thấy lỗi đỏ trong Console."""
    sid = (session_id or "").strip()
    session = db.get_session(sid)
    if session is None:
        return {"session_id": sid, "active": False, "status": "not_created"}

    online_ids = set(_peers.get(session.session_id, {}).keys())
    host_user = db.get_user(session.host_user_id)
    return {
        "session_id": session.session_id,
        "active": session.status in OPEN_STATUSES,
        "status": session.status,
        "title": session.title,
        "meet_code": session.meet_code,
        "host_user_id": session.host_user_id,
        "host_name": host_user.user_name if host_user else "Host",
        "participants": [
            _serialize_participant(p, u, online=(p.user_id in online_ids))
            for p, u in db.get_participants(session.session_id)
        ],
    }


@app.post("/api/rooms/{session_id}/join")
async def join_room(session_id: str, payload: JoinRoomRequest):
    sid = (session_id or "").strip()
    session = db.get_session(sid)
    if session is None:
        raise HTTPException(404, "Room not found")
    if session.status not in OPEN_STATUSES:
        raise HTTPException(409, "Room is not open")

    user_name = (payload.user_name or "").strip()
    if not user_name:
        raise HTTPException(400, "user_name is required")

    user_id = (payload.user_id or "").strip()
    if not user_id or not db.get_user(user_id):
        raise HTTPException(404, "Invalid user ID. Make sure to login first.")
    db.upsert_participant(session.session_id, user_id)
    await _broadcast_room_state(session.session_id)

    online_ids = set(_peers.get(session.session_id, {}).keys())
    return {
        "session_id": session.session_id,
        "user_id": user_id,
        "user_name": user_name,
        "status": session.status,
        "meet_code": session.meet_code,
        "participants": [
            _serialize_participant(p, u, online=(p.user_id in online_ids))
            for p, u in db.get_participants(session.session_id)
        ],
    }


@app.patch("/api/rooms/{session_id}/meet-code", status_code=200)
async def set_room_meet_code(session_id: str, payload: SetMeetCodeRequest):
    """Chủ trì gắn mã phòng Google Meet (xxx-xxxx-xxx) vào phiên để đối chiếu thành viên."""
    sid = (session_id or "").strip()
    session = db.get_session(sid)
    if session is None:
        raise HTTPException(404, "Room not found")

    if (
        not payload.host_token
        or payload.host_user_id != session.host_user_id
        or not secrets.compare_digest(session.host_token, payload.host_token)
    ):
        raise HTTPException(403, "Invalid host token")

    code = _normalize_meet_code(payload.meet_code)
    if not code:
        raise HTTPException(400, "Invalid Google Meet code")

    db.update_session_meet_code(session.session_id, code)

    # Ngắt các thành viên đã lỡ kết nối từ phòng Google Meet khác.
    for uid, peer in list(_peers.get(session.session_id, {}).items()):
        if uid == session.host_user_id:
            continue
        if getattr(peer, "meet_code", None) != code and peer.ws is not None:
            try:
                await peer.ws.send_json(
                    {
                        "type": "error",
                        "code": "meet_code_mismatch",
                        "expected_meet_code": code,
                        "message": "Bạn đang không ở đúng phòng Google Meet của chủ trì.",
                    }
                )
                await peer.ws.close(code=4005)
            except Exception:  # noqa: BLE001
                pass

    await _broadcast_room_state(session.session_id)
    log.info("Gắn mã Google Meet %s cho phiên %s", code, session.session_id)
    return {"session_id": session.session_id, "meet_code": code}


@app.post("/api/rooms/{session_id}/start", status_code=200)
async def start_room(session_id: str, payload: StartRoomRequest):
    status = await _start_room(session_id, payload.host_user_id, payload.host_token)
    return {"session_id": (session_id or "").strip(), "status": status}


@app.post("/api/rooms/{session_id}/close", status_code=200)
async def close_room(session_id: str, payload: CloseRoomRequest):
    sid = (session_id or "").strip()
    session = db.get_session(sid)
    if session is None:
        raise HTTPException(404, "Room not found")

    if (
        not payload.host_token
        or payload.host_user_id != session.host_user_id
        or not secrets.compare_digest(session.host_token, payload.host_token)
    ):
        raise HTTPException(403, "Invalid host token")

    if session.status not in OPEN_STATUSES:
        raise HTTPException(409, "Room is already closed")

    if session.status == STATUS_WAITING:
        _room_status.pop(session.session_id, None)
        await _close_peers(session.session_id, "deleted")
        db.delete_session(session.session_id)
        log.info("Đã xóa phòng chờ %s (đóng trước khi ghi âm)", session.session_id)
        return {"session_id": session.session_id, "status": "deleted"}

    _room_status[session.session_id] = STATUS_PROCESSING
    db.update_session_status(session.session_id, STATUS_PROCESSING)
    # Mốc bắt đầu xử lý — dùng để tính độ trễ đóng phòng -> có biên bản.
    db.mark_session_closed(session.session_id)

    # Đóng kết nối sẽ ép cắt phần audio còn lại; chờ worker phiên âm xong
    # những câu cuối rồi mới chạy pipeline, nếu không biên bản có thể thiếu
    # câu nói cuối cùng của mỗi người.
    await _close_peers(session.session_id, STATUS_PROCESSING)
    _room_status.pop(session.session_id, None)
    if not _utterances.empty():
        try:
            await asyncio.wait_for(_utterances.join(), timeout=20)
        except asyncio.TimeoutError:
            log.warning("Hết thời gian chờ phiên âm trực tiếp cho %s", session.session_id)
    log.info("Đóng phòng %s, bắt đầu tổng hợp", session.session_id)

    # Pipeline chay o thread rieng: model STT/LLM la thu vien dong bo, chay
    # trong event loop se chan toan bo server.
    _spawn(asyncio.to_thread(_run_pipeline, session.session_id))

    return {"session_id": session.session_id, "status": STATUS_PROCESSING}


def _run_pipeline(session_id: str) -> None:
    try:
        pipeline.process_session(session_id)
    except Exception as exc:  # noqa: BLE001
        log.exception("Pipeline loi cho phien %s: %s", session_id, exc)
        db.save_summary_and_tasks(
            session_id, f"Không tổng hợp được biên bản: {exc}", [], []
        )


@app.get("/api/rooms/{session_id}/transcript")
def get_transcript(session_id: str):
    sid = (session_id or "").strip()
    session = db.get_session(sid)
    if session is None:
        raise HTTPException(404, "Room not found")

    entries = db.get_transcript(session.session_id)
    return {
        "session_id": session.session_id,
        "status": session.status,
        "transcript": [_serialize_entry(entry) for entry in entries],
    }


@app.get("/api/rooms/{session_id}/summary")
def get_summary(session_id: str):
    sid = (session_id or "").strip()
    session = db.get_session(sid)
    if session is None:
        raise HTTPException(404, "Room not found")

    if session.status != STATUS_READY:
        # Side panel dua vao status nay de biet con phai hoi tiep hay khong.
        return {
            "session_id": session.session_id,
            "title": session.title,
            "status": session.status,
            "summary": None,
            "decisions": [],
            "tasks": [],
        }

    # Ghi moc người dùng bắt đầu duyệt, để tính thời gian kiểm tra task
    # (mục 8.2 của kế hoạch). Chỉ ghi một lần cho mỗi phiên.
    if not any(event.action == "review_started" for event in db.get_task_events(session.session_id)):
        db.log_task_event(session.session_id, "review_started")

    return {
        "session_id": session.session_id,
        "title": session.title,
        "status": STATUS_READY,
        "meeting_time_iso": session.created_at,
        "summary": session.summary or "",
        "decisions": _load_decisions(session.decisions_json),
        "tasks": [_serialize_task(task) for task in db.get_tasks(session.session_id)],
        "participants": [
            {
                "user_id": p.user_id,
                "user_name": (u.user_name if u else None) or p.user_id,
                "email": (u.email if u else None),
            }
            for p, u in db.get_participants(session.session_id)
        ],
    }


def _load_decisions(raw: str) -> list[str]:
    try:
        value = json.loads(raw or "[]")
        return value if isinstance(value, list) else []
    except ValueError:
        return []


@app.patch("/api/rooms/{session_id}/tasks/{task_id}")
def patch_task(session_id: str, task_id: str, payload: UpdateTaskRequest):
    sid = (session_id or "").strip()
    session = db.get_session(sid)
    if session is None:
        raise HTTPException(404, "Room not found")

    tid = _task_id_to_int(task_id)
    fields = payload.model_dump(exclude_unset=True)
    edit_duration_ms = fields.pop("edit_duration_ms", None)

    if "task_description" in fields:
        desc = (fields["task_description"] or "").strip()
        if not desc:
            raise HTTPException(400, "task_description cannot be empty")
        fields["task_description"] = desc

    if "priority" in fields:
        if fields["priority"] not in ("low", "medium", "high"):
            raise HTTPException(400, "Invalid priority")

    if "status" in fields:
        if fields["status"] not in ("draft", "rejected", TASK_STATUS_CONFIRMED, TASK_STATUS_SYNCED):
            raise HTTPException(400, "Invalid status")

    if "assignee" in fields and "assignee_user_id" not in fields:
        fields["assignee_user_id"] = db.resolve_assignee_user_id(
            session.session_id, fields["assignee"]
        )

    previous = db.get_task(tid)
    updated = db.update_task(tid, session_id=session.session_id, **fields)
    if updated is None:
        raise HTTPException(404, "Task not found")

    # Phân biệt sửa nội dung thật ("edit") với chỉ đổi trạng thái duyệt ("confirm" / "reject")
    # để không làm sai lệch correction_rate.
    content_fields = ("task_description", "assignee", "due_date_iso", "priority")
    prev_snap = _task_snapshot(previous)
    after_snap = _task_snapshot(updated)
    content_changed = any(prev_snap.get(k) != after_snap.get(k) for k in content_fields)

    if content_changed:
        if isinstance(edit_duration_ms, int) and edit_duration_ms >= 0:
            after_snap["edit_duration_ms"] = edit_duration_ms
        db.log_task_event(
            session.session_id,
            "edit",
            task_id=tid,
            before=prev_snap,
            after=after_snap,
        )
    elif updated.status == TASK_STATUS_CONFIRMED and prev_snap.get("status") != TASK_STATUS_CONFIRMED:
        db.log_task_event(
            session.session_id,
            "confirm",
            task_id=tid,
            before=prev_snap,
            after=after_snap,
        )
    elif updated.status == "rejected" and prev_snap.get("status") != "rejected":
        db.log_task_event(
            session.session_id,
            "reject",
            task_id=tid,
            before=prev_snap,
            after=after_snap,
        )
    elif updated.status == "draft" and prev_snap.get("status") in (TASK_STATUS_CONFIRMED, "rejected"):
        db.log_task_event(
            session.session_id,
            "undo",
            task_id=tid,
            before=prev_snap,
            after=after_snap,
        )

    return _serialize_task(updated)


@app.get("/api/rooms/{session_id}/metrics")
def get_room_metrics(session_id: str):
    """Tổng hợp chỉ số HCI (Confirm/Edit/Reject/Undo, thời gian sửa, correction rate)."""
    sid = (session_id or "").strip()
    if db.get_session(sid) is None:
        raise HTTPException(404, "Room not found")

    tasks = db.get_tasks(sid)
    events = db.get_task_events(sid)
    metric = db.get_session_metric(sid)

    action_counts: dict[str, int] = {}
    edit_durations_ms: list[int] = []
    edited_task_ids: set[int] = set()
    rejected_task_ids: set[int] = set()

    for ev in events:
        action_counts[ev.action] = action_counts.get(ev.action, 0) + 1
        if ev.action == "edit":
            if ev.task_id is not None:
                edited_task_ids.add(ev.task_id)
            try:
                after_data = json.loads(ev.after_json or "{}")
                dur = after_data.get("edit_duration_ms")
                if isinstance(dur, int) and dur >= 0:
                    edit_durations_ms.append(dur)
            except ValueError:
                pass
        elif ev.action == "reject" and ev.task_id is not None:
            rejected_task_ids.add(ev.task_id)

    review_started_at = next((ev.at for ev in events if ev.action == "review_started"), None)
    last_action_at = next(
        (ev.at for ev in reversed(events) if ev.action in ("confirm", "edit", "reject")),
        None,
    )
    review_duration_sec = None
    if review_started_at and last_action_at:
        try:
            review_duration_sec = round(
                max(
                    0.0,
                    datetime.fromisoformat(last_action_at).timestamp()
                    - datetime.fromisoformat(review_started_at).timestamp(),
                ),
                2,
            )
        except ValueError:
            pass

    total_tasks = len(tasks)
    corrected_ids = edited_task_ids | rejected_task_ids
    correction_rate = round(len(corrected_ids) / total_tasks, 4) if total_tasks else 0.0
    avg_edit_ms = (
        round(sum(edit_durations_ms) / len(edit_durations_ms))
        if edit_durations_ms
        else None
    )

    return {
        "session_id": sid,
        "total_tasks": total_tasks,
        "action_counts": action_counts,
        "edited_task_count": len(edited_task_ids),
        "rejected_task_count": len(rejected_task_ids),
        "correction_rate": correction_rate,
        "avg_edit_duration_ms": avg_edit_ms,
        "edit_durations_ms": edit_durations_ms,
        "review_duration_sec": review_duration_sec,
        "stt_ms": metric.stt_ms if metric else None,
        "llm_ms": metric.llm_ms if metric else None,
    }


@app.post("/api/rooms/{session_id}/tasks/confirm")
def confirm_tasks(session_id: str, payload: ConfirmTasksRequest):
    sid = (session_id or "").strip()
    session = db.get_session(sid)
    if session is None:
        raise HTTPException(404, "Room not found")

    results: list[dict] = []
    confirmed = 0
    synced = 0

    for incoming in payload.tasks:
        task_id = _task_id_to_int(incoming.id)
        fields = incoming.model_dump(exclude_unset=True, exclude={"id"})

        for required in ("task_description", "priority"):
            if fields.get(required) is None:
                fields.pop(required, None)

        previous = db.get_task(task_id)
        if "assignee" in fields and "assignee_user_id" not in fields:
            fields["assignee_user_id"] = db.resolve_assignee_user_id(
                session.session_id, fields["assignee"]
            )
        updated = db.update_task(
            task_id,
            session_id=session.session_id,
            **fields,
            status=TASK_STATUS_CONFIRMED,
        )
        if updated is None:
            results.append({"task_id": incoming.id, "target": None, "status": "not_found"})
            continue

        # Ghi nhật ký: nếu người dùng sửa trường nào trước khi duyệt thì phải
        # thấy được, để tính correction rate chứ không chỉ lưu trạng thái cuối.
        db.log_task_event(
            session.session_id,
            "confirm",
            task_id=task_id,
            before=_task_snapshot(previous),
            after=_task_snapshot(updated),
        )

        confirmed += 1
        if not payload.targets:
            results.append({"task_id": incoming.id, "target": None, "status": TASK_STATUS_CONFIRMED})
            continue

        task_synced = False
        for target in payload.targets:
            if target == "google_calendar":
                token = (payload.google_access_token or "").strip()
                if not token:
                    results.append(
                        {
                            "task_id": incoming.id,
                            "target": target,
                            "status": "missing_token",
                            "error": "Thiếu Google access token",
                        }
                    )
                    continue

                assignee_email = db.get_assignee_email(session.session_id, updated)
                cal_res = calendar_sync.create_google_calendar_event(
                    token,
                    updated,
                    session_title=session.title,
                    assignee_email=assignee_email,
                )
                if cal_res["status"] == TASK_STATUS_SYNCED:
                    task_synced = True
                    results.append(
                        {
                            "task_id": incoming.id,
                            "target": target,
                            "status": TASK_STATUS_SYNCED,
                            "event_id": cal_res.get("event_id"),
                            "event_link": cal_res.get("event_link"),
                            "invited_email": cal_res.get("invited_email"),
                        }
                    )
                else:
                    results.append(
                        {
                            "task_id": incoming.id,
                            "target": target,
                            "status": cal_res["status"],
                            "error": cal_res.get("error"),
                        }
                    )
            else:
                # Chua tich hop dich vu ngoai — bao ro la chua cau hinh thay vi
                # tra ve "synced" gia tao.
                results.append(
                    {"task_id": incoming.id, "target": target, "status": "not_configured"}
                )

        if task_synced:
            db.update_task(task_id, session_id=session.session_id, status=TASK_STATUS_SYNCED)
            synced += 1

    return {
        "session_id": session.session_id,
        "confirmed_count": confirmed,
        "synced_count": synced if payload.targets else confirmed,
        "results": results,
    }


# ----------------------------------------------------------------- WebSocket
@app.websocket("/ws/meet/{session_id}")
async def ws_meet(
    websocket: WebSocket,
    session_id: str,
    user_id: str = Query("", alias="user_id"),
    user_name: str = Query("", alias="user_name"),
    meet_code: str = Query("", alias="meet_code"),
):
    sid = (session_id or "").strip()
    user_id = (user_id or "").strip()
    user_name = (user_name or "").strip() or user_id
    client_meet_code = _normalize_meet_code(meet_code)

    await websocket.accept()

    session = db.get_session(sid)
    if session is None:
        await websocket.send_json({"type": "error", "code": "not_found", "message": "Room not found"})
        await websocket.close(code=4004)
        return

    if session.status not in OPEN_STATUSES:
        state = _build_room_state(session.session_id)
        if state is not None:
            await websocket.send_json(state)
        await websocket.send_json(
            {"type": "error", "code": "room_closed", "message": f"Room is {session.status}"}
        )
        await websocket.close(code=4001)
        return

    if not user_id or not db.get_user(user_id):
        await websocket.send_json(
            {"type": "error", "code": "invalid_user", "message": "Invalid user ID. Make sure to login first."}
        )
        await websocket.close(code=4003)
        return

    session_meet_code = _normalize_meet_code(session.meet_code)
    if session_meet_code and client_meet_code != session_meet_code:
        await websocket.send_json(
            {
                "type": "error",
                "code": "meet_code_mismatch",
                "expected_meet_code": session_meet_code,
                "message": "Bạn đang không ở đúng phòng Google Meet của chủ trì.",
            }
        )
        await websocket.close(code=4005)
        return

    db.upsert_participant(session.session_id, user_id)

    bucket = _peers.setdefault(session.session_id, {})
    prev_peer = bucket.get(user_id)
    if prev_peer is not None and prev_peer.ws is not None:
        try:
            await prev_peer.ws.close(code=4002, reason="Replaced by new connection")
        except Exception:  # noqa: BLE001
            pass

    peer = _Peer(session, user_id, user_name)
    peer.meet_code = client_meet_code
    peer.ws = websocket
    bucket[user_id] = peer
    _room_status[session.session_id] = session.status
    log.info("Kết nối WS: %s (%s) vào %s [%s]", user_name, user_id, session.session_id, session.status)

    await _broadcast_room_state(session.session_id)

    if session.status == STATUS_RECORDING:
        entries = db.get_transcript(session.session_id)
        if entries:
            await websocket.send_json(
                {
                    "type": "transcript_history",
                    "entries": [_serialize_entry(e) for e in entries],
                }
            )

    try:
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                break

            data = message.get("bytes")
            if data:
                if _room_status.get(session.session_id) == STATUS_RECORDING:
                    _handle_audio(peer, data)
                continue

            text = message.get("text")
            if not text:
                continue
            try:
                payload = json.loads(text)
            except ValueError:
                continue

            msg_type = payload.get("type")
            if msg_type == "sync":
                await websocket.send_json(
                    {
                        "type": "sync_ack",
                        "client_time_ms": payload.get("client_time_ms"),
                        "server_time_ms": time.time() * 1000,
                    }
                )
            elif msg_type == "start_recording":
                try:
                    await _start_room(
                        session.session_id,
                        user_id,
                        payload.get("host_token") or "",
                    )
                except HTTPException as exc:
                    await websocket.send_json({"type": "error", "message": exc.detail})
            elif msg_type == "flush":
                peer._segmenter.flush()
            elif msg_type in ("stop", "leave"):
                break
    except WebSocketDisconnect:
        pass
    except Exception as exc:  # noqa: BLE001
        log.warning("WebSocket loi (%s): %s", user_id, exc)
    finally:
        peer.close()
        cur_bucket = _peers.get(session.session_id)
        if cur_bucket and cur_bucket.get(user_id) is peer:
            cur_bucket.pop(user_id, None)
            if not cur_bucket:
                _peers.pop(session.session_id, None)
                _room_status.pop(session.session_id, None)
        log.info("Ngắt WS: %s", user_name)
        if _room_status.get(session.session_id) in OPEN_STATUSES:
            await _broadcast_room_state(session.session_id)


def _handle_audio(peer: _Peer, data: bytes) -> None:
    """Khung tin theo hop dong 4.3: 8 byte float64 + Int16 PCM."""
    if len(data) <= FRAME_HEADER:
        return
    (timestamp_ms,) = struct.unpack("<d", data[:FRAME_HEADER])
    pcm = data[FRAME_HEADER:]
    if pcm:
        peer.write(pcm, timestamp_ms)


async def _close_peers(session_id: str, final_status: str) -> None:
    state = _build_room_state(session_id, status_override=final_status)
    for peer in list(_peers.get(session_id, {}).values()):
        try:
            if peer.ws is not None:
                if state is not None:
                    await peer.ws.send_json(state)
                await peer.ws.send_json(
                    {"type": "room_closed", "session_id": session_id, "status": final_status}
                )
                await peer.ws.close(code=4000)
        except Exception:  # noqa: BLE001
            pass
        peer.close()
    _peers.pop(session_id, None)


@app.on_event("startup")
async def on_startup() -> None:
    db.init_db()
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    _spawn(_transcribe_worker())
    _spawn(asyncio.to_thread(pipeline.get_asr))
    pending = db.get_sessions_by_status(STATUS_PROCESSING)
    for session in pending:
        log.info("Khôi phục pipeline cho phiên đang processing: %s", session.session_id)
        _spawn(asyncio.to_thread(_run_pipeline, session.session_id))
    log.info("DB sẵn sàng, audio lưu tại %s", AUDIO_DIR)
