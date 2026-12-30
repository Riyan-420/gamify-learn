# The look

One theme, called Deep Current when you talk to the user and `metal` in the code: black page, deep ocean blue glass, light on the edges. `theme.css` holds the colour tokens, `engine.css` every shape and layout rule. A lesson never carries design: no inline styles, no colours in text. `retro`, `minimal`, `modern` and `pastel` are aliases, so old courses build unchanged.

- Drawings: `scripts/themes.py` gives each colour a screen value by role (box, shape, line, text) and keeps the original for print. If the words of a step name a colour ("the green path"), that colour keeps its hue in that step.
- The tokens are written in violet; the build turns them ocean blue (default). `--tint violet` keeps them.
- Layout is measured in `fit()` in `engine.js`: tables get their natural width, a figure is at most 1.62 times its drawn size, prose stays under 75 characters.
