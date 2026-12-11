import {trackLesson,showSource,historyFor,keepWorksheet} from './material-history.js';
import { transaction, fail, consumeLimit } from './db.js';
import {communityAction,communityActions} from './community.js';
import {preferenceAction} from './preferences.js';
import {markRewardSeen} from './rewards.js';
import {tgAction} from './telegram.js';
import { authAction, sessionUser, saveProfile } from './auth.js';
import { classroomAction } from './classroom.js';
import { handleWord, getState, practiceAction, chatTurn } from './practice.js';
import { extractMaterial, generateLesson, proposeGaps, speech } from './ai.js';
import { serveMedia, uploadMedia } from './media.js';

const bodyLimit=4_350_000;
async function readJson(req) {
  if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))fail(415,'Требуется JSON.');
  if(Number(req.headers['content-length']||0)>bodyLimit)fail(413,'Файл слишком большой.');
  if(req.body && typeof req.body==='object' && !Buffer.isBuffer(req.body))return req.body;
  let body=req.body;
  if(body===undefined){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>bodyLimit)fail(413,'Файл слишком большой.');chunks.push(chunk);}body=Buffer.concat(chunks).toString('utf8');}
  try {return JSON.parse(body)}catch{fail(400,'Не удалось прочитать запрос.');}
}
function reply(res,status,data){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data));}
function sameOrigin(req){const value=req.headers.origin;if(!value)return;let origin;try{origin=new URL(value)}catch{fail(403,'Недопустимый источник запроса.');}
  const host=String(req.headers.host||'').toLowerCase();if(origin.host.toLowerCase()!==host)fail(403,'Недопустимый источник запроса.');}
export async function httpHandler(req,res,media=false){
  res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Vary','Cookie');
  try{
    if(media){if(!['GET','HEAD'].includes(req.method))fail(405,'Метод не поддерживается.');const user=await sessionUser(req);if(!user)fail(401,'Войдите в аккаунт.');const sheet=new URL(req.url,'http://localhost').searchParams.get('sheet');if(sheet)await showSource(req,res,user,sheet);else await serveMedia(req,res,user);return;}
    if(req.method!=='POST'){res.setHeader('Allow','POST');fail(405,'Метод не поддерживается.');}
    sameOrigin(req);const data=await readJson(req);const action=data?.action;
    if(typeof action!=='string'||action.length>70)fail(400,'Неизвестный запрос.');
    let result;
    if(['login','register','recover','logout'].includes(action))result=await authAction(action,data,req,res);
    else{const user=await sessionUser(req);
      if(action.startsWith('telegram.'))result=await tgAction(req,res,user,data);
      else if(action==='state')result=await getState(user);
      else{
        if(!user)fail(401,'Войдите в аккаунт, чтобы продолжить.');
        if(action==='onboarding'||action==='profile') result=await transaction(sql=>saveProfile(sql,user,data,action==='onboarding'));
        else{
          if(!user.role)fail(409,'Сначала выберите роль.');
          if(['favorite.toggle','preferences.save','push.subscribe','push.unsubscribe'].includes(action))result=await transaction(sql=>preferenceAction(sql,user,data));
          else if(action==='reward.seen')result=await transaction(sql=>markRewardSeen(sql,user,data.id));
          else if(communityActions.has(action)){if(action==='class.message.send')await consumeLimit(`class-message:${user.id}`,30,60);result=await transaction(sql=>communityAction(sql,user,data));}
          else if(action.startsWith('word.'))result=await handleWord(action,data,user);
          else if(action.startsWith('recommendation.')){const {reviewAction}=await import('./learning-review.js');result=await reviewAction(action,data,user);}
          else if(action.startsWith('practice.'))result=await practiceAction(action,data,user);
          else if(action.startsWith('live.')){const {liveCallAction}=await import('./live-call.js');result=await liveCallAction(action,data,user);}
          else if(action==='chat.turn')result=await chatTurn(data,user);
          else if(action==='speech')result=await speech(user,data);
          else if(action==='ai.gaps')result=await trackLesson(user,action,data,()=>proposeGaps(user,data));
          else if(action==='ai.extract')result=await trackLesson(user,action,data,()=>extractMaterial(user,data));
          else if(action==='ai.generate')result=await trackLesson(user,action,data,()=>generateLesson(user,data));
          else if(action==='lesson.history')result=await historyFor(user,data.id);
          else if(action==='lesson.source')result=await keepWorksheet(user,data);
          else if(action==='media.upload'){await consumeLimit(`media:${user.id}`,40,86400);result=await uploadMedia(user,data);}
          else if(/^(class|lesson|assignment|report)\./.test(action)){
            if(action==='class.join')await consumeLimit(`join:${user.id}`,45,3600);
            result=await trackLesson(user,action,data,()=>transaction(sql=>classroomAction(action,data,{sql,user,fail})));
          } else fail(404,'Действие не найдено.');
        }
      }
    }
    reply(res,200,result??{ok:true});
  }catch(error){
    const status=Number(error.status)||500;
    if(status>=500&&!error.status)console.error('Speechy request failed',error.code||error.name,process.env.NODE_ENV==='development'?String(error.message).slice(0,200):'');
    if(!res.headersSent)reply(res,status,{error:error.status?error.message:'Не удалось сохранить данные. Попробуйте ещё раз.'});else res.end();
  }
}
