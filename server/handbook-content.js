// Public, original teaching material. Scored practice answers live in handbook-practice.js.
import {a1Chapters} from './handbook-a1.js';
import {a2Chapters} from './handbook-a2.js';
import {b1Chapters} from './handbook-b1.js';
import {b2Chapters} from './handbook-b2.js';
import {c1Chapters} from './handbook-c1.js';
import {c2Chapters} from './handbook-c2.js';
import {legacyGuidance} from './handbook-legacy-guidance.js';
import {usageChapters} from './handbook-usage.js';

const rows = {
  A1: [
    ['routine','grammar','Как рассказать о привычке','Назвать регулярное действие и задать о нём вопрос.',
      'Для привычек подходит Present Simple. После I, you, we и they берите начальную форму глагола. После he, she или одного имени в утвердительной фразе обычно появляется -s. У go и watch это -es.',
      'Для вопроса вынесите do или does перед подлежащим. Форму третьего лица уже показывает does, поэтому смысловой глагол возвращается к начальной форме. В вопросе с be переставляется сама форма be.',
      [['Nina walks to school on Tuesdays.','По вторникам Нина ходит в школу пешком.'],['Does Nina walk home too?','Нина тоже идёт домой пешком?']],
      ['Как спросить о привычке Тома?',['Does Tom cook?','Does Tom cooks?','Is Tom cook?'],0,'Does согласуется с Tom, а cook остаётся в начальной форме.']],
    ['clock','listening','Как услышать время встречи','Различить целый час, половину часа и время следующего события.',
      'Сначала определите, спрашивают ли о начале, окончании или встрече. В одном сообщении могут прозвучать все три времени. Ищите рядом с числом слова meet, start и finish.',
      'Half past four — через полчаса после четырёх, то есть 4:30. Quarter to five отсчитывает пятнадцать минут до пяти. При повторном прослушивании проверьте, к какому действию относится время.',
      [['We meet at four. The film starts at half past four.','Мы встречаемся в четыре. Фильм начинается в половине пятого.'],['The bus leaves at a quarter to five.','Автобус отправляется без четверти пять.']],
      ['The shop opens at half past ten. Когда открывается магазин?',['10:15','10:30','11:30'],1,'Half past ten — половина часа после десяти.']],
    ['signs','reading','Как прочитать короткое объявление','Найти действие, место и время в короткой записке.',
      'Начните со слова, которое объясняет назначение записки. Open сообщает часы работы, meet вводит место встречи, bring подсказывает, что взять. Затем ищите предлог и слово рядом с ним.',
      'At может связывать действие и с точкой на карте, и со временем. В at six после предлога стоит число. В at the gate за ним идёт название места.',
      [['Meet at the gate at nine.','Встретимся у ворот в девять.'],['Bring a pencil to Room 4.','Принесите карандаш в кабинет 4.']],
      ['Meet at the shop at six. Где встреча?',['At six','At the shop','At the gate'],1,'The shop обозначает место, six — время.']],
    ['note','writing','Записка из трёх предложений','Написать понятное короткое сообщение.',
      'Решите, какую информацию должен получить читатель. В короткой записке сообщите, кто пишет, что происходит и какая нужна помощь. Главную просьбу можно выразить отдельной строкой.',
      'У английского утвердительного предложения обычно есть подлежащее и глагол. У просьбы в повелительной форме адресат понятен из ситуации. Bring my bag — полноценная просьба.',
      [['I am at the library. My bag is at home. Please bring it.','Я в библиотеке. Моя сумка дома. Принеси её, пожалуйста.'],['The keys are on the chair.','Ключи лежат на стуле.']],
      ['Как закончить записку, если нужен зонтик?',['The umbrella is green.','Please bring my umbrella.','It is Tuesday.'],1,'Вторая фраза прямо сообщает адресату, что сделать.']],
    ['request','conversation','Как попросить и поблагодарить','Сделать простую просьбу и отреагировать на ответ.',
      'В вопросе Can I…? вы просите разрешения для себя. В Can you…? вы просите собеседника выполнить действие. После can ставьте глагол в начальной форме.',
      'Когда собеседник протягивает предмет, Here you are означает «вот, держи». Подходящая следующая реплика — благодарность. Если вы чего-то не услышали, можно попросить повторить.',
      [['Can I borrow your ruler?','Можно взять твою линейку?'],['Can you open the window, please?','Можешь открыть окно, пожалуйста?']],
      ['Хотите сами взять карандаш. Как обратиться к соседу?',['Can I borrow your pencil?','Can you write your name?','Can you borrow my pencil?'],0,'В Can I действующее лицо — тот, кто просит.']],
  ],
  A2: [
    ['past','grammar','Вчерашнее событие в Past Simple','Сообщить о завершённом действии, задать вопрос и дать отрицательный ответ.',
      'Прошедшее время в утвердительной фразе видно в смысловом глаголе. У правильных глаголов добавляется -ed, у неправильных встречаются особые формы. Например, buy превращается в bought.',
      'В вопросе и отрицании время передаёт did. После did или did not пишите начальную форму. Для вопроса с was или were вынесите эту форму перед подлежащим.',
      [['Ravi bought a ticket yesterday.','Вчера Рави купил билет.'],['Did he buy a return ticket? He did not buy one.','Он купил обратный билет? Нет, не купил.']],
      ['Выберите правильный вопрос.',['Did she found the keys?','Did she find the keys?','Does she found the keys?'],1,'Found — прошедшая форма. После did нужна форма find.']],
    ['correction','listening','Что изменилось в сообщении','Услышать первоначальный план и его замену.',
      'До прослушивания определите, что именно нужно узнать. Для плана встречи важны день, час и место. Слова instead, actually и sorry могут вводить поправку, но её направление устанавливает следующая фраза.',
      'Мысленно сопоставьте первоначальную и новую договорённости. Если услышали Friday и Saturday, вернитесь к глаголам и уточните, какой день отменили.',
      [['I said Friday, but Saturday is better.','Я говорил о пятнице, но суббота подходит лучше.'],['The café is closed. Let’s meet at the station instead.','Кафе закрыто. Давай вместо этого встретимся на вокзале.']],
      ['We planned to walk, but let’s take the bus instead. Каков новый план?',['Walk','Take the bus','Stay at home'],1,'После instead предложена замена пешей прогулке.']],
    ['directions','reading','Ориентиры и повороты','Проследить маршрут по короткой инструкции.',
      'Читайте маршрут по шагам. Go past the bank означает пройти мимо банка. Turn at the bank означает использовать банк как ориентир для поворота. Предлог определяет, что делать рядом с объектом.',
      'Отдельно найдите конечную точку. Across from сообщает, что она напротив ориентира. Next to — что она рядом. Перепутать эти отношения легко даже при правильном понимании всех существительных.',
      [['Go past the school and turn left at the bridge.','Пройдите мимо школы и поверните налево у моста.'],['The shop is across from the bakery.','Магазин находится напротив булочной.']],
      ['Turn right at the library. Где нужно повернуть?',['После второго моста','У библиотеки','Внутри библиотеки'],1,'At the library здесь обозначает ориентир для поворота.']],
    ['invitation','writing','Приглашение, на которое легко ответить','Предложить занятие, время и способ подтвердить встречу.',
      'Сначала назовите само занятие, затем добавьте время и место. Вежливое Would you like to…? удобно, когда вы приглашаете человека. После to ставится начальная форма.',
      'Завершите коротким вопросом о доступности. Так адресат понимает, какой ответ от него ждут. Для дня недели используйте on, для конкретного часа — at.',
      [['Would you like to play chess on Friday?','Хочешь сыграть в шахматы в пятницу?'],['We can meet at six. Is that OK for you?','Можем встретиться в шесть. Тебе подходит?']],
      ['Какая фраза приглашает друга?',['I played tennis yesterday.','Would you like to play tennis?','You have a tennis ball.'],1,'Would you like to предлагает совместное действие.']],
    ['cafe','conversation','Заказ в кафе','Заказать блюдо, уточнить наличие и отреагировать на замену.',
      'Для заказа подойдёт I’d like… В сочетаниях a sandwich и this cake перед исчисляемым существительным в единственном числе стоит определитель. Напиток можно заказать порцией — a cup of tea.',
      'Если нужного блюда нет, попросите другую позицию со словом instead. Чтобы узнать цену именно всего заказа, используйте in total.',
      [['I’d like a sandwich and a cup of tea, please.','Мне сэндвич и чашку чая, пожалуйста.'],['Could I have soup instead?','Можно мне вместо этого суп?']],
      ['Как узнать общую цену заказа?',['How much is it in total?','How long is the menu?','How often do you cook?'],0,'In total относится к сумме всех позиций.']],
  ],
  B1: [
    ['conditions','grammar','Реальное условие в будущем','Связать возможное условие с результатом.',
      'Когда говорите о реальной возможности в будущем, после if часто ставят Present Simple. В главной части will передаёт ожидаемый результат. Там также возможен модальный глагол или повелительная форма, если вы выражаете возможность или просьбу.',
      'Порядок частей можно менять. Когда придаточное с if стоит первым, на письме после него обычно ставят запятую. Проверьте, что при перестановке условие осталось связано с тем же результатом.',
      [['If the path is dry, we will cycle home.','Если тропа будет сухой, мы поедем домой на велосипедах.'],['Call me if the gate is closed.','Позвони мне, если ворота будут закрыты.']],
      ['Как сообщить о возможном плане на завтра?',['If it rains, we will stay inside.','If it will rain, we stayed inside.','If it rained yesterday, we stay tomorrow.'],0,'Present Simple обозначает условие, will — его будущий результат.']],
    ['sequence','listening','Как восстановить порядок событий','Отличить намерение, попытку и итог.',
      'В коротком рассказе первым часто звучит план, который позже изменился. Was going to передаёт намерение. Tried to сообщает о попытке. Успех подтверждает отдельная часть рассказа.',
      'После in the end ищите, кто в итоге совершил действие и каков результат. При повторном прослушивании сопоставьте ожидание с последним событием.',
      [['I was going to phone, but I sent a message in the end.','Я собирался позвонить, но в итоге отправил сообщение.'],['We tried to open the box. A neighbour finally found the key.','Мы попытались открыть коробку. В конце концов сосед нашёл ключ.']],
      ['I meant to cycle. In the end I took the train. Как человек добрался?',['By bike','By train','On foot'],1,'Meant to вводит намерение, а in the end — конечный результат.']],
    ['reason','reading','Причина, результат и уступка','Понять, как автор связывает факты.',
      'Because вводит основание, so обычно вводит результат. Although показывает, что второе событие произошло вопреки ожиданию. Чтобы проверить смысл, спросите, почему так произошло, что из этого вышло или чему это не помешало.',
      'Ответьте на вопрос по тексту до выбора варианта. Если в тексте есть только причина задержки, из неё нельзя определить точное время прибытия.',
      [['The road was busy, so the bus arrived late.','На дороге было много машин, поэтому автобус опоздал.'],['Although the bus was late, we caught the ferry.','Хотя автобус опоздал, мы успели на паром.']],
      ['Although the hall was small, everyone found a seat. Каков результат?',['Всем хватило мест.','Зал закрыли.','Люди ушли домой.'],0,'Главная часть прямо сообщает, что все нашли места.']],
    ['message','writing','Сообщение об изменении планов','Объяснить проблему и предложить действие.',
      'Полезный порядок для такого сообщения — договорённость, причина изменения, новое предложение. Уточните, остаются ли прежними день, участники или цель.',
      'Для нового варианта удобно How about + форма на -ing. Для причины подойдёт because. В финале спросите, подходит ли предложенное время, чтобы адресат мог ответить одним сообщением.',
      [['I can’t meet at four because my class finishes late.','Я не могу встретиться в четыре, потому что занятия поздно заканчиваются.'],['How about meeting at six? Would that work for you?','Как насчёт встречи в шесть? Тебе подойдёт?']],
      ['Какое продолжение подходит после How about…?',['to meet at six','meeting at six','we met yesterday?'],1,'После how about можно употребить форму на -ing.']],
    ['clarify','conversation','Как уточнить непонятную реплику','Восстановить смысл разговора без потери темы.',
      'Если трудно разобрать одно слово, назовите именно этот фрагмент. Если слова понятны, но неясен смысл, переформулируйте услышанное и попросите подтверждения.',
      'Уточнение особенно важно для чисел и дат. Предложите два конкретных варианта или повторите время целиком. После подтверждения вернитесь к общей задаче.',
      [['Did you say fifteen or fifty?','Вы сказали пятнадцать или пятьдесят?'],['Do you mean we should bring our own lunch?','То есть нам нужно принести обед с собой?']],
      ['Вы поняли слова, но хотите проверить смысл. Как ответить?',['Do you mean the trip is optional?','Can I have the receipt?','I have never been there.'],0,'Do you mean…? предлагает собеседнику подтвердить вашу интерпретацию.']],
  ],
  B2: [
    ['past-condition','grammar','Как представить другой исход прошлого','Объяснить, что могло произойти при другом прошлом условии.',
      'Сначала установите два реальных факта. Например, письмо пришло поздно и группа пропустила автобус. Затем представьте, что первый факт изменился. Для такого условия используйте if + had + причастие прошедшего времени.',
      'В главной части would have + причастие передаёт предполагаемый результат. Could have уместно, если хотите выразить возможность, а might have — если результат остаётся менее определённым.',
      [['If the note had arrived earlier, we would have caught the bus.','Если бы записка пришла раньше, мы бы успели на автобус.'],['With more time, we might have found another route.','Будь у нас больше времени, возможно, мы нашли бы другой маршрут.']],
      ['Как сохранить смысл «возможно, успели бы»?',['We must have arrived.','We might have made it.','We always make it.'],1,'Might have сохраняет неопределённость относительно альтернативного исхода.']],
    ['reservation','listening','Как услышать оговорку','Понять, с чем говорящий согласен и что его по-прежнему беспокоит.',
      'В оценке может быть несколько независимых частей. Говорящий одобряет цену и одновременно сомневается в надёжности. Слова but, provided и as long as помогают восстановить границы его согласия.',
      'Проверьте, к чему относится ограничение. Отложенная покупка не обязательно означает отказ. Если причина — отсутствие гарантии, именно гарантия может изменить решение.',
      [['The price is fair. What worries me is the short guarantee.','Цена разумная. Беспокоит меня короткая гарантия.'],['I can take the earlier train, provided we finish by five.','Я смогу сесть на более ранний поезд при условии, что мы закончим к пяти.']],
      ['I like the route, provided we can stop for lunch. Что поставлено условием?',['A lunch stop','A new route','An earlier start'],0,'Provided вводит условие, при котором маршрут устраивает говорящего.']],
    ['evidence','reading','Наблюдение и объяснение','Отличить изменение показателя от вывода о его причине.',
      'Сначала найдите в отчёте, что изменилось, когда и у кого. После этого найдите объяснение автора. Английские глаголы rose, fell и remained описывают динамику. Led to и caused добавляют причинное утверждение.',
      'Если одновременно изменились две вещи, обе остаются возможными объяснениями. При выборе пересказа сохраняйте силу исходных слов. May have helped допускает вклад, а caused all of the increase приписывает весь эффект одному фактору.',
      [['Visits rose after the new signs appeared.','Число посещений выросло после появления новых указателей.'],['The signs may have helped, although a new bus route opened that month.','Указатели могли помочь, хотя в том же месяце появился новый автобусный маршрут.']],
      ['Какой глагол прямо обозначает причинность?',['followed','coincided with','caused'],2,'Caused указывает, что первый фактор вызвал результат.']],
    ['tradeoff','writing','Аргумент с оговоркой','Предложить решение и показать, где его преимущества ограничены.',
      'Выберите критерий сравнения. Например, для нового расписания важны доступность и затраты. Назовите решение, приведите наблюдаемую причину и покажите одно ограничение, существенное именно для этой рекомендации.',
      'Уступка с although оформляется как предложение с подлежащим и глаголом. После despite употребляется существительное или форма на -ing. Закончите условием, при котором предложение имеет смысл.',
      [['Although evening sessions cost more, shift workers can attend them.','Хотя вечерние занятия обходятся дороже, на них могут прийти сменные работники.'],['Despite the extra cost, one evening a week seems reasonable.','Несмотря на дополнительные расходы, один вечер в неделю выглядит разумным вариантом.']],
      ['Что корректно следует после despite?',['the longer journey','the bus was late','it rains yesterday'],0,'The longer journey — именная группа, которая подходит после despite.']],
    ['negotiate','conversation','Как предложить компромисс','Ответить на чужое ограничение, сохранив свою цель.',
      'Сначала назовите конкретное ограничение собеседника. Затем предложите изменение в той части плана, которую можно пересмотреть. If we…, would that…? связывает вашу уступку с его потребностью.',
      'Перед завершением разговора повторите согласованные детали. We could и we have agreed выражают разную степень определённости. Проверьте, подтвердил ли собеседник вариант.',
      [['If we start half an hour later, would that give you enough time?','Если начнём на полчаса позже, тебе хватит времени?'],['So we have agreed on Thursday, but the room still needs to be booked.','Итак, мы договорились о четверге, но комнату ещё нужно забронировать.']],
      ['Как отделить договорённость от открытого вопроса?',['Everything has been fixed.','The date is agreed. The venue is still open.','Someone may have met before.'],1,'Вторая реплика отдельно фиксирует решение о дате и неопределённость с местом.']],
  ],
  C1: [
    ['inversion','grammar','Инверсия после ограничения','Подчеркнуть момент или условие с помощью Only after и Not until.',
      'Обычный порядок — The committee changed its view only after the interview. Когда ограничительный оборот выносится в начало, английский допускает инверсию в главной части. В Present и Past Simple для этого появляется do, does или did.',
      'Границу частей удобно отметить перед перестройкой. Внутри after the witness spoke порядок подлежащего и глагола обычный. В главной части did принимает показатель прошлого, а смысловой глагол возвращается к базовой форме.',
      [['Only after the witness spoke did the committee change its view.','Лишь после выступления свидетеля комитет изменил позицию.'],['Not until the files were opened could the editors check the dates.','Лишь после открытия файлов редакторы смогли проверить даты.']],
      ['Как завершить Only after the vote…?',['the plan did changed','did the plan change','did the plan changed'],1,'Инверсия затрагивает главную часть, после did требуется change.']],
    ['concession','listening','Где заканчивается согласие','Услышать, какое именно положение собеседник признал.',
      'В дискуссии участник может согласиться с наблюдением, оспаривая объяснение. Слушайте, какие существительные повторяются рядом с accept, grant и question. Они обозначают разные части позиции.',
      'Вторая часть нередко ограничивает первую. Фраза that still leaves open… вводит вопрос, который сохраняется после уступки. Перескажите согласие и возражение отдельными предложениями.',
      [['I accept that attendance improved. What remains unclear is why.','Я признаю, что посещаемость выросла. Причина остаётся неясной.'],['I can accept the deadline without endorsing the staffing plan.','Я могу согласиться со сроком, сохранив возражения к плану комплектования команды.']],
      ['I grant the figures are accurate. Their interpretation still troubles me. Что принято?',['The accuracy of the figures','Every conclusion based on them','The decision to stop checking'],0,'Уступка относится к точности самих чисел.']],
    ['scope','reading','Границы обобщения','Установить, на кого и при каких условиях распространяется вывод.',
      'Отметьте выборку и единицу наблюдения. Ответы людей, пришедших на дневную встречу, описывают прежде всего её участников. Вывод обо всех жителях требует дополнительных оснований.',
      'Ограничители among, in this sample, during the trial и insofar as задают область утверждения. Пересказ должен сохранить эти границы. Неопределённость может касаться охвата, даже когда измерение внутри группы надёжно.',
      [['Among the callers, support was strong.','Среди позвонивших поддержка была высокой.'],['Whether that pattern extends to people who did not call remains open.','Остаётся открытым вопрос, сохраняется ли эта картина среди тех, кто не звонил.']],
      ['Опросили только посетителей буднего утра. Какой вывод наиболее точен?',['All local residents prefer mornings.','Many surveyed morning visitors preferred this time.','Evening visitors object to the survey.'],1,'Вывод ограничен реально опрошенной группой.']],
    ['summary','writing','Как сжать исходный аргумент','Сохранить тезис, основание и существенную оговорку.',
      'Перед сокращением выделите утверждение автора и то, на что оно опирается. Затем найдите условие, без которого тезис стал бы сильнее исходного. Это условие заслуживает места даже в кратком пересказе.',
      'Используйте reporting verbs в соответствии с силой позиции. Suggests передаёт осторожную интерпретацию, demonstrates — более сильный вывод. Оценку пересказчика можно добавить отдельным предложением.',
      [['The report suggests that reminders helped some volunteers arrive on time.','В отчёте предполагается, что напоминания помогли части добровольцев приходить вовремя.'],['The authors also note that bus services improved during the trial.','Авторы также отмечают, что в период испытания улучшилось автобусное сообщение.']],
      ['Исходный глагол suggests. Какой пересказ сохраняет силу утверждения?',['The report proves beyond doubt…','The report raises the possibility that…','The authors promise that…'],1,'Raises the possibility передаёт осторожность исходного suggests.']],
    ['challenge','conversation','Как оспорить конкретный вывод','Запросить недостающее основание, сохраняя предмет обсуждения.',
      'Разложите аргумент собеседника на наблюдение и переход к выводу. Согласие с общей целью или частью данных помогает точно обозначить участок расхождения.',
      'Просите свидетельство, способное различить версии. Вопрос What would distinguish…? направляет разговор к проверке. После ответа перескажите, какой вывод он позволяет сделать и что пока остаётся открытым.',
      [['I agree that the queue grew. What links the change to the new rule?','Я согласен, что очередь выросла. Что связывает изменение с новым правилом?'],['What evidence would distinguish those two explanations?','Какие данные позволили бы различить эти два объяснения?']],
      ['Как запросить проверяемое основание?',['Everyone knows that already.','What observation would support one explanation over the other?','Nothing could possibly change my mind.'],1,'Вопрос просит назвать наблюдение, различающее версии.']],
  ],
  C2: [
    ['focus','grammar','Как сместить смысловой акцент','Выделить объект возражения и сохранить его точные границы.',
      'В конструкции It is X that… позиция X задаёт фокус. Одно и то же событие можно описать с акцентом на действующее лицо, время или объект. Смена фокуса меняет ответ на подразумеваемый вопрос.',
      'Проверьте нейтральное предложение, из которого сделан оборот. Предлог, нужный исходному глаголу, сохраняется. В формальном стиле его можно поставить перед относительным словом, если конструкция это допускает.',
      [['It is the inference that the reviewer objects to.','Рецензент возражает именно против сделанного вывода.'],['It was the timing of the announcement that surprised the board.','Совет удивило именно время объявления.']],
      ['Что выделяет It was the wording that they challenged?',['The identity of the critics','The wording of the claim','The date of the challenge'],1,'Между was и that находится выделенный объект — the wording.']],
    ['implication','listening','Намёк, ирония и степень уверенности','Восстановить подразумеваемый смысл и оценить, насколько он обязателен.',
      'Сопоставьте буквальные слова с описанной ситуацией. Похвала, произнесённая сразу после описания неудобства, может приглашать к ироническому чтению. Проверьте это по последующей оговорке и выбранным деталям.',
      'Отдельно отметьте, что говорящий произнёс, какую интерпретацию поддерживает контекст и какой мотив остаётся догадкой слушателя. В синтезированной записи особенно надёжны словесные маркеры и развитие аргумента.',
      [['“A wonderfully swift reply,” she said, after waiting three months.','«Удивительно быстрый ответ», — сказала она после трёх месяцев ожидания.'],['I take that silence as hesitation, though another reading is possible.','Я воспринимаю это молчание как колебание, хотя возможно и другое прочтение.']],
      ['I take it as an invitation, though others may disagree. Какова позиция?',['A stated fact that nobody disputes','An interpretation the speaker leaves open to challenge','An explicit instruction from the author'],1,'I take it as и оговорка о других чтениях указывают на интерпретацию.']],
    ['silence','reading','Когда отсутствие упоминания что-то доказывает','Проверить предпосылки вывода из умолчания.',
      'Если документ молчит о событии, достоверно известно лишь отсутствие упоминания в этом документе. Чтобы сделать более сильный вывод, выясните, обычно ли автор фиксировал подобные события и сохранилась ли соответствующая часть записи.',
      'Даже систематическое исключение ещё требует отдельного обоснования мотива. В пересказе сохраните различие между наблюдаемым пропуском, гипотезой о намеренности и версией причины.',
      [['The diary contains no entry for the meeting.','В дневнике нет записи о встрече.'],['That gap might indicate a deliberate omission if comparable meetings were routinely recorded.','Пробел мог бы указывать на намеренное умолчание, если сопоставимые встречи обычно фиксировались.']],
      ['Что усилило бы гипотезу о намеренном пропуске?',['The notebook is blue.','Comparable meetings were consistently recorded in the surviving pages.','The conclusion sounds interesting.'],1,'Устойчивая практика записей создаёт основание ожидать упоминание.']],
    ['synthesis','writing','Синтез двух источников','Согласовать разные формулировки и обозначить остаточное противоречие.',
      'Сначала проверьте, говорят ли источники об одном предмете, периоде и значении ключевого слова. Два утверждения могут быть совместимы, если одно описывает физический доступ, а другое — возможность получить услугу.',
      'Сформулируйте общую часть, затем точно укажите точку расхождения. Если данных для выбора между версиями недостаточно, назовите факт, который помог бы его сделать. Сохраняйте атрибуцию каждого утверждения.',
      [['Both accounts put the visitors inside by nine. They differ over when the desk began serving them.','Обе версии помещают посетителей внутрь к девяти. Они расходятся во времени начала обслуживания.'],['A dated queue ticket would bear more directly on the latter point.','Талон с временем выдачи имел бы более прямое отношение ко второму вопросу.']],
      ['Что проверить до объявления источников противоречивыми?',['Whether the two authors use the central term in the same sense','Which account is shorter','Which paragraph contains more adjectives'],0,'Разные значения одного термина могут создавать лишь видимость противоречия.']],
    ['qualify','conversation','Как сузить формулировку в споре','Исправить прагматический смысл реплики без отказа от доказанной части.',
      'Ваш собеседник может услышать более сильное утверждение, чем вы намеревались сделать. Назовите эту интерпретацию, затем уточните исходный критерий. Полезно привести конкретный случай, где две интерпретации дают разные ответы.',
      'Следующая реплика должна оставлять собеседнику возможность проверить уточнение. Yours would follow if… позволяет признать условия, при которых более сильный вывод действительно был бы оправдан.',
      [['By discreet I meant unobtrusive. The repair can still be detected on close inspection.','Под discreet я имел в виду ненавязчивость. При внимательном осмотре след ремонта всё ещё можно заметить.'],['Your conclusion would follow if both observers had seen the same version.','Ваш вывод был бы обоснован, если бы оба наблюдателя видели одну версию.']],
      ['Как сохранить ограниченную позицию?',['I withdraw every observation.','My claim concerns the effect on readers who saw the first edition.','There is no possible alternative.'],1,'Вторая реплика точно называет группу, к которой относится утверждение.']],
  ],
};

export const handbookLevels = ['A1','A2','B1','B2','C1','C2'];
export const handbookSkills = {
  grammar:'Грамматика', vocab:'Лексика', pronunciation:'Произношение', listening:'Аудирование',
  reading:'Чтение', writing:'Письмо', conversation:'Разговор'
};
const additions = {A1:a1Chapters, A2:a2Chapters, B1:b1Chapters, B2:b2Chapters, C1:c1Chapters, C2:c2Chapters};
const checked = ([question,options,correct,explanation]) => ({question,options,correct,explanation});
const mistake = ([example,explanation]) => ({example,explanation});
function oldChapter(level,[key,skill,title,goal,...rest]) {
  const [first,second,examples,check] = rest;
  const [aliases,...commonMistake] = legacyGuidance[key];
  return {id:'hb-'+level.toLowerCase()+'-'+key,level,skill,title,goal,aliases,paragraphs:[first,second],examples,
    mistake:mistake(commonMistake),check:checked(check),practiceCount:2};
}
function newChapter(level,{key,mistake:commonMistake,check,...material}) {
  return {id:'hb-'+level.toLowerCase()+'-'+key,level,...material,mistake:mistake(commonMistake),check:checked(check),practiceCount:2};
}

// The original chapters keep their relative order and permanent links within each level.
export const handbookChapters = handbookLevels.flatMap(level=>[
  ...rows[level].map(row=>oldChapter(level,row)),
  ...[...additions[level],usageChapters[level]].map(row=>newChapter(level,row))
]);
const chaptersById = new Map(handbookChapters.map(chapter=>[chapter.id,chapter]));
export function handbookChapter(id) { return chaptersById.get(id) || null; }

const searchText = value => String(value??'').toLocaleLowerCase('ru').normalize('NFKC').replaceAll('ё','е')
  .replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}']+/gu,' ').trim().replace(/\s+/gu,' ');
const tokensOf = value => searchText(value).split(' ').filter(Boolean);
const broadSkillNames = {
  grammar:'grammar грамматика', vocab:'vocabulary lexis лексика словарь',
  pronunciation:'pronunciation phonology фонетика произношение', listening:'listening восприятие аудирование на слух',
  reading:'reading чтение', writing:'writing письмо', conversation:'interaction speaking dialogue разговор взаимодействие диалог'
};
const searchEntries = handbookChapters.map(chapter=>{
  const heading = searchText(chapter.title);
  const fields = [chapter.level,handbookSkills[chapter.skill],broadSkillNames[chapter.skill],...chapter.aliases].map(searchText);
  const details = [chapter.title,...fields,chapter.goal,...chapter.paragraphs,...chapter.examples.flat(),chapter.mistake.example,chapter.mistake.explanation];
  return {chapter, heading, fields, words:new Set(details.flatMap(tokensOf))};
});
function matchesToken(words,token) {
  if(words.has(token)) return true;
  if(token.length<4) return false;
  const stem = /^[а-я]+$/u.test(token)
    ? token.replace(/(?:иями|ами|ями|ыми|ими|ого|его|ому|ему|ие|ые|ая|яя|ое|ее|ий|ый|ой|ам|ям|ах|ях|ов|ев|ом|ем|ы|и|а|я|у|ю|е)$/u,'')
    : token;
  for(const word of words) {
    if(word.startsWith(token) || (stem.length>=4 && word.startsWith(stem))) return true;
  }
  return false;
}

export function searchHandbook(query='',{level,skill}={}) {
  const needle=searchText(query), tokens=tokensOf(query);
  const records = searchEntries.filter(({chapter})=>(!level||level==='all'||chapter.level===level)&&(!skill||skill==='all'||chapter.skill===skill));
  if(!tokens.length) return records.map(entry=>entry.chapter);
  return records.filter(({words})=>tokens.every(token=>matchesToken(words,token))).map(entry=>{
    const rank = Number(entry.heading.includes(needle))*6 + Number(entry.fields.includes(needle))*8
      + tokens.filter(token=>entry.fields.some(field=>tokensOf(field).includes(token))).length*2;
    return {chapter:entry.chapter,rank};
  }).sort((a,b)=>b.rank-a.rank).map(entry=>entry.chapter);
}
