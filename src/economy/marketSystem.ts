import { TRADE_PRODUCTS, getProductById } from '../data/economyData';
import { LOCALITIES } from '../data/worldData';
import { CargoItem, Locality, PlayerCareerState } from '../types/game';
import { getTotalCargoVolumeM3, getTotalCargoWeightKg } from './cargoManager';

export type PortMarketStock = Record<string, Record<string, number>>; // portId -> productId -> stock qty

export function createInitialMarketStock(): PortMarketStock {
  const stock: PortMarketStock = {};
  for (const port of LOCALITIES) {
    stock[port.id] = {};
    for (const prod of TRADE_PRODUCTS) {
      const supply = port.supplyMultipliers[prod.id] ?? 1;
      stock[port.id][prod.id] = supply < 0.9 ? 45 : prod.isRare ? 12 : 24;
    }
  }
  return stock;
}

export function getPortProductPrice(
  port: Locality,
  productId: string,
  marketStock?: PortMarketStock
): { buyPrice: number; sellPrice: number; trend: 'bas' | 'normal' | 'haut' } {
  const prod = getProductById(productId);
  if (!prod) return { buyPrice: 0, sellPrice: 0, trend: 'normal' };

  const demand = port.demandMultipliers[productId] ?? 1.0;
  const supply = port.supplyMultipliers[productId] ?? 1.0;

  let stockFactor = 1.0;
  if (marketStock && marketStock[port.id] && marketStock[port.id][productId] !== undefined) {
    const qty = marketStock[port.id][productId];
    stockFactor = Math.max(0.85, Math.min(1.18, 1.12 - qty * 0.005));
  }

  const rawPrice = Math.round(prod.basePrice * demand * supply * stockFactor);
  const buyPrice = Math.max(50, rawPrice);
  const sellPrice = Math.max(40, Math.round(rawPrice * 0.94));

  const ratio = buyPrice / prod.basePrice;
  const trend: 'bas' | 'normal' | 'haut' = ratio <= 0.88 ? 'bas' : ratio >= 1.14 ? 'haut' : 'normal';
  return { buyPrice, sellPrice, trend };
}

export function applyNpcTradeImpact(
  marketStock: PortMarketStock,
  portId: string,
  productId: string,
  delta: number
): PortMarketStock {
  const portStock = marketStock[portId];
  if (!portStock) return marketStock;
  const current = portStock[productId] ?? 20;
  return {
    ...marketStock,
    [portId]: {
      ...portStock,
      [productId]: Math.max(4, Math.min(80, current + delta)),
    },
  };
}

export { getTotalCargoWeightKg, getTotalCargoVolumeM3 };

export function buyCargoProduct(
  career: PlayerCareerState,
  port: Locality,
  productId: string,
  qty: number,
  capacityKg: number,
  marketStock: PortMarketStock,
  capacityVolumeM3 = Infinity
): { ok: boolean; error?: string; career: PlayerCareerState; marketStock: PortMarketStock } {
  const prod = getProductById(productId);
  if (!prod || qty <= 0) return { ok: false, error: 'Produit invalide', career, marketStock };

  const { buyPrice } = getPortProductPrice(port, productId, marketStock);
  const totalCost = buyPrice * qty;
  const currentWeight = getTotalCargoWeightKg(career.cargo);
  const currentVolume = getTotalCargoVolumeM3(career.cargo);
  const addedWeight = prod.weightKg * qty;
  const addedVolume = prod.volumeM3 * qty;

  if (currentWeight + addedWeight > capacityKg + 0.01) {
    return { ok: false, error: 'Capacité de cale (poids kg) insuffisante', career, marketStock };
  }
  if (currentVolume + addedVolume > capacityVolumeM3 + 0.01) {
    return { ok: false, error: 'Volume de cale (m³) insuffisant', career, marketStock };
  }
  if (career.gourdes < totalCost) {
    return { ok: false, error: 'Fonds en Gourdes insuffisants', career, marketStock };
  }

  const availableStock = marketStock[port.id]?.[productId] ?? 20;
  if (availableStock < qty) {
    return { ok: false, error: 'Stock du port insuffisant', career, marketStock };
  }

  const nextCargo: CargoItem[] = [...career.cargo];
  const existingIdx = nextCargo.findIndex((c) => c.productId === productId && !c.orderId);
  if (existingIdx >= 0) {
    const prev = nextCargo[existingIdx];
    const totalQty = prev.quantity + qty;
    const weightedAvg = (prev.avgPurchasePrice * prev.quantity + buyPrice * qty) / totalQty;
    nextCargo[existingIdx] = { productId, quantity: totalQty, avgPurchasePrice: weightedAvg };
  } else {
    nextCargo.push({ productId, quantity: qty, avgPurchasePrice: buyPrice });
  }

  const nextStock = applyNpcTradeImpact(marketStock, port.id, productId, -qty);

  return {
    ok: true,
    career: {
      ...career,
      gourdes: career.gourdes - totalCost,
      cargo: nextCargo,
    },
    marketStock: nextStock,
  };
}

export function sellCargoProduct(
  career: PlayerCareerState,
  port: Locality,
  productId: string,
  qty: number,
  marketStock: PortMarketStock
): { ok: boolean; profit: number; error?: string; career: PlayerCareerState; marketStock: PortMarketStock } {
  // Prefer selling free-trade cargo rather than reserved client contract cargo
  const existingIdx = career.cargo.findIndex((c) => c.productId === productId && !c.orderId);
  if (existingIdx < 0 || qty <= 0) {
    return { ok: false, profit: 0, error: 'Produit commercial libre absent de la cale', career, marketStock };
  }

  const item = career.cargo[existingIdx];
  const sellQty = Math.min(qty, item.quantity);
  const { sellPrice } = getPortProductPrice(port, productId, marketStock);
  const revenue = sellPrice * sellQty;
  const costBasis = Math.round(item.avgPurchasePrice * sellQty);
  const profit = revenue - costBasis;

  const nextCargo = [...career.cargo];
  if (sellQty >= item.quantity) {
    nextCargo.splice(existingIdx, 1);
  } else {
    nextCargo[existingIdx] = { ...item, quantity: item.quantity - sellQty };
  }

  const nextStock = applyNpcTradeImpact(marketStock, port.id, productId, sellQty);

  return {
    ok: true,
    profit,
    career: {
      ...career,
      gourdes: career.gourdes + revenue,
      cargo: nextCargo,
      totalProfitGourdes: career.totalProfitGourdes + Math.max(0, profit),
      totalLossGourdes: career.totalLossGourdes + Math.max(0, -profit),
      reputation: career.reputation + (profit > 0 ? Math.min(15, Math.ceil(profit / 400)) : 0),
    },
    marketStock: nextStock,
  };
}
