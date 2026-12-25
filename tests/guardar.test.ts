import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoState } from '../src/core/exemplo';
import { emptyState } from '../src/core/estado';
import type { AppState } from '../src/core/types';

type Doc = Record<string, unknown>;
/** Banco de mentira com as mesmas regras do real: leitura confirmada depois, documentos congelados. */
function fakeHost(docs: Record<string, Doc>, o: { delay?: number; user?: string | null } = {}) {
  const store = new Map(Object.entries(docs));
  const listeners = new Set<(s: unknown) => void>();
  const writes: string[] = [];
  const snap = (fromCache = false) => ({
    docs: [...store].map(([id, d]) => ({ id, exists: true, data: () => Object.freeze(d) })),
    metadata: { fromCache, hasPendingWrites: false },
  });
  const emit = () => listeners.forEach((l) => l(snap()));
  const db = {
    collection: (path: string) => {
      expect(path.split('/')).toHaveLength(3);
      return {
        doc: (id: string) => ({
          set: async (d: Doc) => { writes.push(id); store.set(id, structuredClone(d)); emit(); },
          delete: async () => { writes.push(`-${id}`); store.delete(id); emit(); },
        }),
        onSnapshot: (next: (s: unknown) => void) => {
          listeners.add(next);
          next(snap(true));
          setTimeout(() => next(snap()), o.delay ?? 1);
          return () => listeners.delete(next);
        },
      };
    },
  };
  const use = async (name: string) => (name === 'db' ? db : name === 'user' ? { id: async () => (o.user === undefined ? 'u1' : o.user) } : null);
  return { use, store, writes, emit };
}

const open = async (host: { use: unknown }, remote = vi.fn(), slow = vi.fn()) => {
  vi.resetModules();
  vi.stubGlobal('window', { claude: { use: host.use } });
  const mod = await import('../src/plataforma/guardar');
  return { ...(await mod.openVault(remote, slow)), remote, slow, mod };
};
const sample = (): AppState => ({ ...demoState(new Date(2026, 0, 20, 9)), demo: false });

beforeEach(() => { vi.unstubAllGlobals(); });

describe('dados na conta', () => {
  it('começo vazio: abre sem gravar nada', async () => {
    const host = fakeHost({});
    const { state, vault } = await open(host);
    expect(state).toBeNull();
    expect(vault.where).toBe('conta');
    expect(host.writes).toEqual([]);
  });

  it('grava em documentos por ano e lê de volta igual', async () => {
    const host = fakeHost({});
    const { vault } = await open(host);
    const s = sample();
    await vault.save(s);
    expect([...host.store.keys()].sort()).toEqual(['estado', 'medidas-2025', 'medidas-2026']);
    const again = await open(host);
    expect(again.state?.measurements).toHaveLength(s.measurements.length);
    expect(again.state?.profile).toEqual(JSON.parse(JSON.stringify(s.profile)));
    expect(again.state?.tapes).toEqual(s.tapes.map((t) => ({ ...t })));
  });

  it('conta demorada: avisa, espera e abre com os dados que já existiam', async () => {
    vi.useFakeTimers();
    try {
      const host = fakeHost({ estado: { ...JSON.parse(JSON.stringify(sample())), measurements: undefined } });
      const use = (name: string) => new Promise((r) => setTimeout(() => r(host.use(name)), 40_000));
      const slow = vi.fn();
      const opening = open({ use }, vi.fn(), slow);
      await vi.advanceTimersByTimeAsync(11_000);
      expect(slow).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(40_000);
      const { state, vault } = await opening;
      expect(vault.where).toBe('conta');
      expect(state?.profile?.heightCm).toBe(176);
      expect(host.writes).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('conta vazia aproveita o que ficou só no navegador', async () => {
    const local = new Map([['prumo', JSON.stringify(sample())]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => local.set(k, v), removeItem: (k: string) => local.delete(k) });
    const host = fakeHost({});
    const { state, vault } = await open(host);
    expect(vault.where).toBe('conta');
    expect(state?.measurements.length).toBe(sample().measurements.length);
    expect(host.writes).toContain('estado');
  });

  it('só regrava o documento que mudou', async () => {
    const host = fakeHost({});
    const { vault } = await open(host);
    const s = sample();
    await vault.save(s);
    host.writes.length = 0;
    await vault.save({ ...s, measurements: [...s.measurements, { id: 'n', at: '2026-01-21T10:00:00.000Z', weightKg: 80, source: 'manual' }] });
    expect(host.writes).toEqual(['medidas-2026']);
    host.writes.length = 0;
    await vault.save({ ...emptyState() });
    expect(host.writes.sort()).toEqual(['-medidas-2025', '-medidas-2026', 'estado']);
  });

  it('mudança feita em outro aparelho chega; a própria gravação, não', async () => {
    const host = fakeHost({});
    const { vault, remote, mod } = await open(host);
    const s = sample();
    await vault.save(s);
    expect(remote).not.toHaveBeenCalled();
    const other = mod.toDocs({ ...s, loads: { leg_press: 120 } });
    host.store.set('estado', other.get('estado') as Doc);
    host.emit();
    expect(remote).toHaveBeenCalledTimes(1);
    expect(remote.mock.calls[0][0].loads).toEqual({ leg_press: 120 });
  });

  it('sem conta, cai para o navegador; sem navegador, só memória', async () => {
    const { vault, state } = await open(fakeHost({}, { user: null }));
    expect(vault.where).toBe('memoria');
    expect(state).toBeNull();
  });

  it('cada documento cabe com folga no limite, mesmo com três pesagens por dia', async () => {
    const { mod } = await open(fakeHost({}));
    const measurements = Array.from({ length: 365 * 3 }, (_, i) => ({
      id: `abcdefgh${i}abcdefgh`, at: new Date(Date.UTC(2026, 0, 1, i * 8 + 3)).toISOString(), weightKg: 81.95, impedance: 512.4, source: 'balanca' as const, protocol: 'okok-c0' as const,
    })).filter((m) => m.at.startsWith('2026'));
    for (const [, d] of mod.toDocs({ ...emptyState(), measurements })) expect(JSON.stringify(d).length).toBeLessThan(200_000);
  });
});
