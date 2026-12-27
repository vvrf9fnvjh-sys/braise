<?php
declare(strict_types=1);
date_default_timezone_set('Europe/Paris');

const START_BALANCE = 10000;          // centimes : 100 EUR
const MIN_BET = 10;
const MAX_BET = 1000000;
const MAX_PAYOUT = 100000000;         // 1 000 000 EUR

class ApiError extends Exception {}
function fail(string $msg, int $code = 400): never { throw new ApiError($msg, $code); }

function db(): PDO {
    static $db = null;
    if ($db) return $db;
    $path = getenv('BRAISE_DB') ?: __DIR__ . '/../data/braise.sqlite';
    $db = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $db->exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    $db->exec("
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT NOT NULL,
      balance INTEGER NOT NULL, avatar_icon TEXT NOT NULL DEFAULT 'flame', avatar_color TEXT NOT NULL DEFAULT '#ff7a1a',
      avatar_file TEXT, created INTEGER NOT NULL, last_seen INTEGER NOT NULL,
      server_seed TEXT NOT NULL, client_seed TEXT NOT NULL, nonce INTEGER NOT NULL DEFAULT 0,
      streak INTEGER NOT NULL DEFAULT 0, last_claim TEXT,
      wagered INTEGER NOT NULL DEFAULT 0, won INTEGER NOT NULL DEFAULT 0, bets_count INTEGER NOT NULL DEFAULT 0,
      best_mult REAL NOT NULL DEFAULT 0, best_win INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS bets(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, game TEXT NOT NULL,
      amount INTEGER NOT NULL, payout INTEGER NOT NULL, mult REAL NOT NULL, created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS bets_week ON bets(created, user_id);
    CREATE INDEX IF NOT EXISTS bets_user ON bets(user_id, id);
    CREATE TABLE IF NOT EXISTS rounds(user_id INTEGER NOT NULL, game TEXT NOT NULL, state TEXT NOT NULL, PRIMARY KEY(user_id, game));
    CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, sender_id INTEGER NOT NULL, receiver_id INTEGER NOT NULL,
      body TEXT NOT NULL, created INTEGER NOT NULL, read_at INTEGER);
    CREATE INDEX IF NOT EXISTS msg_recv ON messages(receiver_id, read_at);
    CREATE INDEX IF NOT EXISTS msg_pair ON messages(sender_id, receiver_id, id);
    CREATE TABLE IF NOT EXISTS attempts(ip TEXT NOT NULL, ts INTEGER NOT NULL);
    ");
    return $db;
}

function q(string $sql, array $args = []): PDOStatement { $s = db()->prepare($sql); $s->execute($args); return $s; }
function row(string $sql, array $args = []): ?array { return q($sql, $args)->fetch() ?: null; }

/** Transaction avec verrou d'écriture immédiat : empêche de dépenser deux fois le même solde. */
function tx(callable $fn): mixed {
    db()->exec('BEGIN IMMEDIATE');
    try { $r = $fn(); db()->exec('COMMIT'); return $r; }
    catch (Throwable $e) { db()->exec('ROLLBACK'); throw $e; }
}

/** Aléatoire vérifiable : HMAC-SHA256(graine serveur, graine client:nonce:curseur). */
class Rng {
    public function __construct(public string $server, public string $client, public int $nonce, public int $cursor = 0) {}
    public function float(): float {
        $h = hash_hmac('sha256', "{$this->client}:{$this->nonce}:{$this->cursor}", $this->server, true);
        $this->cursor++;
        return unpack('N', substr($h, 0, 4))[1] / 4294967296;
    }
    public function int(int $n): int { return (int) floor($this->float() * $n); }
    public function weighted(array $weights): int {
        $r = $this->float() * array_sum($weights);
        foreach ($weights as $i => $w) { $r -= $w; if ($r < 0) return $i; }
        return array_key_last($weights);
    }
    public function shuffle(array $a): array {
        for ($i = count($a) - 1; $i > 0; $i--) { $j = $this->int($i + 1); [$a[$i], $a[$j]] = [$a[$j], $a[$i]]; }
        return $a;
    }
}
