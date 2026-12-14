// 空中與倒塌用剛體碰撞。冰淇淋接合後以接觸面承重，避免把長塔的
// 平衡交給數百個剛體逐幀推擠，讓已經穩定的塔也能長時間靜止。
const Physics = (() => {
  const { Engine, Bodies, Body, Composite } = Matter;
  const C = GAME_CONFIG;
  const center = C.WIDTH / 2;
  const tower = [];
  const engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
  engine.gravity.y = C.GRAVITY;
  const rim = Bodies.rectangle(center, C.CONE_Y + 7, C.RIM_HALF * 2, 14, {
    isStatic: true, friction: 1, restitution: 0.06, label: 'rim',
  });
  const activeDepth = Math.ceil(C.HEIGHT / C.PITCH) + 2;
  let current, contact, restTime, flightTime;
  let sway, swaySpeed, compression;
  let balance;

  function reset() {
    Composite.clear(engine.world, false);
    Engine.clear(engine);
    Composite.add(engine.world, rim);
    tower.length = 0;
    current = null;
    contact = false;
    sway = swaySpeed = compression = 0;
    balance = { margin: C.RIM_HALF, joint: 0, offset: 0 };
  }

  function top() {
    return tower.at(-1) || rim;
  }

  function surfaceY() {
    return C.CONE_Y - tower.length * C.PITCH;
  }

  function release(x, y, vx, flavor) {
    // 圓角碰撞面保留冰球壓平後的底部，偏心撞擊會轉動和滑落。
    const w = C.SCOOP_WIDTH / 2;
    const h = C.PITCH / 2;
    const flat = C.CONTACT_HALF;
    const outline = [
      [-flat, -h], [flat, -h], [w - 4, -h + 5], [w, -7], [w, 7], [w - 4, h - 5],
      [flat, h], [-flat, h], [-w + 4, h - 5], [-w, 7], [-w, -7], [-w + 4, -h + 5],
    ].map(([x, y]) => ({ x, y }));
    current = Bodies.fromVertices(x, y, [outline], {
      friction: 0.78, frictionStatic: 1.2, frictionAir: C.AIR,
      restitution: 0.08, density: 0.0018, slop: 0.025, label: 'gelato',
    });
    current.flavor = flavor;
    Body.setVelocity(current, { x: vx / 60, y: 0 });
    Composite.add(engine.world, current);
    contact = false;
    restTime = flightTime = 0;
  }

  // 以 Matter 的固定步長、空氣阻力與重力預測首次接觸的水平位置。
  function trajectory(x, y, vx) {
    const stepMs = C.STEP * 1000;
    const drag = 1 - C.AIR * C.STEP * 60;
    const acceleration = engine.gravity.y * engine.gravity.scale * stepMs * stepMs;
    const target = surfaceY() - C.PITCH / 2;
    const points = [{ x, y }];
    let dx = vx * C.STEP;
    let dy = 0;
    for (let tick = 1; y < target; tick++) {
      dx *= drag;
      dy = dy * drag + acceleration;
      if (y + dy >= target) {
        x += dx * (target - y) / dy;
        y = target;
      } else {
        x += dx;
        y += dy;
      }
      if (tick % 5 === 0 || y === target) points.push({ x, y });
    }
    return points;
  }

  // 等質量冰球。對每一接面，由上往下累計該面承載的重量與力矩。
  // 接觸區為上下兩片平坦表面的交集。整段重心跨過邊緣，便從該層翻落。
  function checkBalance() {
    let sum = 0;
    let weakest = { margin: Infinity };
    for (let i = tower.length - 1; i >= 0; i--) {
      const x = tower[i].position.x;
      const below = i === 0 ? center : tower[i - 1].position.x;
      const half = i === 0 ? C.RIM_HALF : C.CONTACT_HALF;
      const left = Math.max(x - C.CONTACT_HALF, below - half);
      const right = Math.min(x + C.CONTACT_HALF, below + half);
      sum += x;
      const com = sum / (tower.length - i);
      const margin = Math.min(com - left, right - com);
      if (margin < weakest.margin) weakest = { margin, joint: i, offset: com - (left + right) / 2 };
    }
    return weakest;
  }

  function tipOver(joint, direction) {
    // 螢幕下方很遠的冰球保留承重紀錄，倒塌時只模擬鏡頭附近的碎落。
    const first = Math.max(joint, tower.length - activeDepth);
    for (let i = first; i < tower.length; i++) {
      const body = tower[i];
      Body.setStatic(body, false);
      const lever = i - first + 1;
      Body.setVelocity(body, { x: direction * (1.1 + lever * 0.56), y: -0.7 });
      Body.setAngularVelocity(body, direction * (0.055 + lever * 0.004));
    }
  }

  function bond() {
    const body = current;
    const offset = body.position.x - top().position.x;
    body.restX = body.position.x;
    Body.setAngle(body, 0);
    Body.setPosition(body, { x: body.position.x, y: surfaceY() - C.PITCH / 2 });
    tower.push(body);
    current = null;
    balance = checkBalance();
    if (balance.margin < 0) {
      tipOver(balance.joint, Math.sign(balance.offset));
      return { type: 'collapse' };
    }
    Body.setStatic(body, true);
    if (tower.length > activeDepth) {
      Composite.remove(engine.world, tower[tower.length - activeDepth - 1]);
    }
    return { type: 'stack', offset };
  }

  function step(camera, collapsing) {
    const dt = C.STEP;
    // 阻尼彈簧表現接合後的短暫彈性回復。平衡判斷使用靜止時的接面。
    swaySpeed -= (150 * sway + 10 * swaySpeed) * dt;
    sway += swaySpeed * dt;
    compression *= Math.exp(-11 * dt);
    if (!current && !collapsing) return;
    const incoming = current && Body.getVelocity(current);
    Engine.update(engine, dt * 1000);
    if (collapsing) return;
    flightTime += dt;

    const support = top();
    const touching = engine.pairs.list.some(pair => pair.isActive &&
      ((pair.bodyA === current && pair.bodyB === support) ||
       (pair.bodyB === current && pair.bodyA === support)));
    const offset = current.position.x - support.position.x;
    const onTop = touching && current.position.y < surfaceY() - 12;
    if (onTop && !contact) {
      contact = true;
      compression = Math.min(1, Math.abs(incoming.y) / 16);
      swaySpeed += (offset * 1.5 + incoming.x * 9) * compression;
      // 濕潤接觸面會吸收碰撞能量，越靠近邊緣越容易滑動與翻轉。
      const half = support === rim ? C.RIM_HALF : C.CONTACT_HALF;
      const grip = Math.max(0, 1 - Math.pow(Math.abs(offset) / half, 4));
      Body.setAngularVelocity(current, current.angularVelocity * (1 - 0.93 * grip));
      Body.setVelocity(current, {
        x: current.velocity.x * (1 - 0.84 * grip),
        y: current.velocity.y * (1 - 0.66 * grip),
      });
      return { type: 'impact', x: current.position.x, y: surfaceY() };
    }
    if (onTop && Math.abs(current.angle) < 0.15 &&
        current.speed < 0.4 && Math.abs(current.angularVelocity) < 0.02) {
      restTime += dt;
      if (restTime >= C.SETTLE_TIME) return bond();
    } else {
      restTime = 0;
    }
    // 只有正在落下的球會掉出鏡頭。底層超出視野仍持續承重。
    if (current.position.y > camera + C.HEIGHT + C.PITCH ||
        current.position.y > surfaceY() + 112 || flightTime > 3) {
      return { type: 'miss' };
    }
  }

  return {
    reset, release, step, trajectory, top, surfaceY, tower,
    get current() { return current; },
    get sway() { return sway; },
    get compression() { return compression; },
    get balance() { return balance; },
  };
})();
