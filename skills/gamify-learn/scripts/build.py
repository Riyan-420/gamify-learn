#!/usr/bin/env python3
"""Build a single self-contained HTML game from a course.json.

usage: python build.py course.json [-o out.html] [--tint violet|ocean] [--no-validate]

Images referenced by relative path (figure steps: "src", or <img src="..."> inside html/viz strings)
are inlined as base64 so the output is one file that works offline.

One look (assets/themes/metal); old theme names in course.json still build. Deep ocean blue is the default; `--tint violet` keeps the source hues.
The simulation files (three.js included, about 0.8 MB) are embedded only when a step has a `sim`.
"""
import argparse, base64, json, mimetypes, os, re, sys

import math_check
import themes
import visual  # noqa: F401  (makes figure importable)
import figure
import validate

ASSETS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets")
MAX_IMG = 1_500_000  # bytes per image; bigger ones get a warning


def read(*p):
    with open(os.path.join(ASSETS, *p), encoding="utf-8") as f:
        return f.read()


def b64(*p):
    with open(os.path.join(ASSETS, *p), "rb") as f:
        return base64.b64encode(f.read()).decode()


def data_uri(path):
    mime = mimetypes.guess_type(path)[0] or "application/octet-stream"
    size = os.path.getsize(path)
    if size > MAX_IMG:
        print(f"  warning: {os.path.basename(path)} is {size // 1024} KB (> {MAX_IMG // 1024} KB); shrink it or the file gets heavy")
    with open(path, "rb") as f:
        return f"data:{mime};base64," + base64.b64encode(f.read()).decode()


def course_uses_math(o):
    """True if any text holds real $...$ maths or a decode step has a typeset formula (so KaTeX must be inlined)."""
    if isinstance(o, str):
        return bool(math_check.MATH.search(o.replace("\\$", " ")))
    if isinstance(o, dict):
        if o.get("type") == "decode" and o.get("tex"):
            return True
        return any(course_uses_math(v) for k, v in o.items() if k not in ("fig", "svg", "viz", "code", "src", "images"))
    if isinstance(o, list):
        return any(course_uses_math(v) for v in o)
    return False


def font_face(family, path, weight=400, style="normal"):
    kind = os.path.splitext(path)[1][1:]
    return f"@font-face{{font-family:'{family}';src:url(data:font/{kind};base64,{b64(path)}) format('{kind}');font-weight:{weight};font-style:{style};font-display:swap}}"


def katex_assets():
    """KaTeX (MIT licence) inlined with its fonts as data URIs. Returns (css_block, js_block)."""
    faces = []
    for f in sorted(os.listdir(os.path.join(ASSETS, "katex", "fonts"))):
        family, kind = f.split(".")[0].split("-")
        faces.append(font_face(family, f"katex/fonts/{f}", 700 if "Bold" in kind else 400, "italic" if "Italic" in kind else "normal"))
    css = re.sub(r"@font-face\{[^}]*\}", "", read("katex", "katex.min.css"))
    return "\n".join(faces) + "\n" + css, "<script>\n" + read("katex", "katex.min.js") + "\n</script>"


def inline_images(node, base):
    """Walk the JSON; replace relative image paths (`src` fields and <img> tags) with data URIs."""
    def uri(rel):
        if re.match(r"(data:|https?:|//)", rel):
            return rel
        p = os.path.join(base, rel)
        if os.path.isfile(p):
            return data_uri(p)
        print(f"  warning: image not found: {rel}")
        return rel

    def walk(v, key=None):
        if isinstance(v, dict):
            return {k: walk(x, k) for k, x in v.items()}
        if isinstance(v, list):
            return [walk(x) for x in v]
        if not isinstance(v, str):
            return v
        return uri(v) if key == "src" else re.sub(r'(<img[^>]*?\ssrc=)(["\'])([^"\']+)\2', lambda m: f'{m[1]}"{uri(m[3])}"', v)
    return walk(node)


def draw_figures(node, base):
    """Replace every `fig` (a spec, or the path of a spec file) by its drawing. Returns how many were drawn."""
    if isinstance(node, list):
        return sum(draw_figures(v, base) for v in node)
    if not isinstance(node, dict):
        return 0
    n = sum(draw_figures(v, base) for k, v in node.items() if k != "fig")
    if node.get("fig"):
        node["fig"] = figure.render(figure.load(node["fig"], base))
        n += 1
    return n


def tint_js(js, tint):
    """engine.js uses CSS tokens; only the ribbon shader and a few figures carry colours of their own."""
    return js if tint == "violet" else themes.recolour(js, tint).replace("[[.010, .30, .95], [.030, .16, 1.0], [.42, .070, 1.0]]", "[[.0, .36, .95], [.0, .25, .92], [.02, .52, 1.0]]").replace("vec3(.90,.84,1.)", "vec3(.82,.94,1.)")


SOLID = {"lenet", "conv", "brick", "pool", "fc"}   # these need three.js, all others are drawn by scenes.js


def sim_types(course):
    return {s["sim"].get("type") for q in course["quests"] for s in q.get("steps", []) if s.get("sim")}


def has_sim(course):
    return any(s.get("sim") for q in course["quests"] for s in q.get("steps", []))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("course")
    ap.add_argument("-o", "--out")
    ap.add_argument("--theme", choices=themes.names() + sorted(themes.ALIASES), help=argparse.SUPPRESS)
    ap.add_argument("--tint", choices=["violet", "ocean"], help="hue of the look (default: course.json \"tint\", else ocean)")
    ap.add_argument("--no-validate", action="store_true")
    ap.add_argument("--strict", action="store_true", help="treat validation warnings as errors")
    a = ap.parse_args()

    course_path = os.path.abspath(a.course)
    with open(course_path, encoding="utf-8") as f:
        course = json.load(f)

    if not a.no_validate:
        errs, warns = validate.check(course, os.path.dirname(course_path))
        for w in warns:
            print("  warn :", w)
        for e in errs:
            print("  ERROR:", e)
        if errs or (a.strict and warns):
            print(f"{len(errs)} error(s), {len(warns) if a.strict else 0} warning(s) counted as errors. Fix them or pass --no-validate.")
            sys.exit(1)

    asked = a.theme or course.get("theme", "metal")
    theme = themes.resolve(asked)
    if not theme:
        print(f"unknown theme {asked!r}; choose one of: {', '.join(themes.names())}")
        sys.exit(1)
    tint = a.tint or course.get("tint", "ocean")
    tj = themes.load(theme)
    course = inline_images(course, os.path.dirname(course_path))
    night = {}
    course = themes.retheme(course, theme, night, tint)
    figures = draw_figures(course, os.path.dirname(course_path))
    out = a.out or os.path.splitext(course_path)[0] + ".html"
    uses_math = (course_uses_math(course) or bool(course.get("math"))) and course.get("math") is not False
    kcss, kjs = katex_assets() if uses_math else ("", "")

    cj = json.dumps(course, ensure_ascii=False).replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    fonts = "\n".join(font_face(f["family"], "fonts/" + f["file"], f.get("weight", 400), f.get("style", "normal")) for f in tj["fonts"])
    sims = ""
    if has_sim(course):
        kinds = sim_types(course)
        need = [f for f in (("three.min.js", "sims.data.js", "sims.js") if kinds & SOLID else ()) + (("scenes.js",) if kinds - SOLID else ()) if os.path.isfile(os.path.join(ASSETS, "engine", f))]
        if not need:
            print("  warning: a step uses `sim` but assets/engine/sims.js is missing; the page will say so in its place")
        sims = "\n".join("<script>\n" + (themes.recolour(read("engine", f), tint) if f == "sims.js" else read("engine", f)).replace("</script", "<\\/script") + "\n</script>" for f in need)
    simcss = read("engine", "sims.css") if sims and os.path.isfile(os.path.join(ASSETS, "engine", "sims.css")) else ""
    page = (read("engine", "template.html")
            .replace("{{LANG}}", course.get("lang", "en"))
            .replace("{{TINT}}", tint)
            .replace("{{TITLE}}", re.sub(r"<[^>]+>", "", course["title"]).replace("&", "&amp;"))
            .replace("{{FONTS}}", fonts)
            .replace("{{CSS}}", themes.recolour(read("engine", "engine.css") + (figure.CSS.replace("'Instrument Sans'", "Geologica") if figures else "") + simcss, tint))
            .replace("{{THEME_CSS}}", themes.recolour(read("themes", theme, "theme.css"), tint))
            .replace("{{NIGHT}}", themes.night_css(night, tint))
            .replace("{{SIM_JS}}", sims)
            .replace("{{KATEX_CSS}}", kcss)
            .replace("{{KATEX_JS}}", kjs)
            .replace("{{COURSE_JSON}}", cj)
            .replace("{{JS}}", tint_js("\n".join(read("engine", f) for f in ("ribbon.js", "net.js", "engine.js")), tint)))
    with open(out, "w", encoding="utf-8") as f:
        f.write(page)
    nq = sum(len(q.get("quiz", [])) for q in course["quests"])
    nc = sum(len(q.get("cards", [])) for q in course["quests"])
    print(f"built {out}  ({len(page) // 1024} KB, tint {tint}, {len(course['quests'])} quests, {nq} quiz questions, {nc} cards)")


if __name__ == "__main__":
    main()
