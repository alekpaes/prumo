# Prumo

App de iPhone para balanças Bluetooth da família OKOK (Chipsea). Lê o peso e a impedância direto da balança e monta o relatório do corpo, as metas, o cardápio e o treino.

Não tem cadastro, anúncios nem servidor. Os dados ficam no aparelho.

**O que falta provar:** as leituras foram testadas com pacotes simulados, no formato documentado dessas balanças. Ainda falta testar com uma balança de verdade. Mantenha o app antigo até a primeira pesagem bater com o visor.

## Abrir no iPhone

### No navegador Bluefy

O Safari não deixa páginas usarem o Bluetooth. O Bluefy deixa, e assim o Prumo funciona sem instalar app.

1. No GitHub, em *Settings > Pages*, escolha *GitHub Actions* como origem. Só precisa fazer isso uma vez. Em conta gratuita, o repositório tem que ser público.
2. Em *Actions*, rode "Página para o Bluefy". O endereço aparece no fim da execução.
3. No iPhone, instale o [Bluefy](https://apps.apple.com/app/id1492822055).
4. Nos ajustes do Bluefy, ligue *Enable BLE Advertisements*. Feche o Bluefy por completo e abra de novo.
5. Abra o endereço da página no Bluefy.

O passo 4 vem de projetos que usam o Bluefy, não da documentação dele. Há um relato de que funciona e outro de que não, então vale testar antes de contar com esse caminho.

### Como app instalado

A cada mudança, o GitHub compila o app em um Mac e publica o `Prumo.ipa` em *Releases*. O arquivo sai sem assinatura, porque a Apple exige que a assinatura seja de quem instala.

**Com Apple ID gratuito.** Precisa de um computador na preparação, de uma rede Wi-Fi e de um iPhone com código de bloqueio.

No iPhone:

1. Instale o [LocalDevVPN](https://apps.apple.com/app/localdevvpn/id6755608044) pela App Store, abra e conecte. É uma VPN que só conversa com o próprio aparelho.

No computador:

2. No Windows, instale o [iTunes](https://www.apple.com/itunes/download/win64). No Mac, não precisa.
3. Instale o iloader: [Windows](https://github.com/nab138/iloader/releases/latest/download/iloader-windows-x64.msi) ou [Mac](https://github.com/nab138/iloader/releases/latest/download/iloader-darwin-universal.dmg).
4. Ligue o iPhone pelo cabo, toque em *Confiar*, abra o iloader, entre com seu Apple ID e escolha *Install SideStore (Stable)*.

De volta ao iPhone:

5. Em *Ajustes > Geral > VPN e Gerenciamento de Dispositivo*, toque no seu Apple ID e autorize. O iPhone reinicia.
6. Em *Ajustes > Privacidade e Segurança*, no fim da lista, ligue o *Modo de Desenvolvedor*. O iPhone reinicia outra vez.
7. Conecte o LocalDevVPN, abra o SideStore e entre com o mesmo Apple ID.
8. Em *My Apps*, toque em *7 DAYS* ao lado do SideStore. Faça isso antes de instalar qualquer outro app.
9. Baixe o [Prumo.ipa](https://github.com/alekpaes/prumo/releases/download/app/Prumo.ipa) pelo Safari. No SideStore, em *My Apps*, toque em *+* e escolha o arquivo.

A assinatura gratuita vale 7 dias. O SideStore renova pelo próprio iPhone, com Wi-Fi e o LocalDevVPN ligado. Se ele acusar problema no *pairing file*, o que pode acontecer depois de atualizar o iOS, ligue o iPhone no computador e refaça essa parte pelo iloader. Os passos vêm da [documentação do SideStore](https://docs.sidestore.io/docs/installation/prerequisites).

**Com a conta paga de desenvolvimento da Apple.** Dá para distribuir pelo TestFlight, sem computador e sem renovar toda semana. Falta configurar a assinatura neste repositório.

## Primeira pesagem

1. Feche o app antigo da balança, para ele não disputar a conexão.
2. No Prumo, toque em "Pesar agora" e suba com os pés descalços.
3. Confira se o número é o mesmo do visor. O Prumo só pergunta na primeira vez.

Se a balança não aparecer:

- **Ajustes > Diagnóstico do Bluetooth** mostra o que os aparelhos por perto transmitem e copia o relatório.
- **Ajustes > Ensinar minha balança** descobre onde está o peso, a partir do número do visor.

## Trazer o histórico

Em *Ajustes > Importar histórico ou backup*, escolha uma planilha com data e peso ou cole o texto. Gordura, água, músculo e visceral entram se houver colunas. Exemplo:

```
Data;Hora;Peso (kg);Gordura (%)
15/06/2026;07:10;82,4;27,1
```

## Como os números são calculados

A balança mede o peso e a impedância. O resto é conta.

- **Composição corporal:** regressões de um app para balanças OKOK, documentadas pelo openScale. O resultado fica perto do OKOK International, sem garantia de ser igual.
- **Gasto de energia:** equação de Mifflin-St Jeor.
- **Faixas de referência:** Gallagher (gordura), ESPEN (massa magra), OMS (IMC) e NICE (cintura).
- **Alimentos:** Tabela TACO, 4ª edição (NEPA/Unicamp), completada com dados do USDA e de rótulos.

O Prumo é para maiores de 18 anos, não faz diagnóstico e não substitui consulta. Ele muda conforme a saúde marcada no perfil:

- **Doença renal:** não monta cardápio nem fala de calorias, proteína ou água.
- **Gestação e transtorno alimentar:** tira calorias, nota e metas de peso.
- **Marca-passo:** não lê a balança por Bluetooth. O peso é digitado.

## Desenvolver

Precisa do Node 22 ou mais novo.

```
npm ci
npm run dev        # abre no navegador
npm test           # testes
npm run ios:sync   # atualiza o projeto do Xcode em ios/
```

| Pasta | Conteúdo |
| --- | --- |
| `src/core` | Balança, corpo, relatório, dieta e treino. Não depende de tela. |
| `src/ble` | Bluetooth no app e no navegador. |
| `src/plataforma` | Onde guardar e como compartilhar em cada ambiente. |
| `src/ui` | Telas. |
| `ios` | Projeto do Xcode, gerado pelo Capacitor. |

O mesmo código abre como app, no navegador e como página dentro do Claude. Dentro do Claude não há Bluetooth, e o peso é digitado.

## Créditos

- Formato das balanças: projeto livre [openScale](https://github.com/oliexdev/openScale). O código daqui foi escrito do zero.
- Fontes Sofia Sans, com licença OFL.
- Licenças do que vai dentro do app: `public/licencas.txt`, gerado por `node scripts/licencas.mjs`.

O Prumo não tem ligação com a OKOK nem com a Chipsea.
