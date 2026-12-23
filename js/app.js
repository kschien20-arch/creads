// Creads 主程式
import { T, REV, GROUPS, name } from './accounts.js';
import { play, pic, PRE } from './plays.js';
import { $, el, svg, I, ls, toast, today, ymd } from './util.js';

const GAP = [1, 3, 7, 14, 30, 60]; // 複習間隔（天）
const stop = (e) => e.stopPropagation();

/* ========== 資料 ========== */
let P = [], BASE = [], by = {}, seq = {}, BANK = {}, REL = {}, OPEN = { acc: {}, bank: {}, books: [] };
const FIRST = '2026-12-22'; // 第一批的日期，比它新的才算「新來的」
const blank = () => ({ seen: {}, saved: {}, rev: {}, less: {}, follow: {}, vote: {}, days: {}, news: [], next: {}, had: {}, gen: [0, 0], set: {} });
let S = Object.assign(blank(), ls.get('creads.s', {}));
const SET = Object.assign({ theme: 'auto', auto: 1, night: 1, share: 1, study: 0 }, S.set); S.set = SET;
let CH = ls.get('creads.chat', {}), AS = ls.get('creads.ask', []), LV = ls.get('creads.live', []), ACC = ls.get('creads.acc', {}), RE = ls.get('creads.re', {}); // ACC 後來才長出來的帳號，RE 後來請來的回覆
let AI = { ok: null, pass: false, who: '', spare: false, why: '', until: 0 };

let st = 0;
const keep = () => { clearTimeout(st); st = setTimeout(flush, 350); };
function flush() {
  clearTimeout(st);
  if (!ls.set('creads.s', S)) toast('手機的儲存空間滿了，進度可能沒存到');
  ls.set('creads.chat', CH); ls.set('creads.ask', AS); ls.set('creads.live', LV); ls.set('creads.acc', ACC); ls.set('creads.re', RE);
}
addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('pagehide', flush);
const put = (f, id, v) => { if (v) S[f][id] = v; else delete S[f][id]; keep(); };

if (!SET.look) { SET.theme = 'auto'; SET.look = 1; } // 以前預設是黑色，換成跟手機一次；之後自己選的不會再動
const night0 = matchMedia('(prefers-color-scheme: dark)');
const theme = () => { document.documentElement.dataset.theme = SET.theme; const d = SET.theme === 'auto' ? night0.matches : SET.theme === 'dark'; document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.content = d ? '#000000' : '#ffffff'; }); };
theme(); night0.addEventListener('change', theme);

function trimLive() { // 現場寫的最多留 500 則，收藏、複習、聊過的不刪
  if (LV.length <= 500) return;
  const hold = (p) => S.saved[p.id] || S.rev[p.id] || CH[p.id];
  LV = LV.filter((p, i) => i < 500 || hold(p));
}
let timed = 0;
function index() { // 內建的貼文可以寫好發文時間（at），時間到了才出現
  timed = Date.now(); P = BASE.filter((p) => !p.at || p.at <= timed).concat(LV);
  by = {}; seq = {};
  for (const p of P) { by[p.id] = p; (seq[p.t] ??= []).push(p); }
}
const arrive = () => { const n = Date.now(); if (BASE.some((p) => p.at > timed && p.at <= n)) index(); };
const COL = ['#0f766e', '#1d4ed8', '#b45309', '#be185d', '#4d7c0f', '#6d28d9', '#0369a1', '#b91c1c', '#a16207', '#155e75', '#7c2d12', '#4338ca'];
const hash = (x) => { let h = 5381; for (const c of x) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36).slice(0, 7); };
const paint = (x) => COL[parseInt(hash(x), 36) % COL.length];
function addAcc(t, a) { if (T[t]) return; ACC[t] = { w: 1, c: paint(t), ...a, at: Date.now() }; T[t] = ACC[t]; keep(); }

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
const weight = (t) => (T[t].w ?? 1) * (S.less[t] ? 0.2 : 1) * (S.follow[t] ? 1.6 : 1) * (1 + Math.min(1, liked(t) / 5));
const roll = (o) => { let r = Math.random() * o.reduce((a, x) => a + x[1], 0); for (const x of o) if ((r -= x[1]) < 0) return x[0]; return o.at(-1)?.[0]; };
const MIXES = [{ study: 1.2, en: 0.7, rest: 8, rev: 9 }, { study: 4, en: 1.4, rest: 5, rev: 4 }, { study: 7, en: 2, rest: 3, rev: 3 }], mixed = () => MIXES[SET.study] || MIXES[0]; // 首頁放多少研究所和英文；rev 是每幾則穿插一次複習
const kind = (t) => (T[t].g === 'study' || T[t].g === 'en' ? T[t].g : 'rest');
const born = (p) => p.at || Date.parse((p.d || FIRST) + 'T00:00:00') || 0;
const isNews = (p) => p.t === 'now' || p.src?.now, fresher = (p, h) => Date.now() - born(p) < h * 36e5;
const isNew = (p) => isNews(p) ? fresher(p, 40) : p.live || (p.d > FIRST && Date.now() - born(p) < 5 * 864e5);
/** 還沒看過的新貼文，新的在前面 */
const served = new Set(); // 這次打開已經擺在最上面過的，下拉之後換別的
const hot = (ok) => P.filter((p) => isNew(p) && !(p.id in S.seen) && ok(p)).sort((a, b) => born(b) - born(a));
class Mixer {
  constructor(scope, lead = 0) { this.scope = scope; this.shown = new Set(); this.n = 0; this.last = ''; this.g = []; this.lead = lead; this.led = new Set(); this.gap = 0; }
  has(t) { return T[t] && (!this.scope || this.scope.has(t)); }
  use(p, rev) { this.shown.add((rev ? 'r' : '') + p.id); this.last = p.t; this.gap = isNews(p) ? 0 : this.gap + 1; // gap：離上一則時事隔了幾則
     return rev ? { p, rev } : { p }; }
  fresh() {
    const ok = (p) => this.has(p.t) && !this.shown.has(p.id), box = { study: [], en: [], rest: [] }, neu = { study: [], en: [], rest: [] };
    for (const t in seq) if (this.has(t)) { const p = seq[t].find((p) => !p.live && !(p.id in S.seen) && !this.shown.has(p.id)); if (p) box[kind(t)].push(p); }
    for (const p of hot(ok)) neu[kind(p.t)].push(p);
    let gs = Object.keys(box).filter((g) => box[g].length || neu[g].length);
    if (!gs.length) return null;
    const free = gs.filter((g) => g === 'rest' || !(this.g[0] === g && (g === 'en' || this.g[1] === g)));
    if (free.length) gs = free;
    const g = roll(gs.map((g) => [g, mixed()[g]]));
    // 其他主題以新來的為主；研究所和英文照原本的順序，偶爾穿插現場寫的
    let c = neu[g].length && (!box[g].length || Math.random() < (g === 'rest' ? 0.7 : 0.3)) ? neu[g].slice(0, 10) : box[g];
    if (g === 'rest' && !this.scope) { // 時事當入口：大約每五則一則，其他時候先讓給別的
      const nw = neu.rest.filter(isNews), no = (l) => l.filter((p) => !isNews(p));
      c = nw.length && this.gap >= 3 && Math.random() < 0.7 ? nw : no(c).length ? no(c) : no(box.rest).length ? no(box.rest) : c;
    }
    const other = c.filter((p) => p.t !== this.last); if (other.length) c = other;
    this.g = [g, this.g[0]];
    return roll(c.map((p) => [p, weight(p.t)]));
  }
  next() {
    this.n++;
    if (this.lead-- > 0) { // 最上面放一兩則今天的事，跟別的穿插
      const l = hot((p) => this.has(p.t) && !this.shown.has(p.id) && !served.has(p.id));
      const top = (this.n === 1 || this.n === 4 ? l.find((p) => isNews(p) && p.t !== this.last) : l.find((p) => !isNews(p) && !this.led.has(p.t))) || l.find((p) => !this.led.has(p.t)) || l.find((p) => p.t !== this.last) || l[0];
      if (top) { this.led.add(top.t); return this.use(top); }
    }
    const due = dueList().filter((p) => this.has(p.t) && !this.shown.has('r' + p.id));
    if (due.length && this.n % (this.scope ? 4 : mixed().rev) === 0) return this.use(due[0], true);
    const p = this.fresh();
    if (p) return this.use(p);
    if (due.length) return this.use(due[0], true);
    // 新的看完了：回頭看最久沒看的，科目改成考你
    const all = P.filter((p) => this.has(p.t));
    const old = all.filter((p) => !this.shown.has(p.id) && !this.shown.has('r' + p.id)).sort((a, b) => (S.seen[a.id] || 0) - (S.seen[b.id] || 0));
    if (!old.length) { if (!all.length) return null; this.shown.clear(); return this.next(); }
    const q = old[Math.floor(Math.random() * Math.min(6, old.length))];
    return this.use(q, rv(q));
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
  if (T[t].i) v.append(svg(T[t].i, c.includes('lg') ? 42 : c.includes('sm') ? 12 : 23)); else v.append(el('b', '', T[t].s || [...(T[t].n || '書')][0]));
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
  w.append(el('span', tag ? 'hot' : 'tm', tag || (p.live && !p.src ? '現場寫' : /^\d+\/\d+$/.test(p.k || '') ? p.k : ago(p))));
  if (!tag) { const m = el('button', 'dots'); m.append(svg(I.dots, 20)); m.setAttribute('aria-label', '更多'); m.onclick = (e) => { stop(e); menu(p); }; w.append(m); }
  return w;
}
function row(p, tag, cls = '') {
  const a = el('div', 'row ' + cls), l = el('div', 'rail'), m = el('div', 'main');
  l.append(face(p.t), el('i')); if (tag !== false) m.append(head(p, tag)); a.append(l, m); a.m = m; return a;
}
const talks = (p) => [...(p.re || []), ...(RE[p.id] || [])].filter((x) => T[x.t]);
const said = (id) => (CH[id]?.length || 0) + (by[id] ? talks(by[id]).length : 0);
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
  s.append(el('small', '', p.src.n + (d && +d ? `・${d.getMonth() + 1}/${d.getDate()}` : '')), p.src.h); a.append(s, svg(I.right, 18)); return a;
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
  if (!open) r.onclick = (e) => { if (!m.querySelector('.big,.poll:not(.done)') && !e.target.closest('button,a,input,.play,.tex,.rest') && !String(getSelection())) thread(p); }; // 點文字就打開串文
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
const WHY = { NO_KEY: '還沒有設定 AI 的 key，所以現在不能問。到「設定」可以看怎麼弄。', BAD_KEY: 'AI 的 key 不對或被停用了，到 Vercel 換一把新的。', RATE: '好的模型現在額度滿了，先看準備好的，等一下再試。', FAIL: 'AI 現在沒有回應，等一下再試。', NEWS: '現在讀不到新聞，等一下再試。', EMPTY: '沒有可以寫的，換一個試試。', PASS: '要先輸入通行碼。', NET: '沒有網路，連上之後再試。', FORBIDDEN: '請從 Creads 自己的網址打開。' };
const passHeader = () => { const p = ls.get('creads.pass', ''); return p ? { 'x-creads-pass': p } : {}; };
async function api(path, body, signal) {
  let r;
  try { r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...passHeader() }, body: JSON.stringify(body), signal }); } catch (e) { throw e.name === 'AbortError' ? e : Object.assign(new Error('NET'), { code: 'NET' }); }
  if (!r.ok) { const d = await r.json().catch(() => ({})), c = d.error || 'FAIL'; AI.why = [c, ...(d.tries || [])].join('｜'); if (c === 'PASS') askPass(); if (c === 'NO_KEY') AI.ok = false; throw Object.assign(new Error(c), { code: c }); }
  AI.why = ''; return r;
}
function askPass() {
  const v = prompt('這個 Creads 設了通行碼，輸入一次就會記住：'); if (v) { ls.set('creads.pass', v.trim()); toast('記住了，再試一次'); return true; }
}
function bubble(who, x, src) {
  const a = el('article'), s = row({ t: who }, false), w = el('div', 'who');
  if (human(who)) w.append(el('b', 'nm', who === 'me' ? '我' : 'Creads'));
  else { const b = el('button', 'nm', name(who)); b.onclick = () => user(who); w.append(b); if (T[who].g !== 'book') w.append(el('span', 'tp', '› ' + T[who].n)); }
  s.m.append(w); text(s.m, x); (src || []).forEach((y) => s.m.append(source({ src: { n: host(y.u), h: y.h, u: y.u } }))); a.append(s); a.m = s.m; return a;
}
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '來源'; } };
const CHIPS = { study: ['出一題考我', '一步一步推給我看', '考試常怎麼設陷阱？', '舉一個生活例子'], other: ['舉一個我會遇到的例子', '這有什麼反例或爭議？', '聊天時怎麼自然帶出來？', '出一題考我'] };
function thread(p, focus) {
  const o = page('串文'), talk = el('div'), crowd = el('div'); o.body.append(post(p, true), crowd, talk); if (p.t !== 'me') look(p.id);
  const bar = el('div', 'rb'), chips = el('div', 'chips'), f = el('form'), i = el('textarea'), s = el('button', 'rs'); let ctl = null;
  i.rows = 1; i.placeholder = p.t === 'me' ? '繼續問…' : `回覆 ${name(p.t)}…`; i.setAttribute('aria-label', '追問'); s.append(svg(I.up, 21, 2.4), el('i')); s.setAttribute('aria-label', '送出'); f.append(i, s);
  if (p.t !== 'me') { chips.append(...['我看不懂，換個方式講', ...CHIPS[T[p.t].g === 'study' ? 'study' : 'other']].map((x) => { const b = el('button', '', x); b.onclick = () => send(x); return b; })); bar.append(chips); }
  const w = el('div', 'wrap'); w.append(...bar.childNodes, f); bar.append(w); o.s.append(bar);
  const draw = () => { const ts = CH[p.id] || []; talk.replaceChildren(...ts.map((t) => bubble(t.r === 'u' ? 'me' : 'claude', t.x, t.s))); room(); };
  const brief = () => ({ n: p.t === 'me' ? '讀者自己的貼文' : T[p.t].topic || T[p.t].n, h: p.h, b: p.b || '', r: (p.r || []).map((x) => x.x), c: p.c, src: p.src?.h });
  function room() { // 其他帳號的回覆，和接下去可以看的
    const l = talks(p), k = []; if (l.length) k.push(el('div', 'sep', '回覆'), ...l.map((x) => bubble(x.t, x.x)));
    if (!RE[p.id] && AI.ok !== false && (p.t !== 'me' || (CH[p.id] || []).some((t) => t.r === 'a'))) {
      const b = el('button', 'more', l.length ? '看更多帳號怎麼說' : '看其他帳號怎麼說');
      b.onclick = async () => { b.disabled = true; b.textContent = '他們正在打字…'; try { const d = await (await api('/api/chat', { others: 1, post: brief(), kinds: kinds(p.t), lite: lite() })).json(); if (!d.re) throw Object.assign(new Error(), { code: d.error }); RE[p.id] = d.re; tally(1); save(); room(); } catch (e) { b.disabled = false; b.textContent = WHY[e.code] || WHY.FAIL; } }; k.push(b);
    }
    if (p.nx?.length && T[p.t].g !== 'study') { const w = el('div', 'nxt'); w.append(el('small', '', '從這裡繼續')); p.nx.slice(0, 3).forEach((x) => { const b = el('button', ''); b.append(el('span', '', x), svg(I.right, 16)); b.onclick = () => dig(p.t, x, b); w.append(b); }); k.push(w); }
    crowd.replaceChildren(...k);
  }
  const save = () => { if (CH[p.id]?.length > 40) CH[p.id] = CH[p.id].slice(-40); keep(); document.querySelectorAll(`[data-id="${p.id}"] [data-a=re]`).forEach((b) => { b.querySelector('span')?.remove(); if (said(p.id)) b.append(el('span', '', said(p.id))); }); };
  async function answer() {
    const ts = CH[p.id], a = bubble('claude', '正在想…'); a.classList.add('wait'); talk.append(a); a.scrollIntoView({ block: 'end' });
    ctl = new AbortController(); s.classList.add('stop'); s.setAttribute('aria-label', '停止'); let got = '';
    try {
      const r = await api('/api/chat', { post: p.t === 'me' ? null : brief(), turns: [...(p.t === 'me' ? [{ r: 'u', x: p.h }] : []), ...ts].slice(-12).map(({ r, x }) => ({ r, x })), lite: lite() }, ctl.signal);
      const rd = r.body.getReader(), dec = new TextDecoder(), t = a.m.querySelector('.t');
      for (;;) { const { done, value } = await rd.read(); if (done) break; got += dec.decode(value, { stream: true }); got = got.replace(/\u200b/g, ''); if (got.includes('\u0018')) throw Object.assign(new Error(), { code: got.split('\u0018')[1] }); if (got.trim()) { a.classList.remove('wait'); t.textContent = plain(got.split('\u001e')[0]); } }
      const [x, src] = got.split('\u001e'); got = x; if (!got.trim()) throw Object.assign(new Error(), { code: 'FAIL' });
      let l; try { l = src && JSON.parse(src); } catch { /* 沒有來源 */ }
      ts.push({ r: 'a', x: got.trim(), ...(l ? { s: l } : {}) }); tally(1); save(); draw();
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
  draw(); if (focus && (CH[p.id] || []).length) requestAnimationFrame(() => { talk.scrollIntoView(); }); else if (focus) i.focus({ preventScroll: true });
  if (p.t === 'me' && !(CH[p.id] || []).some((t) => t.r === 'a')) { CH[p.id] ??= []; answer(); }
}

/* ---------- 帳號檔案 ---------- */
function user(t) {
  if (stack.at(-1)?.t === t) return;
  const o = page(name(t)), h = el('div', 'prof'), w = el('div'), ps = (seq[t] || []).slice().reverse(), got = ps.filter((p) => p.id in S.seen).length; o.t = t;
  if (T[t].g === 'book') ps.reverse();
  w.append(el('h2', '', name(t)), el('p', 'sub', T[t].g === 'book' ? T[t].by || '書的精華' : T[t].n));
  const f = el('button', 'big'), sync = () => { f.textContent = S.follow[t] ? '追蹤中' : '追蹤'; f.setAttribute('aria-pressed', !!S.follow[t]); f.classList.toggle('yes', !S.follow[t]); }; sync(); f.onclick = () => { follow(t, !S.follow[t]); sync(); };
  h.append(w, disc(t, 'av lg'), el('p', 'bio', T[t].d || '一本書拆成一串：重點、例子、爭議和怎麼聊。'), el('p', 'sub', `${ps.length} 則串文・看過 ${got} 則`), T[t].g === 'study' || T[t].g === 'en' ? f : two(f, ask1())); o.body.append(h);
  function two(a, b) { const d = el('div', 'two'); d.append(a, b); return d; }
  function ask1() { const b = el('button', 'big', '再發一則'); b.onclick = () => { const sk = skeleton('正在寫…'); h.after(sk); write([moreJob(t)], b).then((x) => { sk.remove(); x?.forEach((p) => h.after(post(p))); }); }; return b; }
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
    const ts = Object.keys(T).filter((t) => T[t].g === g && (seq[t] || (BANK[t] && g !== 'field'))); if (!ts.length) continue;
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
      b.onclick = () => { if (n.p) thread(n.p); else dig(t, n.h, b.lastChild); }; return b;
    }));
  };
  o.again();
}

/* ========== 現場寫和連網 ========== */
let busy = 0;
const covered = () => new Set(P.map((p) => p.k).filter(Boolean));
const kinds = (not) => Object.keys(T).filter((t) => T[t].g !== 'book' && !human(t) && t !== not && (seq[t] || !ACC[t])).slice(0, 90).map((t) => [t, T[t].topic || T[t].n, T[t].u || '']);
/* Claude 按用量算錢：一天超過 60 則之後，換免費的 Gemini 寫 */
const tally = (n) => { if (S.gen[0] !== today()) S.gen = [today(), 0]; S.gen[1] += n; keep(); };
const lite = () => (AI.who === 'claude' && AI.spare && S.gen[0] === today() && S.gen[1] >= 60 ? 1 : 0);
const any = (l) => l[Math.floor(Math.random() * l.length)];

/* 工作單：每一項寫一則 */
function studyJobs(n) { // 研究所科目：照順序補還沒寫過的
  const cov = covered(), pool = Object.keys(BANK).filter((t) => T[t]?.g === 'study').map((t) => [t, BANK[t].find((x) => !cov.has(x))]).filter((x) => x[1]), out = [];
  while (out.length < n && pool.length) { const t = roll(pool.map((x) => [x[0], weight(x[0])])), i = pool.findIndex((x) => x[0] === t); out.push({ k: 'topic', study: 1, t, n: T[t].n, name: pool[i][1] }); pool.splice(i, 1); }
  return out;
}
const wrote = (t) => (seq[t] || []).map((p) => (p.live && p.k) || plain(p.h).slice(0, 24));
function moreJob(t) { // 同一個帳號再發一則：有排好的題目就用，沒有就讓它自己挑
  const cov = covered(), l = [...(S.next[t] || []), ...(BANK[t] || []), ...(OPEN.bank[t] || [])].filter((x) => !cov.has(x));
  if (T[t].g !== 'book' && l.length) return { k: 'topic', t, n: T[t].topic || T[t].n, name: Math.random() < 0.6 ? l[0] : any(l), study: T[t].g === 'study' ? 1 : 0 };
  return { k: 'more', t, n: T[t].topic || T[t].n, ...(T[t].g === 'book' ? { book: T[t].n, by: T[t].by } : {}), have: wrote(t) };
}
function bookJob() { // 一半接著寫看過的書，一半翻一本新的
  const on = Object.keys(T).filter((t) => T[t].g === 'book' && seq[t] && seq[t].length < 9);
  if (on.length && Math.random() < 0.4) return moreJob(roll(on.map((t) => [t, weight(t)])));
  const l = OPEN.books.filter(([n]) => !S.had[n] && !Object.values(T).some((x) => x.g === 'book' && x.n === n));
  if (!l.length || Math.random() < 0.15) return { k: 'new', what: 'book', have: Object.values(T).filter((x) => x.g === 'book').map((x) => x.n) };
  const [n, by] = any(l); return { k: 'more', t: 'b_' + hash(n), n, book: n, by, have: [], acc: { n, by, g: 'book', w: 0.9 } };
}
function fieldJob() { // 開一個沒看過的新領域
  const l = Object.keys(OPEN.acc).filter((t) => !T[t]);
  if (!l.length || Math.random() < 0.15) return { k: 'new', what: 'field', have: Object.values(T).filter((x) => x.g !== 'book').map((x) => x.topic || x.n) };
  const t = l.find((t) => OPEN.acc[t].ask) || any(l), a = OPEN.acc[t]; return { k: 'topic', t, n: a.n, name: any(OPEN.bank[t]), acc: a };
}
const topics = () => Object.keys(T).filter((t) => !['study', 'en', 'book', 'me'].includes(T[t].g) && t !== 'now');
const quiet = (t) => Math.min(3, (Date.now() - Math.max(0, ...(seq[t] || []).slice(-3).map(born))) / 6048e5); // 幾個禮拜沒發文，最多算 3
function topicJob() { return moreJob(roll(topics().map((t) => [t, weight(t) * (S.follow[t] ? 2 : 1) * (1 + quiet(t))]))); } // 追蹤的、安靜很久的先補
function readJob() { // 練判斷力：一半拿今天的新聞來讀，一半講有文件可查的真實案例
  const cov = covered(), l = (OPEN.bank.logic || []).filter((x) => !cov.has(x)); return !l.length || Math.random() < 0.5 ? { k: 'feed', lie: 1 } : { k: 'topic', t: 'logic', n: T.logic.n, name: any(l) };
}
function openJob() { // 帳號越多，越少開新的，多出來的留給已經有的帳號
  const r = Math.random(); return r < Math.min(0.5, 14 / topics().length) ? fieldJob() : r < 0.65 ? { k: 'sea' } : topicJob();
}
function plans(v = tab) {
  const now = { k: 'feed', now: 1 };
  if (v === 'now') return [now, now, { k: 'feed', lie: 1 }, { k: 'feed' }];
  if (v === 'book') return [bookJob(), bookJob(), bookJob()];
  if (v === 'study') return studyJobs(4);
  if (T[v]) return [moreJob(v), ...(T[v].g === 'book' ? [] : [{ ...moreJob(v), k: 'more', have: wrote(v) }])];
  if (v === 'fo') { const l = Object.keys(S.follow).filter((t) => T[t] && t !== 'now').sort(() => Math.random() - 0.5).slice(0, 4); return l.map(moreJob); }
  if (v === 'en' || v === 'logic') { const t = v, cov = covered(), l = (BANK[t] || []).filter((x) => !cov.has(x)); return l.length ? l.slice(0, 3).map((name) => ({ k: 'topic', t, n: T[t].n, name, study: 1 })) : [{ k: 'more', t, n: T[t].n, have: wrote(t) }]; }
  if (v === 'know') return [{ k: 'feed' }, { k: 'sea' }, fieldJob(), topicJob()];
  const have = hot(isNews).length; // 時事看庫存補：快沒有就多寫，夠了就不寫
  return [...(have < 2 ? [now, now] : have < 4 ? [now] : []), { k: 'feed' }, openJob(), Math.random() < 0.25 ? readJob() : topicJob(), topicJob(), ...(Math.random() < [0.3, 0.6, 1][SET.study] ? studyJobs(1) : [bookJob()])].slice(0, 6);
}
/* 送出工作單，寫好一則就交出一則 */
async function write(jobs, btn, { quiet, on } = {}) {
  jobs = jobs.filter(Boolean); if (!jobs.length) return null;
  if (busy && quiet) return null;
  if (AI.ok === false) { if (!quiet) toast(WHY.NO_KEY, 4200); return null; }
  busy++; const old = btn?.textContent; if (btn) { btn.textContent = '正在寫…'; btn.disabled = true; }
  const all = [], size = AI.who === 'claude' && !lite() ? 3 : 6, parts = []; let bad = null; // Claude 想得比較久，拆開同時寫
  for (let i = 0; i < jobs.length; i += size) parts.push(jobs.slice(i, i + size));
  const take = (p, part) => {
    const j = part[p.j]; delete p.j; if (!j || !p.h) return;
    if (p.acc) { const a = p.acc, b = a.book, t = (b ? 'b_' : 'x_') + hash(b || a.n); addAcc(t, b ? { n: b, by: a.by, g: 'book', w: 0.9 } : { u: a.u, n: a.n, d: a.d, s: a.s, g: 'field' }); p.t = t; delete p.acc; } else if (j.acc) { addAcc(j.t, j.acc); if (j.book) S.had[j.book] = 1; }
    if (!T[p.t]) return;
    const x = { ...p, id: `live-${Date.now().toString(36)}-${hash(p.h)}`, live: 1, at: Date.now(), d: ymd() };
    if (x.src) S.news.push(x.src.u); S.news = S.news.slice(-300);
    if (x.nx?.length && !['study', 'me'].includes(T[x.t].g) && T[x.t].g !== 'book' && x.t !== 'now') S.next[x.t] = [...new Set([...(S.next[x.t] || []), ...x.nx])].filter((y) => y !== x.k).slice(-24); // 下一次從這裡接著寫，所以題目不會用完
    LV.unshift(x); index(); all.push(x); on?.(x);
  };
  await Promise.all(parts.map(async (part) => {
    try {
      const r = await api('/api/feed', { jobs: part.map(({ acc, ...j }) => j), avoid: S.news.slice(-200), kinds: kinds(), lite: lite() });
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      const line = (l) => { let d; try { d = JSON.parse(l); } catch { return; } if (d.end) { if (d.error) bad ??= Object.assign(new Error(), { code: d.error }); if (d.model) AI.by = d.model; if (d.tries?.length) AI.why = d.tries.join('｜'); else if (d.model) AI.why = ''; } else take(d, part); };
      for (;;) { const { done, value } = await rd.read(); buf += done ? '' : dec.decode(value, { stream: true }); const l = buf.split('\n'); buf = l.pop(); l.filter(Boolean).forEach(line); if (done) { if (buf) line(buf); break; } }
    } catch (e) { bad ??= e; }
  }));
  busy--; if (btn) { btn.textContent = old; btn.disabled = false; }
  if (all.length) { trimLive(); tally(all.length); keep(); AI.until = 0; return all; }
  AI.until = Date.now() + (bad?.code === 'RATE' ? 10 : 3) * 6e4; if (!quiet) toast(WHY[bad?.code] || WHY.FAIL, 3600); return null;
}
/* 點一個觀念：有寫過就打開，沒寫過就現場寫 */
function dig(t, x, b) { const p = P.find((p) => p.k === x || p.h === x || plain(p.h) === x); if (p) { thread(p); return; } write([T[t].g === 'book' || human(t) ? { k: 'ask', q: x } : { k: 'topic', t, n: T[t].topic || T[t].n, name: x, study: T[t].g === 'study' ? 1 : 0 }], b).then((l) => l?.[0] && thread(l[0])); }
/* 滑的時候，快沒有新的就先在背景寫好 */
const canWrite = () => SET.auto && AI.ok === true && !(AI.pass && !ls.get('creads.pass')) && navigator.onLine;
async function prefetch() {
  arrive(); if (!canWrite() || busy || Date.now() < AI.until || document.hidden || LV.filter((p) => !(p.id in S.seen)).length >= 7) return;
  AI.until = Date.now() + 9e4; const g = await write(plans('you'), null, { quiet: true }); if (g && tab === 'you' && scrollY < 500 && !stack.length) pill(g.length);
}
/* 打開 app 或離開一陣子回來，先去看外面剛剛發生什麼，寫好就放最上面。一天最多 10 次，免得用光免費額度 */
async function catchUp() {
  if (S.up?.[0] !== today()) S.up = [today(), 0, S.up?.[2] || 0];
  if (!canWrite() || busy || document.hidden || Date.now() < AI.until || S.up[1] >= 10 || Date.now() - S.up[2] < 40 * 6e4) return false;
  S.up[1]++; S.up[2] = Date.now(); keep();
  const g = await write([{ k: 'feed', now: 1 }, Math.random() < 0.35 ? { k: 'feed', lie: 1 } : { k: 'feed', now: 1 }], null, { quiet: true }); if (g && !stack.length) pill(g.length); return true;
}
/* 喜好：追蹤、按讚、少看、問過的問題。存到自己的 Vercel，每天寫新貼文的排程會先看 */
const topicOf = (t) => (T[t] ? (T[t].g === 'book' ? `《${T[t].n}》` : T[t].topic || T[t].n) : '');
function taste() {
  const on = (o) => Object.keys(o).filter((x) => o[x] && T[x]).map(topicOf);
  const like = Object.keys(S.saved).filter((i) => by[i]).sort((a, b) => S.saved[b] - S.saved[a]).slice(0, 30).map((i) => by[i].live ? `${topicOf(by[i].t)}｜${plain(by[i].h).slice(0, 28)}` : i); // 內建的只送編號，排程那邊查得到
  const ask = [...AS.map((p) => p.h), ...Object.keys(CH).reverse().filter((i) => by[i] && by[i].t !== 'me').flatMap((i) => CH[i].filter((t) => t.r === 'u').slice(-3).map((t) => `（看${by[i].live ? `「${plain(by[i].h).slice(0, 20)}」` : ` ${i} `}時）${t.x}`))].slice(0, 10);
  return { follow: on(S.follow).reverse(), less: on(S.less).reverse(), like, ask };
}
async function sendTaste(clear) {
  if (!AI.store || !AI.pass || !ls.get('creads.pass') || !navigator.onLine || (!SET.share && !clear)) return;
  const d = clear ? { clear: 1 } : taste(), h = clear ? '' : hash('v2' + JSON.stringify(d)); if (!clear && h === ls.get('creads.sent')) return;
  try { const r = await fetch('/api/me', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', ...passHeader() }, body: JSON.stringify(d) }); if (r.ok) { ls.set('creads.sent', h); ls.set('creads.sentAt', clear ? 0 : Date.now()); } } catch { /* 下次再送 */ }
}
/* 看看有沒有每天自動送來的新貼文 */
let LOADED = new Set(), synced = 0;
const file = (ix, b) => b + '.json' + (ix.rev?.[b] ? '?v=' + ix.rev[b] : ''); // 哪天的貼文要更正，就在 index.json 的 rev 記一次
async function sync(force) {
  arrive(); if (!force && Date.now() - synced < 6e4) return 0; synced = Date.now();
  try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 3500), ix = await (await fetch('/data/index.json', { signal: c.signal, cache: 'no-cache' })).json(); clearTimeout(t);
    const l = ix.batches.filter((b) => !LOADED.has(b)); if (!l.length) return 0;
    for (const d of await Promise.all(l.map((b) => fetch('/data/' + file(ix, b)).then((r) => r.json())))) load(d); index(); return l.length;
  } catch { return 0; }
}
function load(d) { // 一批內建的貼文，可以自己帶新帳號來
  if (!d || LOADED.has(d.date)) return; LOADED.add(d.date);
  for (const t in d.topics || {}) if (!T[t] || ACC[t]) T[t] = { w: 1, c: paint(t), ...d.topics[t] };
  for (const t in d.topics || {}) for (const x in ACC) if (x !== t && ACC[x].n === T[t].n && ACC[x].g === T[t].g) { // 手機上已經自己開過同一本書：合併成一個帳號
    LV.forEach((p) => { if (p.t === x) p.t = t; }); if (S.follow[x]) { S.follow[t] = 1; delete S.follow[x]; } delete ACC[x]; delete T[x];
  }
  for (const p of d.items) if (T[p.t]) BASE.push({ ...p, d: d.date });
}

/* ========== 首頁 ========== */
const FEEDS = { you: '為你推薦', fo: '追蹤中', study: '研究所', now: '新聞', book: '書', play: '動手玩', know: '見聞', logic: '邏輯', en: '英文' };
const tabs = () => { const l = (SET.tabs || ['you', 'fo', 'study', 'now', 'book', 'play']).filter((t) => FEEDS[t] || T[t]); return l.map((t) => [t, FEEDS[t] || (T[t].g === 'book' ? T[t].n : name(t))]); };
const scopeOf = (v) => v === 'you' ? null : T[v] && !FEEDS[v] ? new Set([v]) : new Set(Object.keys(T).filter((t) => v === 'fo' ? S.follow[t] : v === 'know' ? !['study', 'en', 'book', 'me'].includes(T[t].g) && t !== 'logic' : v === 'logic' ? t === 'logic' : v === 'now' ? t === 'now' : T[t].g === v));
let tab = 'you', mix = null, tail = null;
const HOME = $('#v-home');
function skeleton(x) { const s = el('div', 'sk'), d = el('div'); d.append(el('p', '', x)); ['92%', '78%', '56%'].forEach((w) => { const i = el('i'); i.style.width = w; d.append(i); }); s.append(el('i'), d); s.setAttribute('role', 'status'); return s; }
function me() { return disc('me'); }
/* lead：最前面先放幾則新來的 */
function home(v = tab, lead = 0) {
  tab = v; tail?.disconnect(); HOME.replaceChildren(); $('#pill').hidden = true; mix = null;
  for (const b of document.querySelectorAll('#tabs button')) { const on = b.dataset.v === v; b.setAttribute('aria-pressed', on); if (on) b.parentNode.scrollTo({ left: b.offsetLeft - 130, behavior: 'smooth' }); }
  if (v === 'you') { const n = el('button', 'new'); n.append(me(), el('span', '', '有什麼新鮮事？'), el('b', '', '發佈')); n.onclick = compose; HOME.append(n); AS.filter((p) => p.d === ymd()).slice(0, 1).forEach((p) => HOME.append(post(p))); }
  if (v === 'play') { lazy(document, HOME, P.filter((p) => p.pl).sort((a, b) => (a.id in S.seen) - (b.id in S.seen)).map((p) => ({ p }))); return; }
  if (v === 'now') { lazy(document, HOME, P.filter((p) => p.t === 'now' || p.src?.at).sort((a, b) => born(b) - born(a)).map((p) => ({ p })), '下拉就會去讀今天的新聞和文章。'); return; }
  const sc = scopeOf(v);
  if (v === 'fo' && !sc.size) { HOME.append(el('p', 'end', '還沒有追蹤任何帳號。按頭像旁邊的小加號就能追蹤，追蹤的會更常出現。'), strip('推薦追蹤') || ''); return; }
  mix = new Mixer(sc, lead);
  const e = el('div'); e.style.height = '1px'; HOME.append(e);
  tail = new IntersectionObserver((x) => {
    if (!x[0].isIntersecting) return;
    for (let i = 0; i < 7; i++) { const c = mix.next(); if (!c) { e.before(el('p', 'end', '還沒有內容。')); tail.disconnect(); return; } e.before(card(c)); if (v === 'you' && mix.n % 32 === 9) { const s = strip('推薦追蹤'); if (s) e.before(s); } if (v === 'you' && mix.n === 6) { const b = el('section', 'out'); e.before(b); news(b, 3); } }
    prefetch(); requestAnimationFrame(() => { tail.unobserve(e); tail.observe(e); });
  }, { rootMargin: '1400px' });
  tail.observe(e);
}
/* 推薦追蹤：橫著滑的一排，新開張的在前面 */
function strip(title) {
  const l = Object.keys(T).filter((t) => !S.follow[t] && !S.less[t] && seq[t] && !['study', 'me'].includes(T[t].g)).map((t) => [t, Math.random() * 3 + (ACC[t] || T[t].g === 'field' ? 1.5 : 0) + (Date.now() - (ACC[t]?.at || 0) < 2 * 864e5 ? 2 : 0)]).sort((a, b) => b[1] - a[1]).slice(0, 8); if (l.length < 3) return null;
  const s = el('section', 'sug'), w = el('div', 'hs'); s.append(el('h3', '', title), w);
  for (const [t] of l) {
    const c = el('div', 'sc1'), b = el('button', 'in'), f = el('button', 'big yes', '追蹤'); b.append(disc(t, 'av md'), el('b', '', name(t)), el('small', '', T[t].g === 'book' ? T[t].by || '書' : T[t].n), el('p', '', plain(seq[t].at(-1).h))); b.onclick = () => user(t);
    f.onclick = () => { const on = !S.follow[t]; follow(t, on); f.textContent = on ? '追蹤中' : '追蹤'; f.classList.toggle('yes', !on); }; c.append(b, f); w.append(c);
  }
  return s;
}
function pill(n) {
  if (view !== 'home' || stack.length && !n) return; const b = $('#pill'); b.replaceChildren(svg(I.up, 18, 2.4), n ? `${n} 則新貼文` : '有新貼文'); b.hidden = false;
  b.onclick = () => { b.hidden = true; scrollTo(0, 0); home(tab, n || 6); };
}
/* 下拉刷新：先放已經準備好的新貼文，不夠就當場寫，寫好一則出現一則 */
async function refresh() {
  if (view !== 'home') go('home');
  for (const a of HOME.querySelectorAll('article')) { if (a.getBoundingClientRect().top > innerHeight) break; const d = a.querySelector('[data-id]'); if (d) served.add(d.dataset.id); }
  scrollTo(0, 0); await Promise.race([sync(true), new Promise((r) => setTimeout(r, 900))]);
  const here = tab, sc = scopeOf(here), n = here === 'now' || here === 'play' ? 0 : hot((p) => (!sc || sc.has(p.t)) && !served.has(p.id)).length;
  home(here, Math.min(n, 6)); if (here === 'play') return;
  if (AI.ok !== true || !navigator.onLine) { if (n < 3) toast(AI.ok === false ? '換了一批。設定好 AI 的 key 之後，下拉就會現場寫新的' : '沒有網路，先換一批已經存在手機裡的', 3800); return; }
  if (n >= 3) { if (canWrite() && !busy && LV.filter((p) => !(p.id in S.seen)).length < 10) write(plans(here), null, { quiet: true }).then((g) => g && pill(g.length)); else if (here === 'you') catchUp(); return; }
  if (busy > 1) { toast('正在寫新的，等一下就好'); return; }
  const sk = skeleton(here === 'now' ? '正在讀今天的新聞和文章…' : '正在找新的東西…'), first = HOME.querySelector('.new'); if (first) first.after(sk); else HOME.prepend(sk);
  const slow = setTimeout(() => { const t = sk.querySelector('p'); if (t) t.textContent = '還在寫，好的模型想得比較久。先往下滑，寫好會放在最上面'; }, 15e3);
  const got = await write(plans(here), null, { on: (p) => {
    if (!sk.isConnected) return; mix?.shown.add(p.id);
    const y = scrollY, h = document.documentElement.scrollHeight; sk.before(post(p)); if (y > 400) scrollTo(0, y + document.documentElement.scrollHeight - h); // 已經往下滑了就不要讓畫面跳
  } });
  clearTimeout(slow); sk.remove(); if (got && tab === here && view === 'home') toast(`${got.length} 則新的`);
}
/* 自訂首頁上面那一排 */
function pickTabs() {
  const o = page('首頁的動態'), draw = () => {
    const on = tabs().map((x) => x[0]), rest = [...Object.keys(FEEDS), ...Object.keys(S.follow).filter((t) => T[t])].filter((t) => !on.includes(t));
    const line = (t, y) => { const r = el('div', 'st'), b = el('button', 'pillb', y ? '拿掉' : '加上'); r.append(el('span', '', FEEDS[t] || name(t))); b.onclick = () => { SET.tabs = y ? on.filter((x) => x !== t) : [...on, t]; keep(); draw(); }; if (t !== 'you') r.append(b); return r; };
    o.body.replaceChildren(el('h3', 'gh', '現在的'), ...on.map((t) => line(t, 1)), el('h3', 'gh', '可以加的'), ...rest.map((t) => line(t, 0)), el('p', 'end', '追蹤的帳號也會出現在這裡，可以釘到首頁上面。'));
  }; draw(); o.close = () => { const gone = !tabs().some((x) => x[0] === tab); if (gone) { tab = 'you'; HOME.replaceChildren(); } if (view === 'home') { bar(); if (gone) home(); } };
}

/* ========== 搜尋、動態、我的 ========== */
const FIND = $('#v-find'), ACT = $('#v-act'), ME = $('#v-me');
/* 今天各家媒體在寫什麼：點一則就寫成貼文 */
let DAY = { at: 0, list: [] };
async function news(box, few) {
  if (!navigator.onLine) return;
  if (Date.now() - DAY.at > 6e5) { try { const r = await fetch('/api/today', { headers: passHeader() }); if (r.ok) { const zh = (x) => /[\u4e00-\u9fff]/.test(x.h), l = (await r.json()).list; DAY = { at: Date.now(), list: [...l.filter(zh), ...l.filter((x) => !zh(x))] }; } } catch { /* 讀不到就不顯示 */ } }
  if (!DAY.list.length || !box.isConnected) return; let n = few || 5;
  const draw = () => {
    box.replaceChildren(el('h3', 'gh', '外面正在發生'), ...DAY.list.slice(0, n).map((x) => {
      const b = el('button', 'hd'), s = el('span'), d = LV.find((p) => p.src?.u === x.u), m = Math.max(0, Date.now() - x.at) / 36e5, t = el('small', '', d ? '看貼文' : '寫成貼文'); s.append(el('b', '', x.h), el('small', '', `${x.n}・${m < 1 ? '剛剛' : m < 24 ? Math.floor(m) + '小時' : Math.floor(m / 24) + '天'}`)); b.append(s, t);
      b.onclick = () => (d ? thread(d) : write([{ k: 'pick', u: x.u, h: x.h, n: x.n }], t).then((l) => { if (l?.[0]) { draw(); thread(l[0]); } })); return b;
    }));
    if (n < DAY.list.length) { const b = el('button', 'more', '看更多'); b.onclick = () => { if (few) { go('find'); return; } n += 10; draw(); }; box.append(b); }
  }; draw();
}
function people(box) {
  const t = el('div'); box.append(t); news(t); const s = strip('推薦追蹤'); if (s) box.append(s);
  for (const [g, title] of GROUPS) { const ts = Object.keys(T).filter((t) => T[t].g === g && (seq[t] || g === 'mine')); if (!ts.length) continue; box.append(el('h3', 'gh', title)); for (const t of ts) box.append(person(t)); }
}
function person(t) {
  const r = el('div', 'pr'), w = el('div', 'w'), s = el('span'), f = el('button', 'pillb'), sync = () => { f.textContent = S.follow[t] ? '追蹤中' : '追蹤'; f.setAttribute('aria-pressed', !!S.follow[t]); };
  const nm = el('button'); nm.append(el('b', '', name(t))); s.append(nm, el('small', '', T[t].g === 'book' ? T[t].by || '書的精華' : T[t].n), el('small', 'ct', `${(seq[t] || []).length} 則串文`)); nm.onclick = () => user(t); sync(); f.onclick = () => { follow(t, !S.follow[t]); sync(); }; w.append(s, f); r.append(face(t, false), w); return r;
}
function find() {
  const q = $('#q')?.value.trim() || ''; FIND.replaceChildren(); if (!q) { people(FIND); return; }
  const k = q.toLowerCase(), hit = P.filter((p) => [p.h, p.b, p.c, p.q, p.a, p.k, T[p.t].n, name(p.t), p.src?.h, ...(p.r || []).map((r) => r.x)].join('\n').toLowerCase().includes(k));
  const c = el('div', 'card'), b = el('button', 'big yes', `寫一則「${q.slice(0, 16)}」`), f = el('button', 'big', `追蹤「${q.slice(0, 16)}」`);
  c.append(el('p', '', hit.length ? `找到 ${hit.length} 則。也可以現場寫一則，或把它變成一個帳號，之後會一直有新的。` : '還沒有寫過這個。可以現場寫一則，或把它變成一個帳號，之後會一直有新的。'), b, f);
  b.onclick = () => write([{ k: 'ask', q }], b).then((x) => x?.[0] && thread(x[0]));
  f.onclick = () => { const t = 'm_' + hash(q.toLowerCase()), a = { u: q.slice(0, 14), n: '你加的主題', topic: q.slice(0, 40), d: `你想一直看到的：${q.slice(0, 40)}`, s: [...q][0], g: 'mine', w: 1.8 }; addAcc(t, a); follow(t, true); index(); user(t); const o = stack.at(-1), sk = skeleton('正在寫第一批…'); o.body.append(sk); write([1, 2, 3].map(() => ({ k: 'more', t, n: a.topic, have: wrote(t) })), null, { on: (p) => sk.before(post(p)) }).then((l) => { sk.remove(); if (l) o.body.querySelector('.end')?.remove(); }); };
  const who = Object.keys(T).filter((t) => !human(t) && (seq[t] || T[t].g === 'mine') && [name(t), T[t].n, T[t].by, T[t].topic].join('\n').toLowerCase().includes(k)).slice(0, 4); FIND.append(...who.map(person), c);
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
  const go2 = el('button', 'r', '發佈'), o = page('新串文', { up: true, right: go2 }), c = el('div', 'cb'), t = el('textarea'), f = el('div', 'cf'), five = el('button', 'big', '找新的東西給我'), nw = el('button', 'big', '把今天的新聞寫成貼文');
  go2.disabled = true; t.placeholder = '有什麼新鮮事？想問的、想到的都可以，下面會有人回你。'; t.setAttribute('aria-label', '你的問題'); c.append(me(), t); f.append(el('p', '', '或是讓它自己寫：'), five, nw); o.body.append(c, f); t.oninput = () => { go2.disabled = !t.value.trim(); };
  const back = (fn) => { addEventListener('popstate', () => setTimeout(fn, 0), { once: true }); history.back(); };
  go2.onclick = () => { const x = t.value.trim(); if (!x) return; const p = { id: 'ask-' + Date.now().toString(36), t: 'me', h: x.slice(0, 2000), d: ymd(), at: Date.now() }; AS.unshift(p); AS = AS.slice(0, 200); keep(); back(() => { if (view === 'home' && tab === 'you') home(); thread(p); }); };
  five.onclick = () => back(() => { go('home'); refresh(); }); nw.onclick = () => back(() => { go('home'); home('now'); refresh(); });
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
    if (!FEEDS[p.t]) it(tabs().some((x) => x[0] === p.t) ? '從首頁上面拿掉' : '釘到首頁上面', () => { const l = tabs().map((x) => x[0]); SET.tabs = l.includes(p.t) ? l.filter((x) => x !== p.t) : [...l, p.t]; if (!SET.tabs.includes(tab)) tab = 'you'; keep(); if (view === 'home') { const y = scrollY; bar(); scrollTo(0, y); } toast('首頁上面那一排改好了'); });
    if (p.mo) it('由 ' + p.mo + ' 現場寫，還沒查核', () => toast('重要的內容，點貼文裡的連結看原文，或在下面追問'));
    if (p.live) it('刪除這則', () => { LV = LV.filter((x) => x.id !== p.id); for (const f of ['saved', 'rev', 'seen']) delete S[f][p.id]; delete CH[p.id]; index(); keep(); document.querySelectorAll(`[data-id="${p.id}"]`).forEach((x) => x.closest('article')?.remove()); if (stack.length) history.back(); }, true);
  }
  SH.hidden = false;
}
const refreshView = () => ({ home, find, act, me: mine }[view]?.());
function settings() {
  const o = page('設定'), box = o.body;
  const line = (t, d) => { const r = el('div', 'st'), s = el('span'); s.append(t); if (d) s.append(el('small', '', d)); r.append(s); r.d = s.lastChild; return r; };
  const sw = (t, d, k) => { const r = el('button', 'st'), s = el('span'); s.append(t, el('small', '', d)); r.append(s, el('span', 'sw')); r.setAttribute('role', 'switch'); r.setAttribute('aria-checked', !!SET[k]); r.onclick = () => { SET[k] = SET[k] ? 0 : 1; r.setAttribute('aria-checked', !!SET[k]); keep(); }; r.lastChild.style.flex = 'none'; return r; };
  const th = line('外觀'), sel = el('select'); [['auto', '跟著手機'], ['light', '淺色'], ['dark', '深色']].forEach(([v, x]) => { const p = el('option', '', x); p.value = v; p.selected = SET.theme === v; sel.append(p); }); sel.setAttribute('aria-label', '外觀'); sel.onchange = () => { SET.theme = sel.value; theme(); keep(); }; th.append(sel);
  const ai = line('AI 連線', AI.ok === null ? '還不知道，按測試' : AI.ok ? (AI.who === 'claude' ? '用 Claude 寫' + (AI.spare ? '，額度用完會自動換 Gemini' : '') : '用 Gemini 寫。在 Vercel 加上 ANTHROPIC_API_KEY 就會換成 Claude') + (AI.by ? '\n剛剛那批是 ' + AI.by + ' 寫的' : '') + (AI.why ? '\n沒成功的：' + AI.why : '') : '還沒有設定 key。沒有它也能滑內建的貼文，只是不能追問和現場寫。'), tb = el('button', 'pillb', '測試');
  tb.onclick = async () => { tb.disabled = true; ai.d.textContent = '測試中…'; try { const r = await fetch('/api/status?test=1', { headers: passHeader() }), d = await r.json(); if (d.error === 'PASS' && askPass()) return tb.onclick(); ai.d.textContent = r.ok ? `正常。現在用 ${d.model}\n讀得到 ${d.from} 家媒體、${d.news} 篇文章，維基百科${d.wiki ? '正常' : '連不上'}${d.tries?.length ? '\n沒成功的：' + d.tries.join('｜') : ''}` : (WHY[d.error] || WHY.FAIL) + (d.tries?.length ? '\n' + d.tries.join('\n') : ''); if (r.ok) { AI.ok = true; AI.until = 0; } if (d.error !== 'PASS') { await sendTaste(); say(); } } catch { ai.d.textContent = WHY.NET; } tb.disabled = false; }; ai.append(tb);
  let say = () => {};
  const mine = () => { // 喜好給每天的排程參考
    const why = () => !SET.share ? '關著，之前存的已經刪除' : !AI.store ? '還沒開始：在 Vercel 的 Storage 建一個 Private 的 Blob，連到這個專案' : !AI.pass ? '還沒開始：在 Vercel 加上 CREADS_PASS，再 Redeploy' : !ls.get('creads.pass') ? '還沒開始：按下面的「測試」輸入一次通行碼' : `已經開始${ls.get('creads.sentAt') ? `，上次更新 ${new Date(ls.get('creads.sentAt')).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}` : ''}\n追蹤、按讚、少看和提問會加密存在你自己的 Vercel，關掉就會刪除`;
    const r = sw('每天的新貼文照我的喜好', why(), 'share'), f = r.onclick, d = r.querySelector('small'); say = () => { d.textContent = why(); };
    r.onclick = async () => { f(); if (SET.share) { ls.set('creads.sent', ''); await sendTaste(); } else await sendTaste(true); say(); }; return r;
  };
  const amount = () => { const r = line('首頁放多少研究所和英文', '「研究所」那一頁不受影響'), b = el('select'); ['一點點', '一半', '大部分'].forEach((x, i) => { const p = el('option', '', x); p.value = i; p.selected = SET.study === i; b.append(p); }); b.setAttribute('aria-label', '首頁放多少研究所和英文'); b.onchange = () => { SET.study = +b.value; keep(); if (view === 'home') home(); }; r.append(b); return r; };
  const tb2 = () => { const r = line('首頁的動態', '選上面那一排要放哪些'), b = el('button', 'pillb', '調整'); b.onclick = pickTabs; r.append(b); return r; };
  const out = line('備份', '進度、收藏和對話都在這支手機裡。換手機前先匯出。'), ex = el('button', 'pillb', '匯出'), im = el('button', 'pillb', '匯入'), fi = el('input'); fi.type = 'file'; fi.accept = 'application/json,.json'; fi.hidden = true;
  ex.onclick = async () => { flush(); const f = new File([JSON.stringify({ app: 'creads', v: 1, s: S, chat: CH, ask: AS, live: LV, acc: ACC, re: RE })], `Creads-${ymd()}.json`, { type: 'application/json' }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* 取消 */ } return; } const a = el('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3); };
  im.onclick = () => fi.click(); fi.onchange = async () => { try { const d = JSON.parse(await fi.files[0].text()); if (d.app !== 'creads' || !d.s) throw 0; if (!confirm('會用備份蓋掉這支手機現在的進度，確定嗎？')) return; S = Object.assign(blank(), d.s); CH = d.chat || {}; AS = d.ask || []; LV = d.live || []; ACC = d.acc || {}; RE = d.re || {}; flush(); location.reload(); } catch { toast('這個檔案不是 Creads 的備份'); } }; out.append(ex, im, fi);
  box.append(th, sw('自動寫新貼文', '快沒有新的時候，在背景先寫好', 'auto'), mine(), tb2(), amount(), sw('23:00 提醒睡覺', '一晚一次', 'night'), ai, out);
  if (!matchMedia('(display-mode: standalone)').matches && !navigator.standalone) box.append(line('放到桌面', 'iPhone：在 Safari 按分享，選「加入主畫面」。\nAndroid：在 Chrome 按右上角選單，選「安裝應用程式」。'));
  box.append(line('關於內容', `內建 ${BASE.length} 則由 Claude 撰寫並查過一輪。標「現場寫」和附連結的是 AI 當場寫的，沒有人查過，重要的請點原文確認。\n帳號都是主題，不是真人，回覆也是。`));
}

/* ========== 分頁切換、手勢 ========== */
let view = ''; const pos = {};
function bar() {
  const h = $('#head'), w = tabset(tabs(), tab, (k) => { if (k === tab) { scrollTo({ top: 0, behavior: 'smooth' }); return; } home(k); scrollTo(0, 0); }), a = el('button', 'add'); w.id = 'tabs';
  a.append(svg(I.plus, 20)); a.setAttribute('aria-label', '調整這一排'); a.onclick = pickTabs; w.append(a); h.replaceChildren(w); const on = w.querySelector('[aria-pressed=true]'); if (on) w.scrollLeft = on.offsetLeft - 130;
}
function go(v) {
  if (v === view && v === 'home') { if (scrollY > 200) scrollTo({ top: 0, behavior: 'smooth' }); else refresh(); return; }
  pos[view] = scrollY; view = v; $('#top').classList.remove('up');
  for (const x of ['home', 'find', 'act', 'me']) $('#v-' + x).hidden = x !== v;
  for (const b of document.querySelectorAll('#bar button')) b.setAttribute('aria-pressed', b.dataset.v === v);
  const h = $('#head');
  if (v === 'home') { bar(); if (!HOME.childElementCount) home(); } else if (v === 'find') { const i = el('input'); i.id = 'q'; i.type = 'search'; i.placeholder = '搜尋'; i.setAttribute('aria-label', '搜尋貼文和帳號'); let t; i.oninput = () => { clearTimeout(t); t = setTimeout(() => { find(); scrollTo(0, 0); }, 260); }; i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); }; h.replaceChildren(el('div', 'big1', '搜尋'), i); find(); } else if (v === 'act') { h.replaceChildren(el('div', 'big1', '動態')); act(); } else { h.replaceChildren(); mine(); }
  $('#pill').hidden = true; scrollTo(0, v === 'home' ? pos.home || 0 : 0); dot();
}
for (const b of document.querySelectorAll('#bar button')) b.onclick = () => (b.dataset.v === 'add' ? compose() : go(b.dataset.v));
$('#logo').onclick = () => (view === 'home' ? go('home') : (go('home'), scrollTo(0, 0))); $('#gear').onclick = settings;
let ly = 0;
addEventListener('scroll', () => { if (stack.length) return; const y = scrollY, t = $('#top'); if (y > ly + 7 && y > 160) t.classList.add('up'); else if (y < ly - 7 || y < 90) t.classList.remove('up'); ly = y; }, { passive: true });

let x0 = 0, y0 = 0, mode = '', dy = 0; const PT = $('#ptr'), arc = PT.querySelector('path');
addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dy = 0; mode = e.target.closest('.tex,.play,.tabs,.chips,.hs,input,textarea,#sheet,.page') || e.touches.length > 1 ? 'no' : ''; }, { passive: true });
addEventListener('touchmove', (e) => {
  if (mode === 'no') return; const t = e.touches[0], dx = t.clientX - x0; dy = t.clientY - y0;
  if (!mode && (Math.abs(dx) > 9 || Math.abs(dy) > 9)) mode = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : dy > 0 && scrollY <= 0 && view === 'home' ? 'pull' : 'no';
  if (mode === 'pull') { const h = Math.max(0, Math.min(96, dy * 0.42)); PT.classList.remove('back', 'spin'); PT.style.height = h + 'px'; arc.style.setProperty('--d', 60 - Math.min(1, h / 62) * 50); }
}, { passive: true });
addEventListener('touchend', (e) => {
  const t = e.changedTouches[0], dx = t.clientX - x0;
  if (mode === 'pull') { PT.classList.add('back'); if (dy * 0.42 > 62) { PT.classList.add('spin'); PT.style.height = '56px'; refresh(); setTimeout(() => { PT.style.height = '0'; PT.classList.remove('spin'); }, 900); } else PT.style.height = '0'; } else if (mode === 'x' && Math.abs(dx) > 80 && view === 'home' && !stack.length) { const l = tabs(), n = l[l.findIndex((x) => x[0] === tab) + (dx < 0 ? 1 : -1)]; if (n) { home(n[0]); scrollTo(0, 0); } }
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
    const ix = await j('index.json'), [bs, bank, links, open] = await Promise.all([Promise.all(ix.batches.map((b) => j(file(ix, b)).catch(() => null))), j('bank.json').catch(() => ({})), j('links.json').catch(() => []), j('open.json').catch(() => OPEN)]);
    for (const t in ACC) T[t] ??= ACC[t]; bs.forEach(load); synced = Date.now();
    BANK = bank; OPEN = open; for (const [a, b, w] of links) { (REL[a] ??= []).push([b, w]); (REL[b] ??= []).push([a, w]); }
  } catch { HOME.append(el('p', 'end', '內容載不進來。連上網路後，把 app 關掉再打開。')); }
  if (!SET.redo) { LV = LV.filter((p) => p.mo || p.id in S.seen || S.saved[p.id] || S.rev[p.id] || CH[p.id] || T[p.t]?.g === 'mine'); SET.redo = 1; keep(); } // 早期有些是最弱的模型寫的，還沒看過的就清掉重寫
  LV = LV.filter((p) => T[p.t]); index(); go('home'); home('you', Math.min(6, hot(() => true).length)); night(); setInterval(night, 2e4);
  fetch('/api/status').then((r) => r.json()).then((d) => { AI.ok = !!d.configured; AI.pass = !!d.pass; AI.who = d.who || ''; AI.spare = !!d.spare; AI.store = !!d.store; sendTaste(); catchUp().then(prefetch); }).catch(() => {});
  let away = Date.now(); addEventListener('visibilitychange', async () => { if (document.hidden) { away = Date.now(); sendTaste(); return; } if (Date.now() - away > 12e5 && await sync(true)) pill(0); await catchUp(); prefetch(); });
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === '127.0.0.1') navigator.serviceWorker?.register('/sw.js').catch(() => {});
})();
