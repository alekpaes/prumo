/** Conversa com o Claude, disponível quando o app é aberto dentro dele. */
import { claudeFeature, env } from './ambiente';

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}
type Sample = (input: Turn[], o: { onText(u: { text: string }): void; signal: AbortSignal; cache: boolean }) => Promise<{ text: string; truncated: boolean }>;

let found: Promise<Sample | null> | undefined;
export const claudeAsk = (): Promise<Sample | null> => (found ??= env === 'claude' ? claudeFeature<Sample>('sample') : Promise.resolve(null));

export function askError(e: unknown): string {
  const code = (e as { code?: string })?.code;
  if (code === 'cancelled') return '';
  if (code === 'not_granted' || code === 'sampling_disabled' || code === 'not_declared') return 'O Claude não está liberado para este app. Use o botão de copiar e cole numa conversa.';
  if (code === 'rate_limited') return 'Você chegou ao limite de uso do Claude por agora. Tente mais tarde.';
  if (code === 'refused') return 'O Claude preferiu não responder a isso. Tente perguntar de outro jeito.';
  if (code === 'session_expired') return 'Entre de novo na sua conta do Claude e tente outra vez.';
  return 'A resposta foi interrompida. Tente de novo.';
}
