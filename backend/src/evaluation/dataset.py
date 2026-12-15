"""Bộ dữ liệu đánh giá có nhãn.

Mỗi mẫu gồm một đoạn audio (tuỳ chọn), transcript tham chiếu do người làm, và
danh sách task đúng. Kế hoạch mục 8.1 yêu cầu bộ test có nhãn để tính WER và
precision/recall — đây là định dạng cho bộ đó.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


class DatasetError(ValueError):
    pass


@dataclass
class Sample:
    name: str
    reference_transcript: str
    gold_tasks: list[dict] = field(default_factory=list)
    meeting_time_iso: Optional[str] = None
    audio: Optional[Path] = None
    hypothesis_transcript: Optional[str] = None


def load_dataset(path: Path) -> list[Sample]:
    """Đọc file JSON (một danh sách mẫu) và kiểm tra các trường bắt buộc."""
    path = Path(path)
    if not path.exists():
        raise DatasetError(f"Không tìm thấy bộ dữ liệu: {path}")

    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise DatasetError("File bộ dữ liệu phải là một mảng JSON các mẫu")

    samples: list[Sample] = []
    for index, item in enumerate(raw):
        name = item.get("name") or f"sample_{index + 1}"
        reference = (item.get("reference_transcript") or "").strip()
        if not reference:
            raise DatasetError(f"Mẫu '{name}' thiếu reference_transcript")

        gold_tasks = item.get("gold_tasks") or []
        if not isinstance(gold_tasks, list):
            raise DatasetError(f"Mẫu '{name}': gold_tasks phải là mảng")

        for task in gold_tasks:
            if not task.get("task_description"):
                raise DatasetError(
                    f"Mẫu '{name}': mỗi gold task cần có task_description"
                )

        audio = item.get("audio")
        samples.append(
            Sample(
                name=name,
                reference_transcript=reference,
                gold_tasks=gold_tasks,
                meeting_time_iso=item.get("meeting_time_iso"),
                audio=(path.parent / audio) if audio else None,
                hypothesis_transcript=item.get("hypothesis_transcript"),
            )
        )
    return samples
