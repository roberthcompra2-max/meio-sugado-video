// Abre o vídeo escolhido e percorre quadro a quadro, sem depender da velocidade do celular.
import { detect } from './pose.js';

export const FPS = 15;
const MAX_SIDE = 960;
const canvas = document.createElement('canvas');
const tiny = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });

const event = (el, name, ms) => new Promise((ok, fail) => {
  const done = (fn, v) => { clearTimeout(t); el.removeEventListener(name, good); el.removeEventListener('error', bad); fn(v); };
  const good = () => done(ok);
  const bad = () => done(fail, new Error('formato'));
  const t = setTimeout(() => done(fail, new Error('demora')), ms);
  el.addEventListener(name, good); el.addEventListener('error', bad);
});
const visible = () => (document.hidden
  ? new Promise((ok) => document.addEventListener('visibilitychange', function f() {
    if (!document.hidden) { document.removeEventListener('visibilitychange', f); ok(); }
  }))
  : null);

export async function openVideo(el, src) {
  el.removeAttribute('src'); el.load();
  el.muted = true; el.playsInline = true; el.preload = 'auto';
  const meta = event(el, 'loadedmetadata', 30000);
  el.src = src;
  await meta;
  if (!el.videoWidth) throw new Error('formato');
  if (!Number.isFinite(el.duration)) { // vídeos gravados por sites (como o primeiro app) vêm sem duração
    const d = event(el, 'seeked', 30000);
    el.currentTime = 1e7;
    await d;
    if (!Number.isFinite(el.duration)) throw new Error('formato');
  }
  // O iPhone só entrega quadros depois de tocar uma vez.
  try { await el.play(); } catch { /* segue mesmo assim */ }
  el.pause();
  return el.duration * 1000;
}

async function seek(el, ms) {
  const t = ms / 1000;
  if (Math.abs(el.currentTime - t) < 0.001 && el.readyState >= 2 && !el.seeking) return;
  for (let tries = 0; ; tries++) {
    await visible();
    const got = event(el, 'seeked', 8000);
    el.currentTime = t;
    try { await got; return; } catch (e) {
      if (e.message === 'formato' || tries >= 2) throw e;
    }
  }
}

/** Analisa de `from` até `to` (ms) e entrega cada quadro em onFrame. */
export async function readRange(el, { from, to, signal, onFrame }) {
  const k = Math.min(1, MAX_SIDE / Math.max(el.videoWidth, el.videoHeight));
  canvas.width = Math.round(el.videoWidth * k);
  canvas.height = Math.round(el.videoHeight * k);
  const g = canvas.getContext('2d');
  const step = 1000 / FPS;
  let lastLight = 0, light = null;
  for (let t = from; t <= to; t += step) {
    if (signal?.aborted) throw new DOMException('cancelado', 'AbortError');
    await seek(el, t);
    g.drawImage(el, 0, 0, canvas.width, canvas.height);
    if (light === null || t - lastLight > 1000) {
      const c = tiny.getContext('2d', { willReadFrequently: true });
      c.drawImage(canvas, 0, 0, 32, 32);
      const d = c.getImageData(0, 0, 32, 32).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
      light = Math.round(sum / 1024); lastLight = t;
    }
    onFrame({ t, light, ...(await detect(canvas, step) ?? { p: null, w: null }) });
    if (Math.round(t / step) % 4 === 0) await new Promise((r) => setTimeout(r)); // deixa a tela respirar
  }
}
