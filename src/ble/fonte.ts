/** Contrato comum das fontes de Bluetooth: app nativo, navegador com Bluetooth e simulador. */
import type { Advertisement } from '../core/scale/types';

export type Problem =
  /** Bluetooth desligado no aparelho. */
  | 'desligado'
  /** A pessoa negou a permissão. */
  | 'sem_permissao'
  /** Este navegador ou aparelho não tem Bluetooth para páginas. */
  | 'sem_suporte'
  /** No Bluefy, falta ligar "Enable BLE Advertisements". */
  | 'anuncios_desligados'
  | 'cancelado'
  | 'falhou';

export class BleError extends Error {
  constructor(readonly problem: Problem, detail = '') {
    super(detail || problem);
  }
}

export interface Link {
  subscribe(service: string, characteristic: string, onData: (bytes: Uint8Array) => void): Promise<void>;
  write(service: string, characteristic: string, bytes: Uint8Array): Promise<void>;
  close(): Promise<void>;
}

export interface Source {
  kind: 'nativo' | 'navegador' | 'simulado';
  /**
   * Começa a ouvir anúncios. Lança BleError.
   * Ligar o Bluetooth pode demorar (pedido de permissão). Se `vivo()` virar falso nesse meio-tempo, a
   * tela já fechou e outra pode estar ouvindo: a fonte desiste sem mexer na varredura da outra.
   */
  start(onAdvertisement: (ad: Advertisement) => void, vivo?: () => boolean): Promise<void>;
  stop(): Promise<void>;
  connect?(deviceId: string, onClose: () => void): Promise<Link>;
  /** Abre a lista de aparelhos do navegador, para quando ouvir tudo não é possível. */
  pick?(onAdvertisement: (ad: Advertisement) => void): Promise<{ deviceId: string; name?: string }>;
}
