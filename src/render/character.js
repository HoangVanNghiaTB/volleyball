import * as THREE from 'three';
import { COLORS, DIVE } from '../config.js';

const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });

function part(geometry, mat, x, y, z) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

// Chân gắn tại khớp để xoay khi chạy
function limb(radius, length, mat, x, y) {
  const joint = new THREE.Group();
  joint.position.set(x, y, 0);
  joint.add(part(new THREE.CapsuleGeometry(radius, length - radius * 2, 4, 8), mat, 0, -length / 2, 0));
  return joint;
}

const HIP = 0.85; // thân trên nghiêng quanh hông

// Mỗi tư thế: lean = độ ngả thân trên (dương là cúi về trước),
// hands = [x, y, z] của hai tay tính từ chân, z phía trước.
// Tay thứ nhất ở bên phải của nhân vật (x âm).
const POSES = {
  idle: { lean: 0, hands: [[-0.32, 0.95, 0], [0.32, 0.95, 0]] },
  run: { lean: 0.15, hands: [[-0.32, 1.0, 0], [0.32, 1.0, 0]] },
  sprint: { lean: 0.35, hands: [[-0.32, 1.05, 0], [0.32, 1.05, 0]] },
  jump: { lean: -0.08, hands: [[-0.3, 1.95, 0.1], [0.3, 1.95, 0.1]] },
  land: { lean: 0.25, hands: [[-0.36, 0.9, 0.15], [0.36, 0.9, 0.15]] },
  receive: { lean: 0.45, hands: [[-0.07, 0.8, 0.45], [0.07, 0.8, 0.45]] }, // chụm tay đỡ thấp
  set: { lean: -0.1, hands: [[-0.15, 1.95, 0.22], [0.15, 1.95, 0.22]] }, // hai tay trên trán
  spike: { lean: -0.3, hands: [[-0.3, 2.05, -0.25], [0.2, 1.85, 0.35]] }, // vung tay ra sau
  spikeHit: { lean: 0.35, hands: [[-0.12, 2.1, 0.45], [0.3, 1.1, 0]] },
  tip: { lean: 0.05, hands: [[-0.15, 2.2, 0.3], [0.32, 1.2, 0]] }, // một tay đẩy
  block: { lean: 0.12, hands: [[-0.22, 2.35, 0.25], [0.22, 2.35, 0.25]] },
  dive: { lean: 0, hands: [[-0.15, 2, 0.1], [0.15, 2, 0.1]] }, // thân nằm sấp nên "lên" là ra trước
  hold: { lean: 0.1, hands: [[-0.12, 1.05, 0.4], [0.12, 1.05, 0.4]] }, // cầm bóng chờ phát
};

// serve: 'hold' khi chờ phát, 'toss' khi đang tung bóng phát cao tay
function poseName(player, serve) {
  const { action, state } = player;
  if (player.dive) return 'dive';
  if (action) return action.type === 'spike' && action.done ? 'spikeHit' : action.type;
  if (serve) return serve === 'toss' ? 'spike' : 'hold';
  if (state === 'airborne') return 'jump';
  if (state === 'landing') return 'land';
  if (state === 'sprint') return 'sprint';
  return state === 'move' ? 'run' : 'idle';
}

// Nhân vật cao khoảng 1,75 m, mặt nhìn về z dương
export function createCharacter(teamColor) {
  const shirt = material(teamColor);
  const skin = material(COLORS.skin);
  const shorts = material(COLORS.shorts);

  const group = new THREE.Group();
  const body = new THREE.Group(); // cả người, ngả quanh chân khi lao
  const upper = new THREE.Group(); // thân trên, nghiêng quanh hông
  upper.position.y = HIP;
  group.add(body);
  body.add(upper);

  upper.add(part(new THREE.CapsuleGeometry(0.2, 0.34, 4, 12), shirt, 0, 1.17 - HIP, 0));
  upper.add(part(new THREE.SphereGeometry(0.16, 20, 16), skin, 0, 1.64 - HIP, 0));
  upper.add(part(new THREE.BoxGeometry(0.18, 0.05, 0.04), shorts, 0, 1.66 - HIP, 0.145)); // mắt, cho thấy hướng nhìn
  body.add(part(new THREE.CylinderGeometry(0.19, 0.17, 0.22, 12), shorts, 0, 0.87, 0));

  // Tay chỉ là hai quả cầu rời
  const hands = POSES.idle.hands.map(([x, y, z]) =>
    part(new THREE.SphereGeometry(0.09, 16, 12), skin, x, y - HIP, z));
  const legs = [-1, 1].map((side) => limb(0.085, 0.84, skin, side * 0.11, 0.84));
  upper.add(...hands);
  body.add(...legs);

  let stride = 0;
  const target = new THREE.Vector3();

  function animate(player, dt, serve = null) {
    const pose = POSES[poseName(player, serve)];
    // Trượt nhanh tới tư thế mới thay vì nhảy cóc
    const blend = 1 - Math.exp(-22 * dt);
    upper.rotation.x += (pose.lean - upper.rotation.x) * blend;
    pose.hands.forEach(([x, y, z], i) => hands[i].position.lerp(target.set(x, y - HIP, z), blend));

    // Chân: bước khi chạy, co nhẹ khi trên không
    const speed = Math.hypot(player.vx, player.vz);
    const airborne = player.state === 'airborne';
    stride += speed * dt * 2.4;
    const swing = airborne || player.dive ? 0 : Math.sin(stride) * Math.min(1, speed / 4) * 0.7;
    legs[0].rotation.x = airborne ? 0.35 : swing;
    legs[1].rotation.x = airborne ? 0.15 : -swing;

    // Lao người: ngả sấp, đứng dậy dần ở cuối thời gian phục hồi
    const down = player.dive && player.dive.time < DIVE.slideTime + DIVE.recoverTime * 0.6;
    body.rotation.x += ((down ? 1.4 : 0) - body.rotation.x) * (1 - Math.exp(-14 * dt));
    const crouch = player.state === 'landing' || player.action?.type === 'receive';
    body.position.y = (crouch ? -0.12 : 0) + (body.rotation.x / 1.4) * 0.2;
  }

  return { group, animate };
}
