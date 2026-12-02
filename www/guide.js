/* Particle Field - animated how-to guide. Self-contained: builds the #guide sheet content from the topics below.
   Every scene is a small inline SVG animated with CSS keyframes (no images, works offline). */
(function () {
'use strict';
const INK = 'var(--ink)', MUTE = 'var(--mute)', ACC = 'var(--accent)', GOOD = '#1fa971', BAD = '#e5484d', PAPER = '#fdfdfb', DARK = '#23292e';

/* ---------- drawing helpers (all coordinates in a 320 x 180 scene) ---------- */
const dotsRect = (x, y, w, h, col, sw = 2.2, gap = 5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="0.01 ${gap}"/>`;
// reference card seen from above; (x, y) is its top-left corner, w its width. Returns the card and the box of its open area.
function card(x, y, w, black, rows = 2) {
  const h = w * 0.63, fg = black ? '#f4f4f0' : '#20262b', fx = x + w * 0.2, fy = y + h * 0.12, fw = w * 0.6, fh = h * 0.66;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${black ? '#15191c' : PAPER}" stroke="${MUTE}" stroke-width="1"/>`;
  for (let r = 0; r < rows; r++) s += dotsRect(fx - r * 4.5, fy - r * 4.5, fw + r * 9, fh + r * 9, fg, 2.2, 4.5);
  return { svg: s, box: [fx + 5, fy + 5, fw - 10, fh - 10] };
}
function specks(box, n, col, seed = 7, cls = '') {
  let s = '', a = seed; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < n; k++) { const r = 1.2 + rnd() * 2.4; s += `<circle class="${cls}" style="--i:${k}" cx="${(box[0] + r + rnd() * (box[2] - 2 * r)).toFixed(1)}" cy="${(box[1] + r + rnd() * (box[3] - 2 * r)).toFixed(1)}" r="${r.toFixed(1)}" fill="${col}"/>`; }
  return s;
}
const phoneTop = (x, y, w, h, cls = '') => `<g class="${cls}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#2b3238" stroke="#0e1113" stroke-width="1.5"/><circle cx="${x + 12}" cy="${y + 12}" r="5.5" fill="#0e1113" stroke="#58636b" stroke-width="1.5"/></g>`;
const phoneSide = (x, y, w, cls = '') => `<g class="${cls}"><rect x="${x}" y="${y}" width="${w}" height="7" rx="3.5" fill="#2b3238"/><rect x="${x + 6}" y="${y + 7}" width="9" height="3" rx="1" fill="#0e1113"/></g>`;
const mark = (x, y, ok, cls = '') => `<g class="${cls}"><circle cx="${x}" cy="${y}" r="11" fill="${ok ? GOOD : BAD}"/><path d="${ok ? `M${x - 5} ${y}l4 4 7-8` : `M${x - 4.5} ${y - 4.5}l9 9m0-9l-9 9`}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const label = (x, y, t, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 11}" text-anchor="${o.anchor || 'middle'}" fill="${o.fill || INK}" font-weight="${o.bold ? 700 : 500}" class="${o.cls || ''}">${t}</text>`;
const scene = body => `<svg class="gsc" viewBox="0 0 320 180" role="img" aria-hidden="true"><rect width="320" height="180" rx="12" fill="var(--chip)"/>${body}</svg>`;

/* ---------- scenes ---------- */
const SC = {
  // printer pushes the page out; "100 %" is right, "Fit to page" is wrong
  print: () => scene(`
    <rect x="40" y="96" width="120" height="44" rx="8" fill="#5b6770"/><rect x="52" y="90" width="96" height="10" rx="3" fill="#3d464d"/>
    <g class="g-pageout"><rect x="62" y="20" width="76" height="98" fill="${PAPER}" stroke="${MUTE}"/>${[0, 1, 2, 3].map(k => `<rect x="70" y="${28 + k * 21}" width="28" height="16" fill="none" stroke="#333" stroke-width=".8"/><rect x="102" y="${28 + k * 21}" width="28" height="16" fill="#222"/>`).join('')}</g>
    <rect x="40" y="110" width="120" height="30" rx="8" fill="#5b6770"/><circle cx="146" cy="126" r="4" fill="${GOOD}" class="g-blink"/>
    <g class="g-in1">${mark(196, 52, true)}${label(214, 50, 'Scale 100 %', { anchor: 'start', bold: 1, size: 13 })}${label(214, 64, '“Actual size”', { anchor: 'start', fill: MUTE })}</g>
    <g class="g-in2">${mark(196, 104, false)}${label(214, 102, 'Fit to page', { anchor: 'start', bold: 1, size: 13 })}${label(214, 116, 'shrinks the dots', { anchor: 'start', fill: MUTE })}</g>
    ${label(196, 150, 'Heavy matte paper,', { fill: MUTE, size: 10, anchor: 'start' })}${label(196, 163, 'best quality', { fill: MUTE, size: 10, anchor: 'start' })}`),
  // a ruler slides onto the 100 mm bar
  ruler: () => scene(`
    <rect x="30" y="34" width="260" height="96" fill="${PAPER}" stroke="${MUTE}"/>
    <path d="M60 84h200M60 78v12M260 78v12${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `M${60 + k * 20} 80v8`).join('')}" stroke="#222" stroke-width="1.4" fill="none"/>
    ${label(160, 70, 'Scale check bar on the page', { fill: '#444', size: 10 })}
    <g class="g-ruler"><rect x="52" y="90" width="216" height="24" rx="2" fill="#f2c94c" stroke="#a37f10"/>${Array.from({ length: 21 }, (_, k) => `<path d="M${60 + k * 10} 90v${k % 2 ? 6 : 10}" stroke="#5c4708"/>`).join('')}${label(60, 110, '0', { size: 9, fill: '#5c4708' })}${label(260, 110, '100', { size: 9, fill: '#5c4708' })}</g>
    <g class="g-in2">${mark(160, 152, true)}${label(178, 156, 'exactly 100 mm', { anchor: 'start', bold: 1 })}</g>`),
  // cut, fold on the dashed line, glue back to back
  fold: () => { const a = card(40, 50, 120, false), b = card(160, 50, 120, true); return scene(`
    ${a.svg}<g class="g-fold" style="transform-origin:160px 88px">${b.svg}</g>
    <path d="M160 40v96" stroke="${ACC}" stroke-width="1.6" stroke-dasharray="5 4"/>
    ${label(160, 30, 'fold here', { fill: ACC, bold: 1 })}
    ${label(160, 160, 'White on one side, black on the other. Glue flat.', { fill: MUTE, size: 10 })}`); },
  // white side for dark particles, black side for light particles
  sides: () => { const a = card(30, 34, 120, false), b = card(170, 34, 120, true); return scene(`
    ${a.svg}${specks(a.box, 16, '#3a2d25', 3)}${b.svg}${specks(b.box, 16, '#f6f1dd', 5)}
    ${label(90, 128, 'WHITE side', { bold: 1 })}${label(90, 142, 'dark particles', { fill: MUTE })}${label(90, 156, 'pepper, clay, soil', { fill: MUTE, size: 10 })}
    ${label(230, 128, 'BLACK side', { bold: 1 })}${label(230, 142, 'light particles', { fill: MUTE })}${label(230, 156, 'salt, sugar, sand', { fill: MUTE, size: 10 })}
    <rect class="g-pulse" x="26" y="30" width="128" height="84" rx="6" fill="none" stroke="${ACC}" stroke-width="2"/><rect class="g-pulse g-late" x="166" y="30" width="128" height="84" rx="6" fill="none" stroke="${ACC}" stroke-width="2"/>`); },
  // particles drop into the open area, thin layer
  sprinkle: () => { const a = card(70, 40, 180, false); return scene(`${a.svg}${specks(a.box, 26, '#3a2d25', 11, 'g-drop')}
    ${label(160, 28, 'Sprinkle a thin layer inside the dotted frame', { bold: 1 })}${label(160, 168, 'A pinch is plenty. Tap the card so grains sit apart.', { fill: MUTE, size: 10 })}`); },
  // crowded vs spread out
  spread: () => { const bx = [34, 44, 110, 84], by = [176, 44, 110, 84]; return scene(`
    <rect x="${bx[0]}" y="${bx[1]}" width="${bx[2]}" height="${bx[3]}" rx="4" fill="${PAPER}" stroke="${MUTE}"/><rect x="${by[0]}" y="${by[1]}" width="${by[2]}" height="${by[3]}" rx="4" fill="${PAPER}" stroke="${MUTE}"/>
    ${specks([64, 62, 50, 46], 60, '#3a2d25', 21)}${specks([by[0] + 6, by[1] + 6, by[2] - 12, by[3] - 12], 22, '#3a2d25', 9)}
    <g class="g-in1">${mark(89, 142, false)}</g><g class="g-in2">${mark(231, 142, true)}</g>
    ${label(89, 34, 'Piled up', { bold: 1 })}${label(231, 34, 'Spread out', { bold: 1 })}
    ${label(89, 168, 'touching grains merge', { fill: MUTE, size: 10 })}${label(231, 168, 'under about 15 % covered', { fill: MUTE, size: 10 })}`); },
  // side view: phone tilted (wrong) then level and straight above (right)
  above: () => scene(`
    <path d="M30 150h260" stroke="${MUTE}" stroke-width="2"/><rect x="110" y="144" width="100" height="6" rx="1" fill="${PAPER}" stroke="${MUTE}"/>
    <g class="g-tilt" style="transform-origin:160px 62px"><path d="M160 72L112 144h96z" fill="${ACC}" fill-opacity=".18"/>${phoneSide(112, 58, 96)}</g>
    <g class="g-show-a">${mark(262, 56, false)}${label(262, 84, 'tilted', { fill: MUTE })}</g><g class="g-show-b">${mark(262, 56, true)}${label(262, 84, 'level', { fill: MUTE })}</g>
    ${label(160, 26, 'Hold the phone flat, straight above the card', { bold: 1 })}${label(160, 170, 'Even light. No flash. Keep your shadow off the card.', { fill: MUTE, size: 10 })}`),
  // phone screen: frame too small, just right (every dot visible), too close
  fill: () => { const a = card(100, 52, 120, false); return scene(`
    <rect x="70" y="20" width="180" height="128" rx="12" fill="#0e1113"/><rect x="78" y="28" width="164" height="112" rx="5" fill="#8a949b"/>
    <clipPath id="gfc"><rect x="78" y="28" width="164" height="112" rx="5"/></clipPath>
    <g clip-path="url(#gfc)"><g class="g-zoom" style="transform-origin:160px 84px">${a.svg}${specks(a.box, 14, '#3a2d25', 4)}</g></g>
    <g class="g-z1">${label(160, 166, 'Too far: grains are only a few pixels', { fill: BAD, bold: 1 })}</g>
    <g class="g-z2">${label(160, 166, 'Right: frame fills the picture, every dot visible', { fill: GOOD, bold: 1 })}</g>
    <g class="g-z3">${label(160, 166, 'Too close: dots are cut off', { fill: BAD, bold: 1 })}</g>`); },
  // tap to focus: blurred, tap ripple, sharp
  focus: () => { const a = card(100, 50, 120, false); const inner = a.svg + specks(a.box, 14, '#3a2d25', 4); return scene(`
    <defs><filter id="gblur"><feGaussianBlur stdDeviation="2.6"/></filter></defs>
    <rect x="70" y="18" width="180" height="128" rx="12" fill="#0e1113"/><rect x="78" y="26" width="164" height="112" rx="5" fill="#8a949b"/>
    <g>${inner}</g><g class="g-blurred" filter="url(#gblur)"><rect x="78" y="26" width="164" height="112" fill="#8a949b"/>${inner}</g>
    <circle class="g-ripple" cx="160" cy="88" r="16" fill="none" stroke="#ffd400" stroke-width="2.5"/><rect class="g-focusbox" x="140" y="68" width="40" height="40" fill="none" stroke="#ffd400" stroke-width="1.6"/>
    ${label(160, 166, 'Tap the card on screen to focus, then shoot', { bold: 1 })}`); },
  // a coin beside the sample gives the scale
  coin: () => scene(`
    <rect x="30" y="24" width="260" height="116" rx="4" fill="${PAPER}" stroke="${MUTE}"/>${specks([120, 34, 160, 96], 26, '#3a2d25', 13)}
    <circle cx="76" cy="82" r="30" fill="#b9bec2" stroke="#7d868c" stroke-width="2"/><circle cx="76" cy="82" r="24" fill="none" stroke="#9aa3a9"/>
    <circle class="g-draw" cx="76" cy="82" r="32" fill="none" stroke="${BAD}" stroke-width="2.5" pathLength="100" stroke-dasharray="100"/>
    <g class="g-in2"><path d="M46 124h60M46 119v10M106 119v10" stroke="${BAD}" stroke-width="1.5"/>${label(76, 137, '24.26 mm', { fill: BAD, bold: 1, size: 10 })}</g>
    ${label(160, 162, 'Coin flat beside the grains, touching nothing, whole coin in view', { size: 10, bold: 1 })}`),
  // four close-ups, one over each corner; the map fills in
  stitch: () => { const a = card(60, 22, 200, false, 3), b = a.box, hw = b[2] / 2, hh = b[3] / 2; return scene(`${a.svg}${specks(b, 40, '#3a2d25', 17)}
    ${[[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j], k) => `<rect class="g-q g-q${k + 1}" x="${b[0] + i * hw}" y="${b[1] + j * hh}" width="${hw}" height="${hh}" fill="${GOOD}" fill-opacity=".45"/>`).join('')}
    <rect class="g-view" x="${a.box[0] - 22}" y="${a.box[1] - 20}" width="${hw + 34}" height="${hh + 30}" rx="4" fill="none" stroke="${ACC}" stroke-width="3"/>
    ${[25, 50, 75, 100].map((p, k) => `<g class="g-pc g-pc${k + 1}">${label(160, 170, p === 100 ? 'Whole open area covered' : `Open area covered: ${p} %`, { bold: 1, fill: p === 100 ? GOOD : INK })}</g>`).join('')}`); },
  // each close-up must show a corner with the outer coded row
  corner: () => { let s = ''; const code = '1101010111010', col = '101101101';
    for (let i = 0; i < 13; i++) for (let j = 0; j < 9; j++) { const frame = i < 3 || j < 3; if (!frame) continue; const outer = i === 0 || j === 0, on = !outer || (j === 0 ? code[i] === '1' : col[j] === '1');
      if (on) s += `<circle cx="${52 + i * 17}" cy="${30 + j * 15}" r="4.2" fill="#20262b"/>`; else s += `<circle class="g-pulse" cx="${52 + i * 17}" cy="${30 + j * 15}" r="5.5" fill="none" stroke="${ACC}" stroke-width="1.8" stroke-dasharray="3 2"/>`; }
    return scene(`<rect x="34" y="14" width="252" height="140" rx="4" fill="${PAPER}" stroke="${MUTE}"/>${s}
      ${label(196, 108, 'open area', { fill: '#8a8f94' })}
      ${label(160, 170, 'Gaps in the outer row tell the app which corner this is', { bold: 1, size: 10.5 })}`); },
  // the stand: base, tray, spacers, deck, phone; light from the side
  stand: () => scene(`
    <path d="M40 158h240" stroke="${MUTE}" stroke-width="2"/>
    <g class="g-s1"><rect x="96" y="112" width="128" height="46" rx="4" fill="#e9ecee" stroke="#9aa3a9"/><rect x="96" y="124" width="14" height="22" fill="var(--chip)" stroke="#9aa3a9"/>${label(160, 140, 'base', { fill: '#59636a', size: 10 })}</g>
    <g class="g-s2"><rect x="100" y="104" width="120" height="8" rx="2" fill="#fff" stroke="#59636a"/>${label(248, 111, 'tray', { anchor: 'start', size: 10 })}</g>
    <g class="g-s3"><rect x="96" y="72" width="128" height="30" rx="3" fill="#2a2f33"/>${label(248, 91, 'spacers', { anchor: 'start', size: 10 })}</g>
    <g class="g-s4"><rect x="92" y="62" width="136" height="9" rx="2" fill="#e9ecee" stroke="#9aa3a9"/>${label(248, 70, 'deck', { anchor: 'start', size: 10 })}</g>
    <g class="g-s5">${phoneSide(104, 50, 112)}${label(248, 54, 'phone', { anchor: 'start', size: 10 })}</g>
    <g class="g-light"><path d="M30 135h52m-8-5l8 5-8 5" stroke="#f2c94c" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M30 122h40M30 148h40" stroke="#f2c94c" stroke-width="2" stroke-linecap="round"/></g>
    ${label(54, 112, 'light', { fill: MUTE, size: 10 })}${label(160, 26, 'Stack it, light it from the side port, lay the phone on top', { bold: 1, size: 10.5 })}`),
  // tray from above: windows L and S; lens goes over the window
  tray: () => { let d = ''; for (let i = 0; i < 20; i++) for (let j = 0; j < 12; j++) { const inL = i >= 3 && i <= 10 && j >= 3 && j <= 8, inS = i >= 14 && i <= 16 && j >= 5 && j <= 6; if (!inL && !inS) d += `<circle cx="${70 + i * 9.5}" cy="${28 + j * 9.5}" r="2.4" fill="#20262b"/>`; }
    return scene(`<rect x="58" y="16" width="204" height="128" rx="5" fill="#fff" stroke="${MUTE}"/>${d}
      ${specks([100, 58, 68, 48], 18, '#3a2d25', 8)}${label(132, 86, 'L', { size: 22, fill: '#c9cdd0', bold: 1 })}${label(212.5, 86, 'S', { size: 11, fill: '#c9cdd0', bold: 1 })}
      <circle class="g-lens" cx="134" cy="82" r="30" fill="none" stroke="${ACC}" stroke-width="3"/>
      ${label(160, 162, 'Window L: phone macro.  Window S: clip-on lens.', { bold: 1, size: 10.5 })}`); },
  // light: your own shadow vs even light
  shadow: () => { const a = card(100, 54, 120, false); return scene(`${a.svg}${specks(a.box, 14, '#3a2d25', 4)}
    <path class="g-shade" d="M92 46h86l30 96H92z" fill="#000" fill-opacity=".38"/>
    <g class="g-show-a">${mark(262, 70, false)}${label(262, 98, 'shadow', { fill: MUTE })}</g><g class="g-show-b">${mark(262, 70, true)}${label(262, 98, 'even', { fill: MUTE })}</g>
    <g class="g-sun"><circle cx="46" cy="44" r="12" fill="#f2c94c"/><path d="M46 24v-8M46 72v-8M26 44h-8M74 44h-8M32 30l-6-6M60 58l6 6M60 30l6-6M32 58l-6 6" stroke="#f2c94c" stroke-width="2.5" stroke-linecap="round"/></g>
    ${label(160, 28, 'Even light across the whole card', { bold: 1 })}${label(160, 168, 'Shade or cloud is better than direct sun. No flash.', { fill: MUTE, size: 10 })}`); },
  // the photo view: what the outline colours mean
  outlines: () => { const P = [[70, 60, 13, '#2fd6b9'], [112, 86, 16, '#2fd6b9'], [96, 44, 4, '#ffad33'], [150, 52, 9, '#2fd6b9'], [142, 96, 3.5, '#ffad33'], [36, 96, 12, '#80929a']]; return scene(`
    <rect x="24" y="22" width="160" height="104" rx="4" fill="#15191c"/>
    ${P.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${p[2]}" fill="#f1ead2"/>`).join('')}<circle cx="80" cy="102" r="10" fill="#f1ead2"/><circle cx="94" cy="108" r="9" fill="#f1ead2"/><circle cx="70" cy="112" r="8" fill="#f1ead2"/>
    ${P.map((p, k) => `<circle class="g-ol" style="--i:${k}" cx="${p[0]}" cy="${p[1]}" r="${p[2] + 1.5}" fill="none" stroke="${p[3]}" stroke-width="2"/>`).join('')}
    <path class="g-ol" style="--i:6" d="M60 112a10 10 0 0 1 10-16 12 12 0 0 1 20-2 11 11 0 0 1 14 14 10 10 0 0 1-16 9 9 9 0 0 1-28-5z" fill="none" stroke="#ff5a7a" stroke-width="2"/>
    ${[['#2fd6b9', 'Counted'], ['#ffad33', 'Too small, ignored'], ['#ff5a7a', 'Clump, left out'], ['#80929a', 'Cut by the edge']].map((l, k) => `<rect x="196" y="${32 + k * 24}" width="12" height="12" rx="3" fill="${l[0]}"/>${label(214, 42 + k * 24, l[1], { anchor: 'start', size: 10.5 })}`).join('')}
    ${label(160, 158, 'Open any photo to check what was counted', { bold: 1 })}`); },
  // results: photos ticked on and off change the chart
  results: () => scene(`
    ${[0, 1, 2].map(k => `<rect x="26" y="${30 + k * 30}" width="96" height="24" rx="5" fill="var(--card)" stroke="var(--line)"/><rect x="32" y="${35 + k * 30}" width="14" height="14" rx="3" fill="${ACC}" class="${k === 2 ? 'g-tick' : ''}"/><path d="M35 ${42 + k * 30}l3 3 5-6" stroke="#fff" stroke-width="2" fill="none" class="${k === 2 ? 'g-tick' : ''}"/>${label(54, 46 + k * 30, 'Photo ' + (k + 1), { anchor: 'start', size: 10.5 })}`).join('')}
    <path d="M150 132h150" stroke="${MUTE}"/>
    ${[18, 40, 72, 88, 60, 34, 14].map((h, k) => `<rect class="g-bar" style="--i:${k};transform-origin:0 132px" x="${156 + k * 20}" y="${132 - h}" width="15" height="${h}" rx="2" fill="${ACC}"/>`).join('')}
    ${label(225, 150, 'size (µm)', { fill: MUTE, size: 10 })}${label(225, 28, 'D10 · D50 · D90', { bold: 1 })}
    ${label(160, 170, 'Tick the photos a result should cover', { bold: 1 })}`),
  // home screen install + update
  update: () => scene(`
    <rect x="112" y="12" width="96" height="156" rx="14" fill="#0e1113"/><rect x="118" y="20" width="84" height="140" rx="8" fill="var(--card)"/>
    <rect x="118" y="20" width="84" height="20" rx="8" fill="#0f6fae"/>${label(160, 34, 'About', { fill: '#fff', size: 10, bold: 1 })}
    ${label(160, 66, 'Version 1.8.4', { size: 10 })}
    <rect class="g-press" x="128" y="84" width="64" height="22" rx="7" fill="${ACC}" style="transform-origin:160px 95px"/>${label(160, 99, 'Check for update', { fill: '#fff', size: 7.5, bold: 1 })}
    <circle class="g-ripple" cx="160" cy="95" r="14" fill="none" stroke="#ffd400" stroke-width="2.5"/>
    <g class="g-in2">${mark(160, 134, true)}</g>
    ${label(58, 86, 'About', { bold: 1 })}${label(58, 100, '→ Check', { fill: MUTE, size: 10 })}${label(58, 112, 'for update', { fill: MUTE, size: 10 })}
    ${label(262, 86, 'Works', { bold: 1 })}${label(262, 100, 'offline once', { fill: MUTE, size: 10 })}${label(262, 112, 'loaded', { fill: MUTE, size: 10 })}`)
};

/* ---------- topics ---------- */
const TOPICS = [
  { id: 'start', title: 'Start here', intro: 'Three ways to measure. Pick by how much accuracy you need and what you have with you.', steps: [
    ['sides', 'Quick estimate', 'A printed card or a coin next to the sample, phone hand-held. Fast, good to roughly 5–10 %. Does not size the finest grains.'],
    ['stitch', 'Stitch close-ups', 'Four close-ups of one XL-M card, joined by the app. Much finer detail over the same area, still hand-held.'],
    ['stand', 'Precise', 'The printed stand and dotted tray. Fixed distance and controlled light, for the best accuracy (about 5 % at 200 µm).'],
    ['spread', 'Whatever the mode: spread it thin', 'Grains that touch or pile up cannot be told apart. Aim for under about 15 % of the area covered.'] ] },
  { id: 'cards', title: 'Print the cards', intro: 'One Letter page: two large XL-M cards and two small L cards, each with a white and a black side.', steps: [
    ['print', 'Print at 100 %', 'Capture → Quick estimate or Stitch close-ups → Print reference cards. In the print dialog choose 100 % or “Actual size”, never “Fit to page”. Best quality, heavy matte paper.'],
    ['ruler', 'Check the scale bar', 'The bar at the bottom of the page must measure exactly 100 mm. If it does not, the print was scaled: reprint.'],
    ['fold', 'Cut, fold, glue', 'Cut out each white-and-black pair, fold it on the dashed line and glue it back to back so it lies flat.'],
    ['sides', 'Which side?', 'White side for dark particles, black side for light ones. Use the side that gives the most contrast.'] ] },
  { id: 'quick', title: 'Quick estimate: card', intro: 'Capture → Quick estimate → Printed reference card.', steps: [
    ['sprinkle', 'Sprinkle a thin layer', 'Put a pinch inside the dotted frame and tap the card so the grains spread out.'],
    ['above', 'Hold the phone straight above', 'Flat and level over the card, in even light. No stand needed.'],
    ['fill', 'Fill the picture with the frame', 'Move closer until the dotted frame nearly fills the screen, with every dot still visible. Closer means smaller grains can be sized.'],
    ['focus', 'Tap to focus, then shoot', 'Tap the card on the screen, wait for it to sharpen, take the photo. “Align camera (live check)” shows what size you will reach before you shoot.'],
    ['outlines', 'Check the photo', 'Open it in Photos to see what was counted. Retake if it says Crowded or soft.'] ] },
  { id: 'coin', title: 'Quick estimate: coin', intro: 'No card with you? Capture → Quick estimate → choose the coin, or “Other round, flat object” and type its diameter.', steps: [
    ['coin', 'Lay the coin beside the sample', 'Plain, evenly lit surface that contrasts with the grains (white paper for dark grains). Coin flat, touching nothing, completely inside the picture.'],
    ['above', 'Shoot from straight above', 'A tilted phone stretches the coin and the grains. The app corrects small tilts and warns above 25°.'],
    ['shadow', 'Keep the frame clean', 'Everything in the photo except the coin is measured, so keep paper edges, shadows and clutter out of the picture.'] ] },
  { id: 'stitch', title: 'Stitch close-ups', intro: 'Capture → Stitch close-ups. Needs the XL-M card (three rows of dots, gaps in the outer row).', steps: [
    ['sprinkle', 'Sprinkle, then leave it alone', 'Thin layer in the open area. Do not bump the card between shots: the app matches grains by where they sit.'],
    ['corner', 'Show a corner in every close-up', 'Each photo must include one corner of the dotted frame, out to its outer row. The gaps there tell the app where the photo sits.'],
    ['stitch', 'One close-up over each corner', 'Four photos, overlapping the next by about a quarter. The map under the buttons turns green as the open area is covered.'],
    ['results', 'Results cover the whole area', 'Grains seen in two photos are counted once. Untick a photo on the Results tab to leave it out.'] ] },
  { id: 'precise', title: 'Precise: stand and tray', intro: 'Capture → Precise. Uses the 3D-printed stand and dotted tray.', steps: [
    ['stand', 'Assemble the stand', 'Tray on the base, spacers for your phone’s focus distance, deck on top. Light it through the side port. Set the spacer count under Stand setup.'],
    ['tray', 'Sample in a window', 'Spread a thin layer in window L (phone macro) or S (clip-on lens). Lay the phone on the deck with the lens over the window.'],
    ['focus', 'Tap to focus, then shoot', 'Tap the tray on the screen, wait for it to sharpen, take the photo. Every photo calibrates itself from the dots.'],
    ['results', 'Take several photos', 'Fresh portion each time. 500 or more grains gives stable D10, D50 and D90.'] ] },
  { id: 'photos', title: 'Taking good photos', intro: 'Most bad results come from one of these.', steps: [
    ['spread', 'Too crowded', 'Spread thinner. The app marks crowded photos and leaves out clumps it cannot separate, but sizes still read high.'],
    ['focus', 'Out of focus', 'Tap to focus on the card or tray, hold still, then shoot. A soft photo is flagged in the photo view.'],
    ['shadow', 'Uneven light', 'Keep your own shadow and hard sun off the sample. Open shade is ideal. Never use the flash.'],
    ['fill', 'Too far away', 'The smallest size that can be measured is about 6 pixels across. Move closer, or stitch close-ups, to reach smaller grains.'],
    ['outlines', 'Marks on the card or tray', 'Specks in the paper or printing flaws can be counted as particles. Capture → Photograph the empty grid: take one photo of the empty card or tray, and marks found there are ignored in later photos (blue outlines).'] ] },
  { id: 'results', title: 'Reading the results', intro: 'The Results tab covers the photos that are ticked at the top.', steps: [
    ['results', 'Choose the photos', 'Tick or untick photos to see results for all of them or just some. Charts, numbers and exports follow the ticks.'],
    ['outlines', 'What was counted', 'Teal outlines are counted. Orange is under the size limit, red is a clump that was left out, grey is cut by the edge.'],
    ['fill', 'Smallest size and the ignore threshold', 'Under the tiles: the smallest size these photos can measure, and a box to ignore everything below a size you choose.'],
    ['update', 'Keep the app current', 'About → Check for update loads the newest version. Once loaded, the app works without a connection.'] ] }
];

/* ---------- styles ---------- */
const CSS = `
.gsc{width:100%;display:block;border-radius:12px;margin:8px 0 6px}
.gtopics{display:flex;gap:8px;overflow-x:auto;padding:10px 0 6px;-webkit-overflow-scrolling:touch}
.gtopics button{flex:none;appearance:none;border:1px solid var(--line);background:var(--chip);color:var(--ink);border-radius:999px;padding:8px 14px;font-size:14px;font-weight:600}
.gtopics button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.gstep{border-top:1px solid var(--line);padding:14px 0 6px}
.gstep h3{margin:0;font-size:16px;display:flex;gap:10px;align-items:center}
.gstep h3 i{flex:none;width:26px;height:26px;border-radius:50%;background:var(--accent);color:var(--accent-ink);font-style:normal;font-size:14px;display:flex;align-items:center;justify-content:center}
.gstep p{margin:4px 0 0;color:var(--ink);font-size:15px;line-height:1.4}
.gsc .g-pageout{animation:gPage 6s ease-in-out infinite}
@keyframes gPage{0%,8%{transform:translateY(74px)}45%,100%{transform:translateY(0)}}
.gsc .g-blink{animation:gBlink 1s steps(2) infinite}
@keyframes gBlink{50%{opacity:.25}}
.gsc .g-in1{animation:gIn1 6s ease-out infinite}.gsc .g-in2{animation:gIn2 6s ease-out infinite}
@keyframes gIn1{0%,38%{opacity:0;transform:translateY(6px)}48%,100%{opacity:1;transform:none}}
@keyframes gIn2{0%,58%{opacity:0;transform:translateY(6px)}68%,100%{opacity:1;transform:none}}
.gsc .g-ruler{animation:gRuler 6s ease-in-out infinite}
@keyframes gRuler{0%,10%{transform:translate(40px,50px) rotate(8deg);opacity:0}25%{opacity:1}50%,100%{transform:none;opacity:1}}
.gsc .g-fold{animation:gFold 6s ease-in-out infinite}
@keyframes gFold{0%,20%{transform:scaleX(1)}50%{transform:scaleX(0)}75%,100%{transform:scaleX(-1)}}
.gsc .g-pulse{animation:gPulse 3s ease-in-out infinite}.gsc .g-late{animation-delay:1.5s}
@keyframes gPulse{0%,100%{opacity:0}50%{opacity:1}}
.gsc .g-drop{animation:gDrop 6s ease-in infinite;animation-delay:calc(var(--i) * 90ms)}
@keyframes gDrop{0%{opacity:0;transform:translateY(-46px)}10%{opacity:1;transform:none}100%{opacity:1;transform:none}}
.gsc .g-tilt{animation:gTilt 7s ease-in-out infinite}
@keyframes gTilt{0%,30%{transform:rotate(-17deg)}50%,100%{transform:rotate(0)}}
.gsc .g-show-a{animation:gShowA 7s linear infinite}.gsc .g-show-b{animation:gShowB 7s linear infinite}
@keyframes gShowA{0%,34%{opacity:1}40%,100%{opacity:0}}
@keyframes gShowB{0%,48%{opacity:0}54%,100%{opacity:1}}
.gsc .g-zoom{animation:gZoom 9s ease-in-out infinite}
@keyframes gZoom{0%,20%{transform:scale(.45)}33%,62%{transform:scale(1.22)}75%,95%{transform:scale(2)}100%{transform:scale(.45)}}
.gsc .g-z1{animation:gZ1 9s linear infinite}.gsc .g-z2{animation:gZ2 9s linear infinite}.gsc .g-z3{animation:gZ3 9s linear infinite}
@keyframes gZ1{0%,24%{opacity:1}28%,100%{opacity:0}}
@keyframes gZ2{0%,30%{opacity:0}34%,62%{opacity:1}66%,100%{opacity:0}}
@keyframes gZ3{0%,72%{opacity:0}76%,96%{opacity:1}100%{opacity:0}}
.gsc .g-blurred{animation:gBlur 6s ease-in-out infinite}
@keyframes gBlur{0%,45%{opacity:1}58%,100%{opacity:0}}
.gsc .g-ripple{transform-box:fill-box;transform-origin:center;animation:gRip 6s ease-out infinite}
@keyframes gRip{0%,30%{opacity:0;transform:scale(.3)}36%{opacity:1;transform:scale(.5)}50%{opacity:0;transform:scale(1.6)}100%{opacity:0}}
.gsc .g-focusbox{animation:gFb 6s linear infinite}
@keyframes gFb{0%,40%{opacity:0}46%,70%{opacity:1}80%,100%{opacity:0}}
.gsc .g-draw{animation:gDraw 6s ease-in-out infinite}
@keyframes gDraw{0%,15%{stroke-dashoffset:100}55%,100%{stroke-dashoffset:0}}
.gsc .g-view{animation:gView 10s ease-in-out infinite}
@keyframes gView{0%,14%{transform:translate(0,0)}22%,38%{transform:translate(48px,0)}46%,62%{transform:translate(0,28px)}70%,100%{transform:translate(48px,28px)}}
.gsc .g-q{opacity:0;animation:10s linear infinite}
.gsc .g-q1{animation-name:gQ1}.gsc .g-q2{animation-name:gQ2}.gsc .g-q3{animation-name:gQ3}.gsc .g-q4{animation-name:gQ4}
@keyframes gQ1{0%,8%{opacity:0}12%,96%{opacity:1}100%{opacity:0}}
@keyframes gQ2{0%,32%{opacity:0}36%,96%{opacity:1}100%{opacity:0}}
@keyframes gQ3{0%,56%{opacity:0}60%,96%{opacity:1}100%{opacity:0}}
@keyframes gQ4{0%,80%{opacity:0}84%,96%{opacity:1}100%{opacity:0}}
.gsc .g-pc{opacity:0;animation:10s linear infinite}
.gsc .g-pc1{animation-name:gP1}.gsc .g-pc2{animation-name:gP2}.gsc .g-pc3{animation-name:gP3}.gsc .g-pc4{animation-name:gP4}
@keyframes gP1{0%,11%{opacity:0}12%,35%{opacity:1}36%,100%{opacity:0}}
@keyframes gP2{0%,35%{opacity:0}36%,59%{opacity:1}60%,100%{opacity:0}}
@keyframes gP3{0%,59%{opacity:0}60%,83%{opacity:1}84%,100%{opacity:0}}
@keyframes gP4{0%,83%{opacity:0}84%,97%{opacity:1}100%{opacity:0}}
.gsc .g-s1,.gsc .g-s2,.gsc .g-s3,.gsc .g-s4,.gsc .g-s5{animation:gStack 8s ease-out infinite}
.gsc .g-s2{animation-delay:.7s}.gsc .g-s3{animation-delay:1.4s}.gsc .g-s4{animation-delay:2.1s}.gsc .g-s5{animation-delay:2.8s}
@keyframes gStack{0%{opacity:0;transform:translateY(-30px)}8%,100%{opacity:1;transform:none}}
.gsc .g-light{animation:gLight 8s ease-in-out infinite}
@keyframes gLight{0%,45%{opacity:0;transform:translateX(-14px)}58%,100%{opacity:1;transform:none}}
.gsc .g-lens{transform-origin:134px 82px;animation:gLens 8s ease-in-out infinite}
@keyframes gLens{0%,10%{transform:translate(-70px,-50px);opacity:0}25%{opacity:1}40%,55%{transform:none;opacity:1}75%,90%{transform:translate(78px,-2px) scale(.45);opacity:1}100%{opacity:0}}
.gsc .g-shade{animation:gShade 7s ease-in-out infinite}
@keyframes gShade{0%,34%{opacity:1;transform:none}54%,100%{opacity:0;transform:translateX(-60px)}}
.gsc .g-sun{animation:gSun 7s ease-in-out infinite}
@keyframes gSun{0%,34%{opacity:1}54%,100%{opacity:.35}}
.gsc .g-ol{opacity:0;animation:gOl 7s linear infinite;animation-delay:calc(var(--i) * 350ms)}
@keyframes gOl{0%,6%{opacity:0}10%,100%{opacity:1}}
.gsc .g-bar{animation:gBar 7s ease-in-out infinite;animation-delay:calc(var(--i) * 60ms)}
@keyframes gBar{0%,6%{transform:scaleY(.05)}22%,48%{transform:scaleY(1)}62%,88%{transform:scaleY(.62)}100%{transform:scaleY(.05)}}
.gsc .g-tick{animation:gTick 7s linear infinite}
@keyframes gTick{0%,52%{opacity:1}56%,90%{opacity:.12}94%,100%{opacity:1}}
.gsc .g-press{animation:gPress 6s ease-in-out infinite}
@keyframes gPress{0%,32%{transform:none}38%{transform:scale(.92)}44%,100%{transform:none}}
@media (prefers-reduced-motion: reduce){.gsc *{animation:none!important;opacity:1}.gsc .g-blurred,.gsc .g-shade,.gsc .g-show-a,.gsc .g-z1,.gsc .g-z3,.gsc .g-ripple,.gsc .g-focusbox,.gsc .g-pc1,.gsc .g-pc2,.gsc .g-pc3{opacity:0!important}}
`;

/* ---------- sheet ---------- */
let built = false, current = 'start';
function show(id) {
  const t = TOPICS.find(x => x.id === id) || TOPICS[0]; current = t.id;
  document.querySelectorAll('#guideTopics button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t.id ? 'true' : 'false'));
  document.getElementById('guideBody').innerHTML = `<p class="hint" style="margin:6px 0 10px">${t.intro}</p>` +
    t.steps.map((s, k) => `<div class="gstep"><h3><i>${k + 1}</i>${s[1]}</h3>${SC[s[0]]()}<p>${s[2]}</p></div>`).join('');
  const b = document.querySelector(`#guideTopics button[data-t="${t.id}"]`); if (b && b.scrollIntoView) b.scrollIntoView({ inline: 'center', block: 'nearest' });
  document.querySelector('#guide .panel').scrollTop = 0;
}
function open(id) {
  const el = document.getElementById('guide'); if (!el) return;
  if (!built) { built = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    document.getElementById('guideTopics').innerHTML = TOPICS.map(t => `<button type="button" data-t="${t.id}">${t.title}</button>`).join('');
    document.getElementById('guideTopics').addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b.dataset.t); });
    const close = () => { el.hidden = true; document.getElementById('guideBody').innerHTML = ''; };   // emptying it stops the animations
    document.getElementById('guideClose').onclick = document.getElementById('guideClose2').onclick = close;
    el.addEventListener('click', e => { if (e.target === el) close(); }); }
  el.hidden = false; show(id || current);
}
window.PFGuide = { open, TOPICS, SC };
})();
