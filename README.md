# GemDrop (Tetris-style) — HTML Game

## Run it
Just open `index.html` in a browser.

For the best experience (and to avoid some browser audio restrictions),
you can run a tiny local server:

- **VS Code**: install “Live Server”, then right-click `index.html` → “Open with Live Server”
- **Python**: `python -m http.server` then open `http://localhost:8000`

## Controls
### Desktop
- Left/Right arrows: move
- Up arrow: rotate
- Down arrow: soft drop
- Space: hard drop
- P: pause

### Mobile
- Tap: rotate
- Double tap: hard drop
- Swipe left/right: move
- Swipe down: soft drop

## Variants
- **Classic**: solid colors
- **Gemstones**: uses the extracted gem tiles inside `assets/variants/gems/`

## Music
Replace these files with your own tracks (same filenames is easiest):
- `assets/audio/menu.wav`
- `assets/audio/game.wav`

Highscores are saved per-variant using `localStorage`.
