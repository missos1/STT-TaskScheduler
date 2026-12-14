"""End-to-end backend test & demo seed script.

Chay:
    python -m backend.scripts.test_backend_flow
    python -m backend.scripts.test_backend_flow --reset-db
    python -m backend.scripts.test_backend_flow --google-token <OAUTH_ACCESS_TOKEN>

Mac dinh KHONG goi Google Calendar that (chi in payload se gui len Google Calendar).
"""

from __future__ import annotations

import argparse
import json
import time
from datetime import datetime, timedelta, timezone

from backend.src import calendar_sync, db, main as api
from backend.src.LLM_Wrapper.llm_wrapper import LLMWrapper
from backend.src.config import DB_PATH, ROLE_HOST, ROLE_PARTICIPANT, SRC_VOICE

VN_TZ = timezone(timedelta(hours=7))


def seed_demo_meeting() -> tuple[str, list[db.TranscriptEntry]]:
    """Tao 1 phien hop gia lap co participants (kem email) va transcript tieng Viet."""
    users = [
        ("u_alice", "Nguyễn Lan Anh", "lananh.demo@example.com", ROLE_HOST),
        ("u_minh", "Trần Minh Anh", "minhanh.demo@example.com", ROLE_PARTICIPANT),
        ("u_hung", "Lê Văn Hùng", "hung.demo@example.com", ROLE_PARTICIPANT),
    ]
    for uid, name, email, _role in users:
        db.upsert_user(user_id=uid, user_name=name, email=email)

    session = db.create_session(
        host_user_id="u_alice",
        host_token="test-host-token",
        meet_code="demo-hci-test",
        title="Họp chốt tính năng demo HCI tuần 12",
    )
    for uid, _name, _email, role in users:
        db.upsert_participant(session.session_id, uid, role=role)

    base_ms = datetime.now(VN_TZ).timestamp() * 1000
    utterances = [
        ("u_alice", "Nguyễn Lan Anh", 0, "Chào mọi người, hôm nay mình chốt tiến độ bản demo môn Tương tác người máy nhé."),
        ("u_alice", "Nguyễn Lan Anh", 6000, "Mình thống nhất giữ luồng ghi âm, tóm tắt, trích xuất task và đồng bộ Google Calendar."),
        ("u_minh", "Trần Minh Anh", 14000, "Ok, chiều mai trước 5 giờ mình sẽ hoàn thiện giao diện phần cảnh báo quyền riêng tư và gửi lên Figma."),
        ("u_alice", "Nguyễn Lan Anh", 23000, "Còn Hùng lo giúp mình phần test API kết nối WebSocket trước thứ Sáu tuần này nha."),
        ("u_hung", "Lê Văn Hùng", 30000, "Được rồi, để thứ Sáu 3 giờ chiều mình gửi kết quả test lên nhóm."),
        ("u_minh", "Trần Minh Anh", 39000, "À chắc cũng nên chuẩn bị thêm form khảo sát SUS với 5 người dùng, mà chưa biết ai làm phần đó."),
    ]

    entries: list[db.TranscriptEntry] = []
    for uid, name, offset_ms, text in utterances:
        entry = db.add_transcript_entry(
            session_id=session.session_id,
            user_id=uid,
            user_name=name,
            timestamp_ms=base_ms + offset_ms,
            text=text,
            source=SRC_VOICE,
        )
        entries.append(entry)

    return session.session_id, entries


def main() -> None:
    parser = argparse.ArgumentParser(description="Test backend flow (LLM -> DB -> API -> Calendar dry-run)")
    parser.add_argument(
        "--reset-db",
        action="store_true",
        help="Xoa backend/database/meeting.db cu truoc khi chay (can thiet neu schema cu thieu cot moi).",
    )
    parser.add_argument(
        "--google-token",
        default="",
        help="(Tuy chon) OAuth access token de test tao su kien Google Calendar that.",
    )
    args = parser.parse_args()

    if args.reset_db and DB_PATH.exists():
        DB_PATH.unlink()
        print(f"[INFO] Đã xóa DB cũ: {DB_PATH}")

    db.init_db()

    # 1. Seed session + transcript
    session_id, entries = seed_demo_meeting()
    session = db.get_session(session_id)
    print(f"\n=== 1. SEEDED SESSION ===")
    print(f"session_id : {session_id}")
    print(f"entries    : {len(entries)} câu thoại (IDs: {[e.id for e in entries]})")

    # 2. Run LLM
    print(f"\n=== 2. CALLING LLM ===")
    t0 = time.perf_counter()
    llm = LLMWrapper()
    print(f"model      : {llm.model}")
    analysis = llm.analyze_meeting(entries, meeting_time_iso=session.created_at)
    elapsed = time.perf_counter() - t0
    print(f"elapsed    : {elapsed:.2f}s")
    print(f"summary    :\n{analysis.summary}")
    print(f"decisions  : {analysis.decisions}")
    print(f"tasks      : {len(analysis.tasks)}")

    # 3. Save to DB
    tasks_dicts = [t.model_dump() for t in analysis.tasks]
    db.save_summary_and_tasks(session_id, analysis.summary, analysis.decisions, tasks_dicts)

    # 4. Verify FastAPI endpoint handlers directly (no httpx dependency needed)
    print(f"\n=== 3. VERIFY API HANDLERS ===")
    summary_data = api.get_summary(session_id)
    print(f"GET /summary    -> OK | tasks={len(summary_data['tasks'])} | participants={len(summary_data['participants'])}")

    transcript_data = api.get_transcript(session_id)
    transcript_ids = {item["id"] for item in transcript_data["transcript"]}
    print(f"GET /transcript -> OK | items={len(transcript_ids)}")

    for t in summary_data["tasks"]:
        valid_refs = all(sid in transcript_ids for sid in t["source_transcript_ids"])
        print(
            f"  - {t['id']} | assignee={t['assignee']!r} (uid={t['assignee_user_id']}) "
            f"| due={t['due_date_iso']} | conf={t['confidence']} "
            f"| sources={t['source_transcript_ids']} (valid={valid_refs})"
        )

    # 5. Test PATCH /tasks/{task_id} on the first task (if any)
    if summary_data["tasks"]:
        first_task = summary_data["tasks"][0]
        patched = api.patch_task(
            session_id,
            first_task["id"],
            api.UpdateTaskRequest(priority="high", status="confirmed"),
        )
        print(
            f"\nPATCH /tasks/{first_task['id']} -> OK | "
            f"priority={patched['priority']}, status={patched['status']}"
        )

    # 6. Google Calendar preview (default dry-run) or live confirm
    print(f"\n=== 4. GOOGLE CALENDAR PAYLOAD PREVIEW (DRY-RUN) ===")
    saved_tasks = db.get_tasks(session_id)
    for task in saved_tasks:
        email = db.get_assignee_email(session_id, task)
        event_body = calendar_sync.build_calendar_event(
            task, session_title=session.title, assignee_email=email
        )
        print(f"Task #{task.id} -> invite={email!r}:")
        print(json.dumps(event_body, ensure_ascii=False, indent=2))

    if args.google_token and summary_data["tasks"]:
        print(f"\n=== 5. LIVE GOOGLE CALENDAR SYNC ===")
        confirm_res = api.confirm_tasks(
            session_id,
            api.ConfirmTasksRequest(
                targets=["google_calendar"],
                google_access_token=args.google_token,
                tasks=[
                    api.TaskPayload(
                        id=t["id"],
                        task_description=t["task_description"],
                        assignee=t["assignee"],
                        assignee_user_id=t["assignee_user_id"],
                        due_date_iso=t["due_date_iso"],
                        priority=t["priority"],
                    )
                    for t in summary_data["tasks"]
                ],
            ),
        )
        print(json.dumps(confirm_res, ensure_ascii=False, indent=2))

    print(f"\n[DONE] Bạn có thể mở session_id này trên FE để xem thử: {session_id}")


if __name__ == "__main__":
    main()
