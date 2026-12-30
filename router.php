<?php
// Pour le serveur intégré : php -S 0.0.0.0:8000 router.php  (bloque la base et le code interne)
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/');
if ($path === '/' || $path === '/index.html') { require __DIR__ . '/index.html'; return true; }
if ($path === '/sw.js') { header('Content-Type: application/javascript'); readfile(__DIR__ . '/sw.js'); return true; }
if ($path === '/manifest.webmanifest') { header('Content-Type: application/manifest+json'); readfile(__DIR__ . '/manifest.webmanifest'); return true; }
if ($path === '/api.php') { require __DIR__ . '/api.php'; return true; }
if (preg_match('#^/(assets/(css|js|img)/([A-Za-z0-9_-]+/)?[A-Za-z0-9_-]+\.(css|js|png|jpg|webp|svg|woff2)|uploads/[a-f0-9]+\.jpg)$#', $path) && is_file(__DIR__ . $path)) return false;
http_response_code(404); echo 'Introuvable'; return true;
