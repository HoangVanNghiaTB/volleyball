// Camera bám theo, điểm nhìn là trung bình có trọng số của người, bóng và sân.
// Hướng ngang gần như cố định để phím đi và điểm ngắm không bị xoay lung tung.
import * as THREE from 'three';
import { COURT, CAMERA } from '../config.js';

export const VIEW_NAMES = ['Theo người', 'Góc rộng', 'Nhìn ngang'];

const { clamp, degToRad, radToDeg, lerp } = THREE.MathUtils;

// Hệ số làm mượt cho mỗi khung 60 Hz, đổi sang bước thời gian bất kỳ
const smooth = (factor, dt) => 1 - (1 - factor) ** (dt * 60);

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const wantedPosition = new THREE.Vector3();
  const wantedTarget = new THREE.Vector3();
  const projected = new THREE.Vector3();
  let index = 0;
  let baseTan = 0.5;
  let zoom = 1; // người chơi chỉnh bằng con lăn
  let widen = 1; // tự mở thêm khi bóng sắp ra khỏi hình
  let snap = true;

  // Điểm nhìn = α·người + β·bóng + γ·sân
  function aimPoint(player, ball, landing, serving, out) {
    const court = serving ? { x: 0, y: 0.5, z: -3 } : { x: 0, y: 0.8, z: -0.5 };
    let alpha = 0.4;
    let beta = 0;
    let bx = 0;
    let by = 0;
    let bz = 0;
    if (ball && !serving) {
      // Bóng càng xa người thì càng được ưu tiên
      const far = clamp((Math.hypot(ball.x - player.x, ball.z - player.z) - 2) / 6, 0, 1);
      alpha = lerp(0.5, 0.25, far);
      beta = lerp(0.2, 0.45, far);
      // Nhìn trước về chỗ bóng sắp rơi
      bx = landing ? lerp(ball.x, landing.x, 0.4) : ball.x;
      bz = landing ? lerp(ball.z, landing.z, 0.4) : ball.z;
      by = Math.min(ball.y, 5);
    }
    const gamma = 1 - alpha - beta;
    return out.set(
      alpha * player.x + beta * bx + gamma * court.x,
      alpha * 1 + beta * by + gamma * court.y,
      alpha * player.z + beta * bz + gamma * court.z,
    );
  }

  function compose(player, { ball, landing, serving, replay }) {
    if (replay) {
      // Xem lại: đứng chéo góc, quay theo bóng
      wantedPosition.set(COURT.width / 2 + 6.5, 4.5, COURT.length / 2 + 2);
      const focus = ball ?? player;
      wantedTarget.set(focus.x * 0.6, clamp(focus.y * 0.6, 0.8, 3), focus.z * 0.6);
      return;
    }
    if (index === 2) {
      wantedPosition.set(COURT.length + 3, 6, 0);
      wantedTarget.set(0, 1, 0);
      return;
    }
    if (index === 1) {
      wantedPosition.set(player.x * 0.15, 8.5, COURT.length / 2 + 9.5);
      wantedTarget.set(player.x * 0.15, 0.3, -0.5);
      return;
    }
    const z = clamp(player.z + CAMERA.distance, CAMERA.minZ, CAMERA.maxZ);
    wantedPosition.set(player.x * 0.6, CAMERA.height, z);
    aimPoint(player, ball, landing, serving, wantedTarget);

    // Lia ngang ít thôi, góc chúi giữ trong khoảng cho phép
    wantedTarget.x = wantedPosition.x + (wantedTarget.x - wantedPosition.x) * 0.5;
    const depth = Math.max(4, z - wantedTarget.z);
    const pitch = clamp(
      Math.atan2(CAMERA.height - wantedTarget.y, depth),
      degToRad(CAMERA.minPitch),
      degToRad(CAMERA.maxPitch),
    );
    wantedTarget.y = CAMERA.height - Math.tan(pitch) * depth;
  }

  function setScale(scale) {
    camera.fov = radToDeg(Math.atan(baseTan * scale)) * 2;
    camera.updateProjectionMatrix();
  }

  // Cần mở góc bao nhiêu để thấy được bóng (1 = không cần)
  function widenFor(ball) {
    if (!ball) return 1;
    setScale(zoom);
    camera.updateMatrixWorld();
    projected.copy(ball).project(camera);
    const needed = Math.max(Math.abs(projected.x) / 0.92, projected.y / 0.85, -projected.y / 0.92, 1);
    return Math.min(CAMERA.maxWiden, needed);
  }

  // player: vị trí nhân vật; ball: vị trí bóng đang bay hoặc null
  function update(player, dt, { ball = null, landing = null, serving = false, replay = false } = {}) {
    compose(player, { ball, landing, serving, replay });
    if (snap) {
      position.copy(wantedPosition);
      target.copy(wantedTarget);
      snap = false;
    } else {
      position.lerp(wantedPosition, smooth(CAMERA.followSmoothness, dt));
      target.lerp(wantedTarget, smooth(CAMERA.rotationSmoothness, dt));
    }
    camera.position.copy(position);
    camera.lookAt(target);

    // Mở khá nhanh khi cần, thu lại từ từ để hình không giật
    const need = widenFor(ball);
    widen += (need - widen) * smooth(need > widen ? 0.08 : 0.03, dt);
    setScale(zoom * widen);
    camera.updateMatrixWorld();
  }

  function resize(width, height) {
    camera.aspect = width / height;
    // Giữ góc nhìn ngang; màn hình rất rộng thì không thu hẹp theo chiều dọc thêm nữa
    baseTan = Math.tan(degToRad(CAMERA.horizontalFov / 2)) / Math.min(camera.aspect, 1.9);
    baseTan = Math.min(baseTan, 0.9);
    setScale(zoom * widen);
  }

  // delta dương (lăn xuống) = nhìn xa ra
  function zoomBy(delta) {
    zoom = clamp(zoom * (delta > 0 ? 1.08 : 1 / 1.08), 0.75, 1.35);
  }

  // Trả về tên góc nhìn mới
  function next() {
    index = (index + 1) % VIEW_NAMES.length;
    return VIEW_NAMES[index];
  }

  // Đổi hướng đi theo màn hình (phải, lên) thành hướng đi trên sân
  function toWorld({ right, forward }) {
    // Góc nhìn sau lưng: phím đi luôn song song với vạch sân
    if (index !== 2) return { x: right, z: -forward };
    return { x: -forward, z: -right };
  }

  return { camera, resize, next, update, toWorld, zoomBy, cut: () => (snap = true) };
}
