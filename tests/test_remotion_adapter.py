"""Authored visual adapter: no protected or generated audio in test fixtures."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import remotion_adapter as a


class Contract(unittest.TestCase):
    def test_example_and_dimensions(self):
        result=a.validate_source(a.EXAMPLE_SOURCE,{"width":360,"height":640})
        self.assertEqual((result["width"],result["height"],result["frame_count"],result["duration_seconds"]),(360,640,144,6))
        with self.assertRaises(a.AuthoredCompositionError):
            a.validate_source(a.EXAMPLE_SOURCE,{"width":640,"height":360})
        with self.assertRaises(a.AuthoredCompositionError):
            a.validate_source(a.EXAMPLE_SOURCE,{"fps":30})
        with self.assertRaises(a.AuthoredCompositionError):
            a.validate_source(a.EXAMPLE_SOURCE,{"duration_seconds":7})

    def test_rejects_executable_or_nonvisual_input(self):
        for code in ('import fs from "node:fs"; export const composition = {};','{}',
                     '{"width":720,"width":720}', 'export const composition = {foo:alert(1)};',
                     '{"x":NaN}', a.EXAMPLE_SOURCE.replace('"rect"','"audio"',1),
                     a.EXAMPLE_SOURCE.replace('"#273449"','"https://example.com/x"',1),
                     a.EXAMPLE_SOURCE.replace('"font_size":42','"font_size":10000',1)):
            with self.subTest(code=code[:55]),self.assertRaises(a.AuthoredCompositionError):
                a.validate_source(code)

    def test_keyframes_interpolate_and_render_not_static(self):
        spec=a.parse_source(a.EXAMPLE_SOURCE)
        layer=spec["layers"][0]
        self.assertEqual(a.layer_state(layer,0)["opacity"],0)
        self.assertEqual(a.layer_state(layer,20)["opacity"],1)
        self.assertGreater(a.layer_state(layer,10)["opacity"],0.5)
        meta=a.validate_source(a.EXAMPLE_SOURCE,{"width":360,"height":640})
        tiles=[a._layer_image(l,.5) for l in spec["layers"]]
        self.assertNotEqual(a._frame(spec,meta,tiles,0).tobytes(),a._frame(spec,meta,tiles,80).tobytes())

    def test_title_font_metrics_allow_fractional_bounds(self):
        for size in (46,64,82):
            for weight in ("normal","bold"):
                with self.subTest(size=size,weight=weight):
                    data={"width":720,"height":720,"fps":30,"durationInFrames":60,"background":"#21443a",
                          "layers":[{"type":"text","x":360,"y":360,"text":"An original title",
                                     "font_size":size,"font_weight":weight,"fill":"#ffffff","max_width":576}]}
                    spec=a.parse_source(json.dumps(data))
                    tile=a._layer_image(spec["layers"][0],1)
                    self.assertGreater(tile.width,0)
                    self.assertGreater(tile.height,0)
                    self.assertIsNotNone(tile.getbbox())

    def test_trusted_confirmation_without_runtime(self):
        with self.assertRaisesRegex(a.AuthoredCompositionError,"Confirm"):
            a.validate_source(a.EXAMPLE_TSX,dict(renderer="remotion",width=720,height=1280,fps=24,duration_seconds=6))

    @unittest.skipUnless((a.HOST/"node_modules"/"typescript"/"package.json").is_file(),"Optional reviewed Node host isn't installed.")
    def test_tsx_visual_contract(self):
        opts=dict(renderer="remotion",trusted_code=True,width=720,height=1280,fps=24,duration_seconds=6)
        self.assertEqual(a.validate_source(a.EXAMPLE_TSX,opts)["frame_count"],144)
        for code in (
            'import fs from "node:fs";\n'+a.EXAMPLE_TSX,
            'import {Audio} from "remotion";\n'+a.EXAMPLE_TSX,
            a.EXAMPLE_TSX.replace("const frame = useCurrentFrame();","const frame = fetch('https://example.com');"),
            a.EXAMPLE_TSX.replace("const frame = useCurrentFrame();","const frame = import('fs');"),
            a.EXAMPLE_TSX.replace("<svg width=",'<svg onClick={useCurrentFrame} width='),
            a.EXAMPLE_TSX.replace("<svg width=",'<svg dangerouslySetInnerHTML={{__html:"bad"}} width='),
            a.EXAMPLE_TSX.replace('backgroundColor: "#111827"','backgroundColor: "url(http://localhost:8000)"'),
            a.EXAMPLE_TSX.replace("const frame = useCurrentFrame();","const frame = globalThis.process;"),
            a.EXAMPLE_TSX.replace("const frame = useCurrentFrame();","let frame = 0;"),
        ):
            with self.subTest(code=code[:55]),self.assertRaises(a.AuthoredCompositionError):
                a.validate_source(code,opts)


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"FFmpeg/FFprobe are required.")
class RealRender(unittest.TestCase):
    def verify(self,path,meta,label=None):
        result=subprocess.run(["ffprobe","-v","error","-show_streams","-of","json",str(path)],
                              capture_output=True,text=True,check=True,timeout=20)
        streams=json.loads(result.stdout)["streams"]
        self.assertEqual(len(streams),1)
        self.assertEqual(streams[0]["codec_name"],"h264")
        self.assertEqual(streams[0]["pix_fmt"],"yuv420p")
        self.assertEqual((streams[0]["width"],streams[0]["height"]),(meta["width"],meta["height"]))
        self.assertEqual(int(streams[0]["nb_frames"]),meta["frame_count"])
        subprocess.run(["ffmpeg","-v","error","-i",str(path),"-f","null","-"],check=True,timeout=30)
        raw=[]
        for sec in ("0","1"):
            frame=subprocess.run(["ffmpeg","-v","error","-ss",sec,"-i",str(path),"-frames:v","1",
                "-f","rawvideo","-pix_fmt","rgb24","pipe:1"],capture_output=True,check=True,timeout=20)
            raw.append(frame.stdout)
        self.assertTrue(raw[0] and raw[1])
        self.assertNotEqual(raw[0],raw[1])
        evidence=os.environ.get("AUTHORED_EVIDENCE")
        if evidence:
            out=Path(evidence)
            out.mkdir(parents=True,exist_ok=True)
            label=label or meta["renderer"]
            dest=out/(label+"-demo.mp4")
            shutil.copyfile(path,dest)
            subprocess.run(["ffmpeg","-v","error","-ss","1.5","-i",str(dest),"-frames:v","1","-y",
                str(out/(label+"-frame.png"))],check=True,timeout=20)

    def test_compatible_render(self):
        with tempfile.TemporaryDirectory() as temp:
            progress=[]
            meta=a.render_authored_project(a.EXAMPLE_SOURCE,{"width":360,"height":640},Path(temp),
                                            lambda n,total:progress.append((n,total)))
            self.assertEqual(meta["renderer"],"compatible")
            self.assertEqual(progress[-1],(144,144))
            self.verify(meta["output_path"],meta)

    @unittest.skipUnless(os.environ.get("RUN_REAL_REMOTION")=="1","Opt-in real installed Chromium/Remotion render.")
    def test_remotion_deep_workspace(self):
        # Same dimensions/timing as the actual Studio UI test; the project
        # folder is intentionally long enough to exceed Unix socket limits.
        with tempfile.TemporaryDirectory() as temp:
            workspace=Path(temp)/("studio-workspace-"+"x"*30)/("project-"+"x"*32)/("trial-"+"x"*32)
            workspace.mkdir(parents=True)
            meta=a.render_authored_project(a.EXAMPLE_TSX,dict(renderer="remotion",trusted_code=True,width=720,
                    height=1280,fps=30,duration_seconds=2),workspace)
            output=Path(meta["output_path"])
            self.assertTrue(output.resolve().is_relative_to(workspace.resolve()))
            self.verify(output,meta,label="remotion-deep")
            self.assertEqual(list(output.parent.iterdir()),[output])

    @unittest.skipUnless(os.environ.get("RUN_REAL_REMOTION")=="1","Opt-in real installed Chromium/Remotion render.")
    def test_remotion_render(self):
        with tempfile.TemporaryDirectory() as temp:
            meta=a.render_authored_project(a.EXAMPLE_TSX,dict(renderer="remotion",trusted_code=True,width=360,
                    height=640,fps=24,duration_seconds=3),Path(temp))
            self.assertEqual(meta["renderer"],"remotion")
            self.verify(meta["output_path"],meta)
            self.assertEqual(list(Path(meta["output_path"]).parent.iterdir()),[Path(meta["output_path"])])


if __name__=="__main__":
    unittest.main()
