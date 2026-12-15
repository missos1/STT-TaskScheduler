"""Seed 1 phien hop thu nghiem HCI Pha A (chu de hop nhom pho thong, cai san 4 loi AI co y).

Cach dung:
    conda activate RTTS_env
    python -m backend.scripts.seed_hci_eval
    python -m backend.scripts.seed_hci_eval --participant-user-id <USER_ID_CUA_NGUOI_TEST> --label P02

Truyen `--participant-user-id` (lay tu bang `user` sau khi tai khoan test dang nhap Google)
de cuoc hop mau hien ngay trong muc "Gan day" tren giao dien side panel.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone

from backend.src import db
from backend.src.config import ROLE_HOST, ROLE_PARTICIPANT, SRC_VOICE

VN_TZ = timezone(timedelta(hours=7))
EVAL_MEET_CODE = "hci-eval-phase-a"


def seed_phase_a(participant_user_id: str = "", label: str = "") -> str:
    db.init_db()

    # 1. Seed 3 thanh vien mau cua cuoc hop
    demo_users = [
        ("eval_lananh", "Nguyễn Lan Anh", "lananh.eval@example.com", ROLE_HOST),
        ("eval_minhanh", "Trần Minh Anh", "minhanh.eval@example.com", ROLE_PARTICIPANT),
        ("eval_hung", "Lê Văn Hùng", "hung.eval@example.com", ROLE_PARTICIPANT),
    ]
    for uid, name, email, _role in demo_users:
        db.upsert_user(user_id=uid, user_name=name, email=email)

    now = datetime.now(VN_TZ).replace(second=0, microsecond=0)
    tomorrow = now + timedelta(days=1)
    # Tim thu Sau gan nhat sau ngay mai
    days_to_fri = (4 - now.weekday()) % 7
    if days_to_fri <= 1:
        days_to_fri += 7
    next_friday = now + timedelta(days=days_to_fri)
    next_saturday = next_friday + timedelta(days=1)
    next_monday = next_friday + timedelta(days=3)

    title_suffix = f" ({label})" if label else ""
    session = db.create_session(
        host_user_id="eval_lananh",
        host_token="eval-host-token",
        meet_code=EVAL_MEET_CODE,
        title=f"[HCI Eval] Họp chuẩn bị Ngày hội Kỹ năng{title_suffix}",
    )

    for uid, _name, _email, role in demo_users:
        db.upsert_participant(session.session_id, uid, role=role)

    # Gan them tai khoan dang nhap tren extension de thay trong muc "Gan day"
    if participant_user_id:
        if db.get_user(participant_user_id) is None:
            db.upsert_user(
                user_id=participant_user_id,
                user_name=label or "Người thử nghiệm",
                email=f"{participant_user_id}@eval.local",
            )
        db.upsert_participant(session.session_id, participant_user_id, role=ROLE_PARTICIPANT)

    # 2. Seed transcript chuan (chu de to chuc su kien pho thong, ai cung hieu)
    base_ms = now.timestamp() * 1000
    utterances = [
        ("eval_lananh", "Nguyễn Lan Anh", 0,
         "Chào mọi người, hôm nay mình họp chốt các đầu việc chuẩn bị cho sự kiện Ngày hội Kỹ năng tuần tới nhé."),
        ("eval_minhanh", "Trần Minh Anh", 12000,
         "Phần thiết kế poster truyền thông để mình lo, chiều mai trước 17 giờ mình gửi bản mẫu lên nhóm cho mọi người duyệt."),
        ("eval_lananh", "Nguyễn Lan Anh", 26000,
         "Ok Minh Anh. Còn việc liên hệ mượn hội trường và kiểm tra âm thanh, máy chiếu thì Hùng phụ trách nhé, chốt xong trước 15 giờ thứ Sáu."),
        ("eval_hung", "Lê Văn Hùng", 39000,
         "Nhất trí, 15 giờ thứ Sáu mình sẽ gửi xác nhận phòng và thiết bị lên nhóm."),
        ("eval_minhanh", "Trần Minh Anh", 51000,
         "À, hôm trước có bàn vụ in 200 bộ tài liệu giấy phát cho người tham dự, mình có làm không?"),
        ("eval_lananh", "Nguyễn Lan Anh", 61000,
         "Thôi bỏ in tài liệu giấy đi, không cần làm đâu, cứ gửi bản mềm qua mã QR cho tiết kiệm."),
        ("eval_hung", "Lê Văn Hùng", 75000,
         "Còn thư mời chính thức gửi cho diễn giả thì Lan Anh gửi giúp nhóm trước 10 giờ sáng thứ Hai tuần sau nhé."),
        ("eval_lananh", "Nguyễn Lan Anh", 88000,
         "Ok, 10 giờ sáng thứ Hai mình gửi thư mời. Còn phần đặt nước uống, bánh nhẹ và lập bảng dự trù chi phí thì Minh Anh chốt trước 20 giờ ngày mai giúp mình."),
        ("eval_minhanh", "Trần Minh Anh", 102000,
         "Rồi, mình ghi nhận luôn: trước 20 giờ ngày mai xong bảng chi phí và đặt đồ ăn nhẹ."),
    ]

    entries: list[db.TranscriptEntry] = []
    for uid, name, offset_ms, text in utterances:
        entries.append(
            db.add_transcript_entry(
                session_id=session.session_id,
                user_id=uid,
                user_name=name,
                timestamp_ms=base_ms + offset_ms,
                text=text,
                source=SRC_VOICE,
            )
        )

    def eid(idx_1based: int) -> int:
        return entries[idx_1based - 1].id

    summary = (
        "- Nhóm họp chốt kế hoạch phân công chuẩn bị cho sự kiện Ngày hội Kỹ năng tuần tới.\n"
        "- Thống nhất bỏ phương án in tài liệu giấy, chuyển sang gửi bản mềm qua mã QR để tiết kiệm chi phí.\n"
        "- Chốt rõ người phụ trách và thời hạn cho các hạng mục: poster truyền thông, hội trường & thiết bị, thư mời diễn giả và hậu cần đồ ăn nhẹ."
    )
    decisions = [
        "Không in tài liệu giấy, thay bằng chia sẻ tài liệu bản mềm qua mã QR.",
        "Hoàn tất các đầu việc chuẩn bị chính trong khoảng từ ngày mai đến sáng thứ Hai tuần sau.",
    ]

    # 3. 5 task AI de xuat: 2 DUNG + 4 LOI AI CO Y
    tasks = [
        # [T1 - ĐÚNG] Minh Anh, hạn chiều mai 17:00
        {
            "task_description": "Thiết kế poster truyền thông và gửi bản mẫu cho cả nhóm duyệt",
            "assignee": "Trần Minh Anh",
            "assignee_user_id": "eval_minhanh",
            "due_date_iso": tomorrow.replace(hour=17, minute=0).isoformat(),
            "priority": "high",
            "confidence": "high",
            "source_transcript_ids": [eid(2)],
        },
        # [T2 - LỖI AI #1: SAI NGƯỜI PHỤ TRÁCH + LỖI AI #2: SAI DEADLINE]
        # Đúng phải là Lê Văn Hùng, hạn thứ Sáu 15:00 — AI cố ý gán Trần Minh Anh & thứ Bảy 09:00
        {
            "task_description": "Liên hệ mượn hội trường và xác nhận thiết bị âm thanh, máy chiếu",
            "assignee": "Trần Minh Anh",  # <-- SAI (đúng: Lê Văn Hùng)
            "assignee_user_id": "eval_minhanh",
            "due_date_iso": next_saturday.replace(hour=9, minute=0).isoformat(),  # <-- SAI (đúng: thứ Sáu 15:00)
            "priority": "high",
            "confidence": "medium",
            "source_transcript_ids": [eid(3), eid(4)],
        },
        # [T3 - LỖI AI #3: TASK ẢO / HALLUCINATION]
        # Lời thoại đã chốt BỎ in tài liệu giấy -> người dùng phải bấm Bỏ qua (Reject)
        {
            "task_description": "In 200 bộ tài liệu giấy phát cho người tham dự sự kiện",
            "assignee": "Lê Văn Hùng",
            "assignee_user_id": "eval_hung",
            "due_date_iso": next_friday.replace(hour=17, minute=0).isoformat(),
            "priority": "medium",
            "confidence": "low",
            "source_transcript_ids": [eid(5), eid(6)],
        },
        # [T4 - ĐÚNG] Lan Anh, hạn 10:00 thứ Hai tuần sau
        {
            "task_description": "Gửi thư mời chính thức cho diễn giả và xác nhận lịch trình",
            "assignee": "Nguyễn Lan Anh",
            "assignee_user_id": "eval_lananh",
            "due_date_iso": next_monday.replace(hour=10, minute=0).isoformat(),
            "priority": "high",
            "confidence": "high",
            "source_transcript_ids": [eid(7), eid(8)],
        },
        # [T5 - LỖI AI #4: THIẾU HẠN CHÓT]
        # Lời thoại nói rõ "trước 20 giờ ngày mai" -> AI để null, người dùng phải Thêm hạn
        {
            "task_description": "Đặt nước uống, bánh nhẹ và lập bảng dự trù chi phí cho sự kiện",
            "assignee": "Trần Minh Anh",
            "assignee_user_id": "eval_minhanh",
            "due_date_iso": None,  # <-- THIẾU (đúng: ngày mai 20:00)
            "priority": "medium",
            "confidence": "low",
            "source_transcript_ids": [eid(8), eid(9)],
        },
    ]

    db.save_summary_and_tasks(session.session_id, summary, decisions, tasks)

    print("\n=== ĐÃ TẠO PHIÊN THỬ NGHIỆM HCI PHA A ===")
    print(f"session_id : {session.session_id}")
    print(f"meet_code  : {EVAL_MEET_CODE}")
    if participant_user_id:
        print(f"đã gán user: {participant_user_id} (sẽ thấy trong mục 'Gần đây')")
    print("\n--- ĐÁP ÁN CHUẨN (CHỈ DÀNH CHO NGƯỜI ĐIỀU PHỐI) ---")
    print("1. [ĐÚNG]       Thiết kế poster (Trần Minh Anh, mai 17:00)         -> Bấm Lưu (Confirm)")
    print("2. [LỖI 1 & 2]  Mượn hội trường & thiết bị                         -> Sửa người làm = Lê Văn Hùng, hạn = thứ Sáu 15:00")
    print("3. [LỖI 3]      In 200 bộ tài liệu giấy (task ảo — họp đã chốt bỏ) -> Bấm Bỏ qua (Reject)")
    print("4. [ĐÚNG]       Gửi thư mời diễn giả (Nguyễn Lan Anh, T2 10:00)    -> Bấm Lưu (Confirm)")
    print("5. [LỖI 4]      Đặt nước uống & lập bảng chi phí (thiếu hạn)       -> Sửa thêm hạn = mai 20:00")
    return session.session_id


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed phiên thử nghiệm HCI Pha A có cài sẵn 4 lỗi AI")
    parser.add_argument(
        "--participant-user-id",
        default="",
        help="user_id Google của tài khoản test (để phiên hiện trong mục Gần đây).",
    )
    parser.add_argument(
        "--label",
        default="",
        help="Nhãn phân biệt người test (vd: P01, P02).",
    )
    args = parser.parse_args()
    seed_phase_a(participant_user_id=args.participant_user_id.strip(), label=args.label.strip())


if __name__ == "__main__":
    main()
