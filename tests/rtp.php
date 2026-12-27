<?php
// php tests/rtp.php : vérifie le retour au joueur de chaque jeu avec le code réel du serveur.
declare(strict_types=1);
require __DIR__ . '/../lib/core.php';
require __DIR__ . '/../lib/games.php';
$N = (int)($argv[1] ?? 200000);
$rng = new Rng(str_repeat('a', 64), 'test', 1);
function line(string $n, float $v, float $want, float $tol): void {
    static $bad = 0;
    $ok = abs($v - $want) <= $tol;
    printf("%-22s %7.2f %%  (attendu %5.1f)  %s\n", $n, $v * 100, $want * 100, $ok ? 'ok' : 'ECART');
    if (!$ok) $GLOBALS['fail'] = true;
}
echo "-- Tables (exact)\n";
$c = game_config(); $worst = [];
foreach ($c['plinko'] as $r => $by) foreach ($by as $n => $t) { $e = 0; foreach ($t as $k => $m) $e += $m * comb($n, $k) / 2 ** $n; $worst['plinko'][] = $e; }
foreach ($c['keno'] as $r => $by) foreach ($by as $n => $t) { $e = 0; foreach ($t as $h => $m) $e += $m * comb($n, $h) * comb(40 - $n, 10 - $h) / comb(40, 10); $worst['keno'][] = $e; }
foreach ($c['wheel'] as $by) foreach ($by as $t) $worst['wheel'][] = array_sum($t) / count($t);
foreach (['darts', 'cases'] as $g) foreach ($c[$g] as $t) { $e = 0; foreach ($t['mults'] as $i => $m) $e += $m * $t['weights'][$i] / 100; $worst[$g][] = $e; }
foreach ($c['tarot'] as $t) { $e = 0; foreach ($t['mults'] as $i => $m) $e += $m * $t['weights'][$i] / 100; $worst['tarot'][] = $e ** 3; }
foreach ($c['bars'] as $t) $worst['bars'][] = array_sum($t) / 20;
$e = 0; foreach ($c['packs']['mults'] as $i => $m) $e += 5 * $m * $c['packs']['weights'][$i] / 100; $worst['packs'][] = $e;
foreach ($c['snakes'] as $t) { $e = 0; foreach ($t as $s => $m) $e += $m * dice_prob($s); $worst['snakes (par lancer)'][] = $e; }
foreach ($worst as $g => $v) { $want = str_starts_with($g, 'snakes') ? 1.0 : 0.99; line("$g min", min($v), $want, 0.012); line("$g max", max($v), $want, 0.012); }

echo "-- Simulations ($N tirages)\n";
$inst = [['dice', ['target' => 50.5], .99, .012], ['primedice', ['low' => 25, 'high' => 75], .99, .012], ['limbo', ['target' => 2], .99, .012],
    ['diamonds', [], .99, .02], ['baccarat', ['side' => 'player'], .988, .012], ['baccarat', ['side' => 'banker'], .989, .012],
    ['roulette', ['bets' => ['red' => 1]], .973, .012], ['scarab', [], .96, .06], ['grimoire', [], .96, .06], ['samurai', [], .96, .06]];
foreach ($inst as [$g, $p, $want, $tol]) {
    $in = 0; $out = 0;
    for ($i = 0; $i < $N; $i++) { [$b, $pay] = play_instant($g, $p, $rng, 10000); $in += $b; $out += $pay; }
    line($g . (isset($p['side']) ? " {$p['side']}" : ''), $out / $in, $want, $tol);
}
// jeux progressifs : encaisser après 2 réussites
$prog = [['mines', ['mines' => 3]], ['tower', ['difficulty' => 'medium']], ['chicken', ['difficulty' => 'medium']], ['pump', ['difficulty' => 'hard']],
    ['moles', ['moles' => 3]], ['flip', []], ['rps', []], ['snakes', ['difficulty' => 'medium']], ['hilo', []]];
foreach ($prog as [$g, $p]) {
    $out = 0; $M = intdiv($N, 2);
    for ($i = 0; $i < $M; $i++) {
        $s = round_start($g, $p, $rng) + ['bet' => 100];
        for ($k = 0; !$s['over'] && $s['steps'] < 2 && $k < 60; $k++) {
            $mv = match ($g) { 'mines' => ['cell' => count($s['open'])], 'tower', 'moles' => ['cell' => 0], 'flip' => ['op' => 'heads'], 'rps' => ['op' => 'rock'],
                'hilo' => ['op' => hilo_probs($s['card'])['hi'] > .5 ? 'hi' : 'lo'], default => ['op' => 'go'] };
            round_move($g, $s, $mv, $rng);
        }
        $out += $s['mult'];
    }
    line($g, $out / $M, .99, .025);
}
// crash : encaissement automatique à 2x
$out = 0; for ($i = 0; $i < $N; $i++) $out += crash_point($rng) >= 2 ? 2 : 0; line('crash (auto 2x)', $out / $N, .99, .012);
// blackjack : stratégie prudente (rester dès 17, sinon tirer selon le croupier) ; vidéo poker : garder les paires
$out = 0; $in = 0;
for ($i = 0; $i < $N; $i++) {
    $s = round_start('blackjack', [], $rng) + ['bet' => 100];
    if (bj_value($s['hands'][0]['cards'])[0] === 21 || bj_value($s['dealer'])[0] === 21) bj_settle($s, $rng);
    while (!$s['over']) { $v = bj_value($s['hands'][0]['cards'])[0]; $up = min(10, rank_of($s['dealer'][0])); $stand = $v >= 17 || ($v >= 12 && $up >= 2 && $up <= 6);
        round_move('blackjack', $s, ['op' => $stand ? 'stand' : 'hit'], $rng); }
    $out += $s['mult']; $in++;
}
printf("%-22s %7.2f %%  (stratégie simplifiée)\n", 'blackjack', $out / $in * 100);
$out = 0;
for ($i = 0; $i < $N; $i++) {
    $s = round_start('videopoker', [], $rng) + ['bet' => 100];
    $r = array_map('rank_of', $s['cards']); $cnt = array_count_values($r); $hold = [];
    foreach ($r as $k => $x) if ($cnt[$x] > 1 || $x === 1 || $x > 10) $hold[] = $k;
    if (in_array(poker_rank($s['cards']), ['royal','straightflush','full','flush','straight','four'])) $hold = [0,1,2,3,4];
    round_move('videopoker', $s, ['op' => 'draw', 'hold' => $hold], $rng); $out += $s['mult'];
}
printf("%-22s %7.2f %%  (stratégie simplifiée)\n", 'video poker', $out / $N * 100);
exit(empty($GLOBALS['fail']) ? 0 : 1);
