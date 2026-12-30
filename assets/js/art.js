'use strict';
/* Dessins maison : autocollants des jeux et personnage 2D. */
const STICKERS = {
  rock: '<path d="M14 66 22 34 48 16l30 12 12 34-14 22H26Z" fill="#8f9bb3"/><path d="M22 34 48 16l4 26-24 10Z" fill="#c3ccdd"/><path d="m48 16 30 12-8 20-18-6Z" fill="#aab5ca"/><path d="M52 42 70 48l6 36H48L28 52Z" fill="#7f8ba5"/><path d="M70 48l8-20 12 34-14 22Z" fill="#66718b"/><path d="M28 52 48 84H26L14 66Z" fill="#6f7b95"/>',
  paper: '<path d="M24 12h38l16 16v60H24Z" fill="#fff6e3"/><path d="M62 12v16h16Z" fill="#e2c999"/><path d="M34 40h34M34 52h34M34 64h34M34 76h20" stroke="#5aa2ff" stroke-width="4" stroke-linecap="round"/><path d="M34 26h16" stroke="#ff7a1a" stroke-width="5" stroke-linecap="round"/>',
  scissors: '<path d="M26 10 56 58l-8 6L22 18Z" fill="#dfe7f5"/><path d="M74 10 44 58l8 6 26-46Z" fill="#b4c0d6"/><circle cx="50" cy="55" r="4" fill="#4a5876"/><g fill="none" stroke-width="8"><ellipse cx="33" cy="76" rx="11" ry="13" stroke="#ff4d6d" transform="rotate(28 33 76)"/><ellipse cx="67" cy="76" rx="11" ry="13" stroke="#ff7a1a" transform="rotate(-28 67 76)"/></g>',
  hen: '<path d="M30 84v8m-7 0h12M54 84v8m-7 0h12" stroke="#ff9a1f" stroke-width="5" stroke-linecap="round"/><path d="M12 40c-6 26 10 46 34 46 26 0 38-18 36-40-1-18-12-28-24-28-14 0-18 14-24 22-7 8-16 8-22 0Z" fill="#ffd84a"/><path d="M26 58c4 14 22 16 30 4-8-2-10-12-20-12-5 0-9 3-10 8Z" fill="#f2ae1c"/><path d="M50 20c-4-8 2-13 7-8 2-8 11-7 11 0 6-2 9 5 4 10Z" fill="#ff4d5e"/><path d="m80 38 14 6-14 7Z" fill="#ff8a1f"/><path d="M78 52c6 2 5 12-1 12-5 0-6-8-3-12Z" fill="#ff4d5e"/><circle cx="68" cy="38" r="5.500" fill="#1b2130"/><circle cx="70" cy="36" r="1.800" fill="#fff"/>',
  car: '<rect x="16" y="22" width="12" height="18" rx="5" fill="#141a27"/><rect x="72" y="22" width="12" height="18" rx="5" fill="#141a27"/><rect x="16" y="64" width="12" height="18" rx="5" fill="#141a27"/><rect x="72" y="64" width="12" height="18" rx="5" fill="#141a27"/><rect x="22" y="6" width="56" height="88" rx="20" fill="#ff4d3d"/><path d="M44 6h12v88H44Z" fill="#fff" opacity=".85"/><path d="M30 60c12-5 28-5 40 0l-5 14H35Z" fill="#21304f"/><path d="M33 22h34l3 9c-12 3-28 3-40 0Z" fill="#21304f"/><rect x="33" y="33" width="34" height="25" rx="8" fill="#d8301f"/><circle cx="33" cy="87" r="5" fill="#fff3b0"/><circle cx="67" cy="87" r="5" fill="#fff3b0"/>'
};
const sticker = (k, cls = '') => `<svg class="sticker ${cls}" viewBox="0 0 100 100" aria-hidden="true"><g stroke-linejoin="round">${STICKERS[k]}</g></svg>`;

/* ---------- Personnage : une suite de 9 numéros « peau.cheveux.couleur.yeux.bouche.haut.couleur.accessoire.fond » ---------- */
const LOOK_KEYS = ['skin', 'hair', 'hairc', 'eyes', 'mouth', 'top', 'topc', 'extra', 'back'];
const LOOK_NAMES = { skin: 'Peau', hair: 'Coiffure', hairc: 'Couleur des cheveux', eyes: 'Yeux', mouth: 'Bouche', top: 'Tenue', topc: 'Couleur de la tenue', extra: 'Accessoire', back: 'Fond' };
const L_SKIN = [['#ffe0c7', '#f0bd9a'], ['#f6c9a0', '#dfa273'], ['#dda06d', '#bf7f4c'], ['#b77643', '#955a2d'], ['#87512c', '#683b1c'], ['#5b351f', '#432513']];
const L_HAIR = ['#1d1a20', '#4b2c1a', '#8a5227', '#e0ac4c', '#c8452a', '#d7dbe4', '#4d8dff', '#ff5fa8'];
const L_TOP = ['#ff7a1a', '#e2364a', '#7b4dff', '#2f7bff', '#14b8a6', '#2fa84f', '#f3f5fa', '#262d3d'];
const L_BACK = ['#39466a', '#7a2f45', '#1f6b5c', '#5b3f9e', '#a33612', '#a8740f'];
function character(code) {
  const v = String(code).split('.').map(Number), o = Object.fromEntries(LOOK_KEYS.map((k, i) => [k, v[i] || 0]));
  const [s, d] = L_SKIN[o.skin] || L_SKIN[0], hc = L_HAIR[o.hairc] || L_HAIR[0], t = L_TOP[o.topc] || L_TOP[0], ink = '#1b2130';
  const back = ['', '', '', '', '<path d="M0 100c4-26 14-22 14-42 12 10 10 22 20 18 2-20 10-24 14-46 12 16 10 32 20 44 8-4 4-14 14-20 0 20 14 22 18 46Z" fill="#ff8a1f" opacity=".75"/>',
    Array.from({ length: 12 }, (_, i) => `<path d="M50 50 44-30h12Z" fill="#ffd564" opacity=".5" transform="rotate(${i * 30} 50 50)"/>`).join('')][o.back] || '';
  const behind = { 3: `<circle cx="50" cy="35" r="29" fill="${hc}"/>`, 4: `<path d="M24 40c0-34 52-34 52 0v36H24Z" fill="${hc}"/>`, 5: `<circle cx="50" cy="12" r="10" fill="${hc}"/>`, 7: `<path d="M23 42c0-36 54-36 54 0 0 16 4 26 8 36H15c4-10 8-20 8-36Z" fill="${hc}"/>` }[o.hair] || '';
  const body = 'M12 102c0-20 14-27 28-28h20c14 1 28 8 28 28Z';
  const top = [`<path d="${body}" fill="${t}"/><path d="M39 74c3 9 19 9 22 0Z" fill="${s}"/>`,
    `<path d="${body}" fill="${t}"/><path d="M32 76c4 14 32 14 36 0-10-6-26-6-36 0Z" fill="#0004"/><path d="M42 84v12M58 84v12" stroke="#fff" stroke-width="2.500" stroke-linecap="round"/>`,
    `<path d="${body}" fill="${t}"/><path d="M40 73 50 84l10-11 6 6-10 13-6-7-6 7-10-13Z" fill="#fff"/><path d="M50 86v16" stroke="#0005" stroke-width="2"/>`,
    `<path d="${body}" fill="${t}"/><path d="M40 74h20l-6 28h-8Z" fill="#f3f5fa"/><path d="m40 74-8 6 12 22h4Zm20 0 8 6-12 22h-4Z" fill="#0004"/>`,
    `<path d="${body}" fill="#1c2233"/><path d="M39 74h22L50 102Z" fill="#fff"/><path d="m39 74-7 6 18 22Zm22 0 7 6-18 22Z" fill="#2c3550"/><path d="m50 82-9-5v10Zm0 0 9-5v10Z" fill="${t}"/>`,
    `<path d="${body}" fill="${t}"/><path d="M36 75c4 12 24 12 28 0l6 3c-6 18-34 18-40 0Z" fill="#ffd34d"/><path d="M50 88v14" stroke="#ffd34d" stroke-width="5"/><circle cx="50" cy="90" r="4.500" fill="#e2364a" stroke="#fff3c4" stroke-width="1.500"/>`][o.top] || '';
  const eye = [`<circle cx="41" cy="47" r="3.200" fill="${ink}"/><circle cx="59" cy="47" r="3.200" fill="${ink}"/>`,
    `<path d="M36.500 48c2-5 7-5 9 0M54.500 48c2-5 7-5 9 0" fill="none" stroke="${ink}" stroke-width="2.600" stroke-linecap="round"/>`,
    `<g fill="#fff"><circle cx="41" cy="47" r="5.500"/><circle cx="59" cy="47" r="5.500"/></g><circle cx="42" cy="47" r="2.800" fill="${ink}"/><circle cx="58" cy="47" r="2.800" fill="${ink}"/>`,
    `<path d="M36 46h10M54 46h10" stroke="${ink}" stroke-width="2.600" stroke-linecap="round"/><path d="M38 47a3.200 3.200 0 0 0 6 0M56 47a3.200 3.200 0 0 0 6 0" fill="${ink}"/>`][o.eyes] || '';
  const mouth = ['<path d="M42 59c4 5 12 5 16 0" fill="none" stroke="#7a2626" stroke-width="2.600" stroke-linecap="round"/>', '<path d="M44 61h12" stroke="#7a2626" stroke-width="2.600" stroke-linecap="round"/>',
    '<path d="M41 57h18c0 12-18 12-18 0Z" fill="#7a2626"/><path d="M43 57h14v3H43Z" fill="#fff"/>', '<path d="M44 61c5 2 10 0 13-4" fill="none" stroke="#7a2626" stroke-width="2.600" stroke-linecap="round"/>'][o.mouth] || '';
  const hair = ['', '<path d="M28 42c-3-30 47-32 44 0-3-8-8-12-14-13-8 3-20 3-26 4-2 2-3 5-4 9Z"/>', '<path d="M27 42 24 26l9 3 2-13 10 7 7-12 6 12 11-5-1 12 8 1-4 13c-4-9-10-13-22-13s-19 4-23 11Z"/>',
    '<path d="M28 40c-2-22 46-22 44 0-8-9-36-9-44 0Z"/>', '<path d="M26 58c-6-48 54-48 48 0-3-14-8-22-18-26-6 6-14 8-24 9-3 5-5 10-6 17Z"/>', '<path d="M28 42c-3-30 47-30 44 0-8-15-36-15-44 0Z"/>',
    '<path d="M27 46c-8-6-4-18 4-19 2-10 14-13 20-7 8-6 20 0 20 9 7 4 7 13 2 18-3-9-7-12-12-13-7 4-20 4-26 1-4 2-6 6-8 11Z"/>', '<path d="M27 50c-4-40 50-40 46 0-2-13-9-20-23-20s-21 7-23 20Zm0 4c2 14 12 20 23 20s21-6 23-20l5 18c-8 12-48 12-56 0Z"/>'][o.hair] || '';
  const extra = ['', `<g fill="#ffffff2e" stroke="${ink}" stroke-width="2.400"><circle cx="41" cy="47" r="8"/><circle cx="59" cy="47" r="8"/><path d="M49 46h2" /></g>`,
    '<path d="M26 34c0-32 48-32 48 0Z" fill="#e2364a"/><rect x="23" y="30" width="54" height="9" rx="4.500" fill="#fff"/><circle cx="50" cy="8" r="6" fill="#fff"/>',
    '<path d="M31 42h38l-2 10c-2 5-12 5-14 0l-2-5h-2l-2 5c-2 5-12 5-14 0Z" fill="#10141f"/><path d="m36 44 5 0-4 6Z" fill="#fff8"/>',
    '<path d="M27 34c0-28 46-28 46 0Z" fill="#2f7bff"/><path d="M27 34h46l16 5c-14 3-40 2-62 0Z" fill="#1c57c4"/><circle cx="50" cy="13" r="2.500" fill="#fff"/>',
    '<path d="M24 46c-2-42 54-42 52 0" fill="none" stroke="#232a3b" stroke-width="5"/><rect x="18" y="40" width="11" height="19" rx="5" fill="#ff7a1a"/><rect x="71" y="40" width="11" height="19" rx="5" fill="#ff7a1a"/>',
    '<path d="M32 28 34 0h32l2 28Z" fill="#1c2233"/><path d="M32.500 20h35l.5 8h-36Z" fill="#e2364a"/><ellipse cx="50" cy="29" rx="30" ry="5" fill="#10141f"/>',
    '<path d="m27 30-4-24 14 11L50 2l13 15L77 6l-4 24Z" fill="#ffc531"/><path d="M27 26h46v6H27Z" fill="#e59b12"/><circle cx="50" cy="20" r="3.500" fill="#e2364a"/><circle cx="36" cy="22" r="2.500" fill="#2f7bff"/><circle cx="64" cy="22" r="2.500" fill="#2f7bff"/>'][o.extra] || '';
  return `<svg class="me2d" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true"><path d="M0 0h100v100H0Z" fill="${L_BACK[o.back] || L_BACK[0]}"/>${back}${behind}<path d="M42 62h16v16c-4 5-12 5-16 0Z" fill="${d}"/>${top}
    <circle cx="28" cy="49" r="5" fill="${d}"/><circle cx="72" cy="49" r="5" fill="${d}"/><path d="M28 44c0-26 44-26 44 0 0 17-9 27-22 27S28 61 28 44Z" fill="${s}"/><g fill="#ff6a5a" opacity=".22"><circle cx="35" cy="56" r="4.500"/><circle cx="65" cy="56" r="4.500"/></g><path d="M50 49v5" stroke="${d}" stroke-width="2.600" stroke-linecap="round"/>${eye}${mouth}<g fill="${hc}">${hair}</g>${extra}</svg>`;
}
