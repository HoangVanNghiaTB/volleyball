import * as THREE from 'three';
import { COLORS } from '../config.js';

export function createReachRing() {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.52, 40),
    new THREE.MeshBasicMaterial({ color: COLORS.line, transparent: true }),
  );
  mesh.rotation.x = -Math.PI / 2;

  function update(position, inReach) {
    mesh.position.set(position.x, 0.01, position.z);
    mesh.material.color.setHex(inReach ? COLORS.aim : COLORS.line);
    mesh.material.opacity = inReach ? 1 : 0.25;
  }

  return { mesh, update };
}
