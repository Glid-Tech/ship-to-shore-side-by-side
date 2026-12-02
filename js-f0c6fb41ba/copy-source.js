// Choose a pane's lower third independently of its camera. All times come from the split or original story clock.
import { BAR, CUES } from './cues.js';
import { fmtDur, fmtShort, totals, LOOP } from './clock.js';
import { COPY } from './copy.js';

const empty = {};
const atDoor = {
  head: { tag: 'The box reaches the transload door.' },
  lines: [{ at: 0, p: 'trucker', text: 'Truck to transload. Elapsed time from all fast is ' + fmtDur(totals.today.door) + '.' }],
};
const roundTrips = {
  head: { tag: `${totals.glid.trips} round trips while Today’s box went from hook to door.` },
  lines: [
    { at: 0, p: 'interpreter', text: 'Proof of delivery recorded ' + fmtShort(totals.glid.pallets) + ' after all fast.' },
    { at: 0, p: 'conductor', text: `One Stōrm, a round trip every ${fmtShort(LOOP).replace(' ', '\u00a0')}: deliver, return, pick up.` },
  ],
};

const durations = Object.fromEntries(CUES.map((c) => [c.id, c.dur]));
const fade = 0.5;
// Gate's last line stays up into recap. Rāden keeps its own caption through the docked hold.
const gateEnd = COPY.gate.lines.at(-1).at + BAR + fade;

export function paneCaption(pane, story) {
  let { id, local: t } = story;
  if (id === 'recap' && durations.gate + t < gateEnd) { id = 'gate'; t += durations.gate; }
  if (id === 'finale' || (id === 'recap' && story.done)) return { copy: pane === 'left' ? atDoor : roundTrips, t };
  if (id === 'title' || id === 'recap') return { copy: empty, t };
  return { copy: COPY[id], t, fadeEnd: id === 'gate' ? gateEnd : durations[id] - 0.2, fade };
}
