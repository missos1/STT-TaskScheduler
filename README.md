# AI Meeting Assistant — Trợ lý ghi chú cuộc họp (`STT-TaskScheduler`)

> **Bài tập lớn học phần Tương tác người – máy (`INT2041 2`)** — Trường Đại học Công nghệ, ĐHQGHN  
> **Giảng viên hướng dẫn:** TS. Ngô Thị Duyên  
> **Nhóm thực hiện:** Hoàng Minh Đức (`24021411`) · Trương Đình Đức (`24021419`) · Đỗ Viết Hoàng (`24021483`) · Nguyễn Quang Trung (`22028270`)

**AI Meeting Assistant** là tiện ích mở rộng Chrome (**Manifest V3**) chạy song song với Google Meet, kết hợp **thu âm phân tán theo từng người**, **nhận dạng giọng nói tiếng Việt cục bộ (Gipformer 1.5)**, **LLM trích xuất biên bản & công việc có con người trong vòng lặp (Human-in-the-loop)** và **đồng bộ Google Calendar**.

---

## Mục lục

1. [Tính năng chính](#1-tính-năng-chính)
2. [Kiến trúc & Công nghệ](#2-kiến-trúc--công-nghệ)
3. [Cấu trúc thư mục](#3-cấu-trúc-thư-mục)
4. [Yêu cầu hệ thống](#4-yêu-cầu-hệ-thống)
5. [Hướng dẫn cài đặt](#5-hướng-dẫn-cài-đặt)
6. [Hướng dẫn chạy & sử dụng](#6-hướng-dẫn-chạy--sử-dụng)
7. [Kiểm thử & Bộ công cụ đánh giá HCI](#7-kiểm-thử--bộ-công-cụ-đánh-giá-hci)
8. [Xử lý sự cố thường gặp](#8-xử-lý-sự-cố-thường-gặp)

---

## 1. Tính năng chính

- **Thu âm phân tán theo từng người (không cần Speaker Diarization):** Mỗi thành viên tự cấp quyền và thu micro của chính mình bằng `AudioWorklet` (PCM 16 kHz mono, 100 ms/khung kèm mốc thời gian `float64`), gắn trực tiếp với `user_id` trên WebSocket.
- **Xử lý hai pha rõ ràng (gần thời gian thực + hậu kỳ):**
  - *Trong cuộc họp:* Máy chủ lưu tệp WAV riêng từng người (`backend/data/audio/{session}/{user}.wav`), cắt phát ngôn bằng VAD năng lượng và phiên âm trực tiếp bằng **Gipformer 1.5 68M RNNT** chạy cục bộ, phát phụ đề cho cả phòng (hỗ trợ đồng bộ `transcript_history` cho người vào muộn).
  - *Sau khi đóng phòng:* Chạy STT bù nếu còn thiếu, sau đó gọi LLM sinh **tóm tắt**, **danh sách quyết định** và **công việc nháp** theo lược đồ Pydantic có cấu trúc.
- **Thiết kế Human-Centered AI (AI-HCI):**
  - Mỗi công việc AI đề xuất kèm **trích dẫn câu thoại gốc (`source_transcript_ids`)** và nút **Xem lời thoại** (giữ hiển thị ngay cả khi đang mở form sửa).
  - Cảnh báo theo ngoại lệ: `Chưa rõ ai làm`, `Chưa nói khi nào xong`, `AI chưa chắc chắn` (`confidence = low`) và chặn hạn chót trước thời điểm cuộc họp.
  - Mọi thao tác **Lưu (Confirm)**, **Sửa inline (Edit)**, **Bỏ qua (Reject)** và **Hoàn tác (Undo)** được lưu bền vững ngay qua `PATCH` trước khi đẩy sang Google Calendar.
- **Đồng bộ Google Calendar:** Tạo sự kiện bằng Google OAuth token của người dùng (tự làm mới token khi hết hạn) và tự động gắn `attendees` theo email người phụ trách trong phòng.
- **Ghi nhật ký đánh giá HCI & tự phục hồi:** Lưu tự động `TaskEvent` (`review_started`, `confirm`, `edit` kèm `edit_duration_ms`, `reject`, `undo`) và `SessionMetric` (`stt_ms`, `llm_ms`); tự động khôi phục các phiên đang `processing` khi máy chủ khởi động lại.

---

## 2. Kiến trúc & Công nghệ

```text
┌─────────────────────────────┐       HTTP JSON       ┌──────────────────────────────────┐
│   Chrome Extension (MV3)    │ ◄───────────────────► │       Máy chủ FastAPI            │
│ • Side Panel (biên bản/việc)│                       │ • REST API (login, rooms, tasks) │
│ • Popup 420×680 (phòng chờ, │   WS (PCM + JSON)     │ • WebSocket /ws/meet             │
│   thu âm, phụ đề live)      │ ◄───────────────────► │ • Pipeline hậu kỳ + tự khôi phục │
│ • Background SW & AudioWork.│                       │ • SQLite (7 bảng) + WAV từng user│
└─────────────────────────────┘                       └───────────┬──────────────────────┘
                                                                  │
                    ┌─────────────────────────────────────────────┼──────────────────────────────┐
                    ▼                                             ▼                              ▼
     ┌────────────────────────────┐             ┌───────────────────────────┐    ┌───────────────────────────┐
     │ Gipformer 1.5 68M RNNT     │             │ LLM API (OpenAI-compat)   │    │ Google Calendar API v3    │
     │ (sherpa-onnx, GPU/CPU)     │             │ Tóm tắt & Task JSON       │    │ (OAuth Bearer + attendees)│
     └────────────────────────────┘             └───────────────────────────┘    └───────────────────────────┘
```

| Thành phần | Công nghệ chính |
| :--- | :--- |
| **Frontend (Chrome Extension)** | Chrome Manifest V3, React 19, Vite 8, Tailwind CSS 4, CRXJS, Web Audio API (`AudioWorklet`) |
| **Backend** | FastAPI, Uvicorn (`asyncio` + `asyncio.to_thread`), WebSocket |
| **Cơ sở dữ liệu** | SQLite + SQLModel (7 bảng: `User`, `MeetingSession`, `SessionParticipant`, `TranscriptEntry`, `TaskEntry`, `TaskEvent`, `SessionMetric`) |
| **Speech-to-Text cục bộ** | `sherpa-onnx`, `g-group-ai-lab/gipformer1.5-68M-rnnt` (tự tải từ Hugging Face) |
| **LLM & Lịch** | OpenAI Python SDK (tương thích Gemini / NVIDIA NIM / OpenAI), Google Calendar API v3 |

---

## 3. Cấu trúc thư mục

```text
STT-TaskScheduler/
├── backend/
│   ├── src/
│   │   ├── main.py                      # FastAPI: REST API, WebSocket, vòng đời phòng, metrics
│   │   ├── db.py                        # SQLModel: 7 bảng, khớp assignee -> email, TaskEvent
│   │   ├── pipeline.py                  # STT bù + LLM hậu kỳ + ghi SessionMetric
│   │   ├── streaming.py                 # Bộ cắt phát ngôn VAD năng lượng trực tiếp
│   │   ├── calendar_sync.py             # Tạo sự kiện Google Calendar kèm attendees
│   │   ├── config.py                    # Đọc .env, đường dẫn DB/Audio & hằng số trạng thái
│   │   ├── STT/asr_engine.py            # GipformerASRGPU (sherpa-onnx)
│   │   └── LLM_Wrapper/llm_wrapper.py   # Prompt, Pydantic schema, xử lý thẻ <think>
│   ├── scripts/
│   │   ├── test_backend_flow.py         # Kiểm thử end-to-end backend (dry-run Calendar)
│   │   ├── seed_hci_eval.py             # Tạo phiên thử nghiệm HCI Pha A (cài sẵn 4 lỗi AI)
│   │   └── export_hci_metrics.py        # Tổng hợp & xuất CSV chỉ số đánh giá HCI
│   ├── database/                        # Chứa meeting.db (tự khởi tạo khi chạy)
│   ├── data/audio/                      # Lưu WAV theo từng phiên & người nói
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── manifest.json                    # Chrome MV3 + Google OAuth2 (calendar.events)
│   ├── sidepanel.html / meeting-popup.html / mic-permission.html
│   ├── public/pcm-worklet.js            # AudioWorklet thu PCM Int16 16 kHz
│   ├── package.json
│   └── src/
│       ├── App.jsx / background.js
│       ├── components/                  # host/, join/, popup/, transcript/, summary/, tasks/
│       ├── content/meetMonitor.js
│       └── services/                    # auth.js, rooms.js, socket.js, summaryApi.js, settings.js
├── docs/
│   └── hci_evaluation_kit.md            # Bộ công cụ đánh giá HCI (Heuristic, Pha A/B, bảng hỏi)
├── hci_phase_a_metrics.csv              # Số liệu xuất từ thử nghiệm Pha A
├── server_dev_script.ps1                # Script chạy nhanh backend (PowerShell)
├── front_dev_script.ps1                 # Script chạy nhanh frontend dev (PowerShell)
└── check_db.ps1                         # Script mở nhanh SQLite meeting.db
```

---

## 4. Yêu cầu hệ thống

- **Python:** 3.10 trở lên (khuyến nghị dùng `venv` hoặc `conda`).
- **Node.js:** 18 trở lên (đi kèm `npm`).
- **Trình duyệt:** Google Chrome 114+ (hỗ trợ Side Panel & Manifest V3).
- **Phần cứng STT:** Khuyến nghị **GPU NVIDIA (CUDA)** để chạy Gipformer nhanh gần thời gian thực; máy không có GPU vẫn chạy được trên CPU bằng cách đặt `ASR_PROVIDER=cpu` trong `backend/.env`.
- **Tài khoản / API Key:**
  - API Key dịch vụ LLM tương thích chuẩn OpenAI (ví dụ: Gemini OpenAI-compatible endpoint hoặc NVIDIA NIM).
  - (Khuyến nghị) `HF_TOKEN` từ Hugging Face để tải mô hình Gipformer 1.5 ổn định, tránh giới hạn tốc độ tải.

---

## 5. Hướng dẫn cài đặt

### Bước 1: Clone mã nguồn

```bash
git clone https://github.com/missos1/STT-TaskScheduler.git
cd STT-TaskScheduler
```

### Bước 2: Cài đặt Backend (Python)

**Cách A — Dùng Python `venv` (Windows PowerShell):**

```powershell
python -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
```

**Cách B — Dùng Conda (khuyến nghị nếu dùng GPU CUDA trên Windows):**

```powershell
conda create -n RTTS_env python=3.12 -y
conda activate RTTS_env
pip install -r backend\requirements.txt
```

> **Lưu ý GPU trên Windows:** `backend/src/STT/asr_engine.py` tự động nạp thư mục DLL của `nvidia-cublas`, `nvidia-cudnn`, `nvidia-cuda-nvrtc` (hoặc `torch/lib`) trong môi trường Python hiện tại để tránh lỗi thiếu `cublasLt64_12.dll`. Nếu máy không có GPU NVIDIA, hãy đặt `ASR_PROVIDER=cpu` ở Bước 3.

### Bước 3: Cấu hình biến môi trường (`backend/.env`)

Sao chép tệp mẫu và điền thông tin:

```powershell
Copy-Item backend\.env.example backend\.env
```

Mở `backend/.env` và cấu hình các biến quan trọng:

| Biến môi trường | Bắt buộc | Mặc định | Mô tả |
| :--- | :---: | :---: | :--- |
| `LLM_BASE_URL` | Có | — | Base URL chuẩn OpenAI-compatible (vd: `https://generativelanguage.googleapis.com/v1beta/openai/` hoặc NVIDIA NIM). |
| `LLM_API_KEY` | Có | — | API key của nhà cung cấp LLM. |
| `LLM_MODEL` | Có | — | Tên mô hình (vd: `gemini-2.5-flash`). |
| `LLM_REASONING_EFFORT` | Không | `low` | Mức suy luận cho các mô hình reasoning (`low`/`medium`/`high`). |
| `LLM_TIMEOUT_SEC` | Không | `60` | Thời gian chờ tối đa (giây). Nên đặt `>= 120` nếu dùng mô hình reasoning chậm. |
| `LLM_MAX_RETRIES` | Không | `1` | Số lần thử lại tự động khi LLM trả lỗi tạm thời (như `503`). |
| `MAX_RESPONSE_TOKEN` | Không | `4096` | Giới hạn token đầu ra của LLM. |
| `HF_TOKEN` | Khuyến nghị | — | Token Hugging Face để tải `g-group-ai-lab/gipformer1.5-68M-rnnt` lần đầu. |
| `ASR_PROVIDER` | Không | `cuda` | Đặt `cpu` nếu máy không có GPU NVIDIA. |
| `DATABASE_URL` | Không | `sqlite:///backend/database/meeting.db` | Đường dẫn CSDL SQLite. |
| `VAD_THRESHOLD` | Không | `0.01` | Ngưỡng RMS nhận diện khung 100 ms có tiếng nói. |
| `VAD_MIN_MS` | Không | `450` | Thời lượng tối thiểu của một phát ngôn (ms). |
| `VAD_SILENCE_MS` | Không | `1000` | Độ dài khoảng lặng để chốt câu (ms). |
| `VAD_MAX_MS` | Không | `20000` | Độ dài tối đa trước khi cắt cưỡng bức (ms). |
| `VAD_MIN_SPEECH_RATIO` | Không | `0.15` | Tỷ lệ khung có tiếng nói tối thiểu trong đoạn. |

### Bước 4: Cài đặt & Build Frontend (Chrome Extension)

```powershell
cd frontend
npm install
npm run build
cd ..
```

Sau khi chạy `npm run build`, bản đóng gói tiện ích sẽ nằm trong thư mục `frontend/dist`.

### Bước 5: Nạp tiện ích lên Google Chrome

1. Mở Chrome và truy cập `chrome://extensions`.
2. Bật chế độ **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
3. Nhấn **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `frontend/dist`.
4. Ghim biểu tượng **Meeting Assistant** lên thanh công cụ Chrome.

---

## 6. Hướng dẫn chạy & sử dụng

### Khởi động Backend

Chạy từ **thư mục gốc của dự án** (`STT-TaskScheduler/`):

```powershell
# Đảm bảo đã kích hoạt venv hoặc conda (ví dụ: conda activate RTTS_env)
uvicorn backend.src.main:app --reload --host 0.0.0.0 --port 8000
```

Hoặc dùng nhanh script có sẵn trên Windows PowerShell:

```powershell
.\server_dev_script.ps1
```

- Máy chủ chạy mặc định tại `http://localhost:8000` (tài liệu OpenAPI tại `http://localhost:8000/docs`).
- **Lưu ý quan trọng:** Chỉ chạy **1 worker process** (mặc định của `uvicorn`) vì trạng thái phòng online và hàng đợi phiên âm nằm trong RAM tiến trình chính.

### Chế độ phát triển Frontend (tùy chọn)

Nếu muốn chỉnh sửa giao diện và build tự động (HMR qua CRXJS):

```powershell
.\front_dev_script.ps1
# hoặc: cd frontend && npm run dev
```

*(Khi dùng nhiều máy trong cùng mạng LAN hoặc Tailscale, mở phần cài đặt địa chỉ máy chủ trong tiện ích để đổi từ `localhost:8000` sang `<IP_MÁY_CHỦ>:8000`.)*

### Luồng sử dụng nhanh

1. **Mở Side Panel:** Nhấp vào biểu tượng **Meeting Assistant** trên Chrome (khi đang mở Google Meet hoặc tab bất kỳ).
2. **Đăng nhập Google:** Đăng nhập tài khoản Google (cấp quyền `profile`, `email`, `calendar.events`).
3. **Tạo hoặc vào phòng:**
   - *Chủ trì (Host):* Nhập tên cuộc họp → tạo phòng → chia sẻ mã phòng (`session_id`) và mở cửa sổ phòng chờ (Popup 420×680).
   - *Thành viên (Participant):* Nhập mã phòng → chọn micro → kiểm tra mức âm thanh trong phòng chờ.
4. **Bắt đầu ghi & xem phụ đề trực tiếp:** Chủ trì bấm **Bắt đầu ghi** → các thành viên tự động chuyển sang màn hình thu âm và theo dõi phụ đề tiếng Việt gắn tên người nói gần thời gian thực.
5. **Kết thúc & sinh biên bản:** Chủ trì bấm **Dừng** → hệ thống chạy STT bù (nếu cần) và gọi LLM tạo **Tóm tắt**, **Quyết định** và **Danh sách công việc nháp**.
6. **Rà soát & đồng bộ Google Calendar:** Kiểm tra trích dẫn câu thoại gốc (hoặc bấm **Xem lời thoại**), **Lưu (Confirm)** / **Sửa inline (Edit)** / **Bỏ qua (Reject)** / **Hoàn tác (Undo)**, rồi bấm gửi để tạo sự kiện lên Google Calendar (tự mời email người phụ trách).

---

## 7. Kiểm thử & Bộ công cụ đánh giá HCI

Tất cả lệnh sau chạy từ thư mục gốc `STT-TaskScheduler/` trong môi trường Python đã cài `backend/requirements.txt`:

### 1. Kiểm thử luồng Backend End-to-End (Dry-run Calendar)

Kiểm tra toàn bộ chuỗi *Seed lời thoại → LLM JSON schema → SQLite → REST API → Google Calendar payload* (mặc định chỉ in payload, **không** tạo sự kiện thật):

```powershell
python -m backend.scripts.test_backend_flow
```

Tùy chọn thêm: `--reset-db` (làm sạch DB trước khi chạy), `--google-token <OAUTH_TOKEN>` (thử gọi Calendar API thật).

### 2. Tạo phiên thử nghiệm HCI Pha A (cài sẵn 4 lỗi AI)

Tạo cuộc họp mẫu *"Họp chuẩn bị sự kiện Ngày hội Kỹ năng"* gồm 5 công việc AI đề xuất với **4 lỗi cố ý** (1 sai người làm, 1 sai hạn chót, 1 công việc ảo cần từ chối, 1 công việc thiếu hạn):

```powershell
# Tạo phiên mẫu cơ bản
python -m backend.scripts.seed_hci_eval

# Gắn phiên vào tài khoản tester để hiện ngay ở mục "Gần đây" trên Side Panel
python -m backend.scripts.seed_hci_eval --participant-user-id <USER_ID> --label P01
```

### 3. Xuất số liệu đánh giá HCI ra CSV

Tổng hợp từ bảng `TaskEvent`, `TaskEntry` và `SessionMetric` (`confirm/edit/reject/undo`, `avg_edit_sec`, `review_duration_sec`, `active_review_sec`, tỷ lệ phát hiện lỗi AI):

```powershell
python -m backend.scripts.export_hci_metrics --csv hci_phase_a_metrics.csv
```

> Xem chi tiết kịch bản đánh giá (Heuristic Evaluation, Pha A/B, bảng hỏi SUS & AI-HCI) tại [docs/hci_evaluation_kit.md](docs/hci_evaluation_kit.md).  
> Kết quả thử nghiệm bước đầu trên `n = 6` tester (`P01–P03, P06–P08`) ghi nhận: **87,5%** phát hiện lỗi chấm tự động (**79,2%** sau hậu kiểm ngữ nghĩa trên `TaskEvent`), **Perceived Control 4,08/5**, **Privacy & Consent 4,06/5**, **Perceived Trust & XAI 3,75/5**, và **SUS trung bình 60,42** (`SD = 13,36`).

### 4. Kiểm tra nhanh CSDL SQLite (PowerShell)

```powershell
.\check_db.ps1
```

---

## 8. Xử lý sự cố thường gặp

- **Lỗi thiếu DLL CUDA (`cublasLt64_12.dll` / Error 126) hoặc máy không có GPU:**
  Đặt `ASR_PROVIDER=cpu` trong `backend/.env` rồi khởi động lại backend (chạy CPU sẽ chậm hơn GPU nhưng hoạt động ổn định).
- **LLM trả lỗi `503` hoặc hết thời gian chờ:**
  Tăng `LLM_TIMEOUT_SEC=120` và `LLM_MAX_RETRIES=2` trong `backend/.env`, hoặc chuyển sang mô hình phản hồi nhanh hơn (như `gemini-2.5-flash`).
- **Tiện ích không thu được micro:**
  Mở quyền micro cho Chrome Extension khi cửa sổ `mic-permission.html` hiện ra; kiểm tra lại thiết bị đầu vào trong *Site settings* của Chrome.
- **Thành viên máy khác không kết nối được tới máy chủ:**
  Chạy backend với `--host 0.0.0.0 --port 8000`, mở cổng `8000` trên tường lửa Windows (hoặc dùng Tailscale), và cập nhật địa chỉ server (`<IP>:8000`) trong phần cài đặt của Extension.
- **Lần đầu chạy STT mất vài chục giây:**
  `huggingface_hub` đang tải trọng số mô hình `gipformer1.5-68M-rnnt` về cache cục bộ; các lần chạy sau sẽ nạp trực tiếp từ đĩa.
