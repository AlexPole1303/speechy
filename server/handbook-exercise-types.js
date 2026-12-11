// Canonical items stay server-side; the practice API shuffles options and removes scoring keys.
export function choice(prompt,context,options,explanation) {
  return {type:'choice',prompt,context,options,answer:options[0],explanation};
}
export function listen(prompt,audioText,options,explanation) {
  return {type:'listening',prompt,audioText,options,answer:options[0],explanation};
}
export function gap(prompt,context,answer,explanation,alternatives=[]) {
  return {type:'gap',prompt,context,answer,alternatives,explanation};
}
export function order(prompt,context,options,explanation,alternatives=[]) {
  return {type:'order',prompt,context,options,answer:options.join(' '),alternatives,explanation};
}
export function match(prompt,pairs,explanation) {
  return {type:'match',prompt,pairs,answer:JSON.stringify(pairs.map(pair=>pair[1])),explanation};
}
export function repeat(prompt,audioText,focusWord,explanation) {
  return {type:'pronunciation',prompt,audioText,focusWord,answer:audioText,explanation};
}
