## 1. Regras e Adaptação Temática: "Segue o Bando" (até 12 jogadores)

No *Segue o Fluxo* original, o objetivo não é dar a "resposta certa", mas adivinhar o que a **maioria da mesa** vai escrever; quem pensa igual ao grupo fica salvo, quem foge da maioria acumula fichas de peixe (1 ficha se empatou com outra minoria, 2 fichas se deu uma resposta única) e vence quem terminar a partida com **menos fichas**. No jogo físico, a caixa base vai de 4 a 8 jogadores (50 fichas) e chega a 12 jogadores com o kit extra (74 fichas).

Na adaptação online com tema de **pássaros**, você substitui o "cardume" pelo **Bando Central (o Ninho/Céu)** e cada penalidade faz um ou dois pássaros decolarem do centro e pousarem no card do jogador que voou contra o vento.

### Regras exatas para o seu código

| Situação na Rodada | Regra | Pássaros recebidos |
| --- | --- | --- |
| **Seguiu o Bando (Maioria)** | Sua resposta pertence ao maior grupo de respostas iguais da sala. | **0 pássaros** (salvo) |
| **Fugiu do Bando (Minoria)** | Sua resposta é diferente da maioria, mas pelo menos 1 outra pessoa respondeu igual a você. | **+1 pássaro** voa até você |
| **Pássaro Solitário (Única)** | Ninguém mais na sala deu a mesma resposta que você. | **+2 pássaros** voam até você |
| **Empate na Maioria** | Dois ou mais grupos empatam no topo com o maior número de pessoas (ex.: 4 vs 4). | **0 pássaros** para todos os empatados no topo |
| **Caos Total (Todos únicos)** | Todos os jogadores deram respostas diferentes (nenhum par formado). | **+1 pássaro** para todos (regra de alívio para não drenar o estoque rápido) |
| **Tempo Esgotado (Não respondeu)** | O cronômetro zerou e o jogador deixou em branco. | **+2 pássaros** (penalidade máxima) |

### Condição de vitória e modos de partida (3 a 12 jogadores)

* **Modo Clássico (Estoque do Bando):** começa com um bando central proporcional ao número de jogadores — fórmula equilibrada: `Math.max(30, numJogadores * 6)` pássaros (ex.: 72 pássaros para 12 jogadores). Quando o bando central zera ao final de uma rodada, a partida termina e vence quem tiver **menos pássaros**.
* **Modo Rápido (Rodadas Fixas):** 8, 10 ou 15 rodadas configuráveis no lobby. Ideal para grupos no Discord/WhatsApp.
* **Desempate:** se dois jogadores empatarem com o menor número de pássaros no final, o jogo dispara uma **Rodada Morte Súbita** (ou dá a vitória a quem teve mais rodadas seguidas no fluxo).

---

## 2. Arquitetura Online e Hospedagem Mais Barata (R$ 0/mês)

Para salas de até 12 pessoas com sincronização em tempo real, você não precisa pagar servidor. As três arquiteturas abaixo rodam no **plano gratuito** e suportam dezenas de salas simultâneas:

| Stack | Custo Mensal | Vantagens | Pontos de Atenção | Facilidade p/ Vibecoding |
| --- | --- | --- | --- | --- |
| **Vite (React) + Vercel + Supabase** *(Recomendada)* | **R$ 0** | Banco Postgres real + Realtime (Broadcast, Presence e DB Changes) + ótima reconexão ao dar F5. | Plano grátis pausa o banco após **7 dias sem uso** (fácil de contornar com um ping semanal no GitHub Actions). Limite de 200 conexões simultâneas. | **Altíssima** (LLMs dominam React + Supabase). |
| **Vite (React) + Vercel + Firebase RTDB** | **R$ 0** | Não pausa por inatividade; latência mínima em tempo real; super simples para estado de sala em JSON. | Limite de 100 conexões simultâneas no plano Spark; regras de segurança JSON mais chatas de manter. | **Alta**. |
| **Cloudflare Pages + PartyKit / Durable Objects** | **R$ 0** | WebSocket puro em memória por sala (arquitetura perfeita para multiplayer); zero cold start. | Estado some se a sala reiniciar; exige código separado de servidor WebSocket e menos exemplos prontos para IA. | **Média**. |

### Veredito técnico

Vá de **React + Vite + TypeScript + Tailwind CSS + Framer Motion** hospedado na **Vercel**, com backend 100% no **Supabase (Postgres + Realtime + Edge Function/RPC)**.

* **Por que Vite em vez de Next.js?** Um party game é uma SPA altamente interativa que não precisa de SSR/SEO em cada rodada. Vite é muito mais rápido de compilar, mais leve para a IA iterar sem errar `"use client"` / Server Components, e gera build estático grátis na Vercel.
* **Sem login obrigatório:** use **Autenticação Anônima** ou apenas um `player_token` (UUID) salvo no `localStorage`. O jogador clica no link da sala, digita o apelido, escolhe um avatar de pássaro e já está jogando em 3 segundos.

---

## 3. Engenharia do Jogo: Onde a Maioria Erra (e Como Resolver)

### A. O "Pulo do Gato": Agrupamento Inteligente + Mesa de Julgamento

O maior erro ao transformar *Segue o Fluxo* em jogo online é comparar strings com `===`. Se um escreve `"Calabresa"`, outro `"Pizza de calabresa"` e outro `"calabreza"`, o sistema daria 2 pássaros para os três — e mataria a diversão.

Resolva isso com **engenharia em 2 camadas**:

1. **Pré-agrupamento automático (Normalização + Similaridade):** assim que todos respondem, uma função pura normaliza os textos (minúsculas, remove acentos via `.normalize("NFD")`, remove pontuação e artigos comuns como `"o"`, `"a"`, `"um"`, `"uma"`, `"de"`) e agrupa respostas com distância de Levenshtein $\le 2$ (para palavras com mais de 5 letras).
2. **Fase de Revisão Rápida (Mesa de Julgamento):** antes de calcular os pássaros, a tela exibe os grupos formados como "Galhos". O **Host** (ou qualquer jogador, se o modo colaborativo estiver ativo) pode clicar em duas respostas equivalentes para **Fundir Grupo** (ex.: juntar `"Mussarela"` com `"Queijo"`) ou **Separar**. Quando o Host aperta **"Confirmar e Soltar os Pássaros!"**, a pontuação é travada e a animação dispara para todos simultaneamente.

### B. Máquina de Estados da Sala (FSM)

Trabalhar com uma máquina de estados rígida na coluna `rooms.status` impede bugs de dessincronização entre os 12 celulares:

1. `LOBBY`: jogadores entram via código de 4 letras (ex.: `BANDO-K7X2`) ou link direto; Host define número de rodadas/pássaros e tempo por resposta (30s / 45s / 60s).
2. `ANSWERING`: a pergunta aparece; cronômetro roda; jogadores digitam na sua "lousinha" e travam a resposta. Os demais veem apenas um indicador visual de *"Pronto ✓"* no avatar de quem já respondeu (sem vazar o texto). Avança automaticamente quando todos respondem ou o tempo zera.
3. `GROUPING`: todas as respostas são reveladas com efeito de virar carta, já pré-agrupadas. O Host tem controle para fundir sinônimos/erros de digitação e confirmar.
4. `BIRDS_FLYING`: cálculo feito no banco/servidor; animação sincronizada de **pássaros decolando do Ninho Central até os cards dos perdedores** (+1 ou +2 pássaros). Mostra o placar parcial.
5. `FINISHED`: pódio invertido (quem tem menos pássaros no topo), entrega de medalhas divertidas e botão **"Jogar Novamente"** (mantendo os mesmos 12 jogadores na sala).

### C. Modelagem de Dados (SQL para colar no Supabase)

Basta 4 tabelas enxutas com Realtime ativado:

```sql
-- 1. Salas
create table rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null, -- ex: 'X9K2'
  host_token text not null,
  status text not null default 'LOBBY', -- LOBBY | ANSWERING | GROUPING | BIRDS_FLYING | FINISHED
  mode text not null default 'POOL', -- POOL (estoque de pássaros) | ROUNDS
  max_players int not null default 12,
  birds_pool int not null default 50,
  total_rounds int not null default 10,
  current_round int not null default 0,
  timer_seconds int not null default 45,
  used_question_ids int[] default '{}',
  created_at timestamptz default now()
);

-- 2. Jogadores
create table players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade,
  player_token text not null, -- salvo no localStorage para reconexão
  name text not null,
  avatar_bird text not null, -- 'tucano', 'coruja', 'pombo', 'arara', etc.
  color text not null,
  birds_count int not null default 0,
  is_connected boolean default true,
  joined_at timestamptz default now(),
  unique(room_id, player_token)
);

-- 3. Rodadas
create table rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade,
  round_number int not null,
  question_id int not null,
  question_text text not null,
  question_category text not null,
  ends_at timestamptz,
  majority_group_ids text[] default '{}'
);

-- 4. Respostas
create table answers (
  id uuid primary key default gen_random_uuid(),
  round_id uuid references rounds(id) on delete cascade,
  player_id uuid references players(id) on delete cascade,
  raw_text text not null,
  group_id text not null, -- usado para agrupar respostas equivalentes
  birds_received int default 0,
  submitted_at timestamptz default now(),
  unique(round_id, player_id)
);

```

### D. Engenharia da Animação: Pássaros Voando até o Jogador

Para que os pássaros realmente voem do centro até o card de cada perdedor em qualquer tamanho de tela (celular ou PC):

1. Crie uma **Camada de Voo (`BirdFlightOverlay`)** com `position: fixed; inset: 0; pointer-events: none; z-index: 50`.
2. Registre um `ref` no elemento do **Ninho Central** e um mapa de `refs` (`Record<playerId, HTMLElement>`) para cada card de jogador na mesa.
3. Quando o estado muda para `BIRDS_FLYING`, calcule origem `(x1, y1)` e destino `(x2, y2)` via `getBoundingClientRect()`.
4. Para cada pássaro que um jogador vai receber (1 ou 2, com *stagger* de `180ms`), anime com **Framer Motion** usando keyframes em arco parabólico:
* `x: [x1, (x1 + x2) / 2 + offsetLateral, x2]`
* `y: [y1, Math.min(y1, y2) - 90, y2]` *(sobe num arco de voo antes de mergulhar no card)*
* `scale: [0.6, 1.25, 0.9]` e `rotate` apontando para o lado do destino (`scaleX: x2 < x1 ? -1 : 1`).


5. No callback `onAnimationComplete`: incremente o contador visual do jogador, dispare um micro-tremor (`shake`) no card dele, solte 3–4 partículas de penas SVG e toque o som de pouso/pio.

---

## 4. Direção de Arte e Gamificação (Zero "Cara de IA")

Sites gerados por IA no piloto automático quase sempre caem nos mesmos clichês: fundo escuro roxo/azul neon, cards com `glassmorphism` genérico, fonte Inter, sombras difusas e emojis do sistema no lugar de ícones. Para o seu jogo parecer um **party game indie feito por humanos** (no estilo de *Gartic*, *Codenames Online* ou jogos de tabuleiro modernos):

### Identidade Visual Tátil ("Papel, Céu e Madeira")

* **Paleta de cores calorosa e orgânica:**
* Fundo da mesa: **Papel Creme Texturizado** (`#FAF5E9`) com um overlay SVG de granulação sutil (`opacity: 0.04`).
* Superfície das cartas: **Branco Quente** (`#FFFDF8`) com borda sólida escura (`#262322`) de `2px`.
* Tinta principal: **Carvão Quente** (`#262322`), nunca `#000000`.
* Cor do "Fluxo" (Maioria): **Verde Sálvia / Folha** (`#2E8B57` ou `#3D9970`).
* Cor de Alerta / Pássaro Rebelde: **Coral Terracota** (`#E05A47`).
* Destaque / Ninho: **Amarelo Ocre / Mostarda** (`#EAB308`).


* **Tipografia com personalidade (Google Fonts):**
* **Títulos e Perguntas:** `Bricolage Grotesque` ou `Fredoka` (peso 700 — alegre, editorial e legível no celular).
* **Interface e Botões:** `Plus Jakarta Sans` (limpa e moderna).
* **Respostas na Lousinha:** `Patrick Hand` ou `Caveat` — faz o que cada amigo digitou parecer escrito à mão com canetinha na lousa física!


* **Botões e Cartas Físicas (Tactile UI):**
* Use estilo *neo-brutalismo amigável / jogo de mesa*: bordas definidas (`border-2 border-[#262322]`) e sombra dura embaixo (`shadow-[0_4px_0_#262322]`), que afunda quando clicada (`active:translate-y-1 active:shadow-none`).
* A carta da pergunta pode ter uma leve inclinação natural (`-rotate-1`) e carimbo da categoria no canto (ex.: *"Comida & Bebida"*).


* **Pássaros Ilustrados (SVGs Próprios, não Emojis):**
* Crie 12 avatares SVG geométricos/fofos de aves brasileiras ou icônicas: **Tucano, Arara, Bem-te-vi, Pombo Urbano, Coruja, Flamingo, Pinguim, Beija-flor, Calopsita, Galo, Patinho, Pardal**. Cada um com cor própria. O pássaro que voa como penalidade pode ser um **Pombo Caótico** (ou um passarinho genérico com asinhas batendo em 2 frames de SVG).



### Gamificação e "Juice" (O que faz a galera rir)

* **Áudio procedural / leve (Howler.js ou Web Audio API):** botão de mudo no canto superior; som de papel virando ao abrir carta; *pop* suave cada vez que um amigo confirma a resposta; *tic-tac* tenso nos últimos 5 segundos; revoada + pio quando os pássaros voam; fanfarra leve no pódio.
* **Reações rápidas na fase de revelação:** botões de reação flutuante (ex.: *"QUÊ?!"*, *"ÓBVIO"*, *"TRAIDOR"*) que sobem na tela estilo live — gera caos e engajamento mesmo sem estar em call de voz.
* **Prêmios de Fim de Partida (calculados automaticamente):**
* **Líder do Bando:** 1º lugar (menos pássaros).
* **Imã de Pombo:** quem mais acumulou pássaros.
* **Espírito Livre:** quem deu mais respostas únicas (+2).
* **Mente de Colmeia:** maior sequência de rodadas seguidas na maioria.



---

## 5. Passo a Passo para Implementar via Vibecoding

A regra de ouro do vibecoding é **nunca pedir o jogo inteiro em um único prompt**. Divida em 6 blocos incrementais — teste cada bloco no navegador (abra 3 abas anônimas simulando jogadores) antes de avançar para o próximo.

### Etapa 0: Preparação (10 minutos)

1. Crie uma conta gratuita no **Supabase** e crie um projeto novo.
2. No **SQL Editor** do Supabase, cole o script das 4 tabelas da Seção 3 e habilite **Realtime** nas tabelas `rooms`, `players`, `rounds` e `answers` (em *Database → Replication*).
3. Crie o projeto local: `npm create vite@latest segue-o-bando -- --template react-ts` e instale `tailwindcss`, `framer-motion`, `@supabase/supabase-js`, `lucide-react` e `canvas-confetti`.
4. Salve o arquivo `perguntas_segue_o_fluxo.json` dentro de `src/data/perguntas.json`.

### Etapa 1: Design System e Componentes Físicos (Prompt 1)

Peça à sua ferramenta de vibecoding para criar **primeiro o visual estático** (sem Supabase ainda), especificando literalmente a paleta, as fontes e proibindo visual de IA:

* Crie um arquivo `DESIGN.md` na raiz do projeto com a paleta (`#FAF5E9`, `#262322`, `#E05A47`, `#2E8B57`, `#EAB308`), fontes (`Bricolage Grotesque`, `Plus Jakarta Sans`, `Patrick Hand`) e o estilo de borda sólida com sombra dura (`shadow-[0_4px_0_#262322]`).
* Gere os **12 SVGs de pássaros** em um componente `<BirdAvatar type="..."/>` e o SVG do pássaro voando com asas animadas em CSS (`<FlyingBird/>`).
* Crie a tela inicial (Criar Sala / Entrar com Código) e o componente de Carta de Pergunta + Lousinha de Resposta.

### Etapa 2: Lobby, Salas e Presença até 12 Jogadores (Prompt 2)

* Conecte o cliente Supabase (`src/lib/supabase.ts`).
* Implemente a criação de sala (código aleatório de 4 letras, sem letras confusas como `O/0/I/1`), entrada via link (`/sala/XK92`), seleção de nome + pássaro (impedindo dois jogadores de pegarem o mesmo pássaro na sala) e persistência do `player_token` no `localStorage`.
* Monte o grid responsivo de até 12 jogadores: no desktop, um círculo/mesa ao redor do Ninho Central; no mobile, um grid compacto 3×4 ou 2×6 no topo/rodapé para todos caberem sem rolagem excessiva.
* **Teste agora:** abra 4 abas e confirme que entrar, sair, atualizar a página (F5) e alterar configurações no lobby sincronizam em tempo real.

### Etapa 3: Loop da Rodada — Pergunta e Resposta Secreta (Prompt 3)

* Implemente o botão **"Começar Partida"** (só visível para o Host), que sorteia uma pergunta do `perguntas.json` não presente em `used_question_ids`, cria o registro na tabela `rounds` com `ends_at = now() + timer_seconds` e muda `rooms.status` para `'ANSWERING'`.
* Faça o cronômetro sincronizado baseado em `ends_at` (nunca em `setInterval` local puro, para evitar defasagem entre celulares).
* Mostre o status visual *"Escrevendo..."* vs *"Pronto ✓"* em cada avatar. Quando o último jogador envia (ou o tempo acaba), o Host (ou gatilho automático) avança a sala para `'GROUPING'`.

### Etapa 4: Pré-agrupamento e Mesa de Julgamento (Prompt 4)

* Crie `src/utils/grouping.ts` com a normalização (acentos, minúsculas, artigos) e distância de Levenshtein para atribuir o `group_id` inicial automaticamente.
* Na tela `'GROUPING'`, mostre os grupos de respostas como "Galhos" ordenados por tamanho (maior no topo).
* Permita que o Host clique em um grupo e depois em outro para **unir respostas parecidas** (atualiza o `group_id` no Supabase, refletindo para todos na hora) ou clique em um item para **desagrupar**.
* Ao clicar em **"Confirmar e Soltar os Pássaros"**, execute a função de pontuação (0 para maioria, +1 minoria, +2 única), salve `birds_received`, atualize `players.birds_count` e `rooms.birds_pool`, e mude a sala para `'BIRDS_FLYING'`.

### Etapa 5: Animação dos Pássaros Voando + Som + Fim de Jogo (Prompt 5)

* Construa o `<BirdFlightOverlay/>` usando `getBoundingClientRect()` do Ninho Central até o `ref` de cada jogador com `birds_received > 0`.
* Dispare o voo em arco com Framer Motion + tremor no card + partículas de penas + sons sintetizados via Web Audio API (ou arquivos `.mp3` curtinhos em `public/sounds/`).
* Crie a tela `'FINISHED'` com pódio, confete, estatísticas divertidas (*Imã de Pombo*, *Mente de Colmeia*, *Espírito Livre*) e botão de revanche.

### Etapa 6: Polimento Mobile e Deploy Grátis (Prompt 6)

* Teste no celular real: garanta que o teclado virtual do celular não esconda o botão "Enviar" na tela de resposta (`100dvh` em vez de `100vh`).
* Suba o repositório no GitHub, conecte na **Vercel**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas variáveis de ambiente e faça o deploy.
* *(Dica anti-pausa do Supabase)*: crie um arquivo `.github/workflows/keep-alive.yml` rodando um `curl` simples na API REST do seu Supabase a cada 5 dias para o banco gratuito nunca pausar sozinho.
