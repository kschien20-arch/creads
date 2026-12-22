// 真的連上網的部分：讀新聞媒體公開的 RSS，拿到標題、時間和原文連結。
// 免費的 Gemini key 不能用 Google 搜尋，所以改成自己去拿，連結也一定是真的。
// 第三欄：news 是每天的新聞，read 是值得慢慢看的文章（放久一點也不會過期）。
const SOURCES = [
  ['中央社', 'https://feeds.feedburner.com/rsscna/technology', 'news'],
  ['中央社', 'https://feeds.feedburner.com/rsscna/finance', 'news'],
  ['中央社', 'https://feeds.feedburner.com/rsscna/intworld', 'news'],
  ['科技新報', 'https://cdn.technews.tw/feed/', 'news'],
  ['泛科學', 'https://pansci.asia/feed', 'read'],
  ['研之有物', 'https://research.sinica.edu.tw/feed/', 'read'],
  ['報導者', 'https://public.twreporter.org/rss/twreporter-rss.xml', 'read'],
  ['Quanta', 'https://www.quantamagazine.org/feed/', 'read'],
  ['Aeon', 'https://aeon.co/feed.rss', 'read'],
  ['Smithsonian', 'https://www.smithsonianmag.com/rss/latest_articles/', 'read'],
  ['IEEE Spectrum', 'https://spectrum.ieee.org/feeds/feed.rss', 'read'],
  ['MIT News', 'https://news.mit.edu/rss/feed', 'read'],
  ['Open Culture', 'https://www.openculture.com/feed', 'read'],
  ['The Marginalian', 'https://www.themarginalian.org/feed/', 'read'],
];
export const NAMES = [...new Set(SOURCES.map((x) => x[0]))];
// 看了也不會變聰明的先拿掉
const NOISE = /命案|性侵|猥褻|殺|虐|墜樓|車禍|酒駕|身亡|自殺|輕生|藝人|女星|男星|緋聞|星座|運勢|樂透|彩券|開獎|抽獎|優惠碼|民調|直播主|八卦|career fair|obituar|gift guide|sponsored|giveaway/i;

let cache = { at: 0, items: [] };

const decode = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&(apos|#39);/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (x, t) => decode((x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i')) || [])[1] || '');

export function parseFeed(xml, source) {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []).slice(0, 25).map((x) => ({
    n: source, h: tag(x, 'title').slice(0, 120), u: tag(x, 'link'), at: Date.parse(tag(x, 'pubDate')) || 0, x: tag(x, 'description').replace(/The post .{0,200}(appeared|published) (first )?on.*$/i, '').slice(0, 320),
  })).filter((i) => i.h && /^https:\/\//.test(i.u));
}

async function one([source, url, kind], g) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 6000);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Creads/1.0; personal RSS reader)', Accept: 'application/rss+xml, application/xml, text/xml' } });
    return r.ok ? parseFeed(await r.text(), source).map((i) => ({ ...i, g, kind })) : [];
  } catch { return []; } finally { clearTimeout(t); }
}

const AGE = { news: 4, read: 45 }; // 天
/** 讀所有來源。mix：打散順序，每次刷新才會拿到不同的。 */
export async function headlines(avoid = [], { limit = 24, mix = false } = {}) {
  if (!cache.items.length || Date.now() - cache.at > 10 * 6e4) {
    const got = (await Promise.all(SOURCES.map(one))).flat();
    if (got.length) cache = { at: Date.now(), items: got };
  }
  const no = new Set(avoid), seen = new Set();
  const fresh = cache.items
    .filter((i) => Date.now() - i.at < AGE[i.kind] * 864e5 && !NOISE.test(i.h) && !no.has(i.u) && !seen.has(i.h) && seen.add(i.h))
    .sort((a, b) => b.at - a.at);
  // 每個來源輪流拿，不要全部都是同一家
  const by = {};
  for (const i of fresh) (by[i.g] ??= []).push(i);
  let rows = Object.values(by);
  if (mix) rows = rows.map((r) => r.slice(0, 10).sort(() => Math.random() - 0.5)).sort(() => Math.random() - 0.5);
  const out = [];
  for (let k = 0; out.length < limit && k < 25; k++) for (const r of rows) if (r[k]) out.push(r[k]);
  return out.slice(0, limit);
}
export const find = (u) => cache.items.find((i) => i.u === u);
export const alive = () => new Set(cache.items.map((i) => i.n)).size;
