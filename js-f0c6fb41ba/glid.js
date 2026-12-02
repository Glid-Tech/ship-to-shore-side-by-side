// Act II, the same call with Glīd: what each chapter stages, moves and labels, and where its camera looks. The copy
// (heads, lines, cards) stays in film.js. EZRA-1SIX's plan is drawn in the world in its pillars' colors: Stōrm's road to
// the rail pad and the track authority on Port Lead 1 (Conductor), crane 3's predicted lift and the gate queue Stōrm
// skips (Sentinel), what the cameras read (Optimizer). Every pose is a function of chapter time t and the clock, and
// each chapter's enter stages everything it uses, so any moment renders the same however it's reached.
import * as THREE from 'three';
import * as K from './kit.js';
import * as AI from './ai.js';
import { STORM, RADEN } from './fleet.js';
import { drive, rail, carry } from './move.js';
import { key } from './cranes.js';
import { L, route, round } from './sets/port.js';
import { TL, sOf } from './sets/transload.js';
import { CUES } from './cues.js';
import { roundTripAt, tOf, minutesIn, OUT, BACK, SWAP, LAST, NEXT_DOOR, GEAR, portRun, passDrawnAt, SEAT_A, TRIPS_SWAP, TRIPS_LOCK, TRIPS_AERIAL,
  UNLOADED_1, RELOAD_UNLOADED, RELOAD_PORT, RELOAD_GATE, RELOAD_STOP, RELOAD_SWAP, RELOAD_SEATED, RELOAD_PULL, BACK_GATE, BACK_CLEAR, BACK_DOOR } from './clock.js';
import { V, cam, move, track, AERIAL, CRANE, YARD, CLOSE } from './shots.js';

const { ease, span, env } = AI;
const billboard = (o, camera) => o.quaternion.copy(camera.quaternion);
// where the spreader's twistlocks sit on the box: on Stōrm's deck, and at pin height for the cones
const ON_STORM = K.CH + STORM.deck + 0.06, PIN = K.CH + 2.0, LANE17 = L.lanes[2] - L.railZ[0];
const _p = new THREE.Vector3();
const over = (o, dy = 0.4) => o.position.clone().add(V(0, K.CH + dy, 0));
const at = (o, dy = 2) => o.position.clone().add(V(0, dy, 0));
// a point in an object's own frame as last posed (+z along a box, +x Stōrm's right)
const inFrame = (o, x, y, z) => (o.updateWorldMatrix(true, false), o.localToWorld(V(x, y, z)));
// a ground glow seen from high up needs a little height to win the depth test against the asphalt (about 0.2 m from
// 600 m away), so it rises with the camera and lies flat in close shots
const lift = (camera, ...os) => { for (const o of os) o.position.y = Math.min(0.4, camera.position.y / 900); };
const memo = new Map();
const once = (k, f) => (memo.has(k) ? memo.get(k) : (memo.set(k, f()), memo.get(k)));
// the arc length s in [lo, hi] at which f(s) reaches v (f increasing)
function solve(f, lo, hi, v) { for (let k = 0; k < 48; k++) { const m = (lo + hi) / 2; if (f(m) < v) lo = m; else hi = m; } return (lo + hi) / 2; }

// Stōrm's road in the port: in along lane 17 under the cranes, up the central road and east on the inner road, then a
// 9 m turn onto the rail pad that comes out tangent to Port Lead 1, and on along the lead's own center. So where it
// stops on the pad its rail gear comes down on the rails, and it leaves the pad on rail from the same pose
const R = L.roads, RL = L.rail, PAD_Z = 413;
const ROAD = (() => {
  const lead = new K.Path(RL.lead.map(([x, z]) => V(x, 0, z))), r = 9, z0 = solve((s) => lead.at(s).p.z, 0, lead.length, R.east);
  // the turn ends on the lead at sj, where a 9 m arc tangent to it there starts tangent to the inner road
  const sj = solve((s) => { const f = lead.at(s); return f.p.z + r * Math.sin(f.yaw) - r; }, z0, z0 + 40, R.east), f = lead.at(sj);
  const cx = f.p.x - r * Math.cos(f.yaw), cz = R.east + r;
  const pts = route(round([[-210, L.lanes[2]], [R.north, L.lanes[2]], [R.north, R.east], [cx, R.east]], 9)).curve.points;
  for (let i = 1; i < 8; i++) { const a = Math.PI / 2 + (f.yaw - Math.PI / 2) * i / 8; pts.push(V(cx + r * Math.cos(a), 0, cz - r * Math.sin(a))); }
  for (let s = sj; s < sj + 40; s += 2) pts.push(lead.at(s).p.clone());
  return new K.Path(pts);
})();
// the stops, found once: under crane 3 (its box slot at the crane's x), on the pad (on the road, then on the lead)
const stops = (P) => once('stops', () => {
  const st = P.storm, slotX = (s) => { drive(st, ROAD, s); st.slot.updateWorldMatrix(true, false); return _p.setFromMatrixPosition(st.slot.matrixWorld).x; };
  const crane = solve(slotX, 100, 260, L.cranes[L.heroCrane]);
  const pad = solve((s) => (drive(st, ROAD, s), st.root.position.z), ROAD.length - 80, ROAD.length - 1, PAD_Z);
  const lead = solve((s) => (rail(st, P.lead, s), st.root.position.z), 300, P.lead.length, PAD_Z);
  const leadZ = (z) => solve((s) => P.lead.at(s).p.z, lead, P.lead.length, z);
  return { crane, pad, lead, gate: leadZ(470), run: leadZ(650) };
});
// past the pad the lead is ballasted: Stōrm rides up onto the railheads as its rear wheelset leaves the street track
const rideY = (P, s) => K.RAIL_TOP * ease(span(P.lead.at(s).p.z, RL.pad[1] + 3, RL.pad[1] + 9));

// the lead as the authority's glow follows it: on the pad's street track at the ground, past it on the ties, just under
// the railheads (ballast would hide it at ground level)
function glowPath(lead, s0) {
  const pts = [], z1 = RL.pad[1];
  for (let s = s0; s < lead.length; s += 4) { const p = lead.at(s).p.clone(); p.y = 0.04 + (K.RAIL_TOP - 0.15) * ease(span(p.z, z1 + 1, z1 + 6)); pts.push(p); }
  return new K.Path(pts);
}
// the plan's marks in the port's intelligence layer, made once: the road and the track authority (Conductor), crane 3's
// predicted lift (Sentinel), the gate queue Stōrm skips (Sentinel), the cameras' sweep and readout (Optimizer)
const marks = (S) => once('marks', () => {
  const P = S.port, h = P.holo, s = stops(P), add = (o) => (h.add(o), o);
  const qLen = P.queueS(0) - 2;
  return {
    road: add(AI.routeLine(ROAD, { color: 'conductor', width: 6, s0: s.crane, s1: s.pad + 6, k: 3, core: 4 })),
    lead: add(AI.routeLine(glowPath(P.lead, s.lead - 4), { color: 'conductor', width: 6, y: 0, k: 3, core: 4 })),
    ring: add(AI.ring(9, { color: 'sentinel', segs: 30 })),
    beam: add(AI.beam(2.2, 46, { color: 'sentinel' })),
    queue: add(AI.predictionBand(P.routes.in, 0, qLen, 25, 25, { color: 'sentinel', y: 0.4 })),
    cv: add(AI.brackets([K.CW + 0.6, K.CH + 0.5, K.L20 + 0.6], { color: 'optimizer' })),
    scan: add(AI.scanPlane(3.2, 3.4, { color: 'optimizer' })),
    read: add(AI.readout('GLDU 260419 2', { color: 'optimizer', w: 2.6, h: 0.48 })),
    ahead: add(AI.scanPlane(12, 6.5, { color: 'optimizer', grid: 8 })),
  };
});

// inside the lane corridor, east of crane 3's landside leg: Stōrm rolls up lane 17 to its stop under the crane (plan, and
// round trip 33 back for its swap)
const laneIn = (t0, t1) => (t, S) => cam(move(t, t0, t1, [V(-12, 4.6, 29), V(-13, 4.2, 28.2)]), at(S.port.storm.root, 1.4), 38, { ...YARD, shadow: [V(-36, 0, 17), 40] });

// ---------------------------------------------------------------- 6 plan: the same night, a plan before the ship ties up
// the clock races to 14:25 again while the plan draws itself over the port; Stōrm rolls into lane 17 by 14:20
export const plan = {
  enter(S) { const P = S.port; P.reset(); marks(S); },
  act(t, S, ctx) {
    const P = S.port, M = marks(S), s = stops(P), st = P.storm;
    P.life(t, ctx);
    if (t >= 14.4) P.hideUtr(23);        // crane 3's own tractor gives lane 17 to Stōrm
    P.box.updateWorldMatrix(true, false);
    M.ring.position.copy(P.box.position).add(V(0, K.CH + 0.6, 0)); M.ring.userData.set(env(t, 6.6, 19.0, 0.6) * 0.9, ctx.ambient.phase);
    M.beam.position.copy(P.box.position).add(V(0, K.CH, 0)); M.beam.userData.set(env(t, 6.6, 19.0, 0.6) * 0.7, ctx.ambient.phase, ease(span(t, 6.6, 8.0)));
    M.road.userData.set(M.road.userData.len * ease(span(t, 9.2, 11.0)), env(t, 9.2, 19.0, 0.5), ctx.ambient.phase);
    M.lead.userData.set(M.lead.userData.len * ease(span(t, 9.8, 12.4)), env(t, 9.8, 19.0, 0.5), ctx.ambient.phase);
    lift(ctx.camera, M.road, M.lead);
    st.root.visible = t >= 14.4;
    if (st.root.visible) { drive(st, ROAD, track(t, [[14.4, s.crane - 16, 7], [16.8, s.crane]])); st.gear(0); }   // stopped by 14:11
  },
  chips: [
    { t0: 6.8, t1: 12.8, p: 'sentinel', k: 'Crane 3 · Bay 35', text: 'Lift ≈ 14:30', sub: 'from the crane’s pace so far', at: (S) => over(S.port.box, 2.4) },
    { t0: 10.0, t1: 14.6, p: 'conductor', k: 'Port Lead 1', text: 'Track authority', sub: '14:40–15:20', at: () => V(RL.leadX, 2, PAD_Z) },
    { t0: 15.6, t1: 19.2, p: 'conductor', k: 'Stōrm S-02', text: 'In lane 3 by 14:20', sub: 'Operator 2 supervising', at: (S) => at(S.port.storm.root, 3.4) },
  ],
  shots: [
    { t0: 0, t1: 3.6, cam: (t) => cam(move(t, 0, 3.6, [V(430, 165, -530), V(400, 155, -500)]), V(-40, 10, -20), 34, { ...AERIAL, shadow: [V(-40, 0, 0), 300] }) },
    { t0: 3.6, t1: 14.4, cam: (t) => cam(move(t, 3.6, 14.4, [V(390, 300, -250), V(350, 270, -200)]), V(60, 0, 300), 40, { ...AERIAL, shadow: [V(60, 0, 250), 420] }) },
    { t0: 14.4, t1: 19.2, cam: laneIn(14.4, 19.2) },
  ],
};

// ---------------------------------------------------------------- 7 storm: straight from the hook onto Stōrm
// down onto the box (locked at 6.0, the hook), up and across to lane 17, down to pin height while two pin men pull the
// cones, onto Stōrm's deck on bar 6's downbeat (14.4, the handoff); its four corner locks close and the cameras log the
// box; at 18.6 it pulls away east under Operator 2's supervision
function stormLift(t, hz, hh) {
  return {
    boom: 0, len: K.L20,
    trolley: key(t, [[7.4, hz], [10.4, LANE17], [16.6, LANE17], [20.8, hz]]),
    hoist: key(t, [[3.0, 30], [5.6, hh], [6.0, hh], [7.8, 35], [9.0, 35], [11.0, PIN], [13.6, PIN], [14.4, ON_STORM], [15.0, ON_STORM], [16.2, 30]]),
  };
}
const PIN_MEN = [[-32.9, 18.95, Math.PI], [-27.1, 15.05, 0]];
// the pin men wait beside lane 17, pull the cones at pin height, then step back clear of the box (one each side); t on
// the storm chapter's clock (round trip 33's swap maps its pin-height hold onto it)
function pinMen(P, t) {
  PIN_MEN.forEach(([x, z, yaw], i) => {
    const d = i * 0.3, reach = Math.sin(Math.PI * span(t, 11.1 + d, 12.2 + d)) + Math.sin(Math.PI * span(t, 12.4 + d, 13.5 + d));
    const k = ease(span(t, 13.9 + d, 15.3 + d));
    P.crewPose(3 + i, x, 0, z + (i ? -3.2 : 3.2) * k, yaw, { reach: Math.max(0, reach), walk: k * 9 });
  });
}
// head-on in the gap between cranes 3 and 4 as Stōrm rolls away from the hook
const headOn = (t, S) => cam(V(14, 3.2, 23.5), at(S.port.storm.root, 1.5), 36, { ...YARD, shadow: [at(S.port.storm.root, 0), 40] });
// the operator's seat: just under crane 3's cab (hung on the trolley's sea side), looking down past the box and ahead
function cabCam(S) {
  const tr = S.port.sts.trolley; tr.updateWorldMatrix(true, false); _p.setFromMatrixPosition(tr.matrixWorld);
  return [V(_p.x + 0.4, 41.4, _p.z - 5.2), V(_p.x, 0, _p.z + 12)];
}
export const storm = {
  enter(S) { const P = S.port; P.reset(); P.storm.root.visible = true; marks(S); },
  act(t, S, ctx) {
    const P = S.port, st = P.storm, M = marks(S), s = stops(P);
    P.life(t, ctx, { crane3: false });
    P.heroSlot.updateWorldMatrix(true, false);
    P.sts.pose(stormLift(t, P.heroZ - L.railZ[0], _p.setFromMatrixPosition(P.heroSlot.matrixWorld).y + K.CH));
    drive(st, ROAD, track(t, [[0, s.crane], [18.6, s.crane], [24, s.crane + 30, 8]])); st.gear(0);
    carry(P.box, t < 6.0 ? P.heroSlot : t < 14.4 ? P.sts.slot : st.slot);
    pinMen(P, t);
    // the locks close and the cameras sweep the box: brackets, a scan along it, the number read
    const box = P.box, c = box.position.clone().add(V(0, K.CH / 2, 0));
    M.cv.position.copy(c); M.cv.quaternion.copy(box.quaternion); M.cv.userData.set(env(t, 15.0, 19.2, 0.4), 1 + 0.15 * (1 - ease(span(t, 15.0, 15.8))));
    const u = span(t, 15.6, 17.6), dir = V(0, 0, 1).applyQuaternion(box.quaternion);
    M.scan.position.copy(c).addScaledVector(dir, (u - 0.5) * K.L20); M.scan.quaternion.copy(box.quaternion); M.scan.userData.set(env(t, 15.6, 17.6, 0.3) * 0.8);
    M.read.position.copy(over(box, 1.1)); billboard(M.read, ctx.camera); M.read.userData.set(env(t, 15.6, 19.2, 0.3)); M.read.userData.draw(span(t, 15.8, 16.8), 'SEAL OK · LOGGED');
  },
  chips: [
    { t0: 0.8, t1: 5.6, p: 'sentinel', k: 'Lane 3', text: 'S-02 waiting', sub: 'Bay 35 on time', at: (S) => at(S.port.storm.root, 3.6) },
    { t0: 11.6, t1: 14.6, p: 'terminal', k: 'Pin men', text: 'Four cones, by hand', sub: 'the same crew as today', at: (S) => over(S.port.box, 0.2) },
    { t0: 15.2, t1: 18.4, p: 'optimizer', k: 'Corner locks', text: 'Four engaged', sub: 'machine 2 · handoff 2', at: (S) => at(S.port.storm.root, 0.9).add(V(0, 0, 1.6)) },
    { t0: 19.2, t1: 23.6, p: 'conductor', k: 'Teleops', text: 'Operator 2 · S-02', sub: 'remote supervision', at: (S) => over(S.port.box, 0.4) },
  ],
  shots: [
    // through crane 3's portal from landside: Stōrm waits in lane 17, the spreader goes down into Bay 35 beyond
    { t0: 0, t1: 6.0, cam: (t) => cam(move(t, 0, 6.0, [V(-25, 24, 58), V(-25.6, 22.6, 54.5)]), V(-30, 9, -4), 44, { ...CRANE, shadow: [V(-30, 4, 4), 60] }) },
    // the operator's view: the box comes up out of the bay, rides landward under the trolley and drops toward Stōrm
    { t0: 6.0, t1: 10.2, cam: (t, S) => { const [p, l] = cabCam(S); return cam(p, l, 62, { ...CRANE, shadow: [l.clone().setZ(l.z - 8), 70] }); } },
    // down at lane 17: Stōrm and the pin men wait; the box drops into frame and stops at pin height
    { t0: 10.2, t1: 15.6, cam: (t) => cam(move(t, 10.2, 15.6, [V(-20.6, 2.3, 24.4), V(-21.2, 2.4, 23.8)]), V(-30, 3.0, 17), 44, { ...CLOSE, shadow: [V(-30, 0, 17), 16] }) },
    { t0: 15.6, t1: 19.2, cam: (t) => cam(move(t, 15.6, 19.2, [V(-23.6, 5.2, 24.6), V(-24.4, 5.0, 23.8)]), V(-30, 3.0, 17), 40, { ...CLOSE, shadow: [V(-30, 0, 17), 18] }) },
    { t0: 19.2, t1: 24, cam: headOn },
  ],
};

// ---------------------------------------------------------------- 8 rail: onto the pad, gear down, out on the lead
// it rolls onto the pad and stops; the rail gear drops and Stōrm runs out on Port Lead 1 under track authority, past
// the gate and its queue (gateOut at 13.2), and on inland (the clock races, so the run is shown at a believable pace)
const railKeys = (s) => once('railKeys', () => [[6.0, s.lead], [13.2, s.gate], [24, s.run, 16]]);
// the close-up, in Stōrm's own frame (+z forward, +x its right): low off its front right corner, between the hub
// motors' drums, the street track's railheads running in under its nose as the front wheelset swings down onto them
const gearCam = (t0, t1) => (t, S) => {
  const r = S.port.storm.root, w = (x, y, z) => (r.updateWorldMatrix(true, false), r.localToWorld(V(x, y, z)));
  return cam(move(t, t0, t1, [w(2.55, 0.53, 6.7), w(2.3, 0.48, 6.1)]), w(0.2, 0.22, 2.75), 30, { ...CLOSE, shadow: [w(0, 0, 2.4), 8] });
};
export const railCh = {
  enter(S) { const P = S.port; P.reset(); P.storm.root.visible = true; marks(S); },
  act(t, S, ctx) {
    const P = S.port, st = P.storm, M = marks(S), s = stops(P);
    P.life(t, ctx);
    let sl = s.lead;
    if (t < 6.0) { drive(st, ROAD, track(t, [[0, s.pad - 24, 7], [2.8, s.pad]])); st.gear(ease(span(t, GEAR[0], GEAR[1]))); }
    else { sl = track(t, railKeys(s)); rail(st, P.lead, sl, { y: rideY(P, sl) }); st.gear(1); }
    carry(P.box, st.slot);
    // the authority lights the lead ahead once the gear is down (not in the close-up: from down at the rail it would
    // wash over the gear), then follows Stōrm as a block; the queue it skips; the sensors' sweep ahead
    const s0 = s.lead - 4;
    M.lead.userData.set(M.lead.userData.len * ease(span(t, 6.0, 8.0)), env(t, 6.0, 24, 0.5), ctx.ambient.phase, Math.max(-1, sl - 14 - s0));
    M.queue.userData.set(env(t, 8.8, 13.6, 0.6) * 0.9, ctx.ambient.phase);
    lift(ctx.camera, M.lead);
    const f = P.lead.frame(sl + 26);
    M.ahead.position.copy(f.p).add(V(0, 2.6 + rideY(P, sl), 0)); M.ahead.rotation.set(0, f.yaw, 0); M.ahead.userData.set(env(t, 14.4, 20.4, 0.5) * 0.7);
  },
  chips: [
    { t0: 0.6, t1: 5.4, p: 'conductor', k: 'Rail pad', text: 'Gear down', sub: 'Port Lead 1 from 14:40', at: (S) => at(S.port.storm.root, 3.8) },
    { t0: 8.8, t1: 13.2, p: 'sentinel', k: 'Gate queue', text: 'About 30 min', sub: 'Stōrm isn’t in it', at: () => V(74.5, 6, 486) },
    { t0: 13.4, t1: 18.0, p: 'conductor', k: 'Out of the port', text: 'On rail, no gate visit', sub: 'handoffs: still 2', at: (S) => over(S.port.box, 1.2) },
  ],
  shots: [
    // Stōrm turns off the inner road onto the pad and stops on the street track; then close on its front rail gear
    { t0: 0, t1: 3.2, cam: (t) => cam(move(t, 0, 3.2, [V(184, 7, 434), V(182.2, 6.6, 431.6)]), V(158, 1.6, 408), 40, { ...YARD, shadow: [V(160, 0, 410), 40] }) },
    { t0: 3.2, t1: 6.0, follow: false, cam: gearCam(3.2, 6.0) },
    { t0: 6.0, t1: 13.2, cam: (t) => cam(move(t, 6.0, 13.2, [V(224, 48, 546), V(212, 43, 528)]), V(138, 0, 458), 40, { ...AERIAL, shadow: [V(130, 0, 470), 110] }) },
    { t0: 13.2, t1: 24, cam: (t, S) => { const q = at(S.port.storm.root, 0); return cam(q.clone().add(V(-120, 130, -170)), q.add(V(0, 0, 110)), 36, { ...AERIAL, shadow: [q, 220] }); } },
  ],
};

// ---------------------------------------------------------------- 9 raden: at the transload, pallets to the line
// Stōrm spots the box at door 3 (custody passes, 0.0); its doors open and a forklift works the pallets onto the waiting
// Rāden PAK (time-lapse: the first one out, then the last one on); the four units run in leader/follow, each holding its
// gap with no coupler, over the grade crossing to the consignee, DC North. There the gaps open to the doors' spacing as
// each unit eases to its own stop (21.2); all four lift their rail gear (seen close on the front unit, 21.0 to 23.0) and
// turn in on their tires, one to a door, nose to the dock by 27.3. The proof of delivery closes the record at 16:05 (26.4).
// Stōrm backs away with the empty from round trip 1's unload minute (15:50, UNLOADED_1), bound for the port and the next
// import, and stands still from 26.4, when the clock holds
const FA = new K.Path([V(-12, 0, 3.4), V(-17, 0, 3.4), V(-21, 0, 4.3), V(-23.6, 0, 6.1), V(-24.8, 0, 6.4), V(-26.5, 0, 6.4)]);
const FB = new K.Path([V(-2.2, 0, 3.0), V(4.8, 0, 3.0), V(8.1, 0, 3.3), V(9.8, 0, 4.3), V(10.1, 0, 5.2), V(10.1, 0, 6.0)]);
// where the PAK waits: PAK0 is its front unit, which takes the last pallet (bed 15); the rear unit is three pitches back
const PICK = FA.length - 0.58, PLACE = FB.length - 0.71, PAK0 = 9.45;
// the split at DC North: where the PAK's front unit is after the cut (18.6, at 10 m/s), when the four stand at their
// stops, their rail gear lifting (lift0 to lift1, slow enough to watch in the cutaway) before they turn in (go), and when
// they stand at the dock
// one shot from the whole site in to DC North's doors (cut away from while the rail gear lifts)
const SITE = (t) => { const k = ease(span(t, 18.6, 26.6)); return cam(V(60, 105, 175).lerp(V(175, 21, 44), k), V(70, 0, -5).lerp(V(175, 1.2, -3), k), 40, { ...AERIAL, shadow: [V(70, 0, 0).lerp(V(175, 0, -2), k), 260 - 196 * k] }); };
const CUTAWAY = [21.0, 23.0];
const SPLIT = { x: 162, stop: 21.2, lift0: 21.35, lift1: 22.75, go: 22.85, dock: 27.3 };
export const raden = {
  enter(S) { const X = S.transload; X.markings(true); X.storm.root.visible = true; X.pak(PAK0); X.load(0); X.doors(0); X.crossing(0, false, 0); },
  act(t, S, ctx) {
    const X = S.transload;
    // Stōrm: in to door 3, then (with the box empty and shut) back out the way it came, to a stop as the clock holds
    X.stormAt(t < UNLOADED_1 ? track(t, [[0, X.door3 - 26, 8], [3.2, X.door3]]) : track(t, [[UNLOADED_1, X.door3], [26.4, X.door3 - 48]]));
    carry(X.box, X.storm.slot);
    X.doors(t < 12.6 ? ease(span(t, 4.4, 5.6)) : 1 - ease(span(t, 12.6, 13.6)), t < 6.2 ? 4 : t < 8.4 ? 3 : 0);
    // the PAK: waiting, then away in leader/follow at a believable pace, the distance taken up at two cuts (12.6: it comes
    // out from behind the warehouse's corner toward the crossing; 18.6: past it, nearing DC North). There each unit eases to
    // its own stop, the gaps opening to the doors' spacing; then all four lift their rail gear and turn in together, so
    // they keep that spacing all the way to the dock (one way, a door's spacing apart: they can't meet)
    let sU = X.way.stop;
    if (t < 18.6) X.pak(t < 12.6 ? PAK0 : track(t, [[12.6, 56, 6], [18.6, 132.8, 14]]));
    else if (t < SPLIT.go) for (let u = 0; u < 4; u++) X.onRail(u, track(t, [[18.6, SPLIT.x - u * TL.pitch, 10], [SPLIT.stop, X.stopX[u]]]), 1 - ease(span(t, SPLIT.lift0, SPLIT.lift1)));
    else {
      // about 3.5 m/s through the turn, then easing to a stop at the dock
      sU = track(t, [[SPLIT.go, X.way.stop], [SPLIT.go + 1, X.way.turn + 0.2, 3.4], [SPLIT.go + 3.6, X.way.straight, 3.2], [SPLIT.dock, X.way.dock]]);
      for (let u = 0; u < 4; u++) X.toDoor(u, sU);
    }
    // the forklift: the first pallet out of the box (to 8.4), then the last onto the front unit
    const fk = X.fork;
    if (t < 8.4) {
      drive(fk, FA, t < 6.4 ? ease(span(t, 4.8, 6.0)) * PICK : PICK - 7 * ease(span(t, 6.4, 8.6)));
      fk.lift(1.84); X.load(0, t >= 6.2);
    } else {
      const bed = X.bedAt(15).y;
      drive(fk, FB, t < 10.1 ? ease(span(t, 8.2, 9.6)) * PLACE : PLACE - 6 * ease(span(t, 10.3, 11.8)));
      fk.lift(t < 9.6 ? bed + 0.26 : t < 10.1 ? bed + 0.26 * (1 - ease(span(t, 9.6, 10.1))) : bed - 0.06 * ease(span(t, 10.1, 10.4)));
      X.load(t < 10.1 ? 15 : 16, t < 10.1);
    }
    // the crossing: lamps from 12.4, gates down for the PAK, up once it's clear; then the truck held there goes
    X.crossing(ctx.ambient.phase, t >= 12.4 && t < 19.8, ease(span(t, 13.0, 13.8)) * (1 - ease(span(t, 18.8, 19.6))));
    const dz = track(t, [[19.8, 0], [26.4, 70, 11]]); X.truck.root.position.z = TL.z - 17.2 + dz; X.truck.roll(dz);
    // its block on the track, front unit to rear, until they turn off it; then each unit's way to its door, ahead of it
    // (both off in the rail-gear cutaway, on its cuts: from down at the rail they'd glow over the gear)
    const o = sOf(-60), cutaway = t >= CUTAWAY[0] && t < CUTAWAY[1] ? 0 : 1;
    const railX = t >= SPLIT.go ? X.stopX : X.unitX;
    X.link.userData.set(sOf(railX[0] + 4.6) - o, cutaway * env(t, 11.8, SPLIT.go + 0.5, 0.6), ctx.ambient.phase, sOf(railX[3] - 4.6) - o);
    for (const w of X.ways) w.userData.set(w.userData.len, cutaway * env(t, 19.8, SPLIT.dock + 0.5, 0.6), ctx.ambient.phase, sU - X.way.stop);
  },
  chips: [
    { t0: 0.6, t1: 4.2, p: 'interpreter', k: 'Custody record', text: 'Door 3 · 15:15', sub: 'ship → crane → Stōrm → transload', at: (S) => over(S.transload.box, 0.6) },
    { t0: 10.2, t1: 12.4, p: 'optimizer', k: 'Pallet count', text: '16 of 16', sub: 'matched to the packing list', at: (S) => S.transload.bedAt(15).add(V(0, 1.6, 0)) },
    { t0: 12.6, t1: 16.2, p: 'conductor', k: 'Rāden PAK ×4', text: 'Leader/follow · up to 20,000 lb', sub: 'gaps held, no couplers', at: (S) => V(S.transload.pakX - 1.5 * TL.pitch, 3.6, TL.z) },
    { t0: 23.2, t1: 26.0, p: 'conductor', k: 'DC North', text: 'Four units, four doors', sub: 'split up, nothing to uncouple', at: (S) => S.transload.dcAt.clone().add(V(0, 5.4, 11)) },
    { t0: 26.4, t1: 28.8, p: 'interpreter', k: 'Proof of delivery', text: '16:05 · record closed', sub: 'matched to the bill of lading', at: (S) => S.transload.dcAt.clone().add(V(0, 6.5, 2)) },
  ],
  shots: [
    { t0: 0, t1: 4.2, cam: (t) => cam(move(t, 0, 4.2, [V(-80, 30, 70), V(-74, 27, 64)]), V(-24, 2, 6), 40, { ...YARD, shadow: [V(-24, 0, 10), 80] }) },
    { t0: 4.2, t1: 8.4, cam: (t) => cam(move(t, 4.2, 8.4, [V(-18.6, 3.6, 14.2), V(-19.4, 3.4, 13.4)]), V(-25.6, 1.8, 6.4), 46, { ...CLOSE, shadow: [V(-25, 0, 6), 16] }) },
    { t0: 8.4, t1: 12.6, cam: (t) => cam(move(t, 8.4, 12.6, [V(18.6, 2.9, 1.6), V(17.8, 2.8, 1.9)]), V(9.4, 1.5, 6.0), 44, { ...CLOSE, shadow: [V(9.8, 0, 5), 18] }) },
    // the shot that goes with the pallets leaves the box (empty now, behind the warehouse) unmarked
    { t0: 12.6, t1: 18.6, follow: false, cam: (t) => cam(move(t, 12.6, 18.6, [V(116, 4.2, -16), V(113, 4.0, -14)]), V(92, 2.0, 7), 40, { ...YARD, shadow: [V(96, 0, 4), 50] }) },
    // then one shot from the whole site in to DC North's doors: Stōrm backs away with the empty at the left while the PAK
    // spreads out to the doors' spacing, and the four turn in, one to a door
    { t0: 18.6, t1: CUTAWAY[0], cam: SITE },
    // the cutaway: low by the front unit's leading rail gear as it swings up off the rail, the next unit beyond
    { t0: CUTAWAY[0], t1: CUTAWAY[1], follow: false, cam: (t, S) => { const x = S.transload.stopX[0] + RADEN.gear[1]; return cam(move(t, CUTAWAY[0], CUTAWAY[1], [V(x + 3.4, 0.75, TL.z + 3.3), V(x + 3.0, 0.7, TL.z + 3.0)]), V(x - 0.6, 0.42, TL.z), 34, { ...CLOSE, shadow: [V(x - 2, 0, TL.z), 9] }); } },
    { t0: CUTAWAY[1], t1: 28.8, cam: SITE },
  ],
};

// ---------------------------------------------------------------- the round trips: deliver, return, pick up
const cue = (id) => CUES.find((c) => c.id === id);
// crane 3's spreader over lane 3: waiting in frame, and high enough that a box up there is out of every swap shot
const WAIT = 9, HIGH = 20;
// One swap under crane 3 at phase u (0..1), its trolley over lane 3 throughout: down onto the empty and locked (lock), up
// out of the frame, where the empty is hidden and the next import, the red box, takes its place (gone), then down onto
// Stōrm's deck. seated is the count's own predicate on the clock's minute, so the picture and the counter seat on the
// same frame; from then on the spreader has let go and stands clear above the deck. Nothing says where the empty goes.
function swapAt(P, u, empty, seated, plan, clear = 0) {
  const st = P.storm, next = P.importBox;
  P.sts.pose({ boom: 0, trolley: LANE17, hoist: seated ? ON_STORM + clear : key(u, plan.keys), len: K.L20 });
  empty.visible = u < plan.gone; if (empty.visible) carry(empty, u < plan.lock ? st.slot : P.sts.slot);
  next.visible = u >= plan.gone; if (next.visible) carry(next, seated ? st.slot : P.sts.slot);
}
// Part A's swap at picture pace (the spreader is on the empty at the cut); round trip 33's on the model's minutes, down
// from waiting, with the import held at pin height while the pin men pull the cones, as in storm (11.0 to 14.4 there)
const PIN_AT = 0.6, PIN_DOWN = PIN_AT + 2.6 * (1 - PIN_AT) / 3.4;
const SWAP_A = { lock: 0.05, gone: 0.5, keys: [[0, ON_STORM], [0.05, ON_STORM], [0.47, HIGH], [0.53, HIGH], [1, ON_STORM]] };
const SWAP_R = { lock: 0.15, gone: 0.39, keys: [[0, WAIT], [0.1, ON_STORM], [0.15, ON_STORM], [0.37, HIGH], [0.41, HIGH], [PIN_AT, PIN], [PIN_DOWN, PIN], [1, ON_STORM]] };
// Port Lead 1's authority on a run back: lit from Stōrm's rear (leading, tail first) toward the port, brightest at Stōrm,
// its chevrons running portward. On a run out: a block from just behind Stōrm to the end of the lead, as in rail
function portbound(ctx, M, s, sl, k) { M.lead.userData.set(sl + STORM.z0 - (s.lead - 4), 0.9 * k, -ctx.ambient.phase); lift(ctx.camera, M.lead); }
function outbound(ctx, M, s, sl, k) { M.lead.userData.set(M.lead.userData.len, k, ctx.ambient.phase, Math.max(-1, sl - 14 - (s.lead - 4))); lift(ctx.camera, M.lead); }
// the chase on Port Lead 1, low off Stōrm's quarter: on a run back looking past it down the lead toward the gate, on a run
// out looking up the lead ahead of it
const chase = (o, l, fov) => (t, S) => { const q = at(S.port.storm.root, 0); return cam(q.clone().add(o), q.clone().add(l), fov, { ...YARD, shadow: [q, 60] }); };
const returnCam = chase(V(12, 2.5, 4), V(-35, 0, -10), 40), outCam = chase(V(5, 2.5, -15), V(-15, 0, 25), 36);
// low beside lane 3 at crane 3: from the landside looking seaward (Monday), and from the sea side looking inland, so the
// ship stays behind the camera through Thursday night's swap
const laneSeaward = () => cam(V(-20.6, 3.1, 24.4), V(-29, 2.8, 17), 44, { ...CLOSE, shadow: [V(-30, 0, 17), 20] });
const laneInland = () => cam(V(-20.6, 3.1, 9.6), V(-29, 2.8, 17), 44, { ...CLOSE, shadow: [V(-30, 0, 17), 20] });

// the aerial's passes: the round trip that takes out the import Part A seated (and brings it back empty) carries that red
// box across the cut; later round trips carry the unmarked one
function loopRun(P, s, minute) {
  const st = P.storm, { trip, leg, fraction } = roundTripAt(minute), box = trip === roundTripAt(SEAT_A).trip ? P.importBox : P.nextBox;
  st.root.visible = box.visible = passDrawnAt(minute);
  if (!st.root.visible) return;
  const elapsed = leg === 'out' ? fraction * OUT : (1 - fraction) * BACK;
  if (elapsed < portRun.lead) {
    drive(st, ROAD, track(elapsed, [[portRun.pull, s.crane], [portRun.pad, s.pad]]));
    st.gear(ease(span(elapsed, portRun.lower, portRun.down)));
  } else {
    const sl = track(elapsed, [[portRun.lead, s.lead], [portRun.gate, s.gate], [portRun.clear, s.run]]);
    rail(st, P.lead, sl, { y: rideY(P, sl) }); st.gear(1);
  }
  carry(box, st.slot);
}
// Part A: round trip 1's empty runs back from where loopRun's mirrored run has it at the cut in (minute 875, a third of
// the way back), at picture pace; then its swap, seated on the model's second seat (SEAT_A, the count's predicate), and
// everything still from the clock's first hold (19:30, PLATEAU)
const runBackFrom = (s) => once('runBack', () => track((1 - roundTripAt(minutesIn(cue('trips'), 0)).fraction) * BACK, [[portRun.lead, s.lead], [portRun.gate, s.gate], [portRun.clear, s.run]]));
const PLATEAU = tOf('trips', minutesIn(cue('trips'), TRIPS_AERIAL));
export const trips = {
  enter(S) { S.port.reset(); marks(S); },
  act(t, S, ctx) {
    const P = S.port, s = stops(P), st = P.storm, minute = ctx.ambient.minute;
    if (t < TRIPS_AERIAL) {
      P.life(t, ctx, { crane3: false, crane3Deck: ctx.ambient.minAt(ctx.ambient.entry) });
      st.root.visible = true;
      if (t < TRIPS_SWAP) {
        const sl = runBackFrom(s) - 17 * t;
        rail(st, P.lead, sl, { y: rideY(P, sl) }); st.gear(1); carry(P.box, st.slot);
        P.sts.pose({ boom: 0, trolley: LANE17, hoist: WAIT, len: K.L20 });
        portbound(ctx, marks(S), s, sl, ease(span(t, 0, 0.5)));
      } else {
        drive(st, ROAD, s.crane); st.gear(0);
        swapAt(P, span(t, TRIPS_SWAP, TRIPS_LOCK), P.box, minute >= SEAT_A, SWAP_A, 2.2 * ease(span(t, TRIPS_LOCK + 0.1, PLATEAU)));
      }
    } else {
      P.life(t, ctx);
      P.box.visible = false;
      loopRun(P, s, minute);
      const M = marks(S);
      for (const line of [M.road, M.lead]) line.userData.set(line.userData.len, 0.42, 0);
      lift(ctx.camera, M.road, M.lead);
    }
  },
  chips: [
    { t0: TRIPS_LOCK, t1: TRIPS_AERIAL, p: 'optimizer', k: 'Corner locks', text: 'Four engaged', sub: 'the next import', at: (S) => at(S.port.storm.root, STORM.deck).add(V(0, 0, 1.6)) },
  ],
  shots: [
    { t0: 0, t1: TRIPS_SWAP, cam: returnCam },
    { t0: TRIPS_SWAP, t1: TRIPS_AERIAL, cam: laneSeaward },
    { t0: TRIPS_AERIAL, t1: cue('trips').dur, follow: false, cam: () => cam(V(193, 115, 509), V(141, 0, 441), 37, { ...AERIAL, shadow: [V(140, 0, 445), 125] }) },
  ],
};

// ---------------------------------------------------------------- round trip 33 back to crane 3, then 34 out to door 3
// reload: R0 at door 3 on the transload; then on the port R2 back on Port Lead 1 past the gate, R3 up lane 3 to its stop,
// R4 the swap on the model's minutes, R5 away to the pad, gear down and onto the lead. back: B0 out past the gate, then
// in to door 3 on the transload
const R4_PINS = tOf('reload', LAST.crane + PIN_AT * SWAP), R4_DOWN = tOf('reload', LAST.crane + PIN_DOWN * SWAP);
const T_PAD = tOf('reload', LAST.seated + portRun.pad), T_LEAD = tOf('reload', LAST.seated + portRun.lead);
const HOLD = cue('reload').timer.at(-1)[0], QUEUE = [RELOAD_PORT + 5.0, RELOAD_GATE - 0.5];
// Stōrm stands 2.6 m short of the gate through reload's hold (from 27.6), the nearest place from which it can pass the gate
// on the model's minute a second into back (5.3 m/s², then 3.3 m/s² to 16 m/s by the cut). The model has it 41 m back
// there, and from that far the gate is 9 g away.
const HOLD_D = 2.6, CREEP = 2, RUN_OUT = 16, V_GATE = 2 * HOLD_D / BACK_GATE;
function enterPort(S) { const P = S.port; P.reset(); P.storm.root.visible = true; marks(S); }
// door 3 at night: the PAK waiting at its stop, the forklift by it, the crossing quiet, the box shut and unmarked in its
// paint (round trip 33's gray, or round trip 34's import in the red of the port's import box)
function enterDoor3(S, paint) {
  const X = S.transload;
  X.markings(false, paint); X.box.visible = X.fork.root.visible = X.storm.root.visible = true;
  X.pak(PAK0); X.load(0); X.doors(0); X.crossing(0, false, 0);
  X.truck.root.position.z = TL.z - 17.2; X.truck.roll(0);
}
// R0: round trip 33's last pallet onto the PAK's front unit (placed at 1.6), the box shut by the unload minute, then
// Stōrm backs away west with the empty, tail first
function lastPallet(t, X) {
  X.stormAt(track(t, [[RELOAD_UNLOADED, X.door3], [RELOAD_PORT, X.door3 - 5, -6]])); carry(X.box, X.storm.slot);
  X.doors(1 - ease(span(t, 2.2, RELOAD_UNLOADED)), 0);
  const fk = X.fork, bed = X.bedAt(15).y, placed = t >= 1.6, retreat = ease(span(t, 1.6, 3.0));
  drive(fk, FB, PLACE * ease(span(t, -0.6, 1.0)) - 4 * retreat);
  fk.lift(bed + 0.26 * (1 - ease(span(t, 1.0, 1.6))) - 0.06 * retreat);
  X.load(placed ? 16 : 15, !placed);
}
// crane 3 and the pin men through round trip 33's swap, on the clock's minute; the count's predicate seats the import
function swapR(P, minute) {
  const u = (minute - LAST.crane) / SWAP;
  swapAt(P, Math.min(1, Math.max(0, u)), P.nextBox, roundTripAt(minute).completed >= LAST.trip, SWAP_R, (HIGH - ON_STORM) * ease(span(minute, LAST.seated + 0.4, LAST.seated + 6)));
  pinMen(P, 11.0 + (u - PIN_AT) * 3.4 / (1 - PIN_AT));
}
export const reload = {
  follow: false,
  setAt: (t) => (t < RELOAD_PORT ? 'transload' : 'port'),
  enter(S, key) { if (key === 'port') enterPort(S); else enterDoor3(S); },
  act(t, S, ctx) {
    if (t < RELOAD_PORT) { lastPallet(t, S.transload); return; }
    const P = S.port, s = stops(P), st = P.storm, M = marks(S), minute = ctx.ambient.minute;
    P.life(t, ctx, { crane3: false });
    P.box.visible = false;
    if (t < RELOAD_GATE) {
      // in where the model has it (the end of the port's frame) and past the gate on its minute, at a steady 20 m/s
      const sl = s.run + (s.gate - s.run) * (t - RELOAD_PORT) / (RELOAD_GATE - RELOAD_PORT);
      rail(st, P.lead, sl, { y: rideY(P, sl) }); st.gear(1);
      portbound(ctx, M, s, sl, ease(span(t, RELOAD_PORT, RELOAD_PORT + 0.5)));
      M.queue.userData.set(env(t, QUEUE[0], QUEUE[1], 0.6) * 0.9, ctx.ambient.phase);
    } else if (t < RELOAD_PULL) {
      // backing the last 10 m up lane 3's straight to its stop under crane 3 (7.6 m/s, braking 2.9 m/s²)
      drive(st, ROAD, track(t, [[RELOAD_GATE, s.crane + 10, -20 / (RELOAD_STOP - RELOAD_GATE)], [RELOAD_STOP, s.crane]])); st.gear(0);
    } else if (t < T_PAD) {
      // away from the hook on storm's pull-away keys, of which only the first 1.2 s (2 m) show before the cut to the pad;
      // there its rail gear swings down on the model's minutes
      drive(st, ROAD, track(t, [[RELOAD_PULL, s.crane], [RELOAD_PULL + 5.4, s.crane + 30, 8]])); st.gear(0);
    } else if (t < T_LEAD) {
      drive(st, ROAD, s.pad); st.gear(ease(span(minute - LAST.seated, portRun.lower, portRun.down)));
    } else {
      // out on Port Lead 1 nose first, braking evenly into the hold
      const sH = s.gate - HOLD_D, sl = track(t, [[T_LEAD, sH - CREEP * (HOLD - T_LEAD) / 2, CREEP], [HOLD, sH]]);
      rail(st, P.lead, sl, { y: rideY(P, sl) }); st.gear(1);
      outbound(ctx, M, s, sl, ease(span(t, T_LEAD, T_LEAD + 0.5)));
    }
    swapR(P, minute);
  },
  // the anchors sit low on the box, on the queue and on the near pin man, so each label clears the pane's side and trips
  // panels in 1280-1920 px windows (hud.js drops a chip it can't place). The gate queue's rides with Stōrm along the
  // trucks queued 40 m off its left (a point at the gate fell behind the box); the pin man stands still through his window
  chips: [
    { t0: RELOAD_PORT + 0.5, t1: RELOAD_PORT + 4.5, p: 'conductor', k: 'Port Lead 1', text: 'Track authority', sub: 'to crane 3', at: (S) => inFrame(S.port.nextBox, 0, 0.65, 2.5) },
    { t0: QUEUE[0], t1: QUEUE[1], p: 'sentinel', k: 'Gate queue', text: 'About 30 min', sub: 'Stōrm isn’t in it', at: (S) => inFrame(S.port.storm.root, -40, 3.2, 6) },
    { t0: R4_PINS + 0.2, t1: R4_DOWN, p: 'terminal', k: 'Pin men', text: 'Four cones, by hand', sub: 'the same crew as today', at: () => V(PIN_MEN[1][0], 2.0, PIN_MEN[1][1]) },
    { t0: RELOAD_SEATED, t1: RELOAD_SEATED + 1.6, p: 'optimizer', k: 'Corner locks', text: 'Four engaged', sub: 'the next import', at: (S) => at(S.port.storm.root, STORM.deck) },
  ],
  shots: [
    { t0: 0, t1: 2.4, cam: () => cam(V(19, 3.5, 2), V(9.4, 1.5, 6), 44, { ...CLOSE, shadow: [V(9.8, 0, 5), 18] }) },
    { t0: 2.4, t1: RELOAD_PORT, cam: (t, S) => { const p = at(S.transload.box, 1); return cam(p.clone().add(V(8, 12, 28)), p, 44, { ...YARD, shadow: [p, 46] }); } },
    { t0: RELOAD_PORT, t1: RELOAD_GATE, cam: returnCam },
    { t0: RELOAD_GATE, t1: RELOAD_SWAP, cam: laneIn(RELOAD_GATE, RELOAD_SWAP) },
    { t0: RELOAD_SWAP, t1: R4_PINS, cam: laneInland },
    { t0: R4_PINS, t1: RELOAD_PULL, cam: (t) => cam(move(t, R4_PINS, RELOAD_PULL, [V(-22.3, 5.0, 7.9), V(-23.3, 4.8, 8.8)]), V(-30, 2.4, 17), 40, { ...CLOSE, shadow: [V(-30, 0, 17), 18] }) },
    { t0: RELOAD_PULL, t1: T_PAD, cam: headOn },
    // the pad at night, wide off Stōrm's right side: rail's wheel-level close reads as black in the dark
    { t0: T_PAD, t1: T_LEAD, cam: (t, S) => { const r = S.port.storm.root; return cam(inFrame(r, 10, 2.4, 6), inFrame(r, 0, 0.9, 0.5), 36, { ...CLOSE, shadow: [inFrame(r, 0, 0, 0), 16] }); } },
    { t0: T_LEAD, t1: cue('reload').dur, cam: outCam },
  ],
};
export const back = {
  follow: false,
  setAt: (t) => (t < BACK_CLEAR ? 'port' : 'transload'),
  enter(S, key) { if (key === 'port') enterPort(S); else enterDoor3(S, S.port.importBox.material.color); },
  act(t, S, ctx) {
    const minute = ctx.ambient.minute;
    if (t < BACK_CLEAR) {
      // round trip 34 out from the hold, past the gate on the model's minute, under the authority's block
      const P = S.port, s = stops(P), st = P.storm;
      P.life(t, ctx, { crane3: false });
      P.box.visible = false;
      const sl = track(t, [[0, s.gate - HOLD_D], [BACK_GATE, s.gate, V_GATE], [BACK_CLEAR, s.gate + (V_GATE + RUN_OUT) / 2 * (BACK_CLEAR - BACK_GATE), RUN_OUT]]);
      rail(st, P.lead, sl, { y: rideY(P, sl) }); st.gear(1);
      outbound(ctx, marks(S), s, sl, 1);
      swapR(P, minute);
      return;
    }
    // in to door 3 on the clock: 60 m out per 45 minutes to go (9.7 m out at the cut, at 9.8 m/s, braking at most 0.8 g),
    // so it stops on 23:00 by construction; the box stays shut
    const X = S.transload;
    X.stormAt(X.door3 - 60 * Math.max(0, NEXT_DOOR - minute) / OUT); carry(X.box, X.storm.slot);
    drive(X.fork, FB, PLACE - 4); X.fork.lift(X.bedAt(15).y - 0.06);
  },
  chips: [
    { t0: BACK_DOOR + 0.2, t1: 11.6, p: 'interpreter', k: 'Custody record', text: 'Door 3 · 23:00', sub: `round trip ${LAST.trip + 1}`, at: (S) => inFrame(S.transload.box, 0, 0.65, -2.4) },
  ],
  shots: [
    { t0: 0, t1: BACK_CLEAR, cam: outCam },
    { t0: BACK_CLEAR, t1: cue('back').dur, cam: (t) => cam(move(t, BACK_DOOR, 12, [V(-21, 3.4, 17), V(-21.7, 3.3, 16.4)]), V(-32, 1.6, 6.6), 38, { ...CLOSE, shadow: [V(-30, 0, 7), 18] }) },
  ],
};

// ---------------------------------------------------------------- finale: the port at dusk, under the cards
export const finale = {
  enter(S) { S.port.reset(); },
  act(t, S, ctx) { S.port.life(t, ctx); },
};
