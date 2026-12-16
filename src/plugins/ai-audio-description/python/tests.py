"""Testes do plugin ai-audio-description. Rodar a partir desta pasta:
    python -m unittest tests
"""

import json
import tempfile
import unittest
from pathlib import Path

from aiad_engine import ad
from local_asr import SubtitleSpeech


class GapTests(unittest.TestCase):
    def test_find_gaps_pads_speech_boundaries(self):
        segments = [ad.Segment(1.0, 2.0, "a"), ad.Segment(5.0, 6.0, "b")]
        # 0.15-0.85 fica de fora: menor que MIN_GAP (1.2s).
        self.assertEqual(
            ad.find_gaps(segments, 10.0),
            [ad.Gap(2.15, 4.85), ad.Gap(6.15, 9.85)],
        )

    def test_find_gaps_uses_word_timing_inside_a_long_phrase(self):
        segment = ad.Segment(0.0, 10.0, "fala longa", ((0.0, 2.0), (7.0, 10.0)))
        self.assertEqual(ad.find_gaps([segment], 10.0), [ad.Gap(2.15, 6.85)])

    def test_split_gaps_avoids_short_pieces(self):
        gaps = [ad.Gap(0.0, 10.0)]
        pieces = ad.split_gaps_on_shots(gaps, [1.0, 5.0])
        self.assertEqual(pieces, [ad.Gap(0.0, 5.0), ad.Gap(5.0, 10.0)])

    def test_build_cues_never_overlap(self):
        descriptions = [
            ad.Description(ad.Gap(1.0, 4.0), "um"),
            ad.Description(ad.Gap(3.0, 6.0), "dois"),
        ]
        cues = ad.build_cues(descriptions, 10.0)
        self.assertEqual([(c.start, c.end) for c in cues], [(1.0, 4.0), (4.0, 6.0)])


class SubtitleSpeechTests(unittest.TestCase):
    def test_reads_begin_or_start_and_skips_empty_spans(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "segs.json"
            path.write_text(
                json.dumps([
                    {"begin": 1.0, "end": 2.5, "text": " Zazu? "},
                    {"start": 4.0, "end": 5.0, "text": "Majestade"},
                    {"begin": 6.0, "end": 6.0, "text": "vazio"},
                ]),
                encoding="utf-8",
            )
            segments = SubtitleSpeech(path).transcribe("ignorado.wav")
        self.assertEqual(
            [(s.start, s.end, s.text) for s in segments],
            [(1.0, 2.5, "Zazu?"), (4.0, 5.0, "Majestade")],
        )
        self.assertEqual(ad._as_segments(segments)[0].speech_spans, ())


if __name__ == "__main__":
    unittest.main()
