import json
import os
import sqlite3
import uuid
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, Request
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .agents import orchestrate
from .ai import AnalysisError

app = FastAPI(docs_url=None, redoc_url=None)
HOSTED = os.getenv("RESUMEIQ_HOSTED") == "1" or os.getenv("VERCEL") == "1"
if not HOSTED:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])
DB = Path.home() / ".resumeiq" / "history.sqlite3"
LIMIT_MB = 4 if HOSTED else 5
LIMIT = LIMIT_MB * 1024 * 1024


@app.middleware("http")
async def local_access(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        if request.headers.get("x-resumeiq") != "1":
            return JSONResponse({"detail": "Use the ResumeIQ app."}, 403)
        if int(request.headers.get("content-length", "0")) > LIMIT + 100000:
            return JSONResponse({"detail": f"Upload a PDF up to {LIMIT_MB} MB."}, 413)
        if HOSTED and request.url.path != "/api/analyze":
            return JSONResponse({"detail": "History is stored in your browser."}, 404)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Frame-Options"] = "DENY"
    return response


def connect():
    DB.parent.mkdir(exist_ok=True)
    db = sqlite3.connect(DB)
    db.row_factory = sqlite3.Row
    db.execute("""CREATE TABLE IF NOT EXISTS reports(
        id TEXT PRIMARY KEY, created TEXT, filename TEXT, role TEXT,
        description TEXT, score INTEGER, report TEXT)""")
    return db


@app.get("/api/history")
def history():
    with closing(connect()) as db:
        return [dict(row) for row in db.execute(
            "SELECT id, created, filename, role, score FROM reports ORDER BY created DESC")]


@app.get("/api/history/{analysis_id}")
def detail(analysis_id: str):
    with closing(connect()) as db:
        row = db.execute("SELECT * FROM reports WHERE id=?", (analysis_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Analysis not found.")
        data = dict(row)
        return {**json.loads(data.pop("report")), **data}


@app.post("/api/analyze")
async def analyze(resume: UploadFile = File(), role: str = Form(), description: str = Form()):
    filename = Path(resume.filename or "").name
    role, description = role.strip(), description.strip()
    if not filename.lower().endswith(".pdf") or resume.content_type != "application/pdf":
        raise HTTPException(400, "Upload a PDF file.")
    if not 1 <= len(role) <= 120 or not 20 <= len(description) <= 16000:
        raise HTTPException(400, "Enter a job title and 20–16,000 characters of job description.")
    pdf = await resume.read(LIMIT + 1)
    await resume.close()
    if len(pdf) > LIMIT:
        raise HTTPException(413, f"PDF exceeds {LIMIT_MB} MB.")

    async def events():
        try:
            async for event in orchestrate(pdf, role, description):
                if "report" in event:
                    report = event.pop("report")
                    event["id"] = uuid.uuid4().hex
                    created = datetime.now(timezone.utc).isoformat()
                    if HOSTED:
                        event["report"] = dict(**report, id=event["id"], created=created, filename=filename,
                                               role=role, description=description, score=report["gap"]["score"])
                    else:
                        with closing(connect()) as db, db:
                            db.execute("INSERT INTO reports VALUES (?, ?, ?, ?, ?, ?, ?)",
                                       (event["id"], created, filename, role, description,
                                        report["gap"]["score"], json.dumps(report)))
                yield json.dumps(event) + "\n"
        except AnalysisError as exc:
            yield json.dumps({"error": str(exc)}) + "\n"
        except sqlite3.Error:
            yield json.dumps({"error": "Cannot save analysis. Check local storage permissions."}) + "\n"
        except Exception:
            yield json.dumps({"error": "Analysis failed. Check the PDF and try again."}) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson")


dist = Path(__file__).resolve().parents[1] / "dist"
if not HOSTED and dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))

