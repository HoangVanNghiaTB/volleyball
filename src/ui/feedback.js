// Lời nhận xét ngắn sau mỗi lần chạm, để người chơi hiểu vì sao đẹp hay lỗi
const NAMES = { receive: 'Đỡ', set: 'Chuyền', spike: 'Đập', tip: 'Đẩy nhẹ', block: 'Chắn', dive: 'Cứu bóng' };
const REASONS = {
  position: 'bóng hơi xa người',
  timing: 'bấm hơi sớm',
  moving: 'đang chạy',
  power: 'bóng tới quá mạnh',
  stamina: 'hết thể lực',
};
const STYLES = { power: 'Đập mạnh', curve: 'Đập xoáy', chip: 'Bỏ nhỏ', dash: 'Đập lấy đà' };

export function describeContact({ action, hit, quality, reason, style, serve }) {
  if (serve) return style;
  if (!hit) return `${NAMES[action]} hụt`;
  if (action === 'block') {
    if (style === 'fingertip') return 'Bóng sượt đầu ngón tay, bật ra sau';
    return quality >= 0.75 ? 'Chắn đẹp' : 'Chắn hơi lệch tay';
  }
  const grade = quality >= 0.75 ? 'đẹp' : quality >= 0.45 ? 'tạm' : 'lỗi';
  return `${STYLES[style] ?? NAMES[action]} ${grade}${reason ? ` (${REASONS[reason]})` : ''}`;
}
