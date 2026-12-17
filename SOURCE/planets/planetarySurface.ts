import * as THREE from 'three';
import { createHeliosSpacecraft, ShipModelHandle, isDesktopApp } from '../spacecraft/shipBuilder';
import { createSolarisAstronaut, AstronautHandle } from '../player/astronautBuilder';
import { createScannerWaveMaterial, createAtmosphereMaterial, createSunMaterial } from './shaders';
import { createEarthTextures, createBandedPlanetTexture, createRingTexture } from './proceduralTextures';
import { createLunarRegolithTextures, createSpacecraftHullTextures, createSolarPanelTexture } from './detailTextures';
import { BASE_MODULES, BaseModuleSpec } from '../resources/craftingAndShips';

export interface SurfaceCollider {
  id: string;
  x: number;
  z: number;
  baseY: number;
  radius: number;
  height: number;
  active: boolean;
}

export interface ResourceNode {
  id: string;
  name: string;
  resourceKey: string;
  amount: number;
  category: 'resource' | 'isotope' | 'anomaly';
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface PlacedBaseRecord {
  id: string;
  planetId: string;
  moduleId: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface PlanetBiomeConfig {
  id: string;
  landingZoneName: string;
  skyColor: number;
  fogColor: number | null;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  gravityScale: number; // Game gravity acceleration (Moon ~ 4.8, Earth ~ 14, Mars ~ 8.2)
  temperatureLabel: string;
  radiationLabel: string;
  hazardRequirement?: 'suit-thermal' | 'suit-radiation' | 'suit-pressure';
  terrainTint: [number, number, number];
  rockColor: number;
  heightAmp: number;
  ridgeStyle: 'cratered' | 'canyon' | 'ice' | 'volcanic' | 'dunes' | 'alpine';
  liquidLevel?: number;
  liquidColor?: number;
  liquidEmissive?: number;
  hasGeysers?: boolean;
  skyFeature?: 'earthrise' | 'jupiter' | 'saturn' | 'neptune' | 'huge-sun' | 'phobos';
  outpostName: string;
  outpostLog: string;
  isAlienMonolith?: boolean;
  deposits: Array<{
    name: string;
    resourceKey: string;
    amount: number;
    category: 'resource' | 'isotope' | 'anomaly';
    hex: number;
  }>;
}

export const PLANET_BIOMES: Record<string, PlanetBiomeConfig> = {
  moon: {
    id: 'moon',
    landingZoneName: 'LUNA // LZ-01 SHACKLETON RIM',
    skyColor: 0x02040a,
    fogColor: null,
    fogDensity: 0,
    sunColor: 0xfff9ee,
    sunIntensity: 3.15,
    hemiSky: 0x4c78a8,
    hemiGround: 0x16181e,
    gravityScale: 4.8,
    temperatureLabel: '-173 °C (VACUUM)',
    radiationLabel: '0.42 mSv/h (MOD)',
    terrainTint: [0.82, 0.84, 0.87],
    rockColor: 0x73777f,
    heightAmp: 1.0,
    ridgeStyle: 'cratered',
    skyFeature: 'earthrise',
    outpostName: 'SHACKLETON OUTPOST',
    outpostLog: 'Shackleton Log #2347-B: "Earth relays went dead simultaneously. Our deep-space dish locked onto a repeating geometric pulse beyond Neptune..."',
    deposits: [
      { name: 'Helium-3 Vein', resourceKey: 'Helium-3', amount: 4, category: 'isotope', hex: 0x5ce1ff },
      { name: 'Regolith Iron Ore', resourceKey: 'Iron', amount: 14, category: 'resource', hex: 0xffb347 },
      { name: 'Shadowed Water Ice', resourceKey: 'Water Ice', amount: 10, category: 'resource', hex: 0x8aeaff },
      { name: 'Ilmenite Titanium', resourceKey: 'Titanium', amount: 8, category: 'resource', hex: 0x9ec5ff },
      { name: 'Ancient Lunar Relic', resourceKey: 'Alien Shard', amount: 1, category: 'anomaly', hex: 0xb388ff },
    ],
  },
  earth: {
    id: 'earth',
    landingZoneName: 'EARTH // NEW GENEVA LAUNCH COMPLEX',
    skyColor: 0x3b7bc4,
    fogColor: 0x6ba2d9,
    fogDensity: 0.0045,
    sunColor: 0xfff8e8,
    sunIntensity: 2.9,
    hemiSky: 0x8bc6ff,
    hemiGround: 0x2d4a2e,
    gravityScale: 12.5,
    temperatureLabel: '+15 °C (BREATHABLE)',
    radiationLabel: '0.01 mSv/h (SAFE)',
    terrainTint: [0.42, 0.66, 0.44],
    rockColor: 0x5e6569,
    heightAmp: 1.25,
    ridgeStyle: 'alpine',
    liquidLevel: -0.9,
    liquidColor: 0x16558f,
    outpostName: 'EARTH CENTRAL RELAY',
    outpostLog: 'Earth Relay Final Tape: "Evacuation was not ordered. Every citizen vanished in a single harmonic flash matching the signal from Pluto’s Kuiper sector."',
    deposits: [
      { name: 'Salvaged Titanium', resourceKey: 'Titanium', amount: 10, category: 'resource', hex: 0x9ec5ff },
      { name: 'Alloy Iron Scrap', resourceKey: 'Iron', amount: 16, category: 'resource', hex: 0xffb347 },
      { name: 'Silicon Core Bank', resourceKey: 'Silicon', amount: 12, category: 'resource', hex: 0x5ce1ff },
      { name: 'Aluminum Struts', resourceKey: 'Aluminum', amount: 12, category: 'resource', hex: 0xd9e4f0 },
      { name: 'Resonance Crystal', resourceKey: 'Alien Shard', amount: 1, category: 'anomaly', hex: 0xb388ff },
    ],
  },
  mars: {
    id: 'mars',
    landingZoneName: 'MARS // VALLES MARINERIS COLONY',
    skyColor: 0x8f4e34,
    fogColor: 0xa65c3c,
    fogDensity: 0.0085,
    sunColor: 0xffd7b3,
    sunIntensity: 2.65,
    hemiSky: 0xd47d57,
    hemiGround: 0x452216,
    gravityScale: 7.4,
    temperatureLabel: '-63 °C (THIN CO₂)',
    radiationLabel: '0.68 mSv/h (MOD)',
    terrainTint: [0.92, 0.47, 0.31],
    rockColor: 0x7d3d28,
    heightAmp: 1.65,
    ridgeStyle: 'canyon',
    skyFeature: 'phobos',
    outpostName: 'MARINERIS HAB DOME',
    outpostLog: 'Mars Colony Log #88: "Subsurface radar beneath Olympus Mons uncovered a 3-kilometer metallic chamber older than Mars’s dried oceans."',
    deposits: [
      { name: 'Martian Hematite', resourceKey: 'Iron', amount: 18, category: 'resource', hex: 0xff7b47 },
      { name: 'Canyon Silicon', resourceKey: 'Silicon', amount: 12, category: 'resource', hex: 0x5ce1ff },
      { name: 'Permafrost Ice', resourceKey: 'Water Ice', amount: 10, category: 'resource', hex: 0x8aeaff },
      { name: 'Copper Ore Vein', resourceKey: 'Copper', amount: 10, category: 'resource', hex: 0xf09348 },
      { name: 'Buried Obelisk Fragment', resourceKey: 'Alien Shard', amount: 1, category: 'anomaly', hex: 0xb388ff },
    ],
  },
  mercury: {
    id: 'mercury',
    landingZoneName: 'MERCURY // CALORIS SOLAR ARRAY',
    skyColor: 0x050304,
    fogColor: null,
    fogDensity: 0,
    sunColor: 0xfff0c2,
    sunIntensity: 4.1,
    hemiSky: 0x8a6d52,
    hemiGround: 0x1c1714,
    gravityScale: 7.2,
    temperatureLabel: '+420 °C (EXTREME)',
    radiationLabel: '2.8 mSv/h (HIGH)',
    hazardRequirement: 'suit-thermal',
    terrainTint: [0.68, 0.63, 0.58],
    rockColor: 0x57524c,
    heightAmp: 1.4,
    ridgeStyle: 'cratered',
    skyFeature: 'huge-sun',
    outpostName: 'HELIOS SOLAR VAULT',
    outpostLog: 'Mercury Vault Log: "The Sun’s magnetic storms are being modulated artificially—someone built a solar siphon beneath Caloris Basin."',
    deposits: [
      { name: 'Dense Titanium Core', resourceKey: 'Titanium', amount: 14, category: 'resource', hex: 0x9ec5ff },
      { name: 'Nickel-Iron Meteorite', resourceKey: 'Iron', amount: 20, category: 'resource', hex: 0xffb347 },
      { name: 'Solar-Fused Silicon', resourceKey: 'Silicon', amount: 12, category: 'resource', hex: 0xffe082 },
      { name: 'Aluminum Alloy', resourceKey: 'Aluminum', amount: 10, category: 'resource', hex: 0xd4dde8 },
    ],
  },
  venus: {
    id: 'venus',
    landingZoneName: 'VENUS // MAXWELL VOLCANIC RIDGE',
    skyColor: 0xa86f23,
    fogColor: 0xc28632,
    fogDensity: 0.015,
    sunColor: 0xffd27d,
    sunIntensity: 2.2,
    hemiSky: 0xe3a84f,
    hemiGround: 0x3b220c,
    gravityScale: 11.4,
    temperatureLabel: '+465 °C (92 BAR CO₂)',
    radiationLabel: '0.12 mSv/h (LOW)',
    hazardRequirement: 'suit-pressure',
    terrainTint: [0.84, 0.58, 0.28],
    rockColor: 0x4d3520,
    heightAmp: 1.5,
    ridgeStyle: 'volcanic',
    liquidLevel: -1.1,
    liquidColor: 0xff5511,
    liquidEmissive: 0xcc3300,
    outpostName: 'CLOUD-DECK RELAY POD',
    outpostLog: 'Venus Aerostat Log: "Descending probes found geometrically carved basalt arches beneath the sulfur clouds."',
    deposits: [
      { name: 'Sulfur Crystal Spire', resourceKey: 'Sulfur', amount: 14, category: 'resource', hex: 0xffe44d },
      { name: 'Volcanic Carbon', resourceKey: 'Carbon', amount: 12, category: 'resource', hex: 0x90a4ae },
      { name: 'Pressure-Forged Titanium', resourceKey: 'Titanium', amount: 10, category: 'resource', hex: 0x9ec5ff },
      { name: 'Venusian Anomaly Core', resourceKey: 'Alien Shard', amount: 1, category: 'anomaly', hex: 0xb388ff },
    ],
  },
  ceres: {
    id: 'ceres',
    landingZoneName: 'CERES // OCCATOR BRINE CRATER',
    skyColor: 0x03050a,
    fogColor: null,
    fogDensity: 0,
    sunColor: 0xfff5e0,
    sunIntensity: 2.3,
    hemiSky: 0x45556e,
    hemiGround: 0x181a1f,
    gravityScale: 2.1,
    temperatureLabel: '-105 °C (VACUUM)',
    radiationLabel: '0.35 mSv/h (MOD)',
    terrainTint: [0.64, 0.64, 0.66],
    rockColor: 0x585a60,
    heightAmp: 1.15,
    ridgeStyle: 'cratered',
    outpostName: 'OCCATOR REFINERY',
    outpostLog: 'Ceres Dock Log: "All automated belt freighters halted mid-route on 2347.11.04 and pointed their antennas toward Neptune."',
    deposits: [
      { name: 'Occator Brine Ice', resourceKey: 'Water Ice', amount: 16, category: 'resource', hex: 0x8aeaff },
      { name: 'Belt Carbonates', resourceKey: 'Carbon', amount: 12, category: 'resource', hex: 0x90a4ae },
      { name: 'Asteroid Iron', resourceKey: 'Iron', amount: 16, category: 'resource', hex: 0xffb347 },
      { name: 'Refined Copper', resourceKey: 'Copper', amount: 10, category: 'resource', hex: 0xf09348 },
    ],
  },
  io: {
    id: 'io',
    landingZoneName: 'IO // LOKI PATERA CALDERA',
    skyColor: 0x0a0704,
    fogColor: 0x2e1f0e,
    fogDensity: 0.005,
    sunColor: 0xffe4a8,
    sunIntensity: 2.5,
    hemiSky: 0x9e7d3c,
    hemiGround: 0x2b1808,
    gravityScale: 5.0,
    temperatureLabel: '-143 °C / LAVA +1,600 °C',
    radiationLabel: '4.6 mSv/h (EXTREME)',
    hazardRequirement: 'suit-radiation',
    terrainTint: [0.92, 0.82, 0.34],
    rockColor: 0x736026,
    heightAmp: 1.5,
    ridgeStyle: 'volcanic',
    liquidLevel: -0.95,
    liquidColor: 0xff6200,
    liquidEmissive: 0xff4400,
    skyFeature: 'jupiter',
    outpostName: 'GEOTHERMAL RIG-04',
    outpostLog: 'Io Geothermal Log: "Tidal heating powers the entire Jovian grid—yet every receiver station on Europa just went dark."',
    deposits: [
      { name: 'Volcanic Sulfur', resourceKey: 'Sulfur', amount: 18, category: 'resource', hex: 0xffe44d },
      { name: 'Silicate Crust', resourceKey: 'Silicon', amount: 12, category: 'resource', hex: 0x5ce1ff },
      { name: 'Rare Mantle Titanium', resourceKey: 'Titanium', amount: 10, category: 'resource', hex: 0x9ec5ff },
    ],
  },
  europa: {
    id: 'europa',
    landingZoneName: 'EUROPA // CONAMARA ICE CHAOS',
    skyColor: 0x030710,
    fogColor: 0x0d1c2e,
    fogDensity: 0.0035,
    sunColor: 0xeaf4ff,
    sunIntensity: 2.4,
    hemiSky: 0x6ea8d9,
    hemiGround: 0x162638,
    gravityScale: 4.3,
    temperatureLabel: '-160 °C (ICE CRUST)',
    radiationLabel: '3.4 mSv/h (EXTREME)',
    hazardRequirement: 'suit-radiation',
    terrainTint: [0.76, 0.88, 0.96],
    rockColor: 0x6f94b0,
    heightAmp: 1.25,
    ridgeStyle: 'ice',
    liquidLevel: -1.15,
    liquidColor: 0x00a8e8,
    liquidEmissive: 0x004e7c,
    skyFeature: 'jupiter',
    outpostName: 'CONAMARA ICE DRILL',
    outpostLog: 'Europa Bio-Log #19: "Our under-ice sonar pinged bioluminescent organisms—and a vast artificial archway resting on the abyssal floor."',
    deposits: [
      { name: 'Pure Abyssal Ice', resourceKey: 'Water Ice', amount: 18, category: 'resource', hex: 0x8aeaff },
      { name: 'Subsurface Organics', resourceKey: 'Carbon', amount: 14, category: 'resource', hex: 0x4dff9b },
      { name: 'Cryo-Helium Pocket', resourceKey: 'Helium-3', amount: 4, category: 'isotope', hex: 0x5ce1ff },
      { name: 'Abyssal Alien Shard', resourceKey: 'Alien Shard', amount: 1, category: 'anomaly', hex: 0xb388ff },
    ],
  },
  ganymede: {
    id: 'ganymede',
    landingZoneName: 'GANYMEDE // GALILEO VAULT',
    skyColor: 0x03060c,
    fogColor: null,
    fogDensity: 0,
    sunColor: 0xf2f4ff,
    sunIntensity: 2.2,
    hemiSky: 0x5a718c,
    hemiGround: 0x1d2026,
    gravityScale: 4.5,
    temperatureLabel: '-163 °C (ICY)',
    radiationLabel: '0.85 mSv/h (MOD)',
    terrainTint: [0.68, 0.67, 0.65],
    rockColor: 0x5c5b59,
    heightAmp: 1.2,
    ridgeStyle: 'cratered',
    skyFeature: 'jupiter',
    outpostName: 'GALILEO ARCHIVE',
    outpostLog: 'Ganymede Archive: "Our magnetosphere shielded the vault long enough to decode the Beyond-Neptune coordinates: Pluto Sector 042."',
    deposits: [
      { name: 'Glacial Water Ice', resourceKey: 'Water Ice', amount: 14, category: 'resource', hex: 0x8aeaff },
      { name: 'Silicate Regolith', resourceKey: 'Silicon', amount: 12, category: 'resource', hex: 0x5ce1ff },
      { name: 'Vault Aluminum', resourceKey: 'Aluminum', amount: 12, category: 'resource', hex: 0xd4dde8 },
    ],
  },
  callisto: {
    id: 'callisto',
    landingZoneName: 'CALLISTO // VALHALLA BASIN',
    skyColor: 0x03050a,
    fogColor: null,
    fogDensity: 0,
    sunColor: 0xf0eee8,
    sunIntensity: 2.1,
    hemiSky: 0x4f5661,
    hemiGround: 0x181716,
    gravityScale: 4.2,
    temperatureLabel: '-139 °C (VACUUM)',
    radiationLabel: '0.20 mSv/h (LOW)',
    terrainTint: [0.56, 0.52, 0.48],
    rockColor: 0x4d4843,
    heightAmp: 1.35,
    ridgeStyle: 'cratered',
    skyFeature: 'jupiter',
    outpostName: 'VALHALLA RELAY',
    outpostLog: 'Callisto Relay: "Deep-space beacon traffic jumped 10,000% from Saturn and Neptune right before the silence."',
    deposits: [
      { name: 'Ancient Iron Vein', resourceKey: 'Iron', amount: 16, category: 'resource', hex: 0xffb347 },
      { name: 'Valhalla Ice', resourceKey: 'Water Ice', amount: 12, category: 'resource', hex: 0x8aeaff },
      { name: 'Carbonaceous Dust', resourceKey: 'Carbon', amount: 12, category: 'resource', hex: 0x90a4ae },
    ],
  },
  titan: {
    id: 'titan',
    landingZoneName: 'TITAN // KRAKEN MARE SHORE',
    skyColor: 0x9e6728,
    fogColor: 0xb8782e,
    fogDensity: 0.013,
    sunColor: 0xffcc80,
    sunIntensity: 1.9,
    hemiSky: 0xd99b43,
    hemiGround: 0x33200c,
    gravityScale: 4.4,
    temperatureLabel: '-179 °C (1.45 BAR N₂/CH₄)',
    radiationLabel: '0.08 mSv/h (SAFE)',
    hazardRequirement: 'suit-pressure',
    terrainTint: [0.85, 0.62, 0.34],
    rockColor: 0x5c3e1e,
    heightAmp: 1.1,
    ridgeStyle: 'dunes',
    liquidLevel: -0.75,
    liquidColor: 0x121b24,
    skyFeature: 'saturn',
    outpostName: 'KRAKEN MARE BASE',
    outpostLog: 'Titan Methane Lab: "The hydrocarbon lakes are resonating with sub-audible acoustic waves synchronized to Enceladus’s geysers."',
    deposits: [
      { name: 'Hydrocarbon Carbon', resourceKey: 'Carbon', amount: 16, category: 'resource', hex: 0x4dff9b },
      { name: 'Cryo-Water Bedrock', resourceKey: 'Water Ice', amount: 12, category: 'resource', hex: 0x8aeaff },
      { name: 'Helium-3 Collector', resourceKey: 'Helium-3', amount: 5, category: 'isotope', hex: 0x5ce1ff },
      { name: 'Titanian Relic', resourceKey: 'Alien Shard', amount: 1, category: 'anomaly', hex: 0xb388ff },
    ],
  },
  enceladus: {
    id: 'enceladus',
    landingZoneName: 'ENCELADUS // TIGER STRIPE RIFT',
    skyColor: 0x02060f,
    fogColor: 0x0c1b2e,
    fogDensity: 0.003,
    sunColor: 0xf2f8ff,
    sunIntensity: 2.3,
    hemiSky: 0x7cb8e8,
    hemiGround: 0x1f2d3d,
    gravityScale: 1.9,
    temperatureLabel: '-198 °C (CRYO-GEYSERS)',
    radiationLabel: '0.55 mSv/h (MOD)',
    terrainTint: [0.9, 0.95, 1.0],
    rockColor: 0x8fb4d1,
    heightAmp: 1.3,
    ridgeStyle: 'ice',
    hasGeysers: true,
    skyFeature: 'saturn',
    outpostName: 'TIGER STRIPE PROBE',
    outpostLog: 'Enceladus Probe: "Cryovolcanic plumes carry complex amino chains—and microscopic metallic glyphs of unknown origin."',
    deposits: [
      { name: 'Plume Crystal Ice', resourceKey: 'Water Ice', amount: 18, category: 'resource', hex: 0x8aeaff },
      { name: 'Organic Plume Core', resourceKey: 'Carbon', amount: 12, category: 'resource', hex: 0x4dff9b },
      { name: 'Harmonic Alien Shard', resourceKey: 'Alien Shard', amount: 1, category: 'anomaly', hex: 0xb388ff },
    ],
  },
  triton: {
    id: 'triton',
    landingZoneName: 'TRITON // DEEP-SPACE LISTENING POST',
    skyColor: 0x020512,
    fogColor: 0x0a1329,
    fogDensity: 0.003,
    sunColor: 0xdce8ff,
    sunIntensity: 1.9,
    hemiSky: 0x5a7ec2,
    hemiGround: 0x1d1a24,
    gravityScale: 3.1,
    temperatureLabel: '-235 °C (NITROGEN ICE)',
    radiationLabel: '0.45 mSv/h (MOD)',
    hazardRequirement: 'suit-thermal',
    terrainTint: [0.84, 0.76, 0.82],
    rockColor: 0x6e606b,
    heightAmp: 1.35,
    ridgeStyle: 'ice',
    hasGeysers: true,
    skyFeature: 'neptune',
    outpostName: 'TRITON LISTENING POST',
    outpostLog: 'Triton Final Intercept: "The signal is not a weapon—it is a beacon. An ancient Solar System caretaker has awakened on Pluto. Go to Pluto."',
    deposits: [
      { name: 'Nitrogen-Water Ice', resourceKey: 'Water Ice', amount: 14, category: 'resource', hex: 0x8aeaff },
      { name: 'Cryo-Titanium', resourceKey: 'Titanium', amount: 12, category: 'resource', hex: 0x9ec5ff },
      { name: 'Helium-3 Reserve', resourceKey: 'Helium-3', amount: 5, category: 'isotope', hex: 0x5ce1ff },
      { name: 'Neptunian Signal Shard', resourceKey: 'Alien Shard', amount: 1, category: 'anomaly', hex: 0xb388ff },
    ],
  },
  pluto: {
    id: 'pluto',
    landingZoneName: 'PLUTO // SPUTNIK PLANITIA MONOLITH',
    skyColor: 0x02030a,
    fogColor: 0x0c0a1c,
    fogDensity: 0.0035,
    sunColor: 0xd8dfff,
    sunIntensity: 1.75,
    hemiSky: 0x6a5ba8,
    hemiGround: 0x161421,
    gravityScale: 2.7,
    temperatureLabel: '-229 °C (KUIPER EDGE)',
    radiationLabel: '0.30 mSv/h (LOW)',
    hazardRequirement: 'suit-thermal',
    terrainTint: [0.78, 0.72, 0.72],
    rockColor: 0x5e5459,
    heightAmp: 1.75,
    ridgeStyle: 'alpine',
    isAlienMonolith: true,
    outpostName: 'ANCIENT KUIPER MONOLITH',
    outpostLog: 'THE TRUTH OF SOLARIS: "Humanity was not destroyed—an ancient Solar civilization detected an incoming cosmic cataclysm and shifted Earth’s population into a protective stasis fold. The Monolith awaits your activation key to bring humanity home."',
    deposits: [
      { name: 'Ancient Monolith Shard', resourceKey: 'Alien Shard', amount: 2, category: 'anomaly', hex: 0xb388ff },
      { name: 'Kuiper Water Ice', resourceKey: 'Water Ice', amount: 16, category: 'resource', hex: 0x8aeaff },
      { name: 'Deep-Space Helium-3', resourceKey: 'Helium-3', amount: 6, category: 'isotope', hex: 0x5ce1ff },
      { name: 'Exotic Titanium', resourceKey: 'Titanium', amount: 12, category: 'resource', hex: 0x9ec5ff },
    ],
  },
};

export interface PlanetarySurfaceHandle {
  planetId: string;
  biome: PlanetBiomeConfig;
  group: THREE.Group;
  astronaut: AstronautHandle;
  landedShip: ShipModelHandle;
  shipBoardPosition: THREE.Vector3;
  outpostPosition: THREE.Vector3;
  resourceNodes: ResourceNode[];
  colliders: SurfaceCollider[];
  getHeight: (x: number, z: number) => number;
  triggerScan: () => void;
  collectNode: (id: string) => ResourceNode | null;
  placeBaseModule: (record: PlacedBaseRecord) => void;
  update: (time: number, dt: number, walkSpeed?: number, jetpackActive?: boolean) => void;
}

export function createPlanetarySurface(planetId: string): PlanetarySurfaceHandle {
  const biome = PLANET_BIOMES[planetId] ?? PLANET_BIOMES.moon;
  const group = new THREE.Group();
  const desktop = isDesktopApp();
  const colliders: SurfaceCollider[] = [];

  // Lighting tailored to this world's Sun distance & atmosphere
  const sun = new THREE.DirectionalLight(biome.sunColor, biome.sunIntensity);
  sun.position.set(42, 34, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(desktop ? 2048 : 1024, desktop ? 2048 : 1024);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 150;
  sun.shadow.camera.left = -42;
  sun.shadow.camera.right = 42;
  sun.shadow.camera.top = 42;
  sun.shadow.camera.bottom = -42;
  group.add(sun);
  group.add(new THREE.HemisphereLight(biome.hemiSky, biome.hemiGround, 0.42));

  // World-specific procedural height function
  const seed = planetId.split('').reduce((acc, c) => acc + c.charCodeAt(0) * 13, 0);
  const getHeight = (x: number, z: number): number => {
    let h = 0;
    const s = seed * 0.01;
    if (biome.ridgeStyle === 'canyon') {
      h = Math.sin(x * 0.055 + s) * 2.1 + Math.abs(Math.cos(z * 0.045 - s)) * 1.8 - 1.2;
    } else if (biome.ridgeStyle === 'dunes') {
      h = Math.sin(x * 0.08 + z * 0.03 + s) * 1.3 + Math.cos(z * 0.07) * 0.65;
    } else if (biome.ridgeStyle === 'alpine') {
      h = Math.abs(Math.sin(x * 0.05 + s) * Math.cos(z * 0.05)) * 3.8 - 1.0;
    } else if (biome.ridgeStyle === 'ice') {
      h = Math.sin(x * 0.06 + s) * Math.cos(z * 0.06) * 1.6 + Math.sin(x * 0.18) * 0.35;
    } else {
      h = Math.sin(x * 0.045 + s) * Math.cos(z * 0.045) * 1.4 + Math.sin(x * 0.11 + 1.2) * Math.sin(z * 0.09) * 0.55;
      const craters: [number, number, number, number][] = [
        [-18, -22, 11, 2.4],
        [22, -16, 14, 2.8],
        [4, -36, 17, 3.2],
        [-26, 14, 12, 2.2],
        [26, 20, 10, 1.9],
      ];
      for (const [cx, cz, r, depth] of craters) {
        const d = Math.hypot(x - cx, z - cz);
        if (d < r * 1.35) {
          const t = d / r;
          h += t < 1 ? -(1 - t * t) * depth : Math.pow(1 - (t - 1) / 0.35, 2) * depth * 0.38;
        }
      }
    }
    const centerDist = Math.hypot(x, z);
    const flatFactor = THREE.MathUtils.smoothstep(centerDist, 4.5, 14.5);
    return h * biome.heightAmp * flatFactor;
  };

  // Terrain mesh
  const size = 180;
  const segs = desktop ? 132 : 96;
  const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const [tr, tg, tb] = biome.terrainTint;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getHeight(x, z);
    pos.setY(i, y);

    const shade = THREE.MathUtils.clamp(0.75 + y * 0.055 + Math.sin(x * 0.45 + z * 0.35) * 0.04, 0.42, 1.05);
    colors[i * 3] = Math.min(1, shade * tr);
    colors[i * 3 + 1] = Math.min(1, shade * tg);
    colors[i * 3 + 2] = Math.min(1, shade * tb);
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const regolithTex = createLunarRegolithTextures(desktop ? 1024 : 512);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: regolithTex.map,
    bumpMap: regolithTex.bumpMap,
    bumpScale: 0.12,
    roughnessMap: regolithTex.roughnessMap,
    vertexColors: true,
    roughness: biome.ridgeStyle === 'ice' ? 0.38 : 0.92,
    metalness: biome.ridgeStyle === 'ice' ? 0.15 : 0.05,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Optional liquid plane (Titan methane lakes, Venus/Io lava, Europa subsurface fissures, Earth water)
  if (biome.liquidLevel !== undefined && biome.liquidColor !== undefined) {
    const liq = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshStandardMaterial({
        color: biome.liquidColor,
        emissive: biome.liquidEmissive ?? 0x000000,
        emissiveIntensity: biome.liquidEmissive ? 0.85 : 0,
        roughness: 0.12,
        metalness: 0.5,
      })
    );
    liq.rotation.x = -Math.PI / 2;
    liq.position.y = biome.liquidLevel;
    group.add(liq);
  }

  // Instanced boulders with solid 3D colliders
  const rockGeo = new THREE.DodecahedronGeometry(0.55, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: biome.rockColor,
    bumpMap: regolithTex.bumpMap,
    bumpScale: 0.08,
    roughness: biome.ridgeStyle === 'ice' ? 0.42 : 0.9,
    metalness: 0.08,
  });
  const rockCount = desktop ? 190 : 130;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockCount; i++) {
    const angle = i * 2.39996 + seed;
    const dist = 6.2 + ((i * 19.3) % 64);
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    const ry = getHeight(rx, rz);
    const s = 0.28 + ((i * 7.1) % 1.45);
    dummy.position.set(rx, ry + s * 0.22, rz);
    dummy.rotation.set(i * 0.5, i * 1.1, i * 0.3);
    dummy.scale.set(s * 1.2, s * 0.72, s);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);

    colliders.push({
      id: `rock-${i}`,
      x: rx,
      z: rz,
      baseY: ry,
      radius: s * 0.58,
      height: s * 0.62,
      active: true,
    });
  }
  group.add(rocks);

  // Optional cryovolcanic geysers (Enceladus, Triton)
  const geyserPlumes: THREE.Mesh[] = [];
  if (biome.hasGeysers) {
    const gMat = new THREE.MeshBasicMaterial({
      color: 0xc2ecff,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const gSpots: [number, number][] = [
      [-18, -14],
      [20, -24],
      [-14, 18],
    ];
    for (const [gx, gz] of gSpots) {
      const plume = new THREE.Mesh(new THREE.ConeGeometry(2.2, 24, 12, 1, true), gMat);
      plume.rotation.x = Math.PI;
      plume.position.set(gx, getHeight(gx, gz) + 12, gz);
      group.add(plume);
      geyserPlumes.push(plume);
    }
  }

  // Landed ISV Helios-IV spacecraft + multi-part solid colliders
  const landedShip = createHeliosSpacecraft(true);
  const shipX = -6.2;
  const shipZ = -5.5;
  const shipY = getHeight(shipX, shipZ);
  landedShip.group.position.set(shipX, shipY + 1.62, shipZ);
  landedShip.group.rotation.y = 0.65;
  group.add(landedShip.group);
  const shipBoardPosition = new THREE.Vector3(shipX + 3.2, shipY, shipZ + 3.0);

  const cosS = Math.cos(0.65);
  const sinS = Math.sin(0.65);
  const shipParts: Array<[number, number, number, number]> = [
    [0, 0, 1.45, 2.75],
    [0, 2.2, 1.05, 2.35],
    [0, -1.9, 1.35, 2.55],
    [-2.05, -0.85, 1.15, 2.1],
    [2.05, -0.85, 1.15, 2.1],
  ];
  shipParts.forEach(([lx, lz, rad, ht], idx) => {
    colliders.push({
      id: `ship-${idx}`,
      x: shipX + lx * cosS + lz * sinS,
      z: shipZ - lx * sinS + lz * cosS,
      baseY: shipY,
      radius: rad,
      height: ht,
      active: true,
    });
  });

  // Outpost Dome OR Ancient Alien Monolith (Pluto)
  const outpostGroup = new THREE.Group();
  const outX = 11.5;
  const outZ = -13.5;
  const outY = getHeight(outX, outZ);
  outpostGroup.position.set(outX, outY, outZ);
  const outpostPosition = new THREE.Vector3(outX, outY, outZ);

  let beaconMesh: THREE.Mesh;
  let beaconLight: THREE.PointLight;

  if (biome.isAlienMonolith) {
    // Towering obsidian-violet Ancient Alien Monolith on Pluto
    const monoMat = new THREE.MeshStandardMaterial({
      color: 0x181326,
      emissive: 0x4c2499,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.85,
    });
    const monolith = new THREE.Mesh(new THREE.BoxGeometry(2.6, 11.5, 1.2), monoMat);
    monolith.position.y = 5.75;
    monolith.castShadow = true;
    outpostGroup.add(monolith);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(3.8, 0.14, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0xb388ff })
    );
    halo.position.y = 6.2;
    outpostGroup.add(halo);

    beaconMesh = halo;
    beaconLight = new THREE.PointLight(0xb388ff, 4.5, 28);
    beaconLight.position.set(0, 6.2, 0);
    outpostGroup.add(beaconLight);

    colliders.push({ id: 'outpost-monolith', x: outX, z: outZ, baseY: outY, radius: 2.1, height: 11.5, active: true });
  } else {
    const hullTex = createSpacecraftHullTextures(512);
    const solarTex = createSolarPanelTexture(512);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(3.3, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ map: hullTex.map, bumpMap: hullTex.bumpMap, bumpScale: 0.04, roughness: 0.45, metalness: 0.48 })
    );
    dome.castShadow = true;
    dome.receiveShadow = true;
    outpostGroup.add(dome);

    const windowGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(3.26, 3.26, 0.35, 24, 1, true, -0.6, 1.2),
      new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    windowGlow.position.y = 1.15;
    outpostGroup.add(windowGlow);

    const airlock = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.7, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x344154, roughness: 0.5, metalness: 0.6 })
    );
    airlock.position.set(-2.5, 0.85, 1.5);
    airlock.rotation.y = 0.5;
    outpostGroup.add(airlock);

    const solarPanelMat = new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.25, metalness: 0.7 });
    for (const s of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 1.4), solarPanelMat);
      panel.position.set(s * 5.2, 1.1, -1.6);
      panel.rotation.x = 0.35;
      outpostGroup.add(panel);
    }

    const commMast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5.4, 8), new THREE.MeshStandardMaterial({ color: 0x5c697a, metalness: 0.7 }));
    commMast.position.set(2.2, 2.7, -1.2);
    outpostGroup.add(commMast);

    beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
    beaconMesh.position.set(2.2, 5.45, -1.2);
    outpostGroup.add(beaconMesh);

    beaconLight = new THREE.PointLight(0xffb347, 2.8, 18);
    beaconLight.position.set(2.2, 5.45, -1.2);
    outpostGroup.add(beaconLight);

    colliders.push(
      { id: 'outpost-dome', x: outX, z: outZ, baseY: outY, radius: 3.35, height: 3.3, active: true },
      { id: 'outpost-airlock', x: outX - 2.5, z: outZ + 1.5, baseY: outY, radius: 1.35, height: 1.8, active: true },
      { id: 'outpost-solar-l', x: outX - 5.2, z: outZ - 1.6, baseY: outY, radius: 1.45, height: 1.5, active: true },
      { id: 'outpost-solar-r', x: outX + 5.2, z: outZ - 1.6, baseY: outY, radius: 1.45, height: 1.5, active: true }
    );
  }
  group.add(outpostGroup);

  // Iconic Sky Feature (Earthrise, Jupiter, Ringed Saturn, Neptune, Huge Sun, Phobos)
  let skyRotator: THREE.Object3D | null = null;
  if (biome.skyFeature === 'earthrise') {
    const eTex = createEarthTextures();
    const eg = new THREE.Group();
    eg.position.set(-22, 18.5, -76);
    const em = new THREE.Mesh(new THREE.SphereGeometry(12, 36, 36), new THREE.MeshPhongMaterial({ map: eTex.map, specularMap: eTex.specular, shininess: 18 }));
    em.rotation.y = 2.6;
    eg.add(em, new THREE.Mesh(new THREE.SphereGeometry(12.45, 32, 32), createAtmosphereMaterial(0x5cc8ff, 1.15, 3.2)));
    group.add(eg);
    skyRotator = em;
  } else if (biome.skyFeature === 'jupiter') {
    const jup = new THREE.Mesh(
      new THREE.SphereGeometry(24, 42, 42),
      new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#d8b48e', '#b57b52', '#e4cfb3', '#9d6844'], 101, true), roughness: 0.78 })
    );
    jup.position.set(-28, 28, -82);
    group.add(jup);
    skyRotator = jup;
  } else if (biome.skyFeature === 'saturn') {
    const sg = new THREE.Group();
    sg.position.set(-26, 26, -84);
    const sat = new THREE.Mesh(
      new THREE.SphereGeometry(17, 36, 36),
      new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#e8d7ad', '#cfb887', '#f0e2be'], 202, false), roughness: 0.78 })
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(22, 39, 72),
      new THREE.MeshBasicMaterial({ map: createRingTexture(0xd9c79e), side: THREE.DoubleSide, transparent: true, opacity: 0.82, depthWrite: false })
    );
    ring.rotation.x = Math.PI * 0.42;
    ring.rotation.y = 0.35;
    sg.add(sat, ring);
    group.add(sg);
    skyRotator = sat;
  } else if (biome.skyFeature === 'neptune') {
    const nep = new THREE.Mesh(
      new THREE.SphereGeometry(18, 36, 36),
      new THREE.MeshStandardMaterial({ map: createBandedPlanetTexture(['#3760d1', '#2748b0', '#4c78e8'], 404, false), roughness: 0.65 })
    );
    nep.position.set(-24, 24, -80);
    group.add(nep);
    skyRotator = nep;
  } else if (biome.skyFeature === 'huge-sun') {
    const hugeSun = new THREE.Mesh(new THREE.SphereGeometry(19, 32, 32), createSunMaterial());
    hugeSun.position.set(36, 30, -78);
    group.add(hugeSun);
  } else if (biome.skyFeature === 'phobos') {
    const phobos = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 1), new THREE.MeshStandardMaterial({ color: 0x7c6e65, roughness: 0.95 }));
    phobos.position.set(-22, 26, -68);
    group.add(phobos);
    skyRotator = phobos;
  }

  // Mineable deposits
  const spotOffsets: [number, number][] = [
    [4.8, -3.2],
    [-1.8, 6.2],
    [8.6, 4.1],
    [-10.5, 3.4],
    [7.4, -10.2],
  ];
  const resourceNodes: ResourceNode[] = [];
  const crystals: THREE.Mesh[] = [];
  biome.deposits.forEach((spec, idx) => {
    const [dx, dz] = spotOffsets[idx % spotOffsets.length];
    const dy = getHeight(dx, dz);
    const cMat = new THREE.MeshStandardMaterial({
      color: spec.hex,
      emissive: spec.hex,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      metalness: 0.35,
    });
    const cluster = new THREE.Group();
    cluster.position.set(dx, dy, dz);
    for (let k = 0; k < 4; k++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 + k * 0.05, 0), cMat);
      shard.scale.set(0.68, 1.85, 0.68);
      shard.position.set((k - 1.5) * 0.17, 0.28, (k % 2) * 0.16);
      shard.rotation.z = (k - 1.5) * 0.24;
      cluster.add(shard);
      crystals.push(shard);
    }
    group.add(cluster);

    const nodeId = `${planetId}-node-${idx}`;
    colliders.push({ id: `crystal-${nodeId}`, x: dx, z: dz, baseY: dy, radius: 0.65, height: 0.95, active: true });
    resourceNodes.push({
      id: nodeId,
      name: spec.name,
      resourceKey: spec.resourceKey,
      amount: spec.amount,
      category: spec.category,
      position: new THREE.Vector3(dx, dy, dz),
      mesh: cluster,
      collected: false,
    });
  });

  // Base module placement helper (with solid 3D collider!)
  const placedBaseGroup = new THREE.Group();
  group.add(placedBaseGroup);

  const placeBaseModule = (record: PlacedBaseRecord) => {
    const spec: BaseModuleSpec | undefined = BASE_MODULES.find((m) => m.id === record.moduleId);
    if (!spec) return;
    const y = getHeight(record.x, record.z);
    const mod = new THREE.Group();
    mod.position.set(record.x, y, record.z);
    mod.rotation.y = record.rotationY;

    const mat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.42, metalness: 0.5 });
    if (spec.id === 'hab-pod' || spec.id === 'research-lab') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), mat);
      dome.castShadow = true;
      mod.add(dome);
      const glow = new THREE.Mesh(
        new THREE.TorusGeometry(spec.radius * 0.95, 0.08, 8, 24),
        new THREE.MeshBasicMaterial({ color: spec.id === 'research-lab' ? 0x5ce1ff : 0x4dff9b })
      );
      glow.rotation.x = Math.PI / 2;
      glow.position.y = 0.2;
      mod.add(glow);
    } else if (spec.id === 'comm-relay') {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, spec.height, 10), mat);
      mast.position.y = spec.height / 2;
      mod.add(mast);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), mat);
      dish.position.y = spec.height - 0.4;
      dish.rotation.x = Math.PI * 0.7;
      mod.add(dish);
    } else {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(spec.radius * 0.75, spec.radius * 0.95, spec.height, 12), mat);
      body.position.y = spec.height / 2;
      body.castShadow = true;
      mod.add(body);
    }

    placedBaseGroup.add(mod);
    colliders.push({
      id: `base-${record.id}`,
      x: record.x,
      z: record.z,
      baseY: y,
      radius: spec.radius,
      height: spec.height,
      active: true,
    });
  };

  // Astronaut & 3D scanner wave
  const astronaut = createSolarisAstronaut();
  astronaut.group.position.set(0, getHeight(0, 0), 0);
  group.add(astronaut.group);

  const scanMat = createScannerWaveMaterial();
  const scanPlane = new THREE.Mesh(new THREE.PlaneGeometry(68, 68), scanMat);
  scanPlane.rotation.x = -Math.PI / 2;
  scanPlane.position.y = 0.22;
  group.add(scanPlane);

  let scanProgress = 0;
  let scanning = false;

  const triggerScan = () => {
    scanning = true;
    scanProgress = 0.01;
    scanPlane.position.set(astronaut.group.position.x, astronaut.group.position.y + 0.22, astronaut.group.position.z);
  };

  const collectNode = (id: string): ResourceNode | null => {
    const node = resourceNodes.find((n) => n.id === id && !n.collected);
    if (!node) return null;
    node.collected = true;
    node.mesh.visible = false;
    const col = colliders.find((c) => c.id === `crystal-${id}`);
    if (col) col.active = false;
    return node;
  };

  const update = (time: number, dt: number, walkSpeed = 0, jetpackActive = false) => {
    astronaut.update(time, walkSpeed, jetpackActive);
    landedShip.update(time, 0);
    if (skyRotator) skyRotator.rotation.y += dt * 0.015;

    if (biome.isAlienMonolith) {
      beaconMesh.rotation.y += dt * 0.8;
      beaconMesh.rotation.x = Math.sin(time * 0.7) * 0.4;
    } else {
      const pulse = Math.sin(time * 3.2) > 0.2 ? 1 : 0.15;
      beaconLight.intensity = 2.8 * pulse;
      beaconMesh.scale.setScalar(0.85 + pulse * 0.35);
    }

    for (let i = 0; i < geyserPlumes.length; i++) {
      geyserPlumes[i].scale.set(1 + Math.sin(time * 3 + i) * 0.15, 0.85 + Math.sin(time * 2.2 + i) * 0.2, 1);
    }

    for (let i = 0; i < crystals.length; i++) {
      const m = crystals[i].material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = scanning ? 1.25 : 0.38 + Math.sin(time * 2.5 + i) * 0.15;
    }

    if (scanning) {
      scanProgress += dt * 0.55;
      if (scanProgress >= 1) {
        scanning = false;
        scanProgress = 0;
      }
      scanMat.uniforms.uProgress.value = scanProgress;
    }
  };

  return {
    planetId: biome.id,
    biome,
    group,
    astronaut,
    landedShip,
    shipBoardPosition,
    outpostPosition,
    resourceNodes,
    colliders,
    getHeight,
    triggerScan,
    collectNode,
    placeBaseModule,
    update,
  };
}
