"""Vercel Python function. The Vite client calls POST /api/analyze."""
import os

os.environ["RESUMEIQ_HOSTED"] = "1"

from backend.main import app
