import {createHash} from 'node:crypto';

const levels=['A1','A2','B1','B2','C1','C2'];
const idPattern=/^(lex-[a-f0-9]{20})~[a-f0-9]{16}$/;
export const lexicalKey=value=>String(value??'').normalize('NFC').trim().toLowerCase().replaceAll('ё','е').replaceAll('’',"'");
export const senseBase=id=>typeof id==='string'?idPattern.exec(id)?.[1]:undefined;

export function usableSenses(row){
  return (Array.isArray(row?.senses)?row.senses:[]).filter(s=>typeof s.gloss==='string'&&s.gloss&&Array.isArray(s.translations))
    .map(s=>({...s,translations:[...new Set(s.translations.filter(t=>typeof t==='string'&&t.length<=90&&/[а-яё]/iu.test(t)&&!/[;\n\r<>]/u.test(t)))]}))
    .filter(s=>s.translations.length);
}

// The meaning and definition are part of the key. Reordering dictionary entries or their synonyms cannot change a saved sense.
export function senseWord(row,sense,meaning){
  const signature=[sense.pos,sense.gloss,meaning].map(lexicalKey).join('\u001f');
  const hash=createHash('sha256').update(signature).digest('hex').slice(0,16);
  return {id:row.id+'~'+hash,term:row.term,level:levels[row.band-1]||'',ipa:row.ipa||'',meaning,
    example:'',translation:'',phrase:'',senses:[{pos:sense.pos,gloss:sense.gloss,translations:[meaning]}]};
}

export function catalogSense(row,id){
  if(!row||senseBase(id)!==row.id)return null;
  for(const sense of usableSenses(row))for(const translation of sense.translations){
    const word=senseWord(row,sense,translation);
    if(word.id===id)return word;
  }
  return null;
}
