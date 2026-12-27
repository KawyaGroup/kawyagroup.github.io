import { cachedSite, loadSite, fullSrc, SECTIONS, telHref, waHref, mailHref, mapEmbed, ID_RE, model3d, COVER_PHOTO } from './data.js?v=202612271059';
import { h, icon, draw } from './ui.js?v=202612271059';
import { initQuote, addToQuote } from './quote.js?v=202612271059';

const $ = (s, r = document) => r.querySelector(s);
const main = $('#main');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let S = cachedSite();
let cleanup = [];

const SEC_LABEL = { concrete: 'Concrete Items', transport: 'Transport', hardware: 'Hardware' };
const SEC_ICON = { concrete: 'cube', transport: 'truck', hardware: 'tool' };

/* ------------------------------------------------------------------ */
/* Routing                                                             */
/* ------------------------------------------------------------------ */
function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch (e) { return ''; } });
  const q = new URLSearchParams(qs || '');
  return { name: parts[0] || 'home', parts, q };
}
const PAGES = { __proto__: null, home: pageHome, about: pageAbout, products: pageProducts, item: pageItem, transport: pageTransport, gallery: pageGallery, contact: pageContact };

let lastRouteKey = '';
// Going back (browser button, phone gesture or the Back link) returns to the same place in the list.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const places = new Map(); let hereHash = location.hash, linkedAt = -1e9, goBack = false, listHash = '';
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('a[href^="#"]')) linkedAt = performance.now(); }, true);
let turn = 0;
async function render(opts = {}) {
  const r = parseRoute();
  if (hereHash !== location.hash) { places.set(hereHash, scrollY); if (!/^#\/item\//.test(hereHash)) listHash = hereHash; }
  const back = hereHash !== location.hash && (goBack || opts.history) ? places.get(location.hash) : undefined; hereHash = location.hash; goBack = false;
  const page = PAGES[r.name] || pageHome, my = ++turn;
  const key = r.name + '/' + (r.parts[1] || '');
  const samePage = key === lastRouteKey && !opts.force;
  // Products filter changes re-render in place (no page transition / scroll jump).
  if (samePage && r.name === 'products') { productsUpdate(r); return; }
  lastRouteKey = key;
  const old = main.firstElementChild;
  if (old && !opts.instant && !reduce && back === undefined) { old.classList.add('out'); await new Promise(res => setTimeout(res, 200)); if (my !== turn) return; }   // a newer page change wins; going back is instant
  cleanup.forEach(f => { try { f(); } catch (e) { /* ignore */ } }); cleanup = [];
  const view = h('div', { class: 'view' });
  // once the page has faded in, drop the animation so fixed elements (drawers) attach to the screen again
  view.addEventListener('animationend', e => { if (e.target === view && !view.classList.contains('out')) view.style.animation = 'none'; });
  main.replaceChildren(view);
  page(view, r);
  if (!opts.keepScroll) window.scrollTo({ top: back || 0, behavior: 'instant' });
  document.body.classList.toggle('on-item', r.name === 'item');
  setActive(r.name === 'item' ? 'products' : (PAGES[r.name] ? r.name : 'home'));
  observe(view);
  document.title = titleFor(r) + ' · Kawya Group';
  closeSheet();
}
function titleFor(r) {
  if (r.name === 'item') { const it = S.items.find(i => i.id === r.parts[1]); return it ? it.name : 'Product'; }
  return { home: 'Concrete Yard, Transport & Hardware', about: 'About us', products: 'Products', transport: 'Transport service', gallery: 'Gallery', contact: 'Contact us' }[r.name] || 'Kawya Group';
}

/* ------------------------------------------------------------------ */
/* Nav                                                                 */
/* ------------------------------------------------------------------ */
function setActive(name) {
  document.querySelectorAll('[data-route=gallery]').forEach(a => { a.hidden = !S.gallery.on; });
  document.querySelectorAll('[data-route]').forEach(a => a.classList.toggle('on', a.dataset.route === name));
  movePill();
}
function movePill() { /* active link is underlined in CSS */ }
addEventListener('resize', movePill);
if (document.fonts) document.fonts.ready.then(movePill);
// Mobile menu: a small liquid-glass bubble that pops out under the Menu button.
const burger = $('#burger'), sheet = $('#sheet');
sheet.querySelectorAll('a[data-ic]').forEach(a => a.prepend(h('span', { class: 'bi' }, icon(a.dataset.ic))));
let sheetT = 0;
function closeSheet() {
  if (sheet.hidden || sheet.classList.contains('closing')) return;
  burger.setAttribute('aria-expanded', 'false');
  sheet.classList.add('closing'); clearTimeout(sheetT);
  sheetT = setTimeout(() => { sheet.hidden = true; sheet.classList.remove('closing'); }, reduce ? 0 : 260);
}
function openSheet() {
  clearTimeout(sheetT); sheet.classList.remove('closing'); sheet.hidden = false;
  burger.setAttribute('aria-expanded', 'true');
  sheet.querySelectorAll('a').forEach(a => { a.style.animation = 'none'; void a.offsetWidth; a.style.animation = ''; });
}
burger.addEventListener('click', e => { e.stopPropagation(); sheet.hidden ? openSheet() : closeSheet(); });
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
addEventListener('scroll', () => { if (!sheet.hidden) closeSheet(); }, { passive: true });
addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); const lb = $('.lb'); if (lb) lb.remove(); } });
// the top bar always stays visible; a hairline appears once the page is scrolled
const navEl = $('#nav');
const onScrollNav = () => navEl.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScrollNav, { passive: true }); onScrollNav();

/* ------------------------------------------------------------------ */
/* Reveal on scroll                                                    */
/* ------------------------------------------------------------------ */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); if (e.target.dataset.count != null) countUp(e.target); }
}), { rootMargin: '0px 0px -6% 0px', threshold: 0 });
function observe(root) {
  root.querySelectorAll('[data-r], .words, [data-count]').forEach(el => (reduce ? (el.classList.add('in')) : io.observe(el)));
}
const R = (el, kind = '', d = 0) => { el.dataset.r = kind; if (d) el.style.setProperty('--d', d + 's'); return el; };
// Give each child of a grid/list its own scroll reveal, a little later than the one before (per row of up to 4).
function stagger(el, kind = '', step = 0.08) {
  if (!el) return el;
  [...el.children].forEach((c, i) => { if (c.dataset.r == null) R(c, kind, (i % 4) * step); });
  return el;
}
function words(tag, text, cls = '', base = 0, grey = 0) {
  const el = h(tag, { class: 'words ' + cls });
  const parts = text.split(/\s+/).filter(Boolean);
  parts.forEach((w, i) => {
    if (i) el.append(' ');
    const inner = h('span', null, w); inner.style.setProperty('--d', (base + i * 0.07).toFixed(3) + 's');
    el.append(h('span', { class: 'w' + (grey && i >= parts.length - Math.min(grey, parts.length - 1) ? ' g' : '') }, inner));
  });
  return el;
}
function countUp(el) {
  const txt = el.dataset.count; const m = txt.match(/^(\D*)(\d[\d,]*)(.*)$/);
  if (!m || reduce) { el.textContent = txt; return; }
  const target = parseInt(m[2].replace(/,/g, ''), 10); const t0 = performance.now(); const dur = 1600;
  const step = t => { const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 4); el.textContent = m[1] + Math.round(target * e).toLocaleString() + m[3]; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */
const arrowBtn = (text, href, cls = 'btn-dark', ext = false) => h('a', { class: 'btn ' + cls, href, target: ext ? '_blank' : null, rel: ext ? 'noopener noreferrer' : null }, h('span', null, text), h('i', { class: 'arrow', 'aria-hidden': 'true' }));
const waNumber = () => S.settings.whatsapp || (S.settings.phones[0] && S.settings.phones[0].number) || '';
const waLink = text => waHref(waNumber(), text) || '#/contact';

// <img> that shows the thumbnail first and swaps to the full image when it arrives
function pic(o, alt = '', cls = '') {
  const el = h('img', { alt, loading: 'lazy', decoding: 'async', class: cls });
  const photo = o && !o.c && photoish(o.t || 'x.webp');
  if (photo) el.classList.add('photo');
  if (o && o.t) el.src = o.t;
  if (o && o.m) fullSrc(o).then(src => { if (src && src !== o.t) el.src = src; });
  return el;
}
// Uploaded photos (data URLs) and yard photos are shown "cover"; svg renders are shown floating.
const photoish = src => /^data:image\//.test(src) || /\.(webp|jpe?g|png)$/i.test(src);

// Product picture: a live 3D model when the item has one, otherwise the photo.
let viewer3d = null;
function media(o, alt = '', spin = false) {
  const id = model3d(o);
  if (!id) return pic(o, alt);
  const el = h('product-3d', { label: alt, spin });
  el.setAttribute('poster', o.t || 'assets/models/' + id + '.webp');
  el.setAttribute('src', 'assets/models/' + id + '.glb');
  viewer3d = viewer3d || import('./product-3d.js?v=202612271059').catch(() => { viewer3d = null; });
  viewer3d.then(() => { if (!customElements.get('product-3d')) el.replaceWith(pic({ ...o, label: '' }, alt)); });
  return el;
}

function slsBadge() { return h('span', { class: 'badge sls' }, h('img', { src: 'assets/img/sls.png', alt: '' }), 'SLS'); }
function catName(id) { const c = S.categories.find(c => c.id === id); return c ? c.name : ''; }
function itemCard(it, i = 0) {
  const card = h('a', { class: 'pcard', href: '#/item/' + encodeURIComponent(it.id) },
    h('div', { class: 'badges' }, it.sls ? slsBadge() : null, it.badge ? h('span', { class: 'badge' + (it.hire ? ' hire' : '') }, it.badge) : null),
    h('div', { class: 'pic' }, it.images[0] ? media(it.images[0], it.name) : h('img', { src: 'assets/img/mark.svg', alt: '', style: { width: '30%', opacity: '.12' } })),
    h('div', { class: 'row' },
      h('div', null, h('h3', null, it.name), it.summary ? h('p', { class: 'sum' }, it.summary) : null,
        it.colors.length ? h('div', { class: 'dots', role: 'img', 'aria-label': 'Colours: ' + it.colors.map(c => c.n).join(', ') }, it.colors.map(c => h('i', { class: c.a ? '' : 'off', style: { background: c.h } }))) : null),
      it.section === 'transport' ? h('span', { class: 'view', 'aria-hidden': 'true' }) : h('button', { class: 'qplus', type: 'button', title: 'Add to quotation', 'aria-label': 'Add ' + it.name + ' to quotation', onclick: e => { e.preventDefault(); e.stopPropagation(); addToQuote(it); } }, icon('list'))));
  card.style.setProperty('--d', Math.min(i, 12) * 0.05 + 's');
  return card;
}
// A row of cards that drifts by itself in an endless loop. Drag it with the mouse or a finger; it rests while someone looks at it.
function loopRow(items) {
  const track = h('div', { class: 'ltrack' }), box = h('div', { class: 'loop' }, track);
  const make = copy => items.map(it => {
    const c = itemCard(it); c.querySelectorAll('product-3d').forEach(e => e.setAttribute('still', ''));
    if (copy) { c.setAttribute('aria-hidden', 'true'); c.tabIndex = -1; c.querySelectorAll('button').forEach(b => { b.tabIndex = -1; }); }
    return c;
  });
  const first = make(false); track.append(...first);
  let set = 0, loop = false, x = 0, v = 0, drag = null, moved = false, hover = false, wait = 0, last = 0, raf = 0, seen = false;
  const measure = () => {
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0, w = first.length * (first[0].offsetWidth + gap); if (!w) return;
    set = w; loop = first.length > 1 && w - gap > box.clientWidth * .98;
    const need = loop ? Math.ceil(box.clientWidth / w) + 1 : 1;
    while (track.children.length < need * first.length) track.append(...make(true));
    while (track.children.length > need * first.length) track.lastChild.remove();
    if (!loop) x = 0; place();
  };
  const place = () => { if (loop) x = ((x % set) + set) % set; track.style.transform = `translate3d(${-x}px,0,0)`; };
  const tick = t => {
    raf = 0; if (!seen || !loop) return;
    const dt = Math.min(50, t - (last || t)) / 1000; last = t;
    if (!drag) {
      if (Math.abs(v) > 6) { x += v * dt; v *= Math.pow(.05, dt); wait = t + 900; }
      else { v = 0; if (!reduce && !hover && t > wait && !document.querySelector('dialog[open]') && !box.contains(document.activeElement)) x += 30 * dt; }
      place();
    }
    raf = requestAnimationFrame(tick);
  };
  const run = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
  box.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hover = true; });
  box.addEventListener('pointerleave', () => { hover = false; });
  box.addEventListener('dragstart', e => e.preventDefault());
  box.addEventListener('pointerdown', e => { if (e.button || !loop) return; drag = { id: e.pointerId, x: e.clientX, at: x, lx: e.clientX, lt: e.timeStamp }; v = 0; moved = false; });
  box.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!moved) { if (Math.abs(dx) < 7) return; moved = true; drag.x = e.clientX; try { box.setPointerCapture(e.pointerId); } catch (err) { /* finger already up */ } box.classList.add('drag'); return; }
    x = drag.at - dx; const dt = Math.max(8, e.timeStamp - drag.lt); v = v * .6 + (-(e.clientX - drag.lx) / dt * 1000) * .4; drag.lx = e.clientX; drag.lt = e.timeStamp; place();
  });
  const end = e => { if (!drag || e.pointerId !== drag.id) return; if (e.timeStamp - drag.lt > 90) v = 0; v = Math.max(-2600, Math.min(2600, v)); drag = null; wait = performance.now() + 1500; box.classList.remove('drag'); };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);          // the end of a drag is not a click
  box.addEventListener('wheel', e => { if (loop && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); x += e.deltaX; wait = performance.now() + 1500; place(); } }, { passive: false });
  box.addEventListener('scroll', () => { box.scrollLeft = 0; });
  track.addEventListener('focusin', e => { const c = e.target.closest('.pcard'); if (!c || !c.matches(':focus-visible, :has(:focus-visible)')) return; box.scrollLeft = 0; x = c.offsetLeft - 8; place(); });
  const ro = new ResizeObserver(measure); ro.observe(box);
  const vis = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { measure(); run(); } }); vis.observe(box);
  cleanup.push(() => { ro.disconnect(); vis.disconnect(); cancelAnimationFrame(raf); raf = 0; seen = false; });
  return R(box, 'fade');
}
function lightbox(src) {
  if (!src) return;
  const lb = h('div', { class: 'lb', role: 'dialog', 'aria-modal': 'true', onclick: e => { if (e.target === lb || e.target.tagName === 'BUTTON') lb.remove(); } },
    h('img', { src, alt: '' }), h('button', { 'aria-label': 'Close' }, '×'));
  document.body.append(lb);
}
function mapFrame() {
  const src = mapEmbed(S.settings.mapLat, S.settings.mapLng);
  return src ? h('iframe', { src, title: 'Kawya Group on Google Maps', loading: 'lazy', referrerpolicy: 'no-referrer-when-downgrade', allowfullscreen: true }) : h('div');
}
const dirLink = () => S.settings.mapLink || `https://www.google.com/maps/dir/?api=1&destination=${S.settings.mapLat},${S.settings.mapLng}`;

/* ------------------------------------------------------------------ */
/* HOME                                                                */
/* ------------------------------------------------------------------ */
function pageHome(v) {
  const H = S.home;
  const hero = h('section', { class: 'hero wrap' },
    R(h('span', { class: 'tag' }, h('span', { class: 'dot' }, h('img', { src: 'assets/img/mark.svg', alt: '' })), H.badge), 'blur'),
    h('h1', null, words('span', H.heroLine1, 'serif', .1), words('span', H.heroLine2, '', .25)),
    R(h('p', { class: 'sub' }, H.heroSub), '', .45),
    R(h('div', { class: 'ctas' }, arrowBtn('View products', '#/products'), arrowBtn('Contact us', '#/contact', 'btn-light')), '', .55));
  const C = S.cover, shot = C.on && C.images[0]; let bg = null;
  if (shot) {
    const small = matchMedia('(max-width: 760px)').matches, im = pic(small && shot.t === COVER_PHOTO ? { t: 'assets/img/hero-phone.webp' } : shot, ''); im.loading = 'eager'; im.setAttribute('fetchpriority', 'high'); im.style.opacity = C.strength / 100;
    bg = h('div', { class: 'herobg', 'aria-hidden': 'true' }, im); im.addEventListener('load', () => bg.classList.add('in')); if (im.complete && im.naturalWidth) bg.classList.add('in');
  }
  v.append(h('div', { class: 'heroscreen' + (H.gallery.length ? '' : ' solo') }, bg, hero, H.gallery.length ? R(curve(H.gallery), 'fade', .3) : null));

  const trio = h('div', { class: 'trio wrap' }, SECTIONS.map((k, i) =>
    R(h('a', { href: k === 'transport' ? '#/transport' : '#/products/' + k }, h('h3', null, H.sections[k].title), h('p', null, H.sections[k].text)), '', .12 * i)));
  v.append(trio);

  if (H.stats.length) {
    v.append(h('div', { class: 'wrap' }, h('div', { class: 'stats' }, H.stats.map((s, i) =>
      R(h('div', { class: 'stat' }, h('b', { 'data-count': s.value }, s.value), h('span', null, s.label)), '', i * .08)))));
  }

  // Bento
  const img3 = H.gallery[2] || H.gallery[0];
  // a card shows the owner's photo; without one it keeps its drawing (the concrete card: a yard photo)
  const card = (key, cls, art, href, title, text, d, spare) => {
    const own = S.tiles.images.find(o => o.label === key), cut = own && own.c, shot = own && !cut ? own : art ? null : spare;
    const inside = shot ? h('div', { class: 'bg' }, pic(shot, '')) : cut ? pic(own, '', 'art') : art ? h('img', { class: 'art', src: 'assets/img/p-' + art + '.svg', alt: '' }) : null;
    return R(h('a', { class: 'tile ' + cls + (shot ? ' photo' : cut && key === 'concrete' ? ' sand' : ''), href }, inside, h('span', { class: 'go' }), h('h3', null, title), h('p', null, text)), 'scale', d);
  };
  const bento = h('section', { class: 'sec wrap' },
    h('div', { class: 'sec-head' }, words('h2', 'Everything your build needs, from one yard', '', 0, 3), R(h('p', null, 'Three businesses that work together, so your materials are made, moved and supplied by the same people.'), '', .2)),
    h('div', { class: 'bento' },
      card('concrete', 'big', '', '#/products/concrete', H.sections.concrete.title, H.sections.concrete.text, 0, img3),
      card('transport', 'sand', 'truck', '#/transport', H.sections.transport.title, H.sections.transport.text, .1),
      card('hardware', 'tan', 'cement', '#/products/hardware', H.sections.hardware.title, H.sections.hardware.text, .05),
      card('sls', 'olive', 'block', '#/about', 'SLS certified', 'Every concrete item we make carries the Sri Lanka Standards mark.', .15)));
  v.append(bento);

  const feat = S.items.filter(i => i.featured);
  const list = (feat.length ? feat : S.items).slice(0, 10);
  if (list.length) {
    v.append(h('section', { class: 'wrap', style: { paddingBottom: '40px' } },
      h('div', { class: 'rail-head' }, h('div', null, R(h('span', { class: 'eyebrow' }, 'From the yard'), ''), words('h2', 'Popular items', '', 0, 1)), R(arrowBtn('All products', '#/products', 'btn-light'), '', .1)),
      loopRow(list)));
  }

  v.append(h('section', { class: 'sec wrap' }, R(h('div', { class: 'slsband' },
    h('div', { class: 'seal' }, h('img', { src: 'assets/img/sls.png', alt: 'SLS mark' })),
    h('div', null, h('h2', null, H.slsTitle), h('p', null, H.slsText)),
    arrowBtn('About our quality', '#/about', 'btn-light')), 'scale')));

  v.append(h('section', { class: 'wrap' },
    h('div', { class: 'sec-head' }, words('h2', 'Visit our yard', '', 0, 2), R(h('p', null, S.settings.address), '', .15)),
    R(h('div', { class: 'mapcard' }, mapFrame(),
      h('div', { class: 'float' }, h('span', { class: 'eyebrow' }, 'Kawya Group'), h('h3', null, 'Find us'), h('p', null, S.settings.address + (S.settings.hours ? ' · ' + S.settings.hours : '')),
        arrowBtn('Get directions', dirLink(), 'btn-dark', true))), 'scale')));

  v.append(cta());
}
function cta() {
  return h('section', { class: 'cta wrap' },
    words('h2', 'Let’s build something that lasts.', '', 0, 2),
    R(h('p', null, 'Tell us what you need. We reply quickly on WhatsApp and phone.'), '', .2),
    R(h('div', { class: 'ctas', style: { display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' } },
      arrowBtn('Chat on WhatsApp', waLink('Hello Kawya Group, I would like to ask about '), 'btn-dark', true), arrowBtn('All contact details', '#/contact', 'btn-light')), '', .3));
}

// Concave 3D gallery (cards bend toward you at the edges), auto-scrolls, draggable.
function curve(gallery) {
  const wrap = h('div', { class: 'curve', 'aria-label': 'Photos from our yard' });
  const stage = h('div', { class: 'stage' }); wrap.append(stage);
  let imgs = gallery.slice(); while (imgs.length < 16) imgs = imgs.concat(gallery);
  const cards = imgs.map(o => { const c = h('figure', { class: 'card' }, pic(o, '')); stage.append(c); return c; });
  let off = 0, vel = 0, drag = null, raf = 0, W = 0, cw = 0, gap = 0;
  const measure = () => { W = wrap.clientWidth; cw = cards[0].offsetWidth || 200; gap = cw * 1.08; };
  measure();
  const ro = new ResizeObserver(measure); ro.observe(wrap);
  const tick = () => {
    if (!drag) { vel *= 0.94; off += (reduce ? 0 : 0.35) + vel; }
    const total = gap * cards.length;
    cards.forEach((c, i) => {
      let x = ((i * gap - off) % total + total) % total - total / 2;
      const n = Math.max(-1.6, Math.min(1.6, x / (W / 2 || 1)));
      const rot = -n * 32, sc = 1 + Math.abs(n) * .32, z = Math.abs(n) * 60;
      c.style.transform = `translate(-50%,-50%) translate3d(${x}px,0,${z}px) rotateY(${rot}deg) scale(${sc})`;
      c.style.zIndex = String(100 - Math.round(Math.abs(n) * 10));
    });
    raf = requestAnimationFrame(tick);
  };
  let visible = true;
  const vio = new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was) raf = requestAnimationFrame(tick); else if (!visible) cancelAnimationFrame(raf); });
  vio.observe(wrap);
  raf = requestAnimationFrame(tick);
  wrap.addEventListener('pointerdown', e => { drag = { x: e.clientX, off, last: e.clientX, t: performance.now() }; wrap.classList.add('drag'); wrap.setPointerCapture(e.pointerId); });
  wrap.addEventListener('pointermove', e => { if (!drag) return; off = drag.off - (e.clientX - drag.x); const now = performance.now(); vel = -(e.clientX - drag.last) / Math.max(8, now - drag.t) * 10; drag.last = e.clientX; drag.t = now; });
  const end = () => { drag = null; wrap.classList.remove('drag'); };
  wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
  cleanup.push(() => { cancelAnimationFrame(raf); ro.disconnect(); vio.disconnect(); });
  return wrap;
}

/* ------------------------------------------------------------------ */
/* ABOUT                                                               */
/* ------------------------------------------------------------------ */
function pageAbout(v) {
  const A = S.about, H = S.home;
  v.append(h('section', { class: 'phead wrap' }, R(h('span', { class: 'eyebrow' }, 'About us'), 'blur'), words('h1', A.title, '', 0, 2), R(h('p', null, A.intro), '', .3)));

  v.append(h('section', { class: 'sec wrap', style: { paddingTop: '40px' } }, h('div', { class: 'about-intro' },
    R(h('div', { class: 'pic' }, A.storyImage.t || A.storyImage.m ? pic(A.storyImage, 'Kawya Group yard') : null,
      h('span', { class: 'tag yardtag' }, h('span', { class: 'dot' }, h('img', { src: 'assets/img/mark.svg', alt: '' })), 'Our yard')), 'scale'),
    h('div', { class: 'txt' }, R(h('span', { class: 'eyebrow' }, 'Our story'), ''), words('h2', 'Made in our yard. Delivered by our trucks.', '', 0, 4), R(h('p', null, A.story), '', .2)))));

  // Boss
  const bp = A.bossPhoto;
  v.append(h('section', { class: 'wrap' }, R(h('div', { class: 'boss' },
    h('div', { class: 'photo' }, bp.t || bp.m ? pic(bp, A.bossName) : h('div', { class: 'ph' }, h('img', { src: 'assets/img/mark.svg', alt: '' }))),
    h('div', { class: 'body' }, h('span', { class: 'eyebrow' }, 'A word from our founder'), h('blockquote', null, A.bossMessage),
      h('div', { class: 'who' }, h('span', { class: 'line' }), h('div', null, h('b', null, A.bossName), h('span', null, A.bossRole))))), 'scale')));

  // Services
  v.append(h('section', { class: 'sec wrap' },
    h('div', { class: 'sec-head' }, words('h2', 'What we do', '', 0, 2), R(h('p', null, 'Three services, one team you can count on.'), '', .15)),
    h('div', { class: 'svc3' }, SECTIONS.map((k, i) => R(h('a', { class: 'svc', href: k === 'transport' ? '#/transport' : '#/products/' + k },
      h('span', { class: 'n' }, icon(SEC_ICON[k])), h('h3', null, H.sections[k].title), h('p', null, H.sections[k].text),
      h('span', { class: 'more' }, k === 'transport' ? 'See our fleet' : 'See products', ' →')), '', i * .08)))));

  // SLS
  const certs = A.certs.length
    ? h('div', { class: 'certs' }, A.certs.map((c, i) => {
      const f = h('figure', { class: 'cert', tabindex: '0', role: 'button', 'aria-label': 'View certificate' }, pic(c, c.label || 'SLS certificate'), c.label ? h('figcaption', null, c.label) : null);
      const open = async () => lightbox(await fullSrc(c));
      f.addEventListener('click', open); f.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
      return R(f, 'scale', i * .06);
    }))
    : h('div', { class: 'certs-empty' }, [0, 1, 2].map(() => h('div', null, h('img', { src: 'assets/img/sls.png', alt: '' }))));
  v.append(h('section', { class: 'wrap' }, R(h('div', { class: 'sls-wrap' },
    h('div', null, h('div', { class: 'mk' }, h('span', null, h('img', { src: 'assets/img/sls.png', alt: 'SLS' })), h('em', { class: 'eyebrow' }, 'Sri Lanka Standards')),
      h('h2', null, A.slsTitle), h('p', null, A.slsText)),
    certs), 'scale')));

  // Mission / vision / values
  v.append(h('section', { class: 'sec wrap' },
    h('div', { class: 'mv' }, R(h('div', { class: 'm' }, h('h3', null, 'Our mission'), h('p', null, A.mission)), 'scale'), R(h('div', { class: 'v' }, h('h3', null, 'Our vision'), h('p', null, A.vision)), 'scale', .1)),
    A.values.length ? h('div', { class: 'values' }, A.values.map((x, i) => R(h('div', null, h('b', null, x.title), h('p', null, x.text)), '', i * .08))) : null));
  v.append(cta());
}

/* ------------------------------------------------------------------ */
/* PRODUCTS                                                            */
/* ------------------------------------------------------------------ */
let P = null; // live state of the products page
const kids = (sec, parent) => S.categories.filter(c => c.section === sec && c.parent === parent);
function descendants(id) { const out = new Set([id]); let grew = true; while (grew) { grew = false; for (const c of S.categories) if (out.has(c.parent) && !out.has(c.id)) { out.add(c.id); grew = true; } } return out; }
function pathTo(id) { const p = []; let c = S.categories.find(x => x.id === id); let guard = 0; while (c && guard++ < 20) { p.unshift(c); c = S.categories.find(x => x.id === c.parent); } return p; }
function countIn(sec, id) { const ds = id ? descendants(id) : null; return S.items.filter(i => i.section === sec && (!ds || ds.has(i.category))).length; }
function setQuery(sec, cat, q) {
  const qs = new URLSearchParams(); if (cat) qs.set('c', cat); if (q) qs.set('q', q);
  const s = qs.toString();
  history.replaceState(null, '', '#/products/' + sec + (s ? '?' + s : '')); hereHash = location.hash;
  productsUpdate(parseRoute());
}
function pageProducts(v, r) {
  const side = h('aside', { class: 'side', id: 'pside' });
  const tree = h('nav', { class: 'tree', 'aria-label': 'Product sections and categories' });
  const scrim = h('div', { class: 'pscrim', 'aria-hidden': 'true' });
  const hamb = h('button', { class: 'mhamb', 'aria-label': 'Open categories', 'aria-controls': 'pside', 'aria-expanded': 'false' }, h('i'), h('i'), h('i'));
  const mnow = h('span', { class: 'mnow' });
  const mbar = h('div', { class: 'mbar' }, hamb, h('button', { class: 'mlabel', onclick: () => openSide() }, h('small', null, 'Categories'), mnow));
  const openSide = () => { side.classList.add('open'); scrim.classList.add('on'); hamb.setAttribute('aria-expanded', 'true'); document.body.classList.add('noscroll'); };
  const closeSide = () => { side.classList.remove('open'); scrim.classList.remove('on'); hamb.setAttribute('aria-expanded', 'false'); document.body.classList.remove('noscroll'); };
  hamb.addEventListener('click', () => (side.classList.contains('open') ? closeSide() : openSide()));
  scrim.addEventListener('click', closeSide);
  const onKey = e => { if (e.key === 'Escape') closeSide(); };
  addEventListener('keydown', onKey);
  side.append(h('div', { class: 'side-logo' }, h('span', { class: 'disc' }, h('img', { src: 'assets/img/mark.svg', alt: '' })), h('div', null, h('b', null, 'Kawya'), h('span', null, 'Product range')),
    h('button', { class: 'side-x', 'aria-label': 'Close categories', onclick: closeSide }, icon('close'))), tree);
  const title = h('h1', { class: 'ptitle' });
  const search = h('input', { type: 'search', placeholder: 'Search products', 'aria-label': 'Search products', maxlength: '60' });
  let st; search.addEventListener('input', () => { clearTimeout(st); st = setTimeout(() => setQuery(P.sec, P.cat, search.value.trim()), 180); });
  const crumbs = h('div', { class: 'pcrumbs' });
  const grid = h('div', { class: 'pgrid' });
  const pmain = h('div', { class: 'pmain' }, mbar, h('div', { class: 'phead2' }, title, h('label', { class: 'psearch' }, icon('search'), search)), crumbs, grid);
  v.append(h('section', { class: 'pwrap wrap' }, h('div', { class: 'panel' }, side, pmain)), scrim);
  P = { tree, title, search, crumbs, grid, side, mnow, closeSide, sec: null, cat: null, q: null };
  productsUpdate(r, true);
  cleanup.push(() => { closeSide(); removeEventListener('keydown', onKey); P = null; });
}
function renderTree() {
  if (!P) return;
  const { sec, cat, q } = P;
  const path = cat ? pathTo(cat) : [], onPath = new Set(path.map(c => c.id));
  const tog = (key, label) => {
    const open = P.exp.has(key);
    return h('button', { class: 'tog' + (open ? ' open' : ''), 'aria-expanded': String(open), 'aria-label': (open ? 'Close ' : 'Open ') + label,
      onclick: e => { e.stopPropagation(); open ? P.exp.delete(key) : P.exp.add(key); renderTree(); } }, h('i', { class: 'chev', 'aria-hidden': 'true' }));
  };
  const branch = (k, parent, depth) => {
    const list = kids(k, parent);
    if (!list.length) return null;
    return h('ul', { class: 'branch' + (depth ? ' sub' : '') }, list.map(c => {
      const n = countIn(k, c.id), active = k === sec && c.id === cat, hasKids = kids(k, c.id).length > 0, key = 'c:' + c.id;
      return h('li', null,
        h('div', { class: 'rowx' },
          h('button', { class: 'leaf' + (active ? ' on' : onPath.has(c.id) ? ' path' : ''), 'aria-current': active ? 'true' : null,
            onclick: () => { P.exp.add(key); setQuery(k, c.id, k === sec ? q : ''); if (!hasKids) P.closeSide(); } },
            h('span', { class: 'lt' }, c.name), n ? h('span', { class: 'cnt' + (active ? ' g' : '') }, n) : null),
          hasKids ? tog(key, c.name) : h('span', { class: 'tog-sp', 'aria-hidden': 'true' })),
        hasKids && P.exp.has(key) ? branch(k, c.id, depth + 1) : null);
    }));
  };
  P.tree.replaceChildren(...SECTIONS.map(k => {
    const cur = k === sec, key = 's:' + k, hasKids = kids(k, '').length > 0;
    return h('div', { class: 'grp' + (cur ? ' open' : '') },
      h('div', { class: 'rowx' },
        h('button', { class: 'secrow' + (cur && !cat ? ' on' : ''), onclick: () => { P.exp.add(key); setQuery(k, '', ''); if (cur) P.closeSide(); } },
          icon(SEC_ICON[k]), h('span', { class: 'lt' }, S.home.sections[k].title || SEC_LABEL[k]), h('span', { class: 'cnt' + (cur && !cat ? ' g' : '') }, countIn(k, ''))),
        hasKids ? tog(key, S.home.sections[k].title || SEC_LABEL[k]) : h('span', { class: 'tog-sp', 'aria-hidden': 'true' })),
      hasKids && P.exp.has(key) ? branch(k, '', 0) : null);
  }));
}
function productsUpdate(r, first = false) {
  if (!P) return;
  const sec = SECTIONS.includes(r.parts[1]) ? r.parts[1] : 'concrete';
  let cat = r.q.get('c') || ''; if (cat && !S.categories.some(c => c.id === cat && c.section === sec)) cat = '';
  const q = (r.q.get('q') || '').slice(0, 60);
  const changed = first || sec !== P.sec || cat !== P.cat || q !== P.q;
  P.sec = sec; P.cat = cat; P.q = q;
  if (document.activeElement !== P.search) P.search.value = q;
  const path = cat ? pathTo(cat) : [];
  // sidebar tree: every section / category with sub-items has its own open-close arrow.
  // The current section and the chosen path open automatically; the visitor can open or close any row.
  P.exp = P.exp || new Set();
  P.exp.add('s:' + sec); path.forEach(c => P.exp.add('c:' + c.id));
  renderTree();
  // phone bar: show where you are (section › category)
  P.mnow.textContent = [S.home.sections[sec].title || SEC_LABEL[sec]].concat(path.map(c => c.name)).join(' › ');
  // title: name in ink, count fading to grey (reference style)
  const name = cat ? catName(cat) : (S.home.sections[sec].title || SEC_LABEL[sec]);
  if (!changed) return;
  const ds = cat ? descendants(cat) : null; const ql = q.toLowerCase();
  const items = S.items.filter(i => i.section === sec && (!ds || ds.has(i.category)) && (!ql || (i.name + ' ' + i.summary + ' ' + catName(i.category)).toLowerCase().includes(ql)));
  P.title.replaceChildren(h('span', null, name), ' ', h('span', { class: 'fade' }, items.length + (items.length === 1 ? ' item' : ' items')));
  P.title.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: reduce ? 1 : 600, easing: 'cubic-bezier(.22,1,.36,1)' });
  P.crumbs.replaceChildren(...[
    h('button', { onclick: () => setQuery(sec, '', q) }, S.home.sections[sec].title || SEC_LABEL[sec]),
    ...path.flatMap(c => [h('span', { class: 'sep', 'aria-hidden': 'true' }, '/'), h('button', { class: c.id === cat ? 'on' : '', onclick: () => setQuery(sec, c.id, q) }, c.name)]),
    q ? h('button', { class: 'qchip', onclick: () => setQuery(sec, cat, '') }, '“' + q + '”  ×') : null].filter(Boolean));
  P.grid.replaceChildren(...(items.length ? items.map((it, i) => itemCard(it, i)) : [h('div', { class: 'empty' }, h('b', null, 'Nothing here yet'), q ? 'Try another search word.' : 'We are adding items to this category soon. Call or WhatsApp us to ask.')]));
  stagger(P.grid, 'card', 0.07); observe(P.grid);
}

/* ------------------------------------------------------------------ */
/* ITEM DETAIL                                                         */
/* ------------------------------------------------------------------ */
// The Back link answers on finger-up, so a tap counts even when the finger slides a little or the 3D model is still loading.
function backLink(href) {
  let at = null, gone = false;
  const go = () => { if (gone) return; gone = true; goBack = true;
    const eat = e => { e.preventDefault(); e.stopPropagation(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 350);   // the same tap must not also press a card in the list
    location.hash = listHash || href; };
  const a = h('a', { class: 'back', href, draggable: 'false' }, 'Back');
  a.addEventListener('pointerdown', e => { at = [e.clientX, e.clientY]; });
  a.addEventListener('pointerup', e => { if (at && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && Math.hypot(e.clientX - at[0], e.clientY - at[1]) < 30) go(); at = null; });
  a.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(); });
  return a;
}
function pageItem(v, r) {
  const id = r.parts[1] || '';
  const it = ID_RE.test(id) && S.items.find(i => i.id === id);
  if (!it) {
    v.append(h('section', { class: 'phead wrap' }, h('h1', null, 'Item not found'), h('p', null, 'This item may have been removed.'), h('div', { style: { marginTop: '24px' } }, arrowBtn('Back to products', '#/products'))));
    return;
  }
  const sib = S.items.filter(i => i.section === it.section);
  const idx = sib.indexOf(it), prev = sib[(idx - 1 + sib.length) % sib.length], next = sib[(idx + 1) % sib.length];
  const imgs = it.images.length ? it.images : [{ t: 'assets/img/mark.svg', m: '' }];
  let cur = 0, busy = false;
  const floatEl = h('div', { class: 'stage-float' });
  const stageMedia = o => { const el = media(o, it.name, true); if (el.localName === 'product-3d') ['pointerdown', 'pointerup', 'click'].forEach(t => el.addEventListener(t, e => e.stopPropagation())); return el; }; // dragging a 3D item turns it, not the slide
  const mark3d = o => floatEl.classList.toggle('is3d', !!model3d(o));
  floatEl.append(stageMedia(imgs[0])); mark3d(imgs[0]);
  const counter = h('div', { class: 'counter' });
  const knob = h('span', { class: 'knob' });
  const arc = h('div', { class: 'arc' }); draw(arc, '<svg viewBox="0 0 100 26" preserveAspectRatio="none"><path d="M0 2 Q50 30 100 2" fill="none" stroke="rgba(18,18,18,.25)" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>'); arc.append(knob);
  const thumbs = h('div', { class: 'thumbs' });
  const placeKnob = () => { const t = imgs.length > 1 ? cur / (imgs.length - 1) : .5; knob.style.left = (t * 100) + '%'; knob.style.top = (2 + 56 * t * (1 - t)) + 'px'; counter.textContent = String(cur + 1).padStart(2, '0') + ' / ' + String(imgs.length).padStart(2, '0'); };
  function show(n) {
    if (busy || n === cur || !imgs[n]) return;
    const dir = n > cur ? 1 : -1; busy = true;
    const old = floatEl.lastElementChild;
    const nu = stageMedia(imgs[n]); floatEl.append(nu); mark3d(imgs[n]);
    if (reduce) { old.remove(); busy = false; }
    else {
      old.animate([{ transform: 'none', opacity: 1, filter: 'blur(0)' }, { transform: `translateX(${-90 * dir}px) rotate(${-8 * dir}deg) scale(.86)`, opacity: 0, filter: 'blur(6px)' }], { duration: 520, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).onfinish = () => old.remove();
      nu.animate([{ transform: `translateX(${120 * dir}px) rotate(${10 * dir}deg) scale(.82)`, opacity: 0 }, { offset: .7, opacity: 1 }, { transform: 'none', opacity: 1 }], { duration: 900, delay: 160, easing: 'cubic-bezier(.34,1.4,.5,1)', fill: 'backwards' }).onfinish = () => { busy = false; };
    }
    cur = n; thumbs.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === cur)); placeKnob();
  }
  imgs.forEach((o, i) => thumbs.append(h('button', { class: i === 0 ? 'on' : '', 'aria-label': 'Picture ' + (i + 1), onclick: () => show(i) }, pic(o, ''))));
  floatEl.addEventListener('click', () => show((cur + 1) % imgs.length));
  // swipe on touch
  let sx = null; floatEl.addEventListener('pointerdown', e => { sx = e.clientX; });
  floatEl.addEventListener('pointerup', e => { if (sx != null && Math.abs(e.clientX - sx) > 40) show((cur + (e.clientX < sx ? 1 : imgs.length - 1)) % imgs.length); sx = null; });
  placeKnob();

  const path = pathTo(it.category);
  const ask = `Hello Kawya Group, I would like to know more about: ${it.name}`;
  const phone = S.settings.phones[0];
  floatEl.addEventListener('error', e => e.target.classList && e.target.classList.remove('busy'), true);
  const askBtn = arrowBtn(it.section === 'transport' ? 'Book on WhatsApp' : 'Ask on WhatsApp', waLink(ask), it.section === 'transport' ? 'btn-dark' : 'btn-light', true);
  // Colours: a click repaints the 3D model. The colour the model already has is marked first and keeps its photo finish.
  let own = -1, colour = -1, warm = false;
  const sws = it.colors.map((c, i) => h('button', { type: 'button', class: 'sw' + (c.a ? '' : ' off'), 'aria-pressed': 'false', 'aria-label': c.n + (c.a ? '' : ', not available now'), title: c.n, onclick: () => pick(i) }, h('i', { style: { background: c.h } })));
  const swName = h('b', null, ''), swState = h('em', { 'aria-live': 'polite' }, '');
  const base3d = imgs.map(model3d).find(Boolean) || '';
  const paint = () => floatEl.querySelectorAll('product-3d').forEach(e => {
    const id = (colour >= 0 && it.colors[colour].d) || base3d, src = 'assets/models/' + id + '.glb';
    if (e.getAttribute('src') !== src) { e.setAttribute('poster', 'assets/models/' + id + '.webp'); e.setAttribute('src', src); e.classList.add('busy'); }
    if (colour >= 0 && colour !== own && !it.colors[colour].d) e.setAttribute('color', it.colors[colour].h); else e.removeAttribute('color');
  });
  function pick(i) {
    colour = i; const c = it.colors[i]; sws.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
    swName.textContent = c.n; swState.textContent = c.a ? 'Available' : 'Not available now'; swState.className = c.a ? '' : 'off';
    askBtn.setAttribute('href', waLink(ask + ' (colour: ' + c.n + ')'));
    const at = imgs.findIndex(o => model3d(o)); if (at >= 0 && at !== cur) show(at);
    paint();
  }
  if (sws.length) floatEl.addEventListener('model', e => {
    e.target.classList.remove('busy');
    if (!warm) { warm = true; it.colors.forEach(c => { if (c.d && c.d !== base3d) fetch('assets/models/' + c.d + '.glb').catch(() => {}); }); }   // the other colours are then ready at the first tap
    if (colour >= 0) { paint(); return; }
    const mine = it.colors.length === 1 ? 0 : it.colors.findIndex(c => c.d && c.d === base3d); if (mine >= 0) { own = mine; pick(mine); return; }
    const rgb = x => [1, 3, 5].map(k => parseInt(x.slice(k, k + 2), 16)), b = e.detail.base; if (!/^#[0-9a-f]{6}$/i.test(b)) return;
    const lab = ([r, g, u]) => [(r + g + u) / 6, (r - g) * 1.6, (g - u) * 1.6], d = it.colors.map(c => Math.hypot(...lab(rgb(c.h)).map((v, k) => v - lab(rgb(b))[k]))), m = d.indexOf(Math.min(...d));
    if (d[m] < 60) { own = m; pick(m); }
  }, true);
  const colours = sws.length ? R(h('div', { class: 'colours' }, h('p', null, 'Colour ', swName, swState), h('div', { class: 'sws' }, sws)), '', .22) : null;
  const left = h('div', { class: 'left' },
    backLink('#/products/' + it.section + (it.category ? '?c=' + encodeURIComponent(it.category) : '')),
    h('div', { class: 'stagewrap' }, h('div', { style: { width: '100%' } }, floatEl, h('div', { class: 'shadow', style: { margin: '6px auto 0' } }))),
    imgs.length > 1 ? [arc, counter, thumbs] : null);
  const right = h('div', { class: 'right' },
    h('span', { class: 'eyebrow' }, path.length ? path[path.length - 1].name : SEC_LABEL[it.section]),
    words('h1', it.name),
    !it.sls && !it.badge ? null : R(h('div', { class: 'meta' }, it.sls ? h('span', { class: 'badge sls' }, h('img', { src: 'assets/img/sls.png', alt: '' }), 'SLS certified') : null, it.badge ? h('span', { class: 'badge' + (it.hire ? ' hire' : '') }, it.badge) : null), '', .15),
    it.description || it.summary ? R(h('p', { class: 'desc' }, it.description || it.summary), '', .2) : null,
    colours,
    it.specs.length ? R(h('div', { class: 'specs' }, it.specs.map(s => h('div', null, h('span', null, s.k), h('b', null, s.v)))), '', .25) : null,
    R(h('div', { class: 'acts' }, it.section === 'transport' ? null : h('button', { class: 'btn btn-dark plain', type: 'button', onclick: () => addToQuote(it, colour) }, icon('list'), 'Add to quotation'), askBtn, phone ? h('a', { class: 'btn btn-ghost', href: telHref(phone.number) }, icon('phone'), 'Call us') : null), '', .3),
    R(h('p', { class: 'note' }, 'Prices change with size and quantity. Ask us for a quote.'), '', .35),
    sib.length > 1 ? R(h('div', { class: 'pn' }, h('a', { href: '#/item/' + encodeURIComponent(prev.id) }, '← Previous', h('b', null, prev.name)), h('a', { class: 'nx', href: '#/item/' + encodeURIComponent(next.id) }, 'Next →', h('b', null, next.name))), '', .4) : null);
  v.append(h('section', { class: 'wrap' }, h('div', { class: 'detail' }, left, right)));

  const rel = S.items.filter(i => i.id !== it.id && i.section === it.section && (i.category === it.category || path.some(p => descendants(p.id).has(i.category)))).slice(0, 8);
  const more = rel.length ? rel : sib.filter(i => i.id !== it.id).slice(0, 8);
  if (more.length) v.append(h('section', { class: 'sec wrap', style: { paddingBottom: '20px' } }, h('div', { class: 'rail-head' }, words('h2', 'You may also need', '', 0, 2)), loopRow(more)));
  const onKey = e => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowRight') show((cur + 1) % imgs.length); if (e.key === 'ArrowLeft') show((cur - 1 + imgs.length) % imgs.length); };
  addEventListener('keydown', onKey); cleanup.push(() => removeEventListener('keydown', onKey));
}

/* ------------------------------------------------------------------ */
/* TRANSPORT                                                           */
/* ------------------------------------------------------------------ */
// Breakdown service: the scroll position drives a 3D film of our recovery lorry, and the words change with it.
const RESCUE_AT = [0, 3.1, 8.3, 12.7, 16.6];      // seconds in the film where each step starts
function rescue(v) {
  const B = S.rescue, tel = B.phone || (S.settings.phones[0] && S.settings.phones[0].number) || '', wa = waHref(B.whatsapp || B.phone || waNumber(), 'Hello Kawya Group, my vehicle has broken down and I need the recovery lorry.\nVehicle: \nMy location: ');
  const base = 'assets/recovery/film' + (matchMedia('(max-width: 980px)').matches ? '-phone' : ''), ver = '?v=1';
  const film = h('video', { class: 'rvid', poster: base + '.webp' + ver, preload: 'auto', 'aria-label': 'Our recovery lorry lowers its bed, pulls a broken down car on with the winch and drives away' }, h('source', { src: base + '.mp4' + ver, type: 'video/mp4' }));
  for (const k of ['muted', 'defaultMuted', 'loop', 'playsInline']) film[k] = true;
  for (const k of ['muted', 'loop', 'playsinline', 'disablepictureinpicture', 'disableremoteplayback']) film.setAttribute(k, '');
  let held = reduce, seen = false;
  const go = () => { if (!held && seen) { const p = film.play(); if (p) p.catch(() => sec.classList.add('paused')); } };
  const btn = h('button', { class: 'rplay', type: 'button', 'aria-label': 'Play or pause the film', onclick: () => { held = !film.paused; held ? film.pause() : film.play().catch(() => {}); } }, h('i'));
  const steps = B.steps.map((s, i) => h('button', { class: 'rstep', type: 'button', onclick: () => { film.currentTime = RESCUE_AT[i] + .05; held = false; go(); mark(); } }, h('span', { class: 'rline', 'aria-hidden': 'true' }, h('i')), h('span', { class: 'rnum' }, String(i + 1)), h('b', null, s.k), s.v ? h('span', { class: 'rtext' }, s.v) : null));
  const calls = h('div', { class: 'rcta' }, h('a', { class: 'btn btn-dark', href: tel ? telHref(tel) : '#/contact' }, icon('phone'), h('span', null, 'Call now')), wa ? h('a', { class: 'btn btn-light', href: wa, target: '_blank', rel: 'noopener noreferrer' }, icon('wa'), h('span', null, 'Send location')) : null);
  const sec = h('section', { class: 'rescue', 'aria-label': 'Breakdown service' }, h('div', { class: 'rhero' },
    h('div', { class: 'rfilm' }, film, btn), h('div', { class: 'rcopy' }, h('span', { class: 'eyebrow' }, 'Breakdown service'), h('h2', null, B.title), h('p', null, B.text), calls)), h('div', { class: 'rsteps' }, steps));
  v.append(sec);
  let raf = 0, now = -1;
  const mark = () => { const t = film.currentTime, end = film.duration || 20; let i = 0; while (t >= RESCUE_AT[i + 1]) i++; const to = RESCUE_AT[i + 1] || end; steps[i].querySelector('.rline i').style.transform = `scaleX(${Math.min(1, (t - RESCUE_AT[i]) / (to - RESCUE_AT[i]))})`; if (i !== now) { steps.forEach((b, j) => { b.classList.toggle('on', j === i); b.classList.toggle('done', j < i); if (j > i) b.querySelector('.rline i').style.transform = ''; }); now = i; } };
  const tick = () => { mark(); raf = film.paused ? 0 : requestAnimationFrame(tick); };
  film.addEventListener('playing', () => { sec.classList.remove('paused'); if (!raf) raf = requestAnimationFrame(tick); }); film.addEventListener('pause', () => { if (held) sec.classList.add('paused'); });
  if (held) sec.classList.add('paused'); mark();
  // plays only while it can be seen; a phone in low power mode waits for a tap
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; seen ? go() : film.pause(); }, { threshold: .15 }); io.observe(film);
  const back = () => { if (!document.hidden) go(); }; document.addEventListener('visibilitychange', back);
  cleanup.push(() => { io.disconnect(); document.removeEventListener('visibilitychange', back); cancelAnimationFrame(raf); film.pause(); film.removeAttribute('src'); });
  const facts = [['Area we cover', B.area], ['Hours', B.hours], ['Breakdown number', B.phone]].filter(f => f[1]);
  if (facts.length || B.note || B.images.length) v.append(h('section', { class: 'sec wrap rinfo' }, facts.length || B.note ? h('div', { class: 'rfacts' }, B.note ? R(h('p', { class: 'rnote' }, B.note), '') : null, facts.map(f => R(h('div', null, h('span', null, f[0]), h('b', null, f[1])), ''))) : null,
    B.images.length ? h('div', { class: 'rpics' }, B.images.map(o => R(h('div', null, pic(o, 'Our recovery lorry')), 'scale'))) : null));
}
// Gallery: a wall of photos with their words below. Each photo goes to the shortest column, so the newest stay at the top.
const TAB_LABEL = { concrete: 'Concrete yard', transport: 'Transport', hardware: 'Hardware' };
function pageGallery(v, r) {
  const G = S.gallery, all = G.photos.filter(p => p.visible);
  const tabs = SECTIONS.filter(k => all.some(p => p.section === k)); let tab = '', cols = 0, shown = all;
  const bar = tabs.length > 1 ? h('div', { class: 'gtabs', role: 'group', 'aria-label': 'Show' }, ['', ...tabs].map(k => h('button', { type: 'button', 'data-k': k, onclick: () => { tab = k; lay(true); } }, k ? TAB_LABEL[k] : 'All'))) : null;
  const wall = h('div', { class: 'gwall wrap' });
  v.append(h('section', { class: 'ghead wrap' }, h('h1', null, G.small ? words('span', G.small, 'serif', .05) : null, words('span', G.title, '', .15)), G.intro ? R(h('p', null, G.intro), '', .3) : null, bar ? R(bar, '', .35) : null), wall);
  // photos are fetched only when they come near the screen
  const near = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; near.unobserve(e.target); const im = e.target, p = im._p, o = p.images[0]; im.addEventListener('load', () => im.classList.add('in'), { once: true }); fullSrc(o).then(src => { if (src) im.src = src; }); }), { rootMargin: '900px 0px' });
  const cards = new Map(all.map(p => {
    const im = h('img', { alt: p.title || 'Photo from the gallery', decoding: 'async' }); im._p = p; near.observe(im);
    const box = h('button', { class: 'gpic', type: 'button', 'aria-label': 'Open ' + (p.title || 'photo'), onclick: () => viewer(shown, shown.indexOf(p), box) }, im); box.style.aspectRatio = Math.max(.62, Math.min(1.9, p.r));
    return [p, h('figure', { class: 'gcard' }, box, p.title || p.text ? h('figcaption', null, p.title ? h('b', null, p.title) : null, p.text ? h('span', null, p.text) : null) : null)];
  }));
  function lay(force) {
    const n = innerWidth >= 1100 ? 4 : innerWidth >= 720 ? 3 : 2; if (n === cols && !force) return; cols = n;
    shown = tab ? all.filter(p => p.section === tab) : all;
    if (bar) bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === tab)));
    const cs = Array.from({ length: n }, () => ({ el: h('div', { class: 'gcol' }), y: 0 }));
    shown.forEach(p => { const c = cs.reduce((a, b) => (b.y < a.y - .02 ? b : a)); c.el.append(cards.get(p)); c.y += 1 / Math.max(.62, Math.min(1.9, p.r)) + .16 + Math.min(3, Math.ceil(p.text.length / 34)) * .07; });
    wall.style.setProperty('--n', n); wall.replaceChildren(...(shown.length ? cs.map(c => c.el) : [h('p', { class: 'gnone' }, 'New photos are coming soon.')]));
  }
  lay(true); const again = () => lay(); addEventListener('resize', again);
  cleanup.push(() => { removeEventListener('resize', again); near.disconnect(); const g = $('.gv'); if (g) g.remove(); });
}
// one photo, large, with its words; arrows, keys and a swipe go to the next one
function viewer(list, i, from) {
  const im = h('img', { alt: '' }), name = h('b'), text = h('p'), at = h('span', { class: 'gat' }), many = list.length > 1; let my = 0;
  const go = d => { i = (i + d + list.length) % list.length; draw(); };
  const btn = (cls, label, path, fn) => { const b = h('button', { class: cls, type: 'button', 'aria-label': label, onclick: fn }); b.append(icon(path)); return b; };
  const box = h('div', { class: 'gv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo', tabindex: '-1' }, h('div', { class: 'gstage' }, im), h('div', { class: 'gcap' }, h('div', null, name, text), many ? at : null),
    btn('gx', 'Close', 'close', () => close()), many ? btn('gprev', 'Previous photo', 'left', () => go(-1)) : null, many ? btn('gnext', 'Next photo', 'right', () => go(1)) : null);
  async function draw() {
    const p = list[i], t = ++my; name.textContent = p.title; name.hidden = !p.title; text.textContent = p.text; text.hidden = !p.text; at.textContent = (i + 1) + ' of ' + list.length; im.alt = p.title || 'Photo from the gallery';
    im.style.aspectRatio = p.r; im.classList.add('wait');
    const set = src => { if (t === my && src && im.src !== src) { im.src = src; im.classList.remove('wait'); } };
    set(await fullSrc(p.images[0])); if (p.images[1]) set(await fullSrc(p.images[1]));
    if (many && t === my) { const q = list[(i + 1) % list.length]; fullSrc(q.images[1] || q.images[0]); }
  }
  const key = e => { if (e.key === 'Escape') close(); else if (many && e.key === 'ArrowRight') go(1); else if (many && e.key === 'ArrowLeft') go(-1); else if (e.key === 'Tab') { const f = [...box.querySelectorAll('button')], k = f.indexOf(document.activeElement); e.preventDefault(); f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } };
  const close = () => { removeEventListener('keydown', key); document.documentElement.classList.remove('gopen'); box.remove(); if (from) from.focus({ preventScroll: true }); };
  box.addEventListener('click', e => { if (e.target === box || e.target.classList.contains('gstage')) close(); });
  let sx = null, sy = 0; box.addEventListener('touchstart', e => { sx = e.touches.length === 1 ? e.touches[0].clientX : null; sy = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null; if (many && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) go(dx < 0 ? 1 : -1); else if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.5 && !text.contains(e.target)) close(); });
  addEventListener('keydown', key); document.documentElement.classList.add('gopen'); document.body.append(box); box.focus({ preventScroll: true }); cleanup.push(close); draw();
}
function pageTransport(v) {
  const T = S.transport;
  const fleet = S.items.filter(i => i.section === 'transport');
  if (S.rescue.on) rescue(v);
  v.append(h('section', { class: 'wrap t-hero' },
    h('div', null, R(h('span', { class: 'eyebrow' }, 'Transport service'), 'blur'), words('h1', T.title, '', 0, 2), R(h('p', null, T.intro), '', .25),
      T.points.length ? R(h('div', { class: 'points' }, T.points.map(p => h('span', null, p))), '', .35) : null),
    lorryStage()));

  v.append(h('section', { class: 'sec wrap', style: { paddingBottom: '40px' } }, h('div', { class: 'modes' },
    R(h('div', { class: 'mode a' }, h('div', null, h('span', { class: 'num' }, '01'), h('h3', { style: { marginTop: '14px' } }, T.deliveryTitle), h('p', null, T.deliveryText)), arrowBtn('Browse concrete items', '#/products/concrete', 'btn-dark')), 'scale'),
    R(h('div', { class: 'mode b' }, h('div', null, h('span', { class: 'num' }, '02'), h('h3', { style: { marginTop: '14px' } }, T.hireTitle), h('p', null, T.hireText)), arrowBtn('Ask to hire', waLink('Hello Kawya Group, I would like to hire a vehicle for '), 'btn-dark', true)), 'scale', .1))));

  v.append(h('section', { class: 'sec wrap', style: { paddingTop: '40px' } },
    h('div', { class: 'sec-head' }, words('h2', 'Our fleet', '', 0, 1), R(h('p', null, fleet.length ? 'Every vehicle is maintained in our own yard and driven by our own team.' : 'Vehicle details coming soon.'), '', .15)),
    h('div', { class: 'fleet' }, fleet.map((it, i) => {
      const main0 = it.images[0];
      return R(h('article', { class: 'veh' },
        h('a', { class: 'vpic', href: '#/item/' + encodeURIComponent(it.id), 'aria-label': it.name }, main0 ? media(main0, it.name) : null),
        h('div', { class: 'vbody' },
          h('div', { class: 'meta', style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, catName(it.category) ? h('span', { class: 'eyebrow' }, catName(it.category)) : null, it.hire ? h('span', { class: 'badge hire' }, 'Available for hire') : null),
          h('h3', null, it.name), h('p', null, it.description || it.summary),
          it.specs.length ? h('div', { class: 'specs' }, it.specs.map(s => h('div', null, h('span', null, s.k), h('b', null, s.v)))) : null,
          h('div', { class: 'acts' }, arrowBtn(it.hire ? 'Book this vehicle' : 'Ask about delivery', waLink(`Hello Kawya Group, I would like to ask about the ${it.name}`), 'btn-dark', true), h('a', { class: 'btn btn-ghost', href: '#/item/' + encodeURIComponent(it.id) }, 'Details')))), 'scale', (i % 2) * .05);
    }))));
  v.append(cta());
}

/* ------------------------------------------------------------------ */
/* Lorry that drives in and parks (Transport page)                     */
/* ------------------------------------------------------------------ */
const LORRY_SVG = `<svg viewBox="0 0 640 300" aria-hidden="true">
<defs>
<linearGradient id="lm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#EDEDF0"/><stop offset="1" stop-color="#CFCFD4"/></linearGradient>
<linearGradient id="lb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9E9EC"/><stop offset="1" stop-color="#BFC0C6"/></linearGradient>
<linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5A6270"/><stop offset=".5" stop-color="#2A2F38"/><stop offset="1" stop-color="#1A1D23"/></linearGradient>
<linearGradient id="lp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E2E0DC"/><stop offset=".6" stop-color="#BDBAB4"/><stop offset="1" stop-color="#99968F"/></linearGradient>
<radialGradient id="lh" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#6E6B65"/><stop offset="1" stop-color="#8F8C85"/></radialGradient>
<radialGradient id="ls" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(0,0,0,.28)"/><stop offset="1" stop-color="rgba(0,0,0,0)"/></radialGradient>
</defs>
<ellipse class="lshadow" cx="330" cy="262" rx="300" ry="16" fill="url(#ls)"/>
<g class="lbody">
<rect x="36" y="206" width="560" height="14" rx="6" fill="#2A2B30"/>
<rect x="36" y="172" width="372" height="36" rx="7" fill="url(#lb)"/>
<rect x="36" y="172" width="372" height="5" rx="2.5" fill="#fff" opacity=".7"/>
<g><rect x="58" y="100" width="156" height="72" rx="10" fill="url(#lp)"/><ellipse cx="214" cy="136" rx="15" ry="36" fill="#D9D6D0"/><ellipse cx="215" cy="136" rx="10" ry="27" fill="url(#lh)"/></g>
<g><rect x="232" y="100" width="156" height="72" rx="10" fill="url(#lp)"/><ellipse cx="388" cy="136" rx="15" ry="36" fill="#D9D6D0"/><ellipse cx="389" cy="136" rx="10" ry="27" fill="url(#lh)"/></g>
<rect x="404" y="96" width="10" height="112" rx="3" fill="#2A2B30"/>
<path d="M420 208 V98 Q420 80 438 80 H516 Q538 80 552 98 L594 156 Q604 170 604 186 V208 Z" fill="url(#lm)"/>
<path d="M452 96 H514 Q526 96 534 106 L566 150 H452 Z" fill="url(#lg)"/>
<path d="M460 102 H496 L470 144 H460 Z" fill="#fff" opacity=".12"/>
<path d="M440 108 V194" stroke="#C9C9CE" stroke-width="1.5"/>
<rect x="452" y="160" width="16" height="4" rx="2" fill="#9A9BA1"/>
<text x="476" y="190" font-family="Inter Tight, Arial, sans-serif" font-size="11" font-weight="600" letter-spacing="1.6" fill="#8E8E93">KAWYA</text>
<rect x="588" y="168" width="14" height="12" rx="3" fill="#FFF7D6"/>
<rect x="562" y="200" width="48" height="14" rx="5" fill="#2A2B30"/>
</g>
<g class="wheel"><circle cx="122" cy="226" r="30" fill="#18191C"/><circle cx="122" cy="226" r="17" fill="#D6D7DB"/><circle cx="122" cy="226" r="6" fill="#55575D"/><rect x="119" y="210" width="6" height="8" rx="2" fill="#8E9096"/><rect x="119" y="234" width="6" height="8" rx="2" fill="#8E9096"/><rect x="106" y="223" width="8" height="6" rx="2" fill="#8E9096"/><rect x="130" y="223" width="8" height="6" rx="2" fill="#8E9096"/></g>
<g class="wheel"><circle cx="198" cy="226" r="30" fill="#18191C"/><circle cx="198" cy="226" r="17" fill="#D6D7DB"/><circle cx="198" cy="226" r="6" fill="#55575D"/><rect x="195" y="210" width="6" height="8" rx="2" fill="#8E9096"/><rect x="195" y="234" width="6" height="8" rx="2" fill="#8E9096"/><rect x="182" y="223" width="8" height="6" rx="2" fill="#8E9096"/><rect x="206" y="223" width="8" height="6" rx="2" fill="#8E9096"/></g>
<g class="wheel"><circle cx="522" cy="226" r="30" fill="#18191C"/><circle cx="522" cy="226" r="17" fill="#D6D7DB"/><circle cx="522" cy="226" r="6" fill="#55575D"/><rect x="519" y="210" width="6" height="8" rx="2" fill="#8E9096"/><rect x="519" y="234" width="6" height="8" rx="2" fill="#8E9096"/><rect x="506" y="223" width="8" height="6" rx="2" fill="#8E9096"/><rect x="530" y="223" width="8" height="6" rx="2" fill="#8E9096"/></g>
</svg>`;
function lorryStage() {
  const stage = h('div', { class: 'lorry-stage', role: 'img', 'aria-label': 'A Kawya Group lorry carrying concrete pipes', title: 'Tap to drive again' });
  const road = h('div', { class: 'lroad', 'aria-hidden': 'true' });
  const truck = h('div', { class: 'lorry' }); draw(truck, LORRY_SVG); // constant markup only
  stage.append(h('div', { class: 'lglow', 'aria-hidden': 'true' }), road, truck);
  const body = truck.querySelector('.lbody'), wheels = [...truck.querySelectorAll('.wheel')];
  let anims = [];
  const drive = () => {
    anims.forEach(a => a.cancel()); anims = [];
    if (reduce) return;
    const D = 2200, ease = 'cubic-bezier(.16,1,.3,1)';
    anims.push(truck.animate([{ transform: 'translateX(115%)' }, { transform: 'translateX(0)' }], { duration: D, easing: ease, fill: 'both' }));
    wheels.forEach(w => anims.push(w.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-1260deg)' }], { duration: D, easing: ease, fill: 'both' })));
    anims.push(road.animate([{ backgroundPosition: '0 0' }, { backgroundPosition: '-900px 0' }], { duration: D, easing: ease, fill: 'both' }));
    // brake: the body dips forward, rocks back and settles
    anims.push(body.animate([{ transform: 'rotate(0deg)' }, { offset: .72, transform: 'rotate(0deg)' }, { offset: .82, transform: 'rotate(1.6deg)' }, { offset: .9, transform: 'rotate(-.7deg)' }, { offset: .96, transform: 'rotate(.25deg)' }, { transform: 'rotate(0deg)' }], { duration: D + 500, easing: 'ease-out', fill: 'both' }));
  };
  stage.addEventListener('click', drive);
  requestAnimationFrame(() => requestAnimationFrame(drive));
  cleanup.push(() => anims.forEach(a => a.cancel()));
  return stage;
}

/* ------------------------------------------------------------------ */
/* CONTACT                                                             */
/* ------------------------------------------------------------------ */
function pageContact(v) {
  const C = S.settings;
  v.append(h('section', { class: 'phead wrap' }, R(h('span', { class: 'eyebrow' }, 'Contact us'), 'blur'), words('h1', 'Talk to Kawya Group', '', 0, 2), R(h('p', null, 'Call, WhatsApp or visit the yard. We are happy to help with sizes, quantities and delivery.'), '', .25)));
  const wa = waHref(waNumber());
  const grid = h('div', { class: 'c-grid' });
  grid.append(
    R(h('div', { class: 'ccard span5' }, h('span', { class: 'ic' }, icon('phone')), h('span', { class: 'lbl' }, 'Phone numbers'),
      h('div', { class: 'phones' }, C.phones.length ? C.phones.map(p => h('a', { href: telHref(p.number) }, h('b', null, p.number), h('span', null, p.label))) : h('p', { class: 'muted' }, 'Numbers coming soon.'))), 'scale'),
    R(h('a', { class: 'ccard wa span4', href: wa || '#/contact', target: '_blank', rel: 'noopener noreferrer' }, h('span', { class: 'ic' }, icon('wa')), h('span', { class: 'lbl' }, 'WhatsApp'), h('span', { class: 'val' }, waNumber() || '—'), h('span', { style: { fontSize: '14px', opacity: '.75', marginTop: '6px' } }, 'Tap to start a chat →')), 'scale', .06),
    R(h('div', { class: 'ccard dark span3' }, h('span', { class: 'ic' }, icon('clock')), h('span', { class: 'lbl' }, 'Open hours'), h('span', { class: 'val sm' }, C.hours || '—')), 'scale', .12),
    R(h('div', { class: 'ccard span6' }, h('span', { class: 'ic' }, icon('pin')), h('span', { class: 'lbl' }, 'Address'), h('span', { class: 'val sm' }, C.address), h('div', { style: { marginTop: '14px' } }, arrowBtn('Open in Google Maps', dirLink(), 'btn-dark', true))), 'scale'),
    mailHref(C.email) ? R(h('a', { class: 'ccard span6', href: mailHref(C.email) }, h('span', { class: 'ic' }, icon('mail')), h('span', { class: 'lbl' }, 'Email'), h('span', { class: 'val sm' }, C.email)), 'scale', .06)
      : R(contactForm('span6'), 'scale', .06),
    R(h('div', { class: 'mapcard span12' }, mapFrame()), 'scale'),
  );
  if (mailHref(C.email)) grid.append(R(contactForm('span12'), 'scale'));
  [...grid.children].forEach((c, i) => c.style.setProperty('--d', (i % 3) * 0.09 + 's'));
  if (C.facebook) grid.append(R(h('a', { class: 'ccard span12', href: C.facebook, target: '_blank', rel: 'noopener noreferrer', style: { flexDirection: 'row', alignItems: 'center', gap: '16px' } }, h('span', { class: 'ic', style: { margin: 0 } }, icon('fb')), h('span', { class: 'val sm' }, 'Follow Kawya Group on Facebook')), 'scale'));
  v.append(h('section', { class: 'wrap', style: { paddingBottom: '60px' } }, grid));
}
function contactForm(span) {
  const name = h('input', { name: 'name', autocomplete: 'name', maxlength: '60', required: true });
  const phone = h('input', { name: 'phone', type: 'tel', autocomplete: 'tel', maxlength: '20', inputmode: 'tel' });
  const msg = h('textarea', { name: 'msg', maxlength: '800', required: true });
  const err = h('p', { class: 'err', 'aria-live': 'polite' });
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'two' }, h('label', null, 'Your name', name), h('label', null, 'Phone (optional)', phone)),
    h('label', null, 'What do you need?', msg), err,
    h('button', { class: 'btn btn-dark', type: 'submit', style: { justifySelf: 'start' } }, h('span', null, 'Send on WhatsApp'), h('i', { class: 'arrow', 'aria-hidden': 'true' })));
  form.addEventListener('submit', e => {
    e.preventDefault();
    const n = name.value.trim(), m = msg.value.trim(), p = phone.value.trim();
    if (!n || !m) { err.textContent = 'Please add your name and what you need.'; return; }
    err.textContent = '';
    const text = `Hello Kawya Group,\n\nName: ${n}${p ? '\nPhone: ' + p : ''}\n\n${m}`;
    const href = waHref(waNumber(), text);
    if (!href) { err.textContent = 'WhatsApp number is not set yet. Please call us.'; return; }
    window.open(href, '_blank', 'noopener,noreferrer');
  });
  return h('div', { class: 'ccard ' + span }, h('span', { class: 'lbl' }, 'Send us a message'), h('span', { class: 'val sm' }, 'It opens WhatsApp with your message ready to send.'), form);
}

/* ------------------------------------------------------------------ */
/* Footer & global links                                               */
/* ------------------------------------------------------------------ */
function renderChrome() {
  const C = S.settings; const wa = waHref(waNumber());
  const fab = $('#fab');
  if (wa) fab.href = wa; else { fab.href = '#/contact'; fab.removeAttribute('target'); }
  fab.replaceChildren(icon('wa')); initQuote(waNumber);
  $('#foot').replaceChildren(h('div', { class: 'wrap' },
    h('div', { class: 'cols' },
      h('div', null, h('img', { class: 'logo', src: 'assets/img/logo.svg', alt: 'Kawya Group' }), h('p', null, 'SLS certified concrete products, transport and hardware, from one trusted yard.')),
      h('div', null, h('h4', null, 'Explore'), h('a', { href: '#/' }, 'Home'), h('a', { href: '#/about' }, 'About us'), h('a', { href: '#/products' }, 'Products'), h('a', { href: '#/transport' }, 'Transport'), S.gallery.on ? h('a', { href: '#/gallery' }, 'Gallery') : null, h('a', { href: '#/contact' }, 'Contact')),
      h('div', null, h('h4', null, 'Products'), SECTIONS.map(k => h('a', { href: k === 'transport' ? '#/transport' : '#/products/' + k }, S.home.sections[k].title))),
      h('div', null, h('h4', null, 'Contact'), C.phones.slice(0, 3).map(p => h('a', { href: telHref(p.number) }, p.number)), wa ? h('a', { href: wa, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp') : null, h('a', { href: dirLink(), target: '_blank', rel: 'noopener noreferrer' }, C.address))),
    h('div', { class: 'big', 'aria-hidden': 'true' }, 'Kawya Group'),
    h('div', { class: 'bottom' }, h('span', null, '© ' + new Date().getFullYear() + ' Kawya Group. All rights reserved.'), h('span', null, 'Every concrete item SLS certified'))));
  stagger($('#foot .cols')); R($('#foot .big'), 'fade', .1); R($('#foot .bottom'), '', .1);
  observe($('#foot'));
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */
addEventListener('hashchange', () => render({ history: performance.now() - linkedAt > 400 }));
renderChrome();
render({ instant: true });
loadSite().then(fresh => {
  if (JSON.stringify(fresh) === JSON.stringify(S)) return;
  S = fresh; renderChrome();
  render({ instant: true, force: true, keepScroll: true });
}).catch(e => console.warn('Could not load latest content', e));
