#!/usr/bin/env python3
"""Phone test: opens every screen of a built game in an emulated phone and reports screens wider than the screen
(the sideways-scroll / zoomed-out bug).

usage: python mobile_test.py game.html [--w 390] [--h 844] [--shots out_dir] [--only q2/3,map] [--dark]
390 = iPhone 14/15, 360 = common Android, 320 = iPhone SE. This is emulation, not a real device."""
import argparse
import os
import sys

import visual  # noqa: F401
import browser

WIDE = """(()=>{const vw=document.documentElement.clientWidth,sw=Math.max(document.documentElement.scrollWidth,document.body.scrollWidth),off=[];
 document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect();
  if(r.width>0&&(r.right>vw+1||r.left<-1)&&getComputedStyle(e).position!=='fixed'&&!e.closest('svg')&&off.length<4)
   off.push(e.tagName.toLowerCase()+'.'+e.className+' '+Math.round(r.left)+'..'+Math.round(r.right))});
 return {vw,sw,off}})()"""


def screens(page, url):
    """Hash of every screen: the map, then each step of each quest."""
    page.go(url + "#map")
    return ["map"] + page.js("window.__COURSE.quests.flatMap((q,i)=>q.steps.map((s,j)=>'q'+(i+1)+'/'+(j+1)))")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("game")
    ap.add_argument("--w", type=int, default=390)
    ap.add_argument("--h", type=int, default=844)
    ap.add_argument("--shots")
    ap.add_argument("--only")
    ap.add_argument("--dark", action="store_true")
    a = ap.parse_args()
    url, bad = browser.file_url(a.game) + "?reveal", []
    with browser.Page(a.w, a.h, mobile=True, scale=3, dark=a.dark) as p:
        plan = [t for t in screens(p, url) if not a.only or t in a.only.split(",")]
        for t in plan:
            p.go(f"{url}#{t}")
            r = p.js(WIDE)
            if r["sw"] > r["vw"] + 1:
                bad.append((t, r))
            if a.shots:
                p.shot(os.path.join(a.shots, t.replace("/", "_") + ".png"))
    worst = max((r["sw"] - r["vw"] for _, r in bad), default=0)
    print(f"viewport {a.w}x{a.h}: {len(plan)} screens checked, {len(bad)} with horizontal overflow, worst +{worst}px")
    for t, r in bad[:25]:
        print(" ", t, r)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
