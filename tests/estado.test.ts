import { describe, expect, it } from 'vitest';
import { withMeasurement } from '../src/core/estado';
import type { Measurement } from '../src/core/types';
import { shown } from '../src/core/util';

const at = (minute: number) => new Date(2026, 5, 15, 7, minute).toISOString();
const m = (id: string, minute: number, over: Partial<Measurement> = {}): Measurement => ({ id, at: at(minute), weightKg: 80, source: 'balanca', ...over });
const ids = (xs: Measurement[]) => xs.map((x) => x.id).join(' ');

describe('guardar uma pesagem', () => {
  it('a que saiu sem composição dá lugar à repetida logo em seguida', () => {
    expect(ids(withMeasurement([m('ontem', -1440), m('sem', 0)], m('com', 3, { impedance: 500 })))).toBe('ontem com');
  });
  it('não troca pesagem completa, antiga, digitada, nem por outra incompleta', () => {
    const next = m('nova', 30, { impedance: 500 });
    expect(ids(withMeasurement([m('completa', 28, { impedance: 510 })], next))).toBe('completa nova');
    expect(ids(withMeasurement([m('antiga', 5)], next))).toBe('antiga nova');
    expect(ids(withMeasurement([m('digitada', 28, { source: 'manual' })], next))).toBe('digitada nova');
    expect(ids(withMeasurement([m('sem', 28)], m('sem2', 30)))).toBe('sem sem2');
  });
});

describe('contas entre números mostrados', () => {
  it('a diferença fecha com o que aparece na tela', () => {
    // 80,25 aparece como 80,3 e 79,84 como 79,8: a pessoa lê 0,5, não 0,4.
    expect(shown(80.25) - shown(79.84)).toBeCloseTo(0.5, 6);
    expect(shown(1234.56)).toBe(1234.6);
    expect(shown(-0.04)).toBeCloseTo(0, 6);
  });
});
