import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANG, BALL, FIXED_STEP } from '../src/config.js';
import { createGame, stepGame } from '../src/rules/game.js';
import { launchBall } from '../src/physics/ball.js';
import { IDLE } from '../src/net/idle.js';

// Người số 0 đang ở trên không, bóng bay ngang ngay trước mặt
function setUp(hang) {
  const game = createGame({ practice: true });
  const [player] = game.players;
  Object.assign(player, { y: 0.6, vy: 0 });
  launchBall(game.ball, { x: player.x, y: 2.6, z: player.z - 0.5 }, { x: 0, y: 0, z: 0 });
  const commands = game.players.map((_, id) => ({ ...IDLE, hang: id === 0 && hang }));
  return { game, player, commands };
}

const fall = (hang, ticks) => {
  const { game, player, commands } = setUp(hang);
  for (let i = 0; i < ticks; i++) stepGame(game, commands, FIXED_STEP);
  return { ball: game.ball.y, player: player.y };
};

test('người thật nhảy gần bóng: cả người và bóng đều rơi chậm lại', () => {
  const slow = fall(true, 10);
  const normal = fall(false, 10);
  assert.ok(slow.ball > normal.ball + 0.05);
  assert.ok(slow.player > normal.player + 0.05);
});

test('độ dừng có hạn, hết thì thời gian chạy lại bình thường', () => {
  const { game, player, commands } = setUp(true);
  let slowed = 0;
  for (let i = 0; i < 120; i++) {
    const before = game.ball.vy;
    stepGame(game, commands, FIXED_STEP);
    const gained = before - game.ball.vy; // phần tốc độ rơi tăng thêm trong bước này
    if (!game.ball.grounded && gained > 0 && gained < BALL.gravity * FIXED_STEP * 0.9) slowed += 1;
  }
  assert.ok(slowed > 10);
  assert.ok(slowed <= Math.ceil(HANG.maxTime / (FIXED_STEP * HANG.scale)) + 1);
  assert.equal(player.hang, 0); // đã tiếp đất, lần nhảy sau có lại
});

test('bóng ở xa thì không chậm', () => {
  const { game, commands } = setUp(true);
  game.ball.x += HANG.radius + 1;
  const before = game.ball.vy;
  stepGame(game, commands, FIXED_STEP);
  assert.ok(Math.abs(before - game.ball.vy - BALL.gravity * FIXED_STEP) < 1e-6);
});
