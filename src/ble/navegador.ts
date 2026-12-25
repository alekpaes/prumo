/**
 * Bluetooth em navegadores.
 *
 * No iPhone, o Safari não oferece Bluetooth para páginas; o navegador Bluefy oferece. A partir da
 * versão 3.8.2 ele tem `navigator.bluetooth.watchAdvertisements()`, que ouve todos os aparelhos em
 * volta, desde que "Enable BLE Advertisements" esteja ligado nos ajustes dele.
 */
import { fromView } from '../core/scale/bytes';
import { CHIPSEA } from '../core/scale/chipsea';
import { PADRAO } from '../core/scale/padrao';
import type { Advertisement } from '../core/scale/types';
import { BleError, type Link, type Source } from './fonte';

interface AdEvent extends Event {
  device: BluetoothDevice;
  name?: string;
  rssi?: number;
  uuids?: string[];
  manufacturerData?: Map<number, DataView>;
  serviceData?: Map<string, DataView>;
}
/** Partes que só alguns navegadores têm. */
interface WideBluetooth extends EventTarget {
  watchAdvertisements?: () => Promise<void>;
  unwatchAdvertisements?: () => Promise<void> | void;
  requestLEScan?: (o: object) => Promise<{ stop(): void }>;
  requestDevice?: (o: object) => Promise<BluetoothDevice>;
  getAvailability?: () => Promise<boolean>;
}

const radio = (): WideBluetooth | undefined =>
  typeof navigator === 'undefined' ? undefined : ((navigator as { bluetooth?: unknown }).bluetooth as WideBluetooth | undefined);

export const isIphone = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const hasWebBluetooth = (): boolean => !!radio();
/** Ouve tudo em volta sem a pessoa escolher aparelho. */
export const canListenAll = (): boolean => !!(radio()?.watchAdvertisements || radio()?.requestLEScan);

/** 'fff0' e 0xfff0 viram o formato longo, como no app nativo. */
const longUuid = (u: string | number): string => {
  const t = typeof u === 'number' ? u.toString(16) : u.toLowerCase();
  return t.length <= 8 ? `${t.padStart(8, '0')}-0000-1000-8000-00805f9b34fb` : t;
};

function toAdvertisement(e: AdEvent): Advertisement {
  return {
    deviceId: e.device?.id ?? 'desconhecido',
    name: e.name || e.device?.name || undefined,
    rssi: e.rssi,
    manufacturer: Array.from(e.manufacturerData ?? [], ([id, v]) => ({ companyId: Number(id), data: fromView(v) })),
    serviceData: Array.from(e.serviceData ?? [], ([uuid, v]) => ({ uuid: longUuid(uuid), data: fromView(v) })),
    serviceUuids: (e.uuids ?? []).map(longUuid),
    at: Date.now(),
  };
}

function translate(e: unknown): BleError {
  if (e instanceof BleError) return e;
  const { name = '', message = '' } = e as DOMException;
  const text = `${name} ${message}`;
  if (/cancel|NotFoundError|AbortError/i.test(text)) return new BleError('cancelado', text);
  if (/NotAllowed|Security|denied|permission/i.test(text)) return new BleError('sem_permissao', text);
  if (/adapter|powered|turned off|disabled/i.test(text)) return new BleError(isIphone() && /advert/i.test(text) ? 'anuncios_desligados' : 'desligado', text);
  if (/NotSupported/i.test(text)) return new BleError(isIphone() ? 'anuncios_desligados' : 'sem_suporte', text);
  return new BleError('falhou', text);
}

const COMPANIES = [0x20ca, 0x11ca, 0xf0ff, ...Array.from({ length: 256 }, (_, i) => (i << 8) | 0xc0)];

export class WebSource implements Source {
  readonly kind = 'navegador';
  private readonly devices = new Map<string, BluetoothDevice>();
  private undo: (() => void)[] = [];

  private listen(target: EventTarget, onAdvertisement: (ad: Advertisement) => void): void {
    const handler = (ev: Event) => {
      const e = ev as AdEvent;
      if (e.device) this.devices.set(e.device.id, e.device);
      onAdvertisement(toAdvertisement(e));
    };
    target.addEventListener('advertisementreceived', handler);
    this.undo.push(() => target.removeEventListener('advertisementreceived', handler));
  }

  async start(onAdvertisement: (ad: Advertisement) => void, vivo = () => true): Promise<void> {
    const bt = radio();
    if (!bt) throw new BleError('sem_suporte');
    await this.stop();
    if (!canListenAll()) throw new BleError(isIphone() ? 'anuncios_desligados' : 'sem_suporte');
    this.listen(bt, onAdvertisement);
    try {
      if (bt.watchAdvertisements) {
        await bt.watchAdvertisements();
        if (!vivo()) {
          // Só desliga se nenhuma outra tela começou a ouvir enquanto isso.
          if (!this.undo.length) void Promise.resolve(bt.unwatchAdvertisements?.()).catch(() => undefined);
          return;
        }
        this.undo.push(() => void Promise.resolve(bt.unwatchAdvertisements?.()).catch(() => undefined));
      } else {
        const scan = await bt.requestLEScan!({ acceptAllAdvertisements: true, keepRepeatedDevices: true });
        if (!vivo()) return scan.stop();
        this.undo.push(() => scan.stop());
      }
    } catch (e) {
      if (vivo()) await this.stop();
      throw translate(e);
    }
  }

  async stop(): Promise<void> {
    const undo = this.undo;
    this.undo = [];
    for (const f of undo.reverse()) {
      try {
        f();
      } catch {
        // Parar duas vezes não é problema.
      }
    }
  }

  async pick(onAdvertisement: (ad: Advertisement) => void): Promise<{ deviceId: string; name?: string }> {
    const bt = radio();
    if (!bt?.requestDevice) throw new BleError('sem_suporte');
    let device: BluetoothDevice;
    try {
      // Precisa ser a primeira espera depois do toque, senão o navegador recusa.
      device = await bt.requestDevice({
        acceptAllDevices: true,
        optionalServices: [CHIPSEA.service, PADRAO.weightService, PADRAO.bodyService],
        optionalManufacturerData: COMPANIES,
      });
    } catch (e) {
      throw translate(e);
    }
    this.devices.set(device.id, device);
    const watch = (device as BluetoothDevice & { watchAdvertisements?: (o?: object) => Promise<void> }).watchAdvertisements;
    if (watch) {
      const stop = new AbortController();
      this.listen(device, onAdvertisement);
      this.undo.push(() => stop.abort());
      await watch.call(device, { signal: stop.signal }).catch(() => undefined);
    }
    return { deviceId: device.id, name: device.name ?? undefined };
  }

  async connect(deviceId: string, onClose: () => void): Promise<Link> {
    const device = this.devices.get(deviceId);
    if (!device?.gatt) throw new BleError('falhou', 'Aparelho sem conexão disponível');
    device.addEventListener('gattserverdisconnected', onClose, { once: true });
    const server = await device.gatt.connect();
    const find = async (service: string, characteristic: string) => (await server.getPrimaryService(service)).getCharacteristic(characteristic);
    return {
      subscribe: async (service, characteristic, onData) => {
        const c = await find(service, characteristic);
        c.addEventListener('characteristicvaluechanged', () => {
          if (c.value) onData(fromView(c.value));
        });
        await c.startNotifications();
      },
      write: async (service, characteristic, bytes) => {
        const c = await find(service, characteristic);
        const data = bytes.slice().buffer as ArrayBuffer;
        // Navegadores mais antigos só têm writeValue.
        if (c.writeValueWithoutResponse) await c.writeValueWithoutResponse(data);
        else await c.writeValue(data);
      },
      close: async () => server.disconnect(),
    };
  }
}
