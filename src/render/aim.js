import * as THREE from 'three';
import { COURT, COLORS } from '../config.js';

export function createAim() {
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const point = { x: 0, z: -COURT.length / 4 };

  const marker = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: COLORS.aim });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 32), mat);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), mat);
  for (const mesh of [ring, dot]) {
    mesh.rotation.x = -Math.PI / 2;
    marker.add(mesh);
  }

  function update(pointer, camera) {
    const maxX = COURT.width / 2 + COURT.freeZone;
    const maxZ = COURT.length / 2 + COURT.freeZone;
    camera.updateMatrixWorld();
    raycaster.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), camera);
    // Chuột chỉ lên trời thì giữ điểm cũ
    if (raycaster.ray.intersectPlane(ground, hit)) {
      point.x = THREE.MathUtils.clamp(hit.x, -maxX, maxX);
      point.z = THREE.MathUtils.clamp(hit.z, -maxZ, maxZ);
    }
    marker.position.set(point.x, 0.01, point.z);
  }

  return { marker, point, update };
}
