export function buildStarter(world, contract, { unbraced = false } = {}) {
  world.clear();
  const { nodeAt, connect, addPayload } = world;
  if (contract.kind === 'bridge') {
    const left = nodeAt(330, 496, { fixed: true, tag: 'anchor' });
    const right = nodeAt(910, 496, { fixed: true, tag: 'anchor' });
    const middle = nodeAt(620, 496, { tag: 'deck' });
    const brace = nodeAt(620, 390, { tag: 'brace' });
    connect(left, middle, 'timber');
    connect(middle, right, 'timber');
    connect(left, brace, 'steel');
    connect(brace, right, 'steel');
    if (!unbraced) connect(brace, middle, 'steel');
    addPayload(350, 484, contract.payload);
    return;
  }
  if (contract.kind === 'salvage') {
    const heel = nodeAt(770, 550, { fixed: true, tag: 'anchor' });
    const head = nodeAt(contract.berth.x, 278, { fixed: true, tag: 'anchor' });
    connect(heel, head, 'steel');
    const cargo = addPayload(488, 510, contract.payload);
    if (!unbraced) connect(head, cargo, 'cable');
    return;
  }
  if (contract.kind === 'lift') {
    const left = nodeAt(448, 550, { fixed: true, tag: 'anchor' });
    const right = nodeAt(730, 550, { fixed: true, tag: 'anchor' });
    const winch = nodeAt(589, 295, { fixed: true, tag: 'anchor' });
    connect(left, winch, 'steel');
    connect(right, winch, 'steel');
    connect(winch, addPayload(589, 518, contract.payload), 'cable');
    return;
  }
  if (contract.kind === 'launch') {
    const cargo = addPayload(453, 510, contract.payload);
    const nozzle = nodeAt(397, 566, { mass: 3 });
    connect(cargo, nozzle, 'thruster');
    return;
  }
  if (contract.kind === 'shelter') {
    const left = nodeAt(462, 470, { fixed: true, tag: 'anchor' });
    const right = nodeAt(760, 470, { fixed: true, tag: 'anchor' });
    const roof = nodeAt(610, 379);
    connect(left, roof, 'steel');
    connect(roof, right, 'steel');
    connect(left, right, 'steel');
    connect(roof, addPayload(610, 455, contract.payload), 'cable');
    return;
  }

  if (['rover', 'hop', 'yard'].includes(contract.kind)) {
    const base1 = nodeAt(380, 520, { tag: 'drive' });
    const base2 = nodeAt(492, 520, { tag: 'drive' });
    const deck1 = nodeAt(408, 462);
    const deck2 = nodeAt(465, 462);
    const nose = nodeAt(530, 447);
    connect(base1, base2, 'steel');
    connect(base1, deck1, 'steel');
    connect(base2, deck2, 'steel');
    connect(deck1, deck2, 'timber');
    connect(deck1, nose, 'timber');
    connect(deck2, nose, 'timber');
    connect(base1, deck2, 'steel');
    connect(base2, deck1, 'steel');
    connect(base1, nodeAt(380, 575, { radius: 16, color: '#4b5350', tag: 'wheel' }), 'wheel');
    connect(base2, nodeAt(492, 575, { radius: 16, color: '#4b5350', tag: 'wheel' }), 'wheel');
    connect(nose, nodeAt(491, contract.kind === 'hop' ? 506 : 454, { color: '#c66a48' }), 'thruster');
    const cargo = addPayload(438, 477, contract.payload);
    connect(deck1, cargo, 'timber');
    connect(deck2, cargo, 'timber');
    return;
  }

}
