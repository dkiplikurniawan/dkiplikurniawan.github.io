// DEAFSAPP Vision page settings. Everything a non-developer might want to change lives here.

export const PALETTE = {
  ink: '#0A0C10',
  frame: '#1D2128',        // matte charcoal acetate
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
  { key: 'signCam', code: 'GV-01', name: 'Signing camera', role: 'Centre bridge, tilted down so both hands stay in view in the signing space.' },
  { key: 'innerCams', code: 'GV-02', name: 'Inward cameras (option)', role: 'Catch the mouth, cheeks and eyebrows, which carry grammar in BISINDO.' },
  { key: 'led', code: 'GV-03', name: 'Privacy light', role: 'On whenever a camera is on, so people nearby can see it.' },
  { key: 'waveguide', code: 'GV-04', name: 'Waveguide display', role: 'Right lens. Shows captions and the 3D signer over the real world.' },
  { key: 'projector', code: 'GV-05', name: 'Display engine', role: 'A tiny projector in the hinge that feeds light into the waveguide.' },
  { key: 'mics', code: 'GV-06', name: 'Microphone array', role: 'Three on each temple. Focuses on the person in front and ignores the room.' },
  { key: 'speakers', code: 'GV-07', name: 'Open-ear speakers', role: 'Speak the translated voice aloud for the hearing person.' },
  { key: 'board', code: 'GV-08', name: 'Board and IMU', role: 'Turns video into body points on the spot, removes head motion, links to the phone.' },
  { key: 'battery', code: 'GV-09', name: 'Batteries', role: 'One cell in each temple, behind the ear, to balance the weight.' },
  { key: 'frame', code: 'GV-10', name: 'Frame and hinges', role: 'Holds everything; the temples carry the electronics.' },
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
