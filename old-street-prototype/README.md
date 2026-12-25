# Game.io

A life simulation game for the browser: move into a small street, work, save, make friends, date, raise a family, keep a pet, and grow old.

This is the **solo prototype**. You play alone and the neighbours are run by the computer. Accounts and other real players are not in it yet.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer. In the VS Code terminal:

```
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173) in Chrome.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the game and reloads it as you edit |
| `npm test` | Checks the rules: ageing, money, dating, word filter |
| `npm run build` | Makes the finished game as one file, `dist/index.html` |

## How to play

- Click the ground to walk, a person to talk to them, a building to go there. Drag to turn the camera, scroll to zoom.
- Each day has 10 energy. Sleep moves to the next day. (In the live game, one real day will be one game day.)
- Three shared activities make a friend and open the chat. Dating needs seven different days together, partners fourteen, and living together twenty-one plus a shared deposit.
- The gear button has test tools: skip a month or a year to watch people age, add coins, refill energy. It also has the save code. The game saves in your browser only.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/sim` | The rules, with no graphics. Every number to tune is in `config.ts` |
| `src/world` | The 3D street, people, pets and camera. Everything is drawn by code, with no downloaded models |
| `src/ui` | Setup screens, the office mini-game and the styling |
| `src/app.ts` | Joins the three |
| `test` | Checks for the rules |

Skin tones follow the [Monk Skin Tone Scale](https://skintone.google) by Dr Ellis Monk (CC BY 4.0). 3D drawing uses [three.js](https://threejs.org) (MIT).
