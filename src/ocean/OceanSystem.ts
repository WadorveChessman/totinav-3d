import * as THREE from 'three';
import { GraphicsQuality } from '../types/game';

/**
 * Animated Caribbean Ocean Surface with turquoise shallows, deep cobalt offshore water,
 * 4-component multi-directional swells synchronized 1:1 with sampleOceanHeight(),
 * sun/moon specular reflections, and weather-responsive crest whitecaps.
 */
export class OceanSystem {
  public readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor(quality: GraphicsQuality) {
    const segs = quality === 'bas' ? 76 : quality === 'moyen' ? 112 : 148;
    const geometry = new THREE.PlaneGeometry(2400, 1500, segs, segs);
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
        varying float vStorm;

        float waveY(vec2 p, float t, float amp, float storm) {
          float w1 = sin(p.x * 0.042 + p.y * 0.028 + t * 1.48) * amp * 0.48;
          float w2 = cos(p.x * 0.024 - p.y * 0.056 + t * 1.18) * amp * 0.27;
          float w3 = sin((p.x * 0.85 + p.y * 0.65) * 0.088 - t * 2.15) * amp * (0.14 + storm * 0.08);
          float w4 = cos((p.x * 0.55 - p.y * 0.95) * 0.135 + t * 2.85) * amp * (0.06 + storm * 0.12);
          return w1 + w2 + w3 + w4;
        }

        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          float amp = max(0.14, uWaveHeight * 0.52);
          float storm = clamp((uWaveHeight - 0.9) / 2.2, 0.0, 1.0);
          float y = waveY(worldPos.xz, uTime, amp, storm);
          worldPos.y = y;

          // Finite difference normal for crisp sun glints & wave shading
          float eps = 0.75;
          float yx = waveY(worldPos.xz + vec2(eps, 0.0), uTime, amp, storm);
          float yz = waveY(worldPos.xz + vec2(0.0, eps), uTime, amp, storm);
          vec3 n = normalize(vec3(y - yx, eps, y - yz));

          vWorldPos = worldPos.xyz;
          vNormal = n;
          vStorm = storm;
          vCrest = clamp((y / max(0.18, amp)) * 0.5 + 0.5, 0.0, 1.0);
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
        varying float vStorm;

        void main() {
          // Fine multi-directional micro-ripples for crisp surface shimmer
          vec2 p = vWorldPos.xz;
          float rippleAmp = 1.0 + vStorm * 0.85;
          float r1x = cos(p.x * 0.52 + p.y * 0.31 + uTime * 2.2) * 0.065 * rippleAmp;
          float r1z = sin(p.x * 0.28 - p.y * 0.61 + uTime * 1.9) * 0.065 * rippleAmp;
          float r2x = cos(p.x * 1.15 - p.y * 0.88 - uTime * 3.1) * 0.035 * rippleAmp;
          float r2z = sin(p.x * 0.92 + p.y * 1.24 + uTime * 2.6) * 0.035 * rippleAmp;
          vec3 N = normalize(vNormal + vec3(r1x + r2x, 0.0, r1z + r2z));
          vec3 V = normalize(cameraPosition - vWorldPos);

          // Shallow turquoise zones near Tortuga (x ~ -26, z ~ -130) and Grande Terre curved coast
          float tortueDx = (vWorldPos.x + 26.0) / 252.0;
          float tortueDist = length(vec2(tortueDx, (vWorldPos.z + 130.0 + tortueDx * 5.0) / 56.0));
          float tortueShallow = 1.0 - smoothstep(0.88, 1.48, tortueDist);
          float coastZApprox = 74.0 + smoothstep(100.0, 620.0, abs(vWorldPos.x + 10.0)) * 88.0;
          float mainlandShallow = smoothstep(coastZApprox - 48.0, coastZApprox + 14.0, vWorldPos.z);
          float shallowMask = clamp(max(tortueShallow, mainlandShallow), 0.0, 1.0);

          vec3 baseDeep = mix(uDeepColor, vec3(0.03, 0.14, 0.25), vStorm * 0.45);
          vec3 waterBase = mix(baseDeep, uShallowColor, shallowMask * (0.84 - vStorm * 0.24));

          // Fresnel sky reflection
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
          vec3 col = mix(waterBase, uSkyColor, fresnel * (uIsNight > 0.5 ? 0.38 : 0.62));

          // Diffuse sun/moon illumination on wave slopes
          float diff = max(dot(N, uSunDir), 0.0);
          col += uSunColor * diff * (uIsNight > 0.5 ? 0.11 : 0.18);

          // Specular sun / moon sparkle path
          vec3 H = normalize(uSunDir + V);
          float specPow = uIsNight > 0.5 ? 64.0 : 112.0;
          float spec = pow(max(dot(N, H), 0.0), specPow);
          col += uSunColor * spec * (uIsNight > 0.5 ? 0.52 : (1.15 - vStorm * 0.35));

          // Weather-driven wave crest whitecaps + wind spray streaks
          float ripple = sin(p.x * 0.24 + p.y * 0.18 + uTime * 2.1) * cos(p.y * 0.26 - p.x * 0.12 - uTime * 1.6);
          float threshold = mix(0.80, 0.54, vStorm);
          float foamMask = smoothstep(threshold, threshold + 0.18, vCrest + ripple * (0.10 + vStorm * 0.12));
          float foamOpacity = mix(0.28, 0.72, vStorm) * (uIsNight > 0.5 ? 0.45 : 1.0);
          col = mix(col, vec3(0.93, 0.97, 1.0), foamMask * foamOpacity);

          // Exponential distance fog matching sky horizon
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.set(0, 0, 20);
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
