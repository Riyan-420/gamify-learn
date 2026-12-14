---
name: visual-learn
description: Draw a figure that teaches - a complete labelled drawing of a thing and its parts (bridge, cell, engine, chip), or a flow, cycle or cause-and-effect chart - fitted to what the learner already knows. Labels never overlap, every size works from phone to laptop, light and dark. Use when the user wants a diagram, labelled figure, illustration or visual explanation of how something works, when a study game (gamify-learn) or a page needs a figure, or when they say they learn visually.
---

# visual-learn

You supply the facts and the shapes as a small JSON spec. `figure.py` places labels, leaders and arrows, and `check.py` measures the result in a real browser.

## Rules

1. **Complete from the first look.** Never show half a bridge. Teach step by step by *pointing* at parts in order (`focus` in a game, numbers on the figure), not by hiding the rest.
2. **Order = what must be understood first.** Deck, then hangers (they hold the deck), then cable (it holds the hangers). `parts` are listed in that order and numbered by it.
3. **Every mark means something.** Colour carries one fact (blue = pulled, orange = pushed) and `key` says which. No decoration.
4. **True.** Take the facts from the user's material or a page you opened, put it in `source`, and get proportions and connections right. Not sure of a fact: look it up or leave it out, and say so.
5. **For this person.** Before drawing, know: what must they be able to *do* with it, and what do they know already? Then pick
   - `level`: `new` (name + what it does), `some` (names only), `recall` (numbers only; they tap to check themselves),
   - words they already use, an example from their own field, at most 7 parts (more: split into two figures).

## Which kind

| The learner must see | Use |
|---|---|
| what a thing is made of, where each part sits | `parts`, front view with `draw` |
| layers or depth a flat view hides | `parts` with `blocks` (3D) |
| what happens next, what causes what, a loop | `flow` |
| numbers, a curve, two options side by side | a chart: in gamify-learn use `graph`, `lab`, `compare` |

## Spec

```json
{"kind": "parts", "size": [300, 120],
 "alt": "One sentence for someone who cannot see it", "source": "Book, page 41",
 "key": {"b": "pulled", "a": "pushed"}, "level": "new", "back": "<path class='f-s' d='...'/>",
 "parts": [{"id": "deck", "name": "Deck", "does": "Carries the traffic", "at": [150, 80],
            "draw": "<rect x='0' y='76' width='300' height='8' class='f-n'/>"}],
 "joins": [["deck", "hanger"]]}
```

- `at`: the point the label touches. `side`: `top`/`bottom` (wide drawings) or `left`/`right`, only if the automatic side looks wrong. `z`: drawing order when parts overlap.
- `draw`: SVG in the units of `size`. Colour only with classes, so dark mode works: fill `f-a f-b` (the two meaning colours), `f-n` ink, `f-m` grey, `f-s` ground, `f-0` paper; lines `l-a l-b l-n l-m l-s l-0` plus `stroke-width`. Compute curves and repeated shapes with Python, never by eye.
- `blocks` instead of `draw`: `[x, y, z, width, depth, height]` boxes, and `tone` (`a b n m`).
- `joins`: parts that touch in reality. The check fails if they do not touch in the drawing.
- `flow`: no shapes. `parts` are boxes (`name`, `does`, `tone`), `joins` are arrows `[from, to, "label"]`. An arrow may go back.

Working examples: `examples/chip.json` (3D), `examples/cycle.json` (flow), and in gamify-learn `examples/suspension-bridge/bridge.json` (front view).

## Steps

1. `python scripts/figure.py spec.json` draws `spec.html` and checks it at laptop and phone width, light and dark: text overlap, text too small, low contrast, anything outside the frame, joins that do not touch. Fix until it says OK.
2. **Open it and look.** The check cannot tell whether it is true or clear. Ask: can I answer the learner's question from this picture alone?
3. In a study game, give a `figure`, `idea` or `code` step `"fig": "spec.json"` and, beside `lines`, `"focus": ["deck", "hanger cable", ""]` (part ids per line; `""` lights everything).

A drawing the two kinds cannot express: `scripts/svgkit.py` (boxes, arrows, axes, staged notes), then `python scripts/check.py drawing.svg`.
Needs Python 3.9+ and Chrome or Edge for the check. The 3D view and round-cornered connectors follow ideas from [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT).
