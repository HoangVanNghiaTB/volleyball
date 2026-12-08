// Chạm bóng: vùng tiếp xúc, thời điểm, chất lượng và đường bóng đi ra.
// Không phụ thuộc Three.js. Bot sau này dùng chung qua command.action.
//
// command.action: 'hit' (chuột trái) | 'set' (phím E) | 'special' (chuột phải) | null
//   dưới đất:  hit = đỡ,  set = chuyền,   special = lao cứu
//   trên không: hit = đập, set = đẩy nhẹ, special = chắn

import { COURT, BALL, HIT, ACTIONS, PLAYER, BLOCK } from '../config.js';
import { launchBall, velocityToReach, heightAtNet } from '../physics/ball.js';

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

// Chắn trúng giữa tay thì dội xuống sân đối phương, chạm mép thì bóng bật lên chậm
function block(player, ball, distance, random) {
  const { team } = player;
  const stuff = distance <= BLOCK.stuffSize;
  const from = {
    x: ball.x,
    y: Math.max(ball.y, COURT.netHeight + BALL.radius + 0.02),
    z: stuff ? -team * Math.max(0.16, -team * ball.z) : ball.z,
  };
  const side = (ball.x - player.x) * 4;
  const velocity = stuff
    ? { x: side, y: -1, z: -team * BLOCK.stuffSpeed }
    : { x: side + (random() - 0.5) * 2, y: 3 + random() * 2, z: team * (0.8 + random() * 2) };
  launchBall(ball, from, velocity);
  return stuff ? 1 : 0.5;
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
function spikeVelocity(from, target, quality) {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const distance = Math.max(0.5, Math.hypot(dx, dz));
  const fastest = HIT.spikeMinSpeed + (HIT.spikeMaxSpeed - HIT.spikeMinSpeed) * quality;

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

function outgoing(type, from, target, quality) {
  if (type === 'spike') return spikeVelocity(from, target, quality);
  const apex = {
    receive: Math.max(from.y + 1.2, 3 + quality),
    set: Math.max(from.y + 0.8, 3.5 + 0.7 * quality),
    tip: Math.max(from.y + 0.25, COURT.netHeight + 0.6),
    dive: Math.max(from.y + 1.5, 3.4),
  }[type];
  return velocityToReach(from, target, apex);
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
  player.dive = { x: x / length, z: z / length, time: 0 };
  player.facing = Math.atan2(x, z);
}

// Gọi mỗi bước, sau updatePlayer. Trả về sự kiện hoặc null:
//   { type, hit: true, quality, reason, at }  chạm được bóng tại điểm at
//   { type, hit: false }                  vung hụt
export function updateContact(player, ball, command, dt, random = Math.random) {
  player.cooldown = Math.max(0, player.cooldown - dt);

  // Nhớ lệnh một chút để bấm sớm lúc đang hồi phục không bị mất
  if (command.action) player.pending = { action: command.action, time: HIT.bufferTime };
  else if (player.pending && (player.pending.time -= dt) <= 0) player.pending = null;

  if (player.pending && !player.action && !player.dive && player.cooldown === 0) {
    const types = isAirborne(player)
      ? { hit: 'spike', set: 'tip', special: 'block' }
      : { hit: 'receive', set: 'set', special: 'dive' };
    const type = types[player.pending.action];
    player.action = { type, time: 0, done: false };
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

  const landed = (type === 'spike' || type === 'tip' || type === 'block') && !isAirborne(player);
  const playable = ball.active && !ball.grounded;

  if (type === 'block') {
    const distance = playable ? blockReach(player, ball) : null;
    if (distance !== null) {
      const at = { x: ball.x, y: ball.y, z: ball.z };
      const quality = block(player, ball, distance, random);
      player.action = { type, time: 0, done: true };
      player.cooldown = spec.recovery;
      return { type, hit: true, quality, reason: null, at };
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
      const { quality, reason } = rate(player, ball, type, distance, action.time - dt);
      const from = { x: ball.x, y: ball.y, z: ball.z };
      const target = scatter({ x: command.aimX, z: command.aimZ }, type, quality, random);
      launchBall(ball, from, outgoing(type, from, target, quality));
      player.action = { type, time: 0, done: true };
      player.cooldown = spec.recovery;
      return { type, hit: true, quality, reason, at: from };
    }
  }

  if (action.time >= spec.window || landed) {
    player.action = null;
    player.cooldown = HIT.missRecovery;
    return { type, hit: false };
  }
  return null;
}
