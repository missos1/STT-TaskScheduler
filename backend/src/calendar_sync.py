"""Đồng bộ task đã xác nhận lên Google Calendar bằng OAuth access token của user."""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from typing import Optional

log = logging.getLogger("meeting-assistant")

VN_TZ = timezone(timedelta(hours=7))

CALENDAR_EVENTS_URL = (
    "https://www.googleapis.com/calendar/v3/calendars/primary/events"
)

_PRIORITY_PREFIX = {
    "high": "[Cao] ",
    "medium": "",
    "low": "[Thấp] ",
}


def _build_event_time(due_date_iso: Optional[str]) -> tuple[dict, dict]:
    """Chuyển due_date_iso thành cặp (start, end) đúng chuẩn Google Calendar API.

    - Không có hạn -> sự kiện cả ngày vào ngày mai.
    - Chỉ có ngày (YYYY-MM-DD) hoặc 00:00 -> sự kiện cả ngày (end.date là ngày kế tiếp).
    - Có giờ cụ thể -> sự kiện kéo dài 1 giờ.
    """
    raw = (due_date_iso or "").strip()
    if not raw:
        day = date.today() + timedelta(days=1)
        return (
            {"date": day.isoformat()},
            {"date": (day + timedelta(days=1)).isoformat()},
        )

    if len(raw) == 10:
        try:
            day = date.fromisoformat(raw)
            return (
                {"date": day.isoformat()},
                {"date": (day + timedelta(days=1)).isoformat()},
            )
        except ValueError:
            pass

    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        day = date.today() + timedelta(days=1)
        return (
            {"date": day.isoformat()},
            {"date": (day + timedelta(days=1)).isoformat()},
        )

    if dt.hour == 0 and dt.minute == 0 and dt.second == 0:
        day = dt.date()
        return (
            {"date": day.isoformat()},
            {"date": (day + timedelta(days=1)).isoformat()},
        )

    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=VN_TZ)

    end_dt = dt + timedelta(hours=1)
    return (
        {"dateTime": dt.isoformat()},
        {"dateTime": end_dt.isoformat()},
    )


def build_calendar_event(
    task,
    session_title: Optional[str] = None,
    assignee_email: Optional[str] = None,
) -> dict:
    prefix = _PRIORITY_PREFIX.get((task.priority or "").lower(), "")
    summary = f"{prefix}{task.task_description}".strip()

    desc_lines = []
    if task.assignee:
        desc_lines.append(f"Người phụ trách: {task.assignee}")
    if session_title:
        desc_lines.append(f"Cuộc họp: {session_title}")
    if task.priority:
        desc_lines.append(f"Độ ưu tiên: {task.priority}")
    desc_lines.append("Tạo từ Meeting Assistant")

    start, end = _build_event_time(task.due_date_iso)
    event = {
        "summary": summary,
        "description": "\n".join(desc_lines),
        "start": start,
        "end": end,
    }
    if assignee_email:
        event["attendees"] = [{"email": assignee_email}]
    return event


def create_google_calendar_event(
    access_token: str,
    task,
    session_title: Optional[str] = None,
    assignee_email: Optional[str] = None,
    timeout: float = 15.0,
) -> dict:
    event_body = build_calendar_event(
        task, session_title=session_title, assignee_email=assignee_email
    )
    body_bytes = json.dumps(event_body, ensure_ascii=False).encode("utf-8")

    url = (
        f"{CALENDAR_EVENTS_URL}?sendUpdates=all"
        if assignee_email
        else CALENDAR_EVENTS_URL
    )
    req = urllib.request.Request(
        url,
        data=body_bytes,
        method="POST",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json; charset=utf-8",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return {
                "status": "synced",
                "event_id": data.get("id"),
                "event_link": data.get("htmlLink"),
                "invited_email": assignee_email,
            }
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            err_body = json.loads(exc.read().decode("utf-8"))
            detail = err_body.get("error", {}).get("message") or str(err_body)
        except Exception:  # noqa: BLE001
            detail = exc.reason or f"HTTP {exc.code}"

        log.warning("Google Calendar HTTP %s: %s", exc.code, detail)
        if exc.code == 401:
            return {"status": "token_expired", "error": detail}
        if exc.code == 403:
            return {"status": "permission_denied", "error": detail}
        return {"status": "failed", "error": detail}
    except Exception as exc:  # noqa: BLE001
        log.warning("Google Calendar lỗi kết nối: %s", exc)
        return {"status": "failed", "error": str(exc)}
