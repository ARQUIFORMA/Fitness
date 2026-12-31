# Fitness · Fase 1

**Demo:** en GitHub Pages (`*.github.io`) arranca sin login y guarda los datos solo en el dispositivo; no se sincronizan ni pasan a la instalación de Hostinger.

PWA para gimnasio, HYROX y peso corporal. Grupo cerrado por invitación. PHP en Hostinger + Google Sheets, sin dependencias ni paso de compilación.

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

Columnas comunes: `id` (clave, UUID v4) · `user_id` (índice lógico) · `created_at_utc`, `updated_at_utc`, `synced_at_utc` (ISO 8601) · `source` · `external_id` (para deduplicar importaciones, fase 2) · `schema_version` · `deleted` (0/1).

| Pestaña | Columnas propias |
|---|---|
| `Users_Meta` | email, name, consent_version, consent_at, goal, days_week, session_min, equipment, injuries, unit |
| `Sessions` | kind (gym/hyrox), title, started_at_utc, duration_s, rpe, notes |
| `Strength_Sets` | session_id, exercise, set_index, reps, weight_kg, rpe, rir, rest_s, superset, setup_note, done_at_utc |
| `Hyrox_Splits` | session_id, seq, segment, duration_ms |
| `Body_Metrics` | date, weight_kg, fat_pct, waist_cm, hip_cm, neck_cm, chest_cm, arm_cm, thigh_cm |
| `Audit_Log` | action, result, ip_hash |

Tipos y rangos: `_server/src/Schema.php`. Anti-inyección: todo texto que empiece por `= + - @ ' tab CR LF` se guarda con `'` delante y se restaura al leer. El CSV exportado también se escapa.

## Pruebas

```
php _tests/run.php                  # 11/11: tokens, validación, IDOR, CSRF, límites, cuota 429, borrado
node --test _tests/logic.test.mjs   # 10/10: cálculos, sin conexión, reintentos, conflictos
python3 _tests/e2e.py               # 12 pasos en Chromium móvil: servidor caído, recarga, sincronización, 2 usuarios
```

También: comprobación de tipos (`tsc --checkJs`, no estricta) y reglas de `.htaccess` en Apache.

**No probado** (simulado o sin entorno): Google Sign-In, API de Sheets y cuenta de servicio reales; Hostinger/LiteSpeed; iPhone físico. Haz el paso 4 antes de invitar a nadie.

Riesgo conocido: en iPhone, la ventana de Google puede no volver a la app instalada en la pantalla de inicio. Pruébalo pronto; si falla, hay que pasar a inicio de sesión por redirección.

## Limitaciones

- El primer acceso y guardar el perfil necesitan conexión.
- Conflictos: gana el cambio más reciente según el reloj del móvil.
- iPhone: la web no vibra y el aviso de descanso no suena con la pantalla bloqueada.
- El cifrado local protege datos en reposo, no frente a XSS ni a un móvil desbloqueado.
- Cada sincronización lee la pestaña entera: bien para 10 personas; con decenas de miles de filas irá lento (se cambia `Repo.php` por MySQL).
- El texto de consentimiento es una base, no asesoramiento legal (RGPD).

## Pendiente

- **Fase 2:** importar GPX/TCX/FIT, cardio y resto de deportes, planificador con descarga, ACWR, EMOM/AMRAP/intervalos, readiness.
- **Fase 3:** nutrición con Gemini (revisar antes sus condiciones para usuarios en la UE), favoritos, códigos de barras, TDEE y macros.
- **Fase 4:** modo entrenador de solo lectura, fotos de progreso, recordatorios, calculadora de ergómetros.
