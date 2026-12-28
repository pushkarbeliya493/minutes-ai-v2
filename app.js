const SAMPLE_MEETING = [
  "Team sync for UEC BuildFest 2027.",
  "Divya will finish the FastAPI endpoint by December 30.",
  "Prithviraj needs to design the Phase-1 pitch deck slides by January 1.",
  "Palak (not yet joined) was mentioned for collecting sample lecture transcripts, no exact deadline yet.",
  "We decided to deploy on Vercel for free hosting and keep speaker diarization for Phase 2.",
  "Someone should record the 90-second YouTube demo video by January 2."
].join(" ");

const SAMPLE_LECTURE = [
  "Today in Engineering Chemistry we covered corrosion and prevention methods.",
  "Dry corrosion occurs due to direct chemical attack by gases, while wet corrosion requires an electrolyte.",
  "Assignment 3 on galvanic cells is due Friday.",
  "Everyone should review the Nernst equation before the next lab."
].join(" ");

const ACTIVE_MEMBERS = ["Divya", "Prithviraj"];
const EXCLUDED_MEMBERS = ["Palak"];

const modeSelect = document.getElementById("mode");
const transcriptInput = document.getElementById("transcript");
const analyzeBtn = document.getElementById("analyze-btn");
const sampleMeetingBtn = document.getElementById("sample-meeting");
const sampleLectureBtn = document.getElementById("sample-lecture");
const clearBtn = document.getElementById("clear-btn");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");
const summaryListEl = document.getElementById("summary-list");
const decisionsListEl = document.getElementById("decisions-list");
const actionsBodyEl = document.getElementById("actions-body");
const exportCsvBtn = document.getElementById("export-csv");
const exportIcsBtn = document.getElementById("export-ics");

let latestActionItems = [];

function normalizeOwner(owner) {
  const cleaned = (owner || "").trim();
  if (!cleaned) return "Unassigned";
  const isExcluded = EXCLUDED_MEMBERS.some(
    (excluded) => excluded.toLowerCase() === cleaned.toLowerCase()
  );
  return isExcluded ? "Unassigned" : cleaned;
}

function normalizeDeadline(deadline) {
  const cleaned = (deadline || "").trim();
  return cleaned || "No deadline stated";
}

function setStatus(message, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.className = isError ? "status error" : "status";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeCsvCell(value) {
  const safe = String(value ?? "").replace(/"/g, '""');
  return `"${safe}"`;
}

function escapeIcsText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function renderResults(data) {
  const summary = Array.isArray(data.summary) ? data.summary : [];
  const decisions = Array.isArray(data.decisions) ? data.decisions : [];
  const rawActions = Array.isArray(data.action_items) ? data.action_items : [];

  latestActionItems = rawActions.map((item) => ({
    task: (item.task || "Follow up").trim() || "Follow up",
    owner: normalizeOwner(item.owner),
    deadline: normalizeDeadline(item.deadline),
  }));

  if (summaryListEl) {
    summaryListEl.innerHTML = summary
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join("");
  }

  if (decisionsListEl) {
    decisionsListEl.innerHTML = decisions.length
      ? decisions.map((line) => `<li>${escapeHtml(line)}</li>`).join("")
      : "<li>No explicit decisions recorded.</li>";
  }

  if (actionsBodyEl) {
    actionsBodyEl.innerHTML = latestActionItems.length
      ? latestActionItems
          .map(
            (item) => `
              <tr>
                <td>${escapeHtml(item.task)}</td>
                <td>${escapeHtml(item.owner)}</td>
                <td>${escapeHtml(item.deadline)}</td>
              </tr>
            `
          )
          .join("")
      : `<tr><td colspan="3">No action items found.</td></tr>`;
  }

  if (resultsEl) {
    resultsEl.hidden = false;
  }
}

async function analyzeTranscript() {
  const text = (transcriptInput?.value || "").trim();
  if (!text) {
    setStatus("Please paste or load a transcript before analyzing.", true);
    return;
  }

  const mode = modeSelect?.value === "lecture" ? "lecture" : "meeting";

  analyzeBtn.disabled = true;
  setStatus("Analyzing transcript with Gemini...");

  try {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        mode,
        active_members: ACTIVE_MEMBERS,
        excluded_members: EXCLUDED_MEMBERS,
      }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.detail || `Request failed with status ${response.status}`);
    }

    renderResults(payload);
    setStatus("Analysis complete.");
  } catch (err) {
    setStatus(`Error: ${err.message}`, true);
  } finally {
    analyzeBtn.disabled = false;
  }
}

function exportCsv() {
  if (!latestActionItems.length) {
    setStatus("No action items to export as CSV.", true);
    return;
  }

  const rows = [
    ["Task", "Owner", "Deadline"].map(escapeCsvCell).join(","),
    ...latestActionItems.map((item) =>
      [item.task, item.owner, item.deadline].map(escapeCsvCell).join(",")
    ),
  ];

  downloadFile("minutesai-action-items.csv", rows.join("\n"), "text/csv;charset=utf-8;");
}

function exportIcs() {
  if (!latestActionItems.length) {
    setStatus("No action items to export as .ics.", true);
    return;
  }

  const nowStamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const events = latestActionItems.map((item, idx) => {
    const summary = escapeIcsText(`${item.task} (${item.owner})`);
    const description = escapeIcsText(
      `Owner: ${item.owner} | Deadline: ${item.deadline}`
    );
    return [
      "BEGIN:VEVENT",
      `UID:minutesai-${idx + 1}-${Date.now()}@minutes-ai`,
      `DTSTAMP:${nowStamp}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${description}`,
      "END:VEVENT",
    ].join("\r\n");
  });

  const calendar = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MinutesAI//UEC BuildFest 2027//EN",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");

  downloadFile("minutesai-action-items.ics", calendar, "text/calendar;charset=utf-8;");
}

sampleMeetingBtn?.addEventListener("click", () => {
  if (modeSelect) modeSelect.value = "meeting";
  if (transcriptInput) transcriptInput.value = SAMPLE_MEETING;
  setStatus("Loaded Sample Meeting transcript.");
});

sampleLectureBtn?.addEventListener("click", () => {
  if (modeSelect) modeSelect.value = "lecture";
  if (transcriptInput) transcriptInput.value = SAMPLE_LECTURE;
  setStatus("Loaded Sample Lecture transcript.");
});

clearBtn?.addEventListener("click", () => {
  if (transcriptInput) transcriptInput.value = "";
  latestActionItems = [];
  if (resultsEl) resultsEl.hidden = true;
  setStatus("");
});

analyzeBtn?.addEventListener("click", analyzeTranscript);
exportCsvBtn?.addEventListener("click", exportCsv);
exportIcsBtn?.addEventListener("click", exportIcs);