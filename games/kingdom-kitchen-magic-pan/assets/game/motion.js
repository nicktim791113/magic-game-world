// All distances are in soup-surface radii. Scale x and y separately when drawing.
(() => {
  const surfaceLimit = 0.85;
  const pieceSpacing = 0.23;
  const targetSweep = 2.5 * Math.PI;

  function confine(piece) {
    const radius = Math.hypot(piece.x, piece.y);
    if (radius <= surfaceLimit) return;
    const nx = piece.x / radius;
    const ny = piece.y / radius;
    piece.x = nx * surfaceLimit;
    piece.y = ny * surfaceLimit;
    const outward = Math.max(0, piece.vx * nx + piece.vy * ny);
    piece.vx -= 1.3 * outward * nx;
    piece.vy -= 1.3 * outward * ny;
  }

  function separate(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= pieceSpacing) return;
    const nx = distance ? dx / distance : Math.cos(b.angle);
    const ny = distance ? dy / distance : Math.sin(b.angle);
    const push = (pieceSpacing - distance) / 2;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
  }

  function spoonAngle(x, y) {
    const radius = Math.hypot(x, y);
    return radius >= 0.18 && radius <= 1.55 ? Math.atan2(y, x) : null;
  }

  window.KitchenMotion = class KitchenMotion {
    constructor() {
      this.reset();
    }

    reset() {
      this.pieces = [];
      this.progress = 0;
      this.velocity = 0;
      this.phase = 0;
      this.stroke = null;
    }

    add(id, x, y, kind) {
      // A new drop pushes nearby pieces away. Stagger identical landing points.
      const angle = this.pieces.length * 2.4;
      const piece = {
        id, kind, x, y, angle,
        age: 0,
        bob: 0,
        vx: Math.cos(angle) * 0.85,
        vy: Math.sin(angle) * 0.85
      };
      confine(piece);
      for (const other of this.pieces) {
        const dx = other.x - piece.x;
        const dy = other.y - piece.y;
        const impulse = Math.max(0, 0.65 - Math.hypot(dx, dy)) * 4;
        other.vx += dx * impulse;
        other.vy += dy * impulse;
      }
      this.pieces.push(piece);
      return piece;
    }

    begin(x, y) {
      this.stroke = { angle: spoonAngle(x, y), turn: 0, min: 0, max: 0 };
    }

    move(x, y, seconds = 1 / 60) {
      const stroke = this.stroke;
      if (!stroke) return;
      const previous = stroke.angle;
      stroke.angle = spoonAngle(x, y);
      if (previous === null || stroke.angle === null) return;
      const difference = stroke.angle - previous;
      const delta = Math.atan2(Math.sin(difference), Math.cos(difference));
      if (Math.abs(delta) > Math.PI / 2 + 0.001) return;

      const dt = Math.max(1 / 240, Math.min(0.12, seconds));
      const speed = Math.max(-6, Math.min(6, delta / dt));
      this.velocity += (speed - this.velocity) * (1 - Math.exp(-14 * dt));

      // Count new arc swept by this gesture, not repeated movement over one spot.
      // After half a circle, a child can reverse and earn a fresh arc without lifting.
      const oldSpan = stroke.max - stroke.min;
      stroke.turn += delta;
      stroke.max = Math.max(stroke.max, stroke.turn);
      stroke.min = Math.min(stroke.min, stroke.turn);
      const span = stroke.max - stroke.min;
      if (span < 0.14) return;
      const earned = oldSpan < 0.14 ? span : span - oldSpan;
      this.progress = Math.min(1, this.progress + earned / targetSweep);
      if (span >= Math.PI - 1e-6) this.begin(x, y);
    }

    end() {
      this.stroke = null;
    }

    assist() {
      this.velocity = this.velocity < 0 ? -4 : 4;
      this.progress = Math.min(1, this.progress + 1 / 3);
    }

    update(dt) {
      if (!(dt > 0)) return;
      // Integrate exponentially damped motion; release coasts without earning points.
      const drag = Math.exp(-2.2 * dt);
      const turn = this.velocity * (1 - drag) / 2.2;
      this.velocity *= drag;
      if (Math.abs(this.velocity) < 0.002) this.velocity = 0;
      this.phase += turn;
      const drift = Math.exp(-4 * dt);
      for (const piece of this.pieces) {
        piece.age += dt;
        piece.bob = 0.09 * Math.sin(16 * piece.age) * Math.exp(-4 * piece.age);
        // The inner current rotates a little faster than the liquid near the rim.
        const sweep = turn * (1 - Math.hypot(piece.x, piece.y) * 0.25);
        const cos = Math.cos(sweep);
        const sin = Math.sin(sweep);
        const x = piece.x + piece.vx * (1 - drift) / 4;
        const y = piece.y + piece.vy * (1 - drift) / 4;
        piece.x = x * cos - y * sin;
        piece.y = x * sin + y * cos;
        piece.vx *= drift;
        piece.vy *= drift;
        piece.angle += sweep;
      }
      for (let i = 0; i < this.pieces.length; i++) {
        for (let j = i + 1; j < this.pieces.length; j++) {
          separate(this.pieces[i], this.pieces[j]);
        }
        confine(this.pieces[i]);
      }
    }
  };
})();
