<?php
declare(strict_types=1);

foreach (['Http', 'Auth', 'Sheets', 'Schema', 'Repo', 'RateLimit', 'App'] as $file) {
    require_once __DIR__ . "/src/$file.php";
}

/** Busca fitness-private/config.php subiendo directorios; nunca dentro de public_html. */
function find_config(string $start): string
{
    for ($dir = $start; $dir !== dirname($dir); $dir = dirname($dir)) {
        $candidate = "$dir/fitness-private/config.php";
        if (is_file($candidate)) {
            if (str_contains((string) realpath($candidate), '/public_html/')) {
                throw new RuntimeException('La configuración no puede estar dentro de public_html');
            }
            return $candidate;
        }
    }
    throw new RuntimeException('Falta fitness-private/config.php');
}

function run_production(): void
{
    $ref = bin2hex(random_bytes(4));
    ini_set('display_errors', '0'); // nunca trazas al cliente
    try {
        $cfg = require find_config(__DIR__);
        foreach (['', '/sessions', '/rl', '/cache'] as $sub) {
            if (!is_dir($cfg['data_dir'] . $sub)) {
                mkdir($cfg['data_dir'] . $sub, 0700, true);
            }
        }
        ini_set('log_errors', '1');
        ini_set('error_log', $cfg['data_dir'] . '/error.log');
        $http = new CurlTransport();
        $account = json_decode((string) file_get_contents($cfg['service_account_file']), true, 16, JSON_THROW_ON_ERROR);
        $token = new ServiceToken($account, $http, $cfg['data_dir'] . '/cache/token.json');
        $repo = new Repo(new SheetsClient($cfg['spreadsheet_id'], [$token, 'get'], $http), $cfg['data_dir']);
        $certs = new GoogleCerts($http, $cfg['data_dir'] . '/cache/certs.json');
        $app = new App(
            $cfg,
            $repo,
            new IdTokenVerifier([$certs, 'get'], $cfg['google_client_id']),
            new PhpSession($cfg['data_dir'] . '/sessions'),
            new RateLimit($cfg['data_dir'] . '/rl'),
        );
        $app->handle(Request::fromGlobals())->send();
    } catch (Throwable $e) {
        error_log("[$ref] $e");
        (new Response(500, ['error' => 'Error del servidor', 'ref' => $ref]))->send();
    }
}
