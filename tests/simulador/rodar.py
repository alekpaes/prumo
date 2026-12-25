#!/usr/bin/env python3
"""Abre o app em um iPhone simulado, conduz as telas com o piloto.js e guarda as fotos.

Uso, em um Mac: python3 tests/simulador/rodar.py <App.app compilado para o simulador> <pasta das fotos>
No GitHub, envia as fotos ao ramo "simulador-fotos" a cada roteiro.
"""
import os, pathlib, plistlib, shutil, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

AQUI = pathlib.Path(__file__).resolve().parent
ID = 'app.prumo.balanca'
APP, FOTOS = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(sys.argv[2]).resolve()
FOTOS.mkdir(parents=True, exist_ok=True)
registro = (FOTOS / 'registro.txt').open('w', buffering=1)
problemas = []
comeco = time.time()


def anota(t):
    t = f'{time.time() - comeco:6.0f}s {t}'
    print(t, flush=True)
    registro.write(t + '\n')


def simctl(*args, falha=True, limite=300):
    try:
        r = subprocess.run(['xcrun', 'simctl', *map(str, args)], capture_output=True, text=True, timeout=limite)
    except subprocess.TimeoutExpired:
        if falha:
            raise SystemExit(f'simctl {args}: passou de {limite} s')
        return ''
    if r.returncode and falha:
        raise SystemExit(f'simctl {args}: {r.stdout}{r.stderr}')
    return r.stdout.strip()


def guarda():
    if os.environ.get('GITHUB_ACTIONS'):
        subprocess.run(['bash', str(AQUI / 'guardar.sh'), str(FOTOS)])


class Roteiro:
    """Um roteiro em andamento. As mesmas linhas chegam pela rede e pelo console."""

    def __init__(self, aparelho, fase, prefixo):
        self.aparelho, self.fase, self.nome = aparelho, fase, prefixo + fase
        self.vistas, self.trava, self.fim = {}, threading.Lock(), threading.Event()

    def recebe(self, linha):
        """Devolve só depois de tratar a linha, para o app esperar a foto."""
        _, numero, texto = linha.strip().strip('"').split(' ', 2)
        with self.trava:
            novo = numero not in self.vistas
            pronto = self.vistas.setdefault(numero, threading.Event())
        if not novo:
            return pronto.wait(120)
        anota(texto[:900])
        if texto.startswith('foto '):
            self.foto(texto.split()[1])
        elif texto.startswith(('erro', 'largura')):
            problemas.append(f'{self.nome}: {texto[:500]}')
        elif texto == 'fim':
            self.fim.set()
        pronto.set()

    def foto(self, nome):
        png = FOTOS / f'{self.nome}-{nome}.png'
        simctl('io', self.aparelho, 'screenshot', '--type=png', png, falha=False, limite=60)
        if png.exists():
            subprocess.run(['sips', '-Z', '1400', '-s', 'format', 'jpeg', '-s', 'formatOptions', '80', str(png), '--out', str(png.with_suffix('.jpg'))], capture_output=True)
            png.unlink()


atual = None


class Rede(BaseHTTPRequestHandler):
    def do_POST(self):
        linha = self.rfile.read(int(self.headers.get('Content-Length', 0))).decode('utf-8', 'replace')
        if atual and linha.startswith('PILOTO '):
            atual.recebe(linha)
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def log_message(self, *_):
        pass


def cria(nome, modelo):
    """Um iPhone novo, em português, com o relógio parado em 9:41."""
    aparelho = simctl('create', nome, modelo)
    ajustes = pathlib.Path.home() / f'Library/Developer/CoreSimulator/Devices/{aparelho}/data/Library/Preferences/.GlobalPreferences.plist'
    ajustes.parent.mkdir(parents=True, exist_ok=True)
    ajustes.write_bytes(plistlib.dumps({'AppleLanguages': ['pt-BR'], 'AppleLocale': 'pt_BR', 'AppleKeyboards': ['pt_BR@sw=QWERTY;hw=Automatic']}))
    simctl('boot', aparelho)
    simctl('bootstatus', aparelho, '-b', limite=900)
    simctl('status_bar', aparelho, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100', falha=False)
    anota(f'## {modelo} ligado')
    return aparelho


def prepara():
    """Põe o piloto na cópia de teste e libera a conversa com este programa."""
    pagina = APP / 'public'
    shutil.copy(AQUI / 'piloto.js', pagina / 'piloto.js')
    html = (pagina / 'index.html').read_text()
    if 'piloto.js' not in html:
        (pagina / 'index.html').write_text(html.replace('<head>', '<head><script src="./piloto-fase.js"></script><script src="./piloto.js"></script>', 1))
    info = plistlib.loads((APP / 'Info.plist').read_bytes())
    info['NSAppTransportSecurity'] = {'NSAllowsLocalNetworking': True, 'NSAllowsArbitraryLoadsInWebContent': True}
    (APP / 'Info.plist').write_bytes(plistlib.dumps(info))


def roda(aparelho, fase, prefixo='', limite=300):
    global atual
    atual = r = Roteiro(aparelho, fase, prefixo)
    (APP / 'public' / 'piloto-fase.js').write_text(f'window.__fase = {fase!r};\n')
    # Instala por cima, como uma atualização: os dados precisam continuar lá.
    simctl('install', aparelho, APP)
    anota(f'## {r.nome}')
    p = subprocess.Popen(['xcrun', 'simctl', 'launch', '--console-pty', '--terminate-running-process', aparelho, ID],
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace', bufsize=1)

    def console():
        for linha in p.stdout:
            linha = linha.strip()
            if 'PILOTO ' in linha:
                threading.Thread(target=r.recebe, args=(linha[linha.index('PILOTO '):],), daemon=True).start()
            elif linha:
                registro.write(f'          {linha[:400]}\n')
    threading.Thread(target=console, daemon=True).start()
    if not r.fim.wait(limite):
        problemas.append(f'{r.nome}: o roteiro não terminou em {limite} s')
        r.foto('parou')
    simctl('terminate', aparelho, ID, falha=False)
    p.kill()
    guarda()


prepara()
threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', 8765), Rede).serve_forever, daemon=True).start()

# Mesmo tamanho de tela do iPhone Pro Max e do Plus: 430 x 932.
grande = cria('Prumo grande', 'iPhone 16 Plus')
for fase in ('exemplo', 'cadastro', 'volta', 'pdf'):
    roda(grande, fase)
simctl('ui', grande, 'appearance', 'dark')
roda(grande, 'escuro')
# Por último: o pedido de autorização fica na tela até alguém responder.
roda(grande, 'lembrete')
simctl('shutdown', grande)

# A menor tela que ainda recebe o iOS atual: 375 x 667, sem entalhe.
pequeno = cria('Prumo pequeno', 'iPhone SE (3rd generation)')
roda(pequeno, 'rapido', 'pequeno-')
simctl('shutdown', pequeno)

anota('## Resultado')
for x in problemas or ['sem problemas']:
    anota(x)
guarda()
sys.exit(1 if problemas else 0)
