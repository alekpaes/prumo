/** Une a fonte de Bluetooth, os decodificadores e a condução da pesagem. */
import { decodeLearned, type LearnedFormat, type RawSample } from '../core/scale/aprender';
import { toHex } from '../core/scale/bytes';
import { CHIPSEA, ChipseaDecoder, chipseaHello, isChipseaName } from '../core/scale/chipsea';
import { decodeOkok } from '../core/scale/okok';
import { decodeBodyComposition, decodeWeightMeasurement, PADRAO } from '../core/scale/padrao';
import { WeighSession, type SessionState } from '../core/scale/sessao';
import type { Advertisement, Protocol, Reading } from '../core/scale/types';
import { BleError, type Link, type Problem, type Source } from './fonte';

export interface LinkState {
  status: 'parado' | 'ligando' | 'ouvindo' | 'erro';
  problem?: Problem;
  detail?: string;
  /** Quantos anúncios Bluetooth chegaram, de qualquer aparelho. */
  heard: number;
  connecting: boolean;
  session: SessionState;
  /** Outra balança com alguém em cima, quando já existe uma pareada. */
  other?: Reading;
}

export interface LinkOptions {
  pairedKey?: string;
  learned?: LearnedFormat[];
  lastSaved?: { deviceKey?: string; weightKg: number; impedance?: number };
  person?: { male: boolean; age: number; heightCm: number };
}

export interface HeardDevice {
  deviceId: string;
  name?: string;
  rssi?: number;
  count: number;
  lastAt: number;
  /** Protocolo reconhecido, se houver. */
  protocol?: Protocol;
  /** Últimos pacotes diferentes, do mais novo para o mais antigo. */
  packets: { source: string; hex: string; at: number }[];
}

const MAX_SAMPLES = 1500;
const RETRY_CONNECT = 4_000;

export class ScaleLink {
  state: LinkState;
  private session: WeighSession;
  private readonly samples: RawSample[] = [];
  private readonly devices = new Map<string, HeardDevice>();
  private readonly tried = new Map<string, number>();
  private link: Link | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private alive = false;

  constructor(
    private readonly source: Source,
    private readonly options: LinkOptions,
    private readonly onChange: (s: LinkState) => void,
  ) {
    this.session = new WeighSession(options);
    this.state = { status: 'parado', heard: 0, connecting: false, session: this.session.current };
  }

  private set(patch: Partial<LinkState>): void {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  async start(): Promise<void> {
    this.alive = true;
    this.set({ status: 'ligando', problem: undefined, detail: undefined });
    try {
      await this.source.start(this.hear, () => this.alive);
      // Fechada durante a espera: stop() já parou a varredura, e parar de novo derrubaria a da próxima tela.
      if (!this.alive) return;
      this.run();
    } catch (e) {
      this.fail(e);
    }
  }

  /** Caminho alternativo: a pessoa escolhe a balança numa lista do navegador. */
  async pick(): Promise<void> {
    if (!this.source.pick) return;
    this.alive = true;
    try {
      const chosen = await this.source.pick(this.hear);
      if (!this.alive) return;
      this.run();
      await this.connect(chosen.deviceId, chosen.name);
    } catch (e) {
      this.fail(e);
    }
  }

  private run(): void {
    this.set({ status: 'ouvindo', problem: undefined });
    this.timer ??= setInterval(() => this.publish(this.session.tick(Date.now())), 400);
  }

  private fail(e: unknown): void {
    if (!this.alive) return;
    const err = e instanceof BleError ? e : new BleError('falhou', String((e as Error)?.message ?? e));
    this.set({ status: 'erro', problem: err.problem, detail: err.message });
  }

  async stop(): Promise<void> {
    this.alive = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const link = this.link;
    this.link = null;
    await Promise.allSettled([this.source.stop(), link?.close()]);
  }

  reject(deviceKey: string): void {
    this.session.reject(deviceKey);
    this.publish(this.session.current, true);
  }

  restart(): void {
    this.session = new WeighSession(this.options);
    this.publish(this.session.current, true);
  }

  private publish(next: SessionState, force = false): void {
    if (force || next !== this.state.session) this.set({ session: next });
  }

  private readonly hear = (ad: Advertisement): void => {
    if (!this.alive) return;
    this.state.heard++;
    const raw = rawSamples(ad);
    raw.forEach((s) => this.record(s, ad));
    const reading = decodeOkok(ad) ?? raw.map((s) => decodeLearned(s, this.options.learned ?? [])).find((r) => r !== null) ?? null;
    if (reading) this.read(reading);
    else if (isChipseaName(ad.name) || ad.serviceUuids.some((u) => u === PADRAO.weightService || u === PADRAO.bodyService)) {
      void this.connect(ad.deviceId, ad.name);
    }
    // Atualiza o contador de vez em quando; cada anúncio redesenhar a tela seria demais.
    if (this.state.heard === 1 || this.state.heard % 25 === 0) this.set({});
  };

  private read(r: Reading): void {
    const d = this.devices.get(r.deviceId);
    if (d) d.protocol = r.protocol;
    const { pairedKey } = this.options;
    if (pairedKey && r.deviceKey !== pairedKey) {
      // Algumas balanças mudam de identificador; a tela oferece trocar.
      if (r.weightKg >= 5 && r.stable && this.state.other?.deviceKey !== r.deviceKey) this.set({ other: r });
      return;
    }
    this.publish(this.session.push(r));
  }

  private record(s: RawSample, ad: Pick<Advertisement, 'name' | 'rssi'>): void {
    this.samples.push(s);
    if (this.samples.length > MAX_SAMPLES) this.samples.splice(0, this.samples.length - MAX_SAMPLES);
    const d = this.devices.get(s.deviceId) ?? { deviceId: s.deviceId, count: 0, lastAt: 0, packets: [] };
    d.name = ad.name ?? d.name;
    d.rssi = ad.rssi ?? d.rssi;
    d.count++;
    d.lastAt = s.at;
    const hex = toHex(s.bytes);
    if (d.packets[0]?.hex !== hex) d.packets = [{ source: s.source, hex, at: s.at }, ...d.packets].slice(0, 12);
    this.devices.set(s.deviceId, d);
  }

  private async connect(deviceId: string, name?: string): Promise<void> {
    const now = Date.now();
    if (!this.source.connect || this.link || this.state.connecting || now - (this.tried.get(deviceId) ?? 0) < RETRY_CONNECT) return;
    this.tried.set(deviceId, now);
    this.set({ connecting: true });
    try {
      const link = await this.source.connect(deviceId, () => {
        this.link = null;
        this.tried.set(deviceId, Date.now());
      });
      if (!this.alive) return void link.close();
      this.link = link;
      const got = await Promise.allSettled([
        this.listenChipsea(link, deviceId, name),
        this.listenStandard(link, deviceId, name, PADRAO.weightService, PADRAO.weight, decodeWeightMeasurement),
        this.listenStandard(link, deviceId, name, PADRAO.bodyService, PADRAO.body, decodeBodyComposition),
      ]);
      if (got.every((x) => x.status === 'rejected')) {
        await link.close();
        this.link = null;
      }
    } catch {
      // Tenta de novo quando a balança anunciar outra vez.
    } finally {
      if (this.alive) this.set({ connecting: false });
    }
  }

  private async listenChipsea(link: Link, deviceId: string, name?: string): Promise<void> {
    const decoder = new ChipseaDecoder();
    await link.subscribe(CHIPSEA.service, CHIPSEA.notify, (bytes) => {
      const at = Date.now();
      this.record({ deviceId, name, source: 'g:fff0/fff1', bytes, at }, { name });
      const f = decoder.feed(bytes);
      // Registros guardados são de pesagens passadas, talvez de outra pessoa.
      if (!f || f.storedAt !== undefined) return;
      this.read({
        protocol: 'chipsea-gatt', weightKg: f.weightKg, stable: f.stable, hasStableFlag: true, given: f.given,
        confidence: 'verificado', deviceKey: deviceId, deviceId, name, at,
      });
    });
    const person = this.options.person ?? { male: true, age: 40, heightCm: 170 };
    await link.write(CHIPSEA.service, CHIPSEA.write, chipseaHello(person, new Date()));
  }

  private async listenStandard(
    link: Link, deviceId: string, name: string | undefined, service: string, characteristic: string,
    decode: typeof decodeWeightMeasurement | typeof decodeBodyComposition,
  ): Promise<void> {
    await link.subscribe(service, characteristic, (bytes) => {
      const at = Date.now();
      this.record({ deviceId, name, source: `g:${service.slice(4, 8)}/${characteristic.slice(4, 8)}`, bytes, at }, { name });
      const f = decode(bytes);
      const weightKg = f?.weightKg ?? this.state.session.weightKg;
      if (!f || !weightKg) return;
      this.read({
        protocol: 'padrao-gatt', weightKg, stable: true, hasStableFlag: true, impedance: f.impedance, given: f.given,
        confidence: 'verificado', deviceKey: deviceId, deviceId, name, at,
      });
    });
  }

  /** Aparelhos ouvidos, com os que parecem balança primeiro. */
  heardDevices(): HeardDevice[] {
    return [...this.devices.values()].sort((a, b) => Number(!!b.protocol) - Number(!!a.protocol) || (b.rssi ?? -200) - (a.rssi ?? -200));
  }
  rawLog(): readonly RawSample[] {
    return this.samples;
  }
}

function rawSamples(ad: Advertisement): RawSample[] {
  const base = { deviceId: ad.deviceId, name: ad.name, at: ad.at };
  return [
    ...ad.manufacturer.map(({ companyId, data }) => ({ ...base, source: 'm', bytes: Uint8Array.from([companyId & 0xff, companyId >> 8, ...data]) })),
    ...ad.serviceData.map(({ uuid, data }) => ({ ...base, source: `s:${uuid.slice(0, 8)}`, bytes: data })),
  ];
}
