// One indexed mesh per finish. The four tyres can spin independently of the shell.
function mould(THREE, material) {
  const positions = [];
  const normals = [];
  const colours = [];
  const indices = [];
  const rotation = new THREE.Euler();
  const colour = new THREE.Color();

  function add(geometry, tint, x, y, z, pitch = 0, yaw = 0, roll = 0) {
    geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rotation.set(pitch, yaw, roll)));
    const { position, normal } = geometry.attributes;
    const base = positions.length / 3;
    colour.setHex(tint);
    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i) + x, position.getY(i) + y, position.getZ(i) + z);
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colours.push(colour.r, colour.g, colour.b);
    }
    for (const index of geometry.index.array) indices.push(base + index);
  }

  function box(tint, x, y, z, w, h, d, bevel, pitch, yaw, roll) {
    const radius = Math.min(bevel, w / 2, h / 2, d / 2);
    const segments = radius > 0.07 ? 5 : 3;
    const geo = new THREE.BoxGeometry(1, 1, 1, segments, segments, segments);
    const { position, normal } = geo.attributes;
    const half = new THREE.Vector3(w / 2, h / 2, d / 2).subScalar(radius);
    const corner = new THREE.Vector3();
    const direction = new THREE.Vector3();
    // Project each edge onto a rounded corner, keeping the middle panel flat.
    for (let i = 0; i < position.count; i++) {
      corner.fromBufferAttribute(position, i);
      for (const axis of ['x', 'y', 'z']) {
        const sign = Math.sign(corner[axis]);
        const band = Math.round(Math.abs(corner[axis]) * segments - 0.5);
        direction[axis] = sign * band;
        corner[axis] = sign * half[axis];
      }
      direction.normalize();
      corner.addScaledVector(direction, radius);
      position.setXYZ(i, corner.x, corner.y, corner.z);
      normal.setXYZ(i, direction.x, direction.y, direction.z);
    }
    add(geo, tint, x, y, z, pitch, yaw, roll);
  }

  function oval(tint, x, y, z, w, h, d, roll = 0) {
    const geo = new THREE.SphereGeometry(1, w > 0.5 ? 24 : 12, w > 0.5 ? 16 : 8);
    add(geo.scale(w / 2, h / 2, d / 2), tint, x, y, z, 0, 0, roll);
  }

  function disc(tint, x, y, z, radius, height, across = false) {
    const geo = new THREE.CylinderGeometry(radius, radius, height, 20);
    add(geo, tint, x, y, z, across ? 0 : Math.PI / 2, 0, across ? -Math.PI / 2 : 0);
  }

  function mesh() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geo.setIndex(indices);
    return new THREE.Mesh(geo, material);
  }

  return { add, box, oval, disc, mesh };
}

const ivory = 0xfff4d9;
const ink = 0x192337;
const chrome = 0xa7c5d7;
const honey = 0xffb127;

function wheelMesh(THREE, paint, material) {
  const wheel = mould(THREE, material);
  // Axle runs along X. Two moulded grooves divide the rolling surface.
  const profile = [
    [0.001, -0.15], [0.25, -0.15], [0.3, -0.14], [0.32, -0.106],
    [0.32, -0.055], [0.308, -0.05], [0.308, -0.041], [0.32, -0.036],
    [0.32, 0.036], [0.308, 0.041], [0.308, 0.05], [0.32, 0.055],
    [0.32, 0.106], [0.3, 0.14], [0.26, 0.15], [0.18, 0.154],
  ];
  const section = profile.map(([radius, axis]) => new THREE.Vector2(radius, axis));
  wheel.add(new THREE.LatheGeometry(section, 24), 0x222435, 0, 0, 0, 0, 0, -Math.PI / 2);
  wheel.disc(ivory, 0.15, 0, 0, 0.217, 0.015, true);
  wheel.disc(paint, 0.161, 0, 0, 0.191, 0.015, true);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    const spoke = new THREE.BoxGeometry(0.018, 0.117, 0.037);
    wheel.add(spoke, ivory, 0.173, Math.cos(angle) * 0.111, Math.sin(angle) * 0.111, angle);
  }
  wheel.disc(ink, 0.178, 0, 0, 0.081, 0.028, true);
  wheel.disc(honey, 0.198, 0, 0, 0.053, 0.022, true);
  return wheel.mesh();
}

function driver(THREE, shell, trim, paint) {
  trim.box(ink, 0, 0.75, 0.29, 0.61, 0.42, 0.25, 0.11, 0.18);
  shell.oval(paint, 0, 0.8, 0, 0.56, 0.58, 0.49);
  shell.oval(ivory, 0, 0.914, 0, 0.57, 0.14, 0.53);
  trim.add(new THREE.TorusGeometry(0.205, 0.033, 6, 20), ink, 0, 0.788, -0.373, -0.46);
  for (const side of [-1, 1]) {
    shell.oval(ivory, 0.25 * side, 0.795, -0.165, 0.184, 0.173, 0.386);
    shell.oval(paint, 0.216 * side, 0.822, -0.346, 0.156, 0.173, 0.17);
  }

  shell.oval(paint, 0, 1.231, 0.024, 0.844, 0.779, 0.808);
  const band = new THREE.CylinderGeometry(1, 1, 0.143, 32, 1, true);
  band.scale(0.392, 1, 0.407);
  shell.add(band, ivory, 0, 1.231, 0.024, 0, 0, Math.PI / 2);
  trim.oval(0x301b1d, 0, 1.197, -0.191, 0.831, 0.567, 0.539);
  trim.oval(0xcf772b, 0, 1.191, -0.219, 0.756, 0.505, 0.572);
  trim.oval(0xffcf86, 0, 1.104, -0.454, 0.377, 0.257, 0.182);
  trim.oval(0x62231c, 0, 1.084, -0.538, 0.141, 0.108, 0.037);
  trim.oval(0xff807d, 0, 1.061, -0.552, 0.085, 0.048, 0.015);
  for (const side of [-1, 1]) {
    trim.oval(0xc4702a, side * 0.31, 1.504, 0.02, 0.272, 0.267, 0.155);
    trim.oval(0x944520, side * 0.316, 1.511, -0.035, 0.164, 0.155, 0.072);
    trim.oval(0x331f1d, side * 0.147, 1.322, -0.434, 0.081, 0.023, 0.025, -side * 0.27);
    shell.oval(0x311a18, side * 0.135, 1.222, -0.48, 0.106, 0.128, 0.062);
    shell.oval(0xffffff, side * 0.135 - 0.011, 1.246, -0.51, 0.034, 0.034, 0.013);
    trim.oval(0xffdc97, side * 0.064, 1.138, -0.535, 0.162, 0.099, 0.066);
    trim.disc(ink, 0.394 * side, 1.182, 0, 0.131, 0.077, true);
    shell.disc(ivory, 0.432 * side, 1.182, 0, 0.097, 0.032, true);
    trim.disc(honey, 0.451 * side, 1.182, 0, 0.054, 0.022, true);
  }
  shell.oval(0x411d17, 0, 1.17, -0.56, 0.119, 0.066, 0.058);
}

function numberBadge(THREE, number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff4d9';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#172840';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(64, 64, 57.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#172840';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 94px Arial, sans-serif';
  ctx.fillText(String(number), 60, 70);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ map }));
}

function shadow(THREE) {
  const geo = new THREE.PlaneGeometry(2.45, 3.52, 14, 18);
  const position = geo.attributes.position;
  const colours = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / 1.225;
    const z = position.getY(i) / 1.76;
    const fade = Math.max(0, 1 - (x ** 4 + z ** 4));
    colours.push(0.012, 0.009, 0.023, 0.53 * fade ** 2);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.01;
  return mesh;
}

export function makeKart(THREE, paint, number) {
  const kart = new THREE.Group();
  const enamel = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x686264, shininess: 42 });
  const satin = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x373947, shininess: 16 });
  const shell = mould(THREE, enamel);
  const trim = mould(THREE, satin);
  trim.box(ink, 0, 0.243, 0, 1.056, 0.208, 2.352, 0.083);
  shell.box(paint, 0, 0.414, 0, 1.109, 0.342, 2.372, 0.146);
  shell.box(paint, 0, 0.45, -0.756, 1.037, 0.375, 0.828, 0.125, -0.177);
  shell.box(paint, 0, 0.506, 0.827, 1.09, 0.443, 0.787, 0.097);
  trim.box(ink, 0, 0.29, -1.198, 1.408, 0.178, 0.243, 0.079);
  shell.box(ivory, 0, 0.346, -1.208, 1.396, 0.073, 0.241, 0.034);
  trim.box(ink, 0, 0.434, -1.189, 0.48, 0.114, 0.058, 0.028);
  trim.box(ink, 0, 0.462, 1.21, 1.057, 0.252, 0.09, 0.045);
  trim.box(ink, 0, 0.229, 1.144, 1.139, 0.169, 0.219, 0.057);
  shell.box(paint, 0, 0.928, 1.076, 1.53, 0.111, 0.318, 0.051, -0.12);
  shell.box(ivory, 0, 0.949, 1.225, 1.481, 0.044, 0.049, 0.021);

  for (const side of [-1, 1]) {
    shell.box(ivory, side * 0.102, 0.63, -0.776, 0.088, 0.032, 0.602, 0.013, -0.177);
    shell.box(ivory, side * 0.102, 0.728, 0.834, 0.088, 0.014, 0.614, 0.006);
    shell.box(ivory, side * 0.102, 0.979, 1.078, 0.088, 0.018, 0.265, 0.009, -0.12);
    shell.box(paint, side * 0.599, 0.41, 0, 0.303, 0.342, 0.933, 0.092);
    shell.box(ivory, side * 0.706, 0.367, 0, 0.097, 0.068, 0.754, 0.032);
    for (let i = 0; i < 3; i++) {
      trim.box(ink, side * 0.615, 0.576, 0.066 + i * 0.095, 0.147, 0.03, 0.043, 0.012);
    }
    trim.disc(chrome, side * 0.38, 0.487, -1.15, 0.118, 0.09);
    shell.disc(0xffdf8d, side * 0.38, 0.487, -1.203, 0.096, 0.024);
    shell.oval(0xfffee9, side * 0.38, 0.487, -1.215, 0.151, 0.151, 0.042);
    trim.disc(chrome, side * 0.389, 0.48, 1.25, 0.099, 0.037);
    shell.disc(0xf51437, side * 0.389, 0.48, 1.277, 0.081, 0.039);
    shell.disc(0xff9561, side * 0.389, 0.48, 1.299, 0.045, 0.009);
    trim.disc(chrome, side * 0.207, 0.245, 1.241, 0.113, 0.166);
    trim.disc(0x13192a, side * 0.207, 0.245, 1.325, 0.081, 0.008);
    trim.box(ink, side * 0.408, 0.787, 1.008, 0.062, 0.341, 0.126, 0.019, 0.24);
    shell.box(paint, side * 0.748, 0.946, 1.07, 0.078, 0.193, 0.373, 0.038, -0.12);
  }
  trim.box(honey, 0, 0.47, 1.26, 0.289, 0.098, 0.03, 0.013);
  driver(THREE, shell, trim, paint);
  const helmetBadge = numberBadge(THREE, number);
  helmetBadge.position.set(0, 1.258, 0.433);
  helmetBadge.scale.setScalar(0.151);
  const hoodBadge = helmetBadge.clone();
  hoodBadge.position.set(0, 0.663, -0.779);
  hoodBadge.rotation.set(-Math.PI / 2 - 0.177, 0, Math.PI);
  hoodBadge.scale.setScalar(0.173);
  kart.add(shell.mesh(), trim.mesh(), helmetBadge, hoodBadge, shadow(THREE));

  const tyre = wheelMesh(THREE, paint, satin);
  kart.userData.wheels = [];
  for (const side of [-1, 1]) {
    for (const axle of [-0.828, 0.828]) {
      const wheel = tyre.clone();
      wheel.position.set(side * 0.674, 0.32, axle);
      if (side < 0) wheel.rotation.y = Math.PI;
      kart.userData.wheels.push(wheel);
      kart.add(wheel);
    }
  }
  return kart;
}
