import * as THREE from 'three';
import { CameraMode } from '../types/game';

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

/**
 * Manages the 3 required gameplay camera modes + live title world camera tour:
 * 1. third-person: Smooth chase camera behind the player's vessel
 * 2. onboard: Close deck/bridge perspective looking over the bow
 * 3. free: Interactive orbit camera around the boat to inspect the world
 */
export class CameraController {
  public mode: CameraMode = 'third-person';
  public freeAzimuth = 0.55;
  public freeElevation = 0.38;
  public freeDistance = 26;

  private readonly currentPos = new THREE.Vector3(-18, 12, 62);
  private readonly currentLook = new THREE.Vector3(-18, 2, 20);
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private readonly domElement: HTMLElement;

  constructor(domElement: HTMLElement) {
    this.domElement = domElement;
    this.bindEvents();
  }

  private bindEvents(): void {
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.mode === 'free') {
      this.freeAzimuth -= dx * 0.007;
      this.freeElevation = Math.max(0.12, Math.min(1.25, this.freeElevation + dy * 0.006));
    } else if (this.mode === 'third-person') {
      // Allow subtle look-around peek in 3rd-person too
      this.freeAzimuth -= dx * 0.004;
    }
  };

  private onPointerUp = (): void => {
    this.isDragging = false;
  };

  private onWheel = (e: WheelEvent): void => {
    this.freeDistance = Math.max(10, Math.min(85, this.freeDistance + e.deltaY * 0.03));
  };

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    if (mode === 'third-person') {
      this.freeAzimuth = 0;
    }
  }

  public updateTitleFlyover(camera: THREE.PerspectiveCamera, timeSec: number, dt: number): void {
    // Scenic flyover across the Canal de la Tortue framing Basse-Terre, Port-de-Paix, and live sailing traffic
    const angle = timeSec * 0.085;
    _targetPos.set(Math.sin(angle) * 65 - 10, 20 + Math.sin(timeSec * 0.25) * 4, Math.cos(angle) * 55 + 15);
    _targetLook.set(0, 2, -25);

    const alpha = 1 - Math.exp(-3.5 * Math.min(dt, 0.05));
    this.currentPos.lerp(_targetPos, alpha);
    this.currentLook.lerp(_targetLook, alpha);

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }

  public snapToGameplay(
    camera: THREE.PerspectiveCamera,
    boatPos: { x: number; y: number; z: number; heading: number }
  ): void {
    const fwdX = Math.sin(boatPos.heading);
    const fwdZ = -Math.cos(boatPos.heading);
    this.freeAzimuth = 0;
    this.freeElevation = 0.38;
    this.freeDistance = 26;
    this.currentPos.set(boatPos.x - fwdX * 19, boatPos.y + 8.5, boatPos.z - fwdZ * 19);
    this.currentLook.set(boatPos.x + fwdX * 14, boatPos.y + 2, boatPos.z + fwdZ * 14);
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }

  public recenter(
    camera: THREE.PerspectiveCamera,
    boatPos: { x: number; y: number; z: number; heading: number }
  ): void {
    this.mode = 'third-person';
    this.snapToGameplay(camera, boatPos);
  }

  public updateGameplay(
    camera: THREE.PerspectiveCamera,
    boatPos: { x: number; y: number; z: number; heading: number; lengthMeters: number; speedKnots: number },
    dt: number
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const fwdX = Math.sin(boatPos.heading);
    const fwdZ = -Math.cos(boatPos.heading);
    const scale = Math.max(0.9, boatPos.lengthMeters / 7);

    if (this.mode === 'onboard') {
      // Close bridge / deck view looking forward over the bow
      _targetPos.set(
        boatPos.x - fwdX * 1.1 * scale,
        boatPos.y + 2.35 * scale,
        boatPos.z - fwdZ * 1.1 * scale
      );
      _targetLook.set(
        boatPos.x + fwdX * 32,
        boatPos.y + 1.6,
        boatPos.z + fwdZ * 32
      );
      const alpha = 1 - Math.exp(-12 * clampedDt);
      this.currentPos.lerp(_targetPos, alpha);
      this.currentLook.lerp(_targetLook, alpha);
      camera.fov = THREE.MathUtils.damp(camera.fov, 68, 6, clampedDt);
      camera.updateProjectionMatrix();
    } else if (this.mode === 'free') {
      const horiz = Math.cos(this.freeElevation) * this.freeDistance;
      const vert = Math.sin(this.freeElevation) * this.freeDistance;
      _targetPos.set(
        boatPos.x + Math.sin(this.freeAzimuth) * horiz,
        Math.max(1.8, boatPos.y + vert),
        boatPos.z + Math.cos(this.freeAzimuth) * horiz
      );
      _targetLook.set(boatPos.x, boatPos.y + 1.5, boatPos.z);
      const alpha = 1 - Math.exp(-8 * clampedDt);
      this.currentPos.lerp(_targetPos, alpha);
      this.currentLook.lerp(_targetLook, alpha);
      camera.fov = THREE.MathUtils.damp(camera.fov, 60, 6, clampedDt);
      camera.updateProjectionMatrix();
    } else {
      // Third-person chase camera with gentle speed FOV widening and drag peek recovery
      if (!this.isDragging) {
        this.freeAzimuth = THREE.MathUtils.damp(this.freeAzimuth, 0, 2.2, clampedDt);
      }
      const camHeading = boatPos.heading + this.freeAzimuth;
      const camBackX = Math.sin(camHeading);
      const camBackZ = -Math.cos(camHeading);
      const dist = 16.5 * scale + Math.min(5, boatPos.speedKnots * 0.14);
      const height = 7.2 * scale;

      _targetPos.set(
        boatPos.x - camBackX * dist,
        boatPos.y + height,
        boatPos.z - camBackZ * dist
      );
      _targetLook.set(
        boatPos.x + fwdX * 14,
        boatPos.y + 1.8,
        boatPos.z + fwdZ * 14
      );
      const alpha = 1 - Math.exp(-6.5 * clampedDt);
      this.currentPos.lerp(_targetPos, alpha);
      this.currentLook.lerp(_targetLook, alpha);

      const targetFov = 58 + Math.min(8, boatPos.speedKnots * 0.25);
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5, clampedDt);
      camera.updateProjectionMatrix();
    }

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }

  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
  }
}
