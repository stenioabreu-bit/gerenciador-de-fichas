// Regras do D&D 5e (2014) e formato das fichas. Sem DOM: roda também nos testes.
import { gifDoTipo, gifEscolhido } from './gifs.js';

export const ATRIBUTOS = { str: 'Força', dex: 'Destreza', con: 'Constituição', int: 'Inteligência', wis: 'Sabedoria', cha: 'Carisma' };

export const PERICIAS = {
  acrobatics: ['Acrobacia', 'dex'],
  'animal-handling': ['Adestrar Animais', 'wis'],
  arcana: ['Arcanismo', 'int'],
  athletics: ['Atletismo', 'str'],
  performance: ['Atuação', 'cha'],
  deception: ['Enganação', 'cha'],
  stealth: ['Furtividade', 'dex'],
  history: ['História', 'int'],
  intimidation: ['Intimidação', 'cha'],
  insight: ['Intuição', 'wis'],
  investigation: ['Investigação', 'int'],
  medicine: ['Medicina', 'wis'],
  nature: ['Natureza', 'int'],
  perception: ['Percepção', 'wis'],
  persuasion: ['Persuasão', 'cha'],
  'sleight-of-hand': ['Prestidigitação', 'dex'],
  religion: ['Religião', 'int'],
  survival: ['Sobrevivência', 'wis'],
};

export const URL_WIKI = 'https://www.dandwiki.com/wiki/';

const CHAVES = Object.keys(ATRIBUTOS);

// Validadores: tudo que vem de arquivo, da nuvem ou de uma página colada passa por aqui.
const texto = (v) => (typeof v === 'string' ? v.slice(0, 60000) : typeof v === 'number' ? String(v) : '');
const decimal = (min, max, padrao) => (v) => (v === null || v === '' || !Number.isFinite(Number(v)) ? padrao : Math.min(max, Math.max(min, Number(v))));
const numero = (min, max, padrao) => (v) => {
  const n = decimal(min, max, padrao)(v);
  return n === null ? null : Math.trunc(n);
};
const logico = (v) => v === true;
const lista = (tipo, limite = 500) => (v) => (Array.isArray(v) ? v.slice(0, limite).map(tipo) : []);
const objeto = (campos) => (v) => Object.fromEntries(Object.entries(campos).map(([k, tipo]) => [k, tipo(v?.[k])]));
const mapa = (chaves, tipo) => objeto(Object.fromEntries(chaves.map((k) => [k, tipo])));
const umDe = (opcoes, padrao) => (v) => (opcoes.includes(v) ? v : padrao);
const varios = (opcoes) => (v) => (Array.isArray(v) ? opcoes.filter((o) => v.includes(o)) : []);

const gif = (v) => (typeof v === 'string' && v.length <= 500 ? v : ''); // ver gifs.js
const link = (v) => (typeof v === 'string' && v.startsWith(URL_WIKI) ? v : '');
const atributo = umDe(CHAVES, null);
const nivel = numero(1, 20, 1);
const bonus = mapa(CHAVES, numero(-10, 10, 0));
const metros = decimal(0, 300, null);
const itens = lista(objeto({ nome: texto, texto }));
const habilidades = lista(objeto({ nivel, nome: texto, texto }));

export const normalizarClasse = objeto({
  nome: texto,
  url: link,
  dadoVida: numero(4, 20, 8),
  salvaguardas: varios(CHAVES),
  pericias: objeto({ escolher: numero(0, 18, 0), de: varios(Object.keys(PERICIAS)) }),
  armaduras: texto,
  armas: texto,
  ferramentas: texto,
  equipamento: texto,
  conjuracao: atributo,
  espacos: lista(lista(numero(0, 20, 0), 9), 20),
  recursos: lista(lista((v) => [texto(v?.[0]), texto(v?.[1])], 30), 20),
  habilidades,
  subclasses: lista(objeto({ id: texto, nome: texto, habilidades })),
});

export const normalizarRaca = objeto({
  nome: texto,
  url: link,
  bonus,
  bonusLivre: texto,
  deslocamento: decimal(0, 300, 9),
  tamanho: texto,
  idiomas: texto,
  tracos: itens,
  subracas: lista(objeto({ id: texto, nome: texto, bonus, deslocamento: metros, tracos: itens })),
});

export const normalizarAntecedente = objeto({
  nome: texto,
  url: link,
  pericias: varios(Object.keys(PERICIAS)),
  periciasLivre: texto,
  ferramentas: texto,
  idiomas: texto,
  equipamento: texto,
  caracteristicas: itens,
  sugestoes: itens, // tabelas de especialização e personalidade
});

// Classe, raça e antecedente são {id} (livro) ou {homebrew} (cópia completa, para a ficha não depender da página).
const escolha = (normalizar) => objeto({ id: texto, homebrew: (v) => (v && typeof v === 'object' ? normalizar(v) : null) });

export const normalizarFicha = objeto({
  nome: texto,
  jogador: texto,
  nivel,
  classe: escolha(normalizarClasse),
  subclasse: texto,
  raca: escolha(normalizarRaca),
  subraca: texto,
  antecedente: (v) => escolha(normalizarAntecedente)(typeof v === 'string' ? { id: v } : v), // id = nome no livro
  tendencia: texto,
  xp: numero(0, 1e7, 0),
  inspiracao: logico,
  atributos: mapa(CHAVES, numero(1, 30, 10)),
  ajustes: bonus,
  salvaguardas: (v) => (Array.isArray(v) ? varios(CHAVES)(v) : null), // null = as da classe
  pericias: mapa(Object.keys(PERICIAS), numero(0, 2, 0)), // 0 nada, 1 proficiente, 2 especialização
  pv: numero(0, 9999, 0),
  pvTemporario: numero(0, 9999, 0),
  pvMaximo: numero(1, 9999, null), // null = calculado; idem para ca e deslocamento
  ca: numero(0, 99, null),
  deslocamento: metros,
  dadosVidaGastos: numero(0, 20, 0),
  mortes: objeto({ sucessos: numero(0, 3, 0), falhas: numero(0, 3, 0) }),
  espacosGastos: (v) => Array.from({ length: 9 }, (_, i) => numero(0, 20, 0)(v?.[i])),
  ataques: lista(objeto({ nome: texto, atributo: umDe(CHAVES, 'str'), proficiente: logico, bonus: numero(-20, 20, 0), dano: texto, tipo: texto, danoSemAtributo: logico, gif, golpe: texto, alcance: decimal(0, 1500, null) })), // golpe: ver acoes.js; alcance em metros
  magias: lista(objeto({ id: texto, nome: texto, nivel: numero(0, 9, 0), texto, preparada: logico, gif })), // id = magia do livro
  talentos: itens,
  escolhas: (v) => Object.fromEntries(Object.entries(v && !Array.isArray(v) && typeof v === 'object' ? v : {}).slice(0, 50).map(([nome, nomes]) => [nome.slice(0, 200), lista(texto, 40)(nomes)])), // opções tomadas, pelo nome da habilidade
  dispensadas: lista(texto, 100), // ver pendencias.js
  nivelVisto: numero(1, 20, null), // último nível cujas novidades o jogador viu
  fixadas: (v) => Object.fromEntries(Object.entries(v && !Array.isArray(v) && typeof v === 'object' ? v : {}).slice(0, 300).map(([nome, sim]) => [nome.slice(0, 200), logico(sim)])), // ações no rodapé do mapa, pelo nome; sem nada escrito, só os ataques
  gifs: (v) => Object.fromEntries(Object.entries(v && !Array.isArray(v) && typeof v === 'object' ? v : {}).slice(0, 300).map(([nome, g]) => [nome.slice(0, 200), gif(g)])), // das habilidades, pelo nome
  proficiencias: texto,
  equipamento: texto,
  dinheiro: texto,
  aparencia: texto,
  personalidade: texto,
  historia: texto,
  notas: texto,
});

export const modificador = (valor) => Math.floor((valor - 10) / 2);
export const proficiencia = (nivelAtual) => 2 + Math.floor((nivelAtual - 1) / 4);
export const comSinal = (n) => (n < 0 ? `−${-n}` : `+${n}`);
/** Soma um bônus a uma expressão de dados: ('1d8', 3) vira '1d8+3'. */
export const comBonus = (expressao, bonus) => (bonus ? `${expressao}${bonus < 0 ? '-' : '+'}${Math.abs(bonus)}` : expressao);
export const emMetros = (n) => `${String(n).replace('.', ',')} m`;

/** Junta a ficha com a classe e a raça escolhidas e devolve tudo que é calculado. */
export function calcular(ficha, livro) {
  const classe = ficha.classe.homebrew ?? livro.classes.find((c) => c.id === ficha.classe.id) ?? null;
  const raca = ficha.raca.homebrew ?? livro.racas.find((r) => r.id === ficha.raca.id) ?? null;
  const antecedente = ficha.antecedente.homebrew ?? livro.antecedentes?.find((a) => a.nome === ficha.antecedente.id) ?? null;
  const subclasse = classe?.subclasses.find((s) => s.id === ficha.subclasse) ?? null;
  const subraca = raca?.subracas.find((s) => s.id === ficha.subraca) ?? null;
  const porAtributo = (valor) => Object.fromEntries(CHAVES.map((a) => [a, valor(a)]));

  const prof = proficiencia(ficha.nivel);
  const bonusRacial = porAtributo((a) => (raca?.bonus[a] ?? 0) + (subraca?.bonus[a] ?? 0));
  const totais = porAtributo((a) => ficha.atributos[a] + bonusRacial[a] + ficha.ajustes[a]);
  const mods = porAtributo((a) => modificador(totais[a]));

  const proficientes = ficha.salvaguardas ?? classe?.salvaguardas ?? [];
  const salvaguardas = porAtributo((a) => mods[a] + (proficientes.includes(a) ? prof : 0));
  const pericias = Object.fromEntries(Object.entries(PERICIAS).map(([id, [, a]]) => [id, mods[a] + ficha.pericias[id] * prof]));

  const doNivel = (origem) => origem?.habilidades.filter((h) => h.nivel <= ficha.nivel) ?? [];
  const tracos = [...(raca?.tracos ?? []), ...(subraca?.tracos ?? [])];
  const daClasse = doNivel(classe);
  const daSubclasse = doNivel(subclasse);
  const tem = (nome) => [...tracos, ...daClasse, ...daSubclasse].some((h) => h.nome === nome);
  const draconico = tem('Resiliência Dracônica');

  const dadoVida = classe?.dadoVida ?? 8;
  const pvPorNivel = mods.con + (tem('Tenacidade Anã') ? 1 : 0) + (draconico ? 1 : 0);
  const pvCalculado = Math.max(1, dadoVida + (ficha.nivel - 1) * (dadoVida / 2 + 1) + ficha.nivel * pvPorNivel);

  // CA sem armadura. Com armadura, a pessoa escreve o valor total na ficha.
  const defesa = { barbarian: mods.con, monk: mods.wis }[classe?.id] ?? 0;
  const caCalculada = (draconico ? 13 : 10) + mods.dex + defesa;
  const deslocamentoCalculado = subraca?.deslocamento ?? raca?.deslocamento ?? 9;

  const conjuracao = classe?.conjuracao ?? subclasse?.conjuracao ?? null;
  const espacos = (subclasse?.espacos ?? classe?.espacos)?.[ficha.nivel - 1];
  return {
    classe,
    raca,
    subclasse,
    subraca,
    antecedente,
    prof,
    bonusRacial,
    totais,
    mods,
    proficientes,
    salvaguardas,
    pericias,
    tracos,
    daClasse,
    daSubclasse,
    doAntecedente: antecedente?.caracteristicas ?? [antecedente?.caracteristica].filter(Boolean),
    dadoVida,
    pvCalculado,
    pvMaximo: ficha.pvMaximo ?? pvCalculado,
    caCalculada,
    ca: ficha.ca ?? caCalculada,
    deslocamentoCalculado,
    deslocamento: ficha.deslocamento ?? deslocamentoCalculado,
    percepcaoPassiva: 10 + pericias.perception,
    recursos: classe?.recursos[ficha.nivel - 1] ?? [],
    espacos: Array.from({ length: 9 }, (_, i) => espacos?.[i] ?? 0),
    conjuracao,
    cdMagia: conjuracao && 8 + prof + mods[conjuracao],
    ataqueMagia: conjuracao && prof + mods[conjuracao],
  };
}

export const calcularAtaque = (ataque, { mods, prof }) => ({
  acerto: mods[ataque.atributo] + (ataque.proficiente ? prof : 0) + ataque.bonus,
  dano: (ataque.danoSemAtributo ? 0 : mods[ataque.atributo]) + ataque.bonus, // magias e a segunda arma não somam o atributo
});

/** GIF que vai com o ataque: o escolhido ou o do tipo de dano. */
export const gifDoAtaque = (ataque) => gifEscolhido(ataque.gif, gifDoTipo(ataque.tipo, 'cortante'));

/** Tudo que a ficha rola, para o chat achar pelo nome: testes de d20 têm bonus; danos têm expressao. */
export const rolagensDaFicha = (ficha, calc) => [
  ...Object.entries(ATRIBUTOS).map(([a, nome]) => ({ nome, bonus: calc.mods[a], atributo: true })),
  { nome: 'Iniciativa', bonus: calc.mods.dex },
  ...Object.entries(PERICIAS).map(([id, [nome]]) => ({ nome, bonus: calc.pericias[id] })),
  ...Object.entries(ATRIBUTOS).map(([a, nome]) => ({ nome: `Resistência de ${nome}`, bonus: calc.salvaguardas[a] })),
  ...(calc.conjuracao ? [{ nome: 'Ataque mágico', bonus: calc.ataqueMagia }] : []),
  ...ficha.ataques.flatMap((ataque) => {
    const { acerto, dano } = calcularAtaque(ataque, calc);
    const nome = ataque.nome || 'Ataque';
    return [{ nome: `Ataque com ${nome}`, bonus: acerto, gif: gifDoAtaque(ataque) }, { nome: `Dano de ${nome}`, expressao: comBonus(ataque.dano, dano) }];
  }),
];

/** Mudanças ao sofrer dano (negativo) ou receber cura. O dano gasta primeiro os PV temporários. */
export function alterarPv(ficha, { pvMaximo }, quanto) {
  const absorvido = quanto < 0 ? Math.min(ficha.pvTemporario, -quanto) : 0;
  const pv = Math.max(0, Math.min(pvMaximo, ficha.pv + quanto + absorvido));
  return { pv, pvTemporario: ficha.pvTemporario - absorvido, ...(pv > 0 && { mortes: { sucessos: 0, falhas: 0 } }) };
}

/** Mudanças de um descanso longo, para aplicar com Object.assign. */
export const descansoLongo = (ficha, { pvMaximo }) => ({
  pv: pvMaximo,
  pvTemporario: 0,
  dadosVidaGastos: Math.max(0, ficha.dadosVidaGastos - Math.max(1, Math.floor(ficha.nivel / 2))),
  espacosGastos: Array(9).fill(0),
  mortes: { sucessos: 0, falhas: 0 },
});
