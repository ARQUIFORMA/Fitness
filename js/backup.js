// Copia de seguridad: lo que se exporta en JSON se puede volver a cargar (demo: los datos viven en el móvil).

export const TABLES = ['sessions', 'sets', 'splits', 'body', 'runs', 'routines', 'foods', 'marks', 'checks'];

// Sin estos campos las pantallas no saben pintar el registro.
const NEEDS = {
  sessions: ['started_at_utc'], sets: ['exercise', 'done_at_utc'], splits: ['session_id'], body: ['date'], runs: ['started_at_utc'],
  routines: ['name'], foods: ['date'], marks: ['exercise', 'date'], checks: ['date'],
};

// Los mismos campos de perfil que admite el servidor (_server/src/App.php).
const PROFILE = ['goal', 'days_week', 'session_min', 'equipment', 'injuries', 'unit', 'sex', 'birth_year', 'height_cm', 'activity',
  'hyrox_date', 'hyrox_goal_s', 'run_distance', 'run_date', 'run_ref_m', 'run_ref_s', 'weekdays', 'limits', 'screen', 'diet', 'food_view', 'places', 'plan_edits', 'week_days'];
const LONG = { places: 1500, plan_edits: 8000, week_days: 600 }; // textos JSON, más largos que el resto

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const filled = (v) => typeof v === 'string' && v !== '';

/** Lee el texto de una copia. Devuelve el perfil y los registros que se pueden usar. */
export function parseBackup(text) {
  const wrong = new Error('Ese archivo no es una copia de Fitness');
  let data;
  try { data = JSON.parse(text); } catch { throw wrong; }
  if (!isObject(data) || !TABLES.some((t) => Array.isArray(data[t]))) throw wrong;

  const records = [];
  let bad = 0;
  for (const table of TABLES) {
    for (const row of Array.isArray(data[table]) ? data[table] : []) {
      if (isObject(row) && filled(row.id) && row.id.length <= 64 && NEEDS[table].every((k) => filled(row[k]))) records.push({ table, data: row });
      else bad++;
    }
  }
  const profile = Object.fromEntries(Object.entries(isObject(data.profile) ? data.profile : {})
    .filter(([k, v]) => PROFILE.includes(k) && ((typeof v === 'string' && v !== '' && v.length <= (LONG[k] ?? 500)) || Number.isFinite(v))));
  return { profile, records, bad };
}

/** Carga los registros sin pisar nada que en este móvil sea igual o más nuevo. Devuelve cuántos ha puesto. */
export async function restoreBackup(store, records) {
  let added = 0;
  for (const { table, data } of records) {
    const local = await store.get(data.id);
    if (local && String(local.data.updated_at_utc ?? '') >= String(data.updated_at_utc ?? '')) continue;
    await store.put({ id: data.id, table, data, status: 'synced' });
    added++;
  }
  return added;
}

const WORDS = [[['sessions', 'runs'], 'entreno', 'entrenos'], [['sets'], 'serie', 'series'], [['marks'], 'marca', 'marcas'], [['body'], 'pesaje', 'pesajes'],
  [['foods'], 'comida', 'comidas'], [['routines'], 'rutina', 'rutinas'], [['checks'], 'aviso de molestias', 'avisos de molestias']];

/** Lo que trae una copia, en palabras: «3 entrenos, 24 series y 1 marca». Vacío si no trae nada a la vista. */
export function describe(records) {
  const parts = WORDS.map(([tables, one, many]) => [records.filter((r) => tables.includes(r.table) && !r.data.deleted).length, one, many])
    .filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0] ?? '';
}
