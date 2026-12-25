/** Onde o app está rodando. O mesmo código abre nos três lugares. */
import { Capacitor } from '@capacitor/core';

interface ClaudeHost {
  use(name: string): Promise<unknown>;
  hot?: { snapshot?(read: () => unknown): void; ready?(start: (data: unknown) => void): void; data?: unknown };
}

export const claudeHost = (): ClaudeHost | undefined =>
  typeof window === 'undefined' ? undefined : (window as { claude?: ClaudeHost }).claude;

/** app: instalado no iPhone. claude: página aberta dentro do Claude. navegador: Bluefy, Safari, Chrome. */
export type Env = 'app' | 'claude' | 'navegador';
export const env: Env = Capacitor.isNativePlatform() ? 'app' : claudeHost()?.use ? 'claude' : 'navegador';

/** O que esta página guardou antes de uma versão nova recarregá-la dentro do Claude. */
let kept: unknown = claudeHost()?.hot?.data;
/** Termina quando o Claude devolve isso, ou logo depois se ele não responder. */
export const keptLoaded = new Promise<void>((done) => {
  const hot = claudeHost()?.hot;
  if (!hot?.ready) return done();
  setTimeout(done, 1500);
  hot.ready((d) => { kept = d; done(); });
});
export const keptData = <T>(): T | undefined => kept as T | undefined;

/** Resolve com null se demorar demais: algumas respostas do visualizador nunca chegam. */
export const withLimit = <T>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

export async function claudeFeature<T>(name: string, ms = 12_000): Promise<T | null> {
  const host = claudeHost();
  if (!host?.use) return null;
  try {
    return (await withLimit(host.use(name), ms)) as T | null;
  } catch {
    return null;
  }
}
