#!/usr/bin/env python3
"""Look at drawings the way a reader does: open them in a real browser and measure.

usage: python check.py figure.svg|figure.html|game.html ... [--width 800]

For every <svg>, in light and in dark: text cut off by the edge, text on top of text, a line running through text,
text too small at the shown width (under 12 px), low contrast (text 4.5:1, large text 3:1), and the same id used twice.
In a built game every screen is opened first, so drawings inside steps are checked too. Exit code 1 if anything is wrong.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import browser

MEASURE = r"""(()=>{
const out=[],rgb=c=>{const m=String(c).match(/[\d.]+/g);return m?m.map(Number):[0,0,0,0]};
const lum=c=>{const f=c.slice(0,3).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*f[0]+.7152*f[1]+.0722*f[2]};
const ratio=(a,b)=>{const x=lum(a)+.05,y=lum(b)+.05;return x>y?x/y:y/x};
const over=(top,a,base)=>top.slice(0,3).map((v,i)=>v*a+base[i]*(1-a));
const seen=e=>{const s=getComputedStyle(e);if(s.visibility==='hidden')return false;for(let n=e;n&&n.nodeType===1;n=n.parentElement)if(getComputedStyle(n).display==='none'||+getComputedStyle(n).opacity<.35)return false;return true};
function page(e){for(let n=e.parentElement;n;n=n.parentElement){const c=rgb(getComputedStyle(n).backgroundColor);if(c.length<4||c[3]>.9)return c}return [255,255,255]}
document.querySelectorAll('svg').forEach((svg,k)=>{
  if(svg.parentElement.closest('svg')||svg.matches('.ic')||!svg.querySelector('text')||!seen(svg))return;
  svg.scrollIntoView({block:'center'});
  const box=(svg.closest('.crop')||svg).getBoundingClientRect();if(box.width<60)return;
  const tag='drawing '+(k+1)+(svg.getAttribute('aria-label')?' ('+svg.getAttribute('aria-label').slice(0,40)+')':'');
  const bad=(kind,t)=>out.push(tag+': '+kind+(t?' "'+t.textContent.trim().slice(0,36)+'"':''));
  const own=getComputedStyle(svg).backgroundColor,base=rgb(own).length<4||rgb(own)[3]>.9?rgb(own):page(svg);
  const texts=[...svg.querySelectorAll('text')].filter(t=>t.textContent.trim()&&seen(t));
  const shapes=[...svg.querySelectorAll('rect,circle,ellipse,path,polygon')].filter(e=>!e.closest('defs,marker,clipPath,pattern,mask')&&seen(e));
  const scale=svg.getBoundingClientRect().width/(svg.viewBox.baseVal.width||box.width);
  const boxes=texts.map(t=>t.getBoundingClientRect());
  texts.forEach((t,i)=>{
    const b=boxes[i],s=getComputedStyle(t),px=parseFloat(s.fontSize)*scale,cx=(b.left+b.right)/2,cy=(b.top+b.bottom)/2;
    if(b.left<box.left-1||b.right>box.right+1||b.top<box.top-2||b.bottom>box.bottom+2)bad('text is cut off at the edge',t);
    if(px<11.8)bad('text is only '+px.toFixed(1)+' px',t);
    const turned=/rotate/.test(t.getAttribute('transform')||'');
    if(!turned)for(let j=0;j<i;j++){const a=boxes[j],w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
      if(w>3&&h>Math.min(a.height,b.height)*.35&&t.textContent!==texts[j].textContent)bad('text sits on "'+texts[j].textContent.trim().slice(0,24)+'"',t)}
    let bg=base.slice(0,3),unknown=false;
    shapes.forEach(e=>{if(e.compareDocumentPosition(t)&2)return;   /* drawn after the text */
      const c=getComputedStyle(e),a=+c.fillOpacity*+c.opacity;if(c.fill==='none'||!a)return;
      const p=new DOMPoint(cx,cy).matrixTransform(e.getScreenCTM().inverse());if(!e.isPointInFill(p))return;
      if(c.fill.startsWith('url'))unknown=true;else{const f=rgb(c.fill);bg=over(f,a*(f.length>3?f[3]:1),bg);unknown=false}});
    const ink=rgb(s.fill),need=px>=24||px>=18.6&&+s.fontWeight>=700?3:4.5,halo=s.stroke!=='none'&&s.paintOrder.startsWith('stroke');
    if(!unknown&&!s.fill.startsWith('url')){const r=ratio(over(ink,ink.length>3?ink[3]:1,bg),halo?rgb(s.stroke):bg);if(r<need-.05)bad('low contrast '+r.toFixed(1)+':1',t)}
    if(!halo)svg.querySelectorAll('line,polyline').forEach(l=>{if(!seen(l)||l.closest('defs,marker,[clip-path]')||getComputedStyle(l).stroke==='none'||+getComputedStyle(l).strokeWidth.replace('px','')*scale<1)return;
      const n=l.getTotalLength(),m=l.getScreenCTM();let hit=0;for(let d=0;d<=n;d+=3){const q=l.getPointAtLength(d).matrixTransform(m);if(q.x>b.left+3&&q.x<b.right-3&&q.y>b.top+b.height*.3&&q.y<b.bottom-b.height*.3)hit++}
      if(hit>1&&!(l.compareDocumentPosition(t)&4&&cover(t,l)))bad('a line runs through',t)});
    function cover(t,l){return shapes.some(e=>(e.compareDocumentPosition(l)&2)&&(e.compareDocumentPosition(t)&4)&&getComputedStyle(e).fill!=='none'&&e.isPointInFill(new DOMPoint(cx,cy).matrixTransform(e.getScreenCTM().inverse())))}
  });
  const ids={};svg.querySelectorAll('[id]').forEach(e=>{if(ids[e.id])bad('id used twice: '+e.id);ids[e.id]=1});
});
return [...new Set(out)]})()"""


JOINS = r"""(joins=>{
const svg=document.querySelector('.vf svg'),pts={},geo=id=>[...svg.querySelectorAll('[data-p="'+id+'"] *')].filter(e=>e.getTotalLength);
const sample=id=>pts[id]=pts[id]||geo(id).flatMap(e=>{const n=e.getTotalLength(),m=e.getScreenCTM(),k=Math.min(400,Math.max(4,n/2)),o=[];for(let i=0;i<=k;i++)o.push(e.getPointAtLength(n*i/k).matrixTransform(m));return o});
const inside=(p,id)=>geo(id).some(e=>getComputedStyle(e).fill!=='none'&&e.isPointInFill(p.matrixTransform(e.getScreenCTM().inverse())));
return joins.filter(([a,b])=>{const A=sample(a),B=sample(b);let d=1e9;for(const p of A)for(const q of B)d=Math.min(d,Math.hypot(p.x-q.x,p.y-q.y));return d>4&&!A.some(p=>inside(p,b))&&!B.some(p=>inside(p,a))}).map(j=>j[0]+' does not touch '+j[1]);
})"""


def check_figure(path, spec=None):
    """A page made by figure.py, at laptop and phone width, light and dark; for a parts figure also that joined parts touch."""
    out = []
    with browser.Page(1000, 900) as p:
        for w in (1000, 390):
            p.resize(w, 900)
            for night in (False, True):
                p.scheme(night)
                p.go(browser.file_url(path))
                out += [f"{w} px {'dark ' if night else 'light'} {x}" for x in check_page(p)]
                if w == 1000 and not night and spec and spec["kind"] == "parts":
                    out += p.js(f"{JOINS}({json.dumps(spec.get('joins') or [])})")
    return out


def check_page(page):
    """Problems of every drawing on the open page."""
    return page.js(MEASURE)


def check_svg(svgs, css="", width=800, dark=(False, True)):
    """svgs: list of SVG strings. css: the colour tokens they use. Returns a list of problems."""
    import tempfile
    html = "<!doctype html><meta charset=utf-8><style>body{margin:20px;background:#fff;color-scheme:light}svg{display:block;width:%dpx;height:auto;margin:30px 0}%s</style>" % (width, css)
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, "fig.html")
        with open(path, "w", encoding="utf-8") as f:
            f.write(html + "\n".join(svgs))
        out = []
        with browser.Page(width + 40, 900) as p:
            for night in dark:
                p.go(browser.file_url(path))
                p.js(f"document.documentElement.dataset.mode='{'dark' if night else 'light'}'")
                out += [f"{'dark ' if night else 'light'} {x}" for x in check_page(p)]
        return out


def check_game(path, width=1280):
    """Every screen of a built game, light and dark."""
    out = []
    with browser.Page(width, 900) as p:
        for night in (False, True):
            p.scheme(night)
            p.go(browser.file_url(path) + "#map")
            for s in p.js("__COURSE.quests.flatMap((q,i)=>q.steps.map((s,j)=>/<svg|\"(graph|lab)\"/.test(JSON.stringify(s))?'q'+(i+1)+'/'+(j+1):0)).filter(Boolean)"):
                p.go(f"{browser.file_url(path)}?reveal#{s}")
                out += [f"{'dark ' if night else 'light'} {s}: {x}" for x in check_page(p)]
    return out


def main():
    sys.stdout.reconfigure(errors="replace")
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    width = int(sys.argv[sys.argv.index("--width") + 1]) if "--width" in sys.argv else 800
    args = [a for a in args if a != str(width)]
    if not args:
        sys.exit(__doc__)
    n = 0
    for a in args:
        with open(a, encoding="utf-8") as f:
            text = f.read()
        bad = check_game(a) if "window.__COURSE" in text else check_svg([text], width=width)
        n += len(bad)
        print(f"{a}: {'OK' if not bad else str(len(bad)) + ' problem(s)'}")
        for b in bad:
            print("  " + b)
    sys.exit(1 if n else 0)


if __name__ == "__main__":
    main()
