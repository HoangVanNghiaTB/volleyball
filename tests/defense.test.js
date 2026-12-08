import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, FIXED_STEP, DIVE } from '../src/config.js';
import { createPlayer, updatePlayer } from '../src/player/player.js';
import { updateContact, blockReach } from '../src/player/contact.js';
import { createBall, launchBall, stepBall } from '../src/physics/ball.js';
import { createMatch, startRally, onTouch, onBallEvent } from '../src/rules/match.js';

const idle = { moveX: 0, moveZ: 0, sprint: false, jump: false, action: null, aimX: 0, aimZ: -3 };

// Người chắn đã ở đỉnh nhảy, bóng đập từ sân bên kia bay tới
function block(offsetX, depth = 0.5, { height = 3, aimX = 0, aimZ = -3 } = {}) {
  const player = createPlayer({ x: 0, z: depth });
  player.y = 0.85;
  const ball = createBall();
  launchBall(ball, { x: offsetX, y: height, z: -0.8 }, { x: 0, y: -1, z: 12 });
  let result = null;
  let command = { ...idle, aimX, aimZ, action: 'special' };
  for (let i = 0; i < 20 && !result; i++) {
    player.y = 0.85;
    result = updateContact(player, ball, command, FIXED_STEP, () => 0.5);
    command = { ...command, action: null }; // chuột vẫn ngắm chỗ cũ
    if (!result) stepBall(ball, FIXED_STEP);
  }
  const events = [];
  while (!ball.grounded) events.push(...stepBall(ball, FIXED_STEP));
  return { result, ball, events };
}

test('chắn giữa tay: bóng dội xuống sân đối phương', () => {
  const { result, ball } = block(0);
  assert.equal(result.type, 'block');
  assert.equal(result.quality, 1);
  assert.ok(ball.z < 0);
});

test('chắn lệch tay: bóng vẫn sang sân đối phương, chỉ yếu hơn', () => {
  const { result, ball } = block(0.45);
  assert.ok(result.hit && result.quality < 0.75);
  assert.ok(ball.z < 0);
});

test('bóng sượt đầu ngón tay thì bật ra sau lưng người chắn', () => {
  const { result, ball } = block(0, 0.5, { height: 3.75 });
  assert.equal(result.style, 'fingertip');
  assert.ok(ball.z > 0);
});

test('bóng chắn đi về phía con trỏ chuột', () => {
  const left = block(0, 0.5, { aimX: -2, aimZ: -3 }).ball;
  const right = block(0, 0.5, { aimX: 2, aimZ: -3 }).ball;
  assert.ok(left.vx <= 0 && right.vx >= 0);
  const floor = (aimX, aimZ) => {
    const { events } = block(0, 0.5, { aimX, aimZ });
    return events.find((e) => e.type === 'floor');
  };
  for (const [x, z] of [[-1.8, -2.5], [1.8, -2.5], [0, -5]]) {
    const hit = floor(x, z);
    assert.ok(Math.hypot(hit.x - x, hit.z - z) < 0.6, JSON.stringify({ x, z, hit }));
  }
  // Ngắm về sân mình vẫn không tự dội về phía mình
  assert.ok(floor(0, 4).z < 0);
});

test('lệch hẳn sang bên hoặc đứng xa lưới thì không chắn được', () => {
  assert.equal(block(1.2).result, null);
  assert.equal(block(0, 2).result, null);
});

test('không chắn bóng đang bay đi khỏi sân mình', () => {
  const player = createPlayer({ x: 0, z: 0.5 });
  player.y = 0.85;
  assert.equal(blockReach(player, { x: 0, y: 3, z: 0.1, vz: -10 }), null);
});

test('chắn không tính vào 3 chạm và người chắn được chạm tiếp', () => {
  const match = createMatch();
  startRally(match, 0);
  onTouch(match, 0, 1);
  onBallEvent(match, { type: 'cross', legal: true });
  assert.equal(onTouch(match, 2, -1, { block: true }), null);
  assert.equal(onTouch(match, 2, -1), null);
  assert.equal(onTouch(match, 3, -1), null);
  assert.equal(onTouch(match, 2, -1), null);
  assert.equal(match.rally.touches, 3);
});

test('chắn quả phát là lỗi', () => {
  const match = createMatch();
  startRally(match, 0);
  onTouch(match, 0, 1);
  assert.equal(onTouch(match, 2, -1, { block: true }).winner, 1);
});

// Bóng rơi cách người chơi 2,4 m trong khoảng nửa giây
function save(action) {
  const player = createPlayer({ x: -2, z: 3 });
  const ball = createBall();
  launchBall(ball, { x: 0.4, y: 2, z: 3 }, { x: 0, y: 0, z: 0 });
  let result = null;
  for (let i = 0; i < 90 && !ball.grounded; i++) {
    // Đứng yên, chỉ giữ phím hướng đúng lúc bấm
    const command = { ...idle, moveX: i === 8 ? 1 : 0, action: i === 8 ? action : null, aimX: 0, aimZ: 1.5 };
    updatePlayer(player, command, FIXED_STEP);
    result = updateContact(player, ball, command, FIXED_STEP, () => 0.5) ?? result;
    stepBall(ball, FIXED_STEP);
  }
  return { player, ball, result };
}

test('lao người cứu được quả mà đỡ thường không tới', () => {
  assert.notEqual(save('hit').result?.hit, true);
  const dive = save('special');
  assert.equal(dive.result.type, 'dive');
  assert.equal(dive.result.hit, true);
});

test('lao xong phải nằm một lúc mới điều khiển lại được', () => {
  const player = createPlayer({ x: 0, z: 3 });
  const ball = createBall();
  const press = { ...idle, action: 'special', moveX: 1 };
  updatePlayer(player, press, FIXED_STEP);
  updateContact(player, ball, press, FIXED_STEP);
  const steps = (seconds, command) => {
    for (let i = 0; i < Math.round(seconds / FIXED_STEP); i++) {
      updatePlayer(player, command, FIXED_STEP);
      updateContact(player, ball, command, FIXED_STEP);
    }
  };
  steps(DIVE.slideTime + 0.05, idle);
  const lying = player.x;
  steps(DIVE.recoverTime - 0.15, { ...idle, moveX: -1, jump: true });
  assert.equal(player.x, lying);
  assert.equal(player.y, 0);
  assert.equal(player.state, 'dive');
  steps(0.5, { ...idle, moveX: -1 });
  assert.ok(player.x < lying);
  assert.ok(player.x <= COURT.width / 2 + COURT.freeZone);
});
