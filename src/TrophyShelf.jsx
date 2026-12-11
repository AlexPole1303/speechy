import React from 'react';
import {NavArrowRight} from 'iconoir-react';
import {uiText} from './locale';
import './trophies.css';

export function trophyTitle(badge) {
  return badge.path==='level'?uiText('Кубок')+' '+badge.level:uiText(badge.title || '');
}
export function TrophyArt({badge,muted=false}) {
  const asset=badge.path==='level'?'level-'+badge.level:badge.path;
  return <img className={'sp-trophy-art'+(muted?' sp-trophy-locked':'')} src={'/trophies/'+asset+'.webp'} width="64" height="64" alt="" draggable="false" loading="lazy"/>;
}
export function earnedDate(value,zone) {
  if(!value)return '';
  return new Intl.DateTimeFormat(document.documentElement.lang,{day:'numeric',month:'short',year:'numeric',timeZone:zone || undefined}).format(new Date(value));
}
export default function TrophyShelf({rewards,user}) {
  if(!rewards?.badges?.length)return null;
  const earned=rewards.badges.filter(b=>b.earned).sort((a,b)=>Date.parse(b.earnedAt)-Date.parse(a.earnedAt));
  const currentLevel=rewards.badges.find(b=>b.level===user.level && b.path==='level');
  const next=earned.length?earned.slice(0,3):['practice','streak','level'].map(path=>path==='level'?currentLevel:rewards.badges.find(b=>b.path===path)).filter(Boolean);
  return <section className="sp-trophy-shelf" aria-label="Мои награды">
    <div className="sp-trophy-head"><h2>Мои награды</h2><a href="#/rewards/all">Все награды<NavArrowRight aria-hidden="true"/></a></div>
    <div className="sp-trophy-tiles">{next.map(b=><a key={b.id} href={b.earned?'#/celebration/'+b.id:'#/rewards/'+b.path} className="sp-trophy-tile">
      <TrophyArt badge={b} muted={!b.earned}/><span><strong>{trophyTitle(b)}</strong><small>{b.earned?earnedDate(b.earnedAt,user.timezone):b.path==='level'?'Тест на уровень':b.progress+' / '+b.target}</small></span></a>)}</div>
    {currentLevel&&<a className="sp-class-strip sp-level-cups" href="#/rewards/level"><span>Кубки за английский</span><NavArrowRight aria-hidden="true"/></a>}
  </section>;
}
