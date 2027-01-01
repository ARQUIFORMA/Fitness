<?php
declare(strict_types=1);

require __DIR__ . '/fakes.php';

$failed = 0;
$total = 0;
function test(string $name, callable $fn): void
{
    global $failed, $total;
    $total++;
    try {
        $fn();
        echo "ok    $name\n";
    } catch (Throwable $e) {
        $failed++;
        echo "FALLA $name: {$e->getMessage()} ({$e->getFile()}:{$e->getLine()})\n";
    }
}
function eq(mixed $got, mixed $want): void
{
    if ($got !== $want) {
        throw new Exception('esperado ' . var_export($want, true) . ', obtenido ' . var_export($got, true));
    }
}
function throws(callable $fn, string $class): Throwable
{
    try {
        $fn();
    } catch (Throwable $e) {
        if ($e instanceof $class) {
            return $e;
        }
        throw $e;
    }
    throw new Exception("no lanzó $class");
}

const ORIGIN = 'https://fitness.test';
$keys = test_keys();
$certs = fn (bool $refresh) => ['k1' => $keys['cert']];
$tmp = sys_get_temp_dir() . '/fitness-' . bin2hex(random_bytes(4));

/** Un "navegador": su sesión, su IP y la hoja compartida. */
final class Client
{
    public ArraySession $session;
    public App $app;
    private static int $n = 0;
    private string $ip;

    public function __construct(public FakeSheets $fake, public string $dir, callable $certs)
    {
        $this->session = new ArraySession();
        $this->ip = '10.0.0.' . ++self::$n;
        $client = new SheetsClient('sheet', fn () => 't', $fake, fn () => null);
        $this->app = new App(test_config($dir, ORIGIN), new Repo($client, $dir), new IdTokenVerifier($certs, 'test-client'), $this->session, new RateLimit("$dir/rl"));
    }

    public function call(string $method, string $route, ?array $body = null, array $headers = []): Response
    {
        $headers += ['origin' => ORIGIN, 'content-type' => 'application/json', 'x-csrf-token' => (string) $this->session->get('csrf')];
        [$route, $qs] = explode('&', $route, 2) + [1 => ''];
        parse_str($qs, $query);
        return $this->app->handle(new Request($method, $route, $query, $headers, $body === null ? '' : json_encode($body), $this->ip));
    }

    public function login(string $email, string $private, bool $consent = true): Response
    {
        $nonce = $this->call('GET', 'session')->data['nonce'];
        $r = $this->call('POST', 'login', ['credential' => test_token($private, ['email' => $email, 'nonce' => $nonce])]);
        if ($consent && $r->status === 200) {
            $this->call('POST', 'consent', ['accept' => true, 'version' => '2']);
        }
        return $r;
    }
}

function a_set(array $extra = []): array
{
    return $extra + [
        'id' => uuid_from_bytes(random_bytes(16)), 'created_at_utc' => now_iso(), 'updated_at_utc' => now_iso(),
        'session_id' => uuid_from_bytes(random_bytes(16)), 'exercise' => 'Sentadilla', 'set_index' => 1,
        'reps' => 8, 'weight_kg' => 82.5, 'done_at_utc' => now_iso(),
    ];
}
function sync_one(Client $c, array $data, string $table = 'sets'): array
{
    $r = $c->call('POST', 'sync', ['records' => [['table' => $table, 'data' => $data]]]);
    eq($r->status, 200);
    return $r->data['results'][0];
}

test('ID token: válido y todos los rechazos', function () use ($keys, $certs) {
    $v = new IdTokenVerifier($certs, 'test-client');
    eq($v->verify(test_token($keys['private']), 'n')['email'], 'javi@example.com');
    $bad = [
        test_token($keys['private'], ['aud' => 'otra-app']),
        test_token($keys['private'], ['exp' => time() - 100]),
        test_token($keys['private'], ['iss' => 'https://evil.example']),
        test_token($keys['private'], ['email_verified' => false]),
        test_token($keys['private'], ['nonce' => 'otro']),
        test_token($keys['private'], [], ['alg' => 'none']),
        test_token($keys['private'], [], ['kid' => 'desconocida']),
        test_token(test_keys()['private']),
        'no.es.jwt',
    ];
    foreach ($bad as $token) {
        eq(throws(fn () => $v->verify($token, 'n'), HttpError::class)->status, 401);
    }
});

test('Validación: rangos, erratas, campos desconocidos y formatos', function () {
    eq(Schema::validate('sets', a_set())['weight_kg'], 82.5);
    foreach ([['weight_kg' => 870], ['weight_kg' => '80'], ['reps' => -1], ['id' => 'x'], ['user_id' => 'otro'], ['exercise' => str_repeat('a', 81)], ['done_at_utc' => 'ayer']] as $bad) {
        throws(fn () => Schema::validate('sets', a_set($bad)), InvalidArgumentException::class);
    }
    throws(fn () => Schema::validate('body', ['id' => uuid_from_bytes(random_bytes(16)), 'created_at_utc' => now_iso(), 'updated_at_utc' => now_iso(), 'date' => '2026-02-30', 'weight_kg' => 87]), InvalidArgumentException::class);
});

test('Inyección de fórmulas: se escapa en la hoja y se recupera intacto', function () use ($keys, $certs, $tmp) {
    foreach (['=HYPERLINK("x")', '+1', '-2', '@SUM', "\tcmd", "'=ya"] as $s) {
        eq(Schema::escapeCell($s)[0], "'");
        eq(Schema::unescapeCell(Schema::escapeCell($s)), $s);
    }
    eq(Schema::escapeCell(-5), -5);
    $c = new Client(new FakeSheets(), "$tmp/a", $certs);
    $c->login('javi@example.com', $keys['private']);
    sync_one($c, a_set(['exercise' => '=IMPORTXML("http://evil")']));
    $col = array_search('exercise', Schema::columns('sets'));
    eq($c->fake->tabs['Strength_Sets']['rows'][1][$col], '\'=IMPORTXML("http://evil")');
    eq($c->call('GET', 'pull')->data['records']['sets'][0]['exercise'], '=IMPORTXML("http://evil")');
});

test('Sync idempotente: reintentar no duplica; lo antiguo no pisa lo nuevo', function () use ($keys, $certs, $tmp) {
    $c = new Client(new FakeSheets(), "$tmp/b", $certs);
    $c->login('javi@example.com', $keys['private']);
    $set = a_set(['updated_at_utc' => '2026-01-02T10:00:00.000Z']);
    eq(sync_one($c, $set)['status'], 'ok');
    eq(sync_one($c, $set)['status'], 'ok');
    eq(count($c->fake->tabs['Strength_Sets']['rows']), 2);
    $old = sync_one($c, ['updated_at_utc' => '2026-01-01T10:00:00.000Z', 'reps' => 1] + $set);
    eq([$old['status'], $old['data']['reps']], ['stale', 8]);
    eq(sync_one($c, ['updated_at_utc' => '2026-01-03T10:00:00.000Z', 'deleted' => 1] + $set)['status'], 'ok');
    eq($c->call('GET', 'export')->data['sets'], []);
});

test('Aislamiento: otro usuario no puede leer ni sobrescribir (IDOR)', function () use ($keys, $certs, $tmp) {
    $fake = new FakeSheets();
    $javi = new Client($fake, "$tmp/c", $certs);
    $amigo = new Client($fake, "$tmp/c", $certs);
    $javi->login('javi@example.com', $keys['private']);
    $amigo->login('amigo@example.com', $keys['private']);
    $set = a_set();
    sync_one($javi, $set);
    eq($amigo->call('GET', 'pull')->data['records']['sets'], []);
    eq(sync_one($amigo, ['reps' => 1, 'updated_at_utc' => now_iso(microtime(true) + 60)] + $set)['status'], 'forbidden');
    eq(sync_one($amigo, ['deleted' => 1, 'updated_at_utc' => now_iso(microtime(true) + 60)] + $set)['status'], 'forbidden');
    eq($javi->call('GET', 'pull')->data['records']['sets'][0]['reps'], 8);
});

test('Accesos: sin sesión, origen ajeno, sin CSRF, no invitado, sin consentimiento, revocado', function () use ($keys, $certs, $tmp) {
    $fake = new FakeSheets();
    $c = new Client($fake, "$tmp/d", $certs);
    eq($c->call('GET', 'pull')->status, 401);
    eq($c->login('intruso@example.com', $keys['private'])->status, 403);
    eq($c->call('GET', 'pull')->status, 401);
    $c->login('javi@example.com', $keys['private'], false);
    eq($c->call('POST', 'sync', ['records' => []])->status, 403);
    eq($c->call('GET', 'pull')->status, 403);
    eq($c->call('POST', 'consent', ['accept' => true, 'version' => '2'], ['origin' => 'https://evil.example'])->status, 403);
    eq($c->call('POST', 'consent', ['accept' => true, 'version' => '2'], ['x-csrf-token' => ''])->status, 403);
    eq($c->call('POST', 'consent', ['accept' => true, 'version' => '2'], ['content-type' => 'text/plain'])->status, 415);
    eq($c->call('POST', 'consent', ['accept' => true, 'version' => '2'])->status, 200);
    eq($c->call('GET', 'pull')->status, 200);
    $c->session->data['user']['email'] = 'quitado@example.com';
    eq($c->call('GET', 'pull')->status, 401);
});

test('Límites: petición enorme, lote enorme, fuerza bruta de login y ráfagas', function () use ($keys, $certs, $tmp) {
    $c = new Client(new FakeSheets(), "$tmp/e", $certs);
    $c->login('javi@example.com', $keys['private']);
    eq($c->call('POST', 'sync', ['records' => [], 'x' => str_repeat('a', 300000)])->status, 413);
    eq($c->call('POST', 'sync', ['records' => array_fill(0, 101, [])])->status, 400);
    $codes = [];
    for ($i = 0; $i < 12; $i++) {
        $codes[] = $c->call('POST', 'login', ['credential' => 'x'])->status;
    }
    eq(end($codes), 429);
    for ($i = 0; $i < 130; $i++) {
        $last = $c->call('GET', 'session');
    }
    eq($last->status, 429);
    eq((int) $last->headers['Retry-After'] > 0, true);
});

test('Cuota de Sheets: 429 se reintenta; si persiste, 503 sin duplicados', function () use ($keys, $certs, $tmp) {
    $c = new Client(new FakeSheets(), "$tmp/f", $certs);
    $c->login('javi@example.com', $keys['private']);
    $set = a_set();
    $c->fake->failures = [429, 429];
    eq(sync_one($c, $set)['status'], 'ok');
    $c->fake->failures = [429, 429, 429, 429];
    $r = $c->call('POST', 'sync', ['records' => [['table' => 'sets', 'data' => $set]]]);
    eq([$r->status, $r->headers['Retry-After']], [503, '20']);
    eq(sync_one($c, $set)['status'], 'ok');
    eq(count($c->fake->tabs['Strength_Sets']['rows']), 2);
});

test('Un 500 en escritura no se repite a ciegas; en lectura sí', function () {
    $fake = new FakeSheets();
    $client = new SheetsClient('sheet', fn () => 't', $fake, fn () => null);
    $fake->tabs = ['T' => ['id' => 1, 'rows' => []]];
    $fake->failures = [500];
    throws(fn () => $client->append('T', [['a']]), UpstreamException::class);
    eq(count($fake->log), 1);
    $fake->failures = [500];
    $client->read(['T']);
    eq(count($fake->log), 3);
});

test('Exportar solo lo propio y borrar cuenta sin tocar a otros', function () use ($keys, $certs, $tmp) {
    $fake = new FakeSheets();
    $javi = new Client($fake, "$tmp/g", $certs);
    $amigo = new Client($fake, "$tmp/g", $certs);
    $javi->login('javi@example.com', $keys['private']);
    $amigo->login('amigo@example.com', $keys['private']);
    sync_one($javi, a_set());
    sync_one($amigo, a_set(['exercise' => 'Press']));
    sync_one($javi, a_set());
    $export = $javi->call('GET', 'export')->data;
    eq([count($export['sets']), $export['profile']['email']], [2, 'javi@example.com']);
    eq(str_contains(json_encode($export), 'amigo'), false);
    eq($javi->call('POST', 'delete_account', ['confirm' => 'si'])->status, 400);
    eq($javi->call('POST', 'delete_account', ['confirm' => 'BORRAR'])->status, 200);
    eq(count($fake->tabs['Strength_Sets']['rows']), 2);
    eq(count($fake->tabs['Users_Meta']['rows']), 2);
    eq(str_contains(json_encode($fake->tabs), 'javi@'), false);
    eq($amigo->call('GET', 'export')->data['sets'][0]['exercise'], 'Press');
    eq($javi->call('GET', 'pull')->status, 401);
});

test('Actividades, rutinas y comida: se guardan, se recuperan y se validan', function () use ($keys, $certs, $tmp) {
    $c = new Client(new FakeSheets(), "$tmp/i", $certs);
    $c->login('javi@example.com', $keys['private']);
    $base = fn () => ['id' => uuid_from_bytes(random_bytes(16)), 'created_at_utc' => now_iso(), 'updated_at_utc' => now_iso()];
    $run = $base() + ['type' => 'run', 'started_at_utc' => now_iso(), 'duration_s' => 1500, 'distance_m' => 5000, 'splits' => '300,298', 'track' => '-33.10000,-70.20000', 'via' => 'gps'];
    $routine = $base() + ['name' => 'Pierna', 'items' => '[["Sentadilla",4,8]]'];
    $food = $base() + ['date' => '2027-01-01', 'meal' => 'comida', 'name' => 'Arroz', 'grams' => 150, 'kcal' => 195, 'protein_g' => 4.1];
    foreach (['runs' => $run, 'routines' => $routine, 'foods' => $food] as $table => $row) {
        eq(sync_one($c, $row, $table)['status'], 'ok');
    }
    $got = $c->call('GET', 'pull')->data['records'];
    eq([$got['runs'][0]['track'], $got['runs'][0]['distance_m'], $got['routines'][0]['items'], $got['foods'][0]['kcal']], ['-33.10000,-70.20000', 5000, '[["Sentadilla",4,8]]', 195]);
    eq(sync_one($c, ['meal' => 'brunch'] + $food, 'foods')['status'], 'rejected');
    eq(sync_one($c, ['hr_avg' => 500] + $run, 'runs')['status'], 'rejected');
    eq(sync_one($c, ['track' => str_repeat('1', 2501)] + $run, 'runs')['status'], 'rejected');
    eq(sync_one($c, ['id' => uuid_from_bytes(random_bytes(16)), 'kind' => 'home'] + $base() + ['started_at_utc' => now_iso()], 'sessions')['status'], 'ok');
});

test('Perfil ampliado: se guarda, se borra un plan y se rechazan valores raros', function () use ($keys, $certs, $tmp) {
    $c = new Client(new FakeSheets(), "$tmp/j", $certs);
    $c->login('javi@example.com', $keys['private']);
    $r = $c->call('POST', 'profile', ['sex' => 'h', 'birth_year' => 2001, 'height_cm' => 178, 'activity' => 'moderado', 'hyrox_date' => '2027-05-01', 'hyrox_goal_s' => 5400]);
    eq([$r->status, $r->data['user']['profile']['height_cm'], $r->data['user']['profile']['hyrox_goal_s']], [200, 178, 5400]);
    $r = $c->call('POST', 'profile', ['hyrox_date' => '', 'hyrox_goal_s' => '']);
    eq([$r->status, $r->data['user']['profile']['hyrox_date'] ?? '', $r->data['user']['profile']['sex']], [200, '', 'h']);
    eq($c->call('POST', 'profile', ['height_cm' => 1.78])->status, 400);
    eq($c->call('POST', 'profile', ['run_distance' => '100k'])->status, 400);
});

test('Hoja de la versión anterior: amplía columnas sin perder datos', function () use ($keys, $certs, $tmp) {
    $fake = new FakeSheets();
    $old = array_slice(Schema::columns('users'), 0, -17); // cabeceras de la versión 1
    eq(end($old), 'unit');
    $id = uuid_from_bytes(hash('sha256', 'google:sub-javi@example.com', true));
    $row = array_fill(0, count($old), '');
    [$row[0], $row[1], $row[9], $row[10], $row[array_search('goal', $old)]] = [$id, $id, 'javi@example.com', 'Javi', 'hyrox'];
    $fake->tabs = ['Users_Meta' => ['id' => 7, 'rows' => [$old, $row], 'cols' => 26]];
    $c = new Client($fake, "$tmp/k", $certs);
    $c->login('javi@example.com', $keys['private']);
    $r = $c->call('POST', 'profile', ['run_ref_s' => 1650]);
    eq([$r->status, $r->data['user']['profile']['goal'], $r->data['user']['profile']['run_ref_s']], [200, 'hyrox', 1650]);
    eq($fake->tabs['Users_Meta']['rows'][0], Schema::columns('users'));
    eq(count($fake->tabs['Users_Meta']['rows']), 2);
    eq($fake->tabs['Users_Meta']['cols'] >= count(Schema::columns('users')), true);

    $bad = new FakeSheets();
    $bad->tabs = ['Users_Meta' => ['id' => 1, 'rows' => [['id', 'otra']], 'cols' => 26]];
    $client = new SheetsClient('sheet', fn () => 't', $bad, fn () => null);
    mkdir("$tmp/l/cache", 0700, true);
    throws(fn () => (new Repo($client, "$tmp/l"))->ensure(), RuntimeException::class);
});

test('Marcas, objetivos y series saltadas: se validan, se guardan y amplían la hoja anterior', function () use ($keys, $certs, $tmp) {
    $fake = new FakeSheets();
    $old = array_slice(Schema::columns('sets'), 0, -5); // cabeceras de la versión 2
    eq(end($old), 'done_at_utc');
    $fake->tabs = ['Strength_Sets' => ['id' => 3, 'rows' => [$old], 'cols' => 26]];
    $c = new Client($fake, "$tmp/m", $certs);
    $c->login('javi@example.com', $keys['private']);
    $skipped = a_set(['reps' => 0, 'weight_kg' => 0, 'status' => 'skipped', 'reason' => 'molestia', 'plan_reps' => 8, 'plan_kg' => 80, 'warmup' => 0]);
    eq(sync_one($c, $skipped)['status'], 'ok');
    eq($fake->tabs['Strength_Sets']['rows'][0], Schema::columns('sets'));
    eq(sync_one($c, a_set(['reason' => 'pereza']))['status'], 'rejected');
    eq(sync_one($c, a_set(['status' => 'casi']))['status'], 'rejected');
    $base = fn () => ['id' => uuid_from_bytes(random_bytes(16)), 'created_at_utc' => now_iso(), 'updated_at_utc' => now_iso()];
    $goal = $base() + ['exercise' => 'Nadar crol', 'metric' => 'time', 'role' => 'goal', 'date' => '2027-01-01', 'due' => '2027-04-01', 'days' => 3, 'meters' => 100, 'seconds' => 80.5];
    eq(sync_one($c, $goal, 'marks')['status'], 'ok');
    eq(sync_one($c, ['metric' => 'altura'] + $goal, 'marks')['status'], 'rejected');
    $got = $c->call('GET', 'pull')->data['records'];
    eq([$got['marks'][0]['seconds'], $got['marks'][0]['days'], $got['sets'][0]['reason'], $got['sets'][0]['plan_kg']], [80.5, 3, 'molestia', 80]);
    eq(count($c->call('GET', 'export')->data['marks']), 1);
});

test('Versión 4: calendario, limitaciones y registros de estado', function () use ($keys, $certs, $tmp) {
    $fake = new FakeSheets();
    $old = array_slice(Schema::columns('foods'), 0, -1); // cabeceras de la versión 3
    eq(end($old), 'fat_g');
    $fake->tabs = ['Nutrition_Logs' => ['id' => 5, 'rows' => [$old], 'cols' => 26]];
    $c = new Client($fake, "$tmp/n", $certs);
    $c->login('javi@example.com', $keys['private']);
    $r = $c->call('POST', 'profile', ['weekdays' => '0,2,4', 'limits' => 'rodilla_d:lca', 'food_view' => 'sencillo']);
    eq([$r->status, $r->data['user']['profile']['weekdays'], $r->data['user']['profile']['limits']], [200, '0,2,4', 'rodilla_d:lca']);
    eq($c->call('POST', 'profile', ['food_view' => 'otro'])->status, 400);
    $base = fn () => ['id' => uuid_from_bytes(random_bytes(16)), 'created_at_utc' => now_iso(), 'updated_at_utc' => now_iso()];
    $check = $base() + ['date' => '2027-01-01', 'pain' => 3, 'area' => 'rodilla_d', 'sleep' => 2];
    eq(sync_one($c, $check, 'checks')['status'], 'ok');
    eq(sync_one($c, ['pain' => 11] + $check, 'checks')['status'], 'rejected');
    eq(sync_one($c, $base() + ['date' => '2027-01-01', 'meal' => 'cena', 'name' => 'Ensalada', 'kcal' => 200, 'veg_g' => 160], 'foods')['status'], 'ok');
    eq($fake->tabs['Nutrition_Logs']['rows'][0], Schema::columns('foods'));
    $got = $c->call('GET', 'pull')->data['records'];
    eq([$got['checks'][0]['pain'], $got['foods'][0]['veg_g']], [3, 160]);
    eq(count($c->call('GET', 'export')->data['checks']), 1);
});

test('Configuración: se rechaza dentro de public_html', function () use ($tmp) {
    mkdir("$tmp/h/public_html/fitness-private", 0700, true);
    file_put_contents("$tmp/h/public_html/fitness-private/config.php", '<?php return [];');
    throws(fn () => find_config("$tmp/h/public_html/app/api"), RuntimeException::class);
});

exec('rm -rf ' . escapeshellarg($tmp));
echo "\n" . ($total - $failed) . "/$total pruebas correctas\n";
exit($failed ? 1 : 0);
