// 寫之前先查資料：維基百科。條目文字給 AI 當參考，連結附在貼文下面。
// 查不到或連不上就當作沒有，貼文照樣寫。
const UA = 'Creads/2.0 (personal learning feed; https://github.com/kschien20-arch/creads)';
const memo = new Map();

async function call(lang, params, ms = 4000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(`https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params })}`, { signal: c.signal, headers: { 'User-Agent': UA } });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}
const pages = (d) => (d?.query?.pages || []).filter((p) => (p.extract || '').length > 80 && /^https:\/\//.test(p.fullurl || ''))
  .map((p) => ({ h: String(p.title).slice(0, 120), u: p.fullurl, x: p.extract.replace(/\s+/g, ' ').slice(0, 900) }));

/** 用名稱找一個中文條目。 */
export async function lookup(name) {
  if (memo.has(name)) return memo.get(name);
  const d = await call('zh', { generator: 'search', gsrsearch: name, gsrlimit: '1', prop: 'extracts|info', exintro: '1', explaintext: '1', exchars: '900', inprop: 'url', variant: 'zh-tw' });
  const got = pages(d)[0] || null;
  if (memo.size > 300) memo.clear();
  if (d) memo.set(name, got);
  return got;
}

// 維基百科的編輯選出「人類最重要的一萬個條目」，按領域分頁。從裡面隨機抽，滑到什麼都有可能。
const SEA = ['Arts', 'History', 'Philosophy and religion', 'Everyday life', 'Society and social sciences', 'Technology', 'Mathematics', 'Geography/Physical', 'Physical sciences/Astronomy', 'Physical sciences/Earth science', 'Physical sciences/Chemistry', 'Biology and health sciences/Animals', 'Biology and health sciences/Plants', 'Biology and health sciences/Biology', 'People/Scientists, inventors, and mathematicians', 'People/Philosophers, historians, political and social scientists', 'People/Writers and journalists', 'People/Artists, musicians, and composers', 'People/Explorers and businesspeople'];
const lists = new Map();
export async function drift(n = 3) {
  for (let k = 0; k < 2; k++) {
    const page = SEA[Math.floor(Math.random() * SEA.length)];
    let l = lists.get(page);
    if (!l) {
      const d = await call('en', { prop: 'links', titles: `Wikipedia:Vital articles/Level 4/${page}`, plnamespace: '0', pllimit: '500', pldir: Math.random() < 0.5 ? 'ascending' : 'descending' });
      l = (d?.query?.pages?.[0]?.links || []).map((x) => x.title);
      if (l.length) lists.set(page, l);
    }
    if (!l.length) continue;
    const pick = Array.from({ length: n }, () => l[Math.floor(Math.random() * l.length)]);
    const got = pages(await call('en', { prop: 'extracts|info', titles: [...new Set(pick)].join('|'), exintro: '1', explaintext: '1', exchars: '700', exlimit: String(n), inprop: 'url' }));
    if (got.length) return got;
  }
  return [];
}
