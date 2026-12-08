import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, PLAYER, FIXED_STEP } from '../src/config.js';
import { createPlayer, updatePlayer } from '../src/player/player.js';

const idle = { moveX: 0, moveZ: 0, sprint: false, jump: false, aimX: 0, aimZ: -3 };

function run(player, command, seconds) {
  for (let i = 0; i < Math.round(seconds / FIXED_STEP); i++) {
    updatePlayer(player, { ...idle, ...command }, FIXED_STEP);
  }
}

test('chạy đạt tốc độ tối đa và dừng gọn', () => {
  const player = createPlayer({ x: -3, z: 3 });
  run(player, { moveX: 1 }, 0.5);
  assert.ok(Math.abs(player.vx - PLAYER.runSpeed) < 1e-9);
  const x = player.x;
  run(player, {}, 0.5);
  assert.equal(player.vx, 0);
  assert.ok(player.x - x < 0.3, 'không trượt quá 30 cm');
});

test('đi chéo không nhanh hơn đi thẳng', () => {
  const player = createPlayer();
  run(player, { moveX: 1, moveZ: 1 }, 0.4);
  assert.ok(Math.hypot(player.vx, player.vz) <= PLAYER.runSpeed + 1e-9);
});

test('không qua lưới, không ra khỏi khu vực (cả hai đội)', () => {
  for (const team of [1, -1]) {
    const player = createPlayer({ team });
    run(player, { moveZ: -team }, 5);
    assert.equal(player.z, team * PLAYER.radius);
    run(player, { moveZ: team, moveX: 1 }, 8);
    assert.equal(player.z, team * (COURT.length / 2 + COURT.freeZone - PLAYER.radius));
    assert.equal(player.x, COURT.width / 2 + COURT.freeZone - PLAYER.radius);
  }
});

test('nhảy cao đúng công thức, tiếp đất, không nhảy giữa không trung', () => {
  const player = createPlayer();
  updatePlayer(player, { ...idle, jump: true }, FIXED_STEP);
  let peak = 0;
  for (let i = 0; i < 120 && player.y > 0; i++) {
    updatePlayer(player, { ...idle, jump: true && player.vy < 0 }, FIXED_STEP);
    peak = Math.max(peak, player.y);
  }
  assert.ok(Math.abs(peak - PLAYER.jumpSpeed ** 2 / (2 * PLAYER.gravity)) < 0.01);
  assert.equal(player.y, 0);
  assert.equal(player.state, 'landing');
});

test('chạy nhanh hết sức thì chậm lại, nghỉ thì hồi', () => {
  const player = createPlayer({ x: -5, z: 3 });
  run(player, { moveX: 1, sprint: true }, 1);
  assert.ok(player.vx > PLAYER.runSpeed);
  run(player, { moveX: -1, sprint: true }, 1.1);
  assert.equal(player.sprinting, false);
  run(player, {}, PLAYER.sprintRecoverTime);
  assert.equal(player.stamina, 1);
});

test('hướng rồi nhảy thì bay theo hướng; nhảy rồi mới bấm hướng thì không lái được', () => {
  const command = (extra) => ({ moveX: 0, moveZ: 0, sprint: false, jump: false, aimX: 0, aimZ: -3, ...extra });
  const run = (before, after) => {
    const player = createPlayer({ x: 0, z: 3 });
    for (let i = 0; i < 20; i++) updatePlayer(player, command(before), FIXED_STEP);
    const start = player.x;
    updatePlayer(player, command({ ...before, jump: true }), FIXED_STEP);
    while (player.y > 0) updatePlayer(player, command(after), FIXED_STEP);
    return player.x - start;
  };
  assert.ok(run({ moveX: 1 }, {}) > 0.8);
  assert.equal(run({}, { moveX: 1 }), 0);
  assert.equal(run({ moveX: 1 }, { moveX: -1 }), run({ moveX: 1 }, {}));
});

test('bấm Space rồi mới bấm hướng thì vẫn nhảy tại chỗ; giữ hướng trước thì nhảy theo hướng', () => {
  const command = (extra) => ({ moveX: 0, moveZ: 0, sprint: false, jump: false, aimX: 0, aimZ: -3, ...extra });
  const run = (before, afterSpace) => {
    const player = createPlayer({ x: 0, z: 3 });
    for (let i = 0; i < 20; i++) updatePlayer(player, command(before), FIXED_STEP);
    const start = player.x;
    updatePlayer(player, command({ ...before, jumpHold: true }), FIXED_STEP); // bấm Space
    for (let i = 0; i < 15; i++) updatePlayer(player, command({ ...afterSpace, jumpHold: true }), FIXED_STEP);
    updatePlayer(player, command({ ...afterSpace, jumpHold: true, jump: true }), FIXED_STEP); // nhả
    while (player.y > 0) updatePlayer(player, command(afterSpace), FIXED_STEP);
    return player.x - start;
  };
  assert.equal(run({}, { moveX: 1 }), 0);
  assert.ok(run({ moveX: 1 }, {}) > 1);
});
