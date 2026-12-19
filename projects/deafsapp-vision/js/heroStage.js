// The hero: the glasses turning slowly, lighting up the parts each demo step uses.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildGlasses } from './glassesModel.js';
import { createRenderer, addEnvironment, fitToCanvas, damp } from './stage.js';

const BASE_AZ = -0.62;   // front-left: the display lens and a speaker face the camera
const BASE_EL = 0.2;
const DIST = 4.8;

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createHeroStage({ canvas, reducedMotion }) {
  const renderer = createRenderer(canvas, { alpha: true });
  if (!renderer) return null;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  addEnvironment(renderer, scene, 0.75);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 60);

  const g = buildGlasses();
  g.root.scale.setScalar(0.1);
  scene.add(g.root);

  const key = new THREE.DirectionalLight('#FFFFFF', 2.2);
  key.position.set(-2.5, 3, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.5, far: 12 });
  key.shadow.bias = -0.0005;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#7FE7EC', 1.6);
  rim.position.set(3, 1.5, -3);
  scene.add(rim);
  const fill = new THREE.DirectionalLight('#C9D3E3', 0.5);
  fill.position.set(2, -0.5, 3);
  scene.add(fill);

  const shadowTex = shadowTexture();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.42;
  scene.add(floor);

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.rotateSpeed = 0.6;
  controls.minPolarAngle = Math.PI * 0.28;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.target.set(0, 0, 0);
  const sph = new THREE.Spherical(DIST, Math.PI / 2 - BASE_EL, BASE_AZ);
  camera.position.setFromSpherical(sph);
  controls.update();

  const state = { visible: false, dirty: true, t: 0, idle: 99, targets: {}, dragging: false };
  controls.addEventListener('start', () => { state.dragging = true; state.idle = 0; });
  controls.addEventListener('end', () => { state.dragging = false; state.idle = 0; });
  controls.addEventListener('change', () => { state.dirty = true; });

  function frame(dt) {
    if (!state.visible) return;
    const resized = fitToCanvas(renderer, camera);
    // Put the glasses right of the text on wide screens.
    const w = renderer.domElement.clientWidth;
    const h = renderer.domElement.clientHeight;
    const wide = w > 900 && w / h > 1.1;
    if (wide) camera.setViewOffset(w, h, -w * 0.2, h * 0.09, w, h);
    else camera.clearViewOffset();
    camera.zoom = wide ? 1 : Math.min(1.2, (w / h) * 0.95);
    camera.updateProjectionMatrix();

    state.t += dt;
    state.idle += dt;
    let active = false;
    Object.keys(g.levels).forEach((k) => {
      const v = damp(g.levels[k], state.targets[k] || 0, 7, dt);
      if (Math.abs(v - g.levels[k]) > 1e-4 || v > 0.01) active = true;
      g.levels[k] = v;
    });
    if (!reducedMotion && !state.dragging && state.idle > 2.5) {
      sph.setFromVector3(camera.position);
      const want = BASE_AZ + Math.sin(state.t * 0.22) * 0.38;
      sph.theta = damp(sph.theta, want, 0.8, dt);
      sph.phi = damp(sph.phi, Math.PI / 2 - BASE_EL, 0.8, dt);
      camera.position.setFromSpherical(sph);
      active = true;
    }
    const moving = controls.update();
    if (!reducedMotion) g.root.position.y = Math.sin(state.t * 1.1) * 0.015;
    g.update(state.t);
    if (!(active || moving || resized || state.dirty || !reducedMotion)) return;
    renderer.render(scene, camera);
    state.dirty = false;
  }

  return {
    frame,
    /** Light up parts: an object of part keys to levels between 0 and 1. */
    setActive(targets) { state.targets = targets; state.dirty = true; },
    get visible() { return state.visible; },
    set visible(v) { state.visible = v; state.dirty = true; },
  };
}
