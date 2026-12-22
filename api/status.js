// 連線狀態。GET 看有沒有設定；GET ?test=1 真的請模型回一句話
import { configured, needsPass, models, open, textOf, guard, sendError } from './_ai.js';
import { headlines } from './_news.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!/[?&]test=1/.test(req.url || '')) return res.status(200).json({ ok: true, configured: configured(), pass: needsPass() });
  if (!guard(req, res)) return;
  try {
    const [ids, news] = await Promise.all([models(), headlines()]);
    const { r, model } = await open({ contents: [{ role: 'user', parts: [{ text: '只回覆兩個字：正常' }] }], generationConfig: { maxOutputTokens: 800 } }, { budget: 25000 });
    const t = textOf(await r.json());
    res.status(200).json({ ok: Boolean(t), model, found: ids.slice(0, 6), news: news.length });
  } catch (e) { sendError(res, e); }
}
