import {
  STANDARD_QUESTIONS,
  type QuestionPackId,
  type StandardQuestion,
} from '../data/questions';

export type QuestionItem = {
  id: number;
  categoria: string;
  texto: string;
  category?: QuestionPackId;
};

export const ALL_QUESTIONS: StandardQuestion[] = STANDARD_QUESTIONS;

/**
 * Sorteia uma pergunta aleatória ainda não utilizada na sala,
 * respeitando opcionalmente os pacotes temáticos ativos.
 */
export function pickRandomQuestion(
  usedIds: number[] = [],
  activePacks?: QuestionPackId[]
): {
  question: QuestionItem;
  nextUsedIds: number[];
} {
  const packSet = activePacks && activePacks.length > 0 ? new Set(activePacks) : null;
  const scoped = packSet
    ? ALL_QUESTIONS.filter((q) => packSet.has(q.category))
    : ALL_QUESTIONS;
  const basePool = scoped.length > 0 ? scoped : ALL_QUESTIONS;

  const usedSet = new Set(usedIds);
  const available = basePool.filter((q) => !usedSet.has(q.id));

  const shouldReset = available.length === 0;
  const pool = shouldReset ? basePool : available;
  const baseUsed = shouldReset ? [] : usedIds;

  const randomIndex = Math.floor(Math.random() * pool.length);
  const question = pool[randomIndex];

  return {
    question,
    nextUsedIds: [...baseUsed, question.id],
  };
}
