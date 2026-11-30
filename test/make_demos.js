// Renders the two synthetic demo photos in www/demo/ with irregular particles instead of ideal discs:
//   tray_synthetic  - stand tray, window L, backlit salt-like crystals (rounded, chipped blocks, lighter in the middle)
//   coin_synthetic  - tan irregular granules sprinkled beside a US quarter on white paper, camera tilted 12 degrees
// Each particle's true size is the diameter of the circle with the same area (ECD), so the engine's ECD can be checked.
//   node test/make_demos.js <outDir>          writes <name>.bmp + <name>.truth.json, prints the engine's error against truth
// Then convert to JPEG, e.g. (macOS)  sips -s format jpeg -s formatOptions 88 <outDir>/tray_synthetic.bmp --out www/demo/tray_synthetic.jpg
const PF = require('../www/core.js');
const fs = require('fs'), path = require('path');
const OUT = process.argv[2] || '.';
const W = 4032, H = 3024;
let seed = 20261129; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };

/* ---------- shapes: level(u,v) < 1 inside (0 at the middle, 1 at the outline), in units where the shape is about 1 across ---------- */
function crystal() {      // a salt-like block: superellipse (rounded square or short rectangle) with up to two chipped corners
  const b = 1 / (1 + 0.45 * rnd()), n = 3.5 + 5 * rnd(), rot = rnd() * Math.PI, c = Math.cos(rot), s = Math.sin(rot);
  const chips = []; for (let k = Math.floor(rnd() * 3); k > 0; k--) { const a = Math.PI / 4 + Math.floor(rnd() * 4) * Math.PI / 2 + 0.3 * (rnd() - 0.5); chips.push([Math.cos(a), Math.sin(a) / b, 0.8 + 0.25 * rnd()]); }
  return (u, v) => { const x = u * c + v * s, y = (-u * s + v * c) / b; let q = Math.pow(Math.pow(Math.abs(x), n) + Math.pow(Math.abs(y), n), 1 / n);
    for (const [cx, cy, d] of chips) q = Math.max(q, (x * cx + y * b * cy) / d); return q; };
}
function granule() {      // an irregular grain: a blob whose radius wobbles with direction, a little elongated
  const el = 1 + 0.5 * rnd(), rot = rnd() * Math.PI, c = Math.cos(rot), s = Math.sin(rot), hs = [];
  for (let k = 2; k <= 8; k++) hs.push([k, 0.34 * (0.4 + rnd()) / Math.pow(k, 1.1), rnd() * 2 * Math.PI]);
  return (u, v) => { const x = (u * c + v * s) / el, y = -u * s + v * c, th = Math.atan2(y, x); let R = 1; for (const [k, a, p] of hs) R += a * Math.cos(k * th + p); return Math.hypot(x, y) / Math.max(0.35, R); };
}
function make(kind, ecdUm) {   // scale the unit shape so its area equals that of a circle ecdUm across
  const lev = kind === 'crystal' ? crystal() : granule(), N = 240, span = 2.2; let n = 0, r2 = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const u = (i + 0.5) / N * 2 * span - span, v = (j + 0.5) / N * 2 * span - span; if (lev(u, v) < 1) { n++; r2 = Math.max(r2, u * u + v * v); } }
  const area = n * (2 * span / N) ** 2, k = Math.sqrt(Math.PI * (ecdUm / 2000) ** 2 / area);
  return { d: ecdUm, k, R: Math.sqrt(r2) * k + 0.01, level: (dx, dy) => lev(dx / k, dy / k), tone: 0.7 + 0.6 * rnd() };
}
function place(parts, p, pos, gap) { for (let a = 0; a < 4000; a++) { const [x, y] = pos(p); if (x == null) continue; if (parts.every(o => Math.hypot(o.x - x, o.y - y) > o.R + p.R + gap)) { p.x = x; p.y = y; parts.push(p); return; } } }
function buckets(parts, cell, pad) { const m = new Map(); for (const p of parts) for (let i = Math.floor((p.x - p.R - pad) / cell); i <= Math.floor((p.x + p.R + pad) / cell); i++) for (let j = Math.floor((p.y - p.R - pad) / cell); j <= Math.floor((p.y + p.R + pad) / cell); j++) { const k = i + ',' + j; if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
  return (x, y) => m.get(Math.floor(x / cell) + ',' + Math.floor(y / cell)); }
const lognormal = (median, sigma, lo, hi) => { for (;;) { const v = median * Math.exp(sigma * gauss()); if (v >= lo && v <= hi) return v; } };

/* ---------- finishing: lens blur, phone-style sharpening, noise, sRGB ---------- */
function gblur(src, sigma) { const r = Math.ceil(3 * sigma), k = []; let ks = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sigma * sigma)); k.push(v); ks += v; }
  const t = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let i = -r; i <= r; i++) a += src[y * W + Math.min(W - 1, Math.max(0, x + i))] * k[i + r]; t[y * W + x] = a / ks; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let i = -r; i <= r; i++) a += t[Math.min(H - 1, Math.max(0, y + i)) * W + x] * k[i + r]; o[y * W + x] = a / ks; }
  return o; }
function finish(ch, sigma, sharpen, noise) {   // ch: 3 linear-light planes -> RGBA bytes
  const rgba = new Uint8ClampedArray(W * H * 4), nz = new Float32Array(W * H); for (let i = 0; i < W * H; i++) nz[i] = noise * gauss();
  for (let c = 0; c < 3; c++) { const b = gblur(ch[c], sigma), bb = sharpen ? gblur(b, 2.0) : null;
    for (let i = 0; i < W * H; i++) { const v = Math.max(0, b[i] + (bb ? sharpen * (b[i] - bb[i]) : 0) + nz[i]); rgba[i * 4 + c] = Math.round(Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255); } }
  for (let i = 0; i < W * H; i++) rgba[i * 4 + 3] = 255;
  return rgba; }
function save(name, rgba, parts) {
  const row = (W * 3 + 3) & ~3, buf = Buffer.alloc(54 + row * H); buf.write('BM'); buf.writeUInt32LE(buf.length, 2); buf.writeUInt32LE(54, 10); buf.writeUInt32LE(40, 14); buf.writeInt32LE(W, 18); buf.writeInt32LE(-H, 22); buf.writeUInt16LE(1, 26); buf.writeUInt16LE(24, 28); buf.writeUInt32LE(row * H, 34);
  for (let y = 0; y < H; y++) for (let x = 0, o = 54 + y * row; x < W; x++, o += 3) { const i = (y * W + x) * 4; buf[o] = rgba[i + 2]; buf[o + 1] = rgba[i + 1]; buf[o + 2] = rgba[i]; }
  fs.writeFileSync(path.join(OUT, name + '.bmp'), buf); fs.writeFileSync(path.join(OUT, name + '.truth.json'), JSON.stringify(parts.map(p => ({ x: p.x, y: p.y, ecd_um: Math.round(p.d) }))));
}
function report(name, cal, res, parts, toImg) {
  const err = [], bins = [[0, 200], [200, 400], [400, 800], [800, 5000]], by = bins.map(() => []);
  for (const p of parts) { const t = toImg(p); let best = null, bd = Infinity; for (const m of res.parts) { const d = Math.hypot(m.cx - t[0], m.cy - t[1]); if (d < bd) { bd = d; best = m; } }
    if (best && bd < Math.max(6, 0.5 * p.d / cal.umPerPx)) { const e = (best.ecd / p.d - 1) * 100; err.push(e); by[bins.findIndex(b => p.d >= b[0] && p.d < b[1])].push(e); } }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  console.log(`${name}: ${cal.window} ${cal.umPerPx.toFixed(2)} um/px, placed ${parts.length}, detected ${res.parts.length}, matched ${err.length}, ECD error mean ${mean(err).toFixed(2)} %, worst ${Math.max(...err.map(Math.abs)).toFixed(1)} %`);
  bins.forEach((b, i) => by[i].length && console.log(`   ${b[0]}-${b[1]} um  n=${by[i].length}  mean ${mean(by[i]).toFixed(2)} %  worst ${Math.max(...by[i].map(Math.abs)).toFixed(1)} %`));
}

/* ---------- 1. stand tray, window L: backlit salt-like crystals ---------- */
function tray() {
  const UM = 8, L = PF.LAYOUT, P = L.pitch_mm, R = L.dot_d_mm / 2, c0 = [(L.ni - 1) / 2, (L.nj - 1) / 2], win = L.windows.find(w => w.name === 'L');
  const inWin = (i, j) => L.windows.some(w => i >= w.i0 && i <= w.i1 && j >= w.j0 && j <= w.j1);
  const roi = [(win.i0 - 1 - c0[0]) * P + R + L.roi_margin_mm, (win.i1 + 1 - c0[0]) * P - R - L.roi_margin_mm, (win.j0 - 1 - c0[1]) * P + R + L.roi_margin_mm, (win.j1 + 1 - c0[1]) * P - R - L.roi_margin_mm];
  const rc = [(roi[0] + roi[1]) / 2, (roi[2] + roi[3]) / 2], th = 0.12, sc = 1000 / UM;
  const Hm = [sc * Math.cos(th), -sc * Math.sin(th), 0, sc * Math.sin(th), sc * Math.cos(th), 0, 0.004, -0.003, 1], q = PF.apply(Hm, rc[0], rc[1]);
  const T = [1, 0, W / 2 - q[0], 0, 1, H / 2 - q[1], 0, 0, 1], mul = (A, B) => { const C = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C.push(A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]); return C; };
  const Hf = mul(T, Hm), Hi = PF.inv3(Hf), D = PF.mkDist(W, H, 0.03);
  const parts = [], sizes = [1500, 1100, 900, 750]; for (let k = 0; k < 86; k++) sizes.push(lognormal(300, 0.5, 100, 700));
  for (const d of sizes) { const p = make('crystal', d); place(parts, p, p => [roi[0] + p.R + 0.15 + rnd() * (roi[1] - roi[0] - 2 * p.R - 0.3), roi[2] + p.R + 0.15 + rnd() * (roi[3] - roi[2] - 2 * p.R - 0.3)], 0.07); }
  const near = buckets(parts, 1, 0.05), pix = UM / 1000 * 1.5, SS = 4;
  // transmission at a point on the tray: dots are opaque; a crystal is dark at its faces and lets a little light through the middle
  const trans = (X, Y, cand) => { const fi = X / P + c0[0], fj = Y / P + c0[1], i = Math.round(fi), j = Math.round(fj);
    if (i >= 0 && i < L.ni && j >= 0 && j < L.nj && !inWin(i, j) && Math.hypot((fi - i) * P, (fj - j) * P) <= R) return 0.01;
    if (cand) for (const p of cand) { if ((X - p.x) ** 2 + (Y - p.y) ** 2 > p.R * p.R) continue; const l = p.level(X - p.x, Y - p.y); if (l < 1) return 0.02 + 0.11 * p.tone * Math.pow(1 - l, 1.4) * (p.d > 250 ? 1 : 0.5); }
    return 1; };
  const img = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = D.und(x, y), pc = PF.apply(Hi, u[0], u[1]), cand = near(pc[0], pc[1]);
    const fi = pc[0] / P + c0[0], fj = pc[1] / P + c0[1], i = Math.round(fi), j = Math.round(fj), isDot = i >= 0 && i < L.ni && j >= 0 && j < L.nj && !inWin(i, j);
    let t;
    if (cand || (isDot && Math.abs(Math.hypot((fi - i) * P, (fj - j) * P) - R) < pix)) { t = 0; for (let a = 0; a < SS; a++) for (let b = 0; b < SS; b++) { const uu = D.und(x - 0.5 + (a + 0.5) / SS, y - 0.5 + (b + 0.5) / SS), q2 = PF.apply(Hi, uu[0], uu[1]); t += trans(q2[0], q2[1], cand); } t /= SS * SS; }
    else t = trans(pc[0], pc[1], null);
    const rr = ((x - W / 2) ** 2 + (y - H / 2) ** 2) / (W * W / 4 + H * H / 4);
    img[y * W + x] = 0.75 * (1 - 0.35 * rr) * (1 + 0.04 * Math.sin(x / 300) * Math.cos(y / 250)) * t;
  }
  const warm = k => { const o = new Float32Array(W * H); for (let i = 0; i < W * H; i++) o[i] = img[i] * k; return o; };
  const rgba = finish([warm(1.0), warm(0.985), warm(0.95)], 1.3, 0.5, 0.008);
  const g = PF.grayLinear(rgba, W, H), cal = PF.calibrate(g, W, H); if (!cal.ok) throw new Error('tray: ' + cal.why);
  report('tray_synthetic', cal, PF.measureParticles(g, W, H, cal, { heightZmm: 0 }), parts, p => { const u = PF.apply(Hf, p.x, p.y); return D.dist(u[0], u[1]); });
  save('tray_synthetic', rgba, parts);
}

/* ---------- 2. granules beside a US quarter on white paper, hand-held and tilted ---------- */
function coin() {
  const UM = 35, TILT = 12 * Math.PI / 180, sc = 1000 / UM, Dc = PF.COINS.us_quarter.d, Tc = PF.COINS.us_quarter.t, Z = W / sc / 1.25, rot = 0.5, c = Math.cos(rot), sn = Math.sin(rot), ct = Math.cos(TILT);
  const toPlane = (x, y) => { const dx = (x - W / 2) / sc, dy = (y - H / 2) / sc; return [dx * c + dy * sn, (-dx * sn + dy * c) / ct]; };
  const cn = { x: -0.28 * W / sc, y: 0.13 * H / sc }, rim = Dc / 2 * Z / (Z - Tc);
  const parts = [], sizes = [2600, 2200, 1900, 1700]; for (let k = 0; k < 150; k++) sizes.push(lognormal(650, 0.5, 300, 1600));
  // a sprinkle: denser towards a point right of the coin, thinning outwards
  for (const d of sizes) { const p = make('granule', d); place(parts, p, p => { const x = 12 + 24 * gauss(), y = -4 + 17 * gauss(); return Math.abs(x) > 62 || Math.abs(y) > 44 || Math.hypot(x - cn.x, y - cn.y) < Dc / 2 * 1.35 + p.R ? [null] : [x, y]; }, 0.35); }
  for (const p of parts) p.col = [0.21 * p.tone, 0.13 * p.tone, 0.06 * p.tone * (0.7 + 0.6 * rnd())];   // tan to dark brown
  const near = buckets(parts, 4, 0.1), pix = UM / 1000 * 1.5, SS = 3, paper = [0.80, 0.79, 0.76];
  const colour = (X, Y, cand, o) => {
    const dc = Math.hypot(X - cn.x, Y - cn.y);
    if (dc <= rim) { const v = 0.3 + 0.05 * Math.sin(X * 3) * Math.cos(Y * 2.3) + (dc > rim - 0.9 ? 0.05 : 0); o[0] += v; o[1] += v; o[2] += v * 0.97; return; }
    if (cand) for (const p of cand) { if ((X - p.x) ** 2 + (Y - p.y) ** 2 > p.R * p.R) continue; const l = p.level(X - p.x, Y - p.y);
      if (l < 1) { const sh = 0.6 + 0.55 * (1 - l) + 0.25 * ((X - p.x) - (Y - p.y)) / p.R; o[0] += p.col[0] * sh; o[1] += p.col[1] * sh; o[2] += p.col[2] * sh; return; } }   // lit from the upper right, darker at the edge
    o[0] += paper[0]; o[1] += paper[1]; o[2] += paper[2]; };
  const ch = [0, 1, 2].map(() => new Float32Array(W * H)), o = [0, 0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p0 = toPlane(x, y), cand = near(p0[0], p0[1]), dc = Math.hypot(p0[0] - cn.x, p0[1] - cn.y); o[0] = o[1] = o[2] = 0; let n = 1;
    if (cand || Math.abs(dc - rim) < 3 * pix || (dc < rim && dc > rim - 1)) { n = SS * SS; for (let a = 0; a < SS; a++) for (let b = 0; b < SS; b++) { const q = toPlane(x - 0.5 + (a + 0.5) / SS, y - 0.5 + (b + 0.5) / SS); colour(q[0], q[1], cand, o); } }
    else colour(p0[0], p0[1], null, o);
    const vg = 1 - 0.15 * ((x - W / 2) ** 2 + (y - H / 2) ** 2) / (W * W / 4 + H * H / 4);
    for (let k = 0; k < 3; k++) ch[k][y * W + x] = o[k] / n * vg;
  }
  const rgba = finish(ch, 0.9, 0.3, 0.006);
  const g = PF.grayLinear(rgba, W, H), cal = PF.calibrateCoin(g, W, H, { coinDiaMm: Dc, coinThickMm: Tc }); if (!cal.ok) throw new Error('coin: ' + cal.why);
  report('coin_synthetic', cal, PF.measureParticles(g, W, H, cal, {}), parts, p => [W / 2 + sc * (p.x * c - p.y * ct * sn), H / 2 + sc * (p.x * sn + p.y * ct * c)]);
  save('coin_synthetic', rgba, parts);
}
tray(); coin();
