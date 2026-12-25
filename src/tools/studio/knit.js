import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */
export function mount(root){
  const SYM='●▲■◆★✚✖○△□◇☆♥♣♠♦';
  U.imageTool(root,{
    controls:`${U.range('st','Stitches (width)',10,250,1,60)}${U.range('colors','Colours',2,16,1,6)}${U.range('px','Cell size (px)',8,40,1,16)}
      <label>Stitch ratio<select data-k="ratio"><option value="1">1:1 (cross-stitch / pixel)</option><option value="0.8">Knitting (wider than tall)</option></select></label>
      <label class="chk"><input type="checkbox" data-k="grid" checked> Grid lines (bold every 10)</label>
      <label class="chk"><input type="checkbox" data-k="sym"> Show symbols</label>
      <label class="chk"><input type="checkbox" data-k="nums" checked> Row / column numbers</label>`,
    process(img,v){
      const [iw,ih]=U.imgSize(img), cols=Math.round(v.st), rows=Math.max(1,Math.round(cols*ih/iw*v.ratio));
      const s=U.canvas(cols,rows), sx=s.getContext('2d'); sx.drawImage(img,0,0,cols,rows);
      const d=sx.getImageData(0,0,cols,rows).data, px=[]; for(let i=0;i<d.length;i+=4) px.push([d[i],d[i+1],d[i+2]]);
      const pal=U.kmeans(px,v.colors,14).map(c=>c.rgb), grid=px.map(p=>U.nearest(pal,...p)), cnt=new Array(pal.length).fill(0); grid.forEach(g=>cnt[g]++);
      const cw=v.px, ch=Math.round(v.px*v.ratio), m=v.nums?28:4, legendH=Math.ceil(pal.length/4)*34+20;
      const c=U.canvas(cols*cw+m*2,rows*ch+m*2+legendH), x=c.getContext('2d');
      x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height);
      grid.forEach((g,i)=>{ x.fillStyle=U.hex(...pal[g]); x.fillRect(m+(i%cols)*cw,m+Math.floor(i/cols)*ch,cw,ch); });
      if(v.sym){ x.textAlign='center'; x.textBaseline='middle'; x.font=`${Math.round(ch*.6)}px sans-serif`;
        grid.forEach((g,i)=>{ const p=pal[g]; x.fillStyle=U.lum(...p)>140?'#000':'#fff'; x.fillText(SYM[g%SYM.length],m+(i%cols)*cw+cw/2,m+Math.floor(i/cols)*ch+ch/2); }); }
      if(v.grid){ for(let i=0;i<=cols;i++){ x.fillStyle=i%10===0?'#000':'rgba(0,0,0,.35)'; x.fillRect(m+i*cw-(i%10?0:.5),m,i%10?1:2,rows*ch); }
                  for(let j=0;j<=rows;j++){ x.fillStyle=j%10===0?'#000':'rgba(0,0,0,.35)'; x.fillRect(m,m+j*ch-(j%10?0:.5),cols*cw,j%10?1:2); } }
      if(v.nums){ x.fillStyle='#333'; x.font='10px sans-serif'; x.textAlign='center'; x.textBaseline='middle';
        for(let i=10;i<=cols;i+=10) x.fillText(i,m+i*cw-cw/2,m/2);
        for(let j=10;j<=rows;j+=10){ x.fillText(j,m/2,m+(rows-j)*ch+ch/2); } }
      const ly=m*2+rows*ch; x.font='12px sans-serif'; x.textAlign='left'; x.textBaseline='middle';
      pal.forEach((p,i)=>{ const lx=m+(i%4)*170, yy=ly+Math.floor(i/4)*34+10; x.fillStyle=U.hex(...p); x.fillRect(lx,yy,24,24); x.strokeStyle='#000'; x.strokeRect(lx,yy,24,24);
        x.fillStyle='#000'; x.fillText(`${v.sym?SYM[i%SYM.length]+' ':''}${U.hex(...p)} · ${cnt[i]} stitches`,lx+30,yy+12); });
      return {canvas:c,info:`${cols}×${rows} stitches · ${cols*rows} total`,pal,grid,cols,rows,cnt,cw,ch};
    },
    exports:[
      {label:'PNG chart',fn:async(r,f)=>U.download(await U.canvasBlob(r.canvas),U.base(f.name)+'_chart.png')},
      {label:'SVG (vector)',fn:async(r,f)=>{
        let s=''; for(let y=0;y<r.rows;y++){ let x0=0; for(let xx=1;xx<=r.cols;xx++){ const g=r.grid[y*r.cols+x0]; if(xx===r.cols||r.grid[y*r.cols+xx]!==g){ s+=`<rect x="${x0*r.cw}" y="${y*r.ch}" width="${(xx-x0)*r.cw}" height="${r.ch}" fill="${U.hex(...r.pal[g])}"/>`; x0=xx; } } }
        let gl=''; for(let i=0;i<=r.cols;i++) gl+=`<line x1="${i*r.cw}" y1="0" x2="${i*r.cw}" y2="${r.rows*r.ch}" stroke="#000" stroke-opacity="${i%10?.3:1}" stroke-width="${i%10?.5:1.5}"/>`;
        for(let j=0;j<=r.rows;j++) gl+=`<line x1="0" y1="${j*r.ch}" x2="${r.cols*r.cw}" y2="${j*r.ch}" stroke="#000" stroke-opacity="${j%10?.3:1}" stroke-width="${j%10?.5:1.5}"/>`;
        U.download(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${r.cols*r.cw}" height="${r.rows*r.ch}" shape-rendering="crispEdges">${s}<g>${gl}</g></svg>`],{type:'image/svg+xml'}),U.base(f.name)+'_chart.svg'); }},
      {label:'CSV grid',fn:async(r,f)=>{ const rows=[]; for(let y=0;y<r.rows;y++) rows.push(r.grid.slice(y*r.cols,(y+1)*r.cols).map(g=>g+1));
        U.text(U.csv([['# colours', ...r.pal.map((p,i)=>`${i+1}=${U.hex(...p)}`)],...rows]),U.base(f.name)+'_grid.csv','text/csv'); }}
    ]});
}
