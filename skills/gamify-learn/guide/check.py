#!/usr/bin/env python3
"""Check built study guides in a real browser (needs playwright, pillow and Chrome).
usage: python check.py OUTDIR page.html [more.html ...] [--only wide,lap,ph]
Looks at laptop, small laptop and phone, light and dark: sideways scroll, cut or wrapped text, contrast, small text, half-empty boxes, script errors.
Then presses every control. Saves contact sheets (sheet_*.png) and full-screen figures (fig_*.png) in OUTDIR. Ends with PASS or the list of problems."""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from checks_js import CONTRAST, CUT, WRAP, SMALL, ROWS, OVER

DEV = {'wide': (1900, 905), 'lap': (1366, 768), 'ph': (390, 844)}
SIDE = 'document.documentElement.scrollWidth-innerWidth'
BAD = []


def sheet(files, dev, name):
    w, h = DEV[dev]
    c, s, per = (10, .55, 30) if dev == 'ph' else (3, .5, 9)
    W, H = int(w * s), int(h * s)
    for a in range(0, len(files), per):
        g = files[a:a + per]
        o = Image.new('RGB', (c * (W + 8), ((len(g) + c - 1) // c) * (H + 8)), (120, 120, 120))
        for i, f in enumerate(g):
            o.paste(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS), ((i % c) * (W + 8), (i // c) * (H + 8)))
        o.save(f'{name}_{a // per}.png')
    for f in files:
        os.unlink(f)


async def layout(br, out, f, dev, th):
    w, h = DEV[dev]
    tag = f'{f.stem} {dev} {th}'
    pg = await br.new_page(viewport={'width': w, 'height': h})
    er = []
    pg.on('pageerror', lambda e: er.append(str(e)[:160]))
    pg.on('console', lambda m: er.append(m.text[:140]) if m.type == 'error' else None)
    await pg.goto(f.as_uri() + f'?theme={th}')
    await pg.evaluate('document.fonts.ready.then(()=>1)')
    await pg.wait_for_timeout(500)
    H = await pg.evaluate('document.documentElement.scrollHeight')
    ov, low = await pg.evaluate(SIDE), await pg.evaluate(CONTRAST)
    if ov > 0: BAD.append(f'{tag}: the page scrolls sideways by {ov}px')
    if low: BAD.append(f'{tag}: low contrast {low}')
    if er: BAD.append(f'{tag}: script errors {er}')
    over = await pg.evaluate(OVER)
    if over: BAD.append(f'{tag}: {over}')
    empty = await pg.evaluate("[...document.querySelectorAll('.figx')].filter(x=>!x.children.length||x.getBoundingClientRect().height<60).map(x=>x.dataset.fig)")
    if empty: BAD.append(f'{tag}: empty figures {empty}')
    if th == 'light':
        print(f'{tag}: {H / h:.1f} screens | cut {await pg.evaluate(CUT)} | wrapped headings {await pg.evaluate(WRAP)} | half-empty {await pg.evaluate(ROWS)} | smallest text {(await pg.evaluate(SMALL))[:4]}')
    im = []
    for n, y in enumerate([*range(0, H - h, h - 62), H - h]):
        await pg.evaluate(f"scrollTo({{top:{y},behavior:'instant'}})")
        await pg.wait_for_timeout(200)
        p = out / f'tmp_{f.stem}_{dev}_{th}_{n}.png'
        await pg.screenshot(path=p)
        im.append(p)
    await pg.close()
    sheet(im, dev, str(out / f'sheet_{f.stem}_{dev}_{th}'))


async def press(br, out, f, dev):
    w, h = DEV[dev]
    tag = f'{f.stem} {dev}'
    pg = await br.new_page(viewport={'width': w, 'height': h})
    er = []
    pg.on('pageerror', lambda e: er.append(str(e)[:160]))
    await pg.goto(f.as_uri() + '?theme=light')
    await pg.wait_for_timeout(400)
    n = 0
    for sec in await pg.query_selector_all('section:has(.stage)'):
        i = await sec.get_attribute('id')
        await pg.evaluate(f"document.getElementById('{i}').scrollIntoView({{behavior:'instant'}})")
        await pg.wait_for_timeout(120)
        n += await pg.evaluate("""i=>{const s=document.querySelector('#'+i+' .stage');let n=0;
          s.querySelectorAll('.figx [role=button],.figx button,button:not(.fsb):not(.tuck)').forEach(b=>{b.dispatchEvent(new MouseEvent('click',{bubbles:true}));n++});
          s.querySelectorAll('input[type=range]').forEach(r=>{for(const v of [r.min,r.max,(+r.min+ +r.max)/2]){r.value=v;r.dispatchEvent(new Event('input',{bubbles:true}));n++}});return n}""", i)
        await pg.evaluate(f"document.querySelector('#{i} .fsb').click()")
        try: await pg.wait_for_selector('.stage.fs', timeout=5000)
        except Exception: pass
        await pg.wait_for_timeout(450)
        r = await pg.evaluate("""()=>{const s=document.querySelector('.stage.fs');if(!s)return ['full screen did not open'];const o=[];
          const f=s.querySelector('.figx').getBoundingClientRect();if(f.bottom>innerHeight+1)o.push('figure runs off the screen');
          const v=s.querySelector('.figx svg');const b=v?v.getBoundingClientRect():f;[...s.children].filter(x=>!x.matches('.figx,.tuck')).forEach(x=>{const r=x.getBoundingClientRect();if(r.height&&r.top<b.bottom-6&&r.bottom>b.top)o.push('figure overlaps '+(x.className||x.tagName))});return o}""")
        if r: BAD.append(f'{tag} {i} full screen: {r}')
        await pg.screenshot(path=out / f'fig_{f.stem}_{dev}_{i}.png')
        await pg.keyboard.press('Escape')
        await pg.wait_for_timeout(400)
        if await pg.query_selector('.stage.fs'): BAD.append(f'{tag} {i}: Esc does not close full screen')
    if await pg.query_selector('.stage .tuck'):
        await pg.evaluate("document.querySelector('.stage .tuck').click()"); await pg.wait_for_timeout(400)
        if not await pg.evaluate("document.documentElement.classList.contains('shut')"): BAD.append(f'{tag}: the diagram does not hide')
        await pg.evaluate("document.querySelector('.mark').click()"); await pg.wait_for_timeout(400)
        if await pg.evaluate("document.documentElement.classList.contains('shut')"): BAD.append(f'{tag}: the diagram does not come back')
    r = await pg.evaluate("""()=>{const o=[];document.querySelectorAll('.mcq').forEach((q,i)=>{const b=q.querySelectorAll('.ops button');if(b.length!==4)o.push('question '+(i+1)+' has '+b.length+' options');b[+q.dataset.ok].click();
      if(q.querySelector('.why').hidden)o.push('question '+(i+1)+' shows no explanation')});document.querySelectorAll('details').forEach(d=>d.open=true);return o}""")
    await pg.wait_for_timeout(300)
    if r: BAD.append(f'{tag}: {r}')
    ov = await pg.evaluate(SIDE)
    if ov > 0: BAD.append(f'{tag}: sideways scroll of {ov}px after opening the solutions')
    if er: BAD.append(f'{tag}: script errors {er}')
    print(f'{tag}: {n} controls pressed')
    await pg.close()


async def main():
    a = sys.argv[1:]
    only = 'wide,lap,ph'
    if '--only' in a:
        k = a.index('--only'); only = a[k + 1]; del a[k:k + 2]
    out = pathlib.Path(a[0]).resolve(); out.mkdir(parents=True, exist_ok=True)
    files = [pathlib.Path(f).resolve() for f in a[1:]]
    devs = [d for d in DEV if d in only.split(',')]
    async with async_playwright() as p:
        br = await p.chromium.launch(channel='chrome')
        lim = asyncio.Semaphore(6)
        async def go(c):
            async with lim: await c
        await asyncio.gather(*[go(layout(br, out, f, d, t)) for f in files for d in devs for t in ('dark', 'light')], *[go(press(br, out, f, d)) for f in files for d in devs])
        await br.close()
    print('PASS' if not BAD else 'PROBLEMS\n- ' + '\n- '.join(BAD))
    sys.exit(1 if BAD else 0)

asyncio.run(main())
