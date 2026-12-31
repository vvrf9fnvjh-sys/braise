'use strict';
const App = {
  me: null, config: null, lastBet: 1, pending: 0, serverBalance: 0, shownBalance: null, ctx: null, pollTimer: 0, lastMsg: -1, unread: 0, pageTimer: 0,
  setBalance(v) { this.serverBalance = v; this.me.balance = v; this.paintBalance(); },
  hold(v) { this.pending += v; },
  release(v) { this.pending = Math.max(0, this.pending - v); this.paintBalance(); },
  paintBalance() {
    const el = $('#bal'); if (!el) return;
    const to = Math.max(0, this.serverBalance - this.pending), from = this.shownBalance ?? to; this.shownBalance = to;
    if (from === to) { el.textContent = money(to).slice(0, -2); return; }
    el.classList.remove('up', 'down'); void el.offsetWidth; el.classList.add(to > from ? 'up' : 'down');
    const t0 = performance.now();
    (function f(t) { const k = Math.min(1, (t - t0) / 450); el.textContent = money(from + (to - from) * k).slice(0, -2); if (k < 1 && App.shownBalance === to) requestAnimationFrame(f); else el.textContent = money(App.shownBalance).slice(0, -2); })(t0);
  },
  setMe(me) { this.me = me; this.serverBalance = me.balance; applyTheme(App.tryTheme || me.theme); if (!this.ctx) this.tour = me.tour; this.paintBalance(); this.paintChrome(); },
  paintChrome() {
    const d = this.me.daily;
    const b = $('#daily'); if (b) { b.classList.toggle('ready', !d.claimed); $('span', b).textContent = d.streak; }
    const a = $('#meav'); if (a) a.innerHTML = avatar(this.me, 34);
    $$('[data-unread]').forEach(e => { e.textContent = this.unread || ''; e.hidden = !this.unread; });
    document.title = (this.unread ? `(${this.unread}) ` : '') + (LANG === 'en' ? 'Braise, fictional casino' : 'Braise — casino fictif');
  }
};

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(`braise.${k}.${App.me.id}`)) || []; } catch { return []; } },
  set(k, v) { localStorage.setItem(`braise.${k}.${App.me.id}`, JSON.stringify(v)); }
};

/* ---------------- Installation sur l'écran d'accueil ---------------- */
navigator.serviceWorker?.register('sw.js').catch(() => {});
let installPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
async function install() {
  if (installPrompt) { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  modal(`<h3>Ajouter Braise à l’écran d’accueil</h3><p>${ios ? 'Sur iPhone : ouvrez ce lien dans <b>Safari</b>, touchez le bouton <b>Partager</b> (carré avec une flèche), puis <b>Sur l’écran d’accueil</b>.' : 'Sur Android : ouvrez ce lien dans <b>Chrome</b>, touchez le menu à trois points, puis <b>Ajouter à l’écran d’accueil</b> ou <b>Installer l’application</b>.'}</p>`);
}

/* ---------------- Écran de lancement ---------------- */
function splash() {
  const s = $('#splash');
  s.innerHTML = `<div class="sp">
    ${brand(true)}
    <div class="warn"><h2>Ceci est un jeu fictif</h2>
      <p>On joue avec des <b>Braises</b>, la monnaie du jeu. Elles ne s’achètent pas et ne s’échangent pas contre de l’argent.</p>
      <p>Jeu de divertissement réservé aux personnes majeures. Les casinos réels font perdre de l’argent sur la durée.</p></div>
    ${langPicker()}
    <div class="load"><i></i></div>
    <button class="btn go" disabled>J’ai compris</button></div>`;
  bindLang(s);
  const b = $('.btn.go', s);
  setTimeout(() => b.disabled = false, 1500);
  b.onclick = () => { Sound.click(); s.classList.add('out'); setTimeout(() => s.remove(), 500); };
}

/* ---------------- Lien d'invitation ---------------- */
let invitedBy = (() => {
  const m = location.search.match(/[?&]invite=([A-Za-z0-9_]{3,16})(&|$)/);
  try { if (m) { localStorage.setItem('braise.ref', m[1]); history.replaceState(null, '', location.pathname + location.hash); } return m?.[1] || localStorage.getItem('braise.ref') || ''; } catch { return m?.[1] || ''; }
})();

/* ---------------- Connexion ---------------- */
const langPicker = () => `<div class="seg lang" data-raw><button type="button" data-lang="en" class="${LANG === 'en' ? 'on' : ''}">English</button><button type="button" data-lang="fr" class="${LANG === 'fr' ? 'on' : ''}">Français</button></div>`;
function bindLang(root, before) {
  $$('[data-lang]', root).forEach(b => b.onclick = async () => { if (b.dataset.lang === LANG) return; if (before) await before(b.dataset.lang); setLang(b.dataset.lang); });
}
function avatarPicker(sel) {
  return `<div class="picker"><div class="icons">${AVATAR_ICONS.map(i => `<button type="button" data-icon="${i}" class="${i === sel.icon ? 'on' : ''}">${icon(i)}</button>`).join('')}</div>
    <div class="colors">${AVATAR_COLORS.map(c => `<button type="button" data-color="${c}" style="background:${c}" class="${c === sel.color ? 'on' : ''}" aria-label="Couleur"></button>`).join('')}</div></div>`;
}
function bindPicker(root, sel, after) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-icon],[data-color]'); if (!b) return;
    const k = b.dataset.icon ? 'icon' : 'color'; sel[k] = b.dataset[k];
    $$(`[data-${k}]`, root).forEach(x => x.classList.toggle('on', x === b)); after && after();
  });
}
function authScreen() {
  clearInterval(App.pollTimer); leaveGame(); applyTheme('');
  const app = $('#app'); app.hidden = false;
  let mode = invitedBy ? 'register' : 'login'; try { mode = sessionStorage.getItem('braise.mode') || mode; } catch { /* sans stockage */ } const pickOne = l => l[Math.floor(Math.random() * l.length)], sel = { icon: pickOne(AVATAR_ICONS.slice(1)), color: pickOne(AVATAR_COLORS) };
  let seen = false; try { seen = !!sessionStorage.getItem('braise.intro'); } catch { /* sans stockage */ }
  const draw = () => {
    if (!seen) return introScreen(choice => { seen = true; mode = choice; try { sessionStorage.setItem('braise.intro', '1'); } catch { /* sans stockage */ } draw(); window.scrollTo(0, 0); });
    if (mode === 'recover') {
      app.innerHTML = `<div class="auth">${brand(true)}<h2>Mot de passe oublié ?</h2><p class="hint">Entrez le code de secours reçu à l’inscription ou créé dans votre profil.</p><form>
        <label class="f">Nom d’utilisateur<input name="username" required maxlength="16" autocomplete="username" autocapitalize="none"></label><label class="f">Code de secours<input name="code" required maxlength="20" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX"></label>
        <label class="f">Nouveau mot de passe<input name="password" type="password" required minlength="6" maxlength="72" autocomplete="new-password"></label><button class="btn go">Changer mon mot de passe</button></form><button type="button" class="lost">Retour à la connexion</button></div>`;
      $('.lost', app).onclick = () => { mode = 'login'; draw(); };
      $('form', app).onsubmit = async e => { e.preventDefault(); const f = e.target; try { const r = await api('recover', { username: f.username.value, code: f.code.value, password: f.password.value }); start(r.me, r.code); } catch (err) { oops(err); } };
      return;
    }
    app.innerHTML = `<div class="auth">${brand(true)}<p class="tag">Le casino où l’on joue en Braises</p>
      <form><div class="seg"><button type="button" data-mode="login" class="${mode === 'login' ? 'on' : ''}">Connexion</button><button type="button" data-mode="register" class="${mode === 'register' ? 'on' : ''}">Inscription</button></div>
      <label class="f">Nom d’utilisateur<input name="username" required minlength="3" maxlength="16" autocomplete="username" autocapitalize="none"></label>
      <label class="f">Mot de passe<input name="password" type="password" required minlength="6" maxlength="72" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></label>
      ${mode === 'register' ? `<div class="f">Langue du jeu${langPicker()}</div>` : ''}
      ${mode === 'register' ? `<div class="f">Votre icône (photo possible ensuite dans le profil)${avatarPicker(sel)}</div><p class="hint">Solde de départ offert : 100 Braises.</p>${invitedBy ? `<p class="hint">Invité par ${esc(invitedBy)}</p>` : ''}` : ''}
      <button class="btn go">${mode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button>${mode === 'login' ? '<button type="button" class="lost" data-lost>Mot de passe oublié ?</button>' : ''}</form>
      ${installed() ? '' : '<button type="button" class="btn ghost install" data-install>Installer sur mon téléphone</button>'}</div>`;
    $('[data-install]', app)?.addEventListener('click', install);
    $('[data-lost]', app)?.addEventListener('click', () => { mode = 'recover'; draw(); });
    $$('[data-mode]', app).forEach(b => b.onclick = () => { mode = b.dataset.mode; draw(); });
    const f = $('form', app); bindPicker(f, sel);
    bindLang(f, () => { try { sessionStorage.setItem('braise.mode', 'register'); } catch { /* sans stockage */ } });
    f.onsubmit = async e => {
      e.preventDefault();
      try { const r = await api(mode, { username: f.username.value, password: f.password.value, lang: LANG, ref: mode === 'register' ? invitedBy : '', ...sel });
        invitedBy = ''; try { localStorage.removeItem('braise.ref'); sessionStorage.removeItem('braise.mode'); } catch { /* sans stockage */ }   // l'invitation a servi
        start(r.me, r.code); }
      catch (err) { oops(err); }
    };
  };
  draw();
}

/* ---------------- Ossature ---------------- */
const NAV = [['', 'Accueil', 'home'], ['jeux', 'Jeux', 'grid'], ['club', 'Club', 'gem'], ['classement', 'Classement', 'trophy'], ['messages', 'Messages', 'chat'], ['profil', 'Profil', 'user']];
const SIDE = [...NAV.slice(0, 2), ['favoris', 'Favoris', 'star'], ['recents', 'Récents', 'bolt'], ...NAV.slice(2, 5), ['direct', 'Tables en direct', 'cards'], ['tirage', 'Grand tirage', 'target'], ['collection', 'Ma collection', 'star'], ['amis', 'Amis', 'user'], ['echanges', 'Échanges', 'gift'], ['bonus', 'Bonus quotidien', 'gift'], ['stats', 'Mes paris', 'chart'], NAV[5], ['equite', 'Équité', 'shield'], ['infos', 'À propos', 'info']];
const link = ([r, t, i]) => `<a href="#/${r}" data-r="${r}">${icon(i)}<span>${t}</span>${r === 'messages' ? '<em data-unread hidden></em>' : ''}</a>`;

function shell() {
  $('#app').hidden = false;
  $('#app').innerHTML = `
    <header><a href="#/" class="logo">${LOGO}<span>Braise</span></a>
      <div class="sh-wal"><div class="wallet">${obj('pile')}<b id="bal"></b></div><a href="#/style" class="ib sh-btn" aria-label="Personnaliser">${icon('brush')}</a></div>
      <div class="hright"><button id="snd" class="ib" aria-label="Son">${icon(Sound.on ? 'volume' : 'mute')}</button>
      <a href="#/bonus" id="daily" class="ib flamebtn" aria-label="Bonus quotidien">${icon('flame')}<span></span></a><a href="#/profil" id="meav" aria-label="Profil"></a></div></header>
    <aside>${SIDE.map(link).join('')}</aside>
    <main id="view"></main>
    <nav class="bottom">${NAV.map(link).join('')}</nav>`;
  $('#snd').onclick = () => { Sound.on = !Sound.on; localStorage.setItem('braise.sound', Sound.on ? '1' : '0'); $('#snd').innerHTML = icon(Sound.on ? 'volume' : 'mute'); Sound.click(); };
}

async function start(me, code) {
  if (code) try { sessionStorage.setItem('braise.code', code); } catch { /* sans stockage */ }   // survit au changement de langue
  if (me.lang && setLang(me.lang)) return;
  try { App.catalog = (await api('catalog')).catalog; } catch (e) {
    $('#app').hidden = false; $('#app').innerHTML = '<div class="empty"><p>Mise à jour en cours. Patientez quelques secondes.</p><button class="btn go" onclick="location.reload()">Recharger</button></div>';
    return;
  }
  App.tourShown = false; App.shownBalance = null; App.pending = 0; App.lastMsg = -1; App.unread = 0;
  shell(); App.setMe(me);
  poll(); clearInterval(App.pollTimer); App.pollTimer = setInterval(poll, 4000);
  route();
  try { code ||= sessionStorage.getItem('braise.code'); } catch { /* sans stockage */ }
  App.giftShown = false; if (code) codePopup(code); else if (me.gift) giftPopup();
}

function leaveGame() {
  if (App.ctx) { App.ctx.alive = false; App.ctx.timers.forEach(clearInterval); App.ctx = null; }
  clearInterval(App.pageTimer);
  const left = App.onLeave; App.onLeave = null; left?.();
}

const LISTS = ['', 'jeux', 'favoris', 'recents', 'club', 'collection'];
const scrolls = {};
history.scrollRestoration = 'manual';
function route() {
  if (!App.me || !$('#view')) return;
  if (LISTS.includes(App.at)) { scrolls[App.at] = window.scrollY; App.from = App.at; }
  leaveGame(); closeModal(); App.pending = 0; App.paintBalance();
  const [, name = '', arg = ''] = location.hash.split('/');
  const view = $('#view'); view.innerHTML = ''; const page = h('<div class="page"></div>'); tourBar(name, view); view.append(page);
  $$('aside a, nav.bottom a').forEach(a => a.classList.toggle('on', a.dataset.r === (name === 'jeu' ? 'jeux' : ['duels', 'duel', 'tirage', 'caisses', 'coffres', 'boosters', 'prestige', 'encheres', 'argent', 'collection', 'grattage', 'amis', 'echanges', 'direct', 'table', 'course', 'braquage', 'invite', 'boutique', 'style'].includes(name) ? 'club' : ['personnage', 'bloques'].includes(name) ? 'profil' : name)));
  if (name === 'style' && !['style', 'boutique', 'coffres'].includes(App.at)) App.styleBack = App.at === 'jeu' ? App.hash : `#/${App.at || ''}`;
  App.at = name; App.hash = location.hash;
  (PAGES[name] || PAGES[''])(page, arg);
  App.paintChrome(); paintTour();
  const y = LISTS.includes(name) ? scrolls[name] || 0 : 0;
  window.scrollTo(0, y);
  // la liste des paris arrive après coup : on recale une fois qu'elle est là
  if (window.scrollY < y - 2) { const at = window.scrollY; setTimeout(() => { if (App.at === name && Math.abs(window.scrollY - at) < 2) window.scrollTo(0, y); }, 500); }
}
addEventListener('hashchange', route);
addEventListener('braise:logout', () => { if (App.me) { App.me = null; authScreen(); toast('Session expirée, reconnectez-vous', 'err'); } });

/* ---------------- Notifications ---------------- */
async function poll() {
  if (!App.me) return;
  let r; try { r = await api('poll', { since: App.lastMsg }); } catch { return; }
  const open = location.hash.startsWith('#/messages/') ? +location.hash.split('/')[2] : 0;
  let fromOpen = false;
  for (const m of r.new) {
    if (m.from.id === open && !document.hidden) { fromOpen = true; continue; }
    Sound.ping(); navigator.vibrate?.(120);
    toast(`${avatar(m.from)}<div><b>${esc(m.from.username)}</b><p ${m.kind ? '' : 'data-raw'}>${esc(m.body.slice(0, 80))}</p></div>`, 'msg', 6000, () => location.hash = '#/messages/' + m.from.id);
    if (document.hidden && window.Notification?.permission === 'granted') {
      navigator.serviceWorker?.ready.then(reg => reg.showNotification('Message de ' + m.from.username, { body: m.body.slice(0, 120), tag: 'braise-' + m.from.id, icon: 'assets/img/app/icon-192.png', data: './#/messages/' + m.from.id })).catch(() => {});
    }
  }
  if (!App.pending && !App.ctx && typeof r.balance === 'number' && r.balance !== App.serverBalance) App.setBalance(r.balance);
  if (!App.ctx) { App.tour = r.tour; paintTour(); }
  tourWin(r.tourWon);
  if (r.gift && !App.giftShown && !App.ctx && $('#modal').hidden) giftPopup();
  const changed = r.new.length > 0 || r.unread !== App.unread;
  App.lastMsg = r.new.length === 5 ? App.lastMsg : r.last; App.unread = r.unread; App.paintChrome();
  if (changed && location.hash === '#/messages') App.refreshList?.();
  if (open) App.refreshThread?.(fromOpen);
}

/* ---------------- Cadeau tous les deux jours ---------------- */
function giftPopup() {
  App.giftShown = true;
  const m = modal(`<div class="pcard gift"><img class="pic" src="assets/img/items/gift.webp?v=18" alt=""><h3>Cadeau !</h3><p>Un bonus de 200 Braises vous attend. Il revient tous les deux jours.</p><button class="btn go" data-gift>Récupérer 200,00 \ue0b5</button></div>`);
  $('[data-gift]', m).onclick = async e => {
    e.target.disabled = true;
    try { const r = await api('gift'); burst(e.target, 70); Sound.win(); closeModal(); App.setMe(r.me); toast('+200,00 Braises ajoutées à votre solde', 'ok'); maybeTourPopup(); }
    catch (err) { closeModal(); oops(err); }
  };
}

/* ---------------- Photo remise à l'endroit ---------------- */
// Le navigateur applique l'orientation du téléphone ; on recadre en carré avant l'envoi.
async function upright(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 512;
    c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 512, 512);
    return await new Promise(done => c.toBlob(b => done(b || file), 'image/jpeg', .9));
  } catch { return file; } finally { URL.revokeObjectURL(url); }
}

/* ---------------- Pages ---------------- */
function refillBox() {
  if (App.me.balance >= 0.1) return '';
  const wait = App.me.refillIn;
  return `<div class="box refill"><h3>Vous êtes à sec</h3><button class="btn go" data-refill ${wait > 0 ? 'disabled' : ''}>${wait > 0 ? `Recharge dans ${Math.ceil(wait / 60)} min` : 'Recharger 10,00 \ue0b5'}</button><p class="hint">Une recharge par heure.</p></div>`;
}
function bindRefill(root) {
  const b = $('[data-refill]', root); if (!b) return;
  b.onclick = async () => { b.disabled = true; try { const r = await api('refill'); App.setMe(r.me); Sound.win(); b.closest('.refill').remove(); toast('+10,00 Braises de recharge', 'ok'); } catch (e) { oops(e); } };
}
function card(g) {
  const img = App.config.images[g.id];
  const fav = store.get('fav').includes(g.id);
  return `<a class="gc" href="#/jeu/${g.id}" style="--c1:${g.c1};--c2:${g.c2}">
    <div class="art">${img ? `<img src="${img}" alt="" loading="lazy">` : icon(g.ic, 'emb')}</div><b>${g.name}</b><small>Braise Originals</small>
    <button class="fav ${fav ? 'on' : ''}" data-fav="${g.id}" aria-label="Favori">${icon('star')}</button></a>`;
}
function bindFav(page, after) {
  page.addEventListener('click', e => {
    const b = e.target.closest('[data-fav]'); if (!b) return;
    e.preventDefault(); let f = store.get('fav'); const id = b.dataset.fav;
    f = f.includes(id) ? f.filter(x => x !== id) : [...f, id]; store.set('fav', f); b.classList.toggle('on', f.includes(id)); Sound.click(); after && after();
  });
}
function lobby(page, onlyGames) {
  const cats = [['', 'Tous'], ['fav', 'Favoris'], ['recent', 'Récents'], ['arcade', 'Arcade'], ['cartes', 'Cartes'], ['table', 'Table'], ['classique', 'Classiques'], ['slots', 'Machines à sous']];
  const d = App.me.daily;
  const picked = key => store.get(key).map(id => GAME[id]).filter(Boolean);
  const row = (title, list) => list.length ? `<h3>${title}</h3><div class="games">${list.slice(0, 6).map(card).join('')}</div>` : '';
  if (!onlyGames) {
    const fav = picked('fav'), recent = picked('recent');
    page.innerHTML = `${refillBox()}<section class="hero"><div><h1>Salut ${esc(App.me.username)}</h1><p>${GAMES.length} jeux. Grimpez au classement mondial.</p>
        <a class="btn go" href="#/${d.claimed ? 'classement' : 'bonus'}">${d.claimed ? 'Voir le classement' : 'Récupérer ' + money(d.amount)}</a></div>${SCENE.has(App.tryTheme || App.me.theme) ? SCENE.hero(App.tryTheme || App.me.theme) : ''}<div class="float">${obj('diamant', 'f1')}${obj('pile', 'f2')}${obj('rubis', 'f3')}${obj('fusee', 'f4')}</div></section>
      <div class="duo"><a class="hall bj home" href="#/direct"><span class="fanned">${cardHTML(0, 'mini')}${cardHTML(23, 'mini')}</span><b>Tables en direct</b><small>Blackjack et poker à 4</small></a><button class="hall home cup" data-tour>${icon('trophy')}<b>Tournoi</b><small class="tr-home">Voir le tournoi</small></button></div>${App.me.hasCode ? '' : `<section class="box"><h3>Protégez votre compte</h3><p class="hint">Créez un code de secours pour ne jamais perdre votre compte.</p><a class="btn go" href="#/profil">Créer mon code</a></section>`}<section class="box missions"></section>${row('Mes favoris', fav)}${row('Joués récemment', recent)}${recent.length ? '' : row('Pour commencer', ['dice', 'mines', 'plinko', 'blackjack', 'roulette', 'crash'].map(i => GAME[i]))}
      <a class="btn ghost" href="#/jeux">Tous les jeux</a><h3>Le club</h3>${clubGrid()}<h3>Gros gains</h3><section class="feed"></section>`;
    bindFav(page); bindRefill(page); missionsCard($('.missions', page)); feed($('.feed', page), 'week');
    setTimeout(maybeTourPopup, 0);
    return;
  }
  page.innerHTML = `${refillBox()}<h2>Jeux</h2><label class="search">${icon('search')}<input placeholder="Rechercher un jeu" type="search"></label>
    <div class="tabs">${cats.map(([k, t]) => `<button data-cat="${k}">${t}</button>`).join('')}</div><div class="games"></div>`;
  let cat = App.cat || '';
  const paint = () => {
    const q = $('input', page).value.toLowerCase();
    const list = cat === 'fav' || cat === 'recent' ? picked(cat) : GAMES.filter(g => !cat || g.cat === cat);
    $('.games', page).innerHTML = list.filter(g => g.name.toLowerCase().includes(q)).map(card).join('')
      || `<p class="empty">${cat === 'fav' && !q ? 'Aucun favori : touchez l’étoile d’un jeu.' : cat === 'recent' && !q ? 'Aucun jeu récent.' : 'Aucun jeu trouvé'}</p>`;
    $$('[data-cat]', page).forEach(x => x.classList.toggle('on', x.dataset.cat === cat));
  };
  $('input', page).oninput = paint;
  $$('[data-cat]', page).forEach(b => b.onclick = () => { cat = App.cat = b.dataset.cat; paint(); });
  bindFav(page, () => { if (cat === 'fav') paint(); }); paint(); bindRefill(page);
}
function feed(el, mode) {
  el.innerHTML = `<div class="tabs"><button data-f="week">Cette semaine</button><button data-f="big">Records</button><button data-f="mine">Mes paris</button></div><div class="tw"><table class="tbl"><tbody></tbody></table></div>`;
  const load = async () => {
    try {
      const { rows } = await api('feed', { mode });
      $('tbody', el).innerHTML = '<tr><th>Jeu</th><th>Joueur</th><th>Mise</th><th>Mult.</th><th>Gain</th></tr>' + (rows.map(r => `<tr><td>${esc(GAME[r.game]?.name || EXTRA_GAMES[r.game] || r.game)}</td><td><button class="lnk" data-user="${r.uid}">${esc(r.user)}</button></td><td>${money(r.bet)}</td><td>${fx(r.mult)}</td><td class="${r.payout > r.bet ? 'w' : 'l'}">${r.payout > r.bet ? '+' : ''}${money(r.payout - r.bet)}</td></tr>`).join('') || `<tr><td colspan="5" class="empty">${mode === 'mine' ? 'Aucun pari pour le moment' : 'Aucun gain pour le moment. À vous de jouer !'}</td></tr>`);
    } catch { /* réessai au prochain cycle */ }
  };
  $$('[data-f]', el).forEach(b => { b.classList.toggle('on', b.dataset.f === mode); b.onclick = () => { mode = b.dataset.f; $$('[data-f]', el).forEach(x => x.classList.toggle('on', x === b)); load(); }; });
  load(); clearInterval(App.pageTimer); App.pageTimer = setInterval(() => { if (!document.hidden) load(); }, 15000);
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-user]'); if (!b) return;
  try {
    const { user: u, friend, badges, blocked } = await api('profile', { id: +b.dataset.user });
    modal(`<div class="pcard">${avatar(u, 84)}<h3>${esc(u.username)}</h3><small>${level(u.wagered).name}${u.tier ? ' · cadre ' + TIERS[u.tier] : ''} · inscrit le ${new Date(u.created * 1000).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'fr-FR')}</small>
      ${statGrid(u)}<div class="badges mini">${badgeList(badges)}</div><div class="inv show"></div>${u.id !== App.me.id ? `<a class="btn go" href="#/messages/${u.id}">Envoyer un message</a><a class="btn" href="#/direct">Jouer à une table</a><a class="btn ghost" href="#/argent/${u.id}">Envoyer ou demander des Braises</a><a class="btn ghost" href="#/echanges/${u.id}">Proposer un échange</a><button class="btn ghost" data-friend>${friend ? 'Retirer des amis' : 'Ajouter en ami'}</button>${guardButtons(blocked)}` : ''}</div>`);
    bindGuard($('#modal'), u, blocked);
    const fb = $('#modal [data-friend]'); let isFriend = friend;
    if (fb) fb.onclick = async () => { try { const r = await api('friend', { id: u.id, add: !isFriend }); isFriend = r.friend; fb.textContent = isFriend ? 'Retirer des amis' : 'Ajouter en ami'; Sound.click(); if (App.at === 'amis') App.refreshFriends?.(); } catch (e) { oops(e); } };
    $$('#modal a').forEach(a => a.addEventListener('click', closeModal));
    api('inventory', { id: u.id }).then(r => { const el = $('#modal .show'); if (el) el.innerHTML = r.items.filter(i => i.kind !== 'creature').slice(0, 6).map(i => thing(i)).join(''); }).catch(() => {});
  } catch (err) { oops(err); }
});

const LEVELS = [[0, 'Étincelle'], [500, 'Bronze'], [2500, 'Argent'], [10000, 'Or'], [50000, 'Platine'], [250000, 'Diamant'], [1000000, 'Légende']];
function level(w) {
  let i = 0; while (i + 1 < LEVELS.length && w >= LEVELS[i + 1][0]) i++;
  const next = LEVELS[i + 1];
  return { name: LEVELS[i][1], next: next?.[1], pct: next ? (w - LEVELS[i][0]) / (next[0] - LEVELS[i][0]) * 100 : 100, rest: next ? next[0] - w : 0 };
}
const statGrid = u => `<div class="stats"><div><small>Paris</small><b>${u.bets}</b></div><div><small>Total misé</small><b>${money(u.wagered)}</b></div><div><small>Meilleur multiplicateur</small><b>${fx(u.bestMult)}</b></div><div><small>Meilleur gain net</small><b>${money(u.bestWin)}</b></div></div>`;

const PAGES = {
  '': p => lobby(p, false),
  jeux: p => lobby(p, true),
  favoris: p => listPage(p, 'Favoris', 'fav', 'Touchez l’étoile d’un jeu pour l’ajouter ici.'),
  recents: p => listPage(p, 'Joués récemment', 'recent', 'Vos derniers jeux apparaîtront ici.'),

  jeu(page, id) {
    const g = GAME[id]; if (!g) { location.hash = '#/'; return; }
    store.set('recent', [id, ...store.get('recent').filter(x => x !== id)].slice(0, 12));
    page.innerHTML = `<div class="ghead"><a href="#/${App.from ?? 'jeux'}" class="ib" aria-label="Retour">${icon('back')}</a><h2>${g.name}</h2><button class="ib help" data-help="${id}" aria-label="Règles">?</button><button class="fav ${store.get('fav').includes(id) ? 'on' : ''}" data-fav="${id}" aria-label="Favori">${icon('star')}</button></div>
      <div class="game g-${id}" style="--g1:${g.c1};--g2:${g.c2}"><div class="panel"></div><div class="board"><div class="hist"></div><div class="stage"></div><div class="foot">Retour au joueur ${id === 'roulette' ? '97,3' : ['scarab', 'grimoire', 'samurai'].includes(id) ? '96' : '99'} % · <a href="#/equite">Équité vérifiable</a></div></div></div>`;
    bindFav(page);
    if (id === 'blackjack' || id === 'videopoker') page.insertAdjacentHTML('beforeend', `<a class="btn go livelink" href="#/${id === 'blackjack' ? 'table/blackjack' : 'direct'}">Jouer en direct à 4</a>`);
    if (id === 'roulette' || g.cat === 'cartes') page.insertAdjacentHTML('beforeend', `<a class="btn ghost sh-skinlink" href="#/style/${id === 'roulette' ? 'roulette' : 'cartes'}">${id === 'roulette' ? 'Changer le skin de la roulette' : 'Changer mes cartes'}</a>`);
    page.insertAdjacentHTML('beforeend', '<section class="box topwins"><h3>Plus gros gains sur ce jeu</h3><div></div></section>');
    api('feed', { mode: 'big', game: id }).then(({ rows }) => { const el = $('.topwins div', page); if (el) el.innerHTML = rows.map((r, i) => `<button class="lr" data-user="${r.uid}"><i>${i + 1}</i><b data-raw>${esc(r.user)}</b><small>${fx(r.mult)}</small><span class="w">+${money(r.payout - r.bet)}</span></button>`).join('') || '<p class="hint">Aucun gain pour le moment. À vous de jouer !</p>'; }).catch(() => {});
    App.ctx = makeContext(g, page);
    G[id](App.ctx);
  },

  classement(page) {
    let scope = 'global', by = 'fortune';
    const BY = { global: [['fortune', 'Fortune'], ['profit', 'Bénéfice'], ['wagered', 'Misé'], ['mult', 'Multiplicateur'], ['collection', 'Collection']], week: [['profit', 'Bénéfice'], ['wagered', 'Misé'], ['mult', 'Multiplicateur']] };
    BY.friends = BY.global;
    page.innerHTML = '<h2>Classement</h2><div class="seg"><button data-s="global" class="on">Top 100</button><button data-s="week">Hebdomadaire</button><button data-s="friends">Amis</button></div><div class="tabs"></div><div class="lb"></div>';
    const val = v => by === 'mult' ? fx(v) : (by === 'profit' && v > 0 ? '+' : '') + money(v);
    const load = async () => {
      try {
        const want = scope + by, r = await api('leaderboard', { scope, by });
        if (want !== scope + by) return;
        const row = u => `<button class="lr ${u.id === App.me.id ? 'me' : ''}" data-user="${u.id}"><span class="pos p${u.pos}">${u.pos}</span>${avatar(u)}<b>${esc(u.username)}</b><em class="${by === 'profit' && u.score < 0 ? 'l' : ''}">${val(u.score)}</em></button>`;
        const podium = [1, 0, 2].map(i => r.rows[i]).map((u, k) => u ? `<button class="pod n${[2, 1, 3][k]}" data-user="${u.id}">${avatar(u, k === 1 ? 72 : 56)}<b>${esc(u.username)}</b><small>${val(u.score)}</small><i>${[2, 1, 3][k]}</i></button>` : '<div></div>').join('');
        const left = r.weekEnds;
        $('.lb', page).innerHTML = `${scope === 'week' ? `<p class="hint center">Remise à zéro dans ${Math.floor(left / 86400)} j ${Math.floor(left % 86400 / 3600)} h</p>` : ''}
          ${r.rows.length ? `<div class="podium">${podium}</div>${r.rows.slice(3).map(row).join('')}` : '<p class="empty">Personne n’a encore joué cette semaine. Prenez la première place.</p>'}
          ${r.me ? `<div class="mine"><small>Votre position</small>${row(r.me)}</div>` : ''}`;
      } catch (e) { oops(e); }
    };
    const tabs = () => {
      $('.tabs', page).innerHTML = BY[scope].map(([k, t]) => `<button data-by="${k}" class="${k === by ? 'on' : ''}">${t}</button>`).join('');
      $$('[data-by]', page).forEach(b => b.onclick = () => { by = b.dataset.by; tabs(); load(); });
    };
    $$('[data-s]', page).forEach(b => b.onclick = () => { scope = b.dataset.s; by = BY[scope][0][0]; $$('[data-s]', page).forEach(x => x.classList.toggle('on', x === b)); tabs(); load(); });
    tabs(); load(); App.pageTimer = setInterval(() => { if (!document.hidden) load(); }, 15000);
  },

  bonus(page) {
    const draw = () => {
      const d = App.me.daily;
      page.innerHTML = `${refillBox()}<div class="bonus"><div class="bigflame ${d.streak ? 'lit' : ''}" style="--k:${1 + Math.min(d.streak, 30) / 60}">${icon('flame')}<b>${d.streak}</b></div>
        <h2>${d.streak ? `Série de ${d.streak} jour${d.streak > 1 ? 's' : ''}` : 'Allumez votre flamme'}</h2>
        <p class="hint">Revenez chaque jour : 50 Braises, puis 200 Braises tous les 7 jours et 1 000 Braises tous les 30. Un jour manqué éteint la flamme.</p>
        <div class="days">${d.days.map(x => `<div class="day ${x.done ? 'done' : ''} ${x.current ? 'cur' : ''}"><small>Jour ${x.day}</small>${icon(x.done ? 'check' : 'flame')}<b>${x.amount} \ue0b5</b></div>`).join('')}</div>
        <button class="btn go" data-claim ${d.claimed ? 'disabled' : ''}>${d.claimed ? `Prochaine récompense dans ${Math.floor(d.resetIn / 3600)} h ${Math.floor(d.resetIn % 3600 / 60)} min` : 'Récupérer ' + money(d.amount)}</button></div>`;
      bindRefill(page);
      $('[data-claim]', page).onclick = async e => {
        e.target.disabled = true;
        try { const r = await api('daily'); burst($('.bigflame', page), 70); Sound.win(); App.setMe(r.me); toast(`${icon('gift')} +${money(r.amount)} ajoutés à votre solde`, 'ok'); draw(); }
        catch (err) { oops(err); }
      };
    };
    draw(); api('me').then(r => { if (r.me && page.isConnected) { App.setMe(r.me); draw(); } }).catch(() => {});
  },

  messages(page, id) {
    page.innerHTML = `<div class="chat ${id ? 'open' : ''}"><div class="convs"><h2>Messages</h2>
        ${window.Notification && Notification.permission === 'default' ? '<button class="btn ghost" data-notif>Activer les notifications</button>' : ''}
        <label class="search">${icon('search')}<input placeholder="Trouver un joueur" type="search" maxlength="16"></label><div class="list"></div></div>
      <div class="thread">${id ? '<div class="thead"></div><div class="msgs"></div><form><input maxlength="500" placeholder="Votre message" autocomplete="off" aria-label="Message"><button class="btn go" aria-label="Envoyer">' + icon('send') + '</button></form>' : '<p class="empty">Choisissez une conversation</p>'}</div></div>`;
    const notif = $('[data-notif]', page);
    if (notif) notif.onclick = async () => { await Notification.requestPermission(); notif.remove(); };
    const search = $('.convs input', page);
    const item = (u, sub, n) => `<a class="conv ${u.id === +id ? 'on' : ''}" href="#/messages/${u.id}">${avatar(u, 42)}<div><b data-raw>${esc(u.username)}</b><small>${esc(sub)}</small></div>${n ? `<em>${n}</em>` : ''}</a>`;
    let seq = 0;
    const list = async () => {
      const q = search.value.trim(), mine = ++seq;
      try {
        const r = q ? await api('users', { q }) : await api('conversations');
        if (mine !== seq) return;
        $('.list', page).innerHTML = q ? r.users.map(u => item(u, u.online ? 'En ligne' : 'Hors ligne')).join('') || '<p class="empty">Aucun joueur</p>'
          : r.list.map(u => item(u, (u.mine ? 'Vous : ' : '') + u.last.slice(0, 40), u.unread)).join('') || '<p class="empty">Aucune conversation. Cherchez un joueur ci-dessus.</p>';
      } catch (e) { oops(e); }
    };
    search.oninput = list; list(); App.refreshList = list;
    App.refreshThread = null;
    if (!id) return;
    let sig = '';
    const thread = async () => {
      try {
        const r = await api('thread', { with: +id });
        if (!page.isConnected) return;
        const next = r.messages.length + ':' + r.messages.at(-1)?.id + r.messages.filter(m => m.read).length + r.messages.map(m => m.state).join();
        $('.thead', page).innerHTML = `<a href="#/messages" class="ib back" aria-label="Retour">${icon('back')}</a><button class="lnk" data-user="${r.peer.id}">${avatar(r.peer)}<span><b>${esc(r.peer.username)}</b><small>${r.peer.online ? 'En ligne' : 'Hors ligne'}</small></span></button>`;
        if (next === sig) return; sig = next;
        const box = $('.msgs', page);
        box.innerHTML = r.messages.map((m, i) => `<div class="bubble ${m.mine ? 'mine' : ''} ${m.kind ? 'sys' : ''}">${m.kind ? esc(m.body) : `<i data-raw>${esc(m.body)}</i>`}${m.kind === 'request' ? (m.state === 'pending' ? (m.mine ? '<span>En attente</span>' : `<span><button class="btn go" data-ans="${m.ref}" data-yes="1">Envoyer</button><button class="btn" data-ans="${m.ref}">Refuser</button></span>`) : `<span>${m.state === 'paid' ? 'Payée' : 'Refusée'}</span>`) : ''}${m.kind === 'trade' ? `<span><a class="btn" href="#/echanges">Voir l’échange</a></span>` : ''}${m.kind === 'duel' ? `<span><a class="btn" href="#/duel/${m.ref}">Voir le duel</a></span>` : ''}<small>${new Date(m.at * 1000).toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}${m.mine && i === r.messages.length - 1 ? (m.read ? ' · Lu' : ' · Envoyé') : ''}</small></div>`).join('') || '<p class="empty">Dites bonjour</p>';
        box.scrollTop = box.scrollHeight;
      } catch (e) { oops(e); }
    };
    App.refreshThread = fresh => { thread(); if (fresh) { Sound.tone(660, .08); list(); } };
    thread();
    $('.msgs', page).onclick = async e => {
      const b = e.target.closest('[data-ans]'); if (!b) return; b.disabled = true;
      try { const r = await api('answer', { id: +b.dataset.ans, yes: !!b.dataset.yes }); App.setMe(r.me); } catch (err) { oops(err); }
      thread();
    };
    const f = $('form', page), input = $('input', f);
    f.onsubmit = async e => {
      e.preventDefault(); const body = input.value.trim(); if (!body) return; input.value = '';
      try { await api('send', { to: +id, body }); Sound.click(); await thread(); list(); } catch (err) { input.value = body; oops(err); }
    };
  },

  profil(page) {
    const draw = () => {
      const u = App.me, l = level(u.wagered), sel = { icon: u.icon, color: u.color };
      page.innerHTML = `<div class="pcard">${avatar(u, 96)}<h2>${esc(u.username)}</h2>
          <div class="lvl"><b>${l.name}</b><span class="bar"><i style="width:${l.pct}%"></i></span><small>${l.next ? `${money(l.rest)} à miser avant ${l.next}` : 'Niveau maximal'}</small></div></div>
        ${statGrid(u)}
        <section class="box"><h3>Langue du jeu</h3>${langPicker()}</section>
        <section class="box"><h3>Personnaliser</h3><a class="btn go" href="#/style">Roulette, cartes et thème</a></section>
        <section class="box"><h3>Photo de profil</h3><label class="btn ghost">Choisir une photo<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden></label>${u.photo ? '<button class="btn" data-rotate>Tourner la photo</button>' : ''}</section>
        <section class="box"><h3>Ou une icône</h3>${avatarPicker(sel)}<button class="btn" data-save>Utiliser cette icône</button></section>
        <section class="box lookbox"><h3>Mon personnage</h3><a class="btn go" href="#/personnage">${u.myLook ? 'Modifier mon personnage' : 'Créer mon personnage'}</a></section>
        <section class="box"><h3>Mot de passe</h3><form><label class="f">Actuel<input type="password" name="old" required autocomplete="current-password"></label><label class="f">Nouveau<input type="password" name="new" required minlength="6" autocomplete="new-password"></label><button class="btn">Modifier</button></form></section>
        ${codeBox()}
        <div class="row links"><a class="btn ghost" href="#/invite">Inviter des amis</a><a class="btn ghost" href="#/bloques">Joueurs bloqués</a><a class="btn ghost" href="#/badges">Mes badges</a><a class="btn ghost" href="#/amis">Mes amis</a><a class="btn ghost" href="#/bonus">Bonus</a><a class="btn ghost" href="#/stats">Mes paris</a><a class="btn ghost" href="#/equite">Équité</a><a class="btn ghost" href="#/infos">À propos</a></div>
        ${installed() ? '' : '<button class="btn links" data-install>Installer sur mon téléphone</button>'}
        <button class="btn ghost" data-out>Se déconnecter</button>`;
      $('[data-install]', page)?.addEventListener('click', install);
      const box = $('.picker', page).closest('.box');
      bindLang(page, l => api('lang', { lang: l }).catch(() => {})); bindPicker(box, sel);
      const saved = r => { App.setMe(r.me); toast('Profil mis à jour', 'ok'); draw(); };
      $('[type=file]', page).onchange = async e => {
        const f = e.target.files[0]; if (!f) return; const fd = new FormData(); fd.append('photo', await upright(f), 'photo.jpg');
        try { saved(await api('avatar', fd)); } catch (err) { oops(err); }
      };
      const turn = $('[data-rotate]', page);
      if (turn) turn.onclick = async () => { turn.disabled = true; try { saved(await api('avatar', { rotate: true })); } catch (err) { oops(err); turn.disabled = false; } };
      $('[data-save]', page).onclick = async () => { try { saved(await api('avatar', sel)); } catch (err) { oops(err); } };
      $('form', page).onsubmit = async e => { e.preventDefault(); const f = e.target; try { await api('password', { old: f.old.value, new: f.elements.new.value }); f.reset(); toast('Mot de passe modifié', 'ok'); } catch (err) { oops(err); } };
      $('[data-out]', page).onclick = async () => { await api('logout').catch(() => {}); try { sessionStorage.removeItem('braise.code'); } catch { /* sans stockage */ } App.me = null; location.hash = ''; authScreen(); };
    };
    draw(); api('me').then(r => { if (r.me && page.isConnected) { App.setMe(r.me); draw(); } }).catch(() => {});
  },

  stats(page) {
    page.innerHTML = '<h2>Mes paris</h2><div class="sg"></div><h3>Mes paris des 8 derniers jours</h3><section class="feed"></section>';
    api('me').then(r => { App.setMe(r.me); if (page.isConnected) $('.sg', page).innerHTML = statGrid(r.me) + `<p class="hint">Bilan des jeux : <b class="${r.me.won >= r.me.wagered ? 'w' : 'l'}">${money(r.me.won - r.me.wagered)}</b></p>`; }).catch(oops);
    feed($('.feed', page), 'mine');
  },

  equite(page) {
    page.innerHTML = `<h2>Équité vérifiable</h2><div class="box"><p>Chaque tirage est calculé par <code>HMAC-SHA256(graine serveur, graine client:numéro:position)</code>. L’empreinte de la graine serveur est affichée avant de jouer. En changeant de graine, l’ancienne est révélée et vous pouvez vérifier qu’elle correspond à l’empreinte.</p>
      <label class="f">Empreinte de la graine serveur active<input readonly data-h></label><label class="f">Tirages avec cette graine<input readonly data-n></label>
      <label class="f">Graine client<input data-c maxlength="32"></label><button class="btn" data-rot>Changer de graine et révéler l’ancienne</button><div data-old></div></div>`;
    const paint = r => { $('[data-h]', page).value = r.hash; $('[data-n]', page).value = r.nonce; $('[data-c]', page).value = r.client; };
    api('seeds').then(paint).catch(oops);
    $('[data-rot]', page).onclick = async () => {
      try { const r = await api('seeds', { rotate: true, client: $('[data-c]', page).value }); paint(r); $('[data-old]', page).innerHTML = `<label class="f">Ancienne graine serveur<input readonly value="${esc(r.revealed)}"></label>`; }
      catch (e) { oops(e); }
    };
  },

  infos(page) {
    page.innerHTML = `<h2>Ceci est un jeu fictif</h2><div class="box"><p>Braise est un jeu de divertissement. On y joue en <b>Braises</b> : elles ne s’achètent pas, ne se retirent pas et ne valent rien hors du jeu.</p>
      <p>Aux jeux d’argent réels, la maison a toujours l’avantage : plus on joue, plus on perd en moyenne. Une série gagnante ici ne dit rien sur ce qui se passerait ailleurs.</p>
      <p>Si le jeu d’argent devient un problème pour vous ou un proche : <b>Joueurs Info Service, 09 74 75 13 13</b> (appel non surtaxé), ou joueurs-info-service.fr.</p></div>
      <div class="box"><h3>Comment ça marche</h3><p>Solde de départ : 100 Braises. Mise de 0,10 à 10 000 Braises. Gain par pari plafonné à 1 000 000 Braises. Bonus quotidien de 50 Braises, 200 Braises tous les 7 jours d’affilée et 1 000 Braises tous les 30. Cadeau de 200 Braises tous les deux jours, à partir du surlendemain de l’inscription. Trois missions par jour. Quand vous n’avez plus rien, une recharge de 10 Braises est possible une fois par heure. Le classement hebdomadaire repart à zéro chaque lundi.</p><p>Tournoi tous les 3 jours, avec un objectif tiré au sort entre 500 et 5 000 Braises. Touchez Participer : votre compteur part de 0, et le premier à atteindre l’objectif remporte la même somme.</p></div>`;
  }
};
function listPage(page, title, key, empty) {
  const paint = () => { const l = store.get(key).map(id => GAME[id]).filter(Boolean); $('.games', page).innerHTML = l.map(card).join('') || `<p class="empty">${empty}</p>`; };
  page.innerHTML = `<h2>${title}</h2><div class="games"></div>`; bindFav(page, key === 'fav' ? paint : null); paint();
}

/* ---------------- Démarrage ---------------- */
(async () => {
  splash();
  try {
    const r = await api('me'); App.config = r.config;
    r.me ? start(r.me) : authScreen();
  } catch (e) { $('#app').hidden = false; $('#app').innerHTML = `<p class="empty">${esc(e.message)}. Vérifiez que PHP est lancé, puis rechargez la page.</p>`; }
})();
