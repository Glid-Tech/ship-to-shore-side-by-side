// The film's clock, pure (no three.js): minutes since the ship tied up as a function of film time T, from the chapters'
// timer keys (cues.js); the calendar that implies; free time and demurrage; the tally of lifts, machines, handoffs and
// rehandles from the chapters' events; and the totals the finale compares, computed here so the card can't drift from
// the keys. Each act has its own clock: Act II resets to all fast and runs the same call again.
import { CUES, ANCHOR, STARTS, TOTAL } from './cues.js';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n) => String(n).padStart(2, '0');
const sstep = (x) => x * x * (3 - 2 * x);

// free time: 4 working days from 03:00 after discharge (Tue 03:00), so Friday is the Last Free Day; California doesn't
// bill demurrage on days the gate is closed (Sat, Sun). Tariff: a California carrier's import tariff, Aug 6, 2026, 20' dry
// (cited in docs/sources.md).
export const FREE = { start: 1440 + 180 - ANCHOR, days: 4, lfd: 'Fri' };
export const TARIFF = [[5, 350], [10, 400], [14, 475]];
export const DETENTION = 200, GATE_FEE = 50.63;
const rate = (d) => TARIFF.reduce((r, [from, v]) => (d >= from ? v : r), 0);
// the billable days if a box leaves on free-time day n (Day 1 = Tue): days 5..n, skipping Sat and Sun; and what they cost
export const billableDays = (n) => { const out = []; for (let d = 5; d <= n; d++) if (d % 7 !== 5 && d % 7 !== 6) out.push(d); return out; };
export const demurrageOn = (n) => billableDays(n).reduce((s, d) => s + rate(d), 0);

// the calendar at m minutes since all fast
export function calendar(m) {
  const a = Math.floor(ANCHOR + m), day = Math.floor(a / 1440), min = a - day * 1440;
  return { day, dow: DOW[((day % 7) + 7) % 7], hh: Math.floor(min / 60), mm: min % 60, hour: min / 60 };
}
export const fmtCal = (m) => { const c = calendar(m); return `${c.dow} ${pad(c.hh)}:${pad(c.mm)}`; };
// 3d 21h 30m: always days, hours and minutes, zero-padded so the width never changes
export function split(m) { m = Math.max(0, Math.floor(m + 1e-6)); return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60 }; }
export const fmtDur = (m) => { const s = split(m); return `${s.d}d ${pad(s.h)}h ${pad(s.m)}m`; };
// short form for cards: 13h 45m, 45 min, 2d 19h
export function fmtShort(m) {
  const s = split(m);
  if (s.d) return s.h || s.m ? `${s.d}d ${s.h}h${s.m ? ' ' + s.m + 'm' : ''}` : `${s.d}d`;
  if (s.h) return `${s.h}h${s.m ? ' ' + pad(s.m) + 'm' : ''}`;
  return `${s.m} min`;
}
export const money = (v) => '$' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });

// minutes at chapter time t from a chapter's keys
export function minutesIn(c, t) {
  const k = c.timer;
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    const [t1, m1, e] = k[i], [t0, m0] = k[i - 1];
    if (t <= t1) { const x = (t - t0) / Math.max(1e-6, t1 - t0); return m0 + (m1 - m0) * (e === 'e' ? sstep(x) : x); }
  }
  return k[k.length - 1][1];
}
export function chapterAt(T) {
  for (let i = 0; i < CUES.length; i++) if (T < STARTS[i] + CUES[i].dur || i === CUES.length - 1) return { i, c: CUES[i], t: T - STARTS[i] };
}
// just the minutes at film time T (for scene logic that samples the clock often)
export const minAt = (T) => { const { c, t } = chapterAt(T); return minutesIn(c, t); };

// what the HUD shows at film time T
export function timerAt(T) {
  const { i, c, t } = chapterAt(T);
  const min = minutesIn(c, t);
  const r = (minutesIn(c, t + 0.05) - minutesIn(c, t - 0.05)) / 0.1;   // minutes per film second
  let step = ['', ''];
  for (const [at, s, typ] of c.steps || []) if (t >= at) step = [s, typ];
  return { i, id: c.id, part: c.part, t, min, rate: r, speed: r * 60, step: step[0], typical: step[1], cal: fmtCal(min), hour: calendar(min).hour, meter: !!c.meter };
}
export const hourAt = (T) => timerAt(T).hour;

// the first chapter time at which chapter `id`'s clock reads m minutes (for lines and chips keyed to the calendar)
export function tOf(id, m) {
  const c = CUES.find((x) => x.id === id);
  let lo = 0, hi = c.dur;
  if (minutesIn(c, hi) < m) return hi;
  for (let n = 0; n < 40; n++) { const mid = (lo + hi) / 2; if (minutesIn(c, mid) < m) lo = mid; else hi = mid; }
  return hi;
}

// free time and demurrage at m minutes, for the meter
export function freeAt(m) {
  const span = FREE.days * 1440, used = Math.min(span, Math.max(0, m - FREE.start));
  const day = Math.floor(Math.max(0, m - FREE.start) / 1440) + 1;
  return { started: m >= FREE.start, used, left: span - used, frac: used / span, day, owed: m > FREE.start + span ? demurrageOn(day) : 0 };
}

// the tally at film time T: counts of everything that has happened in this act so far
const ACTS = [1, 2];
export function tallyOf(act, T) {
  const out = { lifts: 0, machines: 0, handoffs: 0, rehandles: 0, last: null, marks: {} };
  CUES.forEach((c, i) => {
    if (c.part !== act) return;
    for (const [at, kind, label] of c.events || []) {
      const Te = STARTS[i] + at;
      if (Te > T) continue;
      if (kind === 'lift' || kind === 'rehandle') out.lifts++;
      if (kind === 'rehandle') out.rehandles++;
      if (kind === 'machine') out.machines++;
      if (kind === 'handoff') out.handoffs++;
      if (kind === 'mark') out.marks[label] = minutesIn(c, at);
      else out.last = { kind, label, T: Te };
    }
  });
  return out;
}
export const tallyAt = (T) => tallyOf(chapterAt(T).c.part, T);

// the comparison the finale shows, from the same keys
function totalsOf(act) {
  const k = tallyOf(act, TOTAL), M = k.marks;
  const out = M.gateOut ?? M.door;
  return {
    door: M.door, hook: M.hook, hookToDoor: M.door - M.hook, pallets: M.pallets ?? null,
    lifts: k.lifts, machines: k.machines, handoffs: k.handoffs, rehandles: k.rehandles,
    freeUsed: Math.max(0, out - FREE.start), visit: M.visit != null ? M.gateOut - M.visit : null,
    owed: freeAt(out).owed,
  };
}
export const totals = { today: totalsOf(1), glid: totalsOf(2) };

// One Stōrm's round trip: deliver, return, pick up. Outbound minutes come from the original hook and door marks.
export const OUT = totals.glid.door - totals.glid.hook;
// Allow Stōrm its observed dwell at door 3 while the import is unloaded.
export const UNLOAD = 35;
// Assume the run back to the crane with the empty takes as long as the outbound run.
export const BACK = OUT;
// Reserve a crane slot to lift the empty off and seat the next import.
export const SWAP = 20;
export const LOOP = OUT + UNLOAD + BACK + SWAP;
const legs = [['out', OUT], ['unload', UNLOAD], ['back', BACK], ['swap', SWAP]];
export function roundTripAt(m) {
  const elapsed = Math.max(0, m - totals.glid.hook), completed = Math.floor(elapsed / LOOP);
  let local = elapsed - completed * LOOP;
  for (const [leg, duration] of legs) {
    if (local < duration) return { completed, trip: completed + 1, leg, fraction: local / duration };
    local -= duration;
  }
}
totals.glid.trips = roundTripAt(totals.today.door).completed;
// round trip k's minutes: off the hook, at door 3, unloaded, back under crane 3, the next import seated
const tripMinutes = (k) => { const hook = totals.glid.hook + (k - 1) * LOOP; return { trip: k, hook, door: hook + OUT, unloaded: hook + OUT + UNLOAD, crane: hook + OUT + UNLOAD + BACK, seated: hook + LOOP }; };
// The last round trip completed by Today's door. The next one reaches door 3 at that same minute.
export const LAST = tripMinutes(totals.glid.trips);
export const NEXT_DOOR = LAST.seated + OUT;

const tripsCue = CUES.find((c) => c.id === 'trips');
// Part A replays round trip 1's run back, cuts to crane 3 on the second bar and seats on the model's second seat, so the
// count rejoins the clock at the aerial with only the integer changing. The aerial takes over at the end of the first
// calendar plateau. SEAT_A is that seat's minute: the picture and the count both seat on minute >= SEAT_A.
export const TRIPS_SWAP = 2.4;
export const SEAT_A = tripMinutes(2).seated;
export const TRIPS_LOCK = tOf('trips', SEAT_A);
export const TRIPS_AERIAL = tripsCue.timer.find(([, m], i, keys) => i > 0 && m === keys[i - 1][1])[0];
// The aerial mirrors the original road and rail moves, measured in minutes from the import lock.
const stormCue = CUES.find((c) => c.id === 'storm'), railCue = CUES.find((c) => c.id === 'rail');
const lockMinute = minutesIn(stormCue, 14.4);
const offset = (c, t) => minutesIn(c, t) - lockMinute;
// the gear comes down in the close-up (from 3.2): a beat stowed, then it swings down and sits on the railhead
export const GEAR = [3.6, 5.4];
export const portRun = {
  pull: offset(stormCue, 18.6), pad: offset(railCue, 2.8),
  lower: offset(railCue, GEAR[0]), down: offset(railCue, GEAR[1]),
  lead: offset(railCue, 6), gate: offset(railCue, 13.2), clear: offset(railCue, 20.4),
};
export const MAX_PASS_RATE = 90;   // model minutes per film second at entry, limiting the aerial to three flashes per second at 3×
// The slope of the trips clock at first arrival: linear between ordinary keys, 6u(1-u) for smoothstep.
function passEntryRate(minute) {
  const keys = tripsCue.timer, i = keys.findIndex(([, m]) => m >= minute);
  const [t0, m0] = keys[i - 1], [t1, m1, ease] = keys[i], slope = (m1 - m0) / (t1 - t0);
  if (ease !== 'e') return slope;
  const u = (tOf('trips', minute) - t0) / (t1 - t0);
  return slope * 6 * u * (1 - u);
}
// Decide once per pass so the carrier and its lamps stay together even as the calendar accelerates.
const aerialStart = minutesIn(tripsCue, TRIPS_AERIAL), aerialEnd = minutesIn(tripsCue, tripsCue.dur);
const drawnPasses = [];
for (let hook = totals.glid.hook; hook <= aerialEnd; hook += LOOP) {
  const swap = hook + LOOP - SWAP;
  for (const [start, end] of [[hook + portRun.pull, hook + portRun.clear], [swap - portRun.clear, swap - portRun.pull]]) {
    if (end > aerialStart && start <= aerialEnd && passEntryRate(start) <= MAX_PASS_RATE) drawnPasses.push([start, end]);
  }
}
export const passDrawnAt = (m) => m >= aerialStart && m <= aerialEnd && drawnPasses.some(([start, end]) => m >= start && m < end);

// Chapter times at which the model's milestones fall. Round trip 1 is unloaded in raden. Round trip 33 finishes its
// unload, runs the empty back on the mirrored rail moves and swaps under crane 3 in reload; round trip 34 runs out and
// reaches door 3 in back. A seat is decided on the minute (roundTripAt), never on these times: tOf's bisection and
// beatAt's rounding can fall either side of it.
export const UNLOADED_1 = tOf('raden', tripMinutes(1).unloaded);
export const RELOAD_UNLOADED = tOf('reload', LAST.unloaded);
export const RELOAD_PORT = tOf('reload', LAST.crane - portRun.clear);
export const RELOAD_GATE = tOf('reload', LAST.crane - portRun.gate);
export const RELOAD_STOP = tOf('reload', LAST.crane - portRun.pull);
export const RELOAD_SWAP = tOf('reload', LAST.crane);
export const RELOAD_SEATED = tOf('reload', LAST.seated);
export const RELOAD_PULL = tOf('reload', LAST.seated + portRun.pull);
export const BACK_GATE = tOf('back', LAST.seated + portRun.gate);
export const BACK_CLEAR = tOf('back', LAST.seated + portRun.clear);
export const BACK_DOOR = tOf('back', NEXT_DOOR);
export { ACTS };
