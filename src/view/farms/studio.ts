/* The Music Production Studio (3.3), a rare result of a sheep farm's trading: PLACEHOLDER art and
   animation, replaced in the specials round. It shows props drifting up from the roof and a beat
   that squashes the building. */
import { pasture, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, PROP_RANGE, fxSlot, paintParts, propLook, type FarmArt } from './model.ts';

const NOTE = PROP_RANGE.STUDIO;
const COLORS = ['#f2c14e', '#e86a92', '#5bc0eb', '#9bc53d'];

function modelStudio(m: FarmModel, size: number): void {
  const shadows: ShadowBox[] = [];
  pasture(m, size, { inset: 0.04, grass: '#8cc55d', patches: [], tracks: [], shadows });
  m.box(0.4, 0.4, 0, size - 0.8, size - 0.9, 0.6, '#8a4a3a');
  shadows.push([0.4, 0.4, size - 0.8, size - 0.9, 0.6]);
}

export const STUDIO_ART: FarmArt = {
  art: ART.STUDIO, name: 'Music Production Studio', looks: ['Built'],
  height: () => 1.2,
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelStudio(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => [[0.4, 0.4, size - 0.8, size - 0.9, 0.6]],
  props: [{
    type: NOTE, size: 1, height: 0.3,
    paint(p, variant) { p.disc(0.5, 0.5, 0.08, 0.07, p.night && p.lights ? p.lit(COLORS[variant & 3]) : p.col(COLORS[variant & 3])); },
  }],
  fx(f, out) {
    let k = 0;
    for (let i = 0; i < 4; i++) {
      const age = (f.t + i * 0.8) % 3.2, it = fxSlot(out, k++);
      it.kind = 'prop'; it.x = f.size / 2 + Math.sin(age * 2 + i) * 0.25; it.y = f.size / 2; it.z = 0.7 + age * 0.35;
      it.alpha = 1 - age / 3.2; it.scaleY = 1; it.look = propLook(NOTE, i & 3, 1, 0, 0);
    }
    return k;
  },
  squash: (t) => 1 + 0.02 * Math.max(0, Math.sin(t * Math.PI * 4)),
};
