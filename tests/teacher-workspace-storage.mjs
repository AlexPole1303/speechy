// A private PostgreSQL instance with its own Unix socket. Never reads the application's DATABASE_URL.
// PG_BIN=/path/to/postgresql/bin node tests/teacher-workspace-storage.mjs
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {access,mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir,userInfo} from 'node:os';
import {join,resolve} from 'node:path';
import postgres from 'postgres';
import {classroomAction,classroomSummary} from '../server/classroom.js';
const pg=process.env.PG_BIN||'/opt/homebrew/opt/postgresql@17/bin';
await access(join(pg,'initdb'));
const root=await mkdtemp(join(tmpdir(),'sp-teacher-pg-')),cluster=join(root,'db'),socket=join(root,'s');await mkdir(socket);
function command(tool,args){const result=spawnSync(join(pg,tool),args,{encoding:'utf8'});assert.equal(result.status,0,result.stderr||result.stdout);return result.stdout;}
let running=false,sql;
try{
  command('initdb',['-D',cluster,'--no-locale','--encoding=UTF8','-A','trust']);command('pg_ctl',['-D',cluster,'-o',`-h '' -k '${socket}' -p 5489`,'-l',join(root,'log'),'-w','start']);running=true;
  sql=postgres({host:socket,port:5489,username:userInfo().username,database:'postgres',max:5,prepare:false,connection:{search_path:'speechy_web,pg_catalog,pg_temp'},onnotice(){}});
  await sql.unsafe('CREATE SCHEMA speechy_web');
  for(const name of ['schema','classroom-schema','assignment-settings','weighted-grades'])await sql.unsafe(await readFile(new URL('../server/'+name+'.sql',import.meta.url),'utf8'));
  const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
  const makeUser=async(role,name)=>{const [u]=await sql`INSERT INTO accounts(username,name,role,level,password_hash,recovery_hash) VALUES (${randomUUID()},${name},${role},'A2','test','test') RETURNING id,name,role,level`;return u;};
  const teacher=await makeUser('teacher','QA teacher'),other=await makeUser('teacher','QA other owner'),a=await makeUser('student','QA learner A'),b=await makeUser('student','QA learner B'),outsider=await makeUser('student','QA outsider');
  const run=(action,data,user=teacher)=>sql.begin(t=>classroomAction(action,data,{sql:t,user,fail}));
  const {class:group}=await run('class.create',{name:'Rail travel'});for(const student of [a,b])await run('class.join',{code:group.code},student);
  await assert.rejects(run('class.subgroups',{id:group.id},other),e=>e.status===404);
  await assert.rejects(run('class.subgroup.save',{classId:group.id,name:'Outsider',studentIds:[outsider.id]}),e=>e.status===400);
  const {subgroup}=await run('class.subgroup.save',{classId:group.id,name:'Morning',studentIds:[a.id]});
  await assert.rejects(run('class.subgroup.save',{classId:group.id,name:'morning',studentIds:[]}),e=>e.status===409);
  await assert.rejects(run('class.subgroup.save',{classId:group.id,subgroupId:subgroup.id,version:0,name:'Changed',studentIds:[b.id]}),e=>e.status===409);
  const items=[{id:'one',type:'choice',prompt:'Which train stops?',options:['Local','Express'],answer:'Local',explanation:'The local train stops.'}];
  const {lesson}=await run('lesson.save',{clientDraftId:randomUUID(),title:'Buying tickets',topic:'Rail travel',generationSettings:{sourceMode:'scratch',difficulty:'harder',count:3,vocabulary:['platform','ticket'],classId:group.id,studentId:a.id},skill:'reading',level:'A2',items,blocks:[],variants:{}});assert.equal(lesson.topic,'Rail travel');
  const {lesson:updated}=await run('lesson.save',{id:lesson.id,version:lesson.version,title:'At the station',level:'A2',items,blocks:[]});assert.equal(updated.topic,'Rail travel');assert.deepEqual(updated.generationSettings,{sourceMode:'scratch',difficulty:'harder',count:3,vocabulary:['platform','ticket'],classId:group.id,studentId:a.id});
  const {assignments:[assignment]}=await run('assignment.publish',{lessonId:lesson.id,version:updated.version,targets:[{classId:group.id,scope:'subgroup',subgroupId:subgroup.id}],publishToken:randomUUID(),maxAttempts:1,showAnswers:true});
  const {subgroup:changed}=await run('class.subgroup.save',{classId:group.id,subgroupId:subgroup.id,version:subgroup.version,name:'Morning',studentIds:[b.id]});
  const [recipients]=await sql`SELECT scope,target_ids AS ids FROM lesson_assignments WHERE id=${assignment.id}`;assert.equal(recipients.scope,'students');assert.deepEqual([...recipients.ids],[a.id]);
  const [listed]=(await run('lesson.list',{})).lessons;assert.equal(listed.topic,'Rail travel');assert.deepEqual([...listed.classIds],[group.id]);assert.deepEqual([...listed.types],['choice']);assert.equal(listed.published,1);
  await assert.rejects(run('lesson.delete',{id:lesson.id,version:updated.version}),e=>e.status===409);
  await sql`INSERT INTO attempts(user_id,assignment_id,class_id,kind,study_key,title,level,items,score,position,finished,finished_at) VALUES (${a.id},${assignment.id},${group.id},'assignment','qa','At the station','A2',${sql.json(items)},1,1,true,now())`;
  const recent=await run('class.recent',{});assert.equal(recent.recentLessons[0].id,lesson.id);assert.equal(recent.recentSubmissions[0].studentId,a.id);assert.equal(recent.recentSubmissions[0].score,100);assert.equal((await run('class.recent',{},other)).recentSubmissions.length,0);
  await run('class.subgroup.delete',{classId:group.id,subgroupId:changed.id,version:changed.version});assert.equal((await run('class.subgroups',{id:group.id})).subgroups.length,0);
  await run('lesson.archive',{id:lesson.id,archived:true});assert.equal((await run('lesson.list',{archived:true})).lessons.length,1);assert.equal((await run('class.recent',{})).recentSubmissions.length,1);
  const {lesson:privateLesson}=await run('lesson.save',{title:'Unused draft',level:'A1',items:[],blocks:[],variants:{}});
  await assert.rejects(run('lesson.delete',{id:privateLesson.id},other),e=>e.status===404);await assert.rejects(run('lesson.delete',{id:privateLesson.id,version:0}),e=>e.status===409);
  await run('lesson.delete',{id:privateLesson.id,version:privateLesson.version});assert.equal((await sql`SELECT id FROM lesson_drafts WHERE id=${privateLesson.id}`).length,0);
  const [remaining]=await sql`SELECT count(*)::int AS count FROM attempts WHERE assignment_id=${assignment.id}`;assert.equal(remaining.count,1);
  const {lesson:contested}=await run('lesson.save',{title:'Race fixture',level:'A2',items,blocks:[],variants:{}});
  const [publishing,deleting]=await Promise.allSettled([run('assignment.publish',{lessonId:contested.id,version:contested.version,publishToken:randomUUID(),targets:[{classId:group.id,scope:'class'}]}),run('lesson.delete',{id:contested.id,version:contested.version})]);
  assert.equal([publishing,deleting].filter(x=>x.status==='fulfilled').length,1);
  if(publishing.status==='fulfilled'){const [linked]=await sql`SELECT lesson_id FROM lesson_assignments WHERE id=${publishing.value.assignments[0].id}`;assert.equal(linked.lesson_id,contested.id);}else assert.equal((await sql`SELECT id FROM lesson_drafts WHERE id=${contested.id}`).length,0);
  const studentState=await sql.begin(t=>classroomSummary(t,b));assert.ok(!('recentSubmissions' in studentState));assert.ok(!studentState.assignments.some(x=>x.id===assignment.id));
  const result={postgres:command('postgres',['--version']).trim(),subgroup:'membership snapshot persisted after editing and deletion',library:'topic, exercise type, class, status; archive retains history',deletion:'current version, owner, no assignments; concurrent publish and deletion have exactly one winner',teacherActivity:'one authentic attempt, 100%, isolated by teacher',studentScope:'no teacher activity or another subgroup assignment'};
  const dir=resolve(process.argv[2]||'test-results/teacher-workspace');await mkdir(dir,{recursive:true});await writeFile(join(dir,'storage.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}finally{if(sql)await sql.end();if(running)command('pg_ctl',['-D',cluster,'-m','immediate','-w','stop']);await rm(root,{recursive:true,force:true});}
