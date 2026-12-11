import {catalogSense,lexicalKey,senseBase,senseWord,usableSenses} from './word-senses.js';

const levels=['A1','A2','B1','B2','C1','C2'];
const ignored=new Set(('the a an i im ive you youre your we they their there this that these those its her his him my our ours she he them is am are was were be been being has have had do does did dont didnt isnt is it so as if or and but for to of in at with by from on than then now also how why who what when where any can cant could couldnt should would will just like really very yes no know ok okay good great nice hello thanks thank think thing things some does say says said went make going want got because something about thats sure').split(' '));
const calendar=/^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)$/;
const ambiguousForm=/^(?:saw|rose|felt|left|found|lay|wound|bound|bore|fell|ground|spoke)$/;
const contextNeutral=new Set('look looked see saw seen hear heard tell told said talk talked talking word words spell spelling mean means meaning say said there here somewhere yesterday today tomorrow came coming use used mentioned called name think thought something found saw she they'.split(' '));
const unsuitable=/\b(?:racial slur|derogatory|offensive|obscene|vulgar|genitals?|pornographic)\b/i;
const tokens=value=>lexicalKey(value).match(/[a-z]+(?:'[a-z]+)?/g)||[];
const usable=term=>term.length>=3&&!ignored.has(term.replaceAll("'",""));
const definitionWords=text=>new Set(tokens(text).filter(w=>w.length>3&&usable(w)));
const hasTerm=(sentence,term)=>sentence.includes(' '+term+' ');

// Each cue specifies both the English definition and an actual translation from that definition.
// In particular, some dictionary senses share an irrelevant first Russian synonym.
const cues={
  station:[
    [/\b(?:radio |broadcasting )station\b|\btune(?:d)? (?:in )?to (?:the |a )?station\b/,'broadcast','станция'],
    [/\b(?:military|naval|army) station\b/,'military base','база'],
    [/\b(?:railway|railroad|train|metro|underground|bus|tram|subway) station\b|\b(?:meet|met|wait(?:ed)?|arrive[ds]?|go|went|walk(?:ed)?) (?:\w+ ){0,3}(?:at|outside|near|to|from|inside) (?:the |a |our )?station\b|\b(?:platform|train|ticket|bus)\b.{0,60}\bthe station\b|\bthe station\b.{0,60}\b(?:platform|train|ticket|bus)\b/,'vehicle may stop','станция']
  ],
  meet:[
    [/\bmeet (?:\w+ ){0,3}(?:requirements?|needs?|criteria|standards?|conditions?)\b/,'to satisfy','соответствовать'],
    [/\b(?:nice|pleased|happy) to meet (?:you|him|her|them)\b/,'get acquainted','познакомиться'],
    [/\bmeet (?:up )?(?:(?:us|you|them|him|her|me) )?(?:at|near|outside|inside|on|after|before|tomorrow|again)\b|\b(?:can|could|shall|should) we meet(?=\s*(?:[?!.]|$)| (?:there|here|today|soon)\b)/,'formal or social','встретиться']
  ],
  bank:[
    [/\b(?:river|lake|stream) bank\b|\bbank of (?:the |a )?(?:river|lake|stream)\b/,'edge of river','берег'],
    [/\bbank (?:account|loan|branch|transfer)\b|\b(?:deposit|cash|money|loan|account|withdraw)\b.{0,55}\bbank\b|\bbank\b.{0,55}\b(?:cash|money|loan|account|withdraw)\b/,'branch office','банк']
  ],
  book:[
    [/\bbook (?:\w+ ){0,3}(?:room|table|hotel|seat|ticket|flight|appointment)\b/,'to reserve','забронировать'],
    [/\b(?:read|reading|wrote|finished|borrowed) (?:\w+ ){0,3}book\b|\bbook (?:has|contains) .{0,30}\b(?:chapters|pages)\b/,'sheets of paper','книга']
  ],
  order:[
    [/\border (?:\w+ ){0,4}(?:tea|coffee|drink|food|meal|pizza|dish|cup|ticket|sandwich|lunch|dinner|breakfast|dessert)\b/,'to request some product or service','заказать'],
    [/\b(?:my|your|our|their) order\b.{0,45}\b(?:food|tea|coffee|ready|table|delivery|arrive|arrived|arrives|delivered|restaurant|parcel|shipped)\b|\b(?:take|place|placed|track|cancel|check|receive|received) (?:my|your|our|their|an|the) order\b/,'request for some product or service','заказ']
  ],
  light:[
    [/\b(?:switch|turn)(?:ed)? (?:on |off )?(?:the |a )?light\b/,'source of illumination','свет'],
    [/\blight (?:bag|suitcase|backpack|load)\b/,'low weight','лёгкий']
  ],
  charge:[
    [/\bcharge (?:up )?(?:\w+ ){0,2}(?:phone|laptop|battery|tablet)\b/,'add energy','заряжать'],
    [/\b(?:service|delivery|extra|admission) charge\b/,'money levied','плата']
  ],
  ticket:[[/\b(?:train|bus|plane|concert|cinema|return|single) ticket\b|\bticket (?:to|for) (?:the |a )?(?:train|station|concert|cinema|bus|show)\b/,'pass for transportation','билет']],
  bat:[
    [/\b(?:cricket|baseball) bat\b|\bswing (?:a |the )?bat\b/,'striking the ball','бита'],
    [/\bbat (?:flew|flies)\b|\bflying bat\b/,'flying mammal','летучая мышь']
  ]
};

function sentences(turns){
  const lines=turns.slice(-30).flatMap((turn,turnIndex)=>[...String(turn.text||'').trim().slice(0,650).matchAll(/[^.!?\n]+(?:[.!?]+|$)/g)]
    .map(m=>{const text=m[0].trim();return {role:turn.role,turnIndex,start:m.index+m[0].indexOf(text),text};})).filter(t=>t.text.length>=5&&t.text.length<=240);
  return lines.map((t,index)=>({...t,index,words:' '+tokens(t.text).join(' ')+' ',nearby:[lines[index-1]?.text,lines[index+1]?.text].filter(Boolean).join(' ')}));
}

export function numberedDialogue(turns,lines){
  return turns.slice(-30).map((turn,index)=>{
    const text=String(turn.text||'').trim().slice(0,650),parts=[];
    let start=0;
    for(const line of lines.filter(l=>l.turnIndex===index)){
      const before=text.slice(start,line.start).trim();
      if(before)parts.push([0,before]);
      parts.push([line.index+1,line.text]);start=line.start+line.text.length;
    }
    const rest=text.slice(start).trim();
    if(rest)parts.push([0,rest]);
    return {role:turn.role,parts};
  });
}

function queryTerms(lines){
  const singles=new Set(),phrases=new Set();
  for(const line of lines){
    const words=tokens(line.text);
    for(let i=0;i<words.length;i++){
      if(!usable(words[i]))continue;
      singles.add(words[i]);
      for(const size of [2,3])if(i+size<=words.length)phrases.add(words.slice(i,i+size).join(' '));
    }
  }
  return [...singles].slice(0,220).concat([...phrases].slice(0,480));
}

export async function callVocabularyPool(sql,turns,level,previousTerms=[]){
  const lines=sentences(turns),terms=queryTerms(lines);
  if(!terms.length)return {lines,entries:[]};
  const rows=await sql`select id,term,norm,ipa,senses,band,practice from lexicon where norm=any(${terms}::text[]) order by id`;
  return vocabularyPool(rows,lines,level,previousTerms);
}

export function vocabularyPoolFromRows(rows,turns,level){return vocabularyPool(rows,sentences(turns),level);}

function vocabularyPool(rows,lines,level,preferred=[]){
  const entries=[],band=levels.indexOf(level)+1;
  for(const row of rows){
    if(!usable(row.norm)||(/^[A-Z]/.test(row.term)&&!calendar.test(row.norm)))continue;
    const senses=usableSenses(row).filter(s=>!unsuitable.test(s.gloss)&&!/^(?:name|proper noun|surname)\b/i.test(s.gloss));
    const uses=lines.filter(line=>{
      if(!hasTerm(line.words,row.norm))return false;
      const mark=' '+row.norm+' ';
      if(senses.length>1&&line.words.indexOf(mark)!==line.words.lastIndexOf(mark))return false;
      if(/^(?:may|march|august)$/.test(row.norm)){
        const month=new RegExp('\\b(?:in|since|during|last|next|until|by|of|through|before|after) '+row.norm+'\\b|\\b'+row.norm+' \\d{1,2}\\b|\\b\\d{1,2}(?:st|nd|rd|th)? '+row.norm+'\\b','i').test(line.text);
        if((row.term[0]===row.term[0].toUpperCase())!==month)return false;
      }
      return true;
    });
    if(!uses.length||!senses.length)continue;
    const weight=(preferred.includes(row.norm)?8:0)+(row.practice?2:0)+(row.norm.includes(' ')?2:0)+
      Math.min(uses.length-1,2)+(uses.some(line=>line.role==='assistant')?1:0)-Math.abs(band-(row.band||band))*.65;
    entries.push({row,senses,uses,weight});
  }
  entries.sort((a,b)=>b.weight-a.weight||a.uses[0].index-b.uses[0].index||a.row.norm.localeCompare(b.row.norm,'en'));
  return {lines,entries};
}

function partFrame(term,line){
  if(term.includes(' '))return '';
  const words=tokens(line.text),where=words.indexOf(term);
  if(where<0)return '';
  const before=words.slice(Math.max(0,where-6),where).join(' ');
  if(/\b(?:want(?:s|ed)?|need(?:s|ed)?|like(?:d|s)?|hope(?:d|s)?|plan(?:s|ned)?|trying|going) to(?: (?:just|really|also|still))?$/.test(before)
    ||/\b(?:can|can't|cannot|could|couldn't|must|might|may|should|shouldn't|would|wouldn't|will|won't|shall)(?: (?:i|we|you|he|she|they))?(?: (?:not|just|really|also|still))?$/.test(before)
    &&!/\b(?:my|your|their|our|a|the|his|her) (?:will|can)$/.test(before))return 'verb';
  if(/\b(?:my|your|our|their|his|its|an?|the)$/.test(before))return 'nominal';
  return '';
}
function fitsFrame(sense,frame){
  const verb=/^(?:v|verb|aux|auxiliary)$/.test(sense.pos);
  return frame==='verb'?verb:frame==='nominal'?!verb:true;
}
function localSense(entry,line){
  const {row}=entry,word=row.norm,frame=partFrame(word,line);
  const senses=entry.senses.filter(sense=>fitsFrame(sense,frame));
  if(!senses.length)return null;
  const matches=[];
  for(const [pattern,definition,translation] of Object.hasOwn(cues,word)?cues[word]:[]){
    if(!pattern.test(line.text.toLowerCase()))continue;
    const sense=senses.find(s=>s.gloss.toLowerCase().includes(definition)&&s.translations.includes(translation));
    if(sense)matches.push({sense,translation});
  }
  if(word==='order'&&frame==='nominal'&&/\b(?:my|your|our|their) order\b/i.test(line.text)
    &&!/\b(?:command|obey|disobey|instruction|decree|army|troops|soldiers|military|rank|ordering)\b/i.test(line.text)
    &&/\b(?:tea|drink|food|meal|delivery|shop|restaurant|waiter|ready|coffee|pizza|counter|table)\b/i.test(line.text+' '+(line.nearby||''))){
    const sense=senses.find(s=>s.gloss==='request for some product or service'&&s.translations.includes('заказ'));
    if(sense&&!matches.some(m=>m.sense===sense))matches.push({sense,translation:'заказ'});
  }
  if(matches.length)return matches.length===1?matches[0]:null;
  if(ambiguousForm.test(word))return null;
  const meanings=new Set(senses.flatMap(s=>s.translations.map(lexicalKey)));
  if(meanings.size===1){
    const sense=(calendar.test(word)&&senses.find(s=>s.pos==='n'))||senses[0];
    return {sense,translation:sense.translations[0]};
  }
  const context=definitionWords(line.text);for(const token of tokens(word))context.delete(token);
  const ranked=senses.map(sense=>({sense,score:[...definitionWords(sense.gloss)].filter(w=>context.has(w)).length})).sort((a,b)=>b.score-a.score);
  if(ranked[0].score>=2&&ranked[0].score>(ranked[1]?.score||0)&&ranked[0].sense.translations.length===1)
    return {sense:ranked[0].sense,translation:ranked[0].sense.translations[0]};
  return null;
}

// Several catalog entries put every noun definition before the first verb. Offer the compatible parts of speech in turn.
function offeredSenses(entry){
  const frames=new Set(entry.uses.map(line=>partFrame(entry.row.norm,line)));
  const groups=new Map();
  for(const sense of entry.senses){
    if(![...frames].some(frame=>fitsFrame(sense,frame)))continue;
    if(!groups.has(sense.pos))groups.set(sense.pos,[]);
    groups.get(sense.pos).push(sense);
  }
  const result=[];
  for(let i=0;result.length<12;i++){
    const next=[...groups.values()].flatMap(list=>list[i]?[list[i]]:[]);
    if(!next.length)break;
    result.push(...next);
  }
  return result.slice(0,12);
}
export function vocabularyChoices(pool){
  return pool.entries.slice(0,18).map((entry,i)=>({word:i+1,term:entry.row.term,lines:entry.uses.slice(0,5).map(u=>u.index+1),
    senses:offeredSenses(entry).map(s=>[s.pos,s.gloss.slice(0,150),s.translations.slice(0,6)])}));
}

const sameSense=(a,b)=>a?.gloss===b?.gloss&&a?.pos===b?.pos;
const quoteKey=s=>s.toLowerCase().replaceAll('’',"'");
function exampleOf(line,term,corrections){
  const text=line.text,normalized=quoteKey(text),edits=[];
  for(const item of corrections){
    if(typeof item?.quote!=='string'||!item.quote.trim())continue;
    const needle=quoteKey(item.quote.trim()),start=normalized.indexOf(needle),end=start+needle.length;
    if(start<0||/[a-z]/i.test(text[start-1]||'')||/[a-z]/i.test(text[end]||''))continue;
    const revision=typeof item.revision==='string'?item.revision.trim():'';
    if(!edits.some(e=>e.start===start&&e.end===end&&e.revision===revision))
      edits.push({start,end,revision,unique:normalized.lastIndexOf(needle)===start});
  }
  if(line.role==='assistant')return edits.length?null:{example:text,exampleSource:'tutor',rank:4};
  if(!edits.length)return {example:text,exampleSource:'learner',rank:3};
  const quoted={example:text,exampleSource:'learnerQuote',rank:1};
  let end=text.length,revised=text;
  for(const edit of edits.sort((a,b)=>b.start-a.start)){
    if(!edit.unique||edit.end>end||!edit.revision||!/[a-z]/i.test(edit.revision)||/[<>\nА-яЁё]/u.test(edit.revision))return quoted;
    const duplicate=/[.!?]$/.test(edit.revision)&&edit.revision.at(-1)===revised[edit.end];
    revised=revised.slice(0,edit.start)+edit.revision+revised.slice(edit.end+Number(duplicate));
    end=edit.start;
  }
  return hasTerm(' '+tokens(revised).join(' ')+' ',term)?{example:revised,exampleSource:'revision',rank:2}:quoted;
}

function bestExample(entry,sense,lines,corrections){
  let best=null;
  for(const line of lines){
    let example=exampleOf(line,entry.row.norm,corrections);
    if(example?.exampleSource==='revision'){
      const after=localSense(entry,{text:example.example});
      if(after&&!sameSense(sense,after.sense))example={example:line.text,exampleSource:'learnerQuote',rank:1};
    }
    if(example&&(!best||example.rank>best.rank))best=example;
  }
  return best&&{example:best.example,exampleSource:best.exampleSource};
}

export function conversationWordCards(pool,selections=[],corrections=[]){
  const evidence=[],choices=vocabularyChoices(pool);
  for(const choice of Array.isArray(selections)?selections.slice(0,5):[]){
    if(!choice||!['word','line','sense','translation'].every(k=>Number.isSafeInteger(choice[k])&&choice[k]>0))continue;
    const menu=choices[choice.word-1],entry=pool.entries[choice.word-1],line=pool.lines[choice.line-1];
    if(!menu||!menu.lines.includes(choice.line))continue;
    const sense=offeredSenses(entry)[choice.sense-1],translation=menu.senses[choice.sense-1]?.[2][choice.translation-1];
    if(!sense||!translation)continue;
    const strong=localSense(entry,line);
    if(!strong){
      if(!fitsFrame(sense,partFrame(entry.row.norm,line)))continue;
      // A word mentioned on its own does not identify a sense, even if a model supplies valid numeric indices.
      const neighbors=[pool.lines[line.index-1]?.text,line.text,pool.lines[line.index+1]?.text];
      const content=neighbors.flatMap(tokens).filter(w=>usable(w)&&!contextNeutral.has(w)&&!tokens(entry.row.norm).includes(w));
      if(!content.length)continue;
    }
    evidence.push({entry,line,sense:strong?.sense||sense,translation:strong?.translation||translation});
  }
  for(const entry of pool.entries)for(const line of entry.uses){
    const match=localSense(entry,line);
    if(match)evidence.push({entry,line,...match});
  }
  const cards=[],seen=new Set();
  for(const {entry,sense,translation} of evidence){
    const word=senseWord(entry.row,sense,translation);
    if(seen.has(word.id))continue;
    seen.add(word.id);
    const lines=evidence.filter(e=>e.entry===entry&&sameSense(e.sense,sense)).map(e=>e.line);
    const example=bestExample(entry,sense,new Set(lines),corrections);
    if(example)cards.push({id:word.id,term:word.term,meaning:word.meaning,...example});
    if(cards.length===8)break;
  }
  return cards;
}

// Keep the verified meanings of an existing report, including those originally disambiguated by the provider.
export function upgradeWordExamples(cards,pool,corrections){
  return cards.map(card=>{
    const entry=pool.entries.find(e=>e.row.id===senseBase(card.id));
    let sense=entry&&catalogSense(entry.row,card.id)?.senses[0];
    if(!sense)return card;
    const original=entry.uses.find(line=>line.text===card.example);
    if(original&&!fitsFrame(sense,partFrame(entry.row.norm,original))){
      const corrected=localSense(entry,original);
      if(!corrected)return null;
      const word=senseWord(entry.row,corrected.sense,corrected.translation);
      card={...card,id:word.id,meaning:word.meaning};sense=corrected.sense;
    }
    const lines=entry.uses.filter(line=>line===original||sameSense(localSense(entry,line)?.sense,sense));
    const example=bestExample(entry,sense,lines,corrections);
    return example?{...card,...example}:card;
  });
}
