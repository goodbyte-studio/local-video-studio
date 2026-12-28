/**
 * Real-Time Three.js / WebGL 3D Model Stage Engine.
 * Renders composite PBR 3D procedural models (Globe, 3D Humanoid Robot, Laptop, Smartphone,
 * Server Tower, Rocket, DNA Helix, 3D Bar Chart) AND user-uploaded .glb/.gltf 3D models
 * onto an offscreen WebGL canvas composited seamlessly into the studio stage & 60fps WebM export.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type Builtin3DModelKind =
  | 'globe'
  | 'robot'
  | 'laptop'
  | 'smartphone'
  | 'server'
  | 'rocket'
  | 'dna'
  | 'chart3d';

export type Model3DAction = 'spin' | 'float' | 'wave' | 'walk' | 'present' | 'celebrate';

export interface Custom3DModelEntry {
  name: string;
  root: THREE.Group;
  mixer?: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
}

export interface Render3DModelRequest {
  modelId: string; // Builtin3DModelKind or uploaded custom .glb filename
  colorHex: string;
  timeSec: number;
  progress: number; // 0..1 entrance
  action: Model3DAction;
  orbitSpeed: number;
  cameraTilt: number; // radians
  pixelSize: number; // square offscreen render size
}

// Detect software WebGL once per session (per Three.js skill guidelines)
const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

interface BuiltinModelBundle {
  group: THREE.Group;
  accentMats: THREE.MeshStandardMaterial[];
  animate: (t: number, action: Model3DAction, progress: number) => void;
}

class ThreeModelStageEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rootContainer: THREE.Group;
  private builtins = new Map<Builtin3DModelKind, BuiltinModelBundle>();
  private customModels = new Map<string, Custom3DModelEntry>();
  private gltfLoader = new GLTFLoader();
  private currentSize = 0;
  private initialized = false;
  private failed = false;

  // Reusable module-level helpers (zero per-frame GC)
  private readonly _color = new THREE.Color();

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    this.camera.position.set(0, 0.65, 5.2);
    this.camera.lookAt(0, 0, 0);
    this.rootContainer = new THREE.Group();
    this.scene.add(this.rootContainer);
  }

  private ensureInit(pixelSize: number): boolean {
    if (this.failed || typeof document === 'undefined') return false;
    const clamped = Math.max(220, Math.min(isSoftwareGl ? 420 : 640, Math.round(pixelSize)));

    if (!this.initialized) {
      try {
        const renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: !isSoftwareGl,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.setPixelRatio(1);
        renderer.setClearColor(0x000000, 0);

        // Mandatory Studio RoomEnvironment reflections
        const pmrem = new THREE.PMREMGenerator(renderer);
        this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();

        // Balanced 3-Point Warm/Cool Studio Rig
        const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9);
        this.scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
        keyLight.position.set(4.5, 6.2, 5.0);
        this.scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
        rimLight.position.set(-5.0, 2.5, -4.5);
        this.scene.add(rimLight);

        const fillLight = new THREE.DirectionalLight(0xa78bfa, 0.75);
        fillLight.position.set(3.0, -2.5, 3.0);
        this.scene.add(fillLight);

        // Subtle soft radial grounding disc beneath models
        const shadowTex = this.createContactShadowTexture();
        const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
        const shadowMat = new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.45,
        });
        const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
        shadowDisc.rotation.x = -Math.PI / 2;
        shadowDisc.position.y = -1.42;
        this.scene.add(shadowDisc);

        this.renderer = renderer;
        this.initialized = true;
      } catch {
        this.failed = true;
        return false;
      }
    }

    if (this.renderer && Math.abs(this.currentSize - clamped) > 48) {
      this.currentSize = clamped;
      this.renderer.setSize(clamped, clamped, false);
    }
    return Boolean(this.renderer);
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.65)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createGlobeTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Deep ocean gradient
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#0C2D57');
    g.addColorStop(0.5, '#0A1E3D');
    g.addColorStop(1, '#091830');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    // Stylized stylized glowing continents
    ctx.fillStyle = '#22B8CF';
    const landBlobs: [number, number, number, number][] = [
      [110, 95, 58, 36],
      [148, 165, 34, 46],
      [256, 86, 48, 28],
      [272, 142, 42, 46],
      [355, 92, 68, 38],
      [410, 174, 34, 22],
    ];
    for (const [x, y, rx, ry] of landBlobs) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp lat/long gridlines
    ctx.strokeStyle = 'rgba(156, 220, 235, 0.25)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Glowing city nodes
    ctx.fillStyle = '#F7D96F';
    [
      [115, 90],
      [148, 168],
      [252, 82],
      [275, 138],
      [358, 92],
      [412, 174],
    ].forEach(([nx, ny]) => {
      ctx.beginPath();
      ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (this.renderer) tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  private createScreenTexture(title: string, accentHex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const ctx = c.getContext('2d')!;
    const bg = ctx.createLinearGradient(0, 0, 512, 320);
    bg.addColorStop(0, '#081226');
    bg.addColorStop(1, '#122444');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 320);

    // Header chrome
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, 0, 512, 34);
    ['#FB7185', '#FBBF24', '#34D399'].forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(20 + i * 18, 17, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Stylized dashboard bars
    const heights = [70, 120, 95, 165, 140, 195, 155];
    heights.forEach((bh, i) => {
      ctx.fillStyle = i % 2 === 0 ? accentHex : '#A78BFA';
      ctx.fillRect(48 + i * 60, 265 - bh, 36, bh);
    });

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(title, 36, 76);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (this.renderer) tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  private buildBuiltin(kind: Builtin3DModelKind): BuiltinModelBundle {
    const existing = this.builtins.get(kind);
    if (existing) return existing;

    const group = new THREE.Group();
    const accentMats: THREE.MeshStandardMaterial[] = [];

    const makeAccentMat = (roughness = 0.25, metalness = 0.72, emissiveInt = 0.35) => {
      const m = new THREE.MeshStandardMaterial({
        color: 0x58c4dd,
        roughness,
        metalness,
        emissive: 0x58c4dd,
        emissiveIntensity: emissiveInt,
      });
      accentMats.push(m);
      return m;
    };

    const metalDark = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.28,
      metalness: 0.85,
    });
    const metalLight = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.2,
      metalness: 0.9,
    });
    const matteDark = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.68,
      metalness: 0.15,
    });

    let animate: BuiltinModelBundle['animate'] = () => {};

    if (kind === 'globe') {
      const earth = new THREE.Mesh(
        new THREE.SphereGeometry(1.06, 36, 28),
        new THREE.MeshStandardMaterial({
          map: this.createGlobeTexture(),
          roughness: 0.42,
          metalness: 0.18,
        })
      );
      group.add(earth);

      // Glowing outer atmosphere shell
      const atmoMat = makeAccentMat(0.1, 0.2, 0.55);
      atmoMat.transparent = true;
      atmoMat.opacity = 0.16;
      atmoMat.depthWrite = false;
      const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.16, 28, 22), atmoMat);
      group.add(atmo);

      // Tilted orbital rings + satellites
      const ringMat = makeAccentMat(0.25, 0.85, 0.45);
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.025, 12, 64), ringMat);
      ring1.rotation.set(Math.PI * 0.38, 0.3, 0);
      group.add(ring1);

      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.018, 12, 64), metalLight);
      ring2.rotation.set(-Math.PI * 0.32, 0.7, 0.4);
      group.add(ring2);

      const satPivot = new THREE.Group();
      const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), ringMat);
      sat.position.set(1.42, 0, 0);
      satPivot.add(sat);
      ring1.add(satPivot);

      animate = (t) => {
        earth.rotation.y = t * 0.55;
        satPivot.rotation.z = t * 1.4;
        ring2.rotation.z = -t * 0.4;
      };
    } else if (kind === 'robot') {
      // Articulated 10-part stylized 3D humanoid robot character
      const accent = makeAccentMat(0.22, 0.65, 0.4);
      const glowVisor = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.35,
        roughness: 0.1,
        metalness: 0.2,
      });
      accentMats.push(glowVisor);

      const bodyPivot = new THREE.Group();
      group.add(bodyPivot);

      // Torso + chest core
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.96, 0.48), metalLight);
      torso.position.y = 0.08;
      bodyPivot.add(torso);

      const chestRing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 24), glowVisor);
      chestRing.rotation.x = Math.PI / 2;
      chestRing.position.set(0, 0.14, 0.25);
      bodyPivot.add(chestRing);

      // Pelvis
      const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.42), metalDark);
      pelvis.position.y = -0.5;
      bodyPivot.add(pelvis);

      // Head group
      const headGroup = new THREE.Group();
      headGroup.position.y = 0.88;
      const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 0.52), metalLight);
      headGroup.add(headBox);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.2, 0.08), glowVisor);
      visor.position.set(0, 0.03, 0.25);
      headGroup.add(visor);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 12), metalDark);
      antenna.position.set(0, 0.38, 0);
      headGroup.add(antenna);
      const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 16), glowVisor);
      antennaTip.position.set(0, 0.54, 0);
      headGroup.add(antennaTip);
      bodyPivot.add(headGroup);

      // Articulated Arms
      const makeArm = (side: -1 | 1) => {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.56, 0.42, 0);
        const joint = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 16), accent);
        shoulder.add(joint);
        const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.36, 8, 12), metalDark);
        upper.position.y = -0.26;
        shoulder.add(upper);
        const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.32, 8, 12), metalLight);
        fore.position.y = -0.66;
        shoulder.add(fore);
        bodyPivot.add(shoulder);
        return shoulder;
      };
      const leftArm = makeArm(-1);
      const rightArm = makeArm(1);

      // Articulated Legs
      const makeLeg = (side: -1 | 1) => {
        const hip = new THREE.Group();
        hip.position.set(side * 0.22, -0.58, 0);
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.58, 8, 12), metalDark);
        leg.position.y = -0.36;
        hip.add(leg);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.38), accent);
        foot.position.set(0, -0.74, 0.08);
        hip.add(foot);
        bodyPivot.add(hip);
        return hip;
      };
      const leftLeg = makeLeg(-1);
      const rightLeg = makeLeg(1);

      animate = (t, action) => {
        bodyPivot.position.y = Math.sin(t * 3.0) * 0.06;
        headGroup.rotation.y = Math.sin(t * 1.6) * 0.22;
        if (action === 'wave') {
          rightArm.rotation.z = 2.4 + Math.sin(t * 7.0) * 0.25;
          rightArm.rotation.x = 0.25;
          leftArm.rotation.z = -0.18;
          leftLeg.rotation.x = 0;
          rightLeg.rotation.x = 0;
        } else if (action === 'walk') {
          const s = Math.sin(t * 5.2);
          leftLeg.rotation.x = s * 0.55;
          rightLeg.rotation.x = -s * 0.55;
          leftArm.rotation.x = -s * 0.5;
          rightArm.rotation.x = s * 0.5;
          rightArm.rotation.z = 0.12;
          leftArm.rotation.z = -0.12;
        } else if (action === 'celebrate') {
          bodyPivot.position.y = Math.abs(Math.sin(t * 6.0)) * 0.25;
          leftArm.rotation.z = -2.6 - Math.sin(t * 8) * 0.2;
          rightArm.rotation.z = 2.6 + Math.sin(t * 8) * 0.2;
          leftLeg.rotation.x = 0;
          rightLeg.rotation.x = 0;
        } else {
          leftArm.rotation.z = -0.22 + Math.sin(t * 2.2) * 0.06;
          rightArm.rotation.z = 0.22 - Math.sin(t * 2.2) * 0.06;
          leftArm.rotation.x = 0;
          rightArm.rotation.x = 0;
          leftLeg.rotation.x = 0;
          rightLeg.rotation.x = 0;
        }
      };
    } else if (kind === 'laptop') {
      const accent = makeAccentMat(0.25, 0.75, 0.25);
      // Base deck
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.09, 1.42), metalLight);
      base.position.y = -0.45;
      group.add(base);

      // Keyboard recess + trackpad
      const kb = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.02, 0.68), matteDark);
      kb.position.set(0, -0.395, -0.18);
      group.add(kb);
      const trackpad = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.015, 0.38), metalDark);
      trackpad.position.set(0, -0.398, 0.42);
      group.add(trackpad);

      // Hinged lid
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, -0.42, -0.7);
      const lidBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.32, 0.06), metalLight);
      lidBody.position.set(0, 0.66, 0);
      lidPivot.add(lidBody);

      const screenTex = this.createScreenTexture('STUDIO PRO 3D', '#58C4DD');
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.94, 1.18),
        new THREE.MeshBasicMaterial({ map: screenTex })
      );
      screen.position.set(0, 0.66, 0.036);
      lidPivot.add(screen);

      const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.03, 0.02), accent);
      glowStrip.position.set(0, 0.04, 0.035);
      lidPivot.add(glowStrip);
      group.add(lidPivot);

      animate = (t, _act, progress) => {
        const openAngle = -0.25 + (1 - Math.min(1, progress)) * 1.4;
        lidPivot.rotation.x = openAngle + Math.sin(t * 1.4) * 0.04;
      };
    } else if (kind === 'smartphone') {
      const accent = makeAccentMat(0.18, 0.88, 0.22);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.08, 0.14), metalLight);
      group.add(frame);

      const screenTex = this.createScreenTexture('LIVE 60FPS', '#5CD0B3');
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 1.94),
        new THREE.MeshBasicMaterial({ map: screenTex })
      );
      screen.position.z = 0.074;
      group.add(screen);

      // Rear camera island + 3 lenses
      const bump = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.06), metalDark);
      bump.position.set(-0.22, 0.64, -0.09);
      group.add(bump);

      [
        [-0.31, 0.74],
        [-0.31, 0.54],
        [-0.13, 0.64],
      ].forEach(([lx, ly]) => {
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 18), accent);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(lx, ly, -0.12);
        group.add(lens);
      });

      animate = (t) => {
        group.position.y = Math.sin(t * 2.2) * 0.08;
      };
    } else if (kind === 'server') {
      const accent = makeAccentMat(0.2, 0.7, 0.65);
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.38, 2.18, 1.1), metalDark);
      group.add(chassis);

      const ledMeshes: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const y = 0.68 - i * 0.45;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.34, 0.08), matteDark);
        blade.position.set(0, y, 0.55);
        group.add(blade);

        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.04), accent);
        bar.position.set(0.14, y, 0.6);
        group.add(bar);

        const led = new THREE.Mesh(
          new THREE.SphereGeometry(0.045, 12, 12),
          new THREE.MeshStandardMaterial({
            color: 0x34d399,
            emissive: 0x34d399,
            emissiveIntensity: 1.5,
          })
        );
        led.position.set(-0.44, y, 0.6);
        group.add(led);
        ledMeshes.push(led);
      }

      // Vertical neon fiber-optic trims
      for (const sx of [-0.67, 0.67]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.1, 0.04), accent);
        trim.position.set(sx, 0, 0.56);
        group.add(trim);
      }

      animate = (t) => {
        ledMeshes.forEach((led, idx) => {
          const mat = led.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = 0.4 + 1.4 * (0.5 + 0.5 * Math.sin(t * 6 + idx * 1.4));
        });
      };
    } else if (kind === 'rocket') {
      const accent = makeAccentMat(0.24, 0.72, 0.35);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 1.38, 28), metalLight);
      body.position.y = 0.05;
      group.add(body);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.66, 28), accent);
      nose.position.y = 1.07;
      group.add(nose);

      // Porthole window
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 12, 24), metalDark);
      ring.position.set(0, 0.25, 0.35);
      group.add(ring);
      const glass = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 16), accent);
      glass.position.set(0, 0.25, 0.33);
      group.add(glass);

      // 4 Aerodynamic swept fins
      for (let i = 0; i < 4; i++) {
        const finPivot = new THREE.Group();
        finPivot.rotation.y = (i * Math.PI) / 2;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.58, 0.42), accent);
        fin.position.set(0, -0.45, 0.44);
        fin.rotation.x = 0.25;
        finPivot.add(fin);
        group.add(finPivot);
      }

      // Engine bell + flickering plasma flame
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.28, 24), metalDark);
      nozzle.position.y = -0.76;
      group.add(nozzle);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.72, 18),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xf97316,
          emissiveIntensity: 1.8,
          transparent: true,
          opacity: 0.9,
        })
      );
      flame.rotation.x = Math.PI;
      flame.position.y = -1.2;
      group.add(flame);

      animate = (t) => {
        group.position.y = Math.sin(t * 3.5) * 0.1;
        flame.scale.set(1, 0.82 + 0.36 * Math.abs(Math.sin(t * 22)), 1);
      };
    } else if (kind === 'dna') {
      const accent = makeAccentMat(0.22, 0.6, 0.45);
      const accent2 = new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0xa78bfa,
        emissiveIntensity: 0.4,
        roughness: 0.25,
        metalness: 0.65,
      });
      const helixGroup = new THREE.Group();
      const pairs = 12;
      for (let i = 0; i < pairs; i++) {
        const frac = i / (pairs - 1);
        const y = -1.15 + frac * 2.3;
        const ang = frac * Math.PI * 2.6;
        const r = 0.56;
        const x1 = Math.cos(ang) * r;
        const z1 = Math.sin(ang) * r;

        const n1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), accent);
        n1.position.set(x1, y, z1);
        helixGroup.add(n1);

        const n2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), accent2);
        n2.position.set(-x1, y, -z1);
        helixGroup.add(n2);

        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, r * 2, 10), metalLight);
        rung.position.set(0, y, 0);
        rung.rotation.z = Math.PI / 2;
        rung.rotation.y = -ang;
        helixGroup.add(rung);
      }
      group.add(helixGroup);
      animate = (t) => {
        helixGroup.rotation.y = t * 0.85;
      };
    } else {
      // chart3d: Pedestal + 4 rising metallic glowing 3D columns
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 1.35), metalDark);
      base.position.y = -0.95;
      group.add(base);

      const targetHeights = [0.65, 1.15, 1.55, 2.05];
      const barColors = [0x38bdf8, 0x34d399, 0xa78bfa, 0xfbbf24];
      const bars: { mesh: THREE.Mesh; targetH: number }[] = [];

      targetHeights.forEach((h, idx) => {
        const mat = new THREE.MeshStandardMaterial({
          color: barColors[idx],
          emissive: barColors[idx],
          emissiveIntensity: 0.32,
          roughness: 0.22,
          metalness: 0.55,
        });
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1, 0.38), mat);
        mesh.position.set(-0.78 + idx * 0.52, -0.88, 0);
        group.add(mesh);
        bars.push({ mesh, targetH: h });
      });

      animate = (t, _act, progress) => {
        bars.forEach((b, idx) => {
          const localP = Math.max(0.05, Math.min(1, (progress - idx * 0.12) / 0.6));
          const h = b.targetH * localP + Math.sin(t * 2.5 + idx) * 0.04;
          b.mesh.scale.y = h;
          b.mesh.position.y = -0.88 + h / 2;
        });
      };
    }

    const bundle: BuiltinModelBundle = { group, accentMats, animate };
    this.builtins.set(kind, bundle);
    return bundle;
  }

  /**
   * Load and cache a user-uploaded .glb / .gltf 3D model file.
   */
  public async registerCustomModelFile(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
      (resolve, reject) => {
        this.gltfLoader.parse(buffer, '', resolve, reject);
      }
    );

    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(0.001, size.x, size.y, size.z);
    const scale = 2.15 / maxDim;

    const wrapper = new THREE.Group();
    model.position.sub(center);
    wrapper.add(model);
    wrapper.scale.setScalar(scale);

    let mixer: THREE.AnimationMixer | undefined;
    if (gltf.animations && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(model);
      gltf.animations.forEach((clip) => {
        mixer!.clipAction(clip).play();
      });
    }

    const key = file.name;
    this.customModels.set(key, {
      name: key,
      root: wrapper,
      mixer,
      clips: gltf.animations ?? [],
    });
    return key;
  }

  public getCustomModelNames(): string[] {
    return Array.from(this.customModels.keys());
  }

  public renderToCanvas(req: Render3DModelRequest): HTMLCanvasElement | null {
    if (!this.ensureInit(req.pixelSize) || !this.renderer) return null;

    this.rootContainer.clear();

    const custom = this.customModels.get(req.modelId);
    if (custom) {
      this.rootContainer.add(custom.root);
      if (custom.mixer && custom.clips.length > 0) {
        const clipDur = Math.max(0.1, custom.clips[0].duration);
        custom.mixer.setTime(req.timeSec % clipDur);
      }
      this.rootContainer.rotation.set(req.cameraTilt, req.timeSec * req.orbitSpeed, 0);
    } else {
      const validKinds: Builtin3DModelKind[] = [
        'globe',
        'robot',
        'laptop',
        'smartphone',
        'server',
        'rocket',
        'dna',
        'chart3d',
      ];
      const kind = validKinds.includes(req.modelId as Builtin3DModelKind)
        ? (req.modelId as Builtin3DModelKind)
        : 'globe';
      const bundle = this.buildBuiltin(kind);

      this._color.set(req.colorHex || '#58C4DD');
      for (const m of bundle.accentMats) {
        m.color.copy(this._color);
        m.emissive.copy(this._color);
      }

      bundle.animate(req.timeSec, req.action, req.progress);
      this.rootContainer.add(bundle.group);
      this.rootContainer.rotation.set(
        req.cameraTilt,
        req.action === 'wave' || req.action === 'present'
          ? Math.sin(req.timeSec * 0.7) * 0.35
          : req.timeSec * req.orbitSpeed,
        0
      );
    }

    const pop = Math.max(0.01, Math.min(1, req.progress));
    this.rootContainer.scale.setScalar(pop);

    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }
}

export const threeModelEngine = new ThreeModelStageEngine();

export const BUILTIN_3D_MODELS: { id: Builtin3DModelKind; label: string; desc: string }[] = [
  { id: 'globe', label: '3D Cyber Globe', desc: 'Spinning Earth with orbital rings & satellites' },
  { id: 'robot', label: '3D Robot Character', desc: 'Articulated humanoid with wave/walk/celebrate' },
  { id: 'laptop', label: '3D Studio Laptop', desc: 'Metallic laptop with animated dashboard screen' },
  { id: 'smartphone', label: '3D Titanium Phone', desc: 'Rotating smartphone with live screen & lenses' },
  { id: 'server', label: '3D Server Tower', desc: 'Data center rack with pulsing status LEDs' },
  { id: 'rocket', label: '3D Space Rocket', desc: 'Aerospace fuselage with flickering plasma plume' },
  { id: 'dna', label: '3D DNA Helix', desc: 'Spinning molecular double-helix strand' },
  { id: 'chart3d', label: '3D Bar Chart', desc: 'Lit metallic rising 3D data pillars' },
];
