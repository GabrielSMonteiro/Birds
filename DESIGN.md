# 🎨 Design System: Segue o Bando

Identidade visual e direção de arte para um party game indie com sensação tátil de jogo de tabuleiro físico ("Papel, Céu e Madeira").

---

## 1. Paleta de Cores

| Nome | Hex | Aplicação no Jogo |
| --- | --- | --- |
| **Papel de Mesa (Fundo)** | `#FAF5E9` | Superfície da mesa com granulação sutil |
| **Superfície das Cartas** | `#FFFDF8` | Fundo das cartas de pergunta e fichas |
| **Carvão Quente (Tinta/Borda)** | `#262322` | Bordas sólidas (2px/3px), títulos e textos principais |
| **Verde Folha / Sálvia (O Fluxo)** | `#2E8B57` | Jogadores salvos (maioria do bando), botões de avanço |
| **Coral Terracota (Pássaro Rebelde)** | `#E05A47` | Penalidades (+1 ou +2 pássaros), alertas e cronômetro urgente |
| **Amarelo Ocre / Mostarda (Ninho)** | `#EAB308` | Ninho Central, destaque da coroa e botões principais |
| **Areia Dourada** | `#E6DCB8` | Fundos de cards neutros e fichas |

---

## 2. Tipografia (Google Fonts)

* **Títulos, Cabeçalhos e Destaques:** `Bricolage Grotesque` (700/800) — alegre, editorial, legível em telas pequenas.
* **Interface, Botões e Labels:** `Plus Jakarta Sans` (600/700) — limpa, moderna e com excelente legibilidade.
* **Respostas na Lousinha:** `Patrick Hand` — faz a resposta parecer escrita à mão com canetinha na lousa física do jogo de tabuleiro.

---

## 3. Componentes Táteis (Tactile & Neo-Brutalism)

* **Bordas Definidas:** `border-2 border-[#262322]` ou `border-3 border-[#262322]`.
* **Sombra Dura:** `shadow-[0_4px_0_#262322]`.
* **Microinteração de Pressão:** Quando clicado, afunda simulando toque físico (`active:translate-y-1 active:shadow-none`).
* **Carta da Pergunta:** Leve inclinação física orgânica (`-rotate-1`).

---

## 4. Avatares dos 12 Pássaros

Cada jogador escolhe uma ave única no lobby:
1. **Tucano Toco** (`#FF8A00` / `#262322`)
2. **Arara Canindé** (`#3B82F6` / `#F59E0B`)
3. **Bem-te-vi** (`#FACC15` / `#451A03`)
4. **Pombo Urbano** (`#94A3B8` / `#A855F7`)
5. **Coruja Buraqueira** (`#B45309` / `#FEF3C7`)
6. **Flamingo Elegante** (`#F43F5E` / `#FFE4E6`)
7. **Pinguim de Smoking** (`#1E293B` / `#F8FAFC`)
8. **Beija-flor Esmeralda** (`#10B981` / `#064E3B`)
9. **Calopsita Rebelde** (`#EAB308` / `#F97316`)
10. **Galo Cantador** (`#DC2626` / `#D97706`)
11. **Patinho de Lagoa** (`#FBBF24` / `#FB923C`)
12. **Pardal Esperto** (`#78350F` / `#D97706`)
