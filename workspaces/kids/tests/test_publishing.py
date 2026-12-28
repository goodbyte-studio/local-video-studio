import json,tempfile,unittest
from pathlib import Path
import publishing

class PublishingTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.folder=Path(self.tmp.name)
        (self.folder/"storyboard.json").write_text(json.dumps({"title":"Original example","description":"An original explanation","tags":["example","geometry"],"scenes":[{"headline":"A useful headline","citation":"https://example.org/source"},{"headline":"Another scene","citation":"https://example.org/source"},{"citation":"file:///secret"}]}))
        (self.folder/"audio-rights.json").write_text('{"tracks":[]}')
        (self.folder/"media-manifest.json").write_text('{"selected_inputs":[]}')
    def tearDown(self):self.tmp.cleanup()
    def test_metadata_is_unapproved_private_only(self):
        d=publishing.metadata(self.folder,{"approval":"approved","upload_status":"uploaded","visibility":"public"})
        self.assertEqual(d["approval"],"not-approved");self.assertEqual(d["upload_status"],"not-uploaded")
        self.assertEqual(d["visibility"],"private (proposed only)");self.assertEqual(d["audience"],"made-for-kids")
        self.assertEqual(d["source_urls"],["https://example.org/source"])
        self.assertIn("geometry",d["keywords"]);self.assertTrue(any("No narration" in w for w in d["warnings"]))
    def test_metadata_edits_and_unicode(self):
        d=publishing.metadata(self.folder,{"title":"A × B","description":"New draft","keywords":"geometry, geometry, useful","audience":"made-for-kids"})
        self.assertEqual(d["title"],"A × B");self.assertEqual(d["keywords"],["geometry","useful"]);self.assertEqual(d["audience"],"made-for-kids")
        for invalid in [{"title":""},{"title":"x"*101},{"thumbnail_title":"x"*71},{"audience":"unknown"}]:
            with self.assertRaises(ValueError):publishing.metadata(self.folder,invalid)
    def test_kids_policy(self):
        d=publishing.metadata(self.folder,edition="kids")
        self.assertEqual(d["audience"],"made-for-kids");self.assertEqual(d["comments"],"not supported");self.assertTrue(d["adult_review_required"])
        with self.assertRaises(ValueError):publishing.metadata(self.folder,{"audience":"general"},edition="kids")
    def test_missing_and_traversal(self):
        for invalid in ("../outside","x"*32,"a"*32):
            with self.assertRaises(ValueError):publishing.completed_folder(self.folder,invalid)
