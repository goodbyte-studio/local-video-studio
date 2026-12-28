import importlib.util
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

# Some historical speech tests import speech/launch_studio.py under the same
# module name. Load the root menu explicitly, independent of test import order.
spec = importlib.util.spec_from_file_location("unified_studio_launcher", Path(__file__).resolve().parents[1] / "launch_studio.py")
assert spec is not None and spec.loader is not None
launch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(launch)

class LaunchTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        for path in ("studio.py", "workspaces/kids/studio.py",
                     "workspaces/manim/server.ts", "workspaces/manim/node_modules/tsx/dist/cli.mjs"):
            f = self.root/path
            f.parent.mkdir(parents=True, exist_ok=True)
            f.touch()

    def test_general_and_kids_distinct_project_roots_and_ports(self):
        with patch.dict(os.environ, {"VIDEO_PORT":"9999","KIDS_VIDEO_PORT":"9998",
                                     "PORT":"9997","VIDEO_LLM_KEY":"synthetic","GEMINI_API_KEY":"synthetic"}):
            general, gcwd, genv = launch.prepare("general",self.root)
            kids, kcwd, kenv = launch.prepare("kids",self.root)
        self.assertEqual(gcwd,self.root)
        self.assertEqual(kcwd,self.root/"workspaces/kids")
        self.assertEqual(general,[sys.executable,str(gcwd/"studio.py")])
        self.assertEqual(kids,[sys.executable,str(kcwd/"studio.py")])
        self.assertEqual(genv["VIDEO_PORT"],"8765")
        self.assertEqual(kenv["KIDS_VIDEO_PORT"],"8766")
        self.assertNotIn("VIDEO_PORT",kenv)
        self.assertNotIn("KIDS_VIDEO_PORT",genv)
        for env in (genv,kenv):
            self.assertNotIn("VIDEO_LLM_KEY",env)
            self.assertNotIn("GEMINI_API_KEY",env)

    def test_manim_command_is_fixed_and_does_not_use_shell(self):
        with patch.object(launch.shutil,"which",return_value="/fixture/node"):
            command,cwd,env=launch.prepare("manim",self.root)
        self.assertEqual(cwd,self.root/"workspaces/manim")
        self.assertEqual(command,["/fixture/node",str(cwd/"node_modules/tsx/dist/cli.mjs"),str(cwd/"server.ts")])
        self.assertEqual(env["PORT"],"3000")

    def test_opt_in_and_missing_dependency(self):
        with patch.dict(os.environ, {"VIDEO_LLM_KEY":"synthetic"}):
            _,_,env=launch.prepare("general",self.root,inherit_provider_env=True)
            self.assertEqual(env["VIDEO_LLM_KEY"],"synthetic")
        with patch.object(launch.shutil,"which",return_value=None):
            with self.assertRaises(FileNotFoundError): launch.prepare("manim",self.root)
        with self.assertRaises(ValueError): launch.prepare("../arbitrary",self.root)

if __name__ == "__main__":
    unittest.main()
