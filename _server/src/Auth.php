<?php
declare(strict_types=1);

function b64url(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function b64url_decode(string $s): string
{
    return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true);
}

/** Certificados públicos de Google, cacheados según Cache-Control. */
final class GoogleCerts
{
    public function __construct(private Transport $http, private string $cacheFile) {}

    public function get(bool $refresh = false): array
    {
        if (!$refresh && is_file($this->cacheFile)) {
            $c = json_decode((string) file_get_contents($this->cacheFile), true);
            if ($c && $c['exp'] > time()) {
                return $c['certs'];
            }
        }
        [$status, $headers, $body] = $this->http->request('GET', 'https://www.googleapis.com/oauth2/v1/certs');
        $certs = json_decode($body, true);
        if ($status !== 200 || !is_array($certs)) {
            throw new UpstreamException("certs $status");
        }
        $ttl = preg_match('/max-age=(\d+)/', $headers['cache-control'] ?? '', $m) ? (int) $m[1] : 3600;
        file_put_contents($this->cacheFile, json_encode(['exp' => time() + $ttl, 'certs' => $certs]), LOCK_EX);
        return $certs;
    }
}

/** Verifica el ID token de "Iniciar sesión con Google". No guardamos contraseñas. */
final class IdTokenVerifier
{
    /** @param callable(bool):array $certs */
    public function __construct(private $certs, private string $clientId) {}

    public function verify(string $jwt, string $nonce): array
    {
        $fail = new HttpError(401, 'Inicio de sesión no válido');
        $p = explode('.', $jwt);
        if (count($p) !== 3) {
            throw $fail;
        }
        $head = json_decode(b64url_decode($p[0]), true);
        $c = json_decode(b64url_decode($p[1]), true);
        if (!is_array($head) || !is_array($c) || ($head['alg'] ?? '') !== 'RS256') {
            throw $fail;
        }
        $kid = (string) ($head['kid'] ?? '');
        $pem = ($this->certs)(false)[$kid] ?? ($this->certs)(true)[$kid] ?? null;
        if (!$pem || openssl_verify("$p[0].$p[1]", b64url_decode($p[2]), $pem, OPENSSL_ALGO_SHA256) !== 1) {
            throw $fail;
        }
        $now = time();
        $ok = in_array($c['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true)
            && ($c['aud'] ?? '') === $this->clientId
            && ($c['exp'] ?? 0) > $now - 30
            && ($c['iat'] ?? PHP_INT_MAX) < $now + 300
            && filter_var($c['email_verified'] ?? false, FILTER_VALIDATE_BOOLEAN)
            && is_string($c['sub'] ?? null) && $c['sub'] !== ''
            && is_string($c['email'] ?? null)
            && hash_equals($nonce, (string) ($c['nonce'] ?? ''));
        if (!$ok) {
            throw $fail;
        }
        return $c;
    }
}

/** Token OAuth de la cuenta de servicio con la que el servidor escribe en la hoja. */
final class ServiceToken
{
    public function __construct(private array $account, private Transport $http, private string $cacheFile) {}

    public function get(): string
    {
        if (is_file($this->cacheFile)) {
            $c = json_decode((string) file_get_contents($this->cacheFile), true);
            if ($c && $c['exp'] > time()) {
                return $c['token'];
            }
        }
        $now = time();
        $input = b64url(json_encode(['alg' => 'RS256', 'typ' => 'JWT'])) . '.' . b64url(json_encode([
            'iss' => $this->account['client_email'],
            'scope' => 'https://www.googleapis.com/auth/spreadsheets',
            'aud' => 'https://oauth2.googleapis.com/token',
            'iat' => $now,
            'exp' => $now + 3600,
        ]));
        if (!openssl_sign($input, $signature, $this->account['private_key'], OPENSSL_ALGO_SHA256)) {
            throw new RuntimeException('Clave de cuenta de servicio no válida');
        }
        [$status, , $body] = $this->http->request(
            'POST',
            'https://oauth2.googleapis.com/token',
            ['Content-Type: application/x-www-form-urlencoded'],
            http_build_query(['grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => $input . '.' . b64url($signature)]),
        );
        $t = json_decode($body, true);
        if ($status !== 200 || empty($t['access_token'])) {
            throw new UpstreamException("token $status");
        }
        file_put_contents($this->cacheFile, json_encode(['token' => $t['access_token'], 'exp' => $now + $t['expires_in'] - 120]), LOCK_EX);
        return $t['access_token'];
    }
}
