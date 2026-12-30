<?php
declare(strict_types=1);
/* Tables en direct à 4 joueurs : blackjack contre le croupier et poker Texas Hold'em.
   Pas de serveur temps réel : la table avance à chaque appel d'un joueur, selon des échéances. */

const SEATS = 4;
const GONE_AFTER = 20;                 // secondes sans nouvelles : le joueur est parti
const BJ_BET_TIME = 12;
const BJ_TURN_TIME = 20;
const BJ_SHOW_TIME = 7;
const BJ_MIN = 100;
const BJ_MAX = 100000;
const PK_TURN_TIME = 25;
const PK_SHOW_TIME = 8;
const PK_LEVELS = [[100, 200, 10000], [500, 1000, 50000], [2500, 5000, 250000]];   // petite blinde, grosse blinde, cave (centimes)

function migrate_tables(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 6) return;
        db()->exec("CREATE TABLE tables(id INTEGER PRIMARY KEY, game TEXT NOT NULL, level INTEGER NOT NULL, state TEXT NOT NULL);
        CREATE TABLE seats(user_id INTEGER NOT NULL, game TEXT NOT NULL, table_id INTEGER NOT NULL, PRIMARY KEY(user_id, game));
        PRAGMA user_version=6;");
    });
}

/* ---------------- Commun ---------------- */
function new_state(string $game): array {
    $s = ['seats' => array_fill(0, SEATS, null), 'phase' => $game === 'poker' ? 'wait' : 'bet', 'until' => 0, 'turn' => null, 'hand' => 0];
    return $game === 'poker' ? $s + ['board' => [], 'deck' => [], 'button' => -1, 'cur' => 0, 'min' => 0, 'result' => []] : $s + ['dealer' => []];
}
function seat_of(array $s, int $uid): ?int {
    foreach ($s['seats'] as $i => $p) if ($p && $p['uid'] === $uid) return $i;
    return null;
}
function seated(array $s): array { return array_filter($s['seats']); }
/** La table rangée avec un siège libéré : on efface aussi le lien du joueur. */
function free_seat(array &$s, int $i, string $game): void {
    q('DELETE FROM seats WHERE user_id=? AND game=?', [$s['seats'][$i]['uid'], $game]);
    $s['seats'][$i] = null;
}

/* ---------------- Blackjack ---------------- */
function bj_card(): int { return random_int(0, 51); }
function bj_tick(array &$s): void {
    $now = now();
    foreach ($s['seats'] as &$p) if ($p && $now - $p['seen'] > GONE_AFTER) $p['gone'] = true;
    unset($p);
    for ($guard = 0; $guard < 20; $guard++) {
        if ($s['phase'] === 'bet') {
            foreach ($s['seats'] as $i => $p) if ($p && $p['gone']) { if ($p['bet']) credit($p['uid'], $p['bet']); free_seat($s, $i, 'blackjack'); }
            $in = seated($s); $betting = array_filter($in, fn($p) => $p['bet'] > 0);
            if (!$betting) { $s['until'] = 0; return; }
            if (!$s['until']) $s['until'] = $now + BJ_BET_TIME;
            if (count($betting) === count($in)) $s['until'] = min($s['until'], $now + 2);
            if ($now < $s['until']) return;
            bj_deal($s);
        } elseif ($s['phase'] === 'play') {
            if ($s['turn'] === null) { bj_finish($s); continue; }
            [$i, $h] = $s['turn'];
            $p = $s['seats'][$i];
            if ($p['hands'][$h]['done']) { bj_next($s); continue; }
            if (!$p['gone'] && $now < $s['until']) return;
            $s['seats'][$i]['hands'][$h]['done'] = true;      // temps écoulé : on reste
        } else {
            if ($now < $s['until']) return;
            foreach ($s['seats'] as &$p) if ($p) { $p['bet'] = 0; $p['hands'] = []; }
            unset($p);
            $s['phase'] = 'bet'; $s['until'] = 0; $s['dealer'] = []; $s['turn'] = null;
        }
    }
}
function bj_deal(array &$s): void {
    $s['hand']++; $s['dealer'] = [bj_card(), bj_card()];
    foreach ($s['seats'] as $i => &$p) {
        if (!$p) continue;
        if (!$p['bet']) { if (++$p['idle'] >= 8) free_seat($s, $i, 'blackjack'); continue; }
        $cards = [bj_card(), bj_card()];
        $p['idle'] = 0;
        $p['hands'] = [['cards' => $cards, 'bet' => $p['bet'], 'done' => bj_value($cards)[0] === 21, 'result' => null, 'payout' => 0]];
    }
    unset($p);
    $s['phase'] = 'play'; $s['turn'] = null;
    if (bj_value($s['dealer'])[0] !== 21) bj_next($s);
}
/** Passe à la première main encore à jouer, de la gauche vers la droite. */
function bj_next(array &$s): void {
    foreach ($s['seats'] as $i => $p) foreach (($p['hands'] ?? []) as $h => $hand)
        if (!$hand['done']) { $s['turn'] = [$i, $h]; $s['until'] = now() + BJ_TURN_TIME; return; }
    $s['turn'] = null;
}
function bj_finish(array &$s): void {
    $live = false;
    foreach (seated($s) as $p) foreach ($p['hands'] as $h) {
        $natural = count($p['hands']) === 1 && count($h['cards']) === 2 && bj_value($h['cards'])[0] === 21;
        if (bj_value($h['cards'])[0] <= 21 && !$natural) $live = true;
    }
    if ($live) while (bj_value($s['dealer'])[0] < 17) $s['dealer'][] = bj_card();
    $dv = bj_value($s['dealer'])[0]; $dNat = count($s['dealer']) === 2 && $dv === 21;
    foreach ($s['seats'] as &$p) {
        if (!$p) continue;
        foreach ($p['hands'] as &$h) {
            $v = bj_value($h['cards'])[0];
            $natural = count($p['hands']) === 1 && count($h['cards']) === 2 && $v === 21;
            if ($v > 21) $mult = 0;
            elseif ($natural) $mult = $dNat ? 1 : 2.5;
            elseif ($dNat) $mult = 0;
            elseif ($dv > 21 || $v > $dv) $mult = 2;
            else $mult = $v === $dv ? 1 : 0;
            $h['payout'] = (int)floor($h['bet'] * $mult);
            $h['result'] = $natural && $mult > 1 ? 'blackjack' : ($mult > 1 ? 'win' : ($mult == 1 ? 'push' : 'lose'));
            $h['done'] = true;
            settle($p['uid'], 'blackjack', $h['bet'], $h['payout']);
        }
        unset($h);
    }
    unset($p);
    $s['phase'] = 'done'; $s['turn'] = null;
    $s['until'] = now() + BJ_SHOW_TIME + max(0, count($s['dealer']) - 2);
}
function bj_act(array &$s, int $i, string $op, array $in): void {
    $p = &$s['seats'][$i];
    if ($op === 'bet' || $op === 'clear') {
        if ($s['phase'] !== 'bet') fail('Les mises sont fermées');
        if ($op === 'clear') { if ($p['bet']) credit($p['uid'], $p['bet']); $p['bet'] = 0; return; }
        $amt = (int)round((float)($in['amount'] ?? 0) * 100);
        if ($amt < BJ_MIN || $p['bet'] + $amt > BJ_MAX) fail('Mise entre 1 et 1 000 Braises');
        debit($p['uid'], $amt); $p['bet'] += $amt; $p['idle'] = 0; return;
    }
    if ($s['phase'] !== 'play' || $s['turn'] === null || $s['turn'][0] !== $i) fail('Ce n’est pas votre tour');
    $h = $s['turn'][1];
    $hand = &$p['hands'][$h];
    if ($op === 'hit') { $hand['cards'][] = bj_card(); if (bj_value($hand['cards'])[0] >= 21) $hand['done'] = true; else $s['until'] = now() + BJ_TURN_TIME; }
    elseif ($op === 'stand') $hand['done'] = true;
    elseif ($op === 'double' && count($hand['cards']) === 2) { debit($p['uid'], $hand['bet']); $hand['bet'] *= 2; $hand['cards'][] = bj_card(); $hand['done'] = true; }
    elseif ($op === 'split' && bj_can_split($p)) {
        debit($p['uid'], $hand['bet']);
        [$a, $b] = $hand['cards']; $bet = $hand['bet']; unset($hand);
        $p['hands'] = [];
        foreach ([$a, $b] as $c) { $cards = [$c, bj_card()]; $p['hands'][] = ['cards' => $cards, 'bet' => $bet, 'done' => bj_value($cards)[0] === 21 || rank_of($a) === 1, 'result' => null, 'payout' => 0]; }
        $s['until'] = now() + BJ_TURN_TIME;
    } else fail('Action impossible');
}
function bj_can_split(array $p): bool {
    return count($p['hands']) === 1 && count($p['hands'][0]['cards']) === 2
        && min(10, rank_of($p['hands'][0]['cards'][0])) === min(10, rank_of($p['hands'][0]['cards'][1]));
}

/* ---------------- Poker ---------------- */
/** Force comparable d'une main de 5 cartes : toujours la même longueur. */
function hand_score(array $five): array { return array_pad(hand_value($five), 6, 0); }
/** La meilleure main de 5 cartes parmi 5 à 7. */
function best_hand(array $cards): array {
    $n = count($cards); $best = [-1, 0, 0, 0, 0, 0];
    for ($a = 0; $a < $n - 4; $a++) for ($b = $a + 1; $b < $n - 3; $b++) for ($c = $b + 1; $c < $n - 2; $c++)
        for ($d = $c + 1; $d < $n - 1; $d++) for ($e = $d + 1; $e < $n; $e++) {
            $score = hand_score([$cards[$a], $cards[$b], $cards[$c], $cards[$d], $cards[$e]]);
            if ($score > $best) $best = $score;
        }
    return $best;
}
function pk_alive(array $s): array { return array_filter($s['seats'], fn($p) => $p && $p['in'] && !$p['folded']); }
/** Joueurs qui doivent encore parler sur ce tour d'enchères. */
function pk_need(array $s): array { return array_filter(pk_alive($s), fn($p) => !$p['allin'] && (!$p['acted'] || $p['street'] < $s['cur'])); }
function pk_after(int $from, array $set): ?int {
    for ($k = 1; $k <= SEATS; $k++) { $i = ($from + $k + SEATS) % SEATS; if (isset($set[$i])) return $i; }
    return null;
}
function pk_put(array &$p, int $amount): void {
    $amount = min($amount, $p['stack']);
    $p['stack'] -= $amount; $p['street'] += $amount; $p['total'] += $amount;
    if ($p['stack'] === 0) $p['allin'] = true;
}
function pk_start(array &$s, int $level): void {
    [$sb, $bb] = PK_LEVELS[$level];
    foreach ($s['seats'] as &$p) if ($p) $p = array_merge($p, ['in' => $p['stack'] > 0, 'cards' => [], 'street' => 0, 'total' => 0, 'folded' => false, 'allin' => false, 'acted' => false, 'last' => '']);
    unset($p);
    $in = array_filter($s['seats'], fn($p) => $p && $p['in']);
    $deck = range(0, 51);
    for ($i = 51; $i > 0; $i--) { $j = random_int(0, $i); [$deck[$i], $deck[$j]] = [$deck[$j], $deck[$i]]; }
    $s['button'] = pk_after($s['button'], $in);
    $small = count($in) === 2 ? $s['button'] : pk_after($s['button'], $in);      // à deux, le donneur met la petite blinde
    $big = pk_after($small, $in);
    foreach (array_keys($in) as $i) $s['seats'][$i]['cards'] = [array_pop($deck), array_pop($deck)];
    pk_put($s['seats'][$small], $sb); pk_put($s['seats'][$big], $bb);
    $s = array_merge($s, ['deck' => $deck, 'board' => [], 'phase' => 'pre', 'cur' => $bb, 'min' => $bb, 'result' => [], 'blinds' => [$small, $big], 'hand' => $s['hand'] + 1]);
    pk_next($s, $big, $level);
}
/** Après un coup : donne la parole, passe au tour suivant ou termine la main. */
function pk_next(array &$s, int $from, int $level): void {
    if (count(pk_alive($s)) === 1) { pk_showdown($s, false); return; }
    $need = pk_need($s);
    // un seul joueur peut encore miser et il a égalé : plus rien à décider
    $free = array_filter(pk_alive($s), fn($p) => !$p['allin']);
    if (count($free) === 1) $need = array_filter($need, fn($p) => $p['street'] < $s['cur']);
    if ($need) { $s['turn'] = pk_after($from, $need); $s['until'] = now() + PK_TURN_TIME; return; }
    foreach ($s['seats'] as &$p) if ($p) { $p['street'] = 0; $p['acted'] = false; if (!empty($p['in']) && !$p['folded'] && !$p['allin']) $p['last'] = ''; }
    unset($p);
    $s['cur'] = 0; $s['min'] = PK_LEVELS[$level][1];
    if ($s['phase'] === 'river') { pk_showdown($s, true); return; }
    $s['phase'] = ['pre' => 'flop', 'flop' => 'turn', 'turn' => 'river'][$s['phase']];
    for ($k = $s['phase'] === 'flop' ? 3 : 1; $k > 0; $k--) $s['board'][] = array_pop($s['deck']);
    pk_next($s, $s['button'], $level);
}
/** Partage du pot, avec les pots annexes quand un joueur est à tapis pour moins. */
function pk_showdown(array &$s, bool $show): void {
    $alive = pk_alive($s);
    $score = [];
    if ($show) foreach ($alive as $i => $p) $score[$i] = best_hand(array_merge($p['cards'], $s['board']));
    $levels = array_unique(array_map(fn($p) => $p['total'], $alive)); sort($levels);
    $won = []; $prev = 0; $top = end($levels);
    foreach ($levels as $level) {
        $pot = 0;
        foreach (seated($s) as $p) if (!empty($p['in'])) $pot += max(0, min($p['total'], $level === $top ? PHP_INT_MAX : $level) - $prev);
        $eligible = array_keys(array_filter($alive, fn($p) => $p['total'] >= $level));
        $best = $eligible;
        if ($show && count($eligible) > 1) {
            $max = max(array_map(fn($i) => $score[$i], $eligible));
            $best = array_values(array_filter($eligible, fn($i) => $score[$i] === $max));
        }
        $share = intdiv($pot, count($best));
        foreach ($best as $k => $i) $won[$i] = ($won[$i] ?? 0) + $share + ($k === 0 ? $pot - $share * count($best) : 0);
        $prev = $level;
    }
    $s['result'] = [];
    foreach ($won as $i => $amount) {
        $s['seats'][$i]['stack'] += $amount;
        $label = $show ? HAND_NAMES[$score[$i][0]] : '';
        $s['result'][] = ['seat' => $i, 'won' => $amount / 100, 'hand' => $label];
        if ($amount > $s['seats'][$i]['total']) q('INSERT OR IGNORE INTO badges VALUES(?,?,?)', [$s['seats'][$i]['uid'], 'duel', now()]);
    }
    $s['shown'] = $show;
    $s['phase'] = 'show'; $s['turn'] = null; $s['until'] = now() + PK_SHOW_TIME;
}
function pk_tick(array &$s, int $level): void {
    $now = now();
    foreach ($s['seats'] as &$p) if ($p && $now - $p['seen'] > GONE_AFTER) $p['gone'] = true;
    unset($p);
    for ($guard = 0; $guard < 20; $guard++) {
        if ($s['phase'] === 'wait') {
            foreach ($s['seats'] as $i => $p) if ($p && ($p['gone'] || $p['stack'] <= 0)) { if ($p['stack'] > 0) credit($p['uid'], $p['stack']); free_seat($s, $i, 'poker'); }
            if (count(seated($s)) < 2) { $s['until'] = 0; return; }
            if (!$s['until']) $s['until'] = $now + 5;
            if ($now < $s['until']) return;
            pk_start($s, $level);
        } elseif ($s['phase'] === 'show') {
            if ($now < $s['until']) return;
            foreach ($s['seats'] as &$p) if ($p) $p = array_merge($p, ['in' => false, 'cards' => [], 'street' => 0, 'total' => 0, 'folded' => false, 'allin' => false, 'last' => '']);
            unset($p);
            $s = array_merge($s, ['phase' => 'wait', 'until' => $now + 2, 'board' => [], 'result' => []]);
        } else {
            $i = $s['turn'];
            $p = $s['seats'][$i];
            if (!$p['gone'] && $now < $s['until']) return;
            $check = $p['street'] >= $s['cur'];
            if (++$s['seats'][$i]['timeouts'] >= 2) $s['seats'][$i]['gone'] = true;
            pk_apply($s, $i, $check ? 'check' : 'fold', 0, $level);
        }
    }
}
function pk_apply(array &$s, int $i, string $op, int $to, int $level): void {
    $p = &$s['seats'][$i];
    $due = $s['cur'] - $p['street'];
    if ($op === 'fold') { $p['folded'] = true; $p['last'] = 'Couché'; }
    elseif ($op === 'check') { if ($due > 0) fail('Il faut suivre ou se coucher'); $p['last'] = 'Parole'; }
    elseif ($op === 'call') { if ($due <= 0) fail('Action impossible'); pk_put($p, $due); $p['last'] = $p['allin'] ? 'Tapis' : 'Suit'; }
    elseif ($op === 'raise') {
        $max = $p['street'] + $p['stack'];
        if ($p['acted']) fail('Vous ne pouvez plus relancer sur ce tour');
        $to = min($to, $max);
        if ($to <= $s['cur'] || ($to < $s['cur'] + $s['min'] && $to < $max)) fail('Relance trop faible');
        $size = $to - $s['cur'];
        pk_put($p, $to - $p['street']);
        if ($size >= $s['min']) {               // une vraie relance redonne la parole à tout le monde
            $s['min'] = $size;
            foreach ($s['seats'] as $k => &$o) if ($o && $k !== $i) $o['acted'] = false;
            unset($o);
        }
        $s['cur'] = $to; $p['last'] = $p['allin'] ? 'Tapis' : 'Relance';
    } else fail('Action impossible');
    $p['acted'] = true;
    unset($p);
    pk_next($s, $i, $level);
}
function pk_leave(array &$s, int $i, int $level): void {
    $p = $s['seats'][$i];
    if ($p['stack'] > 0) credit($p['uid'], $p['stack']);
    $s['seats'][$i]['stack'] = 0; $s['seats'][$i]['gone'] = true;
    if (in_array($s['phase'], ['pre', 'flop', 'turn', 'river'], true) && $p['in'] && !$p['folded'] && !$p['allin']) {
        if ($s['turn'] === $i) pk_apply($s, $i, 'fold', 0, $level);
        else { $s['seats'][$i]['folded'] = true; if (count(pk_alive($s)) === 1) pk_showdown($s, false); }
    } elseif ($s['phase'] === 'wait') free_seat($s, $i, 'poker');
}

/* ---------------- Chargement et vues ---------------- */
function table_tick(array &$s, string $game, int $level): void { if ($game === 'braquage') heist_tick($s); elseif ($game === 'poker') pk_tick($s, $level); else bj_tick($s); }
function table_save(int $id, array $s): void { q('UPDATE tables SET state=? WHERE id=?', [json_encode($s), $id]); }
/** Fait avancer les tables occupées, même si leurs joueurs ont fermé le jeu. */
function tables_sweep(): void {
    foreach (q('SELECT DISTINCT table_id FROM seats')->fetchAll() as ['table_id' => $id]) tx(function () use ($id) {
        $t = row('SELECT * FROM tables WHERE id=?', [$id]);
        if (!$t) return;
        $s = json_decode($t['state'], true);
        table_tick($s, $t['game'], (int)$t['level']);
        table_save((int)$id, $s);
    });
}
function table_join(int $uid, string $game, int $level): array {
    $mine = row('SELECT t.* FROM seats x JOIN tables t ON t.id=x.table_id WHERE x.user_id=? AND x.game=?', [$uid, $game]);
    if ($mine) {
        $s = json_decode($mine['state'], true); $i = seat_of($s, $uid);
        if ($i !== null && (int)$mine['level'] === $level && ($game !== 'poker' || $s['seats'][$i]['stack'] > 0)) {
            $s['seats'][$i]['gone'] = false; $s['seats'][$i]['seen'] = now(); $s['seats'][$i]['timeouts'] = 0;
            return [(int)$mine['id'], $s, $level];
        }
        if ($i !== null) {
            if ($game === 'poker') { if (!in_array($s['phase'], ['wait', 'show'], true) && $s['seats'][$i]['in']) fail('Attendez la fin de la main en cours'); if ($s['seats'][$i]['stack'] > 0) credit($uid, $s['seats'][$i]['stack']); }
            else { if ($s['seats'][$i]['hands']) fail('Attendez la fin de la main en cours'); if ($s['seats'][$i]['bet']) credit($uid, $s['seats'][$i]['bet']); }
            free_seat($s, $i, $game); table_save((int)$mine['id'], $s);
        } else q('DELETE FROM seats WHERE user_id=? AND game=?', [$uid, $game]);
    }
    // la table la plus remplie avec une place libre, pour que les joueurs se retrouvent
    $best = null;
    foreach (q('SELECT * FROM tables WHERE game=? AND level=? ORDER BY id', [$game, $level])->fetchAll() as $t) {
        $s = json_decode($t['state'], true); $n = count(seated($s));
        if ($n < SEATS && (!$best || $n > $best[2])) $best = [(int)$t['id'], $s, $n];
    }
    if (!$best) { $s = new_state($game); q('INSERT INTO tables(game,level,state) VALUES(?,?,?)', [$game, $level, json_encode($s)]); $best = [(int)db()->lastInsertId(), $s, 0]; }
    [$id, $s] = $best;
    $i = 0; while ($s['seats'][$i]) $i++;
    $seat = ['uid' => $uid, 'seen' => now(), 'gone' => false, 'timeouts' => 0];
    if ($game === 'poker') {
        $buy = PK_LEVELS[$level][2];
        debit($uid, $buy);
        $seat += ['stack' => $buy, 'in' => false, 'cards' => [], 'street' => 0, 'total' => 0, 'folded' => false, 'allin' => false, 'acted' => false, 'last' => ''];
    } else $seat += ['bet' => 0, 'hands' => [], 'idle' => 0];
    $s['seats'][$i] = $seat;
    q('INSERT OR REPLACE INTO seats VALUES(?,?,?)', [$uid, $game, $id]);
    return [$id, $s, $level];
}
function table_view(array $s, string $game, int $level, int $uid): array {
    $me = seat_of($s, $uid);
    $v = ['game' => $game, 'level' => $level, 'phase' => $s['phase'], 'in' => $s['until'] ? max(0, $s['until'] - now()) : 0, 'hand' => $s['hand'], 'me' => $me, 'seats' => []];
    $users = [];
    foreach ($s['seats'] as $i => $p) {
        if (!$p) { $v['seats'][] = null; continue; }
        $u = user_row($p['uid']); $users[$i] = $u;
        $view = ['user' => public_user($u) + ['skin' => $u['skin']]];
        if ($game === 'blackjack') {
            $view['bet'] = $p['bet'] / 100;
            $view['hands'] = array_map(fn($h) => ['cards' => $h['cards'], 'value' => bj_value($h['cards'])[0], 'bet' => $h['bet'] / 100, 'result' => $h['result'], 'payout' => $h['payout'] / 100], $p['hands']);
        } else {
            $open = $i === $me || ($s['phase'] === 'show' && !empty($s['shown']) && $p['in'] && !$p['folded']);
            $view += ['stack' => $p['stack'] / 100, 'bet' => $p['street'] / 100, 'folded' => $p['folded'], 'allin' => $p['allin'], 'in' => $p['in'], 'last' => $p['last'],
                'cards' => $open ? $p['cards'] : array_fill(0, count($p['cards']), null),
                'label' => $i === $me && $p['cards'] && count($s['board']) >= 3 ? HAND_NAMES[best_hand(array_merge($p['cards'], $s['board']))[0]] : ''];
        }
        $v['seats'][] = $view;
    }
    if ($game === 'blackjack') {
        $hidden = $s['phase'] === 'play';
        $v['turn'] = $s['turn'];
        $v['dealer'] = $hidden ? [$s['dealer'][0], null] : $s['dealer'];
        $v['dealerValue'] = $s['dealer'] ? bj_value($hidden ? [$s['dealer'][0]] : $s['dealer'])[0] : 0;
        $v['split'] = $me !== null && $s['phase'] === 'play' && $s['turn'] && $s['turn'][0] === $me && bj_can_split($s['seats'][$me]);
    } else {
        $pot = 0; foreach (seated($s) as $p) $pot += $p['total'];
        $v += ['turn' => $s['turn'], 'board' => $s['board'], 'pot' => $pot / 100, 'button' => $s['button'], 'result' => $s['result'],
            'blinds' => [PK_LEVELS[$level][0] / 100, PK_LEVELS[$level][1] / 100]];
        if ($me !== null && $s['turn'] === $me) {
            $p = $s['seats'][$me]; $max = $p['street'] + $p['stack'];
            $v['can'] = ['call' => min($p['stack'], $s['cur'] - $p['street']) / 100, 'min' => min($max, $s['cur'] + $s['min']) / 100, 'max' => $max / 100,
                'raise' => !$p['acted'] && $max > $s['cur'], 'cur' => $s['cur'] / 100];
        }
    }
    return $v;
}

/* ---------------- Actions ---------------- */
function table_action(string $action): ?array {
    if ($action === 'lobby') {
        me(); tables_sweep();
        $count = [];
        foreach (q('SELECT t.game, t.level, COUNT(*) n FROM seats x JOIN tables t ON t.id=x.table_id GROUP BY t.game, t.level')->fetchAll() as $r) $count[$r['game'] . $r['level']] = (int)$r['n'];
        return ['count' => (object)$count, 'levels' => array_map(fn($l) => ['small' => $l[0] / 100, 'big' => $l[1] / 100, 'buy' => $l[2] / 100], PK_LEVELS)];
    }
    if ($action !== 'table') return null;
    $u = me(); $id = (int)$u['id']; $in = body();
    session_write_close();
    $game = ($in['game'] ?? '') === 'poker' ? 'poker' : 'blackjack';
    $level = $game === 'poker' ? max(0, min(count(PK_LEVELS) - 1, (int)($in['level'] ?? 0))) : 0;
    $op = (string)($in['op'] ?? 'state');
    return tx(function () use ($id, $game, $level, $op, $in) {
        if ($op === 'join') {
            [$tid, $s, $lvl] = table_join($id, $game, $level);
        } else {
            $t = row('SELECT t.* FROM seats x JOIN tables t ON t.id=x.table_id WHERE x.user_id=? AND x.game=?', [$id, $game]);
            if (!$t) return ['table' => null, 'balance' => balance($id)];
            $tid = (int)$t['id']; $lvl = (int)$t['level']; $s = json_decode($t['state'], true);
        }
        $i = seat_of($s, $id);
        if ($i === null) { q('DELETE FROM seats WHERE user_id=? AND game=?', [$id, $game]); return ['table' => null, 'balance' => balance($id)]; }
        if ($op === 'leave') {
            if ($game === 'poker') pk_leave($s, $i, $lvl);
            else {
                if ($s['phase'] === 'bet') { if ($s['seats'][$i]['bet']) credit($id, $s['seats'][$i]['bet']); free_seat($s, $i, $game); }
                else $s['seats'][$i]['gone'] = true;
            }
            table_tick($s, $game, $lvl); table_save($tid, $s);
            return ['table' => null, 'balance' => balance($id)];
        }
        $s['seats'][$i]['seen'] = now(); $s['seats'][$i]['gone'] = false;
        table_tick($s, $game, $lvl);
        $i = seat_of($s, $id);
        if ($i !== null && !in_array($op, ['state', 'join'], true)) {
            if ($game === 'blackjack') bj_act($s, $i, $op, $in);
            else {
                if ($s['turn'] !== $i) fail('Ce n’est pas votre tour');
                $s['seats'][$i]['timeouts'] = 0;
                pk_apply($s, $i, $op, (int)round((float)($in['amount'] ?? 0) * 100), $lvl);
            }
            table_tick($s, $game, $lvl);
        }
        table_save($tid, $s);
        return ['table' => seat_of($s, $id) === null ? null : table_view($s, $game, $lvl, $id), 'balance' => balance($id)];
    });
}
