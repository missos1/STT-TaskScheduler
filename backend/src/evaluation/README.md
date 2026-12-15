# Module đánh giá

Cài đặt các chỉ số ở **mục 8 của kế hoạch** (Đánh giá kỹ thuật và HCI).

## Chạy

Từ gốc repo:

```bash
python -m backend.src.evaluation                    # bộ dữ liệu mẫu
python -m backend.src.evaluation --dataset path.json
python -m backend.src.evaluation --operational      # chỉ số HCI từ DB
python -m backend.src.evaluation --json             # xuất JSON để vẽ biểu đồ
```

Bộ dữ liệu 12 mẫu kèm kịch bản thu âm nằm ở thư mục `evaluation/` (gốc repo);
xem `evaluation/README.md` để biết cách thu âm và chạy.

## Hai nhóm chỉ số

### 1. Kỹ thuật (mục 8.1) — từ bộ dữ liệu có nhãn

| Chỉ số | Cách tính |
|---|---|
| WER / CER | So transcript dự đoán với transcript tham chiếu, chuẩn hoá dấu câu, **giữ nguyên dấu tiếng Việt** |
| Precision / Recall / F1 | Ghép task dự đoán với task đúng theo người phụ trách + độ giống nội dung |
| Field-level accuracy | Tính riêng `assignee`, `due_date_iso`, `priority` trên các cặp đã ghép |
| Evidence | `metrics.evidence_support()` — proxy tự động, **không thay** gán nhãn thủ công |

Muốn tách lỗi LLM khỏi lỗi ASR thì thêm `--isolate-llm`: nó chạy thêm LLM trên
transcript tham chiếu và in `f1_on_reference`.

### 2. HCI (mục 8.2) — từ dữ liệu hệ thống đã ghi

| Chỉ số | Nguồn |
|---|---|
| Thời gian kiểm tra task | `review_started` → lần confirm/reject cuối |
| Correction rate | Số task bị sửa hoặc từ chối / tổng task |
| Độ trễ xử lý | `closed_at` → `ready_at`, kèm thời lượng STT và LLM riêng |

**Không thay thế được khảo sát người dùng.** SUS, perceived control, trust và
phỏng vấn vẫn phải làm bằng bảng hỏi với 5–10 người theo kế hoạch.

## Định dạng bộ dữ liệu

```json
[
  {
    "name": "phan-cong-ro-rang",
    "meeting_time_iso": "2026-11-20T09:00:00+07:00",
    "reference_transcript": "Minh sẽ hoàn thành giao diện đăng nhập trước thứ Sáu tuần này.",
    "gold_tasks": [
      {
        "task_description": "Hoàn thành giao diện đăng nhập",
        "assignee": "Minh",
        "due_date_iso": "2026-11-20",
        "priority": "medium"
      }
    ],
    "audio": "audio/phan-cong-ro-rang.wav",
    "hypothesis_transcript": "…"
  }
]
```

- `audio`: tuỳ chọn. Không có thì phải có `hypothesis_transcript`.
- `hypothesis_transcript`: transcript dự đoán đã lưu sẵn — cho phép chạy đánh
  giá hoàn toàn offline, không cần GPU lẫn API.
- `meeting_time_iso`: mốc thời gian để LLM quy đổi "thứ Sáu tuần này".

## Ghi chú

- `"Minh"` và `"Mình"` là hai từ khác nhau — hàm chuẩn hoá cố ý **không bỏ
  dấu**, vì đây đúng là loại lỗi hay gặp nhất khi phiên âm tiếng Việt.
- Đoạn họp không có việc nào mà model cũng không bịa ra việc nào được tính
  **100%**, không phải 0%.
- Chỉ số HCI đọc từ hai bảng mới `taskevent` và `sessionmetric`. Hai bảng này
  được `create_all()` tự tạo, **không cần xoá DB cũ**.
