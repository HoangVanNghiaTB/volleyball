import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, FIXED_STEP, ACTIONS } from '../src/config.js';
import { createPlayer, updatePlayer } from '../src/player/player.js';
import { updateContact, reach } from '../src/player/contact.js';
import { createBall, launchBall, stepBall } from '../src/physics/ball.js';
import { feed, setUp } from '../src/physics/feeds.js';

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// Chạy một pha: policy(player, ball, step) trả về phần lệnh muốn thêm.
// Dừng khi bóng chạm sân. Trả về các sự kiện.
function rally(player, ball, aim, policy, random = seeded(1)) {
  const events = [];
  for (let i = 0; i < 600; i++) {
    const command = {
      moveX: 0, moveZ: 0, sprint: false, jump: false, action: null,
      aimX: aim.x, aimZ: aim.z, ...policy(player, ball, i),
    };
    updatePlayer(player, command, FIXED_STEP);
    const contact = updateContact(player, ball, command, FIXED_STEP, random);
    if (contact) events.push(contact);
    for (const event of stepBall(ball, FIXED_STEP)) {
      events.push(event);
      if (event.type === 'floor') return events;
    }
  }
  return events;
}

// Bấm một lần ngay khi bóng vào tầm
function pressInReach(action, type) {
  let pressed = false;
  return (player, ball) => {
    if (pressed || reach(player, ball, type) === null) return {};
    pressed = true;
    return { action };
  };
}

// Người đứng sẵn sau điểm bóng tới độ cao đỡ, quay mặt về điểm ngắm
function standUnder(ball, aim, height, forward) {
  const copy = { ...ball };
  while (!(copy.vy < 0 && copy.y <= height)) stepBall(copy, FIXED_STEP);
  const facing = Math.atan2(aim.x - copy.x, aim.z - copy.z);
  const player = createPlayer({ x: copy.x - Math.sin(facing) * forward, z: copy.z - Math.cos(facing) * forward });
  player.facing = facing;
  return player;
}

const find = (events, type) => events.find((event) => event.type === type);

test('đỡ đúng chỗ đúng lúc: chất lượng tốt, bóng về gần điểm ngắm', () => {
  const random = seeded(3);
  const aim = { x: 1, z: 1.5 };
  for (let i = 0; i < 40; i++) {
    const ball = createBall();
    feed(ball, 1, random);
    const player = standUnder(ball, aim, ACTIONS.receive.zone.height, ACTIONS.receive.zone.forward);
    const events = rally(player, ball, aim, pressInReach('hit', 'receive'), random);
    const contact = find(events, 'receive');
    assert.ok(contact?.hit, `lần ${i}: không chạm được bóng`);
    assert.ok(contact.quality > 0.7, `lần ${i}: chất lượng ${contact.quality}`);
    const floor = find(events, 'floor');
    assert.ok(Math.hypot(floor.x - aim.x, floor.z - aim.z) < 1, `lần ${i}: lệch xa`);
  }
});

test('chuyền: bóng lên cao rồi rơi gần điểm ngắm', () => {
  const ball = createBall();
  launchBall(ball, { x: 0, y: 4, z: 3 }, { x: 0, y: 0, z: 0 });
  const aim = { x: -2, z: 1 };
  const player = standUnder(ball, aim, ACTIONS.set.zone.height, ACTIONS.set.zone.forward);
  let highest = 0;
  const press = pressInReach('set', 'set');
  const events = rally(player, ball, aim, (p, b) => {
    highest = Math.max(highest, b.y);
    return press(p, b);
  });
  assert.ok(find(events, 'set')?.hit);
  assert.ok(highest > 3.5);
  const floor = find(events, 'floor');
  assert.ok(Math.hypot(floor.x - aim.x, floor.z - aim.z) < 0.6);
});

// Chạy tới, nhảy và đập quả chuyền sẵn
function attack(action, type, random) {
  const ball = createBall();
  setUp(ball, createPlayer({ x: 0, z: 2.5 }), random);
  const aim = { x: random() * 4 - 2, z: -2 - random() * 3 };
  // Điểm bóng đi xuống ở độ cao đánh khi đang trên đỉnh nhảy
  const player = standUnder(ball, aim, 3.1, 0.35);
  const copy = { ...ball };
  let steps = 0;
  while (!(copy.vy < 0 && copy.y <= 3.1)) {
    stepBall(copy, FIXED_STEP);
    steps++;
  }
  const jumpAt = steps - Math.round(0.39 / FIXED_STEP);
  const press = pressInReach(action, type);
  return rally(player, ball, aim, (p, b, i) => {
    if (i === jumpAt) return { jump: true };
    return i > jumpAt ? press(p, b) : {};
  }, random);
}

test('đập đều tay: qua lưới và vào sân đối phương', () => {
  const random = seeded(11);
  let good = 0;
  for (let i = 0; i < 100; i++) {
    const events = attack('hit', 'spike', random);
    assert.ok(find(events, 'spike')?.hit, `lần ${i}: đập hụt`);
    const floor = find(events, 'floor');
    if (floor.inBounds && floor.z < 0 && !find(events, 'net')) good++;
  }
  assert.ok(good >= 90, `chỉ ${good}/100 quả vào sân`);
});

test('đẩy nhẹ: qua lưới chậm hơn đập', () => {
  const events = attack('set', 'tip', seeded(5));
  assert.ok(find(events, 'tip')?.hit);
  assert.ok(find(events, 'cross')?.legal);
});

test('bấm quá sớm thì hụt và phải chờ mới vung lại được', () => {
  const ball = createBall();
  launchBall(ball, { x: 0, y: 5, z: 3 }, { x: 0, y: 2, z: 0 });
  const player = createPlayer({ x: 0, z: 3.4 });
  const events = rally(player, ball, { x: 0, z: -3 }, (p, b, i) => (i === 0 ? { action: 'hit' } : {}));
  assert.equal(find(events, 'receive').hit, false);
  assert.equal(find(events, 'floor').inBounds, true);
});

test('bấm sớm hơn thì chất lượng kém hơn và báo đúng lý do', () => {
  const qualityWhenPressedAt = (height) => {
    const ball = createBall();
    launchBall(ball, { x: 0, y: 3, z: 3 }, { x: 0, y: 0, z: 0 });
    const player = standUnder(ball, { x: 0, z: -3 }, ACTIONS.receive.zone.height, ACTIONS.receive.zone.forward);
    let pressed = false;
    const events = rally(player, ball, { x: 0, z: -3 }, (p, b) => {
      if (pressed || b.y > height) return {};
      pressed = true;
      return { action: 'hit' };
    });
    return find(events, 'receive');
  };
  const early = qualityWhenPressedAt(2.7);
  const good = qualityWhenPressedAt(1.5);
  assert.ok(good.quality > early.quality);
  assert.equal(early.reason, 'timing');
});

test('không chạm được bóng ở sân bên kia', () => {
  const player = createPlayer({ x: 0, z: 0.3 });
  const ball = { x: 0, y: 0.9, z: -0.4 };
  assert.equal(reach(player, ball, 'receive'), null);
  assert.ok(COURT.netHeight > ball.y);
});

test('đập từ nhiều chỗ vào nhiều điểm, kể cả bỏ nhỏ sát lưới, đều qua lưới', () => {
  for (const z of [0.8, 1.6, 3, 5.8]) {
    for (const depth of [1.2, 2, 3.5, 5.3]) {
      for (const x of [-2.4, 0, 2.4]) {
        const player = createPlayer({ x: 0, z: z + 0.35 });
        player.y = 0.8;
        const ball = createBall();
        launchBall(ball, { x: 0, y: 3.1, z }, { x: 0, y: 0, z: 0 });
        const command = { action: 'hit', aimX: x, aimZ: -depth };
        assert.ok(updateContact(player, ball, command, FIXED_STEP, () => 0)?.hit);
        const events = [];
        while (!ball.grounded) events.push(...stepBall(ball, FIXED_STEP));
        const label = `từ ${z} tới (${x}, -${depth})`;
        assert.equal(find(events, 'net'), undefined, `vướng lưới ${label}`);
        assert.ok(Math.hypot(ball.x - x, ball.z + depth) < 0.8, `lệch điểm ngắm ${label}`);
      }
    }
  }
});
