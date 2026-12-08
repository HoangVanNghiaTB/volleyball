// Mọi thông số chỉnh được. Đơn vị: mét.
// Trục tọa độ: x = chiều rộng sân, y = độ cao, z = chiều dài sân.
// Lưới nằm ở z = 0; đội của người chơi ở phía z dương.

export const COURTS = {
  '1v1': {
    length: 9,
    width: 4.5,
    attackLine: 1.5,
    netHeight: 1.45, // cao hơn đầu nhân vật một đoạn; nhảy hết cỡ thì đầu gối ngang lưới
    freeZone: 2.5,
  },
  '2v2': {
    length: 12,
    width: 6,
    attackLine: 2, // tính từ vạch giữa
    netHeight: 1.45, // cao hơn đầu nhân vật một đoạn; nhảy hết cỡ thì đầu gối ngang lưới
    freeZone: 3,
  },
  '6v6': {
    length: 18,
    width: 9,
    attackLine: 3,
    netHeight: 2.43,
    freeZone: 3,
  },
};

// Sân của trận đang tính. Logic gọi useCourt(chế độ) đầu mỗi bước,
// nên nhiều trận khác chế độ chạy chung một tiến trình (máy chủ) vẫn đúng.
export const COURT = { ...COURTS['2v2'] };
export const useCourt = (mode) => Object.assign(COURT, COURTS[mode]);

// Chế độ chơi. teams: đội của từng người (1 = phía người chơi)
export const MODES = {
  '2v2': { name: '2 đấu 2', teams: [1, 1, -1, -1], pointsPerSet: 15, solo: false, passLift: 0 },
  // 1 đấu 1: một người được chạm 3 lần; quả tự đỡ, tự chuyền bổng thêm để kịp chạy tới
  '1v1': { name: '1 đấu 1', teams: [1, -1], pointsPerSet: 11, solo: true, passLift: 0.7 },
};

export const NET = {
  depth: 0.7, // chiều cao của tấm lưới
  postOffset: 0.5, // cột cách biên dọc
  antennaAbove: 0.6, // ăng-ten nhô trên mép lưới
};

export const LINE_WIDTH = 0.05;

// Độ lớn khi vẽ nhân vật (1 = cao khoảng 1,7 m). Chỉ đổi hình, không đổi tầm đánh
export const CHARACTER_SCALE = 0.8;

// Vạch đứt trang trí, cách biên dọc
export const SIDE_DASH_OFFSET = 1.25;

export const COLORS = {
  line: 0xfbfbf7,
  net: 0x14151a,
  antenna: 0xd1483f,
  teamA: 0x2f9bf0,
  teamB: 0xec4aa6,
  aim: 0x6ef0a0,
  ready: 0xffd54a,
  self: 0x35d8ff,
  landing: 0xff9d2e,
};

// Camera mặc định bám theo người, có bốn góc tự đổi. height: độ cao; pitch: góc chúi (độ);
// behind: đứng sau nhân vật chừng này mét. Smoothness: phần khoảng cách đi được mỗi khung 60 Hz
export const CAMERA = {
  // Đứng, chạy: đứng xa lưới thì thấy cả sân, sát lưới chỉ còn thấy nửa trước sân mình
  follow: { height: 6, behind: 4.6, pitch: 34 },
  // Chờ phát: sau gáy
  nape: { height: 3.4, behind: 3.8 },
  // Từ lúc giữ chuột tung bóng tới hết cú phát: lên thật cao, thấy trọn hai sân
  serveJump: { height: 9, behind: 6, pitch: 36 },
  // Nhảy đập: tiến sát lưới, chỉ còn bóng và sân bên họ. minZ: không đi quá gần lưới
  spike: { height: 5, behind: 1.8, pitch: 32, minZ: 2.4 },
  fixed: { height: 6.2, pitch: 23 },
  // Bám theo bóng lúc đánh qua lại (0 = không theo, 1 = theo hẳn):
  // side: dời ngang camera; turn: quay ngang; depth: nhìn xa gần, tối đa reach mét;
  // tilt: bóng cao thì ngước lên, tối đa maxTilt mét; slack: bóng lùi quá người chừng này thì lùi theo
  chase: { side: 0.3, turn: 0.7, depth: 0.4, reach: 3, tilt: 0.4, maxTilt: 2, slack: 1 },
  fov: 60, // góc nhìn dọc (độ)
  otherFov: 47, // góc truyền hình, theo nhân vật, xem lại
  followSmoothness: 0.09,
  jumpSmoothness: 0.18, // lúc nhảy camera đổi góc nhanh hơn
  maxWiden: 1.2, // tự mở góc tối đa để giữ bóng trong hình
};

// Vệt phía sau bóng
export const TRAIL = {
  seconds: 0.45, // dài bao lâu
  width: 1.8, // so với bán kính bóng
  opacity: 0.85,
};

// Bước thời gian cố định của logic game
export const FIXED_STEP = 1 / 60;

export const PLAYER = {
  radius: 0.3, // khoảng cách tối thiểu tới lưới và mép khu vực
  runSpeed: 4, // m/s
  sprintSpeed: 6,
  strafeSpeed: 3.2, // đi giữ mặt về điểm ngắm (Shift)
  acceleration: 28, // m/s², càng lớn càng ít trượt
  deceleration: 32,
  jumpSpeed: 4.7, // bot nhảy với lực này
  jumpMinSpeed: 4, // người chơi bấm nhả nhanh
  jumpMaxSpeed: 5.1, // giữ Space đủ jumpChargeTime
  jumpChargeTime: 0.35,
  chargeSpeedScale: 0.85, // đang tích lực thì chậm hơn chút
  jumpCarry: 0.45, // phần đà ngang còn lại khi bật nhảy
  dashCarry: 0.7, // đang chạy nhanh mà nhảy thì bay xa hơn
  gravity: 12, // mạnh hơn thật để cú nhảy gọn
  landingTime: 0.12, // giây bị chậm sau khi tiếp đất
  landingSpeedScale: 0.4,
  sprintTime: 2, // số giây chạy nhanh khi đầy sức
  sprintRecoverTime: 3, // số giây hồi đầy
  sprintMinToStart: 0.2, // phần sức tối thiểu để bắt đầu chạy nhanh
};

// Độ dừng khi nhảy: người thật đang trên không mà bóng ở gần thì cả trận chậm lại một nhịp
export const HANG = {
  scale: 0.35, // tốc độ thời gian lúc đó (1 = bình thường)
  maxTime: 0.22, // giây trong game được chậm cho mỗi cú nhảy (ngoài đời khoảng 0,6 s)
  radius: 1.7, // bóng cách người theo phương ngang tối đa
  minBallY: 1.5,
  maxBallY: 3.8,
  minHeight: 0.15, // người đã rời sàn ít nhất chừng này
};

export const BALL = {
  radius: 0.105,
  gravity: 9.81,
  floorRestitution: 0.65, // phần tốc độ còn lại sau khi nảy
  floorFriction: 0.8,
  netRestitution: 0.2, // lưới mềm, nảy ít
  netFriction: 0.75,
  restSpeed: 0.6, // nảy chậm hơn mức này thì chuyển sang lăn
  rollDeceleration: 1.5,
  lineTolerance: 0.05, // vết chạm của bóng chờm lên vạch vẫn tính trong sân
};

export const HIT = {
  sweetSpot: 0.25, // bóng gần điểm đẹp hơn mức này thì chạm ngay
  idealDelay: 0.22, // bấm sớm hơn lúc chạm quá số giây này thì giảm chất lượng
  bufferTime: 0.15, // nhớ lệnh bấm lúc đang hồi phục
  missRecovery: 0.35,
  followThrough: 0.25, // giữ tư thế sau khi chạm
  actionSpeedScale: 0.6, // đang đỡ/chuyền thì chạy chậm lại
  spikeMinSpeed: 8, // m/s theo phương ngang, cú đập kém nhất
  spikeLobSpeed: 4.5, // ngắm ngắn hoặc đứng xa thì được đánh vòng chậm tới mức này
  spikeMaxSpeed: 17,
  // Biến thể đập, theo phím giữ lúc chạm
  powerBoost: 1.15, // giữ W: mạnh hơn nhưng khó trúng đích hơn
  dashBoost: 1.12, // chạy nhanh lấy đà rồi nhảy
  chipSpeed: 6.5, // giữ S: đánh nhẹ
  curve: 4, // m/s², giữ A/D
  dumpHold: 0.15, // trên không giữ W chừng này giây rồi bấm E: đẩy thẳng sang sân bên kia
};

// Chuyền: giữ E để tích lực
export const SET = {
  tapTime: 0.12, // bấm nhả nhanh hơn mức này là không tích lực
  chargeTime: 0.6,
  lift: 1.6, // ngắm gần: tích đầy thì bổng thêm chừng này
};

// zone: forward = trước người, height = độ cao đẹp nhất (tính từ chân),
//       overNet = được với qua mặt phẳng lưới bao xa
// window: số giây động tác còn hiệu lực; Error: bán kính lệch điểm ngắm (m)
export const ACTIONS = {
  receive: {
    zone: { forward: 0.45, radius: 0.9, height: 0.9, minY: 0.1, maxY: 1.5, overNet: 0 },
    window: 0.45, recovery: 0.3, baseError: 0.15, qualityError: 2.2,
  },
  set: {
    zone: { forward: 0.25, radius: 0.8, height: 2, minY: 1.45, maxY: 2.55, overNet: 0 },
    window: 0.45, recovery: 0.3, baseError: 0.1, qualityError: 1.4,
  },
  spike: {
    zone: { forward: 0.35, radius: 0.85, height: 2.25, minY: 1.6, maxY: 2.85, overNet: 0.15 },
    window: 0.3, recovery: 0.25, baseError: 0.15, qualityError: 1.8,
  },
  // Chắn không dùng zone chung, xem BLOCK. window đủ dài để hết cú nhảy
  block: { window: 1, recovery: 0.2 },
  dive: {
    zone: { forward: 0.7, radius: 0.95, height: 0.5, minY: 0.05, maxY: 1.3, overNet: 0 },
    window: 0.42, recovery: 0.2, baseError: 0.5, qualityError: 1.8,
  },
  tip: {
    zone: { forward: 0.35, radius: 0.85, height: 2.2, minY: 1.6, maxY: 2.85, overNet: 0.15 },
    window: 0.35, recovery: 0.25, baseError: 0.1, qualityError: 1,
  },
};

export const MATCH = {
  pointsPerSet: 15,
  winBy: 2,
  setsToWin: 1, // đặt 2 để chơi 3 set
  pointPause: 2.2, // giây nghỉ sau mỗi điểm
  setPause: 4,
};

export const SERVE = {
  standBehind: 0.8, // vị trí đứng sau vạch cuối sân
  tossTime: 0.45, // phát cao tay: từ lúc tung tới lúc đánh
  contactHeight: 2.3,
  apex: 3.6,
  error: 0.4, // bán kính lệch điểm ngắm (m)
  tossApex: 4.3, // nhảy phát: độ cao tung
  tossForward: 1.1,
  // Người chơi tự phát: giữ chuột rồi thả để tung, giữ rồi thả lần nữa để đánh
  chargeTime: 0.6, // giữ chừng này là đầy lực
  manualMinApex: 3.3, // giữ chuột càng lâu tung càng cao
  manualMaxApex: 5,
  // Bóng rơi đúng điểm ngắm, nhưng không tung xa quá chừng này (m): người phát
  // nhảy tại chỗ sau vạch nên tung xa hơn là không với tới
  tossRange: 1.2,
  swingWindow: 0.5,
  // Kỹ thuật chỉ có khi nhảy phát, theo phím giữ lúc chạm bóng (gia tốc m/s²)
  curve: 11, // A/D: bóng cong sang bên
  float: 16, // S: bóng lắc trái phải
  floatRate: 7, // độ nhanh của nhịp lắc
  jumpMinSpeed: 9, // nhảy phát: tốc độ ngang theo lực giữ chuột
  jumpMaxSpeed: 14,
  powerSpeed: 1.4, // W: nhanh hơn chừng này lần
  powerDip: 9, // và cắm xuống để vẫn vào sân
};

export const BOT = {
  setterDepth: 1.6, // khoảng cách tới lưới của điểm đỡ lên
  attackDepth: 1.1, // điểm chuyền cho đập
  defenseDepth: 3.6,
  spikeHeight: 3, // độ cao muốn đập
  maxAttackDepth: 3.5, // chuyền xa lưới hơn thì không nhảy đập
  blockRange: 2.2, // đối phương đập cách lưới trong tầm này thì lên chắn
  blockDepth: 0.55,
  yieldRadius: 1.8, // bóng rơi gần người chơi hơn mức này thì bot đồng đội nhường
  serveWait: 1.2,
};

// reactionTime: giây phản ứng chậm; positionError: đứng đỡ lệch (m); aimError: ngắm lệch (m)
export const BOT_LEVELS = {
  easy: {
    name: 'Dễ', reactionTime: 0.45, positionError: 1.25, aimError: 0.9, missChance: 0.15,
    attackChance: 0.3, tipChance: 0.2, jumpServeChance: 0, blockChance: 0.15, diveChance: 0.2,
  },
  normal: {
    name: 'Vừa', reactionTime: 0.3, positionError: 0.9, aimError: 0.5, missChance: 0.07,
    attackChance: 0.75, tipChance: 0.2, jumpServeChance: 0.15, blockChance: 0.45, diveChance: 0.45,
  },
  hard: {
    name: 'Khó', reactionTime: 0.15, positionError: 0.55, aimError: 0.2, missChance: 0.02,
    attackChance: 0.95, tipChance: 0.25, jumpServeChance: 0.35, blockChance: 0.8, diveChance: 0.85,
  },
};

export const BLOCK = {
  maxDepth: 1, // đứng xa lưới hơn thì tay không tới
  halfWidth: 0.55, // nửa bề ngang vùng hai tay
  handLow: 1.45, // so với chân (và không thấp hơn mép lưới)
  handHigh: 2.8,
  ballBefore: 0.45, // bóng còn cách lưới chừng này phía đối phương
  ballAfter: 0.3, // hoặc vừa qua chừng này
  stuffSize: 0.7, // chạm gần giữa hai tay: dội mạnh xuống đúng chỗ ngắm
  stuffSpeed: 7, // m/s theo phương ngang
  softSpeed: 4.5, // chạm lệch: vẫn sang sân bên kia nhưng chậm và kém chính xác
  fingertip: 0.22, // bóng sát đầu ngón tay (tính từ mép trên) thì bật ra sau lưng
  steer: 1, // giữ A/D: lệch thêm chừng này mét so với điểm ngắm
  maxAngle: 1.4, // tay không bẻ bóng ngang quá mức này (ngang / sâu)
};

export const DIVE = {
  speed: 7, // m/s lúc bắt đầu lao
  slideTime: 0.42,
  recoverTime: 0.65, // nằm sân và đứng dậy
  staminaCost: 0.3, // thiếu sức thì lao ngắn và đỡ kém
  weakScale: 0.7,
};

export const DRILL_GOAL = 5; // số lần đạt để hoàn thành một bài tập
