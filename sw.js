// 離線也能滑：第一次打開就把整個 app 和貼文存進手機。
// 改了程式之後把 V 換一個字，手機就會換成新版。只新增貼文的話不用動這裡。
const V = 'creads-13', D = 'creads-data'; // D 放每天的貼文：寫好就不會再改，換新版也不用重抓
const daily = (p) => /^\/data\/\d{4}-\d{2}-\d{2}\.json$/.test(p);
const SHELL = [
  '/', '/app.css', '/manifest.webmanifest', '/js/app.js', '/js/accounts.js', '/js/plays.js', '/js/util.js',
  '/data/index.json', '/data/open.json', '/data/bank.json', '/data/links.json',
  '/icons/icon-192.png', '/icons/apple-touch-icon.png', '/vendor/katex/katex.min.js', '/vendor/katex/katex.min.css',
  ...['Main-Regular', 'Main-Bold', 'Main-Italic', 'Math-Italic', 'Size1-Regular', 'Size2-Regular', 'Size3-Regular', 'Size4-Regular', 'AMS-Regular', 'Caligraphic-Regular', 'Script-Regular'].map((f) => `/vendor/katex/fonts/KaTeX_${f}.woff2`),
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    await (await caches.open(V)).addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
    try { // 之前的貼文也先存好，沒網路才滑得到；少抓到幾天沒關係，打開時會補
      const ix = await (await caches.match('/data/index.json')).json(), d = await caches.open(D), all = ix.batches.map((b) => `/data/${b}.json${ix.rev?.[b] ? '?v=' + ix.rev[b] : ''}`);
      await Promise.all(all.map(async (u) => (await d.match(u)) || d.add(u).catch(() => {})));
    } catch { /* 打開時會再抓 */ }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== D).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const save = (req, res, box = V) => { if (res.ok) { const c = res.clone(); caches.open(box).then((k) => k.put(req, c)); } return res; };
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // 圖示、字型、公式程式不會變：先用手機裡的
  if (/^\/(vendor|icons)\//.test(u.pathname)) { e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((x) => save(e.request, x)))); return; }
  if (daily(u.pathname)) { e.respondWith(caches.open(D).then((c) => c.match(e.request)).then((r) => r || fetch(e.request).then((x) => save(e.request, x, D)))); return; }
  // 其他先問網路，3 秒沒回應或沒網路就用手機裡的
  const key = e.request.mode === 'navigate' ? '/' : e.request;
  e.respondWith((async () => {
    const net = fetch(e.request).then((x) => save(key, x));
    net.catch(() => {});
    try { return await Promise.race([net, new Promise((_, no) => setTimeout(no, 3000))]); } catch { return (await caches.match(key)) || net; }
  })());
});
