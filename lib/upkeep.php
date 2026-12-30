<?php
declare(strict_types=1);
/* Records par jeu et ménage automatique de la base. */

const RECORDS_PER_GAME = 10;
const KEEP_BETS_DAYS = 8;        // le classement hebdomadaire en demande 7
const KEEP_CHAT_DAYS = 90;
const SWEEP_BATCH = 20000;       // par passage, pour ne jamais bloquer les joueurs

function migrate_upkeep(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 9) return;
        db()->exec("CREATE TABLE records(week INTEGER NOT NULL, game TEXT NOT NULL, user_id INTEGER NOT NULL, amount INTEGER NOT NULL, payout INTEGER NOT NULL,
            mult REAL NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(week, game, user_id));
        CREATE TABLE upkeep(id INTEGER PRIMARY KEY CHECK(id=1), next INTEGER NOT NULL);
        INSERT INTO upkeep VALUES(1,0);");
        // reprend les gros gains déjà joués, avant tout nettoyage
        foreach ([0, week_start()] as $w)
            foreach (q('SELECT *, MAX(payout-amount) net FROM bets WHERE payout>amount AND created>=? GROUP BY game, user_id', [$w])->fetchAll() as $b)
                record_put($w, $b['game'], (int)$b['user_id'], (int)$b['amount'], (int)$b['payout'], (float)$b['mult'], (int)$b['created']);
        db()->exec('PRAGMA user_version=9');
    });
}

/** Garde le meilleur gain de chaque joueur, et les dix meilleurs joueurs de chaque jeu. week=0 : depuis toujours. */
function record_put(int $week, string $game, int $uid, int $amount, int $payout, float $mult, int $at): void {
    $n = q('INSERT INTO records VALUES(?,?,?,?,?,?,?) ON CONFLICT(week,game,user_id) DO UPDATE SET amount=excluded.amount, payout=excluded.payout, mult=excluded.mult, created=excluded.created
        WHERE excluded.payout-excluded.amount>payout-amount', [$week, $game, $uid, $amount, $payout, $mult, $at])->rowCount();
    if ($n) q('DELETE FROM records WHERE week=? AND game=? AND user_id NOT IN (SELECT user_id FROM records WHERE week=? AND game=? ORDER BY payout-amount DESC, created LIMIT ' . RECORDS_PER_GAME . ')', [$week, $game, $week, $game]);
}
function record_win(int $uid, string $game, int $amount, int $payout, float $mult): void {
    if ($payout <= $amount) return;
    foreach ([0, week_start()] as $w) record_put($w, $game, $uid, $amount, $payout, $mult, time());
}
function records(string $scope, string $game): array {
    $args = [$scope === 'week' ? week_start() : 0];
    if ($game !== '') $args[] = $game;
    return q('SELECT r.*, u.username, u.id uid FROM records r JOIN users u ON u.id=r.user_id WHERE r.week=?' . ($game !== '' ? ' AND r.game=?' : '')
        . ' ORDER BY r.payout-r.amount DESC, r.created LIMIT ' . ($game !== '' ? 5 : 15), $args)->fetchAll();
}

/** Supprime ce qui ne sert plus. Ne touche ni aux comptes, ni aux soldes, ni aux objets, ni aux parties en cours. */
function upkeep(): void {
    if ((int)row('SELECT next FROM upkeep WHERE id=1')['next'] > now()) return;
    $full = tx(function () {
        $n = now();
        if (q('UPDATE upkeep SET next=? WHERE id=1 AND next<=?', [$n + 21600, $n])->rowCount() !== 1) return null;   // un seul joueur fait le ménage
        $lim = ' LIMIT ' . SWEEP_BATCH; $chat = $n - KEEP_CHAT_DAYS * 86400; $full = false;
        $purge = function (string $table, string $where, array $args) use ($lim, &$full) {
            if (q("DELETE FROM $table WHERE rowid IN (SELECT rowid FROM $table WHERE $where$lim)", $args)->rowCount() >= SWEEP_BATCH) $full = true;
        };
        $purge('bets', 'created<?', [$n - KEEP_BETS_DAYS * 86400]);
        $purge('messages', 'read_at IS NOT NULL AND created<?', [$chat]);
        $purge('requests', "status<>'pending' AND created<? AND id NOT IN (SELECT ref FROM messages WHERE kind='request' AND ref IS NOT NULL)", [$chat]);
        $purge('trades', "status<>'pending' AND created<? AND id NOT IN (SELECT ref FROM messages WHERE kind='trade' AND ref IS NOT NULL)", [$chat]);
        $purge('claims', 'day<?', [date('Y-m-d', $n - 30 * 86400)]);
        $purge('tickets', 'hits IS NOT NULL AND COALESCE(prize,0)=0 AND day<?', [date('Y-m-d', $n - 30 * 86400)]);
        $purge('duels', "status NOT IN ('open','playing') AND winner IS NULL AND created<?", [$chat]);
        $purge('records', 'week>0 AND week<?', [week_start()]);
        if ($full) q('UPDATE upkeep SET next=? WHERE id=1', [$n + 60]);
        return $full;
    });
    if ($full !== false) return;
    // rend la place au disque quand plus d'un quart du fichier est vide
    $p = fn(string $k) => (int)db()->query("PRAGMA $k")->fetchColumn();
    if ($p('freelist_count') > 500 && $p('freelist_count') * 4 > $p('page_count'))
        try { db()->exec('VACUUM'); } catch (Throwable) { /* base occupée : au prochain passage */ }
}
