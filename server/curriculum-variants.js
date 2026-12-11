import {writingGoal, writingInstruction} from './writing-briefs.js';
import { textAdjustedDifficulty } from './model-readability.js';
import { themePatterns, actionsFor, eligibility, intention, actionStatus, pairedNotes } from './curriculum-theme-patterns.js';
import { topicWordFacts } from './curriculum-theme-words.js';
import { caseItems } from './curriculum-cases.js';
import { extraCaseItems } from './curriculum-case-extensions.js';

// Versioned coordinates keep past attempts and the review queue tied to the same material.
export const baseRatings = {A1:200, A2:400, B1:600, B2:800, C1:1000, C2:1200};
const bands = Object.keys(baseRatings);
const range = n => Array.from({length:n}, (_, i) => i);
const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
const within = (value, min, max) => Math.min(max, Math.max(min, value));

// base / third person / past / past participle / present participle / object
const everydayVerbs = [
  ['buy','buys','bought','bought','buying','some bread'], ['read','reads','read','read','reading','the map'],
  ['make','makes','made','made','making','lunch'], ['open','opens','opened','opened','opening','the door'],
  ['wash','washes','washed','washed','washing','the cups'], ['pack','packs','packed','packed','packing','a bag'],
  ['bring','brings','brought','brought','bringing','some water'], ['draw','draws','drew','drawn','drawing','a picture'],
  ['write','writes','wrote','written','writing','a note'], ['send','sends','sent','sent','sending','a card'],
  ['cook','cooks','cooked','cooked','cooking','the rice'], ['check','checks','checked','checked','checking','the time'],
];
const projectVerbs = [
  ['return','returns','returned','returned','returning','the borrowed equipment'], ['repair','repairs','repaired','repaired','repairing','the old radio'],
  ['bring','brings','brought','brought','bringing','the spare cables'], ['write','writes','wrote','written','writing','the meeting notes'],
  ['choose','chooses','chose','chosen','choosing','a suitable date'], ['build','builds','built','built','building','a working model'],
  ['send','sends','sent','sent','sending','the invitations'], ['draw','draws','drew','drawn','drawing','an alternative route'],
  ['collect','collects','collected','collected','collecting','the signed forms'], ['check','checks','checked','checked','checking','the final list'],
  ['print','prints','printed','printed','printing','the programme'], ['arrange','arranges','arranged','arranged','arranging','the seats'],
];
const editorialVerbs = [
  ['qualify','qualifies','qualified','qualified','qualifying','the central claim'], ['revise','revises','revised','revised','revising','the provisional estimate'],
  ['substantiate','substantiates','substantiated','substantiated','substantiating','the allegation'], ['reconcile','reconciles','reconciled','reconciled','reconciling','the two accounts'],
  ['withdraw','withdraws','withdrew','withdrawn','withdrawing','the original objection'], ['set','sets','set','set','setting','a narrower remit'],
  ['challenge','challenges','challenged','challenged','challenging','the underlying premise'], ['retain','retains','retained','retained','retaining','the earlier wording'],
  ['draw','draws','drew','drawn','drawing','a qualified conclusion'], ['write','writes','wrote','written','writing','a dissenting opinion'],
  ['outline','outlines','outlined','outlined','outlining','a competing interpretation'], ['reassess','reassesses','reassessed','reassessed','reassessing','the significance of the omission'],
];
// Number affects agreement. Pronouns are explicit where a transformation needs them.
const easyPeople = [['my sister','she',false],['my brother','he',false],['our friends','they',true],['my parents','they',true]];
const projectPeople = [['our coordinator','they',false],['the workshop leader','they',false],['both volunteers','they',true],['the local guides','they',true]];
const seniorPeople = [['the reviewer','they',false],['the editor','they',false],['the trustees','they',true],['the researchers','they',true]];
const times = [
  ['every Monday','last Monday','next Monday','before lunch','Monday','the next Monday'],
  ['every Friday','last Friday','next Friday','after breakfast','Friday','the next Friday'],
  ['every weekend','last weekend','next weekend','before the break','the weekend','the following weekend'],
  ['every Tuesday','last Tuesday','next Tuesday','after the meeting','Tuesday','the next Tuesday'],
];
const conditions = [
  ['the request arrived','the request had arrived','the request','первая просьба'],
  ['the schedule was confirmed','the schedule had been confirmed','the schedule','подтверждение расписания'],
  ['permission was granted','permission had been granted','permission','получение разрешения'],
  ['the instructions arrived','the instructions had arrived','the instructions','получение указаний'],
];

function choose(context, answer, wrong, explanation, prompt = 'Выберите грамматически подходящий вариант.') {
  const options = [...new Set([answer, ...wrong])];
  return {type:'choice', prompt, context, options, answer, explanation};
}
function written(context, prompt, answer, explanation, alternatives = []) {
  return {type:'gap', prompt, context, answer, explanation, alternatives};
}
function grammar(level, pattern, verb, person, occasion) {
  const [base, third, past, participle, ing, object] = verb;
  const [actor, pronoun, plural] = person, name=cap(actor);
  const [usually, before, future, moment] = times[occasion];
  const [condition, previous] = conditions[occasion];
  const be=plural?'are':'is', was=plural?'were':'was', have=plural?'have':'has', does=plural?'do':'does';
  if(level==='A1') {
    if(pattern===0) return choose(name+' ___ '+object+' '+usually+'.',plural?base:third,[plural?third:base,ing,'to '+base],'Регулярное действие требует Present Simple. Подлежащее '+actor+' определяет форму глагола.');
    if(pattern===1) return choose('___ '+actor+' '+base+' '+object+' '+usually+'?',cap(does),[plural?'Does':'Do','Are doing','Is doing'],'Вопрос о привычке начинается с do или does в зависимости от подлежащего.');
    return choose('Look! '+name+' ___ '+object+' right now, '+moment+'.',be+' '+ing,[be+' '+base,(plural?'is':'are')+' '+ing,'to '+base],'Действие происходит сейчас. Нужна согласованная форма be и глагол с -ing.');
  }
  if(level==='A2') {
    if(pattern===0) return choose(name+' ___ '+object+' '+before+'.',past,[ing,'to '+base,'will '+base],'Обстоятельство '+before+' задаёт завершённое прошлое. Нужна форма Past Simple.');
    if(pattern===1) return choose('Did '+actor+' ___ '+object+' '+before+'?',base,[third,ing,'to '+base],'После did перед смысловым глаголом употребляется начальная форма без to.');
    return choose(name+' '+be+' going ___ '+object+' '+future+'.','to '+base,[ing,'to '+ing,third],'Для намерения используем be going to и начальную форму глагола.');
  }
  if(level==='B1') {
    if(pattern===0) return choose(name+' ___ '+object+' when the lights went out '+before+'.',was+' '+ing,[be+' '+ing,'will be '+ing,'had to be '+participle],'Длительное действие на фоне события в прошлом выражается Past Continuous.');
    if(pattern===1) return choose('If '+actor+' '+(plural?base:third)+' '+object+' '+future+', the group ___ the next stage.','will start',['would have started','started yesterday','starting'],'Реальное будущее условие допускает will в главной части.');
    return choose(name+' promised ___ '+object+' '+future+'.','to '+base,[ing,third,'to '+ing],'После promise действие оформляется инфинитивом с to.');
  }
  if(level==='B2') {
    if(pattern===0) return choose('If '+previous+' earlier, '+actor+' ___ '+object+' yesterday.','would have '+participle,['will '+base,'would have '+ing,'would '+past+' yesterday'],'Условие и результат относятся к несостоявшемуся прошлому. Нужна форма would have + причастие.');
    if(pattern===1) return choose('By the time '+condition+', '+actor+' ___ '+object+'.','had already '+participle,['are already '+ing,'will already '+base,'already to '+base],'Действие было завершено до другого события в прошлом. Это Past Perfect.');
    return choose('The minutes confirm that '+actor+' denied ___ '+object+' '+before+'.',ing,['to '+base,'to have '+participle,third],'Deny сочетается с формой на -ing.');
  }
  if(level==='C1') {
    if(pattern===0) return choose('Only after '+condition+' ___ '+object+'.','did '+actor+' '+base,[actor+' '+past,'did '+actor+' '+third,actor+' did '+ing],'После вынесенного only after инверсия происходит в главной части.');
    if(pattern===1) return choose('The committee insisted that '+actor+' ___ '+object+' '+moment+'.',base,['to '+base,'be '+base,'were '+participle],'После insist that в требовании допустима базовая сослагательная форма.');
    return choose('Had '+actor+' failed to '+base+' '+object+' '+before+', the discrepancy ___ unnoticed.','would have gone',['would have went','will have gone yesterday','had going'],'Инвертированное условие о прошлом требует would have gone в описании результата.');
  }
  if(pattern===0) return choose('Not once, even after '+condition+', ___ '+object+'.','did '+actor+' '+base,[actor+' '+past,'was '+actor+' '+base,'did '+actor+' '+third],'Начальное отрицательное обстоятельство требует инверсии. Прошедшее время выражает did.');
  if(pattern===1) return choose('The chair queried whether '+actor+' might already ___ '+object+' '+moment+'.','have '+participle,['had '+participle,'to have '+participle,'having '+participle],'Эпистемическое might с перфектным инфинитивом относится к возможному завершённому действию.');
  return choose('If '+actor+' did '+base+' '+object+' '+before+', as one witness suggests, '+pronoun+' ___ an exception to the usual procedure.','must have made',['must have making','must had made','must to have made'],'Must have made выражает вывод о прошлом, условный по отношению к свидетельству.');
}

function controlledWriting(level, pattern, verb, person, occasion) {
  const [base,third,past,part,ing,obj] = verb, [actor,pronoun,plural] = person;
  const name=cap(actor), [usually,before,future,moment]=times[occasion], [condition,previous]=conditions[occasion];
  if(level==='A1') {
    if(!pattern) return written(name+' '+(plural?base:third)+' '+obj+' '+usually+'.','Сделайте предложение отрицательным. Сохраните обстоятельство в конце.',name+' '+(plural?'do':'does')+' not '+base+' '+obj+' '+usually,'После do not или does not смысловой глагол возвращается к начальной форме.');
    return written(name+' '+(plural?'are':'is')+' '+ing+' '+obj+' '+moment+'.','Задайте общий вопрос. Сохраните обстоятельство в конце.',(plural?'Are':'Is')+' '+actor+' '+ing+' '+obj+' '+moment,'В вопросе с Present Continuous форму be переносим перед подлежащим.');
  }
  if(level==='A2') {
    if(!pattern) return written(name+' '+past+' '+obj+' '+before+'.','Сделайте общий вопрос, начав с Did. Сохраните остальные слова.', 'Did '+actor+' '+base+' '+obj+' '+before,'В вопросе прошедшее время выражает did, а смысловой глагол стоит в начальной форме.');
    return written(name+' '+(plural?base:third)+' '+obj+' '+usually+'.','Перенесите действие в прошлое. Замените '+usually+' на '+before+'.',name+' '+past+' '+obj+' '+before,'Для завершённого действия используем Past Simple.');
  }
  if(level==='B1') {
    if(!pattern) return written(cap(actor)+' said, “'+(plural?'We':'I')+' can '+base+' '+obj+' '+moment+'.”','Передайте слова косвенно. Начните с '+name+' said. Используйте '+pronoun+' и сдвиньте can в прошлое.',name+' said '+pronoun+' could '+base+' '+obj+' '+moment,'При согласовании времён can превращается в could. That можно опустить.',[name+' said that '+pronoun+' could '+base+' '+obj+' '+moment]);
    return written(name+' '+past+' '+obj+' '+before+'. This was possible.','Перефразируйте первое предложение с managed to. Сохраните указание времени.',name+' managed to '+base+' '+obj+' '+before,'После managed to действие выражается начальной формой.');
  }
  if(level==='B2') {
    if(!pattern) return written(name+' '+past+' '+obj+' only after '+condition+'.','Начните с Not until. Используйте инверсию и сохраните остальные знаменательные слова.','Not until '+condition+' did '+actor+' '+base+' '+obj,'После начального Not until в главной части нужны did и начальная форма глагола.');
    return written(name+' did not '+base+' '+obj+' '+before+'. This was a mistake.','Постройте одно предложение с should have. Сохраните обстоятельство времени.',name+' should have '+part+' '+obj+' '+before,'Should have + причастие выражает ретроспективный совет или сожаление.');
  }
  if(level==='C1') {
    if(!pattern) return written('If '+previous+', '+actor+' would have '+part+' '+obj+'.','Уберите if, начните с Had и сохраните остальную лексику.','Had '+previous.replace(' had been ',' been ').replace(' had ',' ')+', '+actor+' would have '+part+' '+obj,'В формальном условном предложении о прошлом had выносится перед подлежащим.');
    return written(name+' '+past+' '+obj+' only after '+condition+'.','Перестройте фразу с Only after в начале. Сохраните смысл и лексику.','Only after '+condition+' did '+actor+' '+base+' '+obj,'Вынесенное ограничение запускает инверсию в главной части.');
  }
  if(!pattern) return written('Although '+actor+' may have '+part+' '+obj+' '+moment+', the objection still stands.','Уберите Although. Начните с '+name+' may well have и соедините части союзом but.',name+' may well have '+part+' '+obj+' '+moment+' but the objection still stands','May well have признаёт правдоподобие допущения. But сохраняет границу вывода.');
  return written('It is possible that '+actor+' did not '+base+' '+obj+' '+before+'.','Передайте возможность через may not have. Сохраните действующее лицо и обстоятельство времени.',name+' may not have '+part+' '+obj+' '+before,'Область отрицания относится к самому действию. May not have + причастие сохраняет этот смысл.');
}

function family(level, key, skill, dimensions, offset, make, group = skill) {
  const count=dimensions.reduce((total,axis)=>total*axis.length,1);
  return {key,skill,group,count,at(index) {
    if(!Number.isInteger(index)||index<0||index>=count) return null;
    let remaining=index;
    const args=Array(dimensions.length);
    for(let i=dimensions.length-1;i>=0;i--) {const axis=dimensions[i];args[i]=axis[remaining%axis.length];remaining=Math.floor(remaining/axis.length);}
    const item=make(...args);
    const authoredRating=within(baseRatings[level]+offset+(index%7-3)*3,200,1200);
    const difficulty=textAdjustedDifficulty(item,skill,authoredRating);
    return {...item,id:['v1',level,key,index.toString(36)].join('.'),skill,difficulty,rating:difficulty};
  }};
}

const visits = [
  [['the library','borrow a book'],['the swimming pool','go swimming']],
  [['the post office','send a parcel'],['the bakery','buy fresh bread']],
  [['the art studio','paint a picture'],['the sports hall','play badminton']],
  [['the ticket office','collect a train ticket'],['the museum','see the new exhibition']],
  [['the repair shop','collect a repaired bike'],['the music shop','try a guitar']],
  [['the garden centre','buy a plant'],['the market','buy some vegetables']],
  [['the photo shop','collect some prints'],['the bookshop','buy a dictionary']],
  [['the café','order breakfast'],['the ice rink','go skating']],
];
const clockTimes=['eight','half past eight','nine','half past nine','ten','half past ten','eleven','half past eleven','twelve','half past twelve','one','half past one'];
const admission = [
  ['a cinema ticket','a drink','the cinema'],['a museum ticket','an audio guide','the museum'],
  ['a train ticket','a seat reservation','the railway station'],['a concert ticket','a programme','the concert hall'],
  ['a pottery session','a box for the finished pot','the pottery studio'],['a swimming lesson','towel hire','the swimming pool'],
  ['a boat trip','a packed lunch','the harbour'],['a bicycle tour','a printed route map','the cycle centre'],
];
const evidence = [
  ['the library','evening visits','extending the opening hours',['a bus stop opened outside','a nearby study room closed','a new entrance counter was installed'],'another library'],
  ['the museum','return visits','introducing a free second visit',['a popular exhibition moved into the building','several school groups began attending','the counting method changed'],'a comparable museum'],
  ['the theatre','online bookings','redesigning the booking page',['a highly anticipated production was announced','telephone bookings became harder to make','an online discount began'],'a similar theatre'],
  ['the rail service','off-peak journeys','lowering afternoon fares',['parking charges rose','a second operator cancelled its route','the timetable gained extra services'],'a neighbouring rail service'],
  ['the garden project','volunteer attendance','sending reminders',['the meeting time changed','a bus connection improved','a local college introduced volunteer credits'],'a second garden project'],
  ['the language club','completed activities','adding short examples',['the finishing rule changed','the membership became more experienced','the sessions grew longer'],'another language club'],
  ['the sports centre','morning registrations','adding online sign-up',['a competing centre closed for repairs','opening hours were extended','a local employer began paying for memberships'],'a similar sports centre'],
  ['the archive','catalogue requests','publishing a searchable guide',['a documentary mentioned the collection','the request form became shorter','the archive gained a much larger collection'],'a second archive'],
];
const itemsToBring = [
  ['a map','a torch','follow the path','see in the dark'],['a pencil','a ruler','draw a picture','measure the table'],
  ['a bottle of water','a sandwich','have a drink','have lunch'],['a towel','a comb','dry my hair','brush my hair'],
  ['a key','a clock','open the cupboard','tell the time'],['a coat','an umbrella','stay warm','keep dry in the rain'],
  ['a basket','a jar','carry the apples','store the jam'],['a notebook','a camera','write down an idea','take a photo'],
];
const locs=['by the door','on the table','next to the window','on a chair','in the cupboard','beside the bag','near the clock','under the shelf'];
const sourceNames=['the notice at the entrance','the email sent yesterday','the printed programme','the message from the organiser'];
const outcomes=['stayed the same','rose by a similar amount','fell slightly'];

function recept(skill, passage, prompt, answer, choices, explanation) {
  return {type:skill==='listening'?'listening':'choice',prompt,
    ...(skill==='listening'?{audioText:passage}:{context:passage}),options:[...new Set([answer,...choices])],answer,explanation};
}
function timetable(level,skill,places,start,gap,target) {
  const [a,b]=places, [where,goal]=places[target];
  const first=clockTimes[start], second=clockTimes[start+gap], third=clockTimes[start+gap+1];
  const audio=skill==='listening', order=target===0?[first,second]:[second,first];
  if(level==='A1') {
    const text=audio?'Listen to my plan. I want to '+goal+'. '+cap(a[0])+' opens at '+first+'. '+cap(b[0])+' opens at '+second+'.':
      cap(a[0])+' opens at '+first+'. '+cap(b[0])+' opens at '+second+'. Today I want to '+goal+'.';
    return recept(skill,text,'Во сколько открывается нужное место?',cap(order[0]),[cap(order[1]),cap(third)],'Для действия «'+goal+'» нужно '+where+'. Оно открывается в '+order[0]+'.');
  }
  if(level==='A2') {
    const text=(audio?'Here is the new plan. ':'Today’s opening times. ')+cap(a[0])+' usually opens at '+first+', but today it opens at '+second+'. '+cap(b[0])+' still opens at '+first+'. We need to '+goal+'.';
    const answer=target===0?second:first;
    return recept(skill,text,'По новому расписанию когда можно начать?',cap(answer),[cap(target===0?first:second),cap(third)],'Нужное место — '+where+'. К нему относится время '+answer+' по сегодняшнему расписанию.');
  }
  const planned=target===0?first:second, actual=target===0?second:third, other=target===0?third:first;
  const facts=(audio?'I have just called the organiser. ':'An update to the programme says that ')+
    (audio?cap(where):where)+' will open at '+actual+', although the programme still gives '+planned+'. '+
    cap(places[1-target][0])+' opens at '+other+'.';
  return recept(skill,facts+' We have arranged to '+goal+' as soon as possible.','Which time should the group rely on?',cap(actual),[cap(planned),cap(other)],
    'Более свежее сообщение уточняет время для '+where+'. Изначальное расписание и время другого места к цели группы не подходят.');
}
function prices(level,skill,bundle,base,extra,mode) {
  const [ticket,addition,site]=bundle, plus=base+extra, audio=skill==='listening';
  const inclusive=mode===0;
  const text=(audio?'I checked the prices at '+site+'. ':'Today at '+site+'. ')+
    cap(ticket)+' costs '+base+' pounds. '+(inclusive?
      'That price includes '+addition+'. The '+extra+' pounds on the sign is for a second one.':
      cap(addition)+' costs another '+extra+' pounds. It is not included in the ticket price.');
  const answer=String(inclusive?base:plus)+' pounds';
  return recept(skill,text+(audio?' I want one of each.':' A visitor wants one of each.'),level==='A2'?'Сколько нужно заплатить за обе вещи?':'What total should the visitor expect?',
    answer,[String(inclusive?plus:base)+' pounds',String(extra)+' pounds'],inclusive?
      'Дополнение входит в базовую цену. Надбавка относится ко второму экземпляру.':
      'К базовой цене '+base+' нужно прибавить '+extra+'. Получается '+plus+' фунтов.');
}
function message(level,skill,items,position,offset,target) {
  const [one,two,goalA,goalB]=items, a=locs[position], b=locs[(position+offset)%locs.length], c=locs[(position+offset+1)%locs.length];
  const thing=target===0?one:two, goal=target===0?goalA:goalB, answer=target===0?a:b;
  const audio=skill==='listening';
  const simple=(audio?'Can you help me? ':'A note on the kitchen door. ')+
    'There is '+one+' '+a+' and '+two+' '+b+'. I want to '+goal+'.';
  const corrected=(audio?'I left you a message about '+one+' and '+two+'. ':'A correction to yesterday’s note. ')+
    'Yesterday '+one+' was '+b+'. I moved it '+a+'. I put '+two+' '+b+' instead. I need to '+goal+'.';
  return recept(skill,level==='A1'?simple:corrected,level==='A1'?'Где лежит нужная вещь?':'Where is the object the speaker now needs?',
    cap(answer),[cap(target===0?b:a),cap(c)],'Чтобы '+goal+', нужен предмет «'+thing+'». В сообщении он находится '+answer+'.');
}
function inference(level,skill,row,other,comparison,question) {
  const [site,measure,policy,changes,peer]=row;
  const rival=changes[other], similar=outcomes[comparison], audio=skill==='listening';
  let text;
  if(level==='B2') {
    text=(audio?'I checked a local trial. ':'A trial report says that ')+(audio?cap(measure):measure)+' rose at '+site+' after '+policy+'. At the same time, '+rival+'. At '+peer+', where the policy was not introduced, the same measure '+similar+'.';
  } else if(level==='C1') {
    text=(audio?'My reservation about the report is fairly specific. ':'The evaluation records a rise in '+measure+' at '+site+'. ')+
      (audio?cap(measure)+' rose at '+site+' after '+policy+'. ':'The authors link it to '+policy+'. ')+
      'During the same interval, however, '+rival+'. A comparison with '+peer+' is available: the same measure '+similar+' there, without the policy. Local differences were not controlled.';
  } else {
    text=(audio?'I would grant the editor the modest claim before examining the stronger one. ':'The report moves from a chronology to an attribution. ')+
      cap(measure)+' rose at '+site+' after '+policy+'. The appendix also records that '+rival+'. At '+peer+', which did not adopt the measure, the figure '+similar+
      '. Nothing in the account establishes that the two sites would otherwise have followed identical paths.';
  }
  if(question===0) return recept(skill,text,'Which rival explanation is actually mentioned?',cap(rival)+'.',changes.filter(x=>x!==rival).map(x=>cap(x)+'.'),'Второе изменение в том же интервале — «'+rival+'». Остальные варианты описывают обстоятельства, которых в сообщении нет.');
  if(question===1) return recept(skill,text,'What happened at the comparison site?',cap(measure)+' '+similar+'.',outcomes.filter(x=>x!==similar).map(x=>cap(measure)+' '+x+'.'),'Сопоставимое место — '+peer+'. Для него указан результат «'+similar+'».');
  const conclusions=[
    'The unchanged comparison is consistent with a local effect, although it does not isolate the policy.',
    'A similar rise without the policy weakens the claim that the policy alone explains the whole rise.',
    'The opposite movement makes a common upward trend less persuasive, while local alternatives remain.',
  ];
  return recept(skill,text,'Which reading of the comparison is best justified?',conclusions[comparison],conclusions.filter((_,i)=>i!==comparison),
    'Вывод должен учитывать фактическое направление у '+peer+' («'+similar+'») и одновременно сохранять оговорку о втором местном изменении.');
}
function accessPolicy(level,skill,places,start,gap,target,source) {
  const [where,goal]=places[target], [elsewhere]=places[1-target];
  const entrance=clockTimes[start], desk=clockTimes[start+gap], next=clockTimes[start+gap+1];
  const sourceName=sourceNames[source], audio=skill==='listening', qualified=source%2===0;
  const record=qualified?'staff will normally be ready at '+desk+', subject to a final check':
    'staff will be ready at '+desk+' without a further check';
  const lead=level==='B2'?(audio?'I checked a detail about the opening hours. ':'The new timetable gives separate opening times. '):
    level==='C1'?(audio?'Let me separate two things the announcement runs together. ':'The notice distinguishes admission to the building from access to its services. '):
    (audio?'The disputed word is “open”. What it warrants depends on whether it refers to entry or to service. ':'A visitor’s complaint turns on two uses of the word “open”. ');
  const text=lead+'The doors of '+where+' open at '+entrance+'. Anyone wishing to '+goal+' must wait for the service desk. According to '+sourceName+', '+record+
    '. The time '+next+' in the adjacent column belongs to '+elsewhere+'.';
  const expected=qualified?'Service is expected at '+desk+', but final confirmation is outstanding.':'The published service time is '+desk+' and no further check is required.';
  return recept(skill,text,'Which statement preserves both the timing and the degree of certainty?',expected,[
    qualified?'Access at '+desk+' is guaranteed without a final check.':'The time '+desk+' remains conditional on a further check.',
    'The requested service is already available when the doors open at '+entrance+'.',
    'The requested service begins at '+next+' in the adjacent column.',
  ],'Вход, начало нужной услуги и соседняя колонка относятся к разным фактам. Формулировка источника «'+record+'» определяет степень уверенности.');
}

const writingThemes = {
  A1: [
    ['На кухне','Герой готовит завтрак. Назовите еду и одно действие.'],['В парке','Герой гуляет в парке. Назовите два предмета, которые он видит.'],
    ['В магазине','Герой выбирает подарок. Опишите, что он хочет взять.'],['Урок рисования','Герой рисует картину. Назовите, что видно на рисунке.'],
    ['Чай с друзьями','Два друга готовят чай. Опишите, что есть на столе.'],['Поездка на автобусе','Герой едет на автобусе. Назовите, куда и зачем.'],
  ],
  A2: [
    ['Потерянная вещь','Герой потерял рюкзак. Опишите его и обстоятельства пропажи.'],['Перенос встречи','Герой не может прийти на встречу. Объясните причину и предложите замену.'],
    ['День в музее','Опишите вымышленную поездку в музей и одно запомнившееся событие.'],['Свободная комната','Герой ищет комнату на выходные. Уточните даты и задайте вопрос хозяину.'],
    ['Покупка билета','У героя билет на неподходящее время. Объясните ситуацию и попросите об обмене.'],['Ужин дома','Герой готовит ужин для гостя. Назовите меню и один недостающий продукт.'],
  ],
  B1: [
    ['День без машин','Город готовит день без машин. Предложите занятие и объясните его пользу.'],['Совет участнику клуба','Новичок переживает перед первой встречей клуба. Дайте два конкретных совета.'],
    ['Школьное представление','Главный актёр заболел. Предложите изменение и объясните, как сохранить спектакль.'],['Поход','Из-за дождя маршрут пришлось изменить. Опишите первоначальный и новый планы.'],
    ['Обмен книгами','Класс хочет организовать обмен книгами. Предложите правило и объясните, как оно поможет.'],['Волонтёрская смена','Герой не успевает к началу смены. Объясните причину и предложите, как помочь позже.'],
  ],
  B2: [
    ['Открытый микрофон','Клуб выбирает открытый микрофон или заранее утверждённые выступления. Сопоставьте выгоды и трудности.'],['Плата за вход','Музей думает о бесплатном вечере раз в неделю. Оцените последствия для посетителей и сотрудников.'],
    ['Рабочие места','Библиотека выбирает между дополнительными столами и большим пространством для детских встреч. Обоснуйте решение.'],['Городская поездка','Команда сравнивает автобусный тур с поездкой на велосипедах. Укажите условие, которое меняет выбор.'],
    ['Цифровые билеты','Кинотеатр хочет оставить только электронные билеты. Оцените удобство и доступность.'],['Онлайн-концерт','Школа планирует трансляцию концерта. Сравните интересы зрителей дома и участников в зале.'],
  ],
  C1: [
    ['Измерение интереса','Посещаемость архива выросла после обновления сайта. Разведите наблюдение и причинное объяснение.'],['Смена определения','В анкете изменили определение «регулярного посетителя». Объясните, почему два годовых показателя могут быть несопоставимы.'],
    ['Две версии текста','В двух версиях письма различается одно существенное слово. Предложите проверяемое объяснение и назовите нужное свидетельство.'],['Отчёт о доступности','Больше посетителей пользуются новым входом. Объясните, какой вывод об общей доступности пока преждевременен.'],
    ['Вопросы к переводу','В переводе сохранили предметный образ, но исчезла ирония. Предложите принцип редактирования и оговорку.'],['Неравномерный отклик','Ответили только участники утренней группы. Оцените, как это ограничивает выводы об удовлетворённости.'],
  ],
  C2: [
    ['Мотив и интерпретация','Биограф выводит намерение из одного зачёркнутого слова. Сформулируйте более узкий вывод и условия для сильного утверждения.'],['Значение согласия','Молчание участников совещания описали как единогласное одобрение. Разведите допустимые прочтения и укажите, каких данных не хватает.'],
    ['Ирония рассказчика','Рецензент принимает слова рассказчика за позицию автора. Предложите альтернативное чтение и способ проверить его по тексту.'],['Неточная цитата','Сокращение сохранило факты, но убрало оговорку. Объясните, как могла измениться сила утверждения.'],
    ['Заявленная причина','В двух отчётах совпадает объяснение отказа. Оцените, достаточно ли совпадения для независимого подтверждения.'],['Предвосхищение финала','Читатель считает неоднозначный финал нарушением обещания. Уточните, что в тексте могло бы обосновать такую претензию.'],
  ],
};
const writingConstraints = {
  A1:['Сообщите, кто участвует.','Назовите один предмет.','Скажите, что вам нравится.','Задайте вопрос о месте.'],
  A2:['Задайте вежливый вопрос.','Сообщите о событии в прошлом.','Объясните причину с because.','Предложите другое время.'],
  B1:['Предложите условие с if.','Объясните одно последствие.','Дайте совет с could.','Назовите одну трудность.'],
  B2:['Предложите компромисс.','Уточните одно ограничение.','Приведите короткий гипотетический пример.','Предложите способ проверить результат.'],
  C1:['Дайте альтернативное объяснение.','Назовите потенциальный контрпример.','Сформулируйте предварительный вывод.','Уточните, какое свидетельство изменило бы оценку.'],
  C2:['Выразите степень уверенности собеседника.','Сузьте слишком сильное утверждение.','Признайте обоснованную часть возражения.','Назовите условие, при котором тезис верен.'],
};
const audiences = {
  A1:['Подпись к фото','Сообщение другу'], A2:['Сообщение знакомому','Обращение к организатору'],
  B1:['Сообщение команде','Письмо организатору'], B2:['Ответ в клубе','Записка для администрации'],
  C1:['Комментарий для читателя','Замечание редактору'], C2:['Реплика коллеге','Пояснение для широкой аудитории'],
};
const styles = {
  A1:['Скажите это от своего имени.','Представьте, что пишете вдвоём.','Напишите это другу в чате.','Обратитесь к новому знакомому.'],
  A2:['Используйте нейтральное обращение.','Используйте дружеский тон.','Добавьте вежливый оборот.','Сформулируйте это как вопрос.'],
  B1:['Ответьте как участник ситуации.','Дайте ответ как совет другу.','Напишите это от имени группы.','Обратитесь к организатору.'],
  B2:['Подберите академически нейтральный тон.','Используйте разговорный регистр.','Сформулируйте мысль дипломатично.','Сформулируйте мысль предельно прямо.'],
  C1:['Смягчите утверждение модальным глаголом.','Используйте условную конструкцию.','Используйте уступительный оборот.','Сохраните нейтральный тон эксперта.'],
  C2:['Пишите лаконично для протокола.','Передайте нюанс разговорным языком.','Оформите мысль как риторический вопрос.','Используйте дипломатическую недосказанность.'],
};
function freeWriting(level,theme,detail,audience) {
  return {type:'composition',prompt:writingInstruction(level),topic:theme[0],context:audience+' · '+theme[0]+'. '+detail,
    writingGoal:writingGoal(level),hint:theme[1].split(/[.!?](?:\s|$)/u)[0]+'.',answer:'',explanation:''};
}

function sequenceExercise(level,pattern,verb,person,occasion) {
  const [base,third,,part,ing,obj]=verb,[actor,,plural]=person;
  const [usually,before,future,moment]=times[occasion],[condition,previous]=conditions[occasion];
  let parts,context,extras=[];
  if(level==='A1') {
    parts=!pattern?[cap(actor),plural?base:third,obj,usually]:[plural?'Do':'Does',actor,base,obj,usually];
    context=!pattern?'Сообщите о регулярном действии.':'Задайте вопрос о привычке.';
    if(pattern)extras=[plural?'Does':'Do','to '+base];
  } else if(level==='A2') {
    parts=!pattern?[cap(actor),'did not',base,obj,before]:[plural?'Are':'Is',actor,'going to',base,obj,future];
    context=!pattern?'Расскажите о действии, которое не произошло.':'Спросите о планах на будущее.';
    if(pattern)extras=[plural?'Is':'Are',ing];
  } else if(level==='B1') {
    parts=!pattern?['Could you tell me','whether',actor,plural?base:third,obj,usually]:[cap(actor),'managed to',base,obj,before];
    context=!pattern?'Постройте косвенный вопрос о регулярном действии.':'Скажите, что кому-то удалось выполнить действие.';
    if(pattern)extras=[ing,'to have'];
  } else if(level==='B2') {
    parts=!pattern?['If',previous,actor,'would have',part,obj]:[cap(actor),'should have',part,obj,before];
    context=!pattern?'Опишите условие и результат, которых в прошлом не было.':'Выразите сожаление о том, что следовало сделать.';
    if(pattern)extras=['should having','to '+base];
  } else if(level==='C1') {
    parts=!pattern?['Only after',condition,'did',actor,base,obj]:['The board recommended','that',actor,base,obj,moment];
    context=!pattern?'Ограничьте время действия с помощью инверсии.':'Передайте рекомендацию совета с сослагательной формой.';
    if(pattern)extras=['to '+base,'would having'];
  } else {
    parts=!pattern?['What the claim overlooks','is that',actor,'may have',part,obj,before]:
      ['Not once','did',actor,base,obj,'after '+condition];
    context=!pattern?'Используйте выделительную конструкцию и осторожное предположение о прошлом.':'Подчеркните полное отсутствие действия с помощью инверсии.';
    if(pattern)extras=[third,'to have'];
  }
  const answer=parts.join(' ');
  const prompt='Соберите фразу. Начните с «'+parts[0]+'» и закончите фрагментом «'+parts.at(-1)+'».';
  return {type:pattern?'bank':'order',prompt,context,options:[...parts,...extras],answer,explanation:answer+'.'};
}

const cache=new Map();
export function variantFamilies(level) {
  if(cache.has(level)) return cache.get(level);
  const index=bands.indexOf(level);
  if(index<0) return [];
  const verbs=index<2?everydayVerbs:index<4?projectVerbs:editorialVerbs;
  const actors=index<2?easyPeople:index<4?projectPeople:seniorPeople;
  const all=[];
  for(let pattern=0;pattern<3;pattern++) {
    all.push(family(level,'g'+pattern,'grammar',[verbs,actors,range(4)],[-40,0,45][pattern],
      (v,p,t)=>grammar(level,pattern,v,p,t)));
  }
  for(let pattern=0;pattern<2;pattern++) {
    all.push(family(level,'w'+pattern,'writing',[verbs,actors,range(4)],[-15,45][pattern],
      (v,p,t)=>controlledWriting(level,pattern,v,p,t)));
    all.push(family(level,'q'+pattern,'puzzle',[verbs,actors,range(4)],[-26,37][pattern],
      (v,p,t)=>sequenceExercise(level,pattern,v,p,t)));
  }
  all.push(family(level,'c','writing',[writingThemes[level],writingConstraints[level],audiences[level]],60,
    (theme,constraint,audience)=>freeWriting(level,theme,constraint,audience),'composition'));
  for(const skill of ['reading','listening']) {
    const prefix=skill==='reading'?'r':'l';
    if(index<=2) all.push(family(level,prefix+'t',skill,[visits,range(6),[1,2,3],range(2)],0,
      (places,start,gap,target)=>timetable(level,skill,places,start,gap,target)));
    if(index<2) all.push(family(level,prefix+'m',skill,[itemsToBring,range(locs.length),[1,2,3],range(2)],-35,
      (items,pos,off,target)=>message(level,skill,items,pos,off,target)));
    if(index===1||index===2) all.push(family(level,prefix+'p',skill,[admission,[5,6,8,10,12,15],[1,2,3,4],range(2)],38,
      (bundle,price,extra,mode)=>prices(level,skill,bundle,price,extra,mode)));
    if(index>=3) {
      all.push(family(level,prefix+'e',skill,[evidence,range(3),range(3),range(3)],36,
        (row,other,comparison,question)=>inference(level,skill,row,other,comparison,question)));
      all.push(family(level,prefix+'a',skill,[visits,range(6),[1,2,3],range(2),range(sourceNames.length)],-12,
        (places,start,gap,target,source)=>accessPolicy(level,skill,places,start,gap,target,source)));
    }
  }
  const writingBriefs=[...caseItems(level),...extraCaseItems(level)].filter(item=>item.type==='composition');
  for (const [theme,data] of Object.entries(themePatterns)) {
    const actions=actionsFor(theme,index);
    const facts=topicWordFacts(level,theme);
    const paired=entries=>entries.flatMap((first,i)=>entries.filter((_,j)=>i!==j).map(second=>[first,second,entries.find(x=>x!==first&&x!==second)]));
    const themed=(key,skill,axes,offset,make,group=skill) => {
      const f=family(level,'t'+theme+key,skill,axes,offset,(...args)=>({...make(...args),theme}),group);
      all.push({...f,theme});
    };
    for(let i=0;i<3;i++) themed('g'+i,'grammar',[actions,data.people,range(4)],[-36,0,45][i],
      (v,p,t)=>grammar(level,i,v,p,t));
    for(let i=0;i<2;i++) {
      themed('w'+i,'writing',[actions,data.people,range(4)],[-24,45][i],(v,p,t)=>controlledWriting(level,i,v,p,t));
      themed('q'+i,'puzzle',[actions,data.people,range(4)],[-32,38][i],(v,p,t)=>sequenceExercise(level,i,v,p,t));
    }
    themed('c','writing',[writingBriefs.filter(item=>item.theme===theme),writingConstraints[level]],38,
      (brief,constraint)=>({type:'composition',prompt:brief.prompt,topic:brief.topic,context:brief.context+' '+styles[level][writingConstraints[level].indexOf(constraint)], writingGoal:writingGoal(level),
        hint:brief.hint,answer:'',explanation:''}),'composition');
    for(const skill of ['reading','listening']) {
      const prefix=skill==='reading'?'r':'l';
      themed(prefix+'intent',skill,[actions,range(4)],-5,(v,k)=>intention(level,skill,v,k));
      themed(prefix+'status',skill,[paired(actions),range(2),range(2)],-28,(v,s,q)=>actionStatus(level,skill,v,s,q));
      themed(prefix+'notes',skill,[paired(facts),range(2)],8,(v,q)=>pairedNotes(level,skill,v,q));
      if(index<3) themed(prefix+'t',skill,[data.visits,range(6),[1,2,3],range(2)],-12,
        (...args)=>timetable(level,skill,...args));
      else themed(prefix+'rule',skill,[data.rules,range(2),range(2),range(2),range(2)],22,
        (...args)=>eligibility(level,skill,...args));
    }
  }
  cache.set(level,all);
  return all;
}

export function variantById(id) {
  const match=typeof id==='string' && /^v1\.(A1|A2|B1|B2|C1|C2)\.([a-z0-9]+)\.([a-z0-9]+)$/.exec(id);
  if(!match) return null;
  const family=variantFamilies(match[1]).find(entry=>entry.key===match[2]);
  return family?.at(parseInt(match[3],36)) || null;
}

export function variantBankCounts() {
  return Object.fromEntries(bands.map(level => {
    const total={grammar:0,reading:0,listening:0,writing:0,composition:0,puzzle:0};
    for(const entry of variantFamilies(level)) total[entry.group]+=entry.count;
    return [level,total];
  }));
}
