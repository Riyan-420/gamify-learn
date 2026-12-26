#!/usr/bin/env python3
"""Behaviour test for a built gamify-learn game: resume, back-navigation, swipe safety, paper.

usage: python behaviour_test.py game.html [--w 390] [--h 844]
Drives headless Chrome over the DevTools protocol with real touch events and checks:
  1. the place in a quest is saved and Continue / Restart appear on the map
  2. Continue opens the quest where you left it
  3. Back takes away one piece; Prev page shows the whole page (nothing to re-reveal) and does not gate Next again
  4. a deliberate horizontal swipe changes the screen; a pinch, a swipe on a code block, a zoomed-in swipe,
     a diagonal swipe and a swipe from the screen edge do NOT
  5. the screen is black whatever the system prefers
Needs Chrome, Chromium or Edge."""
import argparse
import json
import sys
import time

import visual  # noqa: F401
import browser

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("game")
ap.add_argument("--w", type=int, default=390)
ap.add_argument("--h", type=int, default=844)
args = ap.parse_args()
fails, passes = [], 0


def ok(cond, msg):
    global passes
    if cond:
        passes += 1
        print("  ok  ", msg)
    else:
        fails.append(msg)
        print("  FAIL", msg)


with browser.Page(args.w, args.h, mobile=True, scale=2) as page:
    cmd, js, url = page.cmd, page.js, browser.file_url(args.game)

    def load(hash_=""):
        page.go(url + hash_)

    def step():
        return js("(location.hash.match(/#q(\\d+)\\/(\\d+)/)||[]).slice(1).join('/')")

    def press(key="ArrowRight", n=1):
        for _ in range(n):
            js("document.dispatchEvent(new KeyboardEvent('keydown',{key:%s,bubbles:true}))" % json.dumps(key))
            time.sleep(0.08)

    def touch(kind, points):
        cmd("Input.dispatchTouchEvent", type=kind, touchPoints=points)

    def swipe(x0, y0, x1, y1, steps=6, ms=0.01):
        touch("touchStart", [{"x": x0, "y": y0, "id": 1}])
        for i in range(1, steps + 1):
            touch("touchMove", [{"x": x0 + (x1 - x0) * i / steps, "y": y0 + (y1 - y0) * i / steps, "id": 1}])
            time.sleep(ms)
        touch("touchEnd", [])
        time.sleep(0.15)

    def pinch():
        a0, b0 = {"x": 150, "y": 400, "id": 1}, {"x": 240, "y": 400, "id": 2}
        touch("touchStart", [a0])
        touch("touchStart", [a0, b0])
        for i in range(1, 6):
            touch("touchMove", [{"x": 150 - 12 * i, "y": 400, "id": 1}, {"x": 240 + 12 * i, "y": 400, "id": 2}])
        touch("touchEnd", [{"x": 90, "y": 400, "id": 1}])          # one finger lifts first
        touch("touchEnd", [])
        time.sleep(0.15)

    print("1. resume")
    load("")
    js("localStorage.clear()")
    load("#q1/1")
    press("ArrowRight", 6)
    s1 = step()
    ok(s1 and s1.split("/")[1] != "1", f"moved forward ({s1})")
    saved = js("Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('gamify_learn_'))))).length>0")
    load("")                                           # reopen the file: no hash
    title = js("document.querySelector('#app [data-a=nq]')?.textContent||''")
    ok(title.startswith("Continue at step"), f"the map offers a resume button ('{title.strip()[:40]}')")
    js("document.querySelector('#app [data-a=nq]').click()")
    time.sleep(0.3)
    ok(step() == s1, f"Continue returns to the same screen ({step()} vs {s1})")
    load("#map")
    btns = js("[...document.querySelectorAll('.qr')[0].querySelectorAll('[data-go]')].map(b=>b.textContent.trim())")
    ok(btns and btns[0] == "Restart" and btns[-1].startswith("Step "), f"the quest row shows Restart and its step ({btns})")
    js("document.querySelectorAll('.qr')[0].querySelector('[data-go]').click()")
    time.sleep(0.3)
    ok(step().endswith("/1"), f"Restart goes to step 1 ({step()})")

    print("2. back and previous page")
    load("")
    js("localStorage.clear()")              # section 1 saved progress, which would pre-reveal screens
    load("#q1/1")
    press("ArrowRight", 2)                              # past mission (+ warm-up on later quests)
    # find a step with several reveals by walking forward until one has .rv elements
    found = None
    for _ in range(14):
        n = js("document.querySelectorAll('#body .rv').length")
        if n and n >= 3:
            found = n
            break
        press("ArrowRight")
    ok(found, f"found a screen with {found} reveals")
    here = step()
    on0 = js("document.querySelectorAll('#body .rv.on').length")
    press("ArrowRight", 1)
    on1 = js("document.querySelectorAll('#body .rv.on').length")
    ok(on1 == on0 + 1, f"one press reveals one piece ({on0} -> {on1})")
    press("ArrowRight", found)                         # reveal the rest, then leave
    press("ArrowRight")
    ok(step() != here, "moved to the next screen")
    press("PageUp")
    ok(step() == here, f"Prev page returns to the screen ({step()})")
    total = js("document.querySelectorAll('#body .rv').length")
    shown = js("document.querySelectorAll('#body .rv.on').length")
    ok(total == shown, f"Prev page shows the whole page at once ({shown}/{total})")
    nxt = js("document.querySelector('[data-n=next]').textContent.trim()")
    ok(nxt in ("Next", "Map"), f"nothing left to reveal ('{nxt}')")
    press("ArrowLeft")
    ok(step() == here and js("document.querySelectorAll('#body .rv.on').length") == total - 1, "Back takes away one piece")

    print("3. swipe safety (touch)")
    load("#q1/3")
    base = step()
    swipe(300, 420, 120, 424)                           # clear left swipe -> next
    ok(step() != base, f"deliberate swipe changes the screen ({base} -> {step()})")
    base = step()
    pinch()
    ok(step() == base, "pinch does not change the screen")
    swipe(300, 300, 190, 330)                           # short and diagonal
    ok(step() == base, "short diagonal drag does not change the screen")
    swipe(380, 420, 150, 424)                           # starts at the edge
    ok(step() == base, "swipe from the screen edge is ignored")
    swipe(300, 300, 120, 540)                           # mostly vertical (scroll)
    ok(step() == base, "vertical scroll does not change the screen")
    # sideways-scrolling block: inject a wide code block and swipe on it
    js("""(()=>{const pre=document.createElement('pre');pre.className='codeblock';pre.id='tcode';
      pre.innerHTML='<code>'+'x'.repeat(400)+'</code>';document.querySelector('#body').prepend(pre)})()""")
    r = js("(()=>{const r=document.getElementById('tcode').getBoundingClientRect();return [r.left+60,r.top+10]})()")
    swipe(r[0] + 150, r[1], r[0] - 50, r[1] + 2)
    ok(step() == base, "swipe on a wide code block scrolls the block, not the page")
    js("document.getElementById('tcode').remove()")
    # zoomed in: fake the visual viewport scale
    js("Object.defineProperty(window.visualViewport,'scale',{configurable:true,get:()=>2})")
    swipe(300, 420, 120, 424)
    ok(step() == base, "swipe while zoomed in is ignored")
    js("delete window.visualViewport.scale")
    # setting off
    js("""(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('gamify_learn_')&&k!=='gamify_learn_mode');const s=JSON.parse(localStorage.getItem(k));s.swipe=false;localStorage.setItem(k,JSON.stringify(s))})()""")
    load("#q1/3")
    base = step()
    swipe(300, 420, 120, 424)
    ok(step() == base, "swipe does nothing when switched off in Menu")
    print("4. one look")
    for dark in (False, True):
        page.scheme(dark)
        load("#q1/2")
        ok(js("getComputedStyle(document.documentElement).backgroundColor") == "rgb(0, 0, 0)" or js("getComputedStyle(document.body).backgroundColor") == "rgb(0, 0, 0)",
           f"black page when the system prefers {'dark' if dark else 'light'}")

print(f"\n{passes} passed, {len(fails)} failed")
if fails:
    for f in fails:
        print("  -", f)
    sys.exit(1)
