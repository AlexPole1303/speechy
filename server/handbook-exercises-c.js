import {choice,gap,listen,match,order,repeat} from './handbook-exercise-types.js';

export const cExercises = {
  'hb-c1-participle':[
    choice('Как устранить ошибочную привязку, сохранив оба действия?','The intern lifted the lid. Several labels slid onto the floor.',['As the intern lifted the lid, several labels slid onto the floor.','Lifting the lid, several labels slid onto the floor.','Having slid onto the floor, the intern lifted several labels.'],'Полная придаточная часть называет исполнителя первого действия, основная — предметы второго.'),
    gap('Завершите оборот формой от read, показывающей предшествующее завершённое действие.','Having ___ the full transcript, the editor changed the headline.','read','После having используется третья форма read; чтение завершено до редакторского решения.')
  ],
  'hb-c1-mixed-conditionals':[
    choice('Какой результат относится к настоящему?','We turned down the apprenticeship last year. Today we lack the skills it would have taught.',['If we had taken it, we would have those skills now.','If we took it next year, our present skills would already have caused it.','We took it last year and now have the skills.'],'Нереализованная прошлая возможность связана с нынешним состоянием.'),
    gap('Используйте write в Past Perfect после if.','If she ___ the address down yesterday, she would know where to go now.','had written','Запись адреса помещена во вчерашнее прошлое, а знание пути — в настоящее.')
  ],
  'hb-c1-reporting-passive':[
    order('Соберите сообщение о находке, сделанной до нынешней публикации.','По сообщениям, поисковая группа уже нашла рукопись.',['The search team','is reported','to have found','the manuscript.'],'Is reported описывает нынешнее сообщение, to have found — более раннее обнаружение.'),
    choice('Что следует из сообщения, если иных подтверждений нет?','The painting is believed to have hung in the old theatre.',['Sources place the painting there in the past.','The sentence independently proves where the painting hung.','The painting must still hang there today.'],'Is believed приписывает сведения источникам, а to have hung относит событие к прошлому.')
  ],
  'hb-c1-reporting-verbs':[
    choice('Какой глагол сохраняет статус неподтверждённого обвинения?','A resident told the editor the records were altered. No check has been carried out.',['The resident alleged that the records had been altered.','The resident proved that the records had been altered.','The editor verified that the alteration took place.'],'Alleged сообщает о выдвинутом утверждении и не добавляет проверки.'),
    match('Сопоставьте реплику с подходящим описанием действия.',[['“No, I did not destroy the note.”','denied destroying it'],['“You are right: our first total was wrong.”','conceded the error'],['“Please check it again tomorrow.”','requested another check']],'Отрицание, уступка и просьба выполняют разные действия в разговоре.')
  ],
  'hb-c1-causal-terms':[
    choice('Какой термин подходит именно к обязательному условию регистрации?','A form cannot be filed without a case number. Having a number alone does not file it.',['A prerequisite','A guarantee of completion','A consequence of filing'],'Номер необходим, но его наличие само по себе не завершает процедуру.'),
    choice('Какая формулировка точно характеризует сигнал?','The team was ready but idle. A single bell set the evacuation in motion at 10:02.',['The bell triggered the evacuation.','The bell guaranteed that everybody got out.','The bell was a later consequence of the evacuation.'],'Сигнал запустил действия. Про их окончательный исход ничего не сообщается.')
  ],
  'hb-c1-thought-groups':[
    {...choice('Как отделить всё вводное условие одной границей, сохранив группу the harbour gate?','Unless the crew can reopen the harbour gate we will postpone the launch.',['Unless the crew can reopen the harbour gate / we will postpone the launch.','Unless the crew can reopen the / harbour gate we will postpone the launch.','Unless / the crew can reopen the harbour gate we will postpone the launch.'],'В первом варианте условие заканчивается целиком перед основным решением.'),ignorePunctuation:false},
    repeat('Произнесите условие целиком и отделите его от действия после rang.','When the last bell rang, the crew left.','rang','Удобная смысловая граница здесь проходит после rang. Возможны разные темп и мелодика.')
  ],
  'hb-c1-stress-pairs':[
    listen('Какую роль играет permit в прозвучавшей фразе?','We need a permit to move the sculpture.',['Название документа с обычным ударением на первом слоге','Глагол разрешения с ударением на втором слоге','Форма прошедшего времени глагола permit'],'Артикль a и конструкция need a permit указывают на существительное.'),
    repeat('Произнесите permit как глагол разрешения с ударением на втором слоге.','The rules permit visitors to sketch here.','permit','В глаголе perMIT главное ударение стоит на втором слоге.')
  ],
  'hb-c1-digression':[
    listen('Какое действие относится к текущему поручению?','Last winter, the harbour office wanted every page stamped. That reminds me how long the queue was. Back to today: scan the front page only and keep the original.',['Scan only the front page and keep the original.','Stamp every page this afternoon.','Send the original to last winter’s office.'],'Back to today завершает отступление и вводит нынешнюю инструкцию.'),
    listen('Что участники должны решить прежде всего?','The faulty latch was quite a story; I will tell you about the repair another day. To return to the agenda, we need to choose a temporary entrance before noon.',['Which temporary entrance to use','Who fixed the latch last month','Whether to publish the repair story'],'После to return to the agenda звучит решение, требуемое до полудня.')
  ],
  'hb-c1-author-distance':[
    choice('Как редактору точно передать статус слова effortless?','The leaflet promises an “effortless climb”. Our reporter visited the entrance but did not attempt the climb.',['Effortless is the leaflet’s description; the reporter did not test it.','The reporter found the whole climb effortless.','The reporter established that the leaflet was false.'],'Дано авторство обещания, а у репортёра не было наблюдения, достаточного для проверки.'),
    choice('Какое наблюдение авторы сделали сами?','Local traders call the crossing dangerous. In our two-hour count, six vehicles turned without signalling.',['Six vehicles turned without signalling during their count.','Every crossing nearby is dangerous.','All local traders took part in the count.'],'Фраза in our two-hour count явно отделяет прямое наблюдение от оценки торговцев.')
  ],
  'hb-c1-agent':[
    choice('Перепишите объявление, сохранив ответственность и условие.','Dispatch of the samples by the lab will follow receipt of payment.',['The lab will send the samples after it receives payment.','The customer will send the samples before paying.','Payment has been received and the samples have arrived.'],'Исполнитель остаётся лабораторией, а оплата — предварительным условием отправки.'),
    choice('Как упростить сообщение, если решение принято, но имя исполнителя неизвестно?','Approval has been granted. The record does not identify the approver.',['The request has been approved.','The chair approved the request personally.','The request still awaits approval.'],'Пассив сохраняет завершённость и позволяет не приписывать решение неназванному человеку.')
  ],
  'hb-c1-mediate':[
    choice('Как посреднику проверить, верно ли он понял интересы обеих сторон?','Residents object to delivery noise before seven. The bakery needs ingredients before its first production run at eight.',['You need a quiet early morning, and the bakery needs supplies by eight. Have I got both constraints right?','Residents refuse all deliveries, and the bakery wants to work at night. Is that settled?','Both groups agree that the bakery must close. Correct?'],'В пересказе сохранены две разные временные границы и оставлена возможность поправить их.'),
    listen('Какой следующий шаг предложен для совместной проверки?','Both teams need the large table, one for cutting and one for packing. Instead of allocating it for the whole week, could we test separate morning and afternoon slots on Tuesday?',['Trial different time slots on Tuesday','Give the whole week to the cutting team','Buy a new table before either team can work'],'Предлагается ограниченная проверка совместимого расписания, а окончательное решение остаётся открытым.')
  ],
  'hb-c1-lexical-prepositions':[
    gap('Впишите предлог в модели attribute a result ___ a cause.','Investigators attributed the flicker ___ a loose cable.','to','В attribute X to Y после to называют предполагаемую причину.'),
    choice('Как перестроить фразу с тем же направлением передачи?','The host provided blankets for the visiting musicians.',['The host provided the visiting musicians with blankets.','The musicians provided the host with blankets.','The blankets provided the host for the musicians.'],'Музыканты остаются получателями, а одеяла — переданными предметами.')
  ],
  'hb-c2-negation-scope':[
    choice('Какая редакция однозначно исключает причину и сохраняет само событие?','The panel did reject the bid. Price played no part in the rejection.',['The panel rejected the bid for reasons unrelated to price.','The panel did not reject the bid at all.','Price alone accounts for the rejection.'],'Явно утверждается отклонение и отделяется от вопроса цены.'),
    choice('Каков минимальный вывод, если нет иных сведений?','Not every surviving letter mentions the fire.',['At least one surviving letter does not mention the fire.','No surviving letter mentions the fire.','Exactly one surviving letter omits the fire.'],'Отрицание всеобщности даёт хотя бы одно исключение, без указания точного количества.')
  ],
  'hb-c2-relative-scope':[
    choice('Как пересказать вывод, не расширив группу?','The notebooks that bore a red stamp were seized; the record gives no account of the unstamped ones.',['The record establishes seizure of the red-stamped notebooks.','The record establishes that every notebook was seized.','The record establishes that every unstamped notebook was returned.'],'Ограничительное определение выделяет тетради с печатью. Об остальных сведений нет.'),
    choice('Какая формулировка передаёт установленный состав группы?','There are exactly two surviving casts. Both are fragile and both will stay indoors.',['The two surviving casts, both of which are fragile, will stay indoors.','Only the fragile one of the two casts will stay indoors.','Neither of the two is known to be fragile.'],'Вставное определение добавляет известное качество обоих слепков.')
  ],
  'hb-c2-ellipsis':[
    choice('Речь об одном оценщике и двух проектах. Какая редакция исключает другое прочтение?','In the phrase “Rin rates the harbour plan more highly than the bridge team”, the author means the bridge team’s plan.',['Rin rates the harbour plan more highly than she rates the bridge team’s plan.','Rin rates the harbour plan more highly than the bridge team does.','The bridge team rates Rin more highly than the harbour plan.'],'Повтор she rates даёт один субъект оценки и явно называет второй объект.'),
    choice('Речь о двух наблюдателях, которые боятся одного и того же исхода. Выберите точную фразу.','Ada fears the closure more than Mo.',['Ada fears the closure more than Mo does.','Ada fears the closure more than she fears Mo.','Ada fears Mo more than the closure.'],'Mo does восстанавливает Mo fears the closure, поэтому сравниваются наблюдатели.')
  ],
  'hb-c2-idiom-force':[
    choice('Как точно передать оценку рецензента?','Getting the damaged film back on screen was little short of a triumph.',['The restoration was judged very nearly a triumph.','The screening was explicitly prohibited.','The film ran for only a few minutes.'],'Little short of усиливает высокую оценку и не описывает длительность.'),
    choice('Какой заголовок сохраняет границу вывода?','The inquiry identifies serious delays but stops short of accusing the contractor of fraud.',['Inquiry documents delays without levelling a fraud charge.','Inquiry proves the contractor committed fraud.','Inquiry clears the contractor of every possible offence.'],'Формулу stops short of нельзя превращать ни в обвинение, ни в полное оправдание.')
  ],
  'hb-c2-metaphor':[
    choice('Какая проверка отличит утечку от задержки в метафоре потока заявок?','The director says applications “leak out” between desks. A colleague thinks they simply wait there.',['Track whether the same applications eventually reappear or disappear before the next stage.','Count how often the director uses a water metaphor.','Ask whether both desks have space for a glass of water.'],'Сопоставление одних и тех же заявок отличит выпадение из процесса от ожидания.'),
    choice('Как перефразировать оценку lifeline без добавления недоказанной гарантии?','The review calls a grant the theatre’s lifeline; the accounts show it paid the winter rent.',['The grant covered rent the theatre depended on that winter.','The grant guarantees permanent financial security.','The grant proves ticket sales can never recover.'],'Оплата аренды обосновывает конкретную зависимость в названный период.')
  ],
  'hb-c2-homophone-repair':[
    listen('Редактор сомневается в значении услышанного слова. Какое уточнение решает проблему?','The speaker says the new panel will complement the mural. You need to know whether it completes the design or merely praises it.',['Do you mean it completes the design, or that someone is praising it?','Could you pronounce every English vowel more slowly?','Should the mural be moved to another room?'],'Две смысловые переформулировки позволяют выбрать нужное значение без требования различать одинаково звучащие слова.'),
    repeat('Озвучьте точное уточнение, пояснив смысл ключевого слова.','Do you mean cite, as in quote a source?','cite','Короткое пояснение quote a source отличает cite от site даже при одинаковом звучании.')
  ],
  'hb-c2-parenthetical-voice':[
    choice('Какая версия подходит для чтения вслух аудитории, которая не видит кавычек?','The witness used “deliberate”. The editor alone considers that word too strong.',['The witness called it deliberate. In my view as editor, that word is too strong.','The witness called it deliberate and said her own word was too strong.','The editor and witness both called it accidental.'],'Явная смена говорящего сохраняет разные источники двух оценок.'),
    repeat('При чтении голосом выделите короткую ремарку in her words.','The crossing was, in her words, entirely avoidable.','avoidable','Выделить вставку можно границами ритмической группы. При необходимости источник уже назван словами in her words.')
  ],
  'hb-c2-withdrawal':[
    listen('Какая позиция сохраняется после поправки?','I retract the claim that the file was removed on purpose. The access log still shows it was removed at eleven. Who pressed the key remains open.',['The file was removed at eleven; intention and identity are unresolved.','Removal and timing have both been withdrawn.','The speaker still accuses a named person of deliberate removal.'],'Отозвано утверждение об умысле. Журнал подтверждает удаление и время; лицо остаётся неизвестным.'),
    listen('Что именно говорящий предлагает исправить в протоколе?','Leave the quotation as it stands. My correction concerns who said it: the recording identifies the deputy, not the chair.',['Attribute the existing quotation to the deputy.','Remove the quotation altogether.','Change its wording but keep the chair as speaker.'],'Текст сохраняется, а исправление касается только авторства.')
  ],
  'hb-c2-narrator':[
    choice('Какая интерпретация опирается на конкретную деталь?','“They could choose anyone,” I shrugged, rubbing out my practice signature for the appointment letter.',['The rehearsed signature complicates the show of indifference.','The narrator has definitely received the appointment.','The letter is a forgery made by the committee.'],'Репетиция подписи ставит под сомнение демонстративное равнодушие, но ещё не устанавливает исход назначения.'),
    choice('Какой дополнительный фрагмент сильнее всего подкрепил бы именно сомнение в беспристрастности рассказчика?','He calls himself an impartial judge of the contest.',['He paid for the winning entry and kept that connection from the panel.','He named the date and venue correctly.','He used a blue pencil for all entries.'],'Скрытая заинтересованность непосредственно касается критерия беспристрастности.')
  ],
  'hb-c2-plain-policy':[
    choice('Что сообщить слушателю с подтверждением, которое пришло после полуночи?','Entry after midnight requires a night pass, except for guests whose booking was confirmed before midnight. The guest has no night pass.',['You need a night pass because confirmation arrived after midnight.','Any booking confirmation waives the night pass.','All guests are denied entry even with a night pass.'],'Исключение зависит от времени подтверждения, поэтому к этому гостю применяется обычное правило.'),
    choice('Какая редакция даёт те же исходы во всех трёх случаях?','Borrowers pay a fee unless they return the key the same day and can show a receipt.',['Pay the fee unless you both return the key today and show your receipt.','Showing a receipt always waives the fee.','Returning the key today always waives the fee.'],'Оба условия освобождения сохранены и соединены and.')
  ],
  'hb-c2-loaded-question':[
    choice('Как ответить, если передачи авторских прав не было и обсуждалась только лицензия?','“Why did your group sell the copyright?”',['We agreed a licence; ownership stayed with the artists. Which licence term concerns you?','We sold it because the offer was good.','No one should ever ask about copyright.'],'Ответ поправляет предпосылку о продаже и приглашает обсудить проверяемое условие.'),
    listen('Какую предпосылку исправляет участница?','You asked why we hid the trial date. We posted it on the public noticeboard in May. The issue you raise may be whether everyone saw that notice.',['That the date was deliberately concealed','That there was a noticeboard in May','That every resident definitely saw the notice'],'Сообщение о публикации отвечает на предпосылку о сокрытии, а охват аудитории оставляет открытым.')
  ],
  'hb-c2-analogy':[
    choice('Как проверить перенос вывода из аналогии?','A fund is described as “an umbrella”, so a speaker concludes it covers every loss.',['Which losses are included in the fund’s terms, and which are excluded?','How large was the first physical umbrella?','Which colour best represents certainty?'],'Сильный вывод касается объёма покрытия. Его проверяют по условиям фонда.'),
    choice('Какая реплика выделяет общий признак и предел сравнения?','A moderator likens editing a shared archive to pruning a tree and argues that removing any disputed file always improves it.',['Both activities involve selection. What shows that removing this particular file would improve the archive?','Archives are made of metal, so selection cannot matter.','The analogy itself proves every deletion is beneficial.'],'Реплика признаёт общий принцип отбора и просит основание для конкретного удаления.')
  ]
};
