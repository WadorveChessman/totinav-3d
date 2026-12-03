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
  size = 156,
}) => {
  const mapX = (wx: number) => ((wx + 420) / 980) * size;
  const mapY = (wz: number) => ((wz + 240) / 460) * size;

  const px = mapX(playerX);
  const py = mapY(playerZ);

  const routePointsAttr =
    routeWaypoints && routeWaypoints.length >= 2
      ? routeWaypoints.map((w) => `${mapX(w.x).toFixed(1)},${(mapY(w.z) * 0.62).toFixed(1)}`).join(' ')
      : null;

  return (
    <div
      className="rounded-xl border border-sky-400/30 bg-[#051828]/90 p-1.5 shadow-lg pointer-events-auto"
      aria-label="Carte radar maritime de TÒTINAV"
    >
      <svg
        width={size}
        height={Math.round(size * 0.62)}
        viewBox={`0 0 ${size} ${size * 0.62}`}
        className="block rounded-lg bg-[#07263f]"
      >
        {/* Île de la Tortue silhouette */}
        <ellipse
          cx={mapX(0)}
          cy={mapY(-112) * 0.62}
          rx={size * 0.17}
          ry={size * 0.065}
          fill="#1f5c43"
          opacity="0.85"
        />
        {/* Grande Terre southern coastline */}
        <path
          d={`M 0 ${size * 0.62} L 0 ${mapY(105) * 0.62} Q ${size * 0.4} ${mapY(75) * 0.62} ${size} ${mapY(155) * 0.62} L ${size} ${size * 0.62} Z`}
          fill="#24523b"
          opacity="0.85"
        />

        {/* Safe Guided Maritime Route Polyline */}
        {routePointsAttr && (
          <polyline
            points={routePointsAttr}
            fill="none"
            stroke="#34d399"
            strokeWidth="1.6"
            strokeDasharray="3 2"
            opacity="0.95"
          />
        )}

        {/* Reef hazards */}
        {REEF_HAZARDS.map((r) => (
          <circle
            key={r.id}
            cx={mapX(r.x)}
            cy={mapY(r.z) * 0.62}
            r={2}
            fill={r.isSandbar ? '#fbbf24' : '#f87171'}
            opacity="0.75"
          />
        ))}

        {/* Fishing & Exploration zones */}
        {FISHING_ZONES.map((f) => (
          <circle
            key={f.id}
            cx={mapX(f.x)}
            cy={mapY(f.z) * 0.62}
            r={3}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="0.9"
            opacity="0.75"
          />
        ))}
        {EXPLORATION_ZONES.map((e) => (
          <circle
            key={e.id}
            cx={mapX(e.x)}
            cy={mapY(e.z) * 0.62}
            r={2.5}
            fill="none"
            stroke="#fbbf24"
            strokeWidth="0.9"
          />
        ))}

        {/* 12 Ports */}
        {LOCALITIES.map((port) => (
          <circle key={port.id} cx={mapX(port.x)} cy={mapY(port.z) * 0.62} r={2.3} fill="#e2e8f0" />
        ))}

        {/* Route Waypoints & Destination Marker */}
        {routeWaypoints &&
          routeWaypoints.slice(1).map((w, idx, arr) => {
            const isDest = idx === arr.length - 1;
            return (
              <circle
                key={`${w.x}-${w.z}-${idx}`}
                cx={mapX(w.x)}
                cy={mapY(w.z) * 0.62}
                r={isDest ? 4.2 : 2.1}
                fill={isDest ? 'none' : '#34d399'}
                stroke={isDest ? '#22d3ee' : 'none'}
                strokeWidth="1.5"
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
              cy={mapY(tz) * 0.62}
              r={4.5}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="1.5"
            />
          );
        })}

        {/* Active VHF Distress Beacon */}
        {activeDistress && activeDistress.phase !== 'resolved' && activeDistress.phase !== 'failed' && (
          <g data-testid="radar-distress-marker">
            <circle
              cx={mapX(activeDistress.x)}
              cy={mapY(activeDistress.z) * 0.62}
              r={6.5}
              fill="rgba(244, 63, 94, 0.25)"
              stroke="#fb7185"
              strokeWidth="1.6"
            />
            <circle cx={mapX(activeDistress.x)} cy={mapY(activeDistress.z) * 0.62} r={2.4} fill="#f43f5e" />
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
              cy={mapY(n.z) * 0.62}
              r={isDistressed || isRescuer ? 3.1 : n.role === 'superstar' ? 2.6 : 1.9}
              fill={fillColor}
            />
          );
        })}

        {/* Player Vessel Heading Triangle */}
        <g transform={`translate(${px}, ${py * 0.62}) rotate(${headingDeg})`}>
          <polygon points="0,-5 3.5,4 -3.5,4" fill="#ffffff" stroke="#0284c7" strokeWidth="1" />
        </g>
      </svg>
      <div className="mt-1 flex items-center justify-between px-1 text-[10px] text-slate-300">
        <span>{activeDistress ? 'SOS Canal 16' : 'Route guidée'}</span>
        <span className="text-amber-300">{npcPositions.length} navires</span>
      </div>
    </div>
  );
};
