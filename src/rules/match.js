// Luật và tỉ số. Chỉ ghi nhận chạm bóng và sự kiện của bóng, không điều khiển gì.
// Đội là 1 (phía z dương) hoặc -1. Người phát được chỉ bằng số thứ tự trong đội (0 hoặc 1).

import { MATCH } from '../config.js';

// solo: mỗi đội một người, được chạm liên tiếp
export function createMatch({
  servingTeam = 1, setsToWin = MATCH.setsToWin, pointsPerSet = MATCH.pointsPerSet, solo = false,
} = {}) {
  return {
    pointsPerSet,
    solo,
    setsToWin,
    score: { 1: 0, '-1': 0 },
    sets: { 1: 0, '-1': 0 },
    servingTeam,
    server: { 1: 0, '-1': 1 }, // đội giành quyền phát thì đổi người trước khi phát
    winner: null, // đội thắng trận
    rally: null,
  };
}

export function startRally(match, serverId) {
  match.rally = {
    serverId,
    lastTeam: match.servingTeam,
    lastPlayer: serverId,
    touches: 0, // số chạm của đội đang giữ bóng
    serving: true, // quả phát chưa qua lưới
    served: false, // người phát đã đánh bóng
    over: false,
  };
}

const fault = (team, reason) => ({ winner: -team, reason });

// Một người chạm bóng. Trả về { winner, reason } nếu phạm lỗi, ngược lại null.
export function onTouch(match, playerId, team, { block = false } = {}) {
  const rally = match.rally;
  if (block) {
    if (rally.serving) return end(rally, fault(team, 'Chắn quả phát'));
    // Chắn không tính vào 3 chạm, người chắn được chạm tiếp
    rally.lastTeam = team;
    rally.lastPlayer = playerId;
    rally.touches = 0;
    rally.blocked = true;
    return null;
  }
  rally.blocked = false;
  if (rally.serving) {
    // Chính cú phát không tính vào 3 chạm
    if (playerId === rally.serverId && !rally.served) {
      rally.served = true;
      return null;
    }
    if (team === match.servingTeam) {
      return end(rally, fault(team, match.solo ? 'Chạm quả phát hai lần' : 'Đồng đội chạm quả phát'));
    }
    rally.serving = false;
  }

  const sameTeam = team === rally.lastTeam && rally.touches > 0;
  const repeated = !match.solo && sameTeam && playerId === rally.lastPlayer;
  rally.touches = sameTeam ? rally.touches + 1 : 1;
  rally.lastTeam = team;
  rally.lastPlayer = playerId;

  if (repeated) return end(rally, fault(team, 'Một người chạm hai lần liên tiếp'));
  if (rally.touches > 3) return end(rally, fault(team, 'Chạm quá 3 lần'));
  return null;
}

// Sự kiện từ stepBall. Trả về { winner, reason } nếu hết lượt, ngược lại null.
export function onBallEvent(match, event) {
  const rally = match.rally;
  if (rally.over) return null;

  if (event.type === 'antenna') return end(rally, fault(rally.lastTeam, 'Chạm ăng-ten'));
  if (event.type === 'cross') {
    if (!event.legal) return end(rally, fault(rally.lastTeam, 'Bóng qua lưới ngoài vùng hợp lệ'));
    rally.serving = false;
    rally.touches = 0;
    rally.blocked = false;
    return null;
  }
  if (event.type === 'floor') {
    if (!event.inBounds) return end(rally, fault(rally.lastTeam, 'Ngoài sân'));
    const side = event.z >= 0 ? 1 : -1;
    let reason = 'Bóng chạm sân';
    if (side === rally.lastTeam && !rally.blocked) {
      // Hết lượt chạm (hoặc quả phát) mà không qua; còn lượt thì là đồng đội để rơi
      reason = rally.serving || rally.touches >= 3 ? 'Không đưa được bóng qua lưới' : 'Bóng rơi bên sân mình';
    }
    return end(rally, { winner: -side, reason });
  }
  return null;
}

function end(rally, result) {
  rally.over = true;
  return result;
}

// Cộng điểm và chuyển quyền phát. Trả về { setWinner, matchWinner }.
export function awardPoint(match, winner) {
  const { score, sets } = match;
  score[winner] += 1;
  if (winner !== match.servingTeam) {
    match.servingTeam = winner;
    match.server[winner] = 1 - match.server[winner];
  }

  const setWon = score[winner] >= match.pointsPerSet && score[winner] - score[-winner] >= MATCH.winBy;
  if (!setWon) return { setWinner: null, matchWinner: null };

  sets[winner] += 1;
  if (sets[winner] >= match.setsToWin) match.winner = winner;
  return { setWinner: winner, matchWinner: match.winner };
}

export function startNextSet(match) {
  match.score = { 1: 0, '-1': 0 };
}
