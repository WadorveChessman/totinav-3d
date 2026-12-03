import { SaveFileV6 } from '../types/game';
import { getBoatById } from '../data/boatsData';
import { resolvePortIdAlias } from '../data/worldData';
import { getCareerLevelForXp } from '../difficulty/careerProgression';

export const SAVE_STORAGE_KEY = 'totinav_666_save';
export const LEGACY_KEYS = ['totinav_save', 'totinav_v5_save', 'totinav_career'];
export const LEGACY_BACKUP_KEY = 'totinav_legacy_backup';

export function createDefaultSave(): SaveFileV6 {
  return {
    version: '6.6.6',
    savedAt: new Date().toISOString(),
    timeOfDayHours: 9.25, // Clear tropical morning light in Canal de la Tortue
    weatherLevel: 'FAVORABLE',
    graphicsQuality: 'moyen',
    playerPos: {
      x: 42,
      z: -52, // Open water right outside Basse-Terre (Île de la Tortue) facing South across the channel
      heading: Math.PI,
      fuel: 120,
      hull: 120,
    },
    career: {
      captainName: 'Capitaine Tòti',
      language: 'fr',
      profileCreated: false,
      tutorialCompleted: false,
      beginnerAssist: true,
      gourdes: 4200,
      reputation: 40,
      xp: 0,
      careerLevel: 1,
      ownedBoatIds: ['kanot-vwal-1', 'chaloupe-1'],
      activeBoatId: 'chaloupe-1',
      boatCustomizations: {},
      fleetHealth: {
        'kanot-vwal-1': { hull: 100, fuel: 0, wearPct: 0 },
        'chaloupe-1': { hull: 120, fuel: 120, wearPct: 0 },
      },
      cargo: [],
      commercialOrders: [],
      completedCommercialOrders: 0,
      failedCommercialOrders: 0,
      visitedPortIds: ['basse-terre'],
      discoveredZoneIds: [],
      earnedMedalIds: [],
      earnedDistinctionIds: [],
      activeMissions: [],
      completedMissionsCount: 0,
      rescuesCount: 0,
      failedRescuesCount: 0,
      cleanMissionsStreak: 0,
      repairKits: 2,
      captainTrust: {
        'cap-wildin': 10,
        'cap-willy': 10,
        'cap-dieudius': 10,
      },
      fishCaughtKg: 0,
      totalDistanceNm: 0,
      totalProfitGourdes: 0,
      totalLossGourdes: 0,
      hasInsurance: false,
      fishingGearLevel: 1,
      financialLedger: [],
      logbook: [
        {
          id: 'log-init',
          timestamp: new Date().toISOString(),
          type: 'career',
          summary: 'Prise de commandement à Basse-Terre (Île de la Tortue) — Canal de la Tortue.',
        },
      ],
    },
    activeDistress: null,
  };
}

export function normalizeSaveV6(raw: SaveFileV6): SaveFileV6 {
  const def = createDefaultSave();
  const hasExistingProgress =
    (raw.career.totalDistanceNm ?? 0) > 0.4 ||
    (raw.career.completedMissionsCount ?? 0) > 0 ||
    (raw.career.captainName && raw.career.captainName !== 'Capitaine Tòti');

  const resolvedVisited = Array.isArray(raw.career.visitedPortIds)
    ? Array.from(new Set(raw.career.visitedPortIds.map(resolvePortIdAlias)))
    : def.career.visitedPortIds;

  const inferredXp =
    typeof raw.career.xp === 'number'
      ? Math.max(0, raw.career.xp)
      : Math.max(0, Math.round((raw.career.reputation ?? 0) * 6));
  const computedLevel = getCareerLevelForXp(inferredXp).level;
  const careerLevel =
    typeof raw.career.careerLevel === 'number'
      ? Math.max(computedLevel, Math.min(15, raw.career.careerLevel))
      : computedLevel;

  return {
    ...def,
    ...raw,
    career: {
      ...def.career,
      ...raw.career,
      language: raw.career.language === 'ht' ? 'ht' : 'fr',
      profileCreated:
        typeof raw.career.profileCreated === 'boolean' ? raw.career.profileCreated : Boolean(hasExistingProgress),
      tutorialCompleted:
        typeof raw.career.tutorialCompleted === 'boolean'
          ? raw.career.tutorialCompleted
          : (raw.career.totalDistanceNm ?? 0) > 0.5,
      beginnerAssist: typeof raw.career.beginnerAssist === 'boolean' ? raw.career.beginnerAssist : true,
      xp: inferredXp,
      careerLevel,
      visitedPortIds: resolvedVisited,
      commercialOrders: Array.isArray(raw.career.commercialOrders) ? raw.career.commercialOrders : [],
      completedCommercialOrders:
        typeof raw.career.completedCommercialOrders === 'number' ? raw.career.completedCommercialOrders : 0,
      failedCommercialOrders:
        typeof raw.career.failedCommercialOrders === 'number' ? raw.career.failedCommercialOrders : 0,
      financialLedger: Array.isArray(raw.career.financialLedger) ? raw.career.financialLedger : [],
      fleetHealth:
        raw.career.fleetHealth && typeof raw.career.fleetHealth === 'object'
          ? raw.career.fleetHealth
          : def.career.fleetHealth,
      earnedDistinctionIds: Array.isArray(raw.career.earnedDistinctionIds) ? raw.career.earnedDistinctionIds : [],
      failedRescuesCount: typeof raw.career.failedRescuesCount === 'number' ? raw.career.failedRescuesCount : 0,
      cleanMissionsStreak: typeof raw.career.cleanMissionsStreak === 'number' ? raw.career.cleanMissionsStreak : 0,
      repairKits: typeof raw.career.repairKits === 'number' ? raw.career.repairKits : 2,
      captainTrust:
        raw.career.captainTrust && typeof raw.career.captainTrust === 'object'
          ? { ...def.career.captainTrust, ...raw.career.captainTrust }
          : { ...def.career.captainTrust },
    },
    activeDistress: raw.activeDistress ?? null,
  };
}

export function validateSaveObject(raw: unknown): raw is SaveFileV6 {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== '6.6.6') return false;
  if (!obj.career || typeof obj.career !== 'object') return false;
  const career = obj.career as Record<string, unknown>;
  if (typeof career.gourdes !== 'number' || typeof career.activeBoatId !== 'string') return false;
  if (!Array.isArray(career.ownedBoatIds) || career.ownedBoatIds.length === 0) return false;
  if (!obj.playerPos || typeof obj.playerPos !== 'object') return false;
  return true;
}

/**
 * Migrates older TÒTINAV save structures into TÒTINAV 6.6.6 without deleting or overwriting legacy backups.
 */
export function migrateLegacySave(raw: Record<string, unknown>): {
  migrated: SaveFileV6 | null;
  warning?: string;
} {
  try {
    const base = createDefaultSave();
    const money =
      typeof raw.gourdes === 'number'
        ? raw.gourdes
        : typeof raw.money === 'number'
          ? raw.money
          : typeof raw.argent === 'number'
            ? raw.argent
            : base.career.gourdes;

    const rep =
      typeof raw.reputation === 'number'
        ? raw.reputation
        : typeof raw.xp === 'number'
          ? raw.xp
          : base.career.reputation;

    const xp = typeof raw.xp === 'number' ? Math.max(0, raw.xp) : Math.max(0, Math.round(rep * 6));
    const careerLevel = getCareerLevelForXp(xp).level;

    const boatId = typeof raw.activeBoatId === 'string' ? getBoatById(raw.activeBoatId).id : base.career.activeBoatId;
    const owned = Array.isArray(raw.ownedBoatIds)
      ? raw.ownedBoatIds.filter((x): x is string => typeof x === 'string')
      : [boatId];

    const migrated: SaveFileV6 = {
      ...base,
      savedAt: new Date().toISOString(),
      career: {
        ...base.career,
        captainName: typeof raw.captainName === 'string' ? raw.captainName : base.career.captainName,
        profileCreated: true,
        gourdes: Math.max(0, money),
        reputation: Math.max(0, rep),
        xp,
        careerLevel,
        activeBoatId: boatId,
        ownedBoatIds: owned.length > 0 ? owned : ['kanot-vwal-1'],
        visitedPortIds: Array.isArray(raw.visitedPortIds)
          ? Array.from(new Set(raw.visitedPortIds.filter((x): x is string => typeof x === 'string').map(resolvePortIdAlias)))
          : base.career.visitedPortIds,
        logbook: [
          {
            id: `log-mig-${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'career',
            summary: 'Ancienne sauvegarde migrée avec succès vers TÒTINAV 6.6.6.',
          },
          ...base.career.logbook,
        ],
      },
    };
    return { migrated };
  } catch {
    return {
      migrated: null,
      warning: 'Impossible de convertir certaines anciennes données ; le fichier original a été conservé intact.',
    };
  }
}

export function loadSaveFromStorage(storage: Pick<Storage, 'getItem' | 'setItem'> | null): {
  save: SaveFileV6;
  migrationMessage?: string;
} {
  if (!storage) return { save: createDefaultSave() };

  try {
    const existing = storage.getItem(SAVE_STORAGE_KEY);
    if (existing) {
      const parsed = JSON.parse(existing);
      if (validateSaveObject(parsed)) {
        return { save: normalizeSaveV6(parsed) };
      }
    }

    for (const legacyKey of LEGACY_KEYS) {
      const rawLegacy = storage.getItem(legacyKey);
      if (rawLegacy) {
        storage.setItem(LEGACY_BACKUP_KEY, rawLegacy);
        const parsedLegacy = JSON.parse(rawLegacy);
        if (parsedLegacy && typeof parsedLegacy === 'object') {
          const { migrated, warning } = migrateLegacySave(parsedLegacy as Record<string, unknown>);
          if (migrated) {
            storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(migrated));
            return {
              save: migrated,
              migrationMessage: 'Ancienne sauvegarde détectée, sauvegardée et migrée vers TÒTINAV 6.6.6.',
            };
          }
          return { save: createDefaultSave(), migrationMessage: warning };
        }
      }
    }
  } catch {
    return { save: createDefaultSave() };
  }

  return { save: createDefaultSave() };
}

export function persistSaveToStorage(
  save: SaveFileV6,
  storage: Pick<Storage, 'setItem'> | null
): boolean {
  if (!storage) return false;
  try {
    const payload: SaveFileV6 = {
      ...save,
      savedAt: new Date().toISOString(),
    };
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function exportSaveAsJson(save: SaveFileV6): string {
  return JSON.stringify({ ...save, savedAt: new Date().toISOString() }, null, 2);
}

export function importSaveFromJson(jsonText: string): {
  ok: boolean;
  save?: SaveFileV6;
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonText);
    if (validateSaveObject(parsed)) {
      return { ok: true, save: normalizeSaveV6(parsed) };
    }
    if (parsed && typeof parsed === 'object') {
      const { migrated, warning } = migrateLegacySave(parsed as Record<string, unknown>);
      if (migrated) return { ok: true, save: migrated };
      return { ok: false, error: warning || 'Format de sauvegarde incompatible.' };
    }
    return { ok: false, error: 'Fichier JSON invalide.' };
  } catch {
    return { ok: false, error: 'Le fichier JSON est corrompu ou illisible.' };
  }
}
