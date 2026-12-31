<?php
declare(strict_types=1);

final class HttpError extends RuntimeException
{
    public function __construct(public int $status, string $message, public array $headers = [])
    {
        parent::__construct($message);
    }
}

final class UpstreamException extends RuntimeException {}

final class Request
{
    public function __construct(
        public string $method,
        public string $route,
        public array $query,
        public array $headers,
        public string $body,
        public string $ip,
    ) {}

    public static function fromGlobals(): self
    {
        $headers = [];
        foreach ($_SERVER as $k => $v) {
            if (str_starts_with($k, 'HTTP_')) {
                $headers[strtolower(str_replace('_', '-', substr($k, 5)))] = $v;
            }
        }
        if (isset($_SERVER['CONTENT_TYPE'])) {
            $headers['content-type'] = $_SERVER['CONTENT_TYPE'];
        }
        $body = (string) file_get_contents('php://input', false, null, 0, App::MAX_BODY + 1);
        $route = is_string($_GET['r'] ?? null) ? $_GET['r'] : '';
        return new self($_SERVER['REQUEST_METHOD'], $route, $_GET, $headers, $body, $_SERVER['REMOTE_ADDR'] ?? '0');
    }
}

final class Response
{
    public function __construct(public int $status = 200, public array $data = [], public array $headers = []) {}

    public function send(): void
    {
        http_response_code($this->status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        foreach ($this->headers as $k => $v) {
            header("$k: $v");
        }
        echo json_encode($this->data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    }
}

interface Transport
{
    /** @return array{0:int,1:array<string,string>,2:string} estado, cabeceras, cuerpo */
    public function request(string $method, string $url, array $headers = [], ?string $body = null): array;
}

final class CurlTransport implements Transport
{
    public function request(string $method, string $url, array $headers = [], ?string $body = null): array
    {
        $received = [];
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_HEADERFUNCTION => function ($c, string $line) use (&$received) {
                $p = explode(':', $line, 2);
                if (count($p) === 2) {
                    $received[strtolower(trim($p[0]))] = trim($p[1]);
                }
                return strlen($line);
            },
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        $out = curl_exec($ch);
        if ($out === false) {
            throw new UpstreamException('curl: ' . curl_error($ch));
        }
        return [(int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE), $received, (string) $out];
    }
}

interface Session
{
    public function get(string $key): mixed;
    public function set(string $key, mixed $value): void;
    public function regenerate(): void;
    public function destroy(): void;
}

/** Sesión del lado servidor: la cookie solo lleva un identificador aleatorio. */
final class PhpSession implements Session
{
    private const TTL = 2592000; // 30 días

    public function __construct(string $path)
    {
        ini_set('session.use_strict_mode', '1');
        ini_set('session.gc_maxlifetime', (string) self::TTL);
        ini_set('session.gc_probability', '1');
        ini_set('session.gc_divisor', '100');
        session_save_path($path);
        session_name('__Host-fitness');
        session_set_cookie_params([
            'lifetime' => self::TTL, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict',
        ]);
        session_start();
    }

    public function get(string $key): mixed { return $_SESSION[$key] ?? null; }
    public function set(string $key, mixed $value): void { $_SESSION[$key] = $value; }
    public function regenerate(): void { session_regenerate_id(true); }

    public function destroy(): void
    {
        $_SESSION = [];
        session_destroy();
        setcookie(session_name(), '', ['expires' => 1, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
    }
}

function now_iso(?float $t = null): string
{
    $t ??= microtime(true);
    return gmdate('Y-m-d\TH:i:s', (int) $t) . sprintf('.%03dZ', (int) (($t - (int) $t) * 1000));
}

function uuid_from_bytes(string $bytes): string
{
    $b = substr($bytes, 0, 16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}
