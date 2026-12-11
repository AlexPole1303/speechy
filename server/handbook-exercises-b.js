import {choice,gap,listen,match,order,repeat} from './handbook-exercise-types.js';

export const bExercises = {
  'hb-b1-duration':[
    gap('Выберите for или since, сохранив смысл начальной точки.','We have shared this studio ___ last October.','since','Last October указывает начало периода.'),
    choice('Какой участник всё ещё работает в музее?','Ben: I worked there for a year and left. Ira: I have worked there for a year and my next shift is tomorrow.',['Ira','Ben','Neither of them'],'У Иры период работы продолжается, что подтверждает и завтрашняя смена.')
  ],
  'hb-b1-relative':[
    gap('Впишите who, which или whose.','Please call the visitor ___ bag is still on the coach.','whose','Сумка принадлежит посетителю, поэтому нужна форма whose.'),
    choice('Какую коробку надо открыть?','Open the box which has a yellow label. Leave the yellow box with the white label closed.',['The one with the yellow label','Every yellow box','The one with the white label'],'Определительная часть which has a yellow label описывает наклейку, а не цвет коробки.')
  ],
  'hb-b1-deduction':[
    choice('Какая реплика соответствует слабой подсказке?','There is a light upstairs. Two people live there and either could be home.',['It might be Sal.','It must be Sal.','It can’t be Sal.'],'Свет совместим с обеими версиями и только допускает Сэл.'),
    gap('Впишите must, might или can’t для исключённой версии.','That ___ be today’s rehearsal: it was cancelled and the hall is locked.','cannot','Отмена и закрытый зал исключают репетицию.',['can’t',"can't"])
  ],
  'hb-b1-feelings':[
    gap('Поставьте прилагательное от excite в форму, описывающую чувство болельщиков.','The fans were ___ about meeting the players.','excited','Болельщики испытывают волнение, поэтому подходит excited.'),
    choice('Как описать воздействие маршрута на путешественников?','After the final climb, everyone needed a long rest.',['The climb was tiring.','The climb was tired of the walkers.','The walkers were tiresome to the hill.'],'Tiring описывает то, что вызвало усталость.')
  ],
  'hb-b1-phrasal-objects':[
    order('Замените the photograph на it и соберите просьбу.','Pick the photograph up, please.',['Pick','it','up,','please.'],'В разделяемом pick up короткое местоимение ставится между pick и up.',['Please pick it up']),
    choice('Как заменить the twins местоимением?','We look after the twins on Sundays.',['We look after them on Sundays.','We look them after on Sundays.','We after look them on Sundays.'],'В look after объект остаётся после after.')
  ],
  'hb-b1-compound-stress':[
    listen('Что здесь означает сочетание со словом black?','Our guide spotted a blackbird. It was the same species she had shown us in the bird book.',['Название определённого вида птицы','Любую вещь чёрного цвета','Цвет книги о птицах'],'Уточнение о виде подтверждает составное название blackbird.'),
    repeat('Повторите название сооружения для растений. В greenhouse выделите первую часть.','The greenhouse protects the young plants.','greenhouse','В составном названии теплицы обычно выделяется green.')
  ],
  'hb-b1-word-family-stress':[
    listen('Какое родственное слово прозвучало и какой у него ударный слог?','Photographer. Photographer.',['Photographer, второй слог','Photograph, первый слог','Photographic, третий слог'],'В photographer ударение приходится на второй слог.'),
    repeat('Повторите фразу и сохраните ударение в photographic.','We found photographic evidence of the damage.','photographic','В photographic выделяется слог graph.')
  ],
  'hb-b1-decision':[
    listen('Какое действие утверждено?','Mo suggested renting chairs. We left that open, but we agreed to borrow the tables from the school.',['Borrow the tables','Rent the chairs','Borrow both chairs and tables'],'We left that open оставляет вопрос о стульях нерешённым.'),
    listen('Что ещё предстоит проверить?','The tour date is fixed for Tuesday. I will find out if the museum can take us in the afternoon.',['Whether the museum has an afternoon slot','Whether the tour is on Tuesday','Whether to cancel every visit'],'Дата уже зафиксирована. Обещание find out касается дневного времени музея.')
  ],
  'hb-b1-reference':[
    choice('К чему относится this в последней фразе?','The delivery van got stuck at the bridge. This delayed the first lesson.',['The van getting stuck','The first lesson ending','The existence of a bridge by itself'],'This отсылает к событию задержки фургона.'),
    choice('Что разложили, чтобы просушить?','Our gloves were under a thick coat. We spread them out to dry.',['The gloves','The coat','Both the coat and a scarf'],'Them согласуется с множественным gloves.')
  ],
  'hb-b1-scene':[
    gap('Поставьте wait в Past Continuous для подлежащего we.','We ___ at the gate when the driver called.','were waiting','Длительное ожидание образует фон для звонка.'),
    choice('Какая первая строка соответствует порядку событий?','The rain began halfway through the meal.',['We were eating when it started to rain.','We began eating only after the rain stopped.','It had not rained at any time during the meal.'],'Were eating показывает, что дождь начался в процессе еды.')
  ],
  'hb-b1-preferences':[
    gap('Впишите walk в форму после would rather.','I would rather ___ along the canal today.','walk','После would rather здесь нужна начальная форма без to.'),
    choice('Какой вариант учитывает оба пожелания?','Lina wants to hear live music. Max wants to be away from the loud speakers.',['Let’s listen from the seats at the back.','Let’s stand next to the speakers.','Let’s skip the music and go home.'],'Задние места сохраняют возможность слушать концерт на расстоянии от колонок.')
  ],
  'hb-b1-time-prepositions':[
    gap('Впишите by или until.','The courier needs the finished parcel no later than five. Have it ready ___ five.','by','By five задаёт крайний срок готовности.'),
    choice('Когда можно отправить файл?','Send the file by 17:00. You finish it at 15:00.',['At 15:00, before the deadline','Only after 17:00','Only exactly at 17:00'],'By задаёт крайнюю границу и допускает более раннюю отправку.')
  ],
  'hb-b2-modal-past':[
    choice('Какое предложение выражает сожаление о пропущенной возможности?','The final bus left while I was still packing. I wish I had packed earlier.',['I should have packed earlier.','I must have packed early.','I could not possibly have packed at all.'],'Should have в этой ситуации оценивает несостоявшееся более раннее действие.'),
    gap('Оставьте версию открытой. Впишите might или must и следующее have.','We have no proof. A loose wire ___ caused the brief interruption.','might have','Отсутствие основания для сильного вывода и инструкция о возможной версии задают might have.')
  ],
  'hb-b2-services':[
    order('Соберите сообщение о ремонте, выполненном мастером.','Клиент вчера отдал молнию в починку.',['I had','my zip','repaired','yesterday.'],'Had + объект + repaired сообщает о полученной услуге.',['Yesterday I had my zip repaired']),
    choice('Какое утверждение следует из слов хозяйки?','I had the portrait framed by a local craftsperson.',['A craftsperson put a frame around it.','The owner painted a new portrait.','The owner trained the craftsperson to paint.'],'By a local craftsperson прямо называет исполнителя работы по оформлению.')
  ],
  'hb-b2-reported-questions':[
    order('Составьте вежливый вопрос с началом Do you know.','Вы хотите узнать, когда закрывается архив.',['Do you know','when','the archive','closes?'],'Во встроенной части when the archive closes используется прямой порядок слов.'),
    choice('Как передать просьбу уточнить наличие доступа?','Her exact words were “Is the side gate open?”',['She asked whether the side gate was open.','She said the side gate was definitely open.','She asked why the side gate had been painted.'],'Whether сохраняет содержание исходного вопроса с ответом yes или no.')
  ],
  'hb-b2-collocations':[
    gap('Выберите make или do в сочетании с research.','Before ordering new cloth, we need to ___ some research.','do','Обычное сочетание при выборе из make и do — do research.'),
    match('Подберите естественный глагол в данных сочетаниях.',[['___ a decision','make'],['___ your best','do'],['___ attention','pay']],'В нейтральном английском употребляют make a decision, do your best и pay attention.')
  ],
  'hb-b2-connotation':[
    choice('Как похвалить её любознательность в рекомендации?','She asks thoughtful questions and investigates things carefully.',['She is inquisitive.','She is meddlesome.','She is nosy.'],'Inquisitive соответствует положительному описанию. Два других слова обычно выражают неодобрение.'),
    choice('Какая деталь делает слово stubborn упрёком?','The reviewer writes, “His stubborn refusal to change the schedule…”',['He ignored clear evidence that the route was closed.','The refusal saved a child from danger and the writer praised it.','The reviewer explicitly offered no criticism of the refusal.'],'Игнорирование существенного факта поддерживает отрицательную оценку упрямства.')
  ],
  'hb-b2-weak-forms':[
    listen('Какое короткое слово связывает количество и предмет?','We need a pair of gloves for the evening shift.',['of','at','from'],'В a pair of gloves количество связано с предметом через of.'),
    repeat('Повторите строку в удобном темпе, сохраняя короткие to и for.','Take it to the desk for collection.','collection','Сохраните оба служебных слова. В связной речи степень их редукции варьируется.')
  ],
  'hb-b2-contrast-stress':[
    choice('Какую поправку делает собеседник? Выделение обозначено прописными буквами.','Did Leo print the map? — Leo printed the GUIDE.',['Исправляет предмет печати','Исправляет имя исполнителя','Отрицает, что что-либо печатали'],'Guide заменяет map, исполнитель и действие повторяются.'),
    repeat('Поправьте день встречи. В ответе выделите Friday.','We are meeting on Friday.','Friday','Чтобы исправить день, перенесите смысловое ударение на Friday. Написание фразы остаётся обычным.')
  ],
  'hb-b2-positions':[
    listen('Кто беспокоится именно о расходах?','The gardener wants a shorter hose because it is lighter. The treasurer also wants a shorter hose, but only to cut the cost.',['The treasurer','The gardener','Both of them for the same reason'],'Финансовый аргумент приписан казначею, а садовник говорит о весе.'),
    listen('Какую позицию рассказчик оставляет за собой?','My colleague says the station is too far away. As for me, the distance is fine. I object to the lack of shelter.',['The station needs shelter.','The station must move closer.','The present shelter is too expensive.'],'В части после as for me названа нехватка укрытия.')
  ],
  'hb-b2-eligibility':[
    choice('Кто может войти по указанному правилу?','Use either a day pass or a membership card. Everyone must also show photo ID.',['A visitor with a day pass and photo ID','A visitor with both passes but no photo ID','A visitor with photo ID alone'],'Один пропуск подходит, но фотоудостоверение обязательно для всех.'),
    choice('Какая заявка проходит по исключению?','Late entries are refused unless the organiser sent a written extension before the deadline.',['An entry submitted late with a written extension issued the previous day','A late entry with a friend’s verbal promise','A late entry with a request for extra time sent after the deadline'],'Сходятся оба условия исключения: письменное продление и его выдача до срока.')
  ],
  'hb-b2-complaint':[
    choice('Какое описание проще проверить по заказу и накладной?','You ordered six blue bowls and received four.',['Order 19 lists six blue bowls; the parcel contained four.','You never get anything right.','The parcel looked disappointing.'],'Числа, цвет и номер позволяют проверить конкретное несоответствие.'),
    order('Составьте просьбу доставить недостающую деталь.','Сама лампа исправна. Нужна только недостающая ножка.',['Could you','send','the missing foot','for the lamp?'],'Просьба указывает ровно ту деталь, которая нужна.')
  ],
  'hb-b2-turn-taking':[
    choice('Как вернуть разговор к нерешённому вопросу?','The team has settled the room and drifted into discussing snacks. Transport is still undecided.',['We have a room. Could we come back to how everyone will get there?','Good, the transport is settled too.','Let’s put every decision on hold until we buy snacks.'],'Реплика сохраняет принятую часть и прямо возвращает открытый вопрос о транспорте.'),
    listen('Кому сейчас передали слово?','We will hear from the designer later. For now, Dev, could you talk us through the figures you collected?',['Dev','The designer','Both speakers at once'],'For now и обращение по имени назначают следующего говорящего.')
  ],
  'hb-b2-articles-reference':[
    choice('Какая редакция сохраняет вывод о категории в целом?','The author is describing a general need of urban trees, without referring to an earlier list of trees.',['Urban trees need room for their roots.','The two urban trees outside my door need water.','Those urban trees were planted yesterday.'],'Нулевой артикль с urban trees позволяет описать категорию.'),
    gap('Повторно назовите конкретную группу. Впишите the или some, выбрав определённую группу целиком.','Three technicians inspected the bell. Later, ___ three technicians signed the same form.','the','The three technicians возвращает к тем же трём людям.')
  ]
};
