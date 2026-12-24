import unittest
from music_sync import (onset_estimates,tempo_estimate,map_markers,suggest_visual_sync,
                        mix_filter,analyze_authorized)

class MusicSyncTests(unittest.TestCase):
    def test_observed_onsets_only(self):
        self.assertEqual(onset_estimates([0]*200),[])
        envelope=[.02]*201
        for i in range(25,200,25):envelope[i]=.3
        hits=onset_estimates(envelope)
        self.assertEqual(hits,[.5,1,1.5,2,2.5,3,3.5])
        self.assertEqual(tempo_estimate(hits)["approximate_bpm"],120)
        self.assertIsNone(tempo_estimate([.1,.4,.9,1.7]))
    def test_marker_mapping_respects_real_loops(self):
        self.assertEqual(map_markers([.5,1.5],2,5,offset=.2,loop=True),[.7,1.7,2.7,3.7,4.7])
        self.assertEqual(map_markers([.5,1.5],2,5,offset=.2),[.7,1.7])
    def test_immutable_and_bounded_visual_suggestions(self):
        events=[{"id":"a","kind":"visual_keyframe","time":1.08,"window_start":.9,"window_end":1.2},
                {"id":"voice","kind":"speech","time":2.08,"window_start":2,"window_end":2.2},
                {"id":"caption","kind":"caption","time":3.08,"window_start":3,"window_end":3.2},
                {"id":"locked","kind":"camera_move","time":4.08,"window_start":4,"window_end":4.2,"locked":True}]
        self.assertEqual([r["id"] for r in suggest_visual_sync(events,[1,2,3,4],5)],["a"])
        self.assertEqual(suggest_visual_sync(events,[1,2,3,4],5,"kids"),[])
        event=dict(id="too-close",kind="visual_keyframe",time=4.08,window_start=4.07,window_end=4.2)
        self.assertEqual(suggest_visual_sync([event],[4],5),[])
    def test_mix_profiles_and_no_duck(self):
        graph=mix_filter(34,.12)
        self.assertIn("sidechaincompress",graph)
        self.assertIn("normalize=0",graph)
        self.assertIn("level=0:latency=1",graph)
        self.assertNotIn("sidechaincompress",mix_filter(34,.12,duck=False))
        self.assertIn("threshold=0.045:ratio=7",mix_filter(34,.12,"kids"))
        with self.assertRaises(ValueError):mix_filter(34,.35,"kids")
        with self.assertRaises(ValueError):mix_filter(34,0.12,main_input="0:a;bad")
        with self.assertRaises(ValueError):mix_filter(float("nan"),.12)
    def test_rights_gate(self):
        with self.assertRaises(ValueError):analyze_authorized("missing",authorized=False,rights_notes="")
        with self.assertRaises(ValueError):analyze_authorized("missing",authorized=True,rights_notes="original")
    def test_invalid_inputs(self):
        with self.assertRaises(ValueError):onset_estimates([float("nan")])
        with self.assertRaises(ValueError):map_markers([3],2,5)
        with self.assertRaises(ValueError):suggest_visual_sync([],[],5,"bad")
    def test_storyboard_suggestions_are_advisory_and_interior(self):
        import copy
        from music_sync import storyboard_suggestions
        story={"bed_loop":False,"scenes":[{"duration":4,"world":{"camera":[{"t":0},{"t":2.08},{"t":4}]},"captions":[{"start":1,"end":2,"text":"Hello"}]}]}
        before=copy.deepcopy(story)
        result=storyboard_suggestions(story,{"onset_markers":[0,2,4]},4)
        self.assertEqual(result[0]["from"],2.08)
        self.assertEqual(result[0]["to"],2)
        self.assertEqual(story,before)
        self.assertEqual(storyboard_suggestions(story,{"onset_markers":[0,2,4]},4,"kids"),[])
