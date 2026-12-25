/** Ferramentas da balança: diagnóstico do Bluetooth e aprendizado de modelos desconhecidos. */
import { useEffect, useRef, useState } from 'react';
import { pickSource } from '../../ble/escolher';
import type { Problem } from '../../ble/fonte';
import { ScaleLink, type HeardDevice, type LinkState } from '../../ble/ligacao';
import { learnFormat } from '../../core/scale/aprender';
import type { Protocol } from '../../core/scale/types';
import { num, parseNum } from '../../core/util';
import { env } from '../../plataforma/ambiente';
import { copyText } from '../../plataforma/sair';
import { update } from '../loja';
import { Abre, avisar, Botao, Campo, Folha, Selo } from '../pecas';

export const PROTOCOLO: Record<Protocol, string> = {
  'okok-v20': 'OKOK, formato V20', 'okok-v11': 'OKOK, formato V11', 'okok-vf0': 'OKOK, formato F0', 'okok-c0': 'OKOK, formato C0',
  'chipsea-gatt': 'Chipsea com conexão', 'padrao-gatt': 'Padrão Bluetooth', aprendido: 'Ensinada por você', simulada: 'Demonstração',
};

const CURTO: Record<Problem, string> = {
  desligado: 'O Bluetooth está desligado.',
  sem_permissao: 'Falta liberar o Bluetooth nos Ajustes do iPhone.',
  sem_suporte: env === 'app' ? 'O iPhone não entregou o Bluetooth. Desligue, ligue e tente de novo.' : 'Este navegador não dá acesso ao Bluetooth. No iPhone, use o Bluefy.',
  anuncios_desligados: 'Ligue a opção Enable BLE Advertisements nos ajustes do Bluefy, feche o app por completo e abra de novo.',
  cancelado: 'Nenhum aparelho escolhido.',
  falhou: 'Não consegui usar o Bluetooth.',
};

const parado: LinkState = { status: 'ligando', heard: 0, connecting: false, session: { phase: 'procurando', weightKg: 0 } };

/** Escuta todos os aparelhos enquanto a folha está aberta. */
function useEscuta(ligada: boolean) {
  const link = useRef<ScaleLink | null>(null);
  const [st, setSt] = useState<LinkState>(parado);
  const [aparelhos, setAparelhos] = useState<HeardDevice[]>([]);
  useEffect(() => {
    if (!ligada) return;
    const source = pickSource();
    if (!source) return setSt({ ...parado, status: 'erro', problem: 'sem_suporte' });
    const l = new ScaleLink(source, {}, setSt);
    link.current = l;
    void l.start();
    const t = setInterval(() => setAparelhos(l.heardDevices().slice(0, 20)), 1000);
    return () => {
      clearInterval(t);
      void l.stop();
    };
  }, [ligada]);
  return { link, st, aparelhos };
}

function textoDiagnostico(st: LinkState, aparelhos: HeardDevice[]): string {
  return [
    'Diagnóstico de Bluetooth do Prumo',
    `Estado: ${st.status}${st.problem ? ` (${st.problem}: ${st.detail ?? ''})` : ''}. Anúncios: ${st.heard}.`,
    `Navegador: ${navigator.userAgent}`,
    ...aparelhos.flatMap((a) => [
      '', `${a.name ?? 'Sem nome'} | sinal ${a.rssi ?? '?'} | ${a.count} pacotes | ${a.protocol ?? 'não reconhecido'}`,
      ...a.packets.map((p) => `  ${p.source} ${p.hex}`),
    ]),
  ].join('\n');
}

export function Diagnostico({ onClose }: { onClose: () => void }) {
  const { link, st, aparelhos } = useEscuta(true);
  const copiar = () => void copyText(textoDiagnostico(st, link.current?.heardDevices().slice(0, 25) ?? [])).then((ok) => avisar(ok ? 'Diagnóstico copiado' : 'Não consegui copiar'));
  return (
    <Folha titulo="Diagnóstico" onClose={onClose} rodape={<Botao largo icone="copiar" onClick={copiar}>Copiar diagnóstico</Botao>}>
      {st.status === 'erro' ? (
        <div className="aviso-caixa tom-atencao"><p>{CURTO[st.problem ?? 'falhou']}{st.detail && st.detail !== st.problem ? ` (${st.detail})` : ''}</p></div>
      ) : (
        <p>Suba na balança agora. Ela costuma aparecer no alto da lista, com sinal mais forte, assim que o visor acende.</p>
      )}
      <p className="ajuda margem">{aparelhos.length ? `${aparelhos.length} ${aparelhos.length === 1 ? 'aparelho' : 'aparelhos'} por perto. Sinal perto de zero é o mais forte.` : 'Nenhum aparelho ouvido ainda.'}</p>
      {aparelhos.map((a) => (
        <Abre key={a.deviceId} titulo={<>{a.name ?? 'Sem nome'} <small className="suave">sinal {a.rssi ?? '?'}</small> {a.protocol && <Selo tom="bom">{PROTOCOLO[a.protocol]}</Selo>}</>}>
          <pre className="previa">{a.packets.map((p) => `${p.source}  ${p.hex}`).join('\n')}</pre>
        </Abre>
      ))}
      <p className="ajuda margem">Se a sua balança não for reconhecida, copie o diagnóstico com você em cima dela e envie numa conversa com o Claude, junto com o número do visor.</p>
    </Folha>
  );
}

export function Ensinar({ onClose, onTestar }: { onClose: () => void; onTestar: () => void }) {
  const [ouvindo, setOuvindo] = useState(false);
  const { link, st, aparelhos } = useEscuta(ouvindo);
  const [peso, setPeso] = useState('');
  const [erro, setErro] = useState('');
  const [quase, setQuase] = useState(false);

  const procurar = () => {
    const kg = parseNum(peso);
    if (kg === undefined || kg < 5 || kg > 300) return setErro('Digite o número do visor, em quilos.');
    const r = learnFormat([...(link.current?.rawLog() ?? [])], kg);
    if (!r) return setErro('Nenhum aparelho transmitiu esse número. Confira a unidade (kg), suba de novo e espere o visor travar.');
    if (!r.sure && !quase) {
      // O campo não variou: pode ser coincidência. Uma segunda pesagem tira a dúvida.
      setQuase(true);
      return setErro('');
    }
    update((s) => ({ ...s, scale: null, learned: [...s.learned.filter((f) => f.deviceId !== r.format.deviceId), r.format] }));
    avisar('Balança aprendida');
    onTestar();
  };

  return (
    <Folha titulo="Ensinar minha balança" onClose={onClose} rodape={ouvindo ? <Botao largo onClick={procurar} disabled={!peso.trim()}>Procurar o número</Botao> : <Botao largo icone="bluetooth" onClick={() => setOuvindo(true)}>Começar a ouvir</Botao>}>
      <ol className="passos">
        <li>Toque em “Começar a ouvir” antes de subir.</li>
        <li>Suba na balança com os pés descalços e espere o visor travar.</li>
        <li>Digite aqui exatamente o número que apareceu.</li>
      </ol>
      {ouvindo && (
        <>
          {st.status === 'erro'
            ? <div className="aviso-caixa tom-atencao"><p>{CURTO[st.problem ?? 'falhou']}</p></div>
            : <p className="ajuda margem">Ouvindo {aparelhos.length} {aparelhos.length === 1 ? 'aparelho' : 'aparelhos'} por perto.</p>}
          <Campo rotulo="Número no visor" valor={peso} onChange={(v) => { setPeso(v); setErro(''); }} unidade="kg" inputMode="decimal" placeholder={num(70)} erro={erro || undefined} />
          {quase && <div className="caixa"><p>Achei um candidato, mas preciso confirmar. Desça, suba de novo segurando algo pesado, como uma garrafa cheia, e digite o novo número.</p></div>}
        </>
      )}
    </Folha>
  );
}
