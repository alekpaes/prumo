/** Estado do app em um só lugar, com gravação automática. */
import { useMemo, useSyncExternalStore } from 'react';
import { emptyState } from '../core/estado';
import { buildWeek, type DayMenu } from '../core/plan/cardapio';
import { trainingPlan, type TrainingPlan } from '../core/plan/treino';
import { overview, type Overview } from '../core/report/relatorio';
import type { AppState } from '../core/types';
import { dayKey } from '../core/util';
import { keptLoaded } from '../plataforma/ambiente';
import { openVault, type Vault, type Where } from '../plataforma/guardar';

interface Store {
  phase: 'carregando' | 'demorando' | 'pronto';
  state: AppState;
  where: Where;
  /** A última gravação falhou. */
  unsaved: boolean;
  /** Dia em uso; muda à meia-noite ou quando o app volta para a tela. */
  today: string;
}

let store: Store = { phase: 'carregando', state: emptyState(), where: 'memoria', unsaved: false, today: dayKey(new Date()) };
let vault: Vault | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(patch: Partial<Store>): void {
  store = { ...store, ...patch };
  listeners.forEach((l) => l());
}

export async function boot(): Promise<void> {
  const [opened] = await Promise.all([
    openVault(
      (remote) => { if (!store.state.demo) set({ state: remote }); },
      () => { if (store.phase !== 'pronto') set({ phase: 'demorando' }); },
    ),
    keptLoaded,
  ]);
  vault = opened.vault;
  set({ phase: 'pronto', where: opened.vault.where, state: opened.state ?? emptyState() });
}

async function save(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  // Os dados de exemplo nunca são gravados.
  if (!vault || store.state.demo) return;
  try {
    await vault.save(store.state);
    if (store.unsaved) set({ unsaved: false });
  } catch {
    set({ unsaved: true });
  }
}

export function update(change: (s: AppState) => AppState): void {
  const next = change(store.state);
  if (next === store.state) return;
  set({ state: next });
  clearTimeout(timer);
  timer = setTimeout(() => void save(), 200);
}

export const readStore = (): Store => store;

if (typeof document !== 'undefined') {
  const refresh = () => {
    const today = dayKey(new Date());
    if (today !== store.today) set({ today });
  };
  document.addEventListener('visibilitychange', () => {
    // O iPhone pode encerrar o app em segundo plano: grava antes.
    if (document.visibilityState === 'hidden') { if (timer) void save(); } else refresh();
  });
  setInterval(refresh, 60_000);
}

export const useStore = (): Store =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => store);

export interface Derived {
  overview: Overview;
  /** Sete dias, ou vazio quando o app não monta dieta. */
  menu: DayMenu[];
  training: TrainingPlan;
}

/** Relatório, cardápio e treino do estado atual; refeitos só quando algo que os afeta muda. */
export function useDerived(): Derived | null {
  const { state: s, today } = useStore();
  const o = useMemo(
    () => overview(s, new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.profile, s.measurements, s.tapes, s.reviews, today],
  );
  const kcal = o && `${o.energy.kcal}|${o.energy.proteinG}|${o.energy.fatG}|${o.energy.fiberG}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const menu = useMemo(() => (!o ? null : o.diet ? buildWeek(o.profile, o.energy, s.menu) : []), [s.profile, kcal, s.menu]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const training = useMemo(() => (o ? trainingPlan(o.profile, o.age, o.goal) : null), [s.profile, o?.age, o?.goal]);
  return o && menu && training ? { overview: o, menu, training } : null;
}
