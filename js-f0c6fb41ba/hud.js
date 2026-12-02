// Each pane owns its HUD nodes and measurements. Project labels before the next pane stages the scene.
import * as THREE from 'three';
import { PILLAR, env, ease, span, clamp01 } from './ai.js';
import * as clock from './clock.js';
import { BEATS, TOTAL, tripsAt, loopsAt } from './split.js';
import { paneCaption } from './copy-source.js';

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const mark = (h = '') => `<svg viewBox="0 0 172 40" role="img" aria-label="Glīd"${h}><use href="#glid-mark"/></svg>`;
const PARTY = { terminal: 'Terminal', carrier: 'Carrier', cbp: 'CBP', trucker: 'Trucker', chassis: 'Chassis pool' };
const PNAME = { ...Object.fromEntries(Object.entries(PILLAR).map(([k, v]) => [k, v.name])), ...PARTY, glid: 'Glīd', warn: 'Risk', money: 'Demurrage' };
const TT = clock.totals.today, TG = clock.totals.glid, fs = clock.fmtShort;
// a round trip's length, kept on one line (2h 25m)
const loopText = fs(clock.LOOP).replace(' ', '\u00a0');
function cardHTML(k) {
  if (k.kind === 'title') return `<div class="card card-title"><div class="mark">${mark()}</div><h1>Ship to Shore: Side by Side</h1><p class="sub">One import box. Two journeys on the same clock.</p></div>`;
  if (k.kind === 'quote') return `<div class="card card-quote"${k.top ? ` style="top: ${k.top}"` : ''}><p class="over">${esc(k.over)}</p><p class="big">${esc(k.big)}</p>${k.sub ? `<p class="sub">${esc(k.sub)}</p>` : ''}</div>`;
  if (k.kind === 'compare') {
    const row = (h, a, b, as = '', bs = '') => `<tr><th scope="row">${h}</th><td>${a}${as ? `<small>${as}</small>` : ''}</td><td class="g">${b}${bs ? `<small>${bs}</small>` : ''}</td></tr>`;
    return `<div class="card card-compare"><p class="over">The same box, the same call</p><h2>Ship to shore, two ways.</h2>
      <table class="cmp"><thead><tr><th></th><th>Today</th><th class="g">With Glīd</th></tr></thead><tbody>
      ${row('Ship tied up → box at the transload door', fs(TT.door), fs(TG.door))}
      ${row('Crane hook → transload door', fs(TT.hookToDoor), fs(TG.hookToDoor))}
      ${row('Round trips in the same time', '1 box, one way', TG.trips, 'hook → door in ' + fs(TT.hookToDoor), 'one Stōrm: deliver, return, pick up')}
      ${row('Crane lifts needed', TT.lifts, TG.lifts, `${TT.lifts - TT.rehandles} of the box + ${TT.rehandles} rehandles`, 'straight from the hook')}
      ${row('Machines that hold it', TT.machines, TG.machines, 'STS crane, yard tractor, RTG, dray truck', 'STS crane, Stōrm')}
      ${row('Handoffs', TT.handoffs, TG.handoffs, '', 'ship → crane → Stōrm → door 3')}
      ${row('Free time used', fs(TT.freeUsed).replace(/ \d+m$/, '') + ' of 4 working days', 'none')}
      ${row('Gate queue and truck visit', TT.visit + ' min', 'none', '', 'left on rail')}
      </tbody></table>
      <p class="foot">With Glīd the pallets reach the consignee at ${fs(TG.pallets)} after all fast. Round trips assume one Stōrm on a loop of ${loopText} (out ${fs(clock.OUT)}, unload ${clock.UNLOAD}, back ${clock.BACK}, ${clock.SWAP} under crane 3), with a crane slot at each return. Today’s column is a typical case built from sourced, dated public figures; Glīd’s is an illustrative scenario: design intent, subject to testing and validation.</p></div>`;
  }
  if (k.kind === 'end') return `<div class="card card-end"><div class="mark">${mark()}</div>
      <p class="tagline">Road<span>\\</span>Rail synchronized</p><p class="unit">Stōrm <span>\\</span> Rāden <span>\\</span> EZRA-1SIX</p>
      <p class="credit">After IANA’s “AI: An Intelligent Container Journey” (<a href="https://www.intermodal.org/an-intelligent-container-journey" target="_blank" rel="noopener">intermodal.org</a>). Port figures: the World Bank’s port performance index (2024), LA/LB dwell data (Sept–Oct 2026), a California carrier tariff (Aug 6, 2026), PierPass and the Clean Truck Fund, and published port studies, as typical public numbers. Illustrative scenario; capabilities shown are design intent, subject to testing and validation. No real ship, carrier or terminal is shown.</p>
      <button type="button" data-replay><svg viewBox="0 0 12 12" width="12" height="12" fill="currentColor"><path d="M6 1a5 5 0 1 0 5 5h-1.6A3.4 3.4 0 1 1 6 2.6V5l3.2-2.8L6-.6z"/></svg>Watch again</button></div>`;
  return '';
}

const fields = ['lifts', 'machines', 'handoffs', 'rehandles'];
const lastStage = BEATS.findLast((b) => b.n);
const v = new THREE.Vector3();
const cards = {
  title: [{ t0: 1.2, t1: 9.4, kind: 'title' }, { t0: 10.2, t1: 18.6, kind: 'quote', over: 'Mon 01:30 · all fast',
    big: 'One import box. Bay 35 · Row 06 · Tier 84.', sub: 'Follow the box through the terminal today and with Glīd. Both timers start when the ship ties up.' }],
  finale: [{ t0: 0.6, t1: 12, kind: 'compare' }, { t0: 12.6, t1: 23, kind: 'end' }],
};
export function makePane(key, name, part) {
  const root = $(key), el = Object.fromEntries([...root.querySelectorAll('[data-el]')].map((e) => [e.dataset.el, e]));
  el.tally.innerHTML = fields.map((f) => '<div><b>0</b><small>' + f + '</small></div>').join('');
  if (el.tripNote) el.tripNote.textContent = `One Stōrm · a round trip every ${loopText}`;
  const cache = {};
  if (el.loopTail) {
    cache.loopAttrs = new WeakMap();
    const lineCount = el.loopTail.children.length;
    [...el.loopTail.children].forEach((line, k) => line.setAttribute('opacity', (0.9 * (lineCount - k) / lineCount).toFixed(2)));
  }
  return { root, el, key, name, part, content: null, chips: [], lines: [], counts: [...el.tally.querySelectorAll('b')],
    legend: [...root.querySelectorAll('[data-p]')], cache, view: { yaw: 0, pitch: 0, zoom: 1, shot: null, phi0: 1 } };
}

function enter(p, c, copy) {
  const el = p.el;
  p.content = copy;
  p.chapter = c;
  el.tag.textContent = copy.head?.tag || '';
  el.challenge.hidden = !copy.head?.challenge;
  el.challengeK.textContent = p.part === 1 ? 'The cost' : 'The change';
  el.challenge.classList.toggle('good', p.part === 2);
  el.challengeText.textContent = copy.head?.challenge || '';
  el.lines.innerHTML = (copy.lines || []).map((l) => '<li data-state="off" style="--c: var(--p-' + l.p + ')"><span class="pill"><i></i>' + esc(PNAME[l.p]) + '</span><span class="txt">' + esc(l.text) + '</span></li>').join('');
  p.lines = [...el.lines.children];
  el.chips.innerHTML = (c.chips || []).map((k) => '<div class="chip ' + k.p + '" style="--c: var(--p-' + k.p + ')"><span class="stem"></span><span class="dot"></span><div class="box"><span class="k">' + esc(k.k || PNAME[k.p]) + '</span><b>' + esc(k.text) + '</b><small>' + esc(k.sub) + '</small></div></div>').join('');
  p.chips = [...el.chips.children].map((node, j) => ({ node, def: c.chips[j], box: node.querySelector('.box'), w: 0, h: 0 }));
}

function project(p, t, S, ctx) {
  if (!p.chips.length) return;
  const { left, top, width: W, height: H } = p.css, placed = [];
  for (const panel of [p.el.head, p.el.side, p.el.meter, p.el.trips, p.el.lower]) {
    if (!panel || panel.hidden || !panel.offsetWidth) continue;
    const r = panel.getBoundingClientRect();
    placed.push({ x0: r.left - left, x1: r.right - left, y0: r.top - top, y1: r.bottom - top });
  }
  const panels = placed.slice();
  for (const k of p.chips) {
    const opacity = env(t, k.def.t0, k.def.t1, 0.35);
    k.node.style.visibility = 'hidden';
    if (opacity <= 0.01) continue;
    v.copy(k.def.at(S, ctx)).project(ctx.camera);
    if (Math.abs(v.z) > 1 || Math.abs(v.x) >= 1 || Math.abs(v.y) >= 1) continue;
    const x = (v.x + 1) * W / 2, y = (1 - v.y) * H / 2;
    if (panels.some((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1)) continue;
    if (!k.w) { k.w = k.box.offsetWidth; k.h = k.box.offsetHeight; }
    const flip = x + k.w > W - 3, x0 = flip ? x - k.w : x, x1 = x0 + k.w;
    if (x0 < 3 || x1 > W - 3 || y > H - 5 || x < 5 || x > W - 5) continue;
    let bot = y - 33;
    for (const r of placed.filter((r) => x0 < r.x1 + 4 && x1 > r.x0 - 4).sort((a, b) => b.y1 - a.y1)) {
      if (bot > r.y0 - 4 && bot - k.h < r.y1 + 4) bot = r.y0 - 5;
    }
    if (bot - k.h < 3) continue;
    placed.push({ x0, x1, y0: bot - k.h, y1: bot });
    k.node.classList.toggle('flip', flip);
    k.node.style.setProperty('--stem', (y - bot - 5) + 'px');
    k.node.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    k.node.style.opacity = opacity.toFixed(3);
    k.node.style.visibility = 'visible';
  }
}

function meter(el, tm, notes, cache) {
  el.meter.hidden = !tm.meter;
  const f = clock.freeAt(tm.min);
  if (tm.meter) {
    const left = clock.split(f.left), out = tm.id === 'gate' && tm.t > 27.2;
    el.mLeft.textContent = f.started ? left.d + 'd ' + pad(left.h) + 'h left' : 'starts Tue 03:00';
    el.mFill.style.width = ((1 - f.frac) * 100).toFixed(1) + '%';
    el.mBar.classList.toggle('low', f.left < 1440);
    if (cache.out !== out) {
      el.mNote.textContent = out ? 'Out Thursday with $0 demurrage. Gate fees ' + clock.money(clock.GATE_FEE) + '.'
        : 'Miss Friday and the rate is ' + clock.money(clock.TARIFF[0][1]) + ' a day from Monday. Saturday and Sunday are closed.';
      cache.out = out;
    }
    if (f.started && cache.free === false) notes.push('Today: Free time is running. Last Free Day Friday.');
  }
  cache.free = tm.meter ? f.started : null;
}

const frac = (x) => x - Math.floor(x);
function stadium(w, h) {
  const c = h / 2, r = c - 2;
  return `M${c} 2H${w - c}a${r} ${r} 0 0 1 0 ${2 * r}H${c}a${r} ${r} 0 0 1 0 ${-2 * r}Z`;
}
// Clockwise, Stōrm runs out along the top, unloads around the transload end, runs the empty back along the bottom and swaps at the crane end.
function lapPoint(u, w, h) {
  const c = h / 2, r = c - 2, straight = w - h, dwell = clock.UNLOAD;
  if (u < clock.OUT) return { x: c + straight * u / clock.OUT, y: 2 };
  u -= clock.OUT;
  if (u < dwell) { const a = Math.PI * u / dwell; return { x: w - c + r * Math.sin(a), y: c - r * Math.cos(a) }; }
  u -= dwell;
  if (u < clock.BACK) return { x: w - c - straight * u / clock.BACK, y: h - 2 };
  const a = Math.PI * (u - clock.BACK) / clock.SWAP;
  return { x: c - r * Math.sin(a), y: c + r * Math.cos(a) };
}

function loopMeter(el, cache, Ts, rate, reduced) {
  const attr = (node, key, value) => {
    let last = cache.loopAttrs.get(node);
    if (!last) { last = {}; cache.loopAttrs.set(node, last); }
    if (last[key] !== value) { node.setAttribute(key, value); last[key] = value; }
  };
  if (!cache.loopSize) {
    const w = el.loop.clientWidth, h = el.loop.clientHeight;
    if (!w || !h) return;
    cache.loopSize = { w, h };
    const path = stadium(w, h);
    attr(el.loopUnder, 'd', path); attr(el.loopTrack, 'd', path);
    attr(el.loopTick, 'd', `M${h / 2} -1.5v7`);
  }
  const { w, h } = cache.loopSize;
  const point = (laps) => {
    const { x, y } = lapPoint(frac(laps) * clock.LOOP, w, h);
    return { x: x.toFixed(1), y: y.toFixed(1) };
  };
  let laps = loopsAt(Ts);
  const dot = point(laps), hidden = reduced && rate > clock.MAX_PASS_RATE;
  attr(el.loopDot, 'transform', `translate(${dot.x} ${dot.y})`);
  if (hidden !== !!cache.dotHidden) { el.loopDot.toggleAttribute('hidden', hidden); cache.dotHidden = hidden; }
  if (reduced) return;

  // A segment with a null endpoint or one crossing the picture cut collapses onto the dot.
  const lineCount = el.loopTail.children.length;
  let head = dot;
  for (let k = 0; k < lineCount; k++) {
    const past = loopsAt(Ts - 0.12 * (k + 1) / lineCount), end = past === null ? dot : point(past);
    const gap = laps === null || past === null || Math.abs(laps - past) > 0.05;
    const line = el.loopTail.children[k], from = gap ? dot : head, to = gap ? dot : end;
    attr(line, 'x1', from.x); attr(line, 'y1', from.y);
    attr(line, 'x2', to.x); attr(line, 'y2', to.y);
    laps = past; head = end;
  }
}

export function paneHUD(p, story, c, beat, shared, tm, reduced, S, ctx, notes) {
  const { el, cache } = p, t = story.local;
  const caption = paneCaption(p.key, story), { copy } = caption;
  if (p.content !== copy || p.chapter !== c) enter(p, c, copy);
  const finale = beat.id === 'finale', stage = finale ? lastStage : beat;
  const opacity = finale ? (1 - ease(span(shared.t, 0.2, 1.6))).toFixed(3) : '1';
  if (cache.opacity !== opacity) { p.root.style.opacity = opacity; cache.opacity = opacity; }
  const status = story.done ? (p.part === 1 ? 'At the door' : 'Delivered') : 'Since all fast';
  const elapsed = clock.fmtDur(story.elapsed);
  const value = reduced && shared.speed > 90 && !story.done ? elapsed.slice(0, -3) + '--m' : elapsed;
  if (cache.val !== value) { el.elapsed.textContent = value; cache.val = value; }
  if (cache.status !== status) { el.state.textContent = status; cache.status = status; }
  const step = story.done ? status : story.hold ? beat.labels[p.part - 1] : tm.step;
  const trips = el.trips ? tripsAt(ctx.ambient.phase) : null;
  if (el.trips) {
    el.trips.hidden = trips === null;
    if (trips !== null && trips !== cache.trips) el.tripCount.textContent = trips;
    if (trips !== null) loopMeter(el, cache, ctx.ambient.phase, shared.rate, reduced);
    if (trips !== null && cache.tripChapter !== c.id) {
      // a seek can enter reload on any leg, so where the round trip is comes from the model
      const { trip, leg } = clock.roundTripAt(shared.min);
      const where = { unload: 'at the transload door', back: 'running back to crane 3', swap: 'under crane 3', out: 'is under way' }[leg];
      const message = c.id === 'trips' ? 'A round trip counts when crane 3 lifts the empty off and seats the next import on Stōrm.'
        : c.id === 'reload' ? `${trips} round trips complete. Round trip ${trip} ${where}.`
        : `${trips} round trips complete. Round trip ${trip} is under way.`;
      notes.push(p.name + ': ' + message);
    }
    cache.trips = trips; cache.tripChapter = c.id;
  }
  if (trips === null && step !== cache.step && step) notes.push(p.name + ': ' + step + (tm.typical && !story.done && !story.hold ? '. ' + tm.typical : '') + '.');
  cache.step = step;

  if (el.meter) meter(el, tm, notes, cache);
  const ty = clock.tallyOf(p.part, story.To), delta = [];
  fields.forEach((field, i) => {
    const n = ty[field], before = cache[field] ?? 0;
    if (before !== n) {
      p.counts[i].textContent = n;
      delta.push(field + ' ' + (n > before ? '+' : '') + (n - before) + ' to ' + n);
    }
    cache[field] = n;
  });
  if (delta.length) notes.push(p.name + ': ' + delta.join(', ') + '.');
  el.side.hidden = c.id === 'title';
  el.lower.hidden = !copy.head;
  if (copy.head) {
    el.kicker.textContent = pad(stage.n) + ' / ' + stage.labels[p.part - 1];
    const keep = p.root.clientHeight < 680 || p.portrait ? 2 : p.root.clientHeight < 860 ? 3 : 4;
    const newest = copy.lines.findLastIndex((line) => caption.t >= line.at);
    p.lines.forEach((line, i) => {
      const state = i > newest || i <= newest - keep ? 'off' : i === newest ? 'new' : 'old';
      if (line.dataset.state !== state) line.dataset.state = state;
    });
    for (const leg of p.legend) leg.classList.toggle('on', copy.lines.slice(Math.max(0, newest - 1), newest + 1).some((l) => l.p === leg.dataset.p));
    el.lower.style.opacity = caption.fadeEnd == null ? '1' : env(caption.t, 0.2, caption.fadeEnd, caption.fade).toFixed(3);
  }
  if (el.legend) el.legend.hidden = !beat.n || story.hold;
  project(p, t, S, ctx);
}

const fmt = (s) => Math.floor(s / 60) + ':' + pad(Math.floor(s) % 60);
export function makeSharedHUD(seek, replay) {
  const stageEls = BEATS.filter((b) => b.n).map((b) => {
    const el = document.createElement('button'); el.className = 'stage'; el.type = 'button';
    el.innerHTML = '<span class="n">' + b.n + '</span><span class="l">' + b.labels.map((l) => '<span>' + esc(l) + '</span>').join('') + '</span><i class="fill"></i>';
    el.setAttribute('aria-label', 'Stage ' + b.n + '. Today: ' + b.labels[0] + '. With Glīd: ' + b.labels[1]);
    el.addEventListener('click', () => seek(b.start)); $('stages').append(el);
    return { b, el, fill: el.querySelector('.fill') };
  });
  let previous = null, cardEls = [];
  return (T, beat, tm, reduced, scrubbing, notes) => {
    if (previous !== beat) {
      previous = beat;
      const defs = cards[beat.id] || [];
      $('cards').innerHTML = defs.map(cardHTML).join('');
      cardEls = [...$('cards').children].map((el, j) => ({ el, def: defs[j] }));
      $('cards').querySelector('[data-replay]')?.addEventListener('click', replay);
    }
    for (const { el, def } of cardEls) {
      const o = env(tm.t, def.t0, def.t1, 0.8);
      el.style.opacity = o.toFixed(3); el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
    }
    const racing = tm.speed > 90, cal = reduced && racing ? tm.cal.slice(0, -2) + '--' : tm.cal;
    if ($('tCal').textContent !== cal) $('tCal').textContent = cal;
    const rate = $('tRate'); rate.hidden = !racing;
    if (racing) { const power = 10 ** Math.max(0, String(Math.round(tm.speed)).length - 2); rate.textContent = '×' + (Math.round(tm.speed / power) * power).toLocaleString('en-US'); }
    for (const { b, el, fill } of stageEls) {
      el.classList.toggle('on', b === beat); el.classList.toggle('done', T >= b.start + b.dur);
      fill.style.width = b === beat ? (clamp01(tm.t / b.dur) * 100).toFixed(2) + '%' : '';
    }
    const time = fmt(T) + ' / ' + fmt(TOTAL);
    if ($('tc').textContent !== time) $('tc').textContent = time;
    if (!scrubbing) $('scrub').value = T.toFixed(2);
    $('scrub').style.setProperty('--pct', (T / TOTAL * 100).toFixed(2) + '%');
    if (notes.length) $('live').textContent = notes.join(' ');
  };
}
