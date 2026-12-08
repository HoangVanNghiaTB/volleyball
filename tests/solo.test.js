import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, COURTS, FIXED_STEP, MATCH } from '../src/config.js';
import { createMatch, startRally, onTouch } from '../src/rules/match.js';
import { createGame, stepGame } from '../src/rules/game.js';
import { createBot } from '../src/ai/bot.js';

function seeded(seed) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

test('1 đấu 1: một người được chạm 3 lần, lần thứ 4 là lỗi', () => {
  const match = createMatch({ solo: true });
  startRally(match, 0);
  onTouch(match, 0, 1); // phát
  for (let i = 0; i < 3; i++) assert.equal(onTouch(match, 1, -1), null);
  assert.equal(onTouch(match, 1, -1).reason, 'Chạm quá 3 lần');
});

test('2 đấu 2 vẫn không được chạm hai lần liên tiếp', () => {
  const match = createMatch();
  startRally(match, 0);
  onTouch(match, 0, 1);
  onTouch(match, 2, -1);
  assert.match(onTouch(match, 2, -1).reason, /hai lần/);
});

test('1 đấu 1: hai người, sân nhỏ hơn; trận 2 đấu 2 sau đó về sân cũ', () => {
  const game = createGame({ mode: '1v1' });
  assert.equal(game.players.length, 2);
  assert.equal(COURT.width, COURTS['1v1'].width);
  assert.ok(COURT.length < COURTS['2v2'].length && COURT.width < COURTS['2v2'].width);
  assert.ok(Math.abs(game.players[0].z) > COURT.length / 2); // người phát sau vạch
  createGame();
  assert.equal(COURT.width, COURTS['2v2'].width);
});

for (const level of ['easy', 'normal', 'hard']) {
  test(`1 đấu 1: hai bot (${level}) đấu hết một set và có tự chạm nhiều lần`, () => {
    const random = seeded(7);
    const game = createGame({ mode: '1v1' });
    const bots = [0, 1].map((id) => createBot(id, level, random));
    const contacts = [];
    let chain = 0;
    let best = 0;
    let last = null;
    for (let i = 0; i < 60 * 1200 && game.phase !== 'over'; i++) {
      for (const event of stepGame(game, bots.map((bot) => bot(game)), FIXED_STEP, random)) {
        if (event.type === 'contact' && event.hit) {
          contacts.push(event.action);
          chain = event.id === last ? chain + 1 : 1;
          last = event.id;
          best = Math.max(best, chain);
        }
        if (event.type === 'point') last = null;
      }
    }
    const { score } = game.match;
    const count = (name) => contacts.filter((c) => c === name).length;
    console.log(`1v1 ${level}: ${score[1]}-${score[-1]} · đỡ ${count('receive')} chuyền ${count('set')} đập ${count('spike')} · chuỗi tự chạm dài nhất ${best}`);
    assert.equal(game.phase, 'over');
    assert.ok(Math.max(score[1], score[-1]) >= 11 && Math.abs(score[1] - score[-1]) >= MATCH.winBy);
    assert.ok(best >= 2 && best <= 4); // tối đa 3, cộng quả chắn không tính
  });
}
