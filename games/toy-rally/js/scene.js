import * as T from '../lib/three.module.min.js';
import { makeKart } from './kart.js';
import { buildRoom } from './rooms.js';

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

export function createView(canvas) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const camera = new T.PerspectiveCamera(57,1,0.09,155);
  let scene, karts, stars, currentTrack, flames;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65, Math.sqrt(2400000/(w*h))));
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
  }
  function load(track, drivers) {
    if (track === currentTrack) return;
    if (scene) {
      const resources = new Set();
      scene.traverse(object => {
        if (object.isInstancedMesh || object.isDirectionalLight) resources.add(object);
        if (object.geometry) resources.add(object.geometry);
        for (const material of [object.material].flat()) {
          if (material) resources.add(material);
          if (material?.map) resources.add(material.map);
        }
      });
      for (const resource of resources) resource.dispose();
    }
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
    karts = drivers.map((driver,i) => {
      const kart = makeKart(T,driver.paint,i || 7);
      scene.add(kart);
      return kart;
    });
    flames = new T.Group();
    const jet = new T.ConeGeometry(0.108,0.96,12);
    const jetPaint = new T.MeshBasicMaterial({color:0x48f6ff});
    for (const side of [-1,1]) {
      const nozzle = new T.Mesh(jet,jetPaint);
      nozzle.rotateX(Math.PI/2);
      nozzle.position.set(side*0.207,0.245,0.49);
      flames.add(nozzle);
    }
    flames.position.z = 1.325;
    karts[0].add(flames);
    currentTrack = track;
  }
  function draw(race) {
    const {track,player,drivers,time} = race;
    drivers.forEach((driver,i) => {
      const kart = karts[i];
      const behind = player.distance - driver.distance;
      kart.visible = i === 0 || (driver.finish === null && (behind < 2.5 || behind > 10));
      place(kart, track, driver.distance, driver.lane, roadY + 0.018);
      kart.rotation.y -= driver.sideSpeed * 0.038;
      for (const wheel of kart.userData.wheels) wheel.rotation.x = -driver.distance / 0.32;
    });
    flames.visible = race.boost > 0;
    flames.scale.z = 0.88 + 0.23 * Math.sin(time*43);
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
  return { load, resize, draw };
}
