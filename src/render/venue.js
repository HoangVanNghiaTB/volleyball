// Ba khung cảnh quanh sân: công viên, nhà thi đấu, sân đấu lớn. Tất cả dựng bằng code.
import * as THREE from 'three';
import { toon, outlineMaterial, canvasTexture, css, seeded } from './toon.js';

const speckle = (base, dots, count, size) => (context, w, h) => {
  const random = seeded(7);
  context.fillStyle = base;
  context.fillRect(0, 0, w, h);
  for (let i = 0; i < count; i++) {
    context.fillStyle = dots[i % dots.length];
    context.fillRect(random() * w, random() * h, size[0], size[1]);
  }
};

// Sàn gỗ: các thanh ván dài, sắc độ hơi khác nhau
const planks = (tones) => (context, w, h) => {
  const random = seeded(11);
  const rows = 16;
  for (let row = 0; row < rows; row++) {
    for (let x = -random() * 200; x < w; x += 200) {
      context.fillStyle = tones[Math.floor(random() * tones.length)];
      context.fillRect(x, (row * h) / rows, 200, h / rows);
      context.fillStyle = 'rgba(90,50,20,0.25)';
      context.fillRect(x, (row * h) / rows, 2, h / rows);
    }
    context.fillRect(0, (row * h) / rows, w, 1);
  }
};

const GRASS = (color) => speckle(color, ['#5fae45', '#79c452', '#4f9a3c', '#8bd05e'], 2600, [2, 6]);

// Mặt sân của từng khung cảnh. repeat: số mét một ô ảnh
export const THEMES = {
  park: {
    name: 'Công viên',
    sky: ['#4ea6ee', '#d9f0ff'],
    court: { draw: speckle('#e8934e', ['#ee9d59', '#df8845', '#f0a766'], 1400, [3, 3]), tile: 4 },
    free: { draw: GRASS('#62ad44'), tile: 4 },
    line: 0xffffff,
    post: 0xd9473d,
  },
  gym: {
    name: 'Nhà thi đấu',
    sky: ['#c9c4bc', '#c9c4bc'],
    court: { draw: speckle('#2f9c93', ['#35a69c', '#2a928a'], 500, [3, 3]), tile: 4 },
    free: { draw: planks(['#d9955a', '#d08a4e', '#dd9d64']), tile: 5 },
    line: 0xfbfbf7,
    post: 0x3568c4,
  },
  arena: {
    name: 'Sân đấu lớn',
    sky: ['#05060f', '#1b2140'],
    court: { draw: speckle('#f7962f', ['#f9a13f', '#f08c26'], 500, [3, 3]), tile: 4 },
    free: { draw: speckle('#48bfd6', ['#52c8de', '#3fb4cc'], 500, [3, 3]), tile: 4 },
    line: 0xffffff,
    post: 0x2f6fe0,
  },
};

function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

const flatColor = (color) => new THREE.MeshBasicMaterial({ color });

// Nhiều bản sao của một hình. items: { x, y, z, sx, sy, sz, ry, color }
function instances(geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach((item, i) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.scale.set(item.sx ?? 1, item.sy ?? item.sx ?? 1, item.sz ?? item.sx ?? 1);
    dummy.rotation.set(0, item.ry ?? 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (item.color !== undefined) mesh.setColorAt(i, color.setHex(item.color));
  });
  return mesh;
}

function ground(draw, tile, size = 220) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    toon(0xffffff, { map: canvasTexture(256, 256, draw, [size / tile, size / tile]) }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.012;
  return mesh;
}

function park() {
  const group = new THREE.Group();
  group.add(ground(THEMES.park.free.draw, THEMES.park.free.tile));

  // Cây: thân và tán gồm vài khối tròn
  const random = seeded(23);
  const trunks = [];
  const leaves = [];
  const greens = [0x4f9b3c, 0x5cab43, 0x448a37, 0x6bb84a];
  const plant = (x, z, size) => {
    trunks.push({ x, y: size * 0.9, z, sx: size, sy: size, sz: size });
    const color = greens[Math.floor(random() * greens.length)];
    for (const [dx, dy, dz, r] of [[0, 2.7, 0, 1.5], [-1.1, 2.2, 0.2, 1.1], [1.1, 2.3, -0.1, 1.15], [0.2, 3.6, 0.1, 1], [0.1, 2.2, 1, 0.95]]) {
      leaves.push({ x: x + dx * size, y: dy * size, z: z + dz * size, sx: r * size, ry: random() * 3, color });
    }
  };
  // Hai bên và phía xa; chừa chỗ cho góc truyền hình ở bên phải
  for (let z = -34; z < 16; z += 4.2) {
    plant(-14 - random() * 5, z + random() * 2, 1 + random() * 0.45);
    plant(21 + random() * 5, z + random() * 2, 1 + random() * 0.45);
    plant(-27 - random() * 8, z, 1.1 + random() * 0.5);
    plant(32 + random() * 8, z, 1.1 + random() * 0.5);
  }
  for (let x = -48; x <= 48; x += 6) {
    plant(x + random() * 3, -36 - random() * 6, 1 + random() * 0.5);
    plant(x + random() * 3, -52 - random() * 8, 1.4 + random() * 0.6);
  }
  const trunk = new THREE.CylinderGeometry(0.28, 0.42, 1.9, 8);
  const crown = new THREE.IcosahedronGeometry(1, 1);
  group.add(instances(trunk, toon(0x8a5a35), trunks), instances(trunk, outlineMaterial(0.05), trunks));
  group.add(instances(crown, toon(0xffffff), leaves), instances(crown, outlineMaterial(0.035), leaves));

  // Mây
  const cloud = canvasTexture(256, 128, (context) => {
    context.fillStyle = '#ffffff';
    for (const [x, y, r] of [[60, 82, 32], [100, 62, 46], [150, 70, 40], [195, 86, 28], [125, 90, 34]]) {
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
    }
  });
  for (let i = 0; i < 12; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloud, transparent: true, opacity: 0.92, depthWrite: false }));
    const scale = 14 + random() * 14;
    sprite.scale.set(scale, scale / 2, 1);
    sprite.position.set(-75 + i * 13 + random() * 8, 13 + random() * 12, -88 - random() * 10);
    group.add(sprite);
  }
  return group;
}

// Một dãy khán đài: các bậc cao dần, trên mỗi bậc là một hàng ghế.
// along: trục chạy dọc dãy ('x' hoặc 'z'), from: mép trước, outward: chiều lùi ra sau
function bleachers(along, from, outward, length, rows, stepMaterial, seats) {
  const group = new THREE.Group();
  for (let row = 0; row < rows; row++) {
    const depth = from + outward * (row + 0.5) * 1.05;
    const height = 0.5 + row * 0.55;
    const [w, d, x, z] = along === 'x' ? [length, 1.05, 0, depth] : [1.05, length, depth, 0];
    group.add(box(w, height, d, stepMaterial, x, height / 2, z));
    for (let at = -length / 2 + 0.5; at < length / 2 - 0.4; at += 0.72) {
      if (Math.abs(((at + 100) % 8) - 4) < 0.6) continue; // lối đi
      seats.push(along === 'x'
        ? { x: at, y: height + 0.22, z: depth, row }
        : { x: depth, y: height + 0.22, z: at, row });
    }
  }
  return group;
}

function gym() {
  const group = new THREE.Group();
  group.add(ground(THEMES.gym.free.draw, THEMES.gym.free.tile, 60));

  const wall = toon(0xd8d0c4);
  group.add(box(0.4, 13, 56, wall, -19, 6.5, 0), box(0.4, 13, 56, wall, 23, 6.5, 0));
  group.add(box(44, 13, 0.4, wall, 0, 6.5, -21));

  // Cửa sổ sáng, khung trắng chia bốn
  const pane = canvasTexture(128, 96, (context, w, h) => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, w, h);
    context.fillStyle = '#e4f4ff';
    for (const x of [10, 68]) for (const y of [10, 52]) context.fillRect(x, y, 50, 34);
  });
  const glass = new THREE.MeshBasicMaterial({ map: pane });
  const windows = new THREE.PlaneGeometry(2.4, 1.8);
  const add = (x, y, z, ry) => {
    const mesh = new THREE.Mesh(windows, glass);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    group.add(mesh);
  };
  for (let x = -18; x <= 18; x += 4.5) add(x, 5.6, -20.75, 0);
  for (let z = -18; z <= 14; z += 4.5) {
    add(-18.75, 5.6, z, Math.PI / 2);
    add(22.75, 5.6, z, -Math.PI / 2);
  }

  const seats = [];
  const concrete = toon(0x77736d);
  group.add(bleachers('x', -12.5, -1, 30, 6, concrete, seats));
  group.add(bleachers('z', -10.5, -1, 22, 6, concrete, seats));
  group.add(bleachers('z', 11.5, 1, 22, 4, concrete, seats));
  group.add(instances(new THREE.BoxGeometry(0.6, 0.42, 0.6), toon(0x3f66c9), seats));

  // Ống và đèn trần
  const pipe = toon(0x8d8f93);
  const tube = new THREE.CylinderGeometry(0.32, 0.32, 56, 10);
  for (const x of [-12, 12]) {
    const mesh = new THREE.Mesh(tube, pipe);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x, 11, 0);
    group.add(mesh);
  }
  const lamp = flatColor(0xfffdf2);
  for (let z = -18; z <= 10; z += 6) {
    group.add(box(44, 0.3, 0.25, pipe, 0, 11.8, z));
    for (let x = -15; x <= 15; x += 7.5) group.add(box(2, 0.1, 0.6, lamp, x, 11.5, z + 0.5));
  }
  return group;
}

// Biển quảng cáo điện tử: mũi tên xanh và tên game
function board(width, repeat) {
  const texture = canvasTexture(512, 64, (context, w, h) => {
    context.fillStyle = '#0f7a52';
    context.fillRect(0, 0, w, h);
    context.fillStyle = '#4fe0a0';
    for (let x = 0; x < 200; x += 34) {
      context.beginPath();
      context.moveTo(x, 8);
      context.lineTo(x + 22, h / 2);
      context.lineTo(x, h - 8);
      context.lineTo(x + 12, h / 2);
      context.fill();
    }
    context.fillStyle = '#ffffff';
    context.font = 'bold 34px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('BÓNG CHUYỀN', 352, h / 2 + 2);
  }, [repeat, 1]);
  return new THREE.Mesh(new THREE.PlaneGeometry(width, 1), new THREE.MeshBasicMaterial({ map: texture }));
}

function arena() {
  const group = new THREE.Group();
  group.add(ground(speckle('#171a2c', ['#1c2036'], 400, [3, 3]), 4));
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(21, 32),
    toon(0xffffff, { map: canvasTexture(256, 256, THEMES.arena.free.draw, [5, 8]) }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.006, 5);
  group.add(floor);

  const far = board(21, 3);
  far.position.set(0, 0.5, -11);
  group.add(far);
  for (const side of [-1, 1]) {
    const long = board(27, 4);
    long.position.set(side * 10.5, 0.5, 2.5);
    long.rotation.y = -side * Math.PI / 2;
    group.add(long);
  }

  const seats = [];
  const dark = toon(0x20233a);
  group.add(bleachers('x', -13, -1, 40, 14, dark, seats));
  group.add(bleachers('z', -13, -1, 30, 10, dark, seats));
  group.add(bleachers('z', 19, 1, 30, 10, dark, seats));

  // Khán giả và gậy phát sáng
  const random = seeded(41);
  const shirts = [0x56608f, 0x7a5a86, 0x3f7a80, 0x8a6a55, 0x4a4f6e, 0x9a8f9f];
  const crowd = seats.filter(() => random() < 0.85)
    .map((s) => ({ ...s, y: s.y + 0.12, sx: 0.8 + random() * 0.35, color: shirts[Math.floor(random() * shirts.length)] }));
  group.add(instances(new THREE.CapsuleGeometry(0.2, 0.25, 3, 6), toon(0xffffff), crowd));
  group.add(instances(new THREE.SphereGeometry(0.17, 8, 6), toon(0xb99a86), crowd.map((p) => ({ x: p.x, y: p.y + 0.46, z: p.z }))));
  const glows = [0xff5fb0, 0x5fe0ff, 0xfff27a, 0x7dff9a, 0xffffff];
  const sticks = crowd.filter(() => random() < 0.22).map((p) => ({
    x: p.x + 0.25, y: p.y + 0.55 + random() * 0.25, z: p.z, color: glows[Math.floor(random() * glows.length)],
  }));
  group.add(instances(new THREE.BoxGeometry(0.06, 0.36, 0.06), flatColor(0xffffff), sticks));

  // Màn hình lớn và dải đèn
  const screen = canvasTexture(256, 128, (context, w, h) => {
    context.fillStyle = '#12142a';
    context.fillRect(0, 0, w, h);
    context.fillStyle = css(0xf7962f);
    context.fillRect(20, 70, 216, 46);
    context.fillStyle = '#ffffff';
    context.font = 'bold 30px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText('BÓNG CHUYỀN', w / 2, 46);
  });
  const jumbo = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), new THREE.MeshBasicMaterial({ map: screen }));
  jumbo.position.set(0, 9.6, -18);
  group.add(box(7.4, 3.9, 0.2, dark, 0, 9.6, -18.15), jumbo);
  for (const y of [8.6, 11.5]) {
    const strip = board(40, 6);
    strip.scale.y = 0.55;
    strip.position.set(0, y - 0.4, -28);
    group.add(strip);
  }
  const lamps = [];
  for (let x = -24; x <= 24; x += 3) lamps.push({ x, y: 13.5, z: -26 }, { x: x + 1.5, y: 14.5, z: -20 });
  group.add(instances(new THREE.SphereGeometry(0.16, 8, 6), flatColor(0xffffff), lamps));
  return group;
}

const BUILD = { park, gym, arena };

export function createSky(theme) {
  const [top, bottom] = THEMES[theme].sky;
  return canvasTexture(4, 256, (context, w, h) => {
    const gradient = context.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, top);
    gradient.addColorStop(0.35, bottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, w, h);
  });
}

export const createVenue = (theme) => BUILD[theme]();
