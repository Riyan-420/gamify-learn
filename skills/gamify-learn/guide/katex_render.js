// stdin: JSON list of [tex, display]; stdout: JSON list of HTML. \ka \kb \kc \kd colour a variable.
const k = require('../assets/katex/katex.min.js');
let s = '';
process.stdin.on('data', d => s += d).on('end', () => {
  const m = {};
  for (const c of 'abcd') m['\\k' + c] = `\\htmlClass{k${c}}{#1}`;
  const out = JSON.parse(s).map(([t, d]) => {
    try { return k.renderToString(t, { displayMode: d, trust: true, strict: false, throwOnError: true, macros: { ...m } }); }
    catch (e) { console.error(t + '\n  ' + e.message); process.exit(1); }
  });
  process.stdout.write(JSON.stringify(out));
});
