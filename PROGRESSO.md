# Progresso do tabletop

Para demonstrar: `node ferramentas/servir.mjs 5178 --sem-firebase` e abrir `http://localhost:5178/testes/mesa.html` (mestre e jogador lado a lado, dados fictícios).

| Parte | Situação | Arquivos |
|---|---|---|
| Arraste, mira e golpes | Pronta | `js/jogadas.js`, `js/golpes.js`, `js/acoes.js`, `js/tabletop.js` |
| Ações da ficha e manuais | Pronta | `js/acoes.js`, `js/ficha.js` (golpe e alcance por ataque) |
| Resolução automática | Pronta: CA, resistência, alcance e desfazer. Sem CA ou CD, aparece um cartão | `js/jogadas.js`, `js/acoes.js` |
| Tokens em pé (2.5D) | Prontos; ver `TOKENS_2_5D.md` | `js/figura.js`, `js/visual.js`, `js/colecoes.js`, `js/camadas.js`, `js/editor-token.js` |
| Bestiário | Pronto: 428 monstros com figura recortada | `js/bestiario.js`, `js/painel-bestiario.js`; extração em `privado/` |
| Clima e luz da hora | Prontos; o som foi retirado a pedido | `js/ambiente.js` |
| Paredes, visão e eventos | Retirados a pedido | — |

## Antes de publicar

1. Publicar o `firestore.rules` novo no Firebase. Sem isso, ações e bestiário não funcionam.
2. No tabletop, abrir Bestiário e enviar `privado/bestiario.json` uma vez.

## Limites conhecidos

- As regras do Firestore não foram testadas contra o banco real nem no emulador.
- Recarga (5–6), ataques múltiplos, imunidade e resistência a dano dos monstros não são aplicados sozinhos.
- Os ataques só se resolvem com o tabletop aberto na tela do mestre.
- Os efeitos são gerados no código; nenhum pacote do guia foi baixado. Não há dados 3D, teleporte nem faixa de retratos da iniciativa no topo.
- Movimento reduzido e toque em aparelho de verdade não foram testados.

## Medição

RX 7600, navegador do app Claude, 1094×889 (não 1080p), 20 tokens e tempestade, aproximando e afastando:

| | Mediana | Percentil 95 |
|---|---|---|
| Antes (10 s) | 16,7 ms | 17,1 ms |
| Depois, com 6 luzes e 3 ataques por segundo (25 s) | 16,7 ms | 18,2 ms |

Memória depois de sair e voltar 5 vezes: de 7 para 8 MB.
