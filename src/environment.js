/**
 * NEXT-GEN AAA RAGE / GTA VI SOUTH KENSINGTON RENDERING ENGINE (60 FPS)
 * Features:
 *  - WebGL2 4x MSAA Half-Float HDR EffectComposer (eliminates jagged shimmer while preserving HDR bloom!)
 *  - 16x Anisotropic Texture Filtering across all world facades, roads, vehicles & characters
 *  - Procedural 360° Illuminated London Cityscape PMREM IBL Reflection Rig (clearcoat cars reflect warm city lights!)
 *  - Screen-Space Volumetric Sun God-Rays, Cinema Anamorphic Sun Flare, Contrast-Adaptive Sharpening (CAS),
 *    AgX-Style Filmic Highlight Roll-Off & Refractive Raindrop Camera Lens Beads
 *  - GLSL 3D Parallax Interior Room Shader + Wet Street Puddle Reflections + Sunlit Wind-Swaying Backlit Foliage
 *  - Single-Draw-Call Instanced Volumetric Streetlamp Fog Halos, 3D Streaked Diagonal Rain & Sunlit Dust Motes
 *  - Fixed Zero-Recompile 5-PointLight Pool + Razor-Sharp Dynamic Shadows (2K Balanced / 4K Ultra)
 */

import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const WEATHER_PRESETS = {
  sunset: {
    label: '19:45 GOLDEN HOUR', hour: 19.75,
    elevation: 7.5, azimuth: -130, turbidity: 9.5, rayleigh: 3.0,
    mieCoefficient: 0.006, mieDirectionalG: 0.84,
    sunColor: 0xffa65c, sunIntensity: 2.15,
    hemiSky: 0x8a86be, hemiGround: 0x3b2c25, hemiIntensity: 0.62, envIntensity: 0.78,
    fogColor: 0x735562, fogDensity: 0.00088,
    exposure: 0.94, bloomStrength: 0.28, bloomThreshold: 1.24,
    emissiveScale: 1.15, lampIntensity: 18.0, haloOpacity: 0.52, rain: 0.0, wetness: 0.34,
    cloudLight: 0xffb874, cloudDark: 0x4b3b54, cloudCover: 0.56, cloudAlpha: 0.86,
    godRayStrength: 0.72,
  },
  day: {
    label: '13:30 SOUTH KEN DAY', hour: 13.5,
    elevation: 44.0, azimuth: -155, turbidity: 3.4, rayleigh: 1.45,
    mieCoefficient: 0.004, mieDirectionalG: 0.78,
    sunColor: 0xfff6e8, sunIntensity: 2.35,
    hemiSky: 0x94c0ec, hemiGround: 0x48443e, hemiIntensity: 0.72, envIntensity: 0.72,
    fogColor: 0x99b8d2, fogDensity: 0.00056,
    exposure: 0.90, bloomStrength: 0.14, bloomThreshold: 1.48,
    emissiveScale: 0.06, lampIntensity: 0.0, haloOpacity: 0.0, rain: 0.0, wetness: 0.0,
    cloudLight: 0xf8faff, cloudDark: 0x8ea2b8, cloudCover: 0.48, cloudAlpha: 0.80,
    godRayStrength: 0.28,
  },
  rain_night: {
    label: '23:20 THUNDERSTORM NIGHT', hour: 23.3,
    elevation: -6.0, azimuth: -120, turbidity: 10.0, rayleigh: 0.35,
    mieCoefficient: 0.004, mieDirectionalG: 0.78,
    sunColor: 0x5680c8, sunIntensity: 0.46,
    hemiSky: 0x203052, hemiGround: 0x14121a, hemiIntensity: 0.54, envIntensity: 0.88,
    fogColor: 0x0b1120, fogDensity: 0.00142,
    exposure: 1.08, bloomStrength: 0.50, bloomThreshold: 1.08,
    emissiveScale: 2.25, lampIntensity: 36.0, haloOpacity: 0.88, rain: 1.0, wetness: 0.98,
    cloudLight: 0x283858, cloudDark: 0x090d18, cloudCover: 0.78, cloudAlpha: 0.92,
    godRayStrength: 0.0,
  },
  morning: {
    label: '07:05 HYDE PARK DAWN', hour: 7.1,
    elevation: 11.5, azimuth: 96, turbidity: 5.8, rayleigh: 2.2,
    mieCoefficient: 0.006, mieDirectionalG: 0.82,
    sunColor: 0xffcca0, sunIntensity: 1.95,
    hemiSky: 0xa6bcde, hemiGround: 0x3b3638, hemiIntensity: 0.65, envIntensity: 0.72,
    fogColor: 0x8e9cb4, fogDensity: 0.00096,
    exposure: 0.92, bloomStrength: 0.22, bloomThreshold: 1.36,
    emissiveScale: 0.48, lampIntensity: 8.0, haloOpacity: 0.34, rain: 0.0, wetness: 0.38,
    cloudLight: 0xffe2c6, cloudDark: 0x6b7794, cloudCover: 0.56, cloudAlpha: 0.82,
    godRayStrength: 0.65,
  },
};

export const PRESET_ORDER = ['sunset', 'day', 'rain_night', 'morning'];

const CinematicCrashShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0.0 },
    uChromatic: { value: 0.0 },
    uSpeedBlur: { value: 0.0 },
    uImpactFlash: { value: 0.0 },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.7) },
    uSunVisible: { value: 0.0 },
    uSunColor: { value: new THREE.Color(0xffb36b) },
    uRain: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uChromatic;
    uniform float uSpeedBlur;
    uniform float uImpactFlash;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisible;
    uniform vec3 uSunColor;
    uniform float uRain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec2 center = uv - 0.5;
      float dist = length(center);
      vec2 dir = dist > 0.0001 ? center / dist : vec2(0.0);

      // 1. Subtle Refractive Camera-Lens Raindrop Beads on outer glass edges during storms!
      float dropSpec = 0.0;
      if (uRain > 0.2) {
        float edgeMask = smoothstep(0.28, 0.68, dist);
        vec2 grid = vec2(uv.x * 16.0, uv.y * 9.0 + uTime * 0.42);
        vec2 cellId = floor(grid);
        vec2 cellF = fract(grid) - 0.5;
        float h = rand(cellId);
        if (h > 0.72) {
          vec2 off = vec2((h - 0.85) * 0.7, sin(uTime * 1.4 + h * 18.0) * 0.14);
          float dDrop = length((cellF - off) * vec2(1.0, 0.68));
          float drop = smoothstep(0.16, 0.04, dDrop) * edgeMask * uRain;
          uv += (cellF - off) * drop * 0.018;
          dropSpec = smoothstep(0.09, 0.02, length(cellF - off - vec2(0.03, 0.05))) * drop * 0.35;
        }
      }

      // 2. Base Sample + Optional Subtle Chromatic / High-Speed Radial Blur
      vec3 col;
      if (uChromatic > 0.005 || uSpeedBlur > 0.01) {
        float ca = (uChromatic * 0.011 + uSpeedBlur * 0.0025) * smoothstep(0.14, 0.85, dist);
        col = vec3(
          texture2D(tDiffuse, uv + dir * ca).r,
          texture2D(tDiffuse, uv).g,
          texture2D(tDiffuse, uv - dir * ca).b
        );
        if (uSpeedBlur > 0.02) {
          float sb = uSpeedBlur * 0.009 * smoothstep(0.30, 0.85, dist);
          vec3 s1 = texture2D(tDiffuse, uv - dir * sb).rgb;
          col = mix(col, (col + s1) * 0.5, 0.42);
        }
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }

      // 3. Contrast-Adaptive Micro-Sharpening (CAS) — crisps Portland stone, brickwork, car seams & fabric weave!
      vec3 nN = texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb;
      vec3 nS = texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb;
      vec3 nE = texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb;
      vec3 nW = texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb;
      vec3 avgN = (nN + nS + nE + nW) * 0.25;
      vec3 localMin = min(col, min(min(nN, nS), min(nE, nW)));
      vec3 localMax = max(col, max(max(nN, nS), max(nE, nW)));
      col = clamp(col + (col - avgN) * 0.26, localMin * 0.96, localMax * 1.04);

      // 4. Screen-Space Volumetric Sun God-Rays, Crepuscular Atmospheric Scatter & Anamorphic Lens Flare!
      if (uSunVisible > 0.01) {
        float aspect = uResolution.x / max(uResolution.y, 1.0);
        vec2 toSun = uv - uSunScreenPos;
        float dSun = length(vec2(toSun.x * aspect, toSun.y));
        // Soft radial crepuscular sky-scatter samples toward the sun!
        vec3 rayAccum = vec3(0.0);
        vec2 rayStep = (uSunScreenPos - uv) * 0.14;
        vec2 rUv = uv;
        for (int i = 0; i < 4; i++) {
          rUv += rayStep;
          vec3 sCol = texture2D(tDiffuse, clamp(rUv, 0.002, 0.998)).rgb;
          float lum = dot(sCol, vec3(0.299, 0.587, 0.114));
          rayAccum += sCol * smoothstep(0.68, 1.15, lum);
        }
        float mieHalo = exp(-dSun * 2.6) * 0.26 + exp(-dSun * 8.5) * 0.34;
        float anamorphic = exp(-abs(toSun.y) * 32.0) * exp(-abs(toSun.x) * 2.4) * 0.18;
        col += uSunColor * (mieHalo + anamorphic) * uSunVisible * 0.45;
        col += (rayAccum * 0.25) * uSunColor * exp(-dSun * 1.4) * uSunVisible * 0.28;
      }

      col += vec3(0.85, 0.93, 1.0) * dropSpec;

      // 5. AgX-Inspired Filmic Highlight Roll-Off & Cinema Split-Tone Color Grading!
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      // Creamy highlight desaturation prevents blown-out neon clipping
      float hiRoll = smoothstep(0.76, 1.35, luma);
      col = mix(col, vec3(luma), hiRoll * 0.28);

      vec3 coolShadow = vec3(0.94, 0.97, 1.06);
      vec3 warmHi = vec3(1.045, 1.012, 0.955);
      col *= mix(coolShadow, warmHi, smoothstep(0.14, 0.80, luma));
      col = mix(vec3(luma), col, 1.11);
      col = clamp((col - 0.012) * 1.035, 0.0, 1.0);

      // Gentle optical cinema vignette + whisper of film grain
      float vig = smoothstep(1.02, 0.32, dist);
      col *= mix(0.82, 1.0, vig);
      col += (rand(vUv + fract(uTime)) - 0.5) * 0.009;

      if (uImpactFlash > 0.01) {
        float edge = smoothstep(0.25, 0.85, dist);
        col = mix(col, vec3(1.0, 0.24, 0.08), edge * uImpactFlash * 0.50);
      }
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class EnvironmentSystem {
  constructor(renderer, scene, camera, audio = null) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.audio = audio;
    this.isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
      || ((navigator.maxTouchPoints || 0) > 1 && Math.min(window.innerWidth, window.innerHeight) < 900);
    this.maxAnisotropy = Math.min(this.isMobile ? 8 : 16, renderer.capabilities.getMaxAnisotropy());

    this.currentPresetKey = 'sunset';
    this.preset = WEATHER_PRESETS.sunset;
    this.rainAmount = 0.0;
    this.quality = 'balanced';
    this.useComposer = true;
    this.lampUpdateTimer = 0;

    // Continuous Dynamic Day-Night Cycle & Storm Lightning State
    this.dynamicCycle = false;
    this.simHour = 19.75;
    this.lightningTimer = 7.0;
    this.lightningFlash = 0.0;
    this.sunDir = new THREE.Vector3(-0.6, 0.15, -0.7).normalize();
    this.sharedUniforms = {
      uInteriorGlow: { value: 1.15 },
      uWetness: { value: 0.34 },
      uTime: { value: 0.0 },
      uRain: { value: 0.0 },
      uSunDir: { value: this.sunDir.clone() },
      uSunColor: { value: new THREE.Color(0xffa65c) },
      uPolicePos: { value: new THREE.Vector3(0, -100, 0) },
      uPoliceCol: { value: new THREE.Color(0x1d6eff) },
      uPoliceInt: { value: 0.0 },
      uFirePos: { value: new THREE.Vector3(0, -100, 0) },
      uFireInt: { value: 0.0 },
    };

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.envRT = null;

    this.sky = new Sky();
    this.sky.scale.setScalar(4500);
    scene.add(this.sky);

    this._buildCloudDome();

    // Razor-Sharp Dynamic Sun Shadow Camera (tightened 48m radius around player!)
    this.sunLight = new THREE.DirectionalLight(0xffa65c, 2.15);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 300;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0002;
    this.sunLight.shadow.normalBias = 0.032;
    this.sunLight.shadow.radius = 2.2;
    scene.add(this.sunLight, this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x8a86be, 0x3b2c25, 0.62);
    scene.add(this.hemiLight);

    this.fog = new THREE.FogExp2(0x735562, 0.00088);
    scene.fog = this.fog;

    // WebGL2 4x MSAA Half-Float HDR EffectComposer on desktop (lightweight samples:0 fallback on mobile GPUs!)
    const msaaRT = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
      type: this.isMobile ? THREE.UnsignedByteType : THREE.HalfFloatType,
      samples: this.isMobile ? 0 : 4,
    });
    this.composer = new EffectComposer(renderer, msaaRT);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
      0.28, 0.58, 1.24
    );
    this.composer.addPass(this.bloomPass);
    this.cinematicPass = new ShaderPass(CinematicCrashShader);
    this.cinematicPass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
    this.composer.addPass(this.cinematicPass);

    this.emissiveMaterials = [];
    this.roadMaterials = [];
    this.streetLightPositions = [];
    this.trafficLightGroups = [];
    this.lampHaloMesh = null;
    this.lampHaloMat = null;

    // Fixed Zero-Recompile 5-PointLight Pool
    this.lampPool = [];
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xffcb7a, 18.0, 48, 1.5);
      scene.add(pl);
      this.lampPool.push(pl);
    }
    this.sharedPoliceLight = new THREE.PointLight(0x1d6eff, 0, 40, 1.5);
    this.sharedFireLight = new THREE.PointLight(0xff6b1a, 0, 60, 1.4);
    scene.add(this.sharedPoliceLight, this.sharedFireLight);

    this._buildStreakedRain();
    this._buildAtmosphericMotes();
    this.setQuality(this.isMobile ? 'mobile' : 'balanced');
    this.applyPreset('sunset');
  }

  /** Enable 16x Anisotropic Filtering on EVERY texture inside any loaded GLB (roads, cars, buildings, heroes!) */
  applyMaxAnisotropy(root) {
    if (!root) return;
    const maxA = this.maxAnisotropy;
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
          if (m[key] && m[key].anisotropy !== maxA) {
            m[key].anisotropy = maxA;
            m[key].needsUpdate = true;
          }
        }
      }
    });
  }

  _buildCloudDome() {
    const geo = new THREE.SphereGeometry(1850, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
    this.cloudUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.6, 0.15, -0.7).normalize() },
      uLightCol: { value: new THREE.Color(0xffb874) },
      uDarkCol: { value: new THREE.Color(0x4b3b54) },
      uCover: { value: 0.56 },
      uAlpha: { value: 0.86 },
      uLightning: { value: 0.0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.cloudUniforms,
      side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uLightCol;
        uniform vec3 uDarkCol;
        uniform float uCover;
        uniform float uAlpha;
        uniform float uLightning;
        varying vec3 vDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.07 + vec2(13.1, 7.7); a *= 0.5; }
          return v;
        }
        void main() {
          float h = max(vDir.y, 0.02);
          vec2 uv = vDir.xz / (h + 0.14) * 1.45;
          vec2 wind = vec2(uTime * 0.012, uTime * 0.005);
          float n1 = fbm(uv + wind);
          float n2 = fbm(uv * 2.1 - wind * 1.4 + vec2(4.2, 1.9));
          float density = smoothstep(1.0 - uCover, 1.0 - uCover + 0.42, n1 * 0.68 + n2 * 0.32);

          float sunDot = max(dot(normalize(vDir), uSunDir), 0.0);
          float silver = pow(sunDot, 6.0) * 0.72;
          vec3 col = mix(uDarkCol, uLightCol, clamp(n2 * 0.85 + silver, 0.0, 1.0));
          col += uLightCol * silver * 0.50;
          col += vec3(0.75, 0.88, 1.0) * uLightning * (0.5 + 0.7 * n2);

          float horizonFade = smoothstep(0.01, 0.24, vDir.y);
          gl_FragColor = vec4(col, density * horizonFade * uAlpha);
        }
      `,
    });
    this.cloudDome = new THREE.Mesh(geo, mat);
    this.cloudDome.frustumCulled = false;
    this.scene.add(this.cloudDome);
  }

  /**
   * Build a Rich 360° Procedural South Kensington Cityscape IBL Reflection Rig!
   * Gives clearcoat supercar paint, chrome, tinted cabin glass & wet puddles realistic
   * warm London streetlamp bands, golden townhouse windows, and dark grounded road bounce!
   */
  _rebuildCityEnvMap(key, skyUniforms, preset) {
    if (this.envRT) this.envRT.dispose();
    const envScene = new THREE.Scene();

    if (key === 'rain_night') {
      envScene.background = new THREE.Color(0x091122);
    } else {
      const envSky = new Sky();
      envSky.scale.setScalar(100);
      Object.keys(skyUniforms).forEach((k) => { envSky.material.uniforms[k].value = skyUniforms[k].value; });
      envScene.add(envSky);
    }

    // Dark wet-asphalt lower hemisphere so undersides & lower doors reflect grounded road, not sky!
    const groundMat = new THREE.MeshBasicMaterial({
      color: key === 'rain_night' ? 0x06080f : 0x1e1d1c,
      side: THREE.BackSide,
    });
    const groundHemi = new THREE.Mesh(new THREE.SphereGeometry(60, 16, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), groundMat);
    envScene.add(groundHemi);

    // 360° Glowing South Kensington Horizon Strip & Streetlamp Specular Highlights for glossy paint reflections!
    const nightBoost = key === 'rain_night' ? 2.4 : key === 'sunset' ? 1.45 : key === 'morning' ? 0.9 : 0.35;
    const warmMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0 * nightBoost, 0.72 * nightBoost, 0.34 * nightBoost) });
    const coolMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35 * nightBoost, 0.72 * nightBoost, 1.05 * nightBoost) });
    const stripGeo = new THREE.BoxGeometry(5.5, 2.2, 0.5);
    const disposables = [groundHemi.geometry, groundMat, warmMat, coolMat, stripGeo];

    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const r = 42;
      const m = new THREE.Mesh(stripGeo, i % 3 === 0 ? coolMat : warmMat);
      m.position.set(Math.cos(a) * r, 3.5 + (i % 3) * 4.2, Math.sin(a) * r);
      m.lookAt(0, 3.5, 0);
      envScene.add(m);
    }

    // Soft overhead sky-bounce light card at night so metallic cars gleam dramatically!
    if (key === 'rain_night') {
      const topCard = new THREE.Mesh(
        new THREE.PlaneGeometry(55, 55),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.24, 0.38, 0.65), side: THREE.DoubleSide })
      );
      topCard.rotation.x = Math.PI * 0.5;
      topCard.position.y = 35;
      envScene.add(topCard);
      disposables.push(topCard.geometry, topCard.material);
    }

    this.envRT = this.pmrem.fromScene(envScene, 0.032);
    this.scene.environment = this.envRT.texture;
    for (const d of disposables) d.dispose();
  }

  /**
   * Inject genuine GLSL 3D Parallax Interior Room Depth + World-Space Ground Contact AO +
   * Anti-Tiling London Weathering into every building facade material!
   */
  _injectInteriorParallaxShader(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uInteriorGlow = this.sharedUniforms.uInteriorGlow;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vIntWPos;\nvarying vec3 vIntWNorm;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvIntWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvIntWNorm = normalize(mat3(modelMatrix) * objectNormal);`);

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uInteriorGlow;\nvarying vec3 vIntWPos;\nvarying vec3 vIntWNorm;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float wNoise = sin(vIntWPos.x * 0.07 + cos(vIntWPos.z * 0.06)) * 0.5 + 0.5;
          float wStreak = sin(vIntWPos.x * 0.42 + vIntWPos.z * 0.37) * 0.5 + 0.5;
          float groundAO = mix(0.62, 1.0, smoothstep(0.0, 3.0, vIntWPos.y));
          diffuseColor.rgb *= groundAO * (0.91 + 0.14 * wNoise) * (0.95 + 0.07 * wStreak);
        `)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (roughnessFactor < 0.22 && abs(vIntWNorm.y) < 0.45) {
            vec3 viewDir = normalize(vIntWPos - cameraPosition);
            vec3 roomSize = vec3(3.8, 3.4, 3.8);
            vec3 cell = floor(vIntWPos / roomSize);
            vec3 fracPos = fract(vIntWPos / roomSize);
            float roomHash = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            if (roomHash > 0.34) {
              vec3 rd = viewDir / roomSize;
              vec3 stepSign = step(0.0, rd);
              vec3 dists = (stepSign - fracPos) / (rd + vec3(1e-5));
              float tHit = min(min(dists.x, dists.y), dists.z);
              vec3 hitP = fract(fracPos + rd * tHit);
              float isCeil = step(0.92, hitP.y);
              float isFloor = step(hitP.y, 0.08);
              float furniture = smoothstep(0.32, 0.24, hitP.y) * step(0.35, fract(hitP.x * 3.0 + roomHash * 7.0));
              vec3 tint = roomHash > 0.78 ? vec3(0.72, 0.88, 1.0) : vec3(1.0, 0.80, 0.48);
              vec3 roomCol = tint * (0.28 + 0.65 * isCeil + 0.22 * (1.0 - isFloor) - 0.18 * furniture);
              totalEmissiveRadiance += roomCol * (0.22 + 0.58 * uInteriorGlow);
            }
          }
        `);
    };
    mat.needsUpdate = true;
  }

  /**
   * Inject Animated Wind Sway + Translucent Sun-Backlit Subsurface Leaf Glow into London Plane Trees!
   */
  _injectFoliageWindShader(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.sharedUniforms.uTime;
      shader.uniforms.uSunDir = this.sharedUniforms.uSunDir;
      shader.uniforms.uSunColor = this.sharedUniforms.uSunColor;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vLeafWPos;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 wLeaf = (modelMatrix * vec4(transformed, 1.0)).xyz;
          float swayMask = smoothstep(2.4, 9.5, wLeaf.y);
          float gust = sin(uTime * 1.85 + wLeaf.x * 0.22 + wLeaf.z * 0.19) * 0.16 + sin(uTime * 3.4 + wLeaf.y * 0.6) * 0.05;
          transformed.x += gust * swayMask;
          transformed.z += cos(uTime * 1.5 + wLeaf.z * 0.24) * 0.10 * swayMask;
          vLeafWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uSunDir;\nuniform vec3 uSunColor;\nvarying vec3 vLeafWPos;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // Translucent sunlit chlorophyll subsurface scatter when viewing trees against the sun!
          vec3 lView = normalize(vLeafWPos - cameraPosition);
          float backLight = pow(max(dot(lView, uSunDir), 0.0), 3.0) * smoothstep(0.0, 0.25, uSunDir.y);
          totalEmissiveRadiance += vec3(0.24, 0.44, 0.09) * uSunColor * backLight * 0.55;
        `);
    };
    mat.needsUpdate = true;
  }

  /**
   * Inject Anti-Tiling Macro Weathering + Real-Time Wet Street Puddle Mirror Reflections
   * (with animated raindrop ripple rings & dynamic siren/fire/streetlamp mirror glints)!
   */
  _injectWetPuddleShader(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWetness = this.sharedUniforms.uWetness;
      shader.uniforms.uTime = this.sharedUniforms.uTime;
      shader.uniforms.uRain = this.sharedUniforms.uRain;
      shader.uniforms.uInteriorGlow = this.sharedUniforms.uInteriorGlow;
      shader.uniforms.uPolicePos = this.sharedUniforms.uPolicePos;
      shader.uniforms.uPoliceCol = this.sharedUniforms.uPoliceCol;
      shader.uniforms.uPoliceInt = this.sharedUniforms.uPoliceInt;
      shader.uniforms.uFirePos = this.sharedUniforms.uFirePos;
      shader.uniforms.uFireInt = this.sharedUniforms.uFireInt;

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vRoadWPos;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRoadWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uWetness;
          uniform float uTime;
          uniform float uRain;
          uniform float uInteriorGlow;
          uniform vec3 uPolicePos;
          uniform vec3 uPoliceCol;
          uniform float uPoliceInt;
          uniform vec3 uFirePos;
          uniform float uFireInt;
          varying vec3 vRoadWPos;
        `)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float macroPat = sin(vRoadWPos.x * 0.045 + cos(vRoadWPos.z * 0.052)) * 0.5 + 0.5;
          float macroPat2 = sin(vRoadWPos.x * 0.14 - vRoadWPos.z * 0.11) * 0.5 + 0.5;
          diffuseColor.rgb *= (0.86 + 0.24 * (macroPat * 0.65 + macroPat2 * 0.35));

          float puddleMask = 0.0;
          if (uWetness > 0.05) {
            vec2 p = vRoadWPos.xz * 0.085;
            float p1 = sin(p.x * 1.7 + cos(p.y * 1.3)) * 0.5 + 0.5;
            float p2 = sin(p.x * 3.9 - p.y * 2.8) * 0.5 + 0.5;
            puddleMask = smoothstep(0.52 - uWetness * 0.34, 0.78 - uWetness * 0.24, p1 * 0.62 + p2 * 0.38);

            float ripple = 0.0;
            if (uRain > 0.1 && puddleMask > 0.15) {
              vec2 rCell = fract(vRoadWPos.xz * 0.72) - 0.5;
              vec2 rId = floor(vRoadWPos.xz * 0.72);
              float rSeed = fract(sin(dot(rId, vec2(12.9898, 78.233))) * 43758.5453);
              float rPhase = fract(uTime * 1.35 + rSeed);
              float rRing = abs(length(rCell) - rPhase * 0.45);
              ripple = smoothstep(0.055, 0.0, rRing) * (1.0 - rPhase) * uRain;
            }
            roughnessFactor = mix(roughnessFactor, 0.03 + ripple * 0.22, puddleMask * uWetness);
            diffuseColor.rgb *= mix(1.0, 0.56, puddleMask * uWetness);
          }
        `)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uWetness > 0.12 && puddleMask > 0.15) {
            vec3 viewToFrag = normalize(vRoadWPos - cameraPosition);
            float fresnel = pow(1.0 - max(0.0, -viewToFrag.y), 3.0);
            float refl = puddleMask * uWetness * (0.28 + 0.72 * fresnel);

            float cityGlow = (0.5 + 0.5 * sin(vRoadWPos.x * 0.24 + vRoadWPos.z * 0.19)) * uInteriorGlow * 0.18;
            totalEmissiveRadiance += vec3(1.0, 0.78, 0.48) * cityGlow * refl;

            if (uPoliceInt > 0.05) {
              float dPol = length(vRoadWPos.xz - uPolicePos.xz);
              float polMask = exp(-dPol * 0.048) * uPoliceInt;
              totalEmissiveRadiance += uPoliceCol * polMask * refl * 1.05;
            }
            if (uFireInt > 0.05) {
              float dFire = length(vRoadWPos.xz - uFirePos.xz);
              float fireMask = exp(-dFire * 0.045) * uFireInt;
              totalEmissiveRadiance += vec3(1.0, 0.42, 0.08) * fireMask * refl * 1.15;
            }
          }
        `);
    };
    mat.needsUpdate = true;
  }

  /** Inject organic macro sun-dappled tonal variation onto Hyde Park & Queen's Lawn turf! */
  _injectLawnVariationShader(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLawnWPos;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLawnWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLawnWPos;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float ln1 = sin(vLawnWPos.x * 0.032 + cos(vLawnWPos.z * 0.028)) * 0.5 + 0.5;
          float ln2 = sin(vLawnWPos.x * 0.11 - vLawnWPos.z * 0.09) * 0.5 + 0.5;
          vec3 lush = vec3(0.84, 1.04, 0.86);
          vec3 dry = vec3(1.10, 1.00, 0.82);
          diffuseColor.rgb *= mix(lush, dry, ln1 * 0.65 + ln2 * 0.35);
        `);
    };
    mat.needsUpdate = true;
  }

  /** Single-Draw-Call Instanced Volumetric Atmospheric Mist Halos around EVERY South Ken Streetlamp! */
  _buildStreetLampHalos() {
    if (this.lampHaloMesh) { this.scene.remove(this.lampHaloMesh); this.lampHaloMesh.dispose(); }
    const count = this.streetLightPositions.length;
    if (count === 0) return;

    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(255, 248, 225, 0.95)');
    g.addColorStop(0.22, 'rgba(255, 206, 128, 0.45)');
    g.addColorStop(0.58, 'rgba(255, 175, 82, 0.12)');
    g.addColorStop(1.0, 'rgba(255, 160, 60, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    // Crossed soft additive glow planes (looks volumetric from EVERY angle in 1 single InstancedMesh draw call!)
    const g1 = new THREE.PlaneGeometry(5.2, 5.2);
    const g2 = new THREE.PlaneGeometry(5.2, 5.2);
    g2.rotateY(Math.PI * 0.5);
    const mergedPos = new Float32Array(g1.attributes.position.array.length * 2);
    mergedPos.set(g1.attributes.position.array, 0);
    mergedPos.set(g2.attributes.position.array, g1.attributes.position.array.length);
    const mergedUv = new Float32Array(g1.attributes.uv.array.length * 2);
    mergedUv.set(g1.attributes.uv.array, 0);
    mergedUv.set(g2.attributes.uv.array, g1.attributes.uv.array.length);
    const mergedIdx = new Uint16Array([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
    geo.setIndex(new THREE.BufferAttribute(mergedIdx, 1));
    g1.dispose(); g2.dispose();

    this.lampHaloMat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: this.preset.haloOpacity ?? 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const inst = new THREE.InstancedMesh(geo, this.lampHaloMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const sl = this.streetLightPositions[i];
      dummy.position.set(sl.pos.x, sl.pos.y - 0.1, sl.pos.z);
      dummy.rotation.y = (i * 0.7) % Math.PI;
      dummy.scale.setScalar(sl.pos.y > 20 ? 2.4 : 1.0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, sl.color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.frustumCulled = false;
    this.scene.add(inst);
    this.lampHaloMesh = inst;
  }

  _spawnTrafficLights(manifest) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.4, metalness: 0.78 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.5 });
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.11, 4.4, 8);
    const boxGeo = new THREE.BoxGeometry(0.46, 1.25, 0.34);
    const lensGeo = new THREE.CircleGeometry(0.13, 10);

    for (const tl of manifest.trafficLights || []) {
      const grp = new THREE.Group();
      grp.position.set(tl.pos[0], tl.pos[1], tl.pos[2]);
      grp.rotation.y = tl.rotY || 0;
      const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.y = 2.2;
      const box = new THREE.Mesh(boxGeo, housingMat); box.position.y = 3.9;
      const rMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
      const aMat = new THREE.MeshBasicMaterial({ color: 0xffaa11 });
      const gMat = new THREE.MeshBasicMaterial({ color: 0x18ee55 });

      const rL = new THREE.Mesh(lensGeo, rMat); rL.position.set(0, 4.25, 0.18);
      const aL = new THREE.Mesh(lensGeo, aMat); aL.position.set(0, 3.90, 0.18);
      const gL = new THREE.Mesh(lensGeo, gMat); gL.position.set(0, 3.55, 0.18);
      const rB = rL.clone(); rB.position.z = -0.18; rB.rotation.y = Math.PI;
      const aB = aL.clone(); aB.position.z = -0.18; aB.rotation.y = Math.PI;
      const gB = gL.clone(); gB.position.z = -0.18; gB.rotation.y = Math.PI;

      grp.add(pole, box, rL, aL, gL, rB, aB, gB);
      this.scene.add(grp);
      this.trafficLightGroups.push({ rMat, aMat, gMat, phaseOffset: tl.phaseOffset || 0, x: tl.pos[0], z: tl.pos[2], isRed: false });
    }
  }

  setQuality(mode) {
    this.quality = mode;
    const dpr = window.devicePixelRatio || 1;
    if (mode === 'performance') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.useComposer = false;
      this.sunLight.shadow.mapSize.set(1024, 1024);
    } else if (mode === 'mobile') {
      // Crisp mobile preset: native WebGL antialiasing + 1.5x DPR + PBR/IBL/puddles/parallax at 60 FPS!
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.useComposer = false;
      this.sunLight.shadow.mapSize.set(1024, 1024);
    } else if (mode === 'balanced') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.25));
      this.useComposer = true;
      this.bloomPass.enabled = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.75));
      this.useComposer = true;
      this.bloomPass.enabled = true;
      this.sunLight.shadow.mapSize.set(4096, 4096);
    }
    if (this.sunLight.shadow.map) { this.sunLight.shadow.map.dispose(); this.sunLight.shadow.map = null; }
    this.resize(window.innerWidth, window.innerHeight);
  }

  toggleDynamicCycle() {
    this.dynamicCycle = !this.dynamicCycle;
    return this.dynamicCycle;
  }

  /** Crisp 3D Diagonal Falling Rain Streaks (LineSegments — replaces blocky square dot particles!) */
  _buildStreakedRain() {
    const count = this.isMobile ? 700 : 1800;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 110;
      const ry = Math.random() * 44;
      const rz = (Math.random() - 0.5) * 110;
      const len = 1.05 + Math.random() * 0.65;
      pos[i * 6 + 0] = rx;
      pos[i * 6 + 1] = ry;
      pos[i * 6 + 2] = rz;
      pos[i * 6 + 3] = rx - 0.14;
      pos[i * 6 + 4] = ry - len;
      pos[i * 6 + 5] = rz - 0.06;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xc2e2ff, transparent: true, opacity: 0.42, depthWrite: false });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
  }

  /** Floating Golden-Hour Sunlit Atmospheric Dust Motes & Drifting Park Pollen! */
  _buildAtmosphericMotes() {
    const count = this.isMobile ? 90 : 280;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3 + 0] = (Math.random() - 0.5) * 76;
      pos[i * 3 + 1] = 0.8 + Math.random() * 14;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 76;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255, 240, 200, 0.9)');
    g.addColorStop(1, 'rgba(255, 220, 150, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    this.moteMat = new THREE.PointsMaterial({
      map: tex, size: 0.24, transparent: true, opacity: 0.52,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.motePoints = new THREE.Points(geo, this.moteMat);
    this.motePoints.frustumCulled = false;
    this.scene.add(this.motePoints);
  }

  registerWorldScene(worldGroup, manifest) {
    this.emissiveMaterials = [];
    this.roadMaterials = [];
    const parallaxDone = new Set();
    const puddleDone = new Set();
    const lawnDone = new Set();
    const foliageDone = new Set();

    this.applyMaxAnisotropy(worldGroup);

    worldGroup.traverse((obj) => {
      if (!obj.isMesh) return;
      const isRoadMesh = obj.name && obj.name.includes('Roads');
      obj.castShadow = !isRoadMesh;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.name && m.name.includes('LondonPlane_Foliage')) {
          m.alphaTest = 0.42; m.transparent = false; m.side = THREE.DoubleSide; m.depthWrite = true; m.needsUpdate = true;
          if (!foliageDone.has(m)) {
            foliageDone.add(m);
            this._injectFoliageWindShader(m);
          }
        }
        if (m.name && (m.name.includes('Asphalt') || m.name.includes('Exhibition_Granite') || m.name.includes('Yorkstone'))) {
          m.userData.baseRoughness = m.roughness ?? 0.65;
          if (!m.name.includes('Yorkstone')) this.roadMaterials.push(m);
          if (!puddleDone.has(m)) {
            puddleDone.add(m);
            this._injectWetPuddleShader(m);
          }
        }
        if (m.name && m.name.includes('Imperial_Lawn') && !lawnDone.has(m)) {
          lawnDone.add(m);
          this._injectLawnVariationShader(m);
        }
        const isBuildingFacade = m.name && (
          m.name.includes('Facade') || m.name.includes('Modern') || m.name.includes('Imperial_Glass')
          || m.name.includes('Beit_Brick') || m.name.includes('Stucco') || m.name.includes('Shops')
          || m.name.includes('NHM_Terracotta') || m.name.includes('Garage_Brick') || m.name.includes('Portland_Stone')
        );
        if (isBuildingFacade && !parallaxDone.has(m)) {
          parallaxDone.add(m);
          this._injectInteriorParallaxShader(m);
        }
        if (m.emissiveMap || (m.emissive && m.emissive.getHex() !== 0)) {
          if (m.userData.baseEmissiveIntensity === undefined) m.userData.baseEmissiveIntensity = m.emissiveIntensity || 1.0;
          this.emissiveMaterials.push(m);
        }
      }
    });

    this.streetLightPositions = (manifest.streetLights || []).map((l) => ({
      pos: new THREE.Vector3(l.pos[0], l.pos[1], l.pos[2]),
      color: new THREE.Color(l.color || '#ffd08a'),
    }));
    this._buildStreetLampHalos();
    this._spawnTrafficLights(manifest);
    this._syncMaterials();
  }

  applyPreset(key) {
    if (!WEATHER_PRESETS[key]) return;
    this.currentPresetKey = key;
    const p = WEATHER_PRESETS[key];
    this.preset = p;
    this.simHour = p.hour;
    this.rainAmount = p.rain;
    this.sharedUniforms.uInteriorGlow.value = p.emissiveScale;
    this.sharedUniforms.uWetness.value = p.wetness;
    this.sharedUniforms.uRain.value = p.rain;

    const u = this.sky.material.uniforms;
    u['turbidity'].value = p.turbidity;
    u['rayleigh'].value = p.rayleigh;
    u['mieCoefficient'].value = p.mieCoefficient;
    u['mieDirectionalG'].value = p.mieDirectionalG;
    const phi = THREE.MathUtils.degToRad(90 - Math.max(-4, p.elevation));
    const theta = THREE.MathUtils.degToRad(p.azimuth);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    u['sunPosition'].value.copy(sunDir);

    this.sunDir = sunDir.clone().normalize();
    this.sharedUniforms.uSunDir.value.copy(this.sunDir);
    this.sharedUniforms.uSunColor.value.setHex(p.sunColor);
    this.cinematicPass.uniforms.uSunColor.value.setHex(p.sunColor);
    this.cinematicPass.uniforms.uRain.value = p.rain;

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    this.fog.color.setHex(p.fogColor);
    this.fog.density = p.fogDensity;

    this.cloudUniforms.uSunDir.value.copy(this.sunDir);
    this.cloudUniforms.uLightCol.value.setHex(p.cloudLight);
    this.cloudUniforms.uDarkCol.value.setHex(p.cloudDark);
    this.cloudUniforms.uCover.value = p.cloudCover;
    this.cloudUniforms.uAlpha.value = p.cloudAlpha;

    this.renderer.toneMappingExposure = p.exposure;
    this.bloomPass.strength = p.bloomStrength;
    this.bloomPass.threshold = p.bloomThreshold;
    this.scene.environmentIntensity = p.envIntensity;

    this._rebuildCityEnvMap(key, u, p);

    if (this.lampHaloMesh && this.lampHaloMat) {
      this.lampHaloMat.opacity = p.haloOpacity ?? 0.0;
      this.lampHaloMesh.visible = this.lampHaloMat.opacity > 0.04;
    }
    this.rainLines.visible = p.rain > 0.05;
    if (this.motePoints) this.motePoints.visible = p.rain < 0.2;
    this._syncMaterials();
  }

  _syncMaterials() {
    const p = this.preset;
    for (const m of this.emissiveMaterials) {
      const base = m.userData.baseEmissiveIntensity || 1.0;
      const isWin = m.name && (m.name.includes('Facade') || m.name.includes('Modern') || m.name.includes('Glass')
        || m.name.includes('Brick') || m.name.includes('Stucco') || m.name.includes('Shops')
        || m.name.includes('NHM') || m.name.includes('Lamp') || m.name.includes('RAH'));
      m.emissiveIntensity = isWin ? base * p.emissiveScale : base * Math.max(0.55, p.emissiveScale * 0.75);
    }
    for (const m of this.roadMaterials) {
      const baseR = m.userData.baseRoughness ?? 0.65;
      m.roughness = THREE.MathUtils.lerp(baseR, 0.12, p.wetness);
      m.metalness = THREE.MathUtils.lerp(0.03, 0.38, p.wetness);
      m.envMapIntensity = THREE.MathUtils.lerp(0.85, 2.45, p.wetness);
    }
  }

  cyclePreset() {
    this.dynamicCycle = false;
    const next = PRESET_ORDER[(PRESET_ORDER.indexOf(this.currentPresetKey) + 1) % PRESET_ORDER.length];
    this.applyPreset(next);
    return this.preset.label;
  }

  getClockLabel() {
    if (!this.dynamicCycle) return this.preset.label;
    const h = Math.floor(this.simHour) % 24;
    const m = Math.floor((this.simHour % 1) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} LIVE CYCLE`;
  }

  isDark() {
    if (this.dynamicCycle) return this.simHour < 7.2 || this.simHour > 18.8;
    return this.currentPresetKey === 'rain_night' || this.currentPresetKey === 'sunset';
  }

  resize(w, h) {
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    if (this.cinematicPass) this.cinematicPass.uniforms.uResolution.value.set(w, h);
  }

  setPostFX({ chromatic = 0, speedBlur = 0, impactFlash = 0, time = 0 }) {
    this.cinematicPass.uniforms.uChromatic.value = chromatic;
    this.cinematicPass.uniforms.uSpeedBlur.value = speedBlur;
    this.cinematicPass.uniforms.uImpactFlash.value = impactFlash;
    this.cinematicPass.uniforms.uTime.value = time;
  }

  update(dt, time, focusPos) {
    this.cloudUniforms.uTime.value = time;
    this.sharedUniforms.uTime.value = time;
    this.cloudDome.position.set(focusPos.x, 0, focusPos.z);

    // Project 3D Sun Direction into Screen UV for Real-Time Volumetric God-Rays & Anamorphic Sun Flare!
    const rayStr = this.preset.godRayStrength ?? 0.5;
    if (rayStr > 0.02 && this.sunDir.y > -0.02) {
      const camFwd = new THREE.Vector3();
      this.camera.getWorldDirection(camFwd);
      const facingSun = camFwd.dot(this.sunDir);
      if (facingSun > 0.15) {
        const sunWorld = this.camera.position.clone().addScaledVector(this.sunDir, 600);
        sunWorld.project(this.camera);
        this.cinematicPass.uniforms.uSunScreenPos.value.set(sunWorld.x * 0.5 + 0.5, sunWorld.y * 0.5 + 0.5);
        this.cinematicPass.uniforms.uSunVisible.value = THREE.MathUtils.smoothstep(facingSun, 0.15, 0.72) * rayStr;
      } else {
        this.cinematicPass.uniforms.uSunVisible.value = 0.0;
      }
    } else {
      this.cinematicPass.uniforms.uSunVisible.value = 0.0;
    }

    if (this.sharedPoliceLight) {
      this.sharedUniforms.uPolicePos.value.copy(this.sharedPoliceLight.position);
      this.sharedUniforms.uPoliceCol.value.copy(this.sharedPoliceLight.color);
      this.sharedUniforms.uPoliceInt.value = Math.min(1.0, this.sharedPoliceLight.intensity / 28.0);
    }
    if (this.sharedFireLight) {
      this.sharedUniforms.uFirePos.value.copy(this.sharedFireLight.position);
      this.sharedUniforms.uFireInt.value = Math.min(1.5, this.sharedFireLight.intensity / 45.0);
    }

    if (this.dynamicCycle) {
      this.simHour = (this.simHour + dt * 0.13) % 24.0;
      const sunAngle = ((this.simHour - 6.0) / 12.0) * Math.PI;
      const elev = Math.sin(sunAngle) * 44.0;
      const azim = -180 + (this.simHour / 24.0) * 360;
      const phi = THREE.MathUtils.degToRad(90 - Math.max(-4, elev));
      const theta = THREE.MathUtils.degToRad(azim);
      this.sunDir.setFromSphericalCoords(1, phi, theta).normalize();
      this.sharedUniforms.uSunDir.value.copy(this.sunDir);
      this.sky.material.uniforms['sunPosition'].value.copy(this.sunDir);
      this.cloudUniforms.uSunDir.value.copy(this.sunDir);
      const dayFactor = THREE.MathUtils.clamp((elev + 4) / 24.0, 0, 1);
      const goldenBand = Math.exp(-Math.pow((elev - 6.0) / 9.0, 2.0));
      this.sunLight.intensity = 0.35 + dayFactor * 1.95;
      this.sunLight.color.setRGB(
        THREE.MathUtils.lerp(0.32, 1.0, dayFactor) + goldenBand * 0.12,
        THREE.MathUtils.lerp(0.45, 0.96, dayFactor) - goldenBand * 0.20,
        THREE.MathUtils.lerp(0.76, 0.90, dayFactor) - goldenBand * 0.42
      );
      this.sharedUniforms.uSunColor.value.copy(this.sunLight.color);
      this.cinematicPass.uniforms.uSunColor.value.copy(this.sunLight.color);
      this.fog.color.setRGB(
        THREE.MathUtils.lerp(0.05, 0.56, dayFactor) + goldenBand * 0.22,
        THREE.MathUtils.lerp(0.07, 0.68, dayFactor) - goldenBand * 0.14,
        THREE.MathUtils.lerp(0.13, 0.79, dayFactor) - goldenBand * 0.24
      );
      this.hemiLight.intensity = 0.45 + dayFactor * 0.25;
      this.sharedUniforms.uInteriorGlow.value = 1.9 - dayFactor * 1.65;
      if (this.lampHaloMesh && this.lampHaloMat) {
        this.lampHaloMat.opacity = Math.max(0, (1.0 - dayFactor) * 0.78);
        this.lampHaloMesh.visible = this.lampHaloMat.opacity > 0.05;
      }
    }

    // Thunderstorm Lightning Flashes
    if (this.rainAmount > 0.5) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 7.0 + Math.random() * 11.0;
        this.lightningFlash = 1.0;
        if (this.audio && this.audio.playThunder) this.audio.playThunder();
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
        this.cloudUniforms.uLightning.value = this.lightningFlash;
        this.hemiLight.intensity = this.preset.hemiIntensity + this.lightningFlash * 1.8;
      } else {
        this.cloudUniforms.uLightning.value = 0;
      }
    } else {
      this.cloudUniforms.uLightning.value = 0;
    }

    // Live UK 3-Aspect Traffic Lights
    for (const tl of this.trafficLightGroups) {
      const cyc = (time + tl.phaseOffset) % 14.0;
      const redOn = cyc >= 7.5;
      const ambOn = (cyc >= 6.0 && cyc < 7.5) || cyc >= 12.6;
      const grnOn = cyc < 6.0;
      tl.isRed = redOn || (cyc >= 6.0 && cyc < 7.5);
      tl.rMat.color.setHex(redOn ? 0xff2424 : 0x240808);
      tl.aMat.color.setHex(ambOn ? 0xffaa14 : 0x241806);
      tl.gMat.color.setHex(grnOn ? 0x18f060 : 0x062410);
    }

    // Texel-snapped Dynamic Sun Shadow Camera (prevents swimming shadow edges!)
    const sx = Math.round(focusPos.x * 0.5) * 2;
    const sz = Math.round(focusPos.z * 0.5) * 2;
    const sunOff = this.sunDir.clone().multiplyScalar(145);
    if (sunOff.y < 64) sunOff.y = 64;
    this.sunLight.position.set(sx + sunOff.x, sunOff.y, sz + sunOff.z);
    this.sunLight.target.position.set(sx, 0, sz);
    this.sunLight.target.updateMatrixWorld();

    this.lampUpdateTimer -= dt;
    if (this.lampUpdateTimer <= 0) {
      this.lampUpdateTimer = 0.25;
      if (this.preset.lampIntensity > 0.5 && this.streetLightPositions.length > 0) {
        const scored = [];
        for (const sl of this.streetLightPositions) {
          const d2 = (sl.pos.x - focusPos.x) ** 2 + (sl.pos.z - focusPos.z) ** 2;
          if (d2 < 85 * 85) scored.push({ sl, d2 });
        }
        scored.sort((a, b) => a.d2 - b.d2);
        for (let i = 0; i < this.lampPool.length; i++) {
          const pl = this.lampPool[i];
          if (i < scored.length) { pl.position.copy(scored[i].sl.pos); pl.color.copy(scored[i].sl.color); pl.intensity = this.preset.lampIntensity; }
          else pl.intensity = 0;
        }
      } else {
        for (const pl of this.lampPool) pl.intensity = 0;
      }
    }

    // Animate 3D Diagonal Falling Rain Streaks!
    if (this.rainLines && this.rainLines.visible) {
      this.rainLines.position.set(focusPos.x, 0, focusPos.z);
      const attr = this.rainLines.geometry.attributes.position;
      const arr = attr.array;
      const fallY = dt * 48.0;
      const windX = dt * 5.2;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 0] -= windX; arr[i + 1] -= fallY;
        arr[i + 3] -= windX; arr[i + 4] -= fallY;
        if (arr[i + 1] < 0) {
          const nx = (Math.random() - 0.5) * 110;
          const ny = 40 + Math.random() * 6;
          const nz = (Math.random() - 0.5) * 110;
          const len = 1.15;
          arr[i + 0] = nx;        arr[i + 1] = ny;       arr[i + 2] = nz;
          arr[i + 3] = nx - 0.14; arr[i + 4] = ny - len; arr[i + 5] = nz - 0.06;
        }
      }
      attr.needsUpdate = true;
    }

    // Animate Floating Golden-Hour Atmospheric Motes!
    if (this.motePoints && this.motePoints.visible) {
      this.motePoints.position.set(focusPos.x, 0, focusPos.z);
      const attr = this.motePoints.geometry.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 0] += Math.sin(time * 0.6 + i) * dt * 0.55;
        arr[i + 1] += Math.cos(time * 0.45 + i * 0.3) * dt * 0.22;
        if (arr[i + 1] < 0.6) arr[i + 1] = 13.5;
        if (arr[i + 1] > 14.5) arr[i + 1] = 0.8;
      }
      attr.needsUpdate = true;
    }
  }

  render() {
    if (this.useComposer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
