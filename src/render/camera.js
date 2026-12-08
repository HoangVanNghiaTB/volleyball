import * as THREE from 'three';
import { COURT } from '../config.js';

const VIEWS = [
  // Sau lưng đội mình, nhìn về phía lưới
  {
    position: [0, 6, COURT.length / 2 + 7],
    target: [0, 0.5, 0],
    // Lia nhẹ theo nhân vật để không mất hình khi lùi ra sau cuối sân
    follow: (player) => ({ x: player.x * 0.25, z: Math.max(0, player.z - (COURT.length / 2 - 1)) }),
  },
  // Nhìn ngang từ biên dọc, dễ canh độ cao bóng
  {
    position: [COURT.length + 3, 6, 0],
    target: [0, 1, 0],
    follow: () => ({ x: 0, z: 0 }),
  },
];

const BASE_FOV = 45;
const MAX_WIDEN = 1.45; // mở góc tối đa để giữ bóng trong hình

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.1, 200);
  const offset = { x: 0, z: 0 };
  const projected = new THREE.Vector3();
  let index = 0;
  let narrow = 1; // hệ số cho cửa sổ hẹp
  let zoom = 1; // người chơi chỉnh bằng con lăn
  let widen = 1; // tự mở thêm khi bóng sắp ra khỏi hình

  function apply() {
    const { position, target } = VIEWS[index];
    camera.position.set(position[0] + offset.x, position[1], position[2] + offset.z);
    camera.lookAt(target[0] + offset.x, target[1], target[2] + offset.z);
  }

  function setScale(scale) {
    const base = Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2));
    camera.fov = THREE.MathUtils.radToDeg(Math.atan(base * scale)) * 2;
    camera.updateProjectionMatrix();
  }

  // Cần mở góc bao nhiêu để thấy được bóng (1 = không cần)
  function widenFor(ball) {
    if (!ball) return 1;
    setScale(narrow * zoom);
    camera.updateMatrixWorld();
    projected.copy(ball).project(camera);
    const needed = Math.max(Math.abs(projected.x) / 0.92, projected.y / 0.82, -projected.y / 0.92, 1);
    return Math.min(MAX_WIDEN, needed);
  }

  function update(player, dt, ball = null) {
    const wanted = VIEWS[index].follow(player);
    const blend = 1 - Math.exp(-6 * dt);
    offset.x += (wanted.x - offset.x) * blend;
    offset.z += (wanted.z - offset.z) * blend;
    apply();

    // Mở nhanh khi cần, thu lại từ từ để hình không giật
    const need = widenFor(ball);
    widen += (need - widen) * (1 - Math.exp(-(need > widen ? 10 : 2) * dt));
    setScale(narrow * zoom * widen);
  }

  function resize(width, height) {
    camera.aspect = width / height;
    // Cửa sổ hẹp thì mở rộng góc nhìn để không cắt mất sân
    narrow = Math.max(1, 1.6 / camera.aspect);
    setScale(narrow * zoom * widen);
  }

  // delta dương (lăn xuống) = nhìn xa ra
  function zoomBy(delta) {
    zoom = THREE.MathUtils.clamp(zoom * (delta > 0 ? 1.08 : 1 / 1.08), 0.75, 1.35);
  }

  function next() {
    index = (index + 1) % VIEWS.length;
    offset.x = 0;
    offset.z = 0;
    apply();
  }

  // Đổi hướng đi theo màn hình (phải, lên) thành hướng đi trên sân
  function toWorld({ right, forward }) {
    const length = Math.hypot(camera.matrixWorld.elements[0], camera.matrixWorld.elements[2]);
    const rightX = camera.matrixWorld.elements[0] / length;
    const rightZ = camera.matrixWorld.elements[2] / length;
    return {
      x: rightX * right + rightZ * forward,
      z: rightZ * right - rightX * forward,
    };
  }

  apply();
  camera.updateMatrixWorld();
  return { camera, resize, next, update, toWorld, zoomBy };
}
