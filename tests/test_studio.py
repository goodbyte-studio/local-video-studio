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
    def test_narrative_arc(self):
        story=studio.validate({"scenes":[{"headline":"Question"},{"headline":"Reason"},{"headline":"Answer"},{"headline":"Takeaway"}]})
        self.assertEqual([s["arc_role"] for s in story["scenes"]],["hook","build","payoff","closing"])
        self.assertTrue(story["bookends"])
        self.assertFalse(studio.validate({"bookends":False,"scenes":[{"headline":"Example"}]})["bookends"])
    def test_world_safe_shapes_and_interpolation(self):
        import world
        spec=world.validate({"background":"https://invalid.example","items":[{"asset":"vector","name":"shape","shapes":[{"kind":"script","code":"bad"},{"kind":"ellipse","fill":"#112233","w":.7,"h":.7}],"keyframes":[{"t":0,"x":.2},{"t":2,"x":.8}]}],"camera":[{"t":2,"zoom":9}]},4)
        self.assertEqual(spec["background"],world.DEFAULT_BG)
        self.assertEqual(len(spec["items"][0]["shapes"]),1)
        self.assertAlmostEqual(world.at(spec["items"][0]["keyframes"],1)["x"],.5)
        self.assertEqual(spec["camera"][-1]["zoom"],2.4)
        self.assertIsNone(world.validate({"items":[{"asset":"https://invalid"}]},4))
    def test_world_preview_renders_and_validates(self):
        import base64,io
        from PIL import Image
        shot={"layout":"world","duration":5,"headline":"Test","world":{"items":[{"asset":"vector","shapes":[{"kind":"rect","fill":"#AA6633"}],"keyframes":[{"t":0,"x":.2},{"t":3,"x":.8}]}]}}
        a=studio.scene_preview({"scene":shot,"format":"short","time":0})
        b=studio.scene_preview({"scene":shot,"format":"short","time":3})
        self.assertNotEqual(a["image"],b["image"])
        image=Image.open(io.BytesIO(base64.b64decode(a["image"].split(",",1)[1])))
        self.assertEqual(image.size,(405,720))
        self.assertEqual(a["normalized_scene"]["layout"],"world")
    def test_audio_permissions(self):
        import audio_edit
        clip={"name":"owned.wav","data":"AA=="}
        with self.assertRaises(ValueError):audio_edit.require_permission([{"voice":clip}],None,False,"permission")
        with self.assertRaises(ValueError):audio_edit.require_permission([{"effect":clip}],None,True," ")
        with self.assertRaises(ValueError):audio_edit.require_permission([],clip,"true","permission")
        self.assertEqual(audio_edit.require_permission([],None,False,""),[])
        self.assertEqual(audio_edit.require_permission([{"effect":clip}],clip,True,"creator-owned"),[("background",None,clip),("effect",0,clip)])
        self.assertEqual(audio_edit.onset_markers([0]*8000),[])
    def test_caption_estimates(self):
        from captioning import caption_chunks,estimated_spans
        text="The clocks work differently. Your phone compensates for the difference."
        words=text.split();chunks=caption_chunks(words)
        self.assertEqual([w for chunk in chunks for w in chunk],words)
        self.assertTrue(all(len(c)>1 for c in chunks))
        spans=estimated_spans(text,2.2)
        self.assertAlmostEqual(spans[-1][1],2.2)
        self.assertEqual(spans[0][0],0)
        self.assertEqual(estimated_spans("",5),[])
        for a,b in zip(spans,spans[1:]):self.assertAlmostEqual(a[1],b[0])
    def test_audio_gain_and_cue_bounds(self):
        story=studio.validate({"bed_gain":4,"scenes":[{"duration":4,"effect_at":99,"effect_volume":1}]})
        self.assertEqual(story["bed_gain"],.35)
        self.assertEqual(story["scenes"][0]["effect_at"],4)
        self.assertEqual(story["scenes"][0]["effect_volume"],.65)
    def test_path_reveal_distance(self):
        import world
        pts=[(0,0),(3,0),(3,1)]
        self.assertEqual(world.partial_polyline(pts,0),[])
        self.assertEqual(world.partial_polyline(pts,1),pts)
        p=world.partial_polyline(pts,.875)
        self.assertEqual(p[-1],(3,.5))
        s=world.validate({"items":[{"asset":"vector","shapes":[{"kind":"path","points":[[0,0],[1,1]],"stroke":"#ffffff","fill":"none"}],"reveal":-4,"keyframes":[{"t":2,"reveal":4}]}]},4)
        item=s["items"][0];self.assertEqual(item["reveal"],0)
        self.assertEqual(item["keyframes"][-1]["reveal"],1)
        self.assertIsNone(world.validate(s,4)["items"][0]["shapes"][0]["fill"])
        early=world.draw_vector(item["shapes"],0);late=world.draw_vector(item["shapes"],1)
        self.assertIsNone(early.getbbox());self.assertIsNotNone(late.getbbox())
        tipped=dict(item["shapes"][0],tip_radius=.02,tip_color="#ff0000")
        traced=world.draw_vector([tipped],.5)
        self.assertEqual(traced.getpixel((320,320))[:3],(255,0,0))
    def test_translation_reuses_transform(self):
        import world
        spec=world.validate({"items":[{"asset":"vector","shapes":[{"kind":"ellipse","x":.2,"y":.2,"w":.6,"h":.6,"fill":"#ffffff"}],"x":.2,"keyframes":[{"t":4,"x":.8}]}]},4)
        prepared=world.PreparedWorld(spec);a=prepared.frame({"duration":4},0,4,(360,360))
        cache=prepared.transforms[0][1]
        b=prepared.frame({"duration":4},2,4,(360,360))
        self.assertIs(prepared.transforms[0][1],cache);self.assertNotEqual(a.tobytes(),b.tobytes())
    def test_canvas_is_static(self):
        import world
        spec=world.validate({"items":[{"asset":"canvas","shapes":[{"kind":"rect","x":0,"y":0,"w":1,"h":1,"fill":"#112233"}],"opacity":0,"start":2,"end":3,"keyframes":[{"t":2,"opacity":0}]}]},4)
        self.assertEqual(spec["items"][0]["end"],4)
        self.assertEqual(spec["items"][0]["start"],0)
        prepared=world.PreparedWorld(spec)
        self.assertEqual(prepared.frame({"duration":4},0,4,(320,180)).getpixel((10,10)),(17,34,51))
    def test_flight_example_geometry(self):
        import importlib.util,math
        path=studio.ROOT/"examples"/"build_flight_routes.py"
        spec=importlib.util.spec_from_file_location("flight_demo",path);demo=importlib.util.module_from_spec(spec);spec.loader.exec_module(demo)
        route,distance=demo.great_circle(demo.LA,demo.LONDON)
        for p,q in [(route[0],demo.LA),(route[-1],demo.LONDON)]:
            for a,b in zip(p,q): self.assertAlmostEqual(a,b,places=5)
        self.assertTrue(8700<distance<8800)
        self.assertTrue(demo.RHUMB>distance)
    def test_shared_artwork_preserves_pixels_and_rejects_unknown(self):
        import world,copy
        shapes=[{"kind":"ellipse","fill":"#ffffff","x":.1,"y":.1,"w":.8,"h":.8}]
        story={"format":"wide","artwork":{"circle":{"asset":"vector","shapes":shapes}},"scenes":[{"headline":"Shape","layout":"world","duration":4,"world":{"frame_format":"wide","items":[{"ref":"circle","x":.3,"size":.6}]}}]}
        norm=studio.validate(copy.deepcopy(story));scene=norm["scenes"][0]
        self.assertEqual(scene["world"]["items"][0]["ref"],"circle")
        self.assertEqual(scene["world"]["items"][0]["shapes"],[])
        self.assertEqual(studio.validate(copy.deepcopy(norm)),norm)
        inline=copy.deepcopy(story);inline["scenes"][0]["world"]["items"][0]={"asset":"vector","shapes":shapes,"x":.3,"size":.6}
        inline=studio.validate(inline);a=world.PreparedWorld(scene["world"],norm["artwork"]).frame(scene,1,4,(1280,720))
        b=world.PreparedWorld(inline["scenes"][0]["world"]).frame(inline["scenes"][0],1,4,(1280,720))
        self.assertEqual(a.tobytes(),b.tobytes())
        altered=copy.deepcopy(norm);altered["artwork"]["circle"]["shapes"][0]["fill"]="#00FF00"
        altered=studio.validate(altered)
        self.assertNotEqual(a.tobytes(),world.PreparedWorld(altered["scenes"][0]["world"],altered["artwork"]).frame(scene,1,4,(1280,720)).tobytes())
        for ref in ("missing","https://bad.invalid",["circle"]):
            bad=copy.deepcopy(story);bad["scenes"][0]["world"]["items"][0]["ref"]=ref
            with self.assertRaises(ValueError):studio.validate(bad)
        with self.assertRaises(ValueError):world.validate_artwork({"bad":{"asset":"script","shapes":shapes}})
        bad=copy.deepcopy(story);bad["scenes"][0]["world"]["items"][0]["shapes"]=shapes
        with self.assertRaises(ValueError):studio.validate(bad)

    def test_format_fit_and_project_artwork_roundtrip(self):
        import world,json,tempfile,copy
        self.assertEqual(world.composition_box((1280,720),"wide"),(0,0,1280,720))
        x,y,w,h=world.composition_box((720,1280),"wide")
        self.assertAlmostEqual(w/h,16/9,delta=.01)
        self.assertGreater(y,150);self.assertLess(y+h,1130)
        sample=studio.validate(json.loads((studio.ROOT/"examples/flight-routes-portrait.json").read_text()))
        scene=sample["scenes"][0];result=studio.scene_preview({"scene":scene,"artwork":sample["artwork"],"format":"short","time":4})
        self.assertEqual(result["normalized_scene"]["world"]["frame_format"],"short")
        self.assertEqual(result["normalized_scene"]["world"]["items"][0]["shapes"],[])
        with tempfile.TemporaryDirectory() as temp, patch.object(studio,"PROJECTS",Path(temp)):
            saved=studio.save_project({"story":sample,"topic":"test"})
            again=studio.load_project(saved["id"])["story"]
            self.assertEqual(again["artwork"],sample["artwork"])
            self.assertEqual(again["scenes"],sample["scenes"])

    def test_crew_accepts_shared_artwork_without_replacing_writer_asset(self):
        artwork={"world1":{"asset":"vector","shapes":[{"kind":"rect","fill":"#123456"}]}}
        results=[{}, {"title":"Story","scenes":[{"headline":"Shot","duration":5}]},
                 {"artwork":artwork,"shots":[{"index":0,"layout":"world","world":{"items":[{"ref":"world1"}]}}]},{}]
        with patch.object(studio,"llm_json",side_effect=results):
            output=studio.crew_plan({"topic":"Test","format":"wide"})
        self.assertEqual(output["scenes"][0]["world"]["items"][0]["ref"],"world1")
        self.assertIn("world1",output["artwork"])
        conflicting=[{}, {"title":"Story","artwork":artwork,"scenes":[{"headline":"Shot","duration":5}]},
                     {"artwork":{"world1":{"asset":"vector","shapes":[{"kind":"ellipse","fill":"#123456"}]}}}]
        with patch.object(studio,"llm_json",side_effect=conflicting):
            with self.assertRaisesRegex(ValueError,"changed shared artwork"):studio.crew_plan({"topic":"Test","format":"wide"})

    def test_timestamp(self):
        self.assertEqual(studio.srt_time(61.234),"00:01:01,234")
if __name__=="__main__": unittest.main()
