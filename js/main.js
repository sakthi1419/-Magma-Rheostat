import { AudioManager } from './audio.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { LEVELS } from './levels.js';

const STORAGE_KEY = 'magma-rheostat-profile';
const canvas = document.querySelector('#game');
const gameScreen = document.querySelector('#game-screen');
const menuScreens = Array.from(document.querySelectorAll('.menu-screen'));
const mainMenu = document.querySelector('#main-menu');
const levelSelect = document.querySelector('#level-select');
const overlay = document.querySelector('#overlay');
const startButton = document.querySelector('#start-button');
const ui = {
  levelName: document.querySelector('#level-name'),
  levelNumber: document.querySelector('#level-number'),
  score: document.querySelector('#score'),
  lives: document.querySelector('#lives'),
  timeRemaining: document.querySelector('#time-remaining'),
  collisionStatus: document.querySelector('#collision-status b'),
  shadowStatus: document.querySelector('#shadow-status b'),
  ventStatus: document.querySelector('#vent-status b'),
  resistanceValue: document.querySelector('#resistance-value'),
  resistancePercent: document.querySelector('#resistance-percent'),
  activeLaneName: document.querySelector('#active-lane-name'),
  resistanceMeter: document.querySelector('#resistance-meter'),
  resistanceTarget: document.querySelector('#resistance-target'),
  resistanceBand: document.querySelector('#resistance-band'),
  targetLabel: document.querySelector('#target-label'),
  speedValue: document.querySelector('#speed-value'),
  speedMeter: document.querySelector('#speed-meter'),
  motorPower: document.querySelector('#motor-power'),
  driveState: document.querySelector('#drive-state'),
  dualLaneReadout: document.querySelector('#dual-lane-readout'),
  upperResistance: document.querySelector('#upper-resistance'),
  upperSpeed: document.querySelector('#upper-speed'),
  upperMotorState: document.querySelector('#upper-motor-state'),
  lowerResistance: document.querySelector('#lower-resistance'),
  lowerSpeed: document.querySelector('#lower-speed'),
  lowerMotorState: document.querySelector('#lower-motor-state'),
  objectiveCount: document.querySelector('#objective-count'),
  objectiveHelp: document.querySelector('#objective-help'),
  laneObjective: document.querySelector('#lane-objective'),
  toast: document.querySelector('#toast')
};

function readProfile() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      level2Unlocked: stored.level2Unlocked === true,
      highContrast: stored.highContrast === true,
      reducedMotion: stored.reducedMotion === true,
      musicEnabled: stored.musicEnabled !== false,
      effectsEnabled: stored.effectsEnabled !== false
    };
  } catch (error) {
    console.warn('Unable to read Magma Rheostat preferences from localStorage.', error);
    return { level2Unlocked: false, highContrast: false, reducedMotion: false, musicEnabled: true, effectsEnabled: true };
  }
}

const profile = readProfile();

function saveProfile() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch (error) {
    console.warn('Unable to save Magma Rheostat progress or preferences to localStorage.', error);
  }
}

function unlockLevelTwo(completedLevel) {
  if (completedLevel !== 0 || profile.level2Unlocked) return;
  profile.level2Unlocked = true;
  saveProfile();
  renderLevelCards();
}

const audio = new AudioManager(profile);
const game = new Game(canvas, ui, setOverlay, audio, unlockLevelTwo);
game.reducedMotion = profile.reducedMotion;

const screens = {
  home: mainMenu,
  levels: levelSelect,
  tutorial: document.querySelector('#how-to-play'),
  settings: document.querySelector('#settings-screen')
};

function transitionTo(element) {
  gameScreen.hidden = true;
  menuScreens.forEach((screen) => { screen.hidden = screen !== element; });
  element.classList.remove('screen-entering');
  requestAnimationFrame(() => element.classList.add('screen-entering'));
}

function openMenuScreen(name) {
  transitionTo(screens[name]);
}

function navigateMenu(name) {
  audio.start();
  audio.setConveyor(0, false);
  openMenuScreen(name);
}

function openGame(levelIndex) {
  if (levelIndex === 1 && !profile.level2Unlocked) {
    openMenuScreen('levels');
    return;
  }
  menuScreens.forEach((screen) => { screen.hidden = true; });
  gameScreen.hidden = false;
  gameScreen.classList.remove('screen-entering');
  requestAnimationFrame(() => gameScreen.classList.add('screen-entering'));
  game.start(levelIndex);
}

function setOverlay(state) {
  overlay.classList.toggle('hidden', state === 'playing');
  const title = document.querySelector('#overlay-title');
  const copy = document.querySelector('#overlay-copy');
  const kicker = document.querySelector('#overlay-kicker');
  const hint = document.querySelector('.overlay-hint');
  if (state === 'won') {
    kicker.textContent = 'ALL OBJECTIVES COMPLETE · G1420';
    title.innerHTML = 'CORE<br><i>CONQUERED.</i>';
    copy.innerHTML = `Both lanes are stable. The caldera is behind you.<br>Final score: ${game.score.toLocaleString()}.`;
    startButton.innerHTML = 'REPLAY LEVEL 2 <span aria-hidden="true">↗</span>';
    hint.textContent = 'RETURN TO THE MENU TO CHOOSE A SECTOR';
  } else if (state === 'level-clear') {
    kicker.textContent = 'SECTOR 01 COMPLETE · LEVEL 2 UNLOCKED';
    title.innerHTML = 'THE WAY<br><i>IS OPEN.</i>';
    copy.innerHTML = `Basalt Causeway stabilized.<br>Final score: ${game.score.toLocaleString()}.`;
    startButton.innerHTML = 'CONTINUE TO LEVEL 2 <span aria-hidden="true">↗</span>';
    hint.textContent = 'YOUR PROGRESS IS SAVED ON THIS DEVICE';
  } else if (state === 'timeout') {
    kicker.textContent = 'THERMAL WINDOW CLOSED';
    title.innerHTML = 'TIME<br><i>RAN OUT.</i>';
    copy.innerHTML = `The tunnel sealed before the run was clear.<br>Final score: ${game.score.toLocaleString()}.`;
    startButton.innerHTML = 'RETRY SECTOR <span aria-hidden="true">↗</span>';
    hint.textContent = 'PRESS ENTER TO RETRY';
  } else if (state === 'lost') {
    kicker.textContent = `SYSTEM FAILURE · ${game.resultReason || 'HEAT SHIELDS DEPLETED'}`;
    title.innerHTML = 'THE TUNNEL<br><i>WINS.</i>';
    copy.innerHTML = `Run ended in ${game.level.name}.<br>Final score: ${game.score.toLocaleString()}.`;
    startButton.innerHTML = 'RETRY SECTOR <span aria-hidden="true">↗</span>';
    hint.textContent = 'PRESS ENTER TO RETRY';
  } else {
    kicker.textContent = 'SECTOR READY · G1420';
    title.innerHTML = 'THE CRUST<br><i>IS ALIVE.</i>';
    copy.innerHTML = 'WASD / arrows move. Get close to the rheostat.<br>Q lowers resistance; E raises it. Click − / + to tune.<br>Match the target, gather every ember, reach the exit.';
    startButton.innerHTML = 'IGNITE RUN <span aria-hidden="true">↗</span>';
    hint.textContent = 'PRESS ENTER TO START';
  }
}

function renderLevelCards() {
  const cards = document.querySelector('#level-cards');
  cards.replaceChildren();
  LEVELS.forEach((level, index) => {
    const locked = index === 1 && !profile.level2Unlocked;
    const card = document.createElement('article');
    card.className = `level-card${locked ? ' locked' : ''}`;
    const difficultyBars = index === 0 ? 1 : 4;
    card.innerHTML = `
      <div class="level-card-top"><span>SECTOR ${String(index + 1).padStart(2, '0')}</span><span>${locked ? 'LOCKED' : 'AVAILABLE'}</span></div>
      <h3>${level.name.replace('TUTORIAL: ', '')}</h3>
      <p>${level.description}</p>
      <div class="difficulty"><span>DIFFICULTY · ${level.difficulty}</span><span class="difficulty-bars" aria-hidden="true">${Array.from({ length: 5 }, (_, bar) => `<i class="${bar < difficultyBars ? 'on' : ''}"></i>`).join('')}</span></div>
      <button class="menu-button ${locked ? '' : 'primary'}" type="button" ${locked ? 'disabled' : ''}>${locked ? 'COMPLETE LEVEL 1 TO UNLOCK' : `ENTER SECTOR ${String(index + 1).padStart(2, '0')} <span aria-hidden="true">↗</span>`}</button>`;
    const button = card.querySelector('button');
    if (!locked) button.addEventListener('click', () => openGame(index));
    cards.append(card);
  });
}

document.querySelector('#play-button').addEventListener('click', () => openGame(0));
document.querySelector('.brand').addEventListener('click', (event) => {
  event.preventDefault();
  if (!gameScreen.hidden) game.stop();
  navigateMenu('home');
});
document.querySelector('#level-select-button').addEventListener('click', () => navigateMenu('levels'));
document.querySelector('#how-button').addEventListener('click', () => navigateMenu('tutorial'));
document.querySelector('#settings-button').addEventListener('click', () => navigateMenu('settings'));
document.querySelector('#tutorial-play-button').addEventListener('click', () => openGame(0));
document.querySelectorAll('[data-menu-back]').forEach((button) =>
  button.addEventListener('click', () => navigateMenu('home')));
document.querySelector('#leave-game-button').addEventListener('click', () => {
  game.stop();
  navigateMenu('home');
});
startButton.addEventListener('click', () => {
  if (game.state === 'level-clear') openGame(1);
  else game.start(game.levelIndex);
});

const contrastSetting = document.querySelector('#contrast-setting');
const motionSetting = document.querySelector('#motion-setting');
const musicSetting = document.querySelector('#music-setting');
const effectsSetting = document.querySelector('#effects-setting');
contrastSetting.checked = profile.highContrast;
motionSetting.checked = profile.reducedMotion;
musicSetting.checked = profile.musicEnabled;
effectsSetting.checked = profile.effectsEnabled;
document.body.classList.toggle('high-contrast', profile.highContrast);
document.body.classList.toggle('reduce-ambient-motion', profile.reducedMotion);
contrastSetting.addEventListener('change', () => {
  profile.highContrast = contrastSetting.checked;
  document.body.classList.toggle('high-contrast', profile.highContrast);
  saveProfile();
});
motionSetting.addEventListener('change', () => {
  profile.reducedMotion = motionSetting.checked;
  game.reducedMotion = profile.reducedMotion;
  document.body.classList.toggle('reduce-ambient-motion', profile.reducedMotion);
  saveProfile();
});
musicSetting.addEventListener('change', () => {
  profile.musicEnabled = musicSetting.checked;
  audio.setMusicEnabled(profile.musicEnabled);
  saveProfile();
});
effectsSetting.addEventListener('change', () => {
  profile.effectsEnabled = effectsSetting.checked;
  audio.setEffectsEnabled(profile.effectsEnabled);
  saveProfile();
});

const input = new Input(
  (direction) => game.tune(direction),
  () => {
    if (gameScreen.hidden && !mainMenu.hidden) openGame(0);
    else if (!gameScreen.hidden && game.state !== 'playing') game.start(game.levelIndex);
  }
);
canvas.addEventListener('pointerdown', (event) => game.handleCanvasPointer(event));

let previousTime = 0;
function frame(time) {
  const dt = Math.min((time - previousTime) / 1000 || 0, 0.033);
  previousTime = time;
  if (!document.hidden) {
    game.update(dt, input.keys);
    if (!gameScreen.hidden) game.draw();
  }
  requestAnimationFrame(frame);
}

renderLevelCards();
openMenuScreen('home');
requestAnimationFrame(frame);

window.addEventListener('beforeunload', () => {
  input.destroy();
  audio.stop();
}, { once: true });
