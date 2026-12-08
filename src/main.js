import * as THREE from 'three';
import './style.css';
import { FIXED_STEP, COLORS, SERVE, PLAYER, SET, HIT, useCourt } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { loadSettings, saveSettings } from './settings.js';
import { predictLanding, createBall, launchBall, stepBall } from './physics/ball.js';
import { toss, feed, setUp } from './physics/feeds.js';
import { reach, blockReach } from './player/contact.js';
import { createGame, stepGame, tossPlan, serveStyle, TEAMS } from './rules/game.js';
import { IDLE } from './net/idle.js';
import { createBot } from './ai/bot.js';
import { createDrill, stepDrill } from './training/drills.js';
import { createScene } from './render/scene.js';
import { createCourt } from './render/court.js';
import { createHints } from './ui/hints.js';
import { viewOrder } from './net/view.js';
import { createCamera } from './render/camera.js';
import { createCharacter } from './render/character.js';
import { createAim } from './render/aim.js';
import { createBallView } from './render/ball.js';
import { createReachRing } from './render/reach.js';
import { createZone } from './render/zone.js';
import { createTrail } from './render/trail.js';
import { createIndicators } from './render/indicators.js';
import { createEffects } from './render/effects.js';
import { createMessage } from './ui/message.js';
import { describeContact } from './ui/feedback.js';
import { createHud } from './ui/hud.js';
import { createMenu } from './ui/menu.js';
import { createSession } from './net/session.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.prepend(renderer.domElement);

const scene = createScene();
let court = null;
let courtKey = ''; // chế độ + khung cảnh của sân đang dựng
const view = createCamera();
const input = createInput(renderer.domElement);
const aim = createAim();
const characters = TEAMS.map((team, id) => createCharacter(team === 1 ? COLORS.teamA : COLORS.teamB, id));
const ballView = createBallView();
const reachRing = createReachRing();
const zone = createZone();
const trail = createTrail();
const indicators = createIndicators();
const effects = createEffects();
scene.add(trail.mesh, indicators.group, effects.group, ...characters.map((c) => c.group), aim.marker, ballView.group, reachRing.mesh, zone.mesh);

const settings = loadSettings();
const audio = createAudio();
audio.setMuted(!settings.sound);
const message = createMessage(document.querySelector('#message'));
const hud = createHud(document.body);
const hints = createHints(document.querySelector('#keys'));
const BOT_NAMES = ['Tí', 'Mít', 'Bông', 'Sơn'];
const staminaBar = document.querySelector('#stamina-fill');
const topBar = document.querySelector('#top');
const corner = document.querySelector('#corner');
const chargeBar = document.querySelector('#charge');
let mouseCharge = null; // số giây đã giữ chuột khi phát bóng
let tossing = false; // đã bắt đầu giữ chuột tung bóng, tới hết cú phát
let spaceDown = false; // đang giữ Space để tích lực nhảy
let setCharge = null; // số giây đã giữ E
let airForward = 0; // số giây giữ W khi đang trên không
let holdArmed = false; // giữ chuột trái thì tự đánh khi bóng vào tầm (một lần)
let toucher = null; // người vừa chạm bóng
const dustTimers = [0, 0, 0, 0];
const wasUp = [false, false, false, false];

// main | training | help | display | pause | over | online | lobby | netpause | netover | null (đang chơi)
let screen = 'main';
let online = null; // phiên chơi online
let game;
let drill = null; // khác null khi luyện tập
let bots = [];
let prediction = null;
let previous; // vị trí ở bước trước, để nội suy hình ảnh
let record = []; // diễn biến pha bóng đang chơi
let lastRecord = []; // pha vừa xong
let replay = null; // { frames, index } khi đang xem lại

const snapshot = () => ({
  players: game.players.map(({ x, y, z }) => ({ x, y, z })),
  ball: { x: game.ball.x, y: game.ball.y, z: game.ball.z },
});

// Một khung để xem lại: đủ thông tin cho việc vẽ
const frameOf = (events) => ({
  players: game.players.map((p) => ({ ...p, action: p.action && { ...p.action }, dive: p.dive && { ...p.dive } })),
  ball: { ...game.ball },
  serverId: game.serverId,
  phase: game.phase,
  serve: game.serve && { ...game.serve },
  events,
});

const menu = createMenu(document.querySelector('#menu'), settings, {
  onSetting(name) {
    saveSettings(settings);
    audio.setMuted(!settings.sound);
    if (name === 'mode') showMainMenu();
    else if (name === 'venue') matchCourt();
  },
  onAction(action, value) {
    audio.unlock();
    if (action === 'fullscreen') toggleFullscreen();
    else if (action === 'play') startMatch();
    else if (action === 'drill') startDrill(value);
    else if (action === 'resume') open(null);
    else if (action === 'create' || action === 'join') enterRoom(action);
    else if (action === 'slot') online?.slot(Number(value));
    else if (action === 'addBot') online?.bot(Number(value), true);
    else if (action === 'removeBot') online?.bot(Number(value), false);
    else if (action === 'start') online?.start();
    else if (action === 'toLobby') open('lobby');
    else if (action === 'leaveRoom') leaveRoom();
    else if (action === 'restart') drill ? startDrill(drill.type) : startMatch();
    else if (action === 'quit') showMainMenu();
    else open(action === 'back' ? 'main' : action);
  },
});

function open(name) {
  screen = name;
  menu.show(name);
  const playing = [null, 'pause', 'over', 'netpause', 'netover'].includes(name);
  topBar.hidden = !playing;
  corner.hidden = !playing;
  input.clear();
  mouseCharge = null;
  spaceDown = false;
  setCharge = null;
  holdArmed = false;
  // Đang online mà mở menu: báo máy chủ cho nhân vật đứng yên ngay
  if (name === 'netpause') online.command(IDLE);
}

const pauseGame = () => open(online ? 'netpause' : 'pause');

// Toàn màn hình + khóa bàn phím, để Ctrl+W không đóng tab (Chrome, Edge)
function toggleFullscreen() {
  if (document.fullscreenElement) return document.exitFullscreen();
  document.documentElement.requestFullscreen?.()
    .then(() => navigator.keyboard?.lock?.(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft', 'ControlRight']))
    .catch(() => {});
}
// Lúc toàn màn hình, Esc bị trình duyệt giữ để thoát: thoát ra thì tạm dừng
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && screen === null) pauseGame();
});
// Đang giữa trận thì hỏi lại trước khi đóng tab
window.addEventListener('beforeunload', (event) => {
  if (screen === null || screen === 'pause' || screen === 'netpause') event.preventDefault();
});

// Dựng lại sân khi đổi chế độ hoặc khung cảnh
function matchCourt() {
  scene.setTheme(settings.venue);
  const key = `${game.mode} ${settings.venue}`;
  if (key === courtKey) return;
  courtKey = key;
  if (court) {
    scene.remove(court);
    court.traverse((mesh) => mesh.geometry?.dispose());
  }
  court = createCourt(settings.venue);
  scene.add(court);
  indicators.resize();
}

// Bảng tên: người thật hay bot (nhân vật của mình không cần tên)
function nameCharacters() {
  const humans = online?.room
    ? viewOrder(online.room.slots.map((s) => s.team), online.room.you).map((seat) => online.room.slots[seat].human)
    : [];
  characters.forEach((character, id) => {
    const used = id > 0 && Boolean(game.players[id]) && !drill;
    character.setName(!used ? '' : humans[id] ? 'Người chơi' : `BOT ${BOT_NAMES[id]}`);
  });
}

function reset() {
  matchCourt();
  characters.forEach((character, id) => {
    const player = game.players[id];
    character.group.visible = Boolean(player);
    if (player) character.setColor(player.team === 1 ? COLORS.teamA : COLORS.teamB);
    character.emote(null);
  });
  record = [];
  lastRecord = [];
  replay = null;
  trail.clear();
  effects.clear();
  toucher = null;
  tossing = false;
  ballView.setTeam(0);
  nameCharacters();
  view.cut();
  ballView.group.visible = false;
  prediction = null;
  previous = snapshot();
  message.clear();
}

function startMatch() {
  drill = null;
  game = createGame({ setsToWin: settings.setsToWin, mode: settings.mode });
  // Đồng đội luôn ở mức vừa; độ khó áp dụng cho đối thủ
  bots = game.players.map((player, id) =>
    id === 0 ? null : createBot(id, player.team === 1 ? 'normal' : settings.level, Math.random, {
      humanMate: player.team === 1,
    }));
  reset();
  open(null);
}

function startDrill(type) {
  drill = createDrill(type);
  game = drill.game;
  reset();
  open(null);
}

// Phía sau menu là sân với đội hình chờ phát
function showMainMenu() {
  drill = null;
  game = createGame({ mode: settings.mode });
  reset();
  open('main');
}
showMainMenu();

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  view.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

// Chuyển sang cửa sổ khác thì tự tạm dừng
window.addEventListener('blur', () => {
  if (screen === null) pauseGame();
});

// ---- Online ----
const NO_SERVER = 'Không kết nối được máy chủ. Hãy mở game bằng lệnh "npm run online".';

function leaveRoom() {
  online?.close();
  online = null;
  showMainMenu();
}

function enterRoom(action) {
  menu.setStatus('');
  if (location.protocol === 'file:') return menu.setStatus(NO_SERVER);
  const { code } = menu;
  if (action === 'join' && code.length !== 4) return menu.setStatus('Mã phòng gồm 4 chữ cái.');
  online ??= createSession({
    room(room) {
      menu.setLobby(room);
      if (online?.playing) nameCharacters(); // có người rời: bot vào thay
      if (screen === 'online') open('lobby');
    },
    start: startOnline,
    error: (text) => menu.setStatus(text),
    closed() {
      const lost = online?.room !== null;
      online = null;
      showMainMenu();
      open('online');
      menu.setStatus(lost ? 'Mất kết nối với máy chủ.' : NO_SERVER);
    },
  });
  if (action === 'create') {
    online.create({ mode: settings.mode, level: settings.level, setsToWin: settings.setsToWin });
  } else {
    online.join(code);
  }
}

function startOnline(state) {
  drill = null;
  bots = [];
  useCourt(state.mode);
  game = state;
  reset();
  accumulator = 0;
  open(null);
}

function onlineStep() {
  online.command(screen === null ? readCommand() : IDLE);
  const next = online.advance();
  if (!next) return;
  previous = snapshot();
  const wasAirborne = game.players[0].y > 0;
  game = next.state;
  handle(next.events);
  const airborne = game.players[0].y > 0;
  if (airborne !== wasAirborne) audio.play(airborne ? 'jump' : 'land');
  if (game.phase === 'over') {
    menu.setNetResult(...result());
    open('netover');
  }
}

function result() {
  const { match } = game;
  const score = match.setsToWin > 1
    ? `Set ${match.sets[1]} – ${match.sets[-1]}`
    : `Tỉ số ${match.score[1]} – ${match.score[-1]}`;
  return [match.winner === 1 ? 'Bạn thắng!' : 'Đối thủ thắng', score];
}

// Người chơi đang tới lượt phát: chuột trái là giữ rồi thả
const isServing = () =>
  game.serverId === 0 &&
  (game.phase === 'serve' || (game.phase === 'rally' && game.serve?.style === 'manual' && !game.serve.hit));

function readCommand() {
  const move = view.toWorld(input.axes());
  const pressed = input.consume('Mouse0');
  let action = null;
  let charge = 0;
  if (isServing()) {
    if (pressed) {
      mouseCharge = 0;
      tossing = true;
    }
    if (mouseCharge !== null) {
      mouseCharge += FIXED_STEP;
      charge = Math.min(1, mouseCharge / SERVE.chargeTime);
      if (!input.isHeld('Mouse0')) {
        action = game.phase === 'serve' ? 'toss' : 'hit';
        mouseCharge = null;
      }
    }
    input.consume('Mouse2');
    input.consume('KeyE');
  } else {
    mouseCharge = null;
    tossing = false;
    if (pressed) holdArmed = true;
    action = pressed ? 'hit' : input.consume('Mouse2') ? 'special' : null;
  }

  const player = game.players[0];
  airForward = player.y > 0 && input.axes().forward > 0 ? airForward + FIXED_STEP : 0;
  let jumpSet = false;
  if (!isServing()) {
    // E: giữ để tích lực, nhả thì chuyền
    if (input.consume('KeyE')) setCharge = 0;
    if (setCharge !== null) {
      setCharge += FIXED_STEP;
      if (!input.isHeld('KeyE')) {
        action = 'set';
        charge = Math.max(0, Math.min(1, (setCharge - SET.tapTime) / SET.chargeTime));
        jumpSet = airForward < HIT.dumpHold;
        setCharge = null;
      }
    }
    // Giữ chuột trái chờ sẵn: bóng vào tầm thì đánh
    if (!action && holdArmed && input.isHeld('Mouse0') && !player.action && player.cooldown === 0 &&
        game.ball.active && !game.ball.grounded &&
        reach(player, game.ball, player.y > 0 ? 'spike' : 'receive') !== null) {
      action = 'hit';
    }
  }

  // Space: giữ để tích lực, nhả thì nhảy
  if (input.consume('Space')) spaceDown = true;
  const jumpHold = spaceDown;
  const jump = spaceDown && !input.isHeld('Space');
  if (jump) spaceDown = false;

  const strafe = input.strafe();
  return {
    moveX: move.x,
    moveZ: move.z,
    sprint: input.sprint(),
    strafe,
    faceMove: !strafe,
    jump,
    jumpHold,
    action,
    charge,
    jumpSet,
    variants: true,
    hang: true, // người thật: nhảy gần bóng thì có độ dừng
    aimX: aim.point.x,
    aimZ: aim.point.z,
  };
}

function playBallSound(event) {
  if (event.type === 'floor') audio.play('floor');
  else if (event.type === 'net' || event.type === 'antenna') audio.play('net');
}

// Phần hình của một sự kiện, dùng cả khi chơi lẫn khi xem lại
function show(event) {
  if (event.type === 'swing' || (event.type === 'contact' && event.hit)) {
    toucher = event.id;
    trail.setTeam(game.players[event.id].team);
    ballView.setTeam(game.players[event.id].team);
    trail.clear(); // vệt mới bắt đầu từ chỗ đánh, không gập góc với đường cũ
    effects.hit(event.at, event.type === 'swing' || event.action === 'spike' || event.action === 'block');
    if (event.id === 0) holdArmed = false;
  }
  if (event.type === 'swing') {
    characters[event.id].contact('spike', event.at);
    audio.play('spike');
  } else if (event.type === 'contact' && event.hit) {
    characters[event.id].contact(event.action, event.at);
    audio.play(event.action === 'spike' || event.action === 'block' ? 'spike' : 'hit');
  } else if (event.type === 'point') {
    game.players.forEach((player, id) => characters[id].emote(player.team === event.winner ? 'cheer' : 'sad'));
  } else if (event.type === 'ball') {
    playBallSound(event.event);
  }
}

function handle(events) {
  for (const event of events) {
    show(event);
    if (event.type === 'launch') {
      prediction = predictLanding(game.ball);
    } else if (event.type === 'contact') {
      if (event.id === 0) message.show(describeContact(event), event.serve ? 1800 : undefined);
    } else if (event.type === 'point') {
      const who = event.winner === 1 ? 'Điểm cho bạn' : 'Điểm cho đối thủ';
      const set = event.setWinner ? ' · Hết set' : '';
      message.show(`${who} — ${event.reason}${set}`, 2000);
      audio.play('whistle');
      audio.play(event.winner === 1 ? 'good' : 'bad');
      prediction = null;
    } else if (event.type === 'serve') {
      prediction = null;
      previous = snapshot(); // đội hình xếp lại tức thì, không trượt
      toucher = null;
      ballView.setTeam(0);
      lastRecord = record;
      record = [];
    } else if (event.type === 'attempt') {
      previous = snapshot();
      lastRecord = record;
      record = [];
      message.clear();
    } else if (event.type === 'drill') {
      message.show(event.success ? 'Đạt!' : 'Chưa đạt');
      audio.play(event.success ? 'good' : 'bad');
    } else if (event.type === 'ball') {
      if (event.event.type !== 'floor') continue;
      prediction = null;
      if (drill?.type === 'free') message.show(event.event.inBounds ? 'Trong sân' : 'Ngoài sân');
    }
  }
}

// Phím ngoài điều khiển nhân vật
function handleKeys() {
  const wheel = input.takeWheel();
  if (input.consume('KeyM')) {
    settings.sound = !settings.sound;
    saveSettings(settings);
    audio.setMuted(!settings.sound);
    menu.refresh();
    message.show(settings.sound ? 'Bật tiếng' : 'Tắt tiếng');
  }
  if (input.consume('Escape')) {
    if (screen === null) return pauseGame();
    if (screen === 'pause' || screen === 'netpause') return open(null);
    if (screen === 'online' || screen === 'lobby') return leaveRoom();
    if (screen === 'training' || screen === 'help' || screen === 'display') return open('main');
  }
  if (screen !== null) return;
  if (input.consume('KeyC')) message.show(`Camera: ${view.next()}`);
  if (wheel) view.zoomBy(wheel);
  if (input.consume('KeyV')) message.show(`Zoom: ${view.cycleZoom()}`);
  if (input.consume('KeyQ')) {
    if (online) message.show('Trận online chưa xem lại được');
    else toggleReplay();
  }
  if (replay) return;
  if (input.consume('KeyT')) characters[0].emote('wave');

  const player = game.players[0];
  const feeds = {
    KeyF: () => toss(game.ball, player, aim.point),
    KeyG: () => feed(game.ball, player.team),
    KeyR: () => setUp(game.ball, player),
  };
  for (const [code, action] of Object.entries(feeds)) {
    if (!input.consume(code) || drill?.type !== 'free') continue;
    action();
    previous = snapshot();
    prediction = predictLanding(game.ball);
    message.clear();
  }
}

// Xem lại pha đang chơi; mới sang pha khác thì xem pha vừa xong
function toggleReplay() {
  if (replay) return endReplay();
  const firstLaunch = (frames) => frames.findIndex((f) => f.events.some((e) => e.type === 'launch'));
  const frames = firstLaunch(record) >= 0 ? record : lastRecord;
  const start = firstLaunch(frames);
  if (start < 0) return message.show('Chưa có pha bóng để xem lại');
  // Bỏ đoạn đứng chờ, bắt đầu ngay trước cú đánh đầu tiên
  replay = { frames: frames.slice(Math.max(0, start - 45)), index: 0 };
  trail.clear();
  effects.clear();
  toucher = null;
  view.cut();
  message.show('Xem lại · bấm Q để thoát', 1500);
}

function endReplay() {
  replay = null;
  previous = snapshot();
  accumulator = 0;
  trail.clear();
  effects.clear();
  toucher = null;
  view.cut();
  input.clear();
}

function stepReplay() {
  const index = Math.floor(replay.index);
  replay.index += 0.6; // chậm hơn thật một chút
  const next = Math.floor(replay.index);
  if (next >= replay.frames.length) return endReplay();
  if (next > index) replay.frames[next].events.forEach(show);
}

function step() {
  previous = snapshot();
  const wasAirborne = game.players[0].y > 0;
  let events;
  if (drill) {
    events = stepDrill(drill, readCommand(), FIXED_STEP);
  } else {
    const commands = game.players.map((_, id) => (id === 0 ? readCommand() : bots[id](game)));
    events = stepGame(game, commands, FIXED_STEP);
  }
  handle(events);
  // Không ghi lúc đội hình vừa xếp lại, để pha mới bắt đầu gọn
  if (!events.some((e) => e.type === 'serve' || e.type === 'attempt')) record.push(frameOf(events));
  if (record.length > 900) record.shift();
  const airborne = game.players[0].y > 0;
  if (airborne !== wasAirborne) audio.play(airborne ? 'jump' : 'land');

  if (!drill && game.phase === 'over') {
    menu.setResult(...result());
    open('over');
  }
}

// Logic chạy bước cố định; hình ảnh nội suy giữa hai bước gần nhất
let accumulator = 0;
let lastTime;
const ballPosition = new THREE.Vector3();
const previewBall = createBall();

// Đường chấm đỏ: đường bóng sẽ được tung lên (trước khi tung) hoặc đang bay (đã tung)
function tossPath() {
  if (game.phase === 'serve') {
    const charge = mouseCharge !== null ? Math.min(1, mouseCharge / SERVE.chargeTime) : 0;
    const toss = tossPlan(game.players[0], { charge, aimX: aim.point.x, aimZ: aim.point.z });
    launchBall(previewBall, toss.from, toss.velocity);
  } else {
    Object.assign(previewBall, game.ball);
  }
  const points = [];
  for (let i = 0; i < 200 && !previewBall.grounded; i++) {
    stepBall(previewBall, FIXED_STEP);
    if (i % 4 === 0) points.push({ x: previewBall.x, y: previewBall.y, z: previewBall.z });
  }
  return points;
}

// Bụi dưới chân khi chạy nhanh, lao người, tiếp đất
function kickDust(players, dt) {
  players.forEach((player, id) => {
    const up = player.y > 0;
    const position = characters[id].group.position;
    if (wasUp[id] && !up) effects.dust(position, 1.4);
    wasUp[id] = up;
    const sliding = player.dive && player.dive.time < 0.42;
    dustTimers[id] -= dt;
    if (!up && (player.sprinting || sliding) && dustTimers[id] <= 0) {
      effects.dust(position);
      dustTimers[id] = sliding ? 0.08 : 0.16;
    }
  });
}
const { lerp } = THREE.MathUtils;

renderer.setAnimationLoop((time) => {
  // Trận online vẫn chạy khi đang mở menu
  const running = () => screen === null || Boolean(online?.playing);
  const frame = Math.min(0.1, (time - (lastTime ?? time)) / 1000);
  lastTime = time;
  handleKeys();

  if (running()) {
    accumulator += frame;
    while (accumulator >= FIXED_STEP && running()) {
      if (online?.playing) onlineStep();
      else if (replay) stepReplay();
      else step();
      accumulator -= FIXED_STEP;
    }
  }

  // Đang xem lại thì vẽ từ khung đã ghi thay cho trạng thái trận
  const shown = replay ? replay.frames[Math.floor(replay.index)] : game;
  const from = replay ? replay.frames[Math.max(0, Math.floor(replay.index) - 1)] : previous;
  const fraction = Math.max(0, Math.min(1, accumulator / FIXED_STEP));
  const alpha = replay ? replay.index % 1 : online?.playing ? online.blend(fraction) : fraction;
  const blend = (a, b, vector) =>
    vector.set(lerp(a.x, b.x, alpha), lerp(a.y, b.y, alpha), lerp(a.z, b.z, alpha));
  // Khi tạm dừng thì tư thế đứng yên
  const animationTime = screen === 'pause' ? 0 : frame * (replay ? 0.6 : 1);

  const { ball } = shown;
  const showBall = !game.practice || shown.phase === 'serve' || ball.active || ball.grounded;
  ballView.group.visible &&= showBall;
  if (showBall) {
    const landing = replay || !settings.landing ? null : prediction;
    ballView.update(ball, blend(from.ball, ball, ballPosition), landing, animationTime, view.camera);
  }
  const flying = showBall && ball.active ? ballPosition : null;

  shown.players.forEach((player, id) => {
    const { group, animate } = characters[id];
    blend(from.players[id], player, group.position);
    group.rotation.y = player.facing;
    let serve = null;
    if (id === shown.serverId) {
      if (shown.phase === 'serve') serve = 'hold';
      else if (shown.phase === 'rally' && shown.serve && !shown.serve.hit && shown.serve.style !== 'jump') {
        serve = ball.vy > 0 && ball.y < 2.9 ? 'tossUp' : 'toss';
      }
    }
    animate(player, animationTime, { serve, ball: flying });
  });
  zone.update(drill?.zone);
  trail.update(flying && !ball.grounded ? ballPosition : null, animationTime, view.camera);

  // Thanh lực khi đang giữ chuột (phát bóng) hoặc Space (nhảy)
  const jumpPower = game.players[0].charge / PLAYER.jumpChargeTime;
  const power = mouseCharge !== null ? Math.min(1, mouseCharge / SERVE.chargeTime)
    : setCharge !== null && setCharge > SET.tapTime ? Math.min(1, (setCharge - SET.tapTime) / SET.chargeTime)
    : jumpPower;
  chargeBar.hidden = screen !== null || replay !== null || power <= 0;
  chargeBar.firstElementChild.style.width = `${power * 100}%`;

  // Vòng dưới chân người chơi sáng lên khi bóng đang trong tầm đánh
  const player = shown.players[0];
  const types = player.y > 0 ? ['spike'] : ['receive', 'set'];
  const inReach =
    !replay && ball.active && !ball.grounded &&
    (types.some((type) => reach(player, ball, type) !== null) || blockReach(player, ball) !== null);
  reachRing.update(characters[0].group.position, inReach);
  indicators.reach(inReach && settings.reach && flying ? ballPosition : null, view.camera);
  indicators.lastTouch(settings.lastTouch && toucher !== null ? characters[toucher]?.group.position : null);
  const serving = !replay && (screen === null || screen === 'pause') && isServing();
  indicators.serveZone(serving);
  indicators.trajectory(serving && settings.path ? tossPath() : null);
  kickDust(shown.players, animationTime);
  effects.update(animationTime, view.camera, flying && ball.spin ? ballPosition : null);

  view.update(characters[0].group.position, frame, {
    ball: flying,
    mates: characters
      .filter((_, id) => id !== 0 && shown.players[id]?.team === player.team)
      .map((character) => character.group.position),
    serving: !replay && isServing(),
    tossing,
    replay: replay !== null,
  });
  // Đang trên không hoặc đang phát (camera đổi góc): giữ nguyên điểm ngắm trên sân
  // cho tới khi chuột nhúc nhích
  aim.update(input.pointer, view.camera, player.y > 0 || (tossing && isServing()));
  staminaBar.style.width = `${player.stamina * 100}%`;
  // Đang phát: cho hud biết kiểu sẽ ra với các phím đang giữ
  const keys = view.toWorld(input.axes());
  const style = serving && game.phase === 'rally'
    ? serveStyle(game.players[0].y > 0, keys.x, -keys.z)
    : null;
  hud.update(game, drill, settings.hints, style);
  hints.update(game, player);
  renderer.render(scene, view.camera);
});

// Cho phép xem trạng thái khi chạy thử
if (import.meta.env.DEV) {
  window.game = {
    aim,
    get state() { return game; },
    get drill() { return drill; },
    get screen() { return screen; },
    get player() { return game.players[0]; },
    get ball() { return game.ball; },
    camera: view.camera,
  };
}
