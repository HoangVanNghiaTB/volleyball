import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, FIXED_STEP, PLAYER, SERVE } from '../src/config.js';
import { createGame, stepGame, tossPlan, planServe } from '../src/rules/game.js';
import { createPlayer, updatePlayer } from '../src/player/player.js';

const idle = { moveX: 0, moveZ: 0, sprint: false, jump: false, action: null, aimX: 0, aimZ: -3.5 };

// Tung rồi đánh khi bóng rơi xuống ngang tầm; trả về chỗ bóng chạm sân
function serve({ jump = false, keys = {} } = {}) {
  const game = createGame();
  const step = (command) => stepGame(game, [{ ...idle, ...command }, idle, idle, idle], FIXED_STEP, () => 0);
  // Tung ngay trước mặt
  const start = game.players[0];
  step({ action: 'toss', charge: 0, aimX: start.x, aimZ: start.z - 0.6 });
  assert.equal(game.serve.style, 'manual');
  const server = game.players[0];
  let jumped = false;
  let swung = false;
  for (let i = 0; i < 600; i++) {
    const command = { ...keys };
    if (jump && !jumped && game.ball.vy < 0.5) {
      jumped = true;
      Object.assign(command, { jump: true, jumpHold: true });
    }
    if (!swung && game.ball.vy < 0 && game.ball.y - server.y < 2.5) {
      swung = true;
      Object.assign(command, { action: 'hit', charge: 0.7 });
    }
    // Chỉ giữ phím hướng quanh lúc chạm, để không đi lệch khỏi bóng
    if (!swung) Object.assign(command, { moveX: 0, moveZ: 0 });
    const floor = step(command).find((e) => e.type === 'ball' && e.event.type === 'floor');
    if (floor) return { ...floor.event, hit: game.serve.hit };
  }
  assert.fail('bóng không rơi');
}

for (const jump of [false, true]) {
  test(`tự tung rồi đánh (${jump ? 'nhảy phát' : 'đứng phát'}) sang sân đối phương`, () => {
    const result = serve({ jump });
    assert.ok(result.hit);
    assert.ok(result.z < 0 && result.inBounds, JSON.stringify(result));
  });
}

test('tung: bóng rơi đúng điểm ngắm, giữ lâu chỉ làm cao hơn', () => {
  const server = createPlayer({ x: 1.2, z: 6.8 });
  const landing = (aimX, aimZ, charge) => {
    const ball = createBall();
    const toss = tossPlan(server, { charge, aimX, aimZ });
    launchBall(ball, toss.from, toss.velocity);
    return predictLanding(ball);
  };
  // Trước, ngang, và cả phía sau người phát
  for (const [x, z] of [[1.2, 5.8], [0.3, 6.8], [1.8, 7.7], [1.2, 6.8]]) {
    for (const charge of [0, 1]) {
      const spot = landing(x, z, charge);
      assert.ok(Math.hypot(spot.x - x, spot.z - z) < 0.05, JSON.stringify({ x, z, spot }));
    }
  }
  // Ngắm quá xa thì rơi ở cuối tầm tung, đúng hướng
  const far = landing(1.2, -5, 0.5);
  assert.ok(Math.abs(6.8 - far.z - SERVE.tossRange) < 0.05);
  const [low, high] = [0, 1].map((charge) => tossPlan(server, { charge, aimX: 1.2, aimZ: 5 }));
  assert.ok(high.velocity.y > low.velocity.y);
});

test('đã nhảy lên để phát thì phím đi không làm lệch người', () => {
  const run = (keys) => {
    const game = createGame();
    const step = (command) => stepGame(game, [{ ...idle, ...command }, idle, idle, idle], FIXED_STEP, () => 0);
    step({ action: 'toss', charge: 1, aimX: 1.2, aimZ: 5 });
    step({ jump: true, jumpHold: true });
    for (let i = 0; i < 25; i++) step(keys);
    return game.players[0];
  };
  const still = run({});
  const pressed = run({ moveX: 1, moveZ: 1 });
  assert.ok(still.y > 0);
  assert.equal(pressed.x, still.x);
  assert.equal(pressed.z, still.z);
});

test('giữ Space càng lâu nhảy càng cao, bot không tích lực vẫn nhảy như cũ', () => {
  const peak = (holdSteps) => {
    const player = createPlayer({});
    for (let i = 1; i < holdSteps; i++) updatePlayer(player, { ...idle, jumpHold: true }, FIXED_STEP);
    updatePlayer(player, { ...idle, jump: true, jumpHold: holdSteps > 0 }, FIXED_STEP);
    let top = 0;
    while (player.y > 0) {
      top = Math.max(top, player.y);
      updatePlayer(player, idle, FIXED_STEP);
    }
    return top;
  };
  const bot = PLAYER.jumpSpeed ** 2 / (2 * PLAYER.gravity);
  assert.ok(peak(1) < peak(12) && peak(12) < peak(40));
  assert.ok(Math.abs(peak(0) - bot) < 0.02);
});

// ---------- chuyền tích lực, chuyền trên không, đập các kiểu, lao cứu
import { createBall, launchBall, predictLanding, stepBall } from '../src/physics/ball.js';
import { updateContact } from '../src/player/contact.js';

// Cho người chơi đánh một quả đang rơi ngay trước mặt
function touch(command, { y = 0, height = 2, z = 3 } = {}) {
  const player = createPlayer({ z });
  player.y = y;
  if (command.stamina !== undefined) player.stamina = command.stamina;
  const ball = createBall();
  launchBall(ball, { x: 0, y: height, z: z - 0.3 }, { x: 0, y: -1, z: 0 });
  const event = updateContact(player, ball, { ...idle, variants: true, ...command }, FIXED_STEP, () => 0);
  let apex = ball.y;
  const copy = { ...ball };
  for (let i = 0; i < 400 && copy.vy > 0; i++) {
    copy.y += copy.vy * FIXED_STEP;
    copy.vy -= 9.81 * FIXED_STEP;
    apex = Math.max(apex, copy.y);
  }
  return { event, ball, player, apex, speed: Math.hypot(ball.vx, ball.vz) };
}

test('chuyền tích lực: ngắm gần thì bổng hơn, ngắm xa thì thấp và nhanh', () => {
  const set = (charge, aimZ) => touch({ action: 'set', charge, aimZ });
  assert.ok(set(1, 1.5).apex > set(0, 1.5).apex + 1);
  assert.ok(set(1, -3).apex < set(0, -3).apex - 0.4);
  assert.ok(set(1, -3).speed > set(0, -3).speed);
});

test('E trên không: chuyền, còn khi giữ W thì đẩy sang bên kia', () => {
  const air = { y: 0.6, height: 2.7 };
  assert.equal(touch({ action: 'set', jumpSet: true }, air).event.type, 'set');
  assert.equal(touch({ action: 'set', jumpSet: false }, air).event.type, 'tip');
});

test('phím giữ lúc chạm đổi kiểu đập', () => {
  const air = { y: 0.8, height: 3.1, z: 1.5 };
  const hit = (keys) => touch({ action: 'hit', aimZ: -4.5, ...keys }, air);
  const normal = hit({});
  assert.equal(normal.event.style, null);
  assert.equal(hit({ moveZ: -1 }).event.style, 'power');
  assert.ok(hit({ moveZ: -1 }).speed > normal.speed);
  assert.equal(hit({ moveZ: 1 }).event.style, 'chip');
  assert.ok(hit({ moveZ: 1 }).speed < normal.speed);
  const curve = hit({ moveX: 1 });
  assert.equal(curve.event.style, 'curve');
  assert.ok(curve.ball.spin.ax > 0);
  const [a, b] = [predictLanding(normal.ball), predictLanding(curve.ball)];
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.8, JSON.stringify([a, b]));
});

test('lao cứu tốn thể lực, hết sức thì yếu đi', () => {
  const dive = (stamina) => touch({ action: 'special', stamina, moveZ: -1 }, { height: 0.6 }).player;
  assert.ok(dive(1).stamina < 1 && !dive(1).dive.weak);
  assert.ok(dive(0.1).dive.weak);
});

// Bay thử một quả phát; trả về đường đi
function flight(y, keys) {
  createGame(); // sân 2 đấu 2
  const server = createPlayer({ x: 1.2, z: 6.8 });
  server.y = y;
  const from = { x: 1.2, y: y > 0 ? 3.1 : 2.5, z: 6.4 };
  const plan = planServe(server, from, { ...idle, aimX: 0, aimZ: -3.5, ...keys }, 0.7);
  const ball = createBall();
  launchBall(ball, from, plan.velocity);
  ball.spin = plan.spin;
  const path = [];
  let netY = null;
  while (!ball.grounded && path.length < 600) {
    const before = ball.z;
    stepBall(ball, FIXED_STEP);
    if (before > 0 && ball.z <= 0) netY = ball.y;
    path.push({ x: ball.x, y: ball.y, z: ball.z });
  }
  return { path, netY, end: path.at(-1), time: path.length * FIXED_STEP, style: plan.style };
}

// Độ lệch ngang lớn nhất so với quả thường ở cùng quãng đã bay
const sideways = (a, b) => Math.max(...a.path.map((p) => {
  const near = b.path.reduce((best, q) => (Math.abs(q.z - p.z) < Math.abs(best.z - p.z) ? q : best));
  return Math.abs(p.x - near.x);
}));

test('đứng phát không có kỹ thuật, phím đang giữ không đổi đường bóng', () => {
  const normal = flight(0, {});
  for (const keys of [{ moveX: 1 }, { moveZ: -1 }, { moveZ: 1 }]) {
    const shot = flight(0, keys);
    assert.equal(shot.style, 'Phát thường');
    assert.deepEqual(shot.end, normal.end);
  }
  assert.ok(normal.netY > COURT.netHeight && normal.end.z < 0);
});

test('nhảy phát: mỗi kỹ thuật thấy rõ và vẫn qua lưới vào sân', () => {
  const normal = flight(0.9, {});
  for (const keys of [{}, { moveX: 1 }, { moveX: -1 }, { moveZ: -1 }, { moveZ: 1 }]) {
    const shot = flight(0.9, keys);
    assert.ok(shot.netY > COURT.netHeight && shot.end.z < 0 && Math.abs(shot.end.x) < 3, shot.style + JSON.stringify(shot.end));
  }
  assert.ok(sideways(flight(0.9, { moveX: 1 }), normal) > 0.8);
  assert.ok(sideways(flight(0.9, { moveX: -1 }), normal) > 0.8);
  assert.ok(flight(0.9, { moveZ: -1 }).time < normal.time * 0.8); // phát mạnh
  assert.ok(sideways(flight(0.9, { moveZ: 1 }), normal) > 0.25); // phát lắc
  assert.equal(flight(0.9, { moveZ: 1 }).style, 'Nhảy phát lắc');
});

test('đang phát: nhảy kèm hướng vẫn nhảy tại chỗ; đánh qua lại thì nhảy theo hướng', () => {
  const jumpWith = (game) => {
    const step = (command) => stepGame(game, [{ ...idle, ...command }, idle, idle, idle], FIXED_STEP, () => 0);
    const start = { x: game.players[0].x, z: game.players[0].z };
    const keys = { moveX: 1, moveZ: -1 };
    for (let i = 0; i < 10; i++) step({ ...keys, jumpHold: true });
    step({ ...keys, jumpHold: true, jump: true });
    for (let i = 0; i < 20; i++) step(keys);
    assert.ok(game.players[0].y > 0);
    return Math.hypot(game.players[0].x - start.x, game.players[0].z - start.z);
  };
  const serving = createGame();
  stepGame(serving, [{ ...idle, action: 'toss', charge: 1, aimX: 1.2, aimZ: -4 }, idle, idle, idle], FIXED_STEP, () => 0);
  assert.equal(jumpWith(serving), 0);

  const rally = createGame();
  rally.phase = 'rally';
  assert.ok(jumpWith(rally) > 0.5);
});

test('nhắm tung thật xa vẫn nhảy tại chỗ đánh tới và bóng qua lưới', () => {
  for (const charge of [0, 0.5, 1]) {
    const game = createGame();
    let jumped = false;
    let crossed = false;
    for (let i = 0; i < 300 && !crossed; i++) {
      const { ball, players } = game;
      const command = { ...idle, aimX: 0, aimZ: -5 };
      if (i === 0) Object.assign(command, { action: 'toss', charge });
      else if (!jumped && ball.vy < 0 && ball.y < 3.9) Object.assign(command, { jump: true, jumpHold: true }), (jumped = true);
      else if (jumped && !game.serve.hit && players[0].y > 0.4 && ball.y - players[0].y < 2.7) Object.assign(command, { action: 'hit', charge: 0.6 });
      const events = stepGame(game, [command, idle, idle, idle], FIXED_STEP, () => 0);
      crossed = events.some((e) => e.type === 'ball' && e.event.type === 'cross');
    }
    assert.ok(game.serve.hit, `lực ${charge}: không đánh tới`);
    assert.ok(crossed, `lực ${charge}: không qua lưới`);
  }
});
