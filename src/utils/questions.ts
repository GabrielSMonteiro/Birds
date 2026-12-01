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
