# The Catacombs of Solaris (web port)

Unofficial browser port of **The Catacombs of Solaris** by [Ian MacLarty](http://ianmaclarty.com).
All credit for the game, its code and its artwork goes to him; this is a personal, non-commercial
port, and it will be removed on request.

The goal: find your favourite room in the catacombs.

## Controls

- Keyboard: arrow keys, or WASD with the mouse to look. R resets.
- Touch: drag on the left half of the screen to move, drag on the right half to look, tap the
  round button (top right) to reset.
- Gamepad: left stick moves, right stick looks, B resets.

## About this build

It runs on the [Amulet](http://www.amulet.xyz) engine (MIT licensed, see `amulet_license.txt`),
compiled to WebAssembly. The game's Lua code was lightly patched to run on current Amulet and in
browsers (no LuaJIT `ffi`, face-culling fix, faster room generation, touch controls, a shorter wait
before the world morphs).
