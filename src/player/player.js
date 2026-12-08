// Logic nhân vật. Không phụ thuộc Three.js để bot và máy chủ dùng lại được.
//
// Lệnh điều khiển (người chơi, bot hay mạng đều tạo ra dạng này):
//   { moveX, moveZ, sprint, jump, action, aimX, aimZ }
// Thêm cho người chơi (bot bỏ trống):
//   jumpHold  đang giữ Space (cả bước vừa nhả) để tích lực nhảy
//   strafe    đi chậm, giữ mặt về điểm ngắm
//   faceMove  chạy thì quay mặt theo hướng chạy
//   charge    0..1, lực giữ chuột khi phát bóng hoặc giữ E khi chuyền
//   jumpSet   bấm E trên không là chuyền (bỏ trống = đẩy nhẹ)
//   variants  phím hướng lúc chạm bóng đổi kiểu đánh; nhảy khi chạy nhanh bay xa hơn
// action do contact.js xử lý.
// moveX/moveZ là hướng đi trong tọa độ sân; jump chỉ đúng ở bước vừa bấm.

import { COURT, PLAYER, HIT, DIVE } from '../config.js';

// team = 1: phía z dương (đội người chơi); team = -1: phía z âm
export function createPlayer({ team = 1, x = 0, z = 3 * team } = {}) {
  return {
    team,
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: team === 1 ? Math.PI : 0, // góc quanh trục y, 0 = nhìn về z dương
    state: 'idle', // idle | move | sprint | airborne | landing
    landingTimer: 0,
    stamina: 1,
    charge: 0, // số giây đã giữ Space
    jumpMove: null, // hướng đi chốt lúc bấm Space
    dashing: false, // đang nhảy lấy đà
    hang: 0, // đã dùng bao nhiêu độ dừng trong cú nhảy này (xem rules/game.js)
    sprinting: false,
    action: null, // động tác đang làm, xem contact.js
    pending: null,
    cooldown: 0,
    dive: null, // { x, z, time } khi đang lao người, đặt bởi contact.js
  };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Đưa vận tốc (vx, vz) về phía vận tốc mong muốn, thay đổi tối đa maxDelta
function approach(player, targetX, targetZ, maxDelta) {
  const dx = targetX - player.vx;
  const dz = targetZ - player.vz;
  const distance = Math.hypot(dx, dz);
  const scale = distance <= maxDelta ? 1 : maxDelta / distance;
  player.vx += dx * scale;
  player.vz += dz * scale;
}

function updateStamina(player, wantsSprint, dt) {
  const canStart = player.stamina >= PLAYER.sprintMinToStart;
  player.sprinting = wantsSprint && player.stamina > 0 && (player.sprinting || canStart);
  const rate = player.sprinting ? -1 / PLAYER.sprintTime : 1 / PLAYER.sprintRecoverTime;
  player.stamina = clamp(player.stamina + rate * dt, 0, 1);
}

// Giữ nhân vật trong sân đội mình cộng khoảng trống xung quanh
function keepInBounds(player) {
  const maxX = COURT.width / 2 + COURT.freeZone - PLAYER.radius;
  const nearNet = PLAYER.radius;
  const farEnd = COURT.length / 2 + COURT.freeZone - PLAYER.radius;

  const x = clamp(player.x, -maxX, maxX);
  if (x !== player.x) player.vx = 0;
  player.x = x;

  const depth = player.z * player.team;
  const limited = clamp(depth, nearNet, farEnd);
  if (limited !== depth) player.vz = 0;
  player.z = limited * player.team;
}

function turnToward(player, angle, dt) {
  const difference = Math.atan2(Math.sin(angle - player.facing), Math.cos(angle - player.facing));
  player.facing += difference * Math.min(1, 15 * dt);
}

// Lao người: trượt theo hướng đã chọn rồi nằm một lúc, không điều khiển được
function updateDive(player, dt) {
  const { dive } = player;
  dive.time += dt;
  const sliding = dive.time < DIVE.slideTime;
  const full = dive.weak ? DIVE.speed * DIVE.weakScale : DIVE.speed;
  const speed = sliding ? full * (1 - 0.7 * (dive.time / DIVE.slideTime)) : 0;
  player.vx = dive.x * speed;
  player.vz = dive.z * speed;
  player.x += player.vx * dt;
  player.z += player.vz * dt;
  keepInBounds(player);
  player.state = 'dive';
  if (dive.time >= DIVE.slideTime + DIVE.recoverTime) player.dive = null;
}

// inPlace: đang phát bóng, giữ Space thì đứng lại và nhảy thẳng lên, phím hướng chỉ để chọn kỹ thuật
export function updatePlayer(player, command, dt, inPlace = false) {
  if (player.dive) {
    updateStamina(player, false, dt);
    updateDive(player, dt);
    return;
  }
  const grounded = player.y <= 0 && player.vy <= 0;
  // "Hướng rồi mới nhảy": hướng chốt lúc bắt đầu giữ Space, phím bấm sau đó không đổi đường đi
  if (grounded && command.jumpHold) {
    player.jumpMove ??= { moveX: command.moveX, moveZ: command.moveZ, sprint: command.sprint };
  }
  const planted = inPlace && grounded && (command.jumpHold || command.jump);
  const move = planted ? { moveX: 0, moveZ: 0, sprint: false } : (grounded && player.jumpMove) || command;
  const length = Math.hypot(move.moveX, move.moveZ);
  const dirX = length > 0 ? move.moveX / length : 0;
  const dirZ = length > 0 ? move.moveZ / length : 0;

  updateStamina(player, grounded && move.sprint && !command.strafe && length > 0, dt);

  if (grounded) {
    const canJump = player.landingTimer <= 0;
    if (command.jumpHold && canJump) player.charge = Math.min(PLAYER.jumpChargeTime, player.charge + dt);
    let speed = player.sprinting ? PLAYER.sprintSpeed : command.strafe ? PLAYER.strafeSpeed : PLAYER.runSpeed;
    if (player.charge > 0) speed *= PLAYER.chargeSpeedScale;
    if (player.landingTimer > 0) speed *= PLAYER.landingSpeedScale;
    if (player.action) speed *= HIT.actionSpeedScale;
    const rate = length > 0 ? PLAYER.acceleration : PLAYER.deceleration;
    approach(player, dirX * speed, dirZ * speed, rate * dt);

    if (command.jump && canJump) {
      // Không tích lực (bot) thì nhảy mức chuẩn
      const power = player.charge / PLAYER.jumpChargeTime;
      player.vy = player.charge > 0
        ? PLAYER.jumpMinSpeed + (PLAYER.jumpMaxSpeed - PLAYER.jumpMinSpeed) * power
        : PLAYER.jumpSpeed;
      player.dashing = Boolean(command.variants && player.sprinting);
      const carry = player.dashing ? PLAYER.dashCarry : PLAYER.jumpCarry;
      player.vx *= inPlace ? 0 : carry;
      player.vz *= inPlace ? 0 : carry;
    }
    if (command.jump || !command.jumpHold) {
      player.charge = 0;
      player.jumpMove = null;
    }
  }
  // Trên không giữ nguyên đà lúc bật: muốn nhảy về hướng nào thì giữ hướng trước rồi mới nhảy.
  // Phím hướng bấm sau đó chỉ dùng để chọn kiểu đánh (xem contact.js).

  player.landingTimer = Math.max(0, player.landingTimer - dt);

  if (!grounded || player.vy > 0) {
    // Cộng trọng lực theo trung điểm để độ cao nhảy không lệch theo bước thời gian
    player.y += player.vy * dt - 0.5 * PLAYER.gravity * dt * dt;
    player.vy -= PLAYER.gravity * dt;
    if (player.y <= 0) {
      player.y = 0;
      player.vy = 0;
      player.landingTimer = PLAYER.landingTime;
      player.dashing = false;
    }
  }

  player.x += player.vx * dt;
  player.z += player.vz * dt;
  keepInBounds(player);

  // Đang chạy thì nhìn theo hướng chạy; đứng, strafe, trên không, đánh bóng thì nhìn về điểm ngắm
  const moveSpeed = Math.hypot(player.vx, player.vz);
  const followRun = player.sprinting || (command.faceMove && !command.strafe && player.y <= 0);
  if (followRun && !player.action && moveSpeed > 0.5) {
    turnToward(player, Math.atan2(player.vx, player.vz), dt);
  } else {
    turnToward(player, Math.atan2(command.aimX - player.x, command.aimZ - player.z), dt);
  }

  if (player.y > 0) player.state = 'airborne';
  else if (player.landingTimer > 0) player.state = 'landing';
  else if (player.sprinting) player.state = 'sprint';
  else player.state = moveSpeed > 0.1 ? 'move' : 'idle';
}
