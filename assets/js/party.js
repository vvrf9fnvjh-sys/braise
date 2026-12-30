'use strict';
/* Code de secours, blocage, invitations, personnage, partage, coffre 3D, course et braquage. */

const EXTRA_GAMES = { scratch: 'Ticket à gratter', course: 'Course de créatures', braquage: 'Braquage à 4' };
const inviteLink = () => `${location.origin}${location.pathname}?invite=${App.me.username}`;
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copié', 'ok'); }
  catch { toast('Copie impossible : sélectionnez le texte à la main', 'err'); }
}

/* ---------- Code de secours ---------- */
function codePopup(code) {
  const m = modal(`<div class="pcard"><span class="keyart">${icon('shield')}</span><h3>Votre code de secours</h3><p>Il sert à choisir un nouveau mot de passe si vous oubliez le vôtre. Il ne sera plus jamais affiché.</p>
    <b class="codebox" data-raw>${esc(code)}</b><button class="btn" data-copy>Copier le code</button><p class="hint">Faites une capture d’écran ou notez-le. Ne le donnez à personne.</p><button class="btn go" data-noted>J’ai gardé mon code</button></div>`);
  $('.x', m).hidden = true; $('#modal').onclick = null;       // un appui à côté ne doit pas faire perdre le code
  $('[data-copy]', m).onclick = () => copyText(code);
  $('[data-noted]', m).onclick = () => { try { sessionStorage.removeItem('braise.code'); } catch { /* sans stockage */ } closeModal(); if (App.me?.gift && !App.giftShown) giftPopup(); else maybeTourPopup(); };
}
const codeBox = () => `<section class="box"><h3>Code de secours</h3><p class="hint">${App.me.hasCode ? 'Un code est actif. En créer un nouveau annule l’ancien.' : 'Vous n’avez pas encore de code. Sans lui, un mot de passe oublié est perdu.'}</p><form data-code><label class="f">Mot de passe actuel<input type="password" name="pw" required autocomplete="current-password"></label><button class="btn ${App.me.hasCode ? '' : 'go'}">${App.me.hasCode ? 'Créer un nouveau code' : 'Créer mon code'}</button></form></section>`;
document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-code]'); if (!f) return; e.preventDefault();
  try { const r = await api('code', { password: f.pw.value }); f.reset(); App.setMe(r.me); codePopup(r.code); } catch (err) { oops(err); }
});

/* ---------- Bloquer et signaler ---------- */
const REASONS = { photo: 'Photo choquante', insulte: 'Insultes ou harcèlement', arnaque: 'Arnaque', pseudo: 'Pseudo choquant' };
const guardButtons = blocked => `<div class="row two2"><button class="btn ghost" data-block>${blocked ? 'Débloquer' : 'Bloquer'}</button><button class="btn ghost" data-report>Signaler</button></div>`;
function bindGuard(root, u, blocked) {
  const b = $('[data-block]', root); if (!b) return;
  b.onclick = async () => { try { blocked = (await api('block', { id: u.id, add: !blocked })).blocked; b.textContent = blocked ? 'Débloquer' : 'Bloquer'; toast(blocked ? 'Joueur bloqué : plus aucun message de sa part' : 'Joueur débloqué', 'ok'); App.refreshList?.(); } catch (e) { oops(e); } };
  $('[data-report]', root).onclick = () => {
    const m = modal(`<div class="pcard"><h3>Signaler ce joueur</h3><p class="hint">Trois signalements de joueurs différents suspendent ses messages et sa photo pendant 24 heures.</p>${Object.entries(REASONS).map(([k, t]) => `<button class="btn" data-why="${k}">${t}</button>`).join('')}</div>`);
    $$('[data-why]', m).forEach(w => w.onclick = async () => { try { await api('report', { id: u.id, reason: w.dataset.why }); closeModal(); toast('Signalement envoyé, merci', 'ok'); } catch (e) { oops(e); } });
  };
}

/* ---------- Carte de gain à partager ---------- */
const svgImage = async svg => { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await i.decode(); return i; };
async function winCard({ game, mult, payout }) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d'), T = LANG === 'en' ? tr : s => s;
  await document.fonts.load('800 60px Outfit').catch(() => {});
  let g = x.createLinearGradient(0, 0, 900, 1350); g.addColorStop(0, '#ff9a3d'); g.addColorStop(.45, '#b23a0c'); g.addColorStop(1, '#2a0d1c'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
  x.save(); x.translate(540, 640); x.fillStyle = '#ffffff10'; for (let i = 0; i < 16; i++) { x.rotate(Math.PI / 8); x.beginPath(); x.moveTo(0, 0); x.lineTo(-90, -1200); x.lineTo(90, -1200); x.fill(); } x.restore();
  x.fillStyle = '#0d111be0'; x.beginPath(); x.roundRect(90, 250, 900, 850, 60); x.fill();
  x.textAlign = 'center'; x.fillStyle = '#fff';
  const text = (s, y, size, color = '#fff', weight = 800) => { x.fillStyle = color; do { x.font = `${weight} ${size}px Outfit, system-ui, sans-serif`; size -= 4; } while (x.measureText(s).width > 820 && size > 20); x.fillText(s, 540, y); };
  x.drawImage(await svgImage(LOGO.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="260" ')), 348, 70, 110, 119);
  x.textAlign = 'left'; x.font = '900 84px Outfit, system-ui, sans-serif'; x.fillText('Braise', 480, 160); x.textAlign = 'center';
  x.save(); x.beginPath(); x.arc(540, 390, 92, 0, 7); x.fillStyle = App.me.color; x.fill(); x.clip();
  try {
    if (App.me.look) x.drawImage(await svgImage(character(App.me.look).replace('<svg ', '<svg width="368" height="368" ')), 448, 298, 184, 184);
    else if (App.me.photo) { const p = new Image(); p.src = App.me.photo; await p.decode(); x.drawImage(p, 448, 298, 184, 184); }
    else text(App.me.username[0].toUpperCase(), 428, 110);
  } catch { /* la carte reste valable sans portrait */ }
  x.restore();
  text(App.me.username, 560, 62); text(T(game), 640, 46, '#ffc98a', 600);
  text(fx(mult), 850, 200, '#ffc53d', 900); text('+' + money(payout), 980, 84, '#3fe08a');
  text(T('Argent fictif, aucun gain réel'), 1055, 34, '#aeb9d0', 500);
  text(T('Viens me battre'), 1195, 56); text(location.host, 1265, 42, '#ffe2c0', 600);
  return new Promise(done => c.toBlob(done, 'image/png'));
}
/** L'image est prête avant l'appui sur Partager : l'iPhone refuse un partage déclenché trop tard. */
async function shareWin(win) {
  try {
    const blob = await winCard(win), file = new File([blob], 'braise-gain.png', { type: 'image/png' }), url = URL.createObjectURL(blob), can = navigator.canShare?.({ files: [file] });
    const m = modal(`<div class="pcard"><h3>Votre carte de gain</h3><img class="wincard" src="${url}" alt="Carte de gain">${can ? '<button class="btn go" data-do>Partager</button>' : `<a class="btn go" href="${url}" download="braise-gain.png">Enregistrer l’image</a>`}<p class="hint">Vous pouvez aussi rester appuyé sur l’image pour l’enregistrer.</p></div>`);
    if (can) $('[data-do]', m).onclick = () => navigator.share({ files: [file], text: inviteLink() }).catch(() => {});
  } catch (e) { oops(e); }
}
const shareButton = () => '<button class="btn ghost sharebtn" data-share>Partager ce gain</button>';
function offerShare(root, game, mult, payout) { App.lastWin = { game, mult, payout }; if (!$('.sharebtn', root)) root.insertAdjacentHTML('beforeend', shareButton()); }
document.addEventListener('click', e => { if (e.target.closest('[data-share]') && App.lastWin) shareWin(App.lastWin); });

/* ---------- Coffre en 3D ---------- */
async function chest3D(stage, color) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const face = n => `<i class="v3-${n}"></i>`;
  stage.innerHTML = `<div class="vault" style="--k:${color}"><div class="glow"></div><div class="cube">${['cf', 'cb', 'cl', 'cr', 'cu'].map(face).join('')}<div class="lid">${['lf', 'lb', 'll', 'lx', 'lt'].map(face).join('')}</div></div></div>`;
  const cube = $('.cube', stage), wait = ms => new Promise(r => setTimeout(r, ms));
  [0, 350, 650, 900, 1100].forEach((t, i) => setTimeout(() => stage.isConnected && Sound.tone(180 + i * 60, .08, 'triangle', .05), t));
  await cube.animate([{ transform: 'translateY(-160px) rotateX(-22deg) rotateY(-380deg) scale(.5)' }, { transform: 'translateY(0) rotateX(-22deg) rotateY(-32deg) scale(1)' }], { duration: 1200, easing: 'cubic-bezier(.2,.8,.3,1.15)', fill: 'forwards' }).finished.catch(() => {});
  await cube.animate([0, 5, -6, 7, -7, 0].map(a => ({ transform: `rotateX(-22deg) rotateY(-32deg) rotateZ(${a}deg)` })), { duration: 420, fill: 'forwards' }).finished.catch(() => {});
  $('.vault', stage)?.classList.add('open'); Sound.tone(520, .3, 'triangle', .07); Sound.tone(780, .4, 'sine', .06, .1);
  await wait(750);
}

/* ---------- Pages ---------- */
Object.assign(PAGES, {
  invite(page) {
    page.innerHTML = `${head('Inviter des amis')}<div class="box invbox">${obj('pile')}<h3>200 € fictifs chacun</h3><p>Envoyez votre lien. Quand votre ami a joué 20 parties et misé 20 € au total, vous recevez 200 € tous les deux.</p><input readonly data-raw value="${esc(inviteLink())}" aria-label="Votre lien">
      <button class="btn go" data-send>Partager mon lien</button><button class="btn" data-copy>Copier le lien</button><p class="hint">Vingt primes au maximum.</p></div><h3>Vos invités</h3><div class="ilist"></div>`;
    $('[data-copy]', page).onclick = () => copyText(inviteLink());
    $('[data-send]', page).onclick = () => navigator.share ? navigator.share({ title: 'Braise', text: LANG === 'en' ? 'Come and beat me on Braise, the fictional casino' : 'Viens me battre sur Braise, le casino fictif', url: inviteLink() }).catch(() => {}) : copyText(inviteLink());
    api('invite').then(r => { if (page.isConnected) $('.ilist', page).innerHTML = r.list.map(u => `<button class="lr" data-user="${u.id}">${avatar(u)}<b><span data-raw>${esc(u.username)}</span><small>${u.paid ? 'Prime versée' : `${u.games} parties sur ${r.games}`}</small></b></button>`).join('') || '<p class="hint center">Personne pour le moment.</p>'; }).catch(oops);
  },

  bloques(page) {
    page.innerHTML = `${head('Joueurs bloqués')}<div class="blist"></div>`;
    api('blocked').then(r => { if (page.isConnected) $('.blist', page).innerHTML = r.users.map(u => `<button class="lr" data-user="${u.id}">${avatar(u)}<b data-raw>${esc(u.username)}</b></button>`).join('') || '<p class="hint center">Vous n’avez bloqué personne.</p>'; }).catch(oops);
  },

  personnage(page) {
    const need = App.me.looks, tier = App.me.tier, rnd = n => Math.floor(Math.random() * n);
    let look = App.me.myLook ? App.me.myLook.split('.').map(Number) : LOOK_KEYS.map(k => { const free = need[k].map((t, i) => t ? -1 : i).filter(i => i >= 0); return free[rnd(free.length)]; }), tab = 0;
    page.innerHTML = `${head('Mon personnage', 'Il remplace votre photo partout : tables, classement, messages. Des éléments se débloquent en montant de palier.')}<div class="maker"><div class="big2d"></div><button class="btn ghost" data-dice>Au hasard</button></div><div class="tabs">${LOOK_KEYS.map((k, i) => `<button data-tab="${i}">${LOOK_NAMES[k]}</button>`).join('')}</div><div class="parts"></div><button class="btn go" data-keep>Utiliser ce personnage</button>`;
    const draw = () => {
      $('.big2d', page).innerHTML = character(look.join('.'));
      $$('[data-tab]', page).forEach((b, i) => b.classList.toggle('on', i === tab));
      $('.parts', page).innerHTML = need[LOOK_KEYS[tab]].map((t, i) => `<button data-part="${i}" class="${look[tab] === i ? 'on' : ''}" ${t > tier ? 'disabled' : ''}>${character(look.map((v, k) => k === tab ? i : v).join('.'))}${t > tier ? `<small>${TIERS[t]}</small>` : ''}</button>`).join('');
    };
    page.onclick = async e => {
      const t = e.target.closest('[data-tab]'), p = e.target.closest('[data-part]');
      if (t) { tab = +t.dataset.tab; Sound.click(); draw(); }
      else if (p) { look[tab] = +p.dataset.part; Sound.click(); draw(); }
      else if (e.target.closest('[data-dice]')) { look = LOOK_KEYS.map(k => { const ok = need[k].map((n, i) => n > tier ? -1 : i).filter(i => i >= 0); return ok[rnd(ok.length)]; }); Sound.tick(); draw(); }
      else if (e.target.closest('[data-keep]')) { try { const r = await api('look', { look: Object.fromEntries(LOOK_KEYS.map((k, i) => [k, look[i]])) }); App.setMe(r.me); burst($('.big2d', page), 40); Sound.win(); toast('Personnage enregistré', 'ok'); } catch (err) { oops(err); } }
    };
    draw();
  },

  /* Une course par minute, la même pour tout le monde. */
  course(page) {
    page.innerHTML = `${head('Course de créatures', 'Une course par minute, la même pour tous. Misez sur une créature avant le départ.')}<div class="rstate"><b></b><span></span></div><div class="turf"></div><div class="rbet"><div class="chips"></div><button class="btn go" data-place></button></div><div class="rlist"></div>`;
    let r = null, base = 0, pickd = null, chip = 10, busy = false, drawn = '', told = 0, raf = 0;
    const CH = [1, 10, 50, 100, 500, 1000];
    const t = () => (performance.now() - base) / 1000, phase = () => t() < r.bets ? 'bet' : t() < r.bets + r.run ? 'run' : 'end';
    const pos = (i, s) => { if (!r.order || s <= 0) return 0; const place = r.order.indexOf(i), u = Math.min(1, s / (10.5 + place * .55)), a = Math.sin(r.n * 13 + i * 7) * 6; return Math.max(0, u + .07 * Math.sin(u * Math.PI) * Math.sin(u * 9 + a)); };
    const paint = () => {
      const ph = phase(), sig = [r.n, ph, pickd, r.mine?.runner, r.mine?.payout, chip, r.players.length, !!r.order].join();
      if (sig === drawn) return; const fresh = drawn.split(',')[0] !== String(r.n); drawn = sig;
      if (fresh) $('.turf', page).innerHTML = r.runners.map((x, i) => `<button class="run" data-run="${i}"><span class="rname">${esc(x.name)}</span><span class="rail"><img src="assets/img/creatures/${x.ref}.webp" alt=""></span><em>${fx(x.mult)}</em></button>`).join('');
      $$('.run', page).forEach((b, i) => { b.classList.toggle('on', (r.mine ? r.mine.runner : pickd) === i); b.classList.toggle('first', ph === 'end' && r.order?.[0] === i); $('em', b).innerHTML = ph === 'end' && r.order ? `<i class="rank" data-raw>${r.order.indexOf(i) + 1}</i>` : fx(r.runners[i].mult); b.disabled = ph !== 'bet' || !!r.mine; });
      $('.chips', page).innerHTML = CH.map(v => `<button type="button" data-amt="${v}" class="ch c${v} ${v === chip ? 'on' : ''}">${v}</button>`).join('');
      $('.rbet', page).hidden = ph !== 'bet' || !!r.mine;
      const go = $('[data-place]', page); go.disabled = pickd === null; go.textContent = pickd === null ? 'Choisissez une créature' : `Miser ${money(chip)}`;
      $('.rlist', page).innerHTML = r.players.map(p => `<div class="lr">${avatar(p.user)}<b><span data-raw>${esc(p.user.username)}</span><small>${esc(r.runners[p.runner].name)}</small></b><em>${money(p.amount)}</em></div>`).join('') || '<p class="hint center">Aucune mise pour cette course.</p>';
      if (ph === 'end' && r.order && told !== r.n) {
        told = r.n; if (!r.mine) return;
        const m = r.runners[r.order[0]].mult;
        if (r.mine.runner === r.order[0]) { Sound.win(); burst($('.run.first', page), 50); toast(`Gagné : ${money(Math.floor(r.mine.amount * m * 100) / 100)}`, 'ok'); offerShare($('.rlist', page), 'Course de créatures', m, r.mine.amount * m); }
        else Sound.lose();
      }
    };
    const frame = () => {
      if (!page.isConnected) return; raf = requestAnimationFrame(frame); if (!r) return;
      const s = t(), ph = phase(), left = Math.max(0, Math.ceil(ph === 'bet' ? r.bets - s : r.cycle - s));
      $('.rstate b', page).textContent = ph === 'bet' ? 'Faites vos jeux' : ph === 'run' ? 'C’est parti' : r.order ? 'Arrivée' : '';
      $('.rstate span', page).textContent = ph === 'run' ? '' : `${left} s`;
      $$('.rail img', page).forEach((im, i) => { const p = ph === 'bet' ? 0 : pos(i, s - r.bets); im.style.left = `calc(${p * 100}% - ${p * 44}px)`; im.style.transform = ph === 'run' && p < 1 ? `translateY(${-Math.abs(Math.sin(s * 11 + i)) * 7}px) rotate(${Math.sin(s * 11 + i) * 6}deg)` : ''; });
      paint();
    };
    const take = d => {
      const seen = performance.now() - d.race.at * 1000;
      if (!r || r.n !== d.race.n) { base = seen; pickd = null; drawn = ''; } else base = Math.min(base, seen);
      r = d.race; if (r.balance !== App.serverBalance) App.setBalance(r.balance);
    };
    const load = async () => { if (busy) return; try { const d = await api('race'); if (page.isConnected) take(d); } catch (e) { oops(e); } };
    page.onclick = async e => {
      const b = e.target.closest('[data-run]'), a = e.target.closest('[data-amt]');
      if (b) { pickd = +b.dataset.run; Sound.click(); } else if (a) { chip = +a.dataset.amt; Sound.click(); }
      else if (e.target.closest('[data-place]') && pickd !== null && !busy) { busy = true; try { take(await api('race_bet', { runner: pickd, amount: chip })); Sound.tick(); toast('Mise enregistrée', 'ok'); } catch (err) { oops(err); } busy = false; }
    };
    load(); every(1000, load); raf = requestAnimationFrame(frame); App.onLeave = () => cancelAnimationFrame(raf);
  },

  braquage(page) {
    page.innerHTML = `${head('Braquage à 4', 'Six salles, trois portes, une seule piégée. L’équipe vote, puis chacun décide de continuer ou de partir avec son butin.')}<div class="heist"></div>`;
    const el = $('.heist', page), STAKES = [10, 50, 250];
    let sig = '', busy = false, inside = false, told = -1;
    const lobbyView = () => { sig = ''; inside = false; el.innerHTML = `<div class="box heistin"><h3>Choisissez votre part</h3><p class="hint">Chacun mise la même somme. Départ 15 secondes après le premier arrivé, seul ou à plusieurs.</p>${STAKES.map((s, i) => `<button class="btn ${i ? '' : 'go'}" data-join="${i}">Entrer avec ${money(s)}</button>`).join('')}</div>`; };
    const paint = (h, bal) => {
      if (bal !== App.serverBalance) App.setBalance(bal);
      if (!h) { if (inside || !sig) lobbyView(); return; }
      inside = true;
      const s = JSON.stringify([h.phase, h.room, h.seats.map(p => p && [p.user.id, p.vote, p.out]), h.last]), me = h.seats[h.me];
      const open = h.last && (h.phase === 'reveal' || h.phase === 'end');
      if (s !== sig) {
        sig = s;
        const loot = n => money(Math.floor(h.stake * h.mults[n - 1] * 100) / 100), done = open && h.last.ok ? h.room : h.room - 1;
        const msg = h.phase === 'lobby' ? 'Départ dans' : h.phase === 'vote' ? (me.out !== null ? 'Vous êtes sorti avec votre butin' : me.vote === null ? 'Choisissez une porte' : 'En attente de l’équipe') : open ? (h.last.ok ? (h.phase === 'end' ? 'Coffre-fort vidé !' : 'La voie est libre') : 'Alarme ! Tout est perdu') : 'L’équipe est sortie';
        el.innerHTML = `<div class="rooms">${h.mults.map((m, i) => `<span class="${i < done ? 'ok' : i === h.room - 1 ? 'now' : ''}"><b>${i + 1}</b><small>${fx(m)}</small></span>`).join('')}</div>
          <div class="hmsg"><b>${msg}</b> <span class="clock"></span></div>
          <div class="hall3">${[0, 1, 2].map(d => { const chosen = open && h.last.door === d, trap = open && h.last.trap === d; return `<button class="door ${chosen ? 'open' : ''} ${trap ? 'trap' : ''}" data-door="${d}" ${h.phase !== 'vote' || me.out !== null ? 'disabled' : ''} aria-label="Porte ${d + 1}"><span class="inside">${trap ? obj('bombe') : obj('pile')}</span><span class="leaf"><i>${d + 1}</i></span><span class="votes">${h.seats.filter(p => p && p.vote === d).map(p => avatar(p.user, 24)).join('')}</span></button>`; }).join('')}</div>
          <div class="crew">${h.seats.map(p => p ? `<div class="mate ${p.out !== null ? 'out' : ''}">${avatar(p.user, 46)}<b data-raw>${esc(p.user.username)}</b><small>${p.out === null ? (h.phase === 'vote' ? (p.vote === null ? 'Réfléchit' : p.vote === 'leave' ? 'Part' : 'A voté') : 'En lice') : p.out > 0 ? '+' + money(p.out) : 'Perdu'}</small></div>` : '<div class="mate free"><span class="av"></span><small>Place libre</small></div>').join('')}</div>
          ${h.phase === 'vote' && h.room > 1 && me.out === null ? `<button class="btn cash" data-go-out ${me.vote === 'leave' ? 'disabled' : ''}>Partir avec ${loot(h.room - 1)}</button>` : ''}${h.phase === 'lobby' ? '<button class="btn ghost" data-quit>Annuler et reprendre ma mise</button>' : ''}`;
        if (open && told !== h.hand * 10 + h.last.room) { told = h.hand * 10 + h.last.room; h.last.ok ? Sound.win() : Sound.lose(); if (!h.last.ok) navigator.vibrate?.(200); else if (h.phase === 'end') burst($('.hall3', el), 70); }
        if (me.out > h.stake) offerShare(el, 'Braquage à 4', me.out / h.stake, me.out);
      }
      $('.clock', el).textContent = h.in && (h.phase === 'lobby' || h.phase === 'vote') ? `${h.in} s` : '';
    };
    const send = async (op, extra = {}) => { if (busy && op === 'state') return; busy = true; try { const r = await api('heist', { op, ...extra }); if (page.isConnected) paint(r.heist, r.balance); } catch (e) { oops(e); } busy = false; };
    page.onclick = e => {
      const j = e.target.closest('[data-join]'), d = e.target.closest('[data-door]');
      if (j) { Sound.click(); send('join', { level: +j.dataset.join }); } else if (d) { Sound.tick(); send('vote', { vote: +d.dataset.door }); }
      else if (e.target.closest('[data-go-out]')) send('vote', { vote: 'leave' }); else if (e.target.closest('[data-quit]')) send('quit');
    };
    send('state'); every(1000, () => { if (inside) send('state'); });
    App.onLeave = () => { if (inside) api('heist', { op: 'quit' }).then(r => App.setBalance(r.balance)).catch(() => {}); };
  }
});

Object.assign(EN, {
  'il faut au moins 2 joueurs': 'at least 2 players needed', 'Votre code de secours': 'Your rescue code', 'Il sert à choisir un nouveau mot de passe si vous oubliez le vôtre. Il ne sera plus jamais affiché.': 'Use it to set a new password if you forget yours. It will never be shown again.',
  'Copier le code': 'Copy the code', 'Faites une capture d’écran ou notez-le. Ne le donnez à personne.': 'Take a screenshot or write it down. Never share it.', 'J’ai gardé mon code': 'I saved my code', 'Copié': 'Copied', 'Copie impossible : sélectionnez le texte à la main': 'Could not copy: select the text by hand',
  'Code de secours': 'Rescue code', 'Un code est actif. En créer un nouveau annule l’ancien.': 'A code is active. Creating a new one cancels it.', 'Vous n’avez pas encore de code. Sans lui, un mot de passe oublié est perdu.': 'You have no code yet. Without one, a forgotten password cannot be recovered.',
  'Mot de passe actuel': 'Current password', 'Créer un nouveau code': 'Create a new code', 'Créer mon code': 'Create my code', 'Mot de passe oublié ?': 'Forgot your password?', 'Nouveau mot de passe': 'New password', 'Changer mon mot de passe': 'Change my password', 'Retour à la connexion': 'Back to log in',
  'Entrez le code de secours reçu à l’inscription ou créé dans votre profil.': 'Enter the rescue code you got at sign-up or created in your profile.', 'Pseudo ou code de secours incorrect': 'Wrong username or rescue code', 'Mot de passe incorrect': 'Wrong password',
  'Protégez votre compte': 'Protect your account', 'Créez un code de secours pour ne jamais perdre votre compte.': 'Create a rescue code so you never lose your account.',
  'Bloquer': 'Block', 'Débloquer': 'Unblock', 'Signaler': 'Report', 'Joueur bloqué : plus aucun message de sa part': 'Player blocked: no more messages from them', 'Joueur débloqué': 'Player unblocked', 'Signaler ce joueur': 'Report this player',
  'Trois signalements de joueurs différents suspendent ses messages et sa photo pendant 24 heures.': 'Three reports from different players suspend their messages and photo for 24 hours.', 'Photo choquante': 'Offensive photo', 'Insultes ou harcèlement': 'Insults or harassment', 'Arnaque': 'Scam', 'Pseudo choquant': 'Offensive username', 'Signalement envoyé, merci': 'Report sent, thank you',
  'Vous ne pouvez pas contacter ce joueur': 'You cannot contact this player', 'Votre compte a été signalé : messages suspendus pendant 24 heures': 'Your account was reported: messages suspended for 24 hours', 'Jouez au moins 10 parties avant de signaler un joueur': 'Play at least 10 games before reporting a player', 'Vous avez déjà signalé ce joueur': 'You already reported this player',
  'Joueurs bloqués': 'Blocked players', 'Vous n’avez bloqué personne.': 'You have not blocked anyone.', 'Votre carte de gain': 'Your win card', 'Partager': 'Share', 'Enregistrer l’image': 'Save the image', 'Vous pouvez aussi rester appuyé sur l’image pour l’enregistrer.': 'You can also press and hold the image to save it.', 'Partager ce gain': 'Share this win', 'Argent fictif, aucun gain réel': 'Play money, no real winnings', 'Viens me battre': 'Come and beat me',
  'Inviter des amis': 'Invite friends', 'Inviter': 'Invite', '200 € chacun': '€200 each', '200 € fictifs chacun': '€200 play money each', 'Envoyez votre lien. Quand votre ami a joué 20 parties et misé 20 € au total, vous recevez 200 € tous les deux.': 'Send your link. Once your friend has played 20 games and wagered 20 € in total, you both get 200 €.', 'Partager mon lien': 'Share my link', 'Copier le lien': 'Copy the link', 'Vingt primes au maximum.': 'Twenty rewards at most.', 'Vos invités': 'Your guests', 'Prime versée': 'Reward paid', 'Personne pour le moment.': 'Nobody yet.',
  'Mon personnage': 'My character', 'Il remplace votre photo partout : tables, classement, messages. Des éléments se débloquent en montant de palier.': 'It replaces your photo everywhere: tables, rankings, messages. More items unlock as you rank up.', 'Au hasard': 'Random', 'Utiliser ce personnage': 'Use this character', 'Personnage enregistré': 'Character saved', 'Créer mon personnage': 'Create my character', 'Modifier mon personnage': 'Edit my character', 'Cet élément se débloque à un palier supérieur': 'This item unlocks at a higher rank',
  'Peau': 'Skin', 'Coiffure': 'Hair', 'Couleur des cheveux': 'Hair colour', 'Yeux': 'Eyes', 'Bouche': 'Mouth', 'Tenue': 'Outfit', 'Couleur de la tenue': 'Outfit colour', 'Accessoire': 'Accessory', 'Fond': 'Background',
  'Course de créatures': 'Creature race', 'Une course par minute': 'One race every minute', 'Une course par minute, la même pour tous. Misez sur une créature avant le départ.': 'One race every minute, the same for everyone. Bet on a creature before the start.', 'C’est parti': 'They’re off', 'Arrivée': 'Finish', 'Choisissez une créature': 'Pick a creature', 'Aucune mise pour cette course.': 'No bets on this race.', 'Mise enregistrée': 'Bet placed', 'Les mises sont fermées': 'Betting is closed', 'Vous avez déjà misé sur cette course': 'You already bet on this race', 'Mise entre 1 € et 1 000 €': 'Bet between 1 € and 1,000 €',
  'Braquage à 4': 'Heist for 4', 'En équipe, salle par salle': 'As a team, room by room', 'Six salles, trois portes, une seule piégée. L’équipe vote, puis chacun décide de continuer ou de partir avec son butin.': 'Six rooms, three doors, only one is trapped. The team votes, then each player continues or leaves with the loot.', 'Choisissez votre part': 'Choose your stake', 'Chacun mise la même somme. Départ 15 secondes après le premier arrivé, seul ou à plusieurs.': 'Everyone stakes the same amount. Starts 15 seconds after the first player joins, alone or as a group.',
  'Départ dans': 'Starting in', 'Vous êtes sorti avec votre butin': 'You left with your loot', 'Choisissez une porte': 'Choose a door', 'En attente de l’équipe': 'Waiting for the team', 'Coffre-fort vidé !': 'Vault emptied!', 'La voie est libre': 'The way is clear', 'Alarme ! Tout est perdu': 'Alarm! Everything is lost', 'L’équipe est sortie': 'The team got out', 'Réfléchit': 'Thinking', 'Part': 'Leaving', 'A voté': 'Voted', 'En lice': 'Still in', 'Annuler et reprendre ma mise': 'Cancel and take my stake back', 'Le vote est fermé': 'Voting is closed'
});
RULES.unshift([/^Miser (.+)$/, m => `Bet ${m[1]}`], [/^Entrer avec (.+)$/, m => `Join with ${m[1]}`], [/^Partir avec (.+)$/, m => `Leave with ${m[1]}`], [/^Porte (\d)$/, m => `Door ${m[1]}`], [/^(\d+) parties sur (\d+)$/, m => `${m[1]} of ${m[2]} games`], [/^Prime d’invitation : (.+)$/, m => `Invitation reward: ${m[1]}`], [/^Invité par (.+)$/, m => `Invited by ${m[1]}`]);
