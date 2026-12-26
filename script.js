"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const coinsEl = document.getElementById("coins");
const speedEl = document.getElementById("speed");
const bestEl = document.getElementById("best");
const overlay = document.getElementById("overlay");
const startButton = document.getElementById("startButton");
const pauseButton = document.getElementById("pauseButton");
const restartButton = document.getElementById("restartButton");

const W = canvas.width;
const H = canvas.height;
const HORIZON = 205;
const PLAYER_Y = 535;
let best = Number(localStorage.getItem("metro-rush-best") || 0);
let state;
let lastTime = 0;
let touchStart = null;

function resetGame() {
  state = {
    running: false, paused: false, over: false,
    score: 0, coins: 0, distance: 0, speed: 34,
    lane: 0, laneX: 0,
    jump: 0, jumpVelocity: 0, sliding: 0,
    runPhase: 0, trackOffset: 0, spawnTimer: 0, coinTimer: 0,
    obstacles: [], coinsList: [], particles: [],
    shake: 0, flash: 0,
  };
  updateHud();
  draw();
}

function updateHud() {
  scoreEl.textContent = Math.floor(state.score);
  coinsEl.textContent = state.coins;
  speedEl.textContent = `${(state.speed / 34).toFixed(1)}x`;
  bestEl.textContent = best;
  pauseButton.textContent = state.paused ? "Resume" : "Pause";
}

function startGame() {
  if (state.over) resetGame();
  state.running = true;
  state.paused = false;
  overlay.classList.add("hidden");
  updateHud();
}

function endGame() {
  state.running = false;
  state.over = true;
  state.shake = 14;
  best = Math.max(best, Math.floor(state.score));
  localStorage.setItem("metro-rush-best", String(best));
  overlay.querySelector("h1").textContent = "Caught!";
  overlay.querySelector("p").textContent = `Score: ${Math.floor(state.score)} • Coins: ${state.coins} • Best: ${best}`;
  startButton.textContent = "Run again";
  overlay.classList.remove("hidden");
  updateHud();
}

function moveLeft() { if (state.running && !state.paused) state.lane = Math.max(-1, state.lane - 1); }
function moveRight() { if (state.running && !state.paused) state.lane = Math.min(1, state.lane + 1); }
function jump() {
  if (!state.running || state.paused) return;
  if (state.jump <= 0) { state.jumpVelocity = 780; state.sliding = 0; }
}
function slide() {
  if (!state.running || state.paused) return;
  if (state.jump > 0) state.jumpVelocity = Math.min(state.jumpVelocity, -900);
  state.sliding = 0.62;
}

function spawnObstacle() {
  const lanes = [-1, 0, 1].sort(() => Math.random() - 0.5);
  const blockedCount = state.score > 900 && Math.random() < 0.42 ? 2 : 1;
  for (let i = 0; i < blockedCount; i++) {
    const roll = Math.random();
    const type = roll < 0.42 ? "train" : roll < 0.72 ? "barrier" : "sign";
    state.obstacles.push({ lane: lanes[i], z: 115, type, passed: false, hue: Math.random() });
  }
}

function spawnCoins() {
  const lane = [-1, 0, 1][Math.floor(Math.random() * 3)];
  const count = 5 + Math.floor(Math.random() * 5);
  const arc = Math.random() < 0.45;
  for (let i = 0; i < count; i++) {
    state.coinsList.push({ lane, z: 112 + i * 5.2, height: arc ? Math.sin((i / (count - 1)) * Math.PI) * 72 : 0, taken: false, spin: Math.random() * 6 });
  }
}

function project(lane, z) {
  const t = Math.max(0, Math.min(1, 1 - z / 120));
  const scale = 0.12 + Math.pow(t, 1.65) * 1.05;
  const y = HORIZON + Math.pow(t, 1.55) * (PLAYER_Y - HORIZON);
  const laneSpacing = 28 + Math.pow(t, 1.5) * 112;
  return { x: W / 2 + lane * laneSpacing, y, scale, t };
}

function burst(x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 190;
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 70, life: 0.45 + Math.random() * 0.35, color, r: 2 + Math.random() * 4 });
  }
}

function update(dt) {
  state.distance += state.speed * dt;
  state.score += state.speed * dt * 1.7;
  state.speed = Math.min(82, 34 + state.distance / 95);
  state.trackOffset = (state.trackOffset + state.speed * dt) % 10;
  state.runPhase += dt * (9 + state.speed * 0.12);
  state.laneX += (state.lane - state.laneX) * Math.min(1, dt * 11);

  if (state.jump > 0 || state.jumpVelocity > 0) {
    state.jump += state.jumpVelocity * dt;
    state.jumpVelocity -= 2100 * dt;
    if (state.jump <= 0) { state.jump = 0; state.jumpVelocity = 0; burst(playerScreenX(), PLAYER_Y + 28, "#e2e8f0", 8); }
  }
  if (state.sliding > 0) state.sliding -= dt;

  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnObstacle();
    state.spawnTimer = Math.max(0.72, 1.45 - state.speed / 95) * (0.82 + Math.random() * 0.36);
  }
  state.coinTimer -= dt;
  if (state.coinTimer <= 0) {
    spawnCoins();
    state.coinTimer = 1.5 + Math.random() * 1.7;
  }

  for (const obstacle of state.obstacles) obstacle.z -= state.speed * dt;
  for (const coin of state.coinsList) { coin.z -= state.speed * dt; coin.spin += dt * 7; }

  for (const coin of state.coinsList) {
    if (!coin.taken && coin.z < 3.2 && coin.z > -2 && Math.abs(coin.lane - state.laneX) < 0.48) {
      const playerHeight = state.jump + (state.sliding > 0 ? 18 : 58);
      if (Math.abs(playerHeight - (58 + coin.height)) < 82) {
        coin.taken = true;
        state.coins += 1;
        state.score += 25;
        const p = project(coin.lane, Math.max(0, coin.z));
        burst(p.x, p.y - 58 - coin.height, "#facc15", 10);
      }
    }
  }

  for (const obstacle of state.obstacles) {
    if (!obstacle.passed && obstacle.z < 2.4 && obstacle.z > -2.4 && Math.abs(obstacle.lane - state.laneX) < 0.52) {
      const safe =
        (obstacle.type === "barrier" && state.jump > 62) ||
        (obstacle.type === "sign" && state.sliding > 0 && state.jump < 25);
      if (!safe) {
        obstacle.passed = true;
        burst(playerScreenX(), PLAYER_Y - 55, "#fb7185", 26);
        endGame();
        return;
      }
      obstacle.passed = true;
      state.score += 40;
    }
    if (obstacle.z < -4 && !obstacle.passed) { obstacle.passed = true; state.score += 15; }
  }

  state.obstacles = state.obstacles.filter((o) => o.z > -10);
  state.coinsList = state.coinsList.filter((c) => !c.taken && c.z > -8);
  state.particles = state.particles.filter((p) => {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; p.life -= dt;
    return p.life > 0;
  });
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);
  updateHud();
}

function playerScreenX() { return W / 2 + state.laneX * 140; }

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 30);
  sky.addColorStop(0, "#38bdf8"); sky.addColorStop(0.72, "#bae6fd"); sky.addColorStop(1, "#fef3c7");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#fde047";
  ctx.beginPath(); ctx.arc(364, 58, 31, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.92)";
  for (const [x, y, s] of [[62, 58, 1], [255, 42, 0.75], [150, 96, 0.6]]) {
    const drift = ((state.distance * 0.35 + x) % (W + 130)) - 65;
    ctx.beginPath();
    ctx.ellipse(drift, y, 38 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(drift + 28 * s, y + 3, 30 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // City buildings on both sides.
  const buildingColors = ["#64748b", "#7c6aae", "#4f7f9b", "#9a6b8f", "#5b8a72"];
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 7; i++) {
      const depth = ((i * 18 + state.distance * 0.72) % 126);
      const p = project(side * 2.05, 120 - depth);
      const bw = 58 * p.scale + 12;
      const bh = (95 + ((i * 37) % 75)) * p.scale;
      ctx.fillStyle = buildingColors[(i + (side > 0 ? 2 : 0)) % buildingColors.length];
      ctx.fillRect(p.x - bw / 2, p.y - bh, bw, bh);
      ctx.fillStyle = "rgba(254,240,138,.88)";
      const rows = Math.max(2, Math.floor(bh / 22));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < 3; c++) {
          if ((r + c + i) % 3 !== 0) ctx.fillRect(p.x - bw / 2 + 7 + c * bw / 3.2, p.y - bh + 9 + r * 19 * p.scale, Math.max(2, bw * 0.14), Math.max(2, 8 * p.scale));
        }
      }
    }
  }

  // Ground and tracks.
  ctx.fillStyle = "#475569";
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(W * 0.31, HORIZON); ctx.lineTo(W * 0.69, HORIZON); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#64748b";
  ctx.beginPath();
  ctx.moveTo(W * 0.08, H); ctx.lineTo(W * 0.37, HORIZON); ctx.lineTo(W * 0.63, HORIZON); ctx.lineTo(W * 0.92, H); ctx.closePath(); ctx.fill();

  for (let i = 0; i < 17; i++) {
    const z = ((i * 8 + state.trackOffset) % 128);
    const p = project(0, 120 - z);
    const width = 42 + p.t * 330;
    ctx.fillStyle = i % 2 ? "rgba(30,41,59,.55)" : "rgba(100,116,139,.75)";
    ctx.fillRect(W / 2 - width / 2, p.y, width, 2 + p.t * 8);
  }

  for (const lane of [-1, 0, 1]) {
    for (const offset of [-0.34, 0.34]) {
      const top = project(lane + offset, 118);
      const bottom = project(lane + offset, 0);
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(bottom.x, bottom.y + 55); ctx.stroke();
      ctx.strokeStyle = "rgba(15,23,42,.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(top.x + 2, top.y); ctx.lineTo(bottom.x + 3, bottom.y + 55); ctx.stroke();
    }
  }
}

function drawCoin(coin) {
  const p = project(coin.lane, coin.z);
  const bob = Math.sin(coin.spin) * 3 * p.scale;
  const y = p.y - (58 + coin.height) * p.scale + bob;
  const r = 17 * p.scale;
  const squash = Math.max(0.22, Math.abs(Math.cos(coin.spin)));
  ctx.save();
  ctx.translate(p.x, y);
  ctx.scale(squash, 1);
  ctx.fillStyle = "#f59e0b";
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fde047";
  ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#b45309";
  ctx.font = `900 ${Math.max(8, r)}px Arial`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("★", 0, 1);
  ctx.restore();
}

function drawObstacle(obstacle) {
  const p = project(obstacle.lane, obstacle.z);
  const s = p.scale;
  ctx.fillStyle = "rgba(15,23,42,.28)";
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 8 * s, 58 * s, 11 * s, 0, 0, Math.PI * 2); ctx.fill();

  if (obstacle.type === "train") {
    const w = 118 * s, h = 190 * s, x = p.x - w / 2, y = p.y - h;
    const colors = [["#2563eb", "#1d4ed8"], ["#dc2626", "#991b1b"], ["#059669", "#065f46"], ["#7c3aed", "#5b21b6"]];
    const [main, dark] = colors[Math.floor(obstacle.hue * colors.length) % colors.length];
    ctx.fillStyle = dark; roundedRect(x - 5 * s, y + 14 * s, w + 10 * s, h - 8 * s, 18 * s); ctx.fill();
    ctx.fillStyle = main; roundedRect(x, y, w, h, 18 * s); ctx.fill();
    ctx.fillStyle = "#dbeafe"; roundedRect(x + 13 * s, y + 24 * s, w - 26 * s, 48 * s, 10 * s); ctx.fill();
    ctx.fillStyle = "rgba(15,23,42,.72)";
    ctx.fillRect(p.x - 2 * s, y + 24 * s, 4 * s, 48 * s);
    ctx.fillStyle = "#f8fafc"; roundedRect(x + 17 * s, y + 88 * s, w - 34 * s, 28 * s, 8 * s); ctx.fill();
    ctx.fillStyle = dark; ctx.font = `900 ${Math.max(8, 19 * s)}px Arial`; ctx.textAlign = "center";
    ctx.fillText("METRO", p.x, y + 108 * s);
    for (const dx of [-36, 36]) {
      ctx.fillStyle = "#fef08a"; ctx.beginPath(); ctx.arc(p.x + dx * s, y + 142 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(p.x + dx * s, y + 142 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#111827"; ctx.fillRect(x + 8 * s, p.y - 18 * s, w - 16 * s, 18 * s);
  } else if (obstacle.type === "barrier") {
    const w = 122 * s, h = 58 * s, x = p.x - w / 2, y = p.y - h;
    ctx.fillStyle = "#334155";
    ctx.fillRect(x + 8 * s, y + 18 * s, 10 * s, h - 10 * s);
    ctx.fillRect(x + w - 18 * s, y + 18 * s, 10 * s, h - 10 * s);
    ctx.save();
    ctx.beginPath(); roundedRect(x, y, w, 34 * s, 8 * s); ctx.clip();
    for (let i = -2; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#f8fafc" : "#f97316";
      ctx.beginPath();
      ctx.moveTo(x + i * 24 * s, y + 36 * s);
      ctx.lineTo(x + (i + 1) * 24 * s, y);
      ctx.lineTo(x + (i + 2) * 24 * s, y);
      ctx.lineTo(x + (i + 1) * 24 * s, y + 36 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = "#7c2d12"; ctx.lineWidth = Math.max(1, 3 * s);
    roundedRect(x, y, w, 34 * s, 8 * s); ctx.stroke();
  } else {
    const w = 126 * s, x = p.x - w / 2, top = p.y - 178 * s;
    ctx.fillStyle = "#334155";
    ctx.fillRect(x + 5 * s, top, 9 * s, 178 * s);
    ctx.fillRect(x + w - 14 * s, top, 9 * s, 178 * s);
    ctx.fillStyle = "#0f766e"; roundedRect(x, top, w, 62 * s, 10 * s); ctx.fill();
    ctx.strokeStyle = "#ccfbf1"; ctx.lineWidth = Math.max(1, 3 * s); roundedRect(x, top, w, 62 * s, 10 * s); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = `900 ${Math.max(8, 22 * s)}px Arial`; ctx.textAlign = "center";
    ctx.fillText("SLIDE ↓", p.x, top + 40 * s);
  }
}

function drawPlayer() {
  const x = playerScreenX();
  const groundY = PLAYER_Y + 34;
  const jumpY = state.jump;
  const sliding = state.sliding > 0 && state.jump <= 0;
  const bob = state.running && !sliding && state.jump <= 0 ? Math.abs(Math.sin(state.runPhase)) * 7 : 0;
  const y = PLAYER_Y - jumpY - bob;
  const lean = (state.lane - state.laneX) * 0.24;

  ctx.fillStyle = "rgba(15,23,42,.34)";
  ctx.beginPath();
  ctx.ellipse(x, groundY, 42 - Math.min(18, jumpY * 0.09), 10 - Math.min(4, jumpY * 0.02), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  if (sliding) ctx.scale(1.08, 0.58);

  const swing = Math.sin(state.runPhase);
  const airPose = state.jump > 0;
  const legA = airPose ? 0.75 : swing;
  const legB = airPose ? -0.45 : -swing;

  // Legs and shoes.
  ctx.lineCap = "round";
  for (const [leg, color] of [[legA, "#2563eb"], [legB, "#1d4ed8"]]) {
    const hipX = leg === legA ? -13 : 13;
    const kneeX = hipX + leg * 17;
    const footX = hipX + leg * 29;
    const footY = 58 - Math.max(0, leg) * 15;
    ctx.strokeStyle = color; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.moveTo(hipX, 24); ctx.lineTo(kneeX, 43); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.fillStyle = "#ef4444";
    roundedRect(footX - 13, footY - 4, 28, 11, 5); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillRect(footX - 13, footY + 4, 28, 3);
  }

  // Backpack and torso.
  ctx.fillStyle = "#f97316"; roundedRect(-27, -42, 54, 70, 17); ctx.fill();
  ctx.fillStyle = "#fb923c"; roundedRect(-20, -35, 40, 48, 13); ctx.fill();
  ctx.fillStyle = "#0ea5e9"; roundedRect(-15, -25, 30, 25, 8); ctx.fill();
  ctx.fillStyle = "#fef08a"; ctx.beginPath(); ctx.arc(0, -12, 7, 0, Math.PI * 2); ctx.fill();

  // Arms.
  for (const [arm, side] of [[-swing, -1], [swing, 1]]) {
    const shoulderX = side * 27;
    const handX = shoulderX + side * 12 + arm * 9;
    const handY = 8 + arm * 17 - (airPose ? 24 : 0);
    ctx.strokeStyle = "#f2b183"; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(shoulderX, -30); ctx.lineTo(side * 39, -8 + arm * 8); ctx.lineTo(handX, handY); ctx.stroke();
    ctx.fillStyle = "#22c55e"; ctx.beginPath(); ctx.arc(shoulderX, -31, 12, 0, Math.PI * 2); ctx.fill();
  }

  // Head and cap, seen from behind.
  ctx.fillStyle = "#8d5524"; ctx.beginPath(); ctx.arc(0, -58, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2b183"; ctx.beginPath(); ctx.arc(0, -51, 19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#dc2626";
  ctx.beginPath(); ctx.arc(0, -64, 25, Math.PI, Math.PI * 2); ctx.fill();
  roundedRect(-27, -68, 54, 12, 6); ctx.fill();
  ctx.fillStyle = "#991b1b"; roundedRect(-15, -78, 30, 10, 5); ctx.fill();

  ctx.restore();
}

function draw() {
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  drawBackground();

  const objects = [
    ...state.coinsList.map((coin) => ({ z: coin.z, draw: () => drawCoin(coin) })),
    ...state.obstacles.map((obstacle) => ({ z: obstacle.z, draw: () => drawObstacle(obstacle) })),
  ].sort((a, b) => b.z - a.z);
  for (const object of objects) object.draw();

  drawPlayer();

  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (state.paused && state.running) {
    ctx.fillStyle = "rgba(15,23,42,.48)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff"; ctx.font = "900 40px Arial"; ctx.textAlign = "center";
    ctx.fillText("Paused", W / 2, H / 2);
  }
  ctx.restore();
}

function loop(timestamp) {
  const dt = Math.min(0.033, lastTime ? (timestamp - lastTime) / 1000 : 0.016);
  lastTime = timestamp;
  if (state.running && !state.paused) update(dt);
  else if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);
  draw();
  requestAnimationFrame(loop);
}

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) event.preventDefault();
  if (key === "arrowleft" || key === "a") moveLeft();
  else if (key === "arrowright" || key === "d") moveRight();
  else if (key === "arrowup" || key === "w") jump();
  else if (key === "arrowdown" || key === "s") slide();
  else if (key === " " && state.running) { state.paused = !state.paused; updateHud(); }
});

canvas.addEventListener("touchstart", (event) => {
  const touch = event.changedTouches[0];
  touchStart = { x: touch.clientX, y: touch.clientY, time: Date.now() };
}, { passive: true });

canvas.addEventListener("touchend", (event) => {
  if (!touchStart) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  touchStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) (dx > 0 ? moveRight : moveLeft)();
  else (dy > 0 ? slide : jump)();
}, { passive: true });

let mouseStart = null;
canvas.addEventListener("pointerdown", (event) => { mouseStart = { x: event.clientX, y: event.clientY }; });
canvas.addEventListener("pointerup", (event) => {
  if (!mouseStart || event.pointerType === "touch") return;
  const dx = event.clientX - mouseStart.x;
  const dy = event.clientY - mouseStart.y;
  mouseStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) (dx > 0 ? moveRight : moveLeft)();
  else (dy > 0 ? slide : jump)();
});

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", () => { resetGame(); startGame(); });
pauseButton.addEventListener("click", () => {
  if (!state.running) return;
  state.paused = !state.paused;
  updateHud();
});

resetGame();
requestAnimationFrame(loop);
