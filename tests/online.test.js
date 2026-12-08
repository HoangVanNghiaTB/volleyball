import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createRoom, cleanCommand } from '../server/room.js';
import { startServer } from '../server/index.js';
import { IDLE } from '../src/net/idle.js';
import { localState, localEvent, worldCommand, viewOrder } from '../src/net/view.js';

const room = (options) => createRoom({ code: 'ABCD', mode: '2v2', ...options }, () => 0.5);
// Chủ phòng thêm bot vào mọi ghế trống rồi bắt đầu
const startWithBots = (r, host) => {
  r.teams.forEach((_, id) => r.setBot(host, id, true));
  return r.start(host);
};
const run = (r, ticks) => {
  for (let i = 0; i < ticks; i++) r.tick();
};

test('người thứ hai vào làm đối thủ, phòng đầy thì từ chối', () => {
  const r = room({ mode: '1v1' });
  assert.equal(r.join('a'), 0);
  assert.equal(r.join('b'), 1);
  assert.equal(r.join('c'), -1);
  assert.notEqual(r.teams[0], r.teams[1]);
  const doubles = room();
  doubles.join('a');
  assert.equal(doubles.teams[doubles.join('b')], -1);
});

test('chỉ chủ phòng được bắt đầu, và đổi được sang chỗ trống', () => {
  const r = room();
  r.join('a');
  r.join('b');
  assert.equal(r.move('b', 1), true);
  assert.equal(r.move('b', 0), false);
  assert.equal(r.start('a'), false); // còn ghế trống
  assert.equal(r.setBot('b', 2, true), false);
  assert.equal(r.setBot('a', 1, true), false); // ghế đang có người
  assert.equal(r.setBot('a', 2, true), true);
  assert.equal(r.move('b', 2), false); // ghế đã có bot
  assert.equal(r.setBot('a', 3, true), true);
  assert.equal(r.start('b'), false);
  assert.equal(r.start('a'), true);
  assert.equal(r.move('b', 0), false);
});

test('ghế mặc định để trống; người vào sau thế chỗ bot khi hết ghế', () => {
  const r = room();
  r.join('a');
  assert.deepEqual(r.botSeats, [false, false, false, false]);
  assert.equal(r.full, false);
  for (const id of [1, 2, 3]) r.setBot('a', id, true);
  assert.equal(r.full, true);
  const seat = r.join('b');
  assert.ok(seat > 0);
  assert.equal(r.botSeats[seat], false);
  r.move('a', 0);
  assert.equal(r.host, 'a');
});

test('một mình trong phòng: bot lấp chỗ trống và trận vẫn diễn ra', () => {
  const r = room();
  r.join('a');
  startWithBots(r, 'a');
  r.input('a', { ...IDLE, action: 'toss', charge: 0.5 }); // người phát đầu tiên là mình
  run(r, 60 * 60);
  const { match } = r.game;
  assert.ok(match.score[1] + match.score[-1] > 0);
});

test('lệnh của người chơi điều khiển đúng nhân vật, im lặng thì dừng', () => {
  const r = room();
  r.join('a');
  startWithBots(r, 'a');
  const start = r.game.players[0].x;
  for (let i = 0; i < 20; i++) {
    r.input('a', { ...IDLE, moveX: 1 });
    r.tick();
  }
  assert.ok(r.game.players[0].x > start + 0.5);
  run(r, 60);
  const stopped = r.game.players[0].x;
  run(r, 30);
  assert.ok(Math.abs(r.game.players[0].x - stopped) < 0.05);
});

test('dồn ứ lệnh không làm mất cú bấm', () => {
  const r = room();
  r.join('a');
  startWithBots(r, 'a');
  r.input('a', { ...IDLE, action: 'toss', charge: 0.5, jump: true });
  for (let i = 0; i < 20; i++) r.input('a', { ...IDLE });
  const { queue } = r.slots[0];
  assert.equal(queue[0].action, 'toss');
  assert.equal(queue[0].jump, true);
});

test('rời phòng giữa trận thì bot thay, chủ phòng chuyển sang người còn lại', () => {
  const r = room();
  r.join('a');
  r.join('b');
  startWithBots(r, 'a');
  r.leave('a');
  assert.equal(r.host, 'b');
  run(r, 600);
  assert.equal(r.playing, true);
});

test('dữ liệu bậy từ máy khách bị lọc', () => {
  const command = cleanCommand({ moveX: 99, moveZ: NaN, aimX: 'x', charge: -4, action: 'fly', jump: 'yes' });
  assert.equal(command.moveX, 1);
  assert.equal(command.moveZ, 0);
  assert.equal(command.aimX, 0);
  assert.equal(command.charge, 0);
  assert.equal(command.action, null);
  assert.equal(command.jump, false);
});

test('góc nhìn của đội bên kia: mình là số 0, đứng ở phía z dương, tỉ số đảo lại', () => {
  const r = room();
  r.join('a');
  startWithBots(r, 'a');
  r.game.match.score[1] = 3;
  const { state } = r.flush();
  assert.deepEqual(viewOrder(r.teams, 2), [2, 3, 0, 1]);
  const mine = localState(state, 2);
  assert.equal(mine.players[0].team, 1);
  assert.ok(mine.players[0].z > 0);
  assert.equal(mine.players[0].x, -state.players[2].x);
  assert.equal(mine.match.score[-1], 3);
  assert.equal(mine.match.servingTeam, -state.match.servingTeam);
  assert.equal(mine.serverId, viewOrder(r.teams, 2).indexOf(state.serverId));
  const point = localEvent({ type: 'point', winner: 1 }, r.teams, 2);
  assert.equal(point.winner, -1);
  const hit = localEvent({ type: 'contact', id: 0, at: { x: 1, y: 2, z: 3 } }, r.teams, 2);
  assert.deepEqual([hit.id, hit.at.x, hit.at.z], [2, -1, -3]);
  assert.equal(worldCommand({ ...IDLE, moveZ: -1 }, -1).moveZ, 1);
});

test('trạng thái gửi qua mạng (JSON) không mất thông tin', () => {
  const r = room();
  r.join('a');
  startWithBots(r, 'a');
  for (let i = 0; i < 40; i++) {
    run(r, 30);
    if (!r.playing) break;
    const message = r.flush();
    const received = JSON.parse(JSON.stringify(message));
    // JSON bỏ các trường undefined, còn Infinity/NaN thành null
    assert.equal(JSON.stringify(received), JSON.stringify(message, (_, value) => {
      assert.ok(typeof value !== 'number' || Number.isFinite(value), 'số không hữu hạn');
      return value;
    }));
  }
});

// Máy khách thử, ghi lại mọi thông điệp
function client(port) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const seen = [];
  let wake = () => {};
  socket.on('message', (data) => {
    seen.push(JSON.parse(data));
    wake();
  });
  return {
    seen,
    ready: new Promise((resolve, reject) => socket.once('open', resolve).once('error', reject)),
    send: (message) => socket.send(typeof message === 'string' ? message : JSON.stringify(message)),
    close: () => socket.close(),
    async next(type, match = () => true) {
      const deadline = Date.now() + 5000;
      for (;;) {
        const found = seen.find((m) => m.t === type && match(m));
        if (found) return found;
        assert.ok(Date.now() < deadline, `chờ "${type}" quá lâu`);
        await new Promise((resolve) => {
          wake = resolve;
          setTimeout(resolve, 100);
        });
      }
    },
  };
}

test('hai máy khách vào cùng phòng và thấy cùng một trận', async () => {
  const server = await startServer({ port: 0, host: '127.0.0.1' });
  const a = client(server.port);
  const b = client(server.port);
  try {
    await Promise.all([a.ready, b.ready]);
    a.send('không phải json');
    a.send({ t: 'toString' });
    a.send({ t: 'create', mode: '1v1', setsToWin: 1 });
    const { code } = await a.next('room');
    b.send({ t: 'join', code: 'ZZZZ' });
    await b.next('error');
    b.send({ t: 'join', code: code.toLowerCase() });
    assert.equal((await b.next('room')).you, 1);
    a.send({ t: 'start' });
    assert.equal((await a.next('start')).you, 0);
    await b.next('start');
    const moved = (m) => m.state.ball.active;
    a.send({ t: 'input', c: { ...IDLE, action: 'toss', charge: 0.5, aimZ: 3 } });
    const seenByA = await a.next('state', moved);
    const seenByB = await b.next('state', (m) => JSON.stringify(m.state.ball) === JSON.stringify(seenByA.state.ball));
    assert.deepEqual(seenByB.state.match.score, seenByA.state.match.score);
    a.close();
    const after = await b.next('room', (m) => m.host);
    assert.equal(after.slots[0].human, false);
    b.send({ t: 'leave' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(server.rooms.size, 0);
  } finally {
    a.close();
    b.close();
    await server.close();
  }
});

test('máy chủ không cho đọc file ngoài dist', async () => {
  const server = await startServer({ port: 0, host: '127.0.0.1' });
  try {
    for (const path of ['/..%2fpackage.json', '/%2e%2e%2f%2e%2e%2fpackage.json', '/..%5cpackage.json', '/%']) {
      const response = await fetch(`http://127.0.0.1:${server.port}${path}`).catch(() => null);
      assert.notEqual(response?.status, 200, path);
    }
  } finally {
    await server.close();
  }
});
