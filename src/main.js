import { Game } from './game.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { UI } from './ui.js';

const canvas = document.getElementById('game');
const ui = new UI();
const sfx = new Sfx();
const input = new Input(canvas);
const game = new Game(canvas, input, sfx, ui);

ui.setMuted(sfx.muted);
ui.setAutofire(game.autofire);
ui.showTitle(game.highScore);

document.getElementById('btn-start').addEventListener('click', () => game.start());
document.getElementById('btn-retry').addEventListener('click', () => game.start());
document.getElementById('btn-resume').addEventListener('click', () => game.setPaused(false));
document.getElementById('btn-pause').addEventListener('click', () => game.setPaused(game.state === 'playing'));
document.getElementById('btn-mute').addEventListener('click', (e) => {
  sfx.unlock();
  ui.setMuted(sfx.toggle());
  e.currentTarget.blur();
});
document.getElementById('btn-auto').addEventListener('click', (e) => {
  ui.setAutofire(game.toggleAutofire());
  e.currentTarget.blur();
});
document.getElementById('btn-share').addEventListener('click', async (e) => {
  const run = ui.lastRun || { score: game.score, wave: game.wave };
  const text = `I scored ${run.score.toLocaleString()} and reached wave ${run.wave} in Neon Drift. Can you beat it?`;
  const url = location.href.split('#')[0];
  try {
    if (navigator.share) await navigator.share({ title: 'Neon Drift', text, url });
    else {
      await navigator.clipboard.writeText(`${text} ${url}`);
      e.currentTarget.textContent = 'Copied!';
    }
  } catch { /* user cancelled */ }
});

// unlock audio on first interaction anywhere
addEventListener('pointerdown', () => sfx.unlock(), { once: true });
addEventListener('keydown', () => sfx.unlock(), { once: true });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) game.setPaused(true);
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  game.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy for debugging from the console
window.__game = game;
