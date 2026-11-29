import * as THREE from 'three';

export interface ProceduralTextureSet {
  grassLawn: THREE.CanvasTexture;
  platformTile: THREE.CanvasTexture;
  ticketHallFloor: THREE.CanvasTexture;
  waitingHallFloor: THREE.CanvasTexture;
  cafeParquet: THREE.CanvasTexture;
  asphaltRoad: THREE.CanvasTexture;
  trackBed: THREE.CanvasTexture;
  awningStripe: THREE.CanvasTexture;
  platformCurb: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  entranceSign: THREE.CanvasTexture;
  stationClock: THREE.CanvasTexture;
  departureBoard: THREE.CanvasTexture;
  wallTv: THREE.CanvasTexture;
  platformSign1: THREE.CanvasTexture;
  platformSign2: THREE.CanvasTexture;
  platformSign3: THREE.CanvasTexture;
  thoughtHappy: THREE.CanvasTexture;
  thoughtLove: THREE.CanvasTexture;
  thoughtAngry: THREE.CanvasTexture;
  radialRing: THREE.CanvasTexture;
  starBurst: THREE.CanvasTexture;
  getCoinPopupTexture: (amount: number) => THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function makePlatformSign(num: string, badgeHex: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#2B3A78';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = badgeHex;
  ctx.fillRect(10, 10, 86, 108);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, 53, 66);

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(114, 26, 122, 16);
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(114, 58, 98, 13);
  ctx.fillStyle = '#98B8B3';
  ctx.fillRect(114, 86, 76, 13);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  return tex;
}

function makeEntranceSign(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#2B3A78';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#EF8A23';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 54px Vazirmatn, Tahoma, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ایستگاه راه‌آهن', 256, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  return tex;
}

function makeClockTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#2B3A78';
  ctx.lineWidth = 16;
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = '#4B505E';
    ctx.lineWidth = i % 3 === 0 ? 8 : 4;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82);
    ctx.lineTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96);
    ctx.stroke();
  }

  ctx.strokeStyle = '#C0262D';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128, 66);
  ctx.stroke();

  ctx.strokeStyle = '#2B3A78';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(176, 146);
  ctx.stroke();

  ctx.fillStyle = '#EF8A23';
  ctx.beginPath();
  ctx.arc(128, 128, 12, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  return tex;
}

function makeDepartureBoardTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#2B3A78';
  ctx.fillRect(8, 8, 240, 24);
  ctx.fillStyle = '#EF8A23';
  ctx.fillRect(16, 14, 72, 12);

  const rowColors = ['#FACC15', '#38BDF8', '#4ADE80'];
  for (let r = 0; r < 3; r++) {
    const y = 44 + r * 26;
    ctx.fillStyle = rowColors[r];
    ctx.fillRect(16, y, 36, 14);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(64, y + 2, 118, 10);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(194, y + 2, 44, 10);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  return tex;
}

function makeWallTvTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 144);
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 144);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(12, 12, 232, 92);
  ctx.fillStyle = '#EF8A23';
  ctx.fillRect(24, 24, 96, 68);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(132, 28, 96, 16);
  ctx.fillRect(132, 54, 72, 12);
  ctx.fillStyle = '#C0262D';
  ctx.fillRect(12, 110, 232, 22);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  return tex;
}

function makeVectorThoughtBubble(mood: 'happy' | 'love' | 'angry'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  // Soft shadow puff
  ctx.fillStyle = 'rgba(30, 41, 59, 0.14)';
  ctx.beginPath();
  ctx.arc(66, 61, 33, 0, Math.PI * 2);
  ctx.fill();

  // Puffy white cloud drawn cleanly without emoji fonts
  ctx.fillStyle = '#FFFFFF';
  const circles = [
    [64, 54, 33],
    [37, 58, 21],
    [91, 58, 21],
    [47, 36, 21],
    [81, 36, 21],
  ];
  for (const [cx, cy, r] of circles) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(46, 95, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(36, 109, 4, 0, Math.PI * 2);
  ctx.fill();

  // Face disc
  ctx.fillStyle = mood === 'angry' ? '#FB923C' : '#FACC15';
  ctx.beginPath();
  ctx.arc(64, 53, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (mood === 'happy') {
    // Happy curved eyes
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(56, 49, 4.2, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(72, 49, 4.2, Math.PI, 0);
    ctx.stroke();

    // Rosy cheeks
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(50, 56, 3.2, 0, Math.PI * 2);
    ctx.arc(78, 56, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Wide smile
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(64, 55, 9.5, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (mood === 'love') {
    // Heart eyes
    ctx.fillStyle = '#C0262D';
    for (const ex of [55, 73]) {
      ctx.beginPath();
      ctx.arc(ex - 2.3, 47, 2.8, 0, Math.PI * 2);
      ctx.arc(ex + 2.3, 47, 2.8, 0, Math.PI * 2);
      ctx.lineTo(ex, 54);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#451A03';
    ctx.beginPath();
    ctx.arc(64, 58, 8.5, 0, Math.PI);
    ctx.fill();
  } else {
    // Angry brows + frown
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(51, 44);
    ctx.lineTo(60, 48);
    ctx.moveTo(77, 44);
    ctx.lineTo(68, 48);
    ctx.stroke();

    ctx.fillStyle = '#451A03';
    ctx.beginPath();
    ctx.arc(56, 51, 2.5, 0, Math.PI * 2);
    ctx.arc(72, 51, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(64, 65, 8, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRadialRingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.arc(64, 64, 44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#22C55E';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(64, 64, 44, -Math.PI / 2, Math.PI * 1.05);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(64, 64, 24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#16A34A';
  ctx.beginPath();
  ctx.arc(64, 64, 14, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarBurstTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = '#EF8A23';
  ctx.lineWidth = 5;
  ctx.beginPath();
  const spikes = 8;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 54 : 26;
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const px = 64 + Math.cos(a) * r;
    const py = 64 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.arc(64, 64, 18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCoinPopupCanvasTexture(amount: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(160, 80);
  ctx.clearRect(0, 0, 160, 80);

  const label = `+${Math.max(1, Math.round(amount))}`;
  ctx.font = '900 46px Vazirmatn, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 10;
  ctx.strokeText(label, 80, 42);
  ctx.fillStyle = '#FACC15';
  ctx.fillText(label, 80, 42);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Grass #6CC644 with gentle toy lawn checker
  const [cg, ctxg] = makeCanvas(256);
  ctxg.fillStyle = '#6CC644';
  ctxg.fillRect(0, 0, 256, 256);
  ctxg.fillStyle = '#63BA3D';
  ctxg.fillRect(0, 0, 128, 128);
  ctxg.fillRect(128, 128, 128, 128);
  const grassLawn = configureColorTexture(cg, 18, 18, maxAnisotropy);

  // 2. Platform checker tiles #98B8B3 / #8BABA6
  const [cp, ctxp] = makeCanvas(256);
  ctxp.fillStyle = '#98B8B3';
  ctxp.fillRect(0, 0, 256, 256);
  ctxp.fillStyle = '#8BABA6';
  ctxp.fillRect(0, 0, 128, 128);
  ctxp.fillRect(128, 128, 128, 128);
  const platformTile = configureColorTexture(cp, 17, 2, maxAnisotropy);

  // 3. Ticket-hall floor #D3D6DB
  const [cth, ctxth] = makeCanvas(256);
  ctxth.fillStyle = '#D3D6DB';
  ctxth.fillRect(0, 0, 256, 256);
  ctxth.fillStyle = '#C9CDD3';
  ctxth.fillRect(0, 0, 128, 128);
  ctxth.fillRect(128, 128, 128, 128);
  const ticketHallFloor = configureColorTexture(cth, 16, 4, maxAnisotropy);

  // 4. Waiting-hall floor #E6CBA6
  const [cwh, ctxwh] = makeCanvas(256);
  ctxwh.fillStyle = '#E6CBA6';
  ctxwh.fillRect(0, 0, 256, 256);
  ctxwh.fillStyle = '#DEC098';
  ctxwh.fillRect(0, 0, 128, 128);
  ctxwh.fillRect(128, 128, 128, 128);
  const waitingHallFloor = configureColorTexture(cwh, 8, 5, maxAnisotropy);

  // 5. Cafe parquet #B27B57
  const [ccafe, ctxcafe] = makeCanvas(256);
  ctxcafe.fillStyle = '#B27B57';
  ctxcafe.fillRect(0, 0, 256, 256);
  ctxcafe.fillStyle = '#A46D49';
  for (let y = 0; y < 256; y += 64) {
    ctxcafe.fillRect(0, y, 128, 30);
    ctxcafe.fillRect(128, y + 32, 128, 30);
  }
  const cafeParquet = configureColorTexture(ccafe, 6, 4, maxAnisotropy);

  // 6. Asphalt road #4B505E
  const [casph, ctxasph] = makeCanvas(256);
  ctxasph.fillStyle = '#4B505E';
  ctxasph.fillRect(0, 0, 256, 256);
  const asphaltRoad = configureColorTexture(casph, 12, 2, maxAnisotropy);

  // 7. Track bed #5A7A82 with maroon bands #7B4B5C
  const [ctrk, ctxtrk] = makeCanvas(256);
  ctxtrk.fillStyle = '#5A7A82';
  ctxtrk.fillRect(0, 0, 256, 256);
  ctxtrk.fillStyle = '#7B4B5C';
  for (let y = 0; y < 256; y += 64) {
    ctxtrk.fillRect(0, y + 14, 256, 22);
  }
  const trackBed = configureColorTexture(ctrk, 12, 4, maxAnisotropy);

  // 8. Blue-white striped canopies (#2B3A78 & #FFFFFF)
  const [cawn, ctxawn] = makeCanvas(256, 128);
  ctxawn.fillStyle = '#FFFFFF';
  ctxawn.fillRect(0, 0, 256, 128);
  ctxawn.fillStyle = '#2B3A78';
  for (let x = 0; x < 256; x += 64) {
    ctxawn.fillRect(x, 0, 32, 128);
  }
  const awningStripe = configureColorTexture(cawn, 5, 1, maxAnisotropy);

  // 9. Platform white/yellow safety edge line
  const [ccurb, ctxcurb] = makeCanvas(256, 64);
  ctxcurb.fillStyle = '#FFFFFF';
  ctxcurb.fillRect(0, 0, 256, 32);
  ctxcurb.fillStyle = '#FACC15';
  ctxcurb.fillRect(0, 32, 256, 32);
  const platformCurb = configureColorTexture(ccurb, 16, 1, maxAnisotropy);

  // 10. Diagonal Hazard Stripe for locomotives
  const [chaz, ctxhaz] = makeCanvas(128);
  ctxhaz.fillStyle = '#FFFFFF';
  ctxhaz.fillRect(0, 0, 128, 128);
  ctxhaz.fillStyle = '#EF8A23';
  for (let i = -128; i < 256; i += 32) {
    ctxhaz.beginPath();
    ctxhaz.moveTo(i, 0);
    ctxhaz.lineTo(i + 16, 0);
    ctxhaz.lineTo(i - 48, 128);
    ctxhaz.lineTo(i - 64, 128);
    ctxhaz.closePath();
    ctxhaz.fill();
  }
  const hazardStripe = configureColorTexture(chaz, 2, 1, maxAnisotropy);

  const entranceSign = makeEntranceSign(maxAnisotropy);
  const stationClock = makeClockTexture(maxAnisotropy);
  const departureBoard = makeDepartureBoardTexture(maxAnisotropy);
  const wallTv = makeWallTvTexture(maxAnisotropy);
  const platformSign1 = makePlatformSign('1', '#2B3A78', maxAnisotropy);
  const platformSign2 = makePlatformSign('2', '#C0262D', maxAnisotropy);
  const platformSign3 = makePlatformSign('3', '#EF8A23', maxAnisotropy);
  const thoughtHappy = makeVectorThoughtBubble('happy');
  const thoughtLove = makeVectorThoughtBubble('love');
  const thoughtAngry = makeVectorThoughtBubble('angry');
  const radialRing = makeRadialRingTexture();
  const starBurst = makeStarBurstTexture();

  const coinPopupCache = new Map<number, THREE.CanvasTexture>();
  const getCoinPopupTexture = (amount: number): THREE.CanvasTexture => {
    const key = Math.max(1, Math.round(amount));
    let tex = coinPopupCache.get(key);
    if (!tex) {
      tex = makeCoinPopupCanvasTexture(key);
      coinPopupCache.set(key, tex);
    }
    return tex;
  };

  return {
    grassLawn,
    platformTile,
    ticketHallFloor,
    waitingHallFloor,
    cafeParquet,
    asphaltRoad,
    trackBed,
    awningStripe,
    platformCurb,
    hazardStripe,
    entranceSign,
    stationClock,
    departureBoard,
    wallTv,
    platformSign1,
    platformSign2,
    platformSign3,
    thoughtHappy,
    thoughtLove,
    thoughtAngry,
    radialRing,
    starBurst,
    getCoinPopupTexture,
    dispose: () => {
      grassLawn.dispose();
      platformTile.dispose();
      ticketHallFloor.dispose();
      waitingHallFloor.dispose();
      cafeParquet.dispose();
      asphaltRoad.dispose();
      trackBed.dispose();
      awningStripe.dispose();
      platformCurb.dispose();
      hazardStripe.dispose();
      entranceSign.dispose();
      stationClock.dispose();
      departureBoard.dispose();
      wallTv.dispose();
      platformSign1.dispose();
      platformSign2.dispose();
      platformSign3.dispose();
      thoughtHappy.dispose();
      thoughtLove.dispose();
      thoughtAngry.dispose();
      radialRing.dispose();
      starBurst.dispose();
      for (const tex of coinPopupCache.values()) {
        tex.dispose();
      }
      coinPopupCache.clear();
    },
  };
}
