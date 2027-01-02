# Progresso do tabletop

Para demonstrar: `node ferramentas/servir.mjs 5178 --sem-firebase` e abrir `http://localhost:5178/testes/mesa.html` (mestre e jogador lado a lado, dados fictícios).

| Parte | Situação | Arquivos |
|---|---|---|
| Arraste, mira e golpes | Pronta | `js/jogadas.js`, `js/golpes.js`, `js/acoes.js`, `js/tabletop.js` |
| Ações da ficha e manuais | Pronta | `js/acoes.js`, `js/ficha.js` (golpe e alcance por ataque) |
| Resolução automática | Pronta: CA, resistência, alcance e desfazer. Sem CA ou CD, aparece um cartão | `js/jogadas.js`, `js/acoes.js` |
| Bestiário | Pronto: 428 monstros, 262 ilustrações | `js/bestiario.js`, `js/painel-bestiario.js`; extração em `privado/` |
| Clima, luz, telhado e som | Parcial: sem água, passos nem fogueira com som | `js/ambiente.js`, `js/cenario.js`, `js/som.js` |
| Paredes, portas e visão | Parcial: sem alcance no escuro; esconde na tela, não no banco | `js/visao.js`, `js/cenario.js` |
| Eventos do mestre | Parcial: sem baú, armadilha nem alavanca | `js/roteiro.js`, `js/cenario.js` |

## Antes de publicar

1. Publicar o `firestore.rules` novo no Firebase. Sem isso, ações, eventos e bestiário não funcionam.
2. No tabletop, abrir Bestiário e enviar `privado/bestiario.json` uma vez.

## Limites conhecidos

- As regras do Firestore não foram testadas contra o banco real nem no emulador.
- Peça atrás de parede some da tela do jogador, mas ainda chega ao navegador dele. Segredo de verdade é peça oculta.
- Eventos por região só disparam com aquele mapa aberto na tela do mestre. Só o mestre abre portas.
- Recarga (5–6), ataques múltiplos, imunidade e resistência a dano dos monstros não são aplicados sozinhos.
- Os ataques só se resolvem com o tabletop aberto na tela do mestre.
- Os sons e efeitos são gerados no código; nenhum pacote do guia foi baixado. Não há dados 3D, teleporte nem faixa de retratos da iniciativa no topo.
- Movimento reduzido e toque em aparelho de verdade não foram testados.

## Medição

RX 7600, navegador do app Claude, 1094×889 (não 1080p), 20 tokens e tempestade, aproximando e afastando:

| | Mediana | Percentil 95 |
|---|---|---|
| Antes (10 s) | 16,7 ms | 17,1 ms |
| Depois, com 6 luzes e 3 ataques por segundo (25 s) | 16,7 ms | 18,2 ms |

Memória depois de sair e voltar 5 vezes: de 7 para 8 MB.
