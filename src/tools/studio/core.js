/* Shared helpers for the Studio tools (plain-DOM tools mounted inside React pages). */
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences */
import JSZip from 'jszip';
export const U = {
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

  /* record a canvas into MP4 (if the browser supports it) or WebM. draw(t) is called with seconds. */
  async record(canvas,{fps=30,dur=5,draw,bitrate,audio,onProgress,onStart}){
    const types=['video/mp4;codecs=avc1.640033','video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm'];
    const type=types.find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t)); if(!type) throw new Error('This browser cannot record video — please use Chrome or Edge');
    const stream=canvas.captureStream(fps); if(audio) audio.getAudioTracks().forEach(t=>stream.addTrack(t));
    const rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:bitrate||Math.min(40e6,canvas.width*canvas.height*fps*0.12)});
    const chunks=[]; rec.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
    const stopped=new Promise(r=>rec.onstop=r);
    draw(0); rec.start(250); if(onStart) onStart(); const t0=performance.now();
    await new Promise(res=>{ const step=()=>{ const t=(performance.now()-t0)/1000; if(t>=dur){ draw(dur); res(); return; } draw(t); onProgress&&onProgress(t/dur); requestAnimationFrame(step); }; step(); });
    rec.stop(); await stopped;
    return {blob:new Blob(chunks,{type:type.split(';')[0]}),ext:type.includes('mp4')?'mp4':'webm'};
  },
  /* Frame-accurate video export with WebCodecs (Mediabunny). Renders faster
     than real time, exact fps, optional audio (AudioBuffer). Falls back to
     real-time MediaRecorder when WebCodecs is missing.
     draw(t) may be async; it must paint `canvas` for time t (seconds). */
  async encodeVideo(canvas,{fps=30,duration=5,draw,audio=null,format='mp4',quality='high',onProgress,signal}){
    const W=canvas.width&~1, H=canvas.height&~1;
    if(W!==canvas.width||H!==canvas.height){ canvas.width=W; canvas.height=H; }
    if(typeof window.VideoEncoder==='undefined'){
      // Real-time fallback must still carry the audio mix (voice/music):
      // play the buffer into a MediaStreamDestination and hand its tracks
      // to the recorder, starting in sync with the first recorded frame.
      let actx=null, srcNode=null, audioStream=null;
      if(audio){
        try{
          actx=new (window.AudioContext||window.webkitAudioContext)();
          const dest=actx.createMediaStreamDestination();
          srcNode=actx.createBufferSource(); srcNode.buffer=audio; srcNode.connect(dest);
          audioStream=dest.stream;
        }catch{ audioStream=null; }
      }
      try{
        return await U.record(canvas,{fps,dur:duration,draw:(t)=>{ draw(t); },audio:audioStream,onProgress,
          onStart:()=>{ if(srcNode){ if(actx.state==='suspended') actx.resume(); srcNode.start(0); } }});
      }finally{
        try{ srcNode&&srcNode.stop(); }catch{ /* already ended */ }
        if(actx) actx.close();
      }
    }
    const mb=await import('mediabunny');
    const fmt=format==='webm'?new mb.WebMOutputFormat():format==='mov'?new mb.MovOutputFormat():new mb.Mp4OutputFormat();
    const q={low:mb.QUALITY_LOW,medium:mb.QUALITY_MEDIUM,high:mb.QUALITY_HIGH,very:mb.QUALITY_VERY_HIGH}[quality]||mb.QUALITY_HIGH;
    const vCodecs=format==='webm'?['vp9','av1','vp8']:['avc','vp9','av1','hevc'];
    const codec=await mb.getFirstEncodableVideoCodec(fmt.getSupportedVideoCodecs().filter(c=>vCodecs.includes(c)),{width:W,height:H});
    if(!codec) throw new Error('This browser cannot encode video at this size — try a smaller size.');
    const target=new mb.BufferTarget(); const out=new mb.Output({format:fmt,target});
    const src=new mb.CanvasSource(canvas,{codec,quality:q}); out.addVideoTrack(src,{frameRate:fps});
    let aSrc=null;
    if(audio){ const ac=await mb.getFirstEncodableAudioCodec(fmt.getSupportedAudioCodecs(),{numberOfChannels:audio.numberOfChannels,sampleRate:audio.sampleRate});
      if(ac){ aSrc=new mb.AudioBufferSource({codec:ac,quality:mb.QUALITY_HIGH}); out.addAudioTrack(aSrc); } }
    await out.start();
    const N=Math.max(1,Math.round(duration*fps));
    for(let f=0;f<N;f+=1){
      if(signal&&signal.aborted){ await out.cancel(); throw new Error('Cancelled'); }
      const t=f/fps; await draw(t); await src.add(t,1/fps);
      if(onProgress&&f%3===0) onProgress(f/N);
    }
    if(aSrc){ const sr=audio.sampleRate, len=Math.min(audio.length,Math.round(duration*sr));
      const ctx=new OfflineAudioContext(audio.numberOfChannels,Math.max(1,len),sr); const b=ctx.createBufferSource(); b.buffer=audio; b.connect(ctx.destination); b.start(); await aSrc.add(await ctx.startRendering()); }
    await out.finalize(); onProgress&&onProgress(1);
    const ext=format==='webm'?'webm':format==='mov'?'mov':'mp4';
    return {blob:new Blob([target.buffer],{type:format==='webm'?'video/webm':format==='mov'?'video/quicktime':'video/mp4'}),ext};
  },
  async decodeAudio(file){ const ac=new (window.AudioContext||window.webkitAudioContext)(); try{ return await ac.decodeAudioData(await file.arrayBuffer()); } finally{ ac.close(); } },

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

