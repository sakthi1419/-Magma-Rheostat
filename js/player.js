export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 8;
    this.maxSpeed = 172;
    this.acceleration = 980;
    this.vx = 0;
    this.vy = 0;
    this.facing = 'right';
    this.animationTime = 0;
    this.collidedWith = null;
    this.history = [];
    this.historyTime = 0;
    this.invulnerable = 0;
    this.trail = [];
    this.trailTimer = 0;
    this.recordHistory();
  }

  update(dt, input, colliders, conveyors) {
    const pressed = (direction) => input instanceof Set ? input.has(direction) : Boolean(input[direction]);
    let dx = Number(pressed('right')) - Number(pressed('left'));
    let dy = Number(pressed('down')) - Number(pressed('up'));
    const magnitude = Math.hypot(dx, dy);
    if (magnitude > 0) {
      dx /= magnitude;
      dy /= magnitude;
      this.facing = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'right' : 'left')
        : (dy > 0 ? 'down' : 'up');
    }

    const belt = this.getBelt(conveyors);
    const targetSpeed = this.maxSpeed;
    if (magnitude > 0) {
      this.vx = approach(this.vx, dx * targetSpeed, this.acceleration * dt);
      this.vy = approach(this.vy, dy * targetSpeed, this.acceleration * dt);
    } else {
      const drag = Math.exp(-7 * dt);
      this.vx *= drag;
      this.vy *= drag;
    }

    const beltSpeed = belt ? (belt.speed - 0.835) * 55 * belt.direction : 0;
    this.moveAndCollide((this.vx + beltSpeed) * dt, this.vy * dt, colliders);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.historyTime += dt;
    this.recordHistory();

    const moving = Math.hypot(this.vx, this.vy) > 12 || beltSpeed > 4;
    this.animationTime += dt * (moving ? 10 : 2);
    this.trailTimer += dt;
    if (this.trailTimer >= 0.12) {
      this.trailTimer = 0;
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 50) this.trail.shift();
    }
  }

  getBelt(conveyors) {
    return conveyors.find((conveyor) => Math.abs(this.y - conveyor.y) <= conveyor.height / 2 + 3);
  }

  moveAndCollide(dx, dy, colliders) {
    this.collidedWith = null;
    const nextX = clamp(this.x + dx, 44, 756);
    const horizontalHit = colliders.find((collider) => overlaps(this, nextX, this.y, collider));
    if (!horizontalHit) {
      this.x = nextX;
    } else {
      this.collidedWith = horizontalHit;
      this.vx = 0;
    }

    const nextY = clamp(this.y + dy, 157, 411);
    const verticalHit = colliders.find((collider) => overlaps(this, this.x, nextY, collider));
    if (!verticalHit) {
      this.y = nextY;
    } else {
      this.collidedWith = verticalHit;
      this.vy = 0;
    }
  }

  respawn(position = { x: 75, y: 285 }) {
    this.x = position.x;
    this.y = position.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 'right';
    this.invulnerable = 1.6;
    this.trail = [];
    this.historyTime = 0;
    this.history = [];
    this.recordHistory();
  }

  positionAtDelay(delay) {
    if (this.historyTime < delay || this.history.length === 0) return null;
    const targetTime = this.historyTime - delay;
    for (let index = 1; index < this.history.length; index += 1) {
      const previous = this.history[index - 1];
      const next = this.history[index];
      if (next.time < targetTime) continue;
      const span = next.time - previous.time || 1;
      const progress = Math.max(0, Math.min(1, (targetTime - previous.time) / span));
      return {
        x: previous.x + (next.x - previous.x) * progress,
        y: previous.y + (next.y - previous.y) * progress
      };
    }
    const last = this.history[this.history.length - 1];
    return { x: last.x, y: last.y };
  }

  recordHistory() {
    this.history.push({ time: this.historyTime, x: this.x, y: this.y });
    const earliestTime = this.historyTime - 4.5;
    while (this.history.length > 2 && this.history[1].time < earliestTime) this.history.shift();
  }

  draw(ctx, elapsed) {
    if (this.invulnerable > 0 && Math.floor(elapsed * 12) % 2 === 0) return;
    const moving = Math.hypot(this.vx, this.vy) > 12;
    const step = moving ? Math.floor(this.animationTime) % 2 : 0;
    const angle = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[this.facing];
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(angle);
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = 'rgba(0, 0, 0, .48)';
    ctx.fillRect(-8, 8, 16, 3);
    if (moving) {
      ctx.fillStyle = 'rgba(255, 112, 55, .28)';
      ctx.fillRect(-13, -2, 4, 3);
      ctx.fillStyle = '#ffb35d';
      ctx.fillRect(-16, -1, 3, 1);
    }

    pixel(ctx, '#263039', -7, -3, 4, 8);
    pixel(ctx, '#59616a', -6, -2, 2, 5);
    pixel(ctx, '#383b41', -5, -12, 10, 3);
    pixel(ctx, '#e58a48', -7, -9, 14, 7);
    pixel(ctx, '#ffbe6b', -5, -10, 10, 2);
    pixel(ctx, '#392c2b', -7, -3, 14, 2);
    pixel(ctx, '#70dbd2', 2, -8, 5, 3);
    pixel(ctx, '#d7fff1', 4, -8, 2, 1);
    pixel(ctx, '#c27844', -3, -1, 8, 8);
    pixel(ctx, '#e6a05a', -2, 0, 6, 2);
    pixel(ctx, '#f4c278', 3, 1, 4, 2);
    pixel(ctx, '#303943', -3, 5, 8, 4);
    pixel(ctx, '#68727b', -2, 6, 3, 2);

    if (step === 0) {
      pixel(ctx, '#34373e', -3, 8, 4, 5);
      pixel(ctx, '#282b32', 2, 8, 4, 4);
      pixel(ctx, '#d27441', -4, 12, 5, 2);
      pixel(ctx, '#d27441', 2, 11, 5, 2);
    } else {
      pixel(ctx, '#34373e', -3, 8, 4, 4);
      pixel(ctx, '#282b32', 2, 8, 4, 5);
      pixel(ctx, '#d27441', -4, 11, 5, 2);
      pixel(ctx, '#d27441', 2, 12, 5, 2);
    }
    ctx.restore();
  }
}

function pixel(ctx, color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.fillRect(x * 1.5, y * 1.5, width * 1.5, height * 1.5);
}

function overlaps(player, x, y, collider) {
  if (collider.radius) {
    return Math.hypot(x - collider.x, y - collider.y) < player.radius + collider.radius;
  }
  const nearestX = clamp(x, collider.x - collider.width / 2, collider.x + collider.width / 2);
  const nearestY = clamp(y, collider.y - collider.height / 2, collider.y + collider.height / 2);
  return Math.hypot(x - nearestX, y - nearestY) < player.radius;
}

function approach(value, target, amount) {
  if (value < target) return Math.min(value + amount, target);
  return Math.max(value - amount, target);
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
