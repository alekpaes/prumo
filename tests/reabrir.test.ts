import { beforeEach, expect, it, vi } from 'vitest';
import { okokFrame } from '../src/ble/simulado';

/** O plugin de Bluetooth do iPhone: uma varredura por vez, chamadas em fila. */
const radio = vi.hoisted(() => ({ ouvindo: null as null | ((r: unknown) => void), permitir: [] as (() => void)[] }));
vi.mock('@capacitor-community/bluetooth-le', () => ({
  BleClient: {
    initialize: () => new Promise<void>((ok) => radio.permitir.push(ok)),
    isEnabled: async () => true,
    requestLEScan: async (_: object, f: (r: unknown) => void) => { radio.ouvindo = f; },
    stopLEScan: async () => { radio.ouvindo = null; },
  },
}));
const { NativeSource } = await import('../src/ble/nativo');
const { ScaleLink } = await import('../src/ble/ligacao');

beforeEach(() => { radio.ouvindo = null; radio.permitir = []; });
const respira = () => new Promise((r) => setTimeout(r, 5));

it.each([[[0, 1]], [[1, 0]]])('fechar durante o pedido de permissão e reabrir não derruba a nova pesagem (ordem %j)', async (ordem) => {
  const fonte = new NativeSource();
  const velha = new ScaleLink(fonte, {}, () => undefined), nova = new ScaleLink(fonte, {}, () => undefined);
  void velha.start();
  await velha.stop();
  void nova.start();
  for (const i of ordem) { radio.permitir[i]!(); await respira(); }
  expect(nova.state.status).toBe('ouvindo');
  const data = okokFrame(80, 500, true);
  radio.ouvindo?.({ device: { deviceId: 'X' }, manufacturerData: { [0x4ac0]: new DataView(data.buffer) } });
  expect(nova.state.session.weightKg).toBe(80);
  await nova.stop();
  expect(radio.ouvindo).toBeNull();
});

it('fechar durante o pedido de permissão não deixa o Bluetooth ouvindo', async () => {
  const l = new ScaleLink(new NativeSource(), {}, () => undefined);
  void l.start();
  await l.stop();
  radio.permitir[0]!();
  await respira();
  expect(radio.ouvindo).toBeNull();
});
