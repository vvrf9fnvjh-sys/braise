<?php
declare(strict_types=1);
/* Code de secours, blocage et signalement, parrainage, personnage 2D, course de créatures et braquage en équipe. */

function migrate_party(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 7) return;
        db()->exec("ALTER TABLE users ADD COLUMN recovery TEXT NOT NULL DEFAULT '';
        ALTER TABLE users ADD COLUMN look TEXT NOT NULL DEFAULT '';
        ALTER TABLE users ADD COLUMN look_on INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN muted_until INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN invited_by INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN invite_paid INTEGER NOT NULL DEFAULT 0;
        CREATE INDEX users_invited ON users(invited_by);
        CREATE TABLE blocks(user_id INTEGER NOT NULL, other_id INTEGER NOT NULL, PRIMARY KEY(user_id, other_id));
        CREATE TABLE reports(id INTEGER PRIMARY KEY, by_id INTEGER NOT NULL, user_id INTEGER NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL);
        CREATE INDEX reports_user ON reports(user_id, created);
        CREATE TABLE races(n INTEGER PRIMARY KEY, runners TEXT NOT NULL, result TEXT NOT NULL DEFAULT '', settled INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE race_bets(n INTEGER NOT NULL, user_id INTEGER NOT NULL, runner INTEGER NOT NULL, amount INTEGER NOT NULL, payout INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(n, user_id));
        PRAGMA user_version=7;");
    });
}

/* ---------------- Code de secours ---------------- */
/** 12 caractères sans confusion possible (ni O/0, ni I/1) : seule l'empreinte est gardée. */
function new_recovery(int $uid): string {
    $abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; $c = '';
    for ($i = 0; $i < 12; $i++) $c .= $abc[random_int(0, 31)];
    q('UPDATE users SET recovery=? WHERE id=?', [hash('sha256', $c), $uid]);
    return implode('-', str_split($c, 4));
}
/** Une session ouverte avec un ancien mot de passe n'est plus valable. */
function pass_mark(array $u): string { return substr(hash('sha256', $u['pass']), 0, 16); }

/* ---------------- Blocage et signalement ---------------- */
const REASONS = ['photo' => 'Photo choquante', 'insulte' => 'Insultes ou harcèlement', 'arnaque' => 'Arnaque', 'pseudo' => 'Pseudo choquant'];
const REPORTS_TO_MUTE = 3;             // trois joueurs différents en une semaine
function is_blocked(int $a, int $b): bool { return (bool)row('SELECT 1 x FROM blocks WHERE (user_id=? AND other_id=?) OR (user_id=? AND other_id=?)', [$a, $b, $b, $a]); }
function not_blocked(int $a, int $b): void { if (is_blocked($a, $b)) fail('Vous ne pouvez pas contacter ce joueur'); }
function not_muted(array $u): void { if ((int)$u['muted_until'] > now()) fail('Votre compte a été signalé : messages suspendus pendant 24 heures'); }

/* ---------------- Parrainage ---------------- */
const INVITE_REWARD = 20000;
const INVITE_GAMES = 20;
const INVITE_WAGER = 2000;
const INVITE_MAX = 20;
/** Appelé à chaque pari réglé : la prime tombe quand l'invité a vraiment joué. */
function invite_check(int $uid): void {
    $u = row('SELECT id, invited_by, invite_paid, bets_count, wagered FROM users WHERE id=?', [$uid]);
    if (!$u['invited_by'] || $u['invite_paid'] || $u['bets_count'] < INVITE_GAMES || $u['wagered'] < INVITE_WAGER) return;
    $by = (int)$u['invited_by'];
    q('UPDATE users SET invite_paid=1 WHERE id=?', [$uid]);
    credit($uid, INVITE_REWARD);
    note($by, $uid, 'Prime d’invitation : ' . eur(INVITE_REWARD), 'gift');
    if (row('SELECT COUNT(*) n FROM users WHERE invited_by=? AND invite_paid=1', [$by])['n'] <= INVITE_MAX) {
        credit($by, INVITE_REWARD);
        note($uid, $by, 'Prime d’invitation : ' . eur(INVITE_REWARD), 'gift');
    }
}

/* ---------------- Personnage 2D ---------------- */
/** Palier nécessaire pour chaque choix : 0 = libre, 1 = Bronze, 2 = Argent, 3 = Or... */
const LOOKS = [    // palier nécessaire pour chaque élément ; les nouvelles familles s'ajoutent à la fin
    'skin' => [0, 0, 0, 0, 0, 0, 0, 0, 0], 'hair' => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], 'hairc' => [0, 0, 0, 0, 0, 0, 1, 2, 0, 0, 1, 2, 0], 'eyes' => [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 0], 'mouth' => [0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    'top' => [0, 0, 0, 1, 2, 4, 0, 0, 0, 0, 1, 2, 0], 'topc' => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'extra' => [0, 0, 0, 1, 1, 2, 3, 5, 0, 0, 0, 0, 1, 1, 2, 3], 'back' => [0, 0, 0, 0, 1, 3, 0, 0, 0, 0, 1, 2, 0],
    'kind' => [0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 0], 'beard' => [0, 0, 0, 0, 0, 0, 0], 'mark' => [0, 0, 0, 0, 0, 0, 1],
];

/* ---------------- Course de créatures ---------------- */
const RACE_CYCLE = 60;                 // une course par minute : mises, course, résultat
const RACE_BETS = 38;
const RACE_RUN = 14;
const RACE_ODDS = [34, 24, 17, 12, 8, 5];   // chances en %, attribuées au hasard aux six créatures

function race_mult(int $p): float { return floor(9700 / $p) / 100; }
function race_get(int $n): array {
    $r = row('SELECT * FROM races WHERE n=?', [$n]);
    if (!$r) {
        $keys = array_keys(catalog()['creatures']); $odds = RACE_ODDS; $runners = [];
        for ($i = 0; $i < 6; $i++) {
            $ref = array_splice($keys, random_int(0, count($keys) - 1), 1)[0];
            $runners[] = ['ref' => $ref, 'p' => array_splice($odds, random_int(0, count($odds) - 1), 1)[0]];
        }
        q('INSERT INTO races(n,runners) VALUES(?,?)', [$n, json_encode($runners)]);
        $r = row('SELECT * FROM races WHERE n=?', [$n]);
    }
    return $r;
}
/** Tire l'arrivée une fois les mises fermées, puis paie à la fin de la course. */
function races_settle(): void {
    if (!row('SELECT 1 x FROM races WHERE settled=0 AND n*?+?<=? LIMIT 1', [RACE_CYCLE, RACE_BETS, now()])) return;
    tx(function () {
        foreach (q('SELECT * FROM races WHERE settled=0 AND n*?+?<=?', [RACE_CYCLE, RACE_BETS, now()])->fetchAll() as $r) {
            $n = (int)$r['n']; $order = json_decode($r['result'], true);
            if (!$order) {
                $left = array_map(fn($x) => $x['p'], json_decode($r['runners'], true)); $order = [];
                while ($left) {
                    $x = random_int(1, array_sum($left));
                    foreach ($left as $i => $p) { $x -= $p; if ($x <= 0) { $order[] = $i; unset($left[$i]); break; } }
                }
                q('UPDATE races SET result=? WHERE n=?', [json_encode($order), $n]);
            }
            if (now() < $n * RACE_CYCLE + RACE_BETS + RACE_RUN) continue;
            $p = json_decode($r['runners'], true)[$order[0]]['p'];
            foreach (q('SELECT * FROM race_bets WHERE n=?', [$n])->fetchAll() as $b) {
                $pay = (int)$b['runner'] === $order[0] ? (int)floor($b['amount'] * race_mult($p)) : 0;
                q('UPDATE race_bets SET payout=? WHERE n=? AND user_id=?', [$pay, $n, $b['user_id']]);
                settle((int)$b['user_id'], 'course', (int)$b['amount'], $pay);
            }
            q('UPDATE races SET settled=1 WHERE n=?', [$n]);
        }
        q('DELETE FROM races WHERE settled=1 AND n<?', [intdiv(now(), RACE_CYCLE) - 60]);
        q('DELETE FROM race_bets WHERE n<?', [intdiv(now(), RACE_CYCLE) - 1500]);
    });
}
function race_payload(int $uid): array {
    races_settle();
    $n = intdiv(now(), RACE_CYCLE); $r = tx(fn() => race_get($n));
    $at = round(microtime(true) + (int)getenv('BRAISE_NOW_OFFSET') - $n * RACE_CYCLE, 2);   // au centième, pour que tous voient la même image
    $cat = catalog()['creatures'];
    $runners = array_map(fn($x) => ['ref' => $x['ref'], 'name' => $cat[$x['ref']]['name'], 'mult' => race_mult($x['p'])], json_decode($r['runners'], true));
    $bets = array_map(fn($b) => ['user' => public_user($b), 'runner' => (int)$b['runner'], 'amount' => $b['amount'] / 100],
        q('SELECT b.runner, b.amount, u.* FROM race_bets b JOIN users u ON u.id=b.user_id WHERE b.n=? ORDER BY b.amount DESC LIMIT 20', [$n])->fetchAll());
    $mine = row('SELECT * FROM race_bets WHERE n=? AND user_id=?', [$n, $uid]);
    return ['n' => $n, 'at' => $at, 'bets' => RACE_BETS, 'run' => RACE_RUN, 'cycle' => RACE_CYCLE, 'runners' => $runners, 'order' => $r['result'] ? json_decode($r['result'], true) : null,
        'players' => $bets, 'mine' => $mine ? ['runner' => (int)$mine['runner'], 'amount' => $mine['amount'] / 100, 'payout' => $mine['payout'] / 100] : null, 'balance' => balance($uid)];
}

/* ---------------- Braquage : jusqu'à 4 joueurs, trois portes, une seule piégée ---------------- */
const HEIST_STAKES = [1000, 5000, 25000];
const HEIST_ROOMS = 6;
const HEIST_WAIT = 15;
const HEIST_VOTE = 15;
/** Deux portes sur trois sont sûres : chaque salle multiplie par 1,5, moins 3 % pour la maison. */
function heist_mult(int $rooms): float { return $rooms < 1 ? 0.0 : floor(97 * 1.5 ** $rooms) / 100; }
function heist_state(): array { return ['seats' => array_fill(0, SEATS, null), 'phase' => 'lobby', 'until' => 0, 'turn' => null, 'hand' => 0, 'room' => 0, 'last' => null]; }
function heist_in(array $s): array { return array_filter($s['seats'], fn($p) => $p && $p['out'] === null); }
function heist_out(array &$s, int $i, float $mult): void {
    $p = $s['seats'][$i]; $pay = (int)floor($p['stake'] * $mult + 1e-6);
    settle($p['uid'], 'braquage', $p['stake'], $pay, $p['at'] ?? null);
    $s['seats'][$i]['out'] = $pay;
}
function heist_tick(array &$s): void {
    $now = now();
    foreach ($s['seats'] as &$p) if ($p && $now - $p['seen'] > GONE_AFTER) $p['gone'] = true;
    unset($p);
    for ($guard = 0; $guard < 30; $guard++) {
        if ($s['phase'] === 'lobby') {
            foreach ($s['seats'] as $i => $p) if ($p && $p['gone']) { credit($p['uid'], $p['stake']); free_seat($s, $i, 'braquage'); }
            $n = count(seated($s));
            if (!$n) { $s['until'] = 0; return; }
            if (!$s['until']) $s['until'] = $now + HEIST_WAIT;
            if ($n === SEATS) $s['until'] = min($s['until'], $now + 3);
            if ($now < $s['until']) return;
            $s['phase'] = 'vote'; $s['room'] = 1; $s['until'] = $now + HEIST_VOTE; $s['hand']++; $s['last'] = null;
        } elseif ($s['phase'] === 'vote') {
            $in = heist_in($s);
            if ($now < $s['until'] && array_filter($in, fn($p) => $p['vote'] === null && !$p['gone'])) return;
            foreach ($in as $i => $p) if ($s['room'] > 1 && ($p['vote'] === null || $p['vote'] === 'leave')) heist_out($s, $i, heist_mult($s['room'] - 1));
            $in = heist_in($s);
            if (!$in) { $s['phase'] = 'end'; $s['until'] = $now + 7; $s['last'] = null; continue; }
            $count = array_count_values(array_filter(array_map(fn($p) => $p['vote'], $in), 'is_int')) ?: [random_int(0, 2) => 1];
            $best = array_keys($count, max($count)); $door = $best[random_int(0, count($best) - 1)]; $trap = random_int(0, 2);
            $s['last'] = ['door' => $door, 'trap' => $trap, 'room' => $s['room'], 'ok' => $door !== $trap];
            if ($door === $trap) foreach (array_keys($in) as $i) heist_out($s, $i, 0);
            elseif ($s['room'] === HEIST_ROOMS) foreach (array_keys($in) as $i) heist_out($s, $i, heist_mult(HEIST_ROOMS));
            $s['phase'] = heist_in($s) ? 'reveal' : 'end';
            $s['until'] = $now + ($s['phase'] === 'end' ? 9 : 4);
        } elseif ($s['phase'] === 'reveal') {
            if ($now < $s['until']) return;
            foreach ($s['seats'] as &$p) if ($p) $p['vote'] = null;
            unset($p);
            $s['room']++; $s['phase'] = 'vote'; $s['until'] = $now + HEIST_VOTE;
        } else {
            if ($now < $s['until']) return;
            foreach ($s['seats'] as $i => $p) if ($p) free_seat($s, $i, 'braquage');
            $s = array_merge(heist_state(), ['hand' => $s['hand']]);
        }
    }
}
function heist_view(array $s, int $level, int $uid): array {
    $me = seat_of($s, $uid);
    return ['phase' => $s['phase'], 'in' => $s['until'] ? max(0, $s['until'] - now()) : 0, 'room' => $s['room'], 'rooms' => HEIST_ROOMS, 'me' => $me, 'last' => $s['last'], 'hand' => $s['hand'],
        'stake' => HEIST_STAKES[$level] / 100, 'mults' => array_map('heist_mult', range(1, HEIST_ROOMS)),
        'seats' => array_map(fn($p) => $p ? ['user' => public_user(user_row($p['uid'])), 'vote' => $p['vote'], 'out' => $p['out'] === null ? null : $p['out'] / 100] : null, $s['seats'])];
}
function heist_action(int $id, array $in): array {
    $level = max(0, min(count(HEIST_STAKES) - 1, (int)($in['level'] ?? 0))); $op = (string)($in['op'] ?? 'state');
    return tx(function () use ($id, $level, $op, $in) {
        $t = row("SELECT t.* FROM seats x JOIN tables t ON t.id=x.table_id WHERE x.user_id=? AND x.game='braquage'", [$id]);
        if (!$t && $op === 'join') {
            // une équipe qui attend encore du monde, sinon une nouvelle
            $best = null;
            foreach (q("SELECT * FROM tables WHERE game='braquage' AND level=? ORDER BY id", [$level])->fetchAll() as $c) {
                $s = json_decode($c['state'], true); heist_tick($s); table_save((int)$c['id'], $s); $n = count(seated($s));
                if ($s['phase'] === 'lobby' && $n < SEATS && (!$best || $n > $best[2])) $best = [(int)$c['id'], $s, $n];
            }
            if (!$best) { $s = heist_state(); q("INSERT INTO tables(game,level,state) VALUES('braquage',?,?)", [$level, json_encode($s)]); $best = [(int)db()->lastInsertId(), $s, 0]; }
            [$tid, $s] = $best;
            debit($id, HEIST_STAKES[$level]);
            $i = 0; while ($s['seats'][$i]) $i++;
            $s['seats'][$i] = ['uid' => $id, 'seen' => now(), 'at' => now(), 'gone' => false, 'stake' => HEIST_STAKES[$level], 'vote' => null, 'out' => null];
            q("INSERT OR REPLACE INTO seats VALUES(?,'braquage',?)", [$id, $tid]);
        } elseif (!$t) return ['heist' => null, 'balance' => balance($id)];
        else { $tid = (int)$t['id']; $level = (int)$t['level']; $s = json_decode($t['state'], true); }
        $i = seat_of($s, $id);
        if ($i === null) { q("DELETE FROM seats WHERE user_id=? AND game='braquage'", [$id]); return ['heist' => null, 'balance' => balance($id)]; }
        if ($op === 'quit') {
            $s['seats'][$i]['gone'] = true;
            if ($s['phase'] === 'end' || $s['seats'][$i]['out'] !== null) free_seat($s, $i, 'braquage');
        } else { $s['seats'][$i]['seen'] = now(); $s['seats'][$i]['gone'] = false; }
        heist_tick($s);
        $i = seat_of($s, $id);
        if ($op === 'vote' && $i !== null) {
            $v = $in['vote'] ?? null;
            if ($s['phase'] !== 'vote' || $s['seats'][$i]['out'] !== null) fail('Le vote est fermé');
            if ($v === 'leave' ? $s['room'] < 2 : !in_array($v, [0, 1, 2], true)) fail('Action impossible');
            $s['seats'][$i]['vote'] = $v;
            heist_tick($s);
        }
        table_save($tid, $s);
        return ['heist' => $op === 'quit' || seat_of($s, $id) === null ? null : heist_view($s, $level, $id), 'balance' => balance($id)];
    });
}

/* ---------------- Actions ---------------- */
function party_action(string $action): ?array {
    if (!in_array($action, ['code', 'report', 'block', 'blocked', 'invite', 'look', 'race', 'race_bet', 'heist'], true)) return null;
    $u = me(); $id = (int)$u['id']; $in = body();
    session_write_close();
    switch ($action) {
    case 'code':
        if (!password_verify((string)($in['password'] ?? ''), $u['pass'])) fail('Mot de passe incorrect');
        $code = new_recovery($id);
        return ['code' => $code, 'me' => me_payload(user_row($id))];

    case 'block':
        $p = other($id, $in['id'] ?? 0); $pid = (int)$p['id'];
        if (!empty($in['add'])) { q('INSERT OR IGNORE INTO blocks VALUES(?,?)', [$id, $pid]); q('DELETE FROM friends WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)', [$id, $pid, $pid, $id]); }
        else q('DELETE FROM blocks WHERE user_id=? AND other_id=?', [$id, $pid]);
        return ['blocked' => !empty($in['add'])];

    case 'blocked':
        return ['users' => array_map('public_user', q('SELECT u.* FROM blocks b JOIN users u ON u.id=b.other_id WHERE b.user_id=?', [$id])->fetchAll())];

    case 'report':
        $p = other($id, $in['id'] ?? 0); $pid = (int)$p['id']; $why = (string)($in['reason'] ?? '');
        if (!isset(REASONS[$why])) fail('Choisissez une raison');
        if ($u['bets_count'] < 10) fail('Jouez au moins 10 parties avant de signaler un joueur');
        if (row('SELECT 1 x FROM reports WHERE by_id=? AND user_id=? AND created>?', [$id, $pid, now() - 604800])) fail('Vous avez déjà signalé ce joueur');
        return tx(function () use ($id, $pid, $why, $u, $p) {
            q('INSERT INTO reports(by_id,user_id,reason,created) VALUES(?,?,?,?)', [$id, $pid, $why, now()]);
            $n = (int)row('SELECT COUNT(DISTINCT by_id) n FROM reports WHERE user_id=? AND created>?', [$pid, now() - 604800])['n'];
            if ($n >= REPORTS_TO_MUTE) q('UPDATE users SET muted_until=? WHERE id=?', [now() + 86400, $pid]);
            // journal lisible par le propriétaire du site (dossier non accessible depuis internet)
            @file_put_contents(dirname(getenv('BRAISE_DB') ?: __DIR__ . '/../data/x') . '/signalements.txt',
                date('d/m/Y H:i', now()) . "  {$p['username']}  signalé par {$u['username']}  : " . REASONS[$why] . "  ($n cette semaine)" . ($p['avatar_file'] ? "  photo : uploads/{$p['avatar_file']}" : '') . "\n", FILE_APPEND | LOCK_EX);
            return [];
        });

    case 'invite':
        $rows = q('SELECT * FROM users WHERE invited_by=? ORDER BY id DESC LIMIT 50', [$id])->fetchAll();
        return ['reward' => INVITE_REWARD / 100, 'games' => INVITE_GAMES, 'wager' => INVITE_WAGER / 100, 'max' => INVITE_MAX,
            'list' => array_map(fn($r) => public_user($r) + ['paid' => (bool)$r['invite_paid'], 'games' => min(INVITE_GAMES, (int)$r['bets_count'])], $rows)];

    case 'look':
        $look = []; $tier = tier((int)$u['wagered']);
        foreach (LOOKS as $k => $need) {
            $v = $in['look'][$k] ?? 0;
            if (!is_int($v) || !isset($need[$v])) fail('Personnage invalide');
            if ($need[$v] > $tier) fail('Cet élément se débloque à un palier supérieur');
            $look[] = $v;
        }
        q('UPDATE users SET look=?, look_on=1 WHERE id=?', [implode('.', $look), $id]);
        return ['me' => me_payload(user_row($id))];

    case 'race': return ['race' => race_payload($id)];

    case 'race_bet':
        $runner = $in['runner'] ?? null; $amt = (int)round((float)(is_numeric($in['amount'] ?? null) ? $in['amount'] : 0) * 100);
        if (!is_int($runner) || $runner < 0 || $runner > 5) fail('Choisissez une créature');
        if ($amt < 100 || $amt > 100000) fail('Mise entre 1 et 1 000 Braises');
        tx(function () use ($id, $runner, $amt) {
            $n = intdiv(now(), RACE_CYCLE); race_get($n);
            if (now() - $n * RACE_CYCLE >= RACE_BETS) fail('Les mises sont fermées');
            if (row('SELECT 1 x FROM race_bets WHERE n=? AND user_id=?', [$n, $id])) fail('Vous avez déjà misé sur cette course');
            debit($id, $amt); q('INSERT INTO race_bets(n,user_id,runner,amount) VALUES(?,?,?,?)', [$n, $id, $runner, $amt]);
        });
        return ['race' => race_payload($id)];

    case 'heist': return heist_action($id, $in);
    }
    return null;
}
