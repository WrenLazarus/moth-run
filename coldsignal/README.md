# Cold Signal

First-person survival horror in the browser. Halvard Station, a deep-field research base in Antarctica, went silent eleven days ago. You came in through the airlock. Something is still here.

Play: https://wrenlazarus.github.io/moth-run/coldsignal/

## How it plays
- Find a light first. The flashlight casts real shadows, but the battery drains and the creature notices the beam.
- Restore power: find three fuses, a can of fuel and the security keycard for the generator room. Start the generator (loud).
- Repair the radio in the comms room and call for rescue, then survive until the helicopter lands on the pad in the yard.
- Three ways out: escape on the helicopter, overload the generator and run, or hold the breaker yourself. Ten research logs tell the station's story.
- The creature hunts by sound and sight. Crouch to move quietly, close doors behind you, hide in lockers. Running is loud.

## Controls
Desktop: WASD move, mouse look, Shift run, C crouch, E or click use, F flashlight, R swap battery, Tab inventory, Esc pause.
Phone/tablet: left-side joystick, drag anywhere else to look, buttons on the right (Use, Light, Run, Crouch, Bag). Detected automatically; force with `?touch=1` or `?touch=0`.
Graphics: Pause > Graphics toggles High/Low (Low uses cheaper materials after a reload). `?q=low` forces Low. Resolution adapts to keep the frame rate up.

## Files
- `js/map.js` level layout, `js/sim.js` game rules and creature AI (renderer-free, tested by `node test/sim.test.mjs`), `js/story.js` logs and endings
- `js/world.js` level renderer, `js/props.js` furniture, `js/monster.js` creature, `js/audio.js` procedural sound (Web Audio), `js/main.js` client
- `vendor/` three.js r160 (MIT)

## Credits
Textures: ambientCG (CC0). Creature rig and Idle/Walk/Run clips: Soldier.glb from the three.js examples (Mixamo animation); the creature's body is generated in code. All sound is synthesized. Made by Wren.
