# ResumeIQ

The landing page doubles as the analyzer. Open **How it works** for the feature overview. Use **Dashboard** for totals and recent activity, or **History** to reopen a saved report.

## Vercel

Deploy the repository root using Vite. The Python function in api/analyze.py serves POST /api/analyze. In Vercel project settings, set GEMINI_API_KEY as a server-side secret in each intended environment and redeploy. Never save secrets in .env.example. Keep deployment protection enabled for private demos. Public access can consume your Gemini quota.

Hosted uploads are limited to 4 MB. Hosted reports are returned in the final stream event and stored only in the current browser's local storage for that domain. Clearing site data removes the history. Avoid shared browsers. Extracted text and the job description are sent to Gemini. The SQLite instructions below apply only to local use.

## Start on Windows

Requires Python 3.12 and Node.js 22.12+ (tested on Node 24). In PowerShell, from this folder, install and build once.

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run build
```

Set GEMINI_API_KEY on the backend. The service reads environment variables first, then the user-level file below, then the project's .env. Use a private file outside the OneDrive workspace to avoid syncing the key.

```powershell
New-Item -ItemType Directory -Force "$HOME\.resumeiq"
if (!(Test-Path "$HOME\.resumeiq\.env")) { Copy-Item .env.example "$HOME\.resumeiq\.env" }
notepad "$HOME\.resumeiq\.env"
```

Fill in GEMINI_API_KEY and save. GEMINI_MODEL is configurable if your account uses a different structured-output model. Private files are read at request time. Never put the key in a VITE_ variable or frontend source.

Start the app with this command. Stop it with Ctrl+C.

```powershell
.\.venv\Scripts\python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000. FastAPI serves the built React application and API together. For frontend development, keep the API running and use `npm.cmd run dev` in another terminal. Vite proxies /api. Rebuild and restart after changes for the single-server version.

## How it works

The React, TypeScript and Tailwind client submits multipart form data to POST /api/analyze. The FastAPI orchestrator in backend/agents.py streams actual stage transitions as newline-delimited JSON. The X-ResumeIQ header must be 1 on API calls.

1. PyMuPDF extracts selectable text from a PDF up to 5 MB, 20 pages and 45,000 characters. Scans require OCR elsewhere. Gemini extracts a candidate profile.
2. Gemini reads the posting (20–16,000 characters) and candidate skill vocabulary. It labels requirements and aligns equivalent spellings. Related skills are kept separate.
3. Python compares normalized names, removes duplicates and prioritizes required skills. Required skills weigh 2, preferred skills 1. A match earns full credit, a related skill in the profile earns half, and a gap earns zero. The estimate is 100 times earned points divided by available points, rounded to the nearest percent. Education and experience are reported separately. This measures skill alignment, not hiring probability.
4. Gemini receives the profile, role, requirements and gaps to produce edits, project ideas, interview preparation and a timeline.

backend/ai.py validates structured responses with Pydantic and retries temporary failures once with a 55-second HTTP timeout per attempt. No production fallback fabricates results. The final event follows the SQLite commit. GET /api/history returns summaries and GET /api/history/{id} returns a report.

## Data handling

Use on a trusted local computer only. There are no accounts. Anyone with access to the local server can view its history. Do not expose it on a network. Remove sensitive information before upload. Extracted text and job details go to Google Gemini. The app discards uploaded files and saves the filename, role, description, extracted profile (including candidate name), requirements, score, gaps, guidance, ID and timestamp in unencrypted SQLite at ~/.resumeiq/history.sqlite3. Only completed analyses are stored.

## Tests

```powershell
.\.venv\Scripts\python -m unittest -v
# Optional browser test requires installed Microsoft Edge and a built frontend
.\.venv\Scripts\python -m pip install playwright
$env:BROWSER_TEST='1'
.\.venv\Scripts\python -m unittest -v
```

The tests use synthetic PDFs, temporary SQLite files and mocked Gemini HTTP responses. The Python Developer scenario earns 5 of 7 points (71%). It tests extraction, data handoff, scoring, report persistence, history, dashboard navigation and mobile page width. Negative cases include invalid and blank PDFs, missing credentials, timeout retry and invalid output. The browser test writes preview.png. Live Gemini output quality, access and quota require a configured key and a separate live analysis.

