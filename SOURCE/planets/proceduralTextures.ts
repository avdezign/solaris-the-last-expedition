import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates recognizable Earth diffuse, cloud, and specular maps procedurally on Canvas2D.
 * Zero external image URLs — 100% offline compatible.
 */
export function createEarthTextures(): {
  map: THREE.CanvasTexture;
  clouds: THREE.CanvasTexture;
  specular: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = createCanvas(w, h);
  const [specCanvas, specCtx] = createCanvas(w, h);

  // Deep ocean gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0, '#0a2240');
  oceanGrad.addColorStop(0.2, '#0b3460');
  oceanGrad.addColorStop(0.5, '#0e4273');
  oceanGrad.addColorStop(0.8, '#0b3460');
  oceanGrad.addColorStop(1, '#091f38');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Specular map: water = bright, land = matte
  specCtx.fillStyle = '#c8d4e0';
  specCtx.fillRect(0, 0, w, h);

  const drawContinent = (points: [number, number][], fill: string, desert?: [number, number, number, number]) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => {
      const px = x * w;
      const py = y * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    // Soft coastal shelf
    ctx.strokeStyle = 'rgba(42, 145, 168, 0.35)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Matte specular on land
    specCtx.beginPath();
    points.forEach(([x, y], i) => {
      const px = x * w;
      const py = y * h;
      if (i === 0) specCtx.moveTo(px, py);
      else specCtx.lineTo(px, py);
    });
    specCtx.closePath();
    specCtx.fillStyle = '#181818';
    specCtx.fill();

    if (desert) {
      const [dx, dy, rx, ry] = desert;
      const g = ctx.createRadialGradient(dx * w, dy * h, 4, dx * w, dy * h, rx * w);
      g.addColorStop(0, 'rgba(186, 158, 108, 0.85)');
      g.addColorStop(1, 'rgba(186, 158, 108, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(dx * w, dy * h, rx * w, ry * h, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // North America
  drawContinent(
    [[0.12, 0.22], [0.22, 0.16], [0.31, 0.22], [0.29, 0.34], [0.24, 0.43], [0.21, 0.46], [0.16, 0.39], [0.11, 0.31]],
    '#2f613b',
    [0.19, 0.34, 0.05, 0.05]
  );
  // Greenland
  drawContinent([[0.34, 0.11], [0.41, 0.10], [0.42, 0.19], [0.36, 0.21]], '#cfdbe3');
  // South America
  drawContinent(
    [[0.25, 0.48], [0.32, 0.52], [0.35, 0.62], [0.31, 0.76], [0.27, 0.83], [0.24, 0.72], [0.23, 0.56]],
    '#2b6938'
  );
  // Europe
  drawContinent(
    [[0.46, 0.19], [0.55, 0.17], [0.58, 0.27], [0.52, 0.33], [0.46, 0.32], [0.45, 0.25]],
    '#396940'
  );
  // Africa
  drawContinent(
    [[0.46, 0.35], [0.56, 0.34], [0.62, 0.45], [0.59, 0.61], [0.54, 0.74], [0.49, 0.64], [0.48, 0.51], [0.44, 0.44]],
    '#3e6b3a',
    [0.52, 0.42, 0.08, 0.07]
  );
  // Asia
  drawContinent(
    [[0.57, 0.16], [0.75, 0.15], [0.87, 0.22], [0.85, 0.36], [0.77, 0.46], [0.69, 0.45], [0.63, 0.38], [0.57, 0.31]],
    '#38633e',
    [0.68, 0.32, 0.10, 0.07]
  );
  // Australia
  drawContinent(
    [[0.77, 0.62], [0.86, 0.61], [0.89, 0.71], [0.83, 0.76], [0.76, 0.71]],
    '#9e7348',
    [0.82, 0.68, 0.05, 0.04]
  );

  // Subtle terrain grain & mountain ridges
  const rand = seededRandom(2347);
  for (let i = 0; i < 650; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 1 + rand() * 4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Polar ice caps
  const northCap = ctx.createLinearGradient(0, 0, 0, h * 0.12);
  northCap.addColorStop(0, '#eef5fa');
  northCap.addColorStop(0.65, 'rgba(225, 240, 250, 0.75)');
  northCap.addColorStop(1, 'rgba(225, 240, 250, 0)');
  ctx.fillStyle = northCap;
  ctx.fillRect(0, 0, w, h * 0.12);

  const southCap = ctx.createLinearGradient(0, h * 0.87, 0, h);
  southCap.addColorStop(0, 'rgba(225, 240, 250, 0)');
  southCap.addColorStop(0.35, 'rgba(228, 242, 252, 0.85)');
  southCap.addColorStop(1, '#f0f7fc');
  ctx.fillStyle = southCap;
  ctx.fillRect(0, h * 0.87, w, h * 0.13);

  // Clouds layer
  const [cloudCanvas, cloudCtx] = createCanvas(w, h);
  cloudCtx.clearRect(0, 0, w, h);
  const cRand = seededRandom(9912);
  for (let i = 0; i < 240; i++) {
    const cx = cRand() * w;
    const cy = 28 + cRand() * (h - 56);
    const rx = 18 + cRand() * 78;
    const ry = 6 + cRand() * 20;
    const alpha = 0.08 + cRand() * 0.24;
    const g = cloudCtx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.6, `rgba(240,248,255,${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    cloudCtx.fillStyle = g;
    cloudCtx.beginPath();
    cloudCtx.ellipse(cx, cy, rx, ry, (cRand() - 0.5) * 0.45, 0, Math.PI * 2);
    cloudCtx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const clouds = new THREE.CanvasTexture(cloudCanvas);
  const specular = new THREE.CanvasTexture(specCanvas);

  return { map, clouds, specular };
}

/**
 * Generates high-contrast Lunar surface texture with dark basaltic maria & ray craters
 */
export function createMoonTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = createCanvas(w, h);
  const [bumpCanvas, bumpCtx] = createCanvas(w, h);

  ctx.fillStyle = '#9b9ea3';
  ctx.fillRect(0, 0, w, h);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, w, h);

  const rand = seededRandom(1969);

  // Lunar Maria (dark basaltic plains)
  const maria: [number, number, number, number][] = [
    [0.34, 0.38, 0.11, 0.14], // Oceanus Procellarum
    [0.44, 0.34, 0.07, 0.08], // Mare Imbrium
    [0.54, 0.42, 0.06, 0.06], // Mare Serenitatis
    [0.60, 0.49, 0.07, 0.06], // Mare Tranquillitatis
    [0.68, 0.47, 0.04, 0.05], // Mare Crisium
    [0.48, 0.55, 0.06, 0.05], // Mare Nubium
  ];
  for (const [mx, my, rx, ry] of maria) {
    const g = ctx.createRadialGradient(mx * w, my * h, 5, mx * w, my * h, rx * w);
    g.addColorStop(0, 'rgba(62, 66, 74, 0.85)');
    g.addColorStop(0.7, 'rgba(78, 82, 90, 0.45)');
    g.addColorStop(1, 'rgba(95, 98, 104, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(mx * w, my * h, rx * w, ry * h, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Regolith tonal noise
  for (let i = 0; i < 1800; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 1 + rand() * 7;
    const v = 125 + Math.floor((rand() - 0.5) * 65);
    ctx.fillStyle = `rgba(${v},${v},${v + 2},0.18)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Craters (floor + rim highlight)
  for (let i = 0; i < 220; i++) {
    const cx = rand() * w;
    const cy = 24 + rand() * (h - 48);
    const cr = 2 + Math.pow(rand(), 2.6) * 26;

    // Crater shadow floor
    ctx.fillStyle = 'rgba(58, 60, 66, 0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();

    // Bright rim
    ctx.strokeStyle = 'rgba(218, 220, 226, 0.52)';
    ctx.lineWidth = Math.max(1, cr * 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 1.04, 0, Math.PI * 2);
    ctx.stroke();

    // Bump depth + rim
    bumpCtx.fillStyle = 'rgba(30, 30, 30, 0.7)';
    bumpCtx.beginPath();
    bumpCtx.arc(cx, cy, cr * 0.9, 0, Math.PI * 2);
    bumpCtx.fill();

    bumpCtx.strokeStyle = 'rgba(240, 240, 240, 0.75)';
    bumpCtx.lineWidth = Math.max(1, cr * 0.18);
    bumpCtx.beginPath();
    bumpCtx.arc(cx, cy, cr * 1.06, 0, Math.PI * 2);
    bumpCtx.stroke();
  }

  // Tycho bright ejecta rays
  const tx = 0.48 * w;
  const ty = 0.76 * h;
  for (let r = 0; r < 14; r++) {
    const ang = (r / 14) * Math.PI * 2 + 0.15;
    const len = 35 + rand() * 85;
    ctx.strokeStyle = 'rgba(225, 228, 235, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + Math.cos(ang) * len, ty + Math.sin(ang) * len);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bumpCanvas);
  return { map, bump };
}

/**
 * Generates banded gas giant textures (Jupiter with Great Red Spot, Saturn, Uranus, Neptune)
 */
export function createBandedPlanetTexture(
  palette: string[],
  seed: number,
  hasRedSpot = false
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = createCanvas(w, h);
  const rand = seededRandom(seed);

  const bands = 24;
  for (let i = 0; i < bands; i++) {
    const y = (i / bands) * h;
    const bh = h / bands + 2;
    ctx.fillStyle = palette[i % palette.length];
    ctx.fillRect(0, y, w, bh);
  }

  // Turbulent eddies
  for (let i = 0; i < 160; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rx = 14 + rand() * 55;
    const ry = 2 + rand() * 7;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(40,22,10,0.12)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (hasRedSpot) {
    const g = ctx.createRadialGradient(w * 0.62, h * 0.64, 3, w * 0.62, h * 0.64, 24);
    g.addColorStop(0, '#c84b2c');
    g.addColorStop(0.65, '#a83c24');
    g.addColorStop(1, 'rgba(180, 90, 55, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(w * 0.62, h * 0.64, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates rocky/icy terrestrial planet texture (Mars, Mercury, Venus, Pluto, Europa)
 */
export function createRockyPlanetTexture(
  baseColor: string,
  accentColor: string,
  seed: number,
  polarIce = false
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = createCanvas(w, h);
  const rand = seededRandom(seed);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 140; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 6 + rand() * 38;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, accentColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.25 + rand() * 0.35;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (polarIce) {
    ctx.fillStyle = 'rgba(235, 244, 252, 0.85)';
    ctx.fillRect(0, 0, w, 14);
    ctx.fillRect(0, h - 14, w, 14);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates concentric translucent ring texture for Saturn & Uranus
 */
export function createRingTexture(baseHex: number): THREE.CanvasTexture {
  const w = 512;
  const h = 32;
  const [canvas, ctx] = createCanvas(w, h);
  const col = new THREE.Color(baseHex);
  const r = Math.floor(col.r * 255);
  const g = Math.floor(col.g * 255);
  const b = Math.floor(col.b * 255);

  for (let x = 0; x < w; x++) {
    const t = x / w;
    // Cassini Division gap around 0.62-0.67
    const cassini = t > 0.61 && t < 0.67 ? 0.08 : 1.0;
    const ripple = 0.55 + 0.45 * Math.sin(t * 95) * Math.cos(t * 27);
    const edgeFade = Math.sin(t * Math.PI);
    const alpha = Math.max(0, Math.min(0.92, edgeFade * ripple * cassini));
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
