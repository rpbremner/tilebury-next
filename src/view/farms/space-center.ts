/* The Space Center (3.3), a rare result of a sheep farm's trading: PLACEHOLDER art and animation,
   replaced in the specials round. It shows a repeating event (a launch) that empties the pad
   (the building's look changes once when it starts and once when a new rocket is back), with a
   rocket prop climbing on a column of smoke. */
import { pasture, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, PROP_RANGE, fxSlot, paintParts, propLook, type FarmArt } from './model.ts';

const ROCKET = PROP_RANGE.SPACE_CENTER;
const LAUNCH = 6, EMPTY = 14;

function modelSpaceCenter(m: FarmModel, size: number, stage: number): void {
  const shadows: ShadowBox[] = [];
  pasture(m, size, { inset: 0.04, grass: '#bdb8ae', patches: [], tracks: [], shadows });
  m.box(0.25, 0.25, 0, 0.5, 0.4, 0.3, '#d6d2c8');
  if (stage === 0) m.box(size / 2 - 0.08, size / 2 - 0.08, 0, 0.16, 0.16, 0.9, '#f2f2ee');
  shadows.push([0.25, 0.25, 0.5, 0.4, 0.3]);
}

export const SPACE_CENTER_ART: FarmArt = {
  art: ART.SPACE_CENTER, name: 'Space Center', looks: ['Rocket ready', 'Pad empty'],
  height: () => 1.2,
  paint(p, _vc, size, stage) {
    const m = new FarmModel();
    modelSpaceCenter(m, size, stage);
    paintParts(p, m, size);
  },
  massing: (size, stage) => [[0.25, 0.25, 0.5, 0.4, 0.3], ...(stage === 0 ? [[size / 2 - 0.08, size / 2 - 0.08, 0.16, 0.16, 0.9]] : [])],
  props: [{
    type: ROCKET, size: 1, height: 1.0,
    paint(p) { p.box(0.42, 0.42, 0, 0.16, 0.16, 0.9, '#f2f2ee'); },
  }],
  event: { label: 'Launch', every: 30, length: LAUNCH },
  eventStage: (_size, since) => (since >= 0 && since < EMPTY ? 1 : 0),
  fx(f, out) {
    if (!(f.since >= 0 && f.since < LAUNCH)) return 0;
    const s = f.since, c = f.size / 2;
    let k = 0;
    const rocket = fxSlot(out, k++);
    rocket.kind = 'prop'; rocket.x = c; rocket.y = c; rocket.z = 0.6 * s * s; rocket.alpha = 1; rocket.scaleY = 1;
    rocket.look = propLook(ROCKET, 0, 1, 0, 0);
    for (let i = 0; i < 12; i++) {
      const age = s - i * 0.25;
      if (age < 0 || age > 3) continue;
      const it = fxSlot(out, k++);
      it.kind = 'smoke'; it.x = c + age * 0.1; it.y = c; it.z = 0.15 + age * 0.12; it.alpha = 0.6 * (1 - age / 3); it.radius = 0.15 + age * 0.1;
    }
    return k;
  },
};
