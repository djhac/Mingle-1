import * as THREE from 'three';

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, maxAniso = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createWoodPlankTexture(baseHex: string, grainHex: string, repeat = 4, maxAniso = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const planks = 8;
  const ph = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    const shade = (i % 2 === 0 ? 1 : -1) * 0.04;
    ctx.fillStyle = shade > 0 ? 'rgba(255,245,230,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 512, ph);

    // Subtle grain streaks
    ctx.strokeStyle = grainHex;
    ctx.globalAlpha = 0.22;
    for (let g = 0; g < 18; g++) {
      ctx.lineWidth = 1 + (g % 2);
      const gy = y + 4 + ((g * 19 + i * 7) % (ph - 8));
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + Math.sin(g) * 4, 340, gy - Math.cos(g) * 4, 512, gy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Plank seam
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(0, y, 512, 2);

    // Staggered end joint
    const jointX = ((i * 173 + 90) % 440) + 36;
    ctx.fillRect(jointX, y, 2, ph);
  }
  return finalizeTexture(c, repeat, repeat, maxAniso);
}

export function createArcadeFloorTexture(repeat = 6, maxAniso = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const half = 256;

  ctx.fillStyle = '#1f2536';
  ctx.fillRect(0, 0, half, half);
  ctx.fillRect(half, half, half, half);

  ctx.fillStyle = '#29324a';
  ctx.fillRect(half, 0, half, half);
  ctx.fillRect(0, half, half, half);

  // Subtle geometric diamond flecks
  ctx.strokeStyle = 'rgba(105, 145, 255, 0.14)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, half - 20, half - 20);
  ctx.strokeRect(half + 10, half + 10, half - 20, half - 20);

  ctx.strokeStyle = 'rgba(255, 196, 102, 0.1)';
  ctx.beginPath();
  ctx.moveTo(half + 40, half / 2);
  ctx.lineTo(half + half / 2, 40);
  ctx.lineTo(512 - 40, half / 2);
  ctx.lineTo(half + half / 2, half - 40);
  ctx.closePath();
  ctx.stroke();

  return finalizeTexture(c, repeat, repeat, maxAniso);
}

export function createSandTexture(repeat = 5, maxAniso = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8aa78';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 45; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,244,214,0.16)' : 'rgba(120,86,48,0.12)';
    ctx.lineWidth = 6;
    const y = (i / 45) * 512;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + Math.sin(i * 0.7) * 8, 340, y - Math.cos(i * 0.5) * 8, 512, y);
    ctx.stroke();
  }
  return finalizeTexture(c, repeat, repeat, maxAniso);
}

export function createRugTexture(colorHex: string, maxAniso = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 512, 384);

  ctx.strokeStyle = 'rgba(255,244,225,0.28)';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, 464, 336);
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, 416, 288);

  // Woven motif diamonds
  ctx.fillStyle = 'rgba(255,235,195,0.22)';
  for (let x = 110; x <= 402; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 152);
    ctx.lineTo(x + 32, 192);
    ctx.lineTo(x, 232);
    ctx.lineTo(x - 32, 192);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeTexture(c, 1, 1, maxAniso);
}

export function createSignTexture(title: string, accentHex: string, maxAniso = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 164);

  ctx.fillStyle = accentHex;
  ctx.font = '700 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 98);

  return finalizeTexture(c, 1, 1, maxAniso);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.48)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.2)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createArcadeScreenTexture(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#101522';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  for (let y = 30; y < 220; y += 36) {
    ctx.beginPath();
    ctx.moveTo(28, y);
    ctx.lineTo(228, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(88, 178, 80, 14);
  ctx.fillStyle = '#f2c94c';
  ctx.beginPath();
  ctx.arc(128, 110, 18, 0.4, Math.PI * 2 - 0.4);
  ctx.lineTo(128, 110);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
