/** Bluetooth pelo app instalado (CoreBluetooth, via plugin do Capacitor). */
import { BleClient, type ScanResult } from '@capacitor-community/bluetooth-le';
import { fromView } from '../core/scale/bytes';
import type { Advertisement } from '../core/scale/types';
import { BleError, type Link, type Source } from './fonte';

function toAdvertisement(r: ScanResult): Advertisement {
  return {
    deviceId: r.device.deviceId,
    name: r.localName ?? r.device.name,
    rssi: r.rssi,
    manufacturer: Object.entries(r.manufacturerData ?? {}).map(([id, view]) => ({ companyId: Number(id), data: fromView(view) })),
    serviceData: Object.entries(r.serviceData ?? {}).map(([uuid, view]) => ({ uuid: uuid.toLowerCase(), data: fromView(view) })),
    serviceUuids: (r.uuids ?? []).map((u) => u.toLowerCase()),
    at: Date.now(),
  };
}

export class NativeSource implements Source {
  readonly kind = 'nativo';

  async start(onAdvertisement: (ad: Advertisement) => void, vivo = () => true): Promise<void> {
    try {
      await BleClient.initialize();
    } catch (e) {
      const text = String((e as Error).message ?? e);
      throw new BleError(/denied|unauthor/i.test(text) ? 'sem_permissao' : /unsupported/i.test(text) ? 'sem_suporte' : 'falhou', text);
    }
    if (!vivo()) return;
    if (!(await BleClient.isEnabled())) throw new BleError('desligado');
    if (!vivo()) return;
    // Uma varredura esquecida faz a próxima falhar com "Already scanning".
    await BleClient.stopLEScan().catch(() => undefined);
    // Daqui em diante o plugin enfileira as chamadas: um stop() posterior sempre alcança esta varredura.
    if (!vivo()) return;
    try {
      await BleClient.requestLEScan({ allowDuplicates: true }, (r) => onAdvertisement(toAdvertisement(r)));
    } catch (e) {
      throw new BleError('falhou', String((e as Error).message ?? e));
    }
  }

  async stop(): Promise<void> {
    await BleClient.stopLEScan().catch(() => undefined);
  }

  async connect(deviceId: string, onClose: () => void): Promise<Link> {
    await BleClient.connect(deviceId, onClose, { timeout: 10_000 });
    return {
      subscribe: (service, characteristic, onData) =>
        BleClient.startNotifications(deviceId, service, characteristic, (v) => onData(fromView(v))),
      write: (service, characteristic, bytes) =>
        BleClient.writeWithoutResponse(deviceId, service, characteristic, new DataView(bytes.slice().buffer)),
      close: () => BleClient.disconnect(deviceId).catch(() => undefined),
    };
  }
}

export const openIosSettings = (): Promise<void> => BleClient.openAppSettings().catch(() => undefined);
