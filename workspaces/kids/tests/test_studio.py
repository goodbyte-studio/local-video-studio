import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch
import studio

class StudioTests(unittest.TestCase):
    def test_gateway_url(self):
        self.assertEqual(studio.local_url("http://127.0.0.1:4000/v1", "/chat/completions"),"http://127.0.0.1:4000/v1/chat/completions")
        for url in ("https://example.com","http://localhost@example.com","file:///tmp","http://127.0.0.1/?x=y"):
            with self.assertRaises(ValueError): studio.local_url(url,"/chat/completions")
    def test_story(self):
        s=studio.validate({"scenes":[{"headline":"hook","duration":99}]})
        self.assertEqual(s["scenes"][0]["duration"],60)
        self.assertEqual(s["format"],"short")
    def test_planning_mock(self):
        with patch.object(studio,"json_request",return_value={"choices":[{"message":{"content":'{"title":"Test","scenes":[{"headline":"Hook","duration":5}]}'}}]}):
            plan=studio.plan({"topic":"test","model":"model","format":"wide"})
            self.assertEqual(plan["format"],"wide")
            self.assertEqual(plan["scenes"][0]["headline"],"Hook")
    def test_project_save_load(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(studio,"PROJECTS",Path(tmp)):
            output=studio.save_project({"story":{"title":"A video","scenes":[{"headline":"Hook","duration":3,"citation":"https://example.com"}]},"sources":"Source","topic":"Topic"})
            project=studio.load_project(output["id"])
            self.assertEqual(project["sources"],"Source")
            self.assertEqual(project["story"]["scenes"][0]["motion"],"push")
            self.assertTrue((Path(tmp)/output["id"]/"final-production").is_dir())
            self.assertEqual(len(studio.list_projects()),1)
            with self.assertRaises(ValueError): studio.project_path("../outside")
    def test_research_cache(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(studio,"CACHE",Path(tmp)), patch.object(studio,"json_request",return_value={"results":[{"title":"Evidence","url":"https://example.com","content":"Snippet"}]}) as call:
            studio.research({"query":"Evidence"})
            studio.research({"query":"Evidence"})
            self.assertEqual(call.call_count,1)
            studio.research({"query":"Evidence","refresh":True})
            self.assertEqual(call.call_count,2)
    def test_illustrated_props(self):
        import illustration
        self.assertEqual(illustration.infer_prop({"headline":"The pyramids"}),"pyramid")
        self.assertEqual(illustration.infer_prop({"headline":"Modern computers"}),"computer")
        prop=illustration.prop_art("computer")
        self.assertIsNotNone(prop.getbbox())
        a=illustration.frame({"headline":"Computer"},0,2,(360,640),prop,None,0,1)
        b=illustration.frame({"headline":"Computer"},1,2,(360,640),prop,None,0,1)
        self.assertNotEqual(a.tobytes(),b.tobytes())
    def test_one_click_flow(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(studio,"PROJECTS",Path(tmp)), patch.object(studio,"plan",return_value=studio.validate({"title":"Story","scenes":[{"headline":"Scene"}]})) as planner, patch.object(studio,"render") as renderer:
            studio.JOBS["test"]={"status":"queued"}
            studio.generate_video("test",{"topic":"A natural language story","format":"short"})
            self.assertTrue(planner.called)
            self.assertTrue(renderer.called)
            self.assertTrue(studio.JOBS["test"]["project_id"])
            studio.JOBS.pop("test",None)
    def test_effect_timing(self):
        import motion,illustration
        cue=motion.validate_cue({"prop":"computer","start":1,"end":3,"enter":"fade","exit":"roll","transition":.5},4,illustration.PROPS)
        self.assertIsNone(motion.layer_at(cue,.9,720))
        self.assertIsNone(motion.layer_at(cue,3,720))
        start=motion.layer_at(cue,1,720);mid=motion.layer_at(cue,2,720)
        self.assertEqual(start[3],0);self.assertAlmostEqual(mid[3],1)
        self.assertLess(motion.layer_at(cue,2.9,720)[3],1)
        self.assertIsNone(motion.validate_cue({"prop":"book","start":3,"end":2},4,illustration.PROPS))
    def test_production_crew(self):
        from unittest.mock import patch
        results=[{"angle":"original angle"},{"title":"Story","scenes":[{"headline":"Hook","narration":"Same narration","duration":4}]},{"shots":[{"index":0,"shot_type":"b-roll","motion":"pan-right","narration":"Unauthorized change"}]},{"pacing_notes":["review"]}]
        with patch.object(studio,"llm_json",side_effect=results):
            output=studio.crew_plan({"topic":"Test","format":"short"})
        self.assertEqual(output["scenes"][0]["narration"],"Same narration")
        self.assertEqual(output["scenes"][0]["shot_type"],"b-roll")
        self.assertFalse(output["scenes"][0]["presenter"])
        self.assertEqual(output["production"]["editor_review"]["pacing_notes"],["review"])
    def test_recent_video_stats(self):
        import trends,datetime
        now=datetime.datetime(2026,12,24,tzinfo=datetime.timezone.utc)
        with patch.object(trends,"youtube_get",side_effect=[{"items":[{"id":{"videoId":"abc"}}]},{"items":[{"id":"abc","snippet":{"title":"Example","publishedAt":"2026-12-22T00:00:00Z"},"statistics":{"viewCount":"5000"}}]}]):
            result=trends.youtube_recent("animation",now=now)
        self.assertEqual(result[0]["average_views_per_day"],2500)
        self.assertEqual(result[0]["url"],"https://www.youtube.com/watch?v=abc")
    def test_kids_gentle_defaults(self):
        story=studio.validate({"age_group":"3-5","scenes":[{"duration":2,"headline":"Seed","motion":"tilt","host_enter":"roll","objects":[{"prop":"seed","start":0,"end":2,"enter":"roll","transition":.15}]}]})
        shot=story["scenes"][0];self.assertGreaterEqual(shot["duration"],5)
        self.assertEqual(shot["motion"],"static");self.assertEqual(shot["objects"][0]["enter"],"fade")
        self.assertEqual(shot["visual_style"],"storybook")
    def test_silent_audio_no_onsets(self):
        import audio_edit
        self.assertEqual(audio_edit.onset_markers([0]*8000),[])
    def test_narrative_arc(self):
        story=studio.validate({"scenes":[{"headline":"Question"},{"headline":"Reason"},{"headline":"Answer"},{"headline":"Takeaway"}]})
        self.assertEqual([s["arc_role"] for s in story["scenes"]],["hook","build","payoff","closing"])
        self.assertTrue(story["bookends"])
        self.assertFalse(studio.validate({"bookends":False,"scenes":[{"headline":"Example"}]})["bookends"])
    def test_continuous_garden(self):
        import garden
        story=studio.validate({"scenes":[{"environment":"garden","action":"sprout","presenter":False,"duration":6}]})
        scene=story["scenes"][0]
        self.assertEqual(scene["environment"],"garden")
        early=garden.render(scene,.1,6,(640,360),0,1)
        late=garden.render(scene,5.9,6,(640,360),0,1)
        self.assertNotEqual(early.tobytes(),late.tobytes())
        self.assertEqual(early.size,late.size)
    def test_garden_camera(self):
        import garden
        size=(1280,720);subject=(820,490)
        wide=garden.camera_box(size,subject,"rain",0)
        detail=garden.camera_box(size,subject,"rain",1)
        self.assertEqual(wide,(0,0,1280,720))
        self.assertEqual(detail,garden.camera_box(size,subject,"root",0))
        self.assertEqual(detail,garden.camera_box(size,subject,"sprout",0))
        self.assertEqual(wide,garden.camera_box(size,subject,"sprout",1))
        self.assertEqual(wide,garden.camera_box(size,subject,"root",.5,"wide"))
        for size in [(720,1280),(720,720)]:
            l,t,r,b=garden.camera_box(size,(size[0]*.55,size[1]*.7),"root",.5)
            self.assertTrue(0<=l<r<=size[0] and 0<=t<b<=size[1])
    def test_root_continuity_and_legacy(self):
        base={"environment":"garden","action":"sprout"}
        old=studio.validate({"scenes":[dict(base)]})["scenes"][0]
        new=studio.validate({"scenes":[{"environment":"garden","action":"root"},dict(base)]})["scenes"][1]
        self.assertFalse(old["root_already_shown"])
        self.assertTrue(new["root_already_shown"])
        self.assertEqual(studio.validate({"scenes":[dict(base,garden_framing="invalid")]})["scenes"][0]["garden_framing"],"auto")
    def test_caption_chunks(self):
        from captioning import caption_chunks
        for text in ("The new leaves use sunlight to help the plant grow. Isn't nature amazing?",
                     "A tiny root grows down. Then a green shoot reaches up towards the light."):
            words=text.split();chunks=caption_chunks(words)
            self.assertEqual([w for chunk in chunks for w in chunk],words)
            self.assertTrue(all(1<len(c)<=6 and len(" ".join(c))<=38 for c in chunks))
        self.assertEqual(caption_chunks([]),[])
        self.assertEqual(caption_chunks(["Hello!"]),[["Hello!"]])
    def test_storybook_world_bounds(self):
        import world
        raw={"background":"#dbedf0","items":[{"asset":"https://bad.invalid/picture"},{"asset":"vector","shapes":[{"kind":"script"},{"kind":"ellipse","fill":"none","stroke":"#334455"}],"keyframes":[{"t":.05,"x":1},{"t":2,"x":1.3,"angle":720}]}],"camera":[{"t":0,"zoom":1},{"t":.1,"zoom":2.4},{"t":2,"zoom":2.4}]}
        spec=world.validate(raw,5,"3-5")
        self.assertEqual(len(spec["items"]),1)
        item=spec["items"][0]
        self.assertEqual(len(item["shapes"]),1)
        self.assertIsNone(item["shapes"][0]["fill"])
        self.assertEqual(len(item["keyframes"]),2)
        self.assertLessEqual(item["keyframes"][-1]["angle"],60)
        self.assertLessEqual(item["keyframes"][-1]["x"]-item["x"],.600001)
        self.assertEqual(len(spec["camera"]),2);self.assertLessEqual(spec["camera"][-1]["zoom"],1.45)
        self.assertIsNone(world.validate(spec,5,"3-5")["items"][0]["shapes"][0]["fill"])
    def test_creative_director_world_payload(self):
        spec={"background":"#dbedf0","items":[{"asset":"mascot","x":.4,"y":.6,"size":.3}],"camera":[{"t":0,"zoom":1}]}
        results=[{"angle":"Shadow story"},{"title":"Shadow","scenes":[{"headline":"Question","duration":5}]},{"shots":[{"index":0,"layout":"world","world":spec}]},{"pacing_notes":["Review"]}]
        with patch.object(studio,"llm_json",side_effect=results):
            output=studio.crew_plan({"topic":"Shadow","format":"square","age_group":"3-5"})
        self.assertEqual(output["scenes"][0]["layout"],"world")
        self.assertEqual(output["scenes"][0]["world"]["items"][0]["asset"],"mascot")
        self.assertEqual(output["scenes"][0]["visual_style"],"storybook")
    def test_storybook_preview(self):
        import json,base64
        from io import BytesIO
        from PIL import Image
        obj=json.loads((studio.ROOT/"examples/little-shadow.json").read_text())
        result=studio.scene_preview({"scene":obj["scenes"][2],"artwork":obj.get("artwork"),"format":"square","age_group":"6-9","time":5})
        self.assertEqual(result["normalized_scene"]["layout"],"world")
        im=Image.open(BytesIO(base64.b64decode(result["image"].split(",",1)[1])))
        self.assertEqual(im.size,(720,720))
        early=studio.scene_preview({"scene":obj["scenes"][2],"artwork":obj.get("artwork"),"format":"square","time":0})
        self.assertNotEqual(early["image"],result["image"])
    def test_garden_preview_previous_scene(self):
        r=studio.scene_preview({"scene":{"layout":"illustrated","environment":"garden","action":"sprout","duration":5},"previous_scene":{"environment":"garden","action":"root","duration":5},"format":"wide","time":0})
        self.assertTrue(r["normalized_scene"]["root_already_shown"])
    def test_character_acting(self):
        import character,world
        pts=character.validate([{"t":0,"pose":"notice"},{"t":.1,"pose":"delighted"},{"t":2,"pose":"reach"},{"t":3.3,"pose":"wait"},{"t":4.8,"pose":"invalid"}],6,"3-5")
        self.assertEqual([p["pose"] for p in pts],["notice","reach","wait"])
        self.assertEqual(character.validate(pts,6,"3-5"),pts)
        self.assertEqual(character.at(pts,0),character.POSES["notice"])
        self.assertEqual(character.at(pts,6),character.POSES["wait"])
        self.assertNotEqual(character.at(pts,1),character.POSES["reach"])
        a=character.render(0,character.POSES["rest"])
        b=character.render(0,character.POSES["reach"])
        self.assertNotEqual(a.tobytes(),b.tobytes())
        self.assertEqual(a.getchannel("A").getbbox()[3],b.getchannel("A").getbbox()[3])
        raw={"items":[{"asset":"mascot","acting":pts},{"asset":"mascot_shadow","acting":pts}]}
        spec=world.validate(raw,6,"3-5")
        self.assertEqual(spec["items"][0]["acting"],spec["items"][1]["acting"])
        self.assertEqual(world.validate(spec,6,"3-5"),spec)

    def test_butterfly_wings_and_sample(self):
        import character,json,world
        self.assertEqual(character.butterfly(0,0).tobytes(),character.butterfly(1,0).tobytes())
        self.assertNotEqual(character.butterfly(0,1).tobytes(),character.butterfly(.5,1).tobytes())
        sample=studio.validate(json.loads((studio.ROOT/"examples/little-butterfly.json").read_text()))
        self.assertEqual(sample["age_group"],"3-5")
        self.assertEqual([s["arc_role"] for s in sample["scenes"]],["hook","build","payoff","closing"])
        for s in sample["scenes"]:
            self.assertEqual(world.validate(s["world"],s["duration"],"3-5"),s["world"])
            self.assertEqual(world.PreparedWorld(s["world"]).frame(s,3,6,(360,360)).size,(360,360))

    def test_shared_storybook_artwork(self):
        import world,copy
        shapes=[{"kind":"ellipse","fill":"#ffddaa"}]
        raw={"items":[{"ref":"cloud","size":.2,"keyframes":[{"t":1,"x":1}]}],"frame_format":"square"}
        art=world.validate_artwork({"cloud":{"asset":"vector","shapes":shapes}})
        spec=world.validate(raw,5,"3-5",art)
        self.assertEqual(spec["items"][0]["shapes"],[])
        self.assertEqual(spec["items"][0]["ref"],"cloud")
        self.assertEqual(world.validate(spec,5,"3-5",art),spec)
        original=world.validate({"items":[{"asset":"vector","shapes":shapes,"size":.2,"keyframes":[{"t":1,"x":1}]}],"frame_format":"square"},5,"3-5")
        a=world.PreparedWorld(spec,art).frame({"duration":5},2,5,(720,720))
        b=world.PreparedWorld(original).frame({"duration":5},2,5,(720,720))
        self.assertEqual(a.tobytes(),b.tobytes())
        with self.assertRaises(ValueError):world.validate(raw,5,"3-5",{})
        with self.assertRaises(ValueError):world.validate_artwork({"invalid":{"asset":"remote","shapes":shapes}})
        self.assertEqual(world.composition_box((720,720),"square"),(0,0,720,720))
        x,y,w,h=world.composition_box((720,1280),"square")
        self.assertEqual(w,h)
        self.assertGreater(y,100)

    def test_shadow_short_relative_scale_and_preview(self):
        import json,world
        wide=studio.validate(json.loads((studio.ROOT/"examples/little-shadow.json").read_text()))
        short=studio.validate(json.loads((studio.ROOT/"examples/little-shadow-portrait.json").read_text()))
        for a,b in zip(wide["scenes"],short["scenes"]):
            for x,y in zip(a["world"]["items"],b["world"]["items"]):
                if x["asset"]=="canvas":continue
                self.assertEqual(x["size"],y["size"])
                self.assertAlmostEqual((x["y"]-.5)*720,(y["y"]-.485)*1280,places=4)
            self.assertEqual(b["world"]["frame_format"],"short")
            self.assertEqual(b["world"]["items"][-1]["acting"],next(i for i in b["world"]["items"] if i["asset"]=="mascot_shadow")["acting"])
            self.assertEqual(world.PreparedWorld(b["world"],short["artwork"]).frame(b,3,b["duration"],(360,640)).size,(360,640))
        result=studio.scene_preview({"scene":short["scenes"][2],"artwork":short["artwork"],"format":"short","age_group":"6-9","time":5})
        self.assertEqual(result["normalized_scene"]["world"]["frame_format"],"short")

    def test_audio_permission_and_manual_timing(self):
        import audio_edit,captioning
        audio={"name":"example.wav","data":"eA=="}
        for authorized,notes in [(False,"source"),(True,""),("true","source")]:
            with self.assertRaises(ValueError):audio_edit.require_permission([{"voice":audio}],None,authorized,notes)
        self.assertEqual(audio_edit.require_permission([{"voice":audio}],None,True,"original recording"),[("voice",0,audio)])
        self.assertEqual(audio_edit.require_permission([],None,False,""),[])
        cues=[{"start":.2,"end":1.1,"text":"One!"},{"start":2.1,"end":3,"text":"Two!"}]
        spans,mode=captioning.scene_spans({"narration":"Ignored estimate","captions":cues},4)
        self.assertEqual(spans,[(.2,1.1,"One!"),(2.1,3.0,"Two!")]);self.assertEqual(mode,"manual")
        with self.assertRaises(ValueError):captioning.scene_spans({"captions":cues},2)
        for bad in [[{"start":0,"end":float("nan"),"text":"bad"}],[{"start":0,"end":2,"text":"one"},{"start":1,"end":3,"text":"two"}],[{"start":"0","end":1,"text":"no"}]]:
            with self.assertRaises(ValueError):captioning.validate_manual(bad)
        spans,mode=captioning.scene_spans({"narration":"Look at this little seed."},5,1.2)
        self.assertAlmostEqual(spans[-1][1],1.2);self.assertEqual(mode,"estimated narration duration")

    def test_counting_manual_story(self):
        import json,world
        j=studio.validate(json.loads((studio.ROOT/"examples/little-counting.json").read_text()))
        self.assertEqual(j["age_group"],"3-5")
        for scene in j["scenes"]:
            self.assertTrue(scene["captions"])
            self.assertEqual(world.PreparedWorld(scene["world"],j["artwork"]).frame(scene,3,scene["duration"],(360,360)).size,(360,360))

    def test_caption_preview_estimates_without_audio(self):
        result=studio.caption_preview({"scene":{"duration":5,"narration":"One flower. Two flowers."},"format":"short"})
        self.assertIsNone(result["voice_seconds"])
        self.assertEqual(result["cues"][-1]["end"],5)
        self.assertIn("not automatic speech alignment",result["method"])

    def test_timestamp(self):
        self.assertEqual(studio.srt_time(61.234),"00:01:01,234")
if __name__=="__main__": unittest.main()
