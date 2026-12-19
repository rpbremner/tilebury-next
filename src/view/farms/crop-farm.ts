/* The crop farm (3.3): PLACEHOLDER art, replaced in the next round. A crop farm grows crops on
   its own through three looks and stays a farm. */
import { fence, pasture, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, paintParts, type FarmArt } from './model.ts';

function modelCropFarm(m: FarmModel, size: number, stage: number): void {
  const shadows: ShadowBox[] = [], h = 0.3 + 0.1 * stage;
  pasture(m, size, { inset: 0.04, grass: ['#b58f5f', '#8cc55d', '#d8bf68'][stage], patches: [], tracks: [], shadows });
  fence(m, { x0: 0.08, y0: 0.08, x1: size - 0.08, y1: size - 0.08 });
  m.box(0.2, 0.2, 0, 0.5, 0.4, h, '#9c7a55');
  shadows.push([0.2, 0.2, 0.5, 0.4, h]);
}

export const CROP_FARM_ART: FarmArt = {
  art: ART.CROP_FARM, name: 'Crop Farm', looks: ['New plot', 'Growing', 'Grown'],
  height: () => 1.0,
  paint(p, _vc, size, stage) {
    const m = new FarmModel();
    modelCropFarm(m, size, stage);
    paintParts(p, m, size);
  },
  massing: (size, stage) => [[0.08, 0.08, size - 0.16, size - 0.16, 0.12], [0.2, 0.2, 0.5, 0.4, 0.3 + 0.1 * stage]],
};
