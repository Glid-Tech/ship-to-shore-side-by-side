// The original lower thirds, shared by the film and the split timeline checks.
import { tOf, fmtCal, fmtShort, totals, OUT, UNLOAD, BACK, SWAP, LOOP, LAST, NEXT_DOOR, TRIPS_SWAP, RELOAD_UNLOADED, RELOAD_PORT, RELOAD_SWAP, RELOAD_SEATED, BACK_DOOR } from './clock.js';

// a line at the moment chapter `id`'s clock reads Day d (0 = Mon) hh:mm
const at = (id, d, hh, mm = 0) => tOf(id, d * 1440 + hh * 60 + mm - 90);
// the clock's hh:mm at minute m; a round trip's length, kept on one line (2h 25m)
const hhmm = (m) => fmtCal(m).slice(4), loop = fmtShort(LOOP).replace(' ', '\u00a0');

export const COPY = {
  berth: {
    head: { tag: 'The ship is in. The box waits its turn.', challenge: 'Big US calls average 116 hours in port, more than twice as long as in China or Singapore. The gap is berth time, not crane speed.' },
    lines: [
      { at: 1.0, p: 'carrier', text: 'Discharge list: GLDU\u00a0260419\u00a02\u00a0· Bay\u00a035\u00a0· Row\u00a006\u00a0· Tier\u00a084.' },
      { at: 5.2, p: 'terminal', text: 'Lashing gang frees Bay 35: rods and turnbuckles off, by hand.' },
      { at: 10.4, p: 'terminal', text: 'A hatch cover comes off the bay next door. The cranes work top down.' },
      { at: 15.6, p: 'cbp', text: 'Manifest filed before loading. About 5 in 100 boxes are imaged.' },
    ],
  },
  discharge: {
    head: { tag: 'One lift, two minutes, a dozen hands.', challenge: 'The box’s first move. Every step after this waits for the next free machine.' },
    lines: [
      { at: 1.0, p: 'terminal', text: 'STS crane 3 lifts it clear: about 2 minutes. West Coast cranes run 25–28 moves an hour.' },
      { at: 12.0, p: 'terminal', text: 'Two pin men pull the cones by hand: about 20 seconds.' },
      { at: 16.0, p: 'terminal', text: 'Onto a yard tractor’s cart. About eight tractors keep each crane fed.' },
    ],
  },
  stack: {
    head: { tag: 'Parked five high, wherever there was a slot.', challenge: 'Stacks save ground, not time: at five high, digging out one box at random takes about two rehandles.' },
    lines: [
      { at: 1.0, p: 'terminal', text: 'The tractor runs to block 4C. The RTG grounds the box on tier 3 of 5.' },
      { at: 11.0, p: 'terminal', text: 'Ship to stack: about 13 minutes (typical 10–15).' },
      { at: 14.4, p: 'terminal', text: 'By evening, two more boxes sit on top of it.' },
    ],
  },
  dwell: {
    head: { tag: 'Three days and nights, not moving.', challenge: 'This fall, LA/LB boxes bound for trucks averaged 3.2 to 3.6 days in the yard; bound for rail, 7.2 to 8.2.' },
    lines: [
      { at: at('dwell', 1, 3, 0), p: 'carrier', text: 'Free time starts: 4 working days from Tue 03:00. Last Free Day: Friday.' },
      { at: at('dwell', 1, 10, 20), p: 'cbp', text: 'Released Tue 10:20: customs and freight.' },
      { at: at('dwell', 2, 9, 0), p: 'trucker', text: 'Next appointment slot: Thu 21:00–22:00.' },
      { at: at('dwell', 2, 22, 0), p: 'terminal', text: 'Rail-bound boxes here wait about 8 days (Oct 2026).' },
      { at: at('dwell', 3, 20, 10), p: 'chassis', text: 'Pool chassis picked up Thu 20:10.' },
    ],
  },
  gate: {
    head: { tag: 'A ninety-minute visit to collect one box.', challenge: 'LA/LB truck visits average about 90 minutes (late 2018, the latest public figure): the queue, check-in, the dig-out, then radiation and OCR.' },
    lines: [
      { at: 1.0, p: 'trucker', text: 'In the queue for the in-gate: 30 minutes.' },
      { at: 7.0, p: 'terminal', text: 'OCR reads the plate and the chassis. On to block 4C.' },
      { at: 14.6, p: 'terminal', text: 'Two boxes on top: two rehandles before ours comes up.' },
      { at: 24.0, p: 'cbp', text: 'Out through the radiation portal monitor.' },
      { at: 26.6, p: 'trucker', text: 'Out 22:24. Gate fees $50.63: PierPass $40.63 + Clean Truck Fund $10.' },
    ],
  },
  plan: {
    head: { tag: 'Before the ship ties up, the plan exists.', challenge: 'EZRA-1SIX lines up the release, the crane, Stōrm, the track and the door, and a person signs it off.' },
    lines: [
      { at: 4.0, p: 'interpreter', text: 'Release confirmed before arrival: customs and freight.' },
      { at: 6.6, p: 'sentinel', text: 'Crane 3 is on pace to reach Bay 35 about 14:30.' },
      { at: 9.2, p: 'conductor', text: 'Stōrm S-02 to lane 3 by 14:20; track authority on Port Lead 1, 14:40–15:20.' },
      { at: 11.8, p: 'conductor', text: 'Transload door 3 at 15:15; Rāden PAK ×4 at 15:30.' },
      { at: 14.4, p: 'sentinel', text: 'Free time unused; no detention expected.' },
    ],
  },
  storm: {
    head: { tag: 'Off the ship and onto Stōrm. No stack.', challenge: 'Same crane, same pin men. Custody passes at the hook, and the record starts there.' },
    lines: [
      { at: 1.0, p: 'sentinel', text: 'Bay 35 on time: S-02 waiting in lane 3.' },
      { at: 15.2, p: 'optimizer', text: 'Four corner locks engage. Vision logs the box ID, the seal and photos.' },
      { at: 18.4, p: 'conductor', text: 'Operator 2 supervises S-02 from the teleops desk.' },
    ],
  },
  rail: {
    head: { tag: 'Past the queue, on the rail lead.', challenge: 'Stōrm drops its rail gear on the pad and runs out on track authority from EZRA-1SIX.' },
    lines: [
      { at: 3.0, p: 'conductor', text: 'Track authority granted: Port Lead 1, 14:40–15:20.' },
      { at: 9.6, p: 'sentinel', text: 'Gate queue 30 min. Not in it.' },
      { at: 15.0, p: 'optimizer', text: 'Track and crossings ahead watched by onboard sensors.' },
      { at: 20.4, p: 'conductor', text: 'Door 3 at the transload is ready for 15:15.' },
    ],
  },
  raden: {
    head: { tag: 'Pallets to the line, on Rāden.', challenge: 'At door 3 the box is opened. A Rāden PAK, four units in leader/follow, takes the pallets to the consignee, one unit to each door.' },
    lines: [
      { at: 0.8, p: 'interpreter', text: 'Custody record: ship → crane → Stōrm → door 3, 15:15.' },
      { at: 5.0, p: 'optimizer', text: 'Seal intact; the box is opened at door 3.' },
      { at: 10.4, p: 'optimizer', text: 'Pallet count matched to the packing list: 16\u00a0of\u00a016.' },
      { at: 12.8, p: 'conductor', text: 'Rāden PAK ×4 in leader/follow: gaps held, nothing to hook or unhook.' },
      { at: 14.8, p: 'sentinel', text: 'Grade crossing: gates down, road traffic held.' },
      { at: 19.0, p: 'conductor', text: 'Stōrm takes the empty back to the port for the next import.' },
      { at: 21.4, p: 'conductor', text: 'At DC North the PAK splits up: each Rāden turns in to its own door.' },
      { at: 25.8, p: 'interpreter', text: 'Proof of delivery matched to the bill of lading. Record closed.' },
    ],
  },
  trips: {
    head: { tag: 'Back to the port for the next box. Then again.', challenge: `Unloaded at door 3, the empty runs back on Port Lead 1. Crane 3 lifts it off and seats the next import: one loop every ${loop}.` },
    lines: [
      { at: 1.2, p: 'conductor', text: 'Stōrm runs the empty back on Port Lead 1.' },
      { at: TRIPS_SWAP, p: 'conductor', text: 'Crane 3: the empty off, the next import on. No stack, no gate.' },
      { at: 10.0, p: 'sentinel', text: 'Track authority on Port Lead 1 booked for every run.' },
      { at: 19.2, p: 'conductor', text: `Each loop: out ${fmtShort(OUT)}, unload ${fmtShort(UNLOAD)}, back ${fmtShort(BACK)}, swap ${fmtShort(SWAP)} under crane 3.` },
    ],
  },
  reload: {
    head: { tag: `Round trip ${LAST.trip}: deliver, run back, pick up.`, challenge: 'The empty runs straight back to crane 3 for the next box. No yard, no gate queue.' },
    lines: [
      { at: 0.6, p: 'optimizer', text: `Round trip ${LAST.trip} at door 3: the last pallet onto the PAK.` },
      { at: RELOAD_UNLOADED - 1.2, p: 'optimizer', text: 'Pallet count matched to the packing list: 16\u00a0of\u00a016.' },
      { at: RELOAD_UNLOADED, p: 'interpreter', text: `Round trip ${LAST.trip} unloaded at door 3, ${hhmm(LAST.unloaded)}. The empty heads back.` },
      { at: RELOAD_PORT + 0.4, p: 'conductor', text: 'Track authority on Port Lead 1 for the run back to crane 3.' },
      { at: RELOAD_SWAP, p: 'conductor', text: `Back at crane 3, ${hhmm(LAST.crane)}: the empty off, the next import on.` },
      { at: RELOAD_SEATED, p: 'interpreter', text: `Round trip ${LAST.trip} complete, ${hhmm(LAST.seated)}. Round trip ${LAST.trip + 1} heads out.` },
    ],
  },
  back: {
    head: { tag: `Round trip ${LAST.trip + 1} at door 3, as Today’s box reaches its door.` },
    lines: [
      { at: 0.6, p: 'conductor', text: `Round trip ${LAST.trip + 1} runs out on Port Lead 1 with the next import.` },
      { at: BACK_DOOR, p: 'interpreter', text: `Custody record: crane 3 → Stōrm → door 3, ${hhmm(NEXT_DOOR)}.` },
      { at: 7.2, p: 'sentinel', text: `${totals.glid.trips} round trips since Today’s box came off the ship. Round trip ${LAST.trip + 1} is at door 3.` },
    ],
  },
};
