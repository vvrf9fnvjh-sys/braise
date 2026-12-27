'use strict';
/* Club : duels, argent entre joueurs, collections, boutique, tirage quotidien, enchères. */

const RAR = { commune: 'Commune', peu: 'Peu commune', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire', mythique: 'Mythique',
  bleu: 'Courante', violet: 'Rare', rose: 'Épique', rouge: 'Secrète', or: 'Couteau ou gants' };
const RCOL = { commune: '#9aa7bd', peu: '#3ecf6b', rare: '#3f8cff', epique: '#b45cff', legendaire: '#ffc531', mythique: '#ff3d5a',
  bleu: '#4b7bff', violet: '#8c52ff', rose: '#e23fd0', rouge: '#ff3d4a', or: '#ffc531' };
const TIERS = ['', 'Bronze', 'Argent', 'Or', 'Platine', 'Diamant', 'Légende'];

const CLUB = [['grattage', 'Ticket à gratter', 'Jusqu’à 500 fois la mise', 'ticket', '#c77b30'], ['duels', 'Duels', 'Poker et blackjack à deux', 'games/blackjack', '#1fa463'],
  ['tirage', 'Grand tirage', '1 000 000 € chaque soir', 'games/keno', '#d7263d'], ['caisses', 'Caisses d’armes', 'Couteaux et gants', 'crate', '#4059ad'],
  ['boosters', 'Boosters', '48 créatures à collectionner', 'booster', '#8c52ff'], ['coffres', 'Skins de cartes', 'Habillez votre jeu', 'chest-or', '#0a84a8'],
  ['prestige', 'Prestige', 'Yachts, îles, couronne', 'couronne', '#c8862f'], ['encheres', 'Enchère du jour', 'Un objet unique', 'chateau', '#b0246f'],
  ['argent', 'Virements', 'Envoyer ou demander', 'games/flip', '#13805c'], ['collection', 'Ma collection', 'Tout ce que vous possédez', 'chest-bois', '#44464b']];
const clubGrid = () => `<div class="club">${CLUB.map(([r, t, s, i, c]) => `<a class="ctile" href="#/${r}" style="--c:${c}"><img src="assets/img/${i.includes('/') ? i : 'items/' + i}.webp" alt="" loading="lazy"><b>${t}</b><small>${s}</small></a>`).join('')}</div>`;

const dur = s => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${Math.max(0, s)} s`;
const rtag = r => `<em class="rtag" style="--r:${RCOL[r]}">${RAR[r]}</em>`;
const pct = p => String(p).replace('.', ',') + ' %';
const oddsLine = odds => `<div class="odds">${Object.entries(odds).map(([r, p]) => `<span style="--r:${RCOL[r]}">${RAR[r]} <b>${pct(p)}</b></span>`).join('')}</div>`;
const head = (t, sub = '') => `<div class="ghead"><a href="#/club" class="ib" aria-label="Retour">${icon('back')}</a><h2>${t}</h2></div>${sub ? `<p class="hint">${sub}</p>` : ''}`;
function syncBalance(v) { if (typeof v === 'number') App.setBalance(v); }

/* ---------- Dessins ---------- */
const pic = (name, cls = '') => `<img class="pic ${cls}" src="assets/img/items/${name}.webp" alt="" loading="lazy">`;
function creatureSVG(seed, rarity) {
  const r = n => (Math.imul(seed + n * 101, 2654435761) >>> 8) % 1000 / 1000;
  const hue = Math.floor(r(1) * 360), body = `hsl(${hue} 70% 58%)`, dark = `hsl(${hue} 60% 34%)`, soft = `hsl(${(hue + 40) % 360} 85% 82%)`;
  const shape = ['M50 24c22 0 32 20 32 38s-12 28-32 28-32-10-32-28 10-38 32-38z', 'M20 88c-6-34 6-66 30-66s36 32 30 66c-10 6-50 6-60 0z',
    'M50 30c28 0 40 14 40 30s-14 28-40 28-40-12-40-28 12-30 40-30z', 'M50 18l30 34c6 22-6 38-30 38s-36-16-30-38z'][Math.floor(r(2) * 4)];
  const ears = ['<path d="M28 36L18 8l24 20zM72 36L82 8 58 28z"/>', '<circle cx="27" cy="28" r="13"/><circle cx="73" cy="28" r="13"/>',
    '<path d="M36 30C20 24 16 10 20 4c4 12 14 14 24 18zM64 30c16-6 20-20 16-26-4 12-14 14-24 18z"/>', '<path d="M50 30L42 4l8 8 8-8z"/>'][Math.floor(r(3) * 4)];
  const eyes = r(4) < .2 ? '<circle cx="50" cy="52" r="11" fill="#fff"/><circle cx="51" cy="54" r="6" fill="#141821"/>'
    : '<circle cx="38" cy="54" r="8" fill="#fff"/><circle cx="62" cy="54" r="8" fill="#fff"/><circle cx="39" cy="55" r="4.500" fill="#141821"/><circle cx="61" cy="55" r="4.500" fill="#141821"/>';
  const extra = ['legendaire', 'mythique'].includes(rarity) ? `<ellipse cx="50" cy="8" rx="17" ry="5" fill="none" stroke="#ffd45c" stroke-width="3"/>` : '';
  const wings = ['epique', 'legendaire', 'mythique'].includes(rarity) ? `<path d="M22 58C2 44 2 30 6 24c4 14 14 14 22 20zM78 58c20-14 20-28 16-34-4 14-14 14-22 20z" fill="${soft}"/>` : '';
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${wings}<g fill="${dark}">${ears}</g><path d="${shape}" fill="${body}"/><ellipse cx="50" cy="73" rx="17" ry="12" fill="${soft}"/>${eyes}<path d="M42 68q8 ${r(5) < .5 ? 8 : -3} 16 0" fill="none" stroke="#141821" stroke-width="2.500" stroke-linecap="round"/>${extra}</svg>`;
}
const WPATH = {
  pistolet: 'M8 10h42v8H38l-3 4h-7l-4 14H12l5-18H8z', smg: 'M4 12h50v7h-6v3h-8v12h-7V22h-6l-4 12h-9l4-13H4z',
  fusil: 'M2 16l14-4h28l3-4h4v4h11v5H44l-3 4h-4l6 14-8 2-7-16h-6l-2 9h-7l1-10-12 8H2z', sniper: 'M1 20l15-5h6v-5h18v5h4v2h19v3H42l-4 4h-5l2 8h-6l-3-8h-6l-4 9h-8l3-9-10 5z',
  couteau: 'M4 24C18 8 42 6 60 8 48 20 34 26 24 26l-2 4-4-1-8 8-6-5 6-8z', gants: 'M18 38V24l-7-9 4-4 7 6V7h5v12h2V4h5v15h2V6h5v14h2v-9h5v17l-6 10z'
};
let gid = 0;
function weaponSVG(w) {
  const g = 'wg' + (++gid);
  return `<svg class="wpn" viewBox="0 0 64 40" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${w.c1}"/><stop offset=".55" stop-color="${w.c2}"/><stop offset="1" stop-color="${w.c1}"/></linearGradient></defs><path d="${WPATH[w.type]}" fill="url(#${g})" stroke="#fff5" stroke-width=".7" stroke-linejoin="round"/></svg>`;
}
const prestigeArt = (p, key) => key ? pic(key) : `<span class="pico" style="--r:${RCOL[p.rarity]}">${icon(p.icon)}</span>`;

/** Vignette d'un objet : {kind, ref, value, n} */
function thing(it, extra = '') {
  const c = App.catalog; let d, art, r;
  if (it.kind === 'creature') { d = c.creatures[it.ref]; if (d) art = creatureSVG(d.seed, d.rarity); }
  else if (it.kind === 'weapon') { d = c.weapons[it.ref]; if (d) art = weaponSVG(d); }
  else if (it.kind === 'skin') { d = c.skins[it.ref]; if (d) art = `<div class="two">${cardHTML(0, 'mini', 0, it.ref)}${cardHTML(null, 'mini', 0, it.ref)}</div>`; }
  else if (it.kind === 'prestige') { d = c.prestige[it.ref]; if (d) art = prestigeArt(d, it.ref); }
  else if (it.kind === 'relic') { d = { name: it.ref, rarity: 'mythique' }; art = prestigeArt({ rarity: 'mythique', icon: 'gem' }); }
  if (!d) return '';
  r = d.rarity;
  const name = d.type ? `${d.type[0].toUpperCase() + d.type.slice(1)} ${d.name}` : d.name;
  return `<div class="thing" style="--r:${RCOL[r]}">${it.n > 1 ? `<i class="qty">×${it.n}</i>` : ''}${art}<b>${esc(name)}</b>${rtag(r)}${extra}</div>`;
}

/** Défilement d'une bande de vignettes qui s'arrête sur l'objet gagné. */
async function reel(stage, pool, win) {
  const list = Array.from({ length: 40 }, () => pool[Math.floor(Math.random() * pool.length)]);
  list[34] = win;
  stage.innerHTML = `<div class="xreel"><i class="mark"></i><div class="xstrip">${list.map(x => thing(x)).join('')}</div></div>`;
  const strip = $('.xstrip', stage), cell = strip.children[34];
  const to = cell.offsetLeft + cell.offsetWidth / 2 - $('.xreel', stage).clientWidth / 2 + (Math.random() - .5) * cell.offsetWidth * .7;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { strip.style.transform = `translateX(${-to}px)`; return; }
  let last = -1; const ticker = setInterval(() => { const x = new DOMMatrix(getComputedStyle(strip).transform).m41, n = Math.floor(-x / cell.offsetWidth); if (n !== last) { last = n; Sound.tick(); } }, 60);
  await strip.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-to}px)` }], { duration: 4600, easing: 'cubic-bezier(.08,.6,.1,1)', fill: 'forwards' }).finished.catch(() => {});
  clearInterval(ticker);
}

/** Choix d'un joueur par son pseudo. */
function playerSearch(el, onPick, current) {
  el.innerHTML = `<label class="search">${icon('search')}<input type="search" placeholder="Pseudo du joueur" maxlength="16"></label><div class="found"></div>`;
  const input = $('input', el), out = $('.found', el); let seq = 0, list = [];
  const chosen = u => { input.value = u.username; out.innerHTML = `<div class="conv on">${avatar(u)}<div><b>${esc(u.username)}</b></div></div>`; onPick(u); };
  input.oninput = async () => {
    onPick(null); const q = input.value.trim(), mine = ++seq; if (!q) { out.innerHTML = ''; return; }
    try { const r = await api('users', { q }); if (mine !== seq) return; list = r.users;
      out.innerHTML = list.slice(0, 5).map((u, i) => `<button type="button" class="conv" data-i="${i}">${avatar(u)}<div><b>${esc(u.username)}</b></div></button>`).join('') || '<p class="hint">Aucun joueur</p>'; } catch (e) { oops(e); }
  };
  out.onclick = e => { const b = e.target.closest('[data-i]'); if (b) chosen(list[+b.dataset.i]); };
  if (current) api('profile', { id: current }).then(r => chosen(r.user)).catch(() => {});
}

/* ---------- Pages ---------- */
function every(ms, fn) { clearInterval(App.pageTimer); App.pageTimer = setInterval(() => { if (!document.hidden) fn(); }, ms); }

Object.assign(PAGES, {
  grattage(page) {
    const T = [['braise', 'Étincelle', 5, '#c2410c'], ['brasier', 'Brasier', 25, '#7c3aed'], ['volcan', 'Volcan', 100, '#b45309']];
    page.innerHTML = `${head('Ticket à gratter', 'Grattez les cases : trois montants identiques et vous gagnez ce montant.')}<div class="scratch"></div>
      <div class="tickets">${T.map(([k, n, p, c]) => `<button class="ctile" data-ticket="${k}" style="--c:${c}">${pic('ticket')}<b>${n}</b><small>${money(p)}</small></button>`).join('')}</div>
      <div class="box"><h3>Chances par ticket</h3><table class="tbl">${[[1, '18'], [2, '10'], [5, '4'], [10, '1,2'], [50, '0,2'], [500, '0,01']].map(([m, p]) => `<tr><td>×${m}</td><td>${p} %</td></tr>`).join('')}</table><p class="hint">Retour moyen : 85 %.</p></div>`;
    let busy = false;
    const buttons = () => $$('[data-ticket]', page);
    page.onclick = async e => {
      const b = e.target.closest('[data-ticket]'); if (!b || busy) return;
      busy = true; buttons().forEach(x => x.disabled = true);
      try {
        const r = await api('scratch', { type: b.dataset.ticket });
        App.hold(r.payout); App.setBalance(r.balance); Sound.click(); window.scrollTo({ top: 0, behavior: 'smooth' });
        scratchCard($('.scratch', page), r, () => {
          App.release(r.payout); busy = false; buttons().forEach(x => x.disabled = false);
          if (r.payout) { Sound.win(); burst($('.scratch', page), r.payout > r.bet ? 70 : 20); } else Sound.lose();
        });
      } catch (err) { oops(err); busy = false; buttons().forEach(x => x.disabled = false); }
    };
  },

  club(page) { page.innerHTML = `<h2>Club</h2>${clubGrid()}`; },

  argent(page, to) {
    page.innerHTML = `${head('Envoyer ou demander', 'La personne reçoit une notification. Il faut avoir joué 20 parties pour envoyer.')}
      <div class="box"><div class="who"></div><label class="f">Montant (€)<input type="number" min="1" step="1" value="10" inputmode="decimal"></label>
      <button class="btn go" data-a="give">Envoyer</button><button class="btn" data-a="ask">Demander</button></div>`;
    let peer = null; playerSearch($('.who', page), u => peer = u, +to || 0);
    $$('[data-a]', page).forEach(b => b.onclick = async () => {
      if (!peer) return toast('Choisissez d’abord un joueur', 'err');
      const amount = +$('input[type=number]', page).value;
      b.disabled = true;
      try { const r = await api(b.dataset.a, { to: peer.id, amount }); App.setMe(r.me); Sound.win(); toast(b.dataset.a === 'give' ? `${money(amount)} envoyés à ${esc(peer.username)}` : `Demande envoyée à ${esc(peer.username)}`, 'ok'); }
      catch (e) { oops(e); }
      b.disabled = false;
    });
  },

  duels(page, to) {
    let game = 'poker', peer = null;
    page.innerHTML = `${head('Duels', 'Chacun mise la même somme, la meilleure main prend tout. Pas besoin d’être connectés en même temps : vous avez 24 h pour jouer.')}
      <div class="box"><h3>Lancer un défi</h3><div class="seg"><button data-g="poker" class="on">Poker</button><button data-g="blackjack">Blackjack</button></div>
      <label class="f">Mise (€)<input data-amt type="number" min="1" value="10" inputmode="decimal"></label>
      <p class="hint">Contre un joueur précis, ou laissez vide pour ouvrir le défi à tout le monde.</p><div class="who"></div>
      <button class="btn go" data-new>Lancer le défi</button></div><div class="lists"></div>`;
    $$('[data-g]', page).forEach(b => b.onclick = () => { game = b.dataset.g; $$('[data-g]', page).forEach(x => x.classList.toggle('on', x === b)); });
    playerSearch($('.who', page), u => peer = u, +to || 0);
    $('[data-new]', page).onclick = async () => {
      try { const r = await api('duel_new', { game, amount: +$('[data-amt]', page).value, to: peer?.id }); syncBalance(r.balance); toast('Défi lancé', 'ok'); load(); } catch (e) { oops(e); }
    };
    const line = d => {
      const o = d.mine ? (d.b || d.target) : d.a;
      const res = d.status === 'done' ? (d.winner === 0 ? 'Égalité' : d.winner === App.me.id ? 'Gagné' : 'Perdu') : d.status === 'open' ? (d.mine ? 'En attente' : 'Défi à relever') : (d[`hand_${d.side}`]?.done ? 'L’autre joue' : 'À vous de jouer');
      return `<a class="lr" href="#/duel/${d.id}">${o ? avatar(o) : icon('user')}<b>${esc(o?.username || 'Ouvert à tous')}<small>${d.game === 'poker' ? 'Poker' : 'Blackjack'} · ${money(d.stake)}</small></b><em class="${res === 'Perdu' ? 'l' : ''}">${res}</em></a>`;
    };
    const load = async () => {
      try {
        const r = await api('duels'); if (!page.isConnected) return; syncBalance(r.balance);
        const sec = (t, l, empty) => `<h3>${t}</h3>${l.map(line).join('') || `<p class="hint">${empty}</p>`}`;
        $('.lists', page).innerHTML = sec('Défis à relever', r.open, 'Aucun défi pour le moment.') + sec('En cours', r.mine, 'Rien en cours.') + sec('Terminés', r.past, 'Pas encore de duel terminé.');
      } catch (e) { oops(e); }
    };
    load(); every(5000, load);
  },

  duel(page, id) {
    page.innerHTML = `<div class="ghead"><a href="#/duels" class="ib" aria-label="Retour">${icon('back')}</a><h2>Duel</h2></div><div class="duel"></div>`;
    const box = $('.duel', page), hold = new Set(); let sig = '';
    const paint = d => {
      const next = JSON.stringify([d.status, d.hand_a, d.hand_b]); if (next === sig) return; const first = !sig; sig = next;
      const me = d.side || (d.mine ? 'a' : 'b'), op = me === 'a' ? 'b' : 'a';
      const seat = k => {
        const u = d[k] || d.target, h = d[`hand_${k}`], mine = k === me && d.side;
        const holding = mine && d.game === 'poker' && d.status === 'playing' && !h.done;
        return `<div class="side"><h4>${u ? avatar(u, 30) + ' ' + esc(u.username) : 'En attente d’un adversaire'} <b>${h?.label || ''}</b>${h && !h.done && d.status === 'playing' ? '<small>joue…</small>' : ''}</h4>
          <div class="cards">${(h?.cards || []).map((c, i) => holding ? `<button class="slotc ${hold.has(i) ? 'held' : ''}" data-i="${i}">${cardHTML(c, '', 0, u.skin)}<small>Garder</small></button>` : cardHTML(c, first ? 'deal' : '', i * 90, u?.skin)).join('')}</div></div>`;
      };
      let actions = '', banner = '';
      if (d.status === 'open') actions = d.mine ? '<button class="btn stop" data-op="cancel">Annuler le défi (mise rendue)</button>' : `<button class="btn go" data-op="join">Relever le défi pour ${money(d.stake)}</button>`;
      else if (d.status === 'playing' && d.side && !d[`hand_${d.side}`].done) actions = d.game === 'poker' ? '<p class="hint">Touchez les cartes à garder, puis validez.</p><button class="btn go" data-op="draw">Changer les autres</button>' : '<button class="btn go" data-op="hit">Tirer une carte</button><button class="btn" data-op="stand">Rester</button>';
      else if (d.status === 'playing') actions = '<p class="hint center">En attente de l’autre joueur.</p>';
      else if (d.status === 'done') banner = `<div class="verdict ${d.winner === App.me.id ? 'w' : d.winner ? 'l' : ''}">${d.winner === 0 ? 'Égalité, mises rendues' : d.winner === App.me.id ? `Vous gagnez ${money(d.stake * 2)}` : 'Perdu'}</div>`;
      else actions = '<p class="hint center">Duel annulé.</p>';
      box.innerHTML = `<p class="hint center">${d.game === 'poker' ? 'Poker fermé, un échange' : 'Blackjack'} · pot de ${money(d.stake * 2)}</p><div class="felt">${seat(op)}<div class="rules">contre</div>${seat(me)}</div>${banner}<div class="acts">${actions}</div>`;
      if (d.status === 'done' && !first && d.winner === App.me.id) { Sound.win(); burst($('.verdict', box), 50); }
    };
    const call = async (op = 'get') => {
      try { const r = await api('duel', { id: +id, op, hold: [...hold] }); if (!page.isConnected) return; syncBalance(r.balance); paint(r.duel); }
      catch (e) { oops(e); if (op === 'get') location.hash = '#/duels'; }
    };
    box.onclick = e => {
      const h = e.target.closest('[data-i]'); if (h) { const i = +h.dataset.i; hold.has(i) ? hold.delete(i) : hold.add(i); h.classList.toggle('held'); Sound.click(); return; }
      const b = e.target.closest('[data-op]'); if (b) { b.disabled = true; Sound.click(); call(b.dataset.op); }
    };
    call(); every(3000, call);
  },

  tirage(page) {
    const sel = [];
    let data = null;
    const balls = (nums, hit = []) => `<span class="balls">${nums.map(n => `<i class="${hit.includes(n) ? 'hit' : ''}">${n}</i>`).join('')}</span>`;
    const draw = () => {
      const d = data;
      const grid = d.ticket ? `<div class="box center"><h3>Votre grille est validée</h3>${balls(d.ticket)}<p class="hint">Résultat dans ${dur(d.in)}. Revenez voir.</p></div>`
        : `<div class="box"><h3>Choisissez ${d.picks} numéros, dans l’ordre</h3><div class="picked">${Array.from({ length: d.picks }, (_, i) => `<i>${sel[i] || ''}</i>`).join('')}</div>
          <div class="kgrid draw">${Array.from({ length: d.pool }, (_, i) => `<button data-n="${i + 1}" class="${sel.includes(i + 1) ? 'on' : ''}">${i + 1}</button>`).join('')}</div>
          <div class="row"><button class="btn ghost" data-rand>Au hasard</button><button class="btn ghost" data-clr>Effacer</button></div>
          <button class="btn go" data-play ${sel.length === d.picks ? '' : 'disabled'}>Valider (gratuit)</button></div>`;
      const last = d.history.map(h => `<div class="box"><h3>Tirage du ${h.day.split('-').reverse().join('/')}</h3>${balls(h.nums)}
          ${h.mine ? `<p class="hint">Votre grille : ${balls(h.mine.nums, h.nums)} ${h.mine.prize ? `<b class="w">+${money(h.mine.prize)}</b>` : 'Rien cette fois.'}</p>` : ''}
          ${h.winners.map(w => `<div class="lr">${avatar(w)}<b>${esc(w.username)}<small>${w.hits === 8 ? '7 numéros dans l’ordre' : w.hits === 7 ? '7 numéros en désordre' : w.hits + ' numéros'}</small></b><em>${money(w.prize)}</em></div>`).join('') || `<p class="hint">Aucun gagnant parmi ${h.players} grille${h.players > 1 ? 's' : ''}.</p>`}</div>`).join('');
      page.innerHTML = `${head('Grand tirage', `Une grille gratuite par jour et par joueur. Tirage à 20 h (heure de Paris) · ${d.players} grille${d.players > 1 ? 's' : ''} en jeu · clôture dans ${dur(d.in)}`)}
        ${grid}<div class="box"><h3>Gains</h3><table class="tbl"><tr><td>7 dans l’ordre</td><td class="w">${money(d.prizes.ordre)}</td></tr><tr><td>7 en désordre</td><td class="w">${money(d.prizes.desordre)}</td></tr>
        ${[6, 5, 4, 3].map(n => `<tr><td>${n} numéros</td><td class="w">${money(d.prizes['s' + n])}</td></tr>`).join('')}</table></div>${last}`;
    };
    page.onclick = async e => {
      const b = e.target.closest('button'); if (!b || !data) return;
      if (b.dataset.n) { const n = +b.dataset.n, i = sel.indexOf(n); if (i >= 0) sel.splice(i, 1); else if (sel.length < data.picks) sel.push(n); Sound.click(); draw(); }
      else if ('rand' in b.dataset) { sel.length = 0; while (sel.length < data.picks) { const n = 1 + Math.floor(Math.random() * data.pool); if (!sel.includes(n)) sel.push(n); } draw(); }
      else if ('clr' in b.dataset) { sel.length = 0; draw(); }
      else if ('play' in b.dataset) { try { data = await api('ticket', { nums: sel }); Sound.win(); toast('Grille validée', 'ok'); draw(); } catch (err) { oops(err); } }
    };
    const load = async () => { try { data = await api('draw'); if (page.isConnected) draw(); } catch (e) { oops(e); } };
    load(); every(60000, load);
  },

  caisses(page) {
    const c = App.catalog;
    page.innerHTML = `${head('Caisses d’armes', 'Objets de collection, sans valeur réelle. Vous pouvez les garder ou les revendre contre des euros fictifs.')}<div class="opening"></div>
      ${Object.entries(c.cases).map(([k, box]) => `<div class="box">${pic('crate', 'hero-pic')}<h3>${box.name} · ${money(box.price / 100)}</h3>${oddsLine(box.odds)}
        <div class="peek">${box.items.map(ref => thing({ kind: 'weapon', ref })).join('')}</div><button class="btn go" data-open="${k}">Ouvrir pour ${money(box.price / 100)}</button></div>`).join('')}`;
    openBoxes(page, 'case', k => c.cases[k].items.map(ref => ({ kind: 'weapon', ref })));
  },

  coffres(page) {
    const c = App.catalog;
    page.innerHTML = `${head('Skins de cartes', 'Le skin équipé habille vos cartes au blackjack, au poker, au Hi-Lo et dans les duels. Vos adversaires le voient.')}<div class="opening"></div>
      ${Object.entries(c.chests).map(([k, box]) => `<div class="box">${pic('chest-' + k, 'hero-pic')}<h3>${box.name} · ${money(box.price / 100)}</h3>${oddsLine(box.odds)}<button class="btn go" data-open="${k}">Ouvrir pour ${money(box.price / 100)}</button></div>`).join('')}
      <h3>Mes skins</h3><div class="inv"></div><h3>Tous les skins</h3><div class="inv all">${Object.keys(c.skins).map(ref => thing({ kind: 'skin', ref })).join('')}</div>`;
    const mine = async () => {
      try {
        const r = await api('inventory'); const own = r.items.filter(i => i.kind === 'skin');
        $('.inv', page).innerHTML = own.length ? own.map(i => thing(i, `<button class="btn" data-equip="${i.ref}">${r.skin === i.ref ? 'Équipé (retirer)' : 'Équiper'}</button>`)).join('') : '<p class="hint">Ouvrez un coffre pour obtenir votre premier skin.</p>';
      } catch (e) { oops(e); }
    };
    openBoxes(page, 'chest', k => Object.keys(c.skins).filter(ref => c.chests[k].odds[c.skins[ref].rarity]).map(ref => ({ kind: 'skin', ref })), mine);
    page.addEventListener('click', async e => {
      const b = e.target.closest('[data-equip]'); if (!b) return;
      try { const r = await api('equip', { ref: App.me.skin === b.dataset.equip ? '' : b.dataset.equip }); App.setMe(r.me); Sound.click(); mine(); } catch (err) { oops(err); }
    });
    mine();
  },

  boosters(page) {
    const c = App.catalog, box = c.boosters.base;
    page.innerHTML = `${head('Boosters Braisimons', '5 cartes par booster, la dernière est au moins peu commune. À garder et compléter.')}<div class="opening"></div>
      <div class="box">${pic('booster', 'hero-pic')}<h3>${box.name} · ${money(box.price / 100)}</h3>${oddsLine(box.odds)}<button class="btn go" data-open="base">Ouvrir pour ${money(box.price / 100)}</button></div>
      <h3>Album <small class="count"></small></h3><div class="inv album"></div>`;
    const album = async () => {
      try {
        const r = await api('inventory'), own = Object.fromEntries(r.items.filter(i => i.kind === 'creature').map(i => [i.ref, i]));
        $('.count', page).textContent = `${Object.keys(own).length} / ${Object.keys(c.creatures).length}`;
        $('.album', page).innerHTML = Object.entries(c.creatures).map(([ref, d]) => own[ref] ? thing(own[ref]) : `<div class="thing missing" style="--r:${RCOL[d.rarity]}"><span>?</span><b>Inconnue</b>${rtag(d.rarity)}</div>`).join('');
      } catch (e) { oops(e); }
    };
    openBoxes(page, 'booster', () => null, album); album();
  },

  prestige(page) {
    const c = App.catalog;
    const load = async () => {
      try {
        const r = await api('inventory'), own = new Set(r.items.filter(i => i.kind === 'prestige').map(i => i.ref));
        page.innerHTML = `${head('Prestige', 'Montrez votre fortune : ces objets s’affichent sur votre profil et comptent au classement Collection.')}<div class="inv big">${Object.entries(c.prestige).map(([ref, p]) => {
          const left = p.stock ? p.stock - (r.sold[ref] || 0) : null;
          return thing({ kind: 'prestige', ref }, `<strong>${money(p.price / 100)}</strong>${p.stock ? `<small>${left} sur ${p.stock} restant${left > 1 ? 's' : ''}</small>` : ''}
            <button class="btn ${own.has(ref) || left === 0 ? '' : 'go'}" data-buy="${ref}" ${own.has(ref) || left === 0 ? 'disabled' : ''}>${own.has(ref) ? 'Possédé' : left === 0 ? 'Épuisé' : 'Acheter'}</button>`);
        }).join('')}</div>`;
      } catch (e) { oops(e); }
    };
    page.onclick = async e => {
      const b = e.target.closest('[data-buy]'); if (!b) return; b.disabled = true;
      try { const r = await api('buy', { ref: b.dataset.buy }); burst(b, 60); Sound.win(); App.setMe(r.me); toast('Acquis !', 'ok'); } catch (err) { oops(err); }
      load();
    };
    load();
  },

  encheres(page) {
    page.innerHTML = `${head('Enchère du jour', 'Un objet unique, qui ne reviendra pas. Le plus offrant à 21 h (heure de Paris) le gagne. Si on vous dépasse, votre mise vous est rendue.')}<div class="auc"></div>`;
    const load = async () => {
      try {
        const a = await api('auction'); if (!page.isConnected) return; syncBalance(a.balance);
        const typed = $('.auc input', page)?.value;
        const lead = a.bidder?.id === App.me.id;
        $('.auc', page).innerHTML = `<div class="box center">${prestigeArt({ rarity: 'mythique', icon: 'gem' })}<h2>${esc(a.name)}</h2><p class="hint">Fin dans ${dur(a.in)}</p>
          ${a.bidder ? `<div class="lr">${avatar(a.bidder)}<b>${esc(a.bidder.username)}<small>meilleure enchère</small></b><em>${money(a.bid)}</em></div>` : '<p>Aucune enchère pour l’instant.</p>'}
          ${lead ? '<p class="w">Vous menez l’enchère</p>' : `<label class="f">Votre enchère (€)<input type="number" min="${a.min}" value="${Math.max(a.min, +typed || 0)}" inputmode="decimal"></label><button class="btn go" data-bid>Enchérir</button>`}</div>
          <h3>Anciens vainqueurs</h3>${a.past.map(p => `<div class="lr">${avatar(p.user)}<b>${esc(p.name)}<small>${esc(p.user.username)}</small></b><em>${money(p.bid)}</em></div>`).join('') || '<p class="hint">Personne encore.</p>'}`;
      } catch (e) { oops(e); }
    };
    page.onclick = async e => {
      if (!e.target.closest('[data-bid]')) return;
      try { const r = await api('bid', { amount: +$('.auc input', page).value }); syncBalance(r.balance); Sound.win(); toast('Enchère placée', 'ok'); } catch (err) { oops(err); }
      load();
    };
    load(); every(5000, () => { if (document.activeElement?.tagName !== 'INPUT') load(); });
  },

  collection(page) {
    page.innerHTML = `${head('Ma collection')}<div class="xcol"></div>`;
    const load = async () => {
      try {
        const r = await api('inventory'); const by = k => r.items.filter(i => i.kind === k);
        const sec = (t, k, extra) => by(k).length ? `<h3>${t}</h3><div class="inv">${by(k).map(i => thing(i, extra?.(i) || '')).join('')}</div>` : '';
        $('.xcol', page).innerHTML = sec('Objets uniques', 'relic') + sec('Prestige', 'prestige')
          + sec('Armes, couteaux et gants', 'weapon', i => `<button class="btn" data-sell="${i.id}">Vendre ${money(i.value)}</button>`)
          + sec('Skins de cartes', 'skin') + sec('Créatures', 'creature') || '<p class="empty">Votre collection est vide.</p>';
      } catch (e) { oops(e); }
    };
    page.onclick = async e => {
      const b = e.target.closest('[data-sell]'); if (!b) return; b.disabled = true;
      try { const r = await api('sell', { id: +b.dataset.sell }); syncBalance(r.balance); toast(`Vendu ${money(r.amount)}`, 'ok'); Sound.click(); } catch (err) { oops(err); }
      load();
    };
    load();
  }
});

/** Carte à gratter : le résultat est déjà fixé par le serveur, on ne fait que le découvrir. */
function scratchCard(el, r, done) {
  el.innerHTML = `<div class="card9"><div class="cells">${r.cells.map(v => `<div class="${r.payout && v === r.payout ? 'hit' : ''}">${money(v).replace(/[.,]00(?=\s*€)/, '')}</div>`).join('')}</div><canvas></canvas></div>
    <p class="hint center">Grattez avec le doigt</p><button class="btn ghost" data-all>Tout gratter</button>`;
  const box = $('.card9', el), c = $('canvas', el), g = c.getContext('2d');
  const w = c.width = box.clientWidth, h = c.height = box.clientHeight;
  const grad = g.createLinearGradient(0, 0, w, h); grad.addColorStop(0, '#d7dbe4'); grad.addColorStop(.5, '#8b93a6'); grad.addColorStop(1, '#c9ced9');
  g.fillStyle = grad; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out';
  let down = false, over = false, last = null, moves = 0;
  const finish = () => {
    if (over) return; over = true; c.classList.add('gone');
    el.querySelector('[data-all]').remove();
    $('.hint', el).textContent = r.payout ? `Gagné : ${money(r.payout)}` : 'Pas de chance cette fois.';
    box.classList.add('open'); done();
  };
  const scratch = e => {
    if (!down || over) return;
    const b = c.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    g.lineWidth = 44; g.lineCap = 'round'; g.beginPath(); g.moveTo(...(last || [x, y])); g.lineTo(x + .1, y); g.stroke(); last = [x, y];
    if (++moves % 8) return;
    Sound.tick();
    const px = g.getImageData(0, 0, w, h).data; let clear = 0, total = 0;
    for (let i = 3; i < px.length; i += 4 * 97) { total++; if (!px[i]) clear++; }
    if (clear / total > .6) finish();
  };
  c.onpointerdown = e => { down = true; last = null; c.setPointerCapture(e.pointerId); scratch(e); };
  c.onpointermove = scratch;
  c.onpointerup = c.onpointercancel = () => { down = false; };
  $('[data-all]', el).onclick = finish;
}

/** Boutons d'ouverture communs aux caisses, coffres et boosters. */
function openBoxes(page, type, pool, after) {
  let busy = false;
  page.addEventListener('click', async e => {
    const b = e.target.closest('[data-open]'); if (!b || busy) return;
    busy = true; $$('[data-open]', page).forEach(x => x.disabled = true);
    const stage = $('.opening', page);
    try {
      const r = await api('open', { type, key: b.dataset.open });
      syncBalance(r.balance); window.scrollTo({ top: 0, behavior: 'smooth' });
      if (type !== 'booster') { await reel(stage, pool(b.dataset.open), r.got[0]); }
      if (!page.isConnected) return;
      const won = r.got.map((g, i) => `<div class="wpop" style="animation-delay:${i * (type === 'booster' ? 320 : 0)}ms">${thing(g, g.new ? '<small class="new">Nouveau</small>' : type === 'case' ? `<button class="btn" data-sell="${g.id}">Vendre ${money(g.value)}</button>` : '<small>Doublon</small>')}</div>`).join('');
      stage.insertAdjacentHTML(type === 'booster' ? 'afterbegin' : 'beforeend', `<div class="won n${r.got.length}">${won}</div>`);
      if (type === 'booster') $$('.won', stage).slice(1).forEach(x => x.remove());
      Sound.win(); burst(stage, 40); after?.();
      const sell = $('[data-sell]', stage);
      if (sell) sell.onclick = async () => { sell.disabled = true; try { const s = await api('sell', { id: +sell.dataset.sell }); syncBalance(s.balance); sell.textContent = 'Vendu'; } catch (err) { oops(err); } };
    } catch (err) { oops(err); }
    finally { busy = false; $$('[data-open]', page).forEach(x => x.disabled = false); }
  });
}
