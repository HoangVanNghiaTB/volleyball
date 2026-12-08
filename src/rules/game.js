// Toàn bộ trạng thái và diễn biến một trận. Không phụ thuộc Three.js:
// sau này máy chủ online chạy đúng file này, chỉ khác nguồn lệnh điều khiển.

import { COURT, BALL, PLAYER, MATCH, SERVE, FIXED_STEP } from '../config.js';
import { createPlayer, updatePlayer } from '../player/player.js';
import { updateContact } from '../player/contact.js';
import { createBall, stepBall, launchBall, velocityToReach, heightAtNet } from '../physics/ball.js';
import { createMatch, startRally, onTouch, onBallEvent, awardPoint, startNextSet } from './match.js';

// Người 0 là người chơi, 1 là đồng đội, 2 và 3 là đối thủ
export const TEAMS = [1, 1, -1, -1];

export const playerId = (team, index) => (team === 1 ? 0 : 2) + index;

export function createGame({ practice = false, setsToWin } = {}) {
  const game = {
    practice,
    players: (practice ? [1] : TEAMS).map((team, i) => createPlayer({ team, x: i % 2 ? -1.5 : 1.5 })),
    ball: createBall(),
    match: createMatch({ setsToWin }),
    phase: practice ? 'practice' : 'serve', // serve | rally | point | over | practice
    serverId: 0,
    timer: 0,
    serve: null, // { style: 'overhand' | 'jump', hit: boolean, target }
  };
  if (!practice) setUpServe(game);
  return game;
}

// Vị trí đứng chờ trước khi phát
export function homePosition(game, id) {
  const team = TEAMS[id];
  const side = id % 2 === 0 ? 1 : -1;
  const halfL = COURT.length / 2;
  if (team === game.match.servingTeam) {
    if (id === game.serverId) return { x: 1.2 * team, z: team * (halfL + SERVE.standBehind) };
    return { x: -1 * team, z: team * 2.2 };
  }
  return { x: 1.4 * side, z: team * 3.6 };
}

function setUpServe(game) {
  const { match } = game;
  game.phase = 'serve';
  game.serverId = playerId(match.servingTeam, match.server[match.servingTeam]);
  game.serve = null;
  game.timer = 0;
  game.players.forEach((player, id) => {
    const fresh = createPlayer({ team: player.team, ...homePosition(game, id) });
    Object.assign(player, fresh);
  });
  startRally(match, game.serverId);
  holdBall(game);
}

// Bóng nằm trên tay người phát
function holdBall(game, lift = 0) {
  const server = game.players[game.serverId];
  Object.assign(game.ball, createBall(), {
    x: server.x - Math.sin(server.facing + Math.PI / 2) * 0.2,
    y: server.y + 1.1 + lift,
    z: server.z + Math.cos(server.facing) * 0.35,
  });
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

function hitOverhand(game, random) {
  const server = game.players[game.serverId];
  const from = { x: server.x, y: SERVE.contactHeight, z: server.z - server.team * 0.35 };
  const target = serveTarget(game.serve.aim, server.team, random);
  let apex = SERVE.apex;
  let velocity = velocityToReach(from, target, apex);
  while (heightAtNet(from, velocity) < COURT.netHeight + BALL.radius + 0.15 && apex < 7) {
    apex += 0.2;
    velocity = velocityToReach(from, target, apex);
  }
  launchBall(game.ball, from, velocity);
  game.serve.hit = true;
  onTouch(game.match, game.serverId, server.team);
  server.action = { type: 'spike', time: 0, done: true };
  server.cooldown = 0.4;
  return from;
}

function startServe(game, command) {
  const server = game.players[game.serverId];
  const style = command.action === 'set' ? 'jump' : 'overhand';
  game.phase = 'rally';
  game.serve = { style, hit: false, aim: { aimX: command.aimX, aimZ: command.aimZ } };
  game.timer = 0;
  if (style === 'overhand') return;

  // Nhảy phát: tung bóng cao ra phía trước, người chơi tự nhảy và đập
  const from = { x: server.x, y: 2, z: server.z - server.team * 0.3 };
  const target = { x: server.x, z: server.z - server.team * SERVE.tossForward };
  launchBall(game.ball, from, velocityToReach(from, target, SERVE.tossApex));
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

  game.players.forEach((player, i) => updatePlayer(player, commands[i], dt));
  separate(game.players);

  if (game.phase === 'serve') {
    const server = game.players[game.serverId];
    keepBehindLine(server);
    holdBall(game);
    if (['hit', 'set'].includes(commands[game.serverId].action)) {
      startServe(game, commands[game.serverId]);
      if (game.serve.style === 'jump') events.push({ type: 'launch' });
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
      const contact = updateContact(player, ball, commands[id], dt, random);
      if (!contact) continue;
      events.push({ ...contact, type: 'contact', action: contact.type, id });
      if (!contact.hit) continue;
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
