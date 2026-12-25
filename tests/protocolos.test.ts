import { describe, expect, it } from 'vitest';
import { fromHex, toHex, xor } from '../src/core/scale/bytes';
import { ChipseaDecoder, chipseaHello, isChipseaName } from '../src/core/scale/chipsea';
import { decodeOkok, decodeWeight } from '../src/core/scale/okok';
import { decodeBodyComposition, decodeWeightMeasurement } from '../src/core/scale/padrao';
import type { Advertisement } from '../src/core/scale/types';

const ad = (companyId: number, hex: string | Uint8Array, name?: string): Advertisement => ({
  deviceId: 'ID-LOCAL', name, at: 1000, serviceData: [], serviceUuids: [],
  manufacturer: [{ companyId, data: typeof hex === 'string' ? fromHex(hex) : hex }],
});
const MAC = '0C1122334455';

describe('OKOK por anúncio (vetores do openScale)', () => {
  it('C0: ociosa, assentando, com impedância e travada', () => {
    expect(decodeOkok(ad(0x4ac0, `0000 0000 0000 20 ${MAC}`))).toMatchObject({ weightKg: 0, stable: false, impedance: undefined });
    expect(decodeOkok(ad(0x4ac0, `02BC 0000 0000 20 ${MAC}`))).toMatchObject({ weightKg: 70, stable: false, impedance: undefined });
    expect(decodeOkok(ad(0x4ac0, `02BC 1194 0000 20 ${MAC}`))).toMatchObject({ weightKg: 70, stable: false, impedance: 450 });
    expect(decodeOkok(ad(0x4ac0, `02BC 1194 0000 21 ${MAC}`))).toMatchObject({
      protocol: 'okok-c0', weightKg: 70, stable: true, impedance: 450, confidence: 'estrutura', deviceKey: '0c:11:22:33:44:55', deviceId: 'ID-LOCAL',
    });
  });

  it('C0 da BENBO: duas casas decimais', () => {
    const r = decodeOkok(ad(0x0ac0, '07C7 1388 0000 25 E9CAE7DF2315', 'BENBO'))!;
    expect(r.weightKg).toBeCloseTo(19.91, 6);
    expect(r).toMatchObject({ stable: true, impedance: 500 });
  });

  it('C0: recusa pacote curto, MAC vazio e peso impossível', () => {
    expect(decodeOkok(ad(0x4ac0, '02BC 1194 0000 21 0C1122'))).toBeNull();
    expect(decodeOkok(ad(0x4ac0, '02BC 1194 0000 21 000000000000'))).toBeNull();
    expect(decodeOkok(ad(0x4ac0, `FFFF 1194 0000 21 ${MAC}`))).toBeNull();
  });

  const signed = (bytes: Uint8Array, at: number, seed: number) => {
    bytes[at] = xor(bytes, 0, at, seed);
    return bytes;
  };

  it('V20: confere a soma e lê peso e impedância', () => {
    const d = new Uint8Array(19);
    d[6] = 0x05; // travado, duas casas
    d.set([0x20, 0x3a], 8); // 8250 → 82,50 kg
    d.set([0x13, 0x88], 10); // 5000 → 500 Ω
    signed(d, 12, 0x20);
    expect(decodeOkok(ad(0x20ca, d))).toMatchObject({ protocol: 'okok-v20', weightKg: 82.5, stable: true, impedance: 500, confidence: 'verificado' });
    d[8] ^= 1;
    expect(decodeOkok(ad(0x20ca, d))).toBeNull();
  });

  it('V11: confere a soma e lê o peso', () => {
    const d = new Uint8Array(23);
    d.set([0x03, 0x39], 3); // 825 → 82,5 kg
    d[9] = 0x01;
    signed(d, 16, 0xca ^ 0x11);
    expect(decodeOkok(ad(0x11ca, d))).toMatchObject({ protocol: 'okok-v11', weightKg: 82.5, stable: true, impedance: undefined });
    d[16] ^= 0xff;
    expect(decodeOkok(ad(0x11ca, d))).toBeNull();
  });

  it('VF0: só peso, sem aviso de travado', () => {
    expect(decodeOkok(ad(0xf0ff, '0000 3903 0000'))).toMatchObject({ protocol: 'okok-vf0', weightKg: 82.5, hasStableFlag: false, confidence: 'fraco' });
  });

  it('ignora outros fabricantes', () => {
    expect(decodeOkok(ad(0x004c, '1005 0b1c 1234 56'))).toBeNull();
  });

  it('unidades: jin, libra e stone', () => {
    expect(decodeWeight(0x05, 0x78, 0b01 << 3)).toBe(70); // 1400 → 140 jin
    expect(decodeWeight(0x06, 0x75, 0b10 << 3)).toBeCloseTo(74.98, 2);
    expect(decodeWeight(11, 113, 0b11 << 3)).toBeCloseTo(11 * 6.35029318 + 11.3 * 0.45359237, 6);
  });
});

describe('Chipsea-BLE por conexão (vetores do openScale)', () => {
  const feed = (...frames: string[]) => {
    const d = new ChipseaDecoder();
    return frames.map((f) => d.feed(fromHex(f)));
  };
  const full = { weightKg: 75.5, stable: true, given: { fatPct: 23.4, waterPct: 55.1, musclePct: 32.8, bmr: 1650, visceral: 9, boneKg: 2.9 } };

  it('mensagem inicial', () => {
    const f = chipseaHello({ male: true, age: 40, heightCm: 170 }, new Date(2026, 9, 21, 23, 30, 15));
    expect(toHex(f).toUpperCase()).toBe('CA 10 0E 01 1A 0A 15 17 1E 0F 00 00 00 01 01 28 AA 9E 00 00');
  });

  it('versão 1.0', () => {
    expect(feed('CA 10 12 00 00 02 F3')).toEqual([{ weightKg: 75.5, stable: false }]);
    expect(feed('CA 10 12 00 01 02 F3 00 EA 02 27 01 48 06 72 00 5A 1D')).toEqual([full]);
    expect(feed('CA 10 12 00 10 06 75')[0]!.weightKg).toBeCloseTo(74.98, 2);
  });

  it('versão 1.1', () => {
    expect(feed('CA 11 0A 01 00 02 F3 00 00 00 00 01')).toEqual([{ weightKg: 75.5, stable: true }]);
    expect(feed('CA 11 10 12 12 00 00 00 00 01 00 00 00 00 01 02 F3 00 EA', 'CA 11 0B 12 22 02 27 01 48 06 72 00 5A 1D')).toEqual([null, full]);
    expect(feed('CA 11 10 12 12 00 00 00 00 00 00 00 00 00 01 02 F3 00 EA', 'CA 11 0B 12 22 02 27 01 48 06 72 00 5A 1D')[1]).toEqual({ weightKg: 75.5, stable: false });
  });

  it('sobrevive a pedaços incoerentes', () => {
    const out = feed(
      'CA 11 06 12 15 01 02 03 04', 'CA 11 06 12 45 05 06 07 08', 'CA 11 06 12 33 09 0A 0B 0C',
      'CA 11 10 12 12 00 00 00 00 01 00 00 00 00 01 02 F3 00 EA', 'CA 11 0B 12 22 02 27 01 48 06 72 00 5A 1D',
    );
    expect(out).toEqual([null, null, null, null, full]);
  });

  it('registro guardado na memória traz a data', () => {
    expect(feed('CA 11 19 13 11 65 53 F1 00 01 00 00 00 00 01 02 F3 00 EA 02 27 01 48 06 72 00 5A 1D')).toEqual([{ ...full, storedAt: 1_700_000_000_000 }]);
  });

  it('ignora lixo', () => {
    expect(feed('FA 04 01 02', 'CA 10 12', 'CA 11 02 07 00', '')).toEqual([null, null, null, null]);
    expect(isChipseaName('Chipsea-BLE')).toBe(true);
    expect(isChipseaName('Fone XYZ')).toBe(false);
  });

  it('composição zerada (de meia) vira só peso', () => {
    expect(feed('CA 10 12 00 01 02 F3 00 00 00 00 00 00 00 00 00 00 00')).toEqual([{ weightKg: 75.5, stable: true, given: undefined }]);
  });
});

describe('Serviços padrão do Bluetooth', () => {
  it('peso em kg e em libras', () => {
    expect(decodeWeightMeasurement(fromHex('00 74 40'))!.weightKg).toBeCloseTo(82.5, 6); // 16500 × 0,005
    expect(decodeWeightMeasurement(fromHex('01 10 47'))!.weightKg).toBeCloseTo(181.92 * 0.45359237, 6);
    expect(decodeWeightMeasurement(fromHex('00 FF FF'))).toBeNull();
  });
  it('composição com impedância, água e peso', () => {
    // bits 8 (água), 9 (impedância) e 10 (peso): 25,0% de gordura, água 44 kg, 500 Ω, 82,5 kg
    const r = decodeBodyComposition(fromHex('00 07 FA 00 60 22 88 13 74 40'))!;
    expect(r.weightKg).toBeCloseTo(82.5, 6);
    expect(r.impedance).toBe(500);
    expect(r.given!.fatPct).toBe(25);
    expect(r.given!.waterPct).toBeCloseTo((44 / 82.5) * 100, 6);
  });
  it('sem gordura medida devolve só o peso', () => {
    expect(decodeBodyComposition(fromHex('00 04 FF FF 74 40'))).toEqual({ weightKg: 82.5, impedance: undefined });
  });
});
