/** Escolhe por onde ouvir a balança neste aparelho. */
import { env } from '../plataforma/ambiente';
import type { Advertisement } from '../core/scale/types';
import { hasWebBluetooth, WebSource } from './navegador';
import { DemoSource } from './simulado';
import { BleError, type Link, type Source } from './fonte';

/** O código nativo só é carregado dentro do app instalado. */
class LazyNative implements Source {
  readonly kind = 'nativo';
  private real: Source | null = null;
  async start(on: (ad: Advertisement) => void, vivo?: () => boolean): Promise<void> {
    this.real ??= new (await import('./nativo')).NativeSource();
    await this.real.start(on, vivo);
  }
  async stop(): Promise<void> {
    await this.real?.stop();
  }
  async connect(deviceId: string, onClose: () => void): Promise<Link> {
    if (!this.real?.connect) throw new BleError('falhou');
    return this.real.connect(deviceId, onClose);
  }
}

/** null quando este lugar não tem Bluetooth: resta digitar o peso. */
export function pickSource(demo?: { weightKg: number; impedance: number }): Source | null {
  if (demo) return new DemoSource(demo);
  if (env === 'app') return new LazyNative();
  if (env === 'navegador' && hasWebBluetooth()) return new WebSource();
  return null;
}
