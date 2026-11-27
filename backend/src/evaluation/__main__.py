"""CLI đánh giá hệ thống theo mục 8 của kế hoạch.

Chạy từ gốc repo:

    python -m backend.src.evaluation                      # bộ dữ liệu mặc định
    python -m backend.src.evaluation --dataset duongdan.json
    python -m backend.src.evaluation --operational        # chỉ số HCI từ DB
    python -m backend.src.evaluation --json               # xuất JSON

Chế độ bộ dữ liệu cần LLM đã cấu hình trong backend/.env (LLM_BASE_URL,
LLM_API_KEY, LLM_MODEL). Nếu mẫu đã có sẵn transcript dự đoán thì không cần
ASR; nếu chỉ có audio thì cần Gipformer chạy được.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .. import db, pipeline
from . import metrics, operational
from .dataset import DatasetError, Sample, load_dataset

DEFAULT_DATASET = Path(__file__).resolve().parent / "data" / "sample.json"

RESET, BOLD, DIM = "\033[0m", "\033[1m", "\033[2m"


def _pct(value) -> str:
    return "—" if value is None else f"{value * 100:.1f}%"


def _num(value, digits: int = 1) -> str:
    return "—" if value is None else f"{value:.{digits}f}"


# ------------------------------------------------------------ bộ dữ liệu
def _hypothesis_for(sample: Sample) -> tuple[str, str]:
    """Trả về (transcript dự đoán, nguồn)."""
    if sample.hypothesis_transcript:
        return sample.hypothesis_transcript, "file"

    if sample.audio and sample.audio.exists():
        asr = pipeline.get_asr()
        if asr is None:
            raise RuntimeError(
                "Cần ASR để phiên âm audio nhưng Gipformer không khởi tạo được. "
                "Xem log, hoặc thêm hypothesis_transcript vào mẫu để chạy offline."
            )
        samples, rate = pipeline.read_wav(sample.audio)
        parts = [
            asr.transcribe(chunk, sample_rate=rate)
            for _start, _end, chunk in pipeline.split_speech(samples)
        ]
        return " ".join(part for part in parts if part), "asr"

    # Không có audio lẫn transcript dự đoán: coi như transcript hoàn hảo,
    # chỉ đánh giá chất lượng trích xuất task của LLM.
    return sample.reference_transcript, "reference"


def _extract_tasks(sample: Sample, transcript: str) -> list[dict]:
    from ..LLM_Wrapper.llm_wrapper import LLMWrapper
    from ..db import TranscriptEntry

    wrapper = LLMWrapper()
    entries = [
        TranscriptEntry(
            session_id="eval",
            user_id="eval",
            user_name="",
            timestamp_ms=0,
            text=transcript,
            source="voice",
        )
    ]
    analysis = wrapper.analyze_meeting(entries, meeting_time_iso=sample.meeting_time_iso)
    return [task.model_dump() for task in analysis.tasks]


def run_dataset(path: Path, isolate_llm: bool) -> dict:
    samples = load_dataset(path)
    rows = []

    for sample in samples:
        hypothesis, source = _hypothesis_for(sample)
        score = metrics.wer(sample.reference_transcript, hypothesis)
        char_rate = metrics.cer(sample.reference_transcript, hypothesis)

        predicted = _extract_tasks(sample, hypothesis)
        task_score = metrics.evaluate_tasks(predicted, sample.gold_tasks)

        row = {
            "name": sample.name,
            "transcript_source": source,
            "wer": score["wer"],
            "cer": char_rate,
            "wer_detail": score,
            "precision": task_score["precision"],
            "recall": task_score["recall"],
            "f1": task_score["f1"],
            "field_accuracy": task_score["field_accuracy"],
            "predicted_tasks": task_score["predicted_count"],
            "gold_tasks": task_score["gold_count"],
        }

        if isolate_llm:
            # Chạy LLM trên transcript tham chiếu để tách lỗi LLM khỏi lỗi ASR.
            perfect = _extract_tasks(sample, sample.reference_transcript)
            ideal = metrics.evaluate_tasks(perfect, sample.gold_tasks)
            row["f1_on_reference"] = ideal["f1"]

        rows.append(row)
        print(f"  ✓ {sample.name}", file=sys.stderr)

    return {
        "dataset": str(path),
        "samples": rows,
        "summary": {
            "wer": metrics.aggregate([row["wer"] for row in rows]),
            "f1": metrics.aggregate([row["f1"] for row in rows]),
            "precision": metrics.aggregate([row["precision"] for row in rows]),
            "recall": metrics.aggregate([row["recall"] for row in rows]),
        },
    }


# ---------------------------------------------------------------- báo cáo
def print_dataset_report(result: dict) -> None:
    print()
    print(f"{BOLD}=== ĐÁNH GIÁ KỸ THUẬT ==={RESET}")
    print(f"{DIM}(WER tính theo từ; transcript đã chuẩn hoá dấu câu){RESET}")
    print()
    header = f"{'Mẫu':<22}{'WER':>8}{'CER':>8}{'P':>8}{'R':>8}{'F1':>8}{'task đúng':>11}"
    print(header)
    print("-" * len(header))

    for row in result["samples"]:
        found = f"{row['predicted_tasks']}/{row['gold_tasks']}"
        print(
            f"{row['name'][:21]:<22}"
            f"{_pct(row['wer']):>8}"
            f"{_pct(row['cer']):>8}"
            f"{_pct(row['precision']):>8}"
            f"{_pct(row['recall']):>8}"
            f"{_pct(row['f1']):>8}"
            f"{found:>11}"
        )

    summary = result["summary"]
    print("-" * len(header))
    print(
        f"{'Trung bình':<22}"
        f"{_pct(summary['wer']['mean']):>8}"
        f"{'':>8}"
        f"{_pct(summary['precision']['mean']):>8}"
        f"{_pct(summary['recall']['mean']):>8}"
        f"{_pct(summary['f1']['mean']):>8}"
    )

    print()
    print(f"{BOLD}Độ chính xác từng trường{RESET} (trên các cặp task ghép được)")
    field_header = f"{'Mẫu':<22}{'assignee':>12}{'due_date':>12}{'priority':>12}"
    print(field_header)
    print("-" * len(field_header))
    for row in result["samples"]:
        accuracy = row["field_accuracy"]
        print(
            f"{row['name'][:21]:<22}"
            f"{_pct(accuracy.get('assignee')):>12}"
            f"{_pct(accuracy.get('due_date_iso')):>12}"
            f"{_pct(accuracy.get('priority')):>12}"
        )


def print_operational_report(result: dict) -> None:
    print()
    print(f"{BOLD}=== CHỈ SỐ HCI ==={RESET}")
    print(f"{DIM}(đo từ dữ liệu hệ thống ghi; không thay thế khảo sát người dùng){RESET}")
    print()
    print(f"Số phiên: {result['sessions']}")

    rows = {
        "Thời gian kiểm tra task (s)": result["verification_seconds"],
        "Correction rate": result["correction_rate"],
        "Độ trễ xử lý (s)": result["latency_seconds"],
    }
    header = f"{'Chỉ số':<32}{'n':>5}{'trung vị':>12}{'tb':>10}{'min':>10}{'max':>10}"
    print(header)
    print("-" * len(header))
    for label, stat in rows.items():
        if stat["count"] == 0:
            print(f"{label:<32}{0:>5}{'—':>12}{'—':>10}{'—':>10}{'—':>10}")
            continue
        print(
            f"{label:<32}{stat['count']:>5}"
            f"{_num(stat['median']):>12}{_num(stat['mean']):>10}"
            f"{_num(stat['min']):>10}{_num(stat['max']):>10}"
        )

    print()
    print(f"{BOLD}Chi tiết từng phiên{RESET}")
    detail = f"{'Phiên':<38}{'task':>6}{'sửa':>6}{'từ chối':>9}{'kiểm tra(s)':>13}"
    print(detail)
    print("-" * len(detail))
    for row in result["per_session"]:
        print(
            f"{row['session_id'][:37]:<38}"
            f"{row['tasks_total']:>6}"
            f"{row['tasks_edited']:>6}"
            f"{row['tasks_rejected']:>9}"
            f"{_num(row['verification_seconds']):>13}"
        )


# ---------------------------------------------------------------------- main
def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Đánh giá hệ thống theo kế hoạch mục 8")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument(
        "--operational", action="store_true", help="Chỉ tính chỉ số HCI từ DB"
    )
    parser.add_argument(
        "--isolate-llm",
        action="store_true",
        help="Chạy thêm LLM trên transcript tham chiếu để tách lỗi LLM khỏi lỗi ASR",
    )
    parser.add_argument("--sessions", type=int, default=50)
    parser.add_argument("--json", action="store_true", help="In JSON thay vì bảng")
    args = parser.parse_args(argv)

    db.init_db()

    if args.operational:
        session_ids = operational.list_sessions(args.sessions)
        result = operational.aggregate_sessions(session_ids)
        if args.json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            print_operational_report(result)
        return 0

    try:
        result = run_dataset(args.dataset, args.isolate_llm)
    except (DatasetError, RuntimeError) as exc:
        print(f"Lỗi: {exc}", file=sys.stderr)
        return 2

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print_dataset_report(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
