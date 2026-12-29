// Figures for the example lecture. FIG returns the first picture; figInit connects the controls.
const FIG = {
  soft: () => FK.svg(540, 360, '', 'Three bars, one probability each'),
  mat: () => FK.svg(540, 400, '', 'A row of A meets a column of B'),
  area: () => FK.svg(540, 370, '', 'Area under a curve cut into strips'),
  amd: () => FK.svg(540, 370, '', 'Speedup against number of workers'),
};
const HERO = () => FK.skyline([[1, 2, 4, 2, 1], [2, 3, -5, 3, 2], [1, 2, 4, 2, 1]]);

function drawSoft(t) {
  const z = [2, 1, .1], e = z.map(v => Math.exp(v / t)), S = e.reduce((a, b) => a + b), p = e.map(v => v / S);
  FK.draw('soft', FK.line(30, 290, 510, 290) + p.map((v, i) => FK.box(60 + i * 150, 290 - 240 * v, 120, 240 * v, '', i ? '' : 'on') + FK.text(120 + i * 150, 278 - 240 * v, v.toFixed(2), 'big') + FK.text(120 + i * 150, 320, 'class ' + (i + 1)) + FK.text(120 + i * 150, 345, 'score ' + z[i], 'sub')).join(''));
  FK.say('softsay', t < .8 ? 'Low temperature: the winner takes almost everything.' : t > 1.6 ? 'High temperature: the classes become more equal.' : 'Close to plain softmax.');
}
const A = [[1, 2], [3, 4]], B = [[5, 6], [7, 8]];
function drawMat(n) {
  const i = n >> 1, j = n % 2, G = (x, y, M, f, press) => M.map((r, a) => r.map((v, b) => FK.box(x + b * 74, y + a * 74, 68, 68, v, f(a, b), press ? a * 2 + b : null)).join('')).join('');
  const C = A.map(r => B[0].map((_, q) => r[0] * B[0][q] + r[1] * B[1][q]));
  FK.draw('mat', FK.text(371, 24, 'B', 'big') + G(300, 38, B, (a, b) => b === j ? 'bl' : 'dim') + FK.text(68, 212, 'A', 'big') + G(90, 218, A, a => a === i ? 'or' : 'dim') + G(300, 218, C, (a, b) => a === i && b === j ? 'on' : '', true) + FK.text(486, 298, 'C', 'big') + FK.text(371, 392, 'press an answer', 'sub'));
  FK.say('matsay', `<b class="kc">${A[i][0]}</b> × <b class="kd">${B[0][j]}</b> + <b class="kc">${A[i][1]}</b> × <b class="kd">${B[1][j]}</b> = <b>${C[i][j]}</b>`);
}
function drawArea(n) {
  const f = x => x * x + 1, F = [50, 30, 460, 290], top = 5.2, w = F[2] / n, d = 2 / n; let s = '', sum = 0;
  for (let k = 0; k < n; k++) { const h = f((k + .5) * d); sum += h * d; s += `<g class="kb0 te"><rect x="${50 + k * w}" y="${320 - 290 * h / top}" width="${w}" height="${290 * h / top}"/></g>`; }
  FK.draw('area', s + FK.axes(...F, 'x = 2', '') + FK.curve(f, 0, 2, top, F));
  FK.say('areasay', `Strips add up to <b>${sum.toFixed(3)}</b>.<br>The exact area is 4.667.`);
}
function drawAmd(i) {
  const f = [.5, .75, .9, .95][i], S = p => 1 / (1 - f + f / p), F = [50, 30, 460, 290], y = v => 320 - 290 * v / 21;
  FK.draw('amd', FK.axes(...F, '64 workers', 'speedup') + FK.line(50, y(1 / (1 - f)), 510, y(1 / (1 - f)), 'dash or') + FK.text(505, y(1 / (1 - f)) - 10, 'limit ' + Math.round(1 / (1 - f)), 'sub', 'end') + FK.curve(S, 1, 64, 21, F));
  FK.say('amdsay', `64 workers give a speedup of <b>${S(64).toFixed(1)}</b>.<br>The limit is ${Math.round(1 / (1 - f))}.`);
}
function figInit() {
  FK.slider('tau', drawSoft);
  drawMat(0); FK.press('mat', drawMat);
  FK.slider('strips', drawArea);
  FK.buttons('frac', drawAmd, 2);
}
