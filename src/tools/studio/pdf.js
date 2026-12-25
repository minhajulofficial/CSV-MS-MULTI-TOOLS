import { U } from './core';
import { PDFDocument, degrees, rgb, StandardFonts } from 'pdf-lib';

let _pdfjs=null;
async function pdfjs(){
  if(_pdfjs) return _pdfjs;
  const lib=await import('pdfjs-dist/build/pdf.mjs');
  lib.GlobalWorkerOptions.workerSrc=`https://unpkg.com/pdfjs-dist@${lib.version||'5.6.205'}/build/pdf.worker.min.mjs`;
  _pdfjs=lib; return lib;
}
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */
export function mount(root){
  const OPS={
    merge:{n:'Merge PDFs',multi:true,f:''},
    split:{n:'Split into single pages',f:''},
    extract:{n:'Extract pages',f:'range'},
    remove:{n:'Delete pages',f:'range'},
    reorder:{n:'Reorder pages (e.g. 3,1,2)',f:'order'},
    rotate:{n:'Rotate pages',f:'range,angle'},
    img2pdf:{n:'Images → PDF',multi:true,img:true,f:'pagesize,margin'},
    pdf2img:{n:'PDF → JPG/PNG',f:'range,dpi,imgfmt'},
    watermark:{n:'Text watermark',f:'text,opacity,size'},
    numbers:{n:'Add page numbers',f:'pos,size'},
    compress:{n:'Compress (pages become JPG; text is no longer selectable)',f:'dpi,quality'},
    meta:{n:'Edit metadata (Title / Author / Keywords)',f:'meta'},
    blank:{n:'Insert blank page',f:'after'},
    duplicate:{n:'Duplicate pages',f:'range'},
    info:{n:'PDF info',f:''}
  };
  const F={range:`<label>Pages (e.g. 1-3,5,8-)<input data-k="range" value="1-"></label>`,order:`<label>New order<input data-k="order" placeholder="3,1,2,4-"></label>`,
    angle:`<label>Angle<select data-k="angle"><option>90</option><option>180</option><option>270</option></select></label>`,
    pagesize:`<label>Page size<select data-k="ps"><option value="fit">Same as image</option><option value="a4">A4</option><option value="letter">Letter</option></select></label>`,
    margin:`<label>Margin (pt)<input type="number" data-k="margin" value="0" style="width:80px"></label>`,
    dpi:`<label>DPI<input type="number" data-k="dpi" value="150" style="width:80px"></label>`,imgfmt:`<label>Format<select data-k="imgfmt"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option></select></label>`,
    quality:`<label>JPG quality<input type="number" data-k="quality" value="0.7" step="0.05" style="width:80px"></label>`,
    text:`<label style="flex:1">Text<input data-k="text" value="SAMPLE"></label>`,opacity:`<label>Opacity<input type="number" data-k="opacity" value="0.2" step="0.05" style="width:80px"></label>`,
    size:`<label>Font size<input type="number" data-k="size" value="48" style="width:80px"></label>`,
    pos:`<label>Position<select data-k="pos"><option value="bc">Bottom centre</option><option value="br">Bottom right</option><option value="tr">Top right</option></select></label>`,
    meta:`<label>Title<input data-k="title"></label><label>Author<input data-k="author"></label><label style="flex:1">Keywords<input data-k="keywords"></label><label>Subject<input data-k="subject"></label>`,
    after:`<label>After page (0 = at start)<input type="number" data-k="after" value="0" style="width:80px"></label>`};
  root.innerHTML=`<div class="sub">${Object.keys(OPS).length} operations — all offline in your browser (pdf-lib + pdf.js). Files never leave your computer.</div>
   <div class="card row"><label style="flex:1">Operation<select class="op">${Object.entries(OPS).map(([k,o])=>`<option value="${k}">${o.n}</option>`).join('')}</select></label></div>
   <div class="card dz"></div><div class="card row ctrls"></div><div class="card row"><button data-a="run">▶ Run</button><span class="st small muted"></span></div><div class="card out small" style="display:none"></div>`;
    let files=[]; const opSel=U.$('.op',root), ctr=U.$('.ctrls',root), dz=U.$('.dz',root), st=U.$('.st',root), outEl=U.$('.out',root);
  const setup=()=>{ const o=OPS[opSel.value]; files=[]; dz.innerHTML=''; outEl.style.display='none';
    dz.append(U.drop({multiple:!!o.multi,accept:o.img?'image/jpeg,image/png':'application/pdf',label:o.img?'Add images (in order)':o.multi?'Add PDFs (in order)':'Add a PDF',onFiles:f=>{ files=f; st.textContent=f.map(x=>x.name).join(', '); }}));
    ctr.innerHTML=o.f?o.f.split(',').map(k=>F[k]).join(''):'<span class="muted small">No settings needed</span>'; st.textContent=''; };
  opSel.onchange=setup; setup();
  const parse=(s,n)=>{ const out=[]; String(s||'').split(',').map(x=>x.trim()).filter(Boolean).forEach(p=>{ const m=p.match(/^(\d*)\s*-\s*(\d*)$/);
    if(m){ const a=m[1]?+m[1]:1, b=m[2]?+m[2]:n; for(let i=a;i<=Math.min(b,n);i++) out.push(i-1); } else if(+p>=1&&+p<=n) out.push(+p-1); }); return out; };
  const load=async f=>PDFDocument.load(await f.arrayBuffer(),{ignoreEncryption:true});
  const save=async(doc,name)=>U.download(new Blob([await doc.save()],{type:'application/pdf'}),name);
  const nm=s=>U.base(files[0].name)+s;
  async function render(file,pages,dpi,type,q){ const pdf=await (await pdfjs()).getDocument({data:await file.arrayBuffer()}).promise, out=[];
    for(const i of pages){ st.textContent=`Rendering page ${i+1}…`; const pg=await pdf.getPage(i+1), vp=pg.getViewport({scale:dpi/72}), c=U.canvas(Math.ceil(vp.width),Math.ceil(vp.height)), x=c.getContext('2d');
      x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); await pg.render({canvasContext:x,viewport:vp}).promise; out.push({i,c,blob:await U.canvasBlob(c,type,q),w:vp.width*72/dpi,h:vp.height*72/dpi}); }
    return out; }
  U.$('[data-a="run"]',root).onclick=async e=>{
    if(!files.length) return U.toast('Add a file first'); if(!PDFDocument) return U.toast('PDF library failed to load');
    const op=opSel.value, v=U.vals(ctr); e.target.disabled=true; st.textContent='Working…';
    try{
      if(op==='merge'){ const out=await PDFDocument.create(); for(const f of files){ const d=await load(f); (await out.copyPages(d,d.getPageIndices())).forEach(p=>out.addPage(p)); } await save(out,'merged.pdf'); }
      if(op==='split'){ const d=await load(files[0]), z=[]; for(const i of d.getPageIndices()){ const o=await PDFDocument.create(); o.addPage((await o.copyPages(d,[i]))[0]); z.push({name:nm(`_page${i+1}.pdf`),blob:new Blob([await o.save()])}); } await U.zip(z,nm('_split.zip')); }
      if(['extract','reorder','duplicate'].includes(op)){ const d=await load(files[0]), n=d.getPageCount(); let idx=parse(op==='reorder'?v.order:v.range,n);
        if(op==='duplicate'){ const set=new Set(idx); idx=[]; for(let i=0;i<n;i++){ idx.push(i); if(set.has(i)) idx.push(i); } }
        if(!idx.length) throw new Error('Page numbers are not valid'); const o=await PDFDocument.create(); (await o.copyPages(d,idx)).forEach(p=>o.addPage(p)); await save(o,nm(`_${op}.pdf`)); }
      if(op==='remove'){ const d=await load(files[0]); parse(v.range,d.getPageCount()).sort((a,b)=>b-a).forEach(i=>d.removePage(i)); await save(d,nm('_removed.pdf')); }
      if(op==='rotate'){ const d=await load(files[0]), ps=d.getPages(); parse(v.range,ps.length).forEach(i=>ps[i].setRotation(degrees((ps[i].getRotation().angle+ +v.angle)%360))); await save(d,nm('_rotated.pdf')); }
      if(op==='img2pdf'){ const o=await PDFDocument.create(), m=v.margin||0;
        for(const f of files){ const b=await f.arrayBuffer(), im=/png/.test(f.type)?await o.embedPng(b):await o.embedJpg(b);
          let [W,H]=v.ps==='a4'?[595.28,841.89]:v.ps==='letter'?[612,792]:[im.width+2*m,im.height+2*m]; if(v.ps!=='fit'&&im.width>im.height) [W,H]=[H,W];
          const s=Math.min((W-2*m)/im.width,(H-2*m)/im.height), p=o.addPage([W,H]); p.drawImage(im,{x:(W-im.width*s)/2,y:(H-im.height*s)/2,width:im.width*s,height:im.height*s}); }
        await save(o,'images.pdf'); }
      if(op==='pdf2img'){ const d=await load(files[0]), r=await render(files[0],parse(v.range,d.getPageCount()),v.dpi||150,v.imgfmt,.92), ex=v.imgfmt==='image/png'?'png':'jpg';
        if(r.length===1) U.download(r[0].blob,nm(`_p${r[0].i+1}.${ex}`)); else await U.zip(r.map(x=>({name:nm(`_p${x.i+1}.${ex}`),blob:x.blob})),nm('_images.zip')); }
      if(op==='compress'){ const d=await load(files[0]), r=await render(files[0],d.getPageIndices(),v.dpi||110,'image/jpeg',v.quality||.7), o=await PDFDocument.create();
        for(const x of r){ const im=await o.embedJpg(await x.blob.arrayBuffer()), p=o.addPage([x.w,x.h]); p.drawImage(im,{x:0,y:0,width:x.w,height:x.h}); }
        const bytes=await o.save(); st.textContent=`${(files[0].size/1024).toFixed(0)}KB → ${(bytes.length/1024).toFixed(0)}KB`; U.download(new Blob([bytes]),nm('_compressed.pdf')); }
      if(op==='watermark'){ const d=await load(files[0]), font=await d.embedFont(StandardFonts.HelveticaBold);
        d.getPages().forEach(p=>{ const {width:w,height:h}=p.getSize(), tw=font.widthOfTextAtSize(v.text,v.size); p.drawText(v.text,{x:w/2-tw/2*0.7,y:h/2-tw/2*0.7,size:v.size,font,color:rgb(.5,.5,.5),opacity:v.opacity,rotate:degrees(45)}); });
        await save(d,nm('_watermarked.pdf')); }
      if(op==='numbers'){ const d=await load(files[0]), font=await d.embedFont(StandardFonts.Helvetica), ps=d.getPages(), sz=Math.min(v.size,24);
        ps.forEach((p,i)=>{ const {width:w,height:h}=p.getSize(), t=`${i+1} / ${ps.length}`, tw=font.widthOfTextAtSize(t,sz); const x=v.pos==='bc'?w/2-tw/2:w-tw-30, y=v.pos==='tr'?h-30:20; p.drawText(t,{x,y,size:sz,font,color:rgb(.2,.2,.2)}); });
        await save(d,nm('_numbered.pdf')); }
      if(op==='meta'){ const d=await load(files[0]); if(v.title)d.setTitle(v.title); if(v.author)d.setAuthor(v.author); if(v.subject)d.setSubject(v.subject); if(v.keywords)d.setKeywords(v.keywords.split(',').map(s=>s.trim())); d.setProducer('StockForge Studio'); await save(d,nm('_meta.pdf')); }
      if(op==='blank'){ const d=await load(files[0]), ref=d.getPage(Math.max(0,Math.min(d.getPageCount()-1,(v.after||1)-1))).getSize(); d.insertPage(Math.min(v.after||0,d.getPageCount()),[ref.width,ref.height]); await save(d,nm('_blank.pdf')); }
      if(op==='info'){ const d=await load(files[0]); outEl.style.display='block';
        outEl.innerHTML=`<b>${U.esc(files[0].name)}</b><br>Pages: ${d.getPageCount()} · Size: ${(files[0].size/1024).toFixed(1)}KB<br>Title: ${U.esc(d.getTitle()||'-')} · Author: ${U.esc(d.getAuthor()||'-')} · Producer: ${U.esc(d.getProducer()||'-')}<br>`+
          d.getPages().slice(0,50).map((p,i)=>{ const s=p.getSize(); return `Page ${i+1}: ${s.width.toFixed(0)}×${s.height.toFixed(0)}pt (${(s.width/72*25.4).toFixed(0)}×${(s.height/72*25.4).toFixed(0)}mm)`; }).join('<br>'); }
      if(op!=='compress') st.textContent='Done ✓';
    }catch(err){ st.innerHTML=`<span class="bad">${U.esc(err.message)}</span>`; }
    e.target.disabled=false;
  };
}
