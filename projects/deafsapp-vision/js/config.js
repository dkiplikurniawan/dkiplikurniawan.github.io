// DEAFSAPP Vision page settings. Everything a non-developer might want to change lives here.

export const PALETTE = {
  ink: '#0A0C10',
  frame: '#15171B',        // black acetate
  frameEdge: '#2C323B',
  metal: '#8A929E',
  glass: '#0B0E13',
  cyan: '#5CE1E6',         // light: display, cameras
  amber: '#F2B35B',        // sound: microphones, speakers
  board: '#0F4C5C',
  chip: '#16181D',
  battery: '#B7BEC9',
  signer: '#7FE7EC',
};

// The parts shown in the 3D inspector. `code` is the label tag; `key` matches the model.
// Nothing here has been chosen or built yet, so the page says "concept" everywhere.
export const PARTS = [
  { key: 'signCam', code: 'GV-01', name: 'Signing camera', role: 'Centre of the bridge, aimed about 30° down so both hands stay in view in the signing space.' },
  { key: 'innerCams', code: 'GV-02', name: 'Inward cameras (option)', role: 'Behind the bridge. Catch the mouth, cheeks and eyebrows, which carry grammar in BISINDO.' },
  { key: 'led', code: 'GV-03', name: 'Privacy light', role: 'On whenever a camera is on, so people nearby can see it.' },
  { key: 'waveguide', code: 'GV-04', name: 'Waveguide display', role: 'A glass plate inside the right lens. Partial mirrors send the projected image to the eye: captions and the 3D signer.' },
  { key: 'projector', code: 'GV-05', name: 'Display engine', role: 'In the right end piece: LED light, an LCoS or microLED panel, a beam splitter and a fold mirror that feed the waveguide.' },
  { key: 'mics', code: 'GV-06', name: 'Microphone array', role: 'Ports under the bridge and along both temples. Together they focus on the person in front.' },
  { key: 'speakers', code: 'GV-07', name: 'Open-ear speakers', role: 'Under each temple, in front of the ear. They say the translated voice aloud.' },
  { key: 'board', code: 'GV-08', name: 'Main board', role: 'Right temple: processor under a shield can, memory, Wi-Fi and Bluetooth, power management and the IMU.' },
  { key: 'battery', code: 'GV-09', name: 'Battery', role: 'Left temple: a lithium-polymer pouch cell with its charger and fuel gauge, balancing the board on the other side.' },
  { key: 'flex', code: 'GV-10', name: 'Flex through the hinge', role: 'A flexible printed cable loops through each hinge, linking the front (camera, display, mics) to the temples.' },
  { key: 'frame', code: 'GV-11', name: 'Front and temples', role: 'One moulded front that curves with the face, and temples that carry the electronics.' },
];

// Physical specifications. None are chosen yet: `null` is shown as "To be chosen".
export const SPECS = [
  { label: 'Weight', value: null, unit: 'g' },
  { label: 'Display field of view', value: null, unit: '°' },
  { label: 'Signing camera', value: null, unit: 'MP' },
  { label: 'Battery capacity', value: null, unit: 'mAh' },
  { label: 'Conversation time', value: null, unit: 'h' },
  { label: 'Phone link', value: null, unit: '' },
];

// The two demo conversations at a café counter. Signs are written as glosses (capital
// labels for signs). They and the 3D signer's motion are illustrative, not real BISINDO:
// real signs and motion must come from Deaf signers.
export const DEMO = {
  sign: {
    label: 'Sign to voice',
    glosses: ['SAYA', 'MAU', 'KOPI-SUSU', 'DUA', 'BAWA-PULANG'],
    sentence: 'Saya mau dua kopi susu, dibawa pulang.',
    english: 'Two milk coffees to take away, please.',
    steps: [
      { title: 'Capture', text: 'The down-tilted camera sees both hands. The video becomes body points on the glasses and is deleted.' },
      { title: 'Recognise', text: 'The sign model reads the points as a list of BISINDO signs.' },
      { title: 'Translate', text: 'The signs become a natural Indonesian sentence. If unsure, the wearer sees it first.' },
      { title: 'Speak', text: 'The speakers say the sentence aloud for the barista.' },
    ],
  },
  voice: {
    label: 'Voice to sign',
    speaker: 'Barista',
    sentence: 'Totalnya tiga puluh ribu. Mau bayar pakai QRIS?',
    english: 'That’s thirty thousand rupiah. Paying by QRIS?',
    glosses: ['TOTAL', '30-RIBU', 'BAYAR', 'QRIS', '?'],
    steps: [
      { title: 'Listen', text: 'The microphone array focuses on the person in front.' },
      { title: 'Transcribe', text: 'Speech becomes Indonesian text, and captions appear in the lens at once.' },
      { title: 'Translate', text: 'The text becomes BISINDO signs, with facial grammar such as raised brows for a question.' },
      { title: 'Sign', text: 'A 3D signer shows the signs in the lens, using motion recorded from Deaf signers.' },
    ],
  },
};
