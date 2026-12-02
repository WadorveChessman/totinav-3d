import { CAPTAIN_DISTINCTIONS } from '../data/economyData';
import { DifficultyTier, PlayerCareerState, WeatherLevel } from '../types/game';

export interface DifficultyProfile {
  tier: DifficultyTier;
  label: string;
  description: string;
  weatherRiskFactor: number;
  incidentProbabilityScale: number;
  distressIntervalSec: number;
  rewardMultiplier: number;
  cargoDemandScale: number;
}

export function getCaptainDifficultyTier(career: PlayerCareerState): DifficultyTier {
  if (career.reputation >= 900 || career.completedMissionsCount >= 16) {
    return 'expert';
  }
  if (career.reputation >= 400 || career.completedMissionsCount >= 8) {
    return 'avance';
  }
  if (career.reputation >= 120 || career.completedMissionsCount >= 3) {
    return 'intermediaire';
  }
  return 'debutant';
}

export function getDifficultyProfile(tier: DifficultyTier): DifficultyProfile {
  switch (tier) {
    case 'debutant':
      return {
        tier: 'debutant',
        label: 'Débutant',
        description: 'Traversées côtières calmes, faibles risques, apprentissage progressif du pilotage.',
        weatherRiskFactor: 0.35,
        incidentProbabilityScale: 0.25,
        distressIntervalSec: 75,
        rewardMultiplier: 1.0,
        cargoDemandScale: 1.0,
      };
    case 'intermediaire':
      return {
        tier: 'intermediaire',
        label: 'Intermédiaire',
        description: 'Traversées plus longues, météo variable, délais serrés et usure mécanique.',
        weatherRiskFactor: 0.75,
        incidentProbabilityScale: 0.75,
        distressIntervalSec: 58,
        rewardMultiplier: 1.25,
        cargoDemandScale: 1.3,
      };
    case 'avance':
      return {
        tier: 'avance',
        label: 'Avancé',
        description: 'Haute mer, navigation nocturne, cargaisons précieuses, avaries et risques d’échouement.',
        weatherRiskFactor: 1.15,
        incidentProbabilityScale: 1.1,
        distressIntervalSec: 46,
        rewardMultiplier: 1.55,
        cargoDemandScale: 1.6,
      };
    case 'expert':
      return {
        tier: 'expert',
        label: 'Expert',
        description: 'Tempêtes intenses, sauvetages complexes, pannes combinées et enjeux majeurs.',
        weatherRiskFactor: 1.45,
        incidentProbabilityScale: 1.35,
        distressIntervalSec: 38,
        rewardMultiplier: 1.9,
        cargoDemandScale: 2.0,
      };
  }
}

export function evaluateWeatherDangerScore(weather: WeatherLevel, isNight: boolean): number {
  const base =
    weather === 'DANGEREUX' ? 0.9 : weather === 'DÉFAVORABLE' ? 0.55 : weather === 'VARIABLE' ? 0.25 : 0.08;
  return Math.min(1, base + (isNight ? 0.15 : 0));
}

export function evaluateEarnedDistinctions(career: PlayerCareerState): string[] {
  const earned = new Set(career.earnedDistinctionIds || []);

  if (career.cleanMissionsStreak >= 3) {
    earned.add('dist-capitaine-prudent');
  }
  if (career.rescuesCount >= 5) {
    earned.add('dist-expert-sauvetage');
  }
  if (career.totalDistanceNm >= 30 && career.visitedPortIds.length >= 8) {
    earned.add('dist-maitre-traversees');
  }
  const avgTrust =
    ((career.captainTrust?.['cap-wildin'] ?? 0) +
      (career.captainTrust?.['cap-willy'] ?? 0) +
      (career.captainTrust?.['cap-dieudius'] ?? 0)) /
    3;
  if (avgTrust >= 30 && career.rescuesCount >= 2) {
    earned.add('dist-heros-mer');
  }
  if (career.reputation >= 400) {
    earned.add('dist-navigateur-experimente');
  }

  return CAPTAIN_DISTINCTIONS.map((d) => d.id).filter((id) => earned.has(id));
}
