# Segue o Bando

Jogo web multiplayer inspirado em *Segue o Fluxo* para jogar online com até 12 amigos no celular ou computador.

A ideia é simples: a cada rodada aparece uma pergunta e todo mundo escreve uma resposta em segredo. Não existe resposta certa. O objetivo é adivinhar o que a maioria da sala vai responder. Quem acerta a maioria fica salvo; quem foge do bando recebe pássaros de penalidade. No fim, vence quem terminar com menos pássaros.

## Regras

- **Maioria (ou empate no topo):** 0 pássaros.
- **Minoria (pelo menos 2 pessoas com a mesma resposta):** +1 pássaro.
- **Resposta única:** +2 pássaros.
- **Caos total (todo mundo deu resposta diferente):** +1 pássaro para todo mundo.
- **Tempo esgotado (sem resposta):** +2 pássaros.

A partida pode ser jogada no modo clássico (um estoque central de pássaros que vai acabando a cada rodada) ou com um número fixo de rodadas (8, 10 ou 15). Se houver empate no primeiro lugar no final, o líder pode disparar uma rodada extra de morte súbita ou encerrar direto no pódio.

## O que o jogo tem

- Salas criadas na hora com código de 4 letras e link direto (`/sala/K7X2`), sem precisar de cadastro.
- 12 avatares de pássaros desenhados em SVG para cada pessoa escolher o seu no lobby.
- Banco com 200 perguntas em português divididas por tema.
- Pré-agrupamento automático de respostas parecidas (ignora acentos, maiúsculas, artigos iniciais e pequenos erros de digitação) seguido de uma Mesa de Julgamento onde o líder pode juntar ou separar respostas antes de soltar a pontuação.
- Reações rápidas durante a revelação e o pódio via Supabase Broadcast, sem gravar lixo no banco.
- Efeitos sonoros gerados direto no navegador com Web Audio API e botão de mudo.
- Recuperação automática de líder: se quem criou a sala perder a conexão por mais de 15 segundos, qualquer jogador conectado pode assumir a liderança para a partida não travar.

## Stack

React, TypeScript, Vite, Tailwind CSS, Framer Motion e Supabase (Postgres, Realtime, Presence e Broadcast).

## Como rodar localmente

Instale as dependências:

```bash
npm install
```

Crie um arquivo `.env.local` na raiz do projeto (baseado no `.env.example`) com as credenciais do seu projeto Supabase:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-publica-aqui
```

Suba o banco rodando o conteúdo de `supabase/schema.sql` no SQL Editor do Supabase. Ele cria as tabelas (`rooms`, `players`, `rounds` e `answers`), libera as políticas de acesso para o MVP e ativa o Realtime.

Depois é só iniciar o servidor de desenvolvimento:

```bash
npm run dev
```

Para testar o fluxo multiplayer sozinho, abra duas ou três abas em janelas anônimas diferentes (cada navegador mantém seu próprio token no `localStorage`).

## Deploy na Vercel

O projeto já inclui `vercel.json` com rewrite para SPA, então links compartilhados como `/sala/ABCD` abrem normalmente. Basta importar o repositório na Vercel e configurar `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas variáveis de ambiente.

Para evitar que o banco gratuito do Supabase pause após 7 dias sem uso, existe um workflow em `.github/workflows/supabase-keepalive.yml` que faz uma consulta leve a cada 5 dias. Para ativá-lo, adicione os secrets `SUPABASE_URL` e `SUPABASE_ANON_KEY` nas configurações de Actions do repositório no GitHub.
