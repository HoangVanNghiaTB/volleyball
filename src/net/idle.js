// Lệnh "đứng yên", dùng cả ở máy chủ lẫn máy người chơi
export const IDLE = Object.freeze({
  moveX: 0, moveZ: 0, sprint: false, strafe: false, faceMove: false, jump: false,
  jumpHold: false, jumpSet: false, variants: true, action: null, charge: 0, aimX: 0, aimZ: 0,
});
