// Experience 1: SPROUT walks along a mossy branch while the page scrolls.
import * as THREE from 'three';
import { PALETTE, CAPTIONS, FOREST_BACKDROP } from './config.js';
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
  // Soft on all sides: bright along the middle of the beam, fading to nothing at its edges and ends.
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) {
    const v = y / 127;
    const along = Math.max(0, Math.sin(Math.PI * v)) ** 1.5;
    for (let x = 0; x < 64; x++) {
      const u = (x - 31.5) / 31.5;
      const a = Math.exp(-u * u * 4.5) * along;
      const i = (y * 64 + x) * 4;
      img.data[i] = 255; img.data[i + 1] = 222; img.data[i + 2] = 160; img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- real forest backdrop
// The photo is drawn on a sphere around the camera, untouched by tone mapping and fog, so it
// looks like the photo. A small copy of it lights the scene, and the 3D sun comes from the
// same direction as the sun in the photo.
function createSky(renderer, scene, isSmall, onChange) {
  const yaw = THREE.MathUtils.degToRad(FOREST_BACKDROP.yaw);
  const [sx, sy, sz] = FOREST_BACKDROP.sun;
  const sunDir = new THREE.Vector3(sx * Math.cos(yaw) - sz * Math.sin(yaw), sy, sx * Math.sin(yaw) + sz * Math.cos(yaw)).normalize();
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, yaw: { value: yaw }, sunDir: { value: sunDir } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float yaw; uniform vec3 sunDir; varying vec3 vDir;
      void main() {
        vec3 w = normalize(vDir);
        float c = cos(yaw), s = sin(yaw);
        vec3 d = vec3(c * w.x + s * w.z, w.y, -s * w.x + c * w.z);
        vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
        vec3 col = texture2D(map, uv).rgb;
        // Warm veil around the sun, like light scattering in the canopy and the lens.
        float a = max(dot(w, sunDir), 0.0);
        col += vec3(1.0, 0.84, 0.58) * (pow(a, 40.0) * 0.55 + pow(a, 6.0) * 0.16);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(90, 64, 32), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  const loader = new THREE.TextureLoader();
  let current = null;
  let envTarget = null;
  const show = (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.RepeatWrapping;
    if (current) current.dispose();
    current = tex;
    material.uniforms.map.value = tex;
    mesh.visible = true;
    scene.background = null;
    onChange();
  };
  const saveData = navigator.connection && navigator.connection.saveData;
  const bigScreen = Math.max(screen.width, screen.height) * Math.min(window.devicePixelRatio || 1, 2) > 1800;
  loader.load(FOREST_BACKDROP.small, (tex) => {
    show(tex);
    if (!isSmall && bigScreen && !saveData) loader.load(FOREST_BACKDROP.large, show);
  });
  loader.load(FOREST_BACKDROP.env, (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromEquirectangular(tex);
    pmrem.dispose();
    tex.dispose();
    scene.environment = envTarget.texture;
    scene.environmentRotation.set(0, -yaw, 0);
    scene.environmentIntensity = 0.45;
    onChange();
  });

  return {
    sunDir,
    follow(camera) { mesh.position.copy(camera.position); },
    dispose() { if (current) current.dispose(); if (envTarget) envTarget.dispose(); mesh.geometry.dispose(); material.dispose(); },
  };
}

// Turn a long light-shaft plane so it runs along `axis` and faces the camera.
const _basis = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
function faceAlong(mesh, axis, eye) {
  _z.subVectors(eye, mesh.position);
  _x.crossVectors(axis, _z).normalize();
  _z.crossVectors(_x, axis).normalize();
  mesh.quaternion.setFromRotationMatrix(_basis.makeBasis(_x, axis, _z));
}

export function createForest({ canvas, section, captionsEl, progressEl, reducedMotion }) {
  const isSmall = matchMedia('(max-width: 700px)').matches;
  const renderer = createRenderer(canvas, { maxDpr: isSmall ? 1.5 : 2 });
  if (!renderer) return null;
  renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.forest);
  scene.fog = new THREE.FogExp2(PALETTE.haze, 0.028);
  addEnvironment(renderer, scene, 0.35);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 140);
  const disposables = [];
  const rand = rng(20261219);
  const sky = createSky(renderer, scene, isSmall, () => { state.dirty = true; });
  disposables.push(sky);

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

  // Warm light shafts, slanted along the sun in the photo and turned to face the camera.
  const shafts = [];
  {
    const tex = shaftTexture();
    disposables.push(tex);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    [[-7, -6], [-1, -8], [5, -9], [11, -12], [-3, -3], [2, 4]].forEach(([x, z], i) => {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(3 + i * 0.6, 40), mat);
      shaft.position.set(x, 4, z);
      scene.add(shaft);
      shafts.push(shaft);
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
  scene.add(new THREE.HemisphereLight('#EEF3DC', '#4A5531', 0.35));
  const sun = new THREE.DirectionalLight('#FFE4BA', 3.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isSmall ? 1024 : 2048, isSmall ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 0.5, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  // Soft fill from the camera's side so SPROUT's face is not lost against the backlight.
  const fill = new THREE.DirectionalLight('#D8E6F2', 0.45);
  scene.add(fill, fill.target);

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

    sun.position.copy(robot.position).addScaledVector(sky.sunDir, 12);
    sun.target.position.copy(robot.position);
    fill.position.copy(camPos).addScaledVector(tmp.up, 3);
    fill.target.position.copy(robot.position);
    shafts.forEach((m) => faceAlong(m, sky.sunDir, camera.position));
    sky.follow(camera);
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
