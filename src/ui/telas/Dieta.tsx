/** Cardápio da semana, trocas e lista de compras. */
import { useEffect, useMemo, useState } from 'react';
import { homePortion, portion } from '../../core/plan/alimentos';
import { dishesFor, editKey, foodName, shoppingList, swapsFor, type Meal, type MenuItem } from '../../core/plan/cardapio';
import { SLOT_KIND, SLOT_LABEL, SLOT_TIME, type Slot } from '../../core/plan/pratos';
import type { Overview } from '../../core/report/relatorio';
import { menuText } from '../../core/io/texto';
import { num, WEEKDAYS, WEEKDAYS_SHORT, weekIndex } from '../../core/util';
import { shareText } from '../../plataforma/sair';
import { Icone } from '../icones';
import { update, useStore, type Derived } from '../loja';
import { useAcoes } from '../acoes';
import { avisar, Barra, Botao, Check, Folha, Interruptor } from '../pecas';
import { Topo } from '../Topo';
import { dizer } from './Corpo';
import { marcarRefeicao } from './Hoje';

const semPrefixo = (o: Record<string, string>, prefixo: string) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith(prefixo)));

function trocarPrato(d: Derived, day: number, slot: Slot, dishId: string): void {
  update((s) => {
    const alvos: [number, Slot][] = [[day, slot]];
    // Quem cozinha uma vez e come duas quer o almoço seguinte acompanhando o jantar.
    const amanha = d.menu[day + 1]?.meals.find((m) => m.slot === 'almoco');
    const novo = dishesFor('almoco', s.profile!).some((x) => x.id === dishId);
    if (slot === 'jantar' && amanha?.leftover && novo) alvos.push([day + 1, 'almoco']);
    let { templates, foods } = s.menu;
    for (const [dia, sl] of alvos) {
      templates = { ...templates, [editKey(dia, sl)]: dishId };
      foods = semPrefixo(foods, `${editKey(dia, sl)}|`);
    }
    return { ...s, menu: { ...s.menu, templates, foods } };
  });
}

function trocarItem(d: Derived, day: number, slot: Slot, item: MenuItem, para: string, semana: boolean): void {
  update((s) => {
    const foods = { ...s.menu.foods };
    for (const dia of semana ? d.menu : [d.menu[day]]) {
      for (const m of dia.meals) {
        if (!(semana ? SLOT_KIND[m.slot] === SLOT_KIND[slot] : m.slot === slot)) continue;
        for (const i of m.items) {
          if (semana ? i.food.key === item.food.key : i.index === item.index) foods[editKey(dia.day, m.slot, i.index)] = para;
        }
      }
    }
    return { ...s, menu: { ...s.menu, foods } };
  });
}

function TrocaItem({ d, day, meal, item, onClose }: { d: Derived; day: number; meal: Meal; item: MenuItem; onClose: () => void }) {
  const p = d.overview.profile;
  const [semana, setSemana] = useState(false);
  const opcoes = swapsFor(item, meal.dish.kind, p);
  return (
    <Folha titulo={`Trocar ${foodName(item.food, p).toLowerCase()}`} onClose={onClose}>
      {opcoes.length ? (
        <>
          <p className="ajuda">As porções já estão equivalentes. O resto do dia se ajusta sozinho.</p>
          <ul className="lista">
            {opcoes.map(({ food, units }) => (
              <li key={food.key}>
                <button type="button" className="linha-botao" onClick={() => { trocarItem(d, day, meal.slot, item, food.key, semana); onClose(); }}>
                  <strong>{foodName(food, p)}</strong>
                  <span className="suave">{d.overview.limited ? homePortion(food, units) : portion(food, units).main}</span>
                </button>
              </li>
            ))}
          </ul>
          <Interruptor rotulo="Trocar na semana toda" detalhe={`Em todo ${SLOT_LABEL[meal.slot].toLowerCase()} que tiver este alimento.`} ligado={semana} onChange={setSemana} />
        </>
      ) : <p>Não há troca equivalente para este item com as suas restrições. Tente trocar o prato inteiro.</p>}
    </Folha>
  );
}

function TrocaPrato({ d, day, meal, onClose }: { d: Derived; day: number; meal: Meal; onClose: () => void }) {
  const p = d.overview.profile;
  const naSemana = new Map<string, number>();
  d.menu.forEach((x) => x.meals.forEach((m) => naSemana.set(m.dish.id, (naSemana.get(m.dish.id) ?? 0) + 1)));
  const opcoes = dishesFor(meal.slot, p).filter((x) => x.id !== meal.dish.id).sort((a, b) => (naSemana.get(a.id) ?? 0) - (naSemana.get(b.id) ?? 0));
  return (
    <Folha titulo={`${SLOT_LABEL[meal.slot]} de ${WEEKDAYS[day].toLowerCase()}`} onClose={onClose}>
      <ul className="lista">
        {opcoes.map((x) => {
          const vezes = naSemana.get(x.id) ?? 0;
          return (
            <li key={x.id}>
              <button type="button" className="linha-botao coluna" onClick={() => { trocarPrato(d, day, meal.slot, x.id); onClose(); }}>
                <strong>{x.nome}</strong>
                <small className="suave">{vezes ? `Já aparece ${vezes === 1 ? 'uma vez' : `${vezes} vezes`} na semana` : x.preparo}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </Folha>
  );
}

const COMPRAS = 'prumo-compras';

export function Compras({ d, onClose }: { d: Derived; onClose: () => void }) {
  const p = d.overview.profile;
  const lista = useMemo(() => shoppingList(d.menu, p), [d.menu, p]);
  const [pegos, setPegos] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(COMPRAS) ?? '[]') as string[]; } catch { return []; }
  });
  useEffect(() => { try { localStorage.setItem(COMPRAS, JSON.stringify(pegos)); } catch { /* fica só nesta visita */ } }, [pegos]);
  const total = lista.reduce((n, x) => n + x.itens.length, 0);
  const feitos = lista.reduce((n, x) => n + x.itens.filter((i) => pegos.includes(i.nome)).length, 0);
  const texto = lista.map((x) => [x.corredor.toUpperCase(), ...x.itens.map((i) => `- ${i.nome}: ${i.quantidade}`)].join('\n')).join('\n\n');
  return (
    <Folha titulo="Lista de compras" onClose={onClose} rodape={
      <>
        <Botao tipo="linha" onClick={() => setPegos([])} disabled={!feitos}>Desmarcar</Botao>
        <Botao icone="enviar" onClick={() => void shareText('Lista de compras', texto).then((r) => dizer(r, 'Lista copiada'))}>Enviar</Botao>
      </>
    }>
      <p className="ajuda">Para uma pessoa, a semana inteira, já descontando o que se perde no preparo. {feitos ? `${feitos} de ${total} no carrinho.` : ''}</p>
      {lista.map((x) => (
        <section key={x.corredor} className="corredor">
          <h3>{x.corredor}</h3>
          <ul className="lista">
            {x.itens.map((i) => {
              const ok = pegos.includes(i.nome);
              return (
                <li key={i.nome} className={ok ? 'compra feita' : 'compra'}>
                  <Check feito={ok} rotulo={i.nome} onChange={(v) => setPegos(v ? [...pegos, i.nome] : pegos.filter((n) => n !== i.nome))} />
                  <span>{i.nome}</span>
                  <span className="suave">{i.quantidade}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Folha>
  );
}

const PERGUNTAS = [
  'Quanta proteína por dia? Carnes, ovos, leite e feijão contam.',
  'Preciso limitar potássio? Banana, laranja, feijão, batata e tomate têm bastante.',
  'Preciso limitar fósforo? Ele vem em refrigerante de cola, embutidos, queijo e castanhas.',
  'Quanto de sal e de água por dia?',
  'Que peso é bom para o meu tratamento?',
];

/** Doença renal: em vez de um cardápio que pode fazer mal, as perguntas que levam ao certo. */
function SemDieta({ o }: { o: Overview }) {
  const a = useAcoes();
  return (
    <>
      <Topo titulo="Dieta" />
      <main className="miolo">
        <section className="pilha">
          <h2 className="manchete">Sua dieta precisa ser feita sob medida.</h2>
          <p>Na doença renal, um cardápio pronto pode fazer mal: a quantidade certa de proteína, potássio, fósforo, sal e água muda conforme o estágio e os seus exames.</p>
          <p>Por isso o Prumo não monta a sua. Quem faz isso é nefrologista ou nutricionista, com os seus exames na mão.</p>
        </section>
        <section className="pilha">
          <h2>Perguntas para levar</h2>
          <ul className="pontos">{PERGUNTAS.map((t) => <li key={t}>{t}</li>)}</ul>
          <Botao largo icone="enviar" onClick={() => void shareText('Perguntas para a consulta', ['Perguntas para a consulta', ...PERGUNTAS.map((t) => `- ${t}`)].join('\n')).then((r) => dizer(r, 'Perguntas copiadas'))}>Enviar perguntas</Botao>
          <Botao largo tipo="linha" onClick={() => a.ir('corpo')}>Ver meu relatório</Botao>
        </section>
        <p className="ajuda margem">Se a condição foi marcada por engano, mude em Ajustes, na parte de saúde{o.limited ? '' : ', e o cardápio aparece aqui'}.</p>
      </main>
    </>
  );
}

/** Cuidados com a comida que dependem da condição de saúde. */
function cuidados(o: Overview): string[] {
  const tem = (c: (typeof o.profile.conditions)[number]) => o.profile.conditions.includes(c);
  return [
    ...(tem('gestante') ? [
      'As quantidades são uma referência. Com fome, coma mais.',
      'Leite e queijo só pasteurizados. Ovos, carnes e peixes sempre bem cozidos. Café com moderação e nada de álcool.',
      'Confirme este cardápio no pré-natal.',
    ] : []),
    ...(tem('transtorno') ? ['As quantidades são uma referência, não uma regra. O plano da sua equipe de saúde vale mais que este.'] : []),
    ...(tem('diabetes') ? ['Combine com sua equipe de saúde quanto carboidrato cabe em cada refeição, principalmente se você usa insulina ou remédio.'] : []),
    ...(tem('coracao') ? ['Use pouco sal: alho, limão e ervas dão conta do tempero. Embutidos, shoyu e temperos prontos têm muito sódio.'] : []),
  ];
}

type Aberto = { tipo: 'compras' } | { tipo: 'prato'; meal: Meal } | { tipo: 'item'; meal: Meal; item: MenuItem } | null;

export const Dieta = ({ d }: { d: Derived }) => (d.menu.length ? <Cardapio d={d} /> : <SemDieta o={d.overview} />);

function Cardapio({ d }: { d: Derived }) {
  const { state, today } = useStore();
  const { overview: o, menu } = d;
  const hoje = weekIndex(new Date());
  const [dia, setDia] = useState(hoje);
  const [aberto, setAberto] = useState<Aberto>(null);
  const x = menu[dia];
  const e = o.energy;
  const livre = o.limited;
  const editado = Object.keys(state.menu.templates).length + Object.keys(state.menu.foods).length > 0;
  const media = (k: 'p' | 'fibra') => menu.reduce((a, m) => a + m.total[k], 0) / 7;
  const poucaProteina = !livre && media('p') < e.proteinG * 0.9;
  const muitaFibra = media('fibra') > 45;
  const avisos = cuidados(o);

  const gerar = () => {
    update((s) => ({ ...s, menu: { seed: s.menu.seed + 1, templates: {}, foods: {} } }));
    avisar('Cardápio novo pronto');
  };

  return (
    <>
      <Topo titulo="Dieta" sub={livre ? 'Refeições completas para a semana' : `${num(e.kcal, 0)} kcal por dia, ${e.proteinG} g de proteína`} />
      <main className="miolo">
        <ul className="dias">
          {menu.map((m, i) => (
            <li key={m.day}>
              <button type="button" aria-pressed={i === dia} onClick={() => setDia(i)}>{WEEKDAYS_SHORT[i]}{i === hoje && <small>hoje</small>}</button>
            </li>
          ))}
        </ul>
        {!livre && (
          <div className="macros">
            {([['Calorias', x.total.kcal, e.kcal, 'kcal'], ['Proteína', x.total.p, e.proteinG, 'g'], ['Carboidrato', x.total.c, e.carbG, 'g'], ['Gordura', x.total.g, e.fatG, 'g']] as const).map(([nome, v, alvo, u]) => (
              <div key={nome}>
                <span>{nome}</span>
                <strong>{num(v, 0)}<small> {u}</small></strong>
                <Barra valor={v} total={alvo} rotulo={`${nome}: ${num(v, 0)} ${u}, alvo ${num(alvo, 0)} ${u}`} />
              </div>
            ))}
          </div>
        )}

        {avisos.length > 0 && (
          <div className="caixa pilha">
            <h3>Antes de seguir o cardápio</h3>
            <ul className="pontos">{avisos.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}

        <div className="cardapio">
          {x.meals.map((m) => {
            const feito = dia === hoje && state.eaten.includes(`${today}|${m.slot}`);
            return (
              <article key={m.slot}>
                <header>
                  <div>
                    <p className="suave">{SLOT_LABEL[m.slot]}, {SLOT_TIME[m.slot]}{!livre && `, ${num(m.total.kcal, 0)} kcal`}</p>
                    <h2>{m.dish.nome}</h2>
                    {m.leftover && <p className="sobra">É a sobra do jantar de {dia === hoje ? 'ontem' : WEEKDAYS[dia - 1].toLowerCase()}.</p>}
                    {m.slot === 'jantar' && menu[dia + 1]?.meals.some((y) => y.leftover) && <p className="sobra">Cozinhe em dobro: rende o almoço de {dia === hoje ? 'amanhã' : WEEKDAYS[dia + 1].toLowerCase()}.</p>}
                  </div>
                  {dia === hoje && <Check feito={feito} rotulo={`${SLOT_LABEL[m.slot]} feito`} onChange={(v) => marcarRefeicao(today, m.slot, v)} />}
                </header>
                <ul className="lista">
                  {m.items.map((i) => {
                    const q = livre ? { main: homePortion(i.food, i.units), note: '' } : portion(i.food, i.units);
                    return (
                      <li key={i.index}>
                        <button type="button" className="linha-botao item" aria-label={`Trocar ${foodName(i.food, o.profile)}, ${q.main}`} onClick={() => setAberto({ tipo: 'item', meal: m, item: i })}>
                          <span>{foodName(i.food, o.profile)}</span>
                          <span className="item-porcao"><strong>{q.main}</strong>{q.note && <small className="suave">{q.note}</small>}</span>
                          <Icone nome="trocar" tamanho={18} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="ajuda">{m.dish.preparo}</p>
                <Botao tipo="texto" onClick={() => setAberto({ tipo: 'prato', meal: m })}>Trocar o prato</Botao>
              </article>
            );
          })}
        </div>

        <section className="pilha">
          <h2>A semana toda</h2>
          <Botao largo icone="lista" onClick={() => setAberto({ tipo: 'compras' })}>Lista de compras</Botao>
          <Botao largo tipo="linha" icone="enviar" onClick={() => void shareText('Cardápio da semana', menuText(menu, o.profile.avoid, !livre)).then((r) => dizer(r, 'Cardápio copiado'))}>Enviar cardápio</Botao>
          <Botao largo tipo="linha" icone="trocar" onClick={gerar}>{editado ? 'Outro cardápio, desfazendo minhas trocas' : 'Gerar outro cardápio'}</Botao>
        </section>

        <section className="pilha">
          <h2>Bom saber</h2>
          {!livre && <p>Água: perto de {num(e.waterMl / 1000)} litros por dia. Fibra: {num(media('fibra'), 0)} g em média.</p>}
          {poucaProteina && <p>Com as suas restrições, a proteína fica em cerca de {num(media('p'), 0)} g por dia, abaixo dos {e.proteinG} g ideais. Proteína em pó ajuda a completar: dá para ligar em Ajustes.</p>}
          {!livre && muitaFibra && <p>Este cardápio tem bastante fibra. Aumente aos poucos e beba água, para evitar desconforto.</p>}
          {!livre && e.floored && <p>As calorias já estão no mínimo seguro para você. Para acelerar, some caminhada em vez de cortar comida.</p>}
          <p>Comeu fora ou saiu do plano? Volte na refeição seguinte. Uma refeição não muda a semana.</p>
          <p className="ajuda">Valores nutricionais da Tabela TACO (Unicamp), completados com dados do USDA e rótulos. Marcas e modos de preparo mudam os números.</p>
        </section>
      </main>
      {aberto?.tipo === 'compras' && <Compras d={d} onClose={() => setAberto(null)} />}
      {aberto?.tipo === 'prato' && <TrocaPrato d={d} day={dia} meal={aberto.meal} onClose={() => setAberto(null)} />}
      {aberto?.tipo === 'item' && <TrocaItem d={d} day={dia} meal={aberto.meal} item={aberto.item} onClose={() => setAberto(null)} />}
    </>
  );
}
