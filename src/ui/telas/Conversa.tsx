/** Análise do relatório pelo Claude, com perguntas livres. */
import { useEffect, useRef, useState } from 'react';
import { claudePrompt } from '../../core/io/texto';
import { askError, claudeAsk, type Turn } from '../../plataforma/claude';
import { env } from '../../plataforma/ambiente';
import { copyText, shareText } from '../../plataforma/sair';
import type { Derived } from '../loja';
import { Abre, avisar, Botao, Folha } from '../pecas';
import { dizer } from './Corpo';

interface Fala {
  quem: 'eu' | 'claude';
  texto: string;
}

const ESTILO = 'Escreva em texto simples, com parágrafos curtos. Não use markdown, asteriscos, tabelas nem títulos.';
const GUARDA = 'prumo-conversa';

const lerFalas = (chave: string): Fala[] => {
  try {
    const x = JSON.parse(sessionStorage.getItem(GUARDA) ?? 'null') as { chave: string; falas: Fala[] } | null;
    return x?.chave === chave && Array.isArray(x.falas) ? x.falas : [];
  } catch {
    return [];
  }
};

export function Conversa({ d, onClose }: { d: Derived; onClose: () => void }) {
  const { overview: o } = d;
  const dados = claudePrompt(o);
  const chave = o.latest.id;
  const [pronto, setPronto] = useState<boolean | null>(env === 'claude' ? null : false);
  const [falas, setFalas] = useState<Fala[]>(() => lerFalas(chave));
  const [parcial, setParcial] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [texto, setTexto] = useState('');
  const parar = useRef<AbortController | null>(null);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void claudeAsk().then((s) => setPronto(!!s));
    return () => parar.current?.abort();
  }, []);
  useEffect(() => {
    try { sessionStorage.setItem(GUARDA, JSON.stringify({ chave, falas })); } catch { /* a conversa vale só enquanto a folha está aberta */ }
  }, [chave, falas]);
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }); }, [falas.length, parcial]);

  const perguntar = async (pergunta: string) => {
    const sample = await claudeAsk();
    if (!sample || parar.current) return;
    const novas: Fala[] = [...falas, { quem: 'eu', texto: pergunta }];
    setFalas(novas);
    setTexto('');
    setErro('');
    setParcial('');
    const c = (parar.current = new AbortController());
    // A primeira mensagem leva os dados; as seguintes, só a pergunta.
    const turnos: Turn[] = novas.map((f, i) => ({
      role: f.quem === 'eu' ? 'user' : 'assistant',
      content: i === 0 ? `${dados}\n\n${ESTILO}\n\n${f.texto}` : f.texto,
    }));
    let recebido = '';
    try {
      const r = await sample(turnos, { signal: c.signal, cache: false, onText: ({ text }) => { recebido = text; setParcial(text); } });
      setFalas([...novas, { quem: 'claude', texto: r.truncated ? `${r.text}\n\n(A resposta foi cortada por ser longa. Peça para continuar.)` : r.text }]);
    } catch (e) {
      // O que já chegou continua valendo; a pergunta sem resposta volta para o campo.
      if (recebido) setFalas([...novas, { quem: 'claude', texto: recebido }]);
      else {
        setFalas(falas);
        setTexto(pergunta);
      }
      setErro(askError(e));
    }
    parar.current = null;
    setParcial(null);
  };

  if (pronto === null) return <Folha titulo="Claude" onClose={onClose}><p className="suave">Preparando a conversa…</p></Folha>;

  if (!pronto) {
    return (
      <Folha titulo="Analisar com o Claude" onClose={onClose}>
        <div className="pilha">
          <p>O Prumo monta um texto com suas medidas, seu histórico e seu plano. Copie, abra o Claude e cole: ele analisa e responde às suas perguntas.</p>
          <Botao largo icone="copiar" onClick={() => {
            // Abre antes de copiar terminar: depois de uma espera, o navegador bloqueia a janela.
            const copia = copyText(dados);
            window.open('https://claude.ai/new', '_blank', 'noopener');
            void copia.then((ok) => avisar(ok ? 'Copiado. Agora é só colar.' : 'Não consegui copiar. Use o botão de enviar.'));
          }}>Copiar e abrir o Claude</Botao>
          <Botao largo tipo="linha" icone="enviar" onClick={() => void shareText('Dados do Prumo', dados).then((r) => dizer(r, 'Texto copiado'))}>Enviar por outro app</Botao>
          <Abre titulo="Ver o texto que vai junto"><pre className="previa">{dados}</pre></Abre>
        </div>
      </Folha>
    );
  }

  const ideias = o.limited ? ['O que fazer de bom nesta semana?', 'Como manter horários regulares para comer?', 'O que perguntar numa consulta?']
    : falas.length ? [o.diet ? 'O que comer quando eu sair de casa?' : 'Como começar a me exercitar com calma?', o.diet ? 'Monte minha semana de treino e comida' : 'Monte minha semana de treino', 'O que perguntar numa consulta?']
    : ['Analise meu corpo e diga o que fazer', 'Por que meu peso oscila tanto?', 'Meu plano está bom para mim?'];
  return (
    <Folha titulo="Claude" onClose={onClose} cheia rodape={
      <form className="escrever" onSubmit={(e) => { e.preventDefault(); if (texto.trim()) void perguntar(texto.trim()); }}>
        <textarea aria-label="Sua pergunta" rows={1} value={texto} placeholder="Escreva sua pergunta" onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
        {parcial === null ? <Botao submit disabled={!texto.trim()}>Enviar</Botao> : <Botao tipo="linha" onClick={() => parar.current?.abort()}>Parar</Botao>}
      </form>
    }>
      <div className="falas" aria-live="polite">
        {!falas.length && <p className="suave">O Claude recebe seu relatório, o histórico e o plano junto com a primeira pergunta. Nada é enviado antes de você tocar em uma.</p>}
        {falas.map((f, i) => <p key={i} className={`fala ${f.quem}`}>{f.texto}</p>)}
        {parcial !== null && <p className="fala claude">{parcial || 'Pensando…'}</p>}
        {erro && <p className="erro">{erro}</p>}
        {parcial === null && <div className="ideias">{ideias.filter((t) => !falas.some((f) => f.texto === t)).map((t) => <button key={t} type="button" className="ficha" onClick={() => void perguntar(t)}>{t}</button>)}</div>}
        <div ref={fim} />
      </div>
    </Folha>
  );
}
