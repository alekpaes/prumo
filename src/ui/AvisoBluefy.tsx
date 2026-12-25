/** No iPhone, só alguns navegadores deixam uma página usar Bluetooth. */
import { hasWebBluetooth, isIphone } from '../ble/navegador';
import { env } from '../plataforma/ambiente';
import { copyText } from '../plataforma/sair';
import { avisar, Botao } from './pecas';

export const faltaBluefy = (): boolean => env === 'navegador' && isIphone() && !hasWebBluetooth();

export function AvisoBluefy({ temDados }: { temDados?: boolean }) {
  if (!faltaBluefy()) return null;
  const copiar = () => void copyText(location.href.split('#')[0]).then((ok) => avisar(ok ? 'Endereço copiado' : 'Copie o endereço na barra do navegador'));
  return (
    <div className="caixa pilha aviso-bluefy">
      <h3>Para ler a balança, use o Bluefy</h3>
      <p>O Safari não deixa páginas usarem o Bluetooth. Instale o navegador Bluefy pela App Store e abra este mesmo endereço nele.</p>
      {temDados && <p>O que você já registrou aqui vai junto pela cópia de segurança, em Ajustes.</p>}
      <Botao tipo="linha" icone="copiar" onClick={copiar}>Copiar endereço</Botao>
    </div>
  );
}
