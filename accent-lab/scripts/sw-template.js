/* Foxaloud service worker: offline shell, saved lessons and recordings, and the speech-model runtime. */
const VERSION = '__VERSION__';
const SHELL = 'shell-' + VERSION;
/** the texts: this cache lives on through versions that do not change them */
const DATA = 'data-__TEXTS__';
const isText = u => u.includes('/data/stories/') && !u.endsWith('/index.json');
const MEDIA = 'media-v2';
const RUNTIME = 'runtime-v1';
const PRECACHE = __PRECACHE__;
/** files of each interface language; only the one in use is saved. Its name is kept in the LANG cache between versions */
const LANGS = __LANGS__;
const LANG = 'lang-v1', langKey = () => new URL('./__lang', self.registration.scope).href;
const savedLang = async () => { const r = await (await caches.open(LANG)).match(langKey()); return r ? r.text() : ''; };

self.addEventListener('install', e => {
  // straight from the server, not the browser's HTTP cache, which may still hold the previous version for a few minutes
  e.waitUntil(Promise.all([caches.open(SHELL), savedLang()]).then(([c, l]) => c.addAll([...PRECACHE, ...(LANGS[l] || [])].map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = new Set([SHELL, DATA, MEDIA, RUNTIME, LANG, 'transformers-cache']);
    const keys = await caches.keys();
    // older texts are dropped: they could reference recordings that no longer exist. The ones saved for offline use are saved again
    const again = new Set();
    for (const k of keys) if (k.startsWith('data-') && k !== DATA) for (const r of await (await caches.open(k)).keys()) if (isText(r.url)) again.add(r.url);
    await Promise.all(keys.filter(k => !keep.has(k)).map(k => caches.delete(k)));
    // recordings are stored under content-hashed names; remove the ones this version no longer uses
    try {
      const r = await fetch(new URL('./data/files.json', self.registration.scope).href, { cache: 'no-store' });
      if (r.ok) {
        const { files } = await r.json();
        const live = new Set(files.map(f => new URL('./' + f[0], self.registration.scope).href));
        const mc = await caches.open(MEDIA);
        for (const req of await mc.keys()) if (!live.has(req.url)) await mc.delete(req);
      }
    } catch { /* offline: prune next time */ }
    await self.clients.claim();
    const dc = await caches.open(DATA), list = [...again];
    const next = async () => { for (let u; (u = list.pop());) try { if (!(await dc.match(u))) { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) await dc.put(u, r); } } catch { /* offline or no space */ } };
    await Promise.all([next(), next(), next()]);
  })());
});

async function rangeResponse(req, full) {
  const range = req.headers.get('range');
  if (!range) return full;
  const buf = await full.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const size = buf.byteLength;
  let start = m && m[1] ? parseInt(m[1], 10) : 0;
  let end = m && m[2] ? parseInt(m[2], 10) : size - 1;
  if (m && !m[1] && m[2]) { start = size - parseInt(m[2], 10); end = size - 1; }
  end = Math.min(end, size - 1);
  return new Response(buf.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers: {
    'Content-Type': full.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}

async function cacheFirst(cacheName, req, key) {
  const cache = await caches.open(cacheName);
  let hit = await cache.match(key);
  if (!hit) {
    const res = await fetch(key);
    if (!res.ok) return res;
    await cache.put(key, res.clone()).catch(() => { /* no space left: it still plays */ });
    hit = res;
  }
  return hit;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) return;
  const key = req.url.split('#')[0];
  // the speech model is cached by the recognizer itself (Transformers.js): pass through
  if (u.pathname.includes('/models/')) return;
  if (u.pathname.includes('/audio/')) { e.respondWith(cacheFirst(MEDIA, req, key).then(r => rangeResponse(req, r.clone()))); return; }
  if (u.pathname.includes('/ort/')) { e.respondWith(cacheFirst(RUNTIME, req, key)); return; }
  if (req.mode === 'navigate') {
    // the newest page from the server; the saved one when there is no connection or it is too slow
    e.respondWith((async () => {
      const c = await caches.open(SHELL), own = u.pathname.endsWith('.html') && await c.match(u.origin + u.pathname);
      const saved = own || await c.match(new URL('./index.html', self.registration.scope).href);
      const net = fetch(req);
      if (!saved) return net;
      return Promise.race([net.then(r => r.status >= 500 ? saved.clone() : r, () => saved.clone()), new Promise(z => setTimeout(() => z(saved.clone()), 4000))]);
    })());
    return;
  }
  if (u.pathname.includes('/data/')) {
    // files of this version never change; the texts have their own cache
    e.respondWith(caches.open(isText(key) ? DATA : SHELL).then(async c => {
      const hit = await c.match(key);
      if (hit) return hit;
      const r = await fetch(req).catch(() => null);
      if (r?.ok) c.put(key, r.clone()).catch(() => {});
      return r || Response.error();
    }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});

self.addEventListener('message', e => {
  if (e.data?.type === 'lang') {
    e.waitUntil((async () => {
      await (await caches.open(LANG)).put(langKey(), new Response(e.data.lang));
      const c = await caches.open(SHELL);
      for (const u of LANGS[e.data.lang] || []) if (!(await c.match(u))) { const r = await fetch(new Request(u, { cache: 'reload' })).catch(() => null); if (r?.ok) await c.put(u, r); }
    })());
    return;
  }
  if (e.data?.type !== 'cache-all') return;
  const urls = e.data.urls; const client = e.source;
  e.waitUntil((async () => {
    const mc = await caches.open(MEDIA), dc = await caches.open(DATA), sc = await caches.open(SHELL);
    let done = 0, bytes = 0, failed = 0, i = 0;
    const worker = async () => {
      while (i < urls.length) {
        const u = urls[i++];
        try {
          const c = u.includes('/audio/') ? mc : isText(u) ? dc : sc;
          if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) { bytes += Number(r.headers.get('content-length') || 0); await c.put(u, r); } else failed++; }
        } catch (err) { failed++; /* keep going */ }
        done++;
        if (done % 5 === 0 || done === urls.length) client?.postMessage({ type: 'cache-progress', done, total: urls.length, bytes, failed });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  })());
});
