import {
  ActiveIncident,
  BoatSpec,
  DifficultyTier,
  IncidentType,
  PlayerBoatState,
  WeatherState,
} from '../types/game';

export interface IncidentEvaluationContext {
  player: PlayerBoatState;
  boat: BoatSpec;
  weather: WeatherState;
  tier: DifficultyTier;
  cargoWeightKg: number;
  collidedWithNpc: boolean;
  elapsedSec: number;
  activeIncident: ActiveIncident | null;
}

export function buildIncident(type: IncidentType, elapsedSec: number): ActiveIncident {
  switch (type) {
    case 'panne-moteur':
      return {
        id: `inc-${Date.now()}`,
        type,
        title: 'Panne moteur en mer',
        description: 'Le moteur a calé sous l’effort. Utilisez votre kit de réparation [F] ou demandez assistance.',
        severity: 'critical',
        floodLevel: 0,
        engineDisabled: true,
        steeringDamaged: false,
        timeBeforeWorsenSec: 75,
        createdAtSec: elapsedSec,
      };
    case 'manque-carburant':
      return {
        id: `inc-${Date.now()}`,
        type,
        title: 'Réservoir de carburant vide',
        description: 'Vous êtes à sec de carburant. Passez à la voile ou demandez un remorquage par VHF.',
        severity: 'warning',
        floodLevel: 0,
        engineDisabled: true,
        steeringDamaged: false,
        timeBeforeWorsenSec: 95,
        createdAtSec: elapsedSec,
      };
    case 'voie-eau':
      return {
        id: `inc-${Date.now()}`,
        type,
        title: 'Voie d’eau — le navire prend l’eau',
        description: 'La coque fissure et l’eau monte dans la cale ! Colmatez vite [F] ou appelez les secours.',
        severity: 'critical',
        floodLevel: 24,
        engineDisabled: false,
        steeringDamaged: false,
        timeBeforeWorsenSec: 55,
        createdAtSec: elapsedSec,
      };
    case 'echouement':
      return {
        id: `inc-${Date.now()}`,
        type,
        title: 'Échouement sur haut-fond / récif',
        description: 'La quille a touché le récif. Faites marche arrière doucement ou demandez un remorquage.',
        severity: 'warning',
        floodLevel: 10,
        engineDisabled: false,
        steeringDamaged: true,
        timeBeforeWorsenSec: 65,
        createdAtSec: elapsedSec,
      };
    case 'perte-controle':
      return {
        id: `inc-${Date.now()}`,
        type,
        title: 'Avarie de gouvernail',
        description: 'La barre répond difficilement suite aux chocs. Réparez en mer [F] ou réduisez les gaz.',
        severity: 'warning',
        floodLevel: 0,
        engineDisabled: false,
        steeringDamaged: true,
        timeBeforeWorsenSec: 70,
        createdAtSec: elapsedSec,
      };
    case 'perte-stabilite':
      return {
        id: `inc-${Date.now()}`,
        type,
        title: 'Perte de stabilité dans la houle',
        description: 'La cargaison et les vagues font gîter le bateau. Ralentissez [S/Frein] ou demandez une escorte.',
        severity: 'warning',
        floodLevel: 5,
        engineDisabled: false,
        steeringDamaged: false,
        timeBeforeWorsenSec: 60,
        createdAtSec: elapsedSec,
      };
    case 'passager-blesse':
      return {
        id: `inc-${Date.now()}`,
        type,
        title: 'Passager blessé à bord',
        description: 'Un choc violent a blessé un passager. Rejoignez un port ou appelez Dieudius pour évacuation.',
        severity: 'warning',
        floodLevel: 0,
        engineDisabled: false,
        steeringDamaged: false,
        timeBeforeWorsenSec: 80,
        createdAtSec: elapsedSec,
      };
    case 'tempete':
      return {
        id: `inc-${Date.now()}`,
        type,
        title: 'Pris dans une tempête en mer',
        description: 'Vents violents et creux dangereux ! Mettez le cap vers l’abri le plus proche ou demandez une escorte.',
        severity: 'critical',
        floodLevel: 12,
        engineDisabled: false,
        steeringDamaged: false,
        timeBeforeWorsenSec: 65,
        createdAtSec: elapsedSec,
      };
    case 'collision':
      return {
        id: `inc-${Date.now()}`,
        type,
        title: 'Collision maritime',
        description: 'Impact avec une autre embarcation ! Vérifiez la coque et utilisez un kit de réparation [F].',
        severity: 'critical',
        floodLevel: 16,
        engineDisabled: false,
        steeringDamaged: true,
        timeBeforeWorsenSec: 60,
        createdAtSec: elapsedSec,
      };
    case 'coque-endommagee':
    default:
      return {
        id: `inc-${Date.now()}`,
        type: 'coque-endommagee',
        title: 'Coque gravement endommagée',
        description: 'L’intégrité structurelle est critique. Utilisez un kit [F] ou rejoignez un chantier d’urgence.',
        severity: 'critical',
        floodLevel: 15,
        engineDisabled: false,
        steeringDamaged: false,
        timeBeforeWorsenSec: 60,
        createdAtSec: elapsedSec,
      };
  }
}

/**
 * Evaluates realistic, non-arbitrary incident progression and triggers advance warnings before critical failures.
 */
export function stepPlayerIncident(
  ctx: IncidentEvaluationContext,
  dt: number,
  randSample = Math.random()
): {
  incident: ActiveIncident | null;
  hullDrain: number;
  warningMessage: string | null;
} {
  const { player, boat, weather, tier, cargoWeightKg, collidedWithNpc, elapsedSec, activeIncident } = ctx;
  const hullPct = (player.hull / Math.max(1, boat.maxHull)) * 100;
  let hullDrain = 0;
  let warningMessage: string | null = null;

  // Progress existing incident realistically
  if (activeIncident) {
    const updated = { ...activeIncident };
    updated.timeBeforeWorsenSec = Math.max(0, updated.timeBeforeWorsenSec - dt);

    if (updated.type === 'voie-eau' || updated.floodLevel > 0) {
      const stormMult = weather.level === 'DANGEREUX' ? 1.7 : weather.level === 'DÉFAVORABLE' ? 1.3 : 1.0;
      const speedPush = Math.abs(player.throttle) > 0.7 ? 1.35 : 0.85;
      updated.floodLevel = Math.min(100, updated.floodLevel + dt * 1.45 * stormMult * speedPush);
      if (updated.floodLevel > 45) {
        hullDrain += dt * 1.35;
      }
      if (updated.floodLevel >= 100) {
        hullDrain += 100; // Ship sinks if flooding reaches 100% unresolved
      }
    }

    // Auto-clear fuel empty once refueled
    if (updated.type === 'manque-carburant' && player.fuel > 2) {
      return { incident: null, hullDrain: 0, warningMessage: 'Carburant rétabli : moteur opérationnel.' };
    }

    // Auto-clear storm warning once weather calms
    if (updated.type === 'tempete' && (weather.level === 'FAVORABLE' || weather.level === 'VARIABLE')) {
      return { incident: null, hullDrain: 0, warningMessage: 'La tempête se calme, navigation sécurisée.' };
    }

    return { incident: updated, hullDrain, warningMessage };
  }

  // Trigger realistic incidents only from clear causes (collisions, reef grounding, empty tank, storm, heavy wear)
  if (collidedWithNpc) {
    return {
      incident: buildIncident('collision', elapsedSec),
      hullDrain: 8,
      warningMessage: 'Collision détectée ! Coque et gouvernail touchés.',
    };
  }

  if (boat.maxFuel > 0 && player.fuel <= 0.1 && boat.propulsion === 'motor') {
    return {
      incident: buildIncident('manque-carburant', elapsedSec),
      hullDrain: 0,
      warningMessage: 'Alerte carburant : réservoir vide !',
    };
  }

  if (player.isGrounded && player.speedKnots > 4) {
    return {
      incident: buildIncident(hullPct < 45 ? 'voie-eau' : 'echouement', elapsedSec),
      hullDrain: 0,
      warningMessage: 'Échouement sur haut-fond ! Réduisez les gaz et réparez la coque.',
    };
  }

  if (hullPct < 30) {
    return {
      incident: buildIncident(tier === 'debutant' ? 'coque-endommagee' : 'voie-eau', elapsedSec),
      hullDrain: 0,
      warningMessage: 'Coque critique : risque de voie d’eau ! Utilisez un kit [F] ou rentrez au port.',
    };
  }

  // Higher-tier mechanical/weather risks only under real stress (never artificially in calm beginner seas)
  if (tier !== 'debutant') {
    const overloaded = cargoWeightKg > boat.cargoCapacityKg * 0.92;
    const pushingHard = Math.abs(player.throttle) > 0.88 && hullPct < 75;
    const roughSea = weather.level === 'DANGEREUX' || (weather.level === 'DÉFAVORABLE' && tier !== 'intermediaire');

    if (weather.level === 'DANGEREUX' && (tier === 'avance' || tier === 'expert') && randSample < dt * 0.035) {
      return {
        incident: buildIncident('tempete', elapsedSec),
        hullDrain: 0,
        warningMessage: 'Avis de tempête ! Vagues dangereuses sur votre cap.',
      };
    }

    if (pushingHard && boat.enginePower > 0 && randSample < dt * (tier === 'expert' ? 0.025 : 0.012)) {
      return {
        incident: buildIncident('panne-moteur', elapsedSec),
        hullDrain: 0,
        warningMessage: 'Surchauffe moteur détectée — panne mécanique !',
      };
    }

    if (overloaded && roughSea && randSample < dt * 0.02) {
      return {
        incident: buildIncident('perte-stabilite', elapsedSec),
        hullDrain: 0,
        warningMessage: 'Stabilité compromise par la houle et la charge !',
      };
    }
  }

  return { incident: null, hullDrain: 0, warningMessage: null };
}

export function applyFieldRepairKit(
  player: PlayerBoatState,
  boat: BoatSpec,
  incident: ActiveIncident | null
): {
  nextPlayer: PlayerBoatState;
  nextIncident: ActiveIncident | null;
  repaired: boolean;
  message: string;
} {
  if (player.hull >= boat.maxHull * 0.98 && !incident) {
    return {
      nextPlayer: player,
      nextIncident: incident,
      repaired: false,
      message: 'Le navire est déjà en bon état.',
    };
  }

  const nextHull = Math.min(boat.maxHull, player.hull + Math.round(boat.maxHull * 0.35));
  const nextPlayer = { ...player, hull: nextHull };

  if (incident && incident.type !== 'manque-carburant') {
    return {
      nextPlayer,
      nextIncident: null,
      repaired: true,
      message: `Kit de réparation appliqué : ${incident.title} résolu et coque renforcée !`,
    };
  }

  return {
    nextPlayer,
    nextIncident: incident,
    repaired: true,
    message: `Réparation d’urgence effectuée (+${Math.round(nextHull - player.hull)} coque).`,
  };
}
