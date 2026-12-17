import * as THREE from 'three';

/**
 * Custom GLSL shader for the animated Sun photosphere with turbulent convection & limb darkening
 */
export function createSunMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vPosition = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.1 + vec3(0.0, uTime * 0.12, uTime * 0.08);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 p = normalize(vPosition) * 3.8;
        float n = fbm(p + vec3(uTime * 0.05));
        float n2 = fbm(p * 2.2 - vec3(uTime * 0.09));
        float granules = mix(n, n2, 0.5);

        vec3 darkOrange = vec3(0.95, 0.28, 0.04);
        vec3 brightAmber = vec3(1.0, 0.68, 0.18);
        vec3 whiteHot = vec3(1.0, 0.96, 0.82);

        vec3 col = mix(darkOrange, brightAmber, smoothstep(0.25, 0.65, granules));
        col = mix(col, whiteHot, smoothstep(0.62, 0.88, granules));

        float rim = 1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        col += vec3(1.0, 0.55, 0.15) * pow(rim, 2.2) * 0.75;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Custom GLSL Fresnel Atmospheric Scattering halo for planets with atmospheres
 */
export function createAtmosphereMaterial(colorHex: number, intensity = 1.15, power = 3.2): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uPower: { value: power },
      uSunDir: { value: new THREE.Vector3(1, 0.3, 0.6).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDirWorld = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uPower;
      uniform vec3 uSunDir;
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(vViewDirWorld);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), uPower);
        float daySide = smoothstep(-0.35, 0.45, dot(N, normalize(uSunDir)));
        float alpha = fresnel * uIntensity * (0.2 + 0.8 * daySide);
        gl_FragColor = vec4(uColor * (0.85 + 0.45 * daySide), clamp(alpha, 0.0, 0.92));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

/**
 * Expanding holographic scanner ring material for Lunar EVA surface scanning
 */
export function createScannerWaveMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uColor: { value: new THREE.Color(0x5ce1ff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 c = vUv - 0.5;
        float dist = length(c) * 2.0;
        float ringRadius = uProgress;
        float ring = smoothstep(ringRadius - 0.06, ringRadius, dist) * (1.0 - smoothstep(ringRadius, ringRadius + 0.025, dist));
        float grid = (sin(vUv.x * 90.0) * 0.5 + 0.5) * (sin(vUv.y * 90.0) * 0.5 + 0.5);
        float fade = (1.0 - uProgress) * step(0.001, uProgress);
        float alpha = ring * (0.55 + 0.45 * grid) * fade;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
