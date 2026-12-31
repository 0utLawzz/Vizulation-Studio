import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LongRangeWaves } from '../src/services/longRangeWaves.ts';

const opts = { enabled: true, reach: 1, duration: 1.8, intensity: 0.75 };
function hit(w, conf = opts, x = .5, y = .5) { w.step(0, true, 1, x, y, conf); }
function age(w, t, conf = opts) { w.step(t, false, 0, .5, .5, conf); }

test('default off and older saved presets are inert; disabling clears history', () => {
  const w = new LongRangeWaves();
  hit(w, {});
  assert.equal(w.rings(1080, 1920).length, 0);
  hit(w);
  assert.equal(w.rings(1080, 1920).length, 1);
  age(w, .1, { enabled: false });
  assert.equal(w.rings(1080, 1920).length, 0);
});

test('ripples travel from the center to all corners while still visible, then expire', () => {
  const w = new LongRangeWaves();
  hit(w);
  const r0 = w.rings(1080, 1920)[0].radius;
  age(w, .8);
  assert.ok(w.rings(1080, 1920)[0].radius > r0 * 5);
  age(w, 1.8 * .82 - .8);
  for (const [width, height] of [[1080,1920], [1920,1080], [1080,1080]]) {
    const r = w.rings(width, height)[0];
    assert.ok(Math.abs(r.radius - Math.hypot(width / 2, height / 2)) < .0001);
    assert.ok(r.alpha > .25);
  }
  age(w, .4);
  assert.equal(w.rings(1080, 1920).length, 0);
});

test('off-center origin scales with dimensions and reaches the farthest corner', () => {
  const w = new LongRangeWaves();
  hit(w, opts, .2, .7);
  age(w, 1.8 * .82);
  const r = w.rings(1920, 1080)[0];
  assert.equal(r.x, 384);
  assert.equal(r.y, 756);
  assert.ok(Math.abs(r.radius - Math.hypot(1536,756)) < .0001);
});

test('held beat flag emits once; subsequent beats overlap with bounded memory', () => {
  const w = new LongRangeWaves();
  for (let i=0; i<30; i++) w.step(1/60, true, 1, .5, .5, opts);
  assert.equal(w.rings(1080, 1920).length, 1);
  for (let i=0; i<30; i++) { age(w, .001); hit(w); }
  assert.equal(w.rings(1080, 1920).length, 12);
});

test('fixed timestep produces reproducible rings and preserves frame-rate independent travel', () => {
  const a = new LongRangeWaves(), b = new LongRangeWaves();
  hit(a);hit(b);
  for (let i=0;i<30;i++) age(a, 1/30);
  for (let i=0;i<60;i++) age(b, 1/60);
  const ra = a.rings(1080, 1920)[0], rb = b.rings(1080, 1920)[0];
  assert.ok(Math.abs(ra.radius - rb.radius) < .0001);
  assert.ok(Math.abs(ra.alpha - rb.alpha) < .0001);
});

test('reach, duration and intensity controls change propagation without invalid geometry', () => {
  const a = new LongRangeWaves(), b = new LongRangeWaves();
  const short = { enabled: true, reach:.5, duration:3, intensity:.1 };
  hit(a);hit(b, short);
  age(a, .65);age(b, .65, short);
  const ra = a.rings(1080, 1920)[0], rb = b.rings(1080, 1920)[0];
  assert.ok(ra.radius > rb.radius && ra.alpha > rb.alpha);
  const broken = new LongRangeWaves();
  hit(broken, {enabled:true, reach:NaN, duration:Infinity, intensity:NaN});
  assert.ok(Object.values(broken.rings(1080,1920)[0]).every(Number.isFinite));
});
