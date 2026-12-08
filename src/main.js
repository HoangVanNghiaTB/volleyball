import * as THREE from 'three';
import './style.css';
import { FIXED_STEP, COLORS } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { loadSettings, saveSettings } from './settings.js';
import { predictLanding } from './physics/ball.js';
import { toss, feed, setUp } from './physics/feeds.js';
import { reach, blockReach } from './player/contact.js';
import { createGame, stepGame, TEAMS } from './rules/game.js';
import { createBot } from './ai/bot.js';
import { createDrill, stepDrill } from './training/drills.js';
import { createScene } from './render/scene.js';
import { createCourt } from './render/court.js';
import { createCamera } from './render/camera.js';
import { createCharacter } from './render/character.js';
import { createAim } from './render/aim.js';
import { createBallView } from './render/ball.js';
import { createReachRing } from './render/reach.js';
import { createZone } from './render/zone.js';
import { createMessage } from './ui/message.js';
import { describeContact } from './ui/feedback.js';
import { createHud } from './ui/hud.js';
import { createMenu } from './ui/menu.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const scene = createScene();
scene.add(createCourt());
const view = createCamera();
const input = createInput(renderer.domElement);
const aim = createAim();
const characters = TEAMS.map((team) => createCharacter(team === 1 ? COLORS.teamA : COLORS.teamB));
const ballView = createBallView();
const reachRing = createReachRing();
const zone = createZone();
scene.add(...characters.map((c) => c.group), aim.marker, ballView.group, reachRing.mesh, zone.mesh);

const settings = loadSettings();
const audio = createAudio();
audio.setMuted(!settings.sound);
const message = createMessage(document.querySelector('#message'));
const hud = createHud(document.body);
const staminaBar = document.querySelector('#stamina-fill');
const topBar = document.querySelector('#top');
const corner = document.querySelector('#corner');

let screen = 'main'; // main | training | help | pause | over | null (đang chơi)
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
  onSetting() {
    saveSettings(settings);
    audio.setMuted(!settings.sound);
  },
  onAction(action, value) {
    audio.unlock();
    if (action === 'play') startMatch();
    else if (action === 'drill') startDrill(value);
    else if (action === 'resume') open(null);
    else if (action === 'restart') drill ? startDrill(drill.type) : startMatch();
    else if (action === 'quit') showMainMenu();
    else open(action === 'back' ? 'main' : action);
  },
});

function open(name) {
  screen = name;
  menu.show(name);
  const playing = name === null || name === 'pause' || name === 'over';
  topBar.hidden = !playing;
  corner.hidden = !playing;
  input.clear();
}

function reset() {
  characters.forEach((character, id) => {
    character.group.visible = id < game.players.length;
    character.emote(null);
  });
  record = [];
  lastRecord = [];
  replay = null;
  view.cut();
  ballView.group.visible = false;
  prediction = null;
  previous = snapshot();
  message.clear();
}

function startMatch() {
  drill = null;
  game = createGame({ setsToWin: settings.setsToWin });
  // Đồng đội luôn ở mức vừa; độ khó áp dụng cho đối thủ
  bots = game.players.map((player, id) =>
    id === 0 ? null : createBot(id, player.team === 1 ? 'normal' : settings.level, Math.random, { humanMate: id === 1 }));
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
  game = createGame();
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
  if (screen === null) open('pause');
});

function readCommand() {
  const move = view.toWorld(input.axes());
  return {
    moveX: move.x,
    moveZ: move.z,
    sprint: input.sprint(),
    jump: input.consume('Space'),
    action: input.consume('Mouse0') ? 'hit'
      : input.consume('Mouse2') ? 'special'
      : input.consume('KeyE') ? 'set' : null,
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
      if (event.id === 0) message.show(describeContact(event));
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
    if (screen === null) return open('pause');
    if (screen === 'pause') return open(null);
    if (screen === 'training' || screen === 'help') return open('main');
  }
  if (screen !== null) return;
  if (input.consume('KeyC')) message.show(`Camera: ${view.next()}`);
  if (wheel) view.zoomBy(wheel);
  if (input.consume('KeyV')) toggleReplay();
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
  view.cut();
  message.show('Xem lại · bấm V để thoát', 1500);
}

function endReplay() {
  replay = null;
  previous = snapshot();
  accumulator = 0;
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
    const { match } = game;
    const score = match.setsToWin > 1
      ? `Set ${match.sets[1]} – ${match.sets[-1]}`
      : `Tỉ số ${match.score[1]} – ${match.score[-1]}`;
    menu.setResult(match.winner === 1 ? 'Bạn thắng!' : 'Đối thủ thắng', score);
    open('over');
  }
}

// Logic chạy bước cố định; hình ảnh nội suy giữa hai bước gần nhất
let accumulator = 0;
let lastTime;
const ballPosition = new THREE.Vector3();
const { lerp } = THREE.MathUtils;

renderer.setAnimationLoop((time) => {
  const running = screen === null;
  const frame = Math.min(0.1, (time - (lastTime ?? time)) / 1000);
  lastTime = time;
  handleKeys();

  if (running) {
    accumulator += frame;
    while (accumulator >= FIXED_STEP && screen === null) {
      if (replay) stepReplay();
      else step();
      accumulator -= FIXED_STEP;
    }
  }

  // Đang xem lại thì vẽ từ khung đã ghi thay cho trạng thái trận
  const shown = replay ? replay.frames[Math.floor(replay.index)] : game;
  const from = replay ? replay.frames[Math.max(0, Math.floor(replay.index) - 1)] : previous;
  const alpha = replay ? replay.index % 1 : Math.max(0, Math.min(1, accumulator / FIXED_STEP));
  const blend = (a, b, vector) =>
    vector.set(lerp(a.x, b.x, alpha), lerp(a.y, b.y, alpha), lerp(a.z, b.z, alpha));
  // Khi tạm dừng thì tư thế đứng yên
  const animationTime = screen === 'pause' ? 0 : frame * (replay ? 0.6 : 1);

  const { ball } = shown;
  const showBall = !game.practice || shown.phase === 'serve' || ball.active || ball.grounded;
  ballView.group.visible &&= showBall;
  if (showBall) ballView.update(ball, blend(from.ball, ball, ballPosition), replay ? null : prediction, animationTime);
  const flying = showBall && ball.active ? ballPosition : null;

  shown.players.forEach((player, id) => {
    const { group, animate } = characters[id];
    blend(from.players[id], player, group.position);
    group.rotation.y = player.facing;
    let serve = null;
    if (id === shown.serverId) {
      if (shown.phase === 'serve') serve = 'hold';
      else if (shown.phase === 'rally' && shown.serve && !shown.serve.hit && shown.serve.style === 'overhand') serve = 'toss';
    }
    animate(player, animationTime, { serve, ball: flying });
  });
  zone.update(drill?.zone);

  // Vòng dưới chân người chơi sáng lên khi bóng đang trong tầm đánh
  const player = shown.players[0];
  const types = player.y > 0 ? ['spike'] : ['receive', 'set'];
  const inReach =
    !replay && ball.active && !ball.grounded &&
    (types.some((type) => reach(player, ball, type) !== null) || blockReach(player, ball) !== null);
  reachRing.update(characters[0].group.position, inReach);

  view.update(characters[0].group.position, frame, {
    ball: flying,
    landing: replay ? null : prediction,
    serving: !replay && game.phase === 'serve' && game.serverId === 0,
    replay: replay !== null,
  });
  aim.update(input.pointer, view.camera);
  staminaBar.style.width = `${player.stamina * 100}%`;
  hud.update(game, drill, settings.hints);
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
