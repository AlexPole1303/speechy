import {randomUUID} from 'node:crypto';
import {channel} from 'node:diagnostics_channel';
import {classroomAction, validForPublishing} from './classroom.js';
import {clean, consumeLimit, fail, transaction} from './db.js';
import {estimateTextReadability,readabilityModelId} from './model-readability.js';
import {resolveVocabularyGlosses,sourceListEntries,vocabularyCards} from './photo-lesson-vocabulary.js';
import {photoAdaptations} from './photo-adaptations.js';
import {attachControls,teacherControls,learnerForTeacher} from './teacher-plan.js';

const normalized=value=>String(value??'').normalize('NFKC').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/\s+/gu,' ').trim().toLowerCase();
const englishWords=value=>String(value??'').match(/[a-z]+(?:['’][a-z]+)?/gi)||[];
const supported=new Set(['choice','gap','match','order','listening']);
const reviewEvents=channel('speechy.photo-lesson.review');
const paths={
  grammar:['choice','gap','order','listening','gap','choice'],
  dialogue:['choice','listening','match','gap','order','choice'],
  vocabulary:['choice','match','gap','listening','order','choice'],
  reading:['choice','match','gap','order','listening','choice']
};
export function planPhotoLesson(value,level='A2') {
  if(!['A1','A2','B1','B2','C1','C2'].includes(level))fail(400,'Выберите уровень учеников.');
  const source=clean(value,12001);
  if(source.length<18 || (source.match(/\p{L}[\p{L}’'-]*/gu)||[]).length<3)fail(400,'Добавьте несколько слов или предложений из учебного материала.');
  if(source.length>12000)fail(400,'Для быстрого урока выберите фрагмент до 12 000 знаков.');
  const grammar=/_{2,}|\b(conjugat\w*|tense|past simple|present perfect|verb form|fill in the gap)\b|глагол|граммат/i.test(source);
  const printedLines=source.split('\n');
  const speakerTurns=printedLines.filter(line=>/^\s*[A-Za-zА-Яа-яЁё]{1,14}:\s*\S/u.test(line)).length;
  const dashTurns=printedLines.filter(line=>/^\s*[-–—]\s+\S/u.test(line));
  const lines=sourceListEntries(source);
  const listSource=lines.length>=3 && lines.filter(line=>englishWords(line).length>0&&englishWords(line).length<=6).length>=.7*lines.length
    && lines.filter(line=>/[.!?]$/.test(line)).length<.5*lines.length;
  const exchange=speakerTurns>=2 || dashTurns.length>=2&&(!listSource||
    dashTurns.some(line=>/^\s*[-–—]\s*(?:hello\b|hi\b|thank you\b|how are you\b|could you\b|can you\b)/iu.test(line)));
  const kind=grammar?'grammar':exchange?'dialogue':listSource?'vocabulary':'reading';
  const textBlocks=source.split(/\n+/).filter(line=>englishWords(line).length>0 && !/[А-Яа-яЁё]/.test(line));
  const sentences=textBlocks.join(' ').match(/[^.!?]+[.!?]?/g)||[];
  const chunks=[];let current='';
  for(const sentence of sentences){
    const words=sentence.trim().split(/\s+/);
    for(let i=0;i<words.length;i+=100){const part=words.slice(i,i+100).join(' ');
      if(englishWords(current+' '+part).length>115 && current){chunks.push(current);current='';}current+=(current?' ':'')+part;}
  }if(current)chunks.push(current);
  const estimates=kind==='vocabulary'?[]:chunks.map(estimateTextReadability).filter(Boolean).map(e=>e.adjustment).sort((a,b)=>a-b);
  const shift=estimates.length?estimates[Math.floor(estimates.length/2)]:null;
  const band=kind==='vocabulary'?'list':shift===null?'insufficient':shift<=-16?'lighter':shift>=16?'denser':'medium';
  return {kind,formats:paths[kind],level,englishWordCount:englishWords(source).length,
    ...(kind==='vocabulary'?{sourceTerms:lines.filter(line=>englishWords(line).length&&line.length<=90&&!line.includes('[')&&!/[:：]$/u.test(line)).slice(0,20)}:{}),
    readability:{band,model:readabilityModelId,passages:estimates.length}};
}
const strings=value=>Array.isArray(value)?value.filter(s=>typeof s==='string').map(s=>clean(s,300)).filter(Boolean):[];
function separateOptions(list) {const seen=new Set();return list.filter(s=>{const key=normalized(s);if(seen.has(key))return false;seen.add(key);return true;});}
const tokenForm=s=>normalized(s).replace(/[.,!?;:"()]/g,'');
function repairOrder(item,repairs) {
  const target=item.answer.split(/\s+/).filter(Boolean);
  if(target.length<2||target.length>18)return;
  const inventory=arr=>arr.map(tokenForm).sort().join('|');
  if(inventory(target)!==inventory(item.options)||normalized(item.options.join(' '))===normalized(item.answer)){
    const rotation=Math.max(1,Math.floor(target.length/2));
    item.options=[...target.slice(rotation),...target.slice(0,rotation)];repairs.push('order-tokens');
  }
}
export function checkPhotoLesson(candidate,source,plan,accepted=new Set()) {
  const issues=[],repairs=[],fixDetails=[],items=[];
  const title=clean(candidate?.title,150),quotes=[],seen=new Set();
  if(!title)issues.push('Add a lesson title.');
  const raw=Array.isArray(candidate?.items)?candidate.items:[];
  const signature=it=>normalized([it?.type,it?.prompt,it?.context,it?.answer].join(' '));
  for(const number of accepted)seen.add(signature(raw[number-1]));
  if(raw.length!==plan.formats.length)issues.push('Return exactly '+plan.formats.length+' items.');
  for(const [index,r] of raw.slice(0,plan.formats.length).entries()){
    const problems=[],repairStart=repairs.length,type=r?.type,quote=clean(r?.sourceQuote,320);
    if(type!==plan.formats[index]||!supported.has(type))problems.push('use required type '+plan.formats[index]);
    if(quote.length<2||/\[неразборчиво\]/i.test(quote)||!normalized(source).includes(normalized(quote)))problems.push('sourceQuote must be an exact, legible continuous quotation from the supplied source');
    const it={id:randomUUID(),type,prompt:clean(r?.prompt,1100),context:clean(r?.context,2300),answer:clean(r?.answer,1200),
      explanation:clean(r?.explanation,800),hint:clean(r?.hint,350),alternatives:strings(r?.alternatives).slice(0,8),options:strings(r?.options).slice(0,24)};
    if(type==='gap'){it.context=it.context.replace(/_{2,}/g,'___');it.prompt=it.prompt.replace(/_{2,}/g,'___');}
    if(!it.prompt||!it.explanation||!it.hint)problems.push('supply a prompt, an explanatory hint and feedback');
    if(type==='choice'||type==='listening'){
      const unique=separateOptions(it.options);if(unique.length<it.options.length)repairs.push('duplicate-options');it.options=unique;
      if(it.options.length<3||!it.options.includes(it.answer))problems.push('supply at least three different options and their exact correct answer');
    }
    // Closed questions have one key. The grader treats every alternative as a
    // second correct response, even if it is displayed as a distractor.
    if(type!=='gap'&&it.alternatives.length){it.alternatives=[];repairs.push('closed-answer-key');}
    if(type==='gap'&&plan.kind==='vocabulary'&&it.alternatives.length){
      it.alternatives=it.alternatives.filter(value=>normalized(value)===normalized(it.answer));
      repairs.push('exact-list-gap-key');
    }
    if(type==='gap' && ((it.context+' '+it.prompt).match(/___/g)||[]).length!==1)problems.push('write one English sentence with exactly one ___ gap');
    if(type==='order'){repairOrder(it,repairs);if(it.options.length<2 || it.options.length>18)problems.push('use a 2–18 token English sentence for ordering');}
    if(type==='listening'){
      it.audioText=clean(r?.audioText,1200);
      if(englishWords(it.audioText).length<4||/[А-Яа-яЁё]/.test(it.audioText))problems.push('supply a short English listening passage');
      const transcript=normalized(it.audioText).replace(/[.!?]+$/u,'');
      if(transcript && normalized(it.prompt+' '+it.context).includes(transcript))problems.push('the listening transcript is printed in the visible question; supply it only as audioText');
    }
    if(type==='match'){
      it.pairs=(Array.isArray(r?.pairs)?r.pairs:[]).slice(0,8).map(p=>[clean(p?.left,200),clean(p?.right,200)]);
      if(it.pairs.length<3||it.pairs.some(p=>!p[0]||!p[1])||[0,1].some(k=>new Set(it.pairs.map(p=>normalized(p[k]))).size!==it.pairs.length))problems.push('supply at least three complete, distinct one-to-one pairs');
      it.answer=JSON.stringify(it.pairs.map(p=>p[1]));
    }
    if(!it.answer||normalized(it.hint)===normalized(it.answer))problems.push('supply a correct answer and a hint distinct from the answer');
    const key=signature(it);
    if(!accepted.has(index+1)&&seen.has(key))problems.push('avoid repeating the same exercise');seen.add(key);
    const text=normalized([it.prompt,it.context,it.audioText,it.answer,...(it.pairs||[]).flat(),...(it.options||[])].filter(Boolean).join(' '));
    for(const word of plan.teaching?.vocabularyAt?.[index]||[]){
      if(/^[a-z][a-z '-]+$/i.test(word) && !text.includes(normalized(word)))problems.push('use the requested expression '+word+' in the learner task');
    }
    if(problems.length)issues.push('Item '+(index+1)+': '+problems.join('; '));
    it.sourceQuote=quote;items.push(it);quotes.push(quote);
    for(const fix of repairs.slice(repairStart))fixDetails.push({number:index+1,fix});
  }
  if(!issues.length){try{validForPublishing({title,items});}catch(e){issues.push(e.message);}}
  return {title,items,issues,repairs,fixDetails,quotes};
}
function localProblems(issues,numbers) {
  const problems=new Map();
  for(const issue of issues){
    const item=/^Item (\d+): (.*)$/u.exec(issue);
    const affected=item?[Number(item[1])]:numbers;
    for(const number of affected)problems.set(number,[...(problems.get(number)||[]),item?item[2]:issue]);
  }
  return problems;
}
function completeVerdicts(response,numbers) {
  const entries=response?.checks;
  if(!Array.isArray(entries)||entries.length!==numbers.length)return null;
  const verdicts=new Map(entries.filter(c=>c&&typeof c.accept==='boolean').map(c=>[c.number,c]));
  return verdicts.size===numbers.length&&numbers.every(n=>verdicts.has(n))?verdicts:null;
}

export async function buildCheckedPhotoLesson({source,level,generate,repair,verify,glossary,controls,canRetry=()=>true}) {
  const plan=attachControls(planPhotoLesson(source,level),controls);
  const lexical=plan.kind==='vocabulary' && ['A1','A2'].includes(level)&&glossary?await glossary({source,level,plan}):null;
  const numbers=plan.formats.map((_,i)=>i+1);
  const custom=controls && (controls.count!==6 || controls.difficulty!=='standard'||controls.vocabulary.length||controls.topic||controls.learner);
  const templates=custom?{complete:false,cards:[]}:vocabularyCards(source,plan,lexical?.meanings);
  const evidence=lexical?.meanings?.length?{meanings:lexical.meanings.map(({term,gloss})=>({term,gloss}))}:{};
  const candidate=templates.complete?{title:lexical?.title||'Слова и выражения из списка',items:[...templates.cards]}:await generate({source,level,plan,...evidence});
  const title=clean(candidate?.title,150)||({vocabulary:'Лексика из списка',grammar:'Грамматика в контексте',dialogue:'Работа с диалогом',reading:'Работа с текстом'}[plan.kind]);
  let rows=Array.isArray(candidate?.items)?[...candidate.items]:[];
  if(rows.length<numbers.length)rows=numbers.map(n=>rows[n-1]);
  const accepted=new Set(),templateNumbers=new Set(templates.complete?numbers:[]),acceptedRows=new Map();
  const triedTemplates=new Set(templateNumbers),modelRepairs=[],fixes=new Set();
  for(let pass=0;pass<3;pass++){
    const checked=checkPhotoLesson({title,items:rows},source,plan,accepted);
    const problems=localProblems(checked.issues,numbers);
    const eligible=numbers.filter(n=>!accepted.has(n)&&!problems.has(n));
    if(verify&&eligible.length){
      const items=eligible.map(number=>({number,...checked.items[number-1]}));
      const request={source,level,title,items};
      let votes=completeVerdicts(await verify(request),eligible);
      if(!votes&&canRetry())votes=completeVerdicts(await verify(request),eligible);
      if(!votes)fail(422,'Не удалось проверить все упражнения. Материал сохранён. Уточните текст или попробуйте собрать урок ещё раз.');
      for(const number of eligible){
        const vote=votes.get(number);
        if(!vote.accept)problems.set(number,[clean(vote.reason,500)||'The answer is not sufficiently justified.']);
      }
    }
    for(const number of eligible)if(!problems.has(number)){accepted.add(number);acceptedRows.set(number,checked.items[number-1]);}
    for(const {number,fix} of checked.fixDetails)fixes.add(number+':'+fix);
    const issues=[...problems].map(([n,reasons])=>'Item '+n+': '+reasons.join('; '));
    if(reviewEvents.hasSubscribers)reviewEvents.publish({pass:pass+1,kind:plan.kind,reviewed:verify?eligible:[],templateNumbers:[...templateNumbers],
      issues,repairs:checked.repairs});
    if(!problems.size && accepted.size===numbers.length){
      const items=numbers.map(n=>acceptedRows.get(n));
      validForPublishing({title,items});
      return {title,items,plan,review:{validated:items.length,semanticChecks:verify?items.length:0,repairPasses:pass,
        automaticFixes:fixes.size,templateNumbers:[...templateNumbers],modelRepairs,glossary:lexical?.counts,quotes:items.map(it=>it.sourceQuote)}};
    }
    if(pass===2||!canRetry())break;
    rows=numbers.map(n=>rows[n-1]);
    const requests=[];
    for(const [number,reasons] of problems){
      accepted.delete(number);acceptedRows.delete(number);
      if(templates.cards[number-1]&&!triedTemplates.has(number)){
        rows[number-1]=templates.cards[number-1];templateNumbers.add(number);triedTemplates.add(number);
      }else requests.push({number,type:plan.formats[number-1],issues:reasons,previous:rows[number-1]||null});
    }
    if(!requests.length)continue;
    if(!repair)break;
    const {updates}=await repair({source,level,plan,lessonTitle:title,...evidence,requests});
    modelRepairs.push(requests.map(request=>request.number));
    for(const {number} of requests){
      const matches=Array.isArray(updates)?updates.filter(update=>update.number===number):[];
      rows[number-1]=matches.length===1?matches[0].item:null;
      templateNumbers.delete(number);
    }
  }
  fail(422,'Не удалось проверить все упражнения. Материал сохранён. Уточните текст или попробуйте собрать урок ещё раз.');
}
export async function photoLessonAction(user,data,generate,verify,repair,clarify,createSource){
  if(user?.role!=='teacher')fail(403,'Создать урок может учитель.');
  const controls=teacherControls(data,data.level||'A2');
  controls.learner=await learnerForTeacher(user,data);
  if(data.workflow==='photo-plan')return {plan:attachControls(planPhotoLesson(data.source,data.level),controls)};
  const call=(action,args)=>transaction(sql=>classroomAction(action,args,{sql,user,fail}));
  if(data.workflow==='teacher-lesson'){
    if(!['text','scratch'].includes(data.sourceMode))fail(400,'Выберите способ создания урока.');
    let source=clean(data.source,12001);
    if(data.sourceMode==='text' && (source.length<18||source.length>12000))fail(400,'Добавьте текст длиной от 18 до 12 000 знаков.');
    if(data.sourceMode==='scratch' && !controls.topic)fail(400,'Введите тему нового урока.');
    await consumeLimit('generate:'+user.id,40,86400);
    const began=Date.now();
    if(data.sourceMode==='scratch')source=clean(await createSource(controls),12000);
    const checked=await buildCheckedPhotoLesson({source,level:controls.level,controls,generate,verify,repair,canRetry:()=>Date.now()-began<85000});
    return {...checked,source,blocks:[{title:checked.title,text:source}],variants:photoAdaptations(checked.items,controls.level,checked.title)};
  }
  const {lesson}=await call('lesson.get',{id:data.draftId});
  if(lesson.items.length)return {lesson,plan:attachControls(planPhotoLesson(lesson.source,lesson.level),controls),reused:true};
  if(lesson.version!==data.version)fail(409,'Черновик изменился. Откройте свежую версию в библиотеке.');
  await consumeLimit('generate:'+user.id,40,86400);
  const began=Date.now();
  const glossary=payload=>resolveVocabularyGlosses(payload,
    keys=>transaction(sql=>sql`select norm,meaning,senses from lexicon where norm=any(${keys}::text[]) order by norm,frequency desc,id`),clarify);
  const checked=await buildCheckedPhotoLesson({source:lesson.source,level:lesson.level,generate,verify,repair,glossary,controls,canRetry:()=>Date.now()-began<85000});
  const skill={grammar:'grammar',vocabulary:'vocab'}[checked.plan.kind]||'reading';
  const variants={...photoAdaptations(checked.items,checked.plan.level,checked.title),...(lesson.variants||{})};
  const result=await call('lesson.save',{...lesson,title:checked.title,items:checked.items,variants,skill});
  return {...result,plan:checked.plan,review:checked.review};
}
