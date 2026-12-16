// Euclid's Elements, laid out as Biblia is: a library page (a tree that opens division → book → its sections and propositions),
// a reading page (a slim header with the way back, where you are, and settings; the text; a pager fixed at the foot), and a
// and the settings, About and account pages. Routes: #/ (library), #/read/<book>/<unit> (reading), #/settings, #/about, #/sources,
// #/account, #/terms, #/privacy. Older links (#book-1/<unit>) still open.
const $ = (id) => document.getElementById(id);
const app = $('app');
const ROMANS = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII'];
const STORAGE = { position:'ecclesia.archimedes.position', positions:'ecclesia.archimedes.positions', size:'ecclesia.archimedes.size', theme:'ecclesia.archimedes.theme', marks:'ecclesia.archimedes.marks', open:'ecclesia.archimedes.open', spacing:'ecclesia.archimedes.spacing' };
/** The library's top level, as Biblia's testaments → divisions: the work, then the four traditional parts of the Elements. */
let DIVISIONS = []; // the works, read from the data file
const SECTION_NATIVE = { definitions:'Ὅροι', postulates:'Αἰτήματα', 'common-notions':'Κοιναὶ ἔννοιαι' };
const SECTION_NOUN = { definitions:'definitions', postulates:'postulates', 'common-notions':'common notions' };
const ICON = {
  back:'<path d="M15 6l-6 6 6 6"/>',
  chev:'<path d="M9 6l6 6-6 6"/>',
  account:'<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/>',
  settings:'<path d="M4 7h10M18 7h2M4 12h2M10 12h10M4 17h8M16 17h4"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="17" r="2"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON[name]}</svg>`;

let books = [], flatUnits = [], sources = {}, currentIndex = -1, saveTimer, currentSites, goLearnBridge;
// GoLearn's bridge keeps hold of these two buttons and writes their labels ("Sign in to GoLearn", "Saved words (3)"), so they
// live for the whole visit and are moved into whichever page shows them.
const accountButton = Object.assign(document.createElement('button'), { type:'button', className:'linkbtn', id:'account-open', textContent:'Sign in to GoLearn' });
const savedButton = Object.assign(document.createElement('button'), { type:'button', className:'btn', id:'saved-open', textContent:'Saved words' });

// ───────────────────────────── small helpers ─────────────────────────────
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false || v === null) continue;
    if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) if (c !== undefined && c !== null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const EL_UNITS = ['', 'α', 'β', 'γ', 'δ', 'ε', 'ϛ', 'ζ', 'η', 'θ'], EL_TENS = ['', 'ι', 'κ', 'λ', 'μ', 'ν', 'ξ', 'ο', 'π', 'ϟ'], EL_HUNDREDS = ['', 'ρ', 'σ', 'τ', 'υ', 'φ', 'χ', 'ψ', 'ω', 'ϡ'];
/** Greek (Milesian) numeral with the keraia, as Biblia writes chapter numbers. */
const greekNumeral = (n) => (n >= 1 && n <= 999 ? `${EL_HUNDREDS[Math.floor(n / 100)]}${EL_TENS[Math.floor((n % 100) / 10)]}${EL_UNITS[n % 10]}ʹ` : String(n));
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage may be off */ } } };
const roman = (book, i = books.indexOf(book)) => book.roman || ROMANS[i];
/** "Book II" inside a work of several books; the work's own name where it has only one. */
const bookName = (book) => (book.single ? book.work : `Book ${roman(book)}`);
const workBook = (book) => (book.single ? book.work : `${book.work} ${roman(book)}`);
const isProp = (unit) => unit.kind === 'proposition';
const propNumber = (unit) => Number(unit.id.match(/(?:prop|proposition)[-:]?(\d+)$/i)?.[1] || unit.title?.match(/\d+/)?.[0] || 0);
const unitName = (unit) => (isProp(unit) ? `Proposition ${propNumber(unit)}` : unit.title || 'Postulates');
const unitNative = (unit) => (isProp(unit) ? greekNumeral(propNumber(unit)) : SECTION_NATIVE[unit.kind] || '');
const bookNative = (book) => book.native || '';
const unitHref = (book, unit) => `#/read/${book.number}/${encodeURIComponent(unit.id)}`;
const firstWords = (unit, n = 64) => { const t = unit.entries?.[0]?.paragraphs?.[0] || ''; return t.length > n ? `${t.slice(0, t.lastIndexOf(' ', n) > 20 ? t.lastIndexOf(' ', n) : n)} …` : t; };
const propCount = (book) => (book.units || []).filter(isProp).length;

// ───────────────────────────── settings ─────────────────────────────
function themeMode() { const t = store.get(STORAGE.theme); return t === 'light' || t === 'dark' ? t : 'auto'; }
function applyTheme() {
  const mode = themeMode();
  const dark = mode === 'dark' || (mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#211e1a' : '#f1e8d7');
}
function greekSize() {
  const s = Number(store.get(STORAGE.size));
  if (s >= 16 && s <= 36) return s;
  // Migrate Euclid's earlier rem preference to Biblia's pixel setting.
  if (s >= 1.1 && s <= 2.1) return Math.round(s * 16);
  return 22;
}
function lineSpacing() { const s = Number(store.get(STORAGE.spacing)); return s >= 1.4 && s <= 2.6 ? s : 1.85; }
function applyType() {
  document.documentElement.style.setProperty('--greek-size', `${greekSize()}px`);
  document.documentElement.style.setProperty('--greek-leading', String(lineSpacing()));
}
function marksOn() { return store.get(STORAGE.marks) !== 'off'; }
function applyMarks() { document.documentElement.setAttribute('data-level-marks', marksOn() ? 'on' : 'off'); }
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
applyTheme(); applyType(); applyMarks();

/** Which library rows are open (a list of ids), remembered on the device; the four parts are open until closed. */
function openSet() { try { const v = JSON.parse(store.get(STORAGE.open) || 'null'); if (Array.isArray(v)) return new Set(v); } catch { /* fall through */ } return new Set(['archimedes', ...DIVISIONS.map((d) => d.id), ...books.map((b) => `book-${b.number}`)]); }
function saveOpen(set) { store.set(STORAGE.open, JSON.stringify([...set])); }
function legacyPosition() { try { return JSON.parse(store.get(STORAGE.position) || 'null'); } catch { return null; } }
function savedPositions() { try { const v = JSON.parse(store.get(STORAGE.positions) || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } }
/** Every book's own place: book number → { book, unit, at }, only those that still resolve to a real unit. The old single place stands in for its book when that book has none. */
function positions() {
  const map = new Map(), legacy = legacyPosition();
  for (const [book, p] of Object.entries(savedPositions())) if (p && typeof p.unit === 'string' && positionIndex({ book, unit: p.unit }) >= 0) map.set(String(book), { book: String(book), unit: p.unit, at: Number(p.at) || 0 });
  if (legacy && positionIndex(legacy) >= 0 && !map.has(String(legacy.book))) map.set(String(legacy.book), { book: String(legacy.book), unit: legacy.unit, at: 0 });
  return map;
}
function lastPosition() {
  const legacy = legacyPosition();
  let best = null;
  for (const p of positions().values()) if (!best || p.at > best.at || (p.at === best.at && legacy && String(legacy.book) === p.book && legacy.unit === p.unit)) best = p;
  return best || legacy;
}
function savePosition(book, unit, reference) {
  const map = savedPositions(), legacy = legacyPosition();
  store.set(STORAGE.position, JSON.stringify({ book: book.number, unit: unit.id, title: reference }));
  // the old single place is carried into the map before it is overwritten above, so its book keeps it
  if (legacy && positionIndex(legacy) >= 0 && !map[legacy.book]) map[legacy.book] = { unit: legacy.unit, at: 0 };
  map[book.number] = { unit: unit.id, at: Date.now() };
  store.set(STORAGE.positions, JSON.stringify(map));
}
function positionIndex(p) { return p ? flatUnits.findIndex((x) => String(x.book.number) === String(p.book) && x.unit.id === p.unit) : -1; }

// ───────────────────────────── shared chrome ─────────────────────────────
function topbar(current) {
  return h('header', { class: 'topbar' },
    h('a', { href: '#/', class: 'topbar__title', 'aria-label': 'Archimedes, the library' }, 'Archimedes'),
    h('div', { class: 'topbar__spacer' }),
    h('a', { href: '#/account', class: `iconbtn${current === 'account' ? ' iconbtn--active' : ''}`, 'aria-label': 'GoLearn account', title: 'GoLearn account', ...(current === 'account' ? { 'aria-current': 'page' } : {}), html: svg('account') }),
    h('a', { href: '#/settings', class: `iconbtn${current === 'settings' ? ' iconbtn--active' : ''}`, 'aria-label': 'Settings', title: 'Settings', ...(current === 'settings' ? { 'aria-current': 'page' } : {}), html: svg('settings') }));
}
function collapsible(open, inner) {
  const box = h('div', { class: 'collapsible', 'data-open': String(open) }, h('div', { class: 'collapsible__inner', ...(open ? {} : { inert: true }) }, inner));
  return box;
}
/** One folding row of the library: a head (chevron, English title, Greek title, count) over its children. */
function libGroup(level, id, title, native, meta, children, opened, current = false) {
  const head = h('button', { type: 'button', class: 'lib__head', 'aria-expanded': String(opened.has(id)) },
    h('span', { class: `lib__chev${opened.has(id) ? ' lib__chev--open' : ''}`, 'aria-hidden': 'true', html: svg('chev') }),
    h('span', { class: 'lib__title' }, title),
    native ? h('span', { class: 'lib__native', lang: 'grc' }, native) : null,
    h('span', { class: 'lib__meta' }, meta));
  let body;
  const group = h('div', { class: `lib__group lib__group--${level}${current ? ' lib__group--current' : ''}`, 'data-id': id }, head);
  const build = () => h('div', { class: 'lib__children' }, children());
  // the children are made when first opened: Book X alone has 116 rows
  body = collapsible(opened.has(id), opened.has(id) ? build() : '');
  group.append(body);
  head.addEventListener('click', () => {
    const open = !opened.has(id);
    if (open) opened.add(id); else opened.delete(id);
    saveOpen(opened);
    const inner = body.firstElementChild;
    if (open && !inner.childElementCount) inner.append(build());
    body.dataset.open = String(open);
    inner.toggleAttribute('inert', !open);
    head.setAttribute('aria-expanded', String(open));
    head.firstElementChild.classList.toggle('lib__chev--open', open);
  });
  return group;
}

// ───────────────────────────── the library (home) ─────────────────────────────
function renderHome() {
  currentIndex = -1; publishUnit(undefined);
  document.title = 'Archimedes — Ecclesia';
  const opened = openSet();
  const at = lastPosition();
  const atIndex = positionIndex(at);
  const here = atIndex >= 0 ? flatUnits[atIndex] : undefined;
  const places = new Map([...positions()].map(([n, p]) => [n, flatUnits[positionIndex(p)]]));
  const shortName = (unit) => (isProp(unit) ? `Prop. ${propNumber(unit)}` : unitName(unit));
  const entryFor = (book, unit) => {
    const isAt = places.get(String(book.number))?.unit === unit;
    const prose = isProp(unit) || (unit.entries?.length === 1); const preview = prose ? firstWords(unit) : `${unit.entries?.length || 0} ${SECTION_NOUN[unit.kind] || 'entries'}`;
    return h('a', { href: unitHref(book, unit), role: 'listitem', class: `entry${isAt ? ' entry--at' : ''}${isProp(unit) ? ' entry--prop' : ''}`, 'aria-label': `${workBook(book)}, ${unitName(unit)}`, ...(isAt ? { 'aria-current': 'location' } : {}) },
      h('span', { class: 'entry__num' }, unitName(unit)),
      h('span', { class: 'entry__native', lang: 'grc' }, unitNative(unit)),
      h('span', { class: 'entry__preview', ...(prose ? { lang: unit.entries[0].langs?.[0] === 'lat' ? 'la' : unit.entries[0].langs?.[0] === 'ger' ? 'de' : 'grc' } : {}) }, preview));
  };
  const resumeFor = (book, unit) => h('a', { href: unitHref(book, unit), role: 'listitem', class: 'entry entry--resume', 'aria-label': `Resume ${workBook(book)}, ${unitName(unit)}` },
    h('span', { class: 'entry__num' }, 'Resume'),
    h('span', { class: 'entry__preview' }, `${bookName(book)} · ${unitName(unit)}`));
  const bookGroup = (book) => libGroup(3, `book-${book.number}`, book.single ? 'Text' : `Book ${roman(book)}`, bookNative(book), places.has(String(book.number)) ? `at ${shortName(places.get(String(book.number)).unit)}` : propCount(book) ? `${propCount(book)} props` : `${book.units.length} ${book.units.length === 1 ? 'part' : 'parts'}`,
    () => h('div', { class: 'entrylist', role: 'list', 'aria-label': `${workBook(book)} contents` }, h('p', { class: 'lib__subtitle' }, book.single ? null : book.title, book.status ? `${book.single ? '' : '. '}${book.status}` : null), places.has(String(book.number)) ? resumeFor(book, places.get(String(book.number)).unit) : null, (book.units || []).map((u) => entryFor(book, u))),
    opened, here?.book === book);
  const divisionGroup = (d) => libGroup(2, d.id, d.title, d.native, `${d.books.length} ${d.books.length === 1 ? 'book' : 'books'}`,
    () => d.books.map((n) => books.find((b) => b.number === n)).filter(Boolean).map(bookGroup), opened, !!here && d.books.includes(here.book.number));
  const tree = h('nav', { class: 'lib', 'aria-label': 'Books' },
    libGroup(1, 'archimedes', 'The Works', 'Ἀρχιμήδους', `${DIVISIONS.filter((d) => d.id !== 'arch.frag').length} works`, () => DIVISIONS.map(divisionGroup), opened));
  const accountLine = h('p', { class: 'accountline' }, accountButton);
  const cont = here ? h('a', { class: 'home__continue', href: unitHref(here.book, here.unit) },
    h('span', { class: 'home__continue-label' }, 'Continue reading'),
    h('div', { class: 'home__continue-ref' }, `${workBook(here.book)} · ${unitName(here.unit)}`),
    h('div', { class: 'home__continue-sub', lang: 'grc' }, `${bookNative(here.book)} · ${unitNative(here.unit)}`)) : null;
  const about = h('div', { class: 'home__about' },
    h('p', {}, 'Greek: Heiberg’s second edition (1910–15, public domain). English: Heath (1897; the Method, 1912), a paraphrase in modern notation. Each work states what survives; how far each text has been checked is set out under Sources and limits. Every word is read by GoLearn’s Greek analyser; nothing here has been reviewed by a classicist. ', h('a', { href: '#/sources' }, 'Sources and limits')),
    h('p', {}, 'Part of ', h('a', { href: '../' }, 'Ecclesia'), '’s library.'));
  app.replaceChildren(h('div', {}, topbar('home'), h('main', { class: 'page home route-fade' },
    h('h1', { class: 'home__title' }, h('span', { class: 'gr', lang: 'grc' }, 'Ἀρχιμήδους'), 'Archimedes'),
    h('p', { class: 'home__subtitle' }, 'The Greek of Heiberg’s second edition beside Heath’s English, the figure kept in view, with GoLearn’s analysis of every word underneath.'),
    h('div', { class: 'home__rule' }), accountLine, cont, tree, about)));
  window.scrollTo(0, 0);
}

// ───────────────────────────── the reading page ─────────────────────────────
const SVGNS = 'http://www.w3.org/2000/svg';
/** The points a letter group names: a letter keeps a printed mark (Δ̨ is not Δ), but not the dot for an uncertain reading. */
const points = (group) => group.normalize('NFD').replace(/\u0323/g, '').match(/\P{M}\p{M}*/gu) || [];
/** The labelled figure, drawn from the data file (line art after the edition's figure), in a dock that stays in view. */
const shortCite = (cite) => cite.match(/^Heiberg² I{1,2} pp?\. [\d–, ]*\d/)?.[0] || cite.split(' (')[0];
function figureDock(figures, lit) { const dock = h('figure', { class: 'figure-dock' }, h('div', { class: 'figure-row' }, ...figures.map((f, fi) => oneFigure(f, lit, fi, f.scope ? 1 : Math.min(1.7, 1 + 0.35 * (figures.length - 1)))))); dock.append(h('figcaption', { class: 'diagram-caption' }, `${[...new Set(figures.map((f) => shortCite(f.cite)))].join('; ')}. Redrawn; not a facsimile.`)); return dock; }
/** II.10 has twelve figures: the dock shows those belonging to the paragraph being read (from each figure's scope). */
let stopFollowing = null;
function followParagraphs(col, figures) {
  const dock = col.querySelector('.figure-dock'), drawn = [...dock.querySelectorAll('.figure__svg')], caption = dock.querySelector('figcaption');
  const marked = [...col.querySelectorAll('[data-para]')]; dock.classList.add('figure-dock--follow'); let shown = '';
  const wanted = (n) => { const [side, k] = n.dataset.para.split(':'); return figures.flatMap((f, i) => (f.scope[side].includes(+k) ? [i] : [])); };
  const update = () => {
    if (!dock.isConnected) { stopFollowing?.(); return; }
    const line = dock.getBoundingClientRect().bottom + 60; let at = marked.filter((n) => n.getBoundingClientRect().top <= line).length - 1; at = Math.max(0, at);
    let want = wanted(marked[at]); for (let d = 1; !want.length && d < marked.length; d++) for (const j of [at + d, at - d]) if (marked[j] && !want.length) want = wanted(marked[j]);
    if (want.join() === shown) return; shown = want.join();
    drawn.forEach((n, i) => n.toggleAttribute('hidden', !want.includes(i))); name(want);
  };
  const name = (want) => { caption.textContent = `Figure${want.length > 1 ? 's' : ''} for this passage: ${want.map((i) => figures[i].cite.split(' (')[0]).join('; ')}. Redrawn; not a facsimile.`; };
  stopFollowing?.(); window.addEventListener('scroll', update, { passive: true }); window.addEventListener('resize', update);
  stopFollowing = () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); stopFollowing = null; };
  update();
}
function oneFigure(figure, lit, fi = 0, larger = 1) { // larger: figures that share a row are drawn smaller, so their letters are set larger
  const el = (tag, attrs) => { const n = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
  const box = figure.viewBox.split(/\s+/).map(Number);
  const svgEl = el('svg', { style: `font-size:${(larger * Math.max(box[2], box[3] * 1.4) / 24).toFixed(1)}px`, viewBox: figure.viewBox, role: 'img', 'aria-label': `Figure with points ${(figure.labels || []).join(', ')}`, class: 'figure__svg' });
  for (const sh of figure.shapes || []) { const { t, for: point, dash, ...attrs } = sh; const n = el(t, attrs); if (point) n.dataset.fig = point; if (dash) n.setAttribute('stroke-dasharray', dash); else if (/dashed/.test(point || '')) n.setAttribute('stroke-dasharray', '5 3'); svgEl.append(n); }
  for (const [ti, tx] of (figure.texts || []).entries()) {
    const n = el('text', { x: tx.x, y: tx.y, 'text-anchor': 'middle', lang: 'grc' }); n.textContent = tx.label; const id = 'heath' in tx || figure.letters_from ? `${fi}.${ti}` : tx.label; n.dataset.fig = id; if ('heath' in tx) { const tip = el('title', {}); tip.textContent = `${tx.label}: ${tx.text?.length ? `${tx.text.join(' / ')} in the text` : 'not named in the text'}; ${tx.heath ? `${tx.heath} in Heath` : 'no letter in Heath'}`; n.append(tip); }
    n.addEventListener('pointerenter', () => lit(new Set([id]), true)); n.addEventListener('pointerleave', () => lit(new Set([id]), false));
    svgEl.append(n);
  }
  return svgEl;
}
// ── figures printed with Latin letters: each printed letter carries the letter(s) of the text and Heath's letter ──
const normLetters = (t) => t.normalize('NFC').replace(/\u0323/g, '').replace(/[’'ʼ]/g, '′');
const TEXT_LETTER = /[A-ZΑ-ΩϠϙς]\u030a?′?/gu, TEXT_GROUP = /^(?:[A-ZΑ-ΩϠϙς]\u030a?′?){1,5}$/u;
const HEATH_LETTER = /[A-Za-z](?:_\d)?′?/g, HEATH_GROUP = /^(?:[A-Za-z](?:_\d)?′?){1,5}$/;
const SMALL_WORDS = /^(a|an|as|at|be|by|do|is|if|in|it|of|on|or|so|to|and|are|but|can|for|has|its|let|not|the|two|we)$/;
/** Which printed letters a group such as ΠΜ, ΩK or Q_1Q_3 names: only figures in which every letter of the group occurs, within the figure's own paragraphs. */
function letterLinker(figures, side, paragraph) {
  const count = new Map();
  return (chunk) => {
    const group = normLetters(chunk); if (!(side === 'text' ? TEXT_GROUP : HEATH_GROUP).test(group)) return null;
    const nth = (count.get(group) || 0) + 1; count.set(group, nth);
    const letters = group.match(side === 'text' ? TEXT_LETTER : HEATH_LETTER), ids = [];
    for (const [fi, f] of figures.entries()) {
      if (f.scope && !f.scope[side].includes(paragraph)) continue;
      const not = (side === 'text' && f.scope?.not?.[paragraph]) || []; if (not.some((x) => [group, `${group}#${nth}`].includes(normLetters(x)))) continue;
      const found = letters.map((l) => f.texts.flatMap((t, ti) => ((side === 'text' ? t.text : [t.heath]) || []).some((x) => x && normLetters(x) === l) ? [`${fi}.${ti}`] : []));
      if (found.every((x) => x.length)) ids.push(...found.flat());
    }
    return ids;
  };
}
function litSpan(chunk, ids, lit, extra = '') {
  const set = new Set(ids), span = h('span', { class: `fig-label${extra}`, 'data-els': ids.join(' '), tabindex: '0' }, chunk);
  for (const [ev, on] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) span.addEventListener(ev, () => lit(set, on));
  return span;
}
/** Text that is not Greek prose (Moerbeke's Latin, Heath's English): only its letter groups are live. */
function linkLetters(paragraph, text, link, lit, side) {
  const parts = text.split(side === 'text' ? /((?<![\p{L}\p{M}])[A-ZΑ-ΩϠϙς][A-ZΑ-ΩϠϙς\u030a’']*(?![\p{L}\p{M}]))/u : /((?<![A-Za-z_'])(?:[A-Za-z](?:_\d)?'?){1,5}(?![A-Za-z_]))/);
  for (let i = 0; i < parts.length; i++) { const chunk = parts[i]; if (!chunk) continue;
    const ids = i % 2 && !(side === 'english' && (SMALL_WORDS.test(chunk) || isArticle(chunk, parts, i))) ? link(chunk) : null;
    paragraph.append(ids?.length ? litSpan(chunk, ids, lit, side === 'english' ? ' fig-label--en' : '') : chunk); }
}
function letterTable(figures) {
  return h('details', { class: 'apparatus figure-letters' }, h('summary', {}, 'Letters of the figures: print, text, Heath'), ...figures.map((f) => { const rows = new Map(); for (const t of f.texts) rows.set(`${t.label}|${t.text}|${t.heath}`, t);
    return h('p', {}, `${f.cite.split(' (')[0]}: `, h('span', { lang: 'grc' }, [...rows.values()].map((t) => `${t.label} = ${t.text?.length ? t.text.join('/') : '–'} = ${t.heath || '–'}`).join('; '))); }),
    h('p', { class: 'english__note' }, 'Heath re-letters every figure; his letters are matched by the construction in both proofs. A dash means the letter is not used there.'));
}
function activateWordMarkup(paragraph, text, reference, sites, labels = new Set(), lit = () => {}, link = null) {
  // Greek words become buttons for GoLearn's card; everything else stays text.
  const source = String(text ?? '');
  const chunks = source.match(/[\p{Script=Greek}\p{M}]+(?:[’'ʼ][\p{Script=Greek}\p{M}]+)?[’'ʼ]?|[^\p{Script=Greek}\p{M}]+/gu) || [source];
  let offset = 0;
  for (const chunk of chunks) {
    const ids = link?.(chunk);
    if (ids) { paragraph.append(ids.length ? litSpan(chunk, ids, lit) : chunk); offset = Math.max(offset, source.indexOf(chunk, offset)) + chunk.length; }
    else if (!link && labels.size && points(chunk).length <= 8 && points(chunk).every((ch) => labels.has(ch))) {
      const set = new Set(points(chunk));
      const span = h('span', { class: 'fig-label', 'data-points': chunk, tabindex: '0' }, chunk);
      span.addEventListener('pointerenter', () => lit(set, true)); span.addEventListener('pointerleave', () => lit(set, false)); span.addEventListener('focus', () => lit(set, true)); span.addEventListener('blur', () => lit(set, false));
      paragraph.append(span); offset = Math.max(offset, source.indexOf(chunk, offset)) + chunk.length;
    } else if (/\p{Script=Greek}/u.test(chunk)) {
      const start = source.indexOf(chunk, offset); offset = Math.max(offset, start) + chunk.length;
      const button = h('button', { type: 'button', class: 'greek-word', 'data-word': chunk, 'aria-label': `Look up ${chunk}` }, chunk);
      sites.push({ el: button, sentence: source, start, end: start + chunk.length, surface: chunk });
      button.addEventListener('click', () => document.dispatchEvent(new CustomEvent('archimedes:word', { detail: { word: chunk, context: { sentence: source, start, end: start + chunk.length, reference }, element: button } })));
      paragraph.append(button);
    } else { paragraph.append(chunk); offset += chunk.length; }
  }
  keepPunctuation(paragraph);
}
/** A button is its own box, so a line could break between a word and its comma: the two are held together. */
function keepPunctuation(paragraph) {
  for (const node of [...paragraph.childNodes]) { const mark = node.nodeType === 3 && node.previousSibling?.nodeType === 1 ? node.textContent.match(/^[,.·;:!)\]>»–]+/)?.[0] : null; if (!mark) continue; const word = node.previousSibling, box = h('span', { class: 'word-end' }); word.replaceWith(box); node.textContent = node.textContent.slice(mark.length); box.append(word, mark); }
}
/** "A" opening a sentence and followed by an ordinary word ("A parallelogram…") is the article, not the point A. */
function isArticle(chunk, parts, i) { if (chunk !== 'A' && chunk !== 'I') return false; const before = (parts[i - 1] || '').trimEnd(), after = parts[i + 1] || ''; const opens = before === '' || /[.;:!?]$/.test(before); const word = after.match(/^ ([a-z]+)/)?.[1]; return chunk === 'I' ? Boolean(word) : opens && Boolean(word) && !/^(is|be|are|was|and|or|at|to|from|will|shall|must|may|can|has|have|being|on|in|of|with|the|then|as|towards|lies|falls|meets|divides|balances|placed|taken|coincides)$/.test(word); }
function publishUnit(detail) { currentSites = detail; document.dispatchEvent(new CustomEvent('archimedes:unit', { detail })); }

function renderReader(index) {
  index = Math.max(0, Math.min(flatUnits.length - 1, index));
  const { book, unit } = flatUnits[index];
  const sameBook = currentIndex >= 0 && flatUnits[currentIndex]?.book === book;
  currentIndex = index;
  const bookUnits = book.units || [];
  const place = bookUnits.indexOf(unit) + 1;
  const reference = `${workBook(book)} · ${unitName(unit)}`;
  document.title = `${reference} — Archimedes`;

  const header = h('header', { class: 'reader__header' },
    h('div', { class: 'reader__header-inner' },
      h('a', { href: '#/', class: 'iconbtn', 'aria-label': 'The library', title: 'The library', html: svg('back') }),
      h('div', { class: 'reader__headbtn' },
        h('span', { class: 'reader__crumb' }, `${workBook(book)} · ${isProp(unit) ? `Prop. ${propNumber(unit)}` : unitName(unit)}`),
        h('span', { class: 'reader__chapter', lang: 'grc' }, `${bookNative(book)}${unitNative(unit) ? ` · ${unitNative(unit)}` : ''}`)),
      h('div', { class: 'topbar__spacer' }),
      h('a', { href: '#/account', class: 'iconbtn', 'aria-label': 'GoLearn account', title: 'GoLearn account', html: svg('account') }),
      h('a', { href: '#/settings', class: 'iconbtn', 'aria-label': 'Settings', title: 'Settings', html: svg('settings') })),
    h('div', { class: 'reader__progress', 'aria-hidden': 'true' }, h('span', { style: `width:${((index + 1) / flatUnits.length * 100).toFixed(2)}%` })));

  const sites = [];
  const col = h('main', { class: 'reader__col' },
    h('div', { class: 'reader__title' }, reference),
    h('div', { class: 'period' }, `${(unit.entries || []).every((e) => e.langs?.length && e.langs.every((l) => l === 'ger')) ? 'German version in' : book.textOf || 'Greek of'} ${unit.cite || 'Heiberg’s second edition'}.`));
  if (place === 1 && !sameBook) col.append(h('p', { class: 'book-subtitle' }, `${book.single ? '' : `Book ${roman(book)}: `}${book.title}`)); if (unit.status) col.append(h('p', { class: 'witness-note' }, unit.status)); else if (book.status && (place === 1 || !sameBook)) col.append(h('p', { class: 'witness-note' }, book.status));
  // The figure is kept in view: it sits in a dock that stays under the header while the proof scrolls beneath it.
  const figures = (unit.figures || []).filter((f) => !f.letters_from), others = (unit.figures || []).filter((f) => f.letters_from);
  const labels = new Set(figures.flatMap((f) => f.labels || []));
  const lit = (set, on) => { for (const el of col.querySelectorAll('[data-fig]')) if (set.has(el.dataset.fig)) el.classList.toggle('is-lit', on); for (const el of col.querySelectorAll('.fig-label')) if ((el.dataset.els !== undefined ? el.dataset.els.split(' ') : points(el.dataset.points)).some((ch) => set.has(ch))) el.classList.toggle('is-lit', on); };
  const linked = figures.length > 0 && figures.every((f) => (f.texts || []).some((t) => 'heath' in t));
  if (figures.length) col.append(figureDock(figures, lit));
  const prose = h('div', { class: 'prose', lang: 'grc' });
  for (const entry of unit.entries || []) {
    const article = h('article', { class: 'entry-text', id: entry.id });
    if (!isProp(unit)) article.append(h('h3', {}, entry.title || ''));
    for (const [pi, text] of (entry.paragraphs || []).entries()) { if (entry.heads?.[pi]) article.append(h('h3', { class: 'para-head' }, entry.heads[pi])); const other = entry.langs?.[pi]; if (other === 'lat' || other === 'ger') { /* Moerbeke's Latin where the Greek is lost: shown as Latin, never analysed as Greek */ const lp = h('p', { class: 'witness-latin', lang: other === 'ger' ? 'de' : 'la', 'data-para': `text:${pi}` }); if (linked) linkLetters(lp, text, letterLinker(figures, 'text', pi), lit, 'text'); else lp.append(text); if (entry.langs?.[pi - 1] !== other) article.append(h('p', { class: 'witness-note' }, (other === 'ger' ? book.germanNote : book.latinNote) || 'Greek lost here — Latin of William of Moerbeke (1269)')); article.append(lp); continue; } if (pi && ['lat', 'ger'].includes(entry.langs?.[pi - 1])) article.append(h('p', { class: 'witness-note' }, book.latinNote ? 'Greek' : 'Greek of codex C resumes')); const p = h('p', { 'data-para': `text:${pi}` }); activateWordMarkup(p, text, reference, sites, labels, lit, linked ? letterLinker(figures, 'text', pi) : null); article.append(p); }
    prose.append(article);
  }
  col.append(prose);
  if (unit.english) {
    const map = unit.english.labelMap || {}; let back = Object.fromEntries(Object.entries(map).map(([g, l]) => [l, g]));
    const en = h('section', { class: 'english', lang: 'en', 'aria-label': 'English' }, h('h2', { class: 'english__head' }, unit.english.paragraphs?.length ? `English · ${unit.english.cite}` : 'About this text'));
    for (const [ei, text] of (unit.english.paragraphs || []).entries()) {
      const later = (unit.english.maps || []).filter((m) => m.from <= ei).at(-1); if (later) back = Object.fromEntries(Object.entries(later.map).map(([g, l]) => [l, g]));
      const p = h('p', { 'data-para': `english:${ei}` });
      if (linked) { linkLetters(p, text, letterLinker(figures, 'english', ei), lit, 'english'); en.append(p); continue; }
      // Heath's Latin letters (A, B, C, AC…) light the same points of the figure as the Greek letters they stand for
      const parts = text.split(/(\b[A-Za-z]{1,4}\b)/);
      for (let i = 0; i < parts.length; i++) { const chunk = parts[i];
        const pts = (/^[A-Z]{1,4}$/.test(chunk) || (/^[a-z]{1,3}$/.test(chunk) && Object.keys(back).some((k) => /[a-z]/.test(k)) && !/^(a|an|as|at|be|by|is|if|in|it|of|on|or|so|to|and|are|but|can|for|has|its|let|not|the|two|we)$/.test(chunk))) && [...chunk].every((ch) => back[ch]) && !isArticle(chunk, parts, i) ? [...chunk].map((ch) => back[ch]).join('') : '';
        if (pts) { const span = h('span', { class: 'fig-label fig-label--en', 'data-points': pts, tabindex: '0' }, chunk); const set = new Set([...pts]); span.addEventListener('pointerenter', () => lit(set, true)); span.addEventListener('pointerleave', () => lit(set, false)); span.addEventListener('focus', () => lit(set, true)); span.addEventListener('blur', () => lit(set, false)); p.append(span); }
        else p.append(chunk);
      }
      en.append(p);
    }
    if (unit.english.note) en.append(h('p', { class: 'english__note' }, unit.english.note));
    if (unit.english.paragraphs?.length) en.append(h('p', { class: 'english__note' }, `${unit.english.nature}${Object.keys(map).length ? ` Letters: ${Object.entries(map).map(([g, l]) => `${g} = ${l}`).join(', ')}.` : ''}`));
    col.append(en);
    if (linked) col.append(letterTable(figures));
  }
  if (unit.apparatus?.length || unit.marks?.length) {
    const notes = h('details', { class: 'apparatus' }, h('summary', {}, 'Readings and editorial marks (Heiberg)'));
    for (const m of unit.marks || []) notes.append(h('p', {}, h('span', { lang: 'grc' }, m.mark), ` (${m.cite}): ${m.meaning}`));
    for (const n of unit.apparatus || []) notes.append(h('p', {}, `${n.cite} `, h('span', { lang: 'grc' }, n.lemma), `] ${n.note}`));
    if (unit.validation) notes.append(h('p', { class: 'english__note' }, `Checked: ${unit.validation.greek} ${unit.validation.english}`));
    col.append(notes);
  }

  if (others.length) col.append(h('details', { class: 'apparatus other-figures' }, h('summary', {}, `Other figures printed in the edition (${others.length})`), ...others.map((f, i) => h('figure', { class: 'other-figure' }, oneFigure(f, lit, 900 + i), h('figcaption', { class: 'diagram-caption' }, `${shortCite(f.cite)}: from ${f.letters_from}. Its letters are the source’s own and are not linked to the text. Redrawn; not a facsimile.`)))));
  const prev = flatUnits[index - 1], next = flatUnits[index + 1];
  const navBtn = (dir, target) => target
    ? h('a', { class: `reader__nav-btn reader__nav-btn--${dir}`, href: unitHref(target.book, target.unit) }, h('span', { class: 'reader__nav-dir' }, dir === 'prev' ? 'Previous' : 'Next'), h('span', { class: 'reader__nav-ref' }, target.book === book ? unitName(target.unit) : `${workBook(target.book)} · ${unitName(target.unit)}`))
    : h('span', { class: `reader__nav-btn reader__nav-btn--${dir} is-disabled`, 'aria-disabled': 'true' }, h('span', { class: 'reader__nav-dir' }, dir === 'prev' ? 'Previous' : 'Next'));
  const nav = h('nav', { class: 'reader__nav', 'aria-label': 'Previous and next' }, h('div', { class: 'reader__nav-inner' }, navBtn('prev', prev), navBtn('next', next)));

  app.replaceChildren(h('div', { class: 'reader' }, header, col, nav));
  window.scrollTo(0, 0);
  if (linked && figures.every((f) => f.scope)) followParagraphs(col, figures); else stopFollowing?.();
  publishUnit({ key: `${book.number}/${unit.id}`, sites });
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => savePosition(book, unit, reference), 350);
}

// ───────────────────────────── settings, about, sources ─────────────────────────────
/** Whether a GoLearn account is signed in (the bridge knows); a bridge that cannot say counts as signed out. */
const signedIn = () => { try { return !!goLearnBridge?.signedIn?.(); } catch { return false; } };
/** The edition's own first two sentences (Book I, Definitions 1 and 2), for the sample on Settings. */
function sampleParagraphs() {
  const lines = (books[0]?.units?.[0]?.entries?.[0]?.paragraphs || []).slice(0, 1);
  return lines.length ? lines : ['Τὰ ἄνισα βάρεα ἀπὸ τῶν ἀνίσων μακέων ἰσορροπησοῦντι.'];
}
/** A plain group, as Biblia's Settings has them: a small-capital heading on a hairline, its rows under it; no box in a box. */
const plainGroup = (id, title, ...children) => h('section', { class: 'settings-group', id, 'aria-labelledby': `${id}-h` }, h('h2', { id: `${id}-h` }, title), ...children);
const settingsRow = (...children) => h('div', { class: 'settings-row' }, ...children);
const para = (cls, ...children) => h('p', cls ? { class: cls } : {}, ...children);

/**
 * #/settings, as Biblia's is since 2026-11-25 (the owner: "redesign Euclid in the like"): a live sample of the reading text, then plain groups.
 *   Text         the Greek size and the line spacing, as sliders with their values, and the theme
 *   Your words   the familiarity marks, a switch shown only while signed in (they exist only with an account); the words saved on this device
 * then one row to About (#/about: offline reading, sources and licences, the legal pages) and Reset as a quiet link.
 */
function renderSettings() {
  currentIndex = -1; publishUnit(undefined);
  document.title = 'Settings — Archimedes';
  const labelled = (caption, control) => h('div', { class: 'field' }, h('span', { class: 'cap' }, caption), control);
  const pills = (label, options, current, onPick) => {
    const wrap = h('div', { class: 'pills', role: 'group', 'aria-label': label });
    const buttons = options.map(([value, text]) => h('button', {
      type: 'button', class: 'pill', 'aria-pressed': String(value === current), 'data-value': value,
      onclick: () => { onPick(value); for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.value === value)); },
    }, text));
    wrap.append(...buttons);
    return wrap;
  };
  const slider = (id, caption, min, max, step, value, format, onInput) => {
    const output = h('span', { class: 'slider__value', 'aria-hidden': 'true' }, format(value));
    const input = h('input', { type: 'range', id, min, max, step, value, 'aria-valuetext': format(value), oninput: (event) => {
      const next = Number(event.target.value); output.textContent = format(next); event.target.setAttribute('aria-valuetext', format(next)); onInput(next);
    } });
    return h('div', { class: 'field field--slider' }, h('label', { class: 'cap', for: id }, caption, output), input);
  };
  // set in the reading page's own type, so the size, the spacing and the theme show here at once
  const sample = h('div', { class: 'settings-sample', id: 'settings-sample', role: 'group', 'aria-label': 'Sample of the reading text' },
    h('div', { class: 'prose', lang: 'grc' }, sampleParagraphs().map((line) => h('p', {}, line))));
  const text = plainGroup('settings-text', 'Text',
    settingsRow(slider('set-greek-size', 'Greek text size', 16, 36, 1, greekSize(), (n) => `${n} px`, (n) => { store.set(STORAGE.size, String(n)); applyType(); })),
    settingsRow(slider('set-line-height', 'Line spacing', 1.4, 2.6, 0.05, lineSpacing(), (n) => n.toFixed(2), (n) => { store.set(STORAGE.spacing, String(n)); applyType(); })),
    settingsRow(labelled('Theme', pills('Theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], themeMode(), (mode) => { store.set(STORAGE.theme, mode); applyTheme(); }))));
  // the marks of how well a word is known exist only with an account and only while signed in: the switch is shown only then
  const marks = signedIn() ? settingsRow(h('label', { class: 'toggle' },
    h('input', { type: 'checkbox', role: 'switch', id: 'set-level-marks', ...(marksOn() ? { checked: true } : {}), onchange: (event) => { store.set(STORAGE.marks, event.target.checked ? 'on' : 'off'); applyMarks(); } }),
    h('span', {}, 'Mark words by familiarity'))) : null;
  savedButton.className = 'settings-saved';
  const words = plainGroup('settings-words', 'Your words', marks, settingsRow(savedButton));
  const about = h('a', { class: 'settings-about', id: 'settings-about', href: '#/about' },
    h('span', { class: 'settings-about__copy' },
      h('span', { class: 'settings-about__title' }, 'About Archimedes'),
      h('span', { class: 'settings-about__subtitle' }, 'Offline reading, sources and licences')),
    h('span', { class: 'settings-about__arrow', html: svg('chev') }));
  const reset = h('p', { class: 'settings-reset' }, h('button', { type: 'button', class: 'linklike', id: 'settings-reset', onclick: () => {
    for (const key of [STORAGE.theme, STORAGE.size, STORAGE.spacing, STORAGE.marks]) { try { localStorage.removeItem(key); } catch { /* storage may be blocked */ } }
    applyTheme(); applyType(); applyMarks(); renderSettings();
  } }, 'Reset to defaults'));
  app.replaceChildren(h('div', { class: 'settings' }, topbar('settings'), h('main', { class: 'screen' }, h('h1', {}, 'Settings'), sample, text, words, about, reset)));
  window.scrollTo(0, 0);
}

/** #/about: what Settings used to carry in two drop-downs (offline reading; sources and licences), and the legal pages. */
function renderAbout() {
  currentIndex = -1; publishUnit(undefined);
  document.title = 'About — Archimedes';
  const offline = plainGroup('about-offline', 'Offline reading',
    para('', 'This edition loads the reader and each work from the connection where it was opened. It is not yet installed for offline use.'),
    para('muted', 'Kept on this device: your place in each book, which parts of the library are open, your settings, your sign-in, and the words saved on this device.'));
  const sourceGroup = plainGroup('about-sources', 'Sources and licences',
    para('', 'Greek text: Johan Ludvig Heiberg, Archimedis opera omnia, second edition (Leipzig 1910–15), transcribed for this reader from page images and collated with the OpenGreekAndLatin First1KGreek file. English: T. L. Heath, The Works of Archimedes (Cambridge 1897), and The Method of Archimedes (1912). These editions are public domain.'),
    para('', 'Analysis: GoLearn’s Classical Greek analyser, with forms and glosses derived from Wiktionary (Wiktionary contributors, CC BY-SA 4.0) and a Koine index based on MorphGNT: SBLGNT (text CC BY 4.0, morphology CC BY-SA 3.0). Figures are redrawn after Heiberg’s printed figures. Nothing has been reviewed by a classicist. ', h('a', { href: './vendor/THIRD-PARTY-NOTICES.md', target: '_blank', rel: 'noopener' }, 'Third-party notices'), ' · ', h('a', { href: '#/sources' }, 'Sources and limits')),
    para('muted', 'Type: EB Garamond for Latin and Greek, under the SIL Open Font License 1.1. ', h('a', { href: './fonts/EB-Garamond-OFL.txt', target: '_blank', rel: 'noopener', id: 'link-ofl-garamond' }, 'EB Garamond licence')));
  // the legal drafts are the bridge's (GoLearn's own); without the bridge there is nothing to open
  const links = goLearnBridge?.renderLegal ? h('nav', { class: 'settings-links', 'aria-label': 'Legal pages' },
    h('a', { href: '#/terms/about' }, 'Terms'), ' · ', h('a', { href: '#/privacy/about' }, 'Privacy')) : null;
  app.replaceChildren(h('div', { class: 'settings about' }, topbar('settings'), h('main', { class: 'screen' }, h('h1', {}, 'About'), offline, sourceGroup, links,
    para('settings-back', h('a', { href: '#/settings' }, 'Back to Settings'), ' · Part of ', h('a', { href: '../' }, 'Ecclesia'), '’s library'))));
  window.scrollTo(0, 0);
}

function renderSources() {
  currentIndex = -1; publishUnit(undefined);
  document.title = 'Sources and limits — Archimedes';
  const about = sources?.about || {};
  app.replaceChildren(h('div', { class: 'settings about' }, topbar('settings'), h('main', { class: 'screen' }, h('h1', {}, 'Sources and limits'),
    plainGroup('sources-text', 'Text and analysis',
      para('', 'Greek text of Archimedes from J. L. Heiberg’s second edition (Teubner, 1910–15), read from page images of the 1972 stereotype reprint and collated word for word with the First1KGreek digital text (which follows Mugler’s 1970–72 edition and is used only as a check). The appendix to On the Sphere and Cylinder II comes from Eutocius’ commentary (vol. III) and the Fragments from vol. II; both were read twice against the page but not collated. Square brackets, and the readings in the notes under each proposition, are Heiberg’s.'),
      para('', 'English: T. L. Heath, The Works of Archimedes (1897), which is a paraphrase in modern notation with Latin letters, made from Heiberg’s first edition. It is matched to the Greek proposition by proposition, not sentence by sentence.'),
      about.edition ? para('muted', `Edition: ${about.edition}.`) : null),
    plainGroup('sources-checks', 'How far each text has been checked',
      para('', 'Read in full a second time against the printed page: On the Equilibrium of Planes, On Floating Bodies, the Stomachion, the Book of Lemmas, the Cattle Problem, the appendix to On the Sphere and Cylinder II, and the Fragments.'),
      para('', 'Not yet read in full a second time: On the Sphere and Cylinder, Measurement of a Circle, On Conoids and Spheroids, On Spirals, The Sand-Reckoner, Quadrature of the Parabola (machine-read, with every doubtful line looked up on the page) and the Method (typed from the page by one reader). Small errors may remain.'),
      para('', 'Dots under letters, which mark uncertain readings, are approximate in the Method. They were judged by eye from the page image, and which letters carry a dot, especially in restored passages, has not been rechecked.'),
      para('', 'Heiberg’s notes on the manuscripts are given only for On the Equilibrium of Planes and On Floating Bodies.')),
    plainGroup('sources-limits', 'Figures and limits',
      para('', `This edition holds ${flatUnits.length} section${flatUnits.length === 1 ? '' : 's'} (propositions, letters, definitions and fragments) read from the printed page. Figures are redrawn as line art after Heiberg’s; they are not facsimiles. Figures from volume I were compared with the 1972 reprint only, not with a 1910 copy.`),
      para('', 'Lost or unreadable places are marked in the text and never filled: 186 in the Method, 27 in the Stomachion, 5 in On Floating Bodies. The end of the Method and nearly all of the Stomachion are lost. The Stomachion, two opening passages of On the Sphere and Cylinder I, and the Fragments have no English here: Heath does not translate them. Later readings of the Palimpsest are in copyright and are not used.'),
      para('', 'Pieces of doubtful ascription are left out of the Fragments. The Book of Lemmas and the Cattle Problem are disputed as whole works; they are included and labelled.'),
      para('', 'Word analysis comes from GoLearn’s Classical Greek analyser and Wiktionary-derived form index. It has not been reviewed by a classicist.')),
    plainGroup('sources-type', 'Type', para('', 'EB Garamond for Latin and Greek, under the SIL Open Font License 1.1.')),
    para('settings-back', h('a', { href: '#/about' }, 'Back to About')))));
  window.scrollTo(0, 0);
}

async function renderAccountRoute() {
  currentIndex = -1; publishUnit(undefined);
  document.title = 'Account — Archimedes';
  if (!goLearnBridge?.renderAccount) {
    app.replaceChildren(h('div', {}, topbar('account'), h('main', { class: 'screen' }, h('h1', {}, 'Account'), h('p', { class: 'status error' }, 'The GoLearn account could not be opened.'))));
    return;
  }
  app.replaceChildren(h('div', {}, topbar('account'), h('main', { class: 'screen' }, h('p', { class: 'status' }, 'Checking your GoLearn sign-in…'))));
  await goLearnBridge.ready;
  if (decodeURIComponent(location.hash.slice(1)).split('/')[1] !== 'account') return;
  // the account page is Biblia's own screen (GoReview's look: a hero, then warm tiles), drawn by the bridge with the reader's name
  app.replaceChildren(goLearnBridge.renderAccount(topbar('account'), () => { location.hash = '#/'; }));
  window.scrollTo(0, 0);
}

async function renderLegalRoute(which, fromAbout) {
  currentIndex = -1; publishUnit(undefined);
  if (!goLearnBridge?.renderLegal) return;
  await goLearnBridge.ready;
  const hash = decodeURIComponent(location.hash.slice(1));
  if (!hash.startsWith(`/${which}`)) return;
  document.title = `${which === 'privacy' ? 'Privacy Policy' : 'Terms of use'} — Archimedes`;
  app.replaceChildren(goLearnBridge.renderLegal(topbar(), which, fromAbout));
  window.scrollTo(0, 0);
}

// ───────────────────────────── routing ─────────────────────────────
function route() {
  const hash = decodeURIComponent(location.hash.slice(1));
  const legacy = hash.match(/^book-(\d+)(?:\/(.+))?$/);
  if (legacy) { // links from before the library page
    const b = books.find((x) => String(x.number) === legacy[1]);
    const u = b && ((b.units || []).find((x) => x.id === legacy[2]) || b.units?.[0]);
    if (b && u) { location.replace(unitHref(b, u)); return; }
  }
  const read = hash.match(/^\/read\/(\d+)\/(.+)$/);
  if (read) {
    let index = flatUnits.findIndex((x) => String(x.book.number) === read[1] && x.unit.id === read[2]);
    if (index < 0) index = flatUnits.findIndex((x) => String(x.book.number) === read[1]);
    if (index >= 0) { renderReader(index); return; }
  }
  if (hash === '/settings') { renderSettings(); return; }
  if (hash === '/about') { renderAbout(); return; }
  if (hash === '/sources') { renderSources(); return; }
  if (hash === '/account') { void renderAccountRoute(); return; }
  // a legal page opened from About leads back to it (#/terms/settings is the address the former Settings page linked)
  const legal = hash.match(/^\/(privacy|terms)(?:\/(about|settings))?$/);
  if (legal) { void renderLegalRoute(legal[1], !!legal[2]); return; }
  renderHome();
}
document.addEventListener('keydown', (e) => {
  if (currentIndex < 0 || document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey || e.target.matches('input,textarea,select')) return;
  const go = (i) => { const t = flatUnits[i]; if (t) location.hash = unitHref(t.book, t.unit).slice(1); };
  if (e.key === 'ArrowLeft') go(currentIndex - 1);
  if (e.key === 'ArrowRight') go(currentIndex + 1);
});
window.addEventListener('hashchange', route);

try {
  const module = await import('./golearn.js?v=211be9f1');
  if (module.initGoLearn) goLearnBridge = await module.initGoLearn({ wordEvent: 'archimedes:word', currentUnit: () => currentSites, accountButton, savedButton });
  // Settings shows the familiarity switch only while signed in: redraw it when the sign-in changes under it
  goLearnBridge?.subscribe?.(() => { if (decodeURIComponent(location.hash.slice(1)) === '/settings') renderSettings(); });
} catch (error) { console.info('GoLearn account and word tools are not available yet.', error); }
try {
  const response = await fetch('./data/archimedes.json?v=211be9f1');
  if (!response.ok) throw new Error(`The text file returned ${response.status}.`);
  const data = await response.json();
  books = data.books || []; sources = data.sources || {}; DIVISIONS = data.divisions || [];
  if (!books.length) throw new Error('No books were found in the text file.');
  books.forEach((book) => (book.units || []).forEach((unit) => flatUnits.push({ book, unit })));
  route();
} catch (error) {
  app.replaceChildren(h('p', { class: 'status error', role: 'status' }, 'The Greek text could not be opened. Please refresh the page, or check that the data file is available.'));
  console.error(error);
}
