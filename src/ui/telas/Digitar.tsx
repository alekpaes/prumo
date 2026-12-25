/** Registrar o peso à mão, com a composição de outro app ou exame se houver. */
import { useState } from 'react';
import type { GivenComposition } from '../../core/scale/types';
import type { Measurement } from '../../core/types';
import { clock, dayKey, num, parseNum, uid } from '../../core/util';
import { Abre, Botao, Campo, Folha } from '../pecas';

const EXTRAS = [
  { k: 'fatPct', t: 'Gordura corporal', u: '%', lo: 3, hi: 70 },
  { k: 'waterPct', t: 'Água', u: '%', lo: 20, hi: 80 },
  { k: 'musclePct', t: 'Músculo esquelético', u: '%', lo: 15, hi: 70 },
  { k: 'visceral', t: 'Gordura visceral', u: 'índice', lo: 1, hi: 50 },
] as const;

export interface Digitado {
  peso: string;
  extras: Partial<Record<(typeof EXTRAS)[number]['k'], string>>;
}

/** Devolve a medida ou o que precisa ser corrigido. */
export function lerDigitado(d: Digitado, at: Date): { m?: Measurement; erros: Record<string, string> } {
  const erros: Record<string, string> = {};
  const weightKg = parseNum(d.peso);
  if (weightKg === undefined || weightKg < 25 || weightKg > 300) erros.peso = 'Digite o peso em quilos, entre 25 e 300.';
  const given: GivenComposition = {};
  for (const e of EXTRAS) {
    const texto = d.extras[e.k]?.trim();
    if (!texto) continue;
    const v = parseNum(texto);
    if (v === undefined || v < e.lo || v > e.hi) erros[e.k] = `Digite um valor entre ${e.lo} e ${e.hi}.`;
    else given[e.k] = v;
  }
  if (Object.keys(erros).length) return { erros };
  return { erros, m: { id: uid(), at: at.toISOString(), weightKg: weightKg!, given: Object.keys(given).length ? given : undefined, source: 'manual' } };
}

export function CamposDigitados({ d, set, erros }: { d: Digitado; set: (d: Digitado) => void; erros: Record<string, string> }) {
  return (
    <>
      <Campo rotulo="Peso" valor={d.peso} onChange={(peso) => set({ ...d, peso })} unidade="kg" inputMode="decimal" placeholder="Número do visor" erro={erros.peso} />
      <Abre titulo="Tenho gordura, água ou visceral" aberto={Object.values(d.extras).some(Boolean)}>
        <p className="ajuda">Copie os números do OKOK ou de um exame. O Prumo usa esses valores no lugar da estimativa. Preencha só os que tiver.</p>
        {EXTRAS.map((e) => (
          <Campo key={e.k} rotulo={e.t} valor={d.extras[e.k] ?? ''} onChange={(v) => set({ ...d, extras: { ...d.extras, [e.k]: v } })} unidade={e.u} inputMode="decimal" erro={erros[e.k]} />
        ))}
      </Abre>
    </>
  );
}

export function Digitar({ motivo, inicial, onSalvar, onClose }: { motivo?: string; inicial?: Measurement; onSalvar: (m: Measurement) => void; onClose: () => void }) {
  const [d, setD] = useState<Digitado>({
    peso: inicial ? num(inicial.weightKg, 2).replace(/0$/, '') : '',
    extras: Object.fromEntries(EXTRAS.flatMap((e) => (inicial?.given?.[e.k] === undefined ? [] : [[e.k, num(inicial.given[e.k]!, e.k === 'visceral' ? 0 : 1)]]))),
  });
  const base = inicial ? new Date(inicial.at) : new Date();
  const [dia, setDia] = useState(dayKey(base));
  const [hora, setHora] = useState(inicial ? clock(base) : '');
  const [erros, setErros] = useState<Record<string, string>>({});
  const salvar = () => {
    // Sem mexer na hora, vale o momento em que a pessoa tocou em guardar.
    const at = dia === dayKey(new Date()) && !hora ? new Date() : new Date(`${dia}T${hora || '08:00'}:00`);
    const r = lerDigitado(d, at);
    if (Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 60_000) r.erros.dia = 'A data não pode ser no futuro.';
    setErros(r.erros);
    if (r.m && !r.erros.dia) onSalvar(inicial ? { ...r.m, id: inicial.id } : r.m);
  };
  return (
    <Folha titulo={inicial ? 'Corrigir registro' : 'Digitar o peso'} onClose={onClose} rodape={<Botao largo onClick={salvar}>Guardar</Botao>}>
      {motivo && <p className="ajuda">{motivo}</p>}
      <CamposDigitados d={d} set={setD} erros={erros} />
      <Abre titulo="Mudar dia e hora" aberto={!!inicial}>
        <Campo rotulo="Dia" type="date" valor={dia} onChange={setDia} max={dayKey(new Date())} erro={erros.dia} />
        <Campo rotulo="Hora" type="time" valor={hora} onChange={setHora} />
      </Abre>
      {erros.dia && !inicial && <p className="erro">{erros.dia}</p>}
    </Folha>
  );
}
