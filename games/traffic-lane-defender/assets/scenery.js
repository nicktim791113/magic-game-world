// All measurements are in the simulation's 1440 × 810 coordinate system.
(() => {
  'use strict';

  const WIDTH = 1440;
  const HORIZON = 103;
  const SKY_HEIGHT = 143;
  const TAU = Math.PI * 2;
  const themes = [
    {
      sky: ['#248fee', '#64d4ff', '#fff3cd'], mountains: ['#91d6ef', '#4d9ec8'],
      city: ['#498ac4', '#9fe4ef', '#fff8d9'], sea: ['#167ab7', '#11cae2', '#40ede2'],
      bridge: '#f54628', sun: '#fffddd', leaves: ['#135c58', '#119769', '#93dd49'],
      tint: '#0078ba', shade: 0.02, night: 0
    },
    {
      sky: ['#ee7648', '#ffbc61', '#fff6ae'], mountains: ['#ec9a5d', '#ae6e69'],
      city: ['#a35447', '#f1a554', '#ffe7aa'], sea: ['#456f88', '#7e9da7', '#f9c86c'],
      bridge: '#b22527', sun: '#fff8b0', leaves: ['#36453d', '#758f38', '#ebc348'],
      tint: '#ec6a12', shade: 0.1, night: 0.18
    },
    {
      sky: ['#5042aa', '#e97499', '#ffb774'], mountains: ['#bc7093', '#644e90'],
      city: ['#483a78', '#9665ae', '#ffb691'], sea: ['#342b7a', '#8652b2', '#fb8990'],
      bridge: '#8e234d', sun: '#ffefad', leaves: ['#222445', '#4a4a70', '#ae718a'],
      tint: '#310855', shade: 0.28, night: 0.6
    },
    {
      sky: ['#091439', '#14387a', '#667fc1'], mountains: ['#3a5281', '#202e64'],
      city: ['#102452', '#2c5d8c', '#55cfff'], sea: ['#0d1c49', '#115786', '#2a87ad'],
      bridge: '#861938', sun: '#d1f6ff', leaves: ['#071530', '#0e3150', '#226a78'],
      tint: '#020c2a', shade: 0.44, night: 1
    },
    {
      sky: ['#5f83c6', '#f3bdcb', '#fff0bf'], mountains: ['#b4b2d0', '#757fac'],
      city: ['#405e94', '#8b9fca', '#ffebdc'], sea: ['#3d7fa7', '#64cacc', '#ffd6be'],
      bridge: '#b44e5a', sun: '#fff6dd', leaves: ['#14435d', '#376b7d', '#9bbd8a'],
      tint: '#7c6da5', shade: 0.13, night: 0.24
    }
  ];

  // Hub coordinates in the original artwork. One cropped, independently
  // rotating wheel per axle avoids flicker from a fixed-rate animation loop.
  const vehicles = {
    'red-sedan':      { wheels: [[114, 114, 32], [438, 114, 32]], lamp: 0.53, tail: [0.04, 0.38] },
    'yellow-taxi':    { wheels: [[113, 126, 29], [427, 126, 29]], lamp: 0.56, tail: [0.04, 0.42] },
    'blue-bus':       { wheels: [[188, 154, 25], [563, 154, 25]], lamp: 0.71, tail: [0.015, 0.63] },
    'orange-van':     { wheels: [[89, 138, 21], [386, 138, 21]], lamp: 0.60, tail: [0.025, 0.53] },
    'purple-hatchback': { wheels: [[80, 115, 29], [368, 115, 29]], lamp: 0.53, tail: [0.04, 0.41] },
    'dump-truck':     { wheels: [[137, 225, 34], [246, 225, 34], [537, 225, 34]], lamp: 0.70, tail: [0.1, 0.74] },
    'cement-mixer':   { wheels: [[151, 238, 32], [254, 238, 32], [525, 238, 32]], lamp: 0.78, tail: [0.11, 0.78] },
    'tow-truck':      { wheels: [[152, 226, 35], [509, 226, 35]], lamp: 0.75, tail: [0.065, 0.77] },
    'road-roller':    { wheels: [[324, 161, 37]], lamp: 0.67, tail: [0.026, 0.59], reversed: true },
    'mobile-crane':   { wheels: [[126, 212, 30], [244, 212, 30], [475, 212, 30], [590, 212, 30]], lamp: 0.71, tail: [0.036, 0.73] }
  };

  function makeLayer(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext('2d');
  }

  // Local seed keeps painting independent of the simulation's random sequence.
  function noise(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function wash(g, y, height, colors) {
    const gradient = g.createLinearGradient(0, y, 0, y + height);
    colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
    g.fillStyle = gradient;
    g.fillRect(0, y, WIDTH, height);
  }

  function oval(g, x, y, rx, ry, color) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, TAU);
    g.fill();
  }

  function stroke(g, color, width, ...points) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.stroke();
  }

  function makeGlow(color) {
    const g = makeLayer(96, 96);
    const glow = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    glow.addColorStop(0, '#fffde9');
    glow.addColorStop(0.17, color);
    glow.addColorStop(0.47, color + '58');
    glow.addColorStop(1, color + '00');
    g.fillStyle = glow;
    g.fillRect(0, 0, 96, 96);
    return g.canvas;
  }

  function makeBeam() {
    const g = makeLayer(124, 46);
    for (let i = 0; i < 124; i++) {
      const spread = 3 + i * 0.16;
      const center = 13 + i * 0.07;
      const gradient = g.createLinearGradient(0, center - spread, 0, center + spread);
      gradient.addColorStop(0, '#ffefbd00');
      gradient.addColorStop(0.46, '#ffefbdaa');
      gradient.addColorStop(1, '#ffefbd00');
      g.fillStyle = gradient;
      g.globalAlpha = (1 - i / 124) ** 1.2;
      g.fillRect(i, 0, 1, 46);
    }
    return g.canvas;
  }

  function paintCoast(g, theme, city, random) {
    wash(g, 0, HORIZON, theme.sky);
    if (theme.night > 0.5) {
      for (let i = 0; i < 100; i++) {
        g.fillStyle = i % 4 ? '#ffffff80' : '#fff4cd';
        g.fillRect(random() * WIDTH, random() * 82, 1.4, 1.4);
      }
    }
    const sunX = [855, 705, 776, 795, 930][city];
    const sunY = [42, 80, 96, 49, 83][city];
    const sun = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, 115);
    sun.addColorStop(0, theme.sun);
    sun.addColorStop(0.2, theme.sun + '91');
    sun.addColorStop(1, theme.sun + '00');
    g.fillStyle = sun;
    g.fillRect(sunX - 115, 0, 230, HORIZON);
    const radius = city === 3 ? 14 : 24;
    oval(g, sunX, sunY, radius, radius, theme.sun);
    for (let i = 0; i < 15; i++) {
      const x = random() * WIDTH;
      const y = 22 + random() * 65;
      g.globalAlpha = (0.1 + random() * 0.18) * (1 - theme.night * 0.89);
      for (let j = -5; j <= 5; j++) {
        oval(g, x + j * 10, y, 17 + random() * 17, 1 + (6 - Math.abs(j)) * random() * 3.5, theme.sun);
      }
    }
    g.globalAlpha = 1;
    theme.mountains.forEach((color, depth) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, HORIZON);
      for (let x = 0; x <= WIDTH; x += 9) {
        const hill = Math.abs(Math.sin(x * 0.009 + depth * 2 + city));
        const ridge = Math.sin(x * 0.028 + depth + city * 4) * 6;
        g.lineTo(x, 86 + depth * 10 - hill * (city === 4 ? 41 : 21) + ridge - random() * 4);
      }
      g.lineTo(WIDTH, HORIZON);
      g.fill();
    });
    wash(g, HORIZON, SKY_HEIGHT - HORIZON, theme.sea);
    for (let i = 0; i < 680; i++) {
      const x = random() * WIDTH;
      const y = HORIZON + random() * 33;
      const distance = Math.abs(x - sunX);
      g.fillStyle = distance < 25 + random() * 66 ? theme.sun + 'aa' :
        (i % 2 ? '#ffffff43' : '#03246424');
      g.fillRect(x, y, 2 + random() * 22, 0.6 + random() * 1.1);
    }
  }

  function paintHarbour(g, theme, city, random) {
    const [dark, glass, edge] = theme.city;
    for (const [start, end] of [[0, 181], [493, 688], [956, 1440]]) {
      for (let x = start; x < end; x += 12 + Math.floor(random() * 17)) {
        const height = Math.round((12 + random() * 59) * (start === 493 ? 0.49 : 1));
        const width = Math.round(13 + random() * 23);
        const y = HORIZON - height;
        const face = Math.round(width * 0.71);
        g.fillStyle = dark;
        g.fillRect(x, y, width, height);
        g.fillRect(x + 4, y - 4, width * 0.52, 5);
        if (height > 51) g.fillRect(x + 6, y - 14, 1.4, 13);
        g.fillStyle = glass;
        g.fillRect(x, y, face, height);
        g.fillStyle = edge;
        g.fillRect(x, y, width - 1, 1.6);
        g.fillRect(x, y, 1.6, height);
        for (let row = 4; row < height - 3; row += 5) {
          for (let col = 3; col < face - 2; col += 5) {
            g.fillStyle = random() < 0.2 + theme.night * 0.4 ? edge : dark + '8a';
            g.fillRect(x + col, y + row, 3.4, 2.1);
          }
        }
        g.fillStyle = dark + '3b';
        g.fillRect(x, HORIZON, width, 4 + random() * 11);
        if (theme.night > 0.2) {
          g.fillStyle = city === 3 && x % 2 ? '#f297c885' : '#ffd79d89';
          for (let i = 0; i < 5; i++) g.fillRect(x + random() * 5, HORIZON + i * 3, 5, 1.6);
        }
      }
    }
    // Cable-stayed steel bridge, with pylons extending down into the water.
    const left = 203;
    const right = 583;
    const cable = city === 3 ? '#ffd38a' : theme.bridge;
    for (const tower of [left, right]) {
      for (let i = 1; i <= 16; i++) {
        const anchor = 28 + i * 2;
        const leftSpan = tower === left ? 7 : 11.8;
        const rightSpan = tower === right ? 6 : 11.8;
        stroke(g, cable, 1.1, tower - i * leftSpan, 89, tower, anchor, tower + i * rightSpan, 89);
      }
      g.fillStyle = theme.bridge;
      g.fillRect(tower - 4.5, 22, 9, 88);
      g.fillRect(tower - 10, 104, 20, 7);
      g.fillStyle = '#fff9d978';
      g.fillRect(tower - 4, 22, 2, 80);
      oval(g, tower, 22, 2, 2, '#fff8ca');
    }
    stroke(g, '#253550', 5, 87, 92, 680, 92);
    stroke(g, theme.bridge, 4, 87, 90, 680, 90);
    stroke(g, '#ffe6ad', 1, 87, 88, 680, 88);
    for (let x = 90; x < 680; x += 21) {
      g.fillStyle = theme.night > 0.3 ? '#ffdc88' : '#e9f8fd';
      g.fillRect(x, 86.5, 3, 1.5);
    }
  }

  function paintTrees(g, colors, random) {
    for (const [x, size] of [[0, 78], [82, 41], [141, 23], [189, 10],
      [1239, 13], [1301, 27], [1377, 42], [1440, 69]]) {
      const center = 137 - size * 0.3;
      oval(g, x, center, size, size * 0.65, colors[0]);
      for (let i = 0; i < 30; i++) {
        const angle = random() * Math.PI;
        const width = size * (0.13 + random() * 0.18);
        const tx = x + Math.cos(angle) * size * (0.45 + random() * 0.49);
        const ty = center - Math.sin(angle) * size * (0.24 + random() * 0.42);
        oval(g, tx, ty, width, width * 0.86, colors[1]);
        oval(g, tx - width * 0.16, ty - width * 0.34, width * 0.76, width * 0.49, colors[2]);
        for (let j = 0; j < 7; j++) {
          const leafX = tx + (random() - 0.5) * 2 * width;
          const leafY = ty + (random() - 0.5) * 1.6 * width;
          oval(g, leafX, leafY, 0.2 * width, 0.14 * width, colors[j % 3]);
        }
      }
    }
  }

  function makePanorama(city, bay) {
    const theme = themes[city];
    const random = noise(147);
    const g = makeLayer(WIDTH, SKY_HEIGHT);
    if (bay && city === 0) {
      // The same bay as the title screen, framed above the traffic.
      g.drawImage(bay, bay.width * 0.51, bay.height * 0.292, bay.width * 0.48,
        bay.height * 0.24, 0, 0, WIDTH, SKY_HEIGHT);
    } else {
      paintCoast(g, theme, city, random);
      // Hold the skyline in place across light changes, even when stars
      // consume a different number of random values above.
      paintHarbour(g, theme, city, noise(673));
    }
    paintTrees(g, theme.leaves, noise(482));
    return g.canvas;
  }

  function makeClouds() {
    const g = makeLayer(WIDTH, 64);
    const random = noise(2381);
    for (let i = 0; i < 7; i++) {
      const x = 98 + 204 * i;
      const y = 28 + random() * 22;
      const height = 7 + 16 * random();
      for (let j = 0; j < 18; j++) {
        const delta = random() * 130 - 65;
        const rise = (1 - Math.abs(delta) / 65) * height * random();
        oval(g, x + delta, y - rise, 10 + 14 * random(), 3 + rise * 0.65, '#fffaee83');
      }
    }
    return g.canvas;
  }

  function makeFerrisWheel() {
    const g = makeLayer(100, 100);
    g.translate(50, 50);
    for (let i = 0; i < 16; i++) {
      stroke(g, '#f1fbff', 1.1, 0, 0, 0, -40);
      stroke(g, '#f9e6c5', 0.8, 0, -41, 14.5, -33);
      oval(g, 0, -41, 4.5, 4.5, ['#ff483d', '#fbd339', '#26ccc2', '#ff7d37'][i % 4]);
      oval(g, 0, -41, 2.3, 2.3, '#fff5db');
      g.rotate(TAU / 16);
    }
    for (const radius of [35, 41]) {
      g.beginPath();
      g.arc(0, 0, radius, 0, TAU);
      g.strokeStyle = '#fff7c1';
      g.stroke();
    }
    oval(g, 0, 0, 6, 6, '#f64946');
    return g.canvas;
  }

  function animateHarbour(g, time, wheel, darkness, clouds) {
    const cloudX = (time * 3.2) % WIDTH;
    g.save();
    g.globalAlpha = 0.24 * (1 - darkness);
    g.drawImage(clouds, cloudX, 0);
    g.drawImage(clouds, cloudX - WIDTH, 0);
    g.restore();
    g.save();
    g.translate(1087, 72);
    stroke(g, '#18375a', 5, -18, 34, 0, 0, 18, 34);
    stroke(g, '#eaf8fb', 2, -18, 34, 0, 0, 18, 34);
    g.rotate(time * 0.14);
    g.drawImage(wheel, -50, -50);
    g.restore();

    const x = 620 - (time * 6.4) % 380;
    const y = 117 + Math.cos(time * 1.8) * 0.7;
    g.save();
    g.globalAlpha = Math.min(1, (620 - x) / 28, (x - 240) / 25);
    stroke(g, '#fffce6', 1, x, y - 16, x, y);
    stroke(g, '#fffbd0aa', 1, x + 6, y + 5, x + 27, y + 5);
    stroke(g, '#20335c', 3, x - 12, y, x - 8, y + 3, x + 8, y + 3, x + 10, y);
    g.beginPath();
    g.moveTo(x - 1, y - 16);
    g.lineTo(x - 10, y - 2);
    g.lineTo(x - 1, y - 2);
    g.fillStyle = '#fff8e8';
    g.fill();
    stroke(g, '#ff5d3e', 4, x + 3, y - 10, x + 7, y - 2);
    g.restore();

    for (let i = 0; i < 20; i++) {
      const lightX = 205 + (i * 103 + 12 * time) % 455;
      const lightY = 112 + (i * 71) % 19;
      const length = 2.8 + Math.sin(i * 5 + time * 3) * 2.5;
      g.fillStyle = '#fffdd2dd';
      g.fillRect(lightX, lightY, length, 1);
    }
    if (darkness < 0.65) {
      for (let i = 0; i < 4; i++) {
        const birdX = ((time * 24 + 610 + i * 19) % 1490) - 23;
        const birdY = 48 - i * 4 + Math.sin(time + i) * 3;
        const wing = Math.sin(time * 5 + i) * 2;
        stroke(g, '#24567e', 1.5, birdX - 5, birdY - wing, birdX, birdY + 1, birdX + 5, birdY - wing);
      }
    }
  }

  function roadGrain() {
    const g = makeLayer(256, 256);
    const random = noise(76891);
    const pixels = g.createImageData(256, 256);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const light = random() > 0.62 ? 255 : 0;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = light;
      pixels.data[i + 3] = random() * (light ? 12 : 34);
    }
    g.putImageData(pixels, 0, 0);
    return g.canvas;
  }

  function paintGuardrail(g, y) {
    wash(g, y + 2, 19, ['#06101ee0', '#04142100']);
    for (let x = 30; x < WIDTH; x += 72) {
      g.fillStyle = '#33485a';
      g.fillRect(x, y - 3, 10, 17);
      g.fillStyle = '#b9ccd0';
      g.fillRect(x + 1, y - 3, 5, 16);
    }
    wash(g, y, 10, ['#fafbef', '#becdd3', '#839399', '#c1d0da', '#45586a']);
    for (let x = 30; x < WIDTH; x += 72) {
      g.fillStyle = '#344355';
      g.fillRect(x + 3, y + 4, 3, 2);
      g.fillRect(x + 41, y + 1, 12, 8);
      g.fillStyle = '#ff8c23';
      g.fillRect(x + 42, y + 2, 10, 5);
      g.fillStyle = '#ffe9a6';
      g.fillRect(x + 42, y + 2, 10, 1.5);
    }
  }

  function makeRoad(world) {
    const {lanes, laneHeight, roadTop, roadBottom} = world;
    const g = makeLayer(WIDTH, 810);
    wash(g, 140, 670, ['#49606d', '#22364b', '#3b4d5a']);
    for (const shoulder of [145, roadBottom + 6]) {
      wash(g, shoulder, 93, ['#405b68', '#526b76', '#4a616e']);
      for (let x = -40; x < WIDTH; x += 40) {
        stroke(g, '#e1fbff11', 9, x, shoulder + 92, x + 70, shoulder);
      }
    }
    for (let i = 0; i < lanes; i++) {
      const y = roadTop + laneHeight * i;
      wash(g, y, laneHeight + 1, ['#404c59', '#374454', '#3e4b59', '#354453', '#424d5b']);
      // Wheel paths are slightly polished and interrupted by joint repairs.
      for (const offset of [0.28, 0.74]) {
        wash(g, y + (offset - 0.1) * laneHeight, laneHeight * 0.22, ['#080d1a00', '#080d1a21', '#080d1a00']);
      }
      if (i > 0) {
        for (let x = 20; x < WIDTH; x += 120) {
          g.fillStyle = '#1e2c3a';
          g.fillRect(x, y - 2, 72, 6);
          g.fillStyle = '#d6e3e2';
          g.fillRect(x, y - 3, 72, 5);
          g.fillStyle = '#ffffff';
          g.fillRect(x, y - 3, 72, 1.2);
          g.fillStyle = '#102334';
          g.fillRect(x + 92, y - 3, 8, 6);
          g.fillStyle = '#b6f4ec';
          g.fillRect(x + 93, y - 2, 6, 3);
        }
      }
    }
    for (const edge of [roadTop, roadBottom]) {
      g.fillStyle = '#213446';
      g.fillRect(0, edge - 6, WIDTH, 12);
      g.fillStyle = '#ffce4b';
      g.fillRect(0, edge - 3, WIDTH, 6);
      g.fillStyle = '#ffedab';
      g.fillRect(0, edge - 3, WIDTH, 1.2);
      for (let x = 0; x < WIDTH; x += 72) {
        g.fillStyle = '#273645';
        g.fillRect(x, edge - 5, 12, 10);
        g.fillStyle = '#ff9f1a';
        g.fillRect(x + 2, edge - 3, 8, 6);
        g.fillStyle = '#ffea90';
        g.fillRect(x + 2, edge - 3, 8, 2);
      }
    }
    g.fillStyle = g.createPattern(roadGrain(), 'repeat');
    g.fillRect(0, 143, WIDTH, 667);
    for (const y of [148, 780]) {
      for (let x = 0; x < WIDTH; x += 48) {
        g.fillStyle = x % 96 === 0 ? '#ea5441' : '#edf0e5';
        g.fillRect(x, y, 48, 10);
        g.fillStyle = '#0d263f66';
        g.fillRect(x, y + 7, 48, 3);
      }
    }
    paintGuardrail(g, 137);
    paintGuardrail(g, 791);
    return g.canvas;
  }

  function loadVehicle(name, metadata) {
    const image = new Image();
    const vehicle = {image, wheels: [], lamp: metadata.lamp, tail: metadata.tail};
    image.onload = () => {
      // Face every asset to the right, including the front drum of the roller.
      const source = makeLayer(image.width, image.height);
      if (metadata.reversed) {
        source.translate(image.width, 0);
        source.scale(-1, 1);
      }
      source.drawImage(image, 0, 0);
      vehicle.body = source.canvas;
      for (const [cx, y, radius] of metadata.wheels) {
        const x = metadata.reversed ? image.width - cx : cx;
        const wheel = makeLayer(radius * 2, radius * 2);
        wheel.beginPath();
        wheel.arc(radius, radius, radius, 0, TAU);
        wheel.clip();
        wheel.drawImage(source.canvas, radius - x, radius - y);
        vehicle.wheels.push({image: wheel.canvas, x, y, radius});
      }
    };
    image.src = 'assets/cars/' + name + '.png';
    return vehicle;
  }

  function drawWheels(g, sprite, car) {
    const source = sprite.body;
    g.save();
    g.translate(-car.w / 2, -car.h / 2);
    g.scale(car.w / source.width, car.h / source.height);
    for (const wheel of sprite.wheels) {
      g.save();
      g.translate(wheel.x, wheel.y);
      const radius = (source.height - wheel.y) * car.h / source.height;
      g.rotate((car.distance / radius) % TAU);
      g.drawImage(wheel.image, -wheel.radius, -wheel.radius);
      g.restore();
    }
    g.restore();
  }

  class TrafficScenery {
    constructor() {
      this.vehicles = new Map();
      for (const [name, metadata] of Object.entries(vehicles)) {
        this.vehicles.set(name, loadVehicle(name, metadata));
      }
      this.ferrisWheel = makeFerrisWheel();
      this.clouds = makeClouds();
      this.headlight = makeGlow('#ffeed2');
      this.beam = makeBeam();
      this.brakelight = makeGlow('#ff240f');
      this.indicator = makeGlow('#ff9d16');
      this.panoramas = [];
      this.darkness = 0;
      const bay = new Image();
      bay.onload = () => {
        this.panoramas[0] = makePanorama(0, bay);
      };
      bay.src = 'assets/bay.webp';
    }

    panorama(index) {
      this.panoramas[index] ??= makePanorama(index);
      return this.panoramas[index];
    }

    drawRoad(g, world) {
      const {lanes, city, time} = world;
      if (city !== this.lastCity) {
        this.lastCity = city;
        const next = (city + 1) % themes.length;
        if (!this.panoramas[next] && window.requestIdleCallback) {
          window.requestIdleCallback(() => this.panorama(next));
        }
      }
      if (this.lanes !== lanes) {
        this.road = makeRoad(world);
        this.lanes = lanes;
      }
      const previous = (city + themes.length - 1) % themes.length;
      const fraction = time < 35 ? 1 : Math.min(1, (time % 35) / 2.8);
      const blend = fraction * fraction * (3 - 2 * fraction);
      const theme = themes[city];
      this.darkness = themes[previous].night * (1 - blend) + theme.night * blend;

      g.save();
      if (blend < 1) g.drawImage(this.panorama(previous), 0, 0);
      g.globalAlpha = blend;
      g.drawImage(this.panorama(city), 0, 0);
      g.globalAlpha = 1;
      animateHarbour(g, time, this.ferrisWheel, this.darkness, this.clouds);
      g.drawImage(this.road, 0, 0);
      if (blend < 1) {
        g.fillStyle = themes[previous].tint;
        g.globalAlpha = themes[previous].shade * (1 - blend);
        g.fillRect(0, 137, WIDTH, 673);
      }
      g.fillStyle = theme.tint;
      g.globalAlpha = theme.shade * blend;
      g.fillRect(0, 137, WIDTH, 673);
      g.restore();
    }

    drawCar(g, world, car) {
      const {w, h, x, y, dir, changing, braking} = car;
      if (x + w < 0 || x - w > WIDTH) return;
      const sprite = this.vehicles.get(car.type);
      const speed = Math.abs(car.vx);
      const moving = Math.min(1, speed / 130);
      const bob = Math.sin(car.distance / 11 + car.id) * 0.75 * moving;
      const lean = changing ? Math.sin(car.progress * Math.PI) * car.turn : 0;
      const rear = -w / 2;
      const front = w / 2;
      g.save();
      g.translate(x, y);
      g.scale(dir, 1);
      oval(g, -w * 0.02, h * 0.45, w * 0.55, h * 0.17, '#01112735');
      oval(g, 0, h * 0.46, w * 0.49, h * 0.12, '#00081977');
      oval(g, 0, h * 0.46, w * 0.42, h * 0.07, '#00040fc4');
      if (speed > 240 || changing) {
        const length = Math.min(60, speed * 0.13);
        const flutter = Math.cos(car.distance / 15) * 6;
        stroke(g, '#c1eeff87', 1.8, rear - length - flutter, h * 0.22, rear, h * 0.22);
        stroke(g, '#ffffff54', 1.2, rear - length * 0.55 + flutter, 0, rear, 0);
      }
      g.translate(0, bob);
      g.rotate(lean * 0.105 - Math.max(-1, Math.min(1, car.accel / 350)) * 0.022);
      if (!sprite?.body) {
        g.fillStyle = '#ffa629';
        g.beginPath();
        g.roundRect(rear, -h * 0.3, w, h * 0.72, h * 0.2);
        g.fill();
        oval(g, w * 0.31, h * 0.32, h * 0.18, h * 0.18, '#101828');
        oval(g, -w * 0.31, h * 0.32, h * 0.18, h * 0.18, '#101828');
        g.restore();
        return;
      }
      const lampY = (sprite.lamp - 0.5) * h;
      if (this.darkness > 0.15 && !car.parked) {
        g.save();
        g.globalAlpha *= this.darkness;
        g.drawImage(this.beam, front - 4, lampY - 13);
        g.restore();
      }
      g.drawImage(sprite.body, rear, -h / 2, w, h);
      drawWheels(g, sprite, car);
      const lampSize = 10 + 17 * this.darkness;
      if (!car.parked) {
        g.drawImage(this.headlight, front - lampSize / 2 - 3, lampY - lampSize / 2, lampSize, lampSize);
      }
      const flashing = (car.stuck || car.parked || changing) && world.time % 0.52 < 0.3;
      const tailSize = braking || flashing ? 33 : 10 + this.darkness * 6;
      const tail = flashing ? this.indicator : this.brakelight;
      const tailX = rear + w * sprite.tail[0];
      const tailY = h * (sprite.tail[1] - 0.5);
      g.drawImage(tail, tailX - tailSize / 2, tailY - tailSize / 2, tailSize, tailSize);
      if (flashing) g.drawImage(tail, front - 16, lampY - 11, 21, 21);
      g.restore();
    }
  }

  window.TrafficScenery = TrafficScenery;
})();
