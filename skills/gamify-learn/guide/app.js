// Page behaviour for every guide. The lecture's own figure script supplies FIG, HERO and figInit.
(()=>{const R=document.documentElement,$$=(s,r=document)=>[...r.querySelectorAll(s)],calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches,Q=new URLSearchParams(location.search),METRO=document.body.classList.contains('l-metro');
const theme=t=>{R.dataset.theme=t;$$('.mode').forEach(b=>{b.lastElementChild.textContent=t==='dark'?'Light':'Dark';b.setAttribute('aria-label','Switch to '+(t==='dark'?'light':'dark')+' mode')})};
theme(Q.get('theme')||window.__theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));$$('.mode').forEach(b=>b.onclick=()=>theme(R.dataset.theme==='dark'?'light':'dark'));
$$('.figx').forEach(g=>g.innerHTML=FIG[g.dataset.fig]());$$('.obj').forEach(g=>g.innerHTML=(typeof HERO==='function'?HERO:FK.hero)());
const key=(e,fn)=>{e.addEventListener('click',fn);e.addEventListener('keydown',v=>{if(e.tagName!=='BUTTON'&&(v.key==='Enter'||v.key===' ')){v.preventDefault();fn()}})};
figInit($$,key);
// practice: one try per question, then the reason
const qs=$$('.mcq');const score=()=>{const d=qs.filter(q=>q.dataset.r),k=d.filter(q=>q.dataset.r==='1').length;$$('.sc').forEach(s=>{s.firstElementChild.textContent=!d.length?`${qs.length} questions. Pick an answer to check it.`:`${k} right out of ${d.length} answered`+(d.length<qs.length?`, ${qs.length-d.length} left`:'');s.lastElementChild.hidden=!d.length})};
qs.forEach(q=>$$('.ops button',q).forEach((b,i)=>b.onclick=()=>{const ok=+q.dataset.ok;q.dataset.r=i===ok?'1':'0';$$('.ops button',q).forEach((x,j)=>{x.disabled=true;if(j===ok)x.className='ok';else if(j===i)x.className='no'});const w=$$('.why',q)[0];$$('b',w)[0].textContent=i===ok?'Correct. ':`The answer is ${'ABCD'[ok]}. `;w.hidden=false;score()}));
$$('.sc button').forEach(b=>b.onclick=()=>{qs.forEach(q=>{delete q.dataset.r;$$('.why',q)[0].hidden=true;$$('.ops button',q).forEach(x=>{x.disabled=false;x.className=''})});score();document.getElementById('pr').scrollIntoView({behavior:'instant'})});score();
const secs=$$('section[id]'),lns=$$('.ln'),bar=$$('.bar nav')[0],links=$$('.bar nav a');let tick=0,FS=null;
const prog=()=>{tick=0;const H=innerHeight,m=R.scrollHeight-H;R.style.setProperty('--p',(m>0?scrollY/m:0).toFixed(4));let at=secs[0];secs.forEach(s=>{if(s.getBoundingClientRect().top<H*.3)at=s});if(m-scrollY<2&&m>0)at=secs[secs.length-1];if(FS)at=FS.closest('section');
 if(R.dataset.at!==at.id){R.dataset.at=at.id;links.forEach(a=>{const on=a.getAttribute('href')==='#'+at.id;on?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current');if(on&&bar.scrollWidth>bar.clientWidth)bar.scrollTo({left:a.offsetLeft-bar.offsetLeft-bar.clientWidth/2+a.offsetWidth/2,behavior:calm()?'auto':'smooth'})})}
 lns.forEach(l=>{const t=l.getBoundingClientRect().top;l.style.setProperty('--g',Math.max(0,Math.min(1,(H*1.02-t)/(H*.16))).toFixed(3));l.classList.toggle('hit',t<H*.72)});
 secs.forEach((s,k)=>{const r=s.getBoundingClientRect();s.style.setProperty('--s',Math.max(0,Math.min(1,(H*.72-r.top)/r.height)).toFixed(4));s.classList.toggle('in-view',r.top<H*.62);links[k]&&links[k].classList.toggle('done',r.bottom<H*.5)})};
addEventListener('scroll',()=>{tick=tick||requestAnimationFrame(prog)},{passive:true});addEventListener('resize',prog);prog();
// typeset maths: if a formula is wider than its box, its font size goes down, so it keeps its shape
const fit=b=>{const k=b.querySelector('.katex-display>.katex');if(!k)return;k.style.fontSize='';const h=k.querySelector('.katex-html'),w=Math.max(h.scrollWidth,[...h.children].reduce((a,x)=>a+x.getBoundingClientRect().width,0)),av=b.clientWidth,f=parseFloat(getComputedStyle(k).fontSize);if(av>0&&w>av)k.style.fontSize=Math.max(13,f*av/w*.985)+'px'};
$$('.katex-display').forEach(k=>{if(!k.closest('.fm,.dm')){const d=document.createElement('div');d.className='dm';k.replaceWith(d);d.append(k)}});
const MB=$$('.fm,.dm').filter(b=>b.querySelector('.katex-display')),fitAll=()=>MB.forEach(fit);if(MB.length)document.fonts.ready.then(()=>{fitAll();const ro=new ResizeObserver(fitAll);$$('.tx').forEach(t=>ro.observe(t));$$('details').forEach(d=>d.addEventListener('toggle',fitAll))});
// full screen figure: the text moves aside, the topic bar still switches figures
const vt=(st,fn)=>{if(!document.startViewTransition||calm()||!st)return fn();const tx=st.parentElement.querySelector('.tx'),L=[st,tx,bar.parentElement];['fig','txt','bar'].forEach((n,i)=>L[i].style.viewTransitionName=n);const t=document.startViewTransition(fn),end=()=>L.forEach(e=>e.style.viewTransitionName='');t.finished.then(end,end)};
const lab=(st,on)=>{const b=st.querySelector('.fsb');b.lastElementChild.textContent=on?'Back to the text':'Full screen';b.setAttribute('aria-pressed',on)};
const setFull=st=>{if(FS){FS.classList.remove('fs');FS.parentElement.style.minHeight='';lab(FS,false)}FS=st;R.classList.toggle('full',!!st);if(st){const p=st.parentElement;p.style.minHeight=p.offsetHeight+'px';st.classList.add('fs');lab(st,true)}};
const full=(on,st)=>{const was=FS,y=scrollY;vt(on?st:was,()=>{setFull(on?st:null);scrollTo({top:y,behavior:'instant'});prog();(on?st:was).querySelector('.fsb').focus({preventScroll:true})})};
$$('.fsb').forEach(b=>b.onclick=()=>FS?full(false):full(true,b.closest('.stage')));addEventListener('keydown',e=>{if(e.key==='Escape'&&FS)full(false)});
const glide=e=>e&&e.scrollIntoView({behavior:calm()?'auto':'smooth',block:'start'});
// hide the figure; the block being read stays in place
const dock=(v,quiet)=>{const s=document.getElementById(R.dataset.at),y=s?s.getBoundingClientRect().top:0,mid=!quiet&&s?$$('.c',s).find(c=>c.getBoundingClientRect().bottom>90):null,my=mid?mid.getBoundingClientRect().top:0;if(v===R.classList.contains('shut'))return;R.classList.toggle('shut',v);if(quiet)return prog();
 scrollBy({top:mid&&y<0?mid.getBoundingClientRect().top-my:s.getBoundingClientRect().top-y,behavior:'instant'});const d=(v?48:-48)*(METRO?-1:1);if(!calm())$$('.tx',s).forEach(e=>e.animate([{transform:`translateX(${d}px)`},{transform:'none'}],{duration:320,easing:'cubic-bezier(.2,.8,.2,1)'}));
 (v?$$('.mark')[0]:$$('.tuck',s)[0])?.focus({preventScroll:true});prog()};
$$('.tuck').forEach(b=>b.onclick=()=>dock(true));$$('.mark').forEach(b=>b.onclick=()=>dock(false));if(Q.get('shut'))dock(true,true);
$$('a[href^="#"]').forEach(a=>a.addEventListener('click',v=>{v.preventDefault();const e=document.querySelector(a.getAttribute('href'));if(!FS)return glide(e);const st=e.querySelector('.stage');setFull(null);e.scrollIntoView({behavior:'instant'});if(st)setFull(st);prog()}));
})();
