const Dropper = (() => {
  const C = GAME_CONFIG;
  let angle, rate, flavor, direction;

  function reload(layers) {
    // 每球從外側進入。以層數控制節奏，完美加分不會觸發額外加速。
    direction = layers % 2 ? -1 : 1;
    angle = -Math.PI / 2;
    rate = 1.55 + 1.35 * (1 - Math.exp(-layers / 18));
    const choices = C.FLAVORS.filter(item => item !== flavor);
    flavor = choices[Math.floor(Math.random() * choices.length)];
  }

  function update(dt) {
    angle = (angle + rate * dt) % (Math.PI * 2);
  }

  function aim(camera) {
    const x = C.WIDTH / 2 + direction * C.SWING * Math.sin(angle);
    const y = C.DROPPER_Y + camera;
    const vx = direction * C.SWING * rate * Math.cos(angle) * C.TRANSFER;
    return { x, y, vx, flavor, path: Physics.trajectory(x, y, vx) };
  }

  function release(camera) {
    const { x, y, vx } = aim(camera);
    Physics.release(x, y, vx, flavor);
  }

  return { reload, update, aim, release };
})();
