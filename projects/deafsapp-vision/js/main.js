// Boots the DEAFSAPP Vision page: the hero demo, the lens view and the hardware inspector.
import { PARTS, SPECS } from './config.js';

const $ = (s) => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduced) document.documentElement.classList.add('reduced-motion');

// Specs table: nothing is chosen yet, and the page says so.
const specs = $('#specs');
if (specs) {
  SPECS.forEach((s) => {
    const row = document.createElement('div');
    row.innerHTML = `<dt>${s.label}</dt><dd>${s.value == null ? '<span class="tbd">To be chosen</span>' : `${s.value} ${s.unit}`}</dd>`;
    specs.append(row);
  });
}
const partCount = $('#part-count');
if (partCount) partCount.textContent = String(PARTS.length);

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch (e) {
    return false;
  }
}

async function boot() {
  if (!hasWebGL()) { document.documentElement.classList.add('no-webgl'); return; }
  const [{ createHeroStage }, { createSigner }, { createLandmarks }, { createDemo }, { createInspector }] = await Promise.all([
    import('./heroStage.js'), import('./signer.js'), import('./landmarks.js'), import('./demo.js'), import('./inspector.js'),
  ]);
  const stage = createHeroStage({ canvas: $('#hero-canvas'), reducedMotion: reduced });
  if (!stage) { document.documentElement.classList.add('no-webgl'); return; }
  const signer = createSigner({ canvas: $('#signer-canvas'), reducedMotion: reduced });
  const landmarks = createLandmarks($('#cam-svg'));
  const demo = createDemo({ root: $('#hero'), stage, signer, landmarks, reducedMotion: reduced });
  const inspector = createInspector({ canvas: $('#insp-canvas'), labelsEl: $('#insp-labels'), panel: $('#insp-panel'), reducedMotion: reduced });

  const watch = (el, cb) => new IntersectionObserver(([e]) => cb(e.isIntersecting), { rootMargin: '120px' }).observe(el);
  watch($('#hero'), (on) => { stage.visible = on; if (signer) signer.visible = on; demo.visible = on; });
  if (inspector) watch($('#insp-stage'), (on) => { inspector.visible = on; });
  window.addEventListener('resize', () => { stage.visible = stage.visible; }, { passive: true });

  document.documentElement.classList.add('webgl-ready');
  let last = performance.now();
  function loop(now) {
    const raw = Math.min(0.25, (now - last) / 1000);
    const dt = Math.min(0.05, raw);
    last = now;
    demo.tick(raw); // the conversation runs on real time, even when frames are slow
    stage.frame(dt);
    if (signer && demo.mode === 'voice') signer.frame(dt);
    if (demo.mode === 'sign' && stage.visible) landmarks.draw(dt);
    inspector?.frame(dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
boot();

// The top bar gets a solid backing once the hero is behind us.
const bar = $('.topbar');
const hero = $('#hero');
if (bar && hero) new IntersectionObserver(([e]) => bar.classList.toggle('is-solid', !e.isIntersecting), { rootMargin: '-64px 0px 0px 0px' }).observe(hero);
