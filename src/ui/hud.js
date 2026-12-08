// Bảng điểm và dòng hướng dẫn theo tình huống
import { DRILLS, drillProgress } from '../training/drills.js';

// Gợi ý cho người mới, theo việc người chơi nên làm lúc này
function rallyTip(game) {
  const { rally, solo } = game.match;
  const mine = !rally.serving && rally.lastTeam === 1 ? rally.touches : 0;
  if (solo && mine === 1) return 'Còn 2 chạm: ngắm sân mình gần lưới, E để tự chuyền';
  if (solo && mine === 2) return 'Chạm cuối: nhảy đập, hoặc đỡ qua lưới';
  if (mine === 0) {
    if (rally.lastTeam === 1) return rally.serving ? '' : 'Đối thủ chạm bóng thì lùi về thủ';
    return 'Bóng sang: chạy tới vòng trắng, chuột trái để đỡ';
  }
  if (rally.lastPlayer === 0) return mine < 3 ? 'Chạy lên lưới, chờ đồng đội chuyền' : '';
  if (mine === 1) return 'E: chuyền cho đồng đội đập (giữ E để tích lực)';
  return mine === 2 ? 'Giữ rồi nhả Space để nhảy, chuột trái để đập' : '';
}

function matchStatus(game, hints) {
  const { match, phase } = game;
  if (phase === 'serve') {
    if (game.serverId === 0) return 'Bạn phát — ngắm chỗ muốn tung bóng tới, giữ chuột trái rồi thả (giữ lâu: cao hơn)';
    return match.servingTeam === 1 ? 'Đồng đội phát' : 'Đối thủ phát';
  }
  if (phase !== 'rally') return '';
  const { rally } = match;
  const count = !rally.serving && rally.touches > 0
    ? `${rally.lastTeam !== 1 ? 'Đối thủ' : match.solo ? 'Bạn' : 'Đội bạn'}: chạm ${rally.touches}/3`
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
  const nameA = find('name-a');
  const status = find('status');
  const tip = find('tip');
  let last = '';

  return {
    // drill: đang luyện tập; ngược lại là trận đấu
    // serveName: kiểu phát đang chọn, khi người chơi đã tung bóng
    update(game, drill, hints, serveName = null) {
      const { match } = game;
      const text = drill
        ? `${DRILLS[drill.type].title}${drill.type === 'free' ? '' : ` — ${drillProgress(drill)}`}`
        : matchStatus(game, hints);
      let extra = drill ? DRILLS[drill.type].tip : '';
      if (serveName) {
        const air = game.players[0].y > 0;
        extra = air
          ? `Kiểu: ${serveName.toUpperCase()} — giữ W mạnh · A/D cong · S lắc, rồi giữ-thả chuột`
          : 'Giữ-thả chuột để phát thường · muốn dùng kỹ thuật thì Space nhảy lên trước';
      }
      const key = [!drill, match.solo, match.score[1], match.score[-1], match.servingTeam, match.sets[1], match.sets[-1], text, extra].join();
      if (key === last) return; // chỉ đụng tới trang khi có thay đổi
      last = key;

      board.hidden = Boolean(drill);
      nameA.textContent = match.solo ? 'Bạn' : 'Đội bạn';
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
