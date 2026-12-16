import unittest
from types import SimpleNamespace

from transcribe import _speech_segment, compression_ratio, replace_repetitive_segments

LOOP = "doce de, " * 40
GOOD = "Você viu a nova padaria que abriu? Eu não falei que era rápido."


def segment(text, start, end):
    return {"text": text, "start": start, "end": end, "type": "speech"}


class RepetitionGuardTest(unittest.TestCase):
    def test_compression_ratio_separates_loop_from_speech(self):
        self.assertGreater(compression_ratio(LOOP), 2.4)
        self.assertLess(compression_ratio(GOOD), 2.4)
        self.assertLess(compression_ratio("Lançar! Lançar! Lançar!"), 2.4)
        self.assertEqual(compression_ratio(""), 0.0)

    def test_no_loop_keeps_segments_and_never_retranscribes(self):
        def fail(_begin, _end):
            raise AssertionError("não devia transcrever de novo")

        segments = [segment(GOOD, 0.0, 2.0)]
        self.assertEqual(replace_repetitive_segments(segments, fail), segments)

    def test_replaces_only_the_loop_without_invading_neighbours(self):
        windows = []

        def retranscribe(begin, end):
            windows.append((begin, end))
            return [segment("Doce de coco!", 2.5, 3.5)]

        result = replace_repetitive_segments(
            [segment(GOOD, 0.0, 2.0), segment(LOOP, 2.1, 5.0), segment(GOOD, 5.1, 6.0)],
            retranscribe,
        )
        self.assertEqual(windows, [(2.0, 5.1)])
        self.assertEqual(
            result,
            [segment(GOOD, 0.0, 2.0), segment("Doce de coco!", 2.5, 3.5), segment(GOOD, 5.1, 6.0)],
        )

    def test_loop_at_the_edges_has_padding(self):
        windows = []
        replace_repetitive_segments(
            [segment(LOOP, 1.0, 5.0)],
            lambda begin, end: windows.append((begin, end)) or [],
        )
        self.assertEqual(windows, [(0.7, 5.3)])

    def test_drops_a_loop_if_retry_is_empty_or_still_repetitive(self):
        for answer in ([], [segment(LOOP, 0.0, 1.0)]):
            self.assertEqual(
                replace_repetitive_segments([segment(LOOP, 0.0, 1.0)], lambda _b, _e: answer),
                [],
            )

    def test_speech_segment_uses_word_times_and_skips_empty_text(self):
        words = [SimpleNamespace(start=1.2, end=1.5), SimpleNamespace(start=1.6, end=1.9)]
        self.assertEqual(
            _speech_segment(SimpleNamespace(start=1.0, end=2.0, text=" Oi. ", words=words)),
            segment("Oi.", 1.2, 1.9),
        )
        self.assertIsNone(_speech_segment(SimpleNamespace(start=1.0, end=2.0, text="  ", words=None)))


if __name__ == "__main__":
    unittest.main()
