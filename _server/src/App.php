<?php
declare(strict_types=1);

final class App
{
    public const MAX_BODY = 262144;
    public const CONSENT_VERSION = '2';
    private const DATA_TABLES = ['sessions', 'sets', 'splits', 'body', 'runs', 'routines', 'foods', 'marks', 'checks'];
    private const PROFILE = [
        'goal', 'days_week', 'session_min', 'equipment', 'injuries', 'unit',
        'sex', 'birth_year', 'height_cm', 'activity', 'hyrox_date', 'hyrox_goal_s', 'run_distance', 'run_date', 'run_ref_m', 'run_ref_s',
        'weekdays', 'limits', 'screen', 'diet', 'food_view', 'places', 'plan_edits', 'week_days',
    ];

    public function __construct(
        private array $cfg,
        private Repo $repo,
        private IdTokenVerifier $verifier,
        private Session $session,
        private RateLimit $limit,
    ) {}

    public function handle(Request $q): Response
    {
        try {
            return $this->dispatch($q);
        } catch (HttpError $e) {
            return new Response($e->status, ['error' => $e->getMessage()], $e->headers);
        } catch (UpstreamException $e) {
            error_log('upstream: ' . $e->getMessage());
            return new Response(503, ['error' => 'Google no responde; se reintentará'], ['Retry-After' => '20']);
        }
    }

    private function dispatch(Request $q): Response
    {
        $this->limit->check("ip:{$q->ip}", 120, 60);
        if (strlen($q->body) > self::MAX_BODY) {
            throw new HttpError(413, 'Petición demasiado grande');
        }
        $key = "{$q->method} {$q->route}";
        if ($key === 'GET session') {
            return $this->sessionInfo();
        }
        $body = [];
        if ($q->method === 'POST') {
            if (($q->headers['origin'] ?? '') !== $this->cfg['origin']) {
                throw new HttpError(403, 'Origen no permitido');
            }
            if (!str_starts_with($q->headers['content-type'] ?? '', 'application/json')) {
                throw new HttpError(415, 'Se espera JSON');
            }
            $body = json_decode($q->body, true, 16);
            if (!is_array($body)) {
                throw new HttpError(400, 'JSON no válido');
            }
        }
        if ($key === 'POST login') {
            return $this->login($q, $body);
        }

        $user = $this->requireUser();
        if ($q->method === 'POST') {
            $csrf = (string) $this->session->get('csrf');
            if ($csrf === '' || !hash_equals($csrf, $q->headers['x-csrf-token'] ?? '')) {
                throw new HttpError(403, 'Token CSRF no válido');
            }
        }
        $this->limit->check("user:{$user['id']}", 60, 60);

        return match ($key) {
            'POST logout' => $this->logout(),
            'POST consent' => $this->consent($q, $user, $body),
            'GET export' => $this->export($q, $user),
            'POST delete_account' => $this->deleteAccount($user, $body),
            'POST profile' => $this->profile($this->consented($user), $body),
            'GET pull' => $this->pull($q, $this->consented($user)),
            'POST sync' => $this->sync($q, $this->consented($user), $body),
            default => throw new HttpError(404, 'No existe'),
        };
    }

    /** La lista de invitados se revisa en cada petición: quitar un correo revoca el acceso. */
    private function invited(string $email): bool
    {
        return in_array(strtolower($email), array_map('strtolower', $this->cfg['allowed_emails']), true);
    }

    private function requireUser(): array
    {
        $user = $this->session->get('user');
        if (!$user || !$this->invited($user['email'])) {
            throw new HttpError(401, 'Inicia sesión');
        }
        return $user;
    }

    private function consented(array $user): array
    {
        if (($user['consent_version'] ?? '') !== self::CONSENT_VERSION) {
            throw new HttpError(403, 'Falta tu consentimiento');
        }
        return $user;
    }

    private function publicUser(array $user): array
    {
        return [
            'id' => $user['id'], 'name' => $user['name'], 'email' => $user['email'],
            'needsConsent' => ($user['consent_version'] ?? '') !== self::CONSENT_VERSION,
            'profile' => array_intersect_key($user, array_flip(self::PROFILE)),
        ];
    }

    private function sessionUser(array $row): array
    {
        $keys = array_merge(['email', 'name', 'consent_version'], self::PROFILE);
        return ['id' => $row['id']] + array_intersect_key($row, array_flip($keys));
    }

    private function ipHash(Request $q): string
    {
        return substr(hash_hmac('sha256', $q->ip, $this->cfg['secret']), 0, 16);
    }

    private function sessionInfo(): Response
    {
        $user = $this->session->get('user');
        if ($user && $this->invited($user['email'])) {
            return new Response(200, ['user' => $this->publicUser($user), 'csrf' => $this->session->get('csrf')]);
        }
        $nonce = $this->session->get('nonce') ?? bin2hex(random_bytes(16));
        $this->session->set('nonce', $nonce);
        return new Response(200, ['user' => null, 'clientId' => $this->cfg['google_client_id'], 'nonce' => $nonce]);
    }

    private function login(Request $q, array $body): Response
    {
        $this->limit->check("login:{$q->ip}", 10, 300);
        $credential = is_string($body['credential'] ?? null) ? $body['credential'] : '';
        $claims = $this->verifier->verify($credential, (string) ($this->session->get('nonce') ?? '-'));
        $this->repo->ensure();
        if (!$this->invited($claims['email'])) {
            $this->repo->audit('', 'login', 'not_invited', $this->ipHash($q));
            throw new HttpError(403, 'Esta cuenta no está invitada');
        }
        $id = uuid_from_bytes(hash('sha256', 'google:' . $claims['sub'], true));
        $row = $this->repo->lock(function () use ($id, $claims) {
            $row = $this->repo->index('users')[$id]['data'] ?? null;
            if (!$row) {
                $now = now_iso();
                $row = [
                    'id' => $id, 'created_at_utc' => $now, 'updated_at_utc' => $now, 'deleted' => 0,
                    'email' => strtolower($claims['email']), 'name' => mb_substr((string) ($claims['name'] ?? ''), 0, 80),
                ];
                $this->repo->upsert('users', $id, [$row]);
            }
            return $row;
        });
        $user = $this->sessionUser($row + ['name' => '', 'email' => '']);
        $user['email'] = strtolower($claims['email']);
        $this->session->regenerate();
        $this->session->set('user', $user);
        $this->session->set('csrf', bin2hex(random_bytes(32)));
        $this->session->set('nonce', null);
        $this->repo->audit($id, 'login', 'ok', $this->ipHash($q));
        return new Response(200, ['user' => $this->publicUser($user), 'csrf' => $this->session->get('csrf')]);
    }

    private function logout(): Response
    {
        $this->session->destroy();
        return new Response(200, ['ok' => true]);
    }

    private function saveUser(array $user, array $changes): array
    {
        $row = $this->repo->lock(function () use ($user, $changes) {
            $row = $this->repo->index('users')[$user['id']]['data'] ?? throw new HttpError(401, 'Inicia sesión');
            $row = $changes + $row;
            $row['updated_at_utc'] = now_iso();
            $this->repo->upsert('users', $user['id'], [$row]);
            return $row;
        });
        $user = $this->sessionUser($row);
        $this->session->set('user', $user);
        return $user;
    }

    private function consent(Request $q, array $user, array $body): Response
    {
        if (($body['accept'] ?? false) !== true || ($body['version'] ?? '') !== self::CONSENT_VERSION) {
            throw new HttpError(400, 'Consentimiento no válido');
        }
        $user = $this->saveUser($user, ['consent_version' => self::CONSENT_VERSION, 'consent_at' => now_iso()]);
        $this->repo->audit($user['id'], 'consent', self::CONSENT_VERSION, $this->ipHash($q));
        return new Response(200, ['user' => $this->publicUser($user)]);
    }

    private function profile(array $user, array $body): Response
    {
        try {
            $changes = Schema::partial('users', $body, self::PROFILE);
        } catch (InvalidArgumentException $e) {
            throw new HttpError(400, $e->getMessage());
        }
        return new Response(200, ['user' => $this->publicUser($this->saveUser($user, $changes))]);
    }

    /** Solo campos del dominio: nunca user_id ni metadatos internos. */
    private function clientRow(string $table, array $data): array
    {
        $keys = array_merge(['id', 'created_at_utc', 'updated_at_utc', 'deleted'], array_keys(Schema::RULES[$table]));
        return array_filter(array_intersect_key($data, array_flip($keys)), static fn ($v) => $v !== '');
    }

    private function pull(Request $q, array $user): Response
    {
        $since = $q->query['since'] ?? '';
        if (!is_string($since) || ($since !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}T[\d:.]{12}Z$/D', $since))) {
            throw new HttpError(400, 'Parámetro since no válido');
        }
        $serverTime = now_iso(); // antes de leer, para no saltarse escrituras concurrentes
        $this->repo->ensure();
        $records = [];
        foreach ($this->repo->forUser(self::DATA_TABLES, $user['id'], $since) as $table => $rows) {
            $records[$table] = array_map(fn ($r) => $this->clientRow($table, $r), $rows);
        }
        return new Response(200, ['records' => $records, 'serverTime' => $serverTime]);
    }

    private function sync(Request $q, array $user, array $body): Response
    {
        $records = $body['records'] ?? null;
        if (!is_array($records) || !array_is_list($records) || count($records) > 100) {
            throw new HttpError(400, 'Lote no válido (máximo 100)');
        }
        $this->repo->ensure();
        $results = $batch = [];
        $latest = now_iso(microtime(true) + 300);
        foreach ($records as $r) {
            $table = is_array($r) && is_string($r['table'] ?? null) ? $r['table'] : '';
            $data = is_array($r) && is_array($r['data'] ?? null) ? $r['data'] : [];
            $id = is_string($data['id'] ?? null) ? substr($data['id'], 0, 36) : '';
            if (!in_array($table, self::DATA_TABLES, true)) {
                $results[] = ['id' => $id, 'status' => 'rejected', 'error' => 'Tabla no válida'];
                continue;
            }
            try {
                $clean = Schema::validate($table, $data);
                if (strcmp($clean['updated_at_utc'], $latest) > 0) {
                    $clean['updated_at_utc'] = now_iso(); // reloj del móvil adelantado
                }
                $batch[$table][] = $clean;
            } catch (InvalidArgumentException $e) {
                $results[] = ['id' => $id, 'status' => 'rejected', 'error' => $e->getMessage()];
            }
        }
        $forbidden = false;
        foreach ($batch as $table => $rows) {
            foreach ($this->repo->upsert($table, $user['id'], $rows) as $id => $res) {
                $forbidden = $forbidden || $res['status'] === 'forbidden';
                if (isset($res['data'])) {
                    $res['data'] = $this->clientRow($table, $res['data']);
                }
                $results[] = ['id' => $id] + $res;
            }
        }
        if ($forbidden) {
            $this->repo->audit($user['id'], 'sync', 'forbidden', $this->ipHash($q));
        }
        return new Response(200, ['results' => $results, 'serverTime' => now_iso()]);
    }

    private function export(Request $q, array $user): Response
    {
        $this->limit->check("export:{$user['id']}", 5, 300);
        $this->repo->ensure();
        $row = $this->repo->index('users')[$user['id']]['data'] ?? [];
        $data = ['exported_at' => now_iso(), 'profile' => array_intersect_key($row, Schema::RULES['users'] + ['id' => 1, 'created_at_utc' => 1])];
        foreach ($this->repo->forUser(self::DATA_TABLES, $user['id']) as $table => $rows) {
            $data[$table] = array_values(array_filter(
                array_map(fn ($r) => $this->clientRow($table, $r), $rows),
                static fn ($r) => empty($r['deleted']),
            ));
        }
        $this->repo->audit($user['id'], 'export', 'ok', $this->ipHash($q));
        return new Response(200, $data);
    }

    private function deleteAccount(array $user, array $body): Response
    {
        if (($body['confirm'] ?? '') !== 'BORRAR') {
            throw new HttpError(400, 'Escribe BORRAR para confirmar');
        }
        $this->repo->ensure();
        $this->repo->purge($user['id']);
        $this->repo->audit('', 'delete_account', 'ok', '');
        $this->session->destroy();
        return new Response(200, ['deleted' => true]);
    }
}
