// Return a small waiting page only when the server fails or is still starting.
// Neither HTML from Tally nor API responses are stored by this worker.
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== location.origin ||
      !['/', '/index.html', '/dashboard.html'].includes(url.pathname)) return;
  event.respondWith(loadPage(request));
});

async function loadPage(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(request, {signal: controller.signal});
    if (![502, 503, 504].includes(response.status) && response.headers.get('x-render-routing') !== 'no-deploy')
      return response;
  } catch { /* A cold server or a broken connection can both fail navigation. */ }
  finally { clearTimeout(timer); }
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Opening Tally</title>' +
    '<style>body{display:grid;place-items:center;margin:0;padding:1rem;min-height:85vh;background:#f5f7ee;color:#163831;font:1rem/1.5 system-ui}' +
    'main{max-width:25rem}b{color:#087050}h1{letter-spacing:-.04em}button{background:#155441;color:white;padding:.9rem 1.5rem;border:0;border-radius:2rem;font:inherit;cursor:pointer}</style>' +
    '<main><b>Tally / Expense Tracker</b><h1>Opening your workspace</h1>' +
    '<p role="status">Connecting to Tally...</p><button onclick="location.reload()">Try again</button></main>' +
    '<script>(' + waitUntilReady.toString() + ')()</script></html>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
}
async function waitUntilReady() {
  const message = document.querySelector('[role=status]');
  const started = Date.now();
  for (let delay = 1500; Date.now() - started < 180000; delay = Math.min(delay*1.6,12000)) {
    message.textContent = navigator.onLine
      ? 'The server may be waking up. This can take a few minutes. We will retry automatically.'
      : 'You appear to be offline. Reconnect to continue.';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('/actuator/health', {signal:controller.signal, cache:'no-store', credentials:'omit'});
      if (response.ok && (await response.json()).status === 'UP') {
        // A healthy API can coexist with a gateway failure on this page.
        const page = await fetch(location.pathname, {signal:controller.signal, cache:'no-store', credentials:'omit'});
        if (page.ok && (page.headers.get('content-type') || '').includes('text/html') &&
            (await page.text()).includes('/app.js')) {
          location.reload();
          return;
        }
      }
    } catch { /* Retry until the deadline. */ }
    finally { clearTimeout(timer); }
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  message.textContent = 'Tally is still unavailable. Check your connection and try again in a few minutes.';
}
