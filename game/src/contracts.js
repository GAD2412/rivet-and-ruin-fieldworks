export function evaluateContract(contract, world) {
  const stats = world.stats;
  const payload = world.nodes.find((node) => node.payload);
  const maxX = world.nodes.reduce((max, node) => Math.max(max, node.x), 0);
  const minY = world.nodes.reduce((min, node) => Math.min(min, node.y), 590);
  let complete = false;
  if (contract.score === 'span') complete = stats.elapsed >= 8 && world.joints.filter((joint) => !joint.broken).length >= 5 && Boolean(payload && payload.y < 575);
  if (contract.score === 'distance') complete = stats.distance >= contract.targetX;
  if (contract.score === 'lift') complete = stats.elapsed >= 8 && world.joints.filter((joint) => !joint.broken).length >= 5 && Boolean(payload && payload.y < 575);
  if (contract.score === 'flight') complete = stats.distance >= contract.targetX && Boolean(payload && payload.y < 562);
  if (contract.score === 'survival') complete = stats.elapsed >= 12 && world.joints.filter((joint) => !joint.broken).length >= 5 && Boolean(payload && payload.y < 575);
  const inBudget = stats.cost <= contract.budget;
  const withinParts = world.joints.length <= contract.maxParts;
  const stars = complete ? 1 + Number(inBudget) + Number(withinParts) : 0;
  return { complete, inBudget, withinParts, stars, cost: stats.cost, peakLoad: stats.peakLoad };
}

export function transitionResult(contract, world) {
  const evaluation = evaluateContract(contract, world);
  if (world.stats.result === 'passed' || evaluation.complete) return { state: 'passed', evaluation };
  if (world.stats.result === 'failed') return { state: 'failed', evaluation };
  return { state: world.stats.result, evaluation };
}
