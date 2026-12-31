<?php
declare(strict_types=1);
/* Missions du jour, badges, amis et échanges d'objets. */

const MISSIONS = [
    'play'  => ['Jouer 10 parties', 10, 2000],
    'games' => ['Essayer 3 jeux différents', 3, 3000],
    'wins'  => ['Gagner 3 parties', 3, 3000],
];
const MISSION_BET = 100;          // seules les mises d'au moins 1 Braise comptent
const TRADE_KINDS = ['creature', 'weapon', 'skin'];

function migrate_social(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 4) return;
        db()->exec("
        CREATE TABLE claims(user_id INTEGER NOT NULL, day TEXT NOT NULL, key TEXT NOT NULL, PRIMARY KEY(user_id, day, key));
        CREATE TABLE badges(user_id INTEGER NOT NULL, key TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id, key));
        CREATE TABLE friends(user_id INTEGER NOT NULL, friend_id INTEGER NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id, friend_id));
        CREATE TABLE trades(id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, give_kind TEXT NOT NULL, give_ref TEXT NOT NULL,
          want_kind TEXT NOT NULL DEFAULT '', want_ref TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL);
        PRAGMA user_version=4;");
    });
}

/* ---------------- Missions ---------------- */
function mission_list(int $uid): array {
    $day = date('Y-m-d', now());
    $s = row('SELECT COUNT(*) play, COUNT(DISTINCT game) games, COALESCE(SUM(payout>amount),0) wins FROM bets WHERE user_id=? AND amount>=? AND created>=?',
             [$uid, MISSION_BET, strtotime($day)]);
    $done = array_column(q('SELECT key FROM claims WHERE user_id=? AND day=?', [$uid, $day])->fetchAll(), 'key');
    $out = [];
    foreach (MISSIONS as $k => [$label, $goal, $reward])
        $out[] = ['key' => $k, 'label' => $label, 'goal' => $goal, 'progress' => min($goal, (int)$s[$k]), 'reward' => $reward / 100, 'claimed' => in_array($k, $done, true)];
    return $out;
}

/* ---------------- Badges : une fois obtenus, ils restent ---------------- */
function award_badges(int $uid): void {
    $u = user_row($uid);
    $count = fn(string $sql) => (int)row($sql, [$uid])['n'];
    $creatures = $count("SELECT COUNT(DISTINCT ref) n FROM items WHERE user_id=? AND kind='creature'");
    $earned = [
        'debut' => $u['bets_count'] >= 1, 'habitue' => $u['bets_count'] >= 100, 'acharne' => $u['bets_count'] >= 1000,
        'x10' => $u['best_mult'] >= 10, 'x100' => $u['best_mult'] >= 100,
        'flamme7' => $u['streak'] >= 7, 'flamme30' => $u['streak'] >= 30,
        'eleveur' => $creatures >= 10, 'album' => $creatures >= count(catalog()['creatures']),
        'lame' => (bool)row("SELECT 1 x FROM items WHERE user_id=? AND kind='weapon' AND ref LIKE '%.or.%'", [$uid]),
        'riche' => $u['balance'] >= 1000000, 'millionnaire' => $u['balance'] >= 100000000,
        'duel' => $count("SELECT COUNT(*) n FROM duels WHERE winner=?") >= 1,
        'tirage' => $count("SELECT COUNT(*) n FROM tickets WHERE user_id=? AND prize>0") >= 1,
        'ami' => $count("SELECT COUNT(*) n FROM friends WHERE user_id=?") >= 3,
        'luxe' => $count("SELECT COUNT(*) n FROM items WHERE user_id=? AND kind='prestige'") >= 1,
    ];
    foreach ($earned as $k => $ok) if ($ok) q('INSERT OR IGNORE INTO badges VALUES(?,?,?)', [$uid, $k, now()]);
}
function badge_keys(int $uid): array { return array_column(q('SELECT key FROM badges WHERE user_id=?', [$uid])->fetchAll(), 'key'); }
function is_friend(int $uid, int $other): bool { return (bool)row('SELECT 1 x FROM friends WHERE user_id=? AND friend_id=?', [$uid, $other]); }

/* ---------------- Échanges ---------------- */
function owned_item(int $uid, string $kind, string $ref): ?array {
    return row('SELECT * FROM items WHERE user_id=? AND kind=? AND ref=? ORDER BY id LIMIT 1', [$uid, $kind, $ref]);
}
function move_item(array $item, int $to): void {
    q('UPDATE items SET user_id=? WHERE id=?', [$to, $item['id']]);
    // le skin cédé n'est plus porté s'il n'en reste aucun exemplaire
    if ($item['kind'] === 'skin' && !owned_item((int)$item['user_id'], 'skin', $item['ref']))
        q("UPDATE users SET skin='' WHERE id=? AND skin=?", [$item['user_id'], $item['ref']]);
}
function need_games(int $uid): void {
    if (user_row($uid)['bets_count'] < 20) fail('Jouez au moins 20 parties avant de faire un échange');
}
function trade_view(array $t, int $uid): array {
    $mine = (int)$t['from_id'] === $uid;
    return ['id' => (int)$t['id'], 'mine' => $mine, 'status' => $t['status'], 'peer' => public_user(user_row((int)($mine ? $t['to_id'] : $t['from_id']))),
        'give' => ['kind' => $t['give_kind'], 'ref' => $t['give_ref']],
        'want' => $t['want_kind'] ? ['kind' => $t['want_kind'], 'ref' => $t['want_ref']] : null];
}

/* ---------------- Actions ---------------- */
function social_action(string $action): ?array {
    $u = me(); $id = (int)$u['id']; $in = body();
    switch ($action) {
    case 'tournament': return ['tour' => tour_payload($id)];
    case 'tour_join': tx(fn() => tour_join($id)); return ['tour' => tour_payload($id)];

    case 'missions': return ['missions' => mission_list($id)];

    case 'mission':
        return tx(function () use ($id, $in) {
            foreach (mission_list($id) as $m) {
                if ($m['key'] !== ($in['key'] ?? '')) continue;
                if ($m['claimed']) fail('Récompense déjà récupérée aujourd’hui');
                if ($m['progress'] < $m['goal']) fail('Mission pas encore terminée');
                q('INSERT INTO claims VALUES(?,?,?)', [$id, date('Y-m-d', now()), $m['key']]);
                credit($id, (int)round($m['reward'] * 100));
                return ['reward' => $m['reward'], 'missions' => mission_list($id), 'me' => me_payload(user_row($id))];
            }
            fail('Action inconnue');
        });

    case 'badges':
        award_badges($id);
        return ['badges' => badge_keys($id)];

    case 'friend':
        $p = other($id, $in['id'] ?? 0); $pid = (int)$p['id'];
        if (!empty($in['add'])) {
            not_blocked($id, $pid);
            if (row('SELECT COUNT(*) n FROM friends WHERE user_id=?', [$id])['n'] >= 100) fail('100 amis au maximum');
            q('INSERT OR IGNORE INTO friends VALUES(?,?,?)', [$id, $pid, now()]);
        } else q('DELETE FROM friends WHERE user_id=? AND friend_id=?', [$id, $pid]);
        return ['friend' => is_friend($id, $pid)];

    case 'friends':
        $rows = q('SELECT u.* FROM friends f JOIN users u ON u.id=f.friend_id WHERE f.user_id=? ORDER BY u.last_seen DESC', [$id])->fetchAll();
        return ['friends' => array_map('public_user', $rows)];

    case 'trades':
        $rows = q("SELECT * FROM trades WHERE (from_id=? OR to_id=?) ORDER BY (status='pending') DESC, id DESC LIMIT 30", [$id, $id])->fetchAll();
        return ['trades' => array_map(fn($t) => trade_view($t, $id), $rows)];

    case 'trade_new':
        $p = other($id, $in['to'] ?? 0); $to = (int)$p['id']; not_blocked($id, $to);
        $give = (array)($in['give'] ?? []); $want = (array)($in['want'] ?? []);
        $gk = (string)($give['kind'] ?? ''); $gr = (string)($give['ref'] ?? '');
        $wk = (string)($want['kind'] ?? ''); $wr = (string)($want['ref'] ?? '');
        if (!in_array($gk, TRADE_KINDS, true) || ($wk !== '' && !in_array($wk, TRADE_KINDS, true))) fail('Cet objet ne peut pas être échangé');
        return tx(function () use ($id, $to, $gk, $gr, $wk, $wr) {
            need_games($id);
            if (!owned_item($id, $gk, $gr)) fail('Vous n’avez plus cet objet');
            if ($wk !== '' && !owned_item($to, $wk, $wr)) fail('Ce joueur n’a plus cet objet');
            if (row("SELECT COUNT(*) n FROM trades WHERE from_id=? AND status='pending'", [$id])['n'] >= 5) fail('Cinq propositions en attente au maximum');
            q('INSERT INTO trades(from_id,to_id,give_kind,give_ref,want_kind,want_ref,created) VALUES(?,?,?,?,?,?,?)', [$id, $to, $gk, $gr, $wk, $wk === '' ? '' : $wr, now()]);
            note($id, $to, $wk === '' ? 'Vous offre un objet' : 'Vous propose un échange', 'trade', (int)db()->lastInsertId());
            return [];
        });

    case 'trade_answer':
        return tx(function () use ($id, $in) {
            $t = row("SELECT * FROM trades WHERE id=? AND status='pending'", [(int)($in['id'] ?? 0)]);
            if (!$t || ((int)$t['to_id'] !== $id && (int)$t['from_id'] !== $id)) fail('Proposition déjà traitée');
            $yes = !empty($in['yes']); $from = (int)$t['from_id']; $to = (int)$t['to_id'];
            if ($id === $from) {          // l'auteur ne peut qu'annuler
                if ($yes) fail('Action impossible');
                q("UPDATE trades SET status='cancelled' WHERE id=?", [$t['id']]);
                return [];
            }
            if ($yes) {
                $give = owned_item($from, $t['give_kind'], $t['give_ref']);
                $want = $t['want_kind'] ? owned_item($to, $t['want_kind'], $t['want_ref']) : null;
                if (!$give || ($t['want_kind'] && !$want)) fail('Un des objets n’est plus disponible');
                if ($want) need_games($id);
                move_item($give, $to); if ($want) move_item($want, $from);
            }
            q('UPDATE trades SET status=? WHERE id=?', [$yes ? 'done' : 'refused', $t['id']]);
            note($id, $from, $yes ? 'A accepté votre échange' : 'A refusé votre échange', 'gift');
            return [];
        });
    }
    return null;
}

/* ---------------- Tournoi : le premier à gagner la somme visée la remporte ---------------- */
const TOUR_EVERY = 3;              // un nouveau tournoi tous les 3 jours
/** Objectif et récompense d'un tournoi, en centimes : tiré au sort entre 500 et 5 000 EUR, le même pour tous. */
function tour_goal(string $day): int { return (1 + hexdec(substr(hash('sha256', "tournoi $day"), 0, 7)) % 10) * 50000; }

function migrate_tour(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 5) return;
        db()->exec("CREATE TABLE tournaments(day TEXT PRIMARY KEY, winner_id INTEGER NOT NULL, won_at INTEGER NOT NULL);
        PRAGMA user_version=5;");
    });
}
/** Période en cours : [premier jour, début, fin]. */
function tour_period(): array {
    $n = intdiv(strtotime(date('Y-m-d', now()) . ' UTC'), 86400);
    $day = gmdate('Y-m-d', ($n - $n % TOUR_EVERY) * 86400);
    return [$day, strtotime("$day 00:00"), strtotime("$day 00:00 +" . TOUR_EVERY . ' days')];
}
function migrate_entries(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 11) return;
        // les thèmes coûtent deux fois moins cher : ceux qui en ont déjà récupèrent la différence
        db()->exec("CREATE TABLE tour_entries(day TEXT NOT NULL, user_id INTEGER NOT NULL, score INTEGER NOT NULL DEFAULT 0, joined INTEGER NOT NULL, PRIMARY KEY(day, user_id)) WITHOUT ROWID;
        UPDATE users SET balance=balance+(SELECT COALESCE(SUM(value/2),0) FROM items WHERE kind='theme' AND user_id=users.id) WHERE id IN (SELECT user_id FROM items WHERE kind='theme');
        UPDATE items SET value=value-value/2 WHERE kind='theme';
        PRAGMA user_version=11;");
    });
}
/** Participation : le compteur part de 0 à l'inscription. */
function tour_join(int $uid): void {
    [$day] = tour_period();
    if (row('SELECT 1 x FROM tournaments WHERE day=?', [$day])) fail('Ce tournoi est déjà terminé');
    q('DELETE FROM tour_entries WHERE day<?', [$day]);
    q('INSERT OR IGNORE INTO tour_entries(day,user_id,joined) VALUES(?,?,?)', [$day, $uid, now()]);
}
/** Appelé à chaque pari réglé, dans la même transaction : un seul vainqueur possible. Rend le nouveau compteur. */
function tour_count(int $uid, int $delta, ?int $placed = null): ?float {
    [$day] = tour_period();
    $e = row('SELECT * FROM tour_entries WHERE day=? AND user_id=?', [$day, $uid]);
    if (!$e) return null;
    if (($placed !== null && $placed < $e['joined']) || row('SELECT 1 x FROM tournaments WHERE day=?', [$day])) return $e['score'] / 100;
    $score = $e['score'] + $delta;
    q('UPDATE tour_entries SET score=? WHERE day=? AND user_id=?', [$score, $day, $uid]);
    if ($score >= tour_goal($day)) { q('INSERT INTO tournaments VALUES(?,?,?)', [$day, $uid, now()]); credit($uid, tour_goal($day)); }
    return $score / 100;
}
/** Résumé pour le compteur affiché en jouant. */
function tour_mine(int $uid): array {
    [$day] = tour_period();
    $e = row('SELECT score FROM tour_entries WHERE day=? AND user_id=?', [$day, $uid]);
    return ['joined' => (bool)$e, 'mine' => $e ? $e['score'] / 100 : 0, 'goal' => tour_goal($day) / 100, 'over' => (bool)row('SELECT 1 x FROM tournaments WHERE day=?', [$day])];
}
function tour_payload(int $uid): array {
    [$day, , $end] = tour_period();
    $won = row('SELECT u.* FROM tournaments t JOIN users u ON u.id=t.winner_id WHERE t.day=?', [$day]);
    $top = q('SELECT u.*, e.score FROM tour_entries e JOIN users u ON u.id=e.user_id WHERE e.day=? AND e.score>0 ORDER BY e.score DESC LIMIT 3', [$day])->fetchAll();
    $past = q('SELECT t.day, u.* FROM tournaments t JOIN users u ON u.id=t.winner_id WHERE t.day<? ORDER BY t.day DESC LIMIT 1', [$day])->fetch();
    return tour_mine($uid) + ['day' => $day, 'every' => TOUR_EVERY, 'in' => $end - now(),
        'players' => (int)row('SELECT COUNT(*) n FROM tour_entries WHERE day=?', [$day])['n'],
        'winner' => $won ? public_user($won) : null,
        'top' => array_map(fn($r) => public_user($r) + ['score' => $r['score'] / 100], $top),
        'last' => $past ? public_user($past) : null];
}
