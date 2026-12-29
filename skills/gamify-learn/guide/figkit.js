// Drawing helpers for lecture figures. One style for every subject; the subject decides the form.
// Colours: '' neutral, 'on' topic colour, 'ga' gold, 'te' teal, 'or' orange, 'bl' blue; add 'dim' to fade, 'dash' for a dashed outline, 'sm' for small text.
const FK = {
  svg: (w, h, inner, label = '') => `<svg viewBox="0 0 ${w} ${h}" class="fk" role="img" aria-label="${label}">${inner}</svg>`,
  text: (x, y, t, cls = '', anchor = 'middle') => `<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${t}</text>`,
  // box with a centred label; put '\n' in the label for a second, lighter line. data-i makes it pressable with FK.press
  box(x, y, w, h, label = '', cls = '', i = null) {
    const L = String(label).split('\n'), cy = y + h / 2 + 7, low = h < 56, y1 = y + h / 2 - (low ? 6 : 7);
    const t = L.length > 1 ? FK.text(x + w / 2, y1, L[0]) + FK.text(x + w / 2, y1 + (low ? 21 : 24), L[1], 'sub') : label === '' ? '' : FK.text(x + w / 2, cy, L[0]);
    return `<g class="kb0 ${cls}" ${i === null ? '' : `data-i="${i}" tabindex="0" role="button" aria-label="${L.join(', ')}"`}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(10, h / 4)}"/>${t}</g>`;
  },
  circle(x, y, r, label = '', cls = '', i = null) {
    return `<g class="kb0 ${cls}" ${i === null ? '' : `data-i="${i}" tabindex="0" role="button" aria-label="${label}"`}><circle cx="${x}" cy="${y}" r="${r}"/>${label === '' ? '' : FK.text(x, y + 7, label)}</g>`;
  },
  // a row of cells, for arrays: FK.cells(x, y, size, [values], i => class)
  cells: (x, y, s, v, cls = () => '') => v.map((t, i) => FK.box(x + i * (s + 4), y, s, s, t, 'cel0 ' + cls(i))).join(''),
  line: (x1, y1, x2, y2, cls = '') => `<path class="kl ${cls}" d="M${x1} ${y1}L${x2} ${y2}"/>`,
  path: (d, cls = '') => `<path class="kl ${cls}" d="${d}"/>`,
  arrow(x1, y1, x2, y2, cls = '', label = '') {
    const a = Math.atan2(y2 - y1, x2 - x1), p = (r, t) => `${(x2 - r * Math.cos(a + t)).toFixed(1)} ${(y2 - r * Math.sin(a + t)).toFixed(1)}`;
    const e = `${(x2 - 10 * Math.cos(a)).toFixed(1)} ${(y2 - 10 * Math.sin(a)).toFixed(1)}`;
    return `<g class="ka0 ${cls}"><path class="kl" d="M${x1} ${y1}L${e}"/><path class="kh" d="M${x2} ${y2}L${p(14, .45)}L${p(14, -.45)}z"/>${label ? FK.text((x1 + x2) / 2 - 14 * Math.sin(a), (y1 + y2) / 2 + 14 * Math.cos(a) * (Math.cos(a) < 0 ? 1 : -1) + 4, label, 'sub') : ''}</g>`;
  },
  // a thread: wavy line with an arrow head, n waves long (18 px each)
  thread: (x, y, n, cls = '') => `<g class="ka0 ${cls}"><path class="kl" d="M${x} ${y}q9 9 0 18${'t0 18'.repeat(n - 1)}"/><path class="kh" d="M${x - 6} ${y + 18 * n - 3}l6 9l6 -9z"/></g>`,
  // axes for a graph, and a curve: f is drawn from a to b inside the frame [x, y, w, h] with the y range 0..top
  axes: (x, y, w, h, xl = '', yl = '') => `<path class="kax" d="M${x} ${y - 8}V${y + h}H${x + w + 8}"/>` + FK.text(x + w, y + h + 26, xl, '', 'end') + FK.text(x + 10, y + 4, yl, '', 'start'),
  curve(f, a, b, top, [x, y, w, h], cls = 'on') {
    let d = '';
    for (let k = 0; k <= 120; k++) { const t = a + (b - a) * k / 120; d += `${k ? 'L' : 'M'}${(x + w * k / 120).toFixed(1)} ${(y + h - h * Math.min(1.02, f(t) / top)).toFixed(1)}`; }
    return `<path class="kc0 ${cls}" d="${d}"/>`;
  },
  // isometric blocks for the page header: rows of heights, 0 to 5; a negative height is drawn in the second colour
  skyline(rows, u = 30) {
    const P = (x, y, z) => [(x - y) * .866 * u, (x + y) * .5 * u - z * u], q = (...a) => P(...a).map(v => v.toFixed(1)).join();
    const box = (x, y, z, w, d, h, c) => `<g class="${c}"><polygon class="fl" points="${q(x, y + d, z)} ${q(x + w, y + d, z)} ${q(x + w, y + d, z + h)} ${q(x, y + d, z + h)}"/><polygon class="fr2" points="${q(x + w, y, z)} ${q(x + w, y + d, z)} ${q(x + w, y + d, z + h)} ${q(x + w, y, z + h)}"/><polygon class="ft" points="${q(x, y, z + h)} ${q(x + w, y, z + h)} ${q(x + w, y + d, z + h)} ${q(x, y + d, z + h)}"/></g>`;
    const n = rows.length, m = Math.max(...rows.map(r => r.length)), S = 2;
    let s = box(-.5, -.5, -.7, m * S + .4, n * S + .4, .5, 'base');
    rows.forEach((r, j) => r.forEach((h, i) => { if (h) s += `<g class="pl ${h < 0 ? 'on' : 'before'}">${box(i * S, j * S, 0, 1.4, 1.4, Math.abs(h), 'p')}</g>`; }));
    const L = -(n * S + .5) * .866 * u, W = ((n + m) * S + 1) * .866 * u, H = ((n + m) * S + 1) * .5 * u;
    return `<svg class="iso" viewBox="${(L - 10).toFixed(0)} -150 ${(W + 20).toFixed(0)} ${(H + 175).toFixed(0)}">${s}</svg>`;
  },
  hero: () => FK.skyline([[2, 1, 3, 2, 4], [1, 2, -3, 1, 2], [2, 1, 2, 1, 1]]),
  // put new drawing code into figure `name`
  draw(name, inner) { document.querySelectorAll(`[data-fig="${name}"] svg`).forEach(s => s.innerHTML = inner); },
  say(id, h) { const e = document.getElementById(id); if (e) e.innerHTML = h; },
  // connect blocks.slider(id, ...): fn(value) runs now and at every move
  slider(id, fn) { const e = document.getElementById(id), v = () => { e.style.setProperty('--v', (e.value - e.min) / (e.max - e.min) * 100 + '%'); FK.say(id + '-v', e.value); fn(+e.value); }; e.addEventListener('input', v); v(); },
  // connect blocks.buttons(id, ...): fn(index) runs now for button `first` and at every press
  buttons(id, fn, first = 0) { const B = [...document.querySelectorAll(`#${id} button`)], go = i => { B.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); fn(i); }; B.forEach((b, k) => b.onclick = () => go(k)); go(first); },
  // press a data-i shape inside figure `name`: fn(index)
  press(name, fn) {
    document.querySelectorAll(`[data-fig="${name}"]`).forEach(g => {
      const go = e => { const t = e.target.closest('[data-i]'); if (t) { fn(+t.dataset.i); return true; } };
      g.addEventListener('click', go); g.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && go(e)) e.preventDefault(); });
    });
  },
};
