// 跟 AI 溝通的共用程式。檔名開頭有底線，Vercel 不會把它當成網址。
// 有 ANTHROPIC_API_KEY 就先用 Claude；沒有、額度用完或連不上，就自動換 Gemini 的免費模型。
// Gemini 的模型名稱不寫死：先問 Google「這把 key 現在能用哪些」，再從最新的開始試，舊模型退役也不會壞。
const BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta';
const CLAUDE = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com/v1/messages';
const SKIP = /(embedding|aqa|imagen|veo|tts|image|audio|live|robotics|computer-use|deep-research|vision|gemma|omni|customtools)/i;

let listCache = { at: 0, ids: [] };
const resting = new Map(); // 模型 → 休息到什麼時候（額度滿了、不存在、當掉）

const key = () => (process.env.GEMINI_API_KEY || '').trim();
const claudeKey = () => (process.env.ANTHROPIC_API_KEY || '').trim();
const headers = () => ({ 'Content-Type': 'application/json', 'x-goog-api-key': key() });
export const configured = () => Boolean(key() || claudeKey());
export const who = () => (claudeKey() ? 'claude' : key() ? 'gemini' : '');
export const spare = () => Boolean(claudeKey() && key()); // Claude 不能用的時候還有 Gemini 可以頂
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

/** 分數越高越先試：世代新的優先。只留有免費額度的那幾種（Helium、Hydrogen、Flash、Flash-Lite），其他的試了也是被擋。 */
export function rank(ids) {
  const score = (id) => {
    const v = parseFloat((id.match(/^gemini-(\d+(?:\.\d+)?)/) || [])[1] || '4');
    const kind = /helium/.test(id) ? 6 : /hydrogen/.test(id) ? 5 : /lite/.test(id) ? 0 : 4;
    return v * 10 + kind - (/(preview|exp)/.test(id) ? 15 : 0);
  };
  return ids
    .filter((id) => /^gemini-/.test(id) && /(helium|hydrogen|flash)/.test(id) && !/latest/.test(id) && !SKIP.test(id) && !/-\d{3}$/.test(id))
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

/** 要試的順序，永遠從最好的開始。fine：寫貼文用，不要最弱的 Lite，寧可晚一點再寫。 */
async function plan(fine) {
  let ids = [];
  try { ids = await models(); } catch (e) { if (e instanceof AIError) throw e; }
  const flash = ids.filter((id) => !/lite/.test(id)).slice(0, 4);
  const lite = ids.filter((id) => /lite/.test(id)).slice(0, 2);
  const all = [(process.env.GEMINI_MODEL || '').trim(), ...flash, ...(fine && flash.length ? [] : [...lite, 'gemini-flash-latest'])];
  const seen = new Set();
  const ok = all.filter((m) => m && !seen.has(m) && seen.add(m));
  const awake = ok.filter((m) => !(resting.get(m) > Date.now()));
  return (awake.length || fine ? awake : ok).slice(0, 6);
}

const rest = (m, sec) => { resting.set(m, Date.now() + sec * 1000); };

/** 一行一行讀 SSE，交出每個事件的 JSON。 */
async function* events(r) {
  const dec = new TextDecoder();
  let buf = '';
  const one = (line) => {
    if (!line.startsWith('data:')) return null;
    try { return JSON.parse(line.slice(5)); } catch { return null; }
  };
  for await (const chunk of r.body) {
    buf += dec.decode(chunk, { stream: true });
    const lines = buf.split(/\r?\n/);
    buf = lines.pop();
    for (const l of lines) { const e = one(l); if (e) yield e; }
  }
  const e = one(buf);
  if (e) yield e;
}

/** 把一來一回整理成「使用者先講、輪流講」的樣子。 */
function pairs(turns) {
  const out = [];
  for (const t of turns) {
    const r = t.r === 'a' ? 'a' : 'u';
    if (out.at(-1)?.r === r) out.at(-1).x += '\n\n' + t.x; else out.push({ r, x: t.x });
  }
  if (out[0]?.r === 'a') out.shift();
  return out;
}

async function askClaude({ system, turns, max, search }, until, tries) {
  const names = [...new Set([(process.env.CLAUDE_MODEL || '').trim() || 'claude-opus-5-6', 'claude-sonnet-5-6'])];
  const awake = names.filter((m) => !(resting.get(m) > Date.now()));
  let tools = search;
  for (let i = 0; i < awake.length; i++) {
    const m = awake[i], left = until - Date.now();
    if (left < 6000) break;
    try {
      const r = await withTimeout(CLAUDE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': claudeKey(), 'anthropic-version': '2026-10-21' },
        body: JSON.stringify({
          model: m, max_tokens: max, stream: true, system: typeof system === 'function' ? system(!!tools) : system, output_config: { effort: 'medium' },
          messages: pairs(turns).map((t) => ({ role: t.r === 'a' ? 'assistant' : 'user', content: t.x })),
          ...(tools ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3, user_location: { type: 'approximate', timezone: 'Asia/Taipei' } }] } : {}),
        }),
      }, Math.min(left, 30000));
      if (r.ok) {
        const out = { model: m, tries, sources: [] };
        out.text = (async function* () {
          for await (const e of events(r)) {
            if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') yield e.delta.text;
            else if (e.type === 'content_block_delta' && e.delta?.type === 'citations_delta') {
              const c = e.delta.citation;
              if (/^https:\/\//.test(c?.url || '') && !out.sources.some((x) => x.u === c.url)) out.sources.push({ u: c.url, h: String(c.title || c.url).slice(0, 120) });
            } else if (e.type === 'error') throw new AIError('FAIL', [...tries, `${m}:中斷`]);
          }
        })();
        return out;
      }
      const t = await r.text().catch(() => '');
      if (r.status === 400 && tools && /web.?search/i.test(t)) { tools = false; i--; continue; } // 帳號沒開搜尋：不搜尋再試一次
      const poor = /credit balance|spend limit|usage limit/i.test(t);
      tries.push(`${m}:${poor ? '額度用完' : r.status}`);
      if (poor || r.status === 401 || r.status === 403) { for (const n of names) resting.set(n, Date.now() + (poor ? 36e5 : 6e5)); break; }
      resting.set(m, Date.now() + (r.status === 404 ? 6 * 36e5 : r.status === 429 ? 45e3 : r.status >= 500 ? 3e4 : 0));
    } catch (e) { tries.push(`${m}:${e.name === 'AbortError' ? '逾時' : '連線失敗'}`); }
  }
  return null;
}

async function askGemini({ system, turns, max, json, fine, only, think }, until, tries) {
  let rate = false, note = '', low = !!json; // 寫貼文時少想一點，不然六十秒內寫不完
  const payload = {
    systemInstruction: { parts: [{ text: typeof system === 'function' ? system(false) : system }] },
    contents: pairs(turns).map((t) => ({ role: t.r === 'a' ? 'model' : 'user', parts: [{ text: t.x }] })),
    generationConfig: { maxOutputTokens: max, ...(json ? { responseMimeType: 'application/json' } : {}), ...(low ? { thinkingConfig: { thinkingLevel: think || 'low' } } : {}) },
  };
  // 免費版常常忙線（503），通常幾秒就好。所以一輪試不到就等一下再來，最多三輪
  for (let round = 0; round < 3; round++) {
    if (round) { const nap = round * 5000; if (until - Date.now() < nap + 15000) break; await new Promise((r) => setTimeout(r, nap)); }
    const names = only ? [only] : await plan(fine);
    if (!names.length) { rate = true; tries.push('好的模型都在休息'); break; }
    let busy = false;
    for (let i = 0; i < names.length; i++) {
      const m = names[i], left = until - Date.now();
      if (left < 3000) break;
      try {
        const r = await withTimeout(`${BASE}/models/${encodeURIComponent(m)}:streamGenerateContent?alt=sse`, { method: 'POST', headers: headers(), body: JSON.stringify(payload) }, Math.min(left, fine ? 80000 : 30000));
        if (r.ok) {
          return { model: m, note, tries, sources: [], text: (async function* () {
            for await (const e of events(r)) for (const p of e.candidates?.[0]?.content?.parts || []) if (typeof p.text === 'string' && !p.thought) yield p.text;
          })() };
        }
        const t = await r.text().catch(() => '');
        if (r.status === 400 && low && /think/i.test(t)) { low = false; note = t.slice(0, 300); delete payload.generationConfig.thinkingConfig; i--; continue; } // 這個模型不能調思考程度
        tries.push(`${m}:${r.status}`);
        if (r.status === 401 || r.status === 403 || /API key not valid|API_KEY_INVALID/i.test(t)) throw new AIError('BAD_KEY', tries);
        if (r.status === 429) {
          rate = true;
          const s = parseFloat((t.match(/"retryDelay":\s*"([\d.]+)s"/) || [])[1] || '45');
          rest(m, /PerDay|limit:\s*0\b/i.test(t) ? 3600 : Math.max(s, 15));
        } else if (r.status === 404) rest(m, 6 * 3600);
        else if (r.status >= 500) busy = true;
      } catch (e) {
        if (e instanceof AIError) throw e;
        if (e.name === 'AbortError') rest(m, 120);
        tries.push(`${m}:${e.name === 'AbortError' ? '逾時' : '連線失敗'}`);
      }
    }
    if (!busy) break;
  }
  throw new AIError(rate ? 'RATE' : 'FAIL', tries);
}

/** 問 AI。回傳 { model, tries, sources, text }，text 是一段一段送來的文字。lite：今天 Claude 用得夠多了，先用 Gemini。 */
export async function ask(job, { budget = 48000, lite = false } = {}) {
  if (!configured()) throw new AIError('NO_KEY');
  const until = Date.now() + budget, tries = [];
  if (claudeKey() && !(lite && key())) {
    const got = await askClaude(job, until, tries);
    if (got) return got;
    if (!key()) throw new AIError(tries.some((t) => /額度用完|429/.test(t)) || !tries.length ? 'RATE' : tries.some((t) => /:40[13]/.test(t)) ? 'BAD_KEY' : 'FAIL', tries);
  }
  return askGemini(job, until, tries);
}

export async function whole(got) { let t = ''; for await (const x of got.text) t += x; return t; }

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
  const lines = (x) => { let q = false, o = ''; for (let i = 0; i < x.length; i++) { const c = x[i]; if (c === '\\') { o += c + (x[++i] ?? ''); continue; } if (c === '"') q = !q; o += q && c === '\n' ? '\\n' : q && c === '\t' ? '\\t' : c; } return o; };
  for (const f of [(x) => x, lines, (x) => lines(x).replace(/\\(?!["\\/bfnrtu])/g, '\\\\').replace(/,\s*([}\]])/g, '$1')]) {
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

/** 模型想很久的時候，每隔幾秒送一點空白，手機才不會以為斷線。回傳停止的函式。 */
export function heartbeat(res, x, first = 8000) {
  let t = setTimeout(function go() { x(); t = setTimeout(go, 8000); }, first);
  return () => clearTimeout(t);
}
