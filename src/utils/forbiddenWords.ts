import { normalizeAnswerText } from './grouping';
import type { Room } from '../types/game';

interface ForbiddenWordRule {
  match: RegExp;
  words: string[];
}

/**
 * Regras semânticas curadas de palavras mais óbvias em português
 * para o modificador especial "Bico Calado" (Palavra Proibida).
 */
const FORBIDDEN_WORD_RULES: ForbiddenWordRule[] = [
  { match: /pizza doce/i, words: ['Chocolate', 'Brigadeiro', 'Romeu e Julieta'] },
  { match: /\bpizza\b/i, words: ['Calabresa', 'Mussarela', 'Portuguesa'] },
  { match: /açaí|acai/i, words: ['Leite em pó', 'Granola', 'Leite condensado'] },
  { match: /churrasco|grelha|corte de carne/i, words: ['Picanha', 'Pão de alho', 'Cerveja'] },
  { match: /coxinha|salgado|salgadinho/i, words: ['Coxinha', 'Pão de queijo', 'Pastel'] },
  { match: /\bpastel\b/i, words: ['Carne', 'Queijo', 'Pizza'] },
  { match: /festa infantil|doce de festa/i, words: ['Brigadeiro', 'Beijinho', 'Coxinha'] },
  { match: /bolo de aniversário|bolo caseiro|\bbolo\b/i, words: ['Chocolate', 'Cenoura', 'Morango'] },
  { match: /sorvete/i, words: ['Chocolate', 'Morango', 'Flocos'] },
  { match: /sobremesa/i, words: ['Pudim', 'Brigadeiro', 'Sorvete'] },
  { match: /refrigerante/i, words: ['Coca-Cola', 'Guaraná'] },
  { match: /suco natural|\bsuco\b/i, words: ['Laranja', 'Limão', 'Maracujá'] },
  { match: /caipirinha|drink|bebida/i, words: ['Limão', 'Cerveja', 'Café'] },
  { match: /café da manhã|almoço|comida/i, words: ['Pão', 'Café', 'Arroz', 'Lasanha'] },
  { match: /fruta/i, words: ['Banana', 'Morango', 'Maçã', 'Manga'] },
  { match: /pipoca/i, words: ['Manteiga', 'Refrigerante', 'Sal'] },
  { match: /ceia de natal|natal/i, words: ['Peru', 'Chester', 'Rabanada', 'Uva passa'] },
  { match: /festa junina/i, words: ['Paçoca', 'Milho', 'Quentão', 'Pipoca'] },
  { match: /boteco|petisco/i, words: ['Batata frita', 'Torresmo', 'Calabresa'] },
  { match: /super-herói|super-heroi/i, words: ['Homem-Aranha', 'Batman', 'Superman'] },
  { match: /vilão|vilao/i, words: ['Coringa', 'Thanos', 'Darth Vader'] },
  { match: /pixar|disney|animação|animacao/i, words: ['Toy Story', 'Rei Leão', 'Shrek'] },
  { match: /desenho animado|tv globinho|cartoon/i, words: ['Bob Esponja', 'Pica-Pau', 'Dragon Ball'] },
  { match: /\banime\b/i, words: ['Naruto', 'Dragon Ball', 'Pokémon'] },
  { match: /videogame|playstation|lan house|jogo/i, words: ['GTA', 'Mario', 'Counter-Strike', 'Minecraft'] },
  { match: /console/i, words: ['PlayStation', 'Nintendo', 'Xbox'] },
  { match: /aplicativo|app\b/i, words: ['WhatsApp', 'Instagram', 'TikTok'] },
  { match: /novela/i, words: ['Avenida Brasil', 'O Clone', 'Malhação'] },
  { match: /série|serie/i, words: ['Friends', 'Stranger Things', 'Breaking Bad'] },
  { match: /filme|sessão da tarde|cinema/i, words: ['Titanic', 'Lagoa Azul', 'Harry Potter'] },
  { match: /esporte|olímpico|olimpico/i, words: ['Futebol', 'Vôlei', 'Natação'] },
  { match: /animal|estimação|estimacao|bicho/i, words: ['Cachorro', 'Gato', 'Leão'] },
  { match: /praia|mala da praia/i, words: ['Protetor solar', 'Toalha', 'Chinelo'] },
  { match: /viagem|destino|férias|ferias/i, words: ['Praia', 'Rio de Janeiro', 'Paris'] },
  { match: /cor para|cor favorita|\bcor\b/i, words: ['Azul', 'Preto', 'Branco'] },
  { match: /estação do ano/i, words: ['Verão', 'Inverno'] },
  { match: /instrumento musical/i, words: ['Violão', 'Piano', 'Guitarra'] },
  { match: /reunião|reuniao|home office|expediente|firma/i, words: ['Café', 'Pijama', 'Internet', 'Sexta'] },
  { match: /youtube|youtuber/i, words: ['Felipe Neto', 'Whindersson', 'Cellbit', 'AuthenticGames'] },
  { match: /cartoon|disney channel|bom dia/i, words: ['Ben 10', 'Bob Esponja', 'Gumball', 'Hora de Aventura'] },
  { match: /streaming/i, words: ['Netflix', 'Spotify', 'YouTube'] },
  { match: /celular|bateria/i, words: ['Nokia', 'Carregador', 'Banheiro'] },
  { match: /tarefa doméstica|lavar roupa/i, words: ['Lavar louça', 'Meia', 'Passar roupa'] },
  { match: /tabuleiro|baralho/i, words: ['Uno', 'Truco', 'Banco Imobiliário'] },
  { match: /superpoder|poder mágico/i, words: ['Voar', 'Invisibilidade', 'Teletransporte'] },
  { match: /apocalipse zumbi|ilha deserta/i, words: ['Faca', 'Água', 'Celular'] },
];

/**
 * Escolhe uma palavra óbvia coerente com o texto da pergunta para o modo "Bico Calado".
 * Retorna `null` se a pergunta não tiver uma palavra óbvia curada (fazendo fallback para outro modificador).
 */
export function pickForbiddenWordForQuestion(
  questionText: string,
  rng: () => number = Math.random
): string | null {
  if (!questionText) return null;
  for (const rule of FORBIDDEN_WORD_RULES) {
    if (rule.match.test(questionText)) {
      const idx = Math.min(rule.words.length - 1, Math.floor(rng() * rule.words.length));
      return rule.words[idx];
    }
  }
  return null;
}

/**
 * Verifica se a resposta digitada viola a palavra proibida (ignorando acentos,
 * caixa alta, pontuação, artigos e plurais simples em PT-BR).
 */
export function violatesForbiddenWord(
  answerRaw: string,
  forbiddenWord?: string | null
): boolean {
  if (!forbiddenWord || !answerRaw) return false;

  const normAnswer = normalizeAnswerText(answerRaw);
  const normForbidden = normalizeAnswerText(forbiddenWord);
  if (!normAnswer || !normForbidden) return false;

  if (normAnswer === normForbidden) return true;

  // Verifica se a frase inteira contém a expressão proibida como palavras inteiras
  const paddedAnswer = ` ${normAnswer} `;
  const paddedForbidden = ` ${normForbidden} `;
  if (paddedAnswer.includes(paddedForbidden)) return true;

  // Para palavras únicas longas (5+ letras), também bloqueia prefixo direto (ex.: brigadeiro / brigadeirao)
  if (!normForbidden.includes(' ') && normForbidden.length >= 5) {
    const tokens = normAnswer.split(' ');
    if (tokens.some((tok) => tok === normForbidden || tok.startsWith(normForbidden))) {
      return true;
    }
  }

  return false;
}

/**
 * Detecta se a rodada atual é um Voo de Desempate (Morte Súbita) sem precisar de coluna extra no SQL.
 */
export function isSuddenDeathRound(room: Room | null, roundNumber?: number): boolean {
  if (!room) return false;
  const rNum = roundNumber ?? room.current_round;
  if (room.mode === 'POOL') {
    return room.birds_pool <= 0 && rNum > 0;
  }
  return room.mode === 'ROUNDS' && rNum > room.total_rounds;
}
