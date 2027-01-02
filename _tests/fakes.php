<?php
declare(strict_types=1);

require_once __DIR__ . '/../_server/bootstrap.php';

/** Imita los métodos de la API de Sheets que usamos (incluido el recorte de celdas vacías). */
final class FakeSheets implements Transport
{
    public array $tabs = [];
    public array $failures = [];
    public array $log = [];

    public function __construct(private ?string $file = null)
    {
        if ($file && is_file($file)) {
            ['tabs' => $this->tabs, 'failures' => $this->failures] = json_decode(file_get_contents($file), true);
        }
    }

    public function save(): void
    {
        if ($this->file) {
            file_put_contents($this->file, json_encode(['tabs' => $this->tabs, 'failures' => $this->failures]));
        }
    }

    public function request(string $method, string $url, array $headers = [], ?string $body = null): array
    {
        $path = explode('/spreadsheets/sheet', $url, 2)[1];
        $this->log[] = "$method $path";
        if ($this->failures) {
            $status = array_shift($this->failures);
            $this->save();
            return [$status, [], '{}'];
        }
        $in = $body === null ? [] : json_decode($body, true);
        $out = [];
        if (str_starts_with($path, '?fields')) {
            foreach ($this->tabs as $title => $t) {
                $out['sheets'][] = ['properties' => ['title' => $title, 'sheetId' => $t['id']]];
            }
        } elseif ($path === ':batchUpdate') {
            foreach ($in['requests'] as $r) {
                if (isset($r['addSheet'])) {
                    $props = $r['addSheet']['properties'];
                    $this->tabs[$props['title']] = ['id' => count($this->tabs) + 1, 'rows' => [], 'cols' => $props['gridProperties']['columnCount'] ?? 26];
                } elseif (isset($r['appendDimension'])) {
                    foreach ($this->tabs as &$t) {
                        if ($t['id'] === $r['appendDimension']['sheetId']) {
                            $t['cols'] += $r['appendDimension']['length'];
                        }
                    }
                    unset($t);
                } else {
                    $range = $r['deleteDimension']['range'];
                    foreach ($this->tabs as &$t) {
                        if ($t['id'] === $range['sheetId']) {
                            array_splice($t['rows'], $range['startIndex'], $range['endIndex'] - $range['startIndex']);
                        }
                    }
                    unset($t);
                }
            }
        } elseif (str_starts_with($path, '/values:batchGet')) {
            preg_match_all('/ranges=([^&]+)/', $path, $m);
            foreach ($m[1] as $range) {
                [$tab, $sub] = explode('!', rawurldecode($range)) + [1 => ''];
                $rows = $this->tabs[$tab]['rows'];
                if ($sub === '1:1') {
                    $rows = array_slice($rows, 0, 1);
                }
                $rows = array_map(static function ($row) {
                    while ($row && end($row) === '') {
                        array_pop($row);
                    }
                    return $row;
                }, $rows);
                $out['valueRanges'][] = $rows ? ['values' => $rows] : [];
            }
        } elseif ($path === '/values:batchUpdate') {
            foreach ($in['data'] as $d) {
                [$tab, $cell] = explode('!', $d['range']);
                if (count($d['values'][0]) > $this->tabs[$tab]['cols']) {
                    return [400, [], '{}'];
                }
                $this->tabs[$tab]['rows'][(int) substr($cell, 1) - 1] = $d['values'][0];
            }
        } elseif (preg_match('#^/values/([^:]+):append#', $path, $m)) {
            if (count($in['values'][0]) > $this->tabs[$m[1]]['cols']) {
                return [400, [], '{}'];
            }
            array_push($this->tabs[$m[1]]['rows'], ...$in['values']);
        } else {
            return [404, [], '{}'];
        }
        $this->save();
        return [200, [], json_encode($out)];
    }
}

final class ArraySession implements Session
{
    public array $data = [];
    public function get(string $key): mixed { return $this->data[$key] ?? null; }
    public function set(string $key, mixed $value): void { $this->data[$key] = $value; }
    public function regenerate(): void {}
    public function destroy(): void { $this->data = []; }
}

function test_keys(): array
{
    $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
    openssl_pkey_export($key, $private);
    $cert = openssl_csr_sign(openssl_csr_new(['commonName' => 'test'], $key), null, $key, 2);
    openssl_x509_export($cert, $pem);
    return ['private' => $private, 'cert' => $pem];
}

function test_token(string $private, array $claims = [], array $head = []): string
{
    $email = $claims['email'] ?? 'javi@example.com';
    $claims += [
        'iss' => 'https://accounts.google.com', 'aud' => 'test-client', 'exp' => time() + 600, 'iat' => time(),
        'email' => $email, 'email_verified' => true, 'sub' => 'sub-' . $email, 'name' => strstr($email, '@', true), 'nonce' => 'n',
    ];
    $input = b64url(json_encode($head + ['alg' => 'RS256', 'kid' => 'k1'])) . '.' . b64url(json_encode($claims));
    openssl_sign($input, $sig, $private, OPENSSL_ALGO_SHA256);
    return $input . '.' . b64url($sig);
}

function test_config(string $dir, string $origin): array
{
    foreach (['', '/sessions', '/rl', '/cache'] as $sub) {
        if (!is_dir($dir . $sub)) {
            mkdir($dir . $sub, 0700, true);
        }
    }
    return [
        'origin' => $origin, 'google_client_id' => 'test-client', 'spreadsheet_id' => 'sheet',
        'allowed_emails' => ['javi@example.com', 'amigo@example.com', 'ana@example.com', 'luis@example.com'], 'secret' => 'test-secret', 'data_dir' => $dir,
    ];
}
