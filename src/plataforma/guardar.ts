/**
 * Onde os dados ficam: no aparelho (app), na conta (página dentro do Claude) ou no navegador.
 * Nada é gravado antes de a leitura terminar, para um começo vazio nunca apagar o que existe.
 */
import { Preferences } from '@capacitor/preferences';
import { readState } from '../core/estado';
import type { AppState, Measurement } from '../core/types';
import { claudeFeature, env, withLimit } from './ambiente';

export type Where = 'aparelho' | 'conta' | 'navegador' | 'memoria';
export interface Vault {
  where: Where;
  save(s: AppState): Promise<void>;
}
export interface Opened {
  vault: Vault;
  state: AppState | null;
}

const KEY = 'prumo';

async function openDevice(): Promise<Opened> {
  const { value } = await Preferences.get({ key: KEY });
  return {
    state: value ? readState(JSON.parse(value)) : null,
    vault: { where: 'aparelho', save: (s) => Preferences.set({ key: KEY, value: JSON.stringify(s) }) },
  };
}

function openBrowser(): Opened {
  try {
    const value = localStorage.getItem(KEY);
    localStorage.setItem(`${KEY}-teste`, '1');
    localStorage.removeItem(`${KEY}-teste`);
    // Pede ao navegador para não limpar estes dados sozinho.
    void navigator.storage?.persist?.().catch(() => undefined);
    return {
      state: value ? readState(JSON.parse(value)) : null,
      vault: { where: 'navegador', save: async (s) => localStorage.setItem(KEY, JSON.stringify(s)) },
    };
  } catch {
    return { state: null, vault: { where: 'memoria', save: async () => undefined } };
  }
}

// ---- Conta do Claude -------------------------------------------------------------------------

interface Snap {
  id: string;
  data(): Record<string, unknown> | undefined;
}
interface QuerySnap {
  docs: Snap[];
  metadata: { fromCache: boolean; hasPendingWrites: boolean };
}
interface DocRef {
  set(data: object): Promise<void>;
  delete(): Promise<void>;
}
interface Collection {
  doc(id: string): DocRef;
  onSnapshot(next: (s: QuerySnap) => void, error: (e: { code: string }) => void): () => void;
}
interface Db {
  collection(path: string): Collection;
}

/** Texto com as chaves em ordem, para comparar conteúdo vindo de lugares diferentes. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/** Medidas em um documento por ano: cada documento tem limite de tamanho. */
export function toDocs(s: AppState): Map<string, object> {
  const { measurements, ...rest } = s;
  const years = new Map<string, Measurement[]>();
  for (const m of measurements) {
    const y = m.at.slice(0, 4);
    years.set(y, [...(years.get(y) ?? []), m]);
  }
  const plain = (x: object) => JSON.parse(JSON.stringify(x)) as object;
  return new Map<string, object>([['estado', plain(rest)], ...[...years].map(([y, items]) => [`medidas-${y}`, plain({ items })] as const)]);
}

export function fromDocs(docs: Map<string, object>): AppState | null {
  const main = docs.get('estado');
  if (!main) return null;
  const measurements = [...docs].filter(([id]) => id.startsWith('medidas-')).sort(([a], [b]) => a.localeCompare(b)).flatMap(([, d]) => (d as { items?: unknown[] }).items ?? []);
  return readState({ ...main, measurements });
}

/** O visualizador pode levar mais de um minuto para dizer que não tem conta. */
const PATIENCE = 90_000;

async function openAccount(onRemote: (s: AppState) => void, onSlow: () => void): Promise<Opened | null> {
  // Desistir cedo mostraria um cadastro vazio para quem já tem dados: avisa e continua esperando.
  const timer = setTimeout(onSlow, 10_000);
  const [db, user] = await Promise.all([claudeFeature<Db>('db', PATIENCE), claudeFeature<{ id(): Promise<string | null> }>('user', PATIENCE)]);
  const id = db && user && (await withLimit(user.id(), PATIENCE));
  if (!db || !id) {
    clearTimeout(timer);
    return null;
  }
  const col = db.collection(`data/users/${id}`);
  /** O que o servidor tem, por documento. */
  const known = new Map<string, string>();
  let busy = false;
  let next: AppState | null = null;

  const flush = async () => {
    if (busy) return;
    busy = true;
    try {
      while (next) {
        const docs = toDocs(next);
        next = null;
        for (const [name, body] of docs) {
          const text = stable(body);
          if (known.get(name) === text) continue;
          await col.doc(name).set(body);
          known.set(name, text);
        }
        for (const name of [...known.keys()].filter((n) => !docs.has(n))) {
          await col.doc(name).delete();
          known.delete(name);
        }
      }
    } finally {
      busy = false;
    }
  };

  return new Promise((resolve) => {
    let ready = false;
    const vault: Vault = { where: 'conta', save: (s) => { next = s; return flush(); } };
    col.onSnapshot(
      (snap) => {
        // Cópia ainda não confirmada: pode faltar coisa, então não serve de base para gravar.
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        const docs = new Map(snap.docs.map((d) => [d.id, d.data() ?? {}] as const));
        const texts = new Map([...docs].map(([k, v]) => [k, stable(v)] as const));
        const changed = texts.size !== known.size || [...texts].some(([k, v]) => known.get(k) !== v);
        if (ready && (busy || next || !changed)) return;
        known.clear();
        texts.forEach((v, k) => known.set(k, v));
        const state = fromDocs(docs);
        if (!ready) {
          ready = true;
          clearTimeout(timer);
          resolve({ vault, state });
        } else if (state) onRemote(state);
      },
      () => {
        clearTimeout(timer);
        if (!ready) resolve(null);
      },
    );
  });
}

/**
 * @param onRemote dados mudaram em outro aparelho
 * @param onSlow a leitura passou de dez segundos e continua tentando
 */
export async function openVault(onRemote: (s: AppState) => void, onSlow: () => void): Promise<Opened> {
  if (env === 'app') return openDevice();
  if (env !== 'claude') return openBrowser();
  const account = await openAccount(onRemote, onSlow);
  if (!account) return openBrowser();
  if (account.state) return account;
  // Conta confirmada como vazia: aproveita o que tenha ficado só neste navegador.
  const { state } = openBrowser();
  if (state?.profile) await account.vault.save(state).catch(() => undefined);
  return { ...account, state };
}
