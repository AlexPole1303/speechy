export function itemScores(items,answers){
  let earned=0, possible=0, skipped=0;
  for(const [index,item] of items.entries()){
    if(item.required===false && answers[index]?.skipped){skipped++;continue;}
    const points=Number.isInteger(item.weight)&&item.weight>=1&&item.weight<=10?item.weight:1;
    possible+=points;if(answers[index]?.correct)earned+=points;
  }
  return {earned,possible,skipped,weighted:items.some(it=>it.weight>1 || it.required===false)};
}
