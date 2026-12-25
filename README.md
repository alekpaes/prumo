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

**Com Apple ID gratuito.** Precisa de um computador só na preparação.

1. No computador, instale o [iloader](https://github.com/nab138/iloader). No Windows, ele precisa do iTunes.
2. Ligue o iPhone pelo cabo, entre com seu Apple ID e escolha instalar o SideStore.
3. No iPhone, instale o LocalDevVPN e deixe a conexão ativa.
4. Baixe o `Prumo.ipa` em *Releases* e abra com o SideStore.

A assinatura gratuita vale 7 dias. O SideStore renova pelo próprio iPhone, com o LocalDevVPN ativo.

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
