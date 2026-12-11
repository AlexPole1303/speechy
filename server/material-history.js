import {createHash} from 'node:crypto';
import {clean,transaction,uuid,fail,consumeLimit} from './db.js';
import {readUpload} from './media.js';
export function sourceDigest(file,kind){
  return createHash('sha256').update('ocr-geometry-v1:'+kind+':'+file.mime+':').update(file.body).digest('hex');
}
export async function savedOcr(user,sha){
  const [r]=await transaction(sql=>sql`select id,blocks from worksheet_sources where owner_id=${user.id} and sha=${sha}`);
  return r?{sourceId:r.id,blocks:r.blocks}:null;
}
export async function rememberSource(user,sha,file,original,blocks){
  const [r]=await transaction(sql=>sql`insert into worksheet_sources(owner_id,sha,mime,body,original_name,blocks) values(${user.id},${sha},${file.mime},${file.body},${clean(original,150)},${sql.json(blocks)}) on conflict(owner_id,sha) do update set blocks=excluded.blocks returning id`);
  return r.id;
}
export async function keepWorksheet(user,data){
  if(user.role!=='teacher')fail(403,'Материалы загружает преподаватель.');
  const file=readUpload(data.file,data.format==='pdf'?'pdf':'image');
  const sha=sourceDigest(file,'original');
  const cached=await savedOcr(user,sha);
  if(cached)return {sourceId:cached.sourceId};
  await consumeLimit('worksheet-upload:'+user.id,80,86400);
  return {sourceId:await rememberSource(user,sha,file,data.name,[])};
}
export async function showSource(req,res,user,id){
  if(!uuid(id)||user.role!=='teacher')fail(404,'Материал не найден.');
  const [r]=await transaction(sql=>sql`select mime,body from worksheet_sources where id=${id} and owner_id=${user.id}`);
  if(!r)fail(404,'Материал не найден.');
  res.setHeader('content-type',r.mime);res.setHeader('content-length',r.body.length);res.setHeader('cache-control','private, no-store');
  res.setHeader('content-disposition','inline');res.end(req.method==='HEAD'?undefined:r.body);
}
const tracked=new Set(['ai.extract','ai.generate','ai.gaps','lesson.save','lesson.delete','lesson.duplicate','lesson.archive','assignment.publish','class.create','class.subgroup.save','class.subgroup.delete']);
export async function trackLesson(user,action,data,perform) {
  if(user?.role!=='teacher'||!tracked.has(action))return perform();
  const begin=Date.now(); let result,status='failed';
  try{result=await perform();status='done';return result;}
  finally{
    const id=[result?.lesson?.id,data.lessonId,data.draftId,data.id,data.clientDraftId].find(uuid)||null;
    const input={workflow:clean(data.workflow,30)||undefined,sourceMode:clean(data.sourceMode,25)||undefined,level:clean(data.level,3)||undefined,topic:clean(data.topic,180)||undefined,
      requested:Number.isInteger(data.count)?data.count:undefined,sourceChars:typeof data.source==='string'?data.source.length:undefined,vocabulary:Array.isArray(data.vocabulary)?data.vocabulary.slice(0,20).map(v=>clean(v,80)):undefined};
    const output={version:result?.lesson?.version,count:result?.lesson?.items?.length??result?.items?.length,blocks:result?.blocks?.length,sourceId:result?.sourceId,validated:result?.review?.validated,classes:result?.assignments?.length};
    try{await transaction(sql=>sql`insert into lesson_events(user_id,lesson_id,operation,status,elapsed_ms,input_info,output_info) values (${user.id},${id},${action},${status},${Math.max(0,Date.now()-begin)},${sql.json(input)},${sql.json(output)})`);}
    catch{console.warn('Teacher activity log unavailable');}
  }
}
export async function historyFor(user,id){
  if(user.role!=='teacher'||!uuid(id))fail(404,'Работа не найдена.');
  return transaction(async sql=>{
    const [owns]=await sql`select id from lesson_drafts where owner_id=${user.id} and id=${id}`;
    if(!owns)fail(404,'Работа не найдена.');
    const events=await sql`select operation,status,created_at as "createdAt",elapsed_ms as "elapsedMs",output_info as result,input_info as settings from lesson_events where user_id=${user.id} and lesson_id=${id} order by created_at desc,id desc limit 25`;
    return {events};
  });
}

