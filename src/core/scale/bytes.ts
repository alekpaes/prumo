/** Leitura de bytes usada por todos os decodificadores. */

export const u16be = (b: Uint8Array, i: number): number => (b[i] << 8) | b[i + 1];
export const u16le = (b: Uint8Array, i: number): number => (b[i + 1] << 8) | b[i];
export const u32be = (b: Uint8Array, i: number): number =>
  ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;

/** XOR dos bytes [from, to), partindo de `seed`. */
export function xor(b: Uint8Array, from: number, to: number, seed = 0): number {
  let acc = seed;
  for (let i = from; i < to; i++) acc ^= b[i];
  return acc & 0xff;
}

export const toHex = (b: Uint8Array): string =>
  Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(' ');

export function fromHex(text: string): Uint8Array {
  const clean = text.replace(/[^0-9a-f]/gi, '');
  if (clean.length % 2) throw new Error('Hexadecimal com número ímpar de dígitos');
  return Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16));
}

/** Copia um DataView para Uint8Array, respeitando deslocamento e tamanho da janela. */
export const fromView = (v: DataView): Uint8Array =>
  new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
