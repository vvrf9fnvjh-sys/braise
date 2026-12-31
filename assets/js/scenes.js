'use strict';
/* Décors des thèmes : paysages dessinés en couches (animées par le navigateur) et particules sur un canvas. */
const SCENE = (() => {
  let uid = 0;
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grad = (id, stops, extra = 'x2="0" y2="1"') => `<linearGradient id="${id}" ${extra}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
  const halo = (id, c, a = .9) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
  const sky = stops => { const i = 'sc' + (++uid); return `<defs>${grad(i, stops)}</defs><path d="M0 0h780v760H0Z" fill="url(#${i})"/>`; };
  const glow = (x, y, r, c, a) => { const i = 'sc' + (++uid); return `<defs>${halo(i, c, a)}</defs><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${i})"/>`; };
  const stars = (n, seed, h = 420, c = '#fff') => { const r = rnd(seed); return `<g fill="${c}">${Array.from({ length: n }, () => `<circle cx="${(r() * 780).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(.6 + r() * 1.500).toFixed(1)}" opacity="${(.35 + r() * .6).toFixed(2)}"/>`).join('')}</g>`; };
  const hills = (y, a, fill, ph = 0, w = 260) => { let d = `M0 760V${y}`; for (let x = 0; x <= 780; x += 20) d += `L${x} ${(y + Math.sin(x / w * 6.283 + ph) * a + Math.sin(x / w * 2.700 + ph * 2) * a * .6).toFixed(1)}`; return `<path d="${d}V760Z" fill="${fill}"/>`; };
  function peaks(base, high, n, seed, fill, shade, snow) {
    const r = rnd(seed), w = 780 / n; let o = '';
    for (let i = -1; i <= n; i++) {
      const x = i * w + w / 2 + (r() - .5) * w * .5, t = base - high * (.55 + r() * .45), L = x - w * (.8 + r() * .3), R = x + w * (.8 + r() * .3), m = x + (r() - .5) * 16, k = .3;
      o += `<path d="M${L} 760V${base}L${x} ${t}L${R} ${base}V760Z" fill="${fill}"/><path d="M${x} ${t}L${R} ${base}V760H${m}L${m + 8} ${base - (base - t) * .35}Z" fill="${shade}"/>`;
      if (snow) { const a = x + (L - x) * k, b = x + (R - x) * k, y = t + (base - t) * k; o += `<path d="M${x} ${t}L${a} ${y}l${(x - a) * .35} ${-8} ${(x - a) * .3} 16 ${(x - a) * .3} -14L${b} ${y}Z" fill="${snow}"/>`; }
    }
    return o;
  }
  const pine = (x, y, s, f) => `<path d="M${x} ${y - 95 * s}l${16 * s} ${32 * s}h${-7 * s}l${14 * s} ${28 * s}h${-8 * s}l${15 * s} ${30 * s}h${-60 * s}l${15 * s} ${-30 * s}h${-8 * s}l${14 * s} ${-28 * s}h${-7 * s}Z" fill="${f}"/>`;
  const pines = (y, n, s, seed, f) => { const r = rnd(seed); return Array.from({ length: n }, (_, i) => pine((i + r()) * 780 / n, y + r() * 14, s * (.7 + r() * .6), f)).join('') + `<path d="M0 ${y}h780v${760 - y}H0Z" fill="${f}"/>`; };
  const wave = (y, f, o = 1) => `<path d="M-60 ${y}${'q22.500 -14 45 0t45 0'.repeat(10)}V760H-60Z" fill="${f}" opacity="${o}"/>`;
  const palm = (x, y, s, f, flip = 1) => `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})" fill="${f}"><path d="M-9 0C-4-70 8-130 34-190l9 4C22-130 12-70 12 0Z"/>${[[-100, -8], [-78, -52], [-26, -84], [44, -78], [88, -34], [92, 22], [-66, 34]].map(([a, b]) => `<path d="M38-190Q${38 + a * .5} ${-222 + b * .7} ${38 + a} ${-178 + b * .8}Q${38 + a * .45} ${-196 + b * .5} 38-184Z"/>`).join('')}<circle cx="34" cy="-182" r="7"/><circle cx="45" cy="-179" r="7"/></g>`;
  const crystal = (x, y, w, h, tilt, [a, b, c]) => `<g transform="translate(${x} ${y}) rotate(${tilt})"><path d="M${-w} 0V${-h * .72}L0 ${-h}V0Z" fill="${a}"/><path d="M0 0V${-h}L${w} ${-h * .66}V0Z" fill="${b}"/><path d="M${-w * .35} 0V${-h * .8}L0 ${-h}L${w * .3} ${-h * .78}V0Z" fill="${c}"/><path d="M${-w * .7} ${-h * .1}V${-h * .66}" stroke="#fff" stroke-width="2" opacity=".5"/></g>`;
  const cluster = (x, y, k, cols, down) => `<g transform="translate(${x} ${y}) scale(${k} ${down ? -k : k})">${[[-46, 13, 90, -24], [44, 14, 104, 22], [-20, 17, 150, -9], [22, 16, 128, 10], [0, 20, 190, 1]].map(([dx, w, h, t]) => crystal(dx, 14, w, h, t, cols)).join('')}</g>`;
  const blossom = (x, y, s, c = '#ffc4dc') => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-6" rx="4.200" ry="6" fill="${c}" transform="rotate(${a})"/>`).join('')}<circle r="2.600" fill="#ff6fa3"/></g>`;

  /* Chaque décor : couches [dessin, animation], puis type et couleurs des particules. */
  const S = {
    glacier: () => [[
      [sky([[0, '#071a3a'], [.35, '#155084'], [.62, '#7cc6ea'], [.72, '#dff6ff']]) + stars(40, 7, 220) + glow(400, 190, 210, '#d8f4ff', .55) + '<circle cx="400" cy="190" r="46" fill="#f4fcff"/>' + peaks(500, 270, 4, 11, '#6fb1d8', '#4d8fbd', '#f2fbff') + peaks(560, 220, 5, 29, '#3779a8', '#235c88', '#cfeeff')],
      ['<path d="M0 560h780v200H0Z" fill="#164a75"/><g fill="#bdeaff">' + [[300, 590, 120], [420, 610, 160], [250, 640, 180], [430, 665, 130], [180, 610, 60], [560, 630, 90]].map(([x, y, w]) => `<path d="M${x} ${y}h${w}l-14 7h${-w + 26}Z" opacity=".45"/>`).join('') + '</g>'],
      [`<g>${[[300, 640, .9], [470, 655, 1.150], [220, 690, 1.300], [560, 700, 1.200]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-44 0-22-46 0-30 18-62 44 0Z" fill="#e6f8ff"/><path d="M0-30 18-62 44 0H8Z" fill="#9fd4f0"/><path d="M-44 0h88l-14 12h-60Z" fill="#5fa8d2"/></g>`).join('')}</g>`, 'bob']], 'snow', ['#ffffff', '#cdeeff']],
    emeraude: () => [[
      [sky([[0, '#04231c'], [.45, '#0f6b4b'], [.75, '#5fd39a']]) + glow(400, 330, 330, '#c9ffd9', .6)],
      ['<g fill="#d8ffe4">' + [[330, 90, 26], [420, 60, 34], [490, 110, 20], [270, 120, 18]].map(([x, y, w]) => `<path d="M${x} 0h${w}l${-y - 60} 640h${-w * 2.500}Z" opacity=".13"/>`).join('') + '</g>', 'glow'],
      [hills(520, 16, '#1c8a5f', 1) + pines(560, 13, .9, 5, '#12694a') + pines(630, 9, 1.400, 9, '#0a4a34')],
      ['<g fill="#05261c"><path d="M196 760c14-180 6-420-24-760h64c-6 300 0 580 34 760ZM596 760c-24-160-14-460 12-760h56c-22 280-22 600 6 760Z"/><path d="M0 0h780v40q-40 44-90 16-34 60-96 18-44 52-104 6-40 40-88 0-54 46-104-4-50 56-108 0-54 48-100-6-52 30-90 0Z"/><path d="M0 700q60-40 120-6 60-46 130 0 80-34 140 4 70-44 140-4 70-36 130 2 60-34 120 0v64H0Z"/></g>' + [[250, 706], [535, 700], [560, 712]].map(([x, y]) => `<path d="M${x - 5} ${y + 16}v-18h10v18Z" fill="#f4ead2"/><path d="M${x - 17} ${y}q17-30 34 0Z" fill="#ff6a5a"/><circle cx="${x - 5}" cy="${y - 7}" r="2.500" fill="#fff"/><circle cx="${x + 6}" cy="${y - 5}" r="2" fill="#fff"/>`).join('')]], 'fly', ['#f4ff9a', '#9dffbf']],
    lavande: () => [[
      [sky([[0, '#1c1148'], [.4, '#5a3aa8'], [.6, '#c08be8'], [.68, '#ffd0e8']]) + stars(70, 3, 300) + glow(470, 200, 200, '#fff0ff', .6) + '<circle cx="470" cy="200" r="58" fill="#fff6e4"/><g fill="#eadcf4"><circle cx="452" cy="186" r="10"/><circle cx="488" cy="214" r="14"/><circle cx="478" cy="172" r="6"/></g>'],
      ['<g fill="#fff" opacity=".28"><path d="M180 260q20-26 48-12 22-26 52-4 30-6 36 16Z"/><path d="M520 320q18-22 42-10 20-24 48-4 26-4 32 14Z"/></g>', 'sway'],
      [hills(480, 22, '#6b4aa8', 0) + hills(520, 14, '#4d3288', 2) + '<path d="M0 540h780v220H0Z" fill="#3b2470"/>' + Array.from({ length: 13 }, (_, i) => { const x = (i - 6) * 130; return `<path d="M${390 + x * .16} 540L${390 + x - 34} 760h68Z" fill="${i % 2 ? '#a878f0' : '#8a5ad8'}"/><path d="M${390 + x * .16} 540L${390 + x - 10} 760h24Z" fill="#d3b0ff" opacity=".55"/>`; }).join('') + '<g transform="translate(300 520)"><path d="M-24 8v-28l24-18 24 18V8Z" fill="#f4e2d0"/><path d="M-30-18 0-42l30 24Z" fill="#b2456b"/><path d="M-6 8v-16H6V8Z" fill="#6b3d5c"/><path d="M10-14h8v8h-8Z" fill="#ffd45c"/></g>'],
      ['<g>' + Array.from({ length: 26 }, (_, i) => { const x = i * 31, y = 760 - (i * 37 % 40), k = 1 + (i * 13 % 5) / 10; return `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0q-3-40 0-76" stroke="#3f7a55" stroke-width="3" fill="none"/>${[0, 1, 2, 3, 4, 5].map(j => `<ellipse cx="${j % 2 ? 4 : -4}" cy="${-46 - j * 8}" rx="6" ry="6" fill="${j % 2 ? '#c79bff' : '#9a66ee'}"/>`).join('')}</g>`; }).join('') + '</g>', 'sway']], 'petal', ['#d8b4ff', '#ffc8f0']],
    rubis: () => [[
      [sky([[0, '#20040f'], [.5, '#6a0f2c'], [1, '#1a030c']]) + glow(390, 390, 340, '#ff5a7d', .6) + '<g fill="#3a0717"><path d="M0 0h780v90l-60 60-50-60-70 90-60-80-90 60-70-70-60 84-80-90-60 70-60-60-70 76-50-60Z"/><path d="M0 620l90-60 80 50 90-30 100 40 90-46 100 50 90-54 140 60v130H0Z"/></g>'],
      [cluster(255, 130, .85, ['#c21f45', '#7a0f2a', '#ff6d8a'], 1) + cluster(540, 110, .7, ['#c21f45', '#7a0f2a', '#ff8aa0'], 1) + cluster(400, 700, 1.600, ['#ff3d66', '#a3123a', '#ff9db4'])],
      [glow(400, 500, 170, '#ffd0da', .75), 'glow'],
      [cluster(225, 740, 1.500, ['#d92a52', '#7d0c2b', '#ff7f9b']) + cluster(560, 745, 1.650, ['#e0325a', '#860f30', '#ff8fa8']) + '<path d="M0 730q200-40 390 0t390 0v30H0Z" fill="#1a030c"/>']], 'spark', ['#ffd0da', '#ff7f9b', '#ffffff']],
    cerisier: () => [[
      [sky([[0, '#3a1c5c'], [.35, '#b04a8c'], [.58, '#ff9fb8'], [.7, '#ffe0d0']]) + glow(400, 300, 260, '#fff0e0', .7) + '<circle cx="400" cy="290" r="92" fill="#fff3e2"/>'],
      ['<path d="M120 590L330 380q18-14 40-10l60 0q22-4 40 10L700 590Z" fill="#7a5a9c"/><path d="M330 380q18-14 40-10h60q22-4 40 10l38 34-30-6-22 26-30-24-28 30-26-30-30 22-20-26-32 10Z" fill="#fff4f8"/>' + hills(560, 12, '#8a4a80', 1) + hills(600, 10, '#5f2f62', 3) + '<g transform="translate(270 612)" fill="#3c1838"><path d="M-34 0h68v-26h-68ZM-26-34h52v-24h-52ZM-18-66h36v-22h-36Z" fill="#c23a52"/><path d="M-52-24q52-14 104 0l-12-14h-80ZM-42-56q42-12 84 0l-10-14h-64ZM-32-86q32-10 64 0L4-108l-4-22-4 22Z"/><path d="M-6 0v-18H6V0Z"/></g>' + '<path d="M0 640h780v120H0Z" fill="#6f3a78"/><g fill="#ffc4d8" opacity=".5"><path d="M330 650h140l-20 6H350ZM300 676h200l-24 7H330ZM350 704h110l-18 6h-80Z"/></g>'],
      ['<g fill="none" stroke="#2e1226" stroke-linecap="round"><path d="M160 60q90 10 150 70" stroke-width="17"/><path d="M250 92q60-10 118 18M290 118q20 40 66 56" stroke-width="9"/><path d="M620 700q-50-70-20-150" stroke-width="13"/><path d="M604 610q-40-20-60-62" stroke-width="7"/></g>' + (() => { const r = rnd(21); return [[180, 66], [215, 74], [250, 90], [285, 108], [312, 134], [330, 98], [352, 106], [372, 114], [300, 90], [325, 156], [345, 170], [360, 178], [604, 560], [590, 590], [548, 552], [562, 574], [612, 640], [600, 530]].map(([x, y]) => blossom(x + r() * 10, y, 2 + r(), '#ffb3d1') + blossom(x - 14 + r() * 28, y + 14 - r() * 28, 1.500 + r(), '#ffd9e8')).join(''); })(), 'sway']], 'petal', ['#ffb3d1', '#ffd9e8', '#ff8fbd']],
    tropiques: () => [[
      [sky([[0, '#3a1466'], [.3, '#c8326e'], [.5, '#ff8a3d'], [.6, '#ffd86a']]) + glow(400, 420, 280, '#fff0a8', .85) + '<circle cx="400" cy="420" r="84" fill="#fff2b8"/><g fill="#7a2560" opacity=".55"><path d="M150 230q40-20 90 0 40-14 80 8H130ZM500 180q36-18 80 0 36-12 66 8H480Z"/></g><path d="M180 482q60-50 130-6l30 10H150ZM520 484q50-34 100-4l20 6H500Z" fill="#5c2458"/>'],
      ['<path d="M0 484h780v276H0Z" fill="#0e7f8f"/>'],
      ['<g fill="#ffe48a">' + [[320, 492, 160], [340, 508, 120], [310, 526, 180], [350, 546, 100], [330, 568, 150]].map(([x, y, w], i) => `<path d="M${x} ${y}h${w}l-12 6h${-w + 24}Z" opacity="${.8 - i * .12}"/>`).join('') + '</g>', 'glow'],
      [wave(590, '#14a3ab') + wave(612, '#5fe0d2', .7), 'tide'],
      ['<path d="M0 660q200-46 400-18t380-10v128H0Z" fill="#f2c27a"/><path d="M0 676q200-46 400-18t380-10v112H0Z" fill="#d99a52"/>' + palm(236, 700, 1.350, '#2a0f33') + palm(560, 716, 1.550, '#2a0f33', -1) + '<g transform="translate(420 700)"><path d="M0 0-6-22 8-34 20-20 34-26 30-8 40 6 22 6 10 14Z" fill="#ff5a5a"/></g>']], 'bird', ['#2a0f33']],
    corsaire: () => [[
      [sky([[0, '#05070f'], [.4, '#14304a'], [.62, '#3d7080']]) + stars(90, 5, 400) + glow(460, 230, 240, '#ffe9b0', .6) + '<circle cx="460" cy="230" r="74" fill="#ffe9b0"/><g fill="#eccf8c"><circle cx="436" cy="212" r="13"/><circle cx="484" cy="252" r="18"/><circle cx="476" cy="200" r="8"/></g><path d="M170 486l60-60 34 26 30-46 60 80ZM560 488l44-40 60 40Z" fill="#0f2536"/>'],
      ['<g transform="translate(400 520)"><path d="M-128-30q14 66 40 70H84q36-14 52-86-30 20-60 20H-74q-30 4-54-4Z" fill="#4a2814"/><path d="M-128-30q14 66 40 70l-4-20q-14-14-24-48ZM-96-4H112l-6 12H-92Z" fill="#7d4a23"/><g fill="#ffcf5c"><path d="M-60 12h12v12h-12ZM-24 12h12v12h-12ZM12 12h12v12H12ZM48 12h12v12H48Z"/></g><path d="M-62-24v-196h8v196ZM10-26v-246h9v246ZM74-24v-176h8v176ZM126-40l70-36 3 6-70 38Z" fill="#2c1609"/><path d="M-104-196q50-14 92 0 14 52-2 96-46 14-92 0-14-48 2-96Z" fill="#d9cba4"/><path d="M-38-246q54-16 104 0 18 60-2 122-52 16-102 0-18-60 0-122Z" fill="#1b2130"/><path d="M44-182q36-12 70 0 12 42-2 84-36 12-68 0-12-42 0-84Z" fill="#d9cba4"/><g fill="#fff"><path d="M14-222a24 22 0 0 1 24 24q0 12-9 17v9H-1v-9q-9-5-9-17a24 22 0 0 1 24-24Z"/><path d="M-22-160l72 24M50-160l-72 24" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g><g fill="#1b2130"><circle cx="5" cy="-196" r="6"/><circle cx="23" cy="-196" r="6"/></g><path d="M14-272l44 12-44 14ZM-58-220l34 9-34 11Z" fill="#c8283a"/><circle cx="-108" cy="-40" r="7" fill="#ffd45c"/></g>', 'ship'],
      [wave(552, '#1c566a') + wave(580, '#154458'), 'tide'],
      [wave(618, '#0f3346') + wave(660, '#0a2434') + '<g fill="#ffe9b0" opacity=".35"><path d="M400 640h120l-14 6h-92ZM420 672h90l-12 5h-66Z"/></g>', 'tide2']], 'ember', ['#ffcf5c', '#ff9d3c']],
    neon: () => [[
      [sky([[0, '#0a0322'], [.4, '#3a0f6e'], [.6, '#d6207f'], [.66, '#ff8a5c']]) + stars(80, 13, 330, '#bff'), ''],
      [(() => { const i = 'sc' + (++uid); return `<defs>${grad(i, [[0, '#fff07a'], [.5, '#ff7a4d'], [1, '#ff1f8f']])}<clipPath id="${i}c">${[0, 1, 2, 3, 4, 5, 6].map(k => `<path d="M200 ${190 + (k ? 118 + k * 20 : 0)}h400v${k ? 20 - k * 2 : 132}H200Z"/>`).join('')}</clipPath></defs>` + glow(400, 340, 260, '#ff3d9a', .75) + `<circle cx="400" cy="340" r="140" fill="url(#${i})" clip-path="url(#${i}c)"/>`; })()],
      [(() => { const r = rnd(31); let o = ''; for (let x = 0; x < 780; x += 34) { const d = Math.abs(x - 390) / 390, hh = 40 + r() * 70 + d * 120; o += `<path d="M${x} 505v${-hh}h30v${hh}Z" fill="#12062e"/><path d="M${x} ${505 - hh}h30" stroke="${r() > .5 ? '#19d8e8' : '#ff3dc8'}" stroke-width="2.500"/>`; for (let y = 505 - hh + 10; y < 496; y += 13) for (let c = 0; c < 3; c++) if (r() > .5) o += `<path d="M${x + 5 + c * 8} ${y}h4v5h-4Z" fill="${r() > .5 ? '#7dfff2' : '#ffd45c'}"/>`; } return o; })() + '<path d="M0 505h780v255H0Z" fill="#0d0428"/>' + Array.from({ length: 25 }, (_, i) => `<path d="M390 505L${390 + (i - 12) * 130} 760" stroke="#ff3dc8" stroke-width="1.600" opacity=".7"/>`).join('') + '<path d="M0 505h780" stroke="#7dfff2" stroke-width="3"/>']], 'grid', ['#19d8e8']],
    aurore: () => [[
      [sky([[0, '#030a18'], [.5, '#0a2b42'], [.72, '#1f6a70']]) + stars(130, 17, 460)],
      [(() => { const i = 'sc' + (++uid); return `<defs>${grad(i, [[0, '#7affc8', 0], [.45, '#4dffb0', .75], [1, '#19c0a0', 0]])}${grad(i + 'b', [[0, '#c48aff', 0], [.5, '#a35cff', .7], [1, '#5a2aff', 0]])}</defs><path d="M60 330q90-110 190-40t170-40 150 10 160-70V40Q640 130 560 90T400 60 240 100 60 90Z" fill="url(#${i})"/><path d="M120 420q110-90 200-30t190-50 200-20V200q-90 60-190 20t-200 40-200-10Z" fill="url(#${i}b)"/>`; })(), 'veil'],
      [(() => { const i = 'sc' + (++uid); return `<defs>${grad(i, [[0, '#b4ffd9', 0], [.5, '#5affc0', .6], [1, '#0fa3c0', 0]])}</defs><path d="M100 380q120-150 240-70t220-60 160-40V70q-90 90-190 50t-210 50-220 30Z" fill="url(#${i})"/>`; })(), 'veil2'],
      [peaks(560, 210, 4, 41, '#1b4a5e', '#10334a', '#c9f5ea') + '<path d="M0 560h780v200H0Z" fill="#0c3444"/><g fill="#7affc8" opacity=".25"><path d="M260 580h260l-20 7H280ZM300 604h190l-20 6H320ZM230 630h300l-26 8H256Z"/></g>' + pines(680, 12, 1.150, 8, '#051a24') + '<g transform="translate(395 690)"><path d="M-34 0v-30L0-56l34 26V0Z" fill="#3a2418"/><path d="M-44-26 0-62l44 36-6 8L0-48l-38 30Z" fill="#e8f8f4"/><path d="M-16-24h13v13h-13ZM6-24h13v13H6Z" fill="#ffcf5c"/></g>']], 'shoot', ['#ffffff', '#b4ffd9']],
    ornoir: () => [[
      [sky([[0, '#050403'], [.5, '#1d150a'], [1, '#050403']]) + glow(390, 330, 360, '#f2bd2e', .38)],
      [`<g fill="#ffd45c">${Array.from({ length: 16 }, (_, i) => `<path d="M390 330L${(390 + 700 * Math.cos(i * .3927)).toFixed(0)} ${(330 + 700 * Math.sin(i * .3927)).toFixed(0)}L${(390 + 700 * Math.cos(i * .3927 + .13)).toFixed(0)} ${(330 + 700 * Math.sin(i * .3927 + .13)).toFixed(0)}Z" opacity=".13"/>`).join('')}</g>`, 'rays'],
      ['<g fill="none" stroke="#e8b23a" stroke-linecap="round"><path d="M120 40q80 90 60 170t70 150-30 180 60 200M600 0q-50 110 10 190t-40 170 50 160-30 240" stroke-width="2.500" opacity=".75"/><path d="M180 210q60 10 96-30M250 360q50-20 80 20M610 190q-60 20-90-10M570 360q-60 10-84 60M220 540q60 0 70 40" stroke-width="1.400" opacity=".6"/></g>' +
        '<g transform="translate(390 330)"><path d="M-92 40-110-52l54 40L0-84l56 72 54-40L92 40Z" fill="#f2bd2e"/><path d="M0-84l56 72 54-40L92 40H0Z" fill="#c98a14"/><path d="M-92 48H92v20H-92Z" fill="#ffe08a"/><path d="M0 48h92v20H0Z" fill="#e0a526"/><g fill="#fff0b0"><circle cx="-110" cy="-56" r="9"/><circle cx="0" cy="-90" r="11"/><circle cx="110" cy="-56" r="9"/></g><path d="m0 0 14 18L0 38-14 18Z" fill="#e2364a"/><circle cx="-48" cy="20" r="8" fill="#35d6ff"/><circle cx="48" cy="20" r="8" fill="#35d6ff"/></g>'],
      [(() => { const r = rnd(77); let o = '<path d="M0 760V700Q190 560 390 612T780 690V760Z" fill="#8a5a08"/>'; for (let i = 0; i < 120; i++) { const x = r() * 780, top = 650 + Math.abs(x - 390) * .16 - 26, y = top + r() * (750 - top); o += `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${(r() * 50 - 25).toFixed(0)})"><ellipse cy="4" rx="17" ry="8" fill="#8f5f0a"/><ellipse rx="17" ry="8" fill="${['#ffd45c', '#f2bd2e', '#ffe48a'][i % 3]}"/><ellipse rx="11" ry="4.500" fill="none" stroke="#b67c10" stroke-width="1.500"/></g>`; } return o; })()]], 'gold', ['#ffe08a', '#f2bd2e', '#fff6d0']]
  };
  const html = (ref, view = '0 0 780 760', fit = 'xMidYMax') => S[ref]()[0].map(([s, c = '']) => `<svg class="scn ${c ? 'scn-' + c : ''}" viewBox="${view}" preserveAspectRatio="${fit} slice" aria-hidden="true">${s}</svg>`).join('');

  /* Particules : une seule boucle, 30 images par seconde, en pause quand le jeu n'est pas à l'écran. */
  function particles(cv, ref) {
    const [, kind, cols] = S[ref](), c = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, H = 0, ps = [], raf = 0, last = 0, alive = true; const k = Math.min(1.500, devicePixelRatio || 1), R = Math.random;
    const N = { snow: 46, fly: 22, petal: 24, spark: 30, bird: 6, ember: 24, grid: 0, shoot: 3, gold: 30 }[kind];
    const make = (first) => ({ x: R() * w, y: kind === 'ember' ? H + 10 - (first ? R() * H : 0) : first ? R() * H : -20, s: .5 + R(), a: R() * 6.283, v: .5 + R(), c: cols[Math.floor(R() * cols.length)], t: R() * 100 });
    const size = () => { w = cv.clientWidth; H = cv.clientHeight; cv.width = w * k; cv.height = H * k; ps = Array.from({ length: N }, () => make(true)); };
    const star = (x, y, r) => { c.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * .22 : r, a = i * Math.PI / 4; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); };
    function draw(t) {
      c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, H);
      if (kind === 'grid') {        // sol néon qui défile, calé sur l'horizon du décor
        const z = Math.max(w / 780, H / 760), y0 = H - 255 * z; c.strokeStyle = cols[0];
        for (let i = 0; i < 14; i++) { const d = ((i + t / 900 % 1) / 14) ** 2.400; c.globalAlpha = .25 + d * .7; c.lineWidth = 1 + d * 2; c.beginPath(); c.moveTo(0, y0 + d * 255 * z); c.lineTo(w, y0 + d * 255 * z); c.stroke(); }
        c.globalAlpha = 1; return;
      }
      for (const p of ps) {
        c.fillStyle = p.c; p.t += .033;
        if (kind === 'snow') { p.y += p.v * 1.700; p.x += Math.sin(p.t + p.a) * .6; c.globalAlpha = .85; c.beginPath(); c.arc(p.x, p.y, 1 + p.s * 1.700, 0, 7); c.fill(); }
        else if (kind === 'petal') { p.y += .7 + p.v * .9; p.x += Math.sin(p.t * 1.500 + p.a) * 1.100 + .4; p.a += .02; c.globalAlpha = .9; c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.scale(1, .5 + Math.abs(Math.sin(p.t * 2)) * .5); c.beginPath(); c.ellipse(0, 0, 4 + p.s * 3, 2.500 + p.s * 2, 0, 0, 7); c.fill(); c.restore(); }
        else if (kind === 'fly') { p.x += Math.sin(p.t * .9 + p.a) * .7; p.y += Math.cos(p.t * .7 + p.a * 2) * .6; const g = .35 + .65 * Math.abs(Math.sin(p.t * 1.300 + p.a)); c.globalAlpha = g * .22; c.beginPath(); c.arc(p.x, p.y, 9 * p.s + 4, 0, 7); c.fill(); c.globalAlpha = g; c.beginPath(); c.arc(p.x, p.y, 1.200 + p.s, 0, 7); c.fill(); }
        else if (kind === 'spark') { c.globalAlpha = Math.max(0, Math.sin(p.t * 1.600 + p.a)); if (c.globalAlpha < .03) { p.x = R() * w; p.y = R() * H; } star(p.x, p.y, 4 + p.s * 7); }
        else if (kind === 'ember') { p.y -= .6 + p.v; p.x += Math.sin(p.t * 1.800 + p.a) * .7; c.globalAlpha = Math.max(0, Math.min(1, p.y / H * 1.300)) * .9; c.beginPath(); c.arc(p.x, p.y, 1 + p.s, 0, 7); c.fill(); }
        else if (kind === 'gold') { p.y += .8 + p.v * 1.600; const f = Math.abs(Math.cos(p.t * 2.500 + p.a)); c.globalAlpha = .9; c.beginPath(); c.ellipse(p.x, p.y, (2 + p.s * 3) * f + .6, 2 + p.s * 3, .4, 0, 7); c.fill(); if (f > .97) star(p.x, p.y, 9); }
        else if (kind === 'bird') { p.x += .5 + p.v * .5; const y = H * .16 + p.a * H * .035, f = Math.sin(p.t * 7) * 5, s = 6 + p.s * 6; c.strokeStyle = p.c; c.lineWidth = 2.200; c.globalAlpha = .85; c.beginPath(); c.moveTo(p.x - s, y - f); c.quadraticCurveTo(p.x - s * .4, y - 4, p.x, y); c.quadraticCurveTo(p.x + s * .4, y - 4, p.x + s, y - f); c.stroke(); if (p.x > w + 20) p.x = -20; }
        else if (kind === 'shoot') { const u = (p.t * .35 + p.a) % 3; if (u < .5) { const x = w * (.1 + p.s * .5) + u * w * .9, y = H * .04 + p.v * H * .1 + u * H * .3, g = c.createLinearGradient(x - 70, y - 34, x, y); g.addColorStop(0, '#fff0'); g.addColorStop(1, p.c); c.globalAlpha = Math.sin(u * 6.283); c.strokeStyle = g; c.lineWidth = 2.500; c.beginPath(); c.moveTo(x - 70, y - 34); c.lineTo(x, y); c.stroke(); } }
        if (p.y > H + 20 || p.y < -30 || p.x < -40 || p.x > w + 40) if (kind !== 'bird') Object.assign(p, make(false), kind === 'fly' || kind === 'spark' ? { y: R() * H } : {});
      }
      c.globalAlpha = 1;
    }
    const loop = t => { if (!alive || !cv.isConnected) return; raf = requestAnimationFrame(loop); if (document.hidden || t - last < 32) return; last = t; if (cv.clientWidth !== w || cv.clientHeight !== H) size(); draw(t); };
    size(); draw(0); if (!still) raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }

  const HERO = { glacier: 215, emeraude: 400, lavande: 130, rubis: 400, cerisier: 200, tropiques: 300, corsaire: 235, neon: 230, aurore: 400, ornoir: 215 };       // hauteur où cadrer le bandeau d'accueil
  let current = '', halt = null;
  /* Installe le décor derrière toutes les pages. */
  function show(ref) {
    if (ref === current) return; current = ref; halt?.(); halt = null; $('#scene')?.remove();
    document.documentElement.classList.toggle('scened', !!S[ref]);
    if (!S[ref]) return;
    document.body.prepend(h(`<div id="scene" aria-hidden="true">${html(ref)}<canvas></canvas></div>`));
    halt = particles($('#scene canvas'), ref);
  }
  return { has: ref => !!S[ref], html, show, crop: ref => `<div class="scn-crop">${html(ref, '195 130 390 540', 'xMidYMid')}</div>`,
    hero: ref => `<div class="scn-crop">${html(ref, `${ref === 'lavande' ? 80 : 10} ${HERO[ref]} 560 290`, 'xMaxYMid')}</div>` };
})();
