'use strict';
/* Boutique du pirate, page Personnaliser, roulettes, thèmes et coffres 3D. */
P.brush = 'M20.700 3.300a2 2 0 0 0-2.800 0L9.500 11.700l2.800 2.800 8.400-8.400a2 2 0 0 0 0-2.800zM8 13a3.500 3.500 0 0 0-3.500 3.500c0 1.500-1 2.500-2.500 3 1.200 1.300 3 2 4.800 2A4.300 4.300 0 0 0 11 17.200a4.200 4.200 0 0 0-3-4.200z';

/* ---------- Roulette ---------- */
const WHEEL_ORDER = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const WHEEL_RED = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
const WHEEL_BASE = { name: 'Classique', r1: '#c01f33', r2: '#c01f33', b1: '#12151c', b2: '#12151c', g1: '#128a45', g2: '#128a45', metal: '#d8a94a', w1: '#7d4a23', w2: '#5a3217', felt: '', mark: '' };
const wheelOf = ref => App.catalog?.wheels?.[ref] || WHEEL_BASE;
const wheelVars = ref => { const w = wheelOf(ref); return `--wr:linear-gradient(160deg,${w.r1},${w.r2});--wb:linear-gradient(160deg,${w.b1},${w.b2});--wg:linear-gradient(160deg,${w.g1},${w.g2});--wm:${w.metal};--ww1:${w.w1};--ww2:${w.w2}` + (w.felt ? `;--wf:radial-gradient(circle at 50% 20%,color-mix(in srgb,${w.felt} 85%,#fff),color-mix(in srgb,${w.felt} 70%,#000))` : ''); };
let wheelId = 0;
function wheelSVG(ref, cls = '') {
  const w = wheelOf(ref), id = 'wg' + (++wheelId), kind = n => n === 0 ? 'g' : WHEEL_RED.includes(n) ? 'r' : 'b';
  const grad = k => `<radialGradient id="${id}${k}" gradientUnits="userSpaceOnUse" cx="100" cy="100" r="88"><stop offset=".68" stop-color="${w[k + '2']}"/><stop offset="1" stop-color="${w[k + '1']}"/></radialGradient>`;
  const pockets = WHEEL_ORDER.map((n, i) => {
    const a = i * 360 / 37, b = a + 360 / 37, p = (r, d) => { const t = (d - 90) * Math.PI / 180; return `${(100 + r * Math.cos(t)).toFixed(2)},${(100 + r * Math.sin(t)).toFixed(2)}`; }, k = kind(n);
    const fill = ref === 'arcenciel' && n ? (k === 'r' ? `hsl(${i * 9.700} 85% 52%)` : `hsl(${i * 9.700} 55% 17%)`) : `url(#${id}${k})`;
    return `<path d="M${p(88, a)} A88,88 0 0 1 ${p(88, b)} L${p(60, b)} A60,60 0 0 0 ${p(60, a)}Z" fill="${fill}" stroke="${w.metal}" stroke-width=".6"/><text transform="rotate(${a + 180 / 37} 100 100)" x="100" y="22">${n}</text>`;
  }).join('');
  const marks = w.mark ? Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45} 100 100) translate(94 47) scale(.5)"><path d="${P[w.mark]}" fill="${w.metal}"/></g>`).join('') : '';
  return `<svg class="${cls}" viewBox="0 0 200 200" aria-hidden="true"><defs>${['r', 'b', 'g'].map(grad).join('')}<radialGradient id="${id}c"><stop offset=".3" stop-color="${w.w1}"/><stop offset="1" stop-color="${w.w2}"/></radialGradient></defs>
    <circle cx="100" cy="100" r="92" fill="${w.metal}"/>${pockets}<circle cx="100" cy="100" r="60" fill="url(#${id}c)" stroke="${w.metal}" stroke-width="2"/>${marks}<circle cx="100" cy="100" r="34" fill="${w.w2}" stroke="${w.metal}"/><path d="M100 68v64M68 100h64" stroke="${w.metal}" stroke-width="4" stroke-linecap="round"/><circle cx="100" cy="100" r="9" fill="${w.metal}" stroke="#0006" stroke-width="2"/></svg>`;
}
const wheelPreview = (ref, turn) => `<div class="sh-wheel ${turn ? 'turn' : ''}" style="${wheelVars(ref)}">${wheelSVG(ref)}</div>`;

/* ---------- Thèmes ---------- */
const THEME_BASE = { name: 'Braise', acc2: '#ffc45a', acc: '#ff7a1a', bg: '#121720', bg2: '#1a2130', bg3: '#232c3f', line: '#303a50', g1: '#3a1d12', g2: '#1c2550' };
const themeOf = ref => App.catalog?.themes?.[ref] || THEME_BASE;
function applyTheme(ref) {
  const root = document.documentElement, t = App.catalog?.themes?.[ref];
  const v = t && { '--bg': t.bg, '--bg2': t.bg2, '--bg3': t.bg3, '--line': t.line, '--acc': t.acc, '--acc2': t.acc2, '--g1': t.g1, '--g2': t.g2, '--bar': t.bg2 + 'eb', '--bx1': t.bg3, '--bx2': t.bg2, '--go1': t.acc2, '--go2': t.acc, '--go3': `color-mix(in srgb,${t.acc} 58%,#000)`, '--deep': t.bg };
  for (const k of ['--bg', '--bg2', '--bg3', '--line', '--acc', '--acc2', '--g1', '--g2', '--bar', '--bx1', '--bx2', '--go1', '--go2', '--go3', '--deep']) v ? root.style.setProperty(k, v[k]) : root.style.removeProperty(k);
  SCENE.show(t ? ref : '');
  $('meta[name=theme-color]')?.setAttribute('content', t ? t.bg : '#121720');
}
const themePreview = ref => { const t = themeOf(ref); return `<div class="sh-scene ${ref ? '' : 'plain'}" style="--tb:${t.bg};--ta:${t.acc};--ta2:${t.acc2}">${SCENE.has(ref) ? SCENE.crop(ref) : ''}<div class="sh-mock"><i></i><u></u><b></b></div></div>`; };
/* Essai d'un thème dans tout le jeu pendant trois minutes. */
let trialTimer = 0;
function tryTheme(ref) {
  clearTimeout(trialTimer); $('.sh-trial')?.remove(); App.tryTheme = ref || ''; applyTheme(App.tryTheme || App.me?.theme);
  if (!ref) return;
  const t = themeOf(ref), bar = h(`<div class="sh-trial"><p><small>Essai de 3 minutes</small><b>${t.name}</b></p><button class="btn ghost" data-stop>Arrêter</button><button class="btn go" data-buy>${money(t.price / 100)}</button></div>`);
  $('#app').append(bar); trialTimer = setTimeout(() => { tryTheme(''); toast('Essai terminé', 'ok'); App.shopDraw?.(); }, 180000);
  $('[data-stop]', bar).onclick = () => { Sound.click(); tryTheme(''); App.shopDraw?.(); };
  $('[data-buy]', bar).onclick = async e => { e.target.disabled = true; try { const r = await api('shop_buy', { kind: 'theme', ref }); tryTheme(''); Sound.win(); toast('Acheté et équipé', 'ok'); App.setMe(r.me); App.shopLoad?.(); } catch (err) { oops(err); e.target.disabled = false; } };
}
/* Essai d'une roulette : on lance la bille autant qu'on veut, sans mise. */
function tryWheel(ref, onBuy) {
  const d = wheelOf(ref), s = { turn: 0, ball: 0 };
  const m = modal(`<div class="pcard sh-demo" style="${wheelVars(ref)}"><h3>${d.name}</h3><p class="hint">Essai gratuit, sans mise.</p>${wheelStage(ref)}<div class="sh-last"></div><button class="btn go" data-roll>Lancer la bille</button>${onBuy ? `<button class="btn" data-buy>Acheter ${money(d.price / 100)}</button>` : ''}</div>`), go = $('[data-roll]', m);
  const roll = async () => {
    go.disabled = true; const n = Math.floor(Math.random() * 37); await rollWheel(m, s, n); if (!go.isConnected) return;
    const l = $('.sh-last', m); l.prepend(h(`<i class="${n === 0 ? 'g' : WHEEL_RED.includes(n) ? 'r' : 'b'}">${n}</i>`)); if (l.children.length > 7) l.lastChild.remove(); go.disabled = false;
  };
  go.onclick = roll; if (onBuy) $('[data-buy]', m).onclick = () => { closeModal(); onBuy(); }; roll();
}

/* ---------- Le pirate ---------- */
const PIRATE = `<svg class="sh-pirate" viewBox="0 0 360 230" aria-hidden="true">
  <path d="M0 0h360v230H0Z" fill="#17324a"/><circle cx="292" cy="62" r="26" fill="#ffe9b0"/><circle cx="303" cy="55" r="23" fill="#17324a"/>
  <g fill="#fff" opacity=".7"><circle cx="40" cy="60" r="1.500"/><circle cx="82" cy="44" r="1.200"/><circle cx="250" cy="48" r="1.400"/><circle cx="330" cy="98" r="1.400"/><circle cx="64" cy="96" r="1.200"/></g>
  <path d="M0 150q22-12 45 0t45 0 45 0 45 0 45 0 45 0 45 0 45 0v80H0Z" fill="#1f5a78"/><path d="M0 163q22-10 45 0t45 0 45 0 45 0 45 0 45 0 45 0 45 0v70H0Z" fill="#174a66"/>
  <path d="M12 0h12v190H12ZM336 0h12v190h-12Z" fill="#6b3d1c"/>
  <g class="sh-body"><path d="M104 200c0-46 32-60 58-62h36c26 2 58 16 58 62Z" fill="#8e1f33"/><path d="M160 138h40l-8 62h-24Z" fill="#f4ead2"/><path d="m160 138-20 12 26 50h6Zm40 0 20 12-26 50h-6Z" fill="#b22a42"/><g fill="#ffd45c"><circle cx="146" cy="170" r="4"/><circle cx="152" cy="186" r="4"/><circle cx="214" cy="170" r="4"/><circle cx="208" cy="186" r="4"/></g>
    <path d="M166 124h28v18q-14 10-28 0Z" fill="#c98350"/><circle cx="140" cy="99" r="8" fill="#c98350"/><circle cx="220" cy="99" r="8" fill="#c98350"/><circle cx="222" cy="112" r="5" fill="none" stroke="#ffd45c" stroke-width="3"/>
    <path d="M140 92c0-34 80-34 80 0 0 30-16 46-40 46s-40-16-40-46Z" fill="#e3a06a"/>
    <path d="M140 100c4 6 14 10 22 8 8-6 28-6 36 0 8 2 18-2 22-8 2 32-14 58-40 58s-42-26-40-58Z" fill="#3a2418"/><path d="M165 116c8-6 22-6 30 0-4 12-26 12-30 0Z" fill="#6e1c20"/><path d="M167 116h26v4h-26Z" fill="#fff"/><path d="M178 116h6v4h-6Z" fill="#ffd45c"/>
    <path d="M154 109c8-10 20-8 26-2 6-6 18-8 26 2-10 4-18 2-26-1-8 3-16 5-26 1Z" fill="#4d3122"/><path d="M180 92c6 4 8 10 0 12s-8-2-6-4" fill="#d18a54"/>
    <circle cx="197" cy="90" r="6" fill="#fff"/><circle class="sh-eye" cx="198" cy="91" r="3.200" fill="#1b2130"/><path d="M188 79q9-6 18 0" fill="none" stroke="#3a2418" stroke-width="4" stroke-linecap="round"/>
    <path d="M150 82q12-6 24 0v10q-12 14-24 0Z" fill="#15181f"/><path d="M138 82 224 72" stroke="#15181f" stroke-width="3"/>
    <path d="M118 78c6-20 16-24 26-26 6-30 66-30 72 0 10 2 20 6 26 26-30-14-94-14-124 0Z" fill="#1d2233"/><path d="M118 78c30-14 94-14 124 0" fill="none" stroke="#ffd45c" stroke-width="5" stroke-linecap="round"/><path d="M180 38 192 45v13l-12 7-12-7V45Z" fill="#ffd45c"/><g fill="#1d2233"><circle cx="175" cy="48" r="2"/><circle cx="185" cy="48" r="2"/><circle cx="180" cy="52" r="2"/><circle cx="175" cy="57" r="2"/><circle cx="185" cy="57" r="2"/></g></g>
  <g class="sh-bird"><path d="M240 128c-4-20 6-34 20-34s22 14 18 36c-4 20-14 28-22 28s-14-12-16-30Z" fill="#1fb06a"/><path d="M262 120c10 4 14 18 2 34-10-6-12-26-2-34Z" fill="#2f7bff"/><path d="M252 156l4 22 6-22Z" fill="#e2364a"/><circle cx="254" cy="108" r="6" fill="#fff"/><circle cx="253" cy="108" r="3" fill="#1b2130"/><path d="M244 108c-10 0-12 12-4 14 6-2 8-8 4-14Z" fill="#ffb12e"/><path d="M256 95q4-12 10-10-2 4-2 10Z" fill="#e2364a"/></g>
  <path d="M0 186h360v44H0Z" fill="#7d4a23"/><path d="M0 186h360v8H0Z" fill="#a8683a"/><path d="M0 211h360M88 194v17M200 194v17M300 194v17M140 211v19M250 211v19" stroke="#5a3217" stroke-width="2"/>
  <g transform="translate(40 178)"><ellipse cx="22" cy="12" rx="30" ry="9" fill="#5a3217"/><ellipse cx="22" cy="8" rx="30" ry="9" fill="#d8a94a"/><ellipse cx="22" cy="8" rx="24" ry="6.500" fill="#c01f33"/><path d="M22 8 0 5l-1 5ZM22 8l22-3 1 5ZM22 8l-8-6h8ZM22 8l8 6h-8Z" fill="#12151c"/><ellipse cx="22" cy="6" rx="6" ry="3" fill="#ffd45c"/></g>
  <g fill="#ffc531" stroke="#a86a00" stroke-width="1.500"><ellipse cx="298" cy="188" rx="13" ry="5"/><ellipse cx="300" cy="183" rx="13" ry="5"/><ellipse cx="297" cy="178" rx="13" ry="5"/><ellipse cx="322" cy="189" rx="13" ry="5"/><ellipse cx="321" cy="184" rx="13" ry="5"/></g>
  <path d="M0 0h360v14H0Z" fill="#5a3217"/>${Array.from({ length: 9 }, (_, i) => `<path d="M${i * 40} 12h40v16a20 14 0 0 1-40 0Z" fill="${i % 2 ? '#f4ead2' : '#c8283a'}"/>`).join('')}</svg>`;
const PIRATE_LINES = ['Ohé, moussaillon ! Regarde mes merveilles.', 'Tout vient de mes voyages. Ou presque.', 'Une belle roulette attire la chance, dit-on.', 'Mon perroquet adore cette couleur.', 'Pas de crédit chez les pirates !'];

/* ---------- Pages ---------- */
const ware = (kind, ref) => { const d = kind === 'wheel' ? wheelOf(ref) : themeOf(ref); return { d, art: kind === 'wheel' ? wheelPreview(ref) : themePreview(ref) }; };
const ownRefs = (r, kind) => new Set(r.items.filter(i => i.kind === kind).map(i => i.ref));
const shTabs = (list, tab) => `<div class="seg sh-tabs">${list.map(([k, t]) => `<button data-shtab="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div>`;

Object.assign(PAGES, {
  boutique(page, arg) {
    let tab = arg === 'themes' ? 'theme' : 'wheel', own = null;
    page.innerHTML = `${head('La boutique du pirate')}<div class="sh-stand">${PIRATE}<p class="sh-say">${PIRATE_LINES[Math.floor(Math.random() * PIRATE_LINES.length)]}</p></div><div class="sh-body2"></div>`;
    const draw = () => {
      const list = App.catalog[tab + 's'];
      $('.sh-body2', page).innerHTML = shTabs([['wheel', 'Roulettes'], ['theme', 'Thèmes']], tab) + `<div class="sh-grid">${Object.entries(list).map(([ref, d]) => {
        const has = own.has(tab + ref), on = App.me[tab] === ref;
        return `<div class="sh-item" style="--r:${RCOL[d.rarity]}">${ware(tab, ref).art}<b>${d.name}</b>${rtag(d.rarity)}${has ? '' : `<strong>${money(d.price / 100)}</strong>`}
          ${has ? '' : `<button class="btn ghost" data-try="${ref}">${App.tryTheme === ref ? 'Arrêter l’essai' : 'Essayer'}</button>`}<button class="btn ${has ? '' : 'go'}" ${has ? `data-wear="${on ? '' : ref}"` : `data-get="${ref}"`}>${on ? 'Équipé (retirer)' : has ? 'Équiper' : 'Acheter'}</button></div>`;
      }).join('')}</div><a class="btn ghost" href="#/coffres">Skins de cartes : voir les coffres</a>`;
    };
    const load = async () => { try { const r = await api('inventory'); own = new Set(r.items.map(i => i.kind + i.ref)); if (page.isConnected) draw(); } catch (e) { oops(e); } };
    const say = t => { const s = $('.sh-say', page); s.textContent = t; s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); };
    page.onclick = async e => {
      const t = e.target.closest('[data-shtab]'), g = e.target.closest('[data-get]'), w = e.target.closest('[data-wear]'), y = e.target.closest('[data-try]');
      if (t) { tab = t.dataset.shtab; Sound.click(); draw(); }
      else if (y) {
        const ref = y.dataset.try; Sound.click();
        if (tab === 'theme') { tryTheme(App.tryTheme === ref ? '' : ref); draw(); } else tryWheel(ref, () => $(`[data-get="${ref}"]`, page)?.click());
      }
      else if (g || w) {
        const b = g || w; b.disabled = true;
        try {
          const r = await api(g ? 'shop_buy' : 'wear', { kind: tab, ref: g ? g.dataset.get : w.dataset.wear }); if (tab === 'theme') tryTheme('');
          if (g) { burst(b, 50); Sound.win(); own.add(tab + g.dataset.get); say('Affaire conclue ! Il est déjà équipé.'); toast('Acheté et équipé', 'ok'); } else Sound.click();
          App.setMe(r.me); draw();
        } catch (err) { b.disabled = false; if (g) say('Reviens quand ta bourse sera plus lourde !'); oops(err); }
      }
    };
    App.shopDraw = () => { if (own && page.isConnected) draw(); }; App.shopLoad = () => { if (page.isConnected) load(); };
    load();
  },

  /* Tout ce qui se porte, au même endroit. */
  style(page, arg) {
    let tab = ['roulette', 'cartes', 'theme'].includes(arg) ? arg : 'roulette', inv = null;
    const KIND = { roulette: 'wheel', cartes: 'skin', theme: 'theme' }, back = App.styleBack || '#/club';
    page.innerHTML = `<div class="ghead"><a href="${back}" class="ib" aria-label="Retour">${icon('back')}</a><h2>Personnaliser</h2></div><div class="sh-body2"></div>`;
    const cardsArt = ref => `<div class="sh-cards">${cardHTML(0, '', 0, ref)}${cardHTML(37, '', 0, ref)}${cardHTML(null, '', 0, ref)}</div>`;
    const draw = () => {
      const kind = KIND[tab], cur = App.me[kind] || '', all = kind === 'skin' ? App.catalog.skins : App.catalog[kind + 's'], refs = ['', ...ownRefs(inv, kind)];
      const art = (ref, big) => kind === 'wheel' ? wheelPreview(ref, big) : kind === 'theme' ? themePreview(ref) : cardsArt(ref), name = ref => all[ref]?.name || (kind === 'theme' ? 'Braise' : 'Classique');
      const more = kind === 'skin' ? ['#/coffres', 'Ouvrir des coffres de cartes'] : [kind === 'theme' ? '#/boutique/themes' : '#/boutique', 'Voir la boutique du pirate'];
      $('.sh-body2', page).innerHTML = shTabs([['roulette', 'Roulette'], ['cartes', 'Cartes'], ['theme', 'Thème']], tab) + `<div class="sh-now">${art(cur, true)}<p><small>Équipé</small><b>${name(cur)}</b></p></div>
        <h3>À vous</h3><div class="sh-grid">${refs.map(ref => `<div class="sh-item ${ref === cur ? 'on' : ''}" style="--r:${all[ref] ? RCOL[all[ref].rarity] : '#8f9cb8'}">${art(ref)}<b>${name(ref)}</b>${all[ref] ? rtag(all[ref].rarity) : '<em class="rtag">Offert</em>'}<button class="btn ${ref === cur ? '' : 'go'}" data-put="${ref}" ${ref === cur ? 'disabled' : ''}>${ref === cur ? 'Équipé' : 'Équiper'}</button></div>`).join('')}</div>
        ${refs.length === 1 ? '<p class="hint center">Vous n’avez que le modèle de base pour l’instant.</p>' : ''}<a class="btn go" href="${more[0]}">${more[1]}</a>`;
    };
    page.onclick = async e => {
      const t = e.target.closest('[data-shtab]'), p = e.target.closest('[data-put]');
      if (t && inv) { tab = t.dataset.shtab; Sound.click(); draw(); }
      else if (p) { p.disabled = true; const kind = KIND[tab]; try { const r = await api(kind === 'skin' ? 'equip' : 'wear', { kind, ref: p.dataset.put }); App.setMe(r.me); Sound.tick(); draw(); } catch (err) { oops(err); p.disabled = false; } }
    };
    api('inventory').then(r => { inv = r; if (page.isConnected) draw(); }).catch(oops);
  }
});

/* ---------- Coffre 3D : couvercle bombé, ferrures, pièces et lumière de la rareté ---------- */
const CHESTS = {
  bois: { w1: '#9a5f30', w2: '#6e3f1c', w3: '#4a2810', m1: '#7c8597', m2: '#3d4454', gem: '#ffb12e' }, argent: { w1: '#5b6f98', w2: '#3c4c70', w3: '#26314c', m1: '#f2f6ff', m2: '#8f9db8', gem: '#4db5ff' },
  or: { w1: '#9b1f38', w2: '#6c1026', w3: '#430716', m1: '#ffe48a', m2: '#c88a14', gem: '#38e08f' }, arme: { w1: '#5f6b4e', w2: '#434d36', w3: '#2b3222', m1: '#a7afbd', m2: '#4d5564', gem: '#ff4d4d' }
};
async function chest3D(stage, kind, color) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const m = CHESTS[kind] || CHESTS.bois, N = 9, R = 46, W = 156, seg = 180 / N, len = 2 * R * Math.sin(seg / 2 * Math.PI / 180) + .8, apo = R * Math.cos(seg / 2 * Math.PI / 180);
  const strips = Array.from({ length: N }, (_, i) => `<i class="sh-strip" style="height:${len}px;top:${-len / 2}px;transform:rotateX(${(i + .5) * seg}deg) translateZ(${apo}px);--dim:${(Math.abs(i - 3) * .07).toFixed(2)}"></i>`).join('');
  stage.innerHTML = `<button class="sh-vault k-${kind}" style="${Object.entries(m).map(([k, v]) => `--${k}:${v}`).join(';')};--beam:${color};--cw:${W}px;--cr:${R}px" aria-label="Ouvrir le coffre"><span class="sh-rays"></span><span class="sh-floor"></span><span class="sh-chest"><i class="sh-f"></i><i class="sh-b"></i><i class="sh-l"></i><i class="sh-r"></i><i class="sh-in"></i><span class="sh-top">${strips}<i class="sh-end a"></i><i class="sh-end z"></i><i class="sh-lock"></i></span></span><span class="sh-tap">Touchez pour ouvrir</span></button>`;
  const v = $('.sh-vault', stage), c = $('.sh-chest', stage), base = 'rotateX(-20deg) rotateY(-28deg)', on = () => v.isConnected;
  setTimeout(() => on() && Sound.tone(90, .25, 'triangle', .1), 520);
  await c.animate([{ transform: `translateY(-260px) ${base} rotateZ(-8deg)`, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translateY(0) ${base} scale(1.06,.9)`, offset: .6 }, { transform: `translateY(-26px) ${base}`, offset: .78 }, { transform: `translateY(0) ${base}` }], { duration: 900, fill: 'forwards' }).finished.catch(() => {});
  if (!on()) return;
  v.classList.add('ready');
  await new Promise(go => { v.onclick = go; setTimeout(go, 3500); });        // s'ouvre seul si on ne touche pas
  if (!on()) return;
  v.classList.remove('ready'); v.classList.add('hot');
  for (let i = 0; i < 3 && on(); i++) {
    Sound.tone(150 + i * 70, .12, 'square', .03); navigator.vibrate?.(20 + i * 15);
    await c.animate([0, 3 + i * 2, -4 - i * 2, 2 + i, 0].map(a => ({ transform: `${base} rotateZ(${a}deg) scale(${1 + i * .03})` })), { duration: 260, fill: 'forwards' }).finished.catch(() => {});
  }
  if (!on()) return;
  v.classList.add('open'); Sound.tone(420, .3, 'triangle', .08); Sound.tone(840, .5, 'sine', .06, .12); navigator.vibrate?.(60);
  for (let i = 0; i < 16; i++) {
    const p = h(`<span class="sh-coin ${i % 4 ? '' : 'spark'}">${i % 4 ? obj('pile') : ''}</span>`), dx = (Math.random() - .5) * 280, up = 90 + Math.random() * 110; v.append(p);
    p.animate([{ transform: 'translate(0,0) scale(.3)', opacity: 0 }, { opacity: 1, offset: .1 }, { transform: `translate(${dx * .6}px,${-up}px) rotate(${dx}deg)`, opacity: 1, offset: .45, easing: 'cubic-bezier(.5,0,1,.6)' }, { transform: `translate(${dx}px,120px) rotate(${dx * 3}deg)`, opacity: 0 }], { duration: 1100 + Math.random() * 500, delay: 180 + i * 25, fill: 'both' }).onfinish = () => p.remove();
  }
  await sleep(1150);
}

RULES.unshift([/^Acheter ([\d.,\s]+\ue0b5)$/, m => `Buy ${m[1]}`]);
Object.assign(EN, {
  'Personnaliser': 'Customise', 'La boutique du pirate': 'The pirate’s shop', 'Boutique du pirate': 'Pirate’s shop', 'Roulettes et thèmes': 'Wheels and themes', 'Roulettes': 'Wheels', 'Thèmes': 'Themes', 'Thème': 'Theme', 'Cartes ': 'Cards', 'Roulette, cartes et thème': 'Wheel, cards and theme', 'Coffres de cartes': 'Card chests', 'Offert': 'Free', 'À vous': 'Yours', 'Équipé': 'Equipped', 'Essayer': 'Try', 'Arrêter l’essai': 'Stop trying', 'Arrêter': 'Stop', 'Essai de 3 minutes': '3-minute trial', 'Essai terminé': 'Trial over', 'Essai gratuit, sans mise.': 'Free try, no bet.',
  'Skins de cartes : voir les coffres': 'Card skins: see the chests', 'Ouvrir des coffres de cartes': 'Open card chests', 'Voir la boutique du pirate': 'Visit the pirate’s shop', 'Vous n’avez que le modèle de base pour l’instant.': 'You only have the basic one for now.', 'Touchez pour ouvrir': 'Tap to open', 'Ouvrir le coffre': 'Open the chest',
  'Acheté et équipé': 'Bought and equipped', 'Affaire conclue ! Il est déjà équipé.': 'Deal! It is already equipped.', 'Reviens quand ta bourse sera plus lourde !': 'Come back when your purse is heavier!', 'Vous n’avez pas cet article': 'You do not own this item', 'Changer le skin de la roulette': 'Change the wheel skin', 'Changer mes cartes': 'Change my cards', 'Changer l’apparence': 'Change the look',
  'Ohé, moussaillon ! Regarde mes merveilles.': 'Ahoy, matey! Look at my treasures.', 'Tout vient de mes voyages. Ou presque.': 'All from my travels. Well, almost.', 'Une belle roulette attire la chance, dit-on.': 'A fine wheel brings luck, they say.', 'Mon perroquet adore cette couleur.': 'My parrot loves that colour.', 'Pas de crédit chez les pirates !': 'No credit with pirates!',
  'Classique': 'Classic', 'Cerise': 'Cherry', 'Lagon': 'Lagoon', 'Forêt': 'Forest', 'Violet royal': 'Royal purple', 'Soleil couchant': 'Sunset', 'Aurore boréale': 'Northern lights', 'Trésor du pirate': 'Pirate’s treasure', 'Or massif': 'Solid gold', 'Arc-en-ciel': 'Rainbow', 'Glacier': 'Glacier', 'Émeraude': 'Emerald', 'Lavande': 'Lavender', 'Rubis': 'Ruby', 'Cerisier': 'Cherry blossom', 'Tropiques': 'Tropics', 'Corsaire': 'Corsair', 'Néon': 'Neon', 'Aurore': 'Aurora', 'Or noir': 'Black gold', 'Braise ': 'Ember'
});
