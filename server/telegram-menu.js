const sections = {
  home: { label: 'Открыть Speechy' },
  daily: { label: 'Занятие дня', command: 'learn', description: 'Начать занятие дня', text: 'Откройте занятие дня в Speechy.' },
  dictionary: { label: 'Мой словарь', command: 'words', description: 'Открыть свой словарь', text: 'В словаре можно найти перевод и повторить сохранённые слова.' },
  call: { label: 'Разговор', command: 'talk', description: 'Начать разговор на английском', text: 'Откройте разговорную практику и выберите тему.' },
  classroom: { label: 'Мой класс', command: 'class', description: 'Перейти в учебный класс', text: 'Откройте класс, чтобы посмотреть задания и материалы.' },
  streak: { label: 'Серия занятий', command: 'streak', description: 'Посмотреть календарь занятий', text: 'Откройте календарь, чтобы посмотреть дни занятий и награды.' },
};
const chatViews = {
  menu: 'Меню', help: 'Помощь', word: 'Слово дня', progress: 'Мой прогресс',
};
const help = 'Выберите раздел в меню. Занятия, словарь и разговор откроются внутри Telegram.\n\n/word покажет слово дня с примером прямо в чате. /progress покажет серию и очки вашего профиля.\n\nЕсли вы начали вход на другом устройстве, подтвердите запрос для этого устройства и вернитесь в исходную вкладку.';

export function telegramSection(value) {
  return typeof value === 'string' && Object.hasOwn(sections, value) ? value : null;
}

function appButton(origin, section) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Для Mini App нужен публичный HTTPS-адрес школы без пути и параметров.');
  }
  url.searchParams.set('telegram', '1');
  url.searchParams.set('section', section);
  return { text: sections[section].label, web_app: { url: url.href } };
}
const chatButton = key => ({ text: chatViews[key], callback_data: 'speechy:' + key });
const keyboard = rows => ({ inline_keyboard: rows });

export function telegramCommandView(command) {
  if (command === 'start' || Object.hasOwn(chatViews, command)) return command;
  return Object.keys(sections).find(key => sections[key].command === command) || null;
}
export function telegramCallbackView(data) {
  if (typeof data !== 'string' || !data.startsWith('speechy:')) return null;
  const key = data.slice(8);
  return Object.hasOwn(chatViews, key) ? key : null;
}
export function telegramChatReply(view, origin, detail) {
  const open = key => appButton(origin, key);
  if (view === 'start' || view === 'menu') {
    return { text: view === 'start' ? 'Добро пожаловать в Speechy! С чего начнём?' : 'Какой раздел открыть?',
      reply_markup: keyboard([[open('home')], [open('daily'), open('call')], [open('dictionary'), open('classroom')],
        [chatButton('word'), chatButton('progress')], [open('streak'), chatButton('help')]]) };
  }
  if (view === 'help') return { text: help, reply_markup: keyboard([[open('home'), chatButton('menu')]]) };
  if (view === 'word') {
    const w = detail;
    return { text: `Слово дня · ${w.level}\n\n${w.term} ${w.ipa} — ${w.meaning}\n\n${w.example}\n${w.translation}`,
      reply_markup: keyboard([[open('dictionary'), chatButton('menu')]]) };
  }
  if (view === 'progress') {
    if (!detail) return { text: 'Уже учитесь в Speechy? В своём профиле откройте «Аккаунт» и нажмите «Привязать Telegram». Если вы впервые в школе, войдите по кнопке ниже.',
      reply_markup: keyboard([[{...open('home'), text: 'Войти в Speechy'}, chatButton('menu')]]) };
    const unit = { one: 'день', few: 'дня', many: 'дней' }[new Intl.PluralRules('ru').select(detail.streak)] || 'дней';
    return { text: `Ваш прогресс в Speechy\n\nСерия — ${detail.streak} ${unit}\nОчки опыта — ${detail.xp} XP`,
      reply_markup: keyboard([[open('streak'), chatButton('menu')]]) };
  }
  return { text: sections[view].text, reply_markup: keyboard([[open(view), chatButton('menu')]]) };
}

export function telegramBotSettings(origin) {
  const commands = [
    { command: 'start', description: 'Открыть Speechy' },
    { command: 'menu', description: 'Показать разделы школы' },
    { command: 'word', description: 'Получить слово дня с примером в чате' },
    { command: 'progress', description: 'Посмотреть свою серию и очки в чате' },
    ...Object.values(sections).filter(s => s.command).map(({command, description}) => ({command, description})),
    { command: 'help', description: 'Помощь по боту и входу' },
  ];
  const description = 'Выберите занятие дня, откройте свой словарь или начните разговор на английском. В разделе класса собраны задания и материалы. Прямо в чате /word показывает слово дня с примером, а /progress — вашу серию и очки.';
  const short_description = 'Уроки английского по уровню, разговорная практика и задания класса в Speechy.';
  const settings = [];
  for (const language of [{}, {language_code: 'ru'}]) {
    settings.push({method: 'setMyCommands', body: {commands, scope: {type: 'all_private_chats'}, ...language}},
      {method: 'setMyShortDescription', body: {short_description, ...language}},
      {method: 'setMyDescription', body: {description, ...language}});
  }
  settings.push({method: 'setChatMenuButton', body: {menu_button: {type: 'web_app', ...appButton(origin, 'home')}}});
  return settings;
}
