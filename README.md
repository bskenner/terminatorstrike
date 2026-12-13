# Terminator Strike — Operação Linha de Trincheira

Jogo de tiro em primeira pessoa (FPS) 3D para navegador, com modo solo e cooperativo,
inspirado na
jogabilidade clássica dos FPS táticos dos anos 2000 (como Counter-Strike 1.6), mas com
**cenário, nomes, modelos, sons e identidade visual 100% originais**. Nenhum mapa,
personagem, marca, arquivo ou recurso do Counter-Strike foi usado.

Você defende uma linha de trincheiras contra **10 ondas** de robôs terrestres, drones,
cães-robôs e sentinelas móveis. A cada onda os inimigos ficam mais numerosos, resistentes
e precisos.

- Feito com **Three.js** + **Vite** (JavaScript puro).
- Todos os modelos 3D são formas simples montadas por código.
- Todas as texturas são desenhadas por código (canvas) e todos os sons são sintetizados
  em tempo real com WebAudio. **Não há arquivos de imagem ou áudio externos.**
- Não exige servidor pago, banco de dados ou chave secreta. O modo cooperativo usa
  PeerJS para sinalização pública e conexão direta WebRTC entre os jogadores.

## Como jogar

| Ação | Controle |
| --- | --- |
| Mover | `W` `A` `S` `D` (ou setas) |
| Correr | `Shift` (andando para frente) |
| Agachar | Segure `Ctrl` esquerdo/direito ou `C` |
| Pular | `Espaço` |
| Mirar / olhar | Mouse |
| Atirar | Botão esquerdo |
| Mira precisa (zoom) | Botão direito (segurar) |
| Recarregar | `R` |
| Trocar de arma | `1` a `7` ou roda do mouse |
| Ajustar zoom da luneta (com a luneta ativa) | Roda do mouse, de 2× a 6× |
| Segurar a respiração na luneta | `Shift` (por alguns segundos) |
| Golpe rápido com qualquer arma | `V` (golpe em arco; volta à arma anterior) |
| Pausar | `Esc` (ou `P`) |

Clique em **Um jogador** na tela inicial para iniciar uma partida solo. O jogo tenta ativar tela cheia, bloquear atalhos
do navegador e capturar o mouse. Para soltar o mouse, aperte `Esc` (o jogo pausa).
Se `Ctrl` fechar a aba no seu navegador, use `C` para agachar.

### Cooperativo online

1. Digite um apelido e clique em **Criar sala**. O admin recebe um código de seis
   caracteres e um link de convite que pode compartilhar.
2. Os outros jogadores digitam o apelido e o código, depois clicam em **Entrar na sala**.
   O link `?sala=ABC123` preenche o código automaticamente.
3. Cada pessoa marca **Pronto** no lobby. O admin pode remover jogadores e libera a
   partida em **Liberar partida** quando todos estiverem prontos.
4. A sala aceita até quatro jogadores, contando o admin. O admin simula inimigos,
   ondas, dano e pontuação; os demais recebem o estado da partida em atualizações
   frequentes e veem os colegas no cenário.

O jogo usa o servidor público padrão do PeerJS para descobrir os pares e o STUN público
`stun:stun.l.google.com:19302` para tentar abrir a conexão direta. Não há servidor de
jogo pago nem segredo para configurar. A conexão de jogo é entre os navegadores e
**algumas redes, firewalls ou configurações de NAT podem bloqueá-la**. O admin precisa
manter a página aberta durante a partida; se ele sair, a sala termina. Não há servidor
TURN de retransmissão.

**Recomendado para computador com teclado e mouse.** No celular o jogo abre, mas
ainda não tem controles de toque (a tela inicial avisa isso).

### Armas

| # | Arma | Tipo | Dano | Cadência | Carregador | Recarga |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Pistola P9 Falcão | semiautomática, precisa | 28 | 330/min | 12 | 1,35 s |
| 2 | Shotgun Trovão-12 | 9 projéteis por tiro, curta distância | 9 × 13 | 68/min | 6 | 2,8 s |
| 3 | Metralhadora Vespa | automática, muito rápida | 14 | 820/min | 45 | 2,1 s |
| 4 | Rifle Lobo-47 (estilo AK) | automático, dano e recuo moderados | 34 | 600/min | 30 | 2,5 s |
| 5 | Katana de campo | corpo a corpo, alcance de 2,5 m | 130 | 100/min | — | — |
| 6 | Rifle sniper Vulcano | ferrolho, luneta ajustável, atravessa 1 inimigo | 125 | 52/min | 5 | 3,1 s |
| 7 | Lança-chamas Brasa | jato contínuo, alcance de 8 m, dano e queimadura em cone | contínuo | contínua | 180 unidades | 3,4 s |

Cada arma também tem dispersão, recuo e perda de dano por distância diferentes.
Atirar parado, atrás de cobertura e mirando com o botão direito deixa os tiros mais
certeiros. A luneta do sniper dá zoom suave; sem ela, o sniper é impreciso. Segure `Shift`
enquanto mira para firmar a luneta por alguns segundos. O lança-chamas consome combustível,
superaquece se usado continuamente e causa dano de queimadura por alguns instantes.
Agachar reduz a dispersão e permite se esconder atrás
de sacos de areia baixos. Tiros na cabeça dos robôs causam dano dobrado.
A katana não usa munição; clique esquerdo para atacar com ela. `V` faz um golpe
rápido com qualquer arma e retorna à arma selecionada.

### Inimigos

- **Robôs de combate**: avançam pelas trincheiras procurando você, atiram rajadas de
  energia quando têm linha de visão e atacam corpo a corpo de perto.
- **Drones**: voam em altura limitada, circulam ao seu redor e disparam de cima.
- **Cães-robôs**: surgem em matilhas a partir da onda 2. Correm pelas trincheiras, saltam
  para morder o jogador mais próximo e têm pouca vida; passos mecânicos e rosnados são
  sintetizados em tempo real.
- **Sentinelas móveis**: aparecem a partir da onda 4. A torre blindada avança devagar,
  para para mirar com laser, aquece e dispara uma rajada antes de resfriar. Use a pausa
  para se esconder; tiros na parte traseira causam dano extra. Ao serem destruídas,
  explodem.
- O lança-chamas também incendeia os inimigos: o dano continua por alguns segundos e
  faíscas indicam o efeito. A sniper pode atravessar um inimigo e acertar outro atrás.
- Os novos inimigos usam modelos low-poly originais montados por código. Todas as armas e
  a katana causam dano neles. Cães e sentinelas ficam mais resistentes e numerosos nas
  ondas seguintes.
- Todos mostram barra de vida e piscam ao serem atingidos. Quando destruídos, soltam
  faíscas e são **desativados** (sem violência gráfica).
- Inimigos às vezes deixam **caixas verdes (vida +30)** e **caixas amarelas (munição)**.
- Ao concluir uma onda: bônus de pontos, munição reserva reabastecida e +25 de vida.

### Pontuação

Robô: 100 · Drone: 150 · Cão-robô: 225 · Sentinela móvel: 400 · Tiro na cabeça: +50 ·
Onda concluída: 250 × número da onda.
O recorde fica salvo no navegador (localStorage).

## Executar no Replit (plano gratuito)

1. No Replit, importe este repositório do GitHub (ou abra o Repl já sincronizado).
2. Clique em **Run**. O botão executa `npm install && npm run dev`.
3. O jogo abre na aba **Webview** (porta 5000). Para jogar com o mouse capturado,
   abra a prévia em uma **nova aba** (ícone de “abrir em nova aba”), porque a captura
   do mouse pode não funcionar dentro do painel embutido.

O arquivo `.replit` já está configurado (Node.js 20, porta 5000 → 80 e publicação
estática com `npm run build`, pasta `dist`). O `vite.config.js` escuta em `0.0.0.0`
e aceita os domínios de prévia do Replit.

## Clonar e executar no seu computador

Pré-requisito: [Node.js](https://nodejs.org) 18 ou mais novo.

```bash
git clone https://github.com/bskenner/terminatorstrike.git
cd terminatorstrike
npm install
npm run dev
```

Abra `http://localhost:5000` no navegador.

Outros comandos:

- `npm run build` gera a versão final na pasta `dist/` (arquivos estáticos que podem
  ser hospedados em qualquer servidor de páginas estáticas). O modo cooperativo ainda
  depende do serviço público de sinalização do PeerJS.
- `npm run preview` serve a pasta `dist/` em `http://localhost:5000`.

## Estrutura do projeto

```
index.html            telas (inicial, pausa, derrota, vitória) e HUD
src/main.js           ponto de entrada
src/style.css         visual da interface (estética militar futurista)
src/game/Game.js      laço principal, estados, pontuação, renderização
src/game/World.js     mapa de trincheiras, colisões, raycast e navegação dos robôs
src/game/Player.js    movimento em primeira pessoa, pulo, colisão, câmera
src/game/Weapons.js   as 7 armas, combate corpo a corpo, disparo, mira e recarga
src/game/Enemies.js   robôs, drones, cães-robôs, sentinelas, projéteis e itens
src/game/Waves.js     ondas progressivas e condição de vitória
src/game/Effects.js   faíscas, poeira, fumaça, rastros e clarões
src/game/Audio.js     sons sintetizados com WebAudio
src/game/UI.js        HUD, radar, mensagens e estatísticas
src/game/Input.js     teclado, mouse e captura do ponteiro
src/game/textures.js  texturas geradas por código
src/game/Network.js   salas P2P, lobby e sincronização cooperativa
src/game/NetworkAvatar.js soldados remotos e identificação visual
```

## Limitações conhecidas

- Pensado para computador; não há controles de toque para celular.
- A captura do mouse pode falhar dentro do painel de prévia do Replit; abra o jogo em
  uma aba própria. Se o navegador recusar a captura ao voltar da pausa, aparece o aviso
  “Clique na tela para capturar o mouse” e a ação fica congelada até você clicar.
- Não há granadas nem salvamento da partida no meio de uma onda.
- O cooperativo precisa de internet para a sinalização PeerJS; algumas redes podem
  impedir a conexão direta e não há retransmissão TURN.
- Os gráficos são propositalmente simples (formas geométricas) para rodar leve no
  navegador. Em computadores sem placa de vídeo o desempenho pode cair.
- Publicar o jogo como site no Replit (Deploy) pode exigir um plano pago, dependendo das
  regras atuais do Replit. Rodar pelo botão **Run** funciona no plano gratuito.
