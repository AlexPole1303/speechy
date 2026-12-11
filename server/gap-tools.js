const lower=s=>s.toLowerCase().replace(/’/g,"'");
const tokens=s=>s.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)||[];
const segments=text=>String(text).split(/\n+|(?<=[.!?])\s+(?=[A-Z"'(])/).map(t=>t.trim()).filter(t=>t&&t.length<1400);
function hide(text,start,end,answer){
  if(!answer?.trim())return null;
  return {type:'gap',prompt:text.slice(0,start)+'___'+text.slice(end),answer:answer.trim(),hint:'',alternatives:[],explanation:''};
}
export function localGaps(source,mode,terms=''){
  const output=[],keywords=terms.split(/[,;\n]/).map(s=>lower(s.trim())).filter(Boolean);
  for(const sentence of segments(source)){
    if(mode==='parentheses'){
      for(const match of sentence.matchAll(/\(([^()\n]{1,90})\)/g)){
        const before=sentence.slice(0,match.index);
        // An existing blank followed by a cue usually still needs its inflected key.
        if(/_{2,}\s*$/.test(before)){output.push({type:'gap',prompt:sentence,answer:'',cue:match[1],hint:'',alternatives:[],explanation:''});continue;}
        output.push(hide(sentence,match.index,match.index+match[0].length,match[1]));
      }
    }else{
      const list=mode==='articles'?['a','an','the']:mode==='prepositions'?['at','in','on','by','until','between','during','for','from','of','to','with']:keywords;
      for(const term of list){if(!term)continue;const hay=lower(sentence);for(let pos=hay.indexOf(term);pos!==-1;pos=hay.indexOf(term,pos+term.length)){
        if(/[a-z]/i.test(hay[pos-1]||'')||/[a-z]/i.test(hay[pos+term.length]||''))continue;
        output.push(hide(sentence,pos,pos+term.length,sentence.slice(pos,pos+term.length)));
      }}
    }
  }
  return output.filter(Boolean).slice(0,30);
}
export function checkedModelGaps(source,rows){
  const found=[];const used=new Set();
  for(const r of rows||[]){const sentence=String(r.sentence||'').trim(),word=String(r.target||'').trim();
    if(!sentence||!word||sentence.length>1200||!source.includes(sentence)||tokens(sentence).length<2||tokens(word).length>5)continue;
    const pos=sentence.indexOf(word);if(pos<0||sentence.indexOf(word,pos+word.length)>=0)continue;
    if(/[a-z]/i.test(sentence[pos-1]||'')||/[a-z]/i.test(sentence[pos+word.length]||''))continue;
    const it=hide(sentence,pos,pos+word.length,word),key=it.prompt+'|'+it.answer;if(used.has(key))continue;used.add(key);found.push(it);
  }
  return found.slice(0,20);
}

