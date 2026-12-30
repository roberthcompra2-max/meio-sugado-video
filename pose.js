// Detector de corpo (MediaPipe), servido pelo próprio site: nada sai do aparelho.
const url = (p) => new URL(p, import.meta.url).href;
let ready = null;
let engine = null;
let onGpu = false;
let clock = 0; // o detector exige tempo sempre crescente, mesmo trocando de vídeo
let timed = 0;
let spent = 0;

async function build(delegate) {
  const { FilesetResolver, PoseLandmarker } = await import('./vendor/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(url('vendor'));
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: url('vendor/pose_full.task'), delegate },
    runningMode: 'VIDEO', numPoses: 1,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
}
export function loadPose() {
  ready ??= build('GPU').then((e) => { onGpu = true; return e; }).catch(() => build('CPU'))
    .then((e) => { engine = e; })
    .catch((err) => { ready = null; throw err; });
  return ready;
}
async function toCpu() {
  const old = engine;
  onGpu = false;
  engine = await build('CPU');
  try { old?.close(); } catch { /* já estava quebrado */ }
}

/** Lê um quadro. `stepMs` é quanto tempo do vídeo passou desde o quadro anterior. */
export async function detect(image, stepMs) {
  clock += Math.max(1, stepMs);
  const from = performance.now();
  let res;
  try {
    res = engine.detectForVideo(image, clock);
  } catch (err) {
    if (!onGpu) throw err;
    await toCpu(); // a placa de vídeo aceitou, mas falhou no uso
    res = engine.detectForVideo(image, ++clock);
  }
  if (onGpu && ++timed > 3) { // os primeiros quadros são sempre lentos
    spent += performance.now() - from;
    if (timed === 11 && spent / 8 > 200) await toCpu();
  }
  const lm = res.landmarks[0];
  if (!lm) return null;
  const r = (v) => Math.round(v * 1e4) / 1e4;
  return {
    p: lm.map((q) => [r(q.x), r(q.y), r(q.visibility ?? 0.5)]),
    w: res.worldLandmarks[0].map((q) => [r(q.x), r(q.y), r(q.z)]),
  };
}
