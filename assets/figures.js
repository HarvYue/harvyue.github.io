/* Figures that react: loaded only by the pages that have one (build/figures.py makes the markup). */
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const tone = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();
const given = (el) => JSON.parse($('script[type="application/json"]', el).textContent);
const resized = (el, f) => { let w = 0; new ResizeObserver(([e]) => { const n = Math.round(e.contentRect.width); if (n && n !== w) { w = n; requestAnimationFrame(() => f(n)); } }).observe(el); };

/* ---- a small label beside the pointer: "value|what it is" */
const tip = Object.assign(document.createElement('div'), { className: 'tip' });
tip.append(document.createElement('b'), document.createElement('span'));
tip.setAttribute('role', 'status');
document.body.append(tip);
const say = (el, x, y) => {
  if (!el) { tip.classList.remove('on'); return; }
  const [v, t] = el.dataset.tip.split('|');
  tip.firstChild.textContent = v; tip.lastChild.textContent = t || '';
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.transform = `translate(${clamp(x - w / 2, 8, innerWidth - w - 8)}px, ${y - h - 14 < 8 ? y + 18 : y - h - 14}px)`;
  tip.classList.add('on');
};
$$('[data-live="tips"], [data-tips], .bars ol, .box-sheet').forEach((box) => {
  box.addEventListener('pointermove', (e) => say(e.target.closest('[data-tip]'), e.clientX, e.clientY));
  box.addEventListener('pointerleave', () => say(null));
  box.addEventListener('focusin', (e) => { const el = e.target.closest('[data-tip]'); if (el && el.matches(':focus-visible')) { const r = el.getBoundingClientRect(); say(el, r.left + r.width / 2, r.top); } });
  box.addEventListener('focusout', () => say(null));
});
addEventListener('scroll', () => say(null), { passive: true });

/* ---- numbers are fetched when their figure comes near, once for all of them */
let told;
const more = (el) => (told ||= fetch(el.dataset.from).then((r) => r.json()));
const near = (el, f, margin = '500px') => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); f(); } }, { rootMargin: margin }); io.observe(el); };
const press = (keys, on) => keys.forEach((k) => k.setAttribute('aria-pressed', String(k === on)));
const views = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : n >= 1e4 ? `${Math.round(n / 1e3)} thousand` : n.toLocaleString('en-US'));

/* ---- walls of covers: which book is under the pointer */
$$('[data-live="walls"]').forEach((box) => near(box, () => more(box).then((d) => $$('.over-wall', box).forEach((wall) => {
  const list = d.picks[wall.dataset.who].flat(), name = document.createElement('i');
  wall.addEventListener('pointermove', (e) => {
    const r = wall.getBoundingClientRect(), n = +wall.dataset.cols, h = +wall.dataset.rows, c = clamp(Math.floor((e.clientX - r.left) / r.width * n), 0, n - 1), q = clamp(Math.floor((e.clientY - r.top) / r.height * h), 0, h - 1), b = list[q * n + c];
    name.dataset.tip = `${b[1]}|${b[3] ? 'Became a hit' : 'Not in the top 10%'}, ${views(b[2])} views`; say(name, e.clientX, e.clientY);
  });
  wall.addEventListener('pointerleave', () => say(null));
}))));

/* ---- one drawing that opens: every box and arrow has a place in each of four layouts, and moves there. A message travels along the arrows */
$$('[data-live="opens"]').forEach((box) => {
  const d = given(box), root = $('.nds', box), svg = $('.nd-a', root), dot = $('.run-dot', svg), steps = $$('[data-go]', box), says = $$('[data-say]', box), TIME = 720;
  const els = Object.fromEntries($$('[data-n]', root).map((e) => [e.dataset.n, e])), lines = Object.fromEntries($$('[data-a]', svg).map((g) => [g.dataset.a, g])), last = d.n[Object.keys(d.n)[0]].at.length - 1;
  const mix = (a, b, t) => a + (b - a) * t, layout = (i) => ({ g: d.aw[i], n: Object.fromEntries(Object.entries(d.n).map(([k, n]) => [k, [...n.at[i], n.o[i], n.fs[i]]])), a: Object.fromEntries(Object.entries(d.a).map(([k, a]) => [k, [a.o[i], ...a.p[i].flat()]])) });
  let at = d.start || 0, now = layout(at), seen = false, move = 0, trip = 0, pause = 0, turn = 0;

  const draw = () => {
    const [L, B, C] = d.tip.map((v) => v * now.g); svg.style.setProperty('--aw', now.g.toFixed(2));          // the head of an arrow goes with its line: its length, half its width, the notch in its back
    for (const [k, [x, y, w, h, o, fs]] of Object.entries(now.n)) {
      const e = els[k], st = e.style; st.left = `${x / d.w * 100}%`; st.top = `${y / d.h * 100}%`; st.width = `${w / d.w * 100}%`; st.height = `${h / d.h * 100}%`; st.opacity = o.toFixed(3); st.setProperty('--fs', fs.toFixed(2)); e.classList.toggle('nd-off', o < 0.02);
    }
    for (const [k, [o, ...p]] of Object.entries(now.a)) {
      const g = lines[k], n = p.length, dx = p[n - 2] - p[n - 4], dy = p[n - 1] - p[n - 3], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, X = p[n - 2], Y = p[n - 1], head = d.a[k].head, cut = head ? L - C - 0.3 : 0; g.setAttribute('opacity', o.toFixed(3)); if (o < 0.02) continue;
      let way = `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`; for (let i = 2; i < n - 2; i += 2) way += `L${p[i].toFixed(1)} ${p[i + 1].toFixed(1)}`;
      g.firstChild.setAttribute('d', `${way}L${(X - ux * cut).toFixed(1)} ${(Y - uy * cut).toFixed(1)}`);
      if (head) g.lastChild.setAttribute('d', `M${X.toFixed(1)} ${Y.toFixed(1)}L${(X - ux * L - uy * B).toFixed(1)} ${(Y - uy * L + ux * B).toFixed(1)}L${(X - ux * (L - C)).toFixed(1)} ${(Y - uy * (L - C)).toFixed(1)}L${(X - ux * L + uy * B).toFixed(1)} ${(Y - uy * L - ux * B).toFixed(1)}Z`);
    }
  };

  /* the message */
  const rest = () => { cancelAnimationFrame(trip); clearTimeout(pause); dot.setAttribute('hidden', ''); Object.values(els).forEach((e) => e.classList.remove('nd-lit')); };
  const words = (i) => { [['said', i], ['got', Math.min(i, 2)]].forEach(([k, j]) => $$('.nd-m', els[k]).forEach((m) => { m.hidden = +m.dataset.i !== j; })); };
  const run = () => {
    rest(); root.classList.toggle('nd-live', seen && !calm); if (calm || !seen) return;
    const ways = d.runs[at], way = ways[turn++ % ways.length]; let i = 0;
    const step = () => {
      const s = way[i++];
      if (!s || s === '.') { pause = setTimeout(run, 1500); return; }
      if (s[0] === '=') { words(+s[1]); step(); return; }
      const back = s[0] === '-', name = back ? s.slice(1) : s;
      if (els[name]) { els[name].classList.add('nd-lit'); const keep = way[i] && (way[i][0] === '-' || way[i] === '.') ? 1500 : 620; setTimeout(() => els[name].classList.remove('nd-lit'), keep); pause = setTimeout(step, 300); return; }
      const [o, ...p] = now.a[name]; if (o < 0.5) { step(); return; }
      const q = []; for (let k = 0; k < p.length; k += 2) q.push([p[k], p[k + 1]]); if (back) q.reverse();
      const part = q.slice(1).map((b, k) => Math.hypot(b[0] - q[k][0], b[1] - q[k][1])), all = part.reduce((a, b) => a + b, 0), long = clamp(all * 4.2, 240, 900); let t0 = 0;
      dot.innerHTML = `<circle r="${(now.g * 2.45).toFixed(1)}" fill="${d.a[name].c}" stroke="#fff" stroke-width="1.4"/>`; dot.removeAttribute('hidden');
      const go = (time) => {
        t0 ||= time; const u = clamp((time - t0) / long); let l = (u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2) * all, k = 0; while (k < part.length - 1 && l > part[k]) l -= part[k++]; const r = part[k] ? l / part[k] : 0;
        dot.setAttribute('transform', `translate(${mix(q[k][0], q[k + 1][0], r).toFixed(1)} ${mix(q[k][1], q[k + 1][1], r).toFixed(1)})`);
        if (u < 1) trip = requestAnimationFrame(go); else { dot.setAttribute('hidden', ''); step(); }
      };
      trip = requestAnimationFrame(go);
    };
    step();
  };

  /* from one layout to another, from wherever it is */
  const go = (to) => {
    to = clamp(to, 0, last); if (to === at) return;
    cancelAnimationFrame(move); rest(); turn = 0; const from = now, goal = layout(to), keys = Object.keys(goal.n); at = to; root.dataset.at = to; root.classList.remove('nd-still');
    steps.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === to)); b.classList.toggle('next', i === to + 1); }); says.forEach((p, i) => { p.hidden = i !== to; }); words(to === 0 ? 0 : to === 1 ? 2 : 3);
    Object.values(els).forEach((e) => { const k = +e.dataset.open, sign = els[`${e.dataset.n}-sign`]; if (!k) return; sign.classList.toggle('nd-open', k === to); sign.classList.toggle('nd-past', k < to); sign.classList.toggle('nd-call', k === to + 1); e.classList.toggle('nd-next', k === to + 1); e.setAttribute('aria-expanded', String(k <= to)); e.tabIndex = k <= to + 1 ? 0 : -1; });
    const pane = $('.board-s', box), part = goal.n[['api', 'loop', 'kb', 'docs'][to]], k = root.offsetWidth / d.w;          // on a phone the sheet moves so that the open part is in view
    if (pane.scrollWidth > pane.clientWidth + 4) pane.scrollTo({ left: to ? (part[0] + part[2] / 2) * k + 20 - pane.clientWidth / 2 : 0, behavior: calm ? 'auto' : 'smooth' });
    let t0 = 0; const end = () => { now = goal; draw(); root.classList.add('nd-still'); pause = setTimeout(run, 260); };
    if (calm) { end(); return; }
    const slow = (u) => 1 - (1 - u) ** 3.4;
    const tick = (time) => {
      t0 ||= time; const t = time - t0; if (t >= TIME + 120) { end(); return; }
      now = { g: mix(from.g, goal.g, slow(clamp(t / TIME))), n: Object.fromEntries(keys.map((k) => { const u = slow(clamp(t / TIME)), a = from.n[k], b = goal.n[k]; return [k, b.map((v, i) => (i === 4 ? mix(a[4], v, clamp(v > a[4] ? (t - TIME * 0.42) / (TIME * 0.5) : t / (TIME * 0.3))) : mix(a[i], v, u)))]; })),
        a: Object.fromEntries(Object.keys(goal.a).map((k) => { const u = slow(clamp(t / TIME)), a = from.a[k], b = goal.a[k]; return [k, b.map((v, i) => (i ? mix(a[i], v, u) : mix(a[0], v, clamp(v > a[0] ? (t - TIME * 0.6) / (TIME * 0.5) : t / (TIME * 0.25)))))]; })) };
      draw(); move = requestAnimationFrame(tick);
    };
    move = requestAnimationFrame(tick);
  };
  const press_ = (e) => { const k = +e.dataset.open; if (k === at) go(at - 1); else go(k > at ? at + 1 : k); };
  root.addEventListener('click', (e) => { if (e.target.closest('.nd-files') && at === last) return; const sign = e.target.closest('[data-for]'), el = sign ? els[sign.dataset.for] : e.target.closest('[data-open]'); if (el) press_(el); });
  root.addEventListener('keydown', (e) => { const el = e.target.closest('[data-open]'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); press_(el); } if (e.key === 'Escape' && at) { go(at - 1); } });
  steps.forEach((b) => b.addEventListener('click', () => go(+b.dataset.go))); $$('.nd-more', box).forEach((b) => b.addEventListener('click', () => { go(+b.dataset.to); const on = says[+b.dataset.to]; if (on) $('.nd-more', on).focus({ preventScroll: true }); }));
  root.dataset.at = at; root.classList.add('nd-still'); draw(); Object.values(els).forEach((e) => { const k = +e.dataset.open; if (k) { e.tabIndex = k <= at + 1 ? 0 : -1; e.setAttribute('aria-expanded', String(k <= at)); } });
  new IntersectionObserver(([e]) => { const on = e.isIntersecting; if (on === seen) return; seen = on; if (seen) run(); else { rest(); root.classList.remove('nd-live'); } }, { threshold: 0.35 }).observe(root);
});

/* ---- what the picks are worth: three assumptions, the money, both lists over the number of slots, and a table of other assumptions */
$$('[data-live="worth"]').forEach((box) => {
  const d = given(box), svg = $('.money-c', box), at = (list, k) => { let i = 0; while (i < d.k.length - 2 && d.k[i + 1] <= k) i++; const u = clamp((k - d.k[i]) / (d.k[i + 1] - d.k[i])); return list[i] + (list[i + 1] - list[i]) * u; };
  const put = (n, t) => { const e = $(`[data-o="${n}"]`, box); if (e) e.textContent = t; }, usd = (v) => `$${Math.round(v).toLocaleString('en-US')}`, small = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e5 ? `$${Math.round(v / 1e3)}k` : `$${(v / 1e3).toFixed(1)}k`), field = (n) => $(`[data-i="${n}"]`, box), value = (n) => +field(n).value, cells = $$('.money-t button', box);
  const make = (t, a, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); if (text !== undefined) e.textContent = text; svg.append(e); return e; };
  let W = 0, over = 0;
  const draw = () => {
    const k = value('k'), rate = value('l') / 100 * value('c'), m = at(d.m, k) * rate, r = at(d.r, k) * rate, more_ = at(d.m, k) - at(d.r, k);          // views are in thousands, revenue is per thousand
    put('k', String(k)); put('l', `${value('l')}%`); put('c', `$${value('c').toFixed(2)}`); put('le', `${value('l')}%`); put('ce', `$${value('c').toFixed(2)}`);
    put('vm', `${(at(d.m, k) / 1000).toFixed(1)}M`); put('vr', `${(at(d.r, k) / 1000).toFixed(1)}M`); put('gain', `+${usd(m - r)}`); put('m', usd(m)); put('r', usd(r));
    $('[data-b="m"]', box).style.transform = 'none'; $('[data-b="r"]', box).style.transform = `scaleX(${m ? (r / m).toFixed(4) : 0})`;
    const top_ = more_ * 0.4 * 8; cells.forEach((b) => { const v = more_ * b.dataset.l / 100 * b.dataset.c, u = clamp(Math.log(v / (more_ * 0.05)) / Math.log(top_ / (more_ * 0.05))); b.textContent = `+${small(v)}`; b.style.setProperty('--u', u.toFixed(3)); b.setAttribute('aria-pressed', String(+b.dataset.l === value('l') && +b.dataset.c === value('c'))); });
    if (!W) return;
    const H = 196, L = 44, R = 12, T = 26, B = 24, end = 500, X = (q) => L + q / end * (W - L - R), list = d.k.filter((q) => q <= end), peak = at(d.m, end) * rate;
    const raw = peak / 3.2, ten = 10 ** Math.floor(Math.log10(raw)), tick = [1, 2, 2.5, 5, 10].map((x) => x * ten).find((x) => x >= raw), top = Math.max(tick * Math.ceil(peak / tick), peak * 1.06), Y = (v) => T + (1 - v / top) * (H - T - B);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = `${H}px`; svg.replaceChildren();
    for (let v = 0; v <= top + 1; v += tick) { make('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'grid-l' }); make('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, v >= 1000 ? `$${+(v / 1000).toFixed(1)}k` : `$${v}`); }
    for (let q = 0; q <= end; q += 100) make('text', { x: X(q), y: H - 5, 'text-anchor': q === end ? 'end' : 'middle' }, String(q));
    const way = (l) => list.map((q) => [X(q), Y(at(l, q) * rate)]), M = way(d.m), Q = way(d.r), path = (p) => p.map((c, i) => `${i ? 'L' : 'M'}${c[0].toFixed(1)} ${c[1].toFixed(1)}`).join('');
    make('path', { d: `${path(M)}${path([...Q].reverse()).replace('M', 'L')}Z`, class: 'gain-a' }); make('path', { d: path(Q), class: 'rule-l' }); make('path', { d: path(M), class: 'model-l' });
    const q = over || k, x = X(q), y1 = Y(at(d.m, q) * rate), y2 = Y(at(d.r, q) * rate), left = x > W * 0.6;
    make('line', { x1: x, x2: x, y1: T - 12, y2: Y(0), class: 'hair' }); make('line', { x1: x, x2: x, y1, y2, class: 'span' }); make('circle', { cx: x, cy: y2, r: 4, class: 'dot r' }); make('circle', { cx: x, cy: y1, r: 5.5, class: 'dot m' });
    make('text', { x: x + (left ? -10 : 10), y: T - 8, 'text-anchor': left ? 'end' : 'start', class: 'read' }, `+${usd((at(d.m, q) - at(d.r, q)) * rate)} with ${q} slots`);
  };
  const shine = (i) => i.style.setProperty('--p', `${(i.value - i.min) / (i.max - i.min) * 100}%`), set = (n, v) => { const i = field(n); i.value = v; shine(i); };
  $$('input', box).forEach((i) => { shine(i); i.addEventListener('input', () => { shine(i); draw(); }); });
  cells.forEach((b) => b.addEventListener('click', () => { [['l', b.dataset.l], ['c', b.dataset.c]].forEach(([n, v]) => { const i = field(n); i.value = v; shine(i); }); draw(); }));
  const spot = (e) => { const r = svg.getBoundingClientRect(); return clamp(Math.round((e.clientX - r.left - 44) / (r.width - 56) * 50) * 10, 10, 500); };
  svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { over = spot(e); draw(); } });
  svg.addEventListener('pointerleave', () => { over = 0; draw(); });
  svg.addEventListener('click', (e) => { set('k', spot(e)); draw(); });
  resized(svg.parentElement, (w) => { W = w; draw(); });
});

/* ---- 65 devices: a photo and its line through the four dimensions belong together (draw_exilo_map.py) */
$$('[data-live="devices"]').forEach((box) => {
  const root = $('.dm', box), table = $('.dm-gs', box), svg = $('.dm-c svg', box), name = $('.dm-name', box), say = $('.dm-say', box), still = say.innerHTML;
  const photos = $$('.dm-d', box), heads = $$('.dm-n', box), X = svg.dataset.x.split(',').map(Number), W = svg.viewBox.baseVal.width, H = svg.viewBox.baseVal.height, lines = [];
  $$('.dm-line', svg).forEach((g) => { lines[+g.dataset.d] = { g, y: g.dataset.y.split(',').map(Number) }; });
  let now = '', moved = null, touch = false;
  const rest = () => {
    if (!now) return; now = ''; root.classList.remove('on', 'one'); root.classList.add('rest'); $$('.hit', root).forEach((e) => e.classList.remove('hit')); name.hidden = true; say.innerHTML = still;
    if (moved) { moved.g.parentNode.insertBefore(moved.g, moved.next); moved = null; }
  };
  const light = (key, ids, title, more) => {
    rest(); now = key; root.classList.remove('rest'); root.classList.add('on'); root.classList.toggle('one', ids.length === 1);
    ids.forEach((i) => { photos[i].classList.add('hit'); if (lines[i]) lines[i].g.classList.add('hit'); });
    const b = document.createElement('b'), i = document.createElement('i'); b.textContent = title; i.textContent = ` · ${more}`; say.replaceChildren(b, i);
  };
  const one = (i) => {
    if (now === `d${i}`) return; const p = photos[i], l = lines[i]; light(`d${i}`, [i], p.dataset.t, p.getAttribute('aria-label').slice(p.dataset.t.length + 2).replace(', ', ' · ') + (l ? '' : ' · not rated')); if (!l) return;
    moved = { g: l.g, next: l.g.nextSibling }; l.g.parentNode.append(l.g);          // above all others
    /* its name to the right of a mark, above where the line goes down from there, below where it goes up: so it never lies on the line */
    const falls = (k) => l.y[k + 1] >= l.y[k], k = [1, 0, 2].find((q) => l.y[q + 1] !== undefined && (falls(q) ? l.y[q] > 30 : l.y[q] < H - 30)) ?? 0;
    const u = svg.getBoundingClientRect().width / W;
    name.textContent = p.dataset.t; name.hidden = false; name.style.transform = `translate(${((X[k] + 8) * u).toFixed(1)}px, ${(l.y[k] * u).toFixed(1)}px) translateY(${falls(k) ? 'calc(-100% - 5px)' : '5px'})`;
  };
  const group = (h) => { const g = h.dataset.g; if (now === `g${g}`) return; light(`g${g}`, photos.map((p, i) => (p.closest('.dm-g').contains(h) ? i : -1)).filter((i) => i >= 0), h.dataset.t, `${h.dataset.k} devices`); h.classList.add('hit'); };
  const show = (e) => { const p = e.target.closest('.dm-d'), h = e.target.closest('.dm-n'); if (p) one(+p.dataset.d); else if (h) group(h); };
  /* the line nearest to the pointer. Between two axes a line runs as a soft step: the same step for all */
  const near_ = (e) => {
    const r = svg.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width * W, X[0], X[3]), y = (e.clientY - r.top) / r.height * H, k = x >= X[2] ? 2 : x >= X[1] ? 1 : 0, u = (x - X[k]) / (X[k + 1] - X[k]);
    let t = u, best = -1, far = 13; for (let n = 0; n < 5; n++) t -= (1.5 * t - 1.5 * t * t + t ** 3 - u) / (1.5 - 3 * t + 3 * t * t); const s = t * t * (3 - 2 * t);
    lines.forEach((l, i) => { if (l.y[k + 1] === undefined) return; const d = Math.abs(l.y[k] + (l.y[k + 1] - l.y[k]) * s - y); if (d < far) { far = d; best = i; } });
    return best;
  };
  box.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; }, true);
  table.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') show(e); }); table.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') rest(); });
  svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { const i = near_(e); if (i < 0) rest(); else one(i); } }); svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') rest(); });
  /* a finger: a tap lights, the same tap again or one beside it goes back to rest */
  table.addEventListener('click', (e) => { if (!touch) return; const was = now; show(e); if (was && was === now) rest(); });
  svg.addEventListener('click', (e) => { if (!touch) return; const was = now, i = near_(e); if (i < 0) rest(); else { one(i); if (was === now) rest(); } });
  document.addEventListener('pointerdown', (e) => { if (now && !box.contains(e.target)) rest(); });
  /* keys: one stop for each head and one for the photos, the arrows go from photo to photo */
  root.addEventListener('focusin', (e) => { if (!e.target.matches(':focus-visible')) return; const p = e.target.closest('.dm-d'); if (p) photos.forEach((q) => { q.tabIndex = q === p ? 0 : -1; }); show(e); });
  root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget)) rest(); });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') rest(); const p = e.target.closest('.dm-d'), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!p || !d) return; e.preventDefault();
    const mid = (q) => { const r = q.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = mid(p); let to = null, far = 1e9;
    photos.forEach((q) => { const [a, b] = mid(q), along = (a - x) * d[0] + (b - y) * d[1], off = Math.abs((a - x) * d[1]) + Math.abs((b - y) * d[0]); if (along > 4 && along + off * 4 < far) { far = along + off * 4; to = q; } }); if (to) to.focus();
  });
});
