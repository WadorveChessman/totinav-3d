import * as THREE from 'three';
import { LOCALITIES } from '../data/worldData';
import { GraphicsQuality, LoadingProcessState, Locality } from '../types/game';

interface LighthouseBeam {
  pivot: THREE.Group;
  cone: THREE.Mesh;
}

interface FloatingBuoy {
  mesh: THREE.Group;
  phase: number;
}

interface DockWorker {
  group: THREE.Group;
  carryBox: THREE.Mesh;
  baseX: number;
  baseZ: number;
  phase: number;
}

interface PortDockStaging {
  group: THREE.Group;
  crates: THREE.Mesh[];
  workers: DockWorker[];
}

/**
 * Builds organized 3D coastal ports for all 32 Haitian localities (20 Tortuga + 12 Grande Terre):
 * - Category A (petits embarcadères): light timber pier, marker lantern & artisanal canoe
 * - Category B (ports locaux): reinforced wood/stone quay, market warehouse, fuel barrels & local boats
 * - Category C (grands ports commerciaux): concrete deep-water quay, gantry crane, staging pallets, lighthouse & freighters
 * - Animated dock staging cargo & port workers carrying crates onto the vessel during LoadingSystem operations
 */
export class PortEnvironment {
  public readonly group = new THREE.Group();
  private readonly lighthouseBeams: LighthouseBeam[] = [];
  private readonly harborLampMeshes: THREE.Mesh[] = [];
  private readonly mooredBoats: THREE.Group[] = [];
  private readonly portPeople: THREE.Group[] = [];
  private readonly channelBuoys: FloatingBuoy[] = [];
  private readonly dockZones = new Map<string, THREE.Mesh>();
  private readonly dockStaging = new Map<string, PortDockStaging>();

  private highlightedPortId: string | null = null;
  private highlightedSpeedOk = true;
  private highlightedCanDock = false;
  private activeLoading: LoadingProcessState | null = null;

  constructor(quality: GraphicsQuality, enableShadows: boolean) {
    // Shared materials across all 32 ports for lightweight WebGL performance
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5132, roughness: 0.88 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
    const roofBlueMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.65 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.7 });
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.45 });
    const fuelMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.3 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.9 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const greenBuoyMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45 });
    const redBuoyMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const amberBuoyMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
    const towerMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const workerVestMats = [
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.65 }),
    ];

    const houseColors = [0xfef3c7, 0xbae6fd, 0xfecdd3, 0xd9f99d, 0xfed7aa];
    const houseWallMats = houseColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 }));

    // Shared reusable geometries
    const pilingGeo = new THREE.CylinderGeometry(0.18, 0.2, 2.4, 6);
    const buoyBaseGeo = new THREE.CylinderGeometry(0.4, 0.52, 0.52, 8);
    const buoyMastGeo = new THREE.CylinderGeometry(0.07, 0.09, 1.0, 6);
    const buoyLightGeo = new THREE.SphereGeometry(0.15, 6, 6);
    const lanternGeo = new THREE.SphereGeometry(0.36, 8, 8);
    const dockRingGeo = new THREE.RingGeometry(2.6, 3.6, 26);
    dockRingGeo.rotateX(-Math.PI / 2);
    const stagingBoxGeo = new THREE.BoxGeometry(0.85, 0.65, 0.85);
    const carryBoxGeo = new THREE.BoxGeometry(0.42, 0.34, 0.42);
    const torsoGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.72, 6);
    const headGeo = new THREE.SphereGeometry(0.15, 6, 6);
    const lighthouseBeamGeo = new THREE.ConeGeometry(5.5, 42, 12, 1, true);
    lighthouseBeamGeo.translate(0, -21, 0);
    lighthouseBeamGeo.rotateX(Math.PI / 2);
    const lighthouseBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (let i = 0; i < LOCALITIES.length; i++) {
      const port = LOCALITIES[i];
      const portGroup = new THREE.Group();
      portGroup.position.set(port.x, 0, port.z);
      portGroup.rotation.y = -port.harborAngle;
      this.group.add(portGroup);

      const cat = port.portCategory;
      const isCatC = cat === 'C';
      const isCatB = cat === 'B';
      const pierLen = isCatC ? 19 : isCatB ? 14 : 10.5;
      const pierWidth = isCatC ? 7.2 : isCatB ? 5.0 : 3.4;

      // 1. Pier structure differentiated by Category A / B / C
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(pierWidth, isCatC ? 0.9 : 0.65, pierLen),
        isCatC ? concreteMat : isCatB ? stoneMat : woodMat
      );
      pier.position.set(0, isCatC ? 0.95 : 0.78, 8);
      pier.castShadow = enableShadows;
      pier.receiveShadow = enableShadows;
      portGroup.add(pier);

      // Pier pilings
      const pilingZStep = isCatC ? 4.5 : 4.2;
      for (let p = -1; p <= 1; p += 2) {
        for (let z = 1.5; z <= pierLen - 1.5; z += pilingZStep) {
          const piling = new THREE.Mesh(pilingGeo, woodMat);
          piling.position.set(p * (pierWidth * 0.42), -0.1, 8 - pierLen * 0.5 + z);
          portGroup.add(piling);
        }
      }

      // 1B. Entrance Channel Buoys (Category B & C get full approach gate; Category A gets lighter approach pair)
      const channelSpread = isCatC ? 7.8 : isCatB ? 6.2 : 4.8;
      const buoySpecs: Array<[number, number, THREE.MeshStandardMaterial]> = isCatAOnly(cat)
        ? [
            [-channelSpread, -11, greenBuoyMat],
            [channelSpread, -11, redBuoyMat],
          ]
        : [
            [-channelSpread, -17, greenBuoyMat],
            [channelSpread, -17, redBuoyMat],
            [-channelSpread * 0.85, -8, greenBuoyMat],
            [channelSpread * 0.85, -8, redBuoyMat],
            [-channelSpread * 1.2, -2.5, amberBuoyMat],
          ];

      for (const [side, zPos, mat] of buoySpecs) {
        const buoy = new THREE.Group();
        const base = new THREE.Mesh(buoyBaseGeo, mat);
        base.position.y = 0.2;
        const mast = new THREE.Mesh(buoyMastGeo, metalMat);
        mast.position.y = 0.82;
        const topLight = new THREE.Mesh(buoyLightGeo, lampMat);
        topLight.position.y = 1.38;
        buoy.add(base, mast, topLight);
        buoy.position.set(side, 0, zPos);
        portGroup.add(buoy);
        this.channelBuoys.push({ mesh: buoy, phase: i * 1.1 + zPos * 0.2 });
      }

      // 1C. Docking Zone Ring
      const ringMat = new THREE.MeshBasicMaterial({
        color: isCatC ? 0x38bdf8 : isCatB ? 0x2dd4bf : 0x4ade80,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const dockRing = new THREE.Mesh(dockRingGeo, ringMat);
      dockRing.position.set(0, 0.18, isCatC ? -2.2 : -1.5);
      if (isCatC) dockRing.scale.set(1.2, 1, 1.2);
      portGroup.add(dockRing);
      this.dockZones.set(port.id, dockRing);

      // 2. Coastal Village Buildings & Commercial Warehouses
      const buildingCount =
        quality === 'bas' ? (isCatC ? 3 : isCatB ? 2 : 1) : isCatC ? 6 : isCatB ? 4 : 2;
      for (let b = 0; b < buildingCount; b++) {
        const bx = (b - (buildingCount - 1) * 0.5) * 6.0;
        const bz = 17.5 + (b % 2) * 3.6;
        const bw = isCatC && b === 0 ? 5.6 : 3.4 + (b % 2) * 1.2;
        const bh = isCatC && b === 0 ? 3.8 : 2.4 + (b % 3) * 0.7;
        const bd = isCatC && b === 0 ? 4.4 : 3.2;

        const house = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, bd),
          isCatC && b === 0 ? stoneMat : houseWallMats[(i + b) % houseWallMats.length]
        );
        house.position.set(bx, 0.9 + bh * 0.5, bz);
        house.castShadow = enableShadows;
        portGroup.add(house);

        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(bw * 0.78, 1.3, 4),
          b % 2 === 0 ? roofMat : roofBlueMat
        );
        roof.rotation.y = Math.PI / 4;
        roof.position.set(bx, 0.9 + bh + 0.65, bz);
        portGroup.add(roof);
      }

      // 3. Fuel & Commercial Infrastructure for Cat B & C
      if (isCatB || isCatC) {
        const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.2, 10), fuelMat);
        fuelTank.rotation.z = Math.PI / 2;
        fuelTank.position.set(-4.5, 2.0, 12.6);
        portGroup.add(fuelTank);
      }

      // Permanent quay cargo accents
      const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 1.05), crateMat);
      crate1.position.set(pierWidth * 0.34, 1.6, 12.2);
      const sack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 0.75), sackMat);
      sack.position.set(pierWidth * 0.34 + 1.05, 1.45, 12.4);
      portGroup.add(crate1, sack);

      // 4. Heavy Cargo Crane / Shipyard Gantry (Cat C or hasShipyard)
      if (port.hasShipyard || isCatC) {
        const craneColorMat = isCatC ? craneMat : metalMat;
        const mast = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 0.45), craneColorMat);
        mast.position.set(3.8, 3.9, 10.2);
        const boom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 4.8), craneColorMat);
        boom.rotation.x = -0.35;
        boom.position.set(3.8, 6.5, 8.1);
        portGroup.add(mast, boom);
      }

      // 5. Harbor Lantern
      const lamp = new THREE.Mesh(lanternGeo, lampMat);
      lamp.position.set(0, 3.6, 2.2);
      portGroup.add(lamp);
      this.harborLampMeshes.push(lamp);

      // 6. Lighthouse with Rotating Night Beam
      if (port.hasLighthouse) {
        this.buildLighthouse(
          portGroup,
          enableShadows,
          towerMat,
          stripeMat,
          lampMat,
          lighthouseBeamGeo,
          lighthouseBeamMat
        );
      }

      // 7. Moored Boat matching Port Category
      const moored = new THREE.Group();
      const boatLen = isCatC ? 5.2 : isCatB ? 4.0 : 3.0;
      const mHull = new THREE.Mesh(
        new THREE.BoxGeometry(isCatC ? 1.6 : 1.05, isCatC ? 0.65 : 0.42, boatLen),
        new THREE.MeshStandardMaterial({ color: port.paletteColor, roughness: 0.6 })
      );
      mHull.position.y = 0.25;
      moored.add(mHull);
      moored.position.set(pierWidth * 0.72, 0, 5.5);
      moored.userData = { phase: i * 1.4 };
      portGroup.add(moored);
      this.mooredBoats.push(moored);

      // 8. Living Port Workers & Dynamic Dock Loading Staging (for active loading animation!)
      const stagingGroup = new THREE.Group();
      const stagingCrates: THREE.Mesh[] = [];
      for (let c = 0; c < 6; c++) {
        const box = new THREE.Mesh(stagingBoxGeo, c % 2 === 0 ? crateMat : sackMat);
        box.position.set(-1.3 + (c % 3) * 0.95, 1.45 + Math.floor(c / 3) * 0.65, 3.2 + Math.floor(c / 3) * 0.9);
        box.visible = false; // Shown during active dock loading/unloading
        stagingGroup.add(box);
        stagingCrates.push(box);
      }

      const workers: DockWorker[] = [];
      if (quality !== 'bas' && (isCatB || isCatC || port.id === 'basse-terre')) {
        const count = isCatC ? 3 : 2;
        for (let p = 0; p < count; p++) {
          const person = new THREE.Group();
          const torso = new THREE.Mesh(torsoGeo, workerVestMats[p % workerVestMats.length]);
          torso.position.y = 0.55;
          const head = new THREE.Mesh(headGeo, skinMat);
          head.position.y = 1.08;
          const carryBox = new THREE.Mesh(carryBoxGeo, p % 2 === 0 ? sackMat : crateMat);
          carryBox.position.set(0, 0.75, -0.35);
          carryBox.visible = false;
          person.add(torso, head, carryBox);

          const bx = (p - 0.5) * 1.3;
          const bz = 5.5 + p * 2.2;
          person.position.set(bx, 1.25, bz);
          person.userData = { baseZ: bz, phase: i + p * 1.7 };
          portGroup.add(person);
          this.portPeople.push(person);
          workers.push({ group: person, carryBox, baseX: bx, baseZ: bz, phase: i + p * 1.7 });
        }
      }

      portGroup.add(stagingGroup);
      this.dockStaging.set(port.id, { group: stagingGroup, crates: stagingCrates, workers });
    }
  }

  public setHighlightedPort(portId: string | null, canDock: boolean, speedOk: boolean): void {
    this.highlightedPortId = portId;
    this.highlightedCanDock = canDock;
    this.highlightedSpeedOk = speedOk;
  }

  public setLoadingActivity(state: LoadingProcessState | null): void {
    this.activeLoading = state && state.active ? state : null;
  }

  private buildLighthouse(
    portGroup: THREE.Group,
    enableShadows: boolean,
    towerMat: THREE.MeshStandardMaterial,
    stripeMat: THREE.MeshStandardMaterial,
    lanternMat: THREE.MeshBasicMaterial,
    beamGeo: THREE.ConeGeometry,
    beamMat: THREE.MeshBasicMaterial
  ): void {
    const lhGroup = new THREE.Group();
    lhGroup.position.set(-7.5, 1.1, 12.5);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 6.0, 10), towerMat);
    lower.position.y = 3.0;
    lower.castShadow = enableShadows;
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 3.0, 10), stripeMat);
    mid.position.y = 7.5;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 2.4, 10), towerMat);
    upper.position.y = 10.2;
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.0, 10), lanternMat);
    lantern.position.y = 11.9;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.1, 10), stripeMat);
    cap.position.y = 12.9;

    lhGroup.add(lower, mid, upper, lantern, cap);

    const beamPivot = new THREE.Group();
    beamPivot.position.y = 11.9;
    const beamCone = new THREE.Mesh(beamGeo, beamMat);
    beamPivot.add(beamCone);
    lhGroup.add(beamPivot);

    portGroup.add(lhGroup);
    this.lighthouseBeams.push({ pivot: beamPivot, cone: beamCone });
  }

  public update(timeSec: number, waveHeight: number, harborLightsIntensity: number): void {
    const showLights = harborLightsIntensity > 0.2;

    for (let i = 0; i < this.lighthouseBeams.length; i++) {
      const b = this.lighthouseBeams[i];
      b.pivot.rotation.y = timeSec * 0.85 + i * 1.1;
      b.cone.visible = showLights;
    }

    for (const lamp of this.harborLampMeshes) {
      lamp.visible = showLights;
    }

    for (const m of this.mooredBoats) {
      const p = m.userData.phase;
      m.position.y = Math.sin(timeSec * 1.7 + p) * 0.14 * waveHeight;
      m.rotation.z = Math.cos(timeSec * 1.4 + p) * 0.08;
    }

    for (const buoy of this.channelBuoys) {
      buoy.mesh.position.y = Math.sin(timeSec * 1.9 + buoy.phase) * 0.12 * waveHeight;
      buoy.mesh.rotation.z = Math.cos(timeSec * 1.5 + buoy.phase) * 0.1;
    }

    for (const [id, ring] of this.dockZones.entries()) {
      const mat = ring.material as THREE.MeshBasicMaterial;
      const isTarget = id === this.highlightedPortId;
      if (isTarget) {
        const pulse = 1 + Math.sin(timeSec * 4.2) * 0.1;
        ring.scale.set(pulse, 1, pulse);
        mat.color.setHex(
          this.highlightedCanDock ? (this.highlightedSpeedOk ? 0x10b981 : 0xf59e0b) : 0x22d3ee
        );
        mat.opacity = 0.72;
      } else {
        ring.scale.set(1, 1, 1);
        mat.color.setHex(0x38bdf8);
        mat.opacity = 0.24;
      }
    }

    // Update regular pier workers and active cargo loading/unloading staging
    for (const [portId, staging] of this.dockStaging.entries()) {
      const isActiveLoadingPort = this.activeLoading && this.activeLoading.portId === portId;
      if (isActiveLoadingPort && this.activeLoading) {
        const progress = this.activeLoading.progress;
        // During loading, crates on dock decrease as they move onto the boat; during unloading, crates pile on dock!
        const dockRatio = this.activeLoading.mode === 'loading' ? 1 - progress : progress;
        const visibleCount = Math.max(0, Math.min(staging.crates.length, Math.round(dockRatio * staging.crates.length)));
        for (let c = 0; c < staging.crates.length; c++) {
          staging.crates[c].visible = c < visibleCount;
        }
        for (const w of staging.workers) {
          const shuttle = Math.sin(timeSec * 3.4 + w.phase);
          w.group.position.z = 2.0 + (shuttle * 0.5 + 0.5) * 7.5;
          w.group.rotation.y = Math.cos(timeSec * 3.4 + w.phase) >= 0 ? Math.PI : 0;
          // Worker holds a crate when walking toward the boat (loading) or away from boat (unloading)
          const walkingTowardBoat = w.group.rotation.y === 0;
          w.carryBox.visible = this.activeLoading.mode === 'loading' ? walkingTowardBoat : !walkingTowardBoat;
        }
      } else {
        for (let c = 0; c < staging.crates.length; c++) {
          staging.crates[c].visible = false;
        }
        for (const w of staging.workers) {
          w.carryBox.visible = false;
          w.group.position.z = w.baseZ + Math.sin(timeSec * 1.1 + w.phase) * 1.5;
          w.group.rotation.y = Math.cos(timeSec * 1.1 + w.phase) >= 0 ? 0 : Math.PI;
        }
      }
    }
  }

  public dispose(): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (!disposedGeos.has(m.geometry)) {
          disposedGeos.add(m.geometry);
          m.geometry.dispose();
        }
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => {
            if (!disposedMats.has(mat)) {
              disposedMats.add(mat);
              mat.dispose();
            }
          });
        } else if (!disposedMats.has(m.material)) {
          disposedMats.add(m.material);
          m.material.dispose();
        }
      }
    });
  }
}

function isCatAOnly(cat: Locality['portCategory']): boolean {
  return cat === 'A';
}
