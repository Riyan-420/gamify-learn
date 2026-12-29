# Writing a study guide

A guide is one scrolling page per lecture. Everything is visible; only the practice answers are hidden. You write two files, content (`name.py`) and figures (`name_fig.js`). The engine in `guide/` builds the page in one of two designs. Ask the reader which one before you build:

- **Block**: open page, diagram on the left, isometric blocks in the header.
- **Metro**: tinted panels, diagram on the right, a metro line on the left edge that fills up as you read.

```
python guide/guide.py name.py -o OUT --design block|metro
python guide/check.py CHECKS OUT/*.html [--only wide,lap,ph]
```

Start by copying `guide/examples/numbers.py` and `numbers_fig.js`. Formulas need Node.js at build time. The checks need playwright, pillow and Chrome.

## The lecture file

| Name | What it is |
|---|---|
| `NAME` | file name of the page |
| `TITLE`, `SUB` | page heading and one line under it |
| `FIGS` | the figure file |
| `T` | list of `topic(i, nav, title, src, fig, rows, cap)`, 3 to 8 topics |
| `SHEET` | formula sheet: one or more `table(...)`; leave it out if there is nothing to list |
| `MCQS`, `LONGQ` | practice |
| `CSS` | optional extra CSS for this lecture's figures |

`nav` is the name in the topic bar (one or two words). `src` says where it comes from, for example `Slides 4 to 9`. `fig` is a key in `FIG`, or `''` for a topic without a figure.

## Rows

A topic is a list of rows. A row reads left to right, then a thin line, then the next row. The order is the order of understanding: idea, formula, solved question, trap.

`row(split, cell, cell)`. The split is the width of the cells out of 12: `'66'`, `'75'`, `'84'`, or `'12'` for one full-width cell. Add ` v` (`'66 v'`) for a thin vertical line between two text cells. Put cells of similar height in one row, so no box is half empty.

| Block | Use |
|---|---|
| `text(head, html)` | plain explanation |
| `mf(what, tex, (sym, meaning), ..., note='')` | formula box; every symbol is explained |
| `msolved(q, [(reason, tex), ...], answer, mgiven((sym, value), ...))` | solved question with typeset working |
| `solved(q, [step, ...], answer, given((name, value), ...))` | solved question whose steps are words |
| `trap(html)` | the mistake people make |
| `note(html)` | something that is not in the source; keep it rare |
| `box(head, small, html)` | any other box, for example code |
| `func(name, small, signature, (arg, meaning), ...)` | an API call |
| `code(text)` | code: `~text~` highlights, `// line` is a comment line, a line starting `@2` begins a group for step 2 and `@` ends it |
| `table(head, columns, rows)` | full-width table; it is already a row. Add `'ms'` as a last argument when cells hold display formulas |

`msolved`, `solved` and `table` are complete rows. Do not wrap them in `row`.

## Maths

- Write every formula, calculation and number step in TeX: `$inline$` or `$$display$$`. Never `a * b / c` in prose. Real code stays code.
- Use raw strings (`r'...'`) for TeX.
- Colour a variable with `\ka{}` gold, `\kb{}` teal, `\kc{}` orange, `\kd{}` blue. The same variable keeps its colour in the formula, the steps and the figure. In HTML use `<b class="ka">`.
- A literal dollar sign in text is `&#36;`. `code()` does this by itself.
- Formulas change size evenly to fit their box. They are never stretched.

## Figures

`FIG` maps a key to a function that returns the first picture. `figInit()` connects the controls. The subject decides the form: a tree is a tree, a timeline is a timeline, a circuit is a circuit. Blocks are only for things that are blocks.

- `FK.svg(w, h, inner, label)`: use a width of 540 and a height of 300 to 460. Text is 20 px in these units, so keep labels short.
- Shapes: `FK.box`, `FK.circle`, `FK.cells`, `FK.line`, `FK.arrow`, `FK.path`, `FK.text`, `FK.thread`, `FK.axes`, `FK.curve`. Read the comments in `guide/figkit.js`.
- Colours are classes: `on` topic colour, `ga te or bl`, `dim`, `dash`. Never write a colour value: both designs and both themes have to work.
- Captions in the lecture file: `slider(id, label, lo, hi, start, step)`, `buttons(id, label, ...)`, `says(id)`. Join them with `+`.
- Connect them: `FK.slider(id, fn)`, `FK.buttons(id, fn, first)`, `FK.press(fig, fn)`, then `FK.draw(fig, inner)` and `FK.say(id, html)`.
- `HERO` (optional): `() => FK.skyline([[2,1,3],[1,-4,2]])`, rows of heights for the header of Block.
- The figure must say something before anyone touches it. A control shows how a number changes the picture.

## Practice

`mcq(question, index_of_right_option, [4 options], why, pre='code')`: wrong options are mistakes people really make, options have similar length, and the explanation says why the tempting one is wrong. `longq(head, question, solution)`.

## Before you hand it over

1. Every number is computed with Python, and code that can run has been run.
2. Everything comes from the source. Anything else sits in a `note`.
3. `check.py` prints `PASS`. Look at the contact sheets and the full-screen figures yourself: text on text, a figure that is tiny, boxes that are half empty.
