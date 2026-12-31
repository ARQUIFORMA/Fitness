<?php
declare(strict_types=1);

/** Límite por ventana fija, guardado en disco fuera de la web. */
final class RateLimit
{
    public function __construct(private string $dir) {}

    public function check(string $key, int $limit, int $window): void
    {
        $f = fopen($this->dir . '/' . hash('sha256', $key), 'c+');
        flock($f, LOCK_EX);
        [$start, $count] = array_map('intval', explode(' ', (stream_get_contents($f) ?: '0 0')) + [1 => 0]);
        $now = time();
        if ($now - $start >= $window) {
            [$start, $count] = [$now, 0];
        }
        $count++;
        ftruncate($f, 0);
        rewind($f);
        fwrite($f, "$start $count");
        flock($f, LOCK_UN);
        fclose($f);
        if ($count > $limit) {
            throw new HttpError(429, 'Demasiadas peticiones', ['Retry-After' => (string) max(1, $start + $window - $now)]);
        }
        if (random_int(1, 200) === 1) {
            foreach (glob($this->dir . '/*') ?: [] as $old) {
                if (filemtime($old) < $now - 3600) {
                    @unlink($old);
                }
            }
        }
    }
}
