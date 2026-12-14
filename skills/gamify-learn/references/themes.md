# Styles

**Ask which style before writing a course**, every time, unless the user named one in this request. Same engine, same course; changing it later is one rebuild. Every style has a light and a dark look, switched in the game.

## How to ask

With `AskUserQuestion` if it exists (question `Which style should the study game use?`, header `Style`, one choice, each option with its `preview`), otherwise in plain text.

**Retro**: 8-bit arcade. Pixel fonts, sky and red bricks by day, a starry night when dark. Loud and playful.
```
+==================================+
| ### PIXEL QUEST ###   LV 3 [###] |
|  +----------------------------+  |
|  | > PRESS START              |  |
|  +----------------------------+  |
|##|##|##|##|##|##|##|##|##|##|##|##|
+==================================+
```

**Minimal**: a quiet study sheet. Paper, ink, one blue, a highlighter. No shadows. Best for long focus.
```
 Attention in equations         Lv 3
 ------------------------------------
 Raw scores do not add to 1. Apply
 [softmax] to get ==weights==.
   e^t = [ s_t.h_1 ... s_t.h_N ]
 ( Next )        ---- ---- ==== ----
```

**Modern**: a bold sticker sheet. Ink outlines, hard shadows, yellow and blue, formulas on a dark slab. Energetic.
```
 ##########  NLP  [Q14 8/21]  ######
 +---------------------------------+#
 | [Decoder] [World 4-3]           |#
 | ######## e^t = [s_t.h_i] ###### |#
 | (A) tile  (B) tile  (C) tile    |#
 +---------------------------------+#
```

Put the answer in course.json as `"theme": "retro" | "minimal" | "modern"`. "Other": ask what should differ, take the closest, say what you could not match.

## Adding a style

A folder `assets/themes/<name>/`; `themes.py` finds it by itself.

- `theme.css`: sets every colour token twice, in `:root,.lc{}` (light) and `@media screen{:root[data-mode=dark]{}}` (dark), then its own shapes. Copy `minimal/theme.css` and change the tokens first. `engine.css` contains no colours: a raw colour outside the token blocks will look wrong in one of the two looks.
- `theme.json`: `label`, `color` (browser bar: light, dark), `fonts` (files in `assets/fonts/` with their licence), `bg` (markup behind the page, optional), `svg` (how drawings are recoloured: `map` for exact colours, `hues` for any other) and `dark` (the same drawings at night).
- `theme.js`: `window.__THEME = {name, icons, palette}`.

Figures from `visual-learn` use the tokens `--g-ink --g-axis --g-grid --g-halo --g-s0 --g-s1` and need nothing else.

Then build all examples with it and run `smoke_test.py`, `mobile_test.py` (also `--dark`) and `visual-learn/scripts/check.py`.
