import { getProductById } from '../data/economyData';
import { getLocalityById } from '../data/worldData';
import { awardCareerXp } from '../difficulty/careerProgression';
import { evaluateEarnedDistinctions } from '../difficulty/difficultySystem';
import { applyExpense, applyRevenue } from '../economy/maritimeEconomy';
import { applyRescueSuccessRewards } from '../rescue/rescueRewards';
import {
  ArrivalChecklistItem,
  ArrivalValidationReport,
  BoatSpec,
  DistressEvent,
  Locality,
  PlayerCareerState,
} from '../types/game';
import { deliverClientStopAtPort, getDeliverableStopsAtPort } from './commercialMissionManager';
import { evaluateEarnedMedals, generatePortMissions } from './missionManager';

export interface ArrivalValidationOutcome {
  career: PlayerCareerState;
  report: ArrivalValidationReport;
  rescueCompleted: DistressEvent | null;
}

function getQuantityForCargoRequirement(
  career: PlayerCareerState,
  productId: string,
  preferredOrderId?: string,
  preferredPortId?: string
): number {
  let total = 0;
  for (const item of career.cargo) {
    if (item.productId !== productId) continue;
    if (preferredOrderId && item.orderId === preferredOrderId && item.destinationPortId === preferredPortId) {
      total += item.quantity;
    } else if (!preferredOrderId && !item.orderId) {
      total += item.quantity;
    }
  }
  // Fallback: if tagged count was 0, allow loose cargo of same productId for classic missions
  if (total === 0 && !preferredOrderId) {
    for (const item of career.cargo) {
      if (item.productId === productId) total += item.quantity;
    }
  }
  return total;
}

function consumeMissionCargo(career: PlayerCareerState, productId: string, qty: number): PlayerCareerState {
  let remaining = qty;
  const nextCargo = [];
  for (const item of career.cargo) {
    if (item.productId === productId && !item.orderId && remaining > 0) {
      if (item.quantity > remaining) {
        nextCargo.push({ ...item, quantity: item.quantity - remaining });
        remaining = 0;
      } else {
        remaining -= item.quantity;
      }
      continue;
    }
    nextCargo.push(item);
  }
  if (remaining > 0) {
    // Fallback consume from any entry matching productId if needed
    const finalCargo = [];
    for (const item of nextCargo) {
      if (item.productId === productId && remaining > 0) {
        if (item.quantity > remaining) {
          finalCargo.push({ ...item, quantity: item.quantity - remaining });
          remaining = 0;
        } else {
          remaining -= item.quantity;
        }
        continue;
      }
      finalCargo.push(item);
    }
    return { ...career, cargo: finalCargo };
  }
  return { ...career, cargo: nextCargo };
}

/**
 * Validates all active missions, commercial order stops, and emergency rescues upon arrival at a port,
 * applies rewards or failure consequences automatically, and builds a full structured arrival report.
 */
export function validateAndResolvePortArrival(params: {
  career: PlayerCareerState;
  port: Locality;
  boat: BoatSpec;
  hull: number;
  activeDistress: DistressEvent | null;
}): ArrivalValidationOutcome {
  const { career, port, boat, hull, activeDistress } = params;
  const hullPct = Math.round((hull / Math.max(1, boat.maxHull)) * 100);
  const startLevel = career.careerLevel || 1;

  let nextCareer: PlayerCareerState = { ...career };
  const checklist: ArrivalChecklistItem[] = [];
  const deliveryDetails: string[] = [];
  const failureReasons: string[] = [];

  let grossGourdesEarned = 0;
  let bonusGourdes = 0;
  let penaltyGourdes = 0;
  let totalXpEarned = 0;
  let repDelta = 0;
  let successCount = 0;
  let failedCount = 0;
  let rescueCompleted: DistressEvent | null = null;

  // 1. Mark port visited & charge standard port fee (unless towing emergency rescue)
  const isEmergencyTow = Boolean(activeDistress && activeDistress.phase === 'player-towing');
  const isNewPort = !nextCareer.visitedPortIds.includes(port.id);
  if (isNewPort) {
    nextCareer.visitedPortIds = [...nextCareer.visitedPortIds, port.id];
    const discXp = awardCareerXp(nextCareer, 35);
    nextCareer = discXp.career;
    totalXpEarned += 35;
    deliveryDetails.push(`Nouvelle escale enregistrée : ${port.name} (+35 XP)`);
  }

  const portFee = isEmergencyTow ? 0 : Math.min(nextCareer.gourdes, port.portFeeGourdes);
  if (portFee > 0) {
    nextCareer = applyExpense(nextCareer, 'port-fee', portFee, `Taxe d’escale — ${port.name}`, true).career;
    penaltyGourdes += portFee;
    deliveryDetails.push(`Taxe portuaire (${port.name}) : -${portFee} HTG`);
  }

  // 2. Check emergency rescue tow completion
  if (isEmergencyTow && activeDistress) {
    rescueCompleted = activeDistress;
    nextCareer = applyRescueSuccessRewards(
      { ...nextCareer, cleanMissionsStreak: (nextCareer.cleanMissionsStreak ?? 0) + 1 },
      activeDistress
    );
    const rescueXp = awardCareerXp(nextCareer, 110);
    nextCareer = rescueXp.career;
    grossGourdesEarned += activeDistress.rewardGourdes;
    totalXpEarned += 110;
    repDelta += activeDistress.rewardRep;
    successCount += 1;

    checklist.push({
      label: 'Sauvetage & Mise en sûreté au port',
      detail: `${activeDistress.vesselName} ramené sain et sauf à ${port.name}.`,
      passed: true,
    });
    deliveryDetails.push(`Sauvetage ${activeDistress.vesselName} : +${activeDistress.rewardGourdes} HTG`);
  }

  // 3. Validate commercial order stops targeting THIS port
  const deliverableStops = getDeliverableStopsAtPort(nextCareer, port.id);
  for (const { order, stop } of deliverableStops) {
    const portOk = stop.destinationPortId === port.id;
    const loadedOk = order.loadedAtOrigin === true;
    const deadlineOk = !order.deadlineSec || order.elapsedSec <= order.deadlineSec;

    const missingItems: string[] = [];
    for (const reqItem of stop.items) {
      const prod = getProductById(reqItem.productId);
      const onboardQty = getQuantityForCargoRequirement(nextCareer, reqItem.productId, order.id, port.id);
      if (onboardQty < reqItem.quantity) {
        missingItems.push(`${prod?.name || reqItem.productId} (${onboardQty}/${reqItem.quantity})`);
      }
    }
    const qtyOk = missingItems.length === 0;

    checklist.push({
      label: `Port & Client (${stop.clientName})`,
      detail: `Arrivé à ${port.name} (Cat. ${port.portCategory})`,
      passed: portOk,
    });
    checklist.push({
      label: `Marchandises & Quantités (${stop.clientName})`,
      detail: qtyOk && loadedOk ? 'Cargaison complète et conforme en cale.' : `Manquant : ${missingItems.join(', ') || 'non chargée à l’origine'}`,
      passed: qtyOk && loadedOk,
    });
    if (order.deadlineSec) {
      checklist.push({
        label: 'Respect du délai commercial',
        detail: deadlineOk ? `Livré dans les temps (${Math.round(order.elapsedSec)}s / ${order.deadlineSec}s)` : 'Délai contractuel dépassé.',
        passed: deadlineOk,
      });
    }

    if (portOk && loadedOk && qtyOk && deadlineOk) {
      const deliv = deliverClientStopAtPort(nextCareer, port.id, order.id, stop.stopId);
      if (deliv.ok) {
        // Record base payout cleanly in financial ledger without double-counting
        nextCareer = applyRevenue(
          {
            ...deliv.career,
            gourdes: Math.max(0, deliv.career.gourdes - deliv.payoutGourdes),
            totalProfitGourdes: Math.max(0, deliv.career.totalProfitGourdes - deliv.payoutGourdes),
          },
          'revenue',
          deliv.payoutGourdes,
          `Livraison ${deliv.clientName} (${port.name})`,
          order.id
        );
        grossGourdesEarned += deliv.payoutGourdes;
        totalXpEarned += deliv.xpEarned;
        repDelta += deliv.repEarned;
        nextCareer.cleanMissionsStreak = (nextCareer.cleanMissionsStreak ?? 0) + 1;

        if (hullPct >= 85) {
          const cleanBonus = Math.round(deliv.payoutGourdes * 0.1);
          if (cleanBonus > 0) {
            nextCareer = applyRevenue(
              nextCareer,
              'revenue',
              cleanBonus,
              `Prime navigation sans avarie — ${deliv.clientName}`,
              order.id
            );
            bonusGourdes += cleanBonus;
            deliveryDetails.push(`Bonus navigation soignée (+10%) : +${cleanBonus} HTG`);
          }
        }

        const itemSummary = stop.items
          .map((it) => `${it.quantity}× ${getProductById(it.productId)?.name || it.productId}`)
          .join(', ');
        deliveryDetails.push(`${stop.clientName} : ${itemSummary} (+${deliv.payoutGourdes} HTG)`);
        successCount += 1;
      }
    } else {
      // Failed commercial contract stop
      failedCount += 1;
      const reason = !loadedOk
        ? `La cargaison pour ${stop.clientName} n’avait pas été chargée au port de départ.`
        : !qtyOk
          ? `Marchandises ou quantités insuffisantes pour ${stop.clientName} : ${missingItems.join(', ')}.`
          : `Délai de livraison dépassé pour ${stop.clientName}.`;
      failureReasons.push(reason);

      const fine = Math.min(nextCareer.gourdes, 220);
      if (fine > 0) {
        nextCareer = applyExpense(nextCareer, 'penalty', fine, `Pénalité contrat manqué — ${stop.clientName}`, true).career;
        penaltyGourdes += fine;
        deliveryDetails.push(`Pénalité contractuelle (${stop.clientName}) : -${fine} HTG`);
      }

      nextCareer = {
        ...nextCareer,
        cargo: nextCareer.cargo.filter((c) => c.orderId !== order.id),
        commercialOrders: nextCareer.commercialOrders.map((o) =>
          o.id === order.id ? { ...o, status: 'failed' } : o
        ),
        failedCommercialOrders: (nextCareer.failedCommercialOrders ?? 0) + 1,
        cleanMissionsStreak: 0,
        reputation: Math.max(0, nextCareer.reputation - 12),
      };
      repDelta -= 12;
    }
  }

  // 4. Validate classic transport missions targeting THIS port
  const portMissions = nextCareer.activeMissions.filter(
    (m) => m.status !== 'completed' && m.status !== 'failed' && m.category === 'transport' && m.targetPortId === port.id
  );
  for (const m of portMissions) {
    const portOk = m.targetPortId === port.id;
    const deadlineOk = !m.deadlineSec || m.elapsedSec <= m.deadlineSec;
    let cargoOk = true;
    let cargoDetail = m.passengersCount
      ? `${m.passengersCount} passagers & colis de bord conformes.`
      : 'Expédition maritime conforme.';

    if (m.requiredProductId && m.requiredQuantity && m.requiredQuantity > 0) {
      const prod = getProductById(m.requiredProductId);
      const qtyOnboard = getQuantityForCargoRequirement(nextCareer, m.requiredProductId);
      cargoOk = qtyOnboard >= m.requiredQuantity;
      cargoDetail = cargoOk
        ? `${m.requiredQuantity}× ${prod?.name || m.requiredProductId} livrés avec succès.`
        : `${prod?.name || m.requiredProductId} manquant (${qtyOnboard}/${m.requiredQuantity} en cale).`;
    }

    checklist.push({
      label: `Destination (${m.title})`,
      detail: `Arrivée confirmée à ${port.name}`,
      passed: portOk,
    });
    checklist.push({
      label: m.requiredProductId ? 'Cargaison demandée & Quantité' : 'Objectif de traversée',
      detail: cargoDetail,
      passed: cargoOk,
    });
    if (m.deadlineSec) {
      checklist.push({
        label: 'Délai de mission',
        detail: deadlineOk ? `Arrivée dans les temps (${Math.round(m.elapsedSec)}s / ${m.deadlineSec}s)` : 'Délai de livraison expiré.',
        passed: deadlineOk,
      });
    }

    if (portOk && deadlineOk && cargoOk) {
      if (m.requiredProductId && m.requiredQuantity && m.requiredQuantity > 0) {
        nextCareer = consumeMissionCargo(nextCareer, m.requiredProductId, m.requiredQuantity);
      }
      const xpReward = m.rewardXp ?? 65 + Math.round(m.rewardGourdes * 0.04);
      const baseNext: PlayerCareerState = {
        ...nextCareer,
        activeMissions: nextCareer.activeMissions.filter((am) => am.id !== m.id),
        completedMissionsCount: nextCareer.completedMissionsCount + 1,
        cleanMissionsStreak: (nextCareer.cleanMissionsStreak ?? 0) + 1,
        reputation: nextCareer.reputation + m.rewardRep,
      };
      nextCareer = applyRevenue(baseNext, 'revenue', m.rewardGourdes, `Mission : ${m.title}`);
      grossGourdesEarned += m.rewardGourdes;
      repDelta += m.rewardRep;

      if (hullPct >= 85) {
        const safeBonus = 150;
        nextCareer = applyRevenue(nextCareer, 'revenue', safeBonus, `Prime accostage sûr (${port.name})`);
        bonusGourdes += safeBonus;
        deliveryDetails.push(`Bonus accostage sans avarie : +${safeBonus} HTG`);
      }

      const xpRes = awardCareerXp(nextCareer, xpReward);
      nextCareer = xpRes.career;
      totalXpEarned += xpReward;
      deliveryDetails.push(`${m.title} : +${m.rewardGourdes} HTG`);
      successCount += 1;
    } else {
      failedCount += 1;
      const reason = !cargoOk
        ? `Mission « ${m.title} » échouée : ${cargoDetail}`
        : `Mission « ${m.title} » échouée : délai expiré (${Math.round(m.elapsedSec)}s > ${m.deadlineSec}s).`;
      failureReasons.push(reason);

      const fine = Math.min(nextCareer.gourdes, 180);
      if (fine > 0) {
        nextCareer = applyExpense(nextCareer, 'penalty', fine, `Pénalité mission échouée — ${m.title}`, true).career;
        penaltyGourdes += fine;
        deliveryDetails.push(`Pénalité d’échec : -${fine} HTG`);
      }
      nextCareer = {
        ...nextCareer,
        activeMissions: nextCareer.activeMissions.filter((am) => am.id !== m.id),
        cleanMissionsStreak: 0,
        reputation: Math.max(0, nextCareer.reputation - 10),
      };
      repDelta -= 10;
    }
  }

  // Update medals, distinctions & logbook
  nextCareer.earnedMedalIds = evaluateEarnedMedals(nextCareer);
  nextCareer.earnedDistinctionIds = evaluateEarnedDistinctions(nextCareer);

  const outcome: ArrivalValidationReport['outcome'] =
    failedCount > 0 ? 'failed' : successCount > 0 ? 'success' : 'docked';

  const netGourdesDelta = grossGourdesEarned + bonusGourdes - penaltyGourdes;
  const leveledUp = (nextCareer.careerLevel || 1) > startLevel;
  const newLevelTitle = leveledUp
    ? `${nextCareer.careerLevel}/15`
    : undefined;

  // Suggest next mission or remaining commercial stop
  const remainingStop = (nextCareer.commercialOrders || [])
    .filter((o) => o.status === 'in-transit')
    .flatMap((o) => o.stops)
    .find((s) => !s.delivered);
  const nextMissionHint = remainingStop
    ? `Prochaine escale en cale : ${remainingStop.clientName} à ${remainingStop.destinationPortName}`
    : (() => {
        const nextPortMissions = generatePortMissions(port.id, nextCareer);
        const m = nextPortMissions[0];
        const destName = m?.targetPortId ? getLocalityById(m.targetPortId)?.name : m?.targetZoneName;
        return m ? `Disponible à ${port.name} : ${m.title}${destName ? ` (${destName})` : ''}` : undefined;
      })();

  if (outcome === 'success') {
    nextCareer.logbook = [
      {
        id: `log-arr-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'mission',
        summary: `Accostage & livraison réussie à ${port.name} (${netGourdesDelta >= 0 ? '+' : ''}${netGourdesDelta} HTG · +${totalXpEarned} XP).`,
        gourdesDelta: netGourdesDelta,
      },
      ...nextCareer.logbook.slice(0, 49),
    ];
  } else if (outcome === 'failed') {
    nextCareer.logbook = [
      {
        id: `log-fail-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'incident',
        summary: `Mission échouée à ${port.name} : ${failureReasons[0] || 'Conditions non remplies.'}`,
        gourdesDelta: netGourdesDelta,
      },
      ...nextCareer.logbook.slice(0, 49),
    ];
  }

  const headline =
    outcome === 'success'
      ? 'MISSION RÉUSSIE !'
      : outcome === 'failed'
        ? 'MISSION ÉCHOUÉE'
        : 'ACCOSTAGE TERMINÉ';

  const summary =
    outcome === 'success'
      ? `Toutes les vérifications d'arrivée à ${port.name} sont conformes. Vos gains et votre progression ont été crédités.`
      : outcome === 'failed'
        ? failureReasons[0] || `Les conditions essentielles de livraison à ${port.name} n'ont pas été respectées.`
        : `Votre navire est amarré en sécurité au quai de ${port.name}.`;

  return {
    career: nextCareer,
    rescueCompleted,
    report: {
      portId: port.id,
      portName: port.name,
      portIsland: port.island,
      arrivalMessage: `Vous êtes arrivé à ${port.name}. Accostage terminé !`,
      outcome,
      headline,
      summary,
      checklist,
      deliveryDetails,
      bonusGourdes,
      penaltyGourdes,
      netGourdesDelta,
      xpEarned: totalXpEarned,
      repDelta,
      leveledUp,
      newLevelTitle,
      newCareerLevel: nextCareer.careerLevel,
      failureReason: failureReasons.length > 0 ? failureReasons.join(' ') : undefined,
      nextMissionHint,
    },
  };
}
