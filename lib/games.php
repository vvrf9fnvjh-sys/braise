<?php
declare(strict_types=1);
/*
 * Toutes les règles et tous les multiplicateurs vivent ici.
 * Retour au joueur visé : 99 % (roulette européenne 97,3 %, machines à sous 96 %).
 */
const RTP = 0.99;

function f2(float $x): float { return floor($x * 100 + 1e-7) / 100; }
function r2(float $x): float { return round($x, 2); }
function opt(array $p, string $k, array $allowed, $def) {
    $v = $p[$k] ?? $def;
    if (is_string($v) || is_int($v)) foreach ($allowed as $a) if ((string)$a === (string)$v) return $a;
    return $def;
}
function num(array $p, string $k, float $min, float $max, float $def): float {
    $v = isset($p[$k]) && is_numeric($p[$k]) ? (float)$p[$k] : $def;
    return max($min, min($max, $v));
}
function comb(int $n, int $k): float { if ($k < 0 || $k > $n) return 0; $r = 1.0; for ($i = 1; $i <= $k; $i++) $r = $r * ($n - $k + $i) / $i; return $r; }
/** Met une table de gains à l'échelle pour que l'espérance vaille $target. */
function scale_table(array $mults, array $probs, float $target = RTP): array {
    $ev = 0; foreach ($mults as $i => $m) $ev += $m * $probs[$i];
    return array_map(fn($m) => r2($m * $target / $ev), $mults);
}
function crash_point(Rng $r): float { return max(1.0, min(1000000.0, f2(RTP / (1 - $r->float())))); }

/* ---------- Tables ---------- */
function plinko_table(int $rows, string $risk): array {
    $a = ['low' => 0.42, 'medium' => 0.65, 'high' => 0.88][$risk];
    $probs = []; $raw = [];
    for ($k = 0; $k <= $rows; $k++) {
        $probs[] = comb($rows, $k) / 2 ** $rows;
        $v = (comb($rows, intdiv($rows, 2)) / comb($rows, $k)) ** $a;
        if ($risk === 'high' && abs($k - $rows / 2) < $rows / 6) $v *= 0.45;
        $raw[] = $v;
    }
    return scale_table($raw, $probs);
}
function keno_table(int $picks, string $risk): array {
    $min = ['low' => max(1, (int)floor($picks / 5)), 'medium' => max(1, (int)ceil($picks / 4)), 'high' => max(1, (int)ceil($picks / 2.6))][$risk];
    $a = ['low' => 0.55, 'medium' => 0.75, 'high' => 0.92][$risk];
    $probs = []; $raw = [];
    for ($h = 0; $h <= $picks; $h++) {
        $p = comb($picks, $h) * comb(40 - $picks, 10 - $h) / comb(40, 10);
        $probs[] = $p; $raw[] = $h >= $min ? (1 / $p) ** $a : 0;
    }
    // plafond à 1000× : on remet à l'échelle les petits gains tant que des cases dépassent
    $cap = 1000.0; $capped = []; $k = 1.0;
    do {
        $again = false; $fixed = 0; $free = 0;
        foreach ($raw as $h => $v) if (isset($capped[$h])) $fixed += $cap * $probs[$h]; else $free += $v * $probs[$h];
        $k = (RTP - $fixed) / $free;
        foreach ($raw as $h => $v) if (!isset($capped[$h]) && $v * $k > $cap) { $capped[$h] = true; $again = true; }
    } while ($again);
    return array_map(fn($h) => isset($capped[$h]) ? $cap : r2($raw[$h] * $k), array_keys($raw));
}
function wheel_table(int $n, string $risk): array {
    if ($risk === 'high') { $t = array_fill(0, $n, 0.0); $t[0] = r2(RTP * $n); return $t; }
    $base = $risk === 'low' ? [1.5,1.2,1.2,1.2,0,1.2,1.2,1.2,1.2,0] : [0,1.9,0,1.5,0,2,0,1.5,0,3];
    $t = []; for ($i = 0; $i < $n; $i++) $t[] = (float)$base[$i % 10]; return $t;
}
/* cible : [multiplicateur brut, poids], de la couronne extérieure au centre */
function darts_table(string $d): array {
    $t = ['easy'   => [[0.5,30],[1,35],[1.2,22],[2,10],[8,3]],
          'medium' => [[0.2,35],[0.8,30],[1.5,23],[4,9],[20,3]],
          'hard'   => [[0,45],[0.5,28],[2,18],[8,7],[60,2]],
          'expert' => [[0,62],[0.3,22],[3,11],[15,4],[250,1]]][$d];
    $m = scale_table(array_column($t, 0), array_map(fn($x) => $x[1] / 100, $t));
    return ['mults' => $m, 'weights' => array_column($t, 1)];
}
function cases_table(string $d): array {
    $t = ['easy'   => [[0.4,40],[0.9,30],[1.3,18],[2,9],[5,2.7],[23,0.3]],
          'medium' => [[0.2,48],[0.6,26],[1.5,15],[4,8],[12,2.6],[120,0.4]],
          'hard'   => [[0.1,60],[0.4,22],[2,11],[8,5],[40,1.7],[650,0.3]],
          'expert' => [[0,78],[0.5,12],[4,6],[20,3],[150,0.9],[3000,0.1]]][$d];
    $m = scale_table(array_column($t, 0), array_map(fn($x) => $x[1] / 100, $t));
    return ['mults' => $m, 'weights' => array_column($t, 1)];
}
/* Tarot : produit de 3 cartes indépendantes, donc chaque carte vaut en moyenne RTP^(1/3) */
function tarot_table(string $d): array {
    $t = ['easy'   => [[0.6,30],[0.9,30],[1.1,25],[1.5,12],[3,3]],
          'medium' => [[0.2,28],[0.7,30],[1.2,25],[2,13],[6,4]],
          'hard'   => [[0,30],[0.5,30],[1,22],[3,14],[12,4]],
          'expert' => [[0,55],[0.5,20],[2,15],[6,8],[40,2]]][$d];
    $m = scale_table(array_column($t, 0), array_map(fn($x) => $x[1] / 100, $t), RTP ** (1 / 3));
    return ['mults' => $m, 'weights' => array_column($t, 1)];
}
/* Paquets : gain = somme de 5 cartes, chacune vaut en moyenne RTP/5 */
function packs_table(): array {
    $t = [[0,62],[0.1,20],[0.3,11],[1,5],[3,1.7],[20,0.3]];
    $m = array_column($t, 0); $p = array_map(fn($x) => $x[1] / 100, $t);
    $ev = 0; foreach ($m as $i => $v) $ev += $v * $p[$i];
    return ['mults' => array_map(fn($v) => round($v * RTP / 5 / $ev, 3), $m), 'weights' => array_column($t, 1)];
}
/* Barres : gain = moyenne des barres choisies */
function bars_table(string $d): array {
    $t = ['easy'   => [0.3,0.5,0.6,0.7,0.8,0.8,0.9,0.9,1,1,1,1.1,1.1,1.2,1.2,1.3,1.4,1.5,1.8,2.2],
          'medium' => [0,0.1,0.2,0.3,0.4,0.4,0.5,0.6,0.7,0.8,0.9,1,1.1,1.3,1.5,1.7,2,2.4,3,5],
          'hard'   => [0,0,0,0,0,0,0.1,0.1,0.2,0.3,0.4,0.5,0.7,1,1.2,1.5,2,3,6,12]][$d];
    return scale_table($t, array_fill(0, 20, 1 / 20));
}
function diamonds_table(): array {
    // probabilités exactes pour 5 gemmes parmi 7 couleurs (16807 tirages)
    $counts = ['five' => 7, 'four' => 210, 'full' => 420, 'three' => 2100, 'twopair' => 3150, 'pair' => 8400, 'none' => 2520];
    $raw = [50, 5, 4, 3, 2, 0.1, 0];
    $m = scale_table($raw, array_map(fn($c) => $c / 16807, array_values($counts)));
    return array_combine(array_keys($counts), $m);
}

/* ---------- Machines à sous : 5 rouleaux, 3 rangées, 10 lignes, symbole 0 = joker ---------- */
const SLOT_GAMES = ['scarab', 'grimoire', 'samurai'];
const LINES = [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[1,0,1,2,1]];
function slot_table(string $g): array {
    static $cache = [];
    if (isset($cache[$g])) return $cache[$g];
    $cfg = ['scarab'   => ['w' => [2,3,4,5,7,8,9,10], 'p3' => [50,25,15,10,5,4,3,2]],
            'grimoire' => ['w' => [2,2,4,6,7,8,9,10], 'p3' => [60,40,18,9,5,4,3,2]],
            'samurai'  => ['w' => [3,3,4,5,6,8,9,10], 'p3' => [40,25,14,10,6,4,3,2]]][$g];
    $w = $cfg['w']; $total = array_sum($w); $n = count($w);
    $pay = [];
    foreach ($cfg['p3'] as $s => $v) $pay[$s] = [3 => $v, 4 => $v * 4, 5 => $v * 15];
    $ev = 0.0;
    for ($i = 0; $i < $n ** 5; $i++) {
        $x = $i; $line = []; $p = 1.0;
        for ($r = 0; $r < 5; $r++) { $s = $x % $n; $x = intdiv($x, $n); $line[] = $s; $p *= $w[$s] / $total; }
        $ev += $p * line_win($line, $pay)[0];
    }
    $k = 0.96 / $ev;
    foreach ($pay as &$row) foreach ($row as &$v) $v = r2($v * $k);
    unset($row, $v);
    return $cache[$g] = ['weights' => $w, 'pay' => $pay];
}
/** Gain d'une ligne, de gauche à droite : [multiplicateur de mise de ligne, longueur]. */
function line_win(array $line, array $pay): array {
    $sym = 0; foreach ($line as $s) if ($s !== 0) { $sym = $s; break; }
    $n = 0; foreach ($line as $s) { if ($s === $sym || $s === 0) $n++; else break; }
    $best = $n >= 3 ? [$pay[$sym][$n], $n] : [0, 0];
    $wild = 0; foreach ($line as $s) { if ($s === 0) $wild++; else break; }
    if ($wild >= 3 && $pay[0][$wild] > $best[0]) $best = [$pay[0][$wild], $wild];
    return $best;
}

/* ---------- Cartes : 0..51, rang = c % 13 (0 = as), couleur = c / 13 ---------- */
function rank_of(int $c): int { return $c % 13 + 1; }
function bj_value(array $cards): array {
    $t = 0; $ace = false;
    foreach ($cards as $c) { $v = min(10, rank_of($c)); $t += $v; if ($v === 1) $ace = true; }
    return ($ace && $t <= 11) ? [$t + 10, true] : [$t, false];
}
const POKER_PAY = ['royal'=>800,'straightflush'=>60,'four'=>22,'full'=>9,'flush'=>6,'straight'=>4,'three'=>3,'twopair'=>2,'jacks'=>1,'none'=>0];
function poker_rank(array $h): string {
    $r = array_map('rank_of', $h); sort($r);
    $flush = count(array_unique(array_map(fn($c) => intdiv($c, 13), $h))) === 1;
    $cnt = array_count_values($r); arsort($cnt); $v = array_values($cnt);
    $royal = $r === [1,10,11,12,13];
    $straight = count($cnt) === 5 && ($r[4] - $r[0] === 4 || $royal);
    if ($straight && $flush) return $royal ? 'royal' : 'straightflush';
    if ($v[0] === 4) return 'four';
    if ($v[0] === 3 && $v[1] === 2) return 'full';
    if ($flush) return 'flush';
    if ($straight) return 'straight';
    if ($v[0] === 3) return 'three';
    if ($v[0] === 2 && $v[1] === 2) return 'twopair';
    if ($v[0] === 2) { $k = array_key_first($cnt); if ($k === 1 || $k >= 11) return 'jacks'; }
    return 'none';
}

/* ---------- Jeux à un seul tour ---------- */
const INSTANT = ['dice','primedice','limbo','slide','drill','plinko','keno','wheel','roulette','baccarat','diamonds','darts','bars','tarot','cases','packs','scarab','grimoire','samurai'];
const ROULETTE_RED = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];

function roulette_bets(array $p): array {
    $out = [];
    foreach ((array)($p['bets'] ?? []) as $key => $amt) {
        if (!preg_match('/^(n([0-9]|[12][0-9]|3[0-6])|red|black|even|odd|low|high|d[123]|c[123])$/', (string)$key) || !is_numeric($amt)) fail('Mise de roulette invalide');
        $c = (int)round((float)$amt * 100); if ($c < MIN_BET || $c > MAX_BET) fail('Jeton de roulette hors limites');
        $out[$key] = $c;
    }
    if (!$out) fail('Placez au moins un jeton');
    return $out;
}
function roulette_mult(string $k, int $n): int {
    if ($k[0] === 'n') return (int)substr($k, 1) === $n ? 36 : 0;
    if ($n === 0) return 0;
    return match (true) {
        $k === 'red'   => in_array($n, ROULETTE_RED) ? 2 : 0,
        $k === 'black' => in_array($n, ROULETTE_RED) ? 0 : 2,
        $k === 'even'  => $n % 2 === 0 ? 2 : 0,
        $k === 'odd'   => $n % 2 === 1 ? 2 : 0,
        $k === 'low'   => $n <= 18 ? 2 : 0,
        $k === 'high'  => $n >= 19 ? 2 : 0,
        $k[0] === 'd'  => intdiv($n - 1, 12) + 1 === (int)$k[1] ? 3 : 0,
        default        => ($n - 1) % 3 + 1 === (int)$k[1] ? 3 : 0,
    };
}

/** Renvoie [mise en centimes, gain en centimes, détails pour l'animation]. */
function play_instant(string $g, array $p, Rng $rng, int $bet): array {
    $diff = opt($p, 'difficulty', ['easy','medium','hard','expert'], 'medium');
    $risk = opt($p, 'risk', ['low','medium','high'], 'medium');
    $mult = 0.0; $d = [];
    switch ($g) {
        case 'dice':
            $over = (bool)($p['over'] ?? true);
            $t = (int)round(num($p, 'target', 2, 98, 50.5) * 100);
            $roll = $rng->int(10000);
            $chance = $over ? 9999 - $t : $t;
            $m = floor(RTP * 10000 / $chance * 10000) / 10000;
            $win = $over ? $roll > $t : $roll < $t;
            $mult = $win ? $m : 0; $d = ['roll' => $roll / 100, 'win' => $win]; break;
        case 'primedice':
            $lo = (int)round(num($p, 'low', 0, 99, 25) * 100);
            $hi = (int)round(num($p, 'high', 1, 99.99, 75) * 100);
            if ($hi - $lo < 100) fail('Plage trop étroite');
            $inside = (bool)($p['inside'] ?? true);
            $n = $hi - $lo + 1; $chance = $inside ? $n : 10000 - $n;
            if ($chance < 100 || $chance > 9800) fail('La chance de gain doit être entre 1 % et 98 %');
            $roll = $rng->int(10000);
            $win = ($roll >= $lo && $roll <= $hi) === $inside;
            $mult = $win ? floor(RTP * 10000 / $chance * 10000) / 10000 : 0; $d = ['roll' => $roll / 100, 'win' => $win]; break;
        case 'limbo': case 'slide': case 'drill':
            $t = f2(num($p, 'target', 1.01, 10000, 2));
            $res = crash_point($rng);
            $mult = $res >= $t ? $t : 0; $d = ['result' => $res, 'target' => $t, 'win' => $res >= $t]; break;
        case 'plinko':
            $rows = (int)num($p, 'rows', 8, 16, 12);
            $path = []; $slot = 0;
            for ($i = 0; $i < $rows; $i++) { $b = $rng->int(2); $path[] = $b; $slot += $b; }
            $mult = plinko_table($rows, $risk)[$slot]; $d = ['path' => $path, 'slot' => $slot]; break;
        case 'keno':
            $picks = array_values(array_unique(array_map('intval', (array)($p['picks'] ?? []))));
            if (count($picks) < 1 || count($picks) > 10 || min($picks) < 1 || max($picks) > 40) fail('Choisissez entre 1 et 10 numéros');
            $drawn = array_slice($rng->shuffle(range(1, 40)), 0, 10);
            $hits = count(array_intersect($picks, $drawn));
            $mult = keno_table(count($picks), $risk)[$hits]; $d = ['drawn' => $drawn, 'hits' => $hits]; break;
        case 'wheel':
            $n = (int)opt($p, 'segments', [10,20,30,40,50], 30);
            $t = wheel_table($n, $risk); $i = $rng->int($n);
            $mult = $t[$i]; $d = ['index' => $i]; break;
        case 'roulette':
            $bets = roulette_bets($p); $n = $rng->int(37);
            $bet = array_sum($bets); $pay = 0;
            foreach ($bets as $k => $a) $pay += $a * roulette_mult((string)$k, $n);
            return [$bet, $pay, ['number' => $n]];
        case 'baccarat':
            $side = opt($p, 'side', ['player','banker','tie'], 'player');
            $draw = fn() => $rng->int(52);
            $val = fn(array $h) => array_sum(array_map(fn($c) => rank_of($c) >= 10 ? 0 : rank_of($c), $h)) % 10;
            $P = [$draw(), $draw()]; $B = [$draw(), $draw()];
            if ($val($P) < 8 && $val($B) < 8) {
                $third = null;
                if ($val($P) <= 5) { $c = $draw(); $P[] = $c; $third = rank_of($c) >= 10 ? 0 : rank_of($c); }
                $b = $val($B);
                $hit = $third === null ? $b <= 5 : ($b <= 2 || ($b === 3 && $third !== 8) || ($b === 4 && $third >= 2 && $third <= 7)
                    || ($b === 5 && $third >= 4 && $third <= 7) || ($b === 6 && ($third === 6 || $third === 7)));
                if ($hit) $B[] = $draw();
            }
            $winner = $val($P) > $val($B) ? 'player' : ($val($P) < $val($B) ? 'banker' : 'tie');
            if ($side === $winner) $mult = ['player' => 2, 'banker' => 1.95, 'tie' => 9][$side];
            elseif ($winner === 'tie') $mult = 1;
            $d = ['player' => $P, 'banker' => $B, 'pv' => $val($P), 'bv' => $val($B), 'winner' => $winner]; break;
        case 'diamonds':
            $gems = []; for ($i = 0; $i < 5; $i++) $gems[] = $rng->int(7);
            $v = array_values(array_count_values($gems)); rsort($v); $v[] = 0;
            $k = match (true) { $v[0] === 5 => 'five', $v[0] === 4 => 'four', $v[0] === 3 && $v[1] === 2 => 'full',
                $v[0] === 3 => 'three', $v[0] === 2 && $v[1] === 2 => 'twopair', $v[0] === 2 => 'pair', default => 'none' };
            $mult = diamonds_table()[$k]; $d = ['gems' => $gems, 'combo' => $k]; break;
        case 'darts':
            $t = darts_table($diff); $ring = $rng->weighted($t['weights']);
            $mult = $t['mults'][$ring]; $d = ['ring' => $ring, 'angle' => $rng->float(), 'depth' => $rng->float()]; break;
        case 'cases':
            $t = cases_table($diff); $i = $rng->weighted($t['weights']);
            $strip = []; for ($k = 0; $k < 40; $k++) $strip[] = $rng->weighted($t['weights']);
            $strip[34] = $i; $mult = $t['mults'][$i]; $d = ['strip' => $strip, 'win' => 34]; break;
        case 'tarot':
            $t = tarot_table($diff); $cards = []; $mult = 1.0;
            for ($k = 0; $k < 3; $k++) { $i = $rng->weighted($t['weights']); $cards[] = $i; $mult *= $t['mults'][$i]; }
            $mult = f2($mult); $d = ['cards' => $cards]; break;
        case 'packs':
            $t = packs_table(); $cards = [];
            for ($k = 0; $k < 5; $k++) { $i = $rng->weighted($t['weights']); $cards[] = $i; $mult += $t['mults'][$i]; }
            $mult = f2($mult); $d = ['cards' => $cards]; break;
        case 'bars':
            $sel = array_values(array_unique(array_map('intval', (array)($p['picks'] ?? []))));
            if (count($sel) < 1 || count($sel) > 5 || min($sel) < 0 || max($sel) > 19) fail('Choisissez 1 à 5 barres');
            $vals = $rng->shuffle(bars_table(opt($p, 'difficulty', ['easy','medium','hard'], 'medium')));
            foreach ($sel as $i) $mult += $vals[$i];
            $mult = f2($mult / count($sel)); $d = ['values' => $vals]; break;
        case 'scarab': case 'grimoire': case 'samurai':
            $t = slot_table($g); $grid = [];
            for ($r = 0; $r < 5; $r++) for ($y = 0; $y < 3; $y++) $grid[$r][$y] = $rng->weighted($t['weights']);
            $wins = [];
            foreach (LINES as $li => $ln) {
                $line = []; for ($r = 0; $r < 5; $r++) $line[] = $grid[$r][$ln[$r]];
                [$m, $len] = line_win($line, $t['pay']);
                if ($m > 0) { $wins[] = ['line' => $li, 'len' => $len, 'mult' => r2($m / 10)]; $mult += $m / 10; }
            }
            $mult = f2($mult); $d = ['grid' => $grid, 'wins' => $wins]; break;
        default: fail('Jeu inconnu');
    }
    return [$bet, (int)floor($bet * $mult + 1e-6), $d];
}

/* ---------- Jeux à plusieurs étapes ---------- */
const PROGRESSIVE = ['mines','tower','chicken','pump','moles','flip','rps','hilo','snakes','blackjack','videopoker','crash'];
const TOWER = ['easy' => [4,3], 'medium' => [3,2], 'hard' => [2,1], 'expert' => [3,1], 'master' => [4,1]];   // [cases, sûres]
const RISK_COUNT = ['easy' => 1, 'medium' => 3, 'hard' => 5, 'expert' => 10];
const SNAKES = ['easy' => [7], 'medium' => [6,7], 'hard' => [6,7,8], 'expert' => [5,6,7,8]];       // sommes de dés perdantes
const CRASH_K = 0.15;

function dice_prob(int $sum): float { return (6 - abs($sum - 7)) / 36; }
function snakes_table(string $d): array {
    $bad = SNAKES[$d]; $surv = 0; $ws = 0;
    for ($s = 2; $s <= 12; $s++) if (!in_array($s, $bad)) { $surv += dice_prob($s); $ws += dice_prob($s) * (1 / dice_prob($s)) ** 0.8; }
    $t = [];
    for ($s = 2; $s <= 12; $s++) $t[$s] = in_array($s, $bad) ? 0 : round(1 + (1 - $surv) / $ws * (1 / dice_prob($s)) ** 0.8, 3);
    return $t;
}
/** Multiplicateur après $k réussites quand $bad pièges sont cachés parmi $n emplacements. */
function survive_mult(int $n, int $bad, int $k): float {
    $p = 1.0; for ($i = 0; $i < $k; $i++) $p *= ($n - $bad - $i) / ($n - $i);
    return f2(RTP / $p);
}

function round_start(string $g, array $p, Rng $rng): array {
    $diff = opt($p, 'difficulty', ['easy','medium','hard','expert','master'], 'medium');
    $rdiff = $diff === 'master' ? 'expert' : $diff;
    $s = ['mult' => 1.0, 'steps' => 0, 'over' => false, 'won' => false];
    switch ($g) {
        case 'mines':
            $m = (int)num($p, 'mines', 1, 24, 3);
            $s += ['mines' => $m, 'bombs' => array_slice($rng->shuffle(range(0, 24)), 0, $m), 'open' => []]; break;
        case 'tower':
            [$cols, $safe] = TOWER[$diff]; $rows = [];
            for ($i = 0; $i < 9; $i++) $rows[] = array_slice($rng->shuffle(range(0, $cols - 1)), 0, $safe);
            $s += ['difficulty' => $diff, 'cols' => $cols, 'safe' => $rows, 'picks' => []]; break;
        case 'chicken': case 'pump':
            $n = $g === 'chicken' ? 20 : 25; $bad = RISK_COUNT[$rdiff];
            $traps = array_slice($rng->shuffle(range(0, $n - 1)), 0, $bad);
            $s += ['difficulty' => $rdiff, 'n' => $n, 'bad' => $bad, 'trap' => min($traps)]; break;
        case 'moles': $s += ['moles' => (int)num($p, 'moles', 1, 6, 4), 'last' => null]; break;
        case 'flip': case 'rps': $s += ['last' => null, 'history' => []]; break;
        case 'hilo': $c = $rng->int(52); $s += ['card' => $c, 'history' => [['c' => $c, 'a' => 'start']]]; break;
        case 'snakes': $s += ['difficulty' => $rdiff, 'pos' => 0, 'dice' => null, 'raw' => RTP]; break;
        case 'blackjack':
            $d = fn() => $rng->int(52);
            $s += ['hands' => [['cards' => [$d(), $d()], 'mult' => 1, 'done' => false]], 'active' => 0, 'dealer' => [$d(), $d()]]; break;
        case 'videopoker':
            $deck = $rng->shuffle(range(0, 51));
            $s += ['cards' => array_slice($deck, 0, 5), 'deck' => array_slice($deck, 5, 5), 'rank' => null]; break;
        case 'crash':
            $auto = (float)($p['auto'] ?? 0);
            $s += ['point' => crash_point($rng), 'auto' => $auto >= 1.01 ? f2($auto) : 0, 'start' => microtime(true)]; break;
        default: fail('Jeu inconnu');
    }
    return $s;
}

function hilo_probs(int $card): array {
    $r = rank_of($card);
    if ($r === 1) return ['hi' => 12/13, 'lo' => 1/13];     // as : plus haut / identique
    if ($r === 13) return ['hi' => 1/13, 'lo' => 12/13];    // roi : identique / plus bas
    return ['hi' => (14 - $r) / 13, 'lo' => $r / 13];       // plus haut ou égal / plus bas ou égal
}
function hilo_wins(int $from, int $to, string $dir): bool {
    $a = rank_of($from); $b = rank_of($to);
    if ($a === 1) return $dir === 'hi' ? $b > 1 : $b === 1;
    if ($a === 13) return $dir === 'lo' ? $b < 13 : $b === 13;
    return $dir === 'hi' ? $b >= $a : $b <= $a;
}
function bj_settle(array &$s, Rng $rng): void {
    $live = array_filter($s['hands'], fn($h) => bj_value($h['cards'])[0] <= 21);
    $natural = count($s['hands']) === 1 && count($s['hands'][0]['cards']) === 2 && bj_value($s['hands'][0]['cards'])[0] === 21;
    $dNat = count($s['dealer']) === 2 && bj_value($s['dealer'])[0] === 21;
    if ($live && !$natural) while (bj_value($s['dealer'])[0] < 17) $s['dealer'][] = $rng->int(52);
    $dv = bj_value($s['dealer'])[0]; $total = 0.0;
    foreach ($s['hands'] as &$h) {
        $v = bj_value($h['cards'])[0];
        if ($v > 21) $res = 0;
        elseif ($natural) $res = $dNat ? 1 : 2.5;
        elseif ($dNat) $res = 0;
        elseif ($dv > 21 || $v > $dv) $res = 2;
        else $res = $v === $dv ? 1 : 0;
        $h['result'] = $res; $h['done'] = true; $total += $res * $h['mult'];
    }
    unset($h);
    $s['over'] = true; $s['mult'] = $total; $s['won'] = $total > 0;
}
function bj_advance(array &$s, Rng $rng): void {
    while ($s['active'] < count($s['hands']) && $s['hands'][$s['active']]['done']) $s['active']++;
    if ($s['active'] >= count($s['hands'])) bj_settle($s, $rng);
}

/**
 * Applique un coup. Renvoie le supplément de mise à débiter (double / séparer au blackjack).
 * $s['mult'] = multiplicateur encaissable ; au blackjack, multiplicateur de la mise initiale.
 */
function round_move(string $g, array &$s, array $mv, Rng $rng): int {
    $a = (string)($mv['op'] ?? '');
    $lose = function () use (&$s) { $s['over'] = true; $s['won'] = false; $s['mult'] = 0; };
    $win = function (float $m, bool $final = false) use (&$s) { $s['steps']++; $s['mult'] = $m; if ($final) { $s['over'] = true; $s['won'] = true; } };
    switch ($g) {
        case 'mines':
            $c = (int)($mv['cell'] ?? -1);
            if ($c < 0 || $c > 24 || in_array($c, $s['open'])) fail('Case invalide');
            $s['open'][] = $c;
            if (in_array($c, $s['bombs'])) { $s['hit'] = $c; $lose(); }
            else $win(survive_mult(25, $s['mines'], count($s['open'])), count($s['open']) === 25 - $s['mines']);
            break;
        case 'tower':
            $row = count($s['picks']); $c = (int)($mv['cell'] ?? -1);
            if ($c < 0 || $c >= $s['cols']) fail('Case invalide');
            $s['picks'][] = $c;
            if (!in_array($c, $s['safe'][$row])) $lose();
            else $win(f2(RTP * ($s['cols'] / count($s['safe'][$row])) ** ($row + 1)), $row === 8);
            break;
        case 'chicken': case 'pump':
            if ($s['steps'] === $s['trap']) { $s['steps']++; $lose(); }
            else $win(survive_mult($s['n'], $s['bad'], $s['steps'] + 1), $s['steps'] + 1 === $s['n'] - $s['bad']);
            break;
        case 'moles':
            $c = (int)($mv['cell'] ?? -1); if ($c < 0 || $c > 6) fail('Trou invalide');
            $up = array_slice($rng->shuffle(range(0, 6)), 0, $s['moles']);
            $s['last'] = ['up' => $up, 'cell' => $c];
            if (!in_array($c, $up)) $lose();
            else $win(f2(RTP * (7 / $s['moles']) ** ($s['steps'] + 1)), $s['steps'] + 1 >= 15);
            break;
        case 'flip':
            if ($a !== 'heads' && $a !== 'tails') fail('Choix invalide');
            $r = $rng->int(2) ? 'heads' : 'tails'; $s['last'] = $r; $s['history'][] = $r;
            if ($r !== $a) $lose(); else $win(f2(RTP * 2 ** ($s['steps'] + 1)), $s['steps'] + 1 >= 20);
            break;
        case 'rps':
            $all = ['rock','paper','scissors']; $i = array_search($a, $all, true); if ($i === false) fail('Choix invalide');
            $h = $rng->int(3); $s['last'] = ['you' => $a, 'house' => $all[$h]];
            $diff = ($i - $h + 3) % 3;   // 1 gagne, 2 perd, 0 égalité
            $s['last']['res'] = ['tie','win','lose'][$diff];
            if ($diff === 2) $lose(); elseif ($diff === 1) $win(f2(RTP * 2 ** ($s['steps'] + 1)), $s['steps'] + 1 >= 20);
            break;
        case 'hilo':
            if (!in_array($a, ['hi','lo','skip'], true)) fail('Choix invalide');
            $n = $rng->int(52); $from = $s['card']; $s['card'] = $n;
            if ($a === 'skip') { if (count($s['history']) > 40) fail('Trop de cartes passées'); $s['history'][] = ['c' => $n, 'a' => 'skip']; break; }
            $s['history'][] = ['c' => $n, 'a' => $a];
            if (!hilo_wins($from, $n, $a)) $lose();
            else { $s['raw'] = ($s['raw'] ?? RTP) / hilo_probs($from)[$a]; $win(f2($s['raw']), $s['raw'] > 100000); }
            break;
        case 'snakes':
            $d = [$rng->int(6) + 1, $rng->int(6) + 1]; $sum = $d[0] + $d[1];
            $s['dice'] = $d; $s['pos'] = $sum; $m = snakes_table($s['difficulty'])[$sum];
            if ($m == 0) $lose(); else { $s['raw'] *= $m; $win(f2($s['raw']), $s['steps'] + 1 >= 12); }
            break;
        case 'blackjack':
            $i = $s['active']; $h = &$s['hands'][$i]; $extra = 0;
            if ($a === 'hit') { $h['cards'][] = $rng->int(52); if (bj_value($h['cards'])[0] >= 21) $h['done'] = true; }
            elseif ($a === 'stand') $h['done'] = true;
            elseif ($a === 'double' && count($h['cards']) === 2) { $h['cards'][] = $rng->int(52); $h['mult'] = 2; $h['done'] = true; $extra = 1; }
            elseif ($a === 'split' && count($s['hands']) === 1 && count($h['cards']) === 2 && min(10, rank_of($h['cards'][0])) === min(10, rank_of($h['cards'][1]))) {
                [$c1, $c2] = $h['cards'];
                $s['hands'] = [['cards' => [$c1, $rng->int(52)], 'mult' => 1, 'done' => false], ['cards' => [$c2, $rng->int(52)], 'mult' => 1, 'done' => false]];
                foreach ($s['hands'] as &$x) if (bj_value($x['cards'])[0] === 21 || rank_of($c1) === 1) $x['done'] = true;
                unset($x); $extra = 1;
            } else fail('Action impossible');
            unset($h);
            bj_advance($s, $rng);
            return $extra * $s['bet'];
        case 'videopoker':
            if ($a !== 'draw') fail('Action impossible');
            $hold = array_map('intval', (array)($mv['hold'] ?? [])); $k = 0;
            for ($i = 0; $i < 5; $i++) if (!in_array($i, $hold, true)) $s['cards'][$i] = $s['deck'][$k++];
            $s['rank'] = poker_rank($s['cards']); $s['mult'] = POKER_PAY[$s['rank']];
            $s['over'] = true; $s['won'] = $s['mult'] > 0; $s['held'] = $hold; break;
        case 'crash':
            if ($a !== 'status' && $a !== 'cashout') fail('Action impossible');
            $now = f2(exp(CRASH_K * (microtime(true) - $s['start'])));
            $s['now'] = $now;
            // le joueur encaisse ce qu'il voyait en appuyant, jamais plus que la valeur réelle ; l'espérance reste la même pour tout multiplicateur annoncé
            $claim = $a === 'cashout' ? (is_numeric($mv['at'] ?? null) ? min($now, max(1.0, f2((float)$mv['at']))) : $now) : 0;
            if ($claim && $claim < $s['point'] && (!$s['auto'] || $claim < $s['auto'])) { $s['mult'] = $claim; $s['over'] = $s['won'] = true; }
            elseif ($s['auto'] && $s['auto'] <= $s['point'] && $now >= $s['auto']) { $s['mult'] = $s['auto']; $s['over'] = $s['won'] = true; }
            elseif ($claim || $now >= $s['point']) $lose();
            break;
    }
    return 0;
}

/** Ce que le navigateur a le droit de voir : jamais les secrets d'une partie en cours. */
function round_view(string $g, array $s): array {
    $v = $s; unset($v['rng'], $v['raw']);
    if (!$s['over']) {
        unset($v['bombs'], $v['safe'], $v['trap'], $v['deck'], $v['point']);
        if ($g === 'blackjack') $v['dealer'] = [$s['dealer'][0]];
    }
    if ($g === 'crash') { $v['elapsed'] = microtime(true) - $s['start']; unset($v['start']); }
    if ($g === 'hilo') $v['probs'] = hilo_probs($s['card']);
    if ($g === 'blackjack') { foreach ($v['hands'] as &$h) $h['value'] = bj_value($h['cards'])[0]; unset($h); $v['dealerValue'] = bj_value($v['dealer'])[0]; }
    return $v;
}

function game_config(): array {
    $c = ['plinko' => [], 'keno' => [], 'wheel' => [], 'darts' => [], 'cases' => [], 'tarot' => [], 'bars' => [], 'slots' => [], 'snakes' => [], 'tower' => TOWER];
    foreach (['low','medium','high'] as $r) {
        for ($n = 8; $n <= 16; $n++) $c['plinko'][$r][$n] = plinko_table($n, $r);
        for ($n = 1; $n <= 10; $n++) $c['keno'][$r][$n] = keno_table($n, $r);
        foreach ([10,20,30,40,50] as $n) $c['wheel'][$r][$n] = wheel_table($n, $r);
    }
    foreach (['easy','medium','hard','expert'] as $d) {
        $c['darts'][$d] = darts_table($d); $c['cases'][$d] = cases_table($d);
        $c['tarot'][$d] = tarot_table($d); $c['snakes'][$d] = snakes_table($d);
    }
    foreach (['easy','medium','hard'] as $d) $c['bars'][$d] = bars_table($d);
    foreach (SLOT_GAMES as $g) $c['slots'][$g] = slot_table($g);
    $c['images'] = [];
    foreach (glob(__DIR__ . '/../assets/img/games/*.{png,jpg,webp}', GLOB_BRACE) ?: [] as $f) $c['images'][pathinfo($f, PATHINFO_FILENAME)] = 'assets/img/games/' . basename($f) . '?v=' . filemtime($f);
    $c['packs'] = packs_table(); $c['diamonds'] = diamonds_table(); $c['poker'] = POKER_PAY; $c['lines'] = LINES;
    return $c;
}
