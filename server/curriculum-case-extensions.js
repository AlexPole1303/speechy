import {caseBrief, writingInstruction} from './writing-briefs.js';
// Additional contexts use a different task: retrieve a spoken word without an
// answer bank, select two separately supported facts, or write for a new purpose.
const rows = {
  A1:{
    everyday:[
      ['The soup is hot. Put the spoon on the plate, please.','Что положить на тарелку? Впишите одно английское слово.','spoon','Говорящий просит положить ложку на тарелку.'],
      ['Our kitchen has one window and two chairs. We eat in the living room.','Выберите два верных утверждения.','The kitchen has a window.|There are two chairs.|We eat in the kitchen.|The kitchen has two windows.'],
      'Представьте, что герой накрывает стол. Напишите, кому дать чашку, где лежат ложки и чего ещё не хватает.'],
    travel:[
      ['We are at the airport. My ticket is in my pocket, not in the case.','Где билет? Впишите существительное после my.','pocket','Билет находится в кармане.'],
      ['A small boat goes to the island every morning. It takes bikes. Cars stay on the land.','Что сказано о лодке? Выберите два ответа.','It goes in the morning.|Bikes can go on it.|It carries cars.|It goes only at night.'],
      'Напишите открытку с вымышленного острова. Скажите, где вы, какой там транспорт и что вы сейчас видите.'],
    study:[
      ['Take a ruler and a pencil. Draw a line with the ruler first.','Какой предмет помогает провести линию? Впишите слово.','ruler','Линейку называют в инструкции к линии.'],
      ['My class has English on Monday and music on Friday. The music room is upstairs.','Что верно? Выберите два ответа.','English is on Monday.|The music room is upstairs.|Music is on Monday.|English is upstairs.'],
      'Напишите записку новичку. Назовите день урока, комнату и предмет, который нужно принести.'],
    work:[
      ['The cups are clean. Put them on the tray. Tomorrow we need ten cups.','Куда поставить чашки? Впишите слово после the.','tray','Чашки просят поставить на поднос.'],
      ['I work in a flower shop. It opens at ten. My friend works at the café next door.','Выберите два подтверждённых факта.','I work with flowers.|My friend works next door.|The café opens at ten.|I work at the café.'],
      'Придумайте маленький магазин. Скажите, что в нём продают, когда он открывается и кто там работает.'],
    culture:[
      ['The girl sings one song. Her brother plays the drum. Listen to the drum at the end.','На чём играет брат? Напишите название инструмента.','drum','Именно брат играет на барабане.'],
      ['The red poster shows a dance. The blue poster shows a film. Both posters are by the door.','Выберите два факта.','The dance poster is red.|Both posters are by the door.|The film poster is red.|One poster is on the stage.'],
      'Сделайте короткое приглашение на фильм. Назовите фильм вымышленным английским словом, укажите день и место.'],
    community:[
      ['Let us sit by the fountain. The bench is wet, so sit on the wall.','На чём предлагают сесть? Впишите одно слово.','wall','Скамейка мокрая, поэтому предлагают сесть на стенку.'],
      ['The park has two gates. One is by the school. The other is by the river. Both gates close at six.','Какие утверждения верны?','There is a gate by the river.|The gates close at six.|The school has two rivers.|One gate is always open.'],
      'Опишите два места на вымышленной улице. Укажите, какое из них находится рядом со школой.'],
  },
  A2:{
    everyday:[
      ['I found the receipt under the newspaper. It was not inside my purse after all.','Что лежало над чеком? Напишите одно существительное.','newspaper','Чек нашли под газетой.'],
      ['We made soup on Sunday. We ate half and put the rest in the fridge. On Monday we had the rest for lunch.','Выберите два верных вывода.','There was soup left on Sunday.|Monday’s lunch included the soup.|All the soup was eaten on Sunday.|The soup stayed out all night.'],
      'Объясните человеку, который придёт позже, что осталось на обед, где найти еду и нужно ли её разогреть.'],
    travel:[
      ['We booked bikes for the morning, but the rain was heavy. The shop moved our booking to the afternoon.','На какую часть дня перенесли бронь? Одно слово.','afternoon','Утреннюю бронь перенесли на время после полудня.'],
      ['The day ticket covers all town buses until eight. It does not cover the night bus or the train.','Какие утверждения верны?','Town buses are included until eight.|A train needs another ticket.|The night bus is included.|The ticket ends at noon.'],
      'Объясните туристу, как доехать до парка после обеда. Укажите нужный вид транспорта и один неподходящий вариант.'],
    study:[
      ['We wrote the answers in pairs, but we checked them alone. Write the word pairs at the top of the first page.','Какое слово просят написать вверху страницы?','pairs','В записи прямо указано слово pairs.'],
      ['The history quiz is short. Work alone for ten minutes. After the quiz you can compare answers with a partner.','Выберите два правила.','Work alone during the quiz.|Compare answers afterwards.|Talk to a partner throughout.|Spend half an hour on the quiz.'],
      'Составьте объявление о короткой викторине. Укажите длительность, порядок работы и то, что будет после неё.'],
    work:[
      ['The manager left my badge beside the till. I need it before I can start my shift.','Что нужно забрать перед сменой? Одно английское слово.','badge','Для начала смены требуется именной значок.'],
      ['Staff can eat in the back room. Keep drinks off the shop counter. Water bottles are fine in the back room.','Что разрешено? Выберите два ответа.','Eating in the back room|Keeping water in the back room|Leaving drinks on the counter|Eating at the till'],
      'Напишите напоминание новому сотруднику о перерыве. Укажите, где можно поесть, где оставить вещи и во сколько вернуться.'],
    culture:[
      ['I missed the beginning of the song, but I came in for the chorus and sang along.','Какую часть песни услышал говорящий? Одно слово.','chorus','Говорящий успел к припеву.'],
      ['The gallery is free on Friday evening. The café closes at five even on Fridays. You can still see the pictures after five.','Выберите два подтверждённых утверждения.','The pictures can be seen after five.|Friday evening entry is free.|The café stays open all evening.|You must buy a drink to enter.'],
      'Посоветуйте другу, когда прийти в вымышленную галерею. Укажите, что можно успеть до закрытия кафе и после него.'],
    community:[
      ['The compost bags go beside the shed. Bottles go in the blue bin, and paper goes in the grey one.','Какого цвета контейнер для бутылок? Одно слово.','blue','Синий контейнер предназначен для бутылок.'],
      ['The garden gives visitors free seeds in April. Bring your own bag. You can take three packets, even if you bring a big bag.','Какие два условия указаны?','Bring a bag.|Take at most three packets.|Buy the seeds.|Take more packets with a big bag.'],
      'Объясните правила раздачи семян. Назовите месяц, что принести и сколько пакетиков можно взять.'],
  },
  B1:{
    everyday:[
      ['Before you call the plumber, turn the small handle under the sink. It stops the water while we wait.','Какой предмет нужно повернуть? Одно английское слово.','handle','Речь о ручке под раковиной.'],
      ['The toaster can be collected today if the shop receives payment before four. Payment has arrived, but the owner cannot reach the shop until tomorrow.','Какие два факта верны?','The payment has arrived.|The owner plans to come tomorrow.|The shop requires a second payment.|The repair cannot be collected today.'],
      'Составьте сообщение мастеру о неисправности в квартире. Отделите то, что вы наблюдали сами, от того, что ещё нужно проверить.'],
    travel:[
      ['The guide offered two walks. I chose the coastal one because the forest path was closed for repairs.','Какое английское прилагательное описывает выбранную прогулку?','coastal','Выбран маршрут вдоль побережья.'],
      ['A guest can leave luggage at reception before check-in. The room key is available from three. The storage room closes at nine.','Выберите два верных факта.','Bags can arrive before check-in.|Keys are available from three.|The room key is needed to store a bag.|Storage stays open all night.'],
      'Дайте совет туристу, который приезжает раньше времени заселения. Предложите план на несколько часов и задайте отелю один вопрос.'],
    study:[
      ['I cut the introduction, not the conclusion. The teacher said the introduction repeated the first example.','Какую часть работы сократили? Одно слово.','introduction','Введение повторяло первый пример.'],
      ['For the group poster, each person researches one example. The group writes one title together. Pictures are optional.','Какие действия обязательны?','Each person researches an example.|The group agrees on a title.|Everyone brings a picture.|Each person writes a separate title.'],
      'Распределите роли в учебном проекте. Скажите, что каждый делает сам, что группа решает вместе и в какой день проверяет результат.'],
    work:[
      ['We sent the parcel back because the label showed the old address. The contents were exactly right.','Какое английское слово в записи называет наклейку на посылке?','label','Ошибка в адресе на этикетке.'],
      ['The morning team can exchange aprons at reception. Night staff should leave used aprons in the locked box. Nobody should take used aprons home.','Что следует из правил?','Morning staff can go to reception.|Night staff use the locked box.|Night staff take aprons home.|Reception is the only return point.'],
      'Объясните новому сотруднику, как вернуть рабочую одежду при двух разных сменах. Добавьте причину общего правила.'],
    culture:[
      ['The audience asked for the opening song again. The band played its chorus once more but skipped the long introduction.','Какую часть песни сыграли повторно? Одно слово.','chorus','Повторили припев, а длинное вступление пропустили.'],
      ['The youth theatre borrows costumes but makes its own scenery. It can reuse painted walls next year. Borrowed costumes go back on Monday.','Какие два факта верны?','The theatre makes scenery.|The costumes must be returned.|The painted walls are borrowed.|The costumes stay until next year.'],
      'Опишите подготовку сцены. Укажите, какие вещи нужно вернуть, что можно сохранить и почему этот план удобен.'],
    community:[
      ['We moved the picnic to the shelter. The field was dry, but a strong wind made it hard to keep food on the tables.','Куда перенесли пикник? Одно английское слово.','shelter','Причиной переноса под навес стал ветер.'],
      ['Volunteers should meet at the east gate. People who only want to watch can enter through either gate. Dogs must stay outside the garden.','Выберите два правила.','Volunteers meet at the east gate.|Dogs stay outside the garden.|Every visitor must use the east gate.|Only volunteers may watch.'],
      'Напишите два разных сообщения о городском празднике, для организатора и зрителя. Объясните, куда каждому прийти и что взять.'],
  },
  B2:{
    everyday:[
      ['The written quote includes parts and labour. Delivery is the one item excluded, so compare the totals before deciding.','Какая статья не входит в смету? Одно слово из записи.','delivery','Запчасти и работа включены, доставка исключена.'],
      ['A repair estimate is free. If the customer accepts it, the fee for the first visit is deducted from the repair bill. A second visit for a different appliance is charged separately.','Выберите два подтверждённых условия.','The estimate itself is free.|A different appliance can incur a separate charge.|Every visit is free.|The first visit is charged twice after acceptance.'],
      'Сравните два предложения по ремонту для соседа. Одно включает детали, другое — выезд. Объясните, какой информации не хватает для честного сравнения.'],
    travel:[
      ['What looked like a discount was actually a voucher for a later trip. The fare on today’s booking stayed the same.','Что выдали вместо снижения сегодняшней цены? Одно слово.','voucher','Ваучер касается будущей поездки.'],
      ['The overnight ticket includes a berth but not breakfast. A day ticket can be upgraded before departure if a berth is free. Upgrades cannot be bought on board.','Выберите два поддержанных вывода.','A night ticket includes somewhere to sleep.|A day-ticket upgrade depends on space.|Breakfast comes with every berth.|A passenger can always upgrade on board.'],
      'Объясните путешественнику разницу между гарантированным местом и платным повышением класса при наличии мест. Укажите, когда лучше принять решение.'],
    study:[
      ['We marked the drafts anonymously. Afterwards the tutor returned them with names so that students could arrange individual follow-up meetings.','Каким наречием описан первый этап проверки?','anonymously','Имена скрывали именно во время выставления оценок.'],
      ['The pilot allows students to revise after feedback, but only the final draft is graded. Everyone receives the same time limit, including students who skip revision.','Какие два правила следуют из текста?','Only the final draft receives a grade.|Skipping revision does not extend the deadline.|Every student must revise.|Feedback itself earns a grade.'],
      'Напишите однокурснику о порядке пересдачи черновика. Отдельно укажите доступную возможность, обязательное условие и срок.'],
    work:[
      ['The report counted resolved cases, including duplicates. When the analyst removed duplicates, the improvement became much smaller.','Какое слово называет записи, исключённые при пересчёте?','duplicates','Аналитик убрал повторные записи.'],
      ['Staff may work from home after induction. A manager can ask them to attend a client meeting in person. Travel to a normal office day remains the employee’s responsibility.','Выберите два подтверждённых утверждения.','Home working is possible after induction.|A client meeting may require attendance.|Every office journey is reimbursed.|Induction can always be skipped.'],
      'Уточните правила гибридной работы для новичка. Приведите обычный случай и исключение, которое меняет план дня.'],
    culture:[
      ['The curator removed the quotation from the wall label because its source was unclear. The painting itself remains on display.','Что именно убрали с подписи? Одно английское слово.','quotation','Сняли цитату, картина осталась в зале.'],
      ['The film uses one actor for two roles. The costumes distinguish them early on, while the final scene uses only a change of voice. The roles never meet on screen.','Выберите два факта о постановке.','One actor plays both roles.|Voice distinguishes the roles in the final scene.|The roles meet in the last scene.|The film always relies on costume.'],
      'Объясните зрителю, как отличить двух персонажей одного актёра. Опишите две режиссёрские детали и момент, когда одна из них исчезает.'],
    community:[
      ['The playground survey measured noise at noon, but residents complained mainly about noise at dusk. The next survey will therefore start later.','В какую часть суток в основном слышали шум жители? Одно слово.','dusk','Измерения в полдень пропустили вечерний шум.'],
      ['The council will keep the temporary crossing if speeds fall and deliveries can continue safely. Lower speeds alone are not enough. The trial ends in May.','Что прямо следует из решения?','The trial ends in May.|Safe deliveries are part of the test.|Lower speeds guarantee approval.|The crossing is already permanent.'],
      'Предложите способ наблюдать за шумом на площадке. Учитывайте жалобы жителей, типичное время игр и один возможный источник искажения.'],
  },
  C1:{
    everyday:[
      ['The comparison uses the advertised fee as its baseline. If the old fee had already been discounted, the claimed saving would shrink.','Какой термин обозначает исходную точку сравнения?','baseline','В расчёте исходной величиной служит заявленная цена.'],
      ['A survey found satisfied customers among those who renewed. Customers who left were not contacted. The report says nothing about total customer numbers.','Выберите два обоснованных утверждения.','Renewers were represented.|Former customers may have held different views.|The sample included everyone who left.|Total customer numbers increased.'],
      'Составьте короткий ответ на рекламное сравнение двух тарифов. Укажите, какой ориентир использован и как другой ориентир повлиял бы на вывод.'],
    travel:[
      ['I included the transfer in the revised estimate, but the accommodation figure remains provisional until the operator confirms the group size.','Какое прилагательное характеризует оценку проживания?','provisional','Оценка остаётся предварительной до подтверждения размера группы.'],
      ['The route audit counts scheduled services. Cancelled services remain in the timetable, while additional charter journeys are recorded elsewhere. The audit never claims to count actual departures.','Что следует из границ учёта?','A scheduled cancellation can remain in the count.|Some actual journeys are recorded elsewhere.|The audit measures all actual departures.|Charter journeys never operate.'],
      'Поясните различие между опубликованным расписанием и фактическими рейсами. Предложите два разных применения таких наборов данных.'],
    study:[
      ['The anomaly was reproducible, but its mechanism was unknown. Calling it random would therefore go beyond the evidence available to us.','Какое прилагательное сообщает, что результат удавалось повторить?','reproducible','Повторяемость наблюдали, механизм оставался неизвестным.'],
      ['A pilot changes both the instructions and the test length. Scores rise, but the analysis does not separate the two changes. A control group continues with the original version.','Выберите два поддержанных утверждения.','Two features changed in the pilot.|The rise does not isolate either feature’s effect.|No comparison group exists.|The instructions alone caused the rise.'],
      'Предложите следующую экспериментальную процедуру, которая отдельно проверит две одновременно изменённые части занятия. Объясните одно ограничение.'],
    work:[
      ['The figure is a projection, not a commitment. Finance may use the projection to test cash flow, but sales targets will be set next quarter.','Каким существительным описана опубликованная цифра?','projection','Число служит прогнозом и пока не стало целевым обязательством.'],
      ['The trial reduced average handling time. Difficult cases were redirected to another unit, whose time was excluded. Customers still dealt with both units.','Что установлено?','The measured unit handled cases faster on average.|Some work was transferred outside the measure.|Customers necessarily spent less total time.|No cases were redirected.'],
      'Подготовьте примечание к отчёту о скорости работы отдела. Объясните, как переданные задачи меняют границу измерения и что увидел бы клиент.'],
    culture:[
      ['The new title preserves the irony but loses the ambiguity. Readers of the original could plausibly understand the final word in two different ways.','Какое свойство названия утрачено? Одно слово.','ambiguity','В переводе исчезла возможность двух прочтений.'],
      ['The programme credits the adaptation to one writer and the songs to a separate composer. It does not identify who moved the final scene forward.','Выберите два обоснованных утверждения.','The writer is credited for the adaptation.|The decision about scene order has no named author here.|The composer necessarily moved the scene.|The songs have no credited composer.'],
      'Сравните два возможных названия одной пьесы. Объясните, какое лучше сохраняет двусмысленность и какую другую особенность при этом теряет.'],
    community:[
      ['A longer meeting might improve participation for some residents. Without childcare, however, duration alone does little for the group we failed to reach.','Какое практическое условие названо для недопредставленной группы?','childcare','Продолжительность встречи не устраняет необходимость присмотра за детьми.'],
      ['The report records every submitted comment but counts organisations and individuals together. A joint letter from sixty members counts as one comment.','Выберите два следствия принятого метода.','A joint letter is a single submitted comment.|Comment totals do not directly count represented people.|Every member counts as one comment.|Individual comments were excluded.'],
      'Поясните два способа подсчёта обращений жителей. Сопоставьте единицу обращения с числом подписантов и назовите вывод, допустимый при каждом подходе.'],
  },
  C2:{
    everyday:[
      ['There is an expectation that the shop will help, certainly. Whether that expectation amounts to an entitlement is precisely what the wording leaves unresolved.','Каким словом названо более сильное, неустановленное положение клиента?','entitlement','Противопоставлены ожидание помощи и установленное право на неё.'],
      ['The notice promises either a repair or a refund at the shop’s discretion. It specifies no right for the customer to choose between them. The deadline applies to both remedies.','Выберите два вывода, сохраняющих объём обещания.','The shop controls the choice of remedy.|The deadline covers either remedy.|The customer can insist on both remedies.|Only repairs have a deadline.'],
      'Напишите ответ на жалобу о выборе между ремонтом и возвратом денег. Разделите наличие двух средств решения и право выбрать одно из них.'],
    travel:[
      ['The itinerary was representative only in the narrow sense that every district appeared once. The time spent in each district varied enormously.','Какое прилагательное говорящий употребляет с явной оговоркой?','representative','Представительность ограничена фактом наличия каждого района в программе.'],
      ['A guide’s account is meticulous about each location it describes. Its omissions follow the sponsor’s itinerary. Accuracy within the selected locations and breadth of coverage therefore require separate judgements.','Какие утверждения совместимы с текстом?','The described locations can be accurately recorded.|The sponsor influenced what was covered.|A selective itinerary entails fabricated details.|Accurate detail guarantees complete coverage.'],
      'Сопоставьте два значения слова representative применительно к поездке. Покажите, в каком смысле маршрут подходит под термин и в каком смысле данных не хватает.'],
    study:[
      ['I called the assumption dispensable, not false. Removing it changes none of the predictions we have so far considered.','Какое прилагательное описывает роль предпосылки?','dispensable','Предпосылку можно убрать без изменения рассмотренных предсказаний.'],
      ['A counterexample defeats the universal version of the claim. A narrower version excludes that case by an independently motivated condition. The narrower version has yet to be tested on its remaining cases.','Что можно заключить сейчас?','The universal claim is defeated.|The narrower version still needs tests.|The new condition proves every remaining case.|One counterexample rules out every narrower formulation.'],
      'Уточните универсальное утверждение после контрпримера. Обоснуйте границу новой формулировки независимо и предложите проверку, которая могла бы её опровергнуть.'],
    work:[
      ['The draft says the board noted the risk. Substituting accepted would turn an act of acknowledgement into something that might be read as endorsement.','Какой глагол в прошедшем времени стоит в исходном протоколе?','noted','Noted фиксирует, что риск приняли к сведению.'],
      ['A memo permits an estimate to circulate internally. It neither endorses the estimate nor forbids subsequent endorsement. The approval line refers specifically to circulation.','Выберите два точных вывода.','Internal circulation is authorised.|Later endorsement remains open.|The estimate has already been certified.|All later endorsement is prohibited.'],
      'Перепишите двусмысленную строку подписи к внутренней записке. Покажите, у кого остаётся полномочие на более сильное утверждение и какое действие уже разрешено.'],
    culture:[
      ['The editor calls the gap a lacuna. That word identifies something missing in the surviving text without assigning anyone responsibility for its disappearance.','Какой термин называет пробел в дошедшем до нас тексте?','lacuna','Термин описывает состояние текста и не устанавливает причину утраты.'],
      ['Two editions omit the same line. Both descend from one damaged copy. Their agreement confirms a shared reading but supplies no second independent witness to the author’s intention.','Выберите два обоснованных вывода.','The editions share a textual ancestor.|Their agreement need not be independent evidence.|The author deliberately deleted the line.|Two editions guarantee two independent witnesses.'],
      'Объясните редактору значение совпадающего пропуска в двух родственных копиях. Сохраните ценность наблюдения и укажите, что могло бы дать независимое подтверждение.'],
    community:[
      ['The panel recorded abstention as a separate outcome. An unreturned ballot, by contrast, was simply unobserved, which matters when the chair invokes consensus.','Каким существительным обозначен зарегистрированный отказ голосовать за или против?','abstention','Воздержание зафиксировано отдельно от неполученного бюллетеня.'],
      ['A rule counts silence only from members present when a motion is read aloud. The minutes list those present at the start but give no list for the vote. Silence itself is recorded accurately.','Какие выводы поддерживаются?','The rule depends on presence at a particular moment.|The attendance list may be insufficient for applying it.|Accurate silence records establish attendance.|The rule includes every absent member.'],
      'Сформулируйте для протокола условное заключение о согласии. Ясно укажите момент присутствия, который требует подтверждения, и факт, который уже зафиксирован.'],
  },
};

export function extraCaseItems(level) {
  const result=[];
  for(const [theme,[dictation,decision,brief]] of Object.entries(rows[level] || {})) {
    const shared={theme};
    const id=level+'-scene-'+theme+'-';
    const [audioText,prompt,answer,explanation]=dictation;
    result.push({...shared,id:id+'listen',type:'listening',group:'listening',skill:'listening',audioText,prompt,answer,explanation});
    const [context,question,marked]=decision, options=marked.split('|');
    result.push({...shared,id:id+'read',type:'multi',group:'reading',skill:'reading',context,prompt:question,
      options,answer:JSON.stringify(options.slice(0,2)),explanation:'Текст подтверждает оба утверждения. '+options.slice(0,2).join(' ')});
    result.push({...shared,id:id+'write',type:'composition',group:'composition',skill:'writing',context:caseBrief(level,theme,true),
      prompt:writingInstruction(level),hint:'Ориентируйтесь на ситуацию и адресата.',answer:'',explanation:''});
  }
  return result;
}
