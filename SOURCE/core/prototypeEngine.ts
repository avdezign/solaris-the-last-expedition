import * as THREE from 'three';
import { SOLAR_SYSTEM_CATALOG, CelestialBodyData } from '../solar-system/catalog';
import {
  createEarthTextures,
  createMoonTextures,
  createBandedPlanetTexture,
  createRockyPlanetTexture,
  createRingTexture,
} from '../planets/proceduralTextures';
import { createSunMaterial, createAtmosphereMaterial } from '../planets/shaders';
import { createHeliosSpacecraft, createCockpitInterior, ShipModelHandle } from '../spacecraft/shipBuilder';
import { createLunarSurfaceScene, LunarSurfaceHandle } from '../planets/lunarSurface';

export type PrototypeViewId =
  | 'main-menu'
  | 'cockpit'
  | 'solar-map'
  | 'earth-orbit'
  | 'moon-orbit'
  | 'lunar-surface'
  | 'astronaut'
  | 'exploration-hud';

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

interface MapBodyNode {
  data: CelestialBodyData;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  angle: number;
}

export class PrototypeEngine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  private clock = new THREE.Clock();

  private currentView: PrototypeViewId = 'main-menu';
  private evaFirstPerson = false;
  private throttle = 0.42;

  // Scene groups (only active scene group is visible for peak performance)
  private orbitalGroup = new THREE.Group();
  private solarMapGroup = new THREE.Group();
  private lunarGroup = new THREE.Group();
  private cockpitGroup: THREE.Group;

  // Dynamic handles
  private starfield!: THREE.Points;
  private orbitalEarth!: THREE.Group;
  private orbitalEarthClouds!: THREE.Mesh;
  private orbitalMoon!: THREE.Group;
  private orbitalStation!: THREE.Group;
  private heroShip!: ShipModelHandle;
  private sunOrbitalGlow!: THREE.Mesh;
  private sunMaterial!: THREE.ShaderMaterial;

  // Solar System Map handles
  private mapBodies = new Map<string, MapBodyNode>();
  private mapPickables: THREE.Object3D[] = [];
  private selectedBodyId = 'earth';
  private navTargetBodyId = 'moon';
  private anomalyRing!: THREE.Mesh;

  // Lunar Surface handle
  private lunarSurface!: LunarSurfaceHandle;

  // Interactive camera orbit state
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private orbitYaw = 0.45;
  private orbitPitch = 0.32;
  private orbitDistance = 12;
  private mouseNormX = 0;
  private mouseNormY = 0;
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };

  // Callbacks & telemetry
  private onBodySelected?: (body: CelestialBodyData) => void;
  private onFpsUpdate?: (fps: number) => void;
  private frameCount = 0;
  private fpsAccum = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03060d);

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.08, 1200);
    this.scene.add(this.camera);

    // Attach 3D cockpit frame to camera (shown only in cockpit view)
    this.cockpitGroup = createCockpitInterior();
    this.cockpitGroup.visible = false;
    this.camera.add(this.cockpitGroup);

    this.buildStarfield();
    this.buildOrbitalScene();
    this.buildSolarSystemMap();
    this.buildLunarScene();

    this.scene.add(this.orbitalGroup);
    this.scene.add(this.solarMapGroup);
    this.scene.add(this.lunarGroup);

    this.bindEvents();
    this.setView('main-menu');
    this.animate();
  }

  public setCallbacks(opts: {
    onBodySelected?: (body: CelestialBodyData) => void;
    onFpsUpdate?: (fps: number) => void;
  }): void {
    this.onBodySelected = opts.onBodySelected;
    this.onFpsUpdate = opts.onFpsUpdate;
  }

  public setQuality(level: QualityLevel): void {
    const ratioMap: Record<QualityLevel, number> = {
      low: 0.75,
      medium: 1.0,
      high: Math.min(window.devicePixelRatio, 1.5),
      ultra: Math.min(window.devicePixelRatio, 2.0),
    };
    this.renderer.setPixelRatio(ratioMap[level]);
    this.renderer.shadowMap.enabled = level !== 'low';
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  public setThrottle(val: number): void {
    this.throttle = THREE.MathUtils.clamp(val, 0, 1);
  }

  public getThrottle(): number {
    return this.throttle;
  }

  public toggleEvaPerspective(): boolean {
    this.evaFirstPerson = !this.evaFirstPerson;
    return this.evaFirstPerson;
  }

  public isEvaFirstPerson(): boolean {
    return this.evaFirstPerson;
  }

  public triggerLunarScan(): void {
    this.lunarSurface.triggerScan();
  }

  public selectMapBody(id: string): void {
    if (this.mapBodies.has(id)) {
      this.selectedBodyId = id;
      const body = this.mapBodies.get(id)!.data;
      this.orbitDistance = Math.max(8, body.mapRadius * 5.2 + 8);
      this.onBodySelected?.(body);
    }
  }

  public setNavigationTarget(id: string): void {
    this.navTargetBodyId = id;
  }

  public getNavigationTarget(): string {
    return this.navTargetBodyId;
  }

  public getCurrentView(): PrototypeViewId {
    return this.currentView;
  }

  public setView(view: PrototypeViewId): void {
    this.currentView = view;

    const showOrbital = view === 'main-menu' || view === 'cockpit' || view === 'earth-orbit' || view === 'moon-orbit';
    const showMap = view === 'solar-map';
    const showLunar = view === 'lunar-surface' || view === 'astronaut' || view === 'exploration-hud';

    this.orbitalGroup.visible = showOrbital;
    this.solarMapGroup.visible = showMap;
    this.lunarGroup.visible = showLunar;
    this.cockpitGroup.visible = view === 'cockpit';
    this.heroShip.group.visible = view === 'main-menu' || view === 'earth-orbit';

    // Set tailored camera defaults per view
    switch (view) {
      case 'main-menu':
        this.orbitYaw = 0.25;
        this.orbitPitch = 0.12;
        this.orbitDistance = 16;
        break;
      case 'cockpit':
        this.orbitYaw = 0;
        this.orbitPitch = 0;
        break;
      case 'solar-map':
        this.orbitYaw = 0.65;
        this.orbitPitch = 0.52;
        this.orbitDistance = 115;
        this.selectedBodyId = 'sun';
        break;
      case 'earth-orbit':
        this.orbitYaw = 0.55;
        this.orbitPitch = 0.18;
        this.orbitDistance = 24;
        break;
      case 'moon-orbit':
        this.orbitYaw = -0.75;
        this.orbitPitch = 0.16;
        this.orbitDistance = 12.5;
        break;
      case 'lunar-surface':
        this.evaFirstPerson = false;
        this.orbitYaw = -0.18;
        this.orbitPitch = 0.16;
        this.orbitDistance = 17.5;
        break;
      case 'astronaut':
        this.evaFirstPerson = false;
        this.orbitYaw = 0.35;
        this.orbitPitch = 0.15;
        this.orbitDistance = 3.2;
        break;
      case 'exploration-hud':
        this.evaFirstPerson = false;
        this.orbitYaw = 0.18;
        this.orbitPitch = 0.14;
        this.orbitDistance = 5.4;
        break;
    }
  }

  private buildStarfield(): void {
    const count = 3200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 380 + Math.random() * 260;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      const tint = Math.random();
      const c = tint > 0.85 ? new THREE.Color(0x9ecbff) : tint > 0.72 ? new THREE.Color(0xffe1b5) : new THREE.Color(0xffffff);
      const bright = 0.55 + Math.random() * 0.45;
      colors[i * 3] = c.r * bright;
      colors[i * 3 + 1] = c.g * bright;
      colors[i * 3 + 2] = c.b * bright;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.35,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      sizeAttenuation: true,
    });
    this.starfield = new THREE.Points(geo, mat);
    this.scene.add(this.starfield);
  }

  private buildOrbitalScene(): void {
    // High-contrast Sunlight + subtle ambient bounce
    const sunDir = new THREE.Vector3(1.0, 0.32, 0.55).normalize();
    const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.75);
    sunLight.position.copy(sunDir).multiplyScalar(180);
    this.orbitalGroup.add(sunLight);

    const fillLight = new THREE.AmbientLight(0x1b2d48, 0.42);
    this.orbitalGroup.add(fillLight);

    // Distant radiant Sun disc
    this.sunMaterial = createSunMaterial();
    this.sunOrbitalGlow = new THREE.Mesh(new THREE.SphereGeometry(7.5, 24, 24), this.sunMaterial);
    this.sunOrbitalGlow.position.copy(sunDir).multiplyScalar(210);
    this.orbitalGroup.add(this.sunOrbitalGlow);

    // Detailed Earth
    const earthTex = createEarthTextures();
    this.orbitalEarth = new THREE.Group();
    this.orbitalEarth.position.set(0, 0, 0);

    const earthSurface = new THREE.Mesh(
      new THREE.SphereGeometry(9.5, 64, 64),
      new THREE.MeshPhongMaterial({
        map: earthTex.map,
        specularMap: earthTex.specular,
        specular: new THREE.Color(0x4f84b8),
        shininess: 22,
      })
    );
    earthSurface.rotation.y = 2.35;
    this.orbitalEarth.add(earthSurface);

    this.orbitalEarthClouds = new THREE.Mesh(
      new THREE.SphereGeometry(9.64, 48, 48),
      new THREE.MeshLambertMaterial({
        map: earthTex.clouds,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      })
    );
    this.orbitalEarth.add(this.orbitalEarthClouds);

    const earthAtmo = new THREE.Mesh(
      new THREE.SphereGeometry(9.98, 48, 48),
      createAtmosphereMaterial(0x5cc8ff, 1.25, 3.0)
    );
    this.orbitalEarth.add(earthAtmo);

    // Orbital debris ring around Earth (part of Year 2347 blackout storytelling)
    const debrisGeo = new THREE.OctahedronGeometry(0.08, 0);
    const debrisMat = new THREE.MeshStandardMaterial({ color: 0x9aa6b5, metalness: 0.7, roughness: 0.4 });
    const debrisCount = 120;
    const debris = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < debrisCount; i++) {
      const a = (i / debrisCount) * Math.PI * 2;
      const rad = 11.4 + (i % 7) * 0.28;
      dummy.position.set(Math.cos(a) * rad, ((i % 5) - 2) * 0.35, Math.sin(a) * rad);
      dummy.rotation.set(i, i * 0.7, 0);
      dummy.scale.setScalar(0.6 + (i % 4) * 0.35);
      dummy.updateMatrix();
      debris.setMatrixAt(i, dummy.matrix);
    }
    this.orbitalEarth.add(debris);
    this.orbitalGroup.add(this.orbitalEarth);

    // Silent ISS-VII Orbital Relay Station near Earth
    this.orbitalStation = new THREE.Group();
    this.orbitalStation.position.set(12.2, 2.1, 4.5);
    const stHull = new THREE.MeshStandardMaterial({ color: 0xcfd7e3, metalness: 0.6, roughness: 0.35 });
    const stSolar = new THREE.MeshStandardMaterial({ color: 0x1a3b6e, metalness: 0.8, roughness: 0.2 });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.2, 12), stHull);
    core.rotation.z = Math.PI / 2;
    this.orbitalStation.add(core);
    const habRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.09, 10, 24), stHull);
    this.orbitalStation.add(habRing);
    for (const s of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.42), stSolar);
      panel.position.set(s * 1.15, 0, 0);
      this.orbitalStation.add(panel);
    }
    const redBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff4d6d }));
    redBeacon.position.set(0, 0.76, 0);
    this.orbitalStation.add(redBeacon);
    this.orbitalGroup.add(this.orbitalStation);

    // Detailed Moon in Earth-Moon space
    const moonTex = createMoonTextures();
    this.orbitalMoon = new THREE.Group();
    this.orbitalMoon.position.set(36, 4.5, -28);

    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 56, 56),
      new THREE.MeshStandardMaterial({
        map: moonTex.map,
        bumpMap: moonTex.bump,
        bumpScale: 0.14,
        roughness: 0.92,
        metalness: 0.04,
      })
    );
    this.orbitalMoon.add(moonMesh);

    // Orbital approach trajectory ring around the Moon
    const orbitArc = new THREE.Mesh(
      new THREE.TorusGeometry(5.35, 0.025, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x5ce1ff, transparent: true, opacity: 0.45 })
    );
    orbitArc.rotation.x = Math.PI * 0.46;
    orbitArc.rotation.y = 0.25;
    this.orbitalMoon.add(orbitArc);

    // Surface LZ-01 Shackleton Beacon glow
    const lzMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffb347 })
    );
    lzMarker.position.set(-2.9, 1.85, 2.45);
    this.orbitalMoon.add(lzMarker);

    this.orbitalGroup.add(this.orbitalMoon);

    // Hero Exploration Spacecraft (ISV Helios-IV)
    this.heroShip = createHeliosSpacecraft(false);
    this.heroShip.group.position.set(9.8, 1.4, 9.6);
    this.heroShip.group.rotation.set(0.08, 0.55, -0.14);
    this.heroShip.group.scale.setScalar(0.55);
    this.orbitalGroup.add(this.heroShip.group);
  }

  private buildSolarSystemMap(): void {
    // Central sunlight for the 3D Solar System Orrery
    const mapSunLight = new THREE.PointLight(0xfff1d6, 3.2, 420, 0.45);
    this.solarMapGroup.add(mapSunLight);
    this.solarMapGroup.add(new THREE.AmbientLight(0x3a5275, 0.72));

    const earthTex = createEarthTextures();
    const moonTex = createMoonTextures();

    // First pass: create bodies
    for (const body of SOLAR_SYSTEM_CATALOG) {
      const pivot = new THREE.Group();
      let mat: THREE.Material;

      if (body.id === 'sun') {
        mat = this.sunMaterial;
      } else if (body.id === 'earth') {
        mat = new THREE.MeshPhongMaterial({ map: earthTex.map, specularMap: earthTex.specular, shininess: 20 });
      } else if (body.id === 'moon') {
        mat = new THREE.MeshStandardMaterial({ map: moonTex.map, roughness: 0.9 });
      } else if (body.id === 'jupiter') {
        mat = new THREE.MeshStandardMaterial({
          map: createBandedPlanetTexture(['#d8b48e', '#b57b52', '#e4cfb3', '#9d6844', '#cfa074'], 101, true),
          roughness: 0.75,
        });
      } else if (body.id === 'saturn') {
        mat = new THREE.MeshStandardMaterial({
          map: createBandedPlanetTexture(['#e8d7ad', '#cfb887', '#f0e2be', '#bfa777'], 202, false),
          roughness: 0.75,
        });
      } else if (body.id === 'uranus') {
        mat = new THREE.MeshStandardMaterial({
          map: createBandedPlanetTexture(['#92dbe8', '#7ac7d8', '#a3e4ef'], 303, false),
          roughness: 0.65,
        });
      } else if (body.id === 'neptune') {
        mat = new THREE.MeshStandardMaterial({
          map: createBandedPlanetTexture(['#3760d1', '#2748b0', '#4c78e8'], 404, false),
          roughness: 0.65,
        });
      } else if (body.id === 'mars') {
        mat = new THREE.MeshStandardMaterial({
          map: createRockyPlanetTexture('#b85535', '#7d311c', 505, true),
          roughness: 0.9,
        });
      } else if (body.id === 'venus') {
        mat = new THREE.MeshStandardMaterial({
          map: createRockyPlanetTexture('#e0b772', '#c48d43', 606, false),
          roughness: 0.65,
        });
      } else {
        const col = new THREE.Color(body.color);
        const darker = col.clone().multiplyScalar(0.65);
        mat = new THREE.MeshStandardMaterial({
          map: createRockyPlanetTexture(`#${col.getHexString()}`, `#${darker.getHexString()}`, body.name.length * 97),
          roughness: 0.88,
        });
      }

      const mesh = new THREE.Mesh(new THREE.SphereGeometry(body.mapRadius, 32, 32), mat);
      mesh.rotation.z = THREE.MathUtils.degToRad(body.axialTilt);
      mesh.userData = { bodyId: body.id };
      pivot.add(mesh);
      this.mapPickables.push(mesh);

      // Atmosphere glow
      if (body.atmosphereColor) {
        const atmo = new THREE.Mesh(
          new THREE.SphereGeometry(body.mapRadius * 1.08, 24, 24),
          createAtmosphereMaterial(body.atmosphereColor, 0.9, 2.8)
        );
        pivot.add(atmo);
      }

      // Rings (Saturn, Uranus)
      if (body.rings) {
        const ringGeo = new THREE.RingGeometry(body.rings.inner, body.rings.outer, 72);
        const ringMat = new THREE.MeshBasicMaterial({
          map: createRingTexture(body.rings.color),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: body.rings.opacity,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.rotation.y = THREE.MathUtils.degToRad(body.axialTilt);
        pivot.add(ring);
      }

      // Orbit path ring
      if (body.mapOrbitRadius > 0) {
        const orbitLineGeo = new THREE.RingGeometry(body.mapOrbitRadius - 0.08, body.mapOrbitRadius + 0.08, 128);
        const orbitLineMat = new THREE.MeshBasicMaterial({
          color: body.category === 'moon' ? 0x3b6e8c : 0x2a5275,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: body.category === 'moon' ? 0.35 : 0.42,
          depthWrite: false,
        });
        const orbitRing = new THREE.Mesh(orbitLineGeo, orbitLineMat);
        orbitRing.rotation.x = Math.PI / 2;

        if (body.parentId && this.mapBodies.has(body.parentId)) {
          this.mapBodies.get(body.parentId)!.pivot.add(orbitRing);
        } else {
          this.solarMapGroup.add(orbitRing);
        }
      }

      if (body.parentId && this.mapBodies.has(body.parentId)) {
        this.mapBodies.get(body.parentId)!.pivot.add(pivot);
      } else {
        this.solarMapGroup.add(pivot);
      }

      this.mapBodies.set(body.id, { data: body, pivot, mesh, angle: body.initialAngle });
    }

    // Main Asteroid Belt (between Mars and Jupiter)
    const astGeo = new THREE.DodecahedronGeometry(0.16, 0);
    const astMat = new THREE.MeshStandardMaterial({ color: 0x7a7672, roughness: 0.95 });
    const astCount = 900;
    const astMesh = new THREE.InstancedMesh(astGeo, astMat, astCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < astCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 41 + Math.random() * 7.5;
      dummy.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 1.8, Math.sin(a) * r);
      dummy.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      dummy.scale.setScalar(0.5 + Math.random() * 1.4);
      dummy.updateMatrix();
      astMesh.setMatrixAt(i, dummy.matrix);
    }
    this.solarMapGroup.add(astMesh);

    // Kuiper Belt (beyond Neptune)
    const kbCount = 700;
    const kbMesh = new THREE.InstancedMesh(astGeo, new THREE.MeshStandardMaterial({ color: 0x7e96ad, roughness: 0.85 }), kbCount);
    for (let i = 0; i < kbCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 119 + Math.random() * 20;
      dummy.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 5.0, Math.sin(a) * r);
      dummy.scale.setScalar(0.7 + Math.random() * 1.6);
      dummy.updateMatrix();
      kbMesh.setMatrixAt(i, dummy.matrix);
    }
    this.solarMapGroup.add(kbMesh);

    // Mysterious Beyond-Neptune Signal Marker (pulsing violet rings)
    this.anomalyRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 2.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xb388ff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.anomalyRing.rotation.x = Math.PI / 2;
    this.anomalyRing.position.set(104, 4, -92);
    this.solarMapGroup.add(this.anomalyRing);
  }

  private buildLunarScene(): void {
    // Stark high-contrast lunar solar lighting (no atmospheric scattering on airless Moon)
    const lunarSun = new THREE.DirectionalLight(0xfff9ee, 3.1);
    lunarSun.position.set(42, 34, 28);
    lunarSun.castShadow = true;
    lunarSun.shadow.mapSize.set(2048, 2048);
    lunarSun.shadow.camera.near = 5;
    lunarSun.shadow.camera.far = 140;
    lunarSun.shadow.camera.left = -36;
    lunarSun.shadow.camera.right = 36;
    lunarSun.shadow.camera.top = 36;
    lunarSun.shadow.camera.bottom = -36;
    this.lunarGroup.add(lunarSun);

    // Faint blue Earthshine fill
    const earthshine = new THREE.HemisphereLight(0x4c78a8, 0x16181e, 0.36);
    this.lunarGroup.add(earthshine);

    this.lunarSurface = createLunarSurfaceScene();
    this.lunarGroup.add(this.lunarSurface.group);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointerup', (e) => {
      if (this.isDragging && this.currentView === 'solar-map') {
        const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
        if (dist < 6) {
          this.pickSolarMapBody(e.clientX, e.clientY);
        }
      }
      this.isDragging = false;
    });

    window.addEventListener('pointermove', (e) => {
      this.mouseNormX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNormY = (e.clientY / window.innerHeight) * 2 - 1;

      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.orbitYaw -= dx * 0.0055;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.0055, -1.2, 1.35);
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.09 : 0.92;
        const minDist = this.currentView === 'astronaut' ? 2.0 : this.currentView === 'solar-map' ? 14 : 6;
        const maxDist = this.currentView === 'solar-map' ? 240 : 65;
        this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance * factor, minDist, maxDist);
      },
      { passive: false }
    );
  }

  private pickSolarMapBody(clientX: number, clientY: number): void {
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.mapPickables, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData?.bodyId as string | undefined;
      if (id) {
        this.selectMapBody(id);
      }
    }
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // FPS tracking
    this.frameCount++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      const fps = Math.round(this.frameCount / this.fpsAccum);
      this.onFpsUpdate?.(fps);
      this.frameCount = 0;
      this.fpsAccum = 0;
    }

    // Animate solar shader
    this.sunMaterial.uniforms.uTime.value = elapsed;

    // Update active scene
    if (this.orbitalGroup.visible) {
      this.orbitalEarth.rotation.y += dt * 0.018;
      this.orbitalEarthClouds.rotation.y += dt * 0.026;
      this.orbitalMoon.rotation.y += dt * 0.012;
      this.orbitalStation.rotation.z += dt * 0.14;
      this.heroShip.update(elapsed, this.currentView === 'main-menu' ? 0.45 : this.throttle);
      this.heroShip.group.position.y = 1.4 + Math.sin(elapsed * 0.9) * 0.14;
    }

    if (this.solarMapGroup.visible) {
      for (const node of this.mapBodies.values()) {
        if (node.data.mapOrbitRadius > 0) {
          node.angle += dt * node.data.orbitSpeed * 0.45;
          node.pivot.position.set(
            Math.cos(node.angle) * node.data.mapOrbitRadius,
            0,
            Math.sin(node.angle) * node.data.mapOrbitRadius
          );
        }
        node.mesh.rotation.y += dt * 0.25;
      }
      const pulse = 1 + Math.sin(elapsed * 3.5) * 0.45;
      this.anomalyRing.scale.setScalar(pulse);
    }

    if (this.lunarGroup.visible) {
      this.lunarSurface.update(elapsed, dt);
    }

    this.updateCamera(elapsed);
    this.renderer.render(this.scene, this.camera);
  };

  private updateCamera(elapsed: number): void {
    const target = new THREE.Vector3();

    if (this.currentView === 'main-menu') {
      // Sweeping cinematic orbital frame showing Earth, Helios-IV ship, Moon & Sun
      const drift = Math.sin(elapsed * 0.14) * 0.18;
      this.camera.position.set(16.5 + Math.sin(drift) * 1.5, 4.2 + Math.cos(drift) * 0.5, 16.5);
      target.set(3.2, 0.8, 0.5);
      this.camera.lookAt(target);
      return;
    }

    if (this.currentView === 'cockpit') {
      // Positioned in Earth-Moon transit corridor looking toward Moon + Earth limb
      const swayX = Math.sin(elapsed * 0.7) * 0.04 + this.mouseNormX * 0.12;
      const swayY = Math.cos(elapsed * 0.55) * 0.03 - this.mouseNormY * 0.08;
      this.camera.position.set(18.5 + swayX, 3.2 + swayY, -3.5);
      target.set(34.5 + this.mouseNormX * 4.5, 4.2 - this.mouseNormY * 3.0, -28);
      this.camera.lookAt(target);
      return;
    }

    if (this.currentView === 'solar-map') {
      const node = this.mapBodies.get(this.selectedBodyId);
      if (node) {
        node.pivot.getWorldPosition(target);
      }
      this.setOrbitCameraAround(target);
      return;
    }

    if (this.currentView === 'earth-orbit') {
      target.copy(this.orbitalEarth.position);
      this.setOrbitCameraAround(target);
      return;
    }

    if (this.currentView === 'moon-orbit') {
      target.copy(this.orbitalMoon.position);
      this.setOrbitCameraAround(target);
      return;
    }

    if (this.currentView === 'lunar-surface') {
      target.set(0, 1.4, -2.5);
      this.setOrbitCameraAround(target);
      return;
    }

    if (this.currentView === 'astronaut' || this.currentView === 'exploration-hud') {
      const astroPos = this.lunarSurface.astronaut.group.position;
      this.lunarSurface.astronaut.group.visible = !this.evaFirstPerson;
      if (this.evaFirstPerson) {
        this.camera.position.set(astroPos.x, astroPos.y + 1.68, astroPos.z + 0.18);
        target.set(
          astroPos.x + Math.sin(this.orbitYaw) * 10,
          astroPos.y + 1.68 - Math.sin(this.orbitPitch) * 6,
          astroPos.z - Math.cos(this.orbitYaw) * 10
        );
        this.camera.lookAt(target);
      } else {
        target.set(astroPos.x, astroPos.y + 1.15, astroPos.z);
        this.setOrbitCameraAround(target);
      }
    } else {
      this.lunarSurface.astronaut.group.visible = true;
    }
  }

  private setOrbitCameraAround(target: THREE.Vector3): void {
    const x = target.x + this.orbitDistance * Math.cos(this.orbitPitch) * Math.sin(this.orbitYaw);
    const y = target.y + this.orbitDistance * Math.sin(this.orbitPitch);
    const z = target.z + this.orbitDistance * Math.cos(this.orbitPitch) * Math.cos(this.orbitYaw);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(target);
  }
}
