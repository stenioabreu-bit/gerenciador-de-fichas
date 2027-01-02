// Eventos preparados pelo mestre: quando alguém entra numa região, ou no botão, uma lista de ações acontece em ordem.
// Evento: {id, nome, regiao, para, passos, feito}. Passo: {tipo, em, valor}; "em" são segundos desde o começo.
// Só existem os tipos daqui: nada escrito num campo é executado. O navegador do mestre decide quando um evento começa.
import { CLIMAS, lerHora } from './ambiente.js';
import { entrou } from './visao.js';

/** tipo -> [nome, o que vai em valor, se muda o mapa de verdade]. O que muda o mapa só o mestre grava. */
export const PASSOS = {
  apagar: ['Apagar os lampiões', '', true],
  acender: ['Acender os lampiões', '', true],
  clima: ['Mudar o clima', 'clima', true],
  hora: ['Mudar a hora', 'hora', true],
  revelar: ['Revelar uma peça oculta', 'peca', true],
  abafar: ['Abafar o ambiente', ''],
  restaurar: ['Devolver o som do ambiente', ''],
  sino: ['Tocar um sino', ''],
  clarao: ['Clarão', ''],
  titulo: ['Mostrar um título', 'texto'],
  legenda: ['Mostrar uma legenda', 'texto'],
};
export const mudaMapa = ({ tipo }) => Boolean(PASSOS[tipo]?.[2]);

const VALIDAR = {
  clima: (v) => v === '' || Object.hasOwn(CLIMAS, v),
  hora: (v) => lerHora(v) !== null,
  peca: (v, pecas) => pecas.some((p) => p.id === v),
  texto: (v) => v.trim() !== '',
};
/** Passos que dá para executar, em ordem. */
export const passosValidos = (passos, pecas) =>
  passos
    .filter(({ tipo, valor = '' }) => Object.hasOwn(PASSOS, tipo) && (!PASSOS[tipo][1] || VALIDAR[PASSOS[tipo][1]](String(valor), pecas)))
    .map((p) => ({ tipo: p.tipo, em: Math.min(120, Math.max(0, Number(p.em) || 0)), valor: String(p.valor ?? '').slice(0, 200) }))
    .sort((a, b) => a.em - b.em);

/** Eventos que começam agora: os armados em cuja região entrou a peça de um jogador. antes = Map(id -> centro). */
export const eventosQueDisparam = (eventos, antes, agora) =>
  eventos.filter((e) => e.regiao && !e.feito && agora.some((p) => antes.has(p.id) && entrou(antes.get(p.id), p.centro, e.regiao)));

/** Executa passos no tempo deles. Devolve a função que cancela o que falta; terminar() roda uma vez, no fim ou no cancelamento. */
export function executar(passos, fazer, terminar) {
  let acabou = false;
  const fim = () => {
    if (acabou) return;
    acabou = true;
    esperas.forEach(clearTimeout);
    terminar();
  };
  const esperas = passos.map((p) => setTimeout(() => fazer(p), p.em * 1000));
  esperas.push(setTimeout(fim, ((passos.at(-1)?.em ?? 0) + 4) * 1000));
  return fim;
}

export const sinoDoCais = () => ({
  id: crypto.randomUUID(),
  nome: 'O sino do cais',
  regiao: null,
  para: 'todos',
  feito: false,
  passos: [
    { tipo: 'apagar', em: 0.2, valor: '' },
    { tipo: 'abafar', em: 1.1, valor: '' },
    { tipo: 'sino', em: 1.7, valor: '' },
    { tipo: 'legenda', em: 1.7, valor: 'Um sino toca ao longe' },
    { tipo: 'clarao', em: 2.4, valor: '' },
    { tipo: 'titulo', em: 3.2, valor: 'O Vigia das Águas' },
    { tipo: 'restaurar', em: 4.5, valor: '' },
  ],
});
