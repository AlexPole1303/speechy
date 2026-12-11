import React, {useEffect,useState} from 'react';
import { ArrowRight, Book, Check, Clock, Filter, Group, NavArrowDown, NavArrowRight, WarningCircle, Xmark } from 'iconoir-react';
import { Back, dateLabel, Empty, ErrorNote, Header, LessonMark, Loading, useClassData, VERSIONS, words } from './ClassroomCommon';
import {PageLoader} from './StatusPages';

function Records({history,teacher=false}) {
  if (!history.length) return <p className="cc-subtle-empty">Завершённых попыток пока нет.</p>;
  return <div className="cc-records">{history.map(record=><details key={record.id} className="cc-record"><summary>
    <div><strong>{record.title}</strong><small>{teacher?(record.name || record.username)+' · ':''}{dateLabel(record.finishedAt,true)}
      {record.level?' · '+record.level:''}{teacher && record.adaptation && record.adaptation!=='main'?' · '+VERSIONS[record.adaptation]:''}</small></div>
    <span className="cc-pill cc-pill-mint">{record.score==null?'—':record.score+'%'}</span><NavArrowDown/></summary>
    <div className="cc-record-answers">{record.answers?.map((answer,index)=><div key={index} className={'cc-reviewed' + (answer.correct===false?' cc-reviewed-wrong':answer.correct===null?' cc-reviewed-neutral':'')}>
      {answer.correct!==null && <span className="cc-answer-status" aria-label={answer.correct?'Верно':'Ошибка'}>{answer.correct?<Check/>:<Xmark/>}</span>}
      <div data-copy="exercise">{answer.context && <small>{answer.context}</small>}<strong>{answer.prompt}</strong>
        <p><span data-copy="ui">Ответ ученика — </span>{answer.answer?<span data-copy="own">{answer.answer}</span>:<span data-copy="ui">Пропущено</span>}</p>
        {!answer.correct && answer.expected && <p><span data-copy="ui">Правильный ответ — </span><b>{answer.expected}</b></p>}
        {answer.explanation && <p className="cc-help">{answer.explanation}</p>}</div></div>)}
      {!teacher && !record.reveal && <p className="cc-help">Преподаватель выбрал показ общего балла.</p>}</div>
  </details>)}</div>;
}
export function SelfResults({classId,assignmentId}) {
  const request=useClassData('report.self',{classId,...(assignmentId?{assignmentId}:{})});
  if (request.loading) return <Loading/>;
  if (request.error) return <ErrorNote retry={request.reload}>{request.error}</ErrorNote>;
  const records=(request.value?.results || []).filter(r=>!assignmentId || r.assignmentId===assignmentId);
  return records.length?<Records history={records}/>:<Empty image="word" title="Результатов пока нет">Здесь появятся ваши ответы после сдачи работы.</Empty>;
}
function Metric({label,value,progress,empty,href}) {
  return <a className="cc-metric" href={href}><span className="cr-metric-label">{label}<NavArrowRight aria-hidden="true"/></span><strong>{value}</strong>
    {progress==null?<small>{empty}</small>:<span className="cc-track" aria-hidden="true"><i style={{transform:'scaleX('+progress/100+')'}}/></span>}</a>;
}
const skillNames={reading:'Чтение',writing:'Письмо',grammar:'Грамматика',vocab:'Лексика',listening:'Аудирование',pronunciation:'Произношение',conversation:'Разговор',puzzle:'Порядок слов'};
function duration(seconds) {
  if(seconds==null)return '—';
  if(seconds<60)return seconds+' с';
  const minutes=Math.floor(seconds/60);
  return minutes<60?minutes+' мин '+(seconds%60)+' с':Math.floor(minutes/60)+' ч '+(minutes%60)+' мин';
}
function Outcomes({title,groups,labels={}}) {
  return <section className="cc-panel"><div className="cc-section-title"><h2>{title}</h2></div>
    {!groups.length?<p className="cc-help">Пока нет начатых попыток.</p>:<div className="cc-stage-list">{groups.map(row=>
      <div key={row.name}><span><strong>{labels[row.name]||row.name}</strong><small>Верных ответов {row.correct} из {row.answered}</small></span>
        <span className="cc-pill cc-pill-quiet">{row.percent==null?'—':row.percent+'%'}</span></div>)}</div>}</section>;
}
function Performance({report}) {
  const count=report.totals.distribution.reduce((sum,b)=>sum+b.count,0);
  return <div className="cc-stack"><section className="cc-panel"><div className="cc-section-title"><h2>Распределение результатов</h2></div>
    {count?<div className="cc-stage-list">{report.totals.distribution.map(b=><div key={b.min}><strong>{b.min===b.max?b.min:b.min+'–'+b.max}%</strong>
      <progress value={b.count} max={count} aria-label={'Попыток с результатом от '+b.min+' до '+b.max+' процентов'}/><span>{b.count}</span></div>)}</div>
      :<p className="cc-help">Пока нет сданных попыток с числовым результатом.</p>}</section>
    <Outcomes title="Результаты по навыкам" groups={report.skills || []} labels={skillNames}/>
    <Outcomes title="Результаты по темам и работам" groups={report.topics || []}/></div>;
}
function ExerciseOutcomes({items}) {
  if(!items.length)return <Empty image="detective" title="По упражнениям ещё нет данных">Статистика появится, когда ученик откроет назначенную работу.</Empty>;
  return <section><div className="cc-list">{items.map(row=><article className="cc-mistake" key={row.assignmentId+'-'+row.adaptation+'-'+row.itemId}><div>
      <small>{row.title}{row.adaptation&&row.adaptation!=='main'?' · '+(VERSIONS[row.adaptation]||row.adaptation):''} · {skillNames[row.skill]||row.skill}</small>
      <h3>{row.prompt}</h3><p>Верно {row.correct} · Ошибок {row.wrong} · Пропущено {row.skipped} · Ещё без ответа {row.unanswered}</p>
      <strong>{row.percent==null?'Проверенных ответов пока нет':row.percent+'% верных ответов'}</strong></div></article>)}</div></section>;
}
function StudentTrend({trend}) {
  if(!trend?.length)return null;
  const graded=trend.filter(entry=>Number.isFinite(entry.score));
  const change=graded.length>1?graded.at(-1).score-graded[0].score:null;
  return <section className="cc-panel"><div className="cc-section-title"><h2>Динамика ученика</h2></div>
    {change!=null&&<p className="cc-help">За период · {change>0?'+':''}{change} п. п.</p>}
    <div className="cc-stage-list">{trend.map(entry=><div key={entry.id}><span><strong>{entry.title}</strong><small>{dateLabel(entry.finishedAt,true)}</small></span><b>{entry.score==null?'—':entry.score+'%'}</b></div>)}</div></section>;
}
function pendingCount(row) {
  return row.pending ?? Math.max(0,row.assigned-row.completed-(row.upcoming || 0));
}
const reportTitles={
  overview:'Статистика', students:'Ученики', works:'Работы класса', performance:'Успеваемость',
  errors:'Что повторить', exercises:'Ответы по упражнениям', history:'История попыток'
};

function reportUrl(id,view,filters={}) {
  if(view==='overview')return '#/reports/'+encodeURIComponent(id);
  const params=new URLSearchParams({id,view});
  for(const name of ['student','assignment','pending'])if(filters[name])params.set(name,filters[name]);
  return '#/reports?'+params;
}
function ReportRow({href,icon:Icon,label,children}) {
  return <a className="cr-insight" href={href}><Icon aria-hidden="true"/>
    <span><strong>{label}</strong>{children&&<small>{children}</small>}</span><NavArrowRight aria-hidden="true"/></a>;
}
function ReportOverview({report,id}) {
  const {totals,errors,students}=report;
  const available=totals.assigned-(totals.upcoming || 0);
  const waiting=students.filter(s=>pendingCount(s)>0).length;
  return <section className="cr-summary" aria-label="Сводка по выбранным работам">
    <div className="cc-metrics">
      <Metric href={reportUrl(id,'works')} label="Сдано работ" value={available?<>{available-pendingCount(totals)}<span className="cr-denominator"> из {available}</span></>:'—'}
        progress={available?100*(available-pendingCount(totals))/available:null} empty="Пока нет работ"/>
      <Metric href={reportUrl(id,'performance')} label="Средний балл" value={totals.average==null?'—':totals.average+'%'}
        progress={totals.average} empty="Пока нет оценок"/>
    </div>
    <div className="cr-menu">
      <ReportRow href={reportUrl(id,'students')} icon={Group} label="Ученики">{waiting?<>{'Ещё не сдали'} · {waiting}</>:words(students.length,'ученик','ученика','учеников')}</ReportRow>
      <ReportRow href={reportUrl(id,'errors')} icon={Book} label="Что повторить">{errors[0]?errors[0].prompt:
        report.exercises.some(row=>row.correct+row.wrong>0)?'Все проверенные ответы верны.':'Пока нет ответов.'}</ReportRow>
      <ReportRow href={reportUrl(id,'history')} icon={Clock} label="История попыток">{words(totals.attempts,'попытка','попытки','попыток')}</ReportRow>
    </div>
  </section>;
}
function ReportFilters({options,filters,view,onChange}) {
  const choices=[['assignment','Работа','Все работы',options.assignments],['student','Ученик','Все ученики',options.students]]
    .filter(([name])=>!(name==='student'&&view==='students')&&!(name==='assignment'&&view==='works'));
  const selected=choices.map(([name,_label,_all,items])=>items.find(row=>row.id===filters[name])).filter(Boolean);
  return <details className="cr-filters"><summary><Filter aria-hidden="true"/><span>Фильтры</span>
    {selected.length>0&&<small>{selected.map(row=>row.title || row.name || row.username).join(' · ')}</small>}<NavArrowDown aria-hidden="true"/></summary>
    <div className="cc-report-filters">{choices.map(([name,label,all,items])=><label key={name} className="cc-field">{label}
      <span className="cr-select"><select aria-label={label} value={filters[name] || ''} onChange={event=>onChange(name,event.target.value)}>
        <option value="">{all}</option>{items.map(row=><option key={row.id} value={row.id}>{row.title || row.name || row.username}</option>)}</select><NavArrowDown aria-hidden="true"/></span></label>)}</div>
  </details>;
}
function SubmissionToggle({id,view,filters}) {
  return <nav className="cr-filter-strip" aria-label="Состояние сдачи">
    {[['',view==='students'?'Все ученики':'Все работы'],['1',view==='students'?'Ещё не сдали':'Без сдачи']].map(([value,label])=>
      <a key={value} aria-current={(filters.pending || '')===value?'page':undefined} href={reportUrl(id,view,{...filters,pending:value})}>{label}</a>)}</nav>;
}
function StudentList({id,report,filters,go}) {
  const pending=filters.pending==='1';
  const students=pending?report.students.filter(s=>pendingCount(s)>0).sort((a,b)=>(b.overdue||0)-(a.overdue||0)||pendingCount(b)-pendingCount(a)):report.students;
  if(!report.students.length)return <Empty title="В группе пока нет учеников" action={<button type="button" className="cc-link" onClick={()=>go('classroom',id)}>Открыть группу<ArrowRight/></button>}>Пригласите ученика по ссылке или коду группы.</Empty>;
  return <><SubmissionToggle id={id} view="students" filters={filters}/>
    {students.length?<div className="cc-list">{students.map(s=><a className="cc-list-row" key={s.id}
      href={reportUrl(id,pending?'works':'history',{...filters,student:s.id})}><span className="cc-avatar">{(s.name || s.username).slice(0,1).toUpperCase()}</span>
      <span className="cc-row-main"><strong>{s.name || s.username}</strong><small>{pending?
        <>Без сдачи {pendingCount(s)}{s.overdue>0?<>{' · Просрочено '}{s.overdue}</>:null}</>:
        <>Сдано {s.completed} из {s.assigned}</>}</small></span>
      <span className="cc-pill cc-pill-quiet">{s.average!=null?s.average+'%':'—'}</span><NavArrowRight className="cc-row-arrow" aria-hidden="true"/></a>)}</div>:
      <p className="cc-subtle-empty">У всех выбранных учеников работы сданы.</p>}</>;
}
function AssignmentList({id,report,filters,go}) {
  const pending=filters.pending==='1';
  const items=pending?report.assignments.filter(a=>pendingCount(a)>0):report.assignments;
  if(!report.assignments.length)return <Empty title="Работ пока нет" action={<button type="button" className="cc-link" onClick={()=>go('editor')}>Создать работу<ArrowRight/></button>}>После назначения здесь появится статистика по работам.</Empty>;
  return <><SubmissionToggle id={id} view="works" filters={filters}/>
    {items.length?<div className="cc-list">{items.map(a=><a className="cc-list-row" key={a.id}
      href={reportUrl(id,'exercises',{student:filters.student,assignment:a.id})}><LessonMark/><span className="cc-row-main"><strong>{a.title}</strong>
      <small>{a.level} · {a.scheduled?'Откроется '+dateLabel(a.availableFrom,true):<>Сдано {a.completed} из {a.assigned}</>}</small></span>
      <span className="cc-pill cc-pill-quiet">{a.average!=null?a.average+'%':'—'}</span><NavArrowRight className="cc-row-arrow" aria-hidden="true"/></a>)}</div>:
      <p className="cc-subtle-empty">У всех выбранных учеников работы сданы.</p>}</>;
}
function Mistakes({id,report,filters}) {
  const {errors,totals}=report;
  return <><ReportRow href={reportUrl(id,'exercises',filters)} icon={Book} label="Все упражнения"/>
    {errors.length?<div className="cc-list">{errors.map(e=><article className="cc-mistake" key={e.assignmentId+(e.adaptation || '')+e.itemId}>
      <div><small>{e.title} · {words(e.wrong,'ошибка','ошибки','ошибок')} из {e.total} ответов</small><h3>{e.prompt}</h3>
        {e.adaptation&&e.adaptation!=='main'&&<small>{VERSIONS[e.adaptation]} · {e.level}</small>}
        {e.common&&<p>Частый ответ — <strong>{e.common}</strong></p>}</div></article>)}</div>:
      <Empty image={totals.completed?'win':'detective'} title={totals.completed?'Ошибок в этих попытках нет':'Пока нет ответов для анализа'}>
        {totals.completed?'Все проверенные ответы по выбранным условиям верны.':'Здесь появятся вопросы с неверными ответами в начатых попытках.'}</Empty>}</>;
}
function AttemptHistory({report,student}) {
  const {totals}=report;
  return <><details className="cr-details"><summary>Попытки и время<NavArrowDown aria-hidden="true"/></summary><dl>
    <div><dt>Завершённых попыток</dt><dd>{totals.attempts}</dd></div>
    <div><dt>Среднее время до сдачи</dt><dd>{duration(totals.averageSeconds)}</dd></div>
    <div><dt>Работ начато</dt><dd>{totals.started} из {totals.assigned}</dd></div>
    <div><dt>Учеников приступили</dt><dd>{totals.studentsStarted}</dd></div>
    <div><dt>Учеников сдали хотя бы одну работу</dt><dd>{totals.studentsCompleted}</dd></div>
    {totals.upcoming>0&&<div><dt>Назначено на будущее</dt><dd>{totals.upcoming}</dd></div>}
  </dl></details>{student&&<StudentTrend trend={report.trend}/>}<Records history={report.history} teacher/></>;
}
function TeacherData({id,view,filters,go}) {
  const params={classId:id};
  if(filters.student)params.studentId=filters.student;
  if(filters.assignment)params.assignmentId=filters.assignment;
  const data=useClassData('report.class',params);
  const [lastOptions,setLastOptions]=useState(null);
  useEffect(()=>{if(data.value)setLastOptions(data.value.filters);},[data.value]);
  if(data.error)return <ErrorNote retry={data.reload}>{data.error}</ErrorNote>;
  const report=data.value;
  if(view==='overview')return report?<ReportOverview id={id} report={report}/>:<PageLoader label="Загружаем статистику…"/>;
  const options=report?.filters || lastOptions;
  if(!options)return <PageLoader label="Загружаем статистику…"/>;
  function changeFilter(name,value) {
    go('reports',{id,view,student:filters.student,assignment:filters.assignment,pending:filters.pending,[name]:value || undefined});
  }
  return <section className="cr-page" aria-label={reportTitles[view]}>
    <ReportFilters key={view} view={view} filters={filters} options={options} onChange={changeFilter}/>
    {data.loading?<PageLoader label="Загружаем статистику…"/>:<div className="cr-results">
      {view==='students'&&<StudentList id={id} report={report} filters={filters} go={go}/>}
      {view==='works'&&<AssignmentList id={id} report={report} filters={filters} go={go}/>}
      {view==='performance'&&<Performance report={report}/>}
      {view==='errors'&&<Mistakes id={id} report={report} filters={filters}/>}
      {view==='exercises'&&<ExerciseOutcomes items={report.exercises}/>}
      {view==='history'&&<AttemptHistory report={report} student={filters.student}/>}
    </div>}</section>;
}
export default function ClassroomReports({arg,state,go}) {
  const groups=state.classes || [];
  const groupId=(typeof arg==='string'?arg:arg?.id) || groups[0]?.id;
  const group=groups.find(c=>c.id===groupId);
  const teacher=state.user.role==='teacher';
  const filters=typeof arg==='object'&&arg?arg:{};
  const requested=filters.view || (filters.student?'history':filters.assignment?'exercises':'overview');
  const view=teacher&&Object.hasOwn(reportTitles,requested)?requested:'overview';
  const detail=view!=='overview';
  function back(){
    if(!detail){go('classroom',group?.id);return;}
    const previous=history.state?.speechyPrevious;
    if(previous&&new URL(previous,location.href).origin===location.origin&&/^#\/reports(?:[/?]|$)/.test(new URL(previous,location.href).hash)){
      history.back();return;
    }
    go('reports',groupId);
  }
  return <div className="cc-view cr-view"><Back onClick={back}>{detail?'Назад':group?'К группе':'К группам'}</Back>
    <Header title={teacher?reportTitles[view]:'Мои результаты'} subtitle={group?.name} actions={!detail&&groups.length>1&&
      <label className="cc-field cc-inline-select"><span className="cc-visually-hidden">Группа</span><span className="cr-select"><select aria-label="Группа" value={groupId}
        onChange={e=>go('reports',e.target.value)}>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select><NavArrowDown aria-hidden="true"/></span></label>}/>
    {!groupId?<Empty image="detective" title="Здесь появятся результаты" action={<button type="button" className="cc-btn cc-primary" onClick={()=>go('classroom')}>Мои группы<ArrowRight/></button>}>
      {teacher?'Создайте группу и назначьте ученикам первую работу.':'Вступите в группу преподавателя и выполните задание.'}</Empty>:
      teacher?<TeacherData key={groupId} id={groupId} view={view} filters={filters} go={go}/>:<SelfResults classId={groupId}/>}
  </div>;
}

