import * as THREE from 'three';
import { BALL, COLORS } from '../config.js';
import { toon, outline, canvasTexture } from './toon.js';

const VISUAL = 1.35; // vẽ bóng to hơn thật cho dễ theo dõi

// Các dải vàng, xanh, trắng uốn lượn để thấy bóng xoay
const ballTexture = () => canvasTexture(256, 128, (context, w, h) => {
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    for (const [color, offset, width] of [['#ffd23c', 0, 26], ['#2b4fb8', 26, 22]]) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(i * 64 + offset - 20, -10);
      context.bezierCurveTo(i * 64 + offset + 45, 40, i * 64 + offset - 45, 88, i * 64 + offset + 20, h + 10);
      context.stroke();
    }
  }
});

function flatMesh(geometry, material, y) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

export function createBallView() {
  const mesh = outline(new THREE.Mesh(
    new THREE.SphereGeometry(BALL.radius * VISUAL, 24, 16),
    toon(0xffffff, { map: ballTexture() }),
  ), 0.012);

  // Vòng quanh bóng, màu của đội vừa chạm
  const halo = new THREE.Group();
  const haloColor = new THREE.MeshBasicMaterial({ color: COLORS.line, transparent: true, depthWrite: false });
  const dark = new THREE.MeshBasicMaterial({ color: 0x15131a, transparent: true, depthWrite: false });
  const r = BALL.radius * VISUAL;
  halo.add(
    new THREE.Mesh(new THREE.RingGeometry(r * 1.3, r * 1.62, 40), haloColor),
    new THREE.Mesh(new THREE.RingGeometry(r * 1.16, r * 1.3, 40), dark),
    new THREE.Mesh(new THREE.RingGeometry(r * 1.62, r * 1.74, 40), dark),
  );

  // Bóng đổ nằm ngay dưới quả bóng, để canh vị trí và độ cao
  const shadow = flatMesh(
    new THREE.CircleGeometry(BALL.radius * 1.8, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false }),
    0.008,
  );

  // Dấu điểm rơi dự đoán: cam = trong sân, đỏ = ngoài sân
  const landingMaterial = new THREE.MeshBasicMaterial({ color: COLORS.landing, transparent: true, depthWrite: false });
  const landing = flatMesh(new THREE.RingGeometry(0.3, 0.39, 40), landingMaterial, 0.014);
  const edge = new THREE.MeshBasicMaterial({ color: 0x15131a, transparent: true, depthWrite: false });
  landing.add(
    new THREE.Mesh(new THREE.RingGeometry(0.39, 0.43, 40), edge),
    new THREE.Mesh(new THREE.RingGeometry(0.265, 0.3, 40), edge),
    new THREE.Mesh(new THREE.RingGeometry(0.17, 0.23, 32), landingMaterial),
    new THREE.Mesh(new THREE.CircleGeometry(0.17, 32), new THREE.MeshBasicMaterial({
      color: 0x15131a, transparent: true, opacity: 0.4, depthWrite: false,
    })),
  );

  // Bản mờ chỉ hiện ở phần bóng bị người hoặc lưới che, để không mất dấu bóng
  const ghost = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({
      color: COLORS.line, transparent: true, opacity: 0.55,
      depthFunc: THREE.GreaterDepth, depthWrite: false,
    }),
  );
  ghost.renderOrder = 10;
  mesh.add(ghost);

  const group = new THREE.Group();
  group.add(mesh, halo, shadow, landing);
  group.visible = false;

  const axis = new THREE.Vector3();

  function update(ball, position, prediction, dt, camera) {
    group.visible = true;
    mesh.position.copy(position);
    halo.position.copy(position);
    halo.quaternion.copy(camera.quaternion);

    shadow.position.x = position.x;
    shadow.position.z = position.z;
    const height = Math.max(0, position.y - BALL.radius);
    shadow.scale.setScalar(1 + height * 0.12);
    shadow.material.opacity = Math.max(0.15, 0.45 - height * 0.05);

    const speed = Math.hypot(ball.vx, ball.vz);
    if (ball.active && speed > 0.05) {
      axis.set(ball.vz, 0, -ball.vx).normalize();
      mesh.rotateOnWorldAxis(axis, (speed * dt) / (BALL.radius * 3));
    }

    landing.visible = prediction !== null;
    if (prediction) {
      landing.position.x = prediction.x;
      landing.position.z = prediction.z;
      landingMaterial.color.setHex(prediction.inBounds ? COLORS.landing : COLORS.antenna);
    }
  }

  return {
    group,
    update,
    // team: 1, -1 hoặc 0 (chưa ai chạm)
    setTeam: (team) => haloColor.color.setHex(team === 1 ? COLORS.teamA : team === -1 ? COLORS.teamB : COLORS.line),
  };
}
