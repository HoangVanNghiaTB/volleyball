import * as THREE from 'three';
import { COLORS } from '../config.js';

// Vùng đích của bài tập
export function createZone() {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshBasicMaterial({ color: COLORS.ready, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;

  function update(zone) {
    mesh.visible = Boolean(zone);
    if (!zone) return;
    mesh.position.set(zone.x, 0.006, zone.z);
    mesh.scale.setScalar(zone.radius);
  }

  return { mesh, update };
}
