import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, NET, BALL, FIXED_STEP } from '../src/config.js';
import { createBall, launchBall, stepBall, predictLanding, velocityToReach } from '../src/physics/ball.js';
import { feed } from '../src/physics/feeds.js';

function fly(position, velocity, seconds = 6) {
  const ball = createBall();
  launchBall(ball, position, velocity);
  const events = [];
  const path = [];
  for (let i = 0; i < Math.round(seconds / FIXED_STEP) && ball.active; i++) {
    events.push(...stepBall(ball, FIXED_STEP));
    path.push({ x: ball.x, y: ball.y, z: ball.z });
  }
  return { ball, events, path };
}
const first = (events, type) => events.find((event) => event.type === type);

// Số giả ngẫu nhiên có hạt giống để test lặp lại được
function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

test('bóng tới đúng điểm đã tính', () => {
  const from = { x: 1, y: 2, z: 5 };
  const target = { x: -2, z: -4 };
  const { events } = fly(from, velocityToReach(from, target, 4));
  const floor = first(events, 'floor');
  assert.ok(Math.hypot(floor.x - target.x, floor.z - target.z) < 0.08);
  assert.equal(floor.inBounds, true);
  assert.equal(first(events, 'cross').legal, true);
});

test('dấu điểm rơi trùng chỗ bóng rơi thật, kể cả khi chạm lưới', () => {
  const random = seeded(7);
  for (let i = 0; i < 300; i++) {
    const ball = createBall();
    if (i % 2 === 0) feed(ball, 1, random);
    else launchBall(ball, { x: random() * 4 - 2, y: 1.5 + random(), z: 4 },
      { x: random() * 4 - 2, y: random() * 5, z: -5 - random() * 12 });
    const predicted = predictLanding(ball);
    let floor;
    while (!floor && ball.active) floor = first(stepBall(ball, FIXED_STEP), 'floor');
    assert.ok(Math.hypot(floor.x - predicted.x, floor.z - predicted.z) < 1e-9);
  }
});

test('bóng bay rất nhanh vẫn không xuyên lưới', () => {
  const middle = COURT.netHeight - NET.depth / 2;
  for (const speed of [10, 25, 40, 60]) {
    for (let offset = 0; offset < 1; offset += 0.13) {
      const { events, path } = fly({ x: 0, y: middle, z: 2 + offset }, { x: 0, y: 1, z: -speed }, 0.6);
      assert.ok(first(events, 'net'), `không chạm lưới ở ${speed} m/s`);
      assert.ok(path.every((p) => p.z > 0), `xuyên lưới ở ${speed} m/s`);
    }
  }
});

test('sượt mép trên lưới thì vẫn qua được sân bên kia', () => {
  const y = COURT.netHeight + BALL.radius * 0.9;
  const { events } = fly({ x: 0, y, z: 0.5 }, { x: 0, y: 0, z: -8 });
  assert.ok(first(events, 'net'));
  assert.ok(first(events, 'cross'));
});

test('phân biệt trong và ngoài sân, chạm vạch là trong', () => {
  const drop = (x, z) => first(fly({ x, y: 2, z }, { x: 0, y: 0, z: 0 }).events, 'floor').inBounds;
  assert.equal(drop(COURT.width / 2, 3), true);
  assert.equal(drop(1, COURT.length / 2), true);
  assert.equal(drop(COURT.width / 2 + 0.2, 3), false);
  assert.equal(drop(1, -COURT.length / 2 - 0.2), false);
});

test('chạm ăng-ten và qua lưới ngoài ăng-ten bị ghi nhận', () => {
  const y = COURT.netHeight + 0.4;
  const hit = fly({ x: COURT.width / 2, y, z: 1 }, { x: 0, y: 2, z: -8 });
  assert.ok(first(hit.events, 'antenna'));
  const outside = fly({ x: COURT.width / 2 + 0.25, y, z: 1 }, { x: 0, y: 3, z: -8 });
  assert.equal(first(outside.events, 'cross').legal, false);
});

test('bóng nảy thấp dần rồi nằm yên, chỉ báo chạm sân một lần', () => {
  const { ball, events } = fly({ x: 0, y: 3, z: 3 }, { x: 1, y: 0, z: 0 }, 20);
  assert.equal(ball.active, false);
  assert.equal(ball.y, BALL.radius);
  assert.equal(events.filter((event) => event.type === 'floor').length, 1);
});

test('bóng đánh mạnh không lăn ra ngoài khu vực', () => {
  const { ball, path } = fly({ x: 0, y: 2.4, z: 4 }, { x: 6, y: 4, z: -20 }, 30);
  assert.equal(ball.active, false);
  const last = path.at(-1);
  assert.ok(Math.abs(last.x) <= COURT.width / 2 + COURT.freeZone);
  assert.ok(Math.abs(last.z) <= COURT.length / 2 + COURT.freeZone);
});

test('bóng đối phương đưa sang luôn qua lưới, không chạm lưới', () => {
  const random = seeded(99);
  for (let i = 0; i < 1000; i++) {
    const ball = createBall();
    feed(ball, 1, random);
    const events = [];
    while (!ball.grounded) events.push(...stepBall(ball, FIXED_STEP));
    assert.equal(first(events, 'net'), undefined);
    assert.equal(first(events, 'floor').inBounds, true);
  }
});
