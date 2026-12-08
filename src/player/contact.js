// Chạm bóng: vùng tiếp xúc, thời điểm, chất lượng và đường bóng đi ra.
// Không phụ thuộc Three.js. Bot sau này dùng chung qua command.action.
//
// command.action: 'hit' (chuột trái) | 'set' (phím E) | 'special' (chuột phải) | null
//   dưới đất:  hit = đỡ,  set = chuyền,   special = lao cứu
//   trên không: hit = đập, set = chuyền (jumpSet) hoặc đẩy nhẹ, special = chắn

import { COURT, BALL, HIT, ACTIONS, PLAYER, BLOCK, SERVE, DIVE, SET } from '../config.js';
import { launchBall, launchSpun, velocityToReach, heightAtNet } from '../physics/ball.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

const isAirborne = (player) => player.y > 0 || player.vy > 0;

// Khoảng cách chuẩn hóa từ bóng tới điểm đánh đẹp nhất; null nếu ngoài tầm
export function reach(player, ball, type) {
  const zone = ACTIONS[type].zone;
  // Không với sang quá lưới
  if (ball.z * player.team < -zone.overNet) return null;

  const centerX = player.x + Math.sin(player.facing) * zone.forward;
  const centerZ = player.z + Math.cos(player.facing) * zone.forward;
  const flat = Math.hypot(ball.x - centerX, ball.z - centerZ);
  const height = ball.y - player.y;
  if (flat > zone.radius || height < zone.minY || height > zone.maxY) return null;

  const span = height < zone.height ? zone.height - zone.minY : zone.maxY - zone.height;
  return Math.hypot(flat / zone.radius, (height - zone.height) / span);
}

// Vị trí bóng so với hai tay chắn: 0 = ngay giữa, 1 = mép; null = không chạm được
export function blockReach(player, ball) {
  const depth = player.z * player.team;
  const ahead = ball.z * player.team; // âm: bóng còn ở sân đối phương
  const coming = ball.vz * player.team > 1;
  if (!coming || depth > BLOCK.maxDepth || player.y < 0.15) return null;
  if (ahead < -BLOCK.ballBefore || ahead > BLOCK.ballAfter) return null;

  const low = Math.max(COURT.netHeight, player.y + BLOCK.handLow);
  const high = player.y + BLOCK.handHigh;
  const side = Math.abs(ball.x - player.x);
  if (side > BLOCK.halfWidth || ball.y < low || ball.y > high) return null;

  const middle = (low + high) / 2;
  return Math.max(side / BLOCK.halfWidth, Math.abs(ball.y - middle) / ((high - low) / 2));
}

// Chắn đưa bóng về điểm ngắm bên sân đối phương: trúng giữa tay thì dội mạnh,
// lệch thì đi chậm và lạc hơn; chỉ khi bóng sượt đầu ngón tay mới bật ra sau lưng
function block(player, ball, distance, command, random) {
  const { team } = player;
  const above = Math.max(ball.y, COURT.netHeight + BALL.radius + 0.02);

  if (ball.y > player.y + BLOCK.handHigh - BLOCK.fingertip) {
    launchBall(ball, { x: ball.x, y: above, z: ball.z }, {
      x: (ball.x - player.x) * 4 + (random() - 0.5) * 2,
      y: 3 + random() * 2,
      z: team * (1.5 + random() * 2),
    });
    return { quality: 0.4, style: 'fingertip' };
  }

  const clean = distance <= BLOCK.stuffSize;
  const from = { x: ball.x, y: above, z: -team * Math.max(0.16, -team * ball.z) };
  // Ngắm về sân mình thì coi như bỏ sát lưới bên kia
  const depth = clamp(-team * command.aimZ, 0.8, COURT.length / 2 - 0.3);
  const steer = command.variants ? command.moveX * BLOCK.steer : 0;
  const widest = Math.min(COURT.width / 2 - 0.25, Math.abs(from.x) + depth * BLOCK.maxAngle);
  let x = clamp(command.aimX + steer, -widest, widest);
  x = clamp(x, from.x - depth * BLOCK.maxAngle, from.x + depth * BLOCK.maxAngle);

  const spread = (clean ? 0.2 : 1) * Math.sqrt(random());
  const angle = random() * Math.PI * 2;
  const dx = x + Math.cos(angle) * spread - from.x;
  const dz = -team * Math.max(0.6, depth + Math.sin(angle) * spread) - from.z;
  const time = Math.max(0.25, Math.hypot(dx, dz) / (clean ? BLOCK.stuffSpeed : BLOCK.softSpeed));
  launchBall(ball, from, {
    x: dx / time,
    y: (BALL.radius - from.y + 0.5 * BALL.gravity * time * time) / time,
    z: dz / time,
  });
  return { quality: clean ? 1 : 0.65, style: null };
}

// Chất lượng 0..1 và yếu tố kéo nó xuống nhiều nhất
export function rate(player, ball, type, distance, delay) {
  const factors = {
    position: 1 - 0.7 * clamp((distance - HIT.sweetSpot) / (1 - HIT.sweetSpot)),
    timing: clamp(1 - (delay - HIT.idealDelay) * 2.5, 0.5, 1),
    moving: 1,
    power: 1,
  };
  if (!isAirborne(player) && type !== 'dive') {
    factors.moving = 1 - 0.3 * clamp(Math.hypot(player.vx, player.vz) / PLAYER.runSpeed);
  }
  if (type === 'receive' || type === 'dive') {
    const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
    factors.power = 1 - 0.3 * clamp((speed - 8) / 12);
  }
  const quality = Object.values(factors).reduce((a, b) => a * b, 1);
  const [worst, value] = Object.entries(factors).sort((a, b) => a[1] - b[1])[0];
  return { quality, reason: value < 0.9 ? worst : null };
}

// Lệch điểm ngắm ngẫu nhiên trong vòng tròn, càng kém càng lệch
function scatter(target, type, quality, random) {
  const { baseError, qualityError } = ACTIONS[type];
  const radius = (baseError + qualityError * (1 - quality)) * Math.sqrt(random());
  const angle = random() * Math.PI * 2;
  return { x: target.x + Math.cos(angle) * radius, z: target.z + Math.sin(angle) * radius };
}

// Đường bóng không đi ngang lưới, hoặc đi qua phía trên mép lưới
function clearsNet(from, velocity, flightTime) {
  const toNet = -from.z / velocity.z;
  if (!(toNet > 0 && toNet < flightTime)) return true;
  // Bóng bay càng chéo (so với phương ngang) thì càng cần cao hơn để mép lưới không quệt
  const slope = (velocity.y - BALL.gravity * toNet) / velocity.z;
  const margin = (BALL.radius + 0.02) * Math.hypot(1, slope);
  return heightAtNet(from, velocity) > COURT.netHeight + margin;
}

// Đập: bay thẳng và nhanh nhất có thể mà vẫn qua mép lưới.
// Chạm bóng thấp hoặc xa lưới thì buộc phải đánh vòng và chậm, hoặc vướng lưới.
export function spikeVelocity(from, target, quality, boost = 1, top = null) {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const distance = Math.max(0.5, Math.hypot(dx, dz));
  const fastest = top ?? (HIT.spikeMinSpeed + (HIT.spikeMaxSpeed - HIT.spikeMinSpeed) * quality) * boost;

  let velocity;
  for (let speed = fastest; speed >= HIT.spikeLobSpeed - 0.01; speed -= 0.5) {
    const time = distance / speed;
    velocity = {
      x: dx / time,
      y: (BALL.radius - from.y + 0.5 * BALL.gravity * time * time) / time,
      z: dz / time,
    };
    if (clearsNet(from, velocity, time)) return velocity;
  }
  // Sát lưới mà bỏ nhỏ: đường thẳng không qua được thì đánh vồng lên
  for (let apex = from.y + 0.1; apex <= from.y + 4; apex += 0.2) {
    const lob = velocityToReach(from, target, Math.max(apex, COURT.netHeight + 0.4));
    if (clearsNet(from, lob, distance / Math.hypot(lob.x, lob.z))) return lob;
  }
  return velocity;
}

// Chuyền có tích lực: ngắm gần thì bổng thêm, ngắm xa thì đi thấp và nhanh
function setApex(from, target, quality, charge) {
  const normal = Math.max(from.y + 0.8, 3.5 + 0.7 * quality);
  const far = clamp((Math.hypot(target.x - from.x, target.z - from.z) - 2) / 3);
  const high = normal + charge * SET.lift;
  const fast = normal + (Math.max(from.y + 0.3, COURT.netHeight + 0.5) - normal) * charge;
  return high + (fast - high) * far;
}

function outgoing(type, from, target, quality, charge, lift) {
  const apex = {
    receive: Math.max(from.y + 1.2, 3 + quality),
    set: setApex(from, target, quality, charge),
    tip: Math.max(from.y + 0.25, COURT.netHeight + 0.6),
    dive: Math.max(from.y + 1.5, 3.4),
  }[type];
  return velocityToReach(from, target, apex + lift);
}

// Cú đập: phím giữ lúc chạm đổi kiểu đánh. Trả về tên kiểu (hoặc null)
function spike(player, ball, from, command, quality, random) {
  const side = command.variants ? command.moveX : 0;
  const forward = command.variants ? -player.team * command.moveZ : 0;
  const power = forward > 0.3;
  const chip = forward < -0.3;
  const curve = Math.abs(side) > 0.3 ? Math.sign(side) * HIT.curve : 0;
  const dash = player.dashing && !chip;

  const aim = { x: command.aimX, z: command.aimZ };
  const target = scatter(aim, 'spike', power ? quality - 0.25 : quality, random);
  const boost = (power ? HIT.powerBoost : 1) * (dash ? HIT.dashBoost : 1);
  const velocity = spikeVelocity(from, target, quality, boost, chip ? HIT.chipSpeed : null);
  launchSpun(ball, from, velocity, { ax: curve });
  return chip ? 'chip' : curve ? 'curve' : power ? 'power' : dash ? 'dash' : null;
}

// Lao theo phím đang giữ; không giữ phím nào thì lao về điểm ngắm
function startDive(player, command) {
  let x = command.moveX ?? 0;
  let z = command.moveZ ?? 0;
  if (Math.hypot(x, z) < 0.1) {
    x = command.aimX - player.x;
    z = command.aimZ - player.z;
  }
  const length = Math.hypot(x, z) || 1;
  const weak = player.stamina < DIVE.staminaCost;
  player.stamina = Math.max(0, player.stamina - DIVE.staminaCost);
  player.dive = { x: x / length, z: z / length, time: 0, weak };
  player.facing = Math.atan2(x, z);
}

// Gọi mỗi bước, sau updatePlayer. Trả về sự kiện hoặc null:
//   { type, hit: true, quality, reason, at }  chạm được bóng tại điểm at
//   { type, hit: false }                  vung hụt
// serving: người phát đang tự đánh quả tung của mình, đứng dưới đất cũng vung tay đập được
// lift: nâng thêm quả đưa lên bên sân mình (1 đấu 1)
export function updateContact(player, ball, command, dt, random = Math.random, { serving = false, lift = 0 } = {}) {
  player.cooldown = Math.max(0, player.cooldown - dt);

  // Nhớ lệnh một chút để bấm sớm lúc đang hồi phục không bị mất
  if (command.action) {
    const { action, charge = 0, jumpSet = false } = command;
    player.pending = { action, charge, jumpSet, time: HIT.bufferTime };
  }
  else if (player.pending && (player.pending.time -= dt) <= 0) player.pending = null;

  if (player.pending && !player.action && !player.dive && player.cooldown === 0) {
    const types = serving ? { hit: 'spike' }
      : isAirborne(player)
      ? { hit: 'spike', set: player.pending.jumpSet ? 'set' : 'tip', special: 'block' }
      : { hit: 'receive', set: 'set', special: 'dive' };
    const type = types[player.pending.action];
    if (!type) {
      player.pending = null;
      return null;
    }
    player.action = { type, time: 0, done: false, charge: player.pending.charge };
    player.pending = null;
    if (type === 'dive') startDive(player, command);
  }

  const action = player.action;
  if (!action) return null;
  const { type } = action;
  const spec = ACTIONS[type];
  action.time += dt;

  // Đã chạm: chỉ còn giữ tư thế cho hết động tác
  if (action.done) {
    if (action.time >= HIT.followThrough) player.action = null;
    return null;
  }

  const landed = !serving && (type === 'spike' || type === 'tip' || type === 'block') && !isAirborne(player);
  const playable = ball.active && !ball.grounded;

  if (type === 'block') {
    const distance = playable ? blockReach(player, ball) : null;
    if (distance !== null) {
      const at = { x: ball.x, y: ball.y, z: ball.z };
      const { quality, style } = block(player, ball, distance, command, random);
      player.action = { type, time: 0, done: true };
      player.cooldown = spec.recovery;
      return { type, hit: true, quality, reason: null, style, at };
    }
  }

  const distance = playable && type !== 'block' ? reach(player, ball, type) : null;
  if (distance !== null) {
    // Chờ tới lúc bóng gần điểm đẹp nhất rồi mới chạm
    const next = reach(player, {
      x: ball.x + ball.vx * dt,
      y: ball.y + ball.vy * dt,
      z: ball.z + ball.vz * dt,
    }, type);
    if (distance <= HIT.sweetSpot || next === null || next >= distance) {
      let { quality, reason } = rate(player, ball, type, distance, action.time - dt);
      if (type === 'dive' && player.dive?.weak) {
        quality *= DIVE.weakScale;
        reason = 'stamina';
      }
      const from = { x: ball.x, y: ball.y, z: ball.z };
      let style = null;
      if (type === 'spike') {
        style = spike(player, ball, from, command, quality, random);
      } else {
        const target = scatter({ x: command.aimX, z: command.aimZ }, type, quality, random);
        const own = type !== 'tip' && target.z * player.team > 0;
        launchBall(ball, from, outgoing(type, from, target, quality, action.charge, own ? lift : 0));
      }
      player.action = { type, time: 0, done: true };
      player.cooldown = spec.recovery;
      return { type, hit: true, quality, reason, style, at: from };
    }
  }

  if (action.time >= (serving ? SERVE.swingWindow : spec.window) || landed) {
    player.action = null;
    player.cooldown = HIT.missRecovery;
    return { type, hit: false };
  }
  return null;
}
