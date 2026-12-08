import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, MATCH, FIXED_STEP } from '../src/config.js';
import { createMatch, startRally, onTouch, onBallEvent, awardPoint } from '../src/rules/match.js';
import { createGame, stepGame } from '../src/rules/game.js';
import { createBot } from '../src/ai/bot.js';

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// Lượt bóng đội 1 phát, đã qua lưới
function served() {
  const match = createMatch();
  startRally(match, 0);
  assert.equal(onTouch(match, 0, 1), null);
  onBallEvent(match, { type: 'cross', legal: true });
  return match;
}

test('được 3 chạm, chạm thứ 4 là lỗi', () => {
  const match = served();
  assert.equal(onTouch(match, 2, -1), null);
  assert.equal(onTouch(match, 3, -1), null);
  assert.equal(onTouch(match, 2, -1), null);
  assert.deepEqual(onTouch(match, 3, -1), { winner: 1, reason: 'Chạm quá 3 lần' });
});

test('một người không được chạm hai lần liên tiếp', () => {
  const match = served();
  onTouch(match, 2, -1);
  assert.equal(onTouch(match, 2, -1).winner, 1);
});

test('bóng qua lưới rồi thì đếm lại từ đầu', () => {
  const match = served();
  onTouch(match, 2, -1);
  onTouch(match, 3, -1);
  onBallEvent(match, { type: 'cross', legal: true });
  assert.equal(onTouch(match, 0, 1), null);
  assert.equal(match.rally.touches, 1);
});

test('đồng đội không được chạm quả phát', () => {
  const match = createMatch();
  startRally(match, 0);
  onTouch(match, 0, 1);
  assert.equal(onTouch(match, 1, 1).winner, -1);
});

test('điểm thuộc về ai khi bóng chạm sân', () => {
  const inside = served();
  assert.equal(onBallEvent(inside, { type: 'floor', z: -3, inBounds: true }).winner, 1);
  const out = served();
  onTouch(out, 2, -1);
  assert.equal(onBallEvent(out, { type: 'floor', z: 9, inBounds: false }).winner, 1);
  const short = createMatch();
  startRally(short, 0);
  onTouch(short, 0, 1);
  assert.equal(onBallEvent(short, { type: 'floor', z: 2, inBounds: true }).winner, -1);
});

test('giành lại quyền phát thì đổi người phát', () => {
  const match = createMatch();
  awardPoint(match, 1);
  assert.deepEqual([match.servingTeam, match.server[1]], [1, 0]);
  awardPoint(match, -1);
  assert.deepEqual([match.servingTeam, match.server[-1]], [-1, 0]);
  awardPoint(match, 1);
  assert.deepEqual([match.servingTeam, match.server[1]], [1, 1]);
});

test('thắng set phải đủ điểm và hơn 2', () => {
  const match = createMatch();
  for (let i = 0; i < MATCH.pointsPerSet - 1; i++) {
    awardPoint(match, 1);
    awardPoint(match, -1);
  }
  assert.equal(awardPoint(match, 1).setWinner, null);
  assert.equal(awardPoint(match, 1).matchWinner, 1);
});

const stand = { moveX: 0, moveZ: 0, sprint: false, jump: false, action: null, aimX: 0, aimZ: -3.5 };

// Chạy tới khi hết lượt, trả về kết quả
function untilPoint(game, human, random) {
  const bots = [null, 1, 2, 3].map((id) => id && createBot(id, 'normal', random));
  for (let i = 0; i < 60 * 60; i++) {
    const commands = game.players.map((_, id) => (id === 0 ? human(game, i) : bots[id](game)));
    const point = stepGame(game, commands, FIXED_STEP, random).find((e) => e.type === 'point');
    if (point) return point;
  }
  return null;
}

test('phát cao tay từ sau vạch qua lưới vào sân đối phương', () => {
  const random = seeded(4);
  for (let n = 0; n < 40; n++) {
    const game = createGame();
    const aim = { aimX: random() * 4 - 2, aimZ: -2 - random() * 3 };
    const commands = () => game.players.map((_, i) => ({ ...stand, ...aim, action: null, ...(i === 0 && game.phase === 'serve' ? { action: 'hit' } : {}) }));
    let floor;
    let crossed = false;
    let touchedNet = false;
    for (let i = 0; i < 600 && !floor; i++) {
      for (const e of stepGame(game, commands(), FIXED_STEP, random)) {
        if (e.type !== 'ball') continue;
        if (e.event.type === 'cross') crossed = true;
        if (e.event.type === 'net') touchedNet = true;
        if (e.event.type === 'floor') floor = e.event;
      }
    }
    assert.ok(crossed && !touchedNet, `lần ${n}: không qua lưới sạch`);
    assert.ok(floor.inBounds && floor.z < 0, `lần ${n}: không vào sân`);
  }
});

test('người phát không bước được vào sân trước khi phát', () => {
  const game = createGame();
  for (let i = 0; i < 120; i++) stepGame(game, game.players.map(() => ({ ...stand, moveZ: -1 })));
  assert.ok(game.players[0].z > COURT.length / 2);
});

test('nhảy phát: tung, nhảy, đập qua lưới', () => {
  const game = createGame();
  let jumped = false;
  let hit = false;
  let crossed = false;
  for (let i = 0; i < 300 && !crossed; i++) {
    const { ball, players } = game;
    const command = { ...stand };
    if (i === 0) command.action = 'set';
    else if (!jumped && ball.vy < 0 && ball.y < 3.9) { command.jump = true; jumped = true; }
    else if (jumped && !hit && players[0].y > 0.4 && ball.y - players[0].y < 2.7) { command.action = 'hit'; hit = true; }
    const events = stepGame(game, players.map((_, id) => (id === 0 ? command : stand)), FIXED_STEP, seeded(2));
    crossed = events.some((e) => e.type === 'ball' && e.event.type === 'cross');
  }
  assert.ok(game.serve.hit, 'không đập được');
  assert.ok(crossed);
});

test('tung nhảy phát mà không đánh thì mất điểm', () => {
  const game = createGame();
  const point = untilPoint(game, (g, i) => ({ ...stand, action: i === 0 ? 'set' : null }), seeded(1));
  assert.equal(point.winner, -1);
});

test('chơi trọn một set tới khi có đội thắng', () => {
  const random = seeded(21);
  const game = createGame();
  const bots = [0, 1, 2, 3].map((id) => createBot(id, 'normal', random));
  const reasons = {};
  let longest = 0;
  let touches = 0;
  for (let i = 0; i < 60 * 60 * 30 && game.phase !== 'over'; i++) {
    for (const e of stepGame(game, bots.map((bot) => bot(game)), FIXED_STEP, random)) {
      if (e.type === 'contact' && e.hit) touches++;
      if (e.type === 'point') {
        reasons[e.reason] = (reasons[e.reason] ?? 0) + 1;
        longest = Math.max(longest, touches);
        touches = 0;
      }
    }
  }
  console.log('tỉ số', game.match.score[1], game.match.score[-1], '· lượt dài nhất', longest, 'chạm ·', JSON.stringify(reasons));
  assert.equal(game.phase, 'over');
  const [a, b] = [game.match.score[1], game.match.score[-1]];
  assert.ok(Math.max(a, b) >= MATCH.pointsPerSet && Math.abs(a - b) >= MATCH.winBy);
  assert.ok(longest >= 3, 'không có pha qua lại nào');
});

function playSet(levels, seed) {
  const random = seeded(seed);
  const game = createGame();
  const bots = [0, 1, 2, 3].map((id) => createBot(id, levels[id < 2 ? 0 : 1], random));
  const stats = { game, attacks: 0, misses: 0, blocks: 0, dives: 0 };
  for (let i = 0; i < 60 * 60 * 30 && game.phase !== 'over'; i++) {
    for (const e of stepGame(game, bots.map((bot) => bot(game)), FIXED_STEP, random)) {
      if (e.type !== 'contact') continue;
      if (e.action === 'spike' || e.action === 'tip') stats.attacks++;
      if (e.action === 'block' && e.hit) stats.blocks++;
      else if (e.action === 'dive' && e.hit) stats.dives++;
      else if (!e.hit && e.action !== 'block' && e.action !== 'dive') stats.misses++;
    }
  }
  return stats;
}

test('bot phối hợp đỡ, chuyền, đập và hiếm khi vung hụt', () => {
  const { game, attacks, misses } = playSet(['normal', 'normal'], 8);
  assert.equal(game.phase, 'over');
  assert.ok(attacks > 15, `chỉ ${attacks} cú đập`);
  assert.ok(misses < 5, `vung hụt ${misses} lần`);
});

test('độ khó cao hơn thì thắng nhiều hơn', () => {
  for (let seed = 1; seed <= 4; seed++) {
    assert.equal(playSet(['hard', 'easy'], seed).game.match.winner, 1);
    assert.equal(playSet(['easy', 'hard'], seed).game.match.winner, -1);
  }
});

test('bot biết chắn và lao cứu', () => {
  let blocks = 0;
  let dives = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const stats = playSet(['hard', 'hard'], seed);
    blocks += stats.blocks;
    dives += stats.dives;
  }
  assert.ok(blocks > 5, `chỉ chắn được ${blocks} lần`);
  assert.ok(dives > 5, `chỉ cứu được ${dives} lần`);
});
