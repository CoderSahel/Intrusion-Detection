import test from 'node:test';
import assert from 'node:assert/strict';
import { fit, toInput, overlap, findPeople } from '../docs/yolo.js';

test('a wide picture is scaled and centred', () => {
  assert.deepEqual(fit(1280, 720), { scale: 0.5, w: 640, h: 360, left: 0, top: 140 });
});

test('pixels are split into colour planes', () => {
  assert.deepEqual([...toInput(new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]))], [1, 0, 0, 1, 0, 0]);
});

test('overlap goes from 0 to 1', () => {
  const box = { x1: 0, y1: 0, x2: 10, y2: 10 };
  assert.equal(overlap(box, box), 1);
  assert.equal(overlap(box, { x1: 20, y1: 0, x2: 30, y2: 10 }), 0);
});

test('keeps strong people only, once each, in picture coordinates', () => {
  // Columns: a person, a near-duplicate, a weak person, a car.
  const columns = [[320, 320, 100, 200, .9, .1], [322, 320, 100, 200, .8, .1], [100, 200, 50, 80, .4, 0], [500, 300, 50, 80, .6, .9]];
  const data = Float32Array.from([0, 1, 2, 3, 4, 5].flatMap(row => columns.map(c => c[row])));
  const people = findPeople(data, [1, 6, 4], fit(1280, 720), .5);
  assert.equal(people.length, 1);
  const { x1, y1, x2, y2 } = people[0];
  assert.deepEqual([x1, y1, x2, y2], [540, 160, 740, 560]);
});
