import { createHash,timingSafeEqual } from 'node:crypto';
import { sendDueReminders } from '../server/preferences.js';
export default async function notify(req,res){
  const digest=v=>createHash('sha256').update(v).digest();res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'||!process.env.REMINDER_SECRET||!timingSafeEqual(digest(req.headers.authorization||''),digest('Bearer '+process.env.REMINDER_SECRET))){res.statusCode=403;res.end();return;}
  try{const stats=await sendDueReminders();res.setHeader('Content-Type','application/json');res.end(JSON.stringify(stats));}catch{res.statusCode=503;res.end('retry');}
}
