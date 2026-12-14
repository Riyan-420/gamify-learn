#!/usr/bin/env python3
"""Compile a figure spec (JSON) into a finished, labelled drawing, then check it.

usage: python figure.py spec.json [-o out.html] [--no-check]

You give the facts and the shapes; the code places every label, leader and arrow. Two kinds:
  parts  one complete thing with its parts named (a bridge, a cell, a CPU). Shapes are SVG markup or 3D blocks.
  flow   boxes and arrows: steps, cause and effect, cycles (an arrow may go back).
The order of `parts` is the teaching order and gives the numbers. The drawing is always whole; a game step points at parts with `focus`.
Spec fields and examples: ../SKILL.md. Colours are the --g-* tokens, so the same figure works in light, dark and every game theme.
"""
import html
import json
import os
import re
import sys

W = 800          # canvas width in units; about 1 px each on a laptop
CSS = """.vf{container-type:inline-size}.vf svg{display:block;width:100%;height:auto;overflow:hidden}
.vf text{font-family:'Instrument Sans',system-ui,-apple-system,'Segoe UI',sans-serif;fill:var(--g-ink)}.vf .ds{fill:var(--g-axis)}.vf .nb{fill:var(--g-halo)}
.f-a{fill:var(--g-s0)}.f-b{fill:var(--g-s1)}.f-n{fill:var(--g-ink)}.f-m{fill:var(--g-axis)}.f-s{fill:var(--g-grid)}.f-0{fill:var(--g-halo)}
.l-a,.l-b,.l-n,.l-m,.l-s,.l-0{fill:none;stroke-linecap:round;stroke-linejoin:round}.l-a{stroke:var(--g-s0)}.l-b{stroke:var(--g-s1)}.l-n{stroke:var(--g-ink)}.l-m{stroke:var(--g-axis)}.l-s{stroke:var(--g-grid)}.l-0{stroke:var(--g-halo)}
.vf [data-p],.vf [data-l]{transition:opacity .2s}.vf.sp [data-p]:not(.on){opacity:.3}.vf.sp [data-l]:not(.on){opacity:.5}
.vf.rc [data-l]{cursor:pointer}.vf.rc [data-l]:not(.ok) .w{visibility:hidden}
.vf .key{display:flex;flex-wrap:wrap;gap:4px 22px;margin:8px 4px 0;font-size:.85em;color:var(--g-axis)}.vf .key i{display:inline-block;width:24px;height:7px;border-radius:4px;margin:0 8px 2px 0}
.vf .key .f-a{background:var(--g-s0)}.vf .key .f-b{background:var(--g-s1)}.vf .key .f-n{background:var(--g-ink)}.vf .key .f-m{background:var(--g-axis)}
.vf .sm,.vf .dt{display:none}.vf .vl{display:none;list-style:none;padding:0;margin:12px 2px 2px;gap:8px;font-size:.92em;line-height:1.35;text-align:left}
.vf .vl li{padding-left:2.1em;text-indent:-2.1em}.vf .vl i{text-indent:0}.vf .vl b{background:none;box-shadow:none;font-weight:700;color:var(--g-ink)}.vf .vl span{color:var(--g-axis)}.vf .vl i{display:inline-block;width:1.6em;border-radius:1em;text-align:center;font-style:normal;background:var(--g-ink);color:var(--g-halo);margin-right:.5em}
@container(max-width:640px){.vf .key{font-size:.75em;gap:2px 14px}.vf .lg,.vf .lb{display:none}.vf .sm,.vf .dt{display:block}.vf .vl{display:grid}.vf .crop{overflow:hidden}.vf .crop svg{width:var(--cw);max-width:none;margin:var(--ct) 0 var(--cb) var(--cl)}}
"""
# the same tokens the game themes define, for a figure opened on its own
TOKENS = """:root{--g-grid:#e2e4e9;--g-axis:#5e6472;--g-ink:#14161b;--g-halo:#fff;--g-s0:#c2502a;--g-s1:#2447d8}
:root[data-mode=dark]{color-scheme:dark;--g-grid:#30343c;--g-axis:#9da1ab;--g-ink:#ebe9e4;--g-halo:#1e2126;--g-s0:#e0764a;--g-s1:#5b8def}"""
esc = html.escape


class SpecError(ValueError):
    pass


def width(s, size):
    """Estimated text width, a little generous; check.py measures the real one."""
    return size * sum(.3 if c in "iljtfrI.,:;'!|()[] " else .88 if c in "mwMW@%" else .68 if c.isupper() else .57 for c in str(s))


def wrap(s, size, room):
    lines = [""]
    for word in str(s or "").split():
        if lines[-1] and width(lines[-1] + " " + word, size) > room:
            lines.append("")
        lines[-1] = (lines[-1] + " " + word).strip()
    return [x for x in lines if x]


def text(x, y, s, size, cls="", bold=False, anchor="middle"):
    extra = (' font-weight="700"' if bold else "") + (f' class="{cls}"' if cls else "")
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}"{extra}>{esc(str(s))}</text>'


def iso(x, y, z=0):
    return (x - y) * .866, (x + y) * .5 - z


def block(b, tone):
    """One 3D block [x, y, z, width, depth, height]: three faces, shaded."""
    x, y, z, w, d, h = b
    X, Y, Z = x + w, y + d, z + h
    out = ""
    for pts, shade in (([(x, Y, z), (X, Y, z), (X, Y, Z), (x, Y, Z)], .3), ([(X, y, z), (X, Y, z), (X, Y, Z), (X, y, Z)], .55), ([(x, y, Z), (X, y, Z), (X, Y, Z), (x, Y, Z)], .12)):
        p = " ".join("%.1f,%.1f" % iso(*q) for q in pts)
        out += f'<polygon points="{p}" class="f-0"/><polygon points="{p}" class="f-{tone}" fill-opacity="{shade}"/><polygon points="{p}" class="l-{tone}" stroke-width="1.5"/>'
    return out


def spread(items, low, high, gap):
    """Push 1-D items [centre, size] apart until none overlap, each as near its wish as possible."""
    for _ in range(300):
        for a, b in zip(items, items[1:]):
            over = (a[1] + b[1]) / 2 + gap - (b[0] - a[0])
            if over > 0:
                a[0] -= over / 2
                b[0] += over / 2
        for it in items:
            it[0] = min(max(it[0], low + it[1] / 2), high - it[1] / 2)
    return items


def parts_svg(spec):
    P = spec["parts"]
    solid = [p for p in P if p.get("blocks")]
    if solid and len(solid) < len(P):
        raise SpecError("use blocks for every part or for none")
    for p in solid:
        x, y, z, w, d, h = p["blocks"][0]
        p["_at"] = iso(*(p.get("at") or (x + w * .12, y + d * .88, z + h)))     # near the left corner: never hidden in a stack
    if solid:
        c = [iso(x + i * w, y + j * d, z + k * h) for p in P for x, y, z, w, d, h in p["blocks"] for i in (0, 1) for j in (0, 1) for k in (0, 1)]
        x0, y0 = min(q[0] for q in c) - 4, min(q[1] for q in c) - 4
        dw, dh = max(q[0] for q in c) + 4 - x0, max(q[1] for q in c) + 4 - y0
    else:
        if not spec.get("size"):
            raise SpecError("a parts figure with `draw` shapes needs size: [width, height] of the drawing")
        (dw, dh), x0, y0 = spec["size"], 0, 0
    wide = dw / dh >= 1.35
    room, size, axis, other = (178, "w", "y", "x") if wide else (168, "h", "x", "y")
    level = spec.get("level", "new")
    L = []
    for i, p in enumerate(P, 1):
        at = p.get("_at") or p.get("at")
        if not at:
            raise SpecError(f"part {p['id']!r} needs at: [x, y], the point its label touches")
        does = wrap(p.get("does"), 15, room) if level == "new" else []
        L.append({"p": p, "n": i, "x": at[0] - x0, "y": at[1] - y0, "does": does, "h": 24 + 19 * len(does), "w": max([width(p["name"], 18) * 1.04 + 34] + [width(t, 15) for t in does])})
    # which side each label goes to
    mid = (dh if wide else dw) / 2
    sides = [[], []]
    for it in L:
        s = it["p"].get("side")
        sides[{"top": 0, "left": 0, "bottom": 1, "right": 1}.get(s, int(it[axis] > mid))].append(it)
    gap, span = 18, W if wide else 460
    need = lambda s: sum(it[size] + gap for it in s) - gap
    for a, b in ((0, 1), (1, 0)):
        while need(sides[a]) > span and any(not it["p"].get("side") for it in sides[a]):
            it = min((it for it in sides[a] if not it["p"].get("side")), key=lambda it: abs(it[axis] - mid))
            if need(sides[b] + [it]) > span:
                break
            sides[a].remove(it)
            sides[b].append(it)
        if need(sides[a]) > span:
            raise SpecError(f"too many labels for one figure ({len(P)} parts): shorten `does`, use level \"some\", or split the figure")
    if wide:
        band = [max(it["h"] for it in s) + 34 if s else 8 for s in sides]
        k = W / dw
        H = band[0] + dh * k + band[1]
        ox, oy = 0, band[0]
    else:
        band = [room + 34 if s else 8 for s in sides]
        k = min((W - sum(band)) / dw, 520 / dh)
        H = max(dh * k, *(need(s) for s in sides)) + 16
        ox, oy = band[0] + (W - sum(band) - dw * k) / 2, (H - dh * k) / 2
    labels = dots = ""
    for si, s in enumerate(sides):
        s.sort(key=lambda it: it[other])
        pos = spread([[it[other] * k + (0 if wide else oy), it[size]] for it in s], 8, (W if wide else H) - 8, gap)
        for it, (c, _) in zip(s, pos):
            ax, ay = it["x"] * k + ox, it["y"] * k + oy
            if wide:
                cx, top = c, (14 if si == 0 else H - 12 - it["h"])
                lx, ly = c, (top + it["h"] + 6 if si == 0 else top - 6)
            else:
                cx, top = (room / 2 + 8 if si == 0 else W - room / 2 - 8), c - it["h"] / 2
                lx, ly = (room + 14 if si == 0 else W - room - 14), c
            nx = cx - (width(it["p"]["name"], 18) + 30) / 2
            body = f'<circle cx="{nx + 11:.1f}" cy="{top + 11:.1f}" r="11.5" class="f-n"/>' + text(nx + 11, top + 16, it["n"], 15, "nb", True)
            body += '<g class="w">' + text(nx + 30, top + 17, it["p"]["name"], 18, "", True, "start") + "".join(text(cx, top + 37 + 19 * j, t, 15, "ds") for j, t in enumerate(it["does"])) + "</g>"
            pid = esc(it["p"]["id"])
            labels += f'<g data-l="{pid}"><path d="M{lx:.1f} {ly:.1f}L{ax:.1f} {ay:.1f}" class="l-n" stroke-width="1.5"/><circle cx="{ax:.1f}" cy="{ay:.1f}" r="4.5" class="f-n" stroke="var(--g-halo)" stroke-width="2"/>{body}</g>'
            dots += f'<g data-l="{pid}"><circle cx="{ax:.1f}" cy="{ay:.1f}" r="25" class="f-n" stroke="var(--g-halo)" stroke-width="4"/>{text(ax, ay + 10, it["n"], 30, "nb", True)}</g>'
    draw = ""
    for p in sorted(P, key=lambda p: p.get("z", P.index(p)) if not solid else min(b[0] + b[1] + b[2] for b in p["blocks"])):
        tone = p.get("tone", "n")
        draw += f'<g data-p="{esc(p["id"])}">' + ("".join(block(b, tone) for b in sorted(p["blocks"], key=lambda b: b[0] + b[1] + b[2])) if solid else p["draw"]) + "</g>"
    inner = f'<g transform="translate({ox - x0 * k:.2f} {oy - y0 * k:.2f}) scale({k:.4f})">{spec.get("back", "")}{draw}</g>'
    pct = lambda v: f"{v / (dw * k) * 100:.2f}%"
    crop = f"--cw:{pct(W)};--ct:-{pct(oy)};--cb:-{pct(max(H - oy - dh * k, 0))};--cl:-{pct(ox)}"
    body = f'<div class="crop" style="{crop}"><svg viewBox="0 0 {W} {H:.0f}" role="img" aria-label="{esc(spec["alt"])}">{inner}<g class="lb">{labels}</g><g class="dt">{dots}</g></svg></div>'
    rows = "".join(f'<li data-l="{esc(p["id"])}"><i>{n}</i><b class="w">{esc(p["name"])}</b>' + (f' <span class="w">{esc(p["does"])}</span>' if p.get("does") and level == "new" else "") + "</li>" for n, p in enumerate(P, 1))
    return body + f'<ol class="vl">{rows}</ol>'


def ranks(ids, joins):
    """Column of each box: longest path from a start. Arrows that close a loop are returned as `back`."""
    nxt = {i: [b for a, b, *_ in joins if a == i] for i in ids}
    state, back, order = {}, set(), []

    def visit(i):
        state[i] = 1
        for j in nxt[i]:
            if state.get(j) == 1:
                back.add((i, j))
            elif j not in state:
                visit(j)
        state[i] = 2
        order.append(i)
    for i in ids:
        if i not in state:
            visit(i)
    rank = dict.fromkeys(ids, 0)
    for i in reversed(order):
        for j in nxt[i]:
            if (i, j) not in back:
                rank[j] = max(rank[j], rank[i] + 1)
    return rank, back


def flow_svg(spec, tall, canvas):
    """Boxes in columns (tall: rows), right-angle arrows with round corners between them, loops outside."""
    P = {p["id"]: p for p in spec["parts"]}
    joins = [(a, b, *(lab or [""])[:1]) for a, b, *lab in spec["joins"]]
    rank, back = ranks(list(P), joins)
    cols = [[i for i in P if rank[i] == r] for r in range(max(rank.values()) + 1)]
    links = []
    for a, b, lab in joins:                       # a long arrow gets a free lane in every column it passes
        chain = [a]
        if (a, b) not in back:
            for r in range(rank[a] + 1, rank[b]):
                lane = f"\0{a}>{b}@{r}"
                cols[r].append(lane)
                chain.append(lane)
        links.append((chain + [b], lab))
    n, gap, pad = max(len(c) for c in cols), 46, 14
    labels = any(lab for _, lab in links)
    side = max([40] + [width(lab, 15) + 24 for c, lab in links if (c[0], c[-1]) in back]) if back else 0     # room for the returning arrow
    if tall:
        bw = min(230, (canvas - pad * 2 - (n - 1) * 16 - side) / n)
    else:
        gap = max(gap, max([width(lab, 15) + 40 for _, lab in links]) if labels else 0)
        bw = (canvas - pad * 2 - gap * (len(cols) - 1)) / len(cols)
    if bw < 92:
        return None
    bw = min(bw, 230)
    cut = {i: (wrap(p["name"], 17, bw - 20), wrap(p.get("does") if spec.get("level", "new") == "new" else "", 15, bw - 18)) for i, p in P.items()}
    bh = max(22 * len(a) + 18 * len(b) for a, b in cut.values()) + 22
    for r in range(1, len(cols)):                 # order boxes by where their arrows come from
        key = {c: [cols[r - 1].index(ch[ch.index(c) - 1]) for ch, _ in links if c in ch[1:] and ch[ch.index(c) - 1] in cols[r - 1]] for c in cols[r]}
        cols[r].sort(key=lambda c: sum(key[c]) / len(key[c]) if key[c] else 0)
    step = (bw + 16, bh + (gap if not labels else 54)) if tall else (bw + gap, bh + 22)
    at = {}
    for r, c in enumerate(cols):
        for j, i in enumerate(c):
            off = j - (len(c) - 1) / 2
            at[i] = ((canvas - side) / 2 + off * step[0], pad + bh / 2 + r * step[1]) if tall else (pad + bw / 2 + r * step[0], pad + bh / 2 + ((n - 1) / 2 + off) * step[1])
    used = (max(x for x, _ in at.values()) + bw / 2 + pad) if not tall else canvas
    dx = (canvas - used) / 2
    at = {i: (x + dx, y) for i, (x, y) in at.items()}
    H = max(y for _, y in at.values()) + bh / 2 + pad + (0 if tall else 34 * bool(back))
    hw, hh = bw / 2, bh / 2

    def bend(pts):
        d = "M%.1f %.1f" % pts[0]
        for p, q, r in zip(pts, pts[1:], pts[2:]):
            t = lambda a: min(9, (abs(a[0] - q[0]) + abs(a[1] - q[1])) / 2)
            m = lambda a: tuple(q[k] + (a[k] - q[k]) / (abs(a[0] - q[0]) + abs(a[1] - q[1]) or 1) * t(a) for k in (0, 1))
            d += "L%.1f %.1fQ%.1f %.1f %.1f %.1f" % (*m(p), *q, *m(r))
        return d + "L%.1f %.1f" % pts[-1]
    arrows, notes = "", ""
    many = {i: [sum(ch[e] == i for ch, _ in links) for e in (0, -1)] for i in P}
    for chain, lab in links:
        a, b = chain[0], chain[-1]
        (ax, ay), (bx, by), lw = at[a], at[b], width(lab, 15)
        early = many[b][1] > 1 and many[a][0] < 2          # several arrows meet at b: name this one where it leaves a
        if (a, b) in back:
            if tall:
                lane = canvas - pad - 4
                pts = [(ax + hw, ay), (lane, ay), (lane, by), (bx + hw + 10, by)]
                mark = min(lane, canvas - lw / 2 - 2), (ay + by) / 2
                arrow_bg = f'<rect x="{mark[0] - lw / 2 - 4:.1f}" y="{mark[1] - 12:.1f}" width="{lw + 8:.1f}" height="24" class="f-0"/>'
            else:
                lane = H - pad
                pts = [(ax, ay + hh), (ax, lane), (bx, lane), (bx, by + hh + 10)]
                mark = (ax + bx) / 2, lane - 12
        else:
            pts = [(ax, ay + hh)] if tall else [(ax + hw, ay)]
            for u, v in zip(chain, chain[1:]):
                (ux, uy), (vx, vy) = at[u], at[v]
                last = v == b
                if tall:
                    my = vy - hh - (step[1] - bh) / 2
                    pts += [(ux, my), (vx, my)] if abs(ux - vx) > 1 else []
                    pts.append((vx, vy - hh - 10 if last else vy))
                else:
                    mx = vx - hw - (gap / 2 if not lab else 20 if early else gap - 12)
                    pts += [(mx, uy), (mx, vy)] if abs(uy - vy) > 1 else []
                    pts.append((vx - hw - 10 if last else vx, vy))
            if tall:
                mark = (ax + lw / 2 + 7, ay + hh + 13) if early else (bx + lw / 2 + 7, by - hh - 15)
            else:
                mark = (ax + hw + lw / 2 + 5, ay - 12) if early else (bx - hw - lw / 2 - 13, by - 12)
        (px, py), (qx, qy) = pts[-2:]
        head = (f"{qx - 6},{qy} {qx + 6},{qy} {qx},{qy + 10 * (1 if qy > py else -1)}" if abs(qx - px) < .5 else f"{qx},{qy - 6} {qx},{qy + 6} {qx + 10 * (1 if qx > px else -1)},{qy}")
        arrows += f'<path d="{bend(pts)}" class="l-m" stroke-width="2"/><polygon points="{head}" class="f-m"/>'
        if lab:
            notes += (arrow_bg if tall and (a, b) in back else "") + text(mark[0], mark[1] + 5, lab, 15)
    boxes = ""
    for i, p in P.items():
        (x, y), (name, does), tone = at[i], cut[i], p.get("tone", "m")
        top = y - (22 * len(name) + 18 * len(does)) / 2
        boxes += f'<g data-p="{esc(i)}"><rect x="{x - hw:.1f}" y="{y - hh:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="10" class="f-0"/><rect x="{x - hw:.1f}" y="{y - hh:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="10" class="f-{tone}" fill-opacity=".1"/><rect x="{x - hw:.1f}" y="{y - hh:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="10" class="l-{tone}" stroke-width="2"/>'
        boxes += "".join(text(x, top + 17 + 22 * j, t, 17, "", True) for j, t in enumerate(name)) + "".join(text(x, top + 22 * len(name) + 14 + 18 * j, t, 15, "ds") for j, t in enumerate(does)) + "</g>"
    return f'<svg class="{"sm" if canvas < W else "lg"}" viewBox="0 0 {canvas} {H:.0f}" role="img" aria-label="{esc(spec["alt"])}">{arrows}{boxes}{notes}</svg>'


def validate(spec):
    """Facts the code can check without drawing. Returns a list of problems."""
    bad = []
    if spec.get("kind") not in ("parts", "flow"):
        bad.append("kind must be parts or flow")
    for k in ("alt", "source"):
        if not spec.get(k):
            bad.append(f"`{k}` is missing ({'one sentence a blind reader can use' if k == 'alt' else 'where these facts come from: page, slide or URL'})")
    P = spec.get("parts") or []
    ids = [p.get("id") for p in P]
    if len(P) < 2:
        bad.append("needs at least 2 parts")
    if len(set(ids)) != len(ids) or not all(re.fullmatch(r"\w+", str(i)) for i in ids):
        bad.append("every part needs its own id (letters, digits, _)")
    for p in P:
        if not p.get("name"):
            bad.append(f"part {p.get('id')}: no name")
        if spec.get("kind") == "parts" and not (p.get("draw") or p.get("blocks")):
            bad.append(f"part {p.get('id')}: nothing drawn (draw or blocks). Every named part must be visible from the start")
        if re.search(r"#[0-9a-fA-F]{3,6}\b|rgb\(", p.get("draw") or ""):
            bad.append(f"part {p.get('id')}: fixed colour in draw. Use the classes f-a f-b f-n f-m f-s f-0 (fill) and l-a ... (line)")
    for j in spec.get("joins") or []:
        for i in j[:2]:
            if i not in ids:
                bad.append(f"join {j[:2]}: no part {i!r}")
    if spec.get("kind") == "flow" and not spec.get("joins"):
        bad.append("a flow needs joins: [[from, to, optional label], ...]")
    loose = set(ids) - {i for j in spec.get("joins") or [] for i in j[:2]}
    if spec.get("joins") and loose:
        bad.append(f"not joined to anything: {', '.join(map(str, sorted(loose)))}")
    if spec.get("level", "new") not in ("new", "some", "recall"):
        bad.append("level must be new, some or recall")
    return bad


def load(fig, base="."):
    """A spec, or the path of a JSON file that holds one (so several steps can share a figure)."""
    if isinstance(fig, dict):
        return fig
    with open(os.path.join(base, fig), encoding="utf-8") as f:
        return json.load(f)


def render(spec):
    """Spec -> HTML of the figure (needs CSS and the --g-* tokens on the page)."""
    bad = validate(spec)
    if bad:
        raise SpecError("; ".join(bad))
    if spec["kind"] == "parts":
        body = parts_svg(spec)
    else:
        big = flow_svg(spec, False, W) or flow_svg(spec, True, W)
        small = flow_svg(spec, True, 380)
        if not small:
            raise SpecError("too many boxes side by side: split the flow or join them one after another")
        body = big + small
    key = "".join(f'<span><i class="f-{esc(t)}"></i>{esc(s)}</span>' for t, s in (spec.get("key") or {}).items())
    return f'<div class="vf{" rc" if spec.get("level") == "recall" else ""}">{body}{f"<div class=key>{key}</div>" if key else ""}</div>'


def page(spec, fragment):
    return f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{esc(spec.get("title") or spec["alt"])}</title><style>{TOKENS}\nbody{{margin:0 auto;max-width:980px;padding:24px;background:var(--g-halo);color:var(--g-ink);font:17px/1.5 system-ui,sans-serif}}\n{CSS}</style><script>document.documentElement.dataset.mode=matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light"</script>' + (f'<h1>{esc(spec["title"])}</h1>' if spec.get("title") else "") + fragment + "</html>\n"


def main():
    args = sys.argv[1:]
    if not args or args[0].startswith("-"):
        sys.exit(__doc__)
    spec = load(args[0])
    try:
        doc = page(spec, render(spec))
    except SpecError as e:
        sys.exit("figure not drawn: " + str(e).replace("; ", "\n  "))
    out = args[args.index("-o") + 1] if "-o" in args else os.path.splitext(args[0])[0] + ".html"
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write(doc)
    print("drawn", out)
    if "--no-check" not in args:
        import check
        bad = check.check_figure(out, spec)
        print("check: " + ("OK" if not bad else f"{len(bad)} problem(s)"))
        for b in bad:
            print("  " + b)
        sys.exit(1 if bad else 0)


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    main()
