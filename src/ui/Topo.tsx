import { useAcoes } from './acoes';
import { BotaoIcone, Marcas } from './pecas';

/** Faixa amarela no alto de cada tela. */
export function Topo({ titulo, sub }: { titulo: string; sub?: string }) {
  const a = useAcoes();
  return (
    <header className="topo">
      <div className="miolo">
        <div>
          <h1>{titulo}</h1>
          {sub && <p>{sub}</p>}
        </div>
        <BotaoIcone nome="ajustes" rotulo="Ajustes" onClick={a.ajustes} />
      </div>
      <Marcas />
    </header>
  );
}
