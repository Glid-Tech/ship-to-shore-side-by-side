// The two holds frame the grounded box and the docked PAK. The dray keeps its authored camera through recap.
import { V, cam, AERIAL, YARD } from './shots.js';

export const stacked = {
  cam(t, S) {
    const p = S.port.box.position.clone().add(V(0, 1.3, 0));
    return cam(p.clone().add(V(-65, 93, 70)), p, 39, { ...AERIAL, shadow: [p, 100] });
  },
};
export const delivered = {
  follow: false,
  cam(t, S) {
    const p = S.transload.dcAt.clone().add(V(0, 3, 3));
    return cam(p.clone().add(V(-12, 17, 52)), p, 40, { ...YARD, shadow: [p, 65] });
  },
};
