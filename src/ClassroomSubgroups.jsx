import React,{useState} from 'react';
import {EditPencil,Group,Plus,Trash} from 'iconoir-react';
import {api} from './api';
import {Back,ErrorNote,Header,Loading,Modal,useClassData,words} from './ClassroomCommon';

export function SubgroupRecipients({group,selected,onChange}){
  const data=useClassData('class.subgroups',{id:group.id});
  if(data.loading)return <Loading/>;
  if(data.error)return <ErrorNote retry={data.reload}>{data.error}</ErrorNote>;
  const subgroups=data.value?.subgroups||[];
  return <div>{subgroups.length?<label className="cc-field">Подгруппа<select name="subgroupId" value={selected.subgroupId||''} onChange={e=>onChange({...selected,scope:'subgroup',subgroupId:e.target.value,studentIds:[]})}>
    <option value="">Выберите подгруппу</option>{subgroups.map(s=><option key={s.id} value={s.id} disabled={!s.studentIds.length}>{s.name} · {s.studentIds.length}</option>)}</select></label>:<p className="cc-help">Создайте подгруппу в кабинете класса.</p>}</div>;
}
function SubgroupForm({entry,group,students,finish,close}){
  const [name,setName]=useState(entry?.name||''),[ids,setIds]=useState(()=>entry?.studentIds||[]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  function toggle(id){setIds(current=>current.includes(id)?current.filter(x=>x!==id):[...current,id]);}
  async function save(e){e.preventDefault();if(busy)return;setBusy(true);setError('');try{await api('class.subgroup.save',{classId:group.id,name,studentIds:ids,...(entry?{subgroupId:entry.id,version:entry.version}:{})});finish();}catch(f){setError(f.message);setBusy(false);}}
  return <Modal title={entry?'Редактировать подгруппу':'Новая подгруппа'} onClose={()=>{if(!busy)close();}}><form className="cc-stack" onSubmit={save}>
    <label className="cc-field">Название подгруппы<input required maxLength={90} value={name} onChange={e=>setName(e.target.value)}/></label>
    <fieldset className="tc-subgroup-students"><legend>Ученики</legend>{students.length?students.map(s=><label key={s.id} className="cc-checkbox"><input type="checkbox" checked={ids.includes(s.id)} onChange={()=>toggle(s.id)}/><span>{s.name||s.username}</span><small>{s.level}</small></label>):<p className="cc-help">В группе пока нет учеников.</p>}</fieldset>
    <ErrorNote>{error}</ErrorNote><div className="cc-actions"><button type="button" className="cc-btn cc-secondary" disabled={busy} onClick={close}>Отмена</button><button type="submit" className="cc-btn cc-primary" disabled={busy||!name.trim()}>Сохранить</button></div></form></Modal>;
}
export function SubgroupPage({group,go}){
  const data=useClassData('class.subgroups',{id:group.id}),roster=useClassData('class.members',{id:group.id});
  const [edit,setEdit]=useState(null),[remove,setRemove]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function erase(){if(busy)return;setBusy(true);setError('');try{await api('class.subgroup.delete',{classId:group.id,subgroupId:remove.id,version:remove.version});setRemove(null);data.reload();}catch(e){setError(e.message);}finally{setBusy(false);}}
  const students=roster.value?.students||[];
  return <div className="cc-view"><Back onClick={()=>go('classroom',{id:group.id,section:'manage'})}>В класс</Back>
    <Header title="Подгруппы" subtitle={group.name} actions={<button type="button" className="cc-btn cc-primary" disabled={roster.loading||!!roster.error} onClick={()=>setEdit({new:true})}><Plus/>Новая подгруппа</button>}/>
    {roster.error&&<ErrorNote retry={roster.reload}>{roster.error}</ErrorNote>}{data.loading?<Loading/>:data.error?<ErrorNote retry={data.reload}>{data.error}</ErrorNote>:
      data.value?.subgroups?.length?<div className="cc-list">{data.value.subgroups.map(s=><div key={s.id} className="cc-list-row tc-subgroup-row"><Group/><div className="cc-row-main"><strong>{s.name}</strong><small>{words(s.studentIds.length,'ученик','ученика','учеников')}</small></div>
        <button type="button" className="cc-icon-btn" aria-label={'Редактировать '+s.name} disabled={roster.loading||!!roster.error} onClick={()=>setEdit(s)}><EditPencil/></button><button type="button" className="cc-icon-btn" aria-label={'Удалить '+s.name} onClick={()=>{setError('');setRemove(s);}}><Trash/></button></div>)}</div>:
      <div className="cc-panel"><h2>Пока нет подгрупп</h2><p className="cc-help">Объедините учеников, чтобы назначать им работы вместе.</p></div>}
    {edit&&<SubgroupForm entry={edit.new?null:edit} group={group} students={students} close={()=>setEdit(null)} finish={()=>{setEdit(null);data.reload();}}/>}
    {remove&&<Modal title="Удалить подгруппу?" onClose={()=>{if(!busy)setRemove(null);}}><div className="cc-stack"><p>«{remove.name}». Ученики останутся в классе и сохранят полученные задания.</p><div className="cc-actions"><button type="button" className="cc-btn cc-secondary" disabled={busy} onClick={()=>setRemove(null)}>Отмена</button><button type="button" className="cc-btn tc-delete-btn" disabled={busy} onClick={erase}>Удалить подгруппу</button></div><ErrorNote>{error}</ErrorNote></div></Modal>}
  </div>;
}
