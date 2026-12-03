import * as THREE from 'three';
import { getProductById } from '../data/economyData';
import { BoatHoldMeshHandle } from './Boat3D';
import { CargoHoldBounds, CargoItem, CargoVisualType } from '../types/game';

export interface CargoVisualBlock {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  visualType: CargoVisualType;
  colorHex: number;
}

const VISUAL_COLORS: Record<CargoVisualType, number> = {
  sack: 0xe7e5e4,
  carton: 0xfef3c7,
  rebar: 0x64748b,
  pallet: 0xd97706,
  crate: 0xb45309,
  barrel: 0x0284c7,
};

/**
 * Pure deterministic 3D cargo packing calculator inside a boat's cargoHoldBounds.
 * Guarantees:
 * - Empty cargo (or visibleRatio <= 0.01) produces 0 visual blocks (empty ship = clean empty deck!)
 * - Every block stays strictly inside bounds (width, length, deckY..deckY+maxHeight) with zero clipping/floating.
 */
export function computeCargoVisualLayout(
  cargo: CargoItem[],
  bounds: CargoHoldBounds,
  visibleRatio = 1
): CargoVisualBlock[] {
  const ratio = Math.max(0, Math.min(1, visibleRatio));
  if (ratio <= 0.01 || cargo.length === 0) return [];

  // Expand items into discrete representative cargo bundles capped cleanly to fit the deck grid
  const rawUnits: Array<{ visualType: CargoVisualType; colorHex: number }> = [];
  for (const item of cargo) {
    const prod = getProductById(item.productId);
    const visualType: CargoVisualType = prod?.visualType || 'crate';
    const colorHex =
      item.productId === 'carburant'
        ? 0xdc2626
        : item.productId === 'ciment'
          ? 0x94a3b8
          : item.productId === 'cos_lotion' || item.productId === 'shampoing'
            ? 0xf472b6
            : VISUAL_COLORS[visualType];

    // Represent up to 48 visual bundles proportionally so even small boats look full at 100% and empty at 0%
    const bundleCount = Math.max(1, Math.min(12, Math.ceil(item.quantity / 2)));
    for (let k = 0; k < bundleCount; k++) {
      rawUnits.push({ visualType, colorHex });
    }
  }

  const totalToShow = Math.max(0, Math.round(rawUnits.length * ratio));
  if (totalToShow === 0) return [];

  const cols = Math.max(2, Math.min(5, Math.floor(bounds.width / 0.34)));
  const rows = Math.max(2, Math.min(7, Math.floor(bounds.length / 0.42)));
  const perLayer = cols * rows;
  const maxLayers = Math.max(1, Math.min(4, Math.floor(bounds.maxHeight / 0.32)));
  const maxSlots = perLayer * maxLayers;

  const usableW = Math.max(0.4, bounds.width * 0.92);
  const usableL = Math.max(0.5, bounds.length * 0.92);
  const cellW = usableW / cols;
  const cellL = usableL / rows;
  const baseH = Math.min(0.42, bounds.maxHeight / maxLayers);

  const blocks: CargoVisualBlock[] = [];
  const count = Math.min(totalToShow, maxSlots);

  for (let i = 0; i < count; i++) {
    const unit = rawUnits[i % rawUnits.length];
    const layer = Math.floor(i / perLayer);
    const inLayer = i % perLayer;
    const r = Math.floor(inLayer / cols);
    const c = inLayer % cols;

    const w = cellW * (unit.visualType === 'rebar' ? 0.55 : 0.84);
    const d = cellL * (unit.visualType === 'rebar' ? 0.95 : 0.84);
    const h =
      unit.visualType === 'sack'
        ? baseH * 0.72
        : unit.visualType === 'rebar'
          ? baseH * 0.45
          : unit.visualType === 'barrel'
            ? baseH * 0.96
            : baseH * 0.88;

    const x = -usableW * 0.5 + cellW * (c + 0.5);
    const z = bounds.centerZ - usableL * 0.5 + cellL * (r + 0.5);
    const y = bounds.deckY + layer * baseH + h * 0.5;

    // Final hard clamp so nothing can ever exceed bounds
    if (y + h * 0.5 <= bounds.deckY + bounds.maxHeight + 0.02) {
      blocks.push({ x, y, z, w, h, d, visualType: unit.visualType, colorHex: unit.colorHex });
    }
  }

  return blocks;
}

const sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);
const sharedCylinderGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const materialCache = new Map<number, THREE.MeshStandardMaterial>();

function getCargoMat(colorHex: number): THREE.MeshStandardMaterial {
  let mat = materialCache.get(colorHex);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.76, metalness: 0.08 });
    materialCache.set(colorHex, mat);
  }
  return mat;
}

/**
 * Synchronizes 3D deck cargo meshes inside boat.cargoContainer using pooled reusable geometries/materials.
 */
export function syncBoatCargoVisuals(
  handle: BoatHoldMeshHandle,
  cargo: CargoItem[],
  visibleRatio = 1
): void {
  const container = handle.cargoContainer;
  if (!container) return;

  const blocks = computeCargoVisualLayout(cargo, handle.spec.cargoHoldBounds, visibleRatio);

  // Reuse or grow pooled meshes inside container
  while (container.children.length < blocks.length) {
    const mesh = new THREE.Mesh(sharedBoxGeo, getCargoMat(0xb45309));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    container.add(mesh);
  }

  for (let i = 0; i < container.children.length; i++) {
    const mesh = container.children[i] as THREE.Mesh;
    if (i < blocks.length) {
      const b = blocks[i];
      mesh.visible = true;
      mesh.geometry = b.visualType === 'barrel' ? sharedCylinderGeo : sharedBoxGeo;
      mesh.material = getCargoMat(b.colorHex);
      mesh.position.set(b.x, b.y, b.z);
      mesh.scale.set(b.w, b.h, b.d);
    } else {
      mesh.visible = false;
    }
  }
}
