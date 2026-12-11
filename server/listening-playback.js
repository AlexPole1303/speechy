import {randomUUID} from 'node:crypto';
import {transaction,fail,uuid} from './db.js';

export function playbackRange(size,range) {
  if(!range)return {start:0,end:size-1,partial:false};
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!match||(!match[1]&&!match[2]))return null;
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<=end&&start<size?{start,end,partial:true}:null;
}
async function current(sql,user,attemptId,index) {
  if(!uuid(attemptId)||!Number.isInteger(index)||index<0)fail(404,'Аудиозадание не найдено.');
  const [row]=await sql`select t.level,t.items -> ${index}::int as item,t.position,t.finished,
    a.available_from>now() as scheduled,a.due<=now() as overdue from attempts t
    join lesson_assignments a on a.id=t.assignment_id
    join class_members m on m.class_id=a.class_id and m.user_id=t.user_id
    where t.id=${attemptId} and t.user_id=${user.id} and (a.scope='class' or t.user_id=any(a.target_ids))
    for update of t for share of a,m`;
  if(!row)fail(404,'Аудиозадание не найдено.');
  if(row.scheduled)fail(409,'Преподаватель назначил начало работы на более позднее время.');
  if(row.overdue)fail(409,'Срок сдачи закончился. Обратитесь к учителю.');
  if(row.finished||row.position!==index||row.item?.type!=='listening')fail(409,'Откройте текущее задание на аудирование.');
  return row;
}
async function status(sql,id,index,item) {
  const [total]=await sql`select count(served_at)::int as used,coalesce(bool_or(completed),false) as heard from listening_playbacks where attempt_id=${id} and item_index=${index}`;
  const [active]=await sql`select id,position_ms as "positionMs",served_at is not null as served from listening_playbacks where attempt_id=${id} and item_index=${index} and closed_at is null`;
  const limit=Number.isSafeInteger(item.listening?.limit)?item.listening.limit:null;
  return {...total,limit,remaining:limit===null?null:Math.max(0,limit-total.used),active:active?{...active,url:'/api/media?play='+active.id}:null};
}
function sourceFile(item) {
  const clipped=(item.listening?.start||0)>0||item.listening?.end!=null;
  const url=clipped?item.listening?.clipUrl:item.audioUrl;
  if(clipped&&!url)fail(409,'Фрагмент записи ещё не подготовлен. Обратитесь к учителю.');
  return url?.slice('/api/media?id='.length)||null;
}
async function material(sql,id,index,item) {
  const file=sourceFile(item);
  if(file)return (await sql`select mime,body from media_files where id=${file}`)[0];
  return (await sql`select mime,body from listening_audio_assets where attempt_id=${id} and item_index=${index} and octet_length(body)>0`)[0];
}
function noPlays(){fail(409,'Все доступные прослушивания использованы.');}

// An asset has a single short-lived producer across server instances. Provider I/O is outside the database transaction.
async function open(sql,user,id,index,requestId,jobId) {
  const {item,level}=await current(sql,user,id,index);
  const stats=await status(sql,id,index,item);
  if(stats.active)return {done:stats};
  const [prior]=await sql`select 1 from listening_playbacks where attempt_id=${id} and item_index=${index} and request_id=${requestId}`;
  if(prior)return {done:stats};
  if(stats.remaining===0)noPlays();
  const file=sourceFile(item);
  if(file){
    const [available]=await sql`select 1 from media_files where id=${file}`;
    if(!available)fail(404,'Исходная запись не найдена. Обратитесь к учителю.');
  }else{
    if(!item.audioText)fail(409,'У упражнения пока нет записи. Обратитесь к учителю.');
    const [asset]=await sql`select octet_length(body)>0 as ready from listening_audio_assets where attempt_id=${id} and item_index=${index}`;
    if(!asset?.ready){
      const [lease]=await sql`insert into listening_audio_assets(attempt_id,item_index,mime,body,preparation_id,preparing_until)
        values(${id},${index},'audio/mpeg',${Buffer.alloc(0)},${jobId},now()+interval '130 seconds')
        on conflict(attempt_id,item_index) do update set preparation_id=excluded.preparation_id,preparing_until=excluded.preparing_until
        where octet_length(listening_audio_assets.body)=0 and (listening_audio_assets.preparing_until is null or listening_audio_assets.preparing_until<=now())
        returning preparation_id`;
      return lease?{text:item.audioText,level}:{done:{...stats,preparing:true}};
    }
  }
  await sql`insert into listening_playbacks(attempt_id,item_index,request_id) values(${id},${index},${requestId})`;
  return {done:await status(sql,id,index,item)};
}
async function openPlayback(user,id,index,requestId,generateSpeech) {
  const jobId=randomUUID();
  const result=await transaction(sql=>open(sql,user,id,index,requestId,jobId));
  if(result.done)return result.done;
  try{
    const {audio}=await generateSpeech(user,{text:result.text,level:result.level},{maxCharacters:4000});
    const match=/^data:(audio\/[a-z\d.+-]+);base64,([A-Za-z\d+/=]+)$/i.exec(audio||'');
    const body=match&&Buffer.from(match[2],'base64');
    if(!body?.length)fail(503,'Не удалось подготовить запись. Прослушивание сохранено.');
    return await transaction(async sql=>{
      const {item}=await current(sql,user,id,index);
      const stored=await sql`update listening_audio_assets set mime=${match[1]},body=${body},preparation_id=null,preparing_until=null
        where attempt_id=${id} and item_index=${index} and preparation_id=${jobId} returning 1`;
      if(!stored.length)return {...await status(sql,id,index,item),preparing:true};
      const next=await open(sql,user,id,index,requestId,jobId);
      return next.done;
    });
  }catch(error){
    await transaction(sql=>sql`update listening_audio_assets set preparation_id=null,preparing_until=null
      where attempt_id=${id} and item_index=${index} and preparation_id=${jobId}`);
    throw error;
  }
}
export async function playbackAction(user,data,generateSpeech) {
  const {id,index,mode='status',playId,requestId}=data;
  if(!['status','open','progress','finish'].includes(mode))fail(400,'Неизвестное действие плеера.');
  if(mode==='open'){
    if(!uuid(requestId))fail(400,'Не удалось определить прослушивание.');
    return openPlayback(user,id,index,requestId,generateSpeech);
  }
  return transaction(async sql=>{
    const {item}=await current(sql,user,id,index);
    if(mode==='status')return status(sql,id,index,item);
    if(!uuid(playId))fail(400,'Не удалось определить прослушивание.');
    const [play]=await sql`select id,served_at,closed_at from listening_playbacks where id=${playId} and attempt_id=${id} and item_index=${index}`;
    if(!play||!play.served_at)fail(409,'Сначала включите запись.');
    if(!play.closed_at){
      const position=Number.isFinite(data.positionMs)?Math.max(0,Math.min(86400000,Math.round(data.positionMs))):0;
      await sql`update listening_playbacks set position_ms=greatest(position_ms,${position}),
        closed_at=case when ${mode==='finish'} then now() else closed_at end,completed=completed or ${mode==='finish'} where id=${play.id}`;
    }
    return status(sql,id,index,item);
  });
}
export async function protectedPlayback(user,playId,method,range) {
  if(!uuid(playId))fail(404,'Прослушивание не найдено.');
  return transaction(async sql=>{
    const [owner]=await sql`select p.attempt_id,p.item_index from listening_playbacks p join attempts a on a.id=p.attempt_id where p.id=${playId} and a.user_id=${user.id}`;
    if(!owner)fail(404,'Прослушивание не найдено.');
    const {item}=await current(sql,user,owner.attempt_id,owner.item_index);
    const [play]=await sql`select served_at,closed_at from listening_playbacks where id=${playId} for update`;
    if(!play||play.closed_at)fail(410,'Это прослушивание завершено.');
    const file=await material(sql,owner.attempt_id,owner.item_index,item);
    if(!file?.body?.length)fail(404,'Не удалось загрузить запись. Прослушивание сохранено.');
    if(method==='GET'&&!play.served_at&&playbackRange(file.body.length,range)){
      const stats=await status(sql,owner.attempt_id,owner.item_index,item);
      if(stats.remaining===0)noPlays();
      await sql`update listening_playbacks set served_at=now() where id=${playId} and served_at is null`;
    }
    return file;
  });
}
