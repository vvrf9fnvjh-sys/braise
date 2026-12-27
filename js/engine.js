'use strict';
/* Règles des jeux (portage de lib/games.php). Retour au joueur visé : 99 %, roulette 97,3 %, machines à sous 96 %. */
const Engine = (() => {
  const RTP = 0.99;
  const fail = m => { throw new Error(m); };
  const f2 = x => Math.floor(x * 100 + 1e-7) / 100, r2 = x => Math.round(x * 100) / 100;
  const opt = (p, k, allowed, def) => { const a = allowed.find(x => String(x) === String(p[k])); return a === undefined ? def : a; };
  const num = (p, k, min, max, def) => { const v = parseFloat(p[k]); return Math.max(min, Math.min(max, Number.isFinite(v) ? v : def)); };
  const comb = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const sum = a => a.reduce((s, v) => s + v, 0);

  const rng = {
    float() { return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296; },
    int(n) { return Math.floor(this.float() * n); },
    weighted(w) { let r = this.float() * sum(w); for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; } return w.length - 1; },
    shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  };
  const crashPoint = () => Math.max(1, Math.min(1e6, f2(RTP / (1 - rng.float()))));
  const scale = (m, p, target = RTP) => { const ev = sum(m.map((v, i) => v * p[i])); return m.map(v => r2(v * target / ev)); };

  function plinkoTable(rows, risk) {
    const a = { low: .42, medium: .65, high: .88 }[risk], probs = [], raw = [];
    for (let k = 0; k <= rows; k++) {
      probs.push(comb(rows, k) / 2 ** rows);
      let v = (comb(rows, Math.floor(rows / 2)) / comb(rows, k)) ** a;
      if (risk === 'high' && Math.abs(k - rows / 2) < rows / 6) v *= .45;
      raw.push(v);
    }
    return scale(raw, probs);
  }
  function kenoTable(n, risk) {
    const min = Math.max(1, { low: Math.floor(n / 5), medium: Math.ceil(n / 4), high: Math.ceil(n / 2.6) }[risk]);
    const a = { low: .55, medium: .75, high: .92 }[risk], probs = [], raw = [];
    for (let h = 0; h <= n; h++) { const p = comb(n, h) * comb(40 - n, 10 - h) / comb(40, 10); probs.push(p); raw.push(h >= min ? (1 / p) ** a : 0); }
    const cap = 1000, capped = new Set(); let k = 1, again;
    do {
      again = false; let fixed = 0, free = 0;
      raw.forEach((v, h) => { if (capped.has(h)) fixed += cap * probs[h]; else free += v * probs[h]; });
      k = (RTP - fixed) / free;
      raw.forEach((v, h) => { if (!capped.has(h) && v * k > cap) { capped.add(h); again = true; } });
    } while (again);
    return raw.map((v, h) => capped.has(h) ? cap : r2(v * k));
  }
  function wheelTable(n, risk) {
    if (risk === 'high') { const t = Array(n).fill(0); t[0] = r2(RTP * n); return t; }
    const base = risk === 'low' ? [1.5,1.2,1.2,1.2,0,1.2,1.2,1.2,1.2,0] : [0,1.9,0,1.5,0,2,0,1.5,0,3];
    return range(0, n - 1).map(i => base[i % 10]);
  }
  const weighted = (rows, target) => ({ mults: scale(rows.map(x => x[0]), rows.map(x => x[1] / 100), target), weights: rows.map(x => x[1]) });
  const DARTS = { easy: [[.5,30],[1,35],[1.2,22],[2,10],[8,3]], medium: [[.2,35],[.8,30],[1.5,23],[4,9],[20,3]], hard: [[0,45],[.5,28],[2,18],[8,7],[60,2]], expert: [[0,62],[.3,22],[3,11],[15,4],[250,1]] };
  const CASES = { easy: [[.4,40],[.9,30],[1.3,18],[2,9],[5,2.7],[23,.3]], medium: [[.2,48],[.6,26],[1.5,15],[4,8],[12,2.6],[120,.4]], hard: [[.1,60],[.4,22],[2,11],[8,5],[40,1.7],[650,.3]], expert: [[0,78],[.5,12],[4,6],[20,3],[150,.9],[3000,.1]] };
  const TAROT = { easy: [[.6,30],[.9,30],[1.1,25],[1.5,12],[3,3]], medium: [[.2,28],[.7,30],[1.2,25],[2,13],[6,4]], hard: [[0,30],[.5,30],[1,22],[3,14],[12,4]], expert: [[0,55],[.5,20],[2,15],[6,8],[40,2]] };
  const BARS = { easy: [.3,.5,.6,.7,.8,.8,.9,.9,1,1,1,1.1,1.1,1.2,1.2,1.3,1.4,1.5,1.8,2.2], medium: [0,.1,.2,.3,.4,.4,.5,.6,.7,.8,.9,1,1.1,1.3,1.5,1.7,2,2.4,3,5], hard: [0,0,0,0,0,0,.1,.1,.2,.3,.4,.5,.7,1,1.2,1.5,2,3,6,12] };
  const barsTable = d => scale(BARS[d], Array(20).fill(1 / 20));
  function packsTable() {
    const t = [[0,62],[.1,20],[.3,11],[1,5],[3,1.7],[20,.3]], ev = sum(t.map(x => x[0] * x[1] / 100));
    return { mults: t.map(x => Math.round(x[0] * RTP / 5 / ev * 1000) / 1000), weights: t.map(x => x[1]) };
  }
  function diamondsTable() {
    const counts = [7, 210, 420, 2100, 3150, 8400, 2520], keys = ['five','four','full','three','twopair','pair','none'];
    const m = scale([50,5,4,3,2,.1,0], counts.map(c => c / 16807));
    return Object.fromEntries(keys.map((k, i) => [k, m[i]]));
  }

  const LINES = [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[1,0,1,2,1]];
  function lineWin(line, pay) {
    const sym = line.find(s => s !== 0) || 0;
    let n = 0; while (n < 5 && (line[n] === sym || line[n] === 0)) n++;
    let best = n >= 3 ? [pay[sym][n], n] : [0, 0];
    let wild = 0; while (wild < 5 && line[wild] === 0) wild++;
    if (wild >= 3 && pay[0][wild] > best[0]) best = [pay[0][wild], wild];
    return best;
  }
  const slotCache = {};
  function slotTable(g) {
    if (slotCache[g]) return slotCache[g];
    const c = { scarab: { w: [2,3,4,5,7,8,9,10], p3: [50,25,15,10,5,4,3,2] }, grimoire: { w: [2,2,4,6,7,8,9,10], p3: [60,40,18,9,5,4,3,2] }, samurai: { w: [3,3,4,5,6,8,9,10], p3: [40,25,14,10,6,4,3,2] } }[g];
    const total = sum(c.w), n = c.w.length, pay = c.p3.map(v => ({ 3: v, 4: v * 4, 5: v * 15 })), line = [0,0,0,0,0];
    let ev = 0;
    for (let i = 0; i < n ** 5; i++) {
      let x = i, p = 1;
      for (let r = 0; r < 5; r++) { const s = x % n; x = (x - s) / n; line[r] = s; p *= c.w[s] / total; }
      ev += p * lineWin(line, pay)[0];
    }
    pay.forEach(row => [3,4,5].forEach(k => row[k] = r2(row[k] * .96 / ev)));
    return slotCache[g] = { weights: c.w, pay };
  }

  const rankOf = c => c % 13 + 1;
  function bjValue(cards) {
    let t = 0, ace = false;
    for (const c of cards) { const v = Math.min(10, rankOf(c)); t += v; if (v === 1) ace = true; }
    return ace && t <= 11 ? t + 10 : t;
  }
  const POKER = { royal: 800, straightflush: 60, four: 22, full: 9, flush: 6, straight: 4, three: 3, twopair: 2, jacks: 1, none: 0 };
  function pokerRank(h) {
    const r = h.map(rankOf).sort((a, b) => a - b), cnt = {}; r.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
    const flush = new Set(h.map(c => Math.floor(c / 13))).size === 1;
    const e = Object.entries(cnt).sort((a, b) => b[1] - a[1]), v = e.map(x => x[1]);
    const royal = String(r) === '1,10,11,12,13', straight = v.length === 5 && (r[4] - r[0] === 4 || royal);
    if (straight && flush) return royal ? 'royal' : 'straightflush';
    if (v[0] === 4) return 'four';
    if (v[0] === 3 && v[1] === 2) return 'full';
    if (flush) return 'flush';
    if (straight) return 'straight';
    if (v[0] === 3) return 'three';
    if (v[0] === 2 && v[1] === 2) return 'twopair';
    if (v[0] === 2 && (+e[0][0] === 1 || +e[0][0] >= 11)) return 'jacks';
    return 'none';
  }

  const RED = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  function rouletteMult(k, n) {
    if (k[0] === 'n') return +k.slice(1) === n ? 36 : 0;
    if (n === 0) return 0;
    const two = { red: RED.includes(n), black: !RED.includes(n), even: n % 2 === 0, odd: n % 2 === 1, low: n <= 18, high: n >= 19 };
    if (k in two) return two[k] ? 2 : 0;
    return (k[0] === 'd' ? Math.floor((n - 1) / 12) + 1 : (n - 1) % 3 + 1) === +k[1] ? 3 : 0;
  }

  const DIFF = ['easy','medium','hard','expert'], RISKS = ['low','medium','high'];
  /** Renvoie [mise en centimes, gain en centimes, détails]. */
  function play(g, p, bet, cfg) {
    const diff = opt(p, 'difficulty', DIFF, 'medium'), risk = opt(p, 'risk', RISKS, 'medium');
    let mult = 0, d = {};
    switch (g) {
      case 'dice': {
        const over = !!(p.over ?? true), t = Math.round(num(p, 'target', 2, 98, 50.5) * 100), roll = rng.int(10000);
        const chance = over ? 9999 - t : t, win = over ? roll > t : roll < t;
        mult = win ? Math.floor(RTP * 10000 / chance * 10000) / 10000 : 0; d = { roll: roll / 100, win }; break;
      }
      case 'primedice': {
        const lo = Math.round(num(p, 'low', 0, 99, 25) * 100), hi = Math.round(num(p, 'high', 1, 99.99, 75) * 100);
        if (hi - lo < 100) fail('Plage trop étroite');
        const inside = !!(p.inside ?? true), n = hi - lo + 1, chance = inside ? n : 10000 - n;
        if (chance < 100 || chance > 9800) fail('La chance de gain doit être entre 1 % et 98 %');
        const roll = rng.int(10000), win = (roll >= lo && roll <= hi) === inside;
        mult = win ? Math.floor(RTP * 10000 / chance * 10000) / 10000 : 0; d = { roll: roll / 100, win }; break;
      }
      case 'limbo': case 'slide': case 'drill': {
        const t = f2(num(p, 'target', 1.01, 10000, 2)), res = crashPoint();
        mult = res >= t ? t : 0; d = { result: res, target: t, win: res >= t }; break;
      }
      case 'plinko': {
        const rows = Math.floor(num(p, 'rows', 8, 16, 12)), path = range(1, rows).map(() => rng.int(2)), slot = sum(path);
        mult = cfg.plinko[risk][rows][slot]; d = { path, slot }; break;
      }
      case 'keno': {
        const picks = [...new Set((p.picks || []).map(Number))];
        if (picks.length < 1 || picks.length > 10 || picks.some(x => x < 1 || x > 40)) fail('Choisissez entre 1 et 10 numéros');
        const drawn = rng.shuffle(range(1, 40)).slice(0, 10), hits = picks.filter(x => drawn.includes(x)).length;
        mult = cfg.keno[risk][picks.length][hits]; d = { drawn, hits }; break;
      }
      case 'wheel': {
        const n = opt(p, 'segments', [10,20,30,40,50], 30), i = rng.int(n);
        mult = cfg.wheel[risk][n][i]; d = { index: i }; break;
      }
      case 'roulette': {
        const bets = Object.entries(p.bets || {}).map(([k, a]) => [k, Math.round(a * 100)]);
        if (!bets.length) fail('Placez au moins un jeton');
        if (bets.some(([k, c]) => !/^(n([0-9]|[12][0-9]|3[0-6])|red|black|even|odd|low|high|d[123]|c[123])$/.test(k) || !(c >= 10 && c <= 1000000))) fail('Jeton de roulette hors limites');
        const n = rng.int(37);
        return [sum(bets.map(b => b[1])), sum(bets.map(([k, c]) => c * rouletteMult(k, n))), { number: n }];
      }
      case 'baccarat': {
        const side = opt(p, 'side', ['player','banker','tie'], 'player'), draw = () => rng.int(52);
        const pt = c => rankOf(c) >= 10 ? 0 : rankOf(c), val = h => sum(h.map(pt)) % 10;
        const P = [draw(), draw()], B = [draw(), draw()];
        if (val(P) < 8 && val(B) < 8) {
          let third = null;
          if (val(P) <= 5) { const c = draw(); P.push(c); third = pt(c); }
          const b = val(B);
          const hit = third === null ? b <= 5 : (b <= 2 || (b === 3 && third !== 8) || (b === 4 && third >= 2 && third <= 7) || (b === 5 && third >= 4 && third <= 7) || (b === 6 && (third === 6 || third === 7)));
          if (hit) B.push(draw());
        }
        const winner = val(P) > val(B) ? 'player' : val(P) < val(B) ? 'banker' : 'tie';
        if (side === winner) mult = { player: 2, banker: 1.95, tie: 9 }[side]; else if (winner === 'tie') mult = 1;
        d = { player: P, banker: B, pv: val(P), bv: val(B), winner }; break;
      }
      case 'diamonds': {
        const gems = range(1, 5).map(() => rng.int(7)), c = {}; gems.forEach(x => c[x] = (c[x] || 0) + 1);
        const v = Object.values(c).sort((a, b) => b - a).concat(0);
        const k = v[0] === 5 ? 'five' : v[0] === 4 ? 'four' : v[0] === 3 && v[1] === 2 ? 'full' : v[0] === 3 ? 'three' : v[0] === 2 && v[1] === 2 ? 'twopair' : v[0] === 2 ? 'pair' : 'none';
        mult = cfg.diamonds[k]; d = { gems, combo: k }; break;
      }
      case 'darts': { const t = cfg.darts[diff], ring = rng.weighted(t.weights); mult = t.mults[ring]; d = { ring, angle: rng.float(), depth: rng.float() }; break; }
      case 'cases': {
        const t = cfg.cases[diff], i = rng.weighted(t.weights), strip = range(1, 40).map(() => rng.weighted(t.weights));
        strip[34] = i; mult = t.mults[i]; d = { strip, win: 34 }; break;
      }
      case 'tarot': { const t = cfg.tarot[diff], cards = range(1, 3).map(() => rng.weighted(t.weights)); mult = f2(cards.reduce((m, i) => m * t.mults[i], 1)); d = { cards }; break; }
      case 'packs': { const t = cfg.packs, cards = range(1, 5).map(() => rng.weighted(t.weights)); mult = f2(sum(cards.map(i => t.mults[i]))); d = { cards }; break; }
      case 'bars': {
        const sel = [...new Set((p.picks || []).map(Number))];
        if (sel.length < 1 || sel.length > 5 || sel.some(x => x < 0 || x > 19)) fail('Choisissez 1 à 5 barres');
        const values = rng.shuffle(barsTable(opt(p, 'difficulty', ['easy','medium','hard'], 'medium')));
        mult = f2(sum(sel.map(i => values[i])) / sel.length); d = { values }; break;
      }
      case 'scarab': case 'grimoire': case 'samurai': {
        const t = cfg.slots[g], grid = range(0, 4).map(() => range(0, 2).map(() => rng.weighted(t.weights))), wins = [];
        LINES.forEach((ln, li) => { const [m, len] = lineWin(ln.map((y, r) => grid[r][y]), t.pay); if (m > 0) { wins.push({ line: li, len, mult: r2(m / 10) }); mult += m / 10; } });
        mult = f2(mult); d = { grid, wins }; break;
      }
      default: fail('Jeu inconnu');
    }
    return [bet, Math.floor(bet * mult + 1e-6), d];
  }

  /* ----- Jeux à plusieurs étapes ----- */
  const TOWER = { easy: [4,3], medium: [3,2], hard: [2,1], expert: [3,1], master: [4,1] };
  const RISK_COUNT = { easy: 1, medium: 3, hard: 5, expert: 10 };
  const SNAKES = { easy: [7], medium: [6,7], hard: [6,7,8], expert: [5,6,7,8] };
  const K = .15, diceProb = s => (6 - Math.abs(s - 7)) / 36;
  function snakesTable(d) {
    const bad = SNAKES[d], good = range(2, 12).filter(s => !bad.includes(s));
    const surv = sum(good.map(diceProb)), ws = sum(good.map(s => diceProb(s) * (1 / diceProb(s)) ** .8));
    return Object.fromEntries(range(2, 12).map(s => [s, bad.includes(s) ? 0 : Math.round((1 + (1 - surv) / ws * (1 / diceProb(s)) ** .8) * 1000) / 1000]));
  }
  const surviveMult = (n, bad, k) => { let p = 1; for (let i = 0; i < k; i++) p *= (n - bad - i) / (n - i); return f2(RTP / p); };

  function start(g, p) {
    const diff = opt(p, 'difficulty', [...DIFF, 'master'], 'medium'), rdiff = diff === 'master' ? 'expert' : diff;
    const s = { mult: 1, steps: 0, over: false, won: false }, d = () => rng.int(52);
    switch (g) {
      case 'mines': { const m = Math.floor(num(p, 'mines', 1, 24, 3)); return Object.assign(s, { mines: m, bombs: rng.shuffle(range(0, 24)).slice(0, m), open: [] }); }
      case 'tower': { const [cols, safe] = TOWER[diff]; return Object.assign(s, { difficulty: diff, cols, safe: range(0, 8).map(() => rng.shuffle(range(0, cols - 1)).slice(0, safe)), picks: [] }); }
      case 'chicken': case 'pump': { const n = g === 'chicken' ? 20 : 25, bad = RISK_COUNT[rdiff]; return Object.assign(s, { difficulty: rdiff, n, bad, trap: Math.min(...rng.shuffle(range(0, n - 1)).slice(0, bad)) }); }
      case 'moles': return Object.assign(s, { moles: Math.floor(num(p, 'moles', 1, 6, 4)), last: null });
      case 'flip': case 'rps': return Object.assign(s, { last: null, history: [] });
      case 'hilo': { const c = d(); return Object.assign(s, { card: c, history: [{ c, a: 'start' }] }); }
      case 'snakes': return Object.assign(s, { difficulty: rdiff, pos: 0, dice: null, raw: RTP });
      case 'blackjack': return Object.assign(s, { hands: [{ cards: [d(), d()], mult: 1, done: false }], active: 0, dealer: [d(), d()] });
      case 'videopoker': { const deck = rng.shuffle(range(0, 51)); return Object.assign(s, { cards: deck.slice(0, 5), deck: deck.slice(5, 10), rank: null }); }
      case 'crash': { const auto = parseFloat(p.auto) || 0; return Object.assign(s, { point: crashPoint(), auto: auto >= 1.01 ? f2(auto) : 0, start: Date.now() }); }
      default: fail('Jeu inconnu');
    }
  }
  function hiloProbs(card) {
    const r = rankOf(card);
    if (r === 1) return { hi: 12 / 13, lo: 1 / 13 };
    if (r === 13) return { hi: 1 / 13, lo: 12 / 13 };
    return { hi: (14 - r) / 13, lo: r / 13 };
  }
  function hiloWins(from, to, dir) {
    const a = rankOf(from), b = rankOf(to);
    if (a === 1) return dir === 'hi' ? b > 1 : b === 1;
    if (a === 13) return dir === 'lo' ? b < 13 : b === 13;
    return dir === 'hi' ? b >= a : b <= a;
  }
  function bjSettle(s) {
    const live = s.hands.some(h => bjValue(h.cards) <= 21);
    const natural = s.hands.length === 1 && s.hands[0].cards.length === 2 && bjValue(s.hands[0].cards) === 21;
    const dNat = s.dealer.length === 2 && bjValue(s.dealer) === 21;
    if (live && !natural) while (bjValue(s.dealer) < 17) s.dealer.push(rng.int(52));
    const dv = bjValue(s.dealer); let total = 0;
    for (const h of s.hands) {
      const v = bjValue(h.cards);
      h.result = v > 21 ? 0 : natural ? (dNat ? 1 : 2.5) : dNat ? 0 : (dv > 21 || v > dv) ? 2 : v === dv ? 1 : 0;
      h.done = true; total += h.result * h.mult;
    }
    s.over = true; s.mult = total; s.won = total > 0;
  }
  /** Applique un coup ; renvoie le supplément de mise (doubler / séparer). */
  function move(g, s, mv) {
    const a = String(mv.op || '');
    const lose = () => { s.over = true; s.won = false; s.mult = 0; };
    const win = (m, final) => { s.steps++; s.mult = m; if (final) { s.over = true; s.won = true; } };
    const cell = max => { const c = Number(mv.cell ?? -1); if (!Number.isInteger(c) || c < 0 || c >= max) fail('Case invalide'); return c; };
    switch (g) {
      case 'mines': { const c = cell(25); if (s.open.includes(c)) fail('Case invalide'); s.open.push(c);
        s.bombs.includes(c) ? lose() : win(surviveMult(25, s.mines, s.open.length), s.open.length === 25 - s.mines); break; }
      case 'tower': { const row = s.picks.length, c = cell(s.cols); s.picks.push(c);
        !s.safe[row].includes(c) ? lose() : win(f2(RTP * (s.cols / s.safe[row].length) ** (row + 1)), row === 8); break; }
      case 'chicken': case 'pump':
        if (s.steps === s.trap) { s.steps++; lose(); } else win(surviveMult(s.n, s.bad, s.steps + 1), s.steps + 1 === s.n - s.bad);
        break;
      case 'moles': { const c = cell(7), up = rng.shuffle(range(0, 6)).slice(0, s.moles); s.last = { up, cell: c };
        !up.includes(c) ? lose() : win(f2(RTP * (7 / s.moles) ** (s.steps + 1)), s.steps + 1 >= 15); break; }
      case 'flip': { if (a !== 'heads' && a !== 'tails') fail('Choix invalide'); const r = rng.int(2) ? 'heads' : 'tails'; s.last = r; s.history.push(r);
        r !== a ? lose() : win(f2(RTP * 2 ** (s.steps + 1)), s.steps + 1 >= 20); break; }
      case 'rps': { const all = ['rock','paper','scissors'], i = all.indexOf(a); if (i < 0) fail('Choix invalide');
        const house = rng.int(3), diff = (i - house + 3) % 3; s.last = { you: a, house: all[house], res: ['tie','win','lose'][diff] };
        if (diff === 2) lose(); else if (diff === 1) win(f2(RTP * 2 ** (s.steps + 1)), s.steps + 1 >= 20); break; }
      case 'hilo': { if (!['hi','lo','skip'].includes(a)) fail('Choix invalide'); const n = rng.int(52), from = s.card; s.card = n;
        if (a === 'skip') { if (s.history.length > 40) fail('Trop de cartes passées'); s.history.push({ c: n, a }); break; }
        s.history.push({ c: n, a });
        if (!hiloWins(from, n, a)) lose(); else { s.raw = (s.raw || RTP) / hiloProbs(from)[a]; win(f2(s.raw), s.raw > 1e5); } break; }
      case 'snakes': { const d = [rng.int(6) + 1, rng.int(6) + 1], t = d[0] + d[1], m = snakesTable(s.difficulty)[t]; s.dice = d; s.pos = t;
        if (!m) lose(); else { s.raw *= m; win(f2(s.raw), s.steps + 1 >= 12); } break; }
      case 'blackjack': {
        const h = s.hands[s.active]; let extra = 0;
        if (a === 'hit') { h.cards.push(rng.int(52)); if (bjValue(h.cards) >= 21) h.done = true; }
        else if (a === 'stand') h.done = true;
        else if (a === 'double' && h.cards.length === 2) { h.cards.push(rng.int(52)); h.mult = 2; h.done = true; extra = 1; }
        else if (a === 'split' && s.hands.length === 1 && h.cards.length === 2 && Math.min(10, rankOf(h.cards[0])) === Math.min(10, rankOf(h.cards[1]))) {
          const [c1, c2] = h.cards;
          s.hands = [c1, c2].map(c => ({ cards: [c, rng.int(52)], mult: 1, done: false }));
          s.hands.forEach(x => { if (bjValue(x.cards) === 21 || rankOf(c1) === 1) x.done = true; }); extra = 1;
        } else fail('Action impossible');
        while (s.active < s.hands.length && s.hands[s.active].done) s.active++;
        if (s.active >= s.hands.length) bjSettle(s);
        return extra * s.bet;
      }
      case 'videopoker': { if (a !== 'draw') fail('Action impossible'); const hold = (mv.hold || []).map(Number); let k = 0;
        for (let i = 0; i < 5; i++) if (!hold.includes(i)) s.cards[i] = s.deck[k++];
        s.rank = pokerRank(s.cards); s.mult = POKER[s.rank]; s.over = true; s.won = s.mult > 0; s.held = hold; break; }
      case 'crash': {
        if (a !== 'status' && a !== 'cashout') fail('Action impossible');
        const now = f2(Math.exp(K * (Date.now() - s.start) / 1000));
        if (s.auto && s.auto <= s.point && now >= s.auto) { s.mult = s.auto; s.over = s.won = true; }
        else if (now >= s.point) lose();
        else if (a === 'cashout') { s.mult = now; s.over = s.won = true; }
        break;
      }
    }
    return 0;
  }
  function view(g, s) {
    const v = structuredClone(s); delete v.raw;
    if (!s.over) { delete v.bombs; delete v.safe; delete v.trap; delete v.deck; delete v.point; if (g === 'blackjack') v.dealer = [s.dealer[0]]; }
    if (g === 'crash') { v.elapsed = (Date.now() - s.start) / 1000; delete v.start; }
    if (g === 'hilo') v.probs = hiloProbs(s.card);
    if (g === 'blackjack') { v.hands.forEach(h => h.value = bjValue(h.cards)); v.dealerValue = bjValue(v.dealer); }
    return v;
  }
  function config() {
    const c = { plinko: {}, keno: {}, wheel: {}, darts: {}, cases: {}, tarot: {}, snakes: {}, slots: {}, tower: TOWER, images: {}, packs: packsTable(), diamonds: diamondsTable(), poker: POKER, lines: LINES };
    for (const r of RISKS) {
      c.plinko[r] = {}; c.keno[r] = {}; c.wheel[r] = {};
      for (const n of range(8, 16)) c.plinko[r][n] = plinkoTable(n, r);
      for (const n of range(1, 10)) c.keno[r][n] = kenoTable(n, r);
      for (const n of [10,20,30,40,50]) c.wheel[r][n] = wheelTable(n, r);
    }
    for (const d of DIFF) { c.darts[d] = weighted(DARTS[d]); c.cases[d] = weighted(CASES[d]); c.tarot[d] = weighted(TAROT[d], RTP ** (1 / 3)); c.snakes[d] = snakesTable(d); }
    for (const g of ['scarab','grimoire','samurai']) c.slots[g] = slotTable(g);
    return c;
  }
  const INSTANT = ['dice','primedice','limbo','slide','drill','plinko','keno','wheel','roulette','baccarat','diamonds','darts','bars','tarot','cases','packs','scarab','grimoire','samurai'];
  const PROGRESSIVE = ['mines','tower','chicken','pump','moles','flip','rps','hilo','snakes','blackjack','videopoker','crash'];
  return { INSTANT, PROGRESSIVE, play, start, move, view, config, bjValue, bjSettle, pokerRank, hiloProbs, rankOf };
})();
