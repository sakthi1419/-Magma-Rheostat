import { LEVELS } from './levels.js';
import { Player, clamp } from './player.js';
import { Rheostat } from './rheostat.js';

const WIDTH = 800;
const HEIGHT = 500;
const SHADOW_DELAY = 3;

export class Game {
  constructor(canvas, ui, onStateChange, audio, onLevelComplete) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui;
    this.onStateChange = onStateChange;
    this.onLevelComplete = onLevelComplete;
    this.audio = audio;
    this.reducedMotion = false;
    this.state = 'ready';
    this.score = 0;
    this.lives = 3;
    this.levelIndex = 0;
    this.laneSystems = [];
    this.rheostat = null;
    this.player = new Player(75, 285);
    this.shadow = { x: 75, y: 285, armed: false, angle: 0 };
    this.shadowWarningActive = false;
    this.elapsed = 0;
    this.flash = 0;
    this.toastTimer = 0;
    this.collisionAlertTimer = 0;
    this.particles = [];
    this.ventParticles = [];
    this.ambientSmoke = Array.from({ length: 18 }, (_, index) => ({
      x: (index * 137 + 41) % WIDTH,
      y: 145 + ((index * 71) % 290),
      size: 2 + (index % 4),
      drift: 5 + (index % 5) * 2,
      phase: index * 1.7
    }));
    this.setLevel(0);
    this.updateHud();
  }

  get level() { return LEVELS[this.levelIndex]; }
  get stations() {
    const configured = this.level.stations || [{ ...this.level.station, label: 'BASALT RHEOSTAT' }];
    return configured.map((station) => ({
      ...station,
      laneId: station.laneId || this.laneSystems[0].id
    }));
  }
  get resistance() { return this.rheostat.level; }
  get conveyorFactor() { return this.rheostat.conveyorSpeed; }

  setLevel(index) {
    this.levelIndex = index;
    this.cells = this.level.cells.map((cell) => ({ ...cell, collected: false }));
    this.vents = this.level.vents.map((vent) => ({
      ...vent,
      phase: vent.phase,
      warning: false,
      erupting: false,
      dangerRadius: 38
    }));
    this.obstacles = this.level.obstacles.map((obstacle) => ({ ...obstacle }));
    this.barriers = this.level.barriers || [];
    this.rollers = this.level.rollers.map((rock) => ({ ...rock }));
    this.lavaHazards = this.level.lavaHazards.map((hazard) => ({
      ...hazard,
      phase: hazard.phase,
      warning: false,
      active: false
    }));
    this.laneSystems = this.level.conveyors.map((conveyor, index) => {
      const lane = { ...conveyor, id: conveyor.id || `lane-${index + 1}` };
      const target = conveyor.targetResistance || this.level.targetResistance;
      return {
        ...lane,
        rheostat: new Rheostat(target, conveyor.initialResistance || target),
        jamTimer: 0
      };
    });
    this.activeLaneId = this.laneSystems[0].id;
    this.rheostat = this.laneSystems[0].rheostat;
    this.cargo = this.level.cargo.map((cargo) => ({
      ...cargo,
      laneId: cargo.laneId || this.laneSystems[0].id,
      warningTimer: 0,
      collisionBrake: 0
    }));
    this.collisionObjectives = (this.level.collisionObjectives || []).map((objective) => ({
      ...objective,
      progress: 0
    }));
    this.ventParticles = [];
    this.particles = [];
    this.collisionAlertTimer = 0;
    this.collisionMessage = '';
    this.elapsed = 0;
    this.timeRemaining = this.level.timeLimit;
    this.player.respawn(this.level.startPosition);
    this.shadow = { x: this.player.x, y: this.player.y, armed: false, angle: 0 };
    this.shadowWarningActive = false;
  }

  start(levelIndex = this.levelIndex) {
    if (this.state === 'playing') return;
    if (this.state === 'won' || this.state === 'lost' || this.state === 'timeout' ||
      this.state === 'level-clear' || levelIndex !== this.levelIndex) {
      this.score = 0;
      this.lives = 3;
      this.setLevel(levelIndex);
    }
    this.state = 'playing';
    this.audio.start();
    this.audio.setConveyor(this.conveyorFactor, true);
    this.onStateChange(this.state);
    this.updateHud();
  }

  stop() {
    this.score = 0;
    this.lives = 3;
    this.setLevel(0);
    this.state = 'ready';
    this.audio.setConveyor(0, false);
    this.audio.stop();
    this.onStateChange(this.state);
    this.updateHud();
  }

  tune(direction, laneId) {
    if (this.state !== 'playing') return;
    const nearest = this.getNearestStation();
    const station = laneId
      ? this.stations.find((item) => item.laneId === laneId)
      : nearest.station;
    const distance = Math.hypot(this.player.x - station.x, this.player.y - station.y);
    if (distance > 95) {
      this.showToast('MOVE CLOSER TO THE RHEOSTAT');
      return;
    }
    const lane = this.getLaneSystem(station.laneId);
    this.activeLaneId = lane.id;
    this.rheostat = lane.rheostat;
    if (!lane.rheostat.adjust(direction)) {
      this.showToast(direction < 0 ? 'MINIMUM COIL RESISTANCE' : 'MAXIMUM COIL RESISTANCE');
      return;
    }
    this.updateHud();
    this.audio.adjust(this.rheostat.level);
    this.burst(station.x, station.y - 20, '#ffc879');
    this.showToast(this.rheostat.targetMet ? 'RESISTANCE LOCKED · DRIVE OPTIMAL' : `${this.rheostat.resistanceBand} · MOTOR POWER ${Math.round(this.rheostat.powerOutput * 100)}%`);
  }

  getNearestStation() {
    return this.stations.reduce((nearest, station) => {
      const distance = Math.hypot(this.player.x - station.x, this.player.y - station.y);
      return distance < nearest.distance ? { station, distance } : nearest;
    }, { station: this.stations[0], distance: Infinity });
  }

  getLaneSystem(laneId) {
    return this.laneSystems.find((lane) => lane.id === laneId) || this.laneSystems[0];
  }

  getConveyorStates() {
    return this.laneSystems.map((lane) => ({
      id: lane.id,
      y: lane.y,
      direction: lane.direction,
      width: lane.width,
      height: lane.height,
      speed: lane.rheostat.conveyorSpeed
    }));
  }

  handleCanvasPointer(event) {
    if (this.state !== 'playing') return;
    const bounds = this.canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * WIDTH / bounds.width;
    const y = (event.clientY - bounds.top) * HEIGHT / bounds.height;
    const station = this.stations.find((item) =>
      Math.abs(x - item.x) <= 62 && y >= item.y - 39 && y <= item.y + 49);
    if (!station) return;
    const distance = Math.hypot(this.player.x - station.x, this.player.y - station.y);
    if (distance > 95) {
      this.showToast('MOVE CLOSER TO THE RHEOSTAT');
      return;
    }
    this.tune(x < station.x ? -1 : 1, station.laneId);
  }

  update(dt, input) {
    this.elapsed += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.toastTimer = Math.max(0, this.toastTimer - dt);
    this.collisionAlertTimer = Math.max(0, this.collisionAlertTimer - dt);
    if (this.toastTimer === 0) this.ui.toast.classList.remove('visible');
    if (this.state !== 'playing') {
      this.updateAtmosphere(dt);
      return;
    }
    this.updateAtmosphere(dt);
    for (const lane of this.laneSystems) lane.rheostat.update(dt);
    this.updateCargo(dt);
    this.updateRollers(dt);
    this.updateLavaHazards(dt);
    this.updateVents(dt);
    this.updateVentParticles(dt);
    this.audio.setConveyor(this.laneSystems.reduce((fastest, lane) =>
      Math.max(fastest, lane.rheostat.conveyorSpeed), 0), true);
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining === 0) {
      this.finish('timeout');
      this.updateHud();
      return;
    }

    this.player.update(dt, input, this.getSolids(), this.getConveyorStates());
    if (this.player.collidedWith && this.player.collidedWith.kind === 'cargo' && this.collisionAlertTimer === 0) {
      this.collisionAlertTimer = 1.1;
      this.collisionMessage = 'MOVING CRATE BLOCKS THE ROUTE';
      this.showToast('MOVING CRATE BLOCKS THE BELT · TIME YOUR CROSSING');
    }
    const shadowPosition = this.player.positionAtDelay(SHADOW_DELAY);
    if (shadowPosition) {
      const dx = shadowPosition.x - this.shadow.x;
      const dy = shadowPosition.y - this.shadow.y;
      if (Math.hypot(dx, dy) > 0.1) this.shadow.angle = Math.atan2(dy, dx);
      this.shadow.x = shadowPosition.x;
      this.shadow.y = shadowPosition.y;
      this.shadow.armed = true;
    } else {
      this.shadow.armed = false;
      this.shadow.x = this.player.history[0].x;
      this.shadow.y = this.player.history[0].y;
    }
    const shadowDistance = Math.hypot(this.player.x - this.shadow.x, this.player.y - this.shadow.y);
    const shadowWarning = this.shadow.armed && shadowDistance < 115;
    if (shadowWarning && !this.shadowWarningActive) this.audio.shadowWarning();
    this.shadowWarningActive = shadowWarning;

    this.checkCells();
    this.updateLaneObjectives(dt);
    this.checkCollisions();
    this.updateParticles(dt);
    this.updateHud();
  }

  updateVents(dt) {
    for (const vent of this.vents) {
      vent.phase += dt;
      const cyclePosition = vent.phase % this.level.ventCycle;
      const wasErupting = vent.erupting;
      const warningStart = this.level.ventCycle * 0.54;
      const eruptionStart = this.level.ventCycle * 0.68;
      const eruptionEnd = this.level.ventCycle * 0.9;
      vent.warning = cyclePosition >= warningStart && cyclePosition < eruptionStart;
      vent.erupting = cyclePosition >= eruptionStart && cyclePosition < eruptionEnd;
      vent.eruptionProgress = vent.erupting
        ? (cyclePosition - eruptionStart) / (eruptionEnd - eruptionStart)
        : 0;
      if (vent.erupting && !wasErupting) {
        this.spawnVentParticles(vent);
        this.audio.vent();
      }
    }
  }

  spawnVentParticles(vent) {
    for (let index = 0; index < 14; index += 1) {
      const ember = index % 3 === 0;
      this.ventParticles.push({
        x: vent.x + (Math.random() - 0.5) * 18,
        y: vent.y - 5,
        vx: (Math.random() - 0.5) * (ember ? 34 : 18),
        vy: -24 - Math.random() * (ember ? 72 : 30),
        size: ember ? 2 + Math.random() * 2 : 4 + Math.random() * 5,
        life: ember ? 0.65 + Math.random() * 0.25 : 0.9 + Math.random() * 0.5,
        maxLife: ember ? 0.9 : 1.4,
        ember
      });
    }
  }

  updateVentParticles(dt) {
    this.ventParticles = this.ventParticles.filter((particle) => {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy -= particle.ember ? 3 * dt : 1.5 * dt;
      particle.life -= dt;
      return particle.life > 0;
    });
  }

  getSolids() {
    return [
      ...this.stations.map((station) => ({ ...station, radius: 34, kind: 'station' })),
      ...this.vents.map((vent) => ({ x: vent.x, y: vent.y, radius: 18, kind: 'vent' })),
      ...this.obstacles.map((obstacle) => ({ ...obstacle, kind: 'rock' })),
      ...this.barriers.map((barrier) => ({ ...barrier, kind: 'barrier' })),
      ...this.rollers.map((rock) => ({ ...rock, kind: 'roller' })),
      ...this.cargo.map((cargo) => ({ ...cargo, kind: 'cargo' }))
    ];
  }

  updateCargo(dt) {
    for (const lane of this.laneSystems) lane.jamTimer = Math.max(0, lane.jamTimer - dt);
    for (const cargo of this.cargo) {
      cargo.warningTimer = Math.max(0, cargo.warningTimer - dt);
      cargo.collisionBrake = Math.max(0, cargo.collisionBrake - dt * 0.28);
      const speed = this.getLaneSystem(cargo.laneId).rheostat.conveyorSpeed *
        40 * cargo.speedMultiplier * (1 - cargo.collisionBrake * 0.5);
      cargo.x += cargo.direction * speed * dt;
      if (cargo.direction > 0 && cargo.x > 770) cargo.x = 30;
      if (cargo.direction < 0 && cargo.x < 30) cargo.x = 770;
    }
    for (let first = 0; first < this.cargo.length; first += 1) {
      for (let second = first + 1; second < this.cargo.length; second += 1) {
        const a = this.cargo[first];
        const b = this.cargo[second];
        if (a.laneId !== b.laneId || a.direction !== b.direction ||
          Math.abs(a.y - b.y) > (a.height + b.height) / 2) continue;
        if (Math.abs(a.x - b.x) >= (a.width + b.width) / 2) continue;
        const leading = a.direction > 0 ? (a.x > b.x ? a : b) : (a.x < b.x ? a : b);
        const trailing = leading === a ? b : a;
        const gap = (leading.width + trailing.width) / 2 + 3;
        trailing.x = leading.x - a.direction * gap;
        trailing.collisionBrake = 1;
        trailing.warningTimer = 0.8;
        leading.warningTimer = 0.8;
        this.getLaneSystem(trailing.laneId).jamTimer = 1.4;
        if (this.collisionAlertTimer === 0) {
          this.collisionAlertTimer = 1.4;
          this.collisionMessage = 'CARGO JAM · COIL SPEED TOO HIGH';
          this.showToast('CARGO JAM · ADJUST COIL TO CONTROL BELT FLOW');
          this.audio.collision();
        }
      }
    }
  }

  updateRollers(dt) {
    for (const rock of this.rollers) {
      const lane = rock.laneId
        ? this.getLaneSystem(rock.laneId)
        : this.laneSystems.reduce((nearest, item) =>
          Math.abs(item.y - rock.y) < Math.abs(nearest.y - rock.y) ? item : nearest, this.laneSystems[0]);
      rock.x += rock.direction * rock.speed * lane.rheostat.conveyorSpeed * dt;
      if (rock.x < rock.minX || rock.x > rock.maxX) {
        rock.x = clamp(rock.x, rock.minX, rock.maxX);
        rock.direction *= -1;
      }
    }
  }

  updateLavaHazards(dt) {
    for (const hazard of this.lavaHazards) {
      const wasActive = hazard.active;
      hazard.phase += dt;
      const cyclePosition = hazard.phase % hazard.cycle;
      hazard.warning = cyclePosition > hazard.cycle * 0.48 && cyclePosition < hazard.cycle * 0.62;
      hazard.active = cyclePosition >= hazard.cycle * 0.62 && cyclePosition < hazard.cycle * 0.82;
      if (hazard.active && !wasActive) this.audio.lava();
    }
  }

  checkCells() {
    for (const cell of this.cells) {
      if (cell.collected) continue;
      if (Math.hypot(this.player.x - cell.x, this.player.y - cell.y) < this.player.radius + 12) {
        cell.collected = true;
        this.score += 250;
        this.burst(cell.x, cell.y, '#ffc469');
        this.showToast('EMBER CELL SECURED  +250');
      }
    }
  }

  getLaneCollisionRisk(lane) {
    const cargo = this.cargo.filter((item) => item.laneId === lane.id && item.direction === lane.direction);
    if (cargo.length < 2) return Infinity;
    const span = 740;
    let soonestCollision = Infinity;
    for (let first = 0; first < cargo.length; first += 1) {
      for (let second = first + 1; second < cargo.length; second += 1) {
        const a = cargo[first];
        const b = cargo[second];
        const along = (b.x - a.x) * lane.direction;
        const trailing = along > 0 ? a : b;
        const leading = trailing === a ? b : a;
        const distance = along > 0 ? along : span + along;
        const closingSpeed = (trailing.speedMultiplier - leading.speedMultiplier) *
          lane.rheostat.conveyorSpeed * 40;
        if (closingSpeed <= 0) continue;
        const clearDistance = distance - (trailing.width + leading.width) / 2;
        const timeToCollision = Math.max(0, clearDistance / closingSpeed);
        soonestCollision = Math.min(soonestCollision, timeToCollision);
      }
    }
    return soonestCollision;
  }

  updateLaneObjectives(dt) {
    for (const objective of this.collisionObjectives) {
      const lane = this.getLaneSystem(objective.laneId);
      const safe = lane.rheostat.level >= objective.minimumResistance &&
        lane.jamTimer <= 0 && this.getLaneCollisionRisk(lane) > 5;
      objective.progress = safe
        ? Math.min(objective.safeSeconds, objective.progress + dt)
        : 0;
    }
  }

  checkCollisions() {
    if (this.player.invulnerable > 0) return;
    const ventHit = this.vents.some((vent) => vent.erupting &&
      Math.hypot(this.player.x - vent.x, this.player.y - vent.y) < 33);
    const lavaHit = this.lavaHazards.some((hazard) => hazard.active &&
      pointHitsRect(this.player.x, this.player.y, this.player.radius, hazard));
    const rollerHit = this.rollers.some((rock) =>
      Math.hypot(this.player.x - rock.x, this.player.y - rock.y) < this.player.radius + rock.radius + 2);
    const shadowHit = this.shadow.armed &&
      Math.hypot(this.player.x - this.shadow.x, this.player.y - this.shadow.y) < 20;
    if (ventHit || lavaHit || rollerHit || shadowHit) {
      this.lives -= 1;
      this.flash = 0.35;
      this.player.respawn(this.level.startPosition);
      this.shadow = { x: this.player.x, y: this.player.y, armed: false, angle: 0 };
      this.shadowWarningActive = false;
      this.audio.collision();
      this.burst(this.player.x, this.player.y, '#ff6848');
      const reason = lavaHit ? 'LAVA SURGE' : (rollerHit ? 'ROLLING BASALT' : (ventHit ? 'BASALT VENT' : 'TRAILING SHADOW'));
      if (this.lives <= 0) {
        this.finish('lost', reason);
      } else {
        this.showToast(lavaHit ? 'LAVA SURGE · SHIELD LOST' : (rollerHit ? 'ROLLING BASALT · SHIELD LOST' : (ventHit ? 'VENT STRIKE · SHIELD LOST' : 'SHADOW CONTACT · SHIELD LOST')));
      }
      return;
    }
    const cellsComplete = this.cells.every((cell) => cell.collected);
    const lanesComplete = this.collisionObjectives.every((objective) =>
      objective.progress >= objective.safeSeconds);
    if (cellsComplete && this.player.x > 722 && lanesComplete) {
      this.score += 500 + this.lives * 100;
      if (this.levelIndex === 0) {
        this.finish('level-clear');
      } else {
        this.finish('won');
      }
    } else if (cellsComplete && this.player.x > 722 && this.collisionAlertTimer === 0) {
      this.collisionAlertTimer = 1.2;
      this.collisionMessage = 'STABILIZE BOTH LANES BEFORE EXIT';
      this.showToast('HOLD BOTH BELTS IN THE SAFE ZONE');
    }
  }

  finish(state, reason = '') {
    if (this.state !== 'playing') return;
    this.state = state;
    this.resultReason = reason;
    this.audio.setConveyor(0, false);
    if (state === 'won' || state === 'level-clear') this.audio.victory();
    if (state === 'lost' || state === 'timeout') this.audio.gameOver();
    if (state === 'level-clear' && this.onLevelComplete) this.onLevelComplete(this.levelIndex);
    this.onStateChange(state);
  }

  showToast(message) {
    this.ui.toast.textContent = message;
    this.ui.toast.classList.add('visible');
    this.toastTimer = 1.7;
  }

  burst(x, y, color) {
    for (let i = 0; i < 12; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 95;
      this.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.45, color });
    }
  }

  updateParticles(dt) {
    this.particles = this.particles.filter((particle) => {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
      return particle.life > 0;
    });
  }

  updateHud() {
    const collected = this.cells.filter((cell) => cell.collected).length;
    const percent = this.rheostat.adjustment * 100;
    const activeStation = this.stations.find((station) => station.laneId === this.activeLaneId);
    this.ui.levelName.textContent = this.level.name;
    this.ui.levelNumber.innerHTML = `${String(this.levelIndex + 1).padStart(2, '0')} <small>/ 02</small>`;
    this.ui.score.textContent = String(this.score).padStart(6, '0');
    this.ui.lives.textContent = `${'◆ '.repeat(this.lives).trim()}${this.lives === 0 ? '—' : ''}`;
    this.ui.resistanceValue.innerHTML = `${String(this.resistance).padStart(2, '0')} <small>Ω</small>`;
    this.ui.resistancePercent.textContent = `${Math.round(this.rheostat.adjustment * 100)}%`;
    this.ui.activeLaneName.textContent = activeStation ? activeStation.label : 'MAIN LANE';
    this.ui.resistanceMeter.style.width = `${percent}%`;
    this.ui.resistanceTarget.style.left = `${((this.rheostat.target - 1) / 9) * 100}%`;
    this.ui.targetLabel.textContent = `TARGET ${String(this.rheostat.target).padStart(2, '0')} Ω`;
    this.ui.speedValue.innerHTML = `${this.state === 'playing' ? this.conveyorFactor.toFixed(1) : '0.0'} <small>×</small>`;
    this.ui.speedMeter.style.width = `${this.state === 'playing' ? (this.conveyorFactor / 1.42) * 100 : 0}%`;
    this.ui.motorPower.textContent = `${Math.round(this.rheostat.powerOutput * 100)}%`;
    this.ui.driveState.textContent = this.rheostat.operatingState === 'adjusting'
      ? 'TUNING'
      : (this.rheostat.targetMet ? 'TARGET LOCKED' : this.rheostat.operatingState.toUpperCase().replace('-', ' '));
    this.ui.resistanceBand.textContent = this.rheostat.resistanceBand;
    this.ui.resistanceBand.dataset.band = this.rheostat.bandCode;
    this.ui.dualLaneReadout.hidden = this.laneSystems.length < 2;
    if (this.laneSystems.length > 1) {
      const upper = this.getLaneSystem('upper').rheostat;
      const lower = this.getLaneSystem('lower').rheostat;
      this.ui.upperResistance.textContent = `${String(upper.level).padStart(2, '0')} Ω`;
      this.ui.upperSpeed.textContent = `${upper.conveyorSpeed.toFixed(1)}×`;
      this.ui.upperMotorState.textContent = `${Math.round(upper.powerOutput * 100)}% POWER · ${upper.operatingState.toUpperCase().replace('-', ' ')}`;
      this.ui.lowerResistance.textContent = `${String(lower.level).padStart(2, '0')} Ω`;
      this.ui.lowerSpeed.textContent = `${lower.conveyorSpeed.toFixed(1)}×`;
      this.ui.lowerMotorState.textContent = `${Math.round(lower.powerOutput * 100)}% POWER · ${lower.operatingState.toUpperCase().replace('-', ' ')}`;
      this.ui.upperSpeed.closest('.lane-speed-card').dataset.active = this.activeLaneId === 'upper' ? 'true' : 'false';
      this.ui.lowerSpeed.closest('.lane-speed-card').dataset.active = this.activeLaneId === 'lower' ? 'true' : 'false';
    }
    this.ui.objectiveCount.textContent = `EMBER CELLS ${collected} / ${this.level.requiredCells}`;
    this.ui.objectiveHelp.textContent = collected === this.level.requiredCells
      ? 'GATE OPEN · REACH THE EXIT'
      : (this.level.tutorial ? 'TUNE COIL · COLLECT CELLS · AVOID HAZARDS' : 'COLLECT CELLS TO OPEN THE GATE');
    const stableLanes = this.collisionObjectives.filter((objective) =>
      objective.progress >= objective.safeSeconds).length;
    this.ui.laneObjective.textContent = this.collisionObjectives.length
      ? `LANE STABILITY ${stableLanes} / ${this.collisionObjectives.length}`
      : 'TUTORIAL · LEARN THE FLOW';
    const seconds = Math.ceil(this.timeRemaining);
    this.ui.timeRemaining.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    this.ui.timeRemaining.dataset.urgent = seconds <= 15 ? 'true' : 'false';

    const shadowSeconds = Math.max(0, 3 - this.player.historyTime);
    const shadowDistance = Math.hypot(this.player.x - this.shadow.x, this.player.y - this.shadow.y);
    if (!this.shadow.armed) {
      this.ui.shadowStatus.textContent = `SHADOW TRACE IN ${shadowSeconds.toFixed(1)}S`;
      this.ui.shadowStatus.parentElement.dataset.status = shadowSeconds < 1 ? 'warning' : 'safe';
    } else {
      const proximity = shadowDistance < 65 ? 'DANGER' : (shadowDistance < 140 ? 'CLOSING' : 'TRAILING');
      this.ui.shadowStatus.textContent = `SHADOW ${proximity}`;
      this.ui.shadowStatus.parentElement.dataset.status = proximity === 'DANGER' ? 'danger' : (proximity === 'CLOSING' ? 'warning' : 'safe');
    }

    const activeVents = this.vents.filter((vent) => vent.erupting).length;
    const warningVents = this.vents.filter((vent) => vent.warning).length;
    const ventSummary = activeVents ? `${activeVents} ACTIVE` : (warningVents ? `${warningVents} WARNING` : 'ALL CLEAR');
    this.ui.ventStatus.textContent = `VENTS ${ventSummary} · ${this.vents.length} TOTAL`;
    this.ui.ventStatus.parentElement.dataset.status = activeVents ? 'danger' : (warningVents ? 'warning' : 'safe');

    const warning = this.getCollisionWarning();
    this.ui.collisionStatus.textContent = warning.message;
    this.ui.collisionStatus.parentElement.dataset.status = warning.level;
  }

  getCollisionWarning() {
    if (this.collisionAlertTimer > 0 && this.collisionMessage) {
      return { message: this.collisionMessage, level: 'warning' };
    }
    if (this.player.collidedWith) {
      const names = { cargo: 'CRATE BLOCKING ROUTE', rock: 'BASALT BLOCK', roller: 'ROLLING ROCK', vent: 'VENT RIM', station: 'RHEOSTAT ASSEMBLY' };
      return { message: names[this.player.collidedWith.kind] || 'OBSTACLE CONTACT', level: 'warning' };
    }
    if (this.lavaHazards.some((hazard) => hazard.active && pointHitsRect(this.player.x, this.player.y, 52, hazard))) {
      return { message: 'LAVA SURGE · KEEP CLEAR', level: 'danger' };
    }
    if (this.vents.some((vent) => (vent.warning || vent.erupting) &&
      Math.hypot(this.player.x - vent.x, this.player.y - vent.y) < vent.dangerRadius + 40)) {
      return { message: 'VENT ERUPTION ZONE', level: 'danger' };
    }
    if (this.rollers.some((rock) =>
      Math.hypot(this.player.x - rock.x, this.player.y - rock.y) < 70)) {
      return { message: 'ROLLING BASALT NEARBY', level: 'warning' };
    }
    if (this.collisionObjectives.some((objective) =>
      this.getLaneCollisionRisk(this.getLaneSystem(objective.laneId)) < 5)) {
      return { message: 'CARGO COLLISION RISK · TUNE COIL', level: 'warning' };
    }
    return { message: 'ROUTE CLEAR · COLLECT EMBERS', level: 'clear' };
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    this.drawBackground(ctx);
    this.drawTrack(ctx);
    for (const cargo of this.cargo) this.drawCargo(ctx, cargo);
    for (const hazard of this.lavaHazards) this.drawLavaHazard(ctx, hazard);
    for (const rock of this.rollers) this.drawRoller(ctx, rock);
    this.drawAtmosphere(ctx);
    for (const obstacle of this.obstacles) this.drawObstacle(ctx, obstacle);
    for (const barrier of this.barriers) this.drawBarrier(ctx, barrier);
    for (const station of this.stations) this.drawStation(ctx, station);
    this.drawExit(ctx);
    for (const vent of this.vents) this.drawVent(ctx, vent);
    this.drawVentParticles(ctx);
    for (const cell of this.cells) if (!cell.collected) this.drawCell(ctx, cell);
    this.drawShadow(ctx);
    this.player.draw(ctx, this.elapsed);
    this.drawParticles(ctx);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 75, 42, ${this.flash * 0.35})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  drawBackground(ctx) {
    const advanced = this.level.environment === 'deep-caldera';
    const wall = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    wall.addColorStop(0, advanced ? '#21151c' : '#17171d');
    wall.addColorStop(0.42, advanced ? '#3a201c' : '#29201d');
    wall.addColorStop(0.76, advanced ? '#301815' : '#211916');
    wall.addColorStop(1, '#100f13');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const glow = ctx.createRadialGradient(advanced ? 510 : 410, 340, 20, advanced ? 510 : 410, 340, 430);
    glow.addColorStop(0, advanced ? 'rgba(255, 91, 37, .22)' : 'rgba(255, 103, 42, .16)');
    glow.addColorStop(0.58, advanced ? 'rgba(196, 50, 34, .08)' : 'rgba(194, 67, 34, .055)');
    glow.addColorStop(1, 'rgba(8, 7, 11, .38)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 98, WIDTH, HEIGHT - 98);

    this.drawRockLayer(ctx);
    this.drawLavaChannel(ctx);
    this.drawCracks(ctx);
    if (advanced) this.drawCalderaWalls(ctx);

    ctx.fillStyle = 'rgba(16, 15, 19, .94)';
    ctx.fillRect(0, 0, WIDTH, 101);
    ctx.fillStyle = '#c47a50';
    ctx.font = '10px monospace';
    ctx.fillText(`MAGMA TRANSIT // ${this.levelIndex === 0 ? 'BASALT CAUSEWAY' : 'FURNACE RUN'}`, 34, 30);
    ctx.fillStyle = '#958981';
    ctx.font = '9px monospace';
    ctx.fillText('TUNNEL TEMPERATURE: CRITICAL', 34, 48);
    ctx.fillStyle = '#ff7042';
    ctx.fillRect(34, 62, 42, 2);
    ctx.fillStyle = '#4c3933';
    ctx.fillRect(76, 62, 690, 2);

    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 99, WIDTH, 17);
    ctx.fillStyle = '#342923';
    ctx.fillRect(0, 112, WIDTH, 4);
    ctx.fillStyle = '#f3743b';
    ctx.fillRect(0, 112, WIDTH, 1);
    ctx.fillStyle = '#0a090d';
    ctx.fillRect(0, 478, WIDTH, 22);
  }

  drawRockLayer(ctx) {
    ctx.save();
    const ridges = [
      [[0, 116], [0, 93], [32, 99], [52, 86], [76, 104], [104, 96], [128, 119], [172, 125], [215, 115], [267, 130], [323, 121], [365, 131], [421, 116], [472, 124], [518, 108], [562, 121], [603, 103], [648, 117], [693, 100], [733, 117], [775, 91], [800, 102], [800, 137], [0, 137]],
      [[0, 430], [0, 449], [27, 444], [46, 461], [76, 447], [110, 454], [150, 437], [196, 447], [242, 436], [290, 448], [334, 433], [380, 445], [427, 432], [475, 448], [518, 437], [565, 451], [609, 434], [653, 449], [698, 435], [742, 447], [780, 433], [800, 440], [800, 469], [0, 469]]
    ];
    for (let index = 0; index < ridges.length; index += 1) {
      ctx.fillStyle = index === 0 ? '#29252b' : '#30251f';
      ctx.beginPath();
      ridges[index].forEach(([x, y], point) => point ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = index === 0 ? '#454047' : '#4b3329';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const ceilingChunks = [
      [52, 117, 41, 12], [173, 122, 54, 9], [326, 119, 38, 13],
      [482, 116, 52, 11], [648, 115, 43, 13], [747, 119, 35, 10]
    ];
    for (const [x, y, width, height] of ceilingChunks) {
      ctx.fillStyle = '#3a343b';
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = '#4e3b34';
      ctx.fillRect(x + 4, y, width - 8, 2);
    }

    const stalactites = [[92, 130, 22], [274, 128, 14], [533, 129, 25], [704, 127, 17]];
    for (const [x, y, length] of stalactites) {
      ctx.fillStyle = '#29252b';
      ctx.beginPath();
      ctx.moveTo(x - 9, y);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x + 2, y + length);
      ctx.lineTo(x - 3, y + length - 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#68402f';
      ctx.fillRect(x - 1, y + length - 3, 2, 4);
    }
    ctx.restore();
  }

  drawLavaChannel(ctx) {
    const ctx2 = ctx;
    const time = this.reducedMotion ? 0 : this.elapsed;
    const wave = Math.sin(time * 2.2) * 3;
    ctx2.save();
    ctx2.beginPath();
    ctx2.moveTo(0, 463);
    ctx2.lineTo(0, 451);
    ctx2.lineTo(68, 457 + wave);
    ctx2.lineTo(144, 453 - wave * 0.4);
    ctx2.lineTo(225, 461 + wave * 0.5);
    ctx2.lineTo(314, 454);
    ctx2.lineTo(394, 460 - wave * 0.6);
    ctx2.lineTo(480, 452 + wave * 0.3);
    ctx2.lineTo(571, 460);
    ctx2.lineTo(656, 453 - wave * 0.5);
    ctx2.lineTo(736, 459 + wave * 0.7);
    ctx2.lineTo(800, 451);
    ctx2.lineTo(800, 490);
    ctx2.lineTo(0, 490);
    ctx2.closePath();
    ctx2.fillStyle = '#301c18';
    ctx2.fill();
    ctx2.beginPath();
    ctx2.moveTo(0, 465);
    ctx2.lineTo(80, 460 + wave);
    ctx2.lineTo(158, 465 - wave * 0.4);
    ctx2.lineTo(245, 460 + wave * 0.5);
    ctx2.lineTo(330, 466);
    ctx2.lineTo(420, 459 - wave * 0.6);
    ctx2.lineTo(505, 465 + wave * 0.3);
    ctx2.lineTo(594, 460);
    ctx2.lineTo(680, 465 - wave * 0.5);
    ctx2.lineTo(800, 460 + wave * 0.7);
    ctx2.lineTo(800, 490);
    ctx2.lineTo(0, 490);
    ctx2.closePath();
    ctx2.fillStyle = '#a93d20';
    ctx2.fill();
    ctx2.fillStyle = '#ff7138';
    const shimmer = (time * 52) % 900;
    for (let index = -1; index < 9; index += 1) {
      const x = index * 110 + shimmer;
      ctx2.fillRect(x, 472 + Math.sin(time * 3 + index) * 2, 34, 2);
      ctx2.fillRect(x + 45, 480 + Math.sin(time * 2 + index) * 2, 16, 1);
    }
    ctx2.fillStyle = '#55403a';
    for (let x = 12; x < WIDTH; x += 61) {
      ctx2.fillRect(x, 450 + Math.sin(x) * 5, 28, 4);
      ctx2.fillStyle = '#342b30';
      ctx2.fillRect(x + 5, 446 + Math.sin(x) * 5, 15, 4);
      ctx2.fillStyle = '#55403a';
    }
    ctx2.strokeStyle = '#ff8b45';
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    ctx2.moveTo(0, 462);
    ctx2.lineTo(80, 457 + wave);
    ctx2.lineTo(158, 462 - wave * 0.4);
    ctx2.lineTo(245, 457 + wave * 0.5);
    ctx2.lineTo(330, 463);
    ctx2.lineTo(420, 456 - wave * 0.6);
    ctx2.lineTo(505, 462 + wave * 0.3);
    ctx2.lineTo(594, 457);
    ctx2.lineTo(680, 462 - wave * 0.5);
    ctx2.lineTo(800, 457 + wave * 0.7);
    ctx2.stroke();
    ctx2.restore();
  }

  drawCracks(ctx) {
    const cracks = [
      [[62, 151], [71, 166], [67, 178], [79, 190]],
      [[708, 148], [695, 165], [702, 181], [690, 197]],
      [[116, 410], [127, 395], [122, 383], [136, 369]],
      [[661, 413], [649, 399], [654, 386], [641, 370]],
      [[376, 126], [383, 139], [377, 151]]
    ];
    ctx.save();
    for (const crack of cracks) {
      ctx.beginPath();
      crack.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.strokeStyle = 'rgba(255, 88, 39, .22)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = '#f26a36';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = '#ffc06a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCalderaWalls(ctx) {
    ctx.save();
    for (const side of [0, 1]) {
      ctx.save();
      if (side) {
        ctx.translate(WIDTH, 0);
        ctx.scale(-1, 1);
      }
      ctx.fillStyle = 'rgba(14, 11, 16, .64)';
      ctx.beginPath();
      ctx.moveTo(0, 118);
      ctx.lineTo(39, 132);
      ctx.lineTo(28, 173);
      ctx.lineTo(46, 209);
      ctx.lineTo(25, 253);
      ctx.lineTo(42, 295);
      ctx.lineTo(19, 340);
      ctx.lineTo(38, 390);
      ctx.lineTo(15, 452);
      ctx.lineTo(0, 460);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 82, 35, .6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(18, 156);
      ctx.lineTo(29, 184);
      ctx.lineTo(17, 213);
      ctx.lineTo(32, 242);
      ctx.lineTo(16, 271);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 178, 78, .7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(18, 156);
      ctx.lineTo(29, 184);
      ctx.lineTo(17, 213);
      ctx.stroke();
      ctx.fillStyle = '#4b2d27';
      for (let y = 145; y < 430; y += 42) {
        ctx.fillRect(4, y, 22, 7);
        ctx.fillStyle = '#785044';
        ctx.fillRect(7, y, 16, 2);
        ctx.fillStyle = '#4b2d27';
      }
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(255, 98, 43, .14)';
    ctx.fillRect(0, 117, WIDTH, 2);
    ctx.fillRect(0, 428, WIDTH, 3);
    ctx.restore();
  }

  updateAtmosphere(dt) {
    if (this.reducedMotion) return;
    for (const mote of this.ambientSmoke) {
      mote.y -= mote.drift * dt;
      mote.x += Math.sin(this.elapsed * 0.7 + mote.phase) * dt * 5;
      if (mote.y < 130) {
        mote.y = 435;
        mote.x = (mote.x + 113) % WIDTH;
      }
    }
  }

  drawAtmosphere(ctx) {
    if (this.reducedMotion) return;
    ctx.save();
    for (const mote of this.ambientSmoke) {
      const flicker = 0.035 + (Math.sin(this.elapsed * 1.4 + mote.phase) + 1) * 0.018;
      ctx.fillStyle = `rgba(204, 177, 158, ${flicker})`;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.size, 0, Math.PI * 2);
      ctx.fill();
    }
    const haze = ctx.createLinearGradient(0, 210, 0, 430);
    haze.addColorStop(0, 'rgba(82, 54, 48, 0)');
    haze.addColorStop(0.55, `rgba(126, 67, 47, ${0.025 + Math.sin(this.elapsed) * 0.008})`);
    haze.addColorStop(1, 'rgba(82, 54, 48, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 190, WIDTH, 260);
    ctx.restore();
  }

  drawTrack(ctx) {
    ctx.save();
    for (const belt of this.laneSystems) {
      const { y, direction, width, height } = belt;
      const top = y - height / 2;
      const beltSpeed = belt.rheostat.conveyorSpeed;
      const beltPhase = (this.elapsed * beltSpeed * 30 * direction) % 32;
      ctx.fillStyle = '#14151a';
      ctx.fillRect(38, top, width, height);
      ctx.fillStyle = '#50403a';
      ctx.fillRect(38, top, width, 3);
      ctx.fillStyle = '#382e30';
      ctx.fillRect(38, top + height - 5, width, 3);
      ctx.fillStyle = '#26262a';
      for (let x = 40 - beltPhase; x < 760; x += 32) {
        ctx.fillRect(x, top + 4, 17, height - 10);
        ctx.fillStyle = '#655046';
        ctx.fillRect(x + 2, top + 4, 12, 2);
        ctx.fillStyle = '#a06b49';
        ctx.beginPath();
        const arrowX = x + 7;
        ctx.moveTo(arrowX - 2 * direction, y - 3);
        ctx.lineTo(arrowX + 2 * direction, y);
        ctx.lineTo(arrowX - 2 * direction, y + 3);
        ctx.strokeStyle = '#a06b49';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = '#f2763d';
      ctx.fillRect(43, y - 1, 3, 3);
      ctx.fillRect(754, y - 1, 3, 3);
    }
    ctx.strokeStyle = 'rgba(255, 144, 74, .11)';
    ctx.setLineDash([2, 16]);
    ctx.strokeRect(39, 160, 722, 250);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(208, 92, 52, .035)';
    ctx.fillRect(41, 160, 718, 250);
    ctx.restore();
  }

  drawBarrier(ctx, barrier) {
    const { x, y, width, height } = barrier;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, .45)';
    ctx.fillRect(x - width / 2 + 5, y - height / 2 + 5, width, height);
    ctx.fillStyle = '#211e25';
    ctx.fillRect(x - width / 2, y - height / 2, width, height);
    ctx.fillStyle = '#484147';
    ctx.fillRect(x - width / 2, y - height / 2, width, 5);
    ctx.fillStyle = '#342d31';
    for (let offset = 8; offset < height; offset += 16) {
      ctx.fillRect(x - width / 2 + 2, y - height / 2 + offset, width - 4, 3);
    }
    ctx.fillStyle = '#f1733d';
    ctx.fillRect(x - 1, y - height / 2 + 17, 2, Math.min(20, height - 18));
    ctx.fillStyle = '#ffbd6b';
    ctx.fillRect(x - 1, y - height / 2 + 20, 1, Math.min(11, height - 21));
    ctx.restore();
  }

  drawObstacle(ctx, obstacle) {
    const { x, y, width, height } = obstacle;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, .45)';
    ctx.fillRect(x - width / 2 + 5, y - height / 2 + 6, width, height);
    ctx.fillStyle = '#28272d';
    ctx.fillRect(x - width / 2, y - height / 2 + 4, width, height - 4);
    ctx.fillStyle = '#4a4244';
    ctx.fillRect(x - width / 2 + 4, y - height / 2, width - 8, 5);
    ctx.fillStyle = '#38363d';
    ctx.fillRect(x - width / 2 + 2, y - height / 2 + 5, width - 4, 4);
    ctx.fillStyle = '#9b4931';
    ctx.fillRect(x + width / 2 - 7, y + height / 2 - 5, 4, 2);
    ctx.fillStyle = '#f4793c';
    ctx.fillRect(x + width / 2 - 5, y + height / 2 - 4, 2, 1);
    ctx.restore();
  }

  drawCargo(ctx, cargo) {
    const { x, y, width, height } = cargo;
    ctx.save();
    if (cargo.warningTimer > 0) {
      ctx.fillStyle = `rgba(255, 80, 46, ${0.1 + Math.sin(this.elapsed * 24) * 0.06})`;
      ctx.fillRect(x - width / 2 - 5, y - height / 2 - 5, width + 10, height + 10);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, .35)';
    ctx.fillRect(x - width / 2 + 3, y - height / 2 + 4, width, height);
    ctx.fillStyle = '#303137';
    ctx.fillRect(x - width / 2, y - height / 2, width, height - 2);
    ctx.fillStyle = '#5c514b';
    ctx.fillRect(x - width / 2 + 2, y - height / 2, width - 4, 3);
    ctx.fillStyle = '#b26a43';
    ctx.fillRect(x - width / 2 + 4, y - 1, width - 8, 2);
    ctx.fillStyle = '#f6ad61';
    ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillStyle = '#191a1e';
    ctx.fillRect(x - width / 2 + 3, y + height / 2 - 3, 4, 3);
    ctx.fillRect(x + width / 2 - 7, y + height / 2 - 3, 4, 3);
    ctx.restore();
  }

  drawRoller(ctx, rock) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(this.elapsed * rock.direction * 1.8);
    ctx.fillStyle = 'rgba(255, 100, 45, .16)';
    ctx.beginPath();
    ctx.arc(0, 0, rock.radius + 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#29272c';
    ctx.strokeStyle = '#645047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let index = 0; index < 8; index += 1) {
      const angle = index * Math.PI / 4;
      const radius = rock.radius * (index % 2 === 0 ? 1 : 0.76);
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#f1733d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-2, -rock.radius + 4);
    ctx.lineTo(3, -2);
    ctx.lineTo(-3, 2);
    ctx.lineTo(2, rock.radius - 3);
    ctx.stroke();
    ctx.restore();
  }

  drawLavaHazard(ctx, hazard) {
    const { x, y, width, height } = hazard;
    const alpha = hazard.active ? 0.9 : hazard.warning ? 0.55 + Math.sin(this.elapsed * 18) * 0.22 : 0.22;
    ctx.save();
    ctx.fillStyle = `rgba(255, 76, 35, ${hazard.active ? 0.16 : 0.05})`;
    ctx.fillRect(x - width / 2 - 7, y - height / 2 - 7, width + 14, height + 14);
    ctx.fillStyle = '#141217';
    ctx.fillRect(x - width / 2, y - height / 2, width, height);
    ctx.fillStyle = `rgba(255, 76, 35, ${alpha})`;
    ctx.fillRect(x - width / 2 + 4, y - 2, width - 8, 4);
    ctx.fillStyle = hazard.active ? '#ffc06c' : '#c55534';
    for (let index = 0; index < 5; index += 1) {
      const crackX = x - width / 2 + 10 + index * ((width - 20) / 4);
      ctx.fillRect(crackX, y - height / 2 + 3, 2, height - 6);
      ctx.fillRect(crackX - 3, y - 1 + Math.sin(this.elapsed * 5 + index) * 2, 8, 2);
    }
    ctx.strokeStyle = hazard.warning || hazard.active ? `rgba(255, 176, 90, ${alpha})` : '#553229';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - width / 2, y - height / 2, width, height);
    if (hazard.warning || hazard.active) {
      ctx.fillStyle = hazard.active ? '#ffd48b' : '#ffab65';
      ctx.font = '7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(hazard.active ? 'LAVA SURGE' : 'LAVA WARNING', x, y - height / 2 - 5);
    }
    ctx.restore();
  }

  drawStation(ctx, station) {
    const { x, y } = station;
    const nearby = Math.hypot(this.player.x - x, this.player.y - y) < 95;
    this.getLaneSystem(station.laneId).rheostat.draw(ctx, x, y, this.elapsed, nearby, station.label);
  }

  drawExit(ctx) {
    const open = this.cells.every((cell) => cell.collected);
    ctx.save();
    ctx.fillStyle = open ? 'rgba(255, 128, 62, .2)' : 'rgba(75, 65, 64, .25)';
    ctx.fillRect(735, 177, 29, 190);
    ctx.strokeStyle = open ? '#ff8b51' : '#635956';
    ctx.lineWidth = 2;
    ctx.strokeRect(735, 177, 29, 190);
    for (let y = 186; y < 360; y += 17) {
      ctx.beginPath(); ctx.moveTo(738, y); ctx.lineTo(761, y); ctx.stroke();
    }
    ctx.fillStyle = open ? '#ffc06f' : '#958a83';
    ctx.font = '8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(open ? 'EXIT' : 'LOCKED', 749, 386);
    ctx.restore();
  }

  drawVent(ctx, vent) {
    ctx.save();
    const pulse = (Math.sin(this.elapsed * 3 + vent.phase) + 1) / 2;
    const warningPulse = (Math.sin(this.elapsed * 17 + vent.phase) + 1) / 2;
    if (vent.warning || vent.erupting) {
      ctx.strokeStyle = vent.erupting
        ? `rgba(255, 94, 44, ${0.42 + pulse * 0.3})`
        : `rgba(255, 179, 84, ${0.3 + warningPulse * 0.45})`;
      ctx.lineWidth = vent.erupting ? 2 : 1;
      ctx.setLineDash(vent.warning ? [3, 4] : []);
      ctx.beginPath();
      ctx.arc(vent.x, vent.y, vent.dangerRadius + (vent.erupting ? pulse * 5 : warningPulse * 2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = '#171316';
    ctx.beginPath(); ctx.ellipse(vent.x, vent.y, 23, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = vent.erupting ? '#ff7042' : vent.warning ? '#ffba69' : `rgba(199, 110, 67, ${0.35 + pulse * 0.35})`;
    ctx.lineWidth = vent.erupting ? 3 : 1.5;
    ctx.beginPath(); ctx.ellipse(vent.x, vent.y, 25, 17, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = vent.erupting ? `rgba(255, 91, 40, ${0.3 + pulse * 0.2})` : '#34221d';
    ctx.beginPath(); ctx.ellipse(vent.x, vent.y, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
    if (vent.erupting) {
      const plumeHeight = 24 + pulse * 16;
      const plume = ctx.createLinearGradient(vent.x, vent.y - plumeHeight, vent.x, vent.y - 5);
      plume.addColorStop(0, 'rgba(255, 95, 43, 0)');
      plume.addColorStop(0.55, `rgba(255, 113, 43, ${0.45 + pulse * 0.25})`);
      plume.addColorStop(1, '#ffc06c');
      ctx.fillStyle = plume;
      ctx.beginPath();
      ctx.moveTo(vent.x - 12, vent.y - 8);
      ctx.lineTo(vent.x - 8 + Math.sin(this.elapsed * 13) * 3, vent.y - plumeHeight);
      ctx.lineTo(vent.x, vent.y - plumeHeight * 0.62);
      ctx.lineTo(vent.x + 5 + Math.cos(this.elapsed * 11) * 3, vent.y - plumeHeight - 4);
      ctx.lineTo(vent.x + 13, vent.y - 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 118, 52, ${0.4 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(vent.x, vent.y, vent.dangerRadius + pulse * 5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffcf83';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ERUPT', vent.x, vent.y - vent.dangerRadius - 8);
    } else if (vent.warning) {
      ctx.fillStyle = '#ffd18a';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('VENT WARNING', vent.x, vent.y - vent.dangerRadius - 6);
    }
    ctx.restore();
  }

  drawVentParticles(ctx) {
    ctx.save();
    for (const particle of this.ventParticles) {
      const alpha = clamp(particle.life / particle.maxLife, 0, 1);
      if (particle.ember) {
        ctx.fillStyle = `rgba(255, ${Math.floor(113 + alpha * 105)}, 61, ${alpha})`;
      } else {
        ctx.fillStyle = `rgba(128, 113, 109, ${alpha * 0.32})`;
      }
      const size = particle.size * (particle.ember ? 1 : 0.65 + (1 - alpha));
      ctx.fillRect(Math.round(particle.x), Math.round(particle.y), size, size);
    }
    ctx.restore();
  }

  drawCell(ctx, cell) {
    ctx.save();
    const pulse = 1 + Math.sin(this.elapsed * 5 + cell.x) * 0.12;
    ctx.translate(cell.x, cell.y);
    ctx.rotate(this.elapsed * 0.8);
    ctx.fillStyle = 'rgba(255, 186, 98, .13)';
    ctx.beginPath(); ctx.arc(0, 0, 17 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffc66f';
    ctx.strokeStyle = '#fff0bb';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, -2); ctx.lineTo(5, 7); ctx.lineTo(-5, 7); ctx.lineTo(-7, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawShadow(ctx) {
    const danger = Math.hypot(this.player.x - this.shadow.x, this.player.y - this.shadow.y);
    const pulse = (Math.sin(this.elapsed * 7) + 1) / 2;
    const radius = 31 + pulse * 7;
    ctx.save();
    ctx.globalAlpha = this.shadow.armed ? 0.9 : 0.38;
    const gradient = ctx.createRadialGradient(this.shadow.x, this.shadow.y, 2, this.shadow.x, this.shadow.y, radius);
    gradient.addColorStop(0, `rgba(7, 4, 12, ${0.88 + pulse * 0.08})`);
    gradient.addColorStop(0.55, `rgba(62, 18, 53, ${0.36 + pulse * 0.12})`);
    gradient.addColorStop(0.8, `rgba(238, 57, 86, ${0.16 + pulse * 0.12})`);
    gradient.addColorStop(1, 'rgba(9, 6, 12, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.arc(this.shadow.x, this.shadow.y, radius, 0, Math.PI * 2); ctx.fill();

    ctx.translate(this.shadow.x, this.shadow.y);
    ctx.rotate(this.shadow.angle);
    ctx.fillStyle = 'rgba(8, 5, 13, .94)';
    ctx.beginPath();
    ctx.moveTo(-16, -5);
    ctx.quadraticCurveTo(-8, -15, 5, -9);
    ctx.lineTo(13, -4);
    ctx.lineTo(17, 0);
    ctx.lineTo(11, 6);
    ctx.quadraticCurveTo(-4, 13, -15, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(232, 65, 103, ${0.45 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ff5b83';
    ctx.fillRect(6, -4, 3, 2);
    ctx.fillRect(6, 2, 3, 2);
    ctx.strokeStyle = `rgba(193, 64, 124, ${0.2 + pulse * 0.2})`;
    ctx.lineWidth = 2;
    for (let index = 0; index < 3; index += 1) {
      ctx.beginPath();
      ctx.ellipse(-11 - index * 6, 0, 5, 2 + index, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    if (this.shadow.armed && danger < 145) {
      ctx.save();
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255, 104, 132, ${0.65 + pulse * 0.35})`;
      ctx.fillText('SHADOW CLOSING', this.shadow.x, this.shadow.y - 27);
      ctx.restore();
    } else if (!this.shadow.armed && this.state === 'playing') {
      ctx.save();
      ctx.font = '7px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = `rgba(212, 123, 175, ${0.38 + pulse * 0.18})`;
      ctx.fillText('3 SEC TRAIL', 34, this.shadow.y - 21);
      ctx.restore();
    }
  }

  drawParticles(ctx) {
    for (const particle of this.particles) {
      ctx.globalAlpha = clamp(particle.life / 0.45, 0, 1);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, 3, 3);
    }
    ctx.globalAlpha = 1;
  }
}

function pointHitsRect(x, y, radius, rect) {
  const nearestX = clamp(x, rect.x - rect.width / 2, rect.x + rect.width / 2);
  const nearestY = clamp(y, rect.y - rect.height / 2, rect.y + rect.height / 2);
  return Math.hypot(x - nearestX, y - nearestY) < radius;
}
