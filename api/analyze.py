import json
import os
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent.parent

DEFAULT_ACTIVE_MEMBERS = ["Divya", "Prithviraj"]
DEFAULT_EXCLUDED_MEMBERS = ["Palak"]

NO_CACHE_HEADERS = {
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
}

app = FastAPI(title="MinutesAI", version="0.1.0")


class AnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=1)
    mode: Literal["meeting", "lecture"] = "meeting"
    active_members: list[str] = Field(default_factory=lambda: list(DEFAULT_ACTIVE_MEMBERS))
    excluded_members: list[str] = Field(default_factory=lambda: list(DEFAULT_EXCLUDED_MEMBERS))


class ActionItem(BaseModel):
    task: str
    owner: str = "Unassigned"
    deadline: str = "No deadline stated"


class AnalyzeResponse(BaseModel):
    summary: list[str]
    decisions: list[str]
    action_items: list[ActionItem]


@app.get("/", response_class=HTMLResponse)
def serve_index():
    index_path = BASE_DIR / "index.html"
    if index_path.exists():
        return FileResponse(index_path, media_type="text/html", headers=NO_CACHE_HEADERS)
    return HTMLResponse("<h1>MinutesAI API is running</h1><p>Visit /docs</p>")


@app.get("/app.js")
def serve_app_js():
    js_path = BASE_DIR / "app.js"
    if js_path.exists():
        return FileResponse(js_path, media_type="application/javascript", headers=NO_CACHE_HEADERS)
    raise HTTPException(status_code=404, detail="app.js not found")


@app.get("/style.css")
def serve_style_css():
    css_path = BASE_DIR / "style.css"
    if css_path.exists():
        return FileResponse(css_path, media_type="text/css", headers=NO_CACHE_HEADERS)
    raise HTTPException(status_code=404, detail="style.css not found")


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze(req: AnalyzeRequest):
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")

    client = genai.Client(api_key=api_key)
    model = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")

    active_list = [m.strip() for m in req.active_members if m.strip()]
    excluded_lookup = {m.strip().lower() for m in req.excluded_members if m.strip()}
    excluded_display = [m.strip() for m in req.excluded_members if m.strip()]

    team_rule = (
        f"Active team members: {', '.join(active_list) if active_list else 'None specified'}. "
        f"Exception/excluded (not yet joined): {', '.join(excluded_display) if excluded_display else 'None'}. "
        "Never assign action items to excluded members; use 'Unassigned' instead.\n"
    )

    prompt = (
        f"Analyze this {req.mode} transcript. Return JSON with:\n"
        "- summary: exactly 3 concise bullet strings\n"
        "- decisions: list of key decisions (empty list if none)\n"
        "- action_items: list of objects with {task, owner, deadline}. "
        "If owner is missing, use 'Unassigned'. If deadline is missing, use 'No deadline stated'.\n"
        f"{team_rule}\n"
        f"Transcript:\n{req.text}"
    )

    try:
        response = client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=AnalyzeResponse,
            ),
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Gemini request failed: {exc}") from exc

    try:
        data = json.loads(response.text)
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Invalid JSON returned by Gemini") from exc

    items: list[ActionItem] = []
    for item in data.get("action_items", []):
        raw_owner = (item.get("owner") or "Unassigned").strip() or "Unassigned"
        if raw_owner.lower() in excluded_lookup:
            raw_owner = "Unassigned"
        raw_deadline = (item.get("deadline") or "No deadline stated").strip() or "No deadline stated"
        raw_task = (item.get("task") or "").strip() or "Follow up"
        items.append(
            ActionItem(
                task=raw_task,
                owner=raw_owner,
                deadline=raw_deadline,
            )
        )

    return AnalyzeResponse(
        summary=data.get("summary", [])[:3],
        decisions=data.get("decisions", []),
        action_items=items,
    )