import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPaper, markPaper, gradeAnswer, stem, splitSentences } from "./engine.js";

const NOTES = `Photosynthesis is the process by which green plants trap light energy and convert it into chemical energy in the form of glucose, releasing oxygen. It happens in the chloroplast.
The chloroplast has two parts: the grana, stacks of thylakoids where the light reactions happen, and the stroma, where the Calvin cycle happens.
Chlorophyll a is the primary pigment and sits at the reaction centre. Chlorophyll b and carotenoids are accessory pigments.
The light reaction happens in the thylakoid membranes. Photosystem II absorbs light at P680 and water is split by photolysis, giving electrons, protons and oxygen.
Electrons travel down the electron transport chain to photosystem I at P700, and ATP is produced by photophosphorylation.
In the Calvin cycle, RuBP combines with carbon dioxide, catalysed by RuBisCO, giving two molecules of 3-PGA.
3-PGA is reduced using ATP and NADPH to G3P.
Of every six turns, five G3P regenerate RuBP and one leaves to make glucose.
The C4 pathway fixes carbon dioxide in mesophyll cells using PEP carboxylase.
Photorespiration happens at high oxygen, when RuBisCO binds oxygen instead of carbon dioxide.`;

test("stemmer matches inflections", () => {
  assert.equal(stem("released"), stem("release"));
  assert.equal(stem("pigments"), stem("pigment"));
});

test("splits notes into sentences", () => {
  const s = splitSentences(NOTES);
  assert.ok(s.length >= 8, `expected several sentences, got ${s.length}`);
});

test("builds a paper with board mark values", () => {
  const paper = buildPaper(NOTES, { count: 5, totalMarks: 20 });
  assert.ok(paper.questions.length >= 3);
  for (const q of paper.questions) {
    assert.ok([1, 2, 3, 5].includes(q.marks), `bad mark value ${q.marks}`);
    assert.ok(q.scheme.length > 0);
    assert.ok(q.prompt.length > 10);
  }
  const sum = paper.questions.reduce((s, q) => s + q.marks, 0);
  assert.equal(paper.totalMarks, sum);
});

test("scheme points never outnumber marks", () => {
  const paper = buildPaper(NOTES, { count: 6, totalMarks: 15 });
  for (const q of paper.questions) assert.ok(q.scheme.length <= q.marks, `${q.scheme.length} points for ${q.marks} marks`);
});

test("a correct answer earns full marks", () => {
  const q = {
    id: "q1",
    marks: 2,
    prompt: "What is photosynthesis?",
    scheme: [{ point: "Definition", keywords: ["process", "light energy", "chemical energy"] }],
  };
  const r = gradeAnswer(q, "Photosynthesis is the process by which plants convert light energy into chemical energy.");
  assert.equal(r.awarded, 2);
  assert.equal(r.missed.length, 0);
});

test("a blank answer earns nothing", () => {
  const q = { id: "q1", marks: 3, prompt: "x", scheme: [{ point: "p", keywords: ["light", "oxygen"] }] };
  assert.equal(gradeAnswer(q, "").awarded, 0);
  assert.equal(gradeAnswer(q, "   ").awarded, 0);
});

test("chemistry shorthand is normalised", () => {
  const q = { id: "q1", marks: 1, prompt: "x", scheme: [{ point: "p", keywords: ["carbon dioxide"] }] };
  assert.equal(gradeAnswer(q, "CO2 is fixed in the stroma").awarded, 1);
});

test("marking adds up and reports missed points", () => {
  const paper = buildPaper(NOTES, { count: 5, totalMarks: 20 });
  const answers = {};
  answers[paper.questions[0].id] = "Chlorophyll is the primary pigment at the reaction centre and absorbs blue and red light.";
  const out = markPaper(paper, answers);
  assert.ok(out.total >= 0 && out.total <= out.possible);
  assert.equal(out.results.length, paper.questions.length);
  assert.ok(typeof out.summary === "string" && out.summary.length > 5);
});

test("short notes are refused with a clear error", () => {
  assert.throws(() => buildPaper("Too short.", { count: 5, totalMarks: 20 }), /too short|not enough/i);
});
