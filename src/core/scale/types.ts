/** Formato comum entre os adaptadores Bluetooth e os decodificadores. */

export interface Advertisement {
  /** Identificador dado pelo sistema. No iPhone é um UUID local, nunca o MAC real. */
  deviceId: string;
  name?: string;
  rssi?: number;
  manufacturer: { companyId: number; data: Uint8Array }[];
  serviceData: { uuid: string; data: Uint8Array }[];
  serviceUuids: string[];
  /** Milissegundos (Date.now). */
  at: number;
}

export type Protocol =
  | 'okok-v20'
  | 'okok-v11'
  | 'okok-vf0'
  | 'okok-c0'
  | 'chipsea-gatt'
  | 'padrao-gatt'
  | 'aprendido'
  | 'simulada';

/** Valores que a própria balança (ou outro app) já calculou. */
export interface GivenComposition {
  fatPct?: number;
  waterPct?: number;
  /** Músculo esquelético, em % do peso. */
  musclePct?: number;
  boneKg?: number;
  visceral?: number;
  bmr?: number;
}

export interface Reading {
  protocol: Protocol;
  weightKg: number;
  /** A balança avisou que o peso travou. */
  stable: boolean;
  /** Falso quando o protocolo não tem aviso de peso travado. */
  hasStableFlag: boolean;
  /** Ohms. Ausente enquanto a balança não terminou (ou se a pessoa está de meia/calçado). */
  impedance?: number;
  given?: GivenComposition;
  /**
   * verificado: passou na soma de verificação ou veio de uma conexão com a balança.
   * estrutura: o formato confere, mas não há soma de verificação.
   * fraco: só o fabricante confere; exige confirmação da pessoa.
   */
  confidence: 'verificado' | 'estrutura' | 'fraco';
  /** MAC embutido no pacote, quando existe; senão, o identificador do sistema. */
  deviceKey: string;
  deviceId: string;
  name?: string;
  at: number;
}

export const LB = 0.45359237;
export const STONE = 6.35029318;

/** Impedância entre os pés fora desta faixa é ruído, meia ou calçado. */
export const plausibleImpedance = (ohm: number): boolean => ohm >= 100 && ohm <= 1500;
export const plausibleWeight = (kg: number): boolean => kg >= 0 && kg <= 300;
