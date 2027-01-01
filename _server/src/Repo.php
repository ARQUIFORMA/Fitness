<?php
declare(strict_types=1);

/** Persistencia sobre Sheets: upsert idempotente por id, siempre acotado al usuario. */
final class Repo
{
    private bool $locked = false;

    public function __construct(private SheetsClient $sheets, private string $dir) {}

    /** Serializa las escrituras: Sheets no tiene transacciones y todo pasa por este servidor. */
    public function lock(callable $fn): mixed
    {
        if ($this->locked) {
            return $fn();
        }
        $h = fopen($this->dir . '/write.lock', 'c');
        if (!$h || !flock($h, LOCK_EX)) {
            throw new RuntimeException('No se pudo bloquear');
        }
        $this->locked = true;
        try {
            return $fn();
        } finally {
            $this->locked = false;
            flock($h, LOCK_UN);
            fclose($h);
        }
    }

    /** Crea las pestañas que falten y amplía cabeceras de versiones anteriores (una sola vez). */
    public function ensure(): void
    {
        $flag = $this->dir . '/cache/schema-' . md5($this->sheets->id() . Schema::VERSION);
        if (is_file($flag)) {
            return;
        }
        $this->lock(function () use ($flag) {
            $have = $this->sheets->tabs();
            $missing = array_values(array_diff(Schema::TABS, array_keys($have)));
            if ($missing) {
                $tables = array_flip(Schema::TABS);
                $this->sheets->batchUpdate(array_map(static fn ($t) => ['addSheet' => ['properties' => [
                    'title' => $t,
                    'gridProperties' => ['rowCount' => 1000, 'columnCount' => max(26, count(Schema::columns($tables[$t])))],
                ]]], $missing));
            }
            $headers = $this->sheets->read(array_map(static fn ($t) => "$t!1:1", array_values(Schema::TABS)));
            foreach (Schema::TABS as $table => $tab) {
                $cols = Schema::columns($table);
                $found = $headers["$tab!1:1"][0] ?? null;
                if ($found === $cols) {
                    continue;
                }
                if ($found !== null) {
                    // Solo se amplía: las columnas que ya había tienen que ser las mismas y en el mismo orden.
                    if ($found !== array_slice($cols, 0, count($found))) {
                        throw new RuntimeException("Cabeceras inesperadas en $tab");
                    }
                    $this->sheets->batchUpdate([['appendDimension' => ['sheetId' => $have[$tab], 'dimension' => 'COLUMNS', 'length' => count($cols) - count($found)]]]);
                }
                $this->sheets->update(["$tab!A1" => $cols]);
            }
            touch($flag);
        });
    }

    private function parse(string $table, array $values): array
    {
        $cols = Schema::columns($table);
        $out = [];
        foreach (array_slice($values, 1) as $i => $row) {
            $data = [];
            foreach ($cols as $c => $name) {
                $data[$name] = Schema::unescapeCell($row[$c] ?? '');
            }
            if ($data['id'] === '') {
                continue;
            }
            // Si un reintento duplicó una fila, gana la más reciente.
            $prev = $out[$data['id']]['data'] ?? null;
            if (!$prev || strcmp((string) $prev['updated_at_utc'], (string) $data['updated_at_utc']) <= 0) {
                $out[$data['id']] = ['row' => $i + 2, 'data' => $data];
            }
        }
        return $out;
    }

    /** @return array<string,array{row:int,data:array}> */
    public function index(string $table): array
    {
        $tab = Schema::TABS[$table];
        return $this->parse($table, $this->sheets->read([$tab])[$tab]);
    }

    /** Filas del usuario en varias tablas con una sola lectura. */
    public function forUser(array $tables, string $userId, string $since = ''): array
    {
        $values = $this->sheets->read(array_map(static fn ($t) => Schema::TABS[$t], $tables));
        $out = [];
        foreach ($tables as $table) {
            $out[$table] = [];
            foreach ($this->parse($table, $values[Schema::TABS[$table]]) as $r) {
                if ($r['data']['user_id'] === $userId && strcmp((string) $r['data']['synced_at_utc'], $since) >= 0) {
                    $out[$table][] = $r['data'];
                }
            }
        }
        return $out;
    }

    private function line(string $table, array $data): array
    {
        return array_map(static fn ($c) => Schema::escapeCell($data[$c] ?? ''), Schema::columns($table));
    }

    /** @return array<string,array{status:string,data?:array}> */
    public function upsert(string $table, string $userId, array $rows): array
    {
        return $this->lock(function () use ($table, $userId, $rows) {
            $index = $this->index($table);
            $updates = $appends = $results = [];
            $now = now_iso();
            foreach ($rows as $row) {
                $id = $row['id'];
                $prev = $index[$id]['data'] ?? null;
                if ($prev && $prev['user_id'] !== $userId) {
                    $results[$id] = ['status' => 'forbidden'];
                    continue;
                }
                if ($prev && strcmp((string) $prev['updated_at_utc'], $row['updated_at_utc']) > 0) {
                    $results[$id] = ['status' => 'stale', 'data' => $prev];
                    continue;
                }
                $full = ['user_id' => $userId, 'synced_at_utc' => $now, 'source' => 'pwa', 'external_id' => '', 'schema_version' => Schema::VERSION] + $row;
                if (isset($index[$id]['row'])) {
                    $updates[Schema::TABS[$table] . '!A' . $index[$id]['row']] = $this->line($table, $full);
                    $index[$id]['data'] = $full;
                } else {
                    $appends[$id] = $this->line($table, $full);
                    $index[$id] = ['data' => $full];
                }
                $results[$id] = ['status' => 'ok'];
            }
            if ($updates) {
                $this->sheets->update($updates);
            }
            if ($appends) {
                $this->sheets->append(Schema::TABS[$table], array_values($appends));
            }
            return $results;
        });
    }

    public function audit(string $userId, string $action, string $result, string $ipHash): void
    {
        $now = now_iso();
        $row = [
            'id' => uuid_from_bytes(random_bytes(16)), 'user_id' => $userId, 'created_at_utc' => $now,
            'updated_at_utc' => $now, 'synced_at_utc' => $now, 'source' => 'server', 'schema_version' => Schema::VERSION,
            'deleted' => 0, 'action' => $action, 'result' => $result, 'ip_hash' => $ipHash,
        ];
        try {
            $this->sheets->append(Schema::TABS['audit'], [$this->line('audit', $row)]);
        } catch (UpstreamException $e) {
            error_log('audit: ' . $e->getMessage()); // la auditoría no bloquea al usuario
        }
    }

    /** Borrado físico de las filas del usuario; en auditoría se anonimizan. */
    public function purge(string $userId): void
    {
        $this->lock(function () use ($userId) {
            $ids = $this->sheets->tabs();
            $values = $this->sheets->read(array_values(Schema::TABS));
            $deletes = [];
            foreach (Schema::TABS as $table => $tab) {
                if ($table === 'audit') {
                    continue;
                }
                // De abajo arriba para que los índices sigan siendo válidos.
                for ($i = count($values[$tab]) - 1; $i > 0; $i--) {
                    if (($values[$tab][$i][1] ?? '') === $userId) {
                        $deletes[] = ['deleteDimension' => ['range' => ['sheetId' => $ids[$tab], 'dimension' => 'ROWS', 'startIndex' => $i, 'endIndex' => $i + 1]]];
                    }
                }
            }
            if ($deletes) {
                $this->sheets->batchUpdate($deletes);
            }
            $audit = Schema::TABS['audit'];
            $anon = [];
            $ipCol = array_search('ip_hash', Schema::columns('audit'), true);
            foreach ($values[$audit] as $i => $row) {
                if ($i > 0 && ($row[1] ?? '') === $userId) {
                    $row = array_pad($row, count(Schema::columns('audit')), '');
                    $row[1] = '';
                    $row[$ipCol] = '';
                    $anon["$audit!A" . ($i + 1)] = $row;
                }
            }
            if ($anon) {
                $this->sheets->update($anon);
            }
        });
    }
}
