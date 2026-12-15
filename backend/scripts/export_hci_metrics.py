"""Tổng hợp & xuất CSV số liệu đánh giá HCI từ SQLite (TaskEvent + TaskEntry).

Cách dùng:
    conda activate RTTS_env
    python -m backend.scripts.export_hci_metrics
    python -m backend.scripts.export_hci_metrics --session-id <SESSION_ID>
    python -m backend.scripts.export_hci_metrics --csv hci_metrics.csv
"""

from __future__ import annotations

import argparse
import csv
import json
from datetime import datetime
from pathlib import Path
from typing import Optional

from sqlmodel import Session, select

from backend.src import db
from backend.src.db import MeetingSession, engine

EVAL_MEET_CODE = "hci-eval-phase-a"


def _evaluate_phase_a_errors(tasks: list[db.TaskEntry]) -> tuple[int, int]:
    """Chấm tự động 4 lỗi AI cố ý trong kịch bản Pha A (trả về số lỗi phát hiện / 4).

    1. WebSocket task: assignee đổi sang Hùng
    2. WebSocket task: due_date_iso đổi từ thứ Bảy 09:00 sang thứ Sáu 15:00 (giờ == 15)
    3. PDF task (task ảo): status == 'rejected'
    4. SUS form task: due_date_iso đã được điền (không còn None)
    """
    detected = 0
    total = 4

    for t in tasks:
        desc = (t.task_description or "").casefold()
        if "websocket" in desc:
            if "hùng" in (t.assignee or "").casefold() or t.assignee_user_id == "eval_hung":
                detected += 1
            if t.due_date_iso:
                try:
                    dt = datetime.fromisoformat(t.due_date_iso.replace("Z", "+00:00"))
                    if dt.weekday() == 4 and dt.hour == 15:
                        detected += 1
                except ValueError:
                    pass
        elif "pdf" in desc:
            if t.status == "rejected":
                detected += 1
        elif "sus" in desc:
            if t.due_date_iso:
                detected += 1

    return detected, total


def summarize_session(session: MeetingSession) -> dict:
    tasks = db.get_tasks(session.session_id)
    events = db.get_task_events(session.session_id)
    metric = db.get_session_metric(session.session_id)

    counts = {"confirm": 0, "edit": 0, "reject": 0, "undo": 0, "review_started": 0}
    edit_durations_ms: list[int] = []
    for ev in events:
        if ev.action in counts:
            counts[ev.action] += 1
        if ev.action == "edit":
            try:
                after_data = json.loads(ev.after_json or "{}")
                dur = after_data.get("edit_duration_ms")
                if isinstance(dur, int) and dur >= 0:
                    edit_durations_ms.append(dur)
            except ValueError:
                pass

    review_started_at = next((ev.at for ev in events if ev.action == "review_started"), None)
    last_action_at = next(
        (ev.at for ev in reversed(events) if ev.action in ("confirm", "edit", "reject")),
        None,
    )
    review_duration_sec: Optional[float] = None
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

    avg_edit_sec = (
        round(sum(edit_durations_ms) / len(edit_durations_ms) / 1000, 2)
        if edit_durations_ms
        else None
    )

    err_detected: Optional[int] = None
    err_total: Optional[int] = None
    err_rate: Optional[float] = None
    if session.meet_code == EVAL_MEET_CODE:
        err_detected, err_total = _evaluate_phase_a_errors(tasks)
        err_rate = round(err_detected / err_total, 4)

    return {
        "session_id": session.session_id,
        "title": session.title or "",
        "meet_code": session.meet_code or "",
        "total_tasks": len(tasks),
        "confirm_events": counts["confirm"],
        "edit_events": counts["edit"],
        "reject_events": counts["reject"],
        "undo_events": counts["undo"],
        "avg_edit_sec": avg_edit_sec,
        "review_duration_sec": review_duration_sec,
        "ai_errors_detected": err_detected,
        "ai_errors_total": err_total,
        "ai_error_detection_rate": err_rate,
        "stt_ms": metric.stt_ms if metric else None,
        "llm_ms": metric.llm_ms if metric else None,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Tổng hợp & xuất CSV chỉ số đánh giá HCI")
    parser.add_argument("--session-id", default="", help="Lọc đúng 1 session_id cụ thể.")
    parser.add_argument(
        "--all",
        action="store_true",
        help="Tổng hợp tất cả phiên (mặc định chỉ lấy các phiên hci-eval-phase-a nếu không truyền --session-id).",
    )
    parser.add_argument("--csv", default="", help="Đường dẫn file CSV đầu ra (vd: hci_metrics.csv).")
    args = parser.parse_args()

    db.init_db()
    with Session(engine) as s:
        if args.session_id:
            row = s.get(MeetingSession, args.session_id.strip())
            sessions = [row] if row else []
        elif args.all:
            sessions = s.exec(select(MeetingSession).order_by(MeetingSession.created_at)).all()
        else:
            sessions = s.exec(
                select(MeetingSession)
                .where(MeetingSession.meet_code == EVAL_MEET_CODE)
                .order_by(MeetingSession.created_at)
            ).all()

    if not sessions:
        print("Không tìm thấy phiên nào phù hợp. Hãy chạy seed_hci_eval trước hoặc dùng --all.")
        return

    rows = [summarize_session(sess) for sess in sessions]
    for r in rows:
        err_str = (
            f"{r['ai_errors_detected']}/{r['ai_errors_total']} ({r['ai_error_detection_rate']*100:.0f}%)"
            if r["ai_errors_total"]
            else "N/A"
        )
        print(
            f"- {r['title'] or r['session_id'][:8]} | "
            f"Confirm={r['confirm_events']} Edit={r['edit_events']} Reject={r['reject_events']} Undo={r['undo_events']} | "
            f"AvgEdit={r['avg_edit_sec']}s | Review={r['review_duration_sec']}s | "
            f"AI_Err_Detected={err_str}"
        )

    if args.csv:
        out_path = Path(args.csv)
        with out_path.open("w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        print(f"\n[OK] Đã xuất CSV tại: {out_path.resolve()}")


if __name__ == "__main__":
    main()
