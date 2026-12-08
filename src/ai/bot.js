// Bot: đỡ → chuyền → đập. Tạo ra đúng dạng lệnh như người chơi, không "ăn gian":
// chỉ biết đường bóng đang bay, phản ứng trễ và ngắm lệch theo độ khó.

import { COURT, BALL, PLAYER, ACTIONS, FIXED_STEP, SERVE, BOT, BOT_LEVELS, useCourt } from '../config.js';
import { stepBall } from '../physics/ball.js';
import { reach, blockReach } from '../player/contact.js';
import { homePosition } from '../rules/game.js';

const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
const between = (min, max, random) => min + random() * (max - min);
const halfW = () => COURT.width / 2;
const halfL = () => COURT.length / 2;
const depthScale = () => COURT.length / 12; // các khoảng cách chuẩn tính cho sân 2v2
const TIME_TO_PEAK = PLAYER.jumpSpeed / PLAYER.gravity;

// Đường bóng từ giờ tới lúc chạm sân
function forecast(ball) {
  const copy = { ...ball };
  const path = [];
  let apex = copy.y;
  for (let time = FIXED_STEP; time < 8 && copy.active && !copy.grounded; time += FIXED_STEP) {
    stepBall(copy, FIXED_STEP);
    apex = Math.max(apex, copy.y);
    path.push({ x: copy.x, y: copy.y, z: copy.z, vy: copy.vy, time });
  }
  const landing = path.at(-1) ?? { x: ball.x, y: ball.y, z: ball.z, time: 0 };
  return {
    apex,
    landing,
    inBounds: Math.abs(landing.x) <= halfW() + BALL.lineTolerance && Math.abs(landing.z) <= halfL() + BALL.lineTolerance,
    // Lúc bóng đi xuống tới độ cao này
    at: (height) => path.find((p) => !(p.vy > 0) && p.y <= height) ?? landing,
  };
}

// Chỗ trống nhất bên sân đối phương
function openSpot(game, team, random) {
  const opponents = game.players.filter((p) => p.team !== team);
  let best;
  for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) {
    for (const depth of [halfL() * 0.27, halfL() * 0.5, halfL() * 0.73, halfL() - 0.7]) {
      const spot = { x: x * halfW(), z: -team * depth };
      const room = Math.min(...opponents.map((p) => Math.hypot(p.x - spot.x, p.z - spot.z)));
      const score = room + random() * 1.2;
      if (!best || score > best.score) best = { ...spot, score };
    }
  }
  return best;
}

function spread(target, radius, random) {
  const angle = random() * Math.PI * 2;
  const distance = radius * Math.sqrt(random());
  return { x: target.x + Math.cos(angle) * distance, z: target.z + Math.sin(angle) * distance };
}

// humanMate: đồng đội là người thật, bot phải nhường và chuyền theo vị trí của họ
export function createBot(id, level = 'normal', random = Math.random, { humanMate = false } = {}) {
  let team = 1; // đọc từ trận đấu ở mỗi bước
  let solo = false; // 1 đấu 1: tự đỡ, tự chuyền, tự đập
  const mateId = id ^ 1;
  const skill = BOT_LEVELS[level];
  let plan = null; // quyết định cho đường bóng hiện tại
  let key = '';
  let serve = null;

  // Số lần đội mình đã chạm trong pha này
  function teamTouches(game) {
    const { rally } = game.match;
    return !rally.serving && rally.lastTeam === team ? rally.touches : 0;
  }

  // Bóng đổi đường bay thì quyết định lại
  function replan(game, flight) {
    const next = `${game.ball.vx.toFixed(3)}|${game.ball.vz.toFixed(3)}|${teamTouches(game)}`;
    if (next === key) return;
    key = next;

    const touches = Math.min(teamTouches(game), 2);
    const mate = solo ? null : game.players[mateId];
    let aim;
    if (solo && touches < 2) {
      // Tự đưa bóng lên gần lưới, ít phải chạy
      const x = clamp(flight.landing.x * 0.6, halfW() - 0.7);
      const depth = touches === 0 ? BOT.setterDepth : BOT.attackDepth;
      aim = spread({ x, z: team * depth }, skill.aimError * 0.4, random);
    } else if (touches === 0) {
      // Đỡ lên vị trí chuyền gần lưới
      const x = humanMate ? clamp(mate.x * 0.7, 1.8) : 0;
      aim = spread({ x, z: team * BOT.setterDepth }, skill.aimError * 0.5, random);
    } else if (touches === 1) {
      // Chuyền cho đồng đội đập
      aim = spread({ x: clamp(mate.x, halfW() - 0.7), z: team * BOT.attackDepth }, skill.aimError * 0.5, random);
    } else {
      aim = spread(openSpot(game, team, random), skill.aimError, random);
    }

    const distance = (p) => Math.hypot(p.x - flight.landing.x, p.z - flight.landing.z);
    plan = {
      aim,
      delay: skill.reactionTime,
      offset: spread({ x: 0, z: 0 }, skill.positionError, random),
      miss: random() < skill.missChance,
      attack: random() < skill.attackChance,
      tip: random() < skill.tipChance,
      closest: solo || distance(game.players[id]) < distance(mate) ||
        (distance(game.players[id]) === distance(mate) && id < mateId),
      pressed: false,
      jumped: false,
      apex: flight.apex,
      block: random() < skill.blockChance,
      dive: random() < skill.diveChance,
      high: flight.apex > ACTIONS.set.zone.height + 0.4,
      attackable: flight.apex > BOT.spikeHeight + 0.2 && Math.abs(flight.at(BOT.spikeHeight).z) < BOT.maxAttackDepth,
    };
  }

  // Ai trong đội lấy quả này
  function isMine(game, flight) {
    const { rally } = game.match;
    if (rally.serving && game.match.servingTeam === team) return false;
    if (solo) return true;
    // Luật: không chạm hai lần liên tiếp
    if (teamTouches(game) > 0) return rally.lastPlayer !== id;
    if (!humanMate) return plan.closest;

    // Đồng đội là người chơi thật: bóng trong tầm của họ thì nhường
    const distance = (p) => Math.hypot(p.x - flight.landing.x, p.z - flight.landing.z);
    const theirs = distance(game.players[mateId]);
    return theirs > BOT.yieldRadius && distance(game.players[id]) < theirs + 1;
  }

  function moveTo(command, player, target) {
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.1) return distance;
    const strength = Math.min(1, distance * 3); // gần tới thì chậm lại
    command.moveX = (dx / distance) * strength;
    command.moveZ = (dz / distance) * strength;
    command.sprint = distance > 1.5;
    return distance;
  }

  // Chỗ đứng để điểm chạm nằm ngay trước mặt, quay về hướng định đánh
  function behind(spot, aim, forward, offset = { x: 0, z: 0 }) {
    const length = Math.hypot(aim.x - spot.x, aim.z - spot.z) || 1;
    return {
      x: spot.x - ((aim.x - spot.x) / length) * forward + offset.x,
      z: spot.z - ((aim.z - spot.z) / length) * forward + offset.z,
    };
  }

  function press(command, player, game, type, action) {
    if (plan.pressed || plan.miss || reach(player, game.ball, type) === null) return;
    plan.pressed = true;
    command.action = action;
  }

  // Bóng quá xa để chạy tới kịp thì lao người
  function tryDive(command, player, flight) {
    const spot = flight.at(0.6);
    const dx = spot.x - player.x;
    const dz = spot.z - player.z;
    const distance = Math.hypot(dx, dz);
    const runnable = 0.8 + PLAYER.runSpeed * Math.max(0, spot.time - 0.1);
    if (!plan.dive || plan.miss || spot.time > 0.42 || distance <= runnable || distance > 3.2) return false;
    command.moveX = dx / distance;
    command.moveZ = dz / distance;
    command.action = 'special';
    plan.pressed = true;
    return true;
  }

  // Đối phương sắp đập sát lưới: một người lên chắn. Trả về true nếu bot nhận việc này
  function tryBlock(command, player, game, flight) {
    const { rally } = game.match;
    if (rally.serving || rally.lastTeam === team || rally.touches !== 2 || !plan.block) return false;
    const attack = flight.at(Math.min(BOT.spikeHeight, plan.apex - 0.1));
    if (Math.abs(attack.z) > BOT.blockRange) return false;
    // Người đứng gần đường tấn công hơn sẽ chắn
    if (!solo && player.y === 0) {
      const mine = Math.abs(player.x - attack.x);
      const theirs = Math.abs(game.players[mateId].x - attack.x);
      if (humanMate || mine > theirs || (mine === theirs && id > mateId)) return false;
    }

    command.aimX = attack.x;
    command.aimZ = -team * 3;
    if (player.y > 0) {
      if (!player.action) command.action = 'special';
      return true;
    }
    const distance = moveTo(command, player, { x: attack.x, z: team * BOT.blockDepth });
    // Nhảy theo người đập
    const attacker = game.players.find((p) => p.team !== team && p.y > 0.25);
    if (attacker && distance < 0.7 && !plan.jumped) {
      plan.jumped = true;
      command.jump = true;
    }
    return true;
  }

  // Đỡ hoặc chuyền khi đứng dưới đất
  function playGrounded(command, player, game, flight, type) {
    const zone = ACTIONS[type].zone;
    const offset = type === 'receive' ? plan.offset : { x: 0, z: 0 };
    if (type === 'receive' && tryDive(command, player, flight)) return;
    moveTo(command, player, behind(flight.at(zone.height), plan.aim, zone.forward, offset));
    if (game.ball.vy < 0) press(command, player, game, type, type === 'set' ? 'set' : 'hit');
  }

  // Chạy tới, canh nhảy rồi đập hoặc đẩy nhẹ
  function playAttack(command, player, game, flight, tip) {
    const type = tip ? 'tip' : 'spike';
    const contact = flight.at(Math.min(BOT.spikeHeight, plan.apex - 0.1));
    const offset = { x: plan.offset.x * 0.3, z: plan.offset.z * 0.3 };
    const spot = behind(contact, plan.aim, ACTIONS[type].zone.forward, offset);

    if (player.y > 0 || player.vy > 0) {
      press(command, player, game, type, tip ? 'set' : 'hit');
      return;
    }
    moveTo(command, player, spot);
    // Chỗ sẽ tới nếu bật nhảy ngay bây giờ
    const drift = PLAYER.jumpCarry * contact.time;
    const miss = Math.hypot(player.x + player.vx * drift - spot.x, player.z + player.vz * drift - spot.z);
    const falling = contact.time <= TIME_TO_PEAK + 0.03;
    if (!plan.jumped && falling && miss < 0.55 && contact.time > 0.15) {
      plan.jumped = true;
      command.jump = true;
    } else if (falling && !plan.jumped && game.ball.vy < 0) {
      press(command, player, game, 'receive', 'hit'); // không kịp nhảy thì đỡ qua
    }
  }

  function serveCommand(command, player, game) {
    if (game.phase === 'serve') {
      if (!serve) {
        serve = {
          wait: BOT.serveWait,
          jump: random() < skill.jumpServeChance,
          aim: spread(openSpot(game, team, random), skill.aimError, random),
        };
      }
      serve.wait -= FIXED_STEP;
      command.aimX = serve.aim.x;
      command.aimZ = serve.aim.z;
      if (serve.wait <= 0) command.action = serve.jump ? 'set' : 'hit';
      return;
    }
    // Đã tung bóng để nhảy phát
    if (!serve?.jump) return;
    if (!plan) plan = { aim: serve.aim, offset: { x: 0, z: 0 }, miss: false, pressed: false, jumped: false, apex: SERVE.tossApex };
    command.aimX = serve.aim.x;
    command.aimZ = serve.aim.z;
    playAttack(command, player, game, forecast(game.ball), false);
  }

  return function bot(game) {
    useCourt(game.mode);
    const player = game.players[id];
    team = player.team;
    solo = game.match.solo;
    const command = { moveX: 0, moveZ: 0, sprint: false, jump: false, action: null, aimX: 0, aimZ: -team * 3 };

    const serving = game.phase === 'serve' || (game.phase === 'rally' && game.serve && !game.serve.hit);
    if (serving) {
      key = '';
      if (game.serverId === id) serveCommand(command, player, game);
      else {
        plan = null;
        serve = null;
      }
      return command;
    }
    serve = null;
    if (game.phase !== 'rally' || !game.ball.active || game.ball.grounded) {
      plan = null;
      key = '';
      return command;
    }

    const flight = forecast(game.ball);
    replan(game, flight);
    command.aimX = plan.aim.x;
    command.aimZ = plan.aim.z;
    plan.delay -= FIXED_STEP;

    if (player.y > 0 && !player.action && blockReach(player, game.ball) !== null) command.action = 'special';

    const touches = teamTouches(game);
    const mine = touches < 3 && isMine(game, flight);
    const reachable = flight.at(ACTIONS.receive.zone.height).z * team > 0;
    // Quả của đối phương rơi ngoài thì bỏ; quả của đội mình thì vẫn phải cứu
    const playable = reachable && (touches > 0 || flight.inBounds);

    if (mine && playable) {
      if (plan.delay > 0) return command;
      if (touches === 2 && plan.attack && plan.attackable) playAttack(command, player, game, flight, plan.tip);
      else if (touches === 1 && plan.high) playGrounded(command, player, game, flight, 'set');
      else playGrounded(command, player, game, flight, 'receive');
      return command;
    }

    if (tryBlock(command, player, game, flight)) return command;

    // Không giữ bóng: vào vị trí cho pha tiếp theo
    const side = solo ? 0 : id % 2 === 0 ? 1 : -1;
    const defense = team * BOT.defenseDepth * depthScale();
    let target = { x: 1.4 * side, z: defense };
    if (flight.landing.z * team > 0) {
      if (touches === 0 && flight.inBounds) target = { x: 0.8 * side, z: team * BOT.setterDepth };
      else if (touches === 1) target = { x: 1.8 * side, z: team * 2.6 }; // lấy đà chờ chuyền
    } else if (game.match.rally.serving && game.match.servingTeam === team) {
      target = homePosition(game, id);
      if (game.serverId === id) target = { x: 1.4 * side, z: defense };
    }
    moveTo(command, player, target);
    return command;
  };
}
