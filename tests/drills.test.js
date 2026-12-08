import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_STEP } from '../src/config.js';
import { createDrill, stepDrill, DRILLS } from '../src/training/drills.js';

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const idle = { moveX: 0, moveZ: 0, sprint: false, jump: false, action: null, aimX: 0, aimZ: -3 };

function run(drill, seconds, policy = () => ({})) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / FIXED_STEP); i++) {
    events.push(...stepDrill(drill, { ...idle, ...policy(drill) }));
  }
  return events;
}

test('mọi bài tập chạy được khi người chơi đứng yên và không bao giờ tự đạt', () => {
  for (const type of Object.keys(DRILLS)) {
    const drill = createDrill(type, seeded(3));
    run(drill, 20);
    assert.equal(drill.success, 0, type);
    if (type === 'serve') assert.equal(drill.tries, 0, 'bài phát bóng chờ người chơi');
    else if (type !== 'free') assert.ok(drill.tries >= 3, `${type}: chỉ ${drill.tries} lượt`);
  }
});

test('bài phát bóng: ngắm vào vùng thì đạt', () => {
  const drill = createDrill('serve', seeded(5));
  run(drill, 40, ({ game, zone }) =>
    zone && game.phase === 'serve' ? { action: 'hit', aimX: zone.x, aimZ: zone.z } : {});
  assert.ok(drill.success >= 5, `đạt ${drill.success}/${drill.tries}`);
});

test('bài chắn: nhảy khi bóng vừa rơi thì chắn được', () => {
  const drill = createDrill('block', seeded(9));
  let jumped = false;
  run(drill, 30, ({ game }) => {
    const { ball, players: [player] } = game;
    if (ball.vy > 0) jumped = false;
    if (!jumped && ball.z < 0 && ball.vy < 0 && ball.y < 4.15) {
      jumped = true;
      return { jump: true };
    }
    return player.y > 0.2 && !player.action ? { action: 'special' } : {};
  });
  assert.ok(drill.success >= drill.tries - 1 && drill.success >= 5, `đạt ${drill.success}/${drill.tries}`);
});

test('bài cứu bóng: lao đúng hướng thì chạm được', () => {
  const drill = createDrill('dive', seeded(4));
  let flight = 0;
  run(drill, 30, ({ game, judged }) => {
    const { ball, players: [player] } = game;
    flight = judged ? 0 : flight + FIXED_STEP;
    // Chạy về phía bóng một chút rồi lao
    const side = Math.sign(ball.vx);
    if (judged) return {};
    return { moveX: side, action: flight > 0.4 && flight < 0.42 && !player.dive ? 'special' : null };
  });
  assert.ok(drill.success >= 4, `đạt ${drill.success}/${drill.tries}`);
});
