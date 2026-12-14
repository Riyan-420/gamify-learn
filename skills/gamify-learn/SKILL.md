---
name: gamify-learn
description: Turn course material (lecture slides, PDFs, notes, textbook chapters, a syllabus, or just a topic) into a study game, one offline HTML file in a style the user picks (retro, minimal or modern, light and dark), that teaches in one straight line from zero to solving problems. Quests unlock in order, every idea is taught once and then relearned, every formula is decoded symbol by symbol, figures and labs show how things work, and the finale is solving. Use when the user wants to learn or revise from material, wants gamified or interactive study material, is preparing for a quiz or exam, says they have ADHD or cannot focus on long slides, or complains that slides show formulas without explaining them.
---

# gamify-learn

You write a `course.json`. The scripts turn it into one HTML file with quests, quizzes, XP, labs and spaced review. No server, no internet.

**The teaching is the point, the game is the wrapper.** Assume the learner has never seen the topic and loses focus easily. They should finish able to *solve* problems.

## The rules

1. **One direction.** Order the concepts by what depends on what. Each is taught once, where the learner is ready for it, and never used before that. `validate.py` rejects forward references.
2. **One story.** Every quest has a `question` it answers, a `previously` and a `next_hook`. Reuse one running example.
3. **Relearn on purpose.** Every concept returns at least 3 times after it is taught, once in a later quest: tag quiz questions and cards with `concepts`, steps with `needs`. The engine adds warm-ups, review days and boss raids from those tags.
4. **Teach, check, apply, solve.** New idea, quick question, worked example, then `solve` with hints, then fewer hints. The last quest is only mixed `solve` steps.
5. **Decode every formula.** Each symbol: name, what it is in plain words, what happens when it grows. No undefined word or abbreviation anywhere.
6. **Show it.** Every idea with a shape, a structure or a flow gets a figure, drawn with the `visual-learn` skill (`../visual-learn/SKILL.md`): complete from the first look, while the lines light up one part after the other. A formula with parameters gets a `lab`.
7. **Keep it moving.** Open each quest with `predict`. At most 3 passive screens in a row. 8 to 14 screens, about 12 minutes.
8. **Do not invent.** Everything comes from the source or from facts you are sure of. Compute every number with Python. If the source is wrong or unclear, tell the user.

## Workflow

1. **Ask the style, every time**, with the picker in `references/themes.md`, unless the user named one in this request. Then at most 3 short questions, skipping what you know: which material and which parts matter; what they already know (default: nothing); exam format and date.
2. **Extract.** `python scripts/extract_text.py <file-or-folder> -o extracted` (pdf, pptx, docx, txt, md, html; `--images` saves pptx pictures). A scanned PDF has no text: say so. Keep the `--- slide N ---` / `--- page N ---` numbers for `source`.
3. **Plan.** List every concept, what it needs, and which quest teaches it (at most about 5 new ones per quest). **Show the quest list and get a yes before writing.**
4. **Write `course.json`.** Read `references/teaching.md` (how to write it) and `references/schema.md` (fields). For maths also read `references/maths.md`. Start from `examples/suspension-bridge/course.json`, a small complete course.
5. **Check and build.**
   ```
   python scripts/validate.py course.json --strict
   python scripts/build.py course.json -o Name.html [--theme retro|minimal|modern]
   python scripts/smoke_test.py Name.html
   python scripts/mobile_test.py Name.html --w 390
   python ../visual-learn/scripts/check.py Name.html
   ```
   Fix every error. Fix a warning or tell the user why it stays.
6. **Look at it.** Open the map, a figure, a decoder, a lab and a solve step, once light and once dark. `?reveal` in the address shows every screen complete. Say what you checked.
7. **Hand over.** The file; how to start (double-click; progress stays in that browser, Menu > Export moves it); the quests as a story; what you left out; what you could not verify. For a phone: `docs/PHONE.md` in the repository.

## Teaching decks

If they want to be taught rather than drilled ("slides that explain", "too many quizzes"), set `"style": "slides"`: longer explanations, 3 to 5 quiz questions and 2 to 4 cards per quest.

## Copyright

Pictures from the source are for the learner's own study, with a `credit`. Never publish a course that contains them.

## More

`references/evidence.md`: the research behind the rules and its limits. Most ADHD studies are small or with children, and results for gamification are mixed: say so when asked, and never call this a treatment. `examples/math-showcase/` uses every maths step type. `scripts/behaviour_test.py` checks touch, resume and the light/dark switch after engine changes.
