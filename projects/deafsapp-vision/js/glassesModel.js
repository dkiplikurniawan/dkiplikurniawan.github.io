// DEAFSAPP Vision glasses: a procedural concept model in centimetres, built like real camera
// glasses. One curved acetate front, a hidden flex cable through each hinge, a main board in the
// right temple and a battery in the left, open-ear speakers under the temples, and a projector in
// the right end piece that feeds a waveguide in the right lens.
// Seen from the front (+z), the wearer's right side (display, main board) is on the left (-x).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE } from './config.js';

const WRAP = 0.02;           // how far the front curves back: z -= WRAP * x^2
const LENS_X = 3.4;
const LENS_Y = 0.1;
const FRONT_D = 0.5;         // front thickness

// ---------------------------------------------------------------- 2D outlines
const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
/** A polygon with each corner rounded by its own radius. */
function roundedPoly(path, pts, radii) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const a = unit(pts[(i - 1 + n) % n][0] - p[0], pts[(i - 1 + n) % n][1] - p[1]);
    const b = unit(pts[(i + 1) % n][0] - p[0], pts[(i + 1) % n][1] - p[1]);
    const r = radii[i];
    const pin = [p[0] + a[0] * r, p[1] + a[1] * r];
    const pout = [p[0] + b[0] * r, p[1] + b[1] * r];
    if (i === 0) path.moveTo(pin[0], pin[1]);
    else path.lineTo(pin[0], pin[1]);
    path.quadraticCurveTo(p[0], p[1], pout[0], pout[1]);
  }
  path.closePath();
  return path;
}
// A soft wayfarer lens: wider at the top, outer top corner tighter than the rest.
const LENS_PTS = [[-2.35, 1.55], [2.6, 2.0], [1.95, -1.75], [-2.0, -1.55]];
const LENS_R = [0.75, 0.6, 1.75, 1.55];
function lensPath(path, side, grow = 0) {
  const pts = LENS_PTS.map(([x, y]) => [side * x * (1 + grow) + side * LENS_X, y * (1 + grow) + LENS_Y]);
  if (side < 0) pts.reverse();
  const radii = side < 0 ? LENS_R.slice().reverse() : LENS_R;
  return roundedPoly(path, pts, radii.map((r) => r * (1 + grow)));
}
function frontShape() {
  // Brow rises toward the outer corners and dips a little over the bridge.
  const half = [[6.55, 2.85], [5.95, -2.05], [0.9, -1.85], [0.62, 0.45]];
  const pts = [[0, 2.45], ...half, [0, 0.75], ...half.slice().reverse().map(([x, y]) => [-x, y])];
  const radii = [2.4, 0.6, 2.1, 1.6, 0.22, 0.3, 0.22, 1.6, 2.1, 0.6];
  const s = roundedPoly(new THREE.Shape(), pts, radii);
  s.holes.push(lensPath(new THREE.Path(), 1), lensPath(new THREE.Path(), -1));
  return s;
}

/** Split long triangles so a bend stays smooth across a wide flat face. */
// Splits every edge longer than maxLen, until none is left. The choice depends only on the edge's
// length, so both triangles that share an edge split it at the same point and bending the result
// leaves no cracks. (TessellateModifier splits each triangle on its own and leaves T-junctions,
// which open into pinholes once the front is curved.)
function tessellate(geo, maxLen = 0.3) {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const attrs = Object.keys(src.attributes).map((name) => ({ name, size: src.attributes[name].itemSize, arr: Array.from(src.attributes[name].array) }));
  const pos = attrs.find((a) => a.name === 'position');
  const nor = attrs.find((a) => a.name === 'normal');
  const L2 = maxLen * maxLen;
  let tris = [];
  for (let t = 0; t < pos.arr.length / 9; t++) {
    tris.push([0, 1, 2].map((k) => attrs.map((a) => a.arr.slice((t * 3 + k) * a.size, (t * 3 + k + 1) * a.size))));
  }
  const pi = attrs.indexOf(pos);
  const ni = attrs.indexOf(nor);
  const long = (u, v) => { const a = u[pi]; const b = v[pi]; return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 > L2; };
  const mid = (u, v) => u.map((x, i) => {
    const m = x.map((val, j) => (val + v[i][j]) / 2);
    if (i === ni) { const l = Math.hypot(...m) || 1; return m.map((c) => c / l); }
    return m;
  });
  for (let pass = 0; pass < 40; pass++) {
    let changed = false;
    const next = [];
    for (const [a, b, c] of tris) {
      const s0 = long(a, b);
      const s1 = long(b, c);
      const s2 = long(c, a);
      const n = s0 + s1 + s2;
      if (n === 0) { next.push([a, b, c]); continue; }
      changed = true;
      if (n === 3) {
        const ab = mid(a, b); const bc = mid(b, c); const ca = mid(c, a);
        next.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
        continue;
      }
      // Rotate so that the split edges come first: one split → edge p0p1; two splits → p0p1 and p1p2.
      let p = [a, b, c];
      const sp = [s0, s1, s2];
      if (n === 1) { const k = sp.indexOf(true); p = [p[k], p[(k + 1) % 3], p[(k + 2) % 3]]; }
      else { const k = (sp.indexOf(false) + 1) % 3; p = [p[k], p[(k + 1) % 3], p[(k + 2) % 3]]; }
      const [p0, p1, p2] = p;
      const m01 = mid(p0, p1);
      if (n === 1) { next.push([p0, m01, p2], [m01, p1, p2]); continue; }
      const m12 = mid(p1, p2);
      next.push([m01, p1, m12], [p0, m01, m12], [p0, m12, p2]);
    }
    tris = next;
    if (!changed) break;
  }
  const out = new THREE.BufferGeometry();
  attrs.forEach((a, i) => {
    const arr = new Float32Array(tris.length * 3 * a.size);
    let o = 0;
    for (const tri of tris) for (const v of tri) { arr.set(v[i], o); o += a.size; }
    out.setAttribute(a.name, new THREE.BufferAttribute(arr, a.size));
  });
  return out;
}

/** Curve a flat front-space geometry around the face, moving normals with it. */
function wrap(geo, extra = null) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let dzdx = -2 * WRAP * x;
    let dzdy = 0;
    let dz = -WRAP * x * x;
    if (extra) { const e = extra(x, y); dz += e.dz; dzdx += e.dx; dzdy += e.dy; }
    pos.setZ(i, pos.getZ(i) + dz);
    if (nor) {
      v.set(nor.getX(i) - dzdx * nor.getZ(i), nor.getY(i) - dzdy * nor.getZ(i), nor.getZ(i)).normalize();
      nor.setXYZ(i, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  if (nor) nor.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}
const frontZ = (x) => -WRAP * x * x;

// ---------------------------------------------------------------- lofted temples and cables
/** Sweep a rounded-rectangle section along a curve. profile(t) -> { w, h }. */
function loft(curve, profile, { seg = 110, ring = 28, power = 3.2, side = new THREE.Vector3(1, 0, 0) } = {}) {
  const verts = [];
  const idx = [];
  const T = new THREE.Vector3();
  const S = new THREE.Vector3();
  const U = new THREE.Vector3();
  const P = new THREE.Vector3();
  const e = 2 / power;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    S.copy(side).addScaledVector(T, -T.dot(side)).normalize();
    U.crossVectors(S, T).normalize();
    const { w, h } = profile(t);
    for (let j = 0; j < ring; j++) {
      const a = (j / ring) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const cx = Math.sign(c) * Math.abs(c) ** e;
      const cy = Math.sign(s) * Math.abs(s) ** e;
      verts.push(P.x + S.x * cx * w / 2 + U.x * cy * h / 2, P.y + S.y * cx * w / 2 + U.y * cy * h / 2, P.z + S.z * cx * w / 2 + U.z * cy * h / 2);
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < ring; j++) {
      const a = i * ring + j;
      const b = i * ring + ((j + 1) % ring);
      const c = (i + 1) * ring + j;
      const d = (i + 1) * ring + ((j + 1) % ring);
      idx.push(a, c, b, b, c, d);
    }
  }
  // Caps: a centre point at each end.
  const capStart = verts.length / 3;
  curve.getPointAt(0, P); verts.push(P.x, P.y, P.z);
  const capEnd = capStart + 1;
  curve.getPointAt(1, P); verts.push(P.x, P.y, P.z);
  for (let j = 0; j < ring; j++) {
    idx.push(capStart, (j + 1) % ring, j);
    const base = seg * ring;
    idx.push(capEnd, base + j, base + ((j + 1) % ring));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
function templeProfile(t) {
  let h = 1.05 + (0.6 - 1.05) * smooth(0.42, 0.7, t);
  let w = 0.62 + (0.46 - 0.62) * smooth(0.42, 0.7, t);
  if (t > 0.965) { const k = Math.sqrt(Math.max(0.02, 1 - ((t - 0.965) / 0.035) ** 2)); h *= k; w *= k; }
  if (t < 0.01) { h *= 0.96; w *= 0.96; }
  return { w, h };
}
function templeCurve(s) {
  const P = (x, y, z) => new THREE.Vector3(s * x, y, z);
  return new THREE.CatmullRomCurve3([P(6.22, 1.62, -1.9), P(6.42, 1.68, -5.5), P(6.6, 1.66, -10.4), P(6.66, 1.46, -12.9), P(6.6, 0.6, -14.55), P(6.52, -0.3, -15.05)], false, 'centripetal');
}
/** Position and turn an object so its local z runs along the temple at t. */
const _T = new THREE.Vector3();
const _S = new THREE.Vector3();
const _U = new THREE.Vector3();
const _B = new THREE.Vector3();
const _M = new THREE.Matrix4();
/** Local x points outward (+x world), y up the temple's side, z toward the front of the temple. */
function along(obj, curve, t, ds = 0, du = 0) {
  curve.getPointAt(t, obj.position);
  curve.getTangentAt(t, _T);
  _S.set(1, 0, 0).addScaledVector(_T, -_T.x).normalize();
  _U.crossVectors(_S, _T).normalize();
  obj.position.addScaledVector(_S, ds).addScaledVector(_U, du);
  obj.quaternion.setFromRotationMatrix(_M.makeBasis(_S, _U, _B.copy(_T).negate()));
  return obj;
}

// ---------------------------------------------------------------- textures
function displayTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(92,225,230,0.12)';
  g.fillRect(0, 0, 256, 160);
  g.fillStyle = 'rgba(210,252,255,0.96)';
  [[22, 106, 150], [22, 128, 104]].forEach(([x, y, w]) => { g.beginPath(); g.roundRect(x, y, w, 10, 5); g.fill(); });
  g.strokeStyle = 'rgba(210,252,255,0.96)';
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath(); g.arc(204, 40, 12, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(204, 54); g.lineTo(204, 96); g.moveTo(204, 64); g.lineTo(182, 46); g.moveTo(204, 64); g.lineTo(230, 76); g.stroke();
  // The geometric waveguide's partial mirrors, faint vertical bands.
  g.fillStyle = 'rgba(160,240,245,0.10)';
  for (let x = 8; x < 256; x += 36) g.fillRect(x, 0, 2, 160);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function wordTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(205,210,218,0.9)';
  g.font = '600 40px "Outfit", "Helvetica Neue", Arial, sans-serif';
  g.textBaseline = 'middle';
  g.letterSpacing = '6px';
  g.fillText(text, 8, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- the model
export function buildGlasses({ tint = 0.5 } = {}) {
  const root = new THREE.Group();
  root.name = 'deafsapp_vision_glasses';
  const model = new THREE.Group();
  model.position.set(0, -0.6, 6.6);
  root.add(model);

  const mat = {
    acetate: new THREE.MeshPhysicalMaterial({ color: PALETTE.frame, roughness: 0.34, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.22, sheen: 0.2, sheenColor: new THREE.Color('#3A4250') }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#232A33', roughness: 0.03, metalness: 0.1, transparent: true, opacity: tint, depthWrite: false, clearcoat: 1, envMapIntensity: 1.8, specularIntensity: 1, side: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ color: '#A3A9B2', roughness: 0.22, metalness: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#06080B', roughness: 0.04, metalness: 0.4, clearcoat: 1 }),
    coating: new THREE.MeshStandardMaterial({ color: '#2B3A66', roughness: 0.08, metalness: 0.95 }),
    pcb: new THREE.MeshStandardMaterial({ color: '#0E3A2F', roughness: 0.55, metalness: 0.1 }),
    gold: new THREE.MeshStandardMaterial({ color: '#C9A227', roughness: 0.3, metalness: 1 }),
    can: new THREE.MeshStandardMaterial({ color: '#B9BEC6', roughness: 0.32, metalness: 1 }),
    chip: new THREE.MeshStandardMaterial({ color: '#141519', roughness: 0.4, metalness: 0.2 }),
    flex: new THREE.MeshStandardMaterial({ color: '#C27A2C', roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide }),
    pouch: new THREE.MeshStandardMaterial({ color: '#B4BBC6', roughness: 0.3, metalness: 0.75 }),
    label: new THREE.MeshStandardMaterial({ color: '#2F5D9E', roughness: 0.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#0B0C0F', roughness: 0.85 }),
    optic: new THREE.MeshPhysicalMaterial({ color: '#BFEAF2', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.55, clearcoat: 1 }),
    guide: new THREE.MeshPhysicalMaterial({ color: '#7FD9E6', roughness: 0.05, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
  };
  const glow = (color, base = '#101317') => new THREE.MeshStandardMaterial({ color: base, emissive: color, emissiveIntensity: 0, roughness: 0.35 });
  const fx = {
    camRing: glow(PALETTE.cyan),
    innerRing: glow(PALETTE.cyan),
    led: glow('#FFF1D0', '#2A2C30'),
    mic: glow(PALETTE.amber, '#050607'),
    imu: glow(PALETTE.cyan, '#141519'),
    soc: glow(PALETTE.cyan, '#141519'),
    proj: glow(PALETTE.cyan, '#141519'),
    grille: glow(PALETTE.amber, '#07080A'),
    beam: new THREE.MeshBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  };
  const shells = [mat.acetate];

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
    return a;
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

  // ---------------------------------------------------------------- front frame
  const frame = group('frame');
  {
    const geo = new THREE.ExtrudeGeometry(frontShape(), { depth: FRONT_D, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 5, curveSegments: 40 });
    geo.translate(0, 0, -FRONT_D / 2);
    add(frame, wrap(tessellate(geo)), mat.acetate);
    // End pieces: the corners that turn back to meet the temples.
    [-1, 1].forEach((s) => {
      const x = s * 6.05;
      const m = add(frame, new RoundedBoxGeometry(0.78, 1.5, 1.55, 4, 0.3), mat.acetate, [x, 1.62, frontZ(x) - 0.62], [0, s * 0.24, 0]);
      m.name = 'endpiece';
      // Hinge screw head, flush on the outside.
      add(frame, new THREE.CylinderGeometry(0.075, 0.075, 0.04, 16), mat.metal, [s * 6.45, 1.62, frontZ(x) - 1.12], [0, 0, Math.PI / 2]);
    });
    // Moulded nose pads.
    const pad = new THREE.SphereGeometry(0.34, 24, 16);
    pad.scale(0.42, 1, 0.75);
    [-1, 1].forEach((s) => add(frame, pad, mat.acetate, [s * 0.78, -0.55, -0.5], [0.15, 0, s * -0.38]));
    // Charging contacts under the bridge.
    [-0.16, 0.16].forEach((x) => add(frame, new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), mat.gold, [x, 0.84, -0.05]));
  }
  anchor('frame', frame, [5.4, -2.35, 0.1]);

  // ---------------------------------------------------------------- lenses and the display
  const lenses = group('lenses', model, [0, 0, 2.4]);
  [-1, 1].forEach((side) => {
    const g = new THREE.ExtrudeGeometry(lensPath(new THREE.Shape(), side, 0.035), { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 32 });
    g.translate(0, 0, -0.04);
    const cx = side * LENS_X;
    const lg = tessellate(g, 0.35);
    wrap(lg, (x, y) => {
      const dx = x - cx; const dy = y - LENS_Y;
      return { dz: -0.028 * (dx * dx + dy * dy), dx: -0.056 * dx, dy: -0.056 * dy };
    });
    const m = add(lenses, lg, mat.lens);
    m.castShadow = false;
    m.renderOrder = 3;
  });
  const waveguide = group('waveguide', model, [0, 0, 3.4]);
  const wgTex = displayTexture();
  const wgMat = new THREE.MeshBasicMaterial({ map: wgTex, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  {
    // Waveguide plate inside the right lens, with the eyebox (out-coupler) low and outside.
    const plate = tessellate(new THREE.ExtrudeGeometry(lensPath(new THREE.Shape(), -1, -0.06), { depth: 0.03, bevelEnabled: false, curveSegments: 32 }), 0.35);
    wrap(plate, (x, y) => { const dx = x + LENS_X; const dy = y - LENS_Y; return { dz: -0.028 * (dx * dx + dy * dy) - 0.06, dx: -0.056 * dx, dy: -0.056 * dy }; });
    const pm = add(waveguide, plate, mat.guide);
    pm.castShadow = false;
    pm.renderOrder = 2;
    const geo = roundedPoly(new THREE.Shape(), [[-1.25, 0.75], [1.25, 0.75], [1.25, -0.75], [-1.25, -0.75]], [0.22, 0.22, 0.22, 0.22]);
    let eg = new THREE.ShapeGeometry(geo, 6);
    const uv = eg.attributes.uv;
    const pos = eg.attributes.position;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 1 - (pos.getX(i) + 1.25) / 2.5, (pos.getY(i) + 0.75) / 1.5);
    eg.translate(-LENS_X - 0.35, -0.35, 0);
    eg = tessellate(eg, 0.3);
    wrap(eg, (x, y) => { const dx = x + LENS_X; const dy = y - LENS_Y; return { dz: -0.028 * (dx * dx + dy * dy) + 0.07, dx: 0, dy: 0 }; });
    const eye = new THREE.Mesh(eg, wgMat);
    eye.renderOrder = 4;
    waveguide.add(eye);
    // The light path: from the projector, along the top of the lens, down into the eyebox.
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(-5.85, 1.35, frontZ(5.85) - 0.2), new THREE.Vector3(-5.55, 1.05, frontZ(5.55) + 0.02), new THREE.Vector3(-4.6, 0.4, frontZ(4.6) + 0.04), new THREE.Vector3(-3.85, -0.2, frontZ(3.85) + 0.06)]);
    const beam = new THREE.Mesh(new THREE.TubeGeometry(path, 40, 0.02, 8, false), fx.beam);
    beam.renderOrder = 5;
    waveguide.add(beam);
  }
  anchor('waveguide', waveguide, [-LENS_X - 0.4, 0.55, frontZ(LENS_X) + 0.15]);

  const projector = group('projector', model, [-2.1, 0.7, 0.9]);
  {
    const x0 = -6.02;
    const z0 = frontZ(6.02) - 0.75;
    add(projector, new RoundedBoxGeometry(0.42, 0.5, 0.95, 2, 0.08), mat.chip, [x0, 1.3, z0 - 0.15]);            // housing
    add(projector, new THREE.BoxGeometry(0.3, 0.3, 0.12), fx.proj, [x0, 1.3, z0 - 0.68]);                         // RGB LED module
    add(projector, new THREE.BoxGeometry(0.26, 0.26, 0.26), mat.optic, [x0 + 0.02, 1.3, z0 + 0.32]);              // beam splitter cube
    add(projector, new THREE.BoxGeometry(0.05, 0.28, 0.28), mat.can, [x0 - 0.17, 1.3, z0 + 0.32]);               // LCoS panel
    add(projector, new THREE.BoxGeometry(0.3, 0.03, 0.36), mat.coating, [x0 + 0.12, 1.05, z0 + 0.55], [0.6, 0, 0.4]); // fold mirror
  }
  anchor('projector', projector, [-6.02, 1.75, frontZ(6.02) - 0.4]);

  // ---------------------------------------------------------------- cameras, light, front cable
  const signCam = group('signCam', model, [0, 1.6, 1.7]);
  {
    const z = 0.36;
    const disk = add(signCam, new THREE.CylinderGeometry(0.2, 0.2, 0.06, 40), mat.glass, [0, 1.72, z], [Math.PI / 2 + 0.5, 0, 0]);
    disk.name = 'camera-lens';
    add(signCam, new THREE.CylinderGeometry(0.12, 0.12, 0.065, 32), mat.coating, [0, 1.72, z + 0.005], [Math.PI / 2 + 0.5, 0, 0]);
    add(signCam, new THREE.TorusGeometry(0.235, 0.028, 10, 48), fx.camRing, [0, 1.72, z + 0.01], [0.5, 0, 0]);
    // Module behind it: a small board and the lens barrel, tilted down toward the hands.
    const mod = new THREE.Group();
    mod.position.set(0, 1.72, -0.05);
    mod.rotation.x = 0.5;
    signCam.add(mod);
    add(mod, new THREE.BoxGeometry(0.62, 0.62, 0.06), mat.pcb, [0, 0, -0.12]);
    add(mod, new THREE.CylinderGeometry(0.19, 0.21, 0.26, 24), mat.chip, [0, 0, 0.04], [Math.PI / 2, 0, 0]);
  }
  anchor('signCam', signCam, [0, 2.05, 0.35]);

  const innerCams = group('innerCams', model, [0, -0.4, -1.5]);
  [-1, 1].forEach((s) => {
    add(innerCams, new THREE.SphereGeometry(0.09, 16, 12), mat.glass, [s * 0.7, 0.42, -0.37]);
    add(innerCams, new THREE.TorusGeometry(0.11, 0.022, 8, 24), fx.innerRing, [s * 0.7, 0.42, -0.39]);
  });
  anchor('innerCams', innerCams, [0.7, 0.2, -0.3]);

  const led = group('led', model, [0.5, 0.6, 1.4]);
  add(led, new THREE.CylinderGeometry(0.07, 0.07, 0.04, 20), fx.led, [5.55, 2.28, frontZ(5.55) + 0.36], [Math.PI / 2 - 0.2, 0, 0]);
  anchor('led', led, [5.55, 2.4, frontZ(5.55) + 0.3]);

  const frontFlex = group('frontFlex', model, [0, 2.3, 0]);
  {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const x = -5.8 + (11.6 * i) / 16; pts.push(new THREE.Vector3(x, 2.3 + 0.0045 * x * x, frontZ(x) - 0.06)); }
    add(frontFlex, loft(new THREE.CatmullRomCurve3(pts), () => ({ w: 0.03, h: 0.3 }), { seg: 80, ring: 8, power: 6, side: new THREE.Vector3(0, 0, 1) }), mat.flex);
  }
  // Microphones: one under the bridge, more along the temples (added below).
  const micDots = [];
  micDots.push(add(frontFlex, new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12), fx.mic, [0.45, 0.86, 0.05]));

  // ---------------------------------------------------------------- temples
  const rings = [];
  [-1, 1].forEach((s) => {
    const side = s < 0 ? 'R' : 'L';
    const curve = templeCurve(s);
    const temple = group('temple' + side, model, [s * 3.2, 0, -0.5]);
    add(temple, loft(curve, templeProfile, { seg: 120, ring: 32 }), mat.acetate);
    // Hinge barrel.
    add(temple, new THREE.CylinderGeometry(0.1, 0.1, 1.0, 16), mat.metal, [s * 6.2, 1.62, -1.95]);
    // Speaker grille under the temple, in front of the ear.
    const grille = along(new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.04, 1.15, 2, 0.015), fx.grille), curve, 0.73, -s * 0.03, -templeProfile(0.73).h / 2 + 0.005);
    temple.add(grille);
    // Microphone ports along the top.
    [0.1, 0.3].forEach((t) => {
      const port = along(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12), fx.mic), curve, t, 0, templeProfile(t).h / 2 - 0.005);
      temple.add(port);
      micDots.push(port);
    });
    if (s > 0) {
      // Small engraved word on the outside of the left temple.
      const word = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.3), new THREE.MeshStandardMaterial({ map: wordTexture('DEAFSAPP'), transparent: true, roughness: 0.4, metalness: 0.6, depthWrite: false }));
      along(word, curve, 0.2, templeProfile(0.2).w / 2 + 0.012, 0);
      word.rotateY(Math.PI / 2);
      temple.add(word);
    } else {
      // Capture button on top of the right temple.
      const btn = along(new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.28, 4, 12), mat.metal), curve, 0.06, 0, templeProfile(0.06).h / 2);
      btn.rotateX(Math.PI / 2);
      temple.add(btn);
    }

    // Inside the temple: lifted out sideways and up when exploded.
    const inside = group('inside' + side, temple, [s * -1.5, 1.1, 0]);
    // Flex cable through the hinge, folded in a loop so it can bend with the temple.
    const hinge = group('hingeFlex' + side, model, [s * 1.6, 0.4, -0.2]);
    const hc = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 5.75, 1.6, frontZ(5.75) - 0.4), new THREE.Vector3(s * 6.05, 1.6, -1.55), new THREE.Vector3(s * 6.42, 1.6, -1.95), new THREE.Vector3(s * 6.2, 1.6, -2.35), new THREE.Vector3(s * 6.3, 1.6, -3.1)]);
    add(hinge, loft(hc, () => ({ w: 0.34, h: 0.025 }), { seg: 50, ring: 8, power: 6, side: new THREE.Vector3(0, 1, 0) }), mat.flex);
    if (s < 0) anchor('flex', hinge, [s * 6.42, 1.85, -1.95]);

    if (s < 0) {
      // Right temple: the main board with the processor, memory, radio and IMU.
      const board = along(new THREE.Group(), curve, 0.25);
      inside.add(board);
      add(board, new THREE.BoxGeometry(0.06, 0.72, 4.5), mat.pcb);
      add(board, new THREE.BoxGeometry(0.1, 0.5, 0.9), fx.soc, [-0.07, 0.02, 0.6]);            // processor under a shield can
      add(board, new THREE.BoxGeometry(0.105, 0.46, 0.86), mat.can, [-0.075, 0.02, 0.6]);
      add(board, new THREE.BoxGeometry(0.08, 0.34, 0.5), mat.chip, [-0.06, 0.06, -0.4]);       // flash and RAM
      add(board, new THREE.BoxGeometry(0.08, 0.3, 0.42), mat.can, [-0.06, 0.08, -1.2]);        // Wi-Fi and Bluetooth module
      add(board, new THREE.BoxGeometry(0.07, 0.18, 0.22), fx.imu, [-0.05, -0.18, 1.5]);        // IMU
      add(board, new THREE.BoxGeometry(0.07, 0.2, 0.3), mat.chip, [-0.05, -0.14, -1.85]);      // power management
      for (let k = 0; k < 6; k++) add(board, new THREE.BoxGeometry(0.02, 0.05, 0.12), mat.gold, [0.04, -0.3, -2.0 + k * 0.18]);
      anchor('board', board, [-0.1, 0.45, 0.6]);
      // Antenna strip and touch flex along the outer side.
      const ant = along(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 3.4), mat.gold), curve, 0.3, 0, 0.42);
      inside.add(ant);
      const touch = along(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.55, 3.0), mat.flex), curve, 0.28, s * 0.22, 0);
      inside.add(touch);
    } else {
      // Left temple: the battery, a charger and fuel-gauge board.
      const cell = along(new THREE.Group(), curve, 0.24);
      inside.add(cell);
      add(cell, new RoundedBoxGeometry(0.34, 0.78, 3.9, 3, 0.1), mat.pouch);
      add(cell, new THREE.BoxGeometry(0.35, 0.5, 1.6), mat.label, [0, 0, 0.4]);
      add(cell, new THREE.BoxGeometry(0.06, 0.6, 0.7), mat.pcb, [0, 0, -2.3]);
      add(cell, new THREE.BoxGeometry(0.08, 0.2, 0.25), mat.chip, [0.05, 0.1, -2.3]);
      anchor('battery', cell, [0.25, 0.5, 0.2]);
    }
    // Open-ear speaker in front of each ear.
    const spk = along(new THREE.Group(), curve, 0.73);
    inside.add(spk);
    add(spk, new RoundedBoxGeometry(0.34, 0.46, 1.1, 2, 0.08), mat.rubber);
    add(spk, new THREE.CylinderGeometry(0.17, 0.17, 0.02, 24), mat.can, [0, -0.235, 0], [0, 0, 0]);
    if (s < 0) anchor('speakers', spk, [0, -0.5, 0]);
    // Sound rings that spread down and out when the glasses speak.
    for (let k = 0; k < 3; k++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.42, 48), new THREE.MeshBasicMaterial({ color: PALETTE.amber, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      along(ring, curve, 0.73, 0, -templeProfile(0.73).h / 2 - 0.05);
      ring.rotateX(Math.PI / 2);
      ring.userData.phase = k / 3;
      ring.visible = false;
      temple.add(ring);
      rings.push(ring);
    }
    if (s > 0) anchor('mics', temple, [s * 6.5, 2.35, -4.2]);
  });

  // ---------------------------------------------------------------- activity
  const levels = { signCam: 0, innerCams: 0, led: 0, mics: 0, speakers: 0, board: 0, waveguide: 0, projector: 0 };
  function update(t) {
    const cam = levels.signCam;
    fx.camRing.emissiveIntensity = 0.12 + cam * (2.8 + 0.8 * Math.sin(t * 6));
    fx.innerRing.emissiveIntensity = 0.05 + levels.innerCams * 2.4;
    fx.led.emissiveIntensity = 0.04 + Math.max(levels.led, cam, levels.innerCams) * 3.4;
    fx.mic.emissiveIntensity = levels.mics * (2.2 + Math.sin(t * 9));
    fx.imu.emissiveIntensity = levels.board * (1.6 + 1.4 * Math.sin(t * 14));
    fx.soc.emissiveIntensity = levels.board * 1.2;
    fx.proj.emissiveIntensity = 0.06 + Math.max(levels.projector, levels.waveguide) * 3;
    fx.grille.emissiveIntensity = levels.speakers * 1.4;
    fx.beam.opacity = Math.max(levels.projector, levels.waveguide) * (0.3 + 0.12 * Math.sin(t * 7));
    wgMat.opacity = 0.06 + levels.waveguide * 0.86;
    rings.forEach((r) => {
      const ph = (t * 0.9 + r.userData.phase) % 1;
      r.scale.setScalar(1 + ph * 3);
      r.material.opacity = levels.speakers * (1 - ph) * 0.7;
      r.visible = levels.speakers > 0.01;
    });
  }

  /** 0 = assembled, 1 = fully exploded. */
  function explode(a) {
    movers.forEach((m) => { m.obj.position.copy(m.base).addScaledVector(m.dir, a); });
  }

  /** Shell turns see-through so the boards, battery and optics show. true/false, or 0..1. */
  let xrayWas = null;
  function setXray(on) {
    const a = typeof on === 'number' ? Math.min(1, Math.max(0, on)) : (on ? 1 : 0);
    const see = a > 0.01;
    shells.forEach((m) => {
      if (see !== xrayWas) { m.transparent = see; m.depthWrite = !see; m.needsUpdate = true; }
      m.opacity = 1 - 0.9 * a;
    });
    mat.lens.opacity = tint + (0.12 - tint) * a;
    xrayWas = see;
  }

  return {
    root, parts, levels, update, explode, setXray,
    dispose() { wgTex.dispose(); },
  };
}
