![Tiny Tarmac: Garbage Collection, a red truck with a leaning tower of recycling and a teddy bear on top](public/assets/img/og-image.jpg)

# Tiny Tarmac: Garbage Collection

> **It all has to go somewhere.**

[![Play Tiny Tarmac: Garbage Collection](play-the-game.svg)](https://tiny-tarmac-garbage.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac-garbage/)

The truck from [Tiny Tarmac](https://github.com/trovster/tiny-tarmac) is on the bins. It is still dark, the whole street is asleep, and it would like to stay that way.

Follow the arrow: white means something to pick up, yellow means somewhere to take it. Stop in the yellow ring. There are three kinds of job.

- **The round.** Stop outside each home on the list, and the crates at the kerb are thrown on one by one.
- **Sorting.** At the depot, each bay takes its own kind and nothing else: paper is blue, glass is green and tins are yellow.
- **The bear.** Somebody's teddy has gone out by mistake, and the council's bin lorry has it. Stay close behind for a couple of seconds, or sound the horn, and the driver stops and hands it over. Then take it home.

Two things can go wrong.

- **The load.** Every crate makes it taller, and the taller it is the more it sways. A dozen crates will not survive a hard swerve or a knock. It wobbles first, so ease off. If something falls, go back for it.
- **The street.** The sun comes up, and noise hurries it along: the horn, bumps, falling crates and flattened bins. Once everybody is awake the traffic comes out, and each home you have not been to yet has something to say about it.

Whatever you flatten goes on the bill: a cone is £5, a gnome £15, a wheelie bin £25 and a lamppost £250.

There are three stars a shift: finish it, beat the time, and have no complaints, which means nothing dropped and nobody woken before you got to them. There are five shifts, and finishing one opens the next.

| Shift | Jobs |
| --- | --- |
| Early Start | Three homes, then the depot |
| Bottle Run | Five homes with a lot of glass, then the depot |
| Bear Hunt | A bear, four homes, then the depot |
| Bank Holiday | Six homes with a lot of tins, then a bear on top of all that, then the depot |
| Boxing Day | Four homes full of wrapping paper, a bear, the depot, and then all over again, in the snow |

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Pads, bottom left (or a thumbstick, in the pause menu) |
| Drive / brake and reverse | ↑ ↓ or W S | Pedals, bottom right |
| Handbrake | Space | Pedal |
| Horn | H | Tap the screen |
| Lights on or off | L | – |
| Reset to the nearest clear spot | R | Button |
| Pause / mute | P or Escape / M | Buttons |

It plays on iPhones, iPads and desktops, and works offline once it has loaded.

## Development

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the streets, the truck, the load, all three jobs, the dawn, the traffic and the bot
npm run build
node tests/play.mjs  # the bot works every shift and reports its time
```

`?unlock` opens every shift, `?shift=3` starts one, and `?touch=1` shows the touch controls on a desktop.

Three.js, TypeScript and Vite; every model is built in code. The simulation draws nothing, so the tests replay whole shifts:

- `src/world/Map.ts` is the map, one character for each 10 m tile. `Streets.ts` adds the walls, homes, sorting bays and things to run over.
- `src/game/Shift.ts` has the shifts and the rules, including how the load sways and what wakes the street. `Traffic.ts` is everyone else, with the bin lorry, and `Bot.ts` the driver who sets the times to beat and plays behind the title.
- `src/game/Mood.ts` has the light for each shift, before dawn and after.
- `src/world/Scenery.ts` and `Buildings.ts` draw the streets, and `src/models.ts` the truck, the traffic and the recycling.

Which homes come up, and what they put out, comes from each shift's `seed`. After changing a seed or the map, run `node tests/play.mjs` and set the shift's `par` a little above the bot's time.

See `docs/artwork.md` to regenerate the icons, logo and launch images (`npm run artwork`).
