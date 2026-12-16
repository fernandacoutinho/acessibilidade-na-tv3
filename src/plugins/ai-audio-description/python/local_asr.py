"""Fontes de fala para o engine de AD, sem serviços Microsoft.

O engine (aiad_engine.ad) espera de `speech.transcribe(wav)` uma lista de objetos
com `start`, `end`, `text` e `speech_spans` (intervalos de fala por palavra).
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from aiad_engine.ad import Segment


def _log(message: str) -> None:
    print(message, file=sys.stderr, flush=True)


class WhisperSpeech:
    """Transcrição local com faster-whisper e timestamps por palavra."""

    def __init__(self, model_size: str = "small", language: str = "pt") -> None:
        self.model_size = model_size
        self.language = language

    def transcribe(self, wav: str | Path) -> list[Segment]:
        from faster_whisper import WhisperModel

        device = os.environ.get("WHISPER_DEVICE", "cpu")
        compute_type = "float16" if device == "cuda" else "int8"
        _log(f"[Whisper] modelo {self.model_size} em {device.upper()} ({compute_type})")
        model = WhisperModel(self.model_size, device=device, compute_type=compute_type)
        fw_segments, _info = model.transcribe(
            str(wav),
            language=self.language,
            beam_size=5,
            temperature=0.0,
            condition_on_previous_text=False,
            vad_filter=True,
            vad_parameters=dict(min_silence_duration_ms=400),
            word_timestamps=True,
        )
        segments = []
        for item in fw_segments:
            spans = tuple(
                (float(word.start), float(word.end))
                for word in (item.words or ())
                if word.end > word.start
            )
            segments.append(
                Segment(float(item.start), float(item.end), item.text.strip(), spans)
            )
        return segments


class SubtitleSpeech:
    """Reaproveita uma legenda já existente no projeto (sem nova transcrição)."""

    def __init__(self, segments_json: str | Path) -> None:
        self.path = Path(segments_json)

    def transcribe(self, _wav: str | Path) -> list[Segment]:
        items = json.loads(self.path.read_text(encoding="utf-8"))
        segments = []
        for item in items:
            start = float(item.get("begin", item.get("start", 0.0)))
            end = float(item["end"])
            if end > start:
                segments.append(Segment(start, end, str(item.get("text", "")).strip()))
        _log(f"[Legenda] {len(segments)} segmentos reaproveitados da legenda do projeto")
        return segments
