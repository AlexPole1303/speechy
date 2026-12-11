export const b1Chapters = [
  {
    key:'duration', skill:'grammar', title:'Как давно это продолжается',
    aliases:['present perfect','since for','длительность','с какого времени'], goal:'Связать начальную точку или длительность с состоянием, которое продолжается сейчас.',
    paragraphs:['Когда состояние началось раньше и всё ещё сохраняется, удобно использовать Present Perfect. Since вводит начальную точку, например since May. For указывает длину периода, например for three months.','Закончившийся период можно описать в Past Simple. Фраза I lived there for a year сама по себе описывает прошлый период, тогда как I have lived here for a year в обычном контексте включает настоящий момент.'],
    examples:[['I have known Omar since primary school.','Я знаю Омара с начальной школы.'],['She has had that bike for two years.','Этот велосипед у неё уже два года.']],
    mistake:['I know Nia since 2020.','Для продолжающегося знакомства скажите I have known Nia since 2020.'],
    check:['Опишите продолжающееся состояние. We have owned the shop ___ six years.',['since','for','ago'],1,'Six years задаёт длительность.']
  },
  {
    key:'relative', skill:'grammar', title:'Уточнить, о каком человеке или предмете речь',
    aliases:['relative clauses','who which whose','относительные придаточные','чей'], goal:'Опознать нужного человека или предмет по действию или принадлежности.',
    paragraphs:['После существительного можно добавить описание. Who связывает человека с его действием, which — вещь с её свойством или действием. В определительных придаточных часто подходит и that.','Whose показывает принадлежность. В the neighbour whose dog barked после whose назван пёс, а его хозяин — сосед. Не добавляйте отдельное he на место, которое уже занимает who.'],
    examples:[['The person who found my wallet left a note.','Человек, который нашёл мой кошелёк, оставил записку.'],['I know the woman whose cat sleeps here.','Я знаю женщину, чья кошка спит здесь.']],
    mistake:['The boy who he brought the cake is here.','В придаточной части who уже играет роль подлежащего. Уберите he.'],
    check:['Нужно назвать человека, которому принадлежит лодка. The man ___ boat is red is my uncle.',['who','which','whose'],2,'После пропуска стоит принадлежащий ему предмет boat.']
  },
  {
    key:'deduction', skill:'grammar', title:'Must, might и can’t в догадках',
    aliases:['modal verbs','модальные глаголы','must might can’t','предположение','степень уверенности'], goal:'Передать, насколько вы уверены в объяснении происходящего.',
    paragraphs:['Когда вы делаете вывод по признакам, must показывает сильную уверенность, а might или may оставляет версию среди возможных. После модального глагола ставится начальная форма.','Can’t в таком контексте исключает версию. Определяйте силу вывода по сведениям, которые действительно есть у говорящего. Без достаточных оснований уместнее might.'],
    examples:[['That might be Noor’s coat. Hers is green too.','Возможно, это пальто Нур. Её пальто тоже зелёное.'],['That can’t be my case. Mine is at home.','Это точно не мой футляр. Мой дома.']],
    mistake:['It must be hers, если вы знаете только, что ей нравится этот цвет.','В такой ситуации цвет лишь допускает версию. It might be hers передаёт эту неопределённость.'],
    check:['У двери незнакомый зонт, а свой вы держите в руке. Как исключить версию, что это ваш единственный зонт?',['It must be mine.','It can’t be mine.','It might be mine.'],1,'Местонахождение вашего единственного зонта исключает эту версию.']
  },
  {
    key:'feelings', skill:'vocab', title:'Bored или boring',
    aliases:['ed ing adjectives','interested interesting','прилагательные эмоции','скучно'], goal:'Различить чувство человека и впечатление, которое что-то производит.',
    paragraphs:['В паре bored и boring слово bored описывает того, кто испытывает скуку. Boring описывает того или то, что вызывает это чувство. По той же схеме различаются interested и interesting.','Человек может оказаться по обе стороны. An interested speaker заинтересован сам, а an interesting speaker вызывает интерес у других. Выбирайте форму по смыслу.'],
    examples:[['The walk was tiring, so we were tired.','Прогулка была утомительной, поэтому мы устали.'],['I was surprised by the surprising result.','Неожиданный результат удивил меня.']],
    mistake:['I am boring, когда хотите сказать, что вам скучно.','I am bored описывает ваше чувство. I am boring означает, что другие скучают из-за вас.'],
    check:['Everyone wanted to hear more. The guide was ___.',['interested in the visitors','interesting to listen to','bored by the visitors'],1,'Желание слушать дальше описывает интерес аудитории к экскурсоводу.']
  },
  {
    key:'phrasal-objects', skill:'vocab', title:'Куда поставить it во фразовом глаголе',
    aliases:['phrasal verbs','turn off pick up','фразовые глаголы','местоимение'], goal:'Поставить предмет или короткое местоимение в подходящее место.',
    paragraphs:['У некоторых фразовых глаголов полное существительное допускает два положения. Можно сказать turn off the light или turn the light off. Для короткого местоимения в этом значении выберите turn it off.','Проверяйте конкретный глагол. У look after в значении «присматривать» объект идёт после after, в том числе в look after him.'],
    examples:[['Pick the tickets up on your way home.','Забери билеты по дороге домой.'],['Please look after them until Friday.','Пожалуйста, присмотри за ними до пятницы.']],
    mistake:['Please turn off it.','В этом употреблении turn off ставит it между глаголом и частицей. Получится Please turn it off.'],
    check:['Замените the radio на it в Turn the radio down.',['Turn down it.','Turn it down.','Turn down to it.'],1,'В разделяемом turn down короткое местоимение ставится в середине.']
  },
  {
    key:'compound-stress', skill:'pronunciation', title:'Одно название или описание',
    aliases:['compound stress','compound nouns','blackbird greenhouse','ударение в сложных словах'], goal:'Разделить значение составного названия и свободного описания.',
    paragraphs:['В английском знакомое сочетание может стать отдельным названием. A greenhouse — теплица, а a green house — дом зелёного цвета. В нейтральном произношении у названия greenhouse обычно выделяется первая часть.','У сложных слов есть разные модели ударения. При сомнении проверьте знакомое название и смысл фразы. По одному только положению ударения нельзя решить каждый случай.'],
    examples:[['The tomatoes grow in a greenhouse.','Помидоры растут в теплице.'],['They painted the house green. Now it is a green house.','Они покрасили дом в зелёный. Теперь это зелёный дом.']],
    mistake:['A blackbird — любая чёрная птица.','Blackbird называет конкретную птицу, чёрного дрозда. A black bird может принадлежать к разным видам.'],
    check:['Описывают обычный жилой дом и уточняют цвет краски. Как записать сочетание?',['A greenhouse','A green house','A glasshouse'],1,'Дом зелёного цвета описывают прилагательным green перед house.']
  },
  {
    key:'word-family-stress', skill:'pronunciation', title:'Как меняется ударение в семье слов',
    aliases:['word stress','word family','photograph photography','ударение','производные слова'], goal:'Удержать ударение в производном слове при смене его формы.',
    paragraphs:['У родственных английских слов ударение может перемещаться. Сравните PHO-to-graph и pho-TOG-ra-pher. У фотографа сильнее второй слог, хотя написание начала почти не меняется.','В pho-to-GRAPH-ic выделяется уже другой слог. Тренируйте нужное слово вместе с короткой фразой. По этой семье можно увидеть сдвиг, но у других суффиксов поведение отличается.'],
    examples:[['The photograph is on the wall.','Фотография висит на стене.'],['The photographer kept the original.','Фотограф оставил у себя оригинал.']],
    mistake:['PHO-to-graph-er с тем же ударением, что в photograph.','В photographer ударение переходит на второй слог.'],
    check:['Какое слово имеет главное ударение на первом слоге?',['Photographic','Photographer','Photograph'],2,'В photograph главное ударение падает на начальный слог.']
  },
  {
    key:'decision', skill:'listening', title:'Предложение или принятое решение',
    aliases:['meeting decision','suggestion agreement','совещание','решение','предложение'], goal:'Услышать, что действительно утвердили после обсуждения.',
    paragraphs:['Фразы We could и How about вводят возможный вариант. Упоминание места или даты ещё не означает, что собеседники его согласовали.','Ищите явное подтверждение вроде We agreed to или So that’s settled. Если говорящий обещал проверить возможность, решение остаётся открытым.'],
    examples:[['We could use the hall, but we agreed to meet outside.','Мы могли бы использовать зал, но договорились встретиться на улице.'],['I’ll check the cost and get back to you.','Я уточню стоимость и сообщу вам.']],
    mistake:['We might move the meeting = встречу точно перенесли.','Might оставляет перенос возможностью. Для принятого решения нужно подтверждение.'],
    check:['The library was suggested. In the end we booked the café. Где состоится встреча по принятому решению?',['At the library','At the café','At both places'],1,'Booked сообщает о состоявшемся бронировании кафе.']
  },
  {
    key:'reference', skill:'reading', title:'К чему относятся it, they и this',
    aliases:['reference words','pronouns','it they this','местоимения','отсылка'], goal:'Найти, о каком предмете или событии говорит следующее предложение.',
    paragraphs:['Местоимение может отсылать к уже названному предмету. Сначала проверьте число, а затем смысл действия. Самое близкое слово не всегда подходит.','This в начале нового предложения иногда указывает на целое событие. Проверьте, можно ли заменить this словами «тот факт, что…» и сохранить смысл.'],
    examples:[['The flowers were in a box. They needed water.','Цветы лежали в коробке. Им нужна была вода.'],['The last bus left early. This caused a problem.','Последний автобус ушёл раньше. Это создало проблему.']],
    mistake:['В The keys were near a photo. They were heavy слово they обозначает фотографию.','They указывает на предметы во множественном числе. Здесь подходят keys.'],
    check:['The lamp fell off the table. It broke into pieces. Что разбилось при падении?',['The lamp','The floor','The pieces'],0,'Падающим предметом была лампа, к ней относится it.']
  },
  {
    key:'scene', skill:'writing', title:'Фон и событие в коротком рассказе',
    aliases:['past continuous','past simple','while when','фон повествования','рассказ'], goal:'Показать, что уже происходило в момент нового события.',
    paragraphs:['Для действия, которое находилось в процессе в прошлый момент, подойдёт was или were с формой на -ing. На таком фоне одиночное событие часто выражают в Past Simple.','Выбор времени задаёт картину событий. When и while помогают связать части, но сами по себе не назначают грамматическое время. Сначала решите, что длилось, а что случилось в этот момент.'],
    examples:[['I was making soup when the lights went out.','Я готовил суп, когда погас свет.'],['While we were waiting for the bus, a fox crossed the road.','Пока мы ждали автобус, дорогу перебежала лиса.']],
    mistake:['I made soup and then the lights went out, если нужно сказать, что готовка ещё продолжалась.','Последовательность с then смещает смысл. Was making показывает незавершённое в тот момент действие.'],
    check:['Рисование уже шло, когда зазвонил телефон. Какая фраза это передаёт?',['I drew a picture after the phone rang.','I was drawing when the phone rang.','I drew a picture and then bought a phone.'],1,'Was drawing задаёт фон для одиночного rang.']
  },
  {
    key:'preferences', skill:'conversation', title:'Как договориться с учётом предпочтений',
    aliases:['rather prefer','preferences','would rather','выбор занятия','предпочтения'], goal:'Назвать своё предпочтение и учесть пожелание партнёра.',
    paragraphs:['I’d rather stay in называет предпочтение и сочетается с начальной формой глагола. I’d prefer to stay in передаёт близкий смысл и обычно требует to.','Чтобы план учитывал обоих, перескажите одно важное пожелание собеседника и предложите вариант, который ему соответствует. Затем дайте возможность согласиться или изменить предложение.'],
    examples:[['I’d rather go somewhere quiet.','Я бы предпочёл тихое место.'],['You want to walk, so how about the riverside path?','Ты хочешь прогуляться. Может, пройдёмся вдоль реки?']],
    mistake:['I’d rather to cycle.','После would rather в этой конструкции достаточно начальной формы cycle.'],
    check:['Друг хочет быть на воздухе, а вы хотите посидеть. Какой ответ учитывает оба пожелания?',['Let’s stand inside the station.','How about sitting on a bench in the park?','We must run indoors.'],1,'Скамейка позволяет сидеть, парк — оставаться на воздухе.']
  }
];
