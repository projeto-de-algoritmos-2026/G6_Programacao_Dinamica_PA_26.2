import * as THREE from 'three';
import type { BackroomsZone } from '@spritebreach/shared';

export const ps1Uniforms = {
  uSnapResolution: { value: 190.0 },
  uSnapEnabled: { value: 1.0 },
};

/**
 * Vertex snapping estilo PlayStation 1 (suavizado perto da câmera para evitar clipping).
 */
export function applyPS1Material<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnapResolution = ps1Uniforms.uSnapResolution;
    shader.uniforms.uSnapEnabled = ps1Uniforms.uSnapEnabled;

    shader.vertexShader =
      `uniform float uSnapResolution;\nuniform float uSnapEnabled;\n` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      if (uSnapEnabled > 0.5 && gl_Position.w > 1.7) {
        float snapStrength = smoothstep(1.7, 4.2, gl_Position.w);
        vec4 snapped = gl_Position;
        snapped.xyz = gl_Position.xyz / gl_Position.w;
        snapped.x = floor(uSnapResolution * snapped.x + 0.5) / uSnapResolution;
        snapped.y = floor((uSnapResolution * 0.75) * snapped.y + 0.5) / (uSnapResolution * 0.75);
        snapped.xyz *= gl_Position.w;
        gl_Position.xy = mix(gl_Position.xy, snapped.xy, snapStrength);
      }
      `,
    );
  };
  material.customProgramCacheKey = () => 'psx-vertex-v3';
  return material;
}

const PSX_POST_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Post-processing autêntico de PlayStation 1:
// 1. Matriz Bayer 4x4 Ordered Dithering
// 2. Quantização real 15-bit (32 níveis por canal RGB)
// 3. Vinheta pesada de terror + granulação VHS/PSX sutil + scanline leve
const PSX_POST_FRAG = `
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uDitherEnabled;
  uniform float uChasePulse;
  varying vec2 vUv;

  float bayer4x4(vec2 p) {
    int x = int(mod(p.x, 4.0));
    int y = int(mod(p.y, 4.0));
    int idx = y * 4 + x;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 pixelCoord = floor(vUv * uResolution);
    vec2 snappedUv = (pixelCoord + 0.5) / uResolution;

    // Aberração cromática discreta que explode brevemente quando um monstro inicia perseguição!
    float ca = 0.00045 + uChasePulse * 0.0055;
    vec3 col;
    col.r = texture2D(tDiffuse, snappedUv + vec2(ca, uChasePulse * 0.0012)).r;
    col.g = texture2D(tDiffuse, snappedUv).g;
    col.b = texture2D(tDiffuse, snappedUv - vec2(ca, uChasePulse * 0.0012)).b;

    // Granulação VHS/PS1 de terror
    float grain = (hash12(pixelCoord + fract(uTime * 17.3) * 100.0) - 0.5) * (0.017 + uChasePulse * 0.028);
    col = clamp(col * 1.02 + 0.004 + grain, 0.0, 1.0);

    // Vinheta densa nas extremidades (aperta ainda mais no susto de perseguição)
    vec2 dist = (vUv - 0.5) * vec2(1.12, 1.02);
    float vig = smoothstep(0.98 - uChasePulse * 0.14, 0.3, length(dist));
    col *= mix(0.58 - uChasePulse * 0.24, 1.0, vig);

    // Scanline muito suave
    float scan = 0.978 + 0.022 * sin(pixelCoord.y * 3.14159);
    col *= scan;

    // Bayer 4x4 Ordered Dithering + Quantização real 15-bit PS1 (32 níveis por canal — menos banding)
    if (uDitherEnabled > 0.5) {
      float threshold = bayer4x4(pixelCoord) - 0.5;
      float colorLevels = 32.0;
      col = floor(clamp(col + threshold / colorLevels, 0.0, 1.0) * colorLevels + 0.5) / colorLevels;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const ZONE_FOG: Record<BackroomsZone, { color: number; density: number }> = {
  // === 1. CLARAS / LUZ MÉDIA AMENA ===
  0: { color: 0x423a1d, density: 0.032 }, // Nível 0 — O Lobby: corredores amarelos visíveis sob fluorescentes
  2: { color: 0xb082a0, density: 0.026 }, // Nível 974 — A Casa do Kitty: névoa pastel suave
  3: { color: 0x62abb8, density: 0.024 }, // Nível 37 — Poolrooms: vapor claro turquesa
  9: { color: 0x444f59, density: 0.03 },  // Nível 4 — Escritório Abandonado: luz fria de corredor
  13: { color: 0x8f8b83, density: 0.025 }, // The End ("O Fim"): biblioteca iluminada
  15: { color: 0x917c60, density: 0.026 }, // Nível 33 — O Shopping Infinito: sépia ameno
  16: { color: 0xc9b875, density: 0.018 }, // Nível 150 — A Estufa Solar: claridade solar

  // === 2. NEBLINÃO DENSO ===
  1: { color: 0x5c6670, density: 0.068 }, // Nível 1 — Zona Habitável: neblinão industrial pesado
  4: { color: 0x3b2031, density: 0.062 }, // Nível Fun (=)): névoa densa e sufocante
  6: { color: 0x95aba0, density: 0.056 }, // Nível 94 — Animação: neblinão branco surreal nos trigais
  8: { color: 0x888f86, density: 0.054 }, // Nível 188 — O Pátio das Janelas: névoa cinza pesada
  11: { color: 0x6d7782, density: 0.058 }, // Nível 11 — A Cidade Infinita: neblina urbana densa

  // === 3. NOITE PROFUNDA / BREU ===
  5: { color: 0x1c0305, density: 0.066 }, // Nível !: escuridão vermelha de alarme
  7: { color: 0x0d071d, density: 0.052 }, // Nível 3999 — O Verdadeiro Fim: noite espacial
  10: { color: 0x16080c, density: 0.06 }, // Nível 5 — Hotel do Terror: corredores escuros
  12: { color: 0x030c16, density: 0.064 }, // Nível 7 — Talassofobia: breu abissal
  14: { color: 0x050a18, density: 0.056 }, // Nível 9 — Os Subúrbios Noturnos: noite profunda
};

export class PS1Renderer {
  public readonly renderer: THREE.WebGLRenderer;
  private renderTarget: THREE.WebGLRenderTarget;
  private postScene = new THREE.Scene();
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private postMaterial: THREE.ShaderMaterial;
  private scale = 0.9; // 90% escala interna nítida com estética PSX
  private rtWidth = 960;
  private rtHeight = 540;
  private tmpBlackoutColor = new THREE.Color(0x060306);
  private tmpZoneColor = new THREE.Color();
  private tmpAlarmColor = new THREE.Color(0x45080b);

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'ps1-canvas w-full h-full block';
    container.appendChild(this.renderer.domElement);

    this.renderTarget = new THREE.WebGLRenderTarget(this.rtWidth, this.rtHeight, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
    });

    this.postMaterial = new THREE.ShaderMaterial({
      vertexShader: PSX_POST_VERT,
      fragmentShader: PSX_POST_FRAG,
      uniforms: {
        tDiffuse: { value: this.renderTarget.texture },
        uResolution: { value: new THREE.Vector2(this.rtWidth, this.rtHeight) },
        uTime: { value: 0 },
        uDitherEnabled: { value: 1.0 },
        uChasePulse: { value: 0.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial);
    this.postScene.add(quad);

    this.resize();
  }

  setConfig(scale: number, vertexSnap: boolean): void {
    this.scale = Math.max(0.25, Math.min(1.0, scale));
    ps1Uniforms.uSnapEnabled.value = vertexSnap ? 1.0 : 0.0;
    // Escala a grade de snapping proporcionalmente à resolução interna (nítido em 90%!)
    ps1Uniforms.uSnapResolution.value = Math.round(170 + this.scale * 140);
    this.postMaterial.uniforms.uDitherEnabled.value = vertexSnap ? 1.0 : 0.0;
    this.resize();
  }

  resize(): void {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    // Base 240p..540p dependendo da escala PS1
    const targetH = Math.max(200, Math.round(240 + (this.scale - 0.25) * 420));
    const targetW = Math.max(320, Math.round(targetH * aspect));

    this.rtWidth = targetW;
    this.rtHeight = targetH;
    this.renderTarget.setSize(targetW, targetH);
    this.postMaterial.uniforms.uResolution.value.set(targetW, targetH);

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(targetW, targetH, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
  }

  setChasePulse(intensity: number): void {
    this.postMaterial.uniforms.uChasePulse.value = THREE.MathUtils.clamp(intensity, 0, 1);
  }

  renderPSX(scene: THREE.Scene, camera: THREE.Camera, timeSec: number): void {
    this.postMaterial.uniforms.uTime.value = timeSec;
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }

  updateZoneAtmosphere(
    scene: THREE.Scene,
    zone: BackroomsZone,
    isBlackout: boolean,
    timeSec: number,
    localBlackoutLevel = 0,
  ): void {
    const fog = scene.fog as THREE.FogExp2 | null;
    if (!fog) return;

    if (isBlackout) {
      fog.color.lerp(this.tmpBlackoutColor, 0.06);
      fog.density = THREE.MathUtils.lerp(fog.density, 0.132, 0.06);
      scene.background = fog.color;
      return;
    }

    const cfg = ZONE_FOG[zone] || ZONE_FOG[0];
    this.tmpZoneColor.setHex(cfg.color);
    // Pulso de alarme vermelho no Level ! (Run For Your Life)
    if (zone === 5) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5.5);
      this.tmpZoneColor.lerp(this.tmpAlarmColor, pulse * 0.65);
    }

    const lb = THREE.MathUtils.clamp(localBlackoutLevel, 0, 1);
    if (lb > 0.01) {
      this.tmpZoneColor.lerp(this.tmpBlackoutColor, lb * 0.88);
    }
    const targetDensity = cfg.density + lb * 0.062;

    fog.color.lerp(this.tmpZoneColor, lb > 0.05 ? 0.14 : 0.05);
    fog.density = THREE.MathUtils.lerp(fog.density, targetDensity, lb > 0.05 ? 0.14 : 0.05);
    scene.background = fog.color;
  }

  dispose(): void {
    this.renderTarget.dispose();
    this.postMaterial.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
