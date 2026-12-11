import model from './model-readability.json' with { type: 'json' };

const functionWords=new Set('a an the and or so but of on in at by for to from with is are was were be been being has have had it its this that these those can could will would may might must should do does did we you i he she they there their our his her'.split(' '));
const clauseWords=new Set('because although though while whereas since unless despite whilst hence nevertheless therefore however if whether which whose whom whenever consequently moreover furthermore'.split(' '));
const suffix=/(?:tion|sion|ity|ism|ance|ence|ment|ology|isation|ization|ative|ous|ive|able|ical)$/;
const slopes=model.weights.map((weight,i)=>weight/model.scale[i]);
const intercept=-slopes.reduce((sum,value,i)=>sum+value*model.mean[i],0);
const lexicalSlopes=new Map(model.lexicon.map((word,i)=>[word,slopes[model.features.length+i]]));
const rarity=new Map(Object.entries(model.rarity));
const estimates=new Map();
export const readabilityModelId=model.id;

export function estimateTextReadability(input) {
  if(typeof input!=='string' || input.length>8000)return null;
  const text=input.normalize('NFKC').replace(/[‘’]/g,"'").trim().replace(/\s+/gu,' ').toLowerCase();
  if(estimates.has(text))return estimates.get(text);
  const tokens=text.match(/[a-z]+(?:'[a-z]+)?/g) || [];
  const n=tokens.length, allWords=(text.match(/\p{L}+(?:'\p{L}+)?/gu) || []).length;
  if(n<model.eligibleWords[0] || n>model.eligibleWords[1] || !allWords || n/allWords<.85)return null;
  const counts=new Map();
  let letters=0,vowels=0,long=0,veryLong=0,threeVowels=0,closed=0,clauses=0,nominal=0,apostrophe=0,raritySum=0,unseen=0;
  for(const token of tokens){
    const groups=Math.max(1,(token.match(/[aeiouy]+/g) || []).length);
    letters+=token.length;vowels+=groups;long+=Number(token.length>=7);veryLong+=Number(token.length>=10);
    threeVowels+=Number(groups>=3);closed+=Number(functionWords.has(token));clauses+=Number(clauseWords.has(token));
    nominal+=Number(suffix.test(token));apostrophe+=Number(token.includes("'"));
    raritySum+=rarity.get(token) ?? 8;unseen+=Number(!rarity.has(token));
    counts.set(token,(counts.get(token) || 0)+1);
  }
  const sentences=Math.max(1,(text.match(/[.!?]+(?=\s|$)/g) || []).length);
  const features=[Math.log1p(n),Math.log1p(n/sentences),letters/n,vowels/n,long/n,veryLong/n,threeVowels/n,
    closed/n,clauses/n,nominal/n,apostrophe/n,(text.match(/,/g) || []).length/n,(text.match(/[;:]/g) || []).length/n,
    (text.match(/-/g) || []).length/n,Math.log1p(counts.size)-Math.log1p(n),raritySum/n,unseen/n];
  let score=intercept+features.reduce((sum,value,i)=>sum+value*slopes[i],0);
  const lengthNorm=Math.sqrt(n);
  for(const [word,count] of counts)score+=(lexicalSlopes.get(word) || 0)*Math.min(3,count)/lengthNorm;
  const estimate=Object.freeze({score,adjustment:Math.round(45*Math.tanh((score-model.scoreCenter)/model.scoreSpread)),model:model.id});
  if(estimates.size>=2048)estimates.delete(estimates.keys().next().value);
  estimates.set(text,estimate);
  return estimate;
}

export function textAdjustedDifficulty(item,skill,authoredRating) {
  const text=skill==='reading'?item.context:skill==='listening'?item.audioText:null;
  if(!text)return authoredRating;
  const estimate=estimateTextReadability(text);
  return estimate?Math.max(200,Math.min(1200,authoredRating+estimate.adjustment)):authoredRating;
}
