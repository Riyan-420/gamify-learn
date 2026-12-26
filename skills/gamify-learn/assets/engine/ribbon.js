/* The metal ribbon: a real mesh, folded and lit in WebGL2, ported from R-Cleanup (silk.js, look "metal"). It is the progress line in the header and the
   light behind the map. It moves when something happens (next step, right answer, the cursor near it) and comes to rest after about three seconds. */
// Motion runs at the refresh rate of the screen. If the picture is what holds a PC back, the picture gets lighter, never the rhythm.
const Pace = (() => {
  const PX = [2.0e6, 1.4e6, .95e6, .65e6, .65e6]; let best = 0, buf = [], level = 0, odd = 0, bad = 0, warm = 0, good = 0, was = 0, hold = 0;
  const to = n => { level = n; bad = good = 0; document.documentElement.classList.toggle('lean', level > 1); };
  return {
    get level() { return level; }, get best() { return best; }, get pixels() { return PX[level]; },
    skip: () => level === 4 && best < 12 && !!(odd ^= 1),                         // the last step: every second refresh, which is still even
    tick(gap) {
      if (gap > 120 || gap < 2) return; buf.push(gap); if (buf.length < 45) return; const s = buf.sort((a, b) => a - b), mean = s.reduce((a, b) => a + b) / 45; buf = [];
      if (!best || s[9] < best) best = s[9]; if (!warm++) return;                   // the first moments are for loading
      const slow = level === 4 ? s[22] > 40 : s.filter(g => g > best * 1.6).length > 11 || s[22] > 19, t = performance.now();
      if (!slow) { bad = 0; if (level && ++good > 40) { was = 0; to(level - 1); } return; }      // it was only busy for a while
      good = 0; if (t < hold || ++bad < 4) return;
      if (was && mean > was * .85) { was = 0; hold = t + 60000; return to(Math.max(0, level - 1)); }      // lighter did not help, so something else is slow: give the picture back
      if (level < 4) { was = mean; to(level + 1); }
    },
    reset() { best = 0; buf = []; bad = warm = 0; }
  };
})();
const Ribbon = (() => {
  const N = 480, NV = 26, SHEETS = 3, INK = [[.010, .30, .95], [.030, .16, 1.0], [.42, .070, 1.0]], ORD = [2, 1, 2];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let cv, gl, W = 1, H = 1, S = 1, P = [], width = 9, raf = 0, last = 0, time = 3, quiet = 0, mode = 'off', slot = null, calm = false;
  let mx = -9999, my = -9999, vel = 0, flow = 0, flowAt = 0, to = 1, at = 1, base = .8, tw = .02, speed = 0, lv = 0, levels = 1, heat = 0;
  const T = new Float32Array(N), T2 = new Float32Array(N), pts = new Float32Array(N * 4), prog = {}, U = {}, tx = {}; let fb, ms, rb;
  const PAL = `uniform vec3 ink[3];uniform vec3 ord;
vec3 inkAt(float x){x=fract(x)*3.;float a=floor(x),f=smoothstep(.22,.78,x-a);int i=int(ord[int(a)]),j=int(ord[int(mod(a+1.,3.))]);
  return mix(ink[i],ink[j],f)*(1.-.45*sin(f*3.14159)*step(.5,abs(float(i-j))));}
`;                                  // the join dips darker, so colours never go muddy
  const SHEET_V = `#version 300 es
precision highp float;uniform sampler2D P;uniform vec2 res;uniform float t,wid,S,line,tw;out float s,vv,dns,e,b,sh,th;out vec2 nn;out float lw;
vec4 at(int i){return texelFetch(P,ivec2(clamp(i,0,${N - 1}),0),0);}
float tip(float s){return smoothstep(0.,tw,s)*smoothstep(1.,1.-tw,s);}                      // the ribbon has no cut ends: it thins out and fades, in every shape and between them
void main(){int k=gl_VertexID>>1,sd=gl_VertexID&1;sh=float(gl_InstanceID/${NV});float strip=float(gl_InstanceID%${NV});
 if(line>.5){sh=0.;strip=${NV - 1}.;}
 float v=line>.5?1.:(strip+float(sd))/${NV}.;vv=v;s=float(k)/${N - 1}.;vec4 c=at(k);vec2 d=normalize(at(k+2).xy-at(k-2).xy);vec2 n=vec2(-d.y,d.x);e=c.w;b=c.z;
 lw=0.;float a=1.15*sin(s*19.+t*.34+sh*2.1)+.45*sin(s*43.-t*.21+sh*1.3)+e*.5*sin(s*90.-t*3.);
 float turn=texelFetch(P,ivec2(clamp(k,0,479),1),0).x;
 float open=smoothstep(.35,2.1,length(at(k+10).xy-at(k-10).xy)/wid);b*=mix(.25,1.,open);          // where the ribbon crowds together on its way to another shape, it goes thin and quiet
 float W=wid*turn*mix(.12,1.,tip(s))*mix(.22,1.,open)*mix(1.9+.7*sin(s*9.+sh),1.,b)*(1.+.42*e)*(1.+.20*sh);
 float q=v*5.2+a*1.3+t*.26+sh*1.7,g=.5+.5*sin(a);
 float off=(v-.5)*cos(a)*1.55+.33*sin(q)*g;float dv=1.55*cos(a)+.33*5.2*cos(q)*g;
 dns=1./(abs(dv)+.11);th=atan(dv,1.4);nn=n;
 vec2 p=c.xy+n*off*W;if(line>.5){lw=float(sd)*2.-1.;p+=n*lw*(2.4+1.6*e)*S;}
 gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,clamp(sin(a+v*2.)*.3+sh*.05,-.9,.9),1.);}`;
  const SHEET_F = `#version 300 es
precision highp float;in float s,vv,dns,e,b,sh,th;in vec2 nn;in float lw;uniform float t,line,base,flow,flowAt,tw,fill;${PAL}out vec4 o;
float tip(float s){return smoothstep(0.,tw,s)*smoothstep(1.,1.-tw,s);}
float h(float x){return fract(sin(x*127.1)*43758.5);}float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}
void main(){float dens=clamp(dns,0.,9.1),v=clamp(vv,0.,1.);float pulse=flow*exp(-pow((s-flowAt)*15.,2.));float en=e+pulse*1.3;
 vec3 c=inkAt(s*1.15+v*.16+sh*.21+t*.008);float soft=tip(s);soft*=soft;float lit=mix(.13,1.,smoothstep(fill+.008,fill-.008,s)),hot=exp(-pow((s-fill)*70.,2.))*step(fill,.999);en+=hot*.9;float body=mix(.24,1.,b)*soft;
 if(line>.5){o=vec4(mix(c,vec3(.80,.90,1.),.62)*(base*.95+en*1.9)*mix(.35,1.,b)*soft*exp(-lw*lw*4.5)*1.25*lit,1.);return;}
 float edge=smoothstep(0.,.10,v)*smoothstep(1.,.93,v)*.75+.25;
 { // folded liquid metal: bands of light slide over a solid surface
  float r=th*2.1+v*3.3+s*13.+t*.10+n1(s*30.+v*4.)*1.1;float band=pow(.5+.5*sin(r*2.),3.),hi=pow(max(0.,sin(r*2.+.7)),26.);
  vec3 m=c*(.10+.62*band)+inkAt(s*1.15+.36+band*.2)*.32*pow(.5+.5*cos(r*3.1),4.)+vec3(.90,.84,1.)*hi*.75;
  o=vec4(m*(base*.8+en*1.35)*body*lit,.97*edge*mix(.55,1.,b)*soft);}}`;
  const QUAD = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
  /* the ground is exactly black: bloom fades to zero and the dither only touches lit pixels */
  const SCREEN = `#version 300 es
precision highp float;uniform sampler2D L;uniform vec2 res;uniform float lv,t,gain;out vec4 o;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec4 w4(float v){vec4 n=vec4(1.,2.,3.,4.)-v;vec4 s=n*n*n;float x=s.x,y=s.y-4.*s.x,z=s.z-4.*s.y+6.*s.x,w=6.-x-y-z;return vec4(x,y,z,w)/6.;}
vec3 soft(vec2 uv,float l){vec2 sz=max(vec2(1.),floor(res/exp2(l))),q=uv*sz-.5,f=fract(q);q-=f;vec4 x=w4(f.x),y=w4(f.y);vec4 c=q.xxyy+vec2(-.5,1.5).xyxy,s=vec4(x.xz+x.yw,y.xz+y.yw),k=(c+vec4(x.yw,y.yw)/s)/sz.xxyy;
 float a=s.x/(s.x+s.y),b=s.z/(s.z+s.w);return mix(mix(textureLod(L,k.yw,l).rgb,textureLod(L,k.xw,l).rgb,a),mix(textureLod(L,k.yz,l).rgb,textureLod(L,k.xz,l).rgb,a),b);}
void main(){vec2 q=gl_FragCoord.xy,uv=q/res;vec3 c=textureLod(L,uv,0.).rgb+(soft(uv,2.)*.10+soft(uv,4.)*.15+soft(uv,min(lv,6.))*.20)*gain;
 c=max(vec3(0.),1.-exp(-c*1.42)-.004);float l=max(c.r,max(c.g,c.b));o=vec4(c+(h21(q+fract(t))-.5)*.012*min(1.,l*12.),1.);}`;
  function make(vs, fs) {
    const p = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
    return [p, u];
  }
  function init(canvas) {
    cv = canvas; gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) { gl = null; return false; }
    try { [prog.sheet, U.sheet] = make(SHEET_V, SHEET_F); [prog.screen, U.screen] = make(QUAD, SCREEN); } catch (e) { console.warn('ribbon off:', e.message); gl = null; return false; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    tx.p = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx.p); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, N, 2);
    fb = gl.createFramebuffer(); ms = gl.createFramebuffer(); rb = gl.createRenderbuffer();
    cv.addEventListener('webglcontextlost', () => { gl = null; cv.hidden = true; document.body.classList.add('nogl'); });
    addEventListener('resize', place); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    addEventListener('pointermove', e => { if (mode === 'line' && e.clientY > H + 40 && my > H + 40) return void (my = e.clientY); vel = Math.max(vel, Math.hypot(e.clientX - mx, e.clientY - my) * 60); mx = e.clientX; my = e.clientY; wake(); }, { passive: true });
    return true;
  }
  function buffers() {
    lv = Pace.level; S = Math.min(devicePixelRatio || 1, Math.sqrt(Pace.pixels / (W * H))); cv.width = Math.max(1, Math.round(W * S)); cv.height = Math.max(1, Math.round(H * S));
    gl.deleteTexture(tx.l); tx.l = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.l);
    levels = Math.floor(Math.log2(Math.max(cv.width, cv.height))) + 1; gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, cv.width, cv.height);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx.l, 0);
    const all = [...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)], n = lv > 3 ? 0 : all.includes(4) ? 4 : all.at(-1) || 0;
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, cv.width, cv.height); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
  }
  function place() {
    if (!gl || mode === 'off') return; let raw = [];
    if (mode === 'line') {
      const r = slot && slot.getBoundingClientRect(); if (!r || !r.width) return; const hud = document.getElementById('hud').offsetHeight;
      W = innerWidth; H = hud + 26; width = Math.min(9, r.height * .17); base = 1.05; tw = .012; const cy = r.top + r.height / 2, amp = Math.min(5, r.height * .1), waves = Math.max(1.5, r.width / 260);
      for (let i = 0; i < N; i++) { const u = i / (N - 1); raw.push([r.left + u * r.width, cy + Math.sin(u * waves * 6.283) * amp * Math.sin(Math.min(1, u * 8, (1 - u) * 8) * 1.57), 1]); }
    } else {
      W = innerWidth; H = innerHeight; const tall = H > W; width = Math.min(W, H) * (tall ? .10 : .085); base = .80; tw = .12; const a = [];
      const bez = (p, q, r, s, n) => { for (let i = 0; i < n; i++) { const t = i / n, u = 1 - t; a.push([0, 1].map(k => (u * u * u * p[k] + 3 * u * u * t * q[k] + 3 * u * t * t * r[k] + t * t * t * s[k]) * (k ? H : W))); } };
      if (tall) { bez([-.3, .30], [.2, .42], [.9, .30], [.95, .14], 160); bez([.95, .14], [1, .0], [.5, -.04], [.55, .13], 120); bez([.55, .13], [.6, .32], [1.1, .34], [1.4, .2], 160); }
      else { bez([-.18, 1.02], [.12, .98], [.20, .52], [.36, .66], 160); bez([.36, .66], [.54, .82], [.62, .16], [.82, .12], 170); bez([.82, .12], [1.03, .09], [1.0, .50], [.86, .46], 110); bez([.86, .46], [.70, .41], [.86, .02], [1.22, -.02], 150); }
      const len = [0]; for (let i = 1; i < a.length; i++) len.push(len[i - 1] + Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]));
      for (let i = 0, j = 1; i < N; i++) { const w = i / (N - 1) * len.at(-1); while (j < len.length - 1 && len[j] < w) j++; const f = (w - len[j - 1]) / (len[j] - len[j - 1] || 1); raw.push([a[j - 1][0] + (a[j][0] - a[j - 1][0]) * f, a[j - 1][1] + (a[j][1] - a[j - 1][1]) * f, 1]); }
    }
    cv.style.width = W + 'px'; cv.style.height = H + 'px'; P = raw; Pace.reset(); buffers();
    const row = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const d = (p, q) => Math.atan2(P[Math.min(N - 1, Math.max(0, q))][1] - P[Math.min(N - 1, Math.max(0, p))][1], P[Math.min(N - 1, Math.max(0, q))][0] - P[Math.min(N - 1, Math.max(0, p))][0]); let t = Math.abs(d(i + 4, i + 16) - d(i - 16, i - 4)); if (t > Math.PI) t = 2 * Math.PI - t; row[i * 4] = mode === 'line' ? 1 : 1 - .6 * Math.min(1, Math.max(0, (t - .5) / 1.3)); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tx.p); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 1, N, 1, gl.RGBA, gl.FLOAT, row); gl.activeTexture(gl.TEXTURE0); wake();
  }
  function step(dt) {
    let top = 0; const reach = mode === 'line' ? 46 : Math.max(70, width * 2.4), push = .35 + Math.min(1, vel / 900) * .65;
    for (let i = 0; i < N; i++) { const dx = P[i][0] - mx, dy = P[i][1] - my, q = Math.exp(-(dx * dx + dy * dy) / (reach * reach)); if (q > .01) T[i] += (1 - T[i]) * q * push * 7 * dt; }
    heat += dt * 700; const runs = Math.min(24, heat | 0); heat -= runs; for (let k = 0; k < runs; k++) { for (let i = 0; i < N; i++) T2[i] = T[i] + .42 * ((T[i - 1] ?? T[i]) - 2 * T[i] + (T[i + 1] ?? T[i])); T.set(T2); }
    for (let i = 0; i < N; i++) { T[i] *= 1 - Math.min(.9, 1.1 * dt); if (T[i] > top) top = T[i]; }
    vel *= 1 - Math.min(1, 5 * dt); at += (to - at) * Math.min(1, dt * 4.5); if (flow > 0) { flowAt += dt * (mode === 'line' ? 1.1 : .55); if (flowAt > 1.12) flow = 0; }
    return top;
  }
  function draw() {
    for (let i = 0; i < N; i++) { pts[i * 4] = P[i][0] * S; pts[i * 4 + 1] = P[i][1] * S; pts[i * 4 + 2] = 1; pts[i * 4 + 3] = T[i]; }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tx.p); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, 1, gl.RGBA, gl.FLOAT, pts); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    let u = U.sheet; gl.useProgram(prog.sheet); gl.disableVertexAttribArray(0); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(u.P, 1); gl.uniform2f(u.res, cv.width, cv.height); for (const [k, v] of Object.entries({ t: time, wid: width * S * 1.25, S: mode === 'line' ? S * .5 : S, base, flow, flowAt, tw, fill: mode === 'line' ? at : 2 })) gl.uniform1f(u[k], v);
    gl.uniform3fv(u.ink, INK.flat()); gl.uniform3fv(u.ord, ORD);
    gl.uniform1f(u.line, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, N * 2, NV * SHEETS); gl.blendFunc(gl.ONE, gl.ONE); gl.uniform1f(u.line, 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, N * 2, 1);
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.blitFramebuffer(0, 0, cv.width, cv.height, 0, 0, cv.width, cv.height, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, tx.l); gl.generateMipmap(gl.TEXTURE_2D);
    u = U.screen; gl.useProgram(prog.screen); gl.enableVertexAttribArray(0); gl.uniform1i(u.L, 0); gl.uniform2f(u.res, cv.width, cv.height); gl.uniform1f(u.lv, levels - 2); gl.uniform1f(u.t, time); gl.uniform1f(u.gain, mode === 'line' ? .55 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function frame(now) {
    raf = 0; if (document.hidden || mode === 'off' || !gl) return; if (Pace.skip()) { raf = requestAnimationFrame(frame); return; }
    const gap = last ? now - last : 0, dt = gap > 0 ? Math.min(.05, gap / 1000) : .008; last = now; if (gap) Pace.tick(gap); if (Pace.level !== lv) buffers();
    const off = still.matches || calm, top = step(dt); if (off) at = to; quiet = top > .02 || flow > 0 || Math.abs(to - at) > .002 ? 0 : quiet + dt;
    const ease = off ? 0 : Math.max(0, Math.min(1, (3 - quiet) / 1.8)); speed += (ease - speed) * Math.min(1, dt * 5); time += dt * speed; draw();
    if (!off && (ease > 0 || quiet === 0)) raf = requestAnimationFrame(frame);
  }
  function wake() { quiet = 0; if (gl && P.length && !raf && !document.hidden && mode !== 'off') { last = 0; raf = requestAnimationFrame(frame); } }
  return {
    init, wake, place, get on() { return !!gl; }, get resting() { return !raf; }, calm(b) { calm = b; wake(); },
    mode(m, el) { slot = el || null; const same = m === mode; mode = m; if (cv) cv.hidden = m === 'off' || !gl; if (!same || m === 'line') { P = []; if (!same) T.fill(0); place(); } },
    fill(p) { to = p; if (still.matches || calm) at = p; wake(); },
    pulse(k = 1) { if (still.matches || calm) return; flow = k; flowAt = -.05; wake(); },
  };
})();
