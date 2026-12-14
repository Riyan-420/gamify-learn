# course.json

Text fields accept `**key term**`, `` `code` ``, `==highlight==`, `[[0|x]]` to `[[5|x]]` (colour of symbol 0 to 5), `$maths$` and raw HTML. Image paths are relative to the course file and are embedded; keep each under about 1 MB.

## Top level

```json
{"title": "...", "slug": "compound-interest", "subtitle": "...", "about": "note for How it works", "lang": "en",
 "theme": "retro", "style": "slides", "focus_minutes": 15, "linear": true,
 "concepts": [{"id": "principal", "name": "Principal (P)"}],
 "glossary": [{"term": "Principal (P)", "meaning": "...", "where": "Quest 1"}],
 "sources": [{"id": "L6", "label": "Lecture 6", "title": "Attention", "unit": "slide"}],
 "quests": []}
```

- `slug` names the saved progress in the browser: give every course its own. `theme`: `retro`, `minimal`, `modern`.
- `style: "slides"`: a teaching deck (7 passive screens in a row allowed, fewer quizzes and cards). `max_passive` overrides the limit. Leave `style` out for a normal game.
- `linear: false` unlocks all quests. `math: false`: simple sums are plain text on purpose.
- `solve_rating: "guide"`: the rating after a `solve` reads "on my own / with the answer guide / not yet" and the map counts ON MY OWN. For practice decks.
- `sources`: `unit` is `slide`, `page`, `ch`, `section`, `part` or `min`. Then `"source": "L6:28-31"` (or a list) on a quest, a step or a question shows the learner where it comes from. Only real numbers from the material; no numbers, no `source`.

## Quest

```json
{"id": "q1", "title": "...", "minutes": 12, "world": "1-1", "source": "L6:3-31",
 "outcomes": ["Can do X"], "question": "...", "previously": "...", "next_hook": "...",
 "needs": ["concept_id"], "warmup": true,
 "steps": [], "quiz": [], "cards": [],
 "recap": {"lines": ["..."], "teach": "30-second teach-back prompt"}}
```

`id`: letters, digits, `_`. The engine adds a mission screen, a warm-up (quests 2+) and the recap. `{"type":"quiz","ids":["a"]}` and `{"type":"cards"}` place questions and cards between steps; the rest follow at the end.

Quiz: `{"id":"a","q":"...","answer":"...","wrong":["..","..",".."],"why":"...","tag":"DECODER","concepts":["rate"]}`. Options are shuffled.
Card: `{"front":"...","back":"...","concepts":["rate"]}`.

## Steps

Any step takes `title`, `teaches`, `needs`, `source`. Most take the callouts `analogy`, `example`, `keep`, `trap`, `intuition`, `shortcut`, `check`. Lines, rows and callouts appear one per press.

| type | fields |
|---|---|
| `predict` | `prompt`, `answer` |
| `idea` | `lines` (about 5 at most) and a figure (below) or `code` |
| `figure` | a figure (below), `lines`, `caption` |
| `decode` | `formula` with `[[0\|x]]` or `tex` with `\cA{}`..`\cF{}`, `read` (aloud), `parts`: `[{"sym":"[[0\|A]]","name":"AMOUNT","plain":"...","effect":"..."}]`, `note` |
| `worked` | `problem`, `steps`: `[{"label":"...","work":"...","why":"..."}]`, `answer` |
| `solve` | `problem`, `hints` (3), `steps` as in `worked`, `answer` |
| `flow` | `nodes`: `[{"label":"START","sub":"B = $1,000"}]` |
| `compare` | `headers`: `["Simple","Compound"]`, `rows`: `[["Paid on","deposit","deposit + interest"]]` |
| `code` | `code`, `lines` |
| `dump` | `points`: what they should have remembered |
| `html` | `html` |
| `lab` | below |
| `proof`, `graph`, `spot` | `maths.md` |

### Figures (on `figure`, `idea`, `code`)

- `"fig": "bridge.json"` (or the spec itself) with `"focus": ["deck", "hanger cable", ""]`, one entry per line: the parts that line lights up. Made with the `visual-learn` skill. Use this first.
- `src` + `caption` + `credit`, or `images: [{"src","caption","credit"}]`: pictures; tap to enlarge.
- `svg` / `viz`: your own SVG. Colours are adapted to the theme and to dark mode. Give every shape a `fill` or `stroke`.

**Staged drawings:** in your own SVG, elements with `data-s="1"`, `"2"` ... appear one press at a time. `svgkit.py` (in `visual-learn/scripts`) writes them with numbered captions. Only for things that really happen one after another.

### lab

```json
{"type": "lab", "title": "...", "intro": "...",
 "controls": [{"id": "r", "label": "r: rate", "min": 0.01, "max": 0.15, "step": 0.005, "value": 0.1, "fmt": "%", "unit": ""}],
 "outputs": [{"label": "Final amount", "expr": "P*pow(1+r,t)", "fmt": "$0"}],
 "plot": {"x": [0, 40], "at": "t", "xlabel": "years", "ylabel": "balance", "series": [{"expr": "P*pow(1+r,x)", "label": "compound"}]},
 "svg": "<svg viewBox='0 0 400 200'><circle cx='{{100+t*4}}' cy='100' r='{{r*100}}' fill='#1f7fd1'/></svg>",
 "tries": ["Do X and notice Y"]}
```

Expressions are JavaScript over the control ids; `pow`, `sqrt`, `sin`, `PI` work bare; `x` is the plot variable; `^` is not a power. At least one of `outputs`, `plot`, `svg`. `fmt`: `0` to `3` decimals, `$`, `$0`, `%`, `%0`, `sci`. `at`: the control marked on the curve. `plot` also takes `ymin`, `ymax`.

## The built page

`#q2/5` opens quest 2, screen 5; `#map`, `#title`. `?reveal` shows everything (screenshots, print), `?selftest` writes a report. Keys: SPACE or right = next, left = back, A to D = answer, H map, R review, G glossary, T timer, M sound. Light or dark: the button in the bar, or Menu > Look (follows the system until changed). Progress and place are saved in the browser.
