import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {httpHandler} from '../server/http.js';
import {transaction} from '../server/db.js';

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
export const trophyLevels=['A1','A2','B1','B2','C1','C2'];

export async function serveTrophies(dist) {
  const built=dist&&resolve(dist);
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/api/speechy'||path==='/api/media')return httpHandler(req,res,path==='/api/media');
    try{
      if(!built)throw Error();
      const file=resolve(built,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));
      if(!file.startsWith(built+sep))throw Error();
      const data=await readFile(file);
      res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'});res.end(data);
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>server.close(resolve))};
}

function clientFor(origin){
  let cookie='';
  return {
    get cookie(){return cookie;},
    async call(action,data={}){
      const res=await fetch(origin+'/api/speechy',{method:'POST',
        headers:{'content-type':'application/json',origin,...(cookie?{cookie}:{})},body:JSON.stringify({action,...data})});
      const set=res.headers.get('set-cookie');
      if(set)cookie=set.split(';')[0];
      const body=await res.json();
      if(!res.ok)throw Object.assign(new Error(body.error||action),{status:res.status});
      return body;
    },
  };
}

export async function trophyAccount(origin){
  const username='trophyqa_'+randomBytes(8).toString('hex');
  let password=randomBytes(16).toString('base64url');
  const client=clientFor(origin);
  const remove=()=>transaction(sql=>sql`delete from accounts where username=${username}`);
  try{
    let {recoveryCode}=await client.call('register',{username,password});
    await client.call('onboarding',{role:'student',name:'QA',level:'A1',goal:1,timezone:'UTC'});
    const {user}=await client.call('state');
    return {user,client,remove,login:async()=>{
      const session=clientFor(origin);
      await session.call('login',{username,password});
      return session;
    },recover:async()=>{
      const session=clientFor(origin),newPassword=randomBytes(16).toString('base64url');
      const response=await session.call('recover',{username,password:newPassword,recoveryCode});
      password=newPassword;recoveryCode=response.recoveryCode;return session;
    }};
  }catch(error){await remove();throw error;}
}

export const snapshot=(id,userId)=>transaction(async sql=>{
  const [row]=await sql`select id,level,kind,study_key,items,answers,position,finished,score,xp from attempts where id=${id} and user_id=${userId}`;
  if(!row)throw Error('Missing test attempt');
  return row;
});
export const earnedLevels=state=>state.rewards.badges.filter(b=>b.path==='level'&&b.earned).map(b=>b.id);
