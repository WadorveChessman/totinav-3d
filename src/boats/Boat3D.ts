import * as THREE from 'three';
import { BoatCustomization, BoatSpec } from '../types/game';

export interface BoatHoldMeshHandle {
  cargoContainer: THREE.Group;
  spec: BoatSpec;
}

export interface BoatMeshHandle extends BoatHoldMeshHandle {
  root: THREE.Group;
  hullGroup: THREE.Group;
  sailPivot?: THREE.Group;
  sailMesh?: THREE.Mesh;
  jibMesh?: THREE.Mesh;
  wakeMesh: THREE.Mesh;
  navLights: THREE.Mesh[];
  distressGroup: THREE.Group;
  smokePuffs: THREE.Mesh[];
  flareBeacon: THREE.Mesh;
  crewArms: THREE.Mesh[];
}

let cachedHullBump: THREE.CanvasTexture | null = null;
function getHullBumpTexture(): THREE.CanvasTexture {
  if (cachedHullBump) return cachedHullBump;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? '#686868' : '#969696';
    ctx.fillRect(0, y, 128, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedHullBump = tex;
  return tex;
}

let cachedWakeTex: THREE.CanvasTexture | null = null;
function getWakeTexture(): THREE.CanvasTexture {
  if (cachedWakeTex) return cachedWakeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 256);

  const gradCenter = ctx.createLinearGradient(0, 0, 0, 256);
  gradCenter.addColorStop(0, 'rgba(240, 249, 255, 0.85)');
  gradCenter.addColorStop(0.45, 'rgba(224, 242, 254, 0.35)');
  gradCenter.addColorStop(1, 'rgba(224, 242, 254, 0)');

  ctx.fillStyle = gradCenter;
  ctx.beginPath();
  ctx.moveTo(54, 0);
  ctx.lineTo(74, 0);
  ctx.lineTo(118, 248);
  ctx.lineTo(10, 248);
  ctx.closePath();
  ctx.fill();

  for (const dir of [-1, 1]) {
    const armGrad = ctx.createLinearGradient(64, 0, 64 + dir * 56, 240);
    armGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    armGrad.addColorStop(0.6, 'rgba(224, 242, 254, 0.4)');
    armGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.strokeStyle = armGrad;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(64 + dir * 10, 4);
    ctx.quadraticCurveTo(64 + dir * 28, 110, 64 + dir * 56, 240);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedWakeTex = tex;
  return tex;
}

/**
 * Builds composite 3D vessels for all 19 boat specs (from Kanòt a Vwal up to Grand Navire de Fret),
 * with dynamic cargoContainer inside hullGroup so loaded cargo pitches & rolls cleanly with the hull.
 */
export function buildBoat3D(
  spec: BoatSpec,
  customization?: BoatCustomization,
  enableShadows = true
): BoatMeshHandle {
  const root = new THREE.Group();
  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const hullColorHex = customization?.hullColor || spec.defaultHullColor;
  const trimColorHex = customization?.trimColor || spec.defaultTrimColor;

  const scale = spec.lengthMeters / 7.0;
  const len = 4.2 * scale;
  const beam = Math.max(1.15, (spec.beamMeters / 2.5) * 1.45);
  const hullHeight = Math.max(0.55, 0.72 * Math.sqrt(scale));

  const hullMat = new THREE.MeshStandardMaterial({
    color: hullColorHex,
    roughness: 0.45,
    metalness: 0.12,
    bumpMap: getHullBumpTexture(),
    bumpScale: 0.03,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColorHex,
    roughness: 0.28,
    metalness: 0.2,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xc89d6c,
    roughness: 0.82,
    metalness: 0.05,
    bumpMap: getHullBumpTexture(),
    bumpScale: 0.04,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.2,
    metalness: 0.85,
  });
  const craneMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.4,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
  });

  // 1. Extruded boat hull silhouette
  const hullShape = new THREE.Shape();
  if (spec.category === 'catamaran') {
    hullShape.moveTo(0, -len * 0.42);
    hullShape.lineTo(beam * 0.55, -len * 0.25);
    hullShape.lineTo(beam * 0.55, len * 0.4);
    hullShape.lineTo(-beam * 0.55, len * 0.4);
    hullShape.lineTo(-beam * 0.55, -len * 0.25);
    hullShape.closePath();
  } else {
    hullShape.moveTo(0, -len * 0.55);
    hullShape.quadraticCurveTo(beam * 0.56, -len * 0.2, beam * 0.48, len * 0.42);
    hullShape.lineTo(beam * 0.38, len * 0.48);
    hullShape.lineTo(-beam * 0.38, len * 0.48);
    hullShape.lineTo(-beam * 0.48, len * 0.42);
    hullShape.quadraticCurveTo(-beam * 0.56, -len * 0.2, 0, -len * 0.55);
  }

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: hullHeight,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);

  if (spec.category === 'catamaran') {
    const pontoonGeo = new THREE.CylinderGeometry(beam * 0.12, beam * 0.1, len * 0.96, 10);
    pontoonGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const pontoon = new THREE.Mesh(pontoonGeo, hullMat);
      pontoon.position.set(side * beam * 0.45, hullHeight * 0.25, 0);
      pontoon.castShadow = enableShadows;
      hullGroup.add(pontoon);

      const bowCone = new THREE.Mesh(new THREE.ConeGeometry(beam * 0.12, len * 0.16, 10), trimMat);
      bowCone.rotation.x = -Math.PI / 2;
      bowCone.position.set(side * beam * 0.45, hullHeight * 0.25, -len * 0.55);
      hullGroup.add(bowCone);
    }
    const bridge = new THREE.Mesh(hullGeo, trimMat);
    bridge.scale.set(1, 0.45, 1);
    bridge.position.y = hullHeight * 0.72;
    bridge.castShadow = enableShadows;
    hullGroup.add(bridge);
  } else {
    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    hullMesh.position.y = hullHeight * 0.52;
    hullMesh.castShadow = enableShadows;
    hullMesh.receiveShadow = enableShadows;
    hullGroup.add(hullMesh);

    const gunwaleMesh = new THREE.Mesh(hullGeo, trimMat);
    gunwaleMesh.scale.set(1.04, 0.16, 1.02);
    gunwaleMesh.position.y = hullHeight * 0.62;
    hullGroup.add(gunwaleMesh);

    const deckMesh = new THREE.Mesh(hullGeo, deckMat);
    deckMesh.scale.set(0.84, 0.14, 0.88);
    deckMesh.position.y = hullHeight * 0.57;
    hullGroup.add(deckMesh);
  }

  // 2. Superstructures by vessel type
  const isHeavyCommercial =
    spec.category === 'grand-caboteur' ||
    spec.category === 'bateau-transport' ||
    spec.category === 'bateau-cargo-cotier' ||
    spec.category === 'bateau-polyvalent' ||
    spec.category === 'bateau-transport-lourd' ||
    spec.category === 'grand-navire-fret';

  if (isHeavyCommercial) {
    const isFreighter =
      spec.category === 'bateau-cargo-cotier' ||
      spec.category === 'bateau-polyvalent' ||
      spec.category === 'bateau-transport-lourd' ||
      spec.category === 'grand-navire-fret' ||
      spec.category === 'grand-caboteur';

    // Aft bridge superstructure so the entire mid-forward deck is an authentic open cargo hold
    const bridgeZ = len * 0.24;
    const bridgeH = hullHeight * (spec.sizeClass === 'fret-lourd' ? 1.55 : 1.15);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(beam * 0.64, bridgeH, len * 0.22),
      trimMat
    );
    cabin.position.set(0, hullHeight * 0.6 + bridgeH * 0.5, bridgeZ);
    cabin.castShadow = enableShadows;
    hullGroup.add(cabin);

    // Upper bridge deck & windshield
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(beam * 0.72, 0.12, len * 0.25),
      hullMat
    );
    roof.position.set(0, hullHeight * 0.6 + bridgeH + 0.06, bridgeZ);
    hullGroup.add(roof);

    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(beam * 0.56, bridgeH * 0.34, 0.08),
      glassMat
    );
    windshield.position.set(0, hullHeight * 0.6 + bridgeH * 0.72, bridgeZ - len * 0.112);
    hullGroup.add(windshield);

    // Exhaust funnel & radar mast on commercial ships
    if (isFreighter) {
      const funnel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16 * scale, 0.2 * scale, hullHeight * 0.75, 8),
        hullMat
      );
      funnel.position.set(0, hullHeight * 0.6 + bridgeH + hullHeight * 0.38, bridgeZ + len * 0.06);
      hullGroup.add(funnel);

      // Cargo hold coaming rail framing the hold area cleanly
      const bounds = spec.cargoHoldBounds;
      const coamingMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
      const coamSideGeo = new THREE.BoxGeometry(0.08, 0.18, bounds.length + 0.16);
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(coamSideGeo, coamingMat);
        rail.position.set(sx * (bounds.width * 0.5 + 0.06), bounds.deckY + 0.09, bounds.centerZ);
        hullGroup.add(rail);
      }

      // Shipboard loading derrick / crane for heavy commercial ships
      if (spec.sizeClass === 'grand' || spec.sizeClass === 'fret-lourd') {
        const cranePost = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11 * scale, 0.14 * scale, hullHeight * 1.6, 8),
          craneMat
        );
        cranePost.position.set(-beam * 0.28, hullHeight * 0.6 + hullHeight * 0.8, len * 0.08);
        hullGroup.add(cranePost);

        const craneBoom = new THREE.Mesh(
          new THREE.BoxGeometry(0.12 * scale, 0.12 * scale, len * 0.28),
          craneMat
        );
        craneBoom.rotation.x = 0.42;
        craneBoom.position.set(-beam * 0.28, hullHeight * 0.6 + hullHeight * 1.55, -len * 0.04);
        hullGroup.add(craneBoom);
      }
    }
  } else if (spec.category === 'bateau-peche' || spec.category === 'voilier-croisiere') {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(beam * 0.56, hullHeight * 0.92, len * 0.26),
      trimMat
    );
    cabin.position.set(0, hullHeight * 0.96, -len * 0.14);
    cabin.castShadow = enableShadows;
    hullGroup.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.62, 0.09, len * 0.3), hullMat);
    roof.position.set(0, hullHeight * 1.44, -len * 0.14);
    hullGroup.add(roof);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.5, hullHeight * 0.32, 0.06), glassMat);
    windshield.position.set(0, hullHeight * 1.16, -len * 0.275);
    hullGroup.add(windshield);
  } else if (spec.category === 'vedette-rapide' || spec.category === 'chaloupe-commerciale') {
    const consoleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(beam * 0.44, hullHeight * 0.65, len * 0.18),
      trimMat
    );
    consoleMesh.position.set(0, hullHeight * 0.85, -len * 0.16);
    hullGroup.add(consoleMesh);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(beam * 0.46, hullHeight * 0.28, len * 0.08),
      glassMat
    );
    visor.rotation.x = -0.35;
    visor.position.set(0, hullHeight * 1.18, -len * 0.23);
    hullGroup.add(visor);

    if (spec.category === 'chaloupe-commerciale') {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.72, 0.07, len * 0.36), trimMat);
      canopy.position.set(0, hullHeight * 1.65, -len * 0.08);
      hullGroup.add(canopy);
      for (const sx of [-1, 1]) {
        for (const sz of [-0.22, 0.08]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, hullHeight * 1.08, 6), metalMat);
          post.position.set(sx * beam * 0.32, hullHeight * 1.1, len * sz);
          hullGroup.add(post);
        }
      }
    }
  } else {
    for (const bz of [-0.22, 0.22]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.64, 0.07, 0.28), deckMat);
      bench.position.set(0, hullHeight * 0.62, len * bz);
      hullGroup.add(bench);
    }
  }

  // 3. Outboard / Inboard Motor Unit
  if (spec.propulsion === 'motor' || spec.propulsion === 'hybrid') {
    const motorCount =
      spec.id === 'superstar-chaloupe' || spec.id === 'vedette-1' || spec.sizeClass === 'fret-lourd' ? 2 : 1;
    const engineMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.75 });
    for (let m = 0; m < motorCount; m++) {
      const mx = motorCount === 2 ? (m === 0 ? -0.3 * scale : 0.3 * scale) : 0;
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.36), engineMat);
      motor.position.set(mx, hullHeight * 0.58, len * 0.5);
      hullGroup.add(motor);
      const cowling = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.32), trimMat);
      cowling.position.set(mx, hullHeight * 0.88, len * 0.5);
      hullGroup.add(cowling);
    }
  }

  // 4. Mast, Boom & Animated Sails
  let sailPivot: THREE.Group | undefined;
  let sailMesh: THREE.Mesh | undefined;
  let jibMesh: THREE.Mesh | undefined;
  if (spec.propulsion === 'sail' || spec.propulsion === 'hybrid') {
    const mastHeight = len * (spec.propulsion === 'sail' ? 1.18 : 0.88);
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045 * scale, 0.065 * scale, mastHeight, 10),
      spec.hasVoilier2WindUpgrade ? trimMat : metalMat
    );
    mast.position.set(0, hullHeight * 0.55 + mastHeight * 0.5, -len * 0.06);
    mast.castShadow = enableShadows;
    hullGroup.add(mast);

    sailPivot = new THREE.Group();
    sailPivot.position.set(0, hullHeight * 0.75, -len * 0.06);
    hullGroup.add(sailPivot);

    const mainSailGeo = new THREE.BufferGeometry();
    const boomLen = len * 0.56;
    const sailTop = mastHeight * 0.86;
    const belly = 0.25 * scale;
    const verts = new Float32Array([
      0, 0.15, 0,
      0, sailTop, 0,
      belly, 0.22, boomLen,
      0, 0.15, 0,
      belly, 0.22, boomLen,
      0, sailTop, 0,
    ]);
    mainSailGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    mainSailGeo.computeVertexNormals();

    const sailMat = new THREE.MeshStandardMaterial({
      color: spec.hasVoilier2WindUpgrade ? 0xfef3c7 : 0xf8fafc,
      roughness: 0.75,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    sailMesh = new THREE.Mesh(mainSailGeo, sailMat);
    sailMesh.castShadow = enableShadows;
    sailPivot.add(sailMesh);

    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, boomLen, 8), metalMat);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 0.15, boomLen * 0.5);
    sailPivot.add(boom);

    if (spec.id !== 'kanot-vwal-1') {
      const jibGeo = new THREE.BufferGeometry();
      const jibVerts = new Float32Array([
        0, sailTop * 0.82, -0.05,
        0, 0.25, -len * 0.44,
        -belly * 0.65, 0.28, -0.05,
      ]);
      jibGeo.setAttribute('position', new THREE.BufferAttribute(jibVerts, 3));
      jibGeo.computeVertexNormals();
      const jibMat = new THREE.MeshStandardMaterial({
        color: spec.hasVoilier2WindUpgrade ? 0xfbbf24 : 0xe0f2fe,
        roughness: 0.72,
        side: THREE.DoubleSide,
      });
      jibMesh = new THREE.Mesh(jibGeo, jibMat);
      hullGroup.add(jibMesh);
    }
  }

  // 5. Dynamic 3D Cargo Container (empty when 0% loaded, fills proportionally during loading/voyage)
  const cargoContainer = new THREE.Group();
  hullGroup.add(cargoContainer);

  // 6. Navigation Lights
  const navLights: THREE.Mesh[] = [];
  const lightGeo = new THREE.SphereGeometry(0.075 * scale, 8, 8);
  const redLight = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
  redLight.position.set(-beam * 0.44, hullHeight * 0.78, -len * 0.15);
  hullGroup.add(redLight);
  navLights.push(redLight);

  const greenLight = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  greenLight.position.set(beam * 0.44, hullHeight * 0.78, -len * 0.15);
  hullGroup.add(greenLight);
  navLights.push(greenLight);

  const sternWhite = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
  sternWhite.position.set(0, hullHeight * 1.1, len * 0.45);
  hullGroup.add(sternWhite);
  navLights.push(sternWhite);

  // 7. Stern Wake Foam V-Ribbon
  const wakeGeo = new THREE.PlaneGeometry(beam * 2.1, len * 2.6);
  wakeGeo.rotateX(-Math.PI / 2);
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xf0f9ff,
    map: getWakeTexture(),
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
  wakeMesh.position.set(0, 0.08, len * 1.65);
  root.add(wakeMesh);

  // 8. Distress Visual Effects Group
  const distressGroup = new THREE.Group();
  distressGroup.visible = false;
  hullGroup.add(distressGroup);

  const smokePuffs: THREE.Mesh[] = [];
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  for (let s = 0; s < 4; s++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32 * scale, 7, 7), smokeMat);
    puff.position.set(0, hullHeight * 1.2 + s * 0.8, len * 0.32);
    distressGroup.add(puff);
    smokePuffs.push(puff);
  }

  const flareBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.28 * scale, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e })
  );
  flareBeacon.position.set(0, hullHeight * 2.8, 0);
  distressGroup.add(flareBeacon);

  const crewArms: THREE.Mesh[] = [];
  const crewBodyMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 });
  for (const side of [-0.35, 0.35]) {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.65, 6), crewBodyMat);
    torso.position.set(side * beam, hullHeight * 1.0, -len * 0.08);
    distressGroup.add(torso);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.08), crewBodyMat);
    arm.position.set(side * beam + (side < 0 ? -0.14 : 0.14), hullHeight * 1.4, -len * 0.08);
    distressGroup.add(arm);
    crewArms.push(arm);
  }

  return {
    root,
    hullGroup,
    cargoContainer,
    sailPivot,
    sailMesh,
    jibMesh,
    wakeMesh,
    navLights,
    distressGroup,
    smokePuffs,
    flareBeacon,
    crewArms,
    spec,
  };
}

export function updateBoatVisuals(
  handle: BoatMeshHandle,
  speedRatio: number,
  sailTrim: number,
  windAngle: number,
  boatHeading: number,
  isNight: boolean,
  timeSec: number,
  sailSheetAngle = 0,
  inDistress = false
): void {
  if (handle.sailPivot) {
    const relWind = windAngle - boatHeading;
    const swing = Math.sin(relWind) * 0.45 * Math.max(0.2, sailTrim) + sailSheetAngle * 0.45;
    const flutter = Math.sin(timeSec * 6.5) * 0.04 * (1 - sailTrim * 0.5);
    handle.sailPivot.rotation.y = swing + flutter;
    handle.sailPivot.visible = sailTrim > 0.04 || handle.spec.propulsion === 'sail';
    const scaleY = 0.25 + 0.75 * Math.max(0.15, sailTrim);
    handle.sailPivot.scale.set(1, scaleY, 1);
  }

  const wakeMat = handle.wakeMesh.material as THREE.MeshBasicMaterial;
  const clampedSpeed = Math.max(0, Math.min(1.2, speedRatio));
  wakeMat.opacity = clampedSpeed * (isNight ? 0.35 : 0.65);
  wakeMat.color.setHex(isNight ? 0x64748b : 0xf0f9ff);
  handle.wakeMesh.scale.set(0.78 + clampedSpeed * 0.45, 1, 0.45 + clampedSpeed * 1.05);

  for (const nl of handle.navLights) {
    nl.visible = isNight;
  }

  handle.distressGroup.visible = inDistress;
  if (inDistress) {
    handle.smokePuffs.forEach((puff, idx) => {
      const cycle = (timeSec * 0.8 + idx * 0.25) % 1;
      puff.position.y = 0.8 + cycle * 4.2;
      puff.position.x = Math.sin(timeSec * 1.8 + idx) * 0.35;
      puff.scale.setScalar(0.6 + cycle * 1.4);
    });
    const flareCycle = (timeSec * 1.4) % 1;
    handle.flareBeacon.position.y = 2.0 + flareCycle * 5.5;
    handle.flareBeacon.scale.setScalar(1.25 - flareCycle * 0.5);
    handle.crewArms.forEach((arm, idx) => {
      arm.rotation.z = Math.sin(timeSec * 9 + idx * Math.PI) * 0.85;
    });
  }
}
