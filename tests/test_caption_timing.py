import copy, json, unittest, tempfile
from pathlib import Path
from unittest.mock import patch
import studio
from captioning import scene_spans,validate_manual

class CaptionTimingTests(unittest.TestCase):
    def test_manual_explicit_gaps(self):
        s={"narration":"unused","captions":[{"start":.2,"end":1.5,"text":"first"},{"start":2.5,"end":3.5,"text":"second"}]}
        cues,mode=scene_spans(s,4,1.25);self.assertEqual(mode,"manual")
        self.assertEqual(cues,[(.2,1.5,"first"),(2.5,3.5,"second")])
        with self.assertRaisesRegex(ValueError,"exceeds"):scene_spans(s,3)
    def test_invalid_cues(self):
        base={"start":0,"end":2,"text":"word"}
        for r in ([base,base],[dict(base,start=True)],[dict(base,end=float("nan"))],[dict(base,text="a\nb")],[dict(base,text="x"*77)]):
            with self.assertRaises(ValueError):validate_manual(r)
    def test_estimate_duration(self):
        cues,mode=scene_spans({"narration":"One sentence of words."},6,1.25)
        self.assertEqual(mode,"estimated narration duration");self.assertAlmostEqual(cues[-1][1],1.25)
    def test_sample_and_save(self):
        story=studio.validate(json.loads((studio.ROOT/"examples/percentage-demo.json").read_text()))
        self.assertEqual(len(story["scenes"]),4);self.assertTrue(all(s["captions"] for s in story["scenes"]))
        with tempfile.TemporaryDirectory(dir=studio.WORK) as d,patch.object(studio,"PROJECTS",Path(d)):
            saved=studio.save_project({"story":story});opened=studio.load_project(saved["id"])
            self.assertEqual(story["scenes"][2]["captions"],opened["story"]["scenes"][2]["captions"])
