export const c1Chapters = [
  {
    key:'participle', skill:'grammar', title:'Кто действует в причастном обороте',
    aliases:['participle clauses','dangling participle','причастный оборот','субъект действия'], goal:'Сократить придаточную часть, сохранив исполнителя действия.',
    paragraphs:['Начальный оборот на -ing часто описывает действие того же лица, что и подлежащее основной части. В Walking home, Leila noticed the poster обе части относятся к Лейле.','Если исполнители различны, назовите каждого в полной придаточной части. Having checked the figures подчёркивает, что проверка завершилась до следующего действия.'],
    examples:[['Having inspected the roof, the surveyor filed a report.','После осмотра крыши инспектор составил отчёт.'],['As we entered the yard, a bell rang.','Когда мы вошли во двор, прозвенел звонок.']],
    mistake:['Opening the parcel, the vase fell out.','Начало приписывает открывание вазе. Назовите человека: As I opened the parcel, the vase fell out.'],
    check:['Образцы сравнила сама исследовательница. Как сохранить исполнителя?',['Having compared the samples, the researcher sealed them.','Having compared the samples, the results were printed.','Having compared the samples, the cabinet was shut.'],0,'Подлежащее researcher может выполнить действие compared.']
  },
  {
    key:'mixed-conditionals', skill:'grammar', title:'Разные времена в одном воображаемом условии',
    aliases:['mixed conditionals','смешанные условные','past cause present result','would now'], goal:'Показать, как другое прошлое изменило бы настоящее.',
    paragraphs:['Для нереализованного условия в прошлом подойдёт if + Past Perfect. Если воображаемое следствие относится к настоящему, в главной части пригодится would + начальная форма. Наречие now делает временную связь явной.','Для другого исхода именно в прошлом используйте would have + третья форма. Определите время причины и результата отдельно, прежде чем выбрать обе формы.'],
    examples:[['If we had kept the map, we would know where we are now.','Если бы мы сохранили карту, то сейчас знали бы, где находимся.'],['If I had taken that course, I would be working in the lab now.','Если бы я прошёл тот курс, то сейчас работал бы в лаборатории.']],
    mistake:['If I had saved the key, I would have it yesterday.','Yesterday помещает следствие в прошлое. Для воображаемого владения тогда подойдёт would have had it yesterday.'],
    check:['Они отвергли предложение год назад. Теперь у них нет мастерской. Как связать факты?',['If they accepted it tomorrow, they had a workshop.','If they had accepted it, they would have a workshop now.','If they have accepted it, they had one last week.'],1,'Had accepted помещает условие в прошлое, would have a workshop now — результат в настоящее.']
  },
  {
    key:'reporting-passive', skill:'grammar', title:'Сообщаемое событие и время сообщения',
    aliases:['reporting passive','is believed to','perfect infinitive','пассив с инфинитивом','сообщается'], goal:'Передать чужую оценку и показать, когда произошло само событие.',
    paragraphs:['В is believed to be оценка относится к состоянию, которое считают актуальным. В is believed to have left уход предшествует нынешнему мнению о нём.','Форма is reported задаёт время, когда сообщение считается актуальным. Перфектный инфинитив относит вложенное событие раньше этой точки. Сам оборот приписывает сообщение источникам и не гарантирует его истинности.'],
    examples:[['The archive is believed to contain the original plans.','Считается, что в архиве хранятся оригиналы планов.'],['The archive is believed to have lost one volume in the flood.','Считается, что во время наводнения архив утратил один том.']],
    mistake:['The actor is reported to leave yesterday.','Для уже состоявшегося ухода в таком сообщении используйте is reported to have left yesterday.'],
    check:['Отъезд произошёл до сегодняшней публикации. Выберите точную передачу.',['The director is reported to have left on Monday.','The director is now preparing to leave on Monday.','The director is ordering Monday’s publication.'],0,'To have left помещает уход раньше нынешнего сообщения.']
  },
  {
    key:'reporting-verbs', skill:'vocab', title:'Что добавляют глаголы concede, deny и allege',
    aliases:['reporting verbs','stance verbs','глаголы сообщения','признать отрицать утверждать'], goal:'Приписать позицию источнику, сохранив характер высказывания.',
    paragraphs:['Concede сообщает, что говорящий признал пункт, нередко после возражения. Deny передаёт отрицание обвинения или утверждения. Allege приписывает кому-то заявление, убедительность которого ещё может быть предметом проверки.','Смотрите на направление исходной реплики. При нейтральном подтверждении простое said или confirmed может быть точнее, чем conceded, которое добавляет оттенок уступки.'],
    examples:[['After seeing the receipts, the treasurer conceded that the total was wrong.','Увидев квитанции, казначей признал, что итоговая сумма неверна.'],['The driver denied moving the barrier.','Водитель отрицал, что передвинул ограждение.']],
    mistake:['В нейтральном пересказе заменить alleged a breach на proved a breach.','Proved утверждает, что нарушение доказано. Allege лишь приписывает утверждение источнику.'],
    check:['“I did not alter the register,” said the clerk. Какой глагол передаёт смысл?',['conceded altering it','denied altering it','recommended altering it'],1,'Клерк отрицает приписанное ему действие.']
  },
  {
    key:'causal-terms', skill:'vocab', title:'Предпосылка, толчок и ускоритель',
    aliases:['prerequisite trigger catalyst','causation','предпосылка','условие','катализатор'], goal:'Назвать роль фактора в развитии события без подмены причинной связи.',
    paragraphs:['A prerequisite — необходимое предварительное условие. A trigger приводит процесс в действие в определённый момент. A catalyst в переносном употреблении способствует переменам или ускоряет их.','Для выбора слова спросите, могло ли событие начаться без фактора, был ли он конкретным толчком или повлиял на темп. Одна ситуация может допускать разные описания, если вы выделяете разные отношения.'],
    examples:[['A licence was a prerequisite for opening the kitchen.','Лицензия была необходимым условием для открытия кухни.'],['The leak triggered an emergency inspection.','Утечка послужила поводом для экстренной проверки.']],
    mistake:['Назвать обязательный пропуск a catalyst, когда речь только о формальном условии входа.','Prerequisite точнее передаёт обязательность. Catalyst обычно указывает на содействие изменениям.'],
    check:['Переговоры уже шли. Новый посредник лишь ускорил их. Какую роль он сыграл по описанию?',['A legal prerequisite','The original trigger','A catalyst'],2,'Процесс уже начался, а роль посредника связана с его ускорением.']
  },
  {
    key:'thought-groups', skill:'pronunciation', title:'Как разбить длинную реплику на смысловые части',
    aliases:['thought groups','chunking','prosody','паузы','смысловые группы'], goal:'Выбрать место границы, которое помогает слушателю понять длинную фразу.',
    paragraphs:['Смысловую границу можно передать лёгкой паузой, изменением высоты или ритма. В длинной вводной части часто удобно закончить условие, а затем назвать главное действие. Косая черта в упражнениях обозначает выбранную границу.','Старайтесь сохранять тесно связанные группы, например under the old bridge. Говорящий волен менять темп, поэтому в задании выбирайте разбиение, которое отвечает указанной задаче слушателя.'],
    examples:[['Once the last guest has left, lock the side door.','Когда последний гость уйдёт, заприте боковую дверь.'],['The map on the upstairs landing shows the quickest route.','На карте на площадке наверху показан самый быстрый путь.']],
    mistake:['Разделить единственное условие перед словами the crew в If the crew agrees / we can leave.','Сохраните if вместе с подлежащим и сказуемым. Граница после agrees отделяет всё условие от результата.'],
    check:['Где сделать одну границу именно между условием и решением?',['Unless / the lift is fixed we will use the stairs.','Unless the lift / is fixed we will use the stairs.','Unless the lift is fixed / we will use the stairs.'],2,'Группа до fixed включает условие целиком.']
  },
  {
    key:'stress-pairs', skill:'pronunciation', title:'Одна запись слова и два ударения',
    aliases:['noun verb stress','record permit','словесное ударение','омографы','существительное и глагол'], goal:'Выбрать ударение у знакомой пары с учётом синтаксической роли.',
    paragraphs:['В парах a REcord / to reCORD и a PERmit / to perMIT место главного ударения обычно различает существительное и глагол. Соседние слова позволяют понять, какая форма нужна.','Артикль перед названием документа и модальный глагол перед действием дают разные подсказки. У других пар с одинаковым написанием ударение может совпадать, поэтому заучивайте конкретные слова.'],
    examples:[['Keep a record of each delivery.','Ведите учёт каждой поставки.'],['Please record each delivery.','Пожалуйста, регистрируйте каждую поставку.']],
    mistake:['Произнести второй слог permit с главным ударением в a parking permit.','В названии разрешения обычно ударным будет первый слог: PERmit.'],
    check:['В каком случае ударение в record обычно на втором слоге?',['A written record','A world record','We record the temperature.'],2,'После we стоит глагол reCORD.']
  },
  {
    key:'digression', skill:'listening', title:'Как вернуться к основной мысли после отступления',
    aliases:['digression','getting back to','discourse markers','отступление','основная мысль'], goal:'Выделить главную инструкцию, отделив от неё иллюстрацию и отступление.',
    paragraphs:['Говорящий может временно отвлечься на случай из прошлого или побочную проблему. Фразы that reminds me и incidentally часто открывают такое отступление.','As I was saying или to get back to возвращают к основной линии. Установите, что слушателям поручили в итоге, и проверьте, относятся ли упомянутые в примере подробности к нынешней задаче.'],
    examples:[['Incidentally, last year the boats arrived late. Back to tomorrow: meet at the east gate.','Кстати, в прошлом году лодки опоздали. Вернёмся к завтрашнему дню: встретимся у восточных ворот.'],['That story illustrates the risk. The decision we need today concerns staffing.','Этот случай иллюстрирует риск. Сегодня нам нужно решить вопрос с персоналом.']],
    mistake:['Записать прошлогодний срок из истории как новый срок сдачи.','Проверьте указатели времени и реплику, которой говорящий возвращается к текущему поручению.'],
    check:['Last year we used paper forms. Anyway, for this intake please upload a scan. Что сделать этой группе?',['Заполнить прошлогодний бланк','Загрузить скан','Заказать бумагу'],1,'Anyway возвращает к текущему набору, для которого звучит просьба upload.']
  },
  {
    key:'author-distance', skill:'reading', title:'Цитируемое мнение и позиция автора',
    aliases:['attribution','author stance','reporting','голос автора','дистанцирование'], goal:'Установить, какую оценку текст приписывает источнику и что сам автор проверил.',
    paragraphs:['Фразы according to и in the supplier’s words помещают утверждение в рамки чужой позиции. Следующее предложение может подтвердить, оспорить или просто оставить его непроверенным.','Ищите переход от цитаты к данным автора. Наличие кавычек само по себе ещё не устанавливает иронию или несогласие. Смотрите, что автор пишет о проверке.'],
    examples:[['The maker describes the cloth as waterproof. Our test covered only light rain.','Производитель называет ткань водонепроницаемой. Мы проверили её только при слабом дожде.'],['The poster called the route accessible. The survey measured the entrance only.','На плакате маршрут назывался доступным. В обследовании измерили только параметры входа.']],
    mistake:['Приписать редакции обещание из рекламы только потому, что его напечатали в статье.','Проверьте, кто назван источником формулировки и какую часть редакция проверила самостоятельно.'],
    check:['The operator calls delays “rare”. Our sample covers two mornings. Кто назвал задержки редкими?',['Авторы измерения','Ни одна из сторон','Оператор'],2,'Подлежащее operator и глагол calls явно приписывают характеристику оператору.']
  },
  {
    key:'agent', skill:'writing', title:'Вернуть исполнителя в деловое письмо',
    aliases:['plain English','nominalisation','active voice','канцеляризмы','исполнитель'], goal:'Переписать тяжёлую фразу, сохранив ответственность и условие.',
    paragraphs:['В выражениях вроде implementation of the decision действие спрятано в существительном. Найдите его глагольную форму и проверьте, установлено ли, кто действует.','Если источник прямо указывает исполнителя, поставьте его подлежащим и сохраните условия. Если исполнитель неизвестен, допустим пассив: при редактуре нельзя придумывать ответственного.'],
    examples:[['The board will approve the budget after the audit.','Совет утвердит бюджет после проверки.'],['No reviewer was named in the notice.','В объявлении не указали, кто проводит проверку.']],
    mistake:['Переписать Approval is pending как The director has approved it.','В такой редакции появляются и новый исполнитель, и завершённое действие. Сохраните статус ожидания.'],
    check:['Verification of names by the clerk precedes payment. Какая редакция сохраняет порядок и исполнителя?',['The clerk checks the names before payment.','The cashier pays before any check.','The names approve the clerk’s payment.'],0,'Клерк по-прежнему проверяет имена до оплаты.']
  },
  {
    key:'mediate', skill:'conversation', title:'Помочь сторонам увидеть общий интерес',
    aliases:['mediation','facilitation','общий интерес','посредничество','обсуждение'], goal:'Передать обе позиции так, чтобы участники могли выбрать совместный следующий шаг.',
    paragraphs:['Разведите требование и его причину. Один участник может требовать закрыть дверь ради тишины, а другой — открыть её ради вентиляции. Перескажите обе потребности понятными им словами.','Предложите проверяемый следующий шаг, который учитывает обе причины. Оставьте итоговое согласие сторонам и уточните, правильно ли вы передали их интересы.'],
    examples:[['So one group needs quiet and the other needs fresh air. Is that fair?','Итак, одной группе нужна тишина, а другой — свежий воздух. Я верно вас понял?'],['Could we test the side window before deciding about the door?','Можно попробовать открыть боковое окно, прежде чем решать, что делать с дверью?']],
    mistake:['Описать одну сторону как противников проекта, хотя они возражают только против времени работ.','Назовите их конкретную потребность и попросите подтвердить пересказ.'],
    check:['Артистам нужен свет для репетиции, соседям мешает свет из окна. Что проверяет возможность общего решения?',['Assume the neighbours oppose all rehearsals.','Could we test blackout curtains while keeping the stage lights on?','Cancel both requests without discussion.'],1,'Шторы позволяют проверить способ сохранить свет внутри и уменьшить его снаружи.']
  }
];
