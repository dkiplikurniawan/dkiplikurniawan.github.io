// The hardware inspector: turn the glasses, explode them, see inside in X-ray, read each part.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PARTS } from './config.js';
import { buildGlasses } from './glassesModel.js';
import { createRenderer, addEnvironment, fitToCanvas, damp, easeInOutCubic } from './stage.js';

// Where the camera goes when a part is picked: azimuth (0 = front, + = wearer's left), elevation.
const VIEWS = {
  signCam: [-0.25, 0.4], innerCams: [2.7, 0.25], led: [0.55, 0.3], waveguide: [-0.45, 0.12], projector: [-1.15, 0.2],
  mics: [0.95, 0.75], speakers: [2.25, 0.5], board: [-1.5, 0.35], battery: [1.6, 0.3], flex: [-1.2, 0.45], frame: [-0.6, 0.28],
};
const HOME = [-0.62, 0.32];
const INSIDE = new Set(['board', 'battery', 'flex']);

export function createInspector({ canvas, labelsEl, panel, reducedMotion }) {
  const renderer = createRenderer(canvas, { alpha: true });
  if (!renderer) return null;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  addEnvironment(renderer, scene, 0.8);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);
  const g = buildGlasses();
  g.root.scale.setScalar(0.1);
  scene.add(g.root);

  const key = new THREE.DirectionalLight('#FFFFFF', 2.1);
  key.position.set(-3, 4, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#7FE7EC', 1.3);
  rim.position.set(3, 2, -4);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight('#E9EEF6', '#20242C', 0.5));

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.rotateSpeed = 0.7;
  const sph = new THREE.Spherical(4.1, Math.PI / 2 - HOME[1], HOME[0]);
  camera.position.setFromSpherical(sph);
  controls.update();

  const meshes = [];
  g.root.traverse((o) => { if (o.isMesh && !o.material.transparent) meshes.push(o); });
  const ray = new THREE.Raycaster();

  // ---------------------------------------------------------------- labels
  const labels = PARTS.map((p) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'tag';
    el.innerHTML = `<span class="tag-code">${p.code}</span><span class="tag-name">${p.name}</span>`;
    el.addEventListener('click', () => focus(p.key));
    labelsEl.append(el);
    return { part: p, el, world: new THREE.Vector3() };
  });

  // ---------------------------------------------------------------- panel
  const slider = panel.querySelector('#explode');
  const out = panel.querySelector('#explode-out');
  const list = panel.querySelector('#part-list');
  const detail = panel.querySelector('#part-detail');
  const viewBtns = [...panel.querySelectorAll('[data-view]')];
  const labelsToggle = panel.querySelector('#labels-toggle');
  PARTS.forEach((p) => {
    const li = document.createElement('li');
    li.innerHTML = `<button type="button" data-part="${p.key}"><span>${p.code}</span>${p.name}</button>`;
    li.firstChild.addEventListener('click', () => focus(p.key));
    list.append(li);
  });

  const state = { explode: 0, explodeTarget: 0, visible: false, dirty: true, focus: null, fly: null, t: 0, labelsOn: true, xray: false };
  slider.addEventListener('input', () => { state.explodeTarget = slider.value / 100; out.textContent = `${slider.value}%`; state.dirty = true; });
  viewBtns.forEach((b) => b.addEventListener('click', () => {
    const xray = b.dataset.view === 'xray';
    viewBtns.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    g.setXray(xray);
    state.xray = xray;
    state.dirty = true;
  }));
  labelsToggle.addEventListener('change', () => { state.labelsOn = labelsToggle.checked; labelsEl.hidden = !state.labelsOn; state.dirty = true; });
  controls.addEventListener('change', () => { state.dirty = true; });
  controls.addEventListener('start', () => { state.fly = null; });

  function focus(keyName) {
    const p = PARTS.find((x) => x.key === keyName);
    state.focus = keyName;
    Object.keys(g.levels).forEach((k) => { g.levels[k] = 0; });
    if (keyName in g.levels) g.levels[keyName] = 1;
    if (keyName === 'signCam') g.levels.led = 1;
    list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.part === keyName)));
    labels.forEach((l) => l.el.classList.toggle('is-focus', l.part.key === keyName));
    detail.innerHTML = `<p class="detail-code">${p.code}</p><h3>${p.name}</h3><p>${p.role}</p>`;
    if (INSIDE.has(keyName) && state.explodeTarget < 0.65) {
      state.explodeTarget = 0.7;
      slider.value = 70;
      out.textContent = '70%';
    }
    const [az, el] = VIEWS[keyName] || HOME;
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    let dTheta = az - from.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
    state.fly = { from, to: { theta: from.theta + dTheta, phi: Math.PI / 2 - el }, t: 0, dur: reducedMotion ? 0.001 : 1.1 };
    state.dirty = true;
  }

  function placeLabels() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const camPos = camera.position;
    labels.forEach((l) => {
      const part = g.parts[l.part.key];
      if (!part) { l.el.hidden = true; return; }
      part.anchor.getWorldPosition(l.world);
      const v = l.world.clone().project(camera);
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      const off = v.z > 1 || x < -40 || x > w + 40 || y < -20 || y > h + 20;
      l.el.hidden = off;
      if (off) return;
      // Fade labels whose anchor is hidden behind another part.
      const dir = l.world.clone().sub(camPos);
      const dist = dir.length();
      ray.set(camPos, dir.normalize());
      const hit = state.xray ? null : ray.intersectObjects(meshes, false)[0];
      const hidden = hit && hit.distance < dist - 0.06;
      l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      l.el.classList.toggle('is-behind', !!hidden && l.part.key !== state.focus);
    });
  }

  function frame(dt) {
    if (!state.visible) return;
    const resized = fitToCanvas(renderer, camera);
    state.t += dt;
    let active = resized || state.dirty;
    const e = damp(state.explode, state.explodeTarget, reducedMotion ? 60 : 6, dt);
    if (Math.abs(e - state.explode) > 1e-4) { state.explode = e; g.explode(easeInOutCubic(e)); active = true; }
    // Zoom out as it explodes so every part stays in frame; narrow screens need more room.
    const aspect = camera.aspect;
    const fit = (aspect < 1.2 ? Math.max(0.6, aspect * 0.78) : 1) / (1 + 0.45 * state.explode);
    if (Math.abs(camera.zoom - fit) > 1e-4) { camera.zoom = fit; camera.updateProjectionMatrix(); active = true; }
    if (state.fly) {
      const f = state.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const k = easeInOutCubic(f.t);
      const s = new THREE.Spherical(f.from.radius, f.from.phi + (f.to.phi - f.from.phi) * k, f.from.theta + (f.to.theta - f.from.theta) * k);
      camera.position.setFromSpherical(s).add(controls.target);
      if (f.t >= 1) state.fly = null;
      active = true;
    }
    if (controls.update()) active = true;
    if (state.focus || Object.values(g.levels).some((v) => v > 0)) { g.update(state.t); active = true; }
    if (!active) return;
    renderer.render(scene, camera);
    if (state.labelsOn) placeLabels();
    state.dirty = false;
  }

  g.explode(0);
  return {
    frame,
    reset() { state.explodeTarget = 0; slider.value = 0; out.textContent = '0%'; state.focus = null; focus('signCam'); },
    get visible() { return state.visible; },
    set visible(v) { state.visible = v; state.dirty = true; },
  };
}
