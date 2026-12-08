import * as THREE from 'three';
import { COURT, COLORS } from '../config.js';

export function createAim() {
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const point = { x: 0, z: -COURT.length / 4 };

  const marker = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: COLORS.aim, depthWrite: false, transparent: true });
  // Vòng tròn với dấu cộng ở giữa
  const shapes = [
    new THREE.RingGeometry(0.26, 0.31, 40),
    new THREE.PlaneGeometry(0.24, 0.055),
    new THREE.PlaneGeometry(0.055, 0.24),
  ];
  const edge = new THREE.Mesh(
    new THREE.RingGeometry(0.31, 0.35, 40),
    new THREE.MeshBasicMaterial({ color: 0x15131a, depthWrite: false, transparent: true, opacity: 0.8 }),
  );
  edge.rotation.x = -Math.PI / 2;
  marker.add(edge);
  for (const geometry of shapes) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.rotation.x = -Math.PI / 2;
    marker.add(mesh);
  }

  const last = { x: null, y: null };

  // hold: chuột đứng yên thì giữ điểm ngắm cũ dù camera đang di chuyển
  function update(pointer, camera, hold = false) {
    const still = pointer.x === last.x && pointer.y === last.y;
    last.x = pointer.x;
    last.y = pointer.y;
    const maxX = COURT.width / 2 + COURT.freeZone;
    const maxZ = COURT.length / 2 + COURT.freeZone;
    camera.updateMatrixWorld();
    raycaster.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), camera);
    // Chuột chỉ lên trời thì giữ điểm cũ
    if (!(hold && still) && raycaster.ray.intersectPlane(ground, hit)) {
      point.x = THREE.MathUtils.clamp(hit.x, -maxX, maxX);
      point.z = THREE.MathUtils.clamp(hit.z, -maxZ, maxZ);
    }
    marker.position.set(point.x, 0.018, point.z);
  }

  return { marker, point, update };
}
