import json
import unittest
from pathlib import Path
from PIL import ImageChops
import captioning
import studio
import world

ROOT=Path(__file__).resolve().parents[1]
def story():
    return json.loads((ROOT/"examples/sunset-editorial.json").read_text(encoding="utf-8"))

class EditorialTests(unittest.TestCase):
    def test_finish_retains_and_bounds_values(self):
        s=story();s["scenes"][0]["world"]["finish"].update(grain=100,bottom="bad",headline="injection")
        f=studio.validate(s)["scenes"][0]["world"]["finish"]
        self.assertEqual(f["grain"],.15);self.assertEqual(f["bottom"],"#212840");self.assertEqual(f["headline"],"hero")
        self.assertEqual(studio.validate(story())["caption_style"],"kinetic")
    def test_canvas_layers_occlude_subject_in_order(self):
        s=story();w=s["scenes"][0]["world"];w["items"].append({"asset":"canvas","shapes":[{"kind":"rect","x":0,"y":.65,"w":1,"h":.35,"fill":"#123456"}]})
        w.pop("finish");s["scenes"][0]["visual_style"]="editorial"
        sc=studio.validate(s)["scenes"][0]
        self.assertEqual(sum(i["asset"]=="canvas" for i in sc["world"]["items"]),2)
        frame=world.PreparedWorld(sc["world"],s["artwork"]).frame(sc,2,6,(360,640))
        self.assertEqual(frame.getpixel((150,590)),(18,52,86))
    def test_legacy_world_unchanged(self):
        s=story();s["scenes"][0]["visual_style"]="editorial";del s["scenes"][0]["world"]["finish"]
        self.assertNotIn("finish",studio.validate(s)["scenes"][0]["world"])
    def test_editorial_frame_repeatable_and_setup_rendered(self):
        data=studio.validate(story());sc=data["scenes"][0]
        w=world.PreparedWorld(sc["world"],data["artwork"])
        a=w.frame(sc,2,6,(360,640));b=w.frame(sc,2,6,(360,640));c=w.frame(sc,4,6,(360,640))
        self.assertIsNone(ImageChops.difference(a,b).getbbox())
        self.assertIsNotNone(ImageChops.difference(a,c).getbbox())
        self.assertIn(("grain",(360,640)),w.finish_cache)
    def test_kinetic_estimates_order_and_preserve_gaps(self):
        spans=[(.3,2.6,"A brighter day"),(3.1,4.2,"Same sky")]
        events=captioning.kinetic_events(spans)
        self.assertEqual(len(events),5)
        self.assertAlmostEqual(events[0][0],.3);self.assertAlmostEqual(events[2][1],2.6)
        self.assertAlmostEqual(events[3][0],3.1)
        self.assertTrue(all(a<b and "\\c&H66BDF7&" in t for a,b,t in events))
    def test_kinetic_escape_untrusted_text(self):
        ass=captioning.kinetic_ass([(0,1,r"{\pos(0,0)} hello")],720,1280)
        self.assertNotIn(r"\pos(",ass);self.assertIn("PlayResY: 1280",ass)
    def test_benchmark_narration_matches_manual_captions(self):
        for sc in story()['scenes']:
            self.assertEqual(sc['narration'], ' '.join(c['text'] for c in sc['captions']))
    def test_cinematic_world_defaults(self):
        s=story();del s["scenes"][0]["world"]["finish"]
        self.assertEqual(studio.validate(s)["scenes"][0]["world"]["finish"]["mode"],"editorial")
