import * as THREE from 'three';

export interface ProceduralTextures {
  asphaltMap: THREE.CanvasTexture;
  snowGrainMap: THREE.CanvasTexture;
  timberWallMap: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  roofShingleMap: THREE.CanvasTexture;
  awningMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  snowflakeMap: THREE.CanvasTexture;
  glowDiscMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  // 1. Subtle slate-blue winter asphalt / cobblestone road texture
  const [asphC, asphCtx] = makeCanvas(256, 256);
  asphCtx.fillStyle = '#3c4550';
  asphCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 50 + Math.floor(Math.random() * 28);
    asphCtx.fillStyle = `rgb(${v}, ${v + 6}, ${v + 13})`;
    asphCtx.fillRect(x, y, 2, 2);
  }
  // Faint frosted stone paver grid
  asphCtx.strokeStyle = 'rgba(28, 35, 44, 0.32)';
  asphCtx.lineWidth = 1;
  for (let y = 0; y < 256; y += 32) {
    asphCtx.beginPath();
    asphCtx.moveTo(0, y);
    asphCtx.lineTo(256, y);
    asphCtx.stroke();
    const offset = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = offset; x < 256; x += 32) {
      asphCtx.beginPath();
      asphCtx.moveTo(x, y);
      asphCtx.lineTo(x, y + 32);
      asphCtx.stroke();
    }
  }
  const asphaltMap = finalizeColorTex(asphC, 12, 12, maxAniso);

  // 2. Crisp sparkling snow surface texture
  const [snowC, snowCtx] = makeCanvas(256, 256);
  snowCtx.fillStyle = '#f2f7fd';
  snowCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1 + Math.random() * 3.5;
    snowCtx.fillStyle = Math.random() > 0.45 ? 'rgba(214, 229, 245, 0.35)' : 'rgba(255, 255, 255, 0.72)';
    snowCtx.beginPath();
    snowCtx.arc(x, y, r, 0, Math.PI * 2);
    snowCtx.fill();
  }
  // Tiny ice-crystal glints
  for (let i = 0; i < 110; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    snowCtx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    snowCtx.fillRect(x, y, 2, 2);
  }
  const snowGrainMap = finalizeColorTex(snowC, 8, 8, maxAniso);

  // 3. Warm alpine timber siding texture
  const [timC, timCtx] = makeCanvas(128, 128);
  timCtx.fillStyle = '#b98356';
  timCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    const shade = Math.floor((Math.random() - 0.5) * 18);
    timCtx.fillStyle = `rgb(${180 + shade}, ${126 + shade}, ${82 + shade})`;
    timCtx.fillRect(0, y, 128, 15);
    timCtx.fillStyle = 'rgba(58, 36, 20, 0.38)';
    timCtx.fillRect(0, y + 15, 128, 1);
    for (let g = 0; g < 18; g++) {
      timCtx.fillStyle = 'rgba(84, 52, 28, 0.14)';
      timCtx.fillRect(Math.random() * 128, y + Math.random() * 14, 18 + Math.random() * 28, 1);
    }
  }
  const timberWallMap = finalizeColorTex(timC, 2, 1.5, maxAniso);

  // 4. River-stone foundation texture
  const [stC, stCtx] = makeCanvas(128, 128);
  stCtx.fillStyle = '#6c727a';
  stCtx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    const off = row % 2 === 0 ? 0 : 18;
    for (let col = -1; col < 5; col++) {
      const x = col * 36 + off;
      const v = 104 + Math.floor(Math.random() * 34);
      stCtx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 3})`;
      stCtx.beginPath();
      stCtx.roundRect(x + 2, y + 2, 32, 28, 5);
      stCtx.fill();
    }
  }
  const stoneMap = finalizeColorTex(stC, 2, 1, maxAniso);

  // 5. Roof shingle texture
  const [rfC, rfCtx] = makeCanvas(128, 128);
  rfCtx.fillStyle = '#5c4138';
  rfCtx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 8; row++) {
    const y = row * 16;
    const off = row % 2 === 0 ? 0 : 8;
    for (let x = -8; x < 128; x += 16) {
      const v = Math.floor((Math.random() - 0.5) * 20);
      rfCtx.fillStyle = `rgb(${94 + v}, ${62 + v}, ${54 + v})`;
      rfCtx.fillRect(x + off + 1, y + 1, 14, 14);
    }
  }
  const roofShingleMap = finalizeColorTex(rfC, 3, 2, maxAniso);

  // 6. Red & cream bakery striped awning
  const [awC, awCtx] = makeCanvas(128, 64);
  for (let i = 0; i < 8; i++) {
    awCtx.fillStyle = i % 2 === 0 ? '#c33f3b' : '#f7efe3';
    awCtx.fillRect(i * 16, 0, 16, 64);
  }
  const awningMap = finalizeColorTex(awC, 1, 1, maxAniso);

  // 7. Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(128, 128);
  const grad = csCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(20, 32, 48, 0.52)');
  grad.addColorStop(0.55, 'rgba(28, 46, 68, 0.24)');
  grad.addColorStop(1, 'rgba(28, 46, 68, 0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(csC);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // 8. Soft snowflake sprite
  const [sfC, sfCtx] = makeCanvas(64, 64);
  const sfGrad = sfCtx.createRadialGradient(32, 32, 4, 32, 32, 28);
  sfGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  sfGrad.addColorStop(0.55, 'rgba(235, 245, 255, 0.85)');
  sfGrad.addColorStop(1, 'rgba(220, 238, 255, 0)');
  sfCtx.fillStyle = sfGrad;
  sfCtx.fillRect(0, 0, 64, 64);
  const snowflakeMap = new THREE.CanvasTexture(sfC);
  snowflakeMap.colorSpace = THREE.SRGBColorSpace;

  // 9. Warm streetlamp ground glow disc
  const [glC, glCtx] = makeCanvas(128, 128);
  const glGrad = glCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  glGrad.addColorStop(0, 'rgba(255, 206, 120, 0.52)');
  glGrad.addColorStop(0.5, 'rgba(255, 184, 96, 0.18)');
  glGrad.addColorStop(1, 'rgba(255, 184, 96, 0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 128, 128);
  const glowDiscMap = new THREE.CanvasTexture(glC);
  glowDiscMap.colorSpace = THREE.SRGBColorSpace;

  return {
    asphaltMap,
    snowGrainMap,
    timberWallMap,
    stoneMap,
    roofShingleMap,
    awningMap,
    contactShadowMap,
    snowflakeMap,
    glowDiscMap,
    dispose: () => {
      asphaltMap.dispose();
      snowGrainMap.dispose();
      timberWallMap.dispose();
      stoneMap.dispose();
      roofShingleMap.dispose();
      awningMap.dispose();
      contactShadowMap.dispose();
      snowflakeMap.dispose();
      glowDiscMap.dispose();
    },
  };
}
