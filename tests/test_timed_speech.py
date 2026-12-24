import unittest
from types import SimpleNamespace as Mark
from speech.kokoro_server import phonemes_to_words
from captioning import validate_word_cues,word_phrase_spans,model_word_events,kinetic_ass
from studio import retime_scene

class TimedSpeechTests(unittest.TestCase):
    def test_mapping_and_mismatch(self):
        marks=[Mark(phoneme=p,start=a,end=b) for p,a,b in [('h',.1,.2),(' ',.2,.25),('i',.25,.4)]]
        self.assertEqual(len(phonemes_to_words('hi there',marks,.5)),2)
        self.assertEqual(phonemes_to_words('not matching three',marks,.5),[])
    def test_validate_and_highlight(self):
        words=validate_word_cues([{'text':'A','start':.1,'end':.3},{'text':'sky','start':.4,'end':.7}], 'A sky')
        self.assertEqual(word_phrase_spans(words,1)[0][0],.1)
        events=model_word_events(words,1)
        self.assertEqual(events[0][0],.1)
        self.assertEqual(events[0][1],.3)
        self.assertIn('Dialogue: 0,0:00:00.10,0:00:00.30',kinetic_ass([],720,1280,events))
        with self.assertRaises(ValueError):validate_word_cues(words,'A sun')
        with self.assertRaises(ValueError):validate_word_cues([{'text':'A','start':0,'end':float('nan')}],'A')
    def test_voice_first_rescale(self):
        scene={'duration':10,'effect_at':4,'objects':[{'start':1,'end':8,'transition':.5}],
               'world':{'camera':[{'t':5,'x':.5}],'items':[{'start':1,'end':10,'keyframes':[{'t':9,'x':.5}]}]},
               'captions':[{'start':2,'end':7,'text':'hello'}]}
        retime_scene(scene,5)
        self.assertEqual(scene['world']['camera'][0]['t'],2.5)
        self.assertEqual(scene['world']['items'][0]['end'],5)
        self.assertEqual(scene['captions'][0]['end'],3.5)
