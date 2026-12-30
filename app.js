import { judge, tally, checklist, RULES, LIMIT_MS, KNEE } from './juiz.js';
import { loadPose } from './pose.js';
import { openVideo, readRange, FPS } from './leitor.js';
import { db, save, merge, best } from './store.js';

const $ = (id) => document.getElementById(id);
const set = db.settings;
const video = $('video');
const STEP = 1000 / FPS;
const NO_START_MS = 180000; // sem nenhuma repetição em 3 minutos, para de procurar
const TAIL_MS = 1500;
const VIEW = { lado: 'De lado', frente: 'De frente', diagonal: 'Na diagonal' };
const STATUS = { valida: 'Válida', duvidosa: 'Para conferir', invalida: 'Não contou', incompleta: 'Incompleta' };

const show = (id, on) => { $(id).hidden = !on; };
const text = (id, t) => { const el = $(id); if (el.textContent !== String(t)) el.textContent = t; };
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids.filter((k) => k !== '')); return el; };
const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* ---------- estado ---------- */
let clips = []; // até dois vídeos: { url, frames, width, height, dur, startMs, result, calls }
let shown = 0; // vídeo na tela
let current = null; // registro no histórico
let job = null; // análise em andamento

/* ---------- voz e tela acesa ---------- */
function unlockVoice() { // o iPhone só libera a voz dentro de um toque
  if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
}
function say(words) {
  if (!set.voice || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(words));
  u.lang = 'pt-BR'; u.rate = 1.3;
  speechSynthesis.speak(u);
}
let wake = null;
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; } }
function letSleep() { wake?.release().catch(() => {}); wake = null; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && job) keepAwake(); });

/* ---------- análise ---------- */
function explain(err) {
  if (err?.message === 'ia') return 'A IA não carregou. Na primeira vez ela precisa de internet. Conecte e tente de novo.';
  if (err?.message === 'formato') {
    return 'Este navegador não conseguiu abrir o vídeo. Tente outro arquivo ou use o Chrome (Android) ou o Safari (iPhone).\n'
      + 'No iPhone: Ajustes → Câmera → Formatos → Mais Compatível, e grave de novo.\n'
      + 'No Android: nas configurações da câmera, desligue “vídeo de alta eficiência” (HEVC).';
  }
  if (err?.message === 'demora') return 'O vídeo demorou demais para abrir. Feche outros aplicativos e tente de novo.';
  return 'Não consegui analisar este vídeo. Tente de novo ou escolha outro.';
}

function rejudge(clip) {
  const old = clip.result?.reps?.filter((r) => r.manual !== undefined) ?? [];
  const last = clip.frames[clip.frames.length - 1]?.t ?? 0;
  clip.result = judge(clip.frames, { width: clip.width, height: clip.height, startMs: clip.startMs });
  for (const r of clip.result.reps ?? []) { // mantém o que a pessoa já decidiu
    const same = old.find((o) => Math.abs(o.t0 - r.t0) < 300);
    if (same && r.status !== 'incompleta') r.manual = same.manual;
  }
  return last;
}

/** Lê o vídeo até completar um minuto depois do início (ou até o fim do arquivo). */
async function readClip(clip, signal) {
  const began = performance.now();
  const last = clip.dur - 40;
  let next = clip.frames.length ? clip.frames[clip.frames.length - 1].t + STEP : 0;
  const firstT = next;
  while (true) {
    const start = clip.startMs ?? clip.result?.autoStart;
    const goal = Math.min(last, start !== undefined ? start + LIMIT_MS + TAIL_MS : NO_START_MS);
    if (next > goal) break;
    const plan = Math.min(last, start !== undefined ? goal : next + LIMIT_MS);
    await readRange(video, {
      from: next, to: Math.min(goal, next + 4000), signal,
      onFrame: (f) => {
        clip.frames.push(f);
        drawBody(f, '#a3e635');
        const part = (f.t - firstT) / Math.max(1, plan - firstT);
        $('wBar').style.width = `${Math.min(99, part * 100)}%`;
        const left = ((performance.now() - began) * (1 - part)) / Math.max(part, 0.01) / 1000;
        if (part > 0.05) text('wInfo', `Faltam uns ${left > 90 ? `${Math.round(left / 60)} minutos` : `${Math.max(5, Math.ceil(left / 5) * 5)} segundos`}. Deixe esta tela aberta.`);
      },
    });
    next = clip.frames[clip.frames.length - 1].t + STEP;
    rejudge(clip);
  }
  rejudge(clip);
}

function setWorking(on) {
  show('working', on);
  show('transport', !on);
  show('result', !on);
  show('bClock', false); show('badge', false);
  show('tabs', !on && clips.length > 1);
  $('player').scrollIntoView({ block: 'start' });
}

async function work(task) {
  const mine = job = new AbortController();
  stopWatching();
  show('homeError', false); show('home', false); show('player', true);
  setWorking(true);
  $('wBar').style.width = '0'; text('wInfo', '');
  keepAwake();
  try {
    await task(mine.signal);
    return null;
  } catch (e) {
    return e;
  } finally {
    if (job === mine) job = null;
    letSleep();
  }
}

async function addVideo(file, second) {
  if (!file || job) return;
  const before = { clips, shown };
  if (!second) clips = [];
  const clip = { url: URL.createObjectURL(file), frames: [] };
  const err = await work(async (signal) => {
    text('wText', 'Abrindo o vídeo…');
    clip.dur = await openVideo(video, clip.url);
    clip.width = video.videoWidth; clip.height = video.videoHeight;
    if (signal.aborted) throw new DOMException('', 'AbortError');
    text('wText', 'Preparando a IA…');
    try { await loadPose(); } catch { throw new Error('ia'); }
    if (window.caches) keepAi().catch(() => {});
    text('wText', 'Analisando os movimentos…');
    await readClip(clip, signal);
  });
  const problem = err ? (err.name === 'AbortError' ? '' : explain(err)) : clip.result.error ? noResult(clip.result) : null;
  if (problem !== null) {
    URL.revokeObjectURL(clip.url);
    clips = before.clips; shown = before.shown;
    if (second) { await present(shown); if (problem) { text('secondText', problem); $('secondBox').scrollIntoView({ block: 'center' }); } return; }
    goHome(problem);
    return;
  }
  if (!second) {
    before.clips.forEach((c) => URL.revokeObjectURL(c.url));
    current = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now(), note: '' };
    $('note').value = '';
  }
  clips = [...clips, clip];
  await present(clips.length - 1);
}
function noResult(r) {
  if (r.error === 'sem-corpo') return 'Não encontrei uma pessoa neste vídeo. Confira se o corpo inteiro aparece, com boa luz.';
  return ['Encontrei a pessoa, mas não o meio sugado. Confira se ela começa em pé e se mãos e pés aparecem durante o movimento.', ...(r.filming ?? [])].join('\n');
}
function goHome(problem) {
  stopWatching();
  clips.forEach((c) => URL.revokeObjectURL(c.url));
  clips = []; current = null;
  video.removeAttribute('src'); video.load();
  show('player', false); show('result', false); show('home', true);
  show('homeError', !!problem); text('homeError', problem ?? '');
  scrollTo(0, 0);
}

/** Mostra um dos vídeos já analisados e o resultado. */
async function present(i) {
  shown = i;
  const clip = clips[i];
  setWorking(false);
  drawTabs(); drawResult(); storeCurrent();
  if (video.src !== clip.url) { try { await openVideo(video, clip.url); } catch { /* o resultado continua valendo */ } }
  $('seek').max = Math.round(clip.dur);
  goTo(clip.result.start);
}

/* ---------- assistir ao resultado ---------- */
let watching = 0;
let lastMs = 0;
const LINKS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const DOTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

function drawBody(f, color) {
  const c = $('overlay'), d = Math.min(2, devicePixelRatio || 1);
  const W = c.clientWidth, H = c.clientHeight;
  if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
  const g = c.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, W, H);
  if (!f?.p || !video.videoWidth) return;
  const k = Math.min(W / video.videoWidth, H / video.videoHeight);
  const w = video.videoWidth * k, h = video.videoHeight * k;
  const at = (p) => [(W - w) / 2 + p[0] * w, (H - h) / 2 + p[1] * h];
  g.strokeStyle = color; g.lineWidth = 3; g.lineCap = 'round';
  for (const [a, b] of LINKS) { g.beginPath(); g.moveTo(...at(f.p[a])); g.lineTo(...at(f.p[b])); g.stroke(); }
  g.fillStyle = '#fff';
  for (const j of DOTS) { g.beginPath(); g.arc(...at(f.p[j]), 2.5, 0, 7); g.fill(); }
}
function frameAt(frames, ms) {
  let a = 0, b = frames.length - 1;
  while (a < b) { const m = (a + b) >> 1; if (frames[m].t < ms) a = m + 1; else b = m; }
  if (a && Math.abs(frames[a - 1].t - ms) < Math.abs(frames[a].t - ms)) a -= 1;
  return Math.abs((frames[a]?.t ?? 1e9) - ms) < 200 ? frames[a] : null;
}
const COLOR = { valida: '#a3e635', duvidosa: '#fbbf24', incompleta: '#fbbf24', invalida: '#f87171' };
const mainFault = (r) => r.faults.find((f) => f.sev === 'falha') ?? r.faults.find((f) => f.sev === 'duvida');

/** Desenha o instante atual: esqueleto, cronômetro e contagem. */
function drawMoment(speak) {
  const clip = clips[shown];
  if (!clip?.result || job) return;
  const ms = video.currentTime * 1000, { reps, start, end } = clip.result, calls = clip.calls;
  const inside = reps.findIndex((r) => ms >= r.t0 && ms < r.t1);
  drawBody(frameAt(clip.frames, ms), inside >= 0 ? COLOR[calls[inside].status] : '#f2f5f0');
  if (document.activeElement !== $('seek') || !video.paused) $('seek').value = ms;
  show('bClock', true);
  text('bClock', ms < start - 50 ? 'Antes do início' : clock(Math.min(ms - start, LIMIT_MS)));

  let done = -1;
  reps.forEach((r, i) => { if (ms >= r.t1) done = i; });
  const over = ms >= start + LIMIT_MS;
  const call = calls[done];
  show('badge', ms >= start);
  text('bCount', call?.count ?? 0);
  const fault = done >= 0 && mainFault(reps[done]);
  text('bWord', over ? 'Tempo!' : !call ? 'Valendo!' : call.status === 'valida' ? '' : call.status === 'incompleta' ? 'Incompleta'
    : `${STATUS[call.status]}${fault ? `: ${RULES[fault.code].cue}` : ''}`);
  $('badge').className = `badge ${over ? '' : call?.status ?? ''}`;
  [...$('reps').children].forEach((li, i) => li.classList.toggle('now', i === inside));

  if (speak && ms > lastMs && ms - lastMs < 1500) {
    const cross = (t) => lastMs < t && ms >= t;
    if (cross(start + LIMIT_MS)) say('Tempo!');
    else if (cross(start)) say('Valendo!');
    else {
      const i = reps.findIndex((r) => cross(r.t1));
      if (i >= 0) {
        const { status, count } = calls[i], f = mainFault(reps[i]);
        const n = count || 'zero';
        const tip = reps[i].faults.find((x) => x.sev === 'dica');
        if (status === 'valida') say(tip ? `${n}. ${RULES[tip.code].cue}` : n);
        else if (status === 'invalida') say(`${n}. ${f ? RULES[f.code].cue : 'Não contou'}`);
        else if (status === 'duvidosa') say(`Conferir. ${f ? RULES[f.code].cue : ''}`);
      }
    }
  }
  lastMs = ms;
  if (!video.paused && ms > end + 1200) video.pause();
}
function watch() {
  const id = ++watching;
  const next = () => { if (id !== watching) return; drawMoment(true); if (!video.paused) requestAnimationFrame(next); };
  next();
}
function stopWatching() { watching++; video.pause(); if ('speechSynthesis' in window) speechSynthesis.cancel(); }
function goTo(ms) { video.currentTime = Math.max(0, ms) / 1000; lastMs = ms; }
video.addEventListener('play', () => { if (!job) { text('play', 'Pausar'); lastMs = video.currentTime * 1000 - 1; watch(); } });
video.addEventListener('pause', () => text('play', 'Assistir'));
video.addEventListener('seeked', () => { if (!job && video.paused) drawMoment(false); });
addEventListener('resize', () => { if (!job && video.paused) drawMoment(false); });

/* ---------- resultado ---------- */
// A contagem vem do melhor ângulo: de lado, depois diagonal, depois frente.
const mainClip = () => ['lado', 'diagonal', 'frente'].map((v) => clips.find((c) => c.result.view === v)).find(Boolean);

function drawTabs() {
  show('tabs', clips.length > 1);
  $('tabs').replaceChildren(...clips.map((c, i) => {
    const b = make('button', { textContent: VIEW[c.result.view], onclick: () => { if (i !== shown && !job) { stopWatching(); present(i); } } });
    b.setAttribute('aria-pressed', String(i === shown));
    return b;
  }));
}

function drawResult() {
  clips.forEach((c) => { Object.assign(c, { sum: tally(c.result.reps) }); c.calls = c.sum.calls; });
  const main = mainClip(), sum = main.sum, res = main.result;
  const total = sum.valid + sum.doubt, sec = Math.round((res.end - res.start) / 1000);
  const missing = set.goal - sum.valid;
  text('rValid', sum.valid); text('rDoubt', sum.doubt); text('rInvalid', sum.invalid);
  const pass = res.full && sum.valid >= set.goal;
  text('rVerdict', !res.full ? `${plural(sum.valid, 'repetição válida', 'repetições válidas')} em ${sec}s`
    : pass ? `Mínimo de ${set.goal} alcançado!`
    : total >= set.goal ? 'Depende das que faltam conferir'
    : `${missing === 1 ? 'Falta' : 'Faltam'} ${missing} para o mínimo de ${set.goal}`);
  $('rVerdict').className = `verdict ${pass || !res.full ? 'ok' : 'low'}`;
  text('rInfo', [
    clips.length > 1 ? `Contagem do vídeo ${VIEW[res.view].toLowerCase()}.` : '',
    res.full ? '' : 'O vídeo tem menos de 1 minuto depois do início, então não dá para comparar com o mínimo.',
    sum.incomplete ? 'A repetição que estava pela metade no fim não contou.' : '',
    res.view === 'frente' ? 'De frente não dá para conferir tronco, cotovelos e quadril. Junte um vídeo de lado para uma avaliação completa.' : '',
  ].filter(Boolean).join(' '));

  const clip = clips[shown], r = clip.result;
  text('fView', `Ângulo: ${VIEW[r.view].toLowerCase()}.${r.filming.length ? '' : ' Boa filmagem, corpo inteiro no quadro.'}`);
  $('fList').replaceChildren(...r.filming.map((t) => make('li', { textContent: t })));

  text('sText', clip.startMs === undefined
    ? `O app marcou o início em ${clock(r.start)} do vídeo, no primeiro movimento. Se der para ouvir o apito, leve o vídeo até ele e toque no botão.`
    : `Você marcou o início em ${clock(r.start)} do vídeo.`);
  show('startAuto', clip.startMs !== undefined);

  // Erros somados dos vídeos, do mais comum ao menos comum.
  const faults = {};
  clips.forEach((c) => Object.entries(c.sum.faults).forEach(([k, n]) => { if (k !== 'quadro') faults[k] = Math.max(faults[k] ?? 0, n); }));
  const tips = {}; // melhoram a técnica, mas não tiram a repetição
  clips.forEach((c) => c.result.reps.forEach((x) => x.faults.forEach((f) => { if (f.sev === 'dica') tips[f.code] = (tips[f.code] ?? 0) + 1; })));
  const order = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
  const rows = [...order(faults), ...order(tips)];
  $('focus').replaceChildren(...(rows.length ? rows.map(([code, n]) => make('p', {},
    make('span', {}, RULES[code].bad, make('small', { textContent: RULES[code].tip })),
    make('b', { textContent: `${n}×${tips[code] ? ' (dica)' : ''}` })))
    : [make('span', { className: 'note', textContent: 'Nenhum erro encontrado no que este ângulo mostra.' })]));

  drawReps(clip); drawRules(); drawSecond();
}

function drawReps(clip) {
  $('reps').replaceChildren(...clip.result.reps.map((r, i) => {
    const { status, count } = clip.calls[i];
    const f = mainFault(r);
    const li = make('li', { className: status });
    const open = make('button', { className: 'open' },
      make('b', { textContent: status === 'valida' || status === 'invalida' ? count : '?' }),
      make('span', {}, STATUS[status], make('small', {
        textContent: r.manual !== undefined ? 'Decisão sua' : status === 'valida' && r.faults.length ? `Dica: ${RULES[r.faults[0].code].cue.toLowerCase()}` : f ? RULES[f.code].bad : status === 'incompleta' ? 'Não fechou antes do fim' : 'Sem erros no que dá para ver' })),
      make('time', { textContent: clock(r.t0 - clip.result.start) }));
    open.onclick = () => { video.pause(); goTo(r.manual === undefined && f && !['tronco', 'bracos', 'sentido', 'pes-juntos', 'cabeca-baixa', 'cabeca-virada'].includes(f.code) ? r.hold : f ? r.t1 : r.t0); if (!li.querySelector('.more')) expand(li, clip, r); };
    li.append(open);
    return li;
  }));
}
function expand(li, clip, r) {
  document.querySelector('.reps .more')?.remove();
  const more = make('div', { className: 'more' });
  for (const f of r.faults) {
    const rule = RULES[f.code];
    more.append(make('div', {}, make('b', { textContent: `${rule.bad}${f.sev === 'duvida' ? ' (na dúvida)' : f.sev === 'dica' ? ' (dica)' : ''}. ` }), rule.tip,
      make('i', { textContent: rule.item ? ` Edital, ${rule.item}.` : '' })));
  }
  if (r.knee) more.append(make('i', { textContent: `Joelho no apoio: ${r.knee}° (180° é a perna totalmente reta; o app aceita a partir de ${clip.result.view === 'diagonal' ? KNEE.ok - 8 : KNEE.ok}°).` }));
  if (r.lean !== null && r.status !== 'incompleta') more.append(make('i', { textContent: `Tronco ao fechar: ${r.lean}° de inclinação (0° é reto; o app aceita até 12°).` }));
  const choose = (v) => {
    r.manual = r.manual === v ? undefined : v;
    const i = clip.result.reps.indexOf(r);
    drawResult(); storeCurrent(); drawMoment(false);
    expand($('reps').children[i], clip, r);
  };
  const row = make('div', { className: 'row' },
    make('button', { className: 'chip', textContent: 'Ver esta', onclick: () => { goTo(r.t0); video.play(); } }));
  if (r.status !== 'incompleta') {
    for (const [v, name] of [[true, 'Contar'], [false, 'Não contar']]) {
      const b = make('button', { className: 'chip', textContent: name, onclick: () => choose(v) });
      b.setAttribute('aria-pressed', String(r.manual === v));
      row.append(b);
    }
  }
  more.append(row); li.append(more);
}

function drawRules() {
  const lists = clips.map((c) => checklist(c.result));
  const rank = { falha: 2, duvida: 1, ok: 0 };
  $('rules').replaceChildren(...Object.entries(RULES).filter(([, r]) => r.views.length).map(([code, rule]) => {
    const got = lists.map((l) => l[code]).filter(Boolean).sort((a, b) => rank[b.state] - rank[a.state])[0];
    const words = !got ? 'Não deu para ver' : got.state === 'ok' ? 'Certo' : got.state === 'falha' ? `Erro em ${got.n} de ${got.of}` : `${['joelhos', 'joelho-bracos'].includes(code) ? 'Melhorar' : 'Conferir'} ${got.n} de ${got.of}`;
    const small = got ? (rule.item ? `Edital, ${rule.item}` : 'Técnica de treino, não está no edital') : clips.some((c) => rule.views.includes(c.result.view)) ? 'O vídeo não mostrou bem esse momento' : `Precisa de um vídeo ${rule.views[0] === 'frente' ? 'de frente' : 'de lado'}`;
    return make('li', {}, make('span', {}, rule.name, make('small', { textContent: small })), make('b', { className: got?.state ?? 'nada', textContent: words }));
  }));
}
function drawSecond() {
  const one = clips.length === 1, view = clips[0].result.view;
  show('secondBox', one);
  if (!one) return;
  text('secondTitle', view === 'frente' ? 'Juntar vídeo de lado' : 'Juntar vídeo de frente');
  text('secondText', view === 'frente' ? 'Ele mostra tronco, cotovelos, quadril e a ordem mãos e pés.' : 'Ele mostra pés juntos, joelhos e mãos por fora das pernas. Pode ser de outra série.');
}

function storeCurrent() {
  if (!current) return;
  const { result, sum } = mainClip();
  const row = { ...current, valid: sum.valid, doubt: sum.doubt, invalid: sum.invalid, faults: sum.faults, view: result.view, full: result.full, sec: Math.min(60, Math.max(1, Math.round((result.end - result.start) / 1000))) };
  const i = db.sessions.findIndex((s) => s.id === row.id);
  if (i >= 0) db.sessions[i] = row; else db.sessions.unshift(row);
  text('rSaved', save() ? 'Resultado salvo no histórico. O vídeo não fica guardado no app.' : 'Não consegui guardar neste aparelho (memória cheia ou aba anônima).');
  drawHistory();
}

/* ---------- histórico ---------- */
const when = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
function drawHistory() {
  const top = best();
  text('heroBest', top || '—'); text('heroGoal', set.goal);
  show('hEmpty', !db.sessions.length);
  $('hList').replaceChildren(...db.sessions.map((s) => {
    const del = make('button', { className: 'chip', textContent: 'Apagar' });
    del.setAttribute('aria-label', `Apagar análise de ${when.format(s.at)}`);
    del.onclick = () => {
      if (!del.classList.contains('sure')) {
        del.classList.add('sure'); del.textContent = 'Confirmar'; del.setAttribute('aria-label', 'Confirmar apagar');
        setTimeout(() => { if (del.isConnected) drawHistory(); }, 4000);
        return;
      }
      db.sessions = db.sessions.filter((x) => x.id !== s.id);
      if (current?.id === s.id) { current = null; text('rSaved', 'Apagado do histórico.'); }
      save(); drawHistory();
    };
    const extra = [when.format(s.at), VIEW[s.view].toLowerCase(), s.doubt ? `${s.doubt} para conferir` : '', s.invalid ? plural(s.invalid, 'inválida', 'inválidas') : '', s.note];
    return make('li', {}, make('b', { textContent: s.valid }),
      make('div', {}, `${s.valid === 1 ? 'válida' : 'válidas'} em ${s.sec}s${s.full && s.valid && s.valid === top ? ' · recorde' : ''}`, make('small', { textContent: extra.filter(Boolean).join(' · ') })), del);
  }));
}

/* ---------- botões ---------- */
let pickSecond = false;
const pick = (second) => { if (job) return; unlockVoice(); pickSecond = second; $('file').click(); };
$('pick').onclick = () => pick(false);
$('second').onclick = () => pick(true);
$('again').onclick = () => goHome();
$('file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; addVideo(f, pickSecond); };
$('cancel').onclick = () => job?.abort();
$('play').onclick = () => {
  if (!video.paused) { video.pause(); return; }
  unlockVoice();
  const { start, end } = clips[shown].result;
  if (video.currentTime * 1000 >= end) goTo(start - 500);
  video.play().catch(() => {});
};
$('slow').onclick = () => {
  const on = video.playbackRate === 1;
  video.defaultPlaybackRate = video.playbackRate = on ? 0.5 : 1;
  $('slow').setAttribute('aria-pressed', String(on));
};
$('seek').oninput = (e) => { video.pause(); goTo(Number(e.target.value)); };

async function moveStart(ms) {
  const clip = clips[shown], old = clip.startMs, oldResult = clip.result;
  if (job) return;
  clip.startMs = ms;
  rejudge(clip);
  const last = clip.frames[clip.frames.length - 1].t;
  if (last < Math.min(clip.dur - 100, (clip.startMs ?? clip.result.autoStart) + LIMIT_MS)) {
    const err = await work((signal) => { text('wText', 'Analisando o trecho que faltava…'); return readClip(clip, signal); });
    if (err) { clip.startMs = old; rejudge(clip); }
  }
  let warn = '';
  if (clip.result.error) { clip.startMs = old; clip.result = oldResult; }
  else if (!clip.result.reps.length) { clip.startMs = old; clip.result = oldResult; warn = 'Não há repetições depois desse ponto. Mantive o início anterior.'; }
  const at = video.currentTime * 1000;
  await present(shown);
  if (warn) { text('sText', warn); goTo(at); }
}
$('startHere').onclick = () => { video.pause(); moveStart(video.currentTime * 1000); };
$('startAuto').onclick = () => { video.pause(); moveStart(undefined); };
$('note').oninput = (e) => { if (current) { current.note = e.target.value.trim(); storeCurrent(); } };

const drawGoal = () => $('goal').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === set.goal)));
$('goal').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; set.goal = Number(b.dataset.v); save(); drawGoal(); drawHistory(); };
drawGoal();
$('voice').checked = !!set.voice;
$('voice').onchange = (e) => { set.voice = e.target.checked; save(); };

/* ---------- cópia do histórico ---------- */
$('export').onclick = () => {
  const a = make('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ app: 'meio-sugado-video', sessions: db.sessions }, null, 1)], { type: 'application/json' })),
    download: `meio-sugado-video-historico-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$('import').onclick = () => $('importFile').click();
$('importFile').onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'meio-sugado-video' || !Array.isArray(data.sessions)) throw new Error('formato');
    const n = merge(data.sessions); save(); drawHistory();
    text('hMsg', n ? `${plural(n, 'análise recuperada', 'análises recuperadas')}.` : 'Essa cópia não tem análises novas.');
  } catch { text('hMsg', 'Esse arquivo não é uma cópia do histórico deste app.'); }
};

/* ---------- instalar e usar sem internet ---------- */
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installer = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; show('install', true); });
addEventListener('appinstalled', () => show('install', false));
if (isApple && !installed) show('install', true);
$('install').onclick = async () => {
  if (installer) { installer.prompt(); await installer.userChoice; installer = null; show('install', false); return; }
  text('installHelp', 'No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.');
  show('installHelp', $('installHelp').hidden);
};
navigator.storage?.persist?.().catch(() => {});

drawHistory();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Já baixa a IA, para a análise funcionar sem internet.
  navigator.serviceWorker.ready.then(() => { if (!navigator.connection?.saveData) return loadPose().then(keepAi); }).catch(() => {});
}
/** Na primeira visita a IA pode ser baixada antes de o modo sem internet assumir: confere se ficou guardada. */
async function keepAi() {
  const files = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('/vendor/'));
  const cache = await caches.open('msv-vendor-1'); // o mesmo nome de VENDOR em sw.js
  for (const f of new Set(files)) if (!(await cache.match(f))) await cache.add(f);
  show('offline', true);
}
