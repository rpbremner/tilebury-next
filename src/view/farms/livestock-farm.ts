/* The livestock farm (3.3): PLACEHOLDER art, replaced in the next round. A livestock farm raises a
   mix of animals, grows on its own through three looks and stays a farm. */
import { fence, pasture, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, paintParts, type FarmArt } from './model.ts';

function modelLivestockFarm(m: FarmModel, size: number, stage: number): void {
  const shadows: ShadowBox[] = [], h = 0.3 + 0.1 * stage;
  pasture(m, size, { inset: 0.04, grass: ['#a99a6a', '#8cc55d', '#7fb653'][stage], patches: [], tracks: [], shadows });
  fence(m, { x0: 0.08, y0: 0.08, x1: size - 0.08, y1: size - 0.08 });
  m.box(0.2, 0.2, 0, 0.5, 0.4, h, '#8b4a3c');
  shadows.push([0.2, 0.2, 0.5, 0.4, h]);
}

export const LIVESTOCK_FARM_ART: FarmArt = {
  art: ART.LIVESTOCK_FARM, name: 'Livestock Farm', looks: ['New plot', 'Growing', 'Grown'],
  height: () => 1.0,
  paint(p, _vc, size, stage) {
    const m = new FarmModel();
    modelLivestockFarm(m, size, stage);
    paintParts(p, m, size);
  },
  massing: (size, stage) => [[0.08, 0.08, size - 0.16, size - 0.16, 0.12], [0.2, 0.2, 0.5, 0.4, 0.3 + 0.1 * stage]],
};
