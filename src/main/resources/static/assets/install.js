'use strict';
(() => {
  const standalone = window.matchMedia('(display-mode: standalone)');
  let installed = false, prompt;
  const controls = () => {
    const hide = installed || standalone.matches || navigator.standalone === true;
    document.querySelectorAll('[data-install-tally]').forEach(b => b.hidden = hide);
  };
  function instructions() {
    let dialog = document.getElementById('installGuide');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'installGuide';
      dialog.setAttribute('aria-labelledby','installTitle');
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const steps = ios
        ? 'Open this page in Safari. Tap Share, then Add to Home Screen. Enable Open as Web App if shown, then tap Add.'
        : /Android/.test(navigator.userAgent)
          ? 'Open this page in Chrome. Tap the three-dot menu, then Add to Home screen. Choose Install or Create shortcut and confirm.'
          : 'Open Tally in Chrome or Edge and use the install icon in the address bar or the browser menu. On a Mac, you can also use File > Add to Dock in Safari.';
      dialog.innerHTML = '<img src="/assets/tally-192.png" width="58" height="58" alt="">'+
        '<h2 id="installTitle">Install Tally</h2><p></p>'+
        '<small>You need an internet connection for your tracker. Sign in with your existing account if asked.</small>'+
        '<form method="dialog"><button class="btn action">Got it</button></form>';
      dialog.querySelector('p').textContent = steps;
      document.body.append(dialog);
    }
    if (!dialog.open) dialog.showModal();
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event;
    controls();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    prompt = null;
    controls();
  });
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-install-tally]');
    if (!button || button.hidden) return;
    const request = prompt;
    prompt = null;
    if (!request) return instructions();
    button.disabled = true;
    try {
      await request.prompt();
      await request.userChoice;
    } catch { instructions(); }
    finally { button.disabled = false; }
  });
  standalone.addEventListener?.('change', controls);
  document.addEventListener('tally:install-controls', controls);
  controls();
})();
