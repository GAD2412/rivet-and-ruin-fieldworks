import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, GROUND_Y } from '../game/src/physics.js';
import { CONTRACTS } from '../game/src/catalog.js';
import { evaluateContract, transitionResult } from '../game/src/contracts.js';

function fixture(contract = CONTRACTS[0]) {
  const world = createWorld(contract);
  const left = world.nodeAt(330, 500, { fixed: true });
  const middle = world.nodeAt(440, 500);
  const right = world.nodeAt(550, 500, { fixed: true });
  world.connect(left, middle, 'timber');
  world.connect(middle, right, 'steel');
  world.connect(left, right, 'steel');
  const payload = world.addPayload(440, 460, contract.payload);
  world.connect(middle, payload, 'cable');
  world.connect(right, payload, 'cable');
  return world;
}

test('fixed substeps remain finite under a dense, heavy structure', () => {
  const world = createWorld(CONTRACTS[0]);
  const anchors = [];
  for (let i = 0; i < 30; i += 1) {
    anchors.push(world.nodeAt(280 + i * 18, 535, { fixed: true }));
  }
  for (let i = 0; i < 120; i += 1) {
    const x = 300 + (i % 20) * 18;
    const y = 250 + Math.floor(i / 20) * 26;
    const node = world.nodeAt(x, y, { mass: 4 + (i % 8) * 3 });
    const anchor = anchors[i % anchors.length];
    world.connect(anchor, node, i % 2 ? 'steel' : 'timber');
    if (i > 0) world.connect(i, i + 30, i % 3 ? 'cable' : 'spring');
  }
  world.start();
  for (let step = 0; step < 2400 && world.stats.result === 'simulating'; step += 1) {
    world.step(1 / 120, { drive: step % 120 < 60 ? 1 : -1 });
    for (const node of world.nodes) {
      assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
      assert.ok(node.y < 901 && node.y > -501);
    }
  }
  assert.ok(world.nodes.every((node) => node.y <= GROUND_Y + 1));
});

test('identical construction and controls produce identical simulation states', () => {
  const first = fixture(CONTRACTS[0]);
  const second = fixture(CONTRACTS[0]);
  first.start();
  second.start();
  for (let step = 0; step < 600; step += 1) {
    const controls = { drive: step % 90 < 45 ? 1 : -1, boost: step % 160 < 20 };
    first.step(1 / 120, controls);
    second.step(1 / 120, controls);
  }
  assert.deepEqual(first.nodes, second.nodes);
  assert.deepEqual(first.joints, second.joints);
  assert.deepEqual(first.particles, second.particles);
});

test('weak timber joints break under a heavy impulse and report overload', () => {
  const world = createWorld(CONTRACTS[0]);
  const anchor = world.nodeAt(360, 500, { fixed: true });
  const cargo = world.nodeAt(480, 480, { mass: 900 });
  const joint = world.connect(anchor, cargo, 'timber', { rest: 10 });
  world.start();
  for (let step = 0; step < 120; step += 1) world.step(1 / 120);
  assert.equal(joint.broken, true);
  assert.ok(world.stats.peakLoad >= 1);
});

test('contract ratings reflect budget and part caps', () => {
  const world = fixture(CONTRACTS[0]);
  const contract = { ...CONTRACTS[0], budget: 1, maxParts: 2 };
  const report = evaluateContract(contract, world);
  assert.equal(report.inBudget, false);
  assert.equal(report.withinParts, false);
  assert.equal(report.stars, 0);
});

test('contract result changes from simulating to failed when cargo hits ground', () => {
  const contract = { ...CONTRACTS[0], score: 'survival' };
  const world = createWorld(contract);
  const cargoIndex = world.addPayload(400, 200, 3);
  const cargo = world.nodes[cargoIndex];
  world.start();
  assert.equal(transitionResult(contract, world).state, 'simulating');
  for (let step = 0; step < 800 && world.stats.result === 'simulating'; step += 1) world.step(1 / 120);
  assert.equal(cargo.y + cargo.radius <= GROUND_Y, true);
  assert.equal(transitionResult(contract, world).state, 'failed');
});

test('matching conditions award contract pass and up to three efficiency stars', () => {
  const world = fixture(CONTRACTS[0]);
  world.start();
  for (let step = 0; step < 1200 && world.stats.result === 'simulating'; step += 1) world.step(1 / 120);
  const state = transitionResult(CONTRACTS[0], world);
  assert.equal(state.state, 'passed');
  assert.equal(state.evaluation.complete, true);
  assert.ok(state.evaluation.stars >= 1 && state.evaluation.stars <= 3);
});
