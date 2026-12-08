// Vệt đường bay phía sau bóng: dải mờ thon dần, luôn quay mặt về camera
import * as THREE from 'three';
import { BALL, COLORS, TRAIL } from '../config.js';

const MAX_POINTS = 64;

export function createTrail() {
  const positions = new Float32Array(MAX_POINTS * 2 * 3);
  const colors = new Float32Array(MAX_POINTS * 2 * 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  const index = [];
  for (let i = 0; i < MAX_POINTS - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setIndex(index);

  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;

  const points = []; // mới nhất ở đầu: { position, age }
  const color = new THREE.Color(COLORS.line);
  const along = new THREE.Vector3();
  const side = new THREE.Vector3();
  const toCamera = new THREE.Vector3();

  function clear() {
    points.length = 0;
    mesh.visible = false;
  }

  // position: chỗ bóng đang vẽ, null nếu bóng không bay
  function update(position, dt, camera) {
    for (const point of points) point.age += dt;
    while (points.length && points.at(-1).age > TRAIL.seconds) points.pop();

    if (position && dt > 0) {
      if (points.length && points[0].position.distanceTo(position) > 1.5) clear(); // bóng được đặt lại chỗ khác
      // Điểm đầu bám theo bóng, đủ xa điểm trước thì chốt thêm một điểm
      if (points.length > 1 && points[1].position.distanceTo(position) < 0.12) {
        points[0].position.copy(position);
        points[0].age = 0;
      } else {
        points.unshift({ position: position.clone(), age: 0 });
        if (points.length > MAX_POINTS) points.pop();
      }
    }

    mesh.visible = points.length > 1;
    if (!mesh.visible) return;

    points.forEach((point, i) => {
      const next = points[Math.min(i + 1, points.length - 1)];
      const prev = points[Math.max(i - 1, 0)];
      along.subVectors(prev.position, next.position);
      side.crossVectors(along, toCamera.subVectors(camera.position, point.position)).normalize();
      const fade = Math.max(0, 1 - point.age / TRAIL.seconds) * (1 - i / points.length);
      const half = BALL.radius * TRAIL.width * Math.sqrt(fade);
      for (const [k, sign] of [[0, 1], [1, -1]]) {
        const v = i * 2 + k;
        positions[v * 3] = point.position.x + side.x * half * sign;
        positions[v * 3 + 1] = point.position.y + side.y * half * sign;
        positions[v * 3 + 2] = point.position.z + side.z * half * sign;
        colors.set([color.r, color.g, color.b, TRAIL.opacity * Math.sqrt(fade)], v * 4);
      }
    });
    geometry.setDrawRange(0, (points.length - 1) * 6);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  return {
    mesh,
    update,
    clear,
    // Màu theo đội vừa đánh quả bóng, pha trắng cho dễ nhìn
    setTeam(team) {
      color.setHex(team === 1 ? COLORS.teamA : COLORS.teamB).lerp(new THREE.Color(0xffffff), 0.15);
    },
  };
}
