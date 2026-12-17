import * as THREE from 'three';
import { SOLAR_SYSTEM_CATALOG, CelestialBodyData } from '../solar-system/catalog';
import {
  createEarthTextures,
  createMoonTextures,
  createBandedPlanetTexture,
  createRockyPlanetTexture,
  createRingTexture,
} from '../planets/proceduralTextures';
import { createSpacecraftHullTextures, createSolarPanelTexture } from '../planets/detailTextures';
import { createSunMaterial, createAtmosphereMaterial } from '../planets/shaders';
import { createHeliosSpacecraft, createCockpitInterior, ShipModelHandle, isDesktopApp } from '../spacecraft/shipBuilder';
import {
  createPlanetarySurface,
  PLANET_BIOMES,
  PlanetarySurfaceHandle,
  PlacedBaseRecord,
  ResourceNode,
} from '../planets/planetarySurface';
import { BASE_MODULES, CRAFTING_RECIPES, SHIP_CLASSES, ShipClassSpec } from '../resources/craftingAndShips';
import { AudioEngine } from '../audio/audioEngine';
import { GameMode, SaveManager, SaveSlotData } from '../save/saveManager';

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

export interface TelemetrySnapshot {
  mode: GameMode;
  fps: number;
  currentSectorBodyId: string;
  // Ship telemetry
  shipSpeedKms: number;
  shipThrottle: number;
  shipBoost: boolean;
  shipFuel: number;
  shipHull: number;
  shipThirdPerson: boolean;
  activeShipName: string;
  navTargetName: string;
  distToTargetKm: number;
  canLand: boolean;
  landableTargetName: string;
  locationLabel: string;
  // EVA telemetry
  evaFirstPerson: boolean;
  suitOxygen: number;
  suitEnergy: number;
  suitIntegrity: number;
  temperatureLabel: string;
  radiationLabel: string;
  hazardWarning: string | null;
  nearbyPrompt: string | null;
  scanNodes: Array<{ name: string; dist: number; category: string }>;
  // Progression
  inventory: Record<string, number>;
  discoveries: string[];
  completedMissions: string[];
  unlockedUpgrades: string[];
  unlockedShips: string[];
  activeShipId: string;
  visitedPlanets: string[];
  baseCountOnPlanet: number;
}

interface MapBodyNode {
  data: CelestialBodyData;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  angle: number;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  private clock = new THREE.Clock();

  public audio = new AudioEngine();
  public saves = new SaveManager();

  private mode: GameMode = 'main-menu';
  private returnModeFromMap: 'space-flight' | 'lunar-eva' = 'space-flight';

  // Scene groups
  private spaceGroup = new THREE.Group();
  private solarMapGroup = new THREE.Group();
  private surfaceContainer = new THREE.Group();
  private cockpitGroup: THREE.Group;

  // Space bodies & ship
  private earthGroup!: THREE.Group;
  private earthClouds!: THREE.Mesh;
  private moonGroup!: THREE.Group;
  private stationGroup!: THREE.Group;
  private dynamicPlanetGroup = new THREE.Group();
  private dynamicPlanetMesh: THREE.Object3D | null = null;
  private sunMaterial!: THREE.ShaderMaterial;
  private playerShip!: ShipModelHandle;

  private readonly earthPos = new THREE.Vector3(0, 0, 0);
  private readonly moonPos = new THREE.Vector3(82, 8, -108);
  private readonly stationPos = new THREE.Vector3(12.2, 2.1, 4.5);
  private readonly sunPos = new THREE.Vector3(1.0, 0.32, 0.55).normalize().multiplyScalar(260);
  private readonly remotePlanetPos = new THREE.Vector3(0, 0, -42);
  private dynamicPlanetRadius = 9.5;
  private collisionWarnCooldown = 0;
  private currentSectorBodyId = 'earth';

  // Spacecraft flight state
  private shipPos = new THREE.Vector3(16, 2.5, 16);
  private shipQuat = new THREE.Quaternion();
  private shipVel = new THREE.Vector3();
  private shipThrottle = 0;
  private shipBoost = false;
  private shipFuel = 100;
  private shipHull = 100;
  private shipThirdPerson = false;
  private navTargetId = 'moon';

  // Planetary Surface EVA state (dynamically swapped per planet!)
  private activeSurface!: PlanetarySurfaceHandle;
  private evaPos = new THREE.Vector3(-2.0, 0, -1.6);
  private evaVelY = 0;
  private evaOnGround = true;
  private evaYaw = 0.2;
  private evaPitch = 0.14;
  private evaFirstPerson = false;
  private suitOxygen = 100;
  private suitEnergy = 100;
  private suitIntegrity = 100;
  private extractorTimer = 0;

  // Progression, Inventory, Upgrades, Fleet & Bases
  private inventory: Record<string, number> = {};
  private collectedNodeIds = new Set<string>();
  private discoveries: string[] = [];
  private completedMissions: string[] = [];
  private unlockedUpgrades = new Set<string>();
  private unlockedShips = new Set<string>(['explorer']);
  private activeShipId = 'explorer';
  private placedBases: PlacedBaseRecord[] = [];
  private visitedPlanets = new Set<string>(['earth']);

  // Solar Map state
  private mapBodies = new Map<string, MapBodyNode>();
  private mapPickables: THREE.Object3D[] = [];
  private selectedMapBodyId = 'moon';
  private anomalyRing!: THREE.Mesh;
  private mapYaw = 0.65;
  private mapPitch = 0.52;
  private mapDist = 115;

  // Input state
  private keys = new Set<string>();
  private isDragging = false;
  private lastX = 0;
  private lastY = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();

  // Callbacks & FPS
  private onTelemetry?: (t: TelemetrySnapshot) => void;
  private onToast?: (msg: string, tone?: 'cyan' | 'amber' | 'violet' | 'emerald') => void;
  private onMapBodySelected?: (body: CelestialBodyData) => void;
  private onModeChanged?: (mode: GameMode) => void;
  private frameCount = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private telemetryAccum = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isDesktopApp() ? 2 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03060d);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.08, 1400);
    this.scene.add(this.camera);

    this.cockpitGroup = createCockpitInterior();
    this.cockpitGroup.visible = false;
    this.camera.add(this.cockpitGroup);

    this.buildStarfield();
    this.buildSpaceScene();
    this.buildSolarSystemMap();

    this.scene.add(this.spaceGroup);
    this.scene.add(this.solarMapGroup);
    this.scene.add(this.surfaceContainer);

    this.loadPlanetSurface('moon');
    this.resetNewExpeditionState();
    this.setMode('main-menu');
    this.bindInputs();
    this.animate();
  }

  public setCallbacks(cbs: {
    onTelemetry?: (t: TelemetrySnapshot) => void;
    onToast?: (msg: string, tone?: 'cyan' | 'amber' | 'violet' | 'emerald') => void;
    onMapBodySelected?: (body: CelestialBodyData) => void;
    onModeChanged?: (mode: GameMode) => void;
  }): void {
    this.onTelemetry = cbs.onTelemetry;
    this.onToast = cbs.onToast;
    this.onMapBodySelected = cbs.onMapBodySelected;
    this.onModeChanged = cbs.onModeChanged;
  }

  public setQuality(level: QualityLevel): void {
    const map: Record<QualityLevel, number> = {
      low: 0.75,
      medium: 1.0,
      high: Math.min(window.devicePixelRatio, 1.5),
      ultra: Math.min(window.devicePixelRatio, 2.0),
    };
    this.renderer.setPixelRatio(map[level]);
    this.renderer.shadowMap.enabled = level !== 'low';
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  public startNewExpedition(): void {
    this.audio.init();
    this.audio.playTransitionWhoosh();
    this.resetNewExpeditionState();
    this.setMode('space-flight');
    this.onToast?.('ISV HELIOS-IV ONLINE — EARTH ORBIT. FLY TO THE MOON OR OPEN SOLAR MAP [M].', 'cyan');
  }

  private resetNewExpeditionState(): void {
    this.currentSectorBodyId = 'earth';
    this.configureOrbitalSector('earth');
    this.shipPos.set(16, 2.5, 16);
    this.shipVel.set(0, 0, 0);
    this.shipFuel = 100;
    this.shipHull = 100;
    this.shipThrottle = 0;
    this.shipThirdPerson = false;
    this.navTargetId = 'moon';
    this.alignShipToTarget(true);

    this.inventory = { 'Oxygen Cell': 2, 'Energy Cell': 2, 'Fusion Fuel Pod': 1, Iron: 6, Aluminum: 4 };
    this.collectedNodeIds.clear();
    this.discoveries = ['Earth Orbit Blackout Confirmed — All planetary relays silent.'];
    this.completedMissions = [];
    this.unlockedUpgrades.clear();
    this.unlockedShips = new Set(['explorer']);
    this.activeShipId = 'explorer';
    this.placedBases = [];
    this.visitedPlanets = new Set(['earth']);

    this.loadPlanetSurface('moon');
  }

  private getActiveShipSpec(): ShipClassSpec {
    return SHIP_CLASSES.find((s) => s.id === this.activeShipId) ?? SHIP_CLASSES[0];
  }

  private loadPlanetSurface(planetId: string): void {
    const safeId = PLANET_BIOMES[planetId] ? planetId : 'moon';
    while (this.surfaceContainer.children.length > 0) {
      this.surfaceContainer.remove(this.surfaceContainer.children[0]);
    }
    this.activeSurface = createPlanetarySurface(safeId);
    this.surfaceContainer.add(this.activeSurface.group);

    // Sync already-collected nodes and placed bases on this planet
    for (const node of this.activeSurface.resourceNodes) {
      if (this.collectedNodeIds.has(node.id)) {
        node.collected = true;
        node.mesh.visible = false;
        const col = this.activeSurface.colliders.find((c) => c.id === `crystal-${node.id}`);
        if (col) col.active = false;
      }
    }
    for (const b of this.placedBases) {
      if (b.planetId === safeId) {
        this.activeSurface.placeBaseModule(b);
      }
    }
  }

  private configureOrbitalSector(bodyId: string): void {
    this.currentSectorBodyId = bodyId;
    const isEarthMoon = bodyId === 'earth' || bodyId === 'moon';
    this.earthGroup.visible = isEarthMoon;
    this.moonGroup.visible = isEarthMoon;
    this.stationGroup.visible = isEarthMoon;
    this.dynamicPlanetGroup.visible = !isEarthMoon;

    if (!isEarthMoon) {
      while (this.dynamicPlanetGroup.children.length > 0) {
        this.dynamicPlanetGroup.remove(this.dynamicPlanetGroup.children[0]);
      }
      const data = SOLAR_SYSTEM_CATALOG.find((b) => b.id === bodyId) ?? SOLAR_SYSTEM_CATALOG[5];
      const radius = Math.max(5.2, Math.min(13.5, data.mapRadius * 3.4));
      this.dynamicPlanetRadius = radius;
      let mat: THREE.Material;
      if (data.id === 'sun') mat = this.sunMaterial;
      else if (data.id === 'jupiter') mat = new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#d8b48e', '#b57b52', '#e4cfb3', '#9d6844'], 101, true), roughness: 0.78 });
      else if (data.id === 'saturn') mat = new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#e8d7ad', '#cfb887', '#f0e2be'], 202, false), roughness: 0.78 });
      else if (data.id === 'uranus') mat = new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#92dbe8', '#7ac7d8', '#a3e4ef'], 303, false), roughness: 0.65 });
      else if (data.id === 'neptune') mat = new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#3760d1', '#2748b0', '#4c78e8'], 404, false), roughness: 0.65 });
      else if (data.id === 'mars') mat = new THREE.MeshStandardMaterial({ map: createRockyPlanetTexture('#b85535', '#7d311c', 505, true), roughness: 0.88 });
      else {
        const col = new THREE.Color(data.color);
        const darker = col.clone().multiplyScalar(0.65);
        mat = new THREE.MeshStandardMaterial({ map: createRockyPlanetTexture(`#${col.getHexString()}`, `#${darker.getHexString()}`, data.name.length * 97), roughness: 0.88 });
      }

      const planetMesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 56, 56), mat);
      planetMesh.position.copy(this.remotePlanetPos);
      this.dynamicPlanetGroup.add(planetMesh);
      this.dynamicPlanetMesh = planetMesh;

      if (data.atmosphereColor) {
        const atmo = new THREE.Mesh(
          new THREE.SphereGeometry(radius * 1.06, 42, 42),
          createAtmosphereMaterial(data.atmosphereColor, 1.1, 3.0)
        );
        atmo.position.copy(this.remotePlanetPos);
        this.dynamicPlanetGroup.add(atmo);
      }

      if (data.rings) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(radius * 1.32, radius * 2.35, 96),
          new THREE.MeshBasicMaterial({ map: createRingTexture(data.rings.color), side: THREE.DoubleSide, transparent: true, opacity: data.rings.opacity, depthWrite: false })
        );
        ring.position.copy(this.remotePlanetPos);
        ring.rotation.x = Math.PI * 0.44;
        ring.rotation.y = 0.28;
        this.dynamicPlanetGroup.add(ring);
      }

      // Orbital approach ring
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(radius + 2.4, 0.04, 8, 96),
        new THREE.MeshBasicMaterial({ color: 0x5ce1ff, transparent: true, opacity: 0.42 })
      );
      arc.position.copy(this.remotePlanetPos);
      arc.rotation.x = Math.PI * 0.46;
      this.dynamicPlanetGroup.add(arc);
    }
  }

  /** Engage Interplanetary Fusion / Aether Fold Transit to ANY planet or moon in the Solar System! */
  public transitToBody(bodyId: string): void {
    const body = SOLAR_SYSTEM_CATALOG.find((b) => b.id === bodyId);
    if (!body) return;
    if (body.id === 'sun') {
      this.onToast?.('WARNING: DIRECT SOLAR TRANSIT BLOCKED — THERMAL LIMIT EXCEEDED', 'amber');
      return;
    }

    const fuelCost = this.unlockedUpgrades.has('ship-aether-drive')
      ? 4
      : Math.max(6, Math.round(14 / this.getActiveShipSpec().fuelEfficiency));
    if (this.shipFuel < fuelCost) {
      this.onToast?.(`INSUFFICIENT FUEL (${fuelCost}% REQUIRED) — CRAFT OR USE A FUSION FUEL POD`, 'amber');
      return;
    }

    this.shipFuel = Math.max(0, this.shipFuel - fuelCost);
    this.audio.playTransitionWhoosh();
    this.navTargetId = bodyId;
    this.visitedPlanets.add(bodyId);
    this.configureOrbitalSector(bodyId);

    if (bodyId === 'earth') {
      this.shipPos.set(16, 2.5, 16);
    } else if (bodyId === 'moon') {
      this.shipPos.copy(this.moonPos).add(new THREE.Vector3(-14, 3, 14));
    } else {
      this.shipPos.set(0, 3.5, -14);
    }
    this.shipVel.set(0, 0, 0);
    this.alignShipToTarget(true);

    if (bodyId === 'mars') this.markMissionComplete('Travel to Mars Orbit');
    if (bodyId === 'pluto') this.markMissionComplete('Reach Pluto & the Kuiper Belt');

    this.setMode('space-flight');
    this.onToast?.(`TRANSIT COMPLETE — ARRIVED IN ${body.name} ORBIT`, 'emerald');
    void this.saveToSlot('autosave', true);
  }

  public setMode(newMode: GameMode): void {
    if (newMode === 'solar-map' && (this.mode === 'space-flight' || this.mode === 'lunar-eva')) {
      this.returnModeFromMap = this.mode;
    }
    this.mode = newMode;

    this.spaceGroup.visible = newMode === 'main-menu' || newMode === 'space-flight';
    this.solarMapGroup.visible = newMode === 'solar-map';
    this.surfaceContainer.visible = newMode === 'lunar-eva';
    this.cockpitGroup.visible = newMode === 'space-flight' && !this.shipThirdPerson;

    if (newMode === 'lunar-eva') {
      const b = this.activeSurface.biome;
      this.scene.background = new THREE.Color(b.skyColor);
      this.scene.fog = b.fogColor !== null ? new THREE.FogExp2(b.fogColor, b.fogDensity) : null;
    } else {
      this.scene.background = new THREE.Color(0x03060d);
      this.scene.fog = null;
    }

    if (newMode === 'space-flight') {
      this.playerShip.group.visible = this.shipThirdPerson;
    } else if (newMode === 'main-menu') {
      this.configureOrbitalSector('earth');
      this.playerShip.group.visible = true;
      this.playerShip.group.position.set(10.5, 1.5, 10.2);
      this.playerShip.group.rotation.set(0.08, 0.55, -0.14);
    }

    this.onModeChanged?.(newMode);
    this.emitTelemetry();
  }

  public closeSolarMap(): void {
    this.setMode(this.returnModeFromMap);
  }

  public togglePerspective(): void {
    this.audio.playUiBeep(720, 0.06);
    if (this.mode === 'space-flight') {
      this.shipThirdPerson = !this.shipThirdPerson;
      this.cockpitGroup.visible = !this.shipThirdPerson;
      this.playerShip.group.visible = this.shipThirdPerson;
      this.onToast?.(this.shipThirdPerson ? 'CAMERA: 3RD-PERSON CHASE' : 'CAMERA: COCKPIT VIEW', 'cyan');
    } else if (this.mode === 'lunar-eva') {
      this.evaFirstPerson = !this.evaFirstPerson;
      this.onToast?.(this.evaFirstPerson ? 'CAMERA: 1ST-PERSON VISOR' : 'CAMERA: 3RD-PERSON EVA', 'cyan');
    }
    this.emitTelemetry();
  }

  public alignShipToTarget(silent = false): void {
    const targetPos = this.getActiveOrbitalTargetPos();
    const m = new THREE.Matrix4().lookAt(this.shipPos, targetPos, new THREE.Vector3(0, 1, 0));
    this.shipQuat.setFromRotationMatrix(m);
    if (!silent) {
      this.audio.playUiBeep(820, 0.08);
      this.onToast?.(`AUTOPILOT ALIGNED TO ${this.getLandableCandidateId().toUpperCase()}`, 'cyan');
    }
  }

  private getActiveOrbitalTargetPos(): THREE.Vector3 {
    if (this.currentSectorBodyId === 'earth' || this.currentSectorBodyId === 'moon') {
      return this.navTargetId === 'earth' ? this.earthPos : this.moonPos;
    }
    return this.remotePlanetPos;
  }

  private getLandableCandidateId(): string {
    if (this.currentSectorBodyId === 'earth' || this.currentSectorBodyId === 'moon') {
      const dEarth = this.shipPos.distanceTo(this.earthPos);
      const dMoon = this.shipPos.distanceTo(this.moonPos);
      return dMoon < dEarth ? 'moon' : 'earth';
    }
    return this.currentSectorBodyId;
  }

  private canLandNow(): { canLand: boolean; bodyId: string } {
    if (this.mode !== 'space-flight') return { canLand: false, bodyId: '' };
    const candidate = this.getLandableCandidateId();
    if (!PLANET_BIOMES[candidate]) return { canLand: false, bodyId: candidate };

    if (candidate === 'moon') return { canLand: this.shipPos.distanceTo(this.moonPos) <= 28, bodyId: 'moon' };
    if (candidate === 'earth') return { canLand: this.shipPos.distanceTo(this.earthPos) <= 30, bodyId: 'earth' };
    return { canLand: this.shipPos.distanceTo(this.remotePlanetPos) <= 36, bodyId: candidate };
  }

  public initiatePlanetaryLanding(): void {
    const { canLand, bodyId } = this.canLandNow();
    if (!PLANET_BIOMES[bodyId]) {
      this.onToast?.(`${bodyId.toUpperCase()} IS A GAS/ICE GIANT — UNLANDABLE. SELECT ONE OF ITS MOONS IN MAP [M]!`, 'amber');
      return;
    }
    if (!canLand) {
      this.onToast?.(`FLY CLOSER TO ${bodyId.toUpperCase()} TO INITIATE LANDING`, 'amber');
      return;
    }

    this.audio.playTransitionWhoosh();
    this.loadPlanetSurface(bodyId);
    this.visitedPlanets.add(bodyId);
    this.evaPos.set(-2.0, this.activeSurface.getHeight(-2.0, -1.6), -1.6);
    this.evaVelY = 0;
    this.suitOxygen = 100;
    this.suitEnergy = 100;
    this.suitIntegrity = 100;

    if (bodyId === 'moon') this.markMissionComplete('Land on the Moon (LZ-01 Shackleton Rim)');
    if (bodyId === 'mars') this.markMissionComplete('Explore Mars Surface');
    if (bodyId === 'pluto') this.markMissionComplete('Investigate the Pluto Monolith');
    this.addDiscovery(`Landed: ${this.activeSurface.biome.landingZoneName}`);

    this.setMode('lunar-eva');
    this.onToast?.(`TOUCHDOWN CONFIRMED — ${this.activeSurface.biome.landingZoneName}`, 'emerald');
    void this.saveToSlot('autosave', true);
  }

  public boardShipAndTakeOff(): void {
    if (this.mode !== 'lunar-eva') return;
    const bodyId = this.activeSurface.planetId;
    this.audio.playTransitionWhoosh();
    this.suitOxygen = 100;
    this.suitEnergy = 100;
    this.suitIntegrity = 100;

    this.configureOrbitalSector(bodyId);
    if (bodyId === 'moon') {
      this.shipPos.copy(this.moonPos).add(new THREE.Vector3(-13, 3.5, 13));
      this.navTargetId = 'earth';
      this.markMissionComplete('Return to Lunar Orbit');
    } else if (bodyId === 'earth') {
      this.shipPos.set(16, 2.5, 16);
      this.navTargetId = 'moon';
    } else {
      this.shipPos.set(0, 3.5, -14);
      this.navTargetId = bodyId;
    }
    this.shipVel.set(0, 0, 0);
    this.alignShipToTarget(true);
    this.setMode('space-flight');
    this.onToast?.(`LIFTOFF COMPLETE — ${bodyId.toUpperCase()} ORBIT`, 'cyan');
    void this.saveToSlot('autosave', true);
  }

  public triggerEvaScan(): void {
    if (this.mode !== 'lunar-eva') return;
    this.audio.playScannerPing();
    this.activeSurface.triggerScan();
    this.markMissionComplete('Scan a Planetary Surface');
    this.onToast?.('PULSE SCAN COMPLETE — DEPOSITS & SIGNATURES LOCKED', 'cyan');
    this.emitTelemetry();
  }

  public triggerEvaInteract(): void {
    if (this.mode !== 'lunar-eva') return;

    if (this.evaPos.distanceTo(this.activeSurface.shipBoardPosition) < 5.4) {
      this.boardShipAndTakeOff();
      return;
    }

    if (this.evaPos.distanceTo(this.activeSurface.outpostPosition) < 6.8) {
      this.audio.playMineCollect();
      this.addDiscovery(this.activeSurface.biome.outpostLog);
      this.markMissionComplete('Investigate an Abandoned Outpost');
      if (this.activeSurface.planetId === 'pluto') {
        this.markMissionComplete('Uncover the Truth Beyond Neptune');
        this.onToast?.('ANCIENT MONOLITH DECODED — HUMANITY’S FATE REVEALED! CHECK JOURNAL [TAB]', 'violet');
      } else {
        this.onToast?.(`${this.activeSurface.biome.outpostName} LOG DOWNLOADED — CHECK JOURNAL [TAB]`, 'amber');
      }
      this.emitTelemetry();
      return;
    }

    const nearest = this.findNearestCollectible(4.0);
    if (nearest) {
      const collected = this.activeSurface.collectNode(nearest.id);
      if (collected) {
        this.audio.playMineCollect();
        this.collectedNodeIds.add(collected.id);
        const mult = this.activeShipId === 'industrial' ? 1.5 : 1.0;
        const yieldAmt = Math.max(1, Math.round(collected.amount * mult));
        this.inventory[collected.resourceKey] = (this.inventory[collected.resourceKey] ?? 0) + yieldAmt;
        this.markMissionComplete('Mine Planetary Resources');
        this.onToast?.(
          collected.category === 'anomaly'
            ? `ANOMALY COLLECTED: +${yieldAmt} ${collected.resourceKey}`
            : `MINED: +${yieldAmt} ${collected.resourceKey}`,
          collected.category === 'anomaly' ? 'violet' : 'emerald'
        );
        this.emitTelemetry();
      }
    }
  }

  /** Crafting system */
  public craftRecipe(recipeId: string): boolean {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    if (recipe.unlockKey && this.unlockedUpgrades.has(recipe.unlockKey)) {
      this.onToast?.(`${recipe.name} ALREADY INSTALLED`, 'amber');
      return false;
    }
    for (const [res, amt] of Object.entries(recipe.cost)) {
      if ((this.inventory[res] ?? 0) < amt) {
        this.onToast?.(`NEED ${amt} ${res} TO CRAFT ${recipe.name}`, 'amber');
        return false;
      }
    }
    for (const [res, amt] of Object.entries(recipe.cost)) {
      this.inventory[res] -= amt;
      if (this.inventory[res] <= 0) delete this.inventory[res];
    }
    if (recipe.unlockKey) {
      this.unlockedUpgrades.add(recipe.unlockKey);
    }
    if (recipe.yieldItem) {
      this.inventory[recipe.yieldItem.key] = (this.inventory[recipe.yieldItem.key] ?? 0) + recipe.yieldItem.amount;
    }
    this.audio.playMineCollect();
    this.markMissionComplete('Craft Suit or Ship Technology');
    this.onToast?.(`CRAFTED: ${recipe.name}`, 'emerald');
    this.emitTelemetry();
    return true;
  }

  public useConsumable(itemKey: string): boolean {
    if ((this.inventory[itemKey] ?? 0) <= 0) return false;
    if (itemKey === 'Oxygen Cell') {
      this.suitOxygen = Math.min(100, this.suitOxygen + 50);
    } else if (itemKey === 'Energy Cell') {
      this.suitEnergy = Math.min(100, this.suitEnergy + 60);
    } else if (itemKey === 'Fusion Fuel Pod') {
      this.shipFuel = Math.min(100, this.shipFuel + 45);
    } else {
      return false;
    }
    this.inventory[itemKey] -= 1;
    if (this.inventory[itemKey] <= 0) delete this.inventory[itemKey];
    this.audio.playUiBeep(840, 0.08);
    this.onToast?.(`USED ${itemKey.toUpperCase()}`, 'cyan');
    this.emitTelemetry();
    return true;
  }

  /** Spacecraft fleet unlock & switching */
  public selectOrUnlockShip(shipId: string): boolean {
    const spec = SHIP_CLASSES.find((s) => s.id === shipId);
    if (!spec) return false;
    if (!this.unlockedShips.has(shipId)) {
      for (const [res, amt] of Object.entries(spec.unlockCost)) {
        if ((this.inventory[res] ?? 0) < amt) {
          this.onToast?.(`NEED ${amt} ${res} TO COMMISSION ${spec.name}`, 'amber');
          return false;
        }
      }
      for (const [res, amt] of Object.entries(spec.unlockCost)) {
        this.inventory[res] -= amt;
        if (this.inventory[res] <= 0) delete this.inventory[res];
      }
      this.unlockedShips.add(shipId);
      this.onToast?.(`COMMISSIONED NEW VESSEL: ${spec.name} (${spec.role})`, 'emerald');
    } else {
      this.onToast?.(`ACTIVE SPACECRAFT: ${spec.name}`, 'cyan');
    }
    this.activeShipId = shipId;
    this.shipHull = spec.hullMax;
    this.audio.playMineCollect();
    this.emitTelemetry();
    return true;
  }

  /** Modular Base Building on any planetary surface! */
  public buildBaseModule(moduleId: string): boolean {
    if (this.mode !== 'lunar-eva') {
      this.onToast?.('LAND ON A PLANET OR MOON TO CONSTRUCT BASE MODULES', 'amber');
      return false;
    }
    const spec = BASE_MODULES.find((m) => m.id === moduleId);
    if (!spec) return false;
    for (const [res, amt] of Object.entries(spec.cost)) {
      if ((this.inventory[res] ?? 0) < amt) {
        this.onToast?.(`NEED ${amt} ${res} TO BUILD ${spec.name}`, 'amber');
        return false;
      }
    }
    for (const [res, amt] of Object.entries(spec.cost)) {
      this.inventory[res] -= amt;
      if (this.inventory[res] <= 0) delete this.inventory[res];
    }

    const bx = this.evaPos.x - Math.sin(this.evaYaw) * (spec.radius + 2.4);
    const bz = this.evaPos.z - Math.cos(this.evaYaw) * (spec.radius + 2.4);
    const rec: PlacedBaseRecord = {
      id: `b-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      planetId: this.activeSurface.planetId,
      moduleId,
      x: bx,
      z: bz,
      rotationY: this.evaYaw,
    };
    this.placedBases.push(rec);
    this.activeSurface.placeBaseModule(rec);
    this.audio.playMineCollect();
    this.markMissionComplete('Establish a Planetary Base');
    this.onToast?.(`CONSTRUCTED ${spec.name.toUpperCase()} ON ${this.activeSurface.planetId.toUpperCase()}`, 'emerald');
    void this.saveToSlot('autosave', true);
    this.emitTelemetry();
    return true;
  }

  public selectMapBody(id: string): void {
    if (this.mapBodies.has(id)) {
      this.selectedMapBodyId = id;
      const body = this.mapBodies.get(id)!.data;
      this.mapDist = Math.max(8, body.mapRadius * 5.2 + 8);
      this.onMapBodySelected?.(body);
    }
  }

  public setNavigationTarget(id: string): void {
    this.navTargetId = id;
    this.audio.playUiBeep(780, 0.08);
    const body = SOLAR_SYSTEM_CATALOG.find((b) => b.id === id);
    this.onToast?.(`NAVIGATION TARGET SET: ${body?.name ?? id.toUpperCase()}`, 'cyan');
    this.emitTelemetry();
  }

  public getNavigationTarget(): string {
    return this.navTargetId;
  }

  public createSaveSnapshot(slotId: string): SaveSlotData {
    const euler = new THREE.Euler().setFromQuaternion(this.shipQuat);
    return {
      schemaVersion: 'solaris-save-v1',
      slotId,
      savedAt: new Date().toLocaleString(),
      locationLabel: this.getLocationLabel(),
      mode: this.mode === 'lunar-eva' ? 'lunar-eva' : 'space-flight',
      currentSectorBodyId: this.mode === 'lunar-eva' ? this.activeSurface.planetId : this.currentSectorBodyId,
      shipPosition: [this.shipPos.x, this.shipPos.y, this.shipPos.z],
      shipRotation: [euler.x, euler.y, euler.z],
      shipFuel: this.shipFuel,
      shipHull: this.shipHull,
      navTargetId: this.navTargetId,
      evaPosition: [this.evaPos.x, this.evaPos.y, this.evaPos.z],
      evaYaw: this.evaYaw,
      suitOxygen: this.suitOxygen,
      suitEnergy: this.suitEnergy,
      suitIntegrity: this.suitIntegrity,
      inventory: { ...this.inventory },
      collectedNodeIds: Array.from(this.collectedNodeIds),
      discoveries: [...this.discoveries],
      completedMissions: [...this.completedMissions],
      unlockedUpgrades: Array.from(this.unlockedUpgrades),
      unlockedShips: Array.from(this.unlockedShips),
      activeShipId: this.activeShipId,
      placedBases: [...this.placedBases],
      visitedPlanets: Array.from(this.visitedPlanets),
    };
  }

  public async saveToSlot(slotId: string, silent = false): Promise<boolean> {
    const snap = this.createSaveSnapshot(slotId);
    const ok = await this.saves.save(slotId, snap);
    if (!silent) {
      this.audio.playUiBeep(ok ? 880 : 280, 0.09);
      this.onToast?.(ok ? `EXPEDITION SAVED (${slotId.toUpperCase()})` : 'SAVE FAILED', ok ? 'emerald' : 'amber');
    }
    return ok;
  }

  public applySaveData(data: SaveSlotData): void {
    this.inventory = { ...data.inventory };
    this.collectedNodeIds = new Set(data.collectedNodeIds ?? []);
    this.discoveries = [...(data.discoveries ?? [])];
    this.completedMissions = [...(data.completedMissions ?? [])];
    this.unlockedUpgrades = new Set(data.unlockedUpgrades ?? []);
    this.unlockedShips = new Set(data.unlockedShips ?? ['explorer']);
    this.activeShipId = data.activeShipId ?? 'explorer';
    this.placedBases = [...(data.placedBases ?? [])];
    this.visitedPlanets = new Set(data.visitedPlanets ?? ['earth']);

    const sectorBody = data.currentSectorBodyId ?? 'earth';
    this.configureOrbitalSector(sectorBody);
    if (PLANET_BIOMES[sectorBody]) {
      this.loadPlanetSurface(sectorBody);
    }

    this.shipPos.set(...data.shipPosition);
    this.shipQuat.setFromEuler(new THREE.Euler(...data.shipRotation));
    this.shipVel.set(0, 0, 0);
    this.shipFuel = data.shipFuel;
    this.shipHull = data.shipHull;
    this.navTargetId = data.navTargetId;

    this.evaPos.set(...data.evaPosition);
    this.evaYaw = data.evaYaw;
    this.suitOxygen = data.suitOxygen;
    this.suitEnergy = data.suitEnergy;
    this.suitIntegrity = data.suitIntegrity;

    this.audio.playTransitionWhoosh();
    this.setMode(data.mode);
    this.onToast?.(`EXPEDITION LOADED — ${data.locationLabel}`, 'emerald');
  }

  private addDiscovery(entry: string): void {
    if (!this.discoveries.includes(entry)) this.discoveries.push(entry);
  }

  private markMissionComplete(title: string): void {
    if (!this.completedMissions.includes(title)) this.completedMissions.push(title);
  }

  private findNearestCollectible(maxDist: number): ResourceNode | null {
    let best: ResourceNode | null = null;
    let bestDist = maxDist;
    for (const n of this.activeSurface.resourceNodes) {
      if (n.collected) continue;
      const d = this.evaPos.distanceTo(n.position);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  }

  private getLocationLabel(): string {
    if (this.mode === 'lunar-eva') return this.activeSurface.biome.landingZoneName;
    if (this.currentSectorBodyId === 'earth' || this.currentSectorBodyId === 'moon') {
      if (this.shipPos.distanceTo(this.moonPos) < 28) return 'LUNAR ORBIT';
      if (this.shipPos.distanceTo(this.earthPos) < 32) return 'LOW EARTH ORBIT';
      return 'CISLUNAR TRANSIT SPACE';
    }
    return `${this.currentSectorBodyId.toUpperCase()} ORBIT`;
  }

  private buildStarfield(): void {
    const count = isDesktopApp() ? 4500 : 3200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 420 + Math.random() * 280;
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
    this.scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.35, vertexColors: true, transparent: true, opacity: 0.92 })));
  }

  private buildSpaceScene(): void {
    const sunDir = new THREE.Vector3(1.0, 0.32, 0.55).normalize();
    const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.8);
    sunLight.position.copy(sunDir).multiplyScalar(220);
    this.spaceGroup.add(sunLight);
    this.spaceGroup.add(new THREE.AmbientLight(0x1b2d48, 0.44));

    this.sunMaterial = createSunMaterial();
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(8.5, 24, 24), this.sunMaterial);
    sunDisc.position.copy(this.sunPos);
    this.spaceGroup.add(sunDisc);

    const earthTex = createEarthTextures();
    this.earthGroup = new THREE.Group();
    this.earthGroup.position.copy(this.earthPos);
    const earthSurface = new THREE.Mesh(
      new THREE.SphereGeometry(9.5, 64, 64),
      new THREE.MeshPhongMaterial({ map: earthTex.map, specularMap: earthTex.specular, specular: new THREE.Color(0x4f84b8), shininess: 22 })
    );
    earthSurface.rotation.y = 2.35;
    this.earthGroup.add(earthSurface);
    this.earthClouds = new THREE.Mesh(
      new THREE.SphereGeometry(9.64, 48, 48),
      new THREE.MeshLambertMaterial({ map: earthTex.clouds, transparent: true, opacity: 0.88, depthWrite: false })
    );
    this.earthGroup.add(this.earthClouds);
    this.earthGroup.add(new THREE.Mesh(new THREE.SphereGeometry(9.98, 48, 48), createAtmosphereMaterial(0x5cc8ff, 1.25, 3.0)));
    this.spaceGroup.add(this.earthGroup);

    const hullTex = createSpacecraftHullTextures(512);
    const solarTex = createSolarPanelTexture(512);
    this.stationGroup = new THREE.Group();
    this.stationGroup.position.copy(this.stationPos);
    const stHull = new THREE.MeshStandardMaterial({ map: hullTex.map, bumpMap: hullTex.bumpMap, bumpScale: 0.03, metalness: 0.6, roughness: 0.35 });
    const stSolar = new THREE.MeshStandardMaterial({ map: solarTex, metalness: 0.75, roughness: 0.22 });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.6, 16), stHull);
    core.rotation.z = Math.PI / 2;
    this.stationGroup.add(core, new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.11, 12, 28), stHull));
    for (const s of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.55), stSolar);
      panel.position.set(s * 1.35, 0, 0);
      this.stationGroup.add(panel);
    }
    this.spaceGroup.add(this.stationGroup);

    const moonTex = createMoonTextures();
    this.moonGroup = new THREE.Group();
    this.moonGroup.position.copy(this.moonPos);
    this.moonGroup.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(4.8, 56, 56),
        new THREE.MeshStandardMaterial({ map: moonTex.map, bumpMap: moonTex.bump, bumpScale: 0.16, roughness: 0.92, metalness: 0.04 })
      )
    );
    const orbitArc = new THREE.Mesh(
      new THREE.TorusGeometry(6.4, 0.035, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x5ce1ff, transparent: true, opacity: 0.45 })
    );
    orbitArc.rotation.x = Math.PI * 0.46;
    this.moonGroup.add(orbitArc);
    this.spaceGroup.add(this.moonGroup);

    this.spaceGroup.add(this.dynamicPlanetGroup);

    this.playerShip = createHeliosSpacecraft(false);
    this.playerShip.group.scale.setScalar(0.55);
    this.spaceGroup.add(this.playerShip.group);
  }

  private buildSolarSystemMap(): void {
    this.solarMapGroup.add(new THREE.PointLight(0xfff1d6, 3.2, 420, 0.45));
    this.solarMapGroup.add(new THREE.AmbientLight(0x3a5275, 0.72));

    const earthTex = createEarthTextures();
    const moonTex = createMoonTextures();

    for (const body of SOLAR_SYSTEM_CATALOG) {
      const pivot = new THREE.Group();
      let mat: THREE.Material;
      if (body.id === 'sun') mat = this.sunMaterial;
      else if (body.id === 'earth') mat = new THREE.MeshPhongMaterial({ map: earthTex.map, specularMap: earthTex.specular, shininess: 20 });
      else if (body.id === 'moon') mat = new THREE.MeshStandardMaterial({ map: moonTex.map, roughness: 0.9 });
      else if (body.id === 'jupiter') mat = new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#d8b48e', '#b57b52', '#e4cfb3', '#9d6844'], 101, true), roughness: 0.75 });
      else if (body.id === 'saturn') mat = new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#e8d7ad', '#cfb887', '#f0e2be'], 202, false), roughness: 0.75 });
      else if (body.id === 'uranus') mat = new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#92dbe8', '#7ac7d8', '#a3e4ef'], 303, false), roughness: 0.65 });
      else if (body.id === 'neptune') mat = new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#3760d1', '#2748b0', '#4c78e8'], 404, false), roughness: 0.65 });
      else if (body.id === 'mars') mat = new THREE.MeshStandardMaterial({ map: createRockyPlanetTexture('#b85535', '#7d311c', 505, true), roughness: 0.9 });
      else {
        const col = new THREE.Color(body.color);
        const darker = col.clone().multiplyScalar(0.65);
        mat = new THREE.MeshStandardMaterial({ map: createRockyPlanetTexture(`#${col.getHexString()}`, `#${darker.getHexString()}`, body.name.length * 97), roughness: 0.88 });
      }

      const mesh = new THREE.Mesh(new THREE.SphereGeometry(body.mapRadius, 32, 32), mat);
      mesh.rotation.z = THREE.MathUtils.degToRad(body.axialTilt);
      mesh.userData = { bodyId: body.id };
      pivot.add(mesh);
      this.mapPickables.push(mesh);

      if (body.atmosphereColor) {
        pivot.add(new THREE.Mesh(new THREE.SphereGeometry(body.mapRadius * 1.08, 24, 24), createAtmosphereMaterial(body.atmosphereColor, 0.9, 2.8)));
      }
      if (body.rings) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(body.rings.inner, body.rings.outer, 72),
          new THREE.MeshBasicMaterial({ map: createRingTexture(body.rings.color), side: THREE.DoubleSide, transparent: true, opacity: body.rings.opacity, depthWrite: false })
        );
        ring.rotation.x = Math.PI / 2;
        ring.rotation.y = THREE.MathUtils.degToRad(body.axialTilt);
        pivot.add(ring);
      }
      if (body.mapOrbitRadius > 0) {
        const orbitRing = new THREE.Mesh(
          new THREE.RingGeometry(body.mapOrbitRadius - 0.08, body.mapOrbitRadius + 0.08, 128),
          new THREE.MeshBasicMaterial({ color: body.category === 'moon' ? 0x3b6e8c : 0x2a5275, side: THREE.DoubleSide, transparent: true, opacity: 0.4, depthWrite: false })
        );
        orbitRing.rotation.x = Math.PI / 2;
        if (body.parentId && this.mapBodies.has(body.parentId)) this.mapBodies.get(body.parentId)!.pivot.add(orbitRing);
        else this.solarMapGroup.add(orbitRing);
      }
      if (body.parentId && this.mapBodies.has(body.parentId)) this.mapBodies.get(body.parentId)!.pivot.add(pivot);
      else this.solarMapGroup.add(pivot);

      this.mapBodies.set(body.id, { data: body, pivot, mesh, angle: body.initialAngle });
    }

    const astGeo = new THREE.DodecahedronGeometry(0.16, 0);
    const astMesh = new THREE.InstancedMesh(astGeo, new THREE.MeshStandardMaterial({ color: 0x7a7672, roughness: 0.95 }), 900);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 900; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 41 + Math.random() * 7.5;
      dummy.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 1.8, Math.sin(a) * r);
      dummy.scale.setScalar(0.5 + Math.random() * 1.4);
      dummy.updateMatrix();
      astMesh.setMatrixAt(i, dummy.matrix);
    }
    this.solarMapGroup.add(astMesh);

    this.anomalyRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 2.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xb388ff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.anomalyRing.rotation.x = Math.PI / 2;
    this.anomalyRing.position.set(104, 4, -92);
    this.solarMapGroup.add(this.anomalyRing);
  }

  private bindInputs(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === 'v' && (this.mode === 'space-flight' || this.mode === 'lunar-eva')) this.togglePerspective();
      else if (k === 'l' && this.mode === 'space-flight') this.initiatePlanetaryLanding();
      else if (k === 't' && this.mode === 'space-flight') this.alignShipToTarget();
      else if (k === 'f' && this.mode === 'lunar-eva') this.triggerEvaScan();
      else if (k === 'e' && this.mode === 'lunar-eva') this.triggerEvaInteract();
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));

    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.init();
      this.isDragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointerup', (e) => {
      if (this.isDragging && this.mode === 'solar-map') {
        if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) < 6) {
          this.pickMapBody(e.clientX, e.clientY);
        }
      }
      this.isDragging = false;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      if (this.mode === 'solar-map') {
        this.mapYaw -= dx * 0.0055;
        this.mapPitch = THREE.MathUtils.clamp(this.mapPitch + dy * 0.0055, -1.2, 1.35);
      } else if (this.mode === 'lunar-eva') {
        this.evaYaw -= dx * 0.0055;
        this.evaPitch = THREE.MathUtils.clamp(this.evaPitch + dy * 0.0045, -0.55, 0.78);
      } else if (this.mode === 'space-flight') {
        this.shipQuat
          .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -dx * 0.003))
          .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -dy * 0.003))
          .normalize();
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'solar-map') return;
        e.preventDefault();
        this.mapDist = THREE.MathUtils.clamp(this.mapDist * (e.deltaY > 0 ? 1.09 : 0.92), 14, 240);
      },
      { passive: false }
    );
  }

  private pickMapBody(cx: number, cy: number): void {
    const ndc = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.mapPickables, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData?.bodyId as string | undefined;
      if (id) this.selectMapBody(id);
    }
  }

  private updateSpaceFlight(dt: number, elapsed: number): void {
    const spec = this.getActiveShipSpec();
    const driveBonus = this.unlockedUpgrades.has('ship-aether-drive') ? 1.6 : this.unlockedUpgrades.has('ship-drive-mk2') ? 1.35 : 1.0;

    const turnSpeed = 1.25 * dt;
    if (this.keys.has('a') || this.keys.has('arrowleft')) {
      this.shipQuat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turnSpeed));
    }
    if (this.keys.has('d') || this.keys.has('arrowright')) {
      this.shipQuat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -turnSpeed));
    }
    if (this.keys.has('arrowup') || this.keys.has('r')) {
      this.shipQuat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), turnSpeed * 0.8));
    }
    if (this.keys.has('arrowdown')) {
      this.shipQuat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -turnSpeed * 0.8));
    }
    this.shipQuat.normalize();

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.shipQuat);
    const thrusting = this.keys.has('w');
    const reversing = this.keys.has('s');
    const braking = this.keys.has(' ');
    this.shipBoost = this.keys.has('shift') && thrusting && this.shipFuel > 0.5;

    if (thrusting && this.shipFuel > 0) {
      const accel = (this.shipBoost ? 16.5 : 6.2) * spec.speedMult * driveBonus;
      this.shipVel.addScaledVector(forward, accel * dt);
      const burn = (this.shipBoost ? 1.4 : 0.3) / spec.fuelEfficiency;
      this.shipFuel = Math.max(0, this.shipFuel - burn * dt);
      this.shipThrottle = THREE.MathUtils.lerp(this.shipThrottle, this.shipBoost ? 1 : 0.55, dt * 6);
    } else if (reversing) {
      this.shipVel.addScaledVector(forward, -4.5 * dt);
      this.shipThrottle = THREE.MathUtils.lerp(this.shipThrottle, 0.2, dt * 6);
    } else {
      this.shipThrottle = THREE.MathUtils.lerp(this.shipThrottle, 0.04, dt * 4);
    }

    this.shipVel.multiplyScalar(Math.max(0, 1 - dt * (braking ? 3.8 : 0.45)));
    const maxSpeed = (this.shipBoost ? 14.0 : 5.5) * spec.speedMult * driveBonus;
    if (this.shipVel.length() > maxSpeed) this.shipVel.setLength(maxSpeed);
    this.shipPos.addScaledVector(this.shipVel, dt);
    if (this.collisionWarnCooldown > 0) this.collisionWarnCooldown -= dt;

    // Unified 3D Celestial Hitbox Resolver: prevents clipping through the Sun, ALL planets, moons & stations
    const resolveSpaceSphere = (center: THREE.Vector3, minRadius: number, label: string, isSun = false) => {
      const offset = this.shipPos.clone().sub(center);
      const dist = offset.length();
      if (isSun && dist < minRadius + 10 && this.collisionWarnCooldown <= 0) {
        this.collisionWarnCooldown = 2.5;
        this.onToast?.('WARNING: EXTREME SOLAR RADIATION ZONE — PULL AWAY FROM THE SUN!', 'amber');
      }
      if (dist < minRadius) {
        const normal = dist > 0.001 ? offset.divideScalar(dist) : new THREE.Vector3(0, 1, 0);
        this.shipPos.copy(center).addScaledVector(normal, minRadius);
        const inward = this.shipVel.dot(normal);
        if (inward < 0) {
          this.shipVel.addScaledVector(normal, -inward * 1.35);
        }
        if (isSun) {
          this.shipHull = Math.max(10, this.shipHull - 4 * dt);
        }
        if (this.collisionWarnCooldown <= 0) {
          this.collisionWarnCooldown = 2.0;
          this.audio.playUiBeep(240, 0.1);
          this.onToast?.(
            isSun
              ? 'SOLAR CORONA BARRIER — THERMAL DEFLECTORS ENGAGED!'
              : `${label} ORBITAL BOUNDARY — PRESS [L] TO LAND OR PULL UP`,
            'amber'
          );
        }
      }
    };

    // Always enforce Sun hitbox (radius 8.5 + corona buffer = 13.5)
    resolveSpaceSphere(this.sunPos, 13.5, 'THE SUN', true);

    if (this.currentSectorBodyId === 'earth' || this.currentSectorBodyId === 'moon') {
      resolveSpaceSphere(this.earthPos, 11.8, 'EARTH');
      resolveSpaceSphere(this.moonPos, 6.8, 'THE MOON');
      resolveSpaceSphere(this.stationPos, 2.8, 'ISS-VII STATION');
    } else {
      resolveSpaceSphere(this.remotePlanetPos, this.dynamicPlanetRadius + 2.6, this.currentSectorBodyId.toUpperCase());
    }

    this.playerShip.group.position.copy(this.shipPos);
    this.playerShip.group.quaternion.copy(this.shipQuat);
    this.playerShip.group.rotateY(Math.PI);
    this.playerShip.update(elapsed, this.shipThrottle);

    const targetFov = this.shipBoost ? 64 : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 5);
      this.camera.updateProjectionMatrix();
    }

    if (this.shipThirdPerson) {
      const chaseOffset = new THREE.Vector3(0, 2.2, 6.8).applyQuaternion(this.shipQuat);
      this.camera.position.copy(this.shipPos).add(chaseOffset);
      this.camera.lookAt(this.shipPos.clone().addScaledVector(forward, 18));
    } else {
      this.camera.position.copy(this.shipPos);
      this.camera.quaternion.copy(this.shipQuat);
    }

    this.audio.updateEngineHum(true, this.shipThrottle);
  }

  private updatePlanetaryEva(dt: number, elapsed: number): void {
    this.audio.updateEngineHum(false, 0);

    if (this.keys.has('arrowleft')) this.evaYaw += 1.6 * dt;
    if (this.keys.has('arrowright')) this.evaYaw -= 1.6 * dt;

    const forward = new THREE.Vector3(-Math.sin(this.evaYaw), 0, -Math.cos(this.evaYaw));
    const right = new THREE.Vector3(Math.cos(this.evaYaw), 0, -Math.sin(this.evaYaw));
    const moveDir = new THREE.Vector3();

    if (this.keys.has('w')) moveDir.add(forward);
    if (this.keys.has('s')) moveDir.sub(forward);
    if (this.keys.has('d')) moveDir.add(right);
    if (this.keys.has('a')) moveDir.sub(right);

    const moveSpeed = this.keys.has('shift') ? 6.2 : 3.6;
    let walkSpeed = 0;

    if (moveDir.lengthSq() > 0.001) {
      moveDir.normalize();
      this.evaPos.addScaledVector(moveDir, moveSpeed * dt);
      const dist = Math.hypot(this.evaPos.x, this.evaPos.z);
      if (dist > 76) {
        this.evaPos.x *= 76 / dist;
        this.evaPos.z *= 76 / dist;
      }
      walkSpeed = moveSpeed;
      this.activeSurface.astronaut.group.rotation.y = Math.atan2(moveDir.x, moveDir.z);
    }

    const jetpackActive = this.keys.has('q') && this.suitEnergy > 2;
    if (this.keys.has(' ') && this.evaOnGround) {
      this.evaVelY = 4.6;
      this.evaOnGround = false;
      this.audio.playUiBeep(360, 0.08);
    }
    if (jetpackActive) {
      this.evaVelY = Math.min(5.6, this.evaVelY + (this.activeSurface.biome.gravityScale + 5.2) * dt);
      this.suitEnergy = Math.max(0, this.suitEnergy - 16 * dt);
      this.evaOnGround = false;
    } else if (this.evaOnGround) {
      this.suitEnergy = Math.min(100, this.suitEnergy + 12 * dt);
    }

    this.evaVelY -= this.activeSurface.biome.gravityScale * dt;
    this.evaPos.y += this.evaVelY * dt;

    // 3D Solid Object Collisions (boulders, landed ship, outpost/monolith, crystals, player bases)
    const playerRadius = 0.42;
    const playerHeight = 1.75;
    let supportY = this.activeSurface.getHeight(this.evaPos.x, this.evaPos.z);

    for (let pass = 0; pass < 2; pass++) {
      for (const col of this.activeSurface.colliders) {
        if (!col.active) continue;
        const dx = this.evaPos.x - col.x;
        const dz = this.evaPos.z - col.z;
        const distSq = dx * dx + dz * dz;
        const minDist = col.radius + playerRadius;
        if (distSq >= minDist * minDist) continue;

        const topY = col.baseY + col.height;
        if (this.evaPos.y >= topY - 0.32 && this.evaVelY <= 0.1) {
          if (topY > supportY) supportY = topY;
          continue;
        }
        if (this.evaPos.y + playerHeight > col.baseY + 0.05 && this.evaPos.y < topY - 0.22) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = minDist - dist;
            this.evaPos.x += (dx / dist) * push;
            this.evaPos.z += (dz / dist) * push;
          } else {
            this.evaPos.x += minDist;
          }
        }
      }
    }

    const groundY = Math.max(supportY, this.activeSurface.getHeight(this.evaPos.x, this.evaPos.z));
    if (this.evaPos.y <= groundY) {
      this.evaPos.y = groundY;
      this.evaVelY = 0;
      this.evaOnGround = true;
    } else {
      this.evaOnGround = false;
    }

    // Environmental survival + Base Module benefits!
    const isBreathable = this.activeSurface.planetId === 'earth';
    if (!isBreathable) {
      this.suitOxygen = Math.max(5, this.suitOxygen - 0.16 * dt);
    } else {
      this.suitOxygen = Math.min(100, this.suitOxygen + 4 * dt);
    }

    const req = this.activeSurface.biome.hazardRequirement;
    if (req && !this.unlockedUpgrades.has(req)) {
      this.suitIntegrity = Math.max(15, this.suitIntegrity - 1.1 * dt);
    }

    // Check nearby player-built bases for live regeneration & passive mining
    let hasExtractor = false;
    for (const b of this.placedBases) {
      if (b.planetId !== this.activeSurface.planetId) continue;
      if (b.moduleId === 'extractor') hasExtractor = true;
      const dist = Math.hypot(this.evaPos.x - b.x, this.evaPos.z - b.z);
      if (dist < 7.5) {
        if (b.moduleId === 'hab-pod') {
          this.suitOxygen = Math.min(100, this.suitOxygen + 10 * dt);
          this.suitIntegrity = Math.min(100, this.suitIntegrity + 8 * dt);
        } else if (b.moduleId === 'solar-gen') {
          this.suitEnergy = Math.min(100, this.suitEnergy + 20 * dt);
        }
      }
    }
    if (hasExtractor) {
      this.extractorTimer += dt;
      if (this.extractorTimer >= 8) {
        this.extractorTimer = 0;
        const localRes = this.activeSurface.biome.deposits[0]?.resourceKey ?? 'Iron';
        this.inventory[localRes] = (this.inventory[localRes] ?? 0) + 2;
        this.onToast?.(`BASE EXTRACTOR: +2 ${localRes}`, 'cyan');
      }
    }

    this.activeSurface.astronaut.group.position.copy(this.evaPos);
    this.activeSurface.astronaut.group.visible = !this.evaFirstPerson;
    this.activeSurface.update(elapsed, dt, this.evaOnGround ? walkSpeed : 0.4, jetpackActive);

    if (this.evaFirstPerson) {
      this.camera.position.set(this.evaPos.x, this.evaPos.y + 1.68, this.evaPos.z);
      this.camera.lookAt(
        this.evaPos.x - Math.sin(this.evaYaw) * 10,
        this.evaPos.y + 1.68 - Math.sin(this.evaPitch) * 6,
        this.evaPos.z - Math.cos(this.evaYaw) * 10
      );
    } else {
      const dist = 5.2;
      this.camera.position.set(
        this.evaPos.x + Math.sin(this.evaYaw) * Math.cos(this.evaPitch) * dist,
        Math.max(groundY + 0.6, this.evaPos.y + 1.65 + Math.sin(this.evaPitch) * dist),
        this.evaPos.z + Math.cos(this.evaYaw) * Math.cos(this.evaPitch) * dist
      );
      this.camera.lookAt(this.evaPos.x, this.evaPos.y + 1.35, this.evaPos.z);
    }
  }

  private emitTelemetry(): void {
    if (!this.onTelemetry) return;

    const targetPos = this.getActiveOrbitalTargetPos();
    const distKm = Math.round(this.shipPos.distanceTo(targetPos) * 2750);
    const targetBody = SOLAR_SYSTEM_CATALOG.find((b) => b.id === this.navTargetId);
    const { canLand, bodyId } = this.canLandNow();

    let nearbyPrompt: string | null = null;
    if (this.mode === 'lunar-eva') {
      if (this.evaPos.distanceTo(this.activeSurface.shipBoardPosition) < 5.4) {
        nearbyPrompt = '[E] BOARD SPACECRAFT & LAUNCH TO ORBIT';
      } else if (this.evaPos.distanceTo(this.activeSurface.outpostPosition) < 6.8) {
        nearbyPrompt = `[E] INSPECT ${this.activeSurface.biome.outpostName}`;
      } else {
        const nearest = this.findNearestCollectible(4.0);
        if (nearest) nearbyPrompt = `[E] MINE ${nearest.name.toUpperCase()} (+${nearest.amount} ${nearest.resourceKey})`;
      }
    }

    const req = this.activeSurface.biome.hazardRequirement;
    const hazardWarning =
      this.mode === 'lunar-eva' && req && !this.unlockedUpgrades.has(req)
        ? `HAZARD WARNING: CRAFT ${req.replace('suit-', '').toUpperCase()} SHIELDING [C]`
        : null;

    const scanNodes = this.activeSurface.resourceNodes
      .filter((n) => !n.collected)
      .map((n) => ({ name: n.name, dist: Math.round(this.evaPos.distanceTo(n.position)), category: n.category }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 4);

    this.onTelemetry({
      mode: this.mode,
      fps: this.currentFps,
      currentSectorBodyId: this.currentSectorBodyId,
      shipSpeedKms: Number((this.shipVel.length() * 2.15).toFixed(2)),
      shipThrottle: Math.round(this.shipThrottle * 100),
      shipBoost: this.shipBoost,
      shipFuel: Math.round(this.shipFuel),
      shipHull: Math.round(this.shipHull),
      shipThirdPerson: this.shipThirdPerson,
      activeShipName: this.getActiveShipSpec().name,
      navTargetName: targetBody?.name ?? 'THE MOON',
      distToTargetKm: distKm,
      canLand,
      landableTargetName: bodyId.toUpperCase(),
      locationLabel: this.getLocationLabel(),
      evaFirstPerson: this.evaFirstPerson,
      suitOxygen: Math.round(this.suitOxygen),
      suitEnergy: Math.round(this.suitEnergy),
      suitIntegrity: Math.round(this.suitIntegrity),
      temperatureLabel: this.activeSurface.biome.temperatureLabel,
      radiationLabel: this.activeSurface.biome.radiationLabel,
      hazardWarning,
      nearbyPrompt,
      scanNodes,
      inventory: { ...this.inventory },
      discoveries: [...this.discoveries],
      completedMissions: [...this.completedMissions],
      unlockedUpgrades: Array.from(this.unlockedUpgrades),
      unlockedShips: Array.from(this.unlockedShips),
      activeShipId: this.activeShipId,
      visitedPlanets: Array.from(this.visitedPlanets),
      baseCountOnPlanet: this.placedBases.filter((b) => b.planetId === this.activeSurface.planetId).length,
    });
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.frameCount++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.frameCount / this.fpsAccum);
      this.frameCount = 0;
      this.fpsAccum = 0;
    }

    this.sunMaterial.uniforms.uTime.value = elapsed;

    if (this.spaceGroup.visible) {
      this.earthGroup.rotation.y += dt * 0.014;
      this.earthClouds.rotation.y += dt * 0.022;
      this.moonGroup.rotation.y += dt * 0.01;
      this.stationGroup.rotation.z += dt * 0.14;
      if (this.dynamicPlanetMesh) this.dynamicPlanetMesh.rotation.y += dt * 0.015;
    }

    if (this.mode === 'main-menu') {
      this.audio.updateEngineHum(false, 0);
      this.playerShip.update(elapsed, 0.45);
      this.playerShip.group.position.y = 1.5 + Math.sin(elapsed * 0.9) * 0.14;
      const drift = Math.sin(elapsed * 0.14) * 0.18;
      this.camera.position.set(16.5 + Math.sin(drift) * 1.5, 4.2 + Math.cos(drift) * 0.5, 16.5);
      this.camera.lookAt(3.2, 0.8, 0.5);
    } else if (this.mode === 'space-flight') {
      this.updateSpaceFlight(dt, elapsed);
    } else if (this.mode === 'lunar-eva') {
      this.updatePlanetaryEva(dt, elapsed);
    } else if (this.mode === 'solar-map') {
      this.audio.updateEngineHum(false, 0);
      for (const node of this.mapBodies.values()) {
        if (node.data.mapOrbitRadius > 0) {
          node.angle += dt * node.data.orbitSpeed * 0.45;
          node.pivot.position.set(Math.cos(node.angle) * node.data.mapOrbitRadius, 0, Math.sin(node.angle) * node.data.mapOrbitRadius);
        }
        node.mesh.rotation.y += dt * 0.25;
      }
      this.anomalyRing.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.45);

      const target = new THREE.Vector3();
      this.mapBodies.get(this.selectedMapBodyId)?.pivot.getWorldPosition(target);
      this.camera.position.set(
        target.x + this.mapDist * Math.cos(this.mapPitch) * Math.sin(this.mapYaw),
        target.y + this.mapDist * Math.sin(this.mapPitch),
        target.z + this.mapDist * Math.cos(this.mapPitch) * Math.cos(this.mapYaw)
      );
      this.camera.lookAt(target);
    }

    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.1) {
      this.telemetryAccum = 0;
      this.emitTelemetry();
    }

    this.renderer.render(this.scene, this.camera);
  };
}
