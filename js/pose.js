// Detector de postura (MediaPipe Pose, servido por la propia app): saca los puntos del cuerpo de un vídeo.
// Todo ocurre en el móvil; no se envía ni se guarda nada.

const BASE = new URL('../vendor/pose-0.5/', import.meta.url).href;
const LONG_SIDE = 640;
let ready = null;
/** @type {{x: number, y: number, visibility?: number}[] | null} */
let current = null;

const withTimeout = (promise, ms, message) => {
  let timer = 0;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })]).finally(() => clearTimeout(timer));
};

function script() {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = `${BASE}pose.js`;
    el.onload = resolve;
    el.onerror = () => { el.remove(); reject(new Error('No se pudo descargar el analizador. Revisa la conexión.')); };
    document.head.append(el);
  });
}

function load() {
  ready ??= (async () => {
    const w = /** @type {any} */ (window);
    if (!w.Pose) await script();
    const pose = new w.Pose({ locateFile: (file) => BASE + file });
    pose.setOptions({ modelComplexity: 1, smoothLandmarks: true, enableSegmentation: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    pose.onResults((results) => { current = results.poseLandmarks ?? null; });
    await withTimeout(pose.initialize(), 90000, 'El analizador no arranca en este móvil o la descarga va muy lenta.');
    return pose;
  })().catch((error) => { ready = null; throw error; });
  return ready;
}

const once = (el, name, ms) => new Promise((resolve) => {
  const done = () => { clearTimeout(timer); el.removeEventListener(name, done); resolve(undefined); };
  const timer = setTimeout(done, ms);
  el.addEventListener(name, done);
});

async function seek(video, t) {
  const seeked = once(video, 'seeked', 4000);
  video.currentTime = t;
  await seeked;
}

/** Duración real; algunos vídeos grabados en el navegador no la traen hasta saltar al final. */
async function duration(video) {
  if (video.readyState < 1) await once(video, 'loadedmetadata', 8000);
  if (video.duration === Infinity) {
    await seek(video, 1e7);
    if (video.duration === Infinity) await once(video, 'durationchange', 2000);
  }
  return Number.isFinite(video.duration) ? video.duration : 0;
}

/** Dibuja el fotograma actual reducido (las coordenadas de los puntos van referidas a este tamaño). */
export function grab(video, canvas) {
  const scale = Math.min(1, LONG_SIDE / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.round(video.videoWidth * scale), height = Math.round(video.videoHeight * scale);
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  canvas.getContext('2d').drawImage(video, 0, 0, width, height);
}

/** @type {Promise<unknown>} */
let queue = Promise.resolve();

/**
 * Lee el vídeo a `fps` fotogramas por segundo y devuelve los puntos de los que tienen persona.
 * Los análisis van de uno en uno: el detector no admite dos a la vez.
 * @returns {Promise<{frames: {t: number, p: number[][]}[], total: number, cut: boolean} | null>} null si se cancela
 */
export function extract(video, options) {
  const run = queue.then(() => (options.cancelled() ? null : read(video, options)));
  // Si el detector falla (p. ej., el móvil le quita la memoria gráfica), la próxima vez se crea de nuevo.
  queue = run.catch(() => { ready?.then((pose) => pose.close?.()).catch(() => {}); ready = null; });
  return run;
}

async function read(video, { fps, seconds, onProgress, cancelled }) {
  video.pause();
  const pose = await load();
  if (cancelled()) return null;
  const length = await duration(video);
  if (!length || !video.videoWidth) throw new Error('No puedo leer este vídeo. Prueba con otro.');
  const total = Math.max(1, Math.floor(Math.min(length, seconds) * fps));
  const canvas = document.createElement('canvas');
  const frames = [];
  pose.reset();
  for (let i = 0; i < total; i += 1) {
    if (cancelled()) return null;
    const t = i / fps + 0.001;
    await seek(video, t);
    grab(video, canvas);
    current = null;
    await withTimeout(pose.send({ image: canvas }), 30000, 'El análisis se ha parado. Vuelve a intentarlo.');
    if (current) frames.push({ t, p: current.map((l) => [l.x * canvas.width, l.y * canvas.height, l.visibility ?? 0]) });
    onProgress((i + 1) / total);
  }
  return { frames, total, cut: length > seconds + 0.5 };
}

export { seek };
