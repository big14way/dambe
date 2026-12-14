# Dambe

Dambe is a first-person browser boxing game in the Hausa style: you read where the other man draws back his cord-bound fist, put your open hand there to turn the punch aside, and strike back where his guard is not.

Play it: https://opengame.io/g/krfki8yjit

It is an entry in OpenGame Game Jam #1, in the Fighting track.

![A bout against Audu: he draws his cord-bound fist back by his ear for a punch to the head, while your open hand waits low on the left and your own bound fist is on the right](docs/bout.webp)

## How it plays

Dambe is the boxing of the Hausa butchers' guilds of northern Nigeria. Each fighter keeps one hand open, to fend and to measure, and binds the other in cord to strike. This game puts you behind your own two hands.

| Control | What it does |
| --- | --- |
| Mouse | Moves your open hand. It guards where it is, and your fist goes where it points. |
| Click | Strike: high is the head, low is the body, far to the side is a hook. |
| Hold, then let go | A heavy strike: 1.7 times the damage, more breath. |
| W / S or the up and down arrows | Step in and out. A punch only lands inside reach. |
| A / D or the left and right arrows | Slip: lean your head out of the way as his punch comes. |
| M | Sound on or off. |

- **Read his fist.** Every punch starts with a wind-up you can see: fist back by his ear for the head, out wide for a hook, low by his hip for the body. The fist catches the light as he draws back.
- **Turn it aside.** If your open hand is where the punch is going, you turn it aside and he is open for a moment. A strike in that moment is a counter, worth 1.6 times as much.
- **Or slip it.** Lean your head aside as his fist comes and a punch to the head goes past, leaving him open just as a punch turned aside does. A hook comes round your left, so lean right; lean into it and it lands harder. Slipping does nothing against the body, a lean held too long has gone stale by the time the punch arrives, and each lean takes a little breath, so leaning at one of Tanko's feints gets you hit.
- **Do not flail.** A punch thrown short of breath lands softer, and a swing with no breath left leaves you open. Throw punch after punch and he covers his head and answers the first one he turns aside: go to the body then, or wait for him to open.
- **Footing and breath.** Every punch that lands takes footing. At zero he goes down and the round is yours. Punching costs breath, and with too little breath your strike does not come. Rounds last 75 seconds; on time, the one with more footing left takes it. First to two rounds wins the bout.
- **Six men.** Sani is steady and slow to draw back. Bala goes for the body. Audu throws often and guards little. Tanko draws back and does not always throw. Garba waits behind his hand, then answers. Danjuma is the champion of the ground. Each guards and reads your hand in his own measure; the later men also feint, throw combinations and punish a dropped guard.
- **Charms.** Each man you beat gives up the charm (laya) he wore. Before a bout you may wear one, and each gives something and takes something: the hawk's charm leaves him open longer after you turn his punch aside but slows your hand; iron softens body blows but makes punching cost more breath; wind brings breath back faster but softens heavy punches; the bull's charm makes heavy punches harder and quicker at a high cost in breath; the shield widens what your open hand covers but softens your fist.
- **The ground.** Drummers play a talking drum and a barrel drum, with their hands on the beat you hear, and the crowd idles, talks and dances when a blow lands. The men wear caps and long kaftans, the women head-ties and wax-print wrappers that swing as they dance. Behind them stand the mud walls and houses of a Hausa town, with the horn-shaped pinnacles (zankwaye) on their roofs, wooden rain spouts and raised plaster patterns, among acacias and a bare baobab.
- On OpenGame the game posts bouts won to a leaderboard and marks eleven achievements; it pauses and goes quiet when the page asks.

![The title screen: the ladder of six men, with those already beaten ticked, and the five charms, with the bull's charm chosen and what it does written under it](docs/title.webp)

## What is done and not done

| What | Where it ran | Check |
| --- | --- | --- |
| Fight rules, slipping, the six styles, the five charms and the achievement rules | Node | `npm test`, 28 tests in `test/` |
| How hard each man is | Node | `npm run balance` (`tools/balance.mjs`) plays 60 bouts against each man at three reaction times, through the game's own rules (`npm run balance -- iron` wears a charm). A "new" player (0.42 s to react) beats Sani 100%, Bala 93%, Audu 48%, Tanko 18%, Garba 8%, Danjuma 0%; a "good" one (0.26 s) beats Danjuma 88%. A player who only clicks at random about every 0.35 s beats Sani 33% and Audu 12% (before the cover-up and tired punches: 70% and 13%). Slipping is a second way to defend, not a stronger one: a scripted new player who slips half the punches it reads as head or hook beats Audu 55% and Tanko 15%; a good one beats Danjuma 80%. |
| The whole game: bodies, falls and their dust, crowd, drummers, sound, hints, achievements | Production build (`npm run build`, then `vite preview`) in a desktop browser at 1625×902 | Plays with no console errors; about 57 frames a second at that size on an Apple M3 Pro laptop in Brave (canvas 2924×1623 at the screen's pixel ratio) |
| The five window sizes the jam loads (1024×640, 1366×768, 1920×1080, 2560×1440, 3440×1440) | Local build | The title, the bars, the hints and the fight stay inside the window at each size (checked by hand on a local page that is not in this repository). On a slow machine the picture gets coarser until frames come quickly enough. |
| OpenGame packaging and review | opengame.io | `opengame check . --build` with the OpenGame CLI (`npm i -g @opengamehq/cli`): no blockers. Versions 1.0 to 1.3 passed OpenGame's automatic review and playtest; 1.3 is live as a Game Jam #1 entry in Fighting. |

Not done: slipping, the Slipped it achievement, the crowd's kaftans and wrappers and the dust are in this repository but not yet in the live version (1.3). Posting to the leaderboard has not been checked on the live page. Earning an achievement there has ("Turned aside", version 1.2). It is desktop only, with no touch controls. There is no two-player mode.

## How it meets the jam rules

| Rule (OpenGame Game Jam #1) | Here |
| --- | --- |
| Static files, browser-native, no download, no login | `npm run build` writes `dist/`: one HTML file, scripts, the Draco decoder, models and a licence notice. No account, no server. |
| Draws its first frame without its server | Everything loads from the game's own folder; it calls no other site. |
| Desktop, fully playable with mouse and keyboard; responds to the window being resized | Mouse to guard and strike, keys to step and mute. The picture and the bars follow the window when it is resized. |
| Free, no crypto, no ads or tracking | None of these are in the game. |
| "Reusable assets, libraries, tools and general-purpose frameworks are permitted, but pre-existing game-specific gameplay, levels and substantial completed game systems are not." | The crowd's bodies, two skin textures, the borrowed moves (falls, idle, talking, dancing) and one recorded punch are assets the author made or collected for an earlier game, listed in `public/models/CREDITS.txt` and `public/audio/CREDITS.txt`. One general utility came with them: `src/retarget.js`, which fits a move made for one skeleton onto another. The fighters and the player's arms were generated for this game by `tools/make-fighters.py`. The fight rules, the opponents, the posing, the ring, the crowd's behaviour and the sound were written for the jam: work began on the night of 13 December 2026 (West Africa Time), the first commit at midnight holds the first playable version, and every change since is its own commit. |
| Every asset yours or licensed | MakeHuman (CC0), Quaternius' Universal Animation Library (CC0) and Mixamo moves (Mixamo's terms for games), each listed in `public/models/CREDITS.txt`. Sound is made in code, except one recorded punch from Freesound (CC0), credited in `public/audio/CREDITS.txt`. Libraries: three.js (MIT), the Draco decoder (Apache 2.0) and the OpenGame SDK (Apache 2.0); notices ship in `licenses.txt`. The screenshots in `docs/` are from the game. The banner on the OpenGame page is drawn by OpenGame from the game's own frames and is not in this repository. |
| AI tools declared | Entered with Claude named as the model used; see the last line of this file. |

## Run it

Needs Node 20.19 or newer (Vite 8).

```sh
npm install
npm run dev     # then open the address it prints and click "Fight Sani" (or press Enter)
npm test        # the fight rules
npm run balance # how often a scripted player wins against each man (the table above)
npm run build   # the static files OpenGame serves, in dist/
```

Making the fighters again needs Blender 5.2 with the MPFB 2 add-on:

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --python tools/make-fighters.py -- public/models/fighters
```

## How it is made

- `src/fight.js`: the rules and the opponents' minds, with no drawing in it, so it can be tested and played by a script.
- `src/body.js`: a fighter is a MakeHuman body on a Mixamo skeleton, posed bone by bone every frame from what the rules say he is doing (guard, wind-up, punch, flinch), with two-bone reaching for the arms and legs. Falls and getting up are Mixamo moves blended in on top. His wrapper is draped every frame: the waistband holds, and below it the cloth is pushed out by thighs whose thickness is measured from his own body.
- `src/village.js`: the town behind the crowd, made in code (plaster and relief textures drawn on a canvas) and merged into a few meshes.
- `src/crowd.js`: the crowd and the drummers; clothes are dyed in the shader, each kaftan or wrapper is shaped round its body at rest and skinned to the hips and thighs, and moves are fitted to each body with `src/retarget.js`.
- `src/dust.js`: the dust a man raises when he goes down, and the sand his feet kick up as he steps.
- `src/ring.js`, `src/sound.js`: the ground, the light, and sound synthesised with Web Audio, including the drums; a landed punch layers the one recording over a made-in-code thump.
- `src/platform.js`, `src/feats.js`: the link to the OpenGame page and the achievements.
- Loading: the Fight button waits only for the first man's body, the falls and your arms (about 0.6 MB with the code); the crowd comes next and the other men after it. `tools/keep-clips.mjs` keeps only the clips the game plays in each move file, and `tools/shrink-textures.py` sets the crowd's textures to 512 pixels; together they took the first visit from 3.7 MB to 2.4 MB.

Built with [Three.js](https://threejs.org) and [Vite](https://vite.dev). Code written with Claude (Anthropic).
