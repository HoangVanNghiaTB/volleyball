import * as THREE from 'three';
import { BALL, COLORS } from '../config.js';

const css = (color) => `#${color.toString(16).padStart(6, '0')}`;

// Bóng trắng ngà với vài mảng màu để thấy bóng xoay
function ballTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 120;
  const context = canvas.getContext('2d');
  context.fillStyle = css(COLORS.line);
  context.fillRect(0, 0, 240, 120);
  for (let i = 0; i < 3; i++) {
    context.fillStyle = css(COLORS.teamB);
    context.fillRect(i * 80, 0, 22, 120);
    context.fillStyle = css(COLORS.aim);
    context.fillRect(i * 80 + 22, 0, 16, 120);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function flatMesh(geometry, material, y) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

export function createBallView() {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL.radius, 24, 16),
    new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.7 }),
  );

  // Bóng đổ nằm ngay dưới quả bóng, để canh vị trí và độ cao
  const shadow = flatMesh(
    new THREE.CircleGeometry(BALL.radius * 1.5, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false }),
    0.008,
  );

  // Dấu điểm rơi dự đoán: trắng = trong sân, đỏ = ngoài sân
  const landingMaterial = new THREE.MeshBasicMaterial({ color: COLORS.line });
  const landing = flatMesh(new THREE.RingGeometry(0.28, 0.36, 40), landingMaterial, 0.012);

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
  group.add(mesh, shadow, landing);
  group.visible = false;

  const axis = new THREE.Vector3();

  function update(ball, position, prediction, dt) {
    group.visible = true;
    mesh.position.copy(position);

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
      landingMaterial.color.setHex(prediction.inBounds ? COLORS.line : COLORS.antenna);
    }
  }

  return { group, update };
}
