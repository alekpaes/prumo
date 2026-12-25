import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { env } from './plataforma/ambiente';
import { App } from './ui/App';
import { boot } from './ui/loja';
import './ui/base.css';
import './ui/telas.css';

document.documentElement.dataset.onde = env;
createRoot(document.getElementById('raiz')!).render(<StrictMode><App /></StrictMode>);
void boot();
