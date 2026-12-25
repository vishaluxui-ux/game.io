# BlockZero

A 2.5D isometric daily life simulator for the browser. No server and no account: the game saves in your browser.

**Status: Phase 2 of 3.** The isometric room works: walk around, use the furniture, zoom and pan. The panel on the left is temporary, and Phase 3 replaces it with the full HUD.

## How to play

- Click furniture to queue its action. Click the floor to walk there when nothing is queued.
- Drag to move the view. Scroll, pinch or press `+` and `-` to zoom from 50% to 160%.

## Run it in VS Code

You need [Node.js](https://nodejs.org) 22.12 or newer. In the VS Code terminal:

```
npm install
npm run dev
```

Open the address it prints, usually http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the game and reloads it as you edit |
| `npm test` | Checks the rules, the starter room, the daily seed and saving |
| `npm run build` | Type-checks and builds into `dist` |

## Where things are

| Folder | Contents |
| --- | --- |
| `src/data` | Furniture catalog, actions, careers, traits, challenge templates, `starterRoom.json` |
| `src/game` | Types, grid, isometric math, pathfinding, the character's movement, camera, formulas, game loop |
| `src/game/render` | All the drawing: `models.ts` furniture, `person.ts` character, `shell.ts` walls and floor, `city.ts` neighborhood |
| `src/store` | The game state, synced to `localStorage` under `blockzero-save` |
| `src/utils` | `dailySeed.ts` and time formatting |
| `src/components` | React screens |
| `test` | Automated checks |
| `old-street-prototype` | The earlier 3D street game, unchanged. It runs on its own: open that folder, then the same two commands |

## Phases

1. **Core setup** (done): store, daily seed, room and furniture data, character and trait rules
2. **Isometric room** (done): canvas, zoom from 50% to 160%, walking, animated character, clicking furniture
3. **HUD**: glass panels, Create Your Sim, action queue, Build/Buy, daily challenge, notifications
