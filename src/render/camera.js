// Camera mặc định đi theo người và tự đổi góc khi phát, nhảy phát, nhảy đập.
// Hướng ngang gần như cố định để phím đi và điểm ngắm không bị xoay lung tung.
import * as THREE from 'three';
import { COURT, CAMERA } from '../config.js';

export const VIEW_NAMES = ['Theo người', 'Cố định', 'Truyền hình', 'Theo nhân vật'];

const { clamp, degToRad, radToDeg } = THREE.MathUtils;

// Hệ số làm mượt cho mỗi khung 60 Hz, đổi sang bước thời gian bất kỳ
const smooth = (factor, dt) => 1 - (1 - factor) ** (dt * 60);

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const wantedPosition = new THREE.Vector3();
  const wantedTarget = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const probe = new THREE.PerspectiveCamera(50, 1, 0.1, 200); // thử góc trước khi dùng
  const point = new THREE.Vector3();
  let index = 0;
  let baseTan = 0.5;
  let wide = true; // góc rộng sau lưng, hay góc hẹp (truyền hình, theo nhân vật, xem lại)
  let zoom = 1; // người chơi chỉnh bằng con lăn
  let widen = 1; // tự mở thêm khi bóng sắp ra khỏi hình
  let snap = true;
  let shot = 'follow'; // follow | nape | serveJump | spike
  let airborne = false;

  // Điểm trên sàn nhìn thấy ở giữa hình, khi đứng ở độ cao height và chúi pitch độ
  const floorAhead = (z, { height, pitch }) => z - height / Math.tan(degToRad(pitch));

  function compose(player, ball, replay) {
    if (replay) {
      // Xem lại: đứng chéo góc, quay theo bóng
      wantedPosition.set(COURT.width / 2 + 6.5, 4.5, COURT.length / 2 + 2);
      const focus = ball ?? player;
      wantedTarget.set(focus.x * 0.6, clamp(focus.y * 0.6, 0.8, 3), focus.z * 0.6);
      return;
    }
    if (index === 1) {
      const z = 11.6 - (12 - COURT.length) / 2; // sân ngắn hơn thì đứng gần hơn
      wantedPosition.set(0, CAMERA.fixed.height, z);
      wantedTarget.set(0, 0, floorAhead(z, CAMERA.fixed));
      return;
    }
    if (index === 2) {
      wantedPosition.set(COURT.length + 4, 8, 0);
      wantedTarget.set(0, 0.8, 0);
      return;
    }
    if (index === 3) {
      wantedPosition.set(player.x, 3.4, player.z + 5);
      wantedTarget.set(player.x * 0.7, 1.5, player.z - 4);
      return;
    }
    if (shot === 'nape') {
      const { height, behind } = CAMERA.nape;
      wantedPosition.set(player.x, height, player.z + behind);
      wantedTarget.set(player.x * 0.4, 0.5, -COURT.length * 0.2);
      return;
    }
    const view = CAMERA[shot];
    const z = Math.max(view.minZ ?? -Infinity, player.z + view.behind);
    wantedPosition.set(player.x * 0.9, view.height, z);
    wantedTarget.set(player.x * 0.5, 0, floorAhead(z, view));
  }

  // Chọn góc theo việc người chơi đang làm
  function choose(player, ball, serving, tossing) {
    const up = player.y > 0;
    const tookOff = up && !airborne;
    airborne = up;
    if (serving) shot = tossing || up ? 'serveJump' : 'nape';
    else if (!up) shot = 'follow';
    // Bật nhảy khi bóng đang bên mình là để đập; bóng bên kia là chắn, giữ góc thường.
    // Đã chọn lúc bật thì giữ tới khi tiếp đất (kể cả sau cú nhảy phát)
    else if (tookOff && shot === 'follow') shot = ball && ball.z > -0.5 ? 'spike' : 'follow';
  }

  const fovFor = (scale) => radToDeg(Math.atan(baseTan * scale)) * 2;

  // Lùi góc định dùng thêm back mét thì có thấy trọn từng đồng đội (chân và đầu) không
  function seesAll(mates, back) {
    probe.position.copy(wantedPosition);
    probe.position.y += back * CAMERA.mates.lift;
    probe.position.z += back;
    probe.lookAt(wantedTarget);
    probe.updateMatrixWorld();
    return mates.every((mate) =>
      [0, CAMERA.mates.tall].every((up) => {
        point.set(mate.x, mate.y + up, mate.z).applyMatrix4(probe.matrixWorldInverse);
        if (point.z > -probe.near) return false; // ở sau lưng camera
        point.applyMatrix4(probe.projectionMatrix);
        return Math.abs(point.x) <= 0.9 && Math.abs(point.y) <= 0.9;
      }));
  }

  // Ưu tiên thấy đồng đội: lùi ra vừa đủ, lùi liên tục nên hình không giật
  function keepMates(mates) {
    probe.fov = fovFor(zoom);
    probe.aspect = camera.aspect;
    probe.updateProjectionMatrix();
    if (!mates.length || seesAll(mates, 0)) return;
    let low = 0;
    let high = CAMERA.mates.maxBack;
    for (let i = 0; i < 12; i++) {
      const middle = (low + high) / 2;
      if (seesAll(mates, middle)) high = middle;
      else low = middle;
    }
    wantedPosition.y += high * CAMERA.mates.lift;
    wantedPosition.z += high;
  }

  function setScale(scale) {
    camera.fov = fovFor(scale);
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

  // player: vị trí nhân vật; ball: vị trí bóng đang bay hoặc null; mates: vị trí đồng đội
  function update(player, dt, { ball = null, mates = [], serving = false, tossing = false, replay = false } = {}) {
    choose(player, ball, serving && !replay, tossing);
    compose(player, ball, replay);
    wide = !replay && index <= 1;
    updateBase();
    // Góc truyền hình đứng bên hông vốn đã thấy cả sân
    if (!replay && index !== 2) keepMates(mates);
    if (snap) {
      position.copy(wantedPosition);
      target.copy(wantedTarget);
      snap = false;
    } else {
      const rate = shot === 'follow' || index !== 0 || replay ? CAMERA.followSmoothness : CAMERA.jumpSmoothness;
      position.lerp(wantedPosition, smooth(rate, dt));
      target.lerp(wantedTarget, smooth(rate, dt));
    }
    camera.position.copy(position);
    camera.lookAt(target);

    // Mở khá nhanh khi cần, thu lại từ từ để hình không giật
    const need = widenFor(ball);
    widen += (need - widen) * smooth(need > widen ? 0.08 : 0.03, dt);
    setScale(zoom * widen);
    camera.updateMatrixWorld();
  }

  // Cửa sổ hẹp thì mở thêm góc dọc để không cắt mất hai bên sân
  function updateBase() {
    const fov = wide ? CAMERA.fov : CAMERA.otherFov;
    baseTan = Math.min(1.3, Math.tan(degToRad(fov / 2)) * Math.max(1, 1.6 / camera.aspect));
  }

  function resize(width, height) {
    camera.aspect = width / height;
    updateBase();
    setScale(zoom * widen);
  }

  // delta dương (lăn xuống) = nhìn xa ra
  function zoomBy(delta) {
    zoom = clamp(zoom * (delta > 0 ? 1.08 : 1 / 1.08), 0.75, 1.35);
  }

  // Phím V: lần lượt vừa → gần → xa
  const LEVELS = [1, 0.8, 1.25];
  let level = 0;
  function cycleZoom() {
    level = (level + 1) % LEVELS.length;
    zoom = LEVELS[level];
    return ['Vừa', 'Gần', 'Xa'][level];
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

  return { camera, resize, next, update, toWorld, zoomBy, cycleZoom, cut: () => (snap = true) };
}
