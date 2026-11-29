import { materialById } from './catalog.js';

export const STEP = 1 / 120;
export const GRAVITY = 520;
export const GROUND_Y = 590;
export const GRID = 34;
export const ORIGIN = { x: 330, y: 465 };
const MAX_STRESS = 4;

export function createWorld(contract) {
  const nodes = [];
  const joints = [];
  const particles = [];
  let peakLoad = 0;
  let elapsed = 0;
  let distance = 0;
  let score = 0;
  let result = 'building';
  let charge = 0;
  let wind = 0;
  let runStartX = ORIGIN.x;
  let gravityScale = 1;
  let windScale = 1;
  let buildPositions = null;
  const initialSeed = [...contract.id].reduce((seed, character) => (Math.imul(seed ^ character.charCodeAt(0), 16777619) >>> 0), 2166136261) || 1;
  let randomState = initialSeed;

  function random() {
    randomState ^= randomState << 13;
    randomState ^= randomState >>> 17;
    randomState ^= randomState << 5;
    return (randomState >>> 0) / 4294967296;
  }

  function nodeAt(x, y, extra = {}) {
    const node = {
      x, y, px: x, py: y, mass: extra.mass ?? 1, baseMass: extra.mass ?? 1, addedMass: 0, fixed: Boolean(extra.fixed),
      payload: Boolean(extra.payload), tag: extra.tag ?? '', color: extra.color ?? '#d9bb7b',
      radius: extra.radius ?? 5, heat: 0, ground: Boolean(extra.ground),
    };
    nodes.push(node);
    return nodes.length - 1;
  }

  function connect(a, b, materialId, extra = {}) {
    if (a === b || a < 0 || b < 0) return null;
    const part = materialById(materialId);
    const first = nodes[a];
    const second = nodes[b];
    const rest = extra.rest ?? Math.hypot(second.x - first.x, second.y - first.y);
    const joint = {
      a, b, material: materialId, rest, baseRest: rest, stiffness: part.stiffness,
      mass: part.mass * rest / GRID,
      limit: part.limit, tensionOnly: part.tensionOnly ?? false, elastic: part.elastic ?? false,
      friction: part.friction, restitution: part.restitution,
      wheel: part.wheel ?? false, thruster: part.thruster ?? false, cost: part.cost,
      load: 0, broken: false, angle: Math.atan2(second.y - first.y, second.x - first.x),
    };
    if (!first.fixed) {
      first.addedMass += joint.mass / 2;
      first.mass += joint.mass / 2;
    }
    if (!second.fixed) {
      second.addedMass += joint.mass / 2;
      second.mass += joint.mass / 2;
    }
    joints.push(joint);
    return joint;
  }

  function snap() {
    return {
      nodes: nodes.map((node) => ({ ...node })),
      joints: joints.map((joint) => ({ ...joint })),
      particles: particles.map((particle) => ({ ...particle })),
      peakLoad, elapsed, distance, score, result, charge, wind,
      runStartX,
      gravityScale, windScale,
      randomState,
      buildPositions: buildPositions?.map((node) => ({ ...node })) ?? null,
    };
  }

  function restore(snapshot) {
    nodes.splice(0, nodes.length, ...snapshot.nodes.map((node) => ({ ...node })));
    joints.splice(0, joints.length, ...snapshot.joints.map((joint) => ({ ...joint })));
    particles.splice(0, particles.length, ...snapshot.particles.map((particle) => ({ ...particle })));
    ({ peakLoad, elapsed, distance, score, result, charge, wind } = snapshot);
    runStartX = snapshot.runStartX ?? ORIGIN.x;
    gravityScale = snapshot.gravityScale ?? 1;
    windScale = snapshot.windScale ?? 1;
    randomState = snapshot.randomState ?? initialSeed;
    buildPositions = snapshot.buildPositions?.map((node) => ({ ...node })) ?? null;
  }

  function clear() {
    nodes.length = 0;
    joints.length = 0;
    particles.length = 0;
    peakLoad = 0;
    elapsed = 0;
    distance = 0;
    score = 0;
    result = 'building';
    charge = 0;
    wind = 0;
    runStartX = ORIGIN.x;
    gravityScale = 1;
    windScale = 1;
    randomState = initialSeed;
    buildPositions = null;
  }

  function addParticle(x, y, color, count = 4, speed = 80) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const velocity = 18 + random() * speed;
      particles.push({
        x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
        life: 0.28 + Math.random() * 0.42, maxLife: 0.7, color, size: 1.5 + Math.random() * 2.5,
      });
    }
  }

  function distanceTo(a, b) {
    return Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
  }

  function totalCost() {
    return joints.reduce((sum, joint) => sum + joint.cost, 0);
  }

  function positionStep(dt, controls) {
    const forces = nodes.map(() => ({ x: 0, y: 0 }));
    for (const joint of joints) {
      if (joint.broken) continue;
      if (joint.wheel && controls.drive) {
        forces[joint.a].x += controls.drive * 1600;
        forces[joint.b].x += controls.drive * 1600;
      }
      if (joint.thruster && controls.boost) {
        forces[joint.a].x += Math.cos(joint.angle) * 460;
        forces[joint.a].y += Math.sin(joint.angle) * 460;
      }
    }
    for (const node of nodes) {
      if (node.fixed) continue;
      const vx = (node.x - node.px) * 0.992;
      const vy = (node.y - node.py) * 0.992;
      const index = nodes.indexOf(node);
      node.px = node.x;
      node.py = node.y;
      node.x += vx + (wind + forces[index].x) / node.mass * dt * dt;
      node.y += vy + (GRAVITY * gravityScale + forces[index].y) / node.mass * dt * dt;
    }

    for (let iteration = 0; iteration < 6; iteration += 1) {
      for (const joint of joints) {
        if (joint.broken) continue;
        const a = nodes[joint.a];
        const b = nodes[joint.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const length = Math.max(0.001, Math.hypot(dx, dy));
        const extension = length - joint.rest;
        const effectiveExtension = joint.tensionOnly ? Math.max(0, extension) : extension;
        const rawLoad = Math.abs(effectiveExtension) * joint.stiffness * 70;
        joint.load = Math.max(0, rawLoad / joint.limit);
        peakLoad = Math.max(peakLoad, joint.load);
        joint.angle = Math.atan2(dy, dx);
        if (joint.load >= 1) {
          joint.broken = true;
          addParticle((a.x + b.x) / 2, (a.y + b.y) / 2, '#f08052', 10, 125);
          continue;
        }
        const correction = (effectiveExtension / length) * joint.stiffness;
        const invA = a.fixed ? 0 : 1 / a.mass;
        const invB = b.fixed ? 0 : 1 / b.mass;
        const totalInv = invA + invB;
        if (!totalInv) continue;
        const shareA = invA / totalInv;
        const shareB = invB / totalInv;
        a.x += dx * correction * shareA;
        a.y += dy * correction * shareA;
        b.x -= dx * correction * shareB;
        b.y -= dy * correction * shareB;
      }

      for (const node of nodes) {
        if (node.fixed) continue;
        const radius = node.radius;
        if (node.y + radius > GROUND_Y && !node.payload) {
          const index = nodes.indexOf(node);
          const adjacent = joints.filter((joint) => !joint.broken && (joint.a === index || joint.b === index));
          const restitution = adjacent.length ? Math.max(...adjacent.map((joint) => joint.restitution)) : 0.04;
          const friction = adjacent.length ? Math.max(...adjacent.map((joint) => joint.friction)) : 0.5;
          const impact = node.y - node.py;
          node.y = GROUND_Y - radius;
          node.py = node.y + impact * restitution;
          node.px = node.x - (node.x - node.px) * (1 - friction * 0.12);
          node.ground = true;
        } else node.ground = false;
        if (node.payload && node.y + radius > GROUND_Y) {
          node.y = GROUND_Y - radius;
          node.py = node.y;
          result = 'failed';
          addParticle(node.x, node.y, '#e1a15e', 8, 70);
        }
        node.x = Math.min(1500, Math.max(-30, Number.isFinite(node.x) ? node.x : ORIGIN.x));
        node.y = Math.min(900, Math.max(-500, Number.isFinite(node.y) ? node.y : ORIGIN.y));
      }
    }
  }

  function evaluate() {
    if (result !== 'simulating') return;
    const payload = nodes.find((node) => node.payload);
    const maxX = nodes.reduce((max, node) => Math.max(max, node.x), 0);
    const minY = nodes.reduce((min, node) => Math.min(min, node.y), GROUND_Y);
    distance = Math.max(distance, Math.max(0, maxX - runStartX));
    const intact = joints.filter((joint) => !joint.broken).length;
    const safeLoad = peakLoad < MAX_STRESS;
    if (contract.score === 'span' && elapsed >= 8 && intact >= 5 && payload && payload.y < GROUND_Y - 15 && safeLoad) result = 'passed';
    else if (contract.score === 'distance' && elapsed >= 2 && distance >= contract.targetX) result = 'passed';
    else if (contract.score === 'lift' && elapsed >= 8 && intact >= 5 && payload && payload.y < GROUND_Y - 15 && safeLoad) result = 'passed';
    else if (contract.score === 'flight' && elapsed >= 4 && distance >= contract.targetX && payload && payload.y < GROUND_Y - 28) result = 'passed';
    else if (contract.score === 'survival' && elapsed >= 12 && intact >= 5 && payload && payload.y < GROUND_Y - 15) result = 'passed';
    if (contract.id !== 'yard' && elapsed >= 24 && result === 'simulating') result = 'failed';
    score = Math.floor(distance / 10) + Math.max(0, Math.floor((GROUND_Y - minY) / 12));
  }

  function step(dt, controls = {}) {
    if (result !== 'simulating') {
      updateParticles(dt);
      return result;
    }
    elapsed += dt;
    charge = controls.boost ? Math.min(1, charge + dt) : Math.max(0, charge - dt * 0.65);
    wind = controls.wind ?? Math.sin(elapsed * 0.72) * 22 * windScale;
    positionStep(dt, controls);
    updateParticles(dt);
    evaluate();
    return result;
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 90 * dt;
    }
  }

  function start() {
    result = 'simulating';
    elapsed = 0;
    peakLoad = 0;
    distance = 0;
    for (const joint of joints) {
      joint.load = 0;
      if (!joint.broken) joint.rest = joint.baseRest;
    }
    buildPositions = nodes.map((node) => ({ ...node }));
    runStartX = nodes.reduce((max, node) => Math.max(max, node.x), ORIGIN.x);
  }

  function addPayload(x, y, mass = 9) {
    return nodeAt(x, y, { mass, payload: true, radius: 12, color: '#d8d1bd', tag: 'cargo' });
  }

  return {
    nodes, joints, particles, nodeAt, connect, clear, snap, restore, step, start,
    removeJoint(joint) {
      const index = joints.indexOf(joint);
      if (index < 0) return false;
      for (const nodeIndex of [joint.a, joint.b]) {
        const node = nodes[nodeIndex];
        if (node.fixed) continue;
        node.addedMass = Math.max(0, node.addedMass - joint.mass / 2);
        node.mass = node.baseMass + node.addedMass;
      }
      joints.splice(index, 1);
      return true;
    },
    removeNode(index) {
      const node = nodes[index];
      if (!node || node.fixed) return false;
      for (let jointIndex = joints.length - 1; jointIndex >= 0; jointIndex -= 1) {
        const joint = joints[jointIndex];
        if (joint.a === index || joint.b === index) this.removeJoint(joint);
      }
      nodes.splice(index, 1);
      for (const joint of joints) {
        if (joint.a > index) joint.a -= 1;
        if (joint.b > index) joint.b -= 1;
      }
      return true;
    },
    restoreBuild() {
      if (!buildPositions || buildPositions.length !== nodes.length) return;
      for (let i = 0; i < nodes.length; i += 1) {
        const saved = buildPositions[i];
        nodes[i].x = saved.x;
        nodes[i].y = saved.y;
        nodes[i].px = saved.x;
        nodes[i].py = saved.y;
      }
      result = 'building';
      elapsed = 0;
      distance = 0;
      peakLoad = 0;
      particles.length = 0;
    },
    get stats() { return { peakLoad, elapsed, distance, score, result, charge, wind, cost: totalCost() }; },
    get brokenJoints() { return joints.filter((joint) => joint.broken); },
    get contract() { return contract; },
    addPayload,
    setEnvironment(gravity, windForce) {
      gravityScale = Math.max(0.35, Math.min(1.8, gravity));
      windScale = Math.max(0, Math.min(3, windForce));
    },
    getNodeAt(x, y, radius = 13) {
      let closest = -1;
      let best = radius;
      for (let i = 0; i < nodes.length; i += 1) {
        const dist = Math.hypot(nodes[i].x - x, nodes[i].y - y);
        if (dist < best) { best = dist; closest = i; }
      }
      return closest;
    },
    getJointAt(x, y, radius = 16) {
      let selected = null;
      let best = radius;
      for (const joint of joints) {
        const a = nodes[joint.a];
        const b = nodes[joint.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const length2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length2));
        const dist = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
        if (dist < best) { best = dist; selected = joint; }
      }
      return selected;
    },
    nearestNodeTo(x, y, radius = 21) {
      return this.getNodeAt(x, y, radius);
    },
  };
}
