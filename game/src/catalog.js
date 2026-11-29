export const MATERIALS = [
  { id: 'timber', name: 'Pine beam', cost: 8, mass: 1, stiffness: 0.18, limit: 150, friction: 0.72, restitution: 0.08, color: '#b98753', grain: '#e1bd81', damping: 0.985 },
  { id: 'steel', name: 'Rivet steel', cost: 18, mass: 1.8, stiffness: 0.34, limit: 310, friction: 0.54, restitution: 0.12, color: '#84969a', grain: '#c4ceca', damping: 0.992 },
  { id: 'cable', name: 'Braided cable', cost: 5, mass: 0.45, stiffness: 0.31, limit: 220, friction: 0.35, restitution: 0.03, color: '#d6ae5b', grain: '#f0d994', damping: 0.98, tensionOnly: true },
  { id: 'spring', name: 'Coil spring', cost: 13, mass: 0.8, stiffness: 0.075, limit: 118, friction: 0.44, restitution: 0.35, color: '#79b6a8', grain: '#b3e1c4', damping: 0.972, elastic: true },
  { id: 'wheel', name: 'Drive wheel', cost: 22, mass: 2.8, stiffness: 0.27, limit: 360, friction: 0.91, restitution: 0.18, color: '#424d4d', grain: '#a7b49f', wheel: true, damping: 0.99 },
  { id: 'thruster', name: 'Pulse jet', cost: 30, mass: 2.2, stiffness: 0.3, limit: 260, friction: 0.28, restitution: 0.09, color: '#c66a48', grain: '#f6bc72', thruster: true, damping: 0.99 },
];

export const CONTRACTS = [
  { id: 'span', title: 'The mill gap', goal: 'Get the loaded cart to the far bank. Test the span, then brace the deck if it fails.', budget: 170, maxParts: 18, targetX: 910, payload: 14, kind: 'bridge', score: 'span' },
  { id: 'rover', title: 'Cinder slope', goal: 'Drive the crawler 180 m without losing its load. A / D to drive.', budget: 230, maxParts: 22, targetX: 180, payload: 8, kind: 'rover', score: 'distance' },
  { id: 'lift', title: 'Windlass duty', goal: 'Hold Space to reel in a cable anchored above the iron crate. Lift it 90 m.', budget: 180, maxParts: 20, targetX: 90, payload: 12, kind: 'lift', score: 'lift' },
  { id: 'launch', title: 'Orchard shot', goal: 'Hold Space to launch the test weight past the 180 m mark in flight.', budget: 210, maxParts: 20, targetX: 180, payload: 9, kind: 'launch', score: 'flight' },
  { id: 'shelter', title: 'Ashfall shelter', goal: 'Shield the suspended cargo through five rock strikes in 12 seconds.', budget: 190, maxParts: 20, targetX: 700, payload: 10, kind: 'shelter', score: 'survival' },
  { id: 'hop', title: 'Ridge survey', goal: 'Drive and pulse over the ridge marker, then land with cargo past 100 m.', budget: 230, maxParts: 18, targetX: 100, payload: 6, kind: 'hop', score: 'distance' },
  { id: 'crane', title: 'Dockside crane', goal: 'Hold Space to hoist the heavy cargo 120 m with an anchored cable.', budget: 240, maxParts: 24, targetX: 120, payload: 18, kind: 'lift', score: 'lift' },
  { id: 'heavy-span', title: 'Overweight delivery', goal: 'Deliver a 22-unit freight load. Choose lighter rigging or trade credits for structural reserve.', budget: 115, maxParts: 9, targetX: 910, payload: 22, kind: 'bridge', score: 'span' },
  { id: 'salvage', title: 'Dry dock salvage', goal: 'Rig the sunken pump to the dock head. Hold Space to reel, S to lower. Release both and steady the pump in the green berth for one second.', budget: 100, maxParts: 4, targetX: 1, payload: 15, kind: 'salvage', score: 'hold', berth: { x: 660, y: 378, radius: 32 } },
  { id: 'storm-shelter', title: 'Quarry storm', goal: 'Protect the cargo through seven fast strikes across a wider roof.', budget: 125, maxParts: 10, targetX: 700, payload: 12, kind: 'shelter', score: 'survival', rockOffsets: [0, -75, 74, -24, 28, -54, 55], strikeInterval: 1.4 },
];

export function materialById(id) {
  return MATERIALS.find((part) => part.id === id) ?? MATERIALS[0];
}

export function contractByIndex(index) {
  return CONTRACTS[(index + CONTRACTS.length) % CONTRACTS.length];
}
