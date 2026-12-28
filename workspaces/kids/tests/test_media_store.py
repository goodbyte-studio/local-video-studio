import base64,io,json,tempfile,unittest
from pathlib import Path
from PIL import Image
from unittest.mock import patch
import media_store,studio

def upload(name="demo.png"):
    buf=io.BytesIO();Image.new("RGBA",(16,16),"#e18175").save(buf,"PNG")
    return {"name":name,"data":base64.b64encode(buf.getvalue()).decode()}

class MediaTests(unittest.TestCase):
    def test_save_reopen_deduplicate_and_resolve(self):
        with tempfile.TemporaryDirectory() as t,patch.object(studio,"PROJECTS",Path(t)):
            story={"title":"Test","audio_rights":"Original test art","scenes":[{"duration":3},{"duration":3}]}
            result=studio.save_project({"story":story,"audio_authorized":True,"assets":[{"image":upload()},{"image":upload()}]})
            p=studio.load_project(result["id"]);refs=p["media"]["assets"]
            self.assertEqual(refs[0]["image"],refs[1]["image"]);self.assertNotIn("data",refs[0]["image"])
            folder=studio.project_path(p["id"]);self.assertEqual(len(list((folder/"assets").glob("*.png"))),1)
            dest=studio.asset(refs[0]["image"],Path(t)/"restored",media_store.IMAGES,folder)
            self.assertEqual(dest.read_bytes(),base64.b64decode(upload()["data"]))
            with self.assertRaises(ValueError):studio.asset(refs[0]["image"],Path(t)/"bad",media_store.IMAGES,None)
            again=studio.save_project({"id":p["id"],"story":story,"audio_authorized":True,"assets":[{},{"image":refs[1]["image"]}]})
            self.assertIsNone(again["media"]["assets"][0]["image"])
            self.assertEqual(again["media"]["assets"][1]["image"],refs[1]["image"])
            third=studio.save_project({"story":story})
            with self.assertRaises(ValueError):media_store.resolve(studio.project_path(third["id"]),refs[1]["image"],media_store.IMAGES)
            studio.save_project({"id":p["id"],"story":story,"audio_authorized":True,"assets":[{},{}]})
            with self.assertRaises(ValueError):media_store.resolve(folder,refs[1]["image"],media_store.IMAGES)

    def test_reject_invalid_media_and_required_audio_rights(self):
        with tempfile.TemporaryDirectory() as t,patch.object(studio,"PROJECTS",Path(t)):
            story={"title":"Test","audio_rights":"Original test art","scenes":[{}]}
            for item in [{"name":"bad.png","data":"YWJj"},{"name":"bad.svg","data":"YWJj"},{"saved_id":"../outside","name":"demo.png"}]:
                with self.assertRaises(ValueError):studio.save_project({"story":story,"audio_authorized":True,"assets":[{"image":item}]})
            with self.assertRaises(ValueError):studio.save_project({"story":story,"assets":[{"voice":{"name":"recording.wav","data":"YWJj"}}]})
            self.assertEqual(studio.list_projects(),[])

    def test_images_require_rights_even_without_audio(self):
        with tempfile.TemporaryDirectory() as t,patch.object(studio,"PROJECTS",Path(t)):
            for flags in ({},{"audio_authorized":True},{"audio_authorized":"true"}):
                with self.assertRaisesRegex(ValueError,"permission"):
                    studio.save_project({"story":{"scenes":[{}]},"assets":[{"image":upload()}],**flags})
            self.assertEqual(studio.list_projects(),[])

    def test_world_saved_png_preview_and_integrity(self):
        with tempfile.TemporaryDirectory() as t,patch.object(studio,"PROJECTS",Path(t)):
            scene={"duration":4,"layout":"world","world":{"items":[{"asset":"image","size":.5}]}}
            project=studio.save_project({"story":{"scenes":[scene],"audio_rights":"Original art"},"audio_authorized":True,"assets":[{"image":upload()}]})
            ref=project["media"]["assets"][0]["image"]
            a=studio.scene_preview({"scene":scene,"format":"square","image":upload(),"time":1})
            b=studio.scene_preview({"scene":scene,"format":"square","image":ref,"project_id":project["id"],"time":1})
            self.assertEqual(a["image"],b["image"])
            with self.assertRaisesRegex(ValueError,"needs the scene image"):studio.scene_preview({"scene":scene,"format":"square"})
            (studio.project_path(project["id"])/"assets"/ref["saved_id"]).write_bytes(b"corrupted")
            with self.assertRaisesRegex(ValueError,"changed or is corrupt"):studio.scene_preview({"scene":scene,"image":ref,"project_id":project["id"]})
