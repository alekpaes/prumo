/*
 * Conduz o app no iPhone simulado: preenche, toca e avisa a hora de cada foto.
 * O rodar.py coloca este arquivo só na cópia de teste. Ele nunca vai no app de verdade.
 */
(() => {
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Fala com o rodar.py por rede e pelo console: se um caminho falhar, o outro serve. */
  let conta = 0;
  async function diz(t) {
    const linha = `PILOTO ${++conta} ${t}`;
    console.log(linha);
    try { return (await fetch('http://localhost:8765/', { method: 'POST', body: linha })).ok; } catch { return false; }
  }
  addEventListener('error', (e) => diz(`erro ${e.message} ${e.filename ?? ''}:${e.lineno ?? ''}`));
  addEventListener('unhandledrejection', (e) => diz(`erro promessa ${e.reason?.stack ?? e.reason?.message ?? e.reason}`));

  // ---- Balança de mentira: responde no lugar do Bluetooth quando `ligada` ----------------------
  const balanca = { ligada: false, espera: false, subiu: 0, kg: 74.65, z: 5320, ouvintes: new Map(), relogio: 0 };
  const cap = window.Capacitor;
  const paraNativo = cap.toNative;
  let n = 0;
  function transmite() {
    // O tempo conta a partir da subida, e o roteiro pode segurar a subida até a foto sair.
    balanca.subiu = balanca.espera ? 0 : Date.now();
    clearInterval(balanca.relogio);
    balanca.relogio = setInterval(() => {
      if (!balanca.subiu) return;
      const s = (Date.now() - balanca.subiu) / 1000;
      const kg = s < 2 ? 0 : s < 5 ? 40 + (s - 2) * 10 : balanca.kg;
      const w = Math.round(kg * 100), z = s > 12 ? balanca.z : 0;
      const bytes = [w >> 8, w & 255, z >> 8, z & 255, 0, 0, s > 7 ? 0x25 : 0x24, 0x0c, 0x11, 0x22, 0x33, 0x44, 0x55];
      const ad = { device: { deviceId: '7B9F1C5E-2A3D-4E6F-8899-AABBCCDDEEFF' }, rssi: -58, txPower: 127, uuids: [], manufacturerData: { [String(0x4ac0)]: bytes.map((x) => `${x.toString(16).padStart(2, '0')} `).join('') } };
      for (const [, o] of balanca.ouvintes) if (o.evento === 'onScanResult') o.f(ad);
    }, 200);
  }
  cap.toNative = (plugin, metodo, opcoes, volta) => {
    if (plugin !== 'BluetoothLe' || !balanca.ligada) return paraNativo(plugin, metodo, opcoes, volta);
    const id = `balanca-${++n}`;
    if (metodo === 'addListener') balanca.ouvintes.set(id, { evento: opcoes.eventName, f: volta.callback });
    else if (metodo === 'removeListener') balanca.ouvintes.delete(opcoes.callbackId);
    else setTimeout(() => volta?.resolve?.(metodo === 'isEnabled' ? { value: true } : undefined), 20);
    if (metodo === 'requestLEScan') transmite();
    if (metodo === 'stopLEScan') clearInterval(balanca.relogio);
    return id;
  };

  // ---- Mãos ------------------------------------------------------------------------------------
  /** A folha de cima, ou a página. */
  const raiz = () => [...document.querySelectorAll('dialog[open]')].pop() ?? document.body;
  const nome = (el) => (el.getAttribute('aria-label') || el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const bate = (el, texto) => (texto instanceof RegExp ? texto.test(nome(el)) : nome(el) === texto);
  async function acha(seletor, texto, ms = 15_000) {
    for (const fim = Date.now() + ms; ;) {
      const el = [...raiz().querySelectorAll(seletor)].find((e) => e.getClientRects().length && bate(e, texto));
      if (el) return el;
      if (Date.now() > fim) throw new Error(`não achei "${texto}" em: ${nome(raiz()).slice(0, 400)}`);
      await espera(150);
    }
  }
  async function toca(texto, seletor = 'button, summary, a') {
    const el = await acha(seletor, texto);
    el.scrollIntoView({ block: 'center' });
    await espera(300);
    el.click();
    await espera(500);
  }
  const marca = async (texto) => { (await acha('label', texto)).querySelector('input').click(); await espera(250); };
  const campo = async (rotulo) => document.getElementById((await acha('label', rotulo)).htmlFor);
  async function preenche(rotulo, valor) {
    const el = await campo(rotulo);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, valor);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    await espera(150);
  }
  const texto = (t, ms) => acha('h1, h2, h3, p, strong, button', t, ms);
  /** Sem cadastro guardado, esta tela não aparece. */
  const abriuComDados = async () => { await acha('button', 'Pesar agora'); if (!/74,[27] ?kg/.test(document.body.innerText.replace(/\s+/g, ' '))) throw new Error('o peso guardado não apareceu'); };
  const vai = async (aba) => { location.hash = aba; await espera(900); };

  // ---- Olhos -----------------------------------------------------------------------------------
  const rolagem = () => {
    if (raiz() === document.body) return document.scrollingElement;
    return [raiz(), ...raiz().querySelectorAll('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 4)
      .sort((a, b) => b.clientHeight - a.clientHeight)[0] ?? raiz();
  };
  /** Avisa o que passa da largura da tela, fora das listas que rolam de lado. */
  function confere(onde) {
    const largura = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > largura + 1) diz(`largura ${onde}: a página mede ${document.documentElement.scrollWidth} em ${largura}`);
    const deLado = (e) => { for (let x = e.parentElement; x; x = x.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(x).overflowX)) return true; return false; };
    const fora = [...raiz().querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > largura + 1.5 || r.left < -1.5) && !deLado(e); });
    const corpo = raiz().querySelector(':scope > .folha-caixa > .folha-corpo');
    if (corpo && corpo.clientHeight < 90) diz(`erro folha encolhida em ${onde}: sobraram ${corpo.clientHeight} de altura`);
    if (fora.length) diz(`largura ${onde}: ${fora.slice(0, 4).map((e) => `${e.tagName}.${e.getAttribute('class') ?? ''} "${nome(e).slice(0, 40)}"`).join(' | ')}`);
  }
  async function foto(onde) {
    await espera(500);
    confere(onde);
    // A resposta só vem depois da foto tirada. Sem rede, espera um tempo fixo.
    if (!(await diz(`foto ${onde}`))) await espera(7000);
  }
  /** Fotografa a tela inteira em partes. */
  async function rola(onde, partes = 9) {
    const r = rolagem();
    r.scrollTo(0, 0);
    for (let i = 1; ; i++) {
      await foto(`${onde}-${i}`);
      const antes = r.scrollTop;
      if (i < partes) r.scrollTo(0, antes + (r === document.scrollingElement ? innerHeight : r.clientHeight) - 170);
      await espera(150);
      if (r.scrollTop <= antes + 2) return;
    }
  }

  // ---- Roteiros --------------------------------------------------------------------------------
  const roteiros = {
    /** Todas as telas com o histórico de exemplo. */
    async exemplo() {
      await foto('boas-vindas');
      await toca('Ver com dados de exemplo');
      for (const aba of ['hoje', 'corpo', 'dieta', 'treino', 'evolucao']) { await vai(aba); await rola(aba); }
    },
    /** Só o alto de cada tela, para a tela pequena. */
    async rapido() {
      await foto('boas-vindas');
      await toca('Ver com dados de exemplo');
      for (const aba of ['hoje', 'corpo', 'dieta', 'treino', 'evolucao']) { await vai(aba); await rola(aba, 2); }
      await toca('Ajustes');
      await rola('ajustes', 2);
    },
    /** Primeira vez: cadastro, Bluetooth de verdade do simulador, pesagem com a balança de mentira. */
    async cadastro() {
      await toca('Começar');
      await foto('voce');
      (await campo('Altura')).focus();
      await espera(1500);
      await foto('teclado');
      document.activeElement.blur();
      await espera(600);
      await preenche('Como quer que o app chame você?', 'Dani');
      await marca('Feminino');
      await preenche('Data de nascimento', '1988-05-10');
      await preenche('Altura', '1,65');
      await foto('voce-preenchido');
      await toca('Continuar');
      await rola('saude', 2);
      await toca('Continuar');
      await foto('balanca');
      await toca('Ler da balança');
      await espera(4000);
      diz(`bluetooth do simulador: ${nome(raiz()).slice(0, 200)}`);
      await foto('bluetooth-do-simulador');
      await toca('Fechar');
      balanca.ligada = true;
      balanca.espera = true;
      await toca('Ler da balança');
      await foto('suba');
      balanca.espera = false;
      balanca.subiu = Date.now();
      await texto(/^Medindo gordura/, 20_000);
      await foto('medindo');
      await texto(/^O número bate/, 30_000);
      await foto('bate');
      await espera(4000);
      await foto('bate-depois');
      await toca('Sim, é a minha');
      await foto('lido');
      await toca('Continuar');
      await marca(/^Perder gordura/);
      await rola('objetivo', 2);
      await toca('Continuar');
      await rola('rotina', 2);
      await toca('Continuar');
      await rola('comida', 2);
      await toca('Montar meu relatório');
      await rola('corpo', 3);
    },
    /** Depois de fechar e abrir: os dados voltaram? As folhas abrem? */
    async volta() {
      balanca.ligada = true;
      balanca.kg = 74.2;
      await abriuComDados();
      diz('dados voltaram: sim');
      await vai('hoje');
      await rola('hoje', 3);
      await toca('Pesar agora');
      await texto(/^Medindo gordura/, 20_000);
      await foto('medindo');
      await acha('button', 'Ver o relatório', 40_000);
      await rola('pesou', 2);
      await toca('Fechar', 'button.botao');
      await vai('corpo');
      await toca('Analisar com o Claude');
      await rola('conversa', 2);
      await toca('Fechar');
      await vai('dieta');
      const prato = [...document.querySelectorAll('main summary')][0];
      prato?.click();
      await foto('dieta-aberta');
      await toca('Lista de compras');
      await rola('compras', 2);
      await toca('Fechar');
      await vai('evolucao');
      await toca('Anotar medidas');
      await foto('fita');
      await toca('Fechar');
      await vai('hoje');
      await toca('Digitar');
      await foto('digitar');
      (await campo('Peso')).focus();
      await espera(1500);
      await foto('digitar-teclado');
      document.activeElement.blur();
      await espera(600);
      await toca('Fechar');
      await toca('Ajustes');
      await rola('ajustes');
      await toca(/^Sobre você/);
      await foto('ajustes-voce');
      await toca('Fechar');
      await toca(/^Importar histórico/);
      await foto('importar');
      await toca('Fechar');
      await toca(/^Diagnóstico do Bluetooth/);
      await espera(2500);
      await foto('diagnostico');
      await toca('Fechar');
      await toca(/^Ensinar minha balança/);
      await foto('ensinar');
    },
    /** Tema escuro, com os dados guardados. */
    async escuro() {
      await abriuComDados();
      for (const aba of ['hoje', 'corpo', 'dieta', 'treino', 'evolucao']) { await vai(aba); await rola(aba, 2); }
      await toca('Ajustes');
      await rola('ajustes', 2);
      await toca(/^Objetivo/);
      await foto('objetivo');
    },
    /** O PDF abre a folha de compartilhar do iPhone. */
    async pdf() {
      await abriuComDados();
      await vai('corpo');
      await toca('Salvar em PDF');
      await espera(9000);
      await foto('compartilhar-pdf');
    },
    /** O lembrete pede autorização. */
    async lembrete() {
      await abriuComDados();
      await toca('Ajustes');
      await marca(/^Lembrar de pesar/);
      await espera(2500);
      await foto('lembrete');
    },
  };

  addEventListener('load', async () => {
    const fase = window.__fase;
    try {
      await espera(1500);
      diz(`tela ${innerWidth}x${innerHeight}, ambiente ${document.documentElement.dataset.onde}, ${navigator.userAgent}`);
      const margem = document.createElement('div');
      margem.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
      document.body.append(margem);
      diz(`margens do aparelho: ${getComputedStyle(margem).paddingTop} em cima, ${getComputedStyle(margem).paddingBottom} embaixo`);
      margem.remove();
      diz(`contexto seguro: ${isSecureContext}, área de transferência: ${!!navigator.clipboard}, compartilhar: ${!!navigator.share}`);
      await roteiros[fase]();
    } catch (e) {
      diz(`erro no roteiro ${fase}: ${e.message}`);
      await foto('erro');
    }
    diz('fim');
  });
})();
