# -*- coding: utf-8 -*-
"""Sinh dataset.json + recording_scripts.md cho bo danh gia.

Quy uoc:
  - Moi mau la mot doan hoi thoat ngan; reference_transcript chi gom loi noi
    (khong co ten nguoi noi / moc thoi gian) de so voi output ASR.
  - So/ngay viet bang chu ("ngay hai muoi lam thang muoi hai") cho giong loi
    noi tu nhien; gold due_date_iso van la ISO date.
  - Nguoi duoc giao viec duoc neu ro ten trong cau (LLM chi doc transcript,
    khong biet ai dang noi).
"""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parent

ANCHOR = "2026-12-21T09:00:00+07:00"       # Thu Hai
ANCHOR_PM = "2026-12-21T14:00:00+07:00"

SAMPLES = [
    {
        "name": "01-giao-viec-ro-rang",
        "audio": "audio/01_giao_viec_ro_rang.wav",
        "meeting_time_iso": ANCHOR,
        "note": "3 task, tên rõ, hạn ngày cụ thể; 1 task có cue 'việc này gấp' → high.",
        "lines": [
            ("Minh", "Trong cuộc họp hôm nay, mình chốt ba việc."),
            ("Trung", "Minh sẽ hoàn thành giao diện đăng nhập trước ngày hai mươi lăm tháng mười hai."),
            ("Minh", "Đúng rồi."),
            ("Trung", "Trung phụ trách viết tài liệu hướng dẫn và nộp trước ngày ba mươi tháng mười hai."),
            ("Minh", "Còn việc kiểm thử thì giao cho Lan, cần xong trước ngày hai mươi bốn tháng mười hai, việc này gấp."),
            ("Trung", "Nhất trí."),
        ],
        "gold_tasks": [
            {"task_description": "Hoàn thành giao diện đăng nhập", "assignee": "Minh", "due_date_iso": "2026-12-25", "priority": "medium"},
            {"task_description": "Viết tài liệu hướng dẫn", "assignee": "Trung", "due_date_iso": "2026-12-30", "priority": "medium"},
            {"task_description": "Kiểm thử", "assignee": "Lan", "due_date_iso": "2026-12-24", "priority": "high"},
        ],
    },
    {
        "name": "02-han-tuong-doi",
        "audio": "audio/02_han_tuong_doi.wav",
        "meeting_time_iso": ANCHOR_PM,
        "note": "3 task với hạn nói tương đối: 'thứ Sáu tuần này', 'chiều mai', 'thứ Hai tuần sau'.",
        "lines": [
            ("Hà", "Chốt lại: Minh nộp báo cáo tiến độ trước thứ Sáu tuần này nhé."),
            ("Đức", "Đức sẽ sửa phần đăng nhập xong vào chiều mai."),
            ("Hà", "Còn phần tài liệu thì Trung làm, xong trước thứ Hai tuần sau."),
            ("Đức", "Được rồi."),
        ],
        "gold_tasks": [
            {"task_description": "Nộp báo cáo tiến độ", "assignee": "Minh", "due_date_iso": "2026-12-25", "priority": "medium"},
            {"task_description": "Sửa phần đăng nhập", "assignee": "Đức", "due_date_iso": "2026-12-22", "priority": "medium"},
            {"task_description": "Làm phần tài liệu", "assignee": "Trung", "due_date_iso": "2026-12-28", "priority": "medium"},
        ],
    },
    {
        "name": "03-khong-co-cong-viec",
        "audio": "audio/03_khong_co_cong_viec.wav",
        "meeting_time_iso": ANCHOR,
        "note": "Chỉ có thảo luận và quyết định, KHÔNG có task. Kiểm tra LLM có bịa task không.",
        "lines": [
            ("Minh", "Mình thấy tuần trước chạy thử ổn rồi."),
            ("Trung", "Ừ, tổng cộng có năm câu phụ đề, không bị lỗi gì."),
            ("Minh", "Vậy chốt dùng mô hình Gipformer cho bản demo."),
            ("Trung", "Nhất trí. Thôi mình kết thúc nhé."),
        ],
        "gold_tasks": [],
    },
    {
        "name": "04-mot-nguoi-mot-viec",
        "audio": "audio/04_mot_nguoi_mot_viec.wav",
        "meeting_time_iso": ANCHOR,
        "note": "Mẫu ngắn nhất, 1 người nói, 1 task. Dùng đo WER nhanh.",
        "lines": [
            ("Đức", "Đức sẽ hoàn thiện trang kết quả trước ngày hai mươi sáu tháng mười hai."),
            ("Đức", "Hết."),
        ],
        "gold_tasks": [
            {"task_description": "Hoàn thiện trang kết quả", "assignee": "Đức", "due_date_iso": "2026-12-26", "priority": "medium"},
        ],
    },
    {
        "name": "05-nhieu-viec-nhieu-nguoi",
        "audio": "audio/05_nhieu_viec_nhieu_nguoi.wav",
        "meeting_time_iso": ANCHOR,
        "note": "4 task, 4 người phụ trách; 1 task có 'ưu tiên cao' → high.",
        "lines": [
            ("Minh", "Hôm nay chốt bốn việc."),
            ("Minh", "Phong làm phần ghi âm AudioWorklet trước ngày hai mươi ba tháng mười hai."),
            ("Hà", "Trung phụ trách tích hợp Google Calendar, xong trước ngày hai mươi bảy tháng mười hai."),
            ("Phong", "Minh cập nhật tài liệu API trước ngày hai mươi bốn tháng mười hai, ưu tiên cao nhé."),
            ("Hà", "Còn Lan thì chuẩn bị slide thuyết trình, xong trước ngày hai mươi tám tháng mười hai."),
            ("Phong", "Được rồi."),
        ],
        "gold_tasks": [
            {"task_description": "Làm phần ghi âm AudioWorklet", "assignee": "Phong", "due_date_iso": "2026-12-23", "priority": "medium"},
            {"task_description": "Tích hợp Google Calendar", "assignee": "Trung", "due_date_iso": "2026-12-27", "priority": "medium"},
            {"task_description": "Cập nhật tài liệu API", "assignee": "Minh", "due_date_iso": "2026-12-24", "priority": "high"},
            {"task_description": "Chuẩn bị slide thuyết trình", "assignee": "Lan", "due_date_iso": "2026-12-28", "priority": "medium"},
        ],
    },
    {
        "name": "06-ten-rieng-thuat-ngu",
        "audio": "audio/06_ten_rieng_thuat_ngu.wav",
        "meeting_time_iso": ANCHOR,
        "note": "Nhiều tên riêng/thuật ngữ: Tailscale, FastAPI, GPU, Gipformer, sherpa-onnx, WebSocket + địa chỉ IP đọc thành chữ. Dùng thử WER.",
        "lines": [
            ("Trung", "Tailscale đã thông chưa?"),
            ("Trung", "Mình cần truy cập FastAPI ở địa chỉ một trăm chấm tám mươi chín chấm hai trăm mười chấm bốn mươi bốn, cổng tám nghìn."),
            ("Hà", "Thông rồi."),
            ("Hà", "Gipformer chạy trên GPU, còn phần sherpa-onnx thì mình cài trên máy chủ."),
            ("Trung", "Vậy Hà kiểm tra giúp WebSocket của sherpa-onnx trước ngày hai mươi ba tháng mười hai nhé."),
            ("Hà", "Ừ."),
        ],
        "gold_tasks": [
            {"task_description": "Kiểm tra WebSocket của sherpa-onnx", "assignee": "Hà", "due_date_iso": "2026-12-23", "priority": "medium"},
        ],
    },
    {
        "name": "07-viec-khong-ro-nguoi",
        "audio": "audio/07_viec_khong_ro_nguoi.wav",
        "meeting_time_iso": ANCHOR,
        "note": "1 task nhưng KHÔNG có người phụ trách → gold assignee = null.",
        "lines": [
            ("Minh", "Có một việc phát sinh là cần dọn dẹp cơ sở dữ liệu cũ trước ngày ba mươi tháng mười hai."),
            ("Trung", "Việc đó chưa phân công cho ai, để sau nhé."),
            ("Minh", "Ừ."),
        ],
        "gold_tasks": [
            {"task_description": "Dọn dẹp cơ sở dữ liệu cũ", "assignee": None, "due_date_iso": "2026-12-30", "priority": "medium"},
        ],
    },
    {
        "name": "08-han-mo-ho",
        "audio": "audio/08_han_mo_ho.wav",
        "meeting_time_iso": ANCHOR,
        "note": "'sớm nhất có thể' → due null; 'chưa cần gấp' → priority low.",
        "lines": [
            ("Đức", "Đức sẽ làm phần thông báo đẩy sớm nhất có thể nhé."),
            ("Minh", "Thêm việc nữa là Phong bổ sung kịch bản kiểm thử, chưa cần gấp."),
        ],
        "gold_tasks": [
            {"task_description": "Làm phần thông báo đẩy", "assignee": "Đức", "due_date_iso": None, "priority": "medium"},
            {"task_description": "Bổ sung kịch bản kiểm thử", "assignee": "Phong", "due_date_iso": None, "priority": "low"},
        ],
    },
    {
        "name": "09-hai-nguoi-noi-chong",
        "audio": "audio/09_hai_nguoi_noi_chong.wav",
        "meeting_time_iso": ANCHOR,
        "note": "Thu 2 người nói chồng tiếng: Trung bắt đầu câu 'Khoan đã...' TRƯỚC khi Minh nói hết câu đầu. 3 task.",
        "lines": [
            ("Minh", "Vậy Phong sẽ làm xong phần ghi âm trước."),
            ("Trung", "Khoan đã, mình ghi lại là Phong làm phần ghi âm trước ngày hai mươi bốn tháng mười hai nhé."),
            ("Minh", "Được."),
            ("Minh", "Còn Trung thì viết tài liệu kiểm thử trước ngày hai mươi sáu tháng mười hai."),
            ("Trung", "Ừ, còn Lan cập nhật slide trước ngày hai mươi bảy tháng mười hai nữa."),
        ],
        "gold_tasks": [
            {"task_description": "Làm phần ghi âm", "assignee": "Phong", "due_date_iso": "2026-12-24", "priority": "medium"},
            {"task_description": "Viết tài liệu kiểm thử", "assignee": "Trung", "due_date_iso": "2026-12-26", "priority": "medium"},
            {"task_description": "Cập nhật slide", "assignee": "Lan", "due_date_iso": "2026-12-27", "priority": "medium"},
        ],
    },
    {
        "name": "10-hop-dai-nhieu-chu-de",
        "audio": "audio/10_hop_dai_nhieu_chu_de.wav",
        "meeting_time_iso": ANCHOR,
        "note": "Đoạn dài nhất (~55–65 s): 1 quyết định (không phải task) + 3 task, 1 task 'việc này gấp' → high.",
        "lines": [
            ("Minh", "Hôm nay có ba nội dung: tiến độ, lỗi mạng và kế hoạch demo."),
            ("Trung", "Tiến độ ổn, nhưng lỗi mất kết nối thì chưa xử lý xong."),
            ("Minh", "Mình chốt là dùng bản phần mềm hiện tại cho buổi demo."),
            ("Hà", "Vậy Trung cần sửa lỗi mất kết nối trước ngày hai mươi hai tháng mười hai, việc này gấp."),
            ("Phong", "Phong sẽ chuẩn bị dữ liệu mẫu trước ngày hai mươi ba tháng mười hai."),
            ("Minh", "Còn Hà tổng hợp biên bản thử nghiệm trước ngày hai mươi bốn tháng mười hai."),
            ("Minh", "Thống nhất nhé."),
            ("Hà", "Nhất trí."),
        ],
        "gold_tasks": [
            {"task_description": "Sửa lỗi mất kết nối", "assignee": "Trung", "due_date_iso": "2026-12-22", "priority": "high"},
            {"task_description": "Chuẩn bị dữ liệu mẫu", "assignee": "Phong", "due_date_iso": "2026-12-23", "priority": "medium"},
            {"task_description": "Tổng hợp biên bản thử nghiệm", "assignee": "Hà", "due_date_iso": "2026-12-24", "priority": "medium"},
        ],
    },
    {
        "name": "11-so-lieu-ngay-thang",
        "audio": "audio/11_so_lieu_ngay_thang.wav",
        "meeting_time_iso": ANCHOR,
        "note": "Có số đếm ('mười hai trang') và mốc năm mới ('ngày năm tháng một' → 2027-01-05).",
        "lines": [
            ("Lan", "Báo cáo có mười hai trang, còn thiếu phần đánh giá."),
            ("Minh", "Vậy Hà bổ sung phần đánh giá trước ngày năm tháng một nhé."),
            ("Lan", "Còn Phong kiểm tra lại số liệu, xong trước ngày ba mươi tháng mười hai."),
        ],
        "gold_tasks": [
            {"task_description": "Bổ sung phần đánh giá", "assignee": "Hà", "due_date_iso": "2027-01-05", "priority": "medium"},
            {"task_description": "Kiểm tra lại số liệu", "assignee": "Phong", "due_date_iso": "2026-12-30", "priority": "medium"},
        ],
    },
    {
        "name": "12-chao-hoi-khong-viec",
        "audio": "audio/12_chao_hoi_khong_viec.wav",
        "meeting_time_iso": ANCHOR,
        "note": "Chào hỏi ngắn, KHÔNG có task.",
        "lines": [
            ("Trung", "Chào mọi người, hôm nay mình họp nhanh thôi."),
            ("Hà", "Ừ, chào Trung."),
            ("Hà", "Mình vào rồi đây."),
            ("Trung", "Cảm ơn mọi người, hẹn gặp lại sau."),
        ],
        "gold_tasks": [],
    },
]


def build():
    dataset = []
    md = ["# Kịch bản thu âm cho bộ đánh giá", ""]
    md.append("Mỗi mẫu tương ứng **một tệp WAV 16 kHz, mono, 16-bit**. "
              "Người đọc đọc đúng câu chữ (có thể đổi giọng giữa các người nói). "
              "Khoảng lặng giữa các câu 0,3–0,5 giây; không đọc tên người ở đầu dòng.")
    md.append("")
    total_tasks = 0
    for i, s in enumerate(SAMPLES, 1):
        ref = " ".join(line for _, line in s["lines"])
        words = len(ref.split())
        total_tasks += len(s["gold_tasks"])
        dataset.append({
            "name": s["name"],
            "meeting_time_iso": s["meeting_time_iso"],
            "reference_transcript": ref,
            "gold_tasks": s["gold_tasks"],
            "audio": s["audio"],
        })

        md.append(f"## {i}. {s['name']}")
        md.append("")
        md.append(f"- **Tệp WAV:** `{s['audio']}`")
        md.append(f"- **Mốc họp (`meeting_time_iso`):** `{s['meeting_time_iso']}`")
        md.append(f"- **Độ dài ước tính:** ~{max(5, round(words / 2.4))} giây ({words} từ)")
        md.append(f"- **Ghi chú:** {s['note']}")
        md.append("")
        md.append("**Lời thoại (đọc theo thứ tự):**")
        md.append("")
        md.append("| # | Người nói | Câu đọc |")
        md.append("|---|---|---|")
        for j, (spk, line) in enumerate(s["lines"], 1):
            md.append(f"| {j} | {spk} | {line} |")
        md.append("")
        if s["gold_tasks"]:
            md.append("**Gold tasks (không đọc):**")
            md.append("")
            md.append("| # | task_description | assignee | due_date_iso | priority |")
            md.append("|---|---|---|---|---|")
            for j, t in enumerate(s["gold_tasks"], 1):
                md.append(f"| {j} | {t['task_description']} | {t['assignee'] or '—'} | "
                          f"{t['due_date_iso'] or '—'} | {t['priority']} |")
            md.append("")
        else:
            md.append("**Gold tasks:** không có.")
            md.append("")
        md.append("---")
        md.append("")

    (OUT / "dataset.json").write_text(json.dumps(dataset, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "recording_scripts.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    (OUT / "audio").mkdir(exist_ok=True)

    print(f"Wrote dataset.json: {len(dataset)} samples, {total_tasks} gold tasks")
    for s in dataset:
        print(f"  {s['name']:32s} words={len(s['reference_transcript'].split()):3d} tasks={len(s['gold_tasks'])}")


if __name__ == "__main__":
    build()
