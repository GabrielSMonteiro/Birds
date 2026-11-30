import questionsData from '../data/perguntas.json';
import { Question } from '../types';

export const allQuestions: Question[] = questionsData as Question[];

export function getRandomQuestion(usedIds: number[] = []): Question {
  const unused = allQuestions.filter(q => !usedIds.includes(q.id));
  const pool = unused.length > 0 ? unused : allQuestions;
  const randomIndex = Math.floor(Math.random() * pool.length);
  return pool[randomIndex];
}

export function getCategories(): string[] {
  const set = new Set<string>();
  allQuestions.forEach(q => set.add(q.categoria));
  return Array.from(set);
}
