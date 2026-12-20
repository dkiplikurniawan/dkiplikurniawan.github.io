// DEAFSAPP Vision showcase on the home page: a pinned, scroll-driven 3D product reveal.
// Only this section uses 3D. Three.js and the glasses model load when the section comes near,
// rendering stops when it leaves the screen, and reduced motion gets a still layout.

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Chapter boundaries along the scroll (0..1). The last value closes the last chapter.
const CH = [0, 0.17, 0.37, 0.57, 0.8, 1.001];

// Camera and model keyframes. az/el in radians around the glasses, d = distance.
const KEYS = [
  { p: 0.0, az: -1.45, el: 0.04, d: 4.6, reveal: 0 },
  { p: 0.12, az: -0.66, el: 0.2, d: 4.4, reveal: 1 },
  { p: 0.2, az: -0.24, el: 0.16, d: 3.4, lv: { signCam: 1, led: 1 } },
  { p: 0.28, az: -0.24, el: 0.16, d: 3.4, lv: { signCam: 1, led: 1, board: 0.6 } },
  { p: 0.34, az: 0.95, el: 0.05, d: 3.9, lv: { speakers: 1 } },
  { p: 0.42, az: -1.0, el: 0.3, d: 3.9, lv: { mics: 1 } },
  { p: 0.52, az: -0.42, el: 0.06, d: 3.3, lv: { waveguide: 1, projector: 1, board: 0.5 } },
  { p: 0.6, az: -0.7, el: 0.28, d: 4.6, lv: { waveguide: 0.5 } },
  { p: 0.7, az: -0.8, el: 0.38, d: 6.0, explode: 1, xray: 0.75, lv: { board: 0.8, projector: 0.8 } },
  { p: 0.8, az: -0.55, el: 0.38, d: 6.0, explode: 1, xray: 0.75, lv: { board: 0.8, projector: 0.8 } },
  { p: 0.9, az: -0.62, el: 0.2, d: 4.5, explode: 0, xray: 0 },
  { p: 1.0, az: -0.5, el: 0.16, d: 4.4 },
];
const LEVEL_KEYS = ['signCam', 'innerCams', 'led', 'mics', 'speakers', 'board', 'waveguide', 'projector'];

// Callouts shown while the glasses are exploded.
const CALLOUTS = [
  { key: 'board', title: 'Main board', text: 'AR-class processor, memory, radio, IMU' },
  { key: 'battery', title: 'Battery', text: 'Lithium-polymer pouch, left temple' },
  { key: 'projector', title: 'Display engine', text: 'LED, LCoS panel, beam splitter' },
  { key: 'waveguide', title: 'Waveguide', text: 'Partial mirrors in the right lens' },
  { key: 'flex', title: 'Flex through hinge', text: 'Front to temple, one cable' },
  { key: 'signCam', title: 'Signing camera', text: 'Aimed down at the hands' },
];

function sample(p) {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const k = smooth(clamp01((p - a.p) / (b.p - a.p)));
  const mix = (x, y, def) => { const u = x ?? def; const v = y ?? def; return u + (v - u) * k; };
  const lv = {};
  LEVEL_KEYS.forEach((key) => { lv[key] = mix(a.lv?.[key], b.lv?.[key], 0); });
  return {
    az: mix(a.az, b.az), el: mix(a.el, b.el), d: mix(a.d, b.d),
    explode: mix(a.explode, b.explode, 0), xray: mix(a.xray, b.xray, 0),
    reveal: mix(a.reveal, b.reveal, 1), lv,
  };
}

function init(el) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const track = el.querySelector('.dsv-track');
  const chapters = [...el.querySelectorAll('.dsv-ch')];
  const ticks = [...el.querySelectorAll('.dsv-tick')];
  const readout = el.querySelector('.dsv-readout');
  const bar = el.querySelector('.dsv-bar i');
  if (reduced) { el.classList.add('is-static'); window.ScrollTrigger?.refresh(); return; }
  el.classList.add('is-live');

  let p = 0;
  let total = 1;
  let top = 0;
  const measure = () => {
    const r = track.getBoundingClientRect();
    total = Math.max(1, r.height - innerHeight);
    top = r.top + scrollY;
    p = clamp01(-r.top / total);
  };

  // Keyboard users: focusing a link in a hidden chapter scrolls to that chapter.
  chapters.forEach((ch, i) => ch.addEventListener('focusin', () => {
    const mid = (CH[i] + Math.min(1, CH[i + 1])) / 2;
    window.scrollTo({ top: top + mid * total, behavior: 'auto' });
  }));

  function paintText() {
    chapters.forEach((ch, i) => {
      const a = CH[i];
      const b = CH[i + 1];
      const fade = 0.035;
      const v = i === 0 ? clamp01((b - p) / fade) : clamp01(Math.min((p - a) / fade, (b - p) / fade));
      ch.style.setProperty('--v', v.toFixed(3));
      ch.style.pointerEvents = v > 0.6 ? 'auto' : 'none';
      ch.setAttribute('aria-hidden', v < 0.05 ? 'true' : 'false');
    });
    let active = 0;
    CH.slice(0, -1).forEach((c, i) => { if (p >= c) active = i; });
    ticks.forEach((t, i) => t.classList.toggle('is-on', i === active));
    if (bar) bar.style.transform = `scaleY(${p.toFixed(4)})`;
  }

  let three = null;
  let visible = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '0px' }).observe(track);
  const near = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    try {
      three = await start3D(el);
      el.classList.add('is-3d');
    } catch (err) {
      el.classList.add('no-3d');
    }
  }, { rootMargin: '120% 0px' });
  near.observe(track);

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (visible) {
      measure();
      paintText();
      if (three) {
        const s = three.frame(p, dt);
        if (readout && s) readout.textContent = `AZ ${String(Math.round(((s.az * 180) / Math.PI + 360) % 360)).padStart(3, '0')}°  EL ${String(Math.round((s.el * 180) / Math.PI)).padStart(2, '0')}°  EXP ${Math.round(s.explode * 100)}%`;
      }
    }
    requestAnimationFrame(loop);
  }
  measure();
  paintText();
  requestAnimationFrame(loop);
}

function gridTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(256, 256, 10, 256, 256, 256);
  grd.addColorStop(0, 'rgba(92,225,230,0.55)');
  grd.addColorStop(0.55, 'rgba(92,225,230,0.12)');
  grd.addColorStop(1, 'rgba(92,225,230,0)');
  g.strokeStyle = grd;
  g.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function glowTexture(THREE, inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 2, 128, 128, 128);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

async function start3D(el) {
  const canvas = el.querySelector('.dsv-canvas');
  const probe = document.createElement('canvas');
  if (!probe.getContext('webgl2')) throw new Error('no webgl2');
  const THREE = await import('three');
  const [{ RoomEnvironment }, { buildGlasses }] = await Promise.all([
    import('three/addons/environments/RoomEnvironment.js'),
    import('../projects/deafsapp-vision/js/glassesModel.js'),
  ]);
  const wide = innerWidth > 900;
  let composer = null;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, wide ? 1.75 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050608');
  scene.fog = new THREE.Fog('#050608', 6, 13);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 40);

  const g = buildGlasses({ tint: 0.55 });
  g.root.scale.setScalar(0.1);
  g.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(g.root);

  // Stage: a fading grid, a soft shadow and a glow under the glasses.
  const floorY = -0.42;
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: gridTexture(THREE), transparent: true, opacity: 0.35, depthWrite: false }));
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = floorY;
  scene.add(grid);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({ opacity: 0.55 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = floorY + 0.001;
  catcher.receiveShadow = true;
  scene.add(catcher);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: glowTexture(THREE, 'rgba(92,225,230,0.32)', 'rgba(92,225,230,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = floorY + 0.002;
  scene.add(pool);

  // Lights: a key from above, two coloured rims that sweep in during the reveal.
  const key = new THREE.DirectionalLight('#FFFFFF', 2.4);
  key.position.set(-1.5, 3.2, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 9 });
  key.shadow.bias = -0.0004;
  key.shadow.radius = 4;
  scene.add(key);
  const rimC = new THREE.DirectionalLight('#5CE1E6', 0);
  rimC.position.set(-3, 1.2, -2.5);
  scene.add(rimC);
  const rimA = new THREE.DirectionalLight('#F2B35B', 0);
  rimA.position.set(3.2, -0.5, -2.0);
  scene.add(rimA);
  const fill = new THREE.DirectionalLight('#C9D3E3', 0.45);
  fill.position.set(2, 0.5, 3);
  scene.add(fill);

  if (wide) {
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
    ]);
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.4, 0.4, 0.9));
    composer.addPass(new OutputPass());
  }

  // Callout lines and labels, positioned from the model's part anchors.
  const layer = el.querySelector('.dsv-callouts');
  const svg = layer.querySelector('svg');
  const ns = 'http://www.w3.org/2000/svg';
  const calls = CALLOUTS.map((c) => {
    const label = document.createElement('div');
    label.className = 'dsv-call';
    label.innerHTML = `<b>${c.title}</b><span>${c.text}</span>`;
    layer.append(label);
    const path = document.createElementNS(ns, 'path');
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('r', '3.5');
    svg.append(path, dot);
    return { ...c, label, path, dot, w: new THREE.Vector3() };
  });

  const target = new THREE.Vector3(0, 0, 0);
  const sph = new THREE.Spherical();
  let t = 0;
  let lastW = 0;
  let lastH = 0;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === lastW && h === lastH) return;
    lastW = w; lastH = h;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    // Wide screens: glasses to the right of the text. Narrow: glasses in the upper half.
    if (w > 900) camera.setViewOffset(w, h, -w * 0.15, h * 0.02, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.16, w, h);
    camera.zoom = w > 900 ? 1 : Math.min(1, (w / h) * 0.95);
    camera.updateProjectionMatrix();
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }

  function placeCallouts(vis) {
    layer.style.opacity = vis.toFixed(3);
    if (vis < 0.01) return;
    const w = lastW;
    const h = lastH;
    const narrow = w < 700;
    const placed = [];
    calls.forEach((c, i) => {
      const part = g.parts[c.key];
      if (!part || (narrow && i > 3)) { c.label.style.display = 'none'; c.path.setAttribute('d', ''); c.dot.setAttribute('r', '0'); return; }
      part.anchor.getWorldPosition(c.w);
      const v = c.w.clone().project(camera);
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      const right = x > (w > 900 ? w * 0.62 : w * 0.5);
      const lw = narrow ? 124 : 210;
      let ly = y - 26;
      placed.filter((q) => q.right === right).forEach((q) => { if (Math.abs(q.y - ly) < 52) ly = q.y + 52; });
      ly = Math.max(70, Math.min(h - 70, ly));
      placed.push({ right, y: ly });
      const lx = right ? Math.min(w - lw - 16, x + 70) : Math.max(16, x - 70 - lw);
      c.label.style.display = 'block';
      c.label.style.width = `${lw}px`;
      c.label.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px)`;
      c.label.classList.toggle('is-right', right);
      const ex = right ? lx : lx + lw;
      const ey = ly + 12;
      const kx = right ? Math.max(x + 18, ex - 30) : Math.min(x - 18, ex + 30);
      c.path.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)} L${kx.toFixed(1)} ${ey.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)}`);
      c.dot.setAttribute('cx', x.toFixed(1));
      c.dot.setAttribute('cy', y.toFixed(1));
      c.dot.setAttribute('r', '3.5');
    });
  }

  function frame(p, dt) {
    resize();
    t += dt;
    const s = sample(p);
    sph.set(s.d, Math.PI / 2 - s.el, s.az);
    camera.position.setFromSpherical(sph).add(target);
    camera.lookAt(target);
    g.explode(smooth(clamp01(s.explode)));
    g.setXray(s.xray);
    LEVEL_KEYS.forEach((k) => { g.levels[k] = s.lv[k] * (k === 'mics' ? 0.45 : 1); });
    g.update(t);
    g.root.position.y = Math.sin(t * 1.1) * 0.01;
    g.root.rotation.y = Math.sin(t * 0.35) * 0.04;
    // Reveal: lights come up and the rims sweep in.
    const r = smooth(clamp01(s.reveal));
    key.intensity = 0.4 + 2.0 * r;
    rimC.intensity = 2.6 * r;
    rimA.intensity = 0.8 * r;
    rimC.position.set(-3 + Math.sin(t * 0.4) * 0.6, 1.2, -2.5);
    scene.environmentIntensity = 0.15 + 0.4 * r;
    pool.material.opacity = 0.4 + 0.6 * r;
    const cv = clamp01(Math.min((p - 0.64) / 0.04, (0.84 - p) / 0.04));
    if (composer) composer.render(); else renderer.render(scene, camera);
    placeCallouts(cv);
    el.style.setProperty('--cv', cv.toFixed(3));
    return s;
  }

  return { frame };
}

const root = document.getElementById('dsv');
if (root) init(root);
