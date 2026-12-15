"""Phiên âm trực tiếp: cắt phát ngôn ngay khi audio còn đang chảy.

Khác với `pipeline.split_speech()` (chạy một lần trên cả file WAV sau khi họp),
ở đây bộ cắt nhận từng gói 100 ms và phát ra phát ngôn ngay khi phát hiện
khoảng lặng — nhờ vậy phụ đề hiện được trong lúc đang nói.

Gipformer là bộ nhận dạng offline (nhận cả đoạn rồi trả text), không phải
streaming thật. Cách làm ở đây là cắt nhỏ rồi phiên âm từng đoạn: đủ nhanh để
dùng như phụ đề, và không cần model khác.
"""

from __future__ import annotations

import os
from typing import Callable

import numpy as np

SAMPLE_RATE = 16000

VAD_THRESHOLD = float(os.getenv("VAD_THRESHOLD", "0.01"))
VAD_MIN_MS = float(os.getenv("VAD_MIN_MS", "450"))
VAD_SILENCE_MS = float(os.getenv("VAD_SILENCE_MS", "600"))
VAD_MAX_MS = float(os.getenv("VAD_MAX_MS", "20000"))
# Doan có quá ít tiếng nói thật (phần lớn là im lặng) thì bỏ.
VAD_MIN_SPEECH_RATIO = float(os.getenv("VAD_MIN_SPEECH_RATIO", "0.15"))

OnUtterance = Callable[[bytes, float, float], None]


def rms(pcm: bytes) -> float:
    samples = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
    if samples.size == 0:
        return 0.0
    return float(np.sqrt(np.mean(np.square(samples))))


class UtteranceSegmenter:
    """Nhận từng gói PCM, gọi `on_utterance(pcm, start_ms, duration_ms)` khi cắt xong."""

    def __init__(self, on_utterance: OnUtterance):
        self.on_utterance = on_utterance
        self._buffer: list[bytes] = []
        self._speaking = False
        self._start_ms = 0.0
        self._silence_ms = 0.0
        self._speech_ms = 0.0
        self._total_ms = 0.0
        self._last_ms = 0.0

    def feed(self, pcm: bytes, timestamp_ms: float) -> None:
        if not pcm:
            return

        # Nếu có khoảng ngắt dài giữa hai gói (vd người dùng tắt mic rồi bật lại),
        # cắt dứt điểm câu trước để không bị dính sang câu sau.
        if self._speaking and self._last_ms > 0 and (timestamp_ms - self._last_ms) >= VAD_SILENCE_MS:
            self._flush()
        self._last_ms = timestamp_ms

        chunk_ms = len(pcm) / 2 / SAMPLE_RATE * 1000
        loud = rms(pcm) > VAD_THRESHOLD

        if not self._speaking:
            if not loud:
                return
            self._speaking = True
            self._start_ms = timestamp_ms
            self._buffer = []
            self._silence_ms = 0.0
            self._speech_ms = 0.0
            self._total_ms = 0.0

        self._buffer.append(pcm)
        self._total_ms += chunk_ms
        if loud:
            self._speech_ms += chunk_ms
            self._silence_ms = 0.0
        else:
            self._silence_ms += chunk_ms

        if self._silence_ms >= VAD_SILENCE_MS or self._total_ms >= VAD_MAX_MS:
            self._flush()

    def flush(self) -> None:
        """Ép cắt phần còn lại — gọi khi ngắt kết nối hoặc đóng phòng."""
        if self._speaking:
            self._flush()

    def _flush(self) -> None:
        pcm = b"".join(self._buffer)
        start_ms = self._start_ms
        duration_ms = self._total_ms
        speech_ms = self._speech_ms

        self._buffer = []
        self._speaking = False
        self._silence_ms = 0.0
        self._speech_ms = 0.0
        self._total_ms = 0.0
        self._last_ms = 0.0

        # Quá ngắn (ho, gõ phím) hoặc phần lớn là im lặng.
        if speech_ms < VAD_MIN_MS:
            return
        if duration_ms > 0 and speech_ms / duration_ms < VAD_MIN_SPEECH_RATIO:
            return
        if not pcm:
            return

        self.on_utterance(pcm, start_ms, duration_ms)
