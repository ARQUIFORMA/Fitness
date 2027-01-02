<?php
declare(strict_types=1);

/** Esquema único: define columnas de la hoja y validación de entrada. */
final class Schema
{
    public const VERSION = 5;

    public const COMMON = ['id', 'user_id', 'created_at_utc', 'updated_at_utc', 'synced_at_utc', 'source', 'external_id', 'schema_version', 'deleted'];

    public const TABS = [
        'users' => 'Users_Meta',
        'sessions' => 'Sessions',
        'sets' => 'Strength_Sets',
        'splits' => 'Hyrox_Splits',
        'body' => 'Body_Metrics',
        'runs' => 'Runs',
        'routines' => 'Routines',
        'foods' => 'Nutrition_Logs',
        'marks' => 'Marks',
        'checks' => 'Readiness_Logs',
        'audit' => 'Audit_Log',
    ];

    public const REASONS = ['molestia', 'tiempo', 'peso', 'cansancio', 'material', 'otro'];

    public const SEGMENTS = ['run', 'transition', 'ski', 'sled_push', 'sled_pull', 'bbj', 'row', 'farmers', 'lunges', 'wallballs'];

    // campo => [tipo, mín|máx|opciones, máx, obligatorio]
    public const RULES = [
        'users' => [
            'email' => ['str', 254], 'name' => ['str', 80], 'consent_version' => ['str', 10], 'consent_at' => ['datetime'],
            'goal' => ['enum', ['hyrox', 'recomposicion', 'fuerza', 'resistencia', 'salud', 'atleta']],
            'days_week' => ['int', 1, 7], 'session_min' => ['int', 10, 300],
            'equipment' => ['str', 100], 'injuries' => ['str', 500], 'unit' => ['enum', ['kg', 'lb']],
            // Añadidos en la versión 2. Lo nuevo va siempre al final para ampliar hojas ya creadas.
            'sex' => ['enum', ['h', 'm']], 'birth_year' => ['int', 1920, 2020], 'height_cm' => ['int', 100, 250],
            'activity' => ['enum', ['sedentario', 'ligero', 'moderado', 'alto']],
            'hyrox_date' => ['date'], 'hyrox_goal_s' => ['int', 3000, 20000],
            'run_distance' => ['enum', ['5k', '10k', '21k', '42k']], 'run_date' => ['date'],
            'run_ref_m' => ['int', 500, 50000], 'run_ref_s' => ['int', 150, 30000],
            // Versión 4: días de entreno (0 = lunes), limitaciones, cribado de salud y preferencias de comida.
            'weekdays' => ['str', 20], 'limits' => ['str', 300], 'screen' => ['str', 100],
            'diet' => ['str', 200], 'food_view' => ['enum', ['numeros', 'sencillo']],
            // Versión 5: lugares de entreno y cambios a mano de las sesiones (JSON).
            'places' => ['str', 1500], 'plan_edits' => ['str', 8000], 'week_days' => ['str', 600],
        ],
        'sessions' => [
            'kind' => ['enum', ['gym', 'hyrox', 'home'], null, true], 'title' => ['str', 80],
            'started_at_utc' => ['datetime', null, null, true], 'duration_s' => ['int', 0, 86400],
            'rpe' => ['num', 1, 10], 'notes' => ['str', 500],
        ],
        'sets' => [
            'session_id' => ['uuid', null, null, true], 'exercise' => ['str', 80, null, true],
            'set_index' => ['int', 1, 100, true], 'reps' => ['int', 0, 500, true], 'weight_kg' => ['num', 0, 500, true],
            'rpe' => ['num', 1, 10], 'rir' => ['int', 0, 10], 'rest_s' => ['int', 0, 3600],
            'superset' => ['str', 8], 'setup_note' => ['str', 120], 'done_at_utc' => ['datetime', null, null, true],
            // Versión 3: lo previsto frente a lo hecho.
            'warmup' => ['int', 0, 1], 'status' => ['enum', ['done', 'partial', 'skipped']], 'reason' => ['enum', self::REASONS],
            'plan_reps' => ['int', 0, 500], 'plan_kg' => ['num', 0, 500],
        ],
        'splits' => [
            'session_id' => ['uuid', null, null, true], 'seq' => ['int', 1, 64, true],
            'segment' => ['enum', self::SEGMENTS, null, true], 'duration_ms' => ['int', 0, 7200000, true],
        ],
        'body' => [
            'date' => ['date', null, null, true], 'weight_kg' => ['num', 30, 300, true], 'fat_pct' => ['num', 3, 60],
            'waist_cm' => ['num', 30, 250], 'hip_cm' => ['num', 30, 250], 'neck_cm' => ['num', 15, 80],
            'chest_cm' => ['num', 40, 250], 'arm_cm' => ['num', 10, 80], 'thigh_cm' => ['num', 20, 120],
        ],
        'runs' => [
            'type' => ['enum', ['run', 'treadmill', 'walk', 'bike', 'swim', 'other'], null, true], 'title' => ['str', 80],
            'started_at_utc' => ['datetime', null, null, true], 'duration_s' => ['int', 0, 172800, true],
            'distance_m' => ['int', 0, 500000, true], 'elevation_m' => ['int', 0, 30000],
            'hr_avg' => ['int', 30, 250], 'hr_max' => ['int', 30, 250], 'splits' => ['str', 3000], 'track' => ['str', 2500],
            'via' => ['enum', ['manual', 'gps', 'gpx', 'tcx', 'guided']], 'ref' => ['str', 64], 'notes' => ['str', 500],
        ],
        'routines' => ['name' => ['str', 80, null, true], 'items' => ['str', 3000, null, true]],
        'foods' => [
            'date' => ['date', null, null, true], 'meal' => ['enum', ['desayuno', 'comida', 'merienda', 'cena', 'extra'], null, true],
            'name' => ['str', 120, null, true], 'grams' => ['num', 0, 5000], 'kcal' => ['num', 0, 10000, true],
            'protein_g' => ['num', 0, 1000], 'carbs_g' => ['num', 0, 1000], 'fat_g' => ['num', 0, 1000],
            'veg_g' => ['num', 0, 5000],
        ],
        'marks' => [
            'exercise' => ['str', 80, null, true], 'metric' => ['enum', ['weight', 'reps', 'time', 'hold', 'distance'], null, true],
            'date' => ['date', null, null, true], 'role' => ['enum', ['mark', 'goal']],
            'weight_kg' => ['num', 0, 1000], 'reps' => ['int', 0, 10000], 'seconds' => ['num', 0, 1000000], 'meters' => ['num', 0, 1000000],
            'note' => ['str', 120], 'due' => ['date'], 'days' => ['int', 1, 7],
        ],
        // Cómo estás: antes de entrenar o después de una sesión. Escalas 1-3 y dolor 0-10.
        'checks' => [
            'date' => ['date', null, null, true], 'sleep' => ['int', 1, 3], 'energy' => ['int', 1, 3],
            'soreness' => ['int', 1, 3], 'pain' => ['int', 0, 10], 'area' => ['str', 30], 'note' => ['str', 200],
            // Pasos del día y minutos de movilidad en un día de descanso.
            'steps' => ['int', 0, 100000], 'mobility_min' => ['int', 0, 600],
        ],
        'audit' => ['action' => ['str', 30], 'result' => ['str', 30], 'ip_hash' => ['str', 32]],
    ];

    public static function columns(string $table): array
    {
        return array_merge(self::COMMON, array_keys(self::RULES[$table]));
    }

    public static function validate(string $table, array $data): array
    {
        $rules = self::RULES[$table];
        $unknown = array_diff(array_keys($data), array_keys($rules), ['id', 'created_at_utc', 'updated_at_utc', 'deleted']);
        if ($unknown) {
            throw new InvalidArgumentException('Campos no permitidos');
        }
        $out = [
            'id' => self::check('id', $data['id'] ?? null, ['uuid', null, null, true]),
            'created_at_utc' => self::check('created_at_utc', $data['created_at_utc'] ?? null, ['datetime', null, null, true]),
            'updated_at_utc' => self::check('updated_at_utc', $data['updated_at_utc'] ?? null, ['datetime', null, null, true]),
            'deleted' => empty($data['deleted']) ? 0 : 1,
        ];
        foreach ($rules as $key => $rule) {
            $out[$key] = self::check($key, $data[$key] ?? null, $rule);
        }
        return $out;
    }

    /** Actualización parcial: solo los campos permitidos presentes. */
    public static function partial(string $table, array $data, array $allowed): array
    {
        if (array_diff(array_keys($data), $allowed)) {
            throw new InvalidArgumentException('Campos no permitidos');
        }
        $out = [];
        foreach ($data as $key => $value) {
            $out[$key] = self::check($key, $value, self::RULES[$table][$key]);
        }
        return $out;
    }

    private static function check(string $key, mixed $v, array $rule): mixed
    {
        // $a y $b: mín/máx (int, num), longitud (str) u opciones (enum).
        [$type, $a, $b, $required] = $rule + [1 => null, 2 => null, 3 => false];
        if ($v === null || $v === '') {
            if ($required) {
                throw new InvalidArgumentException("Falta $key");
            }
            return '';
        }
        $ok = match ($type) {
            'int' => is_int($v) && $v >= $a && $v <= $b,
            'num' => (is_int($v) || is_float($v)) && is_finite((float) $v) && $v >= $a && $v <= $b,
            'str' => is_string($v) && mb_check_encoding($v, 'UTF-8') && mb_strlen($v) <= $a,
            'enum' => in_array($v, $a, true),
            'uuid' => is_string($v) && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/D', $v) === 1,
            'date' => is_string($v) && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $v, $m) === 1 && checkdate((int) $m[2], (int) $m[3], (int) $m[1]),
            'datetime' => is_string($v) && preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/D', $v) === 1,
        };
        if (!$ok) {
            throw new InvalidArgumentException("Valor no válido: $key");
        }
        return $v;
    }

    /** Anti inyección de fórmulas (también protege un CSV descargado desde la propia hoja). */
    public static function escapeCell(mixed $v): mixed
    {
        return is_string($v) && $v !== '' && str_contains("=+-@\t\r\n'", $v[0]) ? "'" . $v : $v;
    }

    public static function unescapeCell(mixed $v): mixed
    {
        return is_string($v) && strlen($v) > 1 && $v[0] === "'" && str_contains("=+-@\t\r\n'", $v[1]) ? substr($v, 1) : $v;
    }
}
