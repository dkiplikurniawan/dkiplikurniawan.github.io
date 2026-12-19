// SPROUT page: builds the static content from config.js, then starts the two 3D experiences.
import { GLB, GALLERY, SPROUT_SPECS, STEPS } from './config.js';
import { LEG_COUNT, adoptGLB } from './sproutModel.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
document.documentElement.classList.toggle('reduced-motion', reduced);
document.documentElement.classList.toggle('coarse', coarse);

// ---------------------------------------------------------------- content from config
function renderStatic() {
  const specs = $('#specs');
  if (specs) {
    specs.innerHTML = SPROUT_SPECS.map((s) => {
      const known = s.value !== null && s.value !== undefined && s.value !== '';
      return `<div><dt>${s.label}</dt><dd class="${known ? '' : 'tbd'}">${known ? `${s.value}${s.unit ? ` ${s.unit}` : ''}` : 'To be measured'}</dd></div>`;
    }).join('');
  }
  $$('[data-leg-count]').forEach((el) => { el.textContent = String(LEG_COUNT); });

  const gallery = $('#gallery');
  if (gallery) {
    gallery.innerHTML = GALLERY.map((g) => `<figure><img src="${g.src}" width="${g.width}" height="${g.height}" loading="lazy" decoding="async" alt="${g.alt.replace(/"/g, '&quot;')}"><figcaption>${g.caption}</figcaption></figure>`).join('');
    gallery.closest('[data-gallery-block]')?.toggleAttribute('hidden', GALLERY.length === 0);
  }

  const steps = $('#steps');
  if (steps) {
    steps.innerHTML = STEPS.map((s, i) => `<li><button type="button" data-step="${i}"><span class="step-num">${String(i + 1).padStart(2, '0')}</span><span>${s.title}</span></button></li>`).join('');
  }
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (err) {
    return false;
  }
}

// ---------------------------------------------------------------- 3D
async function boot() {
  const [{ createForest }, { createInspector }] = await Promise.all([import('./forest.js'), import('./inspector.js')]);
  const walk = $('#walk');
  const forest = createForest({
    canvas: $('#forest-canvas'), section: walk, captionsEl: $('#captions'), progressEl: walk, reducedMotion: reduced,
  });
  if (!forest) { document.documentElement.classList.add('no-webgl'); return; }

  const viewer = $('#viewer');
  let inspector = null;
  const makeInspector = () => {
    inspector = createInspector({
      root: viewer,
      canvas: $('#inspector-canvas'),
      reducedMotion: reduced,
      coarse,
      ui: {
        explode: $('#explode'), explodeOut: $('#explode-out'), presets: $$('[data-explode-preset]'),
        modes: $$('[data-mode]'), labelsToggle: $('#labels-toggle'), backdrops: $$('[data-backdrop]'),
        reset: $('#reset-camera'), orbit: $$('[data-orbit]'), pan: $('#pan-toggle'), zoom: $('#zoom-toggle'),
        hint: $('#zoom-hint'), steps: $$('#steps [data-step]'), prev: $('#step-prev'), next: $('#step-next'),
        clear: $('#step-clear'), stepNote: $('#step-note'), labels: $('#labels'), list: $('#parts-list'), panel: $('#panel'),
      },
    });
    if (!inspector) viewer.classList.add('no-webgl');
    return inspector;
  };

  // Render only what is on screen.
  const watch = (el, onChange, rootMargin = '0px') => new IntersectionObserver((entries) => entries.forEach((e) => onChange(e.isIntersecting)), { rootMargin }).observe(el);
  watch(walk, (on) => { forest.visible = on; });
  watch(viewer, (on) => {
    if (on && !inspector) makeInspector();
    if (inspector) inspector.visible = on;
  }, '200px 0px');

  // Optional Blender model.
  if (GLB.enabled) {
    try {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().loadAsync(GLB.url);
      forest.setModel(adoptGLB(gltf.scene, { scale: GLB.scale }));
      const second = await new GLTFLoader().loadAsync(GLB.url);
      if (!inspector) makeInspector();
      inspector?.setModel(adoptGLB(second.scene, { scale: GLB.scale }));
    } catch (err) {
      // Keep the procedural model if the file is missing or cannot be parsed.
    }
  }

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    if (!document.hidden) {
      forest.frame(dt, t);
      inspector?.frame(dt, t);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.addEventListener('resize', () => forest.invalidate(), { passive: true });
  document.documentElement.classList.add('webgl-ready');
}

// ---------------------------------------------------------------- page UI
function initPanelDrawer() {
  const btn = $('#panel-toggle');
  const panel = $('#panel');
  if (!btn || !panel) return;
  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Fewer controls' : 'More controls';
    panel.classList.toggle('is-open', open);
  });
}

// The top bar gets a solid backing once the forest walk is behind us.
function initTopbar() {
  const bar = $('.topbar');
  const walk = $('#walk');
  if (!bar || !walk) return;
  const update = () => bar.classList.toggle('is-solid', window.scrollY > walk.offsetHeight - window.innerHeight * 0.6);
  window.addEventListener('scroll', update, { passive: true });
  update();
}

renderStatic();
initPanelDrawer();
initTopbar();
if (webglAvailable()) boot().catch((err) => { document.documentElement.classList.add('no-webgl'); console.error('SPROUT 3D could not start:', err); });
else document.documentElement.classList.add('no-webgl');
