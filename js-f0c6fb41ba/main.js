// The split player stages each journey on one scene, presents its pane, then advances the shared HUD and transport.
import * as THREE from 'three';
import { paneRects, PORTRAIT_QUERY } from './layout.js';
import { makePost } from './post.js';
import { makeSky, dayLook, look } from './sky.js';
import { ease, span } from './ai.js';
import { CHAPTERS, chapterAt } from './film.js';
import * as split from './split.js';
import { delivered, stacked } from './holds.js';
import { makePane, paneHUD, makeSharedHUD } from './hud.js';
import * as clock from './clock.js';
import { buildPort } from './sets/port.js';
import { buildTransload } from './sets/transload.js';
import { follow } from './follow.js';
import { makeScore } from './score.js';
import { cullFleets } from './kit.js';

const { BEATS, TOTAL, beatAt, side } = split;
const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);
// reduced motion: the OS setting, or ?reduce=1 to check it in dev; the root's .reduce class turns off the HUD's motion
const reduced = qs.has('reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('reduce', reduced);
const coarse = matchMedia('(pointer: coarse)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

function veil(p, msg) { $('veilBar').style.width = Math.round(p * 100) + '%'; if (msg) $('veilMsg').textContent = msg; }
function fail(msg) { const m = $('veilMsg'); m.className = 'err'; m.textContent = msg; $('veilBar').style.background = 'var(--p-sentinel)'; }

// ---------------------------------------------------------------- renderer, camera, scenes
const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  if (!renderer.capabilities.isWebGL2) throw new Error('no webgl2');
} catch (e) {
  fail('This film needs WebGL 2, and this browser or device has it turned off. Try a current desktop browser.');
  throw e;
}
const maxScale = coarse ? 0.85 : 1;
// detail: the radius, in CSS pixels, under which a fleet's part is skipped (kit.js cullFleets); a phone draws fewer
const quality = { renderScale: maxScale, msaa: coarse ? 2 : 4, shadowMap: coarse ? 1024 : 2048, detail: coarse ? 2 : 1 };
// The renderer uses drawing-buffer pixels. CSS rectangles are measured separately for HUD and camera work.
const pinnedScale = Number(qs.get('scale'));
if (pinnedScale > 0) quality.renderScale = Math.min(1, pinnedScale);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;

const camera = new THREE.PerspectiveCamera(36, 2.2, 0.3, 5000);
const scene = new THREE.Scene(), holo = new THREE.Scene();
const panes = [makePane('left', 'Today', 1), makePane('right', 'With Glīd', 2)];
let dirty = true, targetWidth = 2, targetHeight = 2;
function layout() {
  const area = $('pictures').getBoundingClientRect(), W = area.width, H = area.height;
  const ratio = Math.min(devicePixelRatio || 1, 2), w = Math.max(2, Math.round(W * ratio)), h = Math.max(2, Math.round(H * ratio));
  const portrait = matchMedia(PORTRAIT_QUERY).matches, rects = paneRects(w, h, portrait);
  canvas.style.top = area.top + 'px'; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  renderer.setSize(w, h, false);
  targetWidth = Math.max(rects[0].w, rects[1].w);
  targetHeight = Math.max(rects[0].h, rects[1].h);
  panes.forEach((p, i) => {
    p.rect = rects[i];
    p.portrait = portrait;
    p.css = p.root.getBoundingClientRect();
    for (const chip of p.chips) chip.w = 0;
    p.cache.loopSize = null;
  });
  dirty = true;
}
layout();
addEventListener('resize', layout);
new ResizeObserver(layout).observe($('pictures'));

const sky = makeSky(renderer, quality);
scene.add(sky.dome, sky.key, sky.fill, sky.target);
const post = makePost(renderer, quality, targetWidth, targetHeight);
// three.js's own handler, added first, has rebuilt its GPU state; the light baked at boot comes back empty, the new
// shadow map needs the ?debug shadow counter again, and a paused film draws only when dirty
canvas.addEventListener('webglcontextrestored', () => { sky.rebake(); if (qs.has('debug')) countShadows(); dirty = true; });

// ---------------------------------------------------------------- the film state
const S = {};
const ctx = { T: 0, camera, flash: 0, tm: null, clock, ambient: { phase: 0, entry: 0, minute: 0, minAt: split.minAt } };
let T = 0, playing = false;

// the light: a chapter or shot may fix a look; otherwise it follows the clock's hour of the day
function applySky(L, set) {
  sky.apply(L);
  scene.environment = sky.state.env; scene.environmentIntensity = sky.state.envIntensity;
  const a = post.air.uniforms;
  a.uSunDir.value.copy(L.sunDir);
  a.uSunColor.value.copy(L.sunLight).multiplyScalar(0.05);
  a.uHaze.value = L.haze[0]; a.uHazeH.value = L.haze[1];
  a.uHazeColor.value.copy(L.hazeColor);
  a.uGroundFog.value = L.fog[0]; a.uGroundFogH.value = L.fog[1];
  const f = post.fin.uniforms;
  f.uExposure.value = L.exposure; f.uTint.value.set(...L.tint);
  if (reduced) { f.uGrain.value = 0.012; f.uAberr.value = 0; }
  post.bloom.strength = L.bloom;
  if (set && set.lamps) set.lamps(L.lamps);
}
// hide every piece of the intelligence layer in a set; the chapter's actions bring back what they use
function resetHolo(set) { for (const o of set.holo.children) if (o.userData && typeof o.userData.set === 'function') o.userData.set(0, 0); }

// key: the set the chapter uses at this moment (c.set, or c.setAt(t) for a chapter that changes sets partway through)
function stage(c, key) {
  for (const k in S) { const on = k === key; S[k].world.visible = on; S[k].holo.visible = on; }
  resetHolo(S[key]);
  c.enter(S, key);
}

// ---------------------------------------------------------------- the viewer's own view
// drag the picture to swing the camera around what the shot looks at (yaw) and up or down (pitch, never lower than 2°
// above level); wheel or pinch to move in and out (a factor on the shot's distance). It's an offset on the director's
// camera and never film state: the next cut clears it, as do a double-click and the Reset view button
const PHI_MIN = 0.08, PHI_MAX = Math.PI / 2 - 0.035;
const viewOn = (v) => v.yaw !== 0 || v.pitch !== 0 || v.zoom !== 1;
function setView(yaw, pitch, zoom, key) {
  for (const p of panes) if (!key || key === p.key) {
    const v = p.view;
    v.yaw = yaw; v.pitch = THREE.MathUtils.clamp(pitch, PHI_MIN - v.phi0, PHI_MAX - v.phi0); v.zoom = THREE.MathUtils.clamp(zoom, 0.35, 3);
  }
  $('resetView').hidden = !panes.some((p) => viewOn(p.view)); dirty = true;
}
function resetView(key) {
  for (const p of panes) if (!key || key === p.key) {
    Object.assign(p.view, { yaw: 0, pitch: 0, zoom: 1 });
  }
  $('resetView').hidden = !panes.some((p) => viewOn(p.view)); dirty = true;
}
function paneAt(x, y) {
  const r = panes[0].css;
  return x < r.right && y < r.bottom ? panes[0] : panes[1];
}
{
  const ptrs = new Map(); let owner, pinch0 = 0, zoom0 = 1;
  const spread = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || ptrs.size >= 2) return;
    if (!ptrs.size) owner = paneAt(e.clientX, e.clientY);
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, pane: paneAt(e.clientX, e.clientY) });
    canvas.classList.add('grabbing');
    if (ptrs.size === 2) { pinch0 = spread(); zoom0 = owner.view.zoom; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      const v = p.pane.view, k = Math.PI / p.pane.css.height;
      setView(v.yaw - dx * k, v.pitch - dy * k, v.zoom, p.pane.key);
    } else setView(owner.view.yaw, owner.view.pitch, zoom0 * pinch0 / spread(), owner.key);
  });
  const drop = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size) owner = ptrs.values().next().value.pane;
    else canvas.classList.remove('grabbing');
  };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); const p = paneAt(e.clientX, e.clientY), v = p.view;
    setView(v.yaw, v.pitch, v.zoom * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.key);
  }, { passive: false });
  canvas.addEventListener('dblclick', (e) => resetView(paneAt(e.clientX, e.clientY).key));
}

// ---------------------------------------------------------------- camera
const _look = new THREE.Vector3(), _off = new THREE.Vector3(), _sph = new THREE.Spherical();
function applyCam(sh, Tn, view, targetH) {
  let dist = sh.p.distanceTo(sh.l);
  camera.position.copy(sh.p);
  _look.copy(sh.l);
  if (!reduced && !sh.still) {
    // a slow, deterministic drift, as if the camera breathes
    const a = Math.min(dist, 400) * 0.0035;
    camera.position.x += (Math.sin(Tn * 0.53) + 0.5 * Math.sin(Tn * 1.31 + 1.7)) * a;
    camera.position.y += (Math.sin(Tn * 0.71 + 0.4) + 0.4 * Math.sin(Tn * 1.77)) * a * 0.6;
    _look.x += Math.sin(Tn * 0.37 + 2.1) * a * 0.5; _look.y += Math.sin(Tn * 0.61) * a * 0.3;
  }
  // the viewer's offset, about the look point
  _sph.setFromVector3(_off.subVectors(camera.position, _look)); view.phi0 = _sph.phi;
  if (viewOn(view)) {
    _sph.theta += view.yaw; _sph.phi = THREE.MathUtils.clamp(_sph.phi + view.pitch, PHI_MIN, PHI_MAX); _sph.radius *= view.zoom;
    camera.position.copy(_look).add(_off.setFromSpherical(_sph)); camera.position.y = Math.max(camera.position.y, 1.2);
    dist = camera.position.distanceTo(_look);
  }
  camera.lookAt(_look);
  const k = Math.max(1, Math.pow(2.0 / camera.aspect, 0.6));
  camera.fov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(sh.fov) / 2) * k) * 180 / Math.PI;
  camera.near = sh.near ?? 0.3; camera.far = sh.far ?? 6000;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const f = post.fin.uniforms, h = targetH;
  f.uDof.value = sh.ap ? 9 * h / 1000 : 0;
  f.uFocus.value = sh.focus === 'look' || !sh.focus ? dist : sh.focus;
  f.uAperture.value = sh.ap ?? 0;
}

// One physical scene, fully staged and consumed before the other pane can change any actor or fleet.
const sharedHUD = makeSharedHUD(seek, () => { seek(0); play(); });
const measured = { left: {}, right: {}, frameMs: 0 };
function renderAt(Ts, warm = false) {
  const tic = performance.now(), { beat } = beatAt(Ts), shared = split.timerAt(Ts), stories = side(Ts), notes = [];
  const targetH = post.setSize(targetWidth, targetHeight);
  ctx.ambient.phase = Ts; ctx.ambient.minute = shared.min; ctx.ambient.entry = beat.start;
  for (const p of panes) {
    const story = stories[p.key], { To, local: t } = story, { c } = chapterAt(To);
    const tm = clock.timerAt(To), key = c.setAt ? c.setAt(t) : c.set, set = S[key];
    ctx.T = To; ctx.tm = tm;
    stage(c, key);
    ctx.poseBackground = true; ctx.flash = 0; c.act(t, S, ctx);
    const held = story.hold ? (p.part === 1 ? stacked : delivered) : null;
    const shot = held || c.shots.find((s) => t >= s.t0 && t < s.t1) || c.shots.at(-1);
    const v = p.view;
    const identity = held ? story.id + '/hold/' + t : shot;
    if (v.shot !== identity) { v.shot = identity; if (viewOn(v)) resetView(p.key); }
    camera.aspect = p.css.width / Math.max(1, p.css.height);
    const sh = shot.cam(t, S, ctx);
    applyCam(sh, Ts, v, targetH);
    ctx.poseBackground = false; ctx.flash = 0; c.act(t, S, ctx);
    applySky(sh.look ? look(sh.look) : c.look ? look(c.look) : dayLook(shared.hour), set);
    const [center, extent] = sh.shadow ?? [sh.l, 120];
    sky.aim(center, extent * THREE.MathUtils.clamp(v.zoom, 1, 2));
    sky.uniforms.uTime.value = Ts;
    sky.uniforms.uCloudT.value = Ts + (reduced ? 0 : shared.min * 0.25);
    set.follow.update(set.box, camera, (shot.follow ?? c.follow) === false ? 0 : 1, p.css.height);
    set.frame(Ts, shared);
    cullFleets(camera, p.css.height, quality.detail);
    const f = post.fin.uniforms;
    f.uTime.value = Ts; f.uFlash.value = ctx.flash; f.uFade.value = ease(span(Ts, 0, 1.8));
    shadowCalls = 0;
    post.render(scene, holo, camera, p.rect, p.css);
    measured[p.key] = { ...post.sceneInfo, shadow: shadowCalls };
    if (!warm) paneHUD(p, story, c, beat, shared, tm, reduced, S, ctx, notes);
  }
  if (!warm) sharedHUD(Ts, beat, shared, reduced, scrubbing, notes);
  measured.frameMs = performance.now() - tic;
}

// ---------------------------------------------------------------- transport
let scrubbing = false, wasPlaying = false;
const ICON_PAUSE = '<path d="M2 1h3v10H2zM7 1h3v10H7z"/>', ICON_PLAY = '<path d="M2 1l9 5-9 5z"/>';
function setPlayUI() { $('playIcon').innerHTML = playing ? ICON_PAUSE : ICON_PLAY; $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play'); }
function play() { if (T >= TOTAL - 0.05) seek(0); playing = true; setPlayUI(); $('start').hidden = true; }
function pause() { playing = false; setPlayUI(); dirty = true; }
function seek(t) { T = THREE.MathUtils.clamp(Number.isFinite(t) ? t : 0, 0, TOTAL); dirty = true; score.jump(); }
$('play').addEventListener('click', () => (playing ? pause() : play()));
$('resetView').addEventListener('click', () => resetView());
$('startBtn').addEventListener('click', play);
$('scrub').max = TOTAL.toFixed(2);
$('scrub').addEventListener('pointerdown', () => { scrubbing = true; wasPlaying = playing; playing = false; });
$('scrub').addEventListener('input', (e) => seek(+e.target.value));
const endScrub = () => { if (!scrubbing) return; scrubbing = false; if (wasPlaying) play(); else setPlayUI(); };
for (const event of ['pointerup', 'pointercancel', 'change']) $('scrub').addEventListener(event, endScrub);
// a button reached from the keyboard keeps its own Space; a clicked one leaves Space to play and pause
const keyFocus = (el) => { try { return el.tagName === 'BUTTON' && el.matches(':focus-visible'); } catch (e) { return false; } };
addEventListener('keydown', (e) => {
  if ($('veil') && !$('veil').classList.contains('gone')) return;
  if (e.target.tagName === 'INPUT' && !/^[1-7]$/.test(e.key) && e.key !== ' ' && e.key !== 'm' && e.key !== 'M' && e.key !== '<' && e.key !== '>') return;
  if (e.key === ' ' && keyFocus(e.target)) return;
  if (e.key === ' ' || e.key === 'k') { e.preventDefault(); playing ? pause() : play(); }
  else if (e.key === 'ArrowRight') seek(T + 5);
  else if (e.key === 'ArrowLeft') seek(T - 5);
  else if (/^[1-7]$/.test(e.key)) seek(BEATS[+e.key].start);
  else if ((e.key === 'm' || e.key === 'M') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && score.supported) toggleSound();
  else if ((e.key === '>' || e.key === '<') && !e.metaKey && !e.ctrlKey) setSpeed(speed + (e.key === '>' ? 1 : -1));
});

// ---------------------------------------------------------------- sound: an original score, synthesized live, that follows T
const score = makeScore(BEATS, { debug: qs.has('debug') });
const SOUND_KEY = 'glid-split.sound';
const ICON_SOUND = '<path d="M1 4.2h2.2l3.2-2.6v8.8L3.2 7.8H1z"/><path class="s" d="M8 4.3a2.4 2.4 0 0 1 0 3.4M9.4 2.8a4.4 4.4 0 0 1 0 6.4"/>';
const ICON_MUTE = '<path d="M1 4.2h2.2l3.2-2.6v8.8L3.2 7.8H1z"/><path class="s" d="M8.3 4.5l3 3m0-3l-3 3"/>';
let soundOn = true;
try { soundOn = localStorage.getItem(SOUND_KEY) !== '0'; } catch (e) { /* storage blocked: sound stays on */ }
// a toggle keeps one name, "Sound", and says on or off through aria-pressed
function setSoundUI() { $('sound').setAttribute('aria-pressed', String(soundOn)); $('soundIcon').innerHTML = soundOn ? ICON_SOUND : ICON_MUTE; }
function toggleSound() {
  soundOn = !soundOn;
  try { localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0'); } catch (e) { /* not remembered, still applied */ }
  score.setOn(soundOn); score.unlock(); setSoundUI();
}
if (score.supported) { score.setOn(soundOn); setSoundUI(); $('sound').addEventListener('click', toggleSound); }
else $('sound').hidden = true;
// playback speed: 1×, 2× or 3× for the picture and the music; the film's own clock and its badge are unchanged
const SPEEDS = [1, 2, 3];
let speed = 1;
function setSpeed(s) {
  speed = Math.min(SPEEDS[SPEEDS.length - 1], Math.max(SPEEDS[0], s));
  const b = $('speed'); b.textContent = speed + '×'; b.classList.toggle('fast', speed !== 1); b.setAttribute('aria-label', `Playback speed ${speed}×`);
  score.setRate(speed);
}
$('speed').addEventListener('click', () => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]));
// browsers hold audio until a gesture: the first press or key anywhere wakes it, in step with the picture. The Sound
// button wakes it itself, after it has set on or off, so a first click to mute never plays a moment first.
const unlock = (e) => { if (!(e.target && e.target.closest && e.target.closest('#sound'))) score.unlock(); };
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(ev, unlock, { capture: true, passive: true });

// ---------------------------------------------------------------- the loop, with quality that follows the frame rate
let last = performance.now(), facc = 0, fn = 0;
function adapt(dt) {
  facc += dt; fn++;
  if (facc < 2.5) return;
  const avg = facc / fn; facc = 0; fn = 0;
  if (avg > 1 / 34 && quality.renderScale > 0.55) quality.renderScale = Math.max(0.55, +(quality.renderScale - 0.12).toFixed(2));
  else if (avg < 1 / 57 && quality.renderScale < maxScale) quality.renderScale = Math.min(maxScale, +(quality.renderScale + 0.05).toFixed(2));
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (playing) {
    T += dt * speed; dirty = true; if (!(pinnedScale > 0)) adapt(dt);
    if (T >= TOTAL) { T = TOTAL; playing = false; setPlayUI(); }
  }
  score.frame(T, playing);
  if (!dirty) return;
  dirty = false;
  renderAt(T);
}

// ---------------------------------------------------------------- checks, for the console with ?debug
// what the scene pass drew last frame (calls, tris) and what its shadow map drew (shadow: three.js leaves those out of
// renderer.info, so with ?debug the shadow map's render is counted), and a hash of the frame at film time t (seek in,
// render, read the pixels), so "any T renders the same however you reach it" can be tested
let shadowCalls = 0;
function countShadows() {
  const sm = renderer.shadowMap, r0 = sm.render;
  sm.render = function (lights, ...a) { const c0 = renderer.info.render.calls; r0.call(this, lights, ...a); if (lights.length) shadowCalls = renderer.info.render.calls - c0; };
}
function stats() { return { left: { ...measured.left }, right: { ...measured.right }, frameMs: measured.frameMs }; }
function hashAt(t) {
  seek(t); renderAt(T);
  const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let a = 2166136261 >>> 0; for (let i = 0; i < px.length; i += 7) { a ^= px[i]; a = Math.imul(a, 16777619) >>> 0; }
  return a.toString(16);
}

// ---------------------------------------------------------------- boot
async function boot() {
  veil(0.03, 'Loading type');
  await Promise.race([Promise.all(['600 44px Sora', '600 30px Sora', '400 30px Manrope', '700 92px "JetBrains Mono"', '500 22px "JetBrains Mono"'].map((f) => document.fonts.load(f))).catch(() => {}), wait(3500)]);
  const builds = [['port', 'The terminal', buildPort], ['transload', 'The transload', buildTransload]];
  for (let k = 0; k < builds.length; k++) {
    const [key, label, fn] = builds[k];
    veil(0.08 + 0.5 * k / builds.length, 'Building ' + label.toLowerCase());
    await nextFrame();
    const s = fn({ renderer });
    s.world.visible = s.holo.visible = false;
    if (s.box) { s.follow = follow(); s.holo.add(s.follow.group); }   // the box we follow, picked out in every shot
    scene.add(s.world); holo.add(s.holo);
    S[key] = s;
  }
  veil(0.62, 'Baking the light'); await nextFrame();
  sky.bakeAll();
  // render each chapter once behind the veil so shaders, textures and buffers are ready before they are needed
  layout();
  if (qs.has('debug')) countShadows();
  for (let i = 0; i < BEATS.length; i++) {
    veil(0.7 + 0.28 * i / BEATS.length, 'Setting the scene');
    await nextFrame();
    renderAt(BEATS[i].start + Math.min(6, BEATS[i].dur / 2), true);
  }
  // the beat a #beat link names, if any
  const hashBeat = () => BEATS.find((c) => '#' + c.id === location.hash);
  const b0 = hashBeat();
  const t0 = qs.has('t') ? +qs.get('t') : b0 ? b0.start : 0;
  seek(t0); renderAt(T);
  // a later #beat link seeks to that beat's start; any other hash leaves the film where it is
  addEventListener('hashchange', () => { const b = hashBeat(); if (b) seek(b.start); });
  veil(1, '');
  if (qs.has('debug')) window.__film = { id: 'glid-split', S, seek, play, pause, setSpeed, get speed() { return speed; }, get T() { return T; }, renderer, camera, quality, beatAt, BEATS, side, chapterAt, CHAPTERS, renderAt, THREE, score, clock: split, sky, stats, hashAt, view: { left: panes[0].view, right: panes[1].view }, setView, resetView };
  const lift = () => { $('veil').classList.add('gone'); setTimeout(() => $('veil').remove(), 1200); };
  requestAnimationFrame(loop);
  if (qs.has('pause') || qs.has('t')) { lift(); setPlayUI(); dirty = true; return; }
  // browsers hold sound until a press, so the film waits for one: Start lifts the veil and plays, music and all
  $('veilMsg').textContent = 'Ready';
  // focus Start only when the page already has it: beside a chat, taking focus would pull keys out of the composer
  const go = $('go'); go.hidden = false; $('vhint').hidden = false; if (document.hasFocus()) go.focus({ preventScroll: true });
  go.addEventListener('click', () => { score.unlock(); lift(); play(); }, { once: true });
}
setPlayUI();
boot().catch((e) => { console.error(e); fail('The film could not load: ' + (e && e.message ? e.message : e) + '. Reload the page to try again.'); });
