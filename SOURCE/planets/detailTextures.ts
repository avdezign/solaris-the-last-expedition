import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Generates high-detail aerospace hull paneling: seams, rivets, thermal tiles,
 * micro-scratches, and roughness variation for spacecraft & orbital stations.
 */
export function createSpacecraftHullTextures(res = 1024): PBRTextureSet {
  const [albedo, ctx] = makeCanvas(res, res);
  const [bump, bCtx] = makeCanvas(res, res);
  const [rough, rCtx] = makeCanvas(res, res);

  // Base brushed aerospace titanium-white
  ctx.fillStyle = '#d4dce6';
  ctx.fillRect(0, 0, res, res);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, res, res);
  rCtx.fillStyle = '#686868';
  rCtx.fillRect(0, 0, res, res);

  const panels = 8;
  const step = res / panels;

  for (let gx = 0; gx < panels; gx++) {
    for (let gy = 0; gy < panels; gy++) {
      const x = gx * step;
      const y = gy * step;
      const shade = 204 + ((gx * 17 + gy * 31) % 24);
      ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 12})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);

      // Subtle roughness per plate
      const rVal = 85 + ((gx * 29 + gy * 13) % 55);
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(x + 2, y + 2, step - 4, step - 4);

      // Recessed panel seam
      ctx.strokeStyle = 'rgba(28, 38, 52, 0.55)';
      ctx.lineWidth = Math.max(2, res / 380);
      ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);

      bCtx.strokeStyle = '#181818';
      bCtx.lineWidth = Math.max(2, res / 320);
      bCtx.strokeRect(x + 1, y + 1, step - 2, step - 2);

      // Corner rivets
      const inset = step * 0.1;
      const rivetR = Math.max(1.5, res / 340);
      const corners = [
        [x + inset, y + inset],
        [x + step - inset, y + inset],
        [x + inset, y + step - inset],
        [x + step - inset, y + step - inset],
      ];
      for (const [rx, ry] of corners) {
        ctx.fillStyle = 'rgba(42, 52, 68, 0.5)';
        ctx.beginPath();
        ctx.arc(rx, ry, rivetR, 0, Math.PI * 2);
        ctx.fill();

        bCtx.fillStyle = '#dcdcdc';
        bCtx.beginPath();
        bCtx.arc(rx, ry, rivetR, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  }

  // Hazard stripe band & stencil detail
  const bandY = res * 0.45;
  ctx.fillStyle = '#e0862b';
  ctx.fillRect(0, bandY, res, res * 0.045);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, bandY + res * 0.045, res, res * 0.012);

  // Subtle micrometeorite weathering streaks
  for (let i = 0; i < 160; i++) {
    const sx = ((i * 73.1) % 1) * res;
    const sy = ((i * 41.7) % 1) * res;
    const len = 12 + (i % 38);
    ctx.strokeStyle = 'rgba(30, 42, 58, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy + len);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates quilted ripstop thermal fabric & seam texture for the SOLARIS Mk-I EVA Suit.
 */
export function createSpacesuitFabricTextures(res = 512): PBRTextureSet {
  const [albedo, ctx] = makeCanvas(res, res);
  const [bump, bCtx] = makeCanvas(res, res);
  const [rough, rCtx] = makeCanvas(res, res);

  ctx.fillStyle = '#e5ebf2';
  ctx.fillRect(0, 0, res, res);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, res, res);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, res, res);

  // Micro ripstop weave
  const weave = 8;
  ctx.strokeStyle = 'rgba(130, 146, 168, 0.18)';
  bCtx.strokeStyle = '#9c9c9c';
  ctx.lineWidth = 1;
  bCtx.lineWidth = 1;
  for (let i = 0; i < res; i += weave) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, res);
    ctx.moveTo(0, i);
    ctx.lineTo(res, i);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i, res);
    bCtx.moveTo(0, i);
    bCtx.lineTo(res, i);
    bCtx.stroke();
  }

  // Quilted thermal stitching seams
  ctx.strokeStyle = 'rgba(65, 82, 105, 0.42)';
  ctx.lineWidth = 2;
  bCtx.strokeStyle = '#2a2a2a';
  bCtx.lineWidth = 3;
  for (let y = 64; y < res; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(res, y);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(res, y);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates high-detail tiled lunar regolith micro-surface (fine craters, dust grain, rock flecks)
 * so the lunar ground looks crisp and tactile up close during EVA walking.
 */
export function createLunarRegolithTextures(res = 1024): PBRTextureSet {
  const [albedo, ctx] = makeCanvas(res, res);
  const [bump, bCtx] = makeCanvas(res, res);
  const [rough, rCtx] = makeCanvas(res, res);

  ctx.fillStyle = '#8b8f96';
  ctx.fillRect(0, 0, res, res);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, res, res);
  rCtx.fillStyle = '#e6e6e6';
  rCtx.fillRect(0, 0, res, res);

  // Fine mineral grain
  for (let i = 0; i < 6500; i++) {
    const x = ((i * 97.13) % 1) * res;
    const y = ((i * 53.71) % 1) * res;
    const r = 0.8 + (i % 3);
    const v = 105 + (i % 64);
    ctx.fillStyle = `rgba(${v},${v},${v + 3},0.35)`;
    ctx.fillRect(x, y, r, r);

    const bv = 90 + (i % 80);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, r, r);
  }

  // Micro-impact craters
  for (let i = 0; i < 120; i++) {
    const cx = ((i * 37.9) % 1) * res;
    const cy = ((i * 81.3) % 1) * res;
    const cr = 4 + ((i * 19) % 28);

    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, cr);
    g.addColorStop(0, 'rgba(52, 55, 62, 0.55)');
    g.addColorStop(0.75, 'rgba(72, 76, 82, 0.2)');
    g.addColorStop(1, 'rgba(180, 184, 192, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(205, 210, 218, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 1.02, 0, Math.PI * 2);
    ctx.stroke();

    bCtx.fillStyle = 'rgba(28, 28, 28, 0.65)';
    bCtx.beginPath();
    bCtx.arc(cx, cy, cr * 0.85, 0, Math.PI * 2);
    bCtx.fill();

    bCtx.strokeStyle = 'rgba(235, 235, 235, 0.7)';
    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.arc(cx, cy, cr * 1.04, 0, Math.PI * 2);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 16);

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 16);

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(16, 16);

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates solar array cell grid texture for spacecraft wings & lunar/orbital stations.
 */
export function createSolarPanelTexture(res = 512): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(res, res);
  ctx.fillStyle = '#0d2244';
  ctx.fillRect(0, 0, res, res);

  const cols = 8;
  const rows = 16;
  const cw = res / cols;
  const ch = res / rows;

  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#143366' : '#112c59';
      ctx.fillRect(x * cw + 2, y * ch + 2, cw - 4, ch - 4);
      ctx.strokeStyle = 'rgba(155, 200, 240, 0.32)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x * cw + 2, y * ch + 2, cw - 4, ch - 4);
    }
  }

  // Gold bus bars
  ctx.fillStyle = 'rgba(225, 178, 86, 0.65)';
  for (let x = 1; x < cols; x++) {
    ctx.fillRect(x * cw - 1, 0, 2, res);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
