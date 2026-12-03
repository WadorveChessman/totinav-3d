import { CommercialOrder, LoadingProcessState } from '../types/game';

export function startLoadingProcess(
  order: CommercialOrder,
  portId: string
): LoadingProcessState {
  const totalItems = Math.max(
    1,
    order.stops.reduce((sum, s) => sum + s.items.reduce((a, it) => a + it.quantity, 0), 0)
  );
  return {
    active: true,
    mode: 'loading',
    portId,
    orderId: order.id,
    progress: 0.05,
    totalItems,
    completedItems: 0,
    message: `Chargement de ${order.title} en cours (${order.totalWeightKg} kg)...`,
  };
}

export function startUnloadingProcess(
  orderId: string,
  portId: string,
  clientName: string,
  totalItems: number
): LoadingProcessState {
  const safeTotal = Math.max(1, totalItems);
  return {
    active: true,
    mode: 'unloading',
    portId,
    orderId,
    clientName,
    progress: 0.05,
    totalItems: safeTotal,
    completedItems: 0,
    message: `Déchargement pour ${clientName} en cours...`,
  };
}

export function stepLoadingProcess(
  state: LoadingProcessState,
  dtSec: number,
  durationSec = 2.6
): LoadingProcessState {
  if (!state.active) return state;
  const nextProgress = Math.min(1, state.progress + Math.max(0.02, dtSec) / durationSec);
  const completedItems = Math.round(nextProgress * state.totalItems);
  const done = nextProgress >= 1;

  return {
    ...state,
    active: !done,
    progress: nextProgress,
    completedItems,
    message: done
      ? state.mode === 'loading'
        ? 'Chargement terminé — Navire prêt à appareiller !'
        : `Déchargement terminé pour ${state.clientName || 'le client'} !`
      : state.message,
  };
}
