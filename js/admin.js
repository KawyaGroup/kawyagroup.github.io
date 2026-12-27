// Kawya Group admin page.
import {
  MODE, adminApi, SECTIONS, DEFAULTS, normItem, normCategory, normSettings, normHome, normAbout, normTransport, normRescue, rescueToItem, RESCUE_ID, normCover, coverToItem, COVER_ID, normTiles, tilesToItem, TILES_ID, TILE_KEYS, normShot, shotToItem, galleryToItem, normGalleryPage, GALLERY_ID,
  safeImg, ID_RE, newId, model3d, modelPic, str, mapEmbed, safeMapLink, digits,
  getMedia, normColors, packSpecs, packImgs, unpackImgs, MAX_COLORS, MAX_SPECS,
} from './data.js?v=202612271154';
import { h, draw } from './ui.js?v=202612271154';
import { makeStudioImage, listImageModels, DEFAULT_MODEL, MODEL_RE, KEY_RE } from './ai.js?v=202612271154';

// Refuse to run inside a frame (clickjacking protection; GitHub Pages cannot send frame-ancestors headers).
if (window.top !== window.self) { document.documentElement.replaceChildren(); throw new Error('Admin cannot be framed'); }

const app = document.getElementById('app');
const SEC_LABEL = { concrete: 'Concrete items', transport: 'Transport (vehicles)', hardware: 'Hardware' };
let api = null, D = null, user = null, view = 'overview', dirty = false;

/* ------------------------------------------------------------------ */
/* Small UI helpers                                                    */
/* ------------------------------------------------------------------ */
const ICON = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  items: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  categories: '<path d="M4 5h6M4 12h6M4 19h6"/><path d="M14 5h6M17 12h3M17 19h3M14 5v14"/>',
  home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
  about: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-6.5 8-6.5s7 2 8 6.5"/>',
  rescue: '<path d="M2 15h13V9M15 9h3.5L22 13v2h-7M2 15l9-7"/><circle cx="6" cy="17.5" r="2"/><circle cx="18" cy="17.5" r="2"/>',
  transport: '<path d="M2 6h11v10H2zM13 9h4.5l3.5 4v3h-8"/><circle cx="6" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.7"/><path d="M4 17.5l5-4.5 3.5 3 3.5-4 5 5"/>', first: '<path d="M5 4h14M6 14l6-6 6 6M12 8v12"/>',
  contact: '<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  account: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>', turn: '<path d="M20 11a8 8 0 1 0-2.4 5.7M20 4v7h-7"/>',
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', del: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 4.4-1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', move: '<path d="M12 3v18M3 12h18M8 7l4-4 4 4M8 17l4 4 4-4"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
};
function svg(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.9'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
  draw(s, ICON[name] || ''); // constant markup only
  return s;
}
const ib = (name, label, onclick, cls = '') => h('button', { class: 'ib ' + cls, type: 'button', title: label, 'aria-label': label, onclick }, svg(name));
function toast(msg, bad = false) {
  const t = h('div', { class: 'toast' + (bad ? ' bad' : '') }, msg);
  document.getElementById('toasts').append(t);
  setTimeout(() => { t.style.transition = 'opacity .3s, transform .3s'; t.style.opacity = '0'; t.style.transform = 'translateY(10px)'; setTimeout(() => t.remove(), 320); }, bad ? 5200 : 2600);
}
function errMsg(e) {
  const c = (e && (e.code || e.message)) || '';
  if (/permission-denied|insufficient permissions/i.test(c)) return 'Firebase refused this save. Sign out and in again with the owner account. If it still fails, there is too much in one save: use fewer photos or details.';
  if (/unavailable|network|offline/i.test(c)) return 'No internet connection. Please try again.';
  if (/resource-exhausted|quota/i.test(c)) return 'Daily free limit reached. Try again tomorrow or use smaller photos.';
  if (/too large|exceeds the maximum|invalid-argument/i.test(c)) return 'This is too large to save. Use fewer or smaller photos.';
  return (e && e.message && e.message.length < 140) ? e.message : 'Something went wrong. Please try again.';
}
function overlay(node, onClose, guard) {
  const scrim = h('div', { class: 'scrim' + (node.classList.contains('modal') ? ' top' : '') });
  const close = () => { scrim.remove(); node.remove(); document.removeEventListener('keydown', key); onClose && onClose(); };
  const ask = () => (guard ? guard() : close());
  const key = e => { if (e.key === 'Escape' && document.body.lastElementChild === node) ask(); };
  scrim.addEventListener('click', ask); document.addEventListener('keydown', key);
  document.body.append(scrim, node);
  return close;
}
function confirmBox(title, text, okLabel = 'Delete', danger = true) {
  return new Promise(res => {
    let done = false;
    const m = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h3', null, title), h('p', null, text));
    const close = overlay(m, () => { if (!done) res(false); });
    m.append(h('div', { class: 'acts' }, h('button', { class: 'b ghost', onclick: () => close() }, 'Cancel'),
      h('button', { class: 'b ' + (danger ? 'red' : 'pri'), onclick: () => { done = true; res(true); close(); } }, okLabel)));
    m.querySelector('.b.ghost').focus();
  });
}
function promptBox(title, label, value = '', max = 60) {
  return new Promise(res => {
    let done = false;
    const input = h('input', { value, maxlength: String(max) });
    const m = h('form', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h3', null, title), h('label', { class: 'f', style: { marginTop: '16px' } }, h('span', null, label), input));
    const close = overlay(m, () => { if (!done) res(null); });
    m.append(h('div', { class: 'acts' }, h('button', { class: 'b ghost', type: 'button', onclick: () => close() }, 'Cancel'), h('button', { class: 'b pri', type: 'submit' }, 'Save')));
    m.addEventListener('submit', e => { e.preventDefault(); const v = input.value.trim(); if (!v) { input.focus(); return; } done = true; res(v); close(); });
    setTimeout(() => { input.focus(); input.select(); });
  });
}
function selectBox(title, label, options, value) {
  return new Promise(res => {
    let done = false;
    const sel = h('select', null, options.map(o => h('option', { value: o.v, selected: o.v === value }, o.t)));
    const m = h('form', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h3', null, title), h('label', { class: 'f', style: { marginTop: '16px' } }, h('span', null, label), sel));
    const close = overlay(m, () => { if (!done) res(null); });
    m.append(h('div', { class: 'acts' }, h('button', { class: 'b ghost', type: 'button', onclick: () => close() }, 'Cancel'), h('button', { class: 'b pri', type: 'submit' }, 'Move')));
    m.addEventListener('submit', e => { e.preventDefault(); done = true; res(sel.value); close(); });
  });
}
// Create a category (or sub-category) on the spot, e.g. from the item editor. Resolves to the new category or null.
function newCategoryBox(sec, parent = '') {
  return new Promise(res => {
    let done = false;
    const name = h('input', { maxlength: '60', placeholder: 'e.g. Box Culverts' });
    const where = h('select', null, h('option', { value: '' }, '(Top level)'), treeOptions(sec).map(o => h('option', { value: o.v, selected: o.v === parent }, o.t)));
    const err = h('p', { class: 'err' });
    const save = h('button', { class: 'b pri', type: 'submit' }, 'Create');
    const m = h('form', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h3', null, 'New category'),
      h('p', null, 'In ' + SEC_LABEL[sec] + '. Pick a category below to make this a sub-category of it.'),
      h('label', { class: 'f' }, h('span', null, 'Name'), name), h('label', { class: 'f' }, h('span', null, 'Put it inside'), where), err);
    const close = overlay(m, () => { if (!done) res(null); });
    m.append(h('div', { class: 'acts' }, h('button', { class: 'b ghost', type: 'button', onclick: () => close() }, 'Cancel'), save));
    m.addEventListener('submit', async e => {
      e.preventDefault();
      const n = name.value.trim(); if (!n) { name.focus(); return; }
      const p = where.value;
      if (D.categories.some(c => c.section === sec && c.parent === p && c.name.toLowerCase() === n.toLowerCase())) { err.textContent = 'That category already exists there.'; return; }
      save.disabled = true; err.textContent = '';
      const order = Math.max(0, ...D.categories.filter(c => c.section === sec && c.parent === p).map(c => c.order)) + 1;
      const c = normCategory({ id: newId(), name: n, section: sec, parent: p, order });
      try { await api.saveDoc('categories', c.id, catDoc(c)); D.categories.push(c); done = true; toast('Category “' + n + '” created.'); res(c); close(); }
      catch (x) { err.textContent = errMsg(x); save.disabled = false; }
    });
    setTimeout(() => name.focus(), 50);
  });
}

/* ------------------------------------------------------------------ */
/* Fields                                                              */
/* ------------------------------------------------------------------ */
function textF(label, value, { max = 200, area = false, hint = '', type = 'text', ph = '' } = {}) {
  const i = area ? h('textarea', { maxlength: String(max), placeholder: ph }) : h('input', { type, maxlength: String(max), placeholder: ph });
  i.value = value == null ? '' : value;
  return { el: h('label', { class: 'f' }, h('span', null, label), i, hint ? h('small', null, hint) : null), get: () => i.value.trim(), input: i };
}
function rangeF(label, value, { min = 0, max = 100, step = 5, unit = '%', hint = '', left = '', right = '' } = {}) {
  const i = h('input', { type: 'range', min: String(min), max: String(max), step: String(step) }), out = h('b'); i.value = String(value);
  const show = () => { out.textContent = i.value + unit; }; i.addEventListener('input', show); show();
  return { el: h('label', { class: 'f rng' }, h('span', null, label, out), i, h('span', { class: 'ends' }, h('small', null, left), h('small', null, right)), hint ? h('small', null, hint) : null), get: () => Number(i.value), input: i };
}
function toggleF(label, value, hint = '') {
  const i = h('input', { type: 'checkbox', role: 'switch' }); i.checked = !!value;
  return { el: h('label', { class: 'tg' }, h('span', null, label, hint ? h('small', null, hint) : null), i), get: () => i.checked, input: i };
}
// rows of {a, b} with two inputs, or one input when keys.length === 1
function rowsF(label, rows, { keys = ['k', 'v'], ph = ['', ''], max = 8, lens = [40, 80], area = false } = {}) {
  const box = h('div', { class: 'pairs' });
  const add = h('button', { class: 'b ghost sm', type: 'button' }, '+ Add');
  const mk = (r = {}) => {
    const ins = keys.map((k, j) => { const x = h(area && j === keys.length - 1 ? 'textarea' : 'input', { maxlength: String(lens[j] || 80), placeholder: ph[j] || '' }); x.value = r[k] || ''; return x; });
    const row = h('div', { class: 'pr' + (keys.length === 1 ? ' one' : '') }, ins, ib('del', 'Remove', () => { row.remove(); upd(); markDirty(); }, 'red'));
    row._get = () => { const o = {}; keys.forEach((k, j) => { o[k] = ins[j].value.trim(); }); return o; };
    box.append(row);
  };
  const upd = () => { add.disabled = box.children.length >= max; };
  (rows || []).forEach(mk); upd();
  add.addEventListener('click', () => { mk(); upd(); markDirty(); box.lastChild.querySelector('input,textarea').focus(); });
  return { el: h('div', { class: 'f' }, h('span', null, label), box, h('div', null, add)), get: () => [...box.children].map(r => r._get()).filter(o => keys.some(k => o[k])) };
}

// Colours: { h: '#8f4a3e', n: 'Red', a: true }. The website repaints the 3D model with the colour the visitor picks.
const COLOR_IDEAS = [['Red', '#8f4a3e'], ['Charcoal', '#4a494b'], ['Grey', '#96948e'], ['Yellow', '#c9a04a'], ['Cream', '#c4bba6'], ['Green', '#5d7a58'], ['Brown', '#6f5242']];
function colorsF(label, list, hint = '') {
  const box = h('div', { class: 'cols' }), ideas = h('div', { class: 'ideas' });
  const add = h('button', { class: 'b ghost sm', type: 'button' }, '+ Other colour');
  const names = () => [...box.children].map(r => r._get().n.toLowerCase());
  const upd = () => {
    const full = box.children.length >= MAX_COLORS, used = names(); add.disabled = full;
    ideas.replaceChildren(...COLOR_IDEAS.filter(([n]) => !used.includes(n.toLowerCase())).map(([n, c]) => { const b = h('button', { class: 'idea', type: 'button', disabled: full, onclick: () => { mk({ n, h: c, a: true }); upd(); markDirty(); box.dispatchEvent(new Event('change', { bubbles: true })); } }, h('i', { style: { background: c } }), '+ ' + n); return b; }));
  };
  const mk = c => {
    const pick = h('input', { type: 'color', 'aria-label': 'Colour' }); pick.value = c.h;
    const own = h('select', { class: 'own', 'aria-label': '3D model for this colour' }, h('option', { value: '' }, 'Repaint the main 3D model'), c.d ? h('option', { value: c.d }, c.d) : null); own.value = c.d || '';
    models3d().then(l => { const v = own.value; own.replaceChildren(h('option', { value: '' }, 'Repaint the main 3D model'), ...l.map(m => h('option', { value: m.id }, 'Own model: ' + m.name))); own.value = v; });
    const name = h('input', { maxlength: '30', placeholder: 'e.g. Red', 'aria-label': 'Colour name' }); name.value = c.n;
    const av = h('input', { type: 'checkbox', role: 'switch' }); av.checked = c.a;
    const txt = h('span', null, ''); const say = () => { txt.textContent = av.checked ? 'Available' : 'Not available'; row.classList.toggle('off', !av.checked); };
    const row = h('div', { class: 'col' }, pick, name, h('label', { class: 'tg' }, txt, av), ib('del', 'Remove colour', () => { row.remove(); upd(); markDirty(); box.dispatchEvent(new Event('change', { bubbles: true })); }, 'red'), own);
    av.addEventListener('change', say); name.addEventListener('input', upd); row._get = () => ({ h: pick.value, n: name.value.trim(), a: av.checked, d: own.value });
    say(); box.append(row); return name;
  };
  (list || []).forEach(mk); upd();
  add.addEventListener('click', () => { const n = mk({ h: '#808080', n: '', a: true }); upd(); markDirty(); n.focus(); });
  return { el: h('div', { class: 'f' }, h('span', null, label), box, ideas, h('div', null, add), hint ? h('small', null, hint) : null), get: () => normColors([...box.children].map(r => r._get())) };
}

/* ------------------------------------------------------------------ */
/* Images: resize + re-encode in the browser (strips metadata and any  */
/* hidden payload), thumbnail kept in the doc, full image in /media.   */
/* ------------------------------------------------------------------ */
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
async function decode(file) {
  if (!OK_TYPES.includes(file.type)) throw new Error('Use a JPG, PNG or WEBP photo.');
  if (file.size > 25 * 1024 * 1024) throw new Error('That photo is too big (max 25 MB).');
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) {
    return await new Promise((res, rej) => { const u = URL.createObjectURL(file); const im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Could not read that photo.')); }; im.src = u; });
  }
}
function encode(src, maxSide, limit) {
  const w0 = src.width, h0 = src.height;
  let k = Math.min(1, maxSide / Math.max(w0, h0));
  for (let tries = 0; tries < 6; tries++) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
    for (let q = 0.86; q >= 0.5; q -= 0.08) {
      let u = c.toDataURL('image/webp', q);
      if (!u.startsWith('data:image/webp')) { // browser without WEBP encoding: JPEG on white
        const c2 = document.createElement('canvas'); c2.width = c.width; c2.height = c.height; const y = c2.getContext('2d');
        y.fillStyle = '#fff'; y.fillRect(0, 0, c2.width, c2.height); y.drawImage(c, 0, 0); u = c2.toDataURL('image/jpeg', q);
      }
      if (u.length <= limit) return u;
    }
    k *= 0.75;
  }
  throw new Error('Could not make this photo small enough.');
}
// Cut-out product shots (transparent or plain white background) are shown "contain" instead of "cover".
function isCutout(src) {
  const c = document.createElement('canvas'); c.width = 24; c.height = 24; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0, 24, 24); const d = x.getImageData(0, 0, 24, 24).data;
  const px = (i, j) => { const o = (j * 24 + i) * 4; return [d[o], d[o + 1], d[o + 2], d[o + 3]]; };
  const corners = [px(0, 0), px(23, 0), px(0, 23), px(23, 23)];
  return corners.every(p => p[3] < 250) || corners.every(p => p[0] > 238 && p[1] > 238 && p[2] > 238);
}
async function processImage(file, side = 1600, limit = 880000) {
  const bmp = await decode(file);
  return { t: encode(bmp, 520, 48000), full: encode(bmp, side, limit), m: '', c: isCutout(bmp), label: '', src: file };
}
// 3D models published with the site (assets/models/index.json)
let modelsP = null; const models3d = () => modelsP = modelsP || fetch('assets/models/index.json', { cache: 'no-cache' }).then(r => r.json()).then(l => l.filter(m => m && ID_RE.test(m.id)).map(m => ({ id: m.id, name: str(m.name, 80) || m.id }))).catch(() => []);
function imagesF(label, list, { max = 8, labels = false, hint = '', single = false, ai = false, models = false, size = [], best = '' } = {}) {
  let arr = (list || []).filter(o => o && (o.t || o.m)).map(o => ({ ...o }));
  const box = h('div', { class: 'imgs' + (single ? ' round' : '') });
  const file = h('input', { type: 'file', accept: OK_TYPES.join(','), multiple: !single, hidden: true });
  // 3D models live in assets/models (listed in index.json). Picking one puts it first, in place of the main photo.
  const sel3d = models ? h('select', { 'aria-label': '3D model' }, h('option', { value: '' }, 'No 3D model (photo only)')) : null;
  const current3d = () => arr.map(model3d).find(Boolean) || '';
  if (sel3d) {
    const fill = list => { sel3d.replaceChildren(h('option', { value: '' }, 'No 3D model (photo only)'), ...list.map(m => h('option', { value: m.id }, m.name))); sel3d.value = current3d(); };
    const had = current3d(); if (had) fill([{ id: had, name: had }]);
    models3d().then(l => { if (l.length) fill(l); });
    sel3d.addEventListener('change', () => { arr = arr.filter(o => !model3d(o)); if (sel3d.value) { arr.unshift(modelPic(sel3d.value)); arr = arr.slice(0, max); } draw(); markDirty(); });
  }
  const draw = () => {
    box.replaceChildren(); if (sel3d) sel3d.value = current3d();
    arr.forEach((o, i) => {
      const im = h('img', { alt: '' }); im.src = safeImg(o.t) || 'assets/img/mark.svg'; if (/^data:/.test(o.t) && !o.c) im.className = 'photo';
      if (!o.t && o.m) getMedia(o.m).then(u => { if (u) { im.src = u; if (!o.c) im.className = 'photo'; } });
      const t = h('div', { class: 'ti' }, im, h('button', { class: 'x', type: 'button', 'aria-label': 'Remove photo', onclick: () => { arr.splice(i, 1); draw(); markDirty(); } }, '×'));
      if (canCrop(o)) t.append(h('button', { class: 'cropb', type: 'button', title: 'Crop photo', 'aria-label': 'Crop photo', onclick: async () => {
        try { const nu = await cropPhoto(o, size, best), at = arr.indexOf(o); if (!nu || at < 0) return; nu.label = o.label || ''; arr[at] = nu; draw(); markDirty(); box.dispatchEvent(new Event('change', { bubbles: true })); toast('Photo cropped. Press Save to keep it.'); }
        catch (e) { toast(e.message || 'Could not crop that photo.', true); }
      } }, svg('crop')));
      if (!single && i === 0) t.append(h('span', { class: 'first' }, model3d(o) ? '3D' : 'Main'));
      if (ai && (/^data:/.test(o.t) || o.m)) t.append(h('button', { class: 'aib', type: 'button', title: 'Make an AI studio image', 'aria-label': 'Make an AI studio image', onclick: () => studioFor(o, nu => { arr[i] = nu; draw(); markDirty(); }) }, '✦ AI'));
      if (labels) { const li = h('input', { value: o.label || '', placeholder: 'Label', maxlength: '80' }); li.addEventListener('input', () => { o.label = li.value; }); t.append(li); }
      else if (!single && arr.length > 1) t.append(h('div', { class: 'mv' },
        i > 0 ? h('button', { type: 'button', 'aria-label': 'Move left', onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; draw(); markDirty(); } }, '‹') : null,
        i < arr.length - 1 ? h('button', { type: 'button', 'aria-label': 'Move right', onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; draw(); markDirty(); } }, '›') : null));
      box.append(t);
    });
    if (arr.length < max) box.append(h('button', { class: 'add', type: 'button', onclick: () => file.click() }, h('span', null, h('b', null, '+'), single && arr.length ? 'Replace' : 'Add photo')));
  };
  file.addEventListener('change', async () => {
    const files = [...file.files].slice(0, max - arr.length || 1); file.value = '';
    if (!files.length) return;
    box.classList.add('busy');
    for (const f of files) {
      try { const o = await processImage(f, ...size); if (single) arr = [o]; else if (arr.length < max) arr.push(o); }
      catch (e) { toast(e.message || 'Could not use that photo.', true); }
    }
    box.classList.remove('busy'); draw(); markDirty();
  });
  draw();
  return { el: h('div', { class: 'f' }, h('span', null, label), box, file, hint ? h('small', null, hint) : null, sel3d ? h('div', { class: 'pick3d' }, h('span', null, '3D model'), sel3d, h('small', null, 'Shown on the website in place of the main photo. Visitors can turn it.')) : null), get: () => arr };
}
// Upload pending full images, return clean list + ids added (for rollback).
async function commitImages(arr) {
  const added = [], out = [], fin = [];
  try {
    for (const o of arr) {
      let m = o.m;
      if (o.full) { m = await api.addMedia(o.full); added.push(m); fin.push([o, m]); }
      out.push({ t: safeImg(o.t), m: ID_RE.test(m || '') ? m : '', c: o.c === true, label: str(o.label, 80) });
    }
  } catch (e) { await dropMedia(added); throw e; }
  // done(): only after the whole save worked, so a failed save can be tried again with the same photos
  return { list: out, added, done() { fin.forEach(([o, m]) => { o.m = m; delete o.full; }); } };
}
const mediaIds = list => unpackImgs((list || []).filter(Boolean)).map(o => o.m).filter(m => m && ID_RE.test(m));
async function dropMedia(ids) { for (const id of ids) { try { await api.removeMedia(id); } catch (e) { /* leftover media is harmless */ } } }

/* ------------------------------------------------------------------ */
/* Crop: cut a photo with a frame that is dragged with mouse or finger */
/* ------------------------------------------------------------------ */
const canCrop = o => !!o && !model3d(o) && (!!o.m || !!o.full || /^data:/.test(o.t || '') || /^assets\/.+\.(webp|png|jpe?g)$/.test(o.t || ''));
const SHAPES = [['Free', 0], ['Square', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16]];
// load(): gives the picture (a File, or an address). Resolves to a canvas with the cut picture, or null when cancelled.
function cropBox(load, best = '') {
  return new Promise(res => {
    let base = null, k = 1, r = { x: 0, y: 0, w: 1, h: 1 }, ratio = 0, done = false, alive = true;
    const pic = h('div', { class: 'cpic' }), frame = h('div', { class: 'cframe', tabindex: '0', role: 'group', 'aria-label': 'Crop frame. Arrow keys move it, Shift and arrow keys change its size.' }, ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(d => h('i', { class: 'ch ' + d, 'data-d': d })));
    const stage = h('div', { class: 'cstage' }, h('div', { class: 'spinner' })), info = h('p', { class: 'cinfo', 'aria-live': 'polite' }, 'Opening the photo…');
    const chips = SHAPES.map(([n, v]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!v), onclick: () => shape(v) }, n, n === best ? h('small', null, 'Best here') : null));
    const turn = h('button', { class: 'chip', type: 'button', onclick: () => rotate() }, svg('turn'), 'Turn'), whole = h('button', { class: 'chip', type: 'button', onclick: () => { shape(0); } }, 'Whole photo');
    const use = h('button', { class: 'b pri', type: 'button', disabled: true }, 'Crop'), bar = h('div', { class: 'cbar' }, chips, h('span', { class: 'sp' }), turn, whole);
    const m = h('div', { class: 'modal crop', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Crop photo' }, h('h3', null, 'Crop photo'), stage, bar, info,
      h('div', { class: 'acts' }, h('button', { class: 'b ghost', type: 'button', onclick: () => close() }, 'Cancel'), use));
    const fit = () => { if (base) layout(); };
    const close = overlay(m, () => { alive = false; removeEventListener('resize', fit); if (!done) res(null); });
    addEventListener('resize', fit);
    const clamp = (v, a, b) => Math.min(Math.max(v, a), Math.max(a, b));
    const least = () => Math.min(44 / k, base.width / 2, base.height / 2);
    function put() {
      frame.style.left = r.x * k + 'px'; frame.style.top = r.y * k + 'px'; frame.style.width = r.w * k + 'px'; frame.style.height = r.h * k + 'px';
      const w = Math.round(r.w), hh = Math.round(r.h), small = Math.max(w, hh) < 700;
      info.textContent = `${w} × ${hh}` + (small ? '. This piece is small and may look soft on the website.' : '. Drag the frame to move it, drag its edges to change the size.'); info.classList.toggle('warn', small);
    }
    function layout() {
      const box = stage.clientWidth, high = Math.max(180, Math.min(innerHeight * .56, 560));
      k = Math.min(box / base.width, high / base.height, 1.6);
      pic.style.width = base.width * k + 'px'; pic.style.height = base.height * k + 'px'; put();
    }
    function shape(v) {
      if (!base) return;
      ratio = v; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(SHAPES[i][1] === v)));
      const W = base.width, H = base.height, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      if (!v) r = { x: 0, y: 0, w: W, h: H };
      else { const w = Math.min(W, H * v), hh = w / v; r = { x: clamp(cx - w / 2, 0, W - w), y: clamp(cy - hh / 2, 0, H - hh), w, h: hh }; }
      put();
    }
    function rotate() {
      if (!base) return;
      const c = document.createElement('canvas'); c.width = base.height; c.height = base.width; const x = c.getContext('2d');
      x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(base, 0, 0);
      base = c; pic.replaceChildren(base, frame); r = { x: 0, y: 0, w: c.width, h: c.height }; layout(); shape(ratio);
    }
    // s: the frame when the drag began; d: which edge or corner; dx, dy: how far, in picture pixels
    function drag(s, d, dx, dy) {
      const W = base.width, H = base.height, min = least();
      if (!d) { r = { ...s, x: clamp(s.x + dx, 0, W - s.w), y: clamp(s.y + dy, 0, H - s.h) }; return put(); }
      const e = d.includes('e'), w = d.includes('w'), n = d.includes('n'), so = d.includes('s');
      let x1 = s.x, y1 = s.y, x2 = s.x + s.w, y2 = s.y + s.h;
      if (e) x2 = clamp(x2 + dx, x1 + min, W); if (w) x1 = clamp(x1 + dx, 0, x2 - min);
      if (so) y2 = clamp(y2 + dy, y1 + min, H); if (n) y1 = clamp(y1 + dy, 0, y2 - min);
      if (!ratio) { r = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }; return put(); }
      // a fixed shape: the opposite corner (or the middle of the opposite edge) stays where it is
      const cx = s.x + s.w / 2, cy = s.y + s.h / 2, side = e || w, up = n || so;
      const room = Math.min(side ? (e ? W - s.x : s.x + s.w) : 2 * Math.min(cx, W - cx), (up ? (so ? H - s.y : s.y + s.h) : 2 * Math.min(cy, H - cy)) * ratio);
      let nw = side && up ? Math.max(x2 - x1, (y2 - y1) * ratio) : side ? x2 - x1 : (y2 - y1) * ratio;
      nw = clamp(nw, Math.min(Math.max(min, min * ratio), room), room); const nh = nw / ratio;
      r = { w: nw, h: nh, x: side ? (e ? s.x : s.x + s.w - nw) : cx - nw / 2, y: up ? (so ? s.y : s.y + s.h - nh) : cy - nh / 2 }; put();
    }
    let hold = null;
    frame.addEventListener('pointerdown', e => { if (e.button || hold || !base) return; e.preventDefault(); frame.focus({ preventScroll: true }); hold = { id: e.pointerId, x: e.clientX, y: e.clientY, r: { ...r }, d: e.target.dataset.d || '' }; try { frame.setPointerCapture(e.pointerId); } catch (x) { /* finger already up */ } frame.classList.add('on'); });
    frame.addEventListener('pointermove', e => { if (hold && e.pointerId === hold.id) drag(hold.r, hold.d, (e.clientX - hold.x) / k, (e.clientY - hold.y) / k); });
    const drop = e => { if (hold && e.pointerId === hold.id) { hold = null; frame.classList.remove('on'); } }; ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => frame.addEventListener(t, drop));
    frame.addEventListener('keydown', e => {
      const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!a || !base) return;
      e.preventDefault(); const n = 8 / k; drag({ ...r }, e.shiftKey ? (a[0] ? 'e' : 's') : '', a[0] * n, a[1] * n);
    });
    use.addEventListener('click', () => {
      const x = Math.round(r.x), y = Math.round(r.y), w = Math.max(1, Math.min(base.width - x, Math.round(r.w))), hh = Math.max(1, Math.min(base.height - y, Math.round(r.h)));
      const c = document.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d').drawImage(base, x, y, w, hh, 0, 0, w, hh);
      done = true; res(c); close();
    });
    (async () => {
      try {
        const s = await load(); if (!s) throw new Error('This photo could not be opened. Upload it again.');
        const im = typeof s === 'string' ? await loadImg(s).catch(() => { throw new Error('This photo could not be opened. Upload it again.'); }) : await decode(s);
        if (!alive) return;
        // phones cannot work with very large canvases
        const q = Math.min(1, 3600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * q)); c.height = Math.max(1, Math.round(im.height * q));
        const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
        base = c; pic.append(base, frame); stage.replaceChildren(pic); r = { x: 0, y: 0, w: c.width, h: c.height }; use.disabled = false; layout(); frame.focus({ preventScroll: true });
      } catch (e) { if (alive) { stage.replaceChildren(h('span', { class: 'aifail' }, '—')); info.textContent = e.message || 'This photo could not be opened.'; info.classList.add('warn'); } }
    })();
  });
}
// The best picture we still have of a photo. While the page is open that is the original, so cropping again can also bring parts back.
const bestSrc = async o => o.src || o.full || (o.m ? await getMedia(o.m) : '') || safeImg(o.t);
async function cropPhoto(o, size, best) {
  let src = null; const c = await cropBox(async () => { src = await bestSrc(o); return src; }, best); if (!c) return null;
  return { t: encode(c, 520, 48000), full: encode(c, size[0] || 1600, size[1] || 880000), m: '', c: o.c === true, label: o.label || '', src };
}

/* ------------------------------------------------------------------ */
/* AI studio image                                                     */
/* ------------------------------------------------------------------ */
let aiCfg = null;
async function getAiCfg() {
  if (aiCfg) return aiCfg;
  const me = user;
  try { const d = await api.getPrivate('ai'); aiCfg = d && KEY_RE.test(d.key || '') ? { key: d.key, model: MODEL_RE.test(d.model || '') ? d.model : DEFAULT_MODEL } : null; }
  catch (e) { aiCfg = null; }
  if (user !== me) aiCfg = null;   // signed out while waiting
  return aiCfg;
}
function loadImg(src) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Could not read the AI image.')); im.src = src; }); }
async function studioFor(o, onUse) {
  const cfg = await getAiCfg();
  if (!cfg) { toast('Add your Google AI Studio API key first: Account › AI images.', true); return; }
  let src = o.full || '';
  if (!src && o.m) src = await getMedia(o.m);
  if (!src && /^data:/.test(o.t)) src = o.t;
  if (!src) { toast('This photo cannot be used with AI. Upload a real photo first.', true); return; }
  const orig = h('img', { alt: 'Your photo' }); orig.src = src;
  const out = h('div', { class: 'aiout' }, h('div', { class: 'spinner' }));
  const status = h('p', { class: 'aistat' }, 'Making the studio image… this can take 10–30 seconds.');
  const extra = h('input', { maxlength: '300', placeholder: 'Optional extra instruction, e.g. “keep the label text exactly”' });
  const useBtn = h('button', { class: 'b pri', disabled: true }, 'Use AI image');
  const again = h('button', { class: 'b ghost', disabled: true }, 'Try again');
  const m = h('div', { class: 'modal aimodal', role: 'dialog', 'aria-modal': 'true' },
    h('h3', null, 'AI studio image'),
    h('p', { class: 'aiwarn' }, 'Check carefully before using it: shape, size, colour, holes, edges and any printed text must match the real product exactly. AI can make small mistakes.'),
    h('div', { class: 'aicmp' }, h('figure', null, orig, h('figcaption', null, 'Your photo')), h('figure', null, out, h('figcaption', null, 'AI studio image'))),
    status, h('label', { class: 'f', style: { marginTop: '6px' } }, extra),
    h('div', { class: 'acts' }, h('button', { class: 'b ghost', onclick: () => close() }, 'Cancel'), again, useBtn));
  let result = '', alive = true;
  const close = overlay(m, () => { alive = false; });
  const run = async () => {
    useBtn.disabled = true; again.disabled = true; result = '';
    out.replaceChildren(h('div', { class: 'spinner' })); status.textContent = 'Making the studio image… this can take 10–30 seconds.'; status.classList.remove('bad');
    try {
      const r = await makeStudioImage(cfg, src, extra.value.trim());
      if (!alive) return;
      const im = await loadImg(r);
      result = r; out.replaceChildren(im); status.textContent = 'Compare both pictures. Use it only if the product looks exactly the same.';
      useBtn.disabled = false;
    } catch (e) { if (!alive) return; out.replaceChildren(h('span', { class: 'aifail' }, '—')); status.textContent = e.message || 'The AI request failed.'; status.classList.add('bad'); }
    again.disabled = false;
  };
  again.addEventListener('click', run);
  useBtn.addEventListener('click', async () => {
    try {
      const im = await loadImg(result);
      onUse({ t: encode(im, 520, 48000), full: encode(im, 1600, 880000), m: '', c: true, label: o.label || '' });
      close(); toast('AI studio image added. Press Save to keep it.');
    } catch (e) { toast(e.message || 'Could not use that image.', true); }
  });
  run();
}

/* ------------------------------------------------------------------ */
/* Dirty tracking                                                      */
/* ------------------------------------------------------------------ */
let saveBar = null;
function markDirty() { dirty = true; if (saveBar) saveBar.classList.remove('clean'); }
function markClean() { dirty = false; if (saveBar) saveBar.classList.add('clean'); }
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ------------------------------------------------------------------ */
/* Boot / auth                                                         */
/* ------------------------------------------------------------------ */
// Goes by the clock and is remembered for this tab, so it also counts after the computer was asleep, and after a reload or a reopened tab.
const IDLE = 30 * 60 * 1000, SEEN = 'kawya-admin-seen'; let leaving = false, wrote = 0;
let lastSeen = (() => { try { return Number(sessionStorage.getItem(SEEN)) || 0; } catch (e) { return 0; } })();
function seen(force) { lastSeen = Date.now(); if (force || lastSeen - wrote > 5000) { wrote = lastSeen; try { sessionStorage.setItem(SEEN, String(lastSeen)); } catch (e) { /* private mode */ } } }
const tooLong = () => Date.now() - lastSeen >= IDLE;
const armIdle = () => { if (tooLong()) checkIdle(); else seen(); };
async function checkIdle() {
  if (!user || leaving || !tooLong()) return;
  leaving = true; markClean();
  try { await api.signOut(); toast('Signed out after 30 minutes without activity.'); } finally { leaving = false; }
}
setInterval(checkIdle, 20000); ['focus', 'pageshow'].forEach(ev => addEventListener(ev, checkIdle)); document.addEventListener('visibilitychange', checkIdle);
['pointerdown', 'keydown', 'scroll'].forEach(ev => addEventListener(ev, () => { if (user) armIdle(); }, { passive: true }));

let signingIn = false;
async function boot() {
  if (MODE === 'static') return setupScreen();
  try { api = await adminApi(); }
  catch (e) { app.className = 'login'; app.replaceChildren(h('div', { class: 'card' }, h('h1', null, 'Could not connect'), h('p', null, 'Check your internet connection and reload the page.'))); return; }
  api.onUser(async u => {
    if (u && !signingIn && tooLong()) { api.signOut(); return; }   // an old sign-in from a reopened tab
    user = u; signingIn = false;
    if (!u) { D = null; aiCfg = null; markClean(); [...document.body.children].forEach(e => { if (!['app', 'toasts'].includes(e.id) && e.tagName !== 'NOSCRIPT' && e.tagName !== 'SCRIPT') e.remove(); }); loginScreen(); return; }
    seen(true);
    app.className = 'boot'; app.replaceChildren(h('div', { class: 'spinner' }));
    try { const all = await api.loadAll(); if (user !== u) return; D = all; }
    catch (e) {
      if (user !== u) return;
      app.className = 'login';
      app.replaceChildren(h('div', { class: 'card' }, h('h1', null, 'No access'), h('p', null, errMsg(e)), h('button', { class: 'b pri full', onclick: () => api.signOut() }, 'Sign out')));
      return;
    }
    shell();
  });
}
function setupScreen() {
  app.className = 'login';
  app.replaceChildren(h('div', { class: 'card', style: { width: 'min(560px,100%)' } },
    h('div', { class: 'logo' }, h('img', { src: 'assets/img/mark.svg', alt: '' })),
    h('h1', null, 'Admin is not set up yet'), h('p', null, 'Connect a free Firebase project once, then the owner can sign in here. Full steps are in README.md.'),
    h('ol', { class: 'steps' },
      h('li', null, 'Create a Firebase project and a Firestore database.'),
      h('li', null, 'Turn on Email/Password sign-in and add the owner account.'),
      h('li', null, 'Paste the owner UID into ', h('code', null, 'firestore.rules'), ' and publish the rules.'),
      h('li', null, 'Paste the web config into ', h('code', null, 'js/firebase-config.js'), ' and upload the site again.'))));
}
function loginScreen() {
  app.className = 'login';
  const email = h('input', { type: 'email', autocomplete: 'username', required: true, maxlength: '120' });
  const pass = h('input', { type: 'password', autocomplete: 'current-password', required: true, maxlength: '128' });
  const err = h('p', { class: 'err', 'aria-live': 'polite' });
  const btn = h('button', { class: 'b pri full', type: 'submit' }, 'Sign in');
  const form = h('form', { class: 'card' },
    h('div', { class: 'logo' }, h('img', { src: 'assets/img/mark.svg', alt: '' })),
    h('h1', null, 'Kawya Group admin'), h('p', null, 'Sign in to edit the website.'),
    h('label', { class: 'f' }, h('span', null, 'Email'), email), h('label', { class: 'f' }, h('span', null, 'Password'), pass), err, btn,
    api.mode === 'firebase' ? h('button', { class: 'b ghost full', type: 'button', style: { marginTop: '10px' }, onclick: async () => {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) { err.textContent = 'Type your email first, then press this again.'; return; }
      try { await api.resetPassword(email.value.trim()); } catch (e) { /* same message either way */ }
      err.textContent = 'If that email has an account, a reset link is on its way.';
    } }, 'Forgot password') : null,
    api.mode === 'demo' ? h('div', { class: 'note' }, h('b', null, 'Test mode on this computer. '), 'Firebase is not connected, so changes are saved only in this browser. Sign in with ', h('b', null, 'demo@local'), ' / ', h('b', null, 'demo1234'), '.') : null);
  let fails = 0, lockUntil = 0;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (Date.now() < lockUntil) { err.textContent = 'Too many tries. Wait a moment and try again.'; return; }
    btn.disabled = true; err.textContent = '';
    try { signingIn = true; await api.signIn(email.value.trim(), pass.value); pass.value = ''; }
    catch (x) {
      signingIn = false;
      fails++; if (fails >= 5) { lockUntil = Date.now() + 60000 * Math.min(10, fails - 4); }
      const c = String(x && (x.code || x.message));
      err.textContent = /too-many-requests/.test(c) ? 'Too many tries. Wait a few minutes and try again.' : /network/.test(c) ? 'No internet connection.' : 'Email or password is wrong.';
    }
    btn.disabled = false;
  });
  app.replaceChildren(form);
  email.focus();
}

/* ------------------------------------------------------------------ */
/* Shell                                                               */
/* ------------------------------------------------------------------ */
const NAV = [['overview', 'Overview'], ['items', 'Products & vehicles'], ['categories', 'Categories'], ['home', 'Home page'], ['about', 'About us'], ['transport', 'Transport page'], ['rescue', 'Breakdown service'], ['gallery', 'Gallery'], ['contact', 'Contact details'], ['account', 'Account']];
const PAGES = { overview: pOverview, items: pItems, categories: pCategories, home: pHome, about: pAbout, transport: pTransport, rescue: pRescue, gallery: pGallery, contact: pContact, account: pAccount };
let mainEl = null;
function shell() {
  app.className = 'shell';
  const bar = h('div', { class: 'bar' }, h('div', { class: 'mark' }, h('img', { src: 'assets/img/mark.svg', alt: 'Kawya' })));
  NAV.forEach(([k, label]) => bar.append(h('button', { class: 'nb' + (k === view ? ' on' : ''), 'data-k': k, 'aria-label': label, onclick: () => go(k) }, svg(k), h('span', { class: 'tip' }, label))));
  bar.append(h('span', { class: 'sp' }), h('button', { class: 'nb', 'aria-label': 'Sign out', onclick: async () => { if (dirty && !(await confirmBox('Leave without saving?', 'Your changes on this page are not saved yet.', 'Leave'))) return; markClean(); api.signOut(); } }, svg('out'), h('span', { class: 'tip' }, 'Sign out')));
  mainEl = h('main', { class: 'main' });
  app.replaceChildren(h('nav', { class: 'rail', 'aria-label': 'Admin sections' }, bar), mainEl);
  render();
}
async function go(k) {
  if (k === view) return;
  if (dirty && !(await confirmBox('Leave without saving?', 'Your changes on this page are not saved yet.', 'Leave'))) return;
  markClean(); view = k;
  app.querySelectorAll('.rail .nb[data-k]').forEach(b => b.classList.toggle('on', b.dataset.k === view));
  render();
}
function render() {
  saveBar = null; markClean();
  mainEl.replaceChildren();
  if (api.mode === 'demo') mainEl.append(h('div', { class: 'demo' }, 'Test mode: Firebase is not connected, so changes are saved in this browser only. Open the website on this same computer to see them.'));
  PAGES[view]();
  window.scrollTo({ top: 0 });
}
function top(title, sub, ...acts) {
  mainEl.append(h('div', { class: 'top' }, h('div', null, h('h1', null, title), sub ? h('p', null, sub) : null), h('div', { class: 'acts' }, acts)));
}
const viewSite = (hash = '') => h('a', { class: 'b ghost-l', href: 'index.html' + hash, target: '_blank', rel: 'noopener' }, svg('ext'), 'View site');
const wd = (title, kids, cls = '', d = 0) => { const w = h('section', { class: 'wd ' + cls }, title ? h('h2', null, title) : null, kids); if (d) w.style.setProperty('--d', d + 's'); return w; };

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */
function pOverview() {
  top('Overview', 'Signed in as ' + (user && user.email), viewSite());
  const g = h('div', { class: 'grid' });
  const noCatalog = !D.items.length && !D.categories.length;
  if (D._empty || noCatalog) {
    g.append(wd(D._empty ? 'Publish the starting content' : 'Add the sample products', [h('p', { class: 'sub', style: { margin: '0 0 16px' } }, D._empty
      ? 'Your database is empty, so the website is showing the built-in sample content. Publish it once to start editing it here.'
      : 'There are no products or categories yet. Add the sample categories and products as a starting point, then edit or delete them. Your saved pages are not changed.'),
      h('button', { class: 'b pri', onclick: async e => {
        e.target.disabled = true;
        try { await publishDefaults(!D._empty); D = await api.loadAll(); toast('Sample products added.'); render(); }
        catch (x) { toast(errMsg(x), true); e.target.disabled = false; }
      } }, D._empty ? 'Publish starting content' : 'Add sample products')], 'wide'));
  }
  const stat = (icon, n, label, k, d) => { const w = wd('', h('button', { class: 'stat', style: { width: '100%', textAlign: 'left' }, onclick: () => go(k) }, h('span', { class: 'dot' }, svg(icon)), h('div', null, h('b', null, String(n)), h('span', null, label))), '', d); return w; };
  g.append(
    stat('items', D.items.filter(i => i.section === 'concrete').length, 'Concrete items', 'items', 0),
    stat('transport', D.items.filter(i => i.section === 'transport').length, 'Vehicles', 'items', .04),
    stat('home', D.items.filter(i => i.section === 'hardware').length, 'Hardware items', 'items', .08),
    stat('categories', D.categories.length, 'Categories', 'categories', .12),
  );
  // 3D models that no product uses yet: add them all as products in one go
  const box3d = h('div', { hidden: true }); g.append(box3d);
  models3d().then(list => {
    const used = new Set(D.items.flatMap(i => i.images.map(model3d).concat(i.colors.map(c => c.d)))); const fresh = list.filter(m => !used.has(m.id)); if (!fresh.length) return;
    box3d.replaceWith(wd('New 3D models', [h('p', { class: 'sub', style: { margin: '0 0 16px' } }, fresh.length + ' 3D model' + (fresh.length > 1 ? 's are' : ' is') + ' not used by any product yet: ' + fresh.slice(0, 4).map(m => m.name).join(', ') + (fresh.length > 4 ? '…' : '') + '. Add them as concrete items, then set the category and description of each one.'),
      h('button', { class: 'b pri', onclick: async e => {
        e.target.disabled = true;
        try {
          let order = Math.max(0, ...D.items.filter(i => i.section === 'concrete').map(i => i.order));
          const add = fresh.map(m => ({ id: newId(), doc: itemDoc({ name: m.name, section: 'concrete', category: '', summary: '', description: '', specs: [], sls: false, badge: '', images: [modelPic(m.id)], visible: true, featured: false, hire: false, order: ++order }) }));
          for (let i = 0; i < add.length; i += 20) await api.batch(add.slice(i, i + 20).map(x => ({ col: 'items', id: x.id, data: x.doc })));
          D.items = D.items.concat(add.map(x => normItem({ ...x.doc, id: x.id }))); toast(add.length + ' products added.'); render();
        } catch (x) { toast(errMsg(x), true); e.target.disabled = false; }
      } }, 'Add ' + fresh.length + ' product' + (fresh.length > 1 ? 's' : ''))], 'wide'));
  });
  const tidy = h('div', { hidden: true }); g.append(tidy);
  fetch('assets/models/plan.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(plan => { const t = plan && tidyPlan(plan); if (!t || !(t.items.length || t.cats.length)) return;
    tidy.replaceWith(wd('Tidy up products', [h('p', { class: 'sub', style: { margin: '0 0 16px' } }, `${t.cats.length} new categories, ${t.items.length} products to update. ${t.gone ? t.gone + ' products that are only another colour of the same design are hidden from the website, and their colours are added to the main product. ' : ''}${t.back ? t.back + ' products with a different texture are shown as their own products again.' : ''}`),
      h('button', { class: 'b pri', onclick: async e => {
        e.target.disabled = true;
        try {
          const ops = t.cats.map(c => ({ col: 'categories', id: c.id, data: catDoc(c) })).concat(t.items.map(i => ({ col: 'items', id: i.id, data: itemDoc(i) })));
          for (let i = 0; i < ops.length; i += 20) await api.batch(ops.slice(i, i + 20));
          D = await api.loadAll(); toast('Products are tidy now.'); render();
        } catch (x) { toast(errMsg(x), true); e.target.disabled = false; }
      } }, 'Tidy up')], 'wide')); }).catch(() => {});
  const hidden = D.items.filter(i => !i.visible).length;
  g.append(wd('Quick actions', h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
    h('button', { class: 'b pri', onclick: () => { view = 'items'; shell(); setTimeout(() => editItem(null, 'concrete')); } }, '+ Add product'),
    h('button', { class: 'b ghost', onclick: () => { view = 'items'; shell(); setTimeout(() => editItem(null, 'transport')); } }, '+ Add vehicle'),
    h('button', { class: 'b ghost', onclick: () => go('contact') }, 'Change phone numbers'),
    h('button', { class: 'b ghost', onclick: () => go('about') }, 'Change owner photo')), 'wide', .16));
  if (hidden) g.append(wd('Hidden items', h('p', { class: 'sub', style: { margin: 0 } }, `${hidden} item${hidden > 1 ? 's are' : ' is'} hidden from the website.`), '', .2));
  mainEl.append(g);
}
// plan.json: { cats: [{ id, name, parent, order }], items: { MODEL: { name, cat, colors, join: [MODEL…] } } }. Only fills what the owner has not set himself.
function tidyPlan(plan) {
  const has = n => D.categories.find(c => c.section === 'concrete' && c.name.toLowerCase() === n.toLowerCase()), map = {}, cats = [];
  for (const c of plan.cats) { const old = D.categories.find(x => x.id === c.id) || has(c.name); if (old) map[c.id] = old.id; else { map[c.id] = c.id; cats.push({ id: c.id, name: c.name, section: 'concrete', parent: map[c.parent] || '', order: c.order }); } }
  const byModel = (m, any) => D.items.filter(i => (any || i.visible) && i.images[0] && model3d(i.images[0]) === m), out = []; let gone = 0, back = 0;
  const splitNow = new Set();   // another texture is another product: these were wrongly kept as a colour, and get their own place again
  for (const [m, p] of Object.entries(plan.items)) { const it = byModel(m)[0]; if (it) (p.split || []).forEach(d => { if (it.colors.some(c => c.d === d)) splitNow.add(d); }); }
  for (const [m, p] of Object.entries(plan.items)) {
    const it = byModel(m)[0] || (splitNow.has(m) ? byModel(m, true)[0] : null); if (!it) continue;
    const n = { ...it, category: it.category || map[p.cat] || '' };
    if (!it.visible) { n.visible = true; back++; }
    if (p.colors) {
      if ([].concat(p.was || []).includes(it.name)) n.name = p.name;
      const mine = it.colors.filter(c => !(p.split || []).includes(c.d)).map(c => (p.plain && c.d ? { ...c, d: '' } : c));
      if (!mine.length) n.colors = normColors(p.colors);
      else { n.colors = mine.map(c => ({ ...c })); normColors(p.colors).filter(c => c.d || (p.plain && it.colors.some(x => (p.split || []).includes(x.d)))).forEach(c => { const o = n.colors.find(x => x.n.toLowerCase() === c.n.toLowerCase() || (c.d && x.d === c.d)); if (o) o.d = o.d || c.d; else n.colors.push(c); }); n.colors = normColors(n.colors); }
    }
    if (JSON.stringify(itemDoc(n)) !== JSON.stringify(itemDoc(it))) out.push(n);
    for (const j of p.join || []) { const d = byModel(j)[0]; if (d && d.id !== it.id && (n.colors || []).some(c => c.d === j || p.plain)) { out.push({ ...d, category: d.category || map[p.cat] || '', visible: false }); gone++; } }
  }
  return { cats, items: out, gone, back };
}
async function publishDefaults(catalogOnly = false) {
  const ops = [];
  for (const c of DEFAULTS.categories) { const { id, ...rest } = normCategory(c); ops.push({ col: 'categories', id, data: rest }); }
  for (const i of DEFAULTS.items) { ops.push({ col: 'items', id: i.id, data: itemDoc(i) }); }
  await api.batch(ops);
  if (catalogOnly) return;
  await api.saveSite('settings', normSettings(DEFAULTS.settings));
  await api.saveSite('home', siteDoc('home', normHome(DEFAULTS.home)));
  await api.saveSite('about', siteDoc('about', normAbout(DEFAULTS.about)));
  await api.saveSite('transport', normTransport(DEFAULTS.transport));
}
const cleanImg = o => ({ t: safeImg(o.t), m: ID_RE.test(o.m || '') ? o.m : '', c: o.c === true, label: str(o.label, 80) });
function siteDoc(name, o) {
  if (name === 'home') return { ...o, gallery: packImgs(o.gallery.map(cleanImg)) };
  if (name === 'about') return { ...o, storyImage: cleanImg(o.storyImage), bossPhoto: cleanImg(o.bossPhoto), certs: packImgs(o.certs.map(cleanImg)) };
  return o;
}

/* ------------------------------------------------------------------ */
/* Items                                                               */
/* ------------------------------------------------------------------ */
const IS = { sec: 'concrete', cat: '', q: '' };
const catsOf = sec => D.categories.filter(c => c.section === sec);
function descendants(id) { const out = new Set([id]); let grew = true; while (grew) { grew = false; for (const c of D.categories) if (out.has(c.parent) && !out.has(c.id)) { out.add(c.id); grew = true; } } return out; }
function catPath(id) { const p = []; let c = D.categories.find(x => x.id === id), g = 0; while (c && g++ < 20) { p.unshift(c.name); c = D.categories.find(x => x.id === c.parent); } return p.join(' › '); }
function treeOptions(sec, exclude = new Set()) {
  const out = []; const walk = (parent, depth) => catsOf(sec).filter(c => c.parent === parent).forEach(c => { if (exclude.has(c.id)) return; out.push({ v: c.id, t: '   '.repeat(depth) + (depth ? '› ' : '') + c.name }); walk(c.id, depth + 1); });
  walk('', 0); return out;
}
function pItems() {
  top('Products & vehicles', 'Concrete items, vehicles and hardware shown on the Products page.', viewSite('#/products'), h('button', { class: 'b dark', onclick: () => editItem(null, IS.sec) }, '+ Add ' + (IS.sec === 'transport' ? 'vehicle' : 'item')));
  const seg = h('div', { class: 'seg' }, SECTIONS.map(s => h('button', { class: s === IS.sec ? 'on' : '', onclick: () => { IS.sec = s; IS.cat = ''; render(); } }, SEC_LABEL[s])));
  const cat = h('select', { class: 'sel-l', 'aria-label': 'Category filter' }, h('option', { value: '' }, 'All categories'), treeOptions(IS.sec).map(o => h('option', { value: o.v, selected: o.v === IS.cat }, o.t)));
  cat.addEventListener('change', () => { IS.cat = cat.value; drawList(); });
  const q = h('input', { class: 'search', type: 'search', placeholder: 'Search', value: IS.q });
  q.addEventListener('input', () => { IS.q = q.value; drawList(); });
  const list = h('div', { class: 'list' });
  let shown = [];
  const many = h('button', { class: 'b ghost', type: 'button', onclick: () => colorsForMany(shown) }, 'Colours for many');
  mainEl.append(h('div', { class: 'tools' }, seg, cat, q, many), list);
  function drawList() {
    const ds = IS.cat ? descendants(IS.cat) : null; const ql = IS.q.trim().toLowerCase();
    const all = D.items.filter(i => i.section === IS.sec);
    const rows = all.filter(i => (!ds || ds.has(i.category)) && (!ql || i.name.toLowerCase().includes(ql))); shown = rows;
    list.replaceChildren(...(rows.length ? rows.map((it, n) => {
      const o = it.images[0]; const im = h('img', { alt: '' }); im.src = (o && safeImg(o.t)) || 'assets/img/mark.svg'; if (o && /^data:/.test(o.t) && !o.c) im.className = 'photo'; else if (o && !o.c && /\.webp$/.test(o.t)) im.className = 'photo';
      const ix = all.indexOf(it);
      const row = h('div', { class: 'it' },
        h('div', { class: 'th' }, im),
        h('div', { style: { minWidth: 0 } }, h('div', { class: 'nm' }, it.name), h('div', { class: 'pth' }, catPath(it.category) || 'No category'),
          h('div', { class: 'tags' }, !it.visible ? h('span', { class: 'pill r' }, 'Hidden') : null, it.sls ? h('span', { class: 'pill g' }, 'SLS') : null, it.featured ? h('span', { class: 'pill y' }, 'On home page') : null, it.badge ? h('span', { class: 'pill' }, it.badge) : null, it.hire ? h('span', { class: 'pill y' }, 'For hire') : null, colorDots(it))),
        h('div', { class: 'acts' },
          ib('up', 'Move up', () => moveItem(all, ix, -1)), ib('down', 'Move down', () => moveItem(all, ix, 1)),
          ib(it.visible ? 'eye' : 'eyeoff', it.visible ? 'Hide from website' : 'Show on website', () => toggleVisible(it)),
          ib('edit', 'Edit', () => editItem(it)), ib('del', 'Delete', () => deleteItem(it), 'red')));
      row.style.setProperty('--d', Math.min(n, 15) * .03 + 's');
      return row;
    }) : [h('div', { class: 'emptyl' }, 'No items here yet. Press “Add” to create one.')]));
  }
  drawList();
}
const itemDoc = it => { const { id, colors, ...rest } = normItem(it); rest.specs = packSpecs(rest.specs, colors); rest.images = packImgs(rest.images.map(cleanImg), 1); return rest; };
const colorDots = it => it.colors.length ? h('span', { class: 'dots' }, it.colors.map(c => h('i', { class: c.a ? '' : 'off', title: c.n + (c.a ? '' : ' (not available)'), style: { background: c.h } }))) : null;
// Give the same colours (and the same availability) to several products in one go.
function colorsForMany(rows) {
  if (!rows.length) { toast('No products in this list.', true); return; }
  const from = rows.find(i => i.colors.length);
  const f = colorsF('Colours', from ? from.colors.map(c => ({ ...c, d: '' })) : COLOR_IDEAS.slice(0, 5).map(([n, c]) => ({ n, h: c, a: true })));
  const checks = rows.map(it => { const c = h('input', { type: 'checkbox' }); c._it = it; return c; });
  const go = h('button', { class: 'b pri', type: 'submit' }, 'Save');
  const count = () => { const n = checks.filter(c => c.checked).length; go.disabled = !n; go.textContent = n ? 'Save for ' + n + ' product' + (n > 1 ? 's' : '') : 'Tick products first'; all.textContent = n === checks.length ? 'Untick all' : 'Tick all ' + checks.length; };
  const all = h('button', { class: 'linkb', type: 'button', onclick: () => { const on = checks.some(c => !c.checked); checks.forEach(c => { c.checked = on; }); count(); } });
  const m = h('form', { class: 'modal many', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Colours for many products' }, h('h3', null, 'Colours for many products'),
    h('p', null, 'The ticked products get exactly these colours. Search or pick a category in the list first to see fewer products here.'),
    f.el, h('div', { class: 'f' }, h('span', { class: 'frow' }, 'Products', all), h('div', { class: 'ticks' }, checks.map(c => h('label', null, c, h('span', null, c._it.name), colorDots(c._it))))));
  const close = overlay(m);
  m.append(h('div', { class: 'acts' }, h('button', { class: 'b ghost', type: 'button', onclick: () => close() }, 'Cancel'), go));
  m.addEventListener('change', count); count();
  m.addEventListener('submit', async e => {
    e.preventDefault(); const colors = f.get(), its = checks.filter(c => c.checked).map(c => c._it); if (!its.length) return;
    const long = its.find(i => i.specs.length + colors.length > MAX_SPECS); if (long) { toast('“' + long.name + '” has too many details for this many colours.', true); return; }
    go.disabled = true; go.textContent = 'Saving…';
    try {
      const ops = its.map(i => ({ col: 'items', id: i.id, data: itemDoc({ ...i, colors }) }));
      for (let i = 0; i < ops.length; i += 20) await api.batch(ops.slice(i, i + 20));
      its.forEach(i => { i.colors = colors.map(c => ({ ...c })); }); close(); toast('Colours saved for ' + its.length + ' product' + (its.length > 1 ? 's.' : '.')); render();
    } catch (x) { toast(errMsg(x), true); count(); }
  });
}
async function moveItem(all, ix, dir) {
  const j = ix + dir; if (j < 0 || j >= all.length) return;
  const arr = all.slice(); [arr[ix], arr[j]] = [arr[j], arr[ix]];
  const ops = []; arr.forEach((it, n) => { if (it.order !== n + 1) { it.order = n + 1; ops.push({ col: 'items', id: it.id, data: itemDoc(it) }); } });
  try { await api.batch(ops); D.items.sort((a, b) => a.order - b.order); render(); } catch (e) { toast(errMsg(e), true); D = await api.loadAll(); render(); }
}
async function toggleVisible(it) {
  const nv = !it.visible;
  try { await api.saveDoc('items', it.id, itemDoc({ ...it, visible: nv })); it.visible = nv; toast(nv ? 'Shown on the website.' : 'Hidden from the website.'); render(); }
  catch (e) { toast(errMsg(e), true); }
}
async function deleteItem(it) {
  if (!(await confirmBox('Delete “' + it.name + '”?', 'This removes it from the website and deletes its photos. This cannot be undone.'))) return;
  try { await api.removeDoc('items', it.id); await dropMedia(mediaIds(it.images)); D.items = D.items.filter(x => x.id !== it.id); toast('Deleted.'); render(); }
  catch (e) { toast(errMsg(e), true); }
}
function editItem(it, sec) {
  const isNew = !it;
  const cur = it ? { ...it, images: it.images.map(o => ({ ...o })), specs: it.specs.map(s => ({ ...s })) } : { name: '', section: sec || IS.sec, category: IS.cat || '', summary: '', description: '', specs: [], sls: (sec || IS.sec) === 'concrete', badge: '', images: [], visible: true, featured: false, hire: (sec || IS.sec) === 'transport', order: 0 };
  const name = textF('Name *', cur.name, { max: 120, ph: 'e.g. Hume Pipe 600 mm' });
  const secSel = h('select', null, SECTIONS.map(s => h('option', { value: s, selected: s === cur.section }, SEC_LABEL[s])));
  const catSel = h('select');
  const fillCats = () => {
    const opts = treeOptions(secSel.value);
    catSel.replaceChildren(h('option', { value: '' }, '— No category —'), ...opts.map(o => h('option', { value: o.v, selected: o.v === cur.category }, o.t)), h('option', { value: '__new' }, '+ New category…'));
    catSel.value = cur.category || '';
  };
  const makeCat = async () => {
    const c = await newCategoryBox(secSel.value, cur.category || '');
    if (c) cur.category = c.id;
    fillCats(); local = true;
  };
  fillCats(); secSel.addEventListener('change', () => { cur.category = ''; fillCats(); });
  catSel.addEventListener('change', () => { if (catSel.value === '__new') makeCat(); else cur.category = catSel.value; });
  const newCatBtn = h('button', { class: 'linkb', type: 'button', onclick: makeCat }, '+ New');
  const summary = textF('Short description (on cards)', cur.summary, { max: 200, area: true, hint: 'One or two lines.' });
  const desc = textF('Full description', cur.description, { max: 3000, area: true });
  const specs = rowsF('Details (size, capacity, strength…)', cur.specs, { keys: ['k', 'v'], ph: ['e.g. Diameter', 'e.g. 600 mm'], max: 12, lens: [40, 80] });
  const cols = colorsF('Colours this product comes in', cur.colors, 'Visitors pick a colour and the 3D model changes to it. Switch a colour off when it is out of stock.');
  const imgs = imagesF('Photos', cur.images, { max: 8, ai: true, models: true, hint: 'First photo is the main one. Press ✦ AI on a photo to make a clean studio image (you check it before it is used).' });
  const badge = textF('Badge (optional)', cur.badge, { max: 24, ph: 'e.g. New, Best seller, For hire' });
  const sls = toggleF('SLS certified', cur.sls, 'Shows the SLS badge');
  const feat = toggleF('Show on home page', cur.featured, 'In the “Popular items” row');
  const hire = toggleF('Available for hire', cur.hire, 'For vehicles');
  const vis = toggleF('Visible on website', cur.visible);
  const body = h('div', { class: 'body' },
    name.el, h('div', { class: 'row2' }, h('label', { class: 'f' }, h('span', null, 'Section'), secSel), h('div', { class: 'f' }, h('span', { class: 'frow' }, 'Category', newCatBtn), catSel)),
    summary.el, desc.el, h('p', { class: 'sect' }, 'Photos'), imgs.el, h('p', { class: 'sect' }, 'Colours'), cols.el, h('p', { class: 'sect' }, 'Details'), specs.el,
    h('p', { class: 'sect' }, 'Options'), badge.el, sls.el, feat.el, hire.el, vis.el);
  const err = h('span', { class: 'err', style: { marginRight: 'auto', alignSelf: 'center' } });
  const save = h('button', { class: 'b pri', type: 'submit' }, isNew ? 'Add' : 'Save');
  const dr = h('form', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': isNew ? 'Add item' : 'Edit item' },
    h('header', null, h('h2', null, isNew ? 'Add ' + (cur.section === 'transport' ? 'vehicle' : 'item') : 'Edit ' + cur.name), ib('close', 'Close', () => tryClose())),
    body, h('footer', null, err, h('button', { class: 'b ghost', type: 'button', onclick: () => tryClose() }, 'Cancel'), save));
  let local = false; dr.addEventListener('input', () => { local = true; }); dr.addEventListener('change', () => { local = true; });
  const realDirty = dirty;
  const close = overlay(dr, () => { dirty = realDirty; }, () => tryClose());
  dirty = true; // so a page close warns while the drawer is open
  async function tryClose() { if (local && !(await confirmBox('Discard changes?', 'Your changes to this item are not saved.', 'Discard'))) return; close(); }
  dr.addEventListener('submit', async e => {
    e.preventDefault();
    const nm = name.get(); if (!nm) { err.textContent = 'Please add a name.'; name.input.focus(); return; }
    if (specs.get().length + cols.get().length > MAX_SPECS) { err.textContent = 'Too many details: details and colours together can be ' + MAX_SPECS + ' at most.'; return; }
    save.disabled = true; err.textContent = 'Saving…';
    const origMedia = mediaIds(it ? it.images : []);
    let added = [];
    try {
      const c = await commitImages(imgs.get()); added = c.added;
      const sec2 = secSel.value;
      const order = it && it.section === sec2 ? it.order : Math.max(0, ...D.items.filter(i => i.section === sec2).map(i => i.order)) + 1;
      const doc = itemDoc({ name: nm, section: sec2, category: catSel.value, summary: summary.get(), description: desc.get(), specs: specs.get(), colors: cols.get(), sls: sls.get(), badge: badge.get(), images: c.list, visible: vis.get(), featured: feat.get(), hire: hire.get(), order });
      const id = it ? it.id : newId();
      await api.saveDoc('items', id, doc);
      const keep = new Set(mediaIds(doc.images)); await dropMedia(origMedia.filter(m => !keep.has(m)));
      const saved = normItem({ ...doc, id });
      D.items = D.items.filter(x => x.id !== id).concat(saved).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
      IS.sec = sec2; local = false; close(); toast(isNew ? 'Added.' : 'Saved.'); render();
    } catch (x) { await dropMedia(added); err.textContent = ''; toast(errMsg(x), true); save.disabled = false; }
  });
  setTimeout(() => name.input.focus(), 50);
}

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */
const catDoc = c => { const { id, ...rest } = normCategory(c); return rest; };
function pCategories() {
  top('Categories', 'Group items into categories and sub-categories. Sub-categories can have their own sub-categories too.', viewSite('#/products'));
  const g = h('div', { class: 'grid' });
  SECTIONS.forEach((sec, si) => {
    const tree = h('div', { class: 'tree' });
    const walk = (parent, depth) => catsOf(sec).filter(c => c.parent === parent).forEach((c, i, sibs) => {
      const nItems = D.items.filter(it => it.category === c.id).length;
      const node = h('div', { class: 'node' },
        h('span', { class: 'lv', style: { opacity: String(1 - depth * .25) } }),
        h('span', { class: 'nm' }, c.name, h('span', { class: 'cnt' }, nItems ? nItems + ' item' + (nItems > 1 ? 's' : '') : '')),
        h('span', { class: 'acts' },
          ib('plus', 'Add sub-category', () => addCat(sec, c.id)), ib('edit', 'Rename', () => renameCat(c)),
          i > 0 ? ib('up', 'Move up', () => reorderCat(sibs, i, -1)) : null, i < sibs.length - 1 ? ib('down', 'Move down', () => reorderCat(sibs, i, 1)) : null,
          ib('move', 'Move into another category', () => moveCat(c)), ib('del', 'Delete', () => deleteCat(c), 'red')));
      node.style.marginLeft = depth * 22 + 'px';
      node.style.animationDelay = Math.min(tree.children.length, 20) * .025 + 's';
      tree.append(node); walk(c.id, depth + 1);
    });
    walk('', 0);
    if (!tree.children.length) tree.append(h('p', { class: 'sub', style: { margin: 0 } }, 'No categories yet.'));
    g.append(wd(null, [h('h2', null, SEC_LABEL[sec], h('button', { class: 'b pri sm', onclick: () => addCat(sec, '') }, '+ Category')), tree], 'wide', si * .05));
  });
  mainEl.append(g);
}
async function addCat(sec, parent) {
  const name = await promptBox(parent ? 'New sub-category in “' + D.categories.find(c => c.id === parent).name + '”' : 'New category', 'Name');
  if (!name) return;
  const order = Math.max(0, ...D.categories.filter(c => c.section === sec && c.parent === parent).map(c => c.order)) + 1;
  const c = normCategory({ id: newId(), name, section: sec, parent, order });
  try { await api.saveDoc('categories', c.id, catDoc(c)); D.categories.push(c); toast('Category added.'); render(); } catch (e) { toast(errMsg(e), true); }
}
async function renameCat(c) {
  const name = await promptBox('Rename category', 'Name', c.name); if (!name || name === c.name) return;
  try { await api.saveDoc('categories', c.id, catDoc({ ...c, name })); c.name = name; toast('Renamed.'); render(); } catch (e) { toast(errMsg(e), true); }
}
async function reorderCat(sibs, i, dir) {
  const arr = sibs.slice(); [arr[i], arr[i + dir]] = [arr[i + dir], arr[i]];
  const ops = []; arr.forEach((c, n) => { if (c.order !== n + 1) { c.order = n + 1; ops.push({ col: 'categories', id: c.id, data: catDoc(c) }); } });
  try { await api.batch(ops); D.categories.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)); render(); } catch (e) { toast(errMsg(e), true); }
}
async function moveCat(c) {
  const opts = [{ v: '', t: '(Top level)' }].concat(treeOptions(c.section, descendants(c.id)));
  const to = await selectBox('Move “' + c.name + '”', 'Put it inside', opts, c.parent);
  if (to == null || to === c.parent) return;
  const order = Math.max(0, ...D.categories.filter(x => x.section === c.section && x.parent === to).map(x => x.order)) + 1;
  try { await api.saveDoc('categories', c.id, catDoc({ ...c, parent: to, order })); c.parent = to; c.order = order; toast('Moved.'); render(); } catch (e) { toast(errMsg(e), true); }
}
async function deleteCat(c) {
  const subs = D.categories.filter(x => x.parent === c.id), its = D.items.filter(i => i.category === c.id);
  const parentName = c.parent ? (D.categories.find(x => x.id === c.parent) || {}).name : 'top level';
  const extra = subs.length || its.length ? `\n\n${subs.length} sub-categor${subs.length === 1 ? 'y' : 'ies'} and ${its.length} item${its.length === 1 ? '' : 's'} inside it will move up to “${parentName}”. Nothing else is deleted.` : '';
  if (!(await confirmBox('Delete “' + c.name + '”?', 'The category will be removed.' + extra))) return;
  const ops = [{ col: 'categories', id: c.id, del: true }];
  subs.forEach(s => ops.push({ col: 'categories', id: s.id, data: catDoc({ ...s, parent: c.parent }) }));
  its.forEach(i => ops.push({ col: 'items', id: i.id, data: itemDoc({ ...i, category: c.parent }) }));
  try {
    await api.batch(ops);
    subs.forEach(s => { s.parent = c.parent; }); its.forEach(i => { i.category = c.parent; });
    D.categories = D.categories.filter(x => x.id !== c.id); toast('Category deleted.'); render();
  } catch (e) { toast(errMsg(e), true); }
}

/* ------------------------------------------------------------------ */
/* Site documents (Home / About / Transport / Contact)                 */
/* ------------------------------------------------------------------ */
// widgets: [{ title, fields: [[key, fieldObject]] }], build(values) -> doc
// sides: small things that are saved together with the page [{ key, id, of(values), norm, item }]
function siteEditor(name, widgets, build, norm, sides = []) {
  const g = h('div', { class: 'grid' });
  widgets.forEach((w, i) => g.append(wd(w.title, [w.sub ? h('p', { class: 'sub' }, w.sub) : null, w.fields.map(f => f[1].el)], w.wide ? 'wide' : '', i * .04)));
  g.addEventListener('input', markDirty); g.addEventListener('change', markDirty);
  const btn = h('button', { class: 'b pri' }, 'Save changes');
  saveBar = h('div', { class: 'savebar clean' }, h('div', { class: 'in2' }, h('span', null, 'Unsaved changes'), btn));
  mainEl.append(g, saveBar);
  let orig = D[name];
  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.textContent = 'Saving…';
    const v = {}; widgets.forEach(w => w.fields.forEach(([k, f]) => { v[k] = f.get(); }));
    let added = []; const fin = [], inUse = list => { const s = new Set(list); added = added.filter(m => !s.has(m)); };   // a photo that is saved on the site is never removed if a later step fails
    try {
      const imgKeys = []; widgets.forEach(w => w.fields.forEach(([k, f]) => { if (f.isImg) imgKeys.push(k); }));
      for (const k of imgKeys) { const c = await commitImages(v[k]); added.push(...c.added); fin.push(c.done); v[k] = c.list; }
      const doc = siteDoc(name, norm(build(v)));
      if (name === 'rescue') await api.batch([{ col: 'items', id: RESCUE_ID, data: itemDoc(rescueToItem(doc)) }]); else await api.saveSite(name, doc);
      inUse(allMedia(name, doc));
      for (const x of sides) { const next = x.norm(x.of(v)), had = mediaIds(D[x.key].images), keep = new Set(mediaIds(next.images)); await api.batch([{ col: 'items', id: x.id, data: itemDoc(x.item(next)) }]); inUse(mediaIds(next.images)); D[x.key] = next; await dropMedia(had.filter(m => !keep.has(m))); }
      const before = allMedia(name, orig), after = new Set(allMedia(name, doc));
      await dropMedia(before.filter(m => !after.has(m))); fin.forEach(f => f());
      D[name] = orig = norm(doc); markClean(); toast('Saved. The website now shows the changes.');
    } catch (e) { await dropMedia(added); toast(errMsg(e), true); }
    btn.disabled = false; btn.textContent = 'Save changes';
  });
}
function allMedia(name, o) {
  if (!o) return [];
  if (name === 'home') return mediaIds(o.gallery);
  if (name === 'rescue') return mediaIds(o.images || []);
  if (name === 'about') return mediaIds([o.storyImage, o.bossPhoto, ...(o.certs || [])]);
  return [];
}
const imgF = (...a) => { const f = imagesF(...a); f.isImg = true; return f; };

function pHome() {
  const H = D.home, C = D.cover;
  top('Home page', 'The first page people see.', viewSite('#/'));
  const f = {
    bgOn: toggleF('Show a photo behind the title', C.on),
    bgPhoto: imgF('Background photo', C.images, { single: true, size: [2000, 640000], best: '16:9', hint: 'Use a wide photo. It fades into white by itself at the bottom. Press Replace to change it at any time.' }),
    bgStrength: rangeF('How strong the photo looks', C.strength, { min: 10, max: 100, left: 'Very faint', right: 'Full colour' }),
    badge: textF('Small label above the title', H.badge, { max: 80 }),
    heroLine1: textF('Title line 1 (thin, italic)', H.heroLine1, { max: 80 }),
    heroLine2: textF('Title line 2 (bold)', H.heroLine2, { max: 120 }),
    heroSub: textF('Text under the title', H.heroSub, { max: 400, area: true }),
    gallery: imgF('Yard photos (the curved photo row)', H.gallery, { max: 10, size: [1100, 320000], best: '3:4', hint: 'Tall photos look best. Up to 10.' }),
    stats: rowsF('Numbers row', H.stats, { keys: ['value', 'label'], ph: ['e.g. 15+', 'e.g. Years building'], max: 4, lens: [12, 40] }),
    concreteT: textF('Concrete yard: title', H.sections.concrete.title, { max: 60 }), concreteX: textF('Concrete yard: text', H.sections.concrete.text, { max: 400, area: true }),
    transportT: textF('Transport: title', H.sections.transport.title, { max: 60 }), transportX: textF('Transport: text', H.sections.transport.text, { max: 400, area: true }),
    hardwareT: textF('Hardware: title', H.sections.hardware.title, { max: 60 }), hardwareX: textF('Hardware: text', H.sections.hardware.text, { max: 400, area: true }),
    slsTitle: textF('SLS band: title', H.slsTitle, { max: 100 }), slsText: textF('SLS band: text', H.slsText, { max: 500, area: true }),
  };
  const cardName = { concrete: 'Concrete yard card', transport: 'Transport card', hardware: 'Hardware card', sls: 'SLS certified card' }, noPhoto = { concrete: 'Empty: the third yard photo is used.', transport: 'Empty: the lorry drawing is used.', hardware: 'Empty: the cement bag drawing is used.', sls: 'Empty: the block drawing is used.' };
  TILE_KEYS.forEach(k => { f['tile_' + k] = imgF(cardName[k], D.tiles.images.filter(o => o.label === k), { single: true, size: [1500, 420000], hint: noPhoto[k] }); });
  siteEditor('home', [
    { title: 'Top of the page', fields: [['badge', f.badge], ['heroLine1', f.heroLine1], ['heroLine2', f.heroLine2], ['heroSub', f.heroSub]] },
    { title: 'Background photo', sub: 'The faded photo at the very top of the page.', fields: [['bgOn', f.bgOn], ['bgPhoto', f.bgPhoto], ['bgStrength', f.bgStrength]] },
    { title: 'Photos', fields: [['gallery', f.gallery]] },
    { title: 'Numbers', sub: 'Up to 4. Numbers count up when they come into view.', fields: [['stats', f.stats]] },
    { title: 'The three services', fields: [['concreteT', f.concreteT], ['concreteX', f.concreteX], ['transportT', f.transportT], ['transportX', f.transportX], ['hardwareT', f.hardwareT], ['hardwareX', f.hardwareX]] },
    { title: 'Photos on the four cards', sub: 'The big cards under “Everything your build needs”. A photo fills the whole card. A picture with no background sits on the card like the drawing.', fields: TILE_KEYS.map(k => ['tile_' + k, f['tile_' + k]]) },
    { title: 'SLS band', fields: [['slsTitle', f.slsTitle], ['slsText', f.slsText]] },
  ], v => ({
    badge: v.badge, heroLine1: v.heroLine1, heroLine2: v.heroLine2, heroSub: v.heroSub, gallery: v.gallery, stats: v.stats,
    sections: { concrete: { title: v.concreteT, text: v.concreteX }, transport: { title: v.transportT, text: v.transportX }, hardware: { title: v.hardwareT, text: v.hardwareX } },
    slsTitle: v.slsTitle, slsText: v.slsText,
  }), normHome, [
    { key: 'cover', id: COVER_ID, norm: normCover, item: coverToItem, of: v => ({ on: v.bgOn, strength: v.bgStrength, images: v.bgPhoto }) },
    { key: 'tiles', id: TILES_ID, norm: normTiles, item: tilesToItem, of: v => ({ images: TILE_KEYS.flatMap(k => v['tile_' + k].slice(0, 1).map(o => ({ ...o, label: k }))) }) },
  ]);
}
function pAbout() {
  const A = D.about;
  top('About us', 'Company story, the owner, and SLS certificates.', viewSite('#/about'));
  const f = {
    title: textF('Page title', A.title, { max: 120 }), intro: textF('Intro', A.intro, { max: 600, area: true }),
    story: textF('Our story', A.story, { max: 3000, area: true }), storyImage: imgF('Story photo', A.storyImage.t || A.storyImage.m ? [A.storyImage] : [], { max: 1, single: true }),
    bossPhoto: imgF('Owner photo', A.bossPhoto.t || A.bossPhoto.m ? [A.bossPhoto] : [], { max: 1, single: true, hint: 'A clear portrait works best.' }),
    bossName: textF('Owner name', A.bossName, { max: 80 }), bossRole: textF('Position', A.bossRole, { max: 80 }), bossMessage: textF('Message from the owner', A.bossMessage, { max: 800, area: true }),
    slsTitle: textF('SLS title', A.slsTitle, { max: 100 }), slsText: textF('SLS text', A.slsText, { max: 800, area: true }),
    certs: imgF('SLS certificate photos', A.certs, { max: 12, labels: true, hint: 'Add a photo of each certificate. Visitors can tap to view it large.' }),
    mission: textF('Mission', A.mission, { max: 500, area: true }), vision: textF('Vision', A.vision, { max: 500, area: true }),
    values: rowsF('Values', A.values, { keys: ['title', 'text'], ph: ['Title', 'Short text'], max: 6, lens: [60, 200] }),
  };
  siteEditor('about', [
    { title: 'Owner', fields: [['bossPhoto', f.bossPhoto], ['bossName', f.bossName], ['bossRole', f.bossRole], ['bossMessage', f.bossMessage]] },
    { title: 'Company', fields: [['title', f.title], ['intro', f.intro], ['story', f.story], ['storyImage', f.storyImage]] },
    { title: 'SLS certificates', wide: true, fields: [['slsTitle', f.slsTitle], ['slsText', f.slsText], ['certs', f.certs]] },
    { title: 'Mission, vision & values', wide: true, fields: [['mission', f.mission], ['vision', f.vision], ['values', f.values]] },
  ], v => ({ ...v, storyImage: v.storyImage[0] || { t: '', m: '' }, bossPhoto: v.bossPhoto[0] || { t: '', m: '' } }), normAbout);
}
function pTransport() {
  const T = D.transport;
  top('Transport page', 'Texts on the Transport page. Add or edit vehicles under Products & vehicles.', viewSite('#/transport'), h('button', { class: 'b dark', onclick: () => { IS.sec = 'transport'; go('items'); } }, 'Edit vehicles'));
  const f = {
    title: textF('Title', T.title, { max: 100 }), intro: textF('Intro', T.intro, { max: 800, area: true }),
    points: rowsF('Highlights', T.points.map(p => ({ p })), { keys: ['p'], ph: ['e.g. Experienced drivers'], max: 6, lens: [60] }),
    deliveryTitle: textF('Delivery: title', T.deliveryTitle, { max: 100 }), deliveryText: textF('Delivery: text', T.deliveryText, { max: 800, area: true }),
    hireTitle: textF('Hire: title', T.hireTitle, { max: 100 }), hireText: textF('Hire: text', T.hireText, { max: 800, area: true }),
  };
  siteEditor('transport', [
    { title: 'Top of the page', fields: [['title', f.title], ['intro', f.intro], ['points', f.points]] },
    { title: 'Two services', fields: [['deliveryTitle', f.deliveryTitle], ['deliveryText', f.deliveryText], ['hireTitle', f.hireTitle], ['hireText', f.hireText]] },
  ], v => ({ ...v, points: v.points.map(x => x.p) }), normTransport);
}
// Gallery: photos are uploaded at once; words, order and hiding are kept by "Save changes".
const TAB_NAME = { concrete: 'Concrete yard', transport: 'Transport', hardware: 'Hardware' };
function pGallery() {
  const G = D.gallery, docOf = p => itemDoc(shotToItem(normShot(p))), pageDoc = g => itemDoc(galleryToItem(normGalleryPage(g)));
  let list = G.photos.map(p => ({ ...p })), saved = new Map(list.map(p => [p.id, JSON.stringify(docOf(p))])), stored = new Map(list.map(p => [p.id, { ...p }]));
  const file = h('input', { type: 'file', accept: OK_TYPES.join(','), multiple: true, hidden: true });
  const add = h('button', { class: 'b dark', type: 'button', onclick: () => file.click() }, '+ Add photos');
  top('Gallery', 'Photos with their own title and description. New photos come first.', viewSite('#/gallery'), add);
  const f = { on: toggleF('Show the Gallery page on the website', G.on), small: textF('Small line above the title', G.small, { max: 120 }), title: textF('Title', G.title, { max: 120 }), intro: textF('Text under the title (optional)', G.intro, { max: 600, area: true }) };
  const into = h('select', { 'aria-label': 'Tab for new photos' }, SECTIONS.map(s => h('option', { value: s }, TAB_NAME[s]))), say = h('p', { class: 'gsay', 'aria-live': 'polite' });
  const rows = h('div', { class: 'gl' }), count = h('small');
  const grid = h('div', { class: 'grid' }, wd('Top of the page', Object.values(f).map(x => x.el)),
    wd('Add photos', [h('p', { class: 'sub' }, 'Pick one photo or many at the same time. Then write a title and a description for each one below.'), h('label', { class: 'f' }, h('span', null, 'Put new photos in this tab'), into), h('button', { class: 'b pri', type: 'button', onclick: () => file.click() }, '+ Add photos'), say, file]));
  const btn = h('button', { class: 'b pri' }, 'Save changes');
  saveBar = h('div', { class: 'savebar clean' }, h('div', { class: 'in2' }, h('span', null, 'Unsaved changes'), btn));
  mainEl.append(grid, h('div', { class: 'gtop' }, h('h2', null, 'Photos'), count), rows, saveBar);
  grid.addEventListener('input', e => { if (e.target !== into && e.target !== file) markDirty(); }); grid.addEventListener('change', e => { if (e.target !== into && e.target !== file) markDirty(); });
  const page = () => ({ on: f.on.get(), small: f.small.get(), title: f.title.get(), intro: f.intro.get() });
  const keep = () => { D.gallery = { ...D.gallery, photos: list.map(p => ({ ...p })) }; };
  // the sample photos live in the code until the first change, then they become ordinary photos
  async function real() {
    if (D.gallery.saved) return;
    const ops = [{ col: 'items', id: GALLERY_ID, data: pageDoc(G) }, ...G.photos.map(p => ({ col: 'items', id: p.id, data: docOf(p) }))];
    for (let i = 0; i < ops.length; i += 15) await api.batch(ops.slice(i, i + 15));
    D.gallery.saved = true;
  }
  function draw() {
    count.textContent = list.length + (list.length === 1 ? ' photo' : ' photos');
    rows.replaceChildren(...(list.length ? list.map((p, i) => {
      const im = h('img', { alt: '', loading: 'lazy' }), o = p.images[0] || {}; if (o.t) im.src = safeImg(o.t); else if (o.m) getMedia(o.m).then(u => { if (u) im.src = u; });
      const t = h('input', { maxlength: '120', placeholder: 'Title', 'aria-label': 'Title of photo ' + (i + 1), value: p.title }), d = h('textarea', { maxlength: '1000', rows: '3', placeholder: 'Description', 'aria-label': 'Description of photo ' + (i + 1) }); d.value = p.text;
      const s = h('select', { 'aria-label': 'Tab of photo ' + (i + 1) }, SECTIONS.map(k => h('option', { value: k, selected: k === p.section }, TAB_NAME[k])));
      t.addEventListener('input', () => { p.title = t.value; markDirty(); }); d.addEventListener('input', () => { p.text = d.value; markDirty(); }); s.addEventListener('change', () => { p.section = s.value; markDirty(); });
      const to = j => { list.splice(j, 0, list.splice(i, 1)[0]); markDirty(); draw(); };
      return h('div', { class: 'gr' + (p.visible ? '' : ' off') }, h('div', { class: 'gth' }, im, p.visible ? null : h('span', null, 'Hidden')), h('div', { class: 'gf' }, t, d, h('div', { class: 'gb' }, s, h('div', { class: 'acts' },
        i ? ib('first', 'Move to the top', () => to(0)) : null, i ? ib('up', 'Move up', () => to(i - 1)) : null, i < list.length - 1 ? ib('down', 'Move down', () => to(i + 1)) : null,
        canCrop(p.images[0]) ? ib('crop', 'Crop photo', () => crop(p)) : null,
        ib(p.visible ? 'eye' : 'eyeoff', p.visible ? 'Hide from website' : 'Show on website', () => { p.visible = !p.visible; markDirty(); draw(); }),
        ib('del', 'Delete', () => remove(p), 'red')))));
    }) : [h('div', { class: 'emptyl' }, 'No photos yet. Press “Add photos”.')]));
  }
  async function remove(p) {
    if (!(await confirmBox('Delete this photo?', (p.title ? '“' + p.title + '” ' : 'It ') + 'will be removed from the website. This cannot be undone.'))) return;
    try { await real(); await api.removeDoc('items', p.id); await dropMedia(mediaIds(p.images)); list = list.filter(x => x !== p); saved.delete(p.id); keep(); draw(); toast('Photo deleted.'); } catch (e) { toast(errMsg(e), true); }
  }
  const source = new Map();   // photo id -> the picture it was cropped from, while this page is open
  // Like a new upload, a crop is saved at once. Only the picture changes: words that are not saved yet stay unsaved.
  async function crop(p) {
    if (busy) return;
    let from = null; const c = await cropBox(async () => { const o = p.images[1] || p.images[0]; from = source.get(p.id) || (await bestSrc(o)); return from; }); if (!c) return;
    busy = true; add.disabled = true; say.textContent = 'Saving the cropped photo…'; const ids = [];
    try {
      await real(); ids.push(await api.addMedia(encode(c, 900, 150000))); ids.push(await api.addMedia(encode(c, 1900, 620000)));
      const old = mediaIds(p.images), was = normShot({ ...(stored.get(p.id) || p), images: ids.map(m => ({ t: '', m })), r: c.width / c.height });
      await api.saveDoc('items', p.id, docOf(was)); ids.length = 0;
      p.images = was.images; p.r = was.r; stored.set(p.id, { ...was }); saved.set(p.id, JSON.stringify(docOf(was))); source.set(p.id, from); keep(); draw(); toast('Photo cropped. The website now shows it.'); await dropMedia(old);
    } catch (e) { await dropMedia(ids); toast(errMsg(e), true); }
    busy = false; add.disabled = false; say.textContent = '';
  }
  let busy = false;
  file.addEventListener('change', async () => {
    const files = [...file.files]; file.value = ''; if (!files.length || busy) return;
    busy = true; add.disabled = true; let ok = 0; const bad = [];
    try {
      await real();
      for (const [n, x] of files.entries()) {
        say.textContent = 'Uploading ' + (n + 1) + ' of ' + files.length + '. Keep this page open.'; const ids = [];
        try {
          const bmp = await decode(x); ids.push(await api.addMedia(encode(bmp, 900, 150000))); ids.push(await api.addMedia(encode(bmp, 1900, 620000)));
          const p = normShot({ id: 'gal-' + newId(), title: '', text: '', section: into.value, r: bmp.width / bmp.height, images: ids.map(m => ({ t: '', m })), order: Math.min(1, ...list.map(q => q.order)) - 1 });
          await api.saveDoc('items', p.id, docOf(p)); list.unshift(p); saved.set(p.id, JSON.stringify(docOf(p))); stored.set(p.id, { ...p }); source.set(p.id, x); keep(); draw(); ok++;
        } catch (e) { await dropMedia(ids); bad.push(x.name + ': ' + errMsg(e)); }
      }
    } catch (e) { bad.push(errMsg(e)); }
    busy = false; add.disabled = false; say.textContent = (ok ? ok + (ok === 1 ? ' photo' : ' photos') + ' added. Write the titles and descriptions below, then press Save changes. ' : '') + bad.join(' ');
    if (ok) toast(ok + (ok === 1 ? ' photo added.' : ' photos added.')); if (bad.length) toast(bad[0], true);
  });
  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await real(); const g = normGalleryPage(page()); list.forEach((p, i) => { p.order = i + 1; });
      const ops = [{ col: 'items', id: GALLERY_ID, data: pageDoc(g) }]; list.forEach(p => { const x = docOf(p); if (JSON.stringify(x) !== saved.get(p.id)) ops.push({ col: 'items', id: p.id, data: x }); });
      for (let i = 0; i < ops.length; i += 15) await api.batch(ops.slice(i, i + 15));
      saved = new Map(list.map(p => [p.id, JSON.stringify(docOf(p))])); list.forEach(p => stored.set(p.id, { ...p })); Object.assign(D.gallery, g); keep(); markClean(); toast('Saved. The website now shows the changes.');
    } catch (e) { toast(errMsg(e), true); }
    btn.disabled = false; btn.textContent = 'Save changes';
  });
  draw();
}
function pRescue() {
  const B = D.rescue;
  top('Breakdown service', 'The recovery lorry film at the top of the Transport page: its words, phone number, area and photos.', viewSite('#/transport'));
  const f = {
    on: toggleF('Show the breakdown service on the website', B.on), title: textF('Title', B.title, { max: 120 }), text: textF('Intro', B.text, { max: 200, area: true }),
    phone: textF('Breakdown phone number', B.phone, { max: 24, type: 'tel', hint: 'Leave empty to use the first number in Contact details.' }), whatsapp: textF('WhatsApp number for breakdowns', B.whatsapp, { max: 24, type: 'tel', hint: 'Leave empty to use the breakdown number.' }),
    area: textF('Area we cover', B.area, { max: 80, ph: 'e.g. Kantale, Trincomalee and nearby towns' }), hours: textF('Hours', B.hours, { max: 80, ph: 'e.g. Open 24 hours' }), note: textF('More information (optional)', B.note, { max: 1500, area: true, ph: 'e.g. vehicles we carry, largest weight, prices' }),
    images: imgF('Photos of the recovery lorry (optional)', B.images, { max: 8, hint: 'Shown under the film.' }),
  };
  const steps = B.steps.map((s, i) => [['k' + i, textF('Step ' + (i + 1) + ': title', s.k, { max: 40 })], ['v' + i, textF('Step ' + (i + 1) + ': text', s.v, { max: 80, area: true })]]).flat();
  siteEditor('rescue', [
    { title: 'Top of the section', fields: [['on', f.on], ['title', f.title], ['text', f.text]] },
    { title: 'How to reach you', fields: [['phone', f.phone], ['whatsapp', f.whatsapp], ['area', f.area], ['hours', f.hours]] },
    { title: 'Words that follow the lorry', sub: 'Each step appears at its moment in the film.', fields: steps },
    { title: 'Photos and more information', fields: [['images', f.images], ['note', f.note]] },
  ], v => ({ ...v, steps: B.steps.map((s, i) => ({ k: v['k' + i], v: v['v' + i] })) }), normRescue);
}
function parseMapLink(u) {
  const s = String(u);
  let m = s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || s.match(/[?&](?:q|query|destination|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || s.match(/^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
}
function pContact() {
  const C = D.settings;
  top('Contact details', 'Phone numbers, WhatsApp, address and map location.', viewSite('#/contact'));
  const f = {
    phones: rowsF('Phone numbers', C.phones, { keys: ['number', 'label'], ph: ['e.g. 077 123 4567', 'e.g. Office'], max: 8, lens: [24, 40] }),
    whatsapp: textF('WhatsApp number', C.whatsapp, { max: 24, type: 'tel', hint: 'Customers’ WhatsApp messages and order questions go to this number.' }),
    email: textF('Email (optional)', C.email, { max: 120, type: 'email' }),
    address: textF('Address', C.address, { max: 300, area: true }),
    hours: textF('Open hours', C.hours, { max: 120, ph: 'e.g. Mon – Sat · 7.30 am – 6.00 pm' }),
    mapLink: textF('Google Maps link', C.mapLink, { max: 600, hint: 'Paste the share link from Google Maps. The “Get directions” buttons open it.' }),
    mapLat: textF('Latitude', String(C.mapLat), { max: 20 }), mapLng: textF('Longitude', String(C.mapLng), { max: 20 }),
    facebook: textF('Facebook page link (optional)', C.facebook, { max: 300, ph: 'https://www.facebook.com/…' }),
  };
  const prev = h('iframe', { title: 'Map preview', loading: 'lazy', style: { width: '100%', height: '220px', border: '0', borderRadius: '16px', marginTop: '6px', background: '#2a2a2e' } });
  const setPrev = () => { const s = mapEmbed(f.mapLat.get(), f.mapLng.get()); if (s) prev.src = s; };
  setPrev(); f.mapLat.input.addEventListener('change', setPrev); f.mapLng.input.addEventListener('change', setPrev);
  const readBtn = h('button', { class: 'b ghost sm', type: 'button', onclick: () => {
    const p = parseMapLink(f.mapLink.get());
    if (!p) { toast('Short links (maps.app.goo.gl) do not include the location. Open the link, copy the long address from the browser bar, and paste it here. Or type the numbers below.', true); return; }
    f.mapLat.input.value = p.lat.toFixed(7); f.mapLng.input.value = p.lng.toFixed(7); setPrev(); markDirty();
  } }, 'Read location from link');
  const mapWidget = { el: h('div', null, readBtn, prev) , get: () => null };
  siteEditor('settings', [
    { title: 'Phone & WhatsApp', fields: [['phones', f.phones], ['whatsapp', f.whatsapp], ['email', f.email], ['facebook', f.facebook]] },
    { title: 'Address & map', fields: [['address', f.address], ['hours', f.hours], ['mapLink', f.mapLink], ['_m', mapWidget], ['mapLat', f.mapLat], ['mapLng', f.mapLng]] },
  ], v => {
    const lat = Number(v.mapLat), lng = Number(v.mapLng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Latitude/longitude are not valid numbers.');
    if (v.mapLink && !safeMapLink(v.mapLink)) throw new Error('The map link must be a Google Maps link.');
    if (v.facebook && !/^https:\/\/(www\.|m\.)?facebook\.com\//i.test(v.facebook)) throw new Error('The Facebook link must start with https://www.facebook.com/');
    if (v.email && !/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(v.email)) throw new Error('The email address does not look right.');
    const bad = v.phones.find(p => digits(p.number).length < 9); if (bad) throw new Error('Phone number “' + bad.number + '” looks too short.');
    if (v.whatsapp && digits(v.whatsapp).length < 9) throw new Error('The WhatsApp number looks too short.');
    return { phones: v.phones, whatsapp: v.whatsapp, email: v.email, address: v.address, hours: v.hours, mapLink: v.mapLink, mapLat: lat, mapLng: lng, facebook: v.facebook };
  }, normSettings);
}

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */
function aiSettings() {
  const key = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'Paste the Google AI Studio API key', maxlength: '200' });
  const model = h('select', null, h('option', { value: DEFAULT_MODEL }, DEFAULT_MODEL));
  const state = h('p', { class: 'sub', style: { margin: '0 0 14px' } }, 'Loading…');
  const save = h('button', { class: 'b pri' }, 'Check & save');
  const remove = h('button', { class: 'b red' }, 'Remove key');
  getAiCfg().then(c => {
    state.textContent = c ? 'A key is saved. The ✦ AI button appears on product photos.' : 'No key saved yet.';
    if (c) { model.replaceChildren(h('option', { value: c.model }, c.model)); }
    remove.hidden = !c;
  });
  save.addEventListener('click', async () => {
    const k = key.value.trim() || (aiCfg && aiCfg.key) || '';
    if (!KEY_RE.test(k)) { toast('That does not look like an API key.', true); return; }
    save.disabled = true; save.textContent = 'Checking…';
    try {
      const models = await listImageModels(k);
      if (models.length) {
        const pick = models.includes(model.value) ? model.value : (models.includes(DEFAULT_MODEL) ? DEFAULT_MODEL : models[0]);
        model.replaceChildren(...models.map(n => h('option', { value: n, selected: n === pick }, n)));
      }
      const m = MODEL_RE.test(model.value) ? model.value : DEFAULT_MODEL;
      await api.savePrivate('ai', { key: k, model: m });
      aiCfg = { key: k, model: m }; key.value = '';
      state.textContent = 'Saved. ' + (models.length ? models.length + ' image model(s) found on this key.' : 'No image models were listed for this key; generation may not work.');
      remove.hidden = false; toast('AI key saved.');
    } catch (e) { toast(e.message || errMsg(e), true); }
    save.disabled = false; save.textContent = 'Check & save';
  });
  model.addEventListener('change', async () => {
    if (!aiCfg || !MODEL_RE.test(model.value)) return;
    try { await api.savePrivate('ai', { key: aiCfg.key, model: model.value }); aiCfg.model = model.value; toast('Model changed.'); } catch (e) { toast(errMsg(e), true); }
  });
  remove.addEventListener('click', async () => {
    if (!(await confirmBox('Remove the AI key?', 'The ✦ AI button will stop working until you add a key again.', 'Remove'))) return;
    try { await api.savePrivate('ai', { key: '', model: DEFAULT_MODEL }); aiCfg = null; state.textContent = 'No key saved yet.'; remove.hidden = true; toast('AI key removed.'); } catch (e) { toast(errMsg(e), true); }
  });
  return wd('AI images', [state,
    h('label', { class: 'f' }, h('span', null, 'Google AI Studio API key'), key, h('small', null, 'Only this admin account can read it. Get one at aistudio.google.com › Get API key.')),
    h('label', { class: 'f' }, h('span', null, 'Image model'), model),
    h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, save, remove)], 'wide', .08);
}
function pAccount() {
  top('Account', 'Your sign-in.');
  const g = h('div', { class: 'grid' });
  g.append(wd('Signed in', [h('p', { class: 'sub', style: { margin: '0 0 16px' } }, user.email), h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
    api.mode === 'firebase' ? h('button', { class: 'b ghost', onclick: async () => { try { await api.resetPassword(user.email); toast('Password reset email sent to ' + user.email); } catch (e) { toast(errMsg(e), true); } } }, 'Change password by email') : null,
    h('button', { class: 'b pri', onclick: () => api.signOut() }, 'Sign out'))]));
  g.append(wd('Safety', h('ul', { class: 'steps' },
    h('li', null, 'You are signed out after 30 minutes without activity, and when you close the browser tab. On a shared computer always press Sign out.'),
    h('li', null, 'Only the owner account listed in the Firestore rules can change the website.'),
    h('li', null, 'Never share your password. Kawya Group staff will never ask for it.')), '', .05));
  g.append(aiSettings());
  if (api.mode === 'demo') g.append(wd('Test data', [h('p', { class: 'sub', style: { margin: '0 0 16px' } }, 'Reset this browser’s test data back to the sample content.'),
    h('button', { class: 'b red', onclick: async () => { if (await confirmBox('Reset test data?', 'All test changes in this browser will be lost.', 'Reset')) { localStorage.removeItem('kawya-demo-db-v1'); D = await api.loadAll(); toast('Test data reset.'); render(); } } }, 'Reset test data')], '', .1));
  mainEl.append(g);
}

boot();
