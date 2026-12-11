import { clean, fail, uuid } from './db.js';
export const communityActions=new Set(['class.materials','class.material.add','class.messages','class.message.send','class.schedule','class.event.add','class.event.remove']);
export async function communityAction(sql,user,data) {
  const classId=data.id;if(!uuid(classId))fail(404,'Класс не найден.');
  const [group]=await sql`select c.owner_id from learning_classes c where c.id=${classId} and (c.owner_id=${user.id} or exists(select 1 from class_members m where m.user_id=${user.id} and m.class_id=c.id))`;
  if(!group)fail(404,'Класс не найден.');
  const owner=group.owner_id===user.id;
  switch(data.action){
    case 'class.materials':return {materials:await sql`select id,title,body,url,created_at as "createdAt" from class_materials where class_id=${classId} order by created_at desc`};
    case 'class.material.add':{
      if(!owner)fail(403,'Материалы публикует преподаватель.');const title=clean(data.title,140),body=clean(data.body,7500),url=clean(data.url,1800);
      if(!title||(!body&&!url))fail(400,'Добавьте название и текст или ссылку.');
      if(url){let parsed;try{parsed=new URL(url)}catch{fail(400,'Введите полную ссылку HTTPS.');}if(parsed.protocol!=='https:'||parsed.username||parsed.password)fail(400,'Введите публичную ссылку HTTPS.');}
      await sql`insert into class_materials(class_id,title,body,url) values(${classId},${title},${body},${url})`;return {ok:true};}
    case 'class.messages': {
      const messages=await sql`select m.id,m.author_id as "authorId",a.name as "authorName",a.role,m.text,m.created_at as "createdAt" from class_messages m join accounts a on a.id=m.author_id where m.class_id=${classId} order by m.created_at desc,m.id desc limit 100`;
      return {messages:messages.reverse()};}
    case 'class.message.send':{
      const value=clean(data.text,2000);if(!value||!uuid(data.clientId))fail(400,'Введите сообщение.');
      await sql`insert into class_messages(class_id,author_id,client_id,text) values(${classId},${user.id},${data.clientId},${value}) on conflict(class_id,author_id,client_id) do nothing`;return {ok:true};}
    case 'class.schedule':return {events:await sql`select id,title,note,starts_at as "startsAt" from class_events where class_id=${classId} and starts_at>now()-interval '30 days' order by starts_at limit 200`};
    case 'class.event.add':{
      if(!owner)fail(403,'Расписание ведёт преподаватель.');const title=clean(data.title,140),note=clean(data.note,1400),date=new Date(data.startsAt);
      if(!title||!Number.isFinite(date.getTime())||date.getTime() < Date.now()-60000)fail(400,'Укажите название и время предстоящего занятия.');
      await sql`insert into class_events(class_id,title,note,starts_at) values(${classId},${title},${note},${date})`;return {ok:true};}
    case 'class.event.remove':{
      if(!owner)fail(403,'Расписание ведёт преподаватель.');if(!uuid(data.eventId))fail(404,'Событие не найдено.');
      await sql`delete from class_events where class_id=${classId} and id=${data.eventId}`;return {ok:true};}
    default:fail(404,'Действие не найдено.');
  }
}
