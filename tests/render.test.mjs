import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderer } from '../game/src/render.js';
import { createWorld } from '../game/src/physics.js';
import { buildStarter } from '../game/src/presets.js';
import { CONTRACTS } from '../game/src/catalog.js';

test('a complete workshop frame paints both crawler wheels', (t) => {
  globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {} };
  t.after(() => { delete globalThis.window; });
  let wheels = 0;
  const context = new Proxy({
    arc(x, y, radius) { if (radius === 13) wheels++; },
    createLinearGradient() { return { addColorStop() {} }; },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const renderer = createRenderer({ getContext: () => context });
  const contract = CONTRACTS.find((entry) => entry.id === 'rover');
  const world = createWorld(contract);
  buildStarter(world, contract);
  renderer.draw(world, { mode: 'build' });
  assert.equal(wheels, 2);
});
