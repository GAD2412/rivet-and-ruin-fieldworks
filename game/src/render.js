import { GROUND_Y, GRID, ORIGIN, RIDGE_OFFSET, RIDGE_HALF_WIDTH, RIDGE_HEIGHT } from './physics.js';
import { materialById } from './catalog.js';

const COLORS = {
  skyTop: '#203b4a',
  skyBottom: '#728682',
  hill: '#405b5d',
  ground: '#273e41',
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
    if (world.contract.kind === 'bridge') {
      const light = context.createRadialGradient(width * .58, 215, 12, width * .58, 215, 330);
      light.addColorStop(0, '#a7784860');
      light.addColorStop(1, '#79533700');
      context.fillStyle = light;
      context.fillRect(0, 0, width, height);
      context.fillStyle = '#c9935866';
      context.beginPath();
      context.arc(width * .58, 238, 49, 0, Math.PI * 2);
      context.fill();
    }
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
    if (world.contract.kind === 'bridge') {
      context.fillStyle = '#222a29';
      for (const [fraction, towerHeight] of [[.2, 145], [.27, 100], [.69, 112], [.77, 166]]) {
        const x = width * fraction;
        context.fillRect(x, 495 - towerHeight, 13, towerHeight);
        context.fillRect(x - 24, 458, 90, 48);
        context.fillStyle = '#846744';
        for (let pane = 0; pane < 4; pane += 1) context.fillRect(x - 15 + 19 * pane, 472, 9, 7);
        context.fillStyle = '#222a29';
      }
    }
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
      context.font = 'bold 12px ui-monospace, monospace';
      context.fillText(kind === 'bridge' ? 'DELIVERY' : 'DELIVERY MARK', markerX - 44, GROUND_Y - 130);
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
    if (joint.broken) {
      context.lineWidth = 8;
      context.lineCap = 'butt';
      context.strokeStyle = '#ff7851';
      const dx = bx - ax;
      const dy = by - ay;
      context.beginPath();
      context.moveTo(ax, ay);
      context.lineTo(ax + dx * .41, ay + dy * .41 + 9);
      context.moveTo(bx - dx * .41, by - dy * .41 + 14);
      context.lineTo(bx, by);
      context.stroke();
      return;
    }
    const color = stressVisible && joint.load > 0.55 ? stressColor(joint.load) : part.color;
    context.lineWidth = selected ? 7 : joint.material === 'steel' ? 7 : joint.material === 'timber' ? 9 : 3;
    context.lineCap = 'round';
    context.strokeStyle = color;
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
      context.save();
      context.translate(ax, ay);
      context.rotate(joint.angle);
      const span = Math.hypot(bx - ax, by - ay);
      context.strokeStyle = '#41565c';
      context.lineWidth = 1.4;
      context.beginPath();
      for (let start = 4; start + 12 < span; start += 15) {
        context.moveTo(start, 2.4);
        context.lineTo(start + 6, -2.4);
        context.lineTo(start + 12, 2.4);
      }
      context.stroke();
      context.restore();
      const dx = bx - ax;
      const dy = by - ay;
      for (const t of [0.23, 0.77]) {
        context.fillStyle = '#d7d2c0';
        context.beginPath();
        context.arc(ax + dx * t, ay + dy * t, 1.6, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawCart(x, y) {
    context.save();
    context.translate(x, y);
    // A low mill railway wagon carrying three strapped sawlogs.
    context.fillStyle = '#324349';
    context.fillRect(-29, -6, 58, 10);
    for (const [lx, ly] of [[-21, -15], [-16, -28], [-8, -15]]) {
      context.fillStyle = '#885636';
      context.fillRect(lx, ly - 6, 35, 12);
      context.strokeStyle = '#c3894e';
      context.strokeRect(lx, ly - 6, 35, 12);
      context.fillStyle = '#efbd77';
      context.beginPath();
      context.ellipse(lx + 35, ly, 4, 6, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#43555b';
    context.fillRect(-7, -34, 4, 27);
    context.fillStyle = '#f2af53';
    context.fillRect(-29, -8, 58, 5);
    for (const wheel of [-20, 20]) {
      context.fillStyle = '#283338';
      context.strokeStyle = '#e0d5ba';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(wheel, 6, 6, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.fillStyle = '#cb9257';
      context.fillRect(wheel - 2, 4, 4, 4);
    }
    context.restore();
  }

  function drawNodes(nodes, kind, wheelEnds) {
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      const x = node.x - cameraX;
      if (x * zoom + offsetX < -32 || x * zoom + offsetX > width + 32) continue;
      if (node.payload && kind === 'bridge') {
        drawCart(x, node.y);
      } else if (node.payload && kind === 'salvage') {
        context.save();
        context.translate(x, node.y);
        context.fillStyle = '#cc8755';
        context.strokeStyle = '#ffe0a0';
        context.lineWidth = 2;
        context.fillRect(-18, -11, 36, 22);
        context.strokeRect(-18, -11, 36, 22);
        context.fillStyle = '#3a4544';
        context.beginPath();
        context.arc(1, 0, 8, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.fillRect(-22, 10, 44, 4);
        context.restore();
      } else if (node.payload) {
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
      } else if (wheelEnds.has(i) || node.tag === 'wheel') {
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
    if (world.contract.kind === 'bridge') {
      cameraX = 620;
      zoom = Math.min(1.24, Math.max(.55, (width - 450) / 670), height / 475);
      offsetX = width * .47;
      offsetY = Math.min(GROUND_Y, height - 95) - GROUND_Y * zoom;
      return;
    }
    const cargo = world.nodes.find((node) => node.payload);
    const xs = world.nodes.map((node) => node.x);
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    const sceneWidth = Math.max(240, width - 510);
    const zoomLimit = mode === 'build' ? 1.15 : world.contract.kind === 'shelter' ? 1.38 : 2.1;
    const nextZoom = Math.min(zoomLimit, sceneWidth / Math.max(300, max - min + 55), height / 475);
    const center = (max + min) / 2;
    if (mode !== 'build' || !cameraX) {
      zoom = nextZoom;
      cameraX = center;
      if (mode !== 'build' && cargo) cameraX = (center * 2 + cargo.x) / 3;
    }
    offsetX = width * 0.47;
    offsetY = Math.min(GROUND_Y, height - 95) - GROUND_Y * zoom;
  }

  function drawTerrain(world) {
    const floor = GROUND_Y;
    if (world.contract.kind === 'bridge') {
      const water = context.createLinearGradient(0, floor - 23, 0, floor + 46);
      water.addColorStop(0, '#3a5551');
      water.addColorStop(1, '#15282c');
      context.fillStyle = water;
      context.fillRect(225 - cameraX, floor - 6, 790, 38);
      context.fillStyle = '#708b79';
      for (let ripple = 0; ripple < 15; ripple += 1) {
        context.fillRect(337 + ripple * 39 - cameraX, floor + 2 + (ripple % 3) * 6, 17, 1);
      }
      // Exposed riverbank layers run behind the masonry abutments.
      for (const bank of [{ edge: 285, side: -1 }, { edge: 953, side: 1 }]) {
        const x = bank.edge - cameraX;
        for (const [depth, color] of [[0, '#817755'], [7, '#8e6348'], [28, '#72523f'], [52, '#574539'], [77, '#413c34']]) {
          context.fillStyle = color;
          context.beginPath();
          context.moveTo(x + bank.side * depth * .22, 496 + depth);
          context.bezierCurveTo(x + bank.side * 90, 482 + depth, x + bank.side * 150, 508 + depth, x + bank.side * 410, 487 + depth);
          context.lineTo(x + bank.side * 410, floor + 42);
          context.lineTo(x + bank.side * 30, floor + 42);
          context.fill();
        }
      }
      for (const edge of [330, 910]) {
        const x = edge - cameraX;
        const left = edge < 620 ? x - 102 : x;
        const y = 496;
        context.fillStyle = '#48463b';
        context.fillRect(left, y, 102, floor - y);
        context.strokeStyle = '#6e7464';
        context.lineWidth = 3;
        context.strokeRect(left, y, 102, floor - y);
        context.fillStyle = '#b58d51';
        context.fillRect(left, y - 3, 102, 4);
        context.fillStyle = '#d6c18d';
        context.font = 'bold 9px ui-monospace, monospace';
        context.fillText(edge === 330 ? 'LOADING BAY' : 'FAR BANK', left + 17, y + 22);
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
    if (world.contract.kind === 'salvage') {
      const berth = world.contract.berth;
      const x = berth.x - cameraX;
      context.fillStyle = '#38757365';
      context.fillRect(385 - cameraX, 490, 370, floor - 490);
      context.fillStyle = '#76ac9b';
      for (let i = 0; i < 14; i++) context.fillRect(390 + i * 26 - cameraX, 491 + (i % 3) * 3, 17, 2);
      context.fillStyle = '#7bcba024';
      context.strokeStyle = '#98d4a9';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x, berth.y, berth.radius, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.font = 'bold 13px ui-monospace, monospace';
      context.fillStyle = '#d9e9c9';
      if (world.stats.result === 'passed') {
        context.fillStyle = '#a1f4bd';
        context.fillRect(x + 35, berth.y - 28, 150, 35);
        context.fillStyle = '#12382d';
        context.font = 'bold 22px system-ui, sans-serif';
        context.fillText('✓ SECURED', x + 42, berth.y - 3);
        context.font = 'bold 13px ui-monospace, monospace';
        context.fillStyle = '#e5ffe8';
      } else {
        context.fillText('PUMP BERTH', x + 43, berth.y - 5);
      }
      context.fillText(Math.min(1, world.runOrigin?.steady ?? 0).toFixed(1) + ' / 1.0 s', x + 43, berth.y + 13);
    }
    if (world.contract.kind === 'shelter') {
      context.fillStyle = '#4e493d';
      context.fillRect(425 - cameraX, 470, 37, floor - 470);
      context.fillRect(760 - cameraX, 470, 37, floor - 470);
      context.fillStyle = '#d4a762';
      context.fillRect(425 - cameraX, 467, 37, 4);
      context.fillRect(760 - cameraX, 467, 37, 4);
      context.strokeStyle = '#e2a56860';
      context.setLineDash([3, 6]);
      for (const offset of world.contract.rockOffsets ?? [0]) {
        context.beginPath();
        context.moveTo(610 + offset - cameraX, 248);
        context.lineTo(610 + offset - cameraX, 339);
        context.stroke();
      }
      context.setLineDash([]);
      context.fillStyle = '#f4c389';
      context.font = 'bold 12px ui-monospace, monospace';
      context.fillText('ROCKFALL ZONE', 556 - cameraX, 235);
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

  function drawBridgeGuide(world, phase) {
    if (world.contract.kind !== 'bridge') return;
    const fracture = world.runOrigin?.firstBreak;
    if (fracture) {
      const x = fracture.x - cameraX;
      const y = fracture.y;
      context.lineWidth = 2;
      context.strokeStyle = '#ff9c64';
      context.beginPath();
      context.arc(x, y, 21, 0, Math.PI * 2);
      context.moveTo(x + 12, y - 18);
      context.lineTo(x + 38, y - 43);
      context.stroke();
      context.fillStyle = '#ffd2a1';
      context.font = 'bold 12px ui-monospace, monospace';
      context.fillText('FIRST FRACTURE', x - 43, y - 51);
      return;
    }
    if (phase !== 'build') return;
    const crown = world.nodes.findIndex((node) => node.tag === 'brace');
    const deck = world.nodes.findIndex((node) => node.tag === 'deck');
    if (crown < 0 || deck < 0 || world.joints.some(({ a, b }) =>
      (a === crown && b === deck) || (b === crown && a === deck))) return;
    const a = world.nodes[crown];
    const b = world.nodes[deck];
    context.strokeStyle = '#e8b96e';
    context.lineWidth = 1.5;
    context.setLineDash([3, 6]);
    context.beginPath();
    context.moveTo(a.x - cameraX, a.y);
    context.lineTo(b.x - cameraX, b.y);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = '#f0c983';
    context.font = 'bold 11px ui-monospace, monospace';
    context.fillText('DECK TIE', a.x - cameraX + 11, (a.y + b.y) / 2);
  }

  function draw(world, state = {}) {
    follow(world, state.mode);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintBackdrop(world);
    context.setTransform(ratio * zoom, 0, 0, ratio * zoom, ratio * offsetX, ratio * offsetY);
    drawTerrain(world);
    const nodes = world.nodes;
    for (const joint of world.joints) drawJoint(joint, nodes, joint === state.selectedJoint);
    const wheelEnds = new Set(world.joints.filter((joint) => joint.wheel && !joint.broken).map((joint) => joint.b));
    drawNodes(nodes, world.contract.kind, wheelEnds);
    if (stressVisible) drawForces(world);
    for (const rock of world.rocks) {
      const x = rock.x - cameraX;
      context.strokeStyle = '#ffb978a0';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x - 5, rock.y - 36);
      context.lineTo(x - 5, rock.y - 10);
      context.moveTo(x + 7, rock.y - 26);
      context.lineTo(x + 7, rock.y - 9);
      context.stroke();
      context.fillStyle = '#b49a76';
      context.beginPath();
      for (let side = 0; side < 7; side += 1) {
        const angle = side * Math.PI * 2 / 7;
        const size = rock.radius * (side % 2 ? .83 : 1);
        context.lineTo(x + Math.cos(angle) * size, rock.y + Math.sin(angle) * size);
      }
      context.closePath();
      context.fill();
      context.stroke();
    }
    drawEffects(world, state.controls ?? {});
    const lastImpact = world.runOrigin?.lastImpact;
    if (lastImpact && world.stats.elapsed - lastImpact.time < .45) {
      const x = lastImpact.x - cameraX;
      const y = lastImpact.y;
      // Debris separates along the contact face as the rock breaks.
      const age = world.stats.elapsed - lastImpact.time;
      context.save();
      context.translate(x, y);
      context.fillStyle = '#d5ae7f';
      context.strokeStyle = '#ffe1aa';
      for (const direction of [-1, 1]) {
        const dx = direction * (2 + age * 55);
        const dy = age * (age * 110 - 38);
        context.beginPath();
        context.moveTo(dx, dy - 14);
        context.lineTo(dx + direction * 14, dy - 6);
        context.lineTo(dx + direction * 11, dy + 8);
        context.lineTo(dx - direction * 2, dy + 7);
        context.closePath();
        context.fill();
        context.stroke();
      }
      context.restore();
      context.strokeStyle = '#ffc982';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, 22 + 32 * (world.stats.elapsed - lastImpact.time), 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#ffe1af';
      context.font = 'bold 12px ui-monospace, monospace';
      context.fillText('STRIKE DEFLECTED', x + 22, y - 25);
    }
    if (state.previousFracture && !world.runOrigin?.firstBreak) {
      const x = state.previousFracture.x - cameraX;
      const y = state.previousFracture.y;
      context.strokeStyle = '#ffbc87';
      context.setLineDash([5, 4]);
      context.strokeRect(x - 13, y - 13, 26, 26);
      context.setLineDash([]);
      context.fillStyle = '#ffe2bc';
      context.font = 'bold 12px ui-monospace, monospace';
      context.fillText('PREVIOUS BREAK', x - 45, y + 32);
    }
    drawBridgeGuide(world, state.mode);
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
