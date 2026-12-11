// An installed web app may get a new storage container. Its manifest carries the
// shared lesson or class invitation into the first launch, even without cookies.
(() => {
  const cookieName = 'speechy_install_target';
  const usedKey = 'speechy.install.used';
  const basicRoutes = new Set(['home','training','classroom','dictionary','word','handbook','practice','assignments','library','streak','rewards','call']);
  const routeParameters = new Set(['id','level','skill','kind','topic','length','view','mode','from','assignment']);
  const staticManifest = '/manifest-phone.webmanifest';
  let pending = '';

  function classCode(input) {
    const value = (input || '').slice(0, 64).trim().toUpperCase().replace(/[\s-]/g, '');
    return /^[A-Z0-9]{2,32}$/.test(value) ? value : '';
  }
  function safeRoute(hash) {
    if (!hash.startsWith('#/') || hash.length > 420) return '';
    const [path, query] = hash.slice(2).split('?');
    const parts = path.split('/');
    if (!basicRoutes.has(parts[0]) || parts.length > 3 || !parts.every(part => /^[a-z0-9_-]{1,100}$/i.test(part))) return '';
    const safeQuery = new URLSearchParams();
    for (const [key,value] of new URLSearchParams(query)) {
      if (routeParameters.has(key) && /^[a-z0-9_-]{1,100}$/i.test(value)) safeQuery.set(key,value);
    }
    if (path === 'home' && !safeQuery.size) return '';
    return '#/' + path + (safeQuery.size ? '?' + safeQuery : '');
  }
  function telegramReturn(url) {
    return url.searchParams.has('telegram_return') || url.searchParams.has('telegram') ||
      /tgWebAppData|^#\/telegram(?:[-/?]|$)/i.test(url.hash);
  }
  function target(url) {
    if (telegramReturn(url)) return '';
    const join = classCode(url.searchParams.get('join'));
    const route = safeRoute(url.hash);
    const params = new URLSearchParams();
    if (join) params.set('join', join);
    if (route) params.set('route', route);
    return params.toString();
  }
  function encode(params) {
    return btoa(params).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
  }
  function fromToken(token) {
    if (!/^[\w-]{1,700}$/.test(token || '')) return '';
    try {
      const params = new URLSearchParams(atob(token.replace(/-/g,'+').replace(/_/g,'/')));
      const clean = new URL(location.origin);
      clean.hash = params.get('route') || '';
      if (params.get('join')) clean.searchParams.set('join', params.get('join'));
      const normalized = target(clean);
      return normalized && encode(normalized) === token ? normalized : '';
    } catch { return ''; }
  }
  function safeAddress(params, pathname = '/') {
    const url = new URL(pathname, location.origin);
    const values = new URLSearchParams(params);
    if (values.has('join')) url.searchParams.set('join',values.get('join'));
    url.hash = values.get('route') || '';
    return url;
  }
  function writeCookie(value, lifetime) {
    try {
      document.cookie = cookieName + '=' + value + '; Path=/; Max-Age=' + lifetime + '; SameSite=Lax' +
        (location.protocol === 'https:' ? '; Secure' : '');
    } catch {}
  }
  function readCookie() {
    try { return (document.cookie.split('; ').find(part => part.startsWith(cookieName+'=')) || '').slice(cookieName.length+1); }
    catch { return ''; }
  }
  function wasUsed(token) {
    try { return localStorage.getItem(usedKey) === token; } catch { return false; }
  }
  function prepare(installed) {
    const url = new URL(location.href);
    if (telegramReturn(url)) { pending=''; return; }
    const direct = target(url);
    if (!installed) {
      pending = direct ? encode(direct) : '';
      if (pending) writeCookie(pending, 86400);
      if (url.pathname === '/' && [...url.searchParams.keys()].every(key => key === 'join') &&
          (!url.hash || url.hash === '#/home' || safeRoute(url.hash))) {
        url.pathname = '/school';
        history.replaceState(history.state,'',url);
      }
      return;
    }
    // A real deep link has priority over the launcher retained by the OS.
    const launch = url.searchParams.get('install_start') || '';
    const cookie = readCookie();
    const shared = direct || fromToken(cookie) || (!wasUsed(launch) && fromToken(launch));
    if (fromToken(launch)) {
      try { localStorage.setItem(usedKey, launch); } catch {}
    }
    if (cookie) writeCookie('', 0);
    if (shared && !direct && (!url.hash || url.hash === '#/home') && (url.pathname === '/' || url.pathname === '/school')) {
      history.replaceState(history.state,'',safeAddress(shared));
    } else if (url.searchParams.has('install_start')) {
      url.searchParams.delete('install_start');
      history.replaceState(history.state,'',url);
    }
  }
  window.SpeechyInstallDestination = {
    prepare,
    manifestHref: () => pending ? '/api/install-manifest?start=' + pending : staticManifest,
    joinCode: () => new URLSearchParams(target(new URL(location.href))).get('join') || '',
    shareHref: () => safeAddress(target(new URL(location.href)), '/school').href
  };
})();
