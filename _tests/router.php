<?php
// Servidor de pruebas: ENTRENO_TEST_DIR=/tmp/x php -S localhost:8765 _tests/router.php
// Usa el código real; solo se simulan la API de Sheets y las claves de Google.
declare(strict_types=1);

require __DIR__ . '/fakes.php';

$root = dirname(__DIR__);
$dir = getenv('ENTRENO_TEST_DIR') ?: sys_get_temp_dir() . '/fitness-e2e';
$cfg = test_config($dir, 'http://localhost:8765');
if (!is_file("$dir/keys.json")) {
    file_put_contents("$dir/keys.json", json_encode(test_keys()));
}
$keys = json_decode(file_get_contents("$dir/keys.json"), true);
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$fake = new FakeSheets("$dir/sheet.json");

if ($path === '/__test/token') {
    header('Content-Type: application/json');
    echo json_encode(['token' => test_token($keys['private'], ['email' => $_GET['email'], 'nonce' => $_GET['nonce']])]);
    return true;
}
if ($path === '/__test/fail') {
    $fake->failures = array_fill(0, (int) $_GET['n'], 429);
    $fake->save();
    echo 'ok';
    return true;
}
if ($path === '/api/index.php') {
    $sheets = new SheetsClient('sheet', fn () => 't', $fake, fn () => null);
    $app = new App(
        $cfg,
        new Repo($sheets, $dir),
        new IdTokenVerifier(fn () => ['k1' => $keys['cert']], 'test-client'),
        new PhpSession("$dir/sessions"),
        new RateLimit("$dir/rl"),
    );
    $app->handle(Request::fromGlobals())->send();
    return true;
}
if (preg_match('#^/(_server|_tests)(/|$)#', $path)) {
    http_response_code(403);
    return true;
}
$file = realpath($root . ($path === '/' ? '/index.html' : $path));
if (!$file || !str_starts_with($file, "$root/") || !is_file($file)) {
    http_response_code(404);
    return true;
}
$types = ['html' => 'text/html', 'js' => 'text/javascript', 'css' => 'text/css', 'png' => 'image/png', 'webmanifest' => 'application/manifest+json', 'wasm' => 'application/wasm'];
header('Content-Type: ' . ($types[pathinfo($file, PATHINFO_EXTENSION)] ?? 'text/plain'));
// Misma CSP que en producción, para que las pruebas la ejerciten.
preg_match('/Content-Security-Policy "([^"]+)"/', file_get_contents("$root/.htaccess"), $m);
header("Content-Security-Policy: $m[1]");
readfile($file);
return true;
