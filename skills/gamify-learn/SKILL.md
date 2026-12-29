---
name: gamify-learn
description: Turn course material (lecture slides, PDFs, notes, textbook chapters, a syllabus, or just a topic) into one offline HTML file, either a study guide or a study game. The guide is one scrolling page per lecture in two designs, Block and Metro, light and dark, with typeset maths, solved questions, diagrams you can touch, a formula sheet and practice with hidden answers. The game teaches from zero in quests that unlock in order, with quizzes, labs and spaced review. Use when the user wants to learn or revise from material, wants a study guide, exam notes, a formula sheet or gamified and interactive study material, is preparing for a quiz or exam, says they have ADHD or cannot focus on long slides, or complains that slides show formulas without explaining them.
---

# gamify-learn

Two kinds of output, both one HTML file that works offline:

| | Study guide (default) | Study game |
|---|---|---|
| For | an exam that is close, revision, skimming | learning over days or weeks, trouble focusing |
| Form | one scrolling page per lecture, everything visible | quests that unlock, one step at a time |
| You write | `lecture.py` and `lecture_fig.js` | `course.json` |
| Design | **Block** or **Metro**, light and dark | metal |

If the user does not say which one they want, make the guide. **Before you build a guide, ask one question: Block or Metro?** Say in a line how they differ (Block: open page, diagram on the left. Metro: tinted panels, a metro line that fills up as you read). Skip the question if they already named one, and keep their choice for the rest of the course. Build and check only that design. Use `--design both` only when they ask to see both.

## Study guide

1. **Extract** the source: `python scripts/extract_text.py <file-or-folder> -o extracted`. Look at the slide pictures too, because diagrams carry content that the text misses.
2. **Plan** 3 to 8 topics per lecture, in the order they depend on each other. Every slide belongs to a topic, or is left out on purpose and you say so.
3. **Write** the two files. Read `references/guide.md` first and copy `guide/examples/numbers.py`. Taught but tight: assume they missed the class, then keep only what helps them understand or solve.
4. **Build:** `python guide/guide.py lecture.py -o OUT --design block` (or `metro`, the one they chose)
5. **Check:** `python guide/check.py CHECKS OUT/*.html`, then look at the contact sheets. Compute every number with Python and run any code that can run.
6. **Hand over** the file, what you left out, and what you could not verify.

What matters most: read in one line from top to bottom; formulas written as in a paper; every solved question states its question; a figure takes the form of its subject; nothing outside the source except in a marked box.

## Study game

You write a `course.json`. The scripts turn it into one HTML file with quests, quizzes, XP, labs and spaced review.

**The teaching is the point, the game is the wrapper.** Assume the learner has never seen the topic and loses focus easily. They should finish able to *solve* problems.

### The rules

1. **One direction.** Order the concepts by what depends on what. Each is taught once, where the learner is ready for it, and never used before that. `validate.py` rejects forward references.
2. **One story.** Every quest has a `question` it answers, a `previously` and a `next_hook`. Reuse one running example.
3. **Relearn on purpose.** Every concept returns at least 3 times after it is taught, once in a later quest: tag quiz questions and cards with `concepts`, steps with `needs`. The engine adds warm-ups, review days and boss raids from those tags.
4. **Teach, check, apply, solve.** New idea, quick question, worked example, then `solve` with hints, then fewer hints. The last quest is only mixed `solve` steps.
5. **Decode every formula.** Each symbol: name, what it is in plain words, what happens when it grows. No undefined word or abbreviation anywhere.
6. **Show it.** Every idea with a shape, a structure or a flow gets a figure, drawn with the `visual-learn` skill (`../visual-learn/SKILL.md`): complete from the first look, while the lines light up one part after the other. A formula with parameters gets a `lab`.
7. **Keep it moving.** Open each quest with `predict`. At most 3 passive screens in a row. 8 to 14 screens, about 12 minutes.
8. **Do not invent.** Everything comes from the source or from facts you are sure of. Compute every number with Python. If the source is wrong or unclear, tell the user.

### Workflow

1. The game has one look, so do not ask about style. Ask at most 3 short questions, skipping what you know: which material and which parts matter; what they already know (default: nothing); exam format and date.
2. **Extract.** `python scripts/extract_text.py <file-or-folder> -o extracted` (pdf, pptx, docx, txt, md, html; `--images` saves pptx pictures). A scanned PDF has no text: say so. Keep the `--- slide N ---` / `--- page N ---` numbers for `source`.
3. **Plan.** List every concept, what it needs, and which quest teaches it (at most about 5 new ones per quest). **Show the quest list and get a yes before writing.**
4. **Write `course.json`.** Read `references/teaching.md` (how to write it) and `references/schema.md` (fields). For maths also read `references/maths.md`. Start from `examples/suspension-bridge/course.json`, a small complete course.
5. **Check and build.**
   ```
   python scripts/validate.py course.json --strict
   python scripts/build.py course.json -o Name.html [--tint violet|ocean]
   python scripts/smoke_test.py Name.html
   python scripts/mobile_test.py Name.html --w 390
   python ../visual-learn/scripts/check.py Name.html
   ```
   Fix every error. Fix a warning or tell the user why it stays.
6. **Look at it.** Open the map, a figure, a decoder, a lab and a solve step, once on a laptop and once at phone width. `?reveal` in the address shows every screen complete. Say what you checked.
7. **Hand over.** The file; how to start (double-click; progress stays in that browser, Menu > Export moves it); the quests as a story; what you left out; what you could not verify. For a phone: `docs/PHONE.md` in the repository.

### Teaching decks

If they want to be taught rather than drilled ("slides that explain", "too many quizzes"), set `"style": "slides"`: longer explanations, 3 to 5 quiz questions and 2 to 4 cards per quest.

## Copyright

Pictures from the source are for the learner's own study, with a `credit`. Never publish a course that contains them.

## More

`references/evidence.md`: the research behind the rules and its limits. Most ADHD studies are small or with children, and results for gamification are mixed: say so when asked, and never call this a treatment. `examples/math-showcase/` uses every maths step type. `scripts/behaviour_test.py` checks touch, resume and the light/dark switch after engine changes.
