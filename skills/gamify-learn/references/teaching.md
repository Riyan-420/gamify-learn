# How to write a course that teaches

**The test.** Read your quest one screen at a time as someone who has never seen the topic. At every word, symbol and abbreviation ask: was this explained before this point? If not, fix it.

## Plan the line

Make a table before any JSON: concept id, name, what it needs, which quest teaches it.

- A concept is something the learner must *use*: a term, symbol, rule, procedure or unit. If an exam question could depend on it, it is one.
- Two ideas that need each other: teach a simple version of one first, the full version later.
- Reorder the source when it uses a thing before explaining it, and tell the user you did.
- The last quest teaches nothing new. It mixes everything in `solve` steps.

Tag it in the JSON: `teaches` on the step that introduces the concept (once in the whole course), `needs` on steps that use it, `concepts` on quiz questions and cards. The most valuable question in quest 3 is one that tests a concept from quest 1.

## A quest

`predict` (a surprising, concrete question), 1 to 3 x `idea` or `figure` (picture first, tiny example, then the rule), a quiz question, `decode`, `worked`, `lab`, the trap, `dump`, the rest of the quiz, cards. Alternate learn and do. More than 14 screens: split it.

- `question`: the gap this quest closes. "How can $1,000 at 10% become $17,400 when straight-line maths says $4,000?"
- `previously`: what the last quest gave and why this is next. `next_hook`: "You can compute a balance. But how long until it doubles?"

## Figures

Ask what the learner must *see*, then use the `visual-learn` skill. The whole thing is on screen from the start; `focus` lights the part each line talks about, in the order that builds understanding. Show the mechanism with real names and real numbers, not a logo. Put the figure on the same screen as the words that explain it. A process where things truly appear one after another (a message being sent) may build in stages: see *Staged drawings* in `schema.md`.

## Decoder cards

- **name**: the full name. **plain**: what it is, concretely. Not "the rotation" but "a 3x3 table of numbers that turns a direction around the origin". **effect**: what changes when it goes up, down or flips sign. Slides skip this part and exams ask it.
- Say how the formula is read aloud. Explain every subscript. State units, ranges, and sign or order conventions.

## Labs

One slider per symbol that matters, two or three outputs, and a `plot` or an `svg` that moves. `tries` are instructions: "Set t to 5, then 40. Where does the curve pull away?"

## Worked examples and solving

Clean but not trivial numbers, computed with Python. Each step: a label that names the move, the working, and why. End with units and a sanity check. Then `solve` with three hints: a question, the method, the next calculation. Later solves get fewer.

## Quiz and cards

- Ask what happens, what is wrong, what would change. Not definitions.
- Wrong options are the mistakes people make: flipped sign, the neighbouring formula, the unit slip. Similar length to the right one.
- `why` explains the right answer and names the mistake in the best wrong one.
- Cards: one fact each, a question you can answer aloud, a short answer.

## Writing

One idea per screen, one thought per line. Short sentences, concrete nouns, no filler. Easy win first. No decoration that carries no information. Nothing essential may depend on animation, sound or colour alone.

## Before you hand over

- Tick the source's table of contents against quests, glossary and cards. List what you left out.
- Lecture and book disagree: say so on the screen ("The lecture draws y up, the book down. Here we follow the book").
- Explain in your own words. Do not paste long passages.
- Use the page numbers of the file the learner opens. A hidden slide in a .pptx shifts every number after it (python-pptx: `slide.element.get('show') == '0'`).
