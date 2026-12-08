// Vòng dưới chân người chơi của mình: xanh, đổi vàng khi bóng trong tầm đánh
import * as THREE from 'three';
import { COLORS, CHARACTER_SCALE } from '../config.js';

const flat = (color, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

export function createReachRing() {
  const mesh = new THREE.Group();
  const bright = flat(COLORS.self);
  const parts = [
    [new THREE.CircleGeometry(0.5, 40), flat(0x0b2a33, 0.35)],
    [new THREE.RingGeometry(0.4, 0.47, 40), bright],
    [new THREE.RingGeometry(0.5, 0.55, 40), flat(0x10222c, 0.8)],
    [new THREE.RingGeometry(0.62, 0.66, 40, 1, Math.PI * 0.9, Math.PI * 1.2), bright],
  ];
  for (const [geometry, material] of parts) mesh.add(new THREE.Mesh(geometry, material));
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.setScalar(CHARACTER_SCALE);

  function update(position, inReach) {
    mesh.position.set(position.x, 0.016, position.z);
    bright.color.setHex(inReach ? COLORS.ready : COLORS.self);
  }

  return { mesh, update };
}
