<?php
declare(strict_types=1);

/** Cliente mínimo de la API v4 de Google Sheets, con reintentos ante cuotas. */
final class SheetsClient
{
    private $token;
    private $sleep;

    /**
     * @param callable():string $token
     * @param null|callable(float):void $sleep
     */
    public function __construct(private string $id, callable $token, private Transport $http, ?callable $sleep = null)
    {
        $this->token = $token;
        $this->sleep = $sleep ?? static fn (float $s) => usleep((int) ($s * 1e6));
    }

    public function id(): string { return $this->id; }

    private function call(string $method, string $path, ?array $body = null): array
    {
        for ($attempt = 0; ; $attempt++) {
            [$status, $headers, $out] = $this->http->request(
                $method,
                "https://sheets.googleapis.com/v4/spreadsheets/{$this->id}$path",
                ['Authorization: Bearer ' . ($this->token)(), 'Content-Type: application/json'],
                $body === null ? null : json_encode($body, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            );
            if ($status < 300) {
                return json_decode($out, true) ?: [];
            }
            // 429: rechazada sin aplicar, siempre se puede repetir. 5xx: solo lecturas
            // (repetir una escritura podría duplicar filas; el cliente reintenta por id).
            $retry = $status === 429 || ($method === 'GET' && $status >= 500);
            if (!$retry || $attempt >= 3) {
                throw new UpstreamException("Sheets $status");
            }
            $wait = min(4.0, (float) ($headers['retry-after'] ?? 0.5 * 2 ** $attempt));
            ($this->sleep)($wait + random_int(0, 250) / 1000);
        }
    }

    /** @return array<string,int> título => sheetId */
    public function tabs(): array
    {
        $out = [];
        foreach ($this->call('GET', '?fields=sheets.properties(sheetId,title)')['sheets'] ?? [] as $s) {
            $out[$s['properties']['title']] = $s['properties']['sheetId'] ?? 0; // la API omite el 0
        }
        return $out;
    }

    public function batchUpdate(array $requests): void
    {
        $this->call('POST', ':batchUpdate', ['requests' => $requests]);
    }

    /** Lee varias pestañas o rangos en una sola petición (ahorra cuota). */
    public function read(array $ranges): array
    {
        $q = implode('&', array_map(static fn ($r) => 'ranges=' . rawurlencode($r), $ranges));
        $res = $this->call('GET', "/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&$q");
        $out = [];
        foreach ($ranges as $i => $r) {
            $out[$r] = $res['valueRanges'][$i]['values'] ?? [];
        }
        return $out;
    }

    public function append(string $tab, array $rows): void
    {
        $this->call('POST', '/values/' . rawurlencode($tab) . ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', ['values' => $rows]);
    }

    /** @param array<string,array> $rows rango de inicio => fila */
    public function update(array $rows): void
    {
        $data = [];
        foreach ($rows as $range => $row) {
            $data[] = ['range' => $range, 'values' => [$row]];
        }
        $this->call('POST', '/values:batchUpdate', ['valueInputOption' => 'RAW', 'data' => $data]);
    }
}
