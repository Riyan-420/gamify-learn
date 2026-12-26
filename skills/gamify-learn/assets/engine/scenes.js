/* 2D moving explainers. A scene is data in, picture out: it computes every number itself from the spec, and each step is a pure function of
   u (0 to 1), so it can be played, scrubbed and replayed. Same player interface as sims.js: Sim.mount(el, spec, opt) -> {n,i,go,play,pause,resize,dispose}.
   Scene.add(type, {check(sp) -> '' or a message, build(sp, tall) -> {w, h, steps:[{text, sec, draw(g,u)}], knobs, result}}) */
window.Scene = (() => {
  const REG = {}, old = window.Sim;
  const H = {
    clamp: (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix: (a, b, t) => a + (b - a) * t, seg: (u, a, b) => Math.min(1, Math.max(0, (u - a) / (b - a))),
    ease: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out: t => 1 - Math.pow(1 - t, 3),
    /* number for people: at most d decimals, real minus sign, thin groups of thousands */
    nf: (v, d = 2) => { const s = Math.abs(+v).toFixed(d).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''), [a, b] = s.split('.'); return (v < 0 && +s !== 0 ? '−' : '') + a.replace(/\B(?=(\d{3})+$)/g, ',') + (b ? '.' + b : ''); },
    num: a => Array.isArray(a) && a.length > 0 && a.every(x => typeof x === 'number' && isFinite(x)),
    mat: a => Array.isArray(a) && a.length > 0 && a.every(r => H.num(r) && r.length === a[0].length)
  };
  const TONE = { blue: ['#5db8ff', '#1279d6', '#063a75'], deep: ['#1b466f', '#0c2947', '#05131f'], cyan: ['#d8f7ff', '#5fd2f6', '#27a3d3'], amber: ['#ffd9a3', '#e08a2c', '#7a3f08'], off: ['#1a2530', '#101820', '#080d12'], white: ['#ffffff', '#cfe8ff', '#7fb4e0'] };
  const INK = { blue: '#8fd0ff', deep: '#a9c4dd', cyan: '#a8ecff', amber: '#ffc48a', off: '#6f8598', white: '#ffffff' };

  /* drawing helper. All coordinates are in scene units (w by h of the build). Text is never smaller than 12 px on screen. */
  class Pen {
    constructor(x, k, log) { this.x = x; this.k = k; this.log = log; this.t = 0; }
    fs(size) { return Math.max(size * this.k, 12) / this.k; }
    rr(x, y, w, h, r) { const c = this.x; r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    /* metal tile. o: t text, tone, hot 0..1 (glow), a alpha, size, r radius */
    cell(x, y, w, h, o = {}) {
      const c = this.x, a = o.a === undefined ? 1 : o.a; if (a <= .01 || w <= 0 || h <= 0) return; const T = TONE[o.tone || 'deep'], g = c.createLinearGradient(x, y, x + w * .35, y + h);
      c.save(); c.globalAlpha *= a; g.addColorStop(0, T[0]); g.addColorStop(.22, T[1]); g.addColorStop(1, T[2]); if (o.hot) { c.shadowColor = INK[o.tone || 'blue']; c.shadowBlur = 26 * o.hot; }
      this.rr(x, y, w, h, o.r === undefined ? Math.min(w, h) * .16 : o.r); c.fillStyle = g; c.fill(); c.shadowBlur = 0; c.lineWidth = 1.2 / this.k; c.strokeStyle = o.hot ? 'rgba(234,248,255,' + (.35 + .6 * o.hot) + ')' : 'rgba(150,205,255,.2)'; c.stroke(); c.restore();
      if (o.t !== undefined && o.t !== '') this.text(x + w / 2, y + h / 2, o.t, { size: o.size || Math.min(h * .42, w * .34), a, color: o.tone === 'cyan' || o.tone === 'white' ? '#02101c' : o.tone === 'off' ? INK.off : '#ffffff', bold: 1, inside: 1 });
    }
    /* o: size, align 'c' 'l' 'r', tone or color, bold, a. Centred vertically on y. */
    text(x, y, s, o = {}) {
      const c = this.x, a = o.a === undefined ? 1 : o.a; if (a <= .01) return; const z = this.fs(o.size || 16); s = String(s);
      c.save(); c.globalAlpha *= a; c.font = `${o.bold ? 560 : 420} ${z}px Geologica, "Segoe UI", sans-serif`; c.textAlign = { c: 'center', l: 'left', r: 'right' }[String(o.align || 'c')[0]] || 'center'; c.textBaseline = 'middle'; c.fillStyle = o.color || INK[o.tone] || '#e6f3ff'; c.fillText(s, x, y); c.restore();
      if (this.log && a > .5) { const w = c.measureText(s).width || s.length * z * .55, x0 = x - ({ l: 0, r: w }[String(o.align || 'c')[0]] ?? w / 2); this.log.push({ s, x: x0, y: y - z * .5, w, h: z, inside: !!o.inside }); }
    }
    line(x1, y1, x2, y2, o = {}) { const c = this.x; c.save(); c.globalAlpha *= o.a === undefined ? 1 : o.a; c.strokeStyle = o.color || INK[o.tone || 'deep']; c.lineWidth = o.w || 2; c.lineCap = 'round'; if (o.dash) c.setLineDash(o.dash); if (o.hot) { c.shadowColor = INK[o.tone || 'blue']; c.shadowBlur = 16 * o.hot; } c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.restore(); }
    /* arrow that grows with o.u (0..1); o.bend lifts the middle */
    arrow(x1, y1, x2, y2, o = {}) {
      const u = o.u === undefined ? 1 : o.u; if (u <= .01) return; const b = o.bend || 0, mx = (x1 + x2) / 2 + (y2 - y1) * b, my = (y1 + y2) / 2 - (x2 - x1) * b, P = t => [(1 - t) * (1 - t) * x1 + 2 * t * (1 - t) * mx + t * t * x2, (1 - t) * (1 - t) * y1 + 2 * t * (1 - t) * my + t * t * y2], c = this.x;
      c.save(); c.globalAlpha *= o.a === undefined ? 1 : o.a; c.strokeStyle = c.fillStyle = INK[o.tone || 'blue']; c.lineWidth = o.w || 2.4; c.lineCap = 'round'; c.shadowColor = INK[o.tone || 'blue']; c.shadowBlur = 10; c.beginPath(); c.moveTo(x1, y1); let p = [x1, y1], q = p; for (let i = 1; i <= 24; i++) { q = p; p = P(u * i / 24); c.lineTo(p[0], p[1]); } c.stroke();
      const g = Math.atan2(p[1] - q[1], p[0] - q[0]), s = o.head || 9; c.beginPath(); c.moveTo(p[0] + Math.cos(g) * s * .6, p[1] + Math.sin(g) * s * .6); c.lineTo(p[0] + Math.cos(g + 2.5) * s, p[1] + Math.sin(g + 2.5) * s); c.lineTo(p[0] + Math.cos(g - 2.5) * s, p[1] + Math.sin(g - 2.5) * s); c.fill(); c.restore();
    }
    dot(x, y, r, o = {}) { const c = this.x, T = TONE[o.tone || 'cyan'], g = c.createRadialGradient(x - r * .3, y - r * .4, r * .1, x, y, r); g.addColorStop(0, T[0]); g.addColorStop(.5, T[1]); g.addColorStop(1, T[2]); c.save(); c.globalAlpha *= o.a === undefined ? 1 : o.a; c.shadowColor = INK[o.tone || 'cyan']; c.shadowBlur = 18 * (o.hot === undefined ? .6 : o.hot); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.restore(); }
    /* lit frame around a group, a light runs along it */
    frame(x, y, w, h, o = {}) { const c = this.x, a = this.t * .9, cx = x + w / 2, cy = y + h / 2; let g = 'rgba(143,208,255,.9)'; if (c.createConicGradient) { g = c.createConicGradient(a, cx, cy); [[0, '#0b5aa8'], [.3, '#1f9df0'], [.42, '#ffffff'], [.54, '#1f9df0'], [1, '#0b5aa8']].forEach(q => g.addColorStop(q[0], o.tone === 'amber' ? ['#7a3f08', '#e08a2c', '#fff2df', '#e08a2c', '#7a3f08'][[0, .3, .42, .54, 1].indexOf(q[0])] : q[1])); } c.save(); c.globalAlpha *= o.a === undefined ? 1 : o.a; this.rr(x, y, w, h, o.r || 8); c.strokeStyle = g; c.lineWidth = o.w || 3; c.shadowColor = o.tone === 'amber' ? '#e08a2c' : '#1f9df0'; c.shadowBlur = 14; c.stroke(); c.restore(); }
    /* polyline through points [[x,y],...] */
    path(p, o = {}) { const c = this.x; if (p.length < 2) return; c.save(); c.globalAlpha *= o.a === undefined ? 1 : o.a; c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); if (o.fill) { const ys = p.map(q => q[1]), g = c.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys)); g.addColorStop(0, o.tone === 'amber' ? 'rgba(224,138,44,.55)' : 'rgba(31,157,240,.55)'); g.addColorStop(1, 'rgba(0,20,40,.05)'); c.fillStyle = g; c.fill(); } c.strokeStyle = INK[o.tone || 'blue']; c.lineWidth = o.w || 3; c.lineJoin = 'round'; c.shadowColor = INK[o.tone || 'blue']; c.shadowBlur = 10; c.stroke(); c.restore(); }
  }

  /* same drawing calls, only measures how much of the picture is used */
  class Ruler extends Pen {
    constructor(x, k) { super(x, k, []); this.b = [1e9, 1e9, -1e9, -1e9]; }
    add(x, y, X = x, Y = y) { const b = this.b; b[0] = Math.min(b[0], x, X); b[1] = Math.min(b[1], y, Y); b[2] = Math.max(b[2], x, X); b[3] = Math.max(b[3], y, Y); }
    seen(o) { return !o || o.a === undefined || o.a > .01; }
    cell(x, y, w, h, o) { if (this.seen(o) && w > 0 && h > 0) this.add(x, y, x + w, y + h); }
    text(x, y, t, o = {}) { if (!this.seen(o)) return; const z = this.fs(o.size || 16); this.x.font = `${o.bold ? 560 : 420} ${z}px Geologica, "Segoe UI", sans-serif`; const w = this.x.measureText(String(t)).width, l = x - ({ l: 0, r: w }[String(o.align || 'c')[0]] ?? w / 2); this.add(l, y - z * .6, l + w, y + z * .6); }
    line(a, b, c, d, o) { if (this.seen(o)) this.add(a, b, c, d); }
    arrow(a, b, c, d, o = {}) { if (!this.seen(o)) return; const e = (o.bend || 0) / 2; this.add(a, b, c, d); this.add((a + c) / 2 + (d - b) * e, (b + d) / 2 - (c - a) * e); }
    dot(x, y, r, o) { if (this.seen(o)) this.add(x - r, y - r, x + r, y + r); }
    frame(x, y, w, h, o) { if (this.seen(o)) this.add(x, y, x + w, y + h); }
    path(p, o) { if (this.seen(o)) p.forEach(q => this.add(q[0], q[1])); }
  }
  const safe = t => String(t).replace(/<(?!\/?b>)/g, '&lt;');

  class Player {
    /* the part of the canvas that any step draws on fills the picture area, so nothing sits small in a corner */
    fit() { const m = this.m, r = new Ruler(this.x, Math.min(this.W / m.w, this.Hh / m.h)); for (const s of m.steps) for (const u of [0, .5, 1]) s.draw(r, u); const b = r.b, p = 16; if (!(b[2] > b[0])) return this.box = [0, 0, m.w, m.h]; const x = Math.max(-p, b[0] - p), y = Math.max(-p, b[1] - p); this.box = [x, y, Math.min(m.w + p, b[2] + p) - x, Math.min(m.h + p, b[3] + p) - y]; }
    constructor(el, spec, opt = {}) {
      this.el = el; this.spec = JSON.parse(JSON.stringify(spec)); this.opt = opt; this.i = 0; this.u = 0; this.calm = opt.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
      const r = this.root = document.createElement('div'); r.className = 'sim s2'; r.innerHTML = '<div class="sv" role="img"><canvas></canvas></div><p class="sc" aria-live="polite"></p><div class="kn" hidden></div><div class="st"></div>'; el.replaceChildren(r);
      [this.view, this.cap, this.kn, this.bar] = r.children; this.cv = this.view.firstChild; this.x = this.cv.getContext('2d'); this.tick = this.tick.bind(this);
      const B = (l, d, f, c = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = c; b.setAttribute('aria-label', l); b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`; b.onclick = f; this.bar.append(b); return b; };
      this.pb = B('Previous step', 'M15 5l-7 7 7 7', () => this.go(this.i - 1)); this.pp = B('Play', '', () => this.on ? this.pause() : this.play(), 'pl'); this.nb = B('Next step', 'M9 5l7 7-7 7', () => this.go(this.i + 1));
      const s = document.createElement('div'); s.className = 'sb'; this.rng = document.createElement('input'); Object.assign(this.rng, { type: 'range', min: 0, max: 1000, step: 1, value: 0 }); this.rng.setAttribute('aria-label', 'Move through the animation'); s.append(this.rng); this.bar.append(s);
      this.rng.oninput = () => { const f = this.rng.value / 1000 * this.n, i = Math.min(this.n - 1, Math.floor(f)); this.on = this.all = false; this.btn(); this.enter(i, H.clamp(f - i)); };
      this.make(); this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.view); this.go(0);
    }
    make() { const b = this.view.getBoundingClientRect(); this.tall = b.width < 520; const m = this.m = REG[this.spec.type].build(this.spec, this.tall); this.n = m.steps.length; this.box = null; this.i = Math.min(this.i, this.n - 1); this.fw = 0; this.knobs(); }
    knobs() { const K = this.m.knobs || []; this.kn.hidden = !K.length; if (this.kd) return; this.kd = 1; K.forEach(k => { const d = document.createElement('div'), r = document.createElement('input'), o = document.createElement('output'); Object.assign(r, { type: 'range', min: k.min, max: k.max, step: k.step, value: this.spec[k.key] }); r.setAttribute('aria-label', k.label); const show = () => { o.textContent = H.nf(+r.value, 2); r.style.setProperty('--v', (r.value - k.min) / (k.max - k.min) * 100 + '%'); }; r.oninput = () => { this.spec[k.key] = +r.value; show(); this.on = this.all = false; this.btn(); this.make(); this.shown = -1; this.enter(this.n - 1, 1); }; show(); d.className = 'kr'; d.append(k.label, r, o); this.kn.append(d); }); }
    enter(i, u) { this.i = i; this.u = u; if (this.shown !== i) { this.shown = i; this.cap.innerHTML = safe(this.m.steps[i].text); this.view.setAttribute('aria-label', this.cap.textContent); this.opt.onStep?.(i, this.n); } this.pb.disabled = !i; this.nb.disabled = i === this.n - 1; this.wake(); }
    go(i) { i = H.clamp(i, 0, this.n - 1); this.all = false; this.hold = 0; this.enter(i, this.calm ? 1 : 0); this.on = !this.calm; this.btn(); this.last = 0; }
    end(i) { this.all = this.on = false; this.hold = 0; this.enter(H.clamp(i, 0, this.n - 1), 1); this.btn(); this.last = 0; this.wake(); }
    play() { if (this.u >= 1) this.enter(this.i < this.n - 1 ? this.i + 1 : 0, 0); this.all = this.on = true; this.btn(); this.last = 0; this.wake(); }
    pause() { this.on = false; this.btn(); this.wake(); }
    btn() { this.pp.innerHTML = this.on ? '<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5.5 18.5 12 8 18.5z" fill="currentColor"/></svg>'; this.pp.setAttribute('aria-label', this.on ? 'Pause' : 'Play'); }
    wake() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.tick); }
    tick(now) { this.raf = 0; if (this.dead) return; const dt = Math.min(.05, (now - (this.last || now)) / 1000), s = this.m.steps[this.i]; this.last = now;
      if (this.on) { this.u += dt / s.sec; if (this.u >= 1) { this.u = 1; if (this.all && this.i < this.n - 1) { this.hold = (this.hold || 0) + dt; if (this.hold > 1.4) { this.hold = 0; this.enter(this.i + 1, 0); } } else this.pause(); } }
      this.draw(now / 1000); if (this.on || (!this.calm && this.cv.offsetParent)) this.wake(); }
    draw(t) { const W = this.W, h = this.Hh, m = this.m; if (!W) return; if (!this.box) this.fit(); const [bx, by, bw, bh] = this.box, k = Math.min(W / bw, h / bh, 1.7), x = this.x; x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, W, h); x.translate((W - bw * k) / 2, (h - bh * k) / 2); x.scale(k, k); x.translate(-bx, -by); const g = new Pen(x, k); g.t = this.calm ? 0 : t || 0; m.steps[this.i].draw(g, this.u); const f = (this.i + this.u) / this.n; if (document.activeElement !== this.rng || this.on) this.rng.value = f * 1000; this.rng.style.setProperty('--v', f * 100 + '%'); }
    resize() { const b = this.view.getBoundingClientRect(); if (b.width < 2 || b.height < 2 || this.dead) return; if (b.width < 520 !== this.tall) this.make(); this.dpr = Math.min(devicePixelRatio || 1, 2); this.W = b.width; this.Hh = b.height; this.box = null; this.cv.width = b.width * this.dpr; this.cv.height = b.height * this.dpr;
      const w = this.root.clientWidth; if (w !== this.fw) { this.fw = w; const c = this.cap.cloneNode(); c.style.cssText = 'position:absolute;visibility:hidden;min-height:0;left:0;right:0'; this.root.append(c); let m = 0; for (const s of this.m.steps) { c.innerHTML = safe(s.text); m = Math.max(m, c.offsetHeight); } c.remove(); this.cap.style.minHeight = m + 'px'; } this.draw(); this.wake(); }
    dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.root.remove(); }
  }
  function mount(el, spec, opt) { if (!REG[spec.type]) return old ? old.mount(el, spec, opt) : null; const e = REG[spec.type].check(spec); if (e) { el.textContent = e; return null; } return new Player(el, spec, opt); }
  window.Sim = { mount, types: [...(old ? old.types : [])] };
  return { add: (t, d) => { REG[t] = d; window.Sim.types.push(t); }, REG, H, Pen };
})();

/* matmul: every result cell sits where a row of A and a column of B cross. Optional: scale (divide), mask, soft (each row to shares) */
Scene.add('matmul', {
  check(sp) { const { mat } = Scene.H; if (!mat(sp.a) || !mat(sp.b)) return 'matmul needs number matrices a and b'; if (sp.a[0].length !== sp.b.length) return `columns of a (${sp.a[0].length}) must equal rows of b (${sp.b.length})`; if (sp.a.length > 5 || sp.b.length > 5 || sp.b[0].length > 5) return 'matmul: at most 5 in every direction'; if (sp.mask && sp.a.length !== sp.b[0].length) return 'mask needs a square result'; if (sp.scale !== undefined && !(sp.scale > 0)) return 'scale must be positive'; if (sp.mask && !sp.soft) return 'mask needs soft'; return ''; },
  build(sp) {
    const { nf, seg, ease, out, clamp } = Scene.H, A = sp.a, B = sp.b, R = A.length, N = B.length, C = B[0].length, [na, nb, nc] = [sp.na || 'A', sp.nb || 'B', sp.nc || 'result'], s = 64, gap = 30, x0 = 74, y0 = 46, bx = x0 + N * s + gap, ry = y0 + N * s + gap;
    const P = A.map(r => B[0].map((_, j) => r.reduce((t, v, k) => t + v * B[k][j], 0))), S = P.map(r => r.map(v => v / (sp.scale || 1))), off = (i, j) => !!sp.mask && j > i, F = S.map((r, i) => { const e = r.map((v, j) => off(i, j) ? 0 : Math.exp(v)), z = e.reduce((a, b) => a + b, 0); return e.map(v => v / z); });
    const tone = v => v < 0 ? 'amber' : 'blue', w = bx + C * s + 24, h = ry + R * s + 40;
    const base = (g, hi = -1, hj = -1, dim = 0) => {
      A.forEach((r, i) => r.forEach((v, k) => g.cell(x0 + k * s + 2, ry + i * s + 2, s - 4, s - 4, { t: nf(v), tone: i === hi ? tone(v) : 'deep', hot: i === hi ? .6 : 0, a: dim && i !== hi ? .45 : 1, size: 19 }))); B.forEach((r, k) => r.forEach((v, j) => g.cell(bx + j * s + 2, y0 + k * s + 2, s - 4, s - 4, { t: nf(v), tone: j === hj ? tone(v) : 'deep', hot: j === hj ? .6 : 0, a: dim && j !== hj ? .45 : 1, size: 19 })));
      g.text(x0 + N * s / 2, ry - 15, na, { tone: 'cyan', bold: 1, size: 18 }); g.text(bx + C * s / 2, y0 - 18, nb, { tone: 'cyan', bold: 1, size: 18 }); (sp.rows || []).slice(0, R).forEach((t, i) => g.text(x0 - 8, ry + i * s + s / 2, t, { align: 'r', size: 14, tone: 'deep' })); g.text(bx + C * s / 2, h - 18, nc, { tone: 'cyan', bold: 1, size: 18 }); };
    const res = (g, M, fn) => M.forEach((r, i) => r.forEach((v, j) => g.cell(bx + j * s + 2, ry + i * s + 2, s - 4, s - 4, fn(v, i, j)))), full = v => ({ t: nf(v), tone: tone(v), size: 19 });
    const cross = (i, j) => A[i].map((v, k) => `${nf(v)} × ${nf(B[k][j])}`).join(' + ').replace(/× −([\d.,]+)/g, '× (−$1)');
    const steps = [
      { text: `${na} has ${R} row${R > 1 ? 's' : ''} and ${N} column${N > 1 ? 's' : ''}. ${nb} has ${N} row${N > 1 ? 's' : ''} and ${C} column${C > 1 ? 's' : ''}. The inner sizes match (${N}), so the result is <b>${R} × ${C}</b>.`, sec: 2.2, draw: (g, u) => { base(g); res(g, P, (v, i, j) => ({ tone: 'off', a: out(seg(u, .3, 1)) })); } },
      { text: `One result cell is one row times one column: ${cross(0, 0)} = <b>${nf(P[0][0])}</b>.`, sec: 3, draw: (g, u) => { base(g, 0, 0, 1); res(g, P, (v, i, j) => i || j ? { tone: 'off' } : { ...full(v), hot: out(seg(u, .75, 1)), t: u > .75 ? nf(v) : '' }); for (let k = 0; k < N; k++) { const t = ease(seg(u, .08 + .55 * k / N, .25 + .55 * k / N)), a = 1 - seg(u, .72, .8); g.dot(x0 + k * s + s / 2 + (bx - x0 - k * s) * t, ry + s / 2, 6, { a: t > 0 ? a : 0 }); g.dot(bx + s / 2, y0 + k * s + s / 2 + (ry - y0 - k * s) * t, 6, { a: t > 0 ? a : 0 }); } } },
      { text: `Every other cell works the same way. The row gives the position down, the column gives the position across.`, sec: Math.min(7, 1.6 + R * C * .45), draw: (g, u) => { const n = Math.min(R * C - 1, Math.floor(clamp(u * 1.02) * R * C)), hi = Math.floor(n / C), hj = n % C, end = u >= .99; base(g, end ? -1 : hi, end ? -1 : hj, !end); res(g, P, (v, i, j) => i * C + j <= n ? { ...full(v), hot: !end && i === hi && j === hj ? 1 : 0 } : { tone: 'off' }); } }];
    if (sp.scale) steps.push({ text: `Divide every score by <b>${nf(sp.scale, 3)}</b>. The order stays the same, the gaps get smaller.`, sec: 2, draw: (g, u) => { base(g); res(g, u < .5 ? P : S, v => ({ ...full(v), hot: 1 - Math.abs(u - .5) * 2 })); } });
    if (sp.mask) steps.push({ text: 'Positions to the right are the future. They get minus infinity <b>before</b> the shares are made, so their share will be 0.', sec: 2.4, draw: (g, u) => { base(g); res(g, S, (v, i, j) => off(i, j) ? (u > .4 ? { t: '−∞', tone: 'off', size: 19 } : full(v)) : full(v)); } });
    if (sp.soft) steps.push({ text: `Each row becomes shares: e to each score, divided by the row total. Every row adds up to <b>1</b>.`, sec: 2.6, draw: (g, u) => { base(g); const t = out(seg(u, .2, 1)); res(g, F, (v, i, j) => ({ t: nf(v, 3), tone: off(i, j) ? 'off' : v > .5 ? 'cyan' : 'blue', a: off(i, j) ? .8 : .8 + .2 * t, size: 17, hot: t * v * .8 })); } });
    return { w, h, steps, result: sp.soft ? F : S };
  }
});

/* bars: scores to shares. tau, then optional cut by k (top-k) or p (top-p). probs: true when the numbers already are shares */
Scene.add('bars', {
  check(sp) { const { num } = Scene.H, n = (sp.scores || []).length; if (!num(sp.scores) || n < 2 || n > 8) return 'bars needs 2 to 8 scores'; if (!Array.isArray(sp.labels) || sp.labels.length !== n) return 'bars needs one label per score'; if (sp.labels.some(l => String(l).length > 11)) return 'bars: labels of at most 11 letters'; if (sp.tau !== undefined && !(sp.tau > 0)) return 'tau must be positive'; if (sp.k !== undefined && sp.p !== undefined) return 'use k or p, not both'; if (sp.k !== undefined && !(sp.k >= 1 && sp.k <= n)) return 'k is out of range'; if (sp.p !== undefined && !(sp.p > 0 && sp.p <= 1)) return 'p must be between 0 and 1'; if (sp.probs && Math.abs(sp.scores.reduce((a, b) => a + b, 0) - 1) > .011) return 'probs: the shares must add to 1'; if (sp.probs && sp.scores.some(v => v < 0)) return 'probs cannot be negative'; if (sp.probs && sp.tau !== undefined && sp.tau !== 1) return 'probs does not take tau'; return ''; },
  build(sp, tall) {
    const { nf, seg, out, mix } = Scene.H, L = sp.labels, Z = sp.scores, n = Z.length, tau = sp.tau || 1, D = Z.map(z => z / tau), E = D.map(Math.exp), sum = E.reduce((a, b) => a + b, 0), Q = sp.probs ? Z : E.map(e => e / sum);
    const ord = Q.map((q, i) => i).sort((a, b) => Q[b] - Q[a]); let keep = ord.map(() => true); if (sp.k) keep = Q.map((_, i) => ord.indexOf(i) < sp.k); if (sp.p) { let c = 0; keep = Q.map(() => false); for (const i of ord) { keep[i] = true; c += Q[i]; if (c >= sp.p - 1e-9) break; } }
    const left = Q.reduce((t, q, i) => t + (keep[i] ? q : 0), 0), F = Q.map((q, i) => keep[i] ? q / left : 0), cut = !!(sp.k || sp.p), w = tall ? 420 : 820, h = 440, bw = w / n, top = 60, base = 300, H0 = base - top;
    const names = g => L.forEach((l, i) => g.text(bw * (i + .5), base + 68, l, { size: Math.min(17, bw / Math.max(4, l.length) * 1.7), tone: 'deep' }));
    const cols = (g, V, max, lab, o = () => ({})) => { names(g); g.line(8, base, w - 8, base, { a: .35 }); V.forEach((v, i) => { const q = o(i), H1 = Math.min(H0, Math.abs(v) / max * H0), y = v < 0 ? base : base - H1; g.cell(bw * (i + .2), y, bw * .6, Math.max(2, v < 0 ? Math.min(H1, 44) : H1), { tone: v < 0 ? 'amber' : 'blue', r: 7, ...q }); g.text(bw * (i + .5), v < 0 ? base - 14 : y - 15, lab(v), { size: 18, bold: 1, a: q.a, tone: q.tone === 'off' ? 'off' : 'white' }); }); };
    const mz = Math.max(...Z.map(Math.abs), ...D.map(Math.abs), .01), me = Math.max(...E), pc = v => nf(v, 3), steps = [];
    if (!sp.probs) {
      steps.push({ text: 'Start with the raw scores. They can be negative and they do not add up to anything special.', sec: 1.6, draw: (g, u) => cols(g, Z.map(z => z * out(u)), mz, () => '', () => ({})) || Z.forEach((z, i) => g.text(bw * (i + .5), z < 0 ? base - 14 : base - Math.min(H0, z / mz * H0) - 15, nf(z), { size: 18, bold: 1, a: seg(u, .6, 1) })) });
      if (sp.tau !== undefined) steps.push({ text: tau === 1 ? 'Temperature 1 changes nothing.' : `Divide every score by the temperature <b>${nf(tau)}</b>. The gaps get ${tau < 1 ? 'larger, so the winner will lead by more' : 'smaller, so the shares will be more equal'}.`, sec: 2, draw: (g, u) => cols(g, Z.map((z, i) => mix(z, D[i], out(u))), mz, v => nf(v)) });
      steps.push({ text: `Take e to each score. Everything becomes positive, and one more point means about 2.72 times as much. The total is <b>${nf(sum, 3)}</b>.`, sec: 2.2, draw: (g, u) => cols(g, E.map(e => e * out(u)), me, v => nf(v, 3)) });
    }
    const bar = (g, V, t, y = 392) => { let x = 10; V.forEach((v, i) => { const W = (w - 20) * v * t; if (W > 1) g.cell(x, y, W - 1.5, 38, { tone: keep[i] ? (i === ord[0] ? 'cyan' : 'blue') : 'off', r: 5, t: W > 44 ? pc(v) : '', size: 15 }); x += W; }); };
    steps.push({ text: sp.probs ? 'These are shares already. Together they fill one whole bar.' : `Divide each by the total. The shares add up to <b>1</b>, so they fill one whole bar. The largest is ${L[ord[0]]} with <b>${pc(Q[ord[0]])}</b>.`, sec: 2.4, draw: (g, u) => { cols(g, Q, Q[ord[0]], pc); bar(g, Q, out(u)); } });
    if (cut) { const kept = ord.filter(i => keep[i]).map(i => L[i]); steps.push({ text: sp.k ? `Top-k keeps the <b>${sp.k}</b> largest and sets the rest to 0. What is left adds up to only <b>${pc(left)}</b>.` : `Go from the largest down and add until the sum reaches <b>${nf(sp.p)}</b>. That takes ${kept.length} (sum <b>${pc(left)}</b>). The rest is set to 0.`, sec: 2.6, draw: (g, u) => { cols(g, Q, Q[ord[0]], pc, i => keep[i] ? {} : { tone: 'off', a: 1 - .6 * out(u) }); bar(g, Q, 1); } });
      steps.push({ text: `Divide what is left by <b>${pc(left)}</b>, so that it adds up to 1 again. ${L[ord[0]]} now has <b>${pc(F[ord[0]])}</b>.`, sec: 2.2, draw: (g, u) => { const V = Q.map((q, i) => mix(keep[i] ? q : 0, F[i], out(u))); cols(g, V, F[ord[0]], pc, i => keep[i] ? {} : { tone: 'off', a: .35 }); bar(g, V, 1); } }); }
    const knobs = !sp.knob ? [] : [{ tau: { key: 'tau', label: 'Temperature', min: .1, max: 4, step: .1 }, k: { key: 'k', label: 'k', min: 1, max: n, step: 1 }, p: { key: 'p', label: 'p', min: .1, max: 1, step: .05 } }[sp.knob]];
    return { w, h, steps, knobs, result: F };
  }
});

/* beam: beam search over a small next-word table. */
Scene.add('beam', {
  check(sp) {
    try {
      if (!sp || typeof sp !== 'object') return 'beam needs a spec';
      if (typeof sp.start !== 'string') return 'beam needs a start string';
      if (!Number.isInteger(sp.k) || sp.k < 1 || sp.k > 3) return 'beam: k must be 1, 2 or 3';
      if (!sp.next || typeof sp.next !== 'object' || Array.isArray(sp.next)) return 'beam needs a next table';
      if (!Object.prototype.hasOwnProperty.call(sp.next, '') || !sp.next[''] || typeof sp.next[''] !== 'object' || Array.isArray(sp.next['']) || Object.keys(sp.next['']).length === 0) return 'beam: next needs a non-empty start key';
      let maxWords = 0;
      for (const key of Object.keys(sp.next)) {
        const val = sp.next[key];
        if (!val || typeof val !== 'object' || Array.isArray(val)) return 'beam: each key needs a word table';
        if (key !== '') {
          const ws = key.split(' ');
          if (ws.some(w => !w)) return 'beam: invalid path key';
          maxWords = Math.max(maxWords, ws.length);
          if (ws.length > 3) return 'beam: at most 3 words in a key';
        }
        for (const [w, p] of Object.entries(val)) {
          if (typeof w !== 'string' || !w || w.length > 9) return 'beam: words of at most 9 letters';
          if (typeof p !== 'number' || !isFinite(p) || p < 0 || p > 1) return 'beam: probabilities must be between 0 and 1';
        }
      }
      if (maxWords + 1 > 3) return 'beam: depth over 3';
      return '';
    } catch (e) { return 'beam: invalid spec'; }
  },
  build(sp, tall) {
    const { nf, seg, out, mix } = Scene.H;
    const R = v => Math.round(v * 1e9) / 1e9;
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let maxKeyWords = 0;
    for (const key of Object.keys(sp.next)) if (key !== '') maxKeyWords = Math.max(maxKeyWords, key.split(' ').length);
    let D = maxKeyWords + 1;
    const root = { path: [], prob: 1, word: sp.start, level: 0, parent: null, edge: 1, kept: true, seq: 0 };
    const levels = [{ nodes: [root], kept: [root], level: 0 }];
    let seq = 1;
    for (let d = 1; d <= D; d++) {
      const cands = [];
      for (const par of levels[d - 1].kept) {
        const map = sp.next[par.path.join(' ')];
        if (!map) continue;
        for (const [w, p] of Object.entries(map)) {
          cands.push({ path: par.path.concat([w]), prob: R(par.prob * p), word: w, level: d, parent: par, edge: p, kept: false, seq: seq++ });
        }
      }
      if (!cands.length) { D = d - 1; break; }
      cands.sort((a, b) => b.prob - a.prob || a.seq - b.seq);
      const kept = cands.slice(0, sp.k);
      for (const n of cands) n.kept = kept.includes(n);
      levels[d] = { nodes: cands, kept, level: d };
    }
    D = levels.length - 1;
    const last = levels[D];
    const best = last.kept[0] || last.nodes[0];
    const bestChain = [];
    for (let c = best; c; c = c.parent) bestChain.push(c);
    const nodeByPath = (level, arr) => levels[level].nodes.find(n => n.path.join(' ') === arr.join(' '));
    const greedyChain = [root];
    let gCur = root;
    for (let d = 1; d <= D; d++) {
      const map = sp.next[gCur.path.join(' ')];
      if (!map) break;
      const ents = Object.entries(map);
      let w = ents[0][0], p = ents[0][1];
      for (const [ww, pp] of ents) if (pp > p) { w = ww; p = pp; }
      const child = nodeByPath(d, gCur.path.concat([w]));
      if (!child) break;
      greedyChain.push(child);
      gCur = child;
    }
    const greedyNode = gCur;
    const greedyDifferent = best.path.join(' ') !== greedyNode.path.join(' ');

    const W = tall ? 420 : 820;
    const HH = tall ? 420 : 450;
    const left = 24, right = 24, top = 64, bottom = 54;
    const availW = W - left - right;
    let tileW = tall ? 96 : 132;
    const minGap = tall ? 12 : 16;
    tileW = Math.min(tileW, (availW - D * minGap) / (D + 1));
    tileW = Math.max(52, tileW);
    const stepX = D ? (availW - tileW) / D : 0;
    let maxCnt = 1;
    for (let d = 1; d <= D; d++) maxCnt = Math.max(maxCnt, levels[d].nodes.length);
    const availV = HH - top - bottom;
    const slotH = availV / maxCnt;
    const tileH = Math.max(38, Math.min(54, slotH - 10));
    root.x = left;
    root.y = top + availV / 2;
    for (let d = 1; d <= D; d++) {
      const nodes = levels[d].nodes;
      const slot = availV / Math.max(1, nodes.length);
      nodes.forEach((n, i) => { n.x = left + d * stepX; n.y = top + (i + .5) * slot; });
    }

    const allNodes = [root];
    for (let d = 1; d <= D; d++) allNodes.push(...levels[d].nodes);
    const tileRects = allNodes.map(n => ({ x: n.x, y: n.y - tileH / 2, w: tileW, h: tileH }));
    const inflatedTiles = tileRects.map(t => ({ x: t.x - 3, y: t.y - 3, w: t.w + 6, h: t.h + 6 }));
    const labelSize = 11, padX = 5, padY = 2.5;
    const labelH = Math.ceil(labelSize + padY * 2);
    const labelW = t => Math.ceil(String(t).length * labelSize * .64 + padX * 2);
    const edgeLabelPos = new Map();
    const edgeLabels = [];
    for (let d = 1; d <= D; d++) for (const n of levels[d].nodes) {
      const x1 = n.parent.x + tileW, y1 = n.parent.y, x2 = n.x, y2 = n.y;
      const txt = nf(n.edge, 3);
      const obj = { n, txt, x: x1 + (x2 - x1) * .35, y: y1 + (y2 - y1) * .35, w: labelW(txt), h: labelH };
      edgeLabels.push(obj);
      edgeLabelPos.set(n, obj);
    }
    const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const labelRect = l => ({ x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h });
    for (let pass = 0; pass < 10; pass++) {
      for (const l of edgeLabels) {
        const r = labelRect(l);
        for (const t of inflatedTiles) {
          if (!overlaps(r, t)) continue;
          const ox = Math.min(r.x + r.w, t.x + t.w) - Math.max(r.x, t.x);
          const oy = Math.min(r.y + r.h, t.y + t.h) - Math.max(r.y, t.y);
          if (ox <= oy) {
            l.x += (r.x + r.w / 2 < t.x + t.w / 2 ? -1 : 1) * ox;
          } else {
            l.y += (r.y + r.h / 2 < t.y + t.h / 2 ? -1 : 1) * oy;
          }
        }
      }
      for (let i = 0; i < edgeLabels.length; i++) {
        for (let j = i + 1; j < edgeLabels.length; j++) {
          const a = edgeLabels[i], b = edgeLabels[j];
          let dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || .001;
          const desired = Math.max(18, (a.w + b.w) / 2 + 2);
          if (dist < desired) {
            const push = (desired - dist) / 2, nx = dx / dist, ny = dy / dist;
            a.x -= nx * push; a.y -= ny * push;
            b.x += nx * push; b.y += ny * push;
          }
        }
      }
      for (const l of edgeLabels) {
        l.x = Math.max(5 + l.w / 2, Math.min(W - 5 - l.w / 2, l.x));
        l.y = Math.max(5 + l.h / 2, Math.min(HH - 5 - l.h / 2, l.y));
      }
    }

    const edgesExpr = n => { const a = []; let c = n; while (c.parent) { a.unshift(c.edge); c = c.parent; } return a.map(p => nf(p)).join(' × '); };
    const wordSize = n => Math.max(11, Math.min(16, tileH * .38, tileW / (Math.max(1, n.word.length) * .66)));
    const prodSize = n => Math.max(10, Math.min(12, tileH * .3, tileW / (Math.max(1, nf(n.prob, 3).length) * .6)));

    const drawEdgeLabel = (g, child, a, tone) => {
      const L = edgeLabelPos.get(child);
      if (!L || a <= .04) return;
      const x = L.x - L.w / 2, y = L.y - L.h / 2;
      g.cell(x, y, L.w, L.h, { tone: 'off', a: a * .55, r: 4 });
      g.text(L.x, L.y, L.txt, { size: labelSize, color: tone === 'off' ? '#6f8598' : tone === 'blue' ? '#a9d9ff' : '#a8ecff', a, bold: 1 });
    };

    const drawTree = (g, u, curLevel, finalStep) => {
      const nodeState = n => {
        if (n.level === 0) return { tone: 'deep', a: 1 };
        if (n.level < curLevel || finalStep) return { tone: n.kept ? 'blue' : 'off', a: n.kept ? 1 : .45 };
        const app = out(seg(u, 0, .5));
        if (n.kept) return { tone: 'blue', a: app };
        const f = seg(u, .6, .9);
        return f <= 0 ? { tone: 'blue', a: app } : { tone: 'off', a: mix(1, .45, f) };
      };
      const drawNode = n => {
        const x = n.x, y = n.y - tileH / 2;
        const st = nodeState(n);
        g.cell(x, y, tileW, tileH, { tone: st.tone, a: st.a, r: Math.min(10, tileH * .22) });
        const col = st.tone === 'off' ? '#6f8598' : st.tone === 'cyan' ? '#02101c' : '#ffffff';
        g.text(x + tileW / 2, y + tileH * .34, n.word, { size: wordSize(n), color: col, a: st.a, bold: 1 });
        if (n.level > 0) g.text(x + tileW / 2, y + tileH * .78, nf(n.prob, 3), { size: prodSize(n), color: col, a: st.a * .95, bold: 1 });
      };
      const drawEdge = child => {
        const par = child.parent;
        const x1 = par.x + tileW, y1 = par.y, x2 = child.x, y2 = child.y;
        let a, tone;
        if (child.level < curLevel || finalStep) { tone = child.kept ? 'blue' : 'off'; a = child.kept ? 1 : .45; }
        else {
          const app = out(seg(u, 0, .5));
          if (child.kept) { tone = 'blue'; a = app; }
          else {
            const f = seg(u, .6, .9);
            if (f <= 0) { tone = 'blue'; a = app; }
            else { tone = 'off'; a = mix(1, .45, f); }
          }
        }
        g.line(x1, y1, x2, y2, { tone, a, w: 2 });
        drawEdgeLabel(g, child, a, tone);
      };
      drawNode(root);
      for (let d = 1; d <= curLevel; d++) for (const n of levels[d].nodes) { drawEdge(n); drawNode(n); }
      if (finalStep) {
        const t = out(seg(u, .15, .85));
        if (t > 0) {
          for (const n of bestChain) {
            if (n.parent) {
              const par = n.parent;
              g.line(par.x + tileW, par.y, n.x, n.y, { tone: 'cyan', a: t, w: 3, hot: t });
            }
          }
          for (const n of bestChain) {
            const x = n.x, y = n.y - tileH / 2;
            g.cell(x, y, tileW, tileH, { tone: 'cyan', a: t, hot: t, r: Math.min(10, tileH * .22) });
            if (t > .45) {
              g.text(x + tileW / 2, y + tileH * .34, n.word, { size: wordSize(n), color: '#02101c', a: t, bold: 1 });
              if (n.level > 0) g.text(x + tileW / 2, y + tileH * .78, nf(n.prob, 3), { size: prodSize(n), color: '#02101c', a: t, bold: 1 });
            }
          }
        }
        if (greedyDifferent) {
          const tt = out(seg(u, .5, 1));
          if (tt > 0) {
            const amberFrame = (g2, x, y, w, h, a) => {
              g2.line(x, y, x + w, y, { tone: 'amber', a, w: 3, hot: .8 });
              g2.line(x + w, y, x + w, y + h, { tone: 'amber', a, w: 3, hot: .8 });
              g2.line(x + w, y + h, x, y + h, { tone: 'amber', a, w: 3, hot: .8 });
              g2.line(x, y + h, x, y, { tone: 'amber', a, w: 3, hot: .8 });
            };
            for (const n of greedyChain) {
              amberFrame(g, n.x, n.y - tileH / 2, tileW, tileH, tt);
            }
          }
        }
      }
    };

    const ord = sp.k === 1 ? 'best' : `${sp.k} best`;
    const explain = d => {
      const ns = levels[d].nodes;
      if (!ns.length) return 'No next word can extend the kept paths.';
      if (ns.length === 1) {
        return d === 1 ? `${nf(ns[0].prob)} is the only path.` : `${edgesExpr(ns[0])} = <b>${nf(ns[0].prob)}</b> is the only path.`;
      }
      const a = ns[0], b = ns[1], cmp = a.prob > b.prob ? 'beats' : 'ties';
      if (d === 1) return `${nf(a.prob)} ${cmp} ${nf(b.prob)}.`;
      return `${edgesExpr(a)} = <b>${nf(a.prob)}</b> ${cmp} ${edgesExpr(b)} = ${nf(b.prob)}.`;
    };
    const steps = [];
    for (let d = 1; d <= D; d++) {
      const text = d === 1
        ? `Expand ${esc(sp.start)} with all of its words. ${explain(1)} Keep the ${ord}.`
        : `Extend every kept path one more word. ${explain(d)} Keep the ${ord}.`;
      steps.push({ text, sec: 2 + levels[d].nodes.length * .3, draw: (g, u) => drawTree(g, u, d, false) });
    }
    const bestEsc = esc(best.path.join(' '));
    const greedyEsc = esc(greedyNode.path.join(' '));
    const bestExpr = edgesExpr(best);
    const greedyExpr = greedyChain.length > 1 ? greedyChain.slice(1).map(n => nf(n.edge)).join(' × ') : '1';
    let lastText;
    if (best.path.join(' ') === greedyNode.path.join(' ')) {
      lastText = `After ${D} level${D === 1 ? '' : 's'} the best is ${bestEsc} with ${bestExpr} = <b>${nf(best.prob)}</b>. Greedy agrees.`;
    } else {
      const cmp = greedyNode.prob === best.prob ? 'the same probability' : greedyNode.prob < best.prob ? 'so it is worse' : 'so it is better';
      lastText = `After ${D} level${D === 1 ? '' : 's'} the best is ${bestEsc} with ${bestExpr} = <b>${nf(best.prob)}</b>. Greedy takes ${greedyEsc} with ${greedyExpr} = ${nf(greedyNode.prob)}, ${cmp}.`;
    }
    steps.push({ text: lastText, sec: 3.2, draw: (g, u) => drawTree(g, u, D, true) });
    return { w: W, h: HH, steps, result: { best: best.path.slice(), p: best.prob, greedy: greedyNode.path.slice(), gp: greedyNode.prob } };
  }
});

/* box: rectangles on an image. A frame moves or stretches one of them to new corners; the old place stays as a ghost */
Scene.add('box', {
  check(sp) {
    const { num } = Scene.H, B = sp.boxes, F = sp.frames, ok = b => num(b) && b.length === 4 && b[2] > b[0] && b[3] > b[1]; if (!num(sp.size) || sp.size.length !== 2 || sp.size[0] <= 0 || sp.size[1] <= 0) return 'box needs size [width, height] of the image'; if (!Array.isArray(B) || !B.length || B.length > 5) return 'box needs 1 to 5 boxes'; const N = new Set();
    for (const b of B) { if (!b.n || String(b.n).length > 12 || N.has(b.n)) return 'box: every box needs its own name n, up to 12 letters'; N.add(b.n); if (!ok(b.b)) return `box: ${b.n}: b is [x1, y1, x2, y2] with x2 > x1 and y2 > y1`; }
    if (sp.cells && !(sp.cells.length === 2 && sp.cells.every(v => Number.isInteger(v) && v > 0 && v <= 16))) return 'box: cells is [columns, rows], up to 16'; if (!Array.isArray(F) || F.length < 2 || F.length > 7) return 'box needs 2 to 7 frames';
    const [W, H] = sp.size, near = b => b[0] >= -W * .3 && b[1] >= -H * .3 && b[2] <= W * 1.3 && b[3] <= H * 1.3; if (!B.every(b => near(b.b))) return 'box: a box lies far outside the image';
    for (const [i, f] of F.entries()) { if (!f.text || String(f.text).length > 200) return `box: frame ${i + 1} needs a text up to 200 letters`; if (f.box !== undefined && !N.has(f.box)) return `box: frame ${i + 1}: no box called ${f.box}`; if (f.to && (!ok(f.to) || !near(f.to) || !f.box)) return `box: frame ${i + 1}: to is [x1, y1, x2, y2] for the named box`; if (f.dot && !(num(f.dot) && f.dot.length === 2)) return `box: frame ${i + 1}: dot is [x, y]`; if (f.cell && !(sp.cells && f.cell[0] >= 0 && f.cell[1] >= 0 && f.cell[0] < sp.cells[0] && f.cell[1] < sp.cells[1])) return `box: frame ${i + 1}: cell is [column, row] counted from 0, and needs cells`; if (f.out && String(f.out).length > 44) return `box: frame ${i + 1}: out up to 44 letters`; if (!f.box && !f.dot && !f.cell) return `box: frame ${i + 1} shows nothing`; }
    return '';
  },
  build(sp, tall) {
    const { nf, seg, ease, out, mix } = Scene.H, [W, H] = sp.size, F = sp.frames, all = [[0, 0, W, H], ...sp.boxes.map(b => b.b), ...F.filter(f => f.to).map(f => f.to)], X0 = Math.min(...all.map(b => b[0])), Y0 = Math.min(...all.map(b => b[1])), X1 = Math.max(...all.map(b => b[2])), Y1 = Math.max(...all.map(b => b[3])), w = tall ? 420 : 820, ph = tall ? 330 : 370, k = Math.min((w - 40) / (X1 - X0), ph / (Y1 - Y0)), ox = (w - k * (X1 - X0)) / 2, oy = 26, x = v => ox + (v - X0) * k, y = v => oy + (v - Y0) * k, h = oy + (Y1 - Y0) * k + 52, tones = ['cyan', 'amber', 'blue', 'white', 'deep'];
    const steps = F.map((f, i) => { const now = {}; sp.boxes.forEach(b => now[b.n] = b.b); const dots = [], cells = []; for (let j = 0; j < i; j++) { if (F[j].to) now[F[j].box] = F[j].to; if (F[j].dot) dots.push(F[j].dot); if (F[j].cell) cells.push(F[j].cell); }
      return { text: String(f.text), sec: 2.8, draw: (g, u) => { const m = ease(seg(u, .12, .75));
        g.cell(x(0), y(0), W * k, H * k, { tone: 'off', r: 4 }); if (sp.cells) { const [c, r] = sp.cells, cw = W / c, ch = H / r; cells.forEach(q => g.cell(x(q[0] * cw), y(q[1] * ch), cw * k, ch * k, { tone: 'deep', r: 2 })); if (f.cell) g.cell(x(f.cell[0] * cw), y(f.cell[1] * ch), cw * k, ch * k, { tone: 'blue', a: .85 * m, hot: .5 * m, r: 2 }); for (let a = 1; a < c; a++) g.line(x(a * cw), y(0), x(a * cw), y(H), { a: .3, w: 1 }); for (let a = 1; a < r; a++) g.line(x(0), y(a * ch), x(W), y(a * ch), { a: .3, w: 1 }); }
        sp.boxes.forEach((b, n) => { const mv = f.box === b.n, a = now[b.n], q = mv && f.to ? a.map((v, z) => mix(v, f.to[z], m)) : a, T = tones[n], C = b => [[x(b[0]), y(b[1])], [x(b[2]), y(b[1])], [x(b[2]), y(b[3])], [x(b[0]), y(b[3])], [x(b[0]), y(b[1])]]; if (mv && f.to) g.path(C(a), { tone: T, w: 1.5, a: .35 }); g.path(C(q), { tone: T, w: mv ? 3.6 : 2, a: mv || !f.box ? 1 : .55 }); const low = n % 2, ny = low ? y(q[3]) + 11 : y(q[1]) - 11; g.text(x(q[0]) + 2, Math.max(9, ny), b.n, { size: 13, align: 'l', tone: T, bold: 1 }); });
        dots.forEach(d => g.dot(x(d[0]), y(d[1]), 5, { tone: 'white', a: .6 })); if (f.dot) g.dot(x(f.dot[0]), y(f.dot[1]), 5 + 3 * m, { tone: 'white', hot: 1, a: m }); if (f.out) g.text(w / 2, h - 14, f.out, { size: 18, tone: 'cyan', bold: 1, a: out(seg(u, .5, .85)) }); } }; });
    return { w, h, steps, result: null };
  }
});

/* coll: MPI collective operations */
Scene.add('coll', {
  check(sp) {
    try {
      if (!sp || typeof sp !== 'object') return 'coll needs a spec';
      const ops = ['bcast', 'scatter', 'gather', 'allgather', 'reduce', 'allreduce', 'scan', 'alltoall'];
      if (!ops.includes(sp.op)) return `unknown op ${sp.op === undefined ? '' : sp.op}`;
      const data = sp.data;
      if (!Array.isArray(data) || data.length < 2 || data.length > 5) return 'coll needs 2 to 5 ranks';
      const n = data.length;
      for (let i = 0; i < n; i++) {
        if (!Array.isArray(data[i]) || data[i].some(v => typeof v !== 'number' || !isFinite(v))) return 'data must be arrays of numbers';
        if (data[i].length > 5) return 'at most 5 values per rank';
      }
      const root = sp.root === undefined ? 0 : sp.root;
      if (typeof root !== 'number' || !Number.isInteger(root) || root < 0 || root >= n) return 'root must be a rank number';
      if (sp.op === 'scatter' && data[root].length !== n) return `scatter needs root array length ${data[root].length} equal to ${n}`;
      if (['reduce', 'allreduce', 'scan'].includes(sp.op) && data.some(r => r.length !== data[0].length)) return 'reductions need equal array lengths';
      if (sp.op === 'alltoall' && data.some(r => r.length !== n)) return 'alltoall needs one value per rank';
      if (sp.fn !== undefined && !['sum', 'max', 'min', 'prod'].includes(sp.fn)) return 'fn must be sum, max, min or prod';
      return '';
    } catch (e) { return 'coll spec is invalid'; }
  },
  build(sp, tall) {
    const { nf, seg, out, clamp } = Scene.H;
    const op = sp.op, data = sp.data, n = data.length, root = sp.root === undefined ? 0 : sp.root, fn = sp.fn || 'sum';
    const sym = { sum: '+', prod: '×', max: 'max', min: 'min' }[fn];
    const combine = vals => fn === 'sum' ? vals.reduce((a, b) => a + b, 0) : fn === 'prod' ? vals.reduce((a, b) => a * b, 1) : fn === 'max' ? Math.max(...vals) : Math.min(...vals);
    let result;
    if (op === 'bcast') result = data.map(() => data[root].slice());
    else if (op === 'scatter') result = data.map((_, i) => [data[root][i]]);
    else if (op === 'gather') { result = data.map(() => []); result[root] = data.flat(); }
    else if (op === 'allgather') { const all = data.flat(); result = data.map(() => all.slice()); }
    else if (op === 'reduce') { const L = data[0].length; result = data.map(() => []); result[root] = Array.from({ length: L }, (_, e) => combine(data.map(r => r[e]))); }
    else if (op === 'allreduce') { const L = data[0].length; const rr = Array.from({ length: L }, (_, e) => combine(data.map(r => r[e]))); result = data.map(() => rr.slice()); }
    else if (op === 'scan') { const L = data[0].length; result = data.map((_, i) => Array.from({ length: L }, (_, e) => combine(data.slice(0, i + 1).map(r => r[e])))); }
    else result = data.map((_, j) => data.map(row => row[j]));
    const fmt = v => nf(v, 3), fmtArr = a => a.map(fmt).join('  '), single = x => x === 1 ? '' : 's';
    const isReduction = ['reduce', 'allreduce', 'scan'].includes(op);
    const rootOps = ['bcast', 'scatter', 'gather', 'reduce'];
    const formulaRow = isReduction ? (op === 'scan' ? n - 1 : root) : null;
    const formulaText = () => {
      if (!isReduction || !data[0].length) return '';
      const e = 0, vals = data.map(r => r[e]);
      return vals.map(fmt).join(' ' + sym + ' ') + ' = ' + fmt(result[formulaRow][e]);
    };
    const tileW = 40, tileGap = 4, headerH = 30, bottomPad = 12, framePad = 6, labelArea = 30;
    const targetH = tall ? 430 : 460;
    const rowH = Math.min(84, Math.max(46, Math.floor((targetH - headerH - bottomPad) / n)));
    const tileH = 0.7 * rowH;
    const tileFont = Math.max(12, Math.min(tileH * .45, tileW * .36));
    const beforeMaxLen = Math.max(1, ...data.map(r => r.length));
    const afterMaxLen = Math.max(1, ...result.map(r => r.length));
    const beforeColW = beforeMaxLen * tileW + (beforeMaxLen - 1) * tileGap;
    const afterColW = afterMaxLen * tileW + (afterMaxLen - 1) * tileGap;
    const formulaStr = formulaText();
    const formulaW = formulaStr ? formulaStr.length * 12 * .55 : 0;
    const rightPad = Math.max(12, formulaW + 8);
    const leftBoxX = 12 + labelArea + 12 + framePad;
    const gap = tall ? 20 : 60;
    const rightBoxX = leftBoxX + beforeColW + gap;
    const w = rightBoxX + afterColW + rightPad;
    const h = headerH + n * rowH + bottomPad;
    const ry = [], cy = [];
    let y = headerH;
    for (let i = 0; i < n; i++) { ry.push(y); cy.push(y + rowH / 2); y += rowH; }
    const beforeCenters = i => {
      if (!data[i].length) return [{ x: leftBoxX + tileW / 2, y: cy[i] }];
      return Array.from({ length: data[i].length }, (_, j) => ({ x: leftBoxX + j * (tileW + tileGap) + tileW / 2, y: cy[i] }));
    };
    const afterCenters = i => {
      if (!result[i].length) return [{ x: rightBoxX + tileW / 2, y: cy[i] }];
      return Array.from({ length: result[i].length }, (_, j) => ({ x: rightBoxX + j * (tileW + tileGap) + tileW / 2, y: cy[i] }));
    };
    const emptyTile = (g, x, cyv, a) => g.cell(x, cyv - tileH / 2, tileW, tileH, { t: '', tone: 'off', a, r: 5 });
    const drawBefore = (g, a, hotSet, dimAll) => {
      for (let i = 0; i < n; i++) {
        const vals = data[i];
        if (!vals.length) { emptyTile(g, leftBoxX, cy[i], a); continue; }
        for (let j = 0; j < vals.length; j++) {
          const v = vals[j], hot = hotSet && hotSet.has(i + ',' + j);
          g.cell(leftBoxX + j * (tileW + tileGap), cy[i] - tileH / 2, tileW, tileH, {
            t: fmt(v), tone: hot ? 'blue' : (v < 0 ? 'amber' : 'deep'), size: tileFont, a: dimAll ? .55 : a, hot: hot ? .7 : 0, r: 5
          });
        }
      }
    };
    const drawAfter = (g, a) => {
      for (let i = 0; i < n; i++) {
        const vals = result[i];
        if (!vals.length) { emptyTile(g, rightBoxX, cy[i], a); continue; }
        for (let j = 0; j < vals.length; j++) {
          const v = vals[j];
          g.cell(rightBoxX + j * (tileW + tileGap), cy[i] - tileH / 2, tileW, tileH, {
            t: fmt(v), tone: v < 0 ? 'amber' : 'cyan', size: tileFont, a, r: 5
          });
        }
      }
    };
    const drawAfterSlots = (g, a) => { for (let i = 0; i < n; i++) emptyTile(g, rightBoxX, cy[i], a); };
    const drawRankLabels = (g, a = 1) => { for (let i = 0; i < n; i++) g.text(leftBoxX - framePad - 12, cy[i], 'P' + i, { align: 'r', size: 16, tone: 'white', bold: 1, a }); };
    const drawTopLabels = (g, a = 1) => {
      g.text(leftBoxX + beforeColW / 2, 16, 'BEFORE', { size: 15, tone: 'deep', bold: 1, a });
      g.text(rightBoxX + afterColW / 2, 16, 'AFTER', { size: 15, tone: 'deep', bold: 1, a });
    };
    const drawRootFrames = (g, a = 1) => {
      if (a <= .02 || !rootOps.includes(op)) return;
      const x0 = leftBoxX - framePad, y0 = ry[root] - 4, x1 = leftBoxX + beforeColW + framePad, y1 = ry[root] + rowH + 4;
      g.line(x0, y0, x1, y0, { tone: 'cyan', w: 2.5, hot: .9, a });
      g.line(x1, y0, x1, y1, { tone: 'cyan', w: 2.5, hot: .9, a });
      g.line(x1, y1, x0, y1, { tone: 'cyan', w: 2.5, hot: .9, a });
      g.line(x0, y1, x0, y0, { tone: 'cyan', w: 2.5, hot: .9, a });
      const x2 = rightBoxX - framePad, y2 = ry[root] - 4, x3 = rightBoxX + afterColW + framePad, y3 = ry[root] + rowH + 4;
      g.line(x2, y2, x3, y2, { tone: 'cyan', w: 2.5, hot: .9, a: a * .8 });
      g.line(x3, y2, x3, y3, { tone: 'cyan', w: 2.5, hot: .9, a: a * .8 });
      g.line(x3, y3, x2, y3, { tone: 'cyan', w: 2.5, hot: .9, a: a * .8 });
      g.line(x2, y3, x2, y2, { tone: 'cyan', w: 2.5, hot: .9, a: a * .8 });
    };
    const drawRowSeparators = (g, a = 1) => { for (let i = 0; i < n - 1; i++) g.line(12, ry[i] + rowH - 2, w - 12, ry[i] + rowH - 2, { tone: 'off', a: a * .25, w: 1 }); };
    const drawFormula = (g, a) => {
      if (a <= .02 || !formulaStr) return;
      g.text(rightBoxX + 4, ry[formulaRow] + rowH - 10, formulaStr, { align: 'l', size: 12, tone: 'cyan', bold: 1, a });
    };
    const M = [];
    const pushMove = (x1, y1, x2, y2, text, bend = .08) => {
      if (Math.abs(x2 - x1) + Math.abs(y2 - y1) > 4) M.push({ x1, y1, x2, y2, text, bend });
    };
    if (op === 'bcast') {
      const L = data[root].length;
      for (let j = 0; j < L; j++) {
        const src = beforeCenters(root)[j];
        for (let k = 0; k < n; k++) if (k !== root) {
          const dst = afterCenters(k)[Math.min(j, result[k].length - 1)] || afterCenters(k)[0];
          pushMove(src.x, src.y, dst.x, dst.y, fmt(data[root][j]));
        }
      }
    } else if (op === 'scatter') {
      for (let i = 0; i < n; i++) {
        const src = beforeCenters(root)[i];
        const dst = afterCenters(i)[0];
        pushMove(src.x, src.y, dst.x, dst.y, fmt(data[root][i]));
      }
    } else if (op === 'gather') {
      let pos = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < data[i].length; j++) {
        const src = beforeCenters(i)[j];
        const dst = afterCenters(root)[pos] || afterCenters(root)[0];
        pos++;
        pushMove(src.x, src.y, dst.x, dst.y, fmt(data[i][j]));
      }
    } else if (op === 'allgather') {
      let offset = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < data[i].length; j++) {
          const src = beforeCenters(i)[j];
          const val = fmt(data[i][j]);
          for (let k = 0; k < n; k++) {
            const dst = afterCenters(k)[offset + j];
            pushMove(src.x, src.y, dst.x, dst.y, val);
          }
        }
        offset += data[i].length;
      }
    } else if (op === 'reduce') {
      const L = data[0].length;
      for (let i = 0; i < n; i++) for (let e = 0; e < L; e++) {
        const src = beforeCenters(i)[e];
        const dst = afterCenters(root)[e];
        pushMove(src.x, src.y, dst.x, dst.y, fmt(data[i][e]));
      }
    } else if (op === 'allreduce') {
      const L = data[0].length;
      for (let i = 0; i < n; i++) for (let e = 0; e < L; e++) {
        const src = beforeCenters(i)[e];
        const val = fmt(data[i][e]);
        for (let k = 0; k < n; k++) {
          const dst = afterCenters(k)[e];
          pushMove(src.x, src.y, dst.x, dst.y, val);
        }
      }
    } else if (op === 'scan') {
      const L = data[0].length;
      for (let i = 0; i < n; i++) for (let s = 0; s <= i; s++) for (let e = 0; e < L; e++) {
        const src = beforeCenters(s)[e];
        const dst = afterCenters(i)[e];
        pushMove(src.x, src.y, dst.x, dst.y, fmt(data[s][e]));
      }
    } else if (op === 'alltoall') {
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const src = beforeCenters(i)[j];
        const dst = afterCenters(j)[i];
        pushMove(src.x, src.y, dst.x, dst.y, fmt(data[i][j]));
      }
    }
    const totalM = M.length || 1;
    const sec2 = Math.min(6, Math.max(1.8, 1 + totalM * .08));
    M.forEach((m, idx) => {
      m.start = .1 + idx / totalM * .65;
      m.dur = .22 / Math.max(1, Math.sqrt(totalM));
      m.end = m.start + m.dur;
    });
    const quadPoint = (x1, y1, x2, y2, b, t) => {
      const mx = (x1 + x2) / 2 + (y2 - y1) * b, my = (y1 + y2) / 2 - (x2 - x1) * b, s = 1 - t;
      return [s * s * x1 + 2 * s * t * mx + t * t * x2, s * s * y1 + 2 * s * t * my + t * t * y2];
    };
    const drawMoving = (g, u) => {
      M.forEach(m => {
        const p = clamp((u - m.start) / Math.max(.001, m.end - m.start), 0, 1);
        if (p <= 0 || p >= 1) return;
        const ep = out(p);
        const [mx, my] = quadPoint(m.x1, m.y1, m.x2, m.y2, m.bend, ep);
        const alpha = p < .1 ? p / .1 : p > .9 ? (1 - p) / .1 : 1;
        g.cell(mx - tileW / 2, my - tileH / 2, tileW, tileH, { t: m.text, tone: 'cyan', size: tileFont, a: alpha, r: 5, hot: .7 });
      });
    };
    const hotSet = new Set();
    if (op === 'bcast' || op === 'scatter') data[root].forEach((_, j) => hotSet.add(root + ',' + j));
    else data.forEach((r, i) => r.forEach((_, j) => hotSet.add(i + ',' + j)));
    const L = isReduction || op === 'bcast' ? data[root].length : 0;
    const Lred = isReduction ? data[0].length : 0;
    const all = data.flat();
    let t1, t2, t3;
    if (op === 'bcast') {
      t1 = `Before the call only <b>P${root}</b> holds ${L} value${single(L)}. The other ${n - 1} rank${single(n - 1)} hold nothing.`;
      t2 = `<b>P${root}</b> sends the data to every rank. Each rank gets the same copy.`;
      t3 = `After the call every rank holds <b>${fmtArr(data[root])}</b>.`;
    } else if (op === 'scatter') {
      t1 = `Before the call all <b>${n}</b> values sit in <b>P${root}</b>. Each rank will receive one.`;
      t2 = `<b>P${root}</b> sends value i to rank i. The root keeps its own part.`;
      t3 = `After the call rank i holds value i. Each rank has exactly one value.`;
    } else if (op === 'gather') {
      t1 = `Before the call each rank holds its own buffer. The root is <b>P${root}</b>.`;
      t2 = `Every rank sends its data to <b>P${root}</b> in rank order. Only the root receives.`;
      t3 = `Only <b>P${root}</b> holds the result <b>${fmtArr(result[root])}</b>. The other ranks end with nothing.`;
    } else if (op === 'allgather') {
      t1 = `Before the call each rank holds its own buffer. All ranks will end with the same gathered result.`;
      t2 = `Each rank sends its data to every rank. The gathered order has <b>${all.length}</b> values at each rank.`;
      t3 = `After the call every rank holds the same <b>${all.length}</b> values.`;
    } else if (op === 'reduce') {
      t1 = `Before the call each rank holds an array of length <b>${Lred}</b>. The root is <b>P${root}</b>.`;
      t2 = `All ranks send their values to <b>P${root}</b>. The combine step applies ${fn} element by element.`;
      t3 = `Only <b>P${root}</b> has the result. The other ranks end with an empty array.`;
    } else if (op === 'allreduce') {
      t1 = `Before the call each rank holds an array of length <b>${Lred}</b>. All ranks will combine with ${fn}.`;
      t2 = `All ranks send their values to the combine step. The same ${fn} result goes back to every rank.`;
      t3 = `After the call every rank holds the same combined result.`;
    } else if (op === 'scan') {
      t1 = `Before the call each rank holds an array of length <b>${Lred}</b>. Rank i will hold the running ${fn} of ranks 0 to i.`;
      t2 = `For rank i the combine step uses ranks 0 to i. Each rank keeps its own cumulative result.`;
      t3 = `After the call rank i holds the running result 0 to i. The last rank has <b>${fmtArr(result[n - 1])}</b>.`;
    } else {
      t1 = `Before the call each rank holds <b>${n}</b> values. Value j of rank i will travel to rank j.`;
      t2 = `Value j of rank i travels to rank j. The values are transposed.`;
      t3 = `After the call each rank holds the transposed column.`;
    }
    const steps = [
      { text: t1, sec: 1.8, draw: (g, u) => { const a = out(u); drawTopLabels(g, a); drawRankLabels(g, a); drawBefore(g, a, null, false); drawAfterSlots(g, a * .4); drawRootFrames(g, a); drawRowSeparators(g, a); } },
      { text: t2, sec: sec2, draw: (g, u) => { const afterA = out(seg(u, .5, 1)), fa = out(seg(u, .4, 1)); drawTopLabels(g, 1); drawRankLabels(g, 1); drawAfterSlots(g, .5); drawBefore(g, .8, hotSet, false); drawAfter(g, afterA); drawMoving(g, u); drawRootFrames(g, 1); drawFormula(g, fa); drawRowSeparators(g, 1); } },
      { text: t3, sec: 2, draw: (g, u) => { const fu = out(u); drawTopLabels(g, 1); drawRankLabels(g, 1); drawBefore(g, .45, null, false); drawAfter(g, 1); drawRootFrames(g, 1); drawFormula(g, 1 - fu); drawRowSeparators(g, 1); } }
    ];
    return { w, h, steps, result };
  }
});

Scene.add('descent', {
  check(sp) {
    if (!sp || typeof sp !== 'object') return 'descent needs a spec';
    const { a, c, w, lr, n } = sp;
    if (typeof a !== 'number' || !isFinite(a) || a <= 0) return 'a must be positive';
    if (typeof c !== 'number' || !isFinite(c)) return 'c must be a number';
    if (typeof w !== 'number' || !isFinite(w)) return 'w must be a number';
    if (typeof lr !== 'number' || !isFinite(lr) || lr <= 0) return 'lr must be positive';
    if (!Number.isInteger(n) || n < 1 || n > 6) return 'n must be a whole number from 1 to 6';
    return '';
  },
  build(sp, tall) {
    const { nf, seg, out, clamp, mix } = Scene.H;
    const a = sp.a, c = sp.c, w0 = sp.w, lr = sp.lr, n = sp.n;
    const P = [w0];
    for (let i = 0; i < n; i++) {
      const gr = 2 * a * (P[i] - c);
      P.push(P[i] - lr * gr);
    }
    const factor = lr * 2 * a;
    const D0 = Math.max(Math.abs(w0 - c), 1);
    const R = D0 * 1.3;
    const xMin = c - R, xMax = c + R;
    let maxLoss = Math.max(a * (xMin - c) * (xMin - c), a * (xMax - c) * (xMax - c), 1e-6);
    for (const xi of P) if (xi >= xMin && xi <= xMax) maxLoss = Math.max(maxLoss, a * (xi - c) * (xi - c));
    const yMax = maxLoss * 1.25;
    const w = tall ? 430 : 820, h = tall ? 430 : 450;
    const left = tall ? 44 : 68, right = tall ? 28 : 40, top = tall ? 60 : 64, bottom = tall ? 56 : 64;
    const pw = w - left - right, ph = h - top - bottom;
    const sx = x => left + (x - xMin) / (xMax - xMin) * pw;
    const sy = loss => top + (1 - loss / yMax) * ph;
    const L = x => a * (x - c) * (x - c);
    const sl = x => 2 * a * (x - c);
    const ty1 = 8, ty2 = 26, ty3 = 44;

    function drawAll(g, curX, prevCount) {
      const N = 120, pts = [];
      for (let i = 0; i <= N; i++) {
        const xv = xMin + (xMax - xMin) * i / N;
        pts.push([sx(xv), sy(L(xv))]);
      }
      const ctx = g.x;
      ctx.save();
      ctx.globalAlpha *= .35;
      const grad = ctx.createLinearGradient(0, top, 0, sy(0));
      grad.addColorStop(0, 'rgba(31,157,240,.55)');
      grad.addColorStop(1, 'rgba(0,20,40,.05)');
      ctx.beginPath();
      pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.lineTo(sx(xMax), sy(0));
      ctx.lineTo(sx(xMin), sy(0));
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
      g.path(pts, { tone: 'blue', w: 3 });
      const axisY = sy(0);
      g.line(left, axisY, left + pw, axisY, { tone: 'deep', a: .4, w: 1.5 });
      const rawStep = (xMax - xMin) / (tall ? 3 : 5);
      const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
      const norm = rawStep / mag;
      const step = norm < 1.5 ? mag : norm < 3.5 ? 2 * mag : norm < 7.5 ? 5 * mag : 10 * mag;
      const dec = step < 1 ? 1 : 0;
      for (let v = Math.ceil(xMin / step) * step; v <= xMax + 1e-9; v += step) {
        const xp = sx(v);
        g.line(xp, axisY - 4, xp, axisY + 4, { tone: 'deep', a: .6, w: 1.2 });
        g.text(xp, axisY + 18, nf(v, dec), { size: 11, tone: 'deep' });
      }
      g.text(left + pw + 5, axisY, 'w', { align: 'l', size: 15, tone: 'deep' });
      for (let i = 0; i < prevCount && i <= n; i++) {
        const xi = P[i];
        if (xi < xMin - .01 || xi > xMax + .01) continue;
        const xp = sx(xi), yp = sy(L(xi));
        const oy = (i % 2 === 0 ? -8 : 12);
        g.dot(xp, yp, 5, { tone: 'blue', a: .4, hot: 0 });
        g.text(xp + 6, yp + oy, String(i), { size: 12, align: 'l', tone: 'deep', a: .7 });
      }
      const bx = sx(curX), by = sy(L(curX));
      const dx = Math.max((xMax - xMin) * .07, .2);
      const x1 = Math.max(xMin, curX - dx), x2 = Math.min(xMax, curX + dx);
      if (x2 > x1) g.line(sx(x1), sy(L(x1)), sx(x2), sy(L(x2)), { tone: 'blue', w: 2.4, a: .9 });
      g.dot(bx, by, 8, { tone: 'cyan', hot: .8 });
    }

    const step1 = {
      text: `Start at w = <b>${nf(w0)}</b>. The loss is <b>${nf(L(w0), 2)}</b> and the slope is <b>${nf(sl(w0), 2)}</b>. The slope is the instant change in loss per unit of w.`,
      sec: 1.8,
      draw(g, u) {
        drawAll(g, P[0], 0);
        const t = out(seg(u, .2, 1));
        if (t <= .01) return;
        g.text(left, ty1, `w ${nf(P[0])}`, { align: 'l', size: 14, tone: 'white', a: t });
        g.text(left, ty2, `loss ${nf(L(P[0]), 2)}`, { align: 'l', size: 14, tone: 'white', a: t });
        g.text(left, ty3, `slope ${nf(sl(P[0]), 2)}`, { align: 'l', size: 14, tone: 'white', a: t });
      }
    };

    const s0 = sl(P[0]);
    const step2 = {
      text: `First update: ${nf(w0)} − ${nf(lr)} × slope = ${nf(w0)} − ${nf(lr)} × (${nf(s0, 2)}) = <b>${nf(P[1])}</b>. The ball follows the curve to the new w.`,
      sec: 3,
      draw(g, u) {
        const t = out(u);
        const curX = mix(P[0], P[1], t);
        const prevCount = u > .02 ? 1 : 0;
        drawAll(g, curX, prevCount);
        const old = 1 - seg(u, .1, .3);
        const tt = out(seg(u, .35, .95));
        if (old > .01) {
          g.text(left, ty1, `w ${nf(P[0])}`, { align: 'l', size: 14, tone: 'white', a: old });
          g.text(left, ty2, `loss ${nf(L(P[0]), 2)}`, { align: 'l', size: 14, tone: 'white', a: old });
          g.text(left, ty3, `slope ${nf(sl(P[0]), 2)}`, { align: 'l', size: 14, tone: 'white', a: old });
        }
        if (tt > .01) {
          g.text(left, ty1, `w ${nf(P[1])}`, { align: 'l', size: 14, tone: 'white', a: tt });
          g.text(left, ty2, `loss ${nf(L(P[1]), 2)}`, { align: 'l', size: 14, tone: 'white', a: tt });
          g.text(left, ty3, `slope ${nf(sl(P[1]), 2)}`, { align: 'l', size: 14, tone: 'white', a: tt });
        }
      }
    };

    const step3 = {
      text: `Repeat the same update ${n - 1} more time${n - 1 > 1 ? 's' : ''}: subtract lr × slope from the current w. The tangent at the current point gives the direction.`,
      sec: Math.min(7, 1.2 + (n - 1) * 1.1),
      draw(g, u) {
        const total = n - 1;
        const prog = clamp(u * total, 0, total - 1e-9);
        const segIdx = Math.min(total - 1, Math.floor(prog));
        const local = prog - segIdx;
        const src = segIdx + 1;
        const dst = src + 1;
        const t = out(local);
        const curX = mix(P[src], P[dst], t);
        drawAll(g, curX, src);
        g.text(left, ty1, `w ${nf(curX, 2)}`, { align: 'l', size: 14, tone: 'white' });
        g.text(left, ty2, `loss ${nf(L(curX), 2)}`, { align: 'l', size: 14, tone: 'white' });
        g.text(left, ty3, `slope ${nf(sl(curX), 2)}`, { align: 'l', size: 14, tone: 'white' });
      }
    };

    let why;
    if (factor < 1) why = `lr × 2a is <b>${nf(factor, 2)}</b>, below 1, so it creeps towards the lowest point from one side.`;
    else if (Math.abs(factor - 1) < 1e-9) why = `lr × 2a equals <b>1</b>, so it lands in one step.`;
    else if (factor < 2) why = `lr × 2a is <b>${nf(factor, 2)}</b>, between 1 and 2, so it jumps over the lowest point and still closes in.`;
    else why = `lr × 2a is <b>${nf(factor, 2)}</b>, 2 or more, so every jump lands farther away.`;

    const step4 = {
      text: `Started at ${nf(w0)}. After ${n} update${n > 1 ? 's' : ''}, the last w is <b>${nf(P[n])}</b> and the lowest point is <b>${nf(c)}</b>. ${why}`,
      sec: 3,
      draw(g, u) {
        drawAll(g, P[n], n);
        const t = out(seg(u, .2, 1));
        g.text(left, ty1, `last w ${nf(P[n])}`, { align: 'l', size: 14, tone: 'white', a: t });
        g.text(left, ty2, `lowest ${nf(c)}`, { align: 'l', size: 14, tone: 'white', a: t });
        g.text(left, ty3, `lr × 2a = ${nf(factor, 2)}`, { align: 'l', size: 14, tone: factor >= 2 ? 'amber' : factor === 1 ? 'cyan' : 'blue', a: t });
      }
    };

    const steps = [step1, step2, ...(n > 1 ? [step3] : []), step4];
    const knobs = sp.knob ? [{ key: 'lr', label: 'Learning rate', min: .02, max: 1.2, step: .02 }] : [];
    return { w, h, steps, knobs, result: { path: P } };
  }
});

/* flow: boxes joined by lines. Numbers travel along the lines, a box shows its value when it is reached */
Scene.add('flow', {
  check(sp) {
    const N = sp.nodes, F = sp.frames, int = Number.isInteger; if (!Array.isArray(N) || N.length < 2 || N.length > 12) return 'flow needs 2 to 12 nodes'; const ids = new Set(), at = new Set();
    for (const n of N) { if (!n.id || ids.has(n.id)) return `flow: node id "${n.id}" is missing or used twice`; ids.add(n.id); if (!n.label || String(n.label).length > 14) return `flow: node ${n.id}: label up to 14 letters`; if (n.sub && String(n.sub).length > 16) return `flow: node ${n.id}: sub up to 16 letters`; if (!Array.isArray(n.at) || !int(n.at[0]) || !int(n.at[1]) || n.at[0] < 0 || n.at[0] > 5 || n.at[1] < 0 || n.at[1] > 3) return `flow: node ${n.id}: at is [column 0 to 5, row 0 to 3]`; if (at.has(n.at.join())) return `flow: two nodes at ${n.at}`; at.add(n.at.join()); }
    const K = sp.links, has = l => Array.isArray(l) && ids.has(l[0]) && ids.has(l[1]); if (!Array.isArray(K) || !K.length || !K.every(has)) return 'flow: links are [from id, to id]'; const ks = new Set(K.map(l => l[0] + '>' + l[1]));
    if (!Array.isArray(F) || F.length < 2 || F.length > 7) return 'flow needs 2 to 7 frames';
    for (const [i, f] of F.entries()) { if (!f.text || String(f.text).length > 200) return `flow: frame ${i + 1} needs a text up to 200 letters`; for (const l of f.go || []) if (!has(l) || !ks.has(l[0] + '>' + l[1])) return `flow: frame ${i + 1}: ${l} is not one of the links`; for (const [k, v] of Object.entries(f.set || {})) { if (!ids.has(k)) return `flow: frame ${i + 1}: no node ${k}`; if (String(v).length > 18) return `flow: frame ${i + 1}: value "${v}" is over 18 letters`; } if ((f.off || []).some(k => !ids.has(k))) return `flow: frame ${i + 1}: off names an unknown node`; if (!(f.go || []).length && !Object.keys(f.set || {}).length && !(f.off || []).length) return `flow: frame ${i + 1} changes nothing`; }
    return '';
  },
  build(sp, tall) {
    const { seg, ease, out, mix } = Scene.H, F = sp.frames, P = n => tall ? [n.at[1], n.at[0]] : n.at, cs = Math.max(...sp.nodes.map(n => P(n)[0])) + 1, rs = Math.max(...sp.nodes.map(n => P(n)[1])) + 1, w = tall ? 440 : 860, dx = w / cs, bw = Math.min(dx * (tall ? .78 : .8), 168), bh = 60, dy = Math.max(bh + (tall ? 34 : 42), Math.min(120, 380 / rs)), h = rs * dy + 8, pos = {}; sp.nodes.forEach(n => { const p = P(n); pos[n.id] = [(p[0] + .5) * dx, (p[1] + .5) * dy + 4]; });
    const ends = (a, b) => { const [x1, y1] = pos[a], [x2, y2] = pos[b], X = x2 - x1, Y = y2 - y1, t = Math.min(Math.abs(X) > .1 ? (bw / 2 + 4) / Math.abs(X) : 9, Math.abs(Y) > .1 ? (bh / 2 + 4) / Math.abs(Y) : 9); return [x1 + X * t, y1 + Y * t, x2 - X * t * 1.12, y2 - Y * t * 1.12]; };
    /* a line that would run through another box is bent around it */
    const bend = (a, b) => { const [x1, y1] = pos[a], [x2, y2] = pos[b]; for (const n of sp.nodes) { if (n.id === a || n.id === b) continue; const [x, y] = pos[n.id], L = (x2 - x1) ** 2 + (y2 - y1) ** 2, t = ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / L; if (t > .1 && t < .9 && Math.hypot(x1 + t * (x2 - x1) - x, y1 + t * (y2 - y1) - y) < bh * .55) return Math.min(.5, 150 / Math.sqrt(L)); } return 0; };
    const curve = (a, b) => { const [x1, y1] = pos[a], [x2, y2] = pos[b], k = bend(a, b); if (!k) return [...ends(a, b), 0]; const up = !tall, s = up ? Math.sign(x2 - x1) || 1 : Math.sign(y2 - y1) || 1; return up ? [x1, y1 - bh / 2 - 3, x2, y2 - bh / 2 - 8, k * s] : [x1 + bw / 2 + 3, y1, x2 + bw / 2 + 8, y2, Math.max(.22, k) * s]; };
    const steps = F.map((f, i) => { const V = {}, O = new Set(), done = new Set(); for (let j = 0; j < i; j++) { Object.assign(V, F[j].set || {}); (F[j].off || []).forEach(k => O.add(k)); (F[j].go || []).forEach(l => done.add(l.join('>'))); } const go = new Set((f.go || []).map(l => l.join('>'))), src = new Set((f.go || []).map(l => l[0])), set = f.set || {}, off = new Set(f.off || []);
      return { text: String(f.text), sec: 2.8, draw: (g, u) => {
        sp.links.forEach(l => { const k = l.join('>'), [x1, y1, x2, y2, b] = curve(l[0], l[1]); g.arrow(x1, y1, x2, y2, { tone: 'deep', a: done.has(k) ? .75 : .3, w: 2, bend: b, head: 8 }); if (go.has(k)) { const t = ease(seg(u, .08, .6)); g.arrow(x1, y1, x2, y2, { tone: 'cyan', u: t, bend: b, w: 3 }); if (t > 0 && t < 1) { const mx = (x1 + x2) / 2 + (y2 - y1) * b, my = (y1 + y2) / 2 - (x2 - x1) * b; g.dot((1 - t) ** 2 * x1 + 2 * t * (1 - t) * mx + t * t * x2, (1 - t) ** 2 * y1 + 2 * t * (1 - t) * my + t * t * y2, 7, { hot: 1 }); } } });
        sp.nodes.forEach(n => { const [x, y] = pos[n.id], neu = n.id in set, t = neu ? out(seg(u, .58, .85)) : 0, v = neu && t > .2 ? set[n.id] : V[n.id], low = v === undefined ? n.sub : v, gone = O.has(n.id) || off.has(n.id) && u > .5, z = q => Math.min(16, bw * 1.62 / Math.max(6, String(q).length));
          g.cell(x - bw / 2, y - bh / 2, bw, bh, { tone: gone ? 'off' : neu && t > .2 ? 'blue' : 'deep', hot: neu ? t * .9 : src.has(n.id) ? .45 * (1 - seg(u, .5, .8)) : 0, a: gone ? .5 : 1, r: 10 }); if (low === undefined || low === '') g.text(x, y, n.label, { size: Math.min(17, z(n.label)), bold: 1, inside: 1 }); else { g.text(x, y - 13, n.label, { size: Math.min(14, z(n.label)), tone: 'deep', inside: 1 }); g.text(x, y + 12, String(low).replace(/-(?=[\d.])/g, '−'), { size: z(low), bold: 1, tone: v === undefined ? 'deep' : 'white', inside: 1 }); } }); } }; });
    return { w, h, steps, result: null };
  }
});

/* gauss: sampling a latent value and the KL cost */
Scene.add('gauss', {
  check(sp) {
    if (!sp || typeof sp !== 'object') return 'gauss needs mu, sigma and eps';
    const { mu, sigma, eps } = sp;
    if (typeof mu !== 'number' || !isFinite(mu)) return 'gauss needs a number mu';
    if (typeof sigma !== 'number' || !isFinite(sigma)) return 'gauss needs a number sigma';
    if (typeof eps !== 'number' || !isFinite(eps)) return 'gauss needs a number eps';
    if (sigma <= 0) return 'sigma must be greater than 0';
    if (sigma > 4) return 'sigma must be at most 4';
    if (Math.abs(mu) > 5) return 'mu must be between −5 and 5';
    if (Math.abs(eps) > 3) return 'eps must be between −3 and 3';
    return '';
  },
  build(sp, tall) {
    const { nf, seg, out, mix } = Scene.H;
    const mu = sp.mu, sigma = sp.sigma, eps = sp.eps;
    const z = mu + sigma * eps;
    const kl = 0.5 * (mu * mu + sigma * sigma - 1 - Math.log(sigma * sigma));
    const zr = z === 0 ? 0 : Math.round(z * 1e10) / 1e10;
    const klr = Math.abs(kl) < 1e-12 ? 0 : Math.round(kl * 1e4) / 1e4;
    const w = tall ? 420 : 820, h = tall ? 430 : 460;
    const left = tall ? 48 : 64, right = w - (tall ? 48 : 64);
    const top = tall ? 64 : 72, axisY = tall ? 308 : 368;
    const tail = 3.6;
    const raw = [-tail, tail, eps, sigma * eps, z, mu - tail * sigma, mu + tail * sigma];
    const xMin = Math.min(...raw) - 0.5, xMax = Math.max(...raw) + 0.5;
    const X = v => left + (v - xMin) / (xMax - xMin) * (right - left);
    const dens = (x, m, s) => Math.exp(-((x - m) / s) * ((x - m) / s) / 2) / (s * Math.sqrt(2 * Math.PI));
    const maxStd = 1 / Math.sqrt(2 * Math.PI), maxSig = 1 / (sigma * Math.sqrt(2 * Math.PI));
    const yMax = Math.max(0.5, maxStd, maxSig) * 1.08;
    const Y = d => axisY - (d / yMax) * (axisY - top);
    const pts = (m, s) => {
      const n = 150, p = [];
      for (let i = 0; i <= n; i++) {
        const v = xMin + (xMax - xMin) * i / n;
        p.push([X(v), Y(dens(v, m, s))]);
      }
      return p;
    };
    const curve = (g, m, s, o = {}) => {
      const p = pts(m, s);
      if (o.fill && o.fillA > .01) {
        const poly = [[X(xMin), axisY], ...p, [X(xMax), axisY]];
        g.path(poly, { fill: true, tone: o.tone, a: o.fillA, w: 0 });
      }
      g.path(p, { tone: o.tone, a: o.a === undefined ? 1 : o.a, w: o.w || 2.6 });
    };
    const axis = g => {
      g.line(left, top, left, axisY, { tone: 'deep', a: .18 });
      g.line(left, axisY, right, axisY, { tone: 'deep', a: .5 });
      const target = tall ? 4 : 6;
      const rough = (xMax - xMin) / target;
      const ex = Math.pow(10, Math.floor(Math.log(rough) / Math.LN10));
      const m = rough / ex;
      const f = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
      const step = f * ex;
      for (let v = Math.ceil(xMin / step) * step; v <= xMax + 1e-9; v += step) {
        const x = X(v);
        g.line(x, axisY - 4, x, axisY + 4, { tone: 'deep', a: .65 });
        g.text(x, axisY + 17, nf(v, step < 1 ? 1 : 0), { size: tall ? 12 : 13, tone: 'deep' });
      }
    };
    const dot = (g, v, a = 1) => { g.dot(X(v), axisY, 7, { tone: 'cyan', hot: .9, a }); };
    const same = Math.abs(mu) < 1e-9 && Math.abs(sigma - 1) < 1e-9;
    const steps = [
      { text: `The prior is the standard normal N(0,1). One random draw is ε = <b>${nf(eps)}</b>.`, sec: 1.8,
        draw: (g, u) => { axis(g); const t = out(u); curve(g, 0, 1, { tone: 'blue', a: .8 * t, w: 2.4 }); if (u > .02) dot(g, eps, t); } },
      { text: `Multiply by σ. The curve and the dot stretch or shrink around 0: σ × ε = ${nf(sigma)} × ${nf(eps)} = <b>${nf(sigma * eps)}</b>.`, sec: 2.2,
        draw: (g, u) => { axis(g); const t = out(u), sd = mix(1, sigma, t), ex = mix(eps, sigma * eps, t); curve(g, 0, sd, { tone: 'blue', a: .8 * (1 - t), w: 2.4 }); curve(g, 0, sd, { tone: 'cyan', a: t, w: 2.8, fill: true, fillA: .18 * t }); dot(g, ex); } },
      { text: `Add μ to slide them to the sample: z = ${nf(mu)} + ${nf(sigma)} × ${nf(eps)} = <b>${nf(zr)}</b>.`, sec: 2.2,
        draw: (g, u) => { axis(g); const t = out(u), m = mix(0, mu, t), ex = mix(sigma * eps, z, t); curve(g, m, sigma, { tone: 'cyan', a: 1, w: 2.8, fill: true, fillA: .18 }); dot(g, ex); } },
      { text: 'ε is the random draw and has nothing to learn. μ and σ are plain numbers in z = μ + σ × ε, so a gradient can reach them.', sec: 2.6,
        draw: (g, u) => { axis(g); curve(g, mu, sigma, { tone: 'cyan', a: 1, w: 2.8, fill: true, fillA: .18 }); dot(g, z); const t = out(seg(u, .1, .6)), fade = 1 - seg(u, .78, 1), a = t * fade; if (a > .01) { g.text(w / 2, 28, 'ε is random and has nothing to learn', { size: 15, tone: 'white', a }); g.text(w / 2, 48, 'μ and σ are plain numbers, so a gradient can reach them', { size: 15, tone: 'cyan', a }); } } },
      { text: same ? `KL = 0.5 × (${nf(mu * mu)} + ${nf(sigma * sigma)} − 1 − ln ${nf(sigma * sigma)}) = <b>0</b>, so the curves are the same.`
                  : `KL = 0.5 × (${nf(mu * mu)} + ${nf(sigma * sigma)} − 1 − ln ${nf(sigma * sigma)}) = <b>${nf(klr, 4)}</b>. The shaded gap is that cost.`, sec: 2.8,
        draw: (g, u) => { axis(g); const t = out(u); if (!same && t > .01) { const a = pts(0, 1), b = pts(mu, sigma).reverse(); g.path(a.concat(b), { fill: true, tone: 'amber', a: .35 * t, w: 0 }); } curve(g, 0, 1, { tone: 'blue', a: .85 * t, w: 2.4 }); curve(g, mu, sigma, { tone: 'cyan', a: 1, w: 2.8, fill: true, fillA: .18 }); dot(g, z); } }
    ];
    const knobs = !sp.knob ? [] : [
      { key: 'mu', label: 'μ', min: -5, max: 5, step: .1 },
      { key: 'sigma', label: 'σ', min: .1, max: 4, step: .1 }
    ];
    return { w, h, steps, knobs, result: { z: zr, kl: klr } };
  }
});

/* grid: a table of cells and what happens in it, frame by frame: a window that jumps, cells that are read, cells that are filled */
Scene.add('grid', {
  check(sp) {
    const R = sp.rows, C = sp.cols, F = sp.frames, int = Number.isInteger, inn = p => Array.isArray(p) && int(p[0]) && int(p[1]) && p[0] >= 0 && p[1] >= 0 && p[0] < R && p[1] < C;
    if (!int(R) || !int(C) || R < 1 || C < 2 || R > 14 || C > 16) return 'grid needs rows (1 to 14) and cols (2 to 16)';
    if (sp.vals && (!Array.isArray(sp.vals) || sp.vals.length !== R || sp.vals.some(r => !Array.isArray(r) || r.length !== C))) return `grid: vals must be ${R} rows of ${C} entries ("" for an empty cell)`;
    const all = [].concat(...(sp.vals || []), ...(F || []).map(f => (f.set || []).map(s => s[2]))), lim = C > 10 ? 4 : C > 6 ? 6 : 8; const long = all.find(v => String(v).length > lim); if (long !== undefined) return `grid: "${long}" is too long, with ${C} columns a cell holds ${lim} letters`;
    if (sp.rn && (sp.rn.length !== R || sp.rn.some(t => String(t).length > 10))) return 'grid: rn needs one name for each row, up to 10 letters'; if (sp.cn && (sp.cn.length !== C || sp.cn.some(t => String(t).length > lim))) return `grid: cn needs one name for each column, up to ${lim} letters`;
    if (!Array.isArray(F) || F.length < 2 || F.length > 7) return 'grid needs 2 to 7 frames';
    for (const [i, f] of F.entries()) { if (!f.text || String(f.text).length > 200) return `grid: frame ${i + 1} needs a text up to 200 letters`; if (f.out && String(f.out).length > 44) return `grid: frame ${i + 1}: out has up to 44 letters`; if (f.box && !(f.box.length === 4 && f.box.every(int) && f.box[2] > 0 && f.box[3] > 0 && f.box[0] >= 0 && f.box[1] >= 0 && f.box[0] + f.box[2] <= R && f.box[1] + f.box[3] <= C)) return `grid: frame ${i + 1}: box is [first row, first column, height, width] inside the grid`; for (const k of ['on', 'off', 'mark']) if (f[k] && !f[k].every(inn)) return `grid: frame ${i + 1}: ${k} has a cell outside the grid`; if (f.set && !f.set.every(inn)) return `grid: frame ${i + 1}: set has a cell outside the grid`; if (!f.box && !(f.on || []).length && !(f.off || []).length && !(f.mark || []).length && !(f.set || []).length) return `grid: frame ${i + 1} changes nothing`; }
    return '';
  },
  build(sp, tall) {
    const { seg, ease, out, mix } = Scene.H, R = sp.rows, C = sp.cols, F = sp.frames, w = tall ? 420 : 820, L = sp.rn ? Math.min(110, 20 + 9 * Math.max(...sp.rn.map(t => String(t).length))) : 14, T = sp.cn ? 34 : 14, H = tall ? 340 : 390, s = Math.min((w - L - 14) / C, H / R, 74), long = Math.max(0, ...[].concat(...(sp.vals || []), ...F.map(f => (f.set || []).map(q => q[2])), sp.cn || []).map(v => String(v).length)), sx = long > 3 ? Math.min((w - L - 14) / C, s * 2.1, Math.max(s, 24 + long * 12)) : s, x0 = L + (w - L - 14 - sx * C) / 2, y0 = T, h = y0 + s * R + 44, key = (r, c) => r * C + c;
    const state = i => { const V = {}, O = new Set(); (sp.vals || []).forEach((r, a) => r.forEach((v, b) => { if (v !== '' && v !== null) V[key(a, b)] = v; })); for (let j = 0; j < i; j++) { (F[j].set || []).forEach(q => V[key(q[0], q[1])] = q[2]); (F[j].off || []).forEach(q => O.add(key(q[0], q[1]))); } return [V, O]; };
    const nice = v => typeof v === 'number' ? String(v).replace('-', '−') : v;
    const steps = F.map((f, i) => { const [V, O] = state(i), on = new Set((f.on || []).map(q => key(q[0], q[1]))), mk = new Set((f.mark || []).map(q => key(q[0], q[1]))), off = new Set((f.off || []).map(q => key(q[0], q[1]))), set = new Map((f.set || []).map((q, n) => [key(q[0], q[1]), [q[2], n]])), N = set.size; let prev = null; for (let j = i - 1; j >= 0 && !prev; j--) prev = F[j].box; const quiet = on.size + mk.size > 0;
      return { text: String(f.text), sec: 2.6, draw: (g, u) => {
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const k = key(r, c), gone = O.has(k) ? 1 : off.has(k) ? seg(u, .3, .7) : 0, S = set.get(k), t = S ? out(seg(u, .45 + .4 * S[1] / N, .6 + .4 * S[1] / N)) : 0, v = S && t > .3 ? S[0] : V[k], hot = on.has(k) ? ease(seg(u, .1, .4)) : 0, tone = S && t > .3 ? 'cyan' : mk.has(k) ? 'amber' : on.has(k) ? 'blue' : 'deep';
          g.cell(x0 + c * sx + 2, y0 + r * s + 2, sx - 4, s - 4, { t: v === undefined ? '' : nice(v), tone: gone > .5 ? 'off' : tone, hot: S ? .8 * t : hot * .7, a: gone > .5 ? .5 : quiet && !on.has(k) && !mk.has(k) && !S ? .62 : 1, size: Math.min(20, s * .42, sx * 1.55 / Math.max(2, String(v === undefined ? '' : v).length)) }); }
        (sp.cn || []).forEach((t, c) => g.text(x0 + (c + .5) * sx, y0 - 15, t, { size: 13, tone: 'deep' })); (sp.rn || []).forEach((t, r) => g.text(x0 - 9, y0 + (r + .5) * s, t, { size: 13, align: 'r', tone: 'deep' }));
        const b = f.box; if (b) { const p = prev || b, m = ease(seg(u, 0, .4)), q = b.map((z, n) => mix(p[n], z, m)); g.frame(x0 + q[1] * sx, y0 + q[0] * s, q[3] * sx, q[2] * s, { w: 3.5 }); } else if (prev) g.frame(x0 + prev[1] * sx, y0 + prev[0] * s, prev[3] * sx, prev[2] * s, { w: 2, a: .3 });
        if (f.out) g.text(w / 2, h - 18, f.out, { size: 18, tone: 'cyan', bold: 1, a: out(seg(u, .5, .85)) }); } }; });
    return { w, h, steps, result: null };
  }
});

/* CUDA block and thread indices. */
Scene.add('index', {
  check(sp) {
    if (!sp || typeof sp !== 'object') return 'index needs blocks and threads';
    const { blocks, threads, b, t, n } = sp;
    const isArr = a => Array.isArray(a);
    const dim = (a, lo, hi) => isArr(a) && (a.length === 1 || a.length === 2) && a.every(x => Number.isInteger(x) && x >= lo && x <= hi);
    if (!dim(blocks, 1, 4)) return 'blocks must be [x] or [x,y], each 1..4';
    if (!dim(threads, 1, 5)) return 'threads must be [x] or [x,y], each 1..5';
    if (blocks.length !== threads.length) return 'blocks and threads must have the same shape';
    if (!isArr(b) || b.length !== blocks.length) return 'b must match the blocks shape';
    if (!isArr(t) || t.length !== threads.length) return 't must match the threads shape';
    for (let k = 0; k < blocks.length; k++) {
      if (!Number.isInteger(b[k]) || b[k] < 0 || b[k] >= blocks[k]) return 'b is outside block grid';
      if (!Number.isInteger(t[k]) || t[k] < 0 || t[k] >= threads[k]) return 't is outside thread block';
    }
    const total = blocks.reduce((a, v) => a * v, 1) * threads.reduce((a, v) => a * v, 1);
    if (n !== undefined) {
      if (blocks.length !== 1) return 'n is only for 1D';
      if (!Number.isInteger(n) || n < 1 || n > total) return `n must be 1..${total}`;
    }
    return '';
  },
  build(sp, tall) {
    const { seg, out, ease } = Scene.H;
    const B = sp.blocks, T = sp.threads, b = sp.b, t = sp.t, n = sp.n;
    const is1 = B.length === 1;
    const Bx = B[0], By = is1 ? 1 : B[1];
    const Tx = T[0], Ty = is1 ? 1 : T[1];
    const W = Bx * Tx, rows = By * Ty;
    const tpb = Tx * Ty, total = W * rows;
    const blk = is1 ? b[0] : b[1] * Bx + b[0];
    const selTx = t[0], selTy = is1 ? 0 : t[1];
    const selGx = b[0] * Tx + selTx;
    const selGy = is1 ? 0 : b[1] * Ty + selTy;
    const selI = is1 ? selGx : selGy * W + selGx;
    const prevCount = blk * tpb;

    const w = tall ? 420 : 820, h = tall ? 440 : 430;
    const margin = tall ? 22 : 28, top = tall ? 54 : 58;
    const bottom = is1 ? (tall ? 64 : 64) : (tall ? 26 : 24);
    const pad = 5, gap = tall ? 4 : 5;
    const availW = w - 2 * margin, availH = h - top - bottom;
    const s = Math.min(46, Math.max(8, Math.min(
      (availW - 2 * Bx * pad - (Bx - 1) * gap) / (Bx * Tx),
      (availH - 2 * By * pad - (By - 1) * gap) / (By * Ty)
    )));
    const bw = Tx * s + 2 * pad, bh = Ty * s + 2 * pad;
    const gridW = Bx * bw + (Bx - 1) * gap, gridH = By * bh + (By - 1) * gap;
    const dataH = 26, dataGap = tall ? 44 : 50;
    const groupH = is1 ? gridH + dataGap + dataH : 0;
    const gy0 = is1 ? top + Math.max(16, (availH - groupH) / 2) : top + (availH - gridH) / 2;
    const gx0 = (w - gridW) / 2;
    const dataY = is1 ? gy0 + gridH + dataGap : 0;

    const bxPos = i => gx0 + i * (bw + gap);
    const byPos = j => gy0 + j * (bh + gap);
    const tileX = (bx, tx) => bxPos(bx) + pad + tx * s;
    const tileY = (by, ty) => byPos(by) + pad + ty * s;
    const tileC = (bx, by, tx, ty) => [tileX(bx, tx) + s / 2, tileY(by, ty) + s / 2];
    const blockLabel = (bx, by) => is1 ? String(bx) : `${bx},${by}`;
    const thrLabel = (tx, ty) => is1 ? (s >= 20 ? String(tx) : '') : (s >= 34 ? `${tx},${ty}` : '');

    const litFrame = (g, x, y, w, h, a) => {
      if (a <= .01) return;
      const lw = 2.5;
      g.line(x, y, x + w, y, { tone: 'cyan', w: lw, a });
      g.line(x + w, y, x + w, y + h, { tone: 'cyan', w: lw, a });
      g.line(x + w, y + h, x, y + h, { tone: 'cyan', w: lw, a });
      g.line(x, y + h, x, y, { tone: 'cyan', w: lw, a });
    };

    function drawCore(g, o = {}) {
      const fade = o.fade === undefined ? 1 : o.fade;
      const blockHot = o.blockHot || 0;
      const chosenHot = o.chosenHot || 0;
      const prev = o.prev === undefined ? 0 : o.prev;
      const rowCol = o.rowCol;
      const idleA = o.idleA || 0;

      for (let by = 0; by < By; by++) {
        for (let bx = 0; bx < Bx; bx++) {
          const bl = by * Bx + bx, X = bxPos(bx), Y = byPos(by);
          g.cell(X, Y, bw, bh, { tone: 'off', a: 0.45 * fade, r: Math.min(8, bw * .08), t: '' });
          if (bl === blk && blockHot > .01) litFrame(g, X, Y, bw, bh, blockHot * .95);
          g.text(X + bw / 2, Y - 7, blockLabel(bx, by), { size: Math.max(11, Math.min(15, s * .55)), tone: 'deep', bold: 1, a: fade });
        }
      }

      for (let by = 0; by < By; by++) {
        for (let bx = 0; bx < Bx; bx++) {
          const bl = by * Bx + bx, isPrevBlock = bl < blk;
          for (let ty = 0; ty < Ty; ty++) {
            for (let tx = 0; tx < Tx; tx++) {
              const X = tileX(bx, tx), Y = tileY(by, ty);
              const linear = bl * tpb + (is1 ? tx : ty * Tx + tx);
              const chosen = bl === blk && tx === selTx && ty === selTy;
              const idle = is1 && n !== undefined && linear >= n;
              let tone = 'deep', a = 1, hot = 0;
              if (chosen && chosenHot > .01) { tone = 'cyan'; hot = chosenHot; }
              else if (isPrevBlock && prev) {
                const p = typeof prev === 'function' ? prev(linear) : prev;
                if (p > .01) { tone = 'cyan'; a = .25 + .75 * p; hot = .2 * p; }
              }
              if (rowCol && !is1) {
                const gx = bx * Tx + tx, gy = by * Ty + ty;
                if (!chosen && !idle && (gx === rowCol.x || gy === rowCol.y) && rowCol.a > .01) {
                  tone = 'cyan'; a = Math.max(a, .3 + .7 * rowCol.a); hot = Math.max(hot, .5 * rowCol.a);
                }
              }
              const size = Math.max(2, s - 1), label = thrLabel(tx, ty), sz = Math.max(6, s * .36);
              g.cell(X, Y, size, size, { t: label, tone, a: a * fade, hot, size: sz });
              if (idle && idleA > .01) {
                g.cell(X, Y, size, size, { t: label, tone: 'amber', a: idleA, hot: .22 * idleA, size: sz });
              }
            }
          }
        }
      }
    }

    function dataRow(g, alpha, arrowU) {
      const dg = 3;
      const dw = Math.max(10, Math.min(34, (w - 50) / total - dg));
      const rowW = total * (dw + dg) - dg;
      const x0 = (w - rowW) / 2, y0 = dataY;
      for (let i = 0; i < total; i++) {
        let tone = 'deep';
        if (n !== undefined && i >= n) tone = 'amber';
        else if (i === selI) tone = 'cyan';
        else tone = 'blue';
        g.cell(x0 + i * (dw + dg), y0, dw, dataH, { t: dw >= 20 ? String(i) : '', tone, a: alpha, hot: i === selI ? 1 : 0, size: Math.min(14, dw * .42) });
      }
      if (n !== undefined && n < total) {
        const bx = x0 + n * (dw + dg) - dg / 2;
        g.line(bx, y0 - 5, bx, y0 + dataH + 5, { tone: 'amber', w: 2, a: alpha });
      }
      const [cx, cy] = tileC(b[0], is1 ? 0 : b[1], selTx, selTy);
      const endX = x0 + selI * (dw + dg) + dw / 2;
      g.arrow(cx, cy + s / 2 + 4, endX, y0, { u: arrowU, tone: 'cyan', w: 2, head: 7 });
    }

    const steps = [];
    steps.push({
      text: is1
        ? `The grid has <b>${Bx} block${Bx > 1 ? 's' : ''}</b> and <b>${T[0]} thread${T[0] > 1 ? 's' : ''}</b> in each, so <b>${total}</b> threads.`
        : `The grid has <b>${Bx} × ${By}</b> blocks and each block has <b>${Tx} × ${Ty}</b> threads. Together there are <b>${total}</b> threads.`,
      sec: 2,
      draw: (g, u) => drawCore(g, { fade: out(u) })
    });

    const prevWord = prevCount === 1 ? 'thread' : 'threads';
    const step2text = prevCount === 0
      ? (is1 ? `Block <b>${b[0]}</b> is the first block. Nothing is counted before it.` : `Block <b>(${b[0]}, ${b[1]})</b> is first. Nothing is counted before it.`)
      : (is1
        ? `Everything before block <b>${b[0]}</b> is counted first: <b>${prevCount}</b> ${prevWord}. This makes the start of block ${b[0]}.`
        : `Block <b>(${b[0]}, ${b[1]})</b> is the one we want. The <b>${prevCount}</b> ${prevWord} in the blocks before it are counted first.`);
    steps.push({
      text: step2text,
      sec: Math.min(7, 1.4 + prevCount * .02),
      draw: (g, u) => {
        const blockHot = out(seg(u, .05, .35));
        const prev = k => ease(seg(u, .3 + .6 * k / Math.max(1, prevCount), .34 + .6 * (k + 1) / Math.max(1, prevCount)));
        drawCore(g, { blockHot, prev });
      }
    });

    steps.push({
      text: is1
        ? `The chosen thread is t = <b>${selTx}</b>. Its linear index is i = b × T + t = <b>${b[0]}</b> × <b>${T[0]}</b> + <b>${selTx}</b> = <b>${selI}</b>.`
        : `The chosen thread is (${selTx}, ${selTy}). Its global place is x = bx × Tx + tx = <b>${b[0]} × ${Tx} + ${selTx} = ${selGx}</b>, and y = by × Ty + ty = <b>${b[1]} × ${Ty} + ${selTy} = ${selGy}</b>.`,
      sec: 2.4,
      draw: (g, u) => drawCore(g, { blockHot: 1, prev: 1, chosenHot: ease(seg(u, .15, .55)) })
    });

    if (is1) {
      const withN = n !== undefined;
      steps.push({
        text: withN
          ? `Data has <b>${n}</b> elements. Threads with i ≥ <b>${n}</b> are amber and do no work. The guard is <b>if (i &lt; n)</b>.`
          : `The linear index i = <b>${selI}</b> selects data element <b>${selI}</b> in the row below.`,
        sec: 2.8,
        draw: (g, u) => {
          drawCore(g, { blockHot: 1, prev: 1, chosenHot: 1, idleA: withN ? out(seg(u, .1, .5)) : 0 });
          dataRow(g, out(seg(u, .1, .5)), ease(seg(u, .45, 1)));
        }
      });
    } else {
      steps.push({
        text: `Row <b>${selGy}</b> times the width <b>${W}</b> plus column <b>${selGx}</b> gives i = <b>${selGy} × ${W} + ${selGx} = ${selI}</b>. That is its place in memory.`,
        sec: 3,
        draw: (g, u) => {
          drawCore(g, { blockHot: 1, prev: 1, chosenHot: 1, rowCol: { x: selGx, y: selGy, a: out(seg(u, .25, .85)) } });
          g.text(w / 2, h - 13, `${selGy} × ${W} + ${selGx} = ${selI}`, { tone: 'cyan', bold: 1, size: Math.max(12, Math.min(16, w / 48)), a: out(seg(u, .35, 1)) });
        }
      });
    }

    const result = is1 ? { i: selI, total } : { x: selGx, y: selGy, i: selI, total };
    if (is1 && n !== undefined) result.idle = total - n;
    return { w, h, steps, result };
  }
});

Scene.add('iou', {
  check(sp) {
    const { num } = Scene.H;
    if (!sp || typeof sp !== 'object') return 'iou needs an object';
    const a = sp.a, b = sp.b;
    if (!num(a) || a.length !== 4) return 'iou: a must have four numbers';
    if (!num(b) || b.length !== 4) return 'iou: b must have four numbers';
    if (a[2] <= a[0] || a[3] <= a[1]) return 'iou: a needs x2 > x1 and y2 > y1';
    if (b[2] <= b[0] || b[3] <= b[1]) return 'iou: b needs x2 > x1 and y2 > y1';
    const na = sp.na === undefined ? 'A' : String(sp.na);
    const nb = sp.nb === undefined ? 'B' : String(sp.nb);
    if (na.length > 12 || nb.length > 12) return 'iou: names up to 12 letters';
    return '';
  },
  build(sp, tall) {
    const { nf, seg, ease, out } = Scene.H;
    const a = sp.a, b = sp.b;
    const na = sp.na === undefined ? 'A' : String(sp.na);
    const nb = sp.nb === undefined ? 'B' : String(sp.nb);
    const aw = a[2] - a[0], ah = a[3] - a[1], bw = b[2] - b[0], bh = b[3] - b[1];
    const areaA = aw * ah, areaB = bw * bh;
    const left = Math.max(a[0], b[0]), right = Math.min(a[2], b[2]);
    const top = Math.max(a[1], b[1]), bottom = Math.min(a[3], b[3]);
    const rawW = right - left, rawH = bottom - top;
    const inter = Math.max(0, rawW) * Math.max(0, rawH);
    const union = areaA + areaB - inter;
    const iou = inter / union;
    const fmt = v => nf(v, 2), iouF = nf(iou, 4);
    const F1 = `A ${fmt(aw)}×${fmt(ah)}=${fmt(areaA)}  B ${fmt(bw)}×${fmt(bh)}=${fmt(areaB)}`;
    const F2 = inter > 0 ? `overlap ${fmt(rawW)}×${fmt(rawH)}=${fmt(inter)}` : 'overlap 0';
    const F3 = `union ${fmt(areaA)}+${fmt(areaB)}−${fmt(inter)}=${fmt(union)}`;
    const F4 = `IoU ${fmt(inter)}÷${fmt(union)}=${iouF}`;
    const w = tall ? 420 : 820, h = tall ? 470 : 460;
    const picX0 = tall ? 104 : 132, picX1 = w - picX0;
    const picY0 = tall ? 54 : 40, picY1 = tall ? 250 : 266;
    const formulaY = tall ? 418 : 410;
    const barX = tall ? 76 : 128, barH = tall ? 24 : 26, barGap = 26;
    const barY1 = tall ? 300 : 316, barY2 = barY1 + barH + barGap;
    const X0 = Math.min(a[0], b[0]), X1 = Math.max(a[2], b[2]);
    const Y0 = Math.min(a[1], b[1]), Y1 = Math.max(a[3], b[3]);
    const dx = X1 - X0 || 1, dy = Y1 - Y0 || 1;
    const sc = Math.min((picX1 - picX0) / dx, (picY1 - picY0) / dy);
    const px0 = (picX0 + picX1 - dx * sc) / 2, py0 = (picY0 + picY1 - dy * sc) / 2;
    const mx = x => px0 + (x - X0) * sc, my = y => py0 + (y - Y0) * sc;
    function drawFormula(g, prev, cur, u) {
      const p = ease(seg(u, .08, .28));
      if (prev) g.text(w / 2, formulaY, prev, { size: 14, tone: 'blue', a: 1 - p });
      if (cur && p > 0) g.text(w / 2, formulaY, cur, { size: 14, tone: 'white', bold: 1, a: p });
    }
    function boxDraw(g, box, tone, name, p) {
      const x1 = box[0], y1 = box[1], x2 = box[2], y2 = box[3];
      const X = mx(x1), Y = my(y1), W = mx(x2) - X, H = my(y2) - Y;
      const t = p === undefined ? 1 : ease(seg(p, .04, .55));
      const w1 = W * t, h1 = H * t;
      if (t > 0 && w1 > .5 && h1 > .5) {
        g.cell(X, Y, w1, h1, { tone: tone, a: tone === 'blue' ? .16 : .20, r: 4 });
        g.path([[X, Y], [X + w1, Y], [X + w1, Y + h1], [X, Y + h1], [X, Y]], { tone: tone, w: 2.2, a: t });
      }
      const al = seg(t, .82, 1), S = 12, ins = 10;
      if (al > .02 && w1 > 2 * ins + 4 && h1 > 2 * ins + 4) {
        g.text(X + ins, Y + ins, `(${fmt(x1)},${fmt(y1)})`, { align: 'l', size: S, tone: tone, a: al });
        if (w1 > 150) g.text(X + w1 - ins, Y + ins, `(${fmt(x2)},${fmt(y1)})`, { align: 'r', size: S, tone: tone, a: al });
        g.text(X + w1 - ins, Y + h1 - ins, `(${fmt(x2)},${fmt(y2)})`, { align: 'r', size: S, tone: tone, a: al });
        if (w1 > 150) g.text(X + ins, Y + h1 - ins, `(${fmt(x1)},${fmt(y2)})`, { align: 'l', size: S, tone: tone, a: al });
        if (w1 > 24 && h1 > 40) {
          const namY = Y + 30;
          if (tone === 'blue') g.text(X + 6, namY, name, { align: 'l', size: 13, tone: tone, a: al, bold: 1 });
          else g.text(X + w1 - 6, namY, name, { align: 'r', size: 13, tone: tone, a: al, bold: 1 });
        }
      }
    }
    function overlapDraw(g, u, edgeA) {
      const e = edgeA === undefined ? ease(seg(u, .05, .55)) : edgeA;
      if (inter > 0) {
        const L = mx(left), R = mx(right), T = my(top), B = my(bottom);
        g.line(L, my(Y0), L, my(Y1), { tone: 'cyan', a: e, w: 2, dash: [5, 5] });
        g.line(R, my(Y0), R, my(Y1), { tone: 'cyan', a: e, w: 2, dash: [5, 5] });
        g.line(mx(X0), T, mx(X1), T, { tone: 'cyan', a: e, w: 2, dash: [5, 5] });
        g.line(mx(X0), B, mx(X1), B, { tone: 'cyan', a: e, w: 2, dash: [5, 5] });
        const f = u === undefined ? 1 : ease(seg(u, .45, .85));
        if (f > 0) g.cell(L, T, Math.max(.5, R - L), Math.max(.5, B - T), { tone: 'cyan', a: .55 * f, hot: .45 * f, r: 4 });
      } else {
        const midX = (mx(X0) + mx(X1)) / 2, midY = (my(Y0) + my(Y1)) / 2;
        if (rawW < 0) {
          g.line(mx(right), midY, mx(left), midY, { tone: 'amber', w: 5, a: e });
          g.text((mx(right) + mx(left)) / 2, midY - 12, `width ${fmt(rawW)}`, { tone: 'amber', a: e, size: 12, bold: 1 });
        }
        if (rawH < 0) {
          g.line(midX, my(bottom), midX, my(top), { tone: 'amber', w: 5, a: e });
          g.text(midX + (rawW < 0 ? 44 : 34), (my(bottom) + my(top)) / 2 + (rawW < 0 ? 16 : 0), `height ${fmt(rawH)}`, { tone: 'amber', a: e, size: 12, bold: 1 });
        }
      }
    }
    let step2text;
    if (inter > 0) step2text = `Overlap: left max(<b>${fmt(a[0])}</b>, <b>${fmt(b[0])}</b>) = <b>${fmt(left)}</b>, right min(<b>${fmt(a[2])}</b>, <b>${fmt(b[2])}</b>) = <b>${fmt(right)}</b>, width <b>${fmt(rawW)}</b>. The same for top and bottom gives height <b>${fmt(rawH)}</b>, so overlap is <b>${fmt(rawW)} × ${fmt(rawH)} = ${fmt(inter)}</b>.`;
    else {
      const parts = [];
      if (rawW < 0) parts.push(`left <b>${fmt(left)}</b> is right of right <b>${fmt(right)}</b>, so width would be <b>${fmt(rawW)}</b>`);
      if (rawH < 0) parts.push(`top <b>${fmt(top)}</b> is below bottom <b>${fmt(bottom)}</b>, so height would be <b>${fmt(rawH)}</b>`);
      step2text = `Overlap: ${parts.join('; ')}. A side is negative, so overlap is <b>0</b>.`;
    }
    const steps = [
      { text: `${na} area is <b>${fmt(aw)}</b> × <b>${fmt(ah)}</b> = <b>${fmt(areaA)}</b>. ${nb} area is <b>${fmt(bw)}</b> × <b>${fmt(bh)}</b> = <b>${fmt(areaB)}</b>.`, sec: 2.2, draw: (g, u) => { boxDraw(g, a, 'blue', na, u); boxDraw(g, b, 'cyan', nb, u); drawFormula(g, '', F1, u); } },
      { text: step2text, sec: 2.8, draw: (g, u) => { boxDraw(g, a, 'blue', na); boxDraw(g, b, 'cyan', nb); overlapDraw(g, u); drawFormula(g, F1, F2, u); } },
      { text: `Union = <b>${fmt(areaA)}</b> + <b>${fmt(areaB)}</b> − <b>${fmt(inter)}</b> = <b>${fmt(union)}</b>. The overlap is inside both boxes, so without the subtraction it would be counted twice.`, sec: 2.6, draw: (g, u) => { boxDraw(g, a, 'blue', na); boxDraw(g, b, 'cyan', nb); const edgeA = 1 - ease(seg(u, .3, .7)); overlapDraw(g, 1, edgeA); const flash = out(seg(u, .04, .15)) * (1 - seg(u, .45, .8)); if (inter > 0 && flash > .02) { const L = mx(left), R = mx(right), T = my(top), B = my(bottom); g.path([[L, T], [R, T], [R, B], [L, B], [L, T]], { tone: 'amber', w: 3, a: flash }); } drawFormula(g, F2, F3, u); } },
      { text: `IoU = overlap <b>${fmt(inter)}</b> ÷ union <b>${fmt(union)}</b> = <b>${iouF}</b>. It is the fraction of the union where the boxes overlap.`, sec: 2.4, draw: (g, u) => { boxDraw(g, a, 'blue', na); boxDraw(g, b, 'cyan', nb); overlapDraw(g, 1, 0); const barT = ease(seg(u, .08, .62)); const unionW = (w - 2 * barX) * barT; const ovW = unionW * inter / union; if (unionW > .5) { g.text(barX, barY1 - 10, 'overlap', { align: 'l', size: 13, tone: 'cyan', bold: 1, a: barT }); g.text(barX, barY2 - 10, 'union', { align: 'l', size: 13, tone: 'blue', bold: 1, a: barT }); g.cell(barX, barY1, Math.max(0, ovW), barH, { tone: 'cyan', r: 6, t: ovW > 46 ? fmt(inter) : '', size: 15, hot: .25, a: barT }); g.cell(barX, barY2, unionW, barH, { tone: 'deep', r: 6, t: unionW > 46 ? fmt(union) : '', size: 15, a: barT }); if (ovW <= 46) g.text(barX + ovW + 8, barY1 + barH / 2, fmt(inter), { align: 'l', size: 13, tone: 'cyan', a: barT }); } drawFormula(g, F3, F4, u); } }
    ];
    return { w, h, steps, result: { inter, union, iou } };
  }
});

/* lanes: schedule rows with a moving playhead */
Scene.add('lanes', {
  check(sp) {
    sp = sp && typeof sp === 'object' ? sp : {};
    const R = sp.rows;
    if (!Array.isArray(R) || R.length < 1 || R.length > 6) return 'lanes needs 1 to 6 rows';
    if (sp.pipe != null) {
      const P = sp.pipe;
      if (!P || typeof P !== 'object') return 'lanes pipe must be an object';
      const S = P.stages, M = P.micro, d = P.time;
      if (!Number.isInteger(S) || S < 1 || S > 6) return 'pipe stages must be an integer from 1 to 6';
      if (!Number.isInteger(M) || M < 1) return 'pipe micro must be a positive integer';
      if (!(typeof d === 'number' && isFinite(d) && d > 0)) return 'pipe time must be positive';
      if (R.length !== S) return `pipe needs exactly ${S} rows, got ${R.length}`;
      if (S * M > 40) return 'lanes: at most 40 blocks';
      return '';
    }
    const blocks = sp.blocks;
    if (!Array.isArray(blocks) || blocks.length === 0) return 'lanes needs blocks or pipe';
    if (blocks.length > 40) return 'lanes: at most 40 blocks';
    const notes = sp.notes, stops = sp.stops;
    if (!Array.isArray(notes) || !Array.isArray(stops)) return 'lanes needs notes and stops arrays';
    if (notes.length !== stops.length) return 'lanes needs one note per stop';
    if (notes.length < 1 || notes.length > 6) return 'lanes: 1 to 6 notes';
    if (!stops.every(s => typeof s === 'number' && isFinite(s))) return 'stops must be numbers';
    for (let i = 1; i < stops.length; i++) if (!(stops[i] > stops[i - 1])) return 'stops must increase';
    if (sp.arrows !== undefined && sp.arrows !== null) {
      if (!Array.isArray(sp.arrows)) return 'arrows must be an array';
      for (const a of sp.arrows) {
        if (!a || !Array.isArray(a.from) || !Array.isArray(a.to) || a.from.length !== 2 || a.to.length !== 2) return 'arrows need [row,time] pairs';
        const fr = +a.from[0], tr = +a.to[0];
        if (!Number.isInteger(fr) || fr < 0 || fr >= R.length || !Number.isInteger(tr) || tr < 0 || tr >= R.length) return 'arrow row outside rows';
        if (!Number.isFinite(+a.from[1]) || !Number.isFinite(+a.to[1])) return 'arrow times must be numbers';
      }
    }
    const byRow = R.map(() => []);
    for (const b of blocks) {
      if (!b || typeof b !== 'object') return 'blocks must be objects';
      const row = +b.row, t = +b.t, len = +b.len;
      if (!Number.isInteger(row) || row < 0 || row >= R.length) return 'block row outside rows';
      if (!Number.isFinite(t) || !Number.isFinite(len) || len <= 0) return 'blocks need t and positive len';
      if (String(b.label || '').length > 10) return 'block labels of at most 10 letters';
      byRow[row].push({ row, t, len });
    }
    for (let r = 0; r < R.length; r++) {
      const arr = byRow[r].sort((a, b) => a.t - b.t);
      for (let i = 1; i < arr.length; i++) if (arr[i].t < arr[i - 1].t + arr[i - 1].len) return 'overlapping blocks on row ' + (r + 1);
    }
    return '';
  },
  build(sp, tall) {
    const { clamp, mix, ease, nf } = Scene.H;
    const R = sp.rows.map(String);
    const unit = typeof sp.unit === 'string' ? sp.unit : '';
    let blocks, notes, stops;
    if (sp.pipe != null) {
      const P = sp.pipe, S = P.stages, M = P.micro, d = P.time;
      blocks = [];
      for (let m = 1; m <= M; m++) for (let s = 0; s < S; s++) blocks.push({ row: s, t: (m - 1 + s) * d, len: d, label: String(m), idle: false });
      const t1 = S * d, t2 = Math.max(S, M) * d, t3 = (S + M - 1) * d, U = unit ? ' ' + unit : '';
      const sw = S === 1 ? 'stage' : 'stages';
      notes = [
        `The first micro-batch goes through all <b>${S}</b> ${sw}, one every <b>${nf(d)}</b>${U}.`,
        `At time <b>${nf(t2)}</b>${U}, all <b>${S}</b> ${sw} are busy in parallel.`,
        `Pipelining finishes in <b>${nf(t3)}</b>${U}, against <b>${nf(S * M * d)}</b>${U} on one device; busy share <b>${nf(M / (S + M - 1), 3)}</b>.`
      ];
      stops = [t1, t2, t3];
    } else {
      blocks = sp.blocks.map(b => ({ row: +b.row, t: +b.t, len: +b.len, label: b.label == null ? '' : String(b.label), idle: !!b.idle }));
      notes = sp.notes;
      stops = sp.stops;
    }
    const end = blocks.reduce((m, b) => Math.max(m, b.t + b.len), 0);
    const busy = R.map((_, r) => blocks.reduce((s, b) => s + (b.row === r && !b.idle ? b.len : 0), 0));
    const result = { end, busy };

    const w = tall ? 420 : 820, h = tall ? 420 : 440;
    const pad = tall ? 10 : 16, labelW = tall ? 78 : 110;
    const x0 = labelW + 18 + pad, x1 = w - pad;
    const axisH = tall ? 50 : 54, topMin = tall ? 12 : 18;
    const availH = h - topMin - axisH;
    const rowH = Math.min(84, Math.max(38, availH / R.length));
    const laneSpan = rowH * R.length;
    const top = Math.max(topMin, (h - axisH - laneSpan) / 2);
    const axisY = top + laneSpan + 8;
    const rowY = r => top + rowH * (r + 0.5);
    const cellH = Math.min(34, rowH * 0.52);

    const arrows = Array.isArray(sp.arrows) ? sp.arrows : [];
    const arrowTimes = arrows.length ? arrows.flatMap(a => a ? [+a.from[1], +a.to[1]] : []) : [];
    const timeMax = Math.max(end, ...stops, ...arrowTimes.filter(Number.isFinite), 0.001);
    const raw = timeMax / 6;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const tickStep = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
    const axisMax = Math.ceil(timeMax / tickStep) * tickStep;
    const xT = t => x0 + t / axisMax * (x1 - x0);
    const ticks = [];
    for (let t = 0; t <= axisMax + tickStep * 1e-6; t += tickStep) ticks.push(t);

    const drawBase = (g, T) => {
      R.forEach((name, r) => {
        const size = Math.min(14, labelW / (Math.max(1, String(name).length) * 0.62));
        g.text(x0 - 8, rowY(r), String(name), { align: 'r', size, tone: 'deep' });
      });
      R.forEach((_, r) => g.line(x0, rowY(r), x1, rowY(r), { tone: 'deep', w: 1.5, a: 0.35 }));
      blocks.forEach(b => {
        const st = b.t, en = b.t + b.len;
        if (T <= st) return;
        const sx = xT(st), vx = xT(Math.min(en, T)), vw = vx - sx;
        if (vw <= 0.2) return;
        const fullW = xT(en) - sx, y = rowY(b.row) - cellH / 2;
        const fs = Math.min(cellH * 0.45, fullW * 0.34);
        const label = String(b.label || '');
        const tw = label.length * g.fs(fs) * 0.56;
        const showText = label !== '' && tw <= fullW - 3 && vw >= tw + 7;
        g.cell(sx, y, vw, cellH, {
          tone: b.idle ? 'off' : 'blue',
          hot: T >= st && T < en ? 1 : 0,
          t: showText ? label : '',
          size: fs,
          r: Math.min(cellH * 0.22, vw * 0.4, fullW * 0.22)
        });
      });
      arrows.forEach(a => {
        const rf = +a.from[0], tf = +a.from[1], rt = +a.to[0], tt = +a.to[1];
        if (T <= tf) return;
        const den = tt - tf;
        const prog = den > 1e-9 ? clamp((T - tf) / den, 0, 1) : 1;
        if (prog <= 0.01) return;
        const dir = rf < rt ? 1 : rf > rt ? -1 : 0;
        const yOffF = dir === 1 ? cellH / 2 : dir === -1 ? -cellH / 2 : 0;
        const yOffT = dir === 1 ? -cellH / 2 : dir === -1 ? cellH / 2 : 0;
        const x1 = xT(tf), y1 = rowY(rf) + yOffF;
        const x2 = xT(tt), y2 = rowY(rt) + yOffT;
        const bend = rt >= rf ? 0.18 : -0.18;
        g.arrow(x1, y1, x2, y2, { u: ease(prog), tone: 'cyan', w: 2.2, bend });
        if (a.label) {
          const mx = (x1 + x2) / 2 + (y2 - y1) * bend, my = (y1 + y2) / 2 - (x2 - x1) * bend;
          const px = (x1 + 2 * mx + x2) / 4, py = (y1 + 2 * my + y2) / 4;
          const oy = dir === 1 ? -11 : dir === -1 ? 11 : 13;
          /* the label sits on a dark plate in the gap between the two rows, so it never mixes with block text */
          const lw = String(a.label).length * g.fs(12) * .6 + 10, lx = clamp(px, x0 + lw / 2, x1 - lw / 2), gy = rf === rt ? py + oy : (Math.abs(rt - rf) === 1 ? (rowY(rf) + rowY(rt)) / 2 : rowY(rt) - dir * (rowY(1) - rowY(0)) / 2);
          g.cell(lx - lw / 2, gy - 9, lw, 18, { tone: 'off', r: 5, a: prog }); g.text(lx, gy, String(a.label), { size: 12, tone: 'cyan', bold: 1, a: prog });
        }
      });
      g.line(x0, axisY, x1, axisY, { tone: 'deep', w: 1.5, a: 0.45 });
      const dec = tickStep < 1 ? (tickStep < 0.1 ? 2 : 1) : 0;
      ticks.forEach((tv, i) => {
        const xx = xT(tv);
        g.line(xx, axisY - 3, xx, axisY + 3, { tone: 'deep', w: 1.5, a: 0.6 });
        g.text(xx, axisY + 13, nf(tv, dec), { size: 12, tone: 'deep', align: i === 0 ? 'l' : i === ticks.length - 1 ? 'r' : 'c' });
      });
    };
    const steps = notes.map((note, i) => ({
      text: String(note),
      sec: 2.4,
      draw: (g, u) => {
        const start = i === 0 ? 0 : stops[i - 1];
        const stop = stops[i];
        const T = mix(start, stop, ease(u));
        drawBase(g, T);
        const px = xT(T);
        g.line(px, top - 5, px, axisY, { tone: 'cyan', w: 2.8, hot: 1 });
        g.dot(px, top - 5, 4, { tone: 'cyan', hot: 1 });
      }
    }));
    return { w, h, steps, result };
  }
});

/* nms: non-maximum suppression for boxes. */
Scene.add('nms', {
  check(sp) {
    const boxes = sp && sp.boxes;
    if (!Array.isArray(boxes) || boxes.length < 2 || boxes.length > 6) return 'nms needs 2 to 6 boxes';
    if (typeof sp.thr !== 'number' || !isFinite(sp.thr) || sp.thr < 0 || sp.thr > 1) return 'thr must be between 0 and 1';
    const names = new Set();
    for (const box of boxes) {
      if (!box || typeof box.n !== 'string' || box.n.length < 1 || box.n.length > 6) return 'names must be 1 to 6 letters';
      if (names.has(box.n)) return 'names must be different';
      names.add(box.n);
      if (!Array.isArray(box.b) || box.b.length !== 4 || !box.b.every(v => typeof v === 'number' && isFinite(v))) return 'each box needs b of 4 numbers';
      if (box.b[2] <= box.b[0] || box.b[3] <= box.b[1]) return 'boxes need x2 > x1 and y2 > y1';
      if (typeof box.s !== 'number' || !isFinite(box.s) || box.s < 0 || box.s > 1) return 'scores must be between 0 and 1';
    }
    return '';
  },
  build(sp, tall) {
    const { nf, seg, ease, mix, clamp } = Scene.H;
    const boxes = sp.boxes, thr = sp.thr, N = boxes.length;
    const w = tall ? 420 : 820, h = 430;
    const boxArea = tall ? { x: 16, y: 14, w: 388, h: 184 } : { x: 20, y: 34, w: 506, h: 360 };
    const list = tall ? { x: 16, y: 218, w: 388, h: 190 } : { x: 546, y: 34, w: 254, h: 360 };
    const rowH = tall ? 27 : 42, rowGap = tall ? 4 : 6;
    const rowY = rank => list.y + 26 + rank * (rowH + rowGap);

    const minX = Math.min(...boxes.map(q => q.b[0])), maxX = Math.max(...boxes.map(q => q.b[2]));
    const minY = Math.min(...boxes.map(q => q.b[1])), maxY = Math.max(...boxes.map(q => q.b[3]));
    const worldW = maxX - minX, worldH = maxY - minY;
    const pad = Math.max(worldW, worldH) * 0.12 || 1;
    const sc = Math.min(boxArea.w / (worldW + 2 * pad), boxArea.h / (worldH + 2 * pad));
    const cy = (minY + maxY) / 2, cx = (minX + maxX) / 2;
    const mx = x => boxArea.x + boxArea.w / 2 + (x - cx) * sc;
    const my = y => boxArea.y + boxArea.h / 2 + (y - cy) * sc;
    const rects = boxes.map(b => {
      const x = mx(b.b[0]), y = my(b.b[1]);
      return { x, y, w: (b.b[2] - b.b[0]) * sc, h: (b.b[3] - b.b[1]) * sc };
    });

    const areaOf = b => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]);
    const iouOf = (a, b) => {
      const x1 = Math.max(a.b[0], b.b[0]), x2 = Math.min(a.b[2], b.b[2]);
      const y1 = Math.max(a.b[1], b.b[1]), y2 = Math.min(a.b[3], b.b[3]);
      const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
      const union = areaOf(a) + areaOf(b) - inter;
      return union <= 0 ? 0 : inter / union;
    };

    const order = boxes.map((_, i) => i).sort((a, b) => boxes[b].s - boxes[a].s || a - b);
    let remaining = [...order], keptBefore = [], removedBefore = [];
    const keepData = [];
    while (remaining.length) {
      const cur = remaining.shift();
      const cmp = remaining.map(j => ({ obj: j, iou: iouOf(boxes[cur], boxes[j]) }));
      const rem = cmp.filter(c => c.iou > thr).map(c => c.obj);
      keepData.push({ cur, cmp, rem, keptBefore: [...keptBefore], removedBefore: [...removedBefore] });
      keptBefore.push(cur);
      removedBefore = removedBefore.concat(rem);
      remaining = remaining.filter(j => !rem.includes(j));
    }
    const result = { kept: keptBefore.map(i => boxes[i].n) };

    const listNameSize = tall ? 13 : 15, listStateSize = tall ? 11 : 12, labelFont = tall ? 12 : 15;
    const WHITE = '#ffffff', FAINT = '#cfe8ff', DARK = '#02101c', AMBER = '#ffc48a', OFF = '#6f8598';

    const stateFor = (st, i) => {
      if (st.type === 'sort') return 'blue';
      if (i === st.cur) return 'cyan';
      if (st.keptBefore.includes(i)) return 'cyan';
      if (st.removedBefore.includes(i)) return 'off';
      if (st.rem.includes(i)) return 'off';
      return 'blue';
    };

    function drawBoxes(g, u, st) {
      const isSort = st.type === 'sort';
      const cur = isSort ? -1 : st.cur;
      const keptBef = isSort ? [] : st.keptBefore;
      const remBef = isSort ? [] : st.removedBefore;
      const remCur = isSort ? [] : st.rem;
      const layer = i => {
        if (remBef.includes(i)) return 0;
        if (keptBef.includes(i)) return 1;
        if (remCur.includes(i)) return 2;
        if (i === cur) return 4;
        return 3;
      };
      const drawOrder = [...order].sort((a, b) => layer(a) - layer(b));
      for (const i of drawOrder) {
        const r = rects[i];
        g.cell(r.x, r.y, r.w, r.h, { tone: 'blue', r: 5, a: 0.96 });
        if (remBef.includes(i)) {
          g.cell(r.x, r.y, r.w, r.h, { tone: 'off', r: 5, a: 0.82 });
        } else if (remCur.includes(i)) {
          const t = ease(seg(u, 0.42, 0.95));
          g.cell(r.x, r.y, r.w, r.h, { tone: 'off', r: 5, a: 0.86 * t });
        }
        if (i === cur) {
          const t = ease(seg(u, 0.08, 0.45));
          g.cell(r.x, r.y, r.w, r.h, { tone: 'cyan', r: 5, a: t, hot: 0.7 * t });
        } else if (keptBef.includes(i)) {
          g.cell(r.x, r.y, r.w, r.h, { tone: 'cyan', r: 5, a: 0.88, hot: 0.05 });
        }
      }
      if (!isSort && u > 0.05) {
        const rc = rects[cur];
        st.cmp.forEach(c => {
          const rj = rects[c.obj];
          const t = ease(seg(u, 0.2, 0.65));
          const a = t * (1 - seg(u, 0.72, 0.95));
          if (a > 0.03) g.line(rc.x + rc.w / 2, rc.y + rc.h / 2, rj.x + rj.w / 2, rj.y + rj.h / 2, {
            tone: c.iou > thr ? 'amber' : 'blue', dash: [5, 4], a: 0.5 * a, w: 1.3
          });
        });
      }
      drawLabels(g, u, st);
    }

    function drawLabels(g, u, st) {
      const isSort = st.type === 'sort';
      const cur = isSort ? -1 : st.cur;
      const keptBef = isSort ? [] : st.keptBefore;
      const remBef = isSort ? [] : st.removedBefore;
      const remCur = isSort ? [] : st.rem;
      const actual = g.fs(labelFont);
      const maxY = tall ? list.y - 6 : h - 4;
      const entries = boxes.map((_, i) => {
        const r = rects[i];
        const text = `${boxes[i].n} ${nf(boxes[i].s, 2)}`;
        return { i, text, x: r.x + 3, y0: r.y + 3, w: text.length * actual * 0.58 + 8, h: actual + 6, y: 0 };
      }).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
      const placed = [];
      for (const e of entries) {
        let y = e.y0;
        for (const p of placed) {
          if (e.x < p.x + p.w && e.x + e.w > p.x && y < p.y + p.h && y + e.h > p.y) y = Math.max(y, p.y + p.h + 1);
        }
        if (y + e.h > maxY) y = Math.max(boxArea.y, maxY - e.h);
        e.y = y;
        placed.push({ x: e.x, y, w: e.w, h: e.h });
      }
      for (const e of entries) {
        const i = e.i;
        let baseTone = 'blue', baseA = 1, overlayTone = null, overlayA = 0, hot = 0, dark = false;
        if (i === cur) {
          const t = ease(seg(u, 0.08, 0.45));
          overlayTone = 'cyan'; overlayA = t; hot = 0.5 * t; dark = t > 0.5;
        } else if (keptBef.includes(i)) {
          baseTone = 'cyan'; hot = 0.05; dark = true;
        } else if (remBef.includes(i)) {
          baseTone = 'off'; baseA = 0.5;
        } else if (remCur.includes(i)) {
          const t = ease(seg(u, 0.42, 0.95));
          overlayTone = 'off'; overlayA = 0.86 * t;
        }
        g.cell(e.x, e.y, e.w, e.h, { tone: baseTone, r: 3, a: baseA, hot });
        if (overlayA > 0.01) g.cell(e.x, e.y, e.w, e.h, { tone: overlayTone, r: 3, a: overlayA * baseA, hot: hot * overlayA });
        let col = WHITE;
        if (baseTone === 'cyan' && !overlayTone) col = DARK;
        if (baseTone === 'off' || (overlayTone === 'off' && overlayA > 0.55)) col = OFF;
        if (overlayTone === 'cyan') col = dark ? DARK : WHITE;
        g.text(e.x + 4, e.y + e.h / 2, e.text, { align: 'l', size: labelFont, color: col, bold: 1, a: baseA });
      }
    }

    function drawListRow(g, i, y, o = {}) {
      const x = list.x, w = list.w;
      const bgTone = o.bgTone || 'blue', bgA = o.bgA === undefined ? 1 : o.bgA;
      const overlayTone = o.overlayTone, overlayA = o.overlayA || 0, hot = o.hot || 0;
      const textA = o.textA === undefined ? Math.max(bgA, overlayA) : o.textA;
      g.cell(x, y, w, rowH, { tone: bgTone, r: 5, a: bgA, hot });
      if (overlayA > 0.01 && overlayTone) g.cell(x, y, w, rowH, { tone: overlayTone, r: 5, a: overlayA * bgA, hot: hot * overlayA });
      const dark = (overlayTone === 'cyan' && overlayA > 0.5) || (bgTone === 'cyan' && !overlayTone);
      const nameCol = dark ? DARK : WHITE, scoreCol = dark ? DARK : FAINT;
      g.text(x + 10, y + rowH / 2, boxes[i].n, { align: 'l', size: listNameSize, color: nameCol, bold: 1, a: textA });
      g.text(x + 82, y + rowH / 2, nf(boxes[i].s, 2), { align: 'l', size: listNameSize, color: scoreCol, a: textA });
      let rightCol = dark ? DARK : WHITE;
      if (o.rightTone === 'amber') rightCol = AMBER;
      else if (o.rightTone === 'off') rightCol = OFF;
      else if (o.rightTone === 'cyan' && !dark) rightCol = '#a8ecff';
      g.text(x + w - 10, y + rowH / 2, o.right || 'waiting', { align: 'r', size: listStateSize, color: rightCol, a: textA });
    }

    function drawList(g, u, st) {
      const paneH = rowY(N - 1) + rowH - list.y + 16;
      g.cell(list.x - 8, list.y - 6, list.w + 16, paneH, { tone: 'deep', r: 9, a: 0.4 });
      g.text(list.x + 10, list.y + 8, `IoU > ${nf(thr, 2)} removes`, { align: 'l', size: listStateSize, color: AMBER, a: 0.9 });
      if (st.type === 'sort') {
        const t = ease(u);
        for (let from = 0; from < N; from++) {
          const i = from;
          const to = order.indexOf(i);
          const y = mix(rowY(from), rowY(to), t);
          drawListRow(g, i, y, { bgTone: 'blue', right: 'waiting', rightTone: 'blue' });
        }
        return;
      }
      for (let rank = 0; rank < N; rank++) {
        const i = order[rank];
        const cmp = st.cmp.find(c => c.obj === i);
        let bgTone = 'blue', bgA = 1, overlayTone = null, overlayA = 0, hot = 0;
        let right = 'waiting', rightTone = 'blue', textA = 1;
        if (i === st.cur) {
          const t = ease(seg(u, 0.08, 0.45));
          overlayTone = 'cyan'; overlayA = t; hot = 0.65 * t;
          right = t < 0.5 ? 'waiting' : 'kept';
          rightTone = 'cyan';
        } else if (st.keptBefore.includes(i)) {
          bgTone = 'cyan'; right = 'kept'; rightTone = 'cyan'; hot = 0.05;
        } else if (st.removedBefore.includes(i)) {
          bgTone = 'off'; bgA = 0.55; right = 'removed'; rightTone = 'off'; textA = 0.7;
        } else if (cmp) {
          const v = cmp.iou, isRem = st.rem.includes(i);
          const showT = ease(seg(u, 0.2, 0.6));
          if (isRem) {
            const offT = ease(seg(u, 0.55, 0.95));
            overlayTone = 'off'; overlayA = 0.85 * offT;
            right = showT < 0.5 ? 'waiting' : `IoU ${nf(v, 2)} removed`;
            rightTone = v > thr ? 'amber' : 'off';
            textA = 1 - 0.5 * offT;
          } else {
            right = showT < 0.5 ? 'waiting' : `IoU ${nf(v, 2)} waiting`;
            rightTone = 'blue';
          }
        }
        drawListRow(g, i, rowY(rank), { bgTone, bgA, overlayTone, overlayA, hot, right, rightTone, textA });
      }
    }

    const steps = [];
    steps.push({
      text: 'Sort the boxes by score. Now the first row is the best remaining box, so the algorithm can always keep the strongest candidate that is left.',
      sec: Math.min(2.6, 1.2 + N * 0.3),
      draw: (g, u) => {
        drawBoxes(g, u, { type: 'sort' });
        drawList(g, u, { type: 'sort' });
      }
    });

    keepData.forEach(s => {
      const cmpTxt = s.cmp.length ? ' IoUs: ' + s.cmp.map(c => {
        const nm = boxes[c.obj].n, v = c.iou;
        return `${nm} <b>${nf(v, 2)}</b>${v > thr ? ` (above ${nf(thr, 2)}, removed)` : ` (stays)`}`;
      }).join(', ') + '.' : ' No boxes remain, so the result is complete.';
      steps.push({
        text: `Keep ${boxes[s.cur].n} (${nf(boxes[s.cur].s, 2)}).${cmpTxt}`,
        sec: 2.2 + Math.min(3, s.cmp.length * 0.4),
        draw: (g, u) => {
          drawBoxes(g, u, s);
          drawList(g, u, s);
        }
      });
    });

    return { w, h, steps, result };
  }
});

/* symmetric integer quantization */
Scene.add('quant', {
  check(sp) {
    const H = Scene.H;
    if (!H.num(sp.vals)) return 'quant needs 2 to 6 numbers in vals';
    if (sp.vals.length < 2 || sp.vals.length > 6) return 'quant: vals must have 2 to 6 numbers';
    if (sp.vals.every(v => v === 0)) return 'quant: at least one value must be non-zero';
    if (sp.bits === undefined || !Number.isInteger(sp.bits) || sp.bits < 2 || sp.bits > 8) return 'quant: bits must be an integer from 2 to 8';
    return '';
  },
  build(sp, tall) {
    const { nf, seg, ease, out, clamp, mix } = Scene.H;
    const vals = sp.vals.slice();
    const n = vals.length;
    const qmax = Math.pow(2, sp.bits - 1) - 1;
    const maxAbs = Math.max.apply(null, vals.map(v => Math.abs(v)));
    const scale = maxAbs / qmax;
    const q = vals.map(v => Math.sign(v / scale) * Math.round(Math.abs(v / scale)));
    const back = q.map(qi => qi * scale);
    const errors = vals.map((v, i) => v - back[i]);
    let largestErrIdx = 0, maxErr = -Infinity;
    errors.forEach((e, i) => { const a = Math.abs(e); if (a > maxErr) { maxErr = a; largestErrIdx = i; } });

    const w = tall ? 420 : 820;
    const h = tall ? 420 : 460;
    const x0 = tall ? 30 : 60;
    const lineW = w - 2 * x0;
    const lineY = tall ? 140 : 180;
    const dotY = lineY - 40;
    const tableY = lineY + 60;
    const c1 = x0;
    const c2 = tall ? x0 + 90 : x0 + 160;
    const c3 = tall ? x0 + 180 : x0 + 330;
    const c4 = tall ? x0 + 270 : x0 + 500;
    const mapX = v => x0 + (v + maxAbs) / (2 * maxAbs) * lineW;

    function drawNumberLine(g, showScale = true) {
      g.line(x0, lineY, x0 + lineW, lineY, { tone: 'deep', w: 2 });
      if (showScale) {
        g.text(x0, lineY + 22, nf(-maxAbs, 3), { size: 12, align: 'center', tone: 'deep' });
        g.text(x0 + lineW, lineY + 22, nf(maxAbs, 3), { size: 12, align: 'center', tone: 'deep' });
        g.text(mapX(0), lineY + 22, '0', { size: 12, align: 'center', tone: 'deep' });
      }
      g.line(mapX(0), lineY - 4, mapX(0), lineY + 4, { tone: 'deep', w: 1 });
    }

    function drawTicks(g, u, allVisible) {
      const levelsCount = 2 * qmax + 1;
      const levels = Array.from({ length: levelsCount }, (_, i) => i - qmax);
      if (levelsCount <= 33) {
        levels.forEach((lv, i) => {
          const a = allVisible ? 1 : clamp(u * levelsCount - i, 0, 1);
          if (a > 0.01) {
            const x = mapX(lv * scale);
            g.line(x, lineY, x, lineY + 6, { tone: 'blue', a, w: 1.5 });
            if (lv === -qmax || lv === 0 || lv === qmax || levelsCount <= 9) {
              g.text(x, lineY + 16, String(lv), { size: 10, align: 'center', tone: 'deep', a });
            }
          }
        });
      } else {
        const step = Math.max(1, Math.ceil(levelsCount / 7));
        const majors = new Set([-qmax, 0, qmax]);
        for (let lv = -qmax; lv <= qmax; lv += step) majors.add(lv);
        const arr = Array.from(majors).sort((a, b) => a - b);
        arr.forEach((lv, idx) => {
          const a = allVisible ? 1 : clamp(u * arr.length - idx, 0, 1);
          if (a > 0.01) {
            const x = mapX(lv * scale);
            g.line(x, lineY, x, lineY + 8, { tone: 'blue', a, w: 2 });
            g.text(x, lineY + 18, String(lv), { size: 10, align: 'center', tone: 'deep', a });
          }
        });
      }
    }

    function drawTable(g, u, maxCols) {
      const a12 = 1;
      const a34 = maxCols >= 4 ? clamp(seg(u, 0.2, 0.8), 0, 1) : 0;
      g.text(c1, tableY, 'value', { size: 11, tone: 'deep', bold: 1, align: 'left', a: a12 });
      g.text(c2, tableY, 'stored', { size: 11, tone: 'deep', bold: 1, align: 'left', a: a12 });
      g.text(c3, tableY, tall ? 'back' : 'scaled back', { size: 11, tone: 'deep', bold: 1, align: 'left', a: a34 });
      g.text(c4, tableY, 'error', { size: 11, tone: 'deep', bold: 1, align: 'left', a: a34 });
      vals.forEach((v, i) => {
        const y = tableY + 20 + i * 20;
        g.text(c1, y, nf(v, 3), { size: 12, tone: 'white', align: 'left', a: a12 });
        g.text(c2, y, String(q[i]), { size: 12, tone: 'white', align: 'left', a: a12 });
        g.text(c3, y, nf(back[i], 3), { size: 12, tone: 'white', align: 'left', a: a34 });
        g.text(c4, y, nf(errors[i], 3), { size: 12, tone: errors[i] < 0 ? 'amber' : 'cyan', align: 'left', a: a34 });
      });
    }

    function drawZoom(g, a) {
      if (a <= 0.01) return;
      const idx = largestErrIdx;
      const zc = back[idx];
      const x1 = mapX(zc - 2 * scale);
      const x2 = mapX(zc + 2 * scale);
      const y1 = lineY - 60;
      const y2 = lineY - 8;
      g.line(x1, y1, x2, y1, { tone: 'cyan', w: 2, a });
      g.line(x2, y1, x2, y2, { tone: 'cyan', w: 2, a });
      g.line(x2, y2, x1, y2, { tone: 'cyan', w: 2, a });
      g.line(x1, y2, x1, y1, { tone: 'cyan', w: 2, a });
      const ov = vals[idx];
      const oz = mapX(ov);
      const qz = mapX(zc);
      g.dot(oz, lineY - 40, 4, { tone: 'cyan', a });
      g.dot(qz, lineY - 40, 6, { tone: 'amber', a });
      g.line(oz, lineY - 40, qz, lineY - 40, { tone: 'amber', w: 1.5, a });
    }

    const steps = [
      {
        text: `The values sit on a line from −${nf(maxAbs, 3)} to +${nf(maxAbs, 3)}. The largest size is <b>${nf(maxAbs, 3)}</b>.`,
        sec: 1.8,
        draw: (g, u) => {
          drawNumberLine(g, true);
          vals.forEach((v) => {
            const x = mapX(v);
            g.dot(x, dotY, 8, { tone: 'cyan', hot: 1 });
            g.text(x, dotY - 18, nf(v, 3), { size: 12, tone: 'white' });
          });
          g.line(mapX(-maxAbs), lineY + 30, mapX(maxAbs), lineY + 30, { tone: 'amber', w: 2, dash: [4, 4] });
          g.text(mapX(0), lineY + 42, `range ${nf(2 * maxAbs, 3)}`, { size: 12, tone: 'amber' });
        }
      },
      {
        text: `qmax = 2^(${sp.bits}−1) − 1 = <b>${qmax}</b> levels on one side. Scale = largest ÷ qmax = ${nf(maxAbs, 3)} ÷ ${qmax} = <b>${nf(scale, 3)}</b>.`,
        sec: 2.2,
        draw: (g, u) => {
          drawNumberLine(g, false);
          vals.forEach((v) => g.dot(mapX(v), dotY, 6, { tone: 'off', a: 0.4 }));
          drawTicks(g, u, false);
          g.text(w / 2, 30, `${nf(maxAbs, 3)} ÷ ${qmax} = ${nf(scale, 3)}`, { size: 16, tone: 'cyan' });
        }
      },
      {
        text: 'Divide each value by scale and round to the nearest integer. The dots drop to the nearest allowed level.',
        sec: 2.6,
        draw: (g, u) => {
          drawNumberLine(g, false);
          drawTicks(g, 1, false);
          vals.forEach((v, i) => {
            const origX = mapX(v);
            const quantX = mapX(back[i]);
            const t = ease(seg(u, 0.05 * i, 0.05 * i + 0.9));
            const x = mix(origX, quantX, t);
            g.dot(x, dotY, 8, { tone: 'cyan', hot: 0.6 });
            g.text(x, dotY - 16, String(q[i]), { size: 13, tone: 'white', a: clamp(seg(u, 0.8, 1)) });
          });
          drawTable(g, u, 2);
        }
      },
      {
        text: `Multiplying back by scale gives an approximate value. The error is at most half a level, <b>${nf(scale / 2, 3)}</b>. The largest error is <b>${nf(maxErr, 3)}</b> for value ${nf(vals[largestErrIdx], 3)}.`,
        sec: 3.0,
        draw: (g, u) => {
          drawNumberLine(g, false);
          drawTicks(g, 1, false);
          back.forEach((bv, i) => {
            const x = mapX(bv);
            g.dot(x, dotY, 8, { tone: 'cyan' });
            g.text(x, dotY - 16, String(q[i]), { size: 13, tone: 'white' });
          });
          vals.forEach((v, i) => {
            const origX = mapX(v);
            const quantX = mapX(back[i]);
            g.dot(origX, dotY, 5, { tone: 'off', a: 0.3 });
            g.line(origX, dotY, quantX, dotY, { tone: 'amber', w: 2, a: clamp(seg(u, 0.1, 0.5)) });
          });
          const idx = largestErrIdx;
          const origX = mapX(vals[idx]);
          const quantX = mapX(back[idx]);
          g.line(origX, dotY, quantX, dotY, { tone: 'amber', w: 3, a: clamp(seg(u, 0.5, 1)) });
          g.text((origX + quantX) / 2, dotY + 16, nf(errors[idx], 3), { size: 13, tone: 'amber' });
          if (2 * qmax + 1 > 33) drawZoom(g, out(seg(u, 0.4, 1)));
          drawTable(g, u, 4);
        }
      }
    ];

    return { w, h, steps, result: { scale, q, back } };
  }
});

Scene.add('reach', {
  check(sp) {
    if (!sp || !Array.isArray(sp.layers)) return 'reach needs layers';
    const L = sp.layers.length;
    if (!L) return 'reach needs at least 1 layer';
    if (L > 4) return 'reach allows at most 4 layers';
    for (let i = 0; i < L; i++) {
      const o = sp.layers[i];
      if (!o || typeof o !== 'object') return `layer ${i + 1}: expected an object`;
      const k = o.k, s = o.s === undefined ? 1 : o.s, d = o.d === undefined ? 1 : o.d;
      const bad = (name, v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi ? '' : `layer ${i + 1}: ${name} must be an integer from ${lo} to ${hi}`;
      const e = bad('kernel', k, 1, 7) || bad('stride', s, 1, 3) || bad('dilation', d, 1, 8);
      if (e) return e;
    }
    let rf = 1, jump = 1;
    for (let i = 0; i < L; i++) {
      const o = sp.layers[i], k = o.k, s = o.s === undefined ? 1 : o.s, d = o.d === undefined ? 1 : o.d;
      rf += (k - 1) * d * jump;
      jump *= s;
    }
    if (rf > 29) return `receptive field ${rf} is over 29`;
    return '';
  },
  build(sp, tall) {
    const H = Scene.H;
    const layers = sp.layers.map(o => ({ k: o.k, s: o.s === undefined ? 1 : o.s, d: o.d === undefined ? 1 : o.d }));
    const L = layers.length;
    let rf = 1, jump = 1;
    const contrib = [], jumps = [], rfBefore = [], rfAfter = [];
    for (let l = 0; l < L; l++) {
      const o = layers[l];
      jumps[l] = jump;
      const add = (o.k - 1) * o.d * jump;
      contrib[l] = add;
      rfBefore[l] = rf;
      rfAfter[l] = rf + add;
      rf += add;
      jump *= o.s;
    }
    const sets = Array(L + 1);
    sets[L] = [0];
    for (let l = L - 1; l >= 0; l--) {
      const o = layers[l], src = sets[l + 1], set = new Set();
      const off = (o.k - 1) / 2;
      for (const q of src) for (let i = 0; i < o.k; i++) set.add(q * o.s + (i - off) * o.d);
      sets[l] = Array.from(set).sort((a, b) => a - b);
    }
    const min0 = sets[0][0], max0 = sets[0][sets[0].length - 1];
    const minFull = min0 - 1, maxFull = max0 + 1;
    const w = tall ? 420 : 820, h = tall ? 420 : 460;
    const T = Math.max(6, Math.min(tall ? 18 : 22, (w - (tall ? 30 : 80)) / (rf + 2)));
    const cellW = T - 2, half = cellW / 2;
    const rowGap = tall ? 68 : 82;
    const yTop = tall ? 60 : 70;
    const yBottom = yTop + L * rowGap;
    const capY = yBottom + half + (tall ? 24 : 30);
    const yRow = r => yBottom - r * rowGap;
    const xs = p => w / 2 + p * T;
    const tile = (g, r, p, o = {}) => {
      const x = xs(p), y = yRow(r);
      g.cell(x - half, y - half, cellW, cellW, { tone: 'blue', r: Math.max(2, cellW * .2), ...o });
    };
    function drawConnections(g, s, u) {
      for (let r = L - 1; r >= 0; r--) {
        const start = L - 1 - r;
        if (start > s) continue;
        const o = layers[r], src = sets[r + 1], isCur = start === s && s < L;
        const pairs = [];
        for (const q of src) for (let i = 0; i < o.k; i++) pairs.push({ q, p: q * o.s + (i - (o.k - 1) / 2) * o.d });
        for (let idx = 0; idx < pairs.length; idx++) {
          let p = 1;
          if (isCur) {
            const rel = pairs.length > 1 ? idx / (pairs.length - 1) : 0;
            p = H.out(H.seg(u, .05 + rel * .15, .25 + rel * .15 + .55));
          }
          if (p <= .01) continue;
          const x1 = xs(pairs[idx].q), y1 = yRow(r + 1) + half;
          const x2 = xs(pairs[idx].p), y2 = yRow(r) - half;
          g.line(x1, y1, x1 + (x2 - x1) * p, y1 + (y2 - y1) * p, { tone: isCur ? 'blue' : 'deep', w: isCur ? 2 : 1.6, a: isCur ? 1 : .55, hot: isCur ? .6 : 0 });
        }
      }
    }
    const rfCellWord = rf === 1 ? 'cell' : 'cells';
    function makeDraw(s) {
      return (g, u) => {
        for (let p = minFull; p <= maxFull; p++) tile(g, 0, p, { tone: 'off', a: 1 });
        drawConnections(g, s, u);
        const targetA = s < L ? H.out(H.seg(u, .32, .7)) : 1;
        for (let r = L; r >= 0; r--) {
          const start = L - 1 - r;
          let a, tone = 'blue', hot = 0;
          if (r === L) {
            a = s === 0 ? H.out(H.seg(u, 0, .2)) : 1;
            hot = .5;
          } else if (start < s || s === L) {
            a = 1;
          } else if (start === s) {
            a = targetA;
          } else {
            continue;
          }
          if (s === L && r === 0) { tone = 'cyan'; hot = .7; }
          if (a <= .01) continue;
          for (const p of sets[r]) tile(g, r, p, { tone, hot, a });
        }
        if (s === L) {
          const fa = H.out(H.seg(u, .1, .6));
          if (fa > .01) {
            const x = xs(min0) - half, y = yRow(0) - half, W = (max0 - min0) * T + cellW;
            g.path([[x, y], [x + W, y], [x + W, y + cellW], [x, y + cellW], [x, y]], { tone: 'cyan', w: 3, a: fa });
          }
          const la = H.out(H.seg(u, .3, .8));
          g.text(w / 2, capY, `${H.nf(rf, 0)} ${rfCellWord} wide`, { tone: 'cyan', bold: 1, size: 16, a: la });
        }
      };
    }
    const layerText = (l, top) => {
      const name = top ? 'The top layer' : `Layer ${l + 1}`;
      const o = layers[l], add = contrib[l], j = jumps[l];
      const before = rfBefore[l], after = rfAfter[l];
      const read = top ? ` Its one output reads ${o.k} cell${o.k === 1 ? '' : 's'}.` : ` Each lit tile reads ${o.k} cell${o.k === 1 ? '' : 's'}.`;
      const formula = ` (${o.k} − 1) × ${o.d}${j > 1 ? ` × ${j}` : ''}`;
      const more = add === 1 ? 'cell' : 'cells';
      const phrase = j > 1 ? ` Strides below make one kernel step ${j} input cells, so it adds${formula}` : ` It adds${formula}`;
      return `${name} has kernel ${o.k} and dilation ${o.d}.${read}${phrase} = ${add} more ${more}, so ${before} + ${add} = <b>${after}</b>.`;
    };
    const steps = [];
    steps.push({ text: layerText(L - 1, true), sec: 2.4, draw: makeDraw(0) });
    for (let s = 1; s < L; s++) steps.push({ text: layerText(L - 1 - s, false), sec: 2.3, draw: makeDraw(s) });
    steps.push({ text: `The bottom frame is the whole receptive field: <b>${H.nf(rf, 0)}</b> ${rfCellWord} wide.`, sec: 2, draw: makeDraw(L) });
    return { w, h, steps, result: { rf } };
  }
});

Scene.add('sort', {
  check(sp) {
    const { num } = Scene.H;
    if (!sp || typeof sp !== 'object') return 'sort needs a spec';
    if (!num(sp.data)) return 'data must be 4 to 16 numbers';
    const n = sp.data.length;
    if (n < 4 || n > 16) return 'data must have 4 to 16 numbers';
    if (sp.algo !== 'oddeven' && sp.algo !== 'tree') return 'algo must be oddeven or tree';
    if (!Number.isInteger(sp.p)) return 'p must be an integer';
    if (sp.algo === 'oddeven') {
      if (sp.p < 2 || sp.p > 6) return 'oddeven: p from 2 to 6';
    } else if (sp.p !== 2 && sp.p !== 4) return 'tree: p must be 2 or 4';
    if (n % sp.p !== 0) return `p (${sp.p}) must divide ${n}`;
    return '';
  },
  build(sp, tall) {
    const H = Scene.H, { mix, ease, out, seg } = H;
    const data = sp.data, n = data.length, p = sp.p, m = n / p, algo = sp.algo;
    const w = tall ? 420 : 820, h = tall ? 420 : 460;
    const marginX = tall ? 18 : 46, gap = tall ? 10 : 22;
    const rankW = (w - 2 * marginX - (p - 1) * gap) / p;
    const rankLeft = i => marginX + i * (rankW + gap);
    const rankRight = i => rankLeft(i) + rankW;
    const maxAbs = Math.max(...data.map(Math.abs), 1);
    const maxPos = Math.max(0, ...data), maxNeg = Math.abs(Math.min(0, ...data));
    const maxBarH = tall ? 120 : 170;
    const frameTop = tall ? 44 : 58, labelGap = 16;
    const maxPosH = maxPos / maxAbs * maxBarH, maxNegH = maxNeg / maxAbs * maxBarH;
    const yZero = frameTop + maxPosH + labelGap;
    const frameBottom = yZero + maxNegH + 22;
    const groupLabelY = frameBottom + 14;
    const innerPad = 8, cellMaxW = tall ? 26 : 34;
    const barWFor = slotW => Math.min(Math.max(slotW * 0.74, 5), cellMaxW);
    const items = data.map((v, id) => ({ v, id }));
    const initialGroups = Array.from({ length: p }, (_, i) =>
      data.slice(i * m, (i + 1) * m).map((v, k) => ({ v, id: i * m + k })));
    const initialSpans = Array.from({ length: p }, (_, i) => [i, i]);
    const initial = { groups: initialGroups, spans: initialSpans };
    const clone = st => ({ groups: st.groups.map(g => g.slice()), spans: st.spans.map(s => s ? s.slice() : null) });
    const merge = (a, b) => {
      const out = []; let i = 0, j = 0;
      while (i < a.length || j < b.length) {
        if (j >= b.length || (i < a.length && a[i].v <= b[j].v)) out.push(a[i++]);
        else out.push(b[j++]);
      }
      return out;
    };
    const sameGroups = (a, b) => a.groups.every((g, i) =>
      g.length === b.groups[i].length && g.every((o, j) => o.id === b.groups[i][j].id));
    const ops = [{ kind: 'start' }], states = [initial];
    let cur = initial;
    if (algo === 'oddeven') {
      if (m > 1) {
        ops.push({ kind: 'local' });
        const next = clone(cur);
        next.groups = next.groups.map(g => g.slice().sort((a, b) => a.v - b.v));
        states.push(next); cur = next;
      }
      for (let ph = 0; ph < p; ph++) {
        const next = clone(cur), pairs = [];
        const start = ph % 2 === 0 ? 0 : 1;
        for (let a = start; a + 1 < p; a += 2) pairs.push([a, a + 1]);
        for (const [a, b] of pairs) {
          const merged = merge(next.groups[a], next.groups[b]);
          next.groups[a] = merged.slice(0, m);
          next.groups[b] = merged.slice(m);
        }
        ops.push({ kind: 'phase', ph, pairs, unchanged: sameGroups(cur, next) });
        states.push(next); cur = next;
      }
    } else {
      ops.push({ kind: 'local' });
      let next = clone(cur);
      next.groups = next.groups.map(g => g.slice().sort((a, b) => a.v - b.v));
      states.push(next); cur = next;
      let level = 0;
      while (true) {
        const active = [];
        for (let i = 0; i < p; i++) if (cur.groups[i].length) active.push(i);
        if (active.length <= 1) break;
        const pairs = [];
        for (let k = 0; k + 1 < active.length; k += 2) pairs.push([active[k], active[k + 1]]);
        next = clone(cur);
        for (const [a, b] of pairs) {
          next.groups[a] = merge(next.groups[a], next.groups[b]);
          next.groups[b] = [];
          next.spans[a] = [cur.spans[a][0], cur.spans[b][1]];
          next.spans[b] = null;
        }
        ops.push({ kind: 'merge', level, pairs });
        states.push(next); cur = next; level++;
      }
    }
    const makePositions = state => {
      const map = {};
      state.groups.forEach((g, gi) => {
        if (!g.length || !state.spans[gi]) return;
        const span = state.spans[gi];
        const fx = rankLeft(span[0]), fw = rankRight(span[1]) - fx;
        const slotW = (fw - 2 * innerPad) / g.length;
        g.forEach((o, idx) => {
          const barH = Math.max(2, Math.abs(o.v) / maxAbs * maxBarH);
          const x = fx + innerPad + slotW * (idx + 0.5) - barWFor(slotW) / 2;
          map[o.id] = { x, y: o.v >= 0 ? yZero - barH : yZero, w: barWFor(slotW), h: barH, rank: gi, v: o.v };
        });
      });
      return map;
    };
    const thin = (g, x, y, fw, fh, a) => {
      if (a < .02) return;
      const o = { tone: 'deep', a, w: 1.2 };
      g.line(x, y, x + fw, y, o); g.line(x + fw, y, x + fw, y + fh, o);
      g.line(x + fw, y + fh, x, y + fh, o); g.line(x, y + fh, x, y, o);
    };
    const litFrame = (g, x, y, fw, fh, a, tone) => {
      if (a < .02) return;
      const o = { tone: tone || 'blue', hot: 1, a, w: 3 };
      g.line(x, y, x + fw, y, o); g.line(x + fw, y, x + fw, y + fh, o);
      g.line(x + fw, y + fh, x, y + fh, o); g.line(x, y + fh, x, y, o);
    };
    const drawFrames = (g, state, litSet, alpha, litTone) => {
      if (alpha < .02) return;
      state.groups.forEach((arr, gi) => {
        if (!arr.length || !state.spans[gi]) return;
        const span = state.spans[gi], x = rankLeft(span[0]), fw = rankRight(span[1]) - x;
        if (litSet && litSet.has(gi)) litFrame(g, x, frameTop, fw, frameBottom - frameTop, alpha * .9, litTone || 'blue');
        else thin(g, x, frameTop, fw, frameBottom - frameTop, alpha * .55);
      });
    };
    const drawLabels = (g, state, alpha) => {
      if (alpha < .02) return;
      state.groups.forEach((arr, gi) => {
        if (!arr.length || !state.spans[gi]) return;
        const span = state.spans[gi];
        g.text((rankLeft(span[0]) + rankRight(span[1])) / 2, groupLabelY, 'P' + span[0], { size: 14, tone: 'cyan', bold: 1, a: alpha });
      });
    };
    const drawValues = (g, u, posA, posB, opts) => {
      const t = ease(u), fade = opts.fadeIn ? out(u) : 1;
      const lift = opts.noLift ? 0 : 14;
      items.forEach(o => {
        const pa = posA[o.id], pb = posB[o.id];
        const x = mix(pa.x, pb.x, t), y = mix(pa.y, pb.y, t) - lift * Math.sin(Math.PI * t);
        const cw = mix(pa.w, pb.w, t);
        const hot = pa.rank !== pb.rank ? 1 : 0;
        const tone = opts.final && u >= .999 ? 'cyan' : (pb.v < 0 ? 'amber' : 'blue');
        g.cell(x, y, cw, pb.h, { tone, hot, a: fade, r: 3 });
        const ly = pb.v >= 0 ? y - 6 : y + pb.h + 12;
        g.text(x + cw / 2, ly, H.nf(pb.v), { size: Math.max(9, Math.min(13, cw * .7)), tone: pb.v < 0 ? 'amber' : 'white', bold: 1, a: fade });
      });
    };
    const startText = `Start with <b>${n}</b> values split into <b>${p}</b> ranks, <b>${m}</b> each.`;
    const localText = m > 1 ? `Each rank sorts its own <b>${m}</b> values, so every part is sorted before any merge or compare split.` : `Each rank has only one value, so local sort changes nothing.`;
    const phaseText = (ph, pairs, unchanged) => {
      const names = pairs.length ? pairs.map(([a, b]) => `P${a} and P${b}`).join(', ') : 'no pairs';
      let s = unchanged
        ? `Phase <b>${ph}</b>: ${names}. They are already ordered, so nothing changes.`
        : m === 1
          ? `Phase <b>${ph}</b>: ${names}. Each pair keeps the smaller value on the lower rank and the larger on the higher rank.`
          : `Phase <b>${ph}</b>: ${names}. Each pair merges its two sorted parts of <b>${m}</b> values; the lower rank keeps the smaller <b>${m}</b>, the higher rank keeps the larger <b>${m}</b>.`;
      if (ph === p - 1) s += ` After this phase the data is sorted.`;
      return s;
    };
    const treeText = (pairs, level, final) => {
      const names = pairs.map(([a, b]) => `P${a} and P${b}`).join(', ');
      let s = level === 0
        ? `Merge the sorted parts: ${names}. The lower rank in each pair keeps the combined sorted part, so one wide frame replaces two frames.`
        : `Merge the two sorted halves: ${names}. The lower rank keeps the final sorted part of all <b>${n}</b> values.`;
      if (final) s += ` The data is sorted after <b>${Math.log2(p)}</b> merge levels.`;
      return s;
    };
    const steps = ops.map((op, idx) => {
      const A = states[idx - 1] || states[0], B = states[idx];
      const posA = makePositions(A), posB = makePositions(B);
      if (op.kind === 'start') {
        return { text: startText, sec: 1.4, draw: (g, u) => { drawFrames(g, A, null, out(u)); drawLabels(g, A, out(u)); drawValues(g, u, posA, posB, { fadeIn: true, noLift: true }); } };
      }
      if (op.kind === 'local') {
        return { text: localText, sec: 2, draw: (g, u) => { drawFrames(g, A, null, 1); drawLabels(g, A, 1); drawValues(g, u, posA, posB, {}); } };
      }
      if (op.kind === 'phase') {
        const lit = new Set(op.pairs.flat());
        return { text: phaseText(op.ph, op.pairs, op.unchanged), sec: 2.4, draw: (g, u) => { drawFrames(g, A, lit, 1); drawLabels(g, A, 1); drawValues(g, u, posA, posB, { final: op.ph === p - 1 }); } };
      }
      const litA = new Set(op.pairs.flat()), litB = new Set(op.pairs.map(([a]) => a));
      return { text: treeText(op.pairs, op.level, op.level === Math.log2(p) - 1), sec: 2.6, draw: (g, u) => {
        const t = seg(u, .25, .75), aA = 1 - out(t), aB = out(t);
        drawFrames(g, A, litA, aA); drawLabels(g, A, aA);
        drawFrames(g, B, litB, aB); drawLabels(g, B, aB);
        drawValues(g, u, posA, posB, { final: op.level === Math.log2(p) - 1 });
      } };
    });
    const finalState = states[states.length - 1];
    const sorted = finalState.groups.flat().slice().sort((a, b) => a.v - b.v).map(o => o.v);
    return { w, h, steps, result: { sorted, phases: algo === 'oddeven' ? p : Math.log2(p) } };
  }
});

/* tconv: transposed convolution as stamping. */
Scene.add('tconv', {
  check(sp) {
    const { mat } = Scene.H;
    if (!mat(sp.x)) return 'x must be a number matrix up to 3 by 3';
    if (!mat(sp.k)) return 'k must be a number matrix up to 3 by 3';
    if (sp.x.length > 3 || sp.x[0].length > 3) return 'x must be at most 3 by 3';
    if (sp.k.length > 3 || sp.k[0].length > 3) return 'k must be at most 3 by 3';
    if (typeof sp.s !== 'number' || !Number.isInteger(sp.s) || sp.s < 1 || sp.s > 3) return 'stride must be an integer from 1 to 3';
    return '';
  },
  build(sp, tall) {
    const { nf, seg, out, ease, clamp } = Scene.H;
    const Xi = sp.x.length, Xj = sp.x[0].length, Ki = sp.k.length, Kj = sp.k[0].length, s = sp.s;
    const Or = (Xi - 1) * s + Ki, Oc = (Xj - 1) * s + Kj;
    const fmt = v => nf(v, 2);

    const stamps = [];
    for (let i = 0; i < Xi; i++) for (let j = 0; j < Xj; j++) stamps.push({ i, j, val: sp.x[i][j] });
    const outCells = Array.from({ length: Or }, () => Array.from({ length: Oc }, () => ({ sum: 0, count: 0, terms: [] })));
    for (const st of stamps) for (let ki = 0; ki < Ki; ki++) for (let kj = 0; kj < Kj; kj++) {
      const r = st.i * s + ki, c = st.j * s + kj, add = st.val * sp.k[ki][kj];
      outCells[r][c].sum += add; outCells[r][c].count += 1; outCells[r][c].terms.push(add);
    }
    const result = outCells.map(row => row.map(cell => cell.sum));

    const w = tall ? 460 : 820, h = tall ? 560 : 460;
    const margin = tall ? 14 : 18, labelH = tall ? 22 : 24, formulaH = 14;
    let inputX, inputY, inputLabelY, kernelX, kernelY, kernelLabelY, outputX, outputY, outputLabelY, outputFormulaY, csMat, csOut;
    if (!tall) {
      const gapInputKernel = 30, gapLeftToOutput = 80, gapLabelToFormula = 2;
      csMat = 52;
      inputX = margin; inputLabelY = margin; inputY = inputLabelY + labelH;
      kernelLabelY = inputY + Xi * csMat + gapInputKernel; kernelY = kernelLabelY + labelH; kernelX = margin;
      const leftMaxW = Math.max(Xj, Kj) * csMat;
      outputX = margin + leftMaxW + gapLeftToOutput;
      outputLabelY = margin; outputFormulaY = outputLabelY + labelH + gapLabelToFormula; outputY = outputFormulaY + formulaH;
      const availW = w - outputX - margin, availH = h - outputY - margin;
      csOut = Math.min(availW / Oc, availH / Or, 56);
    } else {
      const gapSide = 14, gapTop = 40, gapLabelToFormula = 2;
      csMat = Math.min((w - 2 * margin - gapSide) / (Xj + Kj), 46);
      inputX = margin; inputLabelY = margin; inputY = inputLabelY + labelH;
      kernelX = margin + Xj * csMat + gapSide; kernelLabelY = margin; kernelY = kernelLabelY + labelH;
      const topH = Math.max(Xi, Ki) * csMat;
      outputLabelY = inputY + topH + gapTop; outputFormulaY = outputLabelY + labelH + gapLabelToFormula; outputY = outputFormulaY + formulaH;
      const availW = w - 2 * margin, availH = h - outputY - margin;
      csOut = Math.min(availW / Oc, availH / Or, 48);
      outputX = margin + (availW - Oc * csOut) / 2;
    }

    function drawMat(g, mat, x0, y0, cs, tone, hotMap, alpha = 1) {
      for (let i = 0; i < mat.length; i++) for (let j = 0; j < mat[0].length; j++) {
        const o = { t: fmt(mat[i][j]), tone, size: cs * 0.42, r: cs * 0.14, a: alpha };
        if (hotMap && hotMap[i] && hotMap[i][j]) o.hot = hotMap[i][j];
        g.cell(x0 + j * cs, y0 + i * cs, cs - 2, cs - 2, o);
      }
    }
    function drawInput(g, hotMap, alpha = 1) {
      drawMat(g, sp.x, inputX, inputY, csMat, 'blue', hotMap, alpha);
      g.text(inputX + Xj * csMat / 2, inputLabelY, 'input x', { size: 16, tone: 'cyan', bold: 1 });
    }
    function drawKernel(g, hotMap, alpha = 1) {
      drawMat(g, sp.k, kernelX, kernelY, csMat, 'blue', hotMap, alpha);
      g.text(kernelX + Kj * csMat / 2, kernelLabelY, 'kernel k', { size: 16, tone: 'cyan', bold: 1 });
    }
    function drawOutputLabel(g) {
      g.text(outputX + Oc * csOut / 2, outputLabelY, 'output', { size: 16, tone: 'cyan', bold: 1 });
    }
    function drawOutputGrid(g, data, flash) {
      for (let r = 0; r < Or; r++) for (let c = 0; c < Oc; c++) {
        const cell = data[r][c];
        const tone = cell.count === 0 ? 'off' : cell.count === 1 ? 'cyan' : 'amber';
        const o = { tone, size: csOut * 0.4, r: csOut * 0.14 };
        if (cell.count > 0) o.t = fmt(cell.sum);
        if (flash && flash.has(r + ',' + c)) o.hot = 0.8;
        g.cell(outputX + c * csOut, outputY + r * csOut, csOut - 2, csOut - 2, o);
      }
    }
    function rectFrame(g, x, y, w, h, a, color, hot = 0) {
      if (a <= 0.01) return;
      const lw = 2.5;
      g.line(x, y, x + w, y, { color, a, hot, w: lw });
      g.line(x + w, y, x + w, y + h, { color, a, hot, w: lw });
      g.line(x + w, y + h, x, y + h, { color, a, hot, w: lw });
      g.line(x, y + h, x, y, { color, a, hot, w: lw });
    }
    function applyStampFull(data, stampIdx) {
      const st = stamps[stampIdx];
      for (let ki = 0; ki < Ki; ki++) for (let kj = 0; kj < Kj; kj++) {
        const r = st.i * s + ki, c = st.j * s + kj;
        data[r][c].sum += st.val * sp.k[ki][kj];
        data[r][c].count++;
      }
    }
    function expr(terms) {
      return terms.map((t, i) => {
        const a = fmt(Math.abs(t));
        if (i === 0) return t < 0 ? '−' + a : a;
        return t < 0 ? ' − ' + a : ' + ' + a;
      }).join('');
    }

    const steps = [];

    steps.push({
      text: `Input ${Xi}×${Xj}, kernel ${Ki}×${Kj}, stride ${s}. Output rows = (${Xi} − 1) × ${s} + ${Ki} = <b>${Or}</b>, columns = (${Xj} − 1) × ${s} + ${Kj} = <b>${Oc}</b>.`,
      sec: 2.2,
      draw: (g, u) => {
        drawInput(g); drawKernel(g); drawOutputLabel(g);
        const data = Array.from({ length: Or }, () => Array.from({ length: Oc }, () => ({ sum: 0, count: 0 })));
        drawOutputGrid(g, data);
        g.text(outputX + Oc * csOut / 2, outputFormulaY, `${Or} × ${Oc}`, { size: 14, tone: 'cyan', bold: 1 });
      }
    });

    steps.push({
      text: `The first input value ${fmt(sp.x[0][0])} multiplies the whole kernel. It stamps at output position (0,0), cell by cell.`,
      sec: 3,
      draw: (g, u) => {
        const hotIn = [[0.8]];
        const hotK = Array.from({ length: Ki }, () => Array.from({ length: Kj }, () => 0.4));
        drawInput(g, hotIn); drawKernel(g, hotK); drawOutputLabel(g);
        const data = Array.from({ length: Or }, () => Array.from({ length: Oc }, () => ({ sum: 0, count: 0 })));
        const total = Ki * Kj;
        const kProg = out(seg(u, .25, .95));
        const kCount = Math.floor(kProg * total);
        for (let m = 0; m < kCount; m++) {
          const ki = Math.floor(m / Kj), kj = m % Kj;
          const r = ki, c = kj;
          data[r][c].sum += sp.x[0][0] * sp.k[ki][kj];
          data[r][c].count = 1;
        }
        drawOutputGrid(g, data);
        const inCx = inputX + (0 + .5) * csMat, inCy = inputY + (0 + .5) * csMat;
        const outCx = outputX + Kj * csOut / 2, outCy = outputY + Ki * csOut / 2;
        g.arrow(inCx, inCy, outCx, outCy, { u: out(seg(u, .1, .5)), bend: .12 });
        rectFrame(g, outputX, outputY, Kj * csOut, Ki * csOut, out(seg(u, .1, .3)), '#8fd0ff', 0.3);
      }
    });

    const totalStamps = stamps.length;
    steps.push({
      text: `Each remaining input value stamps the kernel at its stride position. When a stamp hits an occupied cell, the new contribution is added to the running sum.`,
      sec: Math.max(2, (totalStamps - 1) * 1.8),
      draw: (g, u) => {
        drawInput(g); drawKernel(g); drawOutputLabel(g);
        const data = Array.from({ length: Or }, () => Array.from({ length: Oc }, () => ({ sum: 0, count: 0 })));
        const flash = new Set();
        applyStampFull(data, 0);
        const remaining = totalStamps - 1;
        if (remaining > 0) {
          const pro = u * remaining;
          const curIdx = Math.min(Math.floor(pro), remaining - 1);
          for (let p = 1; p < curIdx; p++) applyStampFull(data, p);
          const st = stamps[curIdx];
          const local = pro - curIdx;
          const kTotal = Ki * Kj;
          const kProg = out(seg(local, .2, .9));
          const kCount = Math.floor(kProg * kTotal);
          for (let m = 0; m < kCount; m++) {
            const ki = Math.floor(m / Kj), kj = m % Kj;
            const r = st.i * s + ki, c = st.j * s + kj;
            if (data[r][c].count > 0) flash.add(r + ',' + c);
            data[r][c].sum += st.val * sp.k[ki][kj];
            data[r][c].count++;
          }
          drawOutputGrid(g, data, flash);
          const inCx = inputX + (st.j + .5) * csMat, inCy = inputY + (st.i + .5) * csMat;
          const outCx = outputX + st.j * s * csOut + Kj * csOut / 2, outCy = outputY + st.i * s * csOut + Ki * csOut / 2;
          g.arrow(inCx, inCy, outCx, outCy, { u: out(seg(local, .1, .4)), bend: .12 });
          rectFrame(g, outputX + st.j * s * csOut, outputY + st.i * s * csOut, Kj * csOut, Ki * csOut, out(seg(local, .05, .25)), '#8fd0ff', 0.3);
          const hotIn = Array.from({ length: Xi }, (_, i) => Array.from({ length: Xj }, (_, j) => (i === st.i && j === st.j ? 0.8 : 0)));
          const hotK = Array.from({ length: Ki }, () => Array.from({ length: Kj }, () => 0.4));
          drawInput(g, hotIn); drawKernel(g, hotK);
        } else {
          drawOutputGrid(g, data);
        }
      }
    });

    let overlapCell = null;
    for (let r = 0; r < Or && !overlapCell; r++) for (let c = 0; c < Oc && !overlapCell; c++) {
      if (outCells[r][c].count > 1) overlapCell = { r, c, terms: outCells[r][c].terms, sum: outCells[r][c].sum };
    }
    let step4Text;
    if (overlapCell) {
      const ex = expr(overlapCell.terms);
      step4Text = `Output cell (${overlapCell.r}, ${overlapCell.c}) received ${ex} = <b>${fmt(overlapCell.sum)}</b>.`;
    } else {
      step4Text = `No stamps overlap because the stride ${s} is at least the kernel size ${Math.max(Ki, Kj)}.`;
    }
    steps.push({
      text: step4Text,
      sec: 2.6,
      draw: (g, u) => {
        drawInput(g); drawKernel(g); drawOutputLabel(g);
        const data = Array.from({ length: Or }, () => Array.from({ length: Oc }, () => ({ sum: 0, count: 0 })));
        for (let p = 0; p < totalStamps; p++) applyStampFull(data, p);
        drawOutputGrid(g, data, null);
        if (overlapCell) {
          const x0 = outputX + overlapCell.c * csOut, y0 = outputY + overlapCell.r * csOut;
          rectFrame(g, x0, y0, csOut, csOut, 0.8, '#e08a2c', 0.5);
        }
      }
    });

    return { w, h, steps, result };
  }
});

/* wave: positional encoding as clock hands. Every pair of numbers is one hand: fast hand, slow hand. Its height is sin, its width is cos */
Scene.add('wave', {
  check(sp) { const int = Number.isInteger; if (!int(sp.pos) || sp.pos < 0 || sp.pos > 200) return 'wave needs pos, 0 to 200'; if (!int(sp.d) || sp.d < 2 || sp.d > 8 || sp.d % 2) return 'wave needs d: 2, 4, 6 or 8'; if (sp.base !== undefined && !(sp.base > 1)) return 'wave: base is a number over 1 (usual: 10000)'; return ''; },
  build(sp, tall) {
    const { nf, seg, ease, out } = Scene.H, n = sp.d / 2, B = sp.base || 10000, ang = Array.from({ length: n }, (_, i) => sp.pos / Math.pow(B, 2 * i / sp.d)), w = tall ? 420 : 820, per = tall ? Math.min(2, n) : n, rows = Math.ceil(n / per), dx = w / per, r = Math.min(dx * .27, tall ? 62 : 92), dy = r * 2 + 104, h = rows * dy + 8, c = i => [(i % per + .5) * dx, Math.floor(i / per) * dy + r + 34];
    const dial = (g, i, th, a, txt) => { const [x, y] = c(i); const P = []; for (let q = 0; q <= 48; q++) P.push([x + r * Math.cos(q / 24 * Math.PI), y - r * Math.sin(q / 24 * Math.PI)]); g.path(P, { tone: 'deep', w: 1.6, a: .3 + .3 * a }); g.line(x - r, y, x + r, y, { a: .22, w: 1 }); g.line(x, y - r, x, y + r, { a: .22, w: 1 }); const X = x + r * Math.cos(th), Y = y - r * Math.sin(th); if (a > .05) { g.line(X, y, X, Y, { tone: 'cyan', w: 3, a }); g.line(x, y, X, y, { tone: 'amber', w: 3, a }); } g.line(x, y, X, Y, { tone: 'white', w: 3, a: .4 + .6 * a }); g.dot(X, Y, 6, { a: .4 + .6 * a, hot: a }); g.text(x, y - r - 18, `pair ${i}`, { size: 14, tone: 'deep' }); if (txt > .05) { g.text(x, y + r + 20, `angle ${nf(ang[i], 4)}`, { size: 14, a: txt }); g.text(x, y + r + 41, `sin ${nf(Math.sin(ang[i]), 4)}`, { size: 14, tone: 'cyan', a: txt }); g.text(x, y + r + 62, `cos ${nf(Math.cos(ang[i]), 4)}`, { size: 14, tone: 'amber', a: txt }); } };
    const steps = ang.map((t, i) => ({ text: `Pair ${i}: angle = ${sp.pos} ÷ ${nf(B)}<b>^(${2 * i}/${sp.d})</b> = ${sp.pos} ÷ ${nf(Math.pow(B, 2 * i / sp.d), 4)} = <b>${nf(t, 4)}</b> rad. Height of the hand = sin = <b>${nf(Math.sin(t), 4)}</b>, width = cos = <b>${nf(Math.cos(t), 4)}</b>.`, sec: 3, draw: (g, u) => ang.forEach((q, j) => dial(g, j, j < i ? q : j === i ? q * ease(seg(u, .05, .75)) : 0, j <= i ? (j === i ? 1 : .7) : 0, j < i ? 1 : j === i ? out(seg(u, .7, .95)) : 0)) }));
    steps.push({ text: `Count on from position 0 to ${sp.pos}: the first hand turns fast, later hands turn slowly. Together the hands show a different picture for each position, like the hour and minute hand of a clock.`, sec: 5, draw: (g, u) => ang.forEach((q, j) => dial(g, j, q * u, 1, u > .98 ? 1 : 0)) });
    return { w, h, steps, result: { angles: ang.map(v => +v.toFixed(6)) } };
  }
});
