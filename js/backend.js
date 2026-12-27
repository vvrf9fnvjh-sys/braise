'use strict';
/* Remplace le serveur PHP : sauvegarde sur l'appareil, et base partagée de la page quand le visiteur y a droit. */
const Backend = (() => {
  const START = 10000, MIN = 10, MAX = 1000000, CAP = 100000000;
  const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* stockage indisponible */ } } };
  const fail = (m, status) => { const e = new Error(m); e.status = status; throw e; };
  const cfg = Engine.config();
  let db = null, uid = null, save = null, players = {}, mail = {}, key = null;
  let online = false;           // vrai quand la base partagée accepte nos écritures
  const listeners = [];

  const parisDay = (offset = 0) => new Date(Date.now() + offset * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  const weekStart = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.getTime(); };
  const dailyAmount = day => { const a = Math.min(500 + (day - 1) * 200, 5000); return day % 7 === 0 ? a * 2 : a; };
  const myId = () => uid || 'local';
  const n = v => Number.isFinite(+v) ? +v : 0;

  const fresh = name => ({ name, icon: 'flame', color: '#ff7a1a', photo: null, balance: START, wagered: 0, won: 0, bets: 0, bestMult: 0, bestWin: 0,
    streak: 0, lastClaim: null, created: Date.now(), week: { id: weekStart(), profit: 0, wagered: 0, mult: 0 }, rounds: {}, history: [], read: {}, ts: 0 });

  /* ----- écriture : une seule à la fois par document, les rafales sont regroupées ----- */
  const queues = {};
  function write(path, build) {
    if (!db || !uid) return Promise.resolve();
    const q = queues[path] ||= { dirty: false, running: null };
    q.build = build; q.dirty = true;
    q.running ||= (async () => {
      await new Promise(r => setTimeout(r, 700));
      while (q.dirty) {
        q.dirty = false;
        try { await db.doc(path).set(q.build()); online = true; }
        catch (e) { if (e.code === 'invalid_argument') online = false; else if (e.code === 'unavailable') { q.dirty = true; await new Promise(r => setTimeout(r, 4000)); } }
      }
      q.running = null;
    })();
    return q.running;
  }
  const myPublic = () => {
    const locked = Object.values(save.rounds).reduce((s, r) => s + r.total, 0);
    const { name, icon, color, photo, wagered, won, bets, bestMult, bestWin, created, week } = save;
    return { name, icon, color, photo, wagered, won, bets, bestMult, bestWin, created, week, fortune: save.balance + locked, seen: Date.now(), pub: key?.pub || null,
      recent: save.history.slice(0, 6) };
  };
  function persist() {
    save.ts = Date.now();
    ls.set('braise.save.' + myId(), JSON.stringify(save));
    write(`data/users/${uid}/save/main`, () => JSON.parse(JSON.stringify(save)));
    write('players/' + uid, myPublic);
  }

  /* ----- messages chiffrés de bout en bout (seuls l'expéditeur et le destinataire peuvent les lire) ----- */
  const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const shared = {}, plain = {};
  async function loadKey() {
    try {
      const ref = db.doc(`data/users/${uid}/save/key`), snap = await ref.get();
      let k = snap.exists ? snap.data() : null;
      if (!k) {
        const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
        k = { pub: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.publicKey)), priv: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)) };
        await ref.set(k);
      }
      key = { pub: k.pub, priv: await crypto.subtle.importKey('jwk', JSON.parse(k.priv), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']) };
    } catch { key = null; }
  }
  async function sharedKey(peer) {
    const pub = players[peer]?.pub;
    if (!key || !pub) fail('Ce joueur ne peut pas encore recevoir de messages');
    return shared[peer + pub] ||= crypto.subtle.importKey('jwk', JSON.parse(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
      .then(p => crypto.subtle.deriveKey({ name: 'ECDH', public: p }, key.priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
  }
  async function decrypt(peer, m) {
    const k = peer + m.iv;
    if (!(k in plain)) {
      try { plain[k] = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m.iv) }, await sharedKey(peer), unb64(m.c))).slice(0, 500); }
      catch { return '[message illisible]'; }
    }
    return plain[k];
  }
  const list = v => Array.isArray(v) ? v : [];
  const incoming = peer => list(mail[peer]?.to?.[uid]).map(m => ({ ...m, mine: false }));
  const outgoing = peer => list(mail[uid]?.to?.[peer]).map(m => ({ ...m, mine: true }));
  const unreadFrom = peer => incoming(peer).filter(m => m.t > (save.read[peer] || 0)).length;
  const peers = () => [...new Set([...Object.keys(mail[uid]?.to || {}), ...Object.keys(mail).filter(p => p !== uid && mail[p]?.to?.[uid])])].filter(p => players[p]);
  const myMail = () => mail[uid] || (mail[uid] = { to: {}, read: {} });

  /* ----- présentation des joueurs (les données des autres ne sont jamais fiables) ----- */
  function pub(id, p) {
    return { id, username: String(p.name || 'Joueur').slice(0, 16), icon: AVATAR_ICONS.includes(p.icon) ? p.icon : 'flame',
      color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#ff7a1a', photo: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.photo || '') ? p.photo : null,
      online: id === myId() || Date.now() - n(p.seen) < 90000 };
  }
  const everyone = () => ({ ...players, [myId()]: myPublic() });
  function dailyInfo() {
    const claimed = save.lastClaim === parisDay(), alive = claimed || save.lastClaim === parisDay(-1);
    const streak = alive ? save.streak : 0, next = claimed ? streak : streak + 1, first = Math.floor((Math.max(1, next) - 1) / 7) * 7 + 1;
    const days = Array.from({ length: 7 }, (_, i) => first + i).map(d => ({ day: d, amount: dailyAmount(d) / 100, done: d <= streak, current: !claimed && d === next }));
    const t = new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23' }).split(':').map(Number);
    return { streak, claimed, amount: dailyAmount(claimed ? streak + 1 : next) / 100, days, resetIn: 86400 - (t[0] * 3600 + t[1] * 60 + t[2]) };
  }
  const me = () => ({ ...pub(myId(), save), balance: save.balance / 100, wagered: save.wagered / 100, won: save.won / 100, bets: save.bets,
    bestMult: save.bestMult, bestWin: save.bestWin / 100, created: Math.floor(save.created / 1000), daily: dailyInfo() });

  const cents = v => { const c = Math.round(Number(v) * 100); if (!(c >= MIN)) fail('Mise minimale : 0,10 €'); if (c > MAX) fail('Mise maximale : 10 000 €'); return c; };
  const debit = a => { if (save.balance < a) fail('Solde insuffisant'); save.balance -= a; };
  function settle(game, bet, payout) {
    payout = Math.min(payout, CAP);
    const mult = bet ? Math.round(payout / bet * 10000) / 10000 : 0;
    save.balance += payout; save.wagered += bet; save.won += payout; save.bets++;
    save.bestMult = Math.max(save.bestMult, mult); save.bestWin = Math.max(save.bestWin, payout - bet);
    if (save.week.id !== weekStart()) save.week = { id: weekStart(), profit: 0, wagered: 0, mult: 0 };
    save.week.profit += payout - bet; save.week.wagered += bet; save.week.mult = Math.max(save.week.mult, mult);
    save.history.unshift({ g: game, b: bet, p: payout, m: mult, t: Date.now() }); save.history.length = Math.min(save.history.length, 30);
    return { bet: bet / 100, payout: payout / 100, mult };
  }

  function leaderboard(scope, by) {
    const week = weekStart(), all = Object.entries(everyone());
    const score = p => scope === 'week' ? n(p.week?.[by]) : by === 'fortune' ? n(p.fortune) : by === 'profit' ? n(p.won) - n(p.wagered) : by === 'wagered' ? n(p.wagered) : n(p.bestMult);
    const rows = all.filter(([, p]) => scope !== 'week' || (p.week?.id === week && n(p.week.wagered) > 0))
      .map(([id, p]) => ({ ...pub(id, p), score: by === 'mult' ? score(p) : score(p) / 100 })).sort((a, b) => b.score - a.score);
    rows.forEach((r, i) => r.pos = i && rows[i - 1].score === r.score ? rows[i - 1].pos : i + 1);
    return { rows: rows.slice(0, 100), me: rows.find(r => r.id === myId()) || null, weekEnds: (week + 7 * 864e5 - Date.now()) / 1000 };
  }
  function feed(mode) {
    let rows = Object.entries(mode === 'mine' ? { [myId()]: { ...myPublic(), recent: save.history } } : everyone())
      .flatMap(([id, p]) => list(p.recent).map(b => ({ game: String(b.g), user: pub(id, p).username, uid: id, bet: n(b.b) / 100, payout: n(b.p) / 100, mult: n(b.m), time: n(b.t) })));
    if (mode === 'big') rows = rows.filter(r => r.payout > r.bet).sort((a, b) => (b.payout - b.bet) - (a.payout - a.bet));
    else rows.sort((a, b) => b.time - a.time);
    return { rows: rows.slice(0, 15) };
  }

  /* ----- les actions attendues par l'interface ----- */
  const actions = {
    me: () => ({ me: save ? me() : null, config: cfg }),
    register({ username, icon, color }) {
      const name = String(username || '').trim();
      if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) fail('Pseudo : 3 à 16 lettres, chiffres ou _');
      if (Object.entries(players).some(([id, p]) => id !== myId() && String(p.name).toLowerCase() === name.toLowerCase())) fail('Ce pseudo est déjà pris');
      save = fresh(name); save.icon = icon; save.color = color; persist(); return { me: me() };
    },
    play({ game, bet, params }) {
      if (!Engine.INSTANT.includes(game)) fail('Jeu inconnu');
      const [stake, payout, data] = Engine.play(game, params || {}, game === 'roulette' ? 0 : cents(bet), cfg);
      debit(stake); const result = settle(game, stake, payout); persist();
      return { result, data, balance: save.balance / 100 };
    },
    round({ game, move, bet, params }) {
      if (!Engine.PROGRESSIVE.includes(game)) fail('Jeu inconnu');
      const op = move?.op || 'get';
      let s = save.rounds[game] ? structuredClone(save.rounds[game]) : null;
      if (op === 'start') {
        if (s) fail('Une partie est déjà en cours');
        const b = cents(bet); debit(b);
        s = Object.assign(Engine.start(game, params || {}), { bet: b, total: b });
        if (game === 'blackjack' && (Engine.bjValue(s.hands[0].cards) === 21 || Engine.bjValue(s.dealer) === 21)) Engine.bjSettle(s);
      } else {
        if (!s) return { round: null, balance: save.balance / 100 };
        if (op === 'cashout' && game !== 'crash') {
          if (game === 'blackjack' || game === 'videopoker' || s.steps < 1) fail("Rien à encaisser pour l'instant");
          s.over = s.won = true;
        } else if (op !== 'get') {
          const before = save.balance, extra = Engine.move(game, s, move);
          if (extra) { if (before < extra) fail('Solde insuffisant'); debit(extra); s.total += extra; }
        }
      }
      let result = null;
      if (s.over) { result = settle(game, s.total, Math.floor(s.bet * s.mult + 1e-6)); delete save.rounds[game]; } else save.rounds[game] = s;
      if (op !== 'get' && op !== 'status' || s.over) persist();
      const view = Engine.view(game, s); view.bet = s.bet / 100; view.total = s.total / 100;
      return { round: view, result, balance: save.balance / 100 };
    },
    daily() {
      const info = dailyInfo();
      if (info.claimed) fail('Récompense déjà récupérée aujourd’hui');
      const day = info.streak + 1, amt = dailyAmount(day);
      save.balance += amt; save.streak = day; save.lastClaim = parisDay(); persist();
      return { amount: amt / 100, me: me() };
    },
    leaderboard: ({ scope, by }) => leaderboard(scope, by),
    feed: ({ mode }) => feed(mode),
    avatar({ icon, color, photo }) {
      if (photo !== undefined) save.photo = photo;
      else { if (!AVATAR_ICONS.includes(icon) || !AVATAR_COLORS.includes(color)) fail('Icône invalide'); save.icon = icon; save.color = color; save.photo = null; }
      persist(); return { me: me() };
    },
    profile({ id }) {
      const p = everyone()[id]; if (!p) fail('Joueur introuvable');
      return { user: { ...pub(id, p), wagered: n(p.wagered) / 100, bets: n(p.bets), bestMult: n(p.bestMult), bestWin: n(p.bestWin) / 100, created: n(p.created) / 1000 } };
    },
    users({ q }) {
      const s = String(q).toLowerCase();
      return { users: Object.entries(players).filter(([id, p]) => id !== myId() && String(p.name).toLowerCase().startsWith(s)).slice(0, 20).map(([id, p]) => pub(id, p)) };
    },
    async conversations() {
      const rows = await Promise.all(peers().map(async p => {
        const all = [...incoming(p), ...outgoing(p)].sort((a, b) => a.t - b.t), last = all.at(-1);
        return last && { ...pub(p, players[p]), last: await decrypt(p, last), at: last.t, mine: last.mine, unread: unreadFrom(p) };
      }));
      return { list: rows.filter(Boolean).sort((a, b) => b.at - a.at) };
    },
    async thread({ with: peer }) {
      if (!players[peer] || peer === myId()) fail('Joueur introuvable');
      const inc = incoming(peer), lastIn = Math.max(0, ...inc.map(m => n(m.t)));
      if (lastIn > (save.read[peer] || 0) && !document.hidden) {
        save.read[peer] = lastIn; persist(); myMail().read[peer] = lastIn; write('mail/' + uid, () => JSON.parse(JSON.stringify(myMail())));
      }
      const peerRead = n(mail[peer]?.read?.[uid]);
      const all = [...inc, ...outgoing(peer)].sort((a, b) => a.t - b.t).slice(-60);
      return { peer: pub(peer, players[peer]), messages: await Promise.all(all.map(async m => ({ id: m.iv, mine: m.mine, body: await decrypt(peer, m), at: Math.floor(m.t / 1000), read: m.mine && m.t <= peerRead }))) };
    },
    async send({ to, body }) {
      const text = String(body || '').trim();
      if (!online) fail('La messagerie n’est pas disponible pour votre accès à cette page');
      if (!text || text.length > 500) fail('Message vide ou trop long (500 caractères)');
      if (to === myId() || !players[to]) fail('Destinataire introuvable');
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sharedKey(to), new TextEncoder().encode(text));
      const box = myMail(); box.to[to] = [...list(box.to[to]), { t: Date.now(), iv: b64(iv), c: b64(c) }].slice(-25);
      write('mail/' + uid, () => JSON.parse(JSON.stringify(myMail())));
      return {};
    },
    async poll({ since }) {
      const all = uid ? peers().flatMap(p => incoming(p).map(m => ({ ...m, peer: p }))) : [];
      const last = Math.max(0, ...all.map(m => m.t));
      const fresh_ = since >= 0 ? all.filter(m => m.t > since && m.t > (save.read[m.peer] || 0)).sort((a, b) => a.t - b.t).slice(0, 4) : [];
      return { unread: all.filter(m => m.t > (save.read[m.peer] || 0)).length, last,
        new: await Promise.all(fresh_.map(async m => ({ from: pub(m.peer, players[m.peer]), body: await decrypt(m.peer, m) }))) };
    }
  };

  const timeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
  /** Charge la sauvegarde puis, si possible, la base partagée. */
  async function init() {
    try {
      const use = name => window.claude?.use ? timeout(window.claude.use(name), 7000) : null;
      const [d, u] = await Promise.all([use('db'), use('user')]);
      db = d; uid = u ? await timeout(u.id(), 5000) : null;
    } catch { db = null; uid = null; }
    let remote = null;
    if (db && uid) {
      try { const s = await timeout(db.doc(`data/users/${uid}/save/main`).get(), 8000); if (!s) db = null; else if (s.exists) remote = JSON.parse(JSON.stringify(s.data())); }
      catch { db = null; }
    }
    let local = null; try { local = JSON.parse(ls.get('braise.save.' + myId())); } catch { /* sauvegarde illisible */ }
    save = remote && (!local || remote.ts >= local.ts) ? remote : local;
    if (save) save = Object.assign(fresh(save.name), save);
    if (db && uid) {
      online = true;
      await loadKey();
      if (!key) online = false;
      const watch = (name, set) => new Promise(done => {
        const t = setTimeout(done, 6000);
        db.collection(name).limit(1000).onSnapshot(s => { set(Object.fromEntries(s.docs.map(x => [x.id, JSON.parse(JSON.stringify(x.data()))]))); clearTimeout(t); done(); listeners.forEach(f => f(name)); }, () => { clearTimeout(t); done(); });
      });
      await Promise.all([
        watch('players', v => { players = v; }),
        watch('mail', v => { const mine = mail[uid]; mail = v; if (mine) mail[uid] = mine; })
      ]);
      if (save) persist();
      setInterval(() => { if (save && !document.hidden) write('players/' + uid, myPublic); }, 45000);
    }
  }

  return {
    init,
    onChange: f => listeners.push(f),
    get online() { return online; },
    async call(action, data) {
      if (!save && action !== 'me' && action !== 'register') fail('Connexion requise', 401);
      return structuredClone(await actions[action](data || {}));
    }
  };
})();
