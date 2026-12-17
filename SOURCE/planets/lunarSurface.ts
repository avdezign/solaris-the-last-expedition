import * as THREE from 'three';
import { createHeliosSpacecraft, ShipModelHandle, isDesktopApp } from '../spacecraft/shipBuilder';
import { createSolarisAstronaut, AstronautHandle } from '../player/astronautBuilder';
import { createScannerWaveMaterial, createAtmosphereMaterial } from './shaders';
import { createEarthTextures } from './proceduralTextures';
import { createLunarRegolithTextures, createSpacecraftHullTextures, createSolarPanelTexture } from './detailTextures';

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

export interface SurfaceCollider {
  id: string;
  x: number;
  z: number;
  baseY: number;
  radius: number;
  height: number;
  active: boolean;
}

export interface LunarSurfaceHandle {
  group: THREE.Group;
  astronaut: AstronautHandle;
  landedShip: ShipModelHandle;
  shipBoardPosition: THREE.Vector3;
  outpostPosition: THREE.Vector3;
  resourceNodes: ResourceNode[];
  colliders: SurfaceCollider[];
  triggerScan: () => void;
  collectNode: (id: string) => ResourceNode | null;
  update: (time: number, dt: number, walkSpeed?: number, jetpackActive?: boolean) => void;
}

/** Deterministic cratered height function for the lunar terrain */
export function getLunarHeight(x: number, z: number): number {
  let h =
    Math.sin(x * 0.045) * Math.cos(z * 0.045) * 1.4 +
    Math.sin(x * 0.11 + 1.2) * Math.sin(z * 0.09) * 0.55;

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
      if (t < 1) {
        h -= (1 - t * t) * depth;
      } else {
        const rim = 1 - (t - 1) / 0.35;
        h += rim * rim * depth * 0.38;
      }
    }
  }

  const centerDist = Math.hypot(x, z);
  const flatFactor = THREE.MathUtils.smoothstep(centerDist, 4, 14);
  return h * flatFactor;
}

/**
 * Builds the 3D Lunar Surface environment with high-detail regolith PBR textures,
 * instanced boulders, Earthrise, landed ISV Helios-IV, detailed Shackleton Outpost dome
 * with solar arrays, mineable resource/anomaly nodes, and expanding 3D scanner wave.
 */
export function createLunarSurfaceScene(): LunarSurfaceHandle {
  const group = new THREE.Group();
  const desktop = isDesktopApp();
  const colliders: SurfaceCollider[] = [];

  // Procedural cratered terrain mesh with tiled PBR regolith bump/roughness
  const size = 180;
  const segs = desktop ? 140 : 104;
  const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getLunarHeight(x, z);
    pos.setY(i, y);

    const shade = THREE.MathUtils.clamp(0.76 + y * 0.055 + Math.sin(x * 0.5 + z * 0.4) * 0.04, 0.45, 0.98);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 1.01;
    colors[i * 3 + 2] = shade * 1.03;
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
    roughness: 0.95,
    metalness: 0.04,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Instanced lunar boulders with bump texture
  const rockGeo = new THREE.DodecahedronGeometry(0.55, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x73777f,
    bumpMap: regolithTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.92,
    metalness: 0.08,
  });
  const rockCount = desktop ? 220 : 150;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockCount; i++) {
    const angle = i * 2.39996;
    const dist = 5.5 + ((i * 19.3) % 66);
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    const ry = getLunarHeight(rx, rz);
    const s = 0.28 + ((i * 7.1) % 1.45);
    dummy.position.set(rx, ry + s * 0.22, rz);
    dummy.rotation.set(i * 0.5, i * 1.1, i * 0.3);
    dummy.scale.set(s * 1.2, s * 0.72, s);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);

    // Solid 3D collider for each lunar boulder (walk around, jump, or jetpack over)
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

  // Landed ISV Helios-IV spacecraft
  const landedShip = createHeliosSpacecraft(true);
  const shipX = -6.2;
  const shipZ = -5.5;
  const shipY = getLunarHeight(shipX, shipZ);
  landedShip.group.position.set(shipX, shipY + 1.62, shipZ);
  landedShip.group.rotation.y = 0.65;
  group.add(landedShip.group);
  const shipBoardPosition = new THREE.Vector3(shipX + 3.2, shipY, shipZ + 3.0);

  // Multi-part solid colliders for the landed ISV Helios-IV (fuselage, nose, wings/nacelles)
  const cosS = Math.cos(0.65);
  const sinS = Math.sin(0.65);
  const shipParts: Array<[number, number, number, number]> = [
    // [localX, localZ, radius, height]
    [0, 0, 1.45, 2.75],        // Center fuselage
    [0, 2.2, 1.05, 2.35],      // Forward nose
    [0, -1.9, 1.35, 2.55],     // Rear hull & docking ring
    [-2.05, -0.85, 1.15, 2.1], // Port wing & nacelle
    [2.05, -0.85, 1.15, 2.1],  // Starboard wing & nacelle
  ];
  shipParts.forEach(([lx, lz, rad, ht], idx) => {
    const wx = shipX + lx * cosS + lz * sinS;
    const wz = shipZ - lx * sinS + lz * cosS;
    colliders.push({
      id: `ship-${idx}`,
      x: wx,
      z: wz,
      baseY: shipY,
      radius: rad,
      height: ht,
      active: true,
    });
  });

  // Detailed Abandoned Shackleton Lunar Research Outpost Dome + Solar Arrays + Distress Beacon
  const outpostGroup = new THREE.Group();
  const outX = 11.5;
  const outZ = -13.5;
  const outY = getLunarHeight(outX, outZ);
  outpostGroup.position.set(outX, outY, outZ);
  const outpostPosition = new THREE.Vector3(outX, outY, outZ);

  const hullTex = createSpacecraftHullTextures(512);
  const solarTex = createSolarPanelTexture(512);

  const domeMat = new THREE.MeshStandardMaterial({
    map: hullTex.map,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.45,
    metalness: 0.48,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3.3, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), domeMat);
  dome.castShadow = true;
  dome.receiveShadow = true;
  outpostGroup.add(dome);

  // Structural geodesic ring & glowing interior viewport strip
  const baseRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.28, 0.14, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0x334052, metalness: 0.7, roughness: 0.4 })
  );
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.15;
  outpostGroup.add(baseRing);

  const windowGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(3.26, 3.26, 0.35, 24, 1, true, -0.6, 1.2),
    new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  windowGlow.position.y = 1.15;
  outpostGroup.add(windowGlow);

  const airlock = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.7, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x344154, bumpMap: hullTex.bumpMap, bumpScale: 0.03, roughness: 0.5, metalness: 0.6 })
  );
  airlock.position.set(-2.5, 0.85, 1.5);
  airlock.rotation.y = 0.5;
  outpostGroup.add(airlock);

  // Twin outpost solar wings
  const solarPanelMat = new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.25, metalness: 0.7 });
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 1.4), solarPanelMat);
    panel.position.set(s * 5.2, 1.1, -1.6);
    panel.rotation.x = 0.35;
    outpostGroup.add(panel);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0x5c697a }));
    mast.position.set(s * 5.2, 0.55, -1.6);
    outpostGroup.add(mast);
  }

  const commMast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5.4, 8), new THREE.MeshStandardMaterial({ color: 0x5c697a, metalness: 0.7 }));
  commMast.position.set(2.2, 2.7, -1.2);
  outpostGroup.add(commMast);

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), beaconMat);
  beaconMesh.position.set(2.2, 5.45, -1.2);
  outpostGroup.add(beaconMesh);

  const beaconLight = new THREE.PointLight(0xffb347, 2.8, 18);
  beaconLight.position.set(2.2, 5.45, -1.2);
  outpostGroup.add(beaconLight);
  group.add(outpostGroup);

  // Solid colliders for Shackleton Outpost dome, airlock, and solar wing bases
  colliders.push(
    { id: 'outpost-dome', x: outX, z: outZ, baseY: outY, radius: 3.35, height: 3.3, active: true },
    { id: 'outpost-airlock', x: outX - 2.5, z: outZ + 1.5, baseY: outY, radius: 1.35, height: 1.8, active: true },
    { id: 'outpost-solar-l', x: outX - 5.2, z: outZ - 1.6, baseY: outY, radius: 1.45, height: 1.5, active: true },
    { id: 'outpost-solar-r', x: outX + 5.2, z: outZ - 1.6, baseY: outY, radius: 1.45, height: 1.5, active: true }
  );

  // Scannable & Mineable Mineral / Helium-3 / Water Ice / Anomaly Deposits
  const nodeSpecs: Array<{
    id: string;
    name: string;
    resourceKey: string;
    amount: number;
    category: 'resource' | 'isotope' | 'anomaly';
    x: number;
    z: number;
    hex: number;
  }> = [
    { id: 'node-he3-1', name: 'Helium-3 Vein', resourceKey: 'Helium-3', amount: 4, category: 'isotope', x: 4.8, z: -3.2, hex: 0x5ce1ff },
    { id: 'node-iron-1', name: 'Regolith Iron Ore', resourceKey: 'Iron', amount: 14, category: 'resource', x: -1.8, z: 6.2, hex: 0xffb347 },
    { id: 'node-ice-1', name: 'Shadowed Water Ice', resourceKey: 'Water Ice', amount: 10, category: 'resource', x: 8.6, z: 4.1, hex: 0x8aeaff },
    { id: 'node-ti-1', name: 'Ilmenite Titanium', resourceKey: 'Titanium', amount: 8, category: 'resource', x: -10.5, z: 3.4, hex: 0x9ec5ff },
    { id: 'node-anom-1', name: 'Ancient Lunar Relic', resourceKey: 'Alien Shard', amount: 1, category: 'anomaly', x: 7.4, z: -10.2, hex: 0xb388ff },
  ];

  const resourceNodes: ResourceNode[] = [];
  const crystals: THREE.Mesh[] = [];

  for (const spec of nodeSpecs) {
    const cMat = new THREE.MeshStandardMaterial({
      color: spec.hex,
      emissive: spec.hex,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      metalness: 0.35,
    });
    const cluster = new THREE.Group();
    const y = getLunarHeight(spec.x, spec.z);
    cluster.position.set(spec.x, y, spec.z);

    for (let k = 0; k < 4; k++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 + k * 0.05, 0), cMat);
      shard.scale.set(0.68, 1.85, 0.68);
      shard.position.set((k - 1.5) * 0.17, 0.28, (k % 2) * 0.16);
      shard.rotation.z = (k - 1.5) * 0.24;
      cluster.add(shard);
      crystals.push(shard);
    }

    group.add(cluster);
    colliders.push({
      id: `crystal-${spec.id}`,
      x: spec.x,
      z: spec.z,
      baseY: y,
      radius: 0.65,
      height: 0.95,
      active: true,
    });
    resourceNodes.push({
      id: spec.id,
      name: spec.name,
      resourceKey: spec.resourceKey,
      amount: spec.amount,
      category: spec.category,
      position: new THREE.Vector3(spec.x, y, spec.z),
      mesh: cluster,
      collected: false,
    });
  }

  // Earthrise hanging dramatically in the lunar sky
  const earthTex = createEarthTextures();
  const earthGroup = new THREE.Group();
  earthGroup.position.set(-22, 18.5, -76);
  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(12, 42, 42),
    new THREE.MeshPhongMaterial({
      map: earthTex.map,
      specularMap: earthTex.specular,
      specular: new THREE.Color(0x4b7aa8),
      shininess: 18,
    })
  );
  earthMesh.rotation.y = 2.6;
  earthGroup.add(earthMesh);

  const earthAtmo = new THREE.Mesh(
    new THREE.SphereGeometry(12.45, 36, 36),
    createAtmosphereMaterial(0x5cc8ff, 1.15, 3.2)
  );
  earthGroup.add(earthAtmo);
  group.add(earthGroup);

  // SOLARIS Mk-I Explorer Astronaut
  const astronaut = createSolarisAstronaut();
  astronaut.group.position.set(0, getLunarHeight(0, 0), 0);
  astronaut.group.rotation.y = 0.25;
  group.add(astronaut.group);

  // Expanding 3D Holographic Scanner Ring
  const scanMat = createScannerWaveMaterial();
  const scanPlane = new THREE.Mesh(new THREE.PlaneGeometry(66, 66), scanMat);
  scanPlane.rotation.x = -Math.PI / 2;
  scanPlane.position.y = 0.22;
  group.add(scanPlane);

  let scanProgress = 0;
  let scanning = false;

  const triggerScan = () => {
    scanning = true;
    scanProgress = 0.01;
    scanPlane.position.x = astronaut.group.position.x;
    scanPlane.position.z = astronaut.group.position.z;
    scanPlane.position.y = astronaut.group.position.y + 0.22;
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
    earthMesh.rotation.y += dt * 0.015;

    const pulse = Math.sin(time * 3.2) > 0.2 ? 1 : 0.15;
    beaconLight.intensity = 2.8 * pulse;
    beaconMesh.scale.setScalar(0.85 + pulse * 0.35);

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
    group,
    astronaut,
    landedShip,
    shipBoardPosition,
    outpostPosition,
    resourceNodes,
    colliders,
    triggerScan,
    collectNode,
    update,
  };
}
