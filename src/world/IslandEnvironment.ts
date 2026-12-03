import * as THREE from 'three';
import { EXPLORATION_ZONES, FISHING_ZONES, LOCALITIES, REEF_HAZARDS } from '../data/worldData';
import { sampleIslandTerrainHeight } from '../physics/boatPhysics';
import { GraphicsQuality } from '../types/game';

/**
 * Generates the Haitian North-West landscape:
 * - Île de la Tortue & Grande Terre terrain with sand beaches, cliffs & tropical green hills
 * - Instanced palm trees across coasts
 * - Reefs, sandbars, navigation buoys, fishing zone rings, exploration beacons, and circling seagulls
 */
export class IslandEnvironment {
  public readonly group = new THREE.Group();
  private readonly buoys: THREE.Group[] = [];
  private readonly gulls: THREE.Group[] = [];
  private readonly zoneRings: THREE.Mesh[] = [];

  constructor(quality: GraphicsQuality, enableShadows: boolean) {
    this.buildTerrain(quality, enableShadows);
    this.buildPalms(quality);
    this.buildReefsAndBuoys();
    this.buildFishingAndExplorationMarkers();
    this.buildSeagulls(quality);
  }

  private buildTerrain(quality: GraphicsQuality, enableShadows: boolean): void {
    const segsX = quality === 'bas' ? 110 : quality === 'moyen' ? 160 : 210;
    const segsZ = quality === 'bas' ? 76 : quality === 'moyen' ? 105 : 136;
    const width = 1750;
    const depth = 920;

    const geo = new THREE.PlaneGeometry(width, depth, segsX, segsZ);
    geo.rotateX(-Math.PI / 2);
    // Center over full North-West & North Haiti corridor (Môle-Saint-Nicolas to Cap-Haïtien + Tortuga)
    geo.translate(0, 0, 35);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = sampleIslandTerrainHeight(x, z);
      pos.setY(i, h);

      if (h < -0.5) {
        col.setHex(0x0d5c63);
      } else if (h < 1.8) {
        // Golden Caribbean beach sand
        col.setHex(0xe6cf9a);
      } else if (h < 5.5) {
        // Coastal limestone & scrub
        col.setHex(0x6c9a55);
      } else if (h < 15.0) {
        // Lush tropical hills
        col.setHex(0x2d6a3e);
      } else {
        // High mountain ridges
        col.setHex(0x1f4d2e);
      }

      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    });

    const terrainMesh = new THREE.Mesh(geo, mat);
    terrainMesh.receiveShadow = enableShadows;
    terrainMesh.castShadow = enableShadows;
    this.group.add(terrainMesh);
  }

  private buildPalms(quality: GraphicsQuality): void {
    const maxPalms = quality === 'bas' ? 110 : quality === 'moyen' ? 200 : 300;
    const positions: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];

    // Sample deterministic coastal spots on Île de la Tortue and Grande Terre (Môle to Cap)
    for (let i = 0; i < 2400 && positions.length < maxPalms; i++) {
      const rx = -660 + ((i * 89) % 1340);
      const rz = -205 + ((i * 149) % 450);
      const h = sampleIslandTerrainHeight(rx, rz);
      if (h > 1.0 && h < 12.0) {
        // Keep clear of port plazas
        const nearPort = LOCALITIES.some((p) => Math.hypot(p.x - rx, p.z - rz) < 18);
        if (!nearPort) {
          positions.push({
            x: rx,
            y: h - 0.1,
            z: rz,
            scale: 0.85 + ((i * 19) % 35) / 100,
            rot: (i * 1.7) % (Math.PI * 2),
          });
        }
      }
    }

    if (positions.length === 0) return;

    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 3.8, 6);
    trunkGeo.translate(0, 1.9, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.9 });

    const crownGeo = new THREE.ConeGeometry(1.75, 1.55, 6);
    crownGeo.translate(0, 4.1, 0);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2f8545, roughness: 0.78 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, positions.length);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    positions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0.08 * Math.sin(p.rot), p.rot, 0.08 * Math.cos(p.rot));
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      crowns.setMatrixAt(idx, dummy.matrix);
      tint.setHSL(0.35 + (idx % 5) * 0.015, 0.52, 0.35 + (idx % 4) * 0.04);
      crowns.setColorAt(idx, tint);
    });

    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.group.add(trunks, crowns);
  }

  private buildReefsAndBuoys(): void {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92, flatShading: true });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xe9d5a1, roughness: 0.9 });
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.48, depthWrite: false });
    const buoyRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.2 });
    const buoyGreenMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4, metalness: 0.2 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    for (let i = 0; i < REEF_HAZARDS.length; i++) {
      const reef = REEF_HAZARDS[i];
      if (reef.isSandbar) {
        const bank = new THREE.Mesh(new THREE.CylinderGeometry(reef.radius * 0.65, reef.radius * 0.88, 1.3, 14), sandMat);
        bank.position.set(reef.x, -0.25, reef.z);
        this.group.add(bank);
      } else {
        for (let r = 0; r < 4; r++) {
          const angle = (r / 4) * Math.PI * 2 + i;
          const dist = (r === 0 ? 0 : reef.radius * 0.35);
          const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(2.2 + (r % 2) * 1.1, 0),
            rockMat
          );
          rock.position.set(reef.x + Math.cos(angle) * dist, 0.2, reef.z + Math.sin(angle) * dist);
          rock.scale.set(1.4, 0.7, 1.2);
          this.group.add(rock);
        }
      }

      // Breaking surf foam ring around reef
      const foam = new THREE.Mesh(new THREE.RingGeometry(reef.radius * 0.72, reef.radius * 0.95, 24), foamMat);
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(reef.x, 0.08, reef.z);
      this.group.add(foam);

      // Cardinal danger buoy marking reef perimeter
      const buoyGroup = new THREE.Group();
      buoyGroup.position.set(reef.x + reef.radius * 0.92, 0, reef.z);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.85, 1.1, 10),
        i % 2 === 0 ? buoyRedMat : buoyGreenMat
      );
      base.position.y = 0.2;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 1.5, 8), buoyRedMat);
      tower.position.y = 1.3;
      const topLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), beaconMat);
      topLamp.position.y = 2.15;
      buoyGroup.add(base, tower, topLamp);
      this.group.add(buoyGroup);
      this.buoys.push(buoyGroup);
    }
  }

  private buildFishingAndExplorationMarkers(): void {
    const fishRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const expRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (const fz of FISHING_ZONES) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(fz.radius * 0.85, fz.radius * 0.95, 32), fishRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(fz.x, 0.12, fz.z);
      this.group.add(ring);
      this.zoneRings.push(ring);
    }

    for (const ez of EXPLORATION_ZONES) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(ez.radius * 0.8, ez.radius * 0.94, 28), expRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(ez.x, 0.14, ez.z);
      this.group.add(ring);
      this.zoneRings.push(ring);
    }
  }

  private buildSeagulls(quality: GraphicsQuality): void {
    const count = quality === 'bas' ? 6 : 14;
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(0.75, 0.26);

    for (let i = 0; i < count; i++) {
      const port = LOCALITIES[i % LOCALITIES.length];
      const gull = new THREE.Group();
      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      leftWing.position.x = -0.35;
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.position.x = 0.35;
      gull.add(leftWing, rightWing);
      gull.userData = {
        cx: port.x,
        cz: port.z,
        radius: 14 + (i % 5) * 4,
        speed: 0.45 + (i % 3) * 0.15,
        phase: i * 1.3,
        alt: 13 + (i % 4) * 3,
      };
      this.group.add(gull);
      this.gulls.push(gull);
    }
  }

  public update(timeSec: number, waveHeight: number): void {
    // Bob navigation buoys on waves
    for (let i = 0; i < this.buoys.length; i++) {
      const b = this.buoys[i];
      b.position.y = Math.sin(timeSec * 1.9 + i) * 0.22 * waveHeight;
      b.rotation.z = Math.cos(timeSec * 1.6 + i) * 0.12;
      b.rotation.x = Math.sin(timeSec * 1.4 + i) * 0.1;
    }

    // Gentle pulse on fishing & exploration zone rings
    for (let i = 0; i < this.zoneRings.length; i++) {
      this.zoneRings[i].rotation.z = timeSec * 0.15 * (i % 2 === 0 ? 1 : -1);
    }

    // Circle seagulls over coastal harbors
    for (const gull of this.gulls) {
      const d = gull.userData;
      const a = timeSec * d.speed + d.phase;
      gull.position.set(d.cx + Math.cos(a) * d.radius, d.alt + Math.sin(timeSec * 1.8 + d.phase) * 0.8, d.cz + Math.sin(a) * d.radius);
      gull.rotation.y = -a;
      const flap = Math.sin(timeSec * 9 + d.phase) * 0.35;
      gull.children[0].rotation.z = flap;
      gull.children[1].rotation.z = -flap;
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
