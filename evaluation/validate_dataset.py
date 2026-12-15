# -*- coding: utf-8 -*-
"""Kiem tra dataset.json theo dung quy tac cua backend/src/evaluation/dataset.py.

Chay:  python validate_dataset.py
"""
import json
import sys
import unicodedata
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE / "dataset.json"


def norm(text):
    text = unicodedata.normalize("NFC", text or "").lower()
    return " ".join(text.split())


def main():
    raw = json.loads(DATA.read_text(encoding="utf-8"))
    errors, warnings = [], []
    if not isinstance(raw, list):
        print("LOI: dataset phai la mot mang JSON")
        sys.exit(1)

    names = set()
    for i, item in enumerate(raw):
        name = item.get("name") or f"sample_{i + 1}"
        if name in names:
            errors.append(f"{name}: trung ten")
        names.add(name)

        ref = (item.get("reference_transcript") or "").strip()
        if not ref:
            errors.append(f"{name}: thieu reference_transcript")

        iso = item.get("meeting_time_iso")
        if not iso:
            warnings.append(f"{name}: khong co meeting_time_iso (LLM khong quy doi duoc han tuong doi)")
        else:
            try:
                datetime.fromisoformat(iso)
            except ValueError:
                errors.append(f"{name}: meeting_time_iso khong hop le: {iso}")

        tasks = item.get("gold_tasks") or []
        if not isinstance(tasks, list):
            errors.append(f"{name}: gold_tasks phai la mang")
            continue
        for t in tasks:
            if not (t.get("task_description") or "").strip():
                errors.append(f"{name}: co gold task thieu task_description")
            if t.get("priority") not in ("low", "medium", "high"):
                errors.append(f"{name}: priority khong hop le: {t.get('priority')}")
            due = t.get("due_date_iso")
            if due is not None:
                try:
                    datetime.strptime(str(due)[:10], "%Y-%m-%d")
                except ValueError:
                    errors.append(f"{name}: due_date_iso khong hop le: {due}")
            assignee = t.get("assignee")
            if assignee and norm(assignee) not in norm(ref):
                warnings.append(f"{name}: assignee '{assignee}' khong xuat hien trong transcript")

        audio = item.get("audio")
        if audio:
            p = (HERE / audio)
            if not p.exists():
                warnings.append(f"{name}: chua co audio {audio}")
            elif p.suffix.lower() != ".wav":
                errors.append(f"{name}: audio phai la .wav")

    print(f"So mau: {len(raw)}")
    print(f"Tong gold tasks: {sum(len(x.get('gold_tasks') or []) for x in raw)}")
    print(f"Tong tu: {sum(len((x.get('reference_transcript') or '').split()) for x in raw)}")
    for e in errors:
        print("LOI   :", e)
    for w in warnings:
        print("CANH BAO:", w)
    print("OK" if not errors else "CO LOI")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
