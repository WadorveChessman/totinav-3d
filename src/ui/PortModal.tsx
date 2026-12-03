import React, { useMemo, useState } from 'react';
import {
  Anchor,
  Compass,
  Fuel,
  Package,
  ShieldCheck,
  Ship,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { BOATS_CATALOG, getBoatById } from '../data/boatsData';
import { CAPTAINS_ROSTER } from '../captains/captainsData';
import { TRADE_PRODUCTS, getProductById } from '../data/economyData';
import { LOCALITIES, getLocalityById } from '../data/worldData';
import { PortMarketStock, getPortProductPrice, getTotalCargoWeightKg } from '../economy/marketSystem';
import { generatePortMissions } from '../missions/missionManager';
import { BoatCustomization, Locality, Mission, PlayerCareerState } from '../types/game';

interface PortModalProps {
  port: Locality;
  career: PlayerCareerState;
  marketStock: PortMarketStock;
  hull: number;
  fuel: number;
  onClose: () => void;
  onBuyCargo: (productId: string, qty: number) => void;
  onSellCargo: (productId: string, qty: number) => void;
  onAcceptMission: (mission: Mission) => void;
  onCompletePortMission: (mission: Mission) => void;
  onBuyOrEquipBoat: (boatId: string) => void;
  onCustomizeBoat: (boatId: string, custom: BoatCustomization) => void;
  onRepairHull: () => void;
  onRefuel: () => void;
  onBuyRepairKit: () => void;
  onToggleInsurance: () => void;
  onUpgradeFishingGear: () => void;
  onSailToPortRoute: (portId: string) => void;
}

type PortTab = 'marche' | 'missions' | 'chantier' | 'capitaines';

const HULL_COLORS = ['#0284c7', '#dc2626', '#0f766e', '#1e3a8a', '#d97706', '#111827', '#f8fafc', '#7c2d12'];
const TRIM_COLORS = ['#facc15', '#ffffff', '#22d3ee', '#fb923c', '#f43f5e', '#a3e635'];

export const PortModal: React.FC<PortModalProps> = ({
  port,
  career,
  marketStock,
  hull,
  fuel,
  onClose,
  onBuyCargo,
  onSellCargo,
  onAcceptMission,
  onCompletePortMission,
  onBuyOrEquipBoat,
  onCustomizeBoat,
  onRepairHull,
  onRefuel,
  onBuyRepairKit,
  onToggleInsurance,
  onUpgradeFishingGear,
  onSailToPortRoute,
}) => {
  const [tab, setTab] = useState<PortTab>('marche');
  const activeBoat = getBoatById(career.activeBoatId);
  const cargoWeight = getTotalCargoWeightKg(career.cargo);
  const availableMissions = useMemo(() => generatePortMissions(port.id, career), [port.id, career]);
  const deliverableMissions = career.activeMissions.filter(
    (m) => m.category === 'transport' && m.targetPortId === port.id
  );

  const getMissionMeta = (m: Mission) => {
    const originPort = getLocalityById(m.originPortId);
    const destPort = m.targetPortId ? getLocalityById(m.targetPortId) : undefined;
    const tx = destPort?.x ?? m.targetCoords?.x ?? originPort?.x ?? port.x;
    const tz = destPort?.z ?? m.targetCoords?.z ?? originPort?.z ?? port.z;
    const ox = originPort?.x ?? port.x;
    const oz = originPort?.z ?? port.z;
    const distNm = Number(Math.max(0.8, Math.hypot(tx - ox, tz - oz) * 0.025).toFixed(1));
    return {
      originName: originPort?.name || port.name,
      targetName: destPort?.name || m.targetZoneName || port.name,
      distNm,
      estMin: m.estimatedDurationMin || Math.max(2, Math.round(distNm * 1.4)),
    };
  };

  const activeCustom = career.boatCustomizations[activeBoat.id] || {};
  const [customName, setCustomName] = useState(activeCustom.customName || activeBoat.name);

  const repairCost = Math.max(0, Math.round((activeBoat.maxHull - hull) * 4.5));
  const refuelCost = activeBoat.maxFuel > 0 ? Math.max(0, Math.round((activeBoat.maxFuel - fuel) * 3.2)) : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-sky-400/30 bg-[#071a2b] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-700/70 bg-[#051422]">
          <div>
            <div className="text-xs text-amber-300 font-medium">
              {port.island} · {port.specialty}
            </div>
            <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
              <Anchor className="w-5 h-5 text-sky-400" />
              Port de {port.name}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">{port.description}</p>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Trésorerie</div>
              <div className="font-mono-tabular text-lg font-bold text-amber-300">
                {career.gourdes.toLocaleString('fr-FR')} HTG
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Quitter le port et reprendre la mer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              Appareiller
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-5 py-2.5 bg-[#081f33] border-b border-slate-700/60 overflow-x-auto">
          {(
            [
              { id: 'marche', label: 'Marché (15 produits)', icon: Package },
              { id: 'missions', label: `Missions (${availableMissions.length})`, icon: Compass },
              { id: 'chantier', label: 'Chantier & 13 Bateaux', icon: Ship },
              { id: 'capitaines', label: 'Capitaines & 12 Ports', icon: Users },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Deliverable Missions Banner */}
        {deliverableMissions.length > 0 && (
          <div className="px-5 py-2.5 bg-emerald-950/70 border-b border-emerald-500/40 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs sm:text-sm text-emerald-100">
              Livraison prête : <strong>{deliverableMissions[0].title}</strong> (+{deliverableMissions[0].rewardGourdes} HTG)
            </div>
            <button
              type="button"
              onClick={() => onCompletePortMission(deliverableMissions[0])}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Valider la livraison
            </button>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 totinav-scroll space-y-5">
          {tab === 'marche' && (
            <div className="space-y-4">
              {/* Cargo Hold & Port Services Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-700/70 bg-[#0b2338] p-3.5">
                  <div className="text-xs text-slate-400">Cale du navire ({activeBoat.creoleName})</div>
                  <div className="mt-1 font-mono-tabular text-base font-semibold text-white">
                    {cargoWeight} / {activeBoat.cargoCapacityKg} kg
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${Math.min(100, (cargoWeight / activeBoat.cargoCapacityKg) * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-700/70 bg-[#0b2338] p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">Entretien &amp; Kits Réparation</div>
                    <div className="text-xs text-slate-200 mt-0.5 font-mono-tabular">
                      Coque {Math.round(hull)}/{activeBoat.maxHull} · Fuel {Math.round(fuel)}L · Kits : {career.repairKits ?? 2}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {repairCost > 0 && (
                      <button
                        type="button"
                        onClick={onRepairHull}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs text-white cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5 text-amber-300" />
                        Réparer ({repairCost})
                      </button>
                    )}
                    {refuelCost > 0 && (
                      <button
                        type="button"
                        onClick={onRefuel}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 hover:bg-amber-500/30 text-xs text-amber-200 cursor-pointer"
                      >
                        <Fuel className="w-3.5 h-3.5" />
                        Plein ({refuelCost})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onBuyRepairKit}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-xs text-white font-medium cursor-pointer"
                    >
                      +1 Kit [F] (280)
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-700/70 bg-[#0b2338] p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">Assurance &amp; Matériel Pêche</div>
                    <div className="text-xs text-slate-200 mt-0.5">
                      {career.hasInsurance ? 'Assuré (remorquage gratuit)' : 'Sans assurance'} · Filet Niv.{career.fishingGearLevel}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    {!career.hasInsurance && (
                      <button
                        type="button"
                        onClick={onToggleInsurance}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-600 hover:bg-teal-500 text-[11px] font-medium text-white cursor-pointer"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        Assurer (900)
                      </button>
                    )}
                    {career.fishingGearLevel < 3 && (
                      <button
                        type="button"
                        onClick={onUpgradeFishingGear}
                        className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-[11px] font-medium text-white cursor-pointer"
                      >
                        Amél. Filet ({career.fishingGearLevel * 1200})
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 15 Products Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-700/70">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#051422] text-slate-400 text-xs">
                    <tr>
                      <th className="py-2.5 px-3">Produit</th>
                      <th className="py-2.5 px-3">Poids</th>
                      <th className="py-2.5 px-3">Stock port</th>
                      <th className="py-2.5 px-3">Achat</th>
                      <th className="py-2.5 px-3">Vente</th>
                      <th className="py-2.5 px-3">En cale</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-[#081d2f]">
                    {TRADE_PRODUCTS.map((prod) => {
                      const { buyPrice, sellPrice, trend } = getPortProductPrice(port, prod.id, marketStock);
                      const inCargo = career.cargo.find((c) => c.productId === prod.id);
                      const portQty = marketStock[port.id]?.[prod.id] ?? 20;

                      return (
                        <tr key={prod.id} className="hover:bg-[#0c273d]">
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-white">
                              {prod.name}
                              {prod.isRare && (
                                <span className="ml-1.5 text-[10px] text-amber-300 font-semibold">· Rare</span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {prod.category} · {prod.unit}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-slate-300">{prod.weightKg} kg</td>
                          <td className="py-2.5 px-3 font-mono-tabular text-slate-300">{portQty}</td>
                          <td className="py-2.5 px-3 font-mono-tabular">
                            <span className={trend === 'bas' ? 'text-emerald-300 font-semibold' : 'text-slate-100'}>
                              {buyPrice} HTG
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular">
                            <span className={trend === 'haut' ? 'text-amber-300 font-semibold' : 'text-slate-200'}>
                              {sellPrice} HTG
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-sky-200">
                            {inCargo ? `${inCargo.quantity} (moy. ${Math.round(inCargo.avgPurchasePrice)})` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onBuyCargo(prod.id, 1)}
                              className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium cursor-pointer"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => onBuyCargo(prod.id, 5)}
                              className="px-2 py-1 rounded bg-sky-700 hover:bg-sky-600 text-white text-xs font-medium cursor-pointer"
                            >
                              +5
                            </button>
                            {inCargo && (
                              <button
                                type="button"
                                onClick={() => onSellCargo(prod.id, inCargo.quantity)}
                                className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                              >
                                Vendre ({inCargo.quantity})
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'missions' && (
            <div className="space-y-4">
              {career.activeMissions.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-amber-300 mb-2">Missions en cours</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {career.activeMissions.map((m) => {
                      const meta = getMissionMeta(m);
                      return (
                        <div key={m.id} className="rounded-xl border border-amber-400/35 bg-[#121c2b] p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-amber-300 uppercase font-semibold">{m.category}</span>
                            <span className="text-[11px] text-slate-400">
                              {meta.distNm} MN · ~{meta.estMin} min
                            </span>
                          </div>
                          <div className="font-semibold text-white">{m.title}</div>
                          <p className="text-xs text-slate-300">{m.description}</p>
                          {m.identifiedRisks && m.identifiedRisks.length > 0 && (
                            <div className="text-[11px] text-rose-200">
                              Risques : {m.identifiedRisks.join(' · ')}
                            </div>
                          )}
                          <div className="text-xs font-mono-tabular text-emerald-300">
                            Récompense : +{m.rewardGourdes} HTG · +{m.rewardRep} Rép.
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-sm font-semibold text-sky-200 mb-2">
                  Contrats disponibles au port de {port.name}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {availableMissions.map((m) => {
                    const alreadyActive = career.activeMissions.some((am) => am.id === m.id);
                    const meta = getMissionMeta(m);
                    return (
                      <div key={m.id} className="rounded-xl border border-slate-700/70 bg-[#0b2338] p-4 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span className="uppercase text-sky-300 font-semibold">
                              {m.category} · {m.difficultyLabel || 'Standard'}
                            </span>
                            <span className="font-mono-tabular">
                              {meta.distNm} MN · ~{meta.estMin} min
                            </span>
                          </div>
                          <h4 className="font-semibold text-white mt-1">{m.title}</h4>
                          <p className="text-xs text-slate-300 mt-1 leading-relaxed">{m.description}</p>
                          <div className="mt-2 text-[11px] text-sky-200">
                            Trajet : {meta.originName} → {meta.targetName}
                          </div>
                          {m.identifiedRisks && m.identifiedRisks.length > 0 && (
                            <div className="mt-1 text-[11px] text-amber-200">
                              Risques : {m.identifiedRisks.join(' · ')}
                            </div>
                          )}
                        </div>

                        <div className="mt-3 pt-3 border-t border-slate-700/60 flex items-center justify-between">
                          <div className="text-xs font-mono-tabular text-amber-300">
                            +{m.rewardGourdes} HTG · +{m.rewardRep} Rép.
                          </div>
                          <button
                            type="button"
                            disabled={alreadyActive}
                            onClick={() => onAcceptMission(m)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              alreadyActive
                                ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                                : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
                            }`}
                          >
                            {alreadyActive ? 'Acceptée' : 'Accepter'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'chantier' && (
            <div className="space-y-5">
              {/* Customization Panel for Active Vessel */}
              <div className="rounded-xl border border-sky-400/30 bg-[#0b2338] p-4">
                <h3 className="text-sm font-semibold text-white">
                  Personnalisation du navire actif : {activeBoat.name}
                </h3>
                <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Nom personnalisé</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={28}
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        className="w-full rounded-lg border border-slate-600 bg-[#051422] px-3 py-1.5 text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={() => onCustomizeBoat(activeBoat.id, { ...activeCustom, customName })}
                        className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
                      >
                        OK
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400 mb-1.5">Couleur de coque</div>
                    <div className="flex flex-wrap gap-1.5">
                      {HULL_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Couleur coque ${hex}`}
                          onClick={() => onCustomizeBoat(activeBoat.id, { ...activeCustom, hullColor: hex })}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                            (activeCustom.hullColor || activeBoat.defaultHullColor) === hex
                              ? 'border-amber-300 scale-110'
                              : 'border-slate-500'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400 mb-1.5">Couleur des finitions</div>
                    <div className="flex flex-wrap gap-1.5">
                      {TRIM_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Couleur finition ${hex}`}
                          onClick={() => onCustomizeBoat(activeBoat.id, { ...activeCustom, trimColor: hex })}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                            (activeCustom.trimColor || activeBoat.defaultTrimColor) === hex
                              ? 'border-amber-300 scale-110'
                              : 'border-slate-500'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 13 Boats Catalog */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {BOATS_CATALOG.map((b) => {
                  const owned = career.ownedBoatIds.includes(b.id);
                  const equipped = career.activeBoatId === b.id;
                  const canAfford = career.gourdes >= b.price;

                  return (
                    <div
                      key={b.id}
                      className={`rounded-xl border p-4 flex flex-col justify-between ${
                        equipped
                          ? 'border-amber-400 bg-[#0e2942]'
                          : 'border-slate-700/70 bg-[#0a2033]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>{b.creoleName}</span>
                          <span>
                            {b.propulsion === 'sail' ? 'Voile' : b.propulsion === 'hybrid' ? 'Hybride' : 'Moteur'}
                          </span>
                        </div>
                        <h4 className="font-semibold text-white mt-0.5">{b.name}</h4>
                        {b.hasVoilier2WindUpgrade && (
                          <div className="mt-1 text-[11px] font-semibold text-amber-300">
                            Amélioration propulsion au vent (+65% rendement)
                          </div>
                        )}
                        <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{b.description}</p>

                        <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px] font-mono-tabular text-slate-200">
                          <div>Vitesse : {b.maxSpeedKnots} nds</div>
                          <div>Cale : {b.cargoCapacityKg} kg</div>
                          <div>Stabilité : {Math.round(b.stability * 100)}%</div>
                          <div>Passagers : {b.passengerCapacity}</div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-700/60 flex items-center justify-between">
                        <span className="font-mono-tabular text-sm font-semibold text-amber-300">
                          {owned ? 'Acquis' : `${b.price.toLocaleString('fr-FR')} HTG`}
                        </span>
                        <button
                          type="button"
                          disabled={equipped || (!owned && !canAfford)}
                          onClick={() => onBuyOrEquipBoat(b.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            equipped
                              ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 cursor-default'
                              : owned
                                ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                                : canAfford
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {equipped ? 'Équipé' : owned ? 'Équiper' : 'Acheter'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'capitaines' && (
            <div className="space-y-6">
              {/* Experienced Captains & SuperStars */}
              <div>
                <h3 className="text-sm font-semibold text-amber-300 mb-2">
                  Capitaines expérimentés &amp; SuperStars de TÒTINAV
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {CAPTAINS_ROSTER.slice(0, 7).map((cap) => (
                    <div
                      key={cap.id}
                      className={`rounded-xl border p-3.5 ${
                        cap.role === 'superstar'
                          ? 'border-amber-400/45 bg-[#151c29]'
                          : 'border-teal-400/35 bg-[#092334]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-amber-300">{cap.title}</div>
                          <div className="font-semibold text-white">{cap.name}</div>
                        </div>
                        <div className="text-right text-[11px] font-mono-tabular text-slate-300">
                          <div>{cap.experienceYears} ans d’exp.</div>
                          <div>{cap.stats.crossings} traversées</div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 mt-1.5 italic">{cap.dialogues[0]}</p>
                      <div className="mt-2 text-[11px] text-sky-200">
                        Ligne : {cap.routePortIds.map((id) => LOCALITIES.find((l) => l.id === id)?.name).join(' → ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* All 12 Localities Quick Directory */}
              <div>
                <h3 className="text-sm font-semibold text-sky-200 mb-2">
                  Les 12 Localités Maritimes (Île de la Tortue &amp; Grande Terre)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {LOCALITIES.map((loc) => (
                    <div
                      key={loc.id}
                      className="rounded-xl border border-slate-700/70 bg-[#0a2033] p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-[10px] text-slate-400">{loc.island}</div>
                        <div className="text-sm font-semibold text-white">{loc.name}</div>
                        <div className="text-[10px] font-mono-tabular text-slate-400">
                          {loc.lat.toFixed(3)}°N · {Math.abs(loc.lon).toFixed(3)}°W
                        </div>
                      </div>
                      {loc.id !== port.id ? (
                        <button
                          type="button"
                          onClick={() => onSailToPortRoute(loc.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-sky-600/80 hover:bg-sky-500 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                        >
                          Cap vers
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-300">À quai</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
