// Đổi trạng thái của máy chủ sang góc nhìn của một người chơi, để phần vẽ và hud
// dùng y như khi chơi offline: mình luôn là người số 0, đội mình luôn ở phía z dương.
// Không phụ thuộc Three.js.

// order[i] = số thứ tự trên máy chủ của người đứng ở vị trí i trong góc nhìn của mình
export function viewOrder(teams, you) {
  const mine = teams[you];
  const mates = teams.map((_, id) => id).filter((id) => id !== you && teams[id] === mine);
  const rivals = teams.map((_, id) => id).filter((id) => teams[id] !== mine);
  return [you, ...mates, ...rivals];
}

const point = (p, s) => p && { ...p, x: p.x * s, z: p.z * s };
const byTeam = (value, s) => (s === 1 ? { ...value } : { 1: value[-1], '-1': value[1] });

function player(p, s) {
  return {
    ...p,
    team: p.team * s,
    x: p.x * s,
    z: p.z * s,
    vx: p.vx * s,
    vz: p.vz * s,
    facing: s === 1 ? p.facing : p.facing + Math.PI,
    dive: p.dive && { ...p.dive, x: p.dive.x * s, z: p.dive.z * s },
  };
}

function ball(b, s) {
  return {
    ...b,
    x: b.x * s,
    z: b.z * s,
    vx: b.vx * s,
    vz: b.vz * s,
    spin: b.spin && { ...b.spin, ax: b.spin.ax * s, float: b.spin.float * s },
  };
}

// s = 1: mình thuộc đội z dương; -1: phải xoay sân nửa vòng
export function localState(state, you) {
  const teams = state.players.map((p) => p.team);
  const order = viewOrder(teams, you);
  const s = teams[you];
  const index = (id) => (id === null || id === undefined ? id : order.indexOf(id));
  const { match } = state;
  return {
    ...state,
    players: order.map((id) => player(state.players[id], s)),
    ball: ball(state.ball, s),
    serverId: index(state.serverId),
    setWinner: state.setWinner && state.setWinner * s,
    match: {
      ...match,
      score: byTeam(match.score, s),
      sets: byTeam(match.sets, s),
      servingTeam: match.servingTeam * s,
      winner: match.winner && match.winner * s,
      rally: match.rally && {
        ...match.rally,
        serverId: index(match.rally.serverId),
        lastPlayer: index(match.rally.lastPlayer),
        lastTeam: match.rally.lastTeam * s,
      },
    },
  };
}

export function localEvent(event, teams, you) {
  const order = viewOrder(teams, you);
  const s = teams[you];
  const copy = { ...event };
  if (copy.id !== undefined) copy.id = order.indexOf(copy.id);
  if (copy.at) copy.at = point(copy.at, s);
  if (copy.winner) copy.winner *= s;
  if (copy.setWinner) copy.setWinner *= s;
  if (copy.matchWinner) copy.matchWinner *= s;
  if (copy.event?.x !== undefined) copy.event = point(copy.event, s);
  return copy;
}

// Lệnh của mình (theo góc nhìn của mình) đổi về tọa độ sân của máy chủ
export function worldCommand(command, team) {
  if (team === 1) return command;
  return {
    ...command,
    moveX: -command.moveX,
    moveZ: -command.moveZ,
    aimX: -command.aimX,
    aimZ: -command.aimZ,
  };
}
