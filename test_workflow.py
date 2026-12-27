import json
import os
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
import pymupdf
import uvicorn
from fastapi.testclient import TestClient
from backend import main

POSTING = ("Python Developer: Build APIs with Python and Django. Must have Python, Django "
           "and communication skills. Docker preferred. One year of development experience.")
PROFILE = dict(name="Test Candidate", education=["BSc Computing"], technical=["Python", "Flask"],
               soft=["Communication"], projects=["Flask task API"], experience=[], certifications=[])
JOB = dict(education="Not specified", experience="One year", requirements=[
    dict(skill=s, priority="preferred" if s=="Docker" else "required",
         category="soft" if s=="Communication" else "technical",
         related_skill="Flask" if s=="Django" else "-")
    for s in ("Python", "Communication", "Django", "Docker")])
PLAN = dict(learn=["Django", "Docker"], improvements=["Describe Flask API endpoints"],
            projects=["Containerize the task API"], interview=["Explain Django routing"],
            roadmap=[dict(period="Week 1", goal="Learn Django", action="Port the Flask API to Django")])


def sample(blank=False):
    with pymupdf.open() as pdf:
        page = pdf.new_page()
        if not blank:
            page.insert_text((60, 80), "Test Candidate\nBSc Computing\nPython, Flask, Communication\nFlask task API")
        return pdf.tobytes()


def reply(data):
    return httpx.Response(200, json={"candidates":[{"content":{"parts":[{"text":json.dumps(data)}]}}]})


class Workflow(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=".")
        self.addCleanup(temp.cleanup)
        self.enterContext(patch.object(main, "DB", Path(temp.name)/"test.sqlite"))
        self.enterContext(patch.dict(os.environ, GEMINI_API_KEY="test-only"))
        self.client = TestClient(main.app, headers={"X-ResumeIQ":"1"})

    def run_pdf(self, pdf):
        res = self.client.post("/api/analyze", files={"resume":("resume.pdf",pdf,"application/pdf")},
                               data={"role":"Python Developer","description":POSTING})
        self.assertEqual(res.status_code, 200)
        return [json.loads(line) for line in res.text.splitlines()]

    def test_pipeline(self):
        with patch("httpx.AsyncClient.post", side_effect=[reply(x) for x in [PROFILE,JOB,PLAN]]) as post:
            events = self.run_pdf(sample())
            self.assertIn("Flask task API",str(post.call_args_list[0]))
            self.assertIn("candidate_vocabulary",str(post.call_args_list[1]))
            self.assertIn("partial",str(post.call_args_list[2]))
        self.assertEqual([e["stage"] for e in events],[0,0,1,2,3,4])
        saved = self.client.get("/api/history").json()
        self.assertEqual(saved[0]["id"], events[-1]["id"])
        report = self.client.get("/api/history/"+saved[0]["id"]).json()
        self.assertEqual(report["score"],71)
        self.assertEqual(report["advice"], PLAN)
        self.assertEqual([r["status"] for r in report["gap"]["rows"]],["matched","matched","partial","missing"])

    def test_errors(self):
        self.assertIn("scanned",self.run_pdf(sample(True))[-1]["error"])
        self.assertIn("Invalid PDF",self.run_pdf(b"no")[-1]["error"])
        with patch.dict(os.environ,GEMINI_API_KEY=""):
            self.assertIn("GEMINI_API_KEY",self.run_pdf(sample())[-1]["error"])
        with patch("httpx.AsyncClient.post",side_effect=[httpx.ReadTimeout("timeout"),reply({})]) as post:
            self.assertIn("invalid",self.run_pdf(sample())[-1]["error"])
            self.assertEqual(post.call_count,2)
        self.assertEqual(self.client.get("/api/history").json(),[])

    def test_hosted(self):
        with patch.object(main, "HOSTED", True), patch("httpx.AsyncClient.post", side_effect=[
            reply(x) for x in [PROFILE, JOB, PLAN]
        ]):
            event = self.run_pdf(sample())[-1]
            self.assertEqual(event["report"]["score"], 71)
            self.assertEqual(event["report"]["id"], event["id"])
            self.assertFalse(main.DB.exists())
            self.assertEqual(self.client.get("/api/history").status_code, 404)

    @unittest.skipUnless(os.getenv("BROWSER_TEST"),"optional browser test")
    def test_browser(self):
        from playwright.sync_api import sync_playwright
        server = uvicorn.Server(uvicorn.Config(main.app, host="127.0.0.1",port=0,log_level="error"))
        thread = threading.Thread(target=server.run, daemon=True)
        thread.start()
        try:
            for _ in range(100):
                if server.started: break
                time.sleep(.05)
            port = server.servers[0].sockets[0].getsockname()[1]
            with sync_playwright() as pw, patch("httpx.AsyncClient.post",side_effect=[reply(x) for x in [PROFILE,JOB,PLAN]]):
                browser = pw.chromium.launch(channel="msedge",headless=True)
                page = browser.new_page(viewport={"width":1366,"height":920})
                page.set_default_timeout(5000)
                page.goto(f"http://127.0.0.1:{port}")
                page.wait_for_selector(".drop")
                page.wait_for_timeout(500)
                page.screenshot(path="preview.png",full_page=True)
                page.locator("input[type=file]").set_input_files({"name":"resume.pdf","mimeType":"application/pdf","buffer":sample()})
                page.locator("input[name=role]").fill("Python Developer")
                page.locator("textarea").fill(POSTING)
                page.get_by_text("Analyze Resume",exact=True).click()
                page.get_by_text("71%",exact=True).wait_for()
                page.get_by_text("Port the Flask API to Django").wait_for()
                page.get_by_text("History",exact=True).click()
                page.locator(".row").click()
                page.get_by_text("Test Candidate",exact=True).wait_for()
                page.get_by_text("Dashboard",exact=True).click()
                page.locator(".row").wait_for()
                page.set_viewport_size({"width":375,"height":812})
                page.get_by_text("New analysis").click()
                page.wait_for_selector(".drop")
                self.assertTrue(page.evaluate("document.body.scrollWidth <= innerWidth"))
                browser.close()
        finally:
            server.should_exit = True
            thread.join(3)


if __name__ == "__main__":
    unittest.main()

