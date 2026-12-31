'use strict';
/* Missions, badges, amis, échanges d'objets et règles des jeux. */

/* ---------- Missions du jour ---------- */
async function missionsCard(el) {
  if (!el) return;
  const paint = list => {
    el.innerHTML = `<h3>Missions du jour</h3>${list.map(m => `<div class="mission"><div><b>${m.label}</b><span class="bar"><i style="width:${m.progress / m.goal * 100}%"></i></span><small>${m.progress} / ${m.goal}</small></div>
      <button class="btn ${!m.claimed && m.progress >= m.goal ? 'go' : ''}" data-mission="${m.key}" ${m.claimed || m.progress < m.goal ? 'disabled' : ''}>${m.claimed ? 'Fait' : '+' + money(m.reward)}</button></div>`).join('')}
      <p class="hint">Seules les mises d’au moins 1 Braise comptent. Nouvelles missions chaque jour.</p>`;
  };
  el.onclick = async e => {
    const b = e.target.closest('[data-mission]'); if (!b) return; b.disabled = true;
    try { const r = await api('mission', { key: b.dataset.mission }); burst(b, 50); Sound.win(); App.setMe(r.me); toast(`+${money(r.reward)} ajoutés à votre solde`, 'ok'); paint(r.missions); }
    catch (err) { oops(err); b.disabled = false; }
  };
  try { const r = await api('missions'); if (el.isConnected) paint(r.missions); } catch { /* au prochain affichage */ }
}

/* ---------- Badges ---------- */
const BADGES = {
  debut: ['Premier pari', 'Jouer une partie', 'dice', '#38b6ff'], habitue: ['Habitué', '100 parties', 'cards', '#3ec46d'], acharne: ['Acharné', '1 000 parties', 'bolt', '#ff7a1a'],
  x10: ['Gros coup', 'Gagner 10 fois la mise', 'rocket', '#b86bff'], x100: ['Jackpot', 'Gagner 100 fois la mise', 'star', '#ffc531'],
  flamme7: ['Semaine de feu', '7 jours d’affilée', 'flame', '#ff5a2a'], flamme30: ['Flamme éternelle', '30 jours d’affilée', 'flame', '#ffc531'],
  eleveur: ['Éleveur', '10 créatures différentes', 'clover', '#3ec46d'], album: ['Album complet', 'Les 48 créatures', 'gem', '#ff3d8b'],
  lame: ['Pièce rare', 'Un couteau ou des gants', 'shield', '#ffc531'], riche: ['Fortune', '10 000 Braises en poche', 'coin', '#e0b84a'], millionnaire: ['Millionnaire', '1 000 000 Braises en poche', 'crown', '#ffd45c'],
  duel: ['Requin', 'Gagner une main de poker en direct', 'cards', '#d7263d'], tirage: ['Chanceux', 'Gagner au grand tirage', 'target', '#14b8a6'],
  ami: ['Sociable', 'Ajouter 3 amis', 'user', '#4059ad'], luxe: ['Grand luxe', 'Acheter un objet prestige', 'crown', '#c8862f']
};
const badgeList = (have, all) => Object.entries(BADGES).filter(([k]) => all || have.includes(k)).map(([k, [n, d, i, c]]) =>
  `<div class="badge ${have.includes(k) ? 'got' : ''}" style="--c:${c}">${icon(i)}<b>${n}</b><small>${d}</small></div>`).join('');

/* ---------- Règles des jeux ---------- */
const HELP = {
  dice: ['Choisissez un seuil et parier au-dessus ou en dessous. Un nombre de 0 à 100 est tiré. Plus la chance est faible, plus le multiplicateur est élevé.', 'Choose a target and bet over or under it. A number from 0 to 100 is rolled. The lower your chance, the higher the multiplier.'],
  limbo: ['Choisissez un multiplicateur cible. Si le résultat l’atteint ou le dépasse, vous gagnez la mise multipliée par la cible.', 'Pick a target multiplier. If the result reaches it, you win your bet times the target.'],
  crash: ['Le multiplicateur monte tant que la fusée vole. Encaissez avant qu’elle explose, sinon la mise est perdue.', 'The multiplier climbs while the rocket flies. Cash out before it crashes or you lose your bet.'],
  mines: ['Ouvrez des cases sans toucher de mine. Chaque diamant augmente le gain. Encaissez quand vous voulez.', 'Open tiles without hitting a mine. Each gem raises your win. Cash out whenever you like.'],
  plinko: ['La bille tombe à travers les clous et s’arrête dans une case qui porte un multiplicateur. Le risque élevé paie plus sur les bords.', 'The ball drops through the pegs into a slot with a multiplier. High risk pays more at the edges.'],
  keno: ['Choisissez 1 à 10 numéros parmi 40. Dix sont tirés. Le gain dépend du nombre de bons numéros.', 'Pick 1 to 10 numbers out of 40. Ten are drawn. Your win depends on how many match.'],
  blackjack: ['Approchez 21 sans dépasser et battez le croupier. Blackjack payé 3 pour 2. Vous pouvez doubler ou séparer une paire.', 'Get closer to 21 than the dealer without going over. Blackjack pays 3 to 2. You may double or split a pair.'],
  roulette: ['Posez vos jetons puis lancez la bille. Numéro plein payé 36 fois, douzaine et colonne 3 fois, couleur et pair ou impair 2 fois.', 'Place your chips and spin. A single number pays 36×, dozens and columns 3×, colour and even or odd 2×.'],
  baccarat: ['Pariez sur Joueur, Banque ou Égalité. La main la plus proche de 9 l’emporte.', 'Bet on Player, Banker or Tie. The hand closest to 9 wins.'],
  hilo: ['Devinez si la prochaine carte sera plus haute ou plus basse. Chaque bonne réponse augmente le gain. L’as est la plus petite carte.', 'Guess whether the next card is higher or lower. Each right call raises your win. Aces are low.'],
  videopoker: ['Cinq cartes, un seul échange. Gardez les bonnes et changez les autres. Il faut au moins une paire de valets pour gagner.', 'Five cards and one swap. Hold the good ones and replace the rest. You need at least a pair of jacks to win.'],
  wheel: ['Tournez la roue : le multiplicateur sous le repère s’applique à la mise. Plus le risque est élevé, plus les gains sont rares et gros.', 'Spin the wheel: the multiplier under the marker applies to your bet. Higher risk means rarer, bigger wins.'],
  tower: ['Montez étage par étage en choisissant une case sûre. Encaissez avant de tomber sur un piège.', 'Climb floor by floor by picking a safe tile. Cash out before you hit a trap.'],
  diamonds: ['Cinq gemmes sont tirées. Plus elles sont identiques, plus le gain est élevé.', 'Five gems are drawn. The more that match, the bigger the win.'],
  chicken: ['Faites traverser la poule voie après voie. Chaque voie augmente le gain ; une voiture fait tout perdre.', 'Walk the chicken across lane by lane. Each lane raises your win; a car loses it all.'],
  pump: ['Gonflez le ballon pour augmenter le gain et encaissez avant qu’il éclate.', 'Pump the balloon to grow your win and cash out before it pops.'],
  flip: ['Pile ou face. Chaque bonne réponse double à peu près le gain. Encaissez quand vous voulez.', 'Heads or tails. Each right call roughly doubles your win. Cash out any time.'],
  rps: ['Pierre, feuille, ciseaux contre la maison. Une victoire double le gain, une égalité ne change rien, une défaite fait tout perdre.', 'Rock, paper, scissors against the house. A win doubles, a tie changes nothing, a loss ends it.'],
  snakes: ['Lancez deux dés pour avancer. Certaines sommes tombent sur un serpent et font perdre. Encaissez à temps.', 'Roll two dice to move. Some totals land on a snake and you lose. Cash out in time.'],
  darts: ['La fléchette touche une zone de la cible qui porte un multiplicateur. La difficulté change les valeurs.', 'The dart hits a ring with a multiplier. Difficulty changes the values.'],
  slide: ['Choisissez un multiplicateur cible : vous gagnez si la glissière s’arrête à cette valeur ou plus haut.', 'Pick a target multiplier: you win if the slide stops at or above it.'],
  drill: ['Choisissez un objectif : vous gagnez si la foreuse l’atteint.', 'Pick a goal: you win if the drill reaches it.'],
  moles: ['Des taupes se cachent sur 7 trous. Touchez un trou occupé pour avancer. Un trou vide fait tout perdre.', 'Moles hide in 7 holes. Tap an occupied one to move on. An empty hole loses it all.'],
  bars: ['Choisissez 1 à 5 barres. Le gain est la moyenne de leurs multiplicateurs.', 'Pick 1 to 5 bars. You win the average of their multipliers.'],
  tarot: ['Trois cartes sont tirées et leurs multiplicateurs se multiplient entre eux.', 'Three cards are drawn and their multipliers multiply together.'],
  cases: ['Une caisse défile et s’arrête sur un multiplicateur. La difficulté change les valeurs.', 'A case strip spins and stops on a multiplier. Difficulty changes the values.'],
  packs: ['Un paquet contient cinq cartes dont les valeurs s’additionnent.', 'A pack holds five cards whose values add up.'],
  primedice: ['Choisissez une plage de nombres et pariez que le tirage tombera dedans ou dehors.', 'Choose a range and bet the roll lands inside or outside it.'],
  scarab: ['Machine à 5 rouleaux et 10 lignes. Trois symboles identiques ou plus, en partant de la gauche, paient. Le joker remplace les autres.', 'Five reels, ten lines. Three or more matching symbols from the left pay. The wild replaces any symbol.']
};
HELP.grimoire = HELP.samurai = HELP.scarab;
HELP.dice[0] = 'Choisissez un seuil et pariez au-dessus ou en dessous. Un nombre de 0 à 100 est tiré. Plus la chance est faible, plus le multiplicateur est élevé.';
document.addEventListener('click', e => {
  const b = e.target.closest('[data-help]'); if (!b) return;
  const g = GAME[b.dataset.help];
  modal(`<h3>${g.name}</h3><p data-raw>${HELP[g.id][LANG === 'en' ? 1 : 0]}</p>`);
});

/* ---------- Pages ---------- */
Object.assign(PAGES, {
  badges(page) {
    page.innerHTML = '<div class="ghead"><a href="#/profil" class="ib" aria-label="Retour">' + icon('back') + '</a><h2>Mes badges</h2></div><div class="badges"></div>';
    api('badges').then(r => { if (page.isConnected) $('.badges', page).innerHTML = badgeList(r.badges, true); }).catch(oops);
  },

  amis(page) {
    page.innerHTML = `${head('Mes amis', 'Ajoutez des joueurs pour les retrouver ici et les comparer dans le classement.')}<div class="box"><div class="who"></div><button class="btn go" data-add>Ajouter en ami</button></div><div class="flist"></div>`;
    let peer = null; playerSearch($('.who', page), u => peer = u);
    const load = async () => {
      try {
        const r = await api('friends'); if (!page.isConnected) return;
        $('.flist', page).innerHTML = r.friends.map(u => `<button class="lr" data-user="${u.id}">${avatar(u)}<b>${esc(u.username)}<small>${u.online ? 'En ligne' : 'Hors ligne'}</small></b></button>`).join('') || '<p class="hint center">Aucun ami pour le moment.</p>';
      } catch (e) { oops(e); }
    };
    $('[data-add]', page).onclick = async () => {
      if (!peer) return toast('Choisissez d’abord un joueur', 'err');
      try { await api('friend', { id: peer.id, add: true }); Sound.win(); toast('Ami ajouté', 'ok'); load(); } catch (e) { oops(e); }
    };
    App.refreshFriends = load; load();
  },

  echanges(page, to) {
    page.innerHTML = `${head('Échanges', 'Offrez un objet ou proposez un échange : créatures, armes et skins. Il faut avoir joué 20 parties.')}<div class="box"><div class="who"></div><div class="pickers"></div></div><h3>Propositions</h3><div class="tlist"></div>`;
    let peer = null, give = null, want = null;
    const option = (it, side) => `<button type="button" class="pickit" data-side="${side}" data-kind="${it.kind}" data-ref="${it.ref}">${thing(it)}</button>`;
    const tradable = r => r.items.filter(i => ['creature', 'weapon', 'skin'].includes(i.kind));
    const pickers = async () => {
      const box = $('.pickers', page); give = want = null;
      if (!peer) { box.innerHTML = ''; return; }
      const who = peer.id;
      try {
        const [mine, theirs] = await Promise.all([api('inventory'), api('inventory', { id: who })]);
        if (!page.isConnected || peer?.id !== who) return;
        box.innerHTML = `<h4>Ce que je donne</h4><div class="picks">${tradable(mine).map(i => option(i, 'give')).join('') || '<p class="hint">Vous n’avez encore aucun objet à échanger.</p>'}</div>
          <h4>Ce que je demande (facultatif)</h4><div class="picks">${tradable(theirs).map(i => option(i, 'want')).join('') || '<p class="hint">Ce joueur n’a aucun objet.</p>'}</div>
          <button class="btn go" data-send disabled>Offrir en cadeau</button>`;
      } catch (e) { oops(e); }
    };
    playerSearch($('.who', page), u => { peer = u; pickers(); }, +to || 0);
    const load = async () => {
      try {
        const r = await api('trades'); if (!page.isConnected) return;
        const state = { pending: 'En attente', done: 'Accepté', refused: 'Refusé', cancelled: 'Annulé' };
        $('.tlist', page).innerHTML = r.trades.map(t => `<div class="box trade"><div class="lr">${avatar(t.peer)}<b>${esc(t.peer.username)}<small>${t.mine ? 'Ma proposition' : 'Me propose'}</small></b><em>${state[t.status]}</em></div>
          <div class="swap">${thing(t.give)}${t.want ? `<span>contre</span>${thing(t.want)}` : '<span>cadeau</span>'}</div>
          ${t.status === 'pending' ? (t.mine ? `<button class="btn" data-trade="${t.id}">Annuler</button>` : `<div class="row"><button class="btn go" data-trade="${t.id}" data-yes="1">Accepter</button><button class="btn" data-trade="${t.id}">Refuser</button></div>`) : ''}</div>`).join('') || '<p class="hint center">Aucune proposition.</p>';
      } catch (e) { oops(e); }
    };
    page.addEventListener('click', async e => {
      const p = e.target.closest('.pickit');
      if (p) {
        const side = p.dataset.side, cur = side === 'give' ? give : want, same = cur?.el === p;
        cur?.el.classList.remove('on'); const v = same ? null : { kind: p.dataset.kind, ref: p.dataset.ref, el: p };
        v?.el.classList.add('on'); side === 'give' ? give = v : want = v; Sound.click();
        const b = $('[data-send]', page); b.disabled = !give; b.textContent = want ? 'Proposer l’échange' : 'Offrir en cadeau';
        return;
      }
      const send = e.target.closest('[data-send]');
      if (send) {
        send.disabled = true;
        const strip = v => v && { kind: v.kind, ref: v.ref };
        try { await api('trade_new', { to: peer.id, give: strip(give), want: strip(want) }); Sound.win(); toast('Proposition envoyée', 'ok'); pickers(); load(); }
        catch (err) { oops(err); send.disabled = false; }
        return;
      }
      const t = e.target.closest('[data-trade]');
      if (t) {
        t.disabled = true;
        try { await api('trade_answer', { id: +t.dataset.trade, yes: !!t.dataset.yes }); Sound.click(); } catch (err) { oops(err); }
        load(); pickers();
      }
    });
    load(); every(8000, load);
  }
});

/* ---------- Traductions ---------- */
Object.assign(EN, {
  'Missions du jour': 'Daily missions', 'Jouer 10 parties': 'Play 10 games', 'Essayer 3 jeux différents': 'Try 3 different games', 'Gagner 3 parties': 'Win 3 games', 'Fait': 'Done',
  'Seules les mises d’au moins 1 Braise comptent. Nouvelles missions chaque jour.': 'Only bets of at least 1 Braise count. New missions every day.', 'Mission pas encore terminée': 'Mission not finished yet',
  'Mes badges': 'My badges', 'Premier pari': 'First bet', 'Jouer une partie': 'Play one game', 'Habitué': 'Regular', '100 parties': '100 games', 'Acharné': 'Relentless', '1 000 parties': '1,000 games', 'Gros coup': 'Big hit', 'Gagner 10 fois la mise': 'Win 10× your bet', 'Jackpot': 'Jackpot', 'Gagner 100 fois la mise': 'Win 100× your bet',
  'Semaine de feu': 'Week on fire', '7 jours d’affilée': '7 days in a row', 'Flamme éternelle': 'Eternal flame', '30 jours d’affilée': '30 days in a row', 'Éleveur': 'Breeder', '10 créatures différentes': '10 different creatures', 'Album complet': 'Full album', 'Les 48 créatures': 'All 48 creatures', 'Pièce rare': 'Rare piece', 'Un couteau ou des gants': 'A knife or gloves',
  '10 000 Braises en poche': '10,000 Braises in pocket', 'Millionnaire': 'Millionaire', '1 000 000 Braises en poche': '1,000,000 Braises in pocket', 'Duelliste': 'Duelist', 'Gagner un duel': 'Win a duel', 'Chanceux': 'Lucky', 'Gagner au grand tirage': 'Win the big draw', 'Sociable': 'Sociable', 'Ajouter 3 amis': 'Add 3 friends', 'Grand luxe': 'High life', 'Acheter un objet prestige': 'Buy a prestige item',
  'Retrouvez vos joueurs': 'Find your players', 'Offrir ou troquer': 'Gift or swap', 'Mes amis': 'My friends', 'Amis': 'Friends', 'Ajoutez des joueurs pour les retrouver ici et les comparer dans le classement.': 'Add players to find them here and compare them in the ranking.', 'Ajouter en ami': 'Add friend', 'Retirer des amis': 'Remove friend', 'Ami ajouté': 'Friend added', 'Aucun ami pour le moment.': 'No friends yet.', '100 amis au maximum': '100 friends at most',
  'Échanges': 'Trades', 'Offrez un objet ou proposez un échange : créatures, armes et skins. Il faut avoir joué 20 parties.': 'Give an item or offer a swap: creatures, weapons and skins. You need 20 games played.', 'Propositions': 'Offers', 'Ce que je donne': 'What I give', 'Ce que je demande (facultatif)': 'What I ask for (optional)', 'Vous n’avez encore aucun objet à échanger.': 'You have nothing to trade yet.', 'Ce joueur n’a aucun objet.': 'This player has no item.', 'Offrir en cadeau': 'Send as a gift', 'Proposer l’échange': 'Offer the swap', 'Proposer un échange': 'Offer a trade', 'Proposition envoyée': 'Offer sent', 'Aucune proposition.': 'No offer.', 'Ma proposition': 'My offer', 'Me propose': 'Offers me', 'Accepté': 'Accepted', 'Refusé': 'Declined', 'Annulé': 'Cancelled', 'Annuler': 'Cancel', 'Accepter': 'Accept', 'cadeau': 'gift', 'Voir l’échange': 'View trade',
  'Vous offre un objet': 'Is giving you an item', 'Vous propose un échange': 'Offers you a trade', 'A accepté votre échange': 'Accepted your trade', 'A refusé votre échange': 'Declined your trade',
  'Jouez au moins 20 parties avant de faire un échange': 'Play at least 20 games before trading', 'Cet objet ne peut pas être échangé': 'This item cannot be traded', 'Vous n’avez plus cet objet': 'You no longer have this item', 'Ce joueur n’a plus cet objet': 'This player no longer has this item', 'Cinq propositions en attente au maximum': 'Five pending offers at most', 'Proposition déjà traitée': 'Offer already handled', 'Un des objets n’est plus disponible': 'One of the items is no longer available',
  'Règles': 'Rules', 'Pour commencer': 'To get started', 'Mes favoris': 'My favourites', 'Joués récemment': 'Recently played', 'Tous les jeux': 'All games', 'Aucun favori : touchez l’étoile d’un jeu.': 'No favourite yet: tap the star on a game.', 'Aucun jeu récent.': 'No recent game.',
  'Allumette': 'Match', 'Revenez chaque jour : 50 Braises, puis 200 Braises tous les 7 jours et 1 000 Braises tous les 30. Un jour manqué éteint la flamme.': 'Come back every day: 50 Braises, then 200 Braises every 7 days and 1,000 Braises every 30. Miss a day and the flame goes out.',
  'Solde de départ : 100 Braises. Mise de 0,10 à 10 000 Braises. Gain par pari plafonné à 1 000 000 Braises. Bonus quotidien de 50 Braises, 200 Braises tous les 7 jours d’affilée et 1 000 Braises tous les 30. Cadeau de 200 Braises tous les deux jours, à partir du surlendemain de l’inscription. Trois missions par jour. Quand vous n’avez plus rien, une recharge de 10 Braises est possible une fois par heure. Le classement hebdomadaire repart à zéro chaque lundi.':
    'Starting balance: 100 Braises. Bets from 0.10 to 10,000 Braises. Wins capped at 1,000,000 Braises per bet. Daily bonus of 50 Braises, 200 Braises every 7 days in a row and 1,000 Braises every 30. A 200-Braise gift every two days, starting two days after sign-up. Three missions a day. When you have nothing left, a 10-Braise refill is available once per hour. The weekly ranking resets every Monday.'
});

/* ---------- But du jeu, avant la création du compte ---------- */
function introScreen(done) {
  const app = $('#app'); app.hidden = false;
  app.innerHTML = `<div class="auth intro">${brand(true)}<h2>Le but du jeu</h2>
    <p>Gagnez le plus de Braises possible et collectionnez des objets rares.</p>
    <ul><li>${obj('pile')}<span><b>Faites fortune</b>Vous démarrez avec 100 Braises. Jouez, réclamez vos bonus et grimpez au classement mondial.</span></li>
    <li>${obj('diamant')}<span><b>Collectionnez</b>Créatures, armes, skins de cartes et objets de prestige, à garder ou à échanger.</span></li>
    <li>${icon('trophy')}<span><b>Remportez les tournois</b>Soyez le premier à atteindre l’objectif pour empocher la somme.</span></li></ul>
    <p class="hint">Les Braises sont la monnaie du jeu : rien à payer, rien à gagner en vrai.</p>${langPicker()}
    <button class="btn go" data-intro="register">Créer mon compte</button><button class="btn ghost" data-intro="login">J’ai déjà un compte</button></div>`;
  bindLang(app);
  $$('[data-intro]', app).forEach(b => b.onclick = () => done(b.dataset.intro));
}

/* ---------- Tournoi ---------- */
const tourKey = () => `braise.tour.${App.me.id}`;
async function tourPopup(fresh) {
  try {
    const t = fresh || (await api('tournament')).tour;
    if (!App.me || (!fresh && !$('#modal').hidden)) return false;
    App.tour = t; paintTour();
    const won = t.winner?.id === App.me.id;
    const state = t.winner
      ? `<div class="lr">${avatar(t.winner)}<b>${esc(t.winner.username)}<small>${won ? 'Vous gagnez !' : 'a remporté ce tournoi'}</small></b><em>${money(t.goal)}</em></div><p class="hint">Prochain tournoi dans ${tourLeft(t.in)}.</p>`
      : `<p>Soyez le premier à gagner <b>${money(t.goal)}</b> aux jeux : la somme est pour vous.</p>
        ${t.joined ? `<div class="mission"><div><b>Votre compteur</b><span class="bar"><i style="width:${Math.max(0, Math.min(100, t.mine / t.goal * 100))}%"></i></span><small>${money(t.mine)} / ${money(t.goal)}</small></div></div>`
          : '<p class="tr-how">Votre compteur part de 0 quand vous participez. Il monte avec vos gains et baisse avec vos pertes.</p><button class="btn go" data-join>Participer au tournoi</button>'}
        ${t.top.map((u, i) => `<div class="lr"><span class="pos p${i + 1}">${i + 1}</span>${avatar(u)}<b>${esc(u.username)}</b><em>${money(u.score)}</em></div>`).join('')}
        <p class="hint">Participants : ${t.players}</p><p class="hint">Fin dans ${tourLeft(t.in)}. Un tournoi tous les ${t.every} jours.</p>`;
    const m = modal(`<div class="pcard tour">${icon('trophy', 'cup')}<h3>Tournoi ${money(t.goal)}</h3>${state}<button class="btn ${t.joined || t.winner ? 'go' : 'ghost'}" data-shut>${t.joined || t.winner ? 'Fermer' : 'Plus tard'}</button></div>`);
    $('[data-shut]', m).onclick = closeModal;
    const j = $('[data-join]', m);
    if (j) j.onclick = async () => { j.disabled = true; try { const r = await api('tour_join'); Sound.win(); await tourPopup(r.tour); burst($('#modal .cup'), 50); } catch (e) { oops(e); j.disabled = false; } };
    if (won) { Sound.win(); burst($('.cup', m), 70); }
    return true;
  } catch { return false; }
}
/* Compteur du tournoi, visible en haut des jeux tant qu'on participe. */
const TOUR_PAGES = ['', 'jeux', 'jeu', 'direct', 'table', 'course', 'braquage', 'grattage'];
function tourBar(name, view) { if (TOUR_PAGES.includes(name)) { view.append(h('<button class="tr-bar" data-tour hidden></button>')); paintTour(); } }
function paintTour() {
  const t = App.tour, el = $('.tr-bar'), home = $('[data-tour] small.tr-home'); if (!t) return;
  if (home) home.textContent = t.over ? 'Terminé' : t.joined ? 'Vous participez' : 'Participer';
  if (!el) return; el.hidden = !t.joined || t.over; if (el.hidden) return;
  if (!el.firstChild) el.innerHTML = `${icon('trophy')}<b></b><span class="bar"><i></i></span><small></small>`;
  const b = $('b', el), s = (t.mine > 0 ? '+' : '') + money(t.mine);
  if (b.textContent !== s) { b.textContent = s; b.className = t.mine > 0 ? 'w' : t.mine < 0 ? 'l' : ''; b.animate?.([{ transform: 'scale(1.18)' }, { transform: 'none' }], 300); }
  $('i', el).style.width = Math.max(0, Math.min(100, t.mine / t.goal * 100)) + '%'; $('small', el).textContent = money(t.goal);
}
function tourScore(v) { if (App.tour) { App.tour.mine = v; paintTour(); } }
const tourLeft = s => s >= 86400 ? `${Math.floor(s / 86400)} j ${Math.floor(s % 86400 / 3600)} h` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`;
/* Une fois par ouverture du jeu, sur l'accueil, quand aucun autre pop-up n'est affiché. */
async function maybeTourPopup() {
  if (App.tourShown || App.at !== '' || !$('#modal').hidden) return;
  App.tourShown = true;
  if (!await tourPopup()) App.tourShown = false;
}
/* Victoire détectée en jouant : on l'annonce une seule fois. */
function tourWin(day) {
  if (!day || localStorage.getItem(tourKey()) === day || App.ctx || !$('#modal').hidden) return;
  localStorage.setItem(tourKey(), day); tourPopup();
}
document.addEventListener('click', e => { if (e.target.closest('[data-tour]')) tourPopup(); });

Object.assign(EN, {
  'Le but du jeu': 'The goal of the game', 'Gagnez le plus de Braises possible et collectionnez des objets rares.': 'Win as many Braises as you can and collect rare items.',
  'Faites fortune': 'Make your fortune', 'Vous démarrez avec 100 Braises. Jouez, réclamez vos bonus et grimpez au classement mondial.': 'You start with 100 Braises. Play, claim your bonuses and climb the global ranking.',
  'Collectionnez': 'Collect', 'Créatures, armes, skins de cartes et objets de prestige, à garder ou à échanger.': 'Creatures, weapons, card skins and prestige items, to keep or trade.',
  'Remportez les tournois': 'Win tournaments', 'Soyez le premier à atteindre l’objectif pour empocher la somme.': 'Be the first to reach the target and take the money.',
  'Les Braises sont la monnaie du jeu : rien à payer, rien à gagner en vrai.': 'Braises are the in-game currency: nothing to pay, nothing real to win.', 'J’ai déjà un compte': 'I already have an account',
  'Tournoi tous les 3 jours, avec un objectif tiré au sort entre 500 et 5 000 Braises. Touchez Participer : votre compteur part de 0, et le premier à atteindre l’objectif remporte la même somme.': 'A tournament every 3 days, with a random target between 500 and 5,000 Braises. Tap Join: your counter starts at 0, and the first to reach the target wins the same amount.',
  'Tournoi': 'Tournament', 'Voir le tournoi': 'See the tournament', 'Vous gagnez !': 'You win!', 'a remporté ce tournoi': 'won this tournament',
  'Soyez le premier à gagner': 'Be the first to win', 'aux jeux : la somme est pour vous.': 'at the games: the amount is yours.', 'Votre progression': 'Your progress'
});
RULES.unshift([/^Tournoi (.+)$/, m => `${m[1]} tournament`], [/^Prochain tournoi dans (.+)\.$/, m => `Next tournament in ${m[1].replace(' j ', ' d ')}.`],
  [/^Fin dans (.+)\. Un tournoi tous les (\d+) jours\.$/, m => `Ends in ${m[1].replace(' j ', ' d ')}. A tournament every ${m[2]} days.`], [/^Participants : (\d+)$/, m => `Players: ${m[1]}`]);
Object.assign(EN, { 'Votre compteur': 'Your counter', 'Participer au tournoi': 'Join the tournament', 'Participer': 'Join', 'Vous participez': 'You are in', 'Terminé': 'Finished', 'Plus tard': 'Later', 'Ce tournoi est déjà terminé': 'This tournament is already over',
  'Votre compteur part de 0 quand vous participez. Il monte avec vos gains et baisse avec vos pertes.': 'Your counter starts at 0 when you join. It goes up with your wins and down with your losses.' });
