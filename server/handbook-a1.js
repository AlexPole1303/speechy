// Each row contains an objective, two explanations, bilingual examples, a misconception and a self-check.
export const a1Chapters = [
  {
    key:'identity', skill:'grammar', title:'I am, you are, she is',
    aliases:['verb to be','am is are','глагол быть','представиться'], goal:'Представиться и узнать, кто перед вами.',
    paragraphs:['В сообщении о человеке возраст, имя или профессия связываются с подлежащим через be. Выберите am после I, is после he или she и are после you, we или they.','Чтобы уточнить, кто перед вами, поставьте форму be перед человеком. В кратком утвердительном ответе сохраните полную форму глагола.'],
    examples:[['I am a student.','Я учусь.'],['Are you the new coach? Yes, I am.','Вы новый тренер? Да.']],
    mistake:['She my sister.','В английской фразе нужна связка. Скажите She is my sister.'],
    check:['Представьте двух новых соседей. Какую форму вставить в They ___ my neighbours?',['am','are','is'],1,'They относится к нескольким людям и сочетается с are.']
  },
  {
    key:'there', skill:'grammar', title:'There is и there are',
    aliases:['there is there are','есть','место','единственное множественное число'], goal:'Сказать, что находится в комнате, и уточнить количество.',
    paragraphs:['Когда вы впервые упоминаете предмет в каком-то месте, начните с There is или There are. В нейтральной письменной фразе один предмет сочетается с is, несколько — с are.','Если предмет уже известен и нужно назвать его место, начните с самого предмета. The bag is under the desk отвечает на вопрос о конкретной сумке.'],
    examples:[['There is a lamp by the bed.','У кровати стоит лампа.'],['There are three cups on the shelf.','На полке три чашки.']],
    mistake:['There are a chair by the door.','Один стул требует единственного числа. There is a chair by the door.'],
    check:['Как впервые сообщить о двух окнах в комнате?',['There is two windows.','They are my windows.','There are two windows.'],2,'После there нужно are, поскольку окон два.']
  },
  {
    key:'now', skill:'grammar', title:'Что происходит прямо сейчас',
    aliases:['present continuous','present progressive','настоящее длительное','-ing','сейчас'], goal:'Описать видимое действие в момент речи.',
    paragraphs:['Для действия, которое происходит сейчас, соедините am, is или are с формой на -ing. В описании картинки это помогает ответить на вопрос What is happening?','В вопросе поменяйте местами be и подлежащее. Форму на -ing оставьте на месте. В коротком ответе достаточно формы be.'],
    examples:[['Mia is drawing a cat.','Мия рисует кошку.'],['Are they running? Yes, they are.','Они бегут? Да.']],
    mistake:['I watching the birds.','Добавьте форму am. Получится I am watching the birds.'],
    check:['На ваших глазах мальчик моет велосипед. Какая подпись подходит?',['He washes it every week.','He is washing his bike.','He is wash his bike.'],1,'Is washing описывает действие, которое видно сейчас.']
  },
  {
    key:'family', skill:'vocab', title:'Кто кому приходится',
    aliases:['family members','семья','siblings','parents','relatives'], goal:'Описать родственную связь с точки зрения выбранного человека.',
    paragraphs:['Mother и father называют по одному родителю, parents — родителей. Sister и brother описывают людей с общим родителем. Чтобы не перепутать связь, начните с имени человека, о котором спросили.','В сочетании Lena’s son имя перед ’s показывает, чей это сын. Для ребёнка сестры или брата существуют отдельные слова niece и nephew.'],
    examples:[['Tom is my mother’s brother. He is my uncle.','Том — брат моей мамы. Он мой дядя.'],['My sister has a daughter. She is my niece.','У моей сестры есть дочь. Она моя племянница.']],
    mistake:['My parents are my relatives, so relatives means parents.','Relatives — все родственники, а слово parents обозначает родителей.'],
    check:['Eva is the sister of my father. Кем Эва приходится мне?',['My cousin','My aunt','My niece'],1,'Сестра одного из родителей — aunt.']
  },
  {
    key:'portions', skill:'vocab', title:'Чашка, стакан и бутылка',
    aliases:['food and drink','a glass of','a bottle of','порции','напитки'], goal:'Указать количество напитка и подходящую ёмкость.',
    paragraphs:['A glass of water означает стакан воды. Слово перед of задаёт меру, а слово после него называет содержимое. Так же устроены a cup of tea и a bottle of milk.','Чтобы назвать две порции, измените слово перед of. В two cups of tea две чашки, а слово tea сохраняет форму. В меню отдельно можно услышать two teas о двух заказах.'],
    examples:[['One bottle of water, please.','Одну бутылку воды, пожалуйста.'],['I need two glasses of milk.','Мне нужны два стакана молока.']],
    mistake:['Two cup of coffee, please.','При числе two поставьте cups во множественное число.'],
    check:['В списке указаны три бутылки сока. Как это записать?',['Three bottles of juice','Three bottle of juices','A bottle of three'],0,'Считают бутылки, поэтому число three относится к bottles.']
  },
  {
    key:'word-beat', skill:'pronunciation', title:'Ударный слог в знакомом слове',
    aliases:['word stress','syllables','словесное ударение','слоги','hotel','teacher'], goal:'Найти ударный слог в коротком слове и произнести слово целиком.',
    paragraphs:['В слове из двух слогов один обычно выделяется. В hotel сильнее второй слог, в teacher — первый. Проговорите слово целиком, затем отбейте рукой только ударный слог.','Заглавные буквы в записи ho-TEL показывают ударение для упражнения. В обычном тексте обе части пишутся привычным способом. Слушайте конкретное слово, поскольку количество букв не показывает место ударения.'],
    examples:[['The hotel is open.','Гостиница открыта.'],['My teacher is here.','Мой учитель здесь.']],
    mistake:['HO-tel','В английском hotel ударение падает на второй слог. Произнесите ho-TEL одним словом.'],
    check:['Где ударение в слове teacher?',['На обоих слогах поровну','На втором слоге','На первом слоге'],2,'В слове TEA-cher выделяется первый слог.']
  },
  {
    key:'plural-sounds', skill:'pronunciation', title:'Как звучит окончание множественного числа',
    aliases:['plural endings','окончание s','/s/','/z/','/ɪz/','множественное число'], goal:'Расслышать окончание и отличить один предмет от нескольких.',
    paragraphs:['У cats окончание слышится как /s/, а у dogs — как /z/. Количество слогов здесь сохраняется. Обе формы передают множественное число.','После шипящих и свистящих звуков часто появляется дополнительный слог, как в buses и boxes. Ориентируйтесь на последний звук исходного слова.'],
    examples:[['The cats are outside.','Кошки на улице.'],['The boxes are blue.','Коробки синие.']],
    mistake:['В слове books два слога, потому что на конце есть -s.','Books произносится одним слогом. В boxes окончание действительно образует дополнительный слог.'],
    check:['В каком слове окончание добавляет слог?',['Cups','Buses','Dogs'],1,'В buses между конечным /s/ основы и окончанием появляется гласный.']
  },
  {
    key:'spelling', skill:'listening', title:'Имя по буквам',
    aliases:['spelling names','alphabet','алфавит','по буквам','double letter'], goal:'Записать имя, когда собеседник произносит буквы по одной.',
    paragraphs:['После How do you spell it? слушайте названия отдельных букв. Собеседник может сначала назвать имя целиком, а затем продиктовать его.','В диктовке double L означает две буквы L подряд. Если не расслышали одну букву, уточните её отдельно, например Did you say B?'],
    examples:[['My name is Ann. A, double N.','Меня зовут Энн. A и две N.'],['Did you say P or B?','Вы сказали P или B?']],
    mistake:['Double E означает одну прописную E.','Double обозначает повтор буквы. При диктовке double E запишите EE.'],
    check:['После S, A, double M какую последовательность записать?',['SAAM','SAM','SAMM'],2,'Повторяется последняя названная буква M.']
  },
  {
    key:'ticket', skill:'reading', title:'Что написано на билете',
    aliases:['ticket','from to','platform','билет','откуда куда','платформа'], goal:'Найти пункт отправления, пункт назначения и платформу.',
    paragraphs:['На билете From называет место отправления, а To — место назначения. Подписи могут стоять в разных строках, поэтому сначала прочитайте заголовок поля.','Platform обозначает платформу, Seat — отдельное место. Одинаковая цифра на двух билетах может означать разные вещи в зависимости от подписи.'],
    examples:[['From: Bath. To: York.','Откуда — Бат. Куда — Йорк.'],['Platform 2. Seat 14.','Платформа 2. Место 14.']],
    mistake:['Seat 4 означает, что поезд уходит с четвёртой платформы.','Seat 4 относится к месту пассажира. Номер платформы ищите после Platform.'],
    check:['From: Leeds. To: Hull. Seat: 7. Куда едет пассажир?',['Leeds','Hull','Seat 7'],1,'После To указан город назначения Hull.']
  },
  {
    key:'form', skill:'writing', title:'Имя и фамилия в короткой анкете',
    aliases:['form','first name','surname','last name','анкета','фамилия'], goal:'Правильно заполнить поля имени и фамилии.',
    paragraphs:['First name или given name — личное имя. Surname, family name и last name на типичной англоязычной форме обозначают фамилию. Переносите данные по подписям полей.','Full name запрашивает имя целиком. В анкете используйте написание из своих документов. Для упражнений достаточно вымышленных имён.'],
    examples:[['First name: Maya. Family name: Cole.','Имя — Майя. Фамилия — Коул.'],['Please write your full name here.','Пожалуйста, напишите здесь имя и фамилию.']],
    mistake:['Для человека Ben Hill в поле Surname записано Ben.','В этом примере личное имя Ben. В поле Surname нужно записать Hill.'],
    check:['Вымышленная ученица Ava Green заполняет поле Given name. Что ей внести?',['Green','Ava Green','Ava'],2,'Given name обозначает её личное имя Ava.']
  },
  {
    key:'introduce', skill:'conversation', title:'Как представить двух людей',
    aliases:['introductions','this is','nice to meet you','знакомство','представление'], goal:'Познакомить двух людей и ответить на представление.',
    paragraphs:['Когда вы знакомите людей, скажите This is… и назовите человека. Если нужно, добавьте его связь с вами, например my friend или my sister.','При первом знакомстве подойдёт Nice to meet you. Чтобы назвать себя новому знакомому, начните с I’m. Так собеседнику ясно, о ком вы говорите.'],
    examples:[['Ali, this is my friend Jo.','Али, это моя подруга Джо.'],['Hi, Jo. I’m Ali. Nice to meet you.','Привет, Джо. Я Али. Приятно познакомиться.']],
    mistake:['I’m Sam, когда вы показываете собеседнику на своего друга Сэма.','I’m Sam представляет говорящего. Чтобы представить друга, скажите This is Sam.'],
    check:['Рядом с вами подруга Эмма. Как представить её Бену?',['Ben, this is Emma.','Emma, I am Ben.','Goodbye, Emma.'],0,'В This is Emma вы называете другого человека.']
  }
];
