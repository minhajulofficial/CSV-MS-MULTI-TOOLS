import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */

// Creative Studio: WebGL2 shader backgrounds. Every preset is periodic in
// time, so an exported video of one "loop length" repeats seamlessly.
const HEAD = `#version 300 es
precision highp float;
uniform vec2 u_res; uniform float u_a; uniform vec2 u_cs;
uniform vec3 u_c0,u_c1,u_c2,u_c3; uniform float u_scale,u_seed,u_grain;
out vec4 o;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21)+u_seed*.0137);p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){return vec2(h21(p),h21(p+19.19));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.03+17.1;a*=.5;}return v;}
vec3 grad4(float t){t=clamp(t,0.,1.)*3.;return t<1.?mix(u_c0,u_c1,t):t<2.?mix(u_c1,u_c2,t-1.):mix(u_c2,u_c3,t-2.);}
`;
const MAIN = `
void main(){vec2 uv=gl_FragCoord.xy/u_res;vec2 p=(gl_FragCoord.xy-.5*u_res)/min(u_res.x,u_res.y)*u_scale;
vec3 col=fx(uv,p);col+=(h21(gl_FragCoord.xy+fract(u_a))-.5)*u_grain;o=vec4(clamp(col,0.,1.),1);}`;

const P = {
  liquid: { name: 'Liquid Gradient', colors: ['#0b1026', '#3a1c71', '#d76d77', '#ffaf7b'], src: `vec3 fx(vec2 uv,vec2 p){vec2 q=p+.6*vec2(fbm(p+u_cs),fbm(p+3.1-u_cs));return grad4(fbm(q*1.3+u_cs*.5)*1.25-.1);}` },
  plasma: { name: 'Plasma', colors: ['#120078', '#9d0191', '#fd3a69', '#fecd1a'], src: `vec3 fx(vec2 uv,vec2 p){float v=sin(p.x*3.+u_a)+sin(p.y*3.-u_a)+sin((p.x+p.y)*2.+u_a*2.)+sin(length(p)*4.-u_a);return grad4(v*.125+.5);}` },
  aurora: { name: 'Aurora', colors: ['#020814', '#19e3b1', '#4f8cff', '#b14fff'], src: `vec3 fx(vec2 uv,vec2 p){vec3 c=u_c0;for(int i=0;i<3;i++){float fi=float(i);float w=.55+.12*sin(p.x*(1.5+fi)+u_a+fi*2.)+.12*fbm(vec2(p.x*2.+fi*3.,fi)+u_cs);float d=abs(uv.y-w+fi*.08);vec3 cc=i==0?u_c1:i==1?u_c2:u_c3;c+=cc*exp(-d*14.)*.8*smoothstep(0.,.4,uv.y);}return c;}` },
  silk: { name: 'Silk Waves', colors: ['#1a1a2e', '#16213e', '#0f3460', '#e94560'], src: `vec3 fx(vec2 uv,vec2 p){float v=0.;for(int i=0;i<5;i++){float fi=float(i);v+=sin(p.x*2.+fi*.7+sin(p.y*1.5+u_a+fi)*1.2)*.2;}float l=smoothstep(-1.,1.,v+p.y*.6);return grad4(l)+pow(abs(sin(v*6.)),20.)*.12;}` },
  marble: { name: 'Marble', colors: ['#f5f0e8', '#d8cfc4', '#8c7b6b', '#2b2420'], src: `vec3 fx(vec2 uv,vec2 p){float n=fbm(p*1.5+u_cs*.4);return grad4(.5+.5*sin(p.x*4.+n*9.));}` },
  voronoi: { name: 'Voronoi Cells', colors: ['#0d1b2a', '#1b263b', '#415a77', '#e0e1dd'], src: `vec3 fx(vec2 uv,vec2 p){p*=3.;vec2 i=floor(p),f=fract(p);float f1=9.,f2=9.;vec2 id;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 h=h22(i+g);vec2 o=.5+.4*sin(u_a+6.2831*h);float d=length(g+o-f);if(d<f1){f2=f1;f1=d;id=i+g;}else if(d<f2)f2=d;}return grad4(h21(id))*(.55+.45*smoothstep(0.,.08,f2-f1));}` },
  kaleido: { name: 'Kaleidoscope', colors: ['#03071e', '#6a040f', '#dc2f02', '#ffba08'], src: `vec3 fx(vec2 uv,vec2 p){float a=atan(p.y,p.x),r=length(p),n=6.;a=mod(a,6.2832/n);a=abs(a-3.1416/n);vec2 q=r*vec2(cos(a),sin(a));return grad4(fbm(q*3.+u_cs)*1.3-.15+.1*sin(r*10.-u_a));}` },
  metaballs: { name: 'Metaballs', colors: ['#0f0c29', '#302b63', '#24c6dc', '#ff6ec7'], src: `vec3 fx(vec2 uv,vec2 p){float f=0.;for(int i=0;i<6;i++){float fi=float(i);vec2 c=.55*vec2(sin(u_a*float(1+i%3)+fi*1.7),cos(u_a*float(1+(i+1)%2)+fi*2.3));f+=.045/dot(p-c,p-c);}return mix(u_c0,grad4(fract(f*.12)+.15),smoothstep(.9,1.05,f));}` },
  stripes: { name: 'Warped Stripes', colors: ['#264653', '#2a9d8f', '#e9c46a', '#e76f51'], src: `vec3 fx(vec2 uv,vec2 p){float n=fbm(p+u_cs*.5);float k=mod(floor((p.x+p.y)*2.+n*2.5),4.);return k<1.?u_c0:k<2.?u_c1:k<3.?u_c2:u_c3;}` },
  sunburst: { name: 'Sunburst', colors: ['#ff9f1c', '#ffbf69', '#fff3b0', '#ffffff'], src: `vec3 fx(vec2 uv,vec2 p){float a=atan(p.y,p.x);float v=step(.5,fract(a/6.2832*16.+u_a/6.2832));return mix(u_c0,u_c1,v)*(1.-length(p)*.25)+u_c2*exp(-length(p)*3.);}` },
  tunnel: { name: 'Grid Tunnel', colors: ['#05010f', '#ff00e6', '#00e5ff', '#ffffff'], src: `vec3 fx(vec2 uv,vec2 p){vec2 q=vec2(atan(p.y,p.x)/6.2832*8.,.3/max(length(p),.01)+u_a/6.2832*2.);vec2 g=abs(fract(q)-.5);float l=smoothstep(.42,.5,max(g.x,g.y));return mix(u_c0,mix(u_c1,u_c2,uv.y),l)*smoothstep(0.,.5,length(p));}` },
  halftone: { name: 'Halftone Flow', colors: ['#f4efe6', '#111111', '#e63946', '#1d3557'], src: `vec3 fx(vec2 uv,vec2 p){float s=24.;vec2 g=fract(p*s)-.5;vec2 c=floor(p*s)/s;float n=fbm(c*2.+u_cs);return mix(u_c0,grad4(n+.2),step(length(g),n*.7));}` },
  holo: { name: 'Holographic Foil', colors: ['#c0c0ff', '#ffc0e0', '#c0fff0', '#ffffc0'], src: `vec3 fx(vec2 uv,vec2 p){float n=fbm(p*2.+u_cs);vec3 c=.5+.5*cos(6.2831*(n*2.+uv.x+vec3(0,.33,.67)));return mix(c,grad4(n),.4);}` },
  smoke: { name: 'Ink Smoke', colors: ['#050505', '#ff4d6d', '#7b2cbf', '#ffd6a5'], src: `vec3 fx(vec2 uv,vec2 p){vec2 q=vec2(fbm(p+u_cs),fbm(p+5.2+u_cs));vec2 r=vec2(fbm(p+4.*q+1.7),fbm(p+4.*q+9.2));float f=fbm(p+4.*r);vec3 c=mix(u_c0,u_c1,clamp(f*f*4.,0.,1.));c=mix(c,u_c2,clamp(length(q),0.,1.)*.6);return mix(c,u_c3,clamp(r.x*r.x,0.,1.)*.5);}` },
  orbs: { name: 'Gradient Orbs', colors: ['#0b0b12', '#ff5f6d', '#ffc371', '#4f8cff'], src: `vec3 fx(vec2 uv,vec2 p){vec3 c=u_c0;for(int i=0;i<4;i++){float fi=float(i);vec2 m=.45*vec2(cos(u_a+fi*1.57),sin(u_a*float(1+i%2)+fi));vec3 cc=i==0?u_c1:i==1?u_c2:i==2?u_c3:u_c1;c=mix(c,cc,exp(-dot(p-m,p-m)*3.5)*.85);}return c;}` },
};

export function mount(root) {
  root.innerHTML = `<div class="split"><div class="card col ctrls">
    <label>Preset<select data-k="preset">${Object.entries(P).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select></label>
    <div class="row cols">${[0, 1, 2, 3].map((i) => `<input type="color" data-k="c${i}">`).join('')}</div>
    ${U.range('loop', 'Loop length (s)', 3, 30, 1, 8)}${U.range('scale', 'Scale', 0.3, 4, 0.05, 1.5)}${U.range('grain', 'Grain', 0, 0.25, 0.005, 0.03)}
    <div class="row"><label style="flex:1">Seed<input type="number" data-k="seed" value="1"></label><button class="sec" data-a="rnd">🎲</button><label class="chk"><input type="checkbox" data-k="pause"> Pause</label></div>
    <label>Output size<select data-k="size"><option value="1920x1080">1920×1080 (FHD)</option><option value="3840x2160">3840×2160 (4K)</option><option value="1080x1920">1080×1920 (vertical)</option><option value="2160x3840">2160×3840 (vertical 4K)</option><option value="2000x2000">2000×2000</option><option value="6000x4000">6000×4000 (still only)</option></select></label>
    <div class="row"><button data-a="png">PNG still</button><button data-a="jpg" class="sec">JPG still</button></div>
    <div class="row"><label>FPS<select data-k="fps"><option>30</option><option>60</option><option>25</option></select></label><button data-a="vid">● Record seamless loop</button></div>
    <div class="progress"><div></div></div><div class="small muted st">Videos are recorded in real time (one loop length) — keep this tab visible while it records.</div>
  </div><div class="preview" style="padding:0;overflow:hidden"><canvas style="width:100%;height:auto;display:block;max-height:none"></canvas></div></div>`;
  const ctr = U.$('.ctrls', root); U.bindShow(ctr);
  const cv = U.$('canvas', root);
  const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  if (!gl) { U.$('.preview', root).innerHTML = '<span class="bad">WebGL2 is not available in this browser.</span>'; return undefined; }
  const vs = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}';
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const progs = {};
  const compile = (key) => {
    if (progs[key]) return progs[key];
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, HEAD + P[key].src + MAIN)); gl.linkProgram(pr);
    const U2 = {}; ['u_res', 'u_a', 'u_cs', 'u_c0', 'u_c1', 'u_c2', 'u_c3', 'u_scale', 'u_seed', 'u_grain'].forEach((n) => { U2[n] = gl.getUniformLocation(pr, n); });
    progs[key] = { pr, U: U2, a: gl.getAttribLocation(pr, 'a') }; return progs[key];
  };
  const setPreset = () => { const p = P[U.vals(ctr).preset]; p.colors.forEach((c, i) => { U.$(`[data-k="c${i}"]`, ctr).value = c; }); };
  setPreset();
  const draw = (phase) => {
    const v = U.vals(ctr); const pg = compile(v.preset); const a = phase * Math.PI * 2;
    gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(pg.pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(pg.a); gl.vertexAttribPointer(pg.a, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(pg.U.u_res, cv.width, cv.height); gl.uniform1f(pg.U.u_a, a); gl.uniform2f(pg.U.u_cs, Math.cos(a), Math.sin(a));
    [0, 1, 2, 3].forEach((i) => gl.uniform3fv(pg.U[`u_c${i}`], U.rgb(v[`c${i}`]).map((x) => x / 255)));
    gl.uniform1f(pg.U.u_scale, v.scale); gl.uniform1f(pg.U.u_seed, v.seed); gl.uniform1f(pg.U.u_grain, v.grain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const size = () => U.vals(ctr).size.split('x').map(Number);
  const previewSize = () => { const [w, h] = size(); const s = Math.min(1, 1100 / Math.max(w, h)); cv.width = Math.round(w * s); cv.height = Math.round(h * s); };
  previewSize();
  let raf = 0; let recording = false; const t0 = performance.now(); let paused = 0;
  const loop = () => { const v = U.vals(ctr); if (!recording) { if (!v.pause) paused = ((performance.now() - t0) / 1000 / v.loop) % 1; try { draw(paused); } catch (e) { U.$('.st', root).textContent = e.message; } } raf = requestAnimationFrame(loop); };
  loop();
  ctr.addEventListener('change', (e) => { if (e.target.dataset.k === 'preset') setPreset(); if (e.target.dataset.k === 'size') previewSize(); });
  U.$('[data-a="rnd"]', root).onclick = () => { U.$('[data-k="seed"]', ctr).value = Math.floor(Math.random() * 9999); };
  const still = async (type) => {
    const [w, h] = size(); recording = true; cv.width = w; cv.height = h; draw(paused);
    const blob = await U.canvasBlob(cv, type, 0.95); previewSize(); recording = false;
    U.download(blob, `creative_${U.vals(ctr).preset}_${w}x${h}.${type === 'image/png' ? 'png' : 'jpg'}`);
  };
  U.$('[data-a="png"]', root).onclick = () => still('image/png');
  U.$('[data-a="jpg"]', root).onclick = () => still('image/jpeg');
  U.$('[data-a="vid"]', root).onclick = async (e) => {
    const v = U.vals(ctr); let [w, h] = size(); if (w * h > 3840 * 2160) { w = 3840; h = 2160; }
    e.target.disabled = true; recording = true; cv.width = w; cv.height = h; const bar = U.$('.progress div', root);
    try {
      const r = await U.record(cv, { fps: +v.fps, dur: v.loop, draw: (t) => draw((t / v.loop) % 1), onProgress: (p) => { bar.style.width = `${p * 100}%`; } });
      U.download(r.blob, `creative_${v.preset}_loop_${w}x${h}.${r.ext}`); U.$('.st', root).textContent = `Saved ${r.ext.toUpperCase()} ✓ — it loops seamlessly.`;
    } catch (err) { U.$('.st', root).textContent = err.message; }
    recording = false; previewSize(); e.target.disabled = false; bar.style.width = '0';
  };
  return () => cancelAnimationFrame(raf);
}
