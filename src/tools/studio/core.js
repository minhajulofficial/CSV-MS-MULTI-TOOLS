/* Shared helpers for the Studio tools (plain-DOM tools mounted inside React pages). */
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences */
import JSZip from 'jszip';

/* ── Export helpers (audit B-05/B-07/B-13/B-17) ──────────────────────
   Pure/injectable so they are unit-testable without a browser. */

/* Honour the caller's codec preference: Mediabunny's supported-list
   order is NOT a preference order, so intersect preference-first
   (audit B-13 — MP4 must try avc before vp9/av1-in-MP4). */
export function orderCodecsByPreference(supported, preference) {
  const have = new Set(supported || []);
  return (preference || []).filter((c) => have.has(c));
}

/* Preflight size/memory estimate for a whole-file-in-RAM export
   (audit B-07). Bitrate model matches U.record's quality factors.
   peakBytesApprox counts: one PCM audio mix (the encode no longer
   re-renders a second copy), the output held twice (BufferTarget +
   Blob copy), and ~4 canvas-sized buffers (canvas + encoder queue).
   It is an estimate for warning/UX, not a guarantee. */
export function estimateExportMemory({ width = 0, height = 0, fps = 30, duration = 0, quality = 'high', hasAudio = false, audioChannels = 2, audioSampleRate = 44100 } = {}) {
  const qFactor = { low: 0.04, medium: 0.07, high: 0.12, very: 0.18 }[quality] || 0.12;
  const frames = Math.max(1, Math.round(duration * fps));
  const videoBitsPerSecond = Math.min(40e6, Math.max(1e6, width * height * fps * qFactor));
  const audioBitsPerSecond = hasAudio ? 160000 : 0;
  const estimatedFileBytes = Math.round(((videoBitsPerSecond + audioBitsPerSecond) * duration) / 8);
  const audioPcmBytes = hasAudio ? Math.round(duration * audioSampleRate * audioChannels * 4) : 0;
  const canvasBytes = width * height * 4;
  const peakBytesApprox = audioPcmBytes + estimatedFileBytes * 2 + canvasBytes * 4;
  const level = peakBytesApprox > 800 * 1048576 ? 'high' : peakBytesApprox > 350 * 1048576 ? 'warn' : 'ok';
  const mb = (n) => `${Math.max(1, Math.round(n / 1048576))} MB`;
  const warnings = [];
  if (level !== 'ok') {
    warnings.push(`Large export: ${frames.toLocaleString('en-US')} frames, file about ${mb(estimatedFileBytes)}, peak memory about ${mb(peakBytesApprox)} — keep this tab open and visible; a lower resolution/fps or a shorter range uses far less memory.`);
  }
  if (fps >= 60 && duration >= 120) warnings.push('60fps for a long video doubles encode time and file size versus 30fps.');
  return {
    frames, duration, width, height, fps, quality,
    videoBitsPerSecond: Math.round(videoBitsPerSecond), audioBitsPerSecond,
    estimatedFileBytes, audioPcmBytes, canvasBytes, peakBytesApprox,
    level, warnings, message: warnings.join(' '),
  };
}

/* A finished recording/encode must contain real media before the UI
   says "Video ready" (audit B-05/B-17): empty/tiny blobs are errors,
   never a successful download. */
export function validateExportBlob(blob, { duration = 0 } = {}) {
  const size = blob && Number.isFinite(blob.size) ? blob.size : 0;
  const minBytes = Math.max(1024, duration >= 10 ? Math.round(duration * 4000) : 0);
  if (!size || size < minBytes) {
    const e = new Error(`The exported file is empty or corrupt (${size} bytes) — please export again, ideally keeping the tab visible.`);
    e.code = 'EXPORT_EMPTY';
    throw e;
  }
  return { ok: true, size };
}

/* Split an audio track into <=chunkSec slices so audio can be fed to
   the muxer interleaved with video frames (progress then moves
   steadily instead of sitting at ~100% during a final audio phase,
   audit B-17) and any slice copy is small/transient. */
export function audioChunkPlan(totalSamples, sampleRate, chunkSec = 10) {
  const total = Math.max(0, Math.floor(totalSamples) || 0);
  const step = Math.max(1, Math.round((sampleRate || 44100) * chunkSec));
  const plan = [];
  for (let start = 0; start < total; start += step) plan.push({ start, end: Math.min(total, start + step) });
  return plan;
}

/* Monotonic encode progress: video 0–92%, audio 92–97% worth of
   weight interleaved, finalize to 98%, 1 only when truly done. */
export function encodeProgress(videoFrac, audioFrac, hasAudio) {
  const v = Math.max(0, Math.min(1, Number(videoFrac) || 0));
  if (!hasAudio) return Math.min(0.98, v * 0.98);
  const a = Math.max(0, Math.min(1, Number(audioFrac) || 0));
  return Math.min(0.98, v * 0.92 + a * 0.05 + (v >= 1 && a >= 1 ? 0.01 : 0));
}

/* Screen wake lock for long exports (audit B-07): best-effort only —
   unsupported/denied/hidden all resolve to a no-op release, and the
   lock is re-acquired when the tab becomes visible again. Returns an
   idempotent async release function. Injectable for tests. */
export async function acquireWakeLock(nav = (typeof navigator !== 'undefined' ? navigator : null), doc = (typeof document !== 'undefined' ? document : null)) {
  let sentinel = null;
  let released = false;
  const request = async () => {
    if (released || !nav || !nav.wakeLock || typeof nav.wakeLock.request !== 'function') return;
    try { sentinel = await nav.wakeLock.request('screen'); } catch { sentinel = null; }
  };
  const onVisibility = () => { if (doc && doc.visibilityState === 'visible' && (!sentinel || sentinel.released)) request(); };
  if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('visibilitychange', onVisibility);
  await request();
  return async () => {
    if (released) return;
    released = true;
    if (doc && typeof doc.removeEventListener === 'function') doc.removeEventListener('visibilitychange', onVisibility);
    try { if (sentinel && typeof sentinel.release === 'function') await sentinel.release(); } catch { /* already released */ }
    sentinel = null;
  };
}
export const U = {
  orderCodecsByPreference, estimateExportMemory, validateExportBlob, audioChunkPlan, encodeProgress, acquireWakeLock,
  el(html){ const t=document.createElement('template'); t.innerHTML=html.trim(); return t.content.firstElementChild; },
  $(s,r=document){ return r.querySelector(s); },
  $$(s,r=document){ return [...r.querySelectorAll(s)]; },
  sleep(ms){ return new Promise(r=>setTimeout(r,ms)); },
  debounce(fn,ms){ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a),ms); }; },
  esc(s){ return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); },
  base(n){ return n.replace(/\.[^.]+$/,''); },
  ext(n){ const m=n.match(/\.([^.]+)$/); return m?m[1].toLowerCase():''; },

  loadImage(src){ return new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=()=>rej(new Error('Could not read the image')); i.src=src; }); },
  async fileToImage(f){
    const img = await U.loadImage(URL.createObjectURL(f));
    if(!img.naturalWidth){ img.width=img.height=2048; } // SVG without size
    return img;
  },
  imgSize(img){ return [img.naturalWidth||img.width||2048, img.naturalHeight||img.height||2048]; },
  imgToCanvas(img,maxW,bg){
    const [w,h]=U.imgSize(img); const s=maxW?Math.min(1,maxW/Math.max(w,h)):1;
    const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(w*s)); c.height=Math.max(1,Math.round(h*s));
    const x=c.getContext('2d'); if(bg){ x.fillStyle=bg; x.fillRect(0,0,c.width,c.height); }
    x.drawImage(img,0,0,c.width,c.height); return c;
  },
  canvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; },
  canvasBlob(c,type='image/png',q=0.92){ return new Promise(r=>c.toBlob(r,type,q)); },
  download(blob,name){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),10000); },
  text(str,name,type='text/plain'){ U.download(new Blob([str],{type:type+';charset=utf-8'}),name); },
  async zip(files,name){ const z=new JSZip(); files.forEach(f=>z.file(f.name,f.blob)); U.download(await z.generateAsync({type:'blob'}),name); },
  csvCell(v,sep=','){ v=String(v??''); return (/["\n\r]/.test(v)||v.includes(sep))?'"'+v.replace(/"/g,'""')+'"':v; },
  csv(rows,sep=','){ return '\uFEFF'+rows.map(r=>r.map(c=>U.csvCell(c,sep)).join(sep)).join('\r\n'); },
  toast(msg,ms=2200){ const t=U.el(`<div class="sf-toast">${U.esc(msg)}</div>`); document.body.append(t); setTimeout(()=>t.remove(),ms); },
  copy(txt){ navigator.clipboard.writeText(txt).then(()=>U.toast('Copied ✓')); },

  store:{
    get(k,d){ try{ const v=localStorage.getItem('sf_'+k); return v==null?d:JSON.parse(v); }catch{ return d; } },
    set(k,v){ try{ localStorage.setItem('sf_'+k,JSON.stringify(v)); }catch{} }
  },

  /* read every [data-k] control inside root into an object */
  vals(root){
    const o={};
    U.$$('[data-k]',root).forEach(e=>{
      const k=e.dataset.k;
      if(e.type==='checkbox') o[k]=e.checked;
      else if(e.type==='range'||e.type==='number') o[k]=parseFloat(e.value);
      else o[k]=e.value;
    });
    return o;
  },
  fill(root,obj){
    U.$$('[data-k]',root).forEach(e=>{
      const v=obj[e.dataset.k]; if(v===undefined) return;
      if(e.type==='checkbox') e.checked=!!v; else e.value=v;
    });
  },
  range(k,label,min,max,step,val){
    return `<label>${label} <b data-show="${k}">${val}</b><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
  },
  bindShow(root){ root.addEventListener('input',e=>{ const k=e.target.dataset?.k; const b=k&&root.querySelector(`[data-show="${k}"]`); if(b) b.textContent=e.target.value; }); },

  drop({accept='image/*',multiple=false,label,onFiles}){
    label = label || (multiple?'Drop files here or click to browse':'Drop a file here or click to browse');
    const d=U.el(`<div class="drop">⬆ ${label}<input type="file" hidden ${multiple?'multiple':''} accept="${accept}"></div>`);
    const inp=d.querySelector('input');
    d.onclick=()=>inp.click();
    inp.onchange=()=>{ if(inp.files.length) onFiles([...inp.files]); inp.value=''; };
    d.ondragover=e=>{ e.preventDefault(); d.classList.add('over'); };
    d.ondragleave=()=>d.classList.remove('over');
    d.ondrop=e=>{ e.preventDefault(); d.classList.remove('over'); const f=[...e.dataTransfer.files]; if(f.length) onFiles(multiple?f:[f[0]]); };
    return d;
  },

  /* seeded RNG */
  rng(seed){ let a=seed>>>0; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; },

  hex(r,g,b){ return '#'+[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join(''); },
  rgb(hex){ hex=hex.replace('#',''); if(hex.length===3) hex=hex.split('').map(c=>c+c).join(''); const n=parseInt(hex,16); return [n>>16&255,n>>8&255,n&255]; },
  hsl2hex(h,s,l){ s/=100; l/=100; const k=n=>(n+h/30)%12, a=s*Math.min(l,1-l), f=n=>l-a*Math.max(-1,Math.min(k(n)-3,Math.min(9-k(n),1))); return U.hex(f(0)*255,f(8)*255,f(4)*255); },
  rgb2hsl(r,g,b){ r/=255; g/=255; b/=255; const mx=Math.max(r,g,b), mn=Math.min(r,g,b); let h=0,s=0; const l=(mx+mn)/2; if(mx!==mn){ const d=mx-mn; s=l>.5?d/(2-mx-mn):d/(mx+mn); h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4; h*=60; } return [Math.round(h),Math.round(s*100),Math.round(l*100)]; },
  lum(r,g,b){ return 0.2126*r+0.7152*g+0.0722*b; },

  /* k-means colour quantisation (k-means++ init) */
  kmeans(pixels,k,iters=12,seed=7){
    const R=U.rng(seed), n=pixels.length; if(!n) return [];
    const C=[pixels[Math.floor(R()*n)].slice()];
    const d2=new Float64Array(n);
    while(C.length<k){
      let sum=0;
      for(let i=0;i<n;i++){ let m=1e18; for(const c of C){ const dr=pixels[i][0]-c[0],dg=pixels[i][1]-c[1],db=pixels[i][2]-c[2]; const d=dr*dr+dg*dg+db*db; if(d<m) m=d; } d2[i]=m; sum+=m; }
      if(sum===0) break;
      let t=R()*sum, i=0; while(t>d2[i]&&i<n-1){ t-=d2[i]; i++; }
      C.push(pixels[i].slice());
    }
    const asg=new Int32Array(n);
    for(let it=0;it<iters;it++){
      const acc=C.map(()=>[0,0,0,0]);
      for(let i=0;i<n;i++){ const p=pixels[i]; let b=0,m=1e18; for(let j=0;j<C.length;j++){ const c=C[j]; const d=(p[0]-c[0])**2+(p[1]-c[1])**2+(p[2]-c[2])**2; if(d<m){m=d;b=j;} } asg[i]=b; const a=acc[b]; a[0]+=p[0];a[1]+=p[1];a[2]+=p[2];a[3]++; }
      acc.forEach((a,j)=>{ if(a[3]) C[j]=[a[0]/a[3],a[1]/a[3],a[2]/a[3]]; });
    }
    const counts=new Array(C.length).fill(0); for(let i=0;i<n;i++) counts[asg[i]]++;
    return C.map((c,j)=>({rgb:c.map(Math.round),count:counts[j]}));
  },
  nearest(pal,r,g,b){ let bi=0,m=1e18; for(let j=0;j<pal.length;j++){ const p=pal[j]; const d=(r-p[0])**2+(g-p[1])**2+(b-p[2])**2; if(d<m){m=d;bi=j;} } return bi; },
  samplePixels(img,max=160){
    const c=U.imgToCanvas(img,max); const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; const px=[];
    for(let i=0;i<d.length;i+=4){ if(d[i+3]>128) px.push([d[i],d[i+1],d[i+2]]); } return px;
  },

  /* Generic single-image tool layout */
  imageTool(root,o){
    root.innerHTML=`
      <div class="split"><div><div class="card dz"></div><div class="card col ctrls">${o.controls}</div><div class="card row acts"></div><div class="info small muted"></div></div>
      <div class="preview"><span class="muted">Add an image to start</span></div></div>`;
    const pv=U.$('.preview',root), ctr=U.$('.ctrls',root), info=U.$('.info',root);
    U.bindShow(ctr);
    let img=null,file=null,out=null;
    const run=U.debounce(async()=>{
      if(!img) return;
      try{ out=await o.process(img,U.vals(ctr),file); pv.innerHTML=''; pv.append(out.node||out.canvas); info.textContent=out.info||''; }
      catch(e){ pv.innerHTML=`<span class="bad">${U.esc(e.message)}</span>`; }
    },150);
    U.$('.dz',root).append(U.drop({accept:o.accept||'image/*',onFiles:async f=>{ file=f[0]; img=await U.fileToImage(file); run(); }}));
    ctr.addEventListener('input',run); ctr.addEventListener('change',run);
    const ex=o.exports||[{label:'PNG',fn:async r=>U.download(await U.canvasBlob(r.canvas),U.base(file.name)+'.png')}];
    const acts=U.$('.acts',root);
    ex.forEach(e=>{ const b=U.el(`<button>${e.label}</button>`); b.onclick=async()=>{ if(!out) return U.toast('Add an image first'); b.disabled=true; try{ await e.fn(out,file,U.vals(ctr),img); } finally{ b.disabled=false; } }; acts.append(b); });
    if(o.init) o.init(root,run);
  },

  /* Record a canvas with MediaRecorder (fallback when WebCodecs is
     missing). draw(t) is called with seconds. The requested format is
     tried first; if this browser cannot record it, the other container
     is used and reported via `warning` + the real `ext` (never silently
     mislabelled). Quality maps to bitrate. `signal` aborts promptly:
     recording stops and the partial file is discarded (audit E-1).

     Background-tab safety (audit B-05): frames are driven by BOTH
     requestAnimationFrame AND a recurring timer. rAF pauses in a
     hidden tab, so an rAF-only loop (plus a one-shot poll) hung the
     recording forever; the timer keeps drawing by wall-clock time
     (frames skip, duration/audio stay correct) and always reaches
     the end or the abort. A draw() throw or recorder error rejects
     instead of returning a partial file as success, and the blob is
     size-validated before returning. */
  async record(canvas,{fps=30,dur=5,draw,bitrate,audioBitrate,audio,onProgress,onStart,format,quality,signal,wakeLock=true}){
    const cancelled=()=>{ const e=new Error('Cancelled'); e.name='AbortError'; return e; };
    if(signal&&signal.aborted) throw cancelled();
    const mp4Types=['video/mp4;codecs=avc1.640033','video/mp4;codecs=avc1','video/mp4'];
    const webmTypes=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
    const want=format==='webm'?'webm':format==='mp4'?'mp4':format==='mov'?'mov':null;
    const ordered=want==='webm'?[...webmTypes,...mp4Types]:[...mp4Types,...webmTypes];
    const type=ordered.find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t)); if(!type) throw new Error('This browser cannot record video — please use Chrome or Edge');
    const ext=type.includes('mp4')?'mp4':'webm';
    const warnings=[];
    if(want&&ext!==want) warnings.push(`This browser cannot record ${want.toUpperCase()} — the file is ${ext.toUpperCase()} instead.`);
    const qFactor={low:0.04,medium:0.07,high:0.12,very:0.18}[quality]||0.12;
    const stream=canvas.captureStream(fps); if(audio) audio.getAudioTracks().forEach(t=>stream.addTrack(t));
    const hasAudio=stream.getAudioTracks().length>0;
    const recOpts={mimeType:type,videoBitsPerSecond:bitrate||Math.min(40e6,Math.max(1e6,canvas.width*canvas.height*fps*qFactor))};
    // Explicit voice bitrate (audit B-17): browser default can be low.
    if(hasAudio) recOpts.audioBitsPerSecond=audioBitrate||(quality==='very'||quality==='high'?192000:128000);
    const rec=new MediaRecorder(stream,recOpts);
    const chunks=[]; rec.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
    const stopped=new Promise(r=>{ rec.onstop=r; });
    let finishRef=null; let earlyError=null;
    rec.onerror=(e)=>{ earlyError=(e&&e.error)||new Error('Video recording failed in this browser'); if(finishRef) finishRef(earlyError); };
    const releaseWake=wakeLock?await acquireWakeLock():async()=>{};
    let aborted=false; let failure=null;
    try{
      draw(0); rec.start(250); if(onStart) onStart();
      const t0=performance.now();
      await new Promise(res=>{
        let done=false; let rafId=null; let timerId=null; let lastFrame=-1; let gen=0;
        const cleanup=()=>{ gen+=1; if(rafId!=null&&typeof cancelAnimationFrame==='function') cancelAnimationFrame(rafId); if(timerId!=null) clearTimeout(timerId); rafId=null; timerId=null; if(signal) signal.removeEventListener('abort',onAbort); };
        const finish=(err)=>{ if(done) return; done=true; if(err) failure=err; cleanup(); res(); };
        finishRef=finish;
        const onAbort=()=>{ aborted=true; finish(); };
        if(signal) signal.addEventListener('abort',onAbort,{once:true});
        if(earlyError){ finish(earlyError); return; }
        const tick=()=>{
          if(done) return;
          if(signal&&signal.aborted){ aborted=true; finish(); return; }
          const t=(performance.now()-t0)/1000;
          try{
            if(t>=dur){ draw(dur); try{ onProgress&&onProgress(1); }catch{ /* progress UI only */ } finish(); return; }
            // rAF + timer both call tick; paint each frame index once.
            const frameIdx=Math.floor(t*fps);
            if(frameIdx!==lastFrame){ lastFrame=frameIdx; draw(t); }
            try{ onProgress&&onProgress(Math.min(1,t/dur)); }catch{ /* progress UI only */ }
          }catch(err){ finish(err); return; }
          schedule();
        };
        const schedule=()=>{
          if(done) return;
          // Timer is the guarantee (fires, throttled, in hidden tabs);
          // rAF is the smooth path while visible. A generation token
          // makes whichever fires first win and the other a no-op, so
          // the two schedulers can never multiply each other.
          const g=++gen; let fired=false;
          const fire=()=>{ if(fired||g!==gen||done) return; fired=true; tick(); };
          if(typeof requestAnimationFrame==='function') rafId=requestAnimationFrame(fire);
          timerId=setTimeout(fire,Math.max(16,Math.min(250,Math.round(1000/Math.max(1,fps)))));
        };
        schedule();
      });
    }catch(err){
      // Initial draw(0)/start() failure: clean up below, then throw.
      failure=failure||err;
    }finally{
      try{ if(rec.state!=='inactive') rec.stop(); }catch{ /* already stopped */ }
    }
    // onstop normally follows stop(); never hang if the recorder
    // errored without firing it.
    await Promise.race([stopped,U.sleep(5000)]);
    stream.getTracks().forEach(t=>{ try{ t.stop(); }catch{ /* already ended */ } });
    await releaseWake();
    if(aborted||(signal&&signal.aborted)) throw cancelled();
    if(failure) throw failure;
    const blob=new Blob(chunks,{type:type.split(';')[0]});
    validateExportBlob(blob,{duration:dur});
    return {blob,ext,mimeType:type,warning:warnings.join(' ')||undefined};
  },
  /* Frame-accurate video export with WebCodecs (Mediabunny). Renders faster
     than real time, exact fps, optional audio (AudioBuffer). Falls back to
     real-time MediaRecorder when WebCodecs is missing OR when the
     WebCodecs path fails (import/codec/encoder/finalize/no-audio-codec,
     audit B-13) — draw(t) must therefore be a pure paint that can be
     replayed from t=0 for the fallback. Cancel is honoured on BOTH
     paths, including during start/finalize, and never falls back; a
     dropped audio track or a container substitution is returned as
     `warning` so the caller can say so instead of shipping silent or
     mislabelled files (audit E-1/E-4).
     Additive options: onEstimate(estimate) preflight hook (B-07),
     memoryLimitBytes (hard preflight stop, only if caller sets it),
     allowFallback=false to surface WebCodecs errors directly.
     Result gains additive fields: estimate, codec, fallbackUsed. */
  async encodeVideo(canvas,{fps=30,duration=5,draw,audio=null,format='mp4',quality='high',onProgress,signal,onEstimate,allowFallback=true,memoryLimitBytes,audioBitrate}){
    const cancelled=()=>{ const e=new Error('Cancelled'); e.name='AbortError'; return e; };
    const checkAbort=()=>{ if(signal&&signal.aborted) throw cancelled(); };
    checkAbort();
    const W=canvas.width&~1, H=canvas.height&~1;
    if(W!==canvas.width||H!==canvas.height){ canvas.width=W; canvas.height=H; }
    const estimate=estimateExportMemory({width:W,height:H,fps,duration,quality,hasAudio:!!audio,audioChannels:audio?audio.numberOfChannels:2,audioSampleRate:audio?audio.sampleRate:44100});
    if(onEstimate){ try{ onEstimate(estimate); }catch{ /* caller UI only */ } }
    if(memoryLimitBytes&&estimate.peakBytesApprox>memoryLimitBytes){
      throw new Error(`This export needs about ${Math.round(estimate.peakBytesApprox/1048576)} MB of memory (${estimate.frames.toLocaleString('en-US')} frames) — use a lower resolution/fps or export a shorter range.`);
    }
    const releaseWake=await acquireWakeLock();
    try{
      // Real-time fallback must still carry the audio mix (voice/music):
      // play the buffer into a MediaStreamDestination and hand its tracks
      // to the recorder, starting in sync with the first recorded frame.
      // If that graph cannot be built, fail loudly — never export a
      // silently voiceless file (audit E-1).
      const recordFallback=async(reason)=>{
        let actx=null, srcNode=null, audioStream=null;
        if(audio){
          try{
            actx=new (window.AudioContext||window.webkitAudioContext)();
            const dest=actx.createMediaStreamDestination();
            srcNode=actx.createBufferSource(); srcNode.buffer=audio; srcNode.connect(dest);
            audioStream=dest.stream;
            if(!audioStream.getAudioTracks().length) throw new Error('no audio track');
          }catch{
            if(actx) actx.close();
            throw new Error('This browser could not attach the audio mix to the recording — export stopped instead of making a silent video. Try Chrome or Edge.');
          }
        }
        try{
          const r=await U.record(canvas,{fps,dur:duration,draw:(t)=>{ draw(t); },audio:audioStream,audioBitrate,onProgress,format,quality,signal,wakeLock:false,
            onStart:()=>{ if(srcNode){ if(actx.state==='suspended') actx.resume(); srcNode.start(0); } }});
          const realtime=reason
            ? `WebCodecs export could not be used (${reason.message||reason}) — recorded in real time instead; keep the tab visible while exporting.`
            : 'Recorded in real time (this browser has no WebCodecs) — keep the tab visible while exporting.';
          return { ...r, estimate, fallbackUsed:true, warning:[r.warning,realtime,estimate.level!=='ok'?estimate.message:''].filter(Boolean).join(' ') };
        }finally{
          try{ srcNode&&srcNode.stop(); }catch{ /* already ended */ }
          if(actx) actx.close();
        }
      };
      if(typeof window.VideoEncoder==='undefined') return await recordFallback(null);
      try{
        const mb=await import('mediabunny');
        checkAbort();
        const fmt=format==='webm'?new mb.WebMOutputFormat():format==='mov'?new mb.MovOutputFormat():new mb.Mp4OutputFormat();
        const q={low:mb.QUALITY_LOW,medium:mb.QUALITY_MEDIUM,high:mb.QUALITY_HIGH,very:mb.QUALITY_VERY_HIGH}[quality]||mb.QUALITY_HIGH;
        const vCodecs=format==='webm'?['vp9','av1','vp8']:['avc','vp9','av1','hevc'];
        // Preference order, not library order (audit B-13).
        const codec=await mb.getFirstEncodableVideoCodec(orderCodecsByPreference(fmt.getSupportedVideoCodecs(),vCodecs),{width:W,height:H});
        if(!codec) throw new Error('This browser cannot encode video at this size — try a smaller size.');
        checkAbort();
        let aCodec=null; let warning;
        if(audio){
          aCodec=await mb.getFirstEncodableAudioCodec(orderCodecsByPreference(fmt.getSupportedAudioCodecs(),['aac','opus','mp3','vorbis','flac']),{numberOfChannels:audio.numberOfChannels,sampleRate:audio.sampleRate});
          if(!aCodec){
            // Decided BEFORE encoding (audit B-13): fall back to the
            // recorder, which can carry audio, instead of discovering
            // a silent file after the full encode.
            if(allowFallback) throw new Error(`no encodable audio codec for ${String(format).toUpperCase()}`);
            warning=`This browser has no encodable audio codec for ${String(format).toUpperCase()} — the video was written WITHOUT sound. Try the other file format for audio.`;
          }
        }
        checkAbort();
        const target=new mb.BufferTarget(); const out=new mb.Output({format:fmt,target});
        const src=new mb.CanvasSource(canvas,{codec,quality:q}); out.addVideoTrack(src,{frameRate:fps});
        let aSrc=null;
        if(audio&&aCodec){ aSrc=new mb.AudioBufferSource({codec:aCodec,quality:mb.QUALITY_HIGH}); out.addAudioTrack(aSrc); }
        try{
          checkAbort();
          await out.start();
          const N=Math.max(1,Math.round(duration*fps));
          // Audio without a second full copy (audit B-07): the mix is
          // normally exactly `duration` long, so it is handed to the
          // encoder directly or in small interleaved slices. Only a
          // mix longer than the export is trimmed, slice by slice —
          // the old OfflineAudioContext re-render duplicated the
          // whole track (+81 MB on a 4-minute video).
          const sr=audio?audio.sampleRate:44100;
          const audioSamples=aSrc?Math.min(audio.length,Math.round(duration*sr)):0;
          const audioSec=audioSamples/sr;
          const needsTrim=!!aSrc&&audio.length>audioSamples+Math.round(sr*0.05);
          let canSlice=false;
          if(aSrc&&(needsTrim||audioSec>10)){
            try{ const probe=new AudioBuffer({length:1,numberOfChannels:audio.numberOfChannels,sampleRate:sr}); canSlice=!!probe; }catch{ canSlice=false; }
          }
          const plan=aSrc&&canSlice?audioChunkPlan(audioSamples,sr,10):[];
          let nextChunk=0; let audioDoneSec=0;
          const addChunk=async(chunk)=>{
            const buf=new AudioBuffer({length:chunk.end-chunk.start,numberOfChannels:audio.numberOfChannels,sampleRate:sr});
            for(let ch=0;ch<audio.numberOfChannels;ch+=1) buf.copyToChannel(audio.getChannelData(ch).subarray(chunk.start,chunk.end),ch);
            await aSrc.add(buf); audioDoneSec=chunk.end/sr;
          };
          for(let f=0;f<N;f+=1){
            checkAbort();
            const t=f/fps;
            try{ await draw(t); }catch(err){ err.__drawError=true; throw err; }
            await src.add(t,1/fps);
            // Interleave audio slices with video (audit B-17): muxer
            // timestamps stay close and progress reflects both tracks.
            while(nextChunk<plan.length&&plan[nextChunk].start/sr<(f+1)/fps){ await addChunk(plan[nextChunk]); nextChunk+=1; } // eslint-disable-line no-await-in-loop
            if(onProgress&&f%3===0) onProgress(encodeProgress((f+1)/N,aSrc?(audioSec?audioDoneSec/audioSec:1):1,!!aSrc));
          }
          checkAbort();
          if(aSrc&&plan.length){
            while(nextChunk<plan.length){ await addChunk(plan[nextChunk]); nextChunk+=1; } // eslint-disable-line no-await-in-loop
          }else if(aSrc){
            if(onProgress) onProgress(encodeProgress(1,0,true));
            if(needsTrim){
              // No AudioBuffer constructor to slice with: one trimmed
              // offline render (the only remaining copy path).
              const ctx=new OfflineAudioContext(audio.numberOfChannels,Math.max(1,audioSamples),sr); const b=ctx.createBufferSource(); b.buffer=audio; b.connect(ctx.destination); b.start(); await aSrc.add(await ctx.startRendering());
            }else{
              await aSrc.add(audio);
            }
          }
          checkAbort();
          if(onProgress) onProgress(encodeProgress(1,1,!!aSrc));
          await out.finalize();
          // Cancel during finalize still discards the file (audit E-4).
          checkAbort();
        }catch(err){
          // Release encoder/buffer on ANY failure, not only cancel
          // (audit B-17), before fallback or rethrow.
          try{ await out.cancel(); }catch{ /* already finalized/cancelled */ }
          if(signal&&signal.aborted) throw cancelled();
          throw err;
        }
        const ext=format==='webm'?'webm':format==='mov'?'mov':'mp4';
        const blob=new Blob([target.buffer],{type:format==='webm'?'video/webm':format==='mov'?'video/quicktime':'video/mp4'});
        validateExportBlob(blob,{duration});
        onProgress&&onProgress(1);
        return {blob,ext,codec,estimate,fallbackUsed:false,warning:[warning,estimate.level!=='ok'?estimate.message:''].filter(Boolean).join(' ')||undefined};
      }catch(err){
        if(signal&&signal.aborted) throw cancelled();
        if(!allowFallback||(err&&err.__drawError)) throw err;
        if(onProgress){ try{ onProgress(0); }catch{ /* progress UI only */ } }
        try{
          return await recordFallback(err);
        }catch(fbErr){
          if(signal&&signal.aborted) throw cancelled();
          throw new Error(`Export failed (${err.message||err}) and the real-time fallback also failed (${fbErr.message||fbErr})`);
        }
      }
    }finally{
      await releaseWake();
    }
  },
  /* Decode an uploaded audio file with size/duration caps (audit
     B-15): an unbounded WAV/FLAC decode can OOM the tab and take the
     in-memory voice clips with it. Caps are generous (100 MB / 30 min
     by default) and overridable; pass 0 to disable a cap. */
  async decodeAudio(file,{maxBytes=100*1048576,maxDurationSec=1800}={}){
    if(maxBytes&&file&&file.size>maxBytes) throw new Error(`Audio file is too large (${Math.round(file.size/1048576)} MB, limit ${Math.round(maxBytes/1048576)} MB) — trim or compress it (MP3/AAC) and try again.`);
    const ac=new (window.AudioContext||window.webkitAudioContext)();
    try{
      const buf=await ac.decodeAudioData(await file.arrayBuffer());
      if(maxDurationSec&&buf.duration>maxDurationSec) throw new Error(`Audio is too long (${Math.round(buf.duration/60)} min, limit ${Math.round(maxDurationSec/60)} min) — trim it and try again.`);
      return buf;
    }finally{ ac.close(); }
  },

  sanitizeSVG(text){
    const doc=new DOMParser().parseFromString(text,'image/svg+xml'), svg=doc.documentElement;
    if(svg.nodeName!=='svg') throw new Error('Not a valid SVG file');
    svg.querySelectorAll('script,foreignObject').forEach(e=>e.remove());
    svg.querySelectorAll('*').forEach(e=>[...e.attributes].forEach(a=>{ if(/^on/i.test(a.name)||/javascript:/i.test(a.value)) e.removeAttribute(a.name); }));
    return svg;
  },

  TRADEMARKS:'apple,iphone,ipad,macbook,airpods,samsung,galaxy,nike,adidas,puma,reebok,coca-cola,coca cola,coke,pepsi,google,android,facebook,instagram,whatsapp,youtube,tiktok,twitter,amazon,alexa,microsoft,windows,xbox,playstation,sony,nintendo,lego,disney,marvel,pixar,barbie,mcdonalds,starbucks,tesla,bmw,mercedes,audi,toyota,honda,ferrari,lamborghini,porsche,rolex,gucci,louis vuitton,chanel,prada,ikea,netflix,spotify,uber,airbnb,visa,mastercard,paypal,canon,nikon,gopro,dji,intel,nvidia,oscar,olympic,olympics,fifa,nba,nfl,super bowl,pokemon,star wars,harry potter,minecraft,chatgpt,openai,midjourney,photoshop,illustrator,adobe,shutterstock,freepik,unsplash,velcro,jacuzzi,frisbee,post-it,band-aid,kleenex'.split(','),
  findTM(text){ const t=' '+String(text).toLowerCase().replace(/[^\p{L}\p{N}\- ]/gu,' ')+' '; return U.TRADEMARKS.filter(w=>t.includes(' '+w+' ')); }
};

