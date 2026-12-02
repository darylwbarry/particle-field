/* Particle Field — mobile UI. Measurement lives in core.js (runs in worker.js). */
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const VERSION = '1.8.4', BUILD = '2026-12-02';              // keep in step with the cache name in sw.js
const MAXPIX = 16.0e6;               // iOS canvas limit is 16.7 MP; 48 MP photos are downscaled 2x (≈ their real resolution)
const OVC = { ok: '#35e0c2', fine: '#ffb020', coarse: '#be96ff', edge: '#80929a', clump: '#ff5a7a', dup: '#5d6b73', mark: '#5b8cff' };

/* ---------------- settings ---------------- */
const DEF = { pitch: 2.0, measure: 'ecd', min: 80, max: 0, thrMode: 'half', thr: 0.5, split: true, height: true, bins: '2', shape: 'sphere', stillW: 4032, standH: '21', customZ: 25, basis: 'number', polarity: 'auto', bright: 15, clumps: true, blank: true, mode: 'precise', ref: 'card', refDia: 25 };
let S = Object.assign({}, DEF);
try { Object.assign(S, JSON.parse(localStorage.getItem('pf.settings') || '{}')); } catch (e) {}
const saveS = () => { try { localStorage.setItem('pf.settings', JSON.stringify(S)); } catch (e) {} };
const Zmm = () => S.standH === 'custom' ? +S.customZ : +S.standH;
const QUICK_MIN_PX = 6;              // quick estimates do not size anything smaller than this many pixels across
const quick = () => S.mode === 'quick';
const mosaicOn = () => S.mode === 'mosaic';    // several overlapping close-ups of one stitching card
function refObj() {                  // the round reference object for quick estimates, or null when the printed card is used
  if (!quick() || S.ref === 'card') return null;
  if (S.ref === 'custom') return +S.refDia > 0 ? { name: `${+S.refDia} mm round object`, d: +S.refDia, t: 0 } : { name: 'round object', d: 0, t: 0 };
  return window.PF.COINS[S.ref] || null;
}
const analysisKey = () => JSON.stringify([S.pitch, S.thrMode, S.thr, S.split, S.height, Zmm(), S.polarity, S.bright]);

/* ---------------- state ---------------- */
const IM = [];            // { id, name, file, thumb, state:'queued'|'busy'|'done'|'fail', why, cal, res, q, prev, key }
let uid = 0, geo = null;
const worker = new Worker('worker.js');
const pending = new Map();
worker.onmessage = e => { const cb = pending.get(e.data.id); if (cb) { pending.delete(e.data.id); cb(e.data); } };
const runWorker = (msg, transfer) => new Promise(res => { pending.set(msg.id, res); worker.postMessage(msg, transfer); });

/* ---------------- helpers ---------------- */
let toastT = 0;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 4200); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = v => !isFinite(v) ? '–' : v >= 1000 ? Math.round(v).toLocaleString() : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
const fmt2 = v => !isFinite(v) ? '–' : Number(v.toPrecision(2)).toLocaleString();   // two significant figures, for estimates
const fpct = v => !isFinite(v) ? '–' : v >= 10 ? v.toFixed(1) : v >= 0.1 ? v.toFixed(2) : v > 0 ? v.toPrecision(2) : '0';

async function decode(file) {
  let src, w, h;
  try { src = await createImageBitmap(file); w = src.width; h = src.height; }
  catch (e) { src = await new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('decode')); im.src = u; }); w = src.naturalWidth; h = src.naturalHeight; }
  const s = Math.min(1, Math.sqrt(MAXPIX / (w * h))), W = Math.round(w * s), H = Math.round(h * s);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, W, H);
  if (src.close) src.close();
  return { canvas: c, w: W, h: H, scaled: s < 1 };
}
function thumbOf(canvas) { const t = document.createElement('canvas'), tw = 160; t.width = tw; t.height = Math.round(tw * canvas.height / canvas.width); t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.7); }
function previewOf(canvas, res) {
  const [x0, y0, cw, ch] = res.crop, pad = Math.round(0.08 * Math.max(cw, ch));
  const X0 = Math.max(0, x0 - pad), Y0 = Math.max(0, y0 - pad), X1 = Math.min(canvas.width, x0 + cw + pad), Y1 = Math.min(canvas.height, y0 + ch + pad);
  const s = Math.min(1, 2000 / Math.max(X1 - X0, Y1 - Y0)), p = document.createElement('canvas');
  p.width = Math.round((X1 - X0) * s); p.height = Math.round((Y1 - Y0) * s);
  p.getContext('2d').drawImage(canvas, X0, Y0, X1 - X0, Y1 - Y0, 0, 0, p.width, p.height);
  return { canvas: p, x0: X0, y0: Y0, s };
}

/* ---------------- processing queue ---------------- */
let busy = false;
async function pump() {
  if (busy) return; const r = IM.find(r => r.state === 'queued'); if (!r) { renderAll(); return; }
  busy = true; r.state = 'busy'; renderImages();
  try {
    const d = await decode(r.file);
    if (!r.thumb) r.thumb = thumbOf(d.canvas);
    const img = d.canvas.getContext('2d').getImageData(0, 0, d.w, d.h);
    // a photo keeps the mode and reference it was taken with, so switching mode later does not disturb earlier photos
    if (!r.cfg) { const ro0 = refObj(); if (quick() && S.ref === 'custom' && !(ro0.d > 0)) throw new Error('enter the diameter of the reference object first'); r.cfg = { q: quick(), ro: ro0, mosaic: mosaicOn() }; }
    if (r.blank && r.cfg.ro) throw new Error('blankcoin');
    const q = r.cfg.q, ro = r.cfg.ro;
    const opts = { pitch: +S.pitch, polarity: S.polarity, brightThr: (+S.bright || 15) / 100, thrMode: S.thrMode, thr: +S.thr, split: S.split, heightZmm: !q && !r.cfg.mosaic && S.height ? Zmm() : 0, maxSizeUm: S.max > 0 ? Math.max(+S.max, 500) : q ? 5000 : 2500,
      quick: q, mosaic: !!r.cfg.mosaic, coinDia: ro ? ro.d : 0, coinThick: ro ? ro.t : 0 };
    const key = analysisKey();
    const out = await runWorker({ id: ++uid, rgba: img.data.buffer, w: d.w, h: d.h, opts }, [img.data.buffer]);
    if (!IM.includes(r)) { busy = false; pump(); return; }
    if (out.ok) { if (out.cal.kind === 'mosaic') {   // where this close-up sits on the card (mm), and every particle's place there
        const P = window.PF; r.foot = out.res.roiPoly.map(p => P.toPlane(out.cal, p[0], p[1])); for (const p of out.res.parts) { const c = P.toPlane(out.cal, p.cx, p.cy); p.X = c[0]; p.Y = c[1]; } }
      Object.assign(r, { state: 'done', cal: out.cal, res: out.res, q: out.q, key, why: '', quick: q, mosaic: out.cal.kind === 'mosaic', refName: ro ? ro.name : 'Reference card', minUm: QUICK_MIN_PX * out.cal.umPerPx * (out.res.f || 1) }); r.prev = previewOf(d.canvas, out.res); r.scaled = d.scaled;
      r.frame = frameOf(out.cal); if (r.frame) for (const p of out.res.parts) { const c = window.PF.toPlane(out.cal, p.cx, p.cy), uv = r.frame.uv(c[0], c[1]); p.U = uv[0]; p.V = uv[1]; }
      if (r.blank && r.frame) { r.use = false; storeBlank(r); toast(`Empty grid recorded: ${out.res.parts.length} mark${out.res.parts.length === 1 ? '' : 's'} will be ignored`); } }
    else Object.assign(r, { state: 'fail', why: out.why, key });
  } catch (e) { Object.assign(r, { state: 'fail', why: e.message === 'blankcoin' ? 'An empty-grid photo needs the card or tray. Choose the printed card, Stitch close-ups or Precise first.' : /diameter/.test(e.message || '') ? 'Quick estimate: ' + e.message + '.' : 'Could not open this photo (' + (e.message || e) + '). Try JPEG.' }); }
  busy = false; renderAll(); pump();
}
function addFiles(files, blank) {
  const list = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp|tiff?)$/i.test(f.name));
  if (!list.length) return;
  for (const f of list) IM.push({ id: ++uid, name: f.name || ('Photo ' + (IM.length + 1)), file: f, state: 'queued', blank: !!blank });
  toast(`Analysing ${list.length} photo${list.length > 1 ? 's' : ''}…`);
  renderImages(); pump();
}
// Demo photos shipped with the app. Each carries the mode and reference it was made for, like a photo taken in that mode.
const DEMOS = [
  { file: 'card_real', short: 'Card demo (real photo)', title: 'Real photo: reference card', text: 'Crushed granules on a printed XL card, hand-held phone. Quick estimate.', cfg: () => ({ q: true, ro: null, mosaic: false }) },
  { file: 'tray_synthetic', short: 'Tray demo (synthetic)', title: 'Synthetic: stand tray, window L', text: '90 salt-like crystals of known size, 100 to 1500 µm, backlit as the stand sees them. Precise mode.', cfg: () => ({ q: false, ro: null, mosaic: false }) },
  { file: 'coin_synthetic', short: 'Coin demo (synthetic)', title: 'Synthetic: US quarter as reference', text: '154 irregular granules, 300 to 2600 µm, sprinkled beside a quarter, camera tilted 12°. Quick estimate.', cfg: () => ({ q: true, ro: window.PF.COINS.us_quarter, mosaic: false }) }
];
async function addDemo(d) {
  const name = d.short;
  if (IM.some(r => r.name === name)) { toast('That demo photo is already in Photos.'); return; }
  toast('Loading demo photo…');
  try {
    const res = await fetch(`demo/${d.file}.jpg`); if (!res.ok) throw new Error(res.status);
    const f = new File([await res.blob()], d.file + '.jpg', { type: 'image/jpeg' });
    IM.push({ id: ++uid, name, file: f, state: 'queued', cfg: d.cfg(), demo: true });
    toast('Analysing demo photo… see Photos, then Results.'); renderImages(); pump();
  } catch (e) { toast('Could not load the demo photo. It needs a connection the first time.'); }
}
function reanalyse() { const k = analysisKey(); let n = 0; for (const r of IM) if (r.key !== k && r.state !== 'busy') { r.state = 'queued'; n++; } if (n) { toast(`Re-analysing ${n} photo${n > 1 ? 's' : ''}…`); pump(); } else renderAll(); }

/* ---------------- derived results ---------------- */
const usedPhotos = () => IM.filter(r => r.state === 'done' && r.use !== false && !r.blank);

/* ---------------- empty-grid photos: known marks to ignore ---------------- */
// A photo of the empty card or tray records where its blemishes are (specks in the paper, printing flaws). Positions are kept
// in a frame fixed to the sample window: millimetres from its centre, long side along u. A stitching close-up knows which way
// round the card is; any other photo may be turned 180 degrees, so both ways are tried when matching.
let BL = {}; try { BL = JSON.parse(localStorage.getItem('pf.blanks') || '{}') || {}; } catch (e) {}
const saveBL = () => { try { localStorage.setItem('pf.blanks', JSON.stringify(BL)); } catch (e) {} };
function frameOf(cal) {
  if (!cal || cal.kind === 'coin' || !cal.roi) return null;
  const [x0, x1, y0, y1] = cal.roi, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hand = cal.H[0] * cal.H[4] - cal.H[1] * cal.H[3] < 0 ? -1 : 1, wide = x1 - x0 >= y1 - y0;
  const W = Math.max(x1 - x0, y1 - y0), Hh = Math.min(x1 - x0, y1 - y0);
  return { abs: cal.kind === 'mosaic', key: `${Math.round(W)}x${Math.round(Hh)}|${cal.polarity}`, label: `${Math.round(W)} × ${Math.round(Hh)} mm area, ${cal.polarity === 'bright' ? 'dark' : 'light'} background`,
    uv: (X, Y) => { const dx = X - cx, dy = (Y - cy) * hand; return wide ? [dx, dy] : [dy, -dx]; } };
}
function storeBlank(r) {   // called when an empty-grid photo has been analysed
  const marks = r.res.parts.map(p => [+p.U.toFixed(3), +p.V.toFixed(3), Math.round(p.ecd)]).slice(0, 4000), old = BL[r.frame.key];
  if (old && old.abs && r.frame.abs) {   // further close-ups of the same card add to the map
    const all = old.marks.slice(); for (const m of marks) if (!all.some(q => Math.hypot(q[0] - m[0], q[1] - m[1]) < 0.1)) all.push(m);
    BL[r.frame.key] = { ...old, marks: all.slice(0, 4000), date: new Date().toISOString().slice(0, 10) }; }
  else BL[r.frame.key] = { label: r.frame.label, abs: r.frame.abs, marks, date: new Date().toISOString().slice(0, 10) };
  saveBL(); renderBlanks();
}
// Flag particles that sit where the empty grid already had a mark of similar size.
function applyBlank(r) {
  r.nMark = 0; const bl = r.frame && S.blank !== false ? BL[r.frame.key] : null; if (!bl || !bl.marks.length) return;
  const cell = 1, grid = new Map(); for (const m of bl.marks) { const k = Math.floor(m[0] / cell) + ',' + Math.floor(m[1] / cell); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(m); }
  const res = r.cal.umPerPx * (r.res.f || 1) / 1000;
  const hit = (u, v, ecd) => { const gx = Math.floor(u / cell), gy = Math.floor(v / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const m of grid.get((gx + dx) + ',' + (gy + dy)) || []) { const q = ecd / m[2]; if (q > 0.4 && q < 2.5 && Math.hypot(m[0] - u, m[1] - v) < Math.max(0.12, 0.5 * m[2] / 1000, 4 * res)) return true; }
    return false; };
  let best = null; for (const s of (bl.abs && r.frame.abs ? [1] : [1, -1])) { const hits = r.res.parts.filter(p => hit(s * p.U, s * p.V, p.ecd)); if (!best || hits.length > best.length) best = hits; }
  for (const p of best) if (p.status !== 'edge') { p.status = 'mark'; r.nMark++; }
}
function renderBlanks() {
  const keys = Object.keys(BL), el = $('#blankList'); if (!el) return;
  el.innerHTML = keys.length ? keys.map(k => `<li><span class="meta"><b>${esc(BL[k].label)}</b><span class="hint">${BL[k].marks.length} mark${BL[k].marks.length === 1 ? '' : 's'} recorded · ${esc(BL[k].date)}</span></span><button class="btn sm" data-rmblank="${esc(k)}" type="button">Remove</button></li>`).join('') : '<li class="hint">No empty-grid photo recorded yet.</li>';
  $('#btnBlank').textContent = keys.length ? `Empty-grid photo (${keys.length} recorded)` : 'Photograph the empty grid (ignore marks)';
  $('#sBlank').checked = S.blank !== false;
}   // photos that feed the Results tab
// Stitched close-ups: a particle seen in two overlapping photos is kept once (from the sharper photo).
function dedupe() {
  const ms = IM.filter(r => r.state === 'done' && r.mosaic && r.use !== false).sort((p, q) => p.cal.umPerPx - q.cal.umPerPx), cell = 1, grid = new Map();
  for (const r of ms) { const mine = [];
    for (const p of r.res.parts) { if (p.status === 'edge') continue; let dup = false; const gx = Math.floor(p.X / cell), gy = Math.floor(p.Y / cell);
      for (let dx = -1; dx <= 1 && !dup; dx++) for (let dy = -1; dy <= 1 && !dup; dy++) for (const q of grid.get((gx + dx) + ',' + (gy + dy)) || []) if (Math.hypot(q.X - p.X, q.Y - p.Y) < Math.max(0.06, 0.35 * Math.max(q.ecd, p.ecd) / 1000)) { dup = true; break; }
      if (dup) p.status = 'dup'; else mine.push([gx + ',' + gy, p]); }
    for (const [k, p] of mine) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); } }   // added after the photo is done, so a photo never de-duplicates against itself
}
// How much of the card's open area the selected close-ups cover: 0.5 mm cells, each photo's footprint as a polygon in card mm.
function mosaicCoverage() {
  const ms = IM.filter(r => r.state === 'done' && r.mosaic && r.use !== false); if (!ms.length) return null;
  const [x0, x1, y0, y1] = ms[0].cal.box, st = 0.5, nx = Math.round((x1 - x0) / st), ny = Math.round((y1 - y0) / st), cnt = new Uint8Array(nx * ny);
  const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  for (const r of ms) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (inside(r.foot, x0 + (i + 0.5) * st, y0 + (j + 0.5) * st)) cnt[j * nx + i]++;
  let cov = 0; for (let k = 0; k < cnt.length; k++) if (cnt[k]) cov++;
  return { ms, box: [x0, x1, y0, y1], st, nx, ny, cnt, frac: cov / cnt.length };
}
function mosaicSvg(m) {
  const [x0, x1, y0, y1] = m.box, W = x1 - x0, Hh = y1 - y0, pad = 3; let s = `<svg viewBox="${-pad} ${-pad} ${W + 2 * pad} ${Hh + 2 * pad}" style="width:100%;display:block" role="img" aria-label="Coverage of the open area">`;
  s += `<rect x="0" y="0" width="${W}" height="${Hh}" fill="#e5484d" fill-opacity=".35"/>`;                      // anything left showing red is not covered yet
  let d = ''; for (let j = 0; j < m.ny; j++) for (let i = 0; i < m.nx; i++) if (m.cnt[j * m.nx + i]) d += `M${i * m.st} ${j * m.st}h${m.st}v${m.st}h${-m.st}z`;
  s += `<path d="${d}" fill="#2bb673" fill-opacity=".55"/>`;
  m.ms.forEach(r => { const n = IM.indexOf(r) + 1, pts = r.foot.map(p => `${(p[0] - x0).toFixed(2)},${(p[1] - y0).toFixed(2)}`).join(' '); let cx = 0, cy = 0; for (const p of r.foot) { cx += p[0] - x0; cy += p[1] - y0; } cx /= r.foot.length; cy /= r.foot.length;
    s += `<polygon points="${pts}" fill="none" stroke="#0f6fae" stroke-width=".35"/><circle cx="${cx}" cy="${cy}" r="2.2" fill="#0f6fae"/><text x="${cx}" y="${cy + 1}" font-size="2.8" text-anchor="middle" fill="#fff" font-weight="700">${n}</text>`; });
  return s + `<rect x="0" y="0" width="${W}" height="${Hh}" fill="none" stroke="currentColor" stroke-width=".4"/></svg>`;
}
function renderMosaic() {
  const m = mosaicCoverage(), full = m && m.frac >= 0.995;
  const html = !m ? '' : `<div style="margin-top:10px"><b style="color:var(--${full ? 'good' : 'warn'})">${full ? 'Whole open area covered' : `Open area covered: ${Math.floor(100 * m.frac)} %`}</b> <span class="hint">· ${m.ms.length} close-up${m.ms.length > 1 ? 's' : ''}${full ? '' : ' · red = not photographed yet'}</span>${mosaicSvg(m)}<span class="hint">Card as printed, seen from above. Numbers are the photos in the Photos list.</span></div>`;
  for (const id of ['#mosaicMap', '#mosaicMap2']) { const el = $(id); if (el) { el.innerHTML = html; el.hidden = !m; } }
  return m;
}
function derive() {
  const all = []; let anyMosaic = false;
  for (const r of IM) { if (r.state !== 'done') continue;
    r.cut = Math.max(+S.min || 0, r.minUm || 0);     // ignore below the user's threshold or what this photo can resolve, whichever is larger
    for (const p of r.res.parts) {
      p.size = S.measure === 'ecd' ? p.ecd : S.measure === 'fmin' ? p.fmin : p.fmax;
      p.vol = S.shape === 'sphere' ? Math.PI / 6 * p.ecd ** 3 : Math.PI / 6 * p.fmax * p.fmin * p.fmin;
      p.status = p.edge ? 'edge' : (p.clump && S.clumps !== false) ? 'clump' : p.size < r.cut ? 'fine' : (S.max > 0 && p.size > S.max) ? 'coarse' : 'ok';
      if (r.blank) p.status = 'mark';
      p.img = r.name; }
    if (r.blank) { r.nClump = 0; r.clumpFrac = 0; r.cover = 0; r.crowded = false; r.nMark = r.res.parts.length; continue; }
    applyBlank(r);
    if (r.mosaic) anyMosaic = true;
    // crowding: how much of the sample area is covered, and how much of the particle area sits in clumps that could not be separated
    let aAll = 0, aCl = 0, nCl = 0; for (const p of r.res.parts) { if (p.edge || p.status === 'mark') continue; aAll += p.areaUm2; if (p.clump) { aCl += p.areaUm2; nCl++; } }
    r.nClump = nCl; r.clumpFrac = aAll ? aCl / aAll : 0; r.cover = r.res.coverage || 0; r.crowded = r.cover > 0.25 || r.clumpFrac > 0.2; }
  if (anyMosaic) dedupe();
  for (const r of IM) if (r.state === 'done' && r.use !== false) for (const p of r.res.parts) if (p.status === 'ok') all.push(p);
  return all;
}

/* ---------------- rendering ---------------- */
function renderAll() { renderImages(); renderResults(); renderMosaic(); }
function renderImages() {
  derive();
  const ul = $('#imgList'); $('#imgEmpty').hidden = IM.length > 0;
  $('#navCount').textContent = IM.length ? `(${IM.length})` : '';
  const done = IM.filter(r => r.state === 'done');
  const nOk = done.reduce((a, r) => a + r.res.parts.filter(p => p.status === 'ok').length, 0);
  $('#imgSummary').textContent = IM.length ? `${done.length}/${IM.length} analysed · ${nOk.toLocaleString()} particles` : '';
  ul.innerHTML = IM.map((r, i) => {
    let badge = '', line = '';
    if (r.state === 'queued') { badge = '<span class="badge busy">Queued</span>'; }
    else if (r.state === 'busy') { badge = '<span class="badge busy">Analysing…</span>'; }
    else if (r.state === 'fail') { badge = '<span class="badge bad">No result</span>'; line = esc(r.why); }
    else { const q = r.q, lv = q.level, n = r.res.parts.filter(p => p.status === 'ok').length;
      badge = `<span class="badge ${lv}">${lv === 'good' ? 'Good' : lv === 'warn' ? 'Check' : 'Too coarse'}</span>`;
      line = `Window ${r.cal.window} · ${r.cal.umPerPx.toFixed(2)} µm/px · ${n} counted · sizes from ${fmt2(r.cut)} µm`;
      if (r.quick) { badge = '<span class="badge busy">Estimate</span>'; line = `${esc(r.cal.kind === 'coin' ? r.refName : 'Card ' + r.cal.window)} · ${r.cal.umPerPx.toFixed(1)} µm/px · ${n} counted · sizes from ${fmt2(r.cut)} µm`; }
      if (r.mosaic) { const nd = r.res.parts.filter(p => p.status === 'dup').length; line = `Close-up ${i + 1} · ${r.cal.umPerPx.toFixed(2)} µm/px · ${n} counted${nd ? ` · ${nd} already in another photo` : ''} · sizes from ${fmt2(r.cut)} µm`; }
      if (r.blank) { badge = '<span class="badge busy">Empty grid</span>'; line = `${r.res.parts.length} mark${r.res.parts.length === 1 ? '' : 's'} recorded · not part of the results`; }
      else if (r.nMark) line += ` · ${r.nMark} known mark${r.nMark > 1 ? 's' : ''} ignored`;
      if (r.nClump && S.clumps !== false) line += ` · ${r.nClump} clump${r.nClump > 1 ? 's' : ''} left out`;
      if (r.crowded) { badge = '<span class="badge warn">Crowded</span>'; line += ` · <b>${r.cover > 0.25 ? Math.round(100 * r.cover) + ' % covered' : Math.round(100 * r.clumpFrac) + ' % of the sample is in piles'}: spread thinner</b>`; }
      if (r.use === false) line += ' · <b>not in results</b>'; }
    return `<li data-i="${i}">${r.thumb ? `<img src="${r.thumb}" alt="">` : '<img alt="">'}<div class="meta"><b>${esc(r.name)}</b><span class="hint">${line}</span></div>${badge}<button class="btn sm" data-rm="${i}" type="button" aria-label="Remove">✕</button></li>`;
  }).join('');
}
function renderResults() {
  const all = derive(), mass = S.basis === 'mass';
  const doneAll = IM.filter(r => r.state === 'done' && !r.blank), done = usedPhotos();
  $('#resN').textContent = doneAll.length ? `${all.length.toLocaleString()} particles · ${done.length} of ${doneAll.length} photo${doneAll.length > 1 ? 's' : ''}` : '';
  // which photos these results are for, each with its own count and median, and a tick box to leave it out
  $('#resPhotosCard').hidden = !doneAll.length;
  $('#resPhotosTitle').textContent = !doneAll.length ? '' : done.length === doneAll.length ? (doneAll.length > 1 ? `Results for all ${doneAll.length} photos` : 'Results for this photo') : `Results for ${done.length} of ${doneAll.length} photos`;
  $('#resPhotosBtns').hidden = doneAll.length < 2;
  $('#resPhotos').innerHTML = IM.map((r, i) => { if (r.state !== 'done' || r.blank) return '';
    const sz = r.res.parts.filter(p => p.status === 'ok').map(p => p.size).sort((x, y) => x - y), md = sz.length ? sz[sz.length >> 1] : NaN;
    return `<li><label><input type="checkbox" data-use="${i}" ${r.use !== false ? 'checked' : ''}>${r.thumb ? `<img src="${r.thumb}" alt="">` : ''}<span class="meta"><b>${esc(r.name)}</b><span class="hint">${sz.length} counted${sz.length ? ` · median ${r.quick ? '≈ ' + fmt2(md) : fmt(md)} µm` : ''} · sizes from ${fmt2(r.cut)} µm</span></span></label><button class="btn sm" data-view="${i}" type="button">View</button></li>`; }).join('');
  // smallest measurable size and the ignore threshold
  $('#sizeLimits').hidden = !done.length;
  if (done.length) { const worst = done.reduce((w, r) => r.minUm > w.minUm ? r : w), nFine = done.reduce((s, r) => s + r.res.parts.filter(p => p.status === 'fine').length, 0), cut = Math.max(...done.map(r => r.cut));
    $('#minInfo').innerHTML = `Smallest measurable size: <b>${fmt2(worst.minUm)} µm</b> (${QUICK_MIN_PX} pixels across at ${(worst.minUm / QUICK_MIN_PX).toFixed(1)} µm per pixel${done.length > 1 ? ', coarsest selected photo' : ''}). Sizes are most reliable above about ${fmt2(worst.minUm * 20 / QUICK_MIN_PX)} µm (20 pixels). Move closer, or use the stand and tray, to measure smaller particles.`;
    if (document.activeElement !== $('#rMin')) $('#rMin').value = S.min;
    const nCl = S.clumps !== false ? done.reduce((s, r) => s + (r.nClump || 0), 0) : 0, crowd = done.filter(r => r.crowded);
    $('#crowdInfo').hidden = !(nCl || crowd.length);
    $('#crowdInfo').innerHTML = (crowd.length ? `<b style="color:var(--warn)">${crowd.length === done.length ? (done.length > 1 ? 'These photos are' : 'This photo is') : crowd.length + ' of the selected photos are'} crowded</b> (up to ${Math.round(100 * Math.max(...crowd.map(r => r.clumpFrac)))} % of the particle area sits in piles or touching groups, which are left out). Only the grains lying apart are measured, and those may not represent the whole sample. Spread a thinner layer, aiming for under about 15 % covered, and retake. ` : '') + (nCl ? `${nCl.toLocaleString()} clump${nCl > 1 ? 's' : ''} that could not be separated ${nCl > 1 ? 'were' : 'was'} left out (red in the photo view).` : '');
    const nMk = done.reduce((s, r) => s + (r.nMark || 0), 0);
    $('#markInfo').hidden = !nMk; $('#markInfo').textContent = nMk ? `${nMk.toLocaleString()} known mark${nMk > 1 ? 's' : ''} on the grid ignored (from the empty-grid photo; blue in the photo view).` : '';
    $('#minEffect').innerHTML = `Now ignoring everything under <b>${fmt2(cut)} µm</b>${cut > (+S.min || 0) ? ' (your threshold is below what these photos can measure, so the measurable limit applies)' : ''} · ${nFine.toLocaleString()} detected particle${nFine === 1 ? '' : 's'} ignored as too small.`; }
  const ms = all.map(p => p.vol), st = core().stats(all.map(p => p.size), ms, S.bins);
  window._st = st;
  const tiles = $('#tiles');
  if (!st) { tiles.innerHTML = `<div class="empty" style="grid-column:1/-1">${doneAll.length && !done.length ? 'No photos selected. Tick at least one photo above.' : doneAll.length ? 'No particles counted in the selected photos.' : 'Results appear here once a photo is analysed.'}</div>`; $('#hist').innerHTML = $('#cum').innerHTML = ''; $('#classTable').innerHTML = ''; $('#accLine').textContent = ''; renderHistory(); return; }
  const b = mass ? st.mass : st.number;
  const qs = done.filter(r => r.quick), isQ = qs.length > 0;
  const T = (k, v, u = 'µm') => `<div class="tile"><div class="k">${k}</div><div class="v">${isQ && u === 'µm' ? '≈ ' + fmt2(v) : fmt(v)}</div><div class="u">${u}</div></div>`;
  tiles.innerHTML = T('D10', b.d10) + T('D50', b.d50) + T('D90', b.d90) + T('Span', b.span, '(D90−D10)/D50') + T(mass ? 'D[4,3]' : 'Mean', mass ? st.d43 : st.number.mean) + T('D[3,2]', st.d32);
  const um = done.map(r => r.cal.umPerPx).sort((a, b) => a - b), est = done.map(r => r.q.est200pct).sort((a, b) => a - b);
  const worst = done.reduce((w, r) => r.q.level === 'bad' ? 'bad' : r.q.level === 'warn' && w !== 'bad' ? 'warn' : w, 'good');
  if (isQ) { const eff = qs.map(r => r.minUm / QUICK_MIN_PX).sort((a, b) => a - b), e = eff[eff.length >> 1], coin = qs.some(r => r.cal.kind === 'coin');
    const err = Math.hypot(50 * e / b.d50, coin ? 3 : 1.5), mn = Math.max(...qs.map(r => r.cut));
    $('#accLine').innerHTML = `<b>Quick estimate</b> · scale ${um[0].toFixed(1)}–${um[um.length - 1].toFixed(1)} µm/px · typical error ≈ ±${err < 10 ? err.toFixed(0) : Number(err.toPrecision(1))} % at D50 · nothing under ${fmt2(mn)} µm is sized, so fines are missing from these numbers`; }
  else $('#accLine').innerHTML = `Scale ${um[0].toFixed(2)}–${um[um.length - 1].toFixed(2)} µm/px · expected single-particle error at 200 µm ≈ ±${est[est.length >> 1].toFixed(1)} %` + (worst !== 'good' ? ` · <b style="color:var(--${worst})">some photos need checking (Photos tab)</b>` : '');
  $('#histTitle').textContent = `Share of ${mass ? 'volume' : 'count'} per size class (${S.measure === 'ecd' ? 'ECD' : S.measure === 'fmin' ? 'Feret min' : 'Feret max'})`;
  renderHist(st, mass); renderCum(st); renderClassTable(st); renderHistory();
}
function core() { return window.PF; }
function xmap(st, x0, x1) { const lo = st.edges[0], hi = st.edges[st.edges.length - 1];
  return st.log ? v => x0 + (Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) * (x1 - x0) : v => x0 + (v - lo) / (hi - lo) * (x1 - x0); }
function xticks(st) { const lo = st.edges[0], hi = st.edges[st.edges.length - 1], out = [];
  if (st.log) { for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const k of [1, 2, 5]) { const v = k * 10 ** e; if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v); } }
  else { const step = (hi - lo) / 5; for (let v = lo; v <= hi + 1e-9; v += step) out.push(+v.toPrecision(3)); }
  return out; }
// sieve designations under the size axis, wherever there is room for the label
function sieveTicks(st, X, y) { let s = '', last = -1e9; for (const b of st.bins.concat([{ lo: st.edges[st.edges.length - 1], loName: st.bins[st.bins.length - 1].hiName }])) { const x = X(b.lo); if (!b.loName || x - last < 30) continue; last = x;
    s += `<line x1="${x}" x2="${x}" y1="${y - 26}" y2="${y - 21}" stroke="var(--mute)"/><text x="${x}" y="${y}" text-anchor="middle" style="font-size:10px">${b.loName.replace('No. ', '#')}</text>`; } return s; }
function renderHist(st, mass) {
  const W = 600, H = st.sieve ? 256 : 240, m = { l: 40, r: 10, t: 10, b: st.sieve ? 50 : 34 }, X = xmap(st, m.l, W - m.r);
  const vals = st.bins.map(b => mass ? b.mp : b.np), ymax = Math.max(...vals) * 1.1 || 1, Y = v => H - m.b - v / ymax * (H - m.t - m.b);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}">`;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) { const v = ymax * t; s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l - 4}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(0)}%</text>`; }
  st.bins.forEach((b, i) => { const x0 = X(b.lo) + 1, x1 = X(b.hi) - 1; s += `<rect x="${x0}" y="${Y(vals[i])}" width="${Math.max(1, x1 - x0)}" height="${H - m.b - Y(vals[i])}" fill="var(--accent)" rx="2"/>`; });
  for (const t of xticks(st)) s += `<text x="${X(t)}" y="${H - m.b + 16}" text-anchor="middle">${fmt(t)}</text>`;
  if (st.sieve) s += sieveTicks(st, X, H - m.b + 30);
  s += `<text x="${(m.l + W - m.r) / 2}" y="${H - 2}" text-anchor="middle">${st.sieve ? 'sieve opening (µm) and US sieve number' : 'size (µm)'}</text></svg>`;
  $('#hist').innerHTML = s;
  if (document.activeElement !== $('#rBins')) $('#rBins').value = S.bins;
  $('#sieveNote').hidden = !st.sieve;
  $('#sieveNote').innerHTML = st.sieve ? `Classes are US standard sieve openings (ASTM E11). To compare with a sieve analysis, show <b>volume</b> (sieving reports weight) and measure by <b>Feret min</b> (Settings → size measure), the closest image equivalent of the mesh a grain passes.${S.measure === 'fmin' ? '' : ' Currently measuring by ' + (S.measure === 'ecd' ? 'ECD' : 'Feret max') + '.'} Image and sieve sizes still differ by a few percent for irregular grains.` : '';
}
function renderCum(st) {
  const W = 600, H = 240, m = { l: 40, r: 10, t: 10, b: 34 }, X = xmap(st, m.l, W - m.r), Y = v => H - m.b - v / 100 * (H - m.t - m.b);
  const line = (key, col, dash) => { let d = `M${X(st.edges[0])},${Y(0)}`; for (const b of st.bins) d += `L${X(b.hi)},${Y(b[key])}`; return `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" ${dash ? 'stroke-dasharray="6 4"' : ''}/>`; };
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}">`;
  for (const v of [0, 10, 50, 90, 100]) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l - 4}" y="${Y(v) + 4}" text-anchor="end">${v}%</text>`;
  s += line('cnp', 'var(--accent)') + line('cmp', '#d9822b', true);
  for (const t of xticks(st)) s += `<text x="${X(t)}" y="${H - m.b + 16}" text-anchor="middle">${fmt(t)}</text>`;
  s += `<text x="${m.l + 8}" y="${m.t + 12}" style="fill:var(--accent)">— count</text><text x="${m.l + 80}" y="${m.t + 12}" style="fill:#d9822b">-- volume</text>`;
  s += `<text x="${(m.l + W - m.r) / 2}" y="${H - 2}" text-anchor="middle">size (µm)</text></svg>`;
  $('#cum').innerHTML = s;
}
function renderClassTable(st) {
  if (st.sieve) { $('#classTable').innerHTML = `<tr><th>Passing</th><th>Retained on</th><th>µm</th><th>Count</th><th>% count</th><th>% vol</th><th>Cum % passing (vol)</th></tr>` +
    st.bins.map(b => `<tr><td>${b.hiName || fmt(b.hi) + ' µm'}</td><td>${b.loName || fmt(b.lo) + ' µm'}</td><td>${fmt(b.lo)}–${fmt(b.hi)}</td><td>${b.cnt}</td><td>${fpct(b.np)}</td><td>${fpct(b.mp)}</td><td>${fpct(b.cmp)}</td></tr>`).join(''); return; }
  $('#classTable').innerHTML = `<tr><th>Class (µm)</th><th>Count</th><th>% count</th><th>% vol</th><th>Cum % vol</th></tr>` +
    st.bins.map(b => `<tr><td>${fmt(b.lo)}–${fmt(b.hi)}</td><td>${b.cnt}</td><td>${fpct(b.np)}</td><td>${fpct(b.mp)}</td><td>${fpct(b.cmp)}</td></tr>`).join('');
}

/* ---------------- viewer ---------------- */
const V = { r: null, s: 1, tx: 0, ty: 0, mode: 'outlines', ptrs: new Map(), last: null };
function openViewer(i) {
  const r = IM[i]; if (!r) return;
  if (r.state !== 'done') { if (r.state === 'fail') toast(r.why); return; }
  V.r = r; $('#viewer').hidden = false; $('#vTitle').textContent = r.name;
  const c = r.cal, q = r.q, n = r.res.parts.filter(p => p.status === 'ok').length, ne = r.res.parts.filter(p => p.status === 'edge').length;
  const lg = `<div class="legend"><span><i style="background:${OVC.ok}"></i>Counted</span><span><i style="background:${OVC.fine}"></i>Ignored (under ${fmt2(r.cut)} µm)</span><span><i style="background:${OVC.coarse}"></i>Above max</span><span><i style="background:${OVC.edge}"></i>Cut by edge</span>${r.nMark ? `<span><i style="background:${OVC.mark}"></i>${r.blank ? 'Mark on the empty grid' : 'Known mark, ignored'}</span>` : ''}${r.mosaic ? `<span><i style="background:${OVC.dup}"></i>Counted in another photo</span>` : ''}${r.nClump && S.clumps !== false ? `<span><i style="background:${OVC.clump}"></i>Clump, left out</span>` : ''}</div>${r.crowded ? `<b style="color:#ffc04d">Crowded: ${Math.round(100 * r.clumpFrac)} % of the particle area is in piles or touching groups (red), which are left out. Spread a thinner layer so particles sit apart.</b>` : ''}`;
  if (r.quick) $('#vInfo').innerHTML = `<b style="color:#8fd3ff">Quick estimate</b> · sizes from ${fmt2(r.minUm)} µm up<br>
   ${c.kind === 'coin' ? `Scale from ${esc(r.refName)} (red outline) · camera tilt ≈ ${c.tiltDeg.toFixed(0)}°${c.tiltDeg > 25 ? ' <b style="color:#ffc04d">– shoot from straighter above</b>' : ''}` : `Reference card ${c.window} · ${c.nDots} dots`} · ${c.umPerPx.toFixed(1)} µm/px · ${c.polarity === 'bright' ? 'light particles on dark' : 'dark particles on light'}<br>
   ${n} counted · ${ne} cut by the edge${r.scaled ? ' · photo downscaled to 16 MP' : ''}${lg}`;
  else $('#vInfo').innerHTML = `<b style="color:${q.level === 'good' ? '#4fd1a5' : q.level === 'warn' ? '#ffc04d' : '#ff6b77'}">${esc(q.msg)}</b><br>
   ${c.polarity === 'bright' ? 'Side-lit (bright on black)' : 'Backlit (dark on white)'} · Window ${c.window} · ${c.umPerPx.toFixed(3)} µm/px · ${c.nDots} dots · fit residual ${c.rmsUm.toFixed(1)} µm · edge blur ≈ ${isFinite(q.blurSigmaPx) ? q.blurSigmaPx.toFixed(1) : '–'} px · est. ±${q.est200pct.toFixed(1)} % at 200 µm<br>
   ${n} counted · ${ne} cut by the window edge${r.scaled ? ' · photo downscaled to 16 MP' : ''}
   <div class="legend"><span><i style="background:${OVC.ok}"></i>Counted</span><span><i style="background:${OVC.fine}"></i>Ignored (under ${fmt2(r.cut)} µm)</span><span><i style="background:${OVC.coarse}"></i>Above max</span><span><i style="background:${OVC.edge}"></i>Cut by edge</span>${r.nMark ? `<span><i style="background:${OVC.mark}"></i>${r.blank ? 'Mark on the empty grid' : 'Known mark, ignored'}</span>` : ''}${r.mosaic ? `<span><i style="background:${OVC.dup}"></i>Counted in another photo</span>` : ''}${r.nClump && S.clumps !== false ? `<span><i style="background:${OVC.clump}"></i>Clump, left out</span>` : ''}</div>${r.crowded ? `<b style="color:#ffc04d">Crowded: ${Math.round(100 * r.clumpFrac)} % of the particle area is in piles or touching groups (red), which are left out. Spread a thinner layer so particles sit apart.</b>` : ''}`;
  requestAnimationFrame(() => { fitViewer(); drawViewer(); });
}
function fitViewer() { const st = $('#vStage'), p = V.r.prev; V.s = Math.min(st.clientWidth / p.canvas.width, st.clientHeight / p.canvas.height); V.tx = (st.clientWidth - p.canvas.width * V.s) / 2; V.ty = (st.clientHeight - p.canvas.height * V.s) / 2; }
function drawViewer() {
  const st = $('#vStage'), cv = $('#vCanvas'), dpr = devicePixelRatio || 1, r = V.r; if (!r) return;
  cv.width = st.clientWidth * dpr; cv.height = st.clientHeight * dpr; cv.style.width = st.clientWidth + 'px'; cv.style.height = st.clientHeight + 'px';
  const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height);
  x.translate(V.tx, V.ty); x.scale(V.s, V.s); x.imageSmoothingEnabled = V.s < 2;
  const p = r.prev; x.drawImage(p.canvas, 0, 0);
  const T = (X, Y) => [(X - p.x0) * p.s, (Y - p.y0) * p.s];
  x.lineWidth = 2 / V.s; x.strokeStyle = '#ffd400'; x.setLineDash([8 / V.s, 6 / V.s]); x.beginPath();
  r.res.roiPoly.forEach((q, k) => { const [a, b] = T(q[0], q[1]); k ? x.lineTo(a, b) : x.moveTo(a, b); }); x.closePath(); x.stroke(); x.setLineDash([]);
  if (r.cal.coin) { const e = r.cal.coin, [a, b] = T(e.cx, e.cy); x.strokeStyle = '#ff5a5a'; x.beginPath(); x.ellipse(a, b, e.a * p.s, e.b * p.s, e.th, 0, 2 * Math.PI); x.stroke(); }
  if (V.mode === 'outlines') for (const pt of r.res.parts) { if (!pt.hull || pt.hull.length < 2) continue; x.strokeStyle = OVC[pt.status] || '#fff'; x.lineWidth = 1.6 / V.s; x.beginPath();
    pt.hull.forEach((q, k) => { const [a, b] = T(q[0], q[1]); k ? x.lineTo(a, b) : x.moveTo(a, b); }); x.closePath(); x.stroke();
    if (V.s * p.s > 0.6 && pt.status === 'ok') { const [a, b] = T(pt.cx, pt.cy); x.fillStyle = '#fff'; x.font = `${12 / V.s}px sans-serif`; x.textAlign = 'center'; x.fillText(fmt(pt.size), a, b + 4 / V.s); } }
}
function setupViewerGestures() {
  const st = $('#vStage');
  st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); V.ptrs.set(e.pointerId, [e.clientX, e.clientY]); V.last = null;
    const now = Date.now(); if (V.ptrs.size === 1 && now - (V.tap || 0) < 300) { const b = st.getBoundingClientRect(); zoomAt(V.s > 1.5 * fitScale() ? fitScale() / V.s : 3, e.clientX - b.left, e.clientY - b.top); } V.tap = now; });
  st.addEventListener('pointermove', e => { if (!V.ptrs.has(e.pointerId)) return; const prev = V.ptrs.get(e.pointerId); V.ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (V.ptrs.size === 1) { V.tx += e.clientX - prev[0]; V.ty += e.clientY - prev[1]; drawViewer(); }
    else if (V.ptrs.size === 2) { const [a, b] = [...V.ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), bb = st.getBoundingClientRect(), cx = (a[0] + b[0]) / 2 - bb.left, cy = (a[1] + b[1]) / 2 - bb.top;
      if (V.last) zoomAt(d / V.last, cx, cy); V.last = d; } });
  const up = e => { V.ptrs.delete(e.pointerId); V.last = null; };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('wheel', e => { e.preventDefault(); const b = st.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - b.left, e.clientY - b.top); }, { passive: false });
}
function fitScale() { const st = $('#vStage'), p = V.r.prev; return Math.min(st.clientWidth / p.canvas.width, st.clientHeight / p.canvas.height); }
function zoomAt(f, cx, cy) { const ns = Math.max(fitScale() * 0.5, Math.min(V.s * f, 12)); f = ns / V.s; V.tx = cx - (cx - V.tx) * f; V.ty = cy - (cy - V.ty) * f; V.s = ns; drawViewer(); }

/* ---------------- live alignment ---------------- */
const LV = { stream: null, timer: 0, busy: false };
async function openLive() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Live view needs camera access (https or the installed app).'); return; }
  $('#live').hidden = false; $('#lvHud').textContent = 'Starting camera…';
  try {
    LV.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
    const v = $('#lvVideo'); v.srcObject = LV.stream; await v.play();
    LV.timer = setInterval(liveTick, 600);
  } catch (e) { $('#lvHud').textContent = 'Camera unavailable: ' + (e.message || e); }
}
function closeLive() { clearInterval(LV.timer); if (LV.stream) LV.stream.getTracks().forEach(t => t.stop()); LV.stream = null; $('#live').hidden = true; }
async function liveTick() {
  if (LV.busy) return; const v = $('#lvVideo'); if (!v.videoWidth) return;
  LV.busy = true;
  const s = Math.min(1, 1100 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * s), h = Math.round(v.videoHeight * s);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0, w, h);
  const img = x.getImageData(0, 0, w, h);
  const out = await runWorker({ id: ++uid, kind: 'live', rgba: img.data.buffer, w, h, opts: { pitch: +S.pitch, polarity: S.polarity, mosaic: mosaicOn(), quick: quick(), coinDia: (refObj() || {}).d || 0, coinThick: (refObj() || {}).t || 0 } }, [img.data.buffer]);
  LV.busy = false; if ($('#live').hidden) return;
  const cv = $('#lvCanvas'), vw = cv.clientWidth, vh = cv.clientHeight, dpr = devicePixelRatio || 1; cv.width = vw * dpr; cv.height = vh * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, vw, vh);
  const k = Math.min(vw / w, vh / h), ox = (vw - w * k) / 2, oy = (vh - h * k) / 2;
  g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(vw / 2 - 20, vh / 2); g.lineTo(vw / 2 + 20, vh / 2); g.moveTo(vw / 2, vh / 2 - 20); g.lineTo(vw / 2, vh / 2 + 20); g.stroke();
  if (!out.ok) { $('#lvHud').innerHTML = `<b>Looking for the ${refObj() ? 'coin' : 'dot grid'}…</b><br>${esc(out.why || '')}`; return; }
  g.strokeStyle = '#ffd400'; g.lineWidth = 3; g.beginPath(); out.roiPoly.forEach((q, i) => { const X = ox + q[0] * k, Y = oy + q[1] * k; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.stroke();
  const umStill = out.fovWmm * 1000 / (+S.stillW || 4032), px200 = 200 / umStill, sig = out.edgeWidthPx / 2.56;
  if (quick()) { $('#lvHud').innerHTML = `${out.coin ? 'Reference object' : 'Card <b>' + out.window + '</b>'} found · field ≈ ${out.fovWmm.toFixed(0)} mm wide<br>Photo estimate ≈ ${umStill.toFixed(0)} µm/px → sizes from about <b>${fmt2(2 * QUICK_MIN_PX * umStill)} µm</b> up. Move closer to size smaller particles.`; return; }
  const verdict = px200 >= 20 ? '<b style="color:#4fd1a5">resolution OK</b>' : px200 >= 12 ? '<b style="color:#ffc04d">marginal – go closer / use window S + lens</b>' : '<b style="color:#ff6b77">too coarse – go closer or add a macro lens</b>';
  $('#lvHud').innerHTML = `Window <b>${out.window}</b> found · ${out.nDots} dots · field ≈ ${out.fovWmm.toFixed(1)} mm wide<br>
    Photo estimate ≈ ${umStill.toFixed(1)} µm/px → 200 µm ≈ ${px200.toFixed(0)} px · ${verdict}<br>
    Sharpness: ${sig < 1.6 ? 'sharp' : sig < 2.6 ? 'OK' : 'soft – tap to focus'} <span class="hint" style="color:#aaa">(preview is lower resolution than the photo)</span>`;
}

/* ---------------- export & history ---------------- */
function meta() { const d = new Date(); return { sample: $('#sampleName').value.trim() || 'Unnamed sample', date: d.toISOString(), geo }; }
async function deliver(name, text) {
  const blob = new Blob([text], { type: 'text/csv' });
  try { const f = new File([blob], name, { type: 'text/csv' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const fileBase = () => (meta().sample.replace(/[^\w\-]+/g, '_') || 'sample') + '_' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
function header() { const m = meta(); return [`# Particle Field export`, `# sample,${csvq(m.sample)}`, `# date,${m.date}`, m.geo ? `# location,${m.geo.lat.toFixed(6)},${m.geo.lon.toFixed(6)},±${Math.round(m.geo.acc)} m` : '', usedPhotos().some(r => r.mosaic) ? `# mode,stitched close-ups (overlaps counted once; open area covered ${Math.floor(100 * (mosaicCoverage() || { frac: 0 }).frac)} %)` : '', quick() ? `# mode,quick estimate (reference: ${refObj() ? refObj().name : 'printed card'}; sizes are approximate)` : '', `# tray pitch mm,${S.pitch}`, `# threshold,${S.thrMode}`, `# height correction mm,${S.height ? Zmm() : 'off'}`, `# size measure,${S.measure}`, `# photos,${usedPhotos().map(r => csvq(r.name)).join(' ')}`, `# ignored below um,${usedPhotos().length ? Math.max(...usedPhotos().map(r => r.cut)).toFixed(0) : S.min} (threshold ${S.min}; smallest measurable ${usedPhotos().length ? Math.max(...usedPhotos().map(r => r.minUm)).toFixed(0) : '-'})`, `# max um,${S.max || 'none'}`].filter(Boolean).join('\n'); }
const csvq = s => '"' + String(s).replace(/"/g, '""') + '"';
function expParts() {
  derive(); const rows = ['image,id,ecd_um,feret_min_um,feret_max_um,aspect,roundness,status,um_per_px,window,x_px,y_px'];
  for (const r of usedPhotos()) for (const p of r.res.parts) rows.push([csvq(r.name), p.id, p.ecd.toFixed(2), p.fmin.toFixed(2), p.fmax.toFixed(2), p.aspect.toFixed(3), p.round.toFixed(3), p.status, r.cal.umPerPx.toFixed(4), r.cal.window, p.cx.toFixed(1), p.cy.toFixed(1)].join(','));
  if (rows.length < 2) { toast('Nothing to export yet.'); return; }
  deliver(fileBase() + '_particles.csv', header() + '\n' + rows.join('\n'));
}
function expClasses() {
  const st = window._st; if (!st) { toast('Nothing to export yet.'); return; }
  const rows = ['class_lo_um,class_hi_um,' + (st.sieve ? 'retained_on_sieve,passing_sieve,' : '') + 'count,pct_count,pct_volume,cum_pct_count,cum_pct_volume', ...st.bins.map(b => [b.lo.toFixed(2), b.hi.toFixed(2), ...(st.sieve ? [csvq(b.loName), csvq(b.hiName)] : []), b.cnt, b.np.toFixed(3), b.mp.toFixed(3), b.cnp.toFixed(3), b.cmp.toFixed(3)].join(','))];
  const sum = ['', `# n,${st.n}`, `# count basis D10/D50/D90 um,${st.number.d10.toFixed(1)},${st.number.d50.toFixed(1)},${st.number.d90.toFixed(1)}`, `# volume basis D10/D50/D90 um,${st.mass.d10.toFixed(1)},${st.mass.d50.toFixed(1)},${st.mass.d90.toFixed(1)}`, `# D[3,2] um,${st.d32.toFixed(1)}`, `# D[4,3] um,${st.d43.toFixed(1)}`];
  deliver(fileBase() + '_classes.csv', header() + sum.join('\n') + '\n' + rows.join('\n'));
}
const H = { load() { try { return JSON.parse(localStorage.getItem('pf.history') || '[]'); } catch (e) { return []; } }, save(a) { try { localStorage.setItem('pf.history', JSON.stringify(a.slice(-200))); } catch (e) {} } };
function saveHistory() {
  const st = window._st; if (!st) { toast('Nothing to save yet.'); return; }
  const m = meta(), a = H.load();
  a.push({ sample: m.sample, date: m.date, lat: m.geo && m.geo.lat, lon: m.geo && m.geo.lon, n: st.n, photos: usedPhotos().length, measure: S.measure,
    n10: st.number.d10, n50: st.number.d50, n90: st.number.d90, v10: st.mass.d10, v50: st.mass.d50, v90: st.mass.d90, d32: st.d32, d43: st.d43 });
  H.save(a); renderHistory(); toast('Saved to history on this device.');
}
function renderHistory() {
  const a = H.load().slice().reverse();
  $('#histTable').innerHTML = a.length ? `<tr><th>Sample</th><th>n</th><th>D10v</th><th>D50v</th><th>D90v</th></tr>` + a.map(h => `<tr><td>${esc(h.sample)}<br><span class="hint">${h.date.slice(0, 16).replace('T', ' ')}</span></td><td>${h.n}</td><td>${fmt(h.v10)}</td><td>${fmt(h.v50)}</td><td>${fmt(h.v90)}</td></tr>`).join('') : '<tr><td class="hint">Saved results appear here.</td></tr>';
}
function histCsv() { const a = H.load(); if (!a.length) { toast('History is empty.'); return; }
  const k = ['sample', 'date', 'lat', 'lon', 'n', 'photos', 'measure', 'n10', 'n50', 'n90', 'v10', 'v50', 'v90', 'd32', 'd43'];
  deliver('particle_field_history.csv', k.join(',') + '\n' + a.map(h => k.map(x => typeof h[x] === 'number' ? h[x].toFixed(x === 'lat' || x === 'lon' ? 6 : 2) : csvq(h[x] ?? '')).join(',')).join('\n')); }

/* ---------------- wiring ---------------- */
const HINTS = {
  precise: 'Spread particles thinly in window <b>L</b> (phone macro) or <b>S</b> (clip-on lens) so few touch. Light the stand from the back or side port. Lay the phone on the deck with the lens over the window, tap the tray to focus, then shoot. Every photo calibrates itself from the dots, so take as many as you need for a good count — 500+ particles gives stable D10/D50/D90.',
  mosaic: 'For finer detail than one photo of the whole card. Use an <b>XL-M card</b> (gaps in its outer row of dots). Sprinkle a thin layer in the open area and do not disturb it between shots. Take <b>four close-ups, one over each corner</b>, each showing that corner of the dotted frame out to its outer row, overlapping the next by about a quarter. The map below fills in green as the open area is covered; particles in the overlaps are counted once.',
  card: 'No stand needed. Lay the card flat in even light: <b>white side for dark particles, black side for light ones</b>. Sprinkle a thin layer inside the dotted frame so few particles touch. Hold the phone straight above, close enough that the frame fills most of the picture but every dot is visible, tap to focus, shoot. Shade the card rather than use flash.',
  coin: 'No card needed. Spread the particles thinly on a plain, evenly lit surface that contrasts with them (white paper for dark particles). Lay the reference flat beside them, touching nothing and whole in the picture. Shoot from straight above. Everything in the photo except the reference is measured, so keep paper edges, shadows and clutter out of the frame.'
};
function syncMode() {
  const q = quick(), ro = refObj();
  $$('#modeSeg button').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === S.mode ? 'true' : 'false'));
  const mo = mosaicOn();
  $('#quickBox').hidden = !(q || mo); $('#refPick').hidden = !q; $('#refDiaWrap').hidden = !(q && S.ref === 'custom'); $('#btnCards').hidden = !(mo || (q && S.ref === 'card'));
  $('#capTitle').textContent = q || mo ? 'Photograph the sample' : 'Photograph the tray';
  $('#capHint').innerHTML = HINTS[mo ? 'mosaic' : !q ? 'precise' : ro ? 'coin' : 'card'];
  $('#standCard').hidden = q || mo;
}
function bindSettings() {
  const map = [['#sPitch', 'pitch', true], ['#sMeasure', 'measure'], ['#sMin', 'min', true], ['#sMax', 'max', true], ['#sPol', 'polarity'], ['#sBright', 'bright', true], ['#sThr', 'thrMode'], ['#sThrV', 'thr', true], ['#sBins', 'bins'], ['#sShape', 'shape'], ['#sStillW', 'stillW', true], ['#standH', 'standH'], ['#customZ', 'customZ', true]];
  for (const [sel, k, num] of map) { const el = $(sel); el.value = S[k]; el.addEventListener('change', () => { S[k] = num ? +el.value : el.value; saveS(); sync(); reanalyse(); }); }
  for (const [sel, k] of [['#sSplit', 'split'], ['#sHeight', 'height']]) { const el = $(sel); el.checked = !!S[k]; el.addEventListener('change', () => { S[k] = el.checked; saveS(); reanalyse(); }); }
  { const el = $('#sClumps'); el.checked = S.clumps !== false; el.addEventListener('change', () => { S.clumps = el.checked; saveS(); renderAll(); }); }
  const sync = () => { $('#sThrManualWrap').hidden = S.thrMode !== 'manual'; $('#customZwrap').hidden = S.standH !== 'custom'; syncMode(); };
  for (const [sel, k, num] of [['#sRef', 'ref'], ['#sRefDia', 'refDia', true]]) { const el = $(sel); el.value = S[k]; el.addEventListener('change', () => { S[k] = num ? +el.value : el.value; saveS(); syncMode(); reanalyse(); }); }
  $$('#modeSeg button').forEach(b => b.onclick = () => { S.mode = b.dataset.m; saveS(); syncMode(); reanalyse(); });
  sync();
}
function init() {
  $$('nav button').forEach(b => b.addEventListener('click', () => { $$('nav button').forEach(x => x.setAttribute('aria-current', x === b ? 'true' : 'false')); for (const t of ['capture', 'images', 'results']) $('#tab-' + t).hidden = t !== b.dataset.tab; if (b.dataset.tab === 'results') renderResults(); window.scrollTo(0, 0); }));
  $('#btnShoot').onclick = () => $('#fileShoot').click(); $('#btnImport').onclick = () => $('#fileImport').click();
  let nextBlank = false;   // the next photo taken or imported is an empty-grid photo
  $('#fileShoot').onchange = e => { addFiles(e.target.files, nextBlank); nextBlank = false; e.target.value = ''; };
  $('#fileImport').onchange = e => { addFiles(e.target.files, nextBlank); nextBlank = false; e.target.value = ''; };
  $('#btnBlank').onclick = () => { renderBlanks(); $('#blank').hidden = false; };
  $('#blankClose').onclick = () => $('#blank').hidden = true;
  $('#blank').addEventListener('click', e => { if (e.target.id === 'blank') $('#blank').hidden = true; });
  $('#blankShoot').onclick = () => { nextBlank = true; $('#blank').hidden = true; $('#fileShoot').click(); };
  $('#blankImport').onclick = () => { nextBlank = true; $('#blank').hidden = true; $('#fileImport').click(); };
  $('#blankList').addEventListener('click', e => { const b = e.target.closest('[data-rmblank]'); if (b) { delete BL[b.dataset.rmblank]; saveBL(); renderBlanks(); renderAll(); } });
  $('#sBlank').addEventListener('change', () => { S.blank = $('#sBlank').checked; saveS(); renderAll(); });
  renderBlanks();
  $('#imgList').addEventListener('click', e => { const rm = e.target.closest('[data-rm]'); if (rm) { IM.splice(+rm.dataset.rm, 1); renderAll(); return; } const li = e.target.closest('li'); if (li) openViewer(+li.dataset.i); });
  $('#vClose').onclick = () => { $('#viewer').hidden = true; V.r = null; };
  $('#vMode').onclick = () => { V.mode = V.mode === 'outlines' ? 'image' : 'outlines'; $('#vMode').textContent = V.mode === 'outlines' ? 'Outlines' : 'Photo only'; drawViewer(); };
  addEventListener('resize', () => { if (V.r) { fitViewer(); drawViewer(); } });
  setupViewerGestures();
  $('#btnLive').onclick = openLive; $('#lvClose').onclick = closeLive;
  $('#btnSettings').onclick = () => $('#settings').hidden = false; $('#setClose').onclick = () => { $('#settings').hidden = true; renderAll(); };
  $('#settings').addEventListener('click', e => { if (e.target.id === 'settings') { $('#settings').hidden = true; renderAll(); } });
  $$('#basisSeg button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.b === S.basis ? 'true' : 'false'); b.onclick = () => { S.basis = b.dataset.b; saveS(); $$('#basisSeg button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); renderResults(); }; });
  $('#expParts').onclick = expParts; $('#expClasses').onclick = expClasses; $('#expSave').onclick = saveHistory; $('#histCsv').onclick = histCsv;
  $('#histClear').onclick = () => { if (confirm('Delete all saved history on this device?')) { H.save([]); renderHistory(); } };
  $('#btnGeo').onclick = () => { if (!navigator.geolocation) { toast('Location is not available.'); return; } $('#geoText').textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(p => { geo = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }; $('#geoText').textContent = `${geo.lat.toFixed(5)}, ${geo.lon.toFixed(5)} (±${Math.round(geo.acc)} m)`; },
      e => { $('#geoText').textContent = ''; toast('Location unavailable: ' + e.message); }, { enableHighAccuracy: true, timeout: 15000 }); };
  $('#verLine').textContent = 'Version ' + VERSION;
  const openAbout = () => {
    $('#aboutVer').textContent = 'Version ' + VERSION;
    $('#aboutBuild').textContent = 'Released ' + BUILD;
    $('#aboutPitch').textContent = (+S.pitch).toFixed(4) + ' mm' + (+S.pitch === 2 ? ' (nominal, not yet measured)' : '');
    const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    $('#aboutMode').textContent = native ? 'Installed app' : standalone ? 'Home-screen web app' : 'Web page in a browser';
    $('#settings').hidden = true; $('#about').hidden = false;
  };
  // Reference cards: shown inside the app (a PDF opened directly traps home-screen apps on a page with no controls).
  let cardFile = null;
  const loadCards = async () => { if (!cardFile) { const b = await (await fetch('reference_cards.pdf')).blob(); cardFile = new File([b], 'particle_field_reference_cards.pdf', { type: 'application/pdf' }); } return cardFile; };
  $('#btnCards').onclick = async () => {
    $('#cards').hidden = false; let share = false;
    try { const f = await loadCards(); share = !!(navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) {}
    const touch = matchMedia('(pointer: coarse)').matches;
    $('#cardsShare').hidden = $('#cardsShareHint').hidden = !share; $('#cardsPrint').hidden = $('#cardsSave').hidden = share && touch;   // on phones the share sheet does both, without leaving the app
  };
  $('#cardsShare').onclick = async () => { try { await navigator.share({ files: [await loadCards()], title: 'Particle Field reference cards' }); } catch (e) { if (e && e.name !== 'AbortError') toast('Sharing failed here. Use Download PDF instead.'); } };
  $('#cardsPrint').onclick = async () => {   // print the PDF itself from a hidden frame, so the app stays on screen
    try { const u = URL.createObjectURL(await loadCards()); let fr = $('#cardsFrame'); if (!fr) { fr = document.createElement('iframe'); fr.id = 'cardsFrame'; fr.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px'; document.body.appendChild(fr); }
      fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { toast('Printing is not available here. Use Download PDF.'); } }; fr.src = u;
    } catch (e) { toast('Printing is not available here. Use Download PDF.'); } };
  $('#cardsClose').onclick = $('#cardsClose2').onclick = () => $('#cards').hidden = true;
  $('#cards').addEventListener('click', e => { if (e.target.id === 'cards') $('#cards').hidden = true; });
  $('#resPhotos').addEventListener('change', e => { const i = e.target.dataset.use; if (i == null) return; IM[+i].use = e.target.checked; renderAll(); });
  $('#resPhotos').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) openViewer(+b.dataset.view); });
  $('#useAll').onclick = () => { IM.forEach(r => r.use = true); renderAll(); };
  $('#useNone').onclick = () => { IM.forEach(r => r.use = false); renderAll(); };
  $('#rBins').addEventListener('change', () => { S.bins = $('#rBins').value; $('#sBins').value = S.bins; saveS(); renderAll(); });
  $('#rMin').addEventListener('change', () => { S.min = Math.max(0, +$('#rMin').value || 0); $('#sMin').value = S.min; saveS(); renderAll(); });
  const guideTopic = () => mosaicOn() ? 'stitch' : !quick() ? 'precise' : refObj() ? 'coin' : 'quick';
  $('#btnGuide').onclick = () => window.PFGuide.open(IM.length ? undefined : 'start');
  $('#btnHow').onclick = () => window.PFGuide.open(guideTopic());
  $('#demoList').innerHTML = DEMOS.map((d, i) => `<button class="demo" type="button" data-demo="${i}"><img src="demo/${d.file}_thumb.jpg" alt="" loading="lazy"><div><b>${d.title}</b><span>${d.text}</span></div></button>`).join('');
  $('#btnDemo').onclick = () => $('#demo').hidden = false; $('#demoClose').onclick = () => $('#demo').hidden = true;
  $('#demo').addEventListener('click', e => { if (e.target.id === 'demo') { $('#demo').hidden = true; return; } const b = e.target.closest('[data-demo]'); if (b) { $('#demo').hidden = true; addDemo(DEMOS[+b.dataset.demo]); } });
  $('#cardsHow').onclick = () => { $('#cards').hidden = true; window.PFGuide.open('cards'); };
  $('#btnAbout').onclick = openAbout; $('#btnAbout2').onclick = openAbout;
  $('#aboutClose').onclick = () => $('#about').hidden = true;
  $('#about').addEventListener('click', e => { if (e.target.id === 'about') $('#about').hidden = true; });
  $('#btnUpdate').onclick = async () => {
    toast('Checking for update…');
    try {
      if ('serviceWorker' in navigator) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.unregister())); }
      if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); }
    } catch (e) {}
    location.reload();
  };
  bindSettings(); renderAll();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();
