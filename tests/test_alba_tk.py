import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from alba_tk import state_for  # noqa: E402  (não precisa de Tk)


class AlbaStateTests(unittest.TestCase):
    def test_mood_and_needle_follow_focus(self):
        self.assertEqual(state_for(False, False, None, 0), ('neutral', 0.0))
        self.assertEqual(state_for(True, False, 'focus', 0), ('happy', 0.0))
        self.assertEqual(state_for(True, False, 'study', 0), ('happy', 0.0))
        mood, needle = state_for(True, False, 'distraction', 0)
        self.assertEqual(mood, 'worried')
        self.assertLess(needle, -20)
        self.assertEqual(state_for(True, True, 'focus', 0)[0], 'tired')
        self.assertEqual(state_for(True, False, 'focus', 120)[0], 'tired')
        self.assertEqual(state_for(True, False, 'distraction', 0, cheering=True), ('cheer', 0.0))


if __name__ == '__main__':
    unittest.main()
