import { U } from './core';
import { MORE } from './background_more';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */
/* Background Maker — vector-first procedural generators (SVG + PNG/JPG export, batch variations) */
const f=n=>Math.round(n*10)/10;
const pick=(R,a)=>a[Math.floor(R()*a.length)];
const cols=P=>P.slice(1);
function smooth(pts,closed=true){
  const n=pts.length, g=i=>closed?pts[(i+n)%n]:pts[Math.max(0,Math.min(n-1,i))];
  let d=`M${f(pts[0][0])},${f(pts[0][1])}`;
  for(let i=0;i<(closed?n:n-1);i++){ const p0=g(i-1),p1=g(i),p2=g(i+1),p3=g(i+2);
    d+=`C${f(p1[0]+(p2[0]-p0[0])/6)},${f(p1[1]+(p2[1]-p0[1])/6)} ${f(p2[0]-(p3[0]-p1[0])/6)},${f(p2[1]-(p3[1]-p1[1])/6)} ${f(p2[0])},${f(p2[1])}`; }
  return d+(closed?'Z':'');
}
function noise(seed){
  const h=(x,y)=>{ const s=Math.sin(x*127.1+y*311.7+seed*0.137)*43758.5453; return s-Math.floor(s); };
  const sm=t=>t*t*(3-2*t);
  return (x,y)=>{ const xi=Math.floor(x),yi=Math.floor(y),xf=sm(x-xi),yf=sm(y-yi);
    const a=h(xi,yi),b=h(xi+1,yi),c=h(xi,yi+1),d=h(xi+1,yi+1); return a+(b-a)*xf+(c-a)*yf+(a-b-c+d)*xf*yf; };
}
const pat=(id,w,h,inner,tr='')=>`<defs><pattern id="${id}" width="${f(w)}" height="${f(h)}" patternUnits="userSpaceOnUse" ${tr}>${inner}</pattern></defs>`;
const fillPat=(w,h,id='pt')=>`<rect width="${w}" height="${h}" fill="url(#${id})"/>`;
const grad=(id,P,x1=0,y1=0,x2=1,y2=0,user='')=>`<defs><linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${user}>${P.map((c,i)=>`<stop offset="${i/(P.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;
const blurF=(id,s)=>`<defs><filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${f(s)}"/></filter></defs>`;

const G={
 argyle:{name:'Argyle Diamond Plaid',cat:'Seamless',desc:'Diamond lattice with cross-stitch lines and star accents',fn:(w,h,P,R,o)=>{const t=180*o.k/o.d,u=t*1.35,r=f(t/34+o.s);
   return pat('pt',t,u,`<rect width="${f(t)}" height="${f(u)}" fill="${P[0]}"/><polygon points="${f(t/2)},0 ${f(t)},${f(u/2)} ${f(t/2)},${f(u)} 0,${f(u/2)}" fill="${P[1]}"/><path d="M0,0L${f(t)},${f(u)}M${f(t)},0L0,${f(u)}" stroke="${P[3]}" stroke-width="${f(o.s*o.k)}" stroke-dasharray="${f(t/18)} ${f(t/18)}"/>${[[t/2,u/2],[0,0],[t,0],[0,u],[t,u]].map(([x,y])=>`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r*o.k)}" fill="${P[2]}"/>`).join('')}`)+fillPat(w,h);}},
 plaid:{name:'Tartan Plaid',cat:'Seamless',desc:'Overlapping horizontal and vertical bands',fn:(w,h,P,R,o)=>{const t=260*o.k/o.d;let s=`<rect width="${f(t)}" height="${f(t)}" fill="${P[0]}"/>`,x=0;
   while(x<t*0.95){const bw=Math.min(t-x,R()*t/6+t/40),c=pick(R,cols(P));s+=`<rect x="${f(x)}" width="${f(bw)}" height="${f(t)}" fill="${c}" opacity=".5"/><rect y="${f(x)}" height="${f(bw)}" width="${f(t)}" fill="${c}" opacity=".5"/>`;x+=bw+R()*t/7;}
   return pat('pt',t,t,s)+fillPat(w,h);}},
 polka:{name:'Polka Dots',cat:'Seamless',desc:'Classic offset dots',fn:(w,h,P,R,o)=>{const t=90*o.k/o.d,r=t*0.13*o.s;
   return pat('pt',t,t,`<rect width="${f(t)}" height="${f(t)}" fill="${P[0]}"/><circle cx="${f(t/4)}" cy="${f(t/4)}" r="${f(r)}" fill="${P[1]}"/><circle cx="${f(t*.75)}" cy="${f(t*.75)}" r="${f(r)}" fill="${P[2]}"/>`)+fillPat(w,h);}},
 chevron:{name:'Chevron Zigzag',cat:'Seamless',desc:'Zigzag stripes',fn:(w,h,P,R,o)=>{const t=120*o.k/o.d,u=t/2;
   return pat('pt',t,u*2,`<rect width="${f(t)}" height="${f(u*2)}" fill="${P[0]}"/><path d="M${f(-t/2)},${f(u*.25)}L0,${f(u*.75)}L${f(t/2)},${f(u*.25)}L${f(t)},${f(u*.75)}L${f(t*1.5)},${f(u*.25)}" fill="none" stroke="${P[1]}" stroke-width="${f(u*.3*o.s/1.5)}"/><path d="M${f(-t/2)},${f(u*1.25)}L0,${f(u*1.75)}L${f(t/2)},${f(u*1.25)}L${f(t)},${f(u*1.75)}L${f(t*1.5)},${f(u*1.25)}" fill="none" stroke="${P[2]}" stroke-width="${f(u*.3*o.s/1.5)}"/>`)+fillPat(w,h);}},
 scales:{name:'Mermaid Scales',cat:'Seamless',desc:'Overlapping fish-scale circles',fn:(w,h,P,R,o)=>{const r=50*o.k/o.d;let s='';
   for(let j=0,y=-r;y<h+r;j++,y+=r*.5)for(let x=(j%2?r:0)-r;x<w+2*r;x+=2*r)s+=`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${pick(R,cols(P))}" stroke="${P[0]}" stroke-width="${f(o.s*2*o.k)}"/>`;return s;}},
 contour:{name:'Contour Wave Lines',cat:'Abstract',desc:'Topographic ribbon wave lines',fn:(w,h,P,R,o)=>{const n=Math.round(70*o.d),a=[R()*6,R()*6,R()*6,.8+R()];let s=grad('lg',cols(P).slice(0,3),0,0,w,h,'gradientUnits="userSpaceOnUse"');
   for(let i=0;i<n;i++){const t=i/n,p=[];for(let x=0;x<=w+1;x+=w/90){const y=h*(-.15+1.3*t)+h*.08*Math.sin(x/w*6.28*a[3]+a[0]+t*2)+h*.05*Math.sin(x/w*6.28*2.7+a[1]-t*3)+h*.15*Math.sin(t*3.14)*Math.sin(x/w*3.14+a[2]);p.push(f(x)+','+f(y));}
   s+=`<polyline points="${p.join(' ')}" fill="none" stroke="url(#lg)" stroke-width="${f(o.s*.7*o.k)}"/>`;}return s;}},
 ribbons:{name:'Flowing Ribbons',cat:'Abstract',desc:'Translucent flowing ribbons',fn:(w,h,P,R,o)=>{let s='';const n=3+Math.round(3*o.d);
   for(let i=0;i<n;i++){const ph=R()*6,fr=.6+R()*1.2,y0=h*(.15+.7*R()),th=h*(.05+.15*R()),c=pick(R,cols(P)),top=[],bot=[];
     for(let x=0;x<=w+1;x+=w/60){const y=y0+h*.18*Math.sin(x/w*6.28*fr+ph),tk=th*(.4+.6*Math.abs(Math.sin(x/w*3.14*fr+ph)));top.push([x,y]);bot.unshift([x,y+tk]);}
     s+=`<path d="${smooth(top,false)}L${smooth(bot,false).slice(1)}Z" fill="${c}" opacity=".75"/>`;}return s;}},
 liquid:{name:'Liquid Layers',cat:'Organic',desc:'Stacked liquid waves',fn:(w,h,P,R,o)=>{let s='';const n=4+Math.round(3*o.d);
   for(let i=0;i<n;i++){const y0=h*(i+.6)/(n+.2),pts=[],ph=R()*6,fr=1+R()*1.5;for(let x=-w*.05;x<=w*1.05;x+=w/12)pts.push([x,y0+h*.06*Math.sin(x/w*6.28*fr+ph)]);
     s+=`<path d="${smooth(pts,false)}L${f(w*1.05)},${h}L${f(-w*.05)},${h}Z" fill="${cols(P)[i%4]}"/>`;}return s;}},
 trellis:{name:'Overlap Circle Trellis',cat:'Geometric',desc:'Interlocking circle and quatrefoil lattice',fn:(w,h,P,R,o)=>{const t=110*o.k/o.d,sw=f(o.s*o.k);
   return pat('pt',t,t,`<rect width="${f(t)}" height="${f(t)}" fill="${P[0]}"/>${[[0,0],[t,0],[0,t],[t,t],[t/2,t/2]].map(([x,y])=>`<circle cx="${f(x)}" cy="${f(y)}" r="${f(t/2)}" fill="none" stroke="${P[1]}" stroke-width="${sw}"/>`).join('')}<circle cx="${f(t/2)}" cy="${f(t/2)}" r="${f(t/7)}" fill="none" stroke="${P[2]}" stroke-width="${sw}"/>`)+fillPat(w,h);}},
 triangles:{name:'Triangle Mosaic',cat:'Geometric',desc:'Colourful triangle grid',fn:(w,h,P,R,o)=>{const g=110*o.k/o.d;let s='';
   for(let y=0;y<h;y+=g)for(let x=0;x<w;x+=g){const d=R()<.5;s+=d?`<polygon points="${f(x)},${f(y)} ${f(x+g)},${f(y)} ${f(x)},${f(y+g)}" fill="${pick(R,P)}"/><polygon points="${f(x+g)},${f(y)} ${f(x+g)},${f(y+g)} ${f(x)},${f(y+g)}" fill="${pick(R,P)}"/>`:`<polygon points="${f(x)},${f(y)} ${f(x+g)},${f(y+g)} ${f(x)},${f(y+g)}" fill="${pick(R,P)}"/><polygon points="${f(x)},${f(y)} ${f(x+g)},${f(y)} ${f(x+g)},${f(y+g)}" fill="${pick(R,P)}"/>`;}return s;}},
 hex:{name:'Honeycomb Hexagons',cat:'Geometric',desc:'Hexagon grid',fn:(w,h,P,R,o)=>{const r=55*o.k/o.d,hw=r*Math.sqrt(3);let s='';
   for(let j=0,y=0;y<h+r;j++,y+=r*1.5)for(let x=(j%2?hw/2:0);x<w+hw;x+=hw){const p=[];for(let a=0;a<6;a++){const t=Math.PI/3*a+Math.PI/6;p.push(f(x+r*.92*Math.cos(t))+','+f(y+r*.92*Math.sin(t)));}
     s+=R()<.75?`<polygon points="${p.join(' ')}" fill="${pick(R,cols(P))}"/>`:`<polygon points="${p.join(' ')}" fill="none" stroke="${P[1]}" stroke-width="${f(o.s*o.k)}"/>`;}return s;}},
 cubes:{name:'Isometric Cubes',cat:'Geometric',desc:'3D isometric cubes',fn:(w,h,P,R,o)=>{const t=60*o.k/o.d,q=t*Math.sqrt(3)/2;let s='';
   for(let j=0,y=0;y<h+t*2;j++,y+=t*1.5)for(let x=(j%2?q:0)-q;x<w+q*2;x+=q*2){const pt=a=>a.map(([a1,b])=>f(x+a1)+','+f(y+b)).join(' ');
     s+=`<polygon points="${pt([[0,-t],[q,-t/2],[0,0],[-q,-t/2]])}" fill="${P[1]}"/><polygon points="${pt([[-q,-t/2],[0,0],[0,t],[-q,t/2]])}" fill="${P[2]}"/><polygon points="${pt([[q,-t/2],[0,0],[0,t],[q,t/2]])}" fill="${P[3]}"/>`;}return s;}},
 conSquares:{name:'Concentric Squares',cat:'Minimal',desc:'Rotating concentric squares',fn:(w,h,P,R,o)=>{const g=30*o.k/o.d,cx=w/2,cy=h/2,rot=R()*4-2;let s='';
   for(let i=1,r=g;r<Math.hypot(w,h)/1.3;i++,r+=g)s+=`<rect x="${f(cx-r)}" y="${f(cy-r)}" width="${f(2*r)}" height="${f(2*r)}" fill="none" stroke="${i%2?P[1]:P[2]}" stroke-width="${f(o.s*o.k)}" transform="rotate(${f(i*rot)} ${f(cx)} ${f(cy)})"/>`;return s;}},
 halftoneGrad:{name:'Halftone Gradient',cat:'Halftone',desc:'Diagonal large-to-small dots',fn:(w,h,P,R,o)=>{const g=22*o.k/o.d,a=R()*6.28,ca=Math.cos(a),sa=Math.sin(a);let s='';
   for(let y=g/2;y<h;y+=g)for(let x=g/2;x<w;x+=g){const t=((x/w-.5)*ca+(y/h-.5)*sa)/1.42+.5,r=g*.5*Math.pow(Math.max(0,t),1.3)*o.s/1.5;if(r>.3)s+=`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${P[1]}"/>`;}return s;}},
 dotWave:{name:'3D Dot Wave Mesh',cat:'Halftone',desc:'Halftone dot ribbons warped in 3D',fn:(w,h,P,R,o)=>{const g=16*o.k/o.d,ph=R()*6,fr=1+R()*2;let s='';
   for(let y=-g*4;y<h+g*4;y+=g)for(let x=0;x<w;x+=g){const v=.5+.5*Math.sin(x/w*6.28*fr+ph+Math.sin(y/h*4+ph)*1.5),yy=y+(v-.5)*g*5;const r=g*.48*v*o.s/1.5;if(r>.3)s+=`<circle cx="${f(x)}" cy="${f(yy)}" r="${f(r)}" fill="${P[1]}"/>`;}return s;}},
 radialHalftone:{name:'Radial Halftone Burst',cat:'Halftone',desc:'Dots radiating from a centre',fn:(w,h,P,R,o)=>{const g=20*o.k/o.d,cx=w*(.3+.4*R()),cy=h*(.3+.4*R()),M=Math.hypot(w,h)*.6;let s='';
   for(let y=g/2;y<h;y+=g)for(let x=g/2;x<w;x+=g){const r=g*.5*Math.max(0,1-Math.hypot(x-cx,y-cy)/M)*o.s/1.5;if(r>.3)s+=`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${P[1]}"/>`;}return s;}},
 dataMatrix:{name:'Digital Data Matrix',cat:'Tech',desc:'Micro-square density frame fading to the centre',fn:(w,h,P,R,o)=>{const g=12*o.k/o.d;let s='';const m=Math.min(w,h)/2;
   for(let y=0;y<h;y+=g)for(let x=0;x<w;x+=g){const e=Math.min(x,w-x,y,h-y)/m,p=Math.pow(1-e,3);if(R()<p)s+=`<rect x="${f(x)}" y="${f(y)}" width="${f(g*.78)}" height="${f(g*.78)}" fill="${pick(R,cols(P).slice(0,2))}" opacity="${f(.4+.6*R())}"/>`;}return s;}},
 circuit:{name:'Circuit Board',cat:'Tech',desc:'PCB traces and nodes',fn:(w,h,P,R,o)=>{const g=40*o.k/o.d,sw=f(o.s*1.2*o.k);let s='';const n=Math.round(w*h/(g*g)/6);
   for(let i=0;i<n;i++){let x=Math.round(R()*w/g)*g,y=Math.round(R()*h/g)*g;const p=[[x,y]];let dir=Math.floor(R()*4);
     for(let k=0,L=3+R()*8;k<L;k++){if(R()<.35)dir=(dir+(R()<.5?1:3))%4;x+=[g,0,-g,0][dir];y+=[0,g,0,-g][dir];p.push([x,y]);}
     s+=`<polyline points="${p.map(q=>f(q[0])+','+f(q[1])).join(' ')}" fill="none" stroke="${P[1]}" stroke-width="${sw}" stroke-linejoin="round"/><circle cx="${f(p[0][0])}" cy="${f(p[0][1])}" r="${f(g*.14)}" fill="${P[0]}" stroke="${P[2]}" stroke-width="${sw}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(g*.1)}" fill="${P[2]}"/>`;}return s;}},
 network:{name:'Node Network',cat:'Tech',desc:'Connected plexus network',fn:(w,h,P,R,o)=>{const n=Math.round(90*o.d),pts=[...Array(n)].map(()=>[R()*w,R()*h]),D=Math.max(w,h)/7;let s='';
   for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const d=Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1]);if(d<D)s+=`<line x1="${f(pts[i][0])}" y1="${f(pts[i][1])}" x2="${f(pts[j][0])}" y2="${f(pts[j][1])}" stroke="${P[1]}" stroke-width="${f(o.s*.6*o.k)}" opacity="${f(1-d/D)}"/>`;}
   pts.forEach(p=>s+=`<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f((2+R()*4)*o.k)}" fill="${P[2]}"/>`);return s;}},
 terrazzo:{name:'Terrazzo Chips',cat:'Terrazzo',desc:'Terrazzo stone chips',fn:(w,h,P,R,o)=>{const n=Math.round(500*o.d*(w*h)/(1600*1000)/(o.k*o.k));let s='';
   for(let i=0;i<n;i++){const cx=R()*w,cy=R()*h,r=(4+R()*16)*o.k,v=3+Math.floor(R()*4),a0=R()*6.28,p=[];for(let k=0;k<v;k++){const a=a0+k/v*6.28+R()*.6,rr=r*(.5+R()*.6);p.push(f(cx+rr*Math.cos(a))+','+f(cy+rr*Math.sin(a)));}
     s+=`<polygon points="${p.join(' ')}" fill="${pick(R,cols(P))}"/>`;}return s;}},
 pebbles:{name:'Organic Pebble Dots',cat:'Terrazzo',desc:'Non-overlapping Dalmatian spots',fn:(w,h,P,R,o)=>{const base=22*o.k/o.d,list=[];let s='';
   for(let t=0;t<9000&&list.length<4000;t++){const r=base*(.6+R()*.8),x=R()*w,y=R()*h;if(list.some(q=>Math.hypot(q[0]-x,q[1]-y)<q[2]+r+base*.35))continue;list.push([x,y,r]);
     s+=`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r*(.65+R()*.3))}" transform="rotate(${f(R()*180)} ${f(x)} ${f(y)})" fill="${pick(R,cols(P).slice(0,2))}"/>`;}return s;}},
 mesh:{name:'Mesh Gradient',cat:'Gradient',desc:'Soft blurred mesh gradient',fn:(w,h,P,R,o)=>{let s=blurF('bl',Math.max(w,h)/9)+`<g filter="url(#bl)">`;for(let i=0;i<4+Math.round(3*o.d);i++)s+=`<circle cx="${f(R()*w)}" cy="${f(R()*h)}" r="${f(Math.max(w,h)*(.2+R()*.3))}" fill="${pick(R,cols(P))}" opacity=".9"/>`;return s+'</g>';}},
 aurora:{name:'Aurora Glow',cat:'Gradient',desc:'Aurora light bands',fn:(w,h,P,R,o)=>{let s=blurF('bl',h/18)+`<g filter="url(#bl)" style="mix-blend-mode:screen">`;
   for(let i=0;i<3+Math.round(2*o.d);i++){const y0=h*(.25+.5*R()),ph=R()*6,p=[];for(let x=-w*.1;x<=w*1.1;x+=w/10)p.push([x,y0+h*.15*Math.sin(x/w*5+ph)]);s+=`<path d="${smooth(p,false)}" fill="none" stroke="${pick(R,cols(P))}" stroke-width="${f(h*(.08+R()*.12))}" opacity=".8"/>`;}return s+'</g>';}},
 duotone:{name:'Smooth Linear Gradient',cat:'Gradient',desc:'3-stop linear gradient',fn:(w,h,P,R,o)=>{const a=R()*6.28;return grad('lg',cols(P).slice(0,3),f(.5-Math.cos(a)/2),f(.5-Math.sin(a)/2),f(.5+Math.cos(a)/2),f(.5+Math.sin(a)/2))+`<rect width="${w}" height="${h}" fill="url(#lg)"/>`;}},
 neonBars:{name:'Neon Wave Bars',cat:'Gradient',desc:'Soundwave-style gradient bars',fn:(w,h,P,R,o)=>{const n=Math.round(120*o.d),bw=w/n,ph=R()*6,ph2=R()*6;let s=grad('lg',cols(P).slice(0,3),0,0,w,0,'gradientUnits="userSpaceOnUse"');
   for(let i=0;i<n;i++){const x=i/n,e=.08+.92*Math.abs(Math.sin(x*Math.PI*1.4+ph))*(.55+.45*Math.sin(x*9+ph2)),bh=h*.7*Math.max(.03,e);s+=`<rect x="${f(i*bw+bw*.2)}" y="${f(h/2-bh/2)}" width="${f(bw*.55*o.s/1.5)}" height="${f(bh)}" rx="${f(bw*.25)}" fill="url(#lg)"/>`;}return s;}},
 particles:{name:'Perspective Particle Grid',cat:'3D Mesh',desc:'3D perspective dot surface',fn:(w,h,P,R,o)=>{const nx=Math.round(80*o.d),nz=Math.round(50*o.d),ph=R()*6,ph2=R()*6;let s='';
   for(let j=nz;j>=0;j--)for(let i=0;i<=nx;i++){const X=i/nx*2-1,Z=.25+j/nz*1.6,Y=.22*Math.sin(X*3+ph)*Math.cos(Z*3+ph2),d=Z+.4,x=w/2+X*w*.75/d,y=h*.3+(Y+.6)*h*.55/d;if(x<-10||x>w+10)continue;
     s+=`<circle cx="${f(x)}" cy="${f(y)}" r="${f(o.s*1.6*o.k/d)}" fill="${P[1]}" opacity="${f(Math.min(1,1.3-j/nz*.9))}"/>`;}return s;}},
 terrain:{name:'Wireframe Terrain',cat:'3D Mesh',desc:'3D wireframe mountains',fn:(w,h,P,R,o)=>{const nx=60,nz=Math.round(40*o.d),N=noise(R()*999);let s='';
   for(let j=nz;j>=0;j--){const p=[];for(let i=0;i<=nx;i++){const X=i/nx*2-1,Z=.25+j/nz*1.6,Y=-.35*N(i*.15,j*.15)-.15*Math.sin(X*4),d=Z+.4;p.push(f(w/2+X*w*.8/d)+','+f(h*.35+(Y+.6)*h*.6/d));}
     s+=`<polyline points="${p.join(' ')}" fill="none" stroke="${P[1]}" stroke-width="${f(o.s*.6*o.k)}" opacity="${f(1.2-j/nz)}"/>`;}return s;}},
 memphis:{name:'Memphis Shapes',cat:'Modern',desc:'80s Memphis-style shapes',fn:(w,h,P,R,o)=>{let s='';const n=Math.round(45*o.d*(w*h)/(1600*1000)/(o.k*o.k)),sw=f(o.s*2.5*o.k);
   for(let i=0;i<n;i++){const x=R()*w,y=R()*h,r=(12+R()*30)*o.k,c=pick(R,cols(P)),t=Math.floor(R()*6);
     if(t===0)s+=`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}"/>`;
     else if(t===1)s+=`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="none" stroke="${c}" stroke-width="${sw}"/>`;
     else if(t===2)s+=`<polygon points="${f(x)},${f(y-r)} ${f(x+r)},${f(y+r)} ${f(x-r)},${f(y+r)}" fill="${c}" transform="rotate(${f(R()*360)} ${f(x)} ${f(y)})"/>`;
     else if(t===3){const p=[];for(let k=0;k<=6;k++)p.push(f(x+k*r/3)+','+f(y+(k%2?r/3:-r/3)));s+=`<polyline points="${p.join(' ')}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;}
     else if(t===4)s+=`<path d="M${f(x-r)},${f(y)}h${f(2*r)}M${f(x)},${f(y-r)}v${f(2*r)}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`;
     else s+=`<path d="M${f(x-r)},${f(y)}A${f(r)},${f(r)} 0 0 1 ${f(x+r)},${f(y)}Z" fill="${c}" transform="rotate(${f(R()*360)} ${f(x)} ${f(y)})"/>`;}return s;}},
 bauhaus:{name:'Bauhaus Tiles',cat:'Modern',desc:'Circle, half-circle and quarter tiles',fn:(w,h,P,R,o)=>{const g=Math.min(w,h)/(3.5*o.d);let s='';
   for(let y=0;y<h;y+=g)for(let x=0;x<w;x+=g){const bg=pick(R,P);let c=pick(R,P);while(c===bg)c=pick(R,P);s+=`<rect x="${f(x)}" y="${f(y)}" width="${f(g+1)}" height="${f(g+1)}" fill="${bg}"/>`;const t=Math.floor(R()*5),rot=Math.floor(R()*4)*90,cx=x+g/2,cy=y+g/2,T=`transform="rotate(${rot} ${f(cx)} ${f(cy)})"`;
     if(t===0)s+=`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(g*.4)}" fill="${c}"/>`;
     else if(t===1)s+=`<path d="M${f(x)},${f(cy)}A${f(g/2)},${f(g/2)} 0 0 1 ${f(x+g)},${f(cy)}Z" fill="${c}" ${T}/>`;
     else if(t===2)s+=`<path d="M${f(x)},${f(y)}L${f(x+g)},${f(y)}A${f(g)},${f(g)} 0 0 1 ${f(x)},${f(y+g)}Z" fill="${c}" ${T}/>`;
     else if(t===3)s+=`<polygon points="${f(x)},${f(y)} ${f(x+g)},${f(y+g)} ${f(x)},${f(y+g)}" fill="${c}" ${T}/>`;
     else s+=`<rect x="${f(x+g*.25)}" y="${f(y+g*.25)}" width="${f(g*.5)}" height="${f(g*.5)}" fill="${c}"/>`;}return s;}},
 barcode:{name:'Barcode Stripes',cat:'Pattern',desc:'Vertical lines of varying width',fn:(w,h,P,R,o)=>{let s='',x=0;while(x<w){const bw=(1+Math.floor(R()*10))*o.k*o.s/o.d;if(R()<.55)s+=`<rect x="${f(x)}" width="${f(bw)}" height="${h}" fill="${pick(R,cols(P).slice(0,2))}"/>`;x+=bw;}return s;}},
 stripes:{name:'Diagonal Stripes',cat:'Pattern',desc:'Diagonal stripes',fn:(w,h,P,R,o)=>{const t=60*o.k/o.d;return pat('pt',t,t,`<rect width="${f(t)}" height="${f(t)}" fill="${P[0]}"/><rect width="${f(t*.35*o.s/1.5)}" height="${f(t)}" fill="${P[1]}"/><rect x="${f(t*.5)}" width="${f(t*.12)}" height="${f(t)}" fill="${P[2]}"/>`,`patternTransform="rotate(${pick(R,[45,-45,30,60])})"`)+fillPat(w,h);}},
 sunburst:{name:'Sunburst Rays',cat:'Dynamic',desc:'Rays from a centre',fn:(w,h,P,R,o)=>{const n=Math.round(16*o.d)*2,cx=w*(.4+.2*R()),cy=h*(.4+.2*R()),L=Math.hypot(w,h);let s='';
   for(let i=0;i<n;i+=2){const a1=i/n*6.28,a2=(i+1)/n*6.28;s+=`<polygon points="${f(cx)},${f(cy)} ${f(cx+L*Math.cos(a1))},${f(cy+L*Math.sin(a1))} ${f(cx+L*Math.cos(a2))},${f(cy+L*Math.sin(a2))}" fill="${P[1]}"/>`;}
   return s+`<defs><radialGradient id="rg"><stop offset="0" stop-color="${P[2]}" stop-opacity=".9"/><stop offset="1" stop-color="${P[0]}" stop-opacity="0"/></radialGradient></defs><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(L*.35)}" fill="url(#rg)"/>`;}},
 moire:{name:'Moiré Rings',cat:'Dynamic',desc:'Two overlapping ring sets',fn:(w,h,P,R,o)=>{const g=14*o.k/o.d,L=Math.hypot(w,h);let s='';[[w*.42,h*.5,P[1]],[w*.58,h*.5,P[2]]].forEach(([cx,cy,c])=>{for(let r=g;r<L*.7;r+=g)s+=`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="none" stroke="${c}" stroke-width="${f(o.s*.8*o.k)}"/>`;});return s;}},
 arcs:{name:'Minimal Arcs',cat:'Minimal',desc:'Large thin arcs with lots of space',fn:(w,h,P,R,o)=>{let s='';const n=3+Math.round(3*o.d);
   for(let i=0;i<n;i++){const cx=R()*w,cy=R()*h,r=Math.max(w,h)*(.2+R()*.5),a=R()*6.28,b=a+1+R()*3;s+=`<path d="M${f(cx+r*Math.cos(a))},${f(cy+r*Math.sin(a))}A${f(r)},${f(r)} 0 ${b-a>Math.PI?1:0} 1 ${f(cx+r*Math.cos(b))},${f(cy+r*Math.sin(b))}" fill="none" stroke="${P[1]}" stroke-width="${f(o.s*1.2*o.k)}"/>`;}
   return s+`<circle cx="${f(w*(.2+.6*R()))}" cy="${f(h*(.2+.6*R()))}" r="${f(Math.min(w,h)*.06)}" fill="${P[2]}"/>`;}},
 deco:{name:'Art Deco Fans',cat:'Luxury',desc:'Art Deco golden scallops',fn:(w,h,P,R,o)=>{const r=60*o.k/o.d;let s='';
   for(let j=0,y=0;y<h+r*2;j++,y+=r*.5)for(let x=(j%2?r:0)-r;x<w+2*r;x+=2*r){s+=`<path d="M${f(x-r)},${f(y)}A${f(r)},${f(r)} 0 0 1 ${f(x+r)},${f(y)}Z" fill="${P[0]}" stroke="${P[1]}" stroke-width="${f(o.s*o.k)}"/>`;for(let k=1;k<5;k++){const rr=r*(1-k*.2);s+=`<path d="M${f(x-rr)},${f(y)}A${f(rr)},${f(rr)} 0 0 1 ${f(x+rr)},${f(y)}" fill="none" stroke="${k%2?P[2]:P[1]}" stroke-width="${f(o.s*.7*o.k)}"/>`;}}return s;}},
 goldLines:{name:'Golden Flow Lines',cat:'Luxury',desc:'Golden flowing lines on dark',fn:(w,h,P,R,o)=>{let s=grad('lg',[P[1],P[2],P[3]||P[1]],0,0,w,h,'gradientUnits="userSpaceOnUse"');const n=Math.round(28*o.d),ph=R()*6;
   for(let i=0;i<n;i++){const t=i/n,p=[];for(let x=-w*.1;x<=w*1.1;x+=w/8)p.push([x,h*(.3+.4*t)+h*.25*Math.sin(x/w*4+ph+t*1.5)*Math.cos(t*2)]);s+=`<path d="${smooth(p,false)}" fill="none" stroke="url(#lg)" stroke-width="${f(o.s*.5*o.k)}"/>`;}return s;}},
 blobs:{name:'Organic Blobs',cat:'Organic',desc:'Soft organic blob shapes',fn:(w,h,P,R,o)=>{let s='';const n=4+Math.round(4*o.d);
   for(let i=0;i<n;i++){const cx=R()*w,cy=R()*h,r=Math.min(w,h)*(.12+R()*.25),p=[];for(let k=0;k<8;k++){const a=k/8*6.28,rr=r*(.7+R()*.5);p.push([cx+rr*Math.cos(a),cy+rr*Math.sin(a)]);}s+=`<path d="${smooth(p)}" fill="${pick(R,cols(P))}" opacity=".92"/>`;}return s;}},
 pixel:{name:'Pixel Mosaic',cat:'Digital',desc:'Noise-based pixel mosaic',fn:(w,h,P,R,o)=>{const g=24*o.k/o.d,N=noise(R()*999);let s='';
   for(let y=0;y<h;y+=g)for(let x=0;x<w;x+=g){const v=N(x/g*.12,y/g*.12);s+=`<rect x="${f(x)}" y="${f(y)}" width="${f(g+.5)}" height="${f(g+.5)}" fill="${P[Math.min(4,Math.floor(v*5))]}"/>`;}return s;}},
 glitch:{name:'Glitch Bars',cat:'Digital',desc:'Digital glitch with scanlines',fn:(w,h,P,R,o)=>{let s='',y=0;while(y<h){const bh=(2+R()*30)*o.k/o.d;if(R()<.5)s+=`<rect x="${f(R()*w*.6)}" y="${f(y)}" width="${f(w*(.1+R()*.6))}" height="${f(bh)}" fill="${pick(R,cols(P))}" opacity="${f(.5+R()*.5)}"/>`;y+=bh;}
   for(let yy=0;yy<h;yy+=4*o.k)s+=`<rect y="${f(yy)}" width="${w}" height="${f(o.k)}" fill="#000" opacity=".12"/>`;return s;}}
};

Object.assign(G, MORE);
const CAT_ORDER=['Seamless','Abstract','Geometric','Halftone','Tech','Terrazzo','Gradient','3D Mesh','Modern','Pattern','Dynamic','Minimal','Luxury','Organic','Digital'];

const PRESETS={
  'Auto (by seed)':null,'Custom colours':'custom','Luxury Gold':['#0e0e10','#c9a227','#e8d48b','#8a6d1c','#f5eccd'],'Emerald':['#1d3b2a','#2f5a40','#c9b37e','#24452f','#e6d6a8'],
  'Pastel':['#fdf6f0','#f7c6c7','#c6e2f7','#d5f0c1','#f9e3b4'],'Neon Night':['#0b0b1a','#ff2e88','#7b2fff','#00e5ff','#f9f871'],
  'Earth':['#f2e8d9','#b5653b','#7a8450','#d9a441','#3e3a32'],'Ocean':['#06283d','#1363df','#47b5ff','#dff6ff','#2ec4b6'],
  'Sunset':['#2b1b3d','#ff6b6b','#ffa36c','#ffd93d','#c74b8c'],'Mono Light':['#f5f5f5','#222222','#555555','#999999','#cccccc'],
  'Mono Dark':['#111111','#eeeeee','#aaaaaa','#666666','#333333'],'Terracotta':['#a9462d','#f1e3d3','#e9c46a','#2a9d8f','#264653'],
  'Nordic':['#eceff4','#5e81ac','#88c0d0','#bf616a','#a3be8c'],'Cyberpunk':['#0d0221','#ff00a0','#00f0ff','#fcee0c','#7700ff'],'Forest':['#0b1d13','#2d6a4f','#52b788','#95d5b2','#d8f3dc'],
  'Candy':['#fff0f6','#ff6fb5','#a78bfa','#67e8f9','#fde047'],'Vintage':['#f4ecd8','#c1666b','#48a9a6','#d4b483','#4281a4'],'Royal':['#14082e','#6d28d9','#c084fc','#f5d0fe','#facc15'],
  'Desert':['#fdf0d5','#c06014','#e09f3e','#9e2a2b','#540b0e'],'Ice':['#f0f9ff','#0ea5e9','#7dd3fc','#bae6fd','#0369a1'],'Coffee':['#2b1d14','#a47148','#e6ccb2','#7f5539','#ddb892'],
  'Bangladesh':['#006a4e','#f42a41','#ffffff','#00a86b','#ffd166']
};
function autoPal(seed){ const R=U.rng(seed*7+3), hue=R()*360, dark=R()<.5, sc=pick(R,[[0,30,60,90],[0,180,30,210],[0,120,240,60],[0,20,40,200]]);
  return [dark?U.hsl2hex(hue,30,10):U.hsl2hex(hue,25,95),...sc.map((d,i)=>U.hsl2hex((hue+d)%360,55+R()*30,dark?55+i*5:45+i*6))]; }
function harmony(base,scheme,n,dark){ const [h,s,l]=U.rgb2hsl(...U.rgb(base)); const off={Analogous:[0,25,50,-25,75,-50,100],Complementary:[0,180,20,200,-20,160,40],Triadic:[0,120,240,30,150,270,60],'Split complementary':[0,150,210,30,180,330,90],Monochrome:[0,0,0,0,0,0,0],Tetradic:[0,90,180,270,45,135,225]}[scheme];
  const c=[]; for(let i=0;i<n;i+=1){ const L=scheme==='Monochrome'?Math.max(15,Math.min(88,l-30+i*(60/Math.max(1,n-1)))):Math.max(30,Math.min(75,l+(i%2?8:-4))); c.push(U.hsl2hex((h+off[i%off.length]+360)%360,Math.max(35,s),L)); }
  return [dark?U.hsl2hex(h,25,9):U.hsl2hex(h,20,96),...c]; }

const TEX={
  none:'',
  grain:(w,h,k,a)=>`<defs><filter id="tx" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f(0.85/Math.max(k,.3)*100)/100}" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter></defs><rect width="${w}" height="${h}" filter="url(#tx)" opacity="${a}" style="mix-blend-mode:overlay"/>`,
  noise:(w,h,k,a)=>`<defs><filter id="tx" x="0" y="0" width="100%" height="100%"><feTurbulence type="turbulence" baseFrequency="${f(1.6/Math.max(k,.3)*100)/100}" numOctaves="1" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter></defs><rect width="${w}" height="${h}" filter="url(#tx)" opacity="${a}" style="mix-blend-mode:soft-light"/>`,
  paper:(w,h,k,a)=>`<defs><filter id="tx" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f(0.04/Math.max(k,.3)*1000)/1000} ${f(0.5/Math.max(k,.3)*100)/100}" numOctaves="4" seed="3"/><feDiffuseLighting lighting-color="#ffffff" surfaceScale="2"><feDistantLight azimuth="45" elevation="60"/></feDiffuseLighting></filter></defs><rect width="${w}" height="${h}" filter="url(#tx)" opacity="${a}" style="mix-blend-mode:multiply"/>`,
  concrete:(w,h,k,a)=>`<defs><filter id="tx" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f(0.6/Math.max(k,.3)*100)/100}" numOctaves="5" seed="7"/><feDiffuseLighting lighting-color="#ffffff" surfaceScale="1.4"><feDistantLight azimuth="235" elevation="50"/></feDiffuseLighting></filter></defs><rect width="${w}" height="${h}" filter="url(#tx)" opacity="${a}" style="mix-blend-mode:multiply"/>`,
  canvas:(w,h,k,a)=>{ const g=Math.max(2,4*k); return `<defs><pattern id="txp" width="${f(g)}" height="${f(g)}" patternUnits="userSpaceOnUse"><path d="M0,${f(g/2)}H${f(g)}M${f(g/2)},0V${f(g)}" stroke="#000" stroke-opacity=".5" stroke-width="${f(g*0.25)}"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#txp)" opacity="${a}" style="mix-blend-mode:soft-light"/>`; },
  linen:(w,h,k,a)=>`<defs><filter id="tx" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f(0.01/Math.max(k,.3)*1000)/1000} ${f(0.9/Math.max(k,.3)*100)/100}" numOctaves="2" seed="11"/><feColorMatrix type="saturate" values="0"/></filter><filter id="tx2" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f(0.9/Math.max(k,.3)*100)/100} ${f(0.01/Math.max(k,.3)*1000)/1000}" numOctaves="2" seed="5"/><feColorMatrix type="saturate" values="0"/></filter></defs><rect width="${w}" height="${h}" filter="url(#tx)" opacity="${a}" style="mix-blend-mode:overlay"/><rect width="${w}" height="${h}" filter="url(#tx2)" opacity="${a*0.7}" style="mix-blend-mode:overlay"/>`,
  halftone:(w,h,k,a)=>{ const g=Math.max(3,10*k); return `<defs><pattern id="txp" width="${f(g)}" height="${f(g)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="${f(g/2)}" cy="${f(g/2)}" r="${f(g*0.28)}" fill="#000"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#txp)" opacity="${a}" style="mix-blend-mode:soft-light"/>`; }
};
const suffixIds=(s,sfx)=>s.replace(/id="([\w-]+)"/g,`id="$1${sfx}"`).replace(/url\(#([\w-]+)\)/g,`url(#$1${sfx})`);
function body(id,w,h,o,seed,P){ const R=U.rng(seed*9973+id.length*31), k=Math.max(w,h)/1600*(o.scale||1), g=G[id]; const rot=o.rot||0;
  if(!rot) return g.fn(w,h,P,R,{d:o.density,s:o.stroke,k});
  const D=Math.ceil(Math.hypot(w,h)); return `<g transform="translate(${f(w/2)} ${f(h/2)}) rotate(${rot}) translate(${-D/2} ${-D/2})">${g.fn(D,D,P,R,{d:o.density,s:o.stroke,k})}</g>`; }
function makeSVG(id,w,h,o){
  const P=o.pal, k=Math.max(w,h)/1600; let s=`<rect width="${w}" height="${h}" fill="${P[0]}"/>${body(id,w,h,o,o.seed,P)}`;
  if(o.layer2&&o.layer2!=='none'&&G[o.layer2]) s+=`<g opacity="${o.l2op??0.5}" style="mix-blend-mode:${o.l2blend||'normal'}">${suffixIds(body(o.layer2,w,h,{...o,rot:o.l2rot||0},o.seed+101,o.l2pal||P),'_L2')}</g>`;
  if(o.vignette>0) s+=`<defs><radialGradient id="vg"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${o.vignette}"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#vg)"/>`;
  const tx=TEX[o.texture||'none']; if(tx&&o.texAmt>0) s+=tx(w,h,k,o.texAmt);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${s}</svg>`;
}
const svgURL=s=>URL.createObjectURL(new Blob([s],{type:'image/svg+xml'}));
async function raster(svg,w,h,type,q){ const url=svgURL(svg); try{ const img=await U.loadImage(url); const c=U.canvas(w,h); c.getContext('2d').drawImage(img,0,0,w,h); return await U.canvasBlob(c,type,q); } finally{ URL.revokeObjectURL(url); } }
const THUMBS=new Map();
async function thumb(id,i){ const key=`${id}:${i}`; if(THUMBS.has(key)) return THUMBS.get(key); const svg=makeSVG(id,1600,1000,{pal:autoPal(i+3),seed:i+1,density:1,stroke:1.5}); const b=await raster(svg,400,250,'image/jpeg',.85); const u=URL.createObjectURL(b); THUMBS.set(key,u); return u; }

export function mount(root){
  const cats=['All',...CAT_ORDER.filter(c=>Object.values(G).some(g=>g.cat===c))];
  let cat='All', q=''; let favs=U.store.get('bgFavs',[]); let io=null;
  const gallery=()=>{
    if(io) io.disconnect();
    root.innerHTML=`<div class="sub">${Object.keys(G).length} procedural generators in ${cats.length-1} categories · true vector SVG · endless variations by seed · 2–8 colour stops · texture overlays · two-layer blending · PNG/JPG/WebP up to 16K · batch ZIP</div>
      <div class="card row"><input class="q" placeholder="Search generators…" style="flex:1" value="${U.esc(q)}"><button class="sec" data-sur>🎲 Surprise Me</button></div>
      <div class="row chips" style="margin-bottom:14px">${['★ Favourites',...cats].map(c=>`<button class="${c===cat?'':'sec'} small" data-cat="${c}">${c}${c==='All'?` (${Object.keys(G).length})`:c==='★ Favourites'?` (${favs.length})`:` (${Object.values(G).filter(g=>g.cat===c).length})`}</button>`).join('')}</div>
      <div class="gal"></div>`;
    const gal=U.$('.gal',root);
    io=new IntersectionObserver((ents)=>ents.forEach(async(en)=>{ if(!en.isIntersecting) return; io.unobserve(en.target); const im=en.target; try{ im.src=await thumb(im.dataset.id,+im.dataset.i); }catch{ /* thumbnail failed */ } }),{rootMargin:'300px'});
    Object.entries(G).map(([id,g],i)=>[id,g,i]).filter(([id,g])=>(cat==='All'||g.cat===cat||(cat==='★ Favourites'&&favs.includes(id)))&&(g.name+g.desc+g.cat).toLowerCase().includes(q.toLowerCase())).forEach(([id,g,i])=>{
      const card=U.el(`<div class="card" style="padding:0;margin:0;cursor:pointer;overflow:hidden;position:relative"><img data-id="${id}" data-i="${i}" style="width:100%;aspect-ratio:16/10;display:block;object-fit:cover;background:var(--sf-panel2)"><button class="sec small" data-fav="${id}" style="position:absolute;top:8px;right:8px">${favs.includes(id)?'★':'☆'}</button><div style="padding:10px 12px"><b>${g.name}</b> <span class="pill">${g.cat}</span><div class="small muted">${g.desc}</div></div></div>`);
      card.onclick=(e)=>{ if(e.target.dataset.fav){ const f2=e.target.dataset.fav; favs=favs.includes(f2)?favs.filter(x=>x!==f2):[...favs,f2]; U.store.set('bgFavs',favs); e.target.textContent=favs.includes(f2)?'★':'☆'; return; } editor(id); };
      gal.append(card); io.observe(U.$('img',card));
    });
    if(!gal.children.length) gal.innerHTML='<div class="muted small">No generators match.</div>';
    U.$('.q',root).oninput=U.debounce(e=>{ q=e.target.value; gallery(); setTimeout(()=>{const el=U.$('.q',root);el.focus();el.setSelectionRange(q.length,q.length);}); },300);
    U.$$('[data-cat]',root).forEach(b=>b.onclick=()=>{ cat=b.dataset.cat; gallery(); });
    U.$('[data-sur]',root).onclick=()=>{ const ids=Object.keys(G); const ps=Object.keys(PRESETS).filter(p=>p!=='Custom colours'); editor(ids[Math.floor(Math.random()*ids.length)],Math.floor(Math.random()*99999),ps[Math.floor(Math.random()*ps.length)]); };
  };
  const editor=(id,seed=1,palName)=>{
    if(io) io.disconnect();
    const g=G[id]; let custom=U.store.get('bgCustom',['#101418','#4f8cff','#ff6b6b','#ffd93d','#2ec4b6']);
    const genOpts=(sel)=>`<option value="none">None</option>${CAT_ORDER.map(c=>`<optgroup label="${c}">${Object.entries(G).filter(([,x])=>x.cat===c).map(([k,x])=>`<option value="${k}" ${k===sel?'selected':''}>${x.name}</option>`).join('')}</optgroup>`).join('')}`;
    root.innerHTML=`<div class="row" style="margin-bottom:8px"><button class="sec" data-back>← All generators</button><label style="flex:1;max-width:340px">Generator<select class="gen">${genOpts(id).replace('<option value="none">None</option>','')}</select></label><span class="pill">${g.cat}</span><span class="small muted gdesc">${g.desc}</span></div>
    <div class="split"><div><div class="card col ctrls">
      <h3>🎨 Colours</h3>
      <label>Palette<select data-k="pal">${Object.keys(PRESETS).map(p=>`<option ${p===palName?'selected':''}>${p}</option>`).join('')}</select></label>
      <div class="cust col" style="display:none"><div class="row stops"></div><div class="row"><button class="sec small" data-a="addc">+ Colour</button><button class="sec small" data-a="delc">− Colour</button><button class="sec small" data-a="shuf">⇄ Shuffle</button></div>
        <div class="row"><label>Harmony from<input type="color" data-k="hbase" value="#4f8cff"></label><label style="flex:1">Scheme<select data-k="hscheme"><option>Analogous</option><option>Complementary</option><option>Triadic</option><option>Split complementary</option><option>Tetradic</option><option>Monochrome</option></select></label><label class="chk"><input type="checkbox" data-k="hdark"> Dark bg</label><button class="sec small" data-a="harm">Apply</button></div></div>
      <h3 style="margin-top:6px">⚙ Shape</h3>
      <div class="row"><label style="flex:1">Seed (variation)<input type="number" data-k="seed" value="${seed}"></label><button class="sec" data-rnd>🎲</button><button class="sec" data-a="prev">◀</button><button class="sec" data-a="next">▶</button></div>
      ${U.range('density','Density',0.3,2.5,0.05,1)}${U.range('stroke','Line / dot size',0.3,4,0.1,1.5)}${U.range('scale','Pattern scale',0.3,3,0.05,1)}${U.range('rot','Rotation °',-180,180,1,0)}
      <h3 style="margin-top:6px">🧱 Texture & finish</h3>
      <div class="row"><label style="flex:1">Texture overlay<select data-k="texture"><option value="none">None</option><option value="grain">Film grain</option><option value="noise">Noise</option><option value="paper">Paper</option><option value="concrete">Concrete</option><option value="canvas">Canvas weave</option><option value="linen">Linen</option><option value="halftone">Halftone screen</option></select></label></div>
      ${U.range('texAmt','Texture strength',0,1,0.01,0.25)}${U.range('vignette','Vignette',0,0.9,0.01,0)}
      <h3 style="margin-top:6px">🗂 Second layer</h3>
      <label>Layer 2 generator<select data-k="layer2">${genOpts('none')}</select></label>
      <div class="row"><label style="flex:1">Blend<select data-k="l2blend"><option>normal</option><option>multiply</option><option>screen</option><option>overlay</option><option>soft-light</option><option>difference</option><option>color-dodge</option></select></label><label style="flex:1">Layer 2 palette<select data-k="l2palName"><option value="">Same as layer 1</option>${Object.keys(PRESETS).filter(p=>PRESETS[p]&&PRESETS[p]!=='custom').map(p=>`<option>${p}</option>`).join('')}</select></label></div>
      ${U.range('l2op','Layer 2 opacity',0,1,0.01,0.5)}${U.range('l2rot','Layer 2 rotation °',-180,180,1,0)}
      </div>
      <div class="card col">
      <label>Size<select data-k="size"><option value="1920x1080">1920×1080 (FHD)</option><option value="2560x1440">2560×1440 (2K)</option><option value="3840x2160">3840×2160 (4K)</option><option value="6000x4000" selected>6000×4000 (stock, 24MP)</option><option value="7680x4320">7680×4320 (8K)</option><option value="5000x5000">5000×5000 (square)</option><option value="4000x6000">4000×6000 (portrait)</option><option value="1080x1920">1080×1920 (story)</option><option value="1584x396">1584×396 (LinkedIn banner)</option><option value="2560x1440yt">2560×1440 (YouTube banner)</option><option value="1290x2796">1290×2796 (phone wallpaper)</option><option value="custom">Custom…</option></select></label>
      <div class="row csz" style="display:none"><label>W<input type="number" data-k="cw" value="5000" style="width:90px"></label><label>H<input type="number" data-k="ch" value="3000" style="width:90px"></label></div>
      <div class="row"><button data-x="svg">SVG</button><button data-x="png">PNG</button><button data-x="jpg">JPG</button><button class="sec" data-x="webp">WebP</button><button class="sec" data-x="copy">Copy SVG</button></div>
      <div class="row"><label>Batch<select data-k="batch"><option>10</option><option>25</option><option>50</option><option>100</option></select></label><label class="chk"><input type="checkbox" data-k="bjpg" checked> + JPG</label><label class="chk"><input type="checkbox" data-k="bpal"> vary palette</label><button class="sec" data-x="batch">Variations ZIP</button></div>
      <div class="progress"><div></div></div><div class="small muted bst"></div></div></div>
      <div class="preview" style="position:sticky;top:70px"><img style="max-width:100%;max-height:75vh"></div></div>`;
    const ctr=U.$('.ctrls',root); U.bindShow(ctr); let gid=id;
    const drawStops=()=>{ U.$('.stops',root).innerHTML=custom.map((c,i)=>`<label style="align-items:center">${i?i:'bg'}<input type="color" data-stop="${i}" value="${c}"></label>`).join(''); };
    drawStops();
    const opts=(sd,palIdx)=>{ const v=U.vals(root); let [w,h]=v.size==='custom'?[v.cw,v.ch]:v.size.replace('yt','').split('x').map(Number);
      let pn=v.pal; if(palIdx!=null){ const ps=Object.keys(PRESETS).filter(p=>PRESETS[p]&&PRESETS[p]!=='custom'); pn=ps[palIdx%ps.length]; }
      const pv=PRESETS[pn]; const pal=pv==='custom'?custom.slice():pv||autoPal(sd??v.seed);
      return {w:Math.min(16000,Math.max(100,w|0)),h:Math.min(16000,Math.max(100,h|0)),pal,seed:sd??v.seed,density:v.density,stroke:v.stroke,scale:v.scale,rot:v.rot,texture:v.texture,texAmt:v.texAmt,vignette:v.vignette,layer2:v.layer2,l2blend:v.l2blend,l2op:v.l2op,l2rot:v.l2rot,l2pal:v.l2palName?PRESETS[v.l2palName]:null,v}; };
    const img=U.$('.preview img',root); let lastUrl=null;
    const draw=U.debounce(()=>{ const o=opts(); U.$('.cust',root).style.display=o.v.pal.startsWith('Custom')?'flex':'none'; U.$('.csz',root).style.display=o.v.size==='custom'?'flex':'none';
      const s=Math.min(1,1400/Math.max(o.w,o.h)); const u=svgURL(makeSVG(gid,Math.round(o.w*s),Math.round(o.h*s),o)); img.src=u; if(lastUrl) URL.revokeObjectURL(lastUrl); lastUrl=u; },120);
    root.addEventListener('input',(e)=>{ if(e.target.dataset.stop!=null){ custom[+e.target.dataset.stop]=e.target.value; U.store.set('bgCustom',custom); } draw(); });
    U.$('.gen',root).onchange=(e)=>{ gid=e.target.value; U.$('.gdesc',root).textContent=G[gid].desc; draw(); };
    const A=(a)=>U.$(`[data-a="${a}"]`,root);
    A('addc').onclick=()=>{ if(custom.length<9){ custom.push(U.hsl2hex(Math.random()*360,65,55)); drawStops(); U.store.set('bgCustom',custom); draw(); } };
    A('delc').onclick=()=>{ if(custom.length>2){ custom.pop(); drawStops(); U.store.set('bgCustom',custom); draw(); } };
    A('shuf').onclick=()=>{ const rest=custom.slice(1); rest.push(rest.shift()); custom=[custom[0],...rest]; drawStops(); draw(); };
    A('harm').onclick=()=>{ const v=U.vals(root); custom=harmony(v.hbase,v.hscheme,Math.max(2,custom.length-1),v.hdark); drawStops(); U.store.set('bgCustom',custom); draw(); };
    A('prev').onclick=()=>{ const el=U.$('[data-k="seed"]',root); el.value=Math.max(1,+el.value-1); draw(); };
    A('next').onclick=()=>{ const el=U.$('[data-k="seed"]',root); el.value=+el.value+1; draw(); };
    draw();
    U.$('[data-back]',root).onclick=gallery;
    U.$('[data-rnd]',root).onclick=()=>{ U.$('[data-k="seed"]',root).value=Math.floor(Math.random()*99999); draw(); };
    const name=o=>`${gid}_${o.seed}_${o.w}x${o.h}`; const bar=U.$('.progress div',root);
    U.$$('[data-x]',root).forEach(b=>b.onclick=async()=>{ b.disabled=true; const st=U.$('.bst',root);
      try{ const o=opts(), x=b.dataset.x;
        if(x==='svg') U.download(new Blob([makeSVG(gid,o.w,o.h,o)],{type:'image/svg+xml'}),name(o)+'.svg');
        if(x==='copy') U.copy(makeSVG(gid,o.w,o.h,o));
        if(x==='png') U.download(await raster(makeSVG(gid,o.w,o.h,o),o.w,o.h,'image/png'),name(o)+'.png');
        if(x==='jpg') U.download(await raster(makeSVG(gid,o.w,o.h,o),o.w,o.h,'image/jpeg',.95),name(o)+'.jpg');
        if(x==='webp') U.download(await raster(makeSVG(gid,o.w,o.h,o),o.w,o.h,'image/webp',.95),name(o)+'.webp');
        if(x==='batch'){ const files=[], n=+o.v.batch;
          for(let i=0;i<n;i++){ const oo=opts(o.seed+i,o.v.bpal?i:null); const svg=makeSVG(gid,oo.w,oo.h,oo); files.push({name:name(oo)+'.svg',blob:new Blob([svg],{type:'image/svg+xml'})});
            if(o.v.bjpg) files.push({name:name(oo)+'.jpg',blob:await raster(svg,oo.w,oo.h,'image/jpeg',.95)}); st.textContent=`${i+1}/${n} made…`; bar.style.width=`${(i+1)/n*100}%`; }
          await U.zip(files,`${gid}_variations.zip`); st.textContent='Downloaded ✓'; bar.style.width='0'; }
      }catch(e){ U.toast(e.message); } finally{ b.disabled=false; } });
  };
  gallery();
  return ()=>{ if(io) io.disconnect(); };
}
