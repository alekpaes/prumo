import { describe, expect, it } from 'vitest';
import { decodeLearned, learnFormat, type RawSample } from '../src/core/scale/aprender';
import { WeighSession } from '../src/core/scale/sessao';
import type { Reading } from '../src/core/scale/types';

const r = (at: number, weightKg: number, extra: Partial<Reading> = {}): Reading => ({
  protocol: 'okok-c0', weightKg, stable: false, hasStableFlag: true, confidence: 'estrutura', deviceKey: 'A', deviceId: 'x', at, ...extra,
});

describe('condução da pesagem', () => {
  it('caminho completo: sobe, trava, mede impedância e termina', () => {
    const s = new WeighSession();
    expect(s.push(r(0, 0)).phase).toBe('procurando');
    expect(s.push(r(300, 41.2)).phase).toBe('pesando');
    expect(s.push(r(600, 82.4)).phase).toBe('pesando');
    expect(s.push(r(900, 82.4, { stable: true })).phase).toBe('impedancia');
    const end = s.push(r(4000, 82.4, { stable: true, impedance: 512 }));
    expect(end).toMatchObject({ phase: 'pronto', result: { weightKg: 82.4, impedance: 512, deviceKey: 'A' } });
  });

  it('impedância antes do aviso de travado só vale depois dele', () => {
    const s = new WeighSession();
    s.push(r(0, 70));
    expect(s.push(r(300, 70, { impedance: 450 })).phase).toBe('pesando');
    expect(s.push(r(600, 70, { impedance: 450, stable: true }))).toMatchObject({ phase: 'pronto', result: { impedance: 450 } });
  });

  it('de meia: termina com o peso depois da espera', () => {
    const s = new WeighSession();
    s.push(r(0, 82.4, { stable: true }));
    for (let t = 1000; t < 12_000; t += 1000) expect(s.push(r(t, 82.4, { stable: true })).phase).toBe('impedancia');
    expect(s.push(r(12_000, 82.4, { stable: true }))).toMatchObject({ phase: 'pronto', result: { weightKg: 82.4, impedance: undefined } });
  });

  it('desceu depois de travar: guarda o peso; antes de travar: recomeça', () => {
    const a = new WeighSession();
    a.push(r(0, 82.4, { stable: true }));
    expect(a.push(r(2000, 0))).toMatchObject({ phase: 'pronto', result: { weightKg: 82.4 } });
    const b = new WeighSession();
    b.push(r(0, 50));
    expect(b.push(r(500, 0)).phase).toBe('procurando');
  });

  it('balança que se cala após travar', () => {
    const s = new WeighSession();
    s.push(r(0, 82.4, { stable: true }));
    expect(s.tick(3000).phase).toBe('impedancia');
    expect(s.tick(5000).phase).toBe('pronto');
  });

  it('protocolo sem aviso de travado usa o peso parado', () => {
    const s = new WeighSession({ pairedKey: 'A' });
    const f = { hasStableFlag: false, protocol: 'okok-vf0', confidence: 'fraco' } as const;
    s.push(r(0, 60, f));
    s.push(r(500, 82.5, f));
    s.push(r(1500, 82.5, f));
    s.push(r(2500, 82.5, f));
    expect(s.push(r(3600, 82.5, f)).phase).toBe('impedancia');
  });

  it('formato fraco e desconhecido: exige ver o peso mudar', () => {
    const s = new WeighSession();
    const f = { hasStableFlag: false, protocol: 'okok-vf0', confidence: 'fraco' } as const;
    for (let t = 0; t < 10_000; t += 500) expect(s.push(r(t, 37.7, f)).phase).toBe('procurando');
    expect(s.push(r(11_000, 82.5, f)).phase).toBe('pesando');
  });

  it('ignora balança recusada, balança do vizinho e repetição da última pesagem', () => {
    const s = new WeighSession();
    s.push(r(0, 70, { deviceKey: 'B' }));
    s.reject('B');
    expect(s.push(r(100, 70, { deviceKey: 'B', stable: true })).phase).toBe('procurando');
    const p = new WeighSession({ pairedKey: 'A' });
    expect(p.push(r(0, 70, { deviceKey: 'B', stable: true })).phase).toBe('procurando');
    const e = new WeighSession({ pairedKey: 'A', lastSaved: { deviceKey: 'A', weightKg: 82.4, impedance: 512 } });
    expect(e.push(r(0, 82.4, { stable: true, impedance: 512 })).phase).toBe('procurando');
    e.push(r(1000, 0));
    expect(e.push(r(2000, 82.4, { stable: true, impedance: 512 })).phase).toBe('pronto');
  });

  it('peso que volta a mexer depois de travar destrava', () => {
    const s = new WeighSession();
    s.push(r(0, 82.4, { stable: true }));
    expect(s.push(r(500, 80.1)).phase).toBe('pesando');
  });
});

describe('aprender uma balança desconhecida', () => {
  const sample = (at: number, kg: number): RawSample => {
    const raw = Math.round(kg * 100);
    return { deviceId: 'd', name: 'XYZ', source: 'm', at, bytes: Uint8Array.from([0xab, 0xcd, 7, raw & 0xff, raw >> 8, at & 0xff]) };
  };
  it('acha o campo certo e lê a próxima pesagem', () => {
    const got = learnFormat([sample(1, 0), sample(2, 35.5), sample(3, 82.45), sample(4, 82.45)], 82.45)!;
    expect(got.sure).toBe(true);
    expect(got.format).toMatchObject({ offset: 3, order: 'le', perKg: 100 });
    expect(decodeLearned(sample(9, 81.9), [got.format])!.weightKg).toBeCloseTo(81.9, 6);
    expect(decodeLearned({ ...sample(9, 81.9), deviceId: 'outro', name: undefined }, [got.format])).toBeNull();
  });
  it('funciona mesmo que a pessoa já tenha descido', () => {
    const got = learnFormat([sample(1, 0), sample(2, 82.45), sample(3, 82.45), sample(4, 82.45), sample(5, 0), sample(6, 0), sample(7, 0)], 82.45)!;
    expect(got).toMatchObject({ sure: true, format: { offset: 3, order: 'le', perKg: 100 } });
  });
  it('não se engana com um byte fixo que imita o byte alto do peso', () => {
    // Peso em décimos, byte baixo primeiro, logo depois de um 0x02 constante: 74,6 kg = 0x02EA.
    const at = (t: number, kg: number): RawSample => {
      const w = Math.round(kg * 10);
      return { deviceId: 'X', source: 'm', at: t, bytes: Uint8Array.from([0x57, 0x01, 0xaa, 0x02, w & 255, w >> 8, 0x01]) };
    };
    const got = learnFormat([at(1, 0), at(2, 12), at(3, 40), at(4, 74.6), at(5, 74.6)], 74.6)!;
    expect(got).toMatchObject({ sure: true, format: { offset: 4, order: 'le', perKg: 10 } });
    // Só com o peso final as duas leituras empatam: pede outra pesagem.
    expect(learnFormat([at(1, 74.6), at(2, 74.6), at(3, 76.1), at(4, 76.1)], 76.1)!.sure).toBe(false);
  });

  it('avisa quando o campo não variou e desiste quando nada bate', () => {
    expect(learnFormat([sample(1, 82.45), sample(2, 82.45)], 82.45)!.sure).toBe(false);
    expect(learnFormat([sample(1, 82.45), sample(2, 82.45)], 61.2)).toBeNull();
  });
});
