/* Compasso Cognitivo · Logotipo Orbital 3D Original em Three.js
   Fiel à identidade visual original (brand.svg): arco "C" em degradê pêssego-âmbar-terracota
   (#ffd09a → #ff9b57 → #e45f31), dois anéis orbitais cruzados (#ffae70) e duas esferas luminosas
   (#ffd4a5 e #ff9552), sem seletor de cores para preservar a tonalidade oficial da marca. */
import * as THREE from 'three';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const reduzidoSO = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Paleta fixa fiel à logo original (brand.svg)
export const BRAND_PALETTE = Object.freeze({
  gradStart: '#ffd09a',
  gradMid: '#ff9b57',
  gradEnd: '#e45f31',
  orbit: '#ffae70',
  orbLarge: '#ffd4a5',
  orbSmall: '#ff9552',
  emissiveWarm: '#e87638',
});

function criaEstudioQuente() {
  const s = new THREE.Scene();
  s.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(30, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader:
          'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec3 v;void main(){float h=normalize(v).y;vec3 c=mix(vec3(.09,.07,.06),vec3(.68,.61,.55),smoothstep(-.25,1.,h));c+=vec3(.22,.14,.08)*smoothstep(.35,-.85,h);gl_FragColor=vec4(c,1.);}',
      })
    )
  );

  const caixa = (w, h, pos, cor, k) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(cor).multiplyScalar(k),
        side: THREE.DoubleSide,
      })
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    s.add(m);
  };

  caixa(14, 10, [-9, 10, 12], '#fff3e2', 5.5);   // luz principal suave quente (topo-esquerda)
  caixa(3.5, 16, [14, 4, 6], '#ffe4c7', 6.5);    // recorte luminoso à direita
  caixa(16, 3.0, [0, 16, 2], '#fffaf2', 5.0);    // faixa superior
  caixa(3.0, 12, [-14, -2, -4], '#ffbf85', 4.5); // contraluz âmbar à esquerda
  caixa(12, 4, [2, -10, 10], '#f2cfb0', 2.4);    // preenchimento inferior suave
  caixa(6, 6, [6, -6, -12], '#ffcca0', 4.0);     // brilho traseiro quente
  return s;
}

function aplicaGradienteOriginal(geometry) {
  // Mapeamento exato do linearGradient de brand.svg: (15, 9) -> (65, 69) no sistema centrado (40,40)/25
  const p0x = (15 - 40) / 25; // -1.0
  const p0y = (40 - 9) / 25;  // +1.24
  const p1x = (65 - 40) / 25; // +1.0
  const p1y = (40 - 69) / 25; // -1.16
  const dx = p1x - p0x;       // +2.0
  const dy = p1y - p0y;       // -2.4
  const d2 = dx * dx + dy * dy;

  const c0 = new THREE.Color(BRAND_PALETTE.gradStart);
  const c1 = new THREE.Color(BRAND_PALETTE.gradMid);
  const c2 = new THREE.Color(BRAND_PALETTE.gradEnd);
  const tmp = new THREE.Color();

  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const u = clamp(((vx - p0x) * dx + (vy - p0y) * dy) / d2, 0, 1);
    if (u <= 0.48) {
      tmp.lerpColors(c0, c1, u / 0.48);
    } else {
      tmp.lerpColors(c1, c2, (u - 0.48) / 0.52);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function mountCompasso3D({
  host,
  spinBtn = null,
  resetBtn = null,
  compact = false,
} = {}) {
  if (!host) return null;

  const isMov = () =>
    window.CompassoAlba && typeof window.CompassoAlba.isMovimento === 'function'
      ? window.CompassoAlba.isMovimento()
      : !reduzidoSO;

  // Ângulo 3/4 sutil para destacar profundidade mantendo o "C" imediatamente legível
  const LS = { x: 0.11, y: -0.22, z: 0.0 };
  const alvo = { ...LS };
  const est = { manual: { ...LS } };
  let girando = isMov();
  let arrastando = null;
  let pulsoFator = 0;
  let focusMode = 'idle'; // 'idle' | 'focus' | 'paused'

  function setGirar(v) {
    girando = !!v;
    if (spinBtn) {
      spinBtn.setAttribute('aria-pressed', String(girando));
      spinBtn.textContent = girando ? '❚❚ Pausar' : '▶ Animar';
    }
  }
  setGirar(girando);

  if (spinBtn) spinBtn.addEventListener('click', () => setGirar(!girando));
  window.addEventListener('compasso:motion', (e) => setGirar(!!e.detail?.movimento));

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      Object.assign(alvo, LS);
    });
  }

  // WebGLRenderer & Cena (pixelRatio limitado a 1.5 para evitar estourar memória de tiles em telas Retina)
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  host.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(compact ? 33 : 34, 1, 0.1, 30);
  cam.position.z = compact ? 4.45 : 4.75;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(criaEstudioQuente(), 0.03);
  scene.environment = envTex.texture;

  // Iluminação de estúdio dedicada para fidelidade cromática da logo original
  const hemiLight = new THREE.HemisphereLight('#fff2df', '#3b2419', 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff4e4', 1.75);
  keyLight.position.set(-4.5, 5.5, 6.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#ffbe82', 1.1);
  rimLight.position.set(5.0, -3.5, -4.5);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight('#ffe4c4', 0.65);
  fillLight.position.set(3.2, 2.0, 5.0);
  scene.add(fillLight);

  const root = new THREE.Group();
  scene.add(root);

  // 1. Arco escultórico "C" fiel a M56 21 a25 25 0 1 0 1 37 (stroke-width: 8 -> r = 0.16)
  const R = 1.0;
  const tubeR = 0.16;
  const aStart = Math.atan2(40 - 21, 56 - 40);                  // ~+0.871 rad (topo-direita)
  const aEnd = Math.PI * 2 + Math.atan2(40 - 58, 57 - 40);      // ~+5.469 rad (baixo-direita)
  const arcSpan = aEnd - aStart;                                // ~4.598 rad (~263.5°)

  const cMaterial = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.22,
    roughness: 0.26,
    clearcoat: 0.58,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.9,
    emissive: new THREE.Color(BRAND_PALETTE.emissiveWarm),
    emissiveIntensity: 0.16,
  });

  const arcGeo = new THREE.TorusGeometry(R, tubeR, 44, 150, arcSpan);
  arcGeo.rotateZ(aStart);
  aplicaGradienteOriginal(arcGeo);
  root.add(new THREE.Mesh(arcGeo, cMaterial));

  // Extremidades arredondadas (stroke-linecap="round")
  const capStartGeo = new THREE.SphereGeometry(tubeR, 32, 24);
  capStartGeo.translate(Math.cos(aStart) * R, Math.sin(aStart) * R, 0);
  aplicaGradienteOriginal(capStartGeo);
  root.add(new THREE.Mesh(capStartGeo, cMaterial));

  const capEndGeo = new THREE.SphereGeometry(tubeR, 32, 24);
  capEndGeo.translate(Math.cos(aEnd) * R, Math.sin(aEnd) * R, 0);
  aplicaGradienteOriginal(capEndGeo);
  root.add(new THREE.Mesh(capEndGeo, cMaterial));

  // 2. Órbita primária inclinada (-39° no SVG = +39° em Three.js, rx=33 ry=12 -> R1=1.32, tilt=acos(12/33))
  const R1 = 33 / 25; // 1.32
  const orbit1Group = new THREE.Group();
  orbit1Group.rotation.z = (39 * Math.PI) / 180;
  const orbit1Tilt = new THREE.Group();
  orbit1Tilt.rotation.x = Math.acos(12 / 33); // ~1.198 rad (~68.7°)
  orbit1Group.add(orbit1Tilt);

  const orbit1Mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(BRAND_PALETTE.orbit),
    emissive: new THREE.Color('#ff9a54'),
    emissiveIntensity: 0.3,
    metalness: 0.24,
    roughness: 0.22,
    clearcoat: 0.45,
    envMapIntensity: 1.0,
  });
  const orbit1Mesh = new THREE.Mesh(new THREE.TorusGeometry(R1, 0.027, 18, 220), orbit1Mat);
  orbit1Tilt.add(orbit1Mesh);

  const orbit1HaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(BRAND_PALETTE.orbit),
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  orbit1Tilt.add(new THREE.Mesh(new THREE.TorusGeometry(R1, 0.06, 12, 180), orbit1HaloMat));
  root.add(orbit1Group);

  // 3. Órbita secundária translúcida (+43° no SVG = -43° em Three.js, rx=31 ry=11 -> R2=1.24)
  const R2 = 31 / 25; // 1.24
  const orbit2Group = new THREE.Group();
  orbit2Group.rotation.z = (-43 * Math.PI) / 180;
  const orbit2Tilt = new THREE.Group();
  orbit2Tilt.rotation.x = -Math.acos(11 / 31); // ~-1.208 rad (~-69.2°)
  orbit2Group.add(orbit2Tilt);

  const orbit2Mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(BRAND_PALETTE.orbit),
    emissive: new THREE.Color('#ff9d5c'),
    emissiveIntensity: 0.2,
    metalness: 0.18,
    roughness: 0.28,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  orbit2Tilt.add(new THREE.Mesh(new THREE.TorusGeometry(R2, 0.02, 14, 200), orbit2Mat));
  root.add(orbit2Group);

  // 4. Esfera luminosa superior direita (cx=64, cy=20, r=4.4 -> #ffd4a5)
  const orbLargeGroup = new THREE.Group();
  const orbLargeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(BRAND_PALETTE.orbLarge),
    emissive: new THREE.Color('#ffbe85'),
    emissiveIntensity: 0.42,
    metalness: 0.12,
    roughness: 0.18,
    clearcoat: 0.65,
  });
  orbLargeGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.172, 32, 24), orbLargeMat));
  const orbLargeHaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(BRAND_PALETTE.orbLarge),
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  orbLargeGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.255, 24, 18), orbLargeHaloMat));
  orbit1Tilt.add(orbLargeGroup);

  // 5. Esfera luminosa inferior esquerda (cx=17, cy=61, r=2.5 -> #ff9552)
  const orbSmallGroup = new THREE.Group();
  const orbSmallMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(BRAND_PALETTE.orbSmall),
    emissive: new THREE.Color('#ff7b36'),
    emissiveIntensity: 0.36,
    metalness: 0.16,
    roughness: 0.2,
    clearcoat: 0.6,
  });
  orbSmallGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.102, 28, 20), orbSmallMat));
  const orbSmallHaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(BRAND_PALETTE.orbSmall),
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  orbSmallGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 16), orbSmallHaloMat));
  orbit1Tilt.add(orbSmallGroup);

  const posOrbs = (delta) => {
    const a1 = 0.04 + delta;
    const a2 = Math.PI + 0.06 + delta;
    orbLargeGroup.position.set(Math.cos(a1) * R1, Math.sin(a1) * R1, 0);
    orbSmallGroup.position.set(Math.cos(a2) * R1, Math.sin(a2) * R1, 0);
  };
  posOrbs(0);

  // Responsividade do canvas
  let visibleWidth = 0;
  let visibleHeight = 0;
  const resize = () => {
    const { width, height } = host.getBoundingClientRect();
    visibleWidth = width;
    visibleHeight = height;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    cam.aspect = width / height;
    cam.updateProjectionMatrix();
  };
  resize();
  new ResizeObserver(resize).observe(host);

  // Interação de arraste com inércia + teclado
  host.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || e.isPrimary) {
      arrastando = { x: e.clientX, y: e.clientY };
      try {
        host.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
  });
  host.addEventListener('pointermove', (e) => {
    if (!arrastando) return;
    alvo.y += (e.clientX - arrastando.x) * 0.0085;
    alvo.x = clamp(alvo.x + (e.clientY - arrastando.y) * 0.005, -1.25, 1.25);
    arrastando = { x: e.clientX, y: e.clientY };
  });
  const solta = () => {
    arrastando = null;
  };
  host.addEventListener('pointerup', solta);
  host.addEventListener('pointercancel', solta);

  host.addEventListener('keydown', (e) => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    if (e.key === 'ArrowLeft') alvo.y -= 0.14;
    if (e.key === 'ArrowRight') alvo.y += 0.14;
    if (e.key === 'ArrowUp') alvo.x = Math.max(-1.25, alvo.x - 0.1);
    if (e.key === 'ArrowDown') alvo.x = Math.min(1.25, alvo.x + 0.1);
  });

  // Loop de renderização suave (mantém o "C" sempre legível em balanço escultórico + arraste livre 360°)
  let ant = null;
  let t = 0;
  let swayPhase = 0;

  (function loop(ms) {
    requestAnimationFrame(loop);
    if (document.hidden || document.body.classList.contains('widget-mode') || !host.offsetParent || visibleWidth <= 0 || visibleHeight <= 0) {
      ant = null;
      return;
    }
    const dt = ant === null ? 0 : Math.min((ms - ant) / 1000, 0.05);
    ant = ms;
    t += dt;

    const movOn = isMov();
    const speedMult = focusMode === 'focus' ? 1.35 : focusMode === 'paused' ? 0.4 : 1.0;

    if (dt > 0) {
      const a = reduzidoSO ? 1 : -Math.expm1(-dt / 0.11);
      est.manual.x += (alvo.x - est.manual.x) * a;
      est.manual.y += (alvo.y - est.manual.y) * a;
      est.manual.z += (alvo.z - est.manual.z) * a;
      if (movOn && girando && !arrastando) {
        swayPhase += dt * speedMult;
      }
    }

    const swayY = movOn && girando ? Math.sin(swayPhase * 0.55) * 0.24 : 0;
    const swayX = movOn && girando ? Math.sin(swayPhase * 0.37) * 0.075 : 0;
    const swayZ = movOn && girando ? Math.cos(swayPhase * 0.31) * 0.035 : 0;

    root.rotation.set(est.manual.x + swayX, est.manual.y + swayY, est.manual.z + swayZ);

    if (movOn && girando) {
      const targetY = Math.sin(swayPhase * 0.85) * 0.045;
      root.position.y += (targetY - root.position.y) * -Math.expm1(-dt * 3.2);
      // Deslizamento orgânico sutil das duas esferas ao longo da órbita principal
      posOrbs(Math.sin(swayPhase * 0.65) * 0.14);
      orbit2Group.rotation.z = (-43 * Math.PI) / 180 + Math.sin(swayPhase * 0.45) * 0.05;
    }

    const focusBoost = focusMode === 'focus' ? 0.22 : 0;
    const resp = movOn ? 0.5 + 0.5 * Math.sin(t * (focusMode === 'focus' ? 1.7 : 1.05)) : 0.55;
    cMaterial.emissiveIntensity = 0.14 + resp * 0.08 + pulsoFator * 0.22 + focusBoost * 0.18;
    orbit1Mat.emissiveIntensity = 0.26 + resp * 0.14 + pulsoFator * 0.28 + focusBoost * 0.25;
    orbit1HaloMat.opacity = clamp(0.1 + resp * 0.14 + pulsoFator * 0.24 + focusBoost * 0.25, 0.06, 0.52);
    orbLargeHaloMat.opacity = clamp(0.16 + resp * 0.18 + pulsoFator * 0.28 + focusBoost * 0.28, 0.1, 0.65);
    orbSmallHaloMat.opacity = clamp(0.15 + resp * 0.16 + pulsoFator * 0.24 + focusBoost * 0.24, 0.1, 0.58);

    const pulseScale = 1 + pulsoFator * 0.1 + resp * 0.03;
    orbLargeGroup.scale.setScalar(pulseScale);

    renderer.render(scene, cam);
  })(0);

  host.classList.add('is-ready');

  const api = {
    pulso: (v) => {
      pulsoFator = clamp(Number(v) || 0, 0, 1);
    },
    setFocusState: (mode) => {
      focusMode = mode || 'idle';
    },
    resize,
  };
  const registry = (window.__compasso3dInstances = window.__compasso3dInstances || []);
  registry.push(api);
  window.__compasso3d = {
    pulso: (v) => registry.forEach((inst) => inst.pulso(v)),
    setFocusState: (mode) => registry.forEach((inst) => inst.setFocusState(mode)),
    resizeAll: () => registry.forEach((inst) => inst.resize()),
  };
  return api;
}

export function renderFallbackLogo(host) {
  if (!host) return;
  host.innerHTML = `<img src="./brand.svg" alt="Logotipo Compasso" style="width:72%;max-width:210px;height:auto;margin:auto;display:block;filter:drop-shadow(0 16px 32px rgba(228,95,49,.32))">`;
  host.classList.add('is-ready');
}

// Mantido como alias de compatibilidade
export const renderFallbackCompass = renderFallbackLogo;
