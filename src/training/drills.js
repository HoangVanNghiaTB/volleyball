// Chế độ luyện tập: tự đưa bóng, chấm đạt/không đạt. Không phụ thuộc Three.js.

import { COURT, BALL, SERVE, FIXED_STEP, DRILL_GOAL } from '../config.js';
import { createPlayer } from '../player/player.js';
import { launchBall, velocityToReach } from '../physics/ball.js';
import { feed, setUp } from '../physics/feeds.js';
import { createGame, stepGame } from '../rules/game.js';
import { startRally } from '../rules/match.js';

const halfL = COURT.length / 2;
const between = (min, max, random) => min + random() * (max - min);
const inZone = (zone, x, z) => Math.hypot(x - zone.x, z - zone.z) <= zone.radius;

export const DRILLS = {
  receive: { title: 'Đỡ bóng', tip: 'Chạy tới vòng trắng, bấm chuột trái khi bóng ngang hông. Đưa bóng vào vùng vàng.' },
  set: { title: 'Chuyền hai', tip: 'Đứng dưới bóng, ngắm vùng vàng sát lưới, bấm E (giữ lâu hơn để tích lực).' },
  spike: { title: 'Đập bóng', tip: 'Bóng bắt đầu rơi thì nhả Space để nhảy, rồi bấm chuột trái. Đập vào vùng vàng.' },
  serve: { title: 'Phát bóng', tip: 'Ngắm gần chân để tung, giữ-thả chuột trái; rồi ngắm vùng vàng, giữ-thả lần nữa để đánh.' },
  block: { title: 'Chắn bóng', tip: 'Đứng ở vùng vàng. Bóng bên kia vừa rơi thì nhả Space, rồi bấm chuột phải. Ngắm chỗ muốn dội bóng xuống.' },
  dive: { title: 'Cứu bóng', tip: 'Bóng bay xa sang một bên: giữ phím hướng và bấm chuột phải để lao.' },
  free: { title: 'Tập tự do', tip: 'F: tung tới điểm ngắm · G: bóng bay sang · R: chuyền sẵn để đập' },
};

function place(player, x, z) {
  Object.assign(player, createPlayer({ team: 1, x, z }));
}

// Chuẩn bị một lượt thử. Trả về vùng đích để vẽ (hoặc null).
const SETUPS = {
  receive(drill) {
    feed(drill.game.ball, 1, drill.random);
    return { x: 0, z: 1.6, radius: 1.4 };
  },
  set(drill) {
    const { random, game } = drill;
    const from = { x: between(-1.5, 1.5, random), y: 1, z: 4.5 };
    const target = { x: between(-1.5, 1.5, random), z: between(1.8, 2.8, random) };
    launchBall(game.ball, from, velocityToReach(from, target, 4.2));
    return { x: target.x > 0 ? -1.8 : 1.8, z: 1.2, radius: 1.1 };
  },
  spike(drill) {
    const { random, game } = drill;
    place(game.players[0], between(-1.5, 1.5, random), 2.6);
    setUp(game.ball, game.players[0], random);
    return { x: random() < 0.5 ? -1.6 : 1.6, z: -between(2.5, 4.5, random), radius: 1.5 };
  },
  serve(drill) {
    const { random, game } = drill;
    place(game.players[0], 1.2, halfL + SERVE.standBehind);
    game.phase = 'serve';
    game.serverId = 0;
    game.serve = null;
    startRally(game.match, 0);
    return { x: between(-1.6, 1.6, random), z: -between(2, 4.5, random), radius: 1.4 };
  },
  block(drill) {
    const { random, game } = drill;
    const x = between(-1.8, 1.8, random);
    place(game.players[0], x, 0.6);
    const from = { x: x > 0 ? x - 1.8 : x + 1.8, y: 2, z: -1.8 };
    launchBall(game.ball, from, velocityToReach(from, { x, z: -0.9 }, 4.2));
    drill.attackPending = true;
    return { x, z: 0.55, radius: 0.5 };
  },
  dive(drill) {
    const { random, game } = drill;
    const side = random() < 0.5 ? -1 : 1;
    place(game.players[0], -2 * side, 3.5);
    const from = { x: 1.6 * side, y: 2.5, z: -1.5 };
    const target = { x: between(1.5, 2.1, random) * side, z: 3.5 };
    const time = 0.8;
    launchBall(game.ball, from, {
      x: (target.x - from.x) / time,
      y: (BALL.radius - from.y + 0.5 * BALL.gravity * time * time) / time,
      z: (target.z - from.z) / time,
    });
    return null;
  },
};

// Quả đập tự động bên kia lưới cho bài chắn
function attack(ball, playerX) {
  const from = { x: ball.x, y: ball.y, z: ball.z };
  const target = { x: playerX, z: 3.5 };
  const time = Math.hypot(target.x - from.x, target.z - from.z) / 11;
  launchBall(ball, from, {
    x: (target.x - from.x) / time,
    y: (BALL.radius - from.y + 0.5 * BALL.gravity * time * time) / time,
    z: (target.z - from.z) / time,
  });
}

function isSuccess(type, zone, action, floor) {
  if (type === 'receive') return (action === 'receive' || action === 'dive') && inZone(zone, floor.x, floor.z);
  if (type === 'set') return action === 'set' && inZone(zone, floor.x, floor.z);
  if (type === 'spike') return (action === 'spike' || action === 'tip') && inZone(zone, floor.x, floor.z);
  if (type === 'serve') return floor.inBounds && inZone(zone, floor.x, floor.z);
  return action === type; // block, dive: chạm được bóng đúng động tác là đạt
}

export function createDrill(type, random = Math.random) {
  const drill = {
    type,
    random,
    game: createGame({ practice: true }),
    zone: null,
    success: 0,
    tries: 0,
    streak: 0,
    wait: type === 'free' ? Infinity : 1,
    action: null, // động tác cuối người chơi làm trong lượt này
    judged: true,
    attackPending: false,
  };
  return drill;
}

export const drillProgress = (drill) =>
  drill.success >= DRILL_GOAL
    ? `Hoàn thành! Đạt ${drill.success} · chuỗi ${drill.streak}`
    : `Đạt ${drill.success}/${DRILL_GOAL} · đã thử ${drill.tries} · chuỗi ${drill.streak}`;

function judge(drill, success, events) {
  if (drill.judged) return;
  drill.judged = true;
  drill.tries += 1;
  drill.streak = success ? drill.streak + 1 : 0;
  if (success) drill.success += 1;
  drill.wait = 1.8;
  events.push({ type: 'drill', success });
}

// Giống stepGame nhưng chỉ có một người; thêm sự kiện { type: 'drill', success }
export function stepDrill(drill, command, dt = FIXED_STEP) {
  const { game, type } = drill;
  const events = stepGame(game, [command], dt, drill.random);

  if (type !== 'free') {
    if (drill.attackPending && game.ball.vy < 0 && game.ball.y <= 3.1) {
      drill.attackPending = false;
      attack(game.ball, game.players[0].x);
      events.push({ type: 'launch' });
    }
    for (const event of events) {
      if (event.type === 'contact' && event.hit) {
        drill.action = event.action;
        drill.attackPending = false;
      }
      if (event.type === 'ball' && event.event.type === 'floor') {
        judge(drill, isSuccess(type, drill.zone, drill.action, event.event), events);
      }
    }
    if (drill.wait > 0) {
      drill.wait -= dt;
      // Bài phát bóng đứng chờ người chơi nên không tự chuyển lượt
      if (drill.wait <= 0 && drill.judged) {
        drill.action = null;
        drill.judged = false;
        drill.zone = SETUPS[type](drill);
        events.push({ type: 'launch' }, { type: 'attempt' });
      }
    }
  }
  return events;
}
