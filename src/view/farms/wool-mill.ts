/* The Wool Mill (3.3), an ordinary result of a sheep farm's trading that replaces the farm on the
   same plot: PLACEHOLDER art, replaced in the next round. One look, in each farm size. */
import { pasture, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, paintParts, type FarmArt } from './model.ts';

function modelWoolMill(m: FarmModel, size: number): void {
  const shadows: ShadowBox[] = [], w = size - 0.6, h = 0.7;
  pasture(m, size, { inset: 0.04, grass: '#bdb8ae', patches: [], tracks: [], shadows });
  m.box(0.3, 0.3, 0, w, w * 0.6, h, '#a5523e');
  shadows.push([0.3, 0.3, w, w * 0.6, h]);
}

export const WOOL_MILL_ART: FarmArt = {
  art: ART.WOOL_MILL, name: 'Wool Mill', looks: ['Built'],
  height: () => 1.4,
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelWoolMill(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => [[0.3, 0.3, size - 0.6, (size - 0.6) * 0.6, 0.7]],
};
