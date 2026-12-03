import { TRADE_PRODUCTS, getProductById } from '../data/economyData';
import { LOCALITIES, getLocalityById } from '../data/worldData';
import { awardCareerXp } from '../difficulty/careerProgression';
import { canFitCargoInBoat } from '../economy/cargoManager';
import { canVesselDockAtPort } from '../ports/dockingManager';
import {
  BoatSpec,
  CargoItem,
  CommercialClient,
  CommercialOrder,
  CommercialStop,
  Locality,
  PlayerCareerState,
} from '../types/game';

/**
 * Clients commerciaux nommés répartis entre l'Île de la Tortue et la Grande Terre.
 */
export const COMMERCIAL_CLIENTS: CommercialClient[] = [
  { id: 'cli-jean-robert', name: 'Quincaillerie Jean-Robert', sector: 'Quincaillerie', homePortId: 'port-de-paix' },
  { id: 'cli-super-nord', name: 'Supermarché du Nord', sector: 'Alimentation', homePortId: 'cap-haitien' },
  { id: 'cli-la-perle', name: 'Pharmacie & Cosmétiques La Perle', sector: 'Cosmétique', homePortId: 'basse-terre' },
  { id: 'cli-depot-tortuga', name: 'Dépôt Alimentaire Tortuga', sector: 'Alimentation', homePortId: 'basse-terre' },
  { id: 'cli-coop-borgne', name: 'Coopérative Agricole Borgne', sector: 'Agro-Commerce', homePortId: 'borgne' },
  { id: 'cli-batiment-cap', name: 'Entreprise Bâtiment Cap-Haïtien', sector: 'Quincaillerie', homePortId: 'cap-haitien' },
  { id: 'cli-comptoir-pdp', name: 'Comptoir Commercial Port-de-Paix', sector: 'Distribution', homePortId: 'port-de-paix' },
  { id: 'cli-etoile-sl', name: 'Boutique Étoile Saint-Louis', sector: 'Distribution', homePortId: 'saint-louis-du-nord' },
  { id: 'cli-marchand-jr', name: 'Entrepôt Jean-Rabel', sector: 'Alimentation', homePortId: 'jean-rabel' },
  { id: 'cli-rade-mole', name: 'Comptoir du Môle-Saint-Nicolas', sector: 'Distribution', homePortId: 'mole-saint-nicolas' },
  { id: 'cli-cayonne-fruits', name: 'Marché Tropical Cayonne', sector: 'Agro-Commerce', homePortId: 'cayonne' },
  { id: 'cli-macon-quai', name: 'Dépôt Maritime Pointe-Maçon', sector: 'Distribution', homePortId: 'pointe-macon' },
];

function computeOrderTotals(stops: CommercialStop[], origin: Locality, boat?: BoatSpec): {
  totalWeightKg: number;
  totalVolumeM3: number;
  estimatedFuelCost: number;
  estimatedPortFees: number;
  totalRewardGourdes: number;
} {
  let totalWeightKg = 0;
  let totalVolumeM3 = 0;
  let totalRewardGourdes = 0;
  let totalRouteUnits = 0;
  let estimatedPortFees = origin.portFeeGourdes;

  let prevX = origin.x;
  let prevZ = origin.z;

  for (const stop of stops) {
    const dest = getLocalityById(stop.destinationPortId);
    if (dest) {
      totalRouteUnits += Math.hypot(dest.x - prevX, dest.z - prevZ);
      estimatedPortFees += dest.portFeeGourdes;
      prevX = dest.x;
      prevZ = dest.z;
    }
    totalRewardGourdes += stop.payoutGourdes;
    for (const it of stop.items) {
      const prod = getProductById(it.productId);
      if (prod) {
        totalWeightKg += prod.weightKg * it.quantity;
        totalVolumeM3 += prod.volumeM3 * it.quantity;
      }
    }
  }

  const nm = totalRouteUnits * 0.025;
  const fuelRate = boat && boat.maxFuel > 0 ? 18 : 0;
  const estimatedFuelCost = Math.round(nm * fuelRate);

  return {
    totalWeightKg: Math.round(totalWeightKg * 10) / 10,
    totalVolumeM3: Math.round(totalVolumeM3 * 100) / 100,
    estimatedFuelCost,
    estimatedPortFees,
    totalRewardGourdes,
  };
}

function buildStop(
  port: Locality,
  origin: Locality,
  client: CommercialClient,
  items: Array<{ productId: string; quantity: number }>,
  index: number
): CommercialStop {
  const dist = Math.hypot(port.x - origin.x, port.z - origin.z);
  let goodsValue = 0;
  for (const it of items) {
    const prod = getProductById(it.productId);
    if (prod) goodsValue += prod.basePrice * it.quantity;
  }
  const payoutGourdes = Math.round(480 + dist * 4.5 + goodsValue * 0.36);

  return {
    stopId: `stop-${port.id}-${index}`,
    clientId: client.id,
    clientName: client.name,
    destinationPortId: port.id,
    destinationPortName: port.name,
    items,
    payoutGourdes,
    delivered: false,
  };
}

/**
 * Génère des commandes commerciales adaptées au port, au niveau de carrière (1..15) et à la taille du bateau.
 */
export function generateCommercialOrders(
  portId: string,
  career: PlayerCareerState,
  activeBoat: BoatSpec
): CommercialOrder[] {
  const origin = getLocalityById(portId) || LOCALITIES[0];
  const level = career.careerLevel || 1;
  const originIdx = LOCALITIES.findIndex((l) => l.id === origin.id);

  // Accessible destinations sorted by distance (excluding current port), preferring ports the active boat can actually dock at
  const compatibleDests = LOCALITIES.filter(
    (l) => l.id !== origin.id && canVesselDockAtPort(activeBoat.sizeClass, l).allowed
  );
  const destPool = compatibleDests.length >= 3 ? compatibleDests : LOCALITIES.filter((l) => l.id !== origin.id);

  const pickDest = (offset: number): Locality => {
    // Anchor first order from Basse-Terre to Port-de-Paix (and vice-versa) for effortless onboarding
    if (offset === 0 && origin.id === 'basse-terre') return getLocalityById('port-de-paix') || destPool[0];
    if (offset === 0 && origin.id === 'port-de-paix') return getLocalityById('basse-terre') || destPool[0];
    return destPool[(originIdx * 3 + offset * 5 + 1) % destPool.length];
  };

  const scaleFactor = Math.max(1, Math.floor(activeBoat.cargoCapacityKg / 450));
  const availableProds = TRADE_PRODUCTS.filter((p) => (p.minLevel ?? 1) <= level + 1);

  const pickItemsForScale = (seed: number, targetFraction: number): Array<{ productId: string; quantity: number }> => {
    const prodA = availableProds[seed % availableProds.length];
    const prodB = availableProds[(seed + 4) % availableProds.length];
    const budgetKg = Math.max(80, activeBoat.cargoCapacityKg * targetFraction);
    const budgetM3 = Math.max(0.4, activeBoat.cargoVolumeM3 * targetFraction);

    const qtyA = Math.max(
      1,
      Math.min(18, Math.floor(Math.min((budgetKg * 0.6) / prodA.weightKg, (budgetM3 * 0.6) / prodA.volumeM3)))
    );
    const qtyB = Math.max(
      1,
      Math.min(14, Math.floor(Math.min((budgetKg * 0.35) / prodB.weightKg, (budgetM3 * 0.35) / prodB.volumeM3)))
    );
    if (prodA.id === prodB.id) return [{ productId: prodA.id, quantity: qtyA }];
    return [
      { productId: prodA.id, quantity: qtyA },
      { productId: prodB.id, quantity: qtyB },
    ];
  };

  const orders: CommercialOrder[] = [];

  // 1. Single-client direct order
  const dest1 = pickDest(0);
  const client1 =
    COMMERCIAL_CLIENTS.find((c) => c.homePortId === dest1.id) ||
    COMMERCIAL_CLIENTS[(originIdx + 1) % COMMERCIAL_CLIENTS.length];
  const stop1 = buildStop(dest1, origin, client1, pickItemsForScale(originIdx + 1, 0.48), 1);
  const totals1 = computeOrderTotals([stop1], origin, activeBoat);
  orders.push({
    id: `ord-${origin.id}-${dest1.id}-s1`,
    title: `Contrat ${client1.name} → ${dest1.name}`,
    originPortId: origin.id,
    originPortName: origin.name,
    stops: [stop1],
    isMultiClient: false,
    requiredLevel: 1,
    ...totals1,
    rewardXp: Math.round(65 + totals1.totalRewardGourdes * 0.045),
    rewardRep: 18 + Math.min(20, scaleFactor * 3),
    elapsedSec: 0,
    status: 'available',
    loadedAtOrigin: false,
    riskLabel: dest1.island === origin.island ? 'Cabotage côtier' : 'Traversée du canal',
  });

  // 2. Heavy materials / commercial batch order
  const dest2 = pickDest(1);
  const client2 =
    COMMERCIAL_CLIENTS.find((c) => c.homePortId === dest2.id) ||
    COMMERCIAL_CLIENTS[(originIdx + 3) % COMMERCIAL_CLIENTS.length];
  const stop2 = buildStop(dest2, origin, client2, pickItemsForScale(originIdx + 7, 0.72), 1);
  const totals2 = computeOrderTotals([stop2], origin, activeBoat);
  orders.push({
    id: `ord-${origin.id}-${dest2.id}-bulk`,
    title: `Fret ${client2.sector} : ${dest2.name}`,
    originPortId: origin.id,
    originPortName: origin.name,
    stops: [stop2],
    isMultiClient: false,
    requiredLevel: 1,
    ...totals2,
    rewardXp: Math.round(90 + totals2.totalRewardGourdes * 0.05),
    rewardRep: 24 + Math.min(25, scaleFactor * 4),
    elapsedSec: 0,
    status: 'available',
    loadedAtOrigin: false,
    riskLabel: totals2.totalWeightKg > 1500 ? 'Tonnage lourd' : 'Livraison commerciale',
  });

  // 3. Multi-client multi-stop commercial contract (unlocked early at Lv 2+ or always previewed with clear level lock)
  const stopA = buildStop(
    dest1,
    origin,
    COMMERCIAL_CLIENTS[(originIdx + 2) % COMMERCIAL_CLIENTS.length],
    pickItemsForScale(originIdx + 3, 0.34),
    1
  );
  let dest3 = pickDest(2);
  if (dest3.id === dest1.id) dest3 = pickDest(3);
  const stopB = buildStop(
    dest3,
    origin,
    COMMERCIAL_CLIENTS[(originIdx + 5) % COMMERCIAL_CLIENTS.length],
    pickItemsForScale(originIdx + 11, 0.36),
    2
  );
  const multiStops = [stopA, stopB];
  if (level >= 7) {
    const dest4 = pickDest(4);
    if (dest4.id !== dest1.id && dest4.id !== dest3.id) {
      multiStops.push(
        buildStop(
          dest4,
          origin,
          COMMERCIAL_CLIENTS[(originIdx + 8) % COMMERCIAL_CLIENTS.length],
          pickItemsForScale(originIdx + 15, 0.22),
          3
        )
      );
    }
  }
  const totalsMulti = computeOrderTotals(multiStops, origin, activeBoat);
  orders.push({
    id: `ord-multi-${origin.id}-${dest1.id}-${dest3.id}`,
    title: `Tournée Multi-Clients (${multiStops.length} escales)`,
    originPortId: origin.id,
    originPortName: origin.name,
    stops: multiStops,
    isMultiClient: true,
    requiredLevel: level >= 2 ? 2 : 2,
    ...totalsMulti,
    totalRewardGourdes: Math.round(totalsMulti.totalRewardGourdes * 1.16),
    rewardXp: Math.round(145 + totalsMulti.totalRewardGourdes * 0.065),
    rewardRep: 36 + multiStops.length * 8,
    elapsedSec: 0,
    status: 'available',
    loadedAtOrigin: false,
    riskLabel: 'Tournée multi-clients (+16% prime)',
  });

  return orders;
}

export function validateOrderAcceptance(
  order: CommercialOrder,
  boat: BoatSpec,
  career: PlayerCareerState
): { ok: boolean; reason?: string } {
  const level = career.careerLevel || 1;
  if (level < order.requiredLevel) {
    return {
      ok: false,
      reason: `Niveau ${order.requiredLevel} requis pour ce contrat (vous êtes niveau ${level}).`,
    };
  }

  if (career.commercialOrders.some((o) => o.id === order.id && o.status !== 'completed')) {
    return { ok: false, reason: 'Cette commande est déjà en cours.' };
  }

  const fit = canFitCargoInBoat(career.cargo, order.totalWeightKg, order.totalVolumeM3, boat);
  if (!fit.ok) {
    return { ok: false, reason: fit.reason };
  }

  // Verify vessel size class can enter all destination ports
  for (const stop of order.stops) {
    const dest = getLocalityById(stop.destinationPortId);
    if (dest) {
      const dockCheck = canVesselDockAtPort(boat.sizeClass, dest);
      if (!dockCheck.allowed) {
        return {
          ok: false,
          reason: `Votre ${boat.name} (${boat.sizeClass}) ne peut pas accoster à ${dest.name} (${dockCheck.reason})`,
        };
      }
    }
  }

  return { ok: true };
}

/**
 * Charge la cargaison d'une commande commerciale dans la cale du joueur (tagguée par commande & client).
 */
export function loadCommercialOrderIntoCargo(
  career: PlayerCareerState,
  order: CommercialOrder
): PlayerCareerState {
  const nextCargo: CargoItem[] = [...career.cargo];

  for (const stop of order.stops) {
    for (const item of stop.items) {
      const prod = getProductById(item.productId);
      const refPrice = prod ? prod.basePrice : 400;
      nextCargo.push({
        productId: item.productId,
        quantity: item.quantity,
        avgPurchasePrice: refPrice,
        orderId: order.id,
        clientName: stop.clientName,
        destinationPortId: stop.destinationPortId,
      });
    }
  }

  const loadedOrder: CommercialOrder = {
    ...order,
    status: 'in-transit',
    loadedAtOrigin: true,
  };

  const exists = career.commercialOrders.some((o) => o.id === order.id);
  const nextOrders = exists
    ? career.commercialOrders.map((o) => (o.id === order.id ? loadedOrder : o))
    : [...career.commercialOrders, loadedOrder];

  return {
    ...career,
    cargo: nextCargo,
    commercialOrders: nextOrders,
  };
}

/**
 * Retourne les escales clients prêtes à être déchargées au port actuel.
 */
export function getDeliverableStopsAtPort(
  career: PlayerCareerState,
  portId: string
): Array<{ order: CommercialOrder; stop: CommercialStop }> {
  const matches: Array<{ order: CommercialOrder; stop: CommercialStop }> = [];
  for (const order of career.commercialOrders) {
    if (order.status !== 'in-transit') continue;
    for (const stop of order.stops) {
      if (!stop.delivered && stop.destinationPortId === portId) {
        matches.push({ order, stop });
      }
    }
  }
  return matches;
}

/**
 * Décharge UNIQUEMENT les marchandises du client correspondant à ce port d'escale,
 * verse la paie + XP, et clôture la commande quand tous les clients ont été livrés.
 */
export function deliverClientStopAtPort(
  career: PlayerCareerState,
  portId: string,
  orderId: string,
  stopId: string
): {
  ok: boolean;
  career: PlayerCareerState;
  payoutGourdes: number;
  xpEarned: number;
  repEarned: number;
  orderCompleted: boolean;
  clientName: string;
  leveledUp: boolean;
  newLevelTitle?: string;
} {
  const order = career.commercialOrders.find((o) => o.id === orderId);
  if (!order) {
    return { ok: false, career, payoutGourdes: 0, xpEarned: 0, repEarned: 0, orderCompleted: false, clientName: '', leveledUp: false };
  }
  const stop = order.stops.find((s) => s.stopId === stopId && s.destinationPortId === portId && !s.delivered);
  if (!stop) {
    return { ok: false, career, payoutGourdes: 0, xpEarned: 0, repEarned: 0, orderCompleted: false, clientName: '', leveledUp: false };
  }

  // Remove ONLY cargo entries belonging to this order & stop client/destination
  const nextCargo = career.cargo.filter(
    (c) => !(c.orderId === orderId && c.destinationPortId === portId && c.clientName === stop.clientName)
  );

  const updatedStops = order.stops.map((s) =>
    s.stopId === stopId ? { ...s, delivered: true, deliveredAt: new Date().toISOString() } : s
  );
  const allDelivered = updatedStops.every((s) => s.delivered);

  const bonusDiff = allDelivered
    ? Math.max(0, order.totalRewardGourdes - updatedStops.reduce((sum, s) => sum + s.payoutGourdes, 0))
    : 0;
  const payoutGourdes = stop.payoutGourdes + bonusDiff;

  const stopXp = allDelivered
    ? Math.round(order.rewardXp / Math.max(1, order.stops.length)) + 25
    : Math.round(order.rewardXp / Math.max(1, order.stops.length));
  const stopRep = Math.max(6, Math.round(order.rewardRep / Math.max(1, order.stops.length)));

  const updatedOrder: CommercialOrder = {
    ...order,
    stops: updatedStops,
    status: allDelivered ? 'completed' : 'in-transit',
  };

  const nextOrders = career.commercialOrders.map((o) => (o.id === orderId ? updatedOrder : o));

  const baseUpdated: PlayerCareerState = {
    ...career,
    cargo: nextCargo,
    commercialOrders: nextOrders,
    gourdes: career.gourdes + payoutGourdes,
    reputation: career.reputation + stopRep,
    totalProfitGourdes: career.totalProfitGourdes + payoutGourdes,
    completedCommercialOrders: career.completedCommercialOrders + (allDelivered ? 1 : 0),
    completedMissionsCount: career.completedMissionsCount + (allDelivered ? 1 : 0),
  };

  const xpRes = awardCareerXp(baseUpdated, stopXp);

  return {
    ok: true,
    career: xpRes.career,
    payoutGourdes,
    xpEarned: stopXp,
    repEarned: stopRep,
    orderCompleted: allDelivered,
    clientName: stop.clientName,
    leveledUp: xpRes.leveledUp,
    newLevelTitle: xpRes.leveledUp ? xpRes.newLevel.title : undefined,
  };
}
