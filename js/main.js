import { Game } from './game.js';
import { Input } from './input.js';

const canvas = document.querySelector('#game');
const overlay = document.querySelector('#overlay');
const ui = {
  levelName: document.querySelector('#level-name'),
  levelNumber: document.querySelector('#level-number'),
  score: document.querySelector('#score'),
  lives: document.querySelector('#lives'),
  resistanceValue: document.querySelector('#resistance-value'),
  resistanceMeter: document.querySelector('#resistance-meter'),
  resistanceTarget: document.querySelector('#resistance-target'),
  resistanceBand: document.querySelector('#resistance-band'),
  targetLabel: document.querySelector('#target-label'),
  speedValue: document.querySelector('#speed-value'),
  speedMeter: document.querySelector('#speed-meter'),
  motorPower: document.querySelector('#motor-power'),
  driveState: document.querySelector('#drive-state'),
  objectiveCount: document.querySelector('#objective-count'),
  objectiveHelp: document.querySelector('#objective-help'),
  toast: document.querySelector('#toast')
};

const game = new Game(canvas, ui, setOverlay);
const input = new Input((direction) => game.tune(direction), () => game.start());
document.querySelector('#start-button').addEventListener('click', () => game.start());
canvas.addEventListener('pointerdown', (event) => game.handleCanvasPointer(event));

function setOverlay(state) {
  overlay.classList.toggle('hidden', state === 'playing');
  const title = document.querySelector('#overlay-title');
  const copy = document.querySelector('#overlay-copy');
  const kicker = document.querySelector('#overlay-kicker');
  const button = document.querySelector('#start-button');
  if (state === 'won') {
    kicker.textContent = 'ALL SECTORS STABLE · G1420';
    title.innerHTML = 'CORE<br><i>CONQUERED.</i>';
    copy.innerHTML = `You outran the dark and mastered the flow.<br>Final score: ${game.score.toLocaleString()}.`;
    button.innerHTML = 'RUN IT AGAIN <span aria-hidden="true">↗</span>';
  } else if (state === 'lost') {
    kicker.textContent = 'THERMAL SYSTEM FAILURE';
    title.innerHTML = 'THE SHADOW<br><i>CAUGHT YOU.</i>';
    copy.innerHTML = `The run ends here. Score: ${game.score.toLocaleString()}.<br>Ready for another descent?`;
    button.innerHTML = 'RESTART RUN <span aria-hidden="true">↗</span>';
  } else {
    kicker.textContent = 'SYSTEM READY · G1420';
    title.innerHTML = 'THE CRUST<br><i>IS ALIVE.</i>';
    copy.innerHTML = 'Tune the rheostat. Gather the ember cells.<br>Don\'t let the shadow catch your trail.';
    button.innerHTML = 'IGNITE RUN <span aria-hidden="true">↗</span>';
  }
}

let previousTime = 0;
function frame(time) {
  const dt = Math.min((time - previousTime) / 1000 || 0, 0.033);
  previousTime = time;
  game.update(dt, input.keys);
  game.draw();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

window.addEventListener('beforeunload', () => input.destroy(), { once: true });
