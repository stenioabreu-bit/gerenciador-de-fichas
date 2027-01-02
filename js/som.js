// Sons da mesa, todos gerados aqui: nenhum arquivo para baixar. Só tocam depois que a pessoa aperta "Ativar som".
// Cada canal tem seu volume, guardado neste navegador.
import { limitar } from './grade.js';

export const CANAIS = { combate: 'Combate', ambiente: 'Ambiente', interface: 'Interface' };
const PADRAO = { combate: 0.7, ambiente: 0.5, interface: 0.4 };
const guardados = () => { try { return JSON.parse(localStorage.getItem('som')) ?? {}; } catch { return {}; } };
const volumes = { ...PADRAO, ...guardados() };

let audio = null;
let ruido;
const canais = {};

export const somLigado = () => audio?.state === 'running';
export const volumeDe = (canal) => volumes[canal];
export function mudarVolume(canal, valor) {
  volumes[canal] = limitar(Number(valor) || 0, 0, 1);
  localStorage.setItem('som', JSON.stringify(volumes));
  canais[canal]?.gain.setTargetAtTime(volumes[canal], audio.currentTime, 0.05);
}
/** Chame no clique: o navegador só libera o som depois de um gesto. */
export async function ligarSom() {
  if (!audio) {
    audio = new AudioContext();
    for (const canal of Object.keys(CANAIS)) {
      canais[canal] = new GainNode(audio, { gain: volumes[canal] });
      canais[canal].connect(audio.destination);
    }
    ruido = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
    const dados = ruido.getChannelData(0);
    for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
  }
  await audio.resume();
}
export const desligarSom = () => audio?.suspend();

/** Ruído filtrado: {de, ate} é o caminho do filtro em Hz. */
function sopro(saida, quando, { tipo = 'bandpass', de, ate = de, q = 1, dura, forca }) {
  const fonte = new AudioBufferSourceNode(audio, { buffer: ruido, loop: true });
  const filtro = new BiquadFilterNode(audio, { type: tipo, frequency: de, Q: q });
  const ganho = new GainNode(audio, { gain: 0 });
  filtro.frequency.setValueAtTime(de, quando);
  filtro.frequency.exponentialRampToValueAtTime(ate, quando + dura);
  ganho.gain.setValueAtTime(0, quando);
  ganho.gain.linearRampToValueAtTime(forca, quando + dura * 0.15);
  ganho.gain.exponentialRampToValueAtTime(0.0001, quando + dura);
  fonte.connect(filtro).connect(ganho).connect(saida);
  fonte.start(quando, Math.random() * 2);
  fonte.stop(quando + dura);
}
function nota(saida, quando, { tipo = 'sine', de, ate = de, dura, forca }) {
  const fonte = new OscillatorNode(audio, { type: tipo, frequency: de });
  const ganho = new GainNode(audio, { gain: 0 });
  fonte.frequency.setValueAtTime(de, quando);
  fonte.frequency.exponentialRampToValueAtTime(ate, quando + dura);
  ganho.gain.setValueAtTime(0, quando);
  ganho.gain.linearRampToValueAtTime(forca, quando + 0.008);
  ganho.gain.exponentialRampToValueAtTime(0.0001, quando + dura);
  fonte.connect(ganho).connect(saida);
  fonte.start(quando);
  fonte.stop(quando + dura);
}

const SAIDAS = {
  estocada: (s, t) => sopro(s, t, { de: 1800, ate: 5200, q: 2, dura: 0.14, forca: 0.5 }),
  corte: (s, t) => sopro(s, t, { de: 3200, ate: 900, q: 1.5, dura: 0.2, forca: 0.6 }),
  impacto: (s, t) => sopro(s, t, { de: 500, ate: 900, dura: 0.16, forca: 0.5 }),
  flecha: (s, t) => { nota(s, t, { tipo: 'triangle', de: 320, ate: 140, dura: 0.1, forca: 0.3 }); sopro(s, t, { de: 2600, ate: 1400, q: 3, dura: 0.3, forca: 0.35 }); },
  fogo: (s, t) => sopro(s, t, { de: 300, ate: 1100, dura: 0.45, forca: 0.6 }),
  gelo: (s, t) => sopro(s, t, { de: 3000, ate: 6500, q: 4, dura: 0.4, forca: 0.35 }),
  magia: (s, t) => nota(s, t, { de: 300, ate: 900, dura: 0.35, forca: 0.2 }),
  cura: () => {},
};
const pancada = (s, t, forca = 1) => { nota(s, t, { de: 170, ate: 48, dura: 0.2, forca: 0.8 * forca }); sopro(s, t, { tipo: 'lowpass', de: 2400, ate: 300, dura: 0.12, forca: 0.6 * forca }); };
function chegada(s, t, golpe, resultado) {
  if (golpe === 'cura') return [523, 659, 784].forEach((de, i) => nota(s, t + i * 0.09, { de, dura: 0.6, forca: 0.18 }));
  if (resultado === 'esquiva' || resultado === 'erro') return;
  if (resultado === 'bloqueio') return [620, 1370, 2210].forEach((de, i) => nota(s, t, { tipo: 'triangle', de, dura: 0.45 - i * 0.1, forca: 0.22 }));
  pancada(s, t, resultado === 'critico' ? 1.3 : 0.9);
  if (resultado === 'critico') nota(s, t, { de: 90, ate: 34, dura: 0.5, forca: 0.9 });
  if (golpe === 'fogo') sopro(s, t, { tipo: 'lowpass', de: 1400, ate: 90, dura: 0.9, forca: 0.9 });
  if (golpe === 'gelo') [1900, 2600, 3300].forEach((de, i) => nota(s, t + i * 0.03, { tipo: 'triangle', de, ate: de * 0.8, dura: 0.25, forca: 0.12 }));
}
/** Sai do lugar certo: x e z são metros a partir de quem escuta. O nó se solta sozinho quando o som acaba. */
function noLugar(canal, { x, z }) {
  const lugar = new PannerNode(audio, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 6, rolloffFactor: 0.7, positionX: x, positionY: 0, positionZ: z - 3 });
  lugar.connect(canais[canal]);
  setTimeout(() => lugar.disconnect(), 4000);
  return lugar;
}
/** Som de uma jogada. impacto em ms; longe é a posição do alvo para quem escuta. */
export function tocarGolpe({ golpe, impactos }, impacto, longe) {
  if (!somLigado()) return;
  const saida = noLugar('combate', longe);
  const t = audio.currentTime + 0.01;
  SAIDAS[golpe](saida, t + 0.07);
  // muitos alvos ao mesmo tempo não somam volume: um som por resultado
  [...new Set(impactos.map((i) => i.resultado))].forEach((resultado) => chegada(saida, t + impacto / 1000, golpe, resultado));
}
export function tocarClique() {
  if (somLigado()) nota(canais.interface, audio.currentTime, { tipo: 'triangle', de: 660, ate: 880, dura: 0.09, forca: 0.3 });
}
export function tocarSino() {
  if (!somLigado()) return;
  [[196, 1], [392, 0.5], [470, 0.4], [588, 0.25], [1045, 0.12]].forEach(([de, forca]) => nota(canais.ambiente, audio.currentTime, { de, dura: 3.5, forca: forca * 0.6 }));
}

// ---------- ambiente
const AMBIENTES = {
  chuva: [['lowpass', 2600, 0.28], ['highpass', 5000, 0.05]],
  tempestade: [['lowpass', 3200, 0.42], ['bandpass', 260, 0.35]],
  neve: [['bandpass', 420, 0.16]],
  neblina: [['bandpass', 240, 0.12]],
  brasas: [['lowpass', 320, 0.3]],
};
let tocando = null; // {clima, ganho, fontes}
const abafos = {}; // motivo -> quanto passa do som do ambiente, de 0 a 1
const passa = () => Object.values(abafos).reduce((total, v) => total * v, 1);
/** Baixa o ambiente por um motivo ("telhado", "evento"); 1 devolve. */
export function abafar(motivo, quanto) {
  if ((abafos[motivo] ?? 1) === quanto) return;
  abafos[motivo] = quanto;
  tocando?.ganho.gain.setTargetAtTime(passa(), audio.currentTime, 0.15);
}
/** Troca o som do clima com uma passagem de 3 segundos. Chamar de novo com o mesmo clima não faz nada. */
export function ambientar(clima) {
  const novo = somLigado() && AMBIENTES[clima] ? clima : null;
  if ((tocando?.clima ?? null) === novo) return;
  if (tocando) {
    const { ganho, fontes } = tocando;
    ganho.gain.cancelScheduledValues(audio.currentTime);
    ganho.gain.setTargetAtTime(0, audio.currentTime, 0.8);
    fontes.forEach((f) => f.stop(audio.currentTime + 3.5));
    fontes[0].onended = () => ganho.disconnect();
  }
  tocando = null;
  if (!novo) return;
  const ganho = new GainNode(audio, { gain: 0 });
  ganho.connect(canais.ambiente);
  ganho.gain.setTargetAtTime(passa(), audio.currentTime, 1);
  const fontes = AMBIENTES[novo].map(([type, frequency, gain]) => {
    const fonte = new AudioBufferSourceNode(audio, { buffer: ruido, loop: true });
    fonte.connect(new BiquadFilterNode(audio, { type, frequency })).connect(new GainNode(audio, { gain })).connect(ganho);
    fonte.start();
    return fonte;
  });
  tocando = { clima: novo, ganho, fontes };
}
/** Trovão distante; quem chama é o relâmpago do clima. */
export function trovejar() {
  if (somLigado()) sopro(canais.ambiente, audio.currentTime + 0.9, { tipo: 'lowpass', de: 220, ate: 45, dura: 3.2, forca: 1.4 });
}
