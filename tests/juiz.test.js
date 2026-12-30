import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, tally, checklist, RULES } from '../juiz.js';
import { perform, REP, META, front, LADO } from './boneco.js';

const run = (steps, o, meta) => judge(perform([['sentido', 1], ...steps], o), { ...META, ...meta });
const statuses = (r) => r.reps.map((x) => x.status);
const codes = (rep, sev = 'falha') => rep.faults.filter((f) => f.sev === sev).map((f) => f.code);

test('conta repetições certas em vários ritmos, lados e distâncias', () => {
  for (const fps of [12, 15]) for (const flip of [1, -1]) for (const T of [0.14, 0.22]) for (const hold of [0.1, 0.2, 0.4]) {
    const r = run([...REP, ...REP, ...REP], { fps, flip, T, hold, noise: 0.003 });
    assert.equal(r.view, 'lado');
    assert.deepEqual(statuses(r), ['valida', 'valida', 'valida'], JSON.stringify({ fps, flip, T, hold, f: r.reps.map((x) => x.faults) }));
  }
});
for (const [name, steps, code] of [
  ['cotovelo dobrado', ['agachado', ['cotovelo', 0.3], 'agachado', 'sentido'], 'cotovelo'],
  ['quadril caído', ['agachado', ['caido', 0.3], 'agachado', 'sentido'], 'quadril-baixo'],
  ['quadril alto', ['agachado', ['quadrilAlto', 0.3], 'agachado', 'sentido'], 'quadril-alto'],
  ['joelhos dobrados', ['agachado', ['joelho', 0.3], 'agachado', 'sentido'], 'joelho'],
  ['sem apoio', ['agachado', 'agachado', 'sentido'], 'apoio'],
  ['pulo sem mãos', ['semMaos', ['pulo', 0.25], 'apoio', 'agachado', 'sentido'], 'maos'],
  ['tronco curvado', ['agachado', 'apoio', 'agachado', ['curvado', 0.3], 'agachado', 'apoio', 'agachado', 'sentido'], 'tronco'],
  ['braços para cima', ['agachado', 'apoio', 'agachado', 'alto', 'agachado', 'apoio', 'agachado', 'sentido'], 'bracos'],
]) {
  test(`erro isolado: ${name}`, () => {
    const r = run([...REP, ...steps, ...REP]);
    assert.equal(r.reps[0].status, 'valida', JSON.stringify(r.reps[0].faults));
    assert.equal(r.reps[1].status, 'invalida');
    assert.ok(codes(r.reps[1]).includes(code), JSON.stringify(r.reps[1].faults));
    assert.equal(r.reps.at(-1).status, 'valida', JSON.stringify(r.reps.at(-1).faults));
  });
}
test('apoio longo que afunda o quadril e depois sobe demais não passa pela média', () => {
  const r = run(['agachado', ['caido', 0.8], ['quadrilAlto', 0.8], 'agachado', 'sentido']);
  assert.ok(codes(r.reps[0]).includes('quadril-baixo') && codes(r.reps[0]).includes('quadril-alto'), JSON.stringify(r.reps[0].faults));
});
test('levantar sem trazer os pés', () => {
  const r = run([...REP, 'agachado', 'apoio', 'curvado', 'sentido', ...REP], { move: 0.5 });
  assert.ok(codes(r.reps[1]).includes('volta'), JSON.stringify(r.reps[1].faults));
});
test('dois apoios sem ficar em pé: a primeira não fecha, a segunda vale', () => {
  const meia = { head: [0.8, 2.2], sh: [0.6, 1.75], el: [0.65, 1.3], wr: [0.7, 0.85], hi: [-0.2, 1.15], kn: [0.3, 0.75], an: [0, 0.12] };
  const r = run([...REP, 'agachado', 'apoio', 'agachado', 'meia', 'agachado', 'apoio', 'agachado', 'sentido'], { poses: { meia } });
  assert.deepEqual(statuses(r), ['valida', 'invalida', 'valida'], JSON.stringify(r.reps.map((x) => x.faults)));
  assert.deepEqual(codes(r.reps[1]), ['sentido']);
});
test('o tempo começa no primeiro movimento e a marca pode mudar', () => {
  const r = run([...REP, ...REP]);
  assert.ok(Math.abs(r.start - 1000) < 200, String(r.start));
  const later = run([...REP, ...REP], {}, { startMs: r.reps[1].t0 - 100 });
  assert.equal(later.reps.length, 1);
});
test('repetição que fecha depois de 60 s não conta', () => {
  const steps = [];
  for (let i = 0; i < 46; i++) steps.push(...REP);
  const r = run(steps);
  assert.ok(r.full);
  assert.equal(r.reps.at(-1).status, 'incompleta');
  assert.ok(r.reps.slice(0, -1).every((x) => x.status === 'valida' && x.t1 <= r.start + 60000));
  assert.equal(tally(r.reps).valid, r.reps.length - 1);
});
test('vídeo que acaba no meio da repetição', () => {
  const r = run([...REP, 'agachado', 'apoio']);
  assert.deepEqual(statuses(r), ['valida', 'incompleta']);
  assert.equal(r.full, false);
});
test('contagem como a da banca: repete o último número e começa em zero', () => {
  const ruim = ['agachado', ['cotovelo', 0.3], 'agachado', 'sentido'];
  const r = run([...ruim, ...REP, ...ruim, ...REP]);
  assert.deepEqual(tally(r.reps).calls.map((c) => c.count), [0, 1, 1, 2]);
  r.reps[0].manual = true;
  assert.equal(tally(r.reps).valid, 3);
});
test('corpo mal visível vira dúvida, nunca condenação', () => {
  const r = run(['agachado', ['cotovelo', 0.3], 'agachado', 'sentido'], { vis: 0.3 });
  assert.equal(r.reps[0].status, 'duvidosa');
  assert.ok(codes(r.reps[0], 'duvida').includes('quadro'));
});
test('pés fora do quadro no apoio viram dúvida e aviso de filmagem', () => {
  const r = run([...REP, ...REP], { shift: -0.36 });
  assert.ok(r.reps.every((x) => x.status !== 'invalida'), JSON.stringify(r.reps.map((x) => x.faults)));
  assert.ok(r.filming.some((f) => /saiu do quadro/.test(f)));
});
test('abaixar sem fazer o exercício não é repetição', () => {
  const r = run(['semMaos', ['sentido', 0.5], ...REP]);
  assert.equal(r.reps.length, 1);
});
test('sem pessoa ou sem exercício', () => {
  assert.equal(judge([], META).error, 'sem-corpo');
  assert.equal(run([['sentido', 2]]).error, 'sem-exercicio');
});

const F = (steps, poses) => judge(perform([['sentido', 1], ...steps], { front: true, poses, noise: 0.002 }), META);
test('de frente: série certa, e regras de lado ficam sem resposta', () => {
  const r = F([...REP, ...REP]);
  assert.equal(r.view, 'frente');
  assert.deepEqual(statuses(r), ['valida', 'valida'], JSON.stringify(r.reps.map((x) => x.faults)));
  const c = checklist(r);
  assert.equal(c['quadril-baixo'], null);
  assert.equal(c.fora.state, 'ok');
});
test('de frente: joelhos por fora dos braços, e pés arrumados só depois', () => {
  const f = front;
  assert.ok(codes(F(REP, { agachado: { ...f.agachado, wr: [0.2, 0.04], kn: [0.42, 0.75], an: [0.22, 0.12] } }).reps[0]).includes('fora'));
  const r = F(['agachado', 'apoio', 'agachado', ['aberto', 1], ['sentido', 2]], { aberto: { ...f.sentido, an: [0.28, 0.12] } });
  assert.ok(codes(r.reps[0]).includes('pes-juntos'), JSON.stringify(r.reps[0].faults));
});
test('de frente: pés separados, mãos por dentro, joelhos abertos', () => {
  const f = front;
  assert.ok(codes(F(REP, { sentido: { ...f.sentido, an: [0.4, 0.12] } }).reps[0]).includes('pes-juntos'));
  assert.ok(codes(F(REP, { agachado: { ...f.agachado, wr: [0.05, 0.04], an: [0.25, 0.12] } }).reps[0]).includes('fora'));
  assert.ok(codes(F(REP, { agachado: { ...f.agachado, kn: [0.5, 0.75] } }).reps[0], 'dica').includes('joelhos'));
});
test('sentido: tronco reto, mãos na coxa e olhar para a frente', () => {
  const s = LADO.sentido;
  const inclinado = (g) => { // gira o tronco para a frente em volta do quadril
    const a = (g * Math.PI) / 180, giro = ([x, y]) => [x * Math.cos(a) + (y - 1.75) * Math.sin(a), 1.75 + (y - 1.75) * Math.cos(a) - x * Math.sin(a)];
    return { ...s, head: giro(s.head), sh: giro(s.sh), el: [giro(s.sh)[0], 2.15], wr: [giro(s.sh)[0] * 0.6, 1.62] };
  };
  for (const [pose, code, sev] of [
    [s, null, null], [inclinado(6), null, null], [inclinado(16), 'tronco', 'duvida'], [inclinado(28), 'tronco', 'falha'],
    [{ ...s, el: [0.1, 2.3], wr: [0.45, 1.75] }, 'bracos', 'duvida'], [{ ...s, el: [0.3, 2.3], wr: [0.75, 2.4] }, 'bracos', 'falha'],
    [{ ...s, down: 28 }, null, null], [{ ...s, down: 43 }, 'cabeca-baixa', 'duvida'], [{ ...s, down: 60 }, 'cabeca-baixa', 'falha'],
    [{ ...s, turn: 25 }, null, null], [{ ...s, turn: 50 }, 'cabeca-virada', 'duvida'], [{ ...s, turn: 80 }, 'cabeca-virada', 'falha'],
  ]) {
    const r = run([...REP, 'agachado', 'apoio', 'agachado', ['fim', 0.3], ...REP], { poses: { fim: pose }, noise: 0.002 });
    assert.deepEqual(r.reps[1].faults, code ? [{ code, sev }] : [], JSON.stringify([pose, r.reps[1]]));
    assert.equal(r.reps[0].status, 'valida');
  }
});
test('perna quase reta vale, meio dobrada fica para conferir, dobrada não conta', () => {
  const comJoelho = (graus) => { // dobra o joelho para baixo, com quadril e pé no lugar
    const d = 0.847 * Math.tan(((180 - graus) / 2 / 180) * Math.PI);
    return { head: [1.1, 1.45], sh: [0.72, 1.12], el: [0.72, 0.6], wr: [0.72, 0.06], hi: [-0.24, 0.84], kn: [-1.02 + 0.39 * d, 0.51 - 0.921 * d], an: [-1.8, 0.18] };
  };
  for (const [graus, sev] of [[175, null], [160, null], [151, null], [140, 'duvida'], [128, 'falha'], [115, 'falha']]) for (const flip of [1, -1]) {
    const r = run(['agachado', ['perna', 0.3], 'agachado', 'sentido'], { flip, noise: 0.002, poses: { perna: comJoelho(graus) } });
    assert.equal(r.reps[0].faults.find((f) => f.code === 'joelho')?.sev ?? null, sev, `${graus}: ${r.reps[0].knee}`);
  }
});
test('joelhos que não chegam entre os braços na volta: dica, sem tirar a repetição', () => {
  const r = run([...REP, 'agachado', 'apoio', 'joelhoAtras', 'sentido', ...REP]);
  assert.deepEqual(statuses(r), ['valida', 'valida', 'valida'], JSON.stringify(r.reps.map((x) => x.faults)));
  assert.deepEqual(r.reps.map((x) => codes(x, 'dica')), [[], ['joelho-bracos'], []]);
  assert.deepEqual(checklist(r)['joelho-bracos'], { state: 'duvida', n: 1, of: 3 });
});
test('o que o vídeo não mostrou não sai como certo', () => {
  const c = checklist(run([...REP, ...REP])); // de lado, o pé de trás fica tapado
  assert.equal(c['pes-tempo'], null);
  assert.equal(c.fora, null);
  assert.equal(c.cotovelo.state, 'ok');
  assert.equal(checklist(run(['agachado', 'agachado', 'sentido'])).cotovelo, null);
});
test('todas as regras têm texto', () => {
  for (const r of Object.values(RULES)) for (const k of ['name', 'bad', 'cue', 'tip']) assert.ok(r[k]);
});
