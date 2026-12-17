import * as THREE from 'three';
import { createSpacesuitFabricTextures } from '../planets/detailTextures';
import { isDesktopApp } from '../spacecraft/shipBuilder';

export interface AstronautHandle {
  group: THREE.Group;
  jetpackFlames: THREE.Mesh[];
  update: (time: number, walkSpeed?: number, jetpackActive?: boolean) => void;
}

/**
 * Builds the articulated 3D EVA Explorer in the SOLARIS Mk-I Protective Spacesuit:
 * quilted ripstop thermal fabric PBR textures, reflective gold visor, PLSS backpack,
 * twin animated jetpack nozzles, walking leg/arm animation, and wrist scanner.
 */
export function createSolarisAstronaut(): AstronautHandle {
  const group = new THREE.Group();
  const jetpackFlames: THREE.Mesh[] = [];

  const fabricTex = createSpacesuitFabricTextures(isDesktopApp() ? 1024 : 512);

  const suitWhite = new THREE.MeshStandardMaterial({
    map: fabricTex.map,
    bumpMap: fabricTex.bumpMap,
    bumpScale: 0.022,
    roughnessMap: fabricTex.roughnessMap,
    roughness: 0.62,
    metalness: 0.12,
  });
  const suitSlate = new THREE.MeshStandardMaterial({
    color: 0x2b3648,
    bumpMap: fabricTex.bumpMap,
    bumpScale: 0.015,
    roughness: 0.52,
    metalness: 0.42,
  });
  const accentAmber = new THREE.MeshStandardMaterial({
    color: 0xf0932b,
    roughness: 0.35,
    metalness: 0.2,
  });
  const goldVisor = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    emissive: 0x3b2204,
    emissiveIntensity: 0.35,
    roughness: 0.06,
    metalness: 0.96,
  });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x5ce1ff });

  const upperBody = new THREE.Group();
  upperBody.position.y = 0.96;
  group.add(upperBody);

  // Torso armor + shoulder pads
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.28), suitWhite);
  torso.position.y = 0.28;
  torso.castShadow = true;
  upperBody.add(torso);

  // Chest life-support control module (DCM) + pressure hoses
  const chestPack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.12), suitSlate);
  chestPack.position.set(0, 0.33, 0.16);
  upperBody.add(chestPack);

  const chestLED = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.02), cyanGlow);
  chestLED.position.set(0, 0.37, 0.225);
  upperBody.add(chestLED);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.032, 10, 20), suitSlate);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.57;
  upperBody.add(collar);

  // Helmet + reflective gold visor + twin side lamps
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.72, 0);
  upperBody.add(helmetGroup);

  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.195, 22, 18), suitWhite);
  helmetShell.castShadow = true;
  helmetGroup.add(helmetShell);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 18, 16, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.22, Math.PI * 0.5),
    goldVisor
  );
  visor.position.z = 0.046;
  helmetGroup.add(visor);

  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.036, 0.04), cyanGlow);
  lamp.position.set(0, 0.16, 0.145);
  helmetGroup.add(lamp);

  // PLSS Life-Support Backpack + twin O2 tanks + jetpack nozzles
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.54, 0.22), suitWhite);
  backpack.position.set(0, 0.32, -0.23);
  backpack.castShadow = true;
  upperBody.add(backpack);

  const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.075, 0.23), accentAmber);
  packStripe.position.set(0, 0.45, -0.23);
  upperBody.add(packStripe);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.45, 6), suitSlate);
  antenna.position.set(0.14, 0.72, -0.25);
  upperBody.add(antenna);

  const armGroups: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const o2Tank = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.38, 12), suitSlate);
    o2Tank.position.set(side * 0.11, 0.28, -0.35);
    upperBody.add(o2Tank);

    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.13, 10), suitSlate);
    nozzle.position.set(side * 0.11, 0.01, -0.24);
    upperBody.add(nozzle);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.42, 10),
      new THREE.MeshBasicMaterial({
        color: 0x5ce1ff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flame.rotation.x = Math.PI;
    flame.position.set(side * 0.11, -0.24, -0.24);
    flame.visible = false;
    upperBody.add(flame);
    jetpackFlames.push(flame);

    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.29, 0.48, 0);
    armGroup.rotation.z = side * -0.14;
    if (side > 0) armGroup.rotation.x = -0.32;
    upperBody.add(armGroup);
    armGroups.push(armGroup);

    const shoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), suitSlate);
    armGroup.add(shoulderPad);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.065, 0.3, 12), suitWhite);
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    armGroup.add(upperArm);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), suitSlate);
    elbow.position.y = -0.3;
    armGroup.add(elbow);

    const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.055, 0.26, 12), suitWhite);
    foreArm.position.set(0, -0.44, side > 0 ? 0.05 : 0);
    foreArm.rotation.x = side > 0 ? -0.35 : 0;
    foreArm.castShadow = true;
    armGroup.add(foreArm);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), suitSlate);
    glove.position.set(0, -0.58, side > 0 ? 0.1 : 0);
    armGroup.add(glove);

    if (side > 0) {
      const scannerBand = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 12), cyanGlow);
      scannerBand.position.set(0, -0.5, 0.07);
      scannerBand.rotation.x = -0.35;
      armGroup.add(scannerBand);
    }
  }

  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.26), suitSlate);
  waist.position.y = 0.92;
  group.add(waist);

  // Articulated legs for walking animation
  const legGroups: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.13, 0.88, 0);
    group.add(leg);
    legGroups.push(leg);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.42, 12), suitWhite);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 10), suitSlate);
    knee.position.set(0, -0.44, 0.01);
    leg.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, 0.38, 12), suitWhite);
    shin.position.y = -0.64;
    shin.castShadow = true;
    leg.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.12, 0.25), suitSlate);
    boot.position.set(0, -0.82, 0.04);
    boot.castShadow = true;
    leg.add(boot);
  }

  const update = (time: number, walkSpeed = 0, jetpackActive = false) => {
    upperBody.position.y = 0.96 + Math.sin(time * 2.1) * 0.012;
    helmetGroup.rotation.y = Math.sin(time * 0.7) * 0.1;

    const stride = Math.min(1, walkSpeed / 3.5);
    const swing = Math.sin(time * 7.5) * 0.45 * stride;
    legGroups[0].rotation.x = swing;
    legGroups[1].rotation.x = -swing;
    armGroups[0].rotation.x = -swing * 0.65;
    armGroups[1].rotation.x = -0.32 + swing * 0.4;

    const flamePulse = 0.85 + Math.sin(time * 32) * 0.2;
    for (const f of jetpackFlames) {
      f.visible = jetpackActive;
      if (jetpackActive) f.scale.set(1, flamePulse, 1);
    }
  };

  return { group, jetpackFlames, update };
}
