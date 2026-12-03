import * as THREE from 'three';
import { LOCALITIES } from '../data/worldData';
import { GraphicsQuality, Locality } from '../types/game';

interface LighthouseBeam {
  pivot: THREE.Group;
  cone: THREE.Mesh;
}

interface FloatingBuoy {
  mesh: THREE.Group;
  phase: number;
}

/**
 * Builds organized 3D coastal ports for all 12 Haitian localities:
 * - Marked channel entrance buoys (port green / starboard red) + waiting mooring buoy
 * - Visible docking target ring on the water ahead of the quay
 * - Stone/wood jetties extending into navigable water
 * - Cargo staging crates, repair crane, fuel tank, houses & lighthouses
 * - Moored artisanal boats & animated port workers
 */
export class PortEnvironment {
  public readonly group = new THREE.Group();
  private readonly lighthouseBeams: LighthouseBeam[] = [];
  private readonly harborLampMeshes: THREE.Mesh[] = [];
  private readonly mooredBoats: THREE.Group[] = [];
  private readonly portPeople: THREE.Group[] = [];
  private readonly channelBuoys: FloatingBuoy[] = [];
  private readonly dockZones = new Map<string, THREE.Mesh>();
  private highlightedPortId: string | null = null;
  private highlightedSpeedOk = true;
  private highlightedCanDock = false;

  constructor(quality: GraphicsQuality, enableShadows: boolean) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5132, roughness: 0.88 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
    const roofBlueMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.65 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.7 });
    const fuelMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.3 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const greenBuoyMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45 });
    const redBuoyMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const amberBuoyMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });

    const houseColors = [0xfef3c7, 0xbae6fd, 0xfecdd3, 0xd9f99d, 0xfed7aa];

    for (let i = 0; i < LOCALITIES.length; i++) {
      const port = LOCALITIES[i];
      const portGroup = new THREE.Group();
      portGroup.position.set(port.x, 0, port.z);
      // Orient port facing toward open sea (-Z local = seaward along harborAngle)
      portGroup.rotation.y = -port.harborAngle;
      this.group.add(portGroup);

      const isMajor = port.id === 'port-de-paix' || port.id === 'cap-haitien' || port.id === 'basse-terre';
      const pierLen = isMajor ? 18 : 13;

      // 1. Main Wooden/Stone Jetty Pier
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(isMajor ? 6.5 : 4.6, 0.7, pierLen),
        isMajor ? stoneMat : woodMat
      );
      pier.position.set(0, 0.85, 8);
      pier.castShadow = enableShadows;
      pier.receiveShadow = enableShadows;
      portGroup.add(pier);

      // Pier pilings
      for (let p = -1; p <= 1; p += 2) {
        for (let z = 1; z <= pierLen - 2; z += 4.5) {
          const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 2.5, 6), woodMat);
          piling.position.set(p * (isMajor ? 2.8 : 1.9), -0.1, 8 - pierLen * 0.5 + z);
          portGroup.add(piling);
        }
      }

      // 1B. Maritime Entrance Channel Buoys (Port Green / Starboard Red) & Waiting Buoy
      const channelSpread = isMajor ? 7.5 : 6.0;
      for (const [side, zPos, mat] of [
        [-channelSpread, -17, greenBuoyMat],
        [channelSpread, -17, redBuoyMat],
        [-channelSpread * 0.85, -8, greenBuoyMat],
        [channelSpread * 0.85, -8, redBuoyMat],
        [-channelSpread * 1.25, -2.5, amberBuoyMat],
      ] as Array<[number, number, THREE.MeshStandardMaterial]>) {
        const buoy = new THREE.Group();
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.55, 8), mat);
        base.position.y = 0.2;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.05, 6), metalMat);
        mast.position.y = 0.85;
        const topLight = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), lampMat);
        topLight.position.y = 1.42;
        buoy.add(base, mast, topLight);
        buoy.position.set(side, 0, zPos);
        portGroup.add(buoy);
        this.channelBuoys.push({ mesh: buoy, phase: i * 1.3 + zPos * 0.2 });
      }

      // 1C. Visible Water Docking Ring right in front of the pier head
      const ringGeo = new THREE.RingGeometry(2.6, 3.6, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const dockRing = new THREE.Mesh(ringGeo, ringMat);
      dockRing.position.set(0, 0.18, -1.6);
      portGroup.add(dockRing);
      this.dockZones.set(port.id, dockRing);

      // 2. Coastal Village Buildings & Market Warehouse behind the pier
      const buildingCount = quality === 'bas' ? (isMajor ? 4 : 2) : isMajor ? 7 : 4;
      for (let b = 0; b < buildingCount; b++) {
        const bx = (b - (buildingCount - 1) * 0.5) * 6.2;
        const bz = 17.5 + (b % 2) * 3.8;
        const bw = 3.6 + (b % 2) * 1.4;
        const bh = 2.6 + (b % 3) * 0.8;
        const bd = 3.4;

        const wallMat = new THREE.MeshStandardMaterial({
          color: houseColors[(i + b) % houseColors.length],
          roughness: 0.82,
        });
        const house = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), wallMat);
        house.position.set(bx, 0.9 + bh * 0.5, bz);
        house.castShadow = enableShadows;
        portGroup.add(house);

        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(bw * 0.82, 1.4, 4),
          b % 2 === 0 ? roofMat : roofBlueMat
        );
        roof.rotation.y = Math.PI / 4;
        roof.position.set(bx, 0.9 + bh + 0.7, bz);
        portGroup.add(roof);
      }

      // 3. Fuel Station & Cargo Crates Zone on Quay
      const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.2, 10), fuelMat);
      fuelTank.rotation.z = Math.PI / 2;
      fuelTank.position.set(-4.5, 2.0, 12.5);
      portGroup.add(fuelTank);

      const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 1.15), crateMat);
      crate1.position.set(3.2, 1.65, 12.8);
      const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.9), crateMat);
      crate2.position.set(4.3, 1.6, 13.1);
      const sack = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.8), sackMat);
      sack.position.set(3.6, 2.35, 12.8);
      portGroup.add(crate1, crate2, sack);

      // 4. Shipyard Repair Crane (when port has shipyard)
      if (port.hasShipyard) {
        const mast = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.8, 0.45), metalMat);
        mast.position.set(3.6, 3.8, 10.5);
        const boom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 4.4), metalMat);
        boom.rotation.x = -0.35;
        boom.position.set(3.6, 6.2, 8.6);
        portGroup.add(mast, boom);
      }

      // 5. Harbor Lanterns for Night Visibility
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), lampMat);
      lamp.position.set(0, 3.6, 2.2);
      portGroup.add(lamp);
      this.harborLampMeshes.push(lamp);

      // 6. Lighthouse with Rotating Night Beam
      if (port.hasLighthouse) {
        this.buildLighthouse(portGroup, port, enableShadows);
      }

      // 7. Moored Artisanal Boats bobbing beside the pier
      const moored = new THREE.Group();
      const mHull = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.45, 3.4),
        new THREE.MeshStandardMaterial({ color: port.paletteColor, roughness: 0.6 })
      );
      mHull.position.y = 0.25;
      moored.add(mHull);
      moored.position.set(isMajor ? 4.8 : 3.6, 0, 5.5);
      moored.userData = { phase: i * 1.4 };
      portGroup.add(moored);
      this.mooredBoats.push(moored);

      // 8. Living Port Activity (Fishermen, Merchants, Mechanics silhouettes moving along pier)
      if (quality !== 'bas') {
        for (let p = 0; p < 3; p++) {
          const person = new THREE.Group();
          const torso = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.2, 0.75, 6),
            new THREE.MeshStandardMaterial({ color: p === 0 ? 0xf59e0b : p === 1 ? 0x0ea5e9 : 0xef4444 })
          );
          torso.position.y = 0.55;
          const head = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 6, 6),
            new THREE.MeshStandardMaterial({ color: 0x5c3a21 })
          );
          head.position.y = 1.08;
          person.add(torso, head);
          person.position.set((p - 1) * 1.3, 1.2, 6 + p * 2.4);
          person.userData = { baseZ: person.position.z, phase: i + p * 1.7 };
          portGroup.add(person);
          this.portPeople.push(person);
        }
      }
    }
  }

  public setHighlightedPort(portId: string | null, canDock: boolean, speedOk: boolean): void {
    this.highlightedPortId = portId;
    this.highlightedCanDock = canDock;
    this.highlightedSpeedOk = speedOk;
  }

  private buildLighthouse(portGroup: THREE.Group, _port: Locality, enableShadows: boolean): void {
    const towerMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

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
    const beamGeo = new THREE.ConeGeometry(5.5, 42, 12, 1, true);
    beamGeo.translate(0, -21, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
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
        const pulse = 1 + Math.sin(timeSec * 4.2) * 0.12;
        ring.scale.set(pulse, 1, pulse);
        mat.color.setHex(
          this.highlightedCanDock ? (this.highlightedSpeedOk ? 0x10b981 : 0xf59e0b) : 0x22d3ee
        );
        mat.opacity = 0.72;
      } else {
        ring.scale.set(1, 1, 1);
        mat.color.setHex(0x38bdf8);
        mat.opacity = 0.25;
      }
    }

    for (const person of this.portPeople) {
      const { baseZ, phase } = person.userData;
      person.position.z = baseZ + Math.sin(timeSec * 1.1 + phase) * 1.6;
      person.rotation.y = Math.cos(timeSec * 1.1 + phase) >= 0 ? 0 : Math.PI;
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material.dispose();
      }
    });
  }
}
