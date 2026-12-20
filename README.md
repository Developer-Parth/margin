# Margin

**Paste your notes. Get a board-style practice paper. Get marked against an explicit marking scheme.**

Built for **ForgeHacks December 2026** — AI + Education track.

---

## The problem

In Indian board exams, most marks are not lost because the student did not know the answer. They are lost because the answer did not contain the words and steps the marking scheme was counting. Students practise writing answers, but almost never practise *being marked* — a teacher's red pen is scarce, and a model that says "7/10, good effort" teaches nothing.

Margin turns a student's own notes into a paper **and** the marking scheme behind it, then shows, point by point, which marks were earned and which were left on the table.

## What it does

1. **Notes in.** One chapter pasted as text. Nothing is uploaded — the whole thing runs in the browser.
2. **A paper out.** Questions in board format (1, 2, 3 and 5 markers) written only from facts that are in the notes, each with the points an examiner awards marks for.
3. **Marked.** Every answer is checked against that scheme. You see the marks earned, the points missed, and the exact wording each missing mark was waiting for.

## How the engine works

No API, no key, no account, no model call — `engine.js` is ~350 lines of plain JavaScript:

- **Sentences and terms.** Notes are split into sentences; words are stemmed and filtered against a stoplist and a generic-verb list, so "happens", "produced" and "use" never become concepts.
- **Concepts.** Repeated two-word terms ("Calvin cycle", "light reaction") and repeated technical single words ("chlorophyll", "photophosphorylation") are scored by frequency, definition cues ("is", "means", "refers to") and capitalisation. Ultra-generic labels (light, water, oxygen) are excluded so questions are about things, not about substances.
- **Questions.** A concept with several supporting sentences becomes *Explain X* (3 marks) or *Discuss X* (5). Short factual sentences become *Fill in the blank* (1 mark) or a short-answer question (2 marks). Marks are quantised to board values (1/2/3/5) and nudged towards the student's target total.
- **Marking scheme.** Each question's scheme is one point per mark-worthy idea, taken from the notes themselves, with the distinctive terms of that idea as its keywords.
- **Marking.** A point is earned when the answer contains at least half of that point's keywords (at least one for short points). Chemistry shorthand is normalised (`CO2` → carbon dioxide, `O2` → oxygen). Marks are `points earned / points × question marks`. A near-blank answer earns nothing.
- **Feedback.** The missed points are shown verbatim, so the student sees what to add, not just a number.

## Honest limits

- Marking is **lexical**, not semantic. A correct answer that uses completely different words from the notes can lose a mark. This is deliberate: board marking schemes are keyword- and step-based, and the tool shows its work so the student can see why.
- The paper is generated from the student's notes, so a thin set of notes produces a thin paper. It is a practice tool, not an official paper.
- It needs at least a few paragraphs of notes to work.

## Run it

```bash
git clone https://github.com/Developer-Parth/margin
cd margin
python3 -m http.server 8080
# open http://localhost:8080
```

There is no build step and no dependency. `index.html`, `styles.css`, `app.js`, `engine.js`.

## Tests

```bash
node --test
```

`engine.test.js` covers paper building, mark scaling, cloze generation and the marking rules.

## AI disclosure

Built during ForgeHacks December 2026 with AI coding assistance (the ForgeHacks rules explicitly allow AI coding tools). The product idea, scope and review are the entrant's; the code was written with an AI pair.

## Licence

MIT.
