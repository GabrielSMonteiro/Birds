import { BIRD_LIST, type BirdId } from '../components/birds/BirdAvatar';
import { getSupabaseClient } from '../lib/supabase';
import { violatesForbiddenWord } from './forbiddenWords';
import type { Player } from '../types/game';

export const BOT_TOKEN_PREFIX = 'bot_';

interface BotProfile {
  name: string;
  preferredBirds: BirdId[];
}

const BOT_PROFILES: BotProfile[] = [
  { name: 'Pio (Bot)', preferredBirds: ['bem-te-vi', 'patinho', 'pardal', 'calopsita'] },
  { name: 'Zuzu (Bot)', preferredBirds: ['tucano', 'arara', 'coruja', 'beija-flor'] },
];

const TOPIC_ANSWERS: { keywords: string[]; options: string[] }[] = [
  { keywords: ['pizza', 'sabor', 'lanche', 'salgado'], options: ['Calabresa', 'Mussarela', 'Coxinha'] },
  { keywords: ['fruta', 'suco', 'vitamina'], options: ['Banana', 'Laranja', 'Morango'] },
  { keywords: ['comida', 'almoço', 'jantar', 'prato', 'comer'], options: ['Arroz e feijão', 'Lasanha', 'Churrasco'] },
  { keywords: ['doce', 'sobremesa', 'chocolate', 'bolo', 'sorvete'], options: ['Brigadeiro', 'Pudim', 'Chocolate'] },
  { keywords: ['bebida', 'café', 'beber', 'bar'], options: ['Café', 'Água', 'Refrigerante'] },
  { keywords: ['animal', 'bicho', 'pet', 'estimação', 'zoológico'], options: ['Cachorro', 'Gato', 'Leão'] },
  { keywords: ['cor', 'tinta', 'arco-íris'], options: ['Azul', 'Verde', 'Vermelho'] },
  { keywords: ['praia', 'viagem', 'lugar', 'férias', 'país', 'cidade'], options: ['Praia', 'Rio de Janeiro', 'Paris'] },
  { keywords: ['esporte', 'jogo', 'futebol', 'olimpíada'], options: ['Futebol', 'Vôlei', 'Natação'] },
  { keywords: ['música', 'cantor', 'banda', 'instrumento'], options: ['Violão', 'Sertanejo', 'Rock'] },
  { keywords: ['filme', 'série', 'desenho', 'cinema', 'tv'], options: ['Harry Potter', 'Titanic', 'Friends'] },
  { keywords: ['profissão', 'trabalho', 'emprego', 'carreira'], options: ['Médico', 'Professor', 'Astronauta'] },
  { keywords: ['dia', 'semana', 'feriado', 'mês'], options: ['Domingo', 'Sexta', 'Natal'] },
  { keywords: ['objeto', 'bolsa', 'mochila', 'bolso', 'casa', 'quarto'], options: ['Celular', 'Chave', 'Travesseiro'] },
  { keywords: ['superpoder', 'poder', 'herói'], options: ['Voar', 'Invisibilidade', 'Teletransporte'] },
  { keywords: ['medo', 'pavor', 'assusta'], options: ['Barata', 'Altura', 'Escuro'] },
];

const FALLBACK_ANSWERS = ['Café', 'Praia', 'Cachorro', 'Celular', 'Dormir', 'Chocolate'];

export function isBotPlayer(player: Pick<Player, 'player_token'> | null | undefined): boolean {
  return Boolean(player?.player_token?.startsWith(BOT_TOKEN_PREFIX));
}

function generateBotToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${BOT_TOKEN_PREFIX}${crypto.randomUUID()}`;
  }
  return `${BOT_TOKEN_PREFIX}${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

/**
 * Escolhe uma resposta plausível em PT-BR para um bot de teste,
 * variando levemente entre bots para criar disputas de maioria reais
 * e sempre respeitando a palavra proibida (Bico Calado).
 */
export function pickBotAnswer(
  questionText: string,
  forbiddenWord?: string | null,
  botIndex = 0,
  rng: () => number = Math.random
): string {
  const lower = questionText.toLowerCase();
  const matchedTopic = TOPIC_ANSWERS.find((topic) =>
    topic.keywords.some((kw) => lower.includes(kw))
  );

  const pool = matchedTopic ? matchedTopic.options : FALLBACK_ANSWERS;
  const safePool = pool.filter((candidate) => !violatesForbiddenWord(candidate, forbiddenWord));
  const candidates =
    safePool.length > 0
      ? safePool
      : FALLBACK_ANSWERS.filter((c) => !violatesForbiddenWord(c, forbiddenWord));

  if (candidates.length === 0) {
    return 'Segredo';
  }

  // ~65% de chance de escolher a resposta mais óbvia (índice 0) para simular mente de bando
  if (rng() < 0.65) {
    return candidates[0];
  }
  const offset = (botIndex + 1) % candidates.length;
  return candidates[offset];
}

/**
 * Insere bots de teste no banco até atingir `targetPlayerCount` (padrão 3 jogadores),
 * escolhendo pássaros livres da sala.
 */
export async function addTestBotsToRoom(
  roomId: string,
  existingPlayers: Player[],
  targetPlayerCount = 3
): Promise<Player[]> {
  const needed = Math.min(BOT_PROFILES.length, Math.max(0, targetPlayerCount - existingPlayers.length));
  if (needed === 0) return [];

  const supabase = getSupabaseClient();
  const usedBirds = new Set<BirdId>(existingPlayers.map((p) => p.avatar_bird));
  const existingNames = new Set(existingPlayers.map((p) => p.name));

  const rowsToInsert: {
    room_id: string;
    player_token: string;
    name: string;
    avatar_bird: BirdId;
    color: string;
    birds_count: number;
    is_connected: boolean;
  }[] = [];

  for (const profile of BOT_PROFILES) {
    if (rowsToInsert.length >= needed) break;
    if (existingNames.has(profile.name)) continue;

    const chosenBirdId =
      profile.preferredBirds.find((id) => !usedBirds.has(id)) ??
      BIRD_LIST.find((b) => !usedBirds.has(b.id))?.id;

    if (!chosenBirdId) break;
    usedBirds.add(chosenBirdId);
    existingNames.add(profile.name);

    const birdDef = BIRD_LIST.find((b) => b.id === chosenBirdId) ?? BIRD_LIST[0];
    rowsToInsert.push({
      room_id: roomId,
      player_token: generateBotToken(),
      name: profile.name,
      avatar_bird: chosenBirdId,
      color: birdDef.bgColor,
      birds_count: 0,
      is_connected: true,
    });
  }

  if (rowsToInsert.length === 0) return [];

  const { data, error } = await supabase
    .from('players')
    .insert(rowsToInsert)
    .select('*');

  if (error) {
    if (error.code === '23505') {
      throw new Error('Outro jogador acabou de escolher um desses pássaros. Tente adicionar os bots novamente.');
    }
    throw new Error(`Erro ao adicionar bots de teste: ${error.message}`);
  }

  return (data ?? []) as Player[];
}
