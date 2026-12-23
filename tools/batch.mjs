// 新增貼文用的小工具，不會放進 app。
//   node tools/batch.mjs list               今天大約寫幾則、最該補哪些帳號、寫過的標題
//   node tools/batch.mjs list 代號 …         這幾個帳號寫過的全部標題
//   node tools/batch.mjs find 詞 …           內文提過這些詞的貼文，避免重複
//   node tools/batch.mjs add 檔案 …          可以分成幾個檔案。檢查格式，排好今天的發文時間，存成 data/日期.json 並更新 index.json
import fs from 'node:fs';
import { T as BUILTIN } from '../js/accounts.js';

const dir = new URL('../data/', import.meta.url), read = (f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
const index = read('index.json'), batches = index.batches.map((b) => read(b + '.json')), open = read('open.json');
const T = Object.fromEntries(Object.entries(BUILTIN).filter(([t]) => !['me', 'claude'].includes(t)));
for (const b of batches) Object.assign(T, b.topics || {});
const items = batches.flatMap((b) => b.items.map((p) => ({ ...p, d: b.date }))), last = (t) => Math.max(0, ...items.filter((p) => p.t === t).map((p) => +p.id.split('-')[1] || 0));

const [, , cmd, ...arg] = process.argv, day = (x) => Date.parse(x + 'T00:00:00Z') / 864e5, now = day(new Date(Date.now() + 288e5).toISOString().slice(0, 10));
const of = (t) => items.filter((p) => p.t === t), label = (t) => `${t}｜${T[t].g === 'book' ? `《${T[t].n}》${T[t].by}` : T[t].topic || T[t].n}`;
const full = (t, n = 999) => { const l = of(t); console.log(`\n${label(t)}｜最後編號 ${last(t)}${l.length > n ? `｜共 ${l.length} 則，列最近 ${n} 則` : ''}\n  ${l.slice(-n).map((p) => p.h.slice(0, 26)).join('／') || '（還沒有）'}`); };

if (cmd === 'list' && arg.length) arg.forEach((t) => (T[t] ? full(t) : console.log(`沒有 ${t}`)));
else if (cmd === 'find') items.filter((p) => arg.some((x) => JSON.stringify(p).includes(x))).slice(0, 60).forEach((p) => console.log(`${p.id}｜${p.h}`));
else if (cmd === 'list') {
  // 參考份量，不是規定：帳號越多寫越多，讓每個領域大約一週更新一次；書寫到 8 則左右算寫完，沒寫完的太多就先不開新書
  const idle = (t) => now - Math.max(...of(t).map((p) => day(p.d)), day('2026-12-01')), due = (t) => idle(t) + Math.max(0, 6 - of(t).length) / 2;
  const topic = Object.keys(T).filter((t) => !['study', 'en', 'book', 'me'].includes(T[t].g) && !['now', 'logic'].includes(t)).sort((a, b) => due(b) - due(a));
  const book = Object.keys(T).filter((t) => T[t].g === 'book' && of(t).length < 8).sort((a, b) => of(b).length - of(a).length || idle(b) - idle(a)), clamp = (x, a, b) => Math.min(b, Math.max(a, Math.ceil(x)));
  const q = { 新的書: book.length <= 14 ? 2 : 0, 接著寫的書: clamp(book.length / 4, 1, 4), 新的領域: topic.length < 100 || now % 7 === 0 ? 2 : 0, 已經有的領域: clamp(topic.length / 7, 4, 14), 時事當入口: 4, 拆話術: 2, 研究所科目: 2, en: 1 };
  console.log(`參考份量，大約 ${Object.values(q).reduce((a, b) => a + b)} 則：\n${Object.entries(q).map(([k, v]) => `${k} ${v}`).join('、')}\n（現在有 ${topic.length} 個領域、${book.length} 本還沒寫完的書）`);
  console.log('\n===== 研究所科目、英文、邏輯、時事'); Object.keys(T).filter((t) => ['study', 'en'].includes(T[t].g) || ['now', 'logic'].includes(t)).forEach((t) => full(t, 40));
  console.log('\n===== 還沒寫完的書，快寫完的在前'); book.forEach((t) => full(t));
  const top = topic.slice(0, q['已經有的領域'] * 3); console.log('\n===== 最該補的領域，越前面越久沒更新'); top.forEach((t) => full(t, 12));
  console.log(`\n===== 其他帳號（代號｜主題｜最後編號）。要寫其中一個，先執行 list 代號 看寫過什麼\n${Object.keys(T).filter((t) => ['book', 'field', 'world', 'mind', 'people'].includes(T[t].g) && !['now', 'logic'].includes(t) && !top.includes(t) && !book.includes(t)).map((t) => `${label(t)}｜${last(t)}`).join('\n')}`);
  console.log(`\n===== 還沒開張的領域（data/open.json 的 acc，代號｜帳號名｜主題）\n${Object.entries(open.acc).filter(([t]) => !T[t]).map(([t, a]) => `${t}｜${a.u}｜${a.n}${a.ask ? '｜指定先開' : ''}`).join('\n')}`);
  const had = new Set(Object.values(T).map((a) => a.n)); console.log(`\n===== 書單裡還沒寫的\n${open.books.filter(([n]) => !had.has(n)).map(([n, by]) => `${n}（${by}）`).join('、')}`);
} else if (cmd === 'add') {
  const parts = arg.map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))), d = { date: parts[0]?.date, topics: Object.assign({}, ...parts.map((x) => x.topics || {})), items: parts.flatMap((x) => x.items || []) }, bad = [], no = (id, x) => bad.push(`${id}：${x}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) no('date', '要寫成 YYYY-MM-DD');
  if (index.batches.includes(d.date)) no(d.date, '這天已經有了');
  for (const [t, a] of Object.entries(d.topics || {})) {
    if (!/^(b|x)_[a-z0-9]{2,9}$/.test(t)) no(t, '新帳號代號要用 b_（書）或 x_（領域）開頭，後面 2 到 9 個英文小寫或數字');
    if (T[t]) no(t, '這個帳號已經有了，不用再寫進 topics');
    if (!a.n || [...(a.s || '')].length !== 1 || !(a.g === 'book' ? a.by : a.g === 'field' && a.u && a.d)) no(t, '書要有 n by s g:"book"；領域要有 u n d s g:"field"，s 是一個字');
  }
  const all = { ...T, ...d.topics }, ids = new Set(items.map((p) => p.id)), heads = new Set(items.map((p) => p.h));
  const KEYS = new Set('id t h b m r c q a z o ok k f g re nx src'.split(' '));
  for (const p of d.items || []) {
    const id = p.id || '(沒有 id)', words = [p.h, p.b, p.m, p.c, p.q, p.a, ...(p.r || []).map((x) => x.x), ...(p.re || []).map((x) => x.x)];
    if (!all[p.t]) no(id, `沒有 ${p.t} 這個帳號`);
    if (!new RegExp(`^${p.t}-\\d{3}$`).test(id)) no(id, 'id 要是「代號-三位數」');
    if (ids.has(id)) no(id, 'id 重複'); ids.add(id);
    if (heads.has(p.h)) no(id, '標題寫過了'); heads.add(p.h);
    for (const k of Object.keys(p)) if (!KEYS.has(k)) no(id, `不認得的欄位 ${k}`);
    if (!p.h || [...p.h].length > 60) no(id, 'h 要有，而且 60 字內');
    if ((p.b || '').length > 700) no(id, 'b 太長了，超過 700 字，拆到 r');
    if (!p.b && !p.r?.length && !p.o && !p.pl && [...(p.h || '')].length < 12) no(id, '只有一句話的話，這句要自己站得住');
    if ((p.r || []).some((x) => !(x.x || x.f) || (x.x || '').length > 600)) no(id, 'r 每則要有內容，600 字內');
    if (p.z && !p.b && !p.r?.length) no(id, '先想再看答案的，要有答案');
    if (p.src && !(p.src.n && p.src.h && /^https:\/\//.test(p.src.u || '') && Date.parse(p.src.d))) no(id, 'src 要有 n（媒體）、h（原標題）、u（https 連結）、d（日期 YYYY-MM-DD）');
    if (!p.q !== !p.a) no(id, 'q 和 a 要一起有');
    if (words.some((x) => typeof x === 'string' && (x.split('$').length % 2 === 0))) no(id, '$ 沒有成對');
    if (words.some((x) => /\*\*|^#|\p{Extended_Pictographic}/u.test(x || ''))) no(id, '不要用粗體、井字號或表情符號');
    if ((p.re || []).some((x) => !all[x.t] || x.t === p.t || !x.x)) no(id, 're 的帳號不存在，或是自己回自己');
    if (p.o && !(p.z && p.o.length >= 2 && p.o[p.ok])) no(id, '投票題要有 z、o（至少兩個選項）和 ok（正確的是第幾個，從 0 開始）');
    if (p.g && (!/^<svg viewBox="0 0 320 \d+">[\s\S]*<\/svg>$/.test(p.g) || /<(script|style|image|foreignObject|a)\b|\bon\w+=|href/i.test(p.g))) no(id, '配圖格式不對');
  }
  if (!d.items?.length) no('items', '沒有貼文');
  if (bad.length) { console.error('還不能放進去：\n' + bad.join('\n')); process.exit(1); }
  // 分散在台灣時間 6:30 到 22:00 發出，這樣一整天下拉都有新的
  const start = Date.parse(d.date + 'T06:30:00+08:00'), step = 15.5 * 36e5 / d.items.length;
  const order = []; for (const p of d.items) if (p.src) p.src = { n: p.src.n, h: p.src.h, u: p.src.u, at: Date.parse(p.src.d + 'T00:00:00+08:00'), ...(p.src.now ? { now: 1 } : {}) };
  const isNews = (p) => p.t === 'now' || p.src?.now, left = d.items.filter((p) => !isNews(p)), news = d.items.filter(isNews); while (left.length) { const i = Math.max(0, left.findIndex((p) => p.t !== order.at(-1)?.t)); order.push(left.splice(i, 1)[0]); }
  news.forEach((p, i) => order.splice(i * 3, 0, p)); // 時事會過期，早一點發，跟別的穿插
  const seq = {}; order.forEach((p) => (seq[p.t] ??= []).push(p)); for (const l of Object.values(seq)) l.sort((a, b) => a.id.localeCompare(b.id)); // 同一個帳號照編號先後
  const out = order.map((p, i) => ({ ...seq[p.t].shift(), at: Math.round(start + step * i) }));
  fs.writeFileSync(new URL(d.date + '.json', dir), JSON.stringify({ date: d.date, topics: d.topics || {}, items: out }));
  index.batches.push(d.date); index.updated = d.date; fs.writeFileSync(new URL('index.json', dir), JSON.stringify(index));
  console.log(`好了：${d.date}，${out.length} 則，${Object.keys(d.topics || {}).length} 個新帳號`);
} else console.log('用法：node tools/batch.mjs list｜list 代號…｜find 詞…｜add 檔案…');
