# Artillery Duel

A turn-based pixel-art artillery game for 2–4 players (hot-seat and/or CPU
opponents). Plain HTML5 Canvas + JavaScript modules, no build step, no
external assets. Graphics and sounds are generated in code.

**Play:** <https://zdenekru.github.io/artillery-duel/>

Deployed with GitHub Pages straight from the `main` branch (no build step;
`.nojekyll` makes Pages serve the files as they are).

Two graphics modes: *Pixel art* and *War Games* (green monochrome CRT). Switch
in the menu, with `G` in game, or with `?style=crt` / `?style=pixel`.

## Play / test locally

ES modules do not load from `file://`, so use a local web server:

```bash
bash tools/serve.sh               # then open http://127.0.0.1:8000/
bash tools/test.sh                # headless logic tests (needs Chromium or Chrome)
```

The test page can also be opened in any browser:
`http://127.0.0.1:8000/tests/` (also online at
<https://zdenekru.github.io/artillery-duel/tests/>).

## Debugging

| URL parameter  | Effect |
| -------------- | ------ |
| `?debug=1`     | Debug overlay and cheat keys: `T` trajectory preview, `Y` game speed, `K` kill active unit, `L` refill ammo, `N` skip turn, `J` win round |
| `?seed=1234`   | Use a fixed map seed (also settable in the menu) |
| `?demo=1`      | Start a 4-CPU game immediately |
| `?warp=60`     | With `?demo=1`: fast-forward 60 s of game time |
| `?speed=4`     | Run the simulation faster |
| `?touch=1`     | Force the phone touch controls on a desktop browser |

`F3` toggles the overlay without cheats. In the browser console,
`ArtilleryDuel.game` is the live game object.

Testers can press **P → Bug report**. That copies a JSON report with the
version, seed, settings, browser, recent errors and the last ~120 game log lines.
The same map can be replayed by entering the seed in the menu. Uncaught errors
pop up an error dialog with the same report.

## Code map

| File | Purpose |
| ---- | ------- |
| `js/config.js`  | Constants, unit types, weapons, themes, defaults |
| `js/game.js`    | Rules and simulation (no DOM, runs headless) |
| `js/terrain.js` | Destructible pixel terrain and falling dirt |
| `js/ai.js`      | CPU players: simulate shots, pick the best, add error |
| `js/render.js`  | Canvas drawing, effects, HUD |
| `js/font.js`    | 5x7 bitmap font |
| `js/audio.js`   | WebAudio sound effects |
| `js/menu.js`    | Setup screen |
| `js/touch.js`   | Phone/tablet controls: touch buttons, drag to aim, pinch to zoom |
| `js/camera.js`  | Zoom + pan of the game view |
| `js/analytics.js` | Anonymous play statistics (GoatCounter) |
| `fonts/`        | Self-hosted pixel fonts (SIL Open Font License) |
| `js/main.js`    | Main loop, input, pause, bug reports |
| `tests/`        | Headless logic tests |
| `tools/`        | Local server and test runner scripts |

## License

MIT, see [LICENSE](LICENSE).
