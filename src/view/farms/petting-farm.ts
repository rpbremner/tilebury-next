/* The Petting Farm (3.3), an ordinary result of a sheep farm's trading that replaces the farm on
   the same plot: PLACEHOLDER art, replaced in the next round. One look, in each farm size. */
import { fence, pasture, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, paintParts, type FarmArt } from './model.ts';

function modelPettingFarm(m: FarmModel, size: number): void {
  const shadows: ShadowBox[] = [];
  pasture(m, size, { inset: 0.04, grass: '#8cc55d', patches: [], tracks: [], shadows });
  fence(m, { x0: 0.08, y0: 0.08, x1: size - 0.08, y1: size - 0.08, rails: '#f1ece2' });
  m.box(0.25, 0.25, 0, 0.5, 0.4, 0.35, '#b8432f');
  shadows.push([0.25, 0.25, 0.5, 0.4, 0.35]);
}

export const PETTING_FARM_ART: FarmArt = {
  art: ART.PETTING_FARM, name: 'Petting Farm', looks: ['Built'],
  height: () => 1.0,
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelPettingFarm(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => [[0.08, 0.08, size - 0.16, size - 0.16, 0.12], [0.25, 0.25, 0.5, 0.4, 0.35]],
};
