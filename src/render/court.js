import * as THREE from 'three';
import { COURT, NET, LINE_WIDTH, SIDE_DASH_OFFSET, COLORS } from '../config.js';
import { toon, outline, canvasTexture } from './toon.js';
import { THEMES } from './venue.js';

const material = (color) => toon(color);

// Một hình chữ nhật nằm phẳng trên sàn
function flat(width, length, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

function box(w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

// Một sợi lưới: không đổ bóng để sàn sau lưới không bị tối
function strand(w, h, mat, x, y) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, 0);
  return mesh;
}

function createFloor(theme) {
  const { width, length, freeZone } = COURT;
  const group = new THREE.Group();
  const surface = ({ draw, tile }, w, l, y) =>
    group.add(flat(w, l, toon(0xffffff, { map: canvasTexture(256, 256, draw, [w / tile, l / tile]) }), 0, y, 0));
  surface(theme.free, width + freeZone * 2, length + freeZone * 2, 0);
  surface(theme.court, width, length, 0.002);
  return group;
}

function createLines(theme) {
  const { width, length, attackLine } = COURT;
  const mat = material(theme.line);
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

function createNet(theme) {
  const { width, netHeight } = COURT;
  const group = new THREE.Group();
  // Lưới ô vuông đen, hơi trong để không che sân đối phương
  const netMat = new THREE.MeshBasicMaterial({ color: COLORS.net, transparent: true, opacity: 0.66, depthWrite: false });
  const tapeMat = material(COLORS.line);
  const postMat = material(theme.post);
  const bottom = netHeight - NET.depth;
  const postX = width / 2 + NET.postOffset;

  // Mắt lưới: các sợi dọc và ngang
  const cell = 0.17;
  const thread = 0.012;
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
  group.add(outline(box(postX * 2, 0.08, 0.035, tapeMat, 0, netHeight - 0.04, 0), 0.008));
  group.add(box(postX * 2, 0.035, 0.03, tapeMat, 0, bottom, 0));

  for (const side of [-1, 1]) {
    group.add(outline(box(0.12, netHeight + 0.1, 0.12, postMat, side * postX, (netHeight + 0.1) / 2, 0), 0.012));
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

export function createCourt(name = 'park') {
  const theme = THEMES[name] ?? THEMES.park;
  const court = new THREE.Group();
  court.add(createFloor(theme), createLines(theme), createNet(theme));
  return court;
}
