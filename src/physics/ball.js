// Vật lý bóng. Không phụ thuộc Three.js.
//
// stepBall trả về danh sách sự kiện trong bước đó, để luật chơi dùng:
//   { type: 'floor', x, z, inBounds }   lần chạm sân đầu tiên
//   { type: 'net' }                     chạm lưới
//   { type: 'antenna' }                 chạm ăng-ten (lỗi)
//   { type: 'cross', legal }            tâm bóng qua mặt phẳng lưới

import { COURT, NET, BALL, SERVE, FIXED_STEP } from '../config.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createBall() {
  return {
    x: 0, y: BALL.radius, z: 0,
    vx: 0, vy: 0, vz: 0,
    active: false, // false: chưa đưa vào cuộc hoặc đã nằm yên
    grounded: false, // đã chạm sân lần nào chưa
    touchingNet: false,
    touchingAntenna: false,
    spin: null, // { ax, ay, float } của quả phát xoáy; không sửa tại chỗ
    age: 0,
  };
}

export function launchBall(ball, position, velocity) {
  Object.assign(ball, createBall(), position, {
    vx: velocity.x,
    vy: velocity.y,
    vz: velocity.z,
    active: true,
  });
}

// Vận tốc để bóng đi từ from tới mặt sân tại target, đỉnh quỹ đạo ở độ cao apex
export function velocityToReach(from, target, apex) {
  const top = Math.max(apex, from.y + 0.05);
  const vy = Math.sqrt(2 * BALL.gravity * (top - from.y));
  const time = vy / BALL.gravity + Math.sqrt((2 * (top - BALL.radius)) / BALL.gravity);
  return { x: (target.x - from.x) / time, y: vy, z: (target.z - from.z) / time };
}

// Phóng bóng có xoáy { ax, ay, float }: bù trước để cong giữa đường mà vẫn rơi gần chỗ ngắm
export function launchSpun(ball, from, velocity, { ax = 0, ay = 0, float = 0 } = {}) {
  const g = BALL.gravity;
  const time = (velocity.y + Math.sqrt(velocity.y ** 2 + 2 * g * Math.max(0, from.y - BALL.radius))) / g;
  launchBall(ball, from, {
    x: velocity.x - (ax * time) / 2,
    y: velocity.y - (ay * time) / 2,
    z: velocity.z,
  });
  if (ax || ay || float) ball.spin = { ax, ay, float };
}

// Độ cao của bóng khi đi qua mặt phẳng lưới (chưa kể va chạm)
export function heightAtNet(from, velocity) {
  const time = -from.z / velocity.z;
  return from.y + velocity.y * time - 0.5 * BALL.gravity * time * time;
}

// Đẩy bóng ra khỏi điểm (qx, qy, qz) của vật cản và bật lại
function bounceOff(ball, qx, qy, qz, minDistance, restitution, friction) {
  let nx = ball.x - qx;
  let ny = ball.y - qy;
  let nz = ball.z - qz;
  let distance = Math.hypot(nx, ny, nz);
  if (distance >= minDistance) return false;
  if (distance < 1e-9) {
    // Tâm trùng vật cản: bật ngược hướng đang bay
    nx = 0;
    ny = 0;
    nz = ball.vz > 0 ? -1 : 1;
    distance = 1;
  } else {
    nx /= distance;
    ny /= distance;
    nz /= distance;
  }
  ball.x = qx + nx * minDistance;
  ball.y = qy + ny * minDistance;
  ball.z = qz + nz * minDistance;

  const into = ball.vx * nx + ball.vy * ny + ball.vz * nz;
  if (into < 0) {
    // Tách thành phần vuông góc (nảy) và thành phần trượt (hãm)
    ball.vx = (ball.vx - into * nx) * friction - into * nx * restitution;
    ball.vy = (ball.vy - into * ny) * friction - into * ny * restitution;
    ball.vz = (ball.vz - into * nz) * friction - into * nz * restitution;
  }
  return true;
}

function collideNet(ball, events) {
  const postX = COURT.width / 2 + NET.postOffset;
  const bottom = COURT.netHeight - NET.depth;

  const touchingNet = bounceOff(
    ball,
    clamp(ball.x, -postX, postX), clamp(ball.y, bottom, COURT.netHeight), 0,
    BALL.radius, BALL.netRestitution, BALL.netFriction,
  );
  if (touchingNet && !ball.touchingNet) events.push({ type: 'net' });
  if (touchingNet) ball.spin = null;
  ball.touchingNet = touchingNet;

  let touchingAntenna = false;
  for (const side of [-1, 1]) {
    // Cột
    bounceOff(
      ball,
      side * postX, clamp(ball.y, 0, COURT.netHeight + 0.1), 0,
      BALL.radius + 0.05, BALL.floorRestitution, 1,
    );

    // Ăng-ten: đoạn dưới mép lưới trùng với lưới, đoạn nhô lên thì cản bóng
    const ax = side * (COURT.width / 2);
    const ay = clamp(ball.y, bottom, COURT.netHeight + NET.antennaAbove);
    const reach = BALL.radius + 0.015;
    if (Math.hypot(ball.x - ax, ball.y - ay, ball.z) < reach) {
      touchingAntenna = true;
      if (ay > COURT.netHeight) bounceOff(ball, ax, ay, 0, reach, BALL.netRestitution, 1);
    }
  }
  if (touchingAntenna && !ball.touchingAntenna) events.push({ type: 'antenna' });
  ball.touchingAntenna = touchingAntenna;
}

function collideFloor(ball, events) {
  if (ball.y > BALL.radius || ball.vy > 0) return;
  ball.y = BALL.radius;
  ball.spin = null;

  if (!ball.grounded) {
    ball.grounded = true;
    // Chạm vạch tính là trong sân
    const inBounds =
      Math.abs(ball.x) <= COURT.width / 2 + BALL.lineTolerance &&
      Math.abs(ball.z) <= COURT.length / 2 + BALL.lineTolerance;
    events.push({ type: 'floor', x: ball.x, z: ball.z, inBounds });
  }

  if (-ball.vy > BALL.restSpeed) {
    ball.vy = -ball.vy * BALL.floorRestitution;
    ball.vx *= BALL.floorFriction;
    ball.vz *= BALL.floorFriction;
  } else {
    ball.vy = 0;
  }
}

// Sau khi đã chạm sân, giữ bóng trong khu vực để không lăn ra khoảng không
function collideEdges(ball) {
  if (!ball.grounded) return;
  for (const [axis, velocity, limit] of [
    ['x', 'vx', COURT.width / 2 + COURT.freeZone - BALL.radius],
    ['z', 'vz', COURT.length / 2 + COURT.freeZone - BALL.radius],
  ]) {
    if (Math.abs(ball[axis]) <= limit) continue;
    ball[axis] = Math.sign(ball[axis]) * limit;
    ball[velocity] *= -BALL.netRestitution;
  }
}

function roll(ball, dt) {
  const speed = Math.hypot(ball.vx, ball.vz);
  const next = Math.max(0, speed - BALL.rollDeceleration * dt);
  const scale = speed > 0 ? next / speed : 0;
  ball.vx *= scale;
  ball.vz *= scale;
  if (next === 0 && ball.y <= BALL.radius && ball.vy === 0) ball.active = false;
}

export function stepBall(ball, dt) {
  const events = [];
  if (!ball.active) return events;

  // Chia nhỏ để bóng nhanh không xuyên qua lưới
  const speed = Math.hypot(ball.vx, ball.vy, ball.vz) + BALL.gravity * dt;
  const steps = Math.max(1, Math.ceil((speed * dt) / (BALL.radius * 0.4)));
  const h = dt / steps;

  for (let i = 0; i < steps && ball.active; i++) {
    const side = Math.sign(ball.z);
    const onFloor = ball.y <= BALL.radius && ball.vy === 0;

    ball.x += ball.vx * h;
    ball.z += ball.vz * h;
    if (onFloor) {
      roll(ball, h);
    } else {
      ball.y += ball.vy * h - 0.5 * BALL.gravity * h * h;
      ball.vy -= BALL.gravity * h;
      if (ball.spin) {
        // Bóng lắc rõ dần về cuối đường bay
        // cos để bóng lắc quanh đường bay chứ không trôi hẳn về một bên
        const wobble = ball.spin.float * Math.min(1, ball.age / 0.8) * Math.cos(ball.age * SERVE.floatRate);
        ball.vx += (ball.spin.ax + wobble) * h;
        ball.vy += ball.spin.ay * h;
        ball.age += h;
      }
    }

    collideNet(ball, events);
    collideFloor(ball, events);
    collideEdges(ball);

    if (side !== 0 && Math.sign(ball.z) === -side) {
      const bottom = COURT.netHeight - NET.depth;
      const legal = Math.abs(ball.x) < COURT.width / 2 && ball.y > bottom;
      events.push({ type: 'cross', legal });
    }
  }
  return events;
}

// Chạy thử trên bản sao để biết điểm chạm sân đầu tiên
export function predictLanding(ball, maxSeconds = 8) {
  if (!ball.active || ball.grounded) return null;
  const copy = { ...ball };
  for (let time = FIXED_STEP; time <= maxSeconds; time += FIXED_STEP) {
    const floor = stepBall(copy, FIXED_STEP).find((event) => event.type === 'floor');
    if (floor) return { x: floor.x, z: floor.z, inBounds: floor.inBounds, time };
  }
  return null;
}
