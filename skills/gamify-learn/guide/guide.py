#!/usr/bin/env python3
"""Build a study guide: one scrolling, offline HTML page per lecture.
usage: python guide.py lecture.py --design block|metro|both [-o OUTDIR]
The lecture file holds content only (see references/guide.md). Formulas need Node.js at build time."""
import argparse, base64, importlib.util, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
KATEX = os.path.join(HERE, '..', 'assets', 'katex')
sys.path.insert(0, HERE)
from icons import SUN, TUCK, MARK, FSB

DESIGNS = {'block': ('Block', 'geist', 'Geist'), 'metro': ('Metro', 'onest', 'Onest')}
SHEET_C, QUIZ_C = 7, 6


def read(*p): return open(os.path.join(HERE, *p), encoding='utf8').read()
def b64(p): return base64.b64encode(open(p, 'rb').read()).decode()
def colour(i): return (i - 1) % 5 + 1


def fonts(names):
    out = {}
    for n in [*names, 'jbm']:
        for b in re.findall(r'@font-face \{.*?\n\}', read('fonts', n + '.css'), re.S):
            f = re.search(r'url\("([^"]+)"\)', b).group(1)
            w = int(re.search(r'font-weight: (\d+)', b).group(1))
            k = b64(os.path.join(HERE, 'fonts', f))
            out.setdefault(k, [b.replace(f, 'data:font/woff2;base64,' + k), []])[1].append(w)
    return ''.join(re.sub(r'font-weight: \d+', f'font-weight: {min(w)} {max(w)}', b) for b, w in out.values())


def maths(h):
    """replace $inline$ and $$display$$ TeX with typeset HTML; \\ka \\kb \\kc \\kd colour a variable"""
    items = []
    def g(m):
        items.append([m.group(1) or m.group(2), bool(m.group(1))])
        return f'\x00{len(items) - 1}\x00'
    h = re.sub(r'\$\$(.+?)\$\$|\$(.+?)\$', g, h, flags=re.S)
    if not items:
        return h
    r = subprocess.run(['node', os.path.join(HERE, 'katex_render.js')], input=json.dumps(items).encode(), capture_output=True)
    if r.returncode:
        sys.exit('A formula could not be typeset:\n' + r.stderr.decode('utf8', 'replace')[:1500])
    r = json.loads(r.stdout)
    return re.sub('\x00(\\d+)\x00', lambda m: r[int(m.group(1))], h)


def katex_css(html):
    if 'class="katex' not in html:
        return ''
    keep = {'KaTeX_Main-Regular', 'KaTeX_Main-Bold', 'KaTeX_Main-Italic', 'KaTeX_Math-Italic', 'KaTeX_Math-BoldItalic', 'KaTeX_AMS-Regular', 'KaTeX_Caligraphic-Regular',
            'KaTeX_Size1-Regular', 'KaTeX_Size2-Regular', 'KaTeX_Size3-Regular', 'KaTeX_Size4-Regular'}
    def ff(m):
        n = re.search(r'fonts/([\w-]+)\.woff2', m.group(0)).group(1)
        return re.sub(r'src:[^}]*', f"src:url(data:font/woff2;base64,{b64(os.path.join(KATEX, 'fonts', n + '.woff2'))}) format('woff2')", m.group(0)) if n in keep else ''
    css = open(os.path.join(KATEX, 'katex.min.css'), encoding='utf8').read()
    return re.sub(r'@font-face\{[^}]*\}', ff, css)


def section(i, cls, inner, color, stop, prev):
    ln = f'<div class="ln" style="--c:var(--c{color});--cp:var(--c{prev})" aria-hidden="true"><i></i></div>' if prev else ''
    return ln + f'<section id="{i}" class="sec {cls}">{stop}<div class="in">{inner}</div></section>'


def quiz(L):
    sc = '<div class="sc"><span aria-live="polite"></span><button type="button" hidden>Start again</button></div>'
    q = ''.join(f'<div class="box mcq" data-ok="{m["ok"]}"><p><span class="n">{k}.</span>{m["q"]}</p>{m["pre"]}<div class="ops">'
                + ''.join(f'<button type="button"><b>{a}</b><span>{o}</span></button>' for a, o in zip('ABCD', m['opts']))
                + f'</div><p class="why" aria-live="polite" hidden><b></b>{m["why"]}</p></div>' for k, m in enumerate(L.MCQS, 1))
    lq = [f'<div class="box lq"><h3>{x["head"]}</h3>{x["q"]}<details><summary>Show the solution</summary>{x["sol"]}</details></div>' for x in L.LONGQ]
    n = (len(lq) + 1) // 2
    long = f'<div class="row"><div><h3 class="lh">Long questions</h3><div class="lqs"><div class="stack">{"".join(lq[:n])}</div><div class="stack">{"".join(lq[n:])}</div></div></div></div>' if lq else ''
    return f'<div class="hd"><h2>Practice</h2>{sc}</div><div class="tx"><div class="bd"><div class="row"><div class="quiz">{q}</div>{sc}</div>{long}</div></div>'


def metro_map(weights, names, cols):
    n = len(names)
    x = [230]
    for w in weights:
        x.append(x[-1] + 1560 * w / sum(weights))
    y = ([86] + [42 if i % 4 == 0 else 58 if i % 2 == 0 else 100 for i in range(n - 2)] + [86])
    p = f'<path d="M48 178V126Q48 86 88 86H{x[0]:.0f}" stroke="var(--c1)"/>'
    for i in range(n - 1):
        m, r = (x[i] + x[i + 1]) / 2, min(46, (x[i + 1] - x[i]) / 2)
        p += f'<path d="M{x[i] - 1:.0f} {y[i]}H{m - r:.0f}C{m:.0f} {y[i]} {m:.0f} {y[i + 1]} {m + r:.0f} {y[i + 1]}H{x[i + 1]:.0f}" stroke="var(--c{cols[i]})"/>'
    s = ''.join(f'<circle cx="{a:.0f}" cy="{b}" r="13"/>' for a, b in zip(x, y))
    def lab(k):
        last, up = k == n - 1, 0 < k < n and y[k] < y[k - 1] and (k == n - 1 or y[k] < y[k + 1])
        return f'<text x="{x[k] + (14 if last else -14):.0f}" y="{y[k] - 28 if up else y[k] + 48}" text-anchor="{"end" if last else "start"}">{names[k]}</text>'
    return ('<svg class="map" viewBox="0 -20 1900 198" role="img" aria-label="Line map of the topics. A longer gap means a longer topic.">'
            f'<g fill="none" stroke-width="16">{p}</g><g class="stn">{s}</g><g class="lab">{"".join(map(lab, range(n)))}</g></svg>')


def page(L, design):
    met = design == 'metro'
    stop = '<i class="stop" aria-hidden="true"></i>' if met else ''
    names = [t['nav'] for t in L.T]
    ids = [f't{k}' for k in range(1, len(L.T) + 1)]
    cols = [colour(k) for k in range(1, len(L.T) + 1)]
    weights = list(getattr(L, 'MAP', None) or [max(1, len(t['body']) / 4000) for t in L.T])[:len(L.T)]
    tail = []
    if getattr(L, 'SHEET', ''):
        tail.append(('sh', 'Formulas', SHEET_C))
    if getattr(L, 'MCQS', None) or getattr(L, 'LONGQ', None):
        tail.append(('pr', 'Practice', QUIZ_C))
    for i, n, k in tail:
        ids.append(i); names.append(n); cols.append(k)
    weights = [min(w, 3.2) for w in weights] + [1.3] * (len(tail) - 1)
    weights = weights[:len(ids) - 1]
    h = '<header class="bar"><nav aria-label="Topics">' + ''.join(f'<a href="#{i}">{n}</a>' for i, n in zip(ids, names)) + f'</nav><button class="mode" type="button">{SUN}<span></span></button></header>'
    head = f'<h1>{L.TITLE}</h1><p>{L.SUB}</p>'
    h += f'<div class="hero"><div class="ht">{head}</div>{metro_map(weights, names, cols)}</div>' if met else f'<div class="hero"><div>{head}</div><div class="obj" aria-hidden="true"></div></div>'
    prev = 0
    for k, t in enumerate(L.T, 1):
        st = f'<div class="stage"><div class="figx" data-fig="{t["fig"]}"></div>{t["cap"]}{FSB}{TUCK}</div>' if t['fig'] else ''
        h += section(f't{k}', '' if st else 'wide', f'<div class="hd"><h2>{t["title"]}</h2><p class="src">{t["src"]}</p></div>{st}<div class="tx"><div class="bd">{t["body"]}</div></div>', colour(k), stop, prev)
        prev = colour(k)
    for i, n, k in tail:
        inner = quiz(L) if i == 'pr' else f'<div class="hd"><h2>Formula sheet</h2></div><div class="tx"><div class="bd">{L.SHEET}</div></div>'
        h += section(i, 'wide pr' if i == 'pr' else 'wide', inner, k, stop, prev)
        prev = k
    css = ''.join(f'#{i}{{--c:var(--c{k})}}html[data-at={i}]{{--now:var(--c{k})}}.bar nav a:nth-child({j}){{--k:var(--c{k})}}' for j, (i, k) in enumerate(zip(ids, cols), 1))
    return h + MARK, css


def build(path, out, designs):
    path = os.path.abspath(path)
    sys.path.insert(0, os.path.dirname(path))
    spec = importlib.util.spec_from_file_location('lecture', path)
    L = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(L)
    figs = open(os.path.join(os.path.dirname(path), L.FIGS), encoding='utf8').read()
    os.makedirs(out, exist_ok=True)
    made = []
    for d in designs:
        label, font, family = DESIGNS[d]
        body, own = page(L, d)
        body = maths(body)
        css = fonts([font]) + katex_css(body) + f':root{{--font:"{family}",sans-serif}}' + ''.join(read('css', f) for f in ('1-core.css', f'2-{d}.css', '3-shared.css', f'4-{d}.css', '5-math.css', '6-figkit.css')) + getattr(L, 'CSS', '') + own
        h = (f'<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{L.TITLE} study guide</title>'
             f'<style>{css}</style></head><body class="l-{d}">{body}<script>{read("figkit.js")}\n{figs}\n{read("app.js")}</script></body></html>')
        f = os.path.join(out, f'{L.NAME} ({label}).html')
        open(f, 'w', encoding='utf8').write(h)
        made.append(f)
        print(f'{f}  {len(h) // 1024} KB')
    return made


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument('lecture')
    a.add_argument('-o', '--out', default='.')
    a.add_argument('--design', choices=['block', 'metro', 'both'], required=True, help='ask the reader which one; both only when they want both')
    a = a.parse_args()
    build(a.lecture, a.out, list(DESIGNS) if a.design == 'both' else [a.design])
