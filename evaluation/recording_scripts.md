# Kịch bản thu âm cho bộ đánh giá

Mỗi mẫu tương ứng **một tệp WAV 16 kHz, mono, 16-bit**. Người đọc đọc đúng câu chữ (có thể đổi giọng giữa các người nói). Khoảng lặng giữa các câu 0,3–0,5 giây; không đọc tên người ở đầu dòng.

## 1. 01-giao-viec-ro-rang

- **Tệp WAV:** `audio/01_giao_viec_ro_rang.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~28 giây (67 từ)
- **Ghi chú:** 3 task, tên rõ, hạn ngày cụ thể; 1 task có cue 'việc này gấp' → high.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Minh | Trong cuộc họp hôm nay, mình chốt ba việc. |
| 2 | Trung | Minh sẽ hoàn thành giao diện đăng nhập trước ngày hai mươi lăm tháng mười hai. |
| 3 | Minh | Đúng rồi. |
| 4 | Trung | Trung phụ trách viết tài liệu hướng dẫn và nộp trước ngày ba mươi tháng mười hai. |
| 5 | Minh | Còn việc kiểm thử thì giao cho Lan, cần xong trước ngày hai mươi bốn tháng mười hai, việc này gấp. |
| 6 | Trung | Nhất trí. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Hoàn thành giao diện đăng nhập | Minh | 2026-12-25 | medium |
| 2 | Viết tài liệu hướng dẫn | Trung | 2026-12-30 | medium |
| 3 | Kiểm thử | Lan | 2026-12-24 | high |

---

## 2. 02-han-tuong-doi

- **Tệp WAV:** `audio/02_han_tuong_doi.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T14:00:00+07:00`
- **Độ dài ước tính:** ~16 giây (39 từ)
- **Ghi chú:** 3 task với hạn nói tương đối: 'thứ Sáu tuần này', 'chiều mai', 'thứ Hai tuần sau'.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Hà | Chốt lại: Minh nộp báo cáo tiến độ trước thứ Sáu tuần này nhé. |
| 2 | Đức | Đức sẽ sửa phần đăng nhập xong vào chiều mai. |
| 3 | Hà | Còn phần tài liệu thì Trung làm, xong trước thứ Hai tuần sau. |
| 4 | Đức | Được rồi. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Nộp báo cáo tiến độ | Minh | 2026-12-25 | medium |
| 2 | Sửa phần đăng nhập | Đức | 2026-12-22 | medium |
| 3 | Làm phần tài liệu | Trung | 2026-12-28 | medium |

---

## 3. 03-khong-co-cong-viec

- **Tệp WAV:** `audio/03_khong_co_cong_viec.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~15 giây (36 từ)
- **Ghi chú:** Chỉ có thảo luận và quyết định, KHÔNG có task. Kiểm tra LLM có bịa task không.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Minh | Mình thấy tuần trước chạy thử ổn rồi. |
| 2 | Trung | Ừ, tổng cộng có năm câu phụ đề, không bị lỗi gì. |
| 3 | Minh | Vậy chốt dùng mô hình Gipformer cho bản demo. |
| 4 | Trung | Nhất trí. Thôi mình kết thúc nhé. |

**Gold tasks:** không có.

---

## 4. 04-mot-nguoi-mot-viec

- **Tệp WAV:** `audio/04_mot_nguoi_mot_viec.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~7 giây (16 từ)
- **Ghi chú:** Mẫu ngắn nhất, 1 người nói, 1 task. Dùng đo WER nhanh.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Đức | Đức sẽ hoàn thiện trang kết quả trước ngày hai mươi sáu tháng mười hai. |
| 2 | Đức | Hết. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Hoàn thiện trang kết quả | Đức | 2026-12-26 | medium |

---

## 5. 05-nhieu-viec-nhieu-nguoi

- **Tệp WAV:** `audio/05_nhieu_viec_nhieu_nguoi.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~30 giây (72 từ)
- **Ghi chú:** 4 task, 4 người phụ trách; 1 task có 'ưu tiên cao' → high.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Minh | Hôm nay chốt bốn việc. |
| 2 | Minh | Phong làm phần ghi âm AudioWorklet trước ngày hai mươi ba tháng mười hai. |
| 3 | Hà | Trung phụ trách tích hợp Google Calendar, xong trước ngày hai mươi bảy tháng mười hai. |
| 4 | Phong | Minh cập nhật tài liệu API trước ngày hai mươi bốn tháng mười hai, ưu tiên cao nhé. |
| 5 | Hà | Còn Lan thì chuẩn bị slide thuyết trình, xong trước ngày hai mươi tám tháng mười hai. |
| 6 | Phong | Được rồi. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Làm phần ghi âm AudioWorklet | Phong | 2026-12-23 | medium |
| 2 | Tích hợp Google Calendar | Trung | 2026-12-27 | medium |
| 3 | Cập nhật tài liệu API | Minh | 2026-12-24 | high |
| 4 | Chuẩn bị slide thuyết trình | Lan | 2026-12-28 | medium |

---

## 6. 06-ten-rieng-thuat-ngu

- **Tệp WAV:** `audio/06_ten_rieng_thuat_ngu.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~26 giây (62 từ)
- **Ghi chú:** Nhiều tên riêng/thuật ngữ: Tailscale, FastAPI, GPU, Gipformer, sherpa-onnx, WebSocket + địa chỉ IP đọc thành chữ. Dùng thử WER.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Trung | Tailscale đã thông chưa? |
| 2 | Trung | Mình cần truy cập FastAPI ở địa chỉ một trăm chấm tám mươi chín chấm hai trăm mười chấm bốn mươi bốn, cổng tám nghìn. |
| 3 | Hà | Thông rồi. |
| 4 | Hà | Gipformer chạy trên GPU, còn phần sherpa-onnx thì mình cài trên máy chủ. |
| 5 | Trung | Vậy Hà kiểm tra giúp WebSocket của sherpa-onnx trước ngày hai mươi ba tháng mười hai nhé. |
| 6 | Hà | Ừ. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Kiểm tra WebSocket của sherpa-onnx | Hà | 2026-12-23 | medium |

---

## 7. 07-viec-khong-ro-nguoi

- **Tệp WAV:** `audio/07_viec_khong_ro_nguoi.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~13 giây (32 từ)
- **Ghi chú:** 1 task nhưng KHÔNG có người phụ trách → gold assignee = null.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Minh | Có một việc phát sinh là cần dọn dẹp cơ sở dữ liệu cũ trước ngày ba mươi tháng mười hai. |
| 2 | Trung | Việc đó chưa phân công cho ai, để sau nhé. |
| 3 | Minh | Ừ. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Dọn dẹp cơ sở dữ liệu cũ | — | 2026-12-30 | medium |

---

## 8. 08-han-mo-ho

- **Tệp WAV:** `audio/08_han_mo_ho.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~11 giây (26 từ)
- **Ghi chú:** 'sớm nhất có thể' → due null; 'chưa cần gấp' → priority low.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Đức | Đức sẽ làm phần thông báo đẩy sớm nhất có thể nhé. |
| 2 | Minh | Thêm việc nữa là Phong bổ sung kịch bản kiểm thử, chưa cần gấp. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Làm phần thông báo đẩy | Đức | — | medium |
| 2 | Bổ sung kịch bản kiểm thử | Phong | — | low |

---

## 9. 09-hai-nguoi-noi-chong

- **Tệp WAV:** `audio/09_hai_nguoi_noi_chong.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~25 giây (61 từ)
- **Ghi chú:** Thu 2 người nói chồng tiếng: Trung bắt đầu câu 'Khoan đã...' TRƯỚC khi Minh nói hết câu đầu. 3 task.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Minh | Vậy Phong sẽ làm xong phần ghi âm trước. |
| 2 | Trung | Khoan đã, mình ghi lại là Phong làm phần ghi âm trước ngày hai mươi bốn tháng mười hai nhé. |
| 3 | Minh | Được. |
| 4 | Minh | Còn Trung thì viết tài liệu kiểm thử trước ngày hai mươi sáu tháng mười hai. |
| 5 | Trung | Ừ, còn Lan cập nhật slide trước ngày hai mươi bảy tháng mười hai nữa. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Làm phần ghi âm | Phong | 2026-12-24 | medium |
| 2 | Viết tài liệu kiểm thử | Trung | 2026-12-26 | medium |
| 3 | Cập nhật slide | Lan | 2026-12-27 | medium |

---

## 10. 10-hop-dai-nhieu-chu-de

- **Tệp WAV:** `audio/10_hop_dai_nhieu_chu_de.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~39 giây (94 từ)
- **Ghi chú:** Đoạn dài nhất (~55–65 s): 1 quyết định (không phải task) + 3 task, 1 task 'việc này gấp' → high.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Minh | Hôm nay có ba nội dung: tiến độ, lỗi mạng và kế hoạch demo. |
| 2 | Trung | Tiến độ ổn, nhưng lỗi mất kết nối thì chưa xử lý xong. |
| 3 | Minh | Mình chốt là dùng bản phần mềm hiện tại cho buổi demo. |
| 4 | Hà | Vậy Trung cần sửa lỗi mất kết nối trước ngày hai mươi hai tháng mười hai, việc này gấp. |
| 5 | Phong | Phong sẽ chuẩn bị dữ liệu mẫu trước ngày hai mươi ba tháng mười hai. |
| 6 | Minh | Còn Hà tổng hợp biên bản thử nghiệm trước ngày hai mươi bốn tháng mười hai. |
| 7 | Minh | Thống nhất nhé. |
| 8 | Hà | Nhất trí. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Sửa lỗi mất kết nối | Trung | 2026-12-22 | high |
| 2 | Chuẩn bị dữ liệu mẫu | Phong | 2026-12-23 | medium |
| 3 | Tổng hợp biên bản thử nghiệm | Hà | 2026-12-24 | medium |

---

## 11. 11-so-lieu-ngay-thang

- **Tệp WAV:** `audio/11_so_lieu_ngay_thang.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~16 giây (39 từ)
- **Ghi chú:** Có số đếm ('mười hai trang') và mốc năm mới ('ngày năm tháng một' → 2027-01-05).

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Lan | Báo cáo có mười hai trang, còn thiếu phần đánh giá. |
| 2 | Minh | Vậy Hà bổ sung phần đánh giá trước ngày năm tháng một nhé. |
| 3 | Lan | Còn Phong kiểm tra lại số liệu, xong trước ngày ba mươi tháng mười hai. |

**Gold tasks (không đọc):**

| # | task_description | assignee | due_date_iso | priority |
|---|---|---|---|---|
| 1 | Bổ sung phần đánh giá | Hà | 2027-01-05 | medium |
| 2 | Kiểm tra lại số liệu | Phong | 2026-12-30 | medium |

---

## 12. 12-chao-hoi-khong-viec

- **Tệp WAV:** `audio/12_chao_hoi_khong_viec.wav`
- **Mốc họp (`meeting_time_iso`):** `2026-12-21T09:00:00+07:00`
- **Độ dài ước tính:** ~10 giây (24 từ)
- **Ghi chú:** Chào hỏi ngắn, KHÔNG có task.

**Lời thoại (đọc theo thứ tự):**

| # | Người nói | Câu đọc |
|---|---|---|
| 1 | Trung | Chào mọi người, hôm nay mình họp nhanh thôi. |
| 2 | Hà | Ừ, chào Trung. |
| 3 | Hà | Mình vào rồi đây. |
| 4 | Trung | Cảm ơn mọi người, hẹn gặp lại sau. |

**Gold tasks:** không có.

---

