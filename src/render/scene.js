import * as THREE from 'three';
import { COURT, COLORS } from '../config.js';

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.background);

  // Ánh sáng môi trường để không có vùng quá tối
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7a70, 1.6));

  // Một nguồn sáng chính, bóng đổ mềm
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(5, 12, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const reach = COURT.length / 2 + COURT.freeZone;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
  sun.shadow.intensity = 0.5;
  scene.add(sun);

  return scene;
}
