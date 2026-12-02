import { getLocalityById } from '../data/worldData';
import { DistressEvent } from '../types/game';

export type RescueMethodOption = {
  id: 'remorquage' | 'evacuation' | 'mecanique';
  label: string;
  description: string;
  requiresPortReturn: boolean;
};

export function getAvailableRescueMethods(event: DistressEvent): RescueMethodOption[] {
  const portName = getLocalityById(event.nearestPortId)?.name || event.localityName;

  if (event.incidentType === 'passager-blesse') {
    return [
      {
        id: 'evacuation',
        label: 'Évacuer les passagers à bord',
        description: `Transférez les ${event.peopleOnBoard} personnes à bord et rejoignez le port de ${portName}.`,
        requiresPortReturn: true,
      },
      {
        id: 'remorquage',
        label: 'Remorquer le navire entier',
        description: `Prenez le navire en remorque physique jusqu’au port de ${portName}.`,
        requiresPortReturn: true,
      },
    ];
  }

  if (event.incidentType === 'panne-moteur' || event.incidentType === 'manque-carburant' || event.incidentType === 'collision') {
    return [
      {
        id: 'remorquage',
        label: `Remorquer vers ${portName}`,
        description: `Amarrez le câble de remorque et ramenez ${event.vesselName} jusqu’au quai de ${portName}.`,
        requiresPortReturn: true,
      },
      {
        id: 'mecanique',
        label: 'Assistance mécanique sur place',
        description: 'Réparez la panne en pleine mer avec votre trousse à outils (-1 kit si disponible).',
        requiresPortReturn: false,
      },
    ];
  }

  return [
    {
      id: 'remorquage',
      label: `Remorquer vers ${portName}`,
      description: `Remorquez l’embarcation jusqu’à l’abri portuaire de ${portName}.`,
      requiresPortReturn: true,
    },
    {
      id: 'evacuation',
      label: 'Transférer l’équipage',
      description: `Secourez les ${event.peopleOnBoard} personnes à bord et débarquez-les à ${portName}.`,
      requiresPortReturn: true,
    },
    {
      id: 'mecanique',
      label: 'Colmatage d’urgence sur zone',
      description: 'Stabilisez le navire sur place pour qu’il reprenne sa route.',
      requiresPortReturn: false,
    },
  ];
}

export function stepDistressTimer(event: DistressEvent, dt: number): {
  next: DistressEvent;
  timedOut: boolean;
} {
  if (event.phase === 'resolved' || event.phase === 'failed') {
    return { next: event, timedOut: false };
  }

  // Slow timer slightly while player is actively towing safely toward port
  const rate = event.phase === 'player-towing' ? 0.45 : event.phase === 'incoming' ? 0.55 : 1.0;
  const remaining = Math.max(0, event.timeRemainingSec - dt * rate);
  const hullDecay = event.weatherLevel === 'DANGEREUX' ? 0.45 : event.weatherLevel === 'DÉFAVORABLE' ? 0.22 : 0.1;

  const next: DistressEvent = {
    ...event,
    timeRemainingSec: remaining,
    vesselHullPct: Math.max(5, event.vesselHullPct - dt * hullDecay),
  };

  return {
    next,
    timedOut: remaining <= 0,
  };
}
