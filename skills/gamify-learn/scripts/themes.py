#!/usr/bin/env python3
"""Theme registry. A theme is a look, not a different game: same engine, same course.json (see references/themes.md).

Every theme lives in assets/themes/<name>/ as
  theme.json  label, browser colours [light, dark], embedded fonts, background markup, illustration recolouring
  theme.css   colour tokens for light and dark plus the theme's own shapes; loaded after engine.css
  theme.js    window.__THEME = {icons, palette}

Illustrations are drawn once in the retro palette (visual-learn/scripts/svgkit.py). retheme() moves those colours to the theme;
with `night` it also writes each colour as a CSS variable with a matching dark value, so drawings follow the light/dark switch.
`pastel` (v1.3 preview) stays an alias of `minimal`.
"""
import colorsys
import json
import os
import re

THEME_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "themes")
ALIASES = {"pastel": "minimal"}
_FONT_OLD = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
_TAG = re.compile(r"""<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>""")
_ATTR = re.compile(r"""\b(fill|stroke|stop-color|flood-color)=("[^"]*"|'[^']*')""")
_STYLE = re.compile(r"""\bstyle=("[^"]*"|'[^']*')""")
_PROP = re.compile(r"([\w-]+)(\s*:\s*)([^;]+)")
_HEX = re.compile(r"#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])")
_RX = re.compile(r"\brx=(['\"])(\d+(?:\.\d+)?)\1")
_SHADOW = re.compile(r"<feDropShadow[^>]*/>")
# a colour form we cannot translate: the drawing keeps its light look on a light card (class lc)
_FOREIGN = re.compile(r"""\b(?:fill|stroke|stop-color)\s*[=:]\s*["']?\s*(?:rgb|hsl|(?!none|current|inherit|url|var|transparent|white\b|black\b|context)[a-z]{3,}\b)""")
_cache = {}


def names():
    """Theme names a user may pick, default first (aliases not listed)."""
    return sorted(os.listdir(THEME_DIR), key=lambda n: (n != "retro", n))


def resolve(name):
    """Canonical theme name, or None if unknown."""
    name = ALIASES.get(name, name)
    return name if name in names() else None


def load(name):
    """theme.json of a theme."""
    if name not in _cache:
        with open(os.path.join(THEME_DIR, name, "theme.json"), encoding="utf-8") as f:
            _cache[name] = json.load(f)
    return _cache[name]


def _hls(h):
    return colorsys.rgb_to_hls(*(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))


def _hex(h, l, s):
    return "#" + "".join(f"{round(v * 255):02x}" for v in colorsys.hls_to_rgb(h, l, s))


def lum(h):
    """WCAG relative luminance of #rrggbb."""
    r, g, b = (v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
    return .2126 * r + .7152 * g + .0722 * b


def _snap(c, svg):
    """Colour not in the exact map: move it to the nearest theme hue, keep its lightness.
    Lets hand-picked colours from any palette (e.g. old pastel courses) follow the theme."""
    hues = svg.get("hues")
    if not hues:
        return c
    h, l, s = _hls(c)
    if l > .97 or l < .04:
        return c
    if s < .16:
        nh, _, ns = _hls(svg["neutral"])
        return _hex(nh, l, min(s, ns))
    best = min(hues, key=lambda a: min(abs(_hls(a)[0] - h), 1 - abs(_hls(a)[0] - h)))
    ah, _, as_ = _hls(best)
    return _hex(ah, l, min(as_, max(s, .35)))


def _night(c, role, d):
    """Dark value of a light colour. role: box (text may sit on it), shape (path, polygon), line, text, shade.
    Boxes stay dark enough for light text; shapes, lines and text stay bright enough to see on the dark card d["bg"]."""
    if role == "shade":
        return "#000000"
    h, l, s = _hls(c)
    lu, (bh, bl, bs) = lum(c), _hls(d["bg"])
    if role == "text":
        return c if lu > .55 else d["ink"] if lu < .06 or s < .2 else _until(h, l, s, lambda x: lum(x) >= .46, .02)
    if l >= .8 and (s < .16 or lu > .6):                          # paper and tints
        grey = s < .16 or l > .94
        return _hex(bh if grey else h, bl + (1 - l) * (1.6 if role == "line" else .9), bs if grey else min(s, .45))
    if role == "box":
        return _hex(h, max(l, bl + .12), s) if lu < .06 else _until(h, l, s, lambda x: lum(x) <= .15, -.02)
    return d["line"] if lu < .08 or s < .2 and l < .5 else _until(h, l, s, lambda x: lum(x) >= .16, .02)


def _until(h, l, s, ok, step):
    while not ok(_hex(h, l, s)) and 0 < l < 1:
        l += step
    return _hex(h, l, s)


def _painter(svg, dark, night):
    def one(c, role):
        c = c.lower()
        c = "#" + "".join(x * 2 for x in c[1:]) if len(c) == 4 else c
        light = svg["map"].get(c) or _snap(c, svg)
        if night is None:
            return light
        name = f"x{light[1:]}{role[0]}" if role != "shade" else f"x{light[1:]}d"
        night[name] = (light, _night(light, role, dark))
        return f"var(--{name})"

    def paint(v, role):
        v = _HEX.sub(lambda m: one(m.group(0), role), v)
        return re.sub(r"^(['\"]?)(white|black)\b", lambda m: m.group(1) + one({"white": "#ffffff", "black": "#000000"}[m.group(2)], role), v)

    def tag(m):
        el, attrs = m.group(1).lower(), m.group(2)
        fill = "text" if el in ("text", "tspan") or el in ("g", "svg") and re.search(r"font-|text-anchor", attrs) else "shape" if el in ("path", "polygon") else "box"
        role = {"fill": fill, "stroke": "line", "stop-color": "box", "flood-color": "shade", "color": "text", "background": "box"}
        attrs = _ATTR.sub(lambda a: f"{a.group(1)}={paint(a.group(2), role[a.group(1)])}", attrs)
        attrs = _STYLE.sub(lambda a: "style=" + _PROP.sub(lambda p: p.group(1) + p.group(2) + paint(p.group(3), role.get(p.group(1).removesuffix("-color") if p.group(1) == "background-color" else p.group(1), "line")), a.group(1)), attrs)
        return f"<{m.group(1)}{attrs}>"
    return one, tag


def retheme(node, theme, night=None):
    """Return a copy of `node` with its drawings in the colours of `theme`. Text is never touched, only tags and `color` fields.
    night: pass a dict to get var(--...) colours; it fills with name -> (light, dark), see night_css()."""
    t = load(theme)
    svg = t["svg"]
    one, tag = _painter(svg, t["dark"], night)

    def drawing(s):
        if night is not None and "<svg" in s and _FOREIGN.search(s):
            s = re.sub(r"<svg\b(?![^>]*\bclass=)", '<svg class="lc"', s)
        s = _TAG.sub(tag, s)
        if "<svg" in s:
            k = svg.get("rx_scale", 1)
            s = _RX.sub(lambda m: f"rx={m.group(1)}{round(float(m.group(2)) * k, 1):g}{m.group(1)}" if float(m.group(2)) >= 2 else m.group(0), s)
            if "shadow" in svg:
                s = _SHADOW.sub(lambda m: _TAG.sub(tag, svg["shadow"]), s)
            s = s.replace(_FONT_OLD, svg.get("font", _FONT_OLD))
        return s

    def walk(n, key=""):
        if isinstance(n, str):
            return one(n, "text") if key == "color" and _HEX.fullmatch(n) else drawing(n) if "<" in n and key != "code" else n
        if isinstance(n, list):
            return [walk(v, key) for v in n]
        return {k: walk(v, k) for k, v in n.items()} if isinstance(n, dict) else n
    return walk(node)


def night_css(night):
    """The colours collected by retheme() as tokens: light values (also inside a light card), then dark values."""
    if not night:
        return ""
    row = lambda i: "".join(f"--{k}:{v[i]};" for k, v in sorted(night.items()))
    return f":root,.lc{{{row(0)}}}\n@media screen{{:root[data-mode=dark]{{{row(1)}}}}}"
