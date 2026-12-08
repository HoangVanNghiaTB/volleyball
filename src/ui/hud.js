// Bảng điểm và dòng hướng dẫn theo tình huống
import { DRILLS, drillProgress } from '../training/drills.js';

// Gợi ý cho người mới, theo việc người chơi nên làm lúc này
function rallyTip(game) {
  const { rally } = game.match;
  const mine = !rally.serving && rally.lastTeam === 1 ? rally.touches : 0;
  if (mine === 0) {
    if (rally.lastTeam === 1) return rally.serving ? '' : 'Đối thủ chạm bóng thì lùi về thủ';
    return 'Bóng sang: chạy tới vòng trắng, chuột trái để đỡ';
  }
  if (rally.lastPlayer === 0) return mine < 3 ? 'Chạy lên lưới, chờ đồng đội chuyền' : '';
  if (mine === 1) return 'E: chuyền cho đồng đội đập';
  return mine === 2 ? 'Space để nhảy, rồi chuột trái để đập' : '';
}

function matchStatus(game, hints) {
  const { match, phase } = game;
  if (phase === 'serve') {
    if (game.serverId === 0) return 'Bạn phát — chuột trái: phát cao tay · E: tung để nhảy phát';
    return match.servingTeam === 1 ? 'Đồng đội phát' : 'Đối thủ phát';
  }
  if (phase !== 'rally') return '';
  if (game.serve?.style === 'jump' && !game.serve.hit && game.serverId === 0) {
    return 'Space để nhảy, rồi chuột trái để đập';
  }
  const { rally } = match;
  const count = !rally.serving && rally.touches > 0
    ? `${rally.lastTeam === 1 ? 'Đội bạn' : 'Đối thủ'}: chạm ${rally.touches}/3`
    : '';
  const tip = hints ? rallyTip(game) : '';
  return [count, tip].filter(Boolean).join(' · ');
}

export function createHud(root) {
  const find = (name) => root.querySelector(`[data-hud="${name}"]`);
  const board = find('board');
  const scores = { 1: find('score-a'), '-1': find('score-b') };
  const serving = { 1: find('serve-a'), '-1': find('serve-b') };
  const sets = find('sets');
  const status = find('status');
  const tip = find('tip');
  let last = '';

  return {
    // drill: đang luyện tập; ngược lại là trận đấu
    update(game, drill, hints) {
      const { match } = game;
      const text = drill
        ? `${DRILLS[drill.type].title}${drill.type === 'free' ? '' : ` — ${drillProgress(drill)}`}`
        : matchStatus(game, hints);
      const extra = drill ? DRILLS[drill.type].tip : '';
      const key = [!drill, match.score[1], match.score[-1], match.servingTeam, match.sets[1], match.sets[-1], text, extra].join();
      if (key === last) return; // chỉ đụng tới trang khi có thay đổi
      last = key;

      board.hidden = Boolean(drill);
      for (const team of [1, -1]) {
        scores[team].textContent = match.score[team];
        serving[team].style.visibility = match.servingTeam === team ? 'visible' : 'hidden';
      }
      sets.textContent = match.setsToWin > 1 ? `Set ${match.sets[1]} – ${match.sets[-1]}` : '';
      status.textContent = text;
      tip.textContent = extra;
    },
  };
}
