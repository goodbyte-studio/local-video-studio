import unittest
from types import SimpleNamespace as Mark
from speech.kokoro_server import phonemes_to_words
from captioning import validate_word_cues,word_phrase_spans
from studio import extend_scene_to_narration

class TimedSpeechTests(unittest.TestCase):
    def test_mapping_mismatch_falls_back(self):
        marks=[Mark(phoneme=p,start=a,end=b) for p,a,b in [('h',.1,.2),(' ',.2,.25),('i',.25,.4)]]
        self.assertEqual(len(phonemes_to_words('hi there',marks,.5)),2)
        self.assertEqual(phonemes_to_words('not matching three',marks,.5),[])
    def test_model_phrase_timing(self):
        words=validate_word_cues([{'text':'A','start':.1,'end':.3},{'text':'seed','start':.4,'end':.7}], 'A seed')
        self.assertEqual(word_phrase_spans(words,1)[0][0],.1)
        with self.assertRaises(ValueError):validate_word_cues(words,'A sun')
        with self.assertRaises(ValueError):validate_word_cues([{'text':'A','start':0,'end':float('nan')}],'A')
    def test_extend_only_keeps_manual_cues_and_pauses(self):
        scene={'duration':5,'effect_at':2,'world':{'camera':[{'t':2}],'items':[{'start':1,'end':5,'keyframes':[{'t':4}]}]},'objects':[{'start':1,'end':5,'transition':.7}],'captions':[{'start':1,'end':3,'text':'Hello'}]}
        extend_scene_to_narration(scene,3)
        self.assertEqual(scene['duration'],5)
        extend_scene_to_narration(scene,10)
        self.assertEqual(scene['duration'],10)
        self.assertEqual(scene['world']['camera'][0]['t'],4)
        self.assertEqual(scene['world']['items'][0]['end'],10)
        self.assertEqual(scene['captions'][0]['end'],3)
        self.assertEqual(scene['objects'][0]['transition'],1.4)
    def test_stock_voice_defaults_keep_ids_editable(self):
        from pathlib import Path
        from speech.kokoro_server import DEFAULT_SPEED,AUDITION_VOICES,default_speed_for_voice
        self.assertEqual(DEFAULT_SPEED,.94)
        self.assertEqual(default_speed_for_voice("af_bella"),1.0)
        self.assertEqual(default_speed_for_voice("am_fenrir"),.94)
        self.assertEqual(AUDITION_VOICES,("af_sky","af_bella","af_heart","am_puck","am_fenrir"))
        html=(Path(__file__).resolve().parents[1]/"index.html").read_text()
        self.assertIn('id="speechVoice" list="kidsVoicePresets" value="af_bella" placeholder=',html)
        self.assertIn('value="am_puck"',html)
        self.assertIn('value="am_fenrir"',html)
        self.assertIn('id="speechModel" placeholder=',html)
        self.assertIn('id="speechUrl" placeholder=',html)

    def test_voice_id_persists_only_if_present(self):
        from studio import validate
        a={"title":"old","scenes":[{"headline":"Seed","duration":5}]}
        self.assertNotIn("narration_voice",validate(a))
        b={"title":"new","scenes":[{"headline":"Seed","duration":5}],"narration_voice":"am_fenrir"}
        self.assertEqual(validate(b)["narration_voice"],"am_fenrir")
        with self.assertRaises(ValueError):validate({**b,"narration_voice":"invalid\nvoice"})
