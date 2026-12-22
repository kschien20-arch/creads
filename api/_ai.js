// 跟 Gemini 溝通的共用程式。檔名開頭有底線，Vercel 不會把它當成網址。
// 重點：模型名稱不寫死。每次先問 Google「這把 key 現在能用哪些模型」，再挑最新的 Flash，
// 所以 Google 讓舊模型退役時不會再跳 404。
const BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta';
const SKIP = /(embedding|aqa|imagen|veo|tts|image|audio|live|robotics|computer-use|deep-research|vision|gemma|omni|customtools)/i;

let listCache = { at: 0, ids: [] };
const resting = new Map(); // 模型 → 休息到什麼時候（額度滿了、不存在、當掉）
let lastGood = '';

const key = () => (process.env.GEMINI_API_KEY || '').trim();
const headers = () => ({ 'Content-Type': 'application/json', 'x-goog-api-key': key() });
export const configured = () => Boolean(key());
export const needsPass = () => Boolean((process.env.CREADS_PASS || '').trim());

export class AIError extends Error {
  constructor(code, tries = []) {
    super(code);
    this.code = code; // NO_KEY | BAD_KEY | RATE | FAIL
    this.tries = tries;
  }
}

/** 只讓自己的 app 用：擋掉別的網站；有設 CREADS_PASS 就要通行碼。 */
export function guard(req, res) {
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') {
    res.status(403).json({ error: 'FORBIDDEN' });
    return false;
  }
  if (needsPass() && req.headers['x-creads-pass'] !== process.env.CREADS_PASS.trim()) {
    res.status(401).json({ error: 'PASS' });
    return false;
  }
  return true;
}

export const readBody = (req) => {
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body || '{}'); } catch { return {}; }
  }
  return req.body || {};
};
export const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

/** 分數越高越先試：版本新的優先，同一代先 Flash 再 Flash-Lite。Pro 沒有免費額度，不浪費時間試。 */
export function rank(ids) {
  const score = (id) => {
    const v = parseFloat((id.match(/^gemini-(\d+(?:\.\d+)?)/) || [])[1] || '0');
    return v * 10 + (/lite/.test(id) ? 0 : 4) - (/(preview|exp)/.test(id) ? 15 : 0);
  };
  return ids
    .filter((id) => /^gemini-\d/.test(id) && /flash/.test(id) && !SKIP.test(id) && !/-\d{3}$/.test(id))
    .sort((a, b) => score(b) - score(a));
}

async function withTimeout(url, opt, ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...opt, signal: c.signal }); } finally { clearTimeout(t); }
}

export async function models() {
  if (listCache.ids.length && Date.now() - listCache.at < 6 * 36e5) return listCache.ids;
  const r = await withTimeout(`${BASE}/models?pageSize=1000`, { headers: headers() }, 6000);
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    if (r.status === 401 || r.status === 403 || /API key not valid|API_KEY_INVALID/i.test(t)) throw new AIError('BAD_KEY');
    return [];
  }
  const d = await r.json();
  const ids = rank((d.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => String(m.name || '').replace(/^models\//, '')));
  if (ids.length) listCache = { at: Date.now(), ids };
  return ids;
}

async function plan() {
  let ids = [];
  try { ids = await models(); } catch (e) { if (e instanceof AIError) throw e; }
  const flash = ids.filter((id) => !/lite/.test(id)).slice(0, 3);
  const lite = ids.filter((id) => /lite/.test(id)).slice(0, 2);
  const all = [(process.env.GEMINI_MODEL || '').trim(), lastGood, flash[0], flash[1], lite[0], flash[2], lite[1], 'gemini-flash-latest'];
  const seen = new Set();
  const ok = all.filter((m) => m && !seen.has(m) && seen.add(m));
  const awake = ok.filter((m) => !(resting.get(m) > Date.now()));
  return (awake.length ? awake : ok).slice(0, 6);
}

const rest = (m, sec) => { resting.set(m, Date.now() + sec * 1000); if (lastGood === m) lastGood = ''; };

/** 依序試每個模型，回傳第一個成功的 Response。stream=true 用串流。 */
export async function open(payload, { stream = false, budget = 50000 } = {}) {
  if (!configured()) throw new AIError('NO_KEY');
  const until = Date.now() + budget;
  const tries = [];
  let rate = false;
  for (const m of await plan()) {
    const left = until - Date.now();
    if (left < 3000) break;
    try {
      const url = `${BASE}/models/${encodeURIComponent(m)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
      const r = await withTimeout(url, { method: 'POST', headers: headers(), body: JSON.stringify(payload) }, Math.min(left, 40000));
      if (r.ok) { lastGood = m; return { r, model: m, tries }; }
      const t = await r.text().catch(() => '');
      tries.push(`${m}:${r.status}`);
      if (r.status === 401 || r.status === 403 || /API key not valid|API_KEY_INVALID/i.test(t)) throw new AIError('BAD_KEY', tries);
      if (r.status === 429) {
        rate = true;
        const s = parseFloat((t.match(/"retryDelay":\s*"([\d.]+)s"/) || [])[1] || '45');
        rest(m, /PerDay|limit:\s*0\b/i.test(t) ? 3600 : Math.max(s, 15));
      } else if (r.status === 404) rest(m, 6 * 3600);
      else if (r.status >= 500) rest(m, 60);
    } catch (e) {
      if (e instanceof AIError) throw e;
      tries.push(`${m}:${e.name === 'AbortError' ? '逾時' : '連線失敗'}`);
    }
  }
  throw new AIError(rate ? 'RATE' : 'FAIL', tries);
}

export const textOf = (d) => (d?.candidates?.[0]?.content?.parts || [])
  .filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('');

/** 模型在 JSON 裡寫 LaTeX 常少打一個反斜線，\frac 會被讀成換頁符號，這裡補回來。 */
export function fixTex(s) {
  return s.replace(/\$[^$]*\$/g, (m) => m
    .replace(/\f/g, '\\f').replace(/\x08/g, '\\b').replace(/\t/g, '\\t').replace(/\r/g, '\\r')
    .replace(/\n(?=(abla|eq|u\b|e\b|ot|eg|i\b))/g, '\\n'));
}

export function parseJSON(raw) {
  let t = String(raw || '').replace(/^[\s\S]*?```(?:json)?\s*/i, (m) => (m.includes('```') ? '' : m)).replace(/```[\s\S]*$/, '').trim();
  const a = t.search(/[[{]/), b = Math.max(t.lastIndexOf(']'), t.lastIndexOf('}'));
  if (a < 0 || b <= a) throw new Error('no json');
  t = t.slice(a, b + 1);
  for (const f of [(x) => x, (x) => x.replace(/\\(?!["\\/bfnrtu])/g, '\\\\').replace(/,\s*([}\]])/g, '$1')]) {
    try { return JSON.parse(f(t)); } catch { /* 換下一種修法 */ }
  }
  throw new Error('bad json');
}

export function sendError(res, e) {
  const code = e?.code || 'FAIL';
  const status = { NO_KEY: 503, BAD_KEY: 502, RATE: 429 }[code] || 502;
  if (!(e instanceof AIError)) console.error(e);
  res.status(status).json({ error: code, tries: e?.tries || [] });
}
