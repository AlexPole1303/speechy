import {handbookChapter,handbookLevels} from './handbook-content.js';
import {aExercises} from './handbook-exercises-a.js';
import {bExercises} from './handbook-exercises-b.js';
import {cExercises} from './handbook-exercises-c.js';

const newExercises = {...aExercises,...bExercises,...cExercises};

// For choice and listening rows the first option is the key. Only the server imports this file.
const checks={
  'hb-a1-routine':[
    ['gap','Поставьте play в нужную форму.','My cousin ___ chess on Fridays.','plays','My cousin — третье лицо единственного числа.'],
    ['choice','Как спросить, ездит ли Роб в школу на автобусе?','',['Does Rob take the bus to school?','Does Rob takes the bus to school?','Is Rob take the bus to school?'],'Вопрос строится с does, затем идут Rob и начальная форма take.'],
  ],
  'hb-a1-clock':[
    ['listening','Во сколько отправляется поезд?','Meet me at seven. The train leaves at half past seven.',['7:30','7:00','6:30'],'После leaves звучит half past seven.'],
    ['listening','Когда начинается игра?','The doors open at four. The game starts at a quarter past four.',['4:15','3:45','4:00'],'A quarter past four — 4:15.'],
  ],
  'hb-a1-signs':[
    ['choice','Что нужно принести?','Bring a cup to Room 3 at ten.',['A cup','A clock','A chair'],'Объект просьбы находится сразу после bring.'],
    ['choice','Где нужно ждать?','Wait by the blue door. The bus comes at eight.',['By the blue door','On the bus','At eight'],'Место ожидания указано после by.'],
  ],
  'hb-a1-note':[
    ['choice','Какая фраза поможет другу найти книгу?','Your friend is looking for a book.',['It is on the kitchen table.','I read every day.','The book is interesting.'],'Другу нужна информация о местонахождении.'],
    ['gap','Впишите форму be.','The two tickets ___ on my desk.','are','Two tickets — множественное число.'],
  ],
  'hb-a1-request':[
    ['choice','Как попросить открыть дверь?','У вас заняты обе руки.',['Can you open the door, please?','Can I close the door?','Can you bring a pen?'],'В Can you…? вы обращаетесь с просьбой к собеседнику.'],
    ['conversation','Вежливо попросите одолжить ручку и ответьте на предложенную помощь.','Borrowing a pen from a fictional classmate and thanking them.'],
  ],
  'hb-a2-past':[
    ['gap','Впишите форму глагола buy.','We ___ two tickets last night.','bought','Last night относит покупку к завершённому прошлому.'],
    ['gap','Переделайте утверждение в вопрос.','Mila took a taxi.','Did Mila take a taxi','После did используем take.'],
  ],
  'hb-a2-correction':[
    ['listening','Куда перенесли встречу?','I said the bookshop yesterday. Sorry, it is closed. Let us meet at the bakery instead.',['The bakery','The bookshop','The library'],'В сообщении первоначальное место заменили булочной.'],
    ['listening','Во сколько нужно прийти после изменения?','The lesson was at two. The teacher has moved it to three. Please come ten minutes before the new start time.',['2:50','1:50','3:10'],'Новое начало в 3:00, прийти просят на десять минут раньше.'],
  ],
  'hb-a2-directions':[
    ['choice','Какой объект нужно пройти мимо?','Go past the cinema. Turn right at the bridge. The flat is next to the park.',['The cinema','The bridge','The park'],'Go past the cinema — пройдите мимо кинотеатра.'],
    ['gap','Впишите предлог для значения «напротив».','The bank is across ___ the station.','from','Сочетание across from выражает положение напротив.'],
  ],
  'hb-a2-invitation':[
    ['gap','Впишите предлог перед днём.','Would you like to have lunch ___ Sunday?','on','Перед названиями дней ставим on.'],
    ['choice','Какой вопрос позволит другу подтвердить предложенное время?','We can meet on Wednesday at four.',['Does that time work for you?','Where did you put my cup?','How often do you swim?'],'That time отсылает к согласуемому времени встречи.'],
  ],
  'hb-a2-cafe':[
    ['choice','Как вежливо заменить блюдо?','The server says the soup is finished.',['Could I have a salad instead?','How often is soup hot?','I bought the soup yesterday.'],'Instead ясно показывает замену в заказе.'],
    ['conversation','Закажите напиток и блюдо, затем уточните общую цену.','Ordering a drink and a dish at a café, then asking for the total.'],
  ],
  'hb-b1-conditions':[
    ['gap','Впишите форму глагола arrive для реального условия.','If the parcel ___ today, we will call you.','arrives','После if в обычном реальном условии о будущем ставим Present Simple.'],
    ['choice','Как выразить просьбу, зависящую от обстоятельств?','Вы хотите, чтобы вам сообщили в случае задержки.',['Send me a message if the train is late.','The train sent me a message.','If you sent the train, I am late.'],'Просьба стоит в главной части. Условие задаёт if.'],
  ],
  'hb-b1-sequence':[
    ['listening','Как герой сдал работу в итоге?','I meant to hand the essay in on paper. The printer had no ink, so in the end I sent it by email.',['By email','On paper','At the post office'],'Печать была намерением. Итог указан после in the end.'],
    ['listening','Кто закончил ремонт?','I first tried to mend the bike. My brother offered to help, but our neighbour finally fixed it.',['The neighbour','The speaker','The brother'],'Брат предложил помощь, но ремонт завершил сосед.'],
  ],
  'hb-b1-reason':[
    ['choice','Почему соревнование началось позже?','The field was wet, so the organisers waited an hour. Although the sky was clear, the ground was still slippery.',['The field was wet.','The sky was dark.','The organisers lost their watches.'],'Мокрое поле указано как причина ожидания.'],
    ['gap','Впишите although или because.','___ the room was noisy, she managed to finish the interview.','although','Между шумом и успешным завершением здесь уступительное отношение.'],
  ],
  'hb-b1-message':[
    ['gap','Используйте глагол move в подходящей форме.','How about ___ the meeting to Thursday?','moving','После how about действие выражено формой на -ing.'],
    ['choice','Какую фразу лучше добавить в конец?','I cannot come at five. I can meet at seven instead.',['Would that be convenient for you?','I used to live in a city.','You bought a train ticket.'],'Последняя фраза должна позволить адресату подтвердить замену.'],
  ],
  'hb-b1-clarify':[
    ['choice','Вы расслышали два возможных числа. Как уточнить?','A ticket price sounded like either £13 or £30.',['Did you say thirteen or thirty pounds?','Were there any tickets?','What time did you pay?'],'Точный вопрос предлагает различить два услышанных варианта.'],
    ['conversation','Уточните две детали вымышленного маршрута и своими словами подтвердите план.','Clarifying a fictional bus route, its time and the correct meeting point.'],
  ],
  'hb-b2-past-condition':[
    ['gap','Впишите форму leave для прошлого нереального условия.','If we ___ earlier, we would have caught the ferry.','had left','Условие о несостоявшемся прошлом оформляется Past Perfect.'],
    ['choice','Какой результат выражает возможность?','You are unsure whether a different route would have been faster.',['We might have arrived earlier.','We definitely arrived earlier.','We always arrive earlier.'],'Might have сохраняет неопределённость альтернативного результата.'],
  ],
  'hb-b2-reservation':[
    ['listening','Что останавливает говорящего?','The course is reasonably priced, and I like the small groups. What gives me pause is that there is no way to change the dates after booking.',['The dates cannot be changed.','The price is unreasonable.','The groups are too large.'],'What gives me pause вводит конкретную оговорку о смене даты.'],
    ['listening','При каком условии участник готов согласиться?','I can take on the extra shift, provided someone else opens the shop the following morning. I already have an early class then.',['Someone else opens the shop next morning.','The shop closes permanently.','The extra shift begins early.'],'Provided указывает точное условие согласия.'],
  ],
  'hb-b2-evidence':[
    ['choice','Какое объяснение можно обосновать по тексту?','Sales rose after the shop changed its window display. A competing shop also closed that week.',['Either change may have contributed.','The display caused the entire increase.','The closure reduced sales in both shops.'],'Обе перемены совпали по времени с ростом продаж. Их эффекты здесь не разделены.'],
    ['choice','Выберите нейтральное описание последовательности.','There were more bookings in the month following a price cut.',['Bookings increased after the price cut.','The price cut was the sole cause.','The old price prevented every booking.'],'After сохраняет последовательность и не добавляет причинного вывода.'],
  ],
  'hb-b2-tradeoff':[
    ['gap','Впишите although или despite.','___ the higher fee, the new timetable gives workers more choice.','despite','The higher fee — именная группа, поэтому подходит despite.'],
    ['choice','Какое окончание задаёт проверяемое условие?', 'The team proposes an evening study room for one month.',['Keep it open if average attendance covers the staffing cost.','Keep it because it is a proposal.','The team really likes rooms.'],'В первом варианте есть критерий для решения после испытания.'],
  ],
  'hb-b2-negotiate':[
    ['choice','Какое предложение отвечает на обозначенное ограничение?','The organiser can provide a room, but only until five.',['Could we start at three and finish by five?','Could we meet from six to eight?','How old is the building?'],'Первый вариант прямо учитывает время освобождения комнаты.'],
    ['conversation','Предложите компромисс о времени занятия, затем подведите итог договорённости.','Negotiating a fictional club meeting time when the room closes early.'],
  ],
  'hb-c1-inversion':[
    ['gap','Заполните пропуск, используя see и подлежащее we.','Only after the second interview ___ the inconsistency.','did we see','Only after вызывает инверсию в главной части.'],
    ['choice','Выберите грамматически правильный вариант.','',['Not until the files arrived could we check the numbers.','Not until did the files arrive we could check the numbers.','Not until the files arrived could we checked the numbers.'],'Внутри придаточного порядок обычный, в главной части модальный глагол стоит перед we.'],
  ],
  'hb-c1-concession':[
    ['listening','Что признаёт выступающий?','I am quite willing to accept that the figures were copied accurately. I remain unconvinced that the two columns describe the same population.',['The copying was accurate.','The populations are identical.','The figures were collected twice.'],'Уступка относится к переносу чисел. Сопоставимость групп остаётся под вопросом.'],
    ['listening','Какой вопрос остаётся после согласия?','Fine, let us keep the proposed launch date. That still leaves open who will train the volunteers, a job that has not been assigned.',['Who will train the volunteers','Whether to keep the launch date','Whether volunteers exist'], 'That still leaves open вводит нерешённый вопрос о подготовке добровольцев.'],
  ],
  'hb-c1-scope':[
    ['choice','Какой заголовок сохраняет границы данных?','Among the sixty people who answered the online questionnaire, forty wanted later opening hours.',['Most respondents favoured later hours.','Most residents demanded later hours.','Every member of the town uses the survey.'],'Respondents точно называет обследованную группу.'],
    ['choice','Что нужно выяснить перед более широким обобщением?','The trial enrolled only experienced cyclists. The report proposes applying its results to all commuters.',['How results would differ for inexperienced commuters','The colour of the printed report','Whether every cyclist used the same first name'],'Условия для неопытных участников важны для переноса результата.'],
  ],
  'hb-c1-summary':[
    ['choice','Выберите точный пересказ.','The interviews suggest that shorter forms helped some applicants. The interviewees had all completed the process.',['Shorter forms may have helped some successful applicants.','Shorter forms helped every potential applicant.','Applicants who dropped out praised the forms.'],'Сохранены ограничения some и состав опрошенной группы.'],
    ['choice','Какую деталь нужно сохранить в кратком изложении?','The route was faster during the trial, but the study took place entirely outside the school term.',['The timing outside the school term','The font on the route map','The number of letters in the street name'],'Период испытания ограничивает перенос вывода на обычный трафик.'],
  ],
  'hb-c1-challenge':[
    ['choice','Какой вопрос различает две версии?', 'The team attributes fewer complaints to better service. The complaint desk also shortened its opening hours.',['Could customers report a problem just as easily during both periods?','Did the office have a roof?','Can we simply call the trial successful?'],'Доступность канала жалоб позволяет проверить альтернативное объяснение.'],
    ['conversation','Признайте наблюдение, предложите альтернативное объяснение и спросите, как различить версии.','Discussing whether a fall in complaints means improved service when reporting hours changed.'],
  ],
  'hb-c2-focus':[
    ['gap','Добавьте предлог, который требует object.','It is the implication that the editor objects ___.','to','Object в значении «возражать» управляет предлогом to.'],
    ['choice','Как выделить именно время решения?','The decision itself was expected. Its timing took the team by surprise.',['It was the timing of the decision that surprised the team.','It was the team that announced the decision.','It was the decision, irrespective of timing, that surprised the team.'],'Фокус оборота называет тот элемент сообщения, который оказался неожиданным.'],
  ],
  'hb-c2-implication':[
    ['listening','Каков точный объект иронии?','I was delighted to hear that the queue had become optional. You merely had to join a second queue to collect permission to leave the first. The staff were doing their best. The description, however, was a little ambitious.',['The description of the queue as optional','The personal efforts of the staff','The existence of a written timetable'],'Последняя оговорка направляет иронию на описание процедуры.'],
    ['listening','Насколько уверенно предложено прочтение?','I hear the repeated mention of the clock as a sign of impatience. That is a reading the passage invites, rather than a verdict the narrator delivers.',['It is a supported but contestable inference.','The narrator explicitly confirms impatience.','The speaker rules out impatience.'],'Говорящий отделяет читательскую интерпретацию от прямого сообщения рассказчика.'],
  ],
  'hb-c2-silence':[
    ['choice','Что прямо следует из записи?','The surviving letters contain no mention of the vote. Half the file was lost during a move.',['The surviving letters do not mention the vote.','Nobody discussed the vote at the time.','The author deliberately destroyed the missing half.'],'Источник позволяет установить факт о сохранившейся части. Остальные версии требуют дополнительных данных.'],
    ['choice','Какое свидетельство касается именно мотива?','A missing entry may have been intentional. The historian proposes fear of retaliation as the reason.',['A contemporaneous private note expressing that specific fear','Another copy of the same blank page','The colour of the archive box'],'Современное событию свидетельство об опасении относится к предлагаемому мотиву.'],
  ],
  'hb-c2-synthesis':[
    ['choice','Как совместить два сообщения?', 'The guard says visitors entered at nine. A visitor says they could not order copies until ten.',['Entry and access to the copying service began at different times.','The accounts disagree on the guard’s identity.','Either account proves that the other person lied.'],'Источники описывают два разных вида доступа.'],
    ['choice','Что проверило бы оставшееся расхождение?','Both witnesses place the audience inside by six, but disagree on when the talk began.',['A time-stamped recording of the speaker’s first words','The list of people invited','A photo of the entrance taken last month'],'Запись начала выступления относится к спорному событию напрямую.'],
  ],
  'hb-c2-qualify':[
    ['choice','Как уточнить слово discreet в этой ситуации?','A critic praises a discreet repair. A reader assumes nobody can see it.',['It remains visible on inspection but does not draw attention away from the work.','It is certainly invisible to every observer.','No repair took place.'],'Уточнение разводит заметность при осмотре и навязчивость в общей композиции.'],
    ['conversation','Исправьте слишком сильную интерпретацию, приведите пример и укажите, когда согласились бы с собеседником.','Qualifying a claim about a museum restoration: unobtrusive workmanship versus invisible repairs.'],
  ],
};

export function makeHandbookPractice(id) {
  const chapter=handbookChapter(id);
  if(!chapter) return null;
  const difficulty=(handbookLevels.indexOf(chapter.level)+1)*200;
  if(newExercises[id]) {
    const items=newExercises[id].map((item,index)=>({
      id:chapter.id+'-practice-'+(index+1),skill:chapter.skill,difficulty,rating:difficulty,...structuredClone(item)
    }));
    return {title:chapter.title,level:chapter.level,items};
  }
  const rows=checks[id];
  if(!rows) return null;
  const items=rows.map(([type,prompt,source,key,explanation,alternatives=[]],index)=>{
    const item={id:chapter.id+'-practice-'+(index+1),skill:chapter.skill,difficulty,rating:difficulty,type,prompt};
    if(type==='conversation')return {...item,topic:source,answer:'__conversation__',explanation:'Диалог завершён.'};
    const text=source?(type==='listening'?{audioText:source}:{context:source}):{};
    return {...item,...text,...(Array.isArray(key)?{options:[...key],answer:key[0]}:{answer:key,alternatives}),explanation};
  });
  return {title:chapter.title,level:chapter.level,items};
}
