import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {assignmentOrder,feedbackMode} from '../server/assignment-settings.js';
import {classroomAction} from '../server/classroom.js';
import {practiceAction} from '../server/practice.js';
import {fail,transaction} from '../server/db.js';

test('shuffle preserves complete items and a retry differs from the preceding permutation',()=>{
  const base=['one','two','three','four'].map(id=>({id,answer:id,options:[id,'other']}));
  assert.deepEqual(assignmentOrder(base,false),base);
  let prev=base.map(i=>i.id);
  for(let turn=0;turn<30;turn++){
    const items=assignmentOrder(base,true,prev),ids=items.map(i=>i.id);
    assert.deepEqual([...ids].sort(),base.map(i=>i.id).sort());assert.notDeepEqual(ids,prev);
    assert(items.every(item=>item.options.includes(item.answer)));prev=ids;
  }
  assert.equal(feedbackMode(null,false),'score');assert.equal(feedbackMode(null,true),'explanations');
  assert.equal(feedbackMode('correctness',false),'correctness');
});

const integration={skip:!process.env.DATABASE_URL,timeout:85000};
const action=(user,name,data)=>transaction(sql=>classroomAction(name,data,{user,sql,fail}));
const start=(user,id,extra={})=>practiceAction('practice.start',{kind:'assignment',id,...extra},user);
const status=n=>error=>error.status===n;
const items=[
  {id:'label',type:'choice',prompt:'Which label names the town?',context:'Town: Bath. Street: North Road.',options:['Bath','North Road'],answer:'Bath',explanation:'Bath is the town.',weight:3},
  {id:'small',type:'gap',prompt:'Use the plural of cup.',context:'Two ___ of tea.',answer:'cups',explanation:'Two takes a plural.'},
  {id:'extra',type:'gap',prompt:'Optional: use the past of wait.',context:'I ___ yesterday.',answer:'waited',required:false,explanation:'Waited is the past.'}
];
async function setup(run){
  const created=[];
  const person=async role=>{
    const [u]=await transaction(sql=>sql`insert into accounts(username,name,password_hash,recovery_hash,role,level,timezone)
      values(${'reportqa_'+randomUUID().replaceAll('-','')},'Test','','',${role},'A2','UTC') returning id,role,level,timezone`);
    created.push(u.id);return u;
  };
  try{
    const teacher=await person('teacher'),pupils=[await person('student'),await person('student'),await person('student')],other=await person('teacher');
    const {class:group}=await action(teacher,'class.create',{name:'Class report QA'});
    for(const pupil of pupils)await action(pupil,'class.join',{code:group.code});
    const {lesson}=await action(teacher,'lesson.save',{title:'Friday lesson',topic:'Travel forms',level:'A2',skill:'auto',items,blocks:[],source:''});
    const issue=async(data={})=>(await action(teacher,'assignment.publish',{lessonId:lesson.id,version:lesson.version,targets:[{classId:group.id}],maxAttempts:4,publishToken:randomUUID(),...data})).assignments[0].id;
    const setWindow=(id,opening,deadline)=>transaction(sql=>sql`update lesson_assignments set available_from=${opening},due=${deadline} where id=${id}`);
    await run({teacher,pupils,other,group,lesson,issue,setWindow});
  }finally{if(created.length)await transaction(sql=>sql`delete from accounts where id=any(${created}::uuid[])`);}
}
test('real publication window, class membership, direct opens, deadlines and all feedback settings',integration,async()=>setup(async({teacher,pupils,other,group,lesson,issue,setWindow})=>{
  const [pupil]=pupils,tomorrow=new Date(Date.now()+86400000),later=new Date(Date.now()+172800000);
  await assert.rejects(issue({availableFrom:tomorrow.toISOString(),due:tomorrow.toISOString()}),status(400));
  await assert.rejects(issue({feedbackMode:'bad'}),status(400));
  await assert.rejects(issue({availableFrom:'invalid date'}),status(400));
  await assert.rejects(action(other,'assignment.publish',{lessonId:lesson.id,publishToken:randomUUID()}),status(404));
  const scheduled=await issue({availableFrom:tomorrow.toISOString(),due:later.toISOString(),shuffleExercises:true,feedbackMode:'score'});
  assert((await action(teacher,'class.get',{id:group.id})).assignments.some(a=>a.id===scheduled&&a.scheduled));
  assert(!(await action(pupil,'class.get',{id:group.id})).assignments.some(a=>a.id===scheduled));
  await assert.rejects(start(pupil,scheduled),status(409));
  await assert.rejects(start(other,scheduled),status(404));
  await setWindow(scheduled,new Date(Date.now()-10000),later);
  const {attempt:opened}=await start(pupil,scheduled);
  await setWindow(scheduled,null,new Date(Date.now()-1000));
  await assert.rejects(practiceAction('practice.answer',{id:opened.id,index:0,answer:'test'},pupil),status(409));
  await assert.rejects(start(pupil,scheduled,{attemptId:opened.id}),status(409));
  await setWindow(scheduled,null,null);
  await transaction(sql=>sql`delete from class_members where class_id=${group.id} and user_id=${pupil.id}`);
  await assert.rejects(practiceAction('practice.answer',{id:opened.id,index:0,answer:'test'},pupil),status(404));
  await action(pupil,'class.join',{code:group.code});

  for(const mode of ['score','correctness','answers','explanations']){
    const id=await issue({feedbackMode:mode,targets:[{classId:group.id,scope:'students',studentIds:[pupil.id]}]});
    await assert.rejects(start(pupils[1],id),status(404));
    const {attempt}=await start(pupil,id);assert.equal(attempt.feedbackMode,mode);
    for(const [index,item] of items.entries()){
      const feedback=await practiceAction('practice.answer',{id:attempt.id,index,answer:item.answer},pupil);
      assert.equal(feedback.correct,mode==='score'?null:true);
      assert.equal(Boolean(feedback.expected),['answers','explanations'].includes(mode));
      assert.equal(Boolean(feedback.explanation),mode==='explanations');
    }
    await practiceAction('practice.finish',{id:attempt.id},pupil);
    const {results}=await action(pupil,'report.self',{classId:group.id,assignmentId:id});
    assert.equal(results[0].score,100);assert.equal(results[0].feedbackMode,mode);
    if(mode==='score'){assert.deepEqual(results[0].answers,[]);continue;}
    assert.equal(results[0].answers[0].correct,true);
    assert.equal(Boolean(results[0].answers[0].expected),mode!=='correctness');
    assert.equal(Boolean(results[0].answers[0].explanation),mode==='explanations');
  }
}));
test('report on in-progress and completed assignments separates incorrect, skipped and unanswered after shuffling',integration,async()=>setup(async({teacher,pupils,other,group,issue,setWindow})=>{
  const [alice,bob]=pupils,id=await issue({shuffleExercises:true});
  const first=(await start(alice,id)).attempt;
  assert.notDeepEqual(first.items.map(i=>i.id),items.map(i=>i.id));
  const resumed=(await start(alice,id,{attemptId:first.id})).attempt;
  assert.deepEqual(resumed.items,first.items);
  for(const [index,item] of first.items.entries())await practiceAction('practice.answer',{id:first.id,index,answer:items.find(i=>i.id===item.id).answer},alice);
  await practiceAction('practice.finish',{id:first.id},alice);
  const second=(await start(alice,id)).attempt;
  assert.notDeepEqual(second.items.map(i=>i.id),first.items.map(i=>i.id));
  for(const [index,item] of second.items.entries()){
    const response=item.id==='extra'?{skip:true,answer:''}:{answer:item.id==='label'?'wrong town':'cups'};
    await practiceAction('practice.answer',{id:second.id,index,...response},alice);
  }
  await practiceAction('practice.finish',{id:second.id},alice);
  const third=(await start(bob,id)).attempt;
  assert.equal(third.position,0);
  await transaction(async sql=>{
    await sql`update attempts set created_at=now()-interval '10 minutes',finished_at=now()-interval '8 minutes' where id=${first.id}`;
    await sql`update attempts set created_at=now()-interval '6 minutes',finished_at=now()-interval '3 minutes' where id=${second.id}`;
  });
  const report=await action(teacher,'report.class',{classId:group.id,assignmentId:id});
  const t=report.totals;
  assert.deepEqual([t.assigned,t.started,t.completed,t.attempts,t.studentsStarted,t.studentsCompleted,t.averageSeconds],[3,2,1,2,2,1,150]);
  assert.deepEqual(t.distribution.map(x=>x.count),[1,0,0,0,1]);
  assert.deepEqual([t.pending,t.overdue,t.upcoming],[2,0,0]);
  assert.equal(report.exercises.length,3);assert.equal(report.errors.length,1);
  const label=report.exercises.find(i=>i.itemId==='label'),optional=report.exercises.find(i=>i.itemId==='extra');
  assert.deepEqual([label.correct,label.wrong,label.skipped,label.unanswered,label.percent],[1,1,0,1,50]);
  assert.deepEqual([optional.correct,optional.wrong,optional.skipped,optional.unanswered,optional.percent],[1,0,1,1,100]);
  assert.equal(report.errors[0].common,'wrong town');
  assert(report.skills.some(row=>row.name==='grammar')&&report.skills.some(row=>row.name==='reading'));
  assert.equal(report.topics[0].name,'Travel forms');assert.equal(report.topics[0].answered,5);
  assert.deepEqual(report.trend,[]);
  const personal=await action(teacher,'report.class',{classId:group.id,studentId:alice.id,assignmentId:id});
  assert.deepEqual(personal.trend.map(x=>x.score),[100,25]);
  const activeFirst=third.items[0];
  await practiceAction('practice.answer',{id:third.id,index:0,answer:items.find(i=>i.id===activeFirst.id).answer},bob);
  const partial=await action(teacher,'report.class',{classId:group.id,studentId:bob.id,assignmentId:id});
  assert.equal(partial.totals.completed,0);assert.equal(partial.totals.started,1);assert.equal(partial.totals.averageSeconds,null);
  assert.equal(partial.exercises.find(q=>q.itemId===activeFirst.id).correct,1);
  assert.equal(partial.exercises.reduce((sum,q)=>sum+q.unanswered,0),2);
  assert.equal(partial.exercises.reduce((sum,q)=>sum+q.wrong,0),0);
  const future=await issue({availableFrom:new Date(Date.now()+86400000).toISOString(),targets:[{classId:group.id,scope:'students',studentIds:[alice.id]}]});
  await setWindow(id,null,new Date(Date.now()-1000));
  const all=await action(teacher,'report.class',{classId:group.id});
  assert.deepEqual([all.totals.assigned,all.totals.completed,all.totals.pending,all.totals.overdue,all.totals.upcoming],[4,1,2,2,1]);
  assert.equal(all.assignments.find(a=>a.id===future).scheduled,true);
  assert.equal(all.students.find(s=>s.id===alice.id).pending,0);
  assert.equal(all.students.find(s=>s.id===bob.id).overdue,1);
  await assert.rejects(action(other,'report.class',{classId:group.id}),status(404));
  await assert.rejects(action(bob,'report.class',{classId:group.id}),status(403));
}));
