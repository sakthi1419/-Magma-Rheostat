export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 11;
    this.speed = 205;
    this.invulnerable = 0;
    this.trail = [];
    this.trailTimer = 0;
  }

  update(dt, input, conveyorFactor) {
    let dx = Number(input.right) - Number(input.left);
    let dy = Number(input.down) - Number(input.up);
    const magnitude = Math.hypot(dx, dy) || 1;
    dx /= magnitude;
    dy /= magnitude;
    const speed = this.speed * conveyorFactor;
    this.x = clamp(this.x + dx * speed * dt, 44, 756);
    this.y = clamp(this.y + dy * speed * dt, 157, 411);
    this.invulnerable = Math.max(0, this.invulnerable - dt);

    this.trailTimer += dt;
    if (this.trailTimer >= 0.12) {
      this.trailTimer = 0;
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 50) this.trail.shift();
    }
  }

  respawn() {
    this.x = 75;
    this.y = 285;
    this.invulnerable = 1.6;
    this.trail = [];
  }
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
