/* hongyuyue.com. Motion and small tools for every page.
   Without this file, or with reduced motion, everything is simply there.
   Three rules keep it smooth: positions are measured once and not while scrolling, only transform and opacity are changed, and
   whatever is out of view or at rest does no work at all. */
(function () {
  'use strict';
  const doc = document, root = doc.documentElement;
  const $ = (s, el = doc) => el.querySelector(s), $$ = (s, el = doc) => [...el.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const thrifty = !!(navigator.connection && navigator.connection.saveData);
  /* phones and tablets (.by-hand, set in the head of each page) get nothing that is worked out picture by picture: the ground is a small film, the clasp a
     picture, and the clips come in a smaller size */
  const hand = root.classList.contains('by-hand'), lean = (el, name) => (hand && el.dataset[`${name}S`]) || el.dataset[name];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const make = (html) => { const t = doc.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  const later = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 300);
  /* a page that is being made ready in advance waits with everything costly until it is really opened */
  const opened = (f) => { if (doc.prerendering) doc.addEventListener('prerenderingchange', () => f(), { once: true }); else f(); };
  /* only in the preview on this computer: a page kept from before the last build is loaded again, so that old words never meet a new look */
  if (root.classList.contains('is-local')) {
    const mine = location.pathname, fresh = () => fetch(mine, { method: 'HEAD', cache: 'no-store' }).then((r) => { const t = Date.parse(r.headers.get('last-modified')); if (r.ok && t > Date.parse(doc.lastModified) + 1500) location.reload(); }).catch(() => {});
    addEventListener('pageshow', () => opened(() => setTimeout(fresh, 900)));          // not in the middle of a transition
    doc.addEventListener('visibilitychange', () => { if (!doc.hidden) fresh(); });
  }

  /* a page that is opened at one of its parts is there before its first picture; from then on it scrolls softly again */
  if (root.classList.contains('at-once')) {
    const went = (performance.getEntriesByType('navigation')[0] || {}).type, aim = doc.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (aim && went !== 'back_forward' && went !== 'reload') aim.scrollIntoView();
    addEventListener('load', () => setTimeout(() => root.classList.remove('at-once'), 200));
  }

  /* ---------------------------------------------------------------- everything that follows the scroll, once per frame */
  const tied = [], sized = [];
  let due = 0, lastY = -1;
  const run = () => { due = 0; const y = scrollY; tied.forEach((f) => f(y, y - (lastY < 0 ? y : lastY))); lastY = y; };
  const ask = () => { if (!due) due = requestAnimationFrame(run); };
  const measure = () => { const y = scrollY; sized.forEach((f) => f(y)); ask(); };
  const topOf = (el, y) => el.getBoundingClientRect().top + y;
  addEventListener('scroll', ask, { passive: true });
  let soon = 0;
  const remeasure = () => { clearTimeout(soon); soon = setTimeout(measure, 80); };
  addEventListener('resize', remeasure);
  addEventListener('load', measure);
  if (window.ResizeObserver) new ResizeObserver(remeasure).observe(doc.body);

  /* ------------------------------------------------------------------------------------------------ things that rise
     What lies below the window waits a little lower and rises when the page comes down to it, neighbours one after another. */
  const rise = (all) => {
    if (calm || !('IntersectionObserver' in window)) return;
    const seen = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.remove('wait'); seen.unobserve(e.target); } }), { rootMargin: '999999px 0px -7% 0px' });
    const low = all.map((el) => [el, el.getBoundingClientRect().top]).filter(([, t]) => t >= innerHeight * 0.92);
    low.forEach(([el, t]) => {
      const row = low.filter(([o, u]) => o.parentElement === el.parentElement && Math.abs(u - t) < 4), turn = row.findIndex(([o]) => o === el);
      if (turn > 0) el.style.setProperty('--turn', turn);
      el.classList.add('rise', 'wait');
    });
    requestAnimationFrame(() => low.forEach(([el]) => seen.observe(el)));
  };
  rise($$('[data-up], h2.words'));

  /* ------------------------------------------------------------------------------------------------- bar at the top */
  const bar = $('.bar'), site = $('.site', bar), local = $('.local', bar), work = $('#work'), toc = $('.toc');
  const turnBar = (on) => { if (bar.classList.contains('on-page') === on) return; bar.classList.toggle('on-page', on); site.inert = on; local.inert = !on; };
  let away = 0, workTop = 0, workEnd = 0, listTop = 1e9;
  sized.push((y) => { if (toc) listTop = topOf(toc.parentElement, y); if (work) { workTop = topOf(work, y); workEnd = workTop + work.offsetHeight; } });
  tied.push((y, d) => {
    bar.classList.toggle('glass', y > (doc.body.classList.contains('p-home') ? innerHeight * 0.5 : 6));
    if (local && work) turnBar(workTop - y < innerHeight * 0.4 && workEnd - y > innerHeight * 0.3);
    if (toc && innerWidth <= 960) {          // on a phone the bar makes room while you read down
      away = d * away < 0 ? d : away + d;
      if (away > 24 && y > listTop) root.classList.add('bar-gone'); else if (away < -24 || y < listTop - 70) root.classList.remove('bar-gone');
      bar.classList.toggle('gone', root.classList.contains('bar-gone'));
    }
  });

  /* ------------------------------------------------------------------------------------------------ homepage: the works
     The row you are at is marked and its line fills. The tabs jump to the first work of a category; the year rolls along. */
  const stops = $$('.stop');
  if (stops.length) {
    const tabs = $('.tabs', local), links = $$('a', tabs), line = $('.tab-line', tabs), segs = stops.map((s) => $('.seg b', s)), year = $('.year', local), reel = $('.year-reel > span', local), years = year.dataset.years.split(' ');
    let tops = [], from = [], long = [], at = -2, had = [];
    sized.push((y) => { tops = stops.map((s) => topOf(s, y)); segs.forEach((b, i) => { const r = b.parentElement.getBoundingClientRect(); from[i] = r.top + y; long[i] = Math.max(1, r.height); }); had = []; at = -2; });
    const mark = () => {
      const a = links.find((l) => l.classList.contains('on'));
      if (!a) return;
      line.style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth / 100})`;
      if (tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({ left: a.offsetLeft - (tabs.clientWidth - a.offsetWidth) / 2, behavior: 'smooth' });
    };
    tied.push((y) => {
      const head = y + innerHeight * 0.52;
      let i = -1;
      tops.forEach((t, k) => { if (t < head) i = k; });
      segs.forEach((b, k) => { const v = clamp((head - from[k]) / long[k]); if (had[k] !== v) { had[k] = v; b.style.setProperty('--v', v.toFixed(4)); } });
      if (i === at) return;
      at = i;
      const now = i >= 0 ? stops[i].dataset : {};
      stops.forEach((s, k) => { s.classList.toggle('on', k === i); s.classList.toggle('past', k < i); s.classList.toggle('now-year', s.dataset.year === now.year); });
      links.forEach((a) => { const on = a.dataset.tab === now.cat; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      reel.style.transform = `translateY(${-22 * Math.max(0, years.indexOf(now.year))}px)`;
      mark();
    });
    if (doc.fonts) doc.fonts.ready.then(mark);
  }

  /* ---------------------------------------------------------------------------------------------- pictures that come alive
     Under the pointer a work shows its clip; on a touch screen the one in the middle does. One at a time, loaded only when
     it is wanted, and never while the page is still flying past. */
  const clips = $$('[data-clip]');
  if (clips.length && !calm) {
    let want = null, live = null, wait = 0, flew = 0;          // want: the work the pointer is on. live: the one whose clip runs
    tied.push((y, d) => { if (Math.abs(d) > 3) flew = performance.now(); });
    const show = (m) => {
      const v = m.clip;
      m.classList.add('plays');
      if (m.run) m.run.forEach((a) => a.cancel());
      m.run = m.bars.map((b, i) => b.animate([{ transform: `translateX(${i ? 100 : -100}%)` }, { transform: 'none' }], { duration: v.duration * 1000, iterations: Infinity }));
      m.run.forEach((a) => { a.currentTime = v.currentTime * 1000; });
    };
    const build = (m, load) => {
      if (m.clip) return m.clip;
      const v = Object.assign(doc.createElement('video'), { muted: true, loop: true, playsInline: true, preload: load, className: 'clip', disablePictureInPicture: true, disableRemotePlayback: true, src: lean(m, 'clip') });
      v.setAttribute('aria-hidden', 'true');
      v.tabIndex = -1;
      const line = make('<span class="clip-bar"><b><i></i></b></span>');
      m.bars = [line.firstChild, line.firstChild.firstChild];
      v.addEventListener('playing', () => { if (live === m) show(m); });
      m.append(v, line);
      return (m.clip = v);
    };
    const stop = () => {
      const m = live;
      if (!m) return;
      live = null;
      m.classList.remove('plays');
      setTimeout(() => { if (live !== m) { m.clip.pause(); m.clip.currentTime = 0; if (m.run) m.run.forEach((a) => a.cancel()); } }, 340);
    };
    const go = () => {
      wait = 0;
      if (!want || live === want) return;
      if (performance.now() - flew < 140) { wait = setTimeout(go, 90); return; }
      stop();
      const m = (live = want), v = build(m, 'auto');
      if (!v.paused && v.readyState > 2) show(m);          // back before it had stopped: it runs on and does not say so again
      v.play().catch(() => { if (live === m && v.paused) live = null; });
    };
    const over = (m) => { want = m; if (live !== m && !wait) wait = setTimeout(go, 60); };
    const off = (m) => { if (want !== m) return; want = null; clearTimeout(wait); wait = 0; stop(); };
    if (mouse) {
      clips.forEach((m) => {
        const a = m.closest('a');
        a.addEventListener('pointerenter', () => over(m));
        a.addEventListener('pointermove', () => { if (live !== m) over(m); });          // whatever happened before: on the card means it runs
        a.addEventListener('pointerleave', () => off(m));
        a.addEventListener('focus', () => { if (a.matches(':focus-visible')) over(m); });
        a.addEventListener('blur', () => { if (!a.matches(':hover')) off(m); });
      });
      /* the head of the clip is fetched once its row is near, so that it starts at once */
      if (!thrifty) { const near = new IntersectionObserver((all) => all.forEach((e) => { if (e.isIntersecting) { near.unobserve(e.target); opened(() => later(() => build(e.target, 'metadata'))); } }), { rootMargin: '0px 0px 30% 0px' }); clips.forEach((m) => near.observe(m)); }
    } else if (!thrifty) {
      const io = new IntersectionObserver((all) => all.forEach((e) => { if (e.isIntersecting) over(e.target); else off(e.target); }), { rootMargin: '-38% 0px -38% 0px' });
      clips.forEach((m) => io.observe(m));
    }
    const again = () => { const m = mouse ? clips.find((c) => c.closest('a').matches(':hover')) : want; if (m) over(m); };
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) stop(); else again(); });
    addEventListener('pageshow', (e) => { if (e.persisted) again(); });
  }

  /* ------------------------------------------------------------------------------------- inner pages: the list on the left
     Its line fills as you read, and the section you are in is marked. On a phone it is a bar that opens. */
  if (toc) {
    const parts = $$('.part'), links = $$('ol a', toc), fill = $('.toc-line b', toc), now = $('.toc-now', toc), num = $('i', now), name = $('.toc-t', now), rail = $('.toc-line', toc);
    let tops = [], end = 1, spots = [], tall = 1, at = -1;
    sized.push((y) => {
      tops = parts.map((p) => topOf(p, y));
      end = tops[parts.length - 1] + parts[parts.length - 1].offsetHeight;
      const r = rail.getBoundingClientRect();
      tall = Math.max(1, r.height);
      spots = links.map((a) => { const b = a.getBoundingClientRect(); return b.top + b.height / 2 - r.top; });
    });
    tied.push((y) => {
      const line = y + Math.min(innerHeight * 0.36, 340), last = parts.length - 1;
      let i = 0;
      tops.forEach((t, k) => { if (t <= line) i = k; });
      if (y + innerHeight >= root.scrollHeight - 4) i = last;
      const next = i < last ? tops[i + 1] : Math.max(tops[last] + 1, end - innerHeight * 0.5), part = clamp((line - tops[i]) / Math.max(1, next - tops[i]));
      const a = i ? spots[i] : 0, b = i < last ? spots[i + 1] : tall, v = line < tops[0] ? 0 : clamp((a + (b - a) * part) / tall);
      fill.style.setProperty('--v', v.toFixed(4));
      if (i === at) return;
      at = i;
      links.forEach((l, k) => { l.classList.toggle('on', k === i); if (k === i) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
      num.textContent = String(i + 1).padStart(2, '0');
      name.textContent = $('span', links[i]).textContent;
    });
    const show = (on) => { toc.classList.toggle('shown', on); now.setAttribute('aria-expanded', String(on)); };
    now.addEventListener('click', () => show(!toc.classList.contains('shown')));
    links.forEach((a) => a.addEventListener('click', () => show(false)));
    doc.addEventListener('click', (e) => { if (!toc.contains(e.target)) show(false); });
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && toc.classList.contains('shown')) { show(false); now.focus(); } });
  }

  /* ---------------------------------------------------------------------------------------------------- light and dark */
  let hills = null;
  const lamp = $('.theme');
  if (lamp) lamp.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const set = () => { root.dataset.theme = next; try { localStorage.setItem('theme', next); } catch (e) { /* private window */ } if (hills) hills.theme(); doc.dispatchEvent(new Event('theme')); };
    if (calm || !doc.startViewTransition) return set();
    const b = lamp.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('theming');
    const t = doc.startViewTransition(set);
    t.ready.then(() => root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 640, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    t.finished.finally(() => root.classList.remove('theming'));
  });

  /* ------------------------------------------------------------------------------------ the hills on the cover (cover.js) */
  const ground = $('.ground'), open = $('.open');
  if (ground && !hand) opened(() => {
    const words = () => { const c = ground.getBoundingClientRect(), t = $('.open-text', open), f = t.firstElementChild.getBoundingClientRect(), l = t.lastElementChild.getBoundingClientRect(); return [-0.3, (f.top - c.top) / c.height, (Math.min(l.right, f.left + 620) - c.left) / c.width, (l.bottom - c.top) / c.height]; };
    const go = () => import(ground.dataset.src).then((m) => m.cover(ground, { base: ground.dataset.base, words, dark: () => root.dataset.theme === 'dark', still: calm }))
      .then((h) => { if (h) { hills = h; ground.classList.add('on'); } }).catch(() => { /* the still ground stays */ });
    requestAnimationFrame(() => setTimeout(go, 0));
  });
  /* by hand: the picture is there from the start (site.css), the film of the same ground follows when everything else has come. A phone that saves its battery shows the picture */
  if (ground && hand && !calm && !thrifty) {
    const film = Object.assign(doc.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'none', className: 'ground', disablePictureInPicture: true, disableRemotePlayback: true });
    film.setAttribute('aria-hidden', 'true'); film.tabIndex = -1;
    let near = true, held = false, name = '';
    const go = () => {
      const now = `${ground.dataset.film}${innerWidth > 860 ? 'tablet' : 'phone'}${root.dataset.theme === 'dark' ? '-dark' : ''}.mp4`;
      if (now !== name) { name = now; film.classList.remove('on'); film.src = now; }
      if (near && !held && !doc.hidden) film.play().catch(() => {}); else film.pause();
    };
    film.addEventListener('playing', () => film.classList.add('on'));
    opened(() => { const start = () => later(() => { ground.replaceWith(film); new IntersectionObserver(([e]) => { near = e.isIntersecting; go(); }).observe(film); doc.addEventListener('visibilitychange', go); }); if (doc.readyState === 'complete') start(); else addEventListener('load', start, { once: true }); });
    hills = { hold: (on) => { held = on; go(); }, theme: go };
  }
  doc.addEventListener('ask', (e) => { if (hills) hills.hold(e.detail); });

  /* --------------------------------------------------------------------------------------------------------- the badge
     It falls into place on its strap, leans toward the pointer and turns over when you drag it or press its button. All of it
     moves on springs, and what the plastic reflects follows (badge.js). At rest nothing is drawn. */
  const tag = $('.tag');
  let badge = null;          // what About, opened in place, may ask of it
  if (tag) {
    const swing = $('.tag-swing', tag), hang = $('.tag-hang', tag), card = $('.tag-card', tag), strap = $('canvas.clasp', tag), front = $('.front', card), back = $('.back', card), skin = $('.skin', card);
    const fresh = !root.classList.contains('no-intro') && !calm;
    const turnY = { x: 0, v: 0, to: 0 }, tiltX = { x: 0, v: 0, to: 0 }, tiltY = { x: 0, v: 0, to: 0 }, sway = { x: fresh ? 6 : 0, v: 0, to: 0 }, lag = { x: 0, v: 0, to: 0 }, fall = { x: fresh ? -1 : 0, v: 0, to: 0 };
    const all = [turnY, tiltX, tiltY, sway, lag, fall];
    const spring = (s, k, c, dt) => { s.v += ((s.to - s.x) * k - s.v * c) * dt; s.x += s.v * dt; };
    let hold = null, side = -1, follow = null, frame = 0, last = 0, seen = true, touched = false, over = false, shine = null, metal = null, tall = 0, edge = 0, up = 0;
    const upSide = () => (Math.cos(turnY.to * Math.PI / 180) >= 0 ? 0 : 1);
    let flip = 0, then = null;          // flip: the clasp does not notice when both sides change places. then: what waits until the turn has come round

    const paint = () => {
      const y = turnY.x + tiltY.x, f = Math.cos(y * Math.PI / 180) >= 0 ? 0 : 1;
      const down = fall.x * 1.18 * (tall || 900), move = `translate3d(0, ${down.toFixed(2)}px, 0) rotateZ(${sway.x.toFixed(3)}deg)`;
      swing.style.transform = move;
      hang.style.transform = `rotateZ(${lag.x.toFixed(3)}deg)`;
      card.style.transform = `rotateX(${tiltX.x.toFixed(2)}deg) rotateY(${y.toFixed(2)}deg)`;
      if (f !== side) {
        side = f; tag.dataset.side = f ? 'back' : 'front';
        if (follow) requestAnimationFrame(follow);          // the keyboard goes along once that side can be seen
        follow = null;
      }
      if (shine) shine.draw(tiltX.x, y, f);
      if (metal) { strap.style.transform = move; metal.draw(tiltX.x, y + flip, lag.x, down, edge, up); }
    };
    const sides = () => { const s = upSide(); front.inert = s === 1; back.inert = s === 0; };

    const step = (now) => {
      frame = 0;
      let dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      if (over) return;
      for (; dt > 0; dt -= 1 / 240) {
        const h = Math.min(dt, 1 / 240);
        spring(fall, 62, 9.5, h); spring(sway, 34, 2.6, h); spring(tiltX, 90, 15, h); spring(tiltY, 90, 15, h);
        if (!hand) { lag.to = clamp(sway.v * -0.075, -7, 7); spring(lag, 74, 7.5, h); }          // the badge comes after its strap. The picture of the clasp cannot bend
        if (!hold || !hold.moved) spring(turnY, 58, 9.2, h);
      }
      paint();
      if (then && round()) { const f = then; then = null; f(); }
      if (me.on) go();
      if (!all.every((s) => Math.abs(s.to - s.x) < 0.004 && Math.abs(s.v) < 0.012) && seen && !doc.hidden) wake();
    };
    const wake = () => { if (!frame && !over) { if (performance.now() - last > 120) last = performance.now() - 16; frame = requestAnimationFrame(step); } };
    const turn = (by) => {
      touched = true;
      turnY.to = Math.round(turnY.to / 180) * 180 + by;
      if (calm) { turnY.x = turnY.to; turnY.v = 0; } else sway.v += by > 0 ? 15 : -15;
      sides();
      wake();
    };
    $$('[data-turn]', tag).forEach((b) => b.addEventListener('click', () => {
      const to = b.closest('.front') ? 180 : -180;
      follow = () => $('[data-turn]', to > 0 ? back : front).focus({ preventScroll: true });
      turn(to);
    }));

    /* on About both sides are alike, a photo and the name (.is-me). The side that is away gets the photo of the section you come to, then the badge turns over:
       once for every change, down the page one way, up the other. Who rushes past several sections gets one turn, straight to the right photo */
    const faces = [front, back], pics = [{}, {}];
    const me = { on: !!tag.dataset.photos, list: JSON.parse(tag.dataset.photos || '[]'), has: tag.dataset.photos ? [0, 0] : [-1, -1], ask: [0, 0], n: 0, want: 0, done: 0, busy: false, sticks: false, marks: [], tall: 1, end: 1e9, pace: 0, at: 0, rest: 0 };
    const round = () => !(hold && hold.moved) && Math.abs(turnY.to - turnY.x) < 42;          // the other side is away: nobody sees what happens to it
    const when = (f) => { if (round()) f(); else { then = f; wake(); } };
    const load = (k, s = 0) => { const im = pics[s][k] || (pics[s][k] = Object.assign(new Image(), { alt: '', decoding: 'sync', fetchPriority: 'high', src: me.list[k][1] })); return im.decode().then(() => im, () => im); };
    /* side s shows photo k. Resolves once it is there, ready to be drawn; false when it does not come, then the one before stays */
    const dress = (s, k, soft) => {
      const n = ++me.ask[s];
      return load(k, s).then((im) => {
        if (!im.naturalWidth) { delete pics[s][k]; return false; }
        if (n !== me.ask[s]) return true;
        const box = $('.face-me .face-photo', faces[s]), old = box.lastElementChild;
        me.has[s] = k; faces[s].classList.add('is-me');
        if (soft && old && old !== im) { box.append(im); im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease' }).finished.then(() => { if (im.parentNode === box) box.replaceChildren(im); }, () => {}); } else box.replaceChildren(im);
        return true;
      });
    };
    const go = () => {
      if (me.busy || me.want === me.done || me.pace > 0.9 || !round()) return;
      const k = me.want, s = 1 - upSide(), way = k > me.done ? 180 : -180, n = me.n;
      if (calm) { me.done = k; dress(1 - s, k, true); return; }
      if (me.has[1 - s] === k) { me.done = k; return; }          // somebody has turned it over by hand, and it is up already
      me.busy = true;
      dress(s, k).then((there) => {
        if (n !== me.n) return;
        me.busy = false;
        if (!there) me.done = k; else if (k === me.want && round() && upSide() !== s) { me.done = k; turn(way); } else { wake(); go(); }
      });
    };
    /* which section you are at: the last one whose heading has come up to 40 % of the window (at the middle a short section would lose its photo while you still
       read it). On the way back it holds on a little longer */
    const look = (y) => {
      const last = me.list.length - 1, line = y + me.tall * 0.4;
      let k = me.want;
      if (!me.sticks) return 0;
      while (k < last && me.marks[k + 1] <= line) k += 1;
      while (k > 0 && me.marks[k] > line + me.tall * 0.05) k -= 1;
      return y + me.tall > me.end - 4 && me.marks[last] < me.end ? last : k;
    };
    sized.push((y) => {
      if (!me.on) return;
      me.tall = innerHeight; me.end = root.scrollHeight; me.sticks = getComputedStyle(tag).position === 'sticky';          // on a phone it stays at the top, with the first photo
      me.marks = me.list.map(([id]) => { const part = id && doc.getElementById(id), h = part && $('h2', part); return h ? topOf(part, y) + h.offsetTop - part.offsetTop : id ? 1e9 : 0; });
    });
    tied.push((y, d) => {
      if (!me.on) return;
      const now = performance.now();
      me.pace += (Math.abs(d) / clamp(now - me.at, 8, 60) - me.pace) * 0.5; me.at = now;          // px in a thousandth of a second
      me.want = look(y);
      if (me.want === me.done) return;
      clearTimeout(me.rest); me.rest = setTimeout(() => { me.pace = 0; go(); }, 110);
      go();
    });
    badge = {
      /* page: the one of About, just fetched. Its photos do not come before they are wanted */
      take: (page) => { const from = $('.tag', page); me.list = JSON.parse(from.dataset.photos); $$('.face-me', from).forEach((el, i) => { const mine = el.cloneNode(true); $$('.face-photo img', mine).forEach((im) => im.remove()); faces[i].append(doc.importNode(mine, true)); }); },
      near: () => { if (me.list.length) load(0, 1 - upSide()); },
      about: (on) => {
        const n = ++me.n, mine = (f) => (x) => { if (n === me.n) f(x); };
        me.on = on; me.want = me.done = 0; me.pace = 0; me.busy = on; clearTimeout(me.rest);
        if (calm) {
          turnY.x = turnY.to = turnY.v = 0; sides(); paint();
          if (on) { me.busy = false; dress(0, 0).then(() => { $('.face-me', front).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease' }); dress(1, 1); }); } else { me.ask[0] += 1; me.ask[1] += 1; faces.forEach((f) => f.classList.remove('is-me')); }
          return;
        }
        if (on) {
          when(mine(() => {
            const s = 1 - upSide();
            dress(s, 0).then(mine((there) => when(mine(() => {
              me.busy = false; if (!there) return;
              if (upSide() !== s) turn(180);
              then = mine(() => {          // the news is away now, and nobody can turn it back up
                const t = 1 - upSide();
                if (!me.busy) dress(t, 0).then(mine(() => { if (!me.busy && round() && upSide() !== t) dress(t, 1); }));
                later(() => me.list.forEach((_, k) => load(k, k % 2)));
              });
            }))));
          }));
          return;
        }
        const home = mine(() => { front.classList.remove('is-me'); measure(); if (upSide()) turn(-180); then = mine(() => back.classList.remove('is-me')); });
        when(mine(() => {
          me.ask[0] += 1; me.ask[1] += 1;
          if (upSide() || !front.classList.contains('is-me')) { home(); return; }
          /* the news belongs to the front, and the front is up: both sides change places without anybody seeing it, then it can turn */
          dress(1, me.has[0]).then(mine(() => when(mine(() => { if (!upSide()) { turnY.x += 180; turnY.to += 180; flip ^= 180; sides(); paint(); } home(); }))));
        }));
      },
    };
    if (me.on) {          // About, opened by itself: the other photos come when everything else is there
      faces.forEach((f, s) => { pics[s][0] = $('.face-me .face-photo img', f); });
      const next = () => later(() => { if (!me.busy && me.has[1] === 0 && !upSide() && round()) dress(1, 1); });
      opened(() => { if (doc.readyState === 'complete') next(); else addEventListener('load', next, { once: true }); });
    }

    /* the plastic: only what is seen is worth a shader, so it comes once the page stands */
    if (!hand) opened(() => requestAnimationFrame(() => setTimeout(() => import(skin.dataset.src).then((m) => {
      const dark = () => root.dataset.theme === 'dark', logo = $('.face-top img', front);
      return (logo.decode ? logo.decode().catch(() => {}) : Promise.resolve()).then(() => {
        shine = m.plastic(skin, { size: () => [card.offsetWidth, card.offsetHeight], dark });
        metal = m.clasp(strap, { unit: () => card.offsetWidth / 100, bar: () => 150, dark, logo });
        if (!shine || !metal) return;
        const size = () => { tall = tag.offsetHeight; up = card.offsetHeight; edge = hang.offsetTop - strap.offsetTop; };
        size(); paint(); tag.classList.add('glossy'); sized.push(() => { if (!shine) return; size(); shine.fit(); metal.fit(); paint(); });
        /* the system may take a canvas away at any time: then the picture of the clasp and the plain edge come back */
        [skin, strap].forEach((c) => c.addEventListener('webglcontextlost', () => { shine = metal = null; tag.classList.remove('glossy'); }));
      });
    }).catch(() => { /* the plain edge stays */ }), 0)));
    doc.addEventListener('theme', () => { if (shine) paint(); });

    /* the news scrolls under the wheel. While nobody touches it, the front moves on to the next one now and then */
    const rolls = $$('.roll', tag).map((r) => {
      const b = $('b', r.nextElementSibling), n = r.firstElementChild.children.length, o = { el: r, n, until: 0, on: false };
      const see = () => { const far = r.scrollHeight - r.clientHeight; b.style.transform = `translateY(${far > 0 ? (r.scrollTop / far * (1 / o.part - 1) * 100).toFixed(1) : 0}%)`; };
      sized.push(() => { if (!r.clientHeight) return; o.part = clamp(r.clientHeight / Math.max(1, r.scrollHeight), 0.12, 1); b.style.setProperty('--part', `${o.part * 100}%`); see(); });
      r.addEventListener('scroll', see, { passive: true });
      r.addEventListener('pointerenter', () => { o.on = true; });
      r.addEventListener('pointerleave', () => { o.on = false; });
      ['wheel', 'touchstart', 'focusin'].forEach((t) => r.addEventListener(t, () => { o.until = performance.now() + 14000; }, { passive: true }));
      return o;
    });
    if (!calm && rolls.length) setInterval(() => {
      const o = rolls[0], r = o.el;
      if (me.on || !seen || o.on || over || hold || doc.hidden || upSide() || performance.now() < o.until || r.contains(doc.activeElement)) return;
      const next = (Math.round(r.scrollTop / r.clientHeight) + 1) % o.n;
      r.scrollTo({ top: next * r.clientHeight, behavior: next ? 'smooth' : 'instant' });
    }, 4800);

    /* by hand: the badge follows a sideways pull and settles on the side it was thrown to */
    card.addEventListener('pointerdown', (e) => { if (e.button) return; hold = { x: e.clientX, y: e.clientY, from: turnY.x, last: e.clientX, t: e.timeStamp, v: 0, moved: false, id: e.pointerId, over: e.target }; });
    addEventListener('pointermove', (e) => {
      if (!hold || e.pointerId !== hold.id) return;
      const dx = e.clientX - hold.x;
      if (!hold.moved) {
        if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - hold.y)) return;
        hold.moved = touched = true;
        card.classList.add('held');
        try { card.setPointerCapture(hold.id); } catch (err) { /* the pointer is gone already */ }
      }
      const dt = Math.max(1, e.timeStamp - hold.t);
      hold.v += (((e.clientX - hold.last) / dt) - hold.v) * 0.4;
      hold.last = e.clientX; hold.t = e.timeStamp;
      turnY.x = hold.from + dx * 0.55;
      turnY.v = 0;
      sway.to = clamp(Math.abs(dx) / 420) * Math.sign(dx) * -5;
      wake();
    });
    const drop = (e) => {
      if (!hold || e.pointerId !== hold.id) return;
      const h = hold;
      hold = null;
      card.classList.remove('held');
      sway.to = 0;
      if (h.moved) {
        const aim = turnY.x + h.v * 190, base = Math.round(h.from / 180) * 180;
        turnY.to = base + clamp(Math.round((aim - base) / 180) * 180, -180, 180);
        turnY.v = h.v * 420;
        sides();
      } else if (e.type === 'pointerup' && (me.on || upSide() === 0) && !h.over.closest('button, a')) turn(e.clientX < card.getBoundingClientRect().left + card.offsetWidth / 2 ? -180 : 180);
      wake();
    };
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
    card.addEventListener('click', (e) => { if (Math.abs(turnY.to - turnY.x) > 40 && !e.target.closest('button')) e.preventDefault(); }, true);
    card.addEventListener('dragstart', (e) => e.preventDefault());

    if (!calm && mouse) {
      let box = tag.getBoundingClientRect(), boxY = scrollY;
      sized.push((y) => { box = tag.getBoundingClientRect(); boxY = y; });
      open.addEventListener('pointermove', (e) => {
        const top = doc.body.classList.contains('p-home') ? box.top + boxY - scrollY : tag.getBoundingClientRect().top;          // on About it stays in the window
        const x = clamp((e.clientX - box.left - box.width / 2) / innerWidth, -0.5, 0.5), y = clamp((e.clientY - top - box.height / 2) / innerHeight, -0.5, 0.5);
        tiltY.to = x * 28; tiltX.to = y * -14;
        wake();
      }, { passive: true });
      open.addEventListener('pointerleave', () => { tiltY.to = tiltX.to = 0; wake(); });
    }
    tied.push((y, d) => { if (seen && !calm && d) { sway.v += hand ? clamp(d * 0.06, -7, 7) : clamp(d * 0.15, -24, 24); wake(); } });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); }).observe(tag);
    doc.addEventListener('visibilitychange', wake);
    doc.addEventListener('ask', (e) => { over = e.detail; if (!over) wake(); });
    /* once, a short look at the other side, so that you know there is one */
    if (fresh) opened(() => setTimeout(() => { if (!touched && !me.on && upSide() === 0 && seen && !over) { turnY.v += 380; sway.v += 8; wake(); } }, 3600));
    /* a link to #news turns it over */
    const asked = () => { if (location.hash === '#news' && upSide() === 0) turn(180); };
    addEventListener('hashchange', asked);

    sides(); paint(); opened(wake); asked();
  }

  /* ------------------------------------------------------------------------------------- a picture that is a solid thing (Frontier)
     It leans a little towards the pointer. One with a slider under it can also be turned all the way round: with the mouse on the picture itself, with a finger, the keys or the mouse on the slider. deep.js draws it
     from the real shapes of the product and from renders out of several directions. With a mouse it is made ready when it comes near; everyone else keeps the flat picture until they turn it. */
  const landed = (f) => requestAnimationFrame(() => { const t = window.flight; if (t) t.finished.then(f, f); else f(); });          // nothing heavy while one page still turns into the next
  $$('.slide.deep').forEach((fig) => {
    const box = $('.deep-box', fig), plate = $('.deep-c', fig), knob = $('.turn input', fig.closest('.reel')), eager = mouse && !thrifty;
    if (!('IntersectionObserver' in window) || !window.WebGL2RenderingContext) { if (knob) knob.closest('.turn').remove(); return; }
    if (!knob && !eager) return;
    const tx = { x: 0, v: 0, to: 0 }, ty = { x: 0, v: 0, to: 0 }, wrap = (v) => ((v + 180) % 360 + 360) % 360 - 180;
    let yaw = 0, spin = 0, goal = null, held = false, px = 0, pt = 0, frame = 0, last = 0, seen = false, thing = null, making = null, at = null, cx = 0, cy = 0, fresh = true, sliding = false, slow = 0, was = 0;
    const spring = (s, h) => { s.v += ((s.to - s.x) * 38 - s.v * 11) * h; s.x += s.v * h; };
    const paint = (fast, rests) => { if (thing) thing.draw(tx.x, yaw + ty.x, fast, rests); };
    const step = (now) => {
      frame = 0;
      let dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      for (; dt > 0; dt -= 1 / 240) {
        const h = Math.min(dt, 1 / 240); spring(tx, h); spring(ty, h);
        if (goal !== null) { yaw += (goal - yaw) * (1 - Math.exp(-14 * h)); spin = 0; if (Math.abs(goal - yaw) < 0.05) { yaw = goal; if (!sliding) goal = null; } } else if (!held && spin) { yaw += spin * h; spin *= Math.exp(-2.6 * h); if (Math.abs(spin) < 1.5) spin = 0; }
      }
      const gap = now - was; was = now; slow = gap > 26 && gap < 400 ? slow + 1 : Math.max(0, slow - 0.4); if (slow > 7) { slow = 0; thing.lighter(); }          // seven late pictures: fewer points from now on
      const still = !held && !spin && (goal === null || goal === yaw) && [tx, ty].every((s) => Math.abs(s.to - s.x) < 0.004 && Math.abs(s.v) < 0.012);
      if (still) { tx.x = tx.to; ty.x = ty.to; tx.v = ty.v = 0; }
      paint(Math.abs(spin) > 70 || (goal !== null && Math.abs(goal - yaw) > 12) || (held && Math.abs(pace) > 110), still);
      if (knob && !sliding) knob.value = Math.round(wrap(yaw));
      if (!still) wake();
    };
    let pace = 0;          // how fast the hand moves it, degrees per second
    const wake = () => { if (frame || !thing || !seen || doc.hidden) return; if (performance.now() - last > 120) last = performance.now() - 16; frame = requestAnimationFrame(step); };
    const aim = () => {
      const on = at && !held && !calm && !sliding; ty.to = on ? clamp((at.x - cx) / innerWidth, -0.5, 0.5) * 32 : 0; tx.to = on ? clamp((at.y - cy + scrollY) / innerHeight, -0.5, 0.5) * 6 * (1 - Math.abs(ty.to) / 26) : 0; wake();
    };
    const make = () => (making = making || import(plate.dataset.src).then((m) => m.solid(plate, JSON.parse(plate.dataset.set), box.clientWidth, () => { if (!frame) paint(); })).then((t) => {
      if (!t) throw new Error('solid');
      plate.addEventListener('gone', () => { thing = null; fig.classList.remove('on'); });
      thing = t; if (fresh && eager && !calm) { ty.x = -14; tx.x = 3; }          // when it is first seen it turns to the front
      t.fit(box.clientWidth); paint(); fig.classList.add('on'); measure(); aim(); return t;
    }).catch(() => { making = null; return null; }));
    const all = () => make().then((t) => { if (t) t.around(); });
    sized.push((y) => { const b = box.getBoundingClientRect(); cx = b.left + b.width / 2; cy = b.top + y + b.height / 2; if (thing) { thing.fit(box.clientWidth); paint(); } });

    /* the mouse takes hold of the thing itself; a finger on the picture slides the row on, as everywhere */
    if (knob) {
    const end = () => { if (!held) return; held = false; fig.classList.remove('held'); spin = calm || performance.now() - pt > 90 ? 0 : clamp(pace, -460, 460); pace = 0; aim(); wake(); };
    box.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' || e.button) return; e.preventDefault(); all(); held = true; goal = null; spin = pace = 0; px = e.clientX; pt = performance.now(); try { box.setPointerCapture(e.pointerId); } catch {} fig.classList.add('held'); aim(); });
    box.addEventListener('pointermove', (e) => { if (!held) return; const now = performance.now(), d = (e.clientX - px) * 230 / box.clientWidth; yaw += d; pace = pace * 0.6 + d / Math.max(0.004, (now - pt) / 1000) * 0.4; px = e.clientX; pt = now; wake(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(n, end);
    box.addEventListener('dragstart', (e) => e.preventDefault());
    if (eager) box.addEventListener('pointerenter', all, { once: true });
    /* the slider: finger, mouse or keys */
    knob.addEventListener('pointerdown', () => { sliding = true; spin = 0; seen = true; all().then(() => wake()); aim(); });
    knob.addEventListener('input', () => { const v = +knob.value, near = yaw + wrap(v - yaw); seen = true; goal = near; spin = 0; if (!thing) all().then(() => wake()); else { all(); wake(); } });
    for (const n of ['pointerup', 'pointercancel', 'change']) knob.addEventListener(n, () => { sliding = false; aim(); wake(); });
    }

    addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; at = { x: e.clientX, y: e.clientY }; if (seen) aim(); }, { passive: true });
    root.addEventListener('pointerleave', () => { at = null; aim(); });
    doc.addEventListener('visibilitychange', wake);
    tied.push(() => { if (seen && at) aim(); });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { fresh = false; aim(); } }, { rootMargin: '-12% 0px' }).observe(box);
    new IntersectionObserver(([e]) => { if (!thing) { if (e.isIntersecting && eager) opened(() => landed(() => make().then((t) => { if (t) t.beside(16); }))); } else if (e.isIntersecting) { thing.wake(); thing.beside(16); paint(); } else { yaw = 0; spin = 0; goal = null; if (knob) knob.value = 0; paint(); thing.rest(); } }, { rootMargin: '90% 0px' }).observe(fig);
  });

  /* ------------------------------------------------------------------------------------- films: silent loops, YouTube */
  const loops = $$('video.lv');
  if (loops.length) {
    const io = new IntersectionObserver((all) => all.forEach(({ target: v, isIntersecting }) => {
      if (isIntersecting && !calm) { if (!v.src) { v.src = lean(v, 'src'); v.addEventListener('playing', () => v.classList.add('runs'), { once: true }); } v.play().catch(() => {}); } else if (!v.paused) v.pause();
    }), { rootMargin: '160px 0px' });
    opened(() => loops.forEach((v) => io.observe(v)));
  }
  $$('.film').forEach((f) => $('button', f).addEventListener('click', () => {
    if ($('iframe', f)) return;
    const i = doc.createElement('iframe');
    i.src = `https://www.youtube-nocookie.com/embed/${f.dataset.yt}?autoplay=1&rel=0`;
    i.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen';
    i.allowFullscreen = true;
    i.title = $('button', f).getAttribute('aria-label');
    f.append(i);
    f.classList.add('on');
  }));

  /* ------------------------------------------------------------------------------------------ rows of pictures to swipe */
  $$('.reel').forEach((r) => {
    const track = $('.reel-track', r), slides = $$('.slide', r), n = $('.reel-n b', r), turn = $('.turn', r), [back, on] = $$('[data-step]', r);
    const spot = (i) => slides[i].offsetLeft - slides[0].offsetLeft;
    let at = 0, frame = 0;
    const see = () => {
      frame = 0;
      at = slides.reduce((best, _, i) => (Math.abs(spot(i) - track.scrollLeft) < Math.abs(spot(best) - track.scrollLeft) ? i : best), 0);
      if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 4) at = slides.length - 1;
      n.textContent = at + 1;
      back.disabled = at === 0;
      on.disabled = at === slides.length - 1;
      if (turn) turn.classList.toggle('away', at !== 0);
    };
    track.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(see); }, { passive: true });
    [back, on].forEach((b) => b.addEventListener('click', () => track.scrollTo({ left: spot(clamp(at + +b.dataset.step, 0, slides.length - 1)), behavior: calm ? 'auto' : 'smooth' })));
    see();
  });

  /* ------------------------------------------------------------------------------------------------- enlarged pictures
     A click lifts the picture out of the page. A second click goes closer; drag or scroll to look around. On a phone held upright a
     wide picture lies on its side and fills the screen: turn the phone to read it. A sheet with its parts below one another (data-tall)
     opens close, right where the finger was. Boards open as drawings (SVG), sharp at any size; by hand as large pictures, which scroll
     more smoothly. */
  const enlarge = () => {
    const pics = $$('img[data-full], .board-in[data-zoom]');
    if (!pics.length) return;
    const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>', A = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    const box = make(`<div class="box" role="dialog" aria-modal="true" aria-label="Enlarged picture" tabindex="-1" hidden><div class="box-back"></div><div class="box-view"><div class="box-frame"><img alt=""><div class="box-sheet" hidden></div></div></div>
      <p class="box-hint" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 3.500h6.500a1.500 1.500 0 0 1 1.500 1.500v6M5.500 5v14A1.500 1.500 0 0 0 7 20.500h3.500M14 20.500h5.500a1.500 1.500 0 0 0 1.500-1.500v-3.500a1.500 1.500 0 0 0-1.500-1.500H14M20.500 9.500c0-2.300-1-4-3-5M17.300 7l.2-2.700 2.700.2"/></svg>Turn your phone</p>
      <div class="box-ui box-close"><button type="button" aria-label="Close">${X}</button></div>
      <div class="box-ui box-nav"><button type="button" data-go="-1" aria-label="Previous picture">${A}</button><span></span><button type="button" data-go="1" aria-label="Next picture">${A}</button></div></div>`);
    doc.body.append(box);
    box.classList.toggle('one', pics.length < 2);
    const view = $('.box-view', box), img = $('.box-frame', view), pic = $('img', img), paper = $('.box-sheet', img), num = $('.box-nav span', box), close = $('.box-close button', box);
    const rest = $$('body > :not(.box):not(script)');
    const OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
    let cur = -1, w = 0, h = 0, big = false, from = null, drag = null, tilt = false;
    const tall = (p) => p.dataset.tall && matchMedia('(max-width: 600px)').matches ? p.dataset.tallSize.split(' ').map((v) => 2 * v) : null;
    const wide = (p) => (tall(p) || [])[0] || (p.dataset.hand ? 2628 : 0) || +p.getAttribute('width') || 2 * (+p.style.getPropertyValue('--bw') + 40);          // a drawing is sharp at any size
    const high = (p) => (tall(p) || [])[1] || (p.dataset.hand ? 2628 * p.getAttribute('height') / p.getAttribute('width') : 0) || +p.getAttribute('height') || 2 * (+p.style.getPropertyValue('--bh') + 40);
    const fit = (p) => {
      const pw = wide(p), ph = high(p), small = innerWidth < 861, m = small ? 12 : 44;
      tilt = small && !tall(p) && innerHeight > innerWidth && pw > ph * 1.25; box.classList.toggle('tilt', tilt);
      const k = tall(p) ? (innerWidth - 2 * m) / pw : tilt ? Math.min((innerHeight - 84) / pw, (innerWidth - 2 * m) / ph) : Math.min((innerWidth - 2 * m) / pw, (innerHeight - (small ? 150 : 148)) / ph);
      w = (tilt ? ph : pw) * k; h = (tilt ? pw : ph) * k;
      size(w, h);
    };
    const size = (a, b) => { Object.assign(img.style, { width: `${a}px`, height: `${b}px`, marginLeft: `${Math.max(0, (innerWidth - a) / 2)}px`, marginTop: `${Math.max(0, tilt ? 68 + (innerHeight - 84 - b) / 2 : (innerHeight - b) / 2)}px` }); img.style.setProperty('--fw', `${a}px`); img.style.setProperty('--fh', `${b}px`); };
    const move = (r, back, flat = tilt) => {          // from the place r on the screen to where the picture is now, or the other way round
      if (flat) return img.animate(back ? { opacity: [1, 0] } : { opacity: [0, 1], transform: ['scale(0.94)', 'none'] }, { duration: calm ? 1 : back ? 180 : 320, easing: OUT, fill: back ? 'forwards' : 'none' });
      const t = img.getBoundingClientRect(), k = `translate(${r.left - t.left}px, ${r.top - t.top}px) scale(${r.width / t.width}, ${r.height / t.height})`;
      img.style.transformOrigin = '0 0';
      return img.animate({ transform: back ? ['none', k] : [k, 'none'] }, { duration: calm ? 1 : back ? 380 : 480, easing: OUT, fill: back ? 'forwards' : 'none' });
    };
    const load = (i) => {
      cur = (i + pics.length) % pics.length;
      const p = pics[cur];
      big = false; box.classList.remove('closer');
      img.getAnimations().forEach((a) => a.cancel());
      const flat = p.matches('img');
      pic.hidden = !flat; paper.hidden = flat;
      if (flat) {
        pic.src = p.currentSrc || p.src;                       // already there, so it shows at once
        pic.alt = p.alt;
        const full = new Image();
        full.src = tall(p) ? p.dataset.tall : hand && p.dataset.hand || p.dataset.full;
        full.decode().then(() => { if (pics[cur] === p && !box.hidden) pic.src = full.src; }).catch(() => {});
      } else {
        const twin = p.cloneNode(true);
        $$('img', twin).forEach((i) => { i.loading = 'eager'; i.sizes = '90vw'; });
        paper.replaceChildren(twin);
      }
      fit(p); view.scrollTo(0, 0);
      num.textContent = `${cur + 1} / ${pics.length}`;
    };
    const open = (p, x, y) => {
      from = doc.activeElement;
      box.hidden = false;
      doc.body.style.paddingRight = `${innerWidth - root.clientWidth}px`;
      root.classList.add('boxed');
      rest.forEach((el) => { el.inert = true; });
      load(pics.indexOf(p));
      box.offsetWidth; box.classList.add('on');
      const r = p.getBoundingClientRect();
      if (tall(p) && y) closer(x, y, r); else move(r);
      box.focus({ preventScroll: true });
    };
    const shut = () => {
      if (box.hidden || box.shuts) return;
      box.shuts = true;
      const p = pics[cur];
      let r = p.getBoundingClientRect();
      if (r.bottom < 80 || r.top > innerHeight - 80) { p.scrollIntoView({ block: 'center', behavior: 'instant' }); r = p.getBoundingClientRect(); }
      box.classList.remove('on');
      move(r, true).onfinish = () => {
        box.hidden = true; box.shuts = false;
        img.getAnimations().forEach((a) => a.cancel());
        root.classList.remove('boxed'); doc.body.style.paddingRight = '';
        rest.forEach((el) => { el.inert = false; });
        site.inert = bar.classList.contains('on-page'); if (local) local.inert = !site.inert;
        if (from) from.focus({ preventScroll: true });
      };
    };
    const go = (d) => { load(cur + d); if (!calm) img.animate({ opacity: [0, 1], transform: [`translateX(${d * 36}px)`, 'none'] }, { duration: 420, easing: OUT }); };
    const closer = (x, y, r = img.getBoundingClientRect()) => {
      const rx = clamp((x - r.left) / r.width), ry = clamp((y - r.top) / r.height);
      big = !big; box.classList.toggle('closer', big);
      const k = !big ? 1 : tall(pics[cur]) ? Math.max(2, wide(pics[cur]) / w / devicePixelRatio) : Math.max(hand ? 2.4 : 1.6, Math.min(3, wide(pics[cur]) / (tilt ? h : w)));
      size(w * k, h * k);
      view.scrollTo(rx * w * k - x, ry * h * k - y);
      move(r, false, false);
    };
    doc.addEventListener('click', (e) => {
      const z = e.target.closest('.zoom'), p = e.target.closest('img[data-full]') || (z && $('img[data-full]:not([hidden]), .board-in', z.parentElement)) || (!e.target.closest(`a, button, .box, .nds${hand ? '' : ', details'}`) && e.target.closest('.board-in[data-zoom]'));
      if (!p || !pics.includes(p)) return;
      const part = hand && e.target.closest('.board-in summary');          // on a phone a part that opens is opened in the large view
      if (part) e.preventDefault();
      open(p, z ? 0 : e.clientX, z ? 0 : e.clientY);
      if (part && $('details', paper)) $('details', paper).open = true;
    });
    close.addEventListener('click', shut);
    $$('[data-go]', box).forEach((b) => b.addEventListener('click', () => go(+b.dataset.go)));
    view.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { drag = { x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop, far: 0 }; } });
    addEventListener('pointermove', (e) => { if (!drag) return; drag.far = Math.max(drag.far, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); if (big) view.scrollTo(drag.l - e.clientX + drag.x, drag.t - e.clientY + drag.y); });
    addEventListener('pointerup', () => { setTimeout(() => { drag = null; }, 0); });
    pic.addEventListener('dragstart', (e) => e.preventDefault());
    view.addEventListener('click', (e) => { if ((drag && drag.far > 5) || e.target.closest('details')) return; if (img.contains(e.target)) closer(e.clientX, e.clientY); else shut(); });
    doc.addEventListener('keydown', (e) => {
      if (box.hidden) return;
      if (e.key === 'Escape') shut();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    });
    addEventListener('resize', () => { if (!box.hidden) { big = false; box.classList.remove('closer'); fit(pics[cur]); } });
  };
  enlarge();

  /* ------------------------------------------------------------------------------------------------- About, in place
     On the homepage a click on About opens no other page: the badge hangs on, only the words beside it change, and the works make
     room. /about/ is a page of its own for whoever comes from elsewhere. */
  const beside = $('.p-home .open-text');
  if (beside) {
    const SOFT = 'cubic-bezier(0.22, 1, 0.36, 1)', names = { home: doc.title }, link = $('.site nav a[href="/about/"]');
    let me = null, coming = null, at = 'home', homeY = 0, turnNo = 0;
    const get = () => (coming = coming || fetch('/about/').then((r) => { if (!r.ok) throw new Error('about'); return r.text(); }).then((t) => {
      const page = new DOMParser().parseFromString(t, 'text/html');
      names.about = page.title; me = doc.importNode($('.open-text', page), true); if (badge) badge.take(page);
    }).catch((e) => { coming = null; throw e; }));
    const put = (to, y) => {
      const old = at === 'home' ? beside : me, now = to === 'home' ? beside : me;
      at = to; old.replaceWith(now); doc.body.classList.remove('p-home', 'p-about'); doc.body.classList.add(`p-${to}`); doc.title = names[to];
      if (to === 'about') link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
      if (local) { bar.classList.remove('on-page'); site.inert = false; local.inert = true; }
      scrollTo({ top: y, behavior: 'instant' }); lastY = y; if (badge) badge.about(to === 'about'); measure();
      if (to === 'about' && !now.dataset.seen) { now.dataset.seen = '1'; rise($$('[data-up]', now)); enlarge(); }
      if (!calm) [...(to === 'home' ? now : $('.me', now)).children].forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], { duration: 640, delay: 45 * i, easing: SOFT, fill: 'backwards' }));
    };
    const show = (to, push, hash = '') => {
      if (to === at) return Promise.resolve();
      const n = ++turnNo, far = scrollY > innerHeight * 0.6, old = at === 'home' ? beside : me, y = to === 'home' && !push ? homeY : 0;
      if (at === 'home') homeY = scrollY;
      const out = calm || far ? null : old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
      return Promise.all([to === 'about' ? get() : 0, out && out.finished]).then(() => {
        if (n !== turnNo) { if (out) out.cancel(); return; }
        if (push) history.pushState({}, '', to === 'about' ? '/about/' : `/${hash}`);
        if (far && doc.startViewTransition && !calm) {
          const r = tag && tag.getBoundingClientRect(), stays = r && r.bottom > 0 && r.top < innerHeight;          // the page changes under the badge
          if (stays) { root.dataset.nav = 'here'; tag.style.viewTransitionName = 'tag'; }
          const t = doc.startViewTransition(() => put(to, y));
          if (stays) t.finished.finally(() => { delete root.dataset.nav; tag.style.viewTransitionName = ''; });
        } else put(to, y);
        if (out) out.cancel();
      }).catch(() => { location.href = to === 'about' ? '/about/' : `/${hash}`; });
    };
    const to = (hash) => { const t = hash.length > 1 && doc.getElementById(hash.slice(1)); if (t) t.scrollIntoView(); else scrollTo({ top: 0 }); };
    doc.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.origin !== location.origin || a.getAttribute('href')[0] === '#') return;
      if (a.pathname === '/about/') { e.preventDefault(); if (at === 'about') to(''); else show('about', true); } else if (a.pathname === '/' && at === 'about') { e.preventDefault(); show('home', true, a.hash).then(() => { if (a.hash) requestAnimationFrame(() => to(a.hash)); }); }
    });
    addEventListener('popstate', () => { const want = location.pathname === '/about/' ? 'about' : 'home'; if (want !== at) show(want, false); else turnNo += 1; });          // the last: what was on its way is not wanted any more
    if (link) link.addEventListener('pointerenter', () => { get().then(() => { if (badge) badge.near(); }).catch(() => {}); }, { once: true });
    opened(() => setTimeout(() => later(() => { get().catch(() => {}); }), 2500));
  }

  /* -------------------------------------------------------------------------------------------------- from page to page
     Which picture flies where is settled before the first paint (in the head of each page). Here: the way back goes to the very
     place you came from, and browsers that cannot make a page ready in advance at least fetch it early. */
  $$('[data-back]').forEach((a) => a.addEventListener('click', (e) => {
    const from = window.navigation && navigation.activation && navigation.activation.from, was = from && from.url ? new URL(from.url) : doc.referrer ? new URL(doc.referrer) : null;
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    const same = was && was.origin === location.origin && was.pathname === '/' && history.length > 1 && !root.dataset.walked, go = () => { if (same) history.back(); else location.href = a.href; };
    const able = 'onpagereveal' in window && 'CSSViewTransitionRule' in window;          // the browser moves both pages itself
    if (!same && able) return;
    e.preventDefault();
    window.goingTo = `${location.origin}/`;
    if (able || calm) { go(); return; }
    root.classList.add('leaving'); setTimeout(go, 270);
  }));
  addEventListener('pageshow', () => root.classList.remove('leaving', 'dusk'));
  /* from a light page into a black one the light goes down first; browsers with their own passages do that by themselves (site.css) */
  const nights = (doc.body.dataset.night || '').split(' '), passes = 'onpagereveal' in window && 'CSSViewTransitionRule' in window && matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!passes && !calm && !root.classList.contains('night')) doc.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.origin !== location.origin || !nights.includes(a.pathname)) return;
    e.preventDefault(); root.classList.add('dusk'); setTimeout(() => { location.href = a.href; }, 350);
  });
  addEventListener('hashchange', () => { root.dataset.walked = '1'; });
  if (!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'))) {
    const had = { [location.pathname]: 1 };          // an ordinary request fills the store of the browser: when the link is followed the page is there at once
    const warm = (a) => { if (!a || had[a.pathname] || a.target || a.origin !== location.origin) return; had[a.pathname] = 1; fetch(a.pathname, { priority: 'low', credentials: 'same-origin' }).catch(() => { delete had[a.pathname]; }); };
    const soonest = (e) => warm(e.target.closest && e.target.closest('a[href^="/"]'));
    doc.addEventListener('mouseover', soonest, { passive: true });
    doc.addEventListener('touchstart', soonest, { passive: true });
    if (!thrifty && 'IntersectionObserver' in window) {          // a card that comes into view is the page you may open next
      const near = new IntersectionObserver((all) => all.forEach((e) => { if (e.isIntersecting) { near.unobserve(e.target); later(() => warm(e.target)); } }), { rootMargin: '0px 0px 25% 0px' });
      $$('a.card, a.next-card, a.return').forEach((a) => near.observe(a));
    }
  }

  /* ------------------------------------------------------------------------------------------------ Ask Hongyu (ask.js)
     The panel comes only when somebody wants it. */
  const doors = $$('[data-ask]'), fab = $('.ask-fab'), src = doc.body.dataset.askSrc;
  let panel = null;
  const getPanel = () => (panel = panel || import(src).catch(() => { panel = null; throw new Error('ask'); }));
  const enter = (from, first) => getPanel().then((m) => m.open({ from, first })).catch(() => {});
  doors.forEach((b) => {
    b.addEventListener('click', () => enter(b));
    b.addEventListener('pointerenter', () => { getPanel().catch(() => {}); }, { once: true });
  });
  const hash = () => { if (location.hash === '#ask') enter(fab); };
  addEventListener('hashchange', hash);
  opened(hash);
  /* the button in the corner stays out of the way where the same door is already in view, and while the buttons of a row of pictures pass under it */
  const lineIn = $('.ask-line'), rows = $$('.reel-ui');
  if ((lineIn || rows.length) && fab && 'IntersectionObserver' in window) {
    const inView = new Set();
    const see = (all) => { all.forEach((e) => { if (e.isIntersecting) inView.add(e.target); else inView.delete(e.target); }); fab.classList.toggle('away', inView.size > 0); };
    const io = new IntersectionObserver(see), low = new IntersectionObserver(see, { rootMargin: '-88% 0px 0px 0px' });
    if (lineIn) fab.classList.add('away');
    $$('.ask-line').forEach((l) => io.observe(l));
    rows.forEach((l) => low.observe(l));
  }

  measure();
  run();
})();
