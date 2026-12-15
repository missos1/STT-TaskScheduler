# Bộ dữ liệu đánh giá — Trợ lý ghi chú cuộc họp

Thư mục này chứa kịch bản 12 mẫu họp tiếng Việt để thu âm và đo các chỉ số
trong `backend/src/evaluation` (nhánh `feature/evaluation`).

> Lưu ý: đây là **dữ liệu kịch bản có chủ đích** (scripted test set), không phải
> cuộc họp tự nhiên. Khi viết vào báo cáo cần ghi rõ điều này và có thể bổ sung
> sau bằng các cuộc họp thật.

## Cấu trúc

| Tệp | Mô tả |
|---|---|
| `dataset.json` | Dữ liệu cho module đánh giá: `reference_transcript`, `gold_tasks`, `meeting_time_iso`, `audio` |
| `recording_scripts.md` | Lời thoại theo từng người nói để đọc khi thu âm + gold tasks để đối chiếu |
| `audio/` | Nơi lưu các tệp WAV (hiện trống) |
| `build_dataset.py` | Sinh lại `dataset.json` + `recording_scripts.md` sau khi sửa kịch bản |
| `validate_dataset.py` | Kiểm tra dữ liệu (schema, ngày giờ, tên assignee, tệp audio) |

## 12 mẫu

| # | Tên mẫu | Từ / ước lượng | Gold tasks | Điểm nhấn |
|---|---|---|---|---|
| 01 | `01-giao-viec-ro-rang` | 67 / ~28 s | 3 | Tên rõ, hạn ngày cụ thể; 1 task có "việc này gấp" → high |
| 02 | `02-han-tuong-doi` | 39 / ~16 s | 3 | "thứ Sáu tuần này", "chiều mai", "thứ Hai tuần sau" |
| 03 | `03-khong-co-cong-viec` | 36 / ~15 s | 0 | Chỉ thảo luận/quyết định — kiểm tra LLM có bịa task |
| 04 | `04-mot-nguoi-mot-viec` | 16 / ~7 s | 1 | Ngắn nhất, 1 người nói |
| 05 | `05-nhieu-viec-nhieu-nguoi` | 72 / ~30 s | 4 | 4 task, 4 người; 1 task "ưu tiên cao" → high |
| 06 | `06-ten-rieng-thuat-ngu` | 62 / ~26 s | 1 | Tailscale, FastAPI, Gipformer, sherpa-onnx, WebSocket, IP đọc bằng chữ |
| 07 | `07-viec-khong-ro-nguoi` | 32 / ~13 s | 1 | Task không có người phụ trách → `assignee: null` |
| 08 | `08-han-mo-ho` | 26 / ~11 s | 2 | "sớm nhất có thể" → `due: null`; "chưa cần gấp" → `priority: low` |
| 09 | `09-hai-nguoi-noi-chong` | 61 / ~25 s | 3 | Hai người nói chồng tiếng |
| 10 | `10-hop-dai-nhieu-chu-de` | 94 / ~39 s | 3 | Dài nhất, có 1 quyết định (không phải task) + 3 task |
| 11 | `11-so-lieu-ngay-thang` | 39 / ~16 s | 2 | Số đếm, mốc năm mới 2027-01-05 |
| 12 | `12-chao-hoi-khong-viec` | 24 / ~10 s | 0 | Chào hỏi, không có task |

Tổng: **568 từ, 23 gold tasks, ~6 phút thu âm**.

## Cách thu âm

- Mỗi mẫu = **một tệp WAV, 16 kHz, mono, 16-bit PCM**, đúng tên trong
  `recording_scripts.md` (vd `audio/01_giao_viec_ro_rang.wav`).
- Mở `recording_scripts.md`, đọc **đúng câu chữ** trong cột "Câu đọc" theo thứ
  tự. **Không đọc** tên người ở cột "Người nói", không đọc phần gold tasks.
- Nghỉ ngắn **0,3–0,5 giây** giữa các câu; không cần đọc liền mạch.
- Mẫu có 2–4 người nói: dùng 2–4 người thu chung một thiết bị, hoặc một người
  đổi giọng; miễn là giữ đúng nội dung.
- Mẫu **09**: người thứ hai bắt đầu câu "Khoan đã..." trước khi người thứ nhất
  dứt câu đầu tiên (nói chồng lên nhau).
- Mẫu **06**: đọc rõ các từ tiếng Anh và địa chỉ IP như đã ghi ("một trăm chấm
  tám mươi chín...").
- Giữ phòng yên tĩnh, không bật nhạc nền.

Nếu thu từ điện thoại/micro khác (44,1 kHz, stereo, m4a/mp3), chuyển bằng
`ffmpeg` trước khi đặt vào `audio/`:

```bash
ffmpeg -i raw.m4a -ac 1 -ar 16000 -c:a pcm_s16le audio/01_giao_viec_ro_rang.wav
```

Kiểm tra sau khi thu:

```bash
python validate_dataset.py
```

Khi đủ 12 file, lệnh trên không còn dòng `CANH BAO: chua co audio`.

## Chạy đánh giá

Module đánh giá nằm ở nhánh `feature/evaluation` (chưa merge vào `main`). Sau khi
merge/rebase nhánh đó, chạy từ gốc repo:

```bash
python -m backend.src.evaluation --dataset evaluation/dataset.json --json
python -m backend.src.evaluation --dataset evaluation/dataset.json --isolate-llm
```

- Mặc định module chạy Gipformer trên từng `audio` để có `hypothesis_transcript`
  rồi tính WER/CER, sau đó gọi LLM trích task và so với `gold_tasks`.
- Nếu không muốn chạy lại ASR (không có GPU), có thể thêm trường
  `hypothesis_transcript` cho từng mẫu — lấy nội dung từ
  `GET /api/rooms/{session_id}/transcript`, ghép các câu bỏ nhãn người nói.
- `--isolate-llm` chạy thêm LLM trên `reference_transcript` để tách lỗi LLM khỏi
  lỗi ASR.

Kết quả JSON là số liệu để điền **Bảng 10** trong báo cáo.

## Quy ước vàng khi sửa kịch bản

1. `reference_transcript` = nối các câu trong cột "Câu đọc", ngăn bằng dấu cách,
   **không có tên người nói**, không thêm chữ thừa.
2. Người được giao việc phải được **gọi tên trong câu** (LLM chỉ đọc transcript,
   không biết ai đang nói). Tên `assignee` phải trùng đúng cách gọi đó
   (`"Minh"`, không viết `"anh Minh"`).
3. Số/ngày trong lời nói viết bằng chữ ("ngày hai mươi lăm tháng mười hai") cho
   tự nhiên; `due_date_iso` trong gold vẫn là ngày ISO (`2026-12-25`).
4. `priority`: mặc định `medium`; có "gấp"/"ưu tiên cao" → `high`; "chưa cần
   gấp"/"không gấp" → `low`.
5. Sửa `build_dataset.py` rồi chạy lại `python build_dataset.py` — cả
   `dataset.json` và `recording_scripts.md` được sinh lại đồng bộ.
