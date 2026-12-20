import { clamp } from './player.js';

const RESISTANCE_MIN = 1;
const RESISTANCE_MAX = 10;
const MIN_CONVEYOR_SPEED = 0.835;
const MAX_CONVEYOR_SPEED = 1.42;

export class Rheostat {
  constructor(target, initial = target) {
    this.target = target;
    this.level = initial;
    this.adjustment = this.toAdjustment(initial);
    this.animatedAdjustment = this.adjustment;
    this.motorSpeed = this.targetConveyorSpeed;
    this.operatingState = initial === target ? 'balanced' : (initial < target ? 'high-output' : 'low-output');
    this.feedback = 0;
    this.adjustmentTimer = 0;
  }

  get targetMet() {
    return this.level === this.target;
  }

  get resistanceBand() {
    const position = this.adjustment;
    if (position < 1 / 3) return 'LOW RESISTANCE';
    if (position < 2 / 3) return 'MEDIUM RESISTANCE';
    return 'HIGH RESISTANCE';
  }

  get bandCode() {
    if (this.adjustment < 1 / 3) return 'low';
    if (this.adjustment < 2 / 3) return 'medium';
    return 'high';
  }

  get powerOutput() {
    return 1 - this.adjustment;
  }

  get targetConveyorSpeed() {
    return MIN_CONVEYOR_SPEED + this.powerOutput * (MAX_CONVEYOR_SPEED - MIN_CONVEYOR_SPEED);
  }

  get conveyorSpeed() {
    return this.motorSpeed;
  }

  reset(target, initial = target) {
    this.target = target;
    this.level = initial;
    this.adjustment = this.toAdjustment(initial);
    this.animatedAdjustment = this.adjustment;
    this.motorSpeed = this.targetConveyorSpeed;
    this.feedback = 0;
    this.adjustmentTimer = 0;
    this.operatingState = initial === target ? 'balanced' : (initial < target ? 'high-output' : 'low-output');
  }

  adjust(direction) {
    const nextLevel = clamp(this.level + direction, RESISTANCE_MIN, RESISTANCE_MAX);
    if (nextLevel === this.level) return false;
    this.level = nextLevel;
    this.adjustment = this.toAdjustment(nextLevel);
    this.feedback = 1;
    this.adjustmentTimer = 0.32;
    this.operatingState = 'adjusting';
    return true;
  }

  update(dt) {
    this.adjustmentTimer = Math.max(0, this.adjustmentTimer - dt);
    this.feedback = Math.max(0, this.feedback - dt * 2.4);
    this.animatedAdjustment += (this.adjustment - this.animatedAdjustment) * Math.min(1, dt * 9);
    this.motorSpeed += (this.targetConveyorSpeed - this.motorSpeed) * Math.min(1, dt * 2.8);
    if (this.adjustmentTimer === 0) {
      this.operatingState = this.targetMet
        ? 'balanced'
        : (this.level < this.target ? 'high-output' : 'low-output');
    }
  }

  toAdjustment(level) {
    return (level - RESISTANCE_MIN) / (RESISTANCE_MAX - RESISTANCE_MIN);
  }

  draw(ctx, x, y, elapsed, nearby, label = 'RHEOSTAT') {
    const amount = this.animatedAdjustment;
    const sliderX = -28 + amount * 56;
    const coilGlow = 0.12 + this.powerOutput * 0.2 + this.feedback * 0.22;
    const glowColor = this.bandCode === 'high' ? '255, 91, 48' : '255, 153, 69';
    const gaugeAngle = Math.PI + amount * Math.PI;
    const coilProgress = (elapsed * (1.5 + this.powerOutput) * 3) % 12;
    const currentX = -31 + coilProgress * 5.2;
    const currentY = Math.floor(coilProgress) % 2 === 0 ? -5 : 8;

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = `rgba(255, 111, 58, ${0.07 + this.feedback * 0.1})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 80, 60, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#111216';
    ctx.fillRect(-65, -29, 130, 62);
    ctx.fillStyle = '#27262b';
    ctx.fillRect(-61, -32, 122, 57);
    ctx.fillStyle = '#464047';
    ctx.fillRect(-56, -34, 112, 6);
    ctx.fillStyle = '#36343a';
    ctx.fillRect(-58, -27, 116, 47);
    ctx.fillStyle = '#242329';
    ctx.fillRect(-55, 17, 110, 8);
    ctx.fillStyle = '#75513a';
    ctx.fillRect(-49, 21, 98, 3);

    ctx.fillStyle = '#f27843';
    ctx.fillRect(-59, -23, 3, 5);
    ctx.fillRect(56, -23, 3, 5);
    ctx.fillStyle = nearby ? '#ffe0a2' : '#9a6241';
    ctx.fillRect(-58, -22, 1, 2);
    ctx.fillRect(57, -22, 1, 2);

    ctx.fillStyle = '#17171b';
    ctx.fillRect(-39, -8, 78, 20);
    ctx.fillStyle = `rgba(${glowColor}, ${coilGlow})`;
    ctx.fillRect(-34, -6, 68, 16);
    ctx.beginPath();
    ctx.moveTo(-31, 5);
    for (let index = 0; index <= 12; index += 1) {
      const coilX = -31 + index * 5.2;
      const coilY = index % 2 === 0 ? -5 : 8;
      ctx.lineTo(coilX, coilY);
    }
    ctx.lineTo(31, 5);
    ctx.strokeStyle = `rgba(${glowColor}, ${0.55 + this.powerOutput * 0.35})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = '#e9a45f';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fff0bd';
    ctx.fillRect(currentX - 2, currentY - 2, 4, 4);
    ctx.fillStyle = `rgba(255, 232, 171, ${0.22 + this.powerOutput * 0.3})`;
    ctx.fillRect(currentX - 4, currentY - 4, 8, 8);

    ctx.fillStyle = '#15161a';
    ctx.fillRect(-34, -15, 68, 3);
    ctx.fillStyle = '#b7aa9c';
    ctx.fillRect(sliderX - 2, -17, 4, 25);
    ctx.fillStyle = '#f1b869';
    ctx.fillRect(sliderX - 4, -18, 8, 4);
    ctx.fillStyle = '#303036';
    ctx.fillRect(sliderX - 3, -15, 6, 4);

    ctx.fillStyle = '#18191d';
    ctx.beginPath();
    ctx.arc(sliderX, -22, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9d7552';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.save();
    ctx.translate(sliderX, -22);
    ctx.rotate((amount - 0.5) * 1.8);
    ctx.fillStyle = '#d6c5a6';
    ctx.fillRect(-1, -6, 2, 8);
    ctx.fillStyle = '#fff0c8';
    ctx.fillRect(-1, -6, 2, 2);
    ctx.restore();

    ctx.strokeStyle = '#17171b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, -31, 19, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#7d6a5a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, -31, 19, Math.PI, Math.PI * 2);
    ctx.stroke();
    for (let index = 0; index <= 4; index += 1) {
      const angle = Math.PI + index * Math.PI / 4;
      const inner = index % 2 === 0 ? 14 : 16;
      ctx.strokeStyle = index === Math.round(amount * 4) ? '#ffe0a2' : '#a99076';
      ctx.lineWidth = index === Math.round(amount * 4) ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, -31 + Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * 19, -31 + Math.sin(angle) * 19);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(0, -31);
    ctx.rotate(gaugeAngle);
    ctx.fillStyle = '#ffcb75';
    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.lineTo(16, 0);
    ctx.lineTo(-2, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ddd0ba';
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();

    ctx.font = '7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d4a36f';
    ctx.fillText(`${String(this.level).padStart(2, '0')} Ω`, 0, 15);
    ctx.fillStyle = this.targetMet ? '#a9db8d' : '#df9369';
    ctx.fillText(this.operatingState.toUpperCase().replace('-', ' '), 0, 52);
    ctx.fillStyle = '#d0bfa5';
    ctx.fillRect(-53, 34, 17, 12);
    ctx.fillStyle = '#25242a';
    ctx.fillRect(-51, 36, 13, 8);
    ctx.fillStyle = nearby ? '#ffc06a' : '#be6743';
    ctx.fillRect(-49, 38, 9, 4);
    ctx.fillStyle = '#ffe4b2';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('−', -44.5, 43);
    ctx.fillStyle = '#d0bfa5';
    ctx.fillRect(36, 34, 17, 12);
    ctx.fillStyle = '#25242a';
    ctx.fillRect(38, 36, 13, 8);
    ctx.fillStyle = nearby ? '#ffc06a' : '#be6743';
    ctx.fillRect(40, 38, 9, 4);
    ctx.fillStyle = '#ffe4b2';
    ctx.fillText('+', 44.5, 43);
    ctx.fillStyle = '#d6a177';
    ctx.font = '6px monospace';
    ctx.fillText(`${label} · ${this.conveyorSpeed.toFixed(1)}×`, 0, 62);

    if (this.feedback > 0) {
      ctx.strokeStyle = `rgba(255, 212, 137, ${this.feedback * 0.8})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -22, 13 + (1 - this.feedback) * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
