// node --env-file=.env.local tooling/configure-telegram.mjs [--apply]
import {configureTelegramBot} from '../server/telegram.js';

const flags = process.argv.slice(2);
if (flags.length > 1 || (flags.length === 1 && flags[0] !== '--apply')) {
  console.error('Использование: node tooling/configure-telegram.mjs [--apply]');
  process.exitCode = 2;
} else {
  try {
    const apply = flags[0] === '--apply';
    const settings = await configureTelegramBot(apply);
    console.log(apply ? 'Telegram подтвердил команды, кнопку меню и описание бота.' : JSON.stringify(settings, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
