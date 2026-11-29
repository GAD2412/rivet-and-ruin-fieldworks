import { GROUND_Y, GRID, ORIGIN, RIDGE_OFFSET, RIDGE_HALF_WIDTH, RIDGE_HEIGHT } from './physics.js';
import { materialById } from './catalog.js';

const COLORS = {
  skyTop: '#172225',
  skyBottom: '#39403a',
  hill: '#3a443d',
  ground: '#252d2a',
  grid: 'rgba(217, 191, 131, .09)',
  text: '#e8e4d8',
};

function stressColor(load) {
  if (load > 0.82) return '#f05d48';
  if (load > 0.55) return '#e6b458';
  return '#8fc39b';
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  let width = 1280;
  let height = 720;
  let ratio = 1;
  let cameraX = 0;
  let zoom = 1;
  let offsetX = 0;
  let offsetY = 0;
  let stressVisible = true;
  let selectedNode = -1;
  let pointer = null;
  let aim = null;
  let mode = 'build';
  let lastBanner = '';

  function resize() {
    ratio = window.devicePixelRatio || 1;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }

  function paintBackdrop(world) {
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, COLORS.skyTop);
    sky.addColorStop(0.74, COLORS.skyBottom);
    sky.addColorStop(1, '#262d28');
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    context.fillStyle = COLORS.hill;
    context.beginPath();
    context.moveTo(0, GROUND_Y - 70);
    context.lineTo(width * 0.21, GROUND_Y - 136);
    context.lineTo(width * 0.42, GROUND_Y - 48);
    context.lineTo(width * 0.67, GROUND_Y - 119);
    context.lineTo(width, GROUND_Y - 58);
    context.lineTo(width, height);
    context.lineTo(0, height);
    context.fill();
    context.fillStyle = COLORS.ground;
    context.fillRect(0, GROUND_Y, width, height - GROUND_Y);
    context.strokeStyle = COLORS.grid;
    context.lineWidth = 1;
    const firstX = Math.floor(cameraX / GRID) * GRID;
    for (let x = firstX; x < cameraX + width; x += GRID) {
      context.beginPath();
      context.moveTo(x - cameraX, GROUND_Y);
      context.lineTo(x - cameraX, height);
      context.stroke();
    }
    for (let y = GROUND_Y + 1; y < height; y += GRID) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
    context.strokeStyle = 'rgba(238, 222, 179, .38)';
    context.beginPath();
    context.moveTo(0, GROUND_Y);
    context.lineTo(width, GROUND_Y);
    context.stroke();

    const cargo = world.nodes.find((node) => node.payload);
    const start = world.runOrigin?.x ?? cargo?.x ?? ORIGIN.x;
    const kind = world.contract.kind;
    const target = kind === 'bridge' ? world.contract.targetX : start + world.contract.targetX;
    const markerX = ['bridge', 'rover', 'launch', 'hop'].includes(kind) && world.contract.id !== 'yard'
      ? (target - cameraX) * zoom + offsetX : -1;
    if (markerX > 0 && markerX < width) {
      context.setLineDash([5, 6]);
      context.strokeStyle = 'rgba(229, 184, 102, .55)';
      context.beginPath();
      context.moveTo(markerX, GROUND_Y - 120);
      context.lineTo(markerX, GROUND_Y);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = '#e5b866';
      context.font = '10px ui-monospace, monospace';
      context.fillText('DELIVERY MARK', markerX + 8, GROUND_Y - 128);
    }
  }

  function drawJoint(joint, nodes, selected) {
    const a = nodes[joint.a];
    const b = nodes[joint.b];
    const part = materialById(joint.material);
    const ax = a.x - cameraX;
    const bx = b.x - cameraX;
    const ay = a.y;
    const by = b.y;
    if (Math.max(ax, bx) * zoom + offsetX < -50 || Math.min(ax, bx) * zoom + offsetX > width + 50) return;
    const color = joint.broken ? '#d95343' : stressVisible && joint.load > 0.55 ? stressColor(joint.load) : part.color;
    context.lineWidth = selected ? 7 : joint.material === 'steel' ? 6 : joint.material === 'timber' ? 7 : 3;
    context.lineCap = 'round';
    context.strokeStyle = joint.broken ? 'rgba(217, 83, 67, .78)' : color;
    context.beginPath();
    if (joint.material === 'cable') {
      const mx = (ax + bx) / 2 + Math.sin(joint.angle) * 5;
      const my = (ay + by) / 2 - Math.cos(joint.angle) * 5;
      context.moveTo(ax, ay);
      context.quadraticCurveTo(mx, my, bx, by);
    } else if (joint.material === 'spring') {
      const dx = bx - ax;
      const dy = by - ay;
      const length = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / length;
      const ny = dx / length;
      context.moveTo(ax, ay);
      for (let i = 1; i < 10; i += 1) {
        const t = i / 10;
        const wiggle = (i % 2 ? 1 : -1) * 4;
        context.lineTo(ax + dx * t + nx * wiggle, ay + dy * t + ny * wiggle);
      }
      context.lineTo(bx, by);
    } else {
      context.moveTo(ax, ay);
      context.lineTo(bx, by);
    }
    context.stroke();
    if (!joint.broken && joint.material === 'timber') {
      const dx = bx - ax;
      const dy = by - ay;
      const length = Math.max(1, Math.hypot(dx, dy));
      context.strokeStyle = part.grain;
      context.globalAlpha = 0.62;
      context.lineWidth = 1;
      for (const t of [0.35, 0.64]) {
        const x = ax + dx * t;
        const y = ay + dy * t;
        context.beginPath();
        context.moveTo(x - dy / length * 2, y + dx / length * 2);
        context.lineTo(x + dy / length * 2, y - dx / length * 2);
        context.stroke();
      }
      context.globalAlpha = 1;
    }
    if (!joint.broken && joint.material === 'steel') {
      const dx = bx - ax;
      const dy = by - ay;
      for (const t of [0.23, 0.77]) {
        context.fillStyle = '#d7d2c0';
        context.beginPath();
        context.arc(ax + dx * t, ay + dy * t, 1.6, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (joint.broken) {
      context.strokeStyle = 'rgba(240, 93, 72, .62)';
      context.lineWidth = 1;
      context.beginPath();
      context.arc((ax + bx) / 2, (ay + by) / 2, 13 + Math.sin(performance.now() * 0.012) * 3, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawNodes(nodes) {
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      const x = node.x - cameraX;
      if (x * zoom + offsetX < -32 || x * zoom + offsetX > width + 32) continue;
      if (node.payload) {
        context.save();
        context.translate(x, node.y);
        context.rotate(Math.sin(node.x * 0.01) * 0.06);
        context.fillStyle = '#8b8679';
        context.strokeStyle = '#e3d8bd';
        context.lineWidth = 1.5;
        context.beginPath();
        context.moveTo(-node.radius, -8);
        context.lineTo(-7, -node.radius);
        context.lineTo(node.radius, -node.radius + 3);
        context.lineTo(node.radius + 3, 6);
        context.lineTo(5, node.radius);
        context.lineTo(-node.radius + 2, 7);
        context.closePath();
        context.fill();
        context.stroke();
        context.restore();
      } else if (node.tag === 'hazard') {
        context.fillStyle = node.color;
        context.beginPath();
        context.arc(x, node.y, node.radius, 0, Math.PI * 2);
        context.fill();
      } else if (node.tag === 'drive' || node.color === '#4b5350') {
        context.fillStyle = '#232b2a';
        context.strokeStyle = '#cfbe93';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(x, node.y, 13, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.strokeStyle = '#78877c';
        context.lineWidth = 1;
        context.beginPath();
        context.arc(x, node.y, 6, 0, Math.PI * 2);
        context.stroke();
      } else {
        context.fillStyle = node.fixed ? '#d4c19b' : '#f0d7a1';
        context.strokeStyle = node.fixed ? '#59645c' : '#3a4039';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(x, node.y, node.fixed ? 5 : 4, 0, Math.PI * 2);
        context.fill();
        context.stroke();
      }
      if (i === selectedNode && mode === 'build') {
        context.strokeStyle = '#f2cc78';
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(x, node.y, 12, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawForces(world) {
    for (const joint of world.joints) {
      if (joint.broken || joint.load < 0.48) continue;
      const a = world.nodes[joint.a];
      const b = world.nodes[joint.b];
      const x = (a.x + b.x) / 2 - cameraX;
      const y = (a.y + b.y) / 2;
      if (x * zoom + offsetX < 0 || x * zoom + offsetX > width) continue;
      const length = 13 + Math.min(20, joint.load * 13);
      context.strokeStyle = stressColor(joint.load);
      context.fillStyle = stressColor(joint.load);
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(x - length / 2, y);
      context.lineTo(x + length / 2, y);
      context.stroke();
      context.beginPath();
      context.moveTo(x + length / 2, y);
      context.lineTo(x + length / 2 - 5, y - 4);
      context.lineTo(x + length / 2 - 5, y + 4);
      context.closePath();
      context.fill();
    }
  }

  function drawEffects(world, controls) {
    for (const particle of world.particles) {
      const alpha = Math.max(0, Math.min(1, particle.life / particle.maxLife));
      context.globalAlpha = alpha;
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(particle.x - cameraX, particle.y, particle.size * alpha, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    if (controls.boost) {
      const drive = world.joints.filter((joint) => joint.thruster && !joint.broken);
      for (const motor of drive) {
        const nozzle = world.nodes[motor.b];
        context.save();
        context.translate(nozzle.x - cameraX, nozzle.y);
        context.rotate(motor.angle + Math.PI);
        const x = 0;
        const y = 0;
        const glow = context.createRadialGradient(x, y, 1, x, y, 34);
        glow.addColorStop(0, 'rgba(255, 213, 122, .8)');
        glow.addColorStop(1, 'rgba(236, 99, 50, 0)');
        context.fillStyle = glow;
        context.fillRect(x - 40, y - 40, 80, 80);
        context.fillStyle = '#ffd17c';
        context.beginPath();
        context.moveTo(x - 3, y - 7);
        context.lineTo(x - 27, y);
        context.lineTo(x - 3, y + 7);
        context.closePath();
        context.fill();
        context.restore();
      }
    }
  }

  function follow(world, mode) {
    if (!world.nodes.length) return;
    const cargo = world.nodes.find((node) => node.payload);
    const xs = world.nodes.map((node) => node.x);
    if (mode === 'build' && world.contract.kind === 'bridge') xs.push(world.contract.targetX);
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    const sceneWidth = Math.max(240, width - 510);
    const nextZoom = Math.min(mode === 'build' ? 1.15 : 2.1, sceneWidth / Math.max(300, max - min + 55), height / 475);
    const center = mode === 'build' && world.contract.kind === 'bridge' ? 620 : (max + min) / 2;
    if (mode !== 'build' || !cameraX) {
      zoom = nextZoom;
      cameraX = center;
      if (mode !== 'build' && cargo && world.contract.kind !== 'bridge') cameraX = (center * 2 + cargo.x) / 3;
    }
    offsetX = width * 0.47;
    offsetY = Math.min(GROUND_Y, height - 95) - GROUND_Y * zoom;
  }

  function drawTerrain(world) {
    const floor = GROUND_Y;
    if (world.contract.kind === 'bridge') {
      for (const edge of [330, 910]) {
        const x = edge - cameraX;
        const left = edge < 620 ? x - 102 : x;
        const y = 496;
        context.fillStyle = '#343934';
        context.fillRect(left, y, 102, floor - y);
        context.strokeStyle = '#6e7464';
        context.lineWidth = 3;
        context.strokeRect(left, y, 102, floor - y);
        context.lineWidth = 1;
        for (let layer = 1; layer < 4; layer += 1) {
          const seam = y + layer * 23;
          context.beginPath();
          context.moveTo(left, seam);
          context.lineTo(left + 102, seam);
          context.stroke();
        }
      }
    }
    if (world.contract.kind === 'hop') {
      const cargo = world.nodes.find((node) => node.payload);
      if (!cargo) return;
      const x = (world.runOrigin?.x ?? cargo.x) + RIDGE_OFFSET - cameraX;
      context.fillStyle = '#787258';
      context.beginPath();
      context.moveTo(x - RIDGE_HALF_WIDTH, floor);
      context.lineTo(x, floor - RIDGE_HEIGHT);
      context.lineTo(x + RIDGE_HALF_WIDTH, floor);
      context.fill();
    }
  }

  function draw(world, state = {}) {
    follow(world, state.mode);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintBackdrop(world);
    context.setTransform(ratio * zoom, 0, 0, ratio * zoom, ratio * offsetX, ratio * offsetY);
    drawTerrain(world);
    const nodes = world.nodes;
    for (const joint of world.joints) drawJoint(joint, nodes, joint === state.selectedJoint);
    drawNodes(nodes);
    if (stressVisible) drawForces(world);
    for (const rock of world.rocks) {
      context.fillStyle = '#a69071';
      context.beginPath();
      context.arc(rock.x - cameraX, rock.y, rock.radius, 0, Math.PI * 2);
      context.fill();
    }
    drawEffects(world, state.controls ?? {});
    if (aim && pointer && mode === 'build') {
      context.setLineDash([4, 4]);
      context.strokeStyle = '#e5b866';
      context.beginPath();
      context.moveTo(aim.x - cameraX, aim.y);
      context.lineTo(pointer.x - cameraX, pointer.y);
      context.stroke();
      context.setLineDash([]);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const markerX = (ORIGIN.x - cameraX) * zoom + offsetX;
    context.fillStyle = '#e4d3a9';
    context.font = '9px ui-monospace, monospace';
    context.fillText('WORKSHOP / GRID 1 m', Math.max(12, markerX - 80), height - 79);
  }

  function setView(next) {
    if ('mode' in next && next.mode === 'build') cameraX = 0;
    if ('selectedNode' in next) selectedNode = next.selectedNode;
    if ('pointer' in next) pointer = next.pointer;
    if ('aim' in next) aim = next.aim;
    if ('mode' in next) mode = next.mode;
    if ('stressVisible' in next) stressVisible = next.stressVisible;
  }

  window.addEventListener('resize', resize);
  resize();
  return { draw, setView, toWorld: (x, y) => ({ x: (x - offsetX) / zoom + cameraX, y: (y - offsetY) / zoom }), get cameraX() { return cameraX; }, set cameraX(value) { cameraX = Math.max(0, value); } };
}
