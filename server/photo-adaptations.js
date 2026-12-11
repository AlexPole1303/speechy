import {createHash} from 'node:crypto';
import {isEnglishSample, validForPublishing} from './classroom.js';
import {gradeAnswer} from './grading.js';

const levels=['A1','A2','B1','B2','C1','C2'];
const canonical=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/’/g,"'").replace(/[^\p{L}\p{M}\p{N}'-]+/gu,' ').trim();
const tokens=value=>[...String(value||'').matchAll(/[\p{L}\p{N}]+(?:['’‐‑-][\p{L}\p{N}]+)*/gu)].map(match=>({text:match[0],start:match.index,end:match.index+match[0].length}));
function sample(value,maxWords=80) {
  if(!isEnglishSample(value)||/_{2,}|\[[^\]]+\]|[|•<>]/u.test(value)||tokens(value).length>maxWords)return '';
  return value.trim().replace(/\s+/gu,' ');
}
function distinct(values) {
  const keys=new Set();
  return values.filter(value=>{
    const key=canonical(value);
    if(!key||keys.has(key))return false;
    keys.add(key);return true;
  });
}
function closedOptions(item,count) {
  const other=distinct(item.options||[]).filter(v=>!gradeAnswer(item,v)).slice(0,count-1);
  if(!other.length)return null;
  const position=(item.options||[]).indexOf(item.answer)% (other.length+1);
  return [...other.slice(0,position),item.answer,...other.slice(position)];
}
function locate(text,target) {
  const hay=tokens(text),needle=tokens(target).map(t=>canonical(t.text));
  if(!needle.length)return null;
  const index=hay.findIndex((_,i)=>needle.every((part,j)=>part===canonical(hay[i+j]?.text)));
  return index<0?null:{tokens:hay,first:index,last:index+needle.length-1};
}
function span(text,row,left,right) {
  return {text:text.slice(row[left].start,row[right].end),before:text.slice(0,row[left].start),after:text.slice(row[right].end)};
}
function completedGap(item) {
  const frame=[item.context,item.prompt].find(s=>typeof s==='string' && (s.match(/_{2,}/g)||[]).length===1 && isEnglishSample(s) && !/[|•<>]/u.test(s));
  if(!frame||!sample(item.answer,15))return null;
  const [before,after]=frame.split(/_{2,}/u),full=before+item.answer+after;
  if(!sample(full))return null;
  const row=tokens(full),first=row.findIndex(token=>token.start===before.length),last=row.findIndex(token=>token.end===before.length+item.answer.trim().replace(/[.,!?]+$/u,'').length);
  return first<0||last<first?null:{full,row,first,last};
}
const spellings=[
  ['colour','color'],['colours','colors'],['favourite','favorite'],['favourites','favorites'],['flavour','flavor'],
  ['neighbour','neighbor'],['neighbours','neighbors'],['centre','center'],['centres','centers'],['theatre','theater'],
  ['travelled','traveled'],['travelling','traveling'],['cancelled','canceled'],['organise','organize'],['organised','organized'],
  ['programme','program'],['cheque','check'],['grey','gray'],
];
function writtenForms(value) {
  // For a dictated passage either conventional national spelling is legitimate.
  const equivalent=new Map(spellings.flatMap(([a,b])=>[[a,b],[b,a]]));
  let variants=[''];
  for(const piece of value.split(/([a-z]+)/gi)){
    const alternate=equivalent.get(piece.toLowerCase());
    const expanded=variants.map(prefix=>prefix+piece);
    if(alternate)expanded.push(...variants.map(prefix=>prefix+alternate));
    variants=expanded.slice(0,39);
  }
  return distinct([value,...variants]).slice(1);
}
function canDictate(value) { return Boolean(sample(value,20)) && !/[0-9/&+@]/u.test(value); }
function writtenListening(audio,part,sourceItem) {
  const context=(part.before+'___'+part.after).trim();
  const soundsOnly=context.replace(/[^\p{L}\p{N}]/gu,'').length===0;
  // Spelling plus the recording disambiguates isolated homophones without requiring an arbitrary synonym.
  const shape=tokens(part.text).map(({text})=>text.length===1?'·':text.length===2?text[0]+'·':text[0]+'·'.repeat(text.length-2)+text.at(-1)).join(' ');
  return {type:'listening',audioText:audio,
    prompt:soundsOnly?'Прослушайте и запишите именно то английское слово или выражение, которое прозвучало.':'Прослушайте и впишите пропущенный фрагмент точно по записи.',
    context:soundsOnly?shape:context,answer:part.text,alternatives:writtenForms(part.text),
    caseSensitive:false,ignorePunctuation:true,allowTypos:false,
    hint:'Прослушайте ещё раз и проверьте границы слов.',
    explanation:'В записи звучит «'+part.text+'».'+(sourceItem.explanation?' '+sourceItem.explanation:'')};
}
function support(item,index,pool,band) {
  if(item.type==='match' && item.pairs?.length>=2){
    const pairs=item.pairs.slice(0,band>=3?3:2);
    const example=item.pairs[pairs.length];
    if(example)return {...item,pairs,answer:JSON.stringify(pairs.map(p=>p[1])),
      context:[item.context,'Одна пара уже составлена — '+example[0]+' и '+example[1]+'.'].filter(Boolean).join('\n'),
      hint:'Сначала соедините знакомую пару. Затем проверьте оставшиеся.'};
    const [left,right]=pairs[index%pairs.length];
    return {type:'choice',prompt:'Какое соответствие подходит к «'+left+'»?',context:item.context,
      options:pairs.map(p=>p[1]),answer:right,explanation:item.explanation,hint:'Сравните значения двух вариантов.'};
  }
  if(item.type==='gap'){
    const completed=completedGap(item),quote=sample(item.sourceQuote,30);
    let frame;
    if(completed)frame={audio:completed.full,...span(completed.full,completed.row,completed.first,completed.last)};
    else if(quote){
      const found=locate(quote,item.answer);
      if(found)frame={audio:quote,...span(quote,found.tokens,found.first,found.last)};
    }
    if(frame){
      const key=canonical(frame.text), wordsInFrame=tokens(frame.text).length;
      const candidates=distinct([...pool,...tokens(frame.audio).map(w=>w.text)]).filter(s=>sample(s,12)&&canonical(s)!==key&&!gradeAnswer(item,s))
        .sort((a,b)=>Math.abs(tokens(a).length-wordsInFrame)-Math.abs(tokens(b).length-wordsInFrame));
      const wrong=candidates.find(s=>canonical(s)[0]!==key[0]);
      if(wrong){
        const copy=writtenListening(frame.audio,frame,item);
        return {...copy,prompt:'Прослушайте и выберите пропущенное слово или выражение.',
          options:index%2?[wrong,frame.text]:[frame.text,wrong],alternatives:[],
          hint:'Сначала послушайте целиком. Начало ответа — «'+frame.text[0]+'».'};
      }
    }
    return {...item,hint:[item.hint,'Количество слов в ответе — '+tokens(item.answer).length+'.'].filter(Boolean).join(' ')};
  }
  if(item.type==='order'){
    const parts=item.answer.trim().split(/\s+/u);
    if(parts.length>=3){
      const size=Math.ceil(parts.length/Math.min(parts.length-1,band>=3?3:2)),chunks=[];
      for(let i=0;i<parts.length;i+=size)chunks.push(parts.slice(i,i+size).join(' '));
      if(chunks.length>1&&new Set(chunks).size>1)return {...item,options:[...chunks.slice(1),chunks[0]],alternatives:[],
        hint:'Сначала найдите начало фразы. Затем присоедините готовые части.'};
    }
    if(parts.length===2&&canonical(parts[0])!==canonical(parts[1])){
      return {type:'listening',prompt:'Выберите услышанный порядок слов.',audioText:item.answer,context:'',
        options:[parts.toReversed().join(' '),item.answer],answer:item.answer,explanation:item.explanation,hint:'Послушайте, какое слово звучит первым.'};
    }
  }
  if(['choice','listening'].includes(item.type)){
    const options=closedOptions(item,2);
    if(options)return {...item,options,alternatives:[],
      hint:[item.hint,item.type==='listening'?'Послушайте целиком, затем сравните два ответа.':'Сравните два варианта с формулировкой вопроса.'].filter(Boolean).join(' ')};
  }
  return {...item};
}
function challenge(item,index,band) {
  if(item.type==='match' && item.pairs?.length>=2){
    const pairs=item.pairs,side=[0,1].find(i=>pairs.every(pair=>Boolean(sample(pair[i],15)))&&distinct(pairs.map(pair=>pair[i])).length===pairs.length);
    if(side!==undefined){
      const selected=pairs[index%pairs.length],second=pairs[(index+1)%pairs.length];
      const both=band>=3 && pairs.length>=3 && !pairs.some(p=>canonical(p[side])===canonical(selected[side]+' '+second[side]));
      const entries=[...pairs.slice(1),pairs[0]].map(p=>p[side]);
      const answer=both?selected[side]+' / '+second[side]:selected[side];
      return {type:'gap',prompt:both?'Из списка выпишите соответствия в указанном порядке через косую черту.':'Из списка выпишите точное английское соответствие.',
        context:entries.join(' · ')+'\n'+(both?'1. '+selected[1-side]+'\n2. '+second[1-side]:selected[1-side]),
        answer,alternatives:[],caseSensitive:false,ignorePunctuation:true,allowTypos:false,
        hint:'Сверьте значение и запишите выражение целиком.',explanation:item.explanation};
    }
  }
  if(item.type==='gap'){
    const gap=completedGap(item);
    if(gap){
      let {first,last}=gap;
      if(band>=2 && last-first<3 && last+1<gap.row.length && !/[,.!?;]/u.test(gap.full.slice(gap.row[last].end,gap.row[last+1].start))){
        last++;
        // Keep a following preposition or determiner with its complement.
        while(last-first<5 && last+1<gap.row.length && /^(?:a|an|the|my|our|your|his|her|their|at|before|after|by|for|from|in|of|on|to|with)$/iu.test(gap.row[last].text) &&
          !/[,.!?;]/u.test(gap.full.slice(gap.row[last].end,gap.row[last+1].start)))last++;
      } else if(band>=2 && first>0 && !/[,.!?;]/u.test(gap.full.slice(gap.row[first-1].end,gap.row[first].start)))first--;
      const part=span(gap.full,gap.row,first,last);
      if(canDictate(part.text))return writtenListening(gap.full,part,item);
    }
  }
  if(item.type==='order'){
    const quote=sample(item.sourceQuote,30),verified=sample(item.answer,24);
    const audio=verified||quote,row=tokens(audio);
    if(row.length>=2){
      const count=Math.min(row.length-1,band<2?1:band<4?2:4);
      let first=row.length-count;
      for(let i=first;i<row.length-1;i++)if(/[.!?;]/u.test(audio.slice(row[i].end,row[i+1].start)))first=i+1;
      const part=span(audio,row,first,row.length-1);
      if(canDictate(part.text))return writtenListening(audio,part,item);
    }
  }
  if(item.type==='listening'){
    const audio=sample(item.audioText),found=audio&&locate(audio,item.answer);
    if(found && canDictate(item.answer))return writtenListening(audio,span(audio,found.tokens,found.first,found.last),item);
    // Verified inference questions stay closed: a paraphrase of a choice is not an exact dictation key.
    return {...item};
  }
  if(item.type==='choice'){
    const passage=sample(item.context),quote=sample(item.sourceQuote,30);
    if(passage&&tokens(passage).length>=4 && !/подчерк|выделен|таблиц|курсив|заглавн|underlin|in bold|capital letter/i.test(item.prompt)){
      return {...item,type:'listening',presentation:undefined,audioText:passage,audioUrl:undefined,context:'',
        prompt:item.prompt.replace(/Прочитайте/gu,'Прослушайте').replace(/в тексте/giu,'в записи'),hint:'Прослушайте и найдите в записи подтверждение ответа.'};
    }
    if(quote && canDictate(quote) && canonical(quote)===canonical(item.answer))return writtenListening(quote,{text:quote,before:'',after:''},item);
  }
  return {...item};
}

export function photoAdaptations(items,level,title) {
  const band=levels.indexOf(level);
  if(band<0)throw new RangeError('Неизвестный уровень CEFR.');
  validForPublishing({title,items});
  const pool=distinct(items.flatMap(item=>[
    ...(item.type==='match'?item.pairs.flat():[]),...(item.options||[]),item.sourceQuote,item.answer
  ]).filter(v=>typeof v==='string'&&sample(v,12)));
  const variants={};
  for(const [key,shift,adapt] of [['support',-1,support],['challenge',1,challenge]]){
    const at=Math.min(5,Math.max(0,band+shift));
    const adapted=items.map((item,index)=>{
      const copy=structuredClone(item);
      const body=key==='support'?adapt(copy,index,pool,at):adapt(copy,index,at);
      const digest=createHash('sha256').update(JSON.stringify([item.id||'',index,item.sourceQuote||'',item.prompt])).digest('hex').slice(0,24);
      return {...body,id:'photo-'+key+'-'+digest,sourceQuote:item.sourceQuote||'',alternatives:body.alternatives||[]};
    });
    validForPublishing({title,items:adapted});
    variants[key]={title,level:levels[at],items:adapted};
  }
  return variants;
}
