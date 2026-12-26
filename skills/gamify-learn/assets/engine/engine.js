/* gamify-learn engine. Reads window.__COURSE (see references/schema.md). No dependencies, works offline. */
(function(){
'use strict';
const D=window.__COURSE;
const tok=n=>'var(--'+n+')';
const PL={lw:3.5,bw:1.5,mw:1.5,font:'inherit',grid:tok('g-grid'),axis:tok('g-axis'),ink:tok('g-ink'),halo:tok('g-halo'),at:tok('g-s0'),series:[0,1,2].map(i=>tok('g-s'+i))};
const SLUG=(D.slug||D.title||'course').toString().toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,40);
const KEY='gamify_learn_'+SLUG+'_v1';
let S={last:'',ans:{},cards:{},done:{},dumps:{},hooks:{},calm:false,sfx:false,tmin:D.focus_minutes||15,seen:false,solves:{},spot:{},unlockAll:false,pos:{},rv:{},wu:{},cd:{},swipe:true,lastq:null};
try{Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const $=(el,q)=>el.querySelector(q), $$=(el,q)=>[...el.querySelectorAll(q)];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>ymd(new Date());
const addDays=n=>{const d=new Date();d.setDate(d.getDate()+n);return ymd(d)};
const dnum=s=>Math.floor(new Date(s+'T00:00:00').getTime()/864e5);
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
/* math: $...$ inline and $$...$$ display, drawn by KaTeX (build.py inlines KaTeX only when a course uses math).
   Colour macros: \cA{..} to \cF{..} use the same six colours as the decode step; \hl{..} highlights. */
const MACROS=(()=>{
  const m={'\\hl':'\\htmlClass{hl}{\\colorbox{white}{$#1$}}'};'ABCDEF'.split('').forEach((L,i)=>{m['\\c'+L]='\\htmlClass{k'+i+'}{#1}'});
  /* short names for the maths a course keeps writing: sets, norms, derivatives, probability, linear algebra */
  const sh={R:'\\mathbb{R}',N:'\\mathbb{N}',Z:'\\mathbb{Z}',Q:'\\mathbb{Q}',C:'\\mathbb{C}',E:'\\mathbb{E}',T:'^{\\top}',inv:'^{-1}',dd:'\\,\\mathrm{d}',given:'\\mid',
    abs:'\\left|#1\\right|',norm:'\\left\\lVert #1\\right\\rVert',set:'\\left\\{#1\\right\\}',ip:'\\left\\langle #1,#2\\right\\rangle',
    dv:'\\frac{\\mathrm{d}#1}{\\mathrm{d}#2}',pdv:'\\frac{\\partial #1}{\\partial #2}',eval:'\\left.#1\\right|_{#2}',vect:'\\mathbf{#1}',
    Var:'\\operatorname{Var}',Cov:'\\operatorname{Cov}',tr:'\\operatorname{tr}',rank:'\\operatorname{rank}',diag:'\\operatorname{diag}',sign:'\\operatorname{sign}',
    argmax:'\\operatorname*{arg\\,max}',argmin:'\\operatorname*{arg\\,min}'};
  Object.keys(sh).forEach(k=>{m['\\'+k]=sh[k]});
  return m;
})();
function mathR(tex,display){
  if(!window.katex)return '<code>'+esc(tex)+'</code>';
  try{return katex.renderToString(tex,{displayMode:!!display,throwOnError:false,strict:false,trust:c=>c.command==='\\htmlClass'||c.command==='\\htmlStyle',output:'html',macros:Object.assign({},MACROS)})}
  catch(e){return '<code>'+esc(tex)+'</code>'}
}
function fmt(s){
  if(s==null)return '';
  const M=[];let t=String(s);
  /* a $ opens maths only if a non-space follows it, and closes it only if a non-space precedes it and no digit follows:
     "$1,000 and $2,000" stays money, "$3x+4=19$" is maths; write \$ for a literal dollar sign next to maths */
  if(t.indexOf('$')>=0)t=t.replace(/\\\$/g,'\u0003').replace(/\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]*?[^\s$])\$(?!\d)/g,(m,d,i)=>{M.push(d!=null?mathR(d,true):mathR(i,false));return '\u0001'+(M.length-1)+'\u0002'});
  t=t
   .replace(/\[\[(\d)\|([^\]]+)\]\]/g,'<b class="k$1">$2</b>')
   .replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>')
   .replace(/`([^`]+)`/g,'<code>$1</code>')
   .replace(/==([^=]+)==/g,'<mark>$1</mark>');
  return (M.length?t.replace(/\u0001(\d+)\u0002/g,(m,i)=>M[+i]):t).replace(/\u0003/g,'$');
}
/* does this text hold real maths (not just money like "$1,000 and $2,000")? */
const hasMath=s=>/\$\$[\s\S]+?\$\$|\$(?!\s)[^$\n]*?[^\s$]\$(?!\d)/.test(String(s).replace(/\\\$/g,'\u0003'));
const fmtF=s=>String(s==null?'':s).replace(/\[\[(\d)\|([^\]]+)\]\]/g,'<b class="k$1">$2</b>');

/* ---------- normalise course ---------- */
const QUESTS=D.quests||[];const BANK={},CARDS={};
QUESTS.forEach((q,i)=>{
  q.n=i+1;q.id=q.id||('q'+q.n);q.world=q.world||('1-'+q.n);q.minutes=q.minutes||12;
  q.quiz=(q.quiz||[]).map((x,j)=>{const id=q.id+'-'+(x.id||('q'+(j+1)));const o=Object.assign({},x,{id,quest:q.id});BANK[id]=o;return o});
  q.cardsList=(q.cards||[]).map((c,j)=>{const id=q.id+'-c'+(j+1);CARDS[id]={f:c.front||c.f,b:c.back||c.b,quest:q.id,concepts:c.concepts||[]};return id});
  q.steps=buildSteps(q);
});
/* ---------- sources: where each part comes from (lecture slides, book chapters, pages) ----------
   course.sources = [{id:'L6', label:'Lecture 6', title:'MT, Attention & Self-Attention', unit:'slide'}]
   source on a quest, step or quiz question = 'L6:28-31' (or a list of them). Missing = shown nowhere, never guessed. */
const SRC={};(D.sources||[]).forEach(s=>{if(s&&s.id)SRC[s.id]=s});
const UNIT={slide:['slide','slides'],page:['p.','pp.'],ch:['ch.','ch.'],chapter:['ch.','ch.'],section:['§','§§'],part:['part','parts'],min:['at','at']};
function srcText(v,long){
  return (v==null?[]:Array.isArray(v)?v:[v]).map(r=>{
    const m=String(r).match(/^([^:]+)(?::\s*(.+))?$/),s=m&&SRC[m[1].trim()];if(!s)return esc(r);
    const rng=(m[2]||'').trim(),u=UNIT[s.unit||'page']||[s.unit,s.unit];
    return esc(s.label||s.id)+(long&&s.title?' ('+esc(s.title)+')':'')+(rng?', '+u[/[-,]/.test(rng)?1:0]+' '+esc(rng.replace(/(\d)\s*-\s*(\d)/g,'$1–$2')):'');
  }).join('; ');
}
const questById=id=>QUESTS.find(q=>q.id===id);
const qSrc=Qn=>Qn&&(Qn.source||(questById(Qn.quest)||{}).source);
function buildSteps(q){
  /* the opening and closing screens appear only when the course wrote something for them */
  const out=q.question||q.outcomes?[{t:'mission'}]:[];const placed=new Set();let cardsPlaced=false;
  if(q.n>1&&q.warmup!==false&&QUESTS.slice(0,q.n-1).some(p=>p.quiz.length))out.push({t:'warmup'});
  (q.steps||[]).forEach(s=>{
    if(s.type==='quiz'){const ids=(s.ids||q.quiz.map(x=>x.id.split('-').slice(1).join('-'))).map(x=>q.id+'-'+x);ids.forEach(id=>{if(BANK[id]&&!placed.has(id)){placed.add(id);out.push({t:'question',id})}})}
    else if(s.type==='cards'){out.push({t:'cards'});cardsPlaced=true}
    else out.push(Object.assign({t:s.type},s));
  });
  q.quiz.forEach(x=>{if(!placed.has(x.id))out.push({t:'question',id:x.id})});
  if(!cardsPlaced&&q.cardsList.length)out.push({t:'cards'});
  if(q.recap||q.outcomes)out.push({t:'recap'});
  return out;
}
/* concept ledger: what is taught where, so the story stays in one direction and ideas can be relearned */
const CON={};(D.concepts||[]).forEach(c=>{CON[c.id]=Object.assign({},c)});
QUESTS.forEach((q,qi)=>q.steps.forEach((st,i)=>{(st.teaches||[]).forEach(id=>{CON[id]=CON[id]||{id,name:id.replace(/_/g,' ')};if(CON[id].quest==null){CON[id].quest=qi;CON[id].step=i}})}));
const CONLIST=Object.values(CON).filter(c=>c.quest!=null).sort((a,b)=>a.quest-b.quest||a.step-b.step);
const SOLVE={};QUESTS.forEach(q=>q.steps.forEach((st,i)=>{if(st.t==='solve'||st.t==='unseen'||st.t==='net'&&st.mode!=='worked'&&st.mode)SOLVE[q.id+'-s'+i]={concepts:st.needs||[],quest:q.id,step:i,title:st.title}}));
const cname=id=>(CON[id]&&CON[id].name)||id;
const chips=ids=>ids.map(id=>'<span class="cchip">'+esc(cname(id))+'</span>').join(' ');
function conceptNeeds(q){const qi=q.n-1,set=new Set(q.needs||[]);q.steps.forEach(st=>(st.needs||[]).forEach(c=>set.add(c)));return [...set].filter(c=>CON[c]&&CON[c].quest!=null&&CON[c].quest<qi)}
function mastery(cid){let n=0;
  Object.keys(BANK).forEach(id=>{if((BANK[id].concepts||[]).includes(cid)&&S.ans[id]&&S.ans[id].last)n++});
  Object.keys(CARDS).forEach(id=>{if((CARDS[id].concepts||[]).includes(cid)&&S.cards[id]&&S.cards[id].box>=2)n++});
  Object.keys(SOLVE).forEach(id=>{const r=S.solves[id];if(r&&r.r!=='no'&&SOLVE[id].concepts.includes(cid))n++});
  return Math.min(3,n)}
const FORCE=/[?&](reveal|selftest)/.test(location.search);
const isLocked=i=>D.linear!==false&&!S.unlockAll&&!FORCE&&i>0&&!S.done[QUESTS[i-1].id];

/* ---------- sound (off by default) ---------- */
let AC=null;
function beep(seq){
  if(!S.sfx||S.calm)return;
  try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();let t=AC.currentTime;
    seq.forEach(([f,d])=>{const o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(.06,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d);t+=d*.8})}catch(e){}
}
const SND={ok:()=>{beep([[660,.12],[990,.2]]);Ribbon.pulse(1)},bad:()=>beep([[220,.2],[175,.24]]),lvl:()=>{beep([[523,.1],[659,.1],[784,.24]]);Ribbon.pulse(1)},click:()=>beep([[520,.05]])};

/* ---------- light: the rim of every pane follows the cursor, a finger, and the front of the progress ribbon ---------- */
const root=document.getElementById('app'),hud=document.getElementById('hud'),navEl=document.getElementById('nav'),toasts=document.getElementById('toasts'),glCv=document.getElementById('ribbon');
if(S.calm)document.body.classList.add('calm');
const Rim=(()=>{let x=-999,y=-999,raf=0;
  function run(){raf=0;const fx=Rim.front;document.querySelectorAll('.rim,.btn').forEach(e=>{const r=e.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight)return;
    const near=x>r.left-240&&x<r.right+240&&y>r.top-240&&y<r.bottom+240,st=e.style;st.setProperty('--cx',near?Math.round(x-r.left)+'px':'-900px');st.setProperty('--cy',near?Math.round(y-r.top)+'px':'-900px');if(fx!=null&&e.classList.contains('rim')){st.setProperty('--lx',Math.round(fx-r.left)+'px');st.setProperty('--ly',Math.round(-r.top*.35)+'px')}})}
  const ask=()=>{if(!raf)raf=requestAnimationFrame(run)};
  addEventListener('pointermove',e=>{x=e.clientX;y=e.clientY;ask()},{passive:true});addEventListener('pointerdown',e=>{x=e.clientX;y=e.clientY;ask()},{passive:true});addEventListener('scroll',ask,{passive:true});
  return{front:null,ask}})();

/* ---------- chrome ---------- */
let where='Map';
const IC=(p,f)=>'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"'+(f?' data-f':'')+'>'+p+'</svg>';
const I_={menu:IC('<path d="M4 8h16M4 16h16"/>'),book:IC('<path d="M4 5.5c3-1 5.5-.7 8 1v12.500c-2.5-1.7-5-2-8-1zM20 5.500c-3-1-5.5-.7-8 1v12.500c2.5-1.7 5-2 8-1z"/>'),back:IC('<path d="M14.5 6l-6 6 6 6"/>'),back2:IC('<path d="M18 6l-6 6 6 6M11 6l-6 6 6 6"/>'),next2:IC('<path d="M6 6l6 6-6 6M13 6l6 6-6 6"/>'),next:IC('<path d="M9.5 6l6 6-6 6"/>'),map:IC('<path d="M4 7l5-2 6 2 5-2v12l-5 2-6-2-5 2zM9 5v12M15 7v12"/>'),
  ok:IC('<path d="M5 12.500l4.5 4.500L19 7.5"/>'),bad:IC('<path d="M12 7v6M12 16.700v.1"/><circle cx="12" cy="12" r="9"/>'),lock:IC('<rect x="6" y="11" width="12" height="8" rx="2.5"/><path d="M8.5 11V8.500a3.5 3.5 0 0 1 7 0V11"/>'),close:IC('<path d="M7 7l10 10M17 7L7 17"/>'),more:IC('<path d="M7 10l5 5 5-5"/>'),
  mark:'<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="mk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3e9ff"/><stop offset=".35" stop-color="#a56bff"/><stop offset=".7" stop-color="#5a19d8"/><stop offset="1" stop-color="#7ea0ff"/></linearGradient></defs><path d="M25 10.500C22.5 6.5 17 5 12.5 7.500S6 16 8.5 20.500s8.5 6 12.5 3.500c2.5-1.5 4-4 4-7h-8" fill="none" stroke="url(#mk)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'};
function stepName(s,q){const t=s.title||s.prompt||s.q||'';return t?String(t):s.t==='mission'?'Start':s.t==='question'?'Question':s.t==='cards'?'Flashcards':s.t==='recap'?'Recap':s.t==='warmup'?'Warm-up':s.t==='dump'?'Brain dump':s.t==='net'?'Fill the table':s.t==='solve'?'Your turn':'Step'}
function renderHud(){
  const q=V.v==='quest'&&QUESTS[V.q],n=q?q.steps.length:0;
  hud.className='hud'+(q?' inq':'');
  hud.innerHTML='<button class="ib brand" data-a="map" title="Map (H)" aria-label="Map">'+I_.mark+'</button><span class="where">'+esc(q?q.title:V.v==='map'?'':where)+'</span>'+
   (q?'<button class="line" data-a="steps" title="All steps of this quest" aria-label="Step '+(V.i+1)+' of '+n+'. Show all steps"><i style="--p:'+(V.i+1)/n+'"></i></button><button class="cnt" data-a="steps" tabindex="-1" aria-hidden="true"><b>'+(V.i+1)+'</b> / '+n+'</button>':'<span class="sp"></span>')+
   (timerRun?'<button class="ib tm" data-a="timer" title="Stop the focus timer">'+tFmt()+'</button>':'')+
   '<button class="ib" data-a="gloss" title="Glossary (G)" aria-label="Glossary">'+I_.book+'</button><button class="ib" data-a="menu" title="Menu" aria-label="Menu">'+I_.menu+'</button>';
  document.documentElement.style.setProperty('--hud',hud.offsetHeight+'px');
  const L=$(hud,'.line');
  if(L){const f=(V.i+1)/n,r=L.getBoundingClientRect();Rim.front=r.left+r.width*f;Ribbon.mode('line',L);Ribbon.fill(f>=1?1.02:f)}else{Rim.front=null;Ribbon.mode(V.v==='map'?'map':'off')}
  document.body.dataset.v=V.v;Rim.ask();
}
hud.addEventListener('click',e=>{const a=e.target.closest('[data-a]');if(!a)return;const k=a.dataset.a;
  if(k==='map')go({v:'map'});else if(k==='timer')tToggle();else if(k==='gloss')glToggle(true);else if(k==='menu')menu();else if(k==='steps')stepList()});
function stepList(){const q=QUESTS[V.q];const o=overlay('<h2>'+esc(q.title)+'</h2><ol class="slist">'+q.steps.map((s,i)=>'<li><button data-i="'+i+'"'+(i===V.i?' aria-current="step"':'')+'><span class="n">'+(i+1)+'</span><span>'+fmt(s.t==='question'?BANK[s.id].q:stepName(s,q))+'</span></button></li>').join('')+'</ol>');
  o.classList.add('steps');o.addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(b){o.remove();go({v:'quest',q:V.q,i:+b.dataset.i})}});const c=$(o,'[aria-current]');c&&c.scrollIntoView({block:'center'})}
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;toasts.appendChild(t);setTimeout(()=>t.remove(),2600)}
/* the day you last studied; nothing is counted or scored */
function touch(){S.last=today();save()}

/* ---------- overlay helpers ---------- */
function overlay(html,opts){
  const o=document.createElement('div');o.className='ov';o.innerHTML='<div class="box g rim" role="dialog" aria-modal="true"><button class="ib x" data-x aria-label="Close">'+I_.close+'</button>'+html+'</div>';document.body.appendChild(o);const was=document.activeElement;
  const rm=o.remove.bind(o);o.remove=()=>{rm();try{was&&was.focus({preventScroll:true})}catch(e){}};
  o.addEventListener('click',e=>{if(e.target===o||e.target.closest('[data-x]')){o.remove();opts&&opts.close&&opts.close()}});setTimeout(()=>{const x=$(o,'.x');if(o.isConnected&&!o.contains(document.activeElement))x.focus({preventScroll:true})},30);Rim.ask();
  return o;
}
const topOverlay=()=>[...document.querySelectorAll('.ov')].pop();

/* ---------- glossary ---------- */
function glToggle(on){
  const ex=document.querySelector('.ov.gl');if(ex){ex.remove();if(!on)return}
  if(!on)return;
  const o=overlay('<h2>Glossary</h2><input type="text" placeholder="Search a term or symbol" aria-label="Search" autocomplete="off"><div class="gl-list"></div>');
  o.classList.add('gl');const inp=$(o,'input'),list=$(o,'.gl-list');
  const G=D.glossary||[];
  const draw=()=>{const q=inp.value.trim().toLowerCase();const it=G.filter(g=>!q||(g.term+' '+g.meaning+' '+(g.where||'')).toLowerCase().includes(q));
    list.innerHTML=it.map(g=>'<div class="it"><div class="t">'+fmtF(g.term)+'</div><div>'+fmt(g.meaning)+(g.where?' <span class="mut">'+esc(g.where)+'</span>':'')+'</div></div>').join('')||'<p class="mut">'+(G.length?'No match. Try a shorter word.':'This course has no glossary yet.')+'</p>'};
  inp.oninput=draw;draw();inp.focus();
}

/* ---------- focus timer (Menu, or T) ---------- */
let tLeft=S.tmin*60,timerRun=null;
const tFmt=()=>pad(Math.floor(tLeft/60))+':'+pad(tLeft%60);
function tToggle(){
  if(timerRun){clearInterval(timerRun);timerRun=null}
  else timerRun=setInterval(()=>{tLeft--;if(tLeft<=0){clearInterval(timerRun);timerRun=null;tLeft=S.tmin*60;breakScreen()}const b=$(hud,'.tm');b&&timerRun?b.textContent=tFmt():renderHud()},1000);
  renderHud();
}
function breakScreen(){SND.lvl();overlay('<h2>Time for a break</h2><p>Stand up for a minute: walk, stretch, drink water. Then do one more block.</p><button class="btn" data-x>Back to work</button>')}

/* ---------- menu ---------- */
const onoff=(label,key)=>'<div class="row2"><span>'+label+'</span><button class="sw" role="switch" aria-checked="'+!!S[key]+'" aria-label="'+label+'" data-sw="'+key+'"><i></i></button></div>';
function menu(){
  const o=overlay('<h2>Menu</h2><div class="menu">'+
   onoff('Calm mode: no motion, no sound','calm')+onoff('Sounds','sfx')+onoff('Swipe sideways for next and back','swipe')+onoff('Unlock every quest','unlockAll')+
   '<div class="row2"><span>Focus timer</span><span class="row">'+[10,15,25].map(m=>'<button class="btn ghost sm2" data-m="t'+m+'">'+m+' min</button>').join('')+(timerRun?'<button class="btn ghost sm2" data-m="stop">Stop</button>':'')+'</span></div>'+
   '<div class="row2"><span>Progress, saved in this browser</span><span class="row"><button class="btn ghost sm2" data-m="exp">Export</button><button class="btn ghost sm2" data-m="imp">Import</button><button class="btn ghost sm2" data-m="reset">Reset</button></span></div>'+
   '<div class="row2"><span>How this works</span><button class="btn ghost sm2" data-m="about">Open</button></div></div>'+
   '<p class="mut sm">Keys: Space or right arrow is one step forward, left arrow is one step back, Page Up and Page Down change the page, A to D answers, H map, R review, G glossary, T timer.</p>');
  o.addEventListener('click',e=>{const b=e.target.closest('[data-m],[data-sw]');if(!b)return;const m=b.dataset.m,sw=b.dataset.sw;
    if(sw){S[sw]=!S[sw];save();b.setAttribute('aria-checked',S[sw]);document.body.classList.toggle('calm',S.calm);Ribbon.calm(S.calm);SND.ok();if(sw==='unlockAll'&&V.v==='map')render()}
    else if(/^t\d+$/.test(m)){S.tmin=+m.slice(1);tLeft=S.tmin*60;save();if(!timerRun)tToggle();else renderHud();o.remove()}
    else if(m==='stop'){tToggle();o.remove()}
    else if(m==='exp'){const blob=new Blob([JSON.stringify({key:KEY,state:S},null,1)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=SLUG+'-progress.json';a.click()}
    else if(m==='imp'){const f=document.createElement('input');f.type='file';f.accept='.json';f.onchange=()=>{const r=new FileReader();r.onload=()=>{try{const j=JSON.parse(r.result);Object.assign(S,j.state||j);save();location.reload()}catch(err){toast('That file is not a progress file')}};r.readAsText(f.files[0])};f.click()}
    else if(m==='about'){o.remove();about()}
    else if(m==='reset'){if(confirm('Delete all progress in this browser?')){try{localStorage.removeItem(KEY)}catch(err){}location.reload()}}
  });
}
function about(){
  overlay('<h2>How this works</h2><ul class="lines"><li><b>One idea per screen.</b> Press Space or Next for the next piece, Back to take one piece away again. Prev page and Next page jump between pages without replaying anything. Finished steps fold to one line; press a line to open it again.</li>'+
  '<li><b>Guess, see it move, work it out, then try one you have not seen.</b> Testing yourself is one of the best-supported ways to remember.</li>'+
  '<li><b>Wrong answers come back.</b> Missed questions go to a retry list. Flashcards return after 1, 2, 4, 7 and 14 days.</li>'+
  '<li><b>Progress is by skill.</b> A skill fills up when you get it right in different places.</li></ul>'+(D.about?'<p class="mut">'+fmt(D.about)+'</p>':''));
}

/* ---------- routing ---------- */
let V={v:'map'};
/* v.at = 'end': the page stands at its last step, nothing moves (v.back is set with it). 'start': step 1. Neither: resume where it was. The place in each quest is saved so the map can resume. */
function go(v){v.back=v.at==='end';if(v.v==='title')v={v:'map'};if(v.v==='quest'&&isLocked(v.q)){toast('Finish the quest before this one first, or unlock all quests in the menu.');v={v:'map'}}V=v;if(v.v==='quest'){S.seen=true;touch();if(!FORCE){S.pos[QUESTS[v.q].id]=v.i;S.lastq={q:v.q,i:v.i};save()}}render();window.scrollTo(0,0);try{history.replaceState(null,'','#'+(v.v==='quest'?'q'+(v.q+1)+'/'+(v.i+1):v.v))}catch(e){}}
/* where a quest would resume: saved step, or the start when it is finished or never begun */
function resumeAt(q){const i=S.pos[q.id]||0;return(i>0&&i<q.steps.length-1)?i:0}
const isStarted=q=>resumeAt(q)>0;
const qIdx=id=>QUESTS.findIndex(q=>q.id===id);
function questDone(q){return !!S.done[q.id]}
function qStats(q){const ids=q.quiz.map(x=>x.id);const tried=ids.filter(i=>S.ans[i]).length;const first=ids.filter(i=>S.ans[i]&&S.ans[i].first).length;return{tried,first,n:ids.length}}
const dueIds=()=>Object.keys(S.cards).filter(id=>CARDS[id]&&S.cards[id].due<=today());
const missIds=()=>Object.keys(S.ans).filter(id=>S.ans[id].last===false&&BANK[id]);
function render(){
  dropSim();navEl.innerHTML='';document.title=D.title;root.onclick=null;root.className='v-'+V.v;
  const fn={map:rMap,quest:rQuest,review:rReview,raid:rRaid,retry:rRetry}[V.v]||rMap;
  if(V.v!=='quest')where={map:'Map',review:'Review',raid:'Mixed test',retry:'Retry misses'}[V.v];
  renderHud();fn();Rim.ask();
}

/* ---------- map ---------- */
function solveLoc(id){const x=SOLVE[id];return x?{v:'quest',q:qIdx(x.quest),i:x.step}:{v:'map'}}
function rMap(){
  const m=missIds().length,due=dueIds().length,nq=QUESTS.find((q,i)=>isStarted(q)&&!questDone(q))||QUESTS.find(q=>!questDone(q));
  const sids=Object.keys(SOLVE),redo=sids.filter(id=>S.solves[id]&&S.solves[id].r==='no'),own=sids.filter(id=>S.solves[id]&&S.solves[id].r==='got').length;
  const rows=QUESTS.map((q,i)=>{const st=qStats(q),lock=isLocked(i),at=resumeAt(q),begun=isStarted(q)&&!questDone(q),n=q.steps.length,ss=sids.filter(id=>SOLVE[id].quest===q.id),got=ss.filter(id=>S.solves[id]&&S.solves[id].r!=='no').length;
    const p=questDone(q)?1:begun?at/(n-1):0,fact=[n+' screens',ss.length?'solved '+got+' of '+ss.length:'',st.n?'questions '+st.first+' of '+st.n:''].filter(Boolean).join(', ');
    return '<li class="qr'+(q===nq?' g rim now':'')+(lock?' locked':'')+'"><span class="num">'+(questDone(q)?I_.ok:lock?I_.lock:i+1)+'</span><div><h3>'+esc(q.title)+'</h3><p class="mut">'+fact+(q.source?' <span class="src">'+srcText(q.source)+'</span>':'')+'</p><span class="tube"><i style="--p:'+p.toFixed(3)+'"></i></span></div>'+
     '<span class="qb">'+(lock?'':(begun?'<button class="ib t" data-go="'+i+'" data-at="0">Restart</button>':'')+'<button class="btn ghost sm2" data-go="'+i+'" data-at="'+(begun?at:0)+'" aria-label="Open '+esc(q.title)+'">'+(begun?'Step '+(at+1):questDone(q)?'Again':'Open')+'</button>')+'</span></li>'}).join('');
  const tree=CONLIST.length?'<section class="skills"><h2>Progress by skill</h2><div class="tree">'+CONLIST.map(c=>{const mp=mastery(c.id);return '<span class="cn"><span class="tube"><i style="--p:'+mp/3+'"></i></span>'+esc(c.name)+'</span>'}).join('')+'</div></section>':'';
  const at=nq&&isStarted(nq)?resumeAt(nq):0;
  root.innerHTML='<div class="map"><header><h1>'+esc(D.title)+'</h1>'+(D.subtitle?'<p class="lead">'+fmt(D.subtitle)+'</p>':'')+
   '<div class="row">'+(nq?'<button class="btn big" data-a="nq">'+(at?'Continue at step '+(at+1):S.seen?'Next quest':'Start')+I_.next+'</button>':'<button class="btn big" data-a="raid">Mixed test'+I_.next+'</button>')+'</div>'+
   '<div class="row q2">'+(due?'<button class="btn ghost sm2" data-a="review">Review '+due+' card'+(due>1?'s':'')+'</button>':'')+(m?'<button class="btn ghost sm2" data-a="retry">Retry '+m+' miss'+(m>1?'es':'')+'</button>':'')+(redo.length?'<button class="btn ghost sm2" data-a="redo">Redo '+redo.length+' problem'+(redo.length>1?'s':'')+'</button>':'')+(nq&&Object.keys(BANK).length?'<button class="btn ghost sm2" data-a="raid">Mixed test</button>':'')+'</div>'+
   (sids.length&&own?'<p class="mut">'+own+' of '+sids.length+' problems solved on your own.</p>':'')+tree+'</header><ol class="ql'+(QUESTS.length>9?' two':'')+'">'+rows+'</ol></div>';
  root.onclick=e=>{const g=e.target.closest('[data-go]');if(g){SND.click();go({v:'quest',q:+g.dataset.go,i:+g.dataset.at});return}
    const a=e.target.closest('[data-a]');if(!a)return;SND.click();const k=a.dataset.a;
    if(k==='nq')go({v:'quest',q:qIdx(nq.id),i:at});else if(k==='redo')go(solveLoc(redo[0]));else go({v:k})};
}

/* ---------- quest runner ---------- */
let gated=false,reveals=[],shown=0,CTL=null,SIM=null;
function dropSim(){if(SIM){try{SIM.dispose()}catch(e){}SIM=null}}
/* one simulation at a time. It draws its own controls and caption; the deck only tells it which step to show (`at`) */
function mountSim(b,s){const el=$(b,'.simbox');if(!el)return;
  if(!window.Sim){el.innerHTML='<p class="mut">The moving picture for this step is not in this file.</p>';return}
  try{SIM=window.Sim.mount(el,s.sim,{onCaption:()=>{},onStep:()=>{},calm:!!S.calm||document.body.classList.contains('static')})}catch(e){el.innerHTML='<p class="mut">This picture needs WebGL. The text holds every number.</p>'}}
const simGo=el=>{if(!SIM||!el||el.dataset.at==null)return;const n=+el.dataset.at,r=document.querySelector('.sim');if(r)r.classList.toggle('past',n<0);if(n>=0&&SIM.i!==n)try{SIM.go(n)}catch(e){}};
/* the picture stands at the end of its step, without playing */
const simEnd=L=>{const el=[...L].reverse().find(x=>x.dataset.at!=null);if(!SIM||!el)return;const n=+el.dataset.at,m=Math.max(0,...L.map(x=>+x.dataset.at||0)),r=document.querySelector('.sim');if(r)r.classList.toggle('past',n<0);try{SIM.end?SIM.end(n<0?m:n):SIM.go(n<0?m:n)}catch(e){}};
const REN={mission:sMission,predict:sPredict,idea:sIdea,decode:sDecode,worked:sWorked,lab:sLab,figure:sIdea,dump:sDump,question:sQuestion,cards:sCards,recap:sRecap,html:sHtml,warmup:sWarmup,flow:sFlow,compare:sCompare,solve:sSolve,code:sIdea,proof:sProof,graph:sGraph,spot:sSpot,net:sNet,unseen:sUnseen};
function rQuest(){
  const q=QUESTS[V.q],s=q.steps[V.i],R=REN[s.t];gated=false;CTL=null;reveals=[];shown=0;
  if(!R){root.innerHTML='<p>Unknown step type: '+esc(s.t)+'</p>';return}
  root.className='v-quest t-'+s.t+(s.sim?' has-sim':'');root.innerHTML='<div id="body"></div>';
  const body=$(root,'#body'),key=q.id+':'+V.i;R(body,q,s);dress(body);mountSim(body,s);
  if(!FORCE){(S.vis=S.vis||{})[key]=1;save()}
  if(CTL){const id=q.id+'-s'+V.i,done=!SOLVE[id]||S.solves[id],at=V.at==='start'?0:V.back?(done?CTL.n-1:0):Math.min(CTL.n-1,(S.rv[key]||1)-1);CTL.go(at,true)}
  else{reveals=collect(body);
    const seen=Math.min(reveals.length,V.back?reveals.length:V.at==='start'?0:(S.rv[key]||0));
    for(let k=0;k<seen;k++)turnOn(reveals[k],true);shown=seen;if(seen)simEnd(reveals.slice(0,seen));else if(V.back&&SIM&&SIM.end)SIM.end(SIM.n-1);if(V.back)S.rv[key]=reveals.length;
    /* the first step of a worked solution is part of the question: show it at once */
    if(!shown&&reveals.length&&reveals[0].matches('.steps>li')){simGo(reveals[0]);turnOn(reveals[shown++],true)}spot(!V.back&&seen?reveals[seen-1].dataset.f:'')}
  fit();navDraw();if(V.back&&reveals.length){const r=reveals[reveals.length-1];requestAnimationFrame(()=>see(r,true))}
  if(/[?&]reveal/.test(location.search)){revealAll();navDraw();if(s.t==='question'&&body._pick)body._pick(body._correct)}  /* ?reveal: show everything (screenshots, printing) */
}
function navDraw(){
  const q=QUESTS[V.q],s=q.steps[V.i],last=V.i===q.steps.length-1,rem=CTL?CTL.n-1-CTL.i:reveals.length-shown,src=s.t==='question'?qSrc(BANK[s.id]):s.source||(['mission','recap','warmup','cards','net','unseen'].includes(s.t)?null:q.source);
  const label=gated?'Answer first':rem>0?(CTL?CTL.label||'Next cell':'Next step'):last?'Map':'Next';
  const first=V.i===0,start=first&&!canUndo();
  navEl.innerHTML='<span class="src">'+(src?srcText(src):'')+'</span><button class="btn ghost pg" data-n="pp"'+(first?' disabled':'')+' aria-label="Previous page, at its last step" title="Previous page (Page Up)">'+I_.back2+'<span>Prev page</span></button><button class="btn ghost" data-n="back"'+(start?' disabled':'')+' title="One step back (left arrow)">'+I_.back+'Back</button><button class="btn" data-n="next"'+(gated?' disabled':'')+' title="One step forward (Space or right arrow)">'+label+I_.next+'</button><button class="btn ghost pg" data-n="np" aria-label="'+(last?'Map':'Next page')+'" title="'+(last?'Map':'Next page')+' (Page Down)"><span>'+(last?'Map':'Next page')+'</span>'+I_.next2+'</button><span class="hint">'+(gated?'':'or press Space')+'</span>';Rim.ask();
}
navEl.addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b)return;({next,back:prev,pp:pagePrev,np:pageNext})[b.dataset.n]();if(e.detail>0&&document.activeElement===b)b.blur()});
function next(){
  if(V.v!=='quest'||gated)return;const key=QUESTS[V.q].id+':'+V.i;
  if(CTL&&CTL.i<CTL.n-1){CTL.go(CTL.i+1);S.rv[key]=Math.max(CTL.i+1,S.rv[key]||0);save();navDraw();SND.click();return}
  if(!CTL&&shown<reveals.length){const r=reveals[shown++];turnOn(r);S.rv[key]=Math.max(shown,S.rv[key]||0);save();if(r.dataset.gate&&!S.solves[r.dataset.gate])gated=true;navDraw();SND.click();Ribbon.wake();see(r);return}
  const q=QUESTS[V.q];Ribbon.pulse(1);if(V.i<q.steps.length-1)go({v:'quest',q:V.q,i:V.i+1,at:'start'});else{endQuest(q);go({v:'map'})}
}
/* pages: straight to the last step of the page before, straight to the next page (its start when it is new, its last step when it was seen) */
function pagePrev(){if(V.v==='quest'&&V.i>0){SND.click();go({v:'quest',q:V.q,i:V.i-1,at:'end'})}}
function pageNext(){if(V.v!=='quest')return;const q=QUESTS[V.q],i=V.i+1,k=q.id+':'+i;SND.click();if(i>=q.steps.length){endQuest(q);go({v:'map'});return}go({v:'quest',q:V.q,i,at:(S.vis||{})[k]||S.rv[k]?'end':'start'})}
/* steps: how many pieces are on the page from the start, and is there a step to take back? */
const base=()=>reveals.length&&reveals[0].matches('.steps>li')?1:0,solved=()=>V.v==='quest'&&QUESTS[V.q].steps[V.i].t==='solve'&&!!$(root,'.steps');
const canUndo=()=>CTL?!CTL.free&&(CTL.canBack?CTL.canBack():CTL.i>0):shown>base()||solved();
function undo(){
  if(CTL){CTL.back?CTL.back():CTL.go(CTL.i-1);return}
  if(shown<=base()){go({v:'quest',q:V.q,i:V.i,at:'start'});return}   /* from the first line of a solution back to its question */
  const r=reveals[--shown];if(r.dataset.gate)gated=false;[r,...(r._with||[])].forEach(x=>x.classList.remove('on','nr','cur','fold','open'));
  $$(root,'.steps>li,.lines>li').forEach(x=>x.classList.remove('cur','fold','open'));for(let k=0;k<shown;k++)turnOn(reveals[k],true);
  const l=reveals[shown-1];spot(l?l.dataset.f:'');for(let k=shown-1;k>=0;k--)if(reveals[k].dataset.at!=null){if(+reveals[k].dataset.at<0)simEnd(reveals.slice(0,shown));else simGo(reveals[k]);break}
  if(!reveals.slice(0,shown).some(x=>x.dataset.at!=null)&&SIM&&SIM.i)SIM.go(0);fitMath();Ribbon.wake();if(l)see(l)}
function endQuest(q){if(!S.done[q.id]){S.done[q.id]=true;save();SND.lvl()}}
/* bring a new piece into view, but never move the page when it is already visible */
function see(r,still){const tg=r.ownerSVGElement||r;requestAnimationFrame(()=>{const a=tg.getBoundingClientRect(),top=pinH()+8,bot=innerHeight-navEl.offsetHeight-8;if(a.top>=top&&a.bottom<=bot)return;const by=a.height>bot-top||a.top<top?a.top-top:a.bottom-bot;window.scrollBy({top:by,behavior:S.calm||still?'auto':'smooth'})})}
const pinH=()=>{const p=$(root,'.strip.pin'),h=hud.offsetHeight;return p?h+p.offsetHeight+8:h};
function prev(){if(V.v!=='quest')return;if(canUndo()){SND.click();undo();navDraw();return}pagePrev()}
/* gate(on): hold Next until the step is done, but only the first time; a step already completed never blocks again */
function gate(on){gated=on;if(V.v==='quest'&&navEl.innerHTML)navDraw()}
/* figures (visual-learn/scripts/figure.py): light up the parts the newest line names, keep the rest visible but quiet */
function spot(ids){$$(root,'.vf').forEach(v=>{v.classList.toggle('sp',!!ids);
  $$(v,'[data-p],[data-l]').forEach(e=>{const on=(ids||'').split(' ').includes(e.dataset.p||e.dataset.l);e.classList.toggle('on',on);if(on)e.classList.add('ok')})})}
document.addEventListener('click',e=>{const l=e.target.closest('.vf.rc [data-l]');if(l)$$(l.closest('.vf'),'[data-l="'+l.dataset.l+'"]').forEach(x=>x.classList.add('ok'))});
/* a new line of working folds the ones before it to one line each; the answer folds them all */
function turnOn(el,quiet){if(!quiet){spot(el.dataset.f);simGo(el)}el.classList.add('on');if(quiet)el.classList.add('nr');(el._with||[]).forEach(x=>{x.classList.add('on');if(quiet)x.classList.add('nr')});
  if(el.matches('.steps>li')){$$(el.parentElement,':scope>li').forEach(x=>{if(x!==el){x.classList.remove('cur','open');x.classList.add('fold')}});el.classList.remove('fold');el.classList.add('cur')}
  else if(el.matches('.lines>li'))$$(el.parentElement,':scope>li').forEach(x=>x.classList.toggle('cur',x===el));
  else if(el.matches('.final')){const b=el.closest('#body'),li=b&&$$(b,'.steps>li');if(li&&li.length>1)li.forEach(x=>{x.classList.remove('cur','open');x.classList.add('fold')})}
  if(!quiet){fitMath(el);if(innerWidth>=1000&&el.matches('.steps>li')){const z=el.closest('.split');if(z&&+z.style.zoom>1&&z.getBoundingClientRect().bottom>innerHeight-(navEl.offsetHeight||60))fit()}Rim.ask()}}
function revealAll(){reveals.forEach(x=>turnOn(x,true));shown=reveals.length;$$(root,'.steps>li').forEach(x=>x.classList.remove('fold'));fitMath()}
root.addEventListener('click',e=>{const f=e.target.closest('.fl');if(f){const l=f.parentElement;if(l.classList.contains('fold')){const o=l.classList.toggle('open');f.setAttribute('aria-expanded',o);if(o){fitMath(l);simGo(l)}}}
  const c=e.target.closest('[data-whole]');if(c){const p=c.closest('.strip');p.classList.toggle('whole');c.textContent=p.classList.contains('whole')?'Less':'Whole question'}});
/* every .rv block is one reveal; inside an illustration, elements marked data-s="1","2",... build up one stage per press. A plain figure (.fx) is there from the start */
function collect(root){const out=[];$$(root,'.rv,.fx').forEach(r=>{if(r.classList.contains('rv'))out.push(r);const L=$$(r,'svg [data-s],.gcap[data-s]').filter(x=>x.parentElement.closest('.rv,.fx')===r);if(!L.length)return;const by={};L.forEach(l=>{(by[l.getAttribute('data-s')]=by[l.getAttribute('data-s')]||[]).push(l)});Object.keys(by).map(Number).sort((a,b)=>a-b).forEach(k=>{const g=by[k];g[0]._with=g.slice(1);out.push(g[0])})});return out}

/* ---------- layout: the content decides. Tables and formulas get their natural width, a figure is never larger than useful, prose stays 55 to 75 characters ---------- */
/* a: text or working, f: figure, n: callouts. Without a figure the callouts stand beside the text */
const split=(a,f,n)=>'<div class="split"><div class="sa">'+a+'</div><div class="sb">'+(f||'')+'</div><div class="sn">'+(n||'')+'</div></div>';
const NUM=/^[\s\d.,×x+\-−–%()/=~≈$MKBGmilon?]*$/;
function dress(b){
  $$(b,'table').forEach(t=>{if(t.closest('.net'))return;let w=t.parentElement;if(!w.classList.contains('tw')){if(w.children.length===1&&w.tagName==='DIV'&&/overflow/.test(w.getAttribute('style')||'')){w.removeAttribute('style');w.className='tw'}else{const d=document.createElement('div');d.className='tw';t.replaceWith(d);d.append(t);w=d}}
    const rows=[...t.rows],nc=Math.max(...rows.map(r=>r.cells.length)),plain=rows.every(r=>[...r.cells].every(c=>c.colSpan===1));
    for(let c=0;c<nc&&plain;c++){const cs=rows.filter(r=>r.cells[c]&&r.cells[c].tagName==='TD').map(r=>r.cells[c]),val=cs.map(x=>x.textContent.trim()).filter(Boolean);if(val.length&&val.filter(v=>/\d|^[?−-]$/.test(v)&&NUM.test(v.replace(/[a-z]{1,3}\b/gi,''))).length>=val.length*.6&&c>0)rows.forEach(r=>r.cells[c]&&r.cells[c].classList.add('n'))}
    rows.forEach(r=>[...r.cells].forEach(c=>{if(c.textContent.length>30&&!c.classList.contains('n')&&!c.querySelector('.katex')){const d=document.createElement('div');d.className='tx';d.append(...c.childNodes);c.append(d)}}))});
  $$(b,'.vizbox>svg').forEach(s=>{const v=s.viewBox&&s.viewBox.baseVal;if(v&&v.width&&!s.matches('.plot')){s.style.maxWidth='';s.style.width='100%';s.style.height='auto'}});
}
const mathW=k=>{const b=$$(k,'.base');if(!b.length)return 0;const r=b.map(x=>x.getBoundingClientRect());return Math.max(...r.map(x=>x.right))-Math.min(...r.map(x=>x.left))};
function fit(){
  if(V.v!=='quest')return;const wide=innerWidth>=1000,navH=navEl.offsetHeight||60,st=$(root,'.strip.pin');
  document.documentElement.style.setProperty('--nav',navH+'px');
  if(st&&!st.classList.contains('whole')){st.classList.remove('clamp');const p=$(st,'.prob'),max=wide?Math.max(104,innerHeight*.17):innerHeight*.13;if(p&&p.offsetHeight>max+24){st.classList.add('clamp');p.style.setProperty('--mh',Math.round(max)+'px')}}
  document.documentElement.style.setProperty('--pin',(st?st.offsetHeight+10:0)+'px');
  const H=innerHeight-hud.offsetHeight-navH-(st?st.offsetHeight+22:0)-($(root,'#body>.ttl')?$(root,'#body>.ttl').offsetHeight+14:0)-30;
  document.documentElement.style.setProperty('--free',Math.max(260,Math.round(H))+'px');
  document.body.classList.add('ms');
  $$(root,'.split,.dec').forEach(sp=>{sp.style.zoom='';sp.style.marginTop='';sp.style.maxWidth=''});
  const lay=tight=>$$(root,'.split').forEach(sp=>{const [a,b,n]=sp.children;sp.className='split';sp.style.gridTemplateColumns='';const sim=$(b,'.simbox'),hasN=!!n.textContent.trim(),hasB=!!b.childElementCount,hasA=!!a.textContent.trim();
    if(sim)sp.classList.add('simmy');if(!wide)return;const W=sp.clientWidth,gap=44;
    /* what the text side needs */
    let need=0;$$(a,'.tw').forEach(t=>{const x=$(t,'table');const w=x.style.width;x.style.width='max-content';need=Math.max(need,x.offsetWidth+(t.closest('.steps')?64:2));x.style.width=w});$$(a,'.katex-display').forEach(k=>{const z=k.querySelector('.katex');need=Math.max(need,mathW(k)/(+z.style.zoom||1)+(k.closest('.steps')?72:k.closest('.fbox')?60:8))});
    /* next to an animation the text gets a third, more when a table or a formula needs it, never over half */
    if(sim){sp.style.setProperty('grid-template-columns',Math.round(Math.min(W*.52,Math.max(340,W*.33,need+8)))+'px minmax(0,1fr)','important');return}
    const why=!!$(a,'.steps .wy'),prose=why&&!hasB?1060:[660,560,480][tight];
    /* a table on the picture side keeps its natural width too */
    let bt=0;if(hasB)$$(b,'.tw>table').forEach(x=>{const w=x.style.width;x.style.width='max-content';bt=Math.max(bt,x.offsetWidth+4);x.style.width=w});
    /* what the figure can use: at least legible, at most 1.62 px per drawing unit, never taller than the free height */
    let fw=0;if(hasB){$$(b,'.vizbox>svg,.vf svg,img').forEach(s=>{const v=s.viewBox&&s.viewBox.baseVal,w0=v&&v.width||s.naturalWidth||600,h0=v&&v.height||s.naturalHeight||400,plot=s.matches('.plot'),k=s.tagName==='IMG'?1:w0>560?1.05:1.62;fw=Math.max(fw,Math.min(w0*k,plot?760:Math.max(w0*1.02,(H-24)*w0/h0),W*.6))});if(!fw)fw=Math.min(560,W*.45);if(tight&&(hasA||hasN))fw=Math.min(fw,W*(tight>1?.34:.4));if(bt)fw=Math.min(W,Math.max(bt,$(b,'svg')?fw:0))}
    if(!hasA&&hasB){sp.classList.add(hasN?'fn':'solo');sp.style.gridTemplateColumns=hasN?Math.round(fw)+'px minmax(0,520px)':'minmax(0,'+Math.round(fw)+'px)';return}
    const aw=Math.min(W,Math.max(prose,need));
    if(hasB){const room=W-aw-gap;
      if(bt?room>=bt&&$(a,'.steps'):room>=Math.min(fw,300)&&room>=280){fw=Math.min(fw,room);sp.style.gridTemplateColumns='minmax(0,'+Math.round(Math.min(aw,W-fw-gap))+'px) '+Math.round(fw)+'px';sp.classList.add('ab');const fh=b.offsetHeight*(fw/Math.max(1,b.offsetWidth));if(hasN&&fh<H*.55&&!$(a,'.steps'))sp.classList.add('nb')}
      else{sp.classList.add('stack');const bw=Math.round(Math.min(W,Math.max(bt,aw))),br=hasN&&W-bt-gap>=300;if(bt&&hasN&&!br)sp.classList.add('low');sp.style.gridTemplateColumns=bt?(br?Math.round(bt)+'px minmax(0,1fr)':'minmax(0,'+bw+'px)'):hasN?'minmax(0,'+Math.round(fw)+'px) minmax(0,1fr)':'minmax(0,1fr)'}}
    else if(hasN&&W-aw-gap>=340&&!why){sp.classList.add('an');sp.style.gridTemplateColumns='minmax(0,'+Math.round(aw)+'px) minmax(0,'+Math.min(560,Math.round(W-aw-gap))+'px)'}
    else{sp.classList.add('one');sp.style.gridTemplateColumns='minmax(0,'+Math.round(aw)+'px)'}});
  lay(0);
  /* spare room goes to size first (up to CAP), then a little to the space above. Short text in a wide window gets narrower columns, so it can grow. */
  if(wide){const CAP=1.5,all=$$(root,'.split:not(.simmy),.dec');if(all.length===1&&!$(root,'.lab')){const sp=all[0];
    const size=()=>{const kids=[...sp.children].filter(x=>x.offsetWidth),all=$$(sp,'.steps:not(.spots) .wd'),wds=all.map(x=>x.offsetHeight),mid=[...wds].sort((x,y)=>x-y)[wds.length>>1]||0,now=all.findIndex(x=>x.closest('li.cur')),big=wds.filter((v,i)=>i===now||v<=mid*1.7+20),lis=all.map(x=>x.closest('li')),
      /* working is sized for the current step and the four lines before it; older lines scroll away under the question */
      old=lis.slice(0,Math.max(0,lis.length-5)).reduce((x,l,i)=>x+l.offsetHeight-wds[i],0),sn=lis.length?$(sp,'.sn').offsetHeight:0,sb=$(sp,'.sb'),h=Math.max(1,sb?sb.offsetHeight:0,sp.offsetHeight-(wds.length?wds.reduce((x,y)=>x+y,0)-Math.max(...big)+old+(sp.matches('.nb')?0:sn):0));
      const L=Math.min(...kids.map(x=>x.offsetLeft)),R=Math.max(...kids.map(x=>x.offsetLeft+x.offsetWidth)),w=sp.matches('.dec')?sp.clientWidth*.7:Math.max(1,R-L);return{h,z:Math.max(1,Math.min(CAP,H/h,sp.clientWidth/w))}};
    let m=size();if(sp.matches('.split'))for(let t=1,best=0;t<3;t++){if(m.z>=CAP-.04||H/m.h<m.z*1.12)break;lay(t);const q=size();if(q.z>m.z+.03){m=q;best=t}else{lay(best);break}}
    const {h,z}=m;if(sp.matches('.dec'))sp.style.maxWidth=Math.round(sp.clientWidth/z)+'px';sp.style.zoom=z.toFixed(3);sp.style.setProperty('--z',z.toFixed(3));
    const spare=H-h*z;if(spare>60)sp.style.marginTop=Math.round(Math.min(190,spare*.4)/z)+'px'}}
  /* single-column screens: size and place are set once, with room kept for the answer, so an answer never moves the question */
  if(wide)$$(root,'.mid,.ask,.lab').forEach(m=>{if(m.dataset.top)return;m.style.paddingTop='0px';m.dataset.top=1;if(m.matches('.lab')&&$(m,'svg,canvas'))return void(m.style.paddingTop='');
    const h=m.offsetHeight,z=Math.max(1,Math.min(m.matches('.lab')?1.3:1.35,(H-40)/(h+(m.matches('.quiz')?150:0)),root.clientWidth*.94/m.offsetWidth));m.style.zoom=z.toFixed(3);m.style.setProperty('--z',z.toFixed(3));m.style.paddingTop=Math.round(Math.max(20,Math.min(190,(H-h*z)*.36))/z)+'px'});
  /* the exam table takes the spare height as taller rows */
  if(wide)$$(root,'.netbox').forEach(m=>{if(m.dataset.top)return;m.dataset.top=1;const n=$$(m,'tr').length,t=$(m,'.netw'),use=t.offsetHeight+14+(m.matches('.whole')?150:286);m.style.setProperty('--rp',Math.max(0,Math.min(7,(H-use)/n/2)).toFixed(1)+'px')});
  document.body.classList.remove('ms');fitMath();Rim.ask();
}
/* the first page can be measured before the fonts are in: measure again */
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',()=>{if(V.v==='quest')dispatchEvent(new Event('resize'))});
let fitT=0;addEventListener('resize',()=>{cancelAnimationFrame(fitT);fitT=requestAnimationFrame(()=>{if(V.v==='quest'){$$(root,'[data-top]').forEach(m=>{delete m.dataset.top;m.style.zoom='';m.style.setProperty('--rp','0px')});fit();if(SIM&&SIM.resize)SIM.resize()}})});

/* ---------- pieces ---------- */
/* focus: one part id (or several, space separated) per line; the figure spotlights it while that line is the newest. at: the simulation step for each line */
const li=(arr,focus,at)=>(arr||[]).length?'<ul class="lines">'+arr.map((l,i)=>'<li class="rv"'+(focus&&focus[i]?' data-f="'+esc(focus[i])+'"':'')+(at&&at[i]!=null?' data-at="'+at[i]+'"':'')+'>'+fmt(l)+'</li>').join('')+'</ul>':'';
const co=(cls,label,txt)=>txt?'<div class="co '+cls+' rv"><b>'+label+'</b> '+fmt(txt)+'</div>':'';
const note=(cls,label,html)=>html?'<div class="co '+cls+'"><b>'+label+'</b> '+html+'</div>':'';
const tail=s=>co('struct','In any story',s.structure)+co('ana','Think of it as',s.analogy)+co('eg','Example',s.example)+co('ana','Intuition',s.intuition)+co('sc','Shortcut',s.shortcut)+co('eg','Check',s.check)+co('keep','Keep this',s.note||s.keep)+co('trap','Trap',s.trap);
const head=s=>(s.title?'<h2 class="ttl">'+fmt(s.title)+'</h2>':'')+(s.intro?'<p class="intro">'+fmt(s.intro)+'</p>':'');
/* the question in a slim strip that stays under the header; a leading "Formulas used" step becomes a closed drawer on it */
const strip=(title,prob,extra)=>'<div class="strip pin g rim">'+(title?'<h2>'+fmt(title)+'</h2>':'')+(prob?'<div class="prob'+(String(prob).replace(/<[^>]+>/g,'').length>330?' long':'')+'">'+fmt(prob)+'</div>':'')+'<div class="sx"><button class="tlink" data-whole>Whole question</button>'+(extra||'')+'</div></div>';
const isF=x=>x&&/^\s*(the )?formulas?( used)?\s*:?\s*$/i.test(x.label||'');
const drawer=s=>{const x=(s.steps||[])[0];return isF(x)?'<details class="dr"><summary>Formulas'+I_.more+'</summary><div class="drb">'+wlines(x.work)+(x.why?'<p class="mut">'+fmt(x.why)+'</p>':'')+'</div></details>':''};
const lineSteps=s=>isF((s.steps||[])[0])?s.steps.slice(1):s.steps||[];
document.addEventListener('toggle',e=>{if(e.target.matches&&e.target.matches('.dr'))fit()},true);
const figs=s=>(s.sim?'<div class="simbox rim" data-noswipe></div>':'')+(s.fig?'<div class="vizbox fx">'+s.fig+'</div>':'')+[s.viz,s.svg].filter(v=>typeof v==='string').map(v=>'<div class="vizbox fx">'+v+'</div>').join('')+figHtml(s);
/* one picture (src + caption + credit) or several (images:[{src,caption,credit}]); tap a picture to enlarge it */
function figHtml(s){
  const list=(s.images&&s.images.length)?s.images:(s.src?[s]:[]);
  return list.map((f,i)=>'<figure'+(i?' class="rv"':'')+'><img src="'+f.src+'" alt="'+esc(f.alt||f.caption||s.title||'figure')+'" data-zoom>'+((f.caption||f.credit)?'<figcaption>'+fmt(f.caption||'')+(f.credit?' <span class="mut">('+esc(f.credit)+')</span>':'')+'</figcaption>':'')+'</figure>').join('');
}
const codeHtml=s=>s.code?'<pre class="codeblock rv" tabindex="0" data-noswipe><code>'+esc(s.code)+'</code></pre>':'';
document.addEventListener('click',e=>{
  if(V.v!=='quest'||topOverlay())return;
  const im=e.target.closest('img[data-zoom]'),sv=!im&&e.target.closest('.vizbox svg:not(.plot,.vf svg)');
  if(im||sv&&!sv.closest('.lab')){const o=overlay('<div class="zoombox" data-x>'+(im?'<img src="'+im.currentSrc+'" alt="">':sv.outerHTML)+'</div>');o.classList.add('zoomov')}
});
function sMission(b,q){
  const prev=QUESTS[q.n-2],taught=q.steps.flatMap(st=>st.teaches||[]),needed=conceptNeeds(q),nSolve=q.steps.filter(x=>['solve','net','unseen'].includes(x.t)).length;
  b.innerHTML='<div class="mis"><h1>'+esc(q.title)+'</h1>'+(q.question?'<p class="lead">'+fmt(q.question)+'</p>':'')+'<ul class="lines">'+(q.outcomes||[]).map(o=>'<li>'+fmt(o)+'</li>').join('')+'</ul>'+
   note('say','Before this',prev&&q.previously&&fmt(q.previously))+note('eg','You will reuse',needed.length&&chips(needed))+note('keep','New here',taught.length&&chips(taught))+
   '<p class="mut">'+[q.steps.length+' screens',nSolve?nSolve+' to solve yourself':'',q.quiz.length?q.quiz.length+' questions':'','about '+q.minutes+' minutes'].filter(Boolean).join(', ')+'.</p></div>';
}
function sWarmup(b,q){
  const qi=q.n-1,need=new Set(conceptNeeds(q)),pool=[];
  QUESTS.slice(0,qi).forEach(p=>p.quiz.forEach(x=>pool.push(x)));
  const wp=[];pool.forEach(x=>{const a=S.ans[x.id];let k=a?(a.last===false?4:1):2;if((x.concepts||[]).some(c=>need.has(c)))k+=3;for(let j=0;j<k;j++)wp.push(x.id)});
  const pick=[];shuffle(wp).forEach(id=>{if(pick.length<3&&!pick.includes(id))pick.push(id)});
  if(V.back&&S.wu[q.id]){b.innerHTML='<div class="mid"><h2>Warm-up</h2><p>You already did this one.</p></div>';gate(false);return}
  gate(!S.wu[q.id]);
  b.innerHTML='<div class="mid"><h2 class="ttl">Warm-up</h2><p class="mut">Three questions from earlier quests that this one builds on.</p><div id="wu"></div></div>';
  let i=0,ok=0;
  (function draw(){
    const box=$(b,'#wu');
    if(i>=pick.length){box.innerHTML='<p>'+ok+' of '+pick.length+' right. The next idea builds on exactly these.</p>';S.wu[q.id]=1;save();gate(false);return}
    box.innerHTML='<p class="mut sm">'+(i+1)+' of '+pick.length+'</p><div id="wq"></div>';
    bindQuiz($(box,'#wq'),BANK[pick[i]],good=>{if(good)ok++;i++;draw()});
  })();
}
function sFlow(b,q,s){
  b.innerHTML=head(s)+'<div class="flow">'+(s.nodes||[]).map((n,i)=>'<div class="fstep rv">'+(i?'<span class="arr">'+I_.next+'</span>':'')+'<div class="node"><b>'+fmt(n.label)+'</b>'+(n.sub?'<div>'+fmt(n.sub)+'</div>':'')+'</div></div>').join('')+'</div>'+split(li(s.lines,s.focus,s.at),figs(s),tail(s));
}
function sCompare(b,q,s){
  b.innerHTML=head(s)+split('<div class="tw"><table class="cmp"><thead><tr>'+[''].concat(s.headers||['A','B']).map(h=>'<th>'+fmt(h)+'</th>').join('')+'</tr></thead><tbody>'+(s.rows||[]).map(r=>'<tr class="rv">'+r.map((c,i)=>i?'<td>'+fmt(c)+'</td>':'<th scope="row">'+fmt(c)+'</th>').join('')+'</tr>').join('')+'</tbody></table></div>','',tail(s));
}
/* self-rating after a solution is shown; course.solve_rating:"guide" asks "on my own, or with the answer guide?" */
function rateHtml(id){
  const g=D.solve_rating==='guide',r=S.solves[id];
  return '<div class="rate" role="group" aria-label="How did it go?"><span>How did it go?</span>'+[['got',g?'On my own':'I got it'],['hint',g?'With the answer guide':'With hints'],['no','Not yet']].map(x=>'<button class="btn ghost sm2'+(r&&r.r===x[0]?' sel':'')+'" data-r="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>';
}
function sSolve(b,q,s){
  const id=q.id+'-s'+V.i,Hs=s.hints||[];let used=0;const seen=!!S.solves[id]&&V.back;gate(!S.solves[id]);
  b.innerHTML='<div class="ask"><h2 class="ttl">'+fmt(s.title||'Your turn')+'</h2><div class="prob big">'+fmt(s.problem)+'</div>'+(s.sim||s.viz||s.svg||s.fig?figs(s):'')+'<div id="hs"></div><div class="row">'+(Hs.length?'<button class="btn ghost" data-k="hint">Hint, '+Hs.length+' left</button>':'')+'<button class="btn" data-k="show">Show the solution</button></div></div>';
  const hb=$(b,'[data-k=hint]');
  if(hb)hb.onclick=()=>{if(used<Hs.length){$(b,'#hs').insertAdjacentHTML('beforeend','<div class="co say"><b>Hint '+(used+1)+'</b> '+fmt(Hs[used])+'</div>');used++;hb.textContent='Hint, '+(Hs.length-used)+' left';if(used>=Hs.length)hb.disabled=true}};
  const open=()=>{
    b.innerHTML=strip(s.title||'Your turn',s.problem,drawer(s))+split('<ol class="steps">'+lineSteps(s).map((x,i)=>wstep(x,i,true)).join('')+'</ol><div class="final rv" data-gate="'+id+'"><div class="fa"><b>Answer</b> '+fmt(s.answer)+'</div>'+rateHtml(id)+'</div>',figs(Object.assign({},s,{sim:null})),tail(s));
    $$(b,'[data-r]').forEach(bt=>bt.onclick=()=>{const r=bt.dataset.r;S.solves[id]={r,h:used};save();if(r==='no')toast('Saved. The map offers it again.');else Ribbon.pulse(1);$$(b,'[data-r]').forEach(x=>x.classList.toggle('sel',x===bt));gate(false)});
  };
  if(seen||FORCE){open();return}
  $(b,'[data-k=show]').onclick=()=>{dropSim();open();dress(b);reveals=collect(b);shown=0;if(reveals.length)turnOn(reveals[shown++],true);gated=false;fit();navDraw();window.scrollTo(0,0)};
}
function sPredict(b,q,s){
  const id=q.id+'-p'+V.i,sim=!!s.sim;
  const t='<h2 class="ttl">'+(s.title?fmt(s.title):'Guess first')+'</h2><p class="lead">'+fmt(s.prompt)+'</p><div class="row"><button class="btn'+(sim?' ghost':'')+'" data-k="lock">I have a guess, show the answer</button></div><div class="slot" aria-live="polite"></div>';
  b.innerHTML=sim||s.viz||s.svg||s.fig?split(t,figs(s),''):'<div class="mid">'+t+'</div>';
  const show=()=>{const x=$(b,'[data-k=lock]').parentElement;x.style.display='none';$(b,'.slot').innerHTML='<div class="final on"><div class="fa">'+fmt(s.answer)+'</div></div>'};
  if(V.back&&S.hooks[id]||FORCE)show();else $(b,'[data-k=lock]').onclick=()=>{show();S.hooks[id]=1;save();Ribbon.pulse(1);fit()};
}
/* idea, figure and code: lines, pictures, code, callouts */
function sIdea(b,q,s){const w=figs(s);b.innerHTML=head(s)+split(li(s.lines,s.focus,s.at)+(w?codeHtml(s):''),w||codeHtml(s),tail(s))}
function mathHtml(h){return String(h).indexOf('$')<0?h:String(h).replace(/\\\$/g,'\u0003').replace(/\$\$([\s\S]+?)\$\$|\$(?!\s)([^$<]*?[^\s$<])\$(?!\d)/g,(m,d,i)=>d!=null?mathR(d,true):mathR(i,false)).replace(/\u0003/g,'$')}
/* shrink a formula that is wider than its box (phones); never below 60%, then a display formula scrolls */
/* runs again when a step opens, because a closed step has no width to measure. Tables shrink to 72% at most, then they scroll */
function fitMath(r=root){$$(r,'.tw').forEach(w=>{const t=$(w,'table');if(!t||!w.clientWidth||t.closest('.net'))return;t.style.zoom='';t.classList.remove('sq');let n=t.offsetWidth;if(innerWidth<1000&&n*.72>w.clientWidth){t.classList.add('sq');n=t.offsetWidth}if(n>w.clientWidth)t.style.zoom=Math.max(t.classList.contains('sq')?.64:.72,(w.clientWidth-1)/n).toFixed(3)});
  $$(r,'.katex').forEach(k=>{const d=k.closest('.katex-display,.fbox'),p=d||k.closest('p,li,td,div');if(!p)return;k.style.zoom='';k.classList.remove('kw');const av=p.clientWidth;let w=d?mathW(k)+4:k.offsetWidth;
    /* phone: a long formula goes to a second line after an operator instead of shrinking to tiny text */
    if(d&&innerWidth<1000&&av>0&&av/w<.8){k.classList.add('kw');w=Math.max(...$$(k,'.base').map(x=>x.getBoundingClientRect().width))+4}
    if(av>0&&w>av+1)k.style.zoom=Math.max(.6,av/w).toFixed(3)})}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{if(V.v==='quest')fit()});
function sHtml(b,q,s){b.innerHTML=head(s)+split('<div class="hx">'+mathHtml(s.html)+'</div>','',tail(s))}
function sDecode(b,q,s){
  /* formulas written side by side stand one per line, so none is cut or tiny */
  const cut=s.tex?s.tex.split(/\\qquad(?![a-zA-Z])/).map(x=>x.trim()).filter(Boolean):[],whole=x=>{const y=x.replace(/\\[{}]/g,''),c=r=>(y.match(r)||[]).length;return c(/\{/g)===c(/\}/g)&&c(/\\begin/g)===c(/\\end/g)&&c(/\\left(?![a-z])/g)===c(/\\right(?![a-z])/g)};
  const tex=cut.length>1&&cut.every(whole)?cut:[s.tex];
  const f=figs(s),fx=(s.tex?'<div class="fbox tex" data-noswipe>'+tex.map(x=>mathR(x,true)).join('')+'</div>':'<div class="fbox">'+fmtF(s.formula)+'</div>')+(s.read?'<p class="mut read">'+fmt(s.read)+'</p>':'');
  const P='<div class="syms">'+(s.parts||[]).map((p,i)=>'<div class="sy rv k'+(i%6)+'"'+(s.at&&s.at[i]!=null?' data-at="'+s.at[i]+'"':'')+'><div class="sg">'+(hasMath(p.sym)?fmt(p.sym):fmtF(p.sym))+'</div><div><b class="nm">'+fmt(calmCase(p.name))+'</b> '+fmt(p.plain)+(p.effect?' <span class="ef">'+fmt(p.effect)+'</span>':'')+'</div></div>').join('')+'</div>';
  b.innerHTML=head(s)+(f?split(fx+P,f,tail(s)):'<div class="dec"><div class="dl">'+fx+'<div class="tail">'+tail(s)+'</div></div>'+P+'</div>');
}
/* old courses write names in capitals; show them as words but keep short acronyms and symbols */
const calmCase=t=>{const s=String(t==null?'':t);if(s.indexOf('$')>=0||!/[A-Z]{4,}/.test(s)||/[a-z]{3,}.*[A-Z]{4,}.*[a-z]{3,}/.test(s))return s;let first=true;return s.replace(/[A-Z][A-Z'’-]{3,}|\b(?:OF|THE|TO|FOR|IN|PER|ONE|ALL|AND|A|AN|AT|BY|ON|OR|OUT|SUM|NEW|OLD|MAX|MIN|BOX|TOP|MAP)\b/g,m=>{const w=m.toLowerCase();if(first){first=false;return w[0].toUpperCase()+w.slice(1)}return w}).replace(/^./,c=>c.toUpperCase())};
/* a worked / solved step: label, the working (text or $math$, a string or a list of lines), WHY it is done, optional extra html */
const wy=(cls,label,html)=>'<div class="wy '+cls+'">'+(label?'<b>'+label+'</b> ':'')+html+'</div>';
const wlines=w=>(Array.isArray(w)?w:[w==null?'':w]).map(x=>'<div class="wr">'+fmt(x)+'</div>').join('');
function swork(x){const wk=Array.isArray(x.work)?x.work:[x.work==null?'':x.work];return wk.some(hasMath)||/<(table|div|ul)/.test(wk.join(''))?'<div class="sw mth">'+wlines(wk)+'</div>':'<div class="sw">'+wk.map(w=>'<div class="wr">'+fmtF(fmt(w))+'</div>').join('')+'</div>'}
/* the result a finished step shows on its one line: what stands after the last = of its working, unless the label already says it */
function result(x){const w=(Array.isArray(x.work)?x.work:[x.work]).filter(Boolean).map(String).pop();if(!w||/<(table|div|ul)|\\begin/.test(w))return '';
  const m=[...w.matchAll(/\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]*?[^\s$])\$(?!\d)/g)].pop(),t=m?(m[1]||m[2]):w;let d=0,at=-1;for(let i=0;i<t.length;i++){const c=t[i];if(c==='{'||c==='(')d++;else if(c==='}'||c===')')d--;else if((c==='='||t.startsWith('\\approx',i))&&d===0)at=c==='='?i+1:i+7}
  if(at<0)return '';const r=t.slice(at).trim().replace(/[.,;]$/,''),plain=r.replace(/\\text\{[^}]*\}|\\[a-z]+|[{}\\,\s]/g,''),lab=String(x.label||'').replace(/[,\s]/g,'');if(!r||r.length>(m?70:34)||(r.match(/\{/g)||[]).length!==(r.match(/\}/g)||[]).length||(/\d/.test(plain)&&lab.includes(plain)))return '';return m?mathR(r,false):fmt(r)}
/* where each number of the working comes from: "9 = 3 × 3, one filter; 128 = C_out" */
const nums=x=>{const e=t=>esc(t).replace(/(\p{L})_([A-Za-z]+|\d)/gu,'$1<sub>$2</sub>');return x.nums?'<ul class="numnote">'+String(x.nums).replace(/\.$/,'').split(/;\s+/).map(t=>{const m=/^(.+?)\s=\s(.+)$/.exec(t);return '<li>'+(m?'<b>'+e(m[1])+'</b><span>'+e(m[2])+'</span>':'<span>'+e(t)+'</span>')+'</li>'}).join('')+'</ul>':''};
function wstep(x,i,rv){const r=result(x);return '<li'+(rv?' class="rv"':'')+(x.at!=null?' data-at="'+x.at+'"':'')+'><button class="fl" type="button" aria-expanded="false"><span class="num">'+(i+1)+'</span><span class="lbl">'+fmt(String(x.label||'').replace(/^\s*\d+\.\s+/,''))+'</span>'+(r?'<span class="res">'+r+'</span>':'')+'</button><div class="wd">'+swork(x)+nums(x)+(x.why||x.reason?wy('','',fmt(x.why||x.reason)):'')+(x.html||'')+'</div></li>'}
function sWorked(b,q,s){b.innerHTML=strip(s.title,s.problem,drawer(s))+split('<ol class="steps">'+lineSteps(s).map((x,i)=>wstep(x,i,true)).join('')+'</ol><div class="final rv"><div class="fa"><b>Answer</b> '+fmt(s.answer)+'</div></div>',figs(s),tail(s))}
/* the network table and the unseen question are drawn by net.js */
const API=()=>({fmt,mathR,icon:I_,calm:S.calm||FORCE,esc,shuffle,pulse:()=>SND.ok(),bad:()=>SND.bad(),back:V.back&&!!S.solves[QUESTS[V.q].id+'-s'+V.i],force:FORCE,refit:()=>{Rim.ask()},nav:navDraw,gate});
function sNet(b,q,s){const id=q.id+'-s'+V.i;try{CTL=NetUI.net(b,s,Object.assign(API(),{done:r=>{S.solves[id]={r};save()}}))}catch(e){b.innerHTML=note('trap','Cannot build this table.',esc(e.message))}}
function sUnseen(b,q,s){const id=q.id+'-s'+V.i;CTL=NetUI.unseen(b,s,Object.assign(API(),{done:r=>{S.solves[id]={r};save()}}))}


/* ---------- maths steps: proof, spot (find the mistake), graph ---------- */
const PROOF_KIND={direct:'Direct proof',contradiction:'Proof by contradiction',induction:'Proof by induction',cases:'Proof by cases',contrapositive:'Proof by contrapositive',construction:'Construction',derivation:'Derivation'};
/* proof: claim, optional given, the plan in one sentence, then every line with the REASON it is allowed; ends with the conclusion and a QED box */
function sProof(b,q,s){
  const kind=PROOF_KIND[s.kind]||s.kind||'Proof';
  b.innerHTML=strip(s.title,'<b>'+esc(kind)+'.</b> '+(s.given?'<b>Given</b> '+s.given+' ':'')+'<b>Claim</b> '+s.claim)+split(co('ana','The plan',s.plan)+'<ol class="steps">'+(s.steps||[]).map((x,i)=>wstep(x,i,true)).join('')+'</ol><div class="final rv"><div class="fa">'+fmt(s.conclusion||'This is exactly what we wanted to show.')+' &#8718;</div></div>',figs(s),tail(s));
}
/* spot: a worked solution with a planted mistake. Tap the line you think is wrong; the engine tells you why that line is right or wrong */
function sSpot(b,q,s){
  const id=q.id+'-x'+V.i,st=s.steps||[],need=st.filter(x=>x.wrong).length||1,found=new Set();let tries=0;
  const done0=!!S.spot[id]||FORCE;gate(!done0);
  const lineHtml=(x,i)=>'<li class="sp" data-i="'+i+'" tabindex="0" role="button"><span class="num">'+(i+1)+'</span><div class="wd"><span class="lbl">'+fmt(x.label||('Line '+(i+1)))+'</span>'+swork(x)+'<div class="spf"></div></div></li>';
  b.innerHTML=strip(s.title||'Find the mistake',s.problem)+split('<p class="intro">'+fmt(s.intro||(need>1?'This solution has '+need+' mistakes. Tap each line you think is wrong.':'This solution has one mistake. Decide why a line is wrong, then tap it.'))+'</p><ol class="steps spots">'+st.map(lineHtml).join('')+'</ol><div id="spo" aria-live="polite"></div><div class="row"><button class="btn ghost sm2" data-k="show">Show me the mistake</button></div>',figs(s),'');
  const lis=$$(b,'li.sp'),out=$(b,'#spo');
  function mark(i){
    const x=st[i],li=lis[i],f=$(li,'.spf');li.classList.add(x.wrong?'bad':'fine');
    f.innerHTML=x.wrong?wy('bad','The mistake.',fmt(x.mistake||x.why||'This line breaks a rule.'))+(x.fix?wy('fixd','Correct line.',wlines(x.fix)):''):wy('','This line is right.',fmt(x.why||'It follows from the line before.'));
    if(x.wrong)found.add(i);
  }
  function finish(quiet){
    gate(false);lis.forEach(l=>l.classList.add('locked'));$(b,'[data-k=show]').style.display='none';
    out.innerHTML='<div class="final on"><div class="fa">'+fmt(s.answer||'Mistake found.')+'</div></div>'+note('keep','Keep this',s.lesson&&fmt(s.lesson));
    if(!quiet&&!S.spot[id]){S.spot[id]={t:tries};save()}fitMath();
  }
  if(done0){st.forEach((x,i)=>{if(x.wrong)mark(i)});finish(true);return}
  function pick(i){
    if(lis[i].classList.contains('bad')||lis[i].classList.contains('fine')||lis[i].classList.contains('locked'))return;
    if(st[i].wrong){SND.ok();mark(i);if(found.size>=need)finish(false);else out.innerHTML=note('say',found.size+' of '+need+' found.','There is another one.')}
    else{tries++;SND.bad();mark(i);out.innerHTML=note('say','Not that one.','That line is correct. The reason is written under it. Try another line.')}
    fitMath();
  }
  lis.forEach((l,i)=>{l.onclick=()=>pick(i);l.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();pick(i)}}});
  $(b,'[data-k=show]').onclick=()=>{tries=Math.max(tries,2);st.forEach((x,i)=>{if(x.wrong&&!found.has(i))mark(i)});finish(false)};
}
/* graph: a function plot for calculus, algebra and statistics. Curves, points, tangents, secants, shaded areas, Riemann rectangles and
   vertical/horizontal lines, each with a "stage" (1, 2, 3...) so the picture builds one press at a time with a caption per stage */
let GID=0;
function graphSvg(G){
  const W=640,H=350,L=78,B=54,T=14,Rr=24,x0=G.x[0],x1=G.x[1],y0=G.y[0],y1=G.y[1],id='gc'+(++GID),par=G.params||{},names=['x'].concat(Object.keys(par));
  const sx=x=>L+(x-x0)/(x1-x0)*(W-L-Rr),sy=y=>H-B-(y-y0)/(y1-y0)*(H-B-T);
  const col=c=>typeof c==='number'?PL.series[c%PL.series.length]:(c||PL.series[0]);
  const stg=(n,h)=>n?'<g data-s="'+n+'">'+h+'</g>':h;
  const F=(G.functions||[]).map((f,i)=>Object.assign({color:i},f,{fn:compile(f.expr,names)}));
  const val=(fi,x)=>F[fi].fn(Object.assign({},par,{x}));
  const f6=v=>(+v.toFixed(5)).toString();
  let g='<defs><clipPath id="'+id+'"><rect x="'+L+'" y="'+T+'" width="'+(W-L-Rr)+'" height="'+(H-B-T)+'"/></clipPath></defs>';
  const ys=niceStep((y1-y0)/5),xs=niceStep((x1-x0)/6),lab=(x,y,t,a)=>'<text x="'+x+'" y="'+y+'" text-anchor="'+(a||'middle')+'" font-size="19" font-family="'+PL.font+'" fill="'+PL.axis+'">'+esc(t)+'</text>';
  for(let v=Math.ceil(y0/ys-1e-9)*ys;v<=y1+ys*1e-6;v+=ys){const y=sy(v);g+='<line x1="'+L+'" y1="'+y+'" x2="'+(W-Rr)+'" y2="'+y+'" stroke="'+PL.grid+'" stroke-width="2"/>'+lab(L-8,y+5,axisFmt(+f6(v)),'end')}
  for(let v=Math.ceil(x0/xs-1e-9)*xs;v<=x1+xs*1e-6;v+=xs){const x=sx(v);g+='<line x1="'+x+'" y1="'+T+'" x2="'+x+'" y2="'+(H-B)+'" stroke="'+PL.grid+'" stroke-width="2"/>'+lab(x,H-B+22,axisFmt(+f6(v)))}
  if(y0<0&&y1>0)g+='<line x1="'+L+'" y1="'+sy(0)+'" x2="'+(W-Rr)+'" y2="'+sy(0)+'" stroke="'+PL.ink+'" stroke-width="2.5"/>';
  if(x0<0&&x1>0)g+='<line x1="'+sx(0)+'" y1="'+T+'" x2="'+sx(0)+'" y2="'+(H-B)+'" stroke="'+PL.ink+'" stroke-width="2.5"/>';
  g+='<rect x="'+L+'" y="'+T+'" width="'+(W-L-Rr)+'" height="'+(H-B-T)+'" fill="none" stroke="'+PL.ink+'" stroke-width="'+PL.bw+'" rx="'+(PL.bw<3?8:0)+'"/>';
  const N=320,span=y1-y0;
  function segs(fi){const out=[];let cur=[],prev=null;
    for(let i=0;i<=N;i++){const x=x0+(x1-x0)*i/N,y=val(fi,x);
      if(!isFinite(y)||Math.abs(y)>1e7){if(cur.length>1)out.push(cur);cur=[];prev=null;continue}
      if(prev!==null&&Math.abs(y-prev)>span*4){if(cur.length>1)out.push(cur);cur=[]}
      cur.push([x,y]);prev=y}
    if(cur.length>1)out.push(cur);return out}
  const clip=' clip-path="url(#'+id+')"',poly=(pts,fill,stroke,w,op)=>'<polygon'+clip+' points="'+pts.map(p=>sx(p[0]).toFixed(1)+','+sy(p[1]).toFixed(1)).join(' ')+'" fill="'+fill+'" fill-opacity="'+(op||.28)+'" stroke="'+(stroke||'none')+'" stroke-width="'+(w||0)+'"/>';
  const line=(ax,ay,bx,by,c,w,dash)=>'<line'+clip+' x1="'+sx(ax).toFixed(1)+'" y1="'+sy(ay).toFixed(1)+'" x2="'+sx(bx).toFixed(1)+'" y2="'+sy(by).toFixed(1)+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>';
  const dot=(x,y,c)=>'<circle cx="'+sx(x).toFixed(1)+'" cy="'+sy(y).toFixed(1)+'" r="7" fill="'+c+'" stroke="'+PL.ink+'" stroke-width="'+PL.mw+'"/>';
  const txt=(x,y,t,c,a)=>ptxt(sx(x),sy(y),t,c,a),ptxt=(x,y,t,c,a)=>'<text x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" text-anchor="'+(a||'start')+'" font-size="19" font-family="'+PL.font+'" font-weight="bold" fill="'+c+'" stroke="'+PL.halo+'" stroke-width="3" paint-order="stroke">'+esc(t)+'</text>';
  const slope=(fi,x)=>{const h=(x1-x0)*1e-5;return (val(fi,x+h)-val(fi,x-h))/(2*h)};
  /* shaded areas and rectangles go first so curves sit on top */
  (G.shades||[]).forEach(sh=>{
    const fi=sh.fn||0,a=sh.from,b=sh.to,c=col(sh.color!=null?sh.color:F[fi]&&F[fi].color),base=x=>sh.to_fn!=null?val(sh.to_fn,x):(sh.base||0);let h='';
    if(sh.n){const n=sh.n,dx=(b-a)/n,mode=sh.mode||'left';
      for(let i=0;i<n;i++){const xa=a+i*dx,xb=xa+dx,xe=mode==='right'?xb:mode==='mid'?xa+dx/2:xa,hh=val(fi,xe),bb=base(xe);if(!isFinite(hh))continue;
        h+=poly([[xa,bb],[xa,hh],[xb,hh],[xb,bb]],c,c,2,.3)}}
    else{const up=[],dn=[];for(let i=0;i<=120;i++){const x=a+(b-a)*i/120,y=val(fi,x);if(isFinite(y))up.push([x,y]);dn.unshift([x,base(x)])}h+=poly(up.concat(dn),c,'none',0,.3)}
    if(sh.label){const mx=(a+b)/2,my=(val(fi,mx)+base(mx))/2;if(isFinite(my))h+=txt(mx,my,sh.label,PL.ink,'middle')}
    g+=stg(sh.stage,h)});
  (G.vlines||[]).forEach(v=>{g+=stg(v.stage,line(v.x,y0,v.x,y1,col(v.color!=null?v.color:2),2.5,'7 6')+(v.label?txt(v.x,y1-span*.06,v.label,PL.ink,'middle'):''))});
  (G.hlines||[]).forEach(v=>{g+=stg(v.stage,line(x0,v.y,x1,v.y,col(v.color!=null?v.color:2),2.5,'7 6')+(v.label?txt(x0+(x1-x0)*.02,v.y+span*.03,v.label,PL.ink,'start'):''))});
  F.forEach((f,fi)=>{let h='';segs(fi).forEach(sg=>{h+='<polyline'+clip+' fill="none" stroke="'+col(f.color)+'" stroke-width="'+PL.lw+'" stroke-linecap="round" stroke-linejoin="round"'+(f.dash?' stroke-dasharray="9 7"':'')+' points="'+sg.map(p=>sx(p[0]).toFixed(1)+','+sy(p[1]).toFixed(1)).join(' ')+'"/>'});
    if(f.label&&F.length>1)h+='<rect x="'+(L+10)+'" y="'+(T+8+fi*22)+'" width="14" height="14" fill="'+col(f.color)+'"/><text x="'+(L+30)+'" y="'+(T+20+fi*22)+'" font-size="19" font-family="'+PL.font+'" fill="'+PL.ink+'">'+esc(f.label)+'</text>';
    g+=stg(f.stage,h)});
  (G.secants||[]).forEach(s=>{const fi=s.fn||0,a=s.a,b=s.b,ya=val(fi,a),yb=val(fi,b),c=col(s.color!=null?s.color:3),m=(yb-ya)/(b-a);
    g+=stg(s.stage,line(x0,ya+m*(x0-a),x1,ya+m*(x1-a),c,3,'10 6')+dot(a,ya,c)+dot(b,yb,c)+(s.label?txt(b-(x1-x0)*.015,yb+span*.04,s.label,PL.ink,'end'):''))});
  (G.tangents||[]).forEach(t=>{const fi=t.fn||0,a=t.at,ya=val(fi,a),m=slope(fi,a),c=col(t.color!=null?t.color:1);
    g+=stg(t.stage,line(x0,ya+m*(x0-a),x1,ya+m*(x1-a),c,3.5)+dot(a,ya,c)+txt(a+(x1-x0)*.03,ya-span*.07,t.label===false?'':(t.label||'slope = '+(+m.toFixed(2))),PL.ink,'start'))});
  /* a point label takes the first free corner, so close points stay readable */
  const used=[],near=(px,py,t)=>{const w=t.length*10.5,at=[['start',-12],['end',-12],['start',27],['end',27]].map(([a,dy])=>({a,x:px+(a==='start'?9:-9),y:py+dy,l:px+(a==='start'?9:-9-w)}));
    const p=at.find(p=>p.l>L&&p.l+w<W-Rr&&p.y>T+16&&p.y<H-B&&!used.some(u=>Math.abs(u.y-p.y)<20&&p.l<u.l+u.w&&u.l<p.l+w))||at[0];used.push({l:p.l,y:p.y,w});return ptxt(p.x,p.y,t,PL.ink,p.a)};
  (G.points||[]).forEach(p=>{const y=p.y!=null?p.y:val(p.on||0,p.x),c=col(p.color!=null?p.color:0);
    g+=stg(p.stage,dot(p.x,y,c)+(p.label?near(sx(p.x),sy(y),p.label):''))});
  (G.texts||[]).forEach(t=>{g+=stg(t.stage,txt(t.x,t.y,t.t,col(t.color!=null?t.color:PL.ink),t.anchor||'middle'))});
  g+=(G.xlabel?'<text x="'+((L+W-Rr)/2)+'" y="'+(H-6)+'" text-anchor="middle" font-size="19" font-family="'+PL.font+'" fill="'+PL.ink+'">'+esc(G.xlabel)+'</text>':'')+(G.ylabel?'<text transform="translate(20 '+((T+H-B)/2)+') rotate(-90)" text-anchor="middle" font-size="19" font-family="'+PL.font+'" fill="'+PL.ink+'">'+esc(G.ylabel)+'</text>':'');
  return '<svg class="plot" viewBox="0 0 '+W+' '+H+'" width="100%" role="img" aria-label="'+esc(G.alt||G.title||'graph')+'">'+g+'</svg>';
}
function sGraph(b,q,s){
  const caps=s.captions||{},ks=Object.keys(caps).map(Number).sort((a,b)=>a-b);
  b.innerHTML=head(s)+split((ks.length?'<div class="gcaps rv">'+ks.map(k=>'<p class="gcap" data-s="'+k+'"><b class="gn">'+k+'</b> '+fmt(caps[k])+'</p>').join('')+'</div>':'')+li(s.lines,s.focus),'<div class="vizbox fx">'+graphSvg(s)+'</div>',tail(s));
}

/* ---------- lab (sliders + live outputs + plot/svg) ---------- */
const MATHN=Object.getOwnPropertyNames(Math);
function compile(expr,names){
  const extra=MATHN.filter(n=>!names.includes(n));
  try{const f=new Function(...names,...extra,'return ('+expr+')');return vals=>{try{return f(...names.map(n=>vals[n]),...extra.map(n=>Math[n]))}catch(e){return NaN}}}catch(e){return()=>NaN}
}
function fnum(v,f){
  if(typeof v!=='number'||!isFinite(v))return '-';
  const loc=(x,d)=>x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
  switch(f){case 'int':case '0':return loc(Math.round(v),0);case '1':return loc(v,1);case '2':return loc(v,2);case '3':return loc(v,3);
    case '$':return '$'+loc(v,2);case '$0':return '$'+loc(Math.round(v),0);case '%':return loc(v*100,1)+'%';case '%0':return loc(v*100,0)+'%';case 'sci':return v.toExponential(2);}
  const a=Math.abs(v);return a>=1000?loc(v,0):a>=100?loc(v,1):a>=1?loc(v,2):a===0?'0':v.toPrecision(3);
}
function sLab(b,q,s){
  const C=s.controls||[],names=C.map(c=>c.id);const vals={};C.forEach(c=>vals[c.id]=c.value!=null?c.value:c.min);
  const O=(s.outputs||[]).map(o=>Object.assign({},o,{fn:compile(o.expr,names)}));
  b.innerHTML=head(s)+'<div class="lab"><div class="ctls">'+C.map(c=>'<div class="ctl"><label><span>'+fmt(c.label||c.id)+'</span><b data-v="'+c.id+'"></b></label><input type="range" data-id="'+c.id+'" aria-label="'+esc(String(c.label||c.id).replace(/<[^>]+>|\$/g,''))+'" min="'+c.min+'" max="'+c.max+'" step="'+(c.step||1)+'" value="'+vals[c.id]+'"></div>').join('')+
   '<div class="outs">'+O.map((o,i)=>'<div class="out"><span>'+fmt(o.label)+'</span><b data-o="'+i+'"></b></div>').join('')+'</div>'+(s.tries&&s.tries.length?'<div class="tries"><h3>Try this</h3><ul>'+s.tries.map(t=>'<li>'+fmt(t)+'</li>').join('')+'</ul></div>':'')+'</div><div class="lv"><div class="vizbox" id="lv"></div><div class="tail">'+tail(s)+'</div></div></div>';
  if(!s.svg&&!(s.plot&&s.plot.series)){$(b,'.lab').classList.add('np');$(b,'#lv').replaceWith($(b,'.outs'))}
  const t0=$(b,'.tries');if(t0)$(b,'.lv .tail').before(t0);
  const lv=$(b,'#lv')||document.createElement('div');
  const tpl=s.svg||'';
  const tplFns=[...tpl.matchAll(/\{\{([^}]+)\}\}/g)].map(m=>[m[0],compile(m[1],names)]);
  const series=(s.plot&&s.plot.series||[]).map((p,i)=>Object.assign({color:PL.series[i%PL.series.length]},p,{fn:compile(p.expr,names.concat('x'))}));
  function draw(){
    C.forEach(c=>{$(b,'[data-v='+c.id+']').textContent=fnum(+vals[c.id],c.fmt||'')+(c.unit?' '+c.unit:'')});
    O.forEach((o,i)=>{$(b,'[data-o="'+i+'"]').textContent=fnum(o.fn(vals),o.fmt||'')+(o.unit?' '+o.unit:'')});
    let html='';
    if(tpl){let t=tpl;tplFns.forEach(([k,f])=>{const v=f(vals);t=t.split(k).join(isFinite(v)?(+v.toFixed(2)):0)});html+=t}
    if(series.length)html+=plotSvg(s.plot,series,vals);
    lv.innerHTML=html||'<p class="mut">Move the sliders.</p>';
  }
  $$(b,'input[type=range]').forEach(r=>{const pc=()=>r.style.setProperty('--v',100*(r.value-r.min)/(r.max-r.min)+'%');pc();r.oninput=()=>{vals[r.dataset.id]=+r.value;pc();draw()}});
  b._lab={C,O,vals,draw};draw();
}
function niceStep(raw){if(!(raw>0))return 1;const e=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/e;return (f<=1?1:f<=2?2:f<=5?5:10)*e}
function axisFmt(v){const a=Math.abs(v);const t=x=>String(+x.toFixed(2));if(a>=1e6)return t(v/1e6)+'M';if(a>=1e4)return t(v/1e3)+'k';if(a>=1e3&&v%1000===0)return t(v/1e3)+'k';return t(v)}
/* the lab plot is a graph whose y range follows the curves */
function plotSvg(P,series,vals){
  const [x0,x1]=P.x,ys=series.flatMap(f=>Array.from({length:81},(_,i)=>f.fn(Object.assign({},vals,{x:x0+(x1-x0)*i/80})))).filter(isFinite);
  let lo=P.ymin!=null?P.ymin:Math.min(...ys),hi=P.ymax!=null?P.ymax:Math.max(...ys);
  if(!(lo<hi)||!isFinite(hi-lo)){lo=0;hi=1}if(P.ymin==null&&lo>0&&lo<hi*.3)lo=0;
  const st=niceStep((hi-lo)/4);if(P.ymin==null)lo=Math.floor(lo/st)*st;if(P.ymax==null)hi=Math.ceil(hi/st)*st;
  const at=P.at&&vals[P.at]!=null?Math.min(x1,Math.max(x0,vals[P.at])):null;
  return graphSvg({x:P.x,y:[lo,hi],params:vals,xlabel:P.xlabel,ylabel:P.ylabel,alt:P.alt||'plot',functions:series,vlines:at==null?[]:[{x:at,color:PL.at}],
    points:at==null?[]:series.map(f=>({x:at,y:f.fn(Object.assign({},vals,{x:at})),color:f.color})).filter(p=>isFinite(p.y))});
}

/* ---------- brain dump ---------- */
function sDump(b,q,s){
  const id=q.id+'-d'+V.i;let left=60,iv=null;
  b.innerHTML='<div class="mid"><h2 class="ttl">'+fmt(s.title||'Write down everything you remember')+'</h2><p class="lead">'+fmt(s.prompt||'Sixty seconds, no peeking.')+'</p><textarea aria-label="Your notes" placeholder="Type it, say it out loud, or write on paper."></textarea><div class="row"><button class="btn ghost" data-k="go">Start 60 seconds</button><span class="tmr" id="dt"></span><button class="btn" data-k="skip">Check against the list</button></div><div class="pts"></div></div>';
  const reveal=()=>{clearInterval(iv);const p=$(b,'.pts');if(p.innerHTML)return;p.innerHTML='<h3>Tick what you had</h3>'+(s.points||[]).map(p=>'<label><input type="checkbox"><span>'+fmt(p)+'</span></label>').join('')+'<button class="btn" data-k="fin">Done</button>';
    $(p,'[data-k=fin]').onclick=()=>{S.dumps[id]=Math.max($$(p,'input:checked').length,S.dumps[id]||0);save();next()}};
  $(b,'[data-k=go]').onclick=e=>{e.target.style.display='none';$(b,'#dt').textContent=left;iv=setInterval(()=>{if(!b.isConnected)return clearInterval(iv);left--;$(b,'#dt').textContent=left;if(left<=0)reveal()},1000)};
  $(b,'[data-k=skip]').onclick=reveal;if(FORCE)reveal();
}

/* ---------- quiz ---------- */
function quizHtml(Qn){
  const opts=FORCE?[Qn.answer].concat(Qn.wrong||[]):shuffle([Qn.answer].concat(Qn.wrong||[]));Qn._o=opts;const short=opts.every(t=>String(t).replace(/<[^>]+>/g,'').length<34);
  return '<div class="mid quiz"><h2 class="qq">'+fmt(Qn.q)+'</h2><div class="opts'+(short?' two':'')+'">'+opts.map((t,i)=>'<button class="opt" data-i="'+i+'"><span class="k">'+'ABCD'[i]+'</span><span>'+fmt(t)+'</span></button>').join('')+'</div><div class="fb" aria-live="polite"></div></div>';
}
function bindQuiz(box,Qn,onDone){
  box.innerHTML=quizHtml(Qn);const ai=Qn._o.indexOf(Qn.answer);let locked=false;
  box._correct=ai;box._pick=i=>{const b=$(box,'.opt[data-i="'+i+'"]');b&&b.click()};
  $$(box,'.opt').forEach(b=>b.onclick=()=>{
    if(locked)return;locked=true;const i=+b.dataset.i,ok=i===ai;
    $$(box,'.opt').forEach((x,k)=>{x.disabled=true;if(k===ai)x.classList.add('ok');else if(x===b)x.classList.add('bad')});
    const r=S.ans[Qn.id]||{n:0,c:0,first:false};r.n++;if(ok)r.c++;if(r.n===1)r.first=ok;r.last=ok;S.ans[Qn.id]=r;
    ok?SND.ok():SND.bad();save();
    $(box,'.fb').innerHTML='<div class="verdict '+(ok?'ok':'bad')+'">'+(ok?I_.ok+'Correct':I_.bad+'The answer is '+'ABCD'[ai])+'</div><div class="why">'+fmt(Qn.why||'')+'</div>'+(ok?'':'<p class="mut sm">Saved to your retry list.</p>')+(onDone?'<button class="btn" data-k="nx">Next question</button>':'');
    if(onDone)$(box,'[data-k=nx]').onclick=()=>onDone(ok);else{gate(false);see($(box,'.fb'))}
  });
}
/* a question already answered once never blocks Next again; arriving by Back shows the answer and the explanation */
function viewQuiz(box,Qn){box.innerHTML=quizHtml(Qn);const ai=Qn._o.indexOf(Qn.answer);
  $$(box,'.opt').forEach((x,k)=>{x.disabled=true;if(k===ai)x.classList.add('ok')});
  $(box,'.fb').innerHTML='<div class="verdict ok">The answer is '+'ABCD'[ai]+'</div><div class="why">'+fmt(Qn.why||'')+'</div>'}
function sQuestion(b,q,s){const Qn=BANK[s.id],done=!!S.ans[Qn.id];if(V.back&&done){viewQuiz(b,Qn);gate(false);return}gate(!done);bindQuiz(b,Qn,null)}

/* ---------- flashcards + spaced review ---------- */
const IV=[0,1,2,4,7,14];
function rate(id,ok){const c=S.cards[id]||{box:0,due:today(),n:0};c.n++;if(ok){c.box=Math.min(5,c.box+1);c.due=addDays(IV[c.box])}else{c.box=1;c.due=today()}S.cards[id]=c;save()}
function cardRunner(el,ids,opts){
  opts=opts||{};let i=0,hit=0;const list=ids.slice(),again=[];
  function draw(){
    if(i>=list.length){
      el.innerHTML='<p class="lead"><b>'+hit+' of '+list.length+'</b> remembered. '+(opts.review?'Cards you got right come back after 1, 2, 4, 7 and 14 days.':'They return in your review when they are due.')+'</p><button class="btn" data-k="c">Continue</button>';
      $(el,'[data-k=c]').onclick=()=>opts.review?go({v:'map'}):(gate(false),opts.done&&opts.done(),next());return;
    }
    const id=list[i],c=CARDS[id];
    el.innerHTML='<p class="mut sm">Card '+(i+1)+' of '+list.length+'</p><button class="fcard g rim" type="button"><span>'+fmt(c.f)+'</span><span class="a">'+fmt(c.b)+'</span><span class="tip mut sm">Say the answer, then tap to check</span></button><div class="row rt"><button class="btn ghost" data-k="ag">Again</button><button class="btn" data-k="gt">I knew it</button></div>';
    const fc=$(el,'.fcard');fc.onclick=()=>{el.classList.add('open');Rim.ask()};el.classList.remove('open');
    $(el,'[data-k=ag]').onclick=()=>{rate(id,false);if(opts.review&&!again.includes(id)){again.push(id);list.push(id)}i++;draw()};
    $(el,'[data-k=gt]').onclick=()=>{rate(id,true);hit++;Ribbon.pulse(.6);i++;draw()};
  }
  draw();
}
function sCards(b,q){gate(!S.cd[q.id]);b.innerHTML='<div class="mid"><h2 class="ttl">Flashcards</h2><div id="cr"></div></div>';cardRunner($(b,'#cr'),q.cardsList,{done:()=>{S.cd[q.id]=1;save()}})}
function rReview(){
  const d=dueIds(),total=Object.keys(S.cards).filter(id=>CARDS[id]).length;root.innerHTML='<div class="mid"><h1>Review</h1><div id="rv"></div></div>';
  const el=$(root,'#rv');
  if(!d.length){const nx=Object.values(S.cards).map(c=>c.due).sort()[0];
    el.innerHTML='<p class="lead">Nothing is due right now. '+(total?(nx?'The next cards are due on '+nx+'.':''):'Finish a quest and its cards come here.')+'</p><button class="btn" data-k="m">Back to the map</button>';$(el,'[data-k=m]').onclick=()=>go({v:'map'})}
  else{el.innerHTML='<p class="mut">'+d.length+' due</p><div id="cr"></div>';cardRunner($(el,'#cr'),shuffle(d),{review:true})}
}

/* ---------- recap ---------- */
function sRecap(b,q){
  const R=q.recap||{},st=qStats(q),nx=QUESTS[q.n],taught=q.steps.flatMap(x=>x.teaches||[]),hook=q.next_hook||(nx&&(nx.question||nx.title));
  b.innerHTML='<div class="mis"><h1>Recap: '+esc(q.title)+'</h1><ul class="lines">'+(R.lines||q.outcomes||[]).map(l=>'<li>'+fmt(l)+'</li>').join('')+'</ul>'+
   note('ana','Say it out loud.',fmt(R.teach||'Explain this quest as if to a friend who has never heard of it. Where you get stuck is what to read again.'))+note('keep','Covered here.',taught.length&&chips(taught))+(st.n?note('eg','Questions right the first time:',st.first+' of '+st.n+'.'):'')+note('say','Next.',hook&&fmt(hook))+'</div>';
  endQuest(q);
}

/* ---------- mixed test + retry ---------- */
function pickRaid(n){
  const ids=Object.keys(BANK);const pool=[];
  ids.forEach(id=>{const a=S.ans[id];const w=a?(a.last===false?4:1):2;for(let j=0;j<w;j++)pool.push(id)});
  const out=[],seen=new Set();
  for(const id of shuffle(pool)){if(seen.has(id))continue;seen.add(id);out.push(id);if(out.length>=n)break}
  for(let i=1;i<out.length;i++)if(BANK[out[i]].quest===BANK[out[i-1]].quest)for(let j=i+1;j<out.length;j++)if(BANK[out[j]].quest!==BANK[out[i-1]].quest){[out[i],out[j]]=[out[j],out[i]];break}
  return out;
}
function rRaid(){testMenu('raid')}
function rRetry(){testMenu('retry')}
function testMenu(mode){
  root.innerHTML='<div class="mid"></div>';const el=root.firstChild,m=missIds(),total=Object.keys(BANK).length;
  if(mode==='retry'){
    el.innerHTML='<h1>Retry misses</h1><p class="lead">'+(m.length?m.length+' question'+(m.length>1?'s':'')+' to fix.':'No missed questions right now.')+'</p><button class="btn">'+(m.length?'Start':'Back to the map')+'</button>';
    $(el,'button').onclick=()=>m.length?runQuiz(el,shuffle(m),'retry'):go({v:'map'});
  }else{
    el.innerHTML='<h1>Mixed test</h1><p class="lead">Questions from every quest in a mixed order. Mixing feels harder and sticks better. Your misses appear more often, and a miss comes back once.</p><div class="row"><button class="btn" data-n="20">'+Math.min(20,total)+' questions</button><button class="btn ghost" data-n="8">'+Math.min(8,total)+' questions</button></div>';
    $$(el,'[data-n]').forEach(b=>b.onclick=()=>runQuiz(el,pickRaid(+b.dataset.n),'raid'));
  }
}
function runQuiz(el,ids,mode){
  const queue=ids.slice(),total=ids.length;let done=0,okFirst=0;const byQ={},seen=new Set();
  function draw(){
    if(!queue.length){
      const rows=Object.keys(byQ).map(k=>{const qq=QUESTS[qIdx(k)];return '<div class="out"><span>'+esc(qq.title)+'</span><b>'+byQ[k][0]+' of '+byQ[k][1]+'</b></div>'}).join('');
      el.innerHTML='<h1>'+okFirst+' of '+total+' right the first time</h1><p class="lead">'+(okFirst>=total*.85?'Ready on these.':'Your retry list now holds exactly what to study.')+'</p><div class="outs">'+rows+'</div><div class="row"><button class="btn" data-k="a">'+(mode==='raid'?'Another test':'Back')+'</button><button class="btn ghost" data-k="m">Map</button></div>';
      $(el,'[data-k=a]').onclick=()=>mode==='raid'?testMenu('raid'):go({v:'map'});$(el,'[data-k=m]').onclick=()=>go({v:'map'});return;
    }
    const id=queue.shift(),Qn=BANK[id];
    el.innerHTML='<div class="run"><span class="tube"><i style="--p:'+done/total+'"></i></span><span class="mut">'+(done+1)+' of '+total+'</span></div><div id="rq"></div>';
    bindQuiz($(el,'#rq'),Qn,good=>{
      byQ[Qn.quest]=byQ[Qn.quest]||[0,0];
      if(!seen.has(id)){seen.add(id);byQ[Qn.quest][1]++;if(good){okFirst++;byQ[Qn.quest][0]++}}
      if(good){done++}else if(!queue.includes(id)&&mode==='raid'&&!Qn._requeued){Qn._requeued=true;queue.push(id)}else{done++}
      draw();window.scrollTo(0,0);
    });fitMath();
  }
  draw();
}

/* ---------- keys + touch ---------- */
addEventListener('keydown',e=>{
  const tg=e.target;if(['TEXTAREA','INPUT'].includes(tg.tagName)&&tg.type!=='checkbox'&&tg.type!=='range'){if(e.key==='Escape'){const t=topOverlay();t&&t.remove()}return}
  const k=e.key;
  if(k==='Escape'){const t=topOverlay();if(t){t.remove();return}}
  if(topOverlay())return
  if(k==='g'||k==='G'){glToggle(true);return}
  if(k==='h'||k==='H'){go({v:'map'});return}
  if(k==='r'||k==='R'){go({v:'review'});return}
  if(k==='t'||k==='T'){tToggle();return}
  if(k==='m'||k==='M'){S.sfx=!S.sfx;save();toast('Sound '+(S.sfx?'on':'off'));SND.ok();return}
  const qz=$(root,'.opts');
  if(qz&&!$(root,'.opt[disabled]')){const idx='abcd'.indexOf(k.toLowerCase()),n=/^[1-4]$/.test(k)?+k-1:idx;if(n>=0&&n<4){let box=qz;while(box&&!box._pick)box=box.parentElement;if(box)box._pick(n);return}}
  if(V.v!=='quest')return;
  if(k==='PageDown'||k==='ArrowRight'&&e.shiftKey){e.preventDefault();pageNext()}
  else if(k==='PageUp'||k==='ArrowLeft'&&e.shiftKey){e.preventDefault();pagePrev()}
  else if(k==='ArrowRight'||((k===' '||k==='Enter')&&!['BUTTON','SUMMARY'].includes(tg.tagName))){e.preventDefault();next()}
  else if(k==='ArrowLeft'){e.preventDefault();prev()}
});
/* Swipe = next / back. It must never fire by accident, so a swipe counts only when it is one clearly horizontal, deliberate finger:
   - not a pinch: a second finger at any moment cancels the gesture (pinching to zoom used to flip the slide)
   - not while the page is zoomed in (panning around a zoomed page is not a swipe)
   - not when it starts on something that scrolls sideways (code blocks, formulas, tables, plots, sliders, buttons, overlays)
   - not from the very edge of the screen (the phone's own back gesture lives there)
   - long enough (130 px), mostly horizontal (dx > 2.2 dy) and quick (under 700 ms)
   Turn it off completely in Menu if you still hit it by mistake. */
const SWIPE_STOP='input,textarea,select,button,a,pre,code,.fbox,.lab,.plot,.simbox,.net,.fcard,.opts,.gl-list,.ov,.katex-display,.mth,[data-noswipe]';
function sideways(el){for(let n=el;n&&n!==document.body&&n.nodeType===1;n=n.parentElement){
  if(n.matches(SWIPE_STOP))return true;
  if(n.scrollWidth>n.clientWidth+2){const ox=getComputedStyle(n).overflowX;if(ox==='auto'||ox==='scroll')return true}}return false}
const zoomed=()=>!!(window.visualViewport&&window.visualViewport.scale>1.02);
let tg=null;
addEventListener('touchstart',e=>{
  if(e.touches.length>1){tg=null;return}
  const t=e.touches[0];
  tg=(!S.swipe||V.v!=='quest'||zoomed()||t.clientX<28||t.clientX>innerWidth-28||sideways(e.target))?null:{x:t.clientX,y:t.clientY,t:Date.now()};
},{passive:true});
addEventListener('touchmove',e=>{if(tg&&(e.touches.length>1||zoomed()))tg=null},{passive:true});
addEventListener('touchcancel',()=>{tg=null},{passive:true});
addEventListener('touchend',e=>{
  if(!tg)return;const g=tg;tg=null;
  if(e.touches.length||V.v!=='quest'||zoomed()||topOverlay())return;
  const t=e.changedTouches[0],dx=t.clientX-g.x,dy=t.clientY-g.y;
  if(Math.abs(dx)>=130&&Math.abs(dx)>2.2*Math.abs(dy)&&Date.now()-g.t<700)(dx<0?next():prev());
});

/* ---------- selftest: render every step, check for exceptions ---------- */
function selftest(){
  const errs=[];let n=0;
  QUESTS.forEach((q,qi)=>q.steps.forEach((s,i)=>{try{V={v:'quest',q:qi,i};dropSim();rQuest();n++;
    if(s.t==='lab'){const L=$(root,'#body')._lab;L.O.forEach((o,k)=>{if(!isFinite(o.fn(L.vals)))errs.push('Q'+q.n+' step '+(i+1)+': output "'+o.label+'" is not a finite number at default values')})}
    if(!root.textContent.trim())errs.push('Q'+q.n+' step '+(i+1)+': empty')}catch(e){errs.push('Q'+q.n+' step '+(i+1)+' ('+s.t+'): '+e.message)}}));
  ['map','review'].forEach(v=>{try{go({v});n++}catch(e){errs.push(v+': '+e.message)}});
  const pre=document.createElement('pre');pre.id='selftest';pre.textContent=(errs.length?'FAIL '+errs.join(' | '):'OK '+n+' screens')+'';document.body.appendChild(pre);
}

/* ---------- start ---------- */
if(!Ribbon.init(glCv))document.body.classList.add('nogl');Ribbon.calm(!!S.calm);
if(/[?&]reveal/.test(location.search))document.body.classList.add('static');
if(/[?&]selftest/.test(location.search)){selftest()}
else{
  const m=location.hash.match(/^#q(\d+)\/(\d+)$/);
  if(m&&QUESTS[+m[1]-1])go({v:'quest',q:+m[1]-1,i:Math.max(0,Math.min(QUESTS[+m[1]-1].steps.length-1,+m[2]-1))});
  else if(location.hash==='#map')go({v:'map'});
  else go({v:'map'});
}
})();
