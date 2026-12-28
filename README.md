# MinutesAI — Meeting & Lecture Summarizer

Built for **UEC BuildFest 2027 (Phase 1)**.

## Problem
Students, coding clubs, and project teams lose important deadlines and decisions inside messy meeting notes and lecture transcripts.

## Solution
MinutesAI turns raw text into:
- A concise **3-bullet summary**
- **Key decisions** (Meeting mode) or **Key concepts** (Lecture mode)
- A structured **Action Items table** (`Task | Owner | Deadline | Priority`)
- One-click **CSV** and **.ics calendar** exports

## Honesty Guardrail
When an owner or deadline is missing from the transcript, the AI explicitly outputs `Unassigned` or `No deadline stated` instead of guessing.

## Tech Stack
- **Frontend:** HTML, CSS, JavaScript
- **Backend:** FastAPI (Python Serverless Function on Vercel)
- **AI Layer:** Google Gemini API (`gemini-2.5-flash`) with Pydantic Structured Outputs

## Live Demo
- MVP URL: *(paste your Vercel URL after Step 5)*
- Video Demo: *(paste your YouTube URL after Step 6)*