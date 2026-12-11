(()=>{
  const blocks='p,li,blockquote,pre,td,th,dd,dt,h1,h2,h3,h4,h5,h6,article,section,div';
  const ignored='script,style,svg,[hidden],[aria-hidden="true"],.sp-sr,.cc-visually-hidden';
  function nativeFieldSelection(target,selected){
    if(!(target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement)||target!==document.activeElement)return false;
    if(selected?.rangeCount){
      const range=selected.getRangeAt(0);
      if(!range.collapsed&&!target.contains(range.commonAncestorContainer))return false;
    }
    // Some native controls (for example email and number) keep selection offsets private.
    return target.selectionStart==null || target.selectionStart!==target.selectionEnd;
  }

  function copySelection(event){
    const root=document.body,selected=document.getSelection();
    if(!root || event.defaultPrevented || nativeFieldSelection(event.target,selected) || !selected || selected.isCollapsed)return;
    const output=[],rules=new WeakMap();
    let filtered=false,previousBlock=null;
    function collect(node,range){
      if(!range.intersectsNode(node))return;
      const start=node===range.startContainer?range.startOffset:0,end=node===range.endContainer?range.endOffset:node.length;
      const text=node.data.slice(start,end);
      if(!text)return;
      const el=node.parentElement;
      if(!el)return;
      let permitted=rules.get(el);
      if(permitted===undefined){
        // A shared CSS property keeps the clipboard policy in sync with role and current scope.
        const style=getComputedStyle(el);
        permitted=root.contains(el)&&!el.closest(ignored)&&style.visibility!=='hidden'&&['text','all'].includes(style.getPropertyValue('--sp-select').trim());
        rules.set(el,permitted);
      }
      if(!permitted){if(text.trim())filtered=true;return;}
      if(!el.getClientRects().length)return;
      const parentLayout=el.parentElement&&getComputedStyle(el.parentElement).display;
      const block=parentLayout&&/^(inline-)?(flex|grid)$/.test(parentLayout)?el:el.closest(blocks);
      if(previousBlock&&block!==previousBlock)output.push('\n');
      previousBlock=block;output.push(text);
    }
    for(let i=0;i<selected.rangeCount;i++){
      const range=selected.getRangeAt(i);
      if(!range.intersectsNode(root))continue;
      const common=range.commonAncestorContainer;
      if(common.nodeType===Node.TEXT_NODE)collect(common,range);
      else{
        const walker=document.createTreeWalker(root.contains(common)?common:root,NodeFilter.SHOW_TEXT);
        while(walker.nextNode())collect(walker.currentNode,range);
      }
    }
    // An ordinary selection entirely within allowed text keeps the native rich clipboard result.
    if(!filtered)return;
    event.preventDefault();
    const text=output.join('');
    if(text.trim())event.clipboardData?.setData('text/plain',text);
  }

  document.addEventListener('copy',copySelection);
})();
