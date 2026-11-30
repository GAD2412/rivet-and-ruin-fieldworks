# Rivet & Ruin: Fieldworks

An original, offline-first engineering sandbox about building field rigs from reclaimed timber, rivet steel, cable, springs, wheels, and pulse jets. Build with the mouse, test under gravity, inspect stressed joints, and revise the frame to clear a sequence of workshop contracts.

![Rivet & Ruin repaired bridge delivering freight after a failed load test](./screenshots/01-cover.jpg)

## Run

Open [`game/index.html`](./game/index.html) in desktop Chrome. The game is static and makes no network requests. Open it directly from disk, with no local server or network access. After editing a module under `game/src/`, run `npm ci`, `npm run build`, and `npm test`. Commit the generated `game/fieldworks.min.js` alongside the source.

## First field test

Start at The Mill Gap and select **Test Load**. After the deck fractures, choose **Edit & Retry**, join the truss crown and deck at the dotted guide, and run the same cart again. A cable tie saves credits on the standard load. Steel leaves more reserve and carries the heavier delivery. **Load Blueprint** opens a completed rig for the selected contract.

**Dry Dock Salvage** starts with a pump below the dock and an empty boom. Connect the pump and the boom head with braided cable in either order. Hold Space to hoist, use S to pay out if you overshoot, and release both controls to settle in the marked berth for one second.

**Overweight Delivery** adds heavier freight. **Quarry Storm** tests the roof against seven fast, widely spaced strikes. At standard gravity and gust, the workshop records your cheapest successful build and lowest peak strain for each contract.

## Controls

- Select a material, click a node, then click another node to connect a member. Click empty grid to place a node.
- `A` / `D` or arrow keys drive a powered rig; press `Space` for a launch or hop pulse and hold it to reel in the winch. `T` toggles quarter-speed simulation.
- Use Build / Test, undo / redo, erase, contract blueprint, and Free Yard controls in the workshop.

## Competition

Built for make.fun's **Make the best physics sandbox game** competition.

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/GAD2412/rivet-and-ruin-fieldworks/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/GAD2412/rivet-and-ruin-fieldworks/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
