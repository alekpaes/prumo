/** Cópia de segurança (JSON) e planilha (CSV) para entrar e sair com os dados. */
import { readState } from '../estado';
import { bodyOf } from '../report/relatorio';
import type { AppState, Measurement } from '../types';
import { clock, dayKey, num, parseNum, uid } from '../util';

export const backupText = (s: AppState, now: Date): string =>
  JSON.stringify({ app: 'prumo', exportadoEm: now.toISOString(), estado: s }, null, 1);

export function readBackup(text: string): AppState | null {
  try {
    const raw = JSON.parse(text) as { estado?: unknown };
    return readState(raw.estado ?? raw);
  } catch {
    return null;
  }
}

export function csvText(s: AppState): string {
  const p = s.profile;
  const head = ['Data', 'Hora', 'Peso (kg)', 'Gordura (%)', 'Massa magra (kg)', 'Músculo (%)', 'Água (%)', 'Visceral', 'Impedância (ohm)', 'Origem'];
  const rows = [...s.measurements].sort((a, b) => a.at.localeCompare(b.at)).map((m) => {
    const c = p && bodyOf(p, m);
    const measured = c && c.method !== 'estimativa';
    const d = new Date(m.at);
    const cell = (v: number | undefined, digits = 1) => (v === undefined ? '' : num(v, digits).replaceAll('.', ''));
    return [
      dayKey(d).split('-').reverse().join('/'), clock(d), cell(m.weightKg, 2),
      measured ? cell(c.fatPct) : '', measured ? cell(c.leanKg) : '', cell(c?.musclePct), cell(c?.waterPct), cell(c?.visceral, 0),
      cell(m.impedance, 0), m.source,
    ].join(';');
  });
  // O sinal no começo faz o Excel reconhecer os acentos.
  return `\ufeff${[head.join(';'), ...rows].join('\r\n')}\r\n`;
}

export interface CsvImport {
  measurements: Measurement[];
  /** Linhas com conteúdo que não deu para ler. */
  skipped: number;
  error?: string;
}

const COLUMNS: [key: string, test: RegExp][] = [
  ['visceral', /visceral/],
  ['date', /^(data|date|dia|time|quando|medid[oa] em|measure.*(time|date)|tempo)/],
  ['clock', /^(hora|horario|hour)/],
  ['impedance', /imped|resist/],
  ['weight', /^(peso|weight)/],
  ['fat', /(gordura|fat)(?!.*(kg|mass))/],
  ['water', /(agua|water)(?!.*kg)/],
  ['muscle', /(muscul|muscle|skeletal)(?!.*kg)/],
  ['bone', /(osso|ossea|bone)/],
];

const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') cur += line[++i];
      else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function readCsv(text: string): CsvImport {
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { measurements: [], skipped: 0, error: 'A planilha está vazia.' };
  const sep = [';', '\t', ','].map((s) => [s, splitLine(lines[0], s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const head = splitLine(lines[0], sep).map(plain);
  const col: Record<string, number> = {};
  head.forEach((h, i) => {
    const hit = COLUMNS.find(([k, re]) => !(k in col) && re.test(h));
    if (hit) col[hit[0]] = i;
  });
  if (!('date' in col) || !('weight' in col)) {
    return { measurements: [], skipped: 0, error: 'Não encontrei as colunas de data e de peso. A primeira linha precisa ter os nomes, como “Data” e “Peso (kg)”.' };
  }
  const pounds = /lb/.test(head[col.weight]);
  const rows = lines.slice(1).map((l) => splitLine(l, sep));
  // Dia/mês é o padrão; se algum segundo número passar de 12, a planilha usa mês/dia.
  const monthFirst = rows.some((r) => {
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}/.exec(r[col.date] ?? '');
    return m && Number(m[2]) > 12;
  });
  const measurements: Measurement[] = [];
  let skipped = 0;
  for (const r of rows) {
    const at = readDate(r[col.date] ?? '', 'clock' in col ? (r[col.clock] ?? '') : '', monthFirst);
    const get = (k: string) => (k in col ? parseNum((r[col[k]] ?? '').replace(/[^\d.,-]/g, '')) : undefined);
    const raw = get('weight');
    const weightKg = raw === undefined ? undefined : pounds ? raw * 0.45359237 : raw;
    if (!at || weightKg === undefined || weightKg < 5 || weightKg > 300) {
      skipped++;
      continue;
    }
    const keep = (v: number | undefined, lo: number, hi: number) => (v !== undefined && v >= lo && v <= hi ? v : undefined);
    const given = {
      fatPct: keep(get('fat'), 2, 75), waterPct: keep(get('water'), 15, 85), musclePct: keep(get('muscle'), 10, 60),
      visceral: keep(get('visceral'), 1, 60), boneKg: keep(get('bone'), 0.5, 8),
    };
    const clean = Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined));
    measurements.push({
      id: uid(), at: at.toISOString(), weightKg, impedance: keep(get('impedance'), 100, 1500),
      given: 'fatPct' in clean ? clean : undefined, source: 'importado',
    });
  }
  return { measurements, skipped, error: measurements.length ? undefined : 'Nenhuma linha tinha data e peso válidos.' };
}

function readDate(text: string, time: string, monthFirst: boolean): Date | null {
  const t = `${text} ${time}`.trim().replace('T', ' ');
  let y: number, mo: number, d: number;
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
  const br = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/.exec(t);
  if (iso) [y, mo, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (br) {
    [d, mo] = monthFirst ? [Number(br[2]), Number(br[1])] : [Number(br[1]), Number(br[2])];
    y = Number(br[3]) + (br[3].length === 2 ? 2000 : 0);
  } else return null;
  const hm = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t.slice((iso ?? br)![0].length));
  let h = hm ? Number(hm[1]) : 8;
  if (hm?.[4]) h = (h % 12) + (hm[4].toLowerCase() === 'pm' ? 12 : 0);
  const out = new Date(y, mo - 1, d, h, hm ? Number(hm[2]) : 0, hm?.[3] ? Number(hm[3]) : 0);
  return out.getMonth() === mo - 1 && out.getDate() === d && y > 1990 ? out : null;
}
