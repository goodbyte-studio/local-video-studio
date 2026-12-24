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
    def test_timestamp(self):
        self.assertEqual(studio.srt_time(61.234),"00:01:01,234")
if __name__=="__main__": unittest.main()
