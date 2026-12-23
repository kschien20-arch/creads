// 連線狀態。GET 看有沒有設定；GET ?test=1 真的請模型回一句話，順便看讀得到幾家媒體、維基百科通不通
import { configured, needsPass, who, spare, ask, whole, guard, sendError } from './_ai.js';
import { headlines, alive, sources } from './_news.js';
import { lookup } from './_wiki.js';
import { SYSTEM } from './feed.js';
import { hasStore } from './me.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (/[?&]src/.test(req.url || '')) return res.status(200).json({ src: await sources() }); // 哪些新聞來源讀得到
  if (!/[?&]test=1/.test(req.url || '')) return res.status(200).json({ ok: true, configured: configured(), pass: needsPass(), who: who(), spare: spare(), store: hasStore() });
  if (!guard(req, res)) return;
  try {
    if (/[?&]test=1&write/.test(req.url)) { // 真的寫兩則，量時間
      const t0 = Date.now(), got = await ask({ system: SYSTEM, turns: [{ r: 'u', x: '這次要寫 2 則：\n1. 主題「建築」：寫「隔震和制震」這個觀念。\n2. 主題「天文」：寫「潮汐鎖定」這個觀念。\n可以用的帳號代號：phy 物理、his 歷史' }], max: 20000, json: true, fine: true, only: (/[?&]m=(gemini-[\w.-]+)/.exec(req.url) || [])[1], think: (/[?&]think=(\w+)/.exec(req.url) || [])[1] }, { budget: 56000 });
      const head = Date.now() - t0; let x = '', first = 0; for await (const c of got.text) { first ||= Date.now() - t0; x += c; }
      return res.status(200).json({ model: got.model, tries: got.tries, head, note: got.note, first, total: Date.now() - t0, chars: x.length, text: x.slice(0, 2500) });
    }
    const [news, wiki, got] = await Promise.all([headlines([], { limit: 200 }), lookup('電磁學'), ask({ system: '簡短回答。', turns: [{ r: 'u', x: '只回覆兩個字：正常' }], max: 1500 }, { budget: 30000 })]);
    const t = await whole(got);
    if (!t.trim()) return res.status(502).json({ error: 'FAIL', tries: [...got.tries, `${got.model}:沒有回答`] });
    res.status(200).json({ ok: true, model: got.model, tries: got.tries, news: news.length, from: alive(), wiki: !!wiki });
  } catch (e) { sendError(res, e); }
}
