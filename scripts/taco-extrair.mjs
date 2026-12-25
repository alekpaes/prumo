/**
 * Gera src/core/plan/taco.json com os alimentos usados no cardápio, a partir da tabela TACO
 * (4ª edição, NEPA/Unicamp). Uso: node scripts/taco-extrair.mjs caminho/para/TACO.json
 */
import { readFileSync, writeFileSync } from 'node:fs';

const IDS = {
  arroz: 3, arroz_integral: 1, aveia: 7, pao_frances: 53, pao_integral: 52, cuscuz: 533, pipoca: 61,
  batata: 91, batata_doce: 88, mandioca: 129, inhame: 126, cara: 102,
  feijao_carioca: 561, feijao_preto: 567, feijao_fradinho: 563, lentilha: 577, ervilha: 560, milho: 45,
  frango_peito: 410, frango_desfiado: 408, frango_sobrecoxa: 413, patinho: 377, acem_moido: 326, alcatra: 370,
  musculo: 371, lagarto: 363, lombo_porco: 432, merluza: 301, salmao: 317, sardinha: 318, peru: 425,
  ovo: 488, ovo_frito: 490, tofu: 584,
  iogurte: 448, iogurte_desnatado: 449, minas: 461, mozarela: 463, ricota: 469, leite_soja: 582,
  azeite: 260, oleo: 272, manteiga: 262, castanha_caju: 588, castanha_para: 589, amendoim: 557, noz: 597,
  linhaca: 594, abacate: 163,
  banana: 182, maca: 222, mamao: 226, laranja: 214, tangerina: 251, melancia: 235, melao: 236, abacaxi: 164, manga: 231,
  morango: 239, uva: 256, pera: 243, goiaba: 200, kiwi: 207,
  alface: 78, tomate: 157, pepino: 142, rucula: 152, cenoura_crua: 110, repolho: 149, brocolis: 100, cenoura: 109,
  abobrinha: 72, couve: 116, couve_flor: 118, chuchu: 112, beterraba: 97, abobora: 64, berinjela: 95, vagem: 162,
  molho_tomate: 159, cebola: 107, cafe: 471,
};

const all = new Map(JSON.parse(readFileSync(process.argv[2], 'utf8')).map((x) => [x.id, x]));
const n = (v) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Math.round(Number(v) * 10) / 10 : 0);
const out = {};
for (const [key, id] of Object.entries(IDS)) {
  const x = all.get(id);
  if (!x) throw new Error(`TACO ${id} não encontrado (${key})`);
  if (!Number.isFinite(Number(x.energy_kcal))) throw new Error(`TACO ${id} sem calorias (${key})`);
  out[key] = { id, nome: x.description, por100: [n(x.energy_kcal), n(x.protein_g), n(x.carbohydrate_g), n(x.lipid_g), n(x.fiber_g)] };
}
const lines = Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
writeFileSync(new URL('../src/core/plan/taco.json', import.meta.url), `{\n${lines.join(',\n')}\n}\n`);
console.log(`${lines.length} alimentos`);
