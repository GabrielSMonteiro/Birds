import perguntasData from '../data/perguntas.json';

export type QuestionItem = {
  id: number;
  categoria: string;
  texto: string;
};

export const ALL_QUESTIONS: QuestionItem[] = perguntasData as QuestionItem[];

/**
 * Sorteia uma pergunta aleatória ainda não utilizada na sala.
 * Caso todas as 200 perguntas já tenham sido usadas, reinicia o baralho automaticamente.
 */
export function pickRandomQuestion(usedIds: number[] = []): {
  question: QuestionItem;
  nextUsedIds: number[];
} {
  const usedSet = new Set(usedIds);
  const available = ALL_QUESTIONS.filter((q) => !usedSet.has(q.id));

  const shouldReset = available.length === 0;
  const pool = shouldReset ? ALL_QUESTIONS : available;
  const baseUsed = shouldReset ? [] : usedIds;

  const randomIndex = Math.floor(Math.random() * pool.length);
  const question = pool[randomIndex];

  return {
    question,
    nextUsedIds: [...baseUsed, question.id],
  };
}
