"""Regression for safe local Workshop compilation and portable design ABI."""
import copy
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from PIL import Image
from playwright.sync_api import sync_playwright

from build_workshop_share import make_share
from compile_local_workshop import compile_workshop, plan, cstr, valid_box, inside_safe
from test_local_workshop import make_local_workshop, EDITOR


class LocalWorkshopCompilation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp=TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.root=Path(temp.name)
        cls.chromium=os.getenv("PROTONLINK_TEST_CHROMIUM")
        cls.source=cls.root/"parade.json"
        cls.example=make_local_workshop(cls.source,cls.chromium)
        with sync_playwright() as pw, pw.chromium.launch(executable_path=cls.chromium) as browser:
            tab=browser.new_page()
            tab.goto(EDITOR.as_uri())
            cls.reference=tab.evaluate("() => JSON.parse(JSON.stringify(project))")

    def test_compiles_review_archive_and_keeps_moved_hits_and_rig_data(self):
        # A full local layout must work even without a fixed-slot override.
        portable=copy.deepcopy(self.example)
        portable["buttonProfile"]["buttons"]=[]
        pack=next(s for s in portable["project"]["screens"] if s["name"]=="Pack")
        del next(e for e in pack["els"] if e.get("action")=="vent")["buttonCommand"]
        raw=self.root/"portable.json"
        raw.write_text(json.dumps(portable))
        archive=self.root/"portable.zip"
        make_share(raw,archive,self.chromium)
        with ZipFile(archive) as zipped:
            self.assertEqual(zipped.read("workshop.json"),raw.read_bytes())
        out=self.root/"compiled"
        report=compile_workshop(archive,out,self.chromium)
        self.assertEqual([p["name"] for p in report["pages"]],["Pack","Parade"])
        parade=report["pages"][1]
        self.assertEqual(parade["buttons"][0]["action"],"vent")
        self.assertEqual(parade["buttons"][0]["hold_ms"],1000)
        self.assertNotEqual(parade["buttons"][0]["touch"],parade["buttons"][0]["art"])
        self.assertEqual(parade["fields"][-2]["binding"],"pack_voltage")
        self.assertEqual(parade["fields"][-2]["rig"],"gpstar-ii")
        with Image.open(out/"page-01.png") as proof:
            self.assertEqual(proof.size,(410,502))
        native=(out/"workshop_layout.h").read_text()
        self.assertIn("100,213,210,81,-1,1000,PL_BIND_VENT",native)
        self.assertIn("72,159,266,27,0x",native)
        preview=json.loads((out/"protonlink-layout-preview.json").read_bytes())
        self.assertTrue(preview["pages"][1]["image"].startswith("data:image/png;base64,"))
        with self.assertRaisesRegex(ValueError,"new or empty"):
            compile_workshop(archive,out,self.chromium)

    def test_refuses_stacked_invoked_areas_unreachable_routes_and_system_changes(self):
        def invalid(change, message):
            design=copy.deepcopy(self.example["project"])
            change({s["name"]:s for s in design["screens"]})
            with self.assertRaisesRegex(ValueError,message):
                plan(design,self.reference)

        def vent(pages):
            return next(e for e in pages["Parade"]["els"] if e.get("buttonCommand")=="vent")
        def entry(pages):
            return next(e for e in pages["Pack"]["els"] if e["id"]=="fixture_open_parade")
        invalid(lambda p: vent(p).update(touchBounds={"x":0,"y":0,"w":9,"h":9}),"rounded safe area")
        invalid(lambda p: vent(p).update(buttonCommand="/pack/on"),"unsupported action")
        invalid(lambda p: vent(p).update(target="Pack"),"never both")
        invalid(lambda p: vent(p).update(touchBounds={"x":100,"y":212,"w":210,"h":194}),"overlaps")
        invalid(lambda p: entry(p).update(target="page-bad"),"destination.*missing")
        invalid(lambda p: entry(p).update(target=""),"No route from Pack")
        invalid(lambda p: p["Field Lock"]["els"][-1].update(hold=0),"protected")

    def test_preflight_flags_layers_and_cli_agrees_without_blocking_save(self):
        with sync_playwright() as pw, pw.chromium.launch(executable_path=self.chromium) as browser:
            tab=browser.new_page(accept_downloads=True)
            tab.goto(EDITOR.as_uri())
            tab.locator("#file").set_input_files(self.source)
            tab.locator("#notice").get_by_text("Workshop bundle loaded.").wait_for()
            tab.evaluate("""() => {
                const p=project.screens.find(s=>s.name==='Parade');
                p.els.find(e=>e.binding==='pack_temperature').rigVisibility='gpstar-i';
                p.els.push(item('slider','Unsupported fader',72,280,200,70,{id:'test-fader'}));
            }""")
            tab.locator("#watchCheck").click()
            self.assertIn("2 issues",tab.locator("#watchCheckSummary").inner_text())
            tab.get_by_role("button",name="Parade / Unsupported fader").click()
            self.assertEqual(tab.locator("#screenTitle").inner_text(),"Parade")
            self.assertEqual(tab.evaluate("() => selected"),"test-fader")
            draft=self.root/"incomplete.json"
            with tab.expect_download() as download:
                tab.locator("#save").click()
            download.value.save_as(draft)
            self.assertTrue(draft.is_file())
        with self.assertRaisesRegex(ValueError,"Pack Temperature requires GPStar Gen II"):
            compile_workshop(draft,self.root/"invalid",self.chromium)

    def test_integer_canvas_and_c_data_are_bounded(self):
        self.assertTrue(valid_box({"x":0,"y":0,"w":410,"h":502}))
        self.assertFalse(inside_safe({"x":8,"y":8,"w":44,"h":44}))
        self.assertFalse(valid_box({"x":True,"y":0,"w":410,"h":502}))
        self.assertEqual(cstr('x\n"\\é'),r'"x\012\042\134\303\251"')


if __name__=="__main__":
    unittest.main()
