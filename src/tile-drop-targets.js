const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease='cubic-bezier(.2,.72,.24,1)';
const pieceSelector='[data-pr-drop="piece"]';
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const inside=(x,y,r,pad=0)=>x>=r.left-pad&&x<=r.right+pad&&y>=r.top-pad&&y<=r.bottom+pad;
const heightGap=(y,r)=>Math.max(0,r.top-y,y-r.bottom);

export function prepareDropTargets(drag,box){
  const sequence=drag.scope.querySelector('[data-pr-drop="sequence"]');
  if(sequence){
    const area=sequence.getBoundingClientRect();
    const rows=[];
    for(const node of sequence.querySelectorAll(pieceSelector)){
      if(node===drag.source)continue;
      const b=node.getBoundingClientRect(),transform=getComputedStyle(node).transform;
      const shift=transform==='none'?null:new DOMMatrixReadOnly(transform);
      const left=b.left-area.left-(shift?.m41||0),top=b.top-area.top-(shift?.m42||0),center=top+b.height/2;
      let row=rows.at(-1);
      if(!row||Math.abs(row.center-center)>5){row={center,top,bottom:top+b.height,pieces:[]};rows.push(row);}
      row.top=Math.min(row.top,top);row.bottom=Math.max(row.bottom,top+b.height);
      row.pieces.push({node,left,right:left+b.width,mid:left+b.width/2});
    }
    drag.sequence=sequence;drag.rows=rows;
    sequence.style.setProperty('--pr-slot-width',box.width+'px');
    sequence.style.setProperty('--pr-slot-height',box.height+'px');
  }
  drag.scrollers=[];
  for(let parent=drag.scope.parentElement;parent&&parent!==document.documentElement;parent=parent.parentElement){
    if(parent.scrollHeight>parent.clientHeight+1&&/^(auto|scroll|overlay)$/.test(getComputedStyle(parent).overflowY))drag.scrollers.push(parent);
  }
  if(document.scrollingElement&&!drag.scrollers.includes(document.scrollingElement))drag.scrollers.push(document.scrollingElement);
  drag.scope.dataset.prCarrying=drag.origin;
}

function sequenceTarget(drag){
  const box=drag.sequence.getBoundingClientRect(),x=drag.x-box.left,y=drag.y-box.top;
  const last=drag.rows.at(-1);
  if(!last||y>last.bottom+10)return {node:drag.sequence,side:'zone'};
  // Frozen row geometry keeps an insertion stable while the visible chips slide aside.
  const row=drag.rows.reduce((best,next)=>Math.abs(y-next.center)<Math.abs(y-best.center)?next:best);
  if(y<drag.rows[0].top-5)return {node:drag.rows[0].pieces[0].node,side:'before'};
  for(let i=0;i<row.pieces.length;i++){
    const piece=row.pieces[i];
    if(x<=piece.mid)return {node:piece.node,side:'before'};
    if(x<=piece.right)return {node:piece.node,side:'after'};
  }
  const end=row.pieces.at(-1);
  return row===last&&x>end.right+6?{node:drag.sequence,side:'zone'}:{node:end.node,side:'after'};
}

export function tileTarget(drag){
  const hit=document.elementFromPoint(drag.x,drag.y);
  if(!hit||!drag.scope.contains(hit))return null;
  const node=hit.closest('[data-pr-drop]'),zone=node?.dataset.prDrop;
  if(drag.origin==='left'||drag.origin==='right'){
    const opposite=drag.origin==='left'?'right':'left';
    if(zone===opposite)return {node,side:'zone'};
    const column=drag.scope.querySelector('[data-pr-column="'+opposite+'"]');
    if(!column||!inside(drag.x,drag.y,column.getBoundingClientRect(),6))return null;
    // The small spaces between neighbouring answers also accept the nearer one.
    const candidates=[...column.querySelectorAll('[data-pr-drop]')].map(button=>({button,distance:heightGap(drag.y,button.getBoundingClientRect())}));
    const closest=candidates.reduce((best,c)=>!best||c.distance<best.distance?c:best,null);
    return closest&&closest.distance<=10?{node:closest.button,side:'zone'}:null;
  }
  if(zone==='pool')return drag.origin==='sequence'?{node,side:'zone'}:null;
  if(drag.sequence&&(zone==='sequence'||zone==='piece'||drag.sequence.contains(hit)))return sequenceTarget(drag);
  return null;
}

function pieceBoxes(drag){
  return new Map([...drag.sequence.querySelectorAll(pieceSelector)].filter(n=>n!==drag.source).map(n=>[n,n.getBoundingClientRect()]));
}
function setSlot(drag,target,animate){
  if(!drag.sequence)return;
  const active=target&&(target.node===drag.sequence||target.node.dataset.prDrop==='piece');
  const slot=drag.sequence.querySelector('[data-pr-slot]');
  if(!slot)return;
  const order=active?(target.node===drag.sequence?9999:Number(target.node.style.order)+(target.side==='after'?1:-1)):0;
  if(drag.slotOrder===order)return;
  const before=animate&&!reduced()?pieceBoxes(drag):null;
  for(const motion of drag.previews?.values()||[])motion.cancel();
  drag.previews=new Map();drag.slotOrder=order;
  if(active){slot.style.order=String(order);drag.sequence.dataset.prPreview=drag.origin;}
  else{delete drag.sequence.dataset.prPreview;slot.style.removeProperty('order');}
  if(!before)return;
  for(const [node,rect] of before){
    const end=node.getBoundingClientRect(),x=rect.left-end.left,y=rect.top-end.top;
    if(Math.abs(x)+Math.abs(y)<1||typeof node.animate!=='function')continue;
    const animation=node.animate([{transform:'translate3d('+x+'px,'+y+'px,0)'},{transform:'none'}],{duration:145,easing:ease});
    drag.previews.set(node,animation);
  }
}

export function markTileTarget(drag,target,animate=true){
  if(drag.target?.node===target?.node&&drag.target?.side===target?.side)return;
  if(drag.target)delete drag.target.node.dataset.prOver;
  drag.target=target;
  if(target)target.node.dataset.prOver=target.side;
  setSlot(drag,target,animate);
}
export function clearDropTargets(drag,animate){
  markTileTarget(drag,null,animate);
  delete drag.scope.dataset.prCarrying;
  if(drag.sequence){
    delete drag.sequence.dataset.prPreview;
    drag.sequence.style.removeProperty('--pr-slot-width');drag.sequence.style.removeProperty('--pr-slot-height');
  }
}

export function scrollAtEdge(drag,elapsed){
  if(!drag.moved)return false;
  for(const el of drag.scrollers){
    const page=el===document.scrollingElement;
    const r=page?{top:0,bottom:innerHeight,left:0,right:innerWidth}:el.getBoundingClientRect();
    const top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom),edge=Math.min(82,(bottom-top)*.22);
    if(edge<12||drag.x<r.left-10||drag.x>r.right+10||drag.y<top-12||drag.y>bottom+12)continue;
    const distance=drag.y<top+edge?drag.y-top:bottom-drag.y;
    if(distance>=edge)continue;
    const direction=drag.y<top+edge?-1:1;
    // Once the last drop area is in reach, leave it under a stationary finger.
    // Longer phrases can still scroll until their final line is visible.
    if(drag.sequence){
      const pool=direction<0&&drag.origin==='sequence'?drag.scope.querySelector('[data-pr-drop="pool"]'):null;
      const terminal=direction>0?drag.sequence:pool;
      const bounds=terminal?.getBoundingClientRect();
      if(bounds&&inside(drag.x,drag.y,bounds)&&(direction>0?bounds.bottom<=bottom+8:bounds.top>=top-8))return false;
    }
    const speed=.71*Math.pow(clamp((edge-distance)/edge,0,1),1.25);
    const start=el.scrollTop,limit=el.scrollHeight-el.clientHeight;
    const next=clamp(start+direction*Math.max(1,Math.round(speed*clamp(elapsed,8,36))),0,limit);
    if(next===start)continue;
    if(page)window.scrollTo({top:next,behavior:'instant'});else el.scrollTop=next;
    return el.scrollTop!==start;
  }
  return false;
}
