// SPROUT, built from primitives so the page renders with no model file.
// Every sub-assembly is a named THREE.Group with its own origin, an explode offset (in its parent's
// space) and a small clearance rotation. A Blender export with the same object names can replace
// this model later: see adoptGLB() at the bottom and GLB in config.js.

import * as THREE from 'three';
import { PALETTE } from './config.js';

/** Number of legs. 4 matches the concept render; 3 builds a tripod with a wave gait. */
export const LEG_COUNT = 4;

const R = 1;                    // body radius, the unit of the whole model
const T = 0.05;                 // shell wall thickness
const SEAM_TOP = -0.08;         // dome / chassis seam height
const SEAM_BOTTOM = -0.58;      // chassis / base seam height
const GAP = 0.012;              // visible gap at each seam

const legAngles = (n) => (n === 3
  ? [Math.PI / 3, Math.PI, -Math.PI / 3]                                   // front-right, back, front-left
  : [-0.7, 0.7, Math.PI - 0.7, -(Math.PI - 0.7)]);                         // FL, FR, BR, BL (angle from +Z toward +X)

// Explode settings for every named part. offset is in the parent's space, rot is the clearance tilt.
export const PART_DEFS = {
  sprout_antenna:          { offset: [0, 1.9, 0], rot: [0, 0, 0.22], delay: 0.0 },
  upper_dome:              { offset: [0, 1.15, 0], rot: [0.1, 0.3, 0], delay: 0.04 },
  amethyst_lenses:         { offset: [0, 1.15, 1.0], rot: [0, 0, 0], delay: 0.1 },
  lens_left:               { offset: [-0.16, 0, 0.12], rot: [0, -0.3, 0], delay: 0.2 },
  lens_right:              { offset: [0.16, 0, 0.12], rot: [0, 0.3, 0], delay: 0.2 },
  central_axis_pin:        { offset: [0, 0.55, 0], rot: [0, 0, 0], delay: 0.14 },
  joint_ports:             { offset: [0, 0, 0], rot: [0, 0, 0], delay: 0 },
  joint_port_left:         { offset: [-0.8, 0, 0], rot: [0, 0, 0.3], delay: 0.18 },
  joint_port_right:        { offset: [0.8, 0, 0], rot: [0, 0, -0.3], delay: 0.18 },
  mid_section_chassis:     { offset: [0, 0, 0], rot: [0, 0, 0], delay: 0 },
  internal_arduino_mounts: { offset: [0, 0.16, 0], rot: [0, 0, 0], delay: 0.3 },
  arduino_nano:            { offset: [0, 0.5, 0], rot: [0.12, 0, 0], delay: 0.26 },
  battery_holder:          { offset: [0, 0.62, 0.35], rot: [0, 0.35, 0], delay: 0.28 },
  wiring_harness:          { offset: [0, 0.08, 0], rot: [0, 0, 0], delay: 0.3 },
  lower_base:              { offset: [0, -0.85, 0], rot: [0, -0.2, 0], delay: 0.06 },
  micro_servo_mounts:      { offset: [0, 0.32, 0], rot: [0, 0, 0], delay: 0.32 },
  leg_assemblies:          { offset: [0, 0, 0], rot: [0, 0, 0], delay: 0 },
};

/** Shared materials, created once per scene. kind: shell | internal | lens | glow */
export function createSproutMaterials() {
  const std = (color, roughness, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  return {
    shell: std(PALETTE.shell, 0.78),
    shellShadow: std(PALETTE.shellShadow, 0.82),
    leaf: std(PALETTE.leaf, 0.7, 0, { side: THREE.DoubleSide }),
    joint: std(PALETTE.joint, 0.5, 0.3),
    jointDark: std(PALETTE.jointDark, 0.6, 0.2),
    rubber: std('#2C312E', 0.95),
    lens: new THREE.MeshPhysicalMaterial({
      color: PALETTE.lens, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.9,
      clearcoat: 1, clearcoatRoughness: 0.05, flatShading: true, emissive: '#5A2590', emissiveIntensity: 0.6,
      envMapIntensity: 1.1, depthWrite: false,
    }),
    lensCore: std('#000000', 1, 0, { emissive: PALETTE.lensCore, emissiveIntensity: 1.25 }),
    pcb: std(PALETTE.pcb, 0.55, 0.1),
    chip: std('#141618', 0.35, 0.2),
    metal: std('#C9CCD0', 0.3, 0.9),
    gold: std('#C9A24B', 0.35, 0.8),
    holder: std('#2B302E', 0.7, 0.1),
    cell: std('#2D5F7A', 0.45, 0.2),
    servo: std('#3F4548', 0.55, 0.15),
    horn: std('#E6E3DA', 0.6),
    wireRed: std('#C8382E', 0.55),
    wireOrange: std('#E08A2C', 0.55),
    wireGrey: std('#3A3F3C', 0.6),
  };
}

// ---------------------------------------------------------------- geometry helpers
const SPHERE_SEG = 56;

/** A slice of the spherical shell between two polar angles, with real wall thickness. */
function shellZone(phiTop, phiBottom, thickness = T) {
  const pts = [];
  const n = 26;
  for (let i = 0; i <= n; i++) {          // outer surface, bottom → top, so normals face out
    const phi = phiBottom + (phiTop - phiBottom) * (i / n);
    pts.push(new THREE.Vector2(Math.max(1e-4, R * Math.sin(phi)), R * Math.cos(phi)));
  }
  const r2 = R - thickness;
  for (let i = 0; i <= n; i++) {          // inner surface, top → bottom
    const phi = phiTop + (phiBottom - phiTop) * (i / n);
    pts.push(new THREE.Vector2(Math.max(1e-4, r2 * Math.sin(phi)), r2 * Math.cos(phi)));
  }
  pts.push(pts[0].clone());
  return new THREE.LatheGeometry(pts, SPHERE_SEG);
}
const phiAt = (y) => Math.acos(THREE.MathUtils.clamp(y / R, -1, 1));

function mesh(geo, mat, kind, name) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  m.userData.kind = kind;
  if (name) m.name = name;
  return m;
}

function group(name, def = PART_DEFS[name]) {
  const g = new THREE.Group();
  g.name = name;
  if (def) {
    g.userData.explodeOffset = new THREE.Vector3(...def.offset);
    g.userData.explodeRot = new THREE.Vector3(...def.rot);
    g.userData.delay = def.delay;
  }
  return g;
}

/** Orient an object so its local +Z points along `dir`. */
function faceAlong(obj, dir) {
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
}

function anchor(parent, key, label, code, pos, normal) {
  const a = new THREE.Object3D();
  a.name = `anchor_${key}`;
  a.position.copy(pos);
  a.userData = { key, label, code, normal: normal ? normal.clone().normalize() : null };
  parent.add(a);
  return a;
}

function leafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.09, 0.07, 0.27, 0.0);
  s.quadraticCurveTo(0.1, -0.075, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 14 });
  g.translate(0, 0, -0.006);
  g.scale(1.55, 1.55, 1);
  return g;
}

// ---------------------------------------------------------------- the model
export function buildSprout({ legCount = LEG_COUNT } = {}) {
  const M = createSproutMaterials();
  const root = new THREE.Group();
  root.name = 'sprout';
  const anchors = [];
  const add = (...args) => { const a = anchor(...args); anchors.push(a); return a; };

  // Upper dome: shell above the top seam, eye sockets, internal head frame.
  const dome = group('upper_dome');
  dome.add(mesh(shellZone(0.0001, phiAt(SEAM_TOP) - GAP), M.shell, 'shell', 'dome_shell'));
  const eyeDirs = [-1, 1].map((sx) => new THREE.Vector3(0.37 * sx, 0.3, Math.sqrt(1 - 0.37 ** 2 - 0.3 ** 2)).normalize());
  const frame = new THREE.Group();
  frame.name = 'head_frame';
  eyeDirs.forEach((n) => {
    const rim = mesh(new THREE.TorusGeometry(0.255, 0.026, 14, 48), M.shellShadow, 'shell', 'eye_socket');
    rim.position.copy(n).multiplyScalar(0.982);
    faceAlong(rim, n);
    dome.add(rim);
    const back = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 40), M.jointDark, 'internal', 'eye_backing');
    back.position.copy(n).multiplyScalar(0.9);
    back.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    frame.add(back);
    const ring = mesh(new THREE.TorusGeometry(0.2, 0.028, 10, 36), M.joint, 'internal', 'frame_ring');
    ring.position.copy(n).multiplyScalar(0.8);
    faceAlong(ring, n);
    frame.add(ring);
  });
  const bar = mesh(new THREE.BoxGeometry(0.62, 0.07, 0.07), M.joint, 'internal', 'frame_bar');
  bar.position.set(0, 0.22, 0.62);
  frame.add(bar);
  const post = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.58, 16), M.joint, 'internal', 'frame_post');
  post.position.set(0, 0.135, 0.325);
  post.rotation.x = 1.27;
  frame.add(post);
  const hub = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 24), M.joint, 'internal', 'frame_hub');
  hub.position.set(0, 0.02, 0);
  frame.add(hub);
  dome.add(frame);
  const mountRing = mesh(new THREE.TorusGeometry(0.105, 0.018, 10, 32), M.shellShadow, 'shell', 'mount_socket');
  mountRing.position.set(0, 0.993, 0);
  mountRing.rotation.x = Math.PI / 2;
  dome.add(mountRing);
  add(dome, 'upper_dome', 'Upper dome', 'SP-02', new THREE.Vector3(-0.55, 0.78, 0.25), new THREE.Vector3(-0.6, 0.8, 0.2));
  root.add(dome);

  // Sprout antenna with keyed mount.
  const antenna = group('sprout_antenna');
  antenna.position.set(0, 0.98, 0);
  const keyed = new THREE.Group();
  keyed.name = 'keyed_mount';
  const plug = mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.09, 24), M.joint, 'internal', 'keyed_plug');
  plug.position.y = -0.01;
  keyed.add(plug);
  const key = mesh(new THREE.BoxGeometry(0.03, 0.08, 0.05), M.joint, 'internal', 'keyed_tab');
  key.position.set(0, -0.01, 0.085);
  keyed.add(key);
  antenna.add(keyed);
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0.015, 0.14, 0.01), new THREE.Vector3(-0.01, 0.26, 0), new THREE.Vector3(-0.025, 0.34, -0.005),
  ]);
  const stem = mesh(new THREE.TubeGeometry(stemCurve, 24, 0.026, 10, false), M.leaf, 'shell', 'stem');
  const springy = new THREE.Group();
  springy.name = 'sprout_spring';
  springy.add(stem);
  const leafGeo = leafGeometry();
  [-1, 1].forEach((sx) => {
    const pivot = new THREE.Group();
    pivot.name = sx < 0 ? 'leaf_left' : 'leaf_right';
    pivot.position.set(-0.025, 0.34, -0.005);
    const leaf = mesh(leafGeo, M.leaf, 'shell', 'leaf');
    leaf.rotation.set(-Math.PI / 2 + 0.1, 0, 0);
    const holder = new THREE.Group();
    holder.add(leaf);
    holder.rotation.set(0, sx < 0 ? Math.PI : 0, 0.6);           // point sideways, tip raised
    pivot.add(holder);
    springy.add(pivot);
  });
  antenna.add(springy);
  add(antenna, 'keyed_mount', 'Keyed mount', 'SP-01', new THREE.Vector3(0.07, 0.02, 0.06), new THREE.Vector3(0.5, 0.3, 0.6));
  root.add(antenna);

  // Amethyst lenses with snap-fit retaining clips.
  const lenses = group('amethyst_lenses');
  const lensGeo = new THREE.IcosahedronGeometry(0.232, 1);
  lensGeo.scale(1, 1, 0.52);
  eyeDirs.forEach((n, i) => {
    const g = group(i === 0 ? 'lens_left' : 'lens_right');
    g.position.copy(n).multiplyScalar(0.975);
    faceAlong(g, n);
    const core = mesh(new THREE.SphereGeometry(0.075, 20, 14), M.lensCore, 'glow', 'lens_core');
    core.position.z = -0.03;
    core.castShadow = false;
    g.add(core);
    const lens = mesh(lensGeo, M.lens, 'lens', 'lens');
    lens.castShadow = false;
    lens.renderOrder = 2;
    g.add(lens);
    const clip = new THREE.Group();
    clip.name = 'snap_fit_clips';
    const clipRing = mesh(new THREE.TorusGeometry(0.205, 0.016, 8, 40), M.joint, 'internal', 'clip_ring');
    clipRing.position.z = -0.07;
    clip.add(clipRing);
    for (let k = 0; k < 3; k++) {
      const tab = mesh(new THREE.BoxGeometry(0.05, 0.025, 0.07), M.joint, 'internal', 'clip_tab');
      const a = (k / 3) * Math.PI * 2 + 0.3;
      tab.position.set(Math.cos(a) * 0.215, Math.sin(a) * 0.215, -0.05);
      tab.rotation.z = a;
      clip.add(tab);
    }
    g.add(clip);
    if (i === 0) {
      add(g, 'amethyst_lens', 'Amethyst lens', 'SP-04', new THREE.Vector3(-0.12, 0.16, 0.08), new THREE.Vector3(0, 0, 1));
      add(g, 'snap_fit_clip', 'Snap-fit clip', 'SP-04c', new THREE.Vector3(0.2, -0.1, -0.07), new THREE.Vector3(0.3, -0.3, 1));
    }
    lenses.add(g);
  });
  root.add(lenses);

  // Central axis pin.
  const pin = group('central_axis_pin');
  pin.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 16), M.metal, 'internal', 'axis_pin'));
  const pinCap = mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 20), M.joint, 'internal', 'axis_cap');
  pinCap.position.y = 0.3;
  pin.add(pinCap);
  pin.position.set(0, -0.05, 0);
  add(pin, 'central_axis', 'Central axis', 'SP-03', new THREE.Vector3(0, 0.12, 0), null);
  root.add(pin);

  // Joint ports on both sides.
  const ports = group('joint_ports');
  [-1, 1].forEach((sx) => {
    const g = group(sx < 0 ? 'joint_port_left' : 'joint_port_right');
    const n = new THREE.Vector3(sx, -0.02, 0).normalize();
    g.position.copy(n).multiplyScalar(0.985);
    faceAlong(g, n);
    const cap = mesh(new THREE.CylinderGeometry(0.19, 0.2, 0.06, 40), M.shell, 'shell', 'port_cap');
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.015;
    g.add(cap);
    const ring = mesh(new THREE.TorusGeometry(0.135, 0.02, 10, 36), M.shellShadow, 'shell', 'port_ring');
    ring.position.z = 0.05;
    g.add(ring);
    const boss = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 24), M.joint, 'internal', 'port_boss');
    boss.rotation.x = Math.PI / 2;
    boss.position.z = 0.05;
    g.add(boss);
    const peg = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 16), M.joint, 'internal', 'port_peg');
    peg.rotation.x = Math.PI / 2;
    peg.position.z = -0.07;
    g.add(peg);
    if (sx > 0) add(g, 'joint_ports', 'Joint ports', 'SP-05', new THREE.Vector3(0, 0.1, 0.06), new THREE.Vector3(0, 0, 1));
    ports.add(g);
  });
  root.add(ports);

  // Mid-section chassis with the electronics.
  const chassis = group('mid_section_chassis');
  chassis.add(mesh(shellZone(phiAt(SEAM_TOP) + GAP, phiAt(SEAM_BOTTOM) - GAP), M.shell, 'shell', 'chassis_shell'));
  [SEAM_TOP - 0.02, SEAM_BOTTOM + 0.02].forEach((y) => {
    const rr = Math.sqrt(R * R - y * y) - T * 0.5;
    const lip = mesh(new THREE.TorusGeometry(rr, 0.014, 8, SPHERE_SEG), M.shellShadow, 'shell', 'chassis_lip');
    lip.rotation.x = Math.PI / 2;
    lip.position.y = y;
    chassis.add(lip);
  });
  add(chassis, 'mid_section_chassis', 'Mid-section chassis', 'SP-06', new THREE.Vector3(-0.9, -0.33, 0.35), new THREE.Vector3(-1, 0, 0.4));

  const mounts = group('internal_arduino_mounts');
  const plate = mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.03, 48), M.jointDark, 'internal', 'floor_plate');
  plate.position.y = -0.5;
  mounts.add(plate);
  const nanoPos = new THREE.Vector3(-0.05, -0.405, -0.18);
  [[-0.2, -0.07], [-0.2, 0.07], [0.19, -0.07], [0.19, 0.07]].forEach(([x, z]) => {
    const s = mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.085, 12), M.joint, 'internal', 'standoff');
    s.position.set(nanoPos.x + x, -0.45, nanoPos.z + z);
    mounts.add(s);
  });
  chassis.add(mounts);

  const nano = group('arduino_nano');
  nano.position.copy(nanoPos);
  nano.add(mesh(new THREE.BoxGeometry(0.45, 0.018, 0.18), M.pcb, 'internal', 'pcb'));
  const usb = mesh(new THREE.BoxGeometry(0.07, 0.04, 0.08), M.metal, 'internal', 'usb');
  usb.position.set(0.235, 0.025, 0);
  nano.add(usb);
  const chip = mesh(new THREE.BoxGeometry(0.1, 0.018, 0.1), M.chip, 'internal', 'chip');
  chip.position.set(-0.02, 0.018, 0);
  chip.rotation.y = Math.PI / 4;
  nano.add(chip);
  const small = mesh(new THREE.BoxGeometry(0.05, 0.014, 0.035), M.chip, 'internal', 'chip_small');
  small.position.set(0.12, 0.016, -0.03);
  nano.add(small);
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.016, 0.05, 0.016), M.gold, 30);
  pins.name = 'pin_headers';
  pins.userData.kind = 'internal';
  pins.castShadow = true;
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < 15; i++) {
    const x = -0.2 + i * (0.38 / 14);
    pins.setMatrixAt(i, mtx.makeTranslation(x, 0.03, -0.076));
    pins.setMatrixAt(15 + i, mtx.makeTranslation(x, 0.03, 0.076));
  }
  nano.add(pins);
  add(nano, 'arduino_nano', 'Arduino Nano', 'SP-06a', new THREE.Vector3(-0.08, 0.04, -0.02), new THREE.Vector3(0, 1, 0));
  chassis.add(nano);

  const battery = group('battery_holder');
  battery.position.set(0.08, -0.43, 0.24);
  const tray = [
    [0.42, 0.02, 0.2, 0, -0.05, 0], [0.42, 0.1, 0.02, 0, 0, 0.09], [0.42, 0.1, 0.02, 0, 0, -0.09],
    [0.02, 0.1, 0.2, 0.2, 0, 0], [0.02, 0.1, 0.2, -0.2, 0, 0],
  ];
  tray.forEach(([w, h, d, x, y, z]) => {
    const b = mesh(new THREE.BoxGeometry(w, h, d), M.holder, 'internal', 'battery_tray');
    b.position.set(x, y, z);
    battery.add(b);
  });
  [-0.045, 0.045].forEach((z) => {
    const c = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 18), M.cell, 'internal', 'battery_cell');
    c.rotation.z = Math.PI / 2;
    c.position.set(0, 0, z);
    battery.add(c);
  });
  add(battery, 'battery_holder', 'Battery holder', 'SP-06b', new THREE.Vector3(0.12, 0.06, 0.05), new THREE.Vector3(0, 1, 0.3));
  chassis.add(battery);

  // Lower base with servo mounts and legs.
  const base = group('lower_base');
  base.add(mesh(shellZone(phiAt(SEAM_BOTTOM) + GAP, Math.PI - 0.0001), M.shell, 'shell', 'base_shell'));
  const servos = group('micro_servo_mounts');
  const legsGroup = group('leg_assemblies');
  const angles = legAngles(legCount);
  const legs = [];
  const SOCKET_Y = -0.66;
  const socketR = Math.sqrt(1 - SOCKET_Y * SOCKET_Y);
  const servoPositions = [];

  angles.forEach((a, i) => {
    const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const yaw = a - Math.PI / 2;                               // local +X points outward

    const sock = mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.03, 28), M.jointDark, 'internal', 'leg_socket');
    const sn = new THREE.Vector3(out.x * socketR, SOCKET_Y, out.z * socketR).normalize();
    sock.position.copy(sn).multiplyScalar(0.99);
    sock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sn);
    base.add(sock);

    const sv = new THREE.Group();
    sv.name = `servo_${i}`;
    sv.position.copy(out).multiplyScalar(0.38).setY(-0.7);
    sv.rotation.y = yaw;
    sv.add(mesh(new THREE.BoxGeometry(0.22, 0.15, 0.12), M.servo, 'internal', 'servo_body'));
    const tabs = mesh(new THREE.BoxGeometry(0.32, 0.015, 0.12), M.servo, 'internal', 'servo_tabs');
    tabs.position.y = 0.045;
    sv.add(tabs);
    const shaft = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12), M.horn, 'internal', 'servo_shaft');
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(0.13, 0.03, 0);
    sv.add(shaft);
    const horn = mesh(new THREE.BoxGeometry(0.014, 0.12, 0.03), M.horn, 'internal', 'servo_horn');
    horn.position.set(0.165, 0.03, 0);
    sv.add(horn);
    servos.add(sv);
    servoPositions.push(sv.position.clone());

    const leg = new THREE.Group();
    leg.name = `leg_${i}`;
    leg.position.copy(out).multiplyScalar(socketR).setY(SOCKET_Y);
    leg.rotation.y = yaw;
    leg.userData.angle = a;
    leg.userData.explodeOffset = out.clone().multiplyScalar(0.72).add(new THREE.Vector3(0, -0.22, 0));
    leg.userData.explodeRot = new THREE.Vector3(0, 0, -0.25);
    leg.userData.delay = 0.12 + i * 0.03;

    const joint = new THREE.Group();
    joint.name = 'snap_joint';
    const knuckle = mesh(new THREE.SphereGeometry(0.1, 20, 14), M.joint, 'internal', 'hip_knuckle');
    knuckle.position.x = 0.03;
    joint.add(knuckle);
    const axle = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 16), M.jointDark, 'internal', 'hip_axle');
    axle.rotation.x = Math.PI / 2;
    axle.position.x = 0.06;
    joint.add(axle);
    leg.add(joint);

    const hip = new THREE.Group();
    hip.name = `leg_${i}_hip`;
    hip.position.x = 0.06;
    const femur = mesh(new THREE.CapsuleGeometry(0.055, 0.24, 6, 12), M.joint, 'internal', 'femur');
    femur.rotation.z = Math.PI / 2 + 0.12;
    femur.position.set(0.16, -0.025, 0);
    hip.add(femur);
    const knee = new THREE.Group();
    knee.name = `leg_${i}_knee`;
    knee.position.set(0.31, -0.05, 0);
    const kk = mesh(new THREE.SphereGeometry(0.085, 18, 12), M.joint, 'internal', 'knee_knuckle');
    knee.add(kk);
    const kAxle = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 14), M.jointDark, 'internal', 'knee_axle');
    kAxle.rotation.x = Math.PI / 2;
    knee.add(kAxle);
    const tibia = new THREE.Group();
    tibia.name = `leg_${i}_tibia`;
    const POD_TILT = 0.42;                                     // pods lean outward like the render
    const boneFrame = new THREE.Group();
    boneFrame.position.x = 0.03;
    boneFrame.rotation.z = POD_TILT;
    const bone = mesh(new THREE.CapsuleGeometry(0.035, 0.42, 4, 10), M.joint, 'internal', 'tibia_bone');
    bone.position.y = -0.25;
    boneFrame.add(bone);
    tibia.add(boneFrame);
    const shell = group(`leg_shell_${i}`, { offset: [0.24, 0.02, 0], rot: [0, 0, 0.12], delay: 0.45 });
    const podFrame = new THREE.Group();
    podFrame.position.x = 0.03;
    podFrame.rotation.z = POD_TILT;
    const pod = mesh(new THREE.CapsuleGeometry(0.15, 0.28, 10, 20), M.shell, 'shell', 'leg_pod');
    pod.scale.set(1, 1, 0.86);
    pod.position.y = -0.27;
    podFrame.add(pod);
    const podLine = mesh(new THREE.TorusGeometry(0.142, 0.012, 6, 28), M.shellShadow, 'shell', 'pod_seam');
    podLine.rotation.x = Math.PI / 2;
    podLine.scale.set(1, 0.86, 1);
    podLine.position.y = -0.44;
    podFrame.add(podLine);
    shell.add(podFrame);
    tibia.add(shell);
    const axis = new THREE.Vector3(Math.sin(POD_TILT), -Math.cos(POD_TILT), 0);
    const foot = mesh(new THREE.CylinderGeometry(0.1, 0.125, 0.07, 24), M.rubber, 'internal', 'foot_pad');
    foot.position.set(0.03, 0, 0).addScaledVector(axis, 0.6);
    foot.rotation.z = POD_TILT * 0.35;
    tibia.add(foot);
    knee.add(tibia);
    hip.add(knee);
    leg.add(hip);
    if (i === 1) {
      add(leg, 'snap_joint', 'Snap joint', 'SP-08j', new THREE.Vector3(0.05, 0.1, 0.0), new THREE.Vector3(0.6, 0.6, 0.4));
      add(tibia, 'leg_assembly', 'Leg assembly', 'SP-08', new THREE.Vector3(0.2, -0.3, 0.12), new THREE.Vector3(1, 0, 0.5));
    }
    legs.push({ group: leg, hip, knee, tibia, angle: a });
    legsGroup.add(leg);
  });
  base.add(servos);
  base.add(legsGroup);
  add(base, 'lower_base', 'Lower base', 'SP-07', new THREE.Vector3(-0.55, -0.82, 0.45), new THREE.Vector3(-0.5, -0.6, 0.5));
  add(servos, 'micro_servo_mounts', 'Micro servo mounts', 'SP-07s', servoPositions[0].clone().add(new THREE.Vector3(0, 0.08, 0)), new THREE.Vector3(0, 1, 0));
  root.add(base);

  // Wiring harness: board to battery and down to each servo. Model-space curves, kept inside the shell.
  const harness = group('wiring_harness');
  const wireMats = [M.wireRed, M.wireOrange, M.wireGrey];
  const from = (dx) => new THREE.Vector3(nanoPos.x + dx, nanoPos.y + 0.03, nanoPos.z + 0.08);
  servoPositions.forEach((sp, i) => {
    [0, 1, 2].forEach((w) => {
      const start = from(-0.12 + i * 0.07 + w * 0.018);
      const edge = sp.clone().setY(0).normalize().multiplyScalar(0.6);
      const pts = [
        start,
        start.clone().add(new THREE.Vector3(0, 0.05, 0.04)),
        new THREE.Vector3(edge.x * 0.75 + w * 0.01, -0.46, edge.z * 0.75),
        new THREE.Vector3(edge.x * 0.9, -0.56, edge.z * 0.9),
        sp.clone().add(new THREE.Vector3(0, 0.08, 0)),
      ];
      const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.011, 6, false), wireMats[w], 'internal', 'wire');
      tube.castShadow = false;
      harness.add(tube);
    });
  });
  [[M.wireRed, 0.02], [M.wireGrey, -0.02]].forEach(([mat, dz]) => {
    const pts = [
      new THREE.Vector3(-0.08, -0.37, 0.24 + dz), new THREE.Vector3(-0.14, -0.3, 0.12 + dz),
      new THREE.Vector3(-0.2, -0.33, -0.02 + dz), new THREE.Vector3(-0.25, -0.385, -0.1 + dz),
    ];
    const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.012, 6, false), mat, 'internal', 'wire');
    tube.castShadow = false;
    harness.add(tube);
  });
  chassis.add(harness);
  root.add(chassis);

  // Record rest poses for explode and gait.
  const parts = new Map();
  root.traverse((o) => {
    if (o.userData.explodeOffset) {
      o.userData.basePos = o.position.clone();
      o.userData.baseRot = o.rotation.clone();
      parts.set(o.name, o);
    }
  });

  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  legs.forEach((l) => l.tibia.traverse((o) => { if (o.name === 'foot_pad') box.expandByObject(o); }));
  const groundY = box.isEmpty() ? -1.42 : box.min.y;

  root.userData = {
    kind: 'sprout', parts, anchors, legs, legCount, groundY, materials: M,
    spring: springy, leaves: [root.getObjectByName('leaf_left'), root.getObjectByName('leaf_right')],
  };
  return root;
}

// ---------------------------------------------------------------- motion helpers
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Move every registered part along its explode offset. e: 0 assembled … 1 exploded. */
export function setExplode(model, e) {
  model.userData.parts.forEach((o) => {
    const d = o.userData.delay || 0;
    const local = THREE.MathUtils.clamp((e - d) / (1 - d), 0, 1);
    const k = easeInOutCubic(local);
    o.position.copy(o.userData.basePos).addScaledVector(o.userData.explodeOffset, k);
    const r = o.userData.explodeRot;
    const tilt = 0.6 * Math.sin(Math.PI * k) + 0.4 * k;      // clearance tilt peaks mid-way, settles small
    o.rotation.set(o.userData.baseRot.x + r.x * tilt, o.userData.baseRot.y + r.y * tilt, o.userData.baseRot.z + r.z * tilt);
  });
}

/**
 * Pose the legs for a walk cycle. phase in radians; amount 0 (standing) … 1 (full stride).
 * Four legs trot in diagonal pairs; three legs use a wave gait. Returns the body bob height.
 */
export function applyGait(model, phase, amount = 1) {
  const { legs, legCount } = model.userData;
  let bob = 0;
  legs.forEach((l, i) => {
    const offset = legCount === 3 ? (i * 2 * Math.PI) / 3 : (i === 0 || i === 2 ? 0 : Math.PI);
    const s = Math.sin(phase + offset);
    const c = Math.cos(phase + offset);
    const lift = Math.pow(Math.max(0, c), 1.4) * amount;
    const side = Math.abs(Math.sin(l.angle)) < 0.2 ? 0 : Math.sign(Math.sin(l.angle));
    l.hip.rotation.y = -side * 0.3 * s * amount;
    l.hip.rotation.z = lift * 0.55;
    l.tibia.rotation.z = -lift * 0.45;
    bob += lift;
  });
  return (bob / legs.length) * 0.05 * amount;
}

/** Small idle motions: sprout spring, leaf sway, lens glow. */
export function idle(model, t, extraBounce = 0, motion = true) {
  const { spring, leaves = [], materials: M } = model.userData;
  if (motion) {
    if (spring) {
      spring.rotation.z = Math.sin(t * 1.6) * 0.045 + extraBounce * 0.9;
      spring.rotation.x = Math.sin(t * 1.1 + 1) * 0.03 - extraBounce * 0.5;
    }
    leaves.forEach((leaf, i) => { if (leaf) leaf.rotation.z = Math.sin(t * 2.1 + i * 1.7) * 0.06; });
    M.lensCore.emissiveIntensity = 1.15 + Math.sin(t * 1.3) * 0.35;
  }
}

/** Free GPU memory when a scene is torn down. */
export function disposeObject(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => {
      Object.values(m).forEach((v) => { if (v && v.isTexture) v.dispose(); });
      m.dispose();
    });
  });
}

// ---------------------------------------------------------------- Blender swap-in
/**
 * Wrap a loaded glTF scene so it behaves like the procedural model. Objects named after PART_DEFS
 * keys get explode offsets; objects named leg_N with children leg_N_hip / leg_N_tibia get the gait.
 * Missing names are skipped, so a partial export still renders.
 */
export function adoptGLB(scene, { scale = 1 } = {}) {
  const root = new THREE.Group();
  root.name = 'sprout';
  scene.scale.setScalar(scale);
  root.add(scene);
  const M = createSproutMaterials();
  const parts = new Map();
  const anchors = [];
  scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      const n = `${o.name} ${o.parent?.name || ''}`.toLowerCase();
      o.userData.kind = /lens/.test(n) ? 'lens' : /(shell|dome|base|chassis|pod|leaf|stem)/.test(n) ? 'shell' : 'internal';
    }
    const def = PART_DEFS[o.name];
    if (def) {
      o.userData.explodeOffset = new THREE.Vector3(...def.offset);
      o.userData.explodeRot = new THREE.Vector3(...def.rot);
      o.userData.delay = def.delay;
      o.userData.basePos = o.position.clone();
      o.userData.baseRot = o.rotation.clone();
      parts.set(o.name, o);
    }
  });
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const g = scene.getObjectByName(`leg_${i}`);
    const hip = scene.getObjectByName(`leg_${i}_hip`);
    const tibia = scene.getObjectByName(`leg_${i}_tibia`);
    if (g && hip && tibia) legs.push({ group: g, hip, tibia, angle: Math.atan2(g.position.x, g.position.z) });
  }
  const box = new THREE.Box3().setFromObject(root);
  root.userData = { kind: 'sprout', parts, anchors, legs, legCount: legs.length || LEG_COUNT, groundY: box.min.y, materials: M, fromGLB: true };
  return root;
}
