// Real generation with an isolated teacher, class and learner. Only this run's accounts are removed.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {transaction} from '../server/db.js';
import {generateLesson} from '../server/ai.js';
import {classroomAction,assignmentForPractice} from '../server/classroom.js';
import {fail} from '../server/db.js';

const teacher={id:randomUUID(),role:'teacher',level:'B1'},pupil={id:randomUUID(),role:'student',level:'A1'},classId=randomUUID();
const run=(action,data,user=teacher)=>transaction(sql=>classroomAction(action,data,{sql,user,fail}));
try{
  await transaction(async sql=>{
    for(const u of [teacher,pupil])await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${u.id},${'curriculum_qa_'+u.id},'QA',${u.role},${u.level},'test','test')`;
    await sql`insert into learning_classes(id,owner_id,name,code) values(${classId},${teacher.id},'QA',${randomUUID().slice(0,7)})`;
    await sql`insert into class_members(class_id,user_id) values(${classId},${pupil.id})`;
    await sql`insert into skill_ratings(user_id,skill,rating,observations) values(${pupil.id},'reading',210,8)`;
  });
  const count=Number(process.argv[2]||4);
  const control={workflow:'teacher-lesson',sourceMode:'scratch',topic:'Buying a train ticket and finding the platform',vocabulary:['ticket','platform'],level:'B1',count,difficulty:'harder',studentId:pupil.id,classId};
  const created=await generateLesson(teacher,control);
  assert.equal(created.items.length,count);assert.equal(created.review.semanticChecks,count);
  assert.equal(created.plan.teaching.learner.skills[0].skill,'reading');
  const used=JSON.stringify(created.items).toLowerCase();
  assert(control.vocabulary.every(w=>used.includes(w)));
  for(const key of ['support','challenge']){assert.equal(created.variants[key].items.length,count);assert(created.variants[key].items.some((item,i)=>item.type!==created.items[i].type||item.prompt!==created.items[i].prompt||item.hint!==created.items[i].hint));}
  const {lesson}=await run('lesson.save',{...created,skill:'reading',level:'B1',clientDraftId:randomUUID()});
  const result=await run('assignment.publish',{lessonId:lesson.id,version:lesson.version,targets:[{classId,scope:'class'}],publishToken:randomUUID(),maxAttempts:2,showAnswers:true});
  const [assignment]=await transaction(sql=>sql`select id from lesson_assignments where owner_id=${teacher.id} and lesson_id=${lesson.id}`);
  assert(assignment);
  const view=await transaction(sql=>assignmentForPractice(sql,pupil,assignment.id));
  assert.equal(view.adaptation,'support');assert.equal(view.items.length,count);
  console.log(JSON.stringify({exercises:count,checked:created.review.semanticChecks,requestedWords:control.vocabulary,selectedVariant:view.adaptation,level:view.level,published:!!result}));
}finally{await transaction(sql=>sql`delete from accounts where id=any(${[teacher.id,pupil.id]}::uuid[])`);}

