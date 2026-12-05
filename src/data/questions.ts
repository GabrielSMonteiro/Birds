import perguntasData from './perguntas.json';

export type QuestionPackId =
  | 'classico'
  | 'brasilidades'
  | 'cultura_pop'
  | 'cotidiano'
  | 'caotico'
  | 'festa_churrasco'
  | 'escritorio'
  | 'anos_2000'
  | 'familia';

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
  {
    id: 'festa_churrasco',
    label: 'Festa & Churrasco',
    shortLabel: 'Churrasco',
    description: 'Picanha, pagode, rolê e resenha de domingo',
  },
  {
    id: 'escritorio',
    label: 'Escritório & Firma',
    shortLabel: 'Firma',
    description: 'Reuniões, café, home office e jargões',
  },
  {
    id: 'anos_2000',
    label: 'Nostalgia & Infância',
    shortLabel: 'Nostalgia',
    description: 'Desenhos, YouTube, jogos clássicos e escola',
  },
  {
    id: 'familia',
    label: 'Família',
    shortLabel: 'Família',
    description: 'Leve e divertida para todas as idades',
  },
];

export const ALL_PACK_IDS: QuestionPackId[] = QUESTION_PACKS.map((p) => p.id);

export const ACTIVE_PACKS_STORAGE_KEY = 'segue_o_bando_active_packs';
const KNOWN_PACKS_STORAGE_KEY = 'segue_o_bando_known_packs';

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
  // +15 Brasilidades
  { id: 201, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Uma frase que toda mãe brasileira já disse.' },
  { id: 202, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor sabor de coxinha ou salgado de padaria.' },
  { id: 203, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Um clássico da TV aberta brasileira.' },
  { id: 204, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Algo que tem em quase toda casa brasileira.' },
  { id: 205, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor sabor de pizza doce de rodízio.' },
  { id: 206, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Um som típico que sempre passa na rua no Brasil.' },
  { id: 207, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Algo que só quem pega ônibus no Brasil entende.' },
  { id: 208, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor acompanhamento para um açaí.' },
  { id: 209, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Uma novela brasileira que todo mundo conhece.' },
  { id: 210, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor produto de feira livre de domingo.' },
  { id: 211, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Uma expressão ou gíria brasileira usada todo dia.' },
  { id: 212, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Um jingle ou música de comercial que todo brasileiro conhece.' },
  { id: 213, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Melhor refrigerante ou bebida tipicamente brasileira.' },
  { id: 214, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Algo clássico de almoço na casa da avó.' },
  { id: 215, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Uma música sertaneja ou pagode que todo mundo sabe cantar.' },

  // +15 Cultura Pop & Internet
  { id: 216, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um aplicativo que você abre sem nem perceber.' },
  { id: 217, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Melhor vilão da cultura pop.' },
  { id: 218, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um jogo de celular que quase todo mundo já viciou.' },
  { id: 219, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Uma série que todo mundo maratonou ou comentou.' },
  { id: 220, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Uma música brasileira que virou trend ou meme na internet.' },
  { id: 221, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um emoji ou figurinha que resolve qualquer conversa.' },
  { id: 222, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um personagem de desenho animado inesquecível.' },
  { id: 223, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Uma música internacional que todo mundo conhece o refrão.' },
  { id: 224, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Algo que dá vergonha alheia nas redes sociais.' },
  { id: 225, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um filme que quase todo mundo já chorou assistindo.' },
  { id: 226, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Uma plataforma de streaming que quase todo mundo usa.' },
  { id: 227, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um super-herói superestimado.' },
  { id: 228, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Uma trilha sonora de filme ou jogo impossível de esquecer.' },
  { id: 229, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Tipo de vídeo que te prende de madrugada na internet.' },
  { id: 230, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Um clássico do cinema que todo mundo finge que já assistiu.' },

  // +15 Caótico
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
  { id: 241, categoria: 'Caótico', category: 'caotico', texto: 'A pior pessoa possível para cruzar na rua quando você está mal vestido.' },
  { id: 242, categoria: 'Caótico', category: 'caotico', texto: 'Algo que ninguém admite fazer quando está sozinho em casa.' },
  { id: 243, categoria: 'Caótico', category: 'caotico', texto: 'Um objeto da sua sala que seria sua arma num apocalipse zumbi.' },
  { id: 244, categoria: 'Caótico', category: 'caotico', texto: 'A pior frase para mandar sem querer no grupo da família.' },
  { id: 245, categoria: 'Caótico', category: 'caotico', texto: 'Se um objeto da sua casa ganhasse vida, qual seria o mais fofoqueiro?' },

  // +25 Perguntas Dinâmicas com {JOGADOR} (distribuídas entre os pacotes existentes)
  { id: 246, categoria: 'Caótico', category: 'caotico', texto: 'Qual superpoder combinaria perfeitamente com {JOGADOR}?' },
  { id: 247, categoria: 'Caótico', category: 'caotico', texto: 'O que {JOGADOR} compraria primeiro se ganhasse na loteria hoje?' },
  { id: 248, categoria: 'Caótico', category: 'caotico', texto: 'Em um filme de terror, qual seria o primeiro erro de {JOGADOR}?' },
  { id: 249, categoria: 'Caótico', category: 'caotico', texto: 'Qual animal de estimação exótico {JOGADOR} teria em casa?' },
  { id: 250, categoria: 'Caótico', category: 'caotico', texto: 'Por qual motivo bobo {JOGADOR} viraria manchete de jornal?' },
  { id: 251, categoria: 'Caótico', category: 'caotico', texto: 'Se {JOGADOR} abrisse um restaurante, qual seria o prato chefe?' },
  { id: 252, categoria: 'Caótico', category: 'caotico', texto: 'Qual profissão alternativa {JOGADOR} exerceria com excelência?' },
  { id: 253, categoria: 'Caótico', category: 'caotico', texto: 'O que não pode faltar na mochila de {JOGADOR} numa ilha deserta?' },
  { id: 254, categoria: 'Caótico', category: 'caotico', texto: 'Qual mentira clássica {JOGADOR} contaria para sair cedo de uma festa?' },
  { id: 255, categoria: 'Caótico', category: 'caotico', texto: 'Se {JOGADOR} entrasse num reality show, quanto tempo duraria?' },
  { id: 256, categoria: 'Cotidiano & Faculdade', category: 'cotidiano', texto: 'O que {JOGADOR} mais esquece em casa quando sai com pressa?' },
  { id: 257, categoria: 'Cotidiano & Faculdade', category: 'cotidiano', texto: 'Qual aplicativo ocupa mais tempo no celular de {JOGADOR}?' },
  { id: 258, categoria: 'Cotidiano & Faculdade', category: 'cotidiano', texto: 'Qual comida {JOGADOR} pediria de madrugada sem pensar duas vezes?' },
  { id: 259, categoria: 'Cotidiano & Faculdade', category: 'cotidiano', texto: 'Qual viagem dos sonhos combina mais com {JOGADOR}?' },
  { id: 260, categoria: 'Cotidiano & Faculdade', category: 'cotidiano', texto: 'O que faz {JOGADOR} perder a paciência em menos de 5 segundos?' },
  { id: 261, categoria: 'Cotidiano & Faculdade', category: 'cotidiano', texto: 'Um presente certeiro para dar no aniversário de {JOGADOR}.' },
  { id: 262, categoria: 'Cotidiano & Faculdade', category: 'cotidiano', texto: 'O que {JOGADOR} costuma fazer no domingo à noite?' },
  { id: 263, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Qual personagem de filme ou desenho é a cara de {JOGADOR}?' },
  { id: 264, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Qual música tocaria quando {JOGADOR} entra em câmera lenta na sala?' },
  { id: 265, categoria: 'Cultura Pop & Internet', category: 'cultura_pop', texto: 'Que tipo de vídeo {JOGADOR} gravaria se virasse influencer?' },
  { id: 266, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Qual sabor de pastel {JOGADOR} pediria na feira de domingo?' },
  { id: 267, categoria: 'Brasilidades', category: 'brasilidades', texto: 'Qual gíria brasileira {JOGADOR} fala sem nem perceber?' },
  { id: 268, categoria: 'Clássico', category: 'classico', texto: 'Se {JOGADOR} fosse um sabor de sorvete, qual seria?' },
  { id: 269, categoria: 'Clássico', category: 'classico', texto: 'Qual esporte olímpico {JOGADOR} teria mais chance de ganhar medalha?' },
  { id: 270, categoria: 'Clássico', category: 'classico', texto: 'Qual animal melhor representa a personalidade de {JOGADOR}?' },

  // =========================================================
  // NOVO PACOTE: Festa & Churrasco (35 perguntas)
  // =========================================================
  { id: 271, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Item que nunca pode faltar num churrasco de respeito.' },
  { id: 272, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Melhor acompanhamento de churrasco além da carne.' },
  { id: 273, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Uma música que levanta todo mundo na festa quando toca.' },
  { id: 274, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'O que acaba primeiro em qualquer churrasco com amigos?' },
  { id: 275, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Um sabor de refrigerante que nunca sobra na festa.' },
  { id: 276, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'A bebida oficial de domingo no sol.' },
  { id: 277, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Algo que o churrasqueiro sempre fala enquanto assa a carne.' },
  { id: 278, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Melhor corte de carne para colocar na grelha.' },
  { id: 279, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Um jogo clássico de mesa ou baralho para jogar na resenha.' },
  { id: 280, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'O que todo mundo leva quando dizem "cada um traz uma coisa"?' },
  { id: 281, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'A melhor comida para curar o cansaço pós-festa.' },
  { id: 282, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Um motivo clássico para alguém ir embora cedo de uma festa.' },
  { id: 283, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Um ritmo musical que anima qualquer churrasco.' },
  { id: 284, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Qual doce de festa infantil desaparece primeiro da mesa?' },
  { id: 285, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Um petisco obrigatório de boteco.' },
  { id: 286, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'O que sempre acontece quando a caixinha Bluetooth fica liberada?' },
  { id: 287, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Qual sabor de bolo de aniversário agrada quase todo mundo?' },
  { id: 288, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Algo que todo mundo esquece de comprar antes da festa começar.' },
  { id: 289, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Melhor tema para uma festa à fantasia.' },
  { id: 290, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'O que fazer quando a chuva cai bem no meio do churrasco?' },
  { id: 291, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Um clássico drink ou batida de festa.' },
  { id: 292, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'O acompanhamento que desaparece primeiro da churrasqueira.' },
  { id: 293, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Algo que sempre sobra na geladeira no dia seguinte da festa.' },
  { id: 294, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Uma música de pagode que todo brasileiro sabe cantar.' },
  { id: 295, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Qual fruta fica incrível na caipirinha ou no suco gelado?' },
  { id: 296, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'A melhor comida típica de festa junina.' },
  { id: 297, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Um tipo de amigo que sempre existe em todo rolê.' },
  { id: 298, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Melhor comida de madrugada depois de voltar da balada.' },
  { id: 299, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Um sinal claro de que a festa já está chegando ao fim.' },
  { id: 300, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Qual sabor de espetinho de rua é imbatível?' },
  { id: 301, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'O que {JOGADOR} sempre faz primeiro quando chega num churrasco?' },
  { id: 302, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Qual função {JOGADOR} assumiria num churrasco da turma?' },
  { id: 303, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Qual música {JOGADOR} colocaria na caixinha de som da festa?' },
  { id: 304, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'Melhor lugar para comemorar um aniversário em grupo.' },
  { id: 305, categoria: 'Festa & Churrasco', category: 'festa_churrasco', texto: 'O que todo convidado leva escondido para casa no final da festa.' },

  // =========================================================
  // NOVO PACOTE: Escritório & Firma (35 perguntas)
  // =========================================================
  { id: 306, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'A frase mais repetida em reuniões online.' },
  { id: 307, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Um jargão corporativo que quase ninguém aguenta mais ouvir.' },
  { id: 308, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'A melhor parte do trabalho em home office.' },
  { id: 309, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'A pior coisa que pode acontecer com a câmera ligada na call.' },
  { id: 310, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O que nunca pode faltar na mesa do escritório.' },
  { id: 311, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Melhor horário do dia no expediente.' },
  { id: 312, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Algo que todo mundo faz na sexta-feira depois das 16h.' },
  { id: 313, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Um clássico lanche da tarde na firma.' },
  { id: 314, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O pior dia da semana para marcar uma reunião às 8h.' },
  { id: 315, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Um benefício corporativo que todo mundo valoriza.' },
  { id: 316, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O que todo mundo finge que leu antes de clicar em "Concordo".' },
  { id: 317, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Algo que some misteriosamente na copa ou geladeira da firma.' },
  { id: 318, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'A desculpa mais clássica para atrasar numa reunião.' },
  { id: 319, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Um som que dá arrepio em quem trabalha no computador.' },
  { id: 320, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O que todo mundo faz quando a internet da empresa cai.' },
  { id: 321, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Melhor lugar para o happy hour depois do expediente.' },
  { id: 322, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Algo que só quem já usou Excel entende.' },
  { id: 323, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O presente clássico de amigo secreto da firma.' },
  { id: 324, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Uma mensagem de bom dia ou despedida clássica no chat do trabalho.' },
  { id: 325, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'A melhor sensação de todas no trabalho.' },
  { id: 326, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O que todo mundo checa primeiro quando abre o computador na segunda.' },
  { id: 327, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Algo que faz uma reunião de 15 minutos virar 1 hora.' },
  { id: 328, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Qual bebida mantém o escritório inteiro funcionando?' },
  { id: 329, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'A roupa oficial da cintura para baixo no home office.' },
  { id: 330, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Um erro clássico ao mandar um e-mail importante.' },
  { id: 331, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O que nunca pode faltar na festa de fim de ano da empresa.' },
  { id: 332, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Uma desculpa clássica para sair da mesa e ir tomar café.' },
  { id: 333, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Qual aba fica escondida aberta enquanto o chefe passa atrás?' },
  { id: 334, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O melhor dia da semana para cair um feriado.' },
  { id: 335, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Um item de papelaria que todo mundo adora usar.' },
  { id: 336, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Qual seria o cargo de {JOGADOR} se a turma abrisse uma startup?' },
  { id: 337, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O que {JOGADOR} faria durante uma reunião que podia ter sido um e-mail?' },
  { id: 338, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Qual brinde da empresa todo funcionário realmente gosta de ganhar?' },
  { id: 339, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'O primeiro pensamento quando chega o aviso "férias aprovadas".' },
  { id: 340, categoria: 'Escritório & Firma', category: 'escritorio', texto: 'Qual ferramenta de trabalho salva vidas todo dia?' },

  // =========================================================
  // PACOTE: Nostalgia & Infância (35 perguntas — geração 18–24+)
  // =========================================================
  { id: 341, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um desenho clássico que passava no Bom Dia & Cia.' },
  { id: 342, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um canal clássico do YouTube brasileiro que marcou sua infância.' },
  { id: 343, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um jogo multiplayer que quase toda a turma já jogou junto.' },
  { id: 344, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um jogo clássico de celular da infância ou adolescência.' },
  { id: 345, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um doce ou salgadinho da infância que traz nostalgia na hora.' },
  { id: 346, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um jogo lendário de PlayStation 2.' },
  { id: 347, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um brinquedo que virou febre na escola.' },
  { id: 348, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um jogo de computador que todo mundo jogava escondido na escola.' },
  { id: 349, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um cantor ou banda brasileira que marcou sua adolescência.' },
  { id: 350, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um filme de comédia que quase todo mundo sabe várias falas.' },
  { id: 351, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma mania ou função marcante do WhatsApp ou Instagram.' },
  { id: 352, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Algo que todo mundo colecionava na infância.' },
  { id: 353, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um jogo clássico de site de navegador da infância.' },
  { id: 354, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma brincadeira clássica do recreio da escola.' },
  { id: 355, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um programa ou quadro de humor brasileiro que todo mundo conhece.' },
  { id: 356, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma trapaça clássica que todo mundo já fez em jogo de videogame.' },
  { id: 357, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma música pop internacional que marcou sua adolescência.' },
  { id: 358, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um item de material escolar que todo mundo queria ter.' },
  { id: 359, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma série adolescente ou novela teen que marcou geração.' },
  { id: 360, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma trend ou desafio antigo da internet que todo mundo lembra.' },
  { id: 361, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Algo que sumiu das casas depois que o streaming chegou.' },
  { id: 362, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um anime que quase todo mundo já assistiu.' },
  { id: 363, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma moda ou estilo da adolescência que hoje dá vergonha alheia.' },
  { id: 364, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um brinde clássico que vinha no salgadinho, cereal ou lanche infantil.' },
  { id: 365, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um jogo de mundo aberto ou sobrevivência que todo mundo conhece.' },
  { id: 366, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma mentira ou lenda em que quase toda criança acreditava.' },
  { id: 367, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um desenho inesquecível do Cartoon Network ou Disney Channel.' },
  { id: 368, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma bronca ou ameaça clássica de professora na escola.' },
  { id: 369, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um som ou áudio famoso de memes brasileiros.' },
  { id: 370, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'O maior drama de dividir o computador ou videogame com a família.' },
  { id: 371, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um youtuber brasileiro muito famoso ou engraçado.' },
  { id: 372, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'O melhor lanche da cantina da escola.' },
  { id: 373, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Um livro ou saga que quase todo jovem já leu ou assistiu.' },
  { id: 374, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Qual brinquedo ou jogo da infância {JOGADOR} ainda jogaria hoje?' },
  { id: 375, categoria: 'Nostalgia & Infância', category: 'anos_2000', texto: 'Uma abertura de desenho ou anime que todo mundo sabe cantar.' },

  // =========================================================
  // NOVO PACOTE: Família (35 perguntas)
  // =========================================================
  { id: 376, categoria: 'Família', category: 'familia', texto: 'Melhor comida de almoço de domingo em família.' },
  { id: 377, categoria: 'Família', category: 'familia', texto: 'Uma sobremesa que agrada avós, pais e crianças.' },
  { id: 378, categoria: 'Família', category: 'familia', texto: 'Melhor filme para assistir com a família inteira no sofá.' },
  { id: 379, categoria: 'Família', category: 'familia', texto: 'Um jogo de tabuleiro clássico de reuniões de família.' },
  { id: 380, categoria: 'Família', category: 'familia', texto: 'O que nunca pode faltar na ceia de Natal.' },
  { id: 381, categoria: 'Família', category: 'familia', texto: 'Melhor sabor de bolo caseiro para o café da tarde.' },
  { id: 382, categoria: 'Família', category: 'familia', texto: 'Um destino perfeito para férias em família.' },
  { id: 383, categoria: 'Família', category: 'familia', texto: 'Algo que sempre acontece quando a família tenta tirar uma foto junto.' },
  { id: 384, categoria: 'Família', category: 'familia', texto: 'Um animal fofo que toda criança pede de presente.' },
  { id: 385, categoria: 'Família', category: 'familia', texto: 'Melhor passeio de fim de semana com a família.' },
  { id: 386, categoria: 'Família', category: 'familia', texto: 'Uma fruta favorita da maioria das pessoas.' },
  { id: 387, categoria: 'Família', category: 'familia', texto: 'A tarefa doméstica que ninguém gosta de fazer.' },
  { id: 388, categoria: 'Família', category: 'familia', texto: 'Algo gostoso de fazer em um dia chuvoso em casa.' },
  { id: 389, categoria: 'Família', category: 'familia', texto: 'Um cheiro de comida que dá água na boca na hora.' },
  { id: 390, categoria: 'Família', category: 'familia', texto: 'Qual sabor de pizza une toda a família sem briga?' },
  { id: 391, categoria: 'Família', category: 'familia', texto: 'Uma brincadeira clássica para jogar em viagem de carro.' },
  { id: 392, categoria: 'Família', category: 'familia', texto: 'O que toda avó sempre oferece quando você visita.' },
  { id: 393, categoria: 'Família', category: 'familia', texto: 'Melhor sabor de suco natural bem gelado.' },
  { id: 394, categoria: 'Família', category: 'familia', texto: 'Um lugar clássico para levar as crianças no feriado.' },
  { id: 395, categoria: 'Família', category: 'familia', texto: 'Um objeto que sempre fica jogado pela sala.' },
  { id: 396, categoria: 'Família', category: 'familia', texto: 'Melhor cor para pintar um quarto aconchegante.' },
  { id: 397, categoria: 'Família', category: 'familia', texto: 'Um super-herói que crianças e adultos conhecem.' },
  { id: 398, categoria: 'Família', category: 'familia', texto: 'Qual estação do ano a maioria prefere?' },
  { id: 399, categoria: 'Família', category: 'familia', texto: 'Algo essencial para levar na mala da praia.' },
  { id: 400, categoria: 'Família', category: 'familia', texto: 'Melhor acompanhamento para comer com pipoca assistindo filme.' },
  { id: 401, categoria: 'Família', category: 'familia', texto: 'Um conto de fadas ou história infantil que todo mundo sabe.' },
  { id: 402, categoria: 'Família', category: 'familia', texto: 'O que costuma sumir sempre na hora de lavar roupa?' },
  { id: 403, categoria: 'Família', category: 'familia', texto: 'Melhor comida de café da manhã de hotel.' },
  { id: 404, categoria: 'Família', category: 'familia', texto: 'Um instrumento musical bonito de ouvir ao vivo.' },
  { id: 405, categoria: 'Família', category: 'familia', texto: 'Uma comida que reúne a família inteira na cozinha.' },
  { id: 406, categoria: 'Família', category: 'familia', texto: 'Qual talento especial {JOGADOR} tem ou deveria ter?' },
  { id: 407, categoria: 'Família', category: 'familia', texto: 'Se {JOGADOR} fosse cozinhar hoje para todo mundo, o que faria?' },
  { id: 408, categoria: 'Família', category: 'familia', texto: 'Um esporte divertido de assistir na televisão.' },
  { id: 409, categoria: 'Família', category: 'familia', texto: 'Melhor presente de Dia das Mães ou Dia dos Pais.' },
  { id: 410, categoria: 'Família', category: 'familia', texto: 'A melhor invenção para facilitar a vida dentro de casa.' },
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
    if (!raw) {
      localStorage.setItem(KNOWN_PACKS_STORAGE_KEY, JSON.stringify(ALL_PACK_IDS));
      return [...ALL_PACK_IDS];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...ALL_PACK_IDS];
    const valid = parsed.filter((id): id is QuestionPackId =>
      ALL_PACK_IDS.includes(id as QuestionPackId)
    );

    // Ativa automaticamente novos pacotes lançados que o usuário ainda não conhecia
    const rawKnown = localStorage.getItem(KNOWN_PACKS_STORAGE_KEY);
    let knownSet: Set<string>;
    if (rawKnown) {
      const parsedKnown = JSON.parse(rawKnown);
      knownSet = new Set(Array.isArray(parsedKnown) ? parsedKnown : []);
    } else {
      knownSet = new Set(['classico', 'brasilidades', 'cultura_pop', 'cotidiano', 'caotico']);
    }

    const newlyAdded = ALL_PACK_IDS.filter((id) => !knownSet.has(id));
    if (newlyAdded.length > 0) {
      const merged = Array.from(new Set([...valid, ...newlyAdded]));
      localStorage.setItem(ACTIVE_PACKS_STORAGE_KEY, JSON.stringify(merged));
      localStorage.setItem(KNOWN_PACKS_STORAGE_KEY, JSON.stringify(ALL_PACK_IDS));
      return merged;
    }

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
      localStorage.setItem(KNOWN_PACKS_STORAGE_KEY, JSON.stringify(ALL_PACK_IDS));
    }
  } catch {
    // ignore storage errors
  }
  return safe;
}
