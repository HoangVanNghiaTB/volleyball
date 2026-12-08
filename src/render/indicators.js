// Chỉ báo trên sân: vùng phát, đường chấm đỏ, vòng tầm chạm quanh bóng, người vừa chạm
import * as THREE from 'three';
import { COURT, BALL } from '../config.js';

const MAX_DOTS = 70;
const flat = (color, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

export function createIndicators() {
  const group = new THREE.Group();

  // Vùng được đứng phát, sau vạch cuối sân đội mình
  const serveZone = new THREE.Mesh(new THREE.PlaneGeometry(COURT.width, COURT.freeZone - 0.4), flat(0x3f8fe0, 0.28));
  serveZone.rotation.x = -Math.PI / 2;
  serveZone.position.set(0, 0.006, COURT.length / 2 + COURT.freeZone / 2);

  // Đường bay dự kiến của quả phát
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), flat(0xc4101c, 1), MAX_DOTS);
  dots.frustumCulled = false;
  const matrix = new THREE.Matrix4();

  const reach = new THREE.Mesh(new THREE.RingGeometry(BALL.radius * 1.9, BALL.radius * 2.5, 40), flat(0x59e08a, 0.95));
  reach.material.depthTest = false;
  reach.renderOrder = 11;

  const lastTouch = new THREE.Group();
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 4), flat(0xff5fa8, 0.95));
  arrow.rotation.x = Math.PI;
  arrow.position.y = 2.15;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.43, 32), flat(0xff5fa8, 0.9));
  ring.rotation.x = -Math.PI / 2;
  lastTouch.add(arrow, ring);

  // Vạch sáng ở cuối sân mình lúc phát
  const baseline = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.12), flat(0xff6a6a, 0.9));
  const placeBaseline = () => {
    baseline.scale.x = COURT.width + 0.4;
    baseline.position.set(0, 0.03, COURT.length / 2);
  };
  placeBaseline();
  baseline.visible = false;

  group.add(serveZone, baseline, dots, reach, lastTouch);
  for (const item of [serveZone, dots, reach, lastTouch]) item.visible = false;

  return {
    group,
    // Gọi khi đổi kích thước sân
    resize() {
      serveZone.geometry.dispose();
      serveZone.geometry = new THREE.PlaneGeometry(COURT.width, COURT.freeZone - 0.4);
      serveZone.position.z = COURT.length / 2 + COURT.freeZone / 2;
      placeBaseline();
    },
    serveZone(visible) {
      serveZone.visible = visible;
      baseline.visible = visible;
    },
    // points: danh sách { x, y, z } hoặc null
    trajectory(points) {
      dots.visible = Boolean(points?.length);
      if (!dots.visible) return;
      dots.count = Math.min(MAX_DOTS, points.length);
      for (let i = 0; i < dots.count; i++) {
        const { x, y, z } = points[i];
        dots.setMatrixAt(i, matrix.makeTranslation(x, y, z));
      }
      dots.instanceMatrix.needsUpdate = true;
    },
    // ball: vị trí bóng khi đang trong tầm đánh, ngược lại null
    reach(ball, camera) {
      reach.visible = Boolean(ball);
      if (!ball) return;
      reach.position.copy(ball);
      reach.quaternion.copy(camera.quaternion);
    },
    // position: vị trí người vừa chạm bóng hoặc null
    lastTouch(position) {
      lastTouch.visible = Boolean(position);
      if (!position) return;
      lastTouch.position.set(position.x, 0, position.z);
      arrow.position.y = position.y + 2.15;
      ring.position.y = 0.014;
    },
  };
}

