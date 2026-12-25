/**
 * Serviços de peso e composição corporal padronizados pelo Bluetooth SIG (181D e 181B).
 * Servem para balanças de outras marcas que seguem o padrão.
 */
import { u16le } from './bytes';
import { LB, plausibleImpedance, type GivenComposition } from './types';

const full = (short: string) => `0000${short}-0000-1000-8000-00805f9b34fb`;
export const PADRAO = {
  weightService: full('181d'),
  weight: full('2a9d'),
  bodyService: full('181b'),
  body: full('2a9c'),
} as const;

export interface PadraoFrame {
  weightKg?: number;
  impedance?: number;
  given?: GivenComposition;
}

export function decodeWeightMeasurement(b: Uint8Array): PadraoFrame | null {
  if (b.length < 3) return null;
  const raw = u16le(b, 1);
  if (raw === 0xffff) return null;
  return { weightKg: (b[0] & 1) === 1 ? raw * 0.01 * LB : raw * 0.005 };
}

export function decodeBodyComposition(b: Uint8Array): PadraoFrame | null {
  if (b.length < 4) return null;
  const flags = u16le(b, 0);
  const has = (bit: number) => ((flags >> bit) & 1) === 1;
  const massToKg = has(0) ? 0.01 * LB : 0.005;
  const fat = u16le(b, 2);
  let at = 4;
  const next = (): number | undefined => {
    if (at + 2 > b.length) return undefined;
    const v = u16le(b, at);
    at += 2;
    return v;
  };
  if (has(1)) at += 7; // data e hora
  if (has(2)) at += 1; // usuário
  const bmrKj = has(3) ? next() : undefined;
  const musclePct = has(4) ? next() : undefined;
  if (has(5)) next(); // massa muscular
  if (has(6)) next(); // massa livre de gordura
  if (has(7)) next(); // massa magra mole
  const water = has(8) ? next() : undefined;
  const ohm = has(9) ? next() : undefined;
  const weight = has(10) ? next() : undefined;

  const weightKg = weight !== undefined ? weight * massToKg : undefined;
  const impedance = ohm !== undefined && plausibleImpedance(ohm / 10) ? ohm / 10 : undefined;
  if (fat === 0xffff || fat === 0) return { weightKg, impedance };
  const given: GivenComposition = { fatPct: fat / 10 };
  if (musclePct !== undefined) given.musclePct = musclePct / 10;
  if (bmrKj !== undefined) given.bmr = Math.round(bmrKj / 4.184);
  if (water !== undefined && weightKg) given.waterPct = ((water * massToKg) / weightKg) * 100;
  return { weightKg, impedance, given };
}
