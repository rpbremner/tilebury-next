/* The Evil Research Lab (3.3), a rare result of a sheep farm's trading: PLACEHOLDER art and
   animation, replaced in the specials round. It shows ground fog from smoke records, a colored
   glow prop at night, and the town's street lights flickering nearby. */
import { pasture, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, PROP_RANGE, fxSlot, paintParts, propLook, type FarmArt } from './model.ts';

const GLOW = PROP_RANGE.LAB;

function modelLab(m: FarmModel, size: number): void {
  const shadows: ShadowBox[] = [];
  pasture(m, size, { inset: 0.04, grass: '#9a9a92', patches: [], tracks: [], shadows });
  m.box(0.4, 0.4, 0, size - 0.8, size - 0.8, 0.55, '#8d8f8a');
  shadows.push([0.4, 0.4, size - 0.8, size - 0.8, 0.55]);
}

export const LAB_ART: FarmArt = {
  art: ART.LAB, name: 'Evil Research Lab', looks: ['Built'],
  height: () => 1.0,
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelLab(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => [[0.4, 0.4, size - 0.8, size - 0.8, 0.55]],
  props: [{
    type: GLOW, size: 2, height: 0.3,
    paint(p) { if (p.night && p.lights) p.disc(1, 1, 0.01, 0.9, 'rgba(90,255,120,0.35)'); },
  }],
  fx(f, out) {
    let k = 0;
    for (let i = 0; i < 8; i++) {
      const a = f.t * 0.15 + i * 0.785, it = fxSlot(out, k++);
      it.kind = 'smoke'; it.x = f.size / 2 + Math.cos(a) * f.size * 0.55; it.y = f.size / 2 + Math.sin(a) * f.size * 0.55;
      it.z = 0.05; it.alpha = 0.35; it.radius = 0.35;
    }
    if (f.night > 0.2 && f.lights) {
      const it = fxSlot(out, k++);
      it.kind = 'prop'; it.x = f.size / 2; it.y = f.size / 2; it.z = 0.02; it.alpha = 0.6 + 0.4 * Math.sin(f.t * 1.3);
      it.scaleY = 1; it.look = propLook(GLOW, 0, 2, 0, 0);
    }
    return k;
  },
  streetLights: (t, dx, dy) => (Math.hypot(dx, dy) < 6 && Math.sin(t * 23 + dx * 3) > 0.6 ? 0.2 : 1),
};
