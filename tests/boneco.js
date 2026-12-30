// Boneco simulado, de lado e de frente, em "troncos" (T = 1). y cresce para cima; chão = 0.
export const ASPECT = 16 / 9;
export const LADO = {
  sentido: { head: [0.05, 3.2], sh: [0, 2.75], el: [0, 2.2], wr: [0.05, 1.65], hi: [0, 1.75], kn: [0, 0.95], an: [0, 0.12] },
  alto: { head: [0.05, 3.2], sh: [0, 2.75], el: [0.05, 3.3], wr: [0.05, 3.85], hi: [0, 1.75], kn: [0, 0.95], an: [0, 0.12] },
  agachado: { head: [1.1, 1.35], sh: [0.7, 1.05], el: [0.72, 0.55], wr: [0.72, 0.06], hi: [-0.25, 0.75], kn: [0.66, 0.72], an: [0, 0.12] },
  joelhoAtras: { head: [1.1, 1.45], sh: [0.7, 1.15], el: [0.72, 0.6], wr: [0.72, 0.06], hi: [-0.35, 1.0], kn: [0.2, 0.68], an: [-0.1, 0.12] },
  semMaos: { head: [0.8, 2.1], sh: [0.5, 1.7], el: [0.7, 1.4], wr: [0.9, 1.2], hi: [-0.35, 1.05], kn: [0.35, 0.75], an: [0, 0.12] },
  pulo: { head: [1.1, 1.6], sh: [0.72, 1.3], el: [0.72, 1.0], wr: [0.72, 0.8], hi: [-0.24, 1.0], kn: [-0.9, 0.7], an: [-1.5, 0.3] },
  apoio: { head: [1.1, 1.45], sh: [0.72, 1.12], el: [0.72, 0.6], wr: [0.72, 0.06], hi: [-0.24, 0.84], kn: [-1.05, 0.5], an: [-1.8, 0.18] },
  cotovelo: { head: [1.1, 0.9], sh: [0.72, 0.62], el: [0.3, 0.55], wr: [0.72, 0.06], hi: [-0.26, 0.45], kn: [-1.05, 0.3], an: [-1.8, 0.18] },
  caido: { head: [1.1, 1.45], sh: [0.72, 1.12], el: [0.72, 0.6], wr: [0.72, 0.06], hi: [-0.15, 0.34], kn: [-1.0, 0.27], an: [-1.8, 0.2] },
  quadrilAlto: { head: [1.1, 1.2], sh: [0.72, 1.05], el: [0.74, 0.55], wr: [0.76, 0.06], hi: [-0.12, 1.45], kn: [-0.85, 0.85], an: [-1.5, 0.18] },
  joelho: { head: [1.1, 1.45], sh: [0.72, 1.12], el: [0.72, 0.6], wr: [0.72, 0.06], hi: [-0.24, 0.8], kn: [-0.75, 0.2], an: [-1.45, 0.45] },
  curvado: { head: [0.85, 2.65], sh: [0.62, 2.53], el: [0.55, 2.05], wr: [0.5, 1.55], hi: [0, 1.75], kn: [0, 0.95], an: [0, 0.12] },
};
// De frente: [metade da largura, altura]. flat: corpo esticado para longe da câmera.
const FRENTE = {
  sentido: { sh: [0.33, 2.75], el: [0.38, 2.2], wr: [0.38, 1.65], hi: [0.2, 1.75], kn: [0.12, 0.95], an: [0.09, 0.12] },
  agachado: { sh: [0.33, 1.1], el: [0.4, 0.6], wr: [0.42, 0.04], hi: [0.2, 0.9], kn: [0.22, 0.75], an: [0.12, 0.12] },
  apoio: { sh: [0.33, 1.1], el: [0.38, 0.6], wr: [0.42, 0.04], hi: [0.2, 0.85], kn: [0.15, 0.55], an: [0.1, 0.3], flat: true },
};
const KEYS = ['sh', 'el', 'wr', 'hi', 'kn', 'an'];
const mix = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => (!Array.isArray(a[k]) ? [k, a[k]] : [k, a[k].map((v, i) => v + ((b[k] ?? a[k])[i] - v) * t)])));

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };

export function frame(pose, t, { T = 0.22, flip = 1, noise = 0.004, front = false, shift = 0, vis = 0.95 } = {}) {
  const p = Array.from({ length: 33 }, () => [0.5, 0.5, 0.9]);
  const put = (i, x, y, v = vis) => { p[i] = [0.5 + shift + (x * T) / ASPECT + rnd() * noise, 0.95 - y * T + rnd() * noise, v]; };
  KEYS.forEach((k, j) => {
    const i = [11, 13, 15, 23, 25, 27][j], [x, y] = pose[k];
    if (front) { put(i, x, y); put(i + 1, -x, y); } else { put(i, flip * (x + 0.4), y); put(i + 1, flip * (x + 0.45), y, Math.min(0.5, vis)); }
  });
  if (front) put(0, 0, pose.sh[1] + 0.45); else put(0, flip * (pose.head[0] + 0.4), pose.head[1]);
  // Pontos em profundidade: esticado ou dobrado.
  const w = Array.from({ length: 33 }, () => [0, 0, 0]);
  for (const d of [0, 1]) {
    w[11 + d] = [0, 0, 0]; w[23 + d] = [0, 0, 0.5];
    if (pose.flat) { w[25 + d] = [0, 0.05, 0.9]; w[27 + d] = [0, 0.1, 1.3]; } else { w[25 + d] = [0, 0, 0.1]; w[27 + d] = [0, 0.4, 0.3]; }
  }
  // Rosto: olhar 20 graus abaixo do horizonte é o normal de quem olha para a frente.
  const down = ((pose.down ?? 20) * Math.PI) / 180, turn = ((pose.turn ?? 0) * Math.PI) / 180;
  w[11][0] = 0.15; w[12][0] = -0.15;
  w[7] = [0.07, -0.6, 0]; w[8] = [-0.07, -0.6, 0];
  w[0] = [0.1 * Math.cos(down) * Math.sin(turn), -0.6 + 0.1 * Math.sin(down), -0.1 * Math.cos(down) * Math.cos(turn)];
  return { t, light: 120, p, w };
}

/** Monta uma série. Cada passo é um nome de pose, ou [pose, segundos parado]. */
export function perform(steps, { fps = 15, hold = 0.2, move = 0.22, from = 0, poses, ...o } = {}) {
  const P = { ...(o.front ? FRENTE : LADO), ...poses }, out = [];
  let t = from;
  const push = (pose) => { out.push(frame(pose, t, o)); t += 1000 / fps; };
  steps.forEach((s, i) => {
    const [name, sec] = Array.isArray(s) ? s : [s, hold];
    if (i) {
      const prev = [steps[i - 1]].flat()[0], n = Math.max(1, Math.round(move * fps));
      for (let f = 1; f < n; f++) push(mix(P[prev], P[name], f / n));
    }
    for (let f = 0; f < Math.max(1, Math.round(sec * fps)); f++) push(P[name]);
  });
  return out;
}
export const REP = ['agachado', 'apoio', 'agachado', 'sentido'];
export const META = { width: 1600, height: 900 };
export const front = FRENTE;
