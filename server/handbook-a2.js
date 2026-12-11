export const a2Chapters = [
  {
    key:'compare', skill:'grammar', title:'Как сравнить два варианта',
    aliases:['comparatives','than','as as','сравнительная степень','сравнение'], goal:'Сказать, что дешевле, быстрее или настолько же удобно.',
    paragraphs:['При сравнении двух вещей с коротким прилагательным часто используют -er и than. Так cheap превращается в cheaper. У длинных прилагательных, например expensive, сравнительную степень обычно образует more.','Равенство передаёт as + обычное прилагательное + as. В not as crowded as говорится, что людей в первом месте меньше.'],
    examples:[['The ferry is cheaper than the train.','Паром дешевле поезда.'],['This room is as quiet as that one.','В этой комнате так же тихо, как в той.']],
    mistake:['This bag is more lighter.','В lighter уже есть показатель сравнения. Достаточно This bag is lighter.'],
    check:['У двух дорог одинаковая длина. Какая фраза это передаёт?',['The red road is longer.','The red road is as long as the blue road.','The blue road is shorter.'],1,'As long as указывает на одинаковую длину.']
  },
  {
    key:'quantities', skill:'grammar', title:'How many или how much',
    aliases:['countable uncountable','how much how many','исчисляемые неисчисляемые','количество'], goal:'Задать вопрос о количестве предметов или вещества.',
    paragraphs:['Для предметов, которые в данном значении считают по одному, используйте how many и множественное число. Для количества вещества, например rice или flour, подойдёт how much.','Искомая единица может изменить вопрос. How much water? спрашивает о количестве воды, а How many bottles of water? — о числе бутылок.'],
    examples:[['How many eggs do we need?','Сколько нам нужно яиц?'],['How much flour is left?','Сколько муки осталось?']],
    mistake:['How many bread do we need?','В этом значении bread обозначает продукт. Спросите How much bread…? или How many loaves…?'],
    check:['Повар считает отдельные ложки. Как начать вопрос о них?',['How much spoons','How many spoons','How much spoon'],1,'Spoons можно пересчитать по одной.']
  },
  {
    key:'experience', skill:'grammar', title:'Бывало ли это раньше',
    aliases:['present perfect simple','ever never','past simple','жизненный опыт'], goal:'Спросить об опыте и перейти к конкретной дате.',
    paragraphs:['Чтобы спросить об опыте до настоящего момента, используйте Have you ever…? и третью форму глагола. Вопрос оставляет время события открытым.','Когда собеседник называет законченный период, например last winter, обычный выбор — Past Simple. Можно сначала спросить об опыте, а после этого уточнить дату.'],
    examples:[['Have you ever ridden a horse?','Ты когда-нибудь ездил верхом?'],['Yes, I rode one last summer.','Да, я ездил прошлым летом.']],
    mistake:['I have visited Rome in 2021.','Здесь указан конкретный законченный год. В нейтральном сообщении используйте I visited Rome in 2021.'],
    check:['Как спросить, был ли друг когда-нибудь в горах?',['Were you there on Monday?','Are you there now?','Have you ever been to the mountains?'],2,'Have you ever been оставляет дату открытой и спрашивает об опыте.']
  },
  {
    key:'borrow-lend', skill:'vocab', title:'Взять на время или одолжить',
    aliases:['borrow lend','одолжить брать давать','give back','взаймы'], goal:'Подобрать глагол по направлению передачи вещи.',
    paragraphs:['Тот, кто временно получает вещь, может сказать I borrow it. Тот, кто её даёт, говорит I lend it. Для проверки представьте, в чьих руках вещь окажется в конце разговора.','From вводит владельца после borrow. После lend получателя можно назвать сразу или добавить с to после вещи. Give back обозначает обратное действие.'],
    examples:[['I borrowed a camera from Bea.','Я взял камеру у Беа на время.'],['Bea lent me her camera.','Беа одолжила мне свою камеру.']],
    mistake:['Can you borrow me your ruler?','У собеседника линейка уже есть и он будет давать её вам. Скажите Can you lend me your ruler?'],
    check:['Вы дали Ане ключ на час. Что скажете от своего имени?',['I borrowed a key from Ana.','I lent Ana my key.','I kept Ana’s key.'],1,'Предмет двигался от говорящего к Ане, поэтому нужен lent.']
  },
  {
    key:'catch-miss', skill:'vocab', title:'Успеть на поезд или пропустить его',
    aliases:['catch miss','public transport','опоздать','успеть на автобус','get off'], goal:'Рассказать, удалось ли сесть на нужный транспорт.',
    paragraphs:['Catch the bus означает успеть на автобус и уехать на нём. Miss the bus часто означает прийти после его отправления. После этих глаголов можно прямо назвать вид транспорта.','Get on обозначает посадку, get off — выход. Обратите внимание, описывает человек результат гонки со временем или действие на остановке.'],
    examples:[['We ran and caught the last train.','Мы побежали и успели на последний поезд.'],['Get off the bus at the park.','Сойдите с автобуса у парка.']],
    mistake:['I lost the bus, если вы прибежали после его отправления.','О таком опоздании обычно говорят I missed the bus.'],
    check:['Поезд ушёл до того, как Ли вышел на платформу. Как это описать?',['Lee caught the train.','Lee got off the train.','Lee missed the train.'],2,'Missed показывает, что уехать на этом поезде не удалось.']
  },
  {
    key:'past-sounds', skill:'pronunciation', title:'Три звучания окончания -ed',
    aliases:['past tense pronunciation','ed endings','окончание ed','/t/','/d/','/ɪd/'], goal:'Услышать, добавляет ли окончание прошедшего времени отдельный слог.',
    paragraphs:['В helped окончание звучит как /t/, в cleaned — как /d/. Оба слова сохраняют прежнее число слогов. Последний звук основы влияет на звучание окончания.','После /t/ или /d/ появляется дополнительный слог, например в wanted или needed. При повторении соедините окончание с основой, сохраняя различие в числе слогов.'],
    examples:[['I helped my neighbour.','Я помог соседу.'],['We needed a new key.','Нам понадобился новый ключ.']],
    mistake:['В слове walked нужно отдельно произнести букву e.','У walked один слог, а на конце слышится /t/.'],
    check:['В каком слове -ed образует дополнительный слог?',['Played','Started','Looked'],1,'Start заканчивается на /t/, поэтому в started появляется ещё один слог.']
  },
  {
    key:'teen-ty', skill:'pronunciation', title:'Числа thirteen и thirty',
    aliases:['teen ty','numbers','thirteen thirty','числительные','тринадцать тридцать'], goal:'Различить числа на -teen и -ty и перепроверить сумму.',
    paragraphs:['У thirteen и thirty похожее начало. В конце thirteen есть звук /n/, у thirty его нет. По такой же схеме различаются fourteen и forty, sixteen и sixty.','В изолированном числе ударение часто помогает, но в связной речи оно может смещаться. Для точной суммы попросите назвать цифры по одной.'],
    examples:[['Did you say thirteen or thirty?','Вы сказали тринадцать или тридцать?'],['Sixteen pounds. One, six.','Шестнадцать фунтов. Один, шесть.']],
    mistake:['Если первый слог громче, число обязательно оканчивается на ноль.','В предложении ударение может меняться. Проверьте окончание числа или уточните цифры.'],
    check:['В ответ на уточнение продавец произнёс four, zero. Какую цену записать?',['14','4','40'],2,'Цифры четыре и ноль последовательно образуют 40.']
  },
  {
    key:'voicemail', skill:'listening', title:'Что просят сделать после голосового сообщения',
    aliases:['voicemail','call back','leave a message','голосовое сообщение','перезвонить'], goal:'Услышать, кто должен ответить, каким способом и когда.',
    paragraphs:['Сначала определите, кому адресовано сообщение. Затем найдите глагол просьбы, например call, text или bring. Упомянутое дело может быть причиной звонка, а действие для вас прозвучит позднее.','Before six и after six задают разные границы. Если действий несколько, проверьте, к какому относится указанное время.'],
    examples:[['The shop has your bag. Call them after two.','В магазине нашли вашу сумку. Позвоните туда после двух.'],['Text me before lunch, please.','Пожалуйста, напиши мне до обеда.']],
    mistake:['Please text me означает «позвони мне».','Text означает отправить текстовое сообщение. Для звонка используют call или phone.'],
    check:['I have the tickets. Please text Max before five. Какое действие требуется?',['Забрать билеты у Макса','Написать Максу до пяти','Позвонить Максу после пяти'],1,'Просьба начинается с Please text, а before five задаёт срок.']
  },
  {
    key:'exceptions', skill:'reading', title:'Дни работы и исключения',
    aliases:['opening times','except','closed on','расписание','кроме','часы работы'], goal:'Выяснить, открыт ли пункт в конкретный день.',
    paragraphs:['В расписании сначала найдите обычное время работы. Except отмечает исключение из этого правила. Только после проверки исключения можно выбирать время посещения.','From Monday to Friday в обычном расписании включает оба названных дня. Слова weekdays и weekends различают рабочие дни недели и выходные.'],
    examples:[['Open daily except Tuesday.','Открыто ежедневно, кроме вторника.'],['On Sundays the desk closes at noon.','По воскресеньям стойка закрывается в полдень.']],
    mistake:['Open daily except Friday означает, что пункт работает только по пятницам.','Friday — здесь единственный исключённый день.'],
    check:['Open weekdays, 9–5. Closed this Thursday. Когда на этой неделе можно прийти?',['Thursday at 10','Saturday at 10','Wednesday at 10'],2,'Среда — будний день, на который исключение не распространяется.']
  },
  {
    key:'steps', skill:'writing', title:'Инструкция из двух шагов',
    aliases:['imperatives','first then','инструкции','повелительное наклонение'], goal:'Расположить действия так, чтобы читатель мог их выполнить.',
    paragraphs:['Начните каждый шаг с глагола, например open, choose или press. Адресат у английской инструкции обычно понятен без отдельного you.','First и then показывают порядок. Если до второго шага что-то должно произойти, добавьте короткое условие, например when the light turns green.'],
    examples:[['First open the box. Then take out the card.','Сначала откройте коробку. Затем достаньте карточку.'],['Press the button when the light turns green.','Нажмите кнопку, когда загорится зелёный свет.']],
    mistake:['Cut the paper. First draw the line.','В таком порядке читатель слишком рано разрежет бумагу. Запишите шаги по очереди: First draw the line. Then cut the paper.'],
    check:['Чтобы повесить пальто, сначала нужно открыть шкаф. Какая инструкция подходит?',['Hang up your coat. Then open the wardrobe.','First open the wardrobe. Then hang up your coat.','Leave your coat in the street.'],1,'Во второй инструкции шкаф уже открыт к моменту, когда нужно повесить пальто.']
  },
  {
    key:'exchange', skill:'conversation', title:'Как обменять покупку',
    aliases:['exchange','refund','receipt','возврат','обмен в магазине'], goal:'Объяснить проблему с вещью и попросить нужный обмен.',
    paragraphs:['Назовите саму проблему короткой фразой, например It’s too small. Затем уточните, что хотите получить: другой размер, другой товар или деньги обратно.','An exchange означает обмен, a refund — возврат денег. Receipt — документ о покупке, который продавец может попросить показать.'],
    examples:[['Could I exchange this shirt for a larger one?','Можно обменять эту рубашку на размер больше?'],['Here is my receipt.','Вот мой чек.']],
    mistake:['I’d like a refund, если вы хотите ту же вещь другого размера.','Refund просит вернуть деньги. Для замены назовите вещь и нужный размер после exchange.'],
    check:['Ботинки велики, деньги возвращать не нужно. Что сказать продавцу?',['Could I try a smaller pair?','Could I have my money back?','Where is the café?'],0,'A smaller pair соответствует просьбе о меньшем размере.']
  }
];
