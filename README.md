<div align="center">

# gamify-learn

**Give your AI assistant a lecture. Get back a game that teaches it.**

One HTML file. Works offline, on a phone or a laptop, light or dark.

[Install](#install) · [Try a demo](#try-a-demo) · [Make a game](#make-a-game) · [The research](skills/gamify-learn/references/evidence.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/figure-dark.webp">
  <img src="docs/img/figure-light.webp" alt="A lesson on suspension bridges. The whole labelled bridge is on screen and the hangers are lit up, because the line being read is about hangers.">
</picture>

</div>

Built for people who lose focus on long slides (ADHD-friendly by design), and for everyone who has stared at `P_C = R(P_W − C)` and thought: *but what IS P_C?*

- **One straight line.** Every idea is taught once, when you are ready for it, and never used before that. A checker rejects courses that jump ahead.
- **Every symbol decoded.** What it is in plain words, and what happens to the answer when it changes.
- **Figures that explain.** The complete picture is there from the start. Each sentence lights up the part it talks about.
- **It comes back.** Warm-ups, flashcards after 1, 2, 4, 7 and 14 days, and boss raids that mix everything.
- **You finish by solving.** Worked example, then your turn with hints, then problems that mix it all.

## Three styles, light and dark

Same course, three looks. The assistant asks which one you want. Light or dark follows your device, or the sun and moon button.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/styles-dark.webp">
  <img src="docs/img/styles-light.webp" alt="The same formula screen in the Retro, Minimal and Modern styles">
</picture>

| Retro | Minimal | Modern |
|---|---|---|
| 8-bit arcade: pixel fonts, sky and bricks, stars at night | A quiet study sheet: paper, ink, one blue, a highlighter | A bold sticker sheet: ink outlines, hard shadows, yellow and blue |

## See it, move it, break it

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/steps-dark.webp">
  <img src="docs/img/steps-light.webp" alt="A graph built step by step, a lab with sliders, a worked matrix product with a reason for every line, and a solution with a planted mistake to find">
</picture>

Graphs that build up one step at a time, labs with sliders, worked examples with a reason for every line, proofs, and solutions with a planted mistake for you to find.

## On your phone

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/phones-dark.webp">
  <img src="docs/img/phones-light.webp" alt="Five phone screens: a figure, the quest map, a worked example, a quiz and a flow chart">
</picture>

The figure stays in view while the lines go by. [How to put a game on a phone](docs/PHONE.md).

## Try a demo

Download one, double-click it.

| Demo | What it shows |
|---|---|
| [How a Suspension Bridge Works](skills/gamify-learn/examples/suspension-bridge/suspension-bridge.html) | figures with a spotlight, a short two-quest course |
| [Compound Interest](skills/gamify-learn/examples/compound-interest/compound-interest.html) | a complete four-quest game |
| [Maths Showcase](skills/gamify-learn/examples/math-showcase/math-showcase.html) | equations, calculus, matrices, probability, proofs |

## Install

**Claude Code**

```
/plugin marketplace add Riyan-420/gamify-learn
/plugin install gamify-learn@gamify-learn
```

**Claude.ai, or any app that takes a skill file:** download `gamify-learn.skill` from the [latest release](https://github.com/Riyan-420/gamify-learn/releases/latest) and upload it where your app accepts skills. It is a zip: rename it if the app wants `.zip`.

**By hand:** copy both folders in `skills/` into `~/.claude/skills/`.

You get two skills. `gamify-learn` makes the games. `visual-learn` draws the figures and also works alone: *"draw me a labelled figure of a heat pump, I know nothing about them"*.

## Make a game

> Use gamify-learn to turn `Lecture 3.pptx` and chapter 2 of the textbook into a study game. I know nothing about this topic and my exam is in two weeks.

The assistant asks for a style, shows you the list of quests, writes the course, checks it and hands you one HTML file.

Without an assistant, write a `course.json` ([format](skills/gamify-learn/references/schema.md)) and run:

```bash
cd skills/gamify-learn
python scripts/validate.py course.json --strict
python scripts/build.py course.json --theme modern
```

Python 3.9+ is enough to build. The tests drive Chrome or Edge, and Node.js lets the checker try every formula.

## New in 1.6

- **Dark mode** in all three styles, figures and graphs included. Printing always uses the light look.
- **visual-learn**, a new skill: give it the parts and the facts, and it places the labels and arrows, then measures the result in a real browser (overlaps, tiny text, weak contrast, parts that should touch but do not).
- **Laptop screens are used.** Text and figure sit side by side instead of one narrow column.
- **Cheaper to run.** The instructions an assistant reads before writing a course are less than half as long.
- Fixed: formulas wider than a phone, clipped axis names, labels on top of lines, a Menu button pushed off small screens.

Older changes are in the [releases](https://github.com/Riyan-420/gamify-learn/releases) and the commit history.

## Know the limits

- It is a study aid, not a treatment. Most ADHD studies behind the design are small or with children, and results for gamification are mixed. [Evidence and limits](skills/gamify-learn/references/evidence.md).
- An AI-written course can contain mistakes. Check anything you are graded on against your own notes.
- Use your own course material for your own study. Do not publish games that contain figures or text you have no right to share.
- Scanned PDFs have no text to read. They need OCR first.
- Progress is saved in one browser. Menu > Export moves it.

## Licence

[MIT](LICENSE). Fonts are under the SIL Open Font License, KaTeX is MIT (both in `skills/gamify-learn/assets/`). The 3D view in `visual-learn` follows ideas from [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT).
