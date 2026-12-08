// Nhân vật và chuyển động, dựng hoàn toàn bằng code (không có file animation).
// Hai nguyên tắc:
//   - Chân đang trụ đứng yên trên sàn (bước theo quãng đường đi được), không trượt.
//   - Tay tới đúng chỗ bóng ở đúng bước logic cho bóng bay đi.
import * as THREE from 'three';
import { COLORS, DIVE, PLAYER } from '../config.js';

const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });

function part(geometry, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

const HIP = 0.84;
const BONE = 0.42; // đùi và cẳng chân dài bằng nhau
const ANKLE = 0.07;
const HIP_WIDTH = 0.11;
const SHOULDER = new THREE.Vector3(0, 1.38 - HIP, 0);
const MAX_ARM = 1.35; // tay là cầu rời nên được vươn xa hơn tay thật một chút
const CONTACT_HOLD = 0.07; // giây tay dừng ở điểm chạm trước khi vung theo đà

const clamp = THREE.MathUtils.clamp;
const smooth = (rate, dt) => 1 - Math.exp(-rate * dt);

// lean: dương = cúi về trước; hands: [x, y, z] tính từ chân, z phía trước,
// tay thứ nhất bên phải nhân vật (x âm); crouch: hạ hông; stance: nửa độ rộng hai bàn chân
const pose = (lean, right, left, crouch = 0.04, stance = 0.14) =>
  ({ lean, hands: [right, left], crouch, stance });

const POSES = {
  idle: pose(0.08, [-0.3, 0.98, 0.16], [0.3, 0.98, 0.16], 0.06, 0.18),
  move: pose(0.14, [-0.32, 1.02, 0.05], [0.32, 1.02, 0.05]),
  sprint: pose(0.32, [-0.3, 1.1, 0.05], [0.3, 1.1, 0.05], 0.09, 0.12),
  // Lấy đà: chạy tới với bóng cao, hai tay đưa ra sau
  approach: pose(0.36, [-0.34, 1.05, -0.42], [0.34, 1.05, -0.42], 0.12, 0.13),
  hold: pose(0.1, [-0.12, 1.05, 0.4], [0.12, 1.05, 0.4]),
  tossUp: pose(-0.1, [-0.34, 1.3, -0.2], [0.14, 2.05, 0.38], 0.02, 0.18), // vừa tung bóng
  takeoff: pose(-0.05, [-0.3, 1.9, 0.15], [0.3, 1.9, 0.15]),
  // Giai đoạn của cú đập: kéo tay ra sau, tay kia chỉ bóng → chạm → vung theo đà
  windup: pose(-0.28, [-0.4, 1.8, -0.4], [0.2, 2.05, 0.4]),
  spikeAfter: pose(0.42, [0.12, 0.9, 0.4], [0.34, 1.15, -0.05]),
  fall: pose(0.08, [-0.36, 1.25, 0.2], [0.36, 1.25, 0.2]),
  land: pose(0.35, [-0.4, 0.85, 0.2], [0.4, 0.85, 0.2], 0.26, 0.2),
  receive: pose(0.45, [-0.07, 0.72, 0.5], [0.07, 0.72, 0.5], 0.27, 0.27),
  receiveAfter: pose(0.25, [-0.07, 1.1, 0.55], [0.07, 1.1, 0.55], 0.12, 0.25),
  set: pose(-0.05, [-0.15, 1.82, 0.22], [0.15, 1.82, 0.22], 0.16, 0.19),
  setAfter: pose(-0.14, [-0.2, 2.18, 0.34], [0.2, 2.18, 0.34], 0, 0.17),
  tip: pose(0.02, [-0.18, 2.1, 0.15], [0.3, 1.5, 0.15]),
  tipAfter: pose(0.15, [-0.14, 2.15, 0.45], [0.32, 1.2, 0]),
  block: pose(0.1, [-0.22, 2.35, 0.25], [0.22, 2.35, 0.25]),
  dive: pose(0, [-0.15, 2, 0.1], [0.15, 2, 0.1]), // thân nằm sấp nên "lên" là ra trước
  getUp: pose(0.55, [-0.3, 0.55, 0.45], [0.34, 1.0, 0.2], 0.3, 0.22),
  cheer: pose(-0.12, [-0.35, 2.1, 0.05], [0.35, 2.1, 0.05]),
  sad: pose(0.3, [-0.24, 0.82, 0.1], [0.24, 0.82, 0.1], 0.1, 0.16),
  wave: pose(-0.02, [-0.42, 1.95, 0.1], [0.3, 0.98, 0.1]),
};

const AFTER = { spike: 'spikeAfter', receive: 'receiveAfter', set: 'setAfter', tip: 'tipAfter', block: 'block', dive: 'dive' };

// Chỗ đặt hai tay so với tâm bóng lúc chạm
const TOUCH = {
  spike: [[0, 0.03, -0.1], null], // chỉ tay phải
  tip: [[0, -0.08, -0.08], null],
  receive: [[-0.07, -0.14, -0.04], [0.07, -0.14, -0.04]],
  dive: [[-0.07, -0.12, -0.04], [0.07, -0.12, -0.04]],
  set: [[-0.13, -0.06, -0.07], [0.13, -0.06, -0.07]],
  block: [[-0.14, 0, 0.04], [0.14, 0, 0.04]],
};

// Nhân vật cao khoảng 1,75 m, mặt nhìn về z dương
export function createCharacter(teamColor) {
  const shirt = material(teamColor);
  const skin = material(COLORS.skin);
  const shorts = material(COLORS.shorts);
  const shoe = material(COLORS.line);

  const group = new THREE.Group();
  const body = new THREE.Group(); // cả người, ngả quanh chân khi lao
  const pelvis = new THREE.Group(); // hạ xuống khi khuỵu gối
  const upper = new THREE.Group(); // thân trên, nghiêng quanh hông
  const head = new THREE.Group();
  group.add(body);
  body.add(pelvis);
  pelvis.add(upper);

  upper.add(part(new THREE.CapsuleGeometry(0.2, 0.34, 4, 12), shirt, 0, 1.17 - HIP, 0));
  head.position.y = 1.64 - HIP;
  head.add(part(new THREE.SphereGeometry(0.16, 20, 16), skin));
  head.add(part(new THREE.BoxGeometry(0.18, 0.05, 0.04), shorts, 0, 0.02, 0.145)); // mắt, cho thấy hướng nhìn
  upper.add(head);
  pelvis.add(part(new THREE.CylinderGeometry(0.19, 0.17, 0.2, 12), shorts, 0, 0.02, 0));

  const handGeometry = new THREE.SphereGeometry(0.09, 16, 12);
  const hands = POSES.idle.hands.map(([x, y, z]) => part(handGeometry, skin, x, y - HIP, z));
  upper.add(...hands);

  const legs = [-1, 1].map((side) => {
    const thigh = part(new THREE.CapsuleGeometry(0.09, BONE - 0.06, 4, 8), shorts);
    const shin = part(new THREE.CapsuleGeometry(0.07, BONE - 0.04, 4, 8), skin);
    const foot = part(new THREE.BoxGeometry(0.13, 0.09, 0.24), shoe);
    body.add(thigh, shin, foot);
    return { side, thigh, shin, foot, target: new THREE.Vector3(side * 0.14, ANKLE, 0) };
  });

  let phase = 0; // vòng bước chân, 0..1
  let time = 0;
  let airTime = 0;
  let landing = 0; // lún sau khi tiếp đất, tắt dần
  let lean = 0;
  let roll = 0;
  let crouch = 0.05;
  let stance = 0.18;
  let touch = null; // { at, type, time } sau khi chạm bóng
  let mood = null; // { name, time }
  const last = new THREE.Vector3();
  const velocity = new THREE.Vector2(); // trong hệ của nhân vật
  const accel = new THREE.Vector2();
  let lastFacing = 0;
  let turn = 0;
  let started = false;

  const goal = [new THREE.Vector3(), new THREE.Vector3()];
  const hip = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const reachDir = new THREE.Vector3();
  const bend = new THREE.Vector3();
  const point = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  function bone(mesh, from, to) {
    mesh.position.addVectors(from, to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, point.subVectors(from, to).normalize());
  }

  // Tính đầu gối từ vị trí hông và bàn chân (gối luôn gập về trước)
  function solveLeg(leg) {
    hip.set(leg.side * HIP_WIDTH, pelvis.position.y, 0);
    reachDir.subVectors(leg.target, hip);
    const length = clamp(reachDir.length(), 0.25, BONE * 2 - 0.001);
    reachDir.normalize();
    leg.foot.position.copy(hip).addScaledVector(reachDir, length);
    bend.set(0, 0, 1).addScaledVector(reachDir, -reachDir.z).normalize();
    knee.copy(hip)
      .addScaledVector(reachDir, length / 2)
      .addScaledVector(bend, Math.sqrt(BONE * BONE - (length / 2) ** 2));
    bone(leg.thigh, hip, knee);
    bone(leg.shin, knee, leg.foot.position);
    leg.foot.position.z += 0.04;
  }

  // Điểm bóng (tọa độ sân) đổi sang chỗ đặt tay i, trong hệ thân trên
  function handAt(i, type, ball, out) {
    const offsets = TOUCH[type];
    if (!offsets?.[i]) return false;
    upper.worldToLocal(out.copy(ball));
    out.x += offsets[i][0];
    out.y += offsets[i][1];
    out.z += offsets[i][2];
    out.sub(SHOULDER).clampLength(0, MAX_ARM).add(SHOULDER);
    return true;
  }

  function chooseName(player, { serve, ball }) {
    const { action, state } = player;
    if (player.dive) return player.dive.time < DIVE.slideTime + DIVE.recoverTime * 0.55 ? 'dive' : 'getUp';
    if (action) {
      if (action.done) return AFTER[action.type];
      return action.type === 'spike' ? 'windup' : action.type;
    }
    if (serve) return { toss: 'windup', tossUp: 'tossUp' }[serve] ?? 'hold';
    if (state === 'airborne') {
      // Bóng cao ngay trước mặt thì tự kéo tay lấy đà
      const near = ball && ball.y > 1.7 && Math.hypot(ball.x - group.position.x, ball.z - group.position.z) < 2.2;
      if (near && player.vy > -2.5) return 'windup';
      return player.vy > 0 ? 'takeoff' : 'fall';
    }
    if (landing > 0.35) return 'land';
    const speed = velocity.length();
    if (mood && speed < 0.6) return mood.name;
    const running = velocity.y > 2.5 && ball && ball.y > 2.4;
    if (running && Math.hypot(ball.x - group.position.x, ball.z - group.position.z) < 3.5) return 'approach';
    if (state === 'sprint') return 'sprint';
    return speed > 0.3 ? 'move' : 'idle';
  }

  // Đo chuyển động từ vị trí đang vẽ, để bước chân khớp đúng quãng đường
  function measure(dt) {
    const facing = group.rotation.y;
    const dx = group.position.x - last.x;
    const dz = group.position.z - last.z;
    const jumped = !started || Math.hypot(dx, dz) > 1; // xếp lại đội hình
    last.copy(group.position);
    const turned = Math.atan2(Math.sin(facing - lastFacing), Math.cos(facing - lastFacing));
    lastFacing = facing;
    started = true;
    if (jumped) {
      velocity.set(0, 0);
      accel.set(0, 0);
      turn = 0;
      return 0;
    }
    const x = (dx * Math.cos(facing) - dz * Math.sin(facing)) / dt;
    const z = (dx * Math.sin(facing) + dz * Math.cos(facing)) / dt;
    const k = smooth(12, dt);
    accel.x += ((x - velocity.x) / dt - accel.x) * smooth(8, dt);
    accel.y += ((z - velocity.y) / dt - accel.y) * smooth(8, dt);
    velocity.x += (x - velocity.x) * k;
    velocity.y += (z - velocity.y) * k;
    turn += (turned / dt - turn) * k;
    return Math.hypot(dx, dz);
  }

  // Đặt đích cho hai bàn chân khi đứng trên sàn; trả về độ nhún của hông
  function gait(moved, dt, sprinting) {
    const speed = velocity.length();
    const dirX = speed > 0.05 ? velocity.x / speed : 0;
    const dirZ = speed > 0.05 ? velocity.y / speed : 1;
    const side = Math.abs(dirX);
    const cycle = (1.1 + 0.22 * speed) * (1 - 0.45 * side); // đi ngang thì bước ngắn, nhanh
    const duty = sprinting ? 0.32 : speed < 2 ? 0.6 : 0.38; // phần vòng bước chân chạm sàn
    const turning = speed < 0.5 ? Math.min(1.5, Math.abs(turn)) * 0.18 * dt : 0; // xoay tại chỗ cũng nhấc chân
    phase = (phase + (moved + turning) / cycle) % 1;

    const weight = clamp(speed / 0.8 + (turning > 0.002 ? 0.4 : 0), 0, 1);
    const span = cycle * duty;
    legs.forEach((leg, i) => {
      const t = (phase + i * 0.5) % 1;
      let along;
      let lift = 0;
      if (t < duty) {
        along = span / 2 - t * cycle; // trụ: lùi đúng bằng quãng thân tiến
      } else {
        const u = (t - duty) / (1 - duty);
        along = -span / 2 + span * u * u * (3 - 2 * u);
        lift = Math.sin(Math.PI * u) * (0.1 + 0.03 * speed);
      }
      leg.target.set(
        leg.side * stance + dirX * along * weight,
        ANKLE + lift * weight,
        dirZ * along * weight,
      );
    });
    // Đứng thủ: chân trước chân sau một chút
    if (weight < 0.2) legs[0].target.z -= 0.07, legs[1].target.z += 0.07;
    return weight * Math.abs(Math.sin(phase * Math.PI * 2)) * 0.035;
  }

  // serve: 'hold' khi chờ phát, 'toss' khi đang tung bóng; ball: vị trí bóng đang bay hoặc null
  function animate(player, dt, { serve = null, ball = null } = {}) {
    if (dt <= 0) return;
    time += dt;
    const moved = measure(dt);
    if (mood && (mood.time -= dt) <= 0) mood = null;

    if (player.y > 0) airTime += dt;
    else {
      if (airTime > 0.15) landing = 1;
      airTime = 0;
    }
    landing = Math.max(0, landing - dt / 0.28);

    const name = chooseName(player, { serve, ball });
    const target = POSES[name];
    const k = smooth(18, dt);

    // Quán tính: ngả theo hướng tăng tốc, nghiêng khi đổi hướng ngang
    const grounded = player.y <= 0 && !player.dive;
    const inertiaLean = grounded ? clamp(accel.y * 0.008 + velocity.y * 0.015, -0.18, 0.22) : 0;
    const inertiaRoll = grounded ? clamp(-accel.x * 0.008 - velocity.x * 0.025, -0.2, 0.2) : 0;
    lean += (target.lean + inertiaLean - lean) * k;
    roll += (inertiaRoll - roll) * smooth(10, dt);
    const charging = Math.min(1, player.charge / PLAYER.jumpChargeTime); // giữ Space thì khuỵu dần
    crouch += (target.crouch + landing * 0.14 + charging * 0.18 - crouch) * k;
    stance += (target.stance - stance) * k;
    upper.rotation.set(lean, 0, roll);
    head.rotation.y = clamp(turn * 0.05, -0.35, 0.35);

    const down = name === 'dive';
    body.rotation.x += ((down ? 1.4 : 0) - body.rotation.x) * smooth(14, dt);

    // Chân
    let bob = 0;
    if (player.dive) {
      legs.forEach((leg) => leg.target.set(leg.side * 0.15, name === 'dive' ? 0.1 : ANKLE, name === 'dive' ? -0.05 : leg.side * 0.2));
    } else if (player.y > 0) {
      // Trên không: co gối khi đang lên, duỗi chân đón đất khi rơi
      const tuck = clamp((player.vy + 3) / 6, 0, 1);
      const back = name === 'windup' || name === 'spikeAfter' ? 0.34 : 0.12;
      legs.forEach((leg) => {
        point.set(leg.side * 0.13, ANKLE + tuck * (leg.side < 0 ? 0.22 : 0.15), -tuck * back);
        leg.target.lerp(point, smooth(16, dt));
      });
    } else {
      bob = gait(moved, dt, player.sprinting);
    }
    const breathe = name === 'idle' ? Math.sin(time * 3) * 0.008 : 0;
    const hop = name === 'cheer' ? Math.abs(Math.sin(time * 7)) * 0.16 : 0;
    body.position.y = (body.rotation.x / 1.4) * 0.2 + hop;
    pelvis.position.y = HIP - crouch + bob + breathe;
    legs.forEach(solveLeg);

    // Tay
    target.hands.forEach(([x, y, z], i) => goal[i].set(x, y - HIP, z));
    if (name === 'move' || name === 'sprint') {
      const swing = Math.sin(phase * Math.PI * 2) * (name === 'sprint' ? 0.32 : 0.22);
      goal.forEach((hand, i) => {
        const s = i === 0 ? -swing : swing;
        hand.z += s;
        hand.y += Math.abs(s) * 0.4;
      });
    } else if (name === 'wave') {
      goal[0].x += Math.sin(time * 14) * 0.16;
    }

    group.updateMatrixWorld(true);
    if (touch && (touch.time += dt) <= CONTACT_HOLD) {
      // Đúng lúc chạm: đặt tay vào bóng ngay, không làm mượt
      hands.forEach((hand, i) => {
        if (!handAt(i, touch.type, touch.at, hand.position)) hand.position.lerp(goal[i], k);
      });
      return;
    }
    const { action } = player;
    if (action && !action.done && ball) {
      // Bóng càng gần, tay càng đưa về phía bóng, nên tới lúc chạm không bị giật
      const distance = upper.worldToLocal(point.copy(ball)).distanceTo(SHOULDER);
      const weight = clamp((2 - distance) / 1.1, 0, 1) ** 2;
      goal.forEach((hand, i) => {
        if (handAt(i, action.type, ball, bend)) hand.lerp(bend, weight);
      });
    }
    // Hai tay có độ trễ khác nhau chút để bớt cứng
    hands.forEach((hand, i) => hand.position.lerp(goal[i], smooth(i === 0 ? 24 : 20, dt)));
  }

  return {
    group,
    animate,
    setColor: (color) => shirt.color.setHex(color),
    // Gọi đúng bước logic bóng được đánh; at = chỗ bóng lúc đó
    contact(type, at) {
      touch = { type, time: 0, at: new THREE.Vector3(at.x, at.y, at.z) };
    },
    // name: 'cheer' | 'sad' | 'wave' | null
    emote(name, seconds = 1.6) {
      mood = name ? { name, time: seconds } : null;
    },
  };
}
