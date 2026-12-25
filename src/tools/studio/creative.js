import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */

// ───────────────────────────────────────────────────────────────────────────
// Creative Studio — WebGL2 multi-pass shader stack.
//  • Source: 39 procedural presets or your own image.
//  • Stack: 20 effect modules (Ribbed Glass, Chromatic Dispersion, Bloom,
//    Refraction, Colour Grade, Grain, CRT, Kaleidoscope, Glitch …) in any
//    order, each with live uniforms. Save / load / randomise looks.
//  • Everything is periodic in time → seamless loops.
//  • Export PNG/JPG up to 8K, MP4/WebM up to 4K 60 fps (WebCodecs).
// ───────────────────────────────────────────────────────────────────────────
const HEAD = `#version 300 es
precision highp float;
uniform vec2 u_res; uniform float u_a; uniform vec2 u_cs; uniform float u_amp;
uniform vec3 u_c0,u_c1,u_c2,u_c3; uniform float u_scale,u_seed;
uniform sampler2D u_img; uniform vec2 u_imgRes;
out vec4 o;
#define CS (u_cs*u_amp)
float h21(vec2 p){p=fract(p*vec2(123.34,456.21)+u_seed*.0137);p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){return vec2(h21(p),h21(p+19.19));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.03+17.1;a*=.5;}return v;}
vec3 grad4(float t){t=clamp(t,0.,1.)*3.;return t<1.?mix(u_c0,u_c1,t):t<2.?mix(u_c1,u_c2,t-1.):mix(u_c2,u_c3,t-2.);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
`;
const MAIN = `
void main(){vec2 uv=gl_FragCoord.xy/u_res;vec2 p=(gl_FragCoord.xy-.5*u_res)/min(u_res.x,u_res.y)*u_scale;o=vec4(clamp(fx(uv,p),0.,1.),1);}`;
const A = (s) => `float A=u_a*u_amp;${s}`; // loop-safe angle shortcut

const P = {
  liquid: ['Liquid Gradient', ['#0b1026', '#3a1c71', '#d76d77', '#ffaf7b'], `vec2 q=p+.6*vec2(fbm(p+CS),fbm(p+3.1-CS));return grad4(fbm(q*1.3+CS*.5)*1.25-.1);`],
  plasma: ['Plasma', ['#120078', '#9d0191', '#fd3a69', '#fecd1a'], A(`float v=sin(p.x*3.+A)+sin(p.y*3.-A)+sin((p.x+p.y)*2.+A*2.)+sin(length(p)*4.-A);return grad4(v*.125+.5);`)],
  aurora: ['Aurora', ['#020814', '#19e3b1', '#4f8cff', '#b14fff'], A(`vec3 c=u_c0;for(int i=0;i<3;i++){float fi=float(i);float w=.55+.12*sin(p.x*(1.5+fi)+A+fi*2.)+.12*fbm(vec2(p.x*2.+fi*3.,fi)+CS);float d=abs(uv.y-w+fi*.08);vec3 cc=i==0?u_c1:i==1?u_c2:u_c3;c+=cc*exp(-d*14.)*.8*smoothstep(0.,.4,uv.y);}return c;`)],
  silk: ['Silk Waves', ['#1a1a2e', '#16213e', '#0f3460', '#e94560'], A(`float v=0.;for(int i=0;i<5;i++){float fi=float(i);v+=sin(p.x*2.+fi*.7+sin(p.y*1.5+A+fi)*1.2)*.2;}float l=smoothstep(-1.,1.,v+p.y*.6);return grad4(l)+pow(abs(sin(v*6.)),20.)*.12;`)],
  marble: ['Marble', ['#f5f0e8', '#d8cfc4', '#8c7b6b', '#2b2420'], `float n=fbm(p*1.5+CS*.4);return grad4(.5+.5*sin(p.x*4.+n*9.));`],
  voronoi: ['Voronoi Cells', ['#0d1b2a', '#1b263b', '#415a77', '#e0e1dd'], A(`p*=3.;vec2 i=floor(p),f=fract(p);float f1=9.,f2=9.;vec2 id;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 h=h22(i+g);vec2 o2=.5+.4*sin(A+6.2831*h);float d=length(g+o2-f);if(d<f1){f2=f1;f1=d;id=i+g;}else if(d<f2)f2=d;}return grad4(h21(id))*(.55+.45*smoothstep(0.,.08,f2-f1));`)],
  kaleido: ['Kaleidoscope', ['#03071e', '#6a040f', '#dc2f02', '#ffba08'], A(`float a=atan(p.y,p.x),r=length(p),n=6.;a=mod(a,6.2832/n);a=abs(a-3.1416/n);vec2 q=r*vec2(cos(a),sin(a));return grad4(fbm(q*3.+CS)*1.3-.15+.1*sin(r*10.-A));`)],
  metaballs: ['Metaballs', ['#0f0c29', '#302b63', '#24c6dc', '#ff6ec7'], A(`float f=0.;for(int i=0;i<6;i++){float fi=float(i);vec2 c=.55*vec2(sin(A*float(1+i%3)+fi*1.7),cos(A*float(1+(i+1)%2)+fi*2.3));f+=.045/dot(p-c,p-c);}return mix(u_c0,grad4(fract(f*.12)+.15),smoothstep(.9,1.05,f));`)],
  stripes: ['Warped Stripes', ['#264653', '#2a9d8f', '#e9c46a', '#e76f51'], `float n=fbm(p+CS*.5);float k=mod(floor((p.x+p.y)*2.+n*2.5),4.);return k<1.?u_c0:k<2.?u_c1:k<3.?u_c2:u_c3;`],
  sunburst: ['Sunburst', ['#ff9f1c', '#ffbf69', '#fff3b0', '#ffffff'], A(`float a=atan(p.y,p.x);float v=step(.5,fract(a/6.2832*16.+A/6.2832));return mix(u_c0,u_c1,v)*(1.-length(p)*.25)+u_c2*exp(-length(p)*3.);`)],
  tunnel: ['Grid Tunnel', ['#05010f', '#ff00e6', '#00e5ff', '#ffffff'], A(`vec2 q=vec2(atan(p.y,p.x)/6.2832*8.,.3/max(length(p),.01)+A/6.2832*2.);vec2 g=abs(fract(q)-.5);float l=smoothstep(.42,.5,max(g.x,g.y));return mix(u_c0,mix(u_c1,u_c2,uv.y),l)*smoothstep(0.,.5,length(p));`)],
  halftoneFlow: ['Halftone Flow', ['#f4efe6', '#111111', '#e63946', '#1d3557'], `float s=24.;vec2 g=fract(p*s)-.5;vec2 c=floor(p*s)/s;float n=fbm(c*2.+CS);return mix(u_c0,grad4(n+.2),step(length(g),n*.7));`],
  holo: ['Holographic Foil', ['#c0c0ff', '#ffc0e0', '#c0fff0', '#ffffc0'], `float n=fbm(p*2.+CS);vec3 c=.5+.5*cos(6.2831*(n*2.+uv.x+vec3(0,.33,.67)));return mix(c,grad4(n),.4);`],
  smoke: ['Ink Smoke', ['#050505', '#ff4d6d', '#7b2cbf', '#ffd6a5'], `vec2 q=vec2(fbm(p+CS),fbm(p+5.2+CS));vec2 r=vec2(fbm(p+4.*q+1.7),fbm(p+4.*q+9.2));float f=fbm(p+4.*r);vec3 c=mix(u_c0,u_c1,clamp(f*f*4.,0.,1.));c=mix(c,u_c2,clamp(length(q),0.,1.)*.6);return mix(c,u_c3,clamp(r.x*r.x,0.,1.)*.5);`],
  orbs: ['Gradient Orbs', ['#0b0b12', '#ff5f6d', '#ffc371', '#4f8cff'], A(`vec3 c=u_c0;for(int i=0;i<4;i++){float fi=float(i);vec2 m=.45*vec2(cos(A+fi*1.57),sin(A*float(1+i%2)+fi));vec3 cc=i==0?u_c1:i==1?u_c2:i==2?u_c3:u_c1;c=mix(c,cc,exp(-dot(p-m,p-m)*3.5)*.85);}return c;`)],
  chrome: ['Chrome Liquid', ['#0a0a0a', '#6b7280', '#e5e7eb', '#ffffff'], `vec2 q=p+.5*vec2(fbm(p*1.2+CS),fbm(p*1.2-CS+4.));float n=fbm(q*2.);float e=abs(sin(n*12.));return grad4(pow(e,.6));`],
  lava: ['Lava Lamp', ['#1a0500', '#b91c1c', '#f97316', '#fde047'], A(`float f=0.;for(int i=0;i<7;i++){float fi=float(i);vec2 c=vec2(sin(fi*1.9)*.7,sin(A*float(1+i%2)+fi*2.1)*.8);f+=.03/dot(p-c,p-c);}return grad4(clamp(f*.35,0.,1.));`)],
  ripple: ['Water Ripples', ['#023047', '#219ebc', '#8ecae6', '#ffffff'], A(`float v=0.;for(int i=0;i<3;i++){vec2 c=vec2(sin(float(i)*2.3),cos(float(i)*1.7))*.5;v+=sin(length(p-c)*18.-A*float(2+i))/(1.+length(p-c)*3.);}return grad4(.5+v*.35);`)],
  starfield: ['Starfield Warp', ['#000005', '#4f8cff', '#ffffff', '#ff6ec7'], A(`vec3 c=u_c0;for(int l=0;l<4;l++){float fl=float(l);float z=fract(fl*.25+A/6.2832);vec2 q=p/(1.1-z)*3.;vec2 g=floor(q);vec2 f=fract(q)-.5;float h=h21(g+fl);if(h>.85){float d=length(f-(h22(g)-.5)*.6);c+=mix(u_c1,u_c2,h)*smoothstep(.06,0.,d)*z*1.5;}}return c;`)],
  hexPulse: ['Hex Tiles Pulse', ['#0b132b', '#1c2541', '#5bc0be', '#ffffff'], A(`vec2 s=vec2(1.,1.732);vec2 q=p*5.;vec2 a=mod(q,s)-s*.5;vec2 b=mod(q-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;vec2 id=q-g;float d=max(abs(g.x)*.866+abs(g.y)*.5,abs(g.y));float pul=.5+.5*sin(A+length(id)*.6);return mix(u_c0,grad4(pul),smoothstep(.48,.44,d));`)],
  truchetFlow: ['Truchet Flow', ['#111827', '#f472b6', '#22d3ee', '#fde047'], A(`vec2 q=p*5.;vec2 g=floor(q);vec2 f=fract(q);if(h21(g)>.5)f.x=1.-f.x;float d=min(abs(length(f)-.5),abs(length(f-1.)-.5));float t=fract(atan(f.y,f.x)*.6+A/6.2832);return mix(u_c0,grad4(t),smoothstep(.12,.08,d));`)],
  moire: ['Moiré Waves', ['#000000', '#ffffff', '#ff2e88', '#00e5ff'], A(`vec2 c1=vec2(-.3,0)+CS*.2,c2=vec2(.3,0)-CS*.2;float v=sin(length(p-c1)*60.)*sin(length(p-c2)*60.);return grad4(.5+.5*v);`)],
  topo: ['Noise Contours', ['#0f172a', '#334155', '#38bdf8', '#e0f2fe'], `float n=fbm(p*1.6+CS*.3);float l=abs(fract(n*14.)-.5);return mix(grad4(n),u_c3,smoothstep(.06,.0,l)*.8);`],
  rainbow: ['Rainbow Bands', ['#ff0000', '#00ff00', '#0000ff', '#ffffff'], A(`float n=fbm(p*.8+CS*.4);vec3 c=.5+.5*cos(6.2831*(p.y*.6+n+vec3(0,.33,.67))+A);return c;`)],
  electric: ['Electric Lines', ['#020617', '#7c3aed', '#22d3ee', '#ffffff'], A(`vec3 c=u_c0;for(int i=0;i<4;i++){float fi=float(i);float y=fbm(vec2(p.x*2.+fi*5.,fi)+CS)*1.2-.6;float d=abs(p.y-y);c+=mix(u_c1,u_c2,fi/3.)*(.004/d);}return c;`)],
  clouds: ['Cloud Sky', ['#1e3a8a', '#60a5fa', '#e0f2fe', '#ffffff'], `vec3 sky=mix(u_c1,u_c0,uv.y);float n=fbm(p*1.5+CS*.6+vec2(0,3.));float c=smoothstep(.45,.8,n);return mix(sky,mix(u_c2,u_c3,c),c);`],
  fire: ['Fire', ['#000000', '#7f1d1d', '#f97316', '#fef08a'], `vec2 q=p;q.y-=.3;float n=fbm(vec2(q.x*3.,q.y*2.)-vec2(0.,1.)*0.+CS*.6+vec2(0,-q.y*2.));float f=clamp(n*1.6-(q.y+.6)*.9,0.,1.);return grad4(pow(f,1.2));`],
  caustics: ['Ocean Caustics', ['#03045e', '#0077b6', '#90e0ef', '#ffffff'], `vec2 q=p*3.;float c=0.;for(int i=0;i<3;i++){q=abs(fract(q+CS*.3*float(i+1)+fbm(q*.5))-.5)*1.6;c+=.1/length(q);}return grad4(clamp(c*.25,0.,1.));`],
  galaxy: ['Spiral Galaxy', ['#000000', '#312e81', '#f472b6', '#fef3c7'], A(`float r=length(p),a=atan(p.y,p.x);float arm=sin(a*2.-log(r+.01)*5.+A);float n=fbm(p*4.+CS);float g=exp(-r*2.5)*(.6+.4*arm)+n*.15*exp(-r);return grad4(clamp(g*1.5,0.,1.))+u_c3*exp(-r*18.);`)],
  synth: ['Retro Synth Grid', ['#120024', '#ff2e88', '#ffcc00', '#00e5ff'], A(`vec3 c=mix(u_c0,u_c1*.4,uv.y);float hz=-.05;if(p.y<hz){float z=.4/(hz-p.y);vec2 g=vec2(p.x*z,z+A/6.2832*4.);vec2 l=abs(fract(g)-.5);c=mix(u_c0,u_c3,smoothstep(.45,.5,max(l.x,l.y))*clamp(1.5-z*.08,0.,1.));}else{float d=length(p-vec2(0,.25));float s=smoothstep(.36,.35,d)*step(.0,sin((p.y-.25)*60.)+ (p.y-.1)*8.);c=mix(c,mix(u_c2,u_c1,(.6-p.y)*1.2),s);}return c;`)],
  pixelMosaic: ['Pixel Mosaic', ['#1e1b4b', '#7c3aed', '#f472b6', '#fde047'], `vec2 g=floor(p*14.);float n=fbm(g*.12+CS*.5);return grad4(floor(n*6.)/5.);`],
  polka: ['Polka Pulse', ['#fef3c7', '#f59e0b', '#ef4444', '#7c3aed'], A(`vec2 g=fract(p*6.)-.5;vec2 id=floor(p*6.);float r=.2+.15*sin(A+id.x*.7+id.y*.5);return mix(u_c0,grad4(h21(id)),smoothstep(r,r-.02,length(g)));`)],
  swirl: ['Swirl Twist', ['#0f172a', '#06b6d4', '#a855f7', '#f9fafb'], A(`float r=length(p);vec2 q=rot(r*3.+A)*p;float v=sin(q.x*8.)*.5+.5;return grad4(v*(1.-r*.3));`)],
  bars: ['Equalizer Bars', ['#0a0a0a', '#22c55e', '#facc15', '#ef4444'], A(`float x=floor(uv.x*40.);float h=.2+.6*fbm(vec2(x*.3,0.)+CS*1.5)*1.2;float on=step(uv.y,h)*step(.15,fract(uv.x*40.));return mix(u_c0,grad4(uv.y/h*.9),on);`)],
  gooey: ['Gooey Blobs', ['#fdf2f8', '#ec4899', '#8b5cf6', '#06b6d4'], A(`float d=9.;vec3 col=u_c0;for(int i=0;i<5;i++){float fi=float(i);vec2 c=.5*vec2(cos(A+fi*1.3),sin(A*float(1+i%2)+fi*2.));float di=length(p-c)-.22;float k=.18;float hh=clamp(.5+.5*(di-d)/k,0.,1.);d=mix(di,d,hh)-k*hh*(1.-hh);}return mix(grad4(.4+p.y*.5),u_c0,smoothstep(0.,.01,d));`)],
  prism: ['Prism Light Rays', ['#000000', '#ff0040', '#00ff88', '#4f8cff'], A(`vec3 c=vec3(0);for(int i=0;i<3;i++){float fi=float(i);float a=atan(p.y+.6,p.x)+fi*.04-.0;float ray=pow(abs(sin(a*18.+A+fi)),40.);c+=(i==0?u_c1:i==1?u_c2:u_c3)*ray*smoothstep(1.8,0.,length(p+vec2(0,.6)));}return u_c0+c;`)],
  bokeh: ['Bokeh Lights', ['#020617', '#f59e0b', '#ec4899', '#38bdf8'], A(`vec3 c=u_c0;for(int i=0;i<24;i++){float fi=float(i);vec2 m=(h22(vec2(fi,3.))-.5)*vec2(2.,1.4)+.08*vec2(cos(A+fi),sin(A+fi*1.3));float r=.05+.12*h21(vec2(fi,9.));float d=length(p-m);c+=grad4(h21(vec2(fi,1.)))*smoothstep(r,r*.85,d)*.35;}return c;`)],
  mesh4: ['Mesh Gradient 4-Corner', ['#ff9a9e', '#fad0c4', '#a18cd1', '#84fab0'], `vec2 q=uv+.08*vec2(fbm(p+CS),fbm(p-CS+5.));vec3 t=mix(u_c0,u_c1,q.x);vec3 b=mix(u_c2,u_c3,q.x);return mix(b,t,q.y);`],
  bubbles: ['Iridescent Bubbles', ['#0b1020', '#a5b4fc', '#f0abfc', '#99f6e4'], A(`vec3 c=u_c0;for(int i=0;i<10;i++){float fi=float(i);vec2 m=(h22(vec2(fi,7.))-.5)*vec2(1.8,1.2)+.1*vec2(sin(A+fi),cos(A*float(1+i%2)+fi));float r=.08+.18*h21(vec2(fi,2.));float d=length(p-m);float rim=smoothstep(r,r-.015,d)-smoothstep(r-.02,r-.05,d);vec3 ir=.5+.5*cos(6.2831*(d*4.+fi*.1+vec3(0,.33,.67)));c+=ir*rim*.9+grad4(fi/10.)*smoothstep(r,0.,d)*.08;}return c;`)],
};

// ── effect modules (post passes). Each sees `vec2 uv` and `vec3 T(vec2)`. ──
const FXH = `#version 300 es
precision highp float;
uniform sampler2D u_tex; uniform vec2 u_res; uniform float u_a; uniform vec2 u_cs;
uniform float p0,p1,p2,p3,p4,p5; uniform vec3 c0,c1;
in vec2 v_uv; out vec4 o;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){return vec2(h21(p),h21(p+19.19));}
vec3 T(vec2 uv){return texture(u_tex,uv).rgb;}
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec2 ASP(){return vec2(u_res.x/u_res.y,1.);}
`;
const FX = {
  ribbed: { name: 'Ribbed Glass', p: [['Ribs', 4, 120, 1, 28], ['Refraction', 0, 3, 0.01, 0.9], ['Angle°', -90, 90, 1, 0], ['Highlight', 0, 2, 0.01, 0.6], ['Shadow', 0, 1, 0.01, 0.35]], src: `float an=radians(p2);vec2 dir=vec2(cos(an),sin(an));float t=dot((uv-.5)*ASP(),dir)*p0;float f=fract(t);vec2 off=dir*(f-.5)*p1*.06/ASP();vec3 c=T(uv+off);c+=smoothstep(.7,1.,f)*p3*.18;c*=1.-p4*smoothstep(.35,0.,f)*.5;return c;` },
  chroma: { name: 'Chromatic Dispersion', p: [['Amount', 0, 3, 0.01, 0.6], ['Radial (0) / linear (1)', 0, 1, 1, 0], ['Angle°', -180, 180, 1, 0]], src: `vec2 d=p1>.5?vec2(cos(radians(p2)),sin(radians(p2)))*.01*p0:(uv-.5)*.03*p0;return vec3(T(uv+d).r,T(uv).g,T(uv-d).b);` },
  warp: { name: 'Wave Distortion', p: [['Amount', 0, 3, 0.01, 0.6], ['Frequency', 0.2, 10, 0.1, 3], ['Speed (loops)', 0, 4, 1, 1]], src: `vec2 q=uv+vec2(sin(uv.y*p1*6.28+u_a*p2),cos(uv.x*p1*6.28+u_a*p2))*.01*p0;return T(q);` },
  bloom: { name: 'Bloom', p: [['Threshold', 0, 1, 0.01, 0.6], ['Intensity', 0, 3, 0.01, 1], ['Radius', 0.5, 12, 0.1, 4]], src: `vec3 c=T(uv);vec3 b=vec3(0);float r=p2/u_res.y*8.;for(int i=0;i<16;i++){float a=float(i)*.3927;for(int k=1;k<=2;k++){vec2 o2=vec2(cos(a),sin(a))*r*float(k)/ASP();vec3 s=T(uv+o2);b+=max(s-p0,0.);}}return c+b/32.*p1*2.;` },
  light: { name: 'Light Sweep', p: [['Intensity', 0, 2, 0.01, 0.6], ['Width', 0.02, 0.6, 0.01, 0.15], ['Angle°', -90, 90, 1, 25]], src: `vec2 d=vec2(cos(radians(p2)),sin(radians(p2)));float x=dot(uv-.5,d);float pos=fract(u_a/6.2832)*2.2-1.1;return T(uv)+exp(-pow((x-pos)/p1,2.))*p0;` },
  refract: { name: 'Glass Refraction Blob', p: [['Radius', 0.05, 0.6, 0.01, 0.25], ['Strength', -1, 1, 0.01, 0.35], ['Orbit', 0, 0.4, 0.01, 0.2], ['Rim light', 0, 1, 0.01, 0.4]], src: `vec2 c=.5+u_cs*p2/ASP()*vec2(1.,1.);vec2 q=(uv-c)*ASP();float d=length(q);vec3 col=T(uv);if(d<p0){float k=1.-d/p0;vec2 uv2=uv-(uv-c)*k*p1;col=T(uv2)*1.05+smoothstep(.85,1.,d/p0)*p3*.5+pow(k,6.)*.15;}return col;` },
  grade: { name: 'Colour Grade', p: [['Exposure', -2, 2, 0.01, 0], ['Contrast', 0.5, 2, 0.01, 1.05], ['Saturation', 0, 2, 0.01, 1.1], ['Hue shift°', -180, 180, 1, 0], ['Temperature', -1, 1, 0.01, 0], ['Tint', -1, 1, 0.01, 0]], src: `vec3 c=T(uv)*exp2(p0);c=(c-.5)*p1+.5;float l=L(c);c=mix(vec3(l),c,p2);float h=radians(p3);mat3 m=mat3(.299,.587,.114,.596,-.274,-.322,.211,-.523,.312);mat3 mi=mat3(1.,.956,.621,1.,-.272,-.647,1.,-1.106,1.703);vec3 y=c*m;y.yz=mat2(cos(h),-sin(h),sin(h),cos(h))*y.yz;c=y*mi;c+=vec3(p4,0,-p4)*.08+vec3(0,p5,0)*.06;return c;` },
  grain: { name: 'Film Grain', p: [['Amount', 0, 0.5, 0.005, 0.08], ['Size', 0.5, 4, 0.1, 1.2]], src: `return T(uv)+(h21(floor(uv*u_res/p1)+fract(u_a*7.13)*91.)-.5)*p0;` },
  vignette: { name: 'Vignette', p: [['Amount', 0, 1, 0.01, 0.5], ['Softness', 0.1, 1.5, 0.01, 0.6]], src: `float d=length((uv-.5)*ASP()*1.1);return T(uv)*(1.-p0*smoothstep(1.-p1,1.2,d*1.4));` },
  pixelate: { name: 'Pixelate', p: [['Pixel size', 2, 80, 1, 12]], src: `vec2 s=vec2(p0)/u_res;return T((floor(uv/s)+.5)*s);` },
  halftone: { name: 'Halftone Screen', p: [['Cell px', 3, 60, 1, 10], ['Angle°', 0, 90, 1, 45], ['Colour dots (1) / ink (0)', 0, 1, 1, 1]], src: `vec2 px=uv*u_res;mat2 r=mat2(cos(radians(p1)),-sin(radians(p1)),sin(radians(p1)),cos(radians(p1)));vec2 q=r*px/p0;vec2 g=fract(q)-.5;vec2 cc=(floor(q)+.5)*p0;vec2 cuv=(transpose(r)*cc)/u_res;vec3 s=T(cuv);float rad=sqrt(1.-L(s))*.62;float on=smoothstep(rad,rad-.06,length(g));return p2>.5?mix(vec3(1.),s,on):mix(c1,c0,on);`, c: ['#111111', '#f5f0e6'] },
  posterize: { name: 'Posterize', p: [['Levels', 2, 16, 1, 5]], src: `return floor(T(uv)*p0+.5)/p0;` },
  crt: { name: 'CRT / Scanlines', p: [['Scanlines', 0, 1, 0.01, 0.4], ['Line px', 1, 8, 0.5, 3], ['Curvature', 0, 0.5, 0.01, 0.12], ['RGB mask', 0, 1, 0.01, 0.3]], src: `vec2 q=uv*2.-1.;q*=1.+p2*dot(q.yx,q.yx)*.5;vec2 u2=q*.5+.5;if(u2.x<0.||u2.y<0.||u2.x>1.||u2.y>1.)return vec3(0);vec3 c=T(u2);c*=1.-p0*(.5+.5*sin(u2.y*u_res.y*3.1416/p1));float m=mod(gl_FragCoord.x,3.);c*=mix(vec3(1),vec3(m<1.?1.2:.8,m<2.&&m>=1.?1.2:.8,m>=2.?1.2:.8),p3);return c;` },
  kaleido: { name: 'Kaleidoscope', p: [['Segments', 2, 16, 1, 6], ['Spin (loops)', 0, 3, 1, 0], ['Zoom', 0.3, 3, 0.01, 1]], src: `vec2 q=(uv-.5)*ASP()/p2;float a=atan(q.y,q.x)+u_a*p1;float r=length(q);float s=6.2832/p0;a=mod(a,s);a=abs(a-s*.5);q=r*vec2(cos(a),sin(a));return T(q/ASP()+.5);` },
  blur: { name: 'Blur', p: [['Radius px', 0, 40, 0.5, 6]], src: `vec3 c=vec3(0);float n=0.;for(int i=0;i<24;i++){float a=float(i)*2.39996;float r=sqrt(float(i)/24.)*p0;vec2 o2=vec2(cos(a),sin(a))*r/u_res;c+=T(uv+o2);n+=1.;}return c/n;` },
  sharpen: { name: 'Sharpen', p: [['Amount', 0, 3, 0.01, 0.8]], src: `vec2 e=1./u_res;vec3 c=T(uv);vec3 b=(T(uv+vec2(e.x,0))+T(uv-vec2(e.x,0))+T(uv+vec2(0,e.y))+T(uv-vec2(0,e.y)))*.25;return c+(c-b)*p0;` },
  glitch: { name: 'Glitch Blocks', p: [['Amount', 0, 1, 0.01, 0.25], ['Changes per loop', 1, 40, 1, 12], ['RGB split', 0, 2, 0.01, 0.5]], src: `vec2 b=floor(uv*vec2(6.,28.));float t=floor(u_a/6.2832*p1);float r=h21(b+t*3.1);vec2 q=uv;if(r<p0)q.x+=(h21(b+t)-.5)*.15;float s=p2*.006*step(r,p0*1.5);return vec3(T(q+vec2(s,0)).r,T(q).g,T(q-vec2(s,0)).b);` },
  duotone: { name: 'Duotone', p: [['Mix', 0, 1, 0.01, 1], ['Contrast', 0.5, 2, 0.01, 1.1]], src: `vec3 c=T(uv);float l=clamp((L(c)-.5)*p1+.5,0.,1.);return mix(c,mix(c0,c1,l),p0);`, c: ['#1e1b4b', '#fde047'] },
  frosted: { name: 'Frosted Glass', p: [['Frost', 0, 3, 0.01, 1], ['Grain px', 1, 6, 0.5, 2]], src: `vec3 c=vec3(0);for(int i=0;i<6;i++){vec2 j=(h22(floor(uv*u_res/p1)+float(i)*7.)-.5)*p0*.012;c+=T(uv+j);}return c/6.*1.03;` },
  edges: { name: 'Neon Edge Glow', p: [['Glow', 0, 4, 0.01, 1.5], ['Keep image', 0, 1, 0.01, 0.6]], src: `vec2 e=1.5/u_res;float tl=L(T(uv+vec2(-e.x,e.y))),t=L(T(uv+vec2(0,e.y))),tr=L(T(uv+e)),l=L(T(uv-vec2(e.x,0))),r=L(T(uv+vec2(e.x,0))),bl=L(T(uv-e)),b=L(T(uv-vec2(0,e.y))),br=L(T(uv+vec2(e.x,-e.y)));float gx=-tl-2.*l-bl+tr+2.*r+br,gy=tl+2.*t+tr-bl-2.*b-br;float g=length(vec2(gx,gy));return T(uv)*p1+mix(c0,c1,uv.y)*g*p0;`, c: ['#22d3ee', '#ff2e88'] },
};

const LOOKS = {
  'Ribbed glass poster': { preset: 'orbs', fx: [['ribbed', [36, 1.1, 0, 0.7, 0.35]], ['grain', [0.07, 1.2]], ['vignette', [0.35, 0.6]]] },
  'Dreamy bloom': { preset: 'liquid', fx: [['bloom', [0.55, 1.4, 5]], ['grade', [0.1, 1.05, 1.25, 0, 0.2, 0]], ['grain', [0.05, 1.2]]] },
  'Retro CRT': { preset: 'synth', fx: [['chroma', [0.8, 0, 0]], ['crt', [0.45, 3, 0.15, 0.35]], ['vignette', [0.6, 0.5]]] },
  'Glass lens': { preset: 'stripes', fx: [['refract', [0.28, 0.45, 0.2, 0.5]], ['chroma', [0.5, 0, 0]]] },
  'Pop art': { preset: 'gooey', fx: [['halftone', [9, 45, 1]], ['posterize', [5]]] },
  'Neon edges': { preset: 'voronoi', fx: [['edges', [2.2, 0.25]], ['bloom', [0.4, 1.2, 4]]] },
  'Frosted pastel': { preset: 'mesh4', fx: [['frosted', [1.4, 2]], ['grain', [0.06, 1.5]]] },
  'Glitch': { preset: 'tunnel', fx: [['glitch', [0.3, 14, 0.7]], ['crt', [0.25, 2, 0.05, 0.2]]] },
};

export function mount(root) {
  let stack = []; let img = null; let imgTex = null; let uid = 0;
  root.innerHTML = `<div class="split" style="grid-template-columns:360px minmax(0,1fr)"><div>
    <div class="card col ctrls">
      <h3>🎛 Source</h3>
      <div class="row"><label style="flex:1">Source<select data-k="src"><option value="preset">Shader preset</option><option value="image">My image</option></select></label><label style="flex:1">Look<select data-k="look"><option value="">— apply a look —</option>${Object.keys(LOOKS).map((k) => `<option>${k}</option>`).join('')}</select></label></div>
      <label class="psel">Preset (${Object.keys(P).length})<select data-k="preset">${Object.entries(P).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
      <label class="isel" style="display:none">Image<input type="file" class="imgIn" accept="image/*"></label>
      <div class="row cols">${[0, 1, 2, 3].map((i) => `<input type="color" data-k="c${i}">`).join('')}<button class="sec small" data-a="rcol">🎲 colours</button></div>
      ${U.range('loop', 'Loop length (s)', 2, 30, 1, 8)}${U.range('amp', 'Motion amount', 0, 3, 0.05, 1)}${U.range('scale', 'Scale', 0.3, 4, 0.05, 1.5)}
      <div class="row"><label style="flex:1">Seed<input type="number" data-k="seed" value="1"></label><button class="sec" data-a="rnd">🎲</button><label class="chk"><input type="checkbox" data-k="pause"> Pause</label></div>
    </div>
    <div class="card col"><h3>✨ Effect stack <span class="small muted">(runs top → bottom)</span></h3>
      <div class="row"><select class="addSel" style="flex:1">${Object.entries(FX).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select><button data-a="add">+ Add</button></div>
      <div class="stack col"></div>
      <div class="row"><button class="sec small" data-a="randLook">🎲 Random look</button><button class="sec small" data-a="saveLook">Save look</button><label class="small">Load look<input type="file" class="lookIn" accept=".json" style="width:110px"></label><button class="sec small" data-a="clearFx">Clear</button></div></div>
    <div class="card col"><h3>⬇ Export</h3>
      <label>Output size<select data-k="size"><option value="1920x1080">1920×1080 (HD)</option><option value="2560x1440">2560×1440 (2K)</option><option value="3840x2160">3840×2160 (4K)</option><option value="1080x1920">1080×1920 (vertical)</option><option value="2160x3840">2160×3840 (vertical 4K)</option><option value="1080x1350">1080×1350 (4:5)</option><option value="2000x2000">2000×2000</option><option value="3000x3000">3000×3000 (album art)</option><option value="6000x4000">6000×4000 (stock still)</option><option value="7680x4320">7680×4320 (8K still)</option></select></label>
      <div class="row"><button data-a="png">PNG</button><button class="sec" data-a="jpg">JPG</button></div>
      <div class="row"><label>FPS<select data-k="fps"><option>24</option><option selected>30</option><option>60</option></select></label><label>File<select data-k="fmt"><option value="mp4">MP4</option><option value="webm">WebM</option><option value="mov">MOV</option></select></label><button data-a="vid">● Seamless loop video</button></div>
      <div class="progress"><div></div></div><div class="small muted st">Videos are exactly one loop long, so they repeat seamlessly.</div></div>
  </div><div class="preview" style="padding:0;overflow:hidden;position:sticky;top:70px"><canvas style="width:100%;height:auto;display:block;max-height:none"></canvas></div></div>`;
  const ctr = U.$('.ctrls', root); U.bindShow(ctr); U.bindShow(root);
  const cv = U.$('canvas', root); const st = U.$('.st', root); const bar = U.$('.progress div', root);
  const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  if (!gl) { U.$('.preview', root).innerHTML = '<span class="bad">WebGL2 is not available in this browser.</span>'; return undefined; }
  const VS = '#version 300 es\nin vec2 a;out vec2 v_uv;void main(){v_uv=a*.5+.5;gl_Position=vec4(a,0,1);}';
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const cache = {};
  const prog = (key, fs) => {
    if (cache[key]) return cache[key];
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`${key}: ${gl.getShaderInfoLog(sh)}`); return sh; };
    const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    const loc = (n) => gl.getUniformLocation(pr, n); cache[key] = { pr, loc, a: gl.getAttribLocation(pr, 'a') }; return cache[key];
  };
  const IMGSRC = 'vec3 fx(vec2 uv,vec2 p){vec2 r=u_imgRes;float s=max(u_res.x/r.x,u_res.y/r.y)*(1.+.04*u_amp+.03*u_amp*sin(u_a));vec2 q=(gl_FragCoord.xy-.5*u_res)/(r*s)+.5+CS*.01;return texture(u_img,vec2(q.x,q.y)).rgb;}';
  const baseProg = (key) => prog(`base:${key}`, HEAD + (key === '__img' ? IMGSRC : `vec3 fx(vec2 uv,vec2 p){${P[key][2]}}`) + MAIN);
  const fxProg = (key) => prog(`fx:${key}`, `${FXH}vec3 fxx(vec2 uv){${FX[key].src}}void main(){o=vec4(clamp(fxx(v_uv),0.,1.),1);}`);
  // ping-pong framebuffers
  let fb = []; let fbW = 0; let fbH = 0;
  const ensureFB = (w, h) => {
    if (fbW === w && fbH === h && fb.length) return; fb.forEach((x) => { gl.deleteFramebuffer(x.f); gl.deleteTexture(x.t); }); fb = [];
    for (let i = 0; i < 2; i += 1) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.MIRRORED_REPEAT)); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); fb.push({ t, f }); }
    fbW = w; fbH = h;
  };
  const quad = (pg) => { gl.useProgram(pg.pr); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(pg.a); gl.vertexAttribPointer(pg.a, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const vals = () => U.vals(ctr);
  const draw = (phase) => {
    const v = vals(); const W = cv.width; const H = cv.height; const a = phase * Math.PI * 2; const active = stack.filter((s) => s.on);
    ensureFB(W, H); gl.viewport(0, 0, W, H);
    const useImg = v.src === 'image' && imgTex; const bp = baseProg(useImg ? '__img' : v.preset);
    gl.bindFramebuffer(gl.FRAMEBUFFER, active.length ? fb[0].f : null); gl.useProgram(bp.pr);
    gl.uniform2f(bp.loc('u_res'), W, H); gl.uniform1f(bp.loc('u_a'), a); gl.uniform2f(bp.loc('u_cs'), Math.cos(a), Math.sin(a)); gl.uniform1f(bp.loc('u_amp'), v.amp);
    [0, 1, 2, 3].forEach((i) => gl.uniform3fv(bp.loc(`u_c${i}`), U.rgb(v[`c${i}`]).map((x) => x / 255))); gl.uniform1f(bp.loc('u_scale'), v.scale); gl.uniform1f(bp.loc('u_seed'), v.seed);
    if (useImg) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, imgTex); gl.uniform1i(bp.loc('u_img'), 1); gl.uniform2f(bp.loc('u_imgRes'), img.naturalWidth, img.naturalHeight); gl.activeTexture(gl.TEXTURE0); }
    quad(bp);
    active.forEach((s, i) => {
      const last = i === active.length - 1; const src = fb[i % 2]; const dst = last ? null : fb[(i + 1) % 2]; const pg = fxProg(s.key);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.useProgram(pg.pr); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(pg.loc('u_tex'), 0);
      gl.uniform2f(pg.loc('u_res'), W, H); gl.uniform1f(pg.loc('u_a'), a); gl.uniform2f(pg.loc('u_cs'), Math.cos(a), Math.sin(a));
      for (let k = 0; k < 6; k += 1) gl.uniform1f(pg.loc(`p${k}`), s.p[k] ?? 0);
      const cc = s.c || FX[s.key].c || ['#000000', '#ffffff']; gl.uniform3fv(pg.loc('c0'), U.rgb(cc[0]).map((x) => x / 255)); gl.uniform3fv(pg.loc('c1'), U.rgb(cc[1]).map((x) => x / 255));
      quad(pg);
    });
  };
  // ── stack UI ──
  const stackEl = U.$('.stack', root);
  const drawStack = () => {
    stackEl.innerHTML = stack.length ? '' : '<div class="small muted">No effects yet — add one above or pick a Look.</div>';
    stack.forEach((s, i) => {
      const m = FX[s.key]; const el = U.el(`<div class="card" style="margin:0;padding:10px" data-i="${i}"><div class="row" style="align-items:center"><label class="chk" style="flex:1"><input type="checkbox" data-on ${s.on ? 'checked' : ''}> <b>${i + 1}. ${m.name}</b></label><button class="sec small" data-mv="-1">▲</button><button class="sec small" data-mv="1">▼</button><button class="sec small" data-rm>✕</button></div>
        <div class="col" style="gap:6px;margin-top:6px">${m.p.map((pp, k) => `<label>${pp[0]} <b>${s.p[k]}</b><input type="range" data-p="${k}" min="${pp[1]}" max="${pp[2]}" step="${pp[3]}" value="${s.p[k]}"></label>`).join('')}${m.c ? `<div class="row">${(s.c || m.c).map((c, k) => `<label>Colour ${k + 1}<input type="color" data-cc="${k}" value="${c}"></label>`).join('')}</div>` : ''}</div></div>`);
      stackEl.append(el);
    });
  };
  const addFx = (key, p) => { const m = FX[key]; stack.push({ id: (uid += 1), key, on: true, p: p ? p.slice() : m.p.map((x) => x[4]), c: m.c ? m.c.slice() : null }); drawStack(); };
  stackEl.addEventListener('input', (e) => { const card = e.target.closest('[data-i]'); if (!card) return; const s = stack[+card.dataset.i]; if (e.target.dataset.p != null) { s.p[+e.target.dataset.p] = +e.target.value; e.target.previousElementSibling.textContent = e.target.value; } if (e.target.dataset.cc != null) s.c[+e.target.dataset.cc] = e.target.value; if (e.target.dataset.on != null) s.on = e.target.checked; });
  stackEl.addEventListener('click', (e) => { const card = e.target.closest('[data-i]'); if (!card) return; const i = +card.dataset.i; if (e.target.dataset.rm != null) { stack.splice(i, 1); drawStack(); } if (e.target.dataset.mv) { const j = i + +e.target.dataset.mv; if (j >= 0 && j < stack.length) { [stack[i], stack[j]] = [stack[j], stack[i]]; drawStack(); } } });
  const B = (a) => U.$(`[data-a="${a}"]`, root);
  B('add').onclick = () => addFx(U.$('.addSel', root).value);
  B('clearFx').onclick = () => { stack = []; drawStack(); };
  const setPreset = () => { P[vals().preset][1].forEach((c, i) => { U.$(`[data-k="c${i}"]`, ctr).value = c; }); };
  const applyLook = (name) => { const L = LOOKS[name]; if (!L) return; U.$('[data-k="preset"]', ctr).value = L.preset; setPreset(); stack = []; L.fx.forEach(([k, p]) => addFx(k, p)); };
  B('randLook').onclick = () => { const keys = Object.keys(FX); stack = []; const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i += 1) { const k = keys[Math.floor(Math.random() * keys.length)]; addFx(k, FX[k].p.map((pp) => +(pp[1] + Math.random() * (pp[2] - pp[1]) * 0.6 + (pp[4] - pp[1]) * 0.4).toFixed(2))); } };
  B('saveLook').onclick = () => U.text(JSON.stringify({ preset: vals().preset, colors: [0, 1, 2, 3].map((i) => vals()[`c${i}`]), scale: vals().scale, amp: vals().amp, fx: stack.map((s) => ({ key: s.key, on: s.on, p: s.p, c: s.c })) }, null, 2), 'creative-look.json', 'application/json');
  U.$('.lookIn', root).onchange = async (e) => { try { const j = JSON.parse(await e.target.files[0].text()); if (j.preset && P[j.preset]) U.$('[data-k="preset"]', ctr).value = j.preset; (j.colors || []).forEach((c, i) => { U.$(`[data-k="c${i}"]`, ctr).value = c; }); stack = (j.fx || []).filter((s) => FX[s.key]).map((s) => ({ id: (uid += 1), key: s.key, on: s.on !== false, p: s.p, c: s.c })); drawStack(); } catch { U.toast('Not a valid look file'); } };
  B('rcol').onclick = () => { const h = Math.random() * 360; [0, 1, 2, 3].forEach((i) => { U.$(`[data-k="c${i}"]`, ctr).value = U.hsl2hex((h + i * 40 + (i === 3 ? 140 : 0)) % 360, 60 + Math.random() * 30, i === 0 ? 8 + Math.random() * 10 : 45 + i * 10); }); };
  B('rnd').onclick = () => { U.$('[data-k="seed"]', ctr).value = Math.floor(Math.random() * 9999); };
  U.$('.imgIn', root).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; img = await U.fileToImage(f); imgTex = imgTex || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, imgTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.MIRRORED_REPEAT)); if (!stack.length) applyLook('Ribbed glass poster'); U.$('[data-k="src"]', ctr).value = 'image'; srcUI(); };
  const srcUI = () => { const im = vals().src === 'image'; U.$('.psel', root).style.display = im ? 'none' : 'flex'; U.$('.isel', root).style.display = im ? 'flex' : 'none'; };
  ctr.addEventListener('change', (e) => { const k = e.target.dataset.k; if (k === 'preset') setPreset(); if (k === 'src') srcUI(); if (k === 'look') { applyLook(e.target.value); e.target.value = ''; } });
  setPreset(); applyLook('Ribbed glass poster');
  const size = () => U.vals(root).size.split('x').map(Number);
  const previewSize = () => { const [w, h] = size(); const s = Math.min(1, 1100 / Math.max(w, h)); cv.width = Math.round(w * s); cv.height = Math.round(h * s); };
  previewSize(); root.addEventListener('change', (e) => { if (e.target.dataset.k === 'size') previewSize(); });
  let raf = 0; let busy = false; const t0 = performance.now(); let phase = 0;
  const loop = () => { const v = vals(); if (!busy) { if (!v.pause) phase = ((performance.now() - t0) / 1000 / v.loop) % 1; try { draw(phase); } catch (e) { st.textContent = e.message; } } raf = requestAnimationFrame(loop); };
  loop();
  const still = async (type) => { const [w, h] = size(); const max = gl.getParameter(gl.MAX_TEXTURE_SIZE); if (Math.max(w, h) > max) { U.toast(`This GPU supports up to ${max}px`); return; } busy = true; cv.width = w; cv.height = h; try { draw(phase); const blob = await U.canvasBlob(cv, type, 0.95); U.download(blob, `creative_${vals().preset}_${w}x${h}.${type === 'image/png' ? 'png' : 'jpg'}`); } finally { previewSize(); busy = false; } };
  B('png').onclick = () => still('image/png'); B('jpg').onclick = () => still('image/jpeg');
  B('vid').onclick = async (e) => {
    const v = U.vals(root); let [w, h] = size(); if (w * h > 3840 * 2160) { const k = Math.sqrt((3840 * 2160) / (w * h)); w = Math.round(w * k); h = Math.round(h * k); }
    e.target.disabled = true; busy = true; cv.width = w & ~1; cv.height = h & ~1; const t1 = performance.now();
    try { const r = await U.encodeVideo(cv, { fps: +v.fps, duration: +v.loop, format: v.fmt, draw: (t) => draw((t / v.loop) % 1), onProgress: (p) => { bar.style.width = `${p * 100}%`; st.textContent = `Rendering… ${Math.round(p * 100)}%`; } });
      U.download(r.blob, `creative_${v.preset}_loop_${cv.width}x${cv.height}.${r.ext}`); st.textContent = `Saved ${r.ext.toUpperCase()} ✓ in ${((performance.now() - t1) / 1000).toFixed(1)} s — it loops seamlessly.`; } catch (err) { st.textContent = err.message; }
    busy = false; previewSize(); e.target.disabled = false; bar.style.width = '0';
  };
  return () => cancelAnimationFrame(raf);
}
