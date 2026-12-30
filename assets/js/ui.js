'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const money = v => v.toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0') + ' €';
const fx = (v, d = 2) => v.toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '×';
function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

/* Icônes SVG (tracés sur une grille 24) */
const P = {
  flame: 'M13.200 1.500c.6 3.200-1 4.900-2.700 6.800C8.200 10.700 5.500 12.700 5.500 16a6.700 6.700 0 0 0 13.400.2c0-2.600-1.200-4.600-2.500-6.300-.3 1.400-1 2.300-2 2.800.6-4.200.3-8.200-1.200-11.200z',
  de: 'M12 1.500l8.700 5L12 11.500l-8.700-5zm0 3.600a1.900 1.300 0 1 0 0 2.700 1.900 1.300 0 0 0 0-2.700zM2.500 8l8.700 5v9.500l-8.700-5zm2.200 3.300v2.300l1.700 1V12.300zm3.300 5v2.300l1.700 1v-2.300zM21.500 8v9.500l-8.700 5V13zm-3.500 4.700v2.500l-1.900 1.100v-2.500z',
  crown: 'M3 7l5 4 4-7 4 7 5-4-2 12H5z',
  gem: 'M6 3h12l4 6-10 12L2 9z',
  star: 'M12 2l3 6.5 7 .8-5.200 4.800 1.400 7L12 17.600 5.800 21.100l1.400-7L2 9.300l7-.8z',
  bolt: 'M13 2L4 14h6l-1 8 9-12h-6z',
  skull: 'M12 2a9 9 0 0 0-6 15.7V22h3v-2h2v2h2v-2h2v2h3v-4.3A9 9 0 0 0 12 2zM8.5 14a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm7 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z',
  rocket: 'M14 3c4 0 7 0 7 0s0 3 0 7l-7 7-7-7zM7 10l-4 1 3 3zm7 7l-1 4-3-3zM4 17c2-1 4 1 3 3-1 1-4 1-4 1s0-3 1-4z',
  clover: 'M12 11c-1-3 0-7 2.500-7S18 7 15.500 9C18 7 21 8 21 10.500S17 14 13 12c3 1 4 6 1.500 7S11 17 12 13c-1 4-3 7-5 6s-1-5 3-7c-4 2-7 1-7-1.500S6 7 8.500 9C6 7 7 4 9.500 4S13 8 12 11z',
  shield: 'M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z',
  moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11z',
  spade: 'M12 2c3 4 9 7 9 11.500a4.500 4.500 0 0 1-8 2.800L14.500 22h-5l1.500-5.700a4.500 4.500 0 0 1-8-2.800C3 9 9 6 12 2z',
  heart: 'M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13z',
  club: 'M12 2a4.500 4.500 0 0 1 3.500 7.300A4.500 4.500 0 1 1 13 15.500L14.500 22h-5l1.500-6.500a4.500 4.500 0 1 1-2.500-6.200A4.500 4.500 0 0 1 12 2z',
  diamond: 'M12 2l8 10-8 10-8-10z',
  dice: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3 3.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zm8 0a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zm-4 4a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zm-4 4a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zm8 0a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z',
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z',
  grid: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z',
  trophy: 'M7 3h10v2h4v3a5 5 0 0 1-4.3 4.9A5 5 0 0 1 13 15.900V18h4v3H7v-3h4v-2.1a5 5 0 0 1-3.700-3A5 5 0 0 1 3 8V5h4zM5 7v1a3 3 0 0 0 2 2.800V7zm12 0v3.800A3 3 0 0 0 19 8V7z',
  chat: 'M4 4h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6 4V5a1 1 0 0 1 1-1z',
  user: 'M12 3a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zm0 11c5 0 9 2.500 9 6v1H3v-1c0-3.500 4-6 9-6z',
  gift: 'M3 8h4.500C5 6 6 3 8.500 3c1.700 0 3 2 3.500 3.500C12.500 5 13.800 3 15.500 3 18 3 19 6 16.500 8H21v4H3zm1 5h7v8H4zm9 0h7v8h-7z',
  check: 'M9 17l-5-5 2-2 3 3 9-9 2 2z',
  info: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1 9v6h2v-6zm0-4v2h2V7z',
  search: 'M10 3a7 7 0 0 1 5.600 11.200l5.700 5.700-1.400 1.400-5.700-5.700A7 7 0 1 1 10 3zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  back: 'M15 4l2 2-6 6 6 6-2 2-8-8z',
  send: 'M3 3l19 9-19 9 3-9zm3 9h8',
  volume: 'M4 9h4l5-5v16l-5-5H4zm12-1a6 6 0 0 1 0 8z',
  mute: 'M4 9h4l5-5v16l-5-5H4zm11 1l1.400-1.400L19 11.200l2.600-2.600L23 10l-2.600 2.600L23 15.200l-1.400 1.400L19 14l-2.600 2.600L15 15.200l2.600-2.600z',
  wallet: 'M3 6a2 2 0 0 1 2-2h13v3h2a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2zm13 6v3h4v-3z',
  bomb: 'M10 7a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zm4-1l2-2 1.500 1.500L19 4l1 1-1.500 1.500L20 8l-2 2z',
  egg: 'M12 2c4 0 7 8 7 12a7 7 0 0 1-14 0C5 10 8 2 12 2z',
  car: 'M7 3h10l2 6v11h-3v-2H8v2H5V9zm1.500 2L7.500 9h9l-1-4zM8 12a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zm8 0a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z',
  bird: 'M9 3h4l1 3 4 2-3 2v3a6 6 0 0 1-4 5.700V22h-2v-3h-1v3H6v-4a7 7 0 0 1 0-10c0-3 1-4 3-5z',
  target: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  snake: 'M16 2a5 5 0 0 1 0 10H8a2 2 0 0 0 0 4h11l2 3-2 3H8A6 6 0 0 1 8 8h8a1 1 0 0 0 0-2h-4V2z',
  cards: 'M4 5l9-3 6 17-9 3zM2 8l1.500-.5L8 21l-2 .5zM19 6l3 1-2 9z',
  wheel: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1 2.100A8 8 0 0 0 4.100 11H11zm2 0V11h6.900A8 8 0 0 0 13 4.100zM11 13H4.100a8 8 0 0 0 6.900 6.900zm2 0v6.900a8 8 0 0 0 6.900-6.900z',
  chart: 'M3 3h2v16h16v2H3zm4 11l5-6 3 3 5-6 1.500 1.300L15 14l-3-3-3.500 4.300z',
  drill: 'M8 2h8v5H8zM7 8h10l-2 4h1l-3 4h1l-2 6-2-6h1l-3-4h1z',
  bars: 'M3 10h4v11H3zm7-7h4v18h-4zm7 11h4v7h-4z',
  drop: 'M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM8 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm8 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM4 17a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm8 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm8 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  box: 'M12 2l9 4.500v11L12 22l-9-4.500v-11zm0 2.200L6.500 7 12 9.700 17.500 7zM5 8.700v7.600l6 3v-7.600z',
  coin: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm-1 3h2v8h-2z',
  hand: 'M7 11V5a1.500 1.500 0 0 1 3 0v5h1V3.500a1.500 1.500 0 0 1 3 0V10h1V5a1.500 1.500 0 0 1 3 0v9c0 5-3 8-7 8-3 0-5-2-8-8-1-2 1-3 2.500-1.500z',
  up: 'M12 4l8 10H4z', down: 'M12 20L4 10h16z'
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${P[n] || P.star}"/></svg>`;

/* Logo : un dé dont les faces rougeoient comme une braise. */
const LOGO = `<svg class="brandmark" viewBox="0 0 48 52" aria-hidden="true"><path d="M24 2 45 14 24 26 3 14Z" fill="#ffd27a"/><path d="M3 14 24 26v24L3 38Z" fill="#ff8a1f"/><path d="M45 14 24 26v24l21-12Z" fill="#c2310f"/>
  <path d="M24 2 45 14v24L24 50 3 38V14Z" fill="none" stroke="#fff3d6" stroke-opacity=".35"/><ellipse cx="24" cy="14" rx="5" ry="3" fill="#7a1a06"/>
  <g fill="#fff3d6"><ellipse cx="9" cy="24" rx="2.600" ry="3.600" transform="rotate(-20 9 24)"/><ellipse cx="18" cy="40" rx="2.600" ry="3.600" transform="rotate(-20 18 40)"/><ellipse cx="39.500" cy="22.500" rx="2.500" ry="3.500" transform="rotate(20 39.500 22.500)"/><ellipse cx="34.500" cy="32" rx="2.500" ry="3.500" transform="rotate(20 34.500 32)"/><ellipse cx="29.500" cy="41.500" rx="2.500" ry="3.500" transform="rotate(20 29.500 41.500)"/></g></svg>`;
const brand = big => `<div class="logo ${big ? 'big' : ''}">${LOGO}<span>Braise</span></div>`;
/* Objets en image (planches découpées) */
const obj = (name, cls = '') => `<img class="obj ${cls}" src="assets/img/objets/${name}.webp" alt="" draggable="false">`;

const AVATAR_ICONS = ['flame','crown','gem','star','bolt','skull','rocket','clover','shield','moon','spade','dice'];
const AVATAR_COLORS = ['#ff7a1a','#ff4d6d','#b86bff','#5b8cff','#22c7e8','#21d07a','#f5c542','#8c9bb5'];
function avatar(u, size = 36) {
  const dot = u.online ? '<i class="dot"></i>' : '';
  const inner = u.look ? character(u.look) : u.photo ? `<img src="${esc(u.photo)}" alt="">` : icon(u.icon);
  return `<span class="av t${u.tier || 0}" style="--s:${size}px;--c:${esc(u.color)}">${inner}${dot}</span>`;
}

const SUITS = ['spade','heart','diamond','club'];
const RANKS = ['A','2','3','4','5','6','7','8','9','10','V','D','R'];
function cardHTML(c, cls = '', delay = 0, skin) {
  const key = skin ?? (typeof App !== 'undefined' ? App.me?.skin : ''), k = key && App.catalog?.skins[key];
  const style = `animation-delay:${delay}ms` + (k ? `;--pb:${k.bg};--pi:${k.ink};--pr:${k.red};--pe:${k.edge};--p1:${k.b1};--p2:${k.b2}` : '');
  if (k) cls += ' sk';
  if (c === null) return `<div class="pc back ${cls}" style="${style}">${icon('de')}</div>`;
  const s = Math.floor(c / 13);
  return `<div class="pc ${s === 1 || s === 2 ? 'red' : ''} ${cls}" style="${style}"><b>${RANKS[c % 13]}</b>${icon(SUITS[s])}</div>`;
}

async function api(action, data) {
  const isForm = data instanceof FormData;
  let res, json;
  try {
    res = await fetch('api.php?a=' + action, { method: 'POST', headers: isForm ? { 'X-Braise': '1' } : { 'X-Braise': '1', 'Content-Type': 'application/json' }, body: isForm ? data : JSON.stringify(data || {}) });
    json = await res.json();
  } catch { throw new Error('Connexion au serveur impossible'); }
  if (!json.ok) { const e = new Error(json.error); e.status = res.status; if (res.status === 401 && action !== 'login') window.dispatchEvent(new Event('braise:logout')); throw e; }
  return json;
}

function toast(html, type = '', ms = 3500, onClick) {
  const t = h(`<div class="toast ${type}">${html}</div>`);
  t.onclick = () => { t.remove(); onClick && onClick(); };
  $('#toasts').append(t);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}
const oops = e => toast(esc(e.message), 'err');

function modal(html) {
  const m = $('#modal');
  m.innerHTML = `<div class="sheet"><button class="x" aria-label="Fermer">&times;</button>${html}</div>`;
  m.hidden = false;
  m.onclick = e => { if (e.target === m || e.target.closest('.x')) closeModal(); };
  return m.firstElementChild;
}
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }

/* Sons synthétisés : aucun fichier audio nécessaire */
const Sound = {
  on: localStorage.getItem('braise.sound') !== '0', ctx: null,
  tone(f, dur = .08, type = 'sine', vol = .05, when = 0) {
    if (!this.on) return;
    try {
      this.ctx ||= new AudioContext();
      const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur);
    } catch { /* audio indisponible */ }
  },
  click() { this.tone(420, .05, 'triangle'); },
  tick() { this.tone(900, .025, 'square', .015); },
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, .16, 'triangle', .06, i * .07)); },
  lose() { this.tone(180, .22, 'sawtooth', .03); this.tone(130, .28, 'sawtooth', .03, .08); },
  ping() { this.tone(880, .12, 'sine', .08); this.tone(1320, .18, 'sine', .08, .1); }
};

function burst(el, n = 28) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  for (let i = 0; i < n; i++) {
    const p = h(`<i class="spark" style="left:${x}px;top:${y}px;background:${['#ff7a1a','#f5c542','#21d07a','#fff'][i % 4]}"></i>`);
    document.body.append(p);
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 160;
    p.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 80}px) scale(.2) rotate(360deg)`, opacity: 0 }],
      { duration: 800 + Math.random() * 500, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => p.remove();
  }
}
