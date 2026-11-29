export const shelterOffsets = (contract) => contract.rockOffsets ?? [0, -42, 40, -16, 24];
export const strikeInterval = (contract) => contract.strikeInterval ?? 2;

export function contractProgress(contract, nodes, joints, run, elapsed) {
  const cargo = nodes.find((node) => node.payload);
  if (!cargo || !run) return { complete: false, progress: 0, target: contract.kind === 'shelter' ? shelterOffsets(contract).length : contract.targetX };
  const travel = cargo.x - run.x;
  const lift = run.y - cargo.y;
  const attached = joints.some((joint) => !joint.broken && (nodes[joint.a] === cargo || nodes[joint.b] === cargo));
  let progress = travel;
  let target = contract.targetX;
  let eligible = true;
  if (contract.kind === 'bridge') progress = cargo.x;
  if (contract.kind === 'rover') eligible = attached;
  if (contract.kind === 'lift') {
    progress = lift;
    eligible = attached && elapsed >= 2;
  }
  if (contract.kind === 'salvage') {
    progress = run.steady ?? 0;
    eligible = attached;
  }
  if (contract.kind === 'launch') eligible = cargo.y < 520 && run.airborne;
  if (contract.kind === 'hop') eligible = run.clearedRidge && run.landed && attached;
  if (contract.kind === 'shelter') {
    progress = run.rockCount - (run.activeRocks ?? 0);
    target = shelterOffsets(contract).length;
    eligible = attached;
  }
  return { progress, target, complete: contract.id !== 'yard' && Boolean(eligible) && progress >= target };
}

export function evaluateContract(contract, world) {
  const stats = world.stats;
  const inBudget = stats.cost <= contract.budget;
  const withinParts = world.joints.length <= contract.maxParts;
  const complete = stats.result === 'passed';
  const stars = complete ? 1 + Number(inBudget) + Number(withinParts) : 0;
  return { ...world.progress, complete, inBudget, withinParts, stars, cost: stats.cost, peakLoad: stats.peakLoad };
}

export function transitionResult(contract, world) {
  return { state: world.stats.result, evaluation: evaluateContract(contract, world) };
}
