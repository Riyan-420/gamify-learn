#!/usr/bin/env python3
"""The look. One theme, `metal`, in assets/themes/metal/: theme.css holds colour tokens, theme.json the font and the drawing hues.

Lesson drawings keep their own colours for paper. For the screen, retheme() writes every colour as a CSS variable with a dark violet
value chosen by its role (box, shape, line, text), so an old course needs no change. Old theme names are aliases of `metal`.
"""
import colorsys
import json
import os
import re

THEME_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "themes")
ALIASES = {n: "metal" for n in ("retro", "minimal", "modern", "pastel")}   # old courses build unchanged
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
    return sorted(os.listdir(THEME_DIR), key=lambda n: (n != "metal", n))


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


def _family(h):
    """The colour family of a hue in degrees."""
    return ("red" if h < 14 or h >= 335 else "orange" if h < 42 else "yellow" if h < 72 else "green" if h < 172
            else "cyan" if h < 197 else "blue" if h < 256 else "purple")


def _night(c, role, hues, keep=()):
    """Screen value of a drawing colour. role: box (text may sit on it), shape (path, polygon), line, text, shade.
    The hue moves to the theme's hue for that family, unless the lesson's own words name the colour (keep)."""
    if role == "shade":
        return "#000000"
    h, l, s = _hls(c)
    lu = lum(c)
    if s < .17 or l > .975 or l < .06:                           # greys, ink and paper
        if role == "text":
            return "#f4efff" if lu < .06 or l > .8 else "#b7abd4"
        if role == "line":
            return "#cbbdf0" if lu < .06 else "#7d6fa3" if l < .72 else "#0b0616" if l > .975 else "#42346a"
        if l > .975:
            return "#0b0616"
        if l > .8:
            return "#1d1430"
        return ("#cbbdf0" if role == "shape" else "#2a1a4a") if lu < .06 else "#8d7fb8" if role == "shape" else "#4a3d70"
    fam = _family(h * 360)
    hue = {"red": 4, "orange": 27, "yellow": 48, "green": 148, "blue": 216, "cyan": 190, "purple": 274}[fam] if fam in keep else hues[fam]
    sat = .62 if fam in keep else .9
    hsl = lambda sa, li: _hex(hue / 360, li, sa)
    if role == "text":
        return hsl(.95 if sat > .8 else .8, .82) if l < .9 else "#ffffff"
    if l > .78:                                                   # a tint
        return hsl(.55, .30 if role == "line" else .24 if fam == "yellow" else .165)
    if role == "line":
        return hsl(.55, .88) if fam == "yellow" and fam not in keep else hsl(sat, .70)
    if role == "shape":
        return hsl(sat, .68)
    li = .5
    while lum(hsl(.66, li)) > .15:
        li -= .02
    return hsl(.66, li)


def recolour(css, tint):
    """The whole look in another hue: ocean moves every violet to deep blue and leaves lightness alone."""
    if tint == "violet":
        return css

    def move(r, g, b):
        h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        d = h * 360
        if s < .06 or not 219 <= d <= 335:
            return r, g, b
        return tuple(round(v * 255) for v in colorsys.hls_to_rgb((217 - (d - 219) / 116 * 19) / 360, l * (.84 if s > .5 and .3 < l < .72 else 1), s))
    css = re.sub(r"#([0-9a-fA-F]{6})\b", lambda m: "#%02x%02x%02x" % move(*(int(m[1][i:i + 2], 16) for i in (0, 2, 4))), css)
    return re.sub(r"(rgb\(|--[\w-]+:)(\d{1,3}) (\d{1,3}) (\d{1,3})(?=[/);}])", lambda m: m[1] + " ".join(map(str, move(int(m[2]), int(m[3]), int(m[4])))), css)


def _painter(svg, hues, night, keep):
    def one(c, role):
        c = c.lower()
        c = "#" + "".join(x * 2 for x in c[1:]) if len(c) == 4 else c
        light = svg["map"].get(c, c)
        if night is None:
            return light
        kept = [_family(_hls(light)[0] * 360)] if keep else []
        kept = kept if kept and kept[0] in keep else []
        name = f"x{light[1:]}{role[0]}" + ("k" if kept else "") if role != "shade" else f"x{light[1:]}d"
        night[name] = (light, _night(light, role, hues, kept))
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


_CELL = re.compile(r"""<(table|thead|tbody|tr|th|td)\b([^>]*?)\sstyle=("[^"]*"|'[^']*')""")
_NAMED = re.compile(r"\b(red|orange|yellow|green|blue)\b", re.I)


def _cells(m):
    """Lessons may carry inline table styles; the engine draws tables, so only 'this cell is marked' survives."""
    mark = m.group(1) == "td" and re.search(r"background\s*:\s*(?!none|transparent)", m.group(3))
    return f"<{m.group(1)}{m.group(2)}" + (" class='hl'" if mark else "")


def _words(n, key=""):
    """The plain text of a step, with the words inside its drawings, so 'yellow cells' stay yellow."""
    if isinstance(n, dict):
        return " ".join(_words(v, k) for k, v in n.items() if k not in ("code", "src"))
    if isinstance(n, list):
        return " ".join(_words(v) for v in n)
    return re.sub(r"<[^>]+>", " ", n) if isinstance(n, str) else ""


def retheme(node, theme, night=None, tint="violet"):
    """Return a copy of `node` with its drawings in the colours of `theme`. Text is never touched, only tags and `color` fields.
    night: pass a dict to get var(--...) colours; it fills with name -> (paper, screen), see night_css()."""
    t = load(theme)
    svg, hues = t["svg"], t["hues"][tint]

    def drawing(s, tag):
        if night is not None and "<svg" in s and _FOREIGN.search(s):
            s = re.sub(r"<svg\b(?![^>]*\bclass=)", '<svg class="lc"', s)
        s = _TAG.sub(tag, _CELL.sub(_cells, s))
        if "<svg" in s:
            k = svg.get("rx_scale", 1)
            s = _RX.sub(lambda m: f"rx={m.group(1)}{round(float(m.group(2)) * k, 1):g}{m.group(1)}" if float(m.group(2)) >= 2 else m.group(0), s)
            s = _SHADOW.sub("<feOffset dx='0' dy='0'/>", s)
            s = s.replace(_FONT_OLD, svg.get("font", _FONT_OLD))
        return s

    def walk(n, key="", pen=None):
        pen = pen or _painter(svg, hues, night, ())
        if isinstance(n, str):
            return pen[0](n, "text") if key == "color" and _HEX.fullmatch(n) else drawing(n, pen[1]) if "<" in n and key != "code" else n
        if isinstance(n, list):
            return [walk(v, key, pen) for v in n]
        if isinstance(n, dict):
            if "type" in n:
                named = {w.lower() for w in _NAMED.findall(_words(n))}
                pen = _painter(svg, hues, night, named) if named else pen
            return {k: walk(v, k, pen) for k, v in n.items()}
        return n
    return walk(node)


def night_css(night, tint="violet"):
    """The colours collected by retheme() as tokens: light values (also inside a light card), then dark values."""
    if not night:
        return ""
    row = lambda i: "".join(f"--{k}:{v[i]};" for k, v in sorted(night.items()))
    return f":root{{{row(0)}}}\n@media screen{{:root{{{recolour(row(1), tint)}}}.lc{{{row(0)}background:#fff;border-radius:14px}}}}"
