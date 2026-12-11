import React,{useEffect,useState} from 'react';
import {api} from './api';
import {ArrowRight,CheckCircle,NavArrowRight,PageEdit} from 'iconoir-react';
import './teacher-recent.css';

function day(value){const date=new Date(value);return Number.isFinite(date.getTime())?new Intl.DateTimeFormat(document.documentElement.lang||'ru',{day:'numeric',month:'short'}).format(date):'';}
export function TeacherRecent({state,go}){
  const [current,setCurrent]=useState(null),teacher=state?.user?.role==='teacher';
  useEffect(()=>{if(!teacher)return;const controller=new AbortController();api('class.recent',{},{signal:controller.signal}).then(data=>{if(Array.isArray(data.recentLessons)&&Array.isArray(data.recentSubmissions)&&!controller.signal.aborted)setCurrent(data);}).catch(()=>{});return()=>controller.abort();},[teacher,state?.user?.id]);
  const lessons=current?.recentLessons||state?.recentLessons||[],submissions=current?.recentSubmissions||state?.recentSubmissions||[];
  if(state?.user?.role!=='teacher'||(!lessons.length&&!submissions.length))return null;
  return <section className="tr-recent" aria-label="Последние изменения">{lessons.length>0&&<div><div className="tr-heading"><h2>Недавние работы</h2><button type="button" onClick={()=>go('library')} aria-label="Открыть библиотеку уроков"><ArrowRight/></button></div>
    <ul>{lessons.slice(0,3).map(lesson=><li key={lesson.id}><button type="button" onClick={()=>go('editor',lesson.id)}><PageEdit/><span><strong>{lesson.title||'Без названия'}</strong><small>{lesson.level}{day(lesson.updatedAt)?' · '+day(lesson.updatedAt):''}</small></span><NavArrowRight/></button></li>)}</ul></div>}
    {submissions.length>0&&<div><div className="tr-heading"><h2>Новые сдачи</h2></div><ul>{submissions.slice(0,3).map(item=><li key={item.id}><button type="button" onClick={()=>go('reports',{id:item.classId,assignment:item.assignmentId,...(item.studentId?{student:item.studentId}:{})})}><CheckCircle/><span><strong>{item.studentName}</strong><small>{item.title}{Number.isFinite(item.score)?' · '+item.score+'%':''}</small></span><NavArrowRight/></button></li>)}</ul></div>}</section>;
}
export default TeacherRecent;
