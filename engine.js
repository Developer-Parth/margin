// Margin engine — turns notes into a board-style paper with a marking scheme,
// then marks answers against that scheme. Pure functions, no network, no model.

const STOP = new Set(`a about above after again against all am an and any are as at be because been before being below between both but by can cannot could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves also may many much e.g i.e etc thus hence therefore however whereas within upon among across per via using used use uses called known example examples one two three first second third new like different given following figure table chapter section part parts`.split(/\s+/));

// Words that carry no marks on their own — verbs and filler that survive tokenising.
const GENERIC = new Set(`happen happens happened produce produces produced produce make makes made need needs needed take takes taken give gives given come comes came go goes went show shows shown form forms formed mean means meant say says said tell tells told find finds found keep keeps kept become becomes became start starts started end ends ended move moves moved release releases released contain contains contained include includes included increase increases increased decrease decreases decreased occur occurs occurred affect affects affected depend depends depended require requires required allow allows allowed cause causes caused lead leads led use uses used using work works worked call calls called known refer refers referred consist consists consisted based describe describes described explain explains explained state states stated name names named list lists listed write writes written draw draws drawn compare compares compared define defines defined process processes phase phases step steps stage stages type types kind kinds thing things way ways lot lots`.split(/\s+/));

const TOO_GENERIC_LABEL = new Set([
  "light", "water", "oxygen", "carbon", "dioxide", "carbon dioxide", "plants", "plant",
  "cells", "cell", "energy", "rate", "notes", "chapter", "process", "thing", "things",
  "way", "ways", "lot", "lots", "factors", "factor", "parts", "part", "example", "examples",
  "students", "student", "school", "class",
]);

const SUFFIXES = ["ations", "ation", "ingly", "edly", "ings", "ing", "ies", "ied", "es", "ed", "ly", "s"];

export function stem(word) {
  let w = String(word || "").toLowerCase();
  if (w.length <= 4) return w;
  for (const suf of SUFFIXES) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) {
      w = w.slice(0, w.length - suf.length);
      break;
    }
  }
  if (w.endsWith("e") && w.length > 4) w = w.slice(0, -1);
  return w;
}

const ALIASES = [
  [/\bco2\b/g, "carbon dioxide"],
  [/\bo2\b/g, "oxygen"],
  [/\bh2o\b/g, "water"],
  [/\batp\b/g, "atp"],
];

function normalise(text) {
  let t = String(text || "").toLowerCase();
  for (const [re, rep] of ALIASES) t = t.replace(re, rep);
  return t;
}

function rawWords(text) {
  return normalise(text).replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(Boolean);
}

function contentStems(text) {
  return rawWords(text)
    .filter((w) => w.length > 2 && !STOP.has(w) && !GENERIC.has(w))
    .map(stem);
}

export function tokens(text) {
  return contentStems(text);
}

/** Every stem in a text, keeping generic words — used for matching answers. */
function allStems(text) {
  return rawWords(text).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
}

export function splitSentences(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 24 && /\s/.test(s));
}

function isDistinctive(stemWord, stats) {
  const n = stats.get(stemWord) || 0;
  return n >= 1 && !GENERIC.has(stemWord) && !STOP.has(stemWord) && stemWord.length >= 4;
}

/** Surface form map: stem -> most common original word. */
function surfaceForms(notes) {
  const map = new Map();
  for (const w of String(notes).match(/[A-Za-z][A-Za-z0-9-]{2,}/g) || []) {
    const s = stem(w);
    if (!map.has(s)) map.set(s, new Map());
    const m = map.get(s);
    m.set(w, (m.get(w) || 0) + 1);
  }
  const out = new Map();
  for (const [s, m] of map) {
    const best = [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
    out.set(s, best);
  }
  return out;
}

/** Count stems across the whole text. */
function termStats(notes) {
  const stats = new Map();
  for (const s of contentStems(notes)) stats.set(s, (stats.get(s) || 0) + 1);
  return stats;
}

/** Repeated multi-word terms ("calvin cycle", "light reaction", "kranz anatomy"). */
function phrases(notes) {
  const words = rawWords(notes);
  const counts = new Map();
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i], b = words[i + 1];
    if (STOP.has(a) || STOP.has(b) || GENERIC.has(a) || GENERIC.has(b)) continue;
    if (a.length < 3 || b.length < 3) continue;
    const key = `${a} ${b}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1]);
}

function definitionCue(sentence) {
  return /\b(is|are|means|refers to|defined as|called|known as|consists of|because)\b/i.test(sentence);
}

function keyTermsFor(sentence, stats, forms, exclude, limit = 3) {
  const uniq = [...new Set(contentStems(sentence))].filter((t) => t !== exclude && isDistinctive(t, stats) && forms.has(t));
  uniq.sort((a, b) => (stats.get(b) || 0) - (stats.get(a) || 0));
  return uniq.slice(0, limit);
}

function clausePoint(sentence, max = 80) {
  const s = String(sentence).replace(/\s+/g, " ").trim();
  const first = /[—–]/.test(s) ? s : s.split(/[,;:]\s/)[0];
  const base = first.length >= 24 ? first : s;
  return trimPoint(base.replace(/\.$/, ""), max);
}

function trimPoint(p, max = 110) {
  const s = String(p).replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1).replace(/[,;:\s]+\S*$/, "") + "…" : s;
}

function blankOut(sentence, stemWord, forms) {
  const target = forms.get(stemWord);
  if (!target) return null;
  const re = new RegExp(`\\b${target.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "i");
  if (!re.test(sentence)) return null;
  return sentence.replace(re, "__________");
}

/**
 * Build a paper from notes.
 * options: count, totalMarks, subject
 */
export function buildPaper(notes, { count = 5, totalMarks = 20, subject = "" } = {}) {
  const sentences = splitSentences(notes);
  if (sentences.length < 4) {
    const err = new Error("These notes are too short to build a paper from. Paste at least a few paragraphs.");
    err.code = "NOTES_TOO_SHORT";
    throw err;
  }

  const stats = termStats(notes);
  const forms = surfaceForms(notes);
  const phraseList = phrases(notes);
  const sentenceLower = sentences.map((s) => s.toLowerCase());

  // ---- concepts ----
  const concepts = [];

  for (const [phrase, n] of phraseList.slice(0, 8)) {
    if (TOO_GENERIC_LABEL.has(phrase)) continue;
    const words = phrase.split(" ");
    const supporting = sentences.filter((s) => words.every((w) => s.toLowerCase().includes(w)));
    if (supporting.length >= 2) {
      concepts.push({
        label: phrase.split(" ").map((w, i) => (i === 0 ? w[0].toUpperCase() + w.slice(1) : w)).join(" "),
        key: phrase,
        weight: n * 1.8 + supporting.length,
        supporting,
        isPhrase: true,
      });
    }
  }

  const singles = [...stats.entries()]
    .filter(([t, n]) => n >= 2 && t.length >= 5 && !GENERIC.has(t) && forms.has(t) && !TOO_GENERIC_LABEL.has(t))
    .sort((a, b) => b[1] - a[1]);

  for (const [t] of singles.slice(0, 10)) {
    if (concepts.length >= 12) break;
    const supporting = sentences.filter((s, i) => contentStems(s).includes(t));
    if (supporting.length < 2) continue;
    const capitalised = sentences.some((s) => new RegExp(`\\b${escapeRe(forms.get(t))}\\b`).test(s) && /[A-Z]/.test(forms.get(t)));
    concepts.push({
      label: forms.get(t),
      key: t,
      weight: (stats.get(t) || 0) * (definitionCue(supporting[0]) ? 1.5 : 1) * (capitalised ? 1.2 : 1),
      supporting,
      isPhrase: false,
    });
  }

  concepts.sort((a, b) => b.weight - a.weight);

  // ---- questions ----
  const questions = [];
  const usedSentences = new Set();
  const usedConcepts = new Set();

  const longTarget = Math.max(1, Math.min(count - 2, Math.ceil(count / 2)));

  for (const c of concepts) {
    if (questions.length >= longTarget) break;
    if (usedConcepts.has(c.key)) continue;
    const fresh = c.supporting.filter((s) => !usedSentences.has(s));
    if (fresh.length < 2) continue;

    const marks = fresh.length >= 4 ? 5 : 3;
    const points = fresh.slice(0, marks).map((s) => {
      const kws = keyTermsFor(s, stats, forms, c.isPhrase ? null : c.key, 3);
      return { point: clausePoint(s), keywords: kws.map((k) => forms.get(k) || k) };
    }).filter((p) => p.keywords.length);

    if (points.length < 2) continue;

    questions.push({
      id: "",
      type: "long",
      marks,
      prompt: `${marks === 5 ? "Discuss" : "Explain"} ${c.isPhrase ? "the " : ""}${c.label}.`,
      scheme: points,
    });
    fresh.slice(0, marks).forEach((s) => usedSentences.add(s));
    usedConcepts.add(c.key);
  }

  // Short answers from the rest.
  const ranked = sentences
    .map((s) => {
      const toks = [...new Set(contentStems(s))];
      const density = toks.reduce((sum, t) => sum + (stats.get(t) || 0), 0) / Math.max(6, s.split(/\s+/).length);
      const fit = s.split(/\s+/).length <= 30 ? 1.15 : 0.85;
      return { s, toks, score: density * fit * (definitionCue(s) ? 1.35 : 1) };
    })
    .sort((a, b) => b.score - a.score);

  for (const r of ranked) {
    if (questions.length >= count) break;
    if (usedSentences.has(r.s)) continue;
    const words = r.s.split(/\s+/).length;
    const keys = keyTermsFor(r.s, stats, forms, null, 3);
    if (!keys.length) continue;

    if (words <= 18 && keys.length) {
      const blanked = blankOut(r.s, keys[0], forms);
      if (blanked && blanked !== r.s) {
        questions.push({
          id: "",
          type: "cloze",
          marks: 1,
          prompt: `Fill in the blank: ${blanked}`,
          scheme: [{ point: `Correct term: ${forms.get(keys[0])}`, keywords: [forms.get(keys[0])] }],
        });
        usedSentences.add(r.s);
        continue;
      }
    }

    questions.push({
      id: "",
      type: "short",
      marks: 2,
      prompt: `Answer briefly: ${shortPrompt(r.s, forms, stats)}`,
      scheme: [{ point: clausePoint(r.s), keywords: keys.map((k) => forms.get(k) || k) }],
    });
    usedSentences.add(r.s);
  }

  if (questions.length < 3) {
    const err = new Error("Could not find enough distinct facts in these notes. Add a little more detail and try again.");
    err.code = "NOTES_TOO_THIN";
    throw err;
  }

  const finalQuestions = questions.slice(0, count);
  scaleMarks(finalQuestions, totalMarks);
  // One scheme point should never be worth less than a mark.
  finalQuestions.forEach((q) => {
    if (q.scheme.length > q.marks) q.scheme = q.scheme.slice(0, q.marks);
  });
  finalQuestions.forEach((q, i) => { q.id = `q${i + 1}`; });

  return {
    title: subject ? `${subject} — practice paper` : "Practice paper",
    subject,
    totalMarks: finalQuestions.reduce((s, q) => s + q.marks, 0),
    questions: finalQuestions,
  };
}

function shortPrompt(sentence, forms, stats) {
  const s = sentence.replace(/\.$/, "");
  const m = s.match(/^([A-Z][\w-]*(?:\s+[a-z]+){0,3})\s+(is|are|means|refers to)\s+/);
  if (m) return `What ${m[2] === "are" ? "are" : "is"} ${m[1]}?`;
  const keys = keyTermsFor(s, stats, forms, null, 2).map((k) => forms.get(k)).filter(Boolean);
  if (keys.length >= 1) return `What do your notes say about ${keys[0]}?`;
  return `Explain in one or two lines: ${trimPoint(s, 120)}`;
}

function titleCase(s) {
  return s.split(" ").map((w) => (w.length > 3 ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
}

function escapeRe(s) {
  return String(s).replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
}

const BOARD_MARKS = [1, 2, 3, 5];

function scaleMarks(questions, target) {
  // Start from each question's natural board mark, then nudge towards the target.
  for (const q of questions) {
    if (q.type === "cloze") q.marks = 1;
    else if (q.type === "short") q.marks = 2;
    else q.marks = (q.scheme || []).length >= 4 ? 5 : 3;
  }

  const sum = () => questions.reduce((t, q) => t + q.marks, 0);

  let guard = 0;
  while (sum() < target && guard++ < 40) {
    const up = questions
      .filter((q) => q.marks < 5 && q.type !== "cloze")
      .sort((a, b) => b.marks - a.marks)[0];
    if (!up) break;
    up.marks = up.marks === 1 ? 2 : up.marks === 2 ? 3 : 5;
  }

  guard = 0;
  while (sum() > target && guard++ < 40) {
    const down = questions
      .filter((q) => q.marks > 1)
      .sort((a, b) => b.marks - a.marks)[0];
    if (!down) break;
    down.marks = down.marks === 5 ? 3 : down.marks === 3 ? 2 : 1;
  }
}

/** Mark one answer against one question's scheme. Keywords are alternatives, not a checklist. */
export function gradeAnswer(question, answerText) {
  const answer = String(answerText || "");
  const answerStems = new Set(allStems(answer));
  const scheme = question.scheme || [];
  const hits = [];
  const missed = [];

  for (const point of scheme) {
    const kws = (point.keywords || [])
      .map((k) => rawWords(k).filter((w) => w.length > 1 && !STOP.has(w)).map(stem))
      .filter((parts) => parts.length);
    if (!kws.length) continue;

    const need = kws.length <= 2 ? 1 : 2;
    const matched = kws.filter((parts) => parts.every((p) => answerStems.has(p)));
    if (matched.length >= need) hits.push(point.point);
    else missed.push(point.point);
  }

  const possible = question.marks;
  let awarded = scheme.length ? Math.round((hits.length / scheme.length) * possible) : 0;
  if (answer.trim().split(/\s+/).length < 3) awarded = 0;
  awarded = Math.max(0, Math.min(possible, awarded));

  const note = missed.length
    ? `Marks were waiting on: ${missed.slice(0, 2).map((m) => trimPoint(m, 64)).join("; ")}.`
    : "Every point in the scheme was covered.";

  return {
    id: question.id,
    prompt: question.prompt,
    possible,
    awarded,
    ratio: possible ? awarded / possible : 0,
    hits: hits.map((h) => trimPoint(h, 70)),
    missed: missed.map((m) => trimPoint(m, 70)),
    note,
  };
}

export function markPaper(paper, answers) {
  const results = paper.questions.map((q) => gradeAnswer(q, answers[q.id] || ""));
  const total = results.reduce((s, r) => s + r.awarded, 0);
  const possible = results.reduce((s, r) => s + r.possible, 0);
  const pct = possible ? Math.round((total / possible) * 100) : 0;

  const weakest = results
    .map((r, i) => ({ i, gap: r.possible - r.awarded }))
    .filter((r) => r.gap > 0)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 2)
    .map((r) => `Q${r.i + 1}`);

  const summary = pct >= 80
    ? `${pct}%. Nearly every point in the scheme is covered — what is left is wording, not knowledge.`
    : pct >= 45
      ? `${pct}%. You know the shape of these answers; the missing marks sit in ${weakest.join(" and ") || "the detail"}.`
      : `${pct}%. The answers are thin against the scheme — start with ${weakest.join(" and ") || "the definitions"}.`;

  return { total, possible, summary, results };
}
