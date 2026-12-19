// Experience 1: SPROUT walks along a mossy branch while the page scrolls.
import * as THREE from 'three';
import { PALETTE, CAPTIONS } from './config.js';
import { buildSprout, applyGait, idle } from './sproutModel.js';
import { createRenderer, addEnvironment, fitToCanvas, dotTexture, clamp01, damp } from './stage.js';

// Camera path in SPROUT's own frame: r = to its right, u = up, f = forward (where it faces).
// `shift` moves the frame sideways on wide screens so SPROUT sits beside the title, not under it.
const CAM_KEYS = [
  { p: 0.0, pos: [0.35, 0.2, 4.0], look: [0, 0.25, 0], shift: 0.85 },        // macro on the eyes and sprout
  { p: 0.12, pos: [1.6, 0.05, 4.2], look: [0, 0.15, 0], shift: 0.7 },
  { p: 0.25, pos: [3.0, 0.15, 3.2], look: [0, -0.05, 0.2], shift: 0.3 },
  { p: 0.4, pos: [4.8, 0.4, 0.6], look: [0, -0.1, 0.4] },                 // side tracking shot
  { p: 0.55, pos: [5.0, 0.8, -0.8], look: [0, -0.15, 0.6] },
  { p: 0.7, pos: [3.4, 2.4, 3.0], look: [0, -0.3, 0] },        // rising three-quarter orbit
  { p: 0.85, pos: [2.2, 3.6, 4.8], look: [0, -0.4, 0] },
  { p: 1.0, pos: [5.0, 5.2, 9.5], look: [0, -0.6, 0.5] },      // pull back toward the inspector
];
const REDUCED_P = 0.88;          // the one still frame shown with reduced motion
const BRANCH_R = 1.5;
const WALK_FROM = 0.3;           // arc-length range of the branch that SPROUT walks
const WALK_TO = 0.6;
const STRIDE = 1.1;              // world units per full gait cycle

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function sampleKeys(p, field, wide) {
  const k = CAM_KEYS;
  let i = 0;
  while (i < k.length - 2 && p > k[i + 1].p) i++;
  const t = clamp01((p - k[i].p) / (k[i + 1].p - k[i].p));
  const at = (n) => {
    const key = k[Math.min(k.length - 1, Math.max(0, n))];
    const v = key[field].slice();
    v[0] += (key.shift || 0) * 0.95 * wide;
    return v;
  };
  const a = at(i - 1);
  const b = at(i);
  const c = at(i + 1);
  const d = at(i + 2);
  return [0, 1, 2].map((j) => catmull(a[j], b[j], c[j], d[j], t));
}

// Deterministic pseudo-random numbers so the forest looks the same on every visit.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function leafBlade(length, width) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(width, length * 0.45, 0, length);
  s.quadraticCurveTo(-width, length * 0.45, 0, 0);
  return new THREE.ShapeGeometry(s, 8);
}

function shaftTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, 'rgba(255,214,140,0)');
  grd.addColorStop(0.35, 'rgba(255,214,140,0.9)');
  grd.addColorStop(1, 'rgba(255,214,140,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createForest({ canvas, section, captionsEl, progressEl, reducedMotion }) {
  const isSmall = matchMedia('(max-width: 700px)').matches;
  const renderer = createRenderer(canvas, { maxDpr: isSmall ? 1.5 : 2 });
  if (!renderer) return null;
  renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.forest);
  scene.fog = new THREE.FogExp2(PALETTE.fog, 0.055);
  addEnvironment(renderer, scene, 0.25);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 140);
  const disposables = [];
  const rand = rng(20261219);

  // ---------------------------------------------------------------- branch
  const top = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-20, -1.6, 9), new THREE.Vector3(-13, -0.4, 5.6), new THREE.Vector3(-9, 0, 4),
    new THREE.Vector3(-5, 0.3, 2.2), new THREE.Vector3(-1, 0.5, 0.6), new THREE.Vector3(3, 0.45, -0.6),
    new THREE.Vector3(7, 0.2, -2.4), new THREE.Vector3(11, -0.1, -4.8), new THREE.Vector3(18, -1.4, -9.5),
  ], false, 'centripetal');
  const pathLength = top.getLength();
  const center = new THREE.CatmullRomCurve3(top.getSpacedPoints(60).map((p) => p.clone().setY(p.y - BRANCH_R)));
  const branchGeo = new THREE.TubeGeometry(center, 240, BRANCH_R, 28, false);
  {
    const pos = branchGeo.attributes.position;
    const nor = branchGeo.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const bark = new THREE.Color(PALETTE.bark);
    const barkLight = new THREE.Color('#5A4634');
    const moss = new THREE.Color(PALETTE.moss);
    const mossLight = new THREE.Color('#78914A');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const n1 = Math.sin(x * 2.3 + z * 1.7) * 0.5 + Math.sin(x * 5.1 - z * 3.3) * 0.25 + Math.sin(x * 11.7 + z * 9.1) * 0.12;
      const mossAmt = THREE.MathUtils.smoothstep(nor.getY(i) + n1 * 0.35, 0.05, 0.55);
      c.copy(bark).lerp(barkLight, 0.5 + 0.5 * Math.sin(x * 9 + z * 4 + n1 * 3));
      c.lerp(moss, mossAmt).lerp(mossLight, mossAmt * (0.3 + 0.3 * n1));
      colors.set([c.r, c.g, c.b], i * 3);
      // Bark ridges: push vertices in and out a little along the normal.
      const ridge = (Math.sin(x * 14 + z * 3) * 0.025 + n1 * 0.03) * (1 - mossAmt * 0.6);
      pos.setXYZ(i, x + nor.getX(i) * ridge, pos.getY(i) + nor.getY(i) * ridge, z + nor.getZ(i) * ridge);
    }
    branchGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    branchGeo.computeVertexNormals();
  }
  const branch = new THREE.Mesh(branchGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  branch.receiveShadow = true;
  scene.add(branch);

  // A trunk at the start of the branch and a second branch for depth.
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#2B2219', roughness: 1 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 50, 24), trunkMat);
  trunk.position.set(-23, 8, 11);
  scene.add(trunk);
  const twig = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-14, 9, -14), new THREE.Vector3(-2, 6.5, -10), new THREE.Vector3(9, 7.5, -12), new THREE.Vector3(20, 10, -16),
  ]), 80, 0.7, 12, false), trunkMat);
  scene.add(twig);

  // Moss tufts on the branch, instanced.
  const frameAt = (u, lateral) => {
    const p = center.getPointAt(u);
    const t = center.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(side, t).normalize();
    const a = lateral / BRANCH_R;
    const n = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
    return { point: p.addScaledVector(n, BRANCH_R), normal: n };
  };
  {
    const count = isSmall ? 900 : 1700;
    const tuft = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const u = 0.12 + rand() * 0.8;
      let lateral = (rand() * 2 - 1) * 2.1;
      const nearPath = Math.abs(lateral) < 0.95;
      const { point, normal } = frameAt(u, lateral);
      q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      const r = nearPath ? 0.025 + rand() * 0.035 : 0.05 + rand() * 0.12;
      s.set(r * (0.9 + rand() * 0.6), r * (nearPath ? 0.6 + rand() * 0.3 : 0.8 + rand() * 0.6), r * (0.9 + rand() * 0.6));
      m.compose(point, q, s);
      tuft.setMatrixAt(i, m);
      tuft.setColorAt(i, col.set(PALETTE.moss).offsetHSL((rand() - 0.5) * 0.06, (rand() - 0.6) * 0.18, (rand() - 0.6) * 0.12));
    }
    tuft.receiveShadow = true;
    tuft.castShadow = false;
    scene.add(tuft);
  }

  // ---------------------------------------------------------------- forest backdrop
  {
    const n = isSmall ? 50 : 90;
    const trees = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.85, 46, 10, 1, true), new THREE.MeshStandardMaterial({ color: '#1E1812', roughness: 1 }), n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let placed = 0;
    const probe = top.getSpacedPoints(40);
    while (placed < n) {
      const x = -40 + rand() * 80;
      const z = -55 + rand() * 75;
      const near = probe.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), Infinity);
      if (near < 5 || (z > -1 && near < 14)) continue;
      const sc = 0.7 + rand() * 1.8;
      q.setFromEuler(new THREE.Euler((rand() - 0.5) * 0.06, rand() * 6, (rand() - 0.5) * 0.06));
      m.compose(new THREE.Vector3(x, 12, z), q, new THREE.Vector3(sc, 1, sc));
      trees.setMatrixAt(placed++, m);
    }
    scene.add(trees);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ color: '#141C10', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -9;
    scene.add(ground);

    const mounds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: '#33461F', roughness: 1, flatShading: true }), 40);
    for (let i = 0; i < 40; i++) {
      const sc = 1.5 + rand() * 4;
      m.compose(new THREE.Vector3(-40 + rand() * 80, -9, -40 + rand() * 50), q.identity(), new THREE.Vector3(sc * 1.4, sc * 0.6, sc));
      mounds.setMatrixAt(i, m);
    }
    scene.add(mounds);
  }

  // Fern and leaf clusters that sway: some on the branch, some hanging into the frame.
  const clusters = [];
  {
    const blade = leafBlade(1.1, 0.22);
    const mat = new THREE.MeshStandardMaterial({ color: '#4F6B2E', roughness: 0.8, side: THREE.DoubleSide });
    const spots = [
      { u: 0.33, lateral: 1.8, scale: 1.0 }, { u: 0.41, lateral: -1.9, scale: 1.2 }, { u: 0.5, lateral: 1.9, scale: 0.9 },
      { u: 0.58, lateral: -1.7, scale: 1.1 }, { u: 0.25, lateral: -1.8, scale: 1.3 }, { u: 0.66, lateral: 1.6, scale: 1.0 },
    ];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    spots.forEach((s, ci) => {
      const g = new THREE.Group();
      const { point } = frameAt(s.u, s.lateral);
      g.position.copy(point);
      const inst = new THREE.InstancedMesh(blade, mat, 14);
      for (let i = 0; i < 14; i++) {
        const yaw = (i / 14) * Math.PI * 2 + rand() * 0.3;
        const droop = 0.5 + rand() * 0.6;
        q.setFromEuler(new THREE.Euler(droop, yaw, 0, 'YXZ'));
        const sc = (0.6 + rand() * 0.6) * s.scale;
        m.compose(new THREE.Vector3(), q, new THREE.Vector3(sc, sc, sc));
        inst.setMatrixAt(i, m);
      }
      inst.castShadow = true;
      g.add(inst);
      g.userData.seed = ci * 1.3;
      scene.add(g);
      clusters.push(g);
    });
    // Hanging leaves above the walk.
    for (let k = 0; k < 7; k++) {
      const g = new THREE.Group();
      const u = 0.28 + k * 0.05;
      const p = top.getPointAt(u);
      g.position.set(p.x + (rand() - 0.5) * 3, p.y + 4.2 + rand() * 1.5, p.z - 1.5 - rand() * 3);
      const inst = new THREE.InstancedMesh(blade, mat, 9);
      for (let i = 0; i < 9; i++) {
        q.setFromEuler(new THREE.Euler(Math.PI - 0.3 - rand() * 0.6, rand() * Math.PI * 2, 0, 'YXZ'));
        const sc = 0.8 + rand() * 0.7;
        m.compose(new THREE.Vector3((rand() - 0.5) * 0.6, 0, (rand() - 0.5) * 0.6), q, new THREE.Vector3(sc, sc, sc));
        inst.setMatrixAt(i, m);
      }
      g.add(inst);
      g.userData.seed = 10 + k;
      scene.add(g);
      clusters.push(g);
    }
  }

  // Warm light shafts.
  {
    const tex = shaftTexture();
    disposables.push(tex);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    [[-7, -6], [-1, -8], [5, -9], [11, -12], [-3, -3]].forEach(([x, z], i) => {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(2.2 + i * 0.4, 34), mat);
      shaft.position.set(x, 6, z);
      shaft.rotation.set(0, 0.35, -0.42);
      scene.add(shaft);
    });
  }

  // Drifting pollen.
  const dustCount = isSmall ? 220 : 420;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) dustPos.set([-12 + rand() * 24, -1.5 + rand() * 7, -6 + rand() * 12], i * 3);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustTex = dotTexture();
  disposables.push(dustTex);
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.06, map: dustTex, color: '#F7D58A', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  // ---------------------------------------------------------------- light
  scene.add(new THREE.HemisphereLight('#FFE9C4', PALETTE.fog, 0.85));
  const sun = new THREE.DirectionalLight('#FFD08A', 3.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isSmall ? 1024 : 2048, isSmall ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 0.5, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#A8E0B8', 1.5);
  rim.position.set(4, 5, -10);
  scene.add(rim);

  // ---------------------------------------------------------------- SPROUT
  let robot = buildSprout();
  scene.add(robot);

  // ---------------------------------------------------------------- captions and progress
  const captionEls = CAPTIONS.map((c) => {
    const el = document.createElement('div');
    el.className = 'caption';
    el.innerHTML = `<span class="caption-num">${c.num} /</span><strong>${c.title}</strong><span>${c.text}</span>`;
    captionsEl?.append(el);
    return el;
  });

  // ---------------------------------------------------------------- state
  const state = { p: reducedMotion ? REDUCED_P : 0, pTarget: reducedMotion ? REDUCED_P : 0, u: WALK_FROM, amount: 0, phase: 0, visible: false, dirty: true };
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let first = true;
  const tmp = { f: new THREE.Vector3(), r: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), v: new THREE.Vector3() };

  function readScroll() {
    if (reducedMotion) return;
    const rect = section.getBoundingClientRect();
    const span = rect.height - window.innerHeight;
    state.pTarget = span > 0 ? clamp01(-rect.top / span) : 0;
  }

  function place(dt, t) {
    const p = state.p;
    const u = WALK_FROM + (WALK_TO - WALK_FROM) * Math.min(1, p / 0.95);
    const prevU = state.u;
    state.u = u;
    const pos = top.getPointAt(u);
    const tan = top.getTangentAt(u);
    tmp.f.set(tan.x, 0, tan.z).normalize();
    tmp.r.crossVectors(tmp.f, tmp.up).normalize();

    const distance = (u - prevU) * pathLength;
    const speed = dt > 0 ? Math.abs(distance) / dt : 0;
    state.amount = reducedMotion ? 0 : damp(state.amount, Math.min(1, speed / 0.9), 6, dt);
    state.phase += (distance / STRIDE) * Math.PI * 2;
    const bob = applyGait(robot, state.phase, state.amount);
    const groundY = robot.userData.groundY;
    robot.position.copy(pos).setY(pos.y - groundY + bob);
    robot.rotation.set(Math.asin(-tan.y) * 0.6, Math.atan2(tmp.f.x, tmp.f.z), Math.sin(state.phase * 2) * 0.025 * state.amount, 'YXZ');
    idle(robot, t, Math.sin(state.phase * 2) * 0.06 * state.amount, !reducedMotion);

    const wide = camera.aspect > 1.25 ? 1 : 0;
    const kp = sampleKeys(p, 'pos', wide);
    const kl = sampleKeys(p, 'look', wide);
    const target = tmp.v.copy(robot.position).addScaledVector(tmp.r, kp[0]).addScaledVector(tmp.up, kp[1]).addScaledVector(tmp.f, kp[2]);
    const look = new THREE.Vector3().copy(robot.position).addScaledVector(tmp.r, kl[0]).addScaledVector(tmp.up, kl[1]).addScaledVector(tmp.f, kl[2]);
    // Portrait screens see less sideways, so the camera stands further back.
    if (camera.aspect < 1) target.sub(look).multiplyScalar(Math.pow(1 / camera.aspect, 0.75)).add(look);
    if (first || reducedMotion) { camPos.copy(target); camLook.copy(look); first = false; }
    const k = 1 - Math.exp(-7 * dt);
    camPos.lerp(target, k);
    camLook.lerp(look, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    sun.position.copy(robot.position).add(new THREE.Vector3(-5, 9, 4));
    sun.target.position.copy(robot.position);
  }

  function animateWorld(dt, t) {
    if (reducedMotion) return;
    clusters.forEach((g) => { g.rotation.z = Math.sin(t * 0.7 + g.userData.seed) * 0.05; g.rotation.x = Math.sin(t * 0.5 + g.userData.seed * 2) * 0.03; });
    const a = dustGeo.attributes.position;
    for (let i = 0; i < dustCount; i++) {
      let y = a.getY(i) + dt * (0.05 + (i % 7) * 0.012);
      if (y > 5.5) y = -1.5;
      a.setY(i, y);
      a.setX(i, a.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.04);
    }
    a.needsUpdate = true;
  }

  function updateOverlay() {
    const p = state.p;
    captionEls.forEach((el, i) => {
      const c = CAPTIONS[i];
      const fade = 0.04;
      const o = reducedMotion ? 1 : Math.min(clamp01((p - c.from) / fade + (c.from === 0 ? 1 : 0)), clamp01((c.to - p) / fade));
      el.style.opacity = o.toFixed(3);
      el.classList.toggle('is-on', o > 0.5);
    });
    if (progressEl) progressEl.style.setProperty('--p', p.toFixed(4));
  }

  return {
    renderer,
    get visible() { return state.visible; },
    set visible(v) { state.visible = v; state.dirty = true; },
    frame(dt, t) {
      if (!state.visible) return;
      fitToCanvas(renderer, camera);
      readScroll();
      state.p = reducedMotion ? REDUCED_P : damp(state.p, state.pTarget, 5, dt);
      if (reducedMotion && !state.dirty) return;
      place(dt, t);
      animateWorld(dt, t);
      updateOverlay();
      renderer.render(scene, camera);
      state.dirty = false;
    },
    invalidate() { state.dirty = true; },
    setModel(model) {
      scene.remove(robot);
      robot = model;
      scene.add(robot);
      state.dirty = true;
    },
    dispose() {
      renderer.dispose();
      disposables.forEach((d) => d.dispose());
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
    },
  };
}
