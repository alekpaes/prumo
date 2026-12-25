/** Ficha da semana, com cargas, séries e descanso cronometrado. */
import { useEffect, useState } from 'react';
import { trainingText } from '../../core/io/texto';
import { alternatives, exerciseById, type Exercise, type Workout } from '../../core/plan/treino';
import { addDays, dayKey, num, parseNum, WEEKDAYS, WEEKDAYS_SHORT, weekIndex } from '../../core/util';
import { buzz } from '../../plataforma/aparelho';
import { shareText } from '../../plataforma/sair';
import { Icone } from '../icones';
import { update, useStore, type Derived } from '../loja';
import { avisar, Botao, Check, nb } from '../pecas';
import { Topo } from '../Topo';
import { dizer } from './Corpo';
import { marcarTreino } from './Hoje';

function Carga({ id }: { id: string }) {
  const { state } = useStore();
  const salva = state.loads[id];
  const [texto, setTexto] = useState(salva === undefined ? '' : num(salva, salva % 1 ? 1 : 0));
  const guardar = () => {
    const v = parseNum(texto);
    update((s) => {
      const { [id]: _antes, ...resto } = s.loads;
      return { ...s, loads: v !== undefined && v > 0 && v < 1000 ? { ...resto, [id]: v } : resto };
    });
  };
  return (
    <label className="carga">
      <span>Carga</span>
      <input value={texto} inputMode="decimal" placeholder="0" onChange={(e) => setTexto(e.target.value)} onBlur={guardar} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <span>kg</span>
    </label>
  );
}

function Exercicio({ workout, original, ex, sets, reps, restSec, feitas, onSerie, d }: {
  workout: string; original: string; ex: Exercise; sets: number; reps: string; restSec: number; feitas: number; onSerie: (n: number) => void; d: Derived;
}) {
  const { profile } = d.overview;
  const outros = [exerciseById(original)!, ...alternatives(original, profile)].filter((x) => x.id !== ex.id);
  const trocar = (id: string) =>
    update((s) => {
      const chave = `${workout}|${original}`;
      const { [chave]: _antes, ...resto } = s.exerciseSwaps;
      return { ...s, exerciseSwaps: id === original ? resto : { ...resto, [chave]: id } };
    });
  return (
    <li className="exercicio">
      <div className="exercicio-topo">
        <div>
          <h4>{ex.nome}</h4>
          <p className="suave">{nb(`${sets} séries de ${reps}, descanso de ${restSec} s`)}</p>
        </div>
        {ex.carga && <Carga key={ex.id} id={ex.id} />}
      </div>
      <div className="series" role="group" aria-label={`Séries de ${ex.nome}`}>
        {Array.from({ length: sets }, (_, i) => (
          <button key={i} type="button" aria-pressed={i < feitas} aria-label={`Série ${i + 1}`} onClick={() => onSerie(i + 1 === feitas ? i : i + 1)}>{i + 1}</button>
        ))}
      </div>
      <details className="abre pequeno">
        <summary><span>Como fazer</span><Icone nome="abrir" tamanho={18} /></summary>
        <div className="abre-corpo pilha">
          <p>{ex.como}</p>
          <p className="suave">Trabalha: {ex.musculos.toLowerCase()}.</p>
          {outros.length > 0 && (
            <>
              <p><strong>Trocar por</strong></p>
              <div className="fichas">{outros.map((x) => <button key={x.id} type="button" className="ficha" onClick={() => { trocar(x.id); avisar(`Trocado por ${x.nome.toLowerCase()}`); }}>{x.nome}</button>)}</div>
            </>
          )}
        </div>
      </details>
    </li>
  );
}

function Descanso({ ate, total, onFim }: { ate: number; total: number; onFim: () => void }) {
  const [resta, setResta] = useState(total);
  useEffect(() => {
    const t = setInterval(() => {
      const r = Math.ceil((ate - Date.now()) / 1000);
      setResta(Math.max(0, r));
      if (r <= 0) {
        clearInterval(t);
        void buzz('pronto');
        avisar('Descanso encerrado. Próxima série.');
        onFim();
      }
    }, 250);
    return () => clearInterval(t);
    // onFim é recriado a cada desenho; o que define o cronômetro é `ate`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ate]);
  return (
    <div className="descanso" role="timer">
      <i style={{ width: `${(resta / total) * 100}%` }} />
      <strong>{Math.floor(resta / 60)}:{String(resta % 60).padStart(2, '0')}</strong>
      <span>de descanso</span>
      <button type="button" onClick={onFim}>Pular</button>
    </div>
  );
}

export function Treino({ d }: { d: Derived }) {
  const { state, today } = useStore();
  const { training: t } = d;
  const agora = new Date();
  const hoje = weekIndex(agora);
  const doDia = t.week[hoje];
  const proximo = doDia ?? t.week.slice(hoje).find(Boolean) ?? t.week.find(Boolean) ?? null;
  const [aberto, setAberto] = useState<string | null>(proximo);
  const [series, setSeries] = useState<Record<string, number>>({});
  const [pausa, setPausa] = useState<{ ate: number; total: number } | null>(null);
  const segunda = addDays(agora, -hoje);
  const fez = (id: string, dia: string) => state.workouts.some((w) => w.workoutId === id && w.date === dia);
  const naSemana = (i: number) => dayKey(addDays(segunda, i));

  const marcar = (w: Workout, exId: string, n: number, descanso: number) => {
    const antes = series[`${w.id}|${exId}`] ?? 0;
    setSeries((s) => ({ ...s, [`${w.id}|${exId}`]: n }));
    void buzz('toque');
    if (n > antes) setPausa({ ate: Date.now() + descanso * 1000, total: descanso });
  };
  const concluir = (w: Workout) => {
    marcarTreino(today, w.id, true);
    setSeries((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith(`${w.id}|`))));
    setPausa(null);
    void buzz('pronto');
    avisar('Treino registrado');
  };

  return (
    <>
      <Topo titulo="Treino" sub={t.workouts.length ? `${t.workouts.length} ${t.workouts.length === 1 ? 'dia' : 'dias'} de força por semana` : 'Caminhada e movimento'} />
      <main className="miolo">
        <ul className="semana">
          {WEEKDAYS_SHORT.map((nome, i) => {
            const w = t.workouts.find((x) => x.id === t.week[i]);
            const ok = w ? fez(w.id, naSemana(i)) : t.walk.days[i] && fez('caminhada', naSemana(i));
            return (
              <li key={nome} className={`${i === hoje ? 'hoje' : ''}${ok ? ' ok' : ''}`}>
                <span>{nome}</span>
                <b aria-label={w ? w.nome : t.walk.days[i] ? 'Caminhada' : 'Descanso'}>
                  {ok ? <Icone nome="feito" tamanho={20} /> : w ? <Icone nome="treino" tamanho={20} /> : t.walk.days[i] ? <Icone nome="caminhada" tamanho={20} /> : null}
                </b>
              </li>
            );
          })}
        </ul>

        {t.workouts.length > 0 && (
          <section>
            <h2>Força</h2>
            {t.workouts.map((w) => {
              const dia = t.week.indexOf(w.id);
              const feito = fez(w.id, today);
              return (
                <details key={w.id} className="treino" open={aberto === w.id} onToggle={(e) => { if (e.currentTarget.open) setAberto(w.id); else if (aberto === w.id) setAberto(null); }}>
                  <summary>
                    <div>
                      <h3>{w.nome}</h3>
                      <p className="suave">{dia === hoje ? 'Hoje' : WEEKDAYS[dia]}, {w.foco.toLowerCase()}, {w.minutes} min</p>
                    </div>
                    <Icone nome="abrir" tamanho={20} />
                  </summary>
                  <ul className="exercicios">
                    {w.items.map((i) => (
                      <Exercicio key={i.ex.id} workout={w.id} original={i.ex.id} ex={exerciseById(state.exerciseSwaps[`${w.id}|${i.ex.id}`] ?? '') ?? i.ex} sets={i.sets} reps={i.reps} restSec={i.restSec}
                        feitas={series[`${w.id}|${i.ex.id}`] ?? 0} onSerie={(n) => marcar(w, i.ex.id, n, i.restSec)} d={d} />
                    ))}
                  </ul>
                  <Botao largo disabled={feito} onClick={() => concluir(w)}>{feito ? 'Feito hoje' : 'Concluir treino'}</Botao>
                </details>
              );
            })}
          </section>
        )}

        <section>
          <h2>Caminhada</h2>
          <div className="linha-titulo caminhada">
            <p><strong>{t.walk.minutes} minutos</strong>, {t.walk.days.map((v, i) => (v ? WEEKDAYS_SHORT[i].toLowerCase() : '')).filter(Boolean).join(', ')}. {t.walk.how}</p>
            <Check feito={fez('caminhada', today)} rotulo="Caminhada feita hoje" onChange={(v) => marcarTreino(today, 'caminhada', v)} />
          </div>
          {(t.walk.next || t.steps > 0) && <p className="ajuda">{nb(t.walk.next)}{t.steps > 0 && ` No resto do dia, mire em ${num(t.steps, 0)} passos.`}</p>}
        </section>

        <section className="pilha">
          <h2>{t.progression ? 'Como evoluir' : 'Cuidados'}</h2>
          {t.progression && <p>{nb(t.progression)}</p>}
          {t.notes.length > 0 ? <ul className="pontos">{t.notes.map((n) => <li key={n}>{nb(n)}</li>)}</ul> : <p>Se doer, pare e descanse. Dor que não passa pede avaliação.</p>}
          {t.workouts.length > 0 && <Botao largo tipo="linha" icone="enviar" onClick={() => void shareText('Ficha de treino', trainingText(t)).then((r) => dizer(r, 'Ficha copiada'))}>Enviar ficha</Botao>}
        </section>
      </main>
      {pausa && <Descanso ate={pausa.ate} total={pausa.total} onFim={() => setPausa(null)} />}
    </>
  );
}
