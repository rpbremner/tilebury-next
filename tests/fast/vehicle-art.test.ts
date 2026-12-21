// The bus, ambulance and freight truck (src/view/vehicles.ts) for car records of those kinds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIGHT_DARK, LIGHT_DAY, spriteKey, vehicleLook } from '../../src/core/look.ts';
import { hexRgb, rgbCss, scaleRgb } from '../../src/core/util.js';
import { paintSprite, spriteBounds } from '../../src/view/sprite-cache.ts';
import { FLEET_KINDS, VEHICLE_HALF_LENGTH } from '../../src/view/vehicles.ts';
import { marksOf, withCanvas, type Mark } from './lib/canvas.ts';

const B = 64;
const paint = (kind: string, color: number, flash: boolean, dir: number, light: number) =>
  paintSprite(spriteKey(vehicleLook(kind, color, flash, dir), 0, light), B);
const fills = (marks: Mark[]) => marks.map(m => m.style).join('|');
// Screen width of what a sprite paints, ignoring the soft shadow and the night's headlight pool.
function body(marks: Mark[]): number {
  const solid = marks.filter(m => !m.style.startsWith('rgba'));
  return Math.max(...solid.map(m => m.x1)) - Math.min(...solid.map(m => m.x0));
}

test('the bus, ambulance and freight truck paint inside their sprites, in every direction, by day and night', () => withCanvas(() => {
  assert.deepEqual(FLEET_KINDS, ['bus', 'ambulance', 'freight']);
  for (const kind of FLEET_KINDS) {
    for (let dir = 0; dir < 4; dir++) {
      for (const light of [LIGHT_DAY, LIGHT_DARK]) {
        const s = paint(kind, 0, false, dir, light), marks = marksOf(s), { width, height } = spriteBounds(vehicleLook(kind, 0, false, dir), B).canvas;
        assert.deepEqual([s.canvas.width, s.canvas.height], [width, height]);
        assert.ok(marks.length > 10, `${kind} ${dir}`);
        for (const m of marks) {
          assert.ok(m.x0 >= -0.5 && m.y0 >= -0.5 && m.x1 <= width + 0.5 && m.y1 <= height + 0.5, `${kind} dir ${dir} light ${light}: ${m.style} at [${m.x0}, ${m.y0}]-[${m.x1}, ${m.y1}] in ${width}x${height}`);
        }
      }
      assert.notEqual(fills(marksOf(paint(kind, 0, false, dir, LIGHT_DAY))), fills(marksOf(paint(kind, 0, false, dir, LIGHT_DARK))), `${kind} darkens`);
    }
  }
  // Each kind is its own vehicle, and none is drawn as a car.
  const pictures = ['car', ...FLEET_KINDS].map(kind => fills(marksOf(paint(kind, 0, false, 1, LIGHT_DAY))));
  assert.equal(new Set(pictures).size, pictures.length);
  // Seen side on, the long ones are longer than a car, and half their length is what traffic spaces.
  const car = body(marksOf(paint('car', 0, false, 1, LIGHT_DAY)));
  for (const kind of FLEET_KINDS) {
    const long = body(marksOf(paint(kind, 0, false, 1, LIGHT_DAY)));
    assert.ok(long > car, `${kind} ${long} beside a car ${car}`);
    assert.ok(VEHICLE_HALF_LENGTH[kind] > 0.17, kind);
  }
}));

test('the ambulance flashes, the bus lights up at night and liveries follow the color', () => withCanvas(() => {
  for (let dir = 0; dir < 4; dir++) {
    assert.notEqual(fills(marksOf(paint('ambulance', 0, true, dir, LIGHT_DAY))), fills(marksOf(paint('ambulance', 0, false, dir, LIGHT_DAY))));
  }
  const lit = rgbCss(scaleRgb(hexRgb('#ffe7a3'), 0.85));
  assert.ok(marksOf(paint('bus', 0, false, 2, LIGHT_DARK)).some(m => m.style === lit), 'lit windows at night');
  assert.ok(!marksOf(paint('bus', 0, false, 2, LIGHT_DAY)).some(m => m.style === lit));
  assert.notEqual(fills(marksOf(paint('bus', 0, false, 1, LIGHT_DAY))), fills(marksOf(paint('bus', 1, false, 1, LIGHT_DAY))), 'the depot\'s two fleets');
  assert.notEqual(fills(marksOf(paint('freight', 0, false, 1, LIGHT_DAY))), fills(marksOf(paint('freight', 1, false, 1, LIGHT_DAY))));
}));
