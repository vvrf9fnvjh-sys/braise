'use strict';
/* ---------------- Catalogue ---------------- */
const GAMES = [
  // id, nom, catégorie, icône, couleurs
  ['dice','Dice','arcade','dice','#562a83','#1b0d29'], ['limbo','Limbo','arcade','rocket','#f8c06c','#4f3d22'],
  ['crash','Crash','arcade','chart','#d45321','#431a0a'], ['mines','Mines','arcade','bomb','#277ac7','#0c273f'],
  ['plinko','Plinko','arcade','drop','#ea5a91','#4a1c2e'], ['keno','Keno','table','grid','#1992a2','#082e33'],
  ['blackjack','Blackjack','cartes','cards','#1f8554','#092a1a'], ['roulette','Roulette','table','wheel','#931d2f','#2f090f'],
  ['baccarat','Baccarat','cartes','crown','#a05828','#331c0c'], ['hilo','Hi-Lo','cartes','up','#267f42','#0c2815'],
  ['videopoker','Vidéo Poker','cartes','spade','#1e3163','#090f1f'], ['wheel','Wheel','table','wheel','#f7c43e','#4f3e13'],
  ['tower','Dragon Tower','arcade','egg','#e69d70','#493223'], ['diamonds','Diamonds','arcade','gem','#1ea5c2','#09343e'],
  ['chicken','Chicken','arcade','bird','#a7874b','#352b18'], ['pump','Pump','arcade','drop','#cf2f73','#420f24'],
  ['flip','Flip','classique','coin','#bd4e44','#3c1815'], ['rps','Pierre Feuille Ciseaux','classique','hand','#2fa0bd','#0f333c'],
  ['snakes','Snakes','arcade','snake','#42b188','#15382b'], ['darts','Darts','classique','target','#4365ce','#152041'],
  ['slide','Slide','arcade','bolt','#2d2564','#0e0b20'], ['drill','Drill','arcade','drill','#86512e','#2a190e'],
  ['moles','Taupes','classique','target','#f7a63e','#4f3513'], ['bars','Bars','classique','bars','#151845','#060716'],
  ['tarot','Tarot','cartes','moon','#30275d','#0f0c1d'], ['cases','Cases','classique','box','#ac482e','#37170e'],
  ['packs','Packs','cartes','cards','#227da7','#0b2835'], ['primedice','Prime Dice','classique','dice','#319b62','#0f311f'],
  ['scarab','Scarabée d’or','slots','shield','#af7f4f','#382819'], ['grimoire','Grimoire Ancien','slots','star','#4c203e','#180a13'],
  ['samurai','Lame d’Azur','slots','bolt','#122645','#050c16']
].map(([id, name, cat, ic, c1, c2]) => ({ id, name, cat, ic, c1, c2 }));
const GAME = Object.fromEntries(GAMES.map(g => [g.id, g]));

/* ---------------- Contrôles ---------------- */
const DIFF = [['easy','Facile'],['medium','Moyen'],['hard','Difficile'],['expert','Expert']];
const RISK = [['low','Faible'],['medium','Moyen'],['high','Élevé']];
const fSelect = (name, label, opts, val) => `<label class="f">${label}<select name="${name}">${opts.map(([v, t]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
const fNum = (name, label, val, step = '0.01', min = '1.01') => `<label class="f">${label}<input type="number" inputmode="decimal" name="${name}" value="${val}" step="${step}" min="${min}"></label>`;
const fRange = (name, label, min, max, val) => `<label class="f">${label}<span class="range"><input type="range" name="${name}" min="${min}" max="${max}" value="${val}"><output>${val}</output></span></label>`;

function betField() {
  return `<label class="f">Mise (\ue0b5)<span class="betrow"><input type="number" inputmode="decimal" name="bet" min="0.1" step="0.1" value="${App.lastBet}">
    <button type="button" data-bet="half">½</button><button type="button" data-bet="double">2×</button><button type="button" data-bet="max">Max</button></span></label>`;
}

function makeContext(game, root) {
  const panel = $('.panel', root), stage = $('.stage', root);
  const ctx = {
    game, panel, stage, alive: true, timers: [],
    cfg: App.config,
    val(n) { const e = panel.querySelector(`[name="${n}"]`); return e ? e.value : undefined; },
    bet() { const b = Math.round(parseFloat(String(ctx.val('bet')).replace(',', '.')) * 100) / 100; if (!(b >= 0.1)) throw new Error('Mise minimale : 0,10 Braise'); App.lastBet = b; return b; },
    on(sel, ev, fn) { root.addEventListener(ev, e => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(t, e); }); },
    history(mult, win) {
      const bar = $('.hist', root); bar.prepend(h(`<span class="pill ${win ? 'w' : ''}">${fx(mult)}</span>`));
      while (bar.children.length > 14) bar.lastChild.remove();
    },
    outcome(r) {
      if (!ctx.alive) return;
      const win = r.payout > r.bet;
      if (r.tour != null) tourScore(r.tour);
      ctx.history(r.mult, win);
      $('.pop', root)?.remove();
      if (r.payout > 0 && r.mult >= 1) {
        const pop = h(`<div class="pop ${win ? '' : 'even'}"><b>${fx(r.mult)}</b><span>${money(r.payout)}</span></div>`);
        $('.board', root).append(pop);
        if (win) { Sound.win(); burst(pop, r.mult >= 10 ? 70 : 24); if (r.mult >= 3) offerShare(root, game.name, r.mult, r.payout); }
        setTimeout(() => pop.remove(), 2200);
      } else Sound.lose();
    }
  };
  ctx.on('[data-bet]', 'click', b => {
    const i = panel.querySelector('[name="bet"]'); let v = parseFloat(i.value) || 0.1;
    v = b.dataset.bet === 'half' ? v / 2 : b.dataset.bet === 'double' ? v * 2 : App.me.balance;
    i.value = Math.max(0.1, Math.min(10000, Math.floor(v * 100) / 100)); Sound.click();
  });
  ctx.on('input[type=range]', 'input', r => { r.nextElementSibling.textContent = r.value; });
  return ctx;
}

/* ---------------- Jeux à un tour (avec mode automatique) ---------------- */
function instant(ctx, { fields = '', stage, params = () => ({}), animate, noBet = false, label = 'Parier', parallel = false }) {
  ctx.panel.innerHTML = `${noBet ? '' : betField()}${fields}
    <button class="btn go" data-go>${label}</button>
    ${parallel ? '' : '<div class="auto"><label class="f">Paris automatiques<input type="number" name="auto" value="10" min="2" max="100" step="1"></label><button class="btn ghost" data-auto>Lancer en auto</button></div>'}`;
  ctx.stage.innerHTML = stage;
  const go = $('[data-go]', ctx.panel), autoBtn = $('[data-auto]', ctx.panel);
  let busy = false, auto = 0;
  async function once() {
    const data = { game: ctx.game.id, params: params() };
    if (!noBet) data.bet = ctx.bet();
    const res = await api('play', data);
    App.hold(res.result.payout); App.setBalance(res.balance);
    try { if (ctx.alive) await animate(res.data, res.result); }
    finally { App.release(res.result.payout); }
    ctx.outcome(res.result);
  }
  async function run() {
    if (busy && !parallel) return;
    busy = true; if (!parallel) go.disabled = true; Sound.click();
    try { await once(); } catch (e) { oops(e); auto = 0; }
    busy = false; go.disabled = false;
  }
  go.onclick = run;
  if (autoBtn) autoBtn.onclick = async () => {
    if (auto) { auto = 0; return; }
    if (busy) return;
    auto = Math.max(1, Math.min(100, parseInt(ctx.val('auto')) || 10));
    autoBtn.classList.add('stop'); go.disabled = true;
    while (auto > 0 && ctx.alive) {
      autoBtn.textContent = `Arrêter (${auto})`;
      busy = true;
      try { await once(); } catch (e) { oops(e); break; }
      busy = false; auto--;
      await sleep(350);
    }
    auto = 0; busy = false; go.disabled = false; autoBtn.classList.remove('stop'); autoBtn.textContent = 'Lancer en auto';
  };
}

/* ---------------- Jeux à plusieurs étapes ---------------- */
function rounds(ctx, { fields = '', stage, params = () => ({}), draw, cashable = true, extra = '' }) {
  ctx.panel.innerHTML = `${betField()}${fields}
    <button class="btn go" data-start>Parier</button>
    ${cashable ? '<button class="btn cash" data-cash hidden>Encaisser</button>' : ''}<div class="actions">${extra}</div>`;
  ctx.stage.innerHTML = stage;
  let round = null, busy = false;
  const start = $('[data-start]', ctx.panel), cash = $('[data-cash]', ctx.panel);
  function paint(r, fresh) {
    round = r;
    const live = !!r && !r.over;
    start.hidden = live;
    $$('input,select,[data-bet]', ctx.panel).forEach(e => e.disabled = live);
    if (cash) { cash.hidden = !live || r.steps < 1; if (live && r.steps) cash.innerHTML = `Encaisser ${money(Math.floor(r.bet * r.mult * 100) / 100)}`; }
    draw(r, fresh);
  }
  let turn = 0;
  async function send(move, data = {}, now = false) {      // now : passe devant une vérification en cours, dont la réponse est alors ignorée
    if (busy && !now) return; busy = true;
    const mine = now ? ++turn : turn; if (move.op === 'start') start.disabled = true;
    try {
      const res = await api('round', { game: ctx.game.id, move, ...data });
      if (mine !== turn && !res.round?.over) return;             // dépassée, sauf si elle annonce la fin de la partie
      if (now && !res.round) return;                             // déjà réglée par la vérification en cours, qui va répondre
      App.setBalance(res.balance);
      if (ctx.alive) { paint(res.round, move.op === 'start'); if (res.result) ctx.outcome(res.result); }
    } catch (e) { if (mine === turn) oops(e); }
    finally { if (mine === turn) { busy = false; start.disabled = false; } }
  }
  start.onclick = () => { try { Sound.click(); send({ op: 'start' }, { bet: ctx.bet(), params: params() }); } catch (e) { oops(e); } };
  if (cash) cash.onclick = () => send({ op: 'cashout' });
  draw(null);
  send({ op: 'get' });   // reprend une partie interrompue
  return { send, get round() { return round; }, get live() { return !!round && !round.over; } };
}

const G = {};

/* ---- Dice ---- */
G.dice = ctx => {
  let over = true;
  instant(ctx, {
    stage: `<div class="dice"><div class="bigroll">50,00</div>
      <div class="track"><div class="bar"></div><div class="marker" style="left:50%"></div><input type="range" name="target" min="2" max="98" step="0.5" value="50.5"></div>
      <div class="scale"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
      <div class="info"><div>Multiplicateur<b data-m></b></div><button class="btn ghost" data-over></button><div>Chance<b data-c></b></div></div></div>`,
    params: () => ({ over, target: +$('[name=target]', ctx.stage).value }),
    async animate(d, r) {
      const m = $('.marker', ctx.stage), n = $('.bigroll', ctx.stage);
      m.style.left = d.roll + '%'; m.textContent = d.roll.toFixed(2);
      await sleep(350); n.textContent = d.roll.toFixed(2).replace('.', ',');
      n.className = 'bigroll ' + (d.win ? 'w' : 'l'); void n.offsetWidth; n.classList.add('bump');
    }
  });
  const upd = () => {
    const t = +$('[name=target]', ctx.stage).value, chance = over ? 99.99 - t : t;
    $('.bar', ctx.stage).style.background = `linear-gradient(90deg, ${over ? 'var(--lose)' : 'var(--win)'} ${t}%, ${over ? 'var(--win)' : 'var(--lose)'} ${t}%)`;
    $('[data-over]', ctx.stage).textContent = (over ? 'Au-dessus de ' : 'En dessous de ') + t.toFixed(2);
    $('[data-m]', ctx.stage).textContent = fx(Math.floor(99 / chance * 10000) / 10000, 4);
    $('[data-c]', ctx.stage).textContent = chance.toFixed(2) + ' %';
  };
  $('[name=target]', ctx.stage).oninput = upd;
  $('[data-over]', ctx.stage).onclick = () => { over = !over; upd(); };
  upd();
};

G.primedice = ctx => {
  instant(ctx, {
    fields: fNum('low', 'Début de plage', 25, '1', '0') + fNum('high', 'Fin de plage', 74.5, '1', '1') + fSelect('inside', 'Gagner si le tirage est', [[1, 'Dans la plage'], [0, 'Hors de la plage']], 1),
    stage: `<div class="dice"><div class="bigroll">00,00</div><div class="track"><div class="bar"></div><div class="marker" style="left:50%"></div></div>
      <div class="scale"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div><div class="info"><div>Multiplicateur<b data-m></b></div><div>Chance<b data-c></b></div></div></div>`,
    params: () => ({ low: +ctx.val('low'), high: +ctx.val('high'), inside: ctx.val('inside') === '1' }),
    async animate(d) {
      const n = $('.bigroll', ctx.stage), m = $('.marker', ctx.stage);
      m.style.left = d.roll + '%'; m.textContent = d.roll.toFixed(2);
      for (let i = 0; i < 12; i++) { n.textContent = (Math.random() * 100).toFixed(2); Sound.tick(); await sleep(30); }
      n.textContent = d.roll.toFixed(2).replace('.', ','); n.className = 'bigroll bump ' + (d.win ? 'w' : 'l');
    }
  });
  const upd = () => {
    const lo = Math.max(0, +ctx.val('low')), hi = Math.min(99.99, +ctx.val('high')), inside = ctx.val('inside') === '1';
    const n = Math.round((hi - lo) * 100) + 1, c = (inside ? n : 10000 - n) / 100, a = inside ? 'var(--win)' : 'var(--lose)', b = inside ? 'var(--lose)' : 'var(--win)';
    $('.bar', ctx.stage).style.background = `linear-gradient(90deg,${b} ${lo}%,${a} ${lo}% ${hi}%,${b} ${hi}%)`;
    const ok = c >= 1 && c <= 98;
    $('[data-m]', ctx.stage).textContent = ok ? fx(Math.floor(99 / c * 10000) / 10000, 4) : '—';
    $('[data-c]', ctx.stage).textContent = ok ? c.toFixed(2) + ' %' : 'invalide';
  };
  ctx.panel.addEventListener('input', upd); ctx.panel.addEventListener('change', upd); upd();
};

/* ---- Limbo / Slide / Drill : cible de multiplicateur ---- */
function targetGame(ctx, stage, animate) {
  instant(ctx, { fields: fNum('target', 'Multiplicateur cible', 2) + '<p class="hint">Chance de gain : <b data-ch>49,50 %</b></p>', stage, params: () => ({ target: +ctx.val('target') }), animate });
  ctx.panel.addEventListener('input', () => { const t = +ctx.val('target'); $('[data-ch]', ctx.panel).textContent = t >= 1.01 ? (99 / t).toFixed(2).replace('.', ',') + ' %' : '—'; });
}
async function countUp(el, to, ms) {
  const t0 = performance.now();
  return new Promise(done => (function f(t) {
    const k = Math.min(1, (t - t0) / ms);
    el.textContent = fx(Math.pow(to, k * k));
    k < 1 ? requestAnimationFrame(f) : done();
  })(t0));
}
G.limbo = ctx => targetGame(ctx, '<div class="limbo">' + obj('fusee', 'ship') + '<div class="huge">1,00×</div></div>', async d => {
  const n = $('.huge', ctx.stage), s = $('.ship', ctx.stage); n.className = 'huge';
  s.classList.remove('fly'); void s.offsetWidth; s.classList.add('fly');
  await countUp(n, d.result, 600); n.classList.add(d.win ? 'w' : 'l', 'bump');
});
G.slide = ctx => targetGame(ctx, '<div class="slide"><div class="needle"></div><div class="strip"></div></div>', async d => {
  const strip = $('.strip', ctx.stage), vals = Array.from({ length: 36 }, () => Math.max(1, Math.floor(99 / (1 - Math.random())) / 100));
  vals[30] = d.result;
  strip.innerHTML = vals.map(v => `<div class="tile ${v >= d.target ? 'w' : ''}">${fx(v)}</div>`).join('');
  strip.style.transition = 'none'; strip.style.transform = 'translateX(0)'; void strip.offsetWidth;
  const t = strip.children[30], off = t.offsetLeft + t.offsetWidth / 2 - strip.parentElement.clientWidth / 2;
  strip.style.transition = 'transform 2.2s cubic-bezier(.12,.75,.15,1)'; strip.style.transform = `translateX(${-off}px)`;
  for (let i = 0; i < 16; i++) { await sleep(60 + i * 9); Sound.tick(); }
  await sleep(300); t.classList.add('hit');
});
G.drill = ctx => targetGame(ctx, '<div class="drill"><div class="huge">1,00×</div><div class="shaft"><div class="bit">' + obj('foreuse') + '</div><div class="goal">Objectif</div></div></div>', async d => {
  const n = $('.huge', ctx.stage), bit = $('.bit', ctx.stage), goal = $('.goal', ctx.stage);
  const depth = m => Math.min(1, Math.log(m) / Math.log(d.target * 1.6)) * 78;
  goal.style.top = depth(d.target) + 14 + '%'; n.className = 'huge';
  bit.style.transition = 'none'; bit.style.top = '0'; void bit.offsetWidth;
  bit.style.transition = 'top .9s cubic-bezier(.5,0,.8,1)'; bit.style.top = depth(d.result) + '%'; bit.classList.add('spin');
  await countUp(n, d.result, 900); bit.classList.remove('spin'); n.classList.add(d.win ? 'w' : 'l', 'bump');
});

/* ---- Plinko ---- */
G.plinko = ctx => {
  let canvas, g, balls = [], raf = null, W = 600, H = 480, lit = {};
  const rows = () => +ctx.val('rows'), risk = () => ctx.val('risk');
  const geo = n => { const gap = W / (n + 2), top = 30, vh = (H - 80) / n; return { gap, top, vh, x: (row, pos) => W / 2 + (pos - row / 2) * gap }; };
  function frame(now) {
    const n = rows(), k = geo(n), table = ctx.cfg.plinko[risk()][n];
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#cfd8ea';
    for (let r = 0; r < n; r++) for (let i = 0; i <= r + 2; i++) { g.beginPath(); g.arc(k.x(r + 2, i), k.top + r * k.vh, Math.max(2, k.gap * .08), 0, 7); g.fill(); }
    table.forEach((m, i) => {
      const x = k.x(n, i), y = H - 40 + (lit[i] > now ? 5 : 0), d = Math.abs(i - n / 2) / (n / 2);
      g.fillStyle = `hsl(${45 - d * 45} 95% ${lit[i] > now ? 70 : 52}%)`;
      g.beginPath(); g.roundRect(x - k.gap * .46, y, k.gap * .92, 26, 5); g.fill();
      g.fillStyle = '#1a1205'; g.font = `700 ${Math.min(13, k.gap * .34)}px system-ui`; g.textAlign = 'center';
      g.fillText(m >= 100 ? Math.round(m) : m, x, y + 17);
    });
    balls = balls.filter(b => {
      const t = Math.max(0, (now - b.t0) / 130), row = Math.min(n, Math.floor(t)), f = t - row;
      if (t >= n + 1) { lit[b.slot] = now + 220; Sound.tick(); b.done(); return false; }
      const pos = b.path.slice(0, row).reduce((a, c) => a + c, 0);
      const x0 = k.x(row, pos), x1 = row < n ? k.x(row + 1, pos + b.path[row]) : x0;
      const x = x0 + (x1 - x0) * f, y = k.top + (row - 1) * k.vh + k.vh * f - Math.sin(f * Math.PI) * k.vh * .45;
      const R = Math.max(5, k.gap * .22), shine = g.createRadialGradient(x - R * .35, y - R * .4, R * .1, x, y, R); shine.addColorStop(0, '#fff6d8'); shine.addColorStop(.4, '#ffc23d'); shine.addColorStop(1, '#a45a00');
      g.fillStyle = shine; g.shadowColor = '#ffb13d'; g.shadowBlur = 12; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.shadowBlur = 0;
      return true;
    });
    raf = ctx.alive ? requestAnimationFrame(frame) : null;
  }
  instant(ctx, {
    fields: fSelect('risk', 'Risque', RISK, 'medium') + fSelect('rows', 'Rangées', [8,9,10,11,12,13,14,15,16].map(v => [v, v]), 12),
    stage: `<canvas width="${W}" height="${H}"></canvas>`, parallel: true, label: 'Lâcher une bille',
    params: () => ({ rows: rows(), risk: risk() }),
    animate: d => new Promise(done => { balls.push({ ...d, t0: performance.now(), done }); $$('select', ctx.panel).forEach(s => s.disabled = true);
      const check = setInterval(() => { if (!balls.length || !ctx.alive) { clearInterval(check); $$('select', ctx.panel).forEach(s => s.disabled = false); } }, 300); })
  });
  canvas = $('canvas', ctx.stage); g = canvas.getContext('2d'); raf = requestAnimationFrame(frame);
};

/* ---- Keno ---- */
G.keno = ctx => {
  const picks = new Set();
  instant(ctx, {
    fields: fSelect('risk', 'Risque', RISK, 'medium') + '<div class="row"><button class="btn ghost" data-rand>Au hasard</button><button class="btn ghost" data-clear>Effacer</button></div>',
    stage: `<div class="keno"><div class="kgrid">${Array.from({ length: 40 }, (_, i) => `<button data-n="${i + 1}">${i + 1}</button>`).join('')}</div><div class="paytable"></div></div>`,
    params: () => ({ picks: [...picks], risk: ctx.val('risk') }),
    async animate(d) {
      $$('[data-n]', ctx.stage).forEach(b => b.classList.remove('hit', 'miss'));
      for (const n of d.drawn) { $(`[data-n="${n}"]`, ctx.stage).classList.add(picks.has(n) ? 'hit' : 'miss'); picks.has(n) ? Sound.tone(700, .08) : Sound.tick(); await sleep(90); }
    }
  });
  const table = () => {
    $('.paytable', ctx.stage).innerHTML = picks.size ? ctx.cfg.keno[ctx.val('risk')][picks.size].map((m, i) => `<span><small>${i} bons</small>${fx(m)}</span>`).join('') : '<em>Choisissez jusqu’à 10 numéros</em>';
  };
  const reset = () => { $$('[data-n]', ctx.stage).forEach(b => { b.className = picks.has(+b.dataset.n) ? 'sel' : ''; }); table(); };
  ctx.on('[data-n]', 'click', b => { const n = +b.dataset.n; picks.has(n) ? picks.delete(n) : picks.size < 10 && picks.add(n); Sound.click(); reset(); });
  ctx.on('[data-rand]', 'click', () => { picks.clear(); while (picks.size < 10) picks.add(1 + Math.floor(Math.random() * 40)); reset(); });
  ctx.on('[data-clear]', 'click', () => { picks.clear(); reset(); });
  $('[name=risk]', ctx.panel).onchange = table; table();
};

/* ---- Wheel ---- */
G.wheel = ctx => {
  let rot = 0;
  const tbl = () => ctx.cfg.wheel[ctx.val('risk')][ctx.val('segments')];
  const color = m => m === 0 ? '#2b3447' : m < 1.3 ? '#7ee787' : m < 1.6 ? '#4cc9f0' : m < 2.5 ? '#b86bff' : m < 4 ? '#f5c542' : '#ff4d6d';
  instant(ctx, {
    fields: fSelect('risk', 'Risque', RISK, 'medium') + fSelect('segments', 'Segments', [10,20,30,40,50].map(v => [v, v]), 30),
    stage: '<div class="wheelbox"><div class="pointer"></div><canvas width="600" height="600"></canvas><div class="hub">?</div></div><div class="legend"></div>',
    params: () => ({ risk: ctx.val('risk'), segments: +ctx.val('segments') }),
    async animate(d) {
      const c = $('canvas', ctx.stage), n = tbl().length, a = 360 / n;
      $('.hub', ctx.stage).textContent = '…';
      rot += 360 * 4 + ((-(d.index + .5) * a - rot) % 360 + 360) % 360;
      c.style.transform = `rotate(${rot}deg)`;
      for (let i = 0; i < 20; i++) { await sleep(70 + i * 7); Sound.tick(); }
      await sleep(350); $('.hub', ctx.stage).textContent = fx(tbl()[d.index]);
    }
  });
  const paint = () => {
    const c = $('canvas', ctx.stage).getContext('2d'), t = tbl(), a = Math.PI * 2 / t.length;
    c.clearRect(0, 0, 600, 600);
    t.forEach((m, i) => { c.beginPath(); c.arc(300, 300, 270, i * a - Math.PI / 2, (i + 1) * a - Math.PI / 2); c.lineWidth = 46; c.strokeStyle = color(m); c.stroke();
      c.beginPath(); c.arc(300, 300, 270, i * a - Math.PI / 2 - .004, i * a - Math.PI / 2 + .004); c.strokeStyle = '#121720'; c.stroke(); });
    $('.legend', ctx.stage).innerHTML = [...new Set(t)].sort((x, y) => x - y).map(m => `<span style="border-color:${color(m)}">${fx(m)}</span>`).join('');
  };
  ctx.panel.addEventListener('change', paint); paint();
};

/* ---- Roulette ---- */
G.roulette = ctx => {
  const RED = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  const ORDER = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
  const bets = {}; let chip = 1, rot = 0;
  const col = n => n === 0 ? 'g' : RED.includes(n) ? 'r' : 'b';
  const cell = (k, label, cls = '') => `<button class="rc ${cls}" data-k="${k}">${label}<i></i></button>`;
  const nums = [];
  for (let c = 0; c < 12; c++) for (let r = 3; r >= 1; r--) { const n = c * 3 + r; nums.push(cell('n' + n, n, col(n))); }
  instant(ctx, {
    noBet: true, label: 'Lancer la bille',
    fields: `<div class="f">Valeur du jeton<div class="chips">${[0.1, 0.5, 1, 5, 25, 100].map(v => `<button type="button" data-chip="${v}" class="${v === 1 ? 'on' : ''}">${v}</button>`).join('')}</div></div>
      <p class="hint">Total sur le tapis : <b data-tot>0,00 \ue0b5</b></p><div class="row"><button class="btn ghost" data-x2>Doubler</button><button class="btn ghost" data-clear>Effacer</button></div>`,
    stage: `<div class="roul"><div class="rwheel"><div class="pointer"></div><canvas width="400" height="400"></canvas><div class="hub">?</div></div>
      <div class="table">${cell('n0', '0', 'g zero')}<div class="nums">${nums.join('')}</div>
      <div class="out3">${cell('c1', 'Colonne 1')}${cell('c2', 'Colonne 2')}${cell('c3', 'Colonne 3')}</div>
      <div class="dz">${cell('d1', '1 à 12')}${cell('d2', '13 à 24')}${cell('d3', '25 à 36')}</div>
      <div class="ev">${cell('low', '1–18')}${cell('even', 'Pair')}${cell('red', 'Rouge', 'r')}${cell('black', 'Noir', 'b')}${cell('odd', 'Impair')}${cell('high', '19–36')}</div></div></div>`,
    params: () => ({ bets }),
    async animate(d) {
      const c = $('canvas', ctx.stage), i = ORDER.indexOf(d.number), a = 360 / 37, hub = $('.hub', ctx.stage);
      hub.textContent = '…'; hub.className = 'hub';
      rot += 360 * 5 + ((-(i + .5) * a - rot) % 360 + 360) % 360; c.style.transform = `rotate(${rot}deg)`;
      for (let k = 0; k < 20; k++) { await sleep(75 + k * 7); Sound.tick(); }
      await sleep(400); hub.textContent = d.number; hub.className = 'hub bump ' + col(d.number);
    }
  });
  const c = $('canvas', ctx.stage).getContext('2d'), a = Math.PI * 2 / 37;
  ORDER.forEach((n, i) => {
    const s = i * a - Math.PI / 2; c.beginPath(); c.moveTo(200, 200); c.arc(200, 200, 196, s, s + a); c.fillStyle = { g: '#149954', r: '#c8243c', b: '#171b26' }[col(n)]; c.fill();
    c.save(); c.translate(200, 200); c.rotate(s + a / 2 + Math.PI / 2); c.fillStyle = '#fff'; c.font = '700 13px system-ui'; c.textAlign = 'center'; c.fillText(n, 0, -176); c.restore();
  });
  c.beginPath(); c.arc(200, 200, 140, 0, 7); c.fillStyle = '#232b3b'; c.fill();
  const paint = () => {
    $$('[data-k]', ctx.stage).forEach(b => { const v = bets[b.dataset.k]; $('i', b).textContent = v ? +v.toFixed(2) : ''; b.classList.toggle('has', !!v); });
    $('[data-tot]', ctx.panel).textContent = money(Object.values(bets).reduce((s, v) => s + v, 0));
  };
  ctx.on('[data-k]', 'click', b => { bets[b.dataset.k] = Math.round(((bets[b.dataset.k] || 0) + chip) * 100) / 100; Sound.click(); paint(); });
  ctx.on('[data-chip]', 'click', b => { chip = +b.dataset.chip; $$('[data-chip]', ctx.panel).forEach(x => x.classList.toggle('on', x === b)); });
  ctx.on('[data-clear]', 'click', () => { Object.keys(bets).forEach(k => delete bets[k]); paint(); });
  ctx.on('[data-x2]', 'click', () => { Object.keys(bets).forEach(k => bets[k] *= 2); paint(); });
};

/* ---- Baccarat ---- */
G.baccarat = ctx => instant(ctx, {
  fields: fSelect('side', 'Parier sur', [['player', 'Joueur (2×)'], ['banker', 'Banque (1,95×)'], ['tie', 'Égalité (9×)']], 'player') + '<p class="hint">En cas d’égalité, les mises Joueur et Banque sont remboursées.</p>',
  stage: '<div class="felt"><div class="side" data-s="player"><h4>Joueur <b></b></h4><div class="cards"></div></div><div class="side" data-s="banker"><h4>Banque <b></b></h4><div class="cards"></div></div></div>',
  params: () => ({ side: ctx.val('side') }),
  async animate(d) {
    const P = $('[data-s=player]', ctx.stage), B = $('[data-s=banker]', ctx.stage);
    [P, B].forEach(e => { e.classList.remove('winner'); $('.cards', e).innerHTML = ''; $('b', e).textContent = ''; });
    const order = [[P, d.player[0]], [B, d.banker[0]], [P, d.player[1]], [B, d.banker[1]]];
    if (d.player[2] !== undefined) order.push([P, d.player[2]]);
    if (d.banker[2] !== undefined) order.push([B, d.banker[2]]);
    for (const [s, c] of order) { $('.cards', s).insertAdjacentHTML('beforeend', cardHTML(c, 'deal')); Sound.tick(); await sleep(330); }
    $('b', P).textContent = d.pv; $('b', B).textContent = d.bv;
    if (d.winner !== 'banker') P.classList.add('winner');
    if (d.winner !== 'player') B.classList.add('winner');
  }
});

/* ---- Diamonds ---- */
const GEMS = ['rubis', 'orange', 'topaze', 'emeraude', 'aigue', 'saphir', 'amethyste'];
const COMBOS = [['five','5 identiques'],['four','4 identiques'],['full','Full'],['three','Brelan'],['twopair','Deux paires'],['pair','Paire'],['none','Rien']];
G.diamonds = ctx => instant(ctx, {
  stage: `<div class="diam"><div class="gems">${'<div class="gem"></div>'.repeat(5)}</div><div class="paylist">${COMBOS.map(([k, t]) => `<div data-c="${k}"><span>${t}</span><b>${fx(ctx.cfg.diamonds[k])}</b></div>`).join('')}</div></div>`,
  async animate(d) {
    const els = $$('.gem', ctx.stage); els.forEach(e => e.innerHTML = ''); $$('[data-c]', ctx.stage).forEach(e => e.classList.remove('on'));
    const count = d.gems.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});
    for (let i = 0; i < 5; i++) { els[i].innerHTML = `<span class="${count[d.gems[i]] > 1 ? 'match' : 'solo'}">${obj(GEMS[d.gems[i]])}</span>`; Sound.tone(400 + i * 90, .08); await sleep(160); }
    $(`[data-c="${d.combo}"]`, ctx.stage).classList.add('on');
  }
});

/* ---- Darts ---- */
G.darts = ctx => {
  const cols = ['#2b3447', '#3b5bdb', '#1fa463', '#f08c00', '#e03131'];
  const paint = () => {
    const c = $('canvas', ctx.stage).getContext('2d'), t = ctx.cfg.darts[ctx.val('difficulty')];
    c.clearRect(0, 0, 500, 500);
    for (let i = 0; i < 5; i++) {
      c.beginPath(); c.arc(250, 250, 240 - i * 48, 0, 7); c.fillStyle = cols[i]; c.fill();
      c.fillStyle = '#fff'; c.font = '700 17px system-ui'; c.textAlign = 'center'; c.fillText(fx(t.mults[i]), 250, i === 4 ? 256 : 250 - (240 - i * 48) + 30);
    }
  };
  instant(ctx, {
    fields: fSelect('difficulty', 'Difficulté', DIFF, 'medium'), label: 'Lancer la fléchette',
    stage: '<div class="darts"><canvas width="500" height="500"></canvas><i class="dart"></i></div>',
    params: () => ({ difficulty: ctx.val('difficulty') }),
    async animate(d) {
      const dart = $('.dart', ctx.stage), r = (240 - d.ring * 48 - (d.ring === 4 ? 40 : 42) * (.1 + d.depth * .8)) / 500 * 100, a = d.angle * Math.PI * 2;
      const x = 50 + Math.cos(a) * r, y = 50 + Math.sin(a) * r;
      dart.style.display = 'block'; dart.style.left = x + '%'; dart.style.top = y + '%';
      await dart.animate([{ transform: 'translate(-50%,-50%) scale(8)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 320, easing: 'ease-in' }).finished;
      Sound.tone(150, .1, 'square', .06);
    }
  });
  $('[name=difficulty]', ctx.panel).onchange = paint; paint();
};

/* ---- Cases ---- */
const tier = m => m >= 10 ? 't4' : m >= 2 ? 't3' : m >= 1 ? 't2' : 't1';
G.cases = ctx => {
  const tile = m => `<div class="tile ${tier(m)}"><img class="obj" src="assets/img/items/${{ t1: 'crate', t2: 'chest-bois', t3: 'chest-argent', t4: 'chest-or' }[tier(m)]}.webp?v=18" alt=""><b>${fx(m)}</b></div>`;
  const preview = () => { const t = ctx.cfg.cases[ctx.val('difficulty')]; $('.strip', ctx.stage).innerHTML = [...t.mults, ...t.mults].map(tile).join('');
    $('.legend', ctx.stage).innerHTML = t.mults.map((m, i) => `<span>${fx(m)} <small>${t.weights[i]} %</small></span>`).join(''); $('.strip', ctx.stage).style.transform = 'none'; };
  instant(ctx, {
    fields: fSelect('difficulty', 'Difficulté', DIFF, 'medium'), label: 'Ouvrir',
    stage: '<div class="slide cases"><div class="needle"></div><div class="strip"></div></div><div class="legend"></div>',
    params: () => ({ difficulty: ctx.val('difficulty') }),
    async animate(d) {
      const strip = $('.strip', ctx.stage), t = ctx.cfg.cases[ctx.val('difficulty')];
      strip.innerHTML = d.strip.map(i => tile(t.mults[i])).join('');
      strip.style.transition = 'none'; strip.style.transform = 'translateX(0)'; void strip.offsetWidth;
      const el = strip.children[d.win], off = el.offsetLeft + el.offsetWidth / 2 - strip.parentElement.clientWidth / 2;
      strip.style.transition = 'transform 3s cubic-bezier(.1,.8,.12,1)'; strip.style.transform = `translateX(${-off}px)`;
      for (let i = 0; i < 22; i++) { await sleep(55 + i * 8); Sound.tick(); }
      await sleep(350); el.classList.add('hit');
    }
  });
  $('[name=difficulty]', ctx.panel).onchange = preview; preview();
};

/* ---- Tarot / Packs ---- */
const ARCANA = ['crane', 'face', 'pile', 'oeuf', 'amethyste', 'diamant'], PACK = ['crane', 'topaze', 'emeraude', 'saphir', 'amethyste', 'diamant'];
function flipCards(ctx, n, cls, content) {
  const box = $('.flips', ctx.stage);
  return async d => {
    box.innerHTML = `<div class="flip ${cls}"><div class="in"><div class="bk">${icon('de')}</div><div class="fr"></div></div></div>`.repeat(n);
    await sleep(120);
    for (let i = 0; i < n; i++) {
      const [c, html] = content(d.cards[i]), el = box.children[i];
      $('.fr', el).className = 'fr ' + c; $('.fr', el).innerHTML = html; el.classList.add('open'); Sound.tone(350 + i * 80, .1, 'triangle'); await sleep(320);
    }
  };
}
const faceDown = (n, cls) => `<div class="flips">${`<div class="flip ${cls}"><div class="in"><div class="bk">${icon('de')}</div><div class="fr"></div></div></div>`.repeat(n)}</div>`;
G.tarot = ctx => instant(ctx, {
  fields: fSelect('difficulty', 'Difficulté', DIFF, 'medium') + '<p class="hint">Les trois cartes se multiplient entre elles.</p>', label: 'Tirer les cartes',
  stage: faceDown(3, 'tar'), params: () => ({ difficulty: ctx.val('difficulty') }),
  animate: (d) => flipCards(ctx, 3, 'tar', i => { const m = ctx.cfg.tarot[ctx.val('difficulty')].mults[i]; return [tier(m), obj(ARCANA[i % 6]) + `<b>${fx(m)}</b>`]; })(d)
});
G.packs = ctx => instant(ctx, {
  fields: '<p class="hint">Cinq cartes par paquet. Les valeurs s’additionnent : commune, rare, épique, légendaire.</p>', label: 'Ouvrir un paquet',
  stage: faceDown(5, 'pk'),
  animate: d => flipCards(ctx, 5, 'pk', i => { const m = ctx.cfg.packs.mults[i]; return ['r' + i, obj(PACK[i % 6]) + `<small>${['Vide','Commune','Peu commune','Rare','Épique','Légendaire'][i]}</small><b>${fx(m)}</b>`]; })(d)
});

/* ---- Bars ---- */
G.bars = ctx => {
  const picks = new Set();
  const reset = () => { $$('[data-b]', ctx.stage).forEach(b => { b.className = 'barc' + (picks.has(+b.dataset.b) ? ' sel' : ''); $('b', b).textContent = ''; $('i', b).style.height = '0'; }); };
  instant(ctx, {
    fields: fSelect('difficulty', 'Difficulté', DIFF.slice(0, 3), 'medium') + '<p class="hint">Choisissez 1 à 5 barres. Le gain est la moyenne de leurs multiplicateurs.</p>', label: 'Révéler',
    stage: `<div class="barsg">${Array.from({ length: 20 }, (_, i) => `<button class="barc" data-b="${i}"><i></i><b></b></button>`).join('')}</div>`,
    params: () => ({ picks: [...picks], difficulty: ctx.val('difficulty') }),
    async animate(d) {
      reset(); const max = Math.max(...d.values);
      const show = i => { const el = $(`[data-b="${i}"]`, ctx.stage); $('i', el).style.height = Math.max(4, d.values[i] / max * 100) + '%'; $('b', el).textContent = d.values[i].toFixed(2); };
      for (const i of picks) { show(i); Sound.tone(300 + d.values[i] * 100, .1); await sleep(250); }
      d.values.forEach((_, i) => { if (!picks.has(i)) { show(i); $(`[data-b="${i}"]`, ctx.stage).classList.add('dim'); } });
    }
  });
  ctx.on('[data-b]', 'click', b => { const n = +b.dataset.b; picks.has(n) ? picks.delete(n) : picks.size < 5 && picks.add(n); Sound.click(); reset(); });
};

/* ---- Machines à sous ---- */
const SLOT_SKINS = {
  scarab: [['shield','#f5c542','Scarabée'],['crown','#ffb703','Pharaon'],['star','#fb8500','Soleil'],['gem','#22d3ee','Lapis','saphir'],['moon','#c77dff','Lune'],['diamond','#4ade80','Émeraude','emeraude'],['flame','#ff7a1a','Torche'],['coin','#d4a017','Pièce','pile']],
  grimoire: [['star','#f5c542','Sceau'],['skull','#e5e7eb','Crâne','crane'],['moon','#c77dff','Lune'],['flame','#ff7a1a','Flamme'],['gem','#22d3ee','Cristal','aigue'],['clover','#4ade80','Herbe'],['drop','#5b8cff','Potion'],['bolt','#ffd166','Foudre']],
  samurai: [['bolt','#22d3ee','Lame'],['shield','#5b8cff','Armure'],['crown','#f5c542','Casque'],['flame','#ff4d6d','Lanterne'],['moon','#e5e7eb','Lune'],['clover','#4ade80','Bambou'],['diamond','#c77dff','Jade','emeraude'],['coin','#d4a017','Pièce','pile']]
};
function slot(ctx) {
  const skin = SLOT_SKINS[ctx.game.id], cfg = ctx.cfg.slots[ctx.game.id];
  const sym = i => `<div class="sym" style="color:${skin[i][1]}">${skin[i][3] ? obj(skin[i][3]) : icon(skin[i][0])}${i === 0 ? '<small>JOKER</small>' : ''}</div>`;
  const rnd = () => sym(Math.floor(Math.random() * 8));
  instant(ctx, {
    label: 'Tourner',
    fields: '<p class="hint">10 lignes, de gauche à droite. La mise est répartie sur les 10 lignes.</p><button class="btn ghost" data-pay>Table des gains</button>',
    stage: `<div class="slot" style="--a:${ctx.game.c1}">${Array.from({ length: 5 }, () => `<div class="reel"><div class="col">${rnd()}${rnd()}${rnd()}</div></div>`).join('')}</div><div class="slotmsg">Bonne chance</div>`,
    async animate(d) {
      const reels = $$('.reel', ctx.stage), msg = $('.slotmsg', ctx.stage); msg.textContent = '…';
      await Promise.all(reels.map(async (reel, r) => {
        const col = $('.col', reel), len = 14 + r * 4;
        col.style.transition = 'none'; col.innerHTML = d.grid[r].map(sym).join('') + Array.from({ length: len }, rnd).join('');
        const size = col.firstChild.offsetHeight; col.style.transform = `translateY(${-size * len}px)`; void col.offsetWidth;
        col.style.transition = `transform ${.8 + r * .22}s cubic-bezier(.2,.7,.25,1.08)`; col.style.transform = 'translateY(0)';
        await sleep(820 + r * 220); Sound.tone(200 + r * 40, .08, 'square', .04);
      }));
      for (const w of d.wins) for (let r = 0; r < w.len; r++) $('.col', reels[r]).children[ctx.cfg.lines[w.line][r]].classList.add('win');
      msg.textContent = d.wins.length ? d.wins.length + (d.wins.length > 1 ? ' lignes gagnantes' : ' ligne gagnante') : 'Aucune ligne';
    }
  });
  ctx.on('[data-pay]', 'click', () => modal(`<h3>Table des gains (multiple de la mise totale)</h3><table class="tbl"><tr><th>Symbole</th><th>×3</th><th>×4</th><th>×5</th></tr>
    ${skin.map((s, i) => `<tr><td style="color:${s[1]}">${s[3] ? obj(s[3]) : icon(s[0])} ${s[2]}${i === 0 ? ' (joker)' : ''}</td>${[3, 4, 5].map(n => `<td>${fx(cfg.pay[i][n] / 10)}</td>`).join('')}</tr>`).join('')}</table>`));
}
G.scarab = G.grimoire = G.samurai = slot;

/* ---- Mines ---- */
G.mines = ctx => {
  let api_;
  api_ = rounds(ctx, {
    fields: fSelect('mines', 'Nombre de mines', Array.from({ length: 24 }, (_, i) => [i + 1, i + 1]), 3) + '<p class="hint" data-next></p>',
    stage: `<div class="mines">${Array.from({ length: 25 }, (_, i) => `<button class="mt" data-cell="${i}"></button>`).join('')}</div>`,
    params: () => ({ mines: +ctx.val('mines') }),
    draw(r) {
      $$('.mt', ctx.stage).forEach((t, i) => {
        const open = r?.open.includes(i), bomb = r?.over && r.bombs.includes(i);
        const cls = 'mt' + (bomb ? ' bomb' + (open ? ' boom' : ' dim') : open ? ' gem' : r?.over ? ' gem dim' : '');
        if (t.className !== cls) { t.className = cls; t.innerHTML = bomb ? obj(open ? 'explosion' : 'bombe') : cls.includes('gem') ? obj('diamant') : ''; if (open) Sound.tone(bomb ? 90 : 600 + r.open.length * 30, .12, bomb ? 'sawtooth' : 'sine'); }
      });
      $('[data-next]', ctx.panel).textContent = r && !r.over ? `Multiplicateur actuel : ${r.steps ? fx(r.mult) : '1,00×'}` : '';
    }
  });
  ctx.on('[data-cell]', 'click', t => { if (api_.live && !t.classList.contains('gem')) api_.send({ op: 'pick', cell: +t.dataset.cell }); });
};

/* ---- Dragon Tower ---- */
G.tower = ctx => {
  const shape = () => ctx.cfg.tower[ctx.val('difficulty')];
  let ap;
  ap = rounds(ctx, {
    fields: fSelect('difficulty', 'Difficulté', [...DIFF, ['master', 'Maître']], 'medium'),
    stage: '<div class="tower"></div>',
    params: () => ({ difficulty: ctx.val('difficulty') }),
    draw(r) {
      if (r) ctx.panel.querySelector('[name=difficulty]').value = r.difficulty;
      const [cols, safe] = shape(), level = r ? r.picks.length : -1;
      $('.tower', ctx.stage).innerHTML = Array.from({ length: 9 }, (_, k) => {
        const row = 8 - k, active = r && !r.over && row === level;
        return `<div class="trow ${active ? 'active' : ''}"><small>${fx(Math.floor(99 * (cols / safe) ** (row + 1)) / 100)}</small>${Array.from({ length: cols }, (_, c) => {
          const picked = r?.picks[row] === c, good = r?.safe?.[row]?.includes(c);
          let cls = '', ic = '';
          if (r?.over) { if (good) { cls = 'egg' + (picked ? '' : ' dim'); ic = obj('oeuf'); } else { cls = 'bad' + (picked ? '' : ' dim'); ic = obj('crane'); } }
          else if (picked) { cls = 'egg'; ic = obj('oeuf'); }
          return `<button class="${cls}" data-cell="${c}" ${active ? '' : 'disabled'}>${ic}</button>`;
        }).join('')}</div>`;
      }).join('');
    }
  });
  ctx.on('[data-cell]', 'click', t => { if (ap.live) { Sound.click(); ap.send({ op: 'pick', cell: +t.dataset.cell }); } });
  $('[name=difficulty]', ctx.panel).onchange = () => { if (!ap.live) { $('.tower', ctx.stage).innerHTML = ''; ap.send({ op: 'get' }); } };
};

/* ---- Chicken ---- */
G.chicken = ctx => {
  const bad = { easy: 1, medium: 3, hard: 5, expert: 10 };
  const mults = d => { const out = []; let p = 1; for (let i = 0; i < 20 - bad[d]; i++) { p *= (20 - bad[d] - i) / (20 - i); out.push(Math.floor(99 / p) / 100); } return out; };
  let ap;
  ap = rounds(ctx, {
    fields: fSelect('difficulty', 'Difficulté', DIFF, 'medium'),
    stage: '<div class="road"></div>', extra: '<button class="btn" data-step hidden>Traverser la voie suivante</button>',
    params: () => ({ difficulty: ctx.val('difficulty') }),
    draw(r) {
      const d = r ? r.difficulty : ctx.val('difficulty'), pos = r ? r.steps : 0, dead = r?.over && !r.won, road = $('.road', ctx.stage);
      road.innerHTML = `<div class="lane start ${pos === 0 ? 'here' : ''}">${pos === 0 ? obj('poussin', 'hen') : ''}</div>` + mults(d).map((m, i) =>
        `<div class="lane ${i < pos ? 'done' : ''} ${i === pos - 1 ? 'here' : ''} ${dead && i === pos - 1 ? 'dead' : ''}"><span>${fx(m)}</span>${i === pos - 1 ? (dead ? obj('voiture', 'car') : obj('poussin', 'hen')) : ''}</div>`).join('');
      const here = $('.here', road); if (here) road.scrollTo({ left: here.offsetLeft - road.clientWidth / 3, behavior: 'smooth' });
      $('[data-step]', ctx.panel).hidden = !r || r.over;
      if (pos) Sound.tone(dead ? 90 : 400 + pos * 40, .15, dead ? 'sawtooth' : 'triangle');
    }
  });
  const step = () => { if (ap.live) ap.send({ op: 'go' }); };
  ctx.on('[data-step]', 'click', step); ctx.on('.lane', 'click', step);
  $('[name=difficulty]', ctx.panel).onchange = () => { if (!ap.live) ap.send({ op: 'get' }); };
};

/* ---- Pump ---- */
G.pump = ctx => {
  let ap;
  ap = rounds(ctx, {
    fields: fSelect('difficulty', 'Difficulté', DIFF, 'medium'),
    stage: '<div class="pump"><div class="balloon">' + obj('ballon') + '<span>1,00×</span></div><div class="nozzle"></div></div>',
    extra: '<button class="btn" data-step hidden>Gonfler</button>',
    params: () => ({ difficulty: ctx.val('difficulty') }),
    draw(r) {
      const b = $('.balloon', ctx.stage), dead = r?.over && !r.won;
      b.className = 'balloon' + (dead ? ' popped' : r?.over ? ' safe' : '');
      b.style.setProperty('--k', 1 + Math.min(r ? r.steps : 0, 22) * .06);
      $('span', b).textContent = dead ? 'Éclaté' : fx(r && r.steps ? r.mult : 1);
      $('[data-step]', ctx.panel).hidden = !r || r.over;
      if (r?.steps) Sound.tone(dead ? 70 : 250 + r.steps * 35, dead ? .3 : .12, dead ? 'sawtooth' : 'sine', .07);
    }
  });
  ctx.on('[data-step]', 'click', () => ap.send({ op: 'go' }));
};

/* ---- Taupes ---- */
G.moles = ctx => {
  let ap;
  ap = rounds(ctx, {
    fields: fSelect('moles', 'Taupes cachées (sur 7 trous)', [1,2,3,4,5,6].map(v => [v, v]), 4) + '<p class="hint">Touchez un trou occupé pour avancer.</p>',
    stage: `<div class="moles">${Array.from({ length: 7 }, (_, i) => `<button class="hole" data-cell="${i}"><span>${obj('taupe')}</span></button>`).join('')}</div><div class="slotmsg"></div>`,
    params: () => ({ moles: +ctx.val('moles') }),
    draw(r, fresh) {
      $$('.hole', ctx.stage).forEach((hole, i) => {
        hole.classList.remove('up', 'picked'); void hole.offsetWidth;
        if (r?.last) { if (r.last.up.includes(i)) hole.classList.add('up'); if (r.last.cell === i) hole.classList.add('picked'); }
      });
      if (r?.last) Sound.tone(r.last.up.includes(r.last.cell) ? 650 : 90, .15);
      $('.slotmsg', ctx.stage).textContent = !r ? 'Placez votre mise' : r.over && !r.won ? 'Trou vide' : r.steps ? `${r.steps} taupe(s) trouvée(s) : ${fx(r.mult)}` : 'Choisissez un trou';
    }
  });
  ctx.on('[data-cell]', 'click', t => { if (ap.live) ap.send({ op: 'pick', cell: +t.dataset.cell }); });
};

/* ---- Flip ---- */
G.flip = ctx => {
  let ap, turns = 0;
  ap = rounds(ctx, {
    stage: '<div class="coinbox"><div class="coin"><div class="face">' + obj('pile') + '</div><div class="face tail">' + obj('face') + '</div></div><div class="slotmsg"></div><div class="trail"></div></div>',
    extra: '<button class="btn" data-pick="heads" hidden>Pile (flamme)</button><button class="btn" data-pick="tails" hidden>Face (lune)</button>',
    draw(r) {
      $$('[data-pick]', ctx.panel).forEach(b => b.hidden = !r || r.over);
      if (r?.last) { turns += 4; $('.coin', ctx.stage).style.transform = `rotateY(${turns * 360 + (r.last === 'tails' ? 180 : 0)}deg)`; Sound.tone(800, .3, 'triangle'); }
      $('.trail', ctx.stage).innerHTML = (r?.history || []).slice(-10).map(x => `<span class="${x}">${obj(x === 'heads' ? 'pile' : 'face')}</span>`).join('');
      $('.slotmsg', ctx.stage).textContent = !r ? 'Placez votre mise' : r.over && !r.won ? 'Perdu' : r.steps ? `Série de ${r.steps} : ${fx(r.mult)}` : 'Pile ou face ?';
    }
  });
  ctx.on('[data-pick]', 'click', b => ap.send({ op: b.dataset.pick }));
};

/* ---- Pierre feuille ciseaux ---- */
G.rps = ctx => {
  const names = { rock: 'Pierre', paper: 'Feuille', scissors: 'Ciseaux' };
  const svg = k => k ? obj({ rock: 'pierre', paper: 'feuille', scissors: 'ciseaux' }[k]) : '<b>?</b>';
  let ap;
  ap = rounds(ctx, {
    stage: '<div class="rps"><div><div class="hand" data-you></div><small>Vous</small></div><em>contre</em><div><div class="hand" data-house></div><small>Maison</small></div></div><div class="slotmsg"></div>',
    extra: Object.keys(names).map(k => `<button class="btn" data-pick="${k}" hidden>${svg(k)} ${names[k]}</button>`).join(''),
    draw(r) {
      $$('[data-pick]', ctx.panel).forEach(b => b.hidden = !r || r.over);
      for (const [sel, key] of [['[data-you]', 'you'], ['[data-house]', 'house']]) {
        const el = $(sel, ctx.stage); el.innerHTML = svg(r?.last?.[key]); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
      }
      const res = r?.last?.res;
      $('.slotmsg', ctx.stage).textContent = !r ? 'Placez votre mise' : res === 'lose' ? 'Perdu' : res === 'tie' ? 'Égalité, rejouez' : r.steps ? `Série de ${r.steps} : ${fx(r.mult)}` : 'Choisissez';
      if (res) Sound.tone(res === 'win' ? 660 : res === 'tie' ? 400 : 120, .2);
    }
  });
  ctx.on('[data-pick]', 'click', b => ap.send({ op: b.dataset.pick }));
};

/* ---- Hi-Lo ---- */
G.hilo = ctx => {
  let ap;
  ap = rounds(ctx, {
    stage: '<div class="hilo"><div class="big"></div><div class="slotmsg"></div><div class="trail cards"></div></div>',
    extra: '<button class="btn" data-pick="hi" hidden></button><button class="btn" data-pick="lo" hidden></button><button class="btn ghost" data-pick="skip" hidden>Passer la carte</button>',
    draw(r) {
      const live = r && !r.over;
      $('.big', ctx.stage).innerHTML = cardHTML(r ? r.card : null, 'deal');
      $$('[data-pick]', ctx.panel).forEach(b => b.hidden = !live);
      if (live) {
        const rk = r.card % 13 + 1;
        $('[data-pick=hi]', ctx.panel).innerHTML = `${icon('up')} ${rk === 1 ? 'Plus haut' : rk === 13 ? 'Identique' : 'Plus haut ou égal'} <small>${(r.probs.hi * 100).toFixed(1)} %</small>`;
        $('[data-pick=lo]', ctx.panel).innerHTML = `${icon('down')} ${rk === 13 ? 'Plus bas' : rk === 1 ? 'Identique' : 'Plus bas ou égal'} <small>${(r.probs.lo * 100).toFixed(1)} %</small>`;
      }
      $('.trail', ctx.stage).innerHTML = (r?.history || []).slice(-8).map(x => cardHTML(x.c, 'mini')).join('');
      $('.slotmsg', ctx.stage).textContent = !r ? 'Placez votre mise' : r.over && !r.won ? 'Perdu' : r.steps ? `Gain actuel : ${fx(r.mult)}` : 'As = plus basse carte';
      if (r) Sound.tick();
    }
  });
  ctx.on('[data-pick]', 'click', b => ap.send({ op: b.dataset.pick }));
};

/* ---- Snakes ---- */
G.snakes = ctx => {
  // plateau en anneau : départ + les 11 sommes possibles de deux dés
  const spots = [[1,1],[1,2],[1,3],[1,4],[2,4],[3,4],[4,4],[4,3],[4,2],[4,1],[3,1],[2,1]];
  let ap;
  ap = rounds(ctx, {
    fields: fSelect('difficulty', 'Difficulté', DIFF, 'medium'),
    stage: '<div class="board4"></div>', extra: '<button class="btn" data-step hidden>Lancer les dés</button>',
    params: () => ({ difficulty: ctx.val('difficulty') }),
    draw(r) {
      const t = ctx.cfg.snakes[r ? r.difficulty : ctx.val('difficulty')], pos = r?.pos ? r.pos - 1 : 0;
      $('.board4', ctx.stage).innerHTML = spots.map(([y, x], i) => {
        const sum = i + 1, m = i ? t[sum] : null;
        return `<div style="grid-area:${y}/${x}" class="sq ${i === 0 ? 'go' : m === 0 ? 'snake' : ''} ${i === pos ? 'here' : ''}">${i === 0 ? 'Départ' : m === 0 ? obj('serpent') : fx(m)}<small>${i ? sum : ''}</small></div>`;
      }).join('') + `<div class="mid"><div class="dicepair">${(r?.dice || [1, 1]).map(d => `<span class="d d${d} bump">${'<i></i>'.repeat(d)}</span>`).join('')}</div><b>${r && r.steps ? fx(r.mult) : '1,00×'}</b></div>`;
      $('[data-step]', ctx.panel).hidden = !r || r.over;
      if (r?.dice) Sound.tone(r.over && !r.won ? 90 : 500, .18);
    }
  });
  ctx.on('[data-step]', 'click', () => ap.send({ op: 'go' }));
  $('[name=difficulty]', ctx.panel).onchange = () => { if (!ap.live) ap.send({ op: 'get' }); };
};

/* ---- Blackjack ---- */
G.blackjack = ctx => {
  let ap, shown = {};
  ap = rounds(ctx, {
    cashable: false,
    stage: '<div class="felt bj"><div class="side"><h4>Croupier <b data-dv></b></h4><div class="cards" data-dealer></div></div><div class="rules">Blackjack payé 3 pour 2 — le croupier reste à 17</div><div data-hands class="hands"></div></div>',
    extra: '<div class="grid2"><button class="btn" data-pick="hit">Tirer</button><button class="btn" data-pick="stand">Rester</button><button class="btn ghost" data-pick="double">Doubler</button><button class="btn ghost" data-pick="split">Séparer</button></div>',
    draw(r, fresh) {
      $('.grid2', ctx.panel).hidden = !r || r.over;
      if (fresh || !r) shown = {};
      const cards = (key, list) => { const from = shown[key] || 0; shown[key] = list.length; return list.map((c, i) => cardHTML(c, i >= from ? 'deal' : '', Math.max(0, i - from) * 180)).join(''); };
      if (!r) { $('[data-dealer]', ctx.stage).innerHTML = cardHTML(null) + cardHTML(null); $('[data-hands]', ctx.stage).innerHTML = ''; $('[data-dv]', ctx.stage).textContent = ''; return; }
      $('[data-dealer]', ctx.stage).innerHTML = cards('d', r.dealer) + (r.over ? '' : cardHTML(null));
      $('[data-dv]', ctx.stage).textContent = r.dealerValue;
      $('[data-hands]', ctx.stage).innerHTML = r.hands.map((hd, i) => `<div class="side ${!r.over && i === r.active ? 'winner' : ''}">
        <div class="cards">${cards('h' + i, hd.cards)}</div><h4>${r.hands.length > 1 ? 'Main ' + (i + 1) : 'Vous'} <b>${hd.value}</b>${r.over ? `<em class="${hd.result > 1 ? 'w' : hd.result === 1 ? '' : 'l'}">${hd.result > 1 ? 'Gagné' : hd.result === 1 ? 'Égalité' : 'Perdu'}</em>` : ''}</h4></div>`).join('');
      if (!r.over) {
        const c = r.hands[r.active].cards, v = x => Math.min(10, x % 13 + 1);
        $('[data-pick=double]', ctx.panel).disabled = c.length !== 2;
        $('[data-pick=split]', ctx.panel).disabled = !(r.hands.length === 1 && c.length === 2 && v(c[0]) === v(c[1]));
      }
      Sound.tick();
    }
  });
  ctx.on('[data-pick]', 'click', b => ap.send({ op: b.dataset.pick }));
};

/* ---- Vidéo poker ---- */
const HANDS = [['royal','Quinte flush royale'],['straightflush','Quinte flush'],['four','Carré'],['full','Full'],['flush','Couleur'],['straight','Suite'],['three','Brelan'],['twopair','Double paire'],['jacks','Paire de valets ou mieux']];
G.videopoker = ctx => {
  const hold = new Set(); let ap;
  ap = rounds(ctx, {
    cashable: false,
    stage: `<div class="vp"><div class="paylist">${HANDS.map(([k, t]) => `<div data-r="${k}"><span>${t}</span><b>${fx(ctx.cfg.poker[k], 0)}</b></div>`).join('')}</div><div class="cards five"></div><div class="slotmsg"></div></div>`,
    extra: '<button class="btn" data-draw hidden>Échanger les cartes</button>',
    draw(r, fresh) {
      if (fresh || !r) hold.clear();
      const live = r && !r.over;
      $('.five', ctx.stage).innerHTML = (r ? r.cards : [null, null, null, null, null]).map((c, i) =>
        `<button class="slotc ${hold.has(i) ? 'held' : ''}" data-i="${i}">${cardHTML(c, fresh || (r?.over && !hold.has(i)) ? 'deal' : '', i * 90)}<small>Garder</small></button>`).join('');
      $('[data-draw]', ctx.panel).hidden = !live;
      $$('[data-r]', ctx.stage).forEach(e => e.classList.toggle('on', r?.rank === e.dataset.r));
      $('.slotmsg', ctx.stage).textContent = !r ? 'Placez votre mise' : live ? 'Touchez les cartes à conserver' : r.rank === 'none' ? 'Aucune combinaison' : '';
    }
  });
  ctx.on('[data-i]', 'click', b => { if (!ap.live) return; const i = +b.dataset.i; hold.has(i) ? hold.delete(i) : hold.add(i); b.classList.toggle('held'); Sound.click(); });
  ctx.on('[data-draw]', 'click', () => ap.send({ op: 'draw', hold: [...hold] }));
};

/* ---- Crash ---- */
G.crash = ctx => {
  let ap, raf = 0, poll = 0, t0 = 0, aim = 0, round = null, cashing = false, shown = 1;
  const K = 0.15, ship = new Image(), boom = new Image(); ship.src = 'assets/img/objets/fusee.webp?v=18'; boom.src = 'assets/img/objets/explosion.webp?v=18';
  const stop = () => { cancelAnimationFrame(raf); clearInterval(poll); raf = poll = 0; };
  const write = (el, s) => { const n = el?.firstChild; if (!n) { if (el) el.textContent = s; } else if (n.nodeValue !== s) n.nodeValue = s; };
  function curve(mult, color) {
    const c = $('canvas', ctx.stage).getContext('2d'), W = 700, H = 420;
    const T = Math.log(mult) / K, tMax = Math.max(8, T * 1.15), mMax = Math.max(2, mult * 1.2);
    const X = t => 60 + t / tMax * (W - 84), Y = m => H - 30 - (m - 1) / (mMax - 1) * (H - 60);
    c.clearRect(0, 0, W, H);
    c.strokeStyle = '#ffffff1c'; c.fillStyle = '#a9b6cf'; c.font = '600 18px Outfit, system-ui'; c.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const m = 1 + (mMax - 1) * i / 4; c.beginPath(); c.moveTo(60, Y(m)); c.lineTo(W - 20, Y(m)); c.stroke(); c.fillText(m.toFixed(1) + '×', 6, Y(m) + 4); }
    c.beginPath(); c.moveTo(X(0), Y(1));
    for (let i = 1; i <= 60; i++) { const t = T * i / 60; c.lineTo(X(t), Y(Math.exp(K * t))); }
    c.strokeStyle = color; c.lineWidth = 5; c.stroke();
    c.lineTo(X(T), Y(1)); c.closePath(); c.fillStyle = color + '2e'; c.fill();
    const dead = color === '#ff4d6d', pic = dead ? boom : ship, size = dead ? 130 : 92;
    const back = Math.max(0, T - .25), angle = T > .3 ? Math.atan2(X(T) - X(back), Y(Math.exp(K * back)) - Y(mult)) : Math.PI / 4;
    if (pic.complete && pic.naturalWidth) { c.save(); c.translate(Math.min(X(T), W - 50), Math.max(Y(mult), 50)); if (!dead) c.rotate(angle); c.drawImage(pic, -size / 2, -size / 2, size, size); c.restore(); }
  }
  function tick(now) {
    if (!ctx.alive) return stop();
    t0 += (aim - t0) * .08;                                    // l'horloge se recale en douceur, jamais d'un coup
    const real = Math.max(1, Math.exp(K * (now - t0) / 1000)), auto = round?.auto || 0, top = auto && real >= auto ? auto : real;
    shown = Math.floor(top * 100 + 1e-6) / 100;
    curve(Math.max(1.0001, top), '#ff7a1a'); write($('.huge', ctx.stage), fx(shown));
    if (round) write($('[data-now]', ctx.panel), `Encaisser ${money(Math.floor(round.bet * shown * 100 + 1e-6) / 100)}`);
    raf = requestAnimationFrame(tick);
  }
  const watch = () => { if (ctx.alive) ap.send({ op: 'status' }); else stop(); };
  ap = rounds(ctx, {
    cashable: false,
    fields: fNum('auto', 'Encaissement automatique (facultatif)', '', '0.1', '1.01'),
    stage: '<div class="crash"><canvas width="700" height="420"></canvas><div class="huge">1,00×</div><p class="crinfo"></p></div>',
    extra: '<button class="btn cash" data-now hidden>Encaisser</button>',
    params: () => ({ auto: +ctx.val('auto') || 0 }),
    draw(r) {
      round = r; cashing = false;
      const big = $('.huge', ctx.stage), info = $('.crinfo', ctx.stage); $('[data-now]', ctx.panel).hidden = !r || r.over;
      if (r && !r.over) {
        const seen = performance.now() - r.elapsed * 1000;      // la réponse arrive toujours un peu tard : la plus rapide est la plus juste
        if (!raf) { t0 = aim = seen; info.textContent = ''; big.className = 'huge'; raf = requestAnimationFrame(tick); poll = setInterval(watch, 350); ctx.timers.push(poll); }
        else aim = Math.min(aim, seen);
      } else {
        stop();
        if (r) {
          const end = r.won ? r.mult : r.point;
          curve(Math.max(1.0001, end), r.won ? '#21d07a' : '#ff4d6d'); big.textContent = fx(end); big.className = 'huge bump ' + (r.won ? 'w' : 'l');
          info.textContent = r.won ? `La fusée aurait explosé à ${fx(r.point)}` : '';
        } else { curve(1.0001, '#ff7a1a'); ship.onload = () => { if (!round) curve(1.0001, '#ff7a1a'); }; }
      }
    }
  });
  // on réagit dès que le doigt touche le bouton : le chiffre se fige et c'est lui qui est payé
  async function cash() {
    if (cashing || !ap.live || !raf) return;
    cashing = true; stop(); navigator.vibrate?.(15); Sound.click();
    const at = shown; $('.huge', ctx.stage).className = 'huge w'; curve(Math.max(1.0001, at), '#21d07a');
    for (let i = 0; i < 3 && cashing && ctx.alive; i++) { await ap.send({ op: 'cashout', at }, {}, true); if (cashing) await sleep(400); }
    if (cashing && ctx.alive) { cashing = false; ap.send({ op: 'get' }); }
  }
  const btn = $('[data-now]', ctx.panel); btn.addEventListener('pointerdown', e => { if (e.button === 0) cash(); }); btn.onclick = cash;
};
