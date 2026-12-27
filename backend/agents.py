from typing import Literal
from pydantic import BaseModel, Field, ConfigDict
import pymupdf

from .ai import AnalysisError, generate


class Record(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, str_min_length=1, str_max_length=1500)


class Profile(Record):
    name: str
    education: list[str]
    technical: list[str]
    soft: list[str]
    projects: list[str]
    experience: list[str]
    certifications: list[str]


class Requirement(Record):
    skill: str
    priority: Literal["required", "preferred"]
    category: Literal["technical", "soft"]
    related_skill: str


class Job(Record):
    requirements: list[Requirement] = Field(max_length=80)
    education: str
    experience: str


class Step(Record):
    period: str
    goal: str
    action: str


class Guidance(Record):
    learn: list[str]
    improvements: list[str] = Field(min_length=1)
    projects: list[str] = Field(min_length=1)
    interview: list[str] = Field(min_length=1)
    roadmap: list[Step] = Field(min_length=1)


def extract(pdf):
    if not pdf.startswith(b"%PDF-"):
        raise AnalysisError("Invalid PDF. Upload a valid PDF resume.")
    try:
        with pymupdf.open(stream=pdf, filetype="pdf") as doc:
            if doc.needs_pass:
                raise AnalysisError("Remove the PDF password before uploading.")
            if doc.page_count > 20:
                raise AnalysisError("Use a resume of 20 pages or fewer.")
            text = ""
            for page in doc:
                text += page.get_text() + "\n"
                if len(text) > 45000:
                    raise AnalysisError("Resume exceeds 45,000 characters.")
    except (RuntimeError, ValueError, pymupdf.FileDataError):
        raise AnalysisError("Cannot read this PDF. Export a new copy.")
    if not text.strip():
        raise AnalysisError("Empty or scanned PDF. Upload a PDF with selectable text.")
    return text


async def resume_agent(text):
    return await generate(
        "Extract only evidence in this resume. Include skills demonstrated by projects. Use empty arrays for missing "
        "fields and 'Unnamed candidate' if needed. Exclude contact details, addresses and identifiers.",
        {"resume": text}, Profile)


async def job_agent(role, description, profile):
    return await generate(
        "Extract distinct skills exclusively from the job posting, without inferring requirements from the candidate. "
        "Default to required unless explicitly optional. Use 'Not specified' for missing education or experience. "
        "Use the candidate's exact spelling for equivalent skills. For a related but insufficient skill (e.g. "
        "Flask for Django), put its exact candidate spelling in related_skill, otherwise use '-'. "
        "Return no requirements if there are no identifiable skills.",
        {"role": role, "posting": description, "candidate_vocabulary": profile.technical + profile.soft}, Job)


def gap_agent(profile, job):
    skills = {s.casefold() for s in profile.technical + profile.soft}
    rows = []
    seen = set()
    earned = total = 0
    for req in sorted(job.requirements, key=lambda r: r.priority != "required"):
        name = req.skill.casefold()
        if name in seen:
            continue
        seen.add(name)
        weight = 2 if req.priority == "required" else 1
        related = req.related_skill.casefold() in skills and req.related_skill != "-"
        status = "matched" if name in skills else "partial" if related else "missing"
        earned += weight * {"matched": 1, "partial": .5, "missing": 0}[status]
        total += weight
        rows.append(dict(**req.model_dump(), status=status))
    if not total:
        raise AnalysisError("No job skills found. Include concrete skills in the job description.")
    return dict(score=int(100 * earned / total + .5), earned=earned, total=total, rows=rows)


async def career_agent(profile, role, job, gap):
    return await generate(
        "Coach this candidate for the target job. Prioritize missing required skills then partial skills in learn. "
        "Give concrete resume edits grounded in their experience, relevant portfolio project ideas, interview "
        "questions and a sequenced weekly roadmap with measurable deliverables. If all skills match, deepen strengths. "
        "Use at most 5 entries per list.",
        dict(candidate=profile.model_dump(), role=role, job=job.model_dump(), assessment=gap), Guidance)


async def orchestrate(pdf, role, description):
    yield dict(stage=0)
    text = extract(pdf)
    yield dict(stage=0, extracted=len(text.strip()))
    profile = await resume_agent(text)
    yield dict(stage=1, summary=f"{len(profile.technical) + len(profile.soft)} skills extracted")
    job = await job_agent(role, description, profile)
    yield dict(stage=2, summary="Job requirements classified")
    gap = gap_agent(profile, job)
    yield dict(stage=3, summary=f"{gap['score']}% skill match")
    advice = await career_agent(profile, role, job, gap)
    yield dict(stage=4, summary="Learning plan created",
               report=dict(profile=profile.model_dump(), job=job.model_dump(), gap=gap, advice=advice.model_dump()))

