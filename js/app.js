// Creads 主程式
import { T, REV, GROUPS, BOOK_COLORS, name } from './accounts.js';
import { play, pic, PRE } from './plays.js';
import { $, el, svg, I, ls, toast, today, ymd } from './util.js';

const GAP = [1, 3, 7, 14, 30, 60]; // 複習間隔（天）
const stop = (e) => e.stopPropagation();

/* ========== 資料 ========== */
let P = [], by = {}, seq = {}, BANK = {}, REL = {};
const blank = () => ({ seen: {}, saved: {}, rev: {}, less: {}, follow: {}, vote: {}, days: {}, news: [], set: {} });
let S = Object.assign(blank(), ls.get('creads.s', {}));
const SET = Object.assign({ theme: 'dark', auto: 1, night: 1 }, S.set); S.set = SET;
let CH = ls.get('creads.chat', {}), AS = ls.get('creads.ask', []), LV = ls.get('creads.live', []);
let AI = { ok: null, pass: false, why: '', until: 0 };

let st = 0;
const keep = () => { clearTimeout(st); st = setTimeout(flush, 350); };
function flush() {
  clearTimeout(st);
  if (!ls.set('creads.s', S)) toast('手機的儲存空間滿了，進度可能沒存到');
  ls.set('creads.chat', CH); ls.set('creads.ask', AS); ls.set('creads.live', LV);
}
addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('pagehide', flush);
const put = (f, id, v) => { if (v) S[f][id] = v; else delete S[f][id]; keep(); };

const theme = () => { document.documentElement.dataset.theme = SET.theme; $('meta[name=theme-color]').content = SET.theme === 'light' ? '#ffffff' : '#000000'; };
theme();

function trimLive() { // 現場寫的最多留 260 則，收藏、複習、聊過的不刪
  if (LV.length <= 260) return;
  const hold = (p) => S.saved[p.id] || S.rev[p.id] || CH[p.id];
  LV = LV.filter((p, i) => i < 260 || hold(p));
}
function index() {
  P = P.filter((p) => !p.live).concat(LV);
  by = {}; seq = {};
  for (const p of P) { by[p.id] = p; (seq[p.t] ??= []).push(p); }
}

/* ========== 公式 ========== */
const waiting = [];
const math = (d, f, big) => {
  const go = () => { try { window.katex.render(f, d, { displayMode: big, throwOnError: false }); } catch { d.textContent = f; } };
  if (window.katex) go(); else { d.textContent = f; waiting.push(go); }
};
addEventListener('load', () => { if (window.katex) waiting.splice(0).forEach((f) => f()); });
function text(h, x, f) {
  for (const q of (x || '').split(/\n{2,}/)) if (q) {
    const p = el('p', 't');
    q.split(/\$([^$]+)\$/).forEach((s, i) => { if (i % 2) { const d = el('span', 'im'); p.append(d); math(d, s, false); } else if (s) p.append(s); });
    h.append(p);
  }
  if (f) { const d = el('div', 'tex'); h.append(d); math(d, f, true); }
}
const plain = (x) => String(x || '').replace(/\$([^$]+)\$/g, '$1');

/* ========== 挑下一則 ========== */
const rv = (p) => p && ((REV.has(p.t) && p.q) || S.rev[p.id]);
const dueList = () => Object.keys(S.rev).filter((i) => S.rev[i][1] <= today() && by[i]).sort((a, b) => S.rev[a][1] - S.rev[b][1]).map((i) => by[i]);
const liked = (t) => Object.keys(S.saved).filter((i) => by[i]?.t === t).length;
const weight = (t) => T[t].w * (S.less[t] ? 0.2 : 1) * (S.follow[t] ? 1.6 : 1) * (1 + Math.min(1, liked(t) / 5));
const roll = (o) => { let r = Math.random() * o.reduce((a, x) => a + x[1], 0); for (const x of o) if ((r -= x[1]) < 0) return x[0]; return o.at(-1)?.[0]; };
const MIX = { study: 4, en: 1.4, rest: 5 };
class Mixer {
  constructor(scope) { this.scope = scope; this.shown = new Set(); this.n = 0; this.last = ''; this.g = []; }
  has(t) { return T[t] && (!this.scope || this.scope.has(t)); }
  fresh() {
    const box = { study: [], en: [], rest: [] };
    for (const t in seq) if (this.has(t)) {
      const p = seq[t].find((p) => !p.live && !(p.id in S.seen) && !this.shown.has(p.id));
      if (p) box[T[t].g === 'study' || T[t].g === 'en' ? T[t].g : 'rest'].push(p);
    }
    let gs = Object.keys(box).filter((g) => box[g].length);
    if (!gs.length) return null;
    const free = gs.filter((g) => !(this.g[0] === g && (g === 'en' || this.g[1] === g)));
    if (free.length) gs = free;
    const g = roll(gs.map((g) => [g, MIX[g]]));
    let c = box[g].length > 1 ? box[g].filter((p) => p.t !== this.last) : box[g];
    if (!c.length) c = box[g];
    this.g = [g, this.g[0]];
    return roll(c.map((p) => [p, weight(p.t)]));
  }
  live() { return LV.find((p) => !(p.id in S.seen) && !this.shown.has(p.id) && this.has(p.t) && (!this.last || p.t !== this.last)); }
  next() {
    this.n++;
    const due = dueList().filter((p) => this.has(p.t) && !this.shown.has('r' + p.id));
    if (due.length && this.n % 4 === 0) { this.shown.add('r' + due[0].id); return { p: due[0], rev: true }; }
    let p = this.n % 4 === 2 ? this.live() || this.fresh() : this.fresh() || this.live();
    if (!p && due.length) { this.shown.add('r' + due[0].id); return { p: due[0], rev: true }; }
    if (!p) { // 新的看完了：回頭看最久沒看的，科目改成考你
      const all = P.filter((p) => this.has(p.t));
      const old = all.filter((p) => !this.shown.has(p.id) && !this.shown.has('r' + p.id)).sort((a, b) => (S.seen[a.id] || 0) - (S.seen[b.id] || 0));
      if (!old.length) { if (!all.length) return null; this.shown.clear(); return this.next(); }
      p = old[Math.floor(Math.random() * Math.min(6, old.length))];
      if (rv(p)) { this.shown.add('r' + p.id); this.last = p.t; return { p, rev: true }; }
    }
    this.shown.add(p.id); this.last = p.t;
    return { p };
  }
}

/* ========== 畫貼文 ========== */
const ago = (p) => {
  if (p.at) { const m = Math.floor((Date.now() - p.at) / 6e4); if (m < 1) return '剛剛'; if (m < 60) return m + '分'; if (m < 1440) return Math.floor(m / 60) + '小時'; }
  if (!p.d) return '';
  const n = today() - Math.floor(Date.parse(p.d + 'T00:00:00Z') / 864e5);
  return n <= 0 ? '今天' : n < 7 ? n + '天' : n < 60 ? Math.floor(n / 7) + '週' : Math.floor(n / 30) + '個月';
};
const human = (t) => t === 'me' || t === 'claude';
function disc(t, c = 'av') {
  const v = el('span', c); v.style.background = T[t].c;
  if (T[t].i) v.append(svg(T[t].i, c.includes('lg') ? 42 : c.includes('sm') ? 12 : 23)); else v.append(el('b', '', T[t].s || '書'));
  return v;
}
function face(t, badge = true) {
  const w = el('span', 'avb');
  if (human(t)) { const d = disc(t); d.setAttribute('aria-hidden', 'true'); w.append(d); return w; }
  const b = el('button'); b.append(disc(t)); b.setAttribute('aria-label', '看「' + name(t) + '」的檔案'); b.onclick = (e) => { stop(e); user(t); }; w.append(b);
  if (badge && !S.follow[t]) {
    const f = el('button', 'fo'), i = el('i'); i.append(svg(I.plus, 13, 3)); f.append(i); f.setAttribute('aria-label', '追蹤「' + name(t) + '」');
    f.onclick = (e) => { stop(e); follow(t, true); }; w.append(f); w.dataset.fo = t;
  }
  return w;
}
function follow(t, v) {
  put('follow', t, v ? 1 : 0);
  toast(v ? '已追蹤「' + name(t) + '」，會更常出現' : '已取消追蹤');
  document.querySelectorAll(`[data-fo="${t}"] .fo`).forEach((x) => { x.hidden = v; });
}
function head(p, tag) {
  const w = el('div', 'who'), b = el(human(p.t) ? 'b' : 'button', 'nm', name(p.t));
  if (!human(p.t)) b.onclick = (e) => { stop(e); user(p.t); };
  w.append(b);
  if (T[p.t].g !== 'book' && T[p.t].n) w.append(el('span', 'tp', '› ' + T[p.t].n));
  w.append(el('span', tag ? 'hot' : 'tm', tag || (p.live && p.t !== 'now' ? '現場寫' : /^\d+\/\d+$/.test(p.k || '') ? p.k : ago(p))));
  if (!tag) { const m = el('button', 'dots'); m.append(svg(I.dots, 20)); m.setAttribute('aria-label', '更多'); m.onclick = (e) => { stop(e); menu(p); }; w.append(m); }
  return w;
}
function row(p, tag, cls = '') {
  const a = el('div', 'row ' + cls), l = el('div', 'rail'), m = el('div', 'main');
  l.append(face(p.t), el('i')); if (tag !== false) m.append(head(p, tag)); a.append(l, m); a.m = m; return a;
}
const said = (id) => (CH[id]?.length || 0);
function acts(p) {
  const a = el('div', 'act'); a.dataset.id = p.id;
  const mk = (k, label, n, fn, on) => { const b = el('button'); b.dataset.a = k; b.append(svg(I[k], 21)); if (n) b.append(el('span', '', n)); b.setAttribute('aria-label', label); if (on != null) b.setAttribute('aria-pressed', !!on); b.onclick = (e) => { stop(e); fn(b); }; a.append(b); };
  const sync = (k, v) => document.querySelectorAll(`[data-id="${p.id}"] [data-a=${k}]`).forEach((x) => x.setAttribute('aria-pressed', !!v));
  const mine = p.t === 'me';
  if (!mine) mk('like', '喜歡並收藏', 0, (b) => { const v = S.saved[p.id] ? 0 : 1; put('saved', p.id, v && Date.now()); sync('like', v); b.classList.remove('pop'); if (v) { void b.offsetWidth; b.classList.add('pop'); } }, S.saved[p.id]);
  mk('re', '回覆，追問', said(p.id), () => thread(p, true));
  if (!mine) mk('rep', '轉到複習', 0, () => { const v = !S.rev[p.id]; put('rev', p.id, v ? [0, today() + 1] : 0); sync('rep', v); toast(v ? '已加入複習，明天考你' : '已移出複習'); dot(); }, S.rev[p.id]);
  mk('send', '分享', 0, () => share(p));
  return a;
}
async function share(p) {
  const x = [p.h, p.b, ...(p.r || []).map((r) => r.x), p.c, p.src?.u].filter(Boolean).map(plain).join('\n\n');
  if (navigator.share) { try { await navigator.share({ text: x }); } catch { /* 使用者取消 */ } return; }
  try { await navigator.clipboard.writeText(x); toast('已複製，可以貼給朋友'); } catch { toast('這裡不能分享'); }
}
function quote(id, why) {
  const p = by[id], b = el('button', 'qt'), w = el('div', 'who'); if (!p) return '';
  w.append(disc(p.t, 'av sm'), el('b', 'nm', name(p.t)), el('span', 'tm', T[p.t].g === 'book' ? '' : T[p.t].n)); b.append(w, el('p', '', plain(p.h))); if (why) b.append(el('em', '', why));
  b.onclick = (e) => { stop(e); thread(p); }; return b;
}
function source(p) {
  const a = el('a', 'src'), s = el('span'); a.href = p.src.u; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.onclick = stop;
  const d = p.src.at ? new Date(p.src.at) : null;
  s.append(el('small', '', p.src.n + (d ? `・${d.getMonth() + 1}/${d.getDate()}` : '')), p.src.h); a.append(s, svg(I.right, 18)); return a;
}
function poll(p, after) { // 像文字社群的投票，選了才看得到答案
  const w = el('div', 'poll');
  const done = (k) => { w.classList.add('done'); [...w.children].forEach((b, i) => { b.disabled = true; if (i === p.ok) { b.classList.add('y'); b.append(svg(I.check, 18, 2.6)); } else if (i === k) b.classList.add('x'); }); };
  p.o.forEach((x, i) => { const b = el('button'); b.append(el('span', '', x)); b.onclick = (e) => { stop(e); put('vote', p.id, i + 1); done(i); after(i); }; w.append(b); });
  if (S.vote[p.id]) done(S.vote[p.id] - 1);
  return w;
}
function post(p, open) {
  const a = el('article', open ? 'full' : ''), r = row(p), m = r.m; a.append(r); text(m, p.h);
  if (p.t === 'me') {
    const t = !open && CH[p.id]?.find((x) => x.r === 'a');
    if (t) { r.classList.add('tied'); const s = row({ t: 'claude' }, false); s.m.append(el('div', 'who')); s.m.firstChild.append(el('b', 'nm', 'Creads')); s.m.append(el('p', 't cut', plain(t.x)), acts(p)); a.append(s); } else m.append(acts(p));
    if (!open) a.onclick = () => { if (!String(getSelection())) thread(p); };
    return a;
  }
  const pre = p.z && PRE.has(p.pl), parts = [...(p.r || []), ...(p.c ? [{ c: p.c }] : [])], rel = REL[p.id] || [];
  const body = () => {
    text(m, p.b); if (p.pl && !pre) play(m, p); if (p.g) pic(m, p); if (p.f) text(m, '', p.f); if (p.src) m.append(source(p));
    if (parts.length || rel.length) {
      const w = el('div', 'rest');
      const fill = () => {
        if (p.m && p.r?.length) w.append(el('p', 'mk', p.m));
        for (const x of parts) { const s = el('div', 'seg'); if (x.c) { const q = el('div', 'box'); q.append(el('small', '', '聊天時可以這樣用'), el('div', '', x.c)); s.append(q); } else text(s, x.x, x.f); w.append(s); }
        if (rel.length) { const q = el('div', 'rel'); q.append(el('small', '', '跟這則連在一起的')); rel.slice(0, 3).forEach(([id, why]) => q.append(quote(id, why))); w.append(q); }
        r.classList.add('tied');
      };
      if (open) fill(); else {
        const b = el('button', 'go'); b.append(svg(I.down, 18), el('span', '', p.m || (p.r?.length ? '接著看原理和更多例子' : p.c ? '聊天時可以怎麼用' : '還有相關的')));
        b.onclick = (e) => { stop(e); b.remove(); fill(); }; m.append(b);
      }
      m.append(w);
    }
    m.append(acts(p)); eye.observe(m.lastChild);
  };
  const gate = p.z && !S.vote[p.id] && !(open && p.id in S.seen);
  if (p.z && pre) play(m, p);
  if (p.z && p.o) { m.append(poll(p, body)); if (S.vote[p.id]) body(); else if (!gate) body(); } else if (gate) { const b = el('button', 'big', '想好了，看答案'); b.onclick = (e) => { stop(e); b.remove(); body(); }; m.append(b); } else body();
  return a;
}
function review(p) {
  const a = el('article'), r = row(p, '複習'), m = r.m; a.append(r); text(m, p.q || p.h);
  const b = el('button', 'big', '看答案'); m.append(b);
  b.onclick = () => {
    b.remove(); if (p.a) text(m, p.a); else text(m, p.b, p.f);
    const two = el('div', 'two'), no = el('button', 'big', '忘了'), ok = el('button', 'big yes', '記得'); two.append(no, ok); m.append(two);
    const done = (y) => {
      const s = y ? Math.min((S.rev[p.id]?.[0] ?? 0) + 1, GAP.length - 1) : 0; put('rev', p.id, [s, today() + GAP[s]]); day(); dot();
      two.replaceWith(el('p', 'say', y ? `${GAP[s]} 天後再問你一次。` : '明天再問你一次。')); const o = el('button', 'see', '看原文'); o.onclick = () => thread(p); m.append(o);
    };
    no.onclick = () => done(false); ok.onclick = () => done(true);
  };
  return a;
}
const card = (x) => (x.rev ? review(x.p) : post(x.p));

/* 停一秒以上才算看過；科目和英文隔天開始進複習 */
const day = () => { S.days[today()] = (S.days[today()] || 0) + 1; keep(); };
function look(id) {
  const p = by[id]; if (!p) return;
  if (!(id in S.seen)) { S.seen[id] = today(); day(); }
  if (REV.has(p.t) && p.q && !S.rev[id]) { S.rev[id] = [0, today() + 1]; document.querySelectorAll(`[data-id="${id}"] [data-a=rep]`).forEach((x) => x.setAttribute('aria-pressed', true)); }
  keep();
}
const tm = new Map();
const eye = new IntersectionObserver((es) => { for (const e of es) { const id = e.target.dataset.id; clearTimeout(tm.get(e.target)); if (e.isIntersecting) tm.set(e.target, setTimeout(() => { eye.unobserve(e.target); look(id); }, 1000)); } }, { threshold: 0.6 });

/* ========== 疊上來的頁面：串文、檔案、設定 ========== */
const stack = [];
function page(title, { up = false, back = '返回', right } = {}) {
  const s = el('section', 'page' + (up ? ' sheetin' : '')), t = el('div', 'th'), w = el('div', 'wrap'), b = el('button'), h = el('h2', '', title), sc = el('div', 'sc'), body = el('div', 'wrap');
  if (up) b.textContent = '取消'; else b.append(svg(I.back, 26, 2.2)); b.setAttribute('aria-label', back); b.onclick = () => history.back();
  w.append(b, h); if (right) w.append(right); t.append(w); sc.append(body); s.append(t, sc); s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', title);
  s.addEventListener('animationend', (e) => { if (e.target === s) s.style.animation = 'none'; });
  document.body.append(s); document.documentElement.classList.add('lock');
  const o = { s, sc, body, h, close: null }; stack.push(o); history.pushState({ n: stack.length }, ''); return o;
}
function pop() {
  const o = stack.pop(); if (!o) return; o.close?.(); o.s.classList.add('out'); setTimeout(() => o.s.remove(), 220);
  if (!stack.length) document.documentElement.classList.remove('lock');
  stack.at(-1)?.again?.();
}
addEventListener('popstate', (e) => { if (!$('#sheet').hidden) $('#sheet').hidden = true; const n = e.state?.n || 0; while (stack.length > n) pop(); });
/* 鍵盤彈出時，把頁面縮到看得見的範圍 */
const vv = window.visualViewport;
if (vv) { const f = () => { const r = document.documentElement.style, k = innerHeight - vv.height > 120; r.setProperty('--vh', k ? vv.height + 'px' : '100dvh'); r.setProperty('--vt', k ? vv.offsetTop + 'px' : '0px'); if (k) r.setProperty('--kb', '0px'); else r.removeProperty('--kb'); }; vv.addEventListener('resize', f); vv.addEventListener('scroll', f); }

/* ---------- 串文和追問 ---------- */
const WHY = { NO_KEY: '還沒有設定 Gemini 的 key，所以現在不能問。到「設定」可以看怎麼弄。', BAD_KEY: 'Gemini 的 key 不對或被停用了，到 Vercel 換一把新的。', RATE: '免費額度暫時滿了，等一兩分鐘再試。', FAIL: 'Gemini 現在沒有回應，等一下再試。', NEWS: '現在讀不到新聞，等一下再試。', PASS: '要先輸入通行碼。', NET: '沒有網路，連上之後再試。', FORBIDDEN: '請從 Creads 自己的網址打開。' };
const passHeader = () => { const p = ls.get('creads.pass', ''); return p ? { 'x-creads-pass': p } : {}; };
async function api(path, body, signal) {
  let r;
  try { r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...passHeader() }, body: JSON.stringify(body), signal }); } catch (e) { throw e.name === 'AbortError' ? e : Object.assign(new Error('NET'), { code: 'NET' }); }
  if (!r.ok) { const d = await r.json().catch(() => ({})), c = d.error || 'FAIL'; AI.why = [c, ...(d.tries || [])].join('｜'); if (c === 'PASS') askPass(); if (c === 'NO_KEY') AI.ok = false; throw Object.assign(new Error(c), { code: c }); }
  AI.why = ''; return r;
}
function askPass() {
  const v = prompt('這個 Creads 設了通行碼，輸入一次就會記住：'); if (v) { ls.set('creads.pass', v.trim()); toast('記住了，再試一次'); }
}
function bubble(who, x) {
  const a = el('article'), s = row({ t: who }, false), w = el('div', 'who'); w.append(el('b', 'nm', who === 'me' ? '我' : 'Creads')); s.m.append(w); text(s.m, x); a.append(s); a.m = s.m; return a;
}
const CHIPS = { study: ['出一題考我', '一步一步推給我看', '考試常怎麼設陷阱？', '舉一個生活例子'], other: ['舉一個我會遇到的例子', '這有什麼反例或爭議？', '聊天時怎麼自然帶出來？', '出一題考我'] };
function thread(p, focus) {
  const o = page('串文'), talk = el('div'); o.body.append(post(p, true), talk); if (p.t !== 'me') look(p.id);
  const bar = el('div', 'rb'), chips = el('div', 'chips'), f = el('form'), i = el('textarea'), s = el('button', 'rs'); let ctl = null;
  i.rows = 1; i.placeholder = p.t === 'me' ? '繼續問…' : `回覆 ${name(p.t)}…`; i.setAttribute('aria-label', '追問'); s.append(svg(I.up, 21, 2.4), el('i')); s.setAttribute('aria-label', '送出'); f.append(i, s);
  if (p.t !== 'me') { chips.append(...['我看不懂，換個方式講', ...CHIPS[T[p.t].g === 'study' ? 'study' : 'other']].map((x) => { const b = el('button', '', x); b.onclick = () => send(x); return b; })); bar.append(chips); }
  const w = el('div', 'wrap'); w.append(...bar.childNodes, f); bar.append(w); o.s.append(bar);
  const draw = () => { const ts = CH[p.id] || []; talk.replaceChildren(...(ts.length && p.t !== 'me' ? [el('div', 'sep', '回覆')] : []), ...ts.map((t) => bubble(t.r === 'u' ? 'me' : 'claude', t.x))); };
  const save = () => { if (CH[p.id].length > 40) CH[p.id] = CH[p.id].slice(-40); keep(); document.querySelectorAll(`[data-id="${p.id}"] [data-a=re]`).forEach((b) => { b.querySelector('span')?.remove(); b.append(el('span', '', said(p.id))); }); };
  async function answer() {
    const ts = CH[p.id], a = bubble('claude', '正在想…'); a.classList.add('wait'); talk.append(a); a.scrollIntoView({ block: 'end' });
    ctl = new AbortController(); s.classList.add('stop'); s.setAttribute('aria-label', '停止'); let got = '';
    try {
      const r = await api('/api/chat', { post: p.t === 'me' ? null : { n: T[p.t].n, h: p.h, b: p.b, r: (p.r || []).map((x) => x.x), c: p.c, src: p.src?.h }, turns: [...(p.t === 'me' ? [{ r: 'u', x: p.h }] : []), ...ts].slice(-12) }, ctl.signal);
      const rd = r.body.getReader(), dec = new TextDecoder(), t = a.m.querySelector('.t');
      for (;;) { const { done, value } = await rd.read(); if (done) break; got += dec.decode(value, { stream: true }); a.classList.remove('wait'); t.textContent = plain(got); }
      if (!got.trim()) throw Object.assign(new Error(), { code: 'FAIL' });
      ts.push({ r: 'a', x: got.trim() }); save(); draw();
    } catch (e) {
      if (got.trim()) { ts.push({ r: 'a', x: got.trim() + '…' }); save(); draw(); } else if (e.name === 'AbortError') a.remove(); else {
        a.classList.remove('wait'); a.m.querySelector('.t').textContent = WHY[e.code] || WHY.FAIL;
        const b = el('button', 'see', '再試一次'); b.onclick = () => { a.remove(); answer(); }; a.m.append(b);
      }
    }
    ctl = null; s.classList.remove('stop'); s.setAttribute('aria-label', '送出');
  }
  const send = (x) => { if (ctl) return; (CH[p.id] ??= []).push({ r: 'u', x: x.slice(0, 2000) }); save(); draw(); answer(); };
  f.onsubmit = (e) => { e.preventDefault(); if (ctl) { ctl.abort(); return; } const x = i.value.trim(); if (!x) return; i.value = ''; i.style.height = ''; send(x); };
  i.oninput = () => { i.style.height = ''; i.style.height = Math.min(i.scrollHeight, 120) + 'px'; };
  o.close = () => { ctl?.abort(); speechSynthesis?.cancel(); };
  draw(); if (focus && said(p.id)) requestAnimationFrame(() => { talk.scrollIntoView(); }); else if (focus) i.focus({ preventScroll: true });
  if (p.t === 'me' && !(CH[p.id] || []).some((t) => t.r === 'a')) { CH[p.id] ??= []; answer(); }
}

/* ---------- 帳號檔案 ---------- */
function user(t) {
  if (stack.at(-1)?.t === t) return;
  const o = page(name(t)), h = el('div', 'prof'), w = el('div'), ps = (seq[t] || []).slice().reverse(), got = ps.filter((p) => p.id in S.seen).length; o.t = t;
  if (T[t].g === 'book') ps.reverse();
  w.append(el('h2', '', name(t)), el('p', 'sub', T[t].g === 'book' ? '書的精華' : T[t].n));
  const f = el('button', 'big'), sync = () => { f.textContent = S.follow[t] ? '追蹤中' : '追蹤'; f.setAttribute('aria-pressed', !!S.follow[t]); f.classList.toggle('yes', !S.follow[t]); }; sync(); f.onclick = () => { follow(t, !S.follow[t]); sync(); };
  h.append(w, disc(t, 'av lg'), el('p', 'bio', T[t].d || '一本書拆成一串：重點、例子、爭議和怎麼聊。'), el('p', 'sub', `${ps.length} 則串文・看過 ${got} 則`), f); o.body.append(h);
  if (BANK[t]) { const b = el('button', 'big', '看這科的知識地圖'); b.style.margin = '0 16px 14px'; b.style.width = 'calc(100% - 32px)'; b.onclick = () => concepts(t); o.body.append(b); }
  lazy(o.sc, o.body, ps.map((p) => ({ p })));
}
function lazy(root, box, list, empty) {
  if (!list.length) { box.append(el('p', 'end', empty || '還沒有內容。')); return; }
  let i = 0; const e = el('div'); e.style.height = '1px'; box.append(e);
  const add = () => { for (let k = 0; k < 8 && i < list.length; k++) e.before(card(list[i++])); if (i >= list.length) { io.disconnect(); e.remove(); } };
  const io = new IntersectionObserver((x) => { if (x[0].isIntersecting) add(); }, { root: root === document ? null : root, rootMargin: '1200px' }); io.observe(e);
}

/* ---------- 知識地圖 ---------- */
const memo = (id) => (S.rev[id]?.[0] >= 2 ? 2 : id in S.seen ? 1 : 0); // 0 沒看過、1 看過、2 記住了
function nodes(t) {
  const ps = seq[t] || [], cov = new Set(ps.map((p) => p.live && p.k).filter(Boolean));
  return [...ps.map((p) => ({ h: plain(p.live && p.k ? p.k : p.h), p, s: memo(p.id) })), ...(BANK[t] || []).filter((x) => !cov.has(x)).map((x) => ({ h: x, s: 0 }))];
}
function map(box) {
  const lg = el('div', 'lg3 ds'); [['', '還沒看'], ['a', '看過'], ['z', '記住了']].forEach(([c, x]) => { const s = el('span'), i = el('i', c); i.style.setProperty('--c', '#2563eb'); s.append(i, x); lg.append(s); }); box.append(lg);
  for (const [g, title] of GROUPS) {
    const ts = Object.keys(T).filter((t) => T[t].g === g && (seq[t] || BANK[t])); if (!ts.length) continue;
    box.append(el('h3', 'gh', title));
    for (const t of ts) {
      const ns = nodes(t), b = el('button', 'mp'), d = el('div', 'ds'); d.style.setProperty('--c', T[t].c);
      ns.slice().sort((a, b) => b.s - a.s).forEach((n) => d.append(el('i', ['', 'a', 'z'][n.s])));
      b.append(disc(t), el('b', '', T[t].g === 'book' ? name(t) : T[t].n), el('span', 'n', `${ns.filter((n) => n.s).length} / ${ns.length}`), d); b.onclick = () => concepts(t); box.append(b);
    }
  }
}
function concepts(t) {
  const o = page(T[t].g === 'book' ? name(t) : T[t].n);
  o.again = () => {
    o.body.replaceChildren(...nodes(t).map((n) => {
      const b = el('button', 'ct2 ds'), i = el('i', ['', 'a', 'z'][n.s]); i.style.setProperty('--c', T[t].c); b.append(i, el('span', '', n.h), el('small', '', n.p ? '' : '現在寫'));
      b.onclick = () => { if (n.p) thread(n.p); else write({ topics: [{ t, n: T[t].n, name: n.h }] }, b.lastChild).then((x) => x?.[0] && thread(x[0])); }; return b;
    }));
  };
  o.again();
}

/* ========== 現場寫和連網 ========== */
let busy = false;
const covered = () => new Set(LV.map((p) => p.k).filter(Boolean));
function chooseTopics(n) {
  const cov = covered(), pool = Object.keys(BANK).map((t) => [t, BANK[t].filter((x) => !cov.has(x))]).filter(([t, l]) => l.length && T[t]), out = [];
  while (out.length < n && pool.length) {
    const c = pool.filter(([t]) => !out.some((o) => o.t === t)), src = c.length ? c : pool, study = src.filter(([t]) => T[t].g === 'study'), rest = src.filter(([t]) => T[t].g !== 'study');
    const t = roll((out.length % 2 === 0 && study.length ? study : rest.length ? rest : study).map(([t]) => [t, weight(t)])), l = pool.find((x) => x[0] === t)[1];
    out.push({ t, n: T[t].n, name: l.splice(T[t].g === 'study' ? 0 : Math.floor(Math.random() * l.length), 1)[0] }); // 科目照順序，其他隨機
    if (!l.length) pool.splice(pool.findIndex((x) => x[0] === t), 1);
  }
  return out;
}
async function write(job, btn, quiet) {
  if (busy) { if (!quiet) toast('正在寫上一批，等一下'); return null; }
  if (AI.ok === false && !quiet) { toast(WHY.NO_KEY, 4200); return null; }
  busy = true; const old = btn?.textContent; if (btn) { btn.textContent = '正在寫…'; btn.disabled = true; }
  try {
    const r = await api('/api/feed', { news: 0, topics: [], ...job, avoid: S.news.slice(-150), kinds: Object.keys(T).filter((t) => T[t].i && !human(t) && t !== 'now').map((t) => [t, T[t].n]) });
    const d = await r.json(), at = Date.now();
    const got = (d.posts || []).filter((p) => p?.h && p.b && T[p.t]).map((p, i) => ({ ...p, id: `live-${at.toString(36)}-${i}`, live: 1, at, d: ymd() }));
    if (!got.length) throw Object.assign(new Error(), { code: 'FAIL' });
    for (const p of got) if (p.src) S.news.push(p.src.u); S.news = S.news.slice(-300);
    LV = [...got, ...LV]; trimLive(); index(); keep(); AI.until = 0; return got;
  } catch (e) { AI.until = Date.now() + (e.code === 'RATE' ? 10 : 3) * 6e4; if (!quiet) toast(WHY[e.code] || WHY.FAIL, 3600); return null; } finally { busy = false; if (btn) { btn.textContent = old; btn.disabled = false; } }
}
/* 滑的時候，快沒有新的就先在背景寫好 */
function prefetch() {
  if (!SET.auto || busy || AI.ok !== true || AI.pass && !ls.get('creads.pass') || !navigator.onLine || Date.now() < AI.until || document.hidden) return;
  if (LV.filter((p) => !(p.id in S.seen)).length >= 4) return;
  AI.until = Date.now() + 9e4; write({ news: 2, topics: chooseTopics(3) }, null, true);
}

/* ========== 首頁 ========== */
const TOP = [['you', '為你'], ['fo', '追蹤中'], ['now', '時事'], ['play', '動手玩'], ['study', '研究所'], ['logic', '邏輯'], ['en', '英文'], ['know', '見聞'], ['book', '書']];
const scopeOf = (v) => v === 'you' ? null : new Set(Object.keys(T).filter((t) => v === 'fo' ? S.follow[t] : v === 'know' ? !['study', 'en', 'book', 'me'].includes(T[t].g) && t !== 'logic' : v === 'logic' ? t === 'logic' : v === 'now' ? t === 'now' : T[t].g === v));
let tab = 'you', mix = null, tail = null;
const HOME = $('#v-home');
function skeleton(x) { const s = el('div', 'sk'), d = el('div'); d.append(el('p', '', x)); ['92%', '78%', '56%'].forEach((w) => { const i = el('i'); i.style.width = w; d.append(i); }); s.append(el('i'), d); s.setAttribute('role', 'status'); return s; }
function me() { return disc('me'); }
function home(v = tab) {
  tab = v; tail?.disconnect(); HOME.replaceChildren(); $('#pill').hidden = true;
  for (const b of document.querySelectorAll('#tabs button')) { const on = b.dataset.v === v; b.setAttribute('aria-pressed', on); if (on) b.parentNode.scrollTo({ left: b.offsetLeft - 130, behavior: 'smooth' }); }
  if (v === 'you') { const n = el('button', 'new'); n.append(me(), el('span', '', '想知道什麼？'), el('b', '', '發佈')); n.onclick = compose; HOME.append(n); AS.filter((p) => p.d === ymd()).slice(0, 1).forEach((p) => HOME.append(post(p))); }
  if (v === 'play') { lazy(document, HOME, P.filter((p) => p.pl).sort((a, b) => (a.id in S.seen) - (b.id in S.seen)).map((p) => ({ p }))); return; }
  if (v === 'now') {
    const c = el('div', 'card'), b = el('button', 'big yes', '讀今天的新聞'); c.append(el('h2', '', '新聞的前因'), el('p', '', '從中央社、科技新報和泛科學抓最新標題，寫成「為什麼會這樣」，每則都附原文連結。'), b); b.onclick = () => refresh(); HOME.append(c);
    lazy(document, HOME, (seq.now || []).slice().sort((a, b) => (b.at || Date.parse(b.d)) - (a.at || Date.parse(a.d))).map((p) => ({ p }))); return;
  }
  const sc = scopeOf(v);
  if (v === 'fo' && !sc.size) { HOME.append(el('p', 'end', '還沒有追蹤任何帳號。按頭像旁邊的小加號就能追蹤，追蹤的會更常出現。')); return; }
  mix = new Mixer(sc);
  const e = el('div'); e.style.height = '1px'; HOME.append(e);
  tail = new IntersectionObserver((x) => { if (!x[0].isIntersecting) return; for (let i = 0; i < 7; i++) { const c = mix.next(); if (!c) { e.before(el('p', 'end', '還沒有內容。')); tail.disconnect(); return; } e.before(card(c)); } prefetch(); requestAnimationFrame(() => { tail.unobserve(e); tail.observe(e); }); }, { rootMargin: '1400px' });
  tail.observe(e);
}
/* 下拉刷新：真的去抓新聞和寫新的 */
async function refresh() {
  if (view !== 'home') go('home');
  if (AI.ok !== true || !navigator.onLine) { scrollTo(0, 0); home(); toast(AI.ok === false ? '換了一批。設定好 Gemini key 之後，下拉還會去抓今天的新聞' : '沒有網路，先換一批已經存在手機裡的', 3800); return; }
  if (busy) { toast('正在寫新的，等一下就好'); return; }
  const here = tab, sk = skeleton(here === 'now' ? '正在讀今天的新聞…' : '正在讀新聞、寫新的貼文…'), first = HOME.querySelector('.new,.card'); if (first) first.after(sk); else HOME.prepend(sk);
  const sc = scopeOf(here), only = sc && here !== 'now' && here !== 'fo' ? chooseIn(sc, 4) : null;
  const got = await write(here === 'now' ? { news: 4 } : only?.length ? { topics: only } : { news: 2, topics: chooseTopics(3) });
  if (!got || tab !== here) { sk.remove(); return; }
  got.forEach((p) => mix?.shown.add(p.id)); const cards = got.map((p) => post(p)), show = () => { sk.replaceWith(...cards); $('#pill').hidden = true; };
  if (scrollY < 260 && view === 'home') { show(); toast(`${got.length} 則新的`); } else { sk.hidden = true; const b = $('#pill'); b.replaceChildren(svg(I.up, 18, 2.4), `${got.length} 則新貼文`); b.hidden = false; b.onclick = () => { go('home'); scrollTo(0, 0); show(); }; }
}
function chooseIn(sc, n) { const cov = covered(), l = [...sc].flatMap((t) => (BANK[t] || []).filter((x) => !cov.has(x)).slice(0, 6).map((x) => ({ t, n: T[t].n, name: x }))); return l.sort(() => Math.random() - 0.5).slice(0, n); }

/* ========== 搜尋、動態、我的 ========== */
const FIND = $('#v-find'), ACT = $('#v-act'), ME = $('#v-me');
function people(box) {
  for (const [g, title] of GROUPS) { const ts = Object.keys(T).filter((t) => T[t].g === g && seq[t]); if (!ts.length) continue; box.append(el('h3', 'gh', title)); for (const t of ts) box.append(person(t)); }
}
function person(t) {
  const r = el('div', 'pr'), w = el('div', 'w'), s = el('span'), f = el('button', 'pillb'), sync = () => { f.textContent = S.follow[t] ? '追蹤中' : '追蹤'; f.setAttribute('aria-pressed', !!S.follow[t]); };
  const nm = el('button'); nm.append(el('b', '', name(t))); s.append(nm, el('small', '', T[t].g === 'book' ? '書的精華' : T[t].n), el('small', 'ct', `${seq[t].length} 則串文`)); nm.onclick = () => user(t); sync(); f.onclick = () => { follow(t, !S.follow[t]); sync(); }; w.append(s, f); r.append(face(t, false), w); return r;
}
function find() {
  const q = $('#q')?.value.trim() || ''; FIND.replaceChildren(); if (!q) { people(FIND); return; }
  const k = q.toLowerCase(), hit = P.filter((p) => [p.h, p.b, p.c, p.q, p.a, p.k, T[p.t].n, name(p.t), p.src?.h, ...(p.r || []).map((r) => r.x)].join('\n').toLowerCase().includes(k));
  const c = el('div', 'card'), b = el('button', 'big yes', `寫一則「${q.slice(0, 16)}」`); c.append(el('p', '', hit.length ? `找到 ${hit.length} 則。想看別的角度，也可以現場寫一則。` : '還沒有寫過這個。要不要現在寫一則？'), b); b.onclick = () => write({ ask: q }, b).then((x) => x?.[0] && thread(x[0])); FIND.append(c);
  if (hit.length) lazy(document, FIND, hit.map((p) => ({ p })));
}
let actTab = 'rev', meTab = 'map';
function tabset(list, cur, fn) { const w = el('div', 'tabs'); w.setAttribute('role', 'group'); w.append(...list.map(([k, x]) => { const b = el('button', '', x); b.dataset.v = k; b.setAttribute('aria-pressed', k === cur); b.onclick = () => fn(k); return b; })); return w; }
function act() {
  const d = dueList(); ACT.replaceChildren(tabset([['rev', d.length ? `複習 ${d.length}` : '複習'], ['new', '新貼文']], actTab, (k) => { actTab = k; act(); }));
  if (actTab === 'rev') lazy(document, ACT, d.map((p) => ({ p, rev: true })), '今天沒有要複習的。看過的科目和英文，隔天會出現在這裡；其他貼文按循環箭頭也會加進來。');
  else lazy(document, ACT, LV.slice(0, 60).map((p) => ({ p })), '現場寫的新貼文會留在這裡。回首頁往下拉就會有。');
}
const streak = () => { let n = 0, t = today(); if (!S.days[t]) t--; while (S.days[t]) { n++; t--; } return n; };
function mine() {
  const h = el('div', 'prof'), w = el('div'), sts = el('div', 'stats'); w.append(el('h2', '', '我'), el('p', 'sub', 'Creads')); h.append(w, disc('me', 'av lg'));
  const seen = Object.keys(S.seen).filter((i) => by[i]).length, mem = Object.keys(S.rev).filter((i) => memo(i) === 2).length;
  [[seen, '看過'], [mem, '記住了'], [streak(), '連續天數']].forEach(([n, x]) => { const d = el('div'); d.append(el('b', '', n), el('small', '', x)); sts.append(d); });
  ME.replaceChildren(h, sts, tabset([['map', '知識地圖'], ['saved', '收藏'], ['ask', '我問的']], meTab, (k) => { meTab = k; mine(); }));
  if (meTab === 'map') map(ME); else if (meTab === 'saved') lazy(document, ME, Object.keys(S.saved).filter((i) => by[i]).sort((a, b) => S.saved[b] - S.saved[a]).map((i) => ({ p: by[i] })), '按愛心的貼文會收在這裡。'); else lazy(document, ME, AS.map((p) => ({ p })), '按下面的＋發問，你的問題和回答會留在這裡。');
}
const dot = () => $('#bar [data-v=act]').classList.toggle('on', dueList().length > 0);

/* ---------- 發文 ---------- */
function compose() {
  const go2 = el('button', 'r', '發佈'), o = page('新串文', { up: true, right: go2 }), c = el('div', 'cb'), t = el('textarea'), f = el('div', 'cf'), five = el('button', 'big', '寫 5 則新的給我'), nw = el('button', 'big', '把今天的新聞寫成貼文');
  go2.disabled = true; t.placeholder = '想知道什麼？發出去，下面就會有人回你。'; t.setAttribute('aria-label', '你的問題'); c.append(me(), t); f.append(el('p', '', '或是讓它自己寫：'), five, nw); o.body.append(c, f); t.oninput = () => { go2.disabled = !t.value.trim(); };
  const back = (fn) => { addEventListener('popstate', () => setTimeout(fn, 0), { once: true }); history.back(); };
  go2.onclick = () => { const x = t.value.trim(); if (!x) return; const p = { id: 'ask-' + Date.now().toString(36), t: 'me', h: x.slice(0, 2000), d: ymd(), at: Date.now() }; AS.unshift(p); AS = AS.slice(0, 200); keep(); back(() => { if (view === 'home' && tab === 'you') home(); thread(p); }); };
  five.onclick = () => back(() => { go('home'); scrollTo(0, 0); refresh(); }); nw.onclick = () => back(() => { go('home'); home('now'); refresh(); });
  t.focus({ preventScroll: true });
}

/* ---------- 選單、設定 ---------- */
const SH = $('#sheet'); SH.onclick = () => { SH.hidden = true; };
function menu(p) {
  const b = $('#sbox'); b.replaceChildren(); const it = (x, fn, red) => { const i = el('button', red ? 'red' : '', x); i.onclick = () => { SH.hidden = true; fn(); }; b.append(i); };
  if (p.t === 'me') it('刪除', () => { AS = AS.filter((x) => x !== p); delete CH[p.id]; keep(); if (stack.length) history.back(); refreshView(); }, true); else {
    if ('speechSynthesis' in window) it('唸給我聽', () => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance([p.h, p.b, ...(p.r || []).map((r) => r.x)].filter(Boolean).join('。').replace(/\$[^$]*\$/g, '')); u.lang = 'zh-TW'; speechSynthesis.speak(u); toast('再按一次「…」可以停止'); });
    if (window.speechSynthesis?.speaking) it('停止唸', () => speechSynthesis.cancel());
    it(S.follow[p.t] ? '取消追蹤「' + name(p.t) + '」' : '追蹤「' + name(p.t) + '」', () => follow(p.t, !S.follow[p.t]));
    it(S.less[p.t] ? '恢復「' + name(p.t) + '」的份量' : '少看「' + name(p.t) + '」', () => { put('less', p.t, S.less[p.t] ? 0 : 1); toast(S.less[p.t] ? '之後會少出現' : '已恢復'); });
    if (p.live) it('刪除這則', () => { LV = LV.filter((x) => x.id !== p.id); for (const f of ['saved', 'rev', 'seen']) delete S[f][p.id]; delete CH[p.id]; index(); keep(); document.querySelectorAll(`[data-id="${p.id}"]`).forEach((x) => x.closest('article')?.remove()); if (stack.length) history.back(); }, true);
  }
  SH.hidden = false;
}
const refreshView = () => ({ home, find, act, me: mine }[view]?.());
function settings() {
  const o = page('設定'), box = o.body;
  const line = (t, d) => { const r = el('div', 'st'), s = el('span'); s.append(t); if (d) s.append(el('small', '', d)); r.append(s); r.d = s.lastChild; return r; };
  const sw = (t, d, k) => { const r = el('button', 'st'), s = el('span'); s.append(t, el('small', '', d)); r.append(s, el('span', 'sw')); r.setAttribute('role', 'switch'); r.setAttribute('aria-checked', !!SET[k]); r.onclick = () => { SET[k] = SET[k] ? 0 : 1; r.setAttribute('aria-checked', !!SET[k]); keep(); }; r.lastChild.style.flex = 'none'; return r; };
  const th = line('外觀'), sel = el('select'); [['dark', '黑色'], ['light', '白色'], ['auto', '跟手機']].forEach(([v, x]) => { const p = el('option', '', x); p.value = v; p.selected = SET.theme === v; sel.append(p); }); sel.setAttribute('aria-label', '外觀'); sel.onchange = () => { SET.theme = sel.value; theme(); keep(); }; th.append(sel);
  const ai = line('Gemini 連線', AI.ok === null ? '還不知道，按測試' : AI.ok ? '已設定 key' + (AI.why ? '\n上次的錯誤：' + AI.why : '') : '還沒有設定 GEMINI_API_KEY。沒有它也能滑內建的貼文，只是不能追問和現場寫。'), tb = el('button', 'pillb', '測試');
  tb.onclick = async () => { tb.disabled = true; ai.d.textContent = '測試中…'; try { const r = await fetch('/api/status?test=1', { headers: passHeader() }), d = await r.json(); if (d.error === 'PASS') askPass(); ai.d.textContent = r.ok ? `正常。現在用 ${d.model}\n讀得到 ${d.news} 則新聞標題` : (WHY[d.error] || WHY.FAIL) + (d.tries?.length ? '\n' + d.tries.join('\n') : ''); if (r.ok) { AI.ok = true; AI.until = 0; } } catch { ai.d.textContent = WHY.NET; } tb.disabled = false; }; ai.append(tb);
  const out = line('備份', '進度、收藏和對話只存在這支手機。換手機前先匯出。'), ex = el('button', 'pillb', '匯出'), im = el('button', 'pillb', '匯入'), fi = el('input'); fi.type = 'file'; fi.accept = 'application/json,.json'; fi.hidden = true;
  ex.onclick = async () => { flush(); const f = new File([JSON.stringify({ app: 'creads', v: 1, s: S, chat: CH, ask: AS, live: LV })], `Creads-${ymd()}.json`, { type: 'application/json' }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* 取消 */ } return; } const a = el('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3); };
  im.onclick = () => fi.click(); fi.onchange = async () => { try { const d = JSON.parse(await fi.files[0].text()); if (d.app !== 'creads' || !d.s) throw 0; if (!confirm('會用備份蓋掉這支手機現在的進度，確定嗎？')) return; S = Object.assign(blank(), d.s); CH = d.chat || {}; AS = d.ask || []; LV = d.live || []; flush(); location.reload(); } catch { toast('這個檔案不是 Creads 的備份'); } }; out.append(ex, im, fi);
  box.append(th, sw('自動寫新貼文', '快沒有新的時候，在背景先寫好', 'auto'), sw('23:00 提醒睡覺', '一晚一次', 'night'), ai, out);
  if (!matchMedia('(display-mode: standalone)').matches && !navigator.standalone) box.append(line('放到桌面', 'iPhone：在 Safari 按分享，選「加入主畫面」。\nAndroid：在 Chrome 按右上角選單，選「安裝應用程式」。'));
  box.append(line('關於內容', `內建 ${P.filter((p) => !p.live).length} 則由 Claude 撰寫。標「現場寫」和時事是 Gemini 當場寫的，沒有人查過，重要的內容請自己再確認。`));
}

/* ========== 分頁切換、手勢 ========== */
let view = ''; const pos = {};
function go(v) {
  if (v === view && v === 'home') { if (scrollY > 200) scrollTo({ top: 0, behavior: 'smooth' }); else refresh(); return; }
  pos[view] = scrollY; view = v; $('#top').classList.remove('up');
  for (const x of ['home', 'find', 'act', 'me']) $('#v-' + x).hidden = x !== v;
  for (const b of document.querySelectorAll('#bar button')) b.setAttribute('aria-pressed', b.dataset.v === v);
  const h = $('#head');
  if (v === 'home') { h.replaceChildren(tabset(TOP, tab, (k) => { if (k === tab) { scrollTo({ top: 0, behavior: 'smooth' }); return; } home(k); scrollTo(0, 0); })); h.firstChild.id = 'tabs'; const on = h.querySelector('[aria-pressed=true]'); h.firstChild.scrollLeft = on.offsetLeft - 130; if (!HOME.childElementCount) home(); } else if (v === 'find') { const i = el('input'); i.id = 'q'; i.type = 'search'; i.placeholder = '搜尋'; i.setAttribute('aria-label', '搜尋貼文和帳號'); let t; i.oninput = () => { clearTimeout(t); t = setTimeout(() => { find(); scrollTo(0, 0); }, 260); }; i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); }; h.replaceChildren(el('div', 'big1', '搜尋'), i); find(); } else if (v === 'act') { h.replaceChildren(el('div', 'big1', '動態')); act(); } else { h.replaceChildren(); mine(); }
  $('#pill').hidden = true; scrollTo(0, v === 'home' ? pos.home || 0 : 0); dot();
}
for (const b of document.querySelectorAll('#bar button')) b.onclick = () => (b.dataset.v === 'add' ? compose() : go(b.dataset.v));
$('#logo').onclick = () => (view === 'home' ? go('home') : (go('home'), scrollTo(0, 0))); $('#gear').onclick = settings;
let ly = 0;
addEventListener('scroll', () => { if (stack.length) return; const y = scrollY, t = $('#top'); if (y > ly + 7 && y > 160) t.classList.add('up'); else if (y < ly - 7 || y < 90) t.classList.remove('up'); ly = y; }, { passive: true });

let x0 = 0, y0 = 0, mode = '', dy = 0; const PT = $('#ptr'), arc = PT.querySelector('path');
addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dy = 0; mode = e.target.closest('.tex,.play,.tabs,.chips,input,textarea,#sheet,.page') || e.touches.length > 1 ? 'no' : ''; }, { passive: true });
addEventListener('touchmove', (e) => {
  if (mode === 'no') return; const t = e.touches[0], dx = t.clientX - x0; dy = t.clientY - y0;
  if (!mode && (Math.abs(dx) > 9 || Math.abs(dy) > 9)) mode = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : dy > 0 && scrollY <= 0 && view === 'home' ? 'pull' : 'no';
  if (mode === 'pull') { const h = Math.max(0, Math.min(96, dy * 0.42)); PT.classList.remove('back', 'spin'); PT.style.height = h + 'px'; arc.style.setProperty('--d', 60 - Math.min(1, h / 62) * 50); }
}, { passive: true });
addEventListener('touchend', (e) => {
  const t = e.changedTouches[0], dx = t.clientX - x0;
  if (mode === 'pull') { PT.classList.add('back'); if (dy * 0.42 > 62) { PT.classList.add('spin'); PT.style.height = '56px'; refresh(); setTimeout(() => { PT.style.height = '0'; PT.classList.remove('spin'); }, 900); } else PT.style.height = '0'; } else if (mode === 'x' && Math.abs(dx) > 80 && view === 'home' && !stack.length) { const n = TOP[TOP.findIndex((x) => x[0] === tab) + (dx < 0 ? 1 : -1)]; if (n) { home(n[0]); scrollTo(0, 0); } }
  mode = '';
}, { passive: true });

/* 23:00 之後提醒一次 */
function night() {
  const h = new Date().getHours(); if (!SET.night || (h < 23 && h >= 5) || view !== 'home') return; const k = h < 5 ? today() - 1 : today(); if (ls.get('creads.night') === k) return; ls.set('creads.night', k);
  const c = el('article', 'card'); c.append(el('h2', '', h < 5 ? '很晚了，該睡了' : '23:00 了，該睡了'), el('p', '', '剩下的明天還在。睡眠會幫你把今天看的東西整理、留下來。'));
  const nx = [...HOME.children].find((a) => a.getBoundingClientRect().top > innerHeight - 40); if (scrollY < 80) (HOME.querySelector('.new') || HOME.firstChild)?.after(c); else HOME.insertBefore(c, nx || null);
}

/* ========== 開始 ========== */
(async () => {
  T.me = { u: '我', n: '', g: 'me', w: 0, c: '#5b6472', i: I.me };
  if (history.state?.n) history.replaceState({ n: 0 }, '');
  const j = (f) => fetch('/data/' + f).then((r) => { if (!r.ok) throw 0; return r.json(); });
  try {
    const ix = await j('index.json'), [bs, bank, links] = await Promise.all([Promise.all(ix.batches.map((b) => j(b + '.json').catch(() => null))), j('bank.json').catch(() => ({})), j('links.json').catch(() => [])]);
    for (const d of bs) { if (!d) continue; for (const t in d.topics || {}) if (!T[t]) T[t] = { ...d.topics[t], c: BOOK_COLORS[Object.keys(T).length % BOOK_COLORS.length] }; for (const p of d.items) if (T[p.t]) P.push({ ...p, d: d.date }); }
    BANK = bank; for (const [a, b, w] of links) { (REL[a] ??= []).push([b, w]); (REL[b] ??= []).push([a, w]); }
  } catch { HOME.append(el('p', 'end', '內容載不進來。連上網路後，把 app 關掉再打開。')); }
  LV = LV.filter((p) => T[p.t]); index(); go('home'); night(); setInterval(night, 2e4);
  fetch('/api/status').then((r) => r.json()).then((d) => { AI.ok = !!d.configured; AI.pass = !!d.pass; }).catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === '127.0.0.1') navigator.serviceWorker?.register('/sw.js').catch(() => {});
})();
