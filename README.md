<p align="center">
  <img src="./assets/spritebreach-banner.gif" alt="SPRITEBREACH - A PvPvE Extraction Shooter" width="100%" />
</p>

<p align="center">
  <a href="https://projeto-de-algoritmos-2026.github.io/G6_Programacao_Dinamica_PA_26.2/" target="_blank">
    <img src="https://img.shields.io/badge/JOGAR%20AGORA-eab308?style=for-the-badge&logoColor=black" alt="Jogar Agora" />
  </a>
  &nbsp;&nbsp;
  <a href="https://youtu.be/CSbZnaUutyI" target="_blank">
    <img src="https://img.shields.io/badge/ASSISTIR%20APRESENTA%C3%87%C3%83O-c4302b?style=for-the-badge&logo=youtube&logoColor=white" alt="Vídeo de Apresentação" />
  </a>
</p>

# SPRITEBREACH - Grupo 6

Conteúdo da Disciplina: Programação Dinâmica<br>

## Alunos

| Matrícula | Aluno | GitHub |
| :---: | :--- | :--- |
| 24/1011027 | Eduardo Lôbo Moreira | [@EduLoboM](https://github.com/EduLoboM) |
| 24/1041302 | Hugo Freitas Silva | [@HugoFreitass](https://github.com/HugoFreitass) |

## Sobre

O **SPRITEBREACH** é um *extraction shooter* PvPvE 3D para navegador, com estética de PS1, ambientado num labirinto procedural das Backrooms. O que move o jogo é a **Programação Dinâmica**: o jogador decide o que levar na mochila sob pressão (**Knapsack 0/1**) e o jogo mostra, com a tabela de PD completa, qual seria a escolha ótima. Um segundo algoritmo, o **Weighted Interval Scheduling**, avalia a captação dos rádios (Sinais Liminais).

O documento de concepção completo está em [`ideia.md`](./ideia.md). O multiplayer precisa do servidor publicado; veja [`docs/DEPLOY.md`](./docs/DEPLOY.md).

### Como funciona

- **Mochila:** cada item tem peso inteiro $w_i$ e valor $v_i$; a capacidade é $W = 20$. Só é possível levar **um Sprite** por vez, o que adiciona um segundo estado à tabela (`dp0` sem Sprite, `dp1` com Sprite).
- **Scanner Tático (`Tab`):** junta a mochila com os itens próximos, mostra o subconjunto ótimo e troca os itens em um clique. O servidor recalcula a solução de forma autoritativa.
- **Inspector da Tabela DP:** renderiza a matriz `dp[i][w]`, explica cada célula (pegar vs. não pegar) e destaca o caminho de *backtracking*.
- **Sinais Liminais:** rádios ativos em janelas de tempo, com valores diferentes. Sinais que se sobrepõem não podem ser captados juntos, o que é um *Weighted Interval Scheduling*.
- **Relatório pós-raid:** compara o valor extraído e os sinais captados com o ótimo teórico e mostra a eficiência em %.

## Programação Dinâmica no jogo

### Knapsack 0/1

$$
dp[i][w] =
\begin{cases}
0 & \text{se } i = 0 \text{ ou } w = 0 \\
dp[i-1][w] & \text{se } w_i > w \\
\max\bigl(dp[i-1][w],\ dp[i-1][w - w_i] + v_i\bigr) & \text{caso contrário}
\end{cases}
$$

- **Tempo:** $O(n \cdot W)$ · **Espaço:** $O(n \cdot W)$ (a matriz inteira é mantida para a reconstrução e para o Inspector).
- **Implementação:** [`shared/src/algorithms/knapsack.ts`](./shared/src/algorithms/knapsack.ts) · **Testes:** [`knapsack.test.ts`](./shared/src/algorithms/knapsack.test.ts)

### Weighted Interval Scheduling

$$
M[j] = \max\bigl(M[j-1],\ v_j + M[p(j)]\bigr)
$$

em que $p(j)$ é o último intervalo compatível com $j$ (busca binária sobre os intervalos ordenados pelo fim). Tempo $O(n \log n)$.

- **Implementação:** [`shared/src/algorithms/weightedInterval.ts`](./shared/src/algorithms/weightedInterval.ts) · **Testes:** [`weightedInterval.test.ts`](./shared/src/algorithms/weightedInterval.test.ts)

### Catálogo de itens

Peso, valor e raridade de cada item (relíquias, Sprites, rádios colecionáveis) ficam em [`shared/src/items/catalog.ts`](./shared/src/items/catalog.ts) (`LOOT_CATALOG`). Os pesos são inteiros, como o Knapsack 0/1 exige.

## Instalação

Pré-requisito: **Node.js 22.12+** (o projeto usa a versão em `.nvmrc`; com `nvm`, basta rodar `nvm use`).

```bash
npm install
npm run dev
```

O `npm run dev` compila o pacote `shared/` e sobe três processos ao mesmo tempo:

| Processo | Endereço | O que faz |
| :-- | :-- | :-- |
| `SHARED` | — | `tsc --watch` do código compartilhado (algoritmos, mapa, tipos) |
| `SERVER` | `ws://localhost:2567` | Servidor Colyseus autoritativo (`GET /health` para checar) |
| `CLIENT` | <http://localhost:5173> | Cliente Vite + React + Three.js |

Abra <http://localhost:5173>, escolha um nickname e clique em **Modo Solo / Treino** para jogar contra bots e entidades.

### Outros comandos

| Comando | Descrição |
| :-- | :-- |
| `npm test` | Roda todos os testes (Vitest) de `shared/` e `server/` |
| `npm run typecheck` | Checagem de tipos dos três pacotes |
| `npm run build` | Build de produção (`shared` → `server` → `client`) |
| `npm run audit` / `npm run check` | Auditoria de performance e integridade de assets (áudio, luzes dinâmicas, GLBs) |
| `npm run dev:server` / `npm run dev:client` | Sobe só um dos lados |

Para apontar o cliente para outro servidor, defina `VITE_SERVER_URL` (ex.: `VITE_SERVER_URL=wss://meu-servidor.com npm run dev:client`).

## Uso

### Controles

| Tecla | Ação |
| :-- | :-- |
| `W A S D` / setas | Mover |
| Mouse | Mirar (clique no jogo para travar o cursor) |
| Botão esquerdo | Atirar |
| Botão direito | Mirar com precisão (ADS) |
| `Shift` | Correr |
| `Espaço` | Pular |
| `C` / `Ctrl` | Slide |
| `E` | Coletar item / ativar extração |
| `Tab` / `I` | Abrir o **Scanner Tático** (mochila + Knapsack) |
| `Q` | Ativar o primeiro Sprite da mochila |
| `L` | Ligar/desligar a lanterna |

## Arquitetura

Monorepo com *npm workspaces*:

```text
shared/   TypeScript puro, usado pelo cliente e pelo servidor
  src/algorithms/   Knapsack 0/1 (+ testes)
  src/world/        Gerador procedural por seed, colisão e raycast em grid
  src/items/        Catálogo de armas, raridades e loot
  src/types/        Constantes do jogo e contratos de rede
server/   Node.js + Colyseus (servidor autoritativo)
  src/rooms/        RaidRoom: movimento, tiros, loot, Knapsack, sinais e extração
  src/ai/           IA das entidades PvE
  src/schema/       Estado sincronizado (@colyseus/schema)
client/   Vite + React + Three.js
  src/engine/       Loop 3D, renderer PS1, construção do mapa, modelos e áudio
  src/ui/           HUD, Scanner, Inspector DP, Lobby e Relatório (React + Tailwind)
  src/store/        Estado da UI (Zustand) e cofre persistente (localStorage)
```

O servidor só envia a **seed** do mapa e o estado dinâmico. O cliente gera o mesmo labirinto localmente com `generateBackroomsMap(seed)`, que é determinístico.

## Outros

### Vídeo de Apresentação

- [https://youtu.be/CSbZnaUutyI](https://youtu.be/CSbZnaUutyI)

### Contribuindo

- Crie uma branch a partir da `main` (`feat/...`, `fix/...`, `test/...`, `chore/...`) e abra um Pull Request.
- O CI ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)) roda typecheck, testes, a auditoria de assets e o build em todo PR.
- Regras de arquitetura e invariantes de performance: [`AGENTS.md`](./AGENTS.md).
- Commits e PRs em português.

### Tecnologias e Recursos

- **Paradigma Central:** Programação Dinâmica (Knapsack 0/1 e Weighted Interval Scheduling).
- **Cliente:** Vite, React, Zustand, Tailwind e Three.js com renderizador PS1 próprio.
- **Servidor:** Node.js e Colyseus (autoritativo), com bots que usam A\*.
- **Áudio:** espacial 3D, créditos em [`client/public/audio/README.md`](./client/public/audio/README.md).

## Créditos

- **Desenvolvedores:**
  - Eduardo Lôbo Moreira (24/1011027)
  - Hugo Freitas Silva (24/1041302)
- **Disciplina:** Projeto de Algoritmos (PA 26.2), Módulo de Programação Dinâmica (Universidade de Brasília - UnB)
