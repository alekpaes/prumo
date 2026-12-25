#!/usr/bin/env python3
"""Abre o app em um iPhone simulado, conduz as telas com o piloto.js e guarda as fotos.

Uso, em um Mac: python3 tests/simulador/rodar.py <App.app compilado para o simulador> <pasta das fotos>
"""
import pathlib, plistlib, queue, shutil, subprocess, sys, threading, time

AQUI = pathlib.Path(__file__).resolve().parent
ID = 'app.prumo.balanca'
APP, FOTOS = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(sys.argv[2]).resolve()
FOTOS.mkdir(parents=True, exist_ok=True)
registro = (FOTOS / 'registro.txt').open('w', buffering=1)
problemas = []


def anota(t):
    print(t, flush=True)
    registro.write(t + '\n')


def simctl(*args, falha=True, limite=600):
    r = subprocess.run(['xcrun', 'simctl', *map(str, args)], capture_output=True, text=True, timeout=limite)
    if r.returncode and falha:
        raise SystemExit(f'simctl {args}: {r.stdout}{r.stderr}')
    return r.stdout.strip()


def cria(nome, modelo):
    """Um iPhone novo, em português, com o relógio parado em 9:41."""
    aparelho = simctl('create', nome, modelo)
    ajustes = pathlib.Path.home() / f'Library/Developer/CoreSimulator/Devices/{aparelho}/data/Library/Preferences/.GlobalPreferences.plist'
    ajustes.parent.mkdir(parents=True, exist_ok=True)
    ajustes.write_bytes(plistlib.dumps({'AppleLanguages': ['pt-BR'], 'AppleLocale': 'pt_BR', 'AppleKeyboards': ['pt_BR@sw=QWERTY;hw=Automatic']}))
    t = time.time()
    simctl('boot', aparelho)
    simctl('bootstatus', aparelho, '-b', limite=900)
    simctl('status_bar', aparelho, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100', falha=False)
    anota(f'## {modelo} ligado em {time.time() - t:.0f} s')
    return aparelho


def instala(aparelho, fase):
    """Instala por cima, como uma atualização: os dados precisam continuar lá."""
    pagina = APP / 'public'
    shutil.copy(AQUI / 'piloto.js', pagina / 'piloto.js')
    (pagina / 'piloto-fase.js').write_text(f'window.__fase = {fase!r};\n')
    html = (pagina / 'index.html').read_text()
    if 'piloto.js' not in html:
        (pagina / 'index.html').write_text(html.replace('<head>', '<head><script src="./piloto-fase.js"></script><script src="./piloto.js"></script>', 1))
    simctl('install', aparelho, APP)


def fotografa(aparelho, nome):
    png = FOTOS / f'{nome}.png'
    simctl('io', aparelho, 'screenshot', '--type=png', png, falha=False)
    if png.exists():
        subprocess.run(['sips', '-Z', '1400', '-s', 'format', 'jpeg', '-s', 'formatOptions', '80', str(png), '--out', str(png.with_suffix('.jpg'))], capture_output=True)
        png.unlink()


def roda(aparelho, fase, prefixo='', limite=420):
    instala(aparelho, fase)
    anota(f'## {prefixo}{fase}')
    p = subprocess.Popen(['xcrun', 'simctl', 'launch', '--console-pty', '--terminate-running-process', aparelho, ID],
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace', bufsize=1)
    linhas = queue.Queue()
    threading.Thread(target=lambda: ([linhas.put(l) for l in p.stdout], linhas.put(None)), daemon=True).start()
    fim, ok = time.time() + limite, False
    while time.time() < fim:
        try:
            linha = linhas.get(timeout=5)
        except queue.Empty:
            continue
        if linha is None:
            break
        linha = linha.strip()
        if not linha:
            continue
        anota(linha[:600])
        if 'PILOTO foto ' in linha:
            fotografa(aparelho, prefixo + fase + '-' + linha.split('PILOTO foto ')[1].split()[0].strip('"'))
        elif 'PILOTO erro' in linha or 'PILOTO largura' in linha:
            problemas.append(f'{prefixo}{fase}: {linha[:400]}')
        elif 'PILOTO fim' in linha:
            ok = True
            break
    if not ok:
        problemas.append(f'{prefixo}{fase}: o roteiro não terminou')
        fotografa(aparelho, f'{prefixo}{fase}-parou')
    simctl('terminate', aparelho, ID, falha=False)
    p.kill()


# Mesmo tamanho de tela do iPhone Pro Max e do Plus: 430 x 932.
grande = cria('Prumo grande', 'iPhone 16 Plus')
for fase in ('exemplo', 'cadastro', 'volta', 'pdf', 'lembrete'):
    roda(grande, fase)
simctl('uninstall', grande, ID)
simctl('ui', grande, 'appearance', 'dark')
roda(grande, 'rapido', 'escuro-')
simctl('shutdown', grande)

# A menor tela que ainda recebe o iOS atual: 375 x 667, sem entalhe.
pequeno = cria('Prumo pequeno', 'iPhone SE (3rd generation)')
roda(pequeno, 'rapido', 'pequeno-')
simctl('shutdown', pequeno)

anota('## Resultado')
anota('\n'.join(problemas) if problemas else 'sem problemas')
sys.exit(1 if problemas else 0)
