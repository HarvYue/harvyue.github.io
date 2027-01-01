/* Ask Hongyu. The panel in which visitors can ask questions. It is loaded when somebody opens it.
   The answers are written in advance (build/ask_content.py); rank() finds the one that fits, here in the browser, in English and
   in Chinese. Nothing is sent anywhere. To put a language model behind it one day, only answer() has to change: give it the
   question, get back { text, cards, links, next }, and fall back to the prepared answers when the model cannot be reached. */

/* ------------------------------------------------------------------------------------------------------ finding an answer */
const STOP = new Set('the a an is are was were be been am do does did you your yours me my mine i we our us he his him of to in on for and or with it its this that these those what which who how why when where have has had can could would should will tell about there any from at by as so please some more much really just than then not no if into out up get got give know like want let hey ok'.split(' '));
const IT = /\b(it|its|this|that|this project|the project)\b|它|这个|该项目/;
const VAGUE = new Set('role part team model data cost price use used user work project result award year time hard problem idea why responsib member'.split(' '));          // words that could be meant for any project
const fold = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`]/g, '').replace(/\s+/g, ' ').trim();
const words = (s) => fold(s).match(/[a-z0-9]+/g) || [];
const stem = (w) => (w.length > 5 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 6 && /(ing|ers)$/.test(w) ? w.slice(0, -3) : w.length > 5 && /(ed|es|er)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
export const chinese = (s) => /[\u3400-\u9fff]/.test(s);
const near = (a, b) => {          // one letter wrong, missing, added or swapped
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false;
  let i = 0, j = 0, off = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++off > 1) return false;
    if (a.length === b.length) { if (a[i] === b[j + 1] && a[i + 1] === b[j]) { i += 2; j += 2; } else { i++; j++; } } else if (a.length > b.length) i++; else j++;
  }
  return off + (a.length - i) + (b.length - j) <= 1;
};
function ready(data) {          // once: how rare each word is, and the phrases cut into words
  if (data.rare) return;
  const count = {};
  data.qa.forEach((e) => {
    e.latin = {}; e.han = [];
    Object.entries(e.keys).forEach(([k, w]) => { if (chinese(k)) e.han.push([fold(k), w]); else { const s = stem(fold(k)); e.latin[s] = Math.max(e.latin[s] || 0, w); } });
    Object.keys(e.latin).forEach((k) => { count[k] = (count[k] || 0) + 1; });
    e.phrases = [e.q, e.zh, ...e.say].map((p) => ({ full: fold(p).replace(/[?？!！。.,，]/g, '').trim(), set: new Set(words(p).filter((w) => !STOP.has(w)).map(stem)) }));
  });
  data.names = Object.entries(data.cards).map(([slug, c]) => [slug, fold(c.t).replace(/-/g, ' ').split(' ').filter((w) => w.length > 3)]);
  data.rare = (k) => 0.55 + 0.45 * (1 - Math.log(count[k] || 1) / Math.log(data.qa.length));
}
/* the prepared answers, best first, each with its score. on: the project the talk or the page is about */
export function rank(question, data, on = '') {
  ready(data);
  const full = fold(question).replace(/[?？!！。.,，]/g, '').trim(), list = words(question), said = list.filter((w) => !STOP.has(w)).map(stem), all = list.map(stem), hanzi = (question.match(/[\u3400-\u9fff]/g) || []).length;
  const named = data.names.find(([, n]) => n.some((w) => list.some((l) => l === w || near(l, w))));
  if (named) on = named[0];          // a project that is named counts more than the page one is on
  return data.qa.map((e) => {
    let sum = 0, met = 0;
    all.forEach((w, i) => {
      let best = e.latin[w] ? e.latin[w] * data.rare(w) : 0;
      if (!best && w.length > 4) for (const k in e.latin) if (near(w, k)) best = Math.max(best, e.latin[k] * data.rare(k) * 0.8);
      if (best && !STOP.has(list[i])) met++;
      sum += STOP.has(list[i]) ? best * 0.5 : best;
    });
    let taken = 0;
    e.han.filter(([k]) => full.includes(k)).sort((a, b) => b[0].length - a[0].length).forEach(([k, w], i, hits) => { if (hits.slice(0, i).some(([o]) => o.includes(k))) return; sum += w; taken += k.length; });
    let phrase = 0;
    e.phrases.forEach(({ full: p, set }) => {
      if (!p) return;
      if (p === full) phrase = Math.max(phrase, 14);
      else if (full.length > 3 && (p.includes(full) || full.includes(p))) phrase = Math.max(phrase, 6 * Math.min(p.length, full.length) / Math.max(p.length, full.length) + (chinese(p) ? 2 : 1));
      if (set.size && said.length) { const same = said.filter((w) => set.has(w)).length; phrase = Math.max(phrase, 5 * same / (set.size + said.length - same)); }
    });
    const cover = said.length ? met / said.length : hanzi ? Math.min(1, taken / hanzi + 0.3) : 0;
    let score = sum * (0.55 + 0.45 * cover) * (said.length === 1 && met && !hanzi ? 1.6 : 1) + phrase;
    if (on && e.on === on) score += IT.test(fold(question)) || said.every((w) => VAGUE.has(w)) ? 3.2 : 0.7;
    else if (on && e.on) score -= !named && said.every((w) => VAGUE.has(w)) && !hanzi ? 5 : 1.6;
    return { e, score };
  }).sort((a, b) => b.score - a.score);
}
export const ENOUGH = 3.1;
export function answer(question, data, on = '') {
  const zh = chinese(question), key = zh ? 'az' : 'a', bare = words(question).concat(question.match(/[\u3400-\u9fff]+/g) || []);
  const small = data.small.find((s) => bare.length && bare.length < 4 && bare.every((w) => s.say.includes(w) || STOP.has(w)) && bare.some((w) => s.say.includes(w)));
  if (small) return { text: [small[key]], next: data.first.slice(0, 3), zh, kind: 'small' };
  const r = rank(question, data, on);
  if (r[0].score < ENOUGH) return { text: [data.miss[key]], links: [data.link], next: r.slice(0, 2).map((x) => x.e.id), zh, kind: 'miss' };
  const e = r[0].e;
  return { id: e.id, on: e.on || (e.cards.length === 1 ? e.cards[0] : ''), text: e[key], cards: e.cards, links: e.links, next: e.next, zh, kind: 'answer' };
}

/* -------------------------------------------------------------------------------------------------------------- the panel */
const STYLE = `
.ask { width: min(860px, calc(100vw - 48px)); height: min(650px, calc(100dvh - 72px)); max-width: none; max-height: none; margin: auto; padding: 0; border: 0; border-radius: 30px; overflow: clip; color: var(--ink); background: var(--page); box-shadow: inset 0 1px 0 var(--glass-top), 0 0 0 1px var(--hair), 0 60px 120px -40px rgb(50 38 26 / 0.45); }
.ask::backdrop { background: rgb(243 242 240 / 0.62); -webkit-backdrop-filter: blur(9px); backdrop-filter: blur(9px); }
[data-theme="dark"] .ask::backdrop { background: rgb(6 7 10 / 0.6); }
html.asking { overflow: hidden; }
.ask:focus, .ask h2:focus { outline: none; }
.ask-in { position: relative; isolation: isolate; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; height: 100%; }
/* the light, low at the bottom of the panel */
.ask-in::before { content: ""; position: absolute; inset: 34% -12% -14%; z-index: -1; pointer-events: none; background: radial-gradient(44% 56% at 20% 90%, rgb(var(--c1) / 0.95), transparent 72%), radial-gradient(32% 46% at 58% 96%, rgb(var(--c2) / 0.85), transparent 72%), radial-gradient(34% 48% at 86% 86%, rgb(var(--c3) / 0.95), transparent 72%); transition: opacity 600ms; }
.ask.talks .ask-in::before { opacity: 0.55; }
[data-theme="dark"] .ask-in::before { opacity: 0.16; }
.ask-top { display: flex; align-items: center; gap: 8px; height: 66px; padding: 0 16px 0 26px; }
.ask-top b { display: flex; align-items: center; gap: 9px; margin-right: auto; font-size: 15.500px; font-weight: 600; }
.ask-top b svg { width: 17px; height: 17px; }
.ask-top button { display: grid; place-items: center; min-width: 40px; height: 40px; border-radius: 20px; font-size: 15px; color: var(--soft); transition: background-color 200ms, color 200ms; }
.ask-top button:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); color: var(--ink); }
.ask-new { padding: 0 14px; opacity: 0; visibility: hidden; }
.ask.talks .ask-new { opacity: 1; visibility: visible; }
.ask-mid { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--ink) 18%, transparent) transparent; }
.ask-home { display: grid; align-content: center; justify-items: center; min-height: 100%; padding: 8px 32px 20px; text-align: center; }
.ask.talks .ask-home { display: none; }
.ask-home h2 { font-size: clamp(38px, 5.200vw, 58px); font-weight: 600; line-height: 1.04; }
.ask-home h2 span { display: block; color: color-mix(in srgb, var(--ink) 46%, transparent); }
.ask-home p { margin-top: 16px; color: var(--soft); }
.ask-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 9px; max-width: 640px; margin-top: 30px; }
.ask-chip { padding: 9px 16px; border-radius: 99px; background: color-mix(in srgb, var(--panel) 82%, transparent); box-shadow: inset 0 1px 0 var(--glass-top), 0 0 0 1px var(--hair), 0 10px 22px -18px rgb(62 46 30 / 0.4); font-size: 15.500px; line-height: 1.4; text-align: left; transition: transform 260ms var(--out), background-color 200ms, box-shadow 200ms; }
.ask-chip:hover { transform: translateY(-2px); background: var(--panel); box-shadow: inset 0 1px 0 var(--glass-top), 0 0 0 1px color-mix(in srgb, var(--s2) 46%, transparent), 0 16px 26px -18px rgb(62 46 30 / 0.4); }
.ask-chip:active { transform: scale(0.98); }
.ask-talk { display: none; max-width: 700px; margin: 0 auto; padding: 6px 28px 26px; }
.ask.talks .ask-talk { display: block; }
.ask-q { display: flow-root; margin-top: 30px; }
.ask-talk > :first-child { margin-top: 6px; }
.ask-q span { float: right; max-width: min(480px, 84%); padding: 10px 17px; border-radius: 20px 20px 6px 20px; background: var(--ink); color: var(--on-ink); line-height: 1.45; }
.ask-a { margin-top: 20px; font-size: 17px; line-height: 1.62; }
.ask-a > p { max-width: 38em; }
.ask-a > p + p { margin-top: 0.75em; }
.ask-a p a { background: linear-gradient(currentColor 0 0) 0 100% / 100% 1px no-repeat; }
.ask-a p a:hover { color: var(--link); }
.ask-a .w1 { opacity: 0; animation: ask-in 420ms var(--out) both; animation-delay: calc(var(--n) * 11ms); }
.ask-a.more > :is(.ask-cards, .ask-links, .ask-nexts) { opacity: 0; animation: ask-up 520ms var(--out) both; animation-delay: var(--after); }
@keyframes ask-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes ask-up { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; } }
.ask-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 18px; }
.ask-cards.one { grid-template-columns: minmax(0, 340px); }
.ask-card { display: grid; grid-template-columns: 92px minmax(0, 1fr); align-items: center; gap: 13px; padding: 7px; border-radius: 18px; background: color-mix(in srgb, var(--panel) 88%, transparent); box-shadow: inset 0 1px 0 var(--glass-top), 0 0 0 1px var(--hair); line-height: 1.3; transition: box-shadow 220ms, transform 260ms var(--out); }
.ask-card:hover { transform: translateY(-2px); box-shadow: inset 0 1px 0 var(--glass-top), 0 0 0 1px color-mix(in srgb, var(--s2) 50%, transparent), 0 18px 30px -22px rgb(62 46 30 / 0.45); }
.ask-card i { display: block; aspect-ratio: 16 / 10.500; border-radius: 12px; overflow: clip; background: var(--tint); }
.ask-card img { width: 100%; height: 100%; object-fit: cover; }
.ask-card b { display: block; font-size: 16px; }
.ask-card small { display: block; margin-top: 2px; font-size: 13.500px; color: var(--soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ask-links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.ask-nexts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
.ask-nexts .ask-chip { font-size: 15px; padding: 7px 14px; }
.ask-talk > .ask-a:not(:last-child) .ask-nexts { display: none; }
.ask-foot { position: relative; padding: 10px 24px 24px; }
.ask-form { position: relative; display: flex; align-items: center; gap: 12px; width: min(620px, 100%); height: 60px; margin: 0 auto; padding: 0 9px 0 21px; border-radius: 30px; background: color-mix(in srgb, var(--panel) 90%, transparent); box-shadow: inset 0 1px 0 var(--glass-top), 0 0 0 1px var(--hair), 0 0 0 8px color-mix(in srgb, var(--panel) 38%, transparent), 0 24px 48px -26px rgb(70 54 36 / 0.42); }
.ask-form > .spark { flex: none; width: 19px; height: 19px; }
.ask-form input { flex: 1; min-width: 0; height: 100%; border: 0; background: none; font: inherit; font-size: 17px; letter-spacing: inherit; color: inherit; outline: none; }
.ask-form:focus-within .ring { opacity: 1; }
.ask-form:focus-within .ring > i { animation-play-state: running; }
.ask-ph { position: absolute; left: 52px; right: 64px; top: 0; bottom: 0; display: flex; align-items: center; overflow: hidden; color: var(--soft); pointer-events: none; }
.ask-ph span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ask-form.full .ask-ph { visibility: hidden; }
.ask-send { flex: none; display: grid; place-items: center; width: 43px; height: 43px; border-radius: 50%; background: var(--ink); color: var(--on-ink); transition: transform 260ms var(--out); }
.ask-send svg { width: 18px; height: 18px; stroke-width: 2; }
.ask-send:hover { transform: translateY(-2px); }
.ask-live { position: absolute; left: 0; right: 0; bottom: calc(100% - 2px); width: min(620px, calc(100% - 48px)); margin: 0 auto; padding: 7px; border-radius: 20px; background: var(--panel); box-shadow: 0 0 0 1px var(--hair), 0 26px 50px -26px rgb(62 46 30 / 0.4); }
.ask-live[hidden] { display: none; }
.ask-live button { display: block; width: 100%; padding: 9px 14px; border-radius: 13px; text-align: left; font-size: 15.500px; color: var(--soft); }
.ask-live button:is(:hover, .on) { background: color-mix(in srgb, var(--ink) 6%, transparent); color: var(--ink); }
@media (max-width: 860px) {
  .ask { width: calc(100vw - 12px); height: calc(100dvh - 24px); margin: auto 6px 6px; border-radius: 28px; }
  .ask-top { height: 60px; padding: 0 10px 0 20px; }
  .ask-home { padding: 0 18px 16px; }
  .ask-chips { margin-top: 24px; gap: 8px; }
  .ask-talk { padding: 4px 18px 20px; }
  .ask-cards { grid-template-columns: minmax(0, 1fr); }
  .ask-foot { padding: 8px 14px 16px; }
  .ask-live { width: calc(100% - 28px); }
}
@media (prefers-reduced-motion: reduce) { .ask *, .ask::backdrop { animation: none !important; } .ask-a .w1, .ask-a.more > * { opacity: 1 !important; } }
`;
const SPARK = '<svg class="spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.7 5.6 3.9 8.8 9.5 9.500-5.600.7-8.800 3.900-9.500 9.500-.7-5.600-3.900-8.800-9.500-9.500 5.600-.7 8.800-3.900 9.500-9.500Z"/></svg>';
const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>', UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>', OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8.5 7H17v8.500"/></svg>';
let box = null, data = null, shutting = false, back = null, on = '', talk = [];

const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html !== undefined) n.innerHTML = html; return n; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function build() {
  document.head.append(el('style', '', STYLE));
  box = el('dialog', 'ask');
  box.setAttribute('aria-labelledby', 'ask-title');
  box.innerHTML = `<div class="ask-in"><div class="ask-top"><b>${SPARK}Ask Hongyu</b><button type="button" class="ask-new">Start over</button><button type="button" class="ask-x" aria-label="Close">${X}</button></div>
    <div class="ask-mid"><div class="ask-home"><h2 id="ask-title" tabindex="-1">Ask me anything <span>about my work</span></h2><p>In English or 中文. Answers come from what is on this site.</p><div class="ask-chips"></div></div><div class="ask-talk" role="log" aria-live="polite"></div></div>
    <div class="ask-foot"><div class="ask-live" hidden></div><form class="ask-form"><i class="ring" aria-hidden="true"><i></i></i>${SPARK}<span class="ask-ph" aria-hidden="true"><span></span></span><input type="text" name="q" autocomplete="off" enterkeyhint="send" maxlength="240" aria-label="Your question"><button type="submit" class="ask-send" aria-label="Send">${UP}</button></form></div></div>`;
  document.body.append(box);
  const $ = (s) => box.querySelector(s), form = $('form'), input = $('input'), live = $('.ask-live'), mid = $('.ask-mid'), log = $('.ask-talk'), ph = $('.ask-ph span');
  const byId = (id) => data.qa.find((e) => e.id === id), title = (e, zh) => (zh ? e.zh : e.q);
  const chip = (e, zh) => { const b = el('button', 'ask-chip'); b.type = 'button'; b.textContent = title(e, zh); b.addEventListener('click', () => send(title(e, zh))); return b; };
  $('.ask-chips').append(...data.first.map((id) => chip(byId(id), false)));

  /* the text comes up word by word; that takes about half a second, whatever its length */
  const reveal = (p, from, step) => {
    let n = from;
    const walk = (node) => [...node.childNodes].forEach((c) => {
      if (c.nodeType === 3) {
        const parts = c.textContent.match(/[\u3400-\u9fff]{1,2}|[^\s\u3400-\u9fff]+|\s+/g) || [], f = document.createDocumentFragment();
        parts.forEach((w) => { const s = el('span', 'w1'); s.textContent = w; s.style.setProperty('--n', (n += step).toFixed(1)); f.append(s); });
        c.replaceWith(f);
      } else walk(c);
    });
    walk(p);
    return n;
  };
  const say = (q, r, fresh) => {
    const ask = el('div', 'ask-q', '<span></span>');
    ask.firstChild.textContent = q;
    const a = el('div', 'ask-a'), length = r.text.join('').length;
    let n = 0;
    r.text.forEach((t) => { const p = el('p', '', t); if (fresh && !calm()) n = reveal(p, n, Math.min(1, 46 / (length / (r.zh ? 1 : 5.500)))); a.append(p); });
    if (r.cards && r.cards.length) {
      const c = el('div', `ask-cards${r.cards.length === 1 ? ' one' : ''}`);
      r.cards.forEach((slug) => { const w = data.cards[slug], l = el('a', 'ask-card', `<i data-cover><img src="${w.img}" alt=""></i><span><b></b><small></small></span>`); l.href = `/${slug}/`; l.querySelector('b').textContent = w.t; l.querySelector('small').textContent = w.s; if (w.fit) l.querySelector('i').style.background = '#000'; c.append(l); });
      a.append(c);
    }
    if (r.links && r.links.length) {
      const c = el('div', 'ask-links');
      r.links.forEach(([t, h], i) => { const out = h.startsWith('http'), l = el('a', `btn small${i ? ' plain' : ''}`, `${t}${out ? OUT : ''}`); l.href = h; if (out) { l.target = '_blank'; l.rel = 'noopener'; } c.append(l); });
      a.append(c);
    }
    if (r.next && r.next.length) { const c = el('div', 'ask-nexts'); c.append(...r.next.map((id) => chip(byId(id), r.zh))); a.append(c); }
    if (fresh && !calm()) { a.classList.add('more'); a.style.setProperty('--after', `${Math.round(n * 11 + 120)}ms`); }
    log.append(ask, a);
    box.classList.add('talks');
    if (fresh) mid.scrollTo({ top: ask.getBoundingClientRect().top - mid.getBoundingClientRect().top + mid.scrollTop - 10, behavior: calm() || log.children.length < 3 ? 'auto' : 'smooth' });
  };
  const keep = () => { try { sessionStorage.setItem('ask', JSON.stringify(talk.slice(-12))); } catch (e) { /* private window */ } };
  const send = (q) => {
    q = q.trim();
    if (!q) return;
    const r = answer(q, data, on);
    if (r.on) on = r.on;
    say(q, r, true);
    talk.push([q, on]); keep();
    input.value = ''; typed();
    if (matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
  };

  /* while typing: the questions it could be */
  let pick = -1;
  const typed = () => {
    const q = input.value.trim();
    form.classList.toggle('full', input.value.length > 0);
    pick = -1;
    const zh = chinese(q), list = q.length > (zh ? 1 : 2) ? rank(q, data, on).filter((r) => r.score > 2.4).slice(0, 3) : [];
    live.replaceChildren(...list.map(({ e }) => { const b = el('button'); b.type = 'button'; b.tabIndex = -1; b.textContent = title(e, zh); b.addEventListener('click', () => send(title(e, zh))); return b; }));
    live.hidden = !list.length;
  };
  input.addEventListener('input', typed);
  input.addEventListener('keydown', (e) => {
    const all = [...live.children];
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && all.length) { e.preventDefault(); pick = (pick + (e.key === 'ArrowUp' ? -1 : 1) + all.length + (pick < 0 && e.key === 'ArrowUp' ? 1 : 0)) % all.length; all.forEach((b, i) => b.classList.toggle('on', i === pick)); }
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); if (e.isComposing) return; if (pick >= 0 && live.children[pick]) live.children[pick].click(); else send(input.value.trim() || ph.textContent); });
  input.addEventListener('blur', () => setTimeout(() => { live.hidden = true; }, 160));

  /* the hint in the empty field is a question you can send as it is; every few seconds another one */
  const hints = data.qa.filter((e) => !['who', 'bot', 'site', 'news'].includes(e.id)).map((e) => e.q);
  let hint = Math.floor(Math.random() * hints.length);
  ph.textContent = hints[hint];
  setInterval(() => {
    if (!box.open || document.hidden || form.classList.contains('full')) return;
    hint = (hint + 7) % hints.length;
    if (calm()) { ph.textContent = hints[hint]; return; }
    ph.animate({ opacity: [1, 0], transform: ['none', 'translateY(-9px)'] }, { duration: 200, easing: 'ease-in', fill: 'forwards' }).onfinish = () => { ph.textContent = hints[hint]; ph.animate({ opacity: [0, 1], transform: ['translateY(9px)', 'none'] }, { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }); };
  }, 5200);

  $('.ask-x').addEventListener('click', shut);
  $('.ask-new').addEventListener('click', () => { talk = []; on = here(); keep(); log.replaceChildren(); box.classList.remove('talks'); mid.scrollTo(0, 0); $('h2').focus({ preventScroll: true }); });
  box.addEventListener('cancel', (e) => { e.preventDefault(); if (input.value) { input.value = ''; typed(); } else shut(); });
  box.addEventListener('pointerdown', (e) => { if (e.target === box) { const r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) shut(); } });
  box.say = say;
  box.send = send;
  /* the talk goes on where it was when you come back from a project */
  try { (JSON.parse(sessionStorage.getItem('ask')) || []).forEach(([q, was]) => { say(q, answer(q, data, was), false); talk.push([q, was]); on = was; }); } catch (e) { /* nothing kept */ }
}
const here = () => (location.pathname.match(/^\/(project-[\w-]+)\//) || [])[1] || '';

export async function open({ from, first } = {}) {
  if (!data) data = await (await fetch(document.body.dataset.askData)).json();
  if (!box) { on = here(); build(); }
  if (box.open) return;
  if (here()) on = here();
  back = document.activeElement;
  const bar = innerWidth - document.documentElement.clientWidth;
  document.documentElement.classList.add('asking');
  document.body.style.paddingRight = bar ? `${bar}px` : '';
  document.dispatchEvent(new CustomEvent('ask', { detail: true }));          // the cover rests as long as the panel is open
  box.showModal();
  if (box.classList.contains('talks')) { const m = box.querySelector('.ask-mid'); m.scrollTop = m.scrollHeight; }
  (matchMedia('(hover: hover)').matches ? box.querySelector('input') : box.querySelector('h2')).focus({ preventScroll: true });
  if (!calm()) {
    const r = box.getBoundingClientRect(), f = from && from.getBoundingClientRect && from.getBoundingClientRect(), seen = f && f.width;
    const x = seen ? f.left + f.width / 2 - r.left : r.width / 2, y = seen ? f.top + f.height / 2 - r.top : r.height;
    box.style.transformOrigin = `${x}px ${y}px`;
    box.animate({ transform: ['scale(0.86)', 'none'], opacity: [0, 1] }, { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    box.animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease-out', pseudoElement: '::backdrop' });
  }
  if (first) box.send(first);
}
function shut() {
  if (shutting || !box.open) return;
  shutting = true;
  const done = () => {
    shutting = false;
    box.close();
    box.getAnimations({ subtree: false }).forEach((a) => a.cancel());
    document.documentElement.classList.remove('asking');
    document.body.style.paddingRight = '';
    document.dispatchEvent(new CustomEvent('ask', { detail: false }));
    if (location.hash === '#ask') history.replaceState(history.state, '', location.pathname + location.search);
    if (back && back.isConnected) back.focus({ preventScroll: true });
  };
  if (calm()) return done();
  box.animate({ opacity: [1, 0] }, { duration: 200, easing: 'ease-out', fill: 'forwards', pseudoElement: '::backdrop' });
  box.animate({ transform: ['none', 'scale(0.92)'], opacity: [1, 0] }, { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).onfinish = done;
}
