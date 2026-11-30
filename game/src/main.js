import { CONTRACTS, MATERIALS, contractByIndex } from './catalog.js';
import { evaluateContract, transitionResult } from './contracts.js';
import { createAudio } from './audio.js';
import { createWorld, GRID, GROUND_Y, ORIGIN, STEP } from './physics.js';
import { buildStarter } from './presets.js';
import { readRecords, recordDelivery } from './records.js';
import { createRenderer } from './render.js';

const canvas = document.querySelector('#world');
const renderer = createRenderer(canvas);
const audio = createAudio();
const ui = Object.fromEntries([
  'parts', 'contract-select', 'contract-title', 'contract-copy', 'parts-value', 'budget-value',
  'peak-value', 'score-value', 'stress-readout', 'toast', 'mode-button', 'run-button',
  'reset-button', 'undo-button', 'redo-button', 'erase-button', 'preset-button',
  'sandbox-button', 'sound-button', 'stress-button', 'result', 'result-title', 'result-copy',
  'retry-button', 'next-button', 'continue-button', 'record-value', 'gravity-range', 'wind-range', 'time-range',
  'gravity-value', 'wind-value', 'time-value',
].map((id) => [id, document.getElementById(id)]));

let contractIndex = 0;
let contract = contractByIndex(contractIndex);
let world = createWorld(contract);
let selectedMaterial = 'timber';
let selectedNode = -1;
let connectingNode = -1;
let eraseMode = false;
let stressVisible = true;
let mode = 'build';
let standardConditions = true;
let failedBridge = null;
const records = readRecords();
let slow = false;
let simulationScale = 1;
let lastFrame = 0;
let accumulator = 0;
let toastTimer;
let snapshotStack = [];
let redoStack = [];
let controls = { drive: 0, boost: false };
const held = new Set();
const params = new URLSearchParams(location.search);
const scene = params.get('scene');
const shot = ['cover', 'shelter', 'flight', 'result', 'salvage'].includes(scene) ? scene : null;
let shotFrameCount = 0;

for (const part of MATERIALS) {
  const button = document.createElement('button');
  button.className = 'part';
  button.dataset.material = part.id;
  button.innerHTML = `<span class="swatch" style="background:${part.color}"></span><span>${part.name}<small>${part.cost} cr · ${part.limit} load</small></span>`;
  button.addEventListener('click', () => {
    selectedMaterial = part.id;
    eraseMode = false;
    selectedNode = -1;
    updateToolSelection();
    toast(`${part.name} selected · ${part.limit} load limit`);
  });
  ui.parts.append(button);
}

for (const item of CONTRACTS) {
  const option = document.createElement('option');
  option.value = item.id;
  option.textContent = item.title;
  ui['contract-select'].append(option);
}

ui['contract-select'].addEventListener('change', () => {
  contractIndex = CONTRACTS.findIndex((entry) => entry.id === ui['contract-select'].value);
  contract = contractByIndex(contractIndex);
  world = createWorld(contract);
  buildStarter(world, contract, { unbraced: true });
  syncEnvironment();
  resetWorkshop();
  updateHud();
  toast(`Field order changed: ${contract.title}`);
});

function updateToolSelection() {
  document.querySelectorAll('.part').forEach((button) => {
    button.classList.toggle('active', button.dataset.material === selectedMaterial && !eraseMode);
  });
  ui['erase-button'].classList.toggle('active', eraseMode);
}

function toast(message) {
  ui.toast.textContent = message;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2400);
}

function saveUndo() {
  snapshotStack.push(world.snap());
  if (snapshotStack.length > 30) snapshotStack.shift();
  redoStack.length = 0;
}

function closeReport() {
  ui.result.classList.remove('show');
}

function resetWorkshop() {
  failedBridge = null;
  mode = 'build';
  controls = { drive: 0, boost: false };
  accumulator = 0;
  lastFrame = performance.now();
  snapshotStack = [];
  redoStack = [];
  closeReport();
  clearSelection();
  ui['mode-button'].textContent = 'BUILD';
  ui['mode-button'].classList.add('active');
  ui['run-button'].textContent = '▶ TEST LOAD';
  renderer.setView({ mode, selectedNode: -1 });
}

function clearSelection() {
  selectedNode = -1;
  connectingNode = -1;
  renderer.setView({ selectedNode, aim: null });
}

function editRun() {
  const fracture = world.runOrigin?.firstBreak;
  world.restoreBuild();
  syncEnvironment();
  if (fracture) {
    selectedMaterial = 'steel';
    eraseMode = false;
    updateToolSelection();
  }
  mode = 'build';
  accumulator = 0;
  controls = { drive: 0, boost: false };
  clearSelection();
  renderer.setView({ mode });
  closeReport();
  ui['mode-button'].textContent = 'BUILD';
  ui['mode-button'].classList.add('active');
  ui['run-button'].textContent = '▶ TEST LOAD';
  if (fracture) toast('Tie crown to deck. Steel keeps more reserve; cable costs less.');
  updateHud();
}

function loadBlueprint() {
  if (mode !== 'build') editRun();
  saveUndo();
  buildStarter(world, contract);
  syncEnvironment();
  clearSelection();
  renderer.setView({ mode });
  closeReport();
  mode = 'build';
  updateHud();
  toast('Starter rig loaded. Reinforce a joint, then test the build.');
  audio.snap();
}

function startSimulation() {
  if (contract.id !== 'yard' && !world.nodes.some((node) => node.payload)) {
    toast('Load a blueprint to restore the contract cargo.');
    return;
  }
  if (!world.joints.length) {
    toast('Add at least one beam before testing the build.');
    return;
  }
  mode = 'sim';
  standardConditions = Number(ui['gravity-range'].value) === 1 && Number(ui['wind-range'].value) === 1;
  accumulator = 0;
  clearSelection();
  world.start();
  closeReport();
  ui['mode-button'].textContent = 'SIMULATE';
  ui['mode-button'].classList.remove('active');
  ui['run-button'].textContent = '■ STOP';
  audio.impact();
  toast('Test rig is live · A / D drive · Space pulse');
}

function stopSimulation() {
  if (mode === 'sim') finishSimulation('stopped');
}

function finishSimulation(state) {
  clearTimeout(toastTimer);
  ui.toast.classList.remove('show');
  mode = 'report';
  controls = { drive: 0, boost: false };
  ui['run-button'].textContent = 'EDIT & RETRY';
  ui['mode-button'].textContent = 'REPORT';
  ui['next-button'].hidden = state !== 'passed';
  const { evaluation } = transitionResult(contract, world);
  const passed = state === 'passed';
  const newRecord = passed && !shot && standardConditions && recordDelivery(records, contract.id, evaluation);
  const fracture = world.runOrigin?.firstBreak;
  ui['result-title'].textContent = passed ? `Contract cleared · ${'★'.repeat(evaluation.stars)}${'☆'.repeat(3 - evaluation.stars)}` : fracture ? 'Deck fractured' : 'Rig needs another pass';
  ui['result-copy'].textContent = passed
    ? `${contract.title} passed. ${evaluation.stars} stars · ${evaluation.cost} / ${contract.budget} credits · peak joint load ${Math.round(evaluation.peakLoad * 100)}%.${newRecord ? ' New workshop record.' : ' Try a cheaper build or reduce peak strain.'}`
    : fracture ? `Member ${fracture.a + 1}–${fracture.b + 1} reached ${Math.round(fracture.load * 100)}% load with the cart ${Math.round(fracture.cartX - world.runOrigin.x)} units into the span. Support the deck from the crown, then run the same load.`
    : `Progress: ${Math.round(evaluation.progress)} / ${evaluation.target}. ${world.brokenJoints.length} member(s) broke. ${criticalMember()} Edit the design and run again.`;
  if (contract.kind === 'bridge' && standardConditions) {
    if (state === 'failed' && fracture) {
      failedBridge = { fracture, distance: world.stats.distance, cost: evaluation.cost, peak: evaluation.peakLoad };
    } else if (passed && failedBridge) {
      const gain = Math.round(world.stats.distance - failedBridge.distance);
      ui['result-title'].textContent = 'Span repaired · Freight delivered';
      ui['result-copy'].textContent = `Travel ${Math.round(failedBridge.distance)} → ${Math.round(world.stats.distance)} m (${gain >= 0 ? '+' : ''}${gain}). Build ${failedBridge.cost} → ${evaluation.cost} cr. Peak strain ${Math.round(failedBridge.peak * 100)}% → ${Math.round(evaluation.peakLoad * 100)}%.`;
    }
  }
  ui.result.classList.toggle('dock-report', contract.kind === 'salvage');
  ui.result.classList.add('show');
  audio[passed ? 'win' : 'impact']();
  updateHud();
}

function criticalMember() {
  const joint = world.joints.reduce((current, member) => !current || member.load > current.load ? member : current, null);
  return joint ? `Highest load: ${joint.material} ${joint.a + 1}–${joint.b + 1} (${Math.round(joint.load * 100)}%).` : '';
}

function updateHud() {
  const stats = world.stats;
  const evaluation = evaluateContract(contract, world);
  ui['contract-title'].textContent = contract.title;
  ui['contract-copy'].textContent = contract.goal;
  const record = records[contract.id];
  ui['record-value'].textContent = record ? `${record.cost} cr · ${record.peak}% load` : '—';
  ui['parts-value'].textContent = `${world.joints.length} / ${contract.maxParts}`;
  ui['budget-value'].textContent = `${stats.cost} / ${contract.budget} cr`;
  ui['peak-value'].textContent = `${Math.round(stats.peakLoad * 100)}%`;
  ui['peak-value'].style.color = stressColorText(stats.peakLoad);
  const origin = contract.kind === 'bridge' ? world.runOrigin?.x ?? world.nodes.find((node) => node.payload)?.x ?? 0 : 0;
  ui['score-value'].textContent = `${Math.max(0, Math.round(evaluation.progress - origin))} / ${evaluation.target - origin}`;
  const broken = world.brokenJoints.length;
  ui['stress-readout'].textContent = broken
    ? `${broken} joint(s) snapped · peak ${Math.round(stats.peakLoad * 100)}% load. Replace the red members with steel or add a triangle.`
    : world.runOrigin?.deckLost
      ? 'Deck lost under the test cart. Reinforce the span before trying again.'
      : stats.peakLoad > 0.55
      ? `Strain rising · ${Math.round(stats.peakLoad * 100)}% of rated load. Reinforce before the next test.`
      : mode === 'sim' ? 'Load within limits. Watch the cargo and the target.'
        : 'Select a material, then click two points to place a member.';
  ui['stress-readout'].style.color = stressColorText(stats.peakLoad);
  ui['run-button'].disabled = mode === 'build' && (!evaluation.withinParts || !evaluation.inBudget);
  ui['undo-button'].disabled = mode !== 'build' || !snapshotStack.length;
  ui['redo-button'].disabled = mode !== 'build' || !redoStack.length;
}

function stressColorText(load) {
  if (load > 0.82) return '#f08052';
  if (load > 0.55) return '#e6b458';
  return '#94c69a';
}

function toWorld(event) {
  const rect = canvas.getBoundingClientRect();
  return renderer.toWorld(event.clientX - rect.left, event.clientY - rect.top);
}

function gridPoint(point) {
  return {
    x: ORIGIN.x + Math.round((point.x - ORIGIN.x) / GRID) * GRID,
    y: Math.min(GROUND_Y - 10, Math.max(150, Math.round((point.y - 150) / GRID) * GRID + 150)),
  };
}

function connectNodes(from, to) {
  if (from < 0 || to < 0 || from === to) return false;
  const exists = world.joints.some((joint) => (joint.a === from && joint.b === to) || (joint.a === to && joint.b === from));
  if (exists || world.joints.length >= contract.maxParts) {
    toast(exists ? 'Those nodes are already connected.' : 'Part limit reached for this contract.');
    return false;
  }
  const material = MATERIALS.find((part) => part.id === selectedMaterial);
  if (world.stats.cost + material.cost > contract.budget) {
    toast('Budget limit reached · swap a member for cable or timber.');
    return false;
  }
  saveUndo();
  world.connect(from, to, selectedMaterial);
  audio.snap();
  updateHud();
  return true;
}

canvas.addEventListener('pointerdown', (event) => {
  if (mode !== 'build') return;
  const point = toWorld(event);
  const nearest = world.getNodeAt(point.x, point.y);
  if (eraseMode) {
    const joint = world.getJointAt(point.x, point.y);
    if (joint) {
      saveUndo();
      world.removeJoint(joint);
      clearSelection();
      toast(`Removed ${joint.material} member.`);
      updateHud();
    } else if (nearest >= 0 && !world.nodes[nearest].fixed && (contract.id === 'yard' || !world.nodes[nearest].payload)) {
      saveUndo();
      world.removeNode(nearest);
      clearSelection();
      toast('Node cleared. Undo can restore the frame.');
      updateHud();
    }
    return;
  }
  if (nearest >= 0) {
    if (connectingNode >= 0) {
      if (connectNodes(connectingNode, nearest)) {
        connectingNode = -1;
        renderer.setView({ aim: null });
      } else connectingNode = nearest;
    } else {
      connectingNode = nearest;
      selectedNode = nearest;
      renderer.setView({ selectedNode, aim: { x: world.nodes[nearest].x, y: world.nodes[nearest].y }, pointer: point });
    }
    canvas.setPointerCapture(event.pointerId);
    return;
  }
  if (connectingNode >= 0) {
    const end = gridPoint(point);
    const material = MATERIALS.find((part) => part.id === selectedMaterial);
    if (world.stats.cost + material.cost > contract.budget || world.joints.length >= contract.maxParts) {
      toast('Part cap or build budget reached.');
      return;
    }
    saveUndo();
    const id = world.nodeAt(end.x, end.y);
    world.connect(connectingNode, id, selectedMaterial);
    connectingNode = -1;
    selectedNode = id;
    renderer.setView({ aim: null, selectedNode });
    audio.snap();
    updateHud();
  } else {
    const end = gridPoint(point);
    saveUndo();
    selectedNode = world.nodeAt(end.x, end.y);
    renderer.setView({ selectedNode });
    toast('Node placed · select another node to span a member.');
    audio.snap();
  }
});

canvas.addEventListener('pointermove', (event) => {
  const point = toWorld(event);
  renderer.setView({ pointer: point, aim: connectingNode >= 0 ? rendererAim() : null });
});

function rendererAim() {
  const node = world.nodes[connectingNode];
  return node ? { x: node.x, y: node.y } : null;
}

canvas.addEventListener('pointerup', () => {
  renderer.setView({ pointer: null });
});

ui['mode-button'].addEventListener('click', () => {
  if (mode === 'sim') stopSimulation();
  else if (mode === 'report') editRun();
  else clearSelection();
});
ui['run-button'].addEventListener('click', () => {
  if (mode === 'sim') stopSimulation();
  else if (mode === 'build') startSimulation();
  else editRun();
});
ui['reset-button'].addEventListener('click', () => {
  if (mode === 'sim') stopSimulation();
  buildStarter(world, contract, { unbraced: true });
  resetWorkshop();
  updateHud();
  toast('Blueprint restored to the workshop.');
});
ui['preset-button'].addEventListener('click', loadBlueprint);
ui['undo-button'].addEventListener('click', () => {
  const previous = snapshotStack.pop();
  if (!previous) return;
  redoStack.push(world.snap());
  world.restore(previous);
  syncEnvironment();
  clearSelection();
  updateHud();
});
ui['redo-button'].addEventListener('click', () => {
  const next = redoStack.pop();
  if (!next) return;
  snapshotStack.push(world.snap());
  world.restore(next);
  syncEnvironment();
  clearSelection();
  updateHud();
});
ui['erase-button'].addEventListener('click', () => {
  eraseMode = !eraseMode;
  connectingNode = -1;
  updateToolSelection();
  toast(eraseMode ? 'Erase tool active · click a member or loose node.' : 'Material tool active.');
});
ui['sandbox-button'].addEventListener('click', () => {
  contract = { ...contractByIndex(0), title: 'Free yard', goal: 'No contract. Build, break, and learn at your own pace.', budget: 9999, maxParts: 99, targetX: 1200, score: 'distance' };
  contract.id = 'yard';
  contract.kind = 'yard';
  contractIndex = 0;
  ui['contract-select'].value = CONTRACTS[0].id;
  world = createWorld(contract);
  buildStarter(world, contract, { unbraced: true });
  syncEnvironment();
  resetWorkshop();
  updateHud();
  toast('Free yard opened · unlimited materials and no contract timer.');
});
ui['sound-button'].addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  ui['sound-button'].textContent = audio.muted ? 'SOUND OFF' : 'SOUND ON';
});
ui['stress-button'].addEventListener('click', () => {
  stressVisible = !stressVisible;
  ui['stress-button'].classList.toggle('active', stressVisible);
  ui['stress-button'].textContent = stressVisible ? 'STRESS ON' : 'STRESS OFF';
  renderer.setView({ stressVisible });
});
ui['retry-button'].addEventListener('click', editRun);
ui['next-button'].addEventListener('click', () => {
  contractIndex = (contractIndex + 1) % CONTRACTS.length;
  contract = contractByIndex(contractIndex);
  ui['contract-select'].value = contract.id;
  world = createWorld(contract);
  buildStarter(world, contract, { unbraced: true });
  syncEnvironment();
  resetWorkshop();
  updateHud();
});
ui['continue-button'].addEventListener('click', () => ui['sandbox-button'].click());

function syncEnvironment() {
  const gravity = Number(ui['gravity-range'].value);
  if (mode === 'sim' && (gravity !== 1 || Number(ui['wind-range'].value) !== 1)) standardConditions = false;
  const wind = Number(ui['wind-range'].value);
  simulationScale = Number(ui['time-range'].value);
  world.setEnvironment(gravity, wind);
  ui['gravity-value'].value = `${gravity.toFixed(2)}×`;
  ui['wind-value'].value = `${wind.toFixed(1)}×`;
  ui['time-value'].value = `${simulationScale.toFixed(2)}×`;
}
for (const range of [ui['gravity-range'], ui['wind-range'], ui['time-range']]) range.addEventListener('input', syncEnvironment);
syncEnvironment();

window.addEventListener('keydown', (event) => {
  held.add(event.code);
  if (event.code === 'KeyT' && !event.repeat) slow = !slow;
  if (event.code === 'KeyR' && !event.repeat) ui['reset-button'].click();
  if (event.code === 'KeyF' && !event.repeat) ui['sandbox-button'].click();
  if (event.code === 'KeyX' && !event.repeat) ui['erase-button'].click();
  if (event.code === 'Escape' && mode === 'sim') stopSimulation();
  if (event.code === 'Space' && mode === 'sim') event.preventDefault();
});
window.addEventListener('keyup', (event) => held.delete(event.code));
window.addEventListener('blur', () => held.clear());

function pollControls() {
  controls = {
    drive: shot === 'flight' ? 1 : (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0) - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0),
    boost: shot === 'flight' || held.has('Space'),
    lower: held.has('KeyS'),
  };
}

function takeScreenshotScene() {
  if (!shot) return;
  if (shot === 'flight') {
    contract = CONTRACTS.find((item) => item.id === 'hop');
    ui['contract-select'].value = contract.id;
    world = createWorld(contract);
    buildStarter(world, contract);
  } else if (shot === 'shelter' || shot === 'salvage') {
    contract = CONTRACTS.find((item) => item.id === (shot === 'salvage' ? 'salvage' : 'storm-shelter'));
    ui['contract-select'].value = contract.id;
    world = createWorld(contract);
    buildStarter(world, contract);
  } else if (shot === 'result') {
    startSimulation();
    for (let i = 0; i < 3000 && world.stats.result === 'simulating'; i++) world.step(STEP);
    finishSimulation(world.stats.result);
    editRun();
    const crown = world.nodes.findIndex(node => node.tag === 'brace');
    const deck = world.nodes.findIndex(node => node.tag === 'deck');
    world.connect(crown, deck, 'steel');
  }
  startSimulation();
  controls = { drive: shot === 'flight' ? 1 : 0, boost: shot === 'flight' };
  let fractureTime = null;
  for (let step = 0; step < (shot === 'flight' ? 87 : 1600) && world.stats.result === 'simulating'; step += 1) {
    if (shot === 'salvage') controls.boost = world.joints.at(-1).rest > 100;
    world.step(STEP, controls);
    if (shot === 'shelter' && world.runOrigin.rockCount === 2 && world.runOrigin.lastImpact && world.stats.elapsed - world.runOrigin.lastImpact.time < STEP / 2) break;
    if (shot === 'cover' && world.runOrigin.firstBreak) {
      fractureTime ??= world.stats.elapsed;
      if (world.stats.elapsed - fractureTime > 0.14) break;
    }
  }
  if (shot === 'result' || shot === 'salvage') finishSimulation(world.stats.result);
  clearTimeout(toastTimer);
  ui.toast.classList.remove('show');
}

buildStarter(world, contract, { unbraced: true });
ui['contract-select'].value = contract.id;
updateToolSelection();
syncEnvironment();
updateHud();
takeScreenshotScene();

function frame(time) {
  requestAnimationFrame(frame);
  const delta = Math.min(0.08, Math.max(0, (time - lastFrame) / 1000));
  lastFrame = time;
  if (!shot && mode === 'sim') {
    pollControls();
    accumulator += delta * (slow ? 0.25 : simulationScale);
    while (mode === 'sim' && accumulator >= STEP) {
      const brokenBefore = world.brokenJoints.length;
      world.step(STEP, controls);
      accumulator -= STEP;
      if (world.brokenJoints.length > brokenBefore && world.stats.result === 'simulating') audio.strain();
      const state = world.stats.result;
      if (state === 'passed' || state === 'failed') finishSimulation(state);
    }
    if (controls.boost && Math.random() < 0.08) audio.boost();
  }
  renderer.draw(world, { controls, mode, previousFracture: failedBridge?.fracture });
  shotFrameCount += 1;
  if (shot && shotFrameCount > 4) window.__shotReady = true;
  updateHud();
}
requestAnimationFrame(frame);
