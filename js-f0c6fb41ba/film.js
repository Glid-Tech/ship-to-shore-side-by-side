// The film: two acts, each chapter a set, a run of shots and the actions under them, all functions of the
// chapter's own clock so any moment can be shown directly. Ids, durations, the timer's keys and the tally's events come
// from cues.js. Act I follows one import box through the terminal as it works today; Act II runs the same call again
// with Glīd. The light follows the clock's hour unless a chapter or shot fixes a look.
import { CUES } from './cues.js';
import { COPY } from './copy.js';
import { V, cam, move, AERIAL } from './shots.js';
import * as A1 from './today.js';
import * as A2 from './glid.js';

const cue = (id) => CUES.find((c) => c.id === id);
export const CHAPTERS = [
  // ------------------------------------------------------------------------------------------------ Act I: Today
  {
    ...cue('title'), set: 'port',
    cards: [
      { t0: 1.2, t1: 9.4, kind: 'title' },
      { t0: 10.2, t1: 18.6, kind: 'quote', over: 'Mon 01:30 · all fast', big: 'One import box. Bay 35 · Row 06 · Tier 84.', sub: 'The clock in the corner starts now. Watch how little of it the box spends moving.' },
    ],
    ...A1.title,
  },
  {
    ...cue('berth'), set: 'port',
    ...COPY.berth,
    ...A1.berth,
  },
  {
    ...cue('discharge'), set: 'port',
    ...COPY.discharge,
    ...A1.discharge,
  },
  {
    ...cue('stack'), set: 'port',
    ...COPY.stack,
    ...A1.stack,
  },
  {
    ...cue('dwell'), set: 'port',
    ...COPY.dwell,
    ...A1.dwell,
  },
  {
    ...cue('gate'), set: 'port',
    ...COPY.gate,
    ...A1.gate,
  },
  {
    ...cue('recap'), set: 'port',
    cards: [{ t0: 4.0, t1: 12.4, kind: 'recap' }],
    ...A1.recap,
  },
  // ------------------------------------------------------------------------------------------------ Act II: With Glīd
  {
    ...cue('plan'), set: 'port',
    ...COPY.plan,
    cards: [{ t0: 0.2, t1: 3.8, kind: 'quote', over: 'Act II · with Glīd', big: 'Now the same box, with Glīd.', sub: 'Same ship, same call, same crane. A different plan.' }],
    ...A2.plan,
  },
  {
    ...cue('storm'), set: 'port',
    ...COPY.storm,
    ...A2.storm,
  },
  {
    ...cue('rail'), set: 'port',
    ...COPY.rail,
    ...A2.railCh,
  },
  {
    ...cue('raden'), set: 'transload',
    ...COPY.raden,
    ...A2.raden,
  },
  { ...cue('trips'), set: 'port', ...COPY.trips, ...A2.trips },
  // these two change sets partway through: their setAt (glid.js) picks the set
  { ...cue('reload'), ...COPY.reload, ...A2.reload },
  { ...cue('back'), ...COPY.back, ...A2.back },
  {
    ...cue('finale'), set: 'port', look: 'dusk',
    follow: false,   // the story is over: the box on the ship here is not ours any more, so nothing is picked out
    cards: [{ t0: 0.6, t1: 12.0, kind: 'compare' }, { t0: 12.6, t1: 22.0, kind: 'end' }],
    ...A2.finale,
    shots: [{ t0: 0, t1: 21.6, cam: (t) => cam(move(t, 0, 21.6, [V(-500, 220, 700), V(-700, 300, 900)]), V(0, 0, 0), 40, { ...AERIAL, ap: 0, shadow: [V(0, 0, 100), 400] }) }],
  },
];

export const TOTAL = CHAPTERS.reduce((s, c) => s + c.dur, 0);
export function chapterAt(T) { let s = 0; for (let i = 0; i < CHAPTERS.length; i++) { const c = CHAPTERS[i]; if (T < s + c.dur || i === CHAPTERS.length - 1) return { i, c, t: T - s, start: s }; s += c.dur; } }
export function chapterStart(i) { let s = 0; for (let k = 0; k < i; k++) s += CHAPTERS[k].dur; return s; }
