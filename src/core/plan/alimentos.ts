/**
 * Alimentos do cardápio. Os valores por 100 g vêm da TACO (taco.json); o que a TACO não tem
 * traz a fonte em `fonte`. A pessoa vê medida caseira e gramas.
 */
import taco from './taco.json';

/** [kcal, proteína, carboidrato, gordura, fibra] por 100 g. */
export type Por100 = readonly [number, number, number, number, number];

export type Tag = 'carne' | 'ave' | 'porco' | 'peixe' | 'ovo' | 'laticinio' | 'gluten' | 'castanhas' | 'soja' | 'whey';
/** Grupo de troca: dá para substituir um item por outro do mesmo grupo. */
export type Grupo =
  | 'cereal' | 'pao' | 'feijao' | 'proteina' | 'ovo' | 'laticinio' | 'queijo' | 'gordura' | 'semente'
  | 'fruta' | 'verdura' | 'salada' | 'molho' | 'bebida';
export type Corredor = 'Açougue e peixaria' | 'Hortifruti' | 'Mercearia' | 'Laticínios e ovos' | 'Padaria';

export interface Food {
  key: string;
  nome: string;
  por100: Por100;
  fonte: 'TACO' | 'USDA' | 'Rótulo típico';
  /** Medida caseira: singular, plural e gramas de uma unidade. */
  medida: readonly [string, string, number];
  passo: number;
  min: number;
  max: number;
  grupo: Grupo;
  corredor: Corredor;
  tags: Tag[];
  /** Mostra gramas primeiro (carnes e afins). */
  emGramas?: boolean;
  /** Peso cru comprado para cada grama servida. */
  cru: number;
  /** Na lista de compras, contar por unidade em vez de peso. */
  porUnidade?: boolean;
  compra?: string;
}

type Extra = Partial<Pick<Food, 'tags' | 'emGramas' | 'cru' | 'porUnidade' | 'compra' | 'fonte'>> & { por100?: Por100 };
const FOODS: Record<string, Food> = {};
const base = taco as unknown as Record<string, { por100: Por100 }>;

function add(
  key: string, nome: string, medida: Food['medida'], [passo, min, max]: [number, number, number],
  grupo: Grupo, corredor: Corredor, extra: Extra = {},
): void {
  const por100 = extra.por100 ?? base[key]?.por100;
  if (!por100) throw new Error(`Sem valores nutricionais: ${key}`);
  FOODS[key] = {
    key, nome, por100, medida, passo, min, max, grupo, corredor,
    fonte: extra.fonte ?? 'TACO', tags: extra.tags ?? [], cru: extra.cru ?? 1,
    emGramas: extra.emGramas, porUnidade: extra.porUnidade, compra: extra.compra,
  };
}

const colher: [string, string, number] = ['colher de sopa', 'colheres de sopa', 25];
const MERC: Corredor = 'Mercearia';
const HORT: Corredor = 'Hortifruti';
const CARN: Corredor = 'Açougue e peixaria';
const LATI: Corredor = 'Laticínios e ovos';

// Cereais, raízes e massas
add('arroz', 'Arroz branco', colher, [1, 2, 11], 'cereal', MERC, { cru: 0.38 });
add('arroz_integral', 'Arroz integral', colher, [1, 2, 11], 'cereal', MERC, { cru: 0.4 });
add('macarrao', 'Macarrão', ['pegador', 'pegadores', 110], [0.5, 0.5, 3], 'cereal', MERC, {
  cru: 0.42, tags: ['gluten'], fonte: 'USDA', por100: [158, 5.8, 30.9, 0.9, 1.8] });
add('macarrao_sg', 'Macarrão de milho sem glúten', ['pegador', 'pegadores', 110], [0.5, 0.5, 3], 'cereal', MERC, {
  cru: 0.42, fonte: 'USDA', por100: [126, 2.6, 27.9, 0.7, 4.8] });
add('quinoa', 'Quinoa', colher, [1, 2, 10], 'cereal', MERC, { cru: 0.35, fonte: 'USDA', por100: [120, 4.4, 21.3, 1.9, 2.8] });
add('batata', 'Batata cozida', ['batata média', 'batatas médias', 140], [0.5, 0.5, 3], 'cereal', HORT, { cru: 1.1, compra: 'Batata' });
add('batata_doce', 'Batata-doce cozida', ['pedaço médio', 'pedaços médios', 100], [0.5, 0.5, 4], 'cereal', HORT, { cru: 1.1, compra: 'Batata-doce' });
add('mandioca', 'Mandioca cozida', ['pedaço médio', 'pedaços médios', 100], [0.5, 0.5, 3], 'cereal', HORT, { cru: 1.2, compra: 'Mandioca' });
add('cuscuz', 'Cuscuz de milho', ['fatia média', 'fatias médias', 100], [0.5, 0.5, 3], 'cereal', MERC, { cru: 0.4, compra: 'Flocão de milho' });
add('aveia', 'Aveia em flocos', ['colher de sopa', 'colheres de sopa', 15], [1, 1, 5], 'semente', MERC, { tags: ['gluten'] });
add('pipoca', 'Pipoca de panela', ['xícara', 'xícaras', 15], [1, 1, 4], 'pao', MERC, { cru: 1.1, compra: 'Milho de pipoca' });

// Pães
add('pao_frances', 'Pão francês', ['unidade', 'unidades', 50], [0.5, 0.5, 2.5], 'pao', 'Padaria', { tags: ['gluten'], porUnidade: true });
add('pao_integral', 'Pão integral', ['fatia', 'fatias', 25], [1, 1, 5], 'pao', 'Padaria', { tags: ['gluten'], porUnidade: true, compra: 'Pão integral de forma' });
add('pao_sg', 'Pão sem glúten', ['fatia', 'fatias', 25], [1, 1, 5], 'pao', 'Padaria', {
  porUnidade: true, fonte: 'Rótulo típico', por100: [245, 4, 46, 5, 4] });
add('goma', 'Goma de tapioca', ['colher de sopa cheia', 'colheres de sopa cheias', 20], [1, 2, 7], 'pao', MERC, {
  fonte: 'Rótulo típico', por100: [240, 0, 60, 0, 0] });

// Leguminosas
const concha: [string, string, number] = ['concha média', 'conchas médias', 90];
add('feijao_carioca', 'Feijão carioca', concha, [0.5, 0.5, 2.5], 'feijao', MERC, { cru: 0.42 });
add('feijao_preto', 'Feijão preto', concha, [0.5, 0.5, 2.5], 'feijao', MERC, { cru: 0.42 });
add('feijao_fradinho', 'Feijão fradinho', concha, [0.5, 0.5, 2.5], 'feijao', MERC, { cru: 0.42 });
add('lentilha', 'Lentilha', concha, [0.5, 0.5, 3], 'feijao', MERC, { cru: 0.42 });
add('grao_de_bico', 'Grão-de-bico cozido', colher, [1, 2, 9], 'feijao', MERC, {
  cru: 0.45, fonte: 'USDA', por100: [164, 8.9, 27.4, 2.6, 7.6], compra: 'Grão-de-bico' });

// Proteínas
const g100 = (um: string, varios: string): [string, string, number] => [um, varios, 100];
const carne: [number, number, number] = [0.1, 0.6, 2.4];
const P = (tags: Tag[], cru: number, e: Extra = {}): Extra => ({ tags, cru, emGramas: true, ...e });
add('frango_peito', 'Peito de frango grelhado', g100('filé médio', 'filés médios'), carne, 'proteina', CARN, P(['ave'], 1.35, { compra: 'Peito de frango' }));
add('frango_desfiado', 'Frango desfiado', g100('xícara', 'xícaras'), [0.1, 0.4, 2.4], 'proteina', CARN, P(['ave'], 1.4, { compra: 'Peito de frango' }));
add('frango_sobrecoxa', 'Sobrecoxa assada sem pele', g100('unidade grande', 'unidades grandes'), carne, 'proteina', CARN, P(['ave'], 1.6, { compra: 'Sobrecoxa de frango' }));
add('patinho', 'Bife de patinho grelhado', g100('bife médio', 'bifes médios'), carne, 'proteina', CARN, P(['carne'], 1.4, { compra: 'Patinho em bifes' }));
add('acem_moido', 'Carne moída', g100('xícara', 'xícaras'), carne, 'proteina', CARN, P(['carne'], 1.4, { compra: 'Carne moída magra' }));
add('alcatra', 'Alcatra grelhada', g100('bife médio', 'bifes médios'), carne, 'proteina', CARN, P(['carne'], 1.4, { compra: 'Alcatra' }));
add('musculo', 'Carne de panela', g100('porção média', 'porções médias'), carne, 'proteina', CARN, P(['carne'], 1.6, { compra: 'Músculo ou acém em cubos' }));
add('lombo_porco', 'Lombo de porco assado', g100('fatia grossa', 'fatias grossas'), carne, 'proteina', CARN, P(['porco'], 1.35, { compra: 'Lombo de porco' }));
add('tilapia', 'Tilápia assada', g100('filé médio', 'filés médios'), [0.1, 0.8, 2.6], 'proteina', CARN, P(['peixe'], 1.25, {
  fonte: 'USDA', por100: [128, 26.2, 0, 2.7, 0], compra: 'Filé de tilápia' }));
add('merluza', 'Merluza assada', g100('filé médio', 'filés médios'), [0.1, 0.8, 2.6], 'proteina', CARN, P(['peixe'], 1.25, { compra: 'Filé de merluza' }));
add('salmao', 'Salmão grelhado', g100('posta média', 'postas médias'), carne, 'proteina', CARN, P(['peixe'], 1.25, { compra: 'Salmão' }));
add('sardinha', 'Sardinha assada', g100('porção média', 'porções médias'), carne, 'proteina', CARN, P(['peixe'], 1.5, { compra: 'Sardinha fresca' }));
add('atum', 'Atum em água', ['lata escorrida', 'latas escorridas', 120], [0.5, 0.5, 2], 'proteina', MERC, {
  tags: ['peixe'], porUnidade: true, fonte: 'USDA', por100: [86, 19.4, 0, 1, 0], compra: 'Atum em água (lata)' });
add('tofu', 'Tofu firme', g100('fatia grossa', 'fatias grossas'), [0.25, 0.75, 3.5], 'proteina', LATI, P(['soja'], 1, { compra: 'Tofu firme' }));
add('pts', 'Proteína de soja hidratada', ['xícara', 'xícaras', 100], [0.25, 0.75, 3], 'proteina', MERC, P(['soja'], 0.33, {
  fonte: 'Rótulo típico', por100: [107, 17, 10, 0.5, 5.7], compra: 'Proteína de soja (PTS)' }));
add('ovo', 'Ovo', ['unidade', 'unidades', 50], [1, 1, 4], 'ovo', LATI, { tags: ['ovo'], porUnidade: true, compra: 'Ovos' });
add('whey', 'Whey protein', ['dose', 'doses', 30], [0.5, 0.5, 1.5], 'proteina', MERC, {
  tags: ['laticinio', 'whey'], fonte: 'Rótulo típico', por100: [398, 78, 8, 6, 0] });
add('proteina_vegetal', 'Proteína vegetal em pó', ['dose', 'doses', 30], [0.5, 0.5, 1.5], 'proteina', MERC, {
  tags: ['whey'], fonte: 'Rótulo típico', por100: [385, 75, 6, 6, 3] });

// Leites, iogurtes e queijos
add('leite', 'Leite semidesnatado', ['copo', 'copos', 200], [0.5, 0.5, 2], 'laticinio', LATI, {
  tags: ['laticinio'], fonte: 'Rótulo típico', por100: [45, 3.2, 4.8, 1.5, 0] });
add('leite_soja', 'Bebida de soja sem açúcar', ['copo', 'copos', 200], [0.5, 0.5, 2], 'laticinio', MERC, { tags: ['soja'] });
add('leite_coco', 'Bebida de coco sem açúcar', ['copo', 'copos', 200], [0.5, 0.5, 2], 'laticinio', MERC, {
  fonte: 'Rótulo típico', por100: [25, 0.5, 1.5, 1.9, 0.3] });
add('iogurte_desnatado', 'Iogurte natural desnatado', ['pote', 'potes', 170], [0.5, 0.5, 2], 'laticinio', LATI, { tags: ['laticinio'], porUnidade: true, compra: 'Iogurte natural desnatado (170 g)' });
add('minas', 'Queijo minas frescal', ['fatia média', 'fatias médias', 30], [0.5, 0.5, 3], 'queijo', LATI, { tags: ['laticinio'] });
add('mozarela', 'Mozarela', ['fatia', 'fatias', 20], [1, 1, 4], 'queijo', LATI, { tags: ['laticinio'] });
add('ricota', 'Ricota', ['colher de sopa', 'colheres de sopa', 25], [1, 1, 5], 'queijo', LATI, { tags: ['laticinio'] });
add('cottage', 'Queijo cottage', ['colher de sopa', 'colheres de sopa', 30], [1, 1, 6], 'queijo', LATI, {
  tags: ['laticinio'], fonte: 'USDA', por100: [98, 11.1, 3.4, 4.3, 0] });
add('requeijao', 'Requeijão light', ['colher de sopa rasa', 'colheres de sopa rasas', 15], [1, 1, 3], 'queijo', LATI, {
  tags: ['laticinio'], fonte: 'Rótulo típico', por100: [180, 9.5, 3, 14.5, 0] });

// Gorduras e sementes
add('azeite', 'Azeite de oliva', ['colher de chá', 'colheres de chá', 5], [1, 1, 4], 'gordura', MERC);
add('pasta_amendoim', 'Pasta de amendoim', ['colher de sopa rasa', 'colheres de sopa rasas', 15], [0.5, 0.5, 3], 'semente', MERC, {
  tags: ['castanhas'], fonte: 'Rótulo típico', por100: [600, 26, 19, 47, 7] });
add('castanha_para', 'Castanha-do-pará', ['unidade', 'unidades', 4], [1, 1, 4], 'semente', MERC, { tags: ['castanhas'] });
add('castanha_caju', 'Castanha-de-caju', ['punhado pequeno', 'punhados pequenos', 15], [0.5, 0.5, 3], 'semente', MERC, { tags: ['castanhas'] });
add('amendoim', 'Amendoim torrado sem sal', ['punhado pequeno', 'punhados pequenos', 15], [0.5, 0.5, 3], 'semente', MERC, { tags: ['castanhas'] });
add('linhaca', 'Linhaça', ['colher de sopa', 'colheres de sopa', 10], [0.5, 0.5, 2], 'semente', MERC);
add('chia', 'Chia', ['colher de sopa', 'colheres de sopa', 12], [0.5, 0.5, 2], 'semente', MERC, {
  fonte: 'USDA', por100: [486, 16.5, 42.1, 30.7, 34.4] });
add('abacate', 'Abacate', ['colher de sopa cheia', 'colheres de sopa cheias', 45], [1, 1, 4], 'gordura', HORT, { cru: 1.4 });

// Frutas
const F = (key: string, nome: string, um: string, varios: string, g: number, e: Extra = {}) =>
  add(key, nome, [um, varios, g], [0.5, 0.5, 2], 'fruta', HORT, { porUnidade: true, ...e });
F('banana', 'Banana-prata', 'unidade', 'unidades', 70);
F('maca', 'Maçã', 'unidade', 'unidades', 130);
F('mamao', 'Mamão papaia', 'unidade pequena', 'unidades pequenas', 300);
F('laranja', 'Laranja', 'unidade', 'unidades', 150);
F('tangerina', 'Tangerina', 'unidade', 'unidades', 135);
F('pera', 'Pera', 'unidade', 'unidades', 130);
F('goiaba', 'Goiaba', 'unidade', 'unidades', 150);
F('kiwi', 'Kiwi', 'unidade', 'unidades', 75);
F('melancia', 'Melancia', 'fatia média', 'fatias médias', 200, { porUnidade: false, cru: 1.6 });
F('abacaxi', 'Abacaxi', 'fatia média', 'fatias médias', 80, { porUnidade: false, cru: 1.7 });
F('manga', 'Manga', 'xícara picada', 'xícaras picadas', 150, { porUnidade: false, cru: 1.5 });
F('morango', 'Morango', 'xícara', 'xícaras', 150, { porUnidade: false, cru: 1.05 });

// Verduras e legumes
const V = (key: string, nome: string, e: Extra = {}) =>
  add(key, nome, ['colher de sopa cheia', 'colheres de sopa cheias', 30], [1, 2, 6], 'verdura', HORT, { cru: 1.15, ...e });
V('brocolis', 'Brócolis');
V('cenoura', 'Cenoura');
V('abobrinha', 'Abobrinha refogada', { compra: 'Abobrinha' });
V('couve', 'Couve refogada', { cru: 1.5, compra: 'Couve' });
V('couve_flor', 'Couve-flor');
V('chuchu', 'Chuchu');
V('beterraba', 'Beterraba');
V('abobora', 'Abóbora cabotiá', { cru: 1.25 });
V('berinjela', 'Berinjela');
V('vagem', 'Vagem');
V('milho', 'Milho-verde', { cru: 1 });
/** 40 g de alface, 60 g de tomate, 30 g de pepino e 20 g de cenoura (TACO). */
add('salada', 'Salada crua', ['prato de sobremesa', 'pratos de sobremesa', 150], [1, 1, 2], 'salada', HORT, {
  por100: [15.4, 1.1, 3.1, 0.2, 1.6], cru: 1.2 });
add('molho_tomate', 'Molho de tomate', ['colher de sopa', 'colheres de sopa', 25], [1, 2, 6], 'molho', MERC);
add('cafe', 'Café sem açúcar', ['xícara', 'xícaras', 50], [1, 1, 1], 'bebida', MERC, { cru: 0.1, compra: 'Café em pó' });

export const alimentos: Readonly<Record<string, Food>> = FOODS;
export const food = (key: string): Food => {
  const f = FOODS[key];
  if (!f) throw new Error(`Alimento desconhecido: ${key}`);
  return f;
};

export interface Macros {
  kcal: number;
  p: number;
  c: number;
  g: number;
  fibra: number;
}

export const ZERO: Macros = { kcal: 0, p: 0, c: 0, g: 0, fibra: 0 };
export function macrosOf(f: Food, units: number): Macros {
  const k = (units * f.medida[2]) / 100;
  const [kcal, p, c, g, fibra] = f.por100;
  return { kcal: kcal * k, p: p * k, c: c * k, g: g * k, fibra: fibra * k };
}
export const addMacros = (a: Macros, b: Macros): Macros => ({
  kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, g: a.g + b.g, fibra: a.fibra + b.fibra,
});

/** 1.5 vira "1½". */
export function fraction(v: number): string {
  const whole = Math.floor(v + 0.001);
  const rest = v - whole;
  const mark = rest > 0.62 ? '¾' : rest > 0.37 ? '½' : rest > 0.12 ? '¼' : '';
  return `${whole || !mark ? whole : ''}${mark}`;
}

export interface Portion {
  /** "4 colheres de sopa" ou "120 g" */
  main: string;
  /** "100 g" ou "cerca de 1 filé médio" */
  note: string;
}

export function portion(f: Food, units: number): Portion {
  const grams = Math.round((units * f.medida[2]) / 5) * 5 || Math.round(units * f.medida[2]);
  const name = (u: number) => (u > 1 ? f.medida[1] : f.medida[0]);
  if (f.emGramas) {
    const near = Math.max(0.5, Math.round(units * 2) / 2);
    return { main: `${grams} g`, note: `cerca de ${fraction(near)} ${name(near)}` };
  }
  const liquid = f.grupo === 'laticinio' && f.medida[0] === 'copo';
  return { main: `${fraction(units)} ${name(units)}`, note: `${grams} ${liquid || f.key === 'cafe' ? 'ml' : 'g'}` };
}

/** Só a medida caseira, sem gramas: para quem não deve contar comida. */
export const homePortion = (f: Food, units: number): string => {
  const p = portion(f, units);
  return f.emGramas ? p.note : p.main;
};
