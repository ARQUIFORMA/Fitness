// Figura vista de lado: cada postura se define por ángulos y los brazos se calculan hasta donde van las manos.
import { h, svg } from './ui.js';

export const LEN = { foot: 14, shin: 42, thigh: 42, torso: 50, head: 17, upper: 28, fore: 26 };
// Ángulos en grados desde la vertical hacia arriba; positivo = hacia donde mira (derecha).
const BONES = [['foot', 'ankle', 'toe'], ['shin', 'ankle', 'knee'], ['thigh', 'knee', 'hip'], ['torso', 'hip', 'shoulder'], ['head', 'shoulder', 'head'],
  ['shin2', 'ankle2', 'knee2'], ['thigh2', 'knee2', 'hip'], ['foot2', 'ankle2', 'toe2']];

const dir = (deg) => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
const angleOf = (x, y) => (Math.atan2(x, -y) * 180) / Math.PI;
const move = (p, deg, len) => { const [x, y] = dir(deg); return [p[0] + x * len, p[1] + y * len]; };

/** Articulación intermedia y extremo para llegar desde `from` hasta `target`; `side` dice hacia dónde se dobla. */
function reach(from, target, a, b, side) {
  const dx = target[0] - from[0], dy = target[1] - from[1];
  const d = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.5, Math.hypot(dx, dy)));
  const base = angleOf(dx, dy);
  const bend = (Math.acos((a * a + d * d - b * b) / (2 * a * d)) * 180) / Math.PI;
  return [move(from, base + side * bend, a), move(from, base, d)];
}

/** Posición de cada articulación a partir de la que está fija (`pose.root` en `pose.at`). */
export function joints(pose) {
  const pos = { [pose.root]: pose.at };
  for (let grew = true; grew;) {
    grew = false;
    for (const [name, a, b] of BONES) {
      const angle = pose[name];
      if (angle == null) continue;
      const len = LEN[name.replace('2', '')];
      if (pos[a] && !pos[b]) { pos[b] = move(pos[a], angle, len); grew = true; } else if (pos[b] && !pos[a]) { pos[a] = move(pos[b], angle, -len); grew = true; }
    }
  }
  const s = pos.shoulder;
  const target = pose.grip ? [s[0] + pose.grip[0], s[1] + pose.grip[1]] : pose.hand;
  if (target) [pos.elbow, pos.hand] = reach(s, target, LEN.upper, LEN.fore, 1);
  else { pos.elbow = move(s, pose.upper, LEN.upper); pos.hand = move(pos.elbow, pose.fore, LEN.fore); }
  if (pose.ankle2At) { // pie de atrás apoyado (zancadas)
    [pos.knee2, pos.ankle2] = reach(pos.hip, pose.ankle2At, LEN.thigh, LEN.shin, -1);
    pos.toe2 = move(pos.ankle2, pose.foot2, LEN.foot);
  }
  if (pose.upper2 != null) { pos.elbow2 = move(s, pose.upper2, LEN.upper); pos.hand2 = move(pos.elbow2, pose.fore2, LEN.fore); }
  return pos;
}

const blend = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : typeof a === 'number' ? a + (b - a) * t : a);
/** Postura intermedia: t en 0..1 recorre todas las posturas (en bucle si es un ciclo). */
export function poseAt(frames, t, cycle) {
  const steps = cycle ? frames.length : frames.length - 1;
  if (steps < 1) return frames[0];
  const x = Math.min(steps - 1e-9, Math.max(0, t * steps));
  const i = Math.floor(x), a = frames[i], b = frames[(i + 1) % frames.length];
  return Object.fromEntries(Object.keys(a).map((k) => [k, blend(a[k], b[k] ?? a[k], x - i)]));
}

const line = (cls) => svg('line', { class: cls });
const set = (el, attrs) => { for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v)); };
const join = (el, p, q) => set(el, { x1: p[0].toFixed(1), y1: p[1].toFixed(1), x2: q[0].toFixed(1), y2: q[1].toFixed(1) });

/** Dibujo de una figura; devuelve {el, draw(pose)}. */
function body(cls, plate) {
  const far = ['shin2', 'thigh2', 'foot2', 'upper2', 'fore2'].map(() => line('far'));
  // Los brazos van en otro color para no confundirlos con las piernas.
  const near = ['foot', 'shin', 'thigh', 'upper', 'fore', 'neck'].map((part) => line(part === 'upper' || part === 'fore' ? 'bone limb' : 'bone'));
  const torso = svg('path', { class: 'bone', fill: 'none' });
  const head = svg('circle', { class: 'head', r: 9 });
  const disc = plate ? svg('circle', { class: 'plate-disc', r: plate.r }) : null;
  // El brazo cercano se pinta el último: queda por delante del tronco.
  const arm = near.slice(3, 5), rest = near.filter((l) => !arm.includes(l));
  const el = svg('g', { class: cls }, ...far, disc ?? [], ...rest, torso, head, ...arm);
  return {
    el,
    draw(pose) {
      const p = joints(pose);
      const ends = [['ankle', 'toe'], ['ankle', 'knee'], ['knee', 'hip'], ['shoulder', 'elbow'], ['elbow', 'hand'], ['shoulder', 'head']];
      near.forEach((l, i) => join(l, p[ends[i][0]], p[ends[i][1]]));
      const farEnds = [['ankle2', 'knee2'], ['knee2', 'hip'], ['ankle2', 'toe2'], ['shoulder', 'elbow2'], ['elbow2', 'hand2']];
      far.forEach((l, i) => {
        const [a, b] = farEnds[i];
        const shown = Boolean(p[a] && p[b]);
        l.setAttribute('display', shown ? 'inline' : 'none'); // una línea sin puntos pintaría un punto suelto
        if (shown) join(l, p[a], p[b]);
      });
      // Torso: recto, o curvado para enseñar una espalda redondeada.
      const [hx, hy] = p.hip, [sx, sy] = p.shoulder, bend = pose.curve ?? 0;
      const len = Math.hypot(sx - hx, sy - hy) || 1;
      set(torso, { d: `M${hx.toFixed(1)} ${hy.toFixed(1)} Q${((hx + sx) / 2 + ((sy - hy) / len) * bend).toFixed(1)} ${((hy + sy) / 2 - ((sx - hx) / len) * bend).toFixed(1)} ${sx.toFixed(1)} ${sy.toFixed(1)}` });
      set(head, { cx: p.head[0].toFixed(1), cy: p.head[1].toFixed(1) });
      if (disc) {
        const at = plate.at === 'back' ? [sx + plate.dx, sy + plate.dy] : p.hand;
        set(disc, { cx: at[0].toFixed(1), cy: at[1].toFixed(1) });
      }
    },
  };
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Figura animada con pausa, control para recorrer el gesto y el error común en gris. */
export function figure(guide) {
  const main = body('fig-main', guide.plate);
  const ghost = guide.wrong ? body('fig-wrong', null) : null;
  const scene = (guide.scene ?? []).map(([tag, attrs]) => svg(tag, { class: 'scene', ...attrs }));
  const root = svg('svg', { viewBox: guide.box ?? '0 0 200 200', class: guide.front ? 'figure front' : 'figure', role: 'img', 'aria-label': `Figura ${guide.front ? 'de frente' : 'de lado'}: ${guide.title}` }, ...scene, ghost?.el ?? [], main.el);
  if (ghost) ghost.el.setAttribute('display', 'none');

  const cycle = Boolean(guide.cycle);
  const period = guide.period ?? 3200;
  let t = 0, playing = false, raf = 0, last = 0;
  const slider = h('input', { type: 'range', min: '0', max: '100', value: '0', id: 'figure-pos', 'aria-label': 'Recorrer el movimiento' });
  const paint = () => {
    // En los ejercicios de ida y vuelta, t avanza de 0 a 2.
    const u = cycle ? t % 1 : t % 2 > 1 ? 2 - (t % 2) : t % 2;
    const pose = poseAt(guide.frames, u, cycle);
    main.draw(pose);
    ghost?.draw(poseAt(guide.wrong, u, cycle));
    slider.value = String(Math.round(u * 100));
  };
  const frame = (now) => {
    if (!playing || !root.isConnected) return;
    if (last) t += Math.min(100, now - last) / (cycle ? period : period / 2);
    last = now;
    paint();
    raf = requestAnimationFrame(frame);
  };
  const toggle = h('button', { type: 'button', id: 'figure-play', onclick: () => play(!playing) });
  function play(on) {
    playing = on && guide.frames.length > 1;
    toggle.textContent = playing ? 'Pausar' : 'Ver movimiento';
    cancelAnimationFrame(raf);
    last = 0;
    if (playing) raf = requestAnimationFrame(frame);
  }
  slider.addEventListener('input', () => { play(false); t = Number(slider.value) / 100; paint(); });
  const wrong = ghost && h('button', { type: 'button', id: 'figure-wrong', 'aria-pressed': 'false', onclick: () => {
    const show = wrong.getAttribute('aria-pressed') !== 'true';
    wrong.setAttribute('aria-pressed', String(show));
    ghost.el.setAttribute('display', show ? 'inline' : 'none');
    if (show) reveal();
  } }, 'Ver el error común');
  // Cuánto se distingue el error de la postura buena en un punto del recorrido.
  function differs(u) {
    const good = poseAt(guide.frames, u, cycle), bad = poseAt(guide.wrong, u, cycle);
    const a = joints(good), b = joints(bad);
    return Object.keys(a).reduce((sum, k) => sum + (b[k] ? Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]) : 0), Math.abs((good.curve ?? 0) - (bad.curve ?? 0)));
  }
  // Si en este punto el error apenas se nota, se salta a donde sí.
  function reveal() {
    const best = Array.from({ length: 21 }, (_, i) => i / 20).reduce((x, y) => (differs(y) > differs(x) ? y : x));
    if (differs(Number(slider.value) / 100) >= differs(best) / 2) return;
    play(false);
    t = best;
    paint();
  }

  paint();
  play(false);
  // Se arranca cuando la vista ya está en pantalla.
  if (!reduced()) requestAnimationFrame(() => play(true));
  const el = h('div', { class: 'figure-box' }, root,
    guide.frames.length > 1 && slider,
    h('div', { class: 'buttons' }, guide.frames.length > 1 && toggle, wrong));
  return { el, stop: () => play(false) };
}
