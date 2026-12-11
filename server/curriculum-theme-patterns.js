// Each action has attested base / third-person / past / participle / -ing forms
// and its own object. Actors act on every object in their theme and band.
export const themePatterns = {
  everyday: {
    people:[['my flatmate','they',false],['both neighbours','they',true],['my cousins','they',true]],
    verbs:[
      ['fold folds folded folded folding|the clean towels','fill fills filled filled filling|the water bottle','slice slices sliced sliced slicing|the fresh loaf','hang hangs hung hung hanging|the curtains'],
      ['compare compares compared compared comparing|the electricity bills','replace replaces replaced replaced replacing|the broken handle','measure measures measured measured measuring|the kitchen shelf','sort sorts sorted sorted sorting|the recycling'],
      ['query queries queried queried querying|the disputed charge','document documents documented documented documenting|the recurring fault','inspect inspects inspected inspected inspecting|the repair estimate','renegotiate renegotiates renegotiated renegotiated renegotiating|the renewal terms'],
    ],
    visits:[
      [['the corner bakery','pick up a loaf'],['the launderette','dry the washing']],
      [['the key shop','get a spare key'],['the household shop','buy a new broom']],
    ],
    rules:[
      ['a free second inspection',['the original receipt is available','the original receipt is missing'],['the same fault has returned','the fault is new']],
      ['a deposit refund',['the flat is empty','some furniture remains'],['the keys have been returned','the tenant still has the keys']],
    ],
  },
  travel: {
    people:[['the passenger','they',false],['both holidaymakers','they',true],['our travelling companions','they',true]],
    verbs:[
      ['board boards boarded boarded boarding|the airport bus','book books booked booked booking|a window seat','find finds found found finding|the platform number','carry carries carried carried carrying|a small suitcase'],
      ['confirm confirms confirmed confirmed confirming|the ferry booking','collect collects collected collected collecting|the boarding pass','change changes changed changed changing|the return flight','trace traces traced traced tracing|the lost rucksack'],
      ['challenge challenges challenged challenged challenging|the transfer surcharge','verify verifies verified verified verifying|the cancellation provision','compare compares compared compared comparing|the quoted allowances','retain retains retained retained retaining|the dated itinerary'],
    ],
    visits:[
      [['the ferry desk','collect a boarding pass'],['the luggage office','claim a lost bag']],
      [['the bike hire desk','rent a touring bike'],['the information hut','get a walking map']],
    ],
    rules:[
      ['a connection refund',['the trains share a booking','the trains were booked separately'],['the delay is documented','there is no record of the delay']],
      ['a free hotel transfer',['the flight arrives before midnight','the flight arrives after midnight'],['the room was booked directly','an agent booked the room']],
    ],
  },
  study: {
    people:[['our classmate','they',false],['both learners','they',true],['the lab partners','they',true]],
    verbs:[
      ['sharpen sharpens sharpened sharpened sharpening|the pencil','copy copies copied copied copying|the new words','spell spells spelled spelled spelling|the last word','draw draws drew drawn drawing|a classroom map'],
      ['annotate annotates annotated annotated annotating|the practice essay','revise revises revised revised revising|the joint outline','label labels labelled labelled labelling|the sample jars','submit submits submitted submitted submitting|a project draft'],
      ['replicate replicates replicated replicated replicating|the original analysis','question questions questioned questioned questioning|the sampling assumption','reconcile reconciles reconciled reconciled reconciling|the two readings','evaluate evaluates evaluated evaluated evaluating|the competing prediction'],
    ],
    visits:[
      [['the language lab','practise with headphones'],['the art classroom','sketch a model']],
      [['the school office','replace a student card'],['the reading room','consult a reference book']],
    ],
    rules:[
      ['a draft extension',['the request is on time','the request arrived late'],['a draft is attached','no draft is attached']],
      ['laboratory access',['the student has completed the induction','the induction is incomplete'],['a supervisor is present','no supervisor is present']],
    ],
  },
  work: {
    people:[['the shift leader','they',false],['both assistants','they',true],['the evening staff members','they',true]],
    verbs:[
      ['wipe wipes wiped wiped wiping|the counter','stack stacks stacked stacked stacking|the empty trays','count counts counted counted counting|the name badges','lock locks locked locked locking|the staff door'],
      ['update updates updated updated updating|the stock record','print prints printed printed printing|the shipping label','weigh weighs weighed weighed weighing|the outgoing parcel','reserve reserves reserved reserved reserving|the meeting booth'],
      ['audit audits audited audited auditing|the supplier declaration','qualify qualifies qualified qualified qualifying|the forecast assumption','verify verifies verified verified verifying|the expense allocation','document documents documented documented documenting|the revised approval process'],
    ],
    visits:[
      [['the dispatch office','weigh a parcel'],['the staff canteen','collect a meal voucher']],
      [['the badge desk','pick up a staff pass'],['the supply room','collect printer paper']],
    ],
    rules:[
      ['payment of overtime',['the extra hours were approved','the extra hours lack approval'],['the hours are recorded','the hours were not recorded']],
      ['a supplier advance',['a sample has been accepted','the sample was rejected'],['the order is signed','the order is unsigned']],
    ],
  },
  culture: {
    people:[['the club performer','they',false],['both artists','they',true],['the festival volunteers','they',true]],
    verbs:[
      ['tune tunes tuned tuned tuning|the guitar','paint paints painted painted painting|a stage sign','read reads read read reading|the opening line','choose chooses chose chosen choosing|a dance song'],
      ['rehearse rehearses rehearsed rehearsed rehearsing|the closing scene','sketch sketches sketched sketched sketching|the costume design','arrange arranges arranged arranged arranging|the gallery lights','record records recorded recorded recording|the final chorus'],
      ['reinterpret reinterprets reinterpreted reinterpreted reinterpreting|the disputed scene','restore restores restored restored restoring|the omitted verse','adapt adapts adapted adapted adapting|the recurring motif','contextualise contextualises contextualised contextualised contextualising|the archival fragment'],
    ],
    visits:[
      [['the music room','rehearse a song'],['the costume store','borrow a stage coat']],
      [['the pottery workshop','glaze a cup'],['the rehearsal hall','practise a dance']],
    ],
    rules:[
      ['a rehearsal slot',['the cast has registered','the cast has not registered'],['the room is free','the room is already booked']],
      ['a reproduction permit',['the artist has consented','the artist has withheld consent'],['the print run is stated','the print run is unspecified']],
    ],
  },
  community: {
    people:[['the local volunteer','they',false],['both residents','they',true],['the street organisers','they',true]],
    verbs:[
      ['plant plants planted planted planting|a small tree','sweep sweeps swept swept sweeping|the public path','water waters watered watered watering|the flower bed','mend mends mended mended mending|the garden gate'],
      ['organise organises organised organised organising|the book exchange','survey surveys surveyed surveyed surveying|the crossing users','repair repairs repaired repaired repairing|the park bench','mark marks marked marked marking|the accessible route'],
      ['scrutinise scrutinises scrutinised scrutinised scrutinising|the consultation figures','map maps mapped mapped mapping|the unrepresented streets','examine examines examined examined examining|the consultation remit','contest contests contested contested contesting|the recorded consensus'],
    ],
    visits:[
      [['the volunteer centre','collect litter bags'],['the shared garden','water the seedlings']],
      [['the community pantry','donate food'],['the tool library','borrow a spade']],
    ],
    rules:[
      ['a street event permit',['the route is accessible','the route has an entrance with steps only'],['a steward is assigned','no steward has been assigned']],
      ['a garden grant',['the plot is open to residents','the plot is for one household only'],['the cost estimate is attached','the cost estimate is absent']],
    ],
  },
};

export function actionsFor(theme, band) {
  return themePatterns[theme].verbs[Math.floor(band/2)].map(row => {
    const [forms,object] = row.split('|');
    return [...forms.split(' '),object];
  });
}

const speechActs = {
  A1:[
    ['Can you ', '?','asks the listener to do it'],
    ['I can ', ' for you.','offers to do it'],
    ['Can I ', ' here?','asks permission'],
    ['Do we ', ' every day?','asks about a usual activity'],
  ],
  A2:[
    ['Could you ', ' before lunch, please?','asks the listener to do it'],
    ['Let me ', ' for you this time.','offers to do it'],
    ['Is it OK if I ', ' now?','asks permission'],
    ['How often do we ', '?','asks about a usual activity'],
  ],
  B1:[
    ['Would you mind helping me ', '? I cannot finish it alone.','asks the listener to help'],
    ['I would be happy to ', ' if you are busy.','offers to take on a task'],
    ['Would it be all right for me to ', ' while you are out?','asks for permission'],
    ['I would rather ', ' tomorrow if that works for you.','proposes a later time'],
  ],
  B2:[
    ['I wonder if you could ', ' before you leave. It would solve a problem at this end.','makes an indirect request'],
    ['If no one else is available, I can ', '. Just let me know.','makes a conditional offer'],
    ['I take it I am free to ', ', but could you confirm that first?','seeks confirmation of permission'],
    ['I would prefer to ', ' once the checks are complete. Could we leave it until then?','proposes postponement'],
  ],
  C1:[
    ['I would be grateful if you could ', '. The decision itself remains with you.','invites action without claiming authority'],
    ['I am prepared to ', ', provided the scope is agreed beforehand.','offers action subject to a condition'],
    ['Am I to understand that I may ', ', or is a further decision required?','tests the scope of an authorisation'],
    ['I see the case for acting now. I would nevertheless defer the decision to ', ' until the review is complete.','acknowledges a reason but proposes delay'],
  ],
  C2:[
    ['Were you minded to ', ', the remaining obstacle would disappear. I leave the choice with you.','urges action while preserving the listener’s discretion'],
    ['My willingness to ', ' is conditional on a written remit. It confers no authority on anyone else.','circumscribes a personal offer'],
    ['Whether I may ', ' is precisely what the minutes leave open. Can you settle that point?','seeks a ruling on an unresolved permission'],
    ['How best to ', ' is worth considering. Whether to do it at all is a decision I would reserve.','separates exploring a method from committing to act'],
  ],
};

function comprehension(skill, text, prompt, options, answer, explanation) {
  return {type:skill==='listening'?'listening':'choice',prompt,
    ...(skill==='listening'?{audioText:text}:{context:text}),options,answer,explanation};
}

export function intention(level, skill, action, kind) {
  const [base,,,,,object]=action;
  const [opening,closing,answer]=speechActs[level][kind];
  const text=opening+base+' '+object+closing;
  const prompt = level==='A1'||level==='A2' ? 'Что делает говорящий этой фразой?' : 'What is the speaker doing with these words?';
  const beginner=['Просит собеседника выполнить действие.','Предлагает помощь от своего имени.','Спрашивает разрешения.','Спрашивает об обычном порядке.'];
  const simple=level==='A1'||level==='A2';
  const options=simple?beginner:speechActs[level].map(v=>v[2]);
  const reasons = {
    A1:['Can you…? здесь обращено к собеседнику.','I can… for you обозначает предложение помощи.','Can I…? запрашивает разрешение для говорящего.','Every day указывает на привычный порядок.'],
    A2:['Could you… please? оформляет вежливую просьбу.','Let me… for you вводит предложение помощи.','Is it OK if I…? запрашивает разрешение.','How often означает вопрос о частоте.'],
    B1:['Would you mind helping me…? запрашивает помощь.','I would be happy to… выражает готовность взять действие на себя.','Would it be all right…? запрашивает разрешение.','Tomorrow вместе с if that works предлагает другое время.'],
    B2:['I wonder if you could смягчает просьбу.','If no one else is available ограничивает предложение помощи.','Could you confirm просит уточнить право действовать.','Leave it until then предлагает отложить действие.'],
    C1:['Окончательное решение явно оставляют собеседнику.','Provided вводит оговорку к предложению.','Уточняется, требуется ли ещё одно решение.','Причину признают, но рекомендуют отсрочку.'],
    C2:['Условная формулировка подкрепляет желаемое действие, сохраняя адресату выбор.','Уточняются условие и предел личной готовности.','Говорящий просит разрешить неопределённость в полномочиях.','Обсуждение способа отделяется от решения действовать.'],
  };
  return comprehension(skill,text,prompt,options,simple?options[kind]:answer,reasons[level][kind]);
}

export function actionStatus(level, skill, bundle, done, question) {
  const [first,second,other]=bundle;
  const phrase=v=>v[0]+' '+v[5];
  const list=[first,second],completed=list[done],pending=list[1-done];
  const a=phrase(first), b=phrase(second), c=phrase(completed), d=phrase(pending);
  const cap=s=>s[0].toUpperCase()+s.slice(1);
  const messages = {
    A1:'Today I have two jobs: '+a+' and '+b+'. One job is done now: '+c+'. I still need to '+d+'.',
    A2:'My list had two jobs: '+a+' and '+b+'. Yesterday I '+completed[2]+' '+completed[5]+'. I will do the other one tomorrow.',
    B1:'I agreed to '+a+' and '+b+'. I have already '+completed[3]+' '+completed[5]+'. The other task is still on my list.',
    B2:'The plan was to '+a+' and '+b+'. So far I have only '+completed[3]+' '+completed[5]+'. A booking for the other job has been made, but the work has not started.',
    C1:'Two actions were assigned: '+a+' and '+b+'. The completed-work log records that I '+completed[2]+' '+completed[5]+'. The other item appears only in the allocation log, pending action.',
    C2:'The remit covered two actions: '+a+' and '+b+'. Being assigned either is distinct from carrying it out. The original signed entry attests that I '+completed[2]+' '+completed[5]+'. The remaining entry is explicitly prospective.',
  };
  const prompt=question===0 ? (level==='A1'?'Что уже сделано?':'Which task is reported as completed?') :
    (level==='A1'?'Что ещё предстоит сделать?':'Which assigned task is still outstanding?');
  const answer=cap(question===0?c:d);
  const options=[cap(a),cap(b),cap(phrase(other))];
  const reason=question===0?'Запись о выполнении касается действия «'+c+'».':'«'+c+'» уже выполнено. Из двух назначенных действий остаётся «'+d+'».';
  return comprehension(skill,messages[level],prompt,options,answer,reason);
}

export function pairedNotes(level,skill,bundle,which) {
  const [a,b,other]=bundle;
  const clear=entry=>entry.marked.replace(/\[|\]/g,'');
  const spoken=skill==='listening';
  const text=(spoken?'First card. ':'1. ')+a.term+'. '+clear(a)+(spoken?' Second card. ':'\n2. ')+b.term+'. '+clear(b);
  const selected=which===0?a:b;
  const part=which===0?'первой':'второй';
  const prompt='Что означает заглавное выражение '+part+' карточки?';
  return comprehension(skill,text,prompt,[a.meaning,b.meaning,other.meaning],selected.meaning,
    'Заглавное выражение '+part+' карточки — «'+selected.term+'». Контекст показывает значение «'+selected.meaning+'».');
}

// Two independent stated facts determine eligibility. The rule and the case
// change independently, so the correct conclusion can reverse on the same facts.
export function eligibility(level, skill, row, policy, a, b, ask) {
  const [benefit, first, second] = row;
  const both = policy === 0;
  const satisfied = both ? a === 0 && b === 0 : a === 0 || b === 0;
  const fact = first[a] + ', and ' + second[b] + '.';
  const spoken = skill==='listening';
  const intro = {
    B2:spoken ? 'I checked the rule with the office. They grant ' : 'The written rule grants ',
    C1:spoken ? 'Let me separate the rule from our particular case. The agreed wording authorises ' : 'The policy defines entitlement to ',
    C2:spoken ? 'My reading is confined to the express test. The complete terms allow ' : 'The stated test for entitlement to ',
  }[level];
  let text = intro + benefit;
  if(level==='C1' && !spoken) text += ' by the following exhaustive test: ';
  else if(level==='C2' && !spoken) text += ' is exhaustive: ';
  else text += ' on this exact test: ';
  text += (both ? 'both conditions must hold. ' : 'Either condition is sufficient. ') +
    'The two conditions are that ' + first[0] + ' and that ' + second[0] + '. ' +
    (spoken ? 'Here is what happened in this case: ' : 'Case note: ') + fact;
  const options = ask === 0
    ? ['The case meets the stated test.','The case falls outside the stated test.','The facts leave the stated test undecided.']
    : ['Both conditions hold.','Only the first condition holds.','Only the second condition holds.','Neither condition holds.'];
  const answer = ask === 0 ? options[Number(!satisfied)] : options[a === 0 ? (b === 0 ? 0 : 1) : (b === 0 ? 2 : 3)];
  const why = both ? 'Правило требует обоих условий.' : 'Правило допускает любое одно из условий.';
  const states = ['Выполнены оба.','Выполнено только первое.','Выполнено только второе.','Не выполнено ни одно.'];
  return {type:spoken?'listening':'choice',prompt:ask===0?'Which conclusion follows under the stated rule?':'Which statement describes the case itself?',
    ...(spoken?{audioText:text}:{context:text}),options,answer,
    explanation:why+' '+states[a===0?(b===0?0:1):(b===0?2:3)]};
}
