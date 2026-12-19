/* The Casino (3.3), a rare result of a sheep farm's trading: PLACEHOLDER art and animation, replaced
   in the specials round. It shows how the animation members of FarmArt plug in: a prop that
   blinks at night. */
import { pasture, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, PROP_RANGE, fxSlot, paintParts, propLook, type FarmArt } from './model.ts';

const SIGN = PROP_RANGE.CASINO;

function modelCasino(m: FarmModel, size: number): void {
  const shadows: ShadowBox[] = [];
  pasture(m, size, { inset: 0.04, grass: '#c9c3b6', patches: [], tracks: [], shadows });
  m.box(0.3, 0.3, 0, size - 0.6, size - 0.8, 0.5, '#7a2d3a');
  shadows.push([0.3, 0.3, size - 0.6, size - 0.8, 0.5]);
}

export const CASINO_ART: FarmArt = {
  art: ART.CASINO, name: 'Casino', looks: ['Built'],
  height: () => 1.2,
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelCasino(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => [[0.3, 0.3, size - 0.6, size - 0.8, 0.5]],
  props: [{
    type: SIGN, size: 1, height: 0.4,
    paint(p) { p.disc(0.5, 0.5, 0.1, 0.14, p.night && p.lights ? p.lit('#ff4fd8') : p.col('#7a3a6a')); },
  }],
  fx(f, out) {
    if (!(f.night > 0.2 && f.lights) || Math.floor(f.t * 2) % 2 === 1) return 0;
    const it = fxSlot(out, 0);
    it.kind = 'prop'; it.x = f.size / 2; it.y = f.size - 0.45; it.z = 0.55; it.alpha = 1; it.scaleY = 1;
    it.look = propLook(SIGN, 0, 1, 0, 0);
    return 1;
  },
};
