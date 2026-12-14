import * as T from '../lib/three.module.min.js';
import { makeKart } from './kart.js';
import { buildRoom } from './rooms.js';
import { kartScale } from './race.js';

const roadY = 0.17;
function texture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function checker(ctx, width, height, squares) {
  const size = width / squares;
  ctx.fillStyle = '#fffce5';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#172345';
  for (let y = 0; y < height / size; y++) {
    for (let x = y % 2; x < squares; x += 2) ctx.fillRect(x * size, y * size, size, size);
  }
}

function trackSurface(track) {
  const asphalt = texture(512, 512, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, 0);
    gradient.addColorStop(0, '#293351');
    gradient.addColorStop(0.45, '#53658b');
    gradient.addColorStop(1, '#303b61');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 10500; i++) {
      ctx.fillStyle = i % 2 ? '#22426724' : '#cce7ff13';
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.4, 2.5);
    }
    ctx.fillStyle = '#fff9ed';
    for (const x of [14, 492]) ctx.fillRect(x, 0, 6, h);
    for (const y of [0, 256]) ctx.fillRect(251, y, 10, 114);
  });
  asphalt.wrapT = T.RepeatWrapping;
  const samples = Math.ceil(track.length * 2);
  const repeats = Math.round(track.length / 10);
  const positions = [], uv = [], indices = [];
  for (let i = 0; i <= samples; i++) {
    const { position, right } = track.frame(i / samples * track.length);
    for (const side of [-1, 1]) {
      const v = position.clone().addScaledVector(right, side * 5.13);
      positions.push(v.x, roadY, v.z);
      uv.push((side + 1) / 2, i * repeats / samples);
    }
    const a = i * 2;
    if (i < samples) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const surface = new T.BufferGeometry();
  surface.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  surface.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  surface.setIndex(indices);
  surface.computeVertexNormals();
  return new T.Mesh(surface, new T.MeshPhongMaterial({map: asphalt, specular: 0x191c2c, shininess: 18}));
}

function place(object, track, distance, lane, y) {
  const {position, right, tangent} = track.frame(distance);
  object.position.copy(position).addScaledVector(right, lane);
  object.position.y = y;
  object.rotation.y = Math.atan2(-tangent.x, -tangent.z);
  return object;
}

function addBorders(group, track) {
  const blocks = [];
  const dummy = new T.Object3D();
  function block(distance, lane, y, w, h, d, color) {
    place(dummy, track, distance, lane, y);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    blocks.push({matrix: dummy.matrix.clone(), color: new T.Color(color)});
  }

  const count = Math.round(track.length / 2) * 2;
  const step = track.length / count;
  for (let i = 0; i < count; i++) {
    const distance = i * step;
    const {turn} = track.frame(distance);
    for (const side of [-1, 1]) {
      const span = step * (1 - turn * 5.25 * side) + 0.09;
      block(distance, 5.25 * side, 0.26, 0.59, 0.52, span, i % 4 < 2 ? 0xff323a : 0xfff7e3);
      block(distance, 5.25 * side, 0.085, 0.72, 0.17, span, 0x273450);
    }
  }

  for (const side of [-1, 1]) {
    block(0, 5.65 * side, 2.95, 0.74, 5.9, 0.9, 0xe9312f);
    block(0, 5.65 * side, 0.6, 1.31, 1.2, 1.31, 0x2050ab);
    block(0, 5.65 * side, 4.65, 1, 0.29, 1, 0xffcc26);
  }
  block(0, 0, 5.98, 12.6, 1.61, 0.74, 0x18254c);
  const banner = texture(1024, 128, (ctx, w, h) => {
    checker(ctx, w, h, 32);
    ctx.fillStyle = '#ef3230';
    ctx.fillRect(255, 0, 514, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff8d9';
    ctx.font = 'italic 1000 94px Arial';
    ctx.fillText('RALLY', 510, 99);
  });
  const sign = new T.Mesh(new T.PlaneGeometry(12.44, 1.47), new T.MeshBasicMaterial({map: banner, side: T.DoubleSide}));
  group.add(place(sign, track, 0, 0, 5.98));
  sign.translateZ(0.4);
  const checkers = texture(512, 64, (ctx,w,h) => checker(ctx, w, h, 24));
  const line = new T.Mesh(new T.PlaneGeometry(9.9, 1.25),new T.MeshBasicMaterial({map: checkers}));
  group.add(place(line, track, 0, 0, roadY + 0.014));
  line.rotateX(-Math.PI / 2);
  // Toy blocks and striped course markers repeat outside the driving line.
  const palette = [0xff4938,0x16adc7,0xffc932,0x87ce38,0x755ee4];
  const flagMap = texture(256, 160, (ctx,w,h) => checker(ctx,w,h,8));
  const flagMaterial = new T.MeshBasicMaterial({map:flagMap,side:T.DoubleSide});
  for (let i = 0; i < 29; i++) {
    const distance = track.length * (i + 0.53) / 29;
    const side = i % 2 ? -1 : 1;
    if (i % 3) {
      block(distance, 6.35 * side, 0.74, 1.47, 1.48, 1.47, palette[i % 5]);
      block(distance, 6.35 * side, 1.57, 0.88, 0.21, 0.88, palette[i % 5]);
    } else {
      block(distance, 5.88 * side, 1.74, 0.12, 3.5, 0.12, 0xffdf74);
      const flag = new T.Mesh(new T.PlaneGeometry(1.55, 0.98), flagMaterial);
      group.add(place(flag,track,distance,6.64*side,2.96));
    }
  }
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshPhongMaterial({shininess:28}), blocks.length);
  blocks.forEach(({matrix,color},i) => {
    mesh.setMatrixAt(i,matrix);
    mesh.setColorAt(i,color);
  });
  group.add(mesh);
}

function makeItems(group, track) {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? 0.34 : 0.66;
    const angle = Math.PI * i / 5;
    const x = radius * Math.sin(angle), y = radius * Math.cos(angle);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const starGeometry = new T.ExtrudeGeometry(shape, {depth:0.14,bevelThickness:0.08,bevelSize:0.055,bevelSegments:3});
  starGeometry.center();
  const gold = new T.MeshPhongMaterial({color:0xffd222,emissive:0x995100,specular:0xfffabb,shininess:24});
  const glowMap = texture(128,128,ctx => {
    const g = ctx.createRadialGradient(64,64,2,64,64,64);
    g.addColorStop(0,'#fffac0');
    g.addColorStop(0.4,'#ffcf4482');
    g.addColorStop(1,'#ffab0000');
    ctx.fillStyle = g;
    ctx.fillRect(0,0,128,128);
  });
  const glow = new T.SpriteMaterial({map:glowMap,blending:T.AdditiveBlending,depthWrite:false});
  const arrows = texture(256,256,ctx => {
    ctx.fillStyle = '#0755d3';
    ctx.fillRect(0,0,256,256);
    ctx.fillStyle = '#01dafa';
    ctx.fillRect(7,7,242,242);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 26;
    for (let i=0; i<3; i++) {
      ctx.beginPath();
      ctx.moveTo(29,84+i*70);
      ctx.lineTo(128,34+i*70);
      ctx.lineTo(227,84+i*70);
      ctx.stroke();
    }
  });
  const stars = new Map();
  for (const item of track.items) {
    if (item.kind === 'star') {
      const star = new T.Mesh(starGeometry,gold);
      group.add(place(star, track, item.distance, item.lane, 1.3));
      const halo = new T.Sprite(glow);
      halo.scale.setScalar(2.85);
      star.add(halo);
      stars.set(item,star);
    } else {
      const pad = new T.Mesh(new T.PlaneGeometry(3.6,3.25), new T.MeshBasicMaterial({map:arrows}));
      group.add(place(pad,track,item.distance,item.lane,roadY+0.026));
      pad.rotateX(-Math.PI/2);
    }
  }
  return stars;
}

// The two batches share one quad. Age comes from race time, so pausing or
// restarting doesn't leave old particles suspended on the track.
function makeDriftEffects(kart) {
  const quad = new T.PlaneGeometry();
  const particle = new T.Object3D();
  function batch(spark) {
    const map = texture(64, 64, ctx => {
      const glow = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.44, spark ? '#ffffff36' : '#e0ebff9e');
      glow.addColorStop(1, '#ffffff00');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 64, 64);
      if (spark) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(32, 2);
        ctx.quadraticCurveTo(34, 30, 62, 32);
        ctx.quadraticCurveTo(34, 34, 32, 62);
        ctx.quadraticCurveTo(30, 34, 2, 32);
        ctx.quadraticCurveTo(30, 30, 32, 2);
        ctx.fill();
      }
    });
    const material = new T.MeshBasicMaterial({
      map, transparent: true, depthWrite: false,
      blending: spark ? T.AdditiveBlending : T.NormalBlending,
    });
    const mesh = new T.InstancedMesh(quad, material, 12);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = spark ? 2 : 1;
    kart.add(mesh);
    return mesh;
  }
  const smoke = batch(false);
  const sparks = batch(true);
  return function updateDrift(race, yaw) {
    const slip = Math.abs(race.driftAngle);
    const blast = race.driftBoost > 0;
    const ready = race.driftCharge >= 1;
    smoke.visible = slip > 0.05 && !blast;
    sparks.visible = blast || (smoke.visible && race.driftCharge > 0);
    if (!smoke.visible && !sparks.visible) return;
    smoke.material.opacity = 0.47 * slip;
    sparks.material.color.setHex(ready || blast ? 0xffbe30 : 0x60edff);
    sparks.material.opacity = blast ? Math.min(1, race.driftBoost * 6) : 0.45 + 0.55 * race.driftCharge;

    for (let i = 0; i < smoke.count; i++) {
      const side = i % 2 ? 1 : -1;
      const spread = 0.5 + 0.4 * Math.cos(i * 4);
      if (smoke.visible) {
        const age = (race.time * 2.5 + i / smoke.count) % 1;
        particle.position.set(side * (0.69 + age * spread * 0.57), 0.13 + age * 0.25, 1 + age * 1.48);
        particle.rotation.set(-0.51, yaw, 0, 'YXZ');
        particle.scale.setScalar((0.38 + age) * Math.sin(age * Math.PI));
        particle.updateMatrix();
        smoke.setMatrixAt(i, particle.matrix);
      }
      if (sparks.visible) {
        const age = (race.time * 3.6 + i / sparks.count) % 1;
        const arc = Math.sin(age * Math.PI);
        const size = (ready || blast ? 0.48 : 0.24) * arc;
        const x = blast ? 0.21 + spread * age : 0.69 + spread * age * 0.78;
        const z = blast ? 1.37 + 1.64 * age : 1.07 + 1.08 * age;
        particle.position.set(side * x, 0.18 + arc * (0.13 + spread * 0.34), z);
        particle.rotation.set(-0.51, yaw, side * age * 1.6, 'YXZ');
        particle.scale.set(size, size * (blast ? 1.6 : 1), 1);
        particle.updateMatrix();
        sparks.setMatrixAt(i, particle.matrix);
      }
    }
    if (smoke.visible) smoke.instanceMatrix.needsUpdate = true;
    if (sparks.visible) sparks.instanceMatrix.needsUpdate = true;
  };
}

function dispose(root) {
  const resources = new Set();
  if (root.background?.isTexture) resources.add(root.background);
  root.traverse(object => {
    if (object.isInstancedMesh || object.isDirectionalLight) resources.add(object);
    if (object.geometry) resources.add(object.geometry);
    for (const material of [object.material].flat()) {
      if (material) resources.add(material);
      if (material?.map) resources.add(material.map);
    }
  });
  for (const resource of resources) resource.dispose();
}

function createShowroom() {
  const room = new T.Scene();
  room.background = texture(512,512,(ctx,w,h) => {
    const sky = ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#1641a0');
    sky.addColorStop(0.66,'#4ecaf5');
    sky.addColorStop(1,'#155bc1');
    ctx.fillStyle = sky;
    ctx.fillRect(0,0,w,h);
    ctx.transform(1,-0.14,0,1,0,0);
    ctx.fillStyle = '#ffffff30';
    for (let y=0;y<3;y++) for (let x=0;x<16;x++) {
      if ((x+y)%2) ctx.fillRect(x*32,154+y*32,32,32);
    }
  });
  const key = new T.DirectionalLight(0xfff3d6,2.3);
  const rim = new T.DirectionalLight(0xc4edff,2.1);
  key.position.set(4,7,-5);
  rim.position.set(-4,3,5);
  room.add(key,rim,new T.HemisphereLight(0xffffff,0xffd9b9,1.9));
  function platform(radius, height, y, color) {
    const disc = new T.Mesh(new T.CylinderGeometry(radius,radius,height,72),new T.MeshPhongMaterial({color}));
    disc.position.y = y;
    room.add(disc);
  }
  platform(1.94,0.12,-0.23,0x102351);
  platform(1.96,0.065,-0.14,0xffbf19);
  platform(1.92,0.11,-0.055,0xfff5dc);
  return room;
}

export function createView(canvas) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  // WebKit can stop presenting an active WebGL canvas after its drawing
  // buffer is resized. Keep one bounded buffer for both screen orientations.
  const longest = Math.max(canvas.clientWidth,canvas.clientHeight);
  const side = Math.min(1920, Math.ceil(longest * Math.min(devicePixelRatio,1.65)));
  renderer.setSize(side,side,false);
  renderer.setScissorTest(true);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const camera = new T.PerspectiveCamera(57,1,0.09,155);
  let scene, karts, stars, currentTrack, flames, jetPaint, updateDrift, lineup;
  let showroom, sample;
  function showKart(showcase, paint, style, angle) {
    showroom ??= createShowroom();
    if (!sample || sample.userData.paint !== paint || sample.userData.style !== style) {
      if (sample) {
        showroom.remove(sample);
        dispose(sample);
      }
      sample = makeKart(T,paint,7,style);
      Object.assign(sample.userData,{paint,style});
      showroom.add(sample);
    }
    sample.rotation.y = angle;
    const [w,h] = resize(showcase);
    const distance = Math.max(5.5,7 / camera.aspect);
    camera.position.set(0,0.68 + distance * 0.42,-distance);
    camera.lookAt(0,0.68,0);
    camera.fov = 29;
    camera.updateProjectionMatrix();
    renderer.render(showroom,camera);
    // Reparenting a live WebGL canvas into a dialog can blank WebKit's
    // compositor. Keep it mounted and copy only the requested garage frames.
    if (showcase.width !== w) showcase.width = w;
    if (showcase.height !== h) showcase.height = h;
    showcase.getContext('2d').drawImage(canvas,0,0,w,h,0,0,w,h);
  }
  function closeShowroom() {
    if (showroom) dispose(showroom);
    showroom = sample = null;
  }
  function resize(target = canvas) {
    const w = target.clientWidth, h = target.clientHeight;
    if (!w || !h) return [0,0];
    // Match object-fit: cover at the upper left. Only the visible rectangle
    // is shaded, and the smaller garage preview needs fewer pixels.
    const scale = side / Math.max(w,h);
    const ratio = target === canvas ? scale : Math.min(scale,devicePixelRatio,1.65);
    const width = Math.ceil(w*ratio), height = Math.ceil(h*ratio);
    renderer.setViewport(0,side-height,width,height);
    renderer.setScissor(0,side-height,width,height);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    return [width,height];
  }
  function loadCourse(track) {
    if (scene) dispose(scene);
    scene = new T.Scene();
    scene.background = new T.Color(0xffefd8);
    scene.fog = new T.Fog(track.id === 'bedroom' ? 0xd2c9ff : 0xffebca, 40, 136);
    const night = track.id === 'bedroom';
    const sun = new T.DirectionalLight(night ? 0xffdcff : 0xffecd3, 2.3);
    sun.position.set(-31,64,24);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, {left:-80,right:80,top:75,bottom:-75,near:1,far:155});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(2048,2048);
    sun.shadow.normalBias = 0.065;
    sun.shadow.bias = -0.00035;
    scene.add(sun, new T.HemisphereLight(night ? 0xadcfff : 0xddeeff,0xffc3a0,1.65));
    const room = buildRoom(T,track.id);
    scene.add(room, trackSurface(track));
    addBorders(scene,track);
    // Bake the static room only once. Moving karts carry their own soft shadows.
    scene.traverse(object => {
      if (!object.isMesh || !object.material.isMeshPhongMaterial) return;
      object.receiveShadow = true;
      if (object.isInstancedMesh) object.castShadow = true;
    });
    renderer.shadowMap.needsUpdate = true;
    stars = makeItems(scene,track);
    currentTrack = track;
  }
  function load(track,drivers) {
    const next = drivers.map(driver => [driver.style,driver.paint,driver.number].join('/')).join(',');
    if (track !== currentTrack) loadCourse(track);
    else if (lineup === next) return;
    else for (const kart of karts) {
      scene.remove(kart);
      dispose(kart);
    }
    lineup = next;
    karts = drivers.map((driver,i) => {
      const kart = makeKart(T,driver.paint,driver.number ?? (i || 7),driver.style);
      kart.scale.setScalar(kartScale);
      scene.add(kart);
      return kart;
    });
    flames = new T.Group();
    const jet = new T.ConeGeometry(0.108,0.96,12);
    jetPaint = new T.MeshBasicMaterial({color:0x48f6ff});
    for (const side of [-1,1]) {
      const nozzle = new T.Mesh(jet,jetPaint);
      nozzle.rotateX(Math.PI/2);
      nozzle.position.set(side*0.207,0.245,0.49);
      flames.add(nozzle);
    }
    flames.position.z = 1.325;
    karts[0].add(flames);
    updateDrift = makeDriftEffects(karts[0]);
  }
  function draw(race) {
    const {track,player,drivers,time} = race;
    drivers.forEach((driver,i) => {
      const kart = karts[i];
      const behind = player.distance - driver.distance;
      // Network karts can pass through one another. Keep the local driver's
      // view clear when two karts share the same stretch, even a lap apart.
      const gap = race.online ? behind - Math.round(behind / track.length) * track.length : behind;
      const overlap = race.online && Math.abs(gap) < 2.1 && Math.abs(player.lane - driver.lane) < 1.15;
      kart.visible = i === 0 || (!overlap && !driver.dnf && driver.finish === null && (gap < 2.5 * kartScale || gap > 10));
      place(kart, track, driver.distance, driver.lane, roadY + 0.018);
      // A negative Y rotation points the nose (-Z) into a right-hand turn.
      const drift = i === 0 ? race.driftAngle : driver.driftAngle || 0;
      const yaw = driver.sideSpeed * 0.038 * (1 - Math.abs(drift)) + drift * 0.58;
      kart.rotation.y -= yaw;
      for (const wheel of kart.userData.wheels) {
        const spin = -driver.distance / (0.32 * kartScale);
        if (i === 0 && wheel.position.z < 0) {
          // Countersteer before axle spin. Mirrored wheels need the opposite spin.
          const left = wheel.position.x < 0;
          wheel.rotation.set(left ? -spin : spin, (left ? Math.PI : 0) + drift * 0.71, 0, 'YXZ');
        } else {
          wheel.rotation.x = spin;
        }
      }
      if (i === 0) updateDrift(race, yaw);
    });
    flames.visible = race.boost > 0;
    const driftBoost = race.driftBoost > 0;
    jetPaint.color.setHex(driftBoost ? 0xffd453 : 0x48f6ff);
    flames.scale.z = (driftBoost ? 1.43 : 0.88) + 0.23 * Math.sin(time*43);
    for (const [item,star] of stars) {
      const ahead = item.distance + (race.lap-1)*track.length - player.distance;
      star.visible = !race.collected.has(item) && ahead >= -0.8 && ahead < track.length-9;
      star.rotation.y = time * 2.45 + item.distance;
      star.position.y = 1.27 + Math.sin(time*3.6 + item.distance)*0.15;
    }
    const {position, tangent, right} = track.frame(player.distance);
    const zoom = Math.min(1, Math.max(0, (player.speed-15)/8));
    const portrait = camera.aspect < 1;
    const offset = portrait ? 7.2 : 5.55;
    const behind = track.frame(player.distance - offset);
    camera.position.copy(behind.position).addScaledVector(behind.right,player.lane*0.74);
    camera.position.lerp(position.addScaledVector(tangent,-offset).addScaledVector(right,player.lane*0.87),0.45);
    camera.position.y = (portrait ? 4.5 : 3.35) + zoom * 0.27;
    const look = track.frame(player.distance + 6);
    look.position.addScaledVector(look.right,player.lane*0.64);
    look.position.y = portrait ? 0.13 : 0.68;
    camera.lookAt(look.position);
    camera.fov = (portrait ? 70 : 57) + zoom*7;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  return { load, resize, draw, showKart, closeShowroom };
}
