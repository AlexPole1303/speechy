import {useEffect,useLayoutEffect,useRef} from 'react';
import {clearDropTargets,markTileTarget,prepareDropTargets,scrollAtEdge,tileTarget} from './tile-drop-targets';
import './tile-drag.css';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = 'cubic-bezier(.2,.72,.24,1)';
const location = (x,y) => 'translate3d('+x+'px,'+y+'px,0)';

// Keep every word in its old visual position for the first frame after a
// reorder. React keeps its real destination and tab order throughout.
export function useWordPositions(selected) {
  const root=useRef(null), previous=useRef(null), animations=useRef(new Set());
  function remember(skip) {
    if(reduced() || !root.current)return;
    const boxes=new Map();
    for(const node of root.current.querySelectorAll('[data-pr-token]:not(.pr-tile-placeholder)')){
      if(node.dataset.prToken!==String(skip))boxes.set(node.dataset.prToken,node.getBoundingClientRect());
    }
    for(const motion of animations.current)motion.cancel();
    animations.current.clear();
    previous.current=boxes;
  }
  useLayoutEffect(()=>{
    const boxes=previous.current;
    previous.current=null;
    if(!boxes || reduced())return;
    for(const node of root.current.querySelectorAll('[data-pr-token]:not(.pr-tile-placeholder)')){
      const before=boxes.get(node.dataset.prToken);
      if(!before)continue;
      const after=node.getBoundingClientRect(), x=before.left-after.left, y=before.top-after.top;
      if(Math.abs(x)+Math.abs(y)<1)continue;
      const motion=node.animate([{transform:location(x,y)},{transform:'none'}],{duration:195,easing:ease});
      animations.current.add(motion);
      motion.finished.catch(()=>{}).finally(()=>animations.current.delete(motion));
    }
  },[selected]);
  return {root,remember};
}

function lift(drag) {
  if(drag.ghost)return;
  const ghost=document.createElement('span'), ink=document.createElement('span');
  ghost.className='pr-flying-tile'; ghost.setAttribute('aria-hidden','true');
  ink.textContent=drag.label; ghost.append(ink);
  const box=drag.source.getBoundingClientRect(), style=getComputedStyle(drag.source);
  drag.viewportWidth=document.documentElement.clientWidth;
  prepareDropTargets(drag,box);
  ghost.style.width=box.width+'px'; ghost.style.minHeight=box.height+'px';
  ghost.style.fontSize=style.fontSize; ghost.style.fontWeight=style.fontWeight; ghost.style.lineHeight=style.lineHeight;
  ghost.style.transform=location(drag.x-drag.offsetX,drag.y-drag.offsetY-(drag.touch?12:3));
  document.body.append(ghost);
  drag.ghost=ghost;
  drag.source.dataset.prLifted='';
}

function settle(ghost,target,done) {
  if(!ghost)return;
  if(!ghost.isConnected || !target?.isConnected || reduced() || document.hidden){done();return;}
  const end=target.getBoundingClientRect(), start=ghost.getBoundingClientRect();
  const x=end.x+(end.width-start.width)/2, y=end.y+(end.height-start.height)/2;
  const motion=ghost.animate([{transform:location(start.x,start.y),opacity:.95},{transform:location(x,y),opacity:.12}],{duration:160,easing:ease,fill:'forwards'});
  motion.finished.catch(()=>{}).finally(done);
}

export function useTileDrag(disabled,onDrop) {
  const pending=useRef(null), suppressClick=useRef(false), current=useRef({disabled,onDrop});
  const settling=useRef(new Set());
  current.current={disabled,onDrop};
  function finish(cancelled, immediate=false) {
    const drag=pending.current;
    if(!drag)return;
    pending.current=null;
    clearTimeout(drag.hold);cancelAnimationFrame(drag.frame);
    drag.source.removeEventListener('touchmove',drag.touchMove);
    if(!drag.ghost)return;
    const target=!cancelled&&!current.current.disabled?tileTarget(drag):null;
    suppressClick.current=true;
    const destination=target && current.current.onDrop(drag,target.node,target.side);
    clearDropTargets(drag,!destination&&!immediate);
    delete drag.source.dataset.prLifted;
    if(immediate){drag.ghost.remove();return;}
    // Let React put the destination chip in its new slot before measuring it.
    const ghost=drag.ghost;
    settling.current.add(ghost);
    requestAnimationFrame(()=>settle(ghost,destination?.()||drag.source,()=>{ghost.remove();settling.current.delete(ghost);}));
  }
  useEffect(()=>{
    function paint(drag){
      if(drag.frame)return;
      drag.frame=requestAnimationFrame(now=>{
        drag.frame=0;
        if(pending.current!==drag||!drag.ghost)return;
        drag.ghost.style.transform=location(drag.x-drag.offsetX,drag.y-drag.offsetY-(drag.touch?12:3));
        const scrolled=scrollAtEdge(drag,drag.lastFrame?now-drag.lastFrame:16);
        drag.lastFrame=now;
        markTileTarget(drag,tileTarget(drag));
        if(scrolled)paint(drag);
      });
    }
    function onScroll(){
      const drag=pending.current;
      if(drag?.ghost)paint(drag);
    }
    function move(event) {
      const drag=pending.current;
      if(!drag || event.pointerId!==drag.pointer || current.current.disabled)return;
      const dx=event.clientX-drag.startX, dy=event.clientY-drag.startY;
      drag.x=event.clientX;drag.y=event.clientY;
      if(Math.hypot(dx,dy)>=7)drag.moved=true;
      if(!drag.ghost){
        if(!drag.moved)return;
        // A short vertical swipe keeps native scrolling. Holding the word or
        // starting a sideways drag lets a touch cross between the two areas.
        if(drag.touch && !drag.armed && Math.abs(dy)>Math.abs(dx)*1.3){finish(true);return;}
        lift(drag);
      }
      paint(drag);
    }
    function end(event) {
      const drag=pending.current;
      if(!drag || event.pointerId!==drag.pointer)return;
      drag.x=event.clientX;drag.y=event.clientY;finish(event.type==='pointercancel');
    }
    const abort=()=>{
      finish(true,true);
      for(const ghost of settling.current)ghost.remove();
      settling.current.clear();
    };
    const resize=()=>{
      const drag=pending.current;
      if(drag?.ghost&&Math.abs(document.documentElement.clientWidth-drag.viewportWidth)>2)abort();
      else onScroll();
    };
    const hide=()=>{if(document.hidden)abort();};
    const escape=event=>{if(event.key==='Escape'&&pending.current){event.preventDefault();finish(true);}};
    window.addEventListener('pointermove',move,true);
    window.addEventListener('pointerup',end,true);
    window.addEventListener('pointercancel',end,true);
    window.addEventListener('keydown',escape);
    window.addEventListener('scroll',onScroll,true);window.addEventListener('resize',resize);
    window.addEventListener('blur',abort);
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      abort();
      window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',end,true);
      window.removeEventListener('pointercancel',end,true);window.removeEventListener('keydown',escape);
      window.removeEventListener('blur',abort);window.removeEventListener('resize',resize);window.removeEventListener('scroll',onScroll,true);document.removeEventListener('visibilitychange',hide);
    };
  },[]);
  useEffect(()=>{if(disabled)finish(true,true);},[disabled]);
  function bind(origin,index,label,clicked) {
    return {
      onPointerDown(event){
        if(disabled || event.button!==0 || !event.isPrimary)return;
        finish(true,true);
        suppressClick.current=false;
        const source=event.currentTarget, box=source.getBoundingClientRect();
        const drag={source,scope:source.closest('[data-pr-tiles]'),pointer:event.pointerId,origin,index,label,
          touch:event.pointerType==='touch',startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,
          offsetX:event.clientX-box.x,offsetY:event.clientY-box.y,frame:0,armed:false,ghost:null};
        drag.touchMove=touch=>{if((drag.armed||drag.ghost)&&touch.cancelable)touch.preventDefault();};
        if(drag.touch){
          source.addEventListener('touchmove',drag.touchMove,{passive:false});
          drag.hold=setTimeout(()=>{if(pending.current===drag){drag.armed=true;lift(drag);}},150);
        }
        pending.current=drag;
        try{source.setPointerCapture(event.pointerId);}catch{}
      },
      onLostPointerCapture(event){if(pending.current?.pointer===event.pointerId)finish(true);},
      onDragStart(event){event.preventDefault();},
      onContextMenu(event){if(pending.current?.touch)event.preventDefault();},
      onClick(event){
        if(disabled || (suppressClick.current && event.detail!==0))return;
        clicked(event.detail===0);
      },
    };
  }
  return bind;
}
