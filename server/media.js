import { transaction, fail, uuid } from './db.js';
import {playbackRange,protectedPlayback} from './listening-playback.js';

const audioTypes = new Set(['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/mp4','audio/m4a','audio/x-m4a','audio/ogg','audio/webm','video/webm','audio/aac','audio/x-aac']);
const imageTypes = new Set(['image/jpeg','image/png','image/webp']);
export function readUpload(uri, type) {
  const match = typeof uri === 'string' && /^data:([^;,]+)(?:;[^,]*?)?;base64,([A-Za-z0-9+/=\s]+)$/i.exec(uri);
  if (!match) fail(400,'Не удалось прочитать файл. Выберите его ещё раз.');
  const mime = match[1].toLowerCase();
  const supported = type === 'audio' ? audioTypes.has(mime) : type === 'image' ? imageTypes.has(mime) : mime === 'application/pdf';
  if(!supported) fail(415,'Этот формат файла не поддерживается.');
  const body = Buffer.from(match[2], 'base64');
  if(body.length > 3*1024*1024) fail(413,'Выберите файл меньше 3 МБ или короткий фрагмент.');
  if(body.length<8) fail(400,'Файл пуст или повреждён.');
  const at=(s,n=0)=>body.subarray(n,n+s.length).toString('ascii')===s;
  const valid = mime==='image/jpeg' ? body[0]===255 && body[1]===216 : mime==='image/png' ? body[0]===137&&at('PNG',1) : mime==='image/webp' ? at('RIFF')&&at('WEBP',8) : mime==='application/pdf' ? at('%PDF-') : mime.includes('wav') ? at('RIFF')&&at('WAVE',8) : mime.includes('ogg') ? at('OggS') : mime.includes('webm') ? body.subarray(0,4).toString('hex')==='1a45dfa3' : mime.includes('mp4')||mime.includes('m4a') ? at('ftyp',4) : at('ID3') || (body[0]===255&&(body[1]&224)===224);
  if(!valid) fail(415,'Содержимое файла не соответствует его формату.');
  return {body,mime};
}
export async function uploadMedia(user,data) {
  if(user.role!=='teacher') fail(403,'Прикрепить материал может учитель.');
  const {body,mime}=readUpload(data.audio,'audio');
  const [file]=await transaction(sql=>sql`insert into media_files(owner_id,mime,body) values(${user.id},${mime},${body}) returning id`);
  return {url:`/api/media?id=${file.id}`};
}
export async function serveMedia(req,res,user) {
  const query=new URL(req.url,'http://localhost').searchParams,id=query.get('id'),play=query.get('play');
  let file;
  if(play){
    file=await protectedPlayback(user,play,req.method,req.headers.range);
    res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');
  }else{
    if(!uuid(id))fail(404,'Аудиозапись не найдена.');
    const url='/api/media?id='+id;
    [file]=await transaction(sql=>sql`select f.mime,f.body from media_files f where f.id=${id} and (f.owner_id=${user.id} or exists(
      select 1 from lesson_assignments a join class_members m on m.class_id=a.class_id
      cross join lateral jsonb_array_elements(coalesce(a.snapshot->'items','[]'::jsonb)||
        coalesce(a.snapshot#>'{variants,support,items}','[]'::jsonb)||coalesce(a.snapshot#>'{variants,challenge,items}','[]'::jsonb)) as i
      where m.user_id=${user.id} and (a.available_from is null or a.available_from<=now()) and (a.scope='class' or ${user.id}=any(a.target_ids)) and i->>'type'<>'listening' and i->>'audioUrl'=${url}))`);
  }
  if(!file)fail(404,'Аудиозапись не найдена.');
  const size=file.body.length,range=playbackRange(size,req.headers.range);
  res.setHeader('Accept-Ranges','bytes');res.setHeader('Content-Type',file.mime);
  if(!range){res.statusCode=416;res.setHeader('Content-Range','bytes */'+size);res.end();return;}
  const {start}=range,end=play&&size>3*1024*1024?Math.min(range.end,start+2*1024*1024-1):range.end;
  if(range.partial||end<size-1){res.statusCode=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);}
  res.setHeader('Content-Length',end-start+1);res.end(req.method==='HEAD'?undefined:file.body.subarray(start,end+1));
}
