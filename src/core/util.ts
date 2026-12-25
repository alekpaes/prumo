export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
export const roundTo = (v: number, step: number): number => Math.round(v / step) * step;

const nf = new Map<string, Intl.NumberFormat>();
/** Número no padrão brasileiro, com casas decimais fixas. */
export function num(v: number, digits = 1): string {
  const key = String(digits);
  let f = nf.get(key);
  if (!f) nf.set(key, (f = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })));
  const text = f.format(v);
  return /^-0(,0+)?$/.test(text) ? text.slice(1) : text;
}
/** Com sinal, usando o sinal de menos tipográfico. */
export const signed = (v: number, digits = 1): string => {
  const t = num(Math.abs(v), digits);
  return /^0(,0+)?$/.test(t) ? t : `${v > 0 ? '+' : '−'}${t}`;
};
/** Aceita "82,4", "82.4" e "1.234,5". */
export function parseNum(text: string): number | undefined {
  const t = text.trim().replace(/\s/g, '');
  if (!t) return undefined;
  const v = Number(t.includes(',') ? t.replaceAll('.', '').replace(',', '.') : t);
  return Number.isFinite(v) ? v : undefined;
}

/** O número como aparece na tela. Contas entre valores mostrados usam isto, para fecharem para quem lê. */
export const shown = (v: number, digits = 1): number => parseNum(num(v, digits))!;

export const list = (xs: string[]): string =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`;

// Datas sempre no fuso do aparelho: toISOString mudaria o dia de quem se pesa à noite.
const p2 = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date): string => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export function fromDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export const addDays = (d: Date, n: number): Date => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};
export const DAY = 86_400_000;
export const daysBetween = (a: Date, b: Date): number => (b.getTime() - a.getTime()) / DAY;
/** 0 = segunda … 6 = domingo */
export const weekIndex = (d: Date): number => (d.getDay() + 6) % 7;
export const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
export const WEEKDAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const shortDate = (d: Date): string => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
export const fullDate = (d: Date): string => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const clock = (d: Date): string => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

export function ageOn(birth: string, on: Date): number {
  const [y, m, d] = birth.split('-').map(Number);
  const before = on.getMonth() + 1 < m || (on.getMonth() + 1 === m && on.getDate() < d);
  return on.getFullYear() - y - (before ? 1 : 0);
}

export const uid = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Gerador pseudoaleatório pequeno e determinístico (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
