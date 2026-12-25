import type { ReactNode } from 'react';

const PATHS = {
  hoje: <><path d="M4 10h16M4 10V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /><path d="M8 3v4M16 3v4M9 15l2 2 4-4" /></>,
  corpo: <><circle cx="12" cy="5" r="2.5" /><path d="M7 11.5c0-1.7 1.8-2.5 5-2.5s5 .8 5 2.5V15M9.5 12v9M14.5 12v9M9.5 16h5M7 11.5V15" /></>,
  dieta: <><path d="M7 3v7a2.5 2.5 0 0 1-5 0V3M4.5 3v18" transform="translate(1.5)" /><path d="M18 21v-7h-3V8c0-3 1.3-5 3-5z" /></>,
  treino: <path d="M3 12h2M19 12h2M5 8v8M8 6v12M16 6v12M19 8v8M8 12h8" />,
  evolucao: <><path d="M4 4v16h16" /><path d="M7.5 15l3.5-4 3 2.5L20 7" /></>,
  ajustes: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  fechar: <path d="M6 6l12 12M18 6L6 18" />,
  voltar: <path d="M15 5l-7 7 7 7" />,
  seguir: <path d="M9 5l7 7-7 7" />,
  abrir: <path d="M5 9l7 7 7-7" />,
  feito: <path d="M5 12.5l4.5 4.5L19 7" />,
  mais: <path d="M12 5v14M5 12h14" />,
  trocar: <path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" />,
  copiar: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  enviar: <path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />,
  baixar: <path d="M12 3v12M8 11l4 4 4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" />,
  lixo: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  lista: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  relogio: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
  alerta: <><path d="M12 4L2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.01" /></>,
  conversa: <path d="M20 12a7 7 0 0 1-7 7H4l2-3.2A7 7 0 0 1 11 5h2a7 7 0 0 1 7 7z" />,
  bluetooth: <path d="M7 8l10 8-5 4V4l5 4-10 8" />,
  caminhada: <><circle cx="13" cy="4.5" r="1.8" /><path d="M9 21l2.5-6L9 12.5l1-5 3-.5 2 3.5 3 1M13.5 15l2 6M10 8l-3 2-.5 3" /></>,
  fita: <><circle cx="10" cy="11" r="7" /><circle cx="10" cy="11" r="2.5" /><path d="M10 18h11v-3M14 18v-2M17.5 18v-2" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icone({ nome, tamanho = 24 }: { nome: IconName; tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[nome]}
    </svg>
  );
}
