(() => {
  const root = document.documentElement;
  // A restored document may already have the tint of a mounted route.
  if (root.dataset.surface && !['status','splash'].includes(root.dataset.surface)) return;
  let dark = false;
  try {
    const saved = localStorage.getItem('speechy-theme-v2');
    dark = saved === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches :
      (saved || localStorage.getItem('speechy-theme')) === 'dark';
    root.lang = localStorage.getItem('speechy-ui-language') === 'en' ? 'en' : 'ru';
  } catch { /* The default remains usable when private storage is unavailable. */ }
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.surface = 'status';
  const meta = document.querySelector('meta[name="theme-color"]');
  const paper = getComputedStyle(root).getPropertyValue('--status-paper').trim();
  if (meta) meta.content = paper || (dark ? '#1b181e' : '#fff');
})();
