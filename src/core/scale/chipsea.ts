/**
 * Balanças "Chipsea-BLE": a outra família atendida pelo app OKOK International. Estas exigem
 * conexão. O telefone envia sexo, idade e altura, e a própria balança devolve a composição.
 *
 * Serviço FFF0, avisos em FFF1, escrita em FFF2. Todo quadro começa com 0xCA.
 */
import { u16be, u32be, xor } from './bytes';
import { decodeWeight } from './okok';
import type { GivenComposition } from './types';

export const CHIPSEA = {
  service: '0000fff0-0000-1000-8000-00805f9b34fb',
  notify: '0000fff1-0000-1000-8000-00805f9b34fb',
  write: '0000fff2-0000-1000-8000-00805f9b34fb',
} as const;

export const isChipseaName = (name?: string): boolean => /^chipsea-ble$/i.test((name ?? '').trim());

export interface ChipseaFrame {
  weightKg: number;
  stable: boolean;
  given?: GivenComposition;
  /** Presente em registros guardados na memória da balança. */
  storedAt?: number;
}

/** Em stone, esta família sempre usa décimos de libra, sem olhar as casas decimais. */
const weightOf = (hi: number, lo: number, attr: number): number =>
  decodeWeight(hi, lo, ((attr >> 3) & 3) === 3 ? attr & ~0b110 : attr);

/** Bloco comum: peso (2), gordura (2), água (2), músculo (2), basal (2), visceral (2), osso (1). */
function readBlock(b: Uint8Array, at: number, attr: number): ChipseaFrame {
  const stable = (attr & 1) === 1;
  const weightKg = weightOf(b[at], b[at + 1], attr);
  if (!stable || b.length < at + 13) return { weightKg, stable };
  const given: GivenComposition = {
    fatPct: u16be(b, at + 2) / 10,
    waterPct: u16be(b, at + 4) / 10,
    musclePct: u16be(b, at + 6) / 10,
    bmr: u16be(b, at + 8),
    visceral: u16be(b, at + 10) / 10,
    boneKg: b[at + 12] / 10,
  };
  // De meia ou calçado a balança manda tudo zerado: vale só o peso.
  const ok = given.fatPct! >= 2 && given.fatPct! <= 75;
  return { weightKg, stable, given: ok ? given : undefined };
}

export class ChipseaDecoder {
  private live = new Map<number, Uint8Array>();
  private stored = new Map<number, Uint8Array>();

  feed(f: Uint8Array): ChipseaFrame | null {
    if (f.length < 4 || f[0] !== 0xca) return null;
    if (f[1] === 0x10) return f.length >= 7 ? readBlock(f, 5, f[4]) : null;
    if (f[1] !== 0x11) return null;

    const kind = f[3];
    if (kind === 0 || kind === 1) {
      if (f.length < 12) return null;
      return { weightKg: weightOf(f[5], f[6], f[11]), stable: kind === 1 };
    }
    if (kind === 18 || kind === 19) {
      const whole = this.join(f, kind === 18 ? this.live : this.stored);
      if (!whole || whole.length < 23) return null;
      const frame = readBlock(whole, 10, whole[4]);
      return kind === 19 ? { ...frame, storedAt: u32be(whole, 0) * 1000 } : frame;
    }
    return null;
  }

  /** Junta quadros divididos. O byte 4 traz (índice << 4) | total, com índice a partir de 1. */
  private join(f: Uint8Array, parts: Map<number, Uint8Array>): Uint8Array | null {
    const size = f[2] - 2;
    const index = f[4] >> 4;
    const total = f[4] & 0x0f;
    if (size < 0 || f.length < 5 + size || !total || !index || index > total) return null;
    if (index === 1) parts.clear();
    parts.set(index, f.slice(5, 5 + size));
    if (index !== total) return null;
    const chunks: Uint8Array[] = [];
    for (let i = 1; i <= total; i++) {
      const part = parts.get(i);
      if (!part) {
        parts.clear();
        return null;
      }
      chunks.push(part);
    }
    parts.clear();
    return Uint8Array.from(chunks.flatMap((c) => Array.from(c)));
  }
}

/** Primeira mensagem após conectar: acerta o relógio da balança e informa o perfil. */
export function chipseaHello(p: { male: boolean; age: number; heightCm: number }, now: Date): Uint8Array {
  const f = new Uint8Array(20);
  f.set([
    0xca, 0x10, 14, 1,
    now.getFullYear() % 100, now.getMonth() + 1, now.getDate(),
    now.getHours(), now.getMinutes(), now.getSeconds(),
    0, 0, 0, 1,
    p.male ? 1 : 0, p.age & 0xff, Math.min(255, Math.max(0, Math.round(p.heightCm))),
  ]);
  f[17] = xor(f, 1, 17);
  return f;
}
