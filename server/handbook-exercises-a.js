import {choice,gap,listen,match,order,repeat} from './handbook-exercise-types.js';

export const aExercises = {
  'hb-a1-identity':[
    gap('Впишите форму be, чтобы представить себя.','Hello, I ___ your new neighbour.','am','После I используется am.'),
    order('Соберите вопрос, начиная с формы be.','Вы хотите узнать, учителя ли эти люди.',['Are','they','teachers?'],'В вопросе с be сначала идёт are, затем they.')
  ],
  'hb-a1-there':[
    gap('Впишите is или are.','There ___ four plates on the table.','are','Four plates обозначает несколько предметов.'),
    choice('Как ответить именно о местонахождении известного предмета?','Where is my red folder?',['It is on your chair.','There are five folders.','I need a new chair.'],'On your chair сообщает место папки.')
  ],
  'hb-a1-now':[
    gap('Впишите форму read на -ing.','Look at Jan! He is ___ the menu.','reading','После is для наблюдаемого действия используется reading.'),
    order('Соберите вопрос о том, что дети делают сейчас.','Вы у окна и видите детей на площадке.',['Are','the children','playing','outside?'],'Для вопроса вынесите are перед the children.')
  ],
  'hb-a1-family':[
    choice('Кем приходится Фэй ребёнок?','Fay has a brother. His son is called Leo.',['Her nephew','Her uncle','Her brother'],'Leo — сын брата Фэй, то есть её племянник.'),
    match('Соедините описание родственника с названием связи.',[['My father’s sister','My aunt'],['My mother’s father','My grandfather'],['My brother’s daughter','My niece']],'Начинайте от себя и прослеживайте каждую связь по порядку.')
  ],
  'hb-a1-portions':[
    gap('Впишите форму слова cup для двух порций.','Two ___ of hot chocolate, please.','cups','Two требует множественного числа cups.'),
    choice('Какое количество заказала гостья?','I need a bottle of juice and three glasses of water.',['Three glasses of water','Three bottles of juice','One glass of water'],'Three относится к glasses of water, а бутылка сока одна.')
  ],
  'hb-a1-word-beat':[
    listen('Какой слог выделяется в названии места?','Hotel. Hotel.',['Второй: ho-TEL','Первый: HO-tel','У слова три слога'],'В hotel основное ударение падает на второй слог.'),
    repeat('Послушайте и повторите. Выделите первый слог в teacher.','My teacher lives near the park.','teacher','В teacher ударным обычно бывает первый слог. Произнесите оба слога слитно.')
  ],
  'hb-a1-plural-sounds':[
    listen('В каком числе прозвучало название животного?','Dogs. Dogs.',['Во множественном числе','В единственном числе','Число указано словом one'],'В конце dogs после звука /g/ слышно окончание /z/.'),
    repeat('Послушайте и повторите. Сохраните второй слог в boxes.','The boxes are near the door.','boxes','В boxes окончание после /s/ в основе box образует добавочный слог.')
  ],
  'hb-a1-spelling':[
    listen('Как записать имя по буквам?','My name is Nell. N, E, double L.',['Nell','Neel','Nel'],'Double L даёт две буквы L в конце.'),
    listen('Какая фамилия получилась при диктовке?','My family name is Holt. H, O, L, T.',['Holt','Hott','Hold'],'Последние продиктованные буквы L и T дают окончание LT.')
  ],
  'hb-a1-ticket':[
    choice('На какой платформе ждать?','From: Oxford. To: York. Platform: 6. Seat: 12.',['Platform 6','Platform 12','Platform 2'],'В поле Platform стоит 6. Число 12 относится к месту.'),
    match('Соедините поля билета с тем, что они сообщают.',[['From','Город отправления'],['To','Город назначения'],['Seat','Место пассажира']],'From и To задают направление поездки. Seat относится к пассажирскому месту.')
  ],
  'hb-a1-form':[
    gap('Впишите фамилию вымышленного гостя.','First name: Sam. Family name: Lake. Surname: ___.','Lake','Surname повторяет значение поля Family name.'),
    choice('Что перенести в поле Full name?','First name: Nina. Last name: Park.',['Nina Park','Park only','Nina only'],'Full name объединяет личное имя и фамилию.')
  ],
  'hb-a1-introduce':[
    choice('Что сказать новому знакомому от своего имени?','Your friend says, “Alex, this is Robin.” You are Alex.',['Hi, Robin. I’m Alex.','This is Alex, my neighbour.','Goodbye, Robin.'],'Говорящий Алекс обращается к Робину и называет себя.'),
    order('Представьте Лизе своего друга Оскара. Начните с обращения.','Лиза и Оскар знакомятся впервые.',['Lisa,','this is','my friend','Oscar.'],'После обращения к Lisa сочетание this is вводит имя другого человека.')
  ],
  'hb-a1-articles':[
    gap('Выберите один из артиклей a или an.','I need ___ envelope for this card.','an','Envelope начинается с гласного звука.'),
    choice('Как продолжить именно о найденном предмете?','I found a silver key near the door.',['The key has a blue label.','Another key may exist.','All keys are metal.'],'The key возвращает читателя к уже упомянутому серебряному ключу.')
  ],
  'hb-a2-compare':[
    gap('Поставьте cheap в сравнительную степень.','At ten pounds, this ticket is ___ than the fifteen-pound one.','cheaper','У короткого cheap сравнительная форма cheaper.'),
    choice('Что следует из сравнения?','The coastal path is not as steep as the forest path.',['The forest path is steeper.','Both paths are equally steep.','The coastal path is steeper.'],'Not as steep as приписывает меньшую крутизну прибрежной тропе.')
  ],
  'hb-a2-quantities':[
    gap('Выберите much или many.','How ___ luggage did they bring?','much','В этом употреблении luggage — неисчисляемое существительное.'),
    match('Подберите начало вопроса к названной единице.',[['___ litres of milk?','How many'],['___ milk in total?','How much']],'Litres можно посчитать, milk здесь обозначает вещество.')
  ],
  'hb-a2-experience':[
    gap('Поставьте see в нужную форму после ever.','Have you ever ___ a seal in the wild?','seen','В Present Perfect после have нужна третья форма seen.'),
    choice('Как ответить с конкретным законченным временем?','Have you ever taken a night train? You did it in 2022.',['Yes, I took one in 2022.','Yes, I have taken one in 2022.','Yes, I take one tomorrow.'],'Конкретный законченный год требует Past Simple в таком ответе.')
  ],
  'hb-a2-borrow-lend':[
    gap('Выберите borrow или lend.','I forgot my gloves. Could I ___ yours for an hour?','borrow','Говорящий просит временно получить вещь.'),
    choice('Кому сейчас передают словарь?','Could you lend Amir your dictionary, Jo?',['Amir receives the dictionary.','Jo receives Amir’s dictionary.','Both people return a book to the library.'],'В lend Amir your dictionary получатель — Amir, а Jo просят дать словарь.')
  ],
  'hb-a2-catch-miss':[
    gap('Используйте прошедшую форму miss.','The tram was gone when we arrived. We ___ it.','missed','Отправившийся до вашего прихода трамвай вы пропустили.'),
    choice('Что должен сделать пассажир на следующей остановке?','Your office is at the next stop. Get off there and walk back to the corner.',['Leave the bus.','Board a different bus immediately.','Stay on until the last stop.'],'Get off означает выйти из транспорта.')
  ],
  'hb-a2-past-sounds':[
    listen('Какое число слогов у прозвучавшей формы?','Needed. Needed.',['Два','Один','Три'],'В needed к односложному need добавляется слог.'),
    repeat('Послушайте и повторите. Произнесите helped одним слогом.','We helped the cook after lunch.','helped','В форме helped окончание /t/ присоединяется без дополнительного гласного.')
  ],
  'hb-a2-teen-ty':[
    listen('Какую сумму назвал кассир после уточнения?','The fare is fourteen euros. That is one, four.',['14 euros','40 euros','4 euros'],'Продавец подтверждает сумму цифрами one, four.'),
    listen('Сколько мест заказал говорящий?','We need sixty seats, please. Six, zero.',['60','16','6'],'Sixty заканчивается на -ty, а уточнение six, zero подтверждает число.')
  ],
  'hb-a2-voicemail':[
    listen('Как и когда нужно связаться с магазином?','The shoes are ready. Please phone the shop after four. I will text you the address now.',['Call after four.','Send a text before four.','Call before the shoes are ready.'],'Просьба к слушателю — phone after four. Адрес сообщит сам говорящий.'),
    listen('Что просят переслать до обеда?','This is Jo from the club. We already have your name. Please email your photo before lunch.',['A photo','A name','A lunch menu'],'После please email названа фотография. Имя уже известно.')
  ],
  'hb-a2-exceptions':[
    choice('Когда можно забрать посылку?','Desk open Monday to Saturday, 10–4. This Saturday: closed for repairs.',['Friday at noon','Saturday at noon','Sunday at noon'],'Пятница входит в обычные часы и не попадает под указанное исключение.'),
    choice('Какое правило действует в воскресенье?','Pool: weekdays 7–8; weekends 9–5. Last entry one hour before closing.',['Last entry is at four.','Last entry is at five.','Last entry is at seven.'],'В выходной закрытие в пять, последнего посетителя впускают за час до него.')
  ],
  'hb-a2-steps':[
    order('Соберите инструкцию, сохранив начальное и последующее действие.','Сначала введите код. Потом откройте дверь.',['First','enter the code.','Then','open the door.'],'First относится к вводу кода, then — к открыванию двери.'),
    choice('Какая инструкция оставляет чай в воде на три минуты?','You have already put the tea bag in the cup.',['Add hot water. Wait three minutes, then take the bag out.','Take the bag out. Wait three minutes, then add water.','Wait three minutes before putting any water in and remove the bag at once.'],'Только первая последовательность оставляет пакетик в воде в течение трёх минут.')
  ],
  'hb-a2-exchange':[
    choice('Что попросить, если нужна та же куртка другого цвета?','The size is right. You would like the green jacket instead of the black one.',['Could I exchange it for the green one?','Could you shorten the sleeves?','Could I have all my money back?'],'Exchange и название нужного цвета передают цель.'),
    listen('Что в итоге получит покупатель?','We have no blue mugs left. I can give you a refund. Is that all right? Yes, thank you.',['Their money back','A smaller blue mug','A shop receipt instead of the purchase price'],'Продавец предложил refund, и покупатель согласился.')
  ],
  'hb-a2-place-prepositions':[
    gap('Выберите in, on или at для поверхности.','The menu is lying flat ___ the table.','on','Меню лежит сверху на поверхности стола.'),
    choice('Где искать открытку?','It isn’t on the box. Open the box and look inside.',['In the box','Under the box','Behind the box'],'Слова open и inside указывают на внутреннее пространство.')
  ]
};
