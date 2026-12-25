/** Gordura estimada por fita métrica, para conferir o número da balança. */
import type { Sex, Tape } from '../types';

export interface TapeCheck {
  /** Relative Fat Mass (Woolcott e Bergman, 2018): só altura e cintura. */
  rfm?: number;
  /** Método da Marinha dos EUA (Hodgdon e Beckett, 1984): cintura, pescoço e, em mulheres, quadril. */
  navy?: number;
  waistHeight?: number;
  /** Média dos métodos disponíveis. */
  fatPct?: number;
}

export function tapeCheck(sex: Sex, heightCm: number, t: Pick<Tape, 'waistCm' | 'hipCm' | 'neckCm'>): TapeCheck {
  const out: TapeCheck = {};
  const { waistCm: w, hipCm: hip, neckCm: n } = t;
  if (!w) return out;
  out.waistHeight = w / heightCm;
  out.rfm = (sex === 'M' ? 64 : 76) - 20 * (heightCm / w);
  const girth = sex === 'M' ? (n ? w - n : 0) : n && hip ? w + hip - n : 0;
  if (girth > 0) {
    const density =
      sex === 'M'
        ? 1.0324 - 0.19077 * Math.log10(girth) + 0.15456 * Math.log10(heightCm)
        : 1.29579 - 0.35004 * Math.log10(girth) + 0.221 * Math.log10(heightCm);
    out.navy = 495 / density - 450;
  }
  const values = [out.rfm, out.navy].filter((v): v is number => v !== undefined && v > 2 && v < 65);
  if (values.length) out.fatPct = values.reduce((a, b) => a + b, 0) / values.length;
  return out;
}
