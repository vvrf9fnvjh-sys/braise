<?php
declare(strict_types=1);
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/games.php';
require __DIR__ . '/lib/extra.php';
require __DIR__ . '/lib/social.php';
require __DIR__ . '/lib/tables.php';
require __DIR__ . '/lib/party.php';
require __DIR__ . '/lib/shop.php';
require __DIR__ . '/lib/upkeep.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
session_set_cookie_params(['lifetime' => 2592000, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict', 'secure' => $https]);
ini_set('session.gc_maxlifetime', '2592000');
session_name('braise');
session_start();

const ICONS = ['flame','crown','gem','star','bolt','skull','rocket','clover','shield','moon','spade','dice'];

function body(): array {
    static $b = null;
    if ($b === null) $b = str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')
        ? (json_decode(file_get_contents('php://input') ?: '[]', true) ?: []) : $_POST;
    return $b;
}
function str_in(string $k): string { $v = body()[$k] ?? ''; return is_string($v) ? trim($v) : ''; }

function public_user(array $u): array {
    return ['id' => (int)$u['id'], 'username' => $u['username'], 'icon' => $u['avatar_icon'], 'color' => $u['avatar_color'],
            'photo' => $u['avatar_file'] && !$u['look_on'] && (int)$u['muted_until'] <= now() ? 'uploads/' . $u['avatar_file'] : null, 'look' => $u['look_on'] ? $u['look'] : '', 'online' => time() - (int)$u['last_seen'] < 45, 'tier' => tier((int)$u['wagered'])];
}
/** Palier selon le total misé (mêmes seuils que les niveaux affichés). */
function tier(int $wagered): int {
    $t = 0; foreach ([500, 2500, 10000, 50000, 250000, 1000000] as $i => $min) if ($wagered >= $min * 100) $t = $i + 1;
    return $t;
}
function daily_info(array $u): array {
    $today = date('Y-m-d'); $yesterday = date('Y-m-d', strtotime('yesterday'));
    $claimed = $u['last_claim'] === $today;
    $alive = $claimed || $u['last_claim'] === $yesterday;
    $streak = $alive ? (int)$u['streak'] : 0;
    $next = $claimed ? $streak : $streak + 1;
    $days = [];
    $first = intdiv(max(1, $next) - 1, 7) * 7 + 1;
    for ($d = $first; $d < $first + 7; $d++) $days[] = ['day' => $d, 'amount' => daily_amount($d) / 100, 'done' => $d <= $streak, 'current' => !$claimed && $d === $next];
    return ['streak' => $streak, 'claimed' => $claimed, 'amount' => daily_amount($claimed ? $streak + 1 : $next) / 100,
            'days' => $days, 'resetIn' => strtotime('tomorrow') - time()];
}
/** 50 EUR par jour, 200 EUR tous les 7 jours d'affilée, 1 000 EUR tous les 30. */
function daily_amount(int $day): int { return $day % 30 === 0 ? 100000 : ($day % 7 === 0 ? 20000 : 5000); }
function me_payload(array $u): array {
    return public_user($u) + [
        'balance' => $u['balance'] / 100, 'wagered' => $u['wagered'] / 100, 'won' => $u['won'] / 100, 'bets' => (int)$u['bets_count'],
        'bestMult' => (float)$u['best_mult'], 'bestWin' => $u['best_win'] / 100, 'created' => (int)$u['created'], 'daily' => daily_info($u), 'skin' => $u['skin'], 'wheel' => $u['wheel'], 'theme' => $u['theme'], 'tour' => tour_mine((int)$u['id']), 'lang' => $u['lang'], 'gift' => gift_ready($u), 'hasCode' => $u['recovery'] !== '', 'myLook' => $u['look'], 'looks' => LOOKS, 'refillIn' => max(0, (int)$u['last_refill'] + 3600 - now()),
    ];
}
function me(): array {
    $u = isset($_SESSION['uid']) ? row('SELECT * FROM users WHERE id=?', [$_SESSION['uid']]) : null;
    if (!$u || (isset($_SESSION['mark']) && $_SESSION['mark'] !== pass_mark($u))) fail('Connexion requise', 401);
    return $u;
}
function cents(mixed $v): int {
    if (!is_numeric($v) || !is_finite((float)$v)) fail('Montant invalide');
    $c = (int)round((float)$v * 100);
    if ($c < MIN_BET) fail('Mise minimale : 0,10 Braise');
    if ($c > MAX_BET) fail('Mise maximale : 10 000 Braises');
    return $c;
}
function debit(int $uid, int $amount): void {
    if (q('UPDATE users SET balance=balance-? WHERE id=? AND balance>=?', [$amount, $uid, $amount])->rowCount() !== 1) fail('Solde insuffisant');
}
/** $placed : moment où la mise a été posée ; un pari commencé avant l'inscription au tournoi n'y compte pas. */
function settle(int $uid, string $game, int $bet, int $payout, ?int $placed = null): array {
    $payout = min($payout, MAX_PAYOUT);
    $mult = $bet ? round($payout / $bet, 4) : 0;
    q('UPDATE users SET balance=balance+?, wagered=wagered+?, won=won+?, bets_count=bets_count+1,
       best_mult=MAX(best_mult,?), best_win=MAX(best_win,?) WHERE id=?', [$payout, $bet, $payout, $mult, $payout - $bet, $uid]);
    q('INSERT INTO bets(user_id,game,amount,payout,mult,created) VALUES(?,?,?,?,?,?)', [$uid, $game, $bet, $payout, $mult, time()]);
    record_win($uid, $game, $bet, $payout, (float)$mult);
    $tour = tour_count($uid, $payout - $bet, $placed);
    invite_check($uid);
    return ['bet' => $bet / 100, 'payout' => $payout / 100, 'mult' => $mult, 'tour' => $tour];
}
function balance(int $uid): float { return row('SELECT balance FROM users WHERE id=?', [$uid])['balance'] / 100; }
function next_rng(array $u): Rng {
    q('UPDATE users SET nonce=nonce+1 WHERE id=?', [$u['id']]);
    return new Rng($u['server_seed'], $u['client_seed'], (int)$u['nonce']);
}
function week_start(): int { return strtotime('monday this week 00:00'); }

function leaderboard(string $scope, string $by, int $uid): array {
    if ($scope === 'week') {
        $expr = ['profit' => 'SUM(b.payout-b.amount)', 'wagered' => 'SUM(b.amount)', 'mult' => 'MAX(b.mult)'][$by] ?? 'SUM(b.payout-b.amount)';
        $sql = "SELECT u.*, $expr AS score FROM bets b JOIN users u ON u.id=b.user_id WHERE b.created>=" . week_start() . " GROUP BY u.id";
    } else {
        $locked = "COALESCE((SELECT SUM(json_extract(state,'$.total')) FROM rounds r WHERE r.user_id=u.id),0)";
        $locked .= "+COALESCE((SELECT SUM(stake) FROM duels d WHERE (d.a=u.id AND d.status IN ('open','playing')) OR (d.b=u.id AND d.status='playing')),0)"
                 . "+COALESCE((SELECT SUM(bid) FROM auctions x WHERE x.bidder_id=u.id AND x.settled=0),0)";
        $expr = ['collection' => "COALESCE((SELECT SUM(value) FROM items i WHERE i.user_id=u.id),0)", 'fortune' => "u.balance+$locked", 'profit' => 'u.won-u.wagered', 'wagered' => 'u.wagered', 'mult' => 'u.best_mult'][$by] ?? "u.balance+$locked";
        $sql = "SELECT u.*, $expr AS score FROM users u";
        if ($scope === 'friends') $sql .= " WHERE u.id=$uid OR u.id IN (SELECT friend_id FROM friends WHERE user_id=$uid)";
    }
    $rank = "SELECT *, RANK() OVER (ORDER BY score DESC) AS pos FROM ($sql)";
    $fmt = fn($r) => public_user($r) + ['pos' => (int)$r['pos'], 'score' => $by === 'mult' ? (float)$r['score'] : $r['score'] / 100];
    $top = array_map($fmt, q("$rank ORDER BY pos, id LIMIT 100")->fetchAll());
    $mine = row("SELECT * FROM ($rank) WHERE id=?", [$uid]);
    return ['rows' => $top, 'me' => $mine ? $fmt($mine) : null, 'weekEnds' => week_start() + 7 * 86400 - time()];
}

try {
    migrate();
    $action = (string)($_GET['a'] ?? '');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Méthode non autorisée', 405);
    if (($_SERVER['HTTP_X_BRAISE'] ?? '') !== '1') fail('Requête refusée', 403);   // anti CSRF
    $out = [];
    switch ($action) {
    case 'register': case 'login': case 'recover':
        $name = str_in('username'); $pass = (string)(body()['password'] ?? '');
        $ip = $_SERVER['REMOTE_ADDR'] ?? '';
        q('DELETE FROM attempts WHERE ts<?', [time() - 600]);
        if (row('SELECT COUNT(*) n FROM attempts WHERE ip=?', [$ip])['n'] >= 25) fail('Trop de tentatives, réessayez dans quelques minutes', 429);
        q('INSERT INTO attempts VALUES(?,?)', [$ip, time()]);
        if ($action === 'register') {
            if (!preg_match('/^[A-Za-z0-9_]{3,16}$/', $name)) fail("Nom d'utilisateur : 3 à 16 lettres, chiffres ou _");
            if (strlen($pass) < 6 || strlen($pass) > 72) fail('Mot de passe : 6 à 72 caractères');
            $icon = in_array(str_in('icon'), ICONS, true) ? str_in('icon') : 'flame';
            $color = preg_match('/^#[0-9a-f]{6}$/i', str_in('color')) ? str_in('color') : '#ff7a1a';
            try {
                q('INSERT INTO users(username,pass,balance,avatar_icon,avatar_color,created,last_seen,server_seed,client_seed,lang,last_gift) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
                  [$name, password_hash($pass, PASSWORD_DEFAULT), START_BALANCE, $icon, $color, time(), time(), bin2hex(random_bytes(32)), bin2hex(random_bytes(8)), str_in('lang') === 'fr' ? 'fr' : 'en', date('Y-m-d', now())]);
            } catch (PDOException $e) { fail("Ce nom d'utilisateur est déjà pris"); }
            $u = row('SELECT * FROM users WHERE username=?', [$name]);
            $by = str_in('ref') !== '' ? row('SELECT id FROM users WHERE username=?', [str_in('ref')]) : null;
            if ($by) q('UPDATE users SET invited_by=? WHERE id=?', [$by['id'], $u['id']]);
            $code = new_recovery((int)$u['id']);
            $u = user_row((int)$u['id']);
        } elseif ($action === 'recover') {
            $u = row('SELECT * FROM users WHERE username=?', [$name]);
            $given = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', str_in('code')));
            if (!$u || $u['recovery'] === '' || !hash_equals($u['recovery'], hash('sha256', $given))) fail('Pseudo ou code de secours incorrect', 401);
            if (strlen($pass) < 6 || strlen($pass) > 72) fail('Mot de passe : 6 à 72 caractères');
            q('UPDATE users SET pass=? WHERE id=?', [password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
            $code = new_recovery((int)$u['id']);      // un code ne sert qu'une fois
            $u = user_row((int)$u['id']);
        } else {
            $u = row('SELECT * FROM users WHERE username=?', [$name]);
            if (!$u || !password_verify($pass, $u['pass'])) fail('Identifiants incorrects', 401);
        }
        session_regenerate_id(true); $_SESSION['uid'] = (int)$u['id']; $_SESSION['mark'] = pass_mark($u);
        $out = ['me' => me_payload($u), 'code' => $code ?? null]; break;

    case 'logout': $_SESSION = []; session_destroy(); break;

    case 'me':
        $out = ['me' => isset($_SESSION['uid']) ? me_payload(me()) : null, 'config' => game_config()]; break;

    case 'play':
        $u = me(); $g = str_in('game'); if (!in_array($g, INSTANT, true)) fail('Jeu inconnu');
        $p = (array)(body()['params'] ?? []);
        $bet = $g === 'roulette' ? 0 : cents(body()['bet'] ?? null);
        session_write_close();
        $out = tx(function () use ($u, $g, $p, $bet) {
            $u = row('SELECT * FROM users WHERE id=?', [$u['id']]);
            [$stake, $payout, $data] = play_instant($g, $p, next_rng($u), $bet);
            debit((int)$u['id'], $stake);
            return ['result' => settle((int)$u['id'], $g, $stake, $payout), 'data' => $data, 'balance' => balance((int)$u['id'])];
        }); break;

    case 'round':
        $u = me(); $g = str_in('game'); if (!in_array($g, PROGRESSIVE, true)) fail('Jeu inconnu');
        $mv = (array)(body()['move'] ?? []); $op = (string)($mv['op'] ?? 'get');
        session_write_close();
        $out = tx(function () use ($u, $g, $mv, $op) {
            $uid = (int)$u['id'];
            $u = row('SELECT * FROM users WHERE id=?', [$uid]);
            $saved = row('SELECT state FROM rounds WHERE user_id=? AND game=?', [$uid, $g]);
            $s = $saved ? json_decode($saved['state'], true) : null;
            $rng = null;
            if ($op === 'start') {
                if ($s) fail('Une partie est déjà en cours');
                $bet = cents(body()['bet'] ?? null); debit($uid, $bet);
                $rng = next_rng($u);
                $s = round_start($g, (array)(body()['params'] ?? []), $rng) + ['bet' => $bet, 'total' => $bet, 'at' => now()];
                $s['rng'] = [$rng->server, $rng->client, $rng->nonce, $rng->cursor];
                if ($g === 'blackjack' && (bj_value($s['hands'][0]['cards'])[0] === 21 || bj_value($s['dealer'])[0] === 21)) bj_settle($s, $rng);
            } else {
                if (!$s) return ['round' => null, 'balance' => balance($uid)];
                $rng = new Rng(...$s['rng']);
                if ($op === 'cashout' && $g !== 'crash') {
                    if ($g === 'blackjack' || $g === 'videopoker' || $s['steps'] < 1) fail("Rien à encaisser pour l'instant");
                    $s['over'] = true; $s['won'] = true;
                } elseif ($op !== 'get') {
                    $extra = round_move($g, $s, $mv, $rng);
                    if ($extra) { debit($uid, $extra); $s['total'] += $extra; }
                }
                $s['rng'][3] = $rng->cursor;
            }
            $res = null;
            if ($s['over']) {
                // au blackjack le multiplicateur porte sur la mise initiale (double et séparation comprises)
                $res = settle($uid, $g, $s['total'], (int)floor($s['bet'] * $s['mult'] + 1e-6), (int)($s['at'] ?? 0));
                q('DELETE FROM rounds WHERE user_id=? AND game=?', [$uid, $g]);
            } elseif (!$saved || $op !== 'status') {       // une simple vérification n'écrit rien : réponse plus rapide
                q('INSERT INTO rounds(user_id,game,state) VALUES(?,?,?) ON CONFLICT(user_id,game) DO UPDATE SET state=excluded.state', [$uid, $g, json_encode($s)]);
            }
            $view = round_view($g, $s); $view['bet'] = $s['bet'] / 100; $view['total'] = $s['total'] / 100;
            return ['round' => $view, 'result' => $res, 'balance' => balance($uid)];
        }); break;

    case 'daily':
        $u = me();
        $out = tx(function () use ($u) {
            $u = row('SELECT * FROM users WHERE id=?', [$u['id']]);
            $info = daily_info($u);
            if ($info['claimed']) fail('Récompense déjà récupérée aujourd’hui');
            $day = $info['streak'] + 1; $amt = daily_amount($day);
            q('UPDATE users SET balance=balance+?, streak=?, last_claim=? WHERE id=?', [$amt, $day, date('Y-m-d'), $u['id']]);
            return ['amount' => $amt / 100, 'me' => me_payload(row('SELECT * FROM users WHERE id=?', [$u['id']]))];
        }); break;

    case 'leaderboard':
        $u = me(); $scope = in_array(str_in('scope'), ['week', 'friends'], true) ? str_in('scope') : 'global';
        $by = in_array(str_in('by'), ['fortune','profit','wagered','mult','collection'], true) ? str_in('by') : ($scope === 'week' ? 'profit' : 'fortune');
        $out = leaderboard($scope, $by, (int)$u['id']); break;

    case 'feed':
        $u = me(); $mode = str_in('mode');
        $rows = $mode === 'mine' ? q('SELECT b.*, u.username, u.id uid FROM bets b JOIN users u ON u.id=b.user_id WHERE b.user_id=? ORDER BY b.id DESC LIMIT 15', [$u['id']])->fetchAll()
            : records($mode === 'week' ? 'week' : 'all', str_in('game'));
        $out = ['rows' => array_map(fn($r) => ['game' => $r['game'], 'user' => $r['username'], 'uid' => (int)$r['uid'], 'bet' => $r['amount'] / 100,
                'payout' => $r['payout'] / 100, 'mult' => (float)$r['mult'], 'time' => (int)$r['created']], $rows)]; break;

    case 'avatar':
        $u = me(); $old = $u['avatar_file'];
        if (!empty($_FILES['photo'])) {
            $f = $_FILES['photo'];
            if ($f['error'] !== UPLOAD_ERR_OK) fail('Envoi impossible (image trop lourde ?)');
            if ($f['size'] > 5 * 1024 * 1024) fail('Image trop lourde (5 Mo maximum)');
            if (!function_exists('imagecreatefromstring')) fail("L'extension PHP GD est requise pour les photos");
            $info = @getimagesize($f['tmp_name']);
            if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP, IMAGETYPE_GIF], true)) fail('Format accepté : JPG, PNG, WEBP ou GIF');
            if ($info[0] * $info[1] > 24_000_000) fail('Image trop grande');
            $src = @imagecreatefromstring(file_get_contents($f['tmp_name']));
            if (!$src) fail('Image illisible');
            // les téléphones notent l'orientation à part : on l'applique avant de l'effacer
            if ($info[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
                $angle = [3 => 180, 6 => -90, 8 => 90][(int)(@exif_read_data($f['tmp_name'])['Orientation'] ?? 1)] ?? 0;
                if ($angle) $src = imagerotate($src, $angle, 0);
            }
            // ré-encodage complet : supprime les métadonnées et tout contenu caché
            $side = min(imagesx($src), imagesy($src)); $dst = imagecreatetruecolor(256, 256);
            imagecopyresampled($dst, $src, 0, 0, intdiv(imagesx($src) - $side, 2), intdiv(imagesy($src) - $side, 2), 256, 256, $side, $side);
            $name = bin2hex(random_bytes(12)) . '.jpg';
            if (!imagejpeg($dst, __DIR__ . '/uploads/' . $name, 85)) fail("Impossible d'enregistrer la photo", 500);
            q('UPDATE users SET avatar_file=? WHERE id=?', [$name, $u['id']]);
        } elseif (!empty(body()['rotate'])) {
            if (!$old || !preg_match('/^[a-f0-9]+\.jpg$/', $old) || !($src = @imagecreatefromjpeg(__DIR__ . '/uploads/' . $old))) fail('Image illisible');
            $name = bin2hex(random_bytes(12)) . '.jpg';
            if (!imagejpeg(imagerotate($src, -90, 0), __DIR__ . '/uploads/' . $name, 90)) fail("Impossible d'enregistrer la photo", 500);
            q('UPDATE users SET avatar_file=? WHERE id=?', [$name, $u['id']]);
        } else {
            if (!in_array(str_in('icon'), ICONS, true) || !preg_match('/^#[0-9a-f]{6}$/i', str_in('color'))) fail('Icône invalide');
            q('UPDATE users SET avatar_icon=?, avatar_color=?, avatar_file=NULL WHERE id=?', [str_in('icon'), str_in('color'), $u['id']]);
        }
        if ($old && preg_match('/^[a-f0-9]+\.jpg$/', $old)) @unlink(__DIR__ . '/uploads/' . $old);
        q('UPDATE users SET look_on=0 WHERE id=?', [$u['id']]);
        $out = ['me' => me_payload(me())]; break;

    case 'password':
        $u = me(); $new = (string)(body()['new'] ?? '');
        if (!password_verify((string)(body()['old'] ?? ''), $u['pass'])) fail('Ancien mot de passe incorrect');
        if (strlen($new) < 6 || strlen($new) > 72) fail('Mot de passe : 6 à 72 caractères');
        q('UPDATE users SET pass=? WHERE id=?', [password_hash($new, PASSWORD_DEFAULT), $u['id']]);
        $_SESSION['mark'] = pass_mark(user_row((int)$u['id'])); break;

    case 'seeds':
        $u = me();
        if (!empty(body()['rotate'])) {
            if (row('SELECT COUNT(*) n FROM rounds WHERE user_id=?', [$u['id']])['n']) fail("Terminez d'abord vos parties en cours");
            $client = preg_match('/^[A-Za-z0-9_-]{1,32}$/', str_in('client')) ? str_in('client') : bin2hex(random_bytes(8));
            q('UPDATE users SET server_seed=?, client_seed=?, nonce=0 WHERE id=?', [bin2hex(random_bytes(32)), $client, $u['id']]);
            $out['revealed'] = $u['server_seed'];
            $u = me();
        }
        $out += ['hash' => hash('sha256', $u['server_seed']), 'client' => $u['client_seed'], 'nonce' => (int)$u['nonce']]; break;

    case 'profile':
        me(); $p = row('SELECT * FROM users WHERE id=?', [(int)(body()['id'] ?? 0)]);
        if (!$p) fail('Joueur introuvable', 404);
        $out = ['user' => public_user($p) + ['wagered' => $p['wagered'] / 100, 'bets' => (int)$p['bets_count'],
                'bestMult' => (float)$p['best_mult'], 'bestWin' => $p['best_win'] / 100, 'created' => (int)$p['created']],
                'friend' => is_friend((int)$_SESSION['uid'], (int)$p['id']), 'badges' => badge_keys((int)$p['id']), 'blocked' => (bool)row('SELECT 1 x FROM blocks WHERE user_id=? AND other_id=?', [$_SESSION['uid'], $p['id']])]; break;

    case 'users':
        $u = me(); $s = str_replace(['%', '_'], ['\%', '\_'], str_in('q'));
        $rows = q("SELECT * FROM users WHERE id<>? AND username LIKE ? ESCAPE '\\' ORDER BY last_seen DESC LIMIT 20", [$u['id'], $s . '%'])->fetchAll();
        $out = ['users' => array_map('public_user', $rows)]; break;

    case 'conversations':
        $u = me(); $id = (int)$u['id'];
        $rows = q('SELECT u.*, m.body, m.created AS at, m.sender_id,
              (SELECT COUNT(*) FROM messages x WHERE x.sender_id=u.id AND x.receiver_id=:me AND x.read_at IS NULL) AS unread
            FROM (SELECT CASE WHEN sender_id=:me THEN receiver_id ELSE sender_id END AS peer, MAX(id) AS last
                  FROM messages WHERE sender_id=:me OR receiver_id=:me GROUP BY peer) c
            JOIN users u ON u.id=c.peer JOIN messages m ON m.id=c.last WHERE u.id NOT IN (SELECT other_id FROM blocks WHERE user_id=:me) ORDER BY m.id DESC LIMIT 50', ['me' => $id])->fetchAll();
        $out = ['list' => array_map(fn($r) => public_user($r) + ['last' => $r['body'], 'at' => (int)$r['at'], 'mine' => (int)$r['sender_id'] === $id, 'unread' => (int)$r['unread']], $rows)]; break;

    case 'thread':
        $u = me(); $peer = row('SELECT * FROM users WHERE id=?', [(int)(body()['with'] ?? 0)]);
        if (!$peer || $peer['id'] == $u['id']) fail('Joueur introuvable', 404);
        q('UPDATE messages SET read_at=? WHERE receiver_id=? AND sender_id=? AND read_at IS NULL', [time(), $u['id'], $peer['id']]);
        $rows = q('SELECT * FROM (SELECT * FROM messages WHERE (sender_id=? AND receiver_id=?) OR (sender_id=? AND receiver_id=?) ORDER BY id DESC LIMIT 100) ORDER BY id',
                  [$u['id'], $peer['id'], $peer['id'], $u['id']])->fetchAll();
        $out = ['peer' => public_user($peer), 'messages' => array_map(fn($m) => ['id' => (int)$m['id'], 'mine' => $m['sender_id'] == $u['id'], 'kind' => $m['kind'], 'ref' => (int)$m['ref'],
                'state' => $m['kind'] === 'request' ? (row('SELECT status FROM requests WHERE id=?', [$m['ref']])['status'] ?? '') : ($m['kind'] === 'trade' ? (row('SELECT status FROM trades WHERE id=?', [$m['ref']])['status'] ?? '') : ''),
                'body' => $m['body'], 'at' => (int)$m['created'], 'read' => $m['read_at'] !== null], $rows)]; break;

    case 'send':
        $u = me(); $to = (int)(body()['to'] ?? 0); $text = str_in('body');
        if ($text === '' || mb_strlen($text) > 500) fail('Message vide ou trop long (500 caractères)');
        if ($to === (int)$u['id'] || !row('SELECT id FROM users WHERE id=?', [$to])) fail('Destinataire introuvable');
        not_muted($u); not_blocked((int)$u['id'], $to);
        if (row('SELECT COUNT(*) n FROM messages WHERE sender_id=? AND created>?', [$u['id'], time() - 30])['n'] >= 15) fail('Doucement, trop de messages', 429);
        q('INSERT INTO messages(sender_id,receiver_id,body,created) VALUES(?,?,?,?)', [$u['id'], $to, $text, time()]); break;

    case 'poll':
        $u = me(); session_write_close();
        q('UPDATE users SET last_seen=? WHERE id=?', [time(), $u['id']]);
        settle_draws(); settle_auctions(); expire_duels(); tables_sweep(); races_settle(); upkeep();
        $since = (int)(body()['since'] ?? -1);
        $max = (int)(row('SELECT MAX(id) m FROM messages WHERE receiver_id=?', [$u['id']])['m'] ?? 0);
        $new = [];
        if ($since >= 0) foreach (q('SELECT m.id mid, m.body, m.kind, u.* FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.receiver_id=? AND m.id>? ORDER BY m.id LIMIT 5', [$u['id'], $since]) as $r)
            $new[] = ['from' => public_user($r), 'body' => $r['body'], 'kind' => $r['kind']];
        $out = ['unread' => (int)row('SELECT COUNT(*) n FROM messages WHERE receiver_id=? AND read_at IS NULL', [$u['id']])['n'], 'last' => $max, 'new' => $new, 'balance' => balance((int)$u['id']), 'tourWon' => (string)(row('SELECT day FROM tournaments WHERE winner_id=? AND day=?', [$u['id'], tour_period()[0]])['day'] ?? ''), 'gift' => gift_ready(user_row((int)$u['id'])), 'tour' => tour_mine((int)$u['id'])]; break;

    default: $out = table_action($action) ?? party_action($action) ?? shop_action($action) ?? social_action($action) ?? extra_action($action);
    }
    echo json_encode(['ok' => true] + $out, JSON_UNESCAPED_UNICODE);
} catch (ApiError $e) {
    http_response_code($e->getCode() ?: 400);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log((string)$e);
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Erreur serveur'], JSON_UNESCAPED_UNICODE);
}
