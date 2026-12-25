/**
 * Conduz uma pesagem, do primeiro pacote ao resultado. Sem relógio próprio: quem usa chama
 * `tick` de tempos em tempos. Assim dá para testar cada situação.
 */
import type { GivenComposition, Protocol, Reading } from './types';

export type Phase = 'procurando' | 'pesando' | 'impedancia' | 'pronto';

export interface WeighResult {
  weightKg: number;
  impedance?: number;
  given?: GivenComposition;
  protocol: Protocol;
  deviceKey: string;
  deviceId: string;
  name?: string;
  confidence: Reading['confidence'];
  at: number;
}

export interface SessionState {
  phase: Phase;
  weightKg: number;
  name?: string;
  result?: WeighResult;
}

interface Options {
  /** Só aceita esta balança. */
  pairedKey?: string;
  /** Última pesagem salva: muitas balanças repetem o último resultado por alguns segundos. */
  lastSaved?: { deviceKey?: string; weightKg: number; impedance?: number };
}

const ON_SCALE_KG = 5;
const IMPEDANCE_WAIT = 12_000;
const SILENCE_AFTER_LOCK = 5_000;
const SILENCE_WHILE_WEIGHING = 6_000;
/** Sem aviso de peso travado: peso parado por este tempo vale como travado. */
const STILL_NO_FLAG = 3_000;
/** Com aviso previsto no protocolo, mas que nunca chega. */
const STILL_WITH_FLAG = 8_000;

export class WeighSession {
  private readonly ignored = new Set<string>();
  private echo: Options['lastSaved'];
  private key: string | null = null;
  private last: Reading | null = null;
  private stillSince = 0;
  private stillCount = 0;
  private lockedAt: number | null = null;
  private seen = new Map<string, { min: number; max: number }>();
  private state: SessionState = { phase: 'procurando', weightKg: 0 };

  constructor(private readonly opts: Options = {}) {
    this.echo = opts.lastSaved;
  }

  get current(): SessionState {
    return this.state;
  }

  /** A pessoa disse que esta não é a balança dela. */
  reject(deviceKey: string): void {
    this.ignored.add(deviceKey);
    this.reset();
  }

  reset(): void {
    this.key = null;
    this.last = null;
    this.lockedAt = null;
    this.stillCount = 0;
    this.state = { phase: 'procurando', weightKg: 0 };
  }

  push(r: Reading): SessionState {
    if (this.state.phase === 'pronto' || this.ignored.has(r.deviceKey)) return this.state;
    if (this.opts.pairedKey && r.deviceKey !== this.opts.pairedKey) return this.state;
    if (this.key && r.deviceKey !== this.key) return this.state;
    if (this.isEcho(r)) return this.state;

    const range = this.seen.get(r.deviceKey);
    if (range) {
      range.min = Math.min(range.min, r.weightKg);
      range.max = Math.max(range.max, r.weightKg);
    } else {
      this.seen.set(r.deviceKey, { min: r.weightKg, max: r.weightKg });
    }

    if (r.weightKg < ON_SCALE_KG) {
      // Saiu antes de terminar: o peso já travado continua valendo.
      if (this.lockedAt !== null && this.last) return this.finish(this.last);
      if (this.key) this.reset();
      return this.state;
    }
    if (r.confidence === 'fraco' && !this.opts.pairedKey && !this.moved(r.deviceKey)) return this.state;

    this.key = r.deviceKey;
    const same = this.last !== null && Math.abs(this.last.weightKg - r.weightKg) <= 0.051;
    if (same) {
      this.stillCount++;
    } else {
      this.stillSince = r.at;
      this.stillCount = 1;
      if (this.lockedAt !== null && !r.stable) this.lockedAt = null;
    }
    this.last = { ...r, impedance: r.impedance ?? (same ? this.last?.impedance : undefined) };
    this.state = { phase: this.lockedAt === null ? 'pesando' : 'impedancia', weightKg: r.weightKg, name: r.name };

    if (this.lockedAt === null && (r.stable || this.heldStill(r))) {
      this.lockedAt = r.at;
      this.state = { ...this.state, phase: 'impedancia' };
    }
    const complete = this.last.given !== undefined || this.last.impedance !== undefined;
    // A impedância pode aparecer um pouco antes do aviso de travado; só vale depois dele.
    if (this.lockedAt !== null && complete && (r.stable || !r.hasStableFlag)) return this.finish(this.last);
    return this.tick(r.at);
  }

  tick(now: number): SessionState {
    if (!this.last || this.state.phase === 'pronto') return this.state;
    const quiet = now - this.last.at;
    if (this.lockedAt !== null) {
      if (now - this.lockedAt >= IMPEDANCE_WAIT || quiet >= SILENCE_AFTER_LOCK) return this.finish(this.last);
    } else if (quiet >= SILENCE_WHILE_WEIGHING) {
      // Parou de transmitir com o peso repetido: era o resultado final.
      if (this.stillCount >= 3) return this.finish(this.last);
      this.reset();
    }
    return this.state;
  }

  private heldStill(r: Reading): boolean {
    const still = r.at - this.stillSince;
    return r.hasStableFlag ? this.stillCount >= 6 && still >= STILL_WITH_FLAG : this.stillCount >= 4 && still >= STILL_NO_FLAG;
  }

  private moved(key: string): boolean {
    const s = this.seen.get(key);
    return !!s && s.max - s.min >= ON_SCALE_KG;
  }

  private isEcho(r: Reading): boolean {
    const e = this.echo;
    if (!e) return false;
    const same =
      (!e.deviceKey || e.deviceKey === r.deviceKey) &&
      Math.abs(e.weightKg - r.weightKg) < 0.011 &&
      (e.impedance === undefined || r.impedance === undefined || Math.abs(e.impedance - r.impedance) < 0.11);
    if (!same) this.echo = undefined;
    return same;
  }

  private finish(r: Reading): SessionState {
    const { weightKg, impedance, given, protocol, deviceKey, deviceId, name, confidence, at } = r;
    this.state = {
      phase: 'pronto',
      weightKg,
      name,
      result: { weightKg, impedance, given, protocol, deviceKey, deviceId, name, confidence, at },
    };
    return this.state;
  }
}
