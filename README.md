# 🐦 Segue o Bando | O Jogo da Maioria

> Adaptação online temática de pássaros inspirada no party game **Segue o Fluxo**, feita para jogar com até 12 amigos pelo celular ou computador!

[![Vite](https://img.shields.io/badge/Vite-6.1-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Realtime-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)

---

## 🎯 Como Funciona o Jogo?

No **Segue o Bando**, o seu objetivo **NÃO** é dar a resposta certa ou mais criativa, mas sim **adivinhar o que a maioria da mesa vai responder**!

Quem pensa igual à maioria fica salvo no bando. Quem voa contra o vento acumula pássaros de penalidade voando direto para o seu ninho! Vence quem terminar a partida com **MENOS pássaros**.

### 📋 Tabela de Pontuação por Rodada

| Situação na Rodada | O que aconteceu | Pássaros Recebidos |
| --- | --- | --- |
| **Seguiu o Bando (Maioria)** | Sua resposta pertence ao maior grupo de respostas iguais da sala | **0 pássaros** (Salvo!) |
| **Fugiu do Bando (Minoria)** | Pelo menos 1 amigo respondeu igual a você, mas vocês foram minoria | **+1 pássaro** voa até você |
| **Pássaro Solitário (Única)** | Ninguém mais na sala deu a mesma resposta | **+2 pássaros** voam até você |
| **Empate no Topo** | Dois grupos empatam com a maior quantidade de respostas | **0 pássaros** para todos empatados |
| **Caos Total** | Todos os jogadores deram respostas completamente diferentes | **+1 pássaro** para todos (alívio) |
| **Tempo Esgotado** | Deixou em branco ou não respondeu no tempo | **+2 pássaros** (penalidade máxima) |

---

## ✨ Funcionalidades Principais

* **Até 12 Jogadores Simultâneos:** Suporte responsivo para telas mobile e desktop.
* **12 Avatares de Pássaros Exclusivos em SVG:** Tucano, Arara, Bem-te-vi, Pombo Urbano, Coruja, Flamingo, Pinguim, Beija-flor, Calopsita, Galo, Patinho e Pardal.
* **Banco de 200 Perguntas em Português:** Divididas em categorias como *Comida e bebida*, *Cultura pop, filmes e séries*, *Coisas da vida cotidiana*, *Escola, trabalho e infância*.
* **Pré-agrupamento Inteligente (Levenshtein):** Normalização de texto (remove acentos, artigos e pontuações) e agrupa erros de digitação automaticamente.
* **Mesa de Julgamento do Host:** O Host pode fundir e separar galhos de respostas parecidas antes de soltar a pontuação.
* **Revoada em Arco Parabólico:** Animação com Framer Motion de pássaros voando do Ninho Central até os cards dos jogadores penalizados com tremor tátil.
* **Áudio Procedural Leve:** Sintetizado via Web Audio API (sem dependência de arquivos externos).
* **Dois Modos de Rede:**
  * **Modo Supabase:** Multiplayer online completo via PostgreSQL + Supabase Realtime (RLS permissivo).
  * **Modo Local Multi-abas:** Usa `BroadcastChannel` para testar instantaneamente com várias abas no mesmo navegador sem precisar de credenciais.

---

## 🚀 Como Rodar Localmente

### 1. Clonar o repositório
```bash
git clone https://github.com/GabrielSMonteiro/Birds.git
cd Birds
```

### 2. Instalar dependências
```bash
npm install
```

### 3. Iniciar o servidor de desenvolvimento
```bash
npm run dev
```

Abra [http://localhost:5173](http://localhost:5173) no seu navegador. Você pode abrir 2 ou 3 abas anônimas para simular uma sala com amigos!

---

## 🌐 Como Configurar no Supabase (Gratuito R$ 0/mês)

1. Crie uma conta gratuita em [Supabase](https://supabase.com) e crie um novo projeto.
2. Abra o **SQL Editor** no painel do Supabase.
3. Copie todo o conteúdo do arquivo [`supabase/schema.sql`](./supabase/schema.sql) e clique em **Run**.
4. Em **Project Settings → API**, copie a **Project URL** e a **anon public key**.
5. Crie um arquivo `.env` na raiz do projeto (ou cole direto no modal de configurações dentro do jogo):
   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon-aqui
   ```
6. Faça deploy gratuito na [Vercel](https://vercel.com) importando seu repositório do GitHub e configurando essas duas variáveis de ambiente!

---

## 🛠️ Estrutura do Projeto

```
Birds/
├── .github/workflows/keep-alive.yml # Automação anti-pausa do Supabase
├── public/
│   └── favicon.svg                  # Ícone de pássaro
├── src/
│   ├── components/
│   │   ├── BirdAvatar.tsx           # Avatares geométricos dos 12 pássaros
│   │   ├── FlyingBird.tsx           # SVG do pássaro voando
│   │   ├── BirdFlightOverlay.tsx    # Voo sincronizado em arco (Framer Motion)
│   │   ├── CentralNest.tsx          # Token do Ninho Central
│   │   ├── Header.tsx               # Barra de navegação e áudio
│   │   ├── LobbyView.tsx            # Sala de espera e seleção de pássaro
│   │   ├── AnsweringView.tsx        # Carta da pergunta e lousinha
│   │   ├── GroupingView.tsx         # Mesa de Julgamento do Host
│   │   ├── FlyingView.tsx           # Revoada e placar parcial
│   │   ├── FinishedView.tsx         # Pódio invertido e medalhas
│   │   └── SettingsModal.tsx        # Configuração do Supabase
│   ├── constants/
│   │   └── birds.ts                 # Definições dos 12 pássaros
│   ├── context/
│   │   └── GameContext.tsx          # FSM e sincronização multiplayer
│   ├── data/
│   │   └── perguntas.json           # Banco com as 200 perguntas originais
│   ├── lib/
│   │   └── supabase.ts              # Cliente Supabase Realtime
│   ├── types/
│   │   └── index.ts                 # Tipos TypeScript
│   ├── utils/
│   │   ├── audio.ts                 # Sintetizador procedural Web Audio
│   │   ├── confetti.ts              # Efeitos visuais de comemoração
│   │   ├── grouping.ts              # Levenshtein e algoritmo de pontuação
│   │   └── questions.ts             # Sorteador de perguntas
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── supabase/
│   └── schema.sql                   # Esquema SQL com Realtime ativado
├── DESIGN.md                        # Guia de identidade visual tátil
├── ideia.md                         # Documento de concepção original
├── perguntas_segue_o_fluxo.json     # Banco de perguntas original
├── package.json
├── tailwind.config.js
└── vite.config.ts
```

---

## 📄 Licença

Projeto desenvolvido para diversão com amigos sob a licença MIT. Divirta-se jogando com o bando! 🪺
