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

    // Aberração cromática bem discreta (imagem limpa e nítida sem poluição visual)
    float ca = 0.0004;
    vec3 col;
    col.r = texture2D(tDiffuse, snappedUv + vec2(ca, 0.0)).r;
    col.g = texture2D(tDiffuse, snappedUv).g;
    col.b = texture2D(tDiffuse, snappedUv - vec2(ca, 0.0)).b;

    // Granulação sutil e contraste limpo
    float grain = (hash12(pixelCoord + fract(uTime * 17.3) * 100.0) - 0.5) * 0.014;
    col = clamp(col * 1.06 + 0.01 + grain, 0.0, 1.0);

    // Vinheta leve nas extremidades
    vec2 dist = (vUv - 0.5) * vec2(1.08, 1.0);
    float vig = smoothstep(1.06, 0.38, length(dist));
    col *= mix(0.76, 1.0, vig);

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
  0: { color: 0x383118, density: 0.036 }, // Level 0: neblina amarela fluorescente de escritório
  1: { color: 0x8ea3b0, density: 0.019 }, // Level 1 — Dead Mall: névoa clara de claraboia de shopping amplo!
  2: { color: 0x140c07, density: 0.056 }, // Level 2 — Pipe Dreams: corredor escuro e abafado de canos
  3: { color: 0x7bc7d4, density: 0.021 }, // Level 37 — Poolrooms: vapor claro turquesa e etéreo!
  4: { color: 0x47293b, density: 0.030 }, // Level Fun (=)): névoa pastel festiva perturbadora
  5: { color: 0x290507, density: 0.044 }, // Level !: escuridão vermelha de alarme hospitalar
  6: { color: 0x9ab0a5, density: 0.015 }, // Level 94 — Wheat Field: céu pálido claro e horizonte longínquo!
  7: { color: 0x060204, density: 0.072 }, // Level 6 — Lights Out: breu quase absoluto (lanterna obrigatória!)
  8: { color: 0x9aa097, density: 0.016 }, // Level 188 — The Courtyard: céu nublado pálido e pátio aberto!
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
  ): void {
    const fog = scene.fog as THREE.FogExp2 | null;
    if (!fog) return;

    if (isBlackout) {
      fog.color.lerp(this.tmpBlackoutColor, 0.05);
      fog.density = THREE.MathUtils.lerp(fog.density, 0.095, 0.05);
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

    fog.color.lerp(this.tmpZoneColor, 0.05);
    fog.density = THREE.MathUtils.lerp(fog.density, cfg.density, 0.05);
    scene.background = fog.color;
  }

  dispose(): void {
    this.renderTarget.dispose();
    this.postMaterial.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
