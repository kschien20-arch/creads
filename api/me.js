// 喜好：追蹤、按讚、少看和問過的問題。存在你自己 Vercel 的私人 Blob，存之前先加密。
// POST { follow, less, like, ask }  存起來（要先設 CREADS_PASS，不然誰都能亂寫）
// POST { clear: 1 }                 刪掉
// GET                               拿加密過的資料，每天寫貼文的排程會來讀；沒有私鑰的人看到的只是亂碼
import { guard, needsPass, readBody } from './_ai.js';
import { seal, lines } from './_seal.js';

const FILE = 'creads/taste.txt';
export const hasStore = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
const list = (v, n, len) => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, n).map((x) => x.replace(/\s+/g, ' ').trim().slice(0, len));

const SAMPLE = { at: '2026-12-23T00:00:00.000Z', follow: ['天文', '法律', '商業模式', '《孫子兵法》'], less: ['酒與文化'], like: ['x_math-001', 'his-001', ...Array.from({ length: 28 }, (_, i) => `示範主題${i % 7}｜第 ${i + 1} 則示範標題 ${(i * 7919 + 13) % 9973}`)], ask: Array.from({ length: 10 }, (_, i) => `（看 phy-011 時）示範問題 ${i + 1}：為什麼 ${(i * 104729 + 7) % 99991} 會這樣？`) };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ error: 'METHOD' });
  if (req.method === 'POST' && !guard(req, res)) return;
  const show = (x) => { // ?l=3,7 只回那幾行
    const l = /[?&]l=([\d,]+)/.exec(req.url || '')?.[1].split(',').map(Number);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.status(200).end('Settings data of the Creads app, machine-generated, encrypted. It belongs to the owner of the app and is read by the owner\'s own daily job.\nOne item per line: number/total, data, check code.\n\n' + lines(x, l));
  };
  if (req.method === 'GET' && /[?&]sample/.test(req.url || '')) return show(seal(SAMPLE)); // 假資料，用來確認讀取的那一端解得開
  if (!hasStore()) return res.status(404).json({ error: 'NO_STORE' });
  try {
    const { put, get, del } = await import('@vercel/blob');
    if (req.method === 'GET') {
      const r = await get(FILE, { access: 'private', useCache: false });
      if (!r || r.statusCode !== 200) return res.status(404).json({ error: 'EMPTY' });
      const x = (await new Response(r.stream).text()).trim();
      return /^[\w-]{80,}$/.test(x) ? show(x) : res.status(404).json({ error: 'EMPTY' });
    }
    if (!needsPass()) return res.status(403).json({ error: 'SET_PASS' });
    const q = readBody(req);
    if (q.clear) { await del(FILE); return res.status(200).json({ ok: true }); }
    const d = { at: new Date().toISOString(), follow: list(q.follow, 40, 24), less: list(q.less, 40, 24), like: list(q.like, 30, 48), ask: list(q.ask, 10, 100) };
    await put(FILE, seal(d), { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'text/plain; charset=utf-8', cacheControlMaxAge: 60 });
    res.status(200).json({ ok: true });
  } catch (e) { console.error(e); res.status(502).json({ error: 'STORE' }); }
}
