let lastActions = [];

const SAMPLES = {
  meeting: `Team sync for UEC BuildFest 2027. Anil will finish the FastAPI endpoint by December 30. Muskan needs to design the Phase-1 pitch deck slides by January 1. Vivek is collecting sample lecture transcripts, no exact deadline yet. We decided to deploy on Vercel for free hosting and keep speaker diarization for Phase 2. Someone should record the 90-second YouTube demo video by January 2.`,
  lecture: `Today in Engineering Chemistry we covered corrosion and prevention methods. Dry corrosion occurs due to direct chemical attack by gases, while wet corrosion requires an electrolyte. Assignment 3 on galvanic cells is due Friday. Everyone should review the Nernst equation before the next lab.`
};

const modeEl = document.getElementById("mode");
const transcriptEl = document.getElementById("transcript");
const analyzeBtn = document.getElementById("analyzeBtn");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");
const pointsTitleEl = document.getElementById("pointsTitle");

document.getElementById("sampleMeeting").onclick = () => {
  modeEl.value = "meeting";
  transcriptEl.value = SAMPLES.meeting;
};

document.getElementById("sampleLecture").onclick = () => {
  modeEl.value = "lecture";
  transcriptEl.value = SAMPLES.lecture;
};

document.getElementById("clearBtn").onclick = () => {
  transcriptEl.value = "";
  resultsEl.classList.add("hidden");
  statusEl.textContent = "";
  statusEl.className = "status";
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

analyzeBtn.onclick = async () => {
  const text = transcriptEl.value.trim();
  const mode = modeEl.value;

  if (text.length < 20) {
    statusEl.textContent = "Please paste at least 20 characters or click a sample button.";
    statusEl.className = "status error";
    return;
  }

  analyzeBtn.disabled = true;
  statusEl.textContent = "Analyzing transcript...";
  statusEl.className = "status";
  resultsEl.classList.add("hidden");

  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, mode })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Something went wrong.");

    pointsTitleEl.textContent = mode === "meeting" ? "Key Decisions" : "Key Concepts";

    document.getElementById("summaryList").innerHTML =
      (data.summary || []).map(s => `<li>${escapeHtml(s)}</li>`).join("");

    document.getElementById("pointsList").innerHTML =
      (data.key_points || []).map(p => `<li>${escapeHtml(p)}</li>`).join("");

    lastActions = data.action_items || [];
    const tbody = document.getElementById("actionBody");

    if (lastActions.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="muted-tag">No explicit action items found.</td></tr>`;
    } else {
      tbody.innerHTML = lastActions.map(a => {
        const ownerClass = a.owner === "Unassigned" ? "muted-tag" : "";
        const deadlineClass = a.deadline === "No deadline stated" ? "muted-tag" : "";
        const p = (a.priority || "Medium").toLowerCase();
        const pillClass = p === "high" ? "pill-high" : p === "low" ? "pill-low" : "pill-medium";

        return `
          <tr>
            <td>${escapeHtml(a.task)}</td>
            <td class="${ownerClass}">${escapeHtml(a.owner)}</td>
            <td class="${deadlineClass}">${escapeHtml(a.deadline)}</td>
            <td><span class="pill ${pillClass}">${escapeHtml(a.priority)}</span></td>
          </tr>
        `;
      }).join("");
    }

    statusEl.textContent = "Done!";
    resultsEl.classList.remove("hidden");
  } catch (err) {
    statusEl.textContent = "Error: " + err.message;
    statusEl.className = "status error";
  } finally {
    analyzeBtn.disabled = false;
  }
};

document.getElementById("exportCsv").onclick = () => {
  if (!lastActions.length) return;
  const rows = [["Task", "Owner", "Deadline", "Priority"]];
  lastActions.forEach(a => rows.push([a.task, a.owner, a.deadline, a.priority]));
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  downloadFile("minutesai_action_items.csv", csv, "text/csv");
};

document.getElementById("exportIcs").onclick = () => {
  if (!lastActions.length) return;
  const events = lastActions.map((a, i) => [
    "BEGIN:VEVENT",
    `UID:minutesai-${i}-${Date.now()}@uecbuildfest`,
    `SUMMARY:${a.task} (${a.owner})`,
    `DESCRIPTION:Deadline stated: ${a.deadline} | Priority: ${a.priority}`,
    "END:VEVENT"
  ].join("\n")).join("\n");

  const ics = `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//MinutesAI//EN\n${events}\nEND:VCALENDAR`;
  downloadFile("minutesai_action_items.ics", ics, "text/calendar");
};

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}