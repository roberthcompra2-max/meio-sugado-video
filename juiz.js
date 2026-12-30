// Juiz do meio sugado: recebe os pontos do corpo de cada quadro e avalia cada repetição
// pelo item 10.11.2 do Edital nº 1/2026 da PMMA. Não usa tela nem vídeo: dá para testar sozinho.
// Os limites em graus são escolha deste app; o edital não traz números.

export const LIMIT_MS = 60000;
/** Joelho no apoio, em graus: de ok para cima conta, abaixo de bad não conta. */
export const KNEE = { ok: 145, bad: 135 };
const L = { sh: 11, el: 13, wr: 15, hi: 23, kn: 25, an: 27 };
const R = { sh: 12, el: 14, wr: 16, hi: 24, kn: 26, an: 28 };

/** Regras: em que ângulo dá para conferir, texto do edital, correção curta (voz) e completa. */
export const RULES = {
  sentido: { name: 'Voltar à posição de sentido entre as repetições', item: '10.11.2.3, a', views: ['lado', 'diagonal', 'frente'],
    bad: 'Não voltou à posição de sentido', cue: 'Fique em pé antes da próxima', tip: 'Levante por completo antes de começar a próxima. Cada execução começa e termina em sentido.' },
  tronco: { name: 'Tronco na vertical ao fechar', item: '10.11.2.3, b', views: ['lado', 'diagonal'],
    bad: 'Tronco inclinado ao voltar ao sentido', cue: 'Tronco reto', tip: 'Suba até o tronco ficar reto, na vertical, antes de descer de novo.' },
  'cabeca-baixa': { name: 'Olhar para frente no sentido, sem baixar a cabeça', item: '10.11.2.1', views: ['lado', 'diagonal', 'frente'],
    bad: 'Olhando para o chão no sentido', cue: 'Olhe para frente', tip: 'Ao ficar em pé, levante a cabeça e olhe para a frente. Só olhe para o chão quando for descer.' },
  'cabeca-virada': { name: 'Rosto virado para a frente no sentido', item: '10.11.2.1', views: ['lado', 'diagonal', 'frente'],
    bad: 'Rosto virado para o lado no sentido', cue: 'Não vire o rosto', tip: 'Mantenha o rosto na mesma direção do corpo, sem olhar para os lados ou para a câmera.' },
  bracos: { name: 'Mãos ao lado das coxas no sentido', item: '10.11.2.1', views: ['lado', 'diagonal', 'frente'],
    bad: 'Mãos fora da lateral das coxas no sentido', cue: 'Mãos na coxa', tip: 'Ao ficar em pé, estenda os braços e encoste as palmas na lateral das coxas, antes de descer de novo.' },
  maos: { name: 'Mãos no chão antes de lançar as pernas', item: '10.11.2.4, a', views: ['lado', 'diagonal'],
    bad: 'Pernas lançadas antes de apoiar as mãos', cue: 'Mãos no chão primeiro', tip: 'Agache e apoie as duas mãos no chão. Só depois jogue os pés para trás.' },
  apoio: { name: 'Chegar ao apoio de frente', item: '10.11.2.2, I', views: ['lado', 'diagonal', 'frente'],
    bad: 'Corpo não chegou ao apoio de frente', cue: 'Estique o corpo no apoio', tip: 'Jogue os dois pés bem para trás, até o corpo ficar reto como em uma flexão, e só então volte.' },
  joelho: { name: 'Joelhos esticados no apoio', item: '10.11.2.2, I', views: ['lado', 'diagonal'],
    bad: 'Joelhos dobrados no apoio', cue: 'Estique as pernas', tip: 'Lance os pés mais para trás e estique bem os joelhos antes de voltar. Um leve desvio é normal; joelho dobrado não conta.' },
  cotovelo: { name: 'Cotovelos esticados no apoio', item: '10.11.2.2, I', views: ['lado', 'diagonal'],
    bad: 'Cotovelos dobrados no apoio', cue: 'Estique os braços', tip: 'Deixe os braços retos, com as mãos abaixo dos ombros. Não faça flexão.' },
  'quadril-baixo': { name: 'Quadril sem afundar no apoio', item: '10.11.2.2, I', views: ['lado', 'diagonal'],
    bad: 'Quadril caído no apoio', cue: 'Quadril caído', tip: 'Contraia abdômen e glúteos quando os pés tocarem o chão. Ombro, quadril e pé formam uma linha.' },
  'quadril-alto': { name: 'Quadril alinhado, sem ficar alto', item: '10.11.2.2, I', views: ['lado', 'diagonal'],
    bad: 'Quadril alto no apoio', cue: 'Quadril alto', tip: 'Jogue os pés mais para trás e desça o quadril até alinhar tronco e pernas.' },
  volta: { name: 'Trazer os pés de volta antes de levantar', item: '10.11.2.2, II', views: ['lado', 'diagonal'],
    bad: 'Levantou sem trazer os pés de volta', cue: 'Traga os pés antes de levantar', tip: 'Traga os pés para perto das mãos, dobrando os joelhos com as mãos no chão, e só então levante.' },
  'joelho-bracos': { name: 'Joelhos entre os braços na volta', item: '', views: ['lado'],
    bad: 'Joelhos não chegaram entre os braços na volta', cue: 'Joelhos mais à frente', tip: 'Ao trazer as pernas do apoio, puxe os joelhos até ficarem entre os braços ou um pouco à frente deles, e só então levante.' },
  'pes-tempo': { name: 'Pontas dos pés tocando juntas atrás', item: '10.11.2.2, I', views: ['lado', 'diagonal'],
    bad: 'Um pé parece ter chegado antes do outro', cue: 'Jogue os dois pés juntos', tip: 'Lance as duas pernas ao mesmo tempo, sem passo.' },
  'pes-juntos': { name: 'Pés juntos no sentido', item: '10.11.2.1', views: ['frente'],
    bad: 'Pés separados no sentido', cue: 'Junte os pés', tip: 'Traga os pés já juntos quando voltar do apoio, para levantar na posição certa.' },
  fora: { name: 'Mãos por fora das pernas (joelhos entre os braços)', item: '10.11.2.2, I e II', views: ['frente'],
    bad: 'Joelhos por fora dos braços', cue: 'Joelhos por dentro dos braços', tip: 'Apoie uma mão de cada lado, por fora das pernas. Os joelhos ficam juntos, entre os braços.' },
  joelhos: { name: 'Joelhos próximos ao agachar', item: '10.11.2.2, I e II', views: ['frente'],
    bad: 'Joelhos afastados ao agachar', cue: 'Junte os joelhos', tip: 'Agache com um joelho perto do outro. O edital pede “o mais próximo” possível.' },
  quadro: { name: 'Corpo inteiro visível', item: '', views: [],
    bad: 'O corpo não apareceu inteiro neste trecho', cue: 'Não deu para ver tudo', tip: 'Pode não ter sido erro seu. Afaste a câmera, para mãos e pés aparecerem durante todo o movimento.' },
};

const med = (a) => pct(a, 0.5);
function pct(a, q) {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}
function angle(a, b, c) {
  let dot = 0, u = 0, v = 0;
  for (let i = 0; i < a.length; i++) {
    const p = a[i] - b[i], q = c[i] - b[i];
    dot += p * q; u += p * p; v += q * q;
  }
  return u && v ? (Math.acos(Math.min(1, Math.max(-1, dot / Math.sqrt(u * v)))) * 180) / Math.PI : 0;
}
const mean = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** Menor valor mantido por dois quadros seguidos: um quadro só pode ser tremida. */
const kept = (a) => (a.length < 2 ? a[0] : Math.min(...a.slice(1).map((v, i) => Math.max(v, a[i]))));
/** Maior valor mantido por n quadros seguidos. */
const lasting = (a, n) => { let top = -Infinity; for (let i = 0; i + n <= a.length; i++) top = Math.max(top, Math.min(...a.slice(i, i + n))); return top; };
const deg = 180 / Math.PI;
/** Para onde o rosto aponta, em relação ao chão e aos ombros. Em pé, olhando para a frente: down de 10 a 28, turn até 25. */
function face(w, seen) {
  if (!w || !seen) return null;
  const nose = w[0].map((v, k) => v - (w[7][k] + w[8][k]) / 2), sh = w[11].map((v, k) => v - w[12][k]);
  const flat = Math.hypot(nose[0], nose[2]), axis = Math.hypot(sh[0], sh[2]);
  if (!(Math.hypot(flat, nose[1]) > 0.02) || !(axis > 0.05)) return null;
  const side = (nose[0] * sh[0] + nose[2] * sh[2]) / ((flat * axis) || 1);
  return { down: Math.atan2(nose[1], flat) * deg, turn: Math.abs(Math.asin(Math.min(1, Math.max(-1, side))) * deg) };
}
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Medidas de cada quadro, na escala da pessoa (T = tamanho do tronco em pé). */
function measure(frames, aspect) {
  const seen = frames.filter((f) => f.p);
  if (seen.length < 8) return null;
  const vis = (S) => seen.reduce((t, f) => t + Object.values(S).reduce((x, i) => x + f.p[i][2], 0), 0);
  const S = vis(L) >= vis(R) ? L : R; // de lado, julga pelo lado do corpo que a câmera vê melhor
  const pt = (f, i) => [f.p[i][0] * aspect, f.p[i][1]];
  const mid = (f, a, b) => { const p = pt(f, a), q = pt(f, b); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };

  const rows = frames.map((f) => {
    if (!f.p) return { t: f.t, seen: false };
    const g = Object.fromEntries(Object.entries(S).map(([k, i]) => [k, pt(f, i)]));
    const shoulder = mid(f, 11, 12), hip = mid(f, 23, 24);
    const parts = [0, ...Object.values(S)];
    const w = f.w && ((i) => f.w[i]);
    return {
      t: f.t, seen: true, ...g, shoulder, hip,
      anL: pt(f, 27), anR: pt(f, 28), wrL: pt(f, 15), wrR: pt(f, 16), knL: pt(f, 25), knR: pt(f, 26),
      bothFeet: f.p[27][2] > 0.6 && f.p[28][2] > 0.6,
      side: Math.sign(f.p[11][0] - f.p[12][0]) || 1,
      wide: Math.abs(f.p[11][0] - f.p[12][0]) * aspect,
      torso: len(shoulder, hip),
      lean: Math.abs((Math.atan2(shoulder[0] - hip[0], hip[1] - shoulder[1]) * 180) / Math.PI),
      hipA: angle(g.sh, g.hi, g.kn), kneeA: angle(g.hi, g.kn, g.an), elbowA: angle(g.sh, g.el, g.wr),
      // Em profundidade, para ver o corpo esticado mesmo de frente.
      flat3d: w ? Math.max(angle(w(23), w(25), w(27)), angle(w(24), w(26), w(28))) > 140
        && Math.max(angle(w(11), w(23), w(25)), angle(w(12), w(24), w(26))) > 130 : false,
      hiL: pt(f, 23), hiR: pt(f, 24), face: face(f.w, f.p[0][2] > 0.5),
      framed: parts.every((i) => f.p[i][0] > 0.005 && f.p[i][0] < 0.995 && f.p[i][1] > 0.002 && f.p[i][1] < 0.998),
      clear: Object.values(S).reduce((x, i) => x + f.p[i][2], 0) / 6,
    };
  });
  const ok = rows.filter((r) => r.seen);
  const tall = (r) => Math.max(r.anL[1], r.anR[1]) - r.shoulder[1];
  const H = pct(ok.map(tall), 0.9);
  if (!(H > 0.05)) return null;
  const standing = ok.filter((r) => tall(r) > 0.9 * H && r.lean < 25);
  const base = standing.length ? standing : ok;
  const T = med(base.map((r) => r.torso));
  for (const r of ok) {
    r.up = (Math.max(r.anL[1], r.anR[1], r.wr[1]) - r.shoulder[1]) / H;
    r.reach = Math.abs(r.an[0] - r.wr[0]) / T;
  }
  // Um quadro isolado, muito longe dos vizinhos, é falha do detector. Ficar em pé por um quadro só não é.
  const raw = ok.map((r) => r.up);
  ok.forEach((r, i) => {
    const x = raw[i - 1], y = raw[i + 1];
    if (x !== undefined && y !== undefined && Math.abs(x - y) < 0.2 && Math.abs(raw[i] - (x + y) / 2) > 0.45) r.up = (x + y) / 2;
  });
  const wide = med(base.map((r) => r.wide / r.torso));
  return { rows, ok, T, H, wide, view: wide < 0.36 ? 'lado' : wide > 0.52 ? 'frente' : 'diagonal', standing: standing.length > 0 };
}

/** Trechos em pé e trechos embaixo, com folga entre os limites para não oscilar. */
function phases(ok) {
  const out = [];
  ok.forEach((r, i) => {
    const now = r.up > 0.82 ? 'pe' : r.up < 0.64 ? 'baixo' : null;
    const last = out[out.length - 1];
    if (!now) return;
    if (last?.kind === now) last.to = i; else out.push({ kind: now, from: i, to: i });
  });
  return out;
}

/** Descidas que são tentativas de repetição, já separadas quando a pessoa não ficou em pé no meio. */
function attempts(m) {
  const ph = phases(m.ok), list = [];
  ph.forEach((d, k) => {
    if (d.kind !== 'baixo') return;
    const before = ph[k - 1] ?? null, after = ph[k + 1] ?? null;
    const ground = before ? med(m.ok.slice(before.from, before.to + 1).map((r) => Math.max(r.anL[1], r.anR[1]))) : null;
    const rows = m.ok.slice(d.from, d.to + 1);
    const floor = ground ?? pct(rows.map((r) => Math.max(r.anL[1], r.anR[1])), 0.8);
    const low = (r) => r.wr[1] > floor - 0.55 * m.T && r.wr[1] > r.shoulder[1] + 0.4 * m.T;
    const stretched = (r) => low(r) && (m.view === 'frente' ? r.flat3d : r.reach > 1.4 && r.lean > 38);
    if (!rows.some(low) && !rows.some(stretched)) return; // abaixou, mas não era o exercício
    const base = { before, after, floor, low, stretched };

    // Dois apoios sem ficar em pé entre eles: a primeira repetição não fechou.
    const cuts = [];
    if (m.view !== 'frente') {
      let last = -1;
      for (let i = d.from; i <= d.to; i++) {
        if (!stretched(m.ok[i])) continue;
        if (last >= 0 && i - last > 3) {
          const gap = m.ok.slice(last + 1, i);
          const top = gap.reduce((a, r) => (r.up > a.up ? r : a));
          if (gap.filter((r) => r.reach < 1.1).length >= 2 && top.up > 0.52) cuts.push(m.ok.indexOf(top));
        }
        last = i;
      }
    }
    let from = d.from;
    for (const c of cuts) { list.push({ ...base, from, to: c, before: from === d.from ? before : null, after: null, unclosed: true }); from = c; }
    list.push({ ...base, from, to: d.to, before: cuts.length ? null : before });
  });
  return list;
}

const upright = (r) => r.lean <= 15 && r.kneeA >= 150 && r.hipA >= 150;

function judgeOne(m, a) {
  const { ok, T, view } = m;
  const slack = view === 'diagonal' ? 8 : 0; // na diagonal a perspectiva distorce os ângulos
  const faults = [];
  let lean = null; // menor inclinação mantida do tronco ao fechar, em graus
  let knee = null; // maior extensão mantida do joelho no apoio, em graus
  const unseen = []; // regras que este trecho não permitiu conferir
  const add = (code, sev) => { if (!faults.some((f) => f.code === code)) faults.push({ code, sev }); };
  /** Faixas: certo, na dúvida, errado. */
  const grade = (code, bad, doubt) => { if (bad) add(code, 'falha'); else if (doubt) add(code, 'duvida'); };

  // Início: último instante ainda em pé. Fim: primeiro instante de volta ao sentido.
  let start = a.from;
  if (a.before) {
    const top = pct(ok.slice(a.before.from, a.before.to + 1).map((r) => r.up), 0.5); // mediana: braços erguidos ou salto não enganam
    for (start = a.before.to; start > a.before.from && ok[start].up < 0.97 * top; start--);
  }
  const rest = a.after ? ok.slice(a.after.from, a.after.to + 1) : [];
  const straight = view === 'frente' ? rest.find((r) => r.up > 0.85) : rest.find(upright);
  const end = straight ?? (rest.length ? rest.reduce((x, r) => (r.lean < x.lean ? r : x)) : ok[a.to]);

  const down = ok.slice(a.from, a.to + 1);
  const move = ok.slice(start, (a.after?.from ?? a.to) + 1);
  const holdAll = down.filter(a.stretched);
  const maxReach = Math.max(...down.map((r) => r.reach));
  const hold = view === 'frente' ? holdAll : holdAll.filter((r) => r.reach >= 0.92 * maxReach);

  const span = m.rows.filter((r) => r.t >= ok[start].t && r.t <= end.t);
  const blind = span.filter((r) => !r.seen || !r.framed || r.clear < 0.45).length / span.length;
  const holdBlind = hold.length ? hold.filter((r) => !r.framed || r.clear < 0.5).length / hold.length : 1;
  const hidden = blind > 0.35 || (hold.length > 0 && holdBlind > 0.5);

  if (!hold.length) unseen.push('joelho', 'cotovelo', 'quadril-baixo', 'quadril-alto', 'maos', 'volta', 'joelho-bracos', 'pes-tempo');
  if (!hold.length) add('apoio', view === 'frente' ? 'duvida' : 'falha');
  else if (view !== 'frente') {
    const h = (f) => hold.map(f);
    // Percentil 30: precisa durar, um quadro ruim não condena.
    const elbow = pct(h((r) => r.elbowA), 0.3);
    // Em vídeos reais, perna esticada com leve desvio mede de 146 a 178 graus: a IA vê o joelho mais dobrado
    // do que o olho. Precisa chegar lá por dois quadros
    // seguidos (um só pode ser tremida) e não ficar dobrada no resto do apoio. O tranco do pé no chão é tolerado.
    const knees = h((r) => r.kneeA), usual = pct(knees, 0.5);
    knee = knees.length < 2 ? knees[0] : Math.max(...knees.slice(1).map((k, i) => Math.min(k, knees[i])));
    grade('joelho', knee < KNEE.bad - slack || usual < KNEE.bad - 7 - slack, knee < KNEE.ok - slack || usual < KNEE.ok - 7 - slack);
    grade('cotovelo', elbow < 140 - slack, elbow < 150 - slack);
    // Desvio do quadril em relação à linha ombro–tornozelo, com sinal: + caído, − alto.
    const sag = (r) => {
      const f = (r.hi[0] - r.sh[0]) / ((r.an[0] - r.sh[0]) || 1);
      return (180 - angle(r.sh, r.hi, r.an)) * (r.hi[1] > r.sh[1] + f * (r.an[1] - r.sh[1]) ? 1 : -1);
    };
    // Ao chegar e ao sair do apoio o quadril passa alto: só vale se nem no melhor momento alinhou.
    // Quem afunda o quadril encolhe um pouco o corpo: aqui vale o apoio inteiro, não só o ponto mais esticado.
    const all = holdAll.filter((r) => r.reach >= 0.8 * maxReach).map(sag), low = lasting(all, Math.min(4, Math.ceil(all.length / 2)));
    // Num apoio longo, ficar meio segundo com o quadril alto também é erro.
    const high = Math.max(-pct(h(sag), 0.7), lasting(all.map((v) => -v), 8));
    grade('quadril-baixo', low > 22 + slack, low > 15 + slack);
    grade('quadril-alto', high > 38 + slack, high > 32 + slack);

    // Mãos no chão antes de os pés saírem do lugar.
    const home = a.before ? med(ok.slice(Math.max(a.before.from, start - 4), start + 1).map((r) => r.an[0])) : null;
    if (home !== null) {
      const first = ok.indexOf(holdAll[0]);
      let left = first;
      while (left > start && Math.abs(ok[left - 1].an[0] - home) > 0.5 * T) left--;
      let hands = start;
      while (hands < first && !a.low(ok[hands])) hands++;
      grade('maos', hands - left >= 3, hands - left === 2);
    } else unseen.push('maos');
    // Pés de volta, com as mãos ainda no chão, antes de levantar.
    const lastHold = ok.indexOf(holdAll[holdAll.length - 1]);
    const back = ok.slice(lastHold + 1, (a.after?.from ?? a.to) + 1);
    if (a.after && !back.some((r) => a.low(r) && r.reach < 1.15 && (r.hipA < 135 || r.kneeA < 140))) {
      add('volta', back.length >= 4 ? 'falha' : 'duvida');
    }
    // Joelhos entre os braços na volta: técnica pedida no treino; o edital não cita, então é dica e não tira a repetição.
    const tuck = back.filter(a.low);
    if (view !== 'lado' || !a.after || !tuck.length) unseen.push('joelho-bracos');
    else {
      const ahead = Math.sign(hold[0].wr[0] - hold[0].an[0]);
      const most = Math.max(...tuck.map((r) => { // onde o braço passa, na altura do joelho
        const kn = mean(r.knL, r.knR), wr = mean(r.wrL, r.wrR), sh = r.shoulder; // meio do corpo: a câmera nunca está exatamente de lado
        const f = Math.min(1, Math.max(0, (kn[1] - sh[1]) / ((wr[1] - sh[1]) || 1)));
        return (ahead * (kn[0] - (sh[0] + f * (wr[0] - sh[0])))) / T;
      }));
      if (most < -0.3) add('joelho-bracos', 'dica');
    }
    // Os dois pés chegando juntos; de lado um tapa o outro, então nunca passa de dúvida.
    if (home !== null) {
      const go = ok.slice(start, ok.indexOf(hold[0]) + 3);
      const far = (k) => go.findIndex((r) => Math.abs(r[k][0] - home) > 0.65 * Math.abs(hold[0][k][0] - home) && Math.abs(r[k][0] - home) > 0.6 * T);
      const x = far('anL'), y = far('anR');
      if (!hold.every((r) => r.bothFeet) || x < 0 || y < 0) unseen.push('pes-tempo');
      else if (Math.abs(x - y) >= 4) add('pes-tempo', 'duvida');
    } else unseen.push('pes-tempo');
  }

  if (view === 'frente') {
    const feet = (rows) => med(rows.map((r) => Math.abs(r.anL[0] - r.anR[0]) / T));
    const stand = [a.before && ok.slice(Math.max(a.before.from, start - 4), start + 1), rest.filter((r) => r.up > 0.85).slice(0, 12)] // como voltou, e não depois de arrumar os pés
      .filter((x) => x?.length).map(feet);
    if (stand.length) { const s = Math.max(...stand); grade('pes-juntos', s > 0.45, s > 0.3); }
    const squat = down.filter((r) => a.low(r) && !r.flat3d);
    if (!squat.length) unseen.push('fora', 'joelhos');
    else {
      // Errado se durar: a média esconderia o erro quando a pessoa se ajeita no meio.
      const n = Math.min(3, Math.ceil(squat.length / 2)); // em ritmo forte a mão fica uns 3 quadros no chão
      const out = (hand, leg) => -lasting(squat.map((r) => -Math.min(
        r.side * (r[`${hand}L`][0] - r[`${leg}L`][0]), r.side * (r[`${hand}R`][0] - r[`${leg}R`][0]) * -1) / T), n);
      const ankle = out('wr', 'an'), knee = out('wr', 'kn');
      grade('fora', ankle < -0.12 || knee < -0.1, ankle < 0 || knee < 0.03);
      if (med(squat.map((r) => Math.abs(r.knL[0] - r.knR[0]) / T)) > 0.8) add('joelhos', 'dica');
    }
  }

  const inPe = ['tronco', 'bracos', 'cabeca-baixa', 'cabeca-virada'];
  if (a.unclosed) unseen.push(...inPe);
  if (a.unclosed) add('sentido', 'falha');
  else if (rest.length) {
    if (view !== 'frente') {
      lean = kept(rest.map((r) => r.lean));
      grade('tronco', lean > 20, lean > 12);
      const legs = -kept(rest.map((r) => -Math.min(r.kneeA, r.hipA))); // pernas e quadril estendidos
      if (lean <= 20) grade('sentido', legs < 142 - slack, legs < 152 - slack);
    }
    // Mãos e cabeça só valem com a pessoa já em pé: durante a subida ainda estão a caminho.
    const stand = rest.filter((r) => r.up > 0.85 && r.lean <= 20);
    if (!stand.length) unseen.push('bracos', 'cabeca-baixa', 'cabeca-virada');
    else {
      // Distância da mão até a lateral da coxa: até 1 está no lugar.
      const off = (w, h) => Math.max(Math.abs(w[0] - h[0]) / 0.4, (h[1] - w[1]) / 0.3) / T;
      const hands = kept(stand.map((r) => (view === 'frente' ? Math.max(off(r.wrL, r.hiL), off(r.wrR, r.hiR)) : off(r.wr, r.hip))));
      grade('bracos', hands > 1.6, hands > (view === 'diagonal' ? 1.2 : 1));
      const faces = stand.map((r) => r.face).filter(Boolean);
      if (!faces.length) unseen.push('cabeca-baixa', 'cabeca-virada');
      else {
        const down = kept(faces.map((f) => f.down)), turn = kept(faces.map((f) => f.turn));
        // De frente, a altura do olhar é menos confiável: no máximo fica para conferir.
        grade('cabeca-baixa', down > 50 && view !== 'frente', down > 36);
        if (down <= 50) grade('cabeca-virada', turn > 60, turn > 42);
      }
    }
  }

  // Sem enxergar direito, não dá para condenar a execução.
  if (hidden) { for (const f of faults) if (f.sev === 'falha') f.sev = 'duvida'; add('quadro', 'duvida'); }
  const status = faults.some((f) => f.sev === 'falha') ? 'invalida' : faults.some((f) => f.sev === 'duvida') ? 'duvidosa' : 'valida';
  return { t0: ok[start].t, t1: end.t, hold: hold.length ? hold[Math.floor(hold.length / 2)].t : ok[Math.floor((a.from + a.to) / 2)].t,
    closed: !!a.after || !!a.unclosed, status, faults, unseen, knee: knee && Math.round(knee), lean: lean === null || lean === undefined ? null : Math.round(lean), attempt: hold.length > 0 };
}

function filming(m, frames, meta) {
  const out = [];
  const n = m.rows.length;
  const gone = m.rows.filter((r) => !r.seen).length / n;
  const cut = m.ok.filter((r) => !r.framed).length / m.ok.length;
  const light = med(frames.map((f) => f.light ?? 120));
  const clear = med(m.ok.map((r) => r.clear));
  if (m.view === 'diagonal') out.push('Filmagem na diagonal: os ângulos ficam distorcidos. Grave bem de lado ou bem de frente.');
  if (gone > 0.1) out.push('Em parte do vídeo não encontrei a pessoa. Evite que alguém passe na frente.');
  if (cut > 0.1) out.push('Parte do corpo saiu do quadro. Afaste a câmera e deixe sobra dos dois lados, para mãos e pés.');
  if (m.H < 0.3) out.push('A pessoa aparece pequena. Aproxime a câmera, mas mantenha o corpo inteiro no quadro.');
  if (light < 55) out.push('Vídeo escuro. Grave de dia ou com a luz de frente para a pessoa, não atrás.');
  if (clear < 0.6) out.push('Alguns pontos do corpo ficaram difíceis de ver. Use roupa de cor diferente do fundo.');
  if (meta.height && Math.max(meta.width, meta.height) < 480) out.push('Vídeo de baixa qualidade. Prefira o arquivo original em vez do que chegou pelo WhatsApp.');
  return out;
}

/**
 * @param frames [{t, light, p: [[x,y,visibilidade]…]|null, w: [[x,y,z]…]|null}] em ordem de tempo
 * @param meta {width, height, startMs?, ended} ended: a leitura chegou ao fim do vídeo
 */
export function judge(frames, meta) {
  const m = measure(frames, meta.width / meta.height);
  if (!m) return { error: 'sem-corpo' };
  const all = attempts(m).map((a) => judgeOne(m, a));
  const first = all.find((r) => r.attempt) ?? all[0];
  if (!first) return { error: 'sem-exercicio', view: m.view, filming: filming(m, frames, meta) };
  const autoStart = first.t0;
  const start = meta.startMs ?? autoStart;
  const limit = start + LIMIT_MS;
  const reps = all.filter((r) => r.t0 >= start - 400 && r.t0 < limit).map(({ attempt, ...r }) => {
    if (!r.closed || r.t1 > limit) return { ...r, t1: Math.min(r.t1, limit), status: 'incompleta' };
    return r;
  });
  const lastT = frames[frames.length - 1].t;
  return {
    view: m.view, filming: filming(m, frames, meta), autoStart, start,
    end: Math.min(limit, lastT), full: lastT >= limit - 300, reps,
  };
}

/** Totais, com a decisão da pessoa nas repetições (r.manual: true conta, false não conta). */
export function tally(reps) {
  const t = { valid: 0, doubt: 0, invalid: 0, incomplete: 0, faults: {} };
  let n = 0;
  const calls = reps.map((r) => {
    const s = r.manual === true ? 'valida' : r.manual === false ? 'invalida' : r.status;
    if (s === 'valida') { t.valid++; n++; } else if (s === 'duvidosa') t.doubt++;
    else if (s === 'invalida') t.invalid++; else t.incomplete++;
    if (s === 'invalida' || s === 'duvidosa') for (const f of r.faults) if (f.sev !== 'dica') t.faults[f.code] = (t.faults[f.code] ?? 0) + 1;
    return { status: s, count: n }; // a banca repete o último número correto
  });
  return { ...t, calls };
}

/** Situação de cada regra em um vídeo: ok, falha, duvida ou null (o ângulo não mostra). */
export function checklist(result) {
  const reps = result.reps.filter((r) => r.status !== 'incompleta');
  return Object.fromEntries(Object.entries(RULES).filter(([, r]) => r.views.length).map(([code, rule]) => {
    const could = reps.filter((r) => !r.unseen.includes(code) || r.faults.some((f) => f.code === code));
    if (!rule.views.includes(result.view) || !could.length) return [code, null];
    const hit = could.map((r) => r.faults.find((f) => f.code === code)?.sev).filter(Boolean);
    const bad = hit.filter((s) => s === 'falha').length;
    return [code, { state: bad ? 'falha' : hit.length ? 'duvida' : 'ok', n: bad || hit.length, of: could.length }];
  }));
}
