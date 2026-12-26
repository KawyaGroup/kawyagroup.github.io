// Quotation list: visitors collect products, then send the whole list to the yard's WhatsApp.
// The list stays in this browser only.
import { str, HEX_RE, ID_RE, safeImg, waHref } from './data.js?v=202612262231';
import { h, icon } from './ui.js?v=202612262231';

const KEY = 'kawya-quote-v1', MAX = 60;
const clean = r => (r && ID_RE.test(r.id || '') ? { id: r.id, name: str(r.name, 120), color: str(r.color, 30), hex: HEX_RE.test(r.hex || '') ? r.hex : '', pic: /^assets\//.test(r.pic || '') ? safeImg(r.pic) : '', qty: Math.min(99999, Math.max(1, Math.round(Number(r.qty)) || 1)), note: str(r.note, 200) } : null);
let list = [], who = { name: '', place: '' }, number = () => '', bar = null;
try { const d = JSON.parse(localStorage.getItem(KEY)); list = (d.list || []).map(clean).filter(Boolean).slice(0, MAX); who = { name: str(d.who && d.who.name, 60), place: str(d.who && d.who.place, 80) }; } catch (e) { /* empty */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ list, who })); } catch (e) { /* private mode: list lives until the page closes */ } drawBar(); };

function dialog(cls, label) {
  const d = h('dialog', { class: 'qd ' + cls, 'aria-label': label });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { document.body.classList.remove('noscroll'); d.remove(); });
  document.body.append(d); document.body.classList.add('noscroll'); d._open = () => d.showModal();
  return d;
}
const closeBtn = d => h('button', { class: 'qx', type: 'button', 'aria-label': 'Close', onclick: () => d.close() }, icon('close'));
function stepper(value, onChange, label) {
  const i = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '99999', 'aria-label': label }); i.value = value;
  const set = n => { i.value = Math.min(99999, Math.max(1, n || 1)); onChange(Number(i.value)); };
  i.addEventListener('input', () => { const n = Math.round(Number(i.value)); if (n >= 1) onChange(Math.min(99999, n)); });
  i.addEventListener('change', () => set(Math.round(Number(i.value)))); i.addEventListener('focus', () => i.select());
  return h('div', { class: 'qstep' }, h('button', { type: 'button', 'aria-label': 'One less', onclick: () => set(Number(i.value) - 1) }, '−'), i, h('button', { type: 'button', 'aria-label': 'One more', onclick: () => set(Number(i.value) + 1) }, '+'));
}

// Popup: how many, which colour, special notes.
export function addToQuote(it, colour = -1) {
  const model = c => c && c.d ? 'assets/models/' + c.d + '.webp' : '';
  const main = (it.images[0] && it.images[0].t) || 'assets/img/mark.svg';
  let ci = it.colors[colour] && it.colors[colour].a ? colour : it.colors.findIndex(c => c.a), qty = 1;
  const d = dialog('qadd', 'Add to quotation list');
  const img = h('img', { alt: '' }), cname = h('b', null, '');
  const sws = it.colors.map((c, i) => h('button', { type: 'button', class: 'sw' + (c.a ? '' : ' off'), disabled: !c.a, 'aria-label': c.n + (c.a ? '' : ', not available now'), title: c.n, onclick: () => pick(i) }, h('i', { style: { background: c.h } })));
  function pick(i) { ci = i; const c = it.colors[i]; img.src = model(c) || main; cname.textContent = c ? c.n : ''; sws.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i))); }
  const note = h('textarea', { maxlength: '200', rows: '2', placeholder: 'e.g. size, delivery place, date needed' });
  const f = h('form', { method: 'dialog' }, closeBtn(d),
    h('div', { class: 'qhead' }, h('div', { class: 'qpic' }, img), h('div', null, h('span', { class: 'eyebrow' }, 'Add to quotation'), h('h2', null, it.name))),
    sws.length ? h('div', { class: 'qf' }, h('p', null, 'Colour ', cname), h('div', { class: 'sws' }, sws)) : null,
    h('div', { class: 'qf' }, h('p', null, 'Quantity'), stepper(1, n => { qty = n; }, 'Quantity')),
    h('label', { class: 'qf' }, h('p', null, 'Special notes (optional)'), note),
    h('button', { class: 'btn btn-dark plain qgo', type: 'submit' }, 'Add to quotation list'));
  f.addEventListener('submit', () => {
    const c = it.colors[ci], n = note.value.trim();
    const row = clean({ id: it.id, name: it.name, color: c ? c.n : '', hex: c ? c.h : '', pic: model(c) || (/^assets\//.test(main) ? main : ''), qty, note: n });
    const same = list.find(r => r.id === row.id && r.color === row.color && r.note === row.note);
    if (same) same.qty = Math.min(99999, same.qty + row.qty); else if (list.length < MAX) list.push(row);
    save(); if (bar) { bar.classList.remove('pop'); void bar.offsetWidth; bar.classList.add('pop'); }
  });
  pick(ci); d.append(f); d._open();
}

const text = () => ['Hello Kawya Group, please send me a quotation for these items:', '',
  ...list.flatMap((r, i) => [`${i + 1}. ${r.name}`, r.color ? `   Colour: ${r.color}` : null, `   Quantity: ${r.qty}`, r.note ? `   Note: ${r.note}` : null, '']).filter(x => x !== null),
  who.name ? 'Name: ' + who.name : null, who.place ? 'Delivery place: ' + who.place : null].filter(x => x !== null).join('\n').trim();

export function openQuote() {
  const d = dialog('qlist', 'Quotation list');
  const rows = h('div', { class: 'qrows' }), send = h('a', { class: 'btn btn-dark plain qgo', target: '_blank', rel: 'noopener noreferrer' }, icon('wa'), 'Send on WhatsApp');
  const link = () => { const u = waHref(number(), text()); if (u) send.setAttribute('href', u); };
  const field = (k, label, ph, max) => { const i = h('input', { maxlength: String(max), placeholder: ph }); i.value = who[k]; i.addEventListener('input', () => { who[k] = i.value.trim(); save(); link(); }); return h('label', { class: 'qf' }, h('p', null, label), i); };
  const foot = h('div', { class: 'qfoot' }, h('div', { class: 'qtwo' }, field('name', 'Your name', 'Name', 60), field('place', 'Delivery place', 'Town', 80)), send,
    h('p', { class: 'qhint' }, 'WhatsApp opens with this list ready. We check the prices and send your quotation back there.'),
    h('button', { class: 'qclear', type: 'button', onclick: () => { list = []; save(); draw(); } }, 'Clear the list'));
  const draw = () => {
    link(); foot.hidden = !list.length;
    rows.replaceChildren(...(list.length ? list.map(r => h('div', { class: 'qrow' },
      h('div', { class: 'qpic' }, h('img', { alt: '', src: r.pic || 'assets/img/mark.svg' })),
      h('div', { class: 'qinfo' }, h('b', null, r.name), r.color ? h('span', { class: 'qcol' }, h('i', { style: { background: r.hex } }), r.color) : null, r.note ? h('span', null, r.note) : null),
      stepper(r.qty, n => { r.qty = n; save(); link(); }, 'Quantity of ' + r.name),
      h('button', { class: 'qdel', type: 'button', 'aria-label': 'Remove ' + r.name, onclick: () => { list = list.filter(x => x !== r); save(); draw(); } }, icon('close')))) : [h('p', { class: 'qempty' }, 'Your list is empty. Open a product and press “Add to quotation”.')]));
  };
  d.append(h('div', { class: 'qin' }, closeBtn(d), h('h2', null, 'Quotation list'), rows, foot)); draw(); d._open();
}

function drawBar() {
  if (!bar) return;
  const n = list.length; bar.hidden = !n; document.body.classList.toggle('hasquote', !!n);
  bar.replaceChildren(h('span', { class: 'qstack', 'aria-hidden': 'true' }, list.slice(-3).map(r => h('img', { alt: '', src: r.pic || 'assets/img/mark.svg' }))),
    h('span', { class: 'qlabel' }, 'Quotation list', h('small', null, n + (n === 1 ? ' item' : ' items'))), h('span', { class: 'qopen' }, 'View & send'));
}
export function initQuote(getNumber) {
  number = getNumber;
  if (!bar) { bar = h('button', { class: 'qbar', type: 'button', onclick: openQuote }); document.body.append(bar); }
  drawBar();
}
addEventListener('storage', e => { if (e.key !== KEY) return; try { list = (JSON.parse(e.newValue).list || []).map(clean).filter(Boolean); } catch (x) { list = []; } drawBar(); });
