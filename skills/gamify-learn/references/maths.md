# Teaching maths to a beginner

Read this when the material has a formula, matrix, derivation or calculation. The research behind it is in `evidence.md`.

## Any formula, in this order

1. **Problem**, with a real number or a picture (`predict`).
2. **Small case by hand**, before any letters.
3. **The formula**, typeset, each symbol in its own colour (`\cA{}` to `\cF{}`).
4. **Decode** every symbol, constants too: meaning, unit, range, effect. Say "this letter is the 64 from before".
5. **Worked example**, no skipped line: label, working, why. Put the numbers in the same shape as the formula, then evaluate piece by piece: the division, then the power, then the product.
6. **A second, harder example.**
7. **`check`** (is the answer in range, does a special case work) and **`shortcut`** if one exists.
8. **`trap`**: the common wrong move and why it fails.
9. **`solve`** with hints, then quiz and cards.

Keep the same letter and colour for a thing everywhere. After a result, say what it means.

## Which step

| The learner must | Step |
|---|---|
| compute a number | `worked`, then `solve` |
| understand a formula | `decode` |
| feel a parameter | `lab` |
| see a function, limit or area | `graph` |
| follow an argument | `proof` |
| catch the usual error | `spot` |
| choose a method | `compare`: one problem, two correct ways, a verdict row |

- **Algebra:** the balance picture first; `\hl{-4}` marks what is done to both sides; check in the original equation.
- **Graphs:** picture before formula; one stage per feature (roots, lowest point, intercept).
- **Calculus:** derivative = where the secant slopes settle (far point, nearer, nearest, tangent). Integral = thinner and thinner rectangles. Once by hand, then the rule.
- **Matrices:** always in full `pmatrix`. First what it does to a point, then "columns are where the unit steps land", then the arithmetic with the used row and column coloured. The matrix applied first is written last.
- **Probability:** count out of 1,000 people before Bayes' formula.
- **Proofs:** name the kind, give the plan, a reason for every line. Induction is dominoes.

## Typesetting

`$...$` inline, `$$...$$` on its own line, drawn by KaTeX offline. Never plain `x^2`, `sqrt(x)` or `[1 0; 0 1]`. Money is safe: "$1,000 and $2,000" stays text; write `\\$` in JSON for a dollar sign beside maths.
Macros: `\R \N \Z \Q \C`, `\E \Var \Cov`, `\tr \rank \diag \sign`, `\argmax \argmin`, `A\T`, `A\inv`, `\given`, `\dd`, `\abs{x}`, `\norm{v}`, `\set{..}`, `\ip{u}{v}`, `\dv{f}{x}`, `\pdv{f}{x}`, `\eval{F}{a}^{b}`, `\vect{v}`, `\hl{..}`, `\cA{..}`..`\cF{..}`. KaTeX's own `aligned`, `cases`, `\cancel`, `\underbrace`, `\boxed`, `\binom` work too.
`validate.py` renders every formula when Node.js is installed and reports the place of each broken one.
A step's `work` may be a list of lines: `["$$..$$", "$$..$$"]`.

## proof

`{"type":"proof","kind":"induction","title":"...","given":"optional","claim":"$..$","plan":"the idea in one sentence","steps":[{"label":"Base case","work":"$$..$$","reason":"why this line is allowed"}],"conclusion":"...","keep":"...","trap":"..."}`
Kinds: `direct`, `cases`, `contradiction`, `contrapositive`, `induction`, `construction`, `derivation`.

## graph

```json
{"type": "graph", "title": "...", "x": [-1, 6], "y": [-3, 12], "xlabel": "x", "ylabel": "y", "params": {"mu": 0},
 "functions": [{"expr": "x*x-5*x+6", "label": "y", "dash": false}],
 "points": [{"x": 2, "y": 0, "label": "root", "stage": 1}, {"x": 1, "on": 0}],
 "secants": [{"fn": 0, "a": 1, "b": 3, "label": "slope 4", "stage": 1}],
 "tangents": [{"fn": 0, "at": 1, "label": "slope 2", "stage": 2}],
 "shades": [{"fn": 0, "from": 0, "to": 2, "label": "area"}, {"fn": 0, "from": 0, "to": 2, "n": 4, "mode": "left"}],
 "vlines": [{"x": 2.5, "label": "axis"}], "hlines": [{"y": 0}], "texts": [{"x": 1, "y": 2, "t": "note"}],
 "captions": {"1": "what just appeared and why", "2": "..."}}
```

`expr` is JavaScript in `x` and `params`: `pow(x,2)`, never `x^2`. `on`: sit on that function. `to_fn`: area between two curves. `n`: that many rectangles, `mode` `left`, `right` or `mid`. `stage` 1, 2, 3 ... appears with the caption of the same number; without it, always visible. Labels in the picture are plain text.

## spot

`{"type":"spot","title":"Find the mistake","problem":"$..$","steps":[{"label":"Line 1","work":"$$..$$","wrong":true,"mistake":"why it is wrong","fix":"$$..$$"},{"label":"Line 2","work":"$$..$$","why":"why this line is fine"}],"answer":"the correct result","lesson":"the rule that prevents it"}`
At least three lines. The wrong one must look natural.
