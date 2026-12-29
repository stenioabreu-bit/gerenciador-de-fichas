import test from 'node:test';
import assert from 'node:assert/strict';
import { importar } from '../js/importador.js';
import { normalizarAntecedente, normalizarClasse, normalizarRaca } from '../js/regras.js';

// Página inventada, com a mesma estrutura das do D&D Wiki.
const ord = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th'}`;
const linhas = [1, 2, 3, 4, 5, 6].map((n) => [ord(n), '+2', { 1: 'Tea Sense, Spellcasting', 3: 'Kettle Path' }[n] ?? '—', n > 2 ? '1d6' : '1d4', n + 1, n > 2 ? 2 : '—']);
const classeHtml = `<nav>menu</nav><div class="mw-parser-output"><h2>Tea Mage</h2><h3>Class Features</h3>
<p>As a Tea Mage you gain the following class features.</p>
<dl><dt><big>Hit Points</big></dt></dl><p><b><a href="/x">Hit Dice</a>:</b> 1d6 per Tea Mage level<br/></p>
<dl><dt>Proficiencies</dt></dl><p><b>Armor:</b> None<br><b>Weapons:</b> Daggers<br><b>Tools:</b> Teapot<br><b>Saving Throws:</b> Wisdom, <a>Charisma</a><br><b>Skills:</b> Choose two from Arcana, Sleight of Hand and Animal Handling</p>
<dl><dt>Equipment</dt></dl><ul><li>(a) a teapot or (b) a kettle</li></ul>
<table><caption><h4>Table: The Tea Mage</h4></caption><tr><th rowspan=2>Level</th><th rowspan=2>Proficiency<br/>Bonus</th><th rowspan=2>Features</th><th rowspan=2>Steam Die</th><th colspan="2">Spell Slots</th></tr><tr><th>1st</th><th>2nd</th></tr>
${linhas.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>
<h4>Tea Sense</h4><p>You can smell tea &amp; magic. <script>alert(1)</script></p>
<h4>Spellcasting</h4><p>Charisma is your spellcasting ability for your spells.</p>
<h4>Kettle Path</h4><p>You choose a path.</p><h4>Lost Leaf</h4><p>No level here.</p>
<h3>Path of Green Tea</h3><p>Calm.</p><dl><dt>Soothing Cup</dt></dl><p>Starting at 3rd level, you soothe.</p><dl><dt>Second Cup</dt></dl><p>At 6th level, again.</p>
<h3>Multiclassing</h3><p>nope</p><h2>Navigation menu</h2></div>`;

test('classe em HTML', () => {
  const { classe, avisos } = importar('classe', { html: classeHtml }, 'Tea Mage');
  const c = normalizarClasse(classe);
  assert.deepEqual([c.nome, c.dadoVida, c.salvaguardas, c.conjuracao], ['Tea Mage', 6, ['wis', 'cha'], 'cha']);
  assert.deepEqual([c.pericias.escolher, c.pericias.de.sort()], [2, ['animal-handling', 'arcana', 'sleight-of-hand']]);
  assert.deepEqual([c.armas, c.ferramentas, c.equipamento], ['Daggers', 'Teapot', '(a) a teapot or (b) a kettle']);
  assert.deepEqual(c.espacos[2].slice(0, 3), [4, 2, 0]);
  assert.deepEqual(c.recursos[2], [['Steam Die', '1d6']]);
  assert.deepEqual(c.habilidades.map((h) => [h.nivel, h.nome]), [[1, 'Tea Sense'], [1, 'Spellcasting'], [1, 'Lost Leaf'], [3, 'Kettle Path']]);
  assert.equal(c.habilidades[0].texto, 'You can smell tea & magic.');
  assert.deepEqual(c.subclasses[0].habilidades.map((h) => [h.nivel, h.nome]), [[3, 'Path of Green Tea'], [3, 'Soothing Cup'], [6, 'Second Cup']]);
  assert.deepEqual(avisos, ['Confira o nível de: Lost Leaf.']);
});

test('classe em texto puro', () => {
  const texto = ['Class Features', 'As a Tea Mage you gain the following class features.', 'Hit Dice: 1d6 per level', 'Saving Throws: Wisdom, Charisma', 'Skills: Choose any three',
    'Level\tProficiency Bonus\tFeatures\tSteam Die', ...linhas.map((l) => l.slice(0, 4).join('\t')), 'Tea Sense', 'You can smell tea.', 'Kettle Path', 'You choose a path.', 'Multiclassing', 'nope'].join('\n');
  const { classe } = importar('classe', { texto });
  assert.deepEqual([classe.nome, classe.dadoVida, classe.pericias.escolher, classe.pericias.de.length], ['Tea Mage', 6, 3, 18]);
  assert.deepEqual(classe.habilidades.map((h) => [h.nivel, h.nome]), [[1, 'Tea Sense'], [3, 'Kettle Path']]);
});

test('raça com sub-raças', () => {
  const html = `<h3>Teafolk Traits</h3><table><tr><td>Small people.<br><i><b>Ability Score Increase.</b></i> Your Dexterity score increases by 2 and your Wisdom score increases by 1.<br><i><b>Age.</b></i> Old.<br>
<i><b>Size.</b></i> Your size is Small.<br><i><b>Speed.</b></i> Your base walking speed is 25 feet.</td></tr><tr style="display:none"><td><b>{{{trait}}}.</b> x</td></tr><tr><td><i><b>Steam Skin.</b></i> You resist fire.</td></tr></table>
<h4>Black Teafolk</h4><p><i><b>Ability Score Increase.</b></i> Your Strength score increases by 1.<br><b>Bitter.</b> You are bitter.</p><h3>Random Height and Weight</h3><p>x</p>`;
  const { raca, avisos } = importar('raca', { html }, 'Teafolk');
  const r = normalizarRaca(raca);
  assert.deepEqual([r.bonus.dex, r.bonus.wis, r.bonus.str, r.tamanho, r.deslocamento], [2, 1, 0, 'Small', 7.5]);
  assert.deepEqual(r.tracos, [{ nome: 'Steam Skin', texto: 'You resist fire.' }]);
  assert.deepEqual(r.subracas.map((s) => [s.nome, s.bonus.str, s.tracos[0].nome]), [['Black Teafolk', 1, 'Bitter']]);
  assert.deepEqual(avisos, []);
});

const antecedenteHtml = (pericias) => `<div class="mw-parser-output"><div id="toc"><h2>Contents</h2><ul><li>1.1 Feature: Free Tea</li></ul></div><h2>Tea Seller</h2><p>You sold tea.</p>
<p><b>Skill Proficiencies:</b> ${pericias}</p><p><b>Tool Proficiencies:</b> Teapot</p><p><b>Languages:</b> Any one</p><p><b>Equipment:</b> One of:</p><ul><li>a kettle</li><li>a cup</li></ul>
<h3>Blend</h3><table><tr><th>d6</th><th>Blend</th></tr><tr><td>1</td><td>Black</td></tr></table>
<h3>Feature: Free Tea</h3><p>Everyone gives you tea.</p><h4>Alternate Feature: Hot Water</h4><p>You find water.</p>
<h3>Suggested Characteristics</h3><p>Calm people.</p><p>&lt;vote type=1/&gt;</p><p>Back to Main Page</p><h2>Navigation menu</h2><h3>Search</h3><p>x</p></div>`;

test('antecedente em HTML', () => {
  const { antecedente, avisos } = importar('antecedente', { html: antecedenteHtml('<a>Persuasion</a> and <a>Sleight of Hand</a>') }, 'Tea Seller');
  const a = normalizarAntecedente(antecedente);
  assert.deepEqual([a.nome, a.pericias, a.periciasLivre], ['Tea Seller', ['persuasion', 'sleight-of-hand'], '']);
  assert.deepEqual([a.ferramentas, a.idiomas, a.equipamento], ['Teapot', 'Any one', 'One of:\na kettle\na cup']);
  assert.deepEqual(a.caracteristicas, [{ nome: 'Free Tea', texto: 'Everyone gives you tea.' }, { nome: 'Hot Water (alternativa)', texto: 'You find water.' }]);
  assert.deepEqual(a.sugestoes, [{ nome: 'Blend', texto: 'd6 | Blend\n1 | Black' }, { nome: 'Suggested Characteristics', texto: 'Calm people.' }]);
  assert.deepEqual(avisos, []);
});

test('perícias de antecedente com escolha', () => {
  const ler = (pericias) => (({ pericias: p, periciasLivre }) => [p, Boolean(periciasLivre)])(importar('antecedente', { html: antecedenteHtml(pericias) }).antecedente);
  assert.deepEqual(ler('Athletics, and Persuasion or Performance'), [['athletics'], true]);
  assert.deepEqual(ler('Arcana, History, or Religion'), [[], true]);
  assert.deepEqual(ler('Choose two from Arcana and History'), [[], true]);
});

test('antecedente em texto puro', () => {
  const texto = ['Tea Seller', 'Skill Proficiencies: Persuasion, Insight', 'Tool Proficiencies: Teapot', 'Feature: Free Tea', 'Everyone gives you tea.', 'Suggested Characteristics', 'd8\tPersonality Trait', '1\tCalm.', 'Back to Main Page', 'x'].join('\n');
  const { antecedente: a } = importar('antecedente', { texto }, 'Tea Seller');
  assert.deepEqual([a.pericias, a.ferramentas], [['insight', 'persuasion'], 'Teapot']);
  assert.deepEqual([a.caracteristicas, a.sugestoes.length], [[{ nome: 'Free Tea', texto: 'Everyone gives you tea.' }], 1]);
});

test('página sem nada útil vira rascunho com avisos, sem quebrar', () => {
  for (const tipo of ['classe', 'raca', 'antecedente']) for (const entrada of [{ html: '<p>oi' }, { texto: '' }, { html: '<table><tr><td>' }]) assert.ok(importar(tipo, entrada).avisos.length);
});
