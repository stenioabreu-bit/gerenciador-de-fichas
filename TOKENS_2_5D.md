# Tokens em pé (2.5D)

Para demonstrar: `node ferramentas/servir.mjs 5178 --sem-firebase`, abrir `http://localhost:5178/testes/mesa.html` e, no console, `import('/testes/cena-2-5d.js').then((m) => m.demonstracao())`. No seletor de mapas, escolher Clareira.

## Situação

| Parte | Situação | Onde |
|---|---|---|
| Coleções de arte, uma por campanha | Pronta | `js/colecoes.js`, `js/visual.js` |
| Figura em pé, sombras, profundidade, reflexo | Pronta | `js/figura.js`, `css/estilo.css` |
| Parado, andar, atacar, dano, morte | Pronta | `js/figura.js`, `js/golpes.js` |
| Primeiro plano, áreas escuras e iluminadas, água | Pronta | `js/camadas.js` (painel Tokens e grade) |
| Poeira e respingo a cada passo, conforme o chão | Pronta | `js/poeira.js` (conferir em `testes/poeira.html`) |
| Blocos do chão pintados na grade | Pronto | `js/blocos.js`, regras em `js/visual.js` |
| Efeitos das condições no mesmo traço | Prontos | `js/aura.js` (conferir em `testes/aura.html`) |
| GIFs padrão do chat no mesmo traço | Prontos | `ferramentas/gerar-gifs.py` |
| Editor de aparência | Pronto | `js/editor-token.js` (botão Aparência) |
| Importar .json, ZIP, pasta, imagens e PDF | Pronto; PDF não testado com arquivo real | `js/importar-arte.js` |
| Silhuetas provisórias | Prontas | `js/silhuetas.js` |
| Regras do Firestore | Escritas, sem teste no banco real | `firestore.rules` |

## Como funciona

- A casa que a peça ocupa não mudou. O campo `visual` da peça diz só como ela aparece; sem ele, vale o token antigo.
- O token é o anel no chão: azul para quem tem ficha, vermelho para criatura. Efeitos e ícones ficam no anel. A figura só muda com o que é do corpo: cair, dormir, virar pedra, sumir.
- `cena.blocos` guarda o chão pintado: uma linha de texto por fileira, uma letra por quadradinho. O bloco vale mais que a área de água, e onde não há bloco vale o chão geral do mapa.
- Poeira, efeitos e GIFs seguem o mesmo traço: contorno, sombra, cor e luz chapadas, quadro a quadro.
- Token criado em Criar token com formato "Corpo inteiro" leva o `visual` junto do tipo da imagem (`image/png;visual=…`, em `js/nuvem.js`), o que dispensa mudar as regras dos tokens. Figura recortada é reconhecida sozinha.
- `olhar` guarda para que lado a peça está virada. `c` no fim mostra as costas, quando a figura tem.
- Cada coleção fica em `colecoes/{id}` (só o mestre lê) e as imagens em `figuras/{colecao}~{figura}` (a mesa lê pelo id).
- Cor, fogo, etéreo e enxame são feitos na hora de mostrar. O arquivo do artista não é alterado.
- Os tokens antigos continuam no banco. Em Bestiário > Arte dos tokens, "Tokens antigos" volta tudo.
- Continua em DOM e CSS, sem PixiJS: com 40 figuras andando na tempestade, 1500×950, a mediana foi 16,6 ms por quadro e o percentil 95, 19,3 ms. Com a poeira, os blocos e os efeitos novos, 10 figuras com três efeitos cada deram 16,7 e 17 ms.

## Cobertura

As 428 criaturas têm desenho próprio, sem repetição: 159 da Paper Forge e 269 geradas com IA pelo mestre, que escolheu usá-las.

- A coleção atual é `bestiario-completo`, no arquivo `privado/colecao-paper-forge.json` (834 figuras, 49 MB). `substitui` lista as coleções que ela troca; ao mudar imagens, o id precisa mudar, porque o navegador guarda as figuras pelo id.
- Para refazer: `privado/tokens-do-mestre/juntar.py`, com o ZIP original ao lado.
- Criaturas grandes da Paper Forge usam a versão para impressão, com até 1000 pixels.
- A cor muda em `js/recolorir.js`, que troca o matiz principal e conserva o resto.
- `testes/revisao.html` mostra todas as criaturas como entram no mapa.
- 18 imagens do mestre vieram pequenas (menos de 260 pixels) e perdem nitidez com muito zoom; lagarto gigante, crocodilo gigante e tiranossauro vieram cortados na borda.

## Fontes pesquisadas

Nenhuma coleção gratuita cobre mais que a Paper Forge com um traço só. O que cada termo diz, por operação:

| Fonte | Grátis | Extrair, converter, reduzir | Mudar a arte | Redistribuir | Decisão |
|---|---|---|---|---|---|
| Paper Forge | Cerca de 590 figuras em PNG, feitas também para mesa virtual | Não precisa extrair | Sem termo escrito | Sem termo escrito | Coleção principal, só nesta mesa. Cor mudada só ao desenhar; base e esfumado foram recortados |
| Epic Isometric | Cerca de 60 figuras | Não precisa extrair | Sem termo escrito | Sem termo escrito | Poucas criaturas grátis. Pode virar coleção própria |
| Illustrated Bestiary (Oozejar) | 145 monstros, CC BY-SA 4.0 | Permitido | Permitido | Permitido com crédito | Melhor segunda coleção. Falta baixar o ZIP em gourdin-konbo-club.itch.io/illustrated-bestiary |
| Ækashics Librarium | 874 figuras | Permitido | Permitido para o projeto | Proibido | Estilo anime, quase nada de D&D |
| Printable Heroes | PDFs | Não diz | Proibido sem autorização | Proibido | Só se o mestre importar os PDFs dele |
| PhyloPic | Silhuetas de animais, só as CC0 | Permitido | Permitido | Permitido | Silhuetas dos animais que a Paper Forge não tem |
| Trash Mob Minis | Poucas avulsas | Não diz | Não diz | Não diz | Não usada |

Os tokens do Too Many Tokens são de IA, e os do Diamond Dice Tavern Vault parecem ser. Nenhum dos dois entra nas coleções novas.

## Falta

- Publicar o `firestore.rules` novo e importar `privado/colecao-paper-forge.json` em Bestiário > Arte dos tokens.
- Conferir no site real, no celular e com movimento reduzido.
- Algumas figuras ainda têm pedra ou grama nos pés, porque fazem parte do desenho.
- A direção em que cada arte olha foi marcada à mão só nas que aparecem de perfil. Dá para corrigir no editor.
- Mudar o mapa de famílias: `privado/paper-forge/mapa.txt` e os scripts ao lado (fora do git).
