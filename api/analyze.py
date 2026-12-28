import os
import json
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from google import genai
from google.genai import types

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class AnalyzeRequest(BaseModel):
    text: str
    mode: str = "meeting"  # "meeting" or "lecture"

class ActionItem(BaseModel):
    task: str
    owner: str
    deadline: str
    priority: str  # "High", "Medium", or "Low"

class AnalysisOutput(BaseModel):
    summary: list[str]
    key_points: list[str]
    action_items: list[ActionItem]

@app.get("/api/health")
def health():
    return {"status": "ok"}

@app.post("/api/analyze")
def analyze(req: AnalyzeRequest):
    if len(req.text.strip()) < 20:
        raise HTTPException(status_code=400, detail="Please enter at least 20 characters of text.")

    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured on the server.")

    client = genai.Client(api_key=api_key)

    prompt = f"""
You are an accurate assistant that analyzes rough {req.mode} transcripts or notes.

Rules:
1. "summary": Exactly 3 concise, clear bullet points.
2. "key_points": Key decisions (if meeting) or key concepts (if lecture).
3. "action_items": Every actionable task mentioned in the text.
4. Honesty guardrail: If an owner is NOT explicitly named, set owner to "Unassigned". If a deadline is NOT explicitly stated, set deadline to "No deadline stated". Do NOT guess or invent dates.
5. "priority": Must be one of "High", "Medium", or "Low".

Transcript:
{req.text}
"""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=AnalysisOutput,
                temperature=0.2,
            ),
        )
        return json.loads(response.text)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))