// Estimate a small text-line tilt at thumbnail resolution before correcting the full sheet.
export function paperStats(data,width,height){
  const hist=new Uint32Array(256),dots=[];let bright=0;
  for(let i=0;i<width*height;i++){const j=i*4,light=Math.round((data[j]*3+data[j+1]*6+data[j+2])/10);hist[light]++;if(light>=174)bright++;if(light<125 && i%3===0)dots.push([i%width,Math.floor(i/width)]);}
  const pct=(hist,n)=>{let sum=0;for(let i=0;i<hist.length;i++){sum+=hist[i];if(sum>=n)return i;}return 255;};
  const white=pct(hist,width*height*.96),black=pct(hist,width*height*.035);
  if(bright<width*height*.5||dots.length<75)return {angle:0,rect:null,black:0,white:255};
  const scores=[];const shift=Math.ceil(width*.11)+3;
  for(let step=-12;step<=12;step++){
    const angle=step*.4,tan=Math.tan(angle*Math.PI/180),rows=new Uint32Array(height+shift*2);
    for(const [x,y] of dots){const r=Math.round(y-x*tan)+shift;if(r>=0&&r<rows.length)rows[r]++;}
    let energy=0;for(let i=1;i<rows.length;i++){const d=rows[i]-rows[i-1];energy+=d*d;}scores.push({angle,energy});
  }
  const flat=scores[12],best=scores.reduce((a,b)=>a.energy>b.energy?a:b);
  const x=dots.map(p=>p[0]).sort((a,b)=>a-b),y=dots.map(p=>p[1]).sort((a,b)=>a-b);
  const lo=Math.floor(dots.length*.0005),hi=dots.length-lo-1;
  const left=Math.max(0,x[lo]/width-.035),top=Math.max(0,y[lo]/height-.035);
  const right=Math.min(1,x[hi]/width+.035),bottom=Math.min(1,y[hi]/height+.035);
  const rect=right-left>.45&&bottom-top>.36?{x:left,y:top,w:right-left,h:bottom-top}:null;
  return {angle:best.energy>flat.energy*1.35?best.angle:0,rect,black:Math.min(80,black),white:Math.max(180,white)};
}
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c;};
function rotate(source,angle){
  if(!angle)return source;
  const rad=angle*Math.PI/180,s=Math.abs(Math.sin(rad)),c=Math.abs(Math.cos(rad));
  const result=canvas(source.width*c+source.height*s,source.width*s+source.height*c),ctx=result.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,result.width,result.height);ctx.translate(result.width/2,result.height/2);ctx.rotate(rad);ctx.drawImage(source,-source.width/2,-source.height/2);return result;
}
function sample(page){const scale=Math.min(1,480/Math.max(page.width,page.height)),small=canvas(page.width*scale,page.height*scale),ctx=small.getContext('2d',{willReadFrequently:true});ctx.drawImage(page,0,0,small.width,small.height);return paperStats(ctx.getImageData(0,0,small.width,small.height).data,small.width,small.height);}
export function normalizeSheet(img,{quarter=0,enhance=true}={}){
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,f=Math.min(1,2000/Math.max(w,h)),raw=canvas(w*f,h*f);
  const ctx=raw.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,raw.width,raw.height);ctx.drawImage(img,0,0,raw.width,raw.height);
  let page=rotate(raw,quarter%4*90);if(!enhance)return page;
  const info=sample(page);if(info.angle)page=rotate(page,-info.angle);
  const {rect,black,white}=info.angle?sample(page):info,b=rect||{x:0,y:0,w:1,h:1},out=canvas(page.width*b.w,page.height*b.h);
  const dst=out.getContext('2d',{willReadFrequently:true});dst.drawImage(page,b.x*page.width,b.y*page.height,b.w*page.width,b.h*page.height,0,0,out.width,out.height);
  if(white-black<242){const pixels=dst.getImageData(0,0,out.width,out.height),lut=Uint8ClampedArray.from({length:256},(_,i)=>(i-black)*255/(white-black));for(let j=0;j<pixels.data.length;j+=4){for(let k=0;k<3;k++)pixels.data[j+k]=lut[pixels.data[j+k]];}dst.putImageData(pixels,0,0);}
  return out;
}
export function normalizeBox(box){
  if(!box||!['x','y','w','h'].every(k=>Number.isFinite(box[k])))return null;
  const x=Math.max(0,box.x),y=Math.max(0,box.y),w=Math.min(1-x,box.w),h=Math.min(1-y,box.h);
  return x<1&&y<1&&w>.009&&h>.009?{x,y,w,h}:null;
}

