"""Các chỉ số đánh giá ở mục 8.1 của kế hoạch.

Toàn bộ là hàm thuần: nhận chuỗi / danh sách, trả số. Không đọc DB, không gọi
mạng, nên test được độc lập và dùng lại được cho cả đánh giá thủ công.
"""

from __future__ import annotations

import re
import unicodedata
from difflib import SequenceMatcher
from typing import Iterable, Optional

_PUNCT_RE = re.compile(r"[^\w\s]", flags=re.UNICODE)
_SPACE_RE = re.compile(r"\s+")

DEFAULT_MATCH_THRESHOLD = 0.55


# ------------------------------------------------------------------ chuẩn hoá
def normalize_tokens(text: str) -> list[str]:
    """Tách từ để tính WER.

    Giữ nguyên dấu: "Minh" và "Mình" là hai từ khác nghĩa trong tiếng Việt,
    bỏ dấu sẽ che mất đúng loại lỗi hay gặp nhất.
    """
    text = unicodedata.normalize("NFC", text or "").lower()
    text = _PUNCT_RE.sub(" ", text)
    return [token for token in _SPACE_RE.split(text) if token]


def normalize_text(text: str) -> str:
    return " ".join(normalize_tokens(text))


# ---------------------------------------------------------------- WER / CER
def edit_ops(reference: list, hypothesis: list) -> tuple[int, int, int]:
    """Trả về (thay thế, xoá, thêm) giữa hai chuỗi token."""
    n, m = len(reference), len(hypothesis)
    # dp[i][j] = chi phí biến reference[:i] thành hypothesis[:j]
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        dp[i][0] = i
    for j in range(m + 1):
        dp[0][j] = j

    for i in range(1, n + 1):
        for j in range(1, m + 1):
            cost = 0 if reference[i - 1] == hypothesis[j - 1] else 1
            dp[i][j] = min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)

    subs = dels = ins = 0
    i, j = n, m
    while i > 0 or j > 0:
        if i > 0 and j > 0 and dp[i][j] == dp[i - 1][j - 1] + (
            0 if reference[i - 1] == hypothesis[j - 1] else 1
        ):
            if reference[i - 1] != hypothesis[j - 1]:
                subs += 1
            i, j = i - 1, j - 1
        elif i > 0 and dp[i][j] == dp[i - 1][j] + 1:
            dels += 1
            i -= 1
        else:
            ins += 1
            j -= 1
    return subs, dels, ins


def wer(reference: str, hypothesis: str) -> dict:
    """Word Error Rate = (S + D + I) / số từ tham chiếu."""
    ref = normalize_tokens(reference)
    hyp = normalize_tokens(hypothesis)
    subs, dels, ins = edit_ops(ref, hyp)
    total = len(ref)
    return {
        "wer": (subs + dels + ins) / total if total else 0.0,
        "substitutions": subs,
        "deletions": dels,
        "insertions": ins,
        "reference_words": total,
    }


def cer(reference: str, hypothesis: str) -> float:
    """Character Error Rate — hữu ích khi câu ngắn, WER dễ bị nhiễu."""
    ref = list(normalize_text(reference))
    hyp = list(normalize_text(hypothesis))
    subs, dels, ins = edit_ops(ref, hyp)
    return (subs + dels + ins) / len(ref) if ref else 0.0


# ----------------------------------------------------------------- trích task
def _similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, normalize_text(a), normalize_text(b)).ratio()


def _same_person(a: Optional[str], b: Optional[str]) -> bool:
    left, right = normalize_text(a or ""), normalize_text(b or "")
    if not left and not right:
        return True  # cả hai cùng "không xác định"
    return left == right


def match_tasks(
    predicted: Iterable[dict],
    gold: Iterable[dict],
    threshold: float = DEFAULT_MATCH_THRESHOLD,
) -> list[tuple[int, int, float]]:
    """Ghép task dự đoán với task tham chiếu, mỗi cái ghép tối đa một lần.

    Một cặp được coi là khớp khi cùng người phụ trách (hoặc cùng không rõ) và
    nội dung đủ giống nhau. Ghép theo điểm giảm dần để tránh trường hợp cặp
    giống nhất bị cặp khác "giành" mất.
    """
    predicted = list(predicted)
    gold = list(gold)

    candidates = []
    for i, pred in enumerate(predicted):
        for j, ref in enumerate(gold):
            if not _same_person(pred.get("assignee"), ref.get("assignee")):
                continue
            score = _similarity(
                pred.get("task_description") or "", ref.get("task_description") or ""
            )
            if score >= threshold:
                candidates.append((score, i, j))

    candidates.sort(reverse=True)
    used_pred, used_gold, pairs = set(), set(), []
    for score, i, j in candidates:
        if i in used_pred or j in used_gold:
            continue
        used_pred.add(i)
        used_gold.add(j)
        pairs.append((i, j, score))
    return pairs


def evaluate_tasks(
    predicted: Iterable[dict],
    gold: Iterable[dict],
    threshold: float = DEFAULT_MATCH_THRESHOLD,
) -> dict:
    """Precision / Recall / F1 và độ chính xác từng trường."""
    predicted = list(predicted)
    gold = list(gold)
    pairs = match_tasks(predicted, gold, threshold)

    matched = len(pairs)
    if not predicted and not gold:
        # Đoạn họp không có việc nào và model cũng không bịa ra việc nào —
        # đây là hành vi đúng, không phải 0 điểm.
        precision = recall = f1 = 1.0
    else:
        precision = matched / len(predicted) if predicted else 0.0
        recall = matched / len(gold) if gold else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0

    # Độ chính xác từng trường, chỉ tính trên các cặp đã ghép được.
    fields = {"assignee": 0, "due_date_iso": 0, "priority": 0}
    null_fields = {"assignee": 0, "due_date_iso": 0, "priority": 0}
    for i, j, _score in pairs:
        pred, ref = predicted[i], gold[j]
        for field in fields:
            pred_value, ref_value = pred.get(field), ref.get(field)
            if ref_value in (None, ""):
                null_fields[field] += 1
                if pred_value in (None, ""):
                    fields[field] += 1
            elif field == "due_date_iso":
                # So sánh theo ngày; giờ phút dễ nhiễu và ít ý nghĩa.
                if str(pred_value)[:10] == str(ref_value)[:10]:
                    fields[field] += 1
            elif normalize_text(str(pred_value or "")) == normalize_text(str(ref_value or "")):
                fields[field] += 1

    field_accuracy = {
        field: (fields[field] / matched if matched else 0.0) for field in fields
    }

    return {
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "matched": matched,
        "predicted_count": len(predicted),
        "gold_count": len(gold),
        "field_accuracy": field_accuracy,
        "gold_null_in_matched": null_fields,
        "pairs": pairs,
    }


def evidence_support(evidence: str, transcript_text: str) -> float:
    """Điểm bằng chứng có thật sự nằm trong transcript hay không (0..1).

    Đây chỉ là proxy tự động. Kế hoạch yêu cầu gán nhãn thủ công cho
    "evidence correctness" — dùng để lọc trước những câu đáng ngờ, không thay
    thế được đánh giá của người.
    """
    if not evidence or not transcript_text:
        return 0.0
    if normalize_text(evidence) and normalize_text(evidence) in normalize_text(transcript_text):
        return 1.0
    return _similarity(evidence, transcript_text)


def aggregate(values: list[float]) -> dict:
    """Trung bình, trung vị, min, max — dùng cho WER và độ trễ."""
    clean = [v for v in values if v is not None]
    if not clean:
        return {"count": 0, "mean": None, "median": None, "min": None, "max": None}
    ordered = sorted(clean)
    mid = len(ordered) // 2
    median = (
        ordered[mid]
        if len(ordered) % 2
        else (ordered[mid - 1] + ordered[mid]) / 2
    )
    return {
        "count": len(ordered),
        "mean": sum(ordered) / len(ordered),
        "median": median,
        "min": ordered[0],
        "max": ordered[-1],
    }
