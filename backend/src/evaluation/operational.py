"""Các chỉ số HCI ở mục 8.2 lấy trực tiếp từ dữ liệu hệ thống đã ghi.

Không thay thế được khảo sát người dùng (SUS, trust, phỏng vấn) — những thứ đó
phải làm bằng bảng hỏi. Ở đây chỉ tính những gì hệ thống tự đo được:
thời gian kiểm tra task, tỷ lệ phải sửa/từ chối, và độ trễ xử lý.
"""

from __future__ import annotations

from datetime import datetime
from typing import Iterable, Optional

from .. import db
from .metrics import aggregate


def _parse(iso: Optional[str]) -> Optional[datetime]:
    if not iso:
        return None
    try:
        return datetime.fromisoformat(iso)
    except ValueError:
        return None


def session_metrics(session_id: str) -> dict:
    """Chỉ số của một phiên: duyệt task và độ trễ xử lý."""
    events = db.get_task_events(session_id)
    tasks = db.get_tasks(session_id)
    metric = db.get_session_metric(session_id)

    review_started = next(
        (event for event in events if event.action == "review_started"), None
    )
    decisions = [event for event in events if event.action in ("confirm", "reject")]
    edits = [event for event in events if event.action == "edit"]

    verification_seconds = None
    if review_started is not None and decisions:
        start = _parse(review_started.at)
        end = max((_parse(event.at) for event in decisions), default=None)
        if start and end:
            verification_seconds = (end - start).total_seconds()

    edited_ids = {event.task_id for event in edits if event.task_id is not None}
    rejected_ids = {event.task_id for event in decisions if event.action == "reject" and event.task_id is not None}
    touched_ids = edited_ids | rejected_ids
    total_tasks = len(tasks)

    latency_seconds = None
    if metric and metric.closed_at and metric.ready_at:
        closed, ready = _parse(metric.closed_at), _parse(metric.ready_at)
        if closed and ready:
            latency_seconds = (ready - closed).total_seconds()

    return {
        "session_id": session_id,
        "tasks_total": total_tasks,
        "tasks_confirmed": sum(1 for task in tasks if task.status in ("confirmed", "synced")),
        # Đếm từ nhật ký chứ không từ trạng thái task: backend hiện chỉ có
        # endpoint confirm, chưa có reject, nên trạng thái rejected không bao
        # giờ được ghi. Nhật ký mới là nguồn đúng.
        "tasks_rejected": len(rejected_ids),
        "tasks_edited": len(edited_ids),
        "tasks_decided": len({event.task_id for event in decisions if event.task_id is not None}),
        # Tỷ lệ task phải sửa hoặc từ chối trên tổng số task AI đề xuất.
        "correction_rate": (len(touched_ids) / total_tasks) if total_tasks else None,
        "verification_seconds": verification_seconds,
        "latency_seconds": latency_seconds,
        "stt_seconds": (metric.stt_ms / 1000) if metric and metric.stt_ms else None,
        "llm_seconds": (metric.llm_ms / 1000) if metric and metric.llm_ms else None,
    }


def aggregate_sessions(session_ids: Iterable[str]) -> dict:
    """Gộp chỉ số nhiều phiên — dùng khi tổng hợp kết quả đánh giá."""
    rows = [session_metrics(session_id) for session_id in session_ids]

    return {
        "sessions": len(rows),
        "verification_seconds": aggregate(
            [row["verification_seconds"] for row in rows if row["verification_seconds"] is not None]
        ),
        "correction_rate": aggregate(
            [row["correction_rate"] for row in rows if row["correction_rate"] is not None]
        ),
        "latency_seconds": aggregate(
            [row["latency_seconds"] for row in rows if row["latency_seconds"] is not None]
        ),
        "per_session": rows,
    }


def list_sessions(limit: int = 50) -> list[str]:
    """Các phiên đã có biên bản, mới nhất trước — để chạy đánh giá hàng loạt."""
    from sqlmodel import Session, select

    from ..db import MeetingSession, engine

    query = (
        select(MeetingSession)
        .where(MeetingSession.status == "ready")
        .order_by(MeetingSession.created_at.desc())
        .limit(limit)
    )
    with Session(engine) as session:
        return [row.session_id for row in session.exec(query).all()]
