import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions, no-await-in-loop */

// ───────────────────────────────────────────────────────────────────────────
// Video Upscaler — GPU bicubic upscale + edge-aware denoise + adaptive
// sharpening + colour lift. Batch queue. WebCodecs (Mediabunny) conversion
// runs faster than real time and copies the original audio untouched;
// browsers without WebCodecs fall back to real-time recording.
// Output: MP4 (H.264) / MOV / WebM, 1080p · 1440p · 4K · 2×.
// ───────────────────────────────────────────────────────────────────────────
const FS = `#version 300 es
precision highp float;
uniform sampler2D u_t; uniform vec2 u_src; uniform float u_sharp,u_con,u_sat,u_dn,u_split; uniform int u_cmp;
in vec2 v; out vec4 o;
vec4 cubic(float x){float x2=x*x,x3=x2*x;vec4 w;w.x=-x3+3.*x2-3.*x+1.;w.y=3.*x3-6.*x2+4.;w.z=-3.*x3+3.*x2+3.*x+1.;w.w=x3;return w/6.;}
vec4 bicubic(vec2 uv){vec2 px=uv*u_src-.5;vec2 f=fract(px);px-=f;vec4 xc=cubic(f.x),yc=cubic(f.y);vec4 c=px.xxyy+vec2(-.5,1.5).xyxy;vec4 s=vec4(xc.xz+xc.yw,yc.xz+yc.yw);vec4 off=c+vec4(xc.yw,yc.yw)/s;off/=u_src.xxyy;
vec4 s0=texture(u_t,off.xz),s1=texture(u_t,off.yz),s2=texture(u_t,off.xw),s3=texture(u_t,off.yw);float sx=s.x/(s.x+s.y),sy=s.z/(s.z+s.w);return mix(mix(s3,s2,sx),mix(s1,s0,sx),sy);}
void main(){vec2 uv=vec2(v.x,1.-v.y);vec2 d=1./u_src;
 if(u_cmp==1&&v.x<u_split){o=texture(u_t,uv);return;}
 vec3 c=bicubic(uv).rgb;
 if(u_dn>0.){vec3 acc=c;float ws=1.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){if(i==0&&j==0)continue;vec3 n=texture(u_t,uv+vec2(i,j)*d).rgb;float w=exp(-dot(n-c,n-c)*120./u_dn);acc+=n*w;ws+=w;}c=mix(c,acc/ws,clamp(u_dn,0.,1.));}
 vec3 b=(bicubic(uv+vec2(d.x,0)).rgb+bicubic(uv-vec2(d.x,0)).rgb+bicubic(uv+vec2(0,d.y)).rgb+bicubic(uv-vec2(0,d.y)).rgb)*.25;
 vec3 diff=c-b;float edge=clamp(length(diff)*8.,0.,1.);vec3 col=c+diff*u_sharp*(.35+.65*edge)*1.6;
 col=(col-.5)*u_con+.5;float l=dot(col,vec3(.299,.587,.114));col=mix(vec3(l),col,u_sat);
 if(u_cmp==1&&abs(v.x-u_split)<.0015)col=vec3(1.);
 o=vec4(clamp(col,0.,1.),1);}`;
const VS = '#version 300 es\nin vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}';

export function mount(root) {
  root.innerHTML = `<div class="split"><div><div class="card dz"></div><div class="card col ctrls">
    <label>Target<select data-k="target"><option value="2x">2× size</option><option value="1080">1080p (Full HD)</option><option value="1440">1440p (2K)</option><option value="2160" selected>2160p (4K UHD)</option></select></label>
    ${U.range('sharp', 'Sharpening', 0, 1.5, 0.05, 0.6)}${U.range('dn', 'Denoise', 0, 1, 0.05, 0.25)}${U.range('con', 'Contrast', 0.8, 1.3, 0.01, 1.03)}${U.range('sat', 'Saturation', 0.7, 1.5, 0.01, 1.05)}
    <div class="row"><label>Output<select data-k="fmt"><option value="mp4">MP4 (H.264)</option><option value="mov">MOV</option><option value="webm">WebM</option></select></label><label>Quality<select data-k="q"><option value="medium">Medium</option><option value="high" selected>High</option><option value="very">Very high</option></select></label><label>FPS<select data-k="fps"><option value="">Keep</option><option>24</option><option>25</option><option>30</option><option>60</option></select></label></div>
    <label class="chk"><input type="checkbox" data-k="audio" checked> Keep audio</label></div>
    <div class="card col"><h3>Queue</h3><div class="queue small col" style="gap:4px"></div><div class="row"><button data-a="go">▶ Upscale all</button><button class="sec" data-a="cancel">Cancel</button><button class="sec small" data-a="clearQ">Clear</button></div>
    <div class="progress"><div></div></div><div class="small muted st">Drop one or more videos (MP4, MOV, WebM, MKV). Processing runs on your GPU; nothing is uploaded.</div>
    <div class="small muted">For very long clips or AI-model upscaling, use <code>scripts/video_upscale.py</code> from the repository on a PC (FFmpeg + optional Real-ESRGAN).</div></div></div>
    <div class="col"><div class="preview" style="padding:0;overflow:hidden;min-height:300px;position:relative"><canvas style="width:100%;height:auto;max-height:none;display:block"></canvas></div>
    <div class="card row" style="align-items:center"><label class="chk small"><input type="checkbox" class="cmp" checked> Before / after</label><input type="range" class="split" min="0" max="1" step="0.001" value="0.5" style="flex:1"><input type="range" class="seek" min="0" max="1" step="0.001" value="0.1" style="flex:2" title="Seek"></div>
    <video class="src" muted playsinline style="display:none"></video></div></div>`;
  const ctr = U.$('.ctrls', root); U.bindShow(ctr); const $ = (s) => U.$(s, root);
  const cv = U.$('canvas', root); const srcV = $('video.src'); const st = $('.st'); const bar = $('.progress div');
  const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true });
  if (!gl) { st.textContent = 'WebGL2 is not available in this browser.'; return undefined; }
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const L = (n) => gl.getUniformLocation(pr, n);
  let queue = []; let abort = null;
  const outSize = (w, h) => { const t = U.vals(ctr).target; let H2 = t === '2x' ? h * 2 : +t; if (H2 < h) H2 = h; let W2 = Math.round((w * H2) / h); if (W2 > 7680) { W2 = 7680; H2 = Math.round((7680 * h) / w); } return [W2 & ~1, H2 & ~1]; };
  const render = (source, sw, sh, cmp) => { const v = U.vals(ctr); gl.viewport(0, 0, cv.width, cv.height); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.uniform2f(L('u_src'), sw, sh); gl.uniform1f(L('u_sharp'), v.sharp); gl.uniform1f(L('u_con'), v.con); gl.uniform1f(L('u_sat'), v.sat); gl.uniform1f(L('u_dn'), v.dn); gl.uniform1i(L('u_cmp'), cmp ? 1 : 0); gl.uniform1f(L('u_split'), +$('.split').value); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const preview = () => { if (!srcV.videoWidth) return; const [W, H] = outSize(srcV.videoWidth, srcV.videoHeight); const s = Math.min(1, 1280 / W); cv.width = Math.round(W * s); cv.height = Math.round(H * s); render(srcV, srcV.videoWidth, srcV.videoHeight, $('.cmp').checked); };
  srcV.addEventListener('seeked', preview); srcV.addEventListener('loadeddata', () => { srcV.currentTime = Math.min(srcV.duration * 0.1, 2); });
  [ctr, $('.split'), $('.cmp')].forEach((el) => el.addEventListener('input', U.debounce(preview, 40)));
  $('.seek').addEventListener('input', U.debounce((e) => { if (srcV.duration) srcV.currentTime = +e.target.value * srcV.duration; }, 60));
  const drawQ = () => { $('.queue').innerHTML = queue.length ? queue.map((q, i) => `<div class="row" style="align-items:center"><button class="sec small" data-pv="${i}">👁</button><span style="flex:1">${U.esc(q.file.name)} <span class="muted">${q.info || ''}</span></span><span class="${q.state === 'done' ? 'ok' : q.state === 'error' ? 'bad' : 'muted'}">${q.state}${q.pct != null && q.state === 'working' ? ` ${Math.round(q.pct * 100)}%` : ''}</span><button class="sec small" data-rm="${i}">✕</button></div>`).join('') : '<span class="muted">Queue is empty.</span>'; };
  const show = (i) => { srcV.src = URL.createObjectURL(queue[i].file); };
  $('.queue').addEventListener('click', (e) => { if (e.target.dataset.pv) show(+e.target.dataset.pv); if (e.target.dataset.rm) { queue.splice(+e.target.dataset.rm, 1); drawQ(); } });
  $('.dz').append(U.drop({ accept: 'video/*,.mkv,.mov', multiple: true, label: 'Drop video files (batch supported)', onFiles: async (fs) => { fs.forEach((f) => queue.push({ file: f, state: 'queued' })); drawQ(); show(queue.length - fs.length); for (const q of queue) if (!q.info) { try { const v = document.createElement('video'); v.src = URL.createObjectURL(q.file); await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = j; }); const [W, H] = outSize(v.videoWidth, v.videoHeight); q.info = `${v.videoWidth}×${v.videoHeight} → ${W}×${H} · ${v.duration.toFixed(1)} s`; } catch { q.info = ''; } } drawQ(); } }));
  U.$('[data-a="clearQ"]', root).onclick = () => { queue = []; drawQ(); };
  U.$('[data-a="cancel"]', root).onclick = () => { if (abort) abort.abort(); };

  async function viaMediabunny(q, v) {
    const mb = await import('mediabunny'); const input = new mb.Input({ source: new mb.BlobSource(q.file), formats: mb.ALL_FORMATS }); const vt = await input.getPrimaryVideoTrack(); if (!vt) throw new Error('No video track');
    const sw = vt.displayWidth; const sh = vt.displayHeight; const [W, H] = outSize(sw, sh); cv.width = W; cv.height = H;
    const fmt = v.fmt === 'webm' ? new mb.WebMOutputFormat() : v.fmt === 'mov' ? new mb.MovOutputFormat() : new mb.Mp4OutputFormat(); const target = new mb.BufferTarget(); const output = new mb.Output({ format: fmt, target });
    const quality = { medium: mb.QUALITY_MEDIUM, high: mb.QUALITY_HIGH, very: mb.QUALITY_VERY_HIGH }[v.q];
    const conv = await mb.Conversion.init({ input, output, video: { forceTranscode: true, quality, frameRate: v.fps ? +v.fps : undefined, process: (sample) => { const srcImg = sample.toCanvasImageSource(); render(srcImg, sw, sh, false); return cv; }, processedWidth: W, processedHeight: H }, audio: v.audio ? {} : { discard: true } });
    if (!conv.isValid) throw new Error(`Cannot convert: ${(conv.discardedTracks || []).map((d) => d.reason).join(', ') || 'unsupported codec'}`);
    conv.onProgress = (p) => { q.pct = p; bar.style.width = `${p * 100}%`; drawQ(); };
    abort = new AbortController(); abort.signal.addEventListener('abort', () => conv.cancel());
    await conv.execute(); abort = null; const ext = v.fmt === 'webm' ? 'webm' : v.fmt === 'mov' ? 'mov' : 'mp4'; return { blob: new Blob([target.buffer], { type: ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'video/mp4' }), ext, W, H };
  }
  async function viaRecorder(q, v) {
    const vid = document.createElement('video'); vid.src = URL.createObjectURL(q.file); vid.playsInline = true; await new Promise((r, j) => { vid.onloadeddata = r; vid.onerror = () => j(new Error('Could not decode this video in the browser.')); });
    const [W, H] = outSize(vid.videoWidth, vid.videoHeight); cv.width = W; cv.height = H; let audio = null; let actx = null;
    if (v.audio) { try { actx = new AudioContext(); const s = actx.createMediaElementSource(vid); const dest = actx.createMediaStreamDestination(); s.connect(dest); audio = dest.stream; } catch { /* no audio */ } } else vid.muted = true;
    const r = await U.record(cv, { fps: 30, dur: vid.duration, audio, draw: () => render(vid, vid.videoWidth, vid.videoHeight, false), onProgress: (p) => { q.pct = p; bar.style.width = `${p * 100}%`; drawQ(); } });
    await vid.play().catch(() => {}); if (actx) actx.close(); return { ...r, W, H };
  }
  U.$('[data-a="go"]', root).onclick = async (e) => {
    const todo = queue.filter((q) => q.state !== 'done'); if (!todo.length) { U.toast('Add videos first'); return; } e.target.disabled = true; const v = U.vals(ctr); const outs = [];
    for (const q of todo) { q.state = 'working'; q.pct = 0; drawQ(); const t1 = performance.now();
      try { const r = typeof window.VideoEncoder !== 'undefined' ? await viaMediabunny(q, v).catch(async (err) => { if (/cancel/i.test(err.message)) throw err; st.textContent = `WebCodecs path failed (${err.message}) — using real-time recording`; return viaRecorder(q, v); }) : await viaRecorder(q, v);
        const name = `${U.base(q.file.name)}_${r.H}p.${r.ext}`; outs.push({ name, blob: r.blob }); q.state = 'done'; q.info = `${r.W}×${r.H} · ${(r.blob.size / 1048576).toFixed(1)} MB · ${((performance.now() - t1) / 1000).toFixed(1)} s`; if (todo.length === 1) U.download(r.blob, name); }
      catch (err) { q.state = 'error'; q.info = err.message; } drawQ(); }
    if (outs.length > 1) await U.zip(outs, 'upscaled_videos.zip'); st.textContent = `Finished ${outs.length}/${todo.length} ✓`; bar.style.width = '0'; e.target.disabled = false; preview();
  };
  drawQ();
  return () => { srcV.pause(); if (abort) abort.abort(); };
}
