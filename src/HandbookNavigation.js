const savedInThisTab = new Map();

export function catalogueFilters(raw, levels, skills) {
  const params = new URLSearchParams(typeof raw === 'string' ? raw.split('?')[1] || '' : raw || {});
  return {
    level: levels.includes(params.get('level')) ? params.get('level') : 'all',
    skill: Object.hasOwn(skills, params.get('skill')) ? params.get('skill') : 'all',
    q: (params.get('q') || '').slice(0,160),
  };
}
export function catalogueUrl(filters) {
  const params = new URLSearchParams();
  if (filters.level !== 'all') params.set('level',filters.level);
  if (filters.skill !== 'all') params.set('skill',filters.skill);
  if (filters.q) params.set('q',filters.q);
  return '#/handbook' + (params.size ? '?' + params : '');
}
export function rememberCatalogue(key, data) {
  savedInThisTab.set(key,data);
  try { sessionStorage.setItem(key,JSON.stringify(data)); } catch {}
}
export function recalledCatalogue(key) {
  let data = savedInThisTab.get(key);
  if (!data) { try { data = JSON.parse(sessionStorage.getItem(key)); } catch {} }
  if (!data || !/^#\/handbook(?:\?[^#]*)?$/.test(data.hash) || !Number.isFinite(data.top)) return null;
  return data;
}
export function plainNavigation(event) {
  return event.button===0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
}
export function updateCatalogueAddress(filters) {
  const hash=catalogueUrl(filters);
  if (hash!==location.hash) history.replaceState({...history.state,speechyHash:hash,speechyScroll:window.scrollY},'',hash);
}
