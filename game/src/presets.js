export function buildStarter(world, contract) {
  world.clear();
  const { nodeAt, connect, addPayload } = world;
  if (contract.kind === 'rover' || contract.kind === 'hop') {
    const base1 = nodeAt(380, 520, { tag: 'drive' });
    const base2 = nodeAt(492, 520, { tag: 'drive' });
    const deck1 = nodeAt(408, 462);
    const deck2 = nodeAt(465, 462);
    const nose = nodeAt(530, 447);
    connect(base1, base2, 'steel');
    connect(base1, deck1, 'steel');
    connect(base2, deck2, 'steel');
    connect(deck1, deck2, 'timber');
    connect(deck1, nose, 'steel');
    connect(deck2, nose, 'steel');
    connect(base1, deck2, 'cable');
    connect(base2, deck1, 'cable');
    connect(base1, nodeAt(380, 575, { radius: 16, color: '#4b5350', tag: 'wheel' }), 'wheel');
    connect(base2, nodeAt(492, 575, { radius: 16, color: '#4b5350', tag: 'wheel' }), 'wheel');
    connect(nose, nodeAt(570, 447, { color: '#c66a48' }), 'thruster');
    const cargo = addPayload(438, 438, contract.payload);
    connect(deck1, cargo, 'cable');
    return;
  }

  const ground = (x) => nodeAt(x, 560, { fixed: true, color: '#8b8b73', tag: 'anchor' });
  const a = ground(330);
  const b = ground(520);
  const c = ground(710);
  const d = ground(900);
  const top1 = nodeAt(430, 422);
  const top2 = nodeAt(620, 422);
  const top3 = nodeAt(810, 422);

  connect(a, top1, 'steel');
  connect(top1, b, 'timber');
  connect(b, top2, 'steel');
  connect(top2, c, 'timber');
  connect(c, top3, 'steel');
  connect(top3, d, 'timber');
  connect(a, b, 'timber');
  connect(b, c, 'timber');
  connect(c, d, 'timber');
  connect(a, top2, 'cable');
  connect(b, top3, 'cable');
  connect(top1, c, 'cable');
  connect(top2, d, 'cable');
  if (contract.kind === 'lift' || contract.kind === 'launch') {
    const high = nodeAt(560, 340, { fixed: true, color: '#9c977f', tag: 'anchor' });
    const hook = nodeAt(560, 410, { color: '#d6ae5b' });
    connect(high, hook, 'cable');
    const cargo = addPayload(560, 500, contract.payload);
    connect(hook, cargo, 'cable');
  } else {
    const cargo = addPayload(610, 398, contract.payload);
    connect(top2, cargo, 'cable');
  }
}
