import { createContext, useContext } from 'react';
import type { MetricKey } from '../core/report/metricas';

export type Aba = 'hoje' | 'corpo' | 'dieta' | 'treino' | 'evolucao';
export type Medida = MetricKey | 'cintura';

export interface Acoes {
  /** Dá para ler a balança por Bluetooth neste lugar e para esta pessoa. */
  podeLer: boolean;
  pesar(): void;
  digitar(): void;
  fita(): void;
  revisao(): void;
  ajustes(): void;
  conversar(): void;
  comecar(): void;
  ir(aba: Aba): void;
  verGrafico(m: Medida): void;
}

const nada = () => undefined;
export const AcoesContexto = createContext<Acoes>({
  podeLer: false, pesar: nada, digitar: nada, fita: nada, revisao: nada, ajustes: nada, conversar: nada, comecar: nada, ir: nada, verGrafico: nada,
});
export const useAcoes = (): Acoes => useContext(AcoesContexto);
