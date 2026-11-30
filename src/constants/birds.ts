import { BirdDef, BirdType } from '../types';

export const BIRDS: Record<BirdType, BirdDef> = {
  tucano: {
    id: 'tucano',
    name: 'Tucano Toco',
    species: 'Ramphastos toco',
    color: '#FF8A00',
    secondaryColor: '#262322',
    description: 'Bico gigante, visão panorâmica.',
    personality: 'Tem o bico maior que a cabeça.'
  },
  arara: {
    id: 'arara',
    name: 'Arara Canindé',
    species: 'Ara ararauna',
    color: '#3B82F6',
    secondaryColor: '#F59E0B',
    description: 'Cores vibrantes e voz estridente.',
    personality: 'Fala pelos cotovelos no bando.'
  },
  bemtevi: {
    id: 'bemtevi',
    name: 'Bem-te-vi',
    species: 'Pitangus sulphuratus',
    color: '#FACC15',
    secondaryColor: '#451A03',
    description: 'Faixa preta e peito amarelo solar.',
    personality: 'Fiscal oficial da vida alheia.'
  },
  pombo: {
    id: 'pombo',
    name: 'Pombo Urbano',
    species: 'Columba livia',
    color: '#94A3B8',
    secondaryColor: '#A855F7',
    description: 'Rei do asfalto e das migalhas.',
    personality: 'Anda balançando o pescoço e comendo farelo.'
  },
  coruja: {
    id: 'coruja',
    name: 'Coruja Buraqueira',
    species: 'Athene cunicularia',
    color: '#B45309',
    secondaryColor: '#FEF3C7',
    description: 'Olhos penetrantes que julgam em silêncio.',
    personality: 'Sabe de tudo antes de todo mundo.'
  },
  flamingo: {
    id: 'flamingo',
    name: 'Flamingo Elegante',
    species: 'Phoenicopterus roseus',
    color: '#F43F5E',
    secondaryColor: '#FFE4E6',
    description: 'Equilíbrio perfeito numa perna só.',
    personality: 'Dramático, chique e extravagante.'
  },
  pinguim: {
    id: 'pinguim',
    name: 'Pinguim de Smoking',
    species: 'Spheniscus magellanicus',
    color: '#1E293B',
    secondaryColor: '#F8FAFC',
    description: 'Traje a rigor para qualquer ocasião.',
    personality: 'Desajeitado na terra, veloz na água.'
  },
  beijaflor: {
    id: 'beijaflor',
    name: 'Beija-flor Esmeralda',
    species: 'Chlorostilbon lucidus',
    color: '#10B981',
    secondaryColor: '#064E3B',
    description: 'Asas a 80 km/h, movido a néctar.',
    personality: 'Hiperativo e acelerado no café.'
  },
  calopsita: {
    id: 'calopsita',
    name: 'Calopsita Rebelde',
    species: 'Nymphicus hollandicus',
    color: '#EAB308',
    secondaryColor: '#F97316',
    description: 'Topete pontudo e bochechas coradas.',
    personality: 'Assuvia o hino nacional às 3h da manhã.'
  },
  galo: {
    id: 'galo',
    name: 'Galo Cantador',
    species: 'Gallus gallus',
    color: '#DC2626',
    secondaryColor: '#D97706',
    description: 'Crista imponente e pontualidade britânica.',
    personality: 'Acorda o bando no grito sem pedir licença.'
  },
  patinho: {
    id: 'patinho',
    name: 'Patinho de Lagoa',
    species: 'Anas platyrhynchos',
    color: '#FBBF24',
    secondaryColor: '#FB923C',
    description: 'Amarelinho fofo, mestre do quá-quá.',
    personality: 'Nadador profissional de banheira.'
  },
  pardal: {
    id: 'pardal',
    name: 'Pardal Esperto',
    species: 'Passer domesticus',
    color: '#78350F',
    secondaryColor: '#D97706',
    description: 'Pequeno, ágil e em todo lugar.',
    personality: 'Simples, direto e segue o bando sempre.'
  }
};

export const BIRD_LIST = Object.values(BIRDS);
