/** Balança de mentira: transmite os mesmos bytes de uma OKOK real, para ver o app funcionando. */
import type { Advertisement } from '../core/scale/types';
import type { Source } from './fonte';

const MAC = [0x0c, 0x11, 0x22, 0x33, 0x44, 0x55];

export function okokFrame(kg: number, ohm: number, stable: boolean): Uint8Array {
  const w = Math.round(kg * 100);
  const z = Math.round(ohm * 10);
  return Uint8Array.from([w >> 8, w & 0xff, z >> 8, z & 0xff, 0, 0, stable ? 0x25 : 0x24, ...MAC]);
}

export class DemoSource implements Source {
  readonly kind = 'simulado';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly target: { weightKg: number; impedance: number }) {}

  async start(onAdvertisement: (ad: Advertisement) => void): Promise<void> {
    await this.stop();
    const { weightKg, impedance } = this.target;
    const began = Date.now();
    this.timer = setInterval(() => {
      const t = (Date.now() - began) / 1000 - 1.6;
      // Sobe, passa um pouco do ponto, assenta, trava e mede a impedância.
      const kg = t < 0 ? 0 : t < 3 ? weightKg * (1 - Math.exp(-t * 2.4) * Math.cos(t * 5)) : weightKg;
      const data = okokFrame(Math.max(0, kg), t > 6 ? impedance : 0, t > 3.6);
      onAdvertisement({
        deviceId: 'balanca-de-demonstracao', name: 'Balança de demonstração', rssi: -52,
        manufacturer: [{ companyId: 0x4ac0, data }], serviceData: [], serviceUuids: [], at: Date.now(),
      });
    }, 140);
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
