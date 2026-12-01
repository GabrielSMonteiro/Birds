import perguntasData from './perguntas.json';

export type QuestionPackId =
  | 'classico'
  | 'brasilidades'
  | 'cultura_pop'
  | 'cotidiano'
  | 'caotico';

export interface QuestionPackDef {
  id: QuestionPackId;
  label: string;
  shortLabel: string;
  description: string;
}

export const QUESTION_PACKS: QuestionPackDef[] = [
  {
    id: 'classico',
    label: 'Clássico',
    shortLabel: 'Clássico',
    description: 'Perguntas universais de maioria',
  },
  {
    id: 'brasilidades',
    label: 'Brasilidades',
    shortLabel: 'Brasilidades',
    description: 'Comida, TV, costumes e expressões BR',
  },
  {
    id: 'cultura_pop',
    label: 'Cultura Pop & Internet',
    shortLabel: 'Cultura Pop',
    description: 'Memes, filmes, músicas, jogos e redes',
  },
  {
    id: 'cotidiano',
    label: 'Cotidiano & Faculdade',
    shortLabel: 'Cotidiano',
    description: 'Perrengues diários, estudos e rolês',
  },
  {
    id: 'caotico',
    label: 'Caótico',
    shortLabel: 'Caótico',
    description: 'Dilemas absurdos e debates na mesa',
  },
];

export const ALL_PACK_IDS: QuestionPackId[] = QUESTION_PACKS.map((p) => p.id);

export const ACTIVE_PACKS_STORAGE_KEY = 'segue_o_bando_active_packs';

export interface StandardQuestion {
  id: number;
  categoria: string;
  category: QuestionPackId;
  texto: string;
}

interface RawJsonQuestion {
  id: number;
  categoria: string;
  texto: string;
}

// IDs de "Esportes, lazer e festas" que representam fortemente cultura brasileira
const BRASILIDADES_EXTRA_IDS = new Set([152, 153, 157, 159, 161, 164, 167, 168, 173, 175]);

function classifyLegacyQuestion(raw: RawJsonQuestion): QuestionPackId {
  switch (raw.categoria) {
    case 'Comida e bebida':
      return 'brasilidades';
    case 'Cultura pop, filmes, séries e jogos':
      return 'cultura_pop';
    case 'Sobrevivência, hipóteses e "E se..."':
      return 'caotico';
    case 'Cotidiano e vida moderna':
    case 'Escola, trabalho e infância':
      return 'cotidiano';
    case 'Esportes, lazer e festas':
      return BRASILIDADES_EXTRA_IDS.has(raw.id) ? 'brasilidades' : 'classico';
    case 'Animais e natureza':
    case 'Viagens, lugares e cultura geral':
    default:
      return 'classico';
  }
}

const EXTRA_QUESTIONS: StandardQuestion[] = [
  // +15 Brasilidades (total >= 45)
  { id: 201, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Uma frase que toda mãe brasileira já disse.' },
  { id: 202, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor sabor de coxinha ou salgado de padaria.' },
  { id: 203, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Um clássico da TV aberta brasileira.' },
  { id: 204, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Algo que tem em quase toda casa brasileira.' },
  { id: 205, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor sabor de pizza doce de rodízio.' },
  { id: 206, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Um meme brasileiro que nunca envelhece.' },
  { id: 207, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Algo que só quem pega ônibus no Brasil entende.' },
  { id: 208, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor acompanhamento para um açaí.' },
  { id: 209, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Uma novela brasileira que todo mundo conhece.' },
  { id: 210, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor produto de feira livre de domingo.' },
  { id: 211, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Uma expressão ou gíria brasileira usada todo dia.' },
  { id: 212, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Um comercial antigo ou jingle que grudou na cabeça.' },
  { id: 213, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor refrigerante ou bebida tipicamente brasileira.' },
  { id: 214, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Algo clássico de almoço na casa da avó.' },
  { id: 215, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Uma música sertaneja ou pagode que todo mundo sabe cantar.' },

  // +15 Cultura Pop & Internet (total = 40)
  { id: 216, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um aplicativo que você abre sem nem perceber.' },
  { id: 217, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Melhor vilão da cultura pop.' },
  { id: 218, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um jogo de videogame que marcou gerações.' },
  { id: 219, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Uma série que todo mundo maratonou ou comentou.' },
  { id: 220, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Melhor animação da Pixar ou Disney.' },
  { id: 221, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um emoji ou figurinha que resolve qualquer conversa.' },
  { id: 222, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um personagem de desenho animado inesquecível.' },
  { id: 223, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Uma música internacional que todo mundo conhece o refrão.' },
  { id: 224, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Algo que dá vergonha alheia nas redes sociais.' },
  { id: 225, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um filme que quase todo mundo já chorou assistindo.' },
  { id: 226, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Melhor console de videogame de todos os tempos.' },
  { id: 227, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um super-herói superestimado ou clássico demais.' },
  { id: 228, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Uma trilha sonora de filme ou jogo impossível de esquecer.' },
  { id: 229, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Tipo de vídeo que te prende de madrugada na internet.' },
  { id: 230, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um clássico do cinema que todo mundo finge que já assistiu.' },

  // +15 Caótico (total = 40)
  { id: 231, categoria: 'Caótico', category: 'caotico', texto: 'Um crime leve que quase todo mundo já cometeu.' },
  { id: 232, categoria: 'Caótico', category: 'caotico', texto: 'A pior desculpa para furar um rolê de última hora.' },
  { id: 233, categoria: 'Caótico', category: 'caotico', texto: 'Um animal que você acha que venceria no mano a mano.' },
  { id: 234, categoria: 'Caótico', category: 'caotico', texto: 'Algo completamente normal de dia mas assustador às 3 da manhã.' },
  { id: 235, categoria: 'Caótico', category: 'caotico', texto: 'A pior coisa para ouvir do dentista durante o procedimento.' },
  { id: 236, categoria: 'Caótico', category: 'caotico', texto: 'Se você ganhasse 1 milhão hoje, qual seria a primeira compra inútil?' },
  { id: 237, categoria: 'Caótico', category: 'caotico', texto: 'Um poder mágico meio bobo mas extremamente útil.' },
  { id: 238, categoria: 'Caótico', category: 'caotico', texto: 'A pior comida para levar na marmita em um ônibus lotado.' },
  { id: 239, categoria: 'Caótico', category: 'caotico', texto: 'Algo que instantaneamente acaba com um primeiro encontro.' },
  { id: 240, categoria: 'Caótico', category: 'caotico', texto: 'Uma teoria da conspiração engraçada ou absurda.' },
  { id: 241, categoria: 'Caótico', category: 'caotico', texto: 'O pior lugar possível para acabar a bateria do celular.' },
  { id: 242, categoria: 'Caótico', category: 'caotico', texto: 'Algo que ninguém admite fazer quando está sozinho em casa.' },
  { id: 243, categoria: 'Caótico', category: 'caotico', texto: 'Um objeto da sua sala que seria sua arma num apocalipse zumbi.' },
  { id: 244, categoria: 'Caótico', category: 'caotico', texto: 'A pior frase para mandar sem querer no grupo da família.' },
  { id: 245, categoria: 'Caótico', category: 'caotico', texto: 'Se os animais falassem, qual seria o mais fofoqueiro?' },
];

export const STANDARD_QUESTIONS: StandardQuestion[] = [
  ...(perguntasData as RawJsonQuestion[]).map((raw) => ({
    ...raw,
    category: classifyLegacyQuestion(raw),
  })),
  ...EXTRA_QUESTIONS,
];

export const PACK_COUNTS: Record<QuestionPackId, number> = ALL_PACK_IDS.reduce(
  (acc, packId) => {
    acc[packId] = STANDARD_QUESTIONS.filter((q) => q.category === packId).length;
    return acc;
  },
  {} as Record<QuestionPackId, number>
);

export function getActiveQuestionPacks(): QuestionPackId[] {
  try {
    if (typeof localStorage === 'undefined') return [...ALL_PACK_IDS];
    const raw = localStorage.getItem(ACTIVE_PACKS_STORAGE_KEY);
    if (!raw) return [...ALL_PACK_IDS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...ALL_PACK_IDS];
    const valid = parsed.filter((id): id is QuestionPackId =>
      ALL_PACK_IDS.includes(id as QuestionPackId)
    );
    return valid.length > 0 ? Array.from(new Set(valid)) : [...ALL_PACK_IDS];
  } catch {
    return [...ALL_PACK_IDS];
  }
}

export function setActiveQuestionPacks(packs: QuestionPackId[]): QuestionPackId[] {
  const valid = Array.from(
    new Set(packs.filter((id) => ALL_PACK_IDS.includes(id)))
  );
  const safe = valid.length > 0 ? valid : [...ALL_PACK_IDS];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ACTIVE_PACKS_STORAGE_KEY, JSON.stringify(safe));
    }
  } catch {
    // ignore storage errors
  }
  return safe;
}
