// Experience 2: orbit, explode, X-ray, wireframe, labels and the six-step assembly guide.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PALETTE, STEPS } from './config.js';
import { buildSprout, setExplode, idle } from './sproutModel.js';
import { createRenderer, addEnvironment, fitToCanvas, damp, easeInOutCubic, clamp01 } from './stage.js';

const HOME = { pos: [3.7, 1.7, 4.9], target: [0, -0.25, 0] };
const SVG_NS = 'http://www.w3.org/2000/svg';
const ANCHOR_ORDER = [
  'upper_dome', 'amethyst_lens', 'arduino_nano', 'mid_section_chassis', 'lower_base', 'leg_assembly', 'keyed_mount',
  'battery_holder', 'joint_ports', 'central_axis', 'snap_fit_clip', 'micro_servo_mounts', 'snap_joint',
];

function ghostMaterial(color, base, rim) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uRim: { value: rim } },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uBase; uniform float uRim;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        gl_FragColor = vec4(uColor * (0.55 + 0.9 * f), uBase + uRim * f);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

export function createInspector({ root, canvas, ui, reducedMotion, coarse }) {
  const renderer = createRenderer(canvas, { alpha: true });
  if (!renderer) return null;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  addEnvironment(renderer, scene, 0.6);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 80);
  camera.position.set(...HOME.pos);

  scene.add(new THREE.HemisphereLight('#F4F7EE', PALETTE.fog, 1.0));
  const key = new THREE.DirectionalLight('#FFF1DC', 2.6);
  key.position.set(4, 8, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 30 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const fill = new THREE.DirectionalLight('#BFD8FF', 0.6);
  fill.position.set(-6, 2, 3);
  const rim = new THREE.DirectionalLight('#C8F0D0', 1.3);
  rim.position.set(-2, 4, -7);
  scene.add(key, fill, rim);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.32 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.screenSpacePanning = true;
  controls.minDistance = 2.4;
  controls.maxDistance = 14;
  controls.maxPolarAngle = Math.PI * 0.9;
  controls.rotateSpeed = 0.8;
  controls.target.set(...HOME.target);
  controls.update();
  if (coarse) canvas.style.touchAction = 'pan-y';       // vertical swipes keep scrolling the page

  // Materials for the look modes.
  const looks = {
    ghostShell: ghostMaterial('#B9D7A8', 0.05, 0.75),
    ghostDim: ghostMaterial('#9BA898', 0.0, 0.12),
    lensXray: new THREE.MeshBasicMaterial({ color: PALETTE.lens, transparent: true, opacity: 0.35, depthWrite: false }),
    dim: new THREE.MeshBasicMaterial({ color: '#9BA898', transparent: true, opacity: 0.06, depthWrite: false }),
    hidden: new THREE.MeshBasicMaterial({ visible: false }),
    wire: new THREE.LineBasicMaterial({ color: '#A9C79A', transparent: true, opacity: 0.42 }),
    edge: new THREE.LineBasicMaterial({ color: '#EDF1EB', transparent: true, opacity: 0.55 }),
    dimLine: new THREE.LineBasicMaterial({ color: '#9BA898', transparent: true, opacity: 0.07 }),
  };
  const wireCache = new Map();

  let model;
  let meshes = [];
  let occluders = [];
  const state = {
    explode: 0, explodeTarget: 0, mode: 'solid', labels: !matchMedia('(max-width: 720px)').matches,
    step: -1, focus: null, zoomUnlocked: false, visible: false, frame: 0, tween: null, fit: 1,
  };

  // Keep SPROUT centred in the part of the viewer the panel does not cover, and step back on
  // narrow screens or when the mobile drawer is open.
  const layout = { fit: 1 };
  function frameAroundPanel() {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    const panel = ui.panel;
    let x = 0;
    let y = 0;
    let freeW = W;
    let freeH = H;
    if (panel && panel.offsetWidth && panel.offsetWidth < W * 0.6) {
      x = (panel.offsetWidth + 16) / 2;
      freeW = W - panel.offsetWidth - 16;
    } else if (panel) {
      y = (panel.offsetHeight + 10) / 2;
      freeH = H - panel.offsetHeight - 10;
    }
    camera.setViewOffset(W, H, x, y, W, H);
    const aspectFit = Math.min(1, Math.pow(freeW / H / 1.05, 0.75));
    const heightFit = Math.min(1, Math.max(0.4, freeH / H / 0.8));
    layout.fit = aspectFit * heightFit;
  }
  if ('ResizeObserver' in window && ui.panel) new ResizeObserver(() => frameAroundPanel()).observe(ui.panel);

  function useModel(m) {
    if (model) scene.remove(model);
    model = m;
    scene.add(model);
    meshes = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.solidMat = o.material;
      const names = new Set();
      for (let p = o; p; p = p.parent) if (p.name) names.add(p.name);
      o.userData.partNames = names;
      meshes.push(o);
    });
    occluders = meshes.filter((m2) => !m2.isInstancedMesh && m2.userData.kind !== 'lens' && m2.userData.kind !== 'glow');
    setExplode(model, state.explode);
    buildLabels();
    applyLook();
  }

  function overlayFor(m, type) {
    const keyName = `${type}:${m.geometry.uuid}`;
    let geo = wireCache.get(keyName);
    if (!geo) {
      geo = type === 'wire' ? new THREE.WireframeGeometry(m.geometry) : new THREE.EdgesGeometry(m.geometry, 28);
      wireCache.set(keyName, geo);
    }
    if (!m.userData.overlay) {
      const line = new THREE.LineSegments(geo, looks.wire);
      line.raycast = () => {};
      m.add(line);
      m.userData.overlay = line;
    }
    return m.userData.overlay;
  }

  function applyLook() {
    const { mode, focus } = state;
    meshes.forEach((m) => {
      const kind = m.userData.kind;
      const focused = !focus || [...m.userData.partNames].some((n) => focus.has(n));
      const solid = m.userData.solidMat;
      if (m.userData.overlay) m.userData.overlay.visible = false;
      if (mode === 'solid') {
        m.material = focused ? solid : looks.dim;
      } else if (mode === 'xray') {
        if (kind === 'shell') m.material = focused ? looks.ghostShell : looks.ghostDim;
        else if (kind === 'lens') m.material = focused ? looks.lensXray : looks.dim;
        else m.material = focused ? solid : looks.dim;
      } else if (m.isInstancedMesh) {
        m.material = focused ? solid : looks.dim;
      } else if (kind === 'shell' || kind === 'lens') {
        m.material = looks.hidden;
        const o = overlayFor(m, 'wire');
        o.material = focused ? looks.wire : looks.dimLine;
        o.visible = true;
      } else {
        m.material = focused ? solid : looks.dim;
        if (kind !== 'glow') {
          const o = overlayFor(m, 'edge');
          o.material = focused ? looks.edge : looks.dimLine;
          o.visible = true;
        }
      }
    });
    root.dataset.mode = mode;
  }

  // ---------------------------------------------------------------- labels
  let labelItems = [];
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'leaders');
  svg.setAttribute('aria-hidden', 'true');
  ui.labels.append(svg);

  function buildLabels() {
    labelItems.forEach((it) => { it.el.remove(); it.line.remove(); it.dot.remove(); });
    const anchors = [...model.userData.anchors].sort((a, b) => ANCHOR_ORDER.indexOf(a.userData.key) - ANCHOR_ORDER.indexOf(b.userData.key));
    labelItems = anchors.map((a) => {
      const el = document.createElement('div');
      el.className = 'label';
      el.innerHTML = `<span class="label-code">${a.userData.code}</span><span>${a.userData.label}</span>`;
      ui.labels.append(el);
      const line = document.createElementNS(SVG_NS, 'line');
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('r', '3.5');
      svg.append(line, dot);
      let part = a.parent;
      while (part && !part.userData.explodeOffset) part = part.parent;
      const names = new Set();
      for (let q = a.parent; q; q = q.parent) if (q.name) names.add(q.name);
      return { anchor: a, el, line, dot, part: part?.name, names, occluded: false, w: 0, h: 0 };
    });
    ui.list.innerHTML = anchors.map((a) => `<li><span>${a.userData.code}</span>${a.userData.label}</li>`).join('');
  }

  const v = new THREE.Vector3();
  const centerV = new THREE.Vector3();
  const ray = new THREE.Raycaster();

  function updateLabels() {
    const show = state.labels && labelItems.length;
    ui.labels.hidden = !show;
    if (!show) return;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const toScreen = (vec) => ({ x: (vec.x * 0.5 + 0.5) * W, y: (-vec.y * 0.5 + 0.5) * H, z: vec.z });
    centerV.set(0, -0.2 - state.explode * 0.3, 0).project(camera);
    const c = toScreen(centerV);
    const placed = [];
    const checkOcclusion = state.mode === 'solid' && state.frame % 4 === 0;
    labelItems.forEach((it) => {
      const hideIt = () => { it.el.style.opacity = '0'; it.line.style.opacity = '0'; it.dot.style.opacity = '0'; };
      const inFocus = !state.focus || [...it.names].some((n) => state.focus.has(n));
      it.anchor.getWorldPosition(v);
      const worldDist = v.distanceTo(camera.position);
      if (checkOcclusion) {
        const dir = v.clone().sub(camera.position).normalize();
        ray.set(camera.position, dir);
        ray.far = worldDist;
        const hit = ray.intersectObjects(occluders, false).find((h) => !h.object.userData.partNames.has(it.part));
        it.occluded = !!hit && hit.distance < worldDist - 0.08;
      } else if (state.mode !== 'solid') it.occluded = false;
      const p = toScreen(v.project(camera));
      if (!inFocus || it.occluded || p.z > 1 || p.x < 0 || p.x > W || p.y < 0 || p.y > H) return hideIt();
      if (!it.w) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; }
      let dx = p.x - c.x;
      let dy = p.y - c.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      let rect = null;
      for (const L of [48, 78, 112]) {
        const lx = p.x + dx * L;
        const ly = p.y + dy * L;
        const x = dx < 0 ? lx - it.w : lx;
        const y = ly - it.h / 2;
        const r = { x, y, w: it.w, h: it.h, lx, ly };
        const inside = x > 6 && y > 6 && x + it.w < W - 6 && y + it.h < H - 6;
        const free = placed.every((q) => r.x > q.x + q.w + 6 || r.x + r.w + 6 < q.x || r.y > q.y + q.h + 4 || r.y + r.h + 4 < q.y);
        if (inside && free) { rect = r; break; }
      }
      if (!rect) return hideIt();
      placed.push(rect);
      it.el.style.opacity = '1';
      it.el.style.transform = `translate(${rect.x.toFixed(1)}px, ${rect.y.toFixed(1)}px)`;
      it.line.setAttribute('x1', p.x.toFixed(1));
      it.line.setAttribute('y1', p.y.toFixed(1));
      it.line.setAttribute('x2', rect.lx.toFixed(1));
      it.line.setAttribute('y2', rect.ly.toFixed(1));
      it.dot.setAttribute('cx', p.x.toFixed(1));
      it.dot.setAttribute('cy', p.y.toFixed(1));
      it.line.style.opacity = '1';
      it.dot.style.opacity = '1';
    });
  }

  // ---------------------------------------------------------------- camera moves
  function flyTo(pos, target, ms = 1100) {
    const to = { pos: new THREE.Vector3(...pos), target: new THREE.Vector3(...target) };
    if (reducedMotion || ms === 0) {
      camera.position.copy(to.pos);
      controls.target.copy(to.target);
      controls.update();
      state.tween = null;
      return;
    }
    state.tween = { from: { pos: camera.position.clone(), target: controls.target.clone() }, to, t0: performance.now(), ms };
  }
  controls.addEventListener('start', () => { state.tween = null; });

  function orbitBy(angle) {
    const off = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    flyTo(controls.target.clone().add(off).toArray(), controls.target.toArray(), 600);
  }

  // ---------------------------------------------------------------- UI wiring
  const setPressed = (els, fn) => els.forEach((el) => el.setAttribute('aria-pressed', String(fn(el))));

  function setExplodeTarget(v01, fromSlider = false) {
    state.explodeTarget = clamp01(v01);
    if (!fromSlider) ui.explode.value = String(Math.round(state.explodeTarget * 100));
    ui.explodeOut.value = `${Math.round(state.explodeTarget * 100)}%`;
    ui.explode.setAttribute('aria-valuetext', `${Math.round(state.explodeTarget * 100)} percent exploded`);
  }
  ui.explode.addEventListener('input', () => setExplodeTarget(Number(ui.explode.value) / 100, true));
  ui.presets.forEach((b) => b.addEventListener('click', () => setExplodeTarget(Number(b.dataset.explodePreset))));

  ui.modes.forEach((b) => b.addEventListener('click', () => {
    state.mode = b.dataset.mode;
    setPressed(ui.modes, (el) => el === b);
    applyLook();
  }));
  ui.labelsToggle.addEventListener('click', () => {
    state.labels = !state.labels;
    ui.labelsToggle.setAttribute('aria-pressed', String(state.labels));
  });
  ui.labelsToggle.setAttribute('aria-pressed', String(state.labels));
  ui.backdrops.forEach((b) => b.addEventListener('click', () => {
    root.dataset.backdrop = b.dataset.backdrop;
    setPressed(ui.backdrops, (el) => el === b);
    ground.material.opacity = b.dataset.backdrop === 'forest' ? 0.45 : 0.32;
  }));
  ui.reset.addEventListener('click', () => flyTo(HOME.pos, HOME.target));
  ui.orbit.forEach((b) => b.addEventListener('click', () => orbitBy(Number(b.dataset.orbit) * (Math.PI / 6))));
  ui.pan.addEventListener('click', () => {
    controls.enablePan = !controls.enablePan;
    ui.pan.setAttribute('aria-pressed', String(controls.enablePan));
  });
  function setZoom(on) {
    state.zoomUnlocked = on;
    controls.enableZoom = on;
    ui.zoom.setAttribute('aria-pressed', String(on));
    if (coarse) canvas.style.touchAction = on ? 'none' : 'pan-y';
    root.classList.toggle('is-interactive', on);
  }
  ui.zoom.addEventListener('click', () => setZoom(!state.zoomUnlocked));
  let hintTimer = 0;
  root.addEventListener('wheel', (e) => {
    const allow = state.zoomUnlocked || e.ctrlKey || e.metaKey;
    controls.enableZoom = allow;
    if (!allow && e.target === canvas) {
      ui.hint.classList.add('is-on');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => ui.hint.classList.remove('is-on'), 1400);
    }
  }, { capture: true, passive: true });

  // Assembly guide
  function goStep(i) {
    if (i < 0 || i >= STEPS.length) return;
    const s = STEPS[i];
    state.step = i;
    state.focus = new Set(s.focus);
    setExplodeTarget(s.explode);
    applyLook();
    flyTo(s.camera.pos, s.camera.target);
    ui.steps.forEach((b, j) => (j === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
    ui.stepNote.innerHTML = `<strong>Step ${i + 1} of ${STEPS.length}. ${s.title}.</strong> ${s.note}`;
    ui.prev.disabled = i === 0;
    ui.next.textContent = i === STEPS.length - 1 ? 'Finish' : 'Next step';
    ui.clear.hidden = false;
  }
  function clearStep() {
    state.step = -1;
    state.focus = null;
    applyLook();
    ui.steps.forEach((b) => b.removeAttribute('aria-current'));
    ui.stepNote.textContent = 'Pick a step to see which parts it involves. Everything else fades back.';
    ui.prev.disabled = true;
    ui.next.textContent = 'Start the guide';
    ui.clear.hidden = true;
  }
  ui.steps.forEach((b, i) => b.addEventListener('click', () => goStep(i)));
  ui.prev.addEventListener('click', () => goStep(state.step - 1));
  ui.next.addEventListener('click', () => {
    if (state.step === STEPS.length - 1) { clearStep(); flyTo(HOME.pos, HOME.target); return; }
    goStep(state.step + 1);
  });
  ui.clear.addEventListener('click', () => { clearStep(); setExplodeTarget(state.explodeTarget); });
  clearStep();

  useModel(buildSprout());

  return {
    renderer,
    get visible() { return state.visible; },
    set visible(on) { state.visible = on; },
    frame(dt, t) {
      if (!state.visible) return;
      state.frame++;
      if (fitToCanvas(renderer, camera) || state.frame === 1) frameAroundPanel();
      // Pull back as the parts spread out, unless a guide step has chosen its own shot.
      state.fit = damp(state.fit, layout.fit * (state.step >= 0 ? 1 : 1 / (1 + 1.35 * state.explode)), 4, dt);
      if (Math.abs(camera.zoom - state.fit) > 1e-4) { camera.zoom = state.fit; camera.updateProjectionMatrix(); }
      if (state.tween) {
        const k = easeInOutCubic(clamp01((performance.now() - state.tween.t0) / state.tween.ms));
        camera.position.lerpVectors(state.tween.from.pos, state.tween.to.pos, k);
        controls.target.lerpVectors(state.tween.from.target, state.tween.to.target, k);
        if (k >= 1) state.tween = null;
      }
      controls.update();
      const next = reducedMotion ? state.explodeTarget : damp(state.explode, state.explodeTarget, 4.5, dt);
      if (Math.abs(next - state.explode) > 1e-5 || state.frame === 1) {
        state.explode = Math.abs(next - state.explodeTarget) < 1e-4 ? state.explodeTarget : next;
        setExplode(model, state.explode);
      }
      ground.position.y = model.userData.groundY - 1.1 * state.explode - 0.002;
      idle(model, t, 0, !reducedMotion);
      renderer.render(scene, camera);
      updateLabels();
    },
    setModel(m) { useModel(m); },
    goStep,
    get state() { return state; },
    dispose() { controls.dispose(); renderer.dispose(); wireCache.forEach((g) => g.dispose()); },
  };
}
