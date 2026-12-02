// Split film seconds drive one calendar and two piecewise-linear paths through the original chapters.
import { CUES, STARTS } from './cues.js';
import { calendar, fmtCal, minutesIn, roundTripAt, totals, LOOP, OUT, UNLOAD, BACK, SEAT_A, TRIPS_SWAP, TRIPS_LOCK, TRIPS_AERIAL } from './clock.js';

const cue = (id) => CUES.find((c) => c.id === id);
const markTime = (id, name) => cue(id).events.find(([, kind, label]) => kind === 'mark' && label === name)[0];
const door = markTime('recap', 'door'), proof = markTime('raden', 'pallets');
const round = (s) => Math.round(s * 1e9) / 1e9;
const run = (id, start, end, from = 0, to = cue(id).dur) => ({ id, start, end, from, to, hold: false });
const hold = (id, start, end, at) => ({ id, start, end, from: at, to: at, hold: true });
const whole = (id) => [run(id, 0, cue(id).dur)];

export const BEATS = [
  { id: 'title', dur: 19.2, timer: cue('title').timer, left: whole('title'), right: whole('title') },
  { id: 'berth', dur: 24, labels: ['At the berth', 'One plan'], timer: cue('berth').timer,
    left: whole('berth'), right: [run('plan', 0, 2.4, 0, 2.4), run('plan', 2.4, 21.6, 2.4, 18), run('plan', 21.6, 24, 18, 19.2)] },
  { id: 'hook', dur: 26.4, score: 'storm', labels: ['Ship to shore', 'Straight from the hook'],
    timer: [[0, 775], [6, 780], [24, 784], [26.4, 786]], left: whole('discharge'),
    right: [run('storm', 0, 24), run('rail', 24, 26.4, 0, 2)] },
  { id: 'out', dur: 26.4, score: 'rail', labels: ['Into the stack', 'Out on rail'],
    timer: [[0, 786], [4.8, 790], [13.44, 794], [24.96, 825, 'e'], [26.4, 825]],
    left: [run('stack', 0, 4.8, 0, 7.2), run('stack', 4.8, 11.28, 7.2, 10.8), run('stack', 11.28, 11.88, 10.8, 11.4), hold('stack', 11.88, 26.4, 11.4)],
    right: [run('rail', 0, 26.4, 2, 24)] },
  { id: 'pallets', dur: 28.8, score: 'raden', labels: ['Still in the stack', 'Pallets to the line'],
    timer: [[0, 825], [26.4, 875], [28.8, 875]],
    left: [hold('stack', 0, 10.2, 11.4), run('stack', 10.2, 13.6, 11.4, 14.8), hold('stack', 13.6, 28.8, 14.8)],
    right: [run('raden', 0, 27.6, 0, 27.6), hold('raden', 27.6, 28.8, 27.6)] },
  { id: 'wait', dur: 36, score: 'dwell', labels: ['The wait', cue('trips').label], timer: cue('trips').timer,
    left: [run('stack', 0, 7.2, 14.8, 21.6), run('dwell', 7.2, 36)], right: whole('trips') },
  { id: 'gate', dur: 28.8, labels: ['Out the gate', cue('reload').label], timer: cue('gate').timer, left: whole('gate'), right: whole('reload') },
  { id: 'door', dur: 12, score: 'recap', labels: ['At the door', cue('back').label], timer: cue('recap').timer, left: whole('recap'), right: whole('back') },
  { id: 'finale', dur: 21.6, timer: [[0, totals.today.door]], left: whole('finale'), right: whole('finale') },
];

const entries = { left: new Map(), right: new Map() };
export const TOTAL = BEATS.reduce((start, b, i) => {
  b.start = start;
  b.n = b.labels ? i : null;
  for (const pane of ['left', 'right']) for (const seg of b[pane]) {
    if (!entries[pane].has(seg.id)) entries[pane].set(seg.id, round(start + seg.start));
    seg.origin = STARTS[CUES.indexOf(cue(seg.id))];
  }
  return round(start + b.dur);
}, 0);

export function beatAt(T) {
  const s = round(Math.max(0, Math.min(TOTAL, T)));
  const beat = BEATS.findLast((b) => b.start <= s);
  return { beat, t: round(s - beat.start) };
}
export function minAt(T) { const { beat, t } = beatAt(T); return minutesIn(beat, t); }
const looping = (id) => id === 'trips' || id === 'reload' || id === 'back';
const laps = (minute) => Math.max(0, minute - totals.glid.hook) / LOOP;
// Part A (trips before the aerial) replays round trip 1's run back and swap at picture pace and seats on the model's
// second seat, the same minute the picture seats the import. So the count trails the model by one from round trip 1's
// own seat until the aerial, where only the integer changes. The dot starts where the model is, reaches the Crane 3 end
// on the cut to the crane, rounds it to the seat, then runs a lap behind the clock.
const L0 = laps(minutesIn(cue('trips'), 0)), LB = (OUT + UNLOAD + BACK) / LOOP;
export function tripsAt(T) {
  const { beat, t } = beatAt(T), id = beat.right[0].id;
  if (!looping(id)) return null;
  const minute = minutesIn(beat, t);
  if (id === 'trips' && t < TRIPS_AERIAL) return Number(minute >= SEAT_A);
  return roundTripAt(minute).completed;
}
export function loopsAt(T) {
  const { beat, t } = beatAt(T), id = beat.right[0].id;
  if (!looping(id)) return null;
  const minute = minutesIn(beat, t);
  if (id !== 'trips' || t >= TRIPS_AERIAL) return laps(minute);
  if (t < TRIPS_SWAP) return L0 + (LB - L0) * t / TRIPS_SWAP;
  if (minute < SEAT_A) return LB + (1 - LB) * (t - TRIPS_SWAP) / (TRIPS_LOCK - TRIPS_SWAP);
  return Math.max(1, laps(minute) - 1);
}
export function timerAt(T) {
  const { beat, t } = beatAt(T), min = minutesIn(beat, t);
  const rate = (minutesIn(beat, t + 0.05) - minutesIn(beat, t - 0.05)) / 0.1;
  return { id: beat.id, t, min, rate, speed: rate * 60, cal: fmtCal(min), hour: calendar(min).hour };
}

function story(beat, t, pane, minute) {
  const seg = beat[pane].findLast((s) => s.start <= t);
  const local = round(seg.from + (seg.to - seg.from) * (t - seg.start) / (seg.end - seg.start));
  const done = seg.id === 'finale' || (pane === 'left' ? seg.id === 'recap' && local >= door : looping(seg.id) || (seg.id === 'raden' && local >= proof));
  const elapsed = done ? (pane === 'left' ? totals.today.door : totals.glid.pallets) : minute;
  return { To: seg.origin + local, elapsed, id: seg.id, local, entry: entries[pane].get(seg.id), hold: seg.hold, done };
}
export function side(T) {
  const { beat, t } = beatAt(T);
  const minute = minutesIn(beat, t);
  return { left: story(beat, t, 'left', minute), right: story(beat, t, 'right', minute) };
}
export { totals, fmtCal, fmtDur } from './clock.js';
