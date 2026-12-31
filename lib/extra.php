<?php
declare(strict_types=1);
/* Recharge, argent entre joueurs, boutique et collections, tirage quotidien, enchères, duels. */

const DRAW_HOUR = 20;      // tirage quotidien, heure de Paris
const AUCTION_HOUR = 21;   // clôture de l'enchère du jour
const PICKS = 7;
const POOL = 30;
const DRAW_PRIZES = ['ordre' => 100000000, 'desordre' => 50000000, 6 => 1000000, 5 => 50000, 4 => 5000, 3 => 500]; // centimes
const REFILL = 1000;
const DUEL_TTL = 86400;

function now(): int { return time() + (int)getenv('BRAISE_NOW_OFFSET'); }   // décalage utilisé par les tests

function migrate(): void {
    $v = (int)db()->query('PRAGMA user_version')->fetchColumn();
    if ($v >= 11) return;
    if ($v < 2) migrate_club();
    if ($v < 3) migrate_lang();
    if ($v < 4) migrate_social();
    if ($v < 5) migrate_tour();
    if ($v < 6) migrate_tables();
    if ($v < 7) migrate_party();
    if ($v < 8) migrate_shop();
    if ($v < 9) migrate_upkeep();
    if ($v < 10) migrate_coin();
    migrate_entries();
}
/* Les euros deviennent des Braises (mêmes montants) : on corrige les notifications déjà écrites. */
function migrate_coin(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 10) return;
        db()->exec("UPDATE messages SET body=replace(body, '€', 'Braises') WHERE kind<>'';
        PRAGMA user_version=10;");
    });
}
function migrate_lang(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 3) return;
        // les comptes déjà créés restent en français ; les nouveaux choisissent
        db()->exec("ALTER TABLE users ADD COLUMN lang TEXT NOT NULL DEFAULT 'fr';
        ALTER TABLE users ADD COLUMN last_gift TEXT NOT NULL DEFAULT '';
        PRAGMA user_version=3;");
    });
}
function migrate_club(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 2) return;
        db()->exec("
        ALTER TABLE users ADD COLUMN last_refill INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN skin TEXT NOT NULL DEFAULT '';
        ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT '';
        ALTER TABLE messages ADD COLUMN ref INTEGER NOT NULL DEFAULT 0;
        CREATE TABLE requests(id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL);
        CREATE TABLE items(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, value INTEGER NOT NULL, created INTEGER NOT NULL);
        CREATE INDEX items_user ON items(user_id, kind);
        CREATE TABLE tickets(day TEXT NOT NULL, user_id INTEGER NOT NULL, nums TEXT NOT NULL, hits INTEGER, prize INTEGER, created INTEGER NOT NULL, PRIMARY KEY(day, user_id));
        CREATE TABLE draws(day TEXT PRIMARY KEY, nums TEXT NOT NULL, created INTEGER NOT NULL);
        CREATE TABLE auctions(day TEXT PRIMARY KEY, name TEXT NOT NULL, bidder_id INTEGER, bid INTEGER NOT NULL DEFAULT 0, ends INTEGER NOT NULL, settled INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE duels(id INTEGER PRIMARY KEY, game TEXT NOT NULL, stake INTEGER NOT NULL, a INTEGER NOT NULL, b INTEGER, target INTEGER,
          status TEXT NOT NULL DEFAULT 'open', state TEXT, winner INTEGER, created INTEGER NOT NULL, deadline INTEGER NOT NULL DEFAULT 0);
        CREATE INDEX duels_status ON duels(status, id);
        PRAGMA user_version=2;");
    });
}

/* ---------------- Catalogue ---------------- */
function catalog(): array {
    static $c = null;
    if ($c) return $c;

    // Créatures originales, à collectionner
    $names = [
        'commune' => ['Flamini','Gouttelin','Caillouc','Feuillon','Zéphou','Braisouille','Mousseron','Pikoton','Bulbule','Grisouris','Coquillot','Tisonnet','Galopin','Lumigne','Racinou','Plumiche','Sablotin','Givrelet','Cendrillot','Boulotte'],
        'peu' => ['Ardentor','Marécroc','Rocaillon','Sylvagriffe','Bourrasque','Voltignon','Frimousse','Ombrelin','Cristallin','Venimou','Ferraillon','Songelune'],
        'rare' => ['Pyrolynx','Abyssale','Granitaure','Chênarque','Foudraigle','Glacérion','Toxivore','Mirageon'],
        'epique' => ['Volcanyx','Léviathor','Tempestral','Nécrombre','Aurorion'],
        'legendaire' => ['Solarion','Lunaris'],
        'mythique' => ['Primordia'],
    ];
    $creatures = []; $n = 0;
    foreach ($names as $r => $list) foreach ($list as $name) { $n++; $creatures["m$n"] = ['name' => $name, 'rarity' => $r, 'seed' => $n]; }

    // Skins de cartes à jouer : [nom, rareté, fond, encre, rouge, bord, dos1, dos2]
    $raw = [
        'ivoire' => ['Ivoire','commune','#f6f0dd','#1d1a12','#b3202f','#cbbf9a','#7a5c2e','#4a3517'],
        'menthe' => ['Menthe','commune','#dcf7ec','#0c3b2c','#c2334b','#7fd1b3','#13805c','#0a4a35'],
        'ciel' => ['Ciel','commune','#e2f1ff','#10365e','#c92c4f','#8cc4f5','#2f7fd0','#174a80'],
        'sable' => ['Sable','commune','#f3dfb6','#3d2a0c','#a8321c','#d3a855','#c8862f','#7d4d12'],
        'nuit' => ['Nuit','peu','#171c2e','#e8ecff','#ff6b81','#4b5a91','#232c57','#0c1024'],
        'foret' => ['Forêt','peu','#10261a','#dcffe6','#ff8a6b','#3fae6a','#1d5c38','#08190f'],
        'bonbon' => ['Bonbon','peu','#ffe3f2','#5a1750','#e0115f','#ff8fc8','#ff5fae','#b0246f'],
        'carbone' => ['Carbone','rare','#222325','#f2f2f2','#ff4d4d','#8d9096','#44464b','#111213'],
        'ocean' => ['Océan profond','rare','#04293f','#bff3ff','#ff8d8d','#21c4e6','#0a84a8','#032033'],
        'lave' => ['Lave','rare','#2a0b06','#ffd9a8','#ff5a2a','#ff7a1a','#ff5a1a','#5c0d02'],
        'neon' => ['Néon','epique','#0d0221','#39fff0','#ff2bd6','#39fff0','#b517ff','#12002e'],
        'galaxie' => ['Galaxie','epique','#1b0f3b','#e7d9ff','#ff7ab8','#a86bff','#6a2fd0','#0b0620'],
        'sakura' => ['Sakura','epique','#fff0f4','#3b1423','#d81b60','#ff9ebb','#ff7aa2','#6d1b3a'],
        'or' => ['Or massif','legendaire','#f9d65c','#3a2600','#8f1200','#fff2b0','#ffcf33','#8a5a00'],
        'diamant' => ['Diamant','legendaire','#e8fbff','#04425c','#c2185b','#7df3ff','#7df3ff','#2a7bd6'],
        'braise' => ['Braise éternelle','mythique','#140604','#ffd27a','#ff3b1f','#ffb13d','#ff2d00','#ffb13d'],
    ];
    $skins = [];
    foreach ($raw as $k => $v) $skins[$k] = array_combine(['name','rarity','bg','ink','red','edge','b1','b2'], $v);

    $chests = [
        'bois' => ['name' => 'Coffre en bois', 'price' => 5000, 'odds' => ['commune' => 70, 'peu' => 22, 'rare' => 6.5, 'epique' => 1.3, 'legendaire' => 0.19, 'mythique' => 0.01]],
        'argent' => ['name' => 'Coffre d’argent', 'price' => 25000, 'odds' => ['commune' => 35, 'peu' => 38, 'rare' => 19, 'epique' => 6.5, 'legendaire' => 1.4, 'mythique' => 0.1]],
        'or' => ['name' => 'Coffre d’or', 'price' => 100000, 'odds' => ['peu' => 30, 'rare' => 42, 'epique' => 21, 'legendaire' => 6.4, 'mythique' => 0.6]],
    ];
    $boosters = ['base' => ['name' => 'Booster Braisimons', 'price' => 2500, 'count' => 5,
        'odds' => ['commune' => 68, 'peu' => 21.5, 'rare' => 8, 'epique' => 2, 'legendaire' => 0.45, 'mythique' => 0.05]]];

    // Caisses : armes, couteaux et gants inventés. [type, nom, couleur1, couleur2]
    $defs = [
        'rouille' => ['Caisse Rouille', 1000, [
            'bleu' => [['pistolet','Vieux Fer','#8a6a52','#4b3426'],['smg','Béton','#9aa0a6','#4c5056'],['fusil','Camouflage Vase','#6b7d3c','#2f3a1c'],['pistolet','Sablé','#d8b778','#8a6a33']],
            'violet' => [['smg','Acide','#b6ff3b','#1f5c2e'],['fusil','Cuivre Brûlé','#e8894a','#5a2410'],['sniper','Brouillard','#c7d3e0','#56687d']],
            'rose' => [['fusil','Corrosion','#ff8a3d','#1c8f85'],['sniper','Ferraille Royale','#e0c068','#4a3b18']],
            'rouge' => [['fusil','Chaudière','#ff3d2e','#33100b']],
            'or' => [['couteau','Lame Rouillée','#d0702f','#3a1a0a'],['gants','Mécano','#e09a3a','#2c2c2c']]]],
        'neon' => ['Caisse Néon', 5000, [
            'bleu' => [['pistolet','Pixel','#35d0ff','#173a8f'],['smg','Grille','#39fff0','#0d0221'],['fusil','Circuit','#2bff88','#083b2a'],['pistolet','Arcade','#ff8ad8','#4a1b6d']],
            'violet' => [['smg','Synthé','#b517ff','#180038'],['sniper','Hologramme','#9ef6ff','#c86bff'],['fusil','Minuit 86','#ff2bd6','#1b0f5a']],
            'rose' => [['fusil','Surtension','#f8ff3b','#ff2bd6'],['pistolet','Laser','#ff2b5e','#27004a']],
            'rouge' => [['sniper','Néon Absolu','#39fff0','#ff2bd6']],
            'or' => [['couteau','Papillon Électrique','#39fff0','#b517ff'],['gants','Cyberpoing','#ff2bd6','#101024']]]],
        'abysse' => ['Caisse Abysse', 20000, [
            'bleu' => [['pistolet','Écume','#d8f6ff','#2a7f9e'],['smg','Corail','#ff7f6e','#7a2336'],['fusil','Marée Noire','#1c3440','#05080a'],['sniper','Lagon','#4ee6c8','#0b5563']],
            'violet' => [['fusil','Méduse','#e2a8ff','#2a1a6e'],['smg','Perle','#fdf6ff','#a7b8d8'],['pistolet','Encre','#3a2a8c','#080418']],
            'rose' => [['sniper','Kraken','#7b2ff7','#04323a'],['fusil','Bioluminescence','#3bffd5','#06224a']],
            'rouge' => [['fusil','Léviathan','#0ad1ff','#001233']],
            'or' => [['couteau','Croc des Profondeurs','#7df3ff','#04425c'],['gants','Scaphandrier','#d9b25a','#12424f']]]],
        'royale' => ['Caisse Royale', 100000, [
            'bleu' => [['pistolet','Velours','#8c1d40','#2b0713'],['smg','Marbre','#f1efe9','#8d8a85'],['fusil','Héraldique','#2745a8','#0b1440'],['pistolet','Émeraude','#19c37d','#05402a']],
            'violet' => [['sniper','Couronne','#ffd45c','#5b1e8c'],['fusil','Baroque','#d9a441','#3a0d12'],['smg','Saphir','#3f7bff','#06124d']],
            'rose' => [['fusil','Dorure Impériale','#ffe27a','#7a4d00'],['pistolet','Rubis','#ff2b4d','#3d000c']],
            'rouge' => [['sniper','Dragon d’Or','#ffcf33','#b3001b']],
            'or' => [['couteau','Sabre du Roi','#fff2b0','#c28a00'],['gants','Gantelets Impériaux','#ffd45c','#4a0e6b']]]],
    ];
    $cases = []; $weapons = [];
    foreach ($defs as $ck => [$name, $price, $by]) {
        $royal = $ck === 'royale';
        $odds = $royal ? ['bleu' => 55, 'violet' => 28, 'rose' => 11, 'rouge' => 4, 'or' => 2] : ['bleu' => 60, 'violet' => 27, 'rose' => 9, 'rouge' => 3.2, 'or' => 0.8];
        // valeur de revente : toujours inférieure en moyenne au prix de la caisse
        $mult = $royal ? ['bleu' => .2, 'violet' => .5, 'rose' => 1.3, 'rouge' => 4, 'or' => 15] : ['bleu' => .2, 'violet' => .6, 'rose' => 1.8, 'rouge' => 5, 'or' => 25];
        $keys = [];
        foreach ($by as $r => $list) foreach ($list as $i => [$type, $label, $c1, $c2]) {
            $k = "$ck.$r.$i";
            $weapons[$k] = ['name' => $label, 'type' => $type, 'rarity' => $r, 'c1' => $c1, 'c2' => $c2, 'value' => (int)round($price * $mult[$r])];
            $keys[] = $k;
        }
        $cases[$ck] = ['name' => $name, 'price' => $price * 1, 'odds' => $odds, 'items' => $keys];
    }

    // Prestige : [nom, rareté, prix en centimes, exemplaires (0 = illimité), icône]
    $rawP = [
        'trefle' => ['Trèfle porte-bonheur','commune',20000,0,'clover'], 'bolide' => ['Bolide de sport','peu',100000,0,'car'],
        'montre' => ['Montre en or','peu',250000,0,'coin'], 'villa' => ['Villa avec piscine','rare',1000000,0,'box'],
        'yacht' => ['Yacht','rare',2500000,0,'drop'], 'jet' => ['Jet privé','epique',7500000,0,'rocket'],
        'chateau' => ['Château','epique',20000000,20,'shield'], 'ile' => ['Île privée','legendaire',50000000,5,'moon'],
        'station' => ['Station spatiale','legendaire',200000000,3,'star'], 'couronne' => ['Couronne suprême','mythique',500000000,1,'crown'],
    ];
    $prestige = [];
    foreach ($rawP as $k => $v) $prestige[$k] = array_combine(['name','rarity','price','stock','icon'], $v);

    return $c = compact('creatures', 'skins', 'chests', 'boosters', 'cases', 'weapons', 'prestige') + shop_catalog();
}

/* ---------------- Cadeau de 200 Braises tous les deux jours, tickets à gratter ---------------- */
const GIFT = 20000;
const TICKETS = ['braise' => 500, 'brasier' => 2500, 'volcan' => 10000];
const SCRATCH_ODDS = [500 => 100, 50 => 2000, 10 => 12000, 5 => 40000, 2 => 100000, 1 => 180000];   // sur un million

function gift_ready(array $u): bool { return $u['last_gift'] === '' || $u['last_gift'] <= date('Y-m-d', strtotime(date('Y-m-d', now()) . ' -2 days')); }
function scratch_ticket(int $price): array {
    $x = random_int(1, 1000000); $win = 0;
    foreach (SCRATCH_ODDS as $mult => $p) { $x -= $p; if ($x <= 0) { $win = $mult; break; } }
    $cells = $win ? [$win, $win, $win] : [];
    $pool = [];   // les autres cases : jamais plus de deux fois le même montant
    foreach (array_keys(SCRATCH_ODDS) as $m) if ($m !== $win) array_push($pool, $m, $m);
    while (count($cells) < 9) { $k = random_int(0, count($pool) - 1); $cells[] = $pool[$k]; array_splice($pool, $k, 1); }
    for ($i = 8; $i > 0; $i--) { $j = random_int(0, $i); [$cells[$i], $cells[$j]] = [$cells[$j], $cells[$i]]; }
    return [$win * $price, array_map(fn($m) => $m * $price / 100, $cells)];
}

/* ---------------- Outils ---------------- */
function roll(array $odds): string {
    $x = random_int(1, 1000000) / 1000000 * array_sum($odds);
    foreach ($odds as $k => $p) { $x -= $p; if ($x <= 0) return (string)$k; }
    return (string)array_key_last($odds);
}
function pick(array $list): string { return (string)$list[random_int(0, count($list) - 1)]; }
function of_rarity(array $set, string $r): array { return array_keys(array_filter($set, fn($x) => $x['rarity'] === $r)); }
function add_item(int $uid, string $kind, string $ref, int $value): int {
    q('INSERT INTO items(user_id,kind,ref,value,created) VALUES(?,?,?,?,?)', [$uid, $kind, $ref, $value, now()]);
    return (int)db()->lastInsertId();
}
function credit(int $uid, int $amount): void { q('UPDATE users SET balance=balance+? WHERE id=?', [$amount, $uid]); }
function note(int $from, int $to, string $body, string $kind, int $ref = 0): void {
    q('INSERT INTO messages(sender_id,receiver_id,body,created,kind,ref) VALUES(?,?,?,?,?,?)', [$from, $to, $body, time(), $kind, $ref]);
}
function eur(int $c): string { return number_format($c / 100, 2, ',', ' ') . ($c < 200 ? ' Braise' : ' Braises'); }
function other(int $uid, mixed $id): array {
    $p = row('SELECT * FROM users WHERE id=?', [(int)$id]);
    if (!$p || (int)$p['id'] === $uid) fail('Joueur introuvable', 404);
    return $p;
}
function money_in(mixed $v): int {
    if (!is_numeric($v) || !is_finite((float)$v)) fail('Montant invalide');
    $c = (int)round((float)$v * 100);
    if ($c < 100 || $c > 1000000000) fail('Montant entre 1 et 10 000 000 Braises');
    return $c;
}
function user_row(int $id): array { return row('SELECT * FROM users WHERE id=?', [$id]); }

/* ---------------- Tirage quotidien ---------------- */
function draw_time(string $day): int { return strtotime("$day " . DRAW_HOUR . ':00'); }
function draw_day(): string { $d = date('Y-m-d', now()); return now() < draw_time($d) ? $d : date('Y-m-d', strtotime("$d +1 day")); }

function settle_draws(): void {
    $days = array_column(q('SELECT DISTINCT day FROM tickets WHERE hits IS NULL ORDER BY day')->fetchAll(), 'day');
    foreach ($days as $day) {
        if (now() < draw_time($day)) continue;
        tx(function () use ($day) {
            if (row('SELECT 1 x FROM draws WHERE day=?', [$day])) return;
            $all = range(1, POOL); $nums = [];
            for ($i = 0; $i < PICKS; $i++) { $k = random_int(0, count($all) - 1); $nums[] = $all[$k]; array_splice($all, $k, 1); }
            q('INSERT INTO draws VALUES(?,?,?)', [$day, json_encode($nums), now()]);
            foreach (q('SELECT * FROM tickets WHERE day=?', [$day])->fetchAll() as $t) {
                $mine = json_decode($t['nums'], true);
                $hits = count(array_intersect($mine, $nums));
                $prize = $mine === $nums ? DRAW_PRIZES['ordre'] : ($hits === PICKS ? DRAW_PRIZES['desordre'] : (DRAW_PRIZES[$hits] ?? 0));
                q('UPDATE tickets SET hits=?, prize=? WHERE day=? AND user_id=?', [$mine === $nums ? 8 : $hits, $prize, $day, $t['user_id']]);
                if ($prize) credit((int)$t['user_id'], $prize);
            }
        });
    }
}
function draw_payload(int $uid): array {
    $day = draw_day();
    $mine = row('SELECT nums FROM tickets WHERE day=? AND user_id=?', [$day, $uid]);
    $history = [];
    foreach (q('SELECT * FROM draws ORDER BY day DESC LIMIT 7')->fetchAll() as $d) {
        $winners = q('SELECT u.*, t.hits, t.prize, t.nums FROM tickets t JOIN users u ON u.id=t.user_id WHERE t.day=? AND t.prize>0 ORDER BY t.prize DESC LIMIT 30', [$d['day']])->fetchAll();
        $own = row('SELECT nums, hits, prize FROM tickets WHERE day=? AND user_id=?', [$d['day'], $uid]);
        $history[] = ['day' => $d['day'], 'nums' => json_decode($d['nums']),
            'players' => (int)row('SELECT COUNT(*) n FROM tickets WHERE day=?', [$d['day']])['n'],
            'winners' => array_map(fn($w) => public_user($w) + ['hits' => (int)$w['hits'], 'prize' => $w['prize'] / 100], $winners),
            'mine' => $own ? ['nums' => json_decode($own['nums']), 'hits' => (int)$own['hits'], 'prize' => $own['prize'] / 100] : null];
    }
    return ['day' => $day, 'in' => draw_time($day) - now(), 'ticket' => $mine ? json_decode($mine['nums']) : null,
        'players' => (int)row('SELECT COUNT(*) n FROM tickets WHERE day=?', [$day])['n'],
        'picks' => PICKS, 'pool' => POOL, 'history' => $history,
        'prizes' => ['ordre' => DRAW_PRIZES['ordre'] / 100, 'desordre' => DRAW_PRIZES['desordre'] / 100, 's6' => DRAW_PRIZES[6] / 100, 's5' => DRAW_PRIZES[5] / 100, 's4' => DRAW_PRIZES[4] / 100, 's3' => DRAW_PRIZES[3] / 100]];
}

/* ---------------- Enchère du jour ---------------- */
function auction_day(): string { $d = date('Y-m-d', now()); return now() < strtotime("$d " . AUCTION_HOUR . ':00') ? $d : date('Y-m-d', strtotime("$d +1 day")); }
function settle_auctions(): void {
    foreach (q('SELECT day FROM auctions WHERE settled=0 AND ends<=?', [now()])->fetchAll() as ['day' => $day]) tx(function () use ($day) {
        $a = row('SELECT * FROM auctions WHERE day=? AND settled=0', [$day]);
        if (!$a) return;
        if ($a['bidder_id']) add_item((int)$a['bidder_id'], 'relic', $a['name'], (int)$a['bid']);
        q('UPDATE auctions SET settled=1 WHERE day=?', [$day]);
    });
}
function current_auction(): array {
    $day = auction_day();
    $a = row('SELECT * FROM auctions WHERE day=?', [$day]);
    if ($a) return $a;
    $n = hexdec(substr(hash('crc32b', $day), 0, 6));
    $obj = ['Sceptre','Masque','Calice','Orbe','Trône','Amulette','Grimoire','Heaume','Lanterne','Idole','Boussole','Sablier'];
    $of = ['des Cendres','du Premier Feu','de l’Aube','des Abysses','du Roi Perdu','des Étoiles','du Silence','de la Tempête','du Dernier Dragon'];
    q('INSERT OR IGNORE INTO auctions(day,name,ends) VALUES(?,?,?)', [$day, $obj[$n % count($obj)] . ' ' . $of[intdiv($n, 13) % count($of)], strtotime("$day " . AUCTION_HOUR . ':00')]);
    return row('SELECT * FROM auctions WHERE day=?', [$day]);
}
function auction_min(int $bid): int { return $bid ? (int)ceil($bid * 1.1 / 100) * 100 : 10000; }
function auction_payload(): array {
    $a = current_auction();
    $past = q('SELECT a.day, a.name, a.bid, u.* FROM auctions a JOIN users u ON u.id=a.bidder_id WHERE a.settled=1 ORDER BY a.day DESC LIMIT 10')->fetchAll();
    return ['name' => $a['name'], 'bid' => $a['bid'] / 100, 'min' => auction_min((int)$a['bid']) / 100, 'in' => $a['ends'] - now(),
        'bidder' => $a['bidder_id'] ? public_user(user_row((int)$a['bidder_id'])) : null,
        'past' => array_map(fn($r) => ['day' => $r['day'], 'name' => $r['name'], 'bid' => $r['bid'] / 100, 'user' => public_user($r)], $past)];
}

/* ---------------- Duels ---------------- */
function hand_value(array $h): array {   // force d'une main de poker : [catégorie, hauteurs...]
    $ranks = array_map(fn($c) => ($c % 13) === 0 ? 14 : ($c % 13) + 1, $h);
    $count = array_count_values($ranks);
    uksort($count, fn($x, $y) => [$count[$y], $y] <=> [$count[$x], $x]);
    $order = array_keys($count); $shape = array_values($count);
    $flush = count(array_unique(array_map(fn($c) => intdiv($c, 13), $h))) === 1;
    $straight = false;
    if (count($order) === 5) {
        if (max($order) - min($order) === 4) $straight = true;
        elseif (!array_diff($order, [14, 2, 3, 4, 5])) { $straight = true; $order = [5, 4, 3, 2, 1]; }
    }
    $cat = match (true) {
        $straight && $flush => 8, $shape[0] === 4 => 7, $shape[0] === 3 && $shape[1] === 2 => 6, $flush => 5,
        $straight => 4, $shape[0] === 3 => 3, $shape[0] === 2 && $shape[1] === 2 => 2, $shape[0] === 2 => 1, default => 0,
    };
    return array_merge([$cat], $order);
}
const HAND_NAMES = ['Carte haute','Paire','Double paire','Brelan','Suite','Couleur','Full','Carré','Quinte flush'];

function duel_finish(array $d, array $s): void {
    if ($d['game'] === 'poker') {
        $cmp = hand_score($s['a']['cards']) <=> hand_score($s['b']['cards']);
    } else {
        $score = function (array $h) { $v = bj_value($h)[0]; return $v > 21 ? [0, 0] : [$v, $v === 21 && count($h) === 2 ? 1 : 0]; };
        $cmp = $score($s['a']['cards']) <=> $score($s['b']['cards']);
    }
    $winner = $cmp > 0 ? (int)$d['a'] : ($cmp < 0 ? (int)$d['b'] : 0);
    if ($winner) credit($winner, 2 * (int)$d['stake']);
    else { credit((int)$d['a'], (int)$d['stake']); credit((int)$d['b'], (int)$d['stake']); }
    q("UPDATE duels SET status='done', winner=?, state=? WHERE id=?", [$winner, json_encode($s), $d['id']]);
}
function expire_duels(): void {
    foreach (q("SELECT id FROM duels WHERE status IN ('open','playing') AND deadline<=?", [now()])->fetchAll() as ['id' => $id]) tx(function () use ($id) {
        $d = row("SELECT * FROM duels WHERE id=? AND status IN ('open','playing')", [$id]);
        if (!$d) return;
        if ($d['status'] === 'open') { credit((int)$d['a'], (int)$d['stake']); q("UPDATE duels SET status='cancelled' WHERE id=?", [$id]); return; }
        duel_finish($d, json_decode($d['state'], true));   // le joueur absent garde sa main
    });
}
function duel_view(array $d, int $uid): array {
    $v = ['id' => (int)$d['id'], 'game' => $d['game'], 'stake' => $d['stake'] / 100, 'status' => $d['status'],
        'a' => public_user(user_row((int)$d['a'])) + ['skin' => user_row((int)$d['a'])['skin']],
        'b' => $d['b'] ? public_user(user_row((int)$d['b'])) + ['skin' => user_row((int)$d['b'])['skin']] : null,
        'target' => $d['target'] ? public_user(user_row((int)$d['target'])) : null,
        'mine' => (int)$d['a'] === $uid, 'in' => max(0, $d['deadline'] - now()), 'winner' => $d['winner'] === null ? null : (int)$d['winner']];
    if (!$d['state']) return $v;
    $s = json_decode($d['state'], true); $done = $d['status'] === 'done';
    $me = (int)$d['a'] === $uid ? 'a' : ((int)$d['b'] === $uid ? 'b' : null);
    foreach (['a', 'b'] as $k) {
        $h = $s[$k]; $show = $done || $k === $me;
        $v["hand_$k"] = ['cards' => $show ? $h['cards'] : array_fill(0, count($h['cards']), null), 'done' => $h['done'],
            'label' => !$show ? '' : ($d['game'] === 'poker' ? HAND_NAMES[hand_value($h['cards'])[0]] : (string)bj_value($h['cards'])[0])];
    }
    $v['side'] = $me;
    return $v;
}

/* ---------------- Actions ---------------- */
function extra_action(string $action): array {
    $u = me(); $id = (int)$u['id']; $in = body(); $cat = catalog();
    switch ($action) {
    case 'catalog': return ['catalog' => $cat];

    case 'lang':
        q('UPDATE users SET lang=? WHERE id=?', [str_in('lang') === 'fr' ? 'fr' : 'en', $id]);
        return [];

    case 'gift':
        return tx(function () use ($id) {
            if (!gift_ready(user_row($id))) fail('Cadeau déjà récupéré');
            q('UPDATE users SET balance=balance+?, last_gift=? WHERE id=?', [GIFT, date('Y-m-d', now()), $id]);
            return ['me' => me_payload(user_row($id))];
        });

    case 'scratch':
        $price = TICKETS[str_in('type')] ?? fail('Article inconnu');
        return tx(function () use ($id, $price) {
            debit($id, $price);
            [$payout, $cells] = scratch_ticket($price);
            $r = settle($id, 'scratch', $price, $payout);
            return ['cells' => $cells, 'bet' => $r['bet'], 'payout' => $r['payout'], 'balance' => balance($id)];
        });

    case 'refill':
        return tx(function () use ($id) {
            $u = user_row($id);
            if ($u['balance'] >= MIN_BET) fail('La recharge sert seulement quand vous n’avez plus rien');
            if (row('SELECT 1 x FROM rounds WHERE user_id=?', [$id])) fail('Terminez d’abord vos parties en cours');
            if (row('SELECT 1 x FROM seats WHERE user_id=?', [$id])) fail('Quittez d’abord la table');
            $wait = $u['last_refill'] + 3600 - now();
            if ($wait > 0) fail('Prochaine recharge dans ' . ceil($wait / 60) . ' min');
            q('UPDATE users SET balance=balance+?, last_refill=? WHERE id=?', [REFILL, now(), $id]);
            return ['me' => me_payload(user_row($id))];
        });

    case 'give': case 'ask':
        $p = other($id, $in['to'] ?? 0); $amt = money_in($in['amount'] ?? null); $to = (int)$p['id']; not_blocked($id, $to);
        return tx(function () use ($action, $id, $to, $amt) {
            $u = user_row($id);
            if (row('SELECT COUNT(*) n FROM messages WHERE sender_id=? AND created>?', [$id, time() - 30])['n'] >= 10) fail('Doucement, trop d’envois', 429);
            if ($action === 'give') {
                // évite de créer des comptes à la chaîne pour récupérer leurs bonus
                if ($u['bets_count'] < 20) fail('Jouez au moins 20 parties avant d’envoyer des Braises');
                debit($id, $amt); credit($to, $amt);
                note($id, $to, 'Vous a envoyé ' . eur($amt), 'gift');
            } else {
                if (row("SELECT COUNT(*) n FROM requests WHERE from_id=? AND to_id=? AND status='pending'", [$id, $to])['n'] >= 3) fail('Attendez une réponse à vos demandes précédentes');
                q('INSERT INTO requests(from_id,to_id,amount,created) VALUES(?,?,?,?)', [$id, $to, $amt, now()]);
                note($id, $to, 'Vous demande ' . eur($amt), 'request', (int)db()->lastInsertId());
            }
            return ['me' => me_payload(user_row($id))];
        });

    case 'answer':
        return tx(function () use ($id, $in) {
            $r = row("SELECT * FROM requests WHERE id=? AND to_id=? AND status='pending'", [(int)($in['id'] ?? 0), $id]);
            if (!$r) fail('Demande déjà traitée');
            $yes = !empty($in['yes']); $amt = (int)$r['amount']; $from = (int)$r['from_id'];
            if ($yes) {
                if (user_row($id)['bets_count'] < 20) fail('Jouez au moins 20 parties avant d’envoyer des Braises');
                debit($id, $amt); credit($from, $amt);
            }
            q('UPDATE requests SET status=? WHERE id=?', [$yes ? 'paid' : 'refused', $r['id']]);
            note($id, $from, $yes ? 'A accepté et envoyé ' . eur($amt) : 'A refusé votre demande de ' . eur($amt), 'gift');
            return ['me' => me_payload(user_row($id))];
        });

    case 'inventory':
        $who = (int)($in['id'] ?? $id);
        $rows = q('SELECT MIN(id) id, kind, ref, MAX(value) value, COUNT(*) n FROM items WHERE user_id=? GROUP BY kind, ref ORDER BY value DESC, kind, ref', [$who])->fetchAll();
        $sold = q("SELECT ref, COUNT(*) n FROM items WHERE kind='prestige' GROUP BY ref")->fetchAll(PDO::FETCH_KEY_PAIR);
        return ['items' => array_map(fn($r) => ['id' => (int)$r['id'], 'kind' => $r['kind'], 'ref' => $r['ref'], 'value' => $r['value'] / 100, 'n' => (int)$r['n']], $rows),
                'skin' => user_row($who)['skin'], 'sold' => (object)$sold];

    case 'open':
        $type = str_in('type'); $key = str_in('key');
        $box = $type === 'case' ? ($cat['cases'][$key] ?? null) : ($type === 'chest' ? ($cat['chests'][$key] ?? null) : ($type === 'booster' ? ($cat['boosters'][$key] ?? null) : null));
        if (!$box) fail('Article inconnu');
        return tx(function () use ($id, $type, $box, $cat) {
            debit($id, $box['price']);
            $got = [];
            if ($type === 'booster') {
                for ($i = 0; $i < $box['count']; $i++) {
                    $odds = $box['odds']; if ($i === $box['count'] - 1) unset($odds['commune']);   // dernière carte : au moins peu commune
                    $ref = pick(of_rarity($cat['creatures'], roll($odds)));
                    $new = !row("SELECT 1 x FROM items WHERE user_id=? AND kind='creature' AND ref=?", [$id, $ref]);
                    add_item($id, 'creature', $ref, 0); $got[] = ['kind' => 'creature', 'ref' => $ref, 'new' => $new];
                }
            } elseif ($type === 'chest') {
                $ref = pick(of_rarity($cat['skins'], roll($box['odds'])));
                $new = !row("SELECT 1 x FROM items WHERE user_id=? AND kind='skin' AND ref=?", [$id, $ref]);
                add_item($id, 'skin', $ref, 0); $got[] = ['kind' => 'skin', 'ref' => $ref, 'new' => $new];
            } else {
                $rar = roll($box['odds']);
                $ref = pick(array_values(array_filter($box['items'], fn($k) => $cat['weapons'][$k]['rarity'] === $rar)));
                $item = add_item($id, 'weapon', $ref, $cat['weapons'][$ref]['value']);
                $got[] = ['kind' => 'weapon', 'ref' => $ref, 'id' => $item, 'value' => $cat['weapons'][$ref]['value'] / 100];
            }
            return ['got' => $got, 'balance' => balance($id)];
        });

    case 'sell':
        return tx(function () use ($id, $in) {
            $it = row("SELECT * FROM items WHERE id=? AND user_id=? AND kind='weapon'", [(int)($in['id'] ?? 0), $id]);
            if (!$it) fail('Objet introuvable');
            q('DELETE FROM items WHERE id=?', [$it['id']]); credit($id, (int)$it['value']);
            return ['amount' => $it['value'] / 100, 'balance' => balance($id)];
        });

    case 'equip':
        $ref = str_in('ref');
        if ($ref !== '' && !row("SELECT 1 x FROM items WHERE user_id=? AND kind='skin' AND ref=?", [$id, $ref])) fail('Vous n’avez pas ce skin');
        q('UPDATE users SET skin=? WHERE id=?', [$ref, $id]);
        return ['me' => me_payload(user_row($id))];

    case 'buy':
        $ref = str_in('ref'); $p = $cat['prestige'][$ref] ?? null;
        if (!$p) fail('Article inconnu');
        return tx(function () use ($id, $ref, $p) {
            if (row("SELECT 1 x FROM items WHERE user_id=? AND kind='prestige' AND ref=?", [$id, $ref])) fail('Vous le possédez déjà');
            if ($p['stock'] && row("SELECT COUNT(*) n FROM items WHERE kind='prestige' AND ref=?", [$ref])['n'] >= $p['stock']) fail('Plus aucun exemplaire disponible');
            debit($id, $p['price']); add_item($id, 'prestige', $ref, $p['price']);
            return ['me' => me_payload(user_row($id))];
        });

    case 'draw': settle_draws(); return draw_payload($id);
    case 'ticket':
        settle_draws();
        $nums = array_values(array_map('intval', (array)($in['nums'] ?? [])));
        if (count($nums) !== PICKS || count(array_unique($nums)) !== PICKS || min($nums) < 1 || max($nums) > POOL) fail('Choisissez ' . PICKS . ' numéros différents');
        try { q('INSERT INTO tickets(day,user_id,nums,created) VALUES(?,?,?,?)', [draw_day(), $id, json_encode($nums), now()]); }
        catch (PDOException $e) { fail('Votre grille du jour est déjà validée'); }
        return draw_payload($id);

    case 'auction': settle_auctions(); return auction_payload();
    case 'bid':
        settle_auctions(); current_auction();
        $amt = money_in($in['amount'] ?? null);
        tx(function () use ($id, $amt) {
            $a = current_auction();
            if ((int)$a['bidder_id'] === $id) fail('Vous êtes déjà le meilleur enchérisseur');
            if ($amt < auction_min((int)$a['bid'])) fail('Enchère minimale : ' . eur(auction_min((int)$a['bid'])));
            debit($id, $amt);
            if ($a['bidder_id']) credit((int)$a['bidder_id'], (int)$a['bid']);   // l'ancien meilleur est remboursé
            q('UPDATE auctions SET bidder_id=?, bid=? WHERE day=?', [$id, $amt, $a['day']]);
        });
        return auction_payload() + ['balance' => balance($id)];

    case 'duels':
        expire_duels();
        $list = fn(string $sql, array $args) => array_map(fn($d) => duel_view($d, $id), q($sql, $args)->fetchAll());
        return [
            'open' => $list("SELECT * FROM duels WHERE status='open' AND a<>? AND (target IS NULL OR target=?) ORDER BY id DESC LIMIT 20", [$id, $id]),
            'mine' => $list("SELECT * FROM duels WHERE (a=? OR b=?) AND status IN ('open','playing') ORDER BY id DESC LIMIT 20", [$id, $id]),
            'past' => $list("SELECT * FROM duels WHERE (a=? OR b=?) AND status='done' ORDER BY id DESC LIMIT 10", [$id, $id]),
            'balance' => balance($id)];

    case 'duel_new':
        expire_duels();
        $game = str_in('game'); if (!in_array($game, ['poker', 'blackjack'], true)) fail('Jeu inconnu');
        $amt = money_in($in['amount'] ?? null);
        $target = empty($in['to']) ? null : (int)other($id, $in['to'])['id'];
        if ($target) not_blocked($id, $target);
        return tx(function () use ($id, $game, $amt, $target) {
            if (row("SELECT COUNT(*) n FROM duels WHERE a=? AND status='open'", [$id])['n'] >= 3) fail('Trois défis en attente au maximum');
            debit($id, $amt);
            q('INSERT INTO duels(game,stake,a,target,created,deadline) VALUES(?,?,?,?,?,?)', [$game, $amt, $id, $target, now(), now() + DUEL_TTL]);
            $did = (int)db()->lastInsertId();
            if ($target) note($id, $target, 'Vous défie au ' . ($game === 'poker' ? 'poker' : 'blackjack') . ' pour ' . eur($amt), 'duel', $did);
            return ['duel' => duel_view(row('SELECT * FROM duels WHERE id=?', [$did]), $id), 'balance' => balance($id)];
        });

    case 'duel':
        expire_duels();
        $op = str_in('op'); $did = (int)($in['id'] ?? 0);
        return tx(function () use ($id, $op, $did, $in) {
            $d = row('SELECT * FROM duels WHERE id=?', [$did]);
            $mine = $d && ((int)$d['a'] === $id || (int)$d['b'] === $id);
            if (!$d || (!$mine && !($d['status'] === 'open' && (!$d['target'] || (int)$d['target'] === $id)))) fail('Duel introuvable', 404);
            if ($op === 'join') {
                if ($d['status'] !== 'open' || $mine) fail('Ce duel n’est plus disponible');
                debit($id, (int)$d['stake']);
                $deck = range(0, 51);
                for ($i = 51; $i > 0; $i--) { $j = random_int(0, $i); [$deck[$i], $deck[$j]] = [$deck[$j], $deck[$i]]; }
                $n = $d['game'] === 'poker' ? 5 : 2;
                $s = ['a' => ['cards' => array_splice($deck, 0, $n), 'done' => false], 'b' => ['cards' => array_splice($deck, 0, $n), 'done' => false], 'deck' => $deck];
                if ($d['game'] === 'blackjack') foreach (['a', 'b'] as $k) $s[$k]['done'] = bj_value($s[$k]['cards'])[0] === 21;
                q("UPDATE duels SET status='playing', b=?, state=?, deadline=? WHERE id=?", [$id, json_encode($s), now() + DUEL_TTL, $did]);
                note($id, (int)$d['a'], 'A accepté votre duel, à vous de jouer', 'duel', $did);
                if ($s['a']['done'] && $s['b']['done']) duel_finish(row('SELECT * FROM duels WHERE id=?', [$did]), $s);
            } elseif ($op === 'cancel') {
                if ($d['status'] !== 'open' || (int)$d['a'] !== $id) fail('Impossible d’annuler ce duel');
                credit($id, (int)$d['stake']); q("UPDATE duels SET status='cancelled' WHERE id=?", [$did]);
            } elseif ($op !== 'get') {
                if ($d['status'] !== 'playing' || !$mine) fail('Ce duel est terminé');
                $s = json_decode($d['state'], true); $k = (int)$d['a'] === $id ? 'a' : 'b';
                if ($s[$k]['done']) fail('Vous avez déjà joué');
                if ($d['game'] === 'blackjack' && $op === 'hit') {
                    $s[$k]['cards'][] = array_shift($s['deck']);
                    if (bj_value($s[$k]['cards'])[0] >= 21) $s[$k]['done'] = true;
                } elseif ($d['game'] === 'blackjack' && $op === 'stand') {
                    $s[$k]['done'] = true;
                } elseif ($d['game'] === 'poker' && $op === 'draw') {
                    $hold = array_map('intval', (array)($in['hold'] ?? []));
                    for ($i = 0; $i < 5; $i++) if (!in_array($i, $hold, true)) $s[$k]['cards'][$i] = array_shift($s['deck']);
                    $s[$k]['done'] = true;
                } else fail('Coup invalide');
                if ($s['a']['done'] && $s['b']['done']) duel_finish($d, $s);
                else q('UPDATE duels SET state=? WHERE id=?', [json_encode($s), $did]);
            }
            return ['duel' => duel_view(row('SELECT * FROM duels WHERE id=?', [$did]), $id), 'balance' => balance($id)];
        });
    }
    fail('Action inconnue', 404);
}
