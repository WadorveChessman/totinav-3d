import { MedalDef, RankDef, TradeProduct } from '../types/game';

/**
 * Les 15 produits commerciaux officiels du marché maritime haïtien.
 */
export const TRADE_PRODUCTS: TradeProduct[] = [
  { id: 'poisson', name: 'Poisson frais', unit: 'caisse', weightKg: 25, basePrice: 420, category: 'Pêche' },
  { id: 'langouste', name: 'Langouste royale', unit: 'caisse', weightKg: 18, basePrice: 1150, isRare: true, category: 'Pêche' },
  { id: 'riz', name: 'Riz national', unit: 'sac', weightKg: 50, basePrice: 680, category: 'Vivres' },
  { id: 'farine', name: 'Farine & Vivres', unit: 'sac', weightKg: 45, basePrice: 590, category: 'Vivres' },
  { id: 'banane', name: 'Bananes plantains', unit: 'régime', weightKg: 30, basePrice: 310, category: 'Vivres' },
  { id: 'mangue', name: 'Mangues Francique', unit: 'panier', weightKg: 22, basePrice: 280, category: 'Vivres' },
  { id: 'cafe', name: 'Café torréfié du Nord', unit: 'sac', weightKg: 35, basePrice: 940, category: 'Vivres' },
  { id: 'cacao', name: 'Cacao d’Anse-à-Foleur', unit: 'sac', weightKg: 35, basePrice: 890, category: 'Vivres' },
  { id: 'canne', name: 'Canne & Sirop', unit: 'bidon', weightKg: 28, basePrice: 460, category: 'Vivres' },
  { id: 'rhum', name: 'Rhum Barbancourt', unit: 'caisse', weightKg: 20, basePrice: 1380, isRare: true, category: 'Précieux' },
  { id: 'sel', name: 'Sel marin naturel', unit: 'sac', weightKg: 40, basePrice: 240, category: 'Matériaux' },
  { id: 'charbon', name: 'Charbon & Bois sec', unit: 'sac', weightKg: 38, basePrice: 350, category: 'Matériaux' },
  { id: 'bois', name: 'Bois de construction', unit: 'lot', weightKg: 90, basePrice: 760, category: 'Matériaux' },
  { id: 'materiaux', name: 'Matériaux & Outillage', unit: 'caisse', weightKg: 75, basePrice: 980, category: 'Matériaux' },
  { id: 'artisanat', name: 'Artisanat & Tissus', unit: 'lot', weightKg: 24, basePrice: 820, category: 'Artisanat' },
];

/**
 * Les 7 rangs professionnels de carrière maritime.
 */
export const CAREER_RANKS: RankDef[] = [
  { level: 1, title: 'Moussaillon du Canal', minRep: 0 },
  { level: 2, title: 'Matelot de la Tortue', minRep: 60 },
  { level: 3, title: 'Timonier Côtier', minRep: 150 },
  { level: 4, title: 'Patron de Chaloupe', minRep: 300 },
  { level: 5, title: 'Capitaine Marchand', minRep: 550 },
  { level: 6, title: 'Maître Navigateur du Nord', minRep: 900 },
  { level: 7, title: 'Amiral de TÒTINAV', minRep: 1400 },
];

/**
 * Les 9 médailles officielles du passeport maritime.
 */
export const CAREER_MEDALS: MedalDef[] = [
  {
    id: 'medal-premiere-traversee',
    name: 'Traversée du Canal',
    description: 'Première liaison réussie entre l’Île de la Tortue et la Grande Terre.',
    conditionText: 'Visiter au moins 2 ports sur les 2 rives',
  },
  {
    id: 'medal-explorateur-12',
    name: 'Cartographe des 12 Ports',
    description: 'A accosté dans chacune des 12 localités maritimes.',
    conditionText: 'Visiter les 12 localités',
  },
  {
    id: 'medal-commercant',
    name: 'Négociant des Côtes',
    description: 'Bénéfices cumulés dépassant 15 000 Gourdes.',
    conditionText: 'Atteindre 15 000 HTG de profit commercial',
  },
  {
    id: 'medal-sauveteur',
    name: 'Étoile du Sauvetage',
    description: 'A porté secours aux équipages et capitaines en détresse.',
    conditionText: 'Réussir 3 missions de secours',
  },
  {
    id: 'medal-pecheur',
    name: 'Maître des Bancs',
    description: 'Pêche abondante ramenée des eaux profondes.',
    conditionText: 'Capturer 300 kg de poissons',
  },
  {
    id: 'medal-armateur',
    name: 'Armateur de Flotte',
    description: 'Possède au moins 4 navires dans son garage personnel.',
    conditionText: 'Posséder 4 bateaux',
  },
  {
    id: 'medal-voile-pure',
    name: 'Souffle des Alizés',
    description: 'A parcouru les eaux à bord du Voilier 2 ou d’un voilier.',
    conditionText: 'Posséder le Voilier 2 et parcourir 15 MN',
  },
  {
    id: 'medal-decouvreur',
    name: 'Éclaireur des Criques',
    description: 'A exploré toutes les zones cachées et criques secrètes.',
    conditionText: 'Découvrir les 4 zones d’exploration',
  },
  {
    id: 'medal-legende',
    name: 'Légende de Wout Lanmè',
    description: 'Reconnu parmi les plus grands capitaines avec les SuperStars.',
    conditionText: 'Accomplir 10 missions et atteindre le rang 5',
  },
];

export const CAPTAIN_DISTINCTIONS: MedalDef[] = [
  {
    id: 'dist-capitaine-prudent',
    name: 'Capitaine prudent',
    description: 'A enchaîné 3 missions réussies sans avarie ni accident en mer.',
    conditionText: '3 missions consécutives sans accident',
  },
  {
    id: 'dist-expert-sauvetage',
    name: 'Expert du sauvetage',
    description: 'Interventions de secours réussies lors d’appels VHF critiques.',
    conditionText: 'Réussir 5 opérations de sauvetage',
  },
  {
    id: 'dist-maitre-traversees',
    name: 'Maître des traversées',
    description: 'A parcouru le Canal de la Tortue et les côtes du Nord sur de longues distances.',
    conditionText: 'Parcourir 30 MN et visiter 8 ports',
  },
  {
    id: 'dist-heros-mer',
    name: 'Héros de la mer',
    description: 'Reconnu par Wildin, Willy et Dieudius pour son courage face à la tempête.',
    conditionText: 'Confiance ≥ 30 avec les capitaines & 2 sauvetages VHF',
  },
  {
    id: 'dist-navigateur-experimente',
    name: 'Navigateur expérimenté',
    description: 'A atteint le niveau avancé/expert avec maîtrise complète du navire.',
    conditionText: 'Atteindre 400 de réputation maritime',
  },
];

export function getProductById(id: string): TradeProduct | undefined {
  return TRADE_PRODUCTS.find((p) => p.id === id);
}

export function getRankForRep(rep: number): RankDef {
  let current = CAREER_RANKS[0];
  for (const r of CAREER_RANKS) {
    if (rep >= r.minRep) current = r;
  }
  return current;
}
