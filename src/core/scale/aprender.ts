/**
 * Plano B para balanças de formato desconhecido: a pessoa sobe, digita o número do visor e o
 * app procura, nos pacotes capturados, qual campo carrega esse peso.
 */
import { u16be, u16le } from './bytes';
import { LB, type Reading } from './types';

export interface RawSample {
  deviceId: string;
  name?: string;
  /** 'm' = fabricante (com os 2 bytes do código), 's:uuid' = serviço, 'g:serviço/característica' = conexão. */
  source: string;
  bytes: Uint8Array;
  at: number;
}

export interface LearnedFormat {
  deviceId: string;
  name?: string;
  source: string;
  length: number;
  offset: number;
  order: 'be' | 'le';
  /** Valor bruto dividido por isto resulta em kg. */
  perKg: number;
}

const SCALES = [100, 10, 200, 20, 100 / LB, 10 / LB, 1];

const readAt = (b: Uint8Array, f: Pick<LearnedFormat, 'offset' | 'order' | 'perKg'>): number =>
  (f.order === 'be' ? u16be(b, f.offset) : u16le(b, f.offset)) / f.perKg;

export interface LearnResult {
  format: LearnedFormat;
  /** Falso quando o campo não variou o bastante durante a captura: pode ser coincidência. */
  sure: boolean;
}

export function learnFormat(samples: RawSample[], shownKg: number): LearnResult | null {
  const groups = new Map<string, RawSample[]>();
  for (const s of samples) {
    const key = `${s.deviceId}|${s.source}|${s.bytes.length}`;
    const list = groups.get(key);
    if (list) list.push(s);
    else groups.set(key, [s]);
  }

  let best: (LearnResult & { score: number }) | null = null;
  for (const list of groups.values()) {
    list.sort((a, b) => a.at - b.at);
    const { deviceId, name, source, bytes } = list[list.length - 1];
    for (let offset = 0; offset + 1 < bytes.length; offset++) {
      for (const order of ['be', 'le'] as const) {
        SCALES.forEach((perKg, rank) => {
          const f = { offset, order, perKg };
          const errors = list.map((s) => Math.abs(readAt(s.bytes, f) - shownKg));
          // O valor do visor precisa aparecer em pacotes seguidos, em qualquer ponto da
          // captura: a pessoa pode já ter descido da balança quando digita o número.
          const run = longestRun(errors.map((e) => e <= 0.06));
          if (run < 2) return;
          const varied = errors.some((e) => e > 1);
          // Um byte fixo ao lado do peso pode imitar o byte alto dele numa faixa estreita de
          // valores. Só o campo verdadeiro acompanha a subida desde o zero.
          const high = new Set(list.map((s) => s.bytes[order === 'be' ? offset : offset + 1])).size > 1;
          const score = (varied ? 100 : 0) + (high ? 60 : 0) + Math.min(run, 20) - rank * 2 - Math.min(...errors) * 50 + (order === 'be' ? 1 : 0);
          if (!best || score > best.score) {
            best = { format: { deviceId, name, source, length: bytes.length, ...f }, sure: varied && high, score };
          }
        });
      }
    }
  }
  if (!best) return null;
  const { format, sure } = best as LearnResult;
  return { format, sure };
}

function longestRun(hits: boolean[]): number {
  let best = 0;
  let run = 0;
  for (const h of hits) best = Math.max(best, (run = h ? run + 1 : 0));
  return best;
}

export function decodeLearned(s: RawSample, formats: LearnedFormat[]): Reading | null {
  const f = formats.find(
    (x) =>
      x.source === s.source &&
      x.length === s.bytes.length &&
      (x.deviceId === s.deviceId || (!!x.name && x.name === s.name)),
  );
  if (!f) return null;
  const weightKg = readAt(s.bytes, f);
  if (weightKg > 300) return null;
  return {
    protocol: 'aprendido',
    weightKg,
    stable: false,
    hasStableFlag: false,
    confidence: 'estrutura',
    deviceKey: s.deviceId,
    deviceId: s.deviceId,
    name: s.name,
    at: s.at,
  };
}
