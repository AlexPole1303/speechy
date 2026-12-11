import {randomInt} from 'node:crypto';

export const feedbackModes=['score','correctness','answers','explanations'];
export function feedbackMode(mode,showAnswers=true) {
  return feedbackModes.includes(mode)?mode:(showAnswers===false?'score':'explanations');
}

export function assignmentOrder(items,shuffleExercises,previousIds=[]) {
  if(!shuffleExercises || items.length<2)return items;
  const result=[...items];
  for(let i=result.length-1;i>0;i--){
    const j=randomInt(i+1);
    [result[i],result[j]]=[result[j],result[i]];
  }
  const lastOrder=previousIds.length===result.length?previousIds:items.map(item=>item.id);
  if(result.every((item,i)=>item.id===lastOrder[i])) {
    const j=randomInt(1,result.length);
    [result[0],result[j]]=[result[j],result[0]];
  }
  return result;
}
