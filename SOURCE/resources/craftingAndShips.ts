export interface CraftingRecipe {
  id: string;
  name: string;
  category: 'consumable' | 'suit' | 'ship';
  description: string;
  cost: Record<string, number>;
  /** Key unlocked in player upgrades, or consumable item added */
  unlockKey?: string;
  yieldItem?: { key: string; amount: number };
}

export interface ShipClassSpec {
  id: string;
  name: string;
  role: 'Scout' | 'Explorer' | 'Hauler' | 'Industrial' | 'Scientific' | 'Interceptor' | 'Advanced';
  description: string;
  speedMult: number;
  fuelEfficiency: number;
  hullMax: number;
  cargoBonus: number;
  accentHex: number;
  unlockCost: Record<string, number>;
}

export interface BaseModuleSpec {
  id: string;
  name: string;
  description: string;
  benefit: string;
  cost: Record<string, number>;
  radius: number;
  height: number;
  color: number;
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'craft-o2',
    name: 'Oxygen Cell',
    category: 'consumable',
    description: 'Pressurized breathing reserve. Restores +50% Suit O₂.',
    cost: { 'Water Ice': 4 },
    yieldItem: { key: 'Oxygen Cell', amount: 1 },
  },
  {
    id: 'craft-energy',
    name: 'Energy Cell',
    category: 'consumable',
    description: 'High-density battery. Restores +60% Jetpack & Suit Energy.',
    cost: { Silicon: 3, Iron: 3 },
    yieldItem: { key: 'Energy Cell', amount: 1 },
  },
  {
    id: 'craft-fuel',
    name: 'Fusion Fuel Pod',
    category: 'consumable',
    description: 'Refined Helium-3 / Deuterium canister. Restores +45% Ship Fuel.',
    cost: { 'Helium-3': 2, 'Water Ice': 4 },
    yieldItem: { key: 'Fusion Fuel Pod', amount: 1 },
  },
  {
    id: 'suit-thermal',
    name: 'Thermal Shielding Mk-II',
    category: 'suit',
    description: 'Protects EVA suit against extreme heat & cryo-cold (Mercury, Venus, Io, Pluto).',
    cost: { Titanium: 8, Silicon: 6, Iron: 8 },
    unlockKey: 'suit-thermal',
  },
  {
    id: 'suit-radiation',
    name: 'Jovian Radiation Lining',
    category: 'suit',
    description: 'Blocks lethal magnetospheric radiation on Europa, Io, Ganymede, and Enceladus.',
    cost: { Titanium: 6, 'Water Ice': 8, Carbon: 6 },
    unlockKey: 'suit-radiation',
  },
  {
    id: 'suit-pressure',
    name: 'Exoshell Pressure Frame',
    category: 'suit',
    description: 'Reinforces suit against dense toxic atmospheres (Venus & Titan).',
    cost: { Titanium: 10, Aluminum: 8, Sulfur: 4 },
    unlockKey: 'suit-pressure',
  },
  {
    id: 'ship-drive-mk2',
    name: 'Fusion Drive Mk-II',
    category: 'ship',
    description: '+45% spacecraft cruise & boost speed with lower fuel burn.',
    cost: { Titanium: 10, 'Helium-3': 4, Iron: 12 },
    unlockKey: 'ship-drive-mk2',
  },
  {
    id: 'ship-aether-drive',
    name: 'Aether Fold Drive (Alien Tech)',
    category: 'ship',
    description: 'Experimental alien-derived propulsion enabling near-instant outer-system transit.',
    cost: { 'Alien Shard': 2, 'Helium-3': 6, Titanium: 12 },
    unlockKey: 'ship-aether-drive',
  },
];

export const SHIP_CLASSES: ShipClassSpec[] = [
  {
    id: 'explorer',
    name: 'ISV Helios-IV',
    role: 'Explorer',
    description: 'Balanced long-range exploration vessel. Standard starting spacecraft.',
    speedMult: 1.0,
    fuelEfficiency: 1.0,
    hullMax: 100,
    cargoBonus: 0,
    accentHex: 0xe68a2e,
    unlockCost: {},
  },
  {
    id: 'scout',
    name: 'Valkyrie Dart',
    role: 'Scout',
    description: 'Lightweight, agile planetary reconnaissance craft with superior speed.',
    speedMult: 1.32,
    fuelEfficiency: 1.2,
    hullMax: 80,
    cargoBonus: -10,
    accentHex: 0x5ce1ff,
    unlockCost: { Aluminum: 10, Titanium: 6 },
  },
  {
    id: 'hauler',
    name: 'Atlas Freighter',
    role: 'Hauler',
    description: 'Heavy armored cargo vessel built for base-building logistics.',
    speedMult: 0.85,
    fuelEfficiency: 0.9,
    hullMax: 150,
    cargoBonus: 60,
    accentHex: 0x4dff9b,
    unlockCost: { Iron: 18, Titanium: 10 },
  },
  {
    id: 'industrial',
    name: 'Vulcan Extractor',
    role: 'Industrial',
    description: 'Reinforced mining ship that boosts resource yields by +50%.',
    speedMult: 0.92,
    fuelEfficiency: 1.05,
    hullMax: 135,
    cargoBonus: 35,
    accentHex: 0xffb347,
    unlockCost: { Iron: 16, Copper: 8, Titanium: 8 },
  },
  {
    id: 'scientific',
    name: 'Kepler Survey',
    role: 'Scientific',
    description: 'Deep-range scanner array and radiation-hardened research hull.',
    speedMult: 1.08,
    fuelEfficiency: 1.25,
    hullMax: 110,
    cargoBonus: 15,
    accentHex: 0x7aa6ff,
    unlockCost: { Silicon: 14, Titanium: 8, 'Water Ice': 8 },
  },
  {
    id: 'interceptor',
    name: 'Aegis Striker',
    role: 'Interceptor',
    description: 'High-thrust defensive craft with reinforced deflector shields.',
    speedMult: 1.4,
    fuelEfficiency: 0.88,
    hullMax: 130,
    cargoBonus: 0,
    accentHex: 0xff4d6d,
    unlockCost: { Titanium: 14, Iron: 14 },
  },
  {
    id: 'advanced',
    name: 'Aetherion Prototype',
    role: 'Advanced',
    description: 'Alien-derived harmonic spacecraft with extraordinary speed and efficiency.',
    speedMult: 1.75,
    fuelEfficiency: 1.8,
    hullMax: 180,
    cargoBonus: 40,
    accentHex: 0xb388ff,
    unlockCost: { 'Alien Shard': 3, Titanium: 14, 'Helium-3': 6 },
  },
];

export const BASE_MODULES: BaseModuleSpec[] = [
  {
    id: 'hab-pod',
    name: 'Living Quarters Dome',
    description: 'Pressurized modular habitat.',
    benefit: 'Restores Suit O₂ & Integrity nearby',
    cost: { Iron: 6, Aluminum: 4 },
    radius: 2.3,
    height: 2.4,
    color: 0xd4dde8,
  },
  {
    id: 'solar-gen',
    name: 'Energy Generator',
    description: 'Solar/RTG hybrid power core.',
    benefit: 'Recharges Jetpack & Suit Energy nearby',
    cost: { Silicon: 4, Iron: 4 },
    radius: 1.3,
    height: 2.1,
    color: 0x265599,
  },
  {
    id: 'extractor',
    name: 'Auto-Mining Extractor',
    description: 'Automated regolith drill rig.',
    benefit: 'Passively harvests local resources',
    cost: { Iron: 8, Titanium: 4 },
    radius: 1.4,
    height: 2.8,
    color: 0xe68a2e,
  },
  {
    id: 'research-lab',
    name: 'Research Laboratory',
    description: 'Pressurized astrobiology & artifact lab.',
    benefit: 'Doubles anomaly & sample analysis logs',
    cost: { Silicon: 6, Titanium: 4, 'Water Ice': 4 },
    radius: 2.1,
    height: 2.5,
    color: 0x5ce1ff,
  },
  {
    id: 'comm-relay',
    name: 'Communications Tower',
    description: 'Deep-space telemetry relay mast.',
    benefit: 'Broadcasts sector beacon & extends radar',
    cost: { Copper: 4, Iron: 6 },
    radius: 0.9,
    height: 4.5,
    color: 0xb388ff,
  },
];
