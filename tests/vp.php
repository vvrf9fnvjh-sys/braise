<?php
// php tests/vp.php : vidéo poker avec une stratégie Jacks or Better proche de l'optimale.
declare(strict_types=1);
require __DIR__ . '/../lib/core.php';
require __DIR__ . '/../lib/games.php';
function strategy(array $c): array {
    $idx = range(0, 4); $r = array_map('rank_of', $c); $hi = fn($x) => $x === 1 || $x >= 11;
    $suit = array_map(fn($x) => intdiv($x, 13), $c); $cnt = array_count_values($r);
    $rank = poker_rank($c);
    if (in_array($rank, ['royal','straightflush','four','full'])) return $idx;
    $royal = function (int $n) use ($idx, $r, $suit) { for ($s = 0; $s < 4; $s++) { $h = array_values(array_filter($idx, fn($i) => $suit[$i] === $s && ($r[$i] === 1 || $r[$i] >= 10))); if (count($h) >= $n) return $h; } return null; };
    if ($h = $royal(4)) return $h;
    if (in_array($rank, ['flush','straight','three'])) return $rank === 'three' ? array_values(array_filter($idx, fn($i) => $cnt[$r[$i]] === 3)) : $idx;
    $pairs = array_values(array_filter($idx, fn($i) => $cnt[$r[$i]] === 2));
    if ($rank === 'twopair' || $rank === 'jacks') return $pairs;
    for ($s = 0; $s < 4; $s++) { $h = array_keys($suit, $s); if (count($h) === 4) return $h; }
    if ($h = $royal(3)) return $h;
    if ($pairs) return $pairs;
    for ($lo = 2; $lo <= 10; $lo++) { $h = []; for ($v = $lo; $v < $lo + 4; $v++) foreach ($r as $i => $x) if ($x === $v) { $h[] = $i; break; } if (count($h) === 4) return $h; }
    $h = array_values(array_filter($idx, fn($i) => $hi($r[$i])));
    foreach ($h as $a) foreach ($h as $b) if ($a < $b && $suit[$a] === $suit[$b]) return [$a, $b];
    if (count($h) > 2) { usort($h, fn($a, $b) => ($r[$a] === 1 ? 14 : $r[$a]) <=> ($r[$b] === 1 ? 14 : $r[$b])); return array_slice($h, 0, 2); }
    return $h;
}
$rng = new Rng(str_repeat('b', 64), 'vp', 1); $N = 400000; $out = 0;
for ($i = 0; $i < $N; $i++) { $s = round_start('videopoker', [], $rng) + ['bet' => 100]; round_move('videopoker', $s, ['op' => 'draw', 'hold' => strategy($s['cards'])], $rng); $out += $s['mult']; }
printf("video poker : %.2f %%\n", $out / $N * 100);
