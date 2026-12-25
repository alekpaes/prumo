/**
 * Balanças OKOK que só transmitem (não aceitam conexão): o peso viaja no campo
 * "manufacturer data" do anúncio Bluetooth. Formatos documentados pelo projeto
 * openScale; esta é uma implementação própria.
 *
 * O openScale reconhece a variante C0 comparando o MAC de dentro do pacote com o MAC do
 * aparelho. O iPhone esconde o MAC real, então aqui a validação é pela estrutura do pacote e
 * pela confirmação da pessoa na primeira pesagem. Depois disso, o MAC embutido vira a
 * identidade da balança.
 */
import { toHex, u16be, u16le, xor } from './bytes';
import { LB, STONE, plausibleImpedance, plausibleWeight, type Advertisement, type Reading } from './types';

const KNOWN_NAMES = /^(adv|chipsea|yoda|okok|bb-am|omiya)/i;

/**
 * Byte de atributos, comum às variantes:
 * bit 0 = travado; bits 1-2 = casas decimais; bits 3-4 = unidade.
 */
export function decodeWeight(hi: number, lo: number, attr: number): number {
  const unit = (attr >> 3) & 3;
  const digits = [10, 1, 100, 10][(attr >> 1) & 3];
  if (unit === 3) return hi * STONE + (lo / digits) * LB;
  const value = ((hi << 8) | lo) / digits;
  return unit === 0 ? value : unit === 1 ? value / 2 : value * LB;
}

const macOf = (d: Uint8Array, at: number): string => toHex(d.subarray(at, at + 6)).replaceAll(' ', ':');

type Partial_ = Pick<Reading, 'protocol' | 'weightKg' | 'stable' | 'hasStableFlag' | 'confidence' | 'deviceKey'> & {
  ohm?: number;
};

function v20(d: Uint8Array): Partial_ | null {
  if (d.length !== 19 || xor(d, 0, 12, 0x20) !== d[12]) return null;
  return {
    protocol: 'okok-v20',
    weightKg: decodeWeight(d[8], d[9], d[6]),
    stable: (d[6] & 1) === 1,
    hasStableFlag: true,
    ohm: u16be(d, 10) / 10,
    confidence: 'verificado',
    deviceKey: '',
  };
}

function v11(d: Uint8Array): Partial_ | null {
  if (d.length !== 23 || xor(d, 0, 16, 0xca ^ 0x11) !== d[16]) return null;
  return {
    protocol: 'okok-v11',
    weightKg: decodeWeight(d[3], d[4], d[9]),
    stable: (d[9] & 1) === 1,
    hasStableFlag: true,
    // Inferência: os campos seguem a ordem da C0 (peso, impedância, produto, atributos, MAC),
    // deslocados em 3 bytes. O openScale ignora este campo; aqui ele só vale se for plausível.
    ohm: u16be(d, 5) / 10,
    confidence: 'verificado',
    deviceKey: '',
  };
}

function vf0(d: Uint8Array): Partial_ | null {
  if (d.length < 4) return null;
  return {
    protocol: 'okok-vf0',
    weightKg: u16le(d, 2) / 10,
    stable: false,
    hasStableFlag: false,
    confidence: 'fraco',
    deviceKey: '',
  };
}

function c0(d: Uint8Array, name: string | undefined): Partial_ | null {
  if (d.length < 13) return null;
  const mac = d.subarray(7, 13);
  const emptyMac = mac.every((b) => b === 0) || mac.every((b) => b === 0xff);
  if (emptyMac) return null;
  return {
    protocol: 'okok-c0',
    weightKg: decodeWeight(d[0], d[1], d[6]),
    stable: (d[6] & 1) === 1,
    hasStableFlag: true,
    ohm: u16be(d, 2) / 10,
    confidence: d.length === 13 || KNOWN_NAMES.test(name ?? '') ? 'estrutura' : 'fraco',
    deviceKey: macOf(d, 7),
  };
}

/** Tenta ler um anúncio como balança OKOK. Devolve null se não for uma. */
export function decodeOkok(ad: Advertisement): Reading | null {
  for (const { companyId, data } of ad.manufacturer) {
    const hit =
      companyId === 0x20ca ? v20(data)
      : companyId === 0x11ca ? v11(data)
      : companyId === 0xf0ff ? vf0(data)
      : (companyId & 0xff) === 0xc0 ? c0(data, ad.name)
      : null;
    if (!hit || !plausibleWeight(hit.weightKg)) continue;
    const { ohm, ...rest } = hit;
    return {
      ...rest,
      deviceKey: rest.deviceKey || ad.deviceId,
      impedance: ohm !== undefined && plausibleImpedance(ohm) ? ohm : undefined,
      deviceId: ad.deviceId,
      name: ad.name,
      at: ad.at,
    };
  }
  return null;
}
