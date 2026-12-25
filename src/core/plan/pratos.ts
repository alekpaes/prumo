/** Refeições prontas. Os números são porções iniciais; o cardápio ajusta para a sua meta. */

export type Slot = 'cafe' | 'lanche1' | 'almoco' | 'lanche2' | 'jantar' | 'ceia';
export type Kind = 'cafe' | 'lanche' | 'prato' | 'ceia';
export type Base = 'ave' | 'carne' | 'porco' | 'peixe' | 'ovo' | 'vegetal' | 'leve';

export interface Dish {
  id: string;
  kind: Kind;
  nome: string;
  preparo: string;
  itens: readonly (readonly [food: string, units: number])[];
  base: Base;
  /** Combina mais com a noite; só aparece no jantar. */
  soJantar?: boolean;
  /** Alimento que dá nome ao prato: quem não pode comê-lo não vê o prato, nem adaptado. */
  essencial?: string;
}

const d = (id: string, kind: Kind, base: Base, nome: string, preparo: string, itens: [string, number][], soJantar = false, essencial?: string): Dish => ({
  id, kind, base, nome, preparo, itens, soJantar, essencial,
});

export const DISHES: readonly Dish[] = [
  // Café da manhã
  d('c1', 'cafe', 'ovo', 'Pão com ovos mexidos', 'Mexa os ovos em fogo baixo, sem óleo, numa frigideira antiaderente.', [['pao_frances', 1], ['ovo', 2], ['cafe', 1], ['leite', 0.5], ['mamao', 0.5]]),
  d('c2', 'cafe', 'ovo', 'Tapioca com queijo minas e ovo', 'Espalhe a goma na frigideira quente e recheie com o queijo e o ovo mexido.', [['goma', 3], ['minas', 1], ['ovo', 1], ['cafe', 1], ['laranja', 1]]),
  d('c3', 'cafe', 'ovo', 'Cuscuz com ovo e queijo', 'Hidrate o flocão por 10 minutos e cozinhe no vapor por mais 10.', [['cuscuz', 1], ['ovo', 2], ['minas', 1], ['cafe', 1], ['melancia', 1]]),
  d('c4', 'cafe', 'leve', 'Iogurte com aveia, banana e linhaça', 'Misture tudo na hora. A linhaça rende mais se for moída.', [['iogurte_desnatado', 1], ['aveia', 2], ['banana', 1], ['linhaca', 1]]),
  d('c5', 'cafe', 'leve', 'Pão com ricota e café com leite', 'Amasse a ricota com orégano e um fio de azeite.', [['pao_integral', 2], ['ricota', 3], ['azeite', 1], ['leite', 1], ['cafe', 1], ['maca', 1]]),
  d('c6', 'cafe', 'leve', 'Vitamina de banana com aveia', 'Bata no liquidificador e beba na hora, sem açúcar.', [['leite', 1.5], ['banana', 1], ['aveia', 2], ['pasta_amendoim', 1]]),
  d('c7', 'cafe', 'leve', 'Mingau de aveia com maçã e canela', 'Cozinhe a aveia no leite por 5 minutos e junte a maçã picada com canela.', [['leite', 1.5], ['aveia', 3], ['maca', 1], ['castanha_para', 2]]),
  d('c8', 'cafe', 'ovo', 'Omelete com pão', 'Bata os ovos com tomate e orégano, coloque o queijo e dobre.', [['ovo', 2], ['mozarela', 1], ['pao_integral', 2], ['cafe', 1], ['tangerina', 1]]),
  d('c9', 'cafe', 'vegetal', 'Pão com pasta de amendoim e banana', 'Monte com a banana em rodelas por cima da pasta.', [['pao_integral', 2], ['pasta_amendoim', 1], ['banana', 1], ['leite_soja', 1]]),
  d('c10', 'cafe', 'vegetal', 'Tapioca com tofu mexido', 'Amasse o tofu, refogue com cúrcuma e tomate e recheie a tapioca.', [['goma', 3], ['tofu', 1.25], ['azeite', 1], ['cafe', 1], ['laranja', 1]]),
  d('c11', 'cafe', 'vegetal', 'Cuscuz com feijão-fradinho', 'Refogue o feijão com cebola e coentro e sirva sobre o cuscuz.', [['cuscuz', 1], ['feijao_fradinho', 1], ['azeite', 1], ['cafe', 1], ['mamao', 0.5]]),
  d('c12', 'cafe', 'ovo', 'Batata-doce com ovos', 'Cozinhe a batata-doce na véspera e doure na frigideira junto com os ovos.', [['batata_doce', 1.5], ['ovo', 2], ['cafe', 1], ['mamao', 0.5]]),
  d('c13', 'cafe', 'vegetal', 'Aveia de geladeira com chia e frutas', 'Deixe a aveia e a chia de molho em água ou bebida vegetal durante a noite.', [['aveia', 3], ['chia', 1], ['banana', 1], ['morango', 1]]),

  // Lanches
  d('l1', 'lanche', 'leve', 'Maçã com castanhas', 'Leve na bolsa: não precisa de geladeira.', [['maca', 1], ['castanha_para', 2], ['castanha_caju', 0.5]], false, 'castanha_para'),
  d('l2', 'lanche', 'leve', 'Iogurte com morango e aveia', 'Misture na hora de comer.', [['iogurte_desnatado', 1], ['morango', 1], ['aveia', 1]]),
  d('l3', 'lanche', 'vegetal', 'Banana com pasta de amendoim', 'Corte a banana ao meio e passe a pasta.', [['banana', 1], ['pasta_amendoim', 1]]),
  d('l4', 'lanche', 'leve', 'Queijo minas com goiaba', 'Coma a goiaba com casca: é onde está a fibra.', [['minas', 1.5], ['goiaba', 1]]),
  d('l5', 'lanche', 'peixe', 'Sanduíche de atum', 'Misture o atum com limão, azeite e cenoura ralada.', [['pao_integral', 2], ['atum', 0.5], ['azeite', 1]]),
  d('l6', 'lanche', 'ovo', 'Ovos cozidos com tangerina', 'Cozinhe uma leva de ovos para três dias.', [['ovo', 2], ['tangerina', 1]]),
  d('l7', 'lanche', 'leve', 'Shake de proteína com banana', 'Bata com água gelada e o leite.', [['whey', 1], ['banana', 1], ['leite', 0.5]]),
  d('l8', 'lanche', 'leve', 'Cottage com abacaxi', 'Sirva gelado, com hortelã se tiver.', [['cottage', 4], ['abacaxi', 1.5]]),
  d('l9', 'lanche', 'vegetal', 'Vitamina de mamão com linhaça', 'Bata tudo com gelo.', [['leite_soja', 1.5], ['mamao', 0.5], ['linhaca', 1]]),
  d('l10', 'lanche', 'ave', 'Sanduíche de frango desfiado', 'Use o frango que sobrou do almoço.', [['pao_integral', 2], ['frango_desfiado', 0.5], ['requeijao', 1]]),
  d('l11', 'lanche', 'vegetal', 'Homus com cenoura', 'Bata o grão-de-bico com limão, alho e azeite. Dura três dias na geladeira.', [['grao_de_bico', 3], ['azeite', 1], ['cenoura', 3]]),
  d('l12', 'lanche', 'vegetal', 'Frutas picadas com chia', 'Pique as frutas e polvilhe a chia.', [['manga', 0.5], ['morango', 0.5], ['chia', 1]]),
  d('l13', 'lanche', 'vegetal', 'Pipoca de panela com fruta', 'Estoure com pouco óleo e nada de manteiga.', [['pipoca', 2], ['pera', 1]]),

  // Almoço e jantar
  d('p1', 'prato', 'ave', 'Frango grelhado com brócolis', 'Tempere com limão e alho e grelhe 4 minutos de cada lado.', [['frango_peito', 1.2], ['arroz', 4], ['feijao_carioca', 1], ['brocolis', 3], ['salada', 1], ['azeite', 1]]),
  d('p2', 'prato', 'carne', 'Carne moída com abobrinha', 'Refogue a carne com cebola e junte a abobrinha nos últimos 5 minutos.', [['acem_moido', 1], ['arroz', 4], ['feijao_carioca', 1], ['abobrinha', 4], ['salada', 1]]),
  d('p3', 'prato', 'peixe', 'Tilápia assada com batata', 'Asse tudo na mesma forma a 200 °C por 25 minutos, com limão e ervas.', [['tilapia', 1.4], ['batata', 1], ['arroz', 2], ['vagem', 3], ['salada', 1], ['azeite', 2]]),
  d('p4', 'prato', 'carne', 'Bife acebolado com couve', 'Doure a cebola na mesma panela do bife.', [['patinho', 1], ['arroz', 4], ['feijao_preto', 1], ['couve', 2], ['salada', 1], ['azeite', 1]]),
  d('p5', 'prato', 'ave', 'Escondidinho de frango com mandioca', 'Amasse a mandioca com o requeijão, cubra o frango e leve ao forno.', [['frango_desfiado', 1.2], ['mandioca', 1.5], ['requeijao', 1], ['cenoura', 2], ['salada', 1], ['azeite', 1]]),
  d('p6', 'prato', 'carne', 'Macarrão à bolonhesa', 'Cozinhe o molho com a carne por 15 minutos para apurar.', [['macarrao', 1], ['acem_moido', 1], ['molho_tomate', 4], ['abobrinha', 3], ['salada', 1]]),
  d('p7', 'prato', 'ovo', 'Arroz, feijão, ovos e couve', 'Faça os ovos com um fio de azeite.', [['ovo', 3], ['arroz', 4], ['feijao_carioca', 1], ['couve', 2], ['salada', 1]]),
  d('p8', 'prato', 'carne', 'Carne de panela com mandioca', 'Na pressão, 35 minutos. Retire a gordura que subir.', [['musculo', 1.1], ['mandioca', 1], ['arroz', 2], ['cenoura', 3], ['salada', 1], ['azeite', 1]]),
  d('p9', 'prato', 'porco', 'Lombo com feijão preto e laranja', 'Asse o lombo com alho e limão. A laranja entra como sobremesa.', [['lombo_porco', 1], ['arroz', 4], ['feijao_preto', 1], ['couve', 2], ['laranja', 1]]),
  d('p10', 'prato', 'peixe', 'Salmão com batata-doce', 'Grelhe o salmão 4 minutos de cada lado, começando pela pele.', [['salmao', 1.1], ['batata_doce', 1.5], ['vagem', 4], ['salada', 1]]),
  d('p11', 'prato', 'ave', 'Sobrecoxa assada com batata e cenoura', 'Asse sem pele a 200 °C por 40 minutos, com páprica e alho.', [['frango_sobrecoxa', 1], ['batata', 1], ['arroz', 2], ['cenoura', 3], ['salada', 1]]),
  d('p12', 'prato', 'peixe', 'Salada de atum com grão-de-bico', 'Misture tudo e tempere com limão e cheiro-verde.', [['atum', 1], ['grao_de_bico', 4], ['milho', 2], ['salada', 1], ['azeite', 2]], true),
  d('p13', 'prato', 'peixe', 'Sardinha assada com arroz e feijão-fradinho', 'Asse com limão e pimentão por 20 minutos.', [['sardinha', 1.1], ['arroz', 4], ['feijao_fradinho', 1], ['chuchu', 3], ['salada', 1], ['azeite', 2]]),
  d('p14', 'prato', 'ave', 'Estrogonofe leve de frango', 'Troque o creme de leite pelo iogurte, fora do fogo.', [['frango_peito', 1.2], ['iogurte_desnatado', 0.5], ['molho_tomate', 2], ['arroz', 5], ['milho', 2], ['salada', 1], ['azeite', 1]]),
  d('p15', 'prato', 'ave', 'Sopa de legumes com frango', 'Cozinhe tudo junto e amasse parte da batata para engrossar.', [['frango_desfiado', 1.2], ['batata', 1.5], ['cenoura', 3], ['chuchu', 3], ['azeite', 1]], true),
  d('p16', 'prato', 'ave', 'Cuscuz recheado com frango', 'Monte em camadas: cuscuz, frango, queijo e cuscuz.', [['cuscuz', 1.5], ['frango_desfiado', 1], ['mozarela', 1], ['salada', 1], ['azeite', 1]], true),
  d('p17', 'prato', 'ave', 'Sanduíche natural de frango', 'Misture o frango com a ricota, cenoura ralada e cheiro-verde.', [['pao_integral', 3], ['frango_desfiado', 1], ['ricota', 2], ['salada', 1], ['azeite', 1]], true),
  d('p18', 'prato', 'ovo', 'Omelete de legumes com batata', 'Refogue os legumes antes de juntar os ovos batidos.', [['ovo', 3], ['mozarela', 1], ['abobrinha', 3], ['batata', 1.5], ['salada', 1]], true),
  d('p19', 'prato', 'vegetal', 'Grão-de-bico ensopado com arroz integral', 'Refogue com cebola, tomate, cominho e páprica.', [['grao_de_bico', 6], ['arroz_integral', 4], ['cenoura', 3], ['abobrinha', 3], ['salada', 1], ['azeite', 1]]),
  d('p20', 'prato', 'vegetal', 'Bolonhesa de soja', 'Hidrate a soja em água quente com alho e páprica, esprema e refogue antes do molho.', [['pts', 1.5], ['macarrao', 1], ['molho_tomate', 4], ['abobrinha', 3], ['salada', 1], ['azeite', 1]]),
  d('p21', 'prato', 'vegetal', 'Tofu grelhado com arroz e feijão', 'Seque bem o tofu e doure em cubos, com alho, gengibre e limão.', [['tofu', 2], ['arroz', 4], ['feijao_carioca', 1], ['brocolis', 4], ['salada', 1], ['azeite', 1]]),
  d('p22', 'prato', 'vegetal', 'Lentilha com arroz integral e abóbora', 'Cozinhe a lentilha com louro e finalize com cebola dourada.', [['lentilha', 2], ['arroz_integral', 4], ['abobora', 4], ['salada', 1], ['azeite', 1]]),
  d('p23', 'prato', 'vegetal', 'Feijão-preto com abóbora e couve', 'Junte a abóbora em cubos ao feijão nos últimos 10 minutos.', [['feijao_preto', 2], ['arroz', 3], ['abobora', 3], ['couve', 2], ['laranja', 1]]),
  d('p24', 'prato', 'ovo', 'Quinoa morna com ovo e legumes', 'Sirva a quinoa morna com os legumes e o ovo por cima.', [['quinoa', 5], ['ovo', 2], ['grao_de_bico', 3], ['cenoura', 3], ['salada', 1], ['azeite', 1]], true),
  d('p25', 'prato', 'vegetal', 'Picadinho de soja com batata', 'Refogue a soja hidratada com alho, tomate e louro; junte a batata.', [['pts', 1.5], ['batata', 1], ['arroz', 3], ['feijao_carioca', 1], ['salada', 1], ['azeite', 1]]),
  d('p26', 'prato', 'vegetal', 'Macarrão com bolonhesa de lentilha', 'Cozinhe a lentilha até quase desmanchar e termine no molho de tomate.', [['lentilha', 1.5], ['macarrao', 1], ['molho_tomate', 4], ['abobrinha', 3], ['salada', 1], ['azeite', 1]]),
  d('p27', 'prato', 'vegetal', 'Quinoa com grão-de-bico e legumes', 'Sirva morna, com limão e hortelã.', [['quinoa', 5], ['grao_de_bico', 5], ['cenoura', 3], ['salada', 1], ['azeite', 2]], true),
  d('p28', 'prato', 'vegetal', 'Baião de dois com abóbora', 'Cozinhe o arroz no caldo do feijão e junte a abóbora no fim.', [['feijao_fradinho', 1.5], ['arroz', 5], ['abobora', 3], ['couve', 2], ['salada', 1], ['azeite', 1]]),

  // Ceia
  d('s1', 'ceia', 'leve', 'Iogurte com linhaça', 'Proteína leve antes de dormir.', [['iogurte_desnatado', 1], ['linhaca', 0.5]]),
  d('s2', 'ceia', 'leve', 'Leite morno com canela e aveia', 'Aqueça sem ferver.', [['leite', 1], ['aveia', 1]]),
  d('s3', 'ceia', 'vegetal', 'Kiwi com castanhas', 'Fruta com um pouco de gordura boa segura a fome.', [['kiwi', 1], ['castanha_para', 2]], false, 'castanha_para'),
  d('s4', 'ceia', 'vegetal', 'Cacau batido com banana', 'Bata com uma colher de chá de cacau sem açúcar.', [['leite_soja', 1], ['banana', 0.5]]),
  d('s5', 'ceia', 'leve', 'Cottage com morango', 'Sirva gelado.', [['cottage', 3], ['morango', 0.5]]),
  d('s6', 'ceia', 'vegetal', 'Banana amassada com chia', 'Polvilhe canela.', [['banana', 1], ['chia', 0.5]]),
];

export const dishById = (id: string): Dish | undefined => DISHES.find((x) => x.id === id);

export const SLOT_LABEL: Record<Slot, string> = {
  cafe: 'Café da manhã', lanche1: 'Lanche da manhã', almoco: 'Almoço', lanche2: 'Lanche da tarde', jantar: 'Jantar', ceia: 'Ceia',
};
export const SLOT_TIME: Record<Slot, string> = {
  cafe: '7h', lanche1: '10h', almoco: '12h30', lanche2: '16h', jantar: '19h30', ceia: '21h30',
};
export const SLOT_KIND: Record<Slot, Kind> = {
  cafe: 'cafe', lanche1: 'lanche', almoco: 'prato', lanche2: 'lanche', jantar: 'prato', ceia: 'ceia',
};
/** Quanto das calorias do dia vai em cada refeição. */
export const SPLITS: Record<3 | 4 | 5 | 6, Partial<Record<Slot, number>>> = {
  3: { cafe: 0.28, almoco: 0.4, jantar: 0.32 },
  4: { cafe: 0.24, almoco: 0.35, lanche2: 0.13, jantar: 0.28 },
  5: { cafe: 0.21, lanche1: 0.09, almoco: 0.33, lanche2: 0.12, jantar: 0.25 },
  6: { cafe: 0.2, lanche1: 0.08, almoco: 0.31, lanche2: 0.11, jantar: 0.23, ceia: 0.07 },
};
