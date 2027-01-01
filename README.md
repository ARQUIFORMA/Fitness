# Fitness

**Demo:** en GitHub Pages (`*.github.io`) arranca sin login y guarda los datos solo en el dispositivo; no se sincronizan ni pasan a la instalación de Hostinger.

PWA para gimnasio, carrera, entreno en casa, HYROX, comida y peso corporal. Grupo cerrado por invitación. PHP en Hostinger + Google Sheets, sin dependencias ni paso de compilación.

## Despliegue

Usa tu dominio en **punycode** donde se pida el origen: `fitness.códigoweb.com` → `https://fitness.xn--cdigoweb-v3a.com`.

**1. Google Cloud** (console.cloud.google.com)
1. Crea un proyecto y activa **Google Sheets API**.
2. Pantalla de consentimiento OAuth: tipo externo; publícala o añade a los invitados como usuarios de prueba.
3. Credenciales → **ID de cliente OAuth** (aplicación web). Origen de JavaScript autorizado: el de arriba.
4. Crea una **cuenta de servicio** (sin roles) y descarga su clave JSON.

**2. Hoja:** crea una vacía, compártela como *Editor* con el correo de la cuenta de servicio y copia su ID (está en la URL). No la compartas con nadie más. Las pestañas se crean solas.

**3. Hostinger**
1. Crea el subdominio `fitness` con SSL (PHP 8.1 o superior).
2. Sube este contenido a la carpeta del subdominio (Git desde un repo privado, o el zip con el Administrador de archivos). Deben estar los ficheros ocultos (`.htaccess`).
3. **Junto a `public_html`, no dentro**, crea `fitness-private/` con:
   - `config.php` (copia de `_server/config.example.php`)
   - `service-account.json` (la clave descargada)

**4. Comprobar**
- `https://…/_server/config.example.php` debe dar **403**.
- Entra con Google, guarda una serie y mira que aparece en `Strength_Sets`.
- Móvil: Safari → Compartir → *Añadir a pantalla de inicio*; Chrome → *Instalar app*.

**Gestión y rotación**
- Invitar o revocar: `allowed_emails` (la revocación es inmediata).
- Clave de servicio: crea otra, sustituye el fichero, borra `fitness-private/data/cache/token.json` y elimina la antigua en Google Cloud.
- Cerrar todas las sesiones: vacía `fitness-private/data/sessions/`.
- Errores: `fitness-private/data/error.log` (al usuario solo le llega una referencia).

## Arquitectura

```
Móvil (PWA, IndexedDB cifrada) ──HTTPS, mismo origen, cookie HttpOnly + CSRF──▶ PHP (Hostinger) ──cuenta de servicio──▶ Google Sheets
```

Límites de confianza: el navegador no es de fiar (el servidor valida y autoriza todo); los secretos viven fuera de `public_html`; la hoja solo la tocan su dueño y el servidor. Hostinger sustituye a GitHub Pages + Cloudflare, y no hace falta Apps Script.

| STRIDE | Amenaza | Mitigación | Riesgo que queda |
|---|---|---|---|
| Suplantación | Token falso o ajeno | Firma, `aud`, `exp`, `nonce` e invitación | Cuenta Google robada |
| Manipulación | Datos o fórmulas maliciosas | Esquema estricto, escape de celdas, escritura `RAW` | Editar la hoja a mano |
| Repudio | "Yo no fui" | `Audit_Log`: acceso, consentimiento, exportación, borrado, intentos prohibidos | El dueño puede editar el log |
| Divulgación | Leer datos de otro | `user_id` siempre de la sesión, sin CORS, CSP, `no-store`, el service worker no cachea la API | **El dueño de la hoja ve todo** |
| Denegación | Ráfagas, cuerpos enormes, cuota | Límite por IP y usuario, 256 KB, reintentos con espera | Ataque distribuido |
| Elevación | Acceder al servidor o a secretos | `.htaccess`, secretos fuera de la web, sin dependencias externas | Cuenta de Hostinger comprometida |

## Esquema de la hoja

Columnas comunes: `id` (clave, UUID v4) · `user_id` (índice lógico) · `created_at_utc`, `updated_at_utc`, `synced_at_utc` (ISO 8601) · `source` · `external_id` (sin uso por ahora) · `schema_version` · `deleted` (0/1).

| Pestaña | Columnas propias |
|---|---|
| `Users_Meta` | email, name, consent_version, consent_at, goal, days_week, session_min, equipment, injuries, unit, sex, birth_year, height_cm, activity, hyrox_date, hyrox_goal_s, run_distance, run_date, run_ref_m, run_ref_s, weekdays, limits, screen, diet, food_view, places, plan_edits, week_days |
| `Sessions` | kind (gym/hyrox/home), title, started_at_utc, duration_s, rpe, notes |
| `Strength_Sets` | session_id, exercise, set_index, reps, weight_kg, rpe, rir, rest_s, superset, setup_note, done_at_utc, warmup, status (done/partial/skipped), reason, plan_reps, plan_kg |
| `Marks` | exercise, metric, date, role (mark/goal), weight_kg, reps, seconds, meters, note, due, days |
| `Hyrox_Splits` | session_id, seq, segment, duration_ms |
| `Body_Metrics` | date, weight_kg, fat_pct, waist_cm, hip_cm, neck_cm, chest_cm, arm_cm, thigh_cm |
| `Runs` | type, title, started_at_utc, duration_s, distance_m, elevation_m, hr_avg, hr_max, splits, track, via, ref (deduplica importaciones), notes |
| `Routines` | name, items |
| `Nutrition_Logs` | date, meal, name, grams, kcal, protein_g, carbs_g, fat_g |
| `Audit_Log` | action, result, ip_hash |

Tipos y rangos: `_server/src/Schema.php`. Anti-inyección: todo texto que empiece por `= + - @ ' tab CR LF` se guarda con `'` delante y se restaura al leer. El CSV exportado también se escapa.

## Qué hace

- **Fuerza:** rutinas propias y programas, generador según tiempo, material y descanso, registro por series con lo anterior a la vista, descanso automático, discos, 1RM, récords y series por músculo.
- **En directo:** serie hecha, incompleta o saltada con su motivo (molestia, tiempo, no llego…), repeticiones en reserva, calentamiento, superseries, cambiar o saltar un ejercicio y esfuerzo y notas al terminar.
- **Marcas y objetivos:** máximos y tiempos a mano o desde tus entrenos, qué peso ponerte según busques fuerza, músculo, potencia o resistencia, y plan semanal hacia tu meta (fuerza, repeticiones, aguante, correr, nadar, bici y remo). Las marcas usan tu mejor resultado; los planes se recalculan con él.
- **En qué se basa:** los consejos enlazan sus estudios (`js/science.js`); lo que es criterio de entrenador se dice como tal.
- **Tutoriales:** figura animada de 10 ejercicios y de la carrera (cómo hacerlo, error común y tu vídeo a cámara lenta para compararte; el vídeo no sale del móvil) y grasa corporal con cinta métrica.
- **Análisis de tu vídeo (IA en el móvil):** sentadilla, peso muerto, zancadas, flexiones, plancha, dominadas, press militar, remo y carrera. Cuenta repeticiones, mide ángulos y cadencia, dice qué mejorar y dibuja tus articulaciones. Usa MediaPipe Pose (`vendor/pose-0.5`, unos 15 MB que se bajan al usarlo la primera vez); el vídeo no sale del móvil. La CSP permite solo compilar WebAssembly (`wasm-unsafe-eval`).
- **Correr:** grabación con GPS y voz por kilómetro, importación GPX/TCX, apunte a mano y plan hasta la carrera con ritmos y sesiones guiadas. En las sesiones guiadas el GPS (se puede quitar) muestra tu ritmo, avisa si vas lento o rápido y guarda el ritmo real de cada tramo.
- **Calendario:** semana o mes, con lo hecho y lo previsto en tus días de entreno; toca un día para ver entrenos, comida y peso.
- **En casa y HYROX:** circuitos guiados por voz, cronos EMOM, AMRAP (cuenta rondas) y Tabata, plan hasta la fecha de la carrera, objetivos por estación y simulacros.
- **Apunta lo que haces:** al acabar cada ejercicio de una sesión guiada pones las repeticiones o los segundos, y puedes cambiarlo por uno parecido. Al terminar se revisa todo antes de guardar, y una sesión de hoy o de ayer se puede apuntar después. Todo suma en el historial.
- **Totales y constancia:** repeticiones, kilos y kilómetros por semana, mes y año, reto de superar la semana pasada, racha por semanas, días saltados que se recuperan y avisos para el calendario del móvil.
- **Test inicial y plan adaptado:** pruebas guiadas, nivel frente a referencias publicadas, ejercicios que cambian según lesiones y dolor apuntado, y pliometría solo cuando se cumplen los requisitos. Cada sesión dice en qué se basa. Orienta, no diagnostica.
- **Rutina según tu objetivo:** cada objetivo reparte fuerza, carrera y circuitos a su manera; las repeticiones y los ejercicios cambian por semanas (bloques de 5, con descarga) y suben con lo que registras. «Ajustar a hoy»: poco tiempo, flojo, enfermo, molestia u otro sitio. Series, reps y tiempos editables, lugares de entreno propios, comparador de objetivos y corrección de lo apuntado.
- **Comida y peso:** calorías y macros, alimentos frecuentes, código de barras (Open Food Facts), objetivo que se ajusta a tu gasto real y tendencia del peso. Picoteo y suplementos por unidades (chocolatina, bombón, magnesio…) en cualquier momento del día. Grasa corporal y gasto diario calculados solos (con cinta o, sin ella, por peso, altura, edad y sexo), con dibujo de dónde medir.

- **Silencio con avisos visuales:** botón de altavoz para quitar pitidos y voz; los cambios de tramo, la cuenta atrás, el fin del descanso y el ritmo se avisan con colores a pantalla completa (menos de 2 destellos por segundo; color fijo si reduces el movimiento).
- **Como app en el móvil:** guía para ponerla en la pantalla de inicio. En la demo, copia en JSON y restauración (la app instalada en iPhone no comparte datos con Safari).

## Pruebas

```
php _tests/run.php                  # tokens, validación, IDOR, CSRF, límites, cuota 429, borrado, ampliación de la hoja
node --test _tests/logic.test.mjs   # cálculos, planes, GPS, cronos, calorías, sin conexión, reintentos, conflictos
python3 _tests/e2e.py               # Chromium móvil: servidor caído, sincronización, todas las pantallas, 2 usuarios
```

También: comprobación de tipos (`tsc --checkJs`, no estricta). Las reglas de `.htaccess` se comprobaron en Apache en la fase 1.

**No probado** (simulado o sin entorno): Google Sign-In, API de Sheets y cuenta de servicio reales; Hostinger/LiteSpeed; iPhone físico (GPS, voz y pantalla encendida incluidos); Open Food Facts real. Haz el paso 4 antes de invitar a nadie.

Riesgo conocido: en iPhone, la ventana de Google puede no volver a la app instalada en la pantalla de inicio. Pruébalo pronto; si falla, hay que pasar a inicio de sesión por redirección.

## Limitaciones

- El primer acceso, guardar el perfil, crear un plan y consultar un código de barras necesitan conexión.
- Conflictos: gana el cambio más reciente según el reloj del móvil.
- El GPS solo graba con la pantalla encendida; no hay Apple Watch ni Apple Health.
- El código de barras se escribe, no se escanea. No se importan ficheros FIT.
- iPhone: la web no vibra y el aviso de descanso no suena con la pantalla bloqueada.
- El análisis de vídeo se ha probado con vídeos de una persona dibujada, **no con personas reales**: su precisión real está por comprobar. Necesita grabación de lado y un móvil reciente; no ve la curva de la espalda y los umbrales son criterio de entrenador.
- Las figuras y los errores de técnica son pautas habituales de entrenador dibujadas a mano, no una valoración de tu postura. La grasa con cinta es una estimación (puede desviarse varios puntos).
- Los planes son orientativos: se basan en reglas generales, no sustituyen a un entrenador ni a un médico.
- El cifrado local protege datos en reposo, no frente a XSS ni a un móvil desbloqueado.
- Cada sincronización lee la pestaña entera: bien para 10 personas; con decenas de miles de filas irá lento (se cambia `Repo.php` por MySQL).
- El texto de consentimiento es una base, no asesoramiento legal (RGPD).

## Pendiente

Foto de la comida con IA, importar FIT, datos propios de natación y bici (SWOLF, potencia), control de carga (ACWR), modo entrenador de solo lectura y recordatorios.
