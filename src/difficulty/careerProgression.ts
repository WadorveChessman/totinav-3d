import { CareerLevelDef, PlayerCareerState, VesselSizeClass } from '../types/game';

/**
 * 15 niveaux de progression professionnelle de TÒTINAV 6.6.6 :
 * Du niveau 1 (Apprenti marin) au niveau 15 (Légende maritime).
 */
export const CAREER_LEVELS: CareerLevelDef[] = [
  {
    level: 1,
    title: 'Apprenti marin',
    minXp: 0,
    minRep: 0,
    maxBoatSizeClass: 'petit',
    unlocksSummary: 'Débarcadères côtiers (Catégorie A), petits canots & missions simples',
  },
  {
    level: 2,
    title: 'Matelot côtier',
    minXp: 150,
    minRep: 30,
    maxBoatSizeClass: 'petit',
    unlocksSummary: 'Grande Chaloupe Motorisée & livraisons alimentaires locales',
  },
  {
    level: 3,
    title: 'Timonier du canal',
    minXp: 360,
    minRep: 70,
    maxBoatSizeClass: 'moyen',
    unlocksSummary: 'Ports locaux (Catégorie B) & produits cosmétiques/commerciaux',
  },
  {
    level: 4,
    title: 'Patron d’embarcation',
    minXp: 650,
    minRep: 120,
    maxBoatSizeClass: 'moyen',
    unlocksSummary: 'Bateau de Transport Commercial & contrats multi-escales (2 clients)',
  },
  {
    level: 5,
    title: 'Marin confirmé',
    minXp: 1050,
    minRep: 190,
    maxBoatSizeClass: 'moyen',
    unlocksSummary: 'Navigation avancée vers Jean-Rabel, Môle & Saint-Louis-du-Nord',
  },
  {
    level: 6,
    title: 'Capitaine de cabotage',
    minXp: 1550,
    minRep: 280,
    maxBoatSizeClass: 'grand',
    unlocksSummary: 'Bateau Cargo Côtier, grands ports (Catégorie C) & matériaux lourds',
  },
  {
    level: 7,
    title: 'Commandant marchand',
    minXp: 2150,
    minRep: 380,
    maxBoatSizeClass: 'grand',
    unlocksSummary: 'Contrats multi-clients régionaux (3 clients) & bonus de marge commerciale',
  },
  {
    level: 8,
    title: 'Navigateur expert',
    minXp: 2900,
    minRep: 500,
    maxBoatSizeClass: 'grand',
    unlocksSummary: 'Bateau Polyvalent de Marchandises & liaisons longues jusqu’au Cap-Haïtien',
  },
  {
    level: 9,
    title: 'Maître des côtes',
    minXp: 3800,
    minRep: 640,
    maxBoatSizeClass: 'grand',
    unlocksSummary: 'Routes expresses à haute valeur & primes de fidélité clients',
  },
  {
    level: 10,
    title: 'Capitaine de flotte',
    minXp: 4850,
    minRep: 800,
    maxBoatSizeClass: 'grand',
    unlocksSummary: 'Gestion avancée de flotte & commandes prioritaires de gros tonnage',
  },
  {
    level: 11,
    title: 'Armateur maritime',
    minXp: 6100,
    minRep: 980,
    maxBoatSizeClass: 'fret-lourd',
    unlocksSummary: 'Bateau de Transport Lourd (Fret lourd) & grands contrats industriels',
  },
  {
    level: 12,
    title: 'Grand négociant des mers',
    minXp: 7600,
    minRep: 1180,
    maxBoatSizeClass: 'fret-lourd',
    unlocksSummary: 'Ristournes portuaires & commandes stratégiques Inter-Départements',
  },
  {
    level: 13,
    title: 'Commandant de fret',
    minXp: 9400,
    minRep: 1400,
    maxBoatSizeClass: 'fret-lourd',
    unlocksSummary: 'Grand Navire de Fret (18 000 kg / 68 m³) — tonnage maximal du jeu',
  },
  {
    level: 14,
    title: 'Maître navigateur d’Haïti',
    minXp: 11500,
    minRep: 1650,
    maxBoatSizeClass: 'fret-lourd',
    unlocksSummary: 'Contrôle complet du réseau Nord & Nord-Ouest et contrats prestige',
  },
  {
    level: 15,
    title: 'Légende maritime',
    minXp: 14000,
    minRep: 2000,
    maxBoatSizeClass: 'fret-lourd',
    unlocksSummary: 'Statut suprême de TÒTINAV 6.6.6 — Maîtrise absolue de Wout Lanmè',
  },
];

export function getCareerLevelDef(level: number): CareerLevelDef {
  const clamped = Math.max(1, Math.min(15, Math.floor(level)));
  return CAREER_LEVELS[clamped - 1] || CAREER_LEVELS[0];
}

export function getCareerLevelForXp(xp: number): CareerLevelDef {
  let current = CAREER_LEVELS[0];
  for (const def of CAREER_LEVELS) {
    if (xp >= def.minXp) {
      current = def;
    }
  }
  return current;
}

export function getNextCareerLevelDef(level: number): CareerLevelDef | null {
  if (level >= 15) return null;
  return CAREER_LEVELS[level] || null;
}

export function getCareerXpProgressPct(xp: number): number {
  const cur = getCareerLevelForXp(xp);
  const next = getNextCareerLevelDef(cur.level);
  if (!next) return 100;
  const span = Math.max(1, next.minXp - cur.minXp);
  return Math.max(0, Math.min(100, Math.round(((xp - cur.minXp) / span) * 100)));
}

export function getUnlockedBoatSizeClassForLevel(level: number): VesselSizeClass {
  return getCareerLevelDef(level).maxBoatSizeClass;
}

export function awardCareerXp(
  career: PlayerCareerState,
  deltaXp: number
): { career: PlayerCareerState; leveledUp: boolean; newLevel: CareerLevelDef } {
  const nextXp = Math.max(0, (career.xp ?? 0) + Math.max(0, Math.round(deltaXp)));
  const prevLevel = career.careerLevel || getCareerLevelForXp(career.xp ?? 0).level;
  const newDef = getCareerLevelForXp(nextXp);
  const leveledUp = newDef.level > prevLevel;

  return {
    career: {
      ...career,
      xp: nextXp,
      careerLevel: newDef.level,
    },
    leveledUp,
    newLevel: newDef,
  };
}
