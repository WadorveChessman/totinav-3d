import * as THREE from 'three';
import { GraphicsQuality } from '../types/game';

/**
 * Animated Caribbean Ocean Surface with turquoise shallows, deep cobalt offshore water,
 * Gerstner-matched vertex waves, sun/moon specular reflections, and coastal/reef foam.
 */
export class OceanSystem {
  public readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor(quality: GraphicsQuality) {
    const segs = quality === 'bas' ? 72 : quality === 'moyen' ? 110 : 145;
    const geometry = new THREE.PlaneGeometry(1800, 1200, segs, segs);
    geometry.rotateX(-Math.PI / 2);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaveHeight: { value: 0.55 },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.4).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1d6) },
        uSkyColor: { value: new THREE.Color(0x87d8f0) },
        uDeepColor: { value: new THREE.Color(0x063763) },
        uShallowColor: { value: new THREE.Color(0x14b8a6) },
        uFogColor: { value: new THREE.Color(0x9be2f5) },
        uFogDensity: { value: 0.0014 },
        uIsNight: { value: 0.0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uWaveHeight;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vCrest;

        float waveY(vec2 p, float t, float amp) {
          float w1 = sin(p.x * 0.045 + p.y * 0.025 + t * 1.45) * amp * 0.55;
          float w2 = cos(p.x * 0.022 - p.y * 0.055 + t * 1.1) * amp * 0.30;
          float w3 = sin((p.x + p.y) * 0.085 - t * 2.1) * amp * 0.15;
          return w1 + w2 + w3;
        }

        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          float amp = max(0.12, uWaveHeight * 0.45);
          float y = waveY(worldPos.xz, uTime, amp);
          worldPos.y = y;

          // Finite difference normal for crisp sun glints
          float eps = 0.8;
          float yx = waveY(worldPos.xz + vec2(eps, 0.0), uTime, amp);
          float yz = waveY(worldPos.xz + vec2(0.0, eps), uTime, amp);
          vec3 n = normalize(vec3(y - yx, eps, y - yz));

          vWorldPos = worldPos.xyz;
          vNormal = n;
          vCrest = clamp((y / max(0.15, amp)) * 0.5 + 0.5, 0.0, 1.0);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uIsNight;

        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vCrest;

        void main() {
          // Fine multi-directional micro-ripples for crisp surface shimmer up close
          vec2 p = vWorldPos.xz;
          float r1x = cos(p.x * 0.52 + p.y * 0.31 + uTime * 2.2) * 0.065;
          float r1z = sin(p.x * 0.28 - p.y * 0.61 + uTime * 1.9) * 0.065;
          float r2x = cos(p.x * 1.15 - p.y * 0.88 - uTime * 3.1) * 0.035;
          float r2z = sin(p.x * 0.92 + p.y * 1.24 + uTime * 2.6) * 0.035;
          vec3 N = normalize(vNormal + vec3(r1x + r2x, 0.0, r1z + r2z));
          vec3 V = normalize(cameraPosition - vWorldPos);

          // Approximate shallow turquoise zones near Tortuga (z ~ -112) and Grande Terre coast (z > 65)
          float tortueDist = length(vec2((vWorldPos.x) / 205.0, (vWorldPos.z + 112.0) / 56.0));
          float tortueShallow = 1.0 - smoothstep(0.85, 1.45, tortueDist);
          float mainlandShallow = smoothstep(32.0, 96.0, vWorldPos.z);
          float shallowMask = clamp(max(tortueShallow, mainlandShallow), 0.0, 1.0);

          vec3 waterBase = mix(uDeepColor, uShallowColor, shallowMask * 0.84);

          // Fresnel sky reflection
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
          vec3 col = mix(waterBase, uSkyColor, fresnel * (uIsNight > 0.5 ? 0.38 : 0.60));

          // Diffuse sun/moon illumination on wave slopes
          float diff = max(dot(N, uSunDir), 0.0);
          col += uSunColor * diff * (uIsNight > 0.5 ? 0.11 : 0.17);

          // Specular sun / moon sparkle path
          vec3 H = normalize(uSunDir + V);
          float specPow = uIsNight > 0.5 ? 64.0 : 112.0;
          float spec = pow(max(dot(N, H), 0.0), specPow);
          col += uSunColor * spec * (uIsNight > 0.5 ? 0.52 : 1.15);

          // Subtle wave crest foam
          float ripple = sin(p.x * 0.25 + uTime * 1.8) * cos(p.y * 0.22 - uTime * 1.4);
          float foamMask = smoothstep(0.75, 0.95, vCrest + ripple * 0.11);
          col = mix(col, vec3(0.92, 0.97, 1.0), foamMask * (uIsNight > 0.5 ? 0.14 : 0.36));

          // Exponential distance fog matching sky horizon
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.set(50, 0, -20);
    this.mesh.receiveShadow = false;
  }

  public update(
    timeSec: number,
    waveHeight: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyColor: THREE.Color,
    fogColor: THREE.Color,
    fogDensity: number,
    isNight: boolean
  ): void {
    this.material.uniforms.uTime.value = timeSec;
    this.material.uniforms.uWaveHeight.value = waveHeight;
    this.material.uniforms.uSunDir.value.copy(sunDir).normalize();
    this.material.uniforms.uSunColor.value.copy(sunColor);
    this.material.uniforms.uSkyColor.value.copy(skyColor);
    this.material.uniforms.uFogColor.value.copy(fogColor);
    this.material.uniforms.uFogDensity.value = fogDensity;
    this.material.uniforms.uIsNight.value = isNight ? 1.0 : 0.0;

    // Moonlit indigo/teal tint at night vs vibrant Caribbean turquoise/cobalt by day
    if (isNight) {
      this.material.uniforms.uDeepColor.value.setHex(0x061b36);
      this.material.uniforms.uShallowColor.value.setHex(0x0d4156);
    } else {
      this.material.uniforms.uDeepColor.value.setHex(0x063763);
      this.material.uniforms.uShallowColor.value.setHex(0x14b8a6);
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
