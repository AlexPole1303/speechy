// Shared by the call setup and its server-side validator. IDs are stable across languages.
export const callLevels = ['A1','A2','B1','B2','C1','C2'];
export const callTopics = [
  {id:'free',ru:'Свободный разговор',en:'Free conversation',opening:'Follow the learner’s interests and any topic changes. If they do not open, invite them to choose what to talk about.'},
  {id:'travel',ru:'Путешествия',en:'Travel',legacy:'Planning a day trip and choosing transport',opening:'You and the learner are planning a day trip. Discuss a destination, transport, or an unexpected change.'},
  {id:'food',ru:'Еда и кафе',en:'Food and cafés',legacy:'Ordering food at a café',opening:'Use a realistic café, cooking or food conversation. If the learner orders, respond as the person serving them.'},
  {id:'study',ru:'Учёба',en:'School and study',legacy:'Choosing a course at school',opening:'Have a conversation about choosing a class, learning something or a typical school day.'},
  {id:'hobbies',ru:'Увлечения',en:'Hobbies',legacy:'Trying a new hobby',opening:'Discuss an interest the learner enjoys, or work out how to try a hobby together.'},
  {id:'friends',ru:'Друзья и планы',en:'Friends and plans',legacy:'Making weekend plans with friends',opening:'Plan a get-together or weekend activity together, following the learner’s own suggestions.'},
  {id:'film',ru:'Кино и сериалы',en:'Film and TV',legacy:'Discussing a film and choosing what to watch',opening:'Discuss a film or show, personal taste, or what to watch next without assuming the learner knows particular titles.'}
];
export const callGoals = [
  {id:'fluency',ru:'Беглость',en:'Fluency',ruHint:'Говорить дольше и делать меньше пауз',enHint:'Keep speaking and find your rhythm',instruction:'Prioritise speaking time and continuity. Attend to meaning, wait through hesitation, and ask an easy follow-up. Reserve corrections for breakdowns or a request.'},
  {id:'vocabulary',ru:'Лексика',en:'Vocabulary',ruHint:'Использовать новые слова в разговоре',enHint:'Use new words in conversation',instruction:'Introduce at most one useful expression in context. Elicit its later use in a different natural turn without drilling a list.'},
  {id:'pronunciation',ru:'Произношение',en:'Pronunciation',ruHint:'Чётче произносить слова и фразы',enHint:'Make words and phrases clearer',instruction:'Listen to actual sound, stress and intelligibility. Model at most one short phrase if it helps. Never infer a sound error from text, an accent label, or a transcription mismatch. If uncertain, ask a natural clarification.'},
  {id:'grammar',ru:'Грамматика',en:'Grammar',ruHint:'Точнее строить фразы',enHint:'Make sentence patterns more accurate',instruction:'Notice a recurring grammatical pattern in what the learner actually says. Naturally recast one instance in a reply. Briefly explain only if asked.'},
  {id:'listening',ru:'Понимание на слух',en:'Listening',ruHint:'Понимать смысл, детали и уточнения',enHint:'Follow details and ask for clarification',instruction:'Give a short, meaningful detail at the selected level, then let the learner react. When asked for repetition, paraphrase or slow down slightly without supplying a written transcript.'}
];
const text = value => typeof value==='string'?value.trim().replace(/\s+/gu,' '):'';
const topicById = id => callTopics.find(topic=>topic.id===id);
export function validCallSelection(input) {
  if(!input||typeof input!=='object'||!callLevels.includes(input.level)||!callGoals.some(g=>g.id===input.goal))return null;
  const topic=input.topic;
  if(!topicById(topic)&&topic!=='custom'&&topic!=='word')return null;
  const result={topic,goal:input.goal,level:input.level};
  if(topic==='custom'||topic==='word'){
    const key=topic==='custom'?'customTopic':'word',value=text(input[key]);
    if(!value||value.length>(topic==='custom'?220:90))return null;
    result[key]=value;
  }
  return result;
}
export function topicName(selection,lang='ru') {
  if(selection?.topic==='custom')return selection.customTopic;
  if(selection?.topic==='word')return selection.word;
  return topicById(selection?.topic)?.[lang]||'';
}
export function goalName(id,lang='ru') {return callGoals.find(g=>g.id===id)?.[lang]||'';}
export function topicSeed(arg,profileLevel) {
  const route=arg&&typeof arg==='object'?arg:{};
  const query=text(route.topic||route.theme).slice(0,220),word=text(route.word).slice(0,90);
  const matched=callTopics.find(t=>[t.id,t.legacy,t.en,t.ru].some(v=>v&&v.toLowerCase()===query.toLowerCase()));
  const generatedWordTopic=Boolean(word)&&query.toLowerCase()==='using the word '+word.toLowerCase();
  return {topic:word?'word':matched?.id|| (query?'custom':route.free===true||route.free==='1'?'free':''),
    customTopic:!matched&&!generatedWordTopic?query:'',word,goal:'',level:callLevels.includes(profileLevel)?profileLevel:'A2'};
}
