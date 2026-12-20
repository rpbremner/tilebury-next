import { lookFacing, lookShape, lookSize, viewKey } from '../core/look.ts';
import { convexHull, rotX, rotY } from '../core/util.js';

export const SHADOW_DX = 0.3, SHADOW_DY = -0.45;
// The camera leaves this much room above a lot. Its longest shadow fits within
// the four surrounding tiles invalidated with that lot.
export const MAX_BUILDING_HEIGHT = 7;

// Local massing is [x, y, width, depth, height]. View boxes use opposite corners.
type Massing = (look: number) => readonly (readonly number[])[];
type ViewBox = [number, number, number, number, number];

export function shadowHullsFromBoxes(boxes: readonly (readonly number[])[]): number[][][] {
  return boxes.map(([a0, b0, a1, b1, h]) => {
    const sx = SHADOW_DX * h, sy = SHADOW_DY * h;
    return convexHull([
      [a0, b0], [a1, b0], [a1, b1], [a0, b1],
      [a0 + sx, b0 + sy], [a1 + sx, b0 + sy], [a1 + sx, b1 + sy], [a0 + sx, b1 + sy],
    ]);
  });
}

// Cache by model, never by site. Height is independent of facing; the silhouettes
// and shadow hulls use the same boxes after combining facing and camera rotation.
export function buildingGeometry(massing: Massing, emptyTop = 0.3) {
  const views = new Map<number, ViewBox[]>(), shadows = new Map<number, number[][][]>();
  const tops = new Map<number, number>();

  function viewBoxes(look: number, rot: number): ViewBox[] {
    const key = viewKey(look, rot);
    let boxes = views.get(key);
    if (!boxes) {
      const size = lookSize(look), view = lookFacing(key);
      boxes = massing(look).map(([x, y, w, d, h]): ViewBox => {
        const a0 = rotX(view, size, x, y), a1 = rotX(view, size, x + w, y + d);
        const b0 = rotY(view, size, x, y), b1 = rotY(view, size, x + w, y + d);
        return [Math.min(a0, a1), Math.min(b0, b1), Math.max(a0, a1), Math.max(b0, b1), h];
      });
      views.set(key, boxes);
    }
    return boxes;
  }

  function shadowShapes(look: number, rot: number): number[][][] {
    const key = viewKey(look, rot);
    let hulls = shadows.get(key);
    if (!hulls) {
      hulls = shadowHullsFromBoxes(viewBoxes(look, rot));
      shadows.set(key, hulls);
    }
    return hulls;
  }

  function top(look: number): number {
    const key = lookShape(look);
    let height = tops.get(key);
    if (height === undefined) {
      const boxes = massing(look);
      height = boxes.length ? Math.max(...boxes.map(box => box[4])) : emptyTop;
      tops.set(key, height);
    }
    return height;
  }

  return { viewBoxes, shadowShapes, top };
}
