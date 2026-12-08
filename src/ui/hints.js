// Phím gợi ý ở góc phải dưới, đổi tên và làm mờ theo tình huống
const KEYS = [
  ['camera', 'C'], ['zoom', 'V'], ['xem lại', 'Q'], ['chạy nhanh', 'Ctrl'], ['strafe', 'Shift'],
  ['nhảy', 'Space'], ['lao cứu', 'Chuột phải'], ['chuyền', 'E'], ['đỡ', 'Chuột trái'],
];

export function createHints(root) {
  const rows = KEYS.map(([label, key]) => {
    const row = document.createElement('div');
    row.className = 'key';
    const text = document.createElement('span');
    text.textContent = label;
    const cap = document.createElement('kbd');
    cap.textContent = key;
    row.append(text, cap);
    root.append(row);
    return { row, text };
  });
  const [, , , sprint, , , dive, set, hit] = rows;
  let last = '';

  return {
    // player: nhân vật của mình
    update(game, player) {
      const serving = game.serverId === 0 &&
        (game.phase === 'serve' || (game.phase === 'rally' && game.serve?.style === 'manual' && !game.serve.hit));
      const air = player.y > 0;
      const tired = player.stamina < 0.2;
      const key = `${serving} ${game.phase === 'serve'} ${air} ${tired}`;
      if (key === last) return;
      last = key;
      hit.text.textContent = serving ? (game.phase === 'serve' ? 'tung bóng' : 'phát') : air ? 'đập' : 'đỡ';
      dive.text.textContent = air ? 'chắn' : 'lao cứu';
      set.row.classList.toggle('off', serving);
      dive.row.classList.toggle('off', serving || (!air && tired));
      sprint.row.classList.toggle('off', tired);
    },
  };
}
