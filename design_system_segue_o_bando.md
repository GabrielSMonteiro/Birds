# DESIGN.md — Segue o Bando

Guia visual e de experiência do usuário para o jogo multiplayer online **Segue o Bando** (party game para 3 a 12 jogadores inspirado em *Segue o Fluxo*, com temática de pássaros).

> **Regra para a IA de desenvolvimento:** Leia este documento antes de criar ou alterar qualquer componente de interface. O objetivo é que o site tenha a alma tátil de um **jogo de tabuleiro indie ilustrado por humanos**, nunca de um dashboard SaaS gerado por IA.

---

## 1. Direção Estética: "Papel, Céu e Madeira"

A interface deve evocar uma mesa de jogo ensolarada com cartas de papel grosso, tinta nanquim suave, carimbos e lousinhas escritas à mão.

### Anti-padrões estritamente proibidos
- **NÃO** usar fundo escuro (dark mode), roxo/azul neon ou gradientes futuristas.
- **NÃO** usar `glassmorphism` (`backdrop-blur`), bordas brilhantes ou sombras difusas estilo SaaS.
- **NÃO** usar emojis nativos do sistema operacional (`🐦`, `🔥`, `👑`) no lugar de ilustrações SVG ou ícones coerentes.
- **NÃO** usar as fontes `Inter`, `Roboto` ou `Arial` como tipografia principal.
- **NÃO** lotar a tela com texto explicativo longo; o estado do jogo deve ser lido em 1 segundo.

---

## 2. Paleta de Cores (Design Tokens)

| Token | Hex | Uso principal |
| :--- | :--- | :--- |
| `--bg-paper` | `#FAF5E9` | Fundo principal da mesa (papel creme texturizado) |
| `--bg-surface` | `#FFFDF8` | Superfície de cartas, lousinhas, cards de jogador e modais |
| `--bg-sand` | `#EFE6D0` | Fundos secundários, inputs inativos, slots vazios do lobby |
| `--ink-primary` | `#262322` | Texto principal, contornos (`2px`), sombras duras e traços SVG |
| `--ink-muted` | `#635C56` | Subtítulos, rótulos auxiliares e placeholders |
| `--flow-green` | `#2E8B57` | Maioria ("Seguiu o Bando"), jogador pronto, confirmações |
| `--flow-green-soft` | `#DCF2E4` | Fundo suave para grupos vencedores na rodada |
| `--rebel-coral` | `#E05A47` | Penalidade (+1 ou +2 pássaros), tempo acabando, alertas |
| `--rebel-coral-soft` | `#FCE2DE` | Fundo suave para respostas fora da maioria |
| `--nest-ochre` | `#EAB308` | Ninho central, destaques, botão primário, medalhas/coroa |
| `--sky-blue` | `#4A8FE7` | Acentos de categoria, turnos e seleções ativas |

### Textura de Papel (Fundo)
Aplique um overlay sutil de granulação SVG (`feTurbulence`) com `opacity: 0.035` e `pointer-events: none` sobre `#FAF5E9` para dar sensação tátil de papel sem pesar na performance.

---

## 3. Tipografia

Importar via Google Fonts no `index.html`:

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700;800&family=Patrick+Hand&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet">
```

- **Display / Títulos / Carta de Pergunta:** `'Bricolage Grotesque', sans-serif` (pesos `700` e `800`, `tracking-tight`). Expressiva, calorosa e super legível no celular.
- **Interface / Botões / Placar:** `'Plus Jakarta Sans', sans-serif` (pesos `500`, `600`, `700`).
- **Lousinha / Respostas dos Jogadores:** `'Patrick Hand', cursive`. Tudo que o jogador escreve como resposta deve aparecer nessa fonte para simular canetinha na lousa física.

---

## 4. Linguagem Física e Componentes Táteis

Todos os elementos interativos e cartas seguem o estilo **Tactile Boardgame**:

- **Bordas:** sempre sólidas em carvão (`border-2 border-[#262322]`).
- **Cantos arredondados generosos:** `rounded-2xl` para cartas/modais e `rounded-xl` para botões e badges.
- **Sombras duras (sem blur):**
  - Botões e cards pequenos: `shadow-[0_4px_0_#262322]`
  - Cartas principais e modais: `shadow-[0_6px_0_#262322]`
- **Feedback de clique físico:**
  - `transition-transform duration-75 active:translate-y-[3px] active:shadow-[0_1px_0_#262322]`
- **Imperfeição orgânica controlada:**
  - A Carta de Pergunta pode ter uma leve inclinação (`-rotate-1`), e os cards de resposta na revelação podem alternar micro-rotações (`-rotate-[0.8deg]`, `rotate-[0.6deg]`) como se tivessem sido jogados na mesa.

---

## 5. Os 12 Avatares de Pássaros (SVG Próprio)

Cada jogador escolhe um pássaro único na sala. Os SVGs devem ser **ilustrações geométricas fofas e minimalistas**, com traço `#262322` (`strokeWidth="2.5"`), olhos expressivos e bico marcante, cada um sobre um fundo circular pastel exclusivo:

| ID | Nome | Fundo Pastel | Traço visual marcante |
| :--- | :--- | :--- | :--- |
| `tucano` | Tucano | `#FFE4B5` | Corpo preto, papo amarelo, bico laranja grande |
| `arara` | Arara | `#D8ECFF` | Penas azul-turquesa, detalhe amarelo na face, bico curvo |
| `bem-te-vi` | Bem-te-vi | `#FFF3B0` | Barriga amarela, faixa preta nos olhos com topo branco |
| `pombo` | Pombo | `#E4E2EB` | Cinza-azulado, colarinho verde/lilás no pescoço, olhar desconfiado |
| `coruja` | Coruja | `#EBD8C3` | Marrom quente, olhos grandes redondos e "orelhinhas" de pena |
| `flamingo` | Flamingo | `#FFD6E0` | Rosa vibrante, pescoço curvo elegante, bico preto na ponta |
| `pinguim` | Pinguim | `#DCEEF5` | Preto e branco, bochechas rosadas, bico pequeno laranja |
| `beija-flor` | Beija-flor | `#D5F2E3` | Verde esmeralda brilhante, bico fino e comprido |
| `calopsita` | Calopsita | `#FFF0C2` | Topete espetado amarelo e bochechas redondas laranja |
| `galo` | Galo | `#FADBD8` | Branco/bege com crista vermelha chamativa no topo |
| `patinho` | Patinho | `#FEF5C3` | Amarelo fofo, topetinho pequeno e bico largo laranja |
| `pardal` | Pardal | `#EAE0D5` | Marrom claro, papo creme e expressão simpática |

### Pássaro de Penalidade (`<FlyingBird />`)
- Ilustração de um passarinho/pombo travesso de perfil voando, com **2 estados de asa** (para cima e para baixo, alternando em loop rápido a cada `140ms`).
- Deve suportar prop `flipX` para sempre olhar na direção do jogador alvo durante o voo.

---

## 6. Layout Responsivo para até 12 Jogadores

O jogo será jogado majoritariamente em **celulares**, mas também em **PC/Discord**.

- **Viewport mobile seguro:** usar `min-h-[100dvh]` (nunca `100vh`) para evitar que o teclado virtual do celular quebre o layout ou cubra o botão "Travar Resposta".
- **Distribuição de 12 jogadores:**
  - **Mobile (`< 768px`):** grade compacta de `3` ou `4` colunas no topo da mesa (avatar circular + primeiro nome truncado + selo de pássaros acumulados). Durante a digitação, a área da Carta + Lousinha ocupa o foco central.
  - **Desktop (`>= 768px`):** layout de "mesa cheia" com 2 colunas laterais (até 6 jogadores na esquerda e 6 na direita) ou anel superior/inferior envolvendo o **Ninho Central** e a **Carta de Pergunta**, garantindo trajetória longa e divertida para o voo dos pássaros.

---

## 7. Microinterações e "Juice"

- **Ninho Central:** mostra o contador de pássaros restantes no bando; dá um leve "pulo" (`scale: [1, 1.08, 1]`) cada vez que um pássaro decola dele.
- **Voo em arco parabólico:** pássaros nunca voam em linha reta; usam curva em arco para cima antes de mergulhar no card do perdedor.
- **Impacto no jogador:** ao pousar, o card do jogador sofre um tremor horizontal rápido (`x: [0, -6, 6, -4, 4, 0]`), o contador de pássaros pula em coral (`+1` ou `+2`) e 3 a 4 peninhas SVG se espalham e desaparecem.
- **Selo de "Pronto":** quando um jogador trava sua resposta, um carimbo verde `✓` bate com mola (`spring`) no canto do avatar dele.