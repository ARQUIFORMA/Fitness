import { add, h, field, options, toast } from '../ui.js';
import { warmup, warmCard } from './warm.js';
import { LABELS, STATIONS, hyroxPlan, targetRunPace, bestStations, bottlenecks, fmtTime, parseTime, localDate } from '../logic.js';

export async function render(root, ctx) {
  const active = ctx.load('hyrox');
  return active ? renderActive(root, ctx, active) : renderHome(root, ctx);
}

async function finish(ctx, state) {
  const plan = hyroxPlan(state.from, state.to, state.transitions);
  const session = await ctx.sync.save('sessions', {
    kind: 'hyrox', title: state.from === 1 && state.to === 8 ? 'Simulacro completo' : `Parcial ${state.from}–${state.to}`,
    started_at_utc: new Date(state.start).toISOString(), duration_s: Math.min(86400, Math.round((state.marks.at(-1) - state.start) / 1000)),
  });
  let before = state.start;
  for (const [i, end] of state.marks.entries()) {
    await ctx.sync.save('splits', { session_id: session.id, seq: i + 1, segment: plan[i].segment, duration_ms: Math.min(7200000, Math.max(0, end - before)) });
    before = end;
  }
  ctx.keep('hyrox', null); // solo cuando ya está en la cola local
  ctx.sync.flush();
}

function renderActive(root, ctx, state) {
  const plan = hyroxPlan(state.from, state.to, state.transitions);
  const i = Math.min(state.marks.length, plan.length - 1);
  const total = h('p', { class: 'clock' });
  const segment = h('p', { class: 'clock small' });
  const paint = () => {
    total.textContent = fmtTime(Date.now() - state.start);
    segment.textContent = fmtTime(Date.now() - (state.marks.at(-1) ?? state.start));
  };
  const store = () => ctx.keep('hyrox', state);
  let busy = false;
  add(root, h('section', { class: 'block center k-hyrox' },
    h('p', { class: 'muted' }, `${i + 1} de ${plan.length} · pareja ${plan[i].pair}`),
    h('h2', { id: 'segment' }, LABELS[plan[i].segment]),
    segment, h('p', { class: 'muted' }, 'Total'), total,
    h('button', {
      class: 'primary huge', id: 'next',
      onclick: async () => {
        if (busy) return;
        busy = true;
        if (state.marks.length < plan.length) state.marks.push(Date.now());
        store();
        if (state.marks.length === plan.length) {
          try { await finish(ctx, state); toast('Simulacro guardado'); } catch (e) { toast(e.message); }
        }
        await ctx.render();
      },
    }, state.marks.length >= plan.length - 1 ? 'Terminar' : 'Siguiente'),
    h('button', { onclick: () => { state.marks.pop(); store(); ctx.render(); }, disabled: !state.marks.length }, 'Deshacer'),
    h('button', { onclick: () => { if (confirm('¿Descartar este simulacro?')) { ctx.keep('hyrox', null); ctx.render(); } } }, 'Descartar')));
  paint();
  const tick = setInterval(paint, 250);
  const awake = navigator.wakeLock?.request('screen').catch(() => null);
  return () => {
    clearInterval(tick);
    awake?.then((lock) => lock?.release());
  };
}

async function renderHome(root, ctx) {
  const splits = await ctx.list('splits');
  const warm = warmup(ctx, { type: 'sim', title: 'Simulacro' }, await ctx.list('checks'));
  const sims = (await ctx.list('sessions')).filter((s) => s.kind === 'hyrox' && splits.some((x) => x.session_id === s.id))
    .sort((a, b) => b.started_at_utc.localeCompare(a.started_at_utc))
    .map((session) => ({ session, splits: splits.filter((s) => s.session_id === session.id).sort((a, b) => a.seq - b.seq) }));

  const pairs = options(Object.values(STATIONS).map((name, i) => [i + 1, `${i + 1}. ${name}`]));
  const from = h('select', { id: 'from', value: String(ctx.params.from ?? 1) }, pairs);
  const to = h('select', { id: 'to', value: String(ctx.params.to ?? 8) }, options(Object.values(STATIONS).map((name, i) => [i + 1, `${i + 1}. ${name}`])));
  const transitions = h('input', { type: 'checkbox', id: 'transitions' });

  const best = bestStations(sims.map((s) => s.splits));
  const complete = Object.keys(STATIONS).every((k) => best[k]);
  const lastTransitions = sims.map((s) => s.splits.filter((x) => x.segment === 'transition').reduce((a, x) => a + x.duration_ms, 0)).find((ms) => ms > 0);
  const target = h('input', { id: 'target', placeholder: '1:15:00' });
  const stations = h('input', { id: 'stations', placeholder: 'mm:ss', value: complete ? fmtTime(Object.values(best).reduce((a, b) => a + b, 0)) : '' });
  const trans = h('input', { id: 'trans', placeholder: 'mm:ss', value: lastTransitions ? fmtTime(lastTransitions) : '' });
  const pace = h('p', { class: 'hint', id: 'pace' });
  const calc = (e) => {
    e.preventDefault();
    const values = [target, stations, trans].map((x) => parseTime(x.value));
    if (values.some(Number.isNaN)) return toast('Escribe los tres tiempos como h:mm:ss o mm:ss');
    const s = targetRunPace(values[0], values[1], values[2]);
    pace.textContent = s ? `Necesitas correr a ${fmtTime(s * 1000)} por km.` : 'Estaciones y transiciones ya superan tu objetivo.';
  };

  add(root, warmCard(ctx, warm, () => ctx.go('hyrox', ctx.params), () => {}),
    h('form', { class: 'block', onsubmit: (e) => {
      e.preventDefault();
      if (Number(from.value) > Number(to.value)) return toast('La estación inicial va antes que la final');
      ctx.keep('hyrox', { from: Number(from.value), to: Number(to.value), transitions: transitions.checked, start: Date.now(), marks: [] });
      ctx.render();
    } },
      h('h3', {}, 'Simulacro'),
      field('Desde', from), field('Hasta', to),
      h('label', { class: 'check' }, transitions, 'Cronometrar transiciones'),
      h('button', { class: 'primary k-hyrox', id: 'start' }, 'Empezar')),
    h('form', { class: 'block', onsubmit: calc },
      h('h3', {}, 'Ritmo objetivo (carrera completa)'),
      field('Tiempo objetivo', target), field('Total estaciones', stations), field('Total transiciones', trans),
      h('button', {}, 'Calcular ritmo'), pace),
    h('section', { class: 'block' },
      h('h3', {}, 'Historial'),
      !sims.length && h('p', { class: 'muted' }, 'Aún no has guardado simulacros.'),
      sims.slice(0, 10).map(({ session, splits: own }, i) => {
        const alerts = bottlenecks(own, bestStations(sims.filter((s) => s.session.id !== session.id).map((s) => s.splits)));
        return h('details', { open: i === 0 },
          h('summary', {}, `${localDate(session.started_at_utc)} · ${session.title} · ${fmtTime(session.duration_s * 1000)}`),
          alerts.length > 0 && h('ul', { class: 'alerts' }, alerts.map((a) => h('li', {}, a))),
          h('ol', {}, own.map((s) => h('li', { 'data-id': s.id }, `${LABELS[s.segment]}: ${fmtTime(s.duration_ms)}`))),
          h('button', { onclick: async () => {
            if (!confirm('¿Borrar este simulacro?')) return;
            for (const s of own) await ctx.sync.remove(s.id);
            await ctx.sync.remove(session.id);
            ctx.sync.flush();
            ctx.render();
          } }, 'Borrar'));
      })),
  );
}
