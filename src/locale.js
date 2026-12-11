const system=matchMedia('(prefers-color-scheme: dark)');
function stored(key,fallback){try{return localStorage.getItem('speechy-'+key)||fallback}catch{return fallback}}
function persist(key,value){try{localStorage.setItem('speechy-'+key,value)}catch{}}
let lang=stored('ui-language','ru')==='en'?'en':'ru';
let en={};
if(lang==='en'){
  try { en=(await import('./locale-en.js')).default; }
  catch { lang='ru'; }
}
export function uiText(text){if(lang!=='en'||typeof text!=='string')return text;return en[text]??(en[text.trim()]?text.replace(text.trim(),en[text.trim()]):text);}
const themes=['system','light','dark'];
function preferredTheme(){
  const saved=stored('theme-v2','');
  if(themes.includes(saved))return saved;
  return stored('theme','light')==='dark'?'dark':'light';
}
let preferred=preferredTheme();
function applyTheme(){
  document.documentElement.dataset.theme=preferred==='system'?(system.matches?'dark':'light'):preferred;
}
document.documentElement.lang=lang;
applyTheme();
system.addEventListener('change',applyTheme);
window.addEventListener('storage',event=>{
  if(event.key==='speechy-theme-v2'||event.key==='speechy-theme'||event.key===null){preferred=preferredTheme();applyTheme();}
});
window.addEventListener('speechy-preferences',({detail})=>{
  if(!detail)return;
  if(themes.includes(detail.theme)){
    preferred=detail.theme;
    persist('theme-v2',preferred);
    applyTheme();
  }
  if(['ru','en'].includes(detail.language)&&detail.language!==lang){persist('ui-language',detail.language);location.reload();}
});
