import { FinancialEntry, PlayerCareerState } from '../types/game';

const MAX_LEDGER_ENTRIES = 60;

export function recordFinancialEntry(
  career: PlayerCareerState,
  entry: Omit<FinancialEntry, 'id' | 'timestamp'>
): PlayerCareerState {
  const newEntry: FinancialEntry = {
    id: `fin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  const nextLedger = [newEntry, ...(career.financialLedger || [])].slice(0, MAX_LEDGER_ENTRIES);
  return {
    ...career,
    financialLedger: nextLedger,
  };
}

export function getFinancialSummary(career: PlayerCareerState): {
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  fuelExpenses: number;
  portFeeExpenses: number;
  repairExpenses: number;
} {
  let totalIncome = 0;
  let totalExpenses = 0;
  let fuelExpenses = 0;
  let portFeeExpenses = 0;
  let repairExpenses = 0;

  for (const e of career.financialLedger || []) {
    if (e.amount >= 0) {
      totalIncome += e.amount;
    } else {
      const abs = Math.abs(e.amount);
      totalExpenses += abs;
      if (e.type === 'fuel') fuelExpenses += abs;
      if (e.type === 'port-fee') portFeeExpenses += abs;
      if (e.type === 'repair') repairExpenses += abs;
    }
  }

  return {
    totalIncome,
    totalExpenses,
    netBalance: totalIncome - totalExpenses,
    fuelExpenses,
    portFeeExpenses,
    repairExpenses,
  };
}

export function applyExpense(
  career: PlayerCareerState,
  type: FinancialEntry['type'],
  amount: number,
  description: string,
  allowDebtFloor = false
): { ok: boolean; career: PlayerCareerState } {
  const cost = Math.max(0, Math.round(amount));
  if (cost === 0) return { ok: true, career };
  if (!allowDebtFloor && career.gourdes < cost) {
    return { ok: false, career };
  }
  const updated: PlayerCareerState = {
    ...career,
    gourdes: Math.max(0, career.gourdes - cost),
    totalLossGourdes: career.totalLossGourdes + cost,
  };
  return {
    ok: true,
    career: recordFinancialEntry(updated, {
      type,
      amount: -cost,
      description,
    }),
  };
}

export function applyRevenue(
  career: PlayerCareerState,
  type: FinancialEntry['type'],
  amount: number,
  description: string,
  orderId?: string
): PlayerCareerState {
  const income = Math.max(0, Math.round(amount));
  if (income === 0) return career;
  const updated: PlayerCareerState = {
    ...career,
    gourdes: career.gourdes + income,
    totalProfitGourdes: career.totalProfitGourdes + income,
  };
  return recordFinancialEntry(updated, {
    type,
    amount: income,
    description,
    orderId,
  });
}
