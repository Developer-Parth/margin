// Margin — client logic. Everything runs in the browser: no server, no API key, no upload.
import { buildPaper, markPaper } from "./engine.js";

const $ = (sel) => document.querySelector(sel);

const state = { paper: null, answers: {} };

const SAMPLE = `Photosynthesis — Class XI Biology, Chapter 13 (my notes)

Definition: photosynthesis is the process by which green plants trap light energy and convert it into chemical energy in the form of glucose, releasing oxygen. It happens in the chloroplast.

Site: chloroplast. Two parts — the grana (stacks of thylakoids, where the light reactions happen) and the stroma (fluid, where the Calvin cycle happens).

Pigments: chlorophyll a is the primary pigment and sits at the reaction centre. Chlorophyll b and carotenoids are accessory pigments. Chlorophyll absorbs mainly blue and red light and reflects green, which is why leaves look green. The action spectrum follows the absorption spectrum of chlorophyll.

Light reaction: the photochemical phase happens in the thylakoid membranes. Photosystem II absorbs light at P680 and water is split by photolysis, giving electrons, protons and oxygen. Electrons travel down the electron transport chain to photosystem I at P700. ATP is produced by photophosphorylation through chemiosmosis in ATP synthase, and NADPH is produced. This path is called the Z scheme because the electron path looks like a Z. Non-cyclic photophosphorylation uses both photosystems and produces ATP, NADPH and oxygen. Cyclic photophosphorylation uses only photosystem I, produces only ATP, and happens when light beyond 680 nm is available.

Dark reaction: the biosynthetic phase does not need light directly. In the Calvin cycle, RuBP combines with carbon dioxide, catalysed by RuBisCO, giving two molecules of 3-PGA. 3-PGA is reduced using ATP and NADPH to G3P. Of every six turns, five G3P regenerate RuBP and one leaves to make glucose. Making one glucose needs six turns, 18 ATP and 12 NADPH.

C4 pathway: in plants like maize and sugarcane, carbon dioxide is first fixed in mesophyll cells by PEP carboxylase into oxaloacetate, a four-carbon acid. The four-carbon acid moves to bundle sheath cells and releases carbon dioxide for the Calvin cycle. PEP carboxylase has no photorespiration, so C4 plants are more efficient in hot climates. Bundle sheath cells have thick walls and no intercellular spaces, called Kranz anatomy.

Photorespiration: at high oxygen, RuBisCO binds oxygen instead of carbon dioxide and carbon is wasted. This does not happen in C4 plants.

Factors affecting the rate: light intensity, carbon dioxide concentration, temperature and water. Blackman's law of limiting factors says the factor in shortest supply limits the rate.

Chlorophyll structure: a porphyrin ring with a magnesium ion at the centre and a phytol tail.`;

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add("hidden"), 4000);
}

const wordCount = (text) => (String(text).trim().match(/\S+/g) || []).length;

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderPaper(paper) {
  state.paper = paper;
  state.answers = {};
  $("#paperTitle").textContent = paper.title || "Your paper";
  $("#paperMeta").textContent = `${paper.questions.length} questions · ${paper.totalMarks} marks`;
  const wrap = $("#questions");
  wrap.innerHTML = "";
  paper.questions.forEach((q, i) => {
    const el = document.createElement("article");
    el.className = "q";
    const scheme = (q.scheme || [])
      .map((s) => `<li>${escapeHtml(s.point)}</li>`)
      .join("");
    el.innerHTML = `
      <div class="q-head">
        <span class="q-no">Q${i + 1}</span>
        <span class="q-marks">${q.marks} ${q.marks === 1 ? "mark" : "marks"}</span>
      </div>
      <p class="q-prompt">${escapeHtml(q.prompt)}</p>
      ${scheme ? `<p class="r-label">What the examiner looks for</p><ul class="q-scheme">${scheme}</ul>` : ""}
      <textarea class="answer" data-qid="${q.id}" placeholder="Your answer for Q${i + 1}…"></textarea>
    `;
    wrap.appendChild(el);
  });
  $("#paperPanel").classList.remove("hidden");
  $("#resultPanel").classList.add("hidden");
  $("#paperPanel").scrollIntoView({ behavior: "smooth", block: "start" });
  persist();
}

function renderResults(data) {
  $("#scoreValue").textContent = data.total;
  $("#scoreOf").textContent = `/${data.possible}`;
  $("#scoreLine").textContent = data.summary;
  $("#resultMeta").textContent = `${data.results.length} answers marked`;

  const wrap = $("#results");
  wrap.innerHTML = "";
  data.results.forEach((r, i) => {
    const cls = r.ratio >= 0.75 ? "high" : r.ratio >= 0.4 ? "mid" : "low";
    const hits = r.hits.map((h) => `<span class="chip hit">${escapeHtml(h)}</span>`).join("");
    const misses = r.missed.map((m) => `<span class="chip miss">${escapeHtml(m)}</span>`).join("");
    const el = document.createElement("article");
    el.className = "r";
    el.innerHTML = `
      <div class="r-head">
        <span class="q-no">Q${i + 1}</span>
        <span class="r-score ${cls}">${r.awarded} / ${r.possible}</span>
      </div>
      <p class="q-prompt">${escapeHtml(r.prompt)}</p>
      ${hits ? `<p class="r-label">Earned</p><div class="chips">${hits}</div>` : ""}
      ${misses ? `<p class="r-label">Missed — these were worth marks</p><div class="chips">${misses}</div>` : ""}
      <p class="r-note">${escapeHtml(r.note)}</p>
    `;
    wrap.appendChild(el);
  });
  $("#resultPanel").classList.remove("hidden");
  $("#resultPanel").scrollIntoView({ behavior: "smooth", block: "start" });
}

function persist() {
  try {
    localStorage.setItem("margin.state", JSON.stringify({
      paper: state.paper,
      answers: state.answers,
      notes: $("#notes").value,
      subject: $("#subject").value,
    }));
  } catch (_) {}
}

function restore() {
  try {
    const raw = localStorage.getItem("margin.state");
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.notes) $("#notes").value = saved.notes;
    if (saved.subject) $("#subject").value = saved.subject;
    if (saved.paper) {
      renderPaper(saved.paper);
      state.answers = saved.answers || {};
      Object.entries(state.answers).forEach(([qid, val]) => {
        const box = document.querySelector(`textarea[data-qid="${qid}"]`);
        if (box) box.value = val;
      });
    }
  } catch (_) {}
  updateCounts();
}

function updateCounts() {
  const n = wordCount($("#notes").value);
  $("#wordCount").textContent = `${n} ${n === 1 ? "word" : "words"}`;
  $("#statQ").textContent = $("#count").value;
}

$("#notes").addEventListener("input", () => { updateCounts(); persist(); });
$("#count").addEventListener("change", updateCounts);

$("#sampleBtn").addEventListener("click", () => {
  $("#notes").value = SAMPLE;
  if (!$("#subject").value) $("#subject").value = "Biology · Photosynthesis";
  updateCounts();
  $("#paper").scrollIntoView({ behavior: "smooth", block: "start" });
  toast("Sample chapter loaded. Now press “Write my paper”.");
});

$("#buildBtn").addEventListener("click", () => {
  const notes = $("#notes").value.trim();
  if (wordCount(notes) < 60) {
    toast("Paste a bit more — at least a paragraph of notes.");
    return;
  }
  const btn = $("#buildBtn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spin"></span>Writing your paper…`;
  setTimeout(() => {
    try {
      const paper = buildPaper(notes, {
        count: Number($("#count").value),
        totalMarks: Number($("#total").value),
        subject: $("#subject").value.trim(),
      });
      renderPaper(paper);
    } catch (err) {
      toast(err.message || "Could not build a paper from these notes.");
    } finally {
      btn.disabled = false;
      btn.textContent = "Write my paper";
    }
  }, 60);
});

$("#markBtn").addEventListener("click", () => {
  if (!state.paper) return;
  const answers = {};
  document.querySelectorAll("textarea.answer").forEach((b) => { answers[b.dataset.qid] = b.value; });
  state.answers = answers;
  if (!Object.values(answers).some((a) => a && a.trim().length > 2)) {
    toast("Write at least one answer before marking.");
    return;
  }
  renderResults(markPaper(state.paper, answers));
  persist();
});

$("#resetBtn").addEventListener("click", () => {
  state.paper = null;
  state.answers = {};
  localStorage.removeItem("margin.state");
  $("#paperPanel").classList.add("hidden");
  $("#resultPanel").classList.add("hidden");
  $("#paper").scrollIntoView({ behavior: "smooth", block: "start" });
});

$("#againBtn").addEventListener("click", () => {
  $("#paperPanel").scrollIntoView({ behavior: "smooth", block: "start" });
});

updateCounts();
restore();
