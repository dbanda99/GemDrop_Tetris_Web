/* GemDrop Tetris (HTML/CSS/JS)
   - Classic + Gemstones variants
   - Local highscores
   - Desktop + mobile gestures
*/

(() => {
  "use strict";

  // --- DOM ---
  const $ = (sel) => document.querySelector(sel);
  const safeOn = (el, ev, fn, opts) => { if (el) el.addEventListener(ev, fn, opts); };
  const screenMenu = $("#screenMenu");
  const screenGame = $("#screenGame");
  const btnStart = $("#btnStart");
  const btnHow = $("#btnHow");
  const howModal = $("#howModal");
  const btnCloseHow = $("#btnCloseHow");
  const btnBack = $("#btnBack");
  const btnPause = $("#btnPause");
  const btnResume = $("#btnResume");
  const btnRestart = $("#btnRestart");
  const btnMenu = $("#btnMenu");
  const overlay = $("#overlay");
  const overlayTitle = $("#overlayTitle");
  const overlayText = $("#overlayText");

  const menuHighscoreEl = $("#menuHighscore");
  const menuBestLinesEl = $("#menuBestLines");
  const highscoreEl = $("#highscore");
  const scoreEl = $("#score");
  const levelEl = $("#level");
  const linesEl = $("#lines");
  const variantLabel = $("#variantLabel");
  const yearEl = $("#year");

  const audioMenu = $("#audioMenu");
  const audioGame = $("#audioGame");

  // --- Audio Settings (local) ---
  const btnSettings = $("#btnSettings");
  const btnSettingsTop = $("#btnSettingsTop");
  const settingsModal = $("#settingsModal");
  const btnCloseSettings = $("#btnCloseSettings");
  const btnSettingsDone = $("#btnSettingsDone");
  const masterVolEl = $("#masterVol");
  const masterVolVal = $("#masterVolVal");
  const musicVolEl = $("#musicVol");
  const musicVolVal = $("#musicVolVal");
  const sfxVolEl = $("#sfxVol");
  const sfxVolVal = $("#sfxVolVal");
  const muteAllEl = $("#muteAll");
  const audioHint = $("#audioHint");

  let masterVol = 0.80; // 0..1
  let musicVol = 0.70;  // 0..1 (music only)
  let sfxVol = 0.60;    // 0..1 (sfx only)
  let muteAll = false;

  const AUDIO_KEY = "gemdrop_audio_v1";

  function loadAudioSettings(){
    try{
      const raw = localStorage.getItem(AUDIO_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s.masterVol === "number") masterVol = Math.min(1, Math.max(0, s.masterVol));
      if (typeof s.musicVol === "number") musicVol = Math.min(1, Math.max(0, s.musicVol));
      if (typeof s.sfxVol === "number") sfxVol = Math.min(1, Math.max(0, s.sfxVol));
      if (typeof s.muteAll === "boolean") muteAll = s.muteAll;
    }catch{}
  }

  function saveAudioSettings(){
    try{
      localStorage.setItem(AUDIO_KEY, JSON.stringify({ masterVol, musicVol, sfxVol, muteAll }));
    }catch{}
  }

  function applyAudioSettings(){
    try{
      const mv = muteAll ? 0 : (masterVol * musicVol);
      if (audioMenu) audioMenu.volume = mv;
      if (audioGame) audioGame.volume = mv;

      if (masterVolEl) masterVolEl.value = String(Math.round(masterVol*100));
      if (musicVolEl) musicVolEl.value = String(Math.round(musicVol*100));
      if (sfxVolEl) sfxVolEl.value = String(Math.round(sfxVol*100));
      if (muteAllEl) muteAllEl.checked = !!muteAll;

      if (masterVolVal) masterVolVal.textContent = `${Math.round(masterVol*100)}%`;
      if (musicVolVal) musicVolVal.textContent = `${Math.round(musicVol*100)}%`;
      if (sfxVolVal) sfxVolVal.textContent = `${Math.round(sfxVol*100)}%`;
    }catch{}
  }

  function openSettings(){
    if (!settingsModal) return;
    applyAudioSettings();
    settingsModal.hidden = false;
    if (audioHint) audioHint.hidden = true;
  }

  function closeSettings(){
    if (!settingsModal) return;
    settingsModal.hidden = true;
  }

  async function tryAutoplayMenu(){
    if (!audioMenu) return;
    if (muteAll) return;
    try{
      audioMenu.currentTime = 0;
      await audioMenu.play();
    }catch{
      // Autoplay might be blocked; show hint in settings.
      if (audioHint) audioHint.hidden = false;
    }
  }

  async function unlockAudioOnGesture(){
    // Called once on first pointerdown if autoplay was blocked
    try{
      if (muteAll) return;
      const inMenu = screenMenu && screenMenu.classList.contains("screen--active");
      const target = inMenu ? audioMenu : audioGame;
      if (!target) return;
      if (target.paused){
        if (!inMenu) target.currentTime = 0;
        await target.play();
      }
      if (audioHint) audioHint.hidden = true;
    }catch{}
  }

  // SFX
  const sfxClear = $("#sfxClear");
  const sfxLock = $("#sfxLock");
  const sfxGameOver = $("#sfxGameOver");
  const playSfx = (el, vol=0.6) => {
    if (!el) return;
    try {
      const a = el.cloneNode(true);
      a.volume = (muteAll ? 0 : (vol * sfxVol * masterVol));
      a.play();
    } catch {}
  };

  const canvas = $("#gameCanvas");
  const ctx = canvas.getContext("2d");
  const nextCanvas = $("#nextCanvas");
  const nctx = nextCanvas.getContext("2d");

  // on-screen controls
  const ctlLeft = $("#ctlLeft");
  const ctlRight = $("#ctlRight");
  const ctlRotate = $("#ctlRotate");
  const ctlDown = $("#ctlDown");
  const ctlDrop = $("#ctlDrop");

  yearEl.textContent = new Date().getFullYear();

  // --- Storage keys ---
  const storageKey = (variant) => `gemdrop:${variant}:best`;
  const storageLinesKey = (variant) => `gemdrop:${variant}:bestLines`;

  // --- Game constants ---
  const COLS = 10;
  const ROWS = 20;
  const HIDDEN_ROWS = 2; // for spawn
  const CELL = 36;       // logical size, canvas will scale
  const PREVIEW_CELL = 16;
  const PREVIEW_COLS = 8;
  const PREVIEW_ROWS = 8;

  const VARIANTS = {
    classic: { name: "Classic" },
    gems: { name: "Gemstones" },
  };

  // Standard tetromino definitions (4x4 matrices per rotation)
  // Using minimal bounding boxes for draw simplicity.
  const SHAPES = {
    I: [
      [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
      [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]],
      [[0,0,0,0],[0,0,0,0],[1,1,1,1],[0,0,0,0]],
      [[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0]],
    ],
    O: [
      [[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
      [[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
      [[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
      [[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
    ],
    T: [
      [[0,1,0,0],[1,1,1,0],[0,0,0,0],[0,0,0,0]],
      [[0,1,0,0],[0,1,1,0],[0,1,0,0],[0,0,0,0]],
      [[0,0,0,0],[1,1,1,0],[0,1,0,0],[0,0,0,0]],
      [[0,1,0,0],[1,1,0,0],[0,1,0,0],[0,0,0,0]],
    ],
    S: [
      [[0,1,1,0],[1,1,0,0],[0,0,0,0],[0,0,0,0]],
      [[0,1,0,0],[0,1,1,0],[0,0,1,0],[0,0,0,0]],
      [[0,0,0,0],[0,1,1,0],[1,1,0,0],[0,0,0,0]],
      [[1,0,0,0],[1,1,0,0],[0,1,0,0],[0,0,0,0]],
    ],
    Z: [
      [[1,1,0,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
      [[0,0,1,0],[0,1,1,0],[0,1,0,0],[0,0,0,0]],
      [[0,0,0,0],[1,1,0,0],[0,1,1,0],[0,0,0,0]],
      [[0,1,0,0],[1,1,0,0],[1,0,0,0],[0,0,0,0]],
    ],
    J: [
      [[1,0,0,0],[1,1,1,0],[0,0,0,0],[0,0,0,0]],
      [[0,1,1,0],[0,1,0,0],[0,1,0,0],[0,0,0,0]],
      [[0,0,0,0],[1,1,1,0],[0,0,1,0],[0,0,0,0]],
      [[0,1,0,0],[0,1,0,0],[1,1,0,0],[0,0,0,0]],
    ],
    L: [
      [[0,0,1,0],[1,1,1,0],[0,0,0,0],[0,0,0,0]],
      [[0,1,0,0],[0,1,0,0],[0,1,1,0],[0,0,0,0]],
      [[0,0,0,0],[1,1,1,0],[1,0,0,0],[0,0,0,0]],
      [[1,1,0,0],[0,1,0,0],[0,1,0,0],[0,0,0,0]],
    ],
  };

  const PIECES = /** @type {const} */ (["I","O","T","S","Z","J","L"]);

  const CLASSIC_COLORS = {
    I: "#11b0ff",
    O: "#f5d90a",
    T: "#8d60ff",
    S: "#57cc5a",
    Z: "#ff3a3a",
    J: "#2e7dff",
    L: "#f1b600",
    GHOST: "rgba(255,255,255,0.12)",
    GRID: "rgba(255,255,255,0.10)",
    BOARD: "rgba(0,0,0,0.20)",
  };

  // For Gemstones variant, we map each piece to one image tile
  const GEM_TILES = {
    O: "assets/variants/gems/pork.png",
    I: "assets/variants/gems/pork.png",
    Z: "assets/variants/gems/pork.png",
    S: "assets/variants/gems/pork.png",
    L: "assets/variants/gems/pork.png",
    T: "assets/variants/gems/pork.png",
    J: "assets/variants/gems/pork.png",
  };

  // --- Helpers ---
  function clamp(n, a, b){ return Math.max(a, Math.min(b, n)); }
  function now(){ return performance.now(); }

  function createMatrix(rows, cols, fill=0){
    return Array.from({length: rows}, () => Array(cols).fill(fill));
  }

  function deepCopyMatrix(m){
    return m.map(r => r.slice());
  }

  function getGravityMs(level){
    // Starts around 850ms and speeds up; capped
    return Math.max(80, 900 - (level-1) * 70);
  }

  function scoreForLines(lines, level){
    // Classic-ish scoring
    if (lines === 1) return 40 * level;
    if (lines === 2) return 100 * level;
    if (lines === 3) return 300 * level;
    if (lines === 4) return 1200 * level;
    return 0;
  }

  // --- Asset loading for gem tiles ---
  const gemImages = new Map();
  async function loadGemImages(){
    const entries = Object.entries(GEM_TILES);
    await Promise.all(entries.map(([k, src]) => {
      return new Promise((resolve) => {
        const im = new Image();
        im.onload = () => { gemImages.set(k, im); resolve(); };
        im.onerror = () => resolve(); // fail soft
        im.src = src;
      });
    }));
  }

  // --- Game state ---
  let state = null;

  function freshState(variant){
    return {
      variant,
      board: createMatrix(ROWS + HIDDEN_ROWS, COLS, 0),
      active: null,
      queue: [],
      bag: [],
      score: 0,
      lines: 0,
      level: 1,
      highscore: readHighscore(variant),
      bestLines: readBestLines(variant),
      gameOver: false,
      paused: false,
      lastTick: now(),
      dropAcc: 0,
      lockAcc: 0,
      lockDelay: 350,
      showHintUntil: now() + 4000,
    };
  }

  function readHighscore(variant){
    const v = Number(localStorage.getItem(storageKey(variant)) || "0");
    return Number.isFinite(v) ? v : 0;
  }
  function readBestLines(variant){
    const v = Number(localStorage.getItem(storageLinesKey(variant)) || "0");
    return Number.isFinite(v) ? v : 0;
  }
  function writeBest(variant, score, lines){
    const curScore = readHighscore(variant);
    if (score > curScore) localStorage.setItem(storageKey(variant), String(score));
    const curLines = readBestLines(variant);
    if (lines > curLines) localStorage.setItem(storageLinesKey(variant), String(lines));
  }

  function currentVariant(){
    const checked = document.querySelector("input[name='variant']:checked");
    return checked ? checked.value : "classic";
  }

  function setScreen(which){
    if (which === "menu"){
      screenMenu.classList.add("screen--active");
      screenGame.classList.remove("screen--active");
      document.body.classList.remove("inGame");

      // Switch to menu music (restart)
      try{
        if (audioGame && !audioGame.paused) audioGame.pause();
        if (audioMenu){
          audioMenu.currentTime = 0;
          if (!muteAll) audioMenu.play().catch(()=>{});
        }
      }catch{}
    } else {
      screenMenu.classList.remove("screen--active");
      screenGame.classList.add("screen--active");
      document.body.classList.add("inGame");

      // Switch to game music (restart)
      try{
        if (audioMenu && !audioMenu.paused) audioMenu.pause();
        if (audioGame){
          audioGame.currentTime = 0;
          if (!muteAll) audioGame.play().catch(()=>{});
        }
      }catch{}
    }
  }

  function updateMenuStats(){
    const v = currentVariant();
    menuHighscoreEl.textContent = String(readHighscore(v));
    menuBestLinesEl.textContent = String(readBestLines(v));
  }

  document.querySelectorAll("input[name='variant']").forEach(el => {
    el.addEventListener("change", updateMenuStats);
  });

  // --- Tetromino operations ---
  function makePiece(type){
    return {
      type,
      rot: 0,
      x: 3,
      y: 0,
    };
  }

  function ensureQueue(){
    while (state.queue.length < 5){
      if (state.bag.length === 0){
        state.bag = shuffle([...PIECES]);
      }
      state.queue.push(state.bag.pop());
    }
  }

  function spawn(){
    ensureQueue();
    const t = state.queue.shift();
    ensureQueue();
    const p = makePiece(t);
    p.x = 3;
    p.y = 0; // in hidden rows
    state.active = p;

    if (collides(state.board, p, p.x, p.y, p.rot)){
      // game over immediately
      state.gameOver = true;
      playSfx(sfxGameOver, 0.7);
      if (!audioGame.paused) audioGame.pause();
      openOverlay("Game Over", "Tap Restart or go back to the menu.");
      writeBest(state.variant, state.score, state.lines);
      syncHud();
    }
  }

  function collides(board, piece, x, y, rot){
    const shape = SHAPES[piece.type][rot];
    for (let r=0; r<4; r++){
      for (let c=0; c<4; c++){
        if (!shape[r][c]) continue;
        const bx = x + c;
        const by = y + r;
        if (bx < 0 || bx >= COLS) return true;
        if (by >= ROWS + HIDDEN_ROWS) return true;
        if (by >= 0 && board[by][bx]) return true;
      }
    }
    return false;
  }

  function merge(board, piece){
    const shape = SHAPES[piece.type][piece.rot];
    for (let r=0; r<4; r++){
      for (let c=0; c<4; c++){
        if (!shape[r][c]) continue;
        const bx = piece.x + c;
        const by = piece.y + r;
        if (by >= 0 && by < ROWS + HIDDEN_ROWS && bx >= 0 && bx < COLS){
          board[by][bx] = piece.type;
        }
      }
    }
  }

  function clearLines(){
    let cleared = 0;
    for (let r=0; r<ROWS + HIDDEN_ROWS; r++){
      if (r < HIDDEN_ROWS) continue;
      if (state.board[r].every(v => v !== 0)){
        state.board.splice(r, 1);
        state.board.unshift(Array(COLS).fill(0));
        cleared++;
      }
    }
    if (cleared > 0){
      state.lines += cleared;
      state.score += scoreForLines(cleared, state.level);
      const newLevel = 1 + Math.floor(state.lines / 10);
      state.level = newLevel;
      playSfx(sfxClear, 0.55);
    }
  }

  function move(dx){
    const p = state.active;
    const nx = p.x + dx;
    if (!collides(state.board, p, nx, p.y, p.rot)){
      p.x = nx;
      state.lockAcc = 0;
    }
  }

  function softDrop(){
    const p = state.active;
    const ny = p.y + 1;
    if (!collides(state.board, p, p.x, ny, p.rot)){
      p.y = ny;
      state.score += 1; // tiny reward for soft drop
      return true;
    }
    return false;
  }

  function hardDrop(){
    const p = state.active;
    let dist = 0;
    while (!collides(state.board, p, p.x, p.y + 1, p.rot)){
      p.y += 1;
      dist++;
    }
    state.score += dist * 2;
    lock();
  }

  function lock(){
    merge(state.board, state.active);
    playSfx(sfxLock, 0.42);
    clearLines();
    state.lockAcc = 0;
    spawn();
  }

  function rotate(dir){
    const p = state.active;
    const from = p.rot;
    const to = (p.rot + dir + 4) % 4;

    // basic wall kicks (good enough for web arcade feel)
    // Try small offsets first
    const kicks = (p.type === "I")
      ? [[0,0], [-2,0], [1,0], [-2,-1], [1,2], [0,-1], [0,1]]
      : [[0,0], [-1,0], [1,0], [0,-1], [0,1], [-2,0], [2,0]];
    for (const [kx, ky] of kicks){
      if (!collides(state.board, p, p.x + kx, p.y + ky, to)){
        p.x += kx;
        p.y += ky;
        p.rot = to;
        state.lockAcc = 0;
        return;
      }
    }
    p.rot = from;
  }

  function shuffle(arr){
    for (let i=arr.length-1; i>0; i--){
      const j = (Math.random() * (i+1)) | 0;
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // --- Rendering ---
  function resizeCanvases(){
    // Fit the board to the available viewport height so you don't need to scroll to see the full board.
    const wrap = canvas.parentElement;
    const topBar = document.querySelector(".topBar");
    const topH = topBar ? topBar.getBoundingClientRect().height : 0;

    const isMobile = window.matchMedia("(max-width: 899px)").matches;

    let extrasH = 0;
    if (isMobile){
      const hud = document.querySelector(".hudSection");
      const ctl = document.querySelector(".controlSection");
      extrasH += hud ? hud.getBoundingClientRect().height : 0;
      extrasH += ctl ? ctl.getBoundingClientRect().height : 0;
    }

    // Expose topbar height to CSS
    document.documentElement.style.setProperty("--topbar-h", `${Math.ceil(topH)}px`);

    const ratio = (ROWS / COLS); // board aspect ratio
    const availableH = Math.max(240, window.innerHeight - topH - extrasH - 24);
    const wrapW = wrap.getBoundingClientRect().width || wrap.clientWidth || 0;
    const fallbackW = Math.min(window.innerWidth - 24, 520);
    const availableW = Math.min((wrapW > 200 ? wrapW : fallbackW), 520);

    // Height-first fit (board is tall)
    let targetH = Math.min(availableH, availableW * ratio);
    let targetW = targetH / ratio;

    if (targetW > availableW){
      targetW = availableW;
      targetH = targetW * ratio;
    }

    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = `${targetW}px`;
    canvas.style.height = `${targetH}px`;
    canvas.width = Math.floor(targetW * dpr);
    canvas.height = Math.floor(targetH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // next canvas (CSS controls visual size)
    const nW = Math.min(180, nextCanvas.clientWidth || 160);
    nextCanvas.width = Math.floor(nW * dpr);
    nextCanvas.height = Math.floor(nW * dpr);
    nctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // If the canvas measured too small (some mobile browsers), retry shortly after layout settles.
    if (isMobile){
      const bw = canvas.getBoundingClientRect().width;
      if (bw && bw < 200) setTimeout(resizeCanvases, 80);
    }
  }

  function draw(){
    if (!state) return;

    // clear
    ctx.clearRect(0,0,canvas.width,canvas.height);

    const wrapW = canvas.clientWidth;
    const wrapH = canvas.clientHeight;
    const cellW = wrapW / COLS;
    const cellH = wrapH / ROWS;

    // board bg
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(0,0,wrapW,wrapH);

    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.lineWidth = 1;
    for (let c=0; c<=COLS; c++){
      ctx.beginPath();
      ctx.moveTo(c*cellW + 0.5, 0);
      ctx.lineTo(c*cellW + 0.5, wrapH);
      ctx.stroke();
    }
    for (let r=0; r<=ROWS; r++){
      ctx.beginPath();
      ctx.moveTo(0, r*cellH + 0.5);
      ctx.lineTo(wrapW, r*cellH + 0.5);
      ctx.stroke();
    }

    // locked blocks
    for (let r=HIDDEN_ROWS; r<ROWS+HIDDEN_ROWS; r++){
      for (let c=0; c<COLS; c++){
        const v = state.board[r][c];
        if (!v) continue;
        drawCell(c, r-HIDDEN_ROWS, v, cellW, cellH, false);
      }
    }

    // ghost
    const ghostY = computeGhostY();
    drawPiece(state.active, state.active.x, ghostY, state.active.rot, cellW, cellH, true);

    // active piece
    drawPiece(state.active, state.active.x, state.active.y, state.active.rot, cellW, cellH, false);

    // touch hint fade
    const hint = $("#touchHint");
    if (now() < state.showHintUntil){
      hint.hidden = false;
      const t = (state.showHintUntil - now()) / 4000;
      hint.style.opacity = String(clamp(t, 0, 1));
    } else {
      hint.hidden = true;
    }

    drawNext();
  }

  function computeGhostY(){
    const p = state.active;
    let gy = p.y;
    while (!collides(state.board, p, p.x, gy + 1, p.rot)){
      gy++;
    }
    return gy;
  }

  function drawPiece(piece, x, y, rot, cellW, cellH, ghost){
    const shape = SHAPES[piece.type][rot];
    for (let r=0; r<4; r++){
      for (let c=0; c<4; c++){
        if (!shape[r][c]) continue;
        const bx = x + c;
        const by = y + r;
        if (by < HIDDEN_ROWS) continue; // hidden region
        drawCell(bx, by-HIDDEN_ROWS, piece.type, cellW, cellH, ghost);
      }
    }
  }

  function drawCell(col, row, type, cellW, cellH, ghost){
    const x = col * cellW;
    const y = row * cellH;
    const pad = Math.max(1, Math.floor(Math.min(cellW, cellH) * 0.06));

    if (state.variant === "gems"){
      const img = gemImages.get(type);
      if (img){
        ctx.save();
        if (ghost){
          ctx.globalAlpha = 0.35;
        }
        ctx.drawImage(img, x + pad, y + pad, cellW - pad*2, cellH - pad*2);
        ctx.restore();
        if (!ghost){
          // subtle outline
          ctx.strokeStyle = "rgba(255,255,255,0.08)";
          ctx.strokeRect(x + pad + 0.5, y + pad + 0.5, cellW - pad*2, cellH - pad*2);
        }
        return;
      }
      // fallback if images didn't load
    }

    // Classic fallback
    ctx.save();
    if (ghost){
      ctx.fillStyle = "rgba(255,255,255,0.12)";
    } else {
      ctx.fillStyle = CLASSIC_COLORS[type] || "#ffffff";
    }
    ctx.fillRect(x + pad, y + pad, cellW - pad*2, cellH - pad*2);
    ctx.strokeStyle = ghost ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.22)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + pad + 0.5, y + pad + 0.5, cellW - pad*2, cellH - pad*2);
    ctx.restore();
  }

  function drawNext(){
    // Clear
    const w = nextCanvas.clientWidth || 160;
    const h = nextCanvas.clientHeight || 160;
    nctx.clearRect(0,0,nextCanvas.width,nextCanvas.height);
    nctx.fillStyle = "rgba(0,0,0,0.25)";
    nctx.fillRect(0,0,w,h);

    const cell = Math.min(w / PREVIEW_COLS, h / PREVIEW_ROWS);
    const pad = Math.max(1, Math.floor(cell * 0.08));

    // Show ONLY the very next piece in the queue
    const t = state.queue[0];
    if (!t) return;

    const shape = SHAPES[t][0];

    // Determine bounds
    let minR=9, maxR=-1, minC=9, maxC=-1;
    for (let r=0; r<4; r++){
      for (let c=0; c<4; c++){
        if (!shape[r][c]) continue;
        minR = Math.min(minR, r); maxR = Math.max(maxR, r);
        minC = Math.min(minC, c); maxC = Math.max(maxC, c);
      }
    }
    const bw = (maxC-minC+1);
    const bh = (maxR-minR+1);
    const ox = Math.floor((PREVIEW_COLS - bw)/2);
    const oy = Math.floor((PREVIEW_ROWS - bh)/2);

    for (let r=minR; r<=maxR; r++){
      for (let c=minC; c<=maxC; c++){
        if (!shape[r][c]) continue;
        const px = (ox + (c-minC)) * cell;
        const py = (oy + (r-minR)) * cell;

        if (state.variant === "gems"){
          const im = gemImages.get(t);
          if (im){
            nctx.drawImage(im, px + pad, py + pad, cell - pad*2, cell - pad*2);
            continue;
          }
        }
        nctx.fillStyle = CLASSIC_COLORS[t] || "#fff";
        nctx.fillRect(px + pad, py + pad, cell - pad*2, cell - pad*2);
      }
    }
  }

  // --- HUD ---
  function syncHud(){
    scoreEl.textContent = String(state.score);
    levelEl.textContent = String(state.level);
    linesEl.textContent = String(state.lines);
    state.highscore = readHighscore(state.variant);
    state.bestLines = readBestLines(state.variant);
    highscoreEl.textContent = String(state.highscore);
    variantLabel.textContent = VARIANTS[state.variant].name;

    // update menu stats too (use selected variant)
    updateMenuStats();
  }

  // --- Loop ---
  function tick(){
    if (!state) return;
    const t = now();
    const dt = t - state.lastTick;
    state.lastTick = t;

    if (!state.paused && !state.gameOver){
      state.dropAcc += dt;

      const gravity = getGravityMs(state.level);
      if (state.dropAcc >= gravity){
        state.dropAcc -= gravity;
        // if can't move down, start lock delay
        if (!softDrop()){
          state.lockAcc += gravity;
          if (state.lockAcc >= state.lockDelay){
            lock();
          }
        } else {
          state.lockAcc = 0;
        }
      }

      // keep best in storage
      const best = readHighscore(state.variant);
      if (state.score > best){
        localStorage.setItem(storageKey(state.variant), String(state.score));
      }
      const bestLines = readBestLines(state.variant);
      if (state.lines > bestLines){
        localStorage.setItem(storageLinesKey(state.variant), String(state.lines));
      }
      syncHud();
    }

    draw();
    requestAnimationFrame(tick);
  }

  // --- Overlay controls ---
  function openOverlay(title, text){
    overlay.hidden = false;
    overlayTitle.textContent = title;
    overlayText.textContent = text;
  }
  function closeOverlay(){
    overlay.hidden = true;
  }

  function setPaused(p){
    state.paused = p;
    if (p){
      openOverlay("Paused", "Press P or tap Resume to continue.");
      // Pause game music but keep position
      try{
        if (audioGame && !audioGame.paused) audioGame.pause();
      }catch{}
    } else {
      closeOverlay();
      // Resume game music from where it left off
      try{
        if (!muteAll && audioGame){
          audioGame.play().catch(()=>{});
        }
      }catch{}
    }
    syncHud();
  }

  // --- Input (keyboard) ---
  window.addEventListener("keydown", (e) => {
    if (!state || !screenGame.classList.contains("screen--active")) return;

    if (e.key.toLowerCase() === "p"){
      e.preventDefault();
      if (state.gameOver) return;
      setPaused(!state.paused);
      return;
    }

    if (state.paused || state.gameOver) return;

    if (["ArrowLeft","ArrowRight","ArrowDown","ArrowUp"," "].includes(e.key)){
      e.preventDefault();
    }

    switch (e.key){
      case "ArrowLeft": move(-1); break;
      case "ArrowRight": move(1); break;
      case "ArrowDown": softDrop(); break;
      case "ArrowUp": rotate(1); break;
      case " ": hardDrop(); break;
      default: break;
    }
  }, { passive: false });

  // --- Input (touch/gesture on board) ---
  // Tap rotate, double tap hard drop, swipe move, swipe down soft drop.
  let touchStart = null;
  let lastTapAt = 0;

  function getPoint(e){
    const t = e.touches ? e.touches[0] : e;
    return { x: t.clientX, y: t.clientY };
  }

  function onTouchStart(e){
    if (!state || state.paused || state.gameOver) return;
    touchStart = { ...getPoint(e), at: now() };
  }

  function onTouchMove(e){
    if (!touchStart || !state || state.paused || state.gameOver) return;
    // prevent scroll while swiping on board
    e.preventDefault();
  }

  function onTouchEnd(e){
    if (!touchStart || !state) return;
    if (state.paused || state.gameOver) { touchStart = null; return; }

    const end = getPoint(e.changedTouches ? e.changedTouches[0] : e);
    const dx = end.x - touchStart.x;
    const dy = end.y - touchStart.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);

    const SWIPE = 28; // px threshold
    const TAP_TIME = 260;

    if (adx < SWIPE && ady < SWIPE && (now() - touchStart.at) < TAP_TIME){
      // Tap / double tap
      const t = now();
      const delta = t - lastTapAt;
      lastTapAt = t;
      if (delta < 300){
        hardDrop();
      } else {
        rotate(1);
      }
      touchStart = null;
      return;
    }

    // Swipe handling
    if (adx > ady){
      // left/right
      const steps = clamp(Math.round(dx / 60), -3, 3);
      if (steps !== 0){
        const dir = steps > 0 ? 1 : -1;
        for (let i=0; i<Math.abs(steps); i++) move(dir);
      } else {
        move(dx > 0 ? 1 : -1);
      }
    } else {
      // vertical
      if (dy > 0){
        // swipe down -> soft drop a few times
        const drops = clamp(Math.round(dy / 40), 1, 8);
        for (let i=0; i<drops; i++){
          if (!softDrop()) break;
        }
      } else {
        // swipe up -> rotate
        rotate(1);
      }
    }

    touchStart = null;
  }

  // Attach touch listeners to canvas wrapper to make it easier on mobile
  canvas.addEventListener("touchstart", onTouchStart, { passive: true });
  canvas.addEventListener("touchmove", onTouchMove, { passive: false });
  canvas.addEventListener("touchend", onTouchEnd, { passive: true });

  // --- On-screen controls ---
  function bindCtl(el, fn){
    el.addEventListener("click", () => {
      if (!state || state.paused || state.gameOver) return;
      fn();
    });
  }
  bindCtl(ctlLeft, () => move(-1));
  bindCtl(ctlRight, () => move(1));
  bindCtl(ctlRotate, () => rotate(1));
  bindCtl(ctlDown, () => softDrop());
  bindCtl(ctlDrop, () => hardDrop());

  // --- Buttons ---
  safeOn(btnHow, "click", () => { if (howModal) howModal.hidden = false; });
  safeOn(btnCloseHow, "click", () => { if (howModal) howModal.hidden = true; });

  // Close "How to play" modal when clicking outside the card (backdrop)
  safeOn(howModal, "click", (e) => {
    if (e.target === howModal) howModal.hidden = true;
  });

  // Close modal with Escape (desktop)
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && howModal && !howModal.hidden) {
      howModal.hidden = true;
    }
  });

  btnBack.addEventListener("click", () => {
    stopGameToMenu();
  });

  btnPause.addEventListener("click", () => {
    if (!state || state.gameOver) return;
    setPaused(!state.paused);
  });

  btnResume.addEventListener("click", () => {
    if (!state || state.gameOver) return;
    setPaused(false);
  });

  btnRestart.addEventListener("click", () => {
    if (!state) return;
    startGame(state.variant);
  });

  btnMenu.addEventListener("click", () => {
    stopGameToMenu();
  });

  function stopGameToMenu(){
    // Save best results
    if (state) writeBest(state.variant, state.score, state.lines);

    // Stop game music, restart menu music from beginning
    try{
      if (audioGame && !audioGame.paused) audioGame.pause();
      if (audioMenu){
        audioMenu.currentTime = 0;
        if (!muteAll) audioMenu.play().catch(()=>{});
      }
    }catch{}
    setScreen("menu");
    closeOverlay();
    state = null;
    updateMenuStats();
  }

  btnStart.addEventListener("click", async () => {
    if (howModal && !howModal.hidden) howModal.hidden = true;
    const v = currentVariant();

    // Ensure audio contexts get user gesture; try playing menu music if not already.
    try{ await audioMenu.play(); } catch {}

    startGame(v);
  });

  // --- Start game ---
  async function startGame(variant){
    setScreen("game");
    closeOverlay();

    if (variant === "gems" && gemImages.size === 0){
      await loadGemImages();
    }

    // Switch music: pause menu music, restart game music from beginning
    try{
      if (audioMenu && !audioMenu.paused) audioMenu.pause();
      if (audioGame){
        audioGame.currentTime = 0;
        if (!muteAll) { try{ await audioGame.play(); }catch{} }
      }
    }catch{}
    state = freshState(variant);
    resizeCanvases();
    requestAnimationFrame(() => requestAnimationFrame(resizeCanvases));
    spawn();
    syncHud();
    requestAnimationFrame(tick);
  }


  // Settings bindings
  safeOn(btnSettings, "click", openSettings);
  safeOn(btnSettingsTop, "click", openSettings);
  safeOn(btnCloseSettings, "click", closeSettings);
  safeOn(btnSettingsDone, "click", closeSettings);
  safeOn(settingsModal, "click", (e) => { if (e.target === settingsModal) closeSettings(); });

  safeOn(masterVolEl, "input", () => {
    masterVol = Number(masterVolEl.value) / 100;
    applyAudioSettings();
    saveAudioSettings();
  });

  safeOn(musicVolEl, "input", () => {
    musicVol = Number(musicVolEl.value) / 100;
    applyAudioSettings();
    saveAudioSettings();
  });

  safeOn(sfxVolEl, "input", () => {
    sfxVol = Number(sfxVolEl.value) / 100;
    applyAudioSettings();
    saveAudioSettings();
  });

  safeOn(muteAllEl, "change", () => {
    muteAll = !!muteAllEl.checked;
    applyAudioSettings();
    saveAudioSettings();

    // Pause everything if muting
    try{
      if (muteAll){
        if (audioMenu && !audioMenu.paused) audioMenu.pause();
        if (audioGame && !audioGame.paused) audioGame.pause();
      } else {
        // Resume current screen music from start
        if (screenMenu && screenMenu.classList.contains("screen--active")) tryAutoplayMenu();
        else if (audioGame){ audioGame.currentTime = 0; audioGame.play().catch(()=>{}); }
      }
    }catch{}
  });

  // Keep canvases responsive
  window.addEventListener("resize", resizeCanvases);

  // Load saved audio settings and try autoplay menu music
  loadAudioSettings();
  applyAudioSettings();
  if (audioMenu) audioMenu.loop = true;
  if (audioGame) audioGame.loop = true;
  tryAutoplayMenu();
  window.addEventListener("pointerdown", unlockAudioOnGesture, { capture: true, once: true });

  // Update menu stats on first load
  updateMenuStats();

})();