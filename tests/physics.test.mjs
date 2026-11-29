import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStarter } from '../game/src/presets.js';
import { createWorld, GROUND_Y, STEP } from '../game/src/physics.js';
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

function runContract(world, controls = {}) {
  world.start();
  for (let step = 0; step < 2900 && world.stats.result === 'simulating'; step += 1) {
    world.step(STEP, typeof controls === 'function' ? controls(step) : controls);
  }
  return transitionResult(world.contract, world);
}

for (const contract of CONTRACTS) {
  test(`${contract.id}: blueprint clears and earns three stars`, () => {
    const world = createWorld(contract);
    buildStarter(world, contract);
    const result = runContract(world, (step) => ({
      drive: 1,
      boost: contract.kind === 'salvage' ? world.joints.at(-1).rest > 100 : contract.kind !== 'rover' || step === 25,
    }));
    assert.equal(result.state, 'passed');
    assert.equal(result.evaluation.stars, 3);
  });
  test(`${contract.id}: an invalid run cannot clear the contract`, () => {
    const world = createWorld(contract);
    buildStarter(world, contract);
    if (contract.kind === 'bridge') {
      for (const joint of [...world.joints]) world.removeJoint(joint);
      world.connect(0, 2, 'timber');
      world.connect(2, 1, 'timber');
    } else if (contract.kind === 'shelter') {
      world.removeJoint(world.joints[0]);
      world.removeJoint(world.joints[0]);
      world.removeJoint(world.joints[0]);
    }
    const result = runContract(world);
    assert.equal(result.state, 'failed');
    assert.equal(result.evaluation.stars, 0);
  });
}

test('edit and retry restores the complete pre-test blueprint after a snap', () => {
  const world = createWorld(CONTRACTS[0]);
  const anchor = world.nodeAt(360, 500, { fixed: true });
  const cargo = world.nodeAt(480, 480, { mass: 900 });
  world.connect(anchor, cargo, 'timber', { rest: 10 });
  const blueprint = world.snap();
  world.start();
  world.step(STEP);
  assert.equal(world.brokenJoints.length, 1);
  world.restoreBuild();
  assert.deepEqual(world.snap(), blueprint);
});

test('Mill Gap fractures under the moving cart, then clears with one steel tie', () => {
  const contract = CONTRACTS[0];
  const world = createWorld(contract);
  buildStarter(world, contract, { unbraced: true });
  const original = world.snap();

  assert.equal(runContract(world).state, 'failed');
  const fracture = world.runOrigin.firstBreak;
  assert.ok(fracture);
  assert.ok(fracture.load >= 1);
  assert.ok(fracture.cartX > world.runOrigin.x + 150 && fracture.cartX < contract.targetX);
  assert.ok(world.runOrigin.deckLost);

  world.restoreBuild();
  assert.deepEqual(world.snap(), original);
  const crown = world.nodes.findIndex((node) => node.tag === 'brace');
  const deck = world.nodes.findIndex((node) => node.tag === 'deck');
  world.connect(crown, deck, 'steel');

  assert.equal(runContract(world).evaluation.stars, 3);
  assert.equal(world.runOrigin.firstBreak, undefined);
  assert.equal(world.nodes.find((node) => node.payload).x, contract.targetX);
});

test('cable saves credits at Mill Gap, while the heavier load requires more reserve', () => {
  const build = (contract, material) => {
    const world = createWorld(contract);
    buildStarter(world, contract, { unbraced: true });
    world.connect(3, 2, material);
    return runContract(world);
  };
  const mill = CONTRACTS.find(({ id }) => id === 'span');
  const steel = build(mill, 'steel');
  const cable = build(mill, 'cable');
  assert.equal(cable.state, 'passed');
  assert.ok(cable.evaluation.cost < steel.evaluation.cost);
  assert.ok(cable.evaluation.peakLoad > steel.evaluation.peakLoad);
  const freight = CONTRACTS.find(({ id }) => id === 'heavy-span');
  assert.equal(build(freight, 'cable').state, 'failed');
  assert.equal(build(freight, 'steel').state, 'passed');
});

test('a wheel placed on an ordinary node makes ground contact at wheel radius', () => {
  const world = createWorld({ ...CONTRACTS[0], id: 'yard', kind: 'yard' });
  const axle = world.nodeAt(430, GROUND_Y - 40);
  const wheel = world.nodeAt(430, GROUND_Y - 10);
  world.connect(axle, wheel, 'wheel');
  world.start();
  world.step(STEP);
  assert.equal(world.nodes[wheel].ground, true);
  assert.ok(world.nodes[wheel].y <= GROUND_Y - 16);
});

test('Quarry Storm shows seven required strikes before running', () => {
  const contract = CONTRACTS.find(({ id }) => id === 'storm-shelter');
  const world = createWorld(contract);
  buildStarter(world, contract);
  assert.deepEqual(world.progress, { complete: false, progress: 0, target: 7 });
});
