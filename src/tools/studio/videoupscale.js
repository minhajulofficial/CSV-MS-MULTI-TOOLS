import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */

// Video Upscaler: GPU (WebGL2) bicubic upscale + adaptive sharpening,
// optional contrast / saturation lift, recorded straight to MP4/WebM with
// the original audio. Runs in real time (processing takes as long as the
// clip). Nothing is uploaded.
const FS = `#version 300 es
precision highp float;
uniform sampler2D u_t; uniform vec2 u_src; uniform vec2 u_dst; uniform float u_sharp,u_con,u_sat;
in vec2 v; out vec4 o;
vec4 cubic(float x){float x2=x*x,x3=x2*x;vec4 w;w.x=-x3+3.*x2-3.*x+1.;w.y=3.*x3-6.*x2+4.;w.z=-3.*x3+3.*x2+3.*x+1.;w.w=x3;return w/6.;}
vec4 bicubic(vec2 uv){vec2 px=uv*u_src-.5;vec2 f=fract(px);px-=f;vec4 xc=cubic(f.x),yc=cubic(f.y);vec4 c=px.xxyy+vec2(-.5,1.5).xyxy;vec4 s=vec4(xc.xz+xc.yw,yc.xz+yc.yw);vec4 off=c+vec4(xc.yw,yc.yw)/s;off/=u_src.xxyy;
vec4 s0=texture(u_t,off.xz),s1=texture(u_t,off.yz),s2=texture(u_t,off.xw),s3=texture(u_t,off.yw);float sx=s.x/(s.x+s.y),sy=s.z/(s.z+s.w);return mix(mix(s3,s2,sx),mix(s1,s0,sx),sy);}
void main(){vec2 uv=vec2(v.x,1.-v.y);vec4 c=bicubic(uv);vec2 d=1./u_src;
vec4 b=(bicubic(uv+vec2(d.x,0))+bicubic(uv-vec2(d.x,0))+bicubic(uv+vec2(0,d.y))+bicubic(uv-vec2(0,d.y)))*.25;
vec3 diff=c.rgb-b.rgb;float edge=clamp(length(diff)*8.,0.,1.);vec3 col=c.rgb+diff*u_sharp*(.35+.65*edge)*1.6;
col=(col-.5)*u_con+.5;float l=dot(col,vec3(.299,.587,.114));col=mix(vec3(l),col,u_sat);o=vec4(clamp(col,0.,1.),1);}`;
const VS = '#version 300 es\nin vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}';

export function mount(root) {
  root.innerHTML = `<div class="split"><div><div class="card dz"></div><div class="card col ctrls">
    <label>Target<select data-k="target"><option value="2x">2× size</option><option value="1080">1080p (Full HD)</option><option value="1440">1440p (2K)</option><option value="2160" selected>2160p (4K UHD)</option></select></label>
    ${U.range('sharp', 'Sharpening', 0, 1.5, 0.05, 0.6)}${U.range('con', 'Contrast', 0.8, 1.3, 0.01, 1.03)}${U.range('sat', 'Saturation', 0.7, 1.5, 0.01, 1.05)}
    <label class="chk"><input type="checkbox" data-k="audio" checked> Keep audio</label></div>
    <div class="card col"><button data-a="go">▶ Upscale & export</button><div class="progress"><div></div></div><div class="small muted st">Drop a video (MP4, MOV, WebM). Processing runs in real time, so a 30-second clip takes about 30 seconds — keep this tab open and visible.</div>
    <div class="small muted">For the very best quality on long clips, use <code>scripts/video_upscale.py</code> from the repository on a PC (FFmpeg + optional Real-ESRGAN).</div></div></div>
    <div class="col"><div class="preview" style="padding:0;overflow:hidden;min-height:300px"><canvas style="width:100%;height:auto;max-height:none;display:block"></canvas></div>
    <video class="src" controls muted playsinline style="width:100%;border-radius:12px;display:none;margin-top:10px"></video></div></div>`;
  const ctr = U.$('.ctrls', root); U.bindShow(ctr);
  const cv = U.$('canvas', root); const srcV = U.$('video.src', root); const st = U.$('.st', root); const bar = U.$('.progress div', root);
  const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true });
  if (!gl) { st.textContent = 'WebGL2 is not available in this browser.'; return undefined; }
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const L = (n) => gl.getUniformLocation(pr, n);
  let file = null;
  const outSize = (w, h) => { const t = U.vals(ctr).target; let H2 = t === '2x' ? h * 2 : +t; if (H2 < h) H2 = h; let W2 = Math.round(w * H2 / h); W2 -= W2 % 2; H2 -= H2 % 2; if (W2 > 7680) { W2 = 7680; H2 = Math.round(7680 * h / w) & ~1; } return [W2, H2]; };
  const render = (video) => {
    const v = U.vals(ctr); gl.viewport(0, 0, cv.width, cv.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    gl.uniform2f(L('u_src'), video.videoWidth, video.videoHeight); gl.uniform2f(L('u_dst'), cv.width, cv.height);
    gl.uniform1f(L('u_sharp'), v.sharp); gl.uniform1f(L('u_con'), v.con); gl.uniform1f(L('u_sat'), v.sat);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const showFrame = () => { if (!srcV.videoWidth) return; const [W, H] = outSize(srcV.videoWidth, srcV.videoHeight); cv.width = W; cv.height = H; render(srcV); st.textContent = `${srcV.videoWidth}×${srcV.videoHeight} → ${W}×${H} · ${srcV.duration.toFixed(1)} s`; };
  srcV.addEventListener('loadeddata', showFrame); srcV.addEventListener('seeked', showFrame);
  ctr.addEventListener('input', U.debounce(showFrame, 80));
  U.$('.dz', root).append(U.drop({ accept: 'video/*', label: 'Drop a video file', onFiles: (f) => { file = f[0]; srcV.src = URL.createObjectURL(file); srcV.style.display = 'block'; srcV.currentTime = 0.1; } }));

  U.$('[data-a="go"]', root).onclick = async (e) => {
    if (!file) { U.toast('Add a video first'); return; }
    const types = ['video/mp4;codecs=avc1.640033', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']; const type = types.find((x) => window.MediaRecorder && MediaRecorder.isTypeSupported(x));
    if (!type) { U.toast('This browser cannot record video — please use Chrome or Edge'); return; }
    e.target.disabled = true; const v = U.vals(ctr);
    const vid = document.createElement('video'); vid.src = URL.createObjectURL(file); vid.playsInline = true; vid.preload = 'auto';
    await new Promise((r, j) => { vid.onloadeddata = r; vid.onerror = () => j(new Error('Could not decode this video in the browser.')); });
    const [W, H] = outSize(vid.videoWidth, vid.videoHeight); cv.width = W; cv.height = H;
    const stream = cv.captureStream(0); const track = stream.getVideoTracks()[0]; let actx = null;
    if (v.audio) { try { actx = new AudioContext(); const src = actx.createMediaElementSource(vid); const dest = actx.createMediaStreamDestination(); src.connect(dest); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); } catch { /* no audio track */ } } else vid.muted = true;
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.min(60e6, W * H * 30 * 0.15) }); const chunks = []; rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    const stopped = new Promise((r) => { rec.onstop = r; });
    const frame = () => { render(vid); track.requestFrame(); bar.style.width = `${(vid.currentTime / vid.duration) * 100}%`; if (!vid.ended) vid.requestVideoFrameCallback(frame); };
    rec.start(500); vid.requestVideoFrameCallback(frame);
    try { await vid.play(); await new Promise((r) => { vid.onended = r; }); } catch (err) { st.textContent = err.message; }
    await U.sleep(300); rec.stop(); await stopped; if (actx) actx.close();
    U.download(new Blob(chunks, { type: type.split(';')[0] }), `${U.base(file.name)}_${H}p.${type.includes('mp4') ? 'mp4' : 'webm'}`);
    st.textContent = `Saved ${W}×${H} ✓`; bar.style.width = '0'; e.target.disabled = false;
  };
  return () => { srcV.pause(); };
}
