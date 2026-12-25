import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BleError, type Link, type Source } from '../src/ble/fonte';
import { ScaleLink, type LinkOptions, type LinkState } from '../src/ble/ligacao';
import { DemoSource, okokFrame } from '../src/ble/simulado';
import { fromHex, toHex } from '../src/core/scale/bytes';
import type { Advertisement } from '../src/core/scale/types';

beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 5, 15, 7) }); });
afterEach(() => { vi.useRealTimers(); });

class Fake implements Source {
  kind = 'nativo' as const;
  send: (ad: Partial<Advertisement>) => void = () => undefined;
  stopped = 0;
  notify: Record<string, (b: Uint8Array) => void> = {};
  written: string[] = [];
  connects = 0;
  close: () => void = () => undefined;
  constructor(private readonly services: string[] = [], private readonly error?: BleError) {}
  async start(on: (ad: Advertisement) => void) {
    if (this.error) throw this.error;
    this.send = (ad) => on({ deviceId: 'X', manufacturer: [], serviceData: [], serviceUuids: [], at: Date.now(), ...ad });
  }
  async stop() { this.stopped++; }
  async connect(_id: string, onClose: () => void): Promise<Link> {
    this.connects++;
    this.close = onClose;
    return {
      subscribe: async (s, c, on) => {
        if (!this.services.includes(s.slice(4, 8))) throw new Error('sem serviço');
        this.notify[c.slice(4, 8)] = on;
      },
      write: async (_s, _c, b) => void this.written.push(toHex(b)),
      close: async () => onClose(),
    };
  }
}
const setup = (source: Source, options: LinkOptions = {}) => {
  const seen: LinkState[] = [];
  const link = new ScaleLink(source, options, (s) => seen.push(s));
  return { link, seen };
};
const okok = (kg: number, ohm: number, stable: boolean, extra: Partial<Advertisement> = {}): Partial<Advertisement> => ({
  manufacturer: [{ companyId: 0x4ac0, data: okokFrame(kg, ohm, stable) }], ...extra,
});

describe('ligação com a balança', () => {
  it('do anúncio ao resultado, ignorando aparelhos em volta', async () => {
    const f = new Fake();
    const { link } = setup(f);
    await link.start();
    f.send({ deviceId: 'fone', name: 'Fone', manufacturer: [{ companyId: 0x4c, data: fromHex('1005031C') }] });
    f.send(okok(0, 0, false));
    f.send(okok(81.95, 0, false));
    expect(link.state.session.phase).toBe('pesando');
    f.send(okok(81.95, 0, true));
    f.send(okok(81.95, 512.4, true));
    expect(link.state.session).toMatchObject({ phase: 'pronto', result: { weightKg: 81.95, impedance: 512.4, deviceKey: '0c:11:22:33:44:55' } });
    expect(link.heardDevices()[0]).toMatchObject({ deviceId: 'X', protocol: 'okok-c0' });
    expect(link.heardDevices()).toHaveLength(2);
    await link.stop();
    expect(f.stopped).toBe(1);
  });

  it('o relógio encerra a pesagem quando a balança se cala', async () => {
    const f = new Fake();
    const { link } = setup(f);
    await link.start();
    f.send(okok(70, 0, true));
    expect(link.state.session.phase).toBe('impedancia');
    await vi.advanceTimersByTimeAsync(6000);
    expect(link.state.session).toMatchObject({ phase: 'pronto', result: { impedance: undefined } });
  });

  it('erros viram estados que a tela sabe explicar', async () => {
    const { link } = setup(new Fake([], new BleError('desligado')));
    await link.start();
    expect(link.state).toMatchObject({ status: 'erro', problem: 'desligado' });
  });

  it('Chipsea-BLE: conecta, se apresenta e recebe a composição pronta', async () => {
    const f = new Fake(['fff0']);
    const { link } = setup(f, { person: { male: true, age: 40, heightCm: 170 } });
    await link.start();
    f.send({ deviceId: 'C', name: 'Chipsea-BLE' });
    f.send({ deviceId: 'C', name: 'Chipsea-BLE' });
    await vi.advanceTimersByTimeAsync(10);
    expect(f.connects).toBe(1);
    expect(f.written[0]).toMatch(/^ca 10 0e 01 .* 01 28 aa .. 00 00$/);
    f.notify.fff1(fromHex('CA 10 12 00 00 02 F3'));
    expect(link.state.session).toMatchObject({ phase: 'pesando', weightKg: 75.5 });
    f.notify.fff1(fromHex('CA 10 12 00 01 02 F3 00 EA 02 27 01 48 06 72 00 5A 1D'));
    expect(link.state.session).toMatchObject({ phase: 'pronto', result: { protocol: 'chipsea-gatt', given: { fatPct: 23.4 } } });
  });

  it('Chipsea-BLE: registro antigo guardado na balança não vira pesagem de hoje', async () => {
    const f = new Fake(['fff0']);
    const { link } = setup(f);
    await link.start();
    f.send({ deviceId: 'C', name: 'Chipsea-BLE' });
    await vi.advanceTimersByTimeAsync(10);
    f.notify.fff1(fromHex('CA 11 19 13 11 65 53 F1 00 01 00 00 00 00 01 02 F3 00 EA 02 27 01 48 06 72 00 5A 1D'));
    expect(link.state.session.phase).toBe('procurando');
  });

  it('balança do padrão Bluetooth: peso e impedância', async () => {
    const f = new Fake(['181d', '181b']);
    const { link } = setup(f);
    await link.start();
    f.send({ deviceId: 'P', name: 'Outra', serviceUuids: ['0000181d-0000-1000-8000-00805f9b34fb'] });
    await vi.advanceTimersByTimeAsync(10);
    f.notify['2a9d'](fromHex('00 74 40'));
    f.notify['2a9c'](fromHex('00 07 FA 00 60 22 88 13 74 40'));
    expect(link.state.session).toMatchObject({ phase: 'pronto', result: { protocol: 'padrao-gatt', impedance: 500 } });
  });

  it('conexão que cai é refeita quando a balança reaparece', async () => {
    const f = new Fake(['fff0']);
    const { link } = setup(f);
    await link.start();
    f.send({ deviceId: 'C', name: 'Chipsea-BLE' });
    await vi.advanceTimersByTimeAsync(10);
    f.close();
    f.send({ deviceId: 'C', name: 'Chipsea-BLE' });
    await vi.advanceTimersByTimeAsync(10);
    expect(f.connects).toBe(1);
    await vi.advanceTimersByTimeAsync(4100);
    f.send({ deviceId: 'C', name: 'Chipsea-BLE' });
    await vi.advanceTimersByTimeAsync(10);
    expect(f.connects).toBe(2);
  });

  it('formato aprendido também conduz a pesagem', async () => {
    const f = new Fake();
    const { link } = setup(f, { learned: [{ deviceId: 'Z', source: 'm', length: 6, offset: 3, order: 'le', perKg: 100 }] });
    await link.start();
    const pack = (kg: number) => ({ deviceId: 'Z', manufacturer: [{ companyId: 0x1234, data: Uint8Array.from([7, (kg * 100) & 0xff, (kg * 100) >> 8, 0]) }] });
    f.send(pack(0));
    for (let i = 0; i < 12; i++) {
      await vi.advanceTimersByTimeAsync(500);
      f.send(pack(64));
    }
    await vi.advanceTimersByTimeAsync(14_000);
    expect(link.state.session).toMatchObject({ phase: 'pronto', result: { weightKg: 64, protocol: 'aprendido' } });
  });

  it('depois de parar, nada mais é processado', async () => {
    const f = new Fake();
    const { link } = setup(f);
    await link.start();
    await link.stop();
    f.send(okok(70, 500, true));
    expect(link.state.session.phase).toBe('procurando');
  });

  it('a demonstração usa o mesmo caminho da balança real', async () => {
    const { link, seen } = setup(new DemoSource({ weightKg: 81.7, impedance: 511 }));
    await link.start();
    await vi.advanceTimersByTimeAsync(12_000);
    expect(link.state.session).toMatchObject({ phase: 'pronto', result: { weightKg: 81.7, impedance: 511 } });
    expect(new Set(seen.map((s) => s.session.phase))).toEqual(new Set(['procurando', 'pesando', 'impedancia', 'pronto']));
    await link.stop();
  });
});
