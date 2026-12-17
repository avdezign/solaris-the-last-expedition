import * as THREE from 'three';
import { createSpacecraftHullTextures, createSolarPanelTexture } from '../planets/detailTextures';

export interface ShipModelHandle {
  group: THREE.Group;
  thrusterPlumes: THREE.Mesh[];
  beaconLights: THREE.Mesh[];
  update: (time: number, throttle: number) => void;
}

/** Detect macOS Electron desktop app to automatically use higher procedural PBR texture resolution */
export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean((window as unknown as { solarisDesktop?: unknown }).solarisDesktop);
}

/**
 * Builds the ISV Helios-IV Explorer-class spacecraft with riveted aerospace hull PBR textures,
 * bump/roughness maps, solar array cells, RCS vernier pods, dish antenna, landing struts, and ion plumes.
 */
export function createHeliosSpacecraft(deployedGear = false): ShipModelHandle {
  const group = new THREE.Group();
  const thrusterPlumes: THREE.Mesh[] = [];
  const beaconLights: THREE.Mesh[] = [];

  const texRes = isDesktopApp() ? 2048 : 1024;
  const hullTex = createSpacecraftHullTextures(texRes);
  const solarTex = createSolarPanelTexture(isDesktopApp() ? 1024 : 512);

  const hullWhite = new THREE.MeshStandardMaterial({
    map: hullTex.map,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.035,
    roughnessMap: hullTex.roughnessMap,
    roughness: 0.55,
    metalness: 0.45,
  });
  const hullDark = new THREE.MeshStandardMaterial({
    color: 0x263244,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.025,
    roughness: 0.46,
    metalness: 0.68,
  });
  const hullAccent = new THREE.MeshStandardMaterial({
    color: 0xe68a2e,
    roughness: 0.36,
    metalness: 0.25,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    map: solarTex,
    roughness: 0.22,
    metalness: 0.72,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f273d,
    emissive: 0x1a537a,
    emissiveIntensity: 0.5,
    roughness: 0.06,
    metalness: 0.92,
  });
  const plumeMat = new THREE.MeshBasicMaterial({
    color: 0x5ce1ff,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Main forward fuselage
  const fuselageGeo = new THREE.CylinderGeometry(0.64, 0.94, 4.45, 16);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, hullWhite);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  group.add(fuselage);

  // Structural hull rings / ribs
  for (const rz of [-1.4, -0.2, 1.1]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(rz > 0 ? 0.74 : 0.86, 0.045, 8, 24), hullDark);
    rib.position.z = rz;
    group.add(rib);
  }

  // Nose cone + forward docking/sensor probe
  const noseGeo = new THREE.ConeGeometry(0.64, 1.55, 16);
  noseGeo.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, hullWhite);
  nose.position.z = 2.98;
  group.add(nose);

  const noseTip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.45, 10), hullDark);
  noseTip.rotation.x = Math.PI / 2;
  noseTip.position.z = 3.85;
  group.add(noseTip);

  // Cockpit canopy + framing
  const canopyGeo = new THREE.SphereGeometry(0.56, 20, 14);
  canopyGeo.scale(0.92, 0.58, 1.78);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, 0.5, 1.55);
  group.add(canopy);

  // Dorsal spine, radiator louvers & high-gain comms dish
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 3.25), hullDark);
  spine.position.set(0, 0.66, -0.35);
  group.add(spine);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 2.45), hullAccent);
  stripe.position.set(0, 0.85, -0.2);
  group.add(stripe);

  // High-gain parabolic comms dish on dorsal hull
  const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 8), hullDark);
  dishMast.position.set(0.28, 0.98, -1.35);
  group.add(dishMast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), hullWhite);
  dish.position.set(0.28, 1.18, -1.35);
  dish.rotation.x = Math.PI * 0.72;
  group.add(dish);

  // Swept delta wings + textured solar/radiator arrays + RCS pods
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.12, 1.7), hullDark);
    wing.position.set(side * 1.78, -0.05, -0.65);
    wing.rotation.z = side * -0.1;
    wing.rotation.y = side * -0.22;
    wing.castShadow = true;
    group.add(wing);

    // Top solar cell inlay
    const solarInlay = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.25), solarMat);
    solarInlay.rotation.x = -Math.PI / 2;
    solarInlay.rotation.z = side * 0.22;
    solarInlay.position.set(side * 1.78, 0.025, -0.65);
    group.add(solarInlay);

    const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 1.2), hullWhite);
    wingTip.position.set(side * 3.08, -0.18, -0.95);
    wingTip.rotation.z = side * 0.24;
    group.add(wingTip);

    // RCS thruster quad pod on forward hull
    const rcsPod = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.36), hullDark);
    rcsPod.position.set(side * 0.76, 0.14, 1.55);
    group.add(rcsPod);

    // Nav strobe light
    const strobeMat = new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff4d6d : 0x4dff9b });
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), strobeMat);
    strobe.position.set(side * 3.3, -0.14, -0.92);
    group.add(strobe);
    beaconLights.push(strobe);

    // Fusion engine nacelle + cooling fins
    const nacelleGeo = new THREE.CylinderGeometry(0.37, 0.44, 2.55, 16);
    nacelleGeo.rotateX(Math.PI / 2);
    const nacelle = new THREE.Mesh(nacelleGeo, hullWhite);
    nacelle.position.set(side * 1.18, -0.1, -1.65);
    nacelle.castShadow = true;
    group.add(nacelle);

    const nozzleGeo = new THREE.CylinderGeometry(0.33, 0.41, 0.4, 16);
    nozzleGeo.rotateX(Math.PI / 2);
    const nozzle = new THREE.Mesh(nozzleGeo, hullDark);
    nozzle.position.set(side * 1.18, -0.1, -2.98);
    group.add(nozzle);

    // Engine ion plume
    const plumeGeo = new THREE.ConeGeometry(0.29, 2.4, 14);
    plumeGeo.rotateX(-Math.PI / 2);
    const plume = new THREE.Mesh(plumeGeo, plumeMat.clone());
    plume.position.set(side * 1.18, -0.1, -4.25);
    group.add(plume);
    thrusterPlumes.push(plume);
  }

  // Rear docking airlock ring
  const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.11, 12, 24), hullDark);
  dockRing.position.z = -2.28;
  group.add(dockRing);

  // Optional deployed landing struts + floodlight (for Lunar Surface)
  if (deployedGear) {
    const legOffsets: [number, number][] = [
      [-1.12, 1.32],
      [1.12, 1.32],
      [-1.32, -1.52],
      [1.32, -1.52],
    ];
    for (const [lx, lz] of legOffsets) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 1.38, 10), hullDark);
      strut.position.set(lx, -0.95, lz);
      strut.rotation.z = lx > 0 ? -0.22 : 0.22;
      group.add(strut);

      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), hullAccent);
      piston.position.set(lx * 0.95, -0.85, lz);
      group.add(piston);

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.13, 12), hullWhite);
      pad.position.set(lx * 1.15, -1.58, lz);
      group.add(pad);
    }

    // Belly landing floodlight illuminating lunar dust beneath ship
    const bellyLight = new THREE.PointLight(0xdaf0ff, 2.2, 12);
    bellyLight.position.set(0, -0.8, 1.2);
    group.add(bellyLight);
  }

  const update = (time: number, throttle: number) => {
    const pulse = 0.88 + Math.sin(time * 24) * 0.12;
    for (const p of thrusterPlumes) {
      const s = Math.max(0.05, throttle * pulse);
      p.scale.set(0.75 + throttle * 0.32, 0.75 + throttle * 0.32, s);
      p.visible = throttle > 0.03;
    }
    const blink = Math.sin(time * 4.5) > 0.35;
    for (const b of beaconLights) {
      b.scale.setScalar(blink ? 1.25 : 0.65);
    }
  };

  return { group, thrusterPlumes, beaconLights, update };
}

/**
 * Builds an immersive 3D cockpit canopy frame, textured dashboard, flight yoke & illuminated MFD bezels
 */
export function createCockpitInterior(): THREE.Group {
  const cockpit = new THREE.Group();
  const hullTex = createSpacecraftHullTextures(512);

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x263245,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.02,
    emissive: 0x0c1624,
    emissiveIntensity: 0.65,
    roughness: 0.45,
    metalness: 0.62,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d68,
    emissive: 0x102033,
    emissiveIntensity: 0.55,
    roughness: 0.38,
    metalness: 0.55,
  });
  const glowCyan = new THREE.MeshBasicMaterial({ color: 0x5ce1ff, transparent: true, opacity: 0.85 });
  const glowAmber = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85 });

  // Lower curved dashboard
  const dash = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 1.1), frameMat);
  dash.position.set(0, -0.98, -1.65);
  dash.rotation.x = 0.28;
  cockpit.add(dash);

  // Dashboard recessed glowing strip
  const dashGlow = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.025, 0.04), glowCyan);
  dashGlow.position.set(0, -0.68, -1.32);
  cockpit.add(dashGlow);

  // Side canopy pillars + glowing MFD consoles
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.095, 2.35, 0.16), frameMat);
    pillar.position.set(side * 1.42, 0.12, -1.45);
    pillar.rotation.z = side * 0.22;
    pillar.rotation.y = side * -0.18;
    cockpit.add(pillar);

    const outerBar = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.5, 0.36), trimMat);
    outerBar.position.set(side * 2.15, 0.0, -1.15);
    outerBar.rotation.z = side * 0.12;
    cockpit.add(outerBar);

    const mfd = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.24), side < 0 ? glowCyan : glowAmber);
    mfd.position.set(side * 0.85, -0.78, -1.25);
    mfd.rotation.x = -0.52;
    mfd.rotation.y = side * -0.22;
    cockpit.add(mfd);
  }

  // Upper canopy header arch
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 0.28), frameMat);
  topBar.position.set(0, 1.12, -1.42);
  cockpit.add(topBar);

  // Center holographic flight reticle ring
  const reticleRing = new THREE.Mesh(
    new THREE.RingGeometry(0.105, 0.118, 32),
    new THREE.MeshBasicMaterial({ color: 0x5ce1ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
  );
  reticleRing.position.set(0, 0.02, -1.45);
  cockpit.add(reticleRing);

  const interiorLight = new THREE.PointLight(0x5ce1ff, 2.6, 6.5);
  interiorLight.position.set(0, -0.35, -0.7);
  cockpit.add(interiorLight);

  const overheadFill = new THREE.PointLight(0x88b4e8, 1.4, 6.0);
  overheadFill.position.set(0, 0.75, -0.5);
  cockpit.add(overheadFill);

  return cockpit;
}
