'use strict';
/* Tables en direct (blackjack et poker à 4) et vraie table de roulette. */

/* ---------- Choix de la table ---------- */
Object.assign(PAGES, {
  direct(page) {
    page.innerHTML = `${head('Tables en direct', 'Jusqu’à 4 joueurs par table. Les joueurs connectés au même moment se retrouvent ensemble.')}<div class="lobby"></div>`;
    const load = async () => {
      try {
        const r = await api('lobby'); if (!page.isConnected) return;
        const n = k => r.count[k] || 0, who = k => `<em>${n(k)} en jeu</em>`;
        $('.lobby', page).innerHTML = `<a class="hall bj" href="#/table/blackjack">${cardHTML(0, 'mini')}${cardHTML(12, 'mini')}<b>Blackjack</b><small>Contre le croupier · mises de 1 € à 1 000 €</small>${who('blackjack0')}</a>
          <h3>Poker Texas Hold’em</h3>${r.levels.map((l, i) => `<a class="hall pk" href="#/table/poker/${i}"><b>Blindes ${money(l.small)} / ${money(l.big)}</b><small>Cave ${money(l.buy)} · il faut au moins 2 joueurs</small>${who('poker' + i)}</a>`).join('')}`;
      } catch (e) { oops(e); }
    };
    load(); every(5000, load);
  },

  table(page, game) {
    const level = +location.hash.split('/')[3] || 0;
    game === 'poker' ? liveTable(page, 'poker', level, pokerView) : liveTable(page, 'blackjack', 0, blackjackView);
  }
});

/* ---------- Boucle commune d'une table ---------- */
function liveTable(page, game, level, view) {
  page.innerHTML = `<div class="ghead"><a href="#/direct" class="ib" aria-label="Retour">${icon('back')}</a><h2>${game === 'poker' ? 'Poker' : 'Blackjack'}</h2><button class="ib help" data-rules aria-label="Règles">?</button></div>
    <div class="casino ${game}"></div><div class="controls"></div>`;
  const felt = $('.casino', page), bar = $('.controls', page);
  const seen = new Set();                       // cartes déjà posées : seules les nouvelles sont animées
  let busy = false, gone = false, sig = '', last = null, chip = 5, raise = 0, bal = null, timer = 0;
  const ui = {
    seen,
    get chip() { return chip; }, set chip(v) { chip = v; },
    get raise() { return raise; }, set raise(v) { raise = v; },
    card(key, c, skin, cls = '', delay = 0) {
      const k = `${key}:${c}`, fresh = !seen.has(k); seen.add(k);
      if (fresh && c !== null) Sound.tick();
      return cardHTML(c, `${cls} ${fresh ? 'deal' : ''}`, fresh ? delay : 0, skin);
    }
  };
  const balance = (v, wait) => { clearTimeout(timer); bal = v; if (wait) timer = setTimeout(() => App.setBalance(bal), wait); else App.setBalance(v); };
  const paint = r => {
    const t = r.table;
    if (!t) { felt.innerHTML = `<div class="empty"><p>Vous avez quitté la table.</p><button class="btn go" data-rejoin>S’asseoir</button></div>`; bar.innerHTML = ''; balance(r.balance); return; }
    const ended = last && last.phase === 'play' && t.phase === 'done';
    balance(r.balance, ended ? 1200 + Math.max(0, t.dealer.length - 2) * 500 : 0);
    const next = JSON.stringify([t.phase, t.turn, t.seats, t.board, t.dealer, t.pot, t.can]);
    if (next !== sig) {
      if (last && last.hand !== t.hand) seen.clear();
      const mine = t.turn !== null && (game === 'poker' ? t.turn === t.me : t.turn[0] === t.me);
      if (mine && (!last || JSON.stringify(last.turn) !== JSON.stringify(t.turn))) { Sound.ping(); navigator.vibrate?.(80); }
      if (game === 'poker' && t.phase === 'show' && last?.phase !== 'show' && t.result.some(w => w.seat === t.me)) { Sound.win(); setTimeout(() => burst(felt, 40), 100); }
      if (ended && t.seats[t.me]?.hands.some(h => h.payout > h.bet)) setTimeout(() => { Sound.win(); burst(felt, 40); }, 1200);
      sig = next; view.draw(felt, bar, t, ui);
    }
    const clock = $('.clock', felt); if (clock) clock.textContent = t.in ? `${t.in} s` : '';
    last = t;
  };
  const send = async (op, extra) => {
    if (busy && op === 'state') return; busy = true;
    try { const r = await api('table', { game, level, op, ...extra }); if (!gone && page.isConnected) paint(r); }
    catch (e) { oops(e); if (op === 'join') location.hash = '#/direct'; }
    busy = false;
  };
  page.onclick = e => {
    if (e.target.closest('[data-rules]')) { modal(`<h3>Règles</h3><p data-raw>${view.rules[LANG === 'en' ? 1 : 0]}</p>`); return; }
    if (e.target.closest('[data-rejoin]')) { gone = false; sig = ''; send('join'); return; }
    const c = e.target.closest('[data-chip]'); if (c) { chip = +c.dataset.chip; $$('[data-chip]', bar).forEach(x => x.classList.toggle('on', x === c)); Sound.click(); return; }
    const q = e.target.closest('[data-quick]'); if (q) { const i = $('[data-raise]', bar); raise = i.value = +q.dataset.quick; $('[data-rv]', bar).textContent = money(raise); return; }
    const b = e.target.closest('[data-op]'); if (!b) return;
    b.disabled = true; Sound.click();
    const op = b.dataset.op;
    send(op, op === 'bet' ? { amount: chip } : op === 'raise' ? { amount: +$('[data-raise]', bar).value } : {});
  };
  page.oninput = e => { if (e.target.matches('[data-raise]')) { raise = +e.target.value; $('[data-rv]', bar).textContent = money(raise); } };
  send('join');
  every(1000, () => { if (!gone) send('state'); });
  // en quittant l'écran on se lève : la mise en attente ou le tapis revient sur le solde
  App.onLeave = () => { gone = true; api('table', { game, level, op: 'leave' }).then(r => App.setBalance(r.balance)).catch(() => {}); };
}

const chips = (values, cur) => `<div class="chips">${values.map(v => `<button type="button" data-chip="${v}" class="ch c${v} ${v === cur ? 'on' : ''}">${v}</button>`).join('')}</div>`;
const stackChips = v => v ? `<span class="stake"><i></i>${money(v)}</span>` : '';
/* Position d'un siège : le joueur se voit toujours en bas. */
const order = t => [0, 1, 2, 3].map(k => ((t.me ?? 0) + k) % 4);

/* ---------- Blackjack ---------- */
const blackjackView = {
  rules: ['Misez avant la fin du compte à rebours. Approchez 21 sans dépasser et battez le croupier, qui reste à 17. Blackjack payé 3 pour 2. Vous pouvez doubler ou séparer une paire.',
    'Bet before the countdown ends. Get closer to 21 than the dealer without going over; the dealer stands on 17. Blackjack pays 3 to 2. You may double or split a pair.'],
  draw(felt, bar, t, ui) {
    const names = { win: 'Gagné', blackjack: 'Blackjack !', push: 'Égalité', lose: 'Perdu' };
    const dealer = t.dealer.map((c, i) => ui.card(`d${i}`, c, '', '', i > 1 ? (i - 1) * 500 : 600)).join('');
    const seat = (i, pos) => {
      const p = t.seats[i];
      if (!p) return `<div class="seat p${pos} free"><span>Place libre</span></div>`;
      const hands = p.hands.map((h, k) => {
        const on = t.turn && t.turn[0] === i && t.turn[1] === k;
        return `<div class="bjh ${on ? 'on' : ''}"><div class="fan">${h.cards.map((c, n) => ui.card(`${i}.${k}.${n}`, c, p.user.skin, '', n < 2 ? pos * 120 + n * 250 : 0)).join('')}</div>
          <b class="val ${h.value > 21 ? 'bust' : ''}">${h.value}</b>${stackChips(h.bet)}${h.result ? `<em class="res ${h.result}">${names[h.result]}</em>` : ''}</div>`;
      }).join('');
      return `<div class="seat p${pos} ${t.turn && t.turn[0] === i ? 'turn' : ''}">${hands || `<div class="spot">${stackChips(p.bet) || '<span>Mise</span>'}</div>`}<div class="who">${avatar(p.user, 30)}<b data-raw>${esc(p.user.username)}</b></div></div>`;
    };
    const [me, a, b, c] = order(t);
    const msg = t.phase === 'bet' ? (t.in ? 'Faites vos jeux' : 'Posez votre mise pour lancer la main') : t.phase === 'done' ? 'Résultat de la main' : '';
    felt.innerHTML = `<div class="dealer"><span class="croupier">${icon('crown')}</span><small>Croupier ${t.dealerValue ? `· ${t.dealerValue}` : ''}</small><div class="fan">${dealer || '<div class="shoe"></div>'}</div></div>
      <div class="print">BLACKJACK PAYS 3 TO 2</div><div class="msg"><span>${msg}</span> <b class="clock"></b></div>
      <div class="seats">${seat(a, 1)}${seat(b, 2)}${seat(c, 3)}</div>${seat(me, 0)}`;
    const mine = t.seats[t.me];
    if (t.phase === 'bet') bar.innerHTML = `${chips([1, 5, 25, 100, 500], ui.chip)}<div class="row"><button class="btn go" data-op="bet">Miser</button><button class="btn ghost" data-op="clear" ${mine.bet ? '' : 'disabled'}>Effacer</button></div>`;
    else if (t.phase === 'play' && t.turn && t.turn[0] === t.me) {
      const h = mine.hands[t.turn[1]];
      bar.innerHTML = `<div class="actbar"><button class="act hit" data-op="hit">Tirer</button><button class="act stand" data-op="stand">Rester</button><button class="act dbl" data-op="double" ${h.cards.length === 2 ? '' : 'disabled'}>Doubler</button><button class="act split" data-op="split" ${t.split ? '' : 'disabled'}>Séparer</button></div>`;
    } else bar.innerHTML = `<p class="hint center">${t.phase === 'play' ? 'Au tour des autres joueurs.' : 'La prochaine main arrive.'}</p>`;
  }
};

/* ---------- Poker ---------- */
const pokerView = {
  rules: ['Texas Hold’em sans limite. Chacun reçoit 2 cartes, puis 5 cartes communes sont posées. La meilleure main de 5 cartes gagne le pot. Vous avez 25 secondes pour parler. En quittant la table, votre tapis revient sur votre solde.',
    'No-limit Texas Hold’em. Everyone gets 2 cards, then 5 shared cards are dealt. The best 5-card hand wins the pot. You have 25 seconds to act. When you leave, your stack returns to your balance.'],
  draw(felt, bar, t, ui) {
    const won = Object.fromEntries((t.phase === 'show' ? t.result : []).map(w => [w.seat, w]));
    const seat = (i, pos) => {
      const p = t.seats[i];
      if (!p) return `<div class="seat p${pos} free"><span>Place libre</span></div>`;
      return `<div class="seat p${pos} ${t.turn === i ? 'turn' : ''} ${p.folded ? 'folded' : ''} ${won[i] ? 'winner' : ''}">
        <div class="fan">${p.cards.map((c, n) => ui.card(`${i}.${n}`, c, p.user.skin, '', pos * 100 + n * 300)).join('')}</div>
        <div class="plate">${avatar(p.user, 30)}<span><b data-raw>${esc(p.user.username)}</b><small>${money(p.stack)}</small></span>${t.button === i && t.phase !== 'wait' ? '<i class="btnD">D</i>' : ''}</div>
        ${won[i] ? `<em class="res win">+${money(won[i].won)}${won[i].hand ? ` · ${won[i].hand}` : ''}</em>` : p.last ? `<em class="res">${p.last}</em>` : ''}${stackChips(p.bet)}</div>`;
    };
    const [me, a, b, c] = order(t);
    const msg = t.phase === 'wait' ? (t.seats.filter(Boolean).length < 2 ? 'En attente d’un deuxième joueur' : 'La main commence') : '';
    felt.innerHTML = `<div class="oval"><div class="middle"><div class="pot">${t.pot ? `<i></i>Pot <b>${money(t.pot)}</b>` : `Blindes ${money(t.blinds[0])} / ${money(t.blinds[1])}`}</div>
        <div class="board">${[0, 1, 2, 3, 4].map(n => t.board[n] === undefined ? '<div class="slot"></div>' : ui.card(`b${n}`, t.board[n], '', '', n < 3 ? n * 200 : 0)).join('')}</div>
        <div class="msg"><span>${msg}</span> <b class="clock"></b></div></div></div>
      ${seat(b, 2)}${seat(a, 1)}${seat(c, 3)}${seat(me, 0)}`;
    const mine = t.seats[t.me];
    if (t.can) {
      const k = t.can, clamp = v => Math.round(Math.min(k.max, Math.max(k.min, v)) * 100) / 100;
      const value = clamp(ui.raise || k.min); ui.raise = value;
      bar.innerHTML = `<p class="hint center">${mine.label ? `<b>${mine.label}</b>` : ''}</p>${k.raise ? `<div class="raiser"><input type="range" data-raise min="${k.min}" max="${k.max}" step="${t.blinds[0]}" value="${value}">
          <div class="quick"><button data-quick="${k.min}">Min</button><button data-quick="${clamp(k.cur + t.pot / 2)}">½ pot</button><button data-quick="${clamp(k.cur + t.pot)}">Pot</button><button data-quick="${k.max}">Tapis</button></div></div>` : ''}
        <div class="actbar"><button class="act fold" data-op="fold">Se coucher</button>${k.call > 0 ? `<button class="act hit" data-op="call">Suivre ${money(k.call)}</button>` : '<button class="act hit" data-op="check">Parole</button>'}
        ${k.raise ? `<button class="act dbl" data-op="raise">Relancer <span data-rv>${money(value)}</span></button>` : ''}</div>`;
    } else { ui.raise = 0; bar.innerHTML = `<p class="hint center">${mine.label ? `<b>${mine.label}</b>` : t.phase === 'wait' ? 'Invitez un ami : il rejoindra cette table.' : ''}</p>`; }
  }
};

/* ---------- Roulette ---------- */
G.roulette = ctx => {
  const RED = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  const ORDER = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
  const bets = {}, undo = []; let chip = 1, turn = 0, ballTurn = 0;
  const col = n => n === 0 ? 'g' : RED.includes(n) ? 'r' : 'b';
  const cell = (k, label, area, cls = '') => `<button class="rc ${cls}" data-k="${k}" style="grid-area:${area}"><span>${label}</span><i></i></button>`;
  const nums = [];
  for (let n = 1; n <= 36; n++) nums.push(cell('n' + n, `<u>${n}</u>`, `${Math.ceil(n / 3) + 1} / ${(n - 1) % 3 + 3}`, col(n) + ' num'));
  // tapis vertical, comme sur un vrai tableau vu depuis un bout de la table
  const outside = [['low', '1-18'], ['even', 'Pair'], ['red', '<s class="r"></s>'], ['black', '<s class="b"></s>'], ['odd', 'Impair'], ['high', '19-36']];
  const layout = cell('n0', '0', '1 / 3 / 2 / 6', 'g zero') + nums.join('')
    + outside.map(([k, l], i) => cell(k, l, `${2 + i * 2} / 1 / ${4 + i * 2} / 2`, 'out')).join('')
    + [['d1', '1ère 12'], ['d2', '2e 12'], ['d3', '3e 12']].map(([k, l], i) => cell(k, l, `${2 + i * 4} / 2 / ${6 + i * 4} / 3`, 'out')).join('')
    + [1, 2, 3].map(c => cell('c' + c, '2:1', `14 / ${c + 2}`, 'out col')).join('');
  const pockets = ORDER.map((n, i) => {
    const a = i * 360 / 37, rad = d => (d - 90) * Math.PI / 180, p = (r, d) => `${(100 + r * Math.cos(rad(d))).toFixed(2)},${(100 + r * Math.sin(rad(d))).toFixed(2)}`;
    return `<path d="M${p(88, a)} A88,88 0 0 1 ${p(88, a + 360 / 37)} L${p(60, a + 360 / 37)} A60,60 0 0 0 ${p(60, a)}Z" class="${col(n)}"/><text transform="rotate(${a + 180 / 37} 100 100)" x="100" y="22">${n}</text>`;
  }).join('');
  instant(ctx, {
    noBet: true, label: 'Lancer la bille',
    fields: `<div class="f">Valeur du jeton${chips([0.1, 0.5, 1, 5, 25, 100], 1)}</div>
      <p class="hint">Total sur le tapis : <b data-tot>0,00 €</b></p><div class="row"><button class="btn ghost" data-undo>Annuler</button><button class="btn ghost" data-x2>Doubler</button><button class="btn ghost" data-clear>Effacer</button></div>`,
    stage: `<div class="roulette"><div class="rwood"><div class="wheelbox"><svg class="spin" viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" class="rim"/>${pockets}<circle cx="100" cy="100" r="60" class="cone"/><circle cx="100" cy="100" r="34" class="cone2"/>
        <path d="M100 68v64M68 100h64" class="cross"/><circle cx="100" cy="100" r="9" class="knob"/></svg><div class="orbit"><i class="ball"></i></div></div><div class="hub">–</div></div>
      <div class="rtable">${layout}</div></div>`,
    params: () => ({ bets }),
    async animate(d) {
      const wheel = $('.spin', ctx.stage), orbit = $('.orbit', ctx.stage), ball = $('.ball', ctx.stage), hub = $('.hub', ctx.stage);
      hub.textContent = '…'; hub.className = 'hub';
      $$('.rc.hit', ctx.stage).forEach(x => x.classList.remove('hit'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      // le plateau tourne dans un sens, la bille dans l'autre, et elle tombe dans la case gagnante
      const end = turn + 360 * 3 + Math.random() * 360, angle = (ORDER.indexOf(d.number) + .5) * 360 / 37;
      const ballEnd = ballTurn - 360 * 6 - ((ballTurn - (end + angle)) % 360 + 360) % 360;
      const time = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 5200;
      const spin = (el, from, to, easing) => el.animate([{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], { duration: time, easing, fill: 'forwards' });
      spin(orbit, ballTurn, ballEnd, 'cubic-bezier(.15,.55,.25,1)');
      ball.animate([{ top: '3%' }, { top: '3%', offset: .55 }, { top: '15%', offset: .68 }, { top: '9%', offset: .76 }, { top: '17%', offset: .86 }, { top: '14.5%', offset: .92 }, { top: '16.5%' }], { duration: time, fill: 'forwards' });
      let done = false; const ticks = (async () => { for (let k = 0; !done; k++) { Sound.tick(); await sleep(60 + k * 9); } })();
      await spin(wheel, turn, end, 'cubic-bezier(.2,.5,.3,1)').finished.catch(() => {});
      done = true; turn = end; ballTurn = ballEnd;
      hub.textContent = d.number; hub.className = 'hub bump ' + col(d.number);
      $(`[data-k="n${d.number}"]`, ctx.stage)?.classList.add('hit');
      await ticks;
    }
  });
  const paint = () => {
    $$('.rtable [data-k]', ctx.stage).forEach(b => { const v = bets[b.dataset.k]; $('i', b).textContent = v ? +v.toFixed(2) : ''; b.classList.toggle('has', !!v); });
    $('[data-tot]', ctx.panel).textContent = money(Object.values(bets).reduce((s, v) => s + v, 0));
  };
  const save = () => undo.push({ ...bets });
  const restore = o => { Object.keys(bets).forEach(k => delete bets[k]); Object.assign(bets, o); };
  ctx.on('.rtable [data-k]', 'click', b => { save(); bets[b.dataset.k] = Math.round(((bets[b.dataset.k] || 0) + chip) * 100) / 100; Sound.click(); paint(); });
  ctx.on('[data-chip]', 'click', b => { chip = +b.dataset.chip; $$('[data-chip]', ctx.panel).forEach(x => x.classList.toggle('on', x === b)); });
  ctx.on('[data-undo]', 'click', () => { if (undo.length) restore(undo.pop()); paint(); });
  ctx.on('[data-clear]', 'click', () => { save(); restore({}); paint(); });
  ctx.on('[data-x2]', 'click', () => { save(); Object.keys(bets).forEach(k => bets[k] *= 2); paint(); });
};

/* ---------- Traductions ---------- */
Object.assign(EN, {
  'Tables en direct': 'Live tables', 'Blackjack et poker à 4': 'Blackjack and poker for 4', 'Jusqu’à 4 joueurs par table. Les joueurs connectés au même moment se retrouvent ensemble.': 'Up to 4 players per table. Players online at the same time sit together.',
  'Contre le croupier · mises de 1 € à 1 000 €': 'Against the dealer · bets from 1 € to 1,000 €', 'Poker Texas Hold’em': 'Texas Hold’em poker', 'Jouer en direct à 4': 'Play live with 4', 'Jouer à une table': 'Play at a table',
  'Vous avez quitté la table.': 'You left the table.', 'S’asseoir': 'Sit down', 'Place libre': 'Free seat', 'Mise': 'Bet', 'Faites vos jeux': 'Place your bets', 'Posez votre mise pour lancer la main': 'Place a bet to start the hand', 'Résultat de la main': 'Hand result',
  'Miser': 'Bet', 'Blackjack !': 'Blackjack!', 'Au tour des autres joueurs.': 'Other players are playing.', 'La prochaine main arrive.': 'Next hand coming.', 'Les mises sont fermées': 'Betting is closed', 'Mise entre 1 € et 1 000 €': 'Bet between 1 € and 1,000 €', 'Ce n’est pas votre tour': 'It is not your turn',
  'En attente d’un deuxième joueur': 'Waiting for a second player', 'La main commence': 'The hand is starting', 'Invitez un ami : il rejoindra cette table.': 'Invite a friend: they will join this table.', 'Se coucher': 'Fold', 'Parole': 'Check', 'Suit': 'Calls', 'Relance': 'Raises', 'Couché': 'Folded', 'Tapis': 'All in',
  'Il faut suivre ou se coucher': 'You must call or fold', 'Vous ne pouvez plus relancer sur ce tour': 'You cannot raise again this round', 'Relance trop faible': 'Raise too small', 'Attendez la fin de la main en cours': 'Wait for the current hand to end', 'Quittez d’abord la table': 'Leave the table first',
  '1ère 12': '1st 12', '2e 12': '2nd 12', '3e 12': '3rd 12', 'Requin': 'Shark', 'Gagner une main de poker en direct': 'Win a live poker hand', 'Jouer à plusieurs': 'Play together'
});
RULES.unshift([/^(\d+) en jeu$/, m => `${m[1]} playing`], [/^Blindes (.+)$/, m => `Blinds ${m[1]}`], [/^Cave (.+)$/, m => `Buy-in ${m[1]}`], [/^il faut au moins 2 joueurs$/, () => '2 players minimum'],
  [/^Suivre (.+)$/, m => `Call ${m[1]}`], [/^Relancer (.*)$/, m => `Raise ${m[1]}`], [/^Croupier · (\d+)$/, m => `Dealer · ${m[1]}`], [/^Relancer$/, () => 'Raise'], [/^\+(.+) · (.+)$/, m => `+${m[1]} · ${EN[m[2]] || m[2]}`]);
