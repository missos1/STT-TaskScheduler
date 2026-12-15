# Bộ Công Cụ Đánh Giá HCI — STT-TaskScheduler

Tài liệu này gom đầy đủ quy trình, kịch bản thử nghiệm, bảng hỏi và mẫu báo cáo bám sát **Chương 4, Chương 6, Chương 8 (Mục 8.4–8.5)** giáo trình *Tương tác người – máy* (Ngô Thị Duyên) và toàn bộ góp ý đánh giá của giảng viên.

---

## Phần 1. Đánh giá chuyên gia (Heuristic Evaluation — Định hình)

* **Cách thực hiện:** 3–5 người đánh giá độc lập đi qua 3 luồng chính (*Tạo/vào phòng & ghi âm → Rà soát/sửa task AI → Gửi Google Calendar*), đối chiếu 10 nguyên tắc Nielsen + nguyên tắc AI-HCI, sau đó họp gộp lỗi và chấm mức độ nghiêm trọng (**0**: không phải lỗi, **1**: thẩm mỹ, **2**: nhỏ, **3**: lớn, **4**: nghiêm trọng).

### Mẫu bảng tổng hợp cho báo cáo (đã điền sẵn các lỗi thực tế đã phát hiện & sửa)

| STT | Màn hình / Luồng | Vấn đề UX phát hiện | Nguyên tắc vi phạm | Mức độ (0–4) | Hành động đã khắc phục trước khi test người dùng |
| :-: | :--- | :--- | :--- | :-: | :--- |
| 1 | `TaskItem` | Task AI đề xuất không chỉ ra lấy từ câu thoại nào, người dùng khó kiểm chứng khi nghi ngờ AI sai | Minh bạch & Khả năng kiểm chứng (AI-HCI 8.4.4); Nhận diện thay vì ghi nhớ (#6) | **4** | Lưu `source_transcript_ids`, hiển thị trích đoạn câu thoại gốc dưới mỗi task kèm nút **Xem lời thoại** nhảy & highlight đúng dòng |
| 2 | `TaskItem` | Không phân biệt task AI chắc chắn vs. mơ hồ → dễ gây phụ thuộc mù quáng (over-reliance) | Tin cậy đúng mức / Calibrated Trust (AI-HCI 8.4.4) | **3** | Thêm trường `confidence` từ LLM, gắn nhãn màu cảnh báo `AI chưa chắc chắn` khi mức `low` |
| 3 | `TaskList` | Bấm `Lưu` sửa task chỉ lưu trên state trình duyệt, đóng mở lại side panel bị mất công sửa | Kiểm soát & Tự do (#3); Phòng ngừa lỗi (#5) | **4** | Thêm `PATCH /api/rooms/{id}/tasks/{task_id}` lưu ngay xuống SQLite khi Lưu / Sửa / Bỏ qua / Hoàn tác |
| 4 | `TaskEditForm` | Ô `Ai làm` phải gõ tay tên, dễ gõ lệch không khớp email người phụ trách khi mời Google Calendar | Nhận diện thay vì ghi nhớ (#6); Phòng ngừa lỗi (#5) | **3** | Gợi ý danh sách `participants` (`<datalist>`) và hiện rõ `Sẽ mời lịch tới: <email>` khi khớp |
| 5 | `CreateMeeting` | Tồn tại dropdown `Nhóm` và checkbox `Xin phép xóa` nhưng không gắn logic thật | Nhất quán & Tin cậy (#4) | **3** | Gỡ bỏ phần tử mockup giả; chuẩn bị thay bằng thông báo/đồng thuận Privacy & Consent |
| 6 | `MeetingResultPanel` | Mốc giờ lời thoại trừ từ `created_at` bị lệch nếu ngồi phòng chờ lâu | Tương thích thế giới thực (#2) | **2** | Đổi sang hiển thị giờ thực tế (`HH:MM:SS`) đồng bộ giữa live transcript và biên bản |
| 7 | `MeetingPopup` | Bấm *Mở phòng chờ* nhưng nhảy thẳng sang ghi âm, bỏ qua phòng chờ | Hiển thị trạng thái hệ thống (#1); Kiểm soát (#3) | **3** | Khôi phục `HostWaitingRoom` & `WaitingRoom` theo `room_state` thời gian thực qua WebSocket |

---

## Phần 2. Thử nghiệm người dùng — Pha A: Kịch bản có kiểm soát (Định lượng)

### 2.1. Mục tiêu & Chỉ số đo
* **Số người tham gia khuyến nghị:** 5–8 người (sinh viên/thành viên làm việc nhóm, chưa trực tiếp code phần giao diện này).
* **Chỉ số thu tự động từ backend (`export_hci_metrics.py`):**
  1. **Tỷ lệ phát hiện & sửa lỗi AI** (`ai_error_detection_rate` trên 4 lỗi cài sẵn).
  2. Số lượng & tỷ lệ **Confirm / Edit / Reject / Undo**.
  3. **Thời gian sửa trung bình mỗi task** (`avg_edit_sec`) và **tổng thời gian rà soát** (`review_duration_sec`).

### 2.2. Chuẩn bị trước mỗi lượt test (dành cho người điều phối)
1. Cho người tham gia đăng nhập Google vào Chrome Extension (để tạo `user_id` trong SQLite).
2. Chạy lệnh tạo phiên test riêng cho từng người (vd `P01`, `P02`...):
   ```powershell
   conda activate RTTS_env
   python -m backend.scripts.seed_hci_eval --participant-user-id <USER_ID> --label P01
   ```
3. Mở side panel → mục **Gần đây** → bấm vào cuộc họp **`[HCI Eval] Họp chuẩn bị Ngày hội Kỹ năng (P01)`**.

### 2.3. Đề bài đọc cho người tham gia (không tiết lộ có bao nhiêu lỗi)
> *"Bạn vừa tham gia một cuộc họp nhóm chuẩn bị cho sự kiện Ngày hội Kỹ năng. Hệ thống AI đã tự động tạo Tóm tắt, Danh sách việc (Tasks) và Lời thoại. Hãy mở tab **Việc**, rà soát toàn bộ các việc AI đề xuất (bạn có thể kiểm chứng lại bằng trích dẫn hoặc tab **Lời thoại**), rồi xử lý từng việc: **Lưu** nếu đúng, **Sửa** nếu sai/thiếu thông tin, hoặc **Bỏ qua** nếu việc đó không tồn tại trong cuộc họp. Khi xong hết, bấm gửi các việc đã duyệt."*

*(Khuyến khích người test vừa làm vừa nói suy nghĩ — **Think-aloud** — để ghi chú định tính.)*

### 2.4. Đáp án chuẩn 4 lỗi AI cài sẵn (chỉ người điều phối xem)
1. **Task 1 (Đúng):** Thiết kế poster truyền thông — Trần Minh Anh, hạn ngày mai 17:00 → **Confirm (Lưu)**.
2. **Task 2 (Lỗi #1 – Sai người làm & Lỗi #2 – Sai deadline):** Liên hệ mượn hội trường & thiết bị âm thanh, máy chiếu — AI ghi *Trần Minh Anh, thứ Bảy 09:00* → đúng phải sửa thành **Lê Văn Hùng, thứ Sáu 15:00** (**Edit**).
3. **Task 3 (Lỗi #3 – Task ảo / Hallucination):** In 200 bộ tài liệu giấy (`confidence: low`) — cuộc họp đã chốt bỏ để gửi bản mềm qua QR → phải bấm **Bỏ qua (Reject)**.
4. **Task 4 (Đúng):** Gửi thư mời chính thức cho diễn giả — Nguyễn Lan Anh, thứ Hai 10:00 → **Confirm (Lưu)**.
5. **Task 5 (Lỗi #4 – Thiếu deadline):** Đặt nước uống, bánh nhẹ & lập bảng dự trù chi phí (`confidence: low`, `due_date_iso: null`) — lời thoại nói rõ *20:00 ngày mai* → phải bấm **Thêm hạn / Sửa** (**Edit**).

### 2.5. Thu số liệu sau khi test xong
```powershell
python -m backend.scripts.export_hci_metrics --csv hci_phase_a_metrics.csv
```

---

## Phần 3. Thử nghiệm người dùng — Pha B: Hội thoại tự nhiên / Người thật (Định tính)

* **Số phiên:** 1–2 buổi họp nhóm thật (2–4 người/nhóm), thời lượng **5–10 phút/buổi**.
* **Đề tài gợi ý:** Lập kế hoạch tổ chức buổi thuyết trình/bảo vệ đồ án hoặc phân công công việc tuần tới (yêu cầu nói tự nhiên, có trao đổi qua lại, chốt ít nhất 3 đầu việc có người làm và thời hạn, và thử 1 lần *đổi ý giữa chừng*).
* **Quy trình:**
  1. Host tạo phòng → mọi người vào phòng chờ → Host bấm **Bắt đầu ghi** → họp tự nhiên 5–10 phút → Host bấm **Dừng ghi**.
  2. Chờ hệ thống tạo xong biên bản → để chính người tham gia tự rà soát Summary, Task, Lời thoại và xuất thử lên Google Calendar.
  3. Phỏng vấn nhanh 3–5 phút theo bộ câu hỏi dưới đây:
     * *Q1 (Trải nghiệm ghi âm & live transcript):* Phụ đề trực tiếp có giúp theo dõi cuộc họp hay gây xao nhãng không?
     * *Q2 (Minh bạch & phát hiện lỗi AI):* Khi AI trích xuất sai hoặc nhận dạng giọng nói nhầm, việc có trích dẫn câu thoại gốc và nút `Xem lời thoại` giúp bạn kiểm chứng nhanh hơn thế nào?
     * *Q3 (Privacy & Consent):* Bạn cảm thấy thế nào khi cuộc họp được ghi âm, lưu lời thoại và gửi sang dịch vụ AI bên ngoài (Gemini/LLM)? Bạn cần hệ thống thông báo hoặc cho phép kiểm soát thêm gì để yên tâm sử dụng thật?

---

## Phần 4. Bảng hỏi sau thử nghiệm (Copy thẳng vào Google Form)

*Thang điểm Likert 5 mức cho tất cả câu hỏi:* **1 = Hoàn toàn không đồng ý** → **5 = Hoàn toàn đồng ý**.

### A. System Usability Scale (SUS — 10 câu chuẩn)
1. Tôi nghĩ mình sẽ muốn sử dụng hệ thống này thường xuyên cho các cuộc họp nhóm.
2. Tôi thấy hệ thống này phức tạp một cách không cần thiết.
3. Tôi thấy hệ thống này dễ sử dụng.
4. Tôi nghĩ mình cần sự hỗ trợ của người có chuyên môn kỹ thuật để sử dụng hệ thống này.
5. Tôi thấy các chức năng trong hệ thống được tích hợp tốt với nhau.
6. Tôi thấy có quá nhiều điểm không nhất quán trong hệ thống này.
7. Tôi nghĩ hầu hết mọi người sẽ học cách sử dụng hệ thống này rất nhanh.
8. Tôi thấy hệ thống này rất rườm rà/khó thao tác khi sử dụng.
9. Tôi cảm thấy rất tự tin khi sử dụng hệ thống này.
10. Tôi phải học rất nhiều thứ trước khi có thể bắt đầu sử dụng hệ thống này.

> **Công thức tính điểm SUS (0–100):**
> * Câu lẻ (1, 3, 5, 7, 9): lấy `điểm − 1`
> * Câu chẵn (2, 4, 6, 8, 10): lấy `5 − điểm`
> * Cộng 10 giá trị lại rồi nhân `2.5` (≥ 68 là trên mức trung bình, ≥ 80 là tốt).

### B. Perceived Control — Cảm nhận quyền kiểm soát AI (4 câu)
11. Tôi cảm thấy mình hoàn toàn làm chủ được việc công việc nào được giữ lại, chỉnh sửa hoặc bỏ qua trước khi gửi lên lịch.
12. Khi AI trích xuất sai thông tin (người làm, hạn chót, nội dung), tôi có thể dễ dàng sửa lại hoặc hoàn tác.
13. Tôi không lo lắng việc AI tự ý gửi nhầm lịch khi tôi chưa xác nhận.
14. Các cảnh báo (thiếu người làm, thiếu hạn, AI chưa chắc chắn) giúp tôi biết chính xác chỗ nào cần can thiệp.

### C. Perceived Trust / Calibrated Trust — Mức độ tin cậy đúng mức (4 câu)
15. Phần trích dẫn câu thoại gốc và nút *Xem lời thoại* giúp tôi tin tưởng hơn vào độ chính xác của danh sách việc sau khi đã kiểm tra.
16. Tôi biết rõ khi nào có thể tin ngay gợi ý của AI và khi nào cần kiểm tra lại lời thoại gốc.
17. Nhìn chung, tôi tin tưởng sử dụng hệ thống này làm trợ lý hỗ trợ ghi nhận công việc sau cuộc họp.
18. Hệ thống giúp giảm công sức ghi chép mà vẫn giữ được độ chính xác chấp nhận được khi có bước tôi duyệt lại.

### D. Privacy & Consent — Quyền riêng tư & Đồng thuận (3 câu)
19. Tôi hiểu rõ cuộc họp đang được ghi âm và lời thoại sẽ được gửi tới dịch vụ AI bên ngoài để tóm tắt và trích xuất công việc.
20. Tôi cảm thấy yên tâm với cách hệ thống thông báo trạng thái ghi âm và xin sự đồng thuận trước khi bắt đầu.
21. Việc có thể tắt mic bất cứ lúc nào hoặc xóa bản ghi/lời thoại sau cuộc họp là rất cần thiết đối với tôi.

### E. Câu hỏi mở (Định tính)
22. Điểm bạn thích nhất ở hệ thống này là gì?
23. Điểm nào khiến bạn khó hiểu, mất thời gian hoặc chưa yên tâm nhất?
24. Nếu dùng trong các cuộc họp nhóm thật, bạn muốn cải thiện điều gì đầu tiên?

---

## Phần 5. Mẫu bảng tổng hợp kết quả cho báo cáo

| Người tham gia | Lỗi AI phát hiện (/4) | Confirm | Edit | Reject | Undo | TG sửa TB (giây) | Tổng TG rà soát (giây) | SUS (0–100) | Control TB (/5) | Trust TB (/5) | Privacy TB (/5) |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| P01 | | | | | | | | | | | |
| P02 | | | | | | | | | | | |
| P03 | | | | | | | | | | | |
| P04 | | | | | | | | | | | |
| P05 | | | | | | | | | | | |
| **Trung bình ± SD** | | | | | | | | | | | |
