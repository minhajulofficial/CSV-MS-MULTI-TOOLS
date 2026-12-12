// Magic Layer Pro — engine (raw-SVG rebuild).
//
// One vision call returns a complete, hand-built SVG (named <g> layers,
// clean primitives, gradients, live <text>). This module then makes the
// result safe and production-ready, with no further AI involved:
//   * sanitises the SVG (no scripts, no external links),
//   * fills every photo region (<image data-crop>) with pixels cropped
//     from the SOURCE image, inside the clipping mask the model drew,
//   * removes the old baked-in text from those photo crops (push-pull
//     fill) so only the live, editable text remains on top,
//   * if the model drew no photo at all, asks once for photo outlines and
//     places the real photos itself (clipping masks), removing the flat
//     shapes the model drew over them,
//   * writes xlink:href so Adobe Illustrator finds the embedded photos,
//   * exports EPS (vector shapes, gradients, live text, clipped photos).
// "Mark photos" lets the user correct photo regions by hand (applyMarks).
//
// The vision call is injected (visionCall), so this file has no AI-client
// import: the page wires runVisionAi from aiApi.js.

export const MAX_SEND_DIM = 1568;
export const SVG_MAX_TOKENS = 32000;
const XL = 'http://www.w3.org/1999/xlink';

export function ilFix(t){
  const d=new DOMParser().parseFromString(t,'image/svg+xml');const r=d.documentElement;
  if(d.querySelector('parsererror')||r.tagName!=='svg')return t;
  r.setAttributeNS('http://www.w3.org/2000/xmlns/','xmlns:xlink',XL);
  for(const im of r.querySelectorAll('image,use')){const h=im.getAttribute('href');if(h){im.setAttributeNS(XL,'xlink:href',h);im.removeAttribute('href')}}
  const s=new XMLSerializer().serializeToString(d);
  return s.startsWith('<?xml')?s:'<?xml version="1.0" encoding="UTF-8"?>\n'+s;
}

export function buildSvgPrompt(it, { keepPhotos = true, font = 'Arial, Helvetica, sans-serif' } = {}) {
  const photo=keepPhotos
    ?`they must NEVER be redrawn with vector shapes. Keep each one as the REAL photo inside a clipping mask: in <defs> add <clipPath id="clip_Photo_N"> with one rect (with rx), polygon or path that follows the photo's visible outline (diagonal splits, hexagons, rounded corners, circles), and in the layer add <image id="Photo_N" x=".." y=".." width=".." height=".." preserveAspectRatio="none" data-crop="x,y,width,height" clip-path="url(#clip_Photo_N)"/> where the box is the bounding box of that outline. The app fills in the pixels from the original image; do not set href. Hero scenes, buildings, people, machines, vehicles, landscapes, globes with detail and 3D objects are photos.`
    :`draw a simplified vector version with shapes and gradients.`;
  return `You are an expert vector illustrator. Recreate the attached image as ONE complete, hand-built, fully editable SVG, the way a designer would rebuild it in Illustrator.
Canvas: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${it.w} ${it.h}"> — use the pixel coordinates of the attached image.
Rules:
- Output ONLY SVG code, starting with <svg and ending with </svg>. No markdown fences, no explanation.
- Top-level <g> layers with descriptive ids in drawing order (e.g. Layer_01_Background, Layer_02_Header, Layer_03_Sidebar, Layer_04_Hero, ...), and sub-groups with ids inside (Card_1, Nav_Item_3, Icon_Globe, ...).
- Panels, cards, bars, buttons, frames, dividers and badges: clean primitives (rect with rx, polygon, circle, ellipse, short paths) with linearGradient/radialGradient fills and strokes matching the colours and borders.
- Icons and logos: rebuild as simple vector shapes.
- ALL text as live <text> (one <tspan> per line) with the exact wording, same position, size, weight, colour and alignment. font-family="${String(font).replace(/"/g,"'")}".
- Glows and shadows: a few filters (feGaussianBlur / feDropShadow), used sparingly.
- Photographs and detailed illustrations that shapes cannot draw: ${photo}
- Keep positions and proportions close to the original. Gradients and filters go in <defs>. No scripts, no foreignObject, no external links.`;
}

export function closeTags(s){
  s=s.slice(0,s.lastIndexOf('>')+1);const st=[];const re=/<(\/?)([a-zA-Z][\w:.-]*)[^>]*?(\/?)>/g;let m;
  while((m=re.exec(s))){if(m[1]){const i=st.lastIndexOf(m[2]);if(i>=0)st.length=i}else if(!m[3])st.push(m[2])}
  return s+st.reverse().map(t=>`</${t}>`).join('');
}

function textBoxesOf(r,it){
  const host=document.createElement('div');host.style.cssText='position:fixed;left:-100000px;top:0;opacity:0;pointer-events:none';
  const vb=(r.getAttribute('viewBox')||`0 0 ${it.w} ${it.h}`).split(/[\s,]+/).map(Number);
  const live=document.importNode(r,true);live.setAttribute('width',vb[2]);live.setAttribute('height',vb[3]);host.appendChild(live);document.body.appendChild(host);
  const out=[];
  try{for(const t of live.querySelectorAll('text')){if(t.closest('defs'))continue;let bb,m;try{bb=t.getBBox();m=t.getCTM()}catch(e){continue}if(!bb||!m||bb.width<1)continue;
    const pts=[[bb.x,bb.y],[bb.x+bb.width,bb.y],[bb.x,bb.y+bb.height],[bb.x+bb.width,bb.y+bb.height]].map(([x,y])=>[m.a*x+m.c*y+m.e-vb[0],m.b*x+m.d*y+m.f-vb[1]]);
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);out.push({x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)})}}
  finally{host.remove()}
  return out;
}

function fillHoles(d,mask,w,h){
  // Pyramid of premultiplied colour + weight. Holes take the BILINEAR colour of
  // the coarser level (nearest-neighbour left visible blocks), then get smoothed.
  const L=[{w,h,c:new Float32Array(w*h*3),a:new Float32Array(w*h)}];
  for(let i=0;i<w*h;i++)if(!mask[i]){L[0].a[i]=1;L[0].c[i*3]=d[i*4];L[0].c[i*3+1]=d[i*4+1];L[0].c[i*3+2]=d[i*4+2]}
  while(L[L.length-1].w>1||L[L.length-1].h>1){const p=L[L.length-1],nw=Math.ceil(p.w/2),nh=Math.ceil(p.h/2),n={w:nw,h:nh,c:new Float32Array(nw*nh*3),a:new Float32Array(nw*nh)};
    for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){const i=y*p.w+x,j=(y>>1)*nw+(x>>1);n.a[j]+=p.a[i];n.c[j*3]+=p.c[i*3];n.c[j*3+1]+=p.c[i*3+1];n.c[j*3+2]+=p.c[i*3+2]}
    L.push(n);if(L.length>16)break}
  // normalise every level to plain colour where it has weight
  const top=L[L.length-1];for(let i=0;i<top.w*top.h;i++){const a=top.a[i]||1e-6;for(let k=0;k<3;k++)top.c[i*3+k]/=a;top.a[i]=1}
  for(let l=L.length-2;l>=0;l--){const p=L[l],q=L[l+1];
    const sample=(fx,fy,k)=>{const x0=Math.max(0,Math.min(q.w-1,Math.floor(fx))),y0=Math.max(0,Math.min(q.h-1,Math.floor(fy))),x1=Math.min(q.w-1,x0+1),y1=Math.min(q.h-1,y0+1),tx=Math.min(1,Math.max(0,fx-x0)),ty=Math.min(1,Math.max(0,fy-y0));
      const v00=q.c[(y0*q.w+x0)*3+k],v10=q.c[(y0*q.w+x1)*3+k],v01=q.c[(y1*q.w+x0)*3+k],v11=q.c[(y1*q.w+x1)*3+k];
      return (v00*(1-tx)+v10*tx)*(1-ty)+(v01*(1-tx)+v11*tx)*ty};
    for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){const i=y*p.w+x,t=Math.min(1,p.a[i]);const fx=(x+0.5)/2-0.5,fy=(y+0.5)/2-0.5;
      for(let k=0;k<3;k++){const own=p.a[i]>0?p.c[i*3+k]/p.a[i]:0;p.c[i*3+k]=t*own+(1-t)*sample(fx,fy,k)}p.a[i]=1}}
  const c=L[0].c;
  for(let pass=0;pass<4;pass++)for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(!mask[i])continue;
    for(let k=0;k<3;k++)c[i*3+k]=(c[i*3+k]*2+c[(i-1)*3+k]+c[(i+1)*3+k]+c[(i-w)*3+k]+c[(i+w)*3+k])/6}
  for(let i=0;i<w*h;i++)if(mask[i]){d[i*4]=c[i*3];d[i*4+1]=c[i*3+1];d[i*4+2]=c[i*3+2]}
}
function cropPhoto(it,x,y,w,h,tboxes){
  const k=it.ow/it.w,cw=Math.max(1,Math.round(w*k)),ch=Math.max(1,Math.round(h*k));
  const c=document.createElement('canvas');c.width=cw;c.height=ch;const g=c.getContext('2d');
  g.drawImage(it.bmp,x*k,y*k,w*k,h*k,0,0,cw,ch);
  const hits=(tboxes||[]).filter(t=>t.x<x+w&&t.x+t.w>x&&t.y<y+h&&t.y+t.h>y);
  if(hits.length){
    const id=g.getImageData(0,0,cw,ch),d=id.data,mask=new Uint8Array(cw*ch);const pad=Math.max(2,Math.round(3*k));
    for(const t of hits){
      // live text rarely sits exactly on the old letters: widen the search area around it
      const ex=.25*t.w+1.0*t.h,ey=1.0*t.h; // the model often places live text ~1 line away from the old letters
      const x0=Math.max(0,Math.floor((t.x-ex-x)*k)-pad),y0=Math.max(0,Math.floor((t.y-ey-y)*k)-pad),x1=Math.min(cw,Math.ceil((t.x+t.w+ex-x)*k)+pad),y1=Math.min(ch,Math.ceil((t.y+t.h+ey-y)*k)+pad);
      if(x1-x0<2||y1-y0<2)continue;
      // background = median of the box border; text = pixels clearly different from it
      const br=[];for(let xx=x0;xx<x1;xx++){br.push(y0*cw+xx,(y1-1)*cw+xx)}for(let yy=y0;yy<y1;yy++){br.push(yy*cw+x0,yy*cw+x1-1)}
      const med=[0,1,2].map(q=>{const v=br.map(i=>d[i*4+q]).sort((a,b)=>a-b);return v[v.length>>1]});
      const dist=[],idx=[];for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++){const i=yy*cw+xx;idx.push(i);dist.push(Math.hypot(d[i*4]-med[0],d[i*4+1]-med[1],d[i*4+2]-med[2]))}
      const srt=[...dist].sort((a,b)=>a-b),p95=srt[Math.floor(srt.length*.95)]||0,thr=Math.max(40,.42*p95);
      let n=0;const sel=new Uint8Array(idx.length);for(let j=0;j<idx.length;j++)if(dist[j]>thr){sel[j]=1;n++}
      if(n>.75*idx.length){for(const i of idx)mask[i]=1}
      else{const R=Math.max(2,Math.round(2*k)),bw=x1-x0;for(let j=0;j<idx.length;j++)if(sel[j]){const xx=x0+j%bw,yy=y0+Math.floor(j/bw);
        for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const X=xx+dx,Y=yy+dy;if(X>=x0&&X<x1&&Y>=y0&&Y<y1)mask[Y*cw+X]=1}}}
    }
    fillHoles(d,mask,cw,ch);g.putImageData(id,0,0);
  }
  return c.toDataURL('image/jpeg',.9);
}

function dropPhotoRedraws(r,boxes,it){
  // remove filled AI shapes that sit mostly inside a photo box (the AI redrawing the photo); text and outlines stay
  const host=document.createElement('div');host.style.cssText='position:fixed;left:-100000px;top:0;opacity:0;pointer-events:none';
  const vb=(r.getAttribute('viewBox')||`0 0 ${it.w} ${it.h}`).split(/[\s,]+/).map(Number);
  const live=document.importNode(r,true);live.setAttribute('width',vb[2]);live.setAttribute('height',vb[3]);host.appendChild(live);document.body.appendChild(host);
  const kill=new Set();
  try{
    const els=[...live.querySelectorAll('rect,circle,ellipse,polygon,polyline,path,line,use')];
    els.forEach((el,idx)=>{
      if(el.closest('defs,clipPath,mask,pattern,symbol,marker,#Layer_Photos'))return;
      const c=getComputedStyle(el);if(c.fill==='none'||c.fill==='transparent')return;
      let bb,m;try{bb=el.getBBox();m=el.getCTM()}catch(e){return}if(!bb||!m)return;
      const pts=[[bb.x,bb.y],[bb.x+bb.width,bb.y],[bb.x,bb.y+bb.height],[bb.x+bb.width,bb.y+bb.height]].map(([x,y])=>[m.a*x+m.c*y+m.e-vb[0],m.b*x+m.d*y+m.f-vb[1]]);
      const x0=Math.min(...pts.map(p=>p[0])),x1=Math.max(...pts.map(p=>p[0])),y0=Math.min(...pts.map(p=>p[1])),y1=Math.max(...pts.map(p=>p[1]));
      const A=(x1-x0)*(y1-y0);if(A<=1)return;
      let inter=0;for(const b of boxes){const ix=Math.max(0,Math.min(x1,b.x+b.w)-Math.max(x0,b.x)),iy=Math.max(0,Math.min(y1,b.y+b.h)-Math.max(y0,b.y));inter+=ix*iy}
      if(inter/A>.6)kill.add(idx);
    });
  }finally{host.remove()}
  const orig=[...r.querySelectorAll('rect,circle,ellipse,polygon,polyline,path,line,use')];
  kill.forEach(i=>{if(orig[i])orig[i].remove()});
}

export function cleanSvg(txt,it){
  const a=txt.indexOf('<svg');if(a<0)throw new Error('The AI did not return SVG code');
  let s=txt.slice(a);const b=s.lastIndexOf('</svg>');s=b>=0?s.slice(0,b+6):closeTags(s);
  const d=new DOMParser().parseFromString(s,'image/svg+xml');
  if(d.querySelector('parsererror')||d.documentElement.tagName!=='svg')throw new Error('The SVG came back broken. Try Redraw.');
  const r=d.documentElement;
  r.querySelectorAll('script,foreignObject,iframe,object,embed').forEach(n=>n.remove());
  for(const el of r.querySelectorAll('*'))for(const at of [...el.attributes]){
    if(/^on/i.test(at.name))el.removeAttribute(at.name);
    else if(/href$/i.test(at.name)&&!/^(#|data:image\/)/i.test(at.value.trim()))el.removeAttribute(at.name);
    else if(at.name==='style'&&/url\(\s*['"]?(?!#)/i.test(at.value))el.removeAttribute(at.name);
  }
  if(!r.getAttribute('viewBox'))r.setAttribute('viewBox',`0 0 ${it.w} ${it.h}`);
  r.setAttribute('xmlns','http://www.w3.org/2000/svg');
  r.setAttribute('width',it.ow);r.setAttribute('height',it.oh);
  const tboxes=r.querySelector('image[data-crop]')?textBoxesOf(r,it):[];
  for(const im of r.querySelectorAll('image[data-crop]')){
    const [x,y,w,h]=im.getAttribute('data-crop').split(',').map(Number);
    if(![x,y,w,h].every(Number.isFinite)||w<2||h<2){im.remove();continue}
    im.setAttribute('href',cropPhoto(it,x,y,w,h,tboxes));im.removeAttribute('data-crop');
  }
  r.querySelectorAll('image:not([href])').forEach(n=>{if(!n.getAttribute('xlink:href'))n.remove()});
  return ilFix(new XMLSerializer().serializeToString(d));
}

export function photoOutlinePrompt(it){
  return `List every photograph, 3D render, realistic illustration and detailed picture in the attached ${it.w}x${it.h} image (scenes, buildings, people, machines, vehicles, landscapes, detailed globes). Not flat panels, not text, not simple flat icons. For each give its visible outline as a polygon (4 to 8 points; follow diagonal splits, hexagons and rounded edges). Return ONLY JSON: {"photos":[{"name":"short_name","points":[[x,y],[x,y],...]}]} in ${it.w}x${it.h} pixel coordinates. At most 30.`;
}

export function parsePhotoOutlines(text,it){
  const t=String(text||''),a=t.indexOf('{'),z=t.lastIndexOf('}');if(a<0||z<a)return[];
  let j;try{j=JSON.parse(t.slice(a,z+1))}catch(e){return[]}
  return (j.photos||[]).map((p,i)=>{const pts=(p.points||[]).filter(q=>Array.isArray(q)&&q.length>=2&&Number.isFinite(+q[0])&&Number.isFinite(+q[1])).map(q=>[Math.min(it.w,Math.max(0,+q[0])),Math.min(it.h,Math.max(0,+q[1]))]);
    if(pts.length<3)return null;const xs=pts.map(q=>q[0]),ys=pts.map(q=>q[1]);const x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys)),w=Math.ceil(Math.max(...xs))-x,h=Math.ceil(Math.max(...ys))-y;
    return w>=12&&h>=12?{id:'Photo_'+(i+1)+'_'+String(p.name||'photo').replace(/[^A-Za-z0-9]+/g,'_').slice(0,24),x,y,w,h,pts}:null}).filter(Boolean).slice(0,30);
}

export function insertClippedPhotos(it,svg,boxes){
  const d=new DOMParser().parseFromString(svg,'image/svg+xml'),r=d.documentElement,NS='http://www.w3.org/2000/svg';
  dropPhotoRedraws(r,boxes,it);const tb=textBoxesOf(r,it);
  let defs=r.querySelector('defs');if(!defs){defs=d.createElementNS(NS,'defs');r.insertBefore(defs,r.firstChild)}
  const g=d.createElementNS(NS,'g');g.setAttribute('id','Layer_Photos');
  for(const b of boxes){
    const cp=d.createElementNS(NS,'clipPath');cp.setAttribute('id','clip_'+b.id);const pg=d.createElementNS(NS,'polygon');pg.setAttribute('points',b.pts.map(p=>p.map(v=>Math.round(v*10)/10).join(',')).join(' '));cp.appendChild(pg);defs.appendChild(cp);
    const im=d.createElementNS(NS,'image');for(const [a,v] of [['id',b.id],['x',b.x],['y',b.y],['width',b.w],['height',b.h],['preserveAspectRatio','none'],['clip-path',`url(#clip_${b.id})`],['href',cropPhoto(it,b.x,b.y,b.w,b.h,tb)]])im.setAttribute(a,v);g.appendChild(im)}
  const tops=[...r.children].filter(n=>n.tagName==='g');
  if(tops.length>1)r.insertBefore(g,tops[1]);else if(tops.length)r.insertBefore(g,tops[0].nextSibling);else r.appendChild(g);
  return ilFix(new XMLSerializer().serializeToString(d));
}

export function marksFromSvg(it,svg){
  const d=new DOMParser().parseFromString(svg,'image/svg+xml');
  return [...d.documentElement.querySelectorAll('image')].map(n=>({x:+n.getAttribute('x')||0,y:+n.getAttribute('y')||0,w:+n.getAttribute('width')||0,h:+n.getAttribute('height')||0})).filter(b=>b.w>=8&&b.h>=8&&b.w*b.h<.9*it.w*it.h);
}

export function applyMarks(it,svg,marks){
  const d=new DOMParser().parseFromString(svg,'image/svg+xml'),r=d.documentElement,NS='http://www.w3.org/2000/svg';
  r.querySelectorAll('image').forEach(n=>n.remove());
  const boxes=marks.map((b,i)=>({...b,id:'Photo_'+(i+1)}));
  dropPhotoRedraws(r,boxes,it);
  const g=d.createElementNS(NS,'g');g.setAttribute('id','Layer_Photos');
  const tb=textBoxesOf(r,it);
  for(const b of boxes){
    const im=d.createElementNS(NS,'image');im.setAttribute('id',b.id);im.setAttribute('x',b.x);im.setAttribute('y',b.y);im.setAttribute('width',b.w);im.setAttribute('height',b.h);im.setAttribute('preserveAspectRatio','none');im.setAttribute('href',cropPhoto(it,b.x,b.y,b.w,b.h,tb));g.appendChild(im)}
  const tops=[...r.children].filter(n=>n.tagName==='g');
  if(tops.length>1)r.insertBefore(g,tops[1]);else if(tops.length)r.insertBefore(g,tops[0].nextSibling);else r.appendChild(g);
  return ilFix(new XMLSerializer().serializeToString(d));
}

export async function svgToEps(svgText,title){
  const XL='http://www.w3.org/1999/xlink';
  const doc=new DOMParser().parseFromString(svgText,'image/svg+xml');
  const src=doc.documentElement;
  if(doc.querySelector('parsererror')||src.tagName!=='svg')throw new Error('Not a valid SVG');
  const vb=(src.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
  let W,H;if(vb.length===4&&vb.every(Number.isFinite)&&vb[2]>0&&vb[3]>0){W=vb[2];H=vb[3]}else{W=parseFloat(src.getAttribute('width'))||800;H=parseFloat(src.getAttribute('height'))||600}
  const host=document.createElement('div');
  host.style.cssText='position:fixed;left:-100000px;top:0;opacity:0;pointer-events:none;width:'+W+'px;height:'+H+'px';
  const svg=document.importNode(src,true);svg.setAttribute('width',W);svg.setAttribute('height',H);
  host.appendChild(svg);document.body.appendChild(host);
  const f=n=>{const v=Math.round(n*100)/100;return Object.is(v,-0)?'0':String(v)};
  const out=[];const P=s=>out.push(s);
  try{
    const skip=new Set(['defs','clipPath','mask','linearGradient','radialGradient','pattern','filter','symbol','marker','style','title','desc','metadata','script']);
    const rgb=s=>{const m=String(s).match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?/);if(!m)return null;let a=m[4]===undefined?1:parseFloat(m[4])/(m[4].endsWith('%')?100:1);return {c:[m[1]/255,m[2]/255,m[3]/255],a}};
    const cs=c=>c.map(v=>f(v)).join(' ');
    const mat=m=>`[${f(m.a)} ${f(m.b)} ${f(m.c)} ${f(m.d)} ${f(m.e)} ${f(m.f)}] concat`;
    const byId=id=>svg.querySelector('#'+CSS.escape(id));
    const urlId=v=>{const m=String(v).match(/url\(\s*["']?[^#"')]*#([^"')]+)["']?\s*\)/);return m?m[1]:null};

    // ---------- geometry -> ops [['M',x,y],['L',x,y],['C',...6],['Z']]
    function arc(x1,y1,rx,ry,phi,fa,fs,x2,y2){
      if(!rx||!ry)return[['L',x2,y2]];rx=Math.abs(rx);ry=Math.abs(ry);
      const p=phi*Math.PI/180,co=Math.cos(p),si=Math.sin(p),dx=(x1-x2)/2,dy=(y1-y2)/2,xp=co*dx+si*dy,yp=-si*dx+co*dy;
      let l=xp*xp/(rx*rx)+yp*yp/(ry*ry);if(l>1){l=Math.sqrt(l);rx*=l;ry*=l}
      const nu=rx*rx*ry*ry-rx*rx*yp*yp-ry*ry*xp*xp,de=rx*rx*yp*yp+ry*ry*xp*xp;
      let k=Math.sqrt(Math.max(0,nu/de));if(fa===fs)k=-k;
      const cxp=k*rx*yp/ry,cyp=-k*ry*xp/rx,cx=co*cxp-si*cyp+(x1+x2)/2,cy=si*cxp+co*cyp+(y1+y2)/2;
      const ang=(ux,uy,vx,vy)=>Math.atan2(ux*vy-uy*vx,ux*vx+uy*vy);
      const t1=ang(1,0,(xp-cxp)/rx,(yp-cyp)/ry);let dt=ang((xp-cxp)/rx,(yp-cyp)/ry,(-xp-cxp)/rx,(-yp-cyp)/ry);
      if(!fs&&dt>0)dt-=2*Math.PI;else if(fs&&dt<0)dt+=2*Math.PI;
      const n=Math.max(1,Math.ceil(Math.abs(dt)/(Math.PI/2)-1e-9)),d=dt/n,kk=4/3*Math.tan(d/4),r=[];
      const e=a=>[cx+rx*Math.cos(a)*co-ry*Math.sin(a)*si,cy+rx*Math.cos(a)*si+ry*Math.sin(a)*co];
      const dv=a=>[-rx*Math.sin(a)*co-ry*Math.cos(a)*si,-rx*Math.sin(a)*si+ry*Math.cos(a)*co];
      for(let j=0;j<n;j++){const a1=t1+j*d,a2=a1+d,p1=e(a1),p2=e(a2),d1=dv(a1),d2=dv(a2);r.push(['C',p1[0]+kk*d1[0],p1[1]+kk*d1[1],p2[0]-kk*d2[0],p2[1]-kk*d2[1],p2[0],p2[1]])}
      return r;
    }
    function pathOps(d){
      const t=String(d||'').match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g)||[];
      let i=0,cmd='',x=0,y=0,sx=0,sy=0,pc=null,pq=null;const o=[];
      const isC=s=>/^[a-zA-Z]$/.test(s),n=()=>parseFloat(t[i++]);
      while(i<t.length){
        if(isC(t[i]))cmd=t[i++];else if(!cmd)break;
        const rel=cmd!==cmd.toUpperCase(),C=cmd.toUpperCase(),bx=rel?x:0,by=rel?y:0;
        if(C==='Z'){o.push(['Z']);x=sx;y=sy;pc=pq=null;if(i<t.length&&!isC(t[i]))break;continue}
        if(i>=t.length||isC(t[i]))continue;
        if(C==='M'){x=bx+n();y=by+n();sx=x;sy=y;o.push(['M',x,y]);cmd=rel?'l':'L';pc=pq=null}
        else if(C==='L'){x=bx+n();y=by+n();o.push(['L',x,y]);pc=pq=null}
        else if(C==='H'){x=bx+n();o.push(['L',x,y]);pc=pq=null}
        else if(C==='V'){y=by+n();o.push(['L',x,y]);pc=pq=null}
        else if(C==='C'){const a=bx+n(),b=by+n(),c=bx+n(),e=by+n();x=bx+n();y=by+n();o.push(['C',a,b,c,e,x,y]);pc=[c,e];pq=null}
        else if(C==='S'){const a=pc?2*x-pc[0]:x,b=pc?2*y-pc[1]:y,c=bx+n(),e=by+n();x=bx+n();y=by+n();o.push(['C',a,b,c,e,x,y]);pc=[c,e];pq=null}
        else if(C==='Q'||C==='T'){let qx,qy;if(C==='Q'){qx=bx+n();qy=by+n()}else{qx=pq?2*x-pq[0]:x;qy=pq?2*y-pq[1]:y}
          const nx=bx+n(),ny=by+n();o.push(['C',x+2/3*(qx-x),y+2/3*(qy-y),nx+2/3*(qx-nx),ny+2/3*(qy-ny),nx,ny]);x=nx;y=ny;pq=[qx,qy];pc=null}
        else if(C==='A'){const rx=n(),ry=n(),ph=n(),fa=n(),fs=n(),nx=bx+n(),ny=by+n();o.push(...arc(x,y,rx,ry,ph,!!fa,!!fs,nx,ny));x=nx;y=ny;pc=pq=null}
        else break;
        if(!Number.isFinite(x)||!Number.isFinite(y))break;
      }
      return o;
    }
    const K=0.5522847498;
    function ellipseOps(cx,cy,rx,ry){return[['M',cx+rx,cy],['C',cx+rx,cy+K*ry,cx+K*rx,cy+ry,cx,cy+ry],['C',cx-K*rx,cy+ry,cx-rx,cy+K*ry,cx-rx,cy],['C',cx-rx,cy-K*ry,cx-K*rx,cy-ry,cx,cy-ry],['C',cx+K*rx,cy-ry,cx+rx,cy-K*ry,cx+rx,cy],['Z']]}
    function shapeOps(el){
      const t=el.tagName,A=k=>{try{return el[k].baseVal.value}catch(e){return parseFloat(el.getAttribute(k))||0}};
      if(t==='path')return pathOps(el.getAttribute('d'));
      if(t==='rect'){const x=A('x'),y=A('y'),w=A('width'),h=A('height');if(w<=0||h<=0)return[];
        let rx=parseFloat(el.getAttribute('rx')),ry=parseFloat(el.getAttribute('ry'));if(!(rx>0))rx=ry>0?ry:0;if(!(ry>0))ry=rx;rx=Math.min(rx,w/2);ry=Math.min(ry,h/2);
        if(!rx)return[['M',x,y],['L',x+w,y],['L',x+w,y+h],['L',x,y+h],['Z']];
        const kx=K*rx,ky=K*ry;
        return[['M',x+rx,y],['L',x+w-rx,y],['C',x+w-rx+kx,y,x+w,y+ry-ky,x+w,y+ry],['L',x+w,y+h-ry],['C',x+w,y+h-ry+ky,x+w-rx+kx,y+h,x+w-rx,y+h],['L',x+rx,y+h],['C',x+rx-kx,y+h,x,y+h-ry+ky,x,y+h-ry],['L',x,y+ry],['C',x,y+ry-ky,x+rx-kx,y,x+rx,y],['Z']]}
      if(t==='circle'){const r=A('r');return r>0?ellipseOps(A('cx'),A('cy'),r,r):[]}
      if(t==='ellipse'){const rx=A('rx'),ry=A('ry');return rx>0&&ry>0?ellipseOps(A('cx'),A('cy'),rx,ry):[]}
      if(t==='line')return[['M',A('x1'),A('y1')],['L',A('x2'),A('y2')]];
      if(t==='polygon'||t==='polyline'){const p=(el.getAttribute('points')||'').trim().split(/[\s,]+/).map(Number);const o=[];for(let i=0;i+1<p.length;i+=2)o.push([o.length?'L':'M',p[i],p[i+1]]);if(t==='polygon'&&o.length)o.push(['Z']);return o}
      return[];
    }
    const opsPS=o=>o.map(s=>s[0]==='M'?`${f(s[1])} ${f(s[2])} moveto`:s[0]==='L'?`${f(s[1])} ${f(s[2])} lineto`:s[0]==='C'?`${f(s[1])} ${f(s[2])} ${f(s[3])} ${f(s[4])} ${f(s[5])} ${f(s[6])} curveto`:'closepath').join('\n');

    // ---------- gradients -> shfill
    function gradAttr(g,name){let cur=g,guard=0;while(cur&&guard++<8){if(cur.hasAttribute(name))return cur.getAttribute(name);const h=cur.getAttribute('href')||cur.getAttributeNS(XL,'href');cur=h&&h[0]==='#'?byId(h.slice(1)):null}return null}
    function gradStops(g){let cur=g,guard=0;while(cur&&guard++<8){const s=[...cur.querySelectorAll('stop')];if(s.length)return s;const h=cur.getAttribute('href')||cur.getAttributeNS(XL,'href');cur=h&&h[0]==='#'?byId(h.slice(1)):null}return[]}
    function shading(g,el){
      const st=gradStops(g).map(s=>{let o=s.getAttribute('offset')||'0';o=o.trim().endsWith('%')?parseFloat(o)/100:parseFloat(o);const c=rgb(getComputedStyle(s).stopColor);return{o:Math.min(1,Math.max(0,o||0)),c:c?c.c:[0,0,0]}});
      if(!st.length)return null;
      for(let i=1;i<st.length;i++)if(st[i].o<st[i-1].o)st[i].o=st[i-1].o;
      if(st[0].o>0)st.unshift({o:0,c:st[0].c});if(st[st.length-1].o<1)st.push({o:1,c:st[st.length-1].c});
      if(st.length===1)st.push({o:1,c:st[0].c});
      for(let i=1;i<st.length;i++)if(st[i].o<=st[i-1].o)st[i].o=Math.min(1,st[i-1].o+1e-4);
      const fn=(a,b)=>`<< /FunctionType 2 /Domain [0 1] /C0 [${cs(a.c)}] /C1 [${cs(b.c)}] /N 1 >>`;
      let F;if(st.length===2)F=fn(st[0],st[1]);else{const fs=[],bd=[],en=[];for(let i=0;i<st.length-1;i++){fs.push(fn(st[i],st[i+1]));en.push('0 1');if(i)bd.push(f(st[i].o))}
        F=`<< /FunctionType 3 /Domain [0 1] /Functions [${fs.join(' ')}] /Bounds [${bd.join(' ')}] /Encode [${en.join(' ')}] >>`}
      const obb=(gradAttr(g,'gradientUnits')||'objectBoundingBox')==='objectBoundingBox';
      const L=(v,def,ax)=>{if(v==null||v==='')return def;v=String(v).trim();if(v.endsWith('%'))return parseFloat(v)/100*(obb?1:(ax==='x'?W:ax==='y'?H:Math.hypot(W,H)/Math.SQRT2));return parseFloat(v)};
      let pre='';
      if(obb){let b;try{b=el.getBBox()}catch(e){b=null}if(!b||!b.width||!b.height)return{pre:'',sh:null,flat:st[0].c};pre+=`[${f(b.width)} 0 0 ${f(b.height)} ${f(b.x)} ${f(b.y)}] concat\n`}
      try{const tl=g.gradientTransform&&g.gradientTransform.baseVal;const m=tl&&tl.numberOfItems?tl.consolidate().matrix:null;if(m)pre+=mat(m)+'\n'}catch(e){}
      let sh;
      if(g.tagName==='radialGradient'){const cx=L(gradAttr(g,'cx'),.5,'x'),cy=L(gradAttr(g,'cy'),.5,'y'),r=L(gradAttr(g,'r'),.5,'r'),fx=L(gradAttr(g,'fx'),cx,'x'),fy=L(gradAttr(g,'fy'),cy,'y');
        sh=`<< /ShadingType 3 /ColorSpace /DeviceRGB /Coords [${f(fx)} ${f(fy)} 0 ${f(cx)} ${f(cy)} ${f(r)}] /Extend [true true] /Function ${F} >> shfill`}
      else{const x1=L(gradAttr(g,'x1'),0,'x'),y1=L(gradAttr(g,'y1'),0,'y'),x2=L(gradAttr(g,'x2'),obb?1:W,'x'),y2=L(gradAttr(g,'y2'),0,'y');
        sh=`<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [${f(x1)} ${f(y1)} ${f(x2)} ${f(y2)}] /Extend [true true] /Function ${F} >> shfill`}
      return{pre,sh,flat:st[0].c};
    }
    function paint(value,el){
      if(!value||value==='none')return null;
      const id=urlId(value);
      if(id){const g=byId(id);if(g&&(g.tagName==='linearGradient'||g.tagName==='radialGradient'))return{grad:shading(g,el)};const m=String(value).match(/\)\s*(.+)$/);const c=m&&rgb(m[1]);return c?{c:c.c,a:c.a}:null}
      const c=rgb(value);if(!c||c.a===0)return null;return{c:c.c,a:c.a};
    }
    function opac(el){let o=1,n=el;while(n&&n!==svg){const v=parseFloat(getComputedStyle(n).opacity);if(Number.isFinite(v))o*=v;n=n.parentNode}return o}

    // ---------- text
    const MAP={'–':'-','—':'-','‘':"'",'’':"'",'“':'"','”':'"','•':'·','…':'...','→':'->','←':'<-',' ':' ','™':'TM','−':'-'};
    const psStr=s=>{let r='';for(const ch of s){const m=MAP[ch]!==undefined?MAP[ch]:ch;for(const c of m){const k=c.codePointAt(0);if(c==='('||c===')'||c==='\\')r+='\\'+c;else if(k>=32&&k<127)r+=c;else if(k>=160&&k<256)r+='\\'+k.toString(8).padStart(3,'0');else r+='?'}}return r};
    function textRuns(t){
      const leaves=[...t.querySelectorAll('tspan')].filter(s=>!s.querySelector('tspan'));
      const runs=[];
      if(!leaves.length)runs.push(t);else{runs.push(...leaves);for(const n of t.childNodes)if(n.nodeType===3&&n.textContent.trim()){runs.unshift(t);break}}
      return runs;
    }
    function emitText(t,m){
      for(const r of textRuns(t)){
        let s=r===t&&r.querySelector('tspan')?[...t.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(''):r.textContent;
        s=s.replace(/\s+/g,' ').trim();if(!s)continue;
        const c=getComputedStyle(r);if(c.display==='none'||c.visibility==='hidden')continue;
        const op=opac(r);if(op<.3)continue;
        let p;try{p=r.getStartPositionOfChar(0)}catch(e){continue}
        let len=0;try{len=r.getComputedTextLength()}catch(e){}
        const pt=paint(c.fill,r);const col=pt?(pt.c||(pt.grad&&pt.grad.flat)||[0,0,0]):null;if(!col)continue;
        const size=parseFloat(c.fontSize)||12,bold=(parseInt(c.fontWeight)||400)>=600;
        const anchor=c.textAnchor;
        const xs=anchor==='middle'?`(${psStr(s)}) stringwidth pop 2 div neg ${f(p.x+len/2)} add`:anchor==='end'?`(${psStr(s)}) stringwidth pop neg ${f(p.x+len)} add`:f(p.x);
        P(`gsave ${mat(m)} ${cs(col)} setrgbcolor /${bold?'OV-Bold':'OV-Reg'} findfont ${f(size)} scalefont setfont\n${xs} ${f(p.y)} translate 1 -1 scale 0 0 moveto (${psStr(s)}) show grestore`);
      }
    }
    // ---------- images
    async function emitImage(el,m){
      const href=(el.href&&el.href.baseVal)||el.getAttribute('href')||el.getAttributeNS(XL,'href');if(!href||!/^data:image\//.test(href))return;
      const A=k=>{try{return el[k].baseVal.value}catch(e){return 0}};const x=A('x'),y=A('y'),w=A('width'),h=A('height');if(w<=0||h<=0)return;
      const im=new Image();im.src=href;try{await im.decode()}catch(e){return}
      const s=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),iw=Math.max(1,Math.round(im.naturalWidth*s)),ih=Math.max(1,Math.round(im.naturalHeight*s));
      const c=document.createElement('canvas');c.width=iw;c.height=ih;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,iw,ih);g.drawImage(im,0,0,iw,ih);
      const d=g.getImageData(0,0,iw,ih).data,hx='0123456789abcdef';const lines=[];let line='';
      for(let i=0;i<d.length;i+=4){for(let k=0;k<3;k++){const v=d[i+k];line+=hx[v>>4]+hx[v&15]}if(line.length>=240){lines.push(line);line=''}}
      if(line)lines.push(line);
      let clip='';const cid=urlId(getComputedStyle(el).clipPath)||urlId(el.getAttribute('clip-path')||'');
      if(cid){const cp=byId(cid);if(cp&&cp.tagName==='clipPath'){const parts=[...cp.children].map(ch=>opsPS(shapeOps(ch))).filter(Boolean);if(parts.length)clip='newpath\n'+parts.join('\n')+'\nclip newpath\n'}}
      P(`gsave ${mat(m)}\n${clip}${f(x)} ${f(y)} translate ${f(w)} ${f(h)} scale\n${iw} ${ih} 8 [${iw} 0 0 ${ih} 0 0] currentfile /ASCIIHexDecode filter false 3 colorimage\n${lines.join('\n')}>\ngrestore`);
    }

    // ---------- walk
    async function walk(node){
      for(const el of node.children){
        const tag=el.tagName;if(skip.has(tag))continue;
        const c=getComputedStyle(el);if(c.display==='none')continue;
        if(tag==='g'||tag==='a'||tag==='svg'){await walk(el);continue}
        if(c.visibility==='hidden')continue;
        const m=el.getCTM();if(!m)continue;
        if(tag==='text'){emitText(el,m);continue}
        if(tag==='image'){await emitImage(el,m);continue}
        const ops=shapeOps(el);if(!ops.length)continue;
        const op=opac(el);
        const fp=(tag==='line'||(tag==='polyline'&&c.fill==='none'))?null:paint(c.fill,el),sp=paint(c.stroke,el);
        const fo=op*(parseFloat(c.fillOpacity)||0)*((fp&&fp.a)??1),so=op*(parseFloat(c.strokeOpacity)||0)*((sp&&sp.a)??1);
        const path=opsPS(ops),eo=c.fillRule==='evenodd';
        if(fp&&fo>=.35){
          if(fp.grad&&fp.grad.sh)P(`gsave ${mat(m)} newpath\n${path}\n${eo?'eoclip':'clip'} newpath\n${fp.grad.pre}${fp.grad.sh}\ngrestore`);
          else{const col=fp.c||(fp.grad&&fp.grad.flat);if(col)P(`gsave ${mat(m)} newpath\n${path}\n${cs(col)} setrgbcolor ${eo?'eofill':'fill'} grestore`)}
        }
        const sw=parseFloat(c.strokeWidth)||0;
        if(sp&&so>=.35&&sw>0){
          const lj={round:1,bevel:2}[c.strokeLinejoin]||0,lc={round:1,square:2}[c.strokeLinecap]||0;
          const da=c.strokeDasharray&&c.strokeDasharray!=='none'?`[${c.strokeDasharray.split(/[\s,]+/).map(v=>f(parseFloat(v)||0)).join(' ')}] 0 setdash`:'';
          const head=`gsave ${mat(m)} newpath\n${path}\n${f(sw)} setlinewidth ${lj} setlinejoin ${lc} setlinecap ${f(parseFloat(c.strokeMiterlimit)||4)} setmiterlimit ${da}`;
          if(sp.grad&&sp.grad.sh)P(`${head} strokepath clip newpath\n${sp.grad.pre}${sp.grad.sh}\ngrestore`);
          else{const col=sp.c||(sp.grad&&sp.grad.flat);if(col)P(`${head} ${cs(col)} setrgbcolor stroke grestore`)}
        }
      }
    }
    await walk(svg);
  }finally{host.remove()}
  const Wc=Math.ceil(W),Hc=Math.ceil(H);
  return `%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 ${Wc} ${Hc}
%%HiResBoundingBox: 0 0 ${f(W)} ${f(H)}
%%Title: ${String(title||'vector').replace(/[^\x20-\x7e]/g,'_')}
%%Creator: Ollete Vectorizer
%%LanguageLevel: 3
%%DocumentNeededResources: font ArialMT Arial-BoldMT
%%Pages: 1
%%EndComments
%%BeginProlog
/OVreenc { findfont dup length dict begin { 1 index /FID ne { def } { pop pop } ifelse } forall /Encoding ISOLatin1Encoding def currentdict end definefont pop } bind def
%%EndProlog
%%BeginSetup
/OV-Reg /ArialMT OVreenc
/OV-Bold /Arial-BoldMT OVreenc
%%EndSetup
%%Page: 1 1
save
0 ${f(H)} translate 1 -1 scale
${out.join('\n')}
restore
showpage
%%Trailer
%%EOF
`;
}


// ---------------------------------------------------------------------------
// Photo refinement (async, after the SVG exists)
// ---------------------------------------------------------------------------
// The model places photos and live text only approximately, so three
// problems survive cleanSvg: (1) old baked-in text inside a photo that the
// live text does not sit on, (2) a photo crop that spills over a panel next
// to it (logo box, sidebar), (3) a photo drawn below the card it belongs in.
// refinePhotos fixes them without AI:
//   * each photo moves to just above the smallest filled shape that contains
//     it (its card / frame), so it is neither hidden nor drawn over neighbours,
//   * an edge strip of the photo that runs under a large opaque panel next
//     to it is trimmed off,
//   * the crop is re-cut from the source and its baked-in text is found by
//     OCR (injected) and removed by inpainting (injected), with the
//     live-text heuristic as fallback.

const SHAPE_SEL = 'rect,circle,ellipse,polygon,polyline,path';

// OCR / inpaint engines load from a CDN; never let a slow load hang a run.
function withTimeout(promise, ms, label) {
  let t = null;
  return Promise.race([
    promise,
    new Promise((_, reject) => { t = setTimeout(() => reject(new Error(`${label} timed out`)), ms); }),
  ]).finally(() => clearTimeout(t));
}

function boxOfElement(el, vb) {
  let bb, m;
  try { bb = el.getBBox(); m = el.getCTM(); } catch (e) { return null; }
  if (!bb || !m) return null;
  const pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]]
    .map(([x, y]) => [m.a * x + m.c * y + m.e - vb[0], m.b * x + m.d * y + m.f - vb[1]]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

const inter = (a, b) => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
};
const contains = (outer, inner, tol) => outer.x <= inner.x + tol && outer.y <= inner.y + tol
  && outer.x + outer.w >= inner.x + inner.w - tol && outer.y + outer.h >= inner.y + inner.h - tol;

/** Same push-pull fill as the heuristic, for whole boxes (inpaint fallback). */
export function fillBoxesOnCanvas(canvas, boxes) {
  const g = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const id = g.getImageData(0, 0, w, h);
  const mask = new Uint8Array(w * h);
  for (const b of boxes) {
    const x0 = Math.max(0, Math.floor(b.x)), y0 = Math.max(0, Math.floor(b.y));
    const x1 = Math.min(w, Math.ceil(b.x + b.w)), y1 = Math.min(h, Math.ceil(b.y + b.h));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) mask[y * w + x] = 1;
  }
  fillHoles(id.data, mask, w, h);
  g.putImageData(id, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.9);
}

/**
 * ocr(canvas) -> Promise<[{x,y,w,h}]> boxes of text in canvas pixels (optional)
 * inpaint(canvas, boxes) -> Promise<dataUrl> (optional; falls back to a fill)
 * onProgress(label)
 */
export async function refinePhotos(it, svg, { ocr, inpaint, onProgress } = {}) {
  const say = (l) => { if (typeof onProgress === 'function') onProgress(l); };
  const d = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const r = d.documentElement;
  if (d.querySelector('parsererror') || r.tagName !== 'svg') return svg;
  const photos = [...r.querySelectorAll('image')];
  if (!photos.length || !it || !it.bmp) return svg;
  const vb = (r.getAttribute('viewBox') || `0 0 ${it.w} ${it.h}`).split(/[\s,]+/).map(Number);
  const W = vb[2] || it.w, H = vb[3] || it.h;

  // ---- measure everything once on a mounted copy (same element order as d)
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;opacity:0;pointer-events:none';
  const live = document.importNode(r, true);
  live.setAttribute('width', W); live.setAttribute('height', H);
  host.appendChild(live); document.body.appendChild(host);
  const shapesD = [...r.querySelectorAll(SHAPE_SEL)];
  const shapesL = [...live.querySelectorAll(SHAPE_SEL)];
  const imagesL = [...live.querySelectorAll('image')];
  const shapeInfo = [];
  const photoInfo = [];
  try {
    shapesL.forEach((el, i) => {
      if (el.closest('defs,clipPath,mask,pattern,symbol,marker')) return;
      const c = getComputedStyle(el);
      if (c.fill === 'none' || c.fill === 'transparent' || c.display === 'none') return;
      const op = parseFloat(c.opacity) * parseFloat(c.fillOpacity || '1');
      const b = boxOfElement(el, vb);
      if (b && b.w > 2 && b.h > 2) shapeInfo.push({ i, b, opaque: op >= 0.85 });
    });
    imagesL.forEach((el, i) => {
      const b = boxOfElement(el, vb);
      photoInfo.push({ i, b });
    });
  } finally { host.remove(); }

  const order = new Map();
  [...r.querySelectorAll('*')].forEach((el, n) => order.set(el, n));
  const canvasArea = W * H;

  photos.forEach((im, pi) => {
    const P = photoInfo[pi] && photoInfo[pi].b;
    if (!P || P.w < 4 || P.h < 4) return;
    // (3) container: the smallest filled shape that holds the photo
    let best = null;
    for (const s of shapeInfo) {
      const el = shapesD[s.i];
      if (!el || el.contains(im)) continue;
      if (!contains(s.b, P, 4)) continue;
      const a = s.b.w * s.b.h;
      if (a >= canvasArea * 0.97) continue; // the page background: not a container
      if (!best || a < best.a) best = { el, a, b: s.b };
    }
    if (best && (order.get(best.el) || 0) > (order.get(im) || 0)) {
      // container is drawn after the photo and would hide it: move photo above it
      const node = im.parentNode && im.parentNode.tagName === 'g' && im.parentNode.children.length === 1 ? im.parentNode : im;
      best.el.parentNode.insertBefore(node, best.el.nextSibling);
    }
    // (2) trim edge strips that run under a large opaque neighbour
    let x0 = P.x, y0 = P.y, x1 = P.x + P.w, y1 = P.y + P.h;
    for (const s of shapeInfo) {
      if (!s.opaque) continue;
      const el = shapesD[s.i];
      if (!el || el === (best && best.el) || el.contains(im)) continue;
      if (contains(s.b, P, 4) || contains(P, s.b, 0)) continue;
      if (s.b.w * s.b.h < canvasArea * 0.004) continue;
      const I = inter(s.b, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      if (!I) continue;
      const pw = x1 - x0, ph = y1 - y0;
      if (I.h >= 0.7 * ph && I.w <= 0.35 * pw) {
        if (I.x <= x0 + 2) x0 = I.x + I.w; else if (I.x + I.w >= x1 - 2) x1 = I.x;
      } else if (I.w >= 0.7 * pw && I.h <= 0.35 * ph) {
        if (I.y <= y0 + 2) y0 = I.y + I.h; else if (I.y + I.h >= y1 - 2) y1 = I.y;
      }
    }
    if (x1 - x0 >= 8 && y1 - y0 >= 8 && (x0 !== P.x || y0 !== P.y || x1 !== P.x + P.w || y1 !== P.y + P.h)) {
      // the photo element may carry a transform; adjust in its own units only when it has none
      if (!im.getAttribute('transform') && !(im.parentNode && im.parentNode.getAttribute && im.parentNode.getAttribute('transform'))) {
        const ix = parseFloat(im.getAttribute('x')) || 0, iy = parseFloat(im.getAttribute('y')) || 0;
        const iw = parseFloat(im.getAttribute('width')) || P.w, ih = parseFloat(im.getAttribute('height')) || P.h;
        const sx = iw / P.w, sy = ih / P.h;
        im.setAttribute('x', ix + (x0 - P.x) * sx);
        im.setAttribute('y', iy + (y0 - P.y) * sy);
        im.setAttribute('width', (x1 - x0) * sx);
        im.setAttribute('height', (y1 - y0) * sy);
        photoInfo[pi].b = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
    }
  });

  // (1) re-cut each photo from the source and remove its baked-in text
  const tboxes = textBoxesOf(r, it);
  const k = it.ow / it.w;
  let ocrBroken = false; // one failed/timed-out OCR load: skip it for the other photos
  for (let pi = 0; pi < photos.length; pi++) {
    const im = photos[pi];
    const P = photoInfo[pi] && photoInfo[pi].b;
    if (!P || P.w < 8 || P.h < 8) continue;
    if (im.getAttribute('transform') || (im.parentNode && im.parentNode.getAttribute && im.parentNode.getAttribute('transform'))) continue;
    say(`Cleaning photo ${pi + 1} of ${photos.length}…`);
    const cw = Math.max(1, Math.round(P.w * k)), ch = Math.max(1, Math.round(P.h * k));
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    c.getContext('2d').drawImage(it.bmp, P.x * k, P.y * k, P.w * k, P.h * k, 0, 0, cw, ch);
    let url = null;
    if (typeof ocr === 'function' && !ocrBroken) {
      try {
        // first call also loads the OCR engine, so it gets longer
        const found = (await withTimeout(Promise.resolve(ocr(c)), pi === 0 ? 45000 : 25000, 'OCR')) || [];
        if (found.length) {
          const pad = (b) => { const m = Math.max(3, b.h * 0.35); return { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m }; };
          const boxes = found.map(pad);
          if (typeof inpaint === 'function') {
            try { url = await withTimeout(Promise.resolve(inpaint(c, boxes)), 30000, 'Inpaint'); } catch (e) { url = null; }
          }
          if (!url) url = fillBoxesOnCanvas(c, boxes);
        }
      } catch (e) { url = null; ocrBroken = true; }
    }
    if (!url) url = cropPhoto(it, P.x, P.y, P.w, P.h, tboxes);
    im.removeAttribute('href');
    im.removeAttributeNS(XL, 'href');
    im.setAttribute('href', url);
  }
  return ilFix(new XMLSerializer().serializeToString(d));
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

export class StoppedError extends Error {
  constructor() { super('Stopped by you.'); this.name = 'StoppedError'; }
}

/** Decode a File into the context the engine works on. */
export async function prepareImage(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, MAX_SEND_DIM / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const dataUrl = c.toDataURL('image/jpeg', 0.92);
  return { bmp, w, h, ow: bmp.width, oh: bmp.height, base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' };
}

function stripFences(t) {
  return String(t || '').replace(/^\s*```[a-zA-Z]*\s*/, '').replace(/```\s*$/, '');
}

// Join a continuation onto what we have: drop any text the model repeated.
function stitch(acc, more) {
  const tail = acc.slice(-600);
  for (let n = Math.min(tail.length, more.length); n >= 12; n--) {
    if (tail.endsWith(more.slice(0, n))) return acc + more.slice(n);
  }
  return acc + more;
}

/**
 * Rebuild one image as a layered SVG.
 * visionCall(prompt, base64, mimeType, { maxTokens }) -> Promise<{ text }>
 * onProgress(label, chars) — progress text for the UI.
 * isStopped() — checked between calls.
 * Returns { svg, ctx, photoMode } where photoMode is 'model' | 'placed' | 'none'.
 */
export async function rebuildSvg(file, { keepPhotos = true, font, visionCall, onProgress, isStopped, ocr, inpaint } = {}) {
  const say = (l, n) => { if (typeof onProgress === 'function') onProgress(l, n); };
  const stop = () => { if (typeof isStopped === 'function' && isStopped()) throw new StoppedError(); };
  say('Preparing image…');
  const ctx = await prepareImage(file);
  const prompt = buildSvgPrompt(ctx, { keepPhotos, font });
  stop();
  say('AI is drawing the vector…');
  let acc = stripFences((await visionCall(prompt, ctx.base64, ctx.mimeType, { maxTokens: SVG_MAX_TOKENS })).text);
  // Long designs can hit the provider's output limit: ask for the rest (twice at most).
  for (let round = 0; round < 2 && acc.includes('<svg') && !acc.includes('</svg>'); round++) {
    stop();
    say(`Continuing the drawing… (${acc.length.toLocaleString()} characters so far)`, acc.length);
    const cont = `${prompt}\n\nYour previous answer was cut off. It ended exactly with:\n<<<\n${acc.slice(-1500)}\n>>>\nContinue the SVG code exactly from where it stopped. Output ONLY the remaining code (no repetition, no explanation) and finish with </svg>.`;
    const more = stripFences((await visionCall(cont, ctx.base64, ctx.mimeType, { maxTokens: SVG_MAX_TOKENS })).text);
    if (!more.trim()) break;
    acc = stitch(acc, more);
  }
  stop();
  say('Placing photos and cleaning…');
  let svg = cleanSvg(acc, ctx);
  let photoMode = keepPhotos ? 'model' : 'none';
  if (keepPhotos && !/<image[\s>]/.test(svg)) {
    stop();
    say('Finding photos…');
    try {
      const out = await visionCall(photoOutlinePrompt(ctx), ctx.base64, ctx.mimeType, { maxTokens: 2048 });
      const boxes = parsePhotoOutlines(out.text, ctx);
      if (boxes.length) { svg = insertClippedPhotos(ctx, svg, boxes); photoMode = 'placed'; }
    } catch (e) {
      if (e instanceof StoppedError) throw e;
      // photo fallback is best-effort: keep the vector result
    }
  }
  if (keepPhotos && /<image[\s>]/.test(svg)) {
    stop();
    say('Removing old text from photos…');
    try { svg = await refinePhotos(ctx, svg, { ocr, inpaint, onProgress: (l) => say(l) }); } catch (e) { /* keep the unrefined result */ }
  }
  return { svg, ctx, photoMode };
}

/** Counts for the result panel. */
export function svgStats(svg) {
  const d = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const r = d.documentElement;
  const cnt = (q) => r.querySelectorAll(q).length;
  return {
    shapes: cnt('rect,circle,ellipse,polygon,polyline,path,line'),
    texts: cnt('text'),
    gradients: cnt('linearGradient,radialGradient'),
    photos: cnt('image'),
    groups: cnt('g[id]'),
    layers: [...r.children].filter((n) => n.tagName === 'g').map((g, i) => ({ id: g.id || `Layer ${i + 1}`, count: g.querySelectorAll('*').length, hidden: g.getAttribute('display') === 'none' })),
  };
}

/** Show/hide one top-level layer. */
export function setLayerVisible(svg, index, visible) {
  const d = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const g = [...d.documentElement.children].filter((n) => n.tagName === 'g')[index];
  if (!g) return svg;
  if (visible) g.removeAttribute('display'); else g.setAttribute('display', 'none');
  return ilFix(new XMLSerializer().serializeToString(d));
}

/** Old SVGs: make their embedded photos visible to Illustrator. */
export function fixSvgForIllustrator(text) { return ilFix(text); }
