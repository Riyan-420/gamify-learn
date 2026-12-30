<div align="center">

# gamify-learn

**Give your AI assistant a lecture. Get back a study guide you can read tonight, or a game that teaches it.**

One HTML file. Works offline, on a phone or a laptop.

[Install](#install) · [Try a demo](#try-a-demo) · [Make one](#make-one) · [The research](skills/gamify-learn/references/evidence.md)

<img src="docs/img/block.webp" alt="A study guide in the Block design: a softmax diagram on the left, the explanation, formula and solved question on the right">

</div>

## Study guides

One scrolling page per lecture. Everything is visible, and only the practice answers are hidden.

- **Two designs from the same content.** *Block* is an open page with the diagram on the left. *Metro* has a line on the left that fills up as you read, and every topic is a station. Both have a light and a dark side.
- **Maths looks like maths.** Fractions, sums, integrals and matrices are typeset, every symbol is explained, and a variable keeps its colour from the formula to the diagram.
- **Diagrams you can touch.** Press a part, move a slider, or open it full screen. You can also hide the diagram to give the text more room.
- **An ending for exams.** Formula sheet, multiple choice with a score, and long questions with hidden solutions.

<img src="docs/img/metro.webp" alt="The same study guide in the Metro design, dark: a metro map of the topics on top and tinted panels below">

## Study games

<img src="docs/img/figure.webp" alt="A lesson on suspension bridges. The whole labelled bridge is on screen beside the lines that explain it.">

Built for people who lose focus on long slides (ADHD-friendly by design), and for everyone who has stared at `P_C = R(P_W − C)` and thought: *but what IS P_C?*

- **One straight line.** Every idea is taught once, when you are ready for it, and never used before that. A checker rejects courses that jump ahead.
- **Every symbol decoded.** What it is in plain words, and what happens to the answer when it changes.
- **Figures that explain.** The complete picture is there from the start. Each sentence lights up the part it talks about.
- **It comes back.** Warm-ups, flashcards after 1, 2, 4, 7 and 14 days, and boss raids that mix everything.
- **You finish by solving.** Worked example, then your turn with hints, then problems that mix it all.
- **One look, Deep Current.** Dark ocean blue glass with light running along the edges.

## Pictures that move

<img src="docs/img/explainers.webp" alt="Two moving explainers: a filter sliding over an image in 3D, and positional encoding drawn as two clock hands with their sine and cosine">

Play them, drag the slider, or go one step at a time. The numbers on them are worked out from the example in the lesson. There are explainers for convolution, pooling, matrix products, softmax, beam search, sorting, scheduling, quantisation, gradient descent and more ([list](skills/gamify-learn/references/schema.md)).

## See it, move it, break it

<img src="docs/img/steps.webp" alt="A graph, a lab with sliders, a worked matrix product and a solution with a planted mistake to find">

Graphs that build up one step at a time, labs with sliders, worked examples with a reason for every line, proofs, and solutions with a planted mistake for you to find.

## On your phone

<img src="docs/img/phones.webp" alt="Four phone screens: the quest map, a figure, a worked example and a quiz">

The figure stays in view while the lines go by. [How to put a game on a phone](docs/PHONE.md).

## Try a demo

Download one, double-click it.

| Demo | What it shows |
|---|---|
| Four Useful Formulas: [Block](skills/gamify-learn/guide/examples/Four%20Useful%20Formulas%20-%20Study%20Guide%20%28Block%29.html), [Metro](skills/gamify-learn/guide/examples/Four%20Useful%20Formulas%20-%20Study%20Guide%20%28Metro%29.html) | a short study guide in both designs |
| [How a Suspension Bridge Works](skills/gamify-learn/examples/suspension-bridge/suspension-bridge.html) | figures with a spotlight, a short two-quest course |
| [Compound Interest](skills/gamify-learn/examples/compound-interest/compound-interest.html) | a complete four-quest game |
| [Maths Showcase](skills/gamify-learn/examples/math-showcase/math-showcase.html) | equations, calculus, matrices, probability, proofs |

## Install

**As a plugin**, in an assistant that has the `/plugin` command:

```
/plugin marketplace add Riyan-420/gamify-learn
/plugin install gamify-learn@gamify-learn
```

**As a skill file:** download `gamify-learn.skill` from the [latest release](https://github.com/Riyan-420/gamify-learn/releases/latest) and upload it where your app accepts skills. It is a zip: rename it if the app wants `.zip`.

**By hand:** copy both folders in `skills/` into your assistant's skills folder.

You get two skills. `gamify-learn` makes the guides and the games. `visual-learn` draws the figures and also works alone: *"draw me a labelled figure of a heat pump, I know nothing about them"*.

## Make one

> Use gamify-learn to turn `Lecture 3.pptx` into a study guide in the Metro design. My exam is on Thursday.


> Use gamify-learn to turn `Lecture 3.pptx` and chapter 2 of the textbook into a study game. I know nothing about this topic and my exam is in two weeks.

Before it builds, the assistant asks up to three questions and skips the ones you have already answered:

1. When is your exam, test or quiz?
2. How do you want to study: Quick Study (the guide), Detailed Game, or both?
3. Which design do you want for Quick Study: Block or Metro?

Then it writes the content, builds it, checks it in a browser and hands you the HTML file.

Without an assistant, for a guide, copy the [example lecture](skills/gamify-learn/guide/examples/numbers.py) ([how it works](skills/gamify-learn/references/guide.md)) and run:

```bash
cd skills/gamify-learn
python guide/guide.py my_lecture.py -o out --design block   # or metro
```

For a game, write a `course.json` ([format](skills/gamify-learn/references/schema.md)) and run:

```bash
cd skills/gamify-learn
python scripts/validate.py course.json --strict
python scripts/build.py course.json
```

## Requirements

No other skills are needed: `visual-learn` is included, and so are the fonts, KaTeX and three.js. Python 3.9+ is enough to build a game. A guide with formulas also needs Node.js. A finished file needs only a browser.

Optional:

- `pip install pypdf python-pptx python-docx` to read PDF, PowerPoint and Word files with the bundled script.
- Chrome or Edge to run the screen tests (for guides also `pip install playwright pillow`).
- Node.js to let the checker try every formula.

## New in 3.0

- **Study guides**, next to the games: one scrolling page per lecture, in the **Block** and **Metro** designs.
- **A figure kit** so diagrams share one style in both designs and both themes, while the subject decides their form.
- **Formulas that keep their shape.** The box follows the page and the formula only changes size.
- **A checker for guides** that opens the page at three sizes, presses every control and reports cut text, weak contrast and overlaps.
- The game engine is unchanged. Old courses still build.

## New in 2.0

- **One new look** in place of the three styles: black page, deep blue, one font. Old courses still build without changes.
- **Moving explainers**, in 3D and 2D, for neural network layers and common algorithms.
- **Network steps.** Give the layers of a network, and the sizes and parameter counts are worked out line by line.
- **Unseen questions**: a familiar method in a new story, so you practise spotting which method fits.
- **Step back one piece at a time**, or jump a whole page.
- **Removed:** the Retro, Minimal and Modern styles and the light screen. [v1.6.0](https://github.com/Riyan-420/gamify-learn/releases/tag/v1.6.0) still has them.

Older changes are in the [releases](https://github.com/Riyan-420/gamify-learn/releases) and the commit history.

## Know the limits

- It is a study aid, not a treatment. Most ADHD studies behind the design are small or with children, and results for gamification are mixed. [Evidence and limits](skills/gamify-learn/references/evidence.md).
- An AI-written course can contain mistakes. Check anything you are graded on against your own notes.
- Use your own course material for your own study. Do not publish games that contain figures or text you have no right to share.
- Scanned PDFs have no text to read. They need OCR first.
- Progress is saved in one browser. Menu > Export moves it.

## Licence

[MIT](LICENSE). Fonts are under the SIL Open Font License, KaTeX and three.js are MIT (in `skills/gamify-learn/assets/` and `guide/fonts/`). The 3D view in `visual-learn` follows ideas from [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT).
