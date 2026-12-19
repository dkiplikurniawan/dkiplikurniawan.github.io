// SPROUT page settings. Everything a non-developer might want to change lives here.

// Colours shared by the 3D scenes and the page.
export const PALETTE = {
  shell: '#6E8560',        // matte sage/moss polymer shell
  shellShadow: '#4E6343',
  leaf: '#7F9870',
  joint: '#585F5A',        // charcoal/slate joints and inner hardware
  jointDark: '#3C423E',
  lens: '#B47ED8',         // amethyst lens
  lensCore: '#F4C2D7',     // warm golden-pink inner glow
  forest: '#0E1510',
  fog: '#1A261B',
  haze: '#8E9873',        // daylight haze that matches the forest photo
  ui: '#EDF1EB',
  muted: '#9BA898',
  pcb: '#0F4C5C',
  bark: '#3A2E23',
  moss: '#5F7A3A',
};

// The real forest behind the walk: the "Rainforest Trail" HDRI from Poly Haven (CC0),
// photographed by Dimitrios Savva and processed by Jarod Guest, tone-mapped to WebP.
// The page loads `small` first and swaps in `large` on big screens. `env` lights the scene.
// `yaw` turns the photo around SPROUT (degrees); `sun` is where the sun sits in the photo,
// so the 3D sunlight and shadows come from the same side as the light in the picture.
export const FOREST_BACKDROP = {
  small: 'assets/forest/rainforest-trail-2k.webp',
  large: 'assets/forest/rainforest-trail-4k.webp',
  env: 'assets/forest/rainforest-trail-env.webp',
  yaw: -20,
  sun: [0.603, 0.62, 0.501],
};

// Physical specifications. None of these are measured yet: SPROUT has not been printed.
// Replace a `value` once it is known; `null` is shown on the page as "To be measured".
export const SPROUT_SPECS = [
  { label: 'Body diameter', value: null, unit: 'mm' },
  { label: 'Height with sprout', value: null, unit: 'mm' },
  { label: 'Mass with battery', value: null, unit: 'g' },
  { label: 'Battery', value: null, unit: '' },
  { label: 'Servo model', value: null, unit: '' },
  { label: 'Print material', value: null, unit: '' },
  { label: 'Print time, all parts', value: null, unit: 'h' },
];

// Optional Blender model. Export SPROUT from Blender as glTF Binary (.glb), save it as
// projects/sprout-robot/assets/sprout/sprout.glb, then set `enabled: true`.
// Name the Blender objects after the groups in sproutModel.js (sprout_antenna, upper_dome, ...)
// so the explode view, labels and assembly guide keep working. While `enabled` is false the page
// never requests the file, so a missing model causes no network error.
export const GLB = {
  enabled: false,
  url: 'assets/sprout/sprout.glb',
  scale: 1,           // multiply if the export uses different units (procedural body radius = 1)
};

// Reference images shown under "Reference". Only listed files are loaded.
// The exploded-view diagram is left out on purpose: its lettering came out garbled.
// Add a clean export here (for example a Blender render) when one exists.
export const GALLERY = [
  {
    src: 'assets/sprout/sprout-hero.webp',
    width: 1285,
    height: 768,
    alt: 'Concept render of SPROUT: a round sage-green robot with two faceted purple lenses for eyes, a two-leaf sprout on top and four short rounded legs, standing on moss in a forest.',
    caption: 'Concept render, not a photo of a built robot.',
  },
];

// Captions for the scroll walk. `from`/`to` are scroll progress (0 to 1).
export const CAPTIONS = [
  { from: 0.0, to: 0.22, num: '01', title: 'Meet SPROUT', text: 'A palm-sized walking robot with a 3D-printed, snap-fit body.' },
  { from: 0.27, to: 0.52, num: '02', title: 'Biomimetic articulation', text: 'Four legs move in diagonal pairs, the way a small animal trots.' },
  { from: 0.57, to: 0.82, num: '03', title: 'Modular snap-fit body', text: 'Dome, chassis and base click together around one locking pin.' },
  { from: 0.87, to: 1.01, num: '04', title: 'Inspect every part', text: 'Take it apart below: rotate, explode and follow the build.' },
];

// Assembly guide. `explode` is 0 (assembled) to 1 (exploded); `focus` lists part names to highlight.
// Camera positions are in model units (body radius = 1).
export const STEPS = [
  {
    title: 'Lower base and micro servo mounts',
    note: 'Seat the micro servos in the lower base bowl, output shafts facing the leg sockets.',
    explode: 0.9, focus: ['lower_base', 'micro_servo_mounts'],
    camera: { pos: [2.6, 1.6, 3.6], target: [0, -1.4, 0] },
  },
  {
    title: 'Articulated leg assemblies',
    note: 'Click each snap joint into its socket, then fit the leg pod over the joint until it locks.',
    explode: 0.75, focus: ['leg_assemblies'],
    camera: { pos: [4.2, 0.6, 4.4], target: [0, -1.3, 0] },
  },
  {
    title: 'Mid-section electronics',
    note: 'Mount the Arduino Nano on its standoffs, drop in the battery holder and route the harness down to the servos.',
    explode: 0.8, focus: ['mid_section_chassis', 'internal_arduino_mounts', 'arduino_nano', 'battery_holder', 'wiring_harness'],
    camera: { pos: [2.2, 3.0, 4.0], target: [0.1, -0.1, 0] },
  },
  {
    title: 'Joint ports and central axis',
    note: 'Press the joint ports into both sides of the chassis and seat the central axis pin.',
    explode: 0.7, focus: ['joint_ports', 'central_axis_pin'],
    camera: { pos: [4.6, 2.0, 3.6], target: [0, 0.25, 0] },
  },
  {
    title: 'Upper dome and amethyst lenses',
    note: 'Snap both lenses into the face with their retaining clips, then lower the dome onto the axis pin.',
    explode: 0.6, focus: ['upper_dome', 'amethyst_lenses'],
    camera: { pos: [1.4, 2.2, 5.6], target: [0, 0.9, 0.4] },
  },
  {
    title: 'Leaf sprout on the keyed mount',
    note: 'Line up the key on the sprout with the slot in the dome and press it down. SPROUT is complete.',
    explode: 0.0, focus: ['sprout_antenna'],
    camera: { pos: [2.2, 2.2, 3.4], target: [0, 0.6, 0] },
  },
];
