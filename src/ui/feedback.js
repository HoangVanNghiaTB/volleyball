// Lời nhận xét ngắn sau mỗi lần chạm, để người chơi hiểu vì sao đẹp hay lỗi
const NAMES = { receive: 'Đỡ', set: 'Chuyền', spike: 'Đập', tip: 'Đẩy nhẹ', block: 'Chắn', dive: 'Cứu bóng' };
const REASONS = {
  position: 'bóng hơi xa người',
  timing: 'bấm hơi sớm',
  moving: 'đang chạy',
  power: 'bóng tới quá mạnh',
};

export function describeContact({ action, hit, quality, reason }) {
  if (!hit) return `${NAMES[action]} hụt`;
  if (action === 'block') return quality >= 0.75 ? 'Chắn đẹp' : 'Chắn chạm tay';
  const grade = quality >= 0.75 ? 'đẹp' : quality >= 0.45 ? 'tạm' : 'lỗi';
  return `${NAMES[action]} ${grade}${reason ? ` (${REASONS[reason]})` : ''}`;
}
