import React from 'react';
import { EXPLORATION_ZONES, FISHING_ZONES, LOCALITIES, REEF_HAZARDS } from '../data/worldData';
import { CaptainRole, DistressEvent, MaritimeWaypoint, Mission, NpcBoatState } from '../types/game';

interface RadarMinimapProps {
  playerX: number;
  playerZ: number;
  headingDeg: number;
  npcPositions: Array<{
    id: string;
    x: number;
    z: number;
    role: CaptainRole;
    name: string;
    state?: NpcBoatState['state'];
  }>;
  activeMissions: Mission[];
  activeDistress?: DistressEvent | null;
  routeWaypoints?: MaritimeWaypoint[];
  size?: number;
}

export const RadarMinimap: React.FC<RadarMinimapProps> = ({
  playerX,
  playerZ,
  headingDeg,
  npcPositions,
  activeMissions,
  activeDistress,
  routeWaypoints,
  size = 166,
}) => {
  const height = Math.round(size * 0.56);
  const mapX = (wx: number) => ((wx + 660) / 1350) * size;
  const mapY = (wz: number) => ((wz + 220) / 440) * height;

  const px = mapX(playerX);
  const py = mapY(playerZ);

  const routePointsAttr =
    routeWaypoints && routeWaypoints.length >= 2
      ? routeWaypoints.map((w) => `${mapX(w.x).toFixed(1)},${mapY(w.z).toFixed(1)}`).join(' ')
      : null;

  // Grande Terre curved coastline path (Môle-Saint-Nicolas -> Cap-Haïtien)
  const grandeTerrePath = `M 0 ${height} L 0 ${mapY(128).toFixed(1)} L ${mapX(-600).toFixed(1)} ${mapY(118).toFixed(1)} L ${mapX(-375).toFixed(1)} ${mapY(92).toFixed(1)} L ${mapX(-35).toFixed(1)} ${mapY(58).toFixed(1)} L ${mapX(225).toFixed(1)} ${mapY(86).toFixed(1)} L ${mapX(415).toFixed(1)} ${mapY(118).toFixed(1)} L ${mapX(625).toFixed(1)} ${mapY(146).toFixed(1)} L ${size} ${mapY(156).toFixed(1)} L ${size} ${height} Z`;

  return (
    <div
      className="rounded-xl border border-sky-400/30 bg-[#051828]/90 p-1.5 shadow-lg pointer-events-auto"
      aria-label="Carte radar maritime de TÒTINAV"
    >
      <svg
        width={size}
        height={height}
        viewBox={`0 0 ${size} ${height}`}
        className="block rounded-lg bg-[#07263f]"
      >
        {/* Île de la Tortue silhouette */}
        <ellipse
          cx={mapX(-26)}
          cy={mapY(-130)}
          rx={(255 / 1350) * size}
          ry={(44 / 440) * height}
          fill="#1f5c43"
          opacity="0.88"
        />
        {/* Grande Terre shoreline */}
        <path d={grandeTerrePath} fill="#24523b" opacity="0.88" />

        {/* Safe Guided Maritime Route Polyline */}
        {routePointsAttr && (
          <polyline
            points={routePointsAttr}
            fill="none"
            stroke="#34d399"
            strokeWidth="1.5"
            strokeDasharray="3 2"
            opacity="0.95"
          />
        )}

        {/* Reef hazards */}
        {REEF_HAZARDS.map((r) => (
          <circle
            key={r.id}
            cx={mapX(r.x)}
            cy={mapY(r.z)}
            r={1.7}
            fill={r.isSandbar ? '#fbbf24' : '#f87171'}
            opacity="0.75"
          />
        ))}

        {/* Fishing & Exploration zones */}
        {FISHING_ZONES.map((f) => (
          <circle
            key={f.id}
            cx={mapX(f.x)}
            cy={mapY(f.z)}
            r={2.5}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="0.8"
            opacity="0.7"
          />
        ))}
        {EXPLORATION_ZONES.map((e) => (
          <circle
            key={e.id}
            cx={mapX(e.x)}
            cy={mapY(e.z)}
            r={2.2}
            fill="none"
            stroke="#fbbf24"
            strokeWidth="0.8"
          />
        ))}

        {/* 32 Ports (Cat C brightest, B sky, A compact) */}
        {LOCALITIES.map((port) => (
          <circle
            key={port.id}
            cx={mapX(port.x)}
            cy={mapY(port.z)}
            r={port.portCategory === 'C' ? 2.1 : port.portCategory === 'B' ? 1.6 : 1.25}
            fill={port.portCategory === 'C' ? '#f8fafc' : port.portCategory === 'B' ? '#bae6fd' : '#7dd3fc'}
          />
        ))}

        {/* Route Waypoints & Destination Marker */}
        {routeWaypoints &&
          routeWaypoints.slice(1).map((w, idx, arr) => {
            const isDest = idx === arr.length - 1;
            return (
              <circle
                key={`${w.x}-${w.z}-${idx}`}
                cx={mapX(w.x)}
                cy={mapY(w.z)}
                r={isDest ? 3.8 : 1.7}
                fill={isDest ? 'none' : '#34d399'}
                stroke={isDest ? '#22d3ee' : 'none'}
                strokeWidth="1.4"
              />
            );
          })}

        {/* Active Mission Targets */}
        {activeMissions.map((m) => {
          const targetPort = m.targetPortId ? LOCALITIES.find((l) => l.id === m.targetPortId) : null;
          const tx = targetPort ? targetPort.x : m.targetCoords?.x;
          const tz = targetPort ? targetPort.z : m.targetCoords?.z;
          if (tx === undefined || tz === undefined) return null;
          return (
            <circle
              key={m.id}
              cx={mapX(tx)}
              cy={mapY(tz)}
              r={4.0}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="1.3"
            />
          );
        })}

        {/* Active VHF Distress Beacon */}
        {activeDistress && activeDistress.phase !== 'resolved' && activeDistress.phase !== 'failed' && (
          <g data-testid="radar-distress-marker">
            <circle
              cx={mapX(activeDistress.x)}
              cy={mapY(activeDistress.z)}
              r={6.0}
              fill="rgba(244, 63, 94, 0.25)"
              stroke="#fb7185"
              strokeWidth="1.5"
            />
            <circle cx={mapX(activeDistress.x)} cy={mapY(activeDistress.z)} r={2.2} fill="#f43f5e" />
          </g>
        )}

        {/* Live NPC & SuperStar Boats */}
        {npcPositions.map((n) => {
          const isRescuer = n.state === 'rescue-intercept' || n.state === 'towing-to-port';
          const isDistressed = n.state === 'distress';
          const fillColor = isDistressed
            ? '#f43f5e'
            : isRescuer
              ? '#34d399'
              : n.role === 'superstar'
                ? '#fbbf24'
                : n.role === 'experienced'
                  ? '#2dd4bf'
                  : '#93c5fd';
          return (
            <circle
              key={n.id}
              cx={mapX(n.x)}
              cy={mapY(n.z)}
              r={isDistressed || isRescuer ? 2.8 : n.role === 'superstar' ? 2.3 : 1.7}
              fill={fillColor}
            />
          );
        })}

        {/* Player Vessel Heading Triangle */}
        <g transform={`translate(${px}, ${py}) rotate(${headingDeg})`}>
          <polygon points="0,-4.5 3.2,3.5 -3.2,3.5" fill="#ffffff" stroke="#0284c7" strokeWidth="0.9" />
        </g>
      </svg>
      <div className="mt-1 flex items-center justify-between px-1 text-[10px] text-slate-300">
        <span>{activeDistress ? 'SOS Canal 16' : '32 localités'}</span>
        <span className="text-amber-300">{npcPositions.length} navires</span>
      </div>
    </div>
  );
};
