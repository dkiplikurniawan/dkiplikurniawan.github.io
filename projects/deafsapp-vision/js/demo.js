// The two-mode demo: a scripted café conversation that drives the steps, the lens view,
// the 3D signer, the camera skeleton and which parts of the glasses light up.
import { DEMO } from './config.js';

const STATUS = {
  sign: ['Camera on', 'Recognising', 'Translating', 'Speaking'],
  voice: ['Listening', 'Captions', 'Translating', 'Signing'],
};
const SCRIPT = {
  sign: {
    length: 9.8,
    steps: [0, 2.8, 4.4, 5.8],
    lights: [{ signCam: 1, led: 1 }, { board: 1, signCam: 0.3, led: 1 }, { board: 1 }, { speakers: 1 }],
  },
  voice: {
    length: 10.2,
    steps: [0, 2.6, 3.6, 4.8],
    lights: [{ mics: 1 }, { board: 1, mics: 0.4, waveguide: 0.6, projector: 0.6 }, { board: 1, waveguide: 0.6, projector: 0.6 }, { waveguide: 1, projector: 1 }],
  },
};

export function createDemo({ root, stage, signer, landmarks, reducedMotion }) {
  const $ = (s) => root.querySelector(s);
  const tabs = [...root.querySelectorAll('[data-mode-tab]')];
  const stepsEl = $('#demo-steps');
  const hud = $('#hud');
  const caption = $('.hud-caption');
  const sentence = $('.hud-sentence');
  const english = $('.hud-en');
  const glossList = $('.hud-glosses');
  const pauseBtn = $('#demo-pause');
  const waves = [...root.querySelectorAll('.wave')].map((el) => {
    const bars = Array.from({ length: 26 }, () => { const i = document.createElement('i'); el.append(i); return i; });
    return { el, bars, seed: Math.random() * 10 };
  });

  const state = { mode: 'sign', t: 0, step: -1, playing: !reducedMotion, auto: !reducedMotion, visible: true, typed: {} };

  function renderSteps() {
    stepsEl.innerHTML = '';
    DEMO[state.mode].steps.forEach((s, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="n" aria-hidden="true">${i + 1}</span><div><strong>${s.title}</strong><p>${s.text}</p></div>`;
      stepsEl.append(li);
    });
  }
  function renderGlosses() {
    glossList.innerHTML = '';
    DEMO[state.mode].glosses.forEach((g) => { const li = document.createElement('li'); li.textContent = g; glossList.append(li); });
  }

  function setMode(mode, { play = true } = {}) {
    state.mode = mode;
    state.t = 0;
    state.step = -1;
    state.typed = {};
    hud.dataset.mode = mode;
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modeTab === mode)));
    renderSteps();
    renderGlosses();
    $('.hud-title').textContent = mode === 'sign' ? 'Signing camera view' : 'Right lens view';
    $('.hud-hint').textContent = mode === 'sign' ? 'Only the body points are kept. The video is deleted on the glasses.' : 'The barista is speaking. Captions follow as soon as the words are recognised.';
    $('.hud-who').textContent = DEMO.voice.speaker;
    english.textContent = DEMO[mode].english;
    caption.textContent = '';
    sentence.textContent = '';
    signer?.stop();
    landmarks?.stop();
    state.playing = play;
    if (!play) showEnd();
    tick(0);
  }

  /** The finished state, for reduced motion: everything visible at once, nothing moving. */
  function showEnd() {
    const d = DEMO[state.mode];
    state.t = SCRIPT[state.mode].steps[3] + 0.01;
    caption.textContent = state.mode === 'voice' ? d.sentence : '';
    sentence.textContent = state.mode === 'sign' ? d.sentence : '';
    [...glossList.children].forEach((li) => li.classList.add('is-on'));
    hud.dataset.step = '3';
    $('.hud-state').textContent = STATUS[state.mode][3];
    [...stepsEl.children].forEach((li) => li.classList.add('is-done'));
    stage?.setActive(SCRIPT[state.mode].lights[3]);
    if (state.mode === 'voice') signer?.pose('?');
  }

  function typeInto(el, text, from, dur) {
    const k = Math.max(0, Math.min(1, (state.t - from) / dur));
    const n = Math.round(text.length * k);
    if (state.typed[el.className] !== n) { el.textContent = text.slice(0, n); state.typed[el.className] = n; }
  }

  function enterStep(i) {
    state.step = i;
    hud.dataset.step = String(i);
    $('.hud-state').textContent = STATUS[state.mode][i];
    [...stepsEl.children].forEach((li, j) => { li.classList.toggle('is-active', j === i); li.classList.toggle('is-done', j < i); });
    stage?.setActive(SCRIPT[state.mode].lights[i]);
    const d = DEMO[state.mode];
    if (state.mode === 'sign' && i === 0) landmarks?.play(d.glosses, 0.5);
    if (state.mode === 'voice' && i === 3) signer?.play(d.glosses, { hold: 0.78 });
  }

  function tick(dt) {
    const sc = SCRIPT[state.mode];
    const d = DEMO[state.mode];
    if (state.playing && state.visible) state.t += dt;
    let i = 0;
    sc.steps.forEach((s, j) => { if (state.t >= s) i = j; });
    if (state.playing && i !== state.step) enterStep(i);

    if (state.playing) {
      if (state.mode === 'sign') {
        const shown = Math.floor(Math.max(0, state.t - sc.steps[1]) / 0.26);
        [...glossList.children].forEach((li, j) => li.classList.toggle('is-on', j < shown));
        typeInto(sentence, d.sentence, sc.steps[2] + 0.1, 1.0);
      } else {
        typeInto(caption, d.sentence, sc.steps[1] + 0.05, 0.6);
        const shown = Math.floor(Math.max(0, state.t - sc.steps[2]) / 0.22);
        [...glossList.children].forEach((li, j) => li.classList.toggle('is-on', j < shown));
      }
      if (state.t > sc.length) {
        if (state.auto) setMode(state.mode === 'sign' ? 'voice' : 'sign');
        else { state.playing = false; stage?.setActive({}); setPaused(true); }
      }
    }

    // Sound bars: the listener's audio in voice mode, the glasses' voice in sign mode.
    const loud = state.playing && ((state.mode === 'voice' && state.step === 0) || (state.mode === 'sign' && state.step === 3));
    waves.forEach((w) => {
      const on = loud && w.el.closest(state.mode === 'voice' ? '.hud-heard' : '.hud-say');
      w.bars.forEach((b, j) => {
        const v = on ? 0.25 + 0.75 * Math.abs(Math.sin(performance.now() / 160 + j * 0.9 + w.seed) * Math.sin(performance.now() / 410 + j * 0.37)) : 0.12;
        b.style.transform = `scaleY(${v.toFixed(3)})`;
      });
    });
  }

  function setPaused(paused) {
    if (!pauseBtn) return;
    pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseBtn.querySelector('span').textContent = paused ? 'Play' : 'Pause';
  }
  tabs.forEach((b) => b.addEventListener('click', () => {
    state.auto = !reducedMotion;
    setPaused(false);
    setMode(b.dataset.modeTab, { play: true });
  }));
  pauseBtn?.addEventListener('click', () => {
    const resume = pauseBtn.getAttribute('aria-pressed') === 'true';
    setPaused(!resume);
    state.auto = resume && !reducedMotion;
    if (!resume) { state.playing = false; stage?.setActive({}); return; }
    if (state.t >= SCRIPT[state.mode].length - 0.05 || state.step < 0) setMode(state.mode, { play: true });
    else state.playing = true;
  });
  if (reducedMotion) setPaused(true);

  setMode(reducedMotion ? 'voice' : 'sign', { play: !reducedMotion });

  return {
    tick,
    get mode() { return state.mode; },
    get step() { return state.step; },
    set visible(v) { state.visible = v; },
  };
}
