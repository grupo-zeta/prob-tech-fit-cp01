/**
 * COMPASSO COGNITIVO — Motor WebGL 3D (Three.js)
 * Bússola Escultural em Ouro Champagne & Esmeralda + Pentagrama Orbital 4/4 + Ondas de Sintonia
 * Metáfora dupla: Direção (N · L · S · O) + Ritmo ("Perdendo o Compasso" → "No Mesmo Compasso" 4/4)
 */
(function () {
  'use strict';

  const THREE = window.THREE;
  const canvas = document.getElementById('compass3dCanvas');
  const journey = document.getElementById('jornada');
  if (!THREE || !canvas || !journey) return;

  // --- UI HUD bindings ---
  const azimuthEl = document.getElementById('hudAzimuth');
  const cardinalTagEl = document.getElementById('hudCardinalTag');
  const rhythmStateEl = document.getElementById('hudRhythmState');
  const beatDots = Array.from(document.querySelectorAll('#hudBeats i'));
  const railFillEl = document.getElementById('cardinalRailFill');
  const railBtns = Array.from(document.querySelectorAll('[data-cardinal-jump]'));
  const chapterEls = Array.from(document.querySelectorAll('.cardinal-chapter'));
  const hotspotEls = Array.from(document.querySelectorAll('.c3d-hotspot'));
  const audioBtn = document.getElementById('audioRhythmBtn');
  const pauseBtn = document.getElementById('pause3dBtn');
  const scrollBar = document.getElementById('globalScrollBar');

  const CARDINALS = [
    {
      key: 'N',
      name: 'NORTE',
      measure: '1/4',
      deg: 0,
      needleAngle: 0,
      tag: '1/4 · PERDENDO O COMPASSO',
      state: 'PERDENDO O COMPASSO · FORA DE FASE',
      accent: 0xea6d36,
      waveMindColor: 0xff6e3d,
      sync: 0.0,       // 0 = completely out of sync, 1 = perfect 4/4 harmony
      bpm: 118,
      jitter: 1.0,
      camPos: [0.55, 5.15, 6.95],
      camLook: [0, 0.34, 0],
      rootRot: [0.09, -0.10, 0.02],
    },
    {
      key: 'L',
      name: 'LESTE',
      measure: '2/4',
      deg: 90,
      needleAngle: -Math.PI * 0.5,
      tag: '2/4 · COMPASSO QUEBRADO',
      state: 'COMPASSO QUEBRADO · RITMO ACELERADO',
      accent: 0xf2c687,
      waveMindColor: 0xf4b660,
      sync: 0.30,
      bpm: 132,
      jitter: 0.58,
      camPos: [5.45, 4.45, 5.35],
      camLook: [0, 0.36, 0],
      rootRot: [0.05, -0.16, -0.02],
    },
    {
      key: 'S',
      name: 'SUL',
      measure: '3/4',
      deg: 180,
      needleAngle: -Math.PI,
      tag: '3/4 · ENTRANDO EM SINTONIA',
      state: 'ENTRANDO EM SINTONIA · ECO-FPS LOCAL',
      accent: 0x6be2b2,
      waveMindColor: 0x5be5ae,
      sync: 0.80,
      bpm: 76,
      jitter: 0.12,
      camPos: [-5.15, 4.7, 5.85],
      camLook: [0, 0.34, 0],
      rootRot: [0.09, 0.16, 0.02],
    },
    {
      key: 'O',
      name: 'OESTE',
      measure: '4/4',
      deg: 270,
      needleAngle: -Math.PI * 1.5,
      tag: '4/4 · NO MESMO COMPASSO',
      state: 'NO MESMO COMPASSO · CADÊNCIA 4/4',
      accent: 0xffd18a,
      waveMindColor: 0x7ef2c2,
      sync: 1.0,
      bpm: 60,
      jitter: 0.0,
      camPos: [0.0, 6.85, 5.25],
      camLook: [0, 0.24, 0],
      rootRot: [0.03, 0.0, 0.0],
    },
  ];

  // --- WebGL Renderer ---
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch (_) {
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.1, 80);
  camera.position.set(0.55, 5.15, 6.95);

  // --- Procedural Luxury Studio Environment (PMREM) ---
  function buildStudioEnvMap() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x06120f);

    const panels = [
      { pos: [0, 8, 2], rot: [Math.PI / 2, 0, 0], scale: [12, 8, 1], color: 0xfff0d6, intensity: 2.8 },
      { pos: [-9, 3, 4], rot: [0, Math.PI / 2.2, 0], scale: [10, 6, 1], color: 0xff9359, intensity: 2.3 },
      { pos: [9, 2, -2], rot: [0, -Math.PI / 2.2, 0], scale: [10, 6, 1], color: 0x6be2b2, intensity: 2.3 },
      { pos: [0, -6, 0], rot: [-Math.PI / 2, 0, 0], scale: [14, 14, 1], color: 0x102922, intensity: 1.2 },
      { pos: [0, 4, -9], rot: [0, 0, 0], scale: [10, 5, 1], color: 0xe8c79b, intensity: 1.6 },
    ];
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    for (const p of panels) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.color).multiplyScalar(p.intensity),
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(planeGeo, mat);
      m.position.set(...p.pos);
      m.rotation.set(...p.rot);
      m.scale.set(...p.scale);
      envScene.add(m);
    }
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  }
  scene.environment = buildStudioEnvMap();

  // --- Studio Lights ---
  scene.add(new THREE.AmbientLight(0xd9e8e1, 0.58));
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.95);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);

  const rimCoral = new THREE.PointLight(0xea6d36, 3.0, 18);
  rimCoral.position.set(-4.5, 2.5, 3.5);
  scene.add(rimCoral);

  const rimMint = new THREE.PointLight(0x6be2b2, 2.8, 18);
  rimMint.position.set(4.5, 1.8, -2.5);
  scene.add(rimMint);

  const coreAccentLight = new THREE.PointLight(0xea6d36, 2.4, 10);
  coreAccentLight.position.set(0, 1.1, 0);
  scene.add(coreAccentLight);

  // --- High-Res Engraved Musical Compass Dial Texture (2048x2048) ---
  function createDialTexture() {
    const size = 2048;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const R = size * 0.48;

    // Deep emerald sunburst
    const grad = ctx.createRadialGradient(cx, cy, R * 0.04, cx, cy, R);
    grad.addColorStop(0, '#163930');
    grad.addColorStop(0.50, '#0a1c17');
    grad.addColorStop(0.88, '#06120f');
    grad.addColorStop(1, '#040a08');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 5 engraved concentric musical stave lines inside the dial!
    for (let s = 0; s < 5; s++) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * (0.43 + s * 0.032), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(232,199,155,0.22)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Outer precision rings
    for (const [rf, alpha, lw] of [[0.94, 0.30, 3], [0.87, 0.54, 4.5], [0.27, 0.28, 2.5]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * rf, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(232,199,155,${alpha})`;
      ctx.lineWidth = lw;
      ctx.stroke();
    }

    // 4 Musical Double-Barlines dividing the dial into 4 equal 4/4 quadrants (45°, 135°, 225°, 315°)
    for (let q = 0; q < 4; q++) {
      const ang = ((q * 90 + 45 - 90) * Math.PI) / 180;
      for (const offset of [-0.012, 0.012]) {
        const a = ang + offset;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * R * 0.41, cy + Math.sin(a) * R * 0.41);
        ctx.lineTo(cx + Math.cos(a) * R * 0.86, cy + Math.sin(a) * R * 0.86);
        ctx.strokeStyle = 'rgba(232,199,155,0.28)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    // 72 precision ticks + 16 sixteenth-beat subdivisions
    for (let i = 0; i < 72; i++) {
      const deg = i * 5;
      const rad = ((deg - 90) * Math.PI) / 180;
      const isCard = deg % 90 === 0;
      const isMajor = deg % 30 === 0;
      const rOut = R * 0.935;
      const rIn = R * (isCard ? 0.81 : isMajor ? 0.855 : 0.892);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * rIn, cy + Math.sin(rad) * rIn);
      ctx.lineTo(cx + Math.cos(rad) * rOut, cy + Math.sin(rad) * rOut);
      ctx.strokeStyle = isCard ? '#f4b07a' : isMajor ? '#e8c79b' : 'rgba(232,199,155,0.34)';
      ctx.lineWidth = isCard ? 9 : isMajor ? 4.5 : 2.2;
      ctx.lineCap = 'round';
      ctx.stroke();

      if (isMajor && !isCard) {
        const rt = R * 0.785;
        ctx.save();
        ctx.translate(cx + Math.cos(rad) * rt, cy + Math.sin(rad) * rt);
        ctx.rotate(rad + Math.PI / 2);
        ctx.font = '700 32px Consolas, monospace';
        ctx.fillStyle = 'rgba(232,199,155,0.52)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(deg).padStart(3, '0') + '°', 0, 0);
        ctx.restore();
      }
    }

    // 8-point engraved compass rose star
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const len = i % 2 === 0 ? R * 0.52 : R * 0.34;
      const halfW = i % 2 === 0 ? 40 : 22;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, -halfW);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? 'rgba(234,109,54,0.48)' : 'rgba(232,199,155,0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, halfW);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(107,226,178,0.14)';
      ctx.fill();
      ctx.restore();
    }

    // Bold Cardinal Letters N · L · S · O + 4/4 Time Signature Sub-Engravings
    const cards = [
      { txt: 'N', sub: '1/4', deg: 0, color: '#ff8a52' },
      { txt: 'L', sub: '2/4', deg: 90, color: '#f4d3a1' },
      { txt: 'S', sub: '3/4', deg: 180, color: '#78ebb9' },
      { txt: 'O', sub: '4/4', deg: 270, color: '#ffe0a3' },
    ];
    for (const cd of cards) {
      const rad = ((cd.deg - 90) * Math.PI) / 180;
      const rt = R * 0.705;
      ctx.save();
      ctx.translate(cx + Math.cos(rad) * rt, cy + Math.sin(rad) * rt);
      ctx.font = '700 124px Georgia, serif';
      ctx.fillStyle = cd.color;
      ctx.shadowColor = cd.color;
      ctx.shadowBlur = 22;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cd.txt, 0, 0);
      ctx.restore();

      const rs = R * 0.575;
      ctx.save();
      ctx.translate(cx + Math.cos(rad) * rs, cy + Math.sin(rad) * rs);
      ctx.font = '700 40px Consolas, monospace';
      ctx.fillStyle = 'rgba(246,234,214,0.62)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cd.sub, 0, 0);
      ctx.restore();
    }

    // Subtle wordmark & 4/4 emblem
    ctx.font = 'italic 600 48px Georgia, serif';
    ctx.fillStyle = 'rgba(246,234,214,0.38)';
    ctx.textAlign = 'center';
    ctx.fillText('compasso.', cx, cy + R * 0.34);

    ctx.font = '700 32px Consolas, monospace';
    ctx.fillStyle = 'rgba(107,226,178,0.44)';
    ctx.fillText('4 / 4 · RITMO', cx, cy - R * 0.33);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createGlowSpriteTexture() {
    const s = 64;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,232,190,0.85)');
    g.addColorStop(0.7, 'rgba(255,180,115,0.22)');
    g.addColorStop(1, 'rgba(255,160,100,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    return new THREE.CanvasTexture(c);
  }
  const glowTex = createGlowSpriteTexture();

  // --- Shared PBR Materials ---
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe8c28a,
    metalness: 0.92,
    roughness: 0.22,
  });
  const warmGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a464,
    metalness: 0.9,
    roughness: 0.28,
  });
  const emeraldMetalMat = new THREE.MeshStandardMaterial({
    color: 0x0e2520,
    metalness: 0.78,
    roughness: 0.32,
  });

  // --- Root Assembly ---
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  // =========================================================================
  // 1. SCULPTURAL COMPASS BASE & FULLY UNOBSTRUCTED DIAL
  // =========================================================================
  const compassGroup = new THREE.Group();
  rootGroup.add(compassGroup);

  const baseBody = new THREE.Mesh(
    new THREE.CylinderGeometry(2.12, 2.22, 0.34, 96),
    emeraldMetalMat
  );
  baseBody.position.y = -0.17;
  compassGroup.add(baseBody);

  const bottomTrim = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.045, 20, 96),
    warmGoldMat
  );
  bottomTrim.rotation.x = Math.PI / 2;
  bottomTrim.position.y = -0.32;
  compassGroup.add(bottomTrim);

  const topBezel = new THREE.Mesh(
    new THREE.TorusGeometry(2.06, 0.115, 28, 120),
    goldMat
  );
  topBezel.rotation.x = Math.PI / 2;
  topBezel.position.y = 0.03;
  compassGroup.add(topBezel);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.9, 0.025, 16, 100),
    warmGoldMat
  );
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.055;
  compassGroup.add(innerRing);

  // 72 knurled brass grip teeth around outer bezel
  const knurlGeo = new THREE.BoxGeometry(0.035, 0.14, 0.055);
  const knurlInst = new THREE.InstancedMesh(knurlGeo, warmGoldMat, 72);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 2.18, -0.06, Math.sin(a) * 2.18);
    dummy.rotation.set(0, -a, 0);
    dummy.updateMatrix();
    knurlInst.setMatrixAt(i, dummy.matrix);
  }
  compassGroup.add(knurlInst);

  // Engraved Dial Disk (rotated +90° around Y so Canvas N aligns strictly with -Z North!)
  const dialDisk = new THREE.Mesh(
    new THREE.CylinderGeometry(1.92, 1.92, 0.04, 96),
    new THREE.MeshStandardMaterial({
      map: createDialTexture(),
      metalness: 0.34,
      roughness: 0.44,
    })
  );
  dialDisk.position.y = 0.01;
  dialDisk.rotation.y = Math.PI / 2;
  compassGroup.add(dialDisk);

  // 4 Cardinal Crown Lugs + Dynamic Glowing Crystal Beacons (N=-Z, L=+X, S=+Z, O=-X)
  const cardinalBeaconMats = [];
  const cardinalCoords = [
    { pos: [0, 0.11, -2.07], color: 0xea6d36 }, // N (1/4)
    { pos: [2.07, 0.11, 0], color: 0xf2c687 },  // L (2/4)
    { pos: [0, 0.11, 2.07], color: 0x6be2b2 },  // S (3/4)
    { pos: [-2.07, 0.11, 0], color: 0xffd18a }, // O (4/4)
  ];
  for (const cc of cardinalCoords) {
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.12, 24), goldMat);
    lug.position.set(cc.pos[0], 0.05, cc.pos[2]);
    compassGroup.add(lug);

    const bMat = new THREE.MeshStandardMaterial({
      color: cc.color,
      emissive: cc.color,
      emissiveIntensity: 0.45,
      metalness: 0.2,
      roughness: 0.15,
    });
    cardinalBeaconMats.push(bMat);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.088, 0), bMat);
    gem.position.set(cc.pos[0], 0.17, cc.pos[2]);
    gem.scale.set(1, 0.74, 1);
    compassGroup.add(gem);
  }

  // =========================================================================
  // 2. SCULPTED 3D MAGNETIC NEEDLE + LOW-PROFILE ACOUSTIC PIVOT JEWEL
  // =========================================================================
  const needleGroup = new THREE.Group();
  needleGroup.position.y = 0.13;
  compassGroup.add(needleGroup);

  const northBladeMat = new THREE.MeshStandardMaterial({
    color: 0xff7b42,
    emissive: 0xea6d36,
    emissiveIntensity: 0.78,
    metalness: 0.45,
    roughness: 0.2,
  });
  const northBlade = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.72, 4), northBladeMat);
  northBlade.rotation.x = -Math.PI / 2;
  northBlade.scale.set(0.86, 1, 0.26);
  northBlade.position.z = -0.89;
  needleGroup.add(northBlade);

  const southBladeMat = new THREE.MeshStandardMaterial({
    color: 0xa4c6bc,
    emissive: 0x1b4238,
    emissiveIntensity: 0.28,
    metalness: 0.85,
    roughness: 0.24,
  });
  const southBlade = new THREE.Mesh(new THREE.ConeGeometry(0.145, 1.52, 4), southBladeMat);
  southBlade.rotation.x = Math.PI / 2;
  southBlade.scale.set(0.8, 1, 0.24);
  southBlade.position.z = 0.78;
  needleGroup.add(southBlade);

  const pivotRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.048, 18, 48), goldMat);
  pivotRing.rotation.x = Math.PI / 2;
  needleGroup.add(pivotRing);

  const pivotCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 36), goldMat);
  pivotCap.position.y = 0.04;
  needleGroup.add(pivotCap);

  // Glowing Acoustic Beat Heart (pulses cleanly on each beat 1-2-3-4)
  const coreHeartMat = new THREE.MeshStandardMaterial({
    color: 0xffd7a3,
    emissive: 0xea6d36,
    emissiveIntensity: 1.35,
    roughness: 0.12,
    metalness: 0.2,
  });
  const coreHeart = new THREE.Mesh(new THREE.SphereGeometry(0.135, 32, 32), coreHeartMat);
  coreHeart.position.y = 0.16;
  needleGroup.add(coreHeart);

  // =========================================================================
  // 3. FLOATING 3D CIRCULAR MUSICAL STAFF (PENTAGRAMA 4/4) + 4 BARLINES
  // =========================================================================
  const staffGroup = new THREE.Group();
  rootGroup.add(staffGroup);

  const STAFF_RADIUS = 2.34;
  const STAFF_Y = [0.40, 0.56, 0.72, 0.88, 1.04]; // 5 lines of a musical staff!
  const staffLineMats = [];

  for (let i = 0; i < 5; i++) {
    const lineMat = new THREE.MeshStandardMaterial({
      color: 0xe8c79b,
      emissive: 0x3b2a14,
      emissiveIntensity: 0.25,
      metalness: 0.88,
      roughness: 0.24,
      transparent: true,
      opacity: i === 2 ? 0.82 : 0.56,
    });
    staffLineMats.push(lineMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(STAFF_RADIUS, 0.011, 14, 140), lineMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = STAFF_Y[i];
    staffGroup.add(ring);
  }

  // 4 Vertical Glowing Measure Bars (Barras de Compasso aligned with N, L, S, O!)
  const barlineMats = [];
  const barAngles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI]; // N (-Z), L (+X), S (+Z), O (-X)
  for (let i = 0; i < 4; i++) {
    const a = barAngles[i];
    const bMat = new THREE.MeshStandardMaterial({
      color: 0xf4d8ae,
      emissive: CARDINALS[i].accent,
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.22,
    });
    barlineMats.push(bMat);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.74, 16), bMat);
    bar.position.set(Math.cos(a) * STAFF_RADIUS, 0.72, Math.sin(a) * STAFF_RADIUS);
    staffGroup.add(bar);

    // Finial pearl atop each measure bar
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.048, 18, 18), bMat);
    pearl.position.set(Math.cos(a) * STAFF_RADIUS, 1.11, Math.sin(a) * STAFF_RADIUS);
    staffGroup.add(pearl);
  }

  // 16 Musical Beat Notes (4 beats per quadrant orbiting smoothly on the 5 staff lines)
  const NOTE_COUNT = 16;
  const notes = [];
  const noteGeo = new THREE.SphereGeometry(0.062, 20, 20);
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.24, 8);
  for (let i = 0; i < NOTE_COUNT; i++) {
    const isDownbeat = i % 4 === 0;
    const nMat = new THREE.MeshStandardMaterial({
      color: isDownbeat ? 0xffe4b8 : 0xf4c28c,
      emissive: isDownbeat ? 0xffa85c : 0xea6d36,
      emissiveIntensity: isDownbeat ? 1.15 : 0.65,
      metalness: 0.35,
      roughness: 0.18,
    });
    const g = new THREE.Group();
    const head = new THREE.Mesh(noteGeo, nMat);
    head.scale.set(1.22, 0.85, 0.88);
    g.add(head);
    const stem = new THREE.Mesh(stemGeo, warmGoldMat);
    stem.position.set(0.055, 0.12, 0);
    g.add(stem);
    staffGroup.add(g);
    notes.push({
      group: g,
      mat: nMat,
      baseAngle: (i / NOTE_COUNT) * Math.PI * 2 - Math.PI / 2,
      lineIdx: (i * 2) % 5,
      seed: i * 1.618,
      isDownbeat,
    });
  }

  // =========================================================================
  // 4. TWO LIVE 3D CADENCE WAVES ("Perdendo o Compasso" → "No Mesmo Compasso")
  //    Procedural glowing ribbon strips updated smoothly at 60fps!
  // =========================================================================
  const WAVE_SEGMENTS = 180;
  function createWaveRibbon(colorHex, opacity, halfWidth) {
    const vertCount = (WAVE_SEGMENTS + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const indices = [];
    for (let i = 0; i < WAVE_SEGMENTS; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    staffGroup.add(mesh);
    return { mesh, geo, mat, positions, halfWidth };
  }

  // Wave A = Ritmo do Estudo (Reference 4/4 Champagne-Gold Cadence)
  const studyWave = createWaveRibbon(0xf4d39c, 0.82, 0.024);
  // Wave B = Ritmo da Mente (Shifts from chaotic coral out-of-phase → locked emerald harmony!)
  const mindWave = createWaveRibbon(0xff6e3d, 0.92, 0.032);

  // Sparkling luminous trail points riding along Mind Wave
  const WAVE_SPARKS = 180;
  const sparkPos = new Float32Array(WAVE_SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    size: 0.088,
    map: glowTex,
    color: 0xff9259,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const waveSparks = new THREE.Points(sparkGeo, sparkMat);
  waveSparks.renderOrder = 4;
  staffGroup.add(waveSparks);

  function updateWaveGeometry(ribbon, radius, evalFn) {
    const arr = ribbon.positions;
    const hw = ribbon.halfWidth;
    for (let i = 0; i <= WAVE_SEGMENTS; i++) {
      const theta = (i / WAVE_SEGMENTS) * Math.PI * 2;
      const { y, dr } = evalFn(theta, i);
      const r = radius + dr;
      const cx = Math.cos(theta) * r;
      const cz = Math.sin(theta) * r;
      const idx = i * 6;
      arr[idx] = cx;
      arr[idx + 1] = y + hw;
      arr[idx + 2] = cz;
      arr[idx + 3] = cx;
      arr[idx + 4] = y - hw;
      arr[idx + 5] = cz;
    }
    ribbon.geo.attributes.position.needsUpdate = true;
  }

  // =========================================================================
  // 5. OFFICIAL COMPASSO SIGNATURE ORBITAL RING + ACOUSTIC BEAT RIPPLES
  // =========================================================================
  const orbitRingGroup = new THREE.Group();
  orbitRingGroup.position.y = 0.62;
  orbitRingGroup.rotation.set(0.46, 0.22, -0.44);
  const orbitRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.74, 0.022, 16, 128),
    new THREE.MeshStandardMaterial({
      color: 0xe8c28a,
      metalness: 0.9,
      roughness: 0.24,
      transparent: true,
      opacity: 0.72,
    })
  );
  orbitRingGroup.add(orbitRing);

  const sat1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 24, 24),
    new THREE.MeshStandardMaterial({
      color: 0xffd7a8,
      emissive: 0xffae66,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    })
  );
  sat1.position.set(2.74, 0, 0);
  orbitRingGroup.add(sat1);
  rootGroup.add(orbitRingGroup);

  // Expanding Acoustic Beat Ripple Rings radiating from the center on each 4/4 beat!
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: 0x6be2b2,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 72), rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.y = 0.18;
    compassGroup.add(rMesh);
    ripples.push({ mesh: rMesh, mat: rMat, life: 1.0 });
  }
  let nextRippleIdx = 0;
  function triggerBeatRipple(colorObj) {
    const rp = ripples[nextRippleIdx];
    nextRippleIdx = (nextRippleIdx + 1) % ripples.length;
    rp.life = 0.0;
    rp.mat.color.copy(colorObj);
  }

  // Subtle Ground Halo Ring beneath floating compass
  const groundHalo = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.75, 96),
    new THREE.MeshBasicMaterial({
      color: 0x265c4d,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    })
  );
  groundHalo.rotation.x = -Math.PI / 2;
  groundHalo.position.y = -0.56;
  rootGroup.add(groundHalo);

  // 280 Ambient Golden Stardust Motes
  const DUST_COUNT = 280;
  const dustPos = new Float32Array(DUST_COUNT * 3);
  for (let i = 0; i < DUST_COUNT; i++) {
    const r = 3.2 + Math.random() * 5.6;
    const theta = Math.random() * Math.PI * 2;
    dustPos[i * 3] = Math.cos(theta) * r;
    dustPos[i * 3 + 1] = (Math.random() - 0.38) * 5.0;
    dustPos[i * 3 + 2] = Math.sin(theta) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMesh = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      size: 0.052,
      map: glowTex,
      color: 0xf4d29c,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(dustMesh);

  // =========================================================================
  // 6. OPTIONAL GENTLE WEB AUDIO 4/4 RHYTHM SYNTH (100% offline, user-toggled!)
  // =========================================================================
  let audioCtx = null;
  let audioEnabled = false;

  function playBeatTone(beatIndex, syncVal) {
    if (!audioEnabled) return;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;

      // Soft warm Rhodes/marimba harmonic tone reflecting sync (dissonant → pure Cmaj9!)
      const harmNotes = [261.63, 329.63, 392.00, 493.88]; // C4, E4, G4, B4
      const chaosNotes = [277.18, 311.13, 369.99, 233.08]; // tense detuned feel
      const fHarm = harmNotes[beatIndex % 4];
      const fChaos = chaosNotes[beatIndex % 4];
      const freq = fChaos + (fHarm - fChaos) * syncVal;

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = syncVal > 0.6 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      const peak = beatIndex === 0 ? 0.095 : 0.055;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (syncVal > 0.6 ? 0.36 : 0.17));

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    } catch (_) {
      // AudioContext unavailable
    }
  }

  // --- Scroll & Interaction State ---
  let targetProgress = 0;
  let currentProgress = 0;
  let activeIdx = 0;
  let previewLock = false;
  let paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let needleAngle = 0;
  let needleVel = 0;

  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let userYaw = 0;
  let userPitch = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  let hoverX = 0;
  let hoverY = 0;
  let mentorPulseBoost = 0;

  // Live 4/4 beat clock
  let beatAccum = 0;
  let currentBeat = 0;
  let beatFlash = 0;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(260, Math.round(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize, { passive: true });
  resize();

  function updateScrollTarget() {
    const totalDoc = document.documentElement.scrollHeight - window.innerHeight;
    if (scrollBar && totalDoc > 0) {
      scrollBar.style.transform = `scaleX(${clamp(window.scrollY / totalDoc, 0, 1)})`;
    }
    if (previewLock) return;
    if (window.innerWidth <= 1024) return;
    const r = journey.getBoundingClientRect();
    const span = Math.max(1, journey.offsetHeight - window.innerHeight);
    targetProgress = clamp(-r.top / span, 0, 1);
  }
  window.addEventListener('scroll', updateScrollTarget, { passive: true });
  updateScrollTarget();

  function setActiveUI(idx, continuousDeg) {
    const c = CARDINALS[idx];
    if (azimuthEl) {
      const d = Math.round(((continuousDeg % 360) + 360) % 360);
      azimuthEl.textContent = `${String(d).padStart(3, '0')}° · ${c.name} · ${c.measure}`;
    }
    if (railFillEl) {
      railFillEl.style.width = `${Math.round(currentProgress * 100)}%`;
    }
    if (idx === activeIdx && cardinalTagEl && cardinalTagEl.dataset.idx === String(idx)) return;
    activeIdx = idx;
    if (cardinalTagEl) {
      cardinalTagEl.dataset.idx = String(idx);
      cardinalTagEl.textContent = c.tag;
    }
    if (rhythmStateEl) rhythmStateEl.textContent = c.state;
    chapterEls.forEach((el, i) => el.classList.toggle('is-active', i === idx));
    railBtns.forEach((b) => {
      const bi = Number(b.dataset.cardinalJump);
      b.classList.toggle('is-active', bi === idx);
    });
    hotspotEls.forEach((h) => {
      const hi = Number(h.dataset.hotspot);
      h.classList.toggle('is-active', hi === idx);
    });
  }

  function jumpToCardinal(idx) {
    previewLock = false;
    const safeIdx = clamp(Number(idx) || 0, 0, 3);
    const frac = safeIdx / 3;
    if (window.innerWidth <= 1024) {
      targetProgress = frac;
      journey.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const topOfJourney = journey.getBoundingClientRect().top + window.scrollY;
    const span = Math.max(1, journey.offsetHeight - window.innerHeight);
    window.scrollTo({ top: Math.round(topOfJourney + frac * span), behavior: 'smooth' });
  }

  railBtns.forEach((btn) => {
    btn.addEventListener('click', () => jumpToCardinal(Number(btn.dataset.cardinalJump)));
  });

  if (audioBtn) {
    audioBtn.addEventListener('click', () => {
      audioEnabled = !audioEnabled;
      audioBtn.textContent = audioEnabled ? '♫ Compasso 4/4 Ativo' : '♪ Ouvir Compasso 4/4';
      audioBtn.classList.toggle('is-active', audioEnabled);
      audioBtn.setAttribute('aria-pressed', String(audioEnabled));
      mentorPulseBoost = 1.0;
      if (audioEnabled) {
        const c = CARDINALS[activeIdx];
        playBeatTone(0, c.sync);
        triggerBeatRipple(new THREE.Color(c.accent));
      }
    });
  }
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.textContent = paused ? '▶ Retomar 3D' : '⏸ Pausar 3D';
      pauseBtn.setAttribute('aria-pressed', String(paused));
    });
  }

  // Interactive Pointer Drag & Hover on Canvas
  canvas.addEventListener('pointerdown', (e) => {
    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    hoverX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    hoverY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    targetYaw = clamp(targetYaw + dx * 0.008, -1.25, 1.25);
    targetPitch = clamp(targetPitch + dy * 0.006, -0.55, 0.55);
  });
  const endDrag = () => {
    isDragging = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => {
    isDragging = false;
    hoverX = 0;
    hoverY = 0;
  });

  // Expose public hooks for Mentor Simulator & external controls
  window.Compasso3D = {
    jumpToCardinal,
    pulseAccent: (hexColor) => {
      const col = new THREE.Color(hexColor || 0x6be2b2);
      coreAccentLight.color.copy(col);
      triggerBeatRipple(col);
      mentorPulseBoost = 1.1;
    },
  };

  // --- Animation Loop (60fps) ---
  const clock = new THREE.Clock();
  const tmpColorA = new THREE.Color();
  const tmpColorB = new THREE.Color();
  const curAccent = new THREE.Color(CARDINALS[0].accent);
  const curMindColor = new THREE.Color(CARDINALS[0].waveMindColor);
  const camTargetVec = new THREE.Vector3(0, 0.34, 0);

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    currentProgress += (targetProgress - currentProgress) * 0.085;
    const scaled = currentProgress * 3; // 0..3
    const i0 = Math.min(2, Math.floor(scaled));
    const i1 = Math.min(3, i0 + 1);
    const f = scaled - i0;
    const smoothF = f * f * (3 - 2 * f);
    const nearestIdx = Math.round(scaled);

    const c0 = CARDINALS[i0];
    const c1 = CARDINALS[i1];

    tmpColorA.setHex(c0.accent);
    tmpColorB.setHex(c1.accent);
    curAccent.copy(tmpColorA).lerp(tmpColorB, smoothF);

    tmpColorA.setHex(c0.waveMindColor);
    tmpColorB.setHex(c1.waveMindColor);
    curMindColor.copy(tmpColorA).lerp(tmpColorB, smoothF);

    const sync = lerp(c0.sync, c1.sync, smoothF); // 0 = out of sync, 1 = perfect 4/4!
    const chaos = 1.0 - sync;
    const bpm = lerp(c0.bpm, c1.bpm, smoothF);
    const jitter = lerp(c0.jitter, c1.jitter, smoothF);

    setActiveUI(nearestIdx, currentProgress * 270);

    // Camera smooth orbit per cardinal chapter
    const cx = lerp(c0.camPos[0], c1.camPos[0], smoothF) + hoverX * 0.26;
    const cy = lerp(c0.camPos[1], c1.camPos[1], smoothF) - hoverY * 0.18;
    const cz = lerp(c0.camPos[2], c1.camPos[2], smoothF);
    camera.position.lerp(new THREE.Vector3(cx, cy, cz), 0.08);
    camTargetVec.set(
      lerp(c0.camLook[0], c1.camLook[0], smoothF),
      lerp(c0.camLook[1], c1.camLook[1], smoothF),
      lerp(c0.camLook[2], c1.camLook[2], smoothF)
    );
    camera.lookAt(camTargetVec);

    if (!isDragging) {
      targetYaw *= 0.96;
      targetPitch *= 0.96;
    }
    userYaw += (targetYaw - userYaw) * 0.1;
    userPitch += (targetPitch - userPitch) * 0.1;

    const rx = lerp(c0.rootRot[0], c1.rootRot[0], smoothF) + userPitch;
    const ry = lerp(c0.rootRot[1], c1.rootRot[1], smoothF) + userYaw;
    const rz = lerp(c0.rootRot[2], c1.rootRot[2], smoothF);
    rootGroup.rotation.set(rx, ry, rz);

    if (!paused) {
      rootGroup.position.y = Math.sin(t * 1.15) * 0.06;

      // 4/4 Metronome Beat Clock (irregular stumble when chaos is high, steady 4/4 when synced!)
      const irregularFactor = 1.0 + Math.sin(t * 3.7) * 0.28 * jitter;
      const beatDuration = (60 / bpm) * irregularFactor;
      beatAccum += dt;
      if (beatAccum >= beatDuration) {
        beatAccum = 0;
        currentBeat = (currentBeat + 1) % 4;
        beatFlash = 1.0;
        triggerBeatRipple(curAccent);
        playBeatTone(currentBeat, sync);
        beatDots.forEach((dot, bi) => {
          dot.classList.toggle('is-beat', bi === currentBeat);
          dot.classList.toggle('is-synced', sync > 0.65);
        });
      }
      beatFlash = Math.max(0, beatFlash - dt * 2.8);
      mentorPulseBoost = Math.max(0, mentorPulseBoost - dt * 0.75);

      // Magnetic spring needle locked to active cardinal
      const targetNeedle = CARDINALS[nearestIdx].needleAngle;
      const microTremor = jitter > 0.35 ? Math.sin(t * 10.5) * 0.048 * jitter : Math.sin(t * 1.6) * 0.006;
      const accel = (targetNeedle + microTremor - needleAngle) * 26.0;
      needleVel = (needleVel + accel * dt) * Math.pow(0.06, dt);
      needleAngle += needleVel * dt;
      needleGroup.rotation.y = needleAngle;

      // Core acoustic heart beat scale
      const heartScale = 1.0 + (beatFlash * 0.24 + mentorPulseBoost * 0.18);
      coreHeart.scale.setScalar(heartScale);

      // Orbit signature gyro ring
      orbitRingGroup.rotation.z -= dt * (0.24 + chaos * 0.16);
      orbitRingGroup.rotation.y += dt * 0.12;

      // Update expanding acoustic ripples on the dial
      for (const rp of ripples) {
        if (rp.life < 1.0) {
          rp.life = Math.min(1.0, rp.life + dt * (0.62 + sync * 0.15));
          const s = 1.0 + rp.life * 6.4;
          rp.mesh.scale.set(s, s, 1);
          rp.mat.opacity = (1.0 - rp.life) * (0.34 + sync * 0.28);
        } else {
          rp.mat.opacity = 0;
        }
      }

      // Ambient stardust
      dustMesh.rotation.y += dt * 0.024;
    }

    // --- LIVE 3D CADENCE WAVES: Study Wave (Steady 4/4) vs Mind Wave (Chaos → Harmony!) ---
    const phase = t * (1.55 + chaos * 1.1);
    const waveCenterY = 0.72;
    const baseAmp = 0.20 + beatFlash * 0.045;

    // Wave A: Steady 4/4 Reference Cadence (4 equal harmonic lobes = 4/4!)
    updateWaveGeometry(studyWave, STAFF_RADIUS + 0.02, (theta) => {
      const y = waveCenterY + Math.sin(theta * 4 - phase * 0.85) * 0.17;
      return { y, dr: 0 };
    });

    // Wave B: Mind Wave — clashes out of phase at N/L, locks smoothly into Study Wave at S/O!
    const sparkArr = sparkGeo.attributes.position.array;
    updateWaveGeometry(mindWave, STAFF_RADIUS + 0.04, (theta, i) => {
      const harmonicY = waveCenterY + Math.sin(theta * 4 - phase * 0.85) * baseAmp;
      const chaosY =
        waveCenterY +
        Math.sin(theta * 7 + phase * 1.45) * 0.26 +
        Math.cos(theta * 11 - phase * 2.1) * 0.11;
      const y = lerp(chaosY, harmonicY, sync);
      const dr = chaos * (Math.sin(theta * 5 + phase * 1.3) * 0.24);
      if (i < WAVE_SPARKS) {
        const r = STAFF_RADIUS + 0.05 + dr;
        sparkArr[i * 3] = Math.cos(theta) * r;
        sparkArr[i * 3 + 1] = y;
        sparkArr[i * 3 + 2] = Math.sin(theta) * r;
      }
      return { y, dr };
    });
    sparkGeo.attributes.position.needsUpdate = true;

    // --- 16 Musical Notes riding the 5 staff lines ---
    for (let i = 0; i < NOTE_COUNT; i++) {
      const nt = notes[i];
      const ang = nt.baseAngle + t * (0.14 + chaos * 0.12);
      const harmonicY = waveCenterY + Math.sin(ang * 4 - phase * 0.85) * 0.19;
      const chaoticLineY = STAFF_Y[nt.lineIdx] + Math.sin(t * 4.2 + nt.seed) * 0.16 * chaos;
      const ny = lerp(chaoticLineY, harmonicY, sync);
      const nr = STAFF_RADIUS + 0.02 + Math.cos(t * 3.1 + nt.seed) * 0.14 * chaos;

      nt.group.position.set(Math.cos(ang) * nr, ny, Math.sin(ang) * nr);
      nt.group.rotation.y = -ang + Math.PI / 2;

      const isBeatMatch = (i % 4) === currentBeat;
      const pulseS = nt.isDownbeat ? (1.12 + beatFlash * 0.24) : (isBeatMatch ? 1.15 : 0.88);
      nt.group.scale.setScalar(pulseS);
      nt.mat.emissive.copy(curMindColor);
      nt.mat.emissiveIntensity = (isBeatMatch ? 1.45 : 0.45) + beatFlash * 0.35;
    }

    // Dynamic lighting, colors & cardinal beacons/barlines
    coreAccentLight.color.copy(curAccent);
    coreAccentLight.intensity = 2.0 + beatFlash * 1.1 + mentorPulseBoost * 1.8;
    coreHeartMat.emissive.copy(curAccent);
    northBladeMat.emissive.copy(curAccent);
    mindWave.mat.color.copy(curMindColor);
    sparkMat.color.copy(curMindColor);

    for (let i = 0; i < 4; i++) {
      const isCardActive = i === nearestIdx;
      const isBarBeat = i === currentBeat && sync > 0.5;
      const targetGem = isCardActive ? 2.5 : (isBarBeat ? 1.4 : 0.24);
      cardinalBeaconMats[i].emissiveIntensity += (targetGem - cardinalBeaconMats[i].emissiveIntensity) * 0.14;

      const targetBar = isCardActive ? (1.6 + beatFlash * 0.8) : (isBarBeat ? 1.2 : 0.25);
      barlineMats[i].emissiveIntensity += (targetBar - barlineMats[i].emissiveIntensity) * 0.14;
      barlineMats[i].emissive.copy(isCardActive ? curAccent : tmpColorA.setHex(CARDINALS[i].accent));
    }

    renderer.render(scene, camera);
  }

  // Optional URL deep-link (?cardinal=0..3 scrolls smoothly; ?preview=0..3 locks at y=0 for inspection)
  const sp = new URLSearchParams(window.location.search);
  const previewParam = sp.get('preview');
  const urlCardParam = sp.get('cardinal');
  const hashMatch = /^#cardinal-([0-3])$/.exec(window.location.hash || '');
  const rawCard = previewParam !== null ? previewParam : (urlCardParam !== null ? urlCardParam : (hashMatch ? hashMatch[1] : null));
  if (rawCard !== null) {
    const cIdx = clamp(parseInt(rawCard, 10) || 0, 0, 3);
    const frac = cIdx / 3;
    if (previewParam !== null) {
      previewLock = true;
    } else if (window.innerWidth > 1024) {
      const topOfJourney = journey.getBoundingClientRect().top + window.scrollY;
      const span = Math.max(1, journey.offsetHeight - window.innerHeight);
      window.scrollTo({ top: Math.round(topOfJourney + frac * span), behavior: 'instant' });
    }
    targetProgress = frac;
    currentProgress = frac;
    needleAngle = CARDINALS[cIdx].needleAngle;
    camera.position.set(...CARDINALS[cIdx].camPos);
    camTargetVec.set(...CARDINALS[cIdx].camLook);
    camera.lookAt(camTargetVec);
    setActiveUI(cIdx, cIdx * 90);
  } else {
    setActiveUI(0, 0);
  }
  animate();
})();
