import { DistressEvent, VhfRadioLog } from '../types/game';

export function createVhfEntry(
  sender: string,
  message: string,
  urgent = false,
  channel = 'CH 16 · Urgence'
): VhfRadioLog {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return {
    id: `vhf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    channel,
    sender,
    message,
    timestamp: `${hh}:${mm}`,
    urgent,
  };
}

export function formatCaptainDispatchTransmission(
  captainId: string,
  captainName: string,
  accepted: boolean,
  reason?: string,
  etaSec?: number
): VhfRadioLog {
  if (!accepted) {
    if (captainId === 'cap-willy') {
      return createVhfEntry(
        captainName,
        reason || '« Ici Willy, je suis actuellement en mission et trop éloigné. Je ne peux pas intervenir immédiatement. »',
        false,
        'CH 16 · Trafic'
      );
    }
    return createVhfEntry(
      captainName,
      reason || `« Ici ${captainName}, impossible d’intervenir dans ces conditions : mon navire ne peut pas atteindre la zone à temps. »`,
      false,
      'CH 16 · Trafic'
    );
  }

  if (captainId === 'cap-wildin') {
    return createVhfEntry(
      captainName,
      `« Ici Wildin, j’ai reçu votre appel. Je mets le cap sur la zone (arrivée estimée ${Math.round((etaSec ?? 25))} s). Tenez bon ! »`,
      true
    );
  }
  if (captainId === 'cap-dieudius') {
    return createVhfEntry(
      captainName,
      `« Ici Dieudius, intervention d’urgence engagée. Je fonce vers la position signalée (${Math.round(etaSec ?? 25)} s). »`,
      true
    );
  }
  return createVhfEntry(
    captainName,
    `« Ici ${captainName}, j’ai capté le Mayday sur le canal 16. En route vers la zone (${Math.round(etaSec ?? 25)} s) ! »`,
    true
  );
}

export function formatRescueCompletionTransmission(
  captainName: string,
  event: DistressEvent,
  portName: string,
  succeeded: boolean
): VhfRadioLog {
  if (succeeded) {
    return createVhfEntry(
      captainName,
      `« ${event.vesselName} est en sécurité au port de ${portName}. Les ${event.peopleOnBoard} passagers sont sains et saufs ! »`,
      false,
      'CH 16 · Rapport'
    );
  }
  return createVhfEntry(
    captainName,
    `« Alerte : l’intervention pour ${event.vesselName} près de ${event.localityName} a échoué face aux conditions maritimes. »`,
    true,
    'CH 16 · Urgence'
  );
}
