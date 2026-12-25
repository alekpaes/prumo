/** Revisão da semana: uma pergunta, uma leitura do ritmo e um ajuste. */
import { useState } from 'react';
import { ADHERENCE_LABEL, advise, adviceSummary } from '../../core/plan/revisao';
import { kcalAdjustOf } from '../../core/report/relatorio';
import type { Adherence } from '../../core/types';
import { dayKey, num, uid } from '../../core/util';
import { update, useStore, type Derived } from '../loja';
import { avisar, Botao, Escolha, Folha } from '../pecas';

export function Revisao({ d, onClose }: { d: Derived; onClose: () => void }) {
  const { state } = useStore();
  const [aderencia, setAderencia] = useState<Adherence>();
  const atual = kcalAdjustOf(state);
  const conselho = aderencia && advise(d.overview, aderencia, atual);
  const { kcal } = d.overview.energy;

  const aplicar = () => {
    if (!conselho || !aderencia) return;
    update((s) => ({ ...s, reviews: [...s.reviews, { id: uid(), date: dayKey(new Date()), adherence: aderencia, kcalAdjust: atual + conselho.delta, summary: adviceSummary(conselho) }] }));
    avisar(conselho.delta ? 'Plano ajustado' : 'Revisão guardada');
    onClose();
  };

  return (
    <Folha titulo="Revisão da semana" onClose={onClose} rodape={conselho ? <Botao largo onClick={aplicar}>{conselho.delta ? 'Aplicar no plano' : 'Entendi'}</Botao> : undefined}>
      <Escolha<Adherence> rotulo="Quanto do cardápio você seguiu?" ajuda="Não é cobrança. Serve para não cortar comida à toa." valor={aderencia} onChange={setAderencia}
        opcoes={(Object.entries(ADHERENCE_LABEL) as [Adherence, string][]).map(([v, t]) => ({ v, t }))} />
      {conselho && (
        <div className="caixa pilha conselho" aria-live="polite">
          <h3>{conselho.title}</h3>
          <p>{conselho.text}</p>
          {conselho.delta !== 0 && <p><strong>{num(kcal, 0)} → {num(kcal + conselho.delta, 0)} kcal por dia</strong></p>}
          <p>{conselho.next}</p>
        </div>
      )}
    </Folha>
  );
}
