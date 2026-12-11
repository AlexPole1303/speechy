import { createHash } from 'node:crypto';
import {words,levels} from './curriculum.js';
import {catalogSense,senseBase} from './word-senses.js';
const key=v=>String(v||'').trim().normalize('NFC').toLowerCase().replaceAll('ё','е').replaceAll('’',"'");
const byId=new Map(words.map(w=>[w.id,w])),byTerm=new Map(words.map(w=>[key(w.term),w]));
function rowWord(r){const original=byTerm.get(r.norm);return {...(original||{id:r.id,term:r.term,level:'',ipa:r.ipa,meaning:r.meaning,example:'',translation:'',phrase:''}),senses:r.senses||[]};}
export async function catalogByIds(sql,ids,{includeMissing=false}={}){
 if(!ids.length)return [];
 const lex=ids.filter(id=>!byId.has(id)).map(id=>senseBase(id)||id),terms=ids.flatMap(id=>byId.has(id)?[key(byId.get(id).term)]:[]);
 const rows=await sql`select id,term,norm,ipa,meaning,senses,band from lexicon where id=any(${lex}::text[]) or norm=any(${terms}::text[])`;
 const source=new Map(rows.map(r=>[r.id,r]));
 const lookup=new Map();for(const r of rows){const w=rowWord(r);lookup.set(w.id,w);lookup.set(r.id,w);}
 const selected=ids.map(id=>senseBase(id)?catalogSense(source.get(senseBase(id)),id):lookup.get(id)||byId.get(id));
 return includeMissing?selected:selected.filter(Boolean);
}
function escapeLike(value){return value.replace(/[\\%_]/g,'\\$&');}
export async function searchCatalog(sql,query,offset,level){
 const q=key(query).slice(0,100),skip=Math.max(0,Math.min(150000,Number(offset)||0)),pattern=escapeLike(q)+'%',limit=30,band=Math.max(1,levels.indexOf(level)+1);
 let result;
 if(/[а-я]/i.test(q)){
  const tokens=q.match(/[а-я0-9]+/g)||[];const ts=tokens.slice(0,7).map(w=>w+':*').join(' & ');
  result=await sql`with ru as(select targets,term from lex_reverse where term like ${pattern} order by (term=${q}) desc,term limit 120), ids as(select target,t.term=${q} as exact from ru t cross join lateral jsonb_array_elements_text(t.targets) item(target)), candidates as(select l.id,max(r.exact::int) as priority from ids r join lexicon l on l.norm=r.target group by l.id union all select id,-1 from lexicon where ${Boolean(ts)} and to_tsvector('simple',ru_index) @@ to_tsquery('simple',${ts||'пусто'})), matches as(select id,max(priority) rank from candidates group by id) select l.id,l.term,l.norm,l.ipa,l.meaning,count(*) over()::int as total from matches join lexicon l on l.id=matches.id order by rank desc,l.frequency desc,l.norm,l.id offset ${skip} limit ${limit}`;
 } else {
  const where=q?sql`norm like ${pattern}`:sql`true`;
  result=await sql`select id,term,norm,ipa,meaning,count(*) over()::int as total from lexicon where ${where} order by (norm=${q}) desc,${q?sql`frequency desc`:sql`practice desc,abs(band-${band}),frequency desc`},norm,id offset ${skip} limit ${limit}`;
 }
 const total=result[0]?.total||0;return {words:result.map(rowWord),total,more:skip+result.length<total};
}
const marker=s=>createHash('sha256').update(s).digest('hex').slice(0,20);
async function lexicalRows(sql,seed,band){
 const cut='lex-'+marker(seed);const select=sql`id,term,norm,ipa,meaning,senses,band,pos`;const high=await sql`select ${select} from lexicon where practice and band=${band} and id>=${cut} order by id limit 36`;
 if(high.length>=18)return high;return high.concat(await sql`select ${select} from lexicon where practice and band=${band} and id<${cut} order by id limit 36`);
}
function question(row,pool,reverse,seen){
 const sense=row.senses.find(s=>s.gloss.length>=8&&s.gloss.length<=185&&s.translations[0]?.length<=45);if(!sense)return null;
 const correct=reverse?row.term:sense.translations[0],meaningSet=new Set(row.senses.flatMap(s=>s.translations.map(key)));
 const options=[correct];
 const choices=[...pool].sort((a,b)=>Number(b.pos===row.pos)-Number(a.pos===row.pos));
 for(const distractor of choices){if(row.id===distractor.id||distractor.senses.some(s=>s.translations.some(t=>meaningSet.has(key(t)))))continue;const candidate=reverse?distractor.term:distractor.senses[0].translations[0];if(candidate.length<50&&!options.includes(candidate))options.push(candidate);if(options.length===4)break;}
 if(options.length!==4)return null;
 const id=`${row.id}:${reverse?'en':'ru'}`;if(seen.has(id))return null;
 return {id,type:'choice',skill:'vocab',difficulty:row.band*200,prompt:reverse?'Какое английское слово подходит к этому значению?':`Как перевести «${row.term}» в указанном значении?`,context:reverse?`${sense.translations[0]} · ${sense.gloss}`:sense.gloss,options,answer:correct,explanation:`${row.term} — ${sense.translations.join(', ')}. ${sense.gloss}`};
}
export async function lexicalPractice(sql,{user,kind,day,step,recent,recentIds=[],length,saved,ratings}){
 const count=kind==='vocab'?Math.max(2,Math.floor((length||5)/2)):1,band=Math.min(6,Math.max(1,Math.round((ratings.vocab||200)/200)));
 const served=new Set(recentIds);
 const previous=new Map(recent.filter(a=>a.itemId?.startsWith('lex-')).map(a=>[a.itemId,a.correct]));const repeat=[...previous].filter(([,correct])=>!correct).map(([id])=>id.split(':')[0]);
 const selected=[...new Set([...repeat.reverse().slice(0,4),...saved.filter(w=>w.id.startsWith('lex-')).map(w=>w.id).slice(0,20)])];
 const bases=[...new Set(selected.map(id=>senseBase(id)||id))];
 const preferred=bases.length?await sql`select id,term,norm,ipa,meaning,senses,band,pos,practice from lexicon where id=any(${bases}::text[])`:[];
 const seed=`${day}/${user.id}/${step}/${kind}`,pool=await lexicalRows(sql,seed,band);
 const savedById=new Map(saved.map(word=>[word.id,word]));
 const preferredOrder=selected.flatMap(id=>{
   const base=senseBase(id),row=preferred.find(e=>e.id===(base||id));
   if(!row)return [];
   if(!base)return row.practice?[row]:[];
   const chosen=savedById.get(id)||catalogSense(row,id);
   return chosen?[{...row,id,senses:chosen.senses,pos:chosen.senses[0].pos}]:[];
 });
 const unseen=row=>!served.has(row.id+':en')&&!served.has(row.id+':ru');
 const freshPool=pool.filter(unseen).concat(pool.filter(row=>!unseen(row)));
 const choose=kind==='review'?preferredOrder.concat(freshPool):preferredOrder.slice(0,1).concat(freshPool);
 const out=[],used=new Set();for(const row of choose){if(used.has(row.id))continue;const rev=(parseInt(marker(seed+row.id).slice(0,3),16)&1)===1;let q=question(row,pool,rev,new Set());if(q&&previous.get(q.id)===true&&!preferredOrder.includes(row))q=question(row,pool,!rev,new Set());if(!q)continue;out.push(q);used.add(row.id);if(out.length===count)break;}
 return out;
}
