// Each wall has its own local coordinates. Positive z points into the room.
// Batch the decorations by wall so even a shelf of books costs one draw call.
export function buildRoom(THREE, roomId) {
  const room = new THREE.Group();
  const kitchen = roomId === 'kitchen';
  const bedroom = roomId === 'bedroom';
  const cream = 0xfff3ce;
  const wood = 0xce7846;
  const walnut = 0x8c4f3e;
  const coral = 0xff5d51;
  const gold = 0xffbc31;
  const blue = 0x397edf;
  const mint = 0x38c4b6;
  const grape = 0x865ac7;
  const ink = 0x323656;
  const paints = [coral, gold, mint, blue, grape, cream];
  const paint = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 26, specular: 0x16131a });
  const daylight = new THREE.MeshBasicMaterial({ vertexColors: true });
  const shading = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  });
  const unitBox = new THREE.BoxGeometry();
  const softBox = new THREE.BoxGeometry(2, 2, 2, 3, 3, 3);
  const sphere = new THREE.SphereGeometry(1, 14, 10);
  const hoop = new THREE.TorusGeometry(1, 0.19, 8, 20);
  const tube = new THREE.CylinderGeometry(1, 1, 1, 24);
  const shadowDisc = new THREE.CircleGeometry(1, 24);
  const halfPi = Math.PI / 2;
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const color = new THREE.Color();
  const normalMatrix = new THREE.Matrix3();
  let frame = new THREE.Matrix4();
  let batches;

  // Round over the edges in world units, even on long, narrow pieces.
  const bevels = softBox.attributes.normal;
  for (let i = 0; i < bevels.count; i++) {
    point.fromBufferAttribute(softBox.attributes.position, i);
    normal.set(...point.toArray().map(n => Math.abs(n) > 0.5 ? Math.sign(n) : 0)).normalize();
    bevels.setXYZ(i, normal.x, normal.y, normal.z);
  }

  function place(x, y, z, yaw, draw) {
    const parent = frame;
    frame = parent.clone().multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    draw();
    frame = parent;
  }

  function section(x, z, yaw, draw) {
    batches = new Map();
    place(x, 0, z, yaw, draw);
    for (const [material, data] of batches) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, material === shading ? 4 : 3));
      geometry.setIndex(data.indices);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = draw !== floor && material === paint;
      room.add(mesh);
    }
  }

  function add(shape, tint, x, y, z, w, h, d, rx = 0, rz = 0, material = paint, bevel = 0) {
    if (!batches.has(material)) {
      batches.set(material, { positions: [], normals: [], colors: [], indices: [] });
    }
    const data = batches.get(material);
    const offset = data.positions.length / 3;
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz));
    if (!bevel) matrix.scale(point.set(w, h, d));
    matrix.setPosition(x, y, z).premultiply(frame);
    normalMatrix.getNormalMatrix(matrix);
    color.setHex(tint);
    const { position, normal: normals } = shape.attributes;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      normal.fromBufferAttribute(normals, i);
      if (bevel) {
        point.set(Math.sign(point.x) * (w / 2 - bevel), Math.sign(point.y) * (h / 2 - bevel),
          Math.sign(point.z) * (d / 2 - bevel)).addScaledVector(normal, bevel);
      }
      point.applyMatrix4(matrix);
      normal.applyNormalMatrix(normalMatrix);
      data.positions.push(point.x, point.y, point.z);
      data.normals.push(normal.x, normal.y, normal.z);
      data.colors.push(color.r, color.g, color.b);
      if (material === shading) data.colors.push(i === 0 ? 0.52 : 0);
    }
    for (const index of shape.index.array) data.indices.push(offset + index);
  }

  function box(x, y, z, w, h, d, tint, radius = 0, tilt = 0) {
    add(radius ? softBox : unitBox, tint, x, y, z, w, h, d, 0, tilt, paint, Math.min(radius, w / 2, h / 2, d / 2));
  }

  function ball(x, y, z, a, b, c, tint, tilt = 0) {
    add(sphere, tint, x, y, z, a, b, c, 0, tilt);
  }

  function round(x, y, z, radius, height, tint, top = radius) {
    const cylinder = top === radius ? tube : new THREE.CylinderGeometry(top / radius, 1, 1, 24);
    add(cylinder, tint, x, y, z, radius, height, radius);
  }

  function shadow(x, z, w, d, height = 0) {
    add(shadowDisc, 0x552c42, x, height + 0.018, z, w, d, 1, -halfPi, 0, shading);
  }

  function floor() {
    const planks = bedroom ? [0xe2aa85, 0xe9b692, 0xeebf9d] : [0xf7c883, 0xeeb474, 0xffcf8d];
    box(0, -0.22, 0, 130, 0.3, 108, kitchen ? 0x8da7a6 : 0xb37756);
    for (let row = 0; row < 18; row++) {
      const z = row * 6 - 51;
      let left = -65;
      for (let col = 0; left < 65; col++) {
        const span = kitchen ? 6 : col === 0 ? 10 + (row * 13) % 22 : 33;
        const width = Math.min(65 - left, span);
        const x = left + width / 2;
        const tile = (row + col) % 2 ? 0xffedcb : 0x9cdcd2;
        box(x, -0.05, z, width - 0.065, 0.1, 5.93, kitchen ? tile : planks[(row + col * 2) % 3]);
        if (!kitchen && width > 10) {
          const highlight = (row + col) % 2 ? 0xffdcac : 0xde9e73;
          box(x, 0.003, z - 1.96, width * 0.62, 0.004, 0.055, highlight);
          box(x - 2, 0.003, z + 1.83, width * 0.29, 0.004, 0.075, highlight);
        }
        left += width;
      }
    }
    box(0, 46.5, 0, 130, 1, 108, cream);
  }

  function wall(width) {
    const upper = kitchen ? 0xffd796 : bedroom ? 0x998add : 0xffddae;
    const lower = kitchen ? 0x54b5b1 : bedroom ? 0x6056b0 : 0x63b9bb;
    box(0, 23, -0.5, width, 46, 1, upper);
    for (let x = -width / 2 + 3; x < width / 2; x += 6) {
      if (bedroom) {
        for (let y = 14; y < 44; y += 8) {
          box(x, y + (x % 4), 0.04, 0.8, 0.8, 0.05, 0xc8bcff, 0, 0.785);
        }
      } else {
        box(x, 24, 0.03, 2.2, 42, 0.05, kitchen ? 0xffe4ac : 0xffe6c6);
      }
      box(x, 5, 0.28, 5.89, 10, 0.5, lower);
    }
    box(0, 10, 0.55, width, 0.95, 1, cream, 0.18);
    box(0, 1, 0.65, width, 2, 1, cream, 0.16);
    box(0, 45, 0.6, width, 2, 1.5, cream, 0.3);
    shadow(0, 0.5, width * 0.65, 7);
  }

  function windowFrame(x, curtain) {
    place(x, 25, 1, 0, () => {
      box(0, 0, 0, 33, 27, 1, cream, 0.4);
      add(unitBox, bedroom ? 0x4768c8 : 0x84dafa, 0, 0, 0.55, 30, 24, 0.12, 0, 0, daylight);
      add(sphere, 0xfff4ac, 7, 6, 0.68, 3.2, 3.2, 0.05, 0, 0, daylight);
      for (const [cx, cy] of [[-8, 5], [7, -4]]) {
        for (let i = -1; i <= 1; i++) {
          add(sphere, 0xfff7e9, cx + 2.2 * i, cy, 0.8, 2.6, i ? 1.4 : 2.6, 0.08, 0, 0, daylight);
        }
      }
      for (let i = -2; i <= 2; i++) {
        ball(i * 6, -12, 0.82, 3.6, i % 2 ? 5 : 3.8, 0.15, bedroom ? 0x5260a5 : 0x65bf94);
      }
      box(0, -13, 1.2, 36, 1.3, 3, cream, 0.25);
      box(0, 0, 1.16, 1.1, 25, 0.7, cream);
      box(0, 1, 1.16, 31, 1.1, 0.7, cream);
      box(0, 14, 1.8, 42, 0.7, 0.8, walnut, 0.3);
      for (const side of [-1, 1]) {
        for (let fold = 0; fold < 4; fold++) {
          box(side * (13 + fold * 1.8), -0.5, 2.5, 2.1, 29, 2.1, curtain, 1);
        }
        box(side * 15.7, -5, 2.7, 8, 1.7, 2.6, gold, 0.45);
      }
    });
  }

  function picture(x, y, scale) {
    place(x, y, 0.75, 0, () => {
      box(0, 0, 0, 24 * scale, 17 * scale, 1, walnut, 0.3);
      box(0, 0, 0.59, 22 * scale, 15 * scale, 0.3, cream);
      box(0, 0, 0.8, 20 * scale, 13 * scale, 0.2, 0x99dcef);
      ball(5 * scale, 3 * scale, 1, 2 * scale, 2 * scale, 0.09, gold);
      for (const side of [-1, 1]) {
        ball(side * 3.9 * scale, -3 * scale, 1.1 + side * 0.1, 5.9 * scale, 3.3 * scale, 0.09, side < 0 ? mint : blue);
      }
    });
  }

  function plant(x, base = 0, z = 6) {
    place(x, base, z, 0, () => {
      shadow(0, 0, 6, 5);
      round(0, 3.4, 0, 2.8, 6.8, coral, 4);
      round(0, 6.6, 0, 4.3, 1.3, cream);
      round(0, 7.3, 0, 3.7, 0.25, walnut);
      for (let i = 0; i < 7; i++) {
        ball(0.86 * (i - 3), 11 + (3 - Math.abs(i - 3)) * 1.8, (i % 3 - 1) * 1.3,
          1.6, 6.8, 1.2, [0x229876, 0x65c666, 0x30b885][i % 3], (3 - i) * 0.27);
      }
    });
  }

  function lamp(x, y) {
    place(x, y, 6, 0, () => {
      shadow(0, 0, 6, 5);
      round(0, 0.5, 0, 3.5, 1, walnut);
      round(0, 8, 0, 0.55, 15, gold);
      round(0, 17, 0, 5.4, 8, 0xffc35c, 3.25);
      round(0, 13.1, 0, 5.55, 0.6, cream);
      round(0, 21, 0, 3.35, 0.55, cream);
      ball(0, 12.9, 0, 1.8, 1.8, 1.8, 0xffeb98);
    });
  }

  function books(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      const h = 5 + (i * 5) % 4;
      const left = x + i * 1.88;
      box(left, y + h / 2, z, 1.75, h, 5.5, paints[i % 6], 0.24);
      box(left, y + 1.2, z + 2.78, 1.53, 0.4, 0.13, cream);
      box(left, y + h - 1.3, z + 2.78, 1.53, 0.23, 0.13, cream);
    }
  }

  function shelf(x) {
    place(x, 0, 0, 0, () => {
      shadow(0, 6, 16, 9);
      box(0, 16, 1.5, 25, 32, 1, walnut);
      for (const side of [-12, 12]) box(side, 16, 5.5, 1.7, 32, 10, wood, 0.3);
      for (const y of [1, 11, 21, 31]) box(0, y, 5.5, 25, 1.4, 10, wood, 0.3);
      books(-10, 11.7, 6, 7);
      books(-2, 21.7, 6, 7);
      ball(-7, 25, 6, 3.3, 3.3, 3.3, coral);
      for (const side of [-1, 1]) {
        box(side * 5.5, 5.3, 6, 10, 7.2, 8, side === 1 ? mint : gold, 0.65);
        box(side * 5.5, 6, 10, 4, 1.1, 0.4, walnut, 0.2);
      }
    });
  }

  function sofa() {
    const fabric = 0x258fa9;
    shadow(0, 7.5, 36, 10);
    for (const side of [-1, 1]) {
      box(22 * side, 1.5, 8, 3, 3, 3, walnut, 0.35);
      box(24 * side, 9.3, 6.2, 5, 13, 11.5, fabric, 1.8);
      box(10.8 * side, 13, 3, 21.5, 18, 5, 0x40b5c9, 2.1);
      box(10.8 * side, 7.4, 7.7, 21.5, 5, 8.4, 0x53c6d6, 1.85);
      box(15 * side, 14.2, 7, 8.9, 8.9, 4.1, side > 0 ? gold : coral, 1.85, -side * 0.28);
      ball(15 * side, 14.2, 9, 0.85, 0.85, 0.37, cream);
    }
    box(0, 4, 6, 49, 3.8, 11.5, fabric, 1);
    picture(0, 33, 1.04);
  }

  function television() {
    shadow(0, 6, 31, 11);
    box(0, 5.9, 6, 46, 9, 10, wood, 0.8);
    for (const x of [-15, 0, 15]) {
      box(x, 6, 11, 14.2, 7.2, 0.7, 0xffc385, 0.3);
      box(x, 7, 11.6, 4, 0.85, 0.65, walnut, 0.18);
    }
    box(0, 12.3, 5, 6, 4, 2, ink);
    box(0, 23, 5, 36, 20, 2, ink, 0.9);
    box(0, 23, 6.1, 34, 18, 0.3, 0x284977);
    ball(0, 23, 6.6, 5.2, 5.2, 0.2, gold);
    box(0, 23, 6.89, 15, 1.1, 0.3, cream, 0.15, 0.38);
    for (const x of [-12, 10, 13, -9]) {
      box(x, 23 + x % 7, 6.4, 0.95, 0.95, 0.1, cream, 0, 0.78);
    }
  }

  function playBrick(x, y, z, size, tint, yaw) {
    place(x, y, z, yaw, () => {
      if (!y) shadow(0, 0, size, size);
      box(0, size / 2, 0, size, size, size, tint, size * 0.09);
      for (let side = 0; side < 4; side++) {
        place(0, 0, 0, side * halfPi, () => {
          box(0, size / 2, size / 2, size * 0.73, size * 0.73, 0.12, cream, 0.06);
          box(0, size / 2, size / 2 + 0.09, size * 0.38, size * 0.38, 0.12, tint, 0.06, 0.785);
        });
      }
    });
  }

  function toyCastle() {
    box(0, 0.06, 0, 25, 0.1, 15, 0xe3454e);
    box(0, 0.12, 0, 23.3, 0.04, 13.4, 0xffdb8c);
    box(0, 0.15, 0, 22.5, 0.03, 12.6, 0xe9595b);
    shadow(0, 0, 13, 8, 0.17);
    for (const side of [-1, 1]) {
      const x = side * 7;
      round(x, 5, 0, 3.6, 9.8, side < 0 ? mint : blue);
      round(x, 10, 0, 3.95, 1, cream);
      round(x, 14, 0, 4.4, 7.2, coral, 0);
      ball(x, 17.7, 0, 0.64, 0.64, 0.64, gold);
      for (const z of [-3.57, 3.57]) box(x, 7.2, z, 1.55, 2.9, 0.45, ink, 0.22);
    }
    box(0, 8.3, 0, 8, 3.3, 5.2, gold, 0.45);
    for (const x of [-2.8, 0, 2.8]) box(x, 10.5, 0, 1.6, 1.6, 5, cream, 0.3);
    playBrick(-3, 0.17, 4.55, 3.35, grape, 0.28);
    playBrick(3, 0.17, -4.65, 3.8, coral, 0.18);
  }

  function cabinet(x, width, oven = false) {
    place(x, 0, 0, 0, () => {
      shadow(0, 6, width * 0.8, 10);
      box(0, 1, 5, width - 1, 2, 8, 0x207e82);
      box(0, 9.9, 5.6, width, 17.5, 10.5, oven ? cream : 0x41aeae, 0.53);
      box(0, 19, 5.9, width + 0.15, 1.6, 11.8, cream, 0.42);
      if (oven) {
        box(0, 8.3, 11, width - 2, 11.6, 0.58, ink, 0.28);
        box(0, 8, 11.35, width - 4, 7.5, 0.27, 0x764e59);
        for (const cx of [-6, 0, 6]) {
          add(tube, coral, cx, 16.3, 11.36, 1.2, 0.9, 1.2, halfPi);
          box(cx, 16.7, 11.88, 0.26, 0.75, 0.08, cream);
        }
        box(0, 12.6, 11.56, width - 4, 1, 0.87, 0x92a2af, 0.35);
      } else {
        for (const side of [-1, 1]) {
          const cx = side * width / 4;
          box(cx, 10, 11, width / 2 - 0.65, 16, 0.8, 0x71d4bc, 0.38);
          box(cx, 10, 11.4, width / 2 - 2.3, 13.7, 0.12, 0x51c7b4);
          ball(side * 1.9, 15, 11.56, 0.74, 0.74, 0.46, gold);
        }
      }
    });
  }

  function fridge(x) {
    place(x, 0, 0, 0, () => {
      shadow(0, 6, 16, 9);
      box(0, 19, 4.5, 23.5, 38, 9, 0xac332e, 1.3);
      box(0, 12, 9.1, 23.5, 23, 3.6, coral, 1.55);
      box(0, 31, 9.1, 23.5, 14.4, 3.6, coral, 1.55);
      for (const y of [19.5, 27]) box(-7.3, y, 11, 6, 1.3, 1.7, cream, 0.55);
      box(3, 17, 11, 7, 8, 0.2, cream, 0, -0.14);
      for (const [x, y, tint] of [[3, 20.5, gold], [-4, 32, mint], [8, 25, blue], [4, 31, gold]]) {
        ball(x, y, 11.3, 1.48, 1.48, 0.55, tint);
      }
    });
  }

  function cookware(x, tint) {
    place(x, 19.8, 6, 0, () => {
      shadow(0, 0, 7, 6);
      round(0, 3.2, 0, 4.4, 6.4, tint, 5.1);
      round(0, 6.5, 0, 5.28, 0.7, cream);
      ball(0, 6.8, 0, 5.1, 1.45, 5.1, tint);
      round(0, 8.7, 0, 1.42, 1.3, ink);
      for (const side of [-1, 1]) box(side * 6, 5.1, 0, 3.8, 1.45, 2.6, ink, 0.54);
    });
  }

  function pancakes() {
    shadow(-3, 0, 10, 8);
    round(-3, 0.58, 0, 6.2, 1.1, 0xf3faff, 7.75);
    for (let i = 0; i < 5; i++) {
      const x = -3 + Math.sin(i * 3.6) * 0.45;
      const y = 2.1 + 1.91 * i;
      round(x, y, 0, 5.8, 1.82, 0xffc973, 6);
      round(x, y + 0.82, 0, 6.07, 0.47, 0xc76b2b, 5.68);
    }
    round(-3, 11, 0, 5.56, 0.4, 0xb75d29);
    for (let i = 0; i < 7; i++) {
      const angle = i * 0.9;
      ball(-3 + 5.8 * Math.cos(angle), 9.25, 5.8 * Math.sin(angle), 0.86, 2.12 + i % 3, 0.87, 0xb75d29);
    }
    place(-3, 12, 0, -0.45, () => box(0, 0, 0, 4.4, 1.6, 3.55, 0xffdf56, 0.42));
    shadow(7.4, 0, 5.6, 6);
    round(7.4, 4.5, 0, 3.6, 9, coral, 4);
    round(7.4, 9, 0, 4.04, 0.46, cream);
    round(7.4, 9.25, 0, 3.52, 0.09, walnut);
    place(7.4, 4.6, 4.3, halfPi, () => add(hoop, coral, 0, 0, 0, 2.3, 2.6, 2.5));
  }

  function bed() {
    shadow(0, 6, 31, 11);
    box(0, 12, 1.6, 47, 24, 3, 0x634496, 1.4);
    for (const side of [-1, 1]) {
      box(22 * side, 5, 9, 2.8, 10, 3, wood, 0.6);
      box(22 * side, 14, 2, 2.8, 28, 3, wood, 0.5);
      ball(22 * side, 28, 2, 2.1, 2.1, 2.1, gold);
      box(10 * side, 15, 5.3, 17, 9, 5.1, cream, 2.2, side * 0.12);
    }
    box(0, 6, 6, 44, 4.5, 10.8, wood, 0.75);
    box(0, 10, 6.5, 43, 4.8, 10.5, cream, 1.5);
    box(0, 10.2, 9.4, 41, 8, 4.8, 0x4998dc, 1.65);
    box(0, 13.3, 9.7, 41, 2.6, 4.4, 0x84d9f1, 0.9);
    for (let x = -17; x <= 17; x += 4.25) box(x, 9.3, 11.78, 1.8, 1.8, 0.16, cream, 0, 0.785);
    ball(1, 34, 1, 5.8, 5.8, 0.55, 0xffdf6c);
    ball(3, 35.5, 1.7, 5.2, 5.2, 0.36, 0x998add);
    for (const x of [-17, -11, 12, 17]) {
      box(x, 36 + x % 4, 1, 2.4, 2.4, 0.13, cream, 0, 0.785);
    }
  }

  function teddy() {
    const fur = 0xb86b3c;
    const muzzle = 0xffd69e;
    shadow(0, 1, 12, 6.8);
    ball(0, 5.6, 0, 5.8, 6.4, 4.2, fur);
    ball(0, 5.4, 2.4, 4.2, 4.2, 2, muzzle);
    ball(0, 14, 0, 7.3, 6.3, 5.3, 0xd98a4d);
    for (const side of [-1, 1]) {
      ball(6.6 * side, 6.5, 0, 2.2, 4.6, 2.6, fur, side * 0.65);
      ball(4.1 * side, 3.1, 3.2, 3.4, 3.2, 3.8, 0xd98a4d);
      ball(4.1 * side, 3.2, 6.42, 2.2, 2, 0.75, muzzle);
      ball(5.5 * side, 18.8, 0, 3, 3, 2.1, fur);
      ball(5.5 * side, 18.8, 1.2, 1.95, 1.95, 1, muzzle);
      ball(2.75 * side, 15.3, 4.88, 0.85, 0.95, 0.68, ink);
      ball(2.75 * side - 0.19, 15.58, 5.45, 0.26, 0.26, 0.16, cream);
      ball(1.7 * side, 9, 4.3, 1.83, 1.43, 0.78, coral, side * 0.18);
    }
    ball(0, 12.8, 4.5, 3.25, 2.3, 1.8, muzzle);
    ball(0, 13.58, 6.2, 1.39, 0.91, 0.74, ink);
    ball(0, 9, 4.9, 1.04, 1.04, 0.85, gold);
    ball(0, 4, -3.7, 1.7, 1.7, 1.7, muzzle);
  }

  function rocket(x) {
    place(x, 0, 6, 0, () => {
      shadow(0, 0, 10, 5);
      round(0, 11, 0, 5, 16, cream);
      round(0, 19, 0, 5.1, 0.94, gold);
      round(0, 23.8, 0, 5, 9, coral, 0.5);
      add(tube, blue, 0, 13, 4.8, 2.6, 1.5, 2.6, halfPi);
      add(hoop, gold, 0, 13, 5.5, 2.3, 2.3, 2.3);
      for (const side of [-1, 1]) {
        box(5 * side, 5.3, 0, 3.8, 10.2, 4.6, coral, 1, side * 0.34);
      }
    });
  }

  section(0, 0, 0, floor);
  section(0, -54, 0, () => {
    wall(130);
    if (kitchen) {
      cabinet(-24, 24);
      cabinet(0, 24, true);
      cabinet(24, 24);
      cookware(0, coral);
      plant(-25, 19.8);
      cabinet(48, 24);
      cookware(48, gold);
      shelf(-49);
      box(0, 38, 5, 16, 13, 8, 0xb1d6d3, 0.6);
      box(0, 32, 6, 26, 3.1, 11.4, 0x5a7e92, 0.7);
    } else {
      windowFrame(0, bedroom ? 0xf57990 : coral);
      lamp(-35, 0);
      plant(35);
      shelf(47);
      picture(-50, 29, 0.94);
      playBrick(-50, 0, 6, 8.4, mint, -0.16);
      playBrick(-50, 8.4, 6, 6.8, gold, 0.28);
      for (let i = 0; i < 5; i++) playBrick(12 - i * 6, 0, 6, 5, paints[i], (i % 2 - 0.5) * 0.36);
      playBrick(2, 5, 6, 5.6, coral, 0.19);
    }
  });
  section(0, 54, Math.PI, () => {
    wall(130);
    windowFrame(-40, kitchen ? coral : grape);
    windowFrame(40, kitchen ? coral : grape);
    if (kitchen) {
      cabinet(0, 36);
      cookware(-8, gold);
      cookware(8, blue);
      picture(0, 36, 0.78);
    } else if (bedroom) {
      rocket(0);
      playBrick(14, 0, 6, 7, mint, 0.24);
      playBrick(-12, 0, 6, 6, gold, -0.21);
    } else television();
  });
  // Racers face the east wall from the starting grid.
  section(65, 0, -halfPi, () => {
    wall(108);
    windowFrame(-27, kitchen ? gold : bedroom ? 0xf57990 : coral);
    if (kitchen) {
      fridge(29);
      cabinet(5, 24);
      cookware(5, mint);
      picture(5, 35, 0.8);
    } else {
      place(16, 0, 0, 0, bedroom ? bed : sofa);
    }
  });
  section(-65, 0, halfPi, () => {
    wall(108);
    windowFrame(0, kitchen ? gold : bedroom ? 0xf57990 : coral);
    if (kitchen) {
      cabinet(-30, 23);
      cookware(-30, coral);
      cabinet(30, 23);
      plant(30, 19.8);
    } else {
      shelf(-30);
      if (bedroom) rocket(32);
      else {
        picture(32, 27, 0.85);
        playBrick(28, 0, 6, 7.6, blue, 0.2);
        playBrick(37, 0, 6, 6.8, coral, -0.14);
        playBrick(32, 7.6, 6, 7.6, gold, -0.33);
      }
    }
  });
  section(0, 0, 0, kitchen ? pancakes : bedroom ? teddy : toyCastle);
  return room;
}
