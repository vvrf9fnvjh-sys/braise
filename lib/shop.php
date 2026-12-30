<?php
declare(strict_types=1);
/* Boutique du pirate : skins de roulette et thèmes du jeu. */

function migrate_shop(): void {
    tx(function () {
        if ((int)db()->query('PRAGMA user_version')->fetchColumn() >= 8) return;
        db()->exec("ALTER TABLE users ADD COLUMN wheel TEXT NOT NULL DEFAULT '';
        ALTER TABLE users ADD COLUMN theme TEXT NOT NULL DEFAULT '';
        PRAGMA user_version=8;");
    });
}

/** Prix en centimes. Couleurs de roulette : deux teintes pour « rouge », « noir » et zéro, puis métal, bois (2), tapis, ornement. */
function shop_catalog(): array {
    $w = [
        'cerise' => ['Cerise', 'commune', 10000, '#e0115f', '#e0115f', '#3a0b1f', '#3a0b1f', '#14a05a', '#14a05a', '#f2c3d3', '#6d1030', '#4a0a20', '#7a1538', 'heart'],
        'lagon' => ['Lagon', 'commune', 10000, '#12a5bd', '#12a5bd', '#0b2f4d', '#0b2f4d', '#e0902a', '#e0902a', '#d5f3f7', '#0d5668', '#083a48', '#0c6476', 'drop'],
        'foret' => ['Forêt', 'peu', 30000, '#4f9e3f', '#4f9e3f', '#17301b', '#17301b', '#c98a1b', '#c98a1b', '#d9c78a', '#4b3a1c', '#2f2411', '#255c33', 'clover'],
        'royal' => ['Violet royal', 'peu', 30000, '#7b4dff', '#7b4dff', '#1a1038', '#1a1038', '#d9a21b', '#d9a21b', '#f0cf7a', '#3d2380', '#271553', '#43268f', 'crown'],
        'couchant' => ['Soleil couchant', 'rare', 100000, '#ff9a3d', '#f0286f', '#6a2f96', '#1f1147', '#ffcf4a', '#e08a12', '#ffd9a0', '#8a2f52', '#4c1a4a', '#7a2c5e', 'star'],
        'aurore' => ['Aurore boréale', 'rare', 100000, '#2fdca0', '#1b7fe0', '#16325c', '#070f24', '#c05cff', '#7a24d6', '#bff5e6', '#123f55', '#0a2236', '#0f4a58', 'moon'],
        'bonbon' => ['Bonbon', 'rare', 100000, '#ff8fd0', '#f0459a', '#8a6cf0', '#4b2fb0', '#4fd6c0', '#1fa08c', '#ffffff', '#ff9ecb', '#d9639f', '#c24d92', 'gem'],
        'lave' => ['Lave', 'epique', 500000, '#ffb02e', '#d81e05', '#3a1208', '#0d0402', '#ffe27a', '#f07a10', '#ff8a2a', '#2b0f08', '#120503', '#5a1408', 'flame'],
        'galaxie' => ['Galaxie', 'epique', 500000, '#c05cff', '#3f2bd0', '#231452', '#05030f', '#35d6ff', '#1177d6', '#b9a6ff', '#1b1140', '#0b0620', '#20135a', 'star'],
        'tresor' => ['Trésor du pirate', 'epique', 500000, '#c8283a', '#6e0d1a', '#2d2016', '#0c0805', '#ffd45c', '#b67c10', '#ffd45c', '#6b3d1c', '#3f2210', '#12464f', 'skull'],
        'or' => ['Or massif', 'legendaire', 2500000, '#f2b61c', '#a86a00', '#3b2a08', '#120c02', '#fff0b0', '#c99a28', '#fff0b8', '#b98512', '#6b4600', '#6b4b08', 'crown'],
        'arcenciel' => ['Arc-en-ciel', 'mythique', 10000000, '#ff4d6d', '#c52bd0', '#2a1540', '#0c0618', '#2fe09a', '#0f9e66', '#ffffff', '#2a2f45', '#141828', '#33245e', 'diamond'],
    ];
    $wheels = [];
    foreach ($w as $k => $v) $wheels[$k] = array_combine(['name', 'rarity', 'price', 'r1', 'r2', 'b1', 'b2', 'g1', 'g2', 'metal', 'w1', 'w2', 'felt', 'mark'], $v);
    $t = [   // accent clair, accent, fonds (3), traits, lueurs (2)
        'glacier' => ['Glacier', 'commune', 10000, '#8fdcff', '#35a7f0', '#0d1622', '#142235', '#1d3149', '#2c4766', '#0f3a5c', '#1a2f6b'],
        'emeraude' => ['Émeraude', 'commune', 10000, '#8df0b8', '#22c277', '#0c1713', '#12241d', '#1b352b', '#28503f', '#0e4a33', '#123f4a'],
        'lavande' => ['Lavande', 'peu', 30000, '#d8c2ff', '#a37bff', '#14111f', '#1f1a30', '#2c2545', '#433868', '#3a2468', '#1c2a6b'],
        'rubis' => ['Rubis', 'peu', 30000, '#ff9db0', '#ff4d6d', '#1a0e13', '#28151d', '#3b1f2b', '#5c3042', '#5c1428', '#3a1450'],
        'cerisier' => ['Cerisier', 'rare', 100000, '#ffd0e2', '#ff7fb0', '#1b1119', '#2a1a27', '#3e2638', '#5f3b55', '#7a2a55', '#4a2470'],
        'tropiques' => ['Tropiques', 'rare', 100000, '#ffe27a', '#ff9d3c', '#07191c', '#0c282c', '#123b40', '#1f5a60', '#a33c2a', '#0a6a72'],
        'corsaire' => ['Corsaire', 'epique', 500000, '#ffe08a', '#e0a526', '#17110b', '#251b11', '#38291a', '#5a4228', '#5c3a12', '#12464f'],
        'neon' => ['Néon', 'epique', 500000, '#7dfff2', '#19d8e8', '#0b0618', '#150c2b', '#221444', '#4b2590', '#7a0f7a', '#0f3aa0'],
        'aurore' => ['Aurore', 'legendaire', 2500000, '#b4ffd9', '#3fe0a8', '#08121c', '#0f1f2e', '#183246', '#295066', '#0f7a66', '#5a24a8'],
        'ornoir' => ['Or noir', 'mythique', 10000000, '#fff0b0', '#f2bd2e', '#070707', '#121110', '#1f1c17', '#5a4718', '#5a4208', '#2e2206'],
    ];
    $themes = [];
    foreach ($t as $k => $v) $themes[$k] = array_combine(['name', 'rarity', 'price', 'acc2', 'acc', 'bg', 'bg2', 'bg3', 'line', 'g1', 'g2'], $v);
    return ['wheels' => $wheels, 'themes' => $themes];
}

function shop_action(string $action): ?array {
    if ($action !== 'shop_buy' && $action !== 'wear') return null;
    $id = (int)me()['id']; $kind = str_in('kind'); $ref = str_in('ref');
    session_write_close();
    if ($kind !== 'wheel' && $kind !== 'theme') fail('Article inconnu');
    $p = shop_catalog()[$kind . 's'][$ref] ?? null;
    return tx(function () use ($action, $id, $kind, $ref, $p) {
        $own = (bool)row('SELECT 1 x FROM items WHERE user_id=? AND kind=? AND ref=?', [$id, $kind, $ref]);
        if ($action === 'shop_buy') {
            if (!$p) fail('Article inconnu');
            if ($own) fail('Vous le possédez déjà');
            debit($id, $p['price']); add_item($id, $kind, $ref, $p['price']);
        } elseif ($ref !== '' && !$own) fail('Vous n’avez pas cet article');
        q("UPDATE users SET $kind=? WHERE id=?", [$ref, $id]);      // un achat est porté tout de suite
        return ['me' => me_payload(user_row($id))];
    });
}
