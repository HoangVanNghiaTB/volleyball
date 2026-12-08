// Toàn bộ trạng thái và diễn biến một trận. Không phụ thuộc Three.js:
// sau này máy chủ online chạy đúng file này, chỉ khác nguồn lệnh điều khiển.

import { COURT, BALL, PLAYER, MATCH, SERVE, HANG, FIXED_STEP, MODES, useCourt } from '../config.js';
import { createPlayer, updatePlayer } from '../player/player.js';
import { updateContact } from '../player/contact.js';
import { createBall, stepBall, launchBall, velocityToReach, heightAtNet } from '../physics/ball.js';
import { createMatch, startRally, onTouch, onBallEvent, awardPoint, startNextSet } from './match.js';

// Người 0 là người chơi, 1 là đồng đội, 2 và 3 là đối thủ
export const TEAMS = [1, 1, -1, -1];

export const playerId = (team, index) => (team === 1 ? 0 : 2) + index;

export function createGame({ practice = false, setsToWin, mode = '2v2' } = {}) {
  const { teams, pointsPerSet, solo } = MODES[mode];
  useCourt(mode);
  const game = {
    mode,
    practice,
    players: (practice ? [1] : teams).map((team, i) => createPlayer({ team, x: i % 2 ? -1.5 : 1.5 })),
    ball: createBall(),
    match: createMatch({ setsToWin, pointsPerSet, solo }),
    phase: practice ? 'practice' : 'serve', // serve | rally | point | over | practice
    serverId: 0,
    timer: 0,
    // style: 'manual' người chơi tự tung và đánh; 'overhand', 'jump' bot dùng
    serve: null, // { style, hit, aim, power }
  };
  if (!practice) setUpServe(game);
  return game;
}

// Vị trí đứng chờ trước khi phát
export function homePosition(game, id) {
  const { team } = game.players[id];
  const side = id % 2 === 0 ? 1 : -1;
  const halfL = COURT.length / 2;
  if (game.match.solo) {
    return team === game.match.servingTeam
      ? { x: 0.8 * team, z: team * (halfL + SERVE.standBehind) }
      : { x: 0, z: team * halfL * 0.6 };
  }
  if (team === game.match.servingTeam) {
    if (id === game.serverId) return { x: 1.2 * team, z: team * (halfL + SERVE.standBehind) };
    return { x: -1 * team, z: team * 2.2 };
  }
  return { x: 1.4 * side, z: team * 3.6 };
}

function setUpServe(game) {
  const { match } = game;
  game.phase = 'serve';
  game.serverId = match.solo
    ? game.players.findIndex((p) => p.team === match.servingTeam)
    : playerId(match.servingTeam, match.server[match.servingTeam]);
  game.serve = null;
  game.timer = 0;
  game.players.forEach((player, id) => {
    const fresh = createPlayer({ team: player.team, ...homePosition(game, id) });
    Object.assign(player, fresh);
  });
  startRally(match, game.serverId);
  holdBall(game);
}

// Chỗ quả bóng nằm trên tay phải, theo hướng người đang quay mặt
export function handPoint({ x, y, z, facing }) {
  const side = -0.47; // trong hệ của nhân vật, bên phải là x âm
  const forward = 0.16;
  return {
    x: x + side * Math.cos(facing) + forward * Math.sin(facing),
    y: y + 0.78,
    z: z - side * Math.sin(facing) + forward * Math.cos(facing),
  };
}

// Bóng nằm trên tay người phát
function holdBall(game, lift = 0) {
  const at = handPoint(game.players[game.serverId]);
  Object.assign(game.ball, createBall(), at, { y: at.y + lift });
}

// Người phát phải đứng (và giậm nhảy) sau vạch cuối sân
function keepBehindLine(player) {
  if (player.y > 0) return;
  const limit = COURT.length / 2 + PLAYER.radius;
  if (player.z * player.team < limit) {
    player.z = limit * player.team;
    player.vz = 0;
  }
}

function serveTarget(command, team, random) {
  // Điểm ngắm luôn ở sân đối phương
  const z = -team * Math.max(1, -team * command.aimZ);
  const radius = SERVE.error * Math.sqrt(random());
  const angle = random() * Math.PI * 2;
  return { x: command.aimX + Math.cos(angle) * radius, z: z + Math.sin(angle) * radius };
}

// Đường vồng thấp nhất còn qua được lưới; cộng thêm lift thì bổng và chậm hơn
function arcServe(from, target, lift = 0) {
  let apex = SERVE.apex;
  let velocity = velocityToReach(from, target, apex);
  while (heightAtNet(from, velocity) < COURT.netHeight + BALL.radius + 0.15 && apex < 7) {
    apex += 0.2;
    velocity = velocityToReach(from, target, apex);
  }
  return lift > 0 ? velocityToReach(from, target, apex + lift) : velocity;
}

// Tên kiểu phát; side: sang phải là dương, forward: tiến là dương. Đứng phát không có kỹ thuật
export function serveStyle(jumping, side, forward) {
  if (!jumping) return 'Phát thường';
  const curve = Math.abs(side) > 0.3 ? `cong ${side > 0 ? 'phải' : 'trái'}` : '';
  const depth = forward > 0.3 ? 'mạnh' : forward < -0.3 ? 'lắc' : '';
  return `Nhảy phát ${[depth, curve].filter(Boolean).join(', ') || 'thường'}`;
}

// Vận tốc để bóng chịu xoáy { ax, ay } rơi đúng target sau time giây
function spunVelocity(from, target, time, { ax, ay }) {
  return {
    x: (target.x - from.x) / time - (ax * time) / 2,
    y: (BALL.radius - from.y) / time + ((BALL.gravity - ay) * time) / 2,
    z: (target.z - from.z) / time,
  };
}

// Đường đi của quả tự phát. Lực giữ chuột quyết định tốc độ. Chỉ khi đã nhảy,
// phím giữ lúc chạm mới ra kỹ thuật: W phát mạnh, A/D cong, S phát lắc (float)
export function planServe(server, from, command, power, quality = 1, random = () => 0) {
  const jumping = server.y > 0;
  const side = jumping ? command.moveX ?? 0 : 0;
  const forward = jumping ? -server.team * (command.moveZ ?? 0) : 0;
  const spin = { ax: 0, ay: 0, float: 0 };
  if (Math.abs(side) > 0.3) spin.ax = Math.sign(side) * SERVE.curve;
  if (forward > 0.3) spin.ay = -SERVE.powerDip;
  if (forward < -0.3) spin.float = SERVE.float;

  const target = serveTarget(command, server.team, random);
  let time;
  if (jumping) {
    let speed = SERVE.jumpMinSpeed + (SERVE.jumpMaxSpeed - SERVE.jumpMinSpeed) * power * quality;
    if (forward > 0.3) speed *= SERVE.powerSpeed;
    time = Math.hypot(target.x - from.x, target.z - from.z) / speed;
  } else {
    const arc = arcServe(from, target, (1 - power) * 1.6);
    time = (target.z - from.z) / arc.z;
  }

  // Cong quá thì vòng ra ngoài ăng-ten: bớt cong lại
  const netX = (velocity, t) => from.x + velocity.x * t + (spin.ax * t * t) / 2;
  let velocity;
  for (let i = 0; i < 80; i++, time += 0.03) {
    velocity = spunVelocity(from, target, time, spin);
    const toNet = -from.z / velocity.z;
    const height = from.y + velocity.y * toNet - ((BALL.gravity - spin.ay) * toNet * toNet) / 2;
    while (Math.abs(netX(velocity, toNet)) > COURT.width / 2 - 0.25 && Math.abs(spin.ax) > 0.5) {
      spin.ax *= 0.8;
      velocity = spunVelocity(from, target, time, spin);
    }
    if (height > COURT.netHeight + BALL.radius + 0.12) break;
  }
  return { velocity, spin, style: serveStyle(jumping, side, forward) };
}

function hitOverhand(game, random) {
  const server = game.players[game.serverId];
  const from = { x: server.x, y: SERVE.contactHeight, z: server.z - server.team * 0.35 };
  const target = serveTarget(game.serve.aim, server.team, random);
  launchBall(game.ball, from, arcServe(from, target));
  game.serve.hit = true;
  onTouch(game.match, game.serverId, server.team);
  server.action = { type: 'spike', time: 0, done: true };
  server.cooldown = 0.4;
  return from;
}

function startServe(game, command) {
  const server = game.players[game.serverId];
  const style = { set: 'jump', toss: 'manual' }[command.action] ?? 'overhand';
  game.phase = 'rally';
  game.serve = { style, hit: false, aim: { aimX: command.aimX, aimZ: command.aimZ }, power: 0.5 };
  game.timer = 0;
  if (style === 'overhand') return;

  // Tung bóng ra phía trước rồi tự đánh
  if (style === 'manual') {
    const toss = tossPlan(server, command);
    launchBall(game.ball, toss.from, toss.velocity);
    return;
  }
  const from = { x: server.x, y: 2, z: server.z - server.team * 0.3 };
  const target = { x: server.x, z: server.z - server.team * SERVE.tossForward };
  launchBall(game.ball, from, velocityToReach(from, target, SERVE.tossApex));
}

// Đường tung của người chơi: bóng rơi đúng điểm ngắm (trong tầm tung), giữ chuột lâu thì tung cao hơn
export function tossPlan(server, command) {
  const charge = command.charge ?? 0.5;
  const from = handPoint(server);
  const dx = command.aimX - server.x;
  const dz = command.aimZ - server.z;
  const scale = Math.min(1, SERVE.tossRange / (Math.hypot(dx, dz) || 1));
  const target = { x: server.x + dx * scale, z: server.z + dz * scale };
  const apex = SERVE.manualMinApex + (SERVE.manualMaxApex - SERVE.manualMinApex) * charge;
  return { from, velocity: velocityToReach(from, target, apex) };
}

function finishRally(game, result, events) {
  const outcome = awardPoint(game.match, result.winner);
  game.phase = 'point';
  game.timer = outcome.setWinner ? MATCH.setPause : MATCH.pointPause;
  game.setWinner = outcome.setWinner;
  events.push({ type: 'point', ...result, ...outcome });
}

// Đẩy hai người cùng đội ra nếu đứng chồng lên nhau
function separate(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const distance = Math.hypot(dx, dz);
      const overlap = PLAYER.radius * 2 - distance;
      if (a.team !== b.team || overlap <= 0) continue;
      const nx = distance > 1e-6 ? dx / distance : 1;
      const nz = distance > 1e-6 ? dz / distance : 0;
      a.x -= (nx * overlap) / 2;
      a.z -= (nz * overlap) / 2;
      b.x += (nx * overlap) / 2;
      b.z += (nz * overlap) / 2;
    }
  }
}

// Có người thật (lệnh mang cờ hang) đang nhảy gần bóng thì bước này chạy chậm.
// Chậm cả trận chứ không riêng ai, để nhịp của mọi người vẫn khớp với bóng
function hangScale(game, commands, dt) {
  const { ball, players } = game;
  for (const player of players) {
    if (player.y <= 0) player.hang = 0;
  }
  if (game.phase !== 'rally' && game.phase !== 'practice') return 1;
  if (!ball.active || ball.grounded || ball.y < HANG.minBallY || ball.y > HANG.maxBallY) return 1;
  const serving = game.serve && !game.serve.hit;
  const player = players.find((p, id) =>
    commands[id].hang && (!serving || id === game.serverId) &&
    p.y > HANG.minHeight && p.hang < HANG.maxTime &&
    Math.hypot(ball.x - p.x, ball.z - p.z) < HANG.radius);
  if (!player) return 1;
  player.hang += dt * HANG.scale;
  return HANG.scale;
}

// commands[i] là lệnh của người i. Trả về các sự kiện trong bước này:
//   { type: 'launch' }                     bóng đổi đường bay
//   { type: 'contact', id, action, hit, at }  có người chạm hoặc vung hụt
//   { type: 'swing', id, at }              đánh quả phát cao tay
//   { type: 'ball', event }                sự kiện vật lý
//   { type: 'point', winner, reason, setWinner, matchWinner }
//   { type: 'serve' }                      đã xếp lại đội hình để phát
export function stepGame(game, commands, dt = FIXED_STEP, random = Math.random) {
  const events = [];
  const { ball, match } = game;
  if (game.phase === 'over') return events;
  useCourt(game.mode);
  dt *= hangScale(game, commands, dt);

  // Người tự phát chỉ nhảy tại chỗ (bot nhảy phát kiểu riêng, vẫn chạy đà được)
  const planting = game.phase === 'serve' ||
    (game.phase === 'rally' && game.serve?.style === 'manual' && !game.serve.hit);
  game.players.forEach((player, i) => updatePlayer(player, commands[i], dt, planting && i === game.serverId));
  separate(game.players);

  if (game.phase === 'serve') {
    const server = game.players[game.serverId];
    keepBehindLine(server);
    holdBall(game);
    if (['hit', 'set', 'toss'].includes(commands[game.serverId].action)) {
      startServe(game, commands[game.serverId]);
      if (game.serve.style !== 'overhand') events.push({ type: 'launch' });
    }
    return events;
  }

  const serving = game.phase === 'rally' && game.serve && !game.serve.hit;
  if (serving) keepBehindLine(game.players[game.serverId]);

  if (serving && game.serve.style === 'overhand') {
    game.timer += dt;
    holdBall(game, Math.sin((Math.PI / 2) * (game.timer / SERVE.tossTime)) * 1.1);
    if (game.timer < SERVE.tossTime) return events;
    const at = hitOverhand(game, random);
    events.push({ type: 'swing', id: game.serverId, at }, { type: 'launch' });
  } else if (game.phase === 'rally' || game.phase === 'practice') {
    for (let id = 0; id < game.players.length; id++) {
      // Đang tung để nhảy phát thì chỉ người phát được đánh
      if (serving && id !== game.serverId) continue;
      const player = game.players[id];
      const manual = serving && game.serve.style === 'manual';
      if (manual && commands[id].action === 'hit') game.serve.power = commands[id].charge ?? 0.5;
      const contact = updateContact(player, ball, commands[id], dt, random, { serving: manual, lift: MODES[game.mode].passLift });
      if (!contact) continue;
      events.push({ ...contact, type: 'contact', action: contact.type, id });
      if (!contact.hit) continue;
      player.hang = HANG.maxTime; // đã chạm bóng thì trở lại tốc độ thường
      if (manual) {
        const plan = planServe(player, contact.at, commands[id], game.serve.power, contact.quality, random);
        launchBall(ball, contact.at, plan.velocity);
        const { ax, ay, float } = plan.spin;
        if (ax || ay || float) ball.spin = plan.spin;
        Object.assign(events.at(-1), { style: plan.style, serve: true });
      }
      events.push({ type: 'launch' });
      if (serving) game.serve.hit = true;
      if (game.practice) continue;
      const result = onTouch(match, id, player.team, { block: contact.type === 'block' });
      if (result) {
        finishRally(game, result, events);
        break;
      }
    }
  }

  for (const event of stepBall(ball, dt)) {
    events.push({ type: 'ball', event });
    if (game.phase !== 'rally' || game.practice) continue;
    const result = onBallEvent(match, event);
    if (result) finishRally(game, result, events);
  }

  if (game.phase === 'point') {
    game.timer -= dt;
    if (game.timer <= 0) {
      if (match.winner) {
        game.phase = 'over';
      } else {
        if (game.setWinner) startNextSet(match);
        setUpServe(game);
        events.push({ type: 'serve' });
      }
    }
  }
  return events;
}
