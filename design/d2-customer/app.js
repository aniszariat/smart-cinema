/* Smart Cinema · D2 customer screens prototype, built on the approved D1 guest prototype. Plain JavaScript,
   reference only (phase F2 rebuilds this in React). Behaviour follows docs/01 (C-, S-, P-, T-, A-, R-, RC- and AI-
   requirements), docs/04 (holds, payment, cancellation) and docs/05 (recommendations and the assistant). */
(() => {
  'use strict';
  const D = window.SC_DATA, L10N = window.SC_I18N;
  const device = document.getElementById('device');
  const scroller = document.getElementById('scroller');
  const stage = document.getElementById('stage');
  const $ = (s, r = device) => r.querySelector(s);
  const $$ = (s, r = device) => Array.from(r.querySelectorAll(s));
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('sc-d2-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('sc-d2-' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };

  /* ---------- Seeded random (demo data stays the same on every visit) ---------- */
  function seedOf(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(str) {
    let a = seedOf(String(str));
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- State ---------- */
  const freshFilters = () => ({ q: '', tab: 'now', city: '', cinema: '', day: null, genres: [], formats: [], versions: [] });
  // Guests get 10 messages a day, customers 50; a customer is greeted by first name (docs/05 B6). The chat restarts on sign-in and sign-out.
  const startChips = me => (me ? ['ai.cNext', 'ai.cRec', 'ai.c1'] : ['ai.c1', 'ai.c2', 'ai.c3']);
  const freshChat = me => ({ msgs: [me ? { who: 'bot', key: 'ai.helloMe', vars: { name: esc(me.first) } } : { who: 'bot', key: 'ai.hello' }], chips: startChips(me), left: me ? 50 : 10, last: null, busy: false });
  const S = {
    lang: store.get('lang', 'fr'), theme: store.get('theme', 'dark'), device: store.get('device', window.innerWidth < 700 ? 'phone' : 'desktop'),
    signedIn: false, email: '', me: null, visitor: 'guest', prevHash: 'home', authFail: null, forgotSent: null, resetDone: false,
    paying: false, payNext: null, payErr: null, card: { num: '', exp: '', cvc: '' }, code: null, codeTyped: '', codeNext: null, gpick: [], gDone: null, tkTab: 'up', rtStars: 0, fb: null, acG: null, pwFail: false, pendingWatch: null,
    cinemaPref: store.get('cinema', ''),
    hold: null, lostArmed: false, autoAuth: null, authTab: 'in',
    filters: freshFilters(),
    film: { slug: null, tab: 'show', day: null },
    cin: { idx: null, tab: 'sched', day: null, q: '', city: '', formats: [] },
    seatUi: { party: 2, size: null, auto: 24, sid: null },
    chat: freshChat(), route: null
  };

  /* ---------- Language helpers ---------- */
  const LANGS = { fr: 'Français', ar: 'العربية', en: 'English', de: 'Deutsch' };
  const LOC = { fr: 'fr-TN-u-nu-latn', ar: 'ar-TN-u-nu-latn', en: 'en-GB', de: 'de-DE' };
  const CUR = { fr: 'DT', ar: 'د.ت', en: 'TND', de: 'TND' };
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
  const t = (k, v = {}) => fill(L10N[S.lang][k] ?? L10N.en[k] ?? k, v);
  const tp = (k, n, v = {}) => {
    const form = new Intl.PluralRules(S.lang).select(n); const d = L10N[S.lang];
    const s = d[k + '_' + form] ?? d[k + '_other'] ?? L10N.en[k + (n === 1 ? '_one' : '_other')];
    return fill(s, Object.assign({ n }, v));
  };
  const price = n => `${n}\u00A0${CUR[S.lang]}`;
  const fmtNum = n => new Intl.NumberFormat(LOC[S.lang]).format(n);
  const fmtScore = n => new Intl.NumberFormat(LOC[S.lang], { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);
  const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const dur = rt => t('dur', { h: Math.floor(rt / 60), m: rt % 60 });
  const listSep = () => (S.lang === 'ar' ? '، ' : ', ');
  const cityName = c => D.cities[c.city][S.lang];
  const genresText = (f, n = 2) => f.g.slice(0, n).map(g => D.genres[g][S.lang]).join(listSep());

  /* ---------- Time: everything in Africa/Tunis, 24-hour clock ---------- */
  function tunisNow() {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const g = k => +p.find(x => x.type === k).value;
    return { y: g('year'), m: g('month'), d: g('day'), min: g('hour') * 60 + g('minute') };
  }
  const T0 = tunisNow();
  const dayDate = d => new Date(Date.UTC(T0.y, T0.m - 1, T0.d + d, 12));
  const weekday = d => dayDate(d).getUTCDay();
  let nowCache = { at: 0, v: 0 };
  function nowMin() {
    const ms = Date.now();
    if (ms - nowCache.at > 20000) { const n = tunisNow(); nowCache = { at: ms, v: n.d === T0.d ? n.min : n.min + 1440 }; }
    return nowCache.v;
  }
  const dfmt = (d, o) => new Intl.DateTimeFormat(LOC[S.lang], Object.assign({ timeZone: 'UTC' }, o)).format(dayDate(d));
  const dayShort = d => (d === 0 ? t('common.today') : d === 1 ? t('common.tomorrow') : dfmt(d, { weekday: 'short' }));
  const dayLong = d => (d < 2 ? `${dayShort(d)} ${dfmt(d, { day: 'numeric', month: 'short' })}` : dfmt(d, { weekday: 'short', day: 'numeric', month: 'short' }));
  const releaseDate = f => dfmt(f.soon, { day: 'numeric', month: 'long' });
  const DAYS = Array.from({ length: 14 }, (_, i) => i);

  /* ---------- Showtimes (14 days, every screen, 4–5 shows a day) ---------- */
  const NOW_FILMS = D.films.filter(f => f.status === 'now');
  const suits = (f, fmt) => fmt === '2D' || f.g.some(g => ['scifi', 'adventure', 'action', 'animation', 'fantasy'].includes(g));
  function genShows() {
    const list = [];
    D.cinemas.forEach((c, ci) => {
      c.screens.forEach((sc, si) => {
        const sn = si + 1, fmtScr = sc[0];
        const pool = NOW_FILMS.filter(f => fmtScr === '2D' || fmtScr === '3D' || suits(f, fmtScr));
        for (let d = 0; d < 14; d++) {
          const r = rng(`${c.slug}|${sn}|${d}`);
          const pick = () => pool[Math.floor(Math.pow(r(), 1.5) * pool.length)];
          const a = pick(); let b = pick(), guard = 0;
          while (b === a && guard++ < 12) b = pick();
          let tm = (c.screens.length === 1 ? 14 * 60 : 10 * 60 + 30) + (si % 4) * 20 + Math.floor(r() * 3) * 10;
          for (let i = 0; i < 5 && tm <= 23 * 60 + 15; i++) {
            const f = i % 2 === 0 ? a : b;
            const fmt = fmtScr === '3D' ? (suits(f, '3D') && r() < 0.7 ? '3D' : '2D') : fmtScr;
            const ver = f.g.includes('animation') ? (i % 2 === 0 ? 'vf' : 'vost') : (r() < 0.15 ? 'vf' : 'vost');
            const id = `${ci}-${sn}-${d}-${tm}`;
            const r2 = rng(id)();
            let occ = 0.12 + r2 * 0.6 + (tm >= 19 * 60 ? 0.12 : 0);
            if (r2 > 0.86) occ = 0.87 + (r2 - 0.86) * 0.55;
            list.push({ id, ci, sn, d, t: tm, fi: f.i, fmt, ver, occ: Math.min(occ, 0.95), size: sc[1] });
            tm += Math.ceil((f.rt + 30) / 15) * 15;
          }
        }
      });
    });
    return list;
  }
  const SHOWS = genShows();
  const SHOW = new Map(SHOWS.map(s => [s.id, s]));
  const BY_FILM = D.films.map(() => []);
  SHOWS.forEach(s => BY_FILM[s.fi].push(s));
  const upcoming = s => s.d > 0 || s.t > nowMin();
  const almostFull = s => s.occ >= 0.85;
  const priceOf = (s, kind) => D.prices[D.cinemas[s.ci].prices][s.fmt][kind === 'couple' ? 1 : 0];
  const cinemaFormats = c => ['2D', '3D', 'IMAX', '4DX'].filter(f => f === '2D' || c.screens.some(sc => sc[0] === f));
  const TOP_CINEMA = D.films.map(f => {
    const n = D.cinemas.map(() => 0);
    BY_FILM[f.i].forEach(s => { if (s.d < 7) n[s.ci]++; });
    return n.indexOf(Math.max(...n));
  });
  function pickShow(o = {}) {
    const ok = s => upcoming(s) && (!o.film || D.films[s.fi].slug === o.film) && (!o.fmt || s.fmt === o.fmt) && (!o.full || almostFull(s)) &&
      (!o.notId || s.id !== o.notId) && (!o.notFilm || D.films[s.fi].slug !== o.notFilm);
    const evening = s => (s.t >= 18 * 60 ? 0 : 1);
    return SHOWS.filter(ok).sort((a, b) => a.d - b.d || evening(a) - evening(b) || a.t - b.t)[0];
  }

  /* ---------- Seat layouts and live seat state ---------- */
  const SIZES = { xl: { rows: 13, seats: 22, aisles: [5, 17] }, '4dx': { rows: 7, seats: 14, aisles: [7], noCouple: true }, l: { rows: 12, seats: 20, aisles: [5, 15] }, m: { rows: 10, seats: 16, aisles: [4, 12] }, s: { rows: 8, seats: 12, aisles: [6] } };
  const LAYOUTS = {}, SEATS = {};
  function layout(size) {
    if (LAYOUTS[size]) return LAYOUTS[size];
    const z = SIZES[size], secs = []; let prev = 0;
    [...z.aisles, z.seats].forEach(a => { secs.push(a - prev); prev = a; });
    const rows = [], seats = [];
    for (let r = 0; r < z.rows; r++) {
      const label = 'ABCDEFGHIJKLMNOP'[r], couples = !z.noCouple && r === z.rows - 1, cells = [];
      let col = 0, num = 0;
      secs.forEach((w, si) => {
        if (si > 0) { cells.push({ k: 'aisle' }); col += 0.7; }
        if (couples) {
          const n = Math.floor(w / 2), rest = w - n * 2, pre = si === 0 ? rest : 0;
          for (let i = 0; i < pre; i++) { cells.push({ k: 'space' }); col++; }
          for (let i = 0; i < n; i++) { num++; const c = { k: 'couple', id: label + num, row: label, num, col, r }; cells.push(c); seats.push(c); col += 2; }
          for (let i = 0; i < rest - pre; i++) { cells.push({ k: 'space' }); col++; }
        } else {
          for (let i = 0; i < w; i++) {
            if (r < 2 && ((si === 0 && i === 0) || (si === secs.length - 1 && i === w - 1))) { cells.push({ k: 'space' }); col++; continue; }
            num++; const c = { k: 'seat', id: label + num, row: label, num, col, r }; cells.push(c); seats.push(c); col++;
          }
        }
      });
      rows.push({ label, cells });
    }
    const byId = new Map(seats.map(c => [c.id, c]));
    return (LAYOUTS[size] = { rows, seats, byId, width: z.seats + 0.7 * z.aisles.length, nRows: z.rows });
  }
  const units = c => (c.k === 'couple' ? 2 : 1);
  const centreOf = c => c.col + units(c) / 2;
  function seatsOf(s) {
    if (SEATS[s.id]) return SEATS[s.id];
    const L = layout(s.size), r = rng(s.id + '|map'), others = new Map(), mid = L.width / 2;
    const scored = L.seats.map(c => ({ c, sc: r() * 0.9 + (1 - Math.abs(centreOf(c) - mid) / mid) * 0.45 + (1 - Math.abs(c.r / (L.nRows - 1) - 0.65)) * 0.35 }))
      .sort((a, b) => b.sc - a.sc);
    const cap = L.seats.reduce((n, c) => n + units(c), 0);
    let filled = 0;
    for (const { c } of scored) { if (filled >= Math.round(cap * s.occ)) break; others.set(c.id, 'booked'); filled += units(c); }
    const freeStd = () => L.seats.filter(c => c.k === 'seat' && !others.has(c.id));
    if (r() < 0.4) { const f = freeStd(); if (f.length) others.set(f[Math.floor(r() * f.length)].id, 'blocked'); }
    for (let k = 0; k < 2; k++) {
      const f = freeStd(); if (!f.length) break;
      const c = f[Math.floor(r() * f.length)]; others.set(c.id, 'held');
      const nb = L.byId.get(c.row + (c.num + 1));
      if (nb && nb.k === 'seat' && !others.has(nb.id) && nb.col - c.col < 1.5) others.set(nb.id, 'held');
    }
    return (SEATS[s.id] = { L, others });
  }
  const mySet = s => new Set(S.hold && S.hold.sid === s.id ? S.hold.seats : []);
  const stateOf = (s, id) => (mySet(s).has(id) ? 'yours' : seatsOf(s).others.get(id) || 'free');
  const seatPrice = (s, c) => priceOf(s, c.k);
  const sortIds = ids => [...ids].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  function myCells(s) { const { L } = seatsOf(s); return S.hold && S.hold.sid === s.id ? sortIds(S.hold.seats).map(id => L.byId.get(id)) : []; }
  const peopleOf = cells => cells.reduce((n, c) => n + units(c), 0);
  const totalOf = (s, cells) => cells.reduce((n, c) => n + seatPrice(s, c), 0);
  const leftSec = () => (S.hold ? Math.max(0, Math.ceil((S.hold.exp - Date.now()) / 1000)) : 480);

  // Best-seat algorithm (docs/05 §B8): runs of side-by-side free seats whose capacity equals the party size.
  function bestRuns(s, party) {
    const { L, others } = seatsOf(s), mine = mySet(s), mid = L.width / 2, runs = [];
    const free = c => !others.has(c.id) && !mine.has(c.id);
    L.rows.forEach((row, ri) => {
      let seg = [];
      const flush = () => {
        for (let i = 0; i < seg.length; i++) {
          let cap = 0;
          for (let j = i; j < seg.length; j++) {
            cap += units(seg[j]);
            if (cap === party) { runs.push({ cells: seg.slice(i, j + 1), ri, i, j, len: seg.length }); break; }
            if (cap > party) break;
          }
        }
        seg = [];
      };
      row.cells.forEach(c => { if ((c.k === 'seat' || c.k === 'couple') && free(c)) seg.push(c); else flush(); });
      flush();
    });
    runs.forEach(run => {
      const a = run.cells[0], b = run.cells[run.cells.length - 1];
      const centre = (a.col + b.col + units(b)) / 2;
      const lonely = (run.i === 1 ? 0.3 : 0) + (run.j === run.len - 2 ? 0.3 : 0);
      const mixed = run.cells.some(c => c.k === 'couple') && party !== 2 ? 0.25 : 0;
      run.score = Math.abs(centre - mid) / mid + Math.abs(run.ri / (L.nRows - 1) - 0.65) * 1.2 + lonely + mixed;
    });
    runs.sort((x, y) => x.score - y.score);
    const out = [], used = new Set();
    for (const run of runs) { if (!used.has(run.ri)) { out.push(run); used.add(run.ri); } if (out.length === 3) break; }
    return out;
  }

  /* ---------- Icons and generated art ---------- */
  const ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    filter: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'chev-down': '<path d="m6 9 6 6 6-6"/>', 'chev-start': '<path d="m15 6-6 6 6 6"/>', 'chev-end': '<path d="m9 6 6 6-6 6"/>',
    'arrow-start': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    send: '<path d="M4 12 20 4l-6 16-3-7z"/><path d="M11 13 20 4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    'zoom-in': '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6M11 8v6"/>', 'zoom-out': '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/>',
    seat: '<path d="M6 11V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v4"/><path d="M4 11h16v5H4zM6 16v3M18 16v3"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/>',
    ticket: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    bookmark: '<path d="M6 3.5h12V21l-6-4.5L6 21z"/>',
    logout: '<path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5"/><path d="M9 8l-4 4 4 4M5 12h10"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    xcircle: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    msg: '<path d="M4 5h16v11H9l-5 4z"/>'
  };
  const FLIP = new Set(['chev-start', 'chev-end', 'arrow-start', 'send', 'external', 'logout']);
  const ic = (n, cls = '') => `<svg class="i ${FLIP.has(n) ? 'flip ' : ''}${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
  const icPlay = () => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></svg>';
  const icStar = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
  const SEAT_ICON = { yours: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', held: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8.5a3 3 0 0 1 6 0V11"/>', blocked: '<path d="M7 7l10 10M17 7 7 17"/>' };
  const seatIcon = st => (SEAT_ICON[st] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${SEAT_ICON[st]}</svg>` : '');
  const logo = () => '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" fill="var(--logo)"/><path d="M12.6 9.6v12.8c0 .9 1 1.4 1.7.9l9.7-6.4c.6-.4.6-1.4 0-1.8l-9.7-6.4c-.7-.5-1.7 0-1.7.9z" fill="#fff"/><path d="M25.2 3.4l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" fill="#F2B84B"/></svg>';
  const wordmark = () => '<span class="wm" dir="ltr">Smart <b>Cinema</b></span>';

  const MOTIF = {
    orb: '<circle cx="140" cy="95" r="56" fill="rgba(255,255,255,.2)"/><ellipse cx="140" cy="95" rx="92" ry="17" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="2" transform="rotate(-14 140 95)"/><circle cx="40" cy="40" r="2" fill="#fff" opacity=".7"/><circle cx="70" cy="160" r="1.5" fill="#fff" opacity=".6"/><circle cx="28" cy="112" r="1.2" fill="#fff" opacity=".5"/><circle cx="96" cy="22" r="1.4" fill="#fff" opacity=".6"/>',
    rays: '<g stroke="rgba(255,255,255,.15)" stroke-width="12"><path d="M100 330 L-40 0"/><path d="M100 330 L22 0"/><path d="M100 330 L82 0"/><path d="M100 330 L142 0"/><path d="M100 330 L204 0"/><path d="M100 330 L262 0"/></g><circle cx="100" cy="300" r="64" fill="rgba(255,255,255,.2)"/>',
    grid: '<g stroke="rgba(255,255,255,.24)" stroke-width="1.2" fill="none"><path d="M0 168H200M0 182H200M0 201H200M0 228H200M0 268H200"/><path d="M100 150 L-100 300M100 150 L-20 300M100 150 L60 300M100 150 L140 300M100 150 L220 300M100 150 L300 300"/></g><circle cx="100" cy="104" r="26" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="2"/><circle cx="100" cy="104" r="8" fill="rgba(255,255,255,.5)"/>',
    bars: '<g fill="rgba(255,255,255,.14)"><rect x="18" y="60" width="14" height="240"/><rect x="46" y="112" width="14" height="188"/><rect x="74" y="30" width="14" height="270"/><rect x="102" y="140" width="14" height="160"/><rect x="130" y="82" width="14" height="218"/><rect x="158" y="122" width="14" height="178"/></g>',
    waves: '<g fill="none" stroke="rgba(255,255,255,.3)" stroke-width="2"><path d="M-10 120 C30 100 70 140 110 120 S190 100 210 120"/><path d="M-10 145 C30 125 70 165 110 145 S190 125 210 145"/><path d="M-10 170 C30 150 70 190 110 170 S190 150 210 170"/><path d="M-10 195 C30 175 70 215 110 195 S190 175 210 195"/></g><circle cx="150" cy="60" r="22" fill="rgba(255,255,255,.3)"/>',
    arch: '<g fill="none" stroke="rgba(255,255,255,.26)" stroke-width="3"><path d="M30 300V150a70 70 0 0 1 140 0v150"/><path d="M55 300V155a45 45 0 0 1 90 0v145"/><path d="M80 300V160a20 20 0 0 1 40 0v140"/></g><circle cx="100" cy="64" r="6" fill="rgba(255,255,255,.5)"/>',
    diamond: '<g fill="none" stroke="rgba(255,255,255,.32)" stroke-width="2"><rect x="60" y="50" width="80" height="80" transform="rotate(45 100 90)"/><rect x="75" y="65" width="50" height="50" transform="rotate(45 100 90)"/></g><rect x="88" y="78" width="24" height="24" transform="rotate(45 100 90)" fill="rgba(255,255,255,.36)"/>',
    dunes: '<circle cx="140" cy="88" r="30" fill="rgba(255,236,200,.6)"/><path d="M0 178 C50 158 90 172 130 184 S190 168 200 172 V300 H0z" fill="rgba(0,0,0,.18)"/><path d="M0 214 C60 194 110 214 150 222 S195 208 200 210 V300 H0z" fill="rgba(0,0,0,.26)"/>'
  };
  const poster = (f, cls = '') => `<div class="poster ${cls}" dir="ltr" style="--p1:${f.pal[0]};--p2:${f.pal[1]}" aria-hidden="true"><svg class="motif" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice">${MOTIF[f.motif]}</svg><span class="pt">${esc(f.title)}</span><span class="py">${f.year}</span></div>`;
  const duneScene = () => `<svg viewBox="0 0 1600 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><linearGradient id="dsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A0A10"/><stop offset=".55" stop-color="#7A2219"/><stop offset="1" stop-color="#D9773F"/></linearGradient>
<radialGradient id="dsun"><stop offset="0" stop-color="#FFE2A8"/><stop offset=".55" stop-color="#F6B25E" stop-opacity=".7"/><stop offset="1" stop-color="#F6B25E" stop-opacity="0"/></radialGradient>
<linearGradient id="dd1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C4643A"/><stop offset="1" stop-color="#9A4228"/></linearGradient>
<linearGradient id="dd2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9C3F26"/><stop offset="1" stop-color="#6E2519"/></linearGradient>
<linearGradient id="dd3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6A2418"/><stop offset="1" stop-color="#3E140F"/></linearGradient>
<linearGradient id="dd4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A120F"/><stop offset="1" stop-color="#1A0A0E"/></linearGradient></defs>
<rect width="1600" height="700" fill="url(#dsky)"/>
<circle cx="1120" cy="360" r="270" fill="url(#dsun)" opacity=".6"/><circle cx="1120" cy="360" r="112" fill="#FBD08A"/>
<circle cx="1330" cy="150" r="26" fill="#F7E6CC" opacity=".8"/><circle cx="1392" cy="198" r="11" fill="#F7E6CC" opacity=".6"/>
<path d="M0 430 C220 380 380 400 560 425 C760 452 900 372 1120 388 C1300 400 1450 440 1600 420 V700 H0z" fill="url(#dd1)"/>
<path d="M0 430 C220 380 380 400 560 425 C760 452 900 372 1120 388 C1300 400 1450 440 1600 420" fill="none" stroke="#F2B07A" stroke-opacity=".5" stroke-width="2"/>
<path d="M0 500 C180 470 330 455 520 488 C700 520 860 470 1040 462 C1240 454 1400 500 1600 482 V700 H0z" fill="url(#dd2)"/>
<path d="M0 500 C180 470 330 455 520 488 C700 520 860 470 1040 462 C1240 454 1400 500 1600 482" fill="none" stroke="#E08A5C" stroke-opacity=".45" stroke-width="2"/>
<g fill="#2A0D0C"><path d="M1052 463 l3-16 h4 l3 16z"/><circle cx="1057" cy="443" r="3.2"/><path d="M1074 465 l2.6-13 h3.4 l2.6 13z"/><circle cx="1078.3" cy="448.5" r="2.7"/></g>
<path d="M0 575 C260 540 420 560 640 590 C860 620 1040 548 1260 556 C1420 562 1520 590 1600 584 V700 H0z" fill="url(#dd3)"/>
<path d="M0 650 C300 620 600 640 900 660 C1150 676 1400 640 1600 650 V700 H0z" fill="url(#dd4)"/></svg>`;

  /* ---------- Small components ---------- */
  const ageBadge = f => `<span class="badge">${f.age === 'all' ? t('age.all') : f.age + '+'}</span>`;
  const stars = f => `<span class="stars" role="img" aria-label="${t('film.ratingAria', { score: fmtScore(f.rating) })}">${icStar}<span aria-hidden="true">${fmtScore(f.rating)}</span></span>`;
  const verBadge = s => `<span class="badge" title="${t('ver.' + s.ver + 'L')}">${t('ver.' + s.ver)}</span>`;
  const fmtBadge = fmt => `<span class="badge solid">${fmt}</span>`;
  const filmBySlug = slug => D.films.find(f => f.slug === slug);
  const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('');
  const groupBy = (arr, fn) => arr.reduce((m, x) => { const k = fn(x); (m[k] = m[k] || []).push(x); return m; }, {});
  function cinemaOptions(sel, allLabel, city) {
    return `<option value="">${allLabel}</option>` + D.cinemas.map((c, i) => (city && c.city !== city ? '' : `<option value="${i}"${String(sel) === String(i) ? ' selected' : ''}>${esc(c.name)}</option>`)).join('');
  }
  const wlTag = f => (S.me && S.me.watch.includes(f.slug) ? `<span class="wl-tag">${ic('bookmark', 'fill')}<span>${t('wl.badge')}</span></span>` : '');
  const why = text => `<span class="reason">${ic('spark')}<span>${esc(text)}</span></span>`;
  function filmCard(f, extra = '', inRow = false) {
    const info = inRow ? '' : `<span class="fc-meta">${genresText(f, 1)} · ${dur(f.rt)}</span><span class="fc-row">${ageBadge(f)}${stars(f)}</span>`;
    return `<a class="fcard" href="#film-${f.slug}">${poster(f)}<span class="fc-title">${esc(f.title)}</span>${wlTag(f)}${info}${extra}</a>`;
  }
  function dayChips(sel, scope, has) {
    return DAYS.map(d => `<button type="button" class="dchip${has(d) ? '' : ' none'}" data-act="day" data-scope="${scope}" data-day="${d}" aria-pressed="${d === sel}"><span class="dw">${dayShort(d)}</span><span class="dd">${dfmt(d, { day: 'numeric', month: 'short' })}</span></button>`).join('');
  }
  function timeChip(s) {
    const p = price(priceOf(s, 'seat')), full = almostFull(s);
    const label = t('film.timeAria', { time: hm(s.t), format: s.fmt, version: t('ver.' + s.ver + 'L'), price: p }) + (full ? ', ' + t('film.almostFull') : '');
    return `<a class="tchip" href="#seats-${s.id}" aria-label="${esc(label)}"><span class="tt">${hm(s.t)}</span><span class="ts">${t('film.from', { price: p })}</span>${full ? `<span class="tag">${ic('alert')}${t('film.almostFull')}</span>` : ''}</a>`;
  }
  function versionGroups(list) {
    const g = groupBy(list, s => s.fmt + '|' + s.ver);
    return Object.keys(g).sort().map(k => {
      const ss = g[k].sort((a, b) => a.t - b.t);
      return `<div class="vgroup"><p class="vlabel">${fmtBadge(ss[0].fmt)}${verBadge(ss[0])}<span>${t('ver.' + ss[0].ver + 'L')}</span></p><div class="tchips">${ss.map(timeChip).join('')}</div></div>`;
    }).join('');
  }
  const tabBtn = (scope, k, label, cur) => `<button type="button" role="tab" id="tab-${k}" aria-controls="tp" aria-selected="${k === cur}" tabindex="${k === cur ? 0 : -1}" data-act="tab" data-scope="${scope}" data-tab="${k}">${label}</button>`;
  function steps(cur) {
    return `<ol class="steps" aria-label="${t('steps.label')}">${[['seats', 1], ['pay', 2], ['ticket', 3]].map(([k, n]) => `<li class="${n < cur ? 'done' : ''}"${n === cur ? ' aria-current="step"' : ''}><span class="n">${n < cur ? ic('check') : n}</span>${t('steps.' + k)}</li>`).join('')}</ol>`;
  }

  /* ---------- D2 customer: profile, bookings, watchlist, ratings (demo data, kept in memory) ---------- */
  const REF_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const newRef = seed => { const r = rng(String(seed)); let x = 'SC-'; for (let i = 0; i < 6; i++) x += REF_CHARS[Math.floor(r() * REF_CHARS.length)]; return x; };
  const fullName = (me = S.me) => `${me.first} ${me.last}`;
  const myInitials = () => (S.me.first.slice(0, 1) + S.me.last.slice(0, 1)).toUpperCase();
  const cinemaIdx = slug => D.cinemas.findIndex(c => c.slug === slug);
  const bkStart = b => b.d * 1440 + b.t; // minutes from today 00:00, Tunis time
  const bkEnd = b => bkStart(b) + D.films[b.fi].rt + 20; // runtime plus pre-show (BR-06)
  const bkPeople = b => b.seats.reduce((n, x) => n + (x.k === 'couple' ? 2 : 1), 0);
  const bkUpcoming = b => b.status === 'confirmed' && bkEnd(b) > nowMin();
  const bkCanCancel = b => b.status === 'confirmed' && !b.used && bkStart(b) - 180 >= nowMin(); // BR-04
  const bkFeedbackOpen = b => b.status === 'confirmed' && !bkUpcoming(b) && !b.feedback && nowMin() - bkEnd(b) <= 7 * 1440; // BR-13
  const bookingByRef = ref => (S.me ? S.me.bookings.find(b => b.ref === ref) : null);
  function makeBooking(o) {
    const pr = D.prices[D.cinemas[o.ci].prices][o.fmt];
    const seats = o.seats.map(x => (typeof x === 'string' ? { id: x, k: 'seat' } : x)).map(x => Object.assign({ p: pr[x.k === 'couple' ? 1 : 0] + (o.bump ? (x.k === 'couple' ? 4 : 2) : 0) }, x));
    return Object.assign({ status: 'confirmed', reason: null, used: null, feedback: null, cancelled: null }, o, { seats, total: seats.reduce((n, x) => n + x.p, 0) });
  }
  const bookingFromShow = (s, cells, ref, bump) => makeBooking({ ref, bump, sid: s.id, fi: s.fi, ci: s.ci, sn: s.sn, fmt: s.fmt, ver: s.ver, d: s.d, t: s.t,
    seats: cells.map(c => ({ id: c.id, k: c.k === 'couple' ? 'couple' : 'seat' })) });
  // A show today that starts in about 1 h 45 min, inside the 3-hour cancellation limit.
  function soonSlot() { let m = Math.ceil((nowMin() + 105) / 15) * 15, d = 0; if (m >= 1440) { d = 1; m -= 1440; } return { d, t: m }; }
  // Two demo accounts: a new customer (nothing yet, email not confirmed) and a returning one with history.
  function persona(kind, email) {
    const me = { first: 'Karim', last: 'Mansour', email: 'karim.mansour@example.com', verified: false, genres: [], watch: [], ratings: {}, bookings: [], asked: false, phone: '', codes: 'email' };
    if (kind !== 'returning') return me;
    Object.assign(me, { first: 'Yasmine', last: 'Trabelsi', email: email || 'yasmine.trabelsi@example.com', verified: true, genres: ['scifi', 'thriller'], phone: '98123456', codes: 'sms',
      watch: ['interstellar', 'the-godfather'], asked: true, ratings: { inception: { stars: 5, review: '' }, barbie: { stars: 3, review: '' } } });
    const fi = slug => filmBySlug(slug).i, ci = cinemaIdx;
    const dune = SHOWS.filter(x => x.fi === fi('dune-part-two') && x.fmt === 'IMAX' && x.d >= 1 && x.t >= 18 * 60).sort((a, b) => a.d - b.d || a.t - b.t)[0];
    if (dune) { const run = bestRuns(dune, 2)[0]; if (run) { run.cells.forEach(c => seatsOf(dune).others.set(c.id, 'booked')); me.bookings.push(bookingFromShow(dune, run.cells, 'SC-7KQ4M2')); } }
    const soon = soonSlot();
    me.bookings.push(
      makeBooking({ ref: 'SC-3MD9PA', fi: fi('inside-out-2'), ci: ci('cine-jamil'), sn: 2, fmt: '2D', ver: 'vf', d: soon.d, t: soon.t, seats: ['E5', 'E6', 'E7'] }),
      makeBooking({ ref: 'SC-H2WQ8T', fi: fi('oppenheimer'), ci: ci('pathe-azur-city'), sn: 5, fmt: '2D', ver: 'vost', d: -2, t: 20 * 60 + 30, seats: ['F7', 'F8'], used: '20:12' }),
      makeBooking({ ref: 'SC-K8RV3N', fi: fi('top-gun-maverick'), ci: ci('pathe-sousse'), sn: 2, fmt: '3D', ver: 'vost', d: -4, t: 20 * 60, seats: ['H4', 'H5'], status: 'cancelled', reason: 'cinema', cancelled: -5 }),
      makeBooking({ ref: 'SC-P4TJ6E', fi: fi('inception'), ci: ci('pathe-tunis-city'), sn: 1, fmt: 'IMAX', ver: 'vost', d: -6, t: 21 * 60, seats: ['G10', 'G11'], used: '20:41', feedback: { score: 4, reasons: ['temperature'], comment: '' } }),
      makeBooking({ ref: 'SC-9BXF2M', fi: fi('knives-out'), ci: ci('le-colisee'), sn: 1, fmt: '2D', ver: 'vost', d: 3, t: 19 * 60, seats: ['C4', 'C5'], status: 'cancelled', reason: 'customer', cancelled: -1 }),
      makeBooking({ ref: 'SC-W6ZA4C', fi: fi('barbie'), ci: ci('pathe-sousse'), sn: 4, fmt: '2D', ver: 'vost', d: -12, t: 18 * 60 + 15, seats: [{ id: 'J4', k: 'couple' }], used: '18:02' })
    );
    return me;
  }
  // A stand-in QR code: 25×25 modules with the three finder squares, made from the reference so it never changes.
  function qrSvg(ref) {
    const N = 25, r = rng('qr' + ref), on = [], res = [];
    for (let y = 0; y < N; y++) { on.push(Array(N).fill(0)); res.push(Array(N).fill(false)); }
    const mark = (x, y, v) => { if (x >= 0 && y >= 0 && x < N && y < N) { on[y][x] = v; res[y][x] = true; } };
    [[0, 0], [N - 7, 0], [0, N - 7]].forEach(([x0, y0]) => { for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) { const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3)); mark(x0 + x, y0 + y, ring === 3 || ring <= 1 ? 1 : 0); } });
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const ring = Math.max(Math.abs(x), Math.abs(y)); mark(18 + x, 18 + y, ring === 1 ? 0 : 1); }
    for (let i = 8; i < N - 8; i++) { mark(i, 6, i % 2 ? 0 : 1); mark(6, i, i % 2 ? 0 : 1); }
    let d = '';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (!res[y][x]) on[y][x] = r() < 0.5 ? 1 : 0; if (on[y][x]) d += `M${x} ${y}h1v1h-1z`; }
    return `<svg class="qr" viewBox="0 0 ${N} ${N}" role="img" aria-label="${esc(t('tk.qr', { ref }))}" shape-rendering="crispEdges"><path fill="#000" d="${d}"/></svg>`;
  }
  const bkWhen = b => `${dfmt(b.d, { weekday: 'long', day: 'numeric', month: 'long' })} · ${hm(b.t)}`;
  function bkSeatLines(b) {
    const g = groupBy(b.seats, x => x.k);
    return Object.keys(g).map(k => `<span><bdi>${g[k].map(x => x.id).join(', ')}</bdi> · ${t(k === 'couple' ? 'seat.couple' : 'seat.std')}</span>`).join('');
  }
  // BR-04: free cancellation until 3 hours before the start.
  function cancelRule(b) {
    if (b.status !== 'confirmed' || b.used || !bkUpcoming(b)) return '';
    if (!bkCanCancel(b)) return t('tk.cancelClosed');
    const cut = bkStart(b) - 180, d = Math.floor(cut / 1440);
    return t('tk.cancelUntil', { time: `<span class="num">${d === b.d ? '' : dayLong(d) + ' · '}${hm(cut - d * 1440)}</span>` });
  }
  function qrBlock(b) {
    if (b.status === 'cancelled') return `<div class="tk-void">${ic('xcircle')}<strong>${t('tk.void')}</strong></div>`;
    if (bkUpcoming(b)) return `<div class="qr-tile">${qrSvg(b.ref)}</div>`;
    return `<div class="qr-tile dim">${qrSvg(b.ref)}</div><p class="tk-stamp">${b.used ? `${ic('check', 's16')}<span>${t('tk.used', { time: `<span class="num">${b.used}</span>` })}</span>` : t('tk.ended')}</p>`;
  }
  function ticketCard(b) {
    const f = D.films[b.fi], c = D.cinemas[b.ci];
    return `<article class="ticket card" aria-labelledby="tk-film">
  <div class="tk-top">${poster(f)}<div><h2 class="h3" id="tk-film">${esc(f.title)}</h2><div class="meta">${ageBadge(f)}${fmtBadge(b.fmt)}${verBadge(b)}</div></div></div>
  <div class="tk-body">
    <div class="tk-qr">${qrBlock(b)}<p class="tk-ref"><span class="small muted">${t('tk.ref')}</span><strong dir="ltr">${b.ref}</strong></p>${bkUpcoming(b) ? `<p class="small muted tk-hint">${ic('sun', 's16')}<span>${t('tk.bright')}</span></p>` : ''}</div>
    <dl class="dl"><dt>${t('co.cinema')}</dt><dd>${esc(c.name)}</dd><dt>${t('co.screen')}</dt><dd>${t('film.screen', { n: b.sn })}</dd><dt>${t('co.when')}</dt><dd class="num">${bkWhen(b)}</dd>
      <dt>${t('co.seats')}</dt><dd class="tk-seats">${bkSeatLines(b)}</dd><dt>${t('tk.people')}</dt><dd>${tp('peopleN', bkPeople(b))}</dd><dt>${t('tk.paid')}</dt><dd class="num">${price(b.total)}</dd></dl>
  </div></article>`;
  }
  const syncVisitor = () => { const el = document.getElementById('pvisitor'); if (el) el.value = S.visitor; };
  function signIn(me, kind) { S.me = me; S.signedIn = true; S.email = me.email; S.visitor = kind; S.chat = freshChat(me); clearPayment(); syncVisitor(); }
  function signOut() { S.me = null; S.signedIn = false; S.email = ''; S.visitor = 'guest'; S.chat = freshChat(); clearPayment(); syncVisitor(); }
  function clearPayment() { S.card = { num: '', exp: '', cvc: '' }; S.code = null; S.codeTyped = ''; S.payErr = null; }
  const verifyBanner = () => (S.me && !S.me.verified ? `<div class="banner"><span class="bico" aria-hidden="true">${ic('mail')}</span><div class="bb"><strong>${t('ver.banner')}</strong><p class="small muted">${esc(t('ver.bannerBody', { email: S.me.email }))}</p></div><button type="button" class="btn secondary sm" data-act="resend">${t('ver.resend')}</button></div>` : '');
  const ACCT_LINKS = [['tickets', 'ticket', 'nav.tickets'], ['watchlist', 'bookmark', 'nav.watchlist'], ['account', 'user', 'nav.account']];
  const idBlock = () => `<p class="pop-id"><strong>${esc(fullName())}</strong><span class="small muted">${esc(S.me.email)}</span></p>`;
  function acctMenu() {
    return `<div class="acct-wrap desk"><button type="button" class="avatar-btn" data-act="acct-pop" aria-haspopup="true" aria-expanded="false" aria-controls="acct-pop" aria-label="${esc(t('acct.menu', { name: fullName() }))}"><span class="avatar" aria-hidden="true">${esc(myInitials())}</span>${ic('chev-down', 's16')}</button>
  <div class="pop acct-pop" id="acct-pop" hidden>${idBlock()}${ACCT_LINKS.map(([h, i, k]) => `<a class="mitem start" href="#${h}" data-act="pop-close">${ic(i)}<span>${t(k)}</span></a>`).join('')}
  <hr class="pop-sep"><button type="button" class="mitem start" data-act="signout">${ic('logout')}<span>${t('acct.signOut')}</span></button></div></div>`;
  }
  const menuAccount = () => `<div class="mgroup">${idBlock()}<nav class="mnav" aria-label="${t('nav.account')}">${ACCT_LINKS.map(([h, , k]) => `<a href="#${h}" data-act="menu-go">${t(k)}${ic('chev-end')}</a>`).join('')}</nav></div>`;

  /* ---------- Recommendations (docs/05 Part A: the same signals and reasons, with simplified numbers) ---------- */
  const isCandidate = f => f.status === 'now' || (f.status === 'soon' && f.soon <= 30);
  const jacc = (a, b) => { const B = new Set(b), inter = a.filter(x => B.has(x)).length; return inter / new Set([...a, ...b]).size; };
  const popOf = f => { const i = NOW_FILMS.indexOf(f); return i < 0 ? 0 : 1 - i / NOW_FILMS.length; };
  const simParts = (a, b) => ({ dir: a.dir.some(d => b.dir.includes(d)) ? 3 : 0, rest: Math.min(3, a.cast.filter(c => b.cast.includes(c)).length) + jacc(a.g, b.g) * 4 });
  const watchedFilms = me => [...new Set(me.bookings.filter(b => b.status === 'confirmed' && !bkUpcoming(b)).map(b => D.films[b.fi]))];
  const gname = g => { const n = D.genres[g][S.lang]; return S.lang === 'en' || S.lang === 'fr' ? n.toLocaleLowerCase(LOC[S.lang]) : n; };
  // Each signal adds to the score and offers a reason; the strongest reason is shown (A3, A4).
  function recommend(me) {
    const seen = watchedFilms(me), booked = new Set(me.bookings.filter(bkUpcoming).map(b => b.fi));
    const liked = seen.filter(f => !me.ratings[f.slug] || me.ratings[f.slug].stars >= 3);
    const scored = D.films.filter(f => isCandidate(f) && !seen.includes(f) && !booked.has(f.i)).map(f => {
      const sig = [];
      if (me.watch.includes(f.slug)) sig.push([5, t('rc.wl')]);
      let best = null;
      const stars = l => (me.ratings[l.slug] ? me.ratings[l.slug].stars : 3.5); // ties go to the film rated higher
      liked.forEach(l => { const q = simParts(f, l), v = q.dir + q.rest; if (v > 0 && (!best || v > best.v || (v === best.v && stars(l) > stars(best.l)))) best = { v, q, l }; });
      if (best) {
        const r = me.ratings[best.l.slug];
        sig.push([best.v, best.q.dir >= best.q.rest ? t('rc.dir', { director: best.l.dir.find(d => f.dir.includes(d)), film: best.l.title })
          : r && r.stars >= 4 ? t('rc.rated', { film: best.l.title, n: r.stars }) : t('rc.watched', { film: best.l.title })]);
      }
      const fav = f.g.filter(g => me.genres.includes(g));
      if (fav.length) sig.push([2 * fav.length, t('rc.genre', { genre: gname(fav[0]) })]);
      if (popOf(f) > 0) sig.push([popOf(f) * 1.5, t('home.reason', { cinema: D.cinemas[TOP_CINEMA[f.i]].name })]);
      sig.push([clamp((f.rating - 3) / 2, 0, 1), t('rc.qual')]);
      sig.sort((a, b) => b[0] - a[0]);
      return { f, score: sig.reduce((n, x) => n + x[0], 0), why: sig[0][1] };
    }).sort((a, b) => b.score - a.score);
    const perGenre = {}, top = [];
    for (const x of scored) { const g = x.f.g[0]; perGenre[g] = (perGenre[g] || 0) + 1; if (perGenre[g] <= 3) top.push(x); if (top.length === 10) break; }
    return top;
  }
  // Film page: film-to-film similarity only (director, cast, genres), for every visitor (A6).
  const similarTo = f => D.films.filter(x => x !== f && isCandidate(x)).map(x => { const q = simParts(x, f); return { f: x, v: q.dir + q.rest }; })
    .filter(x => x.v > 0).sort((a, b) => b.v - a.v || b.f.rating - a.f.rating).slice(0, 8);

  /* ---------- Header and footer ---------- */
  function holdChip(r) {
    const h = S.hold;
    if (!h || !h.seats.length || r.name === 'checkout' || (r.name === 'seats' && r.s.id === h.sid)) return '';
    const time = mmss(leftSec());
    return `<a class="holdchip${leftSec() <= 120 ? ' warn' : ''}" href="#seats-${h.sid}" data-timer-wrap data-hold-chip aria-label="${t('hold.aria', { time })}">${ic('clock', 's16')}<span data-timer>${time}</span><span class="hc-n desk">· ${tp('seatsN', h.seats.length)}</span></a>`;
  }
  const themeLabel = () => t(S.theme === 'dark' ? 'hdr.toLight' : 'hdr.toDark');
  function header(r) {
    const sec = ['films', 'film'].includes(r.name) ? 'films' : ['cinemas', 'cinema'].includes(r.name) ? 'cinemas' : '';
    const nav = k => `<a href="#${k}"${sec === k ? ' aria-current="page"' : ''}><span>${t('nav.' + k)}</span></a>`;
    const account = S.signedIn ? acctMenu() : r.auth ? '' : `<button type="button" class="btn secondary sm desk" data-act="signin">${t('hdr.signIn')}</button>`;
    return `<button type="button" class="skip" data-act="skip">${t('hdr.skip')}</button>
<header class="hdr"><div class="wrap hdr-in">
  <a class="logo" href="#home" aria-label="Smart Cinema">${logo()}${wordmark()}</a>
  <nav class="hnav" aria-label="${t('nav.main')}">${nav('films')}${nav('cinemas')}</nav>
  <div class="hact">${holdChip(r)}
    <div class="lang-wrap desk"><button type="button" class="btn ghost sm" data-act="lang-pop" aria-haspopup="true" aria-expanded="false" aria-controls="lang-pop" aria-label="${t('hdr.language')}: ${LANGS[S.lang]}">${ic('globe')}<span>${S.lang.toUpperCase()}</span>${ic('chev-down', 's16')}</button>
      <div class="pop" id="lang-pop" hidden>${Object.keys(LANGS).map(k => `<button type="button" class="mitem" data-act="set-lang" data-lang="${k}" lang="${k}" aria-pressed="${S.lang === k}"><span>${LANGS[k]}</span>${S.lang === k ? ic('check') : ''}</button>`).join('')}</div></div>
    <button type="button" class="ibtn desk" data-act="theme" aria-label="${themeLabel()}" title="${themeLabel()}">${ic(S.theme === 'dark' ? 'sun' : 'moon')}</button>
    ${account}
    <button type="button" class="ibtn mob" data-act="menu" aria-label="${t('hdr.menu')}">${ic('menu')}</button>
  </div></div></header>`;
  }
  function footer() {
    return `<footer class="ftr"><div class="wrap"><div class="ftr-in">
  <div><a class="logo" href="#home" aria-label="Smart Cinema">${logo()}${wordmark()}</a><p class="demo small muted">${t('foot.demo')}</p></div>
  <nav aria-labelledby="ft-ex"><h2 class="fh" id="ft-ex">${t('foot.explore')}</h2><a href="#films">${t('nav.films')}</a><a href="#cinemas">${t('nav.cinemas')}</a></nav>
  <div class="flangs"><h2 class="fh">${t('hdr.language')}</h2>${Object.keys(LANGS).map(k => `<button type="button" data-act="set-lang" data-lang="${k}" lang="${k}" aria-pressed="${S.lang === k}">${LANGS[k]}</button>`).join('')}</div>
</div><p class="fbot small muted">© 2026 Smart Cinema</p></div></footer>`;
  }

  /* ---------- Page: home (marketing home) ---------- */
  function rowSection(id, title, items) {
    return `<section class="sec wrap" aria-labelledby="${id}-t"><div class="sec-h"><h2 class="h2" id="${id}-t">${title}</h2><div class="sc-btns">
  <button type="button" class="ibtn bordered" data-act="scroll" data-target="row-${id}" data-dir="-1" aria-label="${t('common.prev')}">${ic('chev-start')}</button>
  <button type="button" class="ibtn bordered" data-act="scroll" data-target="row-${id}" data-dir="1" aria-label="${t('common.next')}">${ic('chev-end')}</button></div></div>
  <div class="rowsc" id="row-${id}" tabindex="0" role="region" aria-labelledby="${id}-t">${items}</div></section>`;
  }
  function pageHome() {
    const f = filmBySlug(D.featured);
    const now = [...NOW_FILMS].sort((a, b) => b.year - a.year || a.i - b.i).slice(0, 12);
    const reason = x => `<span class="reason">${ic('spark')}<span>${t('home.reason', { cinema: esc(D.cinemas[TOP_CINEMA[x.i]].name) })}</span></span>`;
    return `<section class="hero" aria-labelledby="hero-t">
  <div class="hero-art" aria-hidden="true">${duneScene()}</div>
  <div class="wrap hero-in">
    <span class="pill">${ic('spark', 's16')}${t('home.badge')}</span>
    <h1 class="display" id="hero-t">${esc(f.title)}</h1>
    <p class="meta"><span>${f.year}</span><span aria-hidden="true">·</span><span>${dur(f.rt)}</span>${ageBadge(f)}<span aria-hidden="true">·</span><span>${genresText(f)}</span></p>
    <p class="lead">${esc(f.syn[S.lang])}</p>
    <div class="btn-row"><a class="btn primary lg" href="#film-${f.slug}">${t('home.book')}</a><button type="button" class="btn onmedia lg" data-act="trailer" data-film="${f.slug}">${icPlay()}${t('home.trailer')}</button></div>
  </div></section>
<div class="wrap quick-wrap"><form class="quick card" data-form="quick" aria-labelledby="qk-t">
  <h2 class="h3" id="qk-t">${t('home.quick')}</h2>
  <div class="field"><label for="qk-c">${t('home.cinema')}</label><select class="sel" id="qk-c">${cinemaOptions(S.cinemaPref, t('home.allCinemas'))}</select></div>
  <div class="field"><label for="qk-d">${t('home.date')}</label><select class="sel" id="qk-d"><option value="">${t('home.anyDate')}</option>${DAYS.map(d => `<option value="${d}">${dayLong(d)}</option>`).join('')}</select></div>
  <button class="btn secondary" type="submit">${ic('search')}${t('home.find')}</button>
</form></div>
<section class="sec wrap" aria-labelledby="now-t"><div class="sec-h"><h2 class="h2" id="now-t">${t('home.now')}</h2><a class="seeall" href="#films">${t('home.seeAll')}${ic('chev-end', 's16')}</a></div>
  <div class="grid">${now.map(x => filmCard(x)).join('')}</div></section>
${S.me ? rowSection('rec', t('rc.title'), recommend(S.me).map(x => filmCard(x.f, why(x.why), true)).join('')) : rowSection('pop', t('home.popular'), NOW_FILMS.slice(0, 8).map(x => filmCard(x, reason(x), true)).join(''))}
${rowSection('soon', t('home.soon'), D.films.filter(x => x.status === 'soon').map(x => filmCard(x, `<span class="fc-meta">${t('home.from', { date: releaseDate(x) })}</span>`, true)).join(''))}`;
  }

  /* ---------- Page: films (product listing) ---------- */
  const hasShowFilters = F => F.city || F.cinema !== '' || F.day != null || F.formats.length || F.versions.length;
  function filmMatches(f) {
    const F = S.filters;
    if (f.status !== F.tab) return false;
    if (F.q.trim()) { const q = norm(F.q.trim()); if (!norm([f.title, ...f.dir, ...f.cast].join(' ')).includes(q)) return false; }
    if (F.genres.length && !F.genres.some(g => f.g.includes(g))) return false;
    if (!hasShowFilters(F)) return true;
    if (f.status === 'soon') return false;
    return BY_FILM[f.i].some(s => upcoming(s) && (F.cinema === '' || s.ci === +F.cinema) && (!F.city || D.cinemas[s.ci].city === F.city) &&
      (F.day == null || s.d === F.day) && (!F.formats.length || F.formats.includes(s.fmt)) && (!F.versions.length || F.versions.includes(s.ver)));
  }
  function activeFilters() {
    const F = S.filters, out = [];
    if (F.city) out.push(['city', F.city, D.cities[F.city][S.lang]]);
    if (F.cinema !== '') out.push(['cinema', F.cinema, D.cinemas[F.cinema].name]);
    if (F.day != null) out.push(['day', F.day, dayLong(F.day)]);
    F.genres.forEach(g => out.push(['genres', g, D.genres[g][S.lang]]));
    F.formats.forEach(x => out.push(['formats', x, x]));
    F.versions.forEach(v => out.push(['versions', v, t('ver.' + v)]));
    return out;
  }
  function filmChipsHTML() {
    const a = activeFilters();
    if (!a.length) return '';
    return `<div class="achips">${a.map(([k, v, n]) => `<button type="button" class="chip rm" data-act="chip-rm" data-k="${k}" data-v="${esc(v)}" aria-label="${esc(t('films.remove', { name: n }))}">${esc(n)}${ic('close')}</button>`).join('')}<button type="button" class="btn ghost sm" data-act="clear-filters">${t('films.clearAll')}</button></div>`;
  }
  function filmGridHTML(list) {
    if (!list.length) return `<div class="empty"><span class="ico">${ic('search')}</span><h2 class="h3">${t('films.empty')}</h2><p>${t('films.emptyBody')}</p><button type="button" class="btn secondary" data-act="clear-filters">${t('films.clear')}</button></div>`;
    return `<div class="grid">${list.map(f => filmCard(f, f.status === 'soon' ? `<span class="fc-meta">${t('home.from', { date: releaseDate(f) })}</span>` : '')).join('')}</div>`;
  }
  function pageFilms() {
    const F = S.filters, list = D.films.filter(filmMatches), n = activeFilters().length;
    return `<div class="wrap page">
  <div class="ph"><h1 class="h1">${t('films.title')}</h1><p>${t('films.desc')}</p></div>
  <div class="seg" role="group" aria-label="${t('films.view')}">
    <button type="button" data-act="ftab" data-tab="now" aria-pressed="${F.tab === 'now'}">${t('films.tabNow')}</button>
    <button type="button" data-act="ftab" data-tab="soon" aria-pressed="${F.tab === 'soon'}">${t('films.tabSoon')}</button></div>
  <div class="toolbar">
    <div class="search"><label class="flabel" for="q">${t('films.search')}</label><div class="sinput">${ic('search')}<input class="inp" id="q" type="search" value="${esc(F.q)}" placeholder="${t('films.searchPh')}" autocomplete="off"><span class="kbd" aria-hidden="true">/</span></div></div>
    <button type="button" class="btn secondary fbtn" data-act="filters" id="fbtn">${ic('filter')}${t('films.filters')}<span class="cnt" id="fcnt"${n ? '' : ' hidden'}>${n}</span></button>
  </div>
  <div id="fchips">${filmChipsHTML()}</div>
  <p class="count" id="fcount" aria-live="polite">${tp('filmsN', list.length)}</p>
  <div id="fgrid">${filmGridHTML(list)}</div>
</div>`;
  }
  function updateFilms() {
    const list = D.films.filter(filmMatches), n = activeFilters().length;
    const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
    set('fchips', filmChipsHTML()); set('fgrid', filmGridHTML(list));
    const c = document.getElementById('fcount'); if (c) c.textContent = tp('filmsN', list.length);
    const b = document.getElementById('fcnt'); if (b) { b.textContent = n; b.hidden = !n; }
    const ap = document.getElementById('fapply'); if (ap) ap.textContent = t('filt.apply', { films: tp('filmsN', list.length) });
  }
  function chipGroup(k, label, opts, act = 'fopt', src = S.filters) {
    return `<fieldset class="fsect" style="border:0;padding:0;margin:0"><legend class="flabel" style="padding:0;margin-bottom:10px">${label}</legend><div class="chips">${opts.map(([v, n]) => `<button type="button" class="chip" data-act="${act}" data-k="${k}" data-v="${v}" aria-pressed="${src[k].includes(v)}">${esc(n)}</button>`).join('')}</div></fieldset>`;
  }
  function filtersBody() {
    const F = S.filters;
    return `<div class="field"><label for="f-city">${t('filt.city')}</label><select class="sel" id="f-city"><option value="">${t('filt.anyCity')}</option>${Object.keys(D.cities).map(k => `<option value="${k}"${F.city === k ? ' selected' : ''}>${D.cities[k][S.lang]}</option>`).join('')}</select></div>
<div class="field"><label for="f-cin">${t('filt.cinema')}</label><select class="sel" id="f-cin">${cinemaOptions(F.cinema, t('home.allCinemas'), F.city)}</select></div>
<div class="field"><label for="f-day">${t('filt.date')}</label><select class="sel" id="f-day"><option value="">${t('home.anyDate')}</option>${DAYS.map(d => `<option value="${d}"${F.day === d ? ' selected' : ''}>${dayLong(d)}</option>`).join('')}</select></div>
${chipGroup('genres', t('filt.genre'), Object.keys(D.genres).map(g => [g, D.genres[g][S.lang]]))}
${chipGroup('formats', t('filt.format'), ['2D', '3D', 'IMAX', '4DX'].map(x => [x, x]))}
${chipGroup('versions', t('filt.version'), [['vost', t('ver.vostL')], ['vf', t('ver.vfL')]])}`;
  }
  function openFilters() {
    const n = D.films.filter(filmMatches).length;
    openLayer({ kind: 'sheet', html: `<div class="grab" aria-hidden="true"></div><div class="lay-h"><h2 class="h3" id="lay-title">${t('films.filters')}</h2><button type="button" class="ibtn" data-act="close" aria-label="${t('common.close')}">${ic('close')}</button></div>
<div class="lay-b" id="fbody">${filtersBody()}</div>
<div class="lay-f"><button type="button" class="btn ghost" data-act="freset">${t('filt.reset')}</button><button type="button" class="btn primary" data-act="close" id="fapply">${t('filt.apply', { films: tp('filmsN', n) })}</button></div>` });
  }

  /* ---------- Page: film (detail) ---------- */
  const filmDays = (f, ci) => d => BY_FILM[f.i].some(s => s.d === d && upcoming(s) && (ci === '' || s.ci === +ci));
  function filmShowtimes(f) {
    if (f.status === 'soon') return `<div class="notice card"><span class="ico">${ic('clock')}</span><div><h2 class="h3">${t('film.soonTitle', { date: releaseDate(f) })}</h2><p class="muted" style="margin-top:4px">${t('film.soonBody')}</p></div></div>`;
    const ci = S.cinemaPref, has = filmDays(f, ci);
    if (S.film.day == null) S.film.day = DAYS.find(has) ?? 0;
    const day = S.film.day;
    const list = BY_FILM[f.i].filter(s => s.d === day && upcoming(s) && (ci === '' || s.ci === +ci));
    const byC = groupBy(list, s => s.ci);
    const groups = Object.keys(byC).sort((a, b) => a - b).map(k => {
      const c = D.cinemas[k];
      return `<section class="cgroup card" aria-labelledby="cg-${k}"><header><h3 class="h3" id="cg-${k}"><a class="plain" href="#cinema-${c.slug}">${esc(c.name)}</a></h3><span class="muted">${cityName(c)}</span></header>${versionGroups(byC[k])}</section>`;
    }).join('');
    return `<div class="pickers">
  <div class="field"><label for="fc-cin">${t('home.cinema')}</label><select class="sel" id="fc-cin">${cinemaOptions(ci, t('home.allCinemas'))}</select></div>
  <div class="field"><span class="flabel" id="dlab">${t('filt.date')}</span><div class="dstrip" role="group" aria-labelledby="dlab">${dayChips(day, 'film', has)}</div></div>
</div>
${groups || `<div class="empty"><span class="ico">${ic('clock')}</span><p>${t('film.noShows')}</p></div>`}`;
  }
  function filmAbout(f) {
    return `<div class="about"><div>
  <h2 class="h3">${t('film.synopsis')}</h2><p class="syn" style="margin-top:8px">${esc(f.syn[S.lang])}</p>
  ${f.cast.length ? `<h2 class="h3" style="margin-top:28px">${t('film.cast')}</h2><div class="castrow">${f.cast.map(p => `<div class="person"><span class="ph-ini" aria-hidden="true">${esc(initials(p))}</span><span>${esc(p)}</span></div>`).join('')}</div>` : ''}
</div><dl class="dl"><dt>${t('film.director')}</dt><dd>${esc(f.dir.join(listSep()))}</dd><dt>${t('film.genres')}</dt><dd>${genresText(f, 9)}</dd><dt>${t('film.runtime')}</dt><dd>${dur(f.rt)}</dd><dt>${t('film.year')}</dt><dd>${f.year}</dd></dl></div>`;
  }
  function pageFilm(r) {
    const f = r.f, tab = S.film.tab;
    const trailerBtn = cls => `<button type="button" class="btn onmedia ${cls}" data-act="trailer" data-film="${f.slug}">${icPlay()}${t('home.trailer')}</button>`;
    const onList = !!(S.me && S.me.watch.includes(f.slug));
    const wlBtn = cls => `<button type="button" class="btn onmedia wl-btn ${cls}" data-act="watch" data-film="${f.slug}" aria-pressed="${onList}">${ic('bookmark', onList ? 'fill' : '')}${t('nav.watchlist')}</button>`;
    const canRate = !!S.me && watchedFilms(S.me).includes(f), mine = canRate ? S.me.ratings[f.slug] : undefined;
    const rateBtn = !canRate ? '' : mine ? `<button type="button" class="btn onmedia sm rt-btn" data-act="rate" data-film="${f.slug}" aria-label="${esc(t('rt.editAria', { film: f.title, n: mine.stars }))}">${icStar}${t('rt.yours', { n: mine.stars })}</button>`
      : `<button type="button" class="btn onmedia sm" data-act="rate" data-film="${f.slug}">${icStar}${t('fm.rate')}</button>`;
    const sims = similarTo(f);
    return `<section class="fhero" style="--p1:${f.pal[0]};--p2:${f.pal[1]}">
  <div class="fhero-art" aria-hidden="true"><svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice">${MOTIF[f.motif]}</svg></div>
  <div class="wrap fhero-in">
    <a class="backlink" href="#films">${ic('arrow-start')}<span>${t('film.back')}</span></a>
    <div class="fh-grid">${poster(f)}
      <div class="fh-info">
        <h1 class="h1">${esc(f.title)}</h1>
        <p class="meta"><span>${f.year}</span><span aria-hidden="true">·</span><span>${dur(f.rt)}</span>${ageBadge(f)}</p>
        <p class="meta">${genresText(f, 9)}</p>
        <p class="meta">${stars(f)}<span>${tp('ratingsN', f.votes, { n: fmtNum(f.votes) })}</span></p>
        <p class="people">${esc(t('film.by', { name: f.dir.join(listSep()) }))}</p>
        ${onList || rateBtn ? `<p class="meta fh-mine">${onList ? wlTag(f) : ''}${rateBtn}</p>` : ''}
        <div class="fh-actions btn-row">${trailerBtn('')}${wlBtn('')}</div>
      </div></div>
    <div class="fh-actions-mob">${trailerBtn('block')}${wlBtn('block')}</div>
  </div></section>
<div class="wrap">
  <div class="tabs" role="tablist" aria-label="${esc(f.title)}">${tabBtn('film', 'show', t('film.tabShow'), tab)}${tabBtn('film', 'about', t('film.tabAbout'), tab)}</div>
  <div role="tabpanel" id="tp" aria-labelledby="tab-${tab}">${tab === 'show' ? filmShowtimes(f) : filmAbout(f)}</div>
</div>
${sims.length ? rowSection('also', t('rc.also'), sims.map(x => filmCard(x.f, why(t('rc.similar', { film: f.title })), true)).join('')) : ''}`;
  }

  /* ---------- Page: cinemas (list) ---------- */
  function cinemaMatches() {
    const q = norm(S.cin.q.trim());
    return D.cinemas.filter(c => (!q || norm([c.name, c.address, ...Object.values(D.cities[c.city])].join(' ')).includes(q)) &&
      (!S.cin.city || c.city === S.cin.city) && S.cin.formats.every(f => cinemaFormats(c).includes(f)));
  }
  const cinFilterCount = () => (S.cin.city ? 1 : 0) + S.cin.formats.length;
  function cinemaRowsHTML() {
    const list = cinemaMatches(), chips = [];
    if (S.cin.city) chips.push(['city', S.cin.city, D.cities[S.cin.city][S.lang]]);
    S.cin.formats.forEach(f => chips.push(['formats', f, f]));
    const chipHtml = chips.length ? `<div class="achips">${chips.map(([k, v, n]) => `<button type="button" class="chip rm" data-act="cchip-rm" data-k="${k}" data-v="${v}" aria-label="${esc(t('films.remove', { name: n }))}">${esc(n)}${ic('close')}</button>`).join('')}<button type="button" class="btn ghost sm" data-act="creset">${t('films.clearAll')}</button></div>` : '';
    const rows = list.map(c => `<a class="frow" href="#cinema-${c.slug}"><span class="nm">${esc(c.name)}</span><span class="sub">${cityName(c)} · ${tp('screensN', c.screens.length)}</span><span class="c-city">${cityName(c)}</span><span class="c-fmt">${cinemaFormats(c).map(f => `<span class="badge">${f}</span>`).join('')}</span><span class="c-scr num">${c.screens.length}</span><span class="chev">${ic('chev-end')}</span></a>`).join('');
    return `${chipHtml}<div class="frame"><div class="fhead" aria-hidden="true"><span>${t('cin.colCinema')}</span><span>${t('cin.colCity')}</span><span>${t('cin.colFormats')}</span><span>${t('cin.colScreens')}</span><span></span></div>
${rows || `<div class="empty" style="border:0;border-radius:0"><span class="ico">${ic('search')}</span><p>${t('cin.empty')}</p><button type="button" class="btn secondary" data-act="creset">${t('films.clear')}</button></div>`}
<div class="pager"><span aria-live="polite">${t('cin.range', { from: list.length ? 1 : 0, to: list.length, n: list.length })}</span><div class="pbtns"><button type="button" class="btn secondary sm" disabled>${ic('chev-start', 's16')}${t('common.prev')}</button><button type="button" class="btn secondary sm" disabled>${t('common.next')}${ic('chev-end', 's16')}</button></div></div></div>`;
  }
  function pageCinemas() {
    const n = cinFilterCount();
    return `<div class="wrap page"><div class="ph"><h1 class="h1">${t('cin.title')}</h1><p>${t('cin.desc')}</p></div>
<div class="toolbar"><div class="search"><label class="flabel" for="cq">${t('films.search')}</label><div class="sinput">${ic('search')}<input class="inp" id="cq" type="search" value="${esc(S.cin.q)}" placeholder="${t('cin.searchPh')}" autocomplete="off"><span class="kbd" aria-hidden="true">/</span></div></div>
<button type="button" class="btn secondary fbtn" data-act="cfilters">${ic('filter')}${t('films.filters')}<span class="cnt" id="ccnt"${n ? '' : ' hidden'}>${n}</span></button></div>
<div id="cres">${cinemaRowsHTML()}</div></div>`;
  }
  function updateCinemas() {
    const el = document.getElementById('cres'); if (el) el.innerHTML = cinemaRowsHTML();
    const b = document.getElementById('ccnt'); if (b) { const n = cinFilterCount(); b.textContent = n; b.hidden = !n; }
  }
  function openCinFilters() {
    openLayer({ kind: 'sheet', html: `<div class="grab" aria-hidden="true"></div><div class="lay-h"><h2 class="h3" id="lay-title">${t('films.filters')}</h2><button type="button" class="ibtn" data-act="close" aria-label="${t('common.close')}">${ic('close')}</button></div>
<div class="lay-b" id="cbody">${cinFiltersBody()}</div>
<div class="lay-f"><button type="button" class="btn ghost" data-act="creset">${t('filt.reset')}</button><button type="button" class="btn primary" data-act="close">${t('common.close')}</button></div>` });
  }
  const cinFiltersBody = () => `<div class="field"><label for="c-city">${t('filt.city')}</label><select class="sel" id="c-city"><option value="">${t('filt.anyCity')}</option>${Object.keys(D.cities).map(k => `<option value="${k}"${S.cin.city === k ? ' selected' : ''}>${D.cities[k][S.lang]}</option>`).join('')}</select></div>
${chipGroup('formats', t('filt.format'), ['2D', '3D', 'IMAX', '4DX'].map(x => [x, x]), 'copt', S.cin)}`;

  /* ---------- Page: cinema (detail) ---------- */
  function cinemaSched(ci) {
    const has = d => SHOWS.some(s => s.ci === ci && s.d === d && upcoming(s));
    if (S.cin.day == null) S.cin.day = DAYS.find(has) ?? 0;
    const day = S.cin.day;
    const list = SHOWS.filter(s => s.ci === ci && s.d === day && upcoming(s));
    const byF = groupBy(list, s => s.fi);
    const rows = Object.keys(byF).sort((a, b) => a - b).map(fi => {
      const f = D.films[fi];
      return `<div class="schedrow"><a href="#film-${f.slug}" tabindex="-1" aria-hidden="true">${poster(f, 'mini')}</a><div><h3 class="h3"><a href="#film-${f.slug}">${esc(f.title)}</a></h3><p class="small muted" style="margin-top:2px">${genresText(f)} · ${dur(f.rt)} · ${f.age === 'all' ? t('age.all') : f.age + '+'}</p>${versionGroups(byF[fi])}</div></div>`;
    }).join('');
    return `<div class="field" style="margin-bottom:16px"><span class="flabel" id="dlab">${t('filt.date')}</span><div class="dstrip" role="group" aria-labelledby="dlab">${dayChips(day, 'cin', has)}</div></div>
${rows ? `<div class="card" style="padding:0 16px">${rows}</div>` : `<div class="empty"><span class="ico">${ic('clock')}</span><p>${t('cin.noShows')}</p></div>`}`;
  }
  function cinemaInfo(c) {
    const pl = D.prices[c.prices];
    const cap = sz => layout(sz).seats.reduce((n, x) => n + units(x), 0);
    return `<div class="infogrid"><section aria-labelledby="pr-t"><h2 class="h3" id="pr-t" style="margin-bottom:8px">${t('cin.prices')}</h2><div class="tblwrap"><table class="tbl"><thead><tr><th scope="col">${t('cin.format')}</th><th scope="col">${t('cin.std')}</th><th scope="col">${t('cin.couple')}</th></tr></thead><tbody>
${Object.keys(pl).map(f => `<tr><th scope="row">${f}</th><td class="num">${price(pl[f][0])}</td><td class="num">${price(pl[f][1])}</td></tr>`).join('')}</tbody></table></div></section>
<section aria-labelledby="sc-t"><h2 class="h3" id="sc-t" style="margin-bottom:8px">${t('cin.screens')}</h2><ul class="scrlist">${c.screens.map((sc, i) => `<li><span>${t('film.screen', { n: i + 1 })}</span><span class="fmts">${fmtBadge(sc[0])}<span class="badge">${tp('seatsN', cap(sc[1]))}</span></span></li>`).join('')}</ul></section></div>`;
  }
  function pageCinema(r) {
    const c = D.cinemas[r.ci], tab = S.cin.tab;
    const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${c.name}, ${D.cities[c.city].en}, Tunisia`);
    return `<div class="wrap"><div class="chead">
  <a class="backlink" href="#cinemas">${ic('arrow-start')}<span>${t('cin.back')}</span></a>
  <h1 class="h1">${esc(c.name)}</h1>
  <p class="meta"><span style="display:inline-flex;align-items:center;gap:6px">${ic('pin', 's16')}${esc(c.address)}</span><a href="${maps}" target="_blank" rel="noopener">${t('cin.map')}${ic('external', 's16')}</a></p>
  <div class="fmts">${cinemaFormats(c).map(f => `<span class="badge">${f}</span>`).join('')}<span class="badge">${tp('screensN', c.screens.length)}</span></div>
</div>
<div class="tabs" role="tablist" aria-label="${esc(c.name)}">${tabBtn('cin', 'sched', t('cin.tabSched'), tab)}${tabBtn('cin', 'info', t('cin.tabInfo'), tab)}</div>
<div role="tabpanel" id="tp" aria-labelledby="tab-${tab}">${tab === 'sched' ? cinemaSched(r.ci) : cinemaInfo(c)}</div></div>`;
  }

  /* ---------- Page: seat map (booking step 1) ---------- */
  function seatAria(s, c, st) {
    return t('seat.aria', { row: c.row, num: c.num, type: t(c.k === 'couple' ? 'seat.couple' : 'seat.std'), price: price(seatPrice(s, c)), state: t('st.' + st) });
  }
  function seatBtn(s, c) {
    const st = stateOf(s, c.id), off = st !== 'free' && st !== 'yours';
    return `<button type="button" class="seat${c.k === 'couple' ? ' couple' : ''} s-${st}" data-act="seat" data-seat="${c.id}" data-r="${c.r}" data-c="${centreOf(c)}" tabindex="-1" aria-pressed="${st === 'yours'}"${off ? ' aria-disabled="true"' : ''} aria-label="${seatAria(s, c, st)}" title="${c.id} · ${price(seatPrice(s, c))}">${seatIcon(st)}</button>`;
  }
  function bbarHTML(s) {
    const cells = myCells(s), has = cells.length > 0, total = totalOf(s, cells);
    const timer = has ? `<div class="bb-timer${leftSec() <= 120 ? ' warn' : ''}" data-timer-wrap><span class="sr">${t('seats.left')}</span>${ic('clock', 's16')}<span data-timer>${mmss(leftSec())}</span></div>`
      : `<div class="bb-timer off"><span class="sr">${t('seats.left')}</span>${ic('clock', 's16')}<span>8:00</span></div>`;
    return `<div class="wrap bbar-in">${timer}
  <div class="bb-seats"><span class="bb-label">${has ? `${tp('seatsN', cells.length)} · ${tp('peopleN', peopleOf(cells))}` : t('seats.pick')}</span><span class="bb-list"><bdi>${has ? cells.map(c => c.id).join(', ') : '—'}</bdi></span></div>
  <div class="bb-total"><span class="bb-label">${t('seats.total')}</span><strong>${price(total)}</strong></div>
  <div class="bb-btn"><button type="button" class="btn primary" data-act="continue">${t('seats.continue')}${ic('chev-end', 's16')}</button></div></div>`;
  }
  function updateBar(s) {
    const bar = document.getElementById('bbar'); if (!bar) return;
    const hadFocus = bar.contains(document.activeElement);
    bar.innerHTML = bbarHTML(s);
    if (hadFocus) bar.querySelector('[data-act="continue"]').focus();
  }
  function pageSeats(r) {
    const s = r.s, f = D.films[s.fi], c = D.cinemas[s.ci], { L } = seatsOf(s);
    if (S.seatUi.sid !== s.id) { S.seatUi.sid = s.id; S.seatUi.size = null; }
    const legend = [['s-free', 'lg.free', ''], ['s-yours', 'lg.yours', seatIcon('yours')], ['s-held', 'lg.held', seatIcon('held')], ['s-booked', 'lg.booked', ''], ['s-blocked', 'lg.blocked', seatIcon('blocked')], ['couple s-free', 'lg.couple', '']];
    return `<div class="wrap">${steps(1)}
  <div class="shead"><a class="backlink" href="#film-${f.slug}">${ic('arrow-start')}<span>${t('seats.back')}</span></a>
    <h1 class="h2">${esc(f.title)}</h1>
    <p class="meta"><span>${esc(c.name)}</span><span aria-hidden="true">·</span><span>${t('film.screen', { n: s.sn })}</span><span aria-hidden="true">·</span><span class="num">${dayLong(s.d)} · ${hm(s.t)}</span>${fmtBadge(s.fmt)}${verBadge(s)}</p></div>
  <div class="stools">
    <div class="party"><span id="party-l">${t('seats.party')}</span><div class="stepper" role="group" aria-labelledby="party-l"><button type="button" class="ibtn" data-act="party" data-d="-1" aria-label="${t('seats.less')}">${ic('minus')}</button><output id="party" aria-live="polite">${S.seatUi.party}</output><button type="button" class="ibtn" data-act="party" data-d="1" aria-label="${t('seats.more')}">${ic('plus')}</button></div></div>
    <button type="button" class="btn secondary" data-act="best">${ic('spark')}${t('seats.best')}</button>
    <span class="grow"></span>
    <div class="zoom"><button type="button" class="ibtn bordered" data-act="zoom" data-d="-1" aria-label="${t('seats.zoomOut')}" title="${t('seats.zoomOut')}">${ic('zoom-out')}</button><button type="button" class="ibtn bordered" data-act="zoom" data-d="1" aria-label="${t('seats.zoomIn')}" title="${t('seats.zoomIn')}">${ic('zoom-in')}</button></div>
  </div>
  <p class="live"><span class="dot" aria-hidden="true"></span>${t('seats.live')}</p>
  <div class="mapwrap" id="mapwrap"><div class="map" id="map" dir="ltr" role="group" aria-label="${t('seats.map')}">
    <div class="screen" aria-hidden="true"><svg viewBox="0 0 100 20" preserveAspectRatio="none"><defs><linearGradient id="scrg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E23A46" stop-opacity=".3"/><stop offset="1" stop-color="#E23A46" stop-opacity="0"/></linearGradient></defs><path d="M2 18 Q50 0 98 18 L98 20 L2 20 Z" fill="url(#scrg)"/><path d="M2 18 Q50 0 98 18" fill="none" stroke="#E23A46" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><span>${t('seats.screen')}</span></div>
    ${L.rows.map(row => `<div class="srow"><span class="rl" aria-hidden="true">${row.label}</span>${row.cells.map(cl => (cl.k === 'aisle' ? '<span class="aisle"></span>' : cl.k === 'space' ? '<span class="space"></span>' : seatBtn(s, cl))).join('')}<span class="rl" aria-hidden="true">${row.label}</span></div>`).join('')}
  </div></div>
  <ul class="legend" aria-label="${t('seats.map')}">${legend.map(([cls, k, icon]) => `<li><span class="seat ${cls}" aria-hidden="true">${icon}</span>${t(k)}</li>`).join('')}</ul>
</div>
<div class="bbar" id="bbar">${bbarHTML(s)}</div>`;
  }
  function fitMap() {
    const map = document.getElementById('map'), wrap = document.getElementById('mapwrap');
    if (!map || !wrap || !S.route || S.route.name !== 'seats') return;
    if (S.seatUi.size) { map.style.setProperty('--seat', S.seatUi.size + 'px'); return; }
    const z = SIZES[S.route.s.size];
    const u = 2.2 + z.seats + 0.7 * z.aisles.length + 0.22 * (z.seats + z.aisles.length + 1);
    const px = clamp(Math.floor((wrap.clientWidth - 32) / u), 14, 34);
    S.seatUi.auto = px; map.style.setProperty('--seat', px + 'px');
  }
  function zoomMap(d) { S.seatUi.size = clamp((S.seatUi.size || S.seatUi.auto) + d * 4, 14, 44); fitMap(); }
  function initRoving() {
    const seats = $$('#map .seat'); if (!seats.length) return;
    const mine = seats.find(b => b.classList.contains('s-yours'));
    const free = seats.filter(b => b.classList.contains('s-free'));
    const mid = +seats[Math.floor(seats.length / 2)].dataset.r;
    const pick = mine || free.sort((a, b) => Math.abs(+a.dataset.r - mid) - Math.abs(+b.dataset.r - mid))[0] || seats[0];
    pick.tabIndex = 0;
  }
  function refreshSeat(s, id, anim) {
    const el = $(`#map .seat[data-seat="${id}"]`); if (!el) return;
    const c = seatsOf(s).L.byId.get(id), st = stateOf(s, id);
    el.className = `seat${c.k === 'couple' ? ' couple' : ''} s-${st}`;
    el.setAttribute('aria-pressed', st === 'yours');
    if (st === 'free' || st === 'yours') el.removeAttribute('aria-disabled'); else el.setAttribute('aria-disabled', 'true');
    el.setAttribute('aria-label', seatAria(s, c, st));
    el.innerHTML = seatIcon(st);
    if (anim) { void el.offsetWidth; el.classList.add(anim); setTimeout(() => el.classList.remove(anim), 1300); }
  }

  /* ---------- Holds: one checkout, 8 minutes from the first seat, never extended ---------- */
  function startHold(s, ids) { S.hold = { sid: s.id, seats: [...ids], exp: Date.now() + 8 * 60 * 1000, w2: false, w1: false }; }
  function releaseHold() { S.hold = null; S.code = null; S.codeTyped = ''; }
  function onSeat(id) {
    const s = S.route.s, { L, others } = seatsOf(s), c = L.byId.get(id), st = stateOf(s, id);
    if (st === 'yours') {
      S.hold.seats = S.hold.seats.filter(x => x !== id);
      if (!S.hold.seats.length) releaseHold(); // last seat removed: the checkout is released (docs/04)
      refreshSeat(s, id); updateBar(s); return;
    }
    if (st !== 'free') return;
    if (S.hold && S.hold.seats.length && S.hold.sid !== s.id) return confirmReplace(() => { onSeatAfterReplace(id); });
    if (S.lostArmed) { S.lostArmed = false; others.set(id, 'held'); refreshSeat(s, id, 'flash'); toast(t('seats.lost', { seat: id }), 'error'); return; }
    if (peopleOf(myCells(s)) + units(c) > 10) { toast(t('seats.limit'), 'warn'); return; }
    if (!S.hold || S.hold.sid !== s.id) startHold(s, [id]); else S.hold.seats.push(id);
    refreshSeat(s, id, 'pulse'); updateBar(s);
  }
  function onSeatAfterReplace(id) { render(); onSeat(id); const el = $(`#map .seat[data-seat="${id}"]`); if (el) { $$('#map .seat').forEach(b => { b.tabIndex = -1; }); el.tabIndex = 0; el.focus(); } }
  function doBest() {
    const s = S.route.s, party = S.seatUi.party;
    const run = () => {
      const keep = S.hold && S.hold.sid === s.id ? S.hold : null, prev = keep ? [...keep.seats] : [];
      if (keep) keep.seats = [];
      const runs = bestRuns(s, party);
      if (!runs.length) { if (keep) keep.seats = prev; toast(t('seats.bestNone', { people: tp('peopleN', party) }), 'warn'); return; }
      const ids = runs[0].cells.map(c => c.id);
      if (keep) keep.seats = ids; else startHold(s, ids);
      prev.forEach(id => refreshSeat(s, id)); ids.forEach(id => refreshSeat(s, id, 'pulse')); updateBar(s);
      const first = $(`#map .seat[data-seat="${ids[0]}"]`);
      if (first) first.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    };
    if (S.hold && S.hold.seats.length && S.hold.sid !== s.id) return confirmReplace(() => { render(); run(); });
    run();
  }
  function confirmReplace(onYes) {
    const h = S.hold, s = SHOW.get(h.sid), f = D.films[s.fi];
    openDialog({
      icon: 'alert', title: t('rep.title'),
      body: t('rep.body', { seats: `<bdi>${sortIds(h.seats).join(', ')}</bdi>`, film: esc(f.title), time: `<span class="num">${dfmt(s.d, { weekday: 'long', day: 'numeric', month: 'long' })} · ${hm(s.t)}</span>` }),
      actions: [{ k: 'keep', label: t('rep.keep'), cls: 'secondary' }, { k: 'go', label: t('rep.release'), cls: 'primary', fn: () => { releaseHold(); onYes(); } }]
    });
  }
  function expire(atPay) {
    const sid = S.hold.sid;
    releaseHold(); closeLayer(true); render();
    openDialog({
      icon: 'clock', iconCls: 'warn', title: t('exp.title'), body: t(atPay ? 'pay.expiredBody' : 'exp.body'),
      actions: [{ k: 'close', label: t('common.close'), cls: 'secondary' }, { k: 'again', label: t('exp.again'), cls: 'primary', fn: () => { if (location.hash === '#seats-' + sid) render(); else location.hash = 'seats-' + sid; } }]
    });
  }
  function tick() {
    if (!S.hold) return;
    const ms = S.hold.exp - Date.now(), sec = Math.max(0, Math.ceil(ms / 1000)), txt = mmss(sec);
    $$('[data-timer]').forEach(e => { if (e.textContent !== txt) e.textContent = txt; });
    $$('[data-timer-wrap]').forEach(e => e.classList.toggle('warn', sec <= 120));
    const rs = $('[data-resend]');
    if (rs && S.code) {
      const w = resendWait(), label = w ? t('code.resendIn', { time: mmss(w) }) : t('code.resend');
      if (rs.textContent !== label) rs.textContent = label;
      if (rs.disabled !== Boolean(w)) { rs.disabled = Boolean(w); const em = $('[data-resend-email]'); if (em) em.disabled = Boolean(w); }
    }
    const chip = $('[data-hold-chip]'); if (chip) chip.setAttribute('aria-label', t('hold.aria', { time: txt }));
    if (ms <= 0) { expire(); return; }
    if (sec <= 120 && !S.hold.w2) { S.hold.w2 = true; if (sec > 60) toast(t('seats.warn2'), 'warn'); }
    if (sec <= 60 && !S.hold.w1) { S.hold.w1 = true; toast(t('seats.warn1'), 'warn'); }
  }
  // Other visitors: seats change every few seconds while a seat map is open (fade in, docs/06 §6).
  function liveTick() {
    const r = S.route; if (!r || r.name !== 'seats' || document.hidden) return;
    const s = r.s, { L, others } = seatsOf(s), mine = mySet(s), roll = Math.random();
    const held = [...others].filter(([, st]) => st === 'held').map(([id]) => id);
    if (roll < 0.5) {
      const free = L.seats.filter(c => !others.has(c.id) && !mine.has(c.id)); if (!free.length) return;
      const c = free[Math.floor(Math.random() * free.length)]; others.set(c.id, 'held'); refreshSeat(s, c.id, 'fadein');
    } else if (held.length) {
      const id = held[Math.floor(Math.random() * held.length)];
      if (roll < 0.8) others.set(id, 'booked'); else others.delete(id);
      refreshSeat(s, id, 'fadein');
    }
  }

  /* ---------- Page: checkout (booking step 2) ---------- */
  function pageCheckout() {
    const h = S.hold;
    if (!h || !h.seats.length) return `<div class="wrap co">${steps(2)}<div class="empty"><span class="ico">${ic('ticket')}</span><h1 class="h3">${t('co.none')}</h1><a class="btn secondary" href="#films">${t('co.noneCta')}</a></div></div>`;
    const s = SHOW.get(h.sid), f = D.films[s.fi], c = D.cinemas[s.ci], cells = myCells(s), total = cells.reduce((n, x) => n + holdPrice(s, x), 0);
    const byType = groupBy(cells, x => x.k);
    const seatLines = Object.keys(byType).map(k => `<span class="seatline"><span><bdi>${byType[k].map(x => x.id).join(', ')}</bdi> · ${t(k === 'couple' ? 'seat.couple' : 'seat.std')}</span><span class="num">${t('co.each', { price: price(holdPrice(s, byType[k][0])) })}</span></span>`).join('');
    const sign = `<section class="signcard card" aria-labelledby="sg-t"><h2 class="h3" id="sg-t">${t('co.signTitle')}</h2><p class="muted">${t('co.signBody')}</p><div class="btn-row"><button type="button" class="btn primary" data-act="auth" data-tab="in">${t('co.signIn')}</button><button type="button" class="btn secondary" data-act="auth" data-tab="up">${t('co.register')}</button></div></section>`;
    const pay = S.code ? codeCard(total) : cardCard(total);
    return `<div class="wrap co">${steps(2)}
  <h1 class="h1" style="margin-bottom:16px">${t('co.title')}</h1>
  <section class="sum card" aria-labelledby="sum-t">
    <div class="sum-top">${poster(f)}<div><h2 class="h3" id="sum-t">${esc(f.title)}</h2><div class="meta">${ageBadge(f)}${fmtBadge(s.fmt)}${verBadge(s)}</div></div></div>
    <dl class="dl"><dt>${t('co.cinema')}</dt><dd>${esc(c.name)}</dd><dt>${t('co.screen')}</dt><dd>${t('film.screen', { n: s.sn })}</dd><dt>${t('co.when')}</dt><dd class="num">${dayLong(s.d)} · ${hm(s.t)}</dd><dt>${t('co.seats')}</dt><dd style="display:grid;gap:4px">${seatLines}</dd></dl>
    <div class="sum-total"><span>${t('co.total')}</span><span>${h.old ? `<s class="muted num">${price(h.old)}</s> ` : ''}<strong>${price(total)}</strong></span></div>
  </section>
  <div class="holdbar${leftSec() <= 120 ? ' warn' : ''}" data-timer-wrap>${ic('clock')}<span>${t('co.held')} <strong data-timer>${mmss(leftSec())}</strong></span></div>
  ${S.signedIn ? pay : sign}
  <div class="co-actions"><a class="btn ghost" href="#seats-${s.id}">${ic('arrow-start')}${t('co.change')}</a></div>
</div>`;
  }
  /* Payment, step 1: the card (P-03). Only test cards are accepted, in the browser and on the server, so a real card
     is never sent; the number and security code are never stored. Step 2: the confirmation code (P-07, BR-18). */
  const TEST_CARD = '4242 4242 4242 4242', DECLINE_CARD = '4000 0000 0000 0002';
  const TEST_CARDS = { '4242424242424242': 'Visa', '5555555555554444': 'Mastercard', '4000000000000002': 'Visa' };
  const digits = v => String(v).replace(/\D/g, '');
  const groups4 = v => digits(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
  const brandOf = n => (/^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : '');
  function luhn(n) {
    let sum = 0, alt = false;
    for (let i = n.length - 1; i >= 0; i--) { let d = +n[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } sum += d; alt = !alt; }
    return n.length >= 12 && sum % 10 === 0;
  }
  const maskEmail = e => { const [u, d] = e.split('@'); return `${u[0]}${'•'.repeat(Math.max(3, u.length - 1))}@${d}`; };
  const phoneText = p => `+216 ${p.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1 $2 $3')}`;
  const maskPhone = p => `+216 •• ••• ${p.slice(-3)}`;
  const codeTo = c => `<bdi dir="ltr" class="nowrap">${esc(c.channel === 'sms' ? maskPhone(S.me.phone) : maskEmail(S.me.email))}</bdi>`;
  const resendWait = () => (S.code ? Math.max(0, 30 - Math.floor((Date.now() - S.code.at) / 1000)) : 0);
  const newCode = () => String(100000 + Math.floor(Math.random() * 900000));
  function busyBtn(btn, label) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = `<span class="spin" aria-hidden="true"></span>${label}`; }
  function cardCard(total) {
    const c = S.card, ltrField = (id, label, val, attrs, hint) => `<div class="field"><label for="${id}">${label}</label><input class="inp" id="${id}" dir="ltr" inputmode="numeric" value="${esc(val)}" ${attrs} aria-describedby="${hint ? id + '-h ' : ''}${id}-e">${hint ? `<p class="hint" id="${id}-h">${hint}</p>` : ''}${errP(id)}</div>`;
    return `<section class="paycard card" aria-labelledby="py-t"><h2 class="h3" id="py-t">${t('co.payTitle')}</h2><p class="small muted">${esc(t('co.signed', { email: S.email }))}</p>
  <div class="note simnote">${ic('info')}<div><p><strong>${t('card.sim')}</strong> ${t('card.test', { card: `<bdi class="num" dir="ltr">${TEST_CARD}</bdi>` })}</p><button type="button" class="btn secondary sm" data-act="card-fill">${t('card.fill')}</button></div></div>
  ${payAlert(total)}
  <form class="form" data-form="card" novalidate>
    <div class="field"><label for="cc-num">${t('card.number')}</label><div class="ccnum" dir="ltr"><input class="inp" id="cc-num" dir="ltr" inputmode="numeric" autocomplete="cc-number" maxlength="23" data-v="ccnum" value="${esc(c.num)}" aria-describedby="cc-num-e"><span class="ccbrand" id="cc-brand" aria-hidden="true">${brandOf(digits(c.num))}</span></div>${errP('cc-num')}</div>
    <div class="row2">${ltrField('cc-exp', t('card.expiry'), c.exp, 'autocomplete="cc-exp" maxlength="5" data-v="ccexp"', t('card.expiryHint'))}${ltrField('cc-cvc', t('card.cvc'), c.cvc, 'autocomplete="cc-csc" maxlength="4" data-v="cccvc"', t('card.cvcHint'))}</div>
    <button type="submit" class="btn primary lg block">${t('co.pay', { price: price(total) })}</button>
  </form>
  <p class="devsim">${t('card.dev', { card: `<bdi class="num" dir="ltr">${DECLINE_CARD}</bdi>` })} <span class="badge">${t('pay.devTag')}</span></p></section>`;
  }
  function codeCard(total) {
    const c = S.code, wait = resendWait();
    return `<section class="paycard card" aria-labelledby="py-t"><h2 class="h3" id="py-t">${t('code.title')}</h2>
  <p>${t(c.channel === 'sms' ? 'code.sentSms' : 'code.sentEmail', { to: codeTo(c) })}</p>
  ${payAlert(total)}
  <form class="form" data-form="code" novalidate>
    <div class="field"><label for="cd-in">${t('code.label')}</label><input class="inp codein" id="cd-in" dir="ltr" inputmode="numeric" autocomplete="one-time-code" maxlength="6" data-v="code" value="${esc(S.codeTyped)}" aria-describedby="cd-in-e">${errP('cd-in')}</div>
    <button type="submit" class="btn primary lg block">${t('code.confirm', { price: price(total) })}</button>
  </form>
  <div class="code-links">${c.sends < 3
    ? `<button type="button" class="btn ghost sm" data-act="code-resend" data-resend${wait ? ' disabled' : ''}>${wait ? t('code.resendIn', { time: mmss(wait) }) : t('code.resend')}</button>${c.channel === 'sms' ? `<button type="button" class="btn ghost sm" data-act="code-email" data-resend-email${wait ? ' disabled' : ''}>${t('code.byEmail')}</button>` : ''}`
    : `<p class="small muted">${t('code.noMore')}</p>`}</div>
  <p class="cardline">${ic('card')}<span>${t('code.card', { brand: c.brand, last4: `<bdi class="num" dir="ltr">${c.last4}</bdi>` })}</span><button type="button" class="btn ghost sm" data-act="code-change">${t('code.change')}</button></p>
  <p class="devsim">${t('code.dev', { code: `<strong class="num" dir="ltr">${c.value}</strong>` })} <span class="badge">${t('pay.devTag')}</span></p></section>`;
  }
  // POST /checkouts/:id/payment/code: a new code replaces the last one; 30 seconds apart, 3 per card entry (BR-18).
  function resendCode(channel) {
    const c = S.code; if (!c || resendWait() || c.sends >= 3) return;
    Object.assign(c, { value: newCode(), sends: c.sends + 1, at: Date.now(), channel: channel || c.channel });
    S.codeTyped = ''; S.payErr = null; render();
    const inp = $('#cd-in'); if (inp) inp.focus();
    toast(t('code.sentAgain', { to: codeTo(c) }), 'ok');
  }
  function codeError(msg) {
    render();
    const inp = $('#cd-in'); if (!inp) return;
    inp.setAttribute('aria-invalid', 'true'); showErr('cd-in', msg); inp.focus(); inp.select();
  }
  const holdPrice = (s, c) => seatPrice(s, c) + (S.hold && S.hold.bump ? (c.k === 'couple' ? 4 : 2) : 0);
  function payAlert(total) {
    const e = S.payErr; if (!e) return '';
    const box = (tone, icon, title, body, extra = '') => `<div class="alert ${tone} pay-alert" role="alert" tabindex="-1">${ic(icon)}<div class="ab"><strong>${title}</strong><p>${body}</p>${extra}</div></div>`;
    if (e.k === 'declined') return box('error', 'alert', t('pay.declinedT'), t('pay.declined'));
    if (e.k === 'locked') return box('error', 'lock', t('code.lockedT'), t('code.locked'));
    if (e.k === 'price') return box('warn', 'info', t('pay.priceT'), t('pay.price', { new: `<strong class="num">${price(total)}</strong>`, old: `<span class="num">${price(e.old)}</span>` }));
    return box('warn', 'mail', t('pay.verifyT'), esc(t('pay.verify', { email: S.me.email })),
      `<div class="btn-row"><button type="button" class="btn secondary sm" data-act="resend">${t('pay.resend')}</button><button type="button" class="btn ghost sm" data-act="pay-checked">${t('pay.checked')}</button></div>`);
  }
  // POST /checkouts/:id/payment (step 1). The server checks in this order (docs/04 §9): sales open, email rule (BR-11),
  // hold, price, then the test card; then it sends the code by email or SMS, as chosen in the account (A-07).
  function pay(form) {
    const h = S.hold, btn = form.querySelector('[type="submit"]');
    if (!h || S.paying || !checkForm(form)) return; // the button is disabled while paying, so a double click sends nothing (P-04)
    S.paying = true; S.payErr = null;
    busyBtn(btn, t('card.checking'));
    const num = digits(S.card.num);
    let out = S.payNext; S.payNext = null;
    if (!out && !S.me.verified && S.me.bookings.length) out = 'unverified';
    if (!out && num === digits(DECLINE_CARD)) out = 'declined';
    setTimeout(() => {
      S.paying = false;
      if (S.hold !== h) return; // the hold ran out meanwhile: the expiry dialog is already showing
      if (out === 'expired') { expire(true); return; }
      if (out === 'closed') { salesClosed(); return; }
      if (out === 'price') { const s = SHOW.get(h.sid); h.old = myCells(s).reduce((n, x) => n + holdPrice(s, x), 0); h.bump = true; }
      if (out) { S.payErr = { k: out, old: h.old }; render(); const a = $('.pay-alert'); if (a) a.focus(); return; }
      sendCode(num);
    }, 900);
  }
  // The code goes where the account says; less than 2 minutes left on the hold → 2 minutes from now, once (BR-18).
  function sendCode(num) {
    const me = S.me, h = S.hold;
    S.code = { value: newCode(), channel: me.codes === 'sms' && me.phone ? 'sms' : 'email', sends: 1, at: Date.now(), wrong: 0, brand: TEST_CARDS[num], last4: num.slice(-4) };
    S.card.cvc = ''; S.codeTyped = '';
    const extend = leftSec() < 120 && !h.extended;
    if (extend) Object.assign(h, { exp: Date.now() + 120000, extended: true, w2: true, w1: false });
    render();
    const inp = $('#cd-in'); if (inp) inp.focus();
    if (extend) toast(t('code.extended'), 'info');
  }
  function paySuccess() {
    const h = S.hold, s = SHOW.get(h.sid), cells = myCells(s), ref = newRef(h.sid + ':' + h.exp);
    const b = bookingFromShow(s, cells, ref, h.bump);
    cells.forEach(c => seatsOf(s).others.set(c.id, 'booked'));
    releaseHold(); S.payErr = null; S.gpick = []; S.gDone = null; S.card = { num: '', exp: '', cvc: '' };
    S.me.bookings.unshift(b);
    closeLayer(true);
    location.hash = 'confirmation-' + ref;
  }
  function salesClosed() {
    const fslug = D.films[SHOW.get(S.hold.sid).fi].slug;
    releaseHold(); render();
    openDialog({ icon: 'clock', iconCls: 'warn', title: t('pay.closedT'), body: t('pay.closed'),
      actions: [{ k: 'close', label: t('common.close'), cls: 'secondary' }, { k: 'other', label: t('pay.otherTimes'), cls: 'primary', fn: () => { location.hash = 'film-' + fslug; } }] });
  }

  /* ---------- Pages: my tickets and the ticket page; cancellation, film rating and screening feedback ---------- */
  function pastActs(b) {
    if (b.status !== 'confirmed' || bkUpcoming(b)) return '';
    const f = D.films[b.fi], r = S.me.ratings[f.slug];
    const rate = r
      ? `<button type="button" class="btn secondary sm rt-btn" data-act="rate" data-film="${f.slug}" aria-label="${esc(t('rt.editAria', { film: f.title, n: r.stars }))}">${icStar}${t('rt.yours', { n: r.stars })}</button>`
      : `<button type="button" class="btn secondary sm" data-act="rate" data-film="${f.slug}">${t('tk.rate')}</button>`;
    const fb = b.feedback ? `<span class="tr-note ok">${ic('check', 's16')}${t('tk.fbSent')}</span>`
      : bkFeedbackOpen(b) ? `<button type="button" class="btn secondary sm" data-act="feedback" data-ref="${b.ref}">${t('tk.fb')}</button>`
      : `<span class="tr-note muted">${t('tk.fbClosed')}</span>`;
    return rate + fb;
  }
  // Past: newest first; a cancelled booking counts from when it was cancelled.
  const pastKey = b => (b.status === 'cancelled' ? Math.min(bkStart(b), b.cancelled * 1440 + 720) : bkStart(b));
  function tkRow(b) {
    const f = D.films[b.fi], c = D.cinemas[b.ci], up = bkUpcoming(b), cx = b.status === 'cancelled';
    const badge = cx ? `<span class="badge bad">${t('tk.cancelled')}</span>` : up && b.d === 0 ? `<span class="badge solid">${t('common.today')}</span>` : '';
    const acts = up ? `<a class="btn primary sm" href="#ticket-${b.ref}">${ic('ticket')}${t('tk.show')}</a>` : pastActs(b);
    return `<li><article class="tkrow card${cx ? ' cx' : ''}" aria-labelledby="tr-${b.ref}">${poster(f)}<div class="tr-main">
  <div class="tr-h"><h3 class="tr-t"><a href="#ticket-${b.ref}" id="tr-${b.ref}">${esc(f.title)}</a></h3>${badge}</div>
  <p class="num">${bkWhen(b)}</p>
  <p class="small muted">${esc(c.name)} · ${t('film.screen', { n: b.sn })} · <bdi>${b.seats.map(x => x.id).join(', ')}</bdi></p>
  <p class="small muted"><span dir="ltr">${b.ref}</span></p>
  ${cx ? `<p class="small muted">${t(b.reason === 'cinema' ? 'tk.byCinema' : 'tk.byYou')} · ${t('tk.refunded', { price: price(b.total) })}</p>` : ''}
  ${acts ? `<div class="tr-acts">${acts}</div>` : ''}</div></article></li>`;
  }
  function pageTickets() {
    const all = S.me.bookings, cur = S.tkTab;
    const up = all.filter(bkUpcoming).sort((a, b) => bkStart(a) - bkStart(b)), past = all.filter(b => !bkUpcoming(b)).sort((a, b) => pastKey(b) - pastKey(a));
    const list = cur === 'up' ? up : past;
    const empty = cur === 'up'
      ? `<div class="empty"><span class="ico">${ic('ticket')}</span><h2 class="h3">${t(all.length ? 'tk.noneUp' : 'tk.none')}</h2><p>${t('tk.noneLead')}</p><a class="btn primary" href="#films">${t('co.noneCta')}</a></div>`
      : `<div class="empty"><span class="ico">${ic('clock')}</span><h2 class="h3">${t('tk.nonePast')}</h2></div>`;
    const tab = (k, n) => tabBtn('tk', k, `${t('tk.' + k)}<span class="cnt">${n}</span>`, cur);
    return `<div class="wrap tkpage"><h1 class="h1">${t('nav.tickets')}</h1>${verifyBanner()}
  <div class="seg tabs" role="tablist" aria-label="${t('nav.tickets')}">${tab('up', up.length)}${tab('past', past.length)}</div>
  <div id="tp" role="tabpanel" aria-labelledby="tab-${cur}">${list.length ? `<ul class="tklist">${list.map(tkRow).join('')}</ul>` : empty}</div></div>`;
  }
  function pageTicket(r) {
    const b = bookingByRef(r.ref);
    const back = `<a class="btn ghost sm tk-back" href="#tickets">${ic('arrow-start')}${t('nav.tickets')}</a>`;
    if (!b) return `<div class="wrap co conf">${back}<div class="empty"><span class="ico">${ic('ticket')}</span><h1 class="h3">${t('conf.missing')}</h1></div></div>`;
    const up = bkUpcoming(b), cx = b.status === 'cancelled';
    let after;
    if (cx) after = `<div class="alert tk-note">${ic('info')}<span>${t(b.reason === 'cinema' ? 'tk.cxCinema' : 'tk.cxYou', { day: dfmt(b.cancelled, { weekday: 'long', day: 'numeric', month: 'long' }), price: price(b.total) })}</span></div>`;
    else if (up) after = `<div class="btn-row conf-acts"><button type="button" class="btn secondary" data-act="calendar" data-ref="${b.ref}">${ic('calendar')}${t('conf.calendar')}</button></div>
  <section class="card sidebox" aria-labelledby="cx-t"><h2 class="h3" id="cx-t">${t('cx.h')}</h2><p>${cancelRule(b)}</p>${bkCanCancel(b) ? `<p class="small muted">${t('cx.refund', { price: price(b.total) })}</p><button type="button" class="btn danger" data-act="cancel-bk" data-ref="${b.ref}">${t('cx.confirm')}</button>` : ''}</section>`;
    else after = `<section class="card sidebox" aria-labelledby="pb-t"><h2 class="h3" id="pb-t">${t('tk.after')}</h2><div class="tr-acts">${pastActs(b)}</div></section>`;
    return `<div class="wrap co conf">${back}<h1 class="h2 tk-h1">${t(cx ? 'tk.hCancelled' : up ? 'tk.hLive' : 'tk.hPast')}</h1>${ticketCard(b)}${after}</div>`;
  }
  // POST /bookings/:id/cancel (BR-04, T-05). The safe choice has the focus.
  function confirmCancel(b) {
    openDialog({ icon: 'alert', iconCls: 'warn', title: t('cx.title'),
      body: t('cx.body', { film: esc(D.films[b.fi].title), when: `<span class="num">${bkWhen(b)}</span>`, seats: `<bdi>${b.seats.map(x => x.id).join(', ')}</bdi>`, price: price(b.total) }),
      actions: [{ k: 'keep', label: t('cx.keep'), cls: 'secondary', focus: true }, { k: 'go', label: t('cx.confirm'), cls: 'danger', fn: () => doCancel(b) }] });
  }
  function doCancel(b) {
    if (!bkCanCancel(b)) { render(); toast(t('cx.late'), 'error'); return; } // CANCELLATION_CLOSED
    Object.assign(b, { status: 'cancelled', reason: 'customer', cancelled: 0 });
    const sh = b.sid && SHOW.get(b.sid); if (sh) b.seats.forEach(x => seatsOf(sh).others.delete(x.id)); // seats back on sale at once
    render(); document.getElementById('main').focus(); toast(t('cx.done', { price: price(b.total) }), 'ok');
  }
  const showErr = (id, msg) => { const e = document.getElementById(id + '-e'); if (!e) return; e.hidden = !msg; e.innerHTML = msg ? `${ic('alert', 's16')}<span>${msg}</span>` : ''; };
  const optional = () => `<span class="muted">${t('f.optional')}</span>`;
  const counted = (id, val, rows) => `<textarea class="inp" id="${id}" maxlength="1000" rows="${rows}" aria-describedby="${id}-c">${esc(val)}</textarea><p class="hint cnt" id="${id}-c">${val.length}/1000</p>`;
  // R-01 / BR-12: one rating per film, after watching it, editable.
  function openRate(slug) {
    const f = filmBySlug(slug), cur = S.me.ratings[slug];
    S.rtStars = cur ? cur.stars : 0;
    openLayer({ kind: 'sheet', html: sheetShell(t('rt.title', { film: esc(f.title) }), `<form class="form" data-form="rate" data-film="${slug}" novalidate>
  <fieldset class="starpick" aria-describedby="rt-e"><legend>${t('rt.your')}</legend><div class="stars-in">${[1, 2, 3, 4, 5].map(n => `<label class="${n <= S.rtStars ? 'on' : ''}"><input type="radio" name="rt" value="${n}"${cur && cur.stars === n ? ' checked data-autofocus' : !cur && n === 1 ? ' data-autofocus' : ''}><span class="sr">${t('rt.outOf', { n })}</span>${icStar}</label>`).join('')}</div><span class="rt-val muted" id="rt-val" aria-hidden="true">${S.rtStars ? t('rt.outOf', { n: S.rtStars }) : ''}</span></fieldset>${errP('rt')}
  <div class="field"><label for="rt-review">${t('rt.review')} ${optional()}</label>${counted('rt-review', cur ? cur.review : '', 4)}</div>
  <div class="btn-row"><button class="btn primary" type="submit">${t('rt.save')}</button>${cur ? `<button type="button" class="btn ghost" data-act="rate-rm" data-film="${slug}">${t('rt.remove')}</button>` : ''}</div></form>`) });
  }
  // R-03 / BR-13: about the cinema, not the film; a score of 3 or lower needs a reason.
  const FB_REASONS = ['sound', 'picture', 'noise', 'clean', 'seat', 'temp', 'staff', 'other'];
  function openFeedback(ref) {
    const b = bookingByRef(ref), f = D.films[b.fi], c = D.cinemas[b.ci];
    S.fb = { ref, score: 0, reasons: [] };
    openLayer({ kind: 'sheet', html: sheetShell(t('fb.title'), `<p class="small muted fb-ctx">${esc(f.title)} · ${esc(c.name)}, ${t('film.screen', { n: b.sn })} · <span class="num">${dayLong(b.d)} · ${hm(b.t)}</span></p><p class="keep">${ic('info')}<span>${t('fb.note')}</span></p>
  <form class="form" data-form="feedback" novalidate>
  <fieldset class="scorepick" aria-describedby="fb-e"><legend>${t('fb.score')}</legend><div class="score-in">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="fb" value="${n}"${n === 1 ? ' data-autofocus' : ''}><span class="sn" aria-hidden="true">${n}</span><span class="sr">${n}, ${t('fb.s' + n)}</span></label>`).join('')}</div><div class="score-ends" aria-hidden="true"><span>1 · ${t('fb.s1')}</span><span>5 · ${t('fb.s5')}</span></div><span class="rt-val muted" id="fb-val" aria-hidden="true"></span></fieldset>${errP('fb')}
  <div class="fb-reasons"><p class="flabel" id="fbr-t">${t('fb.reasonsOpt')}</p><div class="chips" role="group" aria-labelledby="fbr-t" aria-describedby="fbr-e">${FB_REASONS.map(k => `<button type="button" class="chip" data-act="fb-reason" data-k="${k}" aria-pressed="false">${t('fb.r.' + k)}</button>`).join('')}</div>${errP('fbr')}</div>
  <div class="field"><label for="fb-c">${t('fb.comment')} ${optional()}</label>${counted('fb-c', '', 3)}</div>
  <button class="btn primary lg block" type="submit">${t('fb.send')}</button></form>`) });
  }
  // After a sheet closes, put the focus back on the matching control in the re-rendered page.
  const refocus = (sel, fallback) => { const el = $(sel) || document.getElementById(fallback) || document.getElementById('main'); el.focus(); };

  /* ---------- Pages: watchlist and account ---------- */
  const nextShow = f => SHOWS.filter(x => x.fi === f.i && x.d * 1440 + x.t > nowMin()).sort((a, b) => a.d - b.d || a.t - b.t)[0];
  function pageWatchlist() {
    const list = S.me.watch.map(filmBySlug).filter(Boolean);
    const row = f => {
      const nx = f.status === 'now' ? nextShow(f) : null;
      const st = nx ? t('wl.next', { when: `<span class="num">${dayLong(nx.d)} · ${hm(nx.t)}</span>`, cinema: esc(D.cinemas[nx.ci].name) }) : f.status === 'soon' ? t('wl.from', { date: releaseDate(f) }) : '';
      return `<li><article class="tkrow card" aria-labelledby="wl-${f.slug}">${poster(f)}<div class="tr-main">
  <h2 class="tr-t"><a href="#film-${f.slug}" id="wl-${f.slug}">${esc(f.title)}</a></h2><p class="small muted">${genresText(f)} · ${dur(f.rt)}</p>${st ? `<p class="small">${st}</p>` : ''}
  <div class="tr-acts"><a class="btn secondary sm" href="#film-${f.slug}">${t('wl.see')}</a><button type="button" class="btn ghost sm" data-act="wl-rm" data-film="${f.slug}" aria-label="${esc(t('wl.removeAria', { film: f.title }))}">${ic('close', 's16')}${t('wl.remove')}</button></div></div></article></li>`;
    };
    return `<div class="wrap tkpage"><h1 class="h1">${t('nav.watchlist')}</h1><p class="muted wl-lead">${t('wl.lead')}</p>
  ${list.length ? `<ul class="tklist">${list.map(row).join('')}</ul>` : `<div class="empty"><span class="ico">${ic('bookmark')}</span><h2 class="h3">${t('wl.empty')}</h2><p>${t('wl.emptyLead')}</p><a class="btn primary" href="#films">${t('wl.browse')}</a></div>`}</div>`;
  }
  // A-06: profile, language and theme, favourite genres, password, sign out, delete account.
  function pageAccount() {
    const me = S.me; if (!S.acG) S.acG = [...me.genres];
    const upcoming = me.bookings.filter(bkUpcoming).length;
    const sec = (id, title, body, cls = '') => `<section class="card setsec ${cls}" aria-labelledby="${id}"><h2 class="h3" id="${id}">${title}</h2>${body}</section>`;
    const nameField = (id, label, val, ac) => `<div class="field"><label for="${id}">${label}</label><input class="inp" id="${id}" autocomplete="${ac}" data-v="req" value="${esc(val)}" aria-describedby="${id}-e">${errP(id)}</div>`;
    return `<div class="wrap acct"><h1 class="h1">${t('nav.account')}</h1>${verifyBanner()}
  ${sec('ac-p', t('ac.profile'), `<form class="form" data-form="profile" novalidate><div class="row2">${nameField('ac-first', t('auth.first'), me.first, 'given-name')}${nameField('ac-last', t('auth.last'), me.last, 'family-name')}</div>
    <div class="field"><span class="flabel">${t('auth.email')}</span><p class="ro"><span>${esc(me.email)}</span><span class="badge ${me.verified ? 'ok' : 'warn'}">${t(me.verified ? 'ac.verified' : 'ac.unverified')}</span></p></div>
    <div><button class="btn primary" type="submit">${t('ac.save')}</button></div></form>`)}
  ${sec('ac-pr', t('ac.prefs'), `<div class="field"><label for="ac-lang">${t('ac.lang')}</label><select class="sel" id="ac-lang" aria-describedby="ac-lang-h">${Object.keys(LANGS).map(k => `<option value="${k}" lang="${k}"${S.lang === k ? ' selected' : ''}>${LANGS[k]}</option>`).join('')}</select><p class="hint" id="ac-lang-h">${t('ac.langHint')}</p></div>
    <div class="field"><span class="flabel" id="ac-th">${t('ac.theme')}</span><div class="seg" role="group" aria-labelledby="ac-th" style="justify-self:start"><button type="button" data-act="set-theme" data-theme="dark" aria-pressed="${S.theme === 'dark'}">${t('theme.dark')}</button><button type="button" data-act="set-theme" data-theme="light" aria-pressed="${S.theme === 'light'}">${t('theme.light')}</button></div></div>
    <form class="form subsec" data-form="codes" novalidate id="ac-codes"><fieldset class="radios"><legend class="flabel">${t('ac.codesBy')}</legend><p class="hint">${t('ac.codesLead')}</p>
      <label class="check"><input type="radio" name="codes" value="email"${me.codes !== 'sms' ? ' checked' : ''}><span>${t('ac.byEmail')} <span class="muted">· <bdi>${esc(me.email)}</bdi></span></span></label>
      <label class="check"><input type="radio" name="codes" value="sms"${me.codes === 'sms' ? ' checked' : ''}><span>${t('ac.bySms')}</span></label></fieldset>
      <div class="field"><label for="ac-phone">${t('ac.phone')}</label><div class="phone" dir="ltr"><span class="cc" aria-hidden="true">+216</span><input class="inp" id="ac-phone" type="tel" dir="ltr" inputmode="numeric" autocomplete="tel-national" maxlength="8" data-v="phone" value="${esc(me.phone)}" aria-describedby="ac-phone-h ac-phone-e"></div><p class="hint" id="ac-phone-h">${t('ac.phoneHint')}</p>${errP('ac-phone')}</div>
      <div><button class="btn secondary" type="submit">${t('ac.codesSave')}</button></div></form>`)}
  ${sec('ac-g', t('ac.genres'), `<p class="muted">${t('ac.genresLead')}</p><div class="chips" role="group" aria-labelledby="ac-g">${Object.keys(D.genres).map(g => `<button type="button" class="chip" data-act="ac-genre" data-g="${g}" aria-pressed="${S.acG.includes(g)}">${D.genres[g][S.lang]}</button>`).join('')}</div><div><button type="button" class="btn secondary" data-act="ac-genres-save">${t('gp.save')}</button></div>`)}
  ${sec('ac-pw', t('ac.pw'), `<form class="form" data-form="password" novalidate>${formAlert()}<input type="email" autocomplete="username" value="${esc(me.email)}" hidden readonly>${pwField('ac-pwc', t('ac.pwCur'), false)}${pwField('ac-pwn', t('auth.newPw'), true)}<div><button class="btn secondary" type="submit">${t('ac.pwBtn')}</button></div></form>`)}
  ${sec('ac-so', t('acct.signOut'), `<p class="muted">${t('ac.soLead')}</p><div><button type="button" class="btn secondary" data-act="signout">${ic('logout')}${t('acct.signOut')}</button></div>`)}
  ${sec('ac-del', t('ac.del'), `<p class="muted">${t('ac.delLead')}</p>${upcoming
    ? `<div class="alert warn">${ic('alert')}<div class="ab"><p>${t('ac.delBlocked')}</p><div class="btn-row"><a class="btn secondary sm" href="#tickets">${t('conf.tickets')}</a></div></div></div>`
    : `<div><button type="button" class="btn danger" data-act="delete">${ic('trash')}${t('ac.del')}</button></div>`}`)}
</div>`;
  }
  // DELETE /me: confirmed with the password; the account is anonymized and bookings stay for reports.
  function openDelete() {
    openLayer({ kind: 'dialog', role: 'alertdialog', html: `<span class="ico warn" aria-hidden="true">${ic('trash')}</span><h2 class="h3" id="lay-title">${t('del.title')}</h2><p style="margin-top:8px">${t('del.body')}</p>
  <form class="form" data-form="delete" novalidate style="margin-top:16px">${pwField('del-pw', t('auth.pw'), false)}<div class="dactions"><button type="button" class="btn secondary" data-act="close" data-autofocus>${t('del.keep')}</button><button type="submit" class="btn danger">${t('del.confirm')}</button></div></form>` });
  }

  /* ---------- Page: confirmation (booking step 3) ---------- */
  function genresPrompt(b) {
    if (S.gDone === b.ref) return `<div class="alert ok gp-done" id="gp-done" tabindex="-1">${ic('check')}<span>${t('gp.saved', { genres: S.me.genres.map(g => D.genres[g][S.lang]).join(listSep()) })}</span></div>`;
    if (S.me.asked || S.me.bookings.length !== 1) return ''; // A-02: asked once, after the first booking
    return `<section class="gprompt card" aria-labelledby="gp-t"><h2 class="h3" id="gp-t">${t('gp.title')}</h2><p class="muted">${t('gp.lead')}</p>
  <div class="chips" role="group" aria-labelledby="gp-t">${Object.keys(D.genres).map(g => `<button type="button" class="chip" data-act="genre" data-g="${g}" aria-pressed="${S.gpick.includes(g)}">${D.genres[g][S.lang]}</button>`).join('')}</div>
  <p class="ferr" id="gp-e" hidden></p>
  <div class="btn-row"><button type="button" class="btn primary" data-act="genres-save">${t('gp.save')}</button><button type="button" class="btn ghost" data-act="genres-skip">${t('gp.skip')}</button></div></section>`;
  }
  function pageConfirmation(r) {
    const b = bookingByRef(r.ref);
    if (!b) return `<div class="wrap co"><div class="empty"><span class="ico">${ic('ticket')}</span><h1 class="h3">${t('conf.missing')}</h1><a class="btn secondary" href="#tickets">${t('conf.tickets')}</a></div></div>`;
    const rule = cancelRule(b);
    return `<div class="wrap co conf">${steps(3)}${verifyBanner()}
  <div class="conf-h"><span class="sico ok" aria-hidden="true">${ic('check')}</span><div><h1 class="h1">${t('conf.title')}</h1><p class="muted">${esc(t('conf.lead', { email: S.me.email }))}</p></div></div>
  ${ticketCard(b)}
  <div class="btn-row conf-acts"><button type="button" class="btn secondary" data-act="calendar" data-ref="${b.ref}">${ic('calendar')}${t('conf.calendar')}</button><a class="btn ghost" href="#tickets">${t('conf.tickets')}</a></div>
  ${rule ? `<p class="small muted conf-rule">${ic('info', 's16')}<span>${rule}</span></p>` : ''}
  ${genresPrompt(b)}
</div>`;
  }
  function maybeAutoAuth() {
    if (S.signedIn || !S.hold || !S.hold.seats.length) return;
    const key = S.hold.sid + ':' + S.hold.exp;
    if (S.autoAuth === key) return;
    S.autoAuth = key;
    setTimeout(() => { if (S.route && S.route.name === 'checkout' && !LAY && !S.signedIn) openAuth('in'); }, 300);
  }

  /* ---------- Sign-in and register (sheet at checkout, full pages), forgot and reset password ---------- */
  const errP = id => `<p class="ferr" id="${id}-e" hidden></p>`;
  const formAlert = () => '<div class="alert error form-alert" role="alert" tabindex="-1" hidden></div>';
  const emailField = (id, focus) => `<div class="field"><label for="${id}">${t('auth.email')}</label><input class="inp" id="${id}" type="email" autocomplete="email" inputmode="email" data-v="email" aria-describedby="${id}-e"${focus ? ' data-autofocus' : ''}>${errP(id)}</div>`;
  // Current passwords are only required; new ones follow the account rules (8–128 characters, docs/02 §5.4).
  const pwField = (id, label, isNew) => `<div class="field"><label for="${id}">${label}</label><div class="pw"><input class="inp" id="${id}" type="password" autocomplete="${isNew ? 'new-password' : 'current-password'}" data-v="${isNew ? 'newpw' : 'pwcur'}" aria-describedby="${isNew ? id + '-h ' : ''}${id}-e"><button type="button" class="ibtn" data-act="pw-toggle" data-for="${id}" aria-label="${t('auth.show')}">${ic('eye')}</button></div>${isNew ? `<p class="hint" id="${id}-h">${t('auth.pwHint')}</p>` : ''}${errP(id)}</div>`;
  // Review aid, not part of the product design: English only, like the review bar, and styled like it.
  const PROTO_NOTE = {
    in: 'Any email and password work. Signing in gives you a returning customer with bookings, ratings and a watchlist. Create an account instead for a new customer.',
    up: 'Any name and email work, with a password of 8 characters or more. You get a new customer whose email isn’t confirmed yet. Sign in instead for a returning customer with history.'
  };
  const protoNote = mode => `<p class="proto-note" lang="en" dir="ltr"><strong>Prototype</strong> ${PROTO_NOTE[mode]}</p>`;
  function signInForm(page) {
    return `<form class="form" data-form="auth" data-mode="in" novalidate>${formAlert()}
  ${emailField('si-email', true)}
  ${pwField('si-pw', t('auth.pw'), false)}
  <button type="button" class="linkbtn" data-act="forgot">${t('auth.forgot')}</button>
  <button class="btn primary lg block" type="submit">${t(page ? 'hdr.signIn' : 'auth.submitIn')}</button>${protoNote('in')}</form>`;
  }
  function registerForm(page) {
    return `<form class="form" data-form="auth" data-mode="up" novalidate>${formAlert()}
  <div class="row2"><div class="field"><label for="ru-first">${t('auth.first')}</label><input class="inp" id="ru-first" autocomplete="given-name" data-v="req" aria-describedby="ru-first-e" data-autofocus>${errP('ru-first')}</div>
  <div class="field"><label for="ru-last">${t('auth.last')}</label><input class="inp" id="ru-last" autocomplete="family-name" data-v="req" aria-describedby="ru-last-e">${errP('ru-last')}</div></div>
  ${emailField('ru-email', false)}
  ${pwField('ru-pw', t('auth.pw'), true)}
  <div class="field"><label class="check"><input type="checkbox" id="ru-terms" data-v="terms" aria-describedby="ru-terms-e"><span>${t('auth.terms')}</span></label>${errP('ru-terms')}</div>
  <button class="btn primary lg block" type="submit">${t(page ? 'auth.tabUp' : 'auth.submitUp')}</button>${protoNote('up')}</form>`;
  }
  const forgotForm = () => `<form class="form" data-form="forgot" novalidate><p class="muted">${t('auth.forgotLead')}</p>${emailField('fp-email', true)}<button class="btn primary lg block" type="submit">${t('auth.forgotSend')}</button></form>`;
  const sentText = email => `<p>${t('auth.sentBody', { email: `<strong>${esc(email)}</strong>` })}</p><p class="small muted">${t('auth.sentHint')}</p>`;
  const keepLine = () => (S.hold && S.hold.seats.length ? `<p class="keep" data-timer-wrap>${ic('clock')}<span>${t('auth.keep', { time: `<strong data-timer>${mmss(leftSec())}</strong>` })}</span></p>` : '');
  const sheetShell = (title, body) => `<div class="grab" aria-hidden="true"></div><div class="lay-h"><h2 class="h3" id="lay-title">${title}</h2><button type="button" class="ibtn" data-act="close" aria-label="${t('common.close')}">${ic('close')}</button></div><div class="lay-b">${body}</div>`;
  function authPanel() { return S.authTab === 'in' ? signInForm(false) : registerForm(false); }
  // note: why the sheet opened outside checkout, for example "Sign in to keep a watchlist".
  function openAuth(tab, note) {
    S.authTab = tab || 'in';
    if (note !== 'auth.gateWatch') S.pendingWatch = null;
    openLayer({ kind: 'sheet', html: sheetShell(t('auth.title'), `${note ? `<p class="keep">${ic('info')}<span>${t(note)}</span></p>` : keepLine()}
  <div class="seg" role="tablist" aria-label="${t('auth.title')}" style="justify-self:start">${['in', 'up'].map(k => `<button type="button" role="tab" id="at-${k}" aria-controls="ap" aria-selected="${S.authTab === k}" data-act="auth-tab" data-tab="${k}">${t(k === 'in' ? 'auth.tabIn' : 'auth.tabUp')}</button>`).join('')}</div>
  <div id="ap" role="tabpanel" aria-labelledby="at-${S.authTab}">${authPanel()}</div>`) });
  }
  // Forgot password inside the sheet, so a guest at checkout keeps their place (the link arrives by email).
  function openForgot(sentTo) {
    openLayer({ kind: 'sheet', html: sheetShell(t('auth.forgotTitle'), `${keepLine()}${sentTo ? `<div class="sent">${sentText(sentTo)}<button type="button" class="btn secondary" data-act="send-again" data-autofocus>${t('auth.sendAgain')}</button></div>` : forgotForm()}<button type="button" class="linkbtn" data-act="auth-back">${ic('arrow-start', 's16')}${t('auth.backIn')}</button>`) });
  }
  function validateField(inp) {
    const kind = inp.dataset.v, raw = inp.value, v = inp.type === 'checkbox' ? inp.checked : raw.trim();
    let err = '';
    if (kind === 'email') err = !v ? t('auth.errReq') : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : t('auth.errEmail');
    else if (kind === 'pwcur') err = raw ? '' : t('auth.errReq');
    else if (kind === 'newpw') err = !raw ? t('auth.errReq') : raw.length < 8 ? t('auth.errPw') : raw.length > 128 ? t('auth.errPwMax') : '';
    else if (kind === 'req') err = v ? '' : t('auth.errReq');
    else if (kind === 'terms') err = v ? '' : t('auth.errTerms');
    else if (kind === 'ccnum') { const n = digits(raw); err = !n ? t('card.errNumber') : !luhn(n) ? t('card.errNumberBad') : TEST_CARDS[n] ? '' : t('card.errTest', { card: `<bdi dir="ltr">${TEST_CARD}</bdi>` }); }
    else if (kind === 'ccexp') {
      const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(v), now = new Date(), yy = now.getFullYear() % 100, mm = now.getMonth() + 1;
      err = !m ? t('card.errExpiry') : (+m[2] < yy || (+m[2] === yy && +m[1] < mm)) ? t('card.errExpired') : '';
    }
    else if (kind === 'cccvc') err = /^\d{3,4}$/.test(v) ? '' : t('card.errCvc');
    else if (kind === 'code') err = /^\d{6}$/.test(v) ? '' : t('code.errReq');
    else if (kind === 'phone') { const sms = inp.form && inp.form.querySelector('[name="codes"]:checked'); err = (v || (sms && sms.value === 'sms')) && !/^\d{8}$/.test(v) ? t('ac.errPhone') : ''; }
    inp.setAttribute('aria-invalid', err ? 'true' : 'false');
    const e = document.getElementById(inp.id + '-e');
    if (e) { e.hidden = !err; e.innerHTML = err ? `${ic('alert', 's16')}<span>${err}</span>` : ''; }
    return !err;
  }
  // Checks every field, then focuses the first wrong one (blur-first validation, docs/06 §11).
  function checkForm(form) {
    let first = null;
    $$('[data-v]', form).forEach(i => { if (!validateField(i) && !first) first = i; });
    if (first) first.focus();
    return !first;
  }
  function showFormAlert(form, key) { const a = form.querySelector('.form-alert'); a.hidden = false; a.innerHTML = `${ic('alert')}<span>${t(key)}</span>`; a.focus(); }
  function authSubmit(form) {
    if (!checkForm(form)) return;
    const up = form.dataset.mode === 'up', val = id => form.querySelector('#' + id).value.trim();
    const email = val(up ? 'ru-email' : 'si-email').toLowerCase();
    if (S.authFail === (up ? 'taken' : 'creds')) { S.authFail = null; showFormAlert(form, up ? 'auth.errTaken' : 'auth.errCreds'); return; }
    signIn(up ? Object.assign(persona('new'), { first: val('ru-first'), last: val('ru-last'), email }) : persona('returning', email), up ? 'new' : 'returning');
    const wl = S.pendingWatch; S.pendingWatch = null;
    if (wl && !S.me.watch.includes(wl)) S.me.watch.push(wl);
    const held = S.hold && S.hold.seats.length, onPage = !LAY && S.route && S.route.auth && !S.route.gate;
    closeLayer(true);
    if (onPage) location.hash = S.prevHash; else render();
    toast(esc(up ? t('auth.welcome', { email }) : held ? t('co.signedToast') : t('hdr.signedIn', { email })), 'ok');
    if (wl) toast(t('wl.added'), 'ok');
  }

  /* ---------- Pages: sign in, create account, forgot and reset password, email confirmation ---------- */
  const authCard = inner => `<div class="wrap authpage"><div class="authcard card">${inner}</div></div>`;
  const GATE = { tickets: 'auth.gateTickets', ticket: 'auth.gateTickets', confirmation: 'auth.gateTickets', account: 'auth.gateAccount', watchlist: 'auth.gateWatchlist' };
  function pageSignin(r) {
    const up = r.name === 'register';
    return authCard(`${r.gate ? `<p class="keep">${ic('lock')}<span>${t(GATE[r.gate])}</span></p>` : ''}
  <div class="ac-h"><h1 class="h2">${t(up ? 'auth.pageUp' : 'hdr.signIn')}</h1><p class="muted">${t(up ? 'auth.pageUpLead' : 'auth.pageInLead')}</p></div>
  ${up ? registerForm(true) : signInForm(true)}
  <p class="ac-foot">${t(up ? 'auth.toIn' : 'auth.toUp')} <a href="#${up ? 'signin' : 'register'}">${t(up ? 'auth.toInLink' : 'auth.toUpLink')}</a></p>`);
  }
  const statusCard = (icon, tone, title, body, actions) => authCard(`<div class="statuscard"><span class="sico ${tone}" aria-hidden="true">${ic(icon)}</span><h1 class="h2" id="st-h" tabindex="-1">${title}</h1><div class="st-b">${body}</div><div class="btn-col">${actions}</div></div>`);
  function pageForgot() {
    if (S.forgotSent) return statusCard('mail', '', t('auth.sentTitle'), sentText(S.forgotSent), `<button type="button" class="btn secondary block" data-act="send-again">${t('auth.sendAgain')}</button><a class="btn ghost block" href="#signin">${t('auth.backIn')}</a>`);
    return authCard(`<div class="ac-h"><h1 class="h2">${t('auth.forgotTitle')}</h1></div>${forgotForm()}<p class="ac-foot"><a href="#signin">${t('auth.backIn')}</a></p>`);
  }
  const linkEmail = fallback => (S.me ? S.me.email : fallback);
  function pageReset() {
    if (S.resetDone) return statusCard('check', 'ok', t('auth.resetDone'), `<p>${t('auth.resetDoneBody')}</p>`, `<a class="btn primary block" href="#signin">${t('hdr.signIn')}</a>`);
    const email = linkEmail('yasmine.trabelsi@example.com');
    return authCard(`<div class="ac-h"><h1 class="h2">${t('auth.resetTitle')}</h1><p class="muted">${t('auth.resetLead', { email: `<strong>${esc(email)}</strong>` })}</p></div>
  <form class="form" data-form="reset" novalidate><input type="email" autocomplete="username" value="${esc(email)}" hidden readonly>${pwField('rp-pw', t('auth.newPw'), true)}<button class="btn primary lg block" type="submit">${t('auth.resetSave')}</button></form>`);
  }
  const pageResetExpired = () => statusCard('clock', 'warn', t('auth.linkExpired'), `<p>${t('auth.resetExpiredBody')}</p>`, `<a class="btn primary block" href="#forgot">${t('auth.newLink')}</a>`);
  function pageVerify() {
    if (S.me) S.me.verified = true;
    return statusCard('check', 'ok', t('auth.verified'), `<p>${t('auth.verifiedBody', { email: `<strong>${esc(linkEmail('karim.mansour@example.com'))}</strong>` })}</p>`,
      `<a class="btn primary block" href="#films">${t('auth.findFilm')}</a>`);
  }
  const pageVerifyExpired = () => statusCard('clock', 'warn', t('auth.linkExpired'), `<p>${t('auth.verifyExpiredBody')}</p>`,
    S.signedIn ? `<button type="button" class="btn primary block" data-act="resend">${t('auth.newLink')}</button>` : `<a class="btn primary block" href="#signin">${t('auth.verifySignIn')}</a>`);

  /* ---------- Assistant (scripted for the prototype; the real one calls read-only tools) ---------- */
  function aiCard(cd) {
    if (cd.type === 'bk') {
      const b = bookingByRef(cd.ref); if (!b) return '';
      const bf = D.films[b.fi];
      return `<div class="aicard">${poster(bf, 'mini')}<div class="info"><strong>${esc(bf.title)}</strong><span>${esc(D.cinemas[b.ci].name)} · ${t('film.screen', { n: b.sn })}</span><span class="muted"><span class="num">${dayLong(b.d)} · ${hm(b.t)}</span><span>· <bdi>${b.seats.map(x => x.id).join(', ')}</bdi></span></span><span class="muted" dir="ltr">${b.ref}</span></div><a class="btn secondary sm" href="#ticket-${b.ref}" data-act="ai-go">${t('tk.show')}</a></div>`;
    }
    if (cd.type === 'film') {
      const ff = filmBySlug(cd.slug), hit = S.me && recommend(S.me).find(x => x.f === ff);
      const reasonText = hit ? hit.why : t('home.reason', { cinema: D.cinemas[TOP_CINEMA[ff.i]].name });
      return `<div class="aicard">${poster(ff, 'mini')}<div class="info"><strong>${esc(ff.title)}</strong><span>${stars(ff)}</span><span class="muted">${esc(reasonText)}</span></div><a class="btn secondary sm" href="#film-${ff.slug}" data-act="ai-go">${t('wl.see')}</a></div>`;
    }
    const s = SHOW.get(cd.sid), f = D.films[s.fi], c = D.cinemas[s.ci];
    if (cd.type === 'st') return `<div class="aicard">${poster(f, 'mini')}<div class="info"><strong>${esc(f.title)}</strong><span>${esc(c.name)}</span><span class="muted"><span class="num">${dayLong(s.d)} · ${hm(s.t)}</span>${fmtBadge(s.fmt)}${verBadge(s)}</span><span>${t('film.from', { price: price(priceOf(s, 'seat')) })}</span></div><a class="btn secondary sm" href="#seats-${s.id}" data-act="ai-go">${t('ai.choose')}</a></div>`;
    const { L } = seatsOf(s), cells = cd.seats.map(id => L.byId.get(id));
    return `<div class="aicard"><span class="seatico">${ic('seat')}</span><div class="info"><strong><bdi>${cd.seats.join(', ')}</bdi></strong><span>${t('ai.row', { row: cells[0].row })} · ${esc(f.title)}</span><span class="muted"><span class="num">${dayLong(s.d)} · ${hm(s.t)}</span><span>· ${esc(c.name)}</span></span><span>${price(totalOf(s, cells))}</span></div><button type="button" class="btn primary sm" data-act="ai-seats" data-sid="${s.id}" data-seats="${cd.seats.join(',')}">${t('ai.select')}</button></div>`;
  }
  function aiMsg(m) {
    if (m.who === 'me') return `<div class="msg me"><span class="sr">${t('ai.you')}: </span>${esc(m.text)}</div>`;
    const vars = Object.assign({}, m.vars || {}); if (vars.total != null) vars.price = price(vars.total);
    if (vars.ref) { const b = bookingByRef(vars.ref); if (b) Object.assign(vars, { film: esc(D.films[b.fi].title), when: `<span class="num">${dayLong(b.d)} · ${hm(b.t)}</span>`, cinema: esc(D.cinemas[b.ci].name) }); }
    const cards = m.cards && m.cards.length ? `<div class="aicards">${m.cards.map(aiCard).join('')}</div>` : '';
    return `<div class="msg bot${cards ? ' full' : ''}"><span class="sr">${t('ai.bot')}: </span>${t(m.key, vars)}${cards}</div>`;
  }
  const aiLogHTML = () => S.chat.msgs.map(aiMsg).join('') + (S.chat.busy ? `<div class="msg bot"><span class="typing" role="img" aria-label="${t('ai.typing')}"><i></i><i></i><i></i></span></div>` : '');
  const aiChipsHTML = () => (S.chat.busy || S.chat.left <= 0 ? '' : S.chat.chips.map(k => `<button type="button" class="chip" data-act="ai-chip" data-q="${k}">${t(k)}</button>`).join(''));
  function openAI() {
    const off = S.chat.left <= 0 ? ' disabled' : '';
    openLayer({ kind: 'panel', html: `<div class="ai"><div class="lay-h"><span class="ai-mark">${ic('spark')}</span><h2 class="h3" id="lay-title">${t('ai.title')}</h2><button type="button" class="ibtn" data-act="close" aria-label="${t('ai.close')}">${ic('close')}</button></div>
<div class="ai-log" id="ai-log" role="log" aria-live="polite" aria-labelledby="lay-title">${aiLogHTML()}</div>
<div class="ai-chips" id="ai-chips">${aiChipsHTML()}</div>
<form class="ai-form" data-form="ai"><label for="ai-in" class="sr">${t('ai.label')}</label><input class="inp" id="ai-in" maxlength="500" autocomplete="off" placeholder="${t('ai.ph')}" data-autofocus${off}><button class="ibtn primary" type="submit" aria-label="${t('ai.send')}"${off}>${ic('send')}</button></form>
<p class="ai-meta" id="ai-meta">${tp('msgsLeft', S.chat.left)} · ${t('ai.note')}</p></div>`, init: el => { const log = el.querySelector('#ai-log'); log.scrollTop = log.scrollHeight; } });
  }
  function refreshAI() {
    const log = document.getElementById('ai-log'); if (!log) return;
    log.innerHTML = aiLogHTML(); log.scrollTop = log.scrollHeight;
    document.getElementById('ai-chips').innerHTML = aiChipsHTML();
    document.getElementById('ai-meta').textContent = `${tp('msgsLeft', S.chat.left)} · ${t('ai.note')}`;
    const off = S.chat.left <= 0;
    $$('.ai-form input, .ai-form button').forEach(x => { x.disabled = off; });
  }
  function pickDistinct(list, n) {
    const sorted = [...list].sort((a, b) => a.d - b.d || a.t - b.t), out = [], films = new Set(), cins = new Set();
    for (const s of sorted) { if (films.has(s.fi) || cins.has(s.ci)) continue; out.push(s); films.add(s.fi); cins.add(s.ci); if (out.length === n) break; }
    for (const s of sorted) { if (out.length === n) break; if (out.includes(s) || films.has(s.fi)) continue; out.push(s); films.add(s.fi); }
    return out.sort((a, b) => a.d - b.d || a.t - b.t);
  }
  const showCards = (key, list) => { S.chat.last = list[0].id; return { msg: { who: 'bot', key, cards: list.map(s => ({ type: 'st', sid: s.id })) }, chips: ['ai.follow'] }; };
  const noneReply = () => ({ msg: { who: 'bot', key: 'ai.rNone' }, chips: startChips(S.me) });
  function replyFunny() {
    const com = s => D.films[s.fi].g.includes('comedy') && !almostFull(s);
    let list = pickDistinct(SHOWS.filter(s => s.d === 0 && upcoming(s) && s.t >= 17 * 60 && com(s)), 3);
    if (list.length) return showCards('ai.rFunny', list);
    list = pickDistinct(SHOWS.filter(s => s.d === 1 && s.t >= 18 * 60 && com(s)), 3);
    return list.length ? showCards('ai.rFunnyTom', list) : noneReply();
  }
  function replyImax() {
    const sun = (7 - weekday(0)) % 7; // days until this Sunday (0 when today is Sunday)
    const imax = days => pickDistinct(SHOWS.filter(s => s.fmt === 'IMAX' && days.includes(s.d) && upcoming(s)), 3);
    let list = imax([sun - 1, sun].filter(d => d >= 0));
    if (list.length) return showCards('ai.rImax', list);
    list = imax([sun + 6, sun + 7]);
    return list.length ? showCards('ai.rImaxNext', list) : noneReply();
  }
  function replyKids() {
    const sat = DAYS.find(d => weekday(d) === 6);
    const list = pickDistinct(SHOWS.filter(s => s.d === sat && upcoming(s) && D.films[s.fi].g.some(g => g === 'animation' || g === 'family')), 3);
    return list.length ? showCards('ai.rKids', list) : noneReply();
  }
  function replySeats() {
    let s = S.chat.last && SHOW.get(S.chat.last);
    if (!s || !upcoming(s)) { const r = replyFunny(); s = r.msg.cards ? SHOW.get(r.msg.cards[0].sid) : null; }
    const runs = s ? bestRuns(s, 3) : [];
    if (!runs.length) return noneReply();
    const cells = runs[0].cells;
    return { msg: { who: 'bot', key: 'ai.rSeats', vars: { seats: `<bdi>${cells.map(c => c.id).join(', ')}</bdi>`, row: cells[0].row, total: totalOf(s, cells) }, cards: [{ type: 'seat', sid: s.id, seats: cells.map(c => c.id) }] }, chips: startChips(S.me) };
  }
  // get_my_bookings: the signed-in customer's upcoming bookings only.
  function replyBookings() {
    if (!S.me) return { msg: { who: 'bot', key: 'ai.rBkGuest' }, chips: startChips(null) };
    const up = S.me.bookings.filter(bkUpcoming).sort((x, y) => bkStart(x) - bkStart(y)).slice(0, 5);
    if (!up.length) return { msg: { who: 'bot', key: 'ai.rNoBk' }, chips: startChips(S.me) };
    return { msg: { who: 'bot', key: 'ai.rBk', vars: { ref: up[0].ref }, cards: up.map(x => ({ type: 'bk', ref: x.ref })) }, chips: ['ai.cRec', 'ai.c1', 'ai.c2'] };
  }
  // get_recommendations: personal for customers, popular films for guests.
  function replyRecs() {
    const list = S.me ? recommend(S.me).slice(0, 3).map(x => x.f) : NOW_FILMS.slice(0, 3);
    return { msg: { who: 'bot', key: S.me ? 'ai.rRec' : 'ai.rRecGuest', cards: list.map(f => ({ type: 'film', slug: f.slug })) }, chips: startChips(S.me) };
  }
  function aiReply(text) {
    const q = norm(text);
    if (/(booking|ticket|reserv|billet|buchung|حجز|حجوز|تذكر|تذاكر)/.test(q)) return replyBookings();
    if (/(recommend|suggest|recommand|conseil|empfehl|empfiehl|vorschlag|اقترح|انصح|رشح|توصي)/.test(q)) return replyRecs();
    if (/imax|4dx/.test(q)) return replyImax();
    if (/(kid|child|famil|enfant|kinder|طفل|اطفال|عائل)/.test(q)) return replyKids();
    if (/(seat|place|siege|sitz|platz|mitte|milieu|middle|centre|center|مقعد|مقاعد|وسط)/.test(q)) return replySeats();
    if (/(funny|comed|drole|comique|rire|lustig|komod|witzig|مضحك|كوميد|ضحك)/.test(q)) return replyFunny();
    return { msg: { who: 'bot', key: 'ai.rFallback' }, chips: startChips(S.me) };
  }
  function aiSend(text) {
    text = String(text || '').trim();
    if (!text || S.chat.busy || S.chat.left <= 0) return;
    S.chat.left--; S.chat.msgs.push({ who: 'me', text }); S.chat.busy = true; refreshAI();
    setTimeout(() => {
      const rep = aiReply(text);
      S.chat.busy = false; S.chat.msgs.push(rep.msg); S.chat.chips = rep.chips;
      if (S.chat.left <= 0) S.chat.msgs.push({ who: 'bot', key: S.me ? 'ai.outMe' : 'ai.out' });
      refreshAI();
    }, 900 + Math.random() * 500);
  }
  function selectSuggested(sid, ids) {
    const s = SHOW.get(sid);
    const go = () => {
      const { others } = seatsOf(s), taken = ids.find(id => others.has(id)), free = ids.filter(id => !others.has(id));
      if (free.length) { if (S.hold && S.hold.sid === sid) S.hold.seats = free; else startHold(s, free); }
      closeLayer(true);
      if (location.hash === '#seats-' + sid) render(); else location.hash = 'seats-' + sid;
      if (taken) setTimeout(() => toast(t('seats.lost', { seat: taken }), 'error'), 200);
    };
    if (S.hold && S.hold.seats.length && S.hold.sid !== sid) return confirmReplace(go);
    go();
  }

  /* ---------- Layers: dialogs, sheets, panels (focus trapped, Escape closes, focus returns) ---------- */
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea,[tabindex]:not([tabindex="-1"])';
  let LAY = null;
  function openLayer({ kind, html, init, actions, role = 'dialog' }) {
    const prev = LAY ? LAY.prev : document.activeElement;
    closeLayer(true);
    const root = document.getElementById('layer');
    root.innerHTML = `<div class="scrim" data-act="scrim"></div><div class="lay ${kind}" role="${role}" aria-modal="true" aria-labelledby="lay-title" tabindex="-1">${html}</div>`;
    const el = root.querySelector('.lay');
    LAY = { el, kind, prev, actions: actions || {} };
    scroller.inert = true; document.getElementById('fab-slot').inert = true;
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); closeLayer(); return; }
      if (e.key !== 'Tab') return;
      const f = $$(FOCUSABLE, el).filter(x => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    if (init) init(el);
    const af = el.querySelector('[data-autofocus]') || $$(FOCUSABLE, el)[0] || el;
    setTimeout(() => { if (LAY && LAY.el === el) { af.focus({ preventScroll: true }); device.scrollLeft = 0; device.scrollTop = 0; } }, 40);
  }
  function closeLayer(silent) {
    if (!LAY) return;
    const { prev } = LAY; LAY = null;
    document.getElementById('layer').innerHTML = '';
    scroller.inert = false; document.getElementById('fab-slot').inert = false;
    if (!silent && prev && document.contains(prev)) prev.focus();
  }
  function openDialog({ icon, iconCls = '', title, body, actions }) {
    const acts = {}; actions.forEach(a => { if (a.fn) acts[a.k] = a.fn; });
    openLayer({ kind: 'dialog', role: 'alertdialog', actions: acts, html: `<span class="ico ${iconCls}" aria-hidden="true">${ic(icon)}</span><h2 class="h3" id="lay-title">${title}</h2><p style="margin-top:8px">${body}</p><div class="dactions">${actions.map((a, i) => `<button type="button" class="btn ${a.cls}" data-act="dlg" data-k="${a.k}"${a.focus || (i === actions.length - 1 && !actions.some(x => x.focus)) ? ' data-autofocus' : ''}>${a.label}</button>`).join('')}</div>` });
  }
  function openTrailer(slug) {
    const f = filmBySlug(slug);
    openLayer({ kind: 'dialog', html: `<div class="lay-h"><h2 class="h3" id="lay-title">${t('trailer.title')} · ${esc(f.title)}</h2><button type="button" class="ibtn" data-act="close" aria-label="${t('common.close')}">${ic('close')}</button></div><div class="trailer" style="--p1:${f.pal[0]};--p2:${f.pal[1]}"><span class="play">${icPlay()}</span><p>${t('trailer.body')}</p></div>` });
  }
  function openMenu() {
    openLayer({ kind: 'menu', html: `<div class="grab" aria-hidden="true"></div><div class="lay-h"><h2 class="h3" id="lay-title">${t('hdr.menu')}</h2><button type="button" class="ibtn" data-act="close" aria-label="${t('common.close')}">${ic('close')}</button></div>
<div class="lay-b"><nav class="mnav" aria-label="${t('nav.main')}"><a href="#films" data-act="menu-go">${t('nav.films')}${ic('chev-end')}</a><a href="#cinemas" data-act="menu-go">${t('nav.cinemas')}${ic('chev-end')}</a></nav>${S.signedIn ? menuAccount() : ''}
<div class="mgroup"><span class="flabel">${t('hdr.language')}</span><div class="fsect"><div class="chips">${Object.keys(LANGS).map(k => `<button type="button" class="chip" data-act="set-lang" data-lang="${k}" lang="${k}" aria-pressed="${S.lang === k}">${LANGS[k]}</button>`).join('')}</div></div></div>
<div class="mgroup"><span class="flabel">${t('hdr.theme')}</span><div class="seg" role="group" aria-label="${t('hdr.theme')}" style="justify-self:start"><button type="button" data-act="set-theme" data-theme="dark" aria-pressed="${S.theme === 'dark'}">${t('theme.dark')}</button><button type="button" data-act="set-theme" data-theme="light" aria-pressed="${S.theme === 'light'}">${t('theme.light')}</button></div></div>
${S.signedIn ? `<div class="mgroup"><button type="button" class="btn secondary block" data-act="signout">${ic('logout')}${t('acct.signOut')}</button></div>` : S.route && S.route.auth ? '' : `<div class="mgroup"><button type="button" class="btn primary block" data-act="signin">${t('hdr.signIn')}</button></div>`}</div>` });
  }

  /* ---------- Toasts (polite live region) ---------- */
  function toast(msg, kind = 'info', ms = 5200) {
    const box = document.getElementById('toasts'), el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = ic(kind === 'warn' ? 'clock' : kind === 'error' ? 'alert' : kind === 'ok' ? 'check' : 'info') + `<span>${msg}</span>`;
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), ms);
  }

  /* ---------- Router and render ---------- */
  function parseRoute() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h === 'films') return { name: 'films' };
    if (h.startsWith('film-')) { const f = filmBySlug(h.slice(5)); if (f) return { name: 'film', f }; }
    if (h === 'cinemas') return { name: 'cinemas' };
    if (h.startsWith('cinema-')) { const ci = D.cinemas.findIndex(c => c.slug === h.slice(7)); if (ci >= 0) return { name: 'cinema', ci }; }
    if (h.startsWith('seats-')) { const s = SHOW.get(h.slice(6)); if (s) return { name: 'seats', s, flow: true }; }
    if (h === 'checkout') return { name: 'checkout', flow: true };
    if (h.startsWith('confirmation-')) return { name: 'confirmation', ref: h.slice(13), priv: true };
    if (h === 'tickets') return { name: 'tickets', priv: true };
    if (h === 'watchlist') return { name: 'watchlist', priv: true };
    if (h === 'account') return { name: 'account', priv: true };
    if (h.startsWith('ticket-')) return { name: 'ticket', ref: h.slice(7), priv: true };
    if (['signin', 'register', 'forgot', 'reset', 'reset-expired', 'verify', 'verify-expired'].includes(h)) return { name: h, auth: true };
    return { name: 'home' };
  }
  const PAGES = { home: pageHome, films: pageFilms, film: pageFilm, cinemas: pageCinemas, cinema: pageCinema, seats: pageSeats, checkout: pageCheckout,
    confirmation: pageConfirmation, tickets: pageTickets, ticket: pageTicket, watchlist: pageWatchlist, account: pageAccount, signin: pageSignin, register: pageSignin, forgot: pageForgot, reset: pageReset, 'reset-expired': pageResetExpired, verify: pageVerify, 'verify-expired': pageVerifyExpired };
  let lastKey = null;
  function focusSig(el) {
    if (el.id) return '#' + CSS.escape(el.id);
    const d = el.dataset || {};
    if (!d.act) return null;
    return `[data-act="${d.act}"]` + ['tab', 'day', 'lang', 'theme', 'k', 'v', 'd', 'dir', 'target'].map(k => (d[k] != null ? `[data-${k}="${CSS.escape(d[k])}"]` : '')).join('');
  }
  function render() {
    let r = parseRoute();
    const key = location.hash || '#home', same = key === lastKey;
    if (r.priv && !S.signedIn) r = { name: 'signin', auth: true, gate: r.name };
    if (!r.auth || r.gate) S.prevHash = key.slice(1);
    if (r.name !== 'forgot') S.forgotSent = null;
    if (r.name !== 'reset') S.resetDone = false;
    if (r.name !== 'account') S.acG = null;
    const top = same ? scroller.scrollTop : 0;
    const fa = document.activeElement, sig = same && fa && scroller.contains(fa) ? focusSig(fa) : null;
    if (r.name === 'film' && S.film.slug !== r.f.slug) S.film = { slug: r.f.slug, tab: 'show', day: null };
    if (r.name === 'cinema' && S.cin.idx !== r.ci) { S.cin.idx = r.ci; S.cin.tab = 'sched'; S.cin.day = null; }
    S.route = r;
    device.classList.toggle('has-bbar', r.name === 'seats');
    scroller.innerHTML = header(r) + `<main id="main" tabindex="-1">${PAGES[r.name](r)}</main>` + (r.flow ? '' : footer());
    document.getElementById('fab-slot').innerHTML = `<button type="button" class="fab" data-act="ai" aria-label="${t('ai.open')}">${ic('spark')}<span class="fab-t" aria-hidden="true">${t('ai.open')}</span></button>`;
    scroller.scrollTop = top;
    if (r.name === 'seats') { fitMap(); initRoving(); }
    if (sig) { const el = scroller.querySelector(sig); if (el) el.focus({ preventScroll: true }); }
    else if (!same && lastKey !== null) document.getElementById('main').focus({ preventScroll: true });
    lastKey = key;
    if (r.name === 'checkout') maybeAutoAuth();
  }
  function setLang(k) {
    S.lang = k; store.set('lang', k);
    device.lang = k; device.dir = k === 'ar' ? 'rtl' : 'ltr';
    const wasPanel = LAY && LAY.kind === 'panel';
    closeLayer(true); render();
    if (wasPanel) openAI();
  }
  function setTheme(x) {
    S.theme = x; store.set('theme', x);
    device.classList.remove('theme-dark', 'theme-light'); device.classList.add('theme-' + x);
    const fromMenu = LAY && LAY.kind === 'menu';
    closeLayer(true); render();
    if (fromMenu) openMenu();
  }
  const POPS = [['lang-pop', '.lang-wrap'], ['acct-pop', '.acct-wrap']];
  function togglePop(id, force) {
    const pop = document.getElementById(id), btn = $(`[aria-controls="${id}"]`); if (!pop || !btn) return;
    const open = force === undefined ? pop.hidden : force;
    pop.hidden = !open; btn.setAttribute('aria-expanded', open);
    if (open) { const cur = pop.querySelector('[aria-pressed="true"]') || pop.querySelector('.mitem'); if (cur) cur.focus(); }
  }

  /* ---------- Events (delegated) ---------- */
  const toggleArr = (arr, v) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); };
  const ACT = {
    skip: () => document.getElementById('main').focus(),
    'lang-pop': () => togglePop('lang-pop'),
    'acct-pop': () => togglePop('acct-pop'),
    'pop-close': () => togglePop('acct-pop', false),
    signout: () => { signOut(); closeLayer(true); if (parseRoute().priv) location.hash = 'home'; else render(); toast(t('acct.signedOut'), 'ok'); },
    'auth-back': () => openAuth('in'),
    'send-again': () => toast(t('auth.sentAgain'), 'ok'),
    resend: () => toast(esc(t('auth.linkSent', { email: S.me.email })), 'ok'),
    'set-lang': a => setLang(a.dataset.lang),
    theme: () => setTheme(S.theme === 'dark' ? 'light' : 'dark'),
    'set-theme': a => setTheme(a.dataset.theme),
    signin: () => openAuth('in'),
    auth: a => openAuth(a.dataset.tab),
    menu: () => openMenu(),
    'menu-go': () => closeLayer(true),
    close: () => closeLayer(),
    scrim: () => closeLayer(),
    trailer: a => openTrailer(a.dataset.film),
    scroll: a => { const el = document.getElementById(a.dataset.target); if (el) el.scrollBy({ left: +a.dataset.dir * el.clientWidth * 0.8 * (S.lang === 'ar' ? -1 : 1), behavior: reduced() ? 'auto' : 'smooth' }); },
    ftab: a => { S.filters.tab = a.dataset.tab; $$('[data-act="ftab"]').forEach(b => b.setAttribute('aria-pressed', b === a)); updateFilms(); },
    filters: () => openFilters(),
    'chip-rm': a => {
      const k = a.dataset.k, v = a.dataset.v;
      if (Array.isArray(S.filters[k])) toggleArr(S.filters[k], v); else S.filters[k] = k === 'day' ? null : '';
      updateFilms(); const b = document.getElementById('fbtn'); if (b) b.focus();
    },
    'clear-filters': () => { const tab = S.filters.tab; S.filters = freshFilters(); S.filters.tab = tab; const q = document.getElementById('q'); if (q) { q.value = ''; q.focus(); } updateFilms(); },
    fopt: a => { const arr = S.filters[a.dataset.k]; toggleArr(arr, a.dataset.v); a.setAttribute('aria-pressed', arr.includes(a.dataset.v)); updateFilms(); },
    freset: () => { const { tab, q } = S.filters; S.filters = freshFilters(); Object.assign(S.filters, { tab, q }); document.getElementById('fbody').innerHTML = filtersBody(); updateFilms(); },
    cfilters: () => openCinFilters(),
    copt: a => { toggleArr(S.cin.formats, a.dataset.v); a.setAttribute('aria-pressed', S.cin.formats.includes(a.dataset.v)); updateCinemas(); },
    'cchip-rm': a => { if (a.dataset.k === 'city') S.cin.city = ''; else toggleArr(S.cin.formats, a.dataset.v); updateCinemas(); const b = $('[data-act="cfilters"]'); if (b) b.focus(); },
    creset: () => { S.cin.city = ''; S.cin.formats = []; const body = document.getElementById('cbody'); if (body) body.innerHTML = cinFiltersBody(); updateCinemas(); },
    tab: a => { const sc = a.dataset.scope; if (sc === 'film') S.film.tab = a.dataset.tab; else if (sc === 'tk') S.tkTab = a.dataset.tab; else S.cin.tab = a.dataset.tab; render(); },
    day: a => { if (a.dataset.scope === 'film') S.film.day = +a.dataset.day; else S.cin.day = +a.dataset.day; render(); },
    seat: a => onSeat(a.dataset.seat),
    party: a => { S.seatUi.party = clamp(S.seatUi.party + +a.dataset.d, 1, 10); document.getElementById('party').textContent = S.seatUi.party; },
    best: () => doBest(),
    zoom: a => zoomMap(+a.dataset.d),
    continue: () => {
      const s = S.route.s;
      if (!(S.hold && S.hold.sid === s.id && S.hold.seats.length)) { toast(t('seats.need'), 'warn'); return; }
      location.hash = 'checkout';
    },
    dlg: a => { const fn = LAY && LAY.actions[a.dataset.k]; if (fn) { closeLayer(true); fn(); } else closeLayer(); },
    'auth-tab': a => {
      S.authTab = a.dataset.tab;
      $$('[data-act="auth-tab"]').forEach(b => b.setAttribute('aria-selected', b === a));
      const ap = document.getElementById('ap'); ap.setAttribute('aria-labelledby', a.id); ap.innerHTML = authPanel();
    },
    'pw-toggle': a => {
      const inp = document.getElementById(a.dataset.for), show = inp.type === 'password';
      inp.type = show ? 'text' : 'password'; a.setAttribute('aria-label', t(show ? 'auth.hide' : 'auth.show')); a.innerHTML = ic(show ? 'eye-off' : 'eye');
    },
    forgot: () => { if (LAY && LAY.kind === 'sheet') openForgot(); else location.hash = 'forgot'; },
    'card-fill': () => {
      S.card = { num: TEST_CARD, exp: `12/${String((new Date().getFullYear() + 3) % 100).padStart(2, '0')}`, cvc: '123' };
      render(); const b = $('[data-form="card"] [type="submit"]'); if (b) b.focus();
    },
    'code-resend': () => resendCode(),
    'code-email': () => resendCode('email'),
    'code-change': () => { S.code = null; S.codeTyped = ''; S.payErr = null; render(); const n = $('#cc-num'); if (n) n.focus(); },
    'cancel-bk': a => confirmCancel(bookingByRef(a.dataset.ref)),
    watch: a => {
      const slug = a.dataset.film;
      if (!S.me) { S.pendingWatch = slug; openAuth('in', 'auth.gateWatch'); return; }
      const on = S.me.watch.includes(slug);
      if (on) S.me.watch = S.me.watch.filter(x => x !== slug); else S.me.watch.push(slug);
      render(); const b = $$('[data-act="watch"]').find(x => x.offsetParent); if (b) b.focus();
      toast(t(on ? 'wl.removed' : 'wl.added'), 'ok');
    },
    'wl-rm': a => {
      const ids = S.me.watch, i = ids.indexOf(a.dataset.film); ids.splice(i, 1);
      render(); const nx = ids[i] || ids[i - 1]; refocus(nx ? '#wl-' + nx : '#wl-none', 'main'); toast(t('wl.removed'), 'ok');
    },
    'ac-genre': a => { toggleArr(S.acG, a.dataset.g); a.setAttribute('aria-pressed', S.acG.includes(a.dataset.g)); },
    'ac-genres-save': () => { S.me.genres = [...S.acG]; toast(t('ac.genresSaved'), 'ok'); },
    delete: () => openDelete(),
    rate: a => openRate(a.dataset.film),
    'rate-rm': a => { const slug = a.dataset.film; delete S.me.ratings[slug]; closeLayer(true); render(); refocus(`[data-act="rate"][data-film="${slug}"]`); toast(t('rt.removed'), 'ok'); },
    feedback: a => openFeedback(a.dataset.ref),
    'fb-reason': a => { toggleArr(S.fb.reasons, a.dataset.k); a.setAttribute('aria-pressed', S.fb.reasons.includes(a.dataset.k)); if (S.fb.reasons.length) showErr('fbr', ''); },
    'pay-checked': () => { S.me.verified = true; S.payErr = null; render(); toast(t('pay.verifiedToast'), 'ok'); pstatus('In the app this re-reads the account (GET /me). Here we assume you opened the link from the email.'); },
    calendar: a => pstatus(`In the app this downloads ${a.dataset.ref}.ics (GET /api/bookings/:id/calendar.ics) for any calendar app. Downloads are blocked in this preview.`),
    genre: a => { toggleArr(S.gpick, a.dataset.g); a.setAttribute('aria-pressed', S.gpick.includes(a.dataset.g)); if (S.gpick.length) document.getElementById('gp-e').hidden = true; },
    'genres-save': () => {
      if (!S.gpick.length) { const e = document.getElementById('gp-e'); e.hidden = false; e.innerHTML = `${ic('alert', 's16')}<span>${t('gp.err')}</span>`; return; }
      S.me.genres = [...S.gpick]; S.me.asked = true; S.gDone = S.route.ref; render(); document.getElementById('gp-done').focus();
    },
    'genres-skip': () => { S.me.asked = true; render(); document.getElementById('main').focus(); toast(t('gp.later')); },
    ai: () => openAI(),
    'ai-chip': a => aiSend(t(a.dataset.q)),
    'ai-go': () => closeLayer(true),
    'ai-seats': a => selectSuggested(a.dataset.sid, a.dataset.seats.split(','))
  };
  const FORMS = {
    quick: () => {
      const c = document.getElementById('qk-c').value, d = document.getElementById('qk-d').value;
      S.filters = freshFilters(); S.filters.cinema = c; S.filters.day = d === '' ? null : +d;
      if (c !== '') { S.cinemaPref = c; store.set('cinema', c); }
      location.hash = 'films';
    },
    auth: f => authSubmit(f),
    forgot: f => {
      if (!checkForm(f)) return;
      const email = f.querySelector('[data-v="email"]').value.trim().toLowerCase();
      if (LAY) { openForgot(email); return; }
      S.forgotSent = email; render(); document.getElementById('st-h').focus();
    },
    reset: f => { if (!checkForm(f)) return; if (S.signedIn) signOut(); S.resetDone = true; render(); document.getElementById('st-h').focus(); },
    ai: () => { const inp = document.getElementById('ai-in'), v = inp.value; inp.value = ''; aiSend(v); },
    profile: f => {
      if (!checkForm(f)) return;
      S.me.first = f.querySelector('#ac-first').value.trim(); S.me.last = f.querySelector('#ac-last').value.trim();
      render(); $('[data-form="profile"] [type="submit"]').focus(); toast(t('ac.saved'), 'ok');
    },
    card: f => pay(f),
    // POST /checkouts/:id/payment/confirm (step 2), with an idempotency key; 3 wrong codes lock the attempt (BR-18).
    code: f => {
      const c = S.code; if (!c || S.paying || !checkForm(f)) return;
      const typed = f.querySelector('#cd-in').value.trim(), next = S.codeNext; S.codeNext = null;
      S.paying = true; busyBtn(f.querySelector('[type="submit"]'), t('code.confirming'));
      setTimeout(() => {
        S.paying = false;
        if (S.code !== c) return; // the hold ran out meanwhile
        if (next === 'expired' || Date.now() - c.at > 5 * 60 * 1000) { codeError(t('code.expiredErr')); return; }
        if (typed !== c.value) {
          c.wrong += 1;
          if (c.wrong >= 3) { S.code = null; S.codeTyped = ''; S.payErr = { k: 'locked' }; render(); const a = $('.pay-alert'); if (a) a.focus(); return; }
          codeError(t(c.wrong === 2 ? 'code.wrong1' : 'code.wrong2'));
          return;
        }
        paySuccess();
      }, 700);
    },
    codes: f => {
      if (!checkForm(f)) return;
      const ch = f.querySelector('[name="codes"]:checked').value, ph = digits(f.querySelector('#ac-phone').value);
      Object.assign(S.me, { codes: ch, phone: ph });
      render(); const b = $('[data-form="codes"] [type="submit"]'); if (b) b.focus();
      toast(ch === 'sms' ? t('ac.codesSms', { phone: `<bdi dir="ltr">${phoneText(ph)}</bdi>` }) : esc(t('ac.codesEmail', { email: S.me.email })), 'ok');
    },
    password: f => {
      if (!checkForm(f)) return;
      if (S.pwFail) { S.pwFail = false; showFormAlert(f, 'ac.pwWrong'); return; }
      f.reset(); f.querySelector('.form-alert').hidden = true; toast(t('ac.pwDone'), 'ok');
    },
    delete: f => { if (!checkForm(f)) return; closeLayer(true); signOut(); location.hash = 'home'; toast(t('del.done'), 'ok'); },
    rate: f => {
      if (!S.rtStars) { showErr('rt', t('rt.err')); f.querySelector('[name="rt"]').focus(); return; }
      const slug = f.dataset.film;
      S.me.ratings[slug] = { stars: S.rtStars, review: f.querySelector('#rt-review').value.trim() };
      closeLayer(true); render(); refocus(`[data-act="rate"][data-film="${slug}"]`); toast(t('rt.saved'), 'ok');
    },
    feedback: f => {
      const fb = S.fb;
      if (!fb.score) { showErr('fb', t('fb.errScore')); f.querySelector('[name="fb"]').focus(); return; }
      if (fb.score <= 3 && !fb.reasons.length) { showErr('fbr', t('fb.errReason')); f.querySelector('[data-act="fb-reason"]').focus(); return; }
      bookingByRef(fb.ref).feedback = { score: fb.score, reasons: [...fb.reasons], comment: f.querySelector('#fb-c').value.trim() };
      closeLayer(true); render(); refocus('#tr-' + fb.ref, 'pb-t'); toast(t('fb.thanks'), 'ok');
    }
  };
  device.addEventListener('click', e => {
    POPS.forEach(([id, wrap]) => { const pop = document.getElementById(id); if (pop && !pop.hidden && !e.target.closest(wrap)) togglePop(id, false); });
    const a = e.target.closest('[data-act]');
    if (!a || !device.contains(a)) return;
    if (a.hasAttribute('disabled')) return;
    const fn = ACT[a.dataset.act]; if (fn) fn(a, e);
  });
  device.addEventListener('submit', e => { e.preventDefault(); const fn = FORMS[e.target.dataset.form]; if (fn) fn(e.target); });
  device.addEventListener('input', e => {
    const el = e.target;
    // Card and code fields keep only digits, grouped as they're read; the state survives a re-render.
    if (el.id === 'cc-num') { el.value = groups4(el.value); S.card.num = el.value; const b = document.getElementById('cc-brand'); if (b) b.textContent = brandOf(digits(el.value)); }
    else if (el.id === 'cc-exp') { const d = digits(el.value).slice(0, 4); el.value = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; S.card.exp = el.value; }
    else if (el.id === 'cc-cvc') { el.value = digits(el.value).slice(0, 4); S.card.cvc = el.value; }
    else if (el.id === 'cd-in') { el.value = digits(el.value).slice(0, 6); S.codeTyped = el.value; }
    else if (el.id === 'ac-phone') el.value = digits(el.value).slice(0, 8);
    if (el.id === 'q') { S.filters.q = el.value; updateFilms(); }
    else if (el.id === 'cq') { S.cin.q = el.value; updateCinemas(); }
    else if (el.tagName === 'TEXTAREA' && el.maxLength > 0) { const c = document.getElementById(el.id + '-c'); if (c) c.textContent = `${el.value.length}/${el.maxLength}`; }
    else if (el.dataset && el.dataset.v && el.getAttribute('aria-invalid') === 'true') validateField(el);
  });
  device.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'fc-cin') { S.cinemaPref = el.value; store.set('cinema', el.value); S.film.day = null; render(); }
    else if (el.id === 'f-city') {
      S.filters.city = el.value;
      if (S.filters.cinema !== '' && el.value && D.cinemas[S.filters.cinema].city !== el.value) S.filters.cinema = '';
      document.getElementById('f-cin').innerHTML = cinemaOptions(S.filters.cinema, t('home.allCinemas'), S.filters.city); updateFilms();
    }
    else if (el.id === 'f-cin') { S.filters.cinema = el.value; updateFilms(); }
    else if (el.id === 'f-day') { S.filters.day = el.value === '' ? null : +el.value; updateFilms(); }
    else if (el.id === 'c-city') { S.cin.city = el.value; updateCinemas(); }
    else if (el.name === 'codes') { const p = document.getElementById('ac-phone'); if (p && p.getAttribute('aria-invalid') === 'true') validateField(p); }
    else if (el.id === 'ac-lang') setLang(el.value);
    else if (el.name === 'rt') {
      S.rtStars = +el.value; $$('.stars-in label').forEach((l, i) => l.classList.toggle('on', i < S.rtStars));
      document.getElementById('rt-val').textContent = t('rt.outOf', { n: S.rtStars }); showErr('rt', '');
    }
    else if (el.name === 'fb') { S.fb.score = +el.value; document.getElementById('fb-val').textContent = `${el.value} · ${t('fb.s' + el.value)}`; document.getElementById('fbr-t').textContent = t(S.fb.score <= 3 ? 'fb.reasonsReq' : 'fb.reasonsOpt'); showErr('fb', ''); if (S.fb.score > 3) showErr('fbr', ''); }
    else if (el.type === 'checkbox' && el.dataset.v) validateField(el);
  });
  device.addEventListener('focusout', e => {
    const el = e.target;
    if (el.dataset && el.dataset.v && el.dataset.v !== 'terms' && (el.value || el.getAttribute('aria-invalid') === 'true')) validateField(el);
  });
  device.addEventListener('keydown', e => {
    const el = e.target;
    if (el.classList && el.classList.contains('seat') && el.closest('#map')) {
      const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
      if (!keys.includes(e.key)) return;
      e.preventDefault();
      const seats = $$('#map .seat'), r = +el.dataset.r, c = +el.dataset.c, row = seats.filter(x => +x.dataset.r === r), i = row.indexOf(el);
      let next;
      if (e.key === 'ArrowRight') next = row[i + 1];
      else if (e.key === 'ArrowLeft') next = row[i - 1];
      else if (e.key === 'Home') next = row[0];
      else if (e.key === 'End') next = row[row.length - 1];
      else {
        const nr = seats.filter(x => +x.dataset.r === r + (e.key === 'ArrowDown' ? 1 : -1));
        if (nr.length) next = nr.reduce((a, b) => (Math.abs(+b.dataset.c - c) < Math.abs(+a.dataset.c - c) ? b : a));
      }
      if (next) { el.tabIndex = -1; next.tabIndex = 0; next.focus(); }
    } else if (el.getAttribute && el.getAttribute('role') === 'tab' && el.dataset.act === 'tab' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const tabs = $$('[data-act="tab"]'), i = tabs.indexOf(el), fwd = (e.key === 'ArrowRight') !== (S.lang === 'ar');
      const next = tabs[(i + (fwd ? 1 : -1) + tabs.length) % tabs.length]; next.click();
    } else if (e.key === 'Escape') {
      POPS.forEach(([id]) => { const pop = document.getElementById(id); if (pop && !pop.hidden) { togglePop(id, false); $(`[aria-controls="${id}"]`).focus(); } });
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || LAY || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    const q = document.getElementById('q') || document.getElementById('cq');
    if (q) { e.preventDefault(); q.focus(); }
  });

  /* ---------- Prototype review bar ---------- */
  let pTimer = null;
  function pstatus(msg) {
    const el = document.getElementById('pstatus'); el.textContent = msg;
    clearTimeout(pTimer); pTimer = setTimeout(() => { el.textContent = ''; }, 9000);
  }
  function setDevice(d) {
    S.device = d; store.set('device', d);
    stage.classList.toggle('phone', d === 'phone');
    document.querySelectorAll('[data-pdev]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pdev === d));
    requestAnimationFrame(() => fitMap());
  }
  function setVisitor(v) {
    closeLayer(true);
    if (v === 'guest') signOut(); else signIn(persona(v), v);
    if (parseRoute().priv && !S.signedIn) location.hash = 'home'; else render();
    pstatus(v === 'guest' ? 'Viewing as a guest.' : v === 'new' ? 'Signed in as a new customer: no bookings yet and the email is not confirmed.' : 'Signed in as a returning customer with bookings, ratings and a watchlist.');
  }
  function asReturning() { if (S.visitor !== 'returning') signIn(persona('returning'), 'returning'); }
  const later = fn => setTimeout(fn, 150); // after the hash change has rendered the page
  function go(h) { closeLayer(true); if (location.hash === '#' + h) render(); else location.hash = h; }
  function ensureHold() {
    if (S.hold && S.hold.seats.length) return;
    const s = pickShow({ film: 'dune-part-two', fmt: 'IMAX' }) || pickShow();
    const runs = bestRuns(s, 2); if (runs.length) startHold(s, runs[0].cells.map(c => c.id));
  }
  const JUMPS = {
    home: () => go('home'),
    films: () => { S.filters = freshFilters(); go('films'); },
    'films-empty': () => { S.filters = freshFilters(); S.filters.q = 'Kubrick'; go('films'); },
    film: () => go('film-dune-part-two'),
    'film-soon': () => go('film-the-godfather'),
    cinemas: () => go('cinemas'),
    cinema: () => go('cinema-pathe-azur-city'),
    seats: () => go('seats-' + (pickShow({ film: 'dune-part-two', fmt: 'IMAX' }) || pickShow()).id),
    'seats-full': () => go('seats-' + (pickShow({ full: true }) || pickShow()).id),
    checkout: () => { ensureHold(); go('checkout'); },
    auth: () => { ensureHold(); signOut(); S.autoAuth = null; go('checkout'); },
    signin: () => go('signin'),
    register: () => go('register'),
    forgot: () => { S.forgotSent = null; go('forgot'); },
    reset: () => { S.resetDone = false; go('reset'); },
    'reset-expired': () => go('reset-expired'),
    verify: () => go('verify'),
    'verify-expired': () => go('verify-expired'),
    pay: () => { if (!S.signedIn) signIn(persona('returning'), 'returning'); ensureHold(); go('checkout'); },
    'pay-email': () => { signIn(persona('new'), 'new'); ensureHold(); go('checkout'); },
    'pay-code': () => { signIn(persona('returning'), 'returning'); ensureHold(); go('checkout'); later(() => sendCode(digits(TEST_CARD))); },
    'account-codes': () => { asReturning(); go('account'); later(() => { const el = document.getElementById('ac-codes'); if (el) el.scrollIntoView({ block: 'center' }); }); },
    tickets: () => { asReturning(); S.tkTab = 'up'; go('tickets'); },
    account: () => { asReturning(); go('account'); },
    'account-new': () => { signIn(persona('new'), 'new'); go('account'); },
    'delete-dlg': () => { signIn(persona('new'), 'new'); go('account'); later(openDelete); },
    watchlist: () => { asReturning(); go('watchlist'); },
    'watchlist-empty': () => { signIn(persona('new'), 'new'); go('watchlist'); },
    'home-rec': () => { asReturning(); go('home'); later(() => { const el = document.getElementById('rec-t'); if (el) el.scrollIntoView({ block: 'start' }); }); },
    'home-cold': () => { signIn(persona('new'), 'new'); go('home'); later(() => { const el = document.getElementById('rec-t'); if (el) el.scrollIntoView({ block: 'start' }); }); },
    'film-wl': () => { asReturning(); go('film-interstellar'); },
    'film-watched': () => { asReturning(); go('film-inception'); },
    'tickets-past': () => { asReturning(); S.tkTab = 'past'; go('tickets'); },
    'tickets-empty': () => { signIn(persona('new'), 'new'); S.tkTab = 'up'; go('tickets'); },
    'tk-live': () => { asReturning(); go('ticket-SC-7KQ4M2'); },
    'tk-soon': () => { asReturning(); go('ticket-SC-3MD9PA'); },
    'tk-used': () => { asReturning(); go('ticket-SC-H2WQ8T'); },
    'tk-cx': () => { asReturning(); go('ticket-SC-K8RV3N'); },
    'cancel-dlg': () => { asReturning(); go('ticket-SC-7KQ4M2'); later(() => confirmCancel(bookingByRef('SC-7KQ4M2'))); },
    rate: () => { asReturning(); S.tkTab = 'past'; go('tickets'); later(() => openRate('oppenheimer')); },
    feedback: () => { asReturning(); S.tkTab = 'past'; go('tickets'); later(() => openFeedback('SC-H2WQ8T')); },
    'confirm-first': () => { closeLayer(true); signIn(persona('new'), 'new'); ensureHold(); paySuccess(); },
    confirm: () => { closeLayer(true); signIn(persona('returning'), 'returning'); ensureHold(); paySuccess(); },
    ai: () => { closeLayer(true); openAI(); },
    'ai-me': () => { closeLayer(true); asReturning(); render(); openAI(); },
    'ai-bk': () => { closeLayer(true); asReturning(); render(); openAI(); aiSend(t('ai.cNext')); },
    'ai-rec': () => { closeLayer(true); asReturning(); render(); openAI(); aiSend(t('ai.cRec')); }
  };
  const SCN = {
    other: () => {
      const r = S.route; if (!r || r.name !== 'seats') { pstatus('Open a seat map first, then run this again.'); return; }
      const s = r.s, { L, others } = seatsOf(s), mine = myCells(s), mid = L.width / 2;
      const dist = c => (mine.length ? Math.min(...mine.map(m => Math.abs(m.r - c.r) * 3 + Math.abs(centreOf(m) - centreOf(c)))) : Math.abs(centreOf(c) - mid) + Math.abs(c.r - L.nRows * 0.6) * 2);
      const cand = L.seats.filter(c => !others.has(c.id) && !mine.includes(c)).sort((a, b) => dist(a) - dist(b))[0];
      if (!cand) { pstatus('No free seat left to take.'); return; }
      others.set(cand.id, 'held'); refreshSeat(s, cand.id, 'fadein');
      pstatus(`Another visitor now holds ${cand.id}. It faded in as "held by someone".`);
    },
    'fail-in': () => { S.authFail = 'creds'; pstatus('The next sign-in will fail with "Email or password is incorrect". Open Sign in and try it.'); },
    'fail-up': () => { S.authFail = 'taken'; pstatus('The next account you create will be refused: the email already has an account.'); },
    'pay-declined': () => { S.payNext = 'declined'; pstatus('The next payment will be declined. Go to › Checkout, signed in, then pay.'); },
    'pay-price': () => { S.payNext = 'price'; pstatus('The next payment will see a price change. Go to › Checkout, signed in, then pay.'); },
    'pay-closed': () => { S.payNext = 'closed'; pstatus('The next payment will find that sales have closed. Go to › Checkout, signed in, then pay.'); },
    'pay-unverified': () => { S.payNext = 'unverified'; pstatus('The next payment will ask for a confirmed email. Go to › Checkout, signed in, then pay.'); },
    'pay-expired': () => { S.payNext = 'expired'; pstatus('The next payment will find that the hold ran out. Go to › Checkout, signed in, then pay.'); },
    'code-expired': () => { S.codeNext = 'expired'; pstatus('The next code you confirm will have expired. Go to › Checkout: code step, then confirm.'); },
    'pw-wrong': () => { S.pwFail = true; pstatus('The next password change will fail: the current password is wrong. Go to › Account page.'); },
    lost: () => { S.lostArmed = true; pstatus('The next free seat you click will be taken by someone else a moment earlier.'); },
    two: () => { if (!S.hold) { pstatus('Hold a seat first: open a seat map and pick a seat.'); return; } S.hold.exp = Date.now() + 120500; S.hold.w2 = false; S.hold.w1 = false; pstatus('Timer set to 2:00. Warnings come at 2:00 and 1:00.'); },
    expire: () => { if (!S.hold) { pstatus('Hold a seat first: open a seat map and pick a seat.'); return; } S.hold.exp = Date.now(); },
    replace: () => {
      const cur = S.route && S.route.name === 'seats' ? S.route.s : null;
      const s = pickShow({ film: 'inception', notId: cur && cur.id }) || pickShow({ notId: cur && cur.id });
      const runs = bestRuns(s, 2); if (!runs.length) return;
      const ids = runs[0].cells.map(c => c.id); startHold(s, ids); render();
      pstatus(`You now hold ${ids.join(', ')} for ${D.films[s.fi].title}. Open another seat map and pick a seat to see the confirmation.`);
    },
    reset: () => {
      signOut();
      Object.assign(S, { hold: null, lostArmed: false, autoAuth: null, authFail: null, payNext: null, payErr: null, code: null, codeNext: null, codeTyped: '', card: { num: '', exp: '', cvc: '' }, filters: freshFilters() });
      Object.keys(SEATS).forEach(k => delete SEATS[k]);
      go('home'); pstatus('Demo reset.');
    }
  };
  document.querySelectorAll('[data-pdev]').forEach(b => b.addEventListener('click', () => setDevice(b.dataset.pdev)));
  document.getElementById('pvisitor').addEventListener('change', e => setVisitor(e.target.value));
  document.getElementById('pjump').addEventListener('change', e => { const v = e.target.value; e.target.value = ''; if (v && JUMPS[v]) JUMPS[v](); });
  document.querySelectorAll('[data-pscn]').forEach(b => b.addEventListener('click', () => { b.closest('details').open = false; SCN[b.dataset.pscn](); }));

  /* ---------- Boot ---------- */
  function init() {
    device.lang = S.lang; device.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
    device.classList.remove('theme-dark', 'theme-light'); device.classList.add('theme-' + S.theme);
    setDevice(S.device);
    render();
    window.addEventListener('hashchange', () => { closeLayer(true); render(); });
    setInterval(tick, 250);
    setInterval(liveTick, 4500);
    const ro = new ResizeObserver(() => { if (!S.seatUi.size) fitMap(); });
    ro.observe(scroller);
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ lang: S.lang, theme: S.theme, device: S.device, visitor: S.visitor, cinemaPref: S.cinemaPref }));
  const boot = data => {
    data = data || {};
    ['lang', 'theme', 'device', 'cinemaPref'].forEach(k => { if (data[k] !== undefined) S[k] = data[k]; });
    if (data.visitor === 'new' || data.visitor === 'returning') signIn(persona(data.visitor), data.visitor);
    init();
  };
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
