// Các cách đưa bóng vào sân để tập và thử vật lý (giai đoạn 2).
// Giai đoạn 3-4 thay bằng đỡ, đập và phát bóng thật.

import { COURT, BALL } from '../config.js';
import { launchBall, velocityToReach, heightAtNet } from './ball.js';

const between = (min, max, random) => min + random() * (max - min);

// Tung bóng từ trên đầu nhân vật tới điểm ngắm theo đường vòng cung
export function toss(ball, player, aim) {
  const from = { x: player.x, y: player.y + 2, z: player.z };
  launchBall(ball, from, velocityToReach(from, aim, COURT.netHeight + 1.5));
}

// Bóng từ sân đối phương đưa sang một chỗ ngẫu nhiên bên mình
export function feed(ball, team = 1, random = Math.random) {
  const halfW = COURT.width / 2;
  const halfL = COURT.length / 2;
  const from = {
    x: between(-halfW + 0.5, halfW - 0.5, random),
    y: 2,
    z: -team * between(halfL - 2, halfL, random),
  };
  const target = {
    x: between(-halfW + 0.3, halfW - 0.3, random),
    z: team * between(1, halfL - 0.3, random),
  };

  // Nâng đỉnh vòng cung cho tới khi bóng qua mép lưới an toàn
  let apex = between(3.8, 4.6, random);
  let velocity = velocityToReach(from, target, apex);
  while (heightAtNet(from, velocity) < COURT.netHeight + BALL.radius + 0.25) {
    apex += 0.2;
    velocity = velocityToReach(from, target, apex);
  }
  launchBall(ball, from, velocity);
}

// Quả chuyền sẵn để tập đập: bay từ bên cạnh lên cao, rơi sát lưới trước mặt
export function setUp(ball, player, random = Math.random) {
  const halfW = COURT.width / 2;
  const x = Math.max(-halfW + 0.4, Math.min(halfW - 0.4, player.x));
  const from = { x: x > 0 ? x - 2 : x + 2, y: 2, z: player.team * 1.2 };
  const target = { x, z: player.team * between(0.9, 1.4, random) };
  launchBall(ball, from, velocityToReach(from, target, between(4.1, 4.4, random)));
}
