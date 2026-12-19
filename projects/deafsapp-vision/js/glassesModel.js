// A procedural concept model of the DEAFSAPP Vision glasses, built in centimetres.
// Seen from the front (+z), the wearer's right lens (the one with the display) is on the left (-x).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE } from './config.js';

const LENS_W = 5.0;
const LENS_H = 3.8;
const LENS_X = 3.35;
const RIM = 0.42;
const RIM_D = 0.55;
const R_TOP = 0.95;
const R_BOT = 1.6;
const BROW_Y = LENS_H / 2 + RIM - 0.18;
const HINGE_X = LENS_X + LENS_W / 2 + RIM + 0.35;
const TEMPLE_Y = 1.75;

/** A rounded rectangle with a tighter radius on top than at the bottom (a soft wayfarer shape). */
function lensOutline(path, w, h, rt, rb) {
  const x0 = -w / 2; const x1 = w / 2; const y0 = -h / 2; const y1 = h / 2;
  path.moveTo(x0 + rb, y0);
  path.lineTo(x1 - rb, y0);
  path.quadraticCurveTo(x1, y0, x1, y0 + rb);
  path.lineTo(x1, y1 - rt);
  path.quadraticCurveTo(x1, y1, x1 - rt, y1);
  path.lineTo(x0 + rt, y1);
  path.quadraticCurveTo(x0, y1, x0, y1 - rt);
  path.lineTo(x0, y0 + rb);
  path.quadraticCurveTo(x0, y0, x0 + rb, y0);
  return path;
}

function templeShape() {
  // Side profile along the temple (u = distance back from the hinge, v = height).
  const s = new THREE.Shape();
  s.moveTo(0, 0.5);
  s.lineTo(8.6, 0.5);
  s.quadraticCurveTo(10.4, 0.5, 11.8, 0.3);
  s.quadraticCurveTo(13.3, 0.1, 14.2, -1.25);
  s.quadraticCurveTo(14.45, -1.75, 13.95, -1.78);
  s.quadraticCurveTo(13.1, -0.45, 11.8, -0.17);
  s.quadraticCurveTo(10.4, -0.15, 8.6, -0.55);
  s.lineTo(0, -0.55);
  s.lineTo(0, 0.5);
  return s;
}

/** Waveguide content: faint caption lines and a tiny signer, as the light would look from outside. */
function displayTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 144;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(92,225,230,0.18)';
  g.fillRect(0, 0, 256, 144);
  g.fillStyle = 'rgba(200,250,252,0.95)';
  [[18, 96, 150], [18, 116, 110]].forEach(([x, y, w]) => { g.beginPath(); g.roundRect(x, y, w, 9, 4); g.fill(); });
  g.strokeStyle = 'rgba(200,250,252,0.95)';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath(); g.arc(205, 38, 11, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(205, 50); g.lineTo(205, 92); g.moveTo(205, 60); g.lineTo(186, 44); g.moveTo(205, 60); g.lineTo(228, 70); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildGlasses() {
  const root = new THREE.Group();
  root.name = 'deafsapp_vision_glasses';
  const model = new THREE.Group();
  model.position.set(0, -0.35, 5.2); // turn around the visual middle, not the hinge line
  root.add(model);

  const mat = {
    frame: new THREE.MeshPhysicalMaterial({ color: PALETTE.frame, roughness: 0.42, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.35 }),
    metal: new THREE.MeshStandardMaterial({ color: PALETTE.metal, roughness: 0.3, metalness: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({ color: PALETTE.glass, roughness: 0.08, metalness: 0.3, clearcoat: 1 }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#A9BCD0', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, clearcoat: 1, side: THREE.DoubleSide }),
    board: new THREE.MeshStandardMaterial({ color: PALETTE.board, roughness: 0.6 }),
    chip: new THREE.MeshStandardMaterial({ color: PALETTE.chip, roughness: 0.4, metalness: 0.4 }),
    battery: new THREE.MeshStandardMaterial({ color: PALETTE.battery, roughness: 0.35, metalness: 0.7 }),
    grille: new THREE.MeshStandardMaterial({ color: '#0D0F13', roughness: 0.7 }),
  };
  const glow = (color) => new THREE.MeshStandardMaterial({ color: '#111418', emissive: color, emissiveIntensity: 0, roughness: 0.4 });
  const fx = {
    camRing: glow(PALETTE.cyan),
    innerRing: glow(PALETTE.cyan),
    led: glow('#FFF1D0'),
    mic: glow(PALETTE.amber),
    imu: glow(PALETTE.cyan),
    proj: glow(PALETTE.cyan),
    speaker: glow(PALETTE.amber),
  };

  const movers = [];
  const parts = {};
  const group = (name, parent = model, dir = null) => {
    const g = new THREE.Group();
    g.name = name;
    parent.add(g);
    if (dir) movers.push({ obj: g, base: new THREE.Vector3(), dir: new THREE.Vector3(...dir) });
    return g;
  };
  const anchor = (key, parent, pos) => {
    const a = new THREE.Object3D();
    a.position.set(...pos);
    parent.add(a);
    parts[key] = { key, anchor: a };
  };
  const add = (g, geo, material, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // ---------------------------------------------------------------- frame front and hinges
  const frame = group('frame');
  {
    const outer = lensOutline(new THREE.Shape(), LENS_W + 2 * RIM, LENS_H + 2 * RIM, R_TOP + RIM, R_BOT + RIM);
    outer.holes.push(lensOutline(new THREE.Path(), LENS_W, LENS_H, R_TOP, R_BOT));
    const rimGeo = new THREE.ExtrudeGeometry(outer, { depth: RIM_D, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 24 });
    rimGeo.translate(0, 0, -RIM_D / 2);
    add(frame, rimGeo, mat.frame, [-LENS_X, 0, 0]);
    add(frame, rimGeo, mat.frame, [LENS_X, 0, 0]);
    add(frame, new RoundedBoxGeometry(2 * HINGE_X - 0.2, 0.62, 0.7, 3, 0.22), mat.frame, [0, BROW_Y, 0.02]);
    const pad = new THREE.SphereGeometry(0.32, 20, 12);
    pad.scale(0.45, 1, 0.8);
    add(frame, pad, mat.frame, [-1.05, -0.55, -0.45], [0, 0, 0.35]);
    add(frame, pad, mat.frame, [1.05, -0.55, -0.45], [0, 0, -0.35]);
  }
  anchor('frame', frame, [LENS_X + 1.4, -LENS_H / 2 - RIM, 0.2]);
  [-1, 1].forEach((s) => {
    const h = group(s < 0 ? 'hingeR' : 'hingeL', model, [s * 1.1, 0, 0]);
    add(h, new RoundedBoxGeometry(0.75, 1.05, 1.3, 2, 0.22), mat.frame, [s * HINGE_X, BROW_Y - 0.15, -0.45]);
    add(h, new THREE.CylinderGeometry(0.07, 0.07, 1.1, 12), mat.metal, [s * HINGE_X, BROW_Y - 0.15, -1.05]);
  });

  // ---------------------------------------------------------------- temples, with the parts that live in them
  const tGeo = new THREE.ExtrudeGeometry(templeShape(), { depth: 0.5, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2, curveSegments: 24 });
  tGeo.translate(0, 0, -0.25);
  tGeo.rotateY(Math.PI / 2); // length runs toward -z, thickness along x
  const micDots = [];
  const rings = [];
  [-1, 1].forEach((s) => {
    const side = s < 0 ? 'R' : 'L';
    const x = s * HINGE_X;
    const temple = group('temple' + side, model, [s * 2.6, 0, -0.6]);
    add(temple, tGeo, mat.frame, [x, TEMPLE_Y, -1.05]);

    const mics = group('mics' + side, temple, [0, 1.0, 0]);
    [-2.0, -4.2, -6.4].forEach((z) => micDots.push(add(mics, new THREE.CylinderGeometry(0.075, 0.075, 0.06, 14), fx.mic, [x, TEMPLE_Y + 0.56, z])));
    if (s > 0) anchor('mics', mics, [x, TEMPLE_Y + 0.7, -4.2]);

    const spk = group('speakers' + side, temple, [-s * 0.9, -0.3, 0]);
    add(spk, new RoundedBoxGeometry(0.06, 0.5, 1.8, 2, 0.03), fx.speaker, [x - s * 0.36, TEMPLE_Y - 0.02, -10.2]);
    for (let k = 0; k < 3; k++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 48), new THREE.MeshBasicMaterial({ color: PALETTE.amber, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      ring.position.set(x + s * 0.4, TEMPLE_Y - 0.02, -10.2);
      ring.rotation.y = Math.PI / 2;
      ring.userData.phase = k / 3;
      ring.visible = false;
      spk.add(ring);
      rings.push(ring);
    }
    if (s < 0) anchor('speakers', spk, [x - s * 0.2, TEMPLE_Y - 0.4, -10.2]);

    const board = group('board' + side, temple, [0, -2.3, 0]);
    const len = s < 0 ? 5.6 : 4.2;
    const z = -1.9 - len / 2;
    add(board, new THREE.BoxGeometry(0.08, 0.6, len), mat.board, [x, TEMPLE_Y - 0.02, z]);
    add(board, new THREE.BoxGeometry(0.14, 0.34, 0.9), mat.chip, [x + s * 0.06, TEMPLE_Y, z + len * 0.22]);
    add(board, new THREE.BoxGeometry(0.14, 0.22, 0.4), mat.chip, [x + s * 0.06, TEMPLE_Y + 0.05, z - len * 0.25]);
    if (s < 0) {
      add(board, new THREE.BoxGeometry(0.15, 0.2, 0.28), fx.imu, [x - 0.07, TEMPLE_Y - 0.08, -3.1]);
      anchor('board', board, [x, TEMPLE_Y - 0.45, -4.6]);
    }

    const battery = group('battery' + side, temple, [0, -3.3, 0]);
    add(battery, new THREE.CapsuleGeometry(0.17, 1.5, 6, 16), mat.battery, [x, TEMPLE_Y + 0.02, -10.95], [Math.PI / 2, 0, 0]);
    if (s > 0) anchor('battery', battery, [x, TEMPLE_Y - 0.25, -11]);
  });

  // ---------------------------------------------------------------- lenses and the display
  const lenses = group('lenses', model, [0, 0, 2.6]);
  {
    const lensGeo = new THREE.ShapeGeometry(lensOutline(new THREE.Shape(), LENS_W + 0.12, LENS_H + 0.12, R_TOP, R_BOT), 24);
    add(lenses, lensGeo, mat.lens, [-LENS_X, 0, 0.02]).castShadow = false;
    add(lenses, lensGeo, mat.lens, [LENS_X, 0, 0.02]).castShadow = false;
  }
  const waveguide = group('waveguide', model, [0, 0, 3.4]);
  const wgTex = displayTexture();
  const wgMat = new THREE.MeshBasicMaterial({ map: wgTex, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  {
    const geo = new THREE.ShapeGeometry(lensOutline(new THREE.Shape(), 2.7, 1.55, 0.25, 0.25), 8);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const uv = geo.attributes.uv;
    const pos = geo.attributes.position;
    // Mapped mirrored: from the front we see the back of the picture the wearer sees.
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 1 - (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
    const patch = new THREE.Mesh(geo, wgMat);
    patch.position.set(-LENS_X + 0.45, 0.35, 0.06);
    patch.renderOrder = 2;
    waveguide.add(patch);
    add(waveguide, new THREE.BoxGeometry(0.12, 1.4, 0.05), fx.proj, [-LENS_X - LENS_W / 2 + 0.25, 0.35, 0.05]);
  }
  anchor('waveguide', waveguide, [-LENS_X + 0.45, 1.25, 0.1]);
  const projector = group('projector', model, [-1.8, -0.5, 0]);
  add(projector, new RoundedBoxGeometry(0.7, 0.62, 1.25, 2, 0.15), mat.frame, [-HINGE_X + 0.55, BROW_Y - 0.85, -0.5]);
  add(projector, new THREE.BoxGeometry(0.42, 0.3, 0.05), fx.proj, [-HINGE_X + 0.55, BROW_Y - 0.85, 0.13]);
  anchor('projector', projector, [-HINGE_X + 0.55, BROW_Y - 1.2, 0]);

  // ---------------------------------------------------------------- cameras and the privacy light
  const signCam = group('signCam', model, [0, 1.6, 1.4]);
  {
    const housing = new THREE.Group();
    housing.position.set(0, BROW_Y - 0.15, 0.32);
    housing.rotation.x = 0.38; // tilted down toward the hands
    signCam.add(housing);
    add(housing, new RoundedBoxGeometry(1.55, 0.95, 0.7, 3, 0.25), mat.frame);
    add(housing, new THREE.CylinderGeometry(0.27, 0.27, 0.12, 32), mat.glass, [0, -0.02, 0.36], [Math.PI / 2, 0, 0]);
    add(housing, new THREE.TorusGeometry(0.34, 0.04, 10, 40), fx.camRing, [0, -0.02, 0.37]);
    add(housing, new THREE.CylinderGeometry(0.06, 0.06, 0.08, 12), mat.grille, [0.52, -0.05, 0.36], [Math.PI / 2, 0, 0]);
  }
  anchor('signCam', signCam, [0, BROW_Y + 0.45, 0.5]);
  const innerCams = group('innerCams', model, [0, -0.6, -1.6]);
  [-1, 1].forEach((s) => {
    add(innerCams, new THREE.SphereGeometry(0.13, 16, 12), mat.glass, [s * 1.55, -1.55, -0.32]);
    add(innerCams, new THREE.TorusGeometry(0.16, 0.03, 8, 24), fx.innerRing, [s * 1.55, -1.55, -0.38]);
  });
  anchor('innerCams', innerCams, [1.55, -1.75, -0.35]);
  const led = group('led', model, [0.4, 0.6, 1.4]);
  add(led, new THREE.SphereGeometry(0.1, 16, 12), fx.led, [HINGE_X - 0.85, BROW_Y + 0.05, 0.38]);
  anchor('led', led, [HINGE_X - 0.85, BROW_Y + 0.15, 0.4]);

  // ---------------------------------------------------------------- activity
  const levels = { signCam: 0, innerCams: 0, led: 0, mics: 0, speakers: 0, board: 0, waveguide: 0, projector: 0 };
  function update(t) {
    const cam = levels.signCam;
    fx.camRing.emissiveIntensity = 0.15 + cam * (2.6 + 0.8 * Math.sin(t * 6));
    fx.innerRing.emissiveIntensity = 0.08 + levels.innerCams * 2.2;
    fx.led.emissiveIntensity = 0.05 + Math.max(levels.led, cam, levels.innerCams) * 3.2;
    fx.mic.emissiveIntensity = levels.mics * 3;
    micDots.forEach((m, i) => { const k = 1 + levels.mics * (0.35 + 0.35 * Math.sin(t * 9 + i * 1.7)); m.scale.set(k, 1, k); });
    fx.imu.emissiveIntensity = levels.board * (1.6 + 1.4 * Math.sin(t * 14));
    fx.proj.emissiveIntensity = 0.1 + Math.max(levels.projector, levels.waveguide) * 2.6;
    fx.speaker.emissiveIntensity = levels.speakers * 1.6;
    wgMat.opacity = 0.08 + levels.waveguide * 0.82;
    rings.forEach((r) => {
      const ph = (t * 0.9 + r.userData.phase) % 1;
      r.scale.setScalar(1 + ph * 3.2);
      r.material.opacity = levels.speakers * (1 - ph) * 0.75;
      r.visible = levels.speakers > 0.01;
    });
  }

  /** 0 = assembled, 1 = fully exploded. */
  function explode(a) {
    movers.forEach((m) => { m.obj.position.copy(m.base).addScaledVector(m.dir, a); });
  }

  /** Shell materials turn see-through in X-ray mode so the boards and batteries show. */
  function setXray(on) {
    [mat.frame, mat.metal].forEach((m) => {
      m.transparent = on;
      m.opacity = on ? 0.14 : 1;
      m.depthWrite = !on;
      m.needsUpdate = true;
    });
  }

  return { root, parts, levels, update, explode, setXray, dispose() { wgTex.dispose(); } };
}
