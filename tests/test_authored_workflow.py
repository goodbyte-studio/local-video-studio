"""Persistent authored-video workflow with synthetic silent media and FFmpeg."""
import base64, io, json, shutil, tempfile, unittest, wave
from pathlib import Path
from unittest.mock import patch
import authored
from types import SimpleNamespace

def silence(seconds):
    buffer=io.BytesIO()
    with wave.open(buffer,"wb") as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(16000)
        f.writeframes(b"\x00\x00"*round(16000*seconds))
    return {"name":"synthetic-silence.wav","data":base64.b64encode(buffer.getvalue()).decode()}

class AuthoredWorkflow(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.projects=self.root/"projects";self.projects.mkdir()
        self.fake=SimpleNamespace(validate_source=lambda source,options:{"width":320,"height":320,"fps":24,"duration_seconds":1,"renderer":"test fixture"})
        self.mock=patch("authored.adapter",return_value=self.fake);self.mock.start();self.addCleanup(self.mock.stop)
        self.base={"title":"Sample","mode":"normal","source":"{}","source_kind":"compatible","format":"source","transcript":"A tiny seed grows.","burn":False}
    def test_srt_rejects_overlap_and_bad_clock(self):
        self.assertEqual(authored.parse_srt("1\n00:00:00,000 --> 00:00:01,500\nHello."),[(0,1.5,"Hello.")])
        for s in ["1\n00:61:00,000 --> 00:61:02,000\nBad","1\n00:00:00,000 --> 00:00:02,000\nA\n\n2\n00:00:01,000 --> 00:00:03,000\nB"]:
            with self.assertRaises(ValueError):authored.parse_srt(s)
    def test_trust_explicit_and_kids_review(self):
        with self.assertRaisesRegex(ValueError,"trusted Remotion"):
            authored.clean(dict(self.base,source_kind="remotion"))
        approved=dict(self.base,source_kind="remotion",trusted_code=True,width=720,height=1280,fps=30,duration_seconds=6)
        spec,_,_=authored.clean(approved)
        self.assertEqual(authored.render_options(spec)["renderer"],"remotion")
        with self.assertRaisesRegex(ValueError,"Adult creators"):
            authored.clean(dict(self.base,mode="kids"),for_render=True)
        self.assertEqual(authored.clean(dict(self.base,mode="kids",adult_review=True),for_render=True)[0]["mode"],"kids")
    def test_save_reopen_media_and_cross_project_denial(self):
        with self.assertRaisesRegex(ValueError,"Confirm rights"):
            authored.save(self.projects,dict(self.base,audio=silence(1)))
        record,_,_=authored.save(self.projects,dict(self.base,audio=silence(1),authorized=True,rights="Synthetic silent test recording"))
        loaded=authored.load(self.projects,record["id"])
        self.assertEqual(loaded["audio"],record["audio"])
        self.assertEqual(authored.list_projects(self.projects)[0]["id"],record["id"])
        folder=self.root/"job";folder.mkdir()
        out=authored.snapshot_audio(self.projects,loaded,folder)
        self.assertTrue(out.is_file())
        with self.assertRaisesRegex(ValueError,"not attached"):
            authored.save(self.projects,dict(self.base,audio=record["audio"],authorized=True,rights="fixture"))
    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"FFmpeg missing")
    def test_actual_encode_caption_hold_recording_and_silent_export(self):
        def visual(source,options,folder,progress=None):
            output=folder/"fixture.mp4"
            authored.checked(["ffmpeg","-y","-v","error","-f","lavfi","-i","color=c=0x345b43:s=320x320:r=24:d=1","-c:v","libx264","-pix_fmt","yuv420p",str(output)])
            return {"output_path":str(output),"renderer":"synthetic visual fixture"}
        self.fake.render_authored_project=visual
        srt="1\n00:00:00,000 --> 00:00:02,250\nA tiny seed."
        record,_,spans=authored.save(self.projects,dict(self.base,mode="kids",adult_review=True,audio=silence(2),authorized=True,rights="Synthetic silence only",srt=srt,burn=True),for_render=True)
        folder=self.root/"job";folder.mkdir();audio=authored.snapshot_audio(self.projects,record,folder)
        result=authored.finish(record,folder,audio,spans,lambda status:None)
        self.assertEqual(result["audience"],"made-for-kids")
        self.assertEqual(result["caption_timing"],"creator-supplied SRT")
        self.assertGreaterEqual(result["final_seconds"],2.2)
        self.assertAlmostEqual(result["audio_seconds"],2,delta=.06)
        self.assertTrue(result["caption_burned"])
        self.assertIn("00:00:02,250",(folder/"captions.srt").read_text())
        self.assertGreater(result["final_frame_hold_seconds"],1)
        silent=self.root/"silent";silent.mkdir()
        result=authored.finish(self.base|{"authorized":False,"adult_review":False,"rights":""},silent,None,[],lambda status:None)
        self.assertEqual(result["caption_timing"],"estimated visual timing (silent)")
        data=json.loads(authored.checked(["ffprobe","-v","error","-show_entries","stream=codec_type","-of","json",str(silent/"video.mp4")]).stdout)
        self.assertFalse(any(s["codec_type"]=="audio" for s in data["streams"]))
