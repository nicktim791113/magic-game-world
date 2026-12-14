const Renderer = (() => {
  const C = GAME_CONFIG;
  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d', { alpha: false });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const state = Game.state;
  const particles = [];
  const center = C.WIDTH / 2;
  let width, height, scale, pixelRatio, popup;
  const images = {};

  function load() {
    for (const [key, file] of Object.entries({
      sky: 'valley.webp', portrait: 'valley-tall.webp', ice: 'gelato.png', mascot: 'mascot.webp',
    })) {
      const image = new Image();
      image.src = './assets/' + file;
      images[key] = image;
    }
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    pixelRatio = Math.min(2.5, window.devicePixelRatio || 1);
    scale = Math.min(width / 384, height / C.HEIGHT);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.imageSmoothingQuality = 'high';
  }

  function star(x, y, radius, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    ctx.beginPath();
    ctx.moveTo(0, -1.2);
    ctx.quadraticCurveTo(0.12, -0.15, 1, 0);
    ctx.quadraticCurveTo(0.12, 0.15, 0, 1.2);
    ctx.quadraticCurveTo(-0.12, 0.15, -1, 0);
    ctx.quadraticCurveTo(-0.12, -0.15, 0, -1.2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function background(time) {
    const sky = width / height < 0.93 ? images.portrait : images.sky;
    if (sky.naturalWidth) {
      // 保留兩側糖果屋。窄版和寬版各自微調取景。
      const factor = Math.max(width / sky.width, height / sky.height);
      const w = Math.min(sky.width * factor, width * 1.19);
      const h = Math.min(sky.height * factor, height * 1.34);
      ctx.drawImage(sky, (width - w) / 2, height - h, w, h);
    } else {
      ctx.fillStyle = '#9ae6e9';
      ctx.fillRect(0, 0, width, height);
    }
    const rise = state.mode === 'tower' ? 0 : Math.min(1, -state.camera / 1100);
    if (rise > 0) {
      const mist = ctx.createLinearGradient(0, 0, 0, height);
      mist.addColorStop(0, '#7c67d496');
      mist.addColorStop(0.62, '#9fbafa60');
      mist.addColorStop(1, '#fff8f3a6');
      ctx.globalAlpha = rise;
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 27; i++) {
      const phase = i * 2.4;
      const x = ((i * 0.618 + 0.11) % 1) * width;
      const y = ((i * 0.731 + 0.14 - state.camera * 0.00023) % 1) * height;
      const twinkle = 0.55 + 0.42 * Math.sin(phase + time * 2);
      ctx.globalAlpha = twinkle;
      star(x, y, (3 + i % 5) * scale * twinkle, '#fffbdc');
    }
    ctx.globalAlpha = 1;
  }

  function welcome(time) {
    const mascot = images.mascot;
    if (!mascot.naturalWidth) return;
    const h = Math.min(height * 0.45, width * 0.95);
    const w = h * mascot.width / mascot.height;
    const y = height * (height < 520 && width > height ? 0.469 : 0.513);
    ctx.save();
    ctx.translate(width / 2, y + Math.sin(time * 2.5) * h * 0.015);
    ctx.rotate(Math.sin(time * 1.8) * 0.045);
    ctx.drawImage(mascot, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function drawScoop(x, y, angle, flavor, squash = 0) {
    if (!images.ice.naturalWidth) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(1 + squash * 0.115, 1 - squash * 0.155);
    ctx.drawImage(images.ice, ...flavor.crop, -45, -35, 90, 73);
    ctx.restore();
  }

  function tower() {
    const cam = state.camera;
    if (images.ice.naturalWidth && C.CONE_Y - cam < C.HEIGHT + 100) {
      ctx.drawImage(images.ice, 893, 839, 294, 402, center - 51, C.CONE_Y - cam - 13, 102, 139);
    }
    const count = Physics.tower.length;
    const sway = reducedMotion.matches ? 0 : Physics.sway;
    for (let i = Math.max(0, count - 18); i < count; i++) {
      const body = Physics.tower[i];
      const bend = body.isStatic ? Math.pow((i + 1) / count, 2) * sway : 0;
      const x = body.position.x + bend;
      const y = body.position.y - cam;
      const squash = body.isStatic && i === count - 1 ? Physics.compression * 0.6 : 0;
      drawScoop(x, y + squash * 3, body.angle + bend * 0.008, body.flavor, squash);
    }
    if (Physics.current) {
      const body = Physics.current;
      const squash = Physics.compression;
      drawScoop(body.position.x, body.position.y - cam + squash * 4, body.angle, body.flavor, squash);
    }
  }

  function showFinishedTower() {
    // 倒塌前最後一座穩定的冰塔。保留每球的口味與偏移，不計入失敗的那一球。
    const n = Math.min(state.layers, C.OVERVIEW_LAYERS);
    const artHeight = n * C.PITCH + 140;
    const zoom = Math.min(1.65, (C.HEIGHT - 180) / artHeight);
    const baseY = C.HEIGHT / 2 + (artHeight / 2 - 127) * zoom;
    ctx.translate(center, baseY);
    ctx.scale(zoom, zoom);
    if (state.viewStart > 0) ctx.translate(0, 63);
    else if (images.ice.naturalWidth) ctx.drawImage(images.ice, 893, 839, 294, 402, -51, -13, 102, 139);
    for (let i = 0; i < n; i++) {
      const body = Physics.tower[state.viewStart + i];
      drawScoop(body.restX - center, -(i + 0.5) * C.PITCH, 0, body.flavor);
    }
  }

  function drawAim(time) {
    const aim = Dropper.aim(state.camera);
    const landing = aim.path.at(-1);
    const offset = Math.abs(landing.x - Physics.top().position.x);
    const centered = offset <= C.PERFECT_THRESHOLD;
    const color = centered ? '#fff39a' : '#fffbef';
    ctx.save();
    ctx.translate(0, -state.camera);
    ctx.lineCap = 'round';
    ctx.setLineDash([1, 12]);
    ctx.lineDashOffset = -(time * 23 % 13);
    ctx.beginPath();
    for (const point of aim.path) ctx.lineTo(point.x, point.y);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#38678652';
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(landing.x, landing.y + C.PITCH / 2 - 5);
    ctx.beginPath();
    ctx.ellipse(0, 0, centered ? 22 : 18, 5, 0, 0, 2 * Math.PI);
    ctx.fillStyle = centered ? '#ffdd4199' : '#fa599762';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-9, -20);
    ctx.lineTo(0, -9);
    ctx.lineTo(9, -20);
    ctx.closePath();
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = centered ? '#ffac00' : '#e62a78';
    ctx.fill();
    ctx.restore();
    const pulse = Math.cos(time * 4);
    ctx.save();
    ctx.translate(aim.x, C.DROPPER_Y);
    const halo = ctx.createRadialGradient(0, 0, 21, 0, 0, 62);
    halo.addColorStop(0, '#ffffeccc');
    halo.addColorStop(1, '#fff6de00');
    ctx.fillStyle = halo;
    ctx.fillRect(-62, -62, 124, 124);
    star(-47, -17, 7 + pulse * 2, '#fffceb');
    star(43, -24, 8 - pulse * 2, '#fffceb');
    drawScoop(0, 0, 0, aim.flavor);
    ctx.restore();
  }

  function burst({ x, y }, perfect) {
    if (reducedMotion.matches) return;
    const colors = ['#fff2a2', '#ffffff', '#ff6f99', '#53daa7', '#ffa332'];
    for (let i = 0; i < (perfect ? 18 : 8); i++) {
      const vx = (i % 2 ? 1 : -1) * (46 + Math.random() * 110);
      particles.push({ x, y, vx, vy: -36 - Math.random() * 144, at: state.time,
        color: colors[i % colors.length], size: 4 + Math.random() * 5 });
    }
  }

  function effects() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      const t = state.time - p.at;
      if (t > 0.68) {
        particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, (0.68 - t) * 4);
      star(p.x + p.vx * t, p.y - state.camera + p.vy * t + 198 * t * t, p.size, p.color);
    }
    ctx.globalAlpha = 1;
    if (!popup) return;
    const t = state.time - popup.at;
    if (t > 0.85) return;
    const milestone = popup.layers % 10 === 0;
    const text = milestone ? '第 ' + popup.layers + ' 層！' : popup.perfect ? '完美 +3' : '+1';
    ctx.save();
    ctx.translate(Math.max(70, Math.min(C.WIDTH - 70, popup.x)), popup.y - state.camera - 37 - t * 34);
    ctx.globalAlpha = Math.min(1, (0.85 - t) * 4);
    ctx.font = '900 25px "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fffdf2';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = popup.perfect || milestone ? '#cf296a' : '#0e7991';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function draw() {
    const time = reducedMotion.matches ? 0 : state.time;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    background(time);
    if (state.mode === 'start') {
      welcome(time);
      return;
    }
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-center, -C.HEIGHT / 2);
    if (state.mode === 'tower') {
      showFinishedTower();
      return;
    }
    tower();
    if (state.mode === 'playing') drawAim(time);
    effects();
  }

  Game.events.addEventListener('impact', e => burst(e.detail, false));
  Game.events.addEventListener('stack', e => {
    popup = { ...e.detail, layers: state.layers, at: state.time };
    if (popup.perfect || popup.layers % 10 === 0) burst(popup, true);
  });
  Game.events.addEventListener('change', () => {
    if (!state.layers && state.mode === 'playing') {
      particles.length = 0;
      popup = null;
    }
  });
  return { load, resize, draw };
})();
