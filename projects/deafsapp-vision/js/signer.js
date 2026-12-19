// The 3D signer shown "in the lens": a light-drawn figure that plays a list of glosses.
// Its motion is illustrative only. A real signer must play motion recorded from Deaf signers.
import * as THREE from 'three';
import { PALETTE } from './config.js';
import { fitToCanvas, damp } from './stage.js';

const holoVert = `
varying vec3 vN; varying vec3 vV; varying float vY;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vY = (modelMatrix * vec4(position, 1.0)).y;
  gl_Position = projectionMatrix * mv;
}`;
const holoFrag = `
uniform vec3 color; uniform float time; uniform float base;
varying vec3 vN; varying vec3 vV; varying float vY;
void main() {
  float f = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.2);
  float scan = 0.88 + 0.12 * sin(vY * 70.0 - time * 5.0);
  vec3 c = color * (base + 1.05 * f) * scan;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

// Poses: shoulder [x forward(-)/back(+), z out, y twist], elbow flex (negative bends up),
// wrist [x, z], and curl per finger [thumb, index, middle, ring, little] (0 open, 1 closed).
const REST = { sh: [-0.12, 0.1, 0], el: -0.35, wr: [0, 0], curl: [0.3, 0.35, 0.35, 0.35, 0.35] };
const P = (sh, el, wr, curl) => ({ sh, el, wr, curl });
const POSES = {
  rest: { R: REST, L: REST, brow: 0, nod: 0 },
  TOTAL: { R: P([-0.95, 0.35, 0.5], -1.35, [0.2, 0.3], [0.2, 0, 0, 0, 0]), L: P([-0.95, 0.35, 0.5], -1.35, [0.2, 0.3], [0.2, 0, 0, 0, 0]), brow: 0, nod: 0.05 },
  '30-RIBU': { R: P([-1.25, 0.25, 0.2], -1.75, [0, 0], [0.9, 0, 0, 0, 1]), L: REST, brow: 0, nod: 0 },
  BAYAR: { R: P([-1.05, 0.15, 0.4], -0.9, [-0.6, 0], [0.1, 0, 0, 0, 0]), L: P([-0.75, 0.3, 0.6], -1.5, [-0.4, 0.2], [0.1, 0, 0, 0, 0]), brow: 0, nod: 0.1 },
  QRIS: { R: P([-1.1, 0.4, 0.1], -1.6, [0, -0.3], [0.7, 0.75, 0.75, 0.75, 0.75]), L: P([-0.7, 0.3, 0.5], -1.4, [0.3, 0], [0.1, 1, 1, 1, 1]), brow: 0.2, nod: 0 },
  '?': { R: P([-0.55, 0.55, 0.4], -1.2, [-1.0, 0.2], [0, 0, 0, 0, 0]), L: P([-0.55, 0.55, 0.4], -1.2, [-1.0, 0.2], [0, 0, 0, 0, 0]), brow: 1, nod: -0.12 },
};

function mirror(p) { return { sh: [p.sh[0], p.sh[1], p.sh[2]], el: p.el, wr: [p.wr[0], p.wr[1]], curl: p.curl.slice() }; }

export function createSigner({ canvas, reducedMotion }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 1.35, 5.3);
  camera.lookAt(0, 1.2, 0);

  const holo = (c = PALETTE.signer, base = 0.26) => new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color(c) }, time: { value: 0 }, base: { value: base } }, vertexShader: holoVert, fragmentShader: holoFrag, toneMapped: false });
  const body = holo();
  const bright = holo('#DFFCFF', 0.9);
  const mats = [body, bright];
  const mesh = (geo, m = body) => new THREE.Mesh(geo, m);

  const fig = new THREE.Group();
  scene.add(fig);
  const torso = mesh(new THREE.CapsuleGeometry(0.42, 0.75, 6, 20));
  torso.scale.set(1.22, 1, 0.62);
  torso.position.y = 0.85;
  fig.add(torso);
  const neck = mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.25, 12));
  neck.position.y = 1.55;
  fig.add(neck);
  const head = new THREE.Group();
  head.position.y = 1.62;
  fig.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.34, 28, 20));
  skull.scale.set(0.92, 1.08, 0.95);
  skull.position.y = 0.3;
  head.add(skull);
  const eyeGeo = new THREE.SphereGeometry(0.035, 10, 8);
  const brows = [];
  [-1, 1].forEach((s) => {
    const eye = mesh(eyeGeo, bright);
    eye.position.set(s * 0.12, 0.33, 0.3);
    head.add(eye);
    const brow = mesh(new THREE.BoxGeometry(0.13, 0.025, 0.03), bright);
    brow.position.set(s * 0.12, 0.42, 0.29);
    brow.userData.s = s;
    head.add(brow);
    brows.push(brow);
  });
  const mouth = mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16, Math.PI), bright);
  mouth.position.set(0, 0.2, 0.31);
  mouth.rotation.z = Math.PI;
  head.add(mouth);

  // Arms: shoulder -> upper arm -> elbow -> forearm -> wrist -> hand with fingers.
  const U = 0.6;
  const F = 0.55;
  function arm(s) {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.5, 1.32, 0);
    shoulder.rotation.order = 'YZX';
    fig.add(shoulder);
    const ball = mesh(new THREE.SphereGeometry(0.12, 14, 10));
    shoulder.add(ball);
    const upper = mesh(new THREE.CapsuleGeometry(0.09, U - 0.12, 4, 12));
    upper.position.y = -U / 2;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -U;
    shoulder.add(elbow);
    const fore = mesh(new THREE.CapsuleGeometry(0.08, F - 0.12, 4, 12));
    fore.position.y = -F / 2;
    elbow.add(fore);
    const wrist = new THREE.Group();
    wrist.position.y = -F;
    wrist.rotation.order = 'XZY';
    elbow.add(wrist);
    const palm = mesh(new THREE.BoxGeometry(0.2, 0.22, 0.07));
    palm.position.y = -0.12;
    wrist.add(palm);
    const fingers = [];
    // Thumb, then index to little finger.
    const tg = new THREE.Group();
    tg.position.set(s * -0.1, -0.08, 0.02);
    tg.rotation.z = s * -0.6;
    wrist.add(tg);
    const thumb = mesh(new THREE.CapsuleGeometry(0.028, 0.1, 3, 8), bright);
    thumb.position.y = -0.07;
    tg.add(thumb);
    fingers.push(tg);
    [-0.075, -0.025, 0.025, 0.075].forEach((fx, i) => {
      const g = new THREE.Group();
      g.position.set(s * fx, -0.23, 0);
      wrist.add(g);
      const len = [0.15, 0.17, 0.155, 0.12][i];
      const f = mesh(new THREE.CapsuleGeometry(0.022, len, 3, 8), bright);
      f.position.y = -len / 2 - 0.02;
      g.add(f);
      fingers.push(g);
    });
    return { s, shoulder, elbow, wrist, fingers, cur: JSON.parse(JSON.stringify(REST)) };
  }
  const arms = { R: arm(-1), L: arm(1) }; // the figure's right arm is on the viewer's left
  const state = { brow: 0, nod: 0, queue: [], seqT: 0, playing: false, visible: false, dirty: true, t: 0 };

  function apply(a, p) {
    const s = a.s;
    a.shoulder.rotation.set(p.sh[0], s * -p.sh[2] * -1, s * p.sh[1]);
    a.elbow.rotation.x = p.el;
    a.wrist.rotation.x = p.wr[0];
    a.wrist.rotation.z = s * p.wr[1];
    a.fingers.forEach((f, i) => {
      if (i === 0) f.rotation.x = -p.curl[0] * 0.9;
      else f.rotation.x = -p.curl[i] * 1.5;
    });
  }
  const lerpPose = (a, b, k) => ({
    sh: a.sh.map((v, i) => v + (b.sh[i] - v) * k),
    el: a.el + (b.el - a.el) * k,
    wr: a.wr.map((v, i) => v + (b.wr[i] - v) * k),
    curl: a.curl.map((v, i) => v + (b.curl[i] - v) * k),
  });

  /** Play glosses one after another (about 0.8 s each), then return to rest. */
  function play(glosses, { hold = 0.8 } = {}) {
    state.queue = glosses.map((g) => POSES[g] || POSES.rest).concat([POSES.rest]);
    state.hold = hold;
    state.seqT = 0;
    state.playing = true;
    state.dirty = true;
  }
  function stop() { state.playing = false; state.queue = []; state.dirty = true; }
  function pose(name) {
    const p = POSES[name] || POSES.rest;
    arms.R.cur = mirror(p.R); arms.L.cur = mirror(p.L);
    state.brow = p.brow; state.nod = p.nod;
    apply(arms.R, arms.R.cur); apply(arms.L, arms.L.cur);
    state.dirty = true;
  }

  function frame(dt) {
    if (!state.visible) return;
    const resized = fitToCanvas(renderer, camera);
    state.t += dt;
    let target = POSES.rest;
    if (state.playing && state.queue.length) {
      state.seqT += dt;
      const idx = Math.min(state.queue.length - 1, Math.floor(state.seqT / state.hold));
      target = state.queue[idx];
      if (state.seqT > state.hold * (state.queue.length + 0.5)) state.playing = false;
    }
    if (!reducedMotion || state.playing) {
      const k = 1 - Math.exp(-9 * dt);
      ['R', 'L'].forEach((side) => {
        const a = arms[side];
        a.cur = lerpPose(a.cur, target[side], k);
        apply(a, a.cur);
      });
      state.brow = damp(state.brow, target.brow, 8, dt);
      state.nod = damp(state.nod, target.nod, 6, dt);
      fig.rotation.y = Math.sin(state.t * 0.6) * 0.06;
      fig.position.y = Math.sin(state.t * 1.4) * 0.012;
    } else if (!state.dirty && !resized) {
      return;
    }
    brows.forEach((b) => { b.position.y = 0.42 + state.brow * 0.05; b.rotation.z = b.userData.s * state.brow * 0.18; });
    head.rotation.x = state.nod;
    mats.forEach((m) => { m.uniforms.time.value = state.t; });
    renderer.render(scene, camera);
    state.dirty = false;
  }

  return {
    play, stop, pose, frame,
    get visible() { return state.visible; },
    set visible(v) { state.visible = v; state.dirty = true; },
  };
}
