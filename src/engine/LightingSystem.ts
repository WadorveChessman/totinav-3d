import * as THREE from 'three';
import { computeDayNightParams } from '../weather/weatherSystem';
import { GraphicsQuality, WeatherState } from '../types/game';

function createStarSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(224,242,254,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

function createRainStreakTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(8, 0, 8, 48);
  g.addColorStop(0, 'rgba(203,213,225,0)');
  g.addColorStop(0.5, 'rgba(226,232,240,0.85)');
  g.addColorStop(1, 'rgba(203,213,225,0)');
  ctx.fillStyle = g;
  ctx.fillRect(6, 0, 4, 48);
  return new THREE.CanvasTexture(c);
}

/**
 * Manages the 24-hour tropical day/night cycle, sun/moon lights, hemisphere fill,
 * starry night sky, horizon fog, and storm rain particles.
 */
export class LightingSystem {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly sunDir = new THREE.Vector3(0.4, 0.8, -0.4).normalize();
  public readonly sunColor = new THREE.Color(0xfff1d6);
  public readonly skyColor = new THREE.Color(0x9be2f5);
  public readonly fogColor = new THREE.Color(0x9be2f5);

  private readonly sunDisc: THREE.Mesh;
  private readonly moonDisc: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly rainPoints: THREE.Points;
  private readonly rainPositions: Float32Array;
  private readonly fog: THREE.FogExp2;
  private readonly rainCount: number;

  constructor(scene: THREE.Scene, quality: GraphicsQuality, enableShadows: boolean) {
    this.fog = new THREE.FogExp2(0x9be2f5, 0.0014);
    scene.fog = this.fog;
    scene.background = this.fogColor;

    // Warm solar directional key light
    this.sunLight = new THREE.DirectionalLight(0xfff3d6, 1.5);
    this.sunLight.position.set(80, 120, -60);
    if (enableShadows) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = quality === 'eleve' ? 1024 : 512;
      this.sunLight.shadow.mapSize.height = quality === 'eleve' ? 1024 : 512;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 260;
      const d = 85;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Cool sky / warm sand hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(0x93d5f5, 0x264653, 0.72);
    scene.add(this.hemiLight);

    // Celestial Sun & Moon discs
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(18, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
    );
    scene.add(this.sunDisc);

    this.moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(12, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false })
    );
    scene.add(this.moonDisc);

    // Night Starfield
    const starCount = quality === 'bas' ? 220 : 520;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = (i * 2.39996) % (Math.PI * 2);
      const phi = Math.acos(0.15 + ((i * 0.618) % 0.85));
      const r = 680;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xf8fafc,
        map: createStarSpriteTexture(),
        size: 3.4,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
      })
    );
    scene.add(this.stars);

    // Storm Rain Particle System (zero-GC pre-allocated array)
    this.rainCount = quality === 'bas' ? 240 : quality === 'moyen' ? 480 : 750;
    this.rainPositions = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainPositions[i * 3] = ((i * 19) % 100) - 50;
      this.rainPositions[i * 3 + 1] = ((i * 7) % 35) + 1;
      this.rainPositions[i * 3 + 2] = ((i * 31) % 100) - 50;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainPoints = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({
        color: 0xcbd5e1,
        map: createRainStreakTexture(),
        size: 0.95,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.rainPoints.frustumCulled = false;
    scene.add(this.rainPoints);
  }

  public update(
    dt: number,
    timeOfDayHours: number,
    weather: WeatherState,
    playerPos: { x: number; z: number }
  ): ReturnType<typeof computeDayNightParams> {
    const params = computeDayNightParams(timeOfDayHours, weather.level);

    const elev = Math.max(0.14, Math.abs(params.sunElevationRad));
    const azim = params.sunAzimuthRad;
    this.sunDir.set(Math.sin(azim) * Math.cos(elev), Math.sin(elev), -Math.cos(azim) * Math.cos(elev)).normalize();

    this.sunLight.position.set(
      playerPos.x + this.sunDir.x * 110,
      this.sunDir.y * 110,
      playerPos.z + this.sunDir.z * 110
    );
    this.sunLight.target.position.set(playerPos.x, 0, playerPos.z);
    this.sunLight.target.updateMatrixWorld();

    // Lightning flash boost
    const flashBoost = weather.lightningFlash * 2.4;
    this.sunLight.intensity = params.sunIntensity + flashBoost;
    this.hemiLight.intensity = params.ambientIntensity + flashBoost * 0.35;

    this.skyColor.setHex(params.skyHorizonHex);
    this.fogColor.setHex(params.fogHex);
    if (weather.lightningFlash > 0.1) {
      this.fogColor.lerp(new THREE.Color(0xdbeafe), weather.lightningFlash * 0.55);
    }

    this.fog.color.copy(this.fogColor);
    const nightFogBoost = params.isNight ? 0.0012 : 0;
    this.fog.density = 0.0011 + weather.fogDensity * 0.0036 + nightFogBoost;

    if (params.isNight) {
      this.sunColor.setHex(0xbcd4f5);
      this.sunLight.color.setHex(0x88b3f0);
      this.hemiLight.color.setHex(0x162d4d);
      this.hemiLight.groundColor.setHex(0x07131f);
    } else if (params.phaseLabel === 'Lever du soleil' || params.phaseLabel === 'Coucher du soleil') {
      this.sunColor.setHex(0xfdba74);
      this.sunLight.color.setHex(0xfdba74);
      this.hemiLight.color.setHex(0xfdba74);
      this.hemiLight.groundColor.setHex(0x283645);
    } else {
      this.sunColor.setHex(0xfff5de);
      this.sunLight.color.setHex(0xfff5de);
      this.hemiLight.color.setHex(0x93d5f5);
      this.hemiLight.groundColor.setHex(0x264653);
    }

    // Place Sun / Moon far on horizon
    this.sunDisc.visible = !params.isNight && weather.level !== 'DANGEREUX';
    this.sunDisc.position.set(
      playerPos.x + this.sunDir.x * 620,
      Math.max(-20, Math.sin(params.sunElevationRad) * 620),
      playerPos.z + this.sunDir.z * 620
    );

    this.moonDisc.visible = params.isNight;
    this.moonDisc.position.set(playerPos.x - 280, 260, playerPos.z - 460);

    this.stars.position.set(playerPos.x, 0, playerPos.z);
    (this.stars.material as THREE.PointsMaterial).opacity = params.starOpacity;

    // Update rain around player
    const rainMat = this.rainPoints.material as THREE.PointsMaterial;
    if (weather.rainIntensity > 0.05) {
      this.rainPoints.visible = true;
      rainMat.opacity = weather.rainIntensity * 0.68;
      this.rainPoints.position.set(playerPos.x, 0, playerPos.z);
      const fall = dt * 36;
      const windShift = Math.cos(weather.windAngle) * dt * 10;
      for (let i = 0; i < this.rainCount; i++) {
        let y = this.rainPositions[i * 3 + 1] - fall;
        let x = this.rainPositions[i * 3] + windShift;
        if (y < 0) y += 35;
        if (x > 50) x -= 100;
        if (x < -50) x += 100;
        this.rainPositions[i * 3] = x;
        this.rainPositions[i * 3 + 1] = y;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    } else {
      this.rainPoints.visible = false;
    }

    return params;
  }

  public dispose(): void {
    this.sunDisc.geometry.dispose();
    (this.sunDisc.material as THREE.Material).dispose();
    this.moonDisc.geometry.dispose();
    (this.moonDisc.material as THREE.Material).dispose();
    this.stars.geometry.dispose();
    (this.stars.material as THREE.Material).dispose();
    this.rainPoints.geometry.dispose();
    (this.rainPoints.material as THREE.Material).dispose();
  }
}
