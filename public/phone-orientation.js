// Shared by the app and the standalone 404. Orientation changes leave the page mounted.
(() => {
  const root = document.documentElement;
  const ua = navigator.userAgent;
  const orientation = screen.orientation;
  const displayMode = matchMedia('(display-mode: standalone)');
  const fullMode = matchMedia('(display-mode: fullscreen)');
  const isInstalled = () => navigator.standalone === true || displayMode.matches ||
    (fullMode.matches && !document.fullscreenElement && !document.webkitFullscreenElement);
  const handsetUA = /iPhone|iPod|Windows Phone/i.test(ua);
  const appleDesktopTouch = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  const tabletUA = /iPad|Tablet|Kindle|Silk\//i.test(ua);
  const mobileUA = /Android|Mobi/i.test(ua) || navigator.userAgentData?.mobile === true;
  const manifest = document.querySelector('[data-speechy-manifest]');
  // Keep the browser's one-shot event even if the install instructions are still downloading.
  const prompt = window.SpeechyInstallPrompt = {pending:null, completed:false};
  window.addEventListener('beforeinstallprompt', event => {
    if (root.dataset.entry !== 'install' || typeof event.prompt !== 'function') return;
    event.preventDefault();
    prompt.pending = event;
    window.dispatchEvent(new Event('speechy-install-prompt'));
  });
  window.addEventListener('appinstalled', () => {
    prompt.pending = null;
    prompt.completed = true;
    window.dispatchEvent(new Event('speechy-installed'));
  });
  let lastInstalled;
  let previousShortSide;
  let telegramVerified = false;
  let telegramLaunchMissing = false;

  function telegramHost() {
    if (typeof window.TelegramWebviewProxy?.postEvent === 'function' || typeof window.external?.notify === 'function') return true;
    if (window.parent === window) return false;
    try {
      const parent = location.ancestorOrigins?.[0] || new URL(document.referrer).origin;
      return ['https://web.telegram.org','https://webk.telegram.org','https://webz.telegram.org'].includes(parent);
    } catch { return false; }
  }

  function classify() {
    if (tabletUA) return 'tablet';
    if (handsetUA) return 'phone';
    if (!appleDesktopTouch && !mobileUA) return 'desktop';
    if (/Android/i.test(ua) && !/Mobile/i.test(ua) && navigator.userAgentData?.mobile !== true) return 'tablet';
    let short = Math.min(screen.width, screen.height);
    if (previousShortSide && document.activeElement?.matches('input,textarea,[contenteditable=true]') &&
        screen.width === previousShortSide && innerWidth <= previousShortSide + 2 && short < previousShortSide) short = previousShortSide;
    previousShortSide = short;
    return short < 600 ? 'phone' : 'tablet';
  }
  function updateDevice() {
    const device = classify();
    const installed = isInstalled();
    const phone = device === 'phone';
    const old = root.dataset.entry;
    const destination = window.SpeechyInstallDestination;
    const changed = device !== root.dataset.device || installed !== lastInstalled;
    if (changed && phone) destination?.prepare(installed);
    const callback = /^\/(?:index\.html)?$/.test(location.pathname) && new URLSearchParams(location.search).get('telegram_return') === '1';
    const inTelegram = telegramHost();
    const marked = new URLSearchParams(location.search).get('telegram')==='1' || new URLSearchParams(location.hash.slice(1)).has('tgWebAppData') || Boolean(window.Telegram?.WebApp?.initData);
    const mini = inTelegram && (telegramVerified || marked && !telegramLaunchMissing);
    const entry = callback ? 'telegram-return' : mini ? (telegramVerified ? 'app' : 'telegram-auth') : phone && (!installed || inTelegram) ? 'install' : 'app';
    if (device !== root.dataset.device) root.dataset.device = device;
    lastInstalled = installed;
    if (manifest && (changed || !manifest.hasAttribute('href'))) {
      manifest.href = phone ? (destination?.manifestHref() || '/manifest-phone.webmanifest') : '/manifest.webmanifest';
    }
    if (entry === old) return;
    if (entry === 'install') root.dataset.surface = 'install';
    else if (root.dataset.surface === 'install') root.dataset.surface = 'status';
    root.dataset.entry = entry;
    updateTint();
    window.dispatchEvent(new Event('speechy-entry-change'));
  }

  let uprightWidth = 0;
  let gate;
  let previousFocus;
  let obscured;
  let topLayer;
  let requested = false;
  let locking = false;
  let applied = false;
  let retryGesture;

  function isLandscape() {
    // Both the CSS orientation query and the visual viewport can flip when a keyboard opens.
    const type = orientation?.type;
    let sideways;
    if (type === 'landscape-primary' || type === 'landscape-secondary') sideways = true;
    else if (type === 'portrait-primary' || type === 'portrait-secondary') sideways = false;
    else if (typeof window.orientation === 'number') sideways = Math.abs(window.orientation) % 180 === 90;
    else sideways = screen.width > screen.height;
    if (!sideways) { uprightWidth = window.innerWidth; return false; }
    // Some mobile web views also report a landscape orientation for their resized drawing
    // area. A phone turn changes the page width; opening an upright keyboard does not.
    const width = window.innerWidth;
    if (screen.height > screen.width && width <= screen.width + 2) return false;
    const editing = root.dataset.keyboard === 'open' ||
      document.activeElement?.matches('input:not([type=button],[type=range],[type=file],[type=checkbox],[type=radio]),textarea,[contenteditable=true]');
    return !(editing && uprightWidth && Math.abs(width - uprightWidth) <= 2);
  }

  function updateTint() {
    const tint = document.querySelector('meta[name=theme-color]');
    const color = getComputedStyle(root).getPropertyValue('--sp-status-color').trim();
    if (tint && color && tint.content !== color) tint.content = color;
    window.dispatchEvent(new Event('speechy-status-sync'));
  }

  function createGuide() {
    const dialog = document.createElement('dialog');
    dialog.id = 'sp-phone-portrait';
    dialog.tabIndex = -1;
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'sp-phone-portrait-title');
    dialog.innerHTML = '<div class="sp-phone-portrait-content">' +
      '<img src="/owls/owl-phone.webp" width="322" height="329" alt="">' +
      '<h1 id="sp-phone-portrait-title"><span lang="ru">Поверните телефон вертикально</span>' +
      '<span lang="en">Turn your phone upright</span></h1></div>';
    dialog.addEventListener('cancel', event => event.preventDefault());
    document.body.append(dialog);
    return dialog;
  }

  function present() {
    if (typeof gate.showModal === 'function') {
      gate.showModal();
    } else {
      const content = root.dataset.entry === 'install' ? document.getElementById('sp-install-guide') : document.querySelector('#root, body > main');
      if (content && !content.inert) {
        obscured = content;
        content.inert = true;
      }
      gate.setAttribute('open', '');
    }
    gate.focus({preventScroll:true});
  }

  function sync() {
    if (!document.body || document.visibilityState === 'hidden') return;
    if (root.dataset.device === 'phone' && isLandscape()) {
      if (gate?.hasAttribute('open')) return;
      gate ||= createGuide();
      previousFocus = document.activeElement;
      root.dataset.phoneLandscape = '';
      present();
      // A pending route can finish opening a native modal while the phone is sideways.
      // Keep that modal intact underneath the guide and restore its focus on return.
      if (gate.showModal) {
        topLayer = new MutationObserver(records => {
          if (!gate.open) return;
          const modal = records.find(({target}) =>
            target !== gate && target instanceof HTMLDialogElement && target.open);
          if (!modal) return;
          if (modal.target.contains(document.activeElement)) previousFocus = document.activeElement;
          gate.close();
          present();
        });
        topLayer.observe(document.body, {subtree:true, attributes:true, attributeFilter:['open']});
      }
    } else {
      if (!gate?.hasAttribute('open')) return;
      topLayer?.disconnect();
      topLayer = null;
      delete root.dataset.phoneLandscape;
      if (gate.close) gate.close();
      else gate.removeAttribute('open');
      if (obscured) { obscured.inert = false; obscured = null; }
      if (previousFocus?.isConnected && previousFocus !== document.body && previousFocus !== document.activeElement) {
        previousFocus.focus({preventScroll:true});
      }
      previousFocus = null;
    }
    updateTint();
  }

  function clearRetry() {
    retryGesture?.abort();
    retryGesture = null;
  }

  async function tryLock(afterGesture = false) {
    if (root.dataset.device !== 'phone' || !isInstalled() || document.visibilityState === 'hidden' || typeof orientation?.lock !== 'function' ||
        locking || (requested && !afterGesture)) return;
    requested = true;
    locking = true;
    try {
      await orientation.lock('portrait');
      applied = true;
      if (!isInstalled() || root.dataset.device !== 'phone') { orientation.unlock?.(); applied = false; }
    } catch (error) {
      // Some installed browsers allow a lock only after a gesture. A normal tab never requests fullscreen.
      if (!afterGesture && isInstalled() && ['SecurityError', 'NotAllowedError'].includes(error?.name)) {
        clearRetry();
        retryGesture = new AbortController();
        const retry = event => {
          if (!event.isTrusted) return;
          clearRetry();
          void tryLock(true);
        };
        for (const event of ['pointerup', 'keyup']) {
          window.addEventListener(event, retry, {capture:true, passive:true, signal:retryGesture.signal});
        }
      }
    } finally {
      locking = false;
      sync();
    }
  }

  function check() {
    const before = root.dataset.device;
    updateDevice();
    if (before && before !== root.dataset.device) {
      requested = false;
      clearRetry();
      if (applied && root.dataset.device !== 'phone') { orientation.unlock?.(); applied = false; }
    }
    sync();
  }
  function resume() { check(); void tryLock(); }
  window.addEventListener('speechy-telegram-auth-finished',event=>{
    if (root.dataset.entry !== 'telegram-auth' || event.detail?.confirmed !== true) return;
    telegramVerified = true;
    root.setAttribute('data-telegram-app','');
    updateDevice();
  });
  window.addEventListener('speechy-telegram-launch-missing',()=>{
    if (root.dataset.entry !== 'telegram-auth') return;
    telegramLaunchMissing = true;
    updateDevice();
  });
  orientation?.addEventListener?.('change', resume);
  window.addEventListener('orientationchange', resume);
  window.addEventListener('resize', resume, {passive:true});
  window.addEventListener('focus', resume);
  window.addEventListener('pageshow', resume);
  window.addEventListener('hashchange', () => {
    if (root.dataset.entry !== 'install' || !window.SpeechyInstallDestination) return;
    window.SpeechyInstallDestination.prepare(false);
    if (manifest) manifest.href = window.SpeechyInstallDestination.manifestHref();
    window.dispatchEvent(new Event('speechy-install-target-change'));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { requested = false; clearRetry(); }
    else resume();
  });
  function displayChanged() {
    requested = false;
    clearRetry();
    if (applied && !isInstalled()) { orientation.unlock?.(); applied = false; }
    resume();
  }
  for (const mode of [displayMode, fullMode]) {
    if (mode.addEventListener) mode.addEventListener('change', displayChanged);
    else mode.addListener(displayChanged);
  }
  document.addEventListener('fullscreenchange', displayChanged);
  document.addEventListener('DOMContentLoaded', resume, {once:true});
  resume();
})();
