// Tudo fica guardado só neste aparelho. Os vídeos não são guardados, só os resultados.
const KEY = 'meio-sugado-video:v1';
const DEFAULTS = { goal: 25, voice: true };
const int = (v, max) => { const n = Math.round(Number(v)); return n >= 0 && n <= max ? n : null; };

export function clean(r) {
  if (!r || typeof r !== 'object') return null;
  const at = Number(r.at), valid = int(r.valid, 999), sec = int(r.sec, 60);
  if (!(at > 0 && at < 8e15) || valid === null || !sec) return null;
  const faults = {};
  for (const [k, v] of Object.entries(r.faults ?? {})) if (/^[a-z-]{1,20}$/.test(k) && int(v, 999)) faults[k] = int(v, 999);
  return {
    id: String(r.id ?? at).slice(0, 60), at, valid, sec, doubt: int(r.doubt, 999) ?? 0, invalid: int(r.invalid, 999) ?? 0,
    full: r.full === true, view: ['lado', 'frente', 'diagonal'].includes(r.view) ? r.view : 'lado',
    faults, note: String(r.note ?? '').slice(0, 140),
  };
}
function read() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)) ?? {};
    return { settings: { ...DEFAULTS, ...d.settings }, sessions: (Array.isArray(d.sessions) ? d.sessions : []).map(clean).filter(Boolean) };
  } catch { return { settings: { ...DEFAULTS }, sessions: [] }; }
}
export const db = read();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { return false; }
}
export function merge(list) {
  const ids = new Set(db.sessions.map((s) => s.id));
  const fresh = (Array.isArray(list) ? list : []).map(clean).filter((s) => s && !ids.has(s.id));
  db.sessions = [...db.sessions, ...fresh].sort((a, b) => b.at - a.at);
  return fresh.length;
}
export const best = () => db.sessions.filter((s) => s.full).reduce((m, s) => Math.max(m, s.valid), 0);
