# Documento de Ideia & Arquitetura — Projeto de Algoritmos (PA 26.2 — G6)

> **Resumo em uma frase:** Um **PvPvE Horror Extraction Shooter 3D na Web** com estética **PS1**, tiroteio ágil em 3ª pessoa inspirado em **Fortnite Zero Build**, ambientado em um **labirinto procedural multi-nível das Backrooms**, onde **Sprites (espíritos-travesseiro fofos)** são o tesouro vivo e recurso tático central — movido por **Programação Dinâmica (Knapsack 0/1)**.

---

## 1. Sugestões de Nome

1. **NO-CLIP ZERO** — Referência direta ao *no-clip* das Backrooms + *Zero Build* do Fortnite; curto, marcante e com cara de jogo indie de PS1.
2. **SPRITEBREACH** — Destaca os Sprites (o tesouro vivo da extração) e a sensação de incursão/fuga das Backrooms.
3. **LIMINAL DROP** — Mistura terror *liminal* (Backrooms) com o vocabulário de *extraction/drop* e *loot* de tiro.

---

## 2. Conceito Central & Contraste Estético

O jogo aposta em um contraste forte entre **fofura tática** e **terror liminal retrô**:

* **Estética PS1 (Low-Poly & Retro Horror):**
  * Modelos low-poly (~200–800 triângulos), texturas pixeladas de baixa resolução (`64×64` / `128×128` com `NearestFilter` sem suavização), *vertex snapping* sutil, *dithering* de cores e névoa densa (`FogExp2`).
  * Opcional no menu de vídeo: resolução interna retro (ex.: 480p escalonada com `image-rendering: pixelated`) e granulação leve estilo VHS/fita encontrada.
  * Além do charme de terror clássico, essa estética garante **60+ FPS até em notebooks simples** e acelera muito a criação de assets com IA.
* **Sensação Fortnite Zero Build (3ª Pessoa Over-the-Shoulder):**
  * Câmera em **3ª pessoa sobre o ombro**, permitindo ver seu personagem, a arma com brilho de raridade e o **Sprite fofo carregado nas costas/mão** em meio aos corredores sombrios.
  * **Overshield regenerável** (50 pts que recarrega após alguns segundos sem sofrer dano) + HP base (100).
  * **Mobilidade responsiva:** barra de *sprint* + *slide/dash* curto para escapar de emboscadas e entidades.
* **Terror das Backrooms + Tensão PvPvE:**
  * Zumbido contínuo de lâmpadas fluorescentes piscando, áudio espacial de passos, entidades patrulhando na escuridão e a incerteza se o som no corredor ao lado é um monstro ou outro jogador carregando um Sprite raro.

---

## 3. Os Sprites (Espíritos-Travesseiro): Loot Vivo + Dilema Tático

Inspirados nos Sprites fofos em formato de travesseiro das seasons recentes do Fortnite, eles são o **coração do risco-recompensa e do algoritmo da Mochila (Knapsack 0/1)**:

* **Loot Vivo (Tensão PvPvE):**
  * Encontrados escondidos ou vagando pelas salas das Backrooms.
  * Cada Sprite possui **peso ($w_i$)** e **alto valor de extração ($v_i$)** na mochila.
  * Enquanto você carrega Sprites, eles emitem um **brilho suave e sons fofos periódicos** — quanto mais Sprites você acumula na mochila, mais valioso você fica e mais fácil é outros jogadores e entidades rastrearem você.
* **Dilema Tático (Gastar vs. Extrair):**
  * Em vez de serem apenas itens passivos, Sprites podem ser **ativados em emergência** (consumindo o Sprite da mochila):
    * **Sprite de Água (Azul):** Restaura HP + regenera Escudo instantaneamente.
    * **Sprite de Ar (Branco/Ciano):** Concede impulso/dash aéreo longo estilo Zero Build para fugir de perseguições.
    * **Sprite de Luz (Amarelo):** Emite um clarão que afasta/atordoa entidades das Backrooms (especialmente eficaz contra monstros do escuro) e ilumina o setor.
    * **Sprite Liminal / Dourado (Mítico):** Peso alto e valor extremo de extração (não consumível ou buff raro) — o grande prêmio da raid.
  * **O dilema:** *Usar o Sprite agora para sobreviver a um tiroteio/entidade ou segurá-lo vivo até a extração para bater o valor máximo no Knapsack?*

---

## 4. Mapa Procedural Multi-Nível das Backrooms

Cada partida gera um **labirinto modular por `seed`** (o servidor envia apenas a `seed` e o estado dinâmico, mantendo o tráfego de rede mínimo). O mapa conecta diferentes níveis das Backrooms em anéis/setores de **risco crescente**:

| Zona / Nível | Estética PS1 | Nível de Risco & Loot | Entidades PvE Típicas |
| :--- | :--- | :--- | :--- |
| **Level 0 — The Lobby** *(Bordas / Spawn)* | Papel de parede amarelo manchado, carpete úmido, fluorescentes piscando | **Baixo** — Armas Comuns/Incomuns, suprimentos e Sprites básicos | **Howler / Bacteria:** patrulha corredores e corre ao ouvir tiros |
| **Level 1 / 2 — Pipe Dreams** *(Anel Intermediário)* | Concreto escuro, tubulações industriais, poças e corredores estreitos | **Médio** — Armas Raras/Épicas, Sprites elementais e relíquias | **Hound:** rápido em emboscadas curtas; **Skin-Stealer:** imita silhueta de jogador à distância |
| **Level 37 (Poolrooms) & Setor Apagão** *(Centro)* | Azulejos claros com água reflexiva ou salas em breu total com luzes vermelhas | **Alto** — Armas Épicas/Douradas, relíquias raras e **Sprites Míticos** | **Smiler:** olhos brilhantes no escuro, altamente letal, recua com luz / Sprite de Luz |

* **Escala da Sala:** **2 a 8 jogadores** por partida PvPvE, com suporte a **entrar solo contra entidades/bots** para facilitar testes locais e a demonstração para o professor.

---

## 5. Loop da Partida, Combate & Extração

### 5.1. Arsenal Zero Build (Enxuto e Claro)
4 armas bem distintas, cada uma em 5 raridades (**Cinza → Verde → Azul → Roxo → Dourado**) escalando dano e precisão:
1. **Pistola Tática** (arma inicial leve)
2. **SMG** (alta cadência para corredores apertados)
3. **Shotgun** (alto impacto de perto em esquinas das Backrooms)
4. **Rifle de Assalto** (versátil em corredores longos e Poolrooms)

### 5.2. Fluxo de uma Raid (~5 a 8 minutos)
1. **Entrada Instantânea:** O jogador digita apenas um **nickname** (sem cadastro/login obrigatório), escolhe entrar na sala pública ou solo/treino e cai em um ponto de spawn no **Level 0**.
2. **Exploração & Saque:** Coleta armas, munição, relíquias das Backrooms e **Sprites** enquanto evita ou enfrenta monstros e outros jogadores.
3. **Tempestade / Apagão Liminal:** Progressivamente, as luzes das bordas do mapa se apagam e uma névoa escura/estática (inspirada na Storm do Fortnite) fecha em direção às áreas centrais, empurrando os sobreviventes para os pontos de extração.
4. **Combate PvPvE & Saque de Corpos:** Jogadores eliminados derrubam todo o conteúdo de sua mochila no chão, criando janelas tensas de saque rápido com o **Scanner Tático (Knapsack 0/1)**.
5. **Extração Barulhenta:** Para sair com o loot, o jogador ativa uma **Porta/Elevador de Extração (Fenda de No-Clip)**, iniciando uma **contagem regressiva de 10–15 segundos** com sirene/luzes piscando que atrai entidades próximas e avisa outros jogadores.
6. **Relatório Pós-Extração & Stash:** Quem extrai vivo guarda os Sprites e créditos no seu **Stash/Cofre persistente leve** (e entra no ranking da sessão) e visualiza o comparativo de eficiência do Knapsack.

---

## 6. Integração com Programação Dinâmica (Foco MVP: Knapsack 0/1)

A Programação Dinâmica não fica escondida nos bastidores: ela é uma **ferramenta tática real do jogador** e uma **vitrine didática para a avaliação acadêmica**.

### 6.1. Modelagem Matemática
* Cada item coletável $i \in \{1, \dots, n\}$ (Sprites, relíquias liminais, kits médicos, módulos de escudo, baterias) possui:
  * **Peso inteiro:** $w_i \in \mathbb{Z}^+$ (espaço/carga na mochila)
  * **Valor de extração:** $v_i \in \mathbb{Z}^+$ (créditos/pontos de extração)
* A mochila possui capacidade máxima inteira $W$ (ex.: $W = 20$ unidades de carga).
* **Recorrência (Knapsack 0/1):**
  $$dp[i][w] = \begin{cases} 0 & \text{se } i = 0 \text{ ou } w = 0 \\ dp[i-1][w] & \text{se } w_i > w \\ \max\bigl(dp[i-1][w],\; dp[i-1][w - w_i] + v_i\bigr) & \text{se } w_i \le w \end{cases}$$
* **Complexidade:** Tempo $O(n \cdot W)$ e Espaço $O(n \cdot W)$ (mantendo a matriz completa para reconstrução via *backtracking* e exibição no Inspector DP).

### 6.2. Onde o Knapsack 0/1 Aparece no Jogo
1. **Scanner Tático em Tempo Real (Durante a Raid):**
   * Ao abrir um baú, encontrar vários Sprites ou saquear o corpo de um jogador abatido, o inventário mostra o conjunto unificado `Mochila Atual ∪ Itens no Chão`.
   * Em **1 clique** (ou tecla de atalho, ex.: `F` / botão **"Otimizar Mochila (PD)"**), o algoritmo executa Knapsack 0/1, destaca em verde/dourado o subconjunto ótimo e troca automaticamente os itens em segundos sob pressão PvPvE.
2. **Relatório Pós-Extração:**
   * Ao extrair (ou morrer), o jogo calcula o **ótimo teórico** considerando todos os itens que o jogador interagiu/descobriu durante a raid e mostra sua taxa de eficiência:
     * *Valor Extraído* vs. *Máximo Teórico da PD* (ex.: `88% de eficiência`).
3. **Inspector da Tabela DP (Foco na Apresentação Acadêmica):**
   * Um painel limpo e acessível (no Relatório Pós-Extração e via botão no Scanner) que exibe:
     * A lista de itens analisados $(w_i, v_i)$ e a capacidade $W$;
     * A **matriz `dp[i][w]` renderizada de forma visual** com destaque para a célula ótima $dp[n][W]$;
     * O caminho de **reconstrução (backtracking)** destacando exatamente quais itens foram selecionados e quais foram descartados.

### 6.3. Expansões Futuras de PD (Pós-MVP, Opcional)
Após o MVP com Knapsack 0/1 estar redondo e divertido, a arquitetura permite adicionar facilmente um segundo algoritmo:
* **Weighted Interval Scheduling:** Radar tático de *supply drops* e janelas de extração com horários fixos $[s_i, f_i]$, calculando a rota ótima sem conflito de tempo.
* **Alinhamento de Sequência:** Minigame de decodificação de sinais das Backrooms para destrancar cofres míticos ou acelerar o elevador de extração.

---

## 7. Stack Técnica & Arquitetura (AI-First + Alta Performance)

Escolhida especificamente para **máxima produtividade com ferramentas de IA** (código e modelagem 3D) e **alta performance em tempo real no navegador**:

```text
G6_Programacao_Dinamica_PA_26.2/
├── shared/                  # Código TypeScript compartilhado (Cliente + Servidor)
│   ├── algorithms/
│   │   └── knapsack.ts      # Knapsack 0/1 puro + matriz DP + backtracking (testável isoladamente)
│   ├── world/
│   │   └── backroomsGen.ts  # Gerador procedural determinístico por seed (grid multi-nível)
│   ├── items/
│   │   └── catalog.ts       # Catálogo de Sprites, armas, raridades, pesos e valores
│   └── types/               # Contratos de rede, constantes de física e enums
├── client/                  # Vite + TypeScript
│   ├── src/engine/          # Three.js PURO (loop 60fps, câmera 3ª pessoa, shader PS1, InstancedMesh, áudio 3D)
│   ├── src/network/         # Cliente Colyseus (interpolação de jogadores/entidades, predição local)
│   └── src/ui/              # React + Tailwind APENAS para HUD, Mochila, Scanner Tático e Inspector DP
└── server/                  # Node.js / Bun + Colyseus
    ├── src/rooms/           # RaidRoom autoritativa (tiros, dano, overshield, IA das entidades, loot, extração)
    └── src/schema/          # @colyseus/schema (sincronização binária delta de baixíssima latência)
```

### Por que essa stack?
* **Three.js puro no loop 3D + React/Tailwind só no HUD:** Garante performance máxima no WebGL sem re-renders do React atrapalhando o FPS, mantendo uma UI super polida para o inventário, Scanner Tático e a **Tabela do Inspector DP**.
* **Colyseus (TypeScript):** Resolve salas multiplayer, matchmaking, desconexões e compressão binária de estado prontos de fábrica — excelente para IA escrever e manter com tipos compartilhados em `shared/`.
* **Pipeline de Assets Híbrido AI-First (Estética PS1):**
  * **Cenário 100% procedural em Three.js:** Paredes, pisos, tetos, luminárias e pilares das Backrooms via `InstancedMesh` + texturas pixeladas PS1 geradas por código (`CanvasTexture` + `NearestFilter`).
  * **Modelos 3D (`.glb` low-poly):** Personagem, **Sprites-travesseiro**, armas e entidades das Backrooms gerados via IA (Meshy / Tripo / scripts Python no Blender) com **fallback procedural em Three.js** desde o dia 1 para o desenvolvimento nunca travar esperando arte.
  * **Áudio Web Audio API / efeitos leves:** Zumbido fluorescente 60Hz procedural, passos, tiros, som fofo dos Sprites e rugidos espaciais.
* **Persistência Leve & Deploy Gratuito:**
  * **Cliente:** Deploy estático gratuito na **Vercel** (ou Netlify).
  * **Servidor Colyseus:** Deploy gratuito/baixo custo no **Render** ou **Fly.io**.
  * **Stash/Cofre:** Salvo localmente (`localStorage`) + ranking de sessão/memória (ou SQLite leve no servidor) sem exigir criação de conta.

---

## 8. Roadmap Sugerido (Fases Incrementais)

1. **Fase 1 — Fundação & Algoritmo (MVP Técnico):**
   * Estrutura do monorepo (`shared/`, `client/`, `server/`).
   * Implementação completa e testada do **Knapsack 0/1** (`knapsack.ts`) com matriz DP e backtracking.
   * Gerador procedural por `seed` das Backrooms (Level 0 + Level 1/2 + Poolrooms) renderizado em Three.js com estética PS1.
2. **Fase 2 — Movimento Zero Build & Combate Base:**
   * Personagem em 3ª pessoa over-the-shoulder, sprint + slide/dash, overshield regenerável, 4 armas com raridades e colisão no labirinto.
   * Sincronização multiplayer PvPvE via Colyseus (movimento, tiros, vida/escudo e respawn/morte com drop de loot).
3. **Fase 3 — Sprites, Mochila Knapsack & Inspector DP:**
   * Spawn de **Sprites-travesseiro** (Água, Ar, Luz, Liminal) com brilho/som e habilidades de emergência.
   * Inventário + **Scanner Tático em 1 clique** rodando Knapsack 0/1 + **Relatório Pós-Extração** + **Inspector da Tabela DP**.
4. **Fase 4 — Terror PvE, Extração & Polimento PS1:**
   * IA das entidades por nível (*Howler*, *Hound*, *Smiler* reagindo à luz).
   * Portas/Elevadores de Extração com contagem regressiva barulhenta + Apagão/Tempestade fechando o mapa.
   * Modo solo/bots para testes rápidos, Stash persistente por nickname, áudio espacial e shader PS1 final.
5. **Fase 5 — Deploy & (Opcional) Segundo Algoritmo de PD:**
   * Deploy online (Vercel + Render/Fly.io) e testes com a turma.
   * *Se houver tempo:* adicionar Weighted Interval Scheduling nos eventos/extrações ou Alinhamento de Sequência nos cofres.
