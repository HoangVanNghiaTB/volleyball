import * as THREE from 'three';
import { COURT, NET, LINE_WIDTH, SIDE_DASH_OFFSET, COLORS } from '../config.js';

const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });

// Một hình chữ nhật nằm phẳng trên sàn
function flat(width, length, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

function box(w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

// Một sợi lưới: không đổ bóng để sàn sau lưới không bị tối
function strand(w, h, mat, x, y) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, 0);
  return mesh;
}

function createFloor() {
  const { width, length, freeZone } = COURT;
  const group = new THREE.Group();
  group.add(flat(width + freeZone * 2, length + freeZone * 2, material(COLORS.freeZone), 0, 0, 0));
  group.add(flat(width, length, material(COLORS.court), 0, 0.002, 0));
  return group;
}

function createLines() {
  const { width, length, attackLine } = COURT;
  const mat = material(COLORS.line);
  const group = new THREE.Group();
  const line = (w, l, x, z) => group.add(flat(w, l, mat, x, 0.004, z));

  // Vạch nằm trong kích thước sân, như luật thật
  const halfW = width / 2 - LINE_WIDTH / 2;
  const halfL = length / 2 - LINE_WIDTH / 2;

  for (const side of [-1, 1]) {
    line(LINE_WIDTH, length, side * halfW, 0); // biên dọc
    line(width, LINE_WIDTH, 0, side * halfL); // biên ngang
    line(width, LINE_WIDTH, 0, side * attackLine); // vạch tấn công

    // Vạch đứt trang trí ngoài biên dọc, từ vạch tấn công về cuối sân
    const dashX = side * (width / 2 + SIDE_DASH_OFFSET);
    for (const end of [-1, 1]) {
      for (let z = attackLine; z < length / 2; z += 0.35) {
        line(LINE_WIDTH, 0.15, dashX, end * z);
      }
    }
  }
  line(width, LINE_WIDTH, 0, 0); // vạch giữa
  return group;
}

function createNet() {
  const { width, netHeight } = COURT;
  const group = new THREE.Group();
  // Sợi lưới mảnh và trong để không che sân đối phương
  const netMat = new THREE.MeshBasicMaterial({ color: COLORS.net, transparent: true, opacity: 0.55, depthWrite: false });
  const tapeMat = material(COLORS.line);
  const postMat = material(COLORS.post);
  const bottom = netHeight - NET.depth;
  const postX = width / 2 + NET.postOffset;

  // Mắt lưới: các sợi dọc và ngang
  const cell = 0.16;
  const thread = 0.007;
  const columns = Math.round((postX * 2) / cell);
  for (let i = 0; i <= columns; i++) {
    const x = -postX + (i * postX * 2) / columns;
    group.add(strand(thread, NET.depth, netMat, x, bottom + NET.depth / 2));
  }
  const rows = Math.round(NET.depth / cell);
  for (let i = 0; i <= rows; i++) {
    group.add(strand(postX * 2, thread, netMat, 0, bottom + (i * NET.depth) / rows));
  }

  // Băng trắng mép trên; mép trên đúng bằng netHeight
  group.add(box(postX * 2, 0.05, 0.03, tapeMat, 0, netHeight - 0.025, 0));

  for (const side of [-1, 1]) {
    group.add(box(0.1, netHeight + 0.1, 0.1, postMat, side * postX, (netHeight + 0.1) / 2, 0));
    group.add(box(0.05, NET.depth, 0.03, tapeMat, side * (width / 2), bottom + NET.depth / 2, 0));

    // Ăng-ten sọc đỏ trắng, thẳng với biên dọc
    const antennaHeight = NET.depth + NET.antennaAbove;
    const segments = 9;
    const segment = antennaHeight / segments;
    const antennaMat = material(COLORS.antenna);
    for (let i = 0; i < segments; i++) {
      const mat = i % 2 === 0 ? antennaMat : tapeMat;
      const y = bottom + segment * (i + 0.5);
      group.add(box(0.025, segment, 0.025, mat, side * (width / 2), y, 0.03));
    }
  }
  return group;
}

export function createCourt() {
  const court = new THREE.Group();
  court.add(createFloor(), createLines(), createNet());
  return court;
}
