/**
 * COMPASSO COGNITIVO — Motor WebGL 3D (Three.js)
 * Bússola Escultural em Ouro Champagne & Esmeralda + Ampulheta de Ritmo em Cristal
 * Sincronizada bidirecionalmente com o Scroll nos 4 Pontos Cardeais (N · L · S · O)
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
  const railFillEl = document.getElementById('cardinalRailFill');
  const railBtns = Array.from(document.querySelectorAll('[data-cardinal-jump]'));
  const chapterEls = Array.from(document.querySelectorAll('.cardinal-chapter'));
  const hotspotEls = Array.from(document.querySelectorAll('.c3d-hotspot'));
  const flipBtn = document.getElementById('flipHourglassBtn');
  const pauseBtn = document.getElementById('pause3dBtn');
  const scrollBar = document.getElementById('globalScrollBar');

  const CARDINALS = [
    {
      key: 'N',
      name: 'NORTE',
      deg: 0,
      needleAngle: 0,
      tag: '01 · O PROBLEMA',
      state: 'ATENÇÃO FRAGMENTADA',
      accent: 0xea6d36,
      sandColor: 0xff8240,
      chaos: 1.0,
      fallSpeed: 1.6,
      breathAmp: 0.0,
      camPos: [0.6, 5.55, 7.65],
      camLook: [0, 0.42, 0],
      rootRot: [0.10, -0.12, 0.02],
    },
    {
      key: 'L',
      name: 'LESTE',
      deg: 90,
      needleAngle: -Math.PI * 0.5,
      tag: '02 · QUEM SOFRE & IMPACTO',
      state: 'TEMPO ESCORRENDO (~23 MIN)',
      accent: 0xf2c687,
      sandColor: 0xf2b554,
      chaos: 0.42,
      fallSpeed: 1.9,
      breathAmp: 0.0,
      camPos: [5.95, 4.85, 5.85],
      camLook: [0, 0.45, 0],
      rootRot: [0.05, -0.18, -0.03],
    },
    {
      key: 'S',
      name: 'SUL',
      deg: 180,
      needleAngle: -Math.PI,
      tag: '03 · A SOLUÇÃO',
      state: 'FOCO LOCAL · ECO-FPS',
      accent: 0x6be2b2,
      sandColor: 0x52dfa6,
      chaos: 0.08,
      fallSpeed: 0.92,
      breathAmp: 0.3,
      camPos: [-5.5, 5.05, 6.4],
      camLook: [0, 0.42, 0],
      rootRot: [0.10, 0.18, 0.02],
    },
    {
      key: 'O',
      name: 'OESTE',
      deg: 270,
      needleAngle: -Math.PI * 1.5,
      tag: '04 · COMO RESOLVE',
      state: 'RITMO 4-4-4 · AUTONOMIA SRL',
      accent: 0xffd18a,
      sandColor: 0xffc668,
      chaos: 0.04,
      fallSpeed: 0.68,
      breathAmp: 1.0,
      camPos: [0.0, 7.45, 5.75],
      camLook: [0, 0.34, 0],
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
  camera.position.set(0.55, 5.15, 7.15);

  // --- Procedural Luxury Studio Environment (PMREM) ---
  function buildStudioEnvMap() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x06120f);

    const panels = [
      { pos: [0, 8, 2], rot: [Math.PI / 2, 0, 0], scale: [12, 8, 1], color: 0xfff0d6, intensity: 2.8 },
      { pos: [-9, 3, 4], rot: [0, Math.PI / 2.2, 0], scale: [10, 6, 1], color: 0xff9359, intensity: 2.4 },
      { pos: [9, 2, -2], rot: [0, -Math.PI / 2.2, 0], scale: [10, 6, 1], color: 0x6be2b2, intensity: 2.2 },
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
  scene.add(new THREE.AmbientLight(0xd9e8e1, 0.55));
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.9);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);

  const rimCoral = new THREE.PointLight(0xea6d36, 3.2, 18);
  rimCoral.position.set(-4.5, 2.5, 3.5);
  scene.add(rimCoral);

  const rimMint = new THREE.PointLight(0x6be2b2, 2.6, 18);
  rimMint.position.set(4.5, 1.8, -2.5);
  scene.add(rimMint);

  const coreAccentLight = new THREE.PointLight(0xea6d36, 2.4, 10);
  coreAccentLight.position.set(0, 1.35, 0);
  scene.add(coreAccentLight);

  // --- High-Res Engraved Compass Dial Texture (2048x2048) ---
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
    const grad = ctx.createRadialGradient(cx, cy, R * 0.06, cx, cy, R);
    grad.addColorStop(0, '#13312a');
    grad.addColorStop(0.52, '#0a1c17');
    grad.addColorStop(0.88, '#06120f');
    grad.addColorStop(1, '#040a08');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric astrolabe rings
    const ringRadii = [0.94, 0.87, 0.72, 0.56, 0.34];
    for (let i = 0; i < ringRadii.length; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * ringRadii[i], 0, Math.PI * 2);
      ctx.strokeStyle = i === 1 ? 'rgba(232,199,155,0.48)' : 'rgba(232,199,155,0.18)';
      ctx.lineWidth = i === 1 ? 4 : 2;
      ctx.stroke();
    }

    // 72 precision ticks + degree numbers
    for (let i = 0; i < 72; i++) {
      const deg = i * 5;
      const rad = ((deg - 90) * Math.PI) / 180;
      const isCard = deg % 90 === 0;
      const isMajor = deg % 30 === 0;
      const rOut = R * 0.935;
      const rIn = R * (isCard ? 0.82 : isMajor ? 0.855 : 0.89);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * rIn, cy + Math.sin(rad) * rIn);
      ctx.lineTo(cx + Math.cos(rad) * rOut, cy + Math.sin(rad) * rOut);
      ctx.strokeStyle = isCard ? '#f4b07a' : isMajor ? '#e8c79b' : 'rgba(232,199,155,0.36)';
      ctx.lineWidth = isCard ? 8 : isMajor ? 4.5 : 2.2;
      ctx.lineCap = 'round';
      ctx.stroke();

      if (isMajor && !isCard) {
        const rt = R * 0.775;
        ctx.save();
        ctx.translate(cx + Math.cos(rad) * rt, cy + Math.sin(rad) * rt);
        ctx.rotate(rad + Math.PI / 2);
        ctx.font = '700 34px Consolas, monospace';
        ctx.fillStyle = 'rgba(232,199,155,0.58)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(deg).padStart(3, '0') + '°', 0, 0);
        ctx.restore();
      }
    }

    // 8-point engraved compass rose star
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const len = i % 2 === 0 ? R * 0.56 : R * 0.38;
      const halfW = i % 2 === 0 ? 44 : 24;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, -halfW);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? 'rgba(234,109,54,0.46)' : 'rgba(232,199,155,0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, halfW);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(107,226,178,0.12)';
      ctx.fill();
      ctx.restore();
    }

    // Bold Cardinal Letters N · L · S · O
    const cards = [
      { txt: 'N', deg: 0, color: '#ff8a52' },
      { txt: 'L', deg: 90, color: '#f4d3a1' },
      { txt: 'S', deg: 180, color: '#78ebb9' },
      { txt: 'O', deg: 270, color: '#ffe0a3' },
    ];
    for (const cd of cards) {
      const rad = ((cd.deg - 90) * Math.PI) / 180;
      const rt = R * 0.695;
      ctx.save();
      ctx.translate(cx + Math.cos(rad) * rt, cy + Math.sin(rad) * rt);
      ctx.font = '700 128px Georgia, serif';
      ctx.fillStyle = cd.color;
      ctx.shadowColor = cd.color;
      ctx.shadowBlur = 24;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cd.txt, 0, 0);
      ctx.restore();
    }

    // Subtle wordmark engraving
    ctx.font = 'italic 600 46px Georgia, serif';
    ctx.fillStyle = 'rgba(246,234,214,0.34)';
    ctx.textAlign = 'center';
    ctx.fillText('compasso.', cx, cy + R * 0.45);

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
  const darkHousingMat = new THREE.MeshStandardMaterial({
    color: 0x071411,
    metalness: 0.7,
    roughness: 0.4,
  });

  // --- Root Assembly ---
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  // 1. Compass Base Assembly
  const compassGroup = new THREE.Group();
  rootGroup.add(compassGroup);

  // Outer machined cylindrical body
  const baseBody = new THREE.Mesh(
    new THREE.CylinderGeometry(2.12, 2.22, 0.34, 96),
    emeraldMetalMat
  );
  baseBody.position.y = -0.17;
  compassGroup.add(baseBody);

  // Bottom gold step ring
  const bottomTrim = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.045, 20, 96),
    warmGoldMat
  );
  bottomTrim.rotation.x = Math.PI / 2;
  bottomTrim.position.y = -0.32;
  compassGroup.add(bottomTrim);

  // Top sculpted champagne-gold bezel
  const topBezel = new THREE.Mesh(
    new THREE.TorusGeometry(2.06, 0.115, 28, 120),
    goldMat
  );
  topBezel.rotation.x = Math.PI / 2;
  topBezel.position.y = 0.03;
  compassGroup.add(topBezel);

  // Inner fine gold chapter ring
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

  // Engraved Dial Disk (rotated +90° around Y so Canvas N aligns strictly with -Z North needle & beacon!)
  const dialDisk = new THREE.Mesh(
    new THREE.CylinderGeometry(1.92, 1.92, 0.04, 96),
    new THREE.MeshStandardMaterial({
      map: createDialTexture(),
      metalness: 0.35,
      roughness: 0.45,
    })
  );
  dialDisk.position.y = 0.01;
  dialDisk.rotation.y = Math.PI / 2;
  compassGroup.add(dialDisk);

  // 4 Cardinal Crown Lugs + Dynamic Glowing Crystal Beacons (N=-Z, L=+X, S=+Z, O=-X)
  const cardinalBeaconMats = [];
  const cardinalCoords = [
    { pos: [0, 0.11, -2.07], color: 0xea6d36 }, // N
    { pos: [2.07, 0.11, 0], color: 0xf2c687 },  // L
    { pos: [0, 0.11, 2.07], color: 0x6be2b2 },  // S
    { pos: [-2.07, 0.11, 0], color: 0xffd18a }, // O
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
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), bMat);
    gem.position.set(cc.pos[0], 0.16, cc.pos[2]);
    gem.scale.set(1, 0.72, 1);
    compassGroup.add(gem);
  }

  // 2. Sculpted 3D Magnetic Compass Needle (points along -Z at angle 0 = NORTH)
  const needleGroup = new THREE.Group();
  needleGroup.position.y = 0.12;
  compassGroup.add(needleGroup);

  const northBladeMat = new THREE.MeshStandardMaterial({
    color: 0xff7b42,
    emissive: 0xea6d36,
    emissiveIntensity: 0.75,
    metalness: 0.45,
    roughness: 0.2,
  });
  const northBlade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.66, 4), northBladeMat);
  northBlade.rotation.x = -Math.PI / 2;
  northBlade.scale.set(0.85, 1, 0.26);
  northBlade.position.z = -0.86;
  needleGroup.add(northBlade);

  const southBladeMat = new THREE.MeshStandardMaterial({
    color: 0x95b8ae,
    emissive: 0x1b4238,
    emissiveIntensity: 0.25,
    metalness: 0.85,
    roughness: 0.25,
  });
  const southBlade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.48, 4), southBladeMat);
  southBlade.rotation.x = Math.PI / 2;
  southBlade.scale.set(0.8, 1, 0.24);
  southBlade.position.z = 0.76;
  needleGroup.add(southBlade);

  const pivotRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 16, 40), goldMat);
  pivotRing.rotation.x = Math.PI / 2;
  needleGroup.add(pivotRing);

  // 3. Official Compasso Orbital Gyro Rings (echoing brand.svg!)
  const orbitGroup = new THREE.Group();
  orbitGroup.position.y = 0.62;
  rootGroup.add(orbitGroup);

  const orbitRing1Group = new THREE.Group();
  orbitRing1Group.rotation.set(0.55, 0.25, -0.52);
  const orbitRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.54, 0.028, 18, 128), goldMat);
  orbitRing1Group.add(orbitRing1);

  const sat1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 24, 24),
    new THREE.MeshStandardMaterial({
      color: 0xffd7a8,
      emissive: 0xffae66,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    })
  );
  sat1.position.set(2.54, 0, 0);
  orbitRing1Group.add(sat1);
  orbitGroup.add(orbitRing1Group);

  const orbitRing2Group = new THREE.Group();
  orbitRing2Group.rotation.set(-0.62, -0.35, 0.65);
  const orbitRing2 = new THREE.Mesh(
    new THREE.TorusGeometry(2.32, 0.019, 16, 128),
    new THREE.MeshStandardMaterial({
      color: 0xffb77c,
      metalness: 0.85,
      roughness: 0.25,
      transparent: true,
      opacity: 0.72,
    })
  );
  orbitRing2Group.add(orbitRing2);
  const sat2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.072, 20, 20),
    new THREE.MeshStandardMaterial({
      color: 0x7ef0c2,
      emissive: 0x6be2b2,
      emissiveIntensity: 1.3,
      roughness: 0.15,
    })
  );
  sat2.position.set(-2.32, 0, 0);
  orbitRing2Group.add(sat2);
  orbitGroup.add(orbitRing2Group);

  // Breathing 4-4-4 Pulse Ring (lights up at Oeste & on Mentor pulse)
  const breathRingMat = new THREE.MeshBasicMaterial({
    color: 0x6be2b2,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const breathRing = new THREE.Mesh(new THREE.RingGeometry(2.26, 2.38, 96), breathRingMat);
  breathRing.rotation.x = -Math.PI / 2;
  breathRing.position.y = 0.04;
  compassGroup.add(breathRing);

  // 4. CENTRAL CRYSTAL RHYTHM HOURGLASS (floating at the core axis!)
  const hourglassPivot = new THREE.Group();
  hourglassPivot.position.y = 1.04;
  rootGroup.add(hourglassPivot);

  // Sculpted double-bulb crystal glass profile via LatheGeometry
  const bulbPts = [];
  const halfH = 0.76;
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0..1 from bottom to top
    const y = (t - 0.5) * (halfH * 2);
    const ny = Math.abs(y) / halfH; // 0 at waist, 1 at caps
    const bulb = Math.sin(Math.pow(ny, 0.74) * Math.PI * 0.92);
    const r = 0.062 + 0.36 * Math.pow(Math.max(0, bulb), 0.78);
    bulbPts.push(new THREE.Vector2(r, y));
  }
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdffbf2,
    metalness: 0.14,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const glassVessel = new THREE.Mesh(new THREE.LatheGeometry(bulbPts, 56), glassMat);
  glassVessel.renderOrder = 3;
  hourglassPivot.add(glassVessel);

  // Delicate specular glass rim silhouette (backface subtle glow)
  const glassInnerMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ef0d2,
    emissive: 0x265c4d,
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const glassInner = new THREE.Mesh(new THREE.LatheGeometry(bulbPts, 48), glassInnerMat);
  glassInner.renderOrder = 1;
  hourglassPivot.add(glassInner);

  // Top & Bottom Champagne-Gold Architectural Caps + 3 Slender Pillars
  const capGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.068, 48);
  const topCap = new THREE.Mesh(capGeo, goldMat);
  topCap.position.y = halfH + 0.034;
  hourglassPivot.add(topCap);

  const botCap = new THREE.Mesh(capGeo, goldMat);
  botCap.position.y = -(halfH + 0.034);
  hourglassPivot.add(botCap);

  for (const sy of [halfH + 0.075, -(halfH + 0.075)]) {
    const finialRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 14, 64), warmGoldMat);
    finialRing.rotation.x = Math.PI / 2;
    finialRing.position.y = sy;
    hourglassPivot.add(finialRing);
  }

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, halfH * 2 + 0.12, 16), goldMat);
    pillar.position.set(Math.cos(a) * 0.415, 0, Math.sin(a) * 0.415);
    hourglassPivot.add(pillar);
  }

  // Waist golden collar
  const waistRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.015, 12, 36), goldMat);
  waistRing.rotation.x = Math.PI / 2;
  hourglassPivot.add(waistRing);

  // Internal Golden Sand Cones (top & bottom dynamically shifting)
  const sandConeMat = new THREE.MeshStandardMaterial({
    color: 0xe8a855,
    emissive: 0xd86f2d,
    emissiveIntensity: 0.34,
    roughness: 0.48,
    metalness: 0.32,
  });
  const topSandCone = new THREE.Mesh(new THREE.ConeGeometry(0.285, 0.38, 36), sandConeMat);
  topSandCone.rotation.x = Math.PI;
  topSandCone.position.y = 0.28;
  hourglassPivot.add(topSandCone);

  const botSandCone = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.36, 36), sandConeMat);
  botSandCone.position.y = -0.54;
  hourglassPivot.add(botSandCone);

  // Shimmering vertical golden sand stream passing through the pinch waist
  const sandStreamMat = new THREE.MeshBasicMaterial({
    color: 0xf4b968,
    transparent: true,
    opacity: 0.85,
  });
  const sandStream = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.008, 0.82, 12), sandStreamMat);
  sandStream.position.y = -0.14;
  hourglassPivot.add(sandStream);

  // 1,400 Falling Golden Sand Particles inside the Hourglass
  const SAND_COUNT = 1400;
  const sandPositions = new Float32Array(SAND_COUNT * 3);
  const sandSpeeds = new Float32Array(SAND_COUNT);
  const sandSeeds = new Float32Array(SAND_COUNT);

  function resetGrain(i, randomY) {
    sandSeeds[i] = Math.random() * Math.PI * 2;
    sandSpeeds[i] = 0.45 + Math.random() * 0.75;
    const y = randomY ? (Math.random() * 1.32 - 0.68) : (0.10 + Math.random() * 0.48);
    const spread = y > 0.04 ? (0.03 + y * 0.32) : (0.018 + Math.abs(y) * 0.28);
    const r = Math.random() * spread;
    const a = Math.random() * Math.PI * 2;
    sandPositions[i * 3] = Math.cos(a) * r;
    sandPositions[i * 3 + 1] = y;
    sandPositions[i * 3 + 2] = Math.sin(a) * r;
  }
  for (let i = 0; i < SAND_COUNT; i++) resetGrain(i, true);

  const sandGeo = new THREE.BufferGeometry();
  sandGeo.setAttribute('position', new THREE.BufferAttribute(sandPositions, 3));
  const glowTex = createGlowSpriteTexture();
  const sandPointsMat = new THREE.PointsMaterial({
    size: 0.062,
    map: glowTex,
    color: 0xffa852,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sandPoints = new THREE.Points(sandGeo, sandPointsMat);
  sandPoints.renderOrder = 2;
  hourglassPivot.add(sandPoints);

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
  groundHalo.position.y = -0.58;
  rootGroup.add(groundHalo);

  // 360 Ambient Golden Stardust Motes
  const DUST_COUNT = 360;
  const dustPos = new Float32Array(DUST_COUNT * 3);
  for (let i = 0; i < DUST_COUNT; i++) {
    const r = 3.2 + Math.random() * 5.8;
    const theta = Math.random() * Math.PI * 2;
    dustPos[i * 3] = Math.cos(theta) * r;
    dustPos[i * 3 + 1] = (Math.random() - 0.4) * 5.4;
    dustPos[i * 3 + 2] = Math.sin(theta) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMesh = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      size: 0.055,
      map: glowTex,
      color: 0xf4d29c,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(dustMesh);

  // --- Scroll & Interaction State ---
  let targetProgress = 0;
  let currentProgress = 0;
  let activeIdx = 0;
  let paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Needle magnetic spring state
  let needleAngle = 0;
  let needleVel = 0;

  // Hourglass flip state
  let flipTargetZ = 0;
  let flipCurrentZ = 0;
  let sandCycle = 0.22;

  // Drag / hover interactive tilt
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

  let previewLock = false;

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
    if (azimuthEl) {
      const d = Math.round(((continuousDeg % 360) + 360) % 360);
      azimuthEl.textContent = `${String(d).padStart(3, '0')}° · ${CARDINALS[idx].name}`;
    }
    if (railFillEl) {
      railFillEl.style.width = `${Math.round(currentProgress * 100)}%`;
    }
    if (idx === activeIdx && cardinalTagEl && cardinalTagEl.dataset.idx === String(idx)) return;
    activeIdx = idx;
    const c = CARDINALS[idx];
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

  if (flipBtn) {
    flipBtn.addEventListener('click', () => {
      flipTargetZ += Math.PI;
      sandCycle = 0.08;
      mentorPulseBoost = 1.0;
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
    flipHourglass: () => {
      flipTargetZ += Math.PI;
      sandCycle = 0.08;
      mentorPulseBoost = 1.0;
    },
    pulseAccent: (hexColor) => {
      if (hexColor) coreAccentLight.color.setHex(hexColor);
      mentorPulseBoost = 1.1;
    },
  };

  // --- Animation Loop (60fps) ---
  const clock = new THREE.Clock();
  const tmpColorA = new THREE.Color();
  const tmpColorB = new THREE.Color();
  const curAccent = new THREE.Color(CARDINALS[0].accent);
  const curSand = new THREE.Color(CARDINALS[0].sandColor);
  const camTargetVec = new THREE.Vector3(0, 0.25, 0);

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

    // Interpolate colors & parameters
    tmpColorA.setHex(c0.accent);
    tmpColorB.setHex(c1.accent);
    curAccent.copy(tmpColorA).lerp(tmpColorB, smoothF);

    tmpColorA.setHex(c0.sandColor);
    tmpColorB.setHex(c1.sandColor);
    curSand.copy(tmpColorA).lerp(tmpColorB, smoothF);

    const chaos = lerp(c0.chaos, c1.chaos, smoothF);
    const fallSpeed = lerp(c0.fallSpeed, c1.fallSpeed, smoothF);
    const breathAmp = lerp(c0.breathAmp, c1.breathAmp, smoothF);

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

    // Gently relax manual drag back toward zero when released
    if (!isDragging) {
      targetYaw *= 0.96;
      targetPitch *= 0.96;
    }
    userYaw += (targetYaw - userYaw) * 0.1;
    userPitch += (targetPitch - userPitch) * 0.1;

    // Root sculptural levitation & cardinal tilt
    const rx = lerp(c0.rootRot[0], c1.rootRot[0], smoothF) + userPitch;
    const ry = lerp(c0.rootRot[1], c1.rootRot[1], smoothF) + userYaw;
    const rz = lerp(c0.rootRot[2], c1.rootRot[2], smoothF);
    rootGroup.rotation.set(rx, ry, rz);

    if (!paused) {
      rootGroup.position.y = Math.sin(t * 1.15) * 0.07;

      // Magnetic spring needle pointing smoothly to active cardinal
      const targetNeedle = CARDINALS[nearestIdx].needleAngle;
      const microTremor = chaos > 0.5 ? Math.sin(t * 9.5) * 0.045 * chaos : Math.sin(t * 1.8) * 0.008;
      const accel = (targetNeedle + microTremor - needleAngle) * 26.0;
      needleVel = (needleVel + accel * dt) * Math.pow(0.06, dt);
      needleAngle += needleVel * dt;
      needleGroup.rotation.y = needleAngle;

      // Orbital gyro rings precession
      orbitRing1Group.rotation.z -= dt * (0.28 + chaos * 0.18);
      orbitRing1Group.rotation.y += dt * 0.14;
      orbitRing2Group.rotation.z += dt * 0.22;
      orbitRing2Group.rotation.x = -0.62 + Math.sin(t * 0.7) * 0.12;

      // Hourglass flip + subtle rotation
      flipCurrentZ += (flipTargetZ - flipCurrentZ) * 0.09;
      hourglassPivot.rotation.z = flipCurrentZ;
      hourglassPivot.rotation.y += dt * 0.22;

      // Hourglass sand cones level progression
      sandCycle = (sandCycle + dt * 0.032 * fallSpeed) % 1;
      const topScale = clamp(1.05 - sandCycle * 0.82, 0.20, 1.05);
      const botScale = clamp(0.32 + sandCycle * 0.78, 0.32, 1.08);
      topSandCone.scale.set(topScale, topScale, topScale);
      topSandCone.position.y = 0.09 + topScale * 0.20;
      botSandCone.scale.set(botScale, botScale, botScale);
      botSandCone.position.y = -0.73 + botScale * 0.18;
      sandStreamMat.color.copy(curSand);
      sandStreamMat.opacity = 0.76 + Math.sin(t * 14) * 0.14;

      // Animate 1,400 golden sand grains
      const posArr = sandGeo.attributes.position.array;
      for (let i = 0; i < SAND_COUNT; i++) {
        const ix = i * 3;
        let x = posArr[ix];
        let y = posArr[ix + 1];
        let z = posArr[ix + 2];
        y -= dt * sandSpeeds[i] * fallSpeed * 0.86;

        // Narrow funnel through the waist (y near 0)
        const waistTight = clamp(Math.abs(y) * 1.6, 0.03, 1.0);
        if (y > 0) {
          x *= 1 - dt * 1.3;
          z *= 1 - dt * 1.3;
        } else {
          const jitter = chaos * 0.012;
          x += Math.sin(t * 6 + sandSeeds[i]) * jitter;
          z += Math.cos(t * 6 + sandSeeds[i]) * jitter;
          const maxR = 0.035 + Math.abs(y) * 0.28;
          const rNow = Math.hypot(x, z);
          if (rNow > maxR) {
            x = (x / rNow) * maxR;
            z = (z / rNow) * maxR;
          }
        }
        if (y < -0.68) {
          resetGrain(i, false);
        } else {
          posArr[ix] = x * (0.94 + waistTight * 0.06);
          posArr[ix + 1] = y;
          posArr[ix + 2] = z * (0.94 + waistTight * 0.06);
        }
      }
      sandGeo.attributes.position.needsUpdate = true;

      // Ambient dust drift
      dustMesh.rotation.y += dt * 0.025;
      dustMesh.rotation.x = Math.sin(t * 0.2) * 0.04;

      // 4-4-4 Breathing Halo Wave
      mentorPulseBoost = Math.max(0, mentorPulseBoost - dt * 0.7);
      const breathCycle = (Math.sin(t * 1.35) + 1) * 0.5;
      const ringStrength = Math.max(breathAmp, mentorPulseBoost);
      if (ringStrength > 0.02) {
        const s = 0.98 + breathCycle * 0.24;
        breathRing.scale.set(s, s, 1);
        breathRingMat.opacity = ringStrength * (0.14 + breathCycle * 0.34);
        breathRingMat.color.copy(curAccent);
      } else {
        breathRingMat.opacity = 0;
      }
    }

    // Dynamic lighting & beacon highlights
    coreAccentLight.color.copy(curAccent);
    coreAccentLight.intensity = 2.0 + mentorPulseBoost * 2.2;
    northBladeMat.emissive.copy(curAccent);
    sandPointsMat.color.copy(curSand);
    sandConeMat.emissive.copy(curAccent);

    for (let i = 0; i < 4; i++) {
      const targetIntensity = i === nearestIdx ? 2.4 : 0.22;
      cardinalBeaconMats[i].emissiveIntensity += (targetIntensity - cardinalBeaconMats[i].emissiveIntensity) * 0.12;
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
