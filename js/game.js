import { LEVELS } from './levels.js';
import { Player, clamp } from './player.js';

const WIDTH = 800;
const HEIGHT = 500;
const FIELD = { left: 30, right: 770, top: 112, bottom: 470 };
const RESISTANCE_MIN = 1;
const RESISTANCE_MAX = 10;

export class Game {
  constructor(canvas, ui, onStateChange) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui;
    this.onStateChange = onStateChange;
    this.state = 'ready';
    this.score = 0;
    this.lives = 3;
    this.levelIndex = 0;
    this.resistance = 4;
    this.player = new Player(75, 285);
    this.shadow = { x: 12, y: 285 };
    this.elapsed = 0;
    this.flash = 0;
    this.toastTimer = 0;
    this.particles = [];
    this.setLevel(0);
    this.updateHud();
  }

  get level() { return LEVELS[this.levelIndex]; }
  get conveyorFactor() { return 1.42 - (this.resistance - 1) * 0.065; }

  setLevel(index) {
    this.levelIndex = index;
    this.cells = this.level.cells.map((cell) => ({ ...cell, collected: false }));
    this.vents = this.level.vents.map((vent) => ({ ...vent, phase: vent.phase, erupting: false }));
    this.elapsed = 0;
    this.player.respawn();
    this.shadow = { x: 12, y: this.player.y };
    this.resistance = this.level.targetResistance;
  }

  start() {
    if (this.state === 'playing') return;
    if (this.state === 'won' || this.state === 'lost') {
      this.score = 0;
      this.lives = 3;
      this.setLevel(0);
    }
    this.state = 'playing';
    this.onStateChange(this.state);
    this.updateHud();
  }

  tune(direction) {
    if (this.state !== 'playing') return;
    const distance = Math.hypot(this.player.x - this.level.station.x, this.player.y - this.level.station.y);
    if (distance > 95) {
      this.showToast('MOVE CLOSER TO THE RHEOSTAT');
      return;
    }
    this.resistance = clamp(this.resistance + direction, RESISTANCE_MIN, RESISTANCE_MAX);
    this.updateHud();
    if (this.resistance === this.level.targetResistance) this.showToast('RESISTANCE LOCKED · DRIVE OPTIMAL');
  }

  update(dt, input) {
    this.elapsed += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.toastTimer = Math.max(0, this.toastTimer - dt);
    if (this.toastTimer === 0) this.ui.toast.classList.remove('visible');
    if (this.state !== 'playing') return;

    this.player.update(dt, input, this.conveyorFactor);
    const speed = this.level.shadowSpeed * (this.resistance === this.level.targetResistance ? 0.7 : 1.25);
    const dx = this.player.x - this.shadow.x;
    const dy = this.player.y - this.shadow.y;
    const distance = Math.hypot(dx, dy) || 1;
    this.shadow.x += dx / distance * Math.min(distance, speed * dt);
    this.shadow.y += dy / distance * Math.min(distance, speed * dt);

    this.updateVents(dt);
    this.checkCells();
    this.checkCollisions();
    this.updateParticles(dt);
    this.updateHud();
  }

  updateVents(dt) {
    for (const vent of this.vents) {
      vent.phase += dt;
      const cyclePosition = vent.phase % this.level.ventCycle;
      vent.erupting = cyclePosition > this.level.ventCycle * 0.67 &&
        cyclePosition < this.level.ventCycle * 0.89;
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

  checkCollisions() {
    if (this.player.invulnerable > 0) return;
    const ventHit = this.vents.some((vent) => vent.erupting &&
      Math.hypot(this.player.x - vent.x, this.player.y - vent.y) < 33);
    const shadowHit = Math.hypot(this.player.x - this.shadow.x, this.player.y - this.shadow.y) < 20;
    if (ventHit || shadowHit) {
      this.lives -= 1;
      this.flash = 0.35;
      this.player.respawn();
      this.burst(75, 285, '#ff6848');
      if (this.lives <= 0) {
        this.finish('lost');
      } else {
        this.showToast(ventHit ? 'VENT STRIKE · SHIELD LOST' : 'SHADOW CONTACT · SHIELD LOST');
      }
      return;
    }
    if (this.cells.every((cell) => cell.collected) && this.player.x > 722) {
      this.score += 500 + this.lives * 100;
      if (this.levelIndex + 1 < LEVELS.length) {
        this.setLevel(this.levelIndex + 1);
        this.showToast('SECTOR CLEAR · FURNACE RUN AHEAD');
      } else {
        this.finish('won');
      }
    }
  }

  finish(state) {
    this.state = state;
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
    const percent = ((this.resistance - RESISTANCE_MIN) / (RESISTANCE_MAX - RESISTANCE_MIN)) * 100;
    this.ui.levelName.textContent = this.level.name;
    this.ui.levelNumber.innerHTML = `${String(this.levelIndex + 1).padStart(2, '0')} <small>/ 02</small>`;
    this.ui.score.textContent = String(this.score).padStart(6, '0');
    this.ui.lives.textContent = `${'◆ '.repeat(this.lives).trim()}${this.lives === 0 ? '—' : ''}`;
    this.ui.resistanceValue.innerHTML = `${String(this.resistance).padStart(2, '0')} <small>Ω</small>`;
    this.ui.resistanceMeter.style.width = `${percent}%`;
    this.ui.resistanceTarget.style.left = `${((this.level.targetResistance - 1) / 9) * 100}%`;
    this.ui.targetLabel.textContent = `TARGET ${String(this.level.targetResistance).padStart(2, '0')} Ω`;
    this.ui.speedValue.innerHTML = `${this.state === 'playing' ? this.conveyorFactor.toFixed(1) : '0.0'} <small>×</small>`;
    this.ui.speedMeter.style.width = `${this.state === 'playing' ? (this.conveyorFactor / 1.42) * 100 : 0}%`;
    this.ui.driveState.textContent = this.resistance === this.level.targetResistance ? 'OPTIMAL' : 'UNSTABLE';
    this.ui.objectiveCount.textContent = `EMBER CELLS ${collected} / ${this.level.requiredCells}`;
    this.ui.objectiveHelp.textContent = collected === this.level.requiredCells ? 'GATE OPEN · REACH THE EXIT' : 'COLLECT CELLS TO OPEN THE GATE';
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    this.drawBackground(ctx);
    this.drawTrack(ctx);
    this.drawStation(ctx);
    this.drawExit(ctx);
    for (const vent of this.vents) this.drawVent(ctx, vent);
    for (const cell of this.cells) if (!cell.collected) this.drawCell(ctx, cell);
    this.drawShadow(ctx);
    this.drawPlayer(ctx);
    this.drawParticles(ctx);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 75, 42, ${this.flash * 0.35})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  drawBackground(ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, '#1b191e');
    gradient.addColorStop(1, '#211914');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 194, 123, 0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= WIDTH; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 105); ctx.lineTo(x, HEIGHT); ctx.stroke();
    }
    for (let y = 112; y < HEIGHT; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WIDTH, y); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#17151a';
    ctx.fillRect(0, 0, WIDTH, 102);
    ctx.fillStyle = '#8f4937';
    ctx.font = '10px monospace';
    ctx.fillText('THERMAL TRANSIT // ZONE 01', 34, 30);
    ctx.fillStyle = '#796d72';
    ctx.font = '9px monospace';
    ctx.fillText('KEEP MOVING. KEEP THE COIL IN PHASE.', 34, 48);
    ctx.fillStyle = '#c76c49';
    ctx.fillRect(34, 62, 42, 2);
    ctx.fillStyle = '#423138';
    ctx.fillRect(76, 62, 690, 2);
    ctx.fillStyle = '#17151a';
    ctx.fillRect(0, 103, WIDTH, 9);
    ctx.fillStyle = '#6f5347';
    ctx.fillRect(0, 110, WIDTH, 2);
    ctx.fillStyle = '#4c3933';
    ctx.fillRect(0, 468, WIDTH, 2);
    ctx.fillStyle = '#151318';
    ctx.fillRect(0, 470, WIDTH, 30);
  }

  drawTrack(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 115, 59, .035)';
    ctx.fillRect(36, FIELD.top + 4, FIELD.right - FIELD.left - 12, FIELD.bottom - FIELD.top - 8);
    ctx.strokeStyle = 'rgba(244, 182, 95, .15)';
    ctx.setLineDash([3, 10]);
    ctx.lineWidth = 1;
    ctx.strokeRect(38, 120, 724, 340);
    ctx.setLineDash([]);
    const phase = (this.elapsed * this.conveyorFactor * 19) % 46;
    ctx.strokeStyle = 'rgba(255, 139, 75, .09)';
    for (let x = 45 - phase; x < 760; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, 125);
      ctx.lineTo(x + 24, 125);
      ctx.moveTo(x, 455);
      ctx.lineTo(x + 24, 455);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawStation(ctx) {
    const { x, y } = this.level.station;
    const nearby = Math.hypot(this.player.x - x, this.player.y - y) < 95;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = nearby ? 'rgba(255, 136, 74, .16)' : 'rgba(243, 176, 93, .08)';
    ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = nearby ? '#fc8b55' : '#806047';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#d7a162';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 19, this.elapsed, this.elapsed + Math.PI * 1.7); ctx.stroke();
    ctx.fillStyle = '#2c211d';
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9c59';
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.font = '8px monospace';
    ctx.fillStyle = '#d6a17b';
    ctx.textAlign = 'center';
    ctx.fillText('BASALT RHEOSTAT', 0, 51);
    if (nearby && this.state === 'playing') {
      ctx.fillStyle = '#fff0d6';
      ctx.fillText('Q / E  TUNE', 0, -41);
    }
    ctx.restore();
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
    ctx.fillStyle = '#171316';
    ctx.beginPath(); ctx.ellipse(vent.x, vent.y, 23, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = vent.erupting ? '#ff7042' : `rgba(199, 110, 67, ${0.35 + pulse * 0.35})`;
    ctx.lineWidth = vent.erupting ? 3 : 1.5;
    ctx.beginPath(); ctx.ellipse(vent.x, vent.y, 25, 17, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = vent.erupting ? `rgba(255, 91, 40, ${0.3 + pulse * 0.2})` : '#34221d';
    ctx.beginPath(); ctx.ellipse(vent.x, vent.y, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
    if (vent.erupting) {
      ctx.strokeStyle = `rgba(255, 118, 52, ${0.4 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(vent.x, vent.y, 34 + pulse * 7, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffcf83';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ERUPT', vent.x, vent.y - 30);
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
    ctx.save();
    ctx.globalAlpha = 0.76;
    const gradient = ctx.createRadialGradient(this.shadow.x, this.shadow.y, 2, this.shadow.x, this.shadow.y, 40);
    gradient.addColorStop(0, 'rgba(5, 3, 8, .8)');
    gradient.addColorStop(1, 'rgba(9, 6, 12, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.arc(this.shadow.x, this.shadow.y, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(10, 7, 14, .8)';
    ctx.beginPath(); ctx.ellipse(this.shadow.x, this.shadow.y, 14, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawPlayer(ctx) {
    if (this.player.invulnerable > 0 && Math.floor(this.elapsed * 12) % 2 === 0) return;
    const { x, y } = this.player;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 100, 54, .23)';
    ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fa7549';
    ctx.strokeStyle = '#ffd098';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, this.player.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff2d1';
    ctx.beginPath(); ctx.arc(x + 3, y - 2, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffad65';
    ctx.beginPath(); ctx.ellipse(x - 1, y + 9, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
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
