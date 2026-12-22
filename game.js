(function (global) {
  const D = global.PrismData;
  const I18N = global.PrismI18N;
  const Audio = global.PrismAudio;
  const SDK = global.PrismSDK;
  const N = D.GRID_SIZE;
  const SAVE_KEY = "prism_stack_save_v1";

  const appEl = document.getElementById("app");
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Default persistent profile
  let save = {
    bestScore: 0,
    coins: 120,
    boosters: { bomb: 1, rotate: 1, reroll: 1 },
    unlockedThemes: ["obsidian"],
    theme: "obsidian",
    maxLevel: 1,
    levelStars: {},
    dailyDoneKey: "",
    dailyStreak: 0,
    dailyLastKey: "",
    sound: true,
    lang: null
  };

  // Game runtime state
  let mode = "classic"; // "classic" | "level" | "daily"
  let screen = "menu";  // "menu" | "playing" | "result" | "modal"
  let board = D.makeEmptyBoard();
  let tray = [null, null, null]; // { cells, rows, cols, color, id, scale, popAt }
  let score = 0;
  let linesCleared = 0;
  let gemsCollected = 0;
  let combo = 0;
  let turnsSinceClear = 0;
  let piecesPlaced = 0;
  let runCoins = 0;
  let reviveUsed = false;
  let coinsDoubled = false;
  let bombMode = false;
  let currentLevel = 1;
  let activeGoal = null;
  let activeDailyKey = null;
  let runRng = Math.random;
  let adBusy = false;
  let pendingRefillBooster = null;
  let gameOverResult = null; // { won, stars, reward }

  // Drag / selection state
  let drag = null; // { slot, pointerId, x, y, startX, startY, startTime, isTouch, valid, gridR, gridC }
  let selectedSlot = -1;
  let hoverCell = null; // { r, c } for bomb reticle or selected-piece preview

  // Effects
  let particles = [];
  let rings = [];
  let beams = [];
  let floats = [];
  let placedFlash = []; // { r, c, t }
  let shakeTime = 0;
  let shakeMag = 0;
  let toastTimer = null;
  let comboTimer = null;
  let lastFrameTime = performance.now();

  // Cached layout geometry in CSS pixels
  let geo = {
    w: 400, h: 600,
    boardX: 20, boardY: 20, boardPx: 360, cell: 45,
    trayX: 20, trayY: 400, trayW: 360, trayH: 130, slotW: 120
  };

  function getTheme() {
    return D.THEMES.find((t) => t.id === save.theme) || D.THEMES[0];
  }

  function loadSave() {
    const raw = SDK.loadData(SAVE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        save = Object.assign({}, save, parsed);
        save.boosters = Object.assign({ bomb: 1, rotate: 1, reroll: 1 }, parsed.boosters || {});
        save.levelStars = parsed.levelStars && typeof parsed.levelStars === "object" ? parsed.levelStars : {};
        save.unlockedThemes = Array.isArray(parsed.unlockedThemes) && parsed.unlockedThemes.length
          ? parsed.unlockedThemes : ["obsidian"];
      }
    } catch (_) {}
  }

  function persistSave() {
    SDK.saveData(SAVE_KEY, JSON.stringify(save));
  }

  function showToast(text) {
    const el = document.getElementById("toast");
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 1900);
  }

  function showComboBanner(text) {
    const el = document.getElementById("comboBanner");
    el.textContent = text;
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    clearTimeout(comboTimer);
    comboTimer = setTimeout(() => el.classList.remove("show"), 950);
  }

  function applyTheme(themeId) {
    if (!D.THEMES.some((t) => t.id === themeId)) themeId = "obsidian";
    save.theme = themeId;
    appEl.setAttribute("data-theme", themeId);
    persistSave();
  }

  function countTotalStars() {
    return Object.values(save.levelStars).reduce((a, b) => a + (Number(b) || 0), 0);
  }

  function updateHUD() {
    document.getElementById("scoreVal").textContent = String(score);
    document.getElementById("bestVal").textContent = String(save.bestScore);
    document.getElementById("coinsVal").textContent = String(save.coins);
    document.getElementById("menuBest").textContent = String(save.bestScore);
    document.getElementById("menuStreak").textContent = String(save.dailyStreak || 0);
    document.getElementById("menuStars").textContent = `${countTotalStars()}/${D.TOTAL_LEVELS * 3}`;
    document.getElementById("levelsProgressTag").textContent = `${Math.min(save.maxLevel, D.TOTAL_LEVELS)}/${D.TOTAL_LEVELS}`;

    const todayKey = D.getTodayKey();
    const dailyTag = document.getElementById("dailyStatusTag");
    dailyTag.textContent = save.dailyDoneKey === todayKey ? I18N.t("dailyDone") : I18N.t("dailyNew");

    const modeBadge = document.getElementById("modeBadge");
    if (mode === "classic") modeBadge.textContent = I18N.t("classic");
    else if (mode === "level") modeBadge.textContent = I18N.t("levelLabel", { n: currentLevel });
    else modeBadge.textContent = I18N.t("dailyLabel");

    ["bomb", "rotate", "reroll"].forEach((key) => {
      const cap = key[0].toUpperCase() + key.slice(1);
      const badge = document.getElementById(key + "Count");
      const btn = document.getElementById("boost" + cap);
      const cnt = save.boosters[key] || 0;
      badge.textContent = cnt > 0 ? String(cnt) : "+";
      badge.classList.toggle("empty", cnt <= 0);
      if (key === "bomb") btn.classList.toggle("active", bombMode);
    });

    const soundOn = save.sound;
    document.getElementById("soundOnIcon").classList.toggle("hidden", !soundOn);
    document.getElementById("soundOffIcon").classList.toggle("hidden", soundOn);
    document.getElementById("btnMenuSound").textContent = I18N.t(soundOn ? "soundOn" : "soundOff");

    updateGoalBar();
  }

  function updateGoalBar() {
    const bar = document.getElementById("goalBar");
    if (!activeGoal || mode === "classic") {
      bar.classList.add("hidden");
      return;
    }
    bar.classList.remove("hidden");
    const titleEl = document.getElementById("goalTitle");
    titleEl.textContent = mode === "level"
      ? I18N.t("levelLabel", { n: currentLevel })
      : I18N.t("dailyLabel");

    const items = document.getElementById("goalItems");
    items.innerHTML = "";
    let ratios = [];

    if (activeGoal.score) {
      const chip = document.createElement("span");
      const done = score >= activeGoal.score;
      chip.className = "goal-chip" + (done ? " done" : "");
      chip.textContent = I18N.t("goalScore", { cur: Math.min(score, activeGoal.score), target: activeGoal.score });
      items.appendChild(chip);
      ratios.push(Math.min(1, score / activeGoal.score));
    }
    if (activeGoal.lines) {
      const chip = document.createElement("span");
      const done = linesCleared >= activeGoal.lines;
      chip.className = "goal-chip" + (done ? " done" : "");
      chip.textContent = I18N.t("goalLines", { cur: Math.min(linesCleared, activeGoal.lines), target: activeGoal.lines });
      items.appendChild(chip);
      ratios.push(Math.min(1, linesCleared / activeGoal.lines));
    }
    if (activeGoal.gems) {
      const chip = document.createElement("span");
      const done = gemsCollected >= activeGoal.gems;
      chip.className = "goal-chip" + (done ? " done" : "");
      const sw = document.createElement("span");
      sw.className = "goal-swatch";
      sw.style.background = "linear-gradient(135deg, #fff, #38e8ff, #7c5cff)";
      chip.appendChild(sw);
      chip.appendChild(document.createTextNode(
        I18N.t("goalGems", { cur: Math.min(gemsCollected, activeGoal.gems), target: activeGoal.gems })
      ));
      items.appendChild(chip);
      ratios.push(Math.min(1, gemsCollected / activeGoal.gems));
    }

    const avg = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 0;
    document.getElementById("goalProgressFill").style.width = `${Math.round(avg * 100)}%`;
  }

  // ===== Piece & Board Logic =====
  function canPlace(cells, r0, c0) {
    for (const [dr, dc] of cells) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= N || c < 0 || c >= N) return false;
      if (board[r][c] !== null) return false;
    }
    return true;
  }

  function pieceFitsAnywhere(piece) {
    if (!piece) return false;
    for (let r = 0; r <= N - piece.rows; r++) {
      for (let c = 0; c <= N - piece.cols; c++) {
        if (canPlace(piece.cells, r, c)) return true;
      }
    }
    return false;
  }

  function anyTrayPieceFits() {
    return tray.some((p) => pieceFitsAnywhere(p));
  }

  function countFreeCells() {
    let free = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (board[r][c] === null) free++;
      }
    }
    return free;
  }

  function pickPieceDef(allowTier3) {
    const pool = allowTier3 ? D.PIECES : D.PIECES.filter((p) => p.tier <= 2);
    let totalW = 0;
    for (const p of pool) totalW += p.weight;
    let roll = runRng() * totalW;
    for (const p of pool) {
      roll -= p.weight;
      if (roll <= 0) return p;
    }
    return pool[0];
  }

  function makePieceInstance(def, colorIdx) {
    const norm = D.normalizeCells(def.cells);
    return {
      id: def.id,
      cells: norm.cells,
      rows: norm.rows,
      cols: norm.cols,
      color: colorIdx,
      popAt: performance.now()
    };
  }

  function generateTray(forceSolvable) {
    const free = countFreeCells();
    const allowTier3 = piecesPlaced >= 4 && free >= 20;
    const mustFit = forceSolvable || (mode === "classic" && score < 250) || (mode !== "classic" && piecesPlaced < 6);
    const maxTries = mustFit ? 32 : 10;

    let bestSet = null;
    for (let t = 0; t < maxTries; t++) {
      const candidate = [0, 1, 2].map(() => {
        const def = pickPieceDef(allowTier3 && t < 18);
        const col = Math.floor(runRng() * 7);
        return makePieceInstance(def, col);
      });
      bestSet = candidate;
      if (candidate.some((p) => pieceFitsAnywhere(p))) {
        tray = candidate;
        selectedSlot = -1;
        return;
      }
    }

    // Final safety guarantee when requested
    if (mustFit && bestSet) {
      const smalls = D.PIECES.filter((p) => p.tier === 1);
      for (const s of smalls) {
        const inst = makePieceInstance(s, Math.floor(runRng() * 7));
        if (pieceFitsAnywhere(inst)) {
          bestSet[0] = inst;
          break;
        }
      }
    }
    tray = bestSet;
    selectedSlot = -1;
  }

  function getPreviewClears(piece, r0, c0) {
    if (!piece || !canPlace(piece.cells, r0, c0)) return { rows: [], cols: [] };
    const temp = new Set(piece.cells.map(([dr, dc]) => (r0 + dr) * N + (c0 + dc)));
    const rows = [];
    const cols = [];
    for (let r = 0; r < N; r++) {
      let full = true;
      for (let c = 0; c < N; c++) {
        if (board[r][c] === null && !temp.has(r * N + c)) { full = false; break; }
      }
      if (full) rows.push(r);
    }
    for (let c = 0; c < N; c++) {
      let full = true;
      for (let r = 0; r < N; r++) {
        if (board[r][c] === null && !temp.has(r * N + c)) { full = false; break; }
      }
      if (full) cols.push(c);
    }
    return { rows, cols };
  }

  function cellCenter(r, c) {
    return {
      x: geo.boardX + c * geo.cell + geo.cell / 2,
      y: geo.boardY + r * geo.cell + geo.cell / 2
    };
  }

  function spawnShards(r, c, colorIdx, count, speedMult) {
    const theme = getTheme();
    const pal = theme.blocks[colorIdx] || theme.blocks[0];
    const ctr = cellCenter(r, c);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (70 + Math.random() * 190) * (speedMult || 1);
      particles.push({
        x: ctr.x + (Math.random() - 0.5) * geo.cell * 0.55,
        y: ctr.y + (Math.random() - 0.5) * geo.cell * 0.55,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 3.5 + Math.random() * 5.5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 11,
        color: Math.random() < 0.3 ? pal[0] : pal[1],
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35
      });
    }
  }

  function addFloat(text, x, y, color, scale) {
    floats.push({
      text, x, y,
      vy: -56,
      color: color || "#ffffff",
      scale: scale || 1,
      life: 0,
      maxLife: 0.95
    });
  }

  function shake(mag, dur) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTime = Math.max(shakeTime, dur);
  }

  function placePieceAt(slotIdx, r0, c0) {
    const piece = tray[slotIdx];
    if (!piece || !canPlace(piece.cells, r0, c0)) return false;

    const now = performance.now();
    for (const [dr, dc] of piece.cells) {
      board[r0 + dr][c0 + dc] = { color: piece.color, gem: false };
      placedFlash.push({ r: r0 + dr, c: c0 + dc, t: now });
    }

    tray[slotIdx] = null;
    selectedSlot = -1;
    piecesPlaced++;

    // Base placement points
    const placePts = piece.cells.length * 2;
    score += placePts;
    Audio.place();
    SDK.haptic("light");

    // Check full lines
    const fullRows = [];
    const fullCols = [];
    for (let r = 0; r < N; r++) {
      if (board[r].every((cell) => cell !== null)) fullRows.push(r);
    }
    for (let c = 0; c < N; c++) {
      let ok = true;
      for (let r = 0; r < N; r++) if (board[r][c] === null) { ok = false; break; }
      if (ok) fullCols.push(c);
    }

    const totalLines = fullRows.length + fullCols.length;
    if (totalLines > 0) {
      turnsSinceClear = 0;
      combo++;
      linesCleared += totalLines;

      const toClear = new Map();
      for (const r of fullRows) {
        beams.push({ kind: "row", idx: r, life: 0, maxLife: 0.34, color: getTheme().blocks[piece.color][0] });
        for (let c = 0; c < N; c++) toClear.set(`${r},${c}`, [r, c]);
      }
      for (const c of fullCols) {
        beams.push({ kind: "col", idx: c, life: 0, maxLife: 0.34, color: getTheme().blocks[piece.color][0] });
        for (let r = 0; r < N; r++) toClear.set(`${r},${c}`, [r, c]);
      }

      let sumX = 0, sumY = 0, cnt = 0;
      toClear.forEach(([r, c]) => {
        const cell = board[r][c];
        if (cell) {
          if (cell.gem) gemsCollected++;
          spawnShards(r, c, cell.color, totalLines >= 2 ? 7 : 5, 1 + totalLines * 0.12);
          const ctr = cellCenter(r, c);
          sumX += ctr.x;
          sumY += ctr.y;
          cnt++;
        }
        board[r][c] = null;
      });

      const lineBonus = totalLines * totalLines * 100;
      const comboBonus = combo > 1 ? combo * 45 : 0;
      let earnedPts = lineBonus + comboBonus;

      // All-clear check
      const isEmpty = countFreeCells() === N * N;
      if (isEmpty) {
        earnedPts += 500;
        Audio.allClear();
        showComboBanner(I18N.t("allClear"));
        rings.push({ x: geo.boardX + geo.boardPx / 2, y: geo.boardY + geo.boardPx / 2, r: 16, maxR: geo.boardPx * 0.72, color: "#ffcf4a", life: 0, maxLife: 0.65 });
        shake(9, 0.28);
      } else {
        Audio.clear(totalLines, combo);
        shake(Math.min(8, 2.5 + totalLines * 1.8), 0.16 + totalLines * 0.04);
      }

      score += earnedPts;
      const coinGain = totalLines * 2 + (combo > 1 ? combo : 0) + (isEmpty ? 15 : 0);
      save.coins += coinGain;
      runCoins += coinGain;

      const fx = cnt ? sumX / cnt : geo.boardX + geo.boardPx / 2;
      const fy = cnt ? sumY / cnt : geo.boardY + geo.boardPx / 2;
      addFloat(`+${earnedPts}`, fx, fy, isEmpty ? "#ffcf4a" : "#ffffff", 1 + Math.min(0.6, totalLines * 0.16));

      if (!isEmpty && (combo >= 2 || totalLines >= 2)) {
        const ml = I18N.t("multiLine");
        const label = totalLines >= 2 && Array.isArray(ml)
          ? (ml[Math.min(ml.length - 1, totalLines)] + (combo >= 2 ? `  ${I18N.t("combo", { n: combo })}` : ""))
          : I18N.t("combo", { n: combo });
        showComboBanner(label);
      }

      rings.push({ x: fx, y: fy, r: 10, maxR: geo.cell * (1.8 + totalLines * 0.7), color: getTheme().blocks[piece.color][0], life: 0, maxLife: 0.42 });
      SDK.haptic(totalLines >= 2 ? "heavy" : "medium");
    } else {
      turnsSinceClear++;
      if (turnsSinceClear >= 3) combo = 0;
    }

    if (mode === "classic" && score > save.bestScore) {
      save.bestScore = score;
      SDK.submitScore(save.bestScore);
    }

    // Refill tray if all 3 used
    if (tray.every((p) => p === null)) {
      generateTray(false);
    }

    persistSave();
    updateHUD();

    // Check goal win first (Levels / Daily)
    if (checkGoalComplete()) {
      handleWin();
      return true;
    }

    // Check game over
    if (!anyTrayPieceFits()) {
      setTimeout(() => {
        if (screen === "playing" && !anyTrayPieceFits()) {
          handleGameOver();
        }
      }, 280);
    }
    return true;
  }

  function triggerBombAt(r0, c0) {
    if (!bombMode) return false;
    if (r0 < 0 || r0 >= N || c0 < 0 || c0 >= N) return false;
    if ((save.boosters.bomb || 0) <= 0) return false;

    let cleared = 0;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      for (let c = c0 - 1; c <= c0 + 1; c++) {
        if (r >= 0 && r < N && c >= 0 && c < N && board[r][c] !== null) {
          const cell = board[r][c];
          if (cell.gem) gemsCollected++;
          spawnShards(r, c, cell.color, 9, 1.35);
          board[r][c] = null;
          cleared++;
        }
      }
    }

    if (cleared === 0) {
      Audio.invalid();
      return false;
    }

    save.boosters.bomb = Math.max(0, (save.boosters.bomb || 0) - 1);
    bombMode = false;
    hoverCell = null;

    const ctr = cellCenter(r0, c0);
    rings.push({ x: ctr.x, y: ctr.y, r: 8, maxR: geo.cell * 2.7, color: "#ffcf4a", life: 0, maxLife: 0.45 });
    const pts = cleared * 15;
    score += pts;
    addFloat(`+${pts}`, ctr.x, ctr.y, "#ffcf4a", 1.2);
    Audio.bomb();
    shake(10, 0.28);
    SDK.haptic("heavy");

    if (mode === "classic" && score > save.bestScore) {
      save.bestScore = score;
      SDK.submitScore(save.bestScore);
    }
    persistSave();
    updateHUD();

    if (checkGoalComplete()) {
      handleWin();
    }
    return true;
  }

  function checkGoalComplete() {
    if (!activeGoal || mode === "classic") return false;
    if (activeGoal.score && score < activeGoal.score) return false;
    if (activeGoal.lines && linesCleared < activeGoal.lines) return false;
    if (activeGoal.gems && gemsCollected < activeGoal.gems) return false;
    return true;
  }

  function handleWin() {
    if (screen !== "playing") return;
    screen = "result";
    SDK.gameplayStop();
    Audio.win();
    SDK.haptic("success");

    let reward = 40;
    let stars = 3;
    if (mode === "level") {
      const cfg = D.getLevelConfig(currentLevel);
      reward = cfg.reward;
      const bonusRatio = activeGoal.score ? score / activeGoal.score : (linesCleared / Math.max(1, activeGoal.lines || 4));
      stars = bonusRatio >= 1.45 ? 3 : bonusRatio >= 1.15 ? 2 : 1;
      const prev = save.levelStars[currentLevel] || 0;
      if (stars > prev) save.levelStars[currentLevel] = stars;
      if (currentLevel >= save.maxLevel && currentLevel < D.TOTAL_LEVELS) {
        save.maxLevel = currentLevel + 1;
      }
    } else if (mode === "daily") {
      const cfg = D.getDailyConfig();
      reward = cfg.reward;
      const todayKey = D.getTodayKey();
      if (save.dailyDoneKey !== todayKey) {
        // Streak check
        const yesterday = new Date(Date.now() - 86400000);
        const yKey = `${yesterday.getUTCFullYear()}-${String(yesterday.getUTCMonth() + 1).padStart(2, "0")}-${String(yesterday.getUTCDate()).padStart(2, "0")}`;
        save.dailyStreak = save.dailyLastKey === yKey ? (save.dailyStreak || 0) + 1 : 1;
        save.dailyLastKey = todayKey;
        save.dailyDoneKey = todayKey;
      }
    }

    save.coins += reward;
    runCoins += reward;
    if (score > save.bestScore) {
      save.bestScore = score;
      SDK.submitScore(save.bestScore);
    }
    persistSave();
    updateHUD();

    gameOverResult = { won: true, stars, reward };
    showResultModal(true, stars, reward);
  }

  function handleGameOver() {
    if (screen !== "playing") return;
    screen = "result";
    SDK.gameplayStop();
    Audio.gameOver();
    SDK.haptic("error");

    if (score > save.bestScore) {
      save.bestScore = score;
      SDK.submitScore(save.bestScore);
    }
    persistSave();
    updateHUD();

    gameOverResult = { won: false, stars: 0, reward: runCoins };
    showResultModal(false, 0, runCoins);
  }

  function showResultModal(won, stars, reward) {
    const ov = document.getElementById("resultOverlay");
    document.getElementById("resultBadge").textContent = won ? "★" : "✕";
    document.getElementById("resultTitle").textContent = won
      ? I18N.t(mode === "daily" ? "dailyComplete" : "levelComplete")
      : I18N.t("gameOver");

    const starsEl = document.getElementById("resultStars");
    if (won && mode === "level") {
      starsEl.classList.remove("hidden");
      starsEl.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    } else {
      starsEl.classList.add("hidden");
    }

    document.getElementById("resScore").textContent = String(score);
    document.getElementById("resBest").textContent = String(save.bestScore);
    document.getElementById("resCoins").textContent = `+${runCoins}`;

    const reviveBtn = document.getElementById("btnReviveAd");
    const dblBtn = document.getElementById("btnDoubleCoinsAd");
    const canAd = SDK.canShowRewarded();

    reviveBtn.classList.toggle("hidden", won || reviveUsed || !canAd);
    dblBtn.classList.toggle("hidden", coinsDoubled || runCoins <= 0 || !canAd);

    const primaryBtn = document.getElementById("btnResultPrimary");
    if (won && mode === "level" && currentLevel < D.TOTAL_LEVELS) {
      primaryBtn.textContent = I18N.t("nextLevel");
    } else {
      primaryBtn.textContent = I18N.t("playAgain");
    }

    ov.classList.remove("hidden");
  }

  // ===== Mode Starters =====
  function hideAllOverlays() {
    ["menuOverlay", "levelsOverlay", "themesOverlay", "refillOverlay", "resultOverlay"].forEach((id) => {
      document.getElementById(id).classList.add("hidden");
    });
  }

  function startRun(newMode, levelNum) {
    mode = newMode;
    score = 0;
    linesCleared = 0;
    gemsCollected = 0;
    combo = 0;
    turnsSinceClear = 0;
    piecesPlaced = 0;
    runCoins = 0;
    reviveUsed = false;
    coinsDoubled = false;
    bombMode = false;
    selectedSlot = -1;
    drag = null;
    hoverCell = null;
    particles = [];
    rings = [];
    beams = [];
    floats = [];
    placedFlash = [];

    if (mode === "classic") {
      board = D.makeEmptyBoard();
      activeGoal = null;
      activeDailyKey = null;
      runRng = Math.random;
    } else if (mode === "level") {
      currentLevel = Math.max(1, Math.min(D.TOTAL_LEVELS, levelNum || save.maxLevel));
      const cfg = D.getLevelConfig(currentLevel);
      board = cfg.board;
      activeGoal = cfg.goal;
      activeDailyKey = null;
      runRng = D.mulberry32(cfg.seed + 1337);
    } else {
      const cfg = D.getDailyConfig();
      board = cfg.board;
      activeGoal = cfg.goal;
      activeDailyKey = cfg.key;
      runRng = D.mulberry32(cfg.seed + 4242);
    }

    generateTray(true);
    hideAllOverlays();
    screen = "playing";
    updateHUD();
    SDK.gameplayStart();
  }

  function openMenu() {
    hideAllOverlays();
    document.getElementById("menuOverlay").classList.remove("hidden");
    screen = "menu";
    bombMode = false;
    drag = null;
    SDK.gameplayStop();
    updateHUD();
  }

  function openLevels() {
    const grid = document.getElementById("levelsGrid");
    grid.innerHTML = "";
    for (let i = 1; i <= D.TOTAL_LEVELS; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      const unlocked = i <= save.maxLevel;
      const st = save.levelStars[i] || 0;
      btn.className = "lvl-btn" + (i === save.maxLevel ? " current" : "") + (st > 0 ? " cleared" : "");
      btn.disabled = !unlocked;
      const numSpan = document.createElement("span");
      if (unlocked) {
        numSpan.textContent = String(i);
      } else {
        numSpan.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
      }
      const starSpan = document.createElement("span");
      starSpan.className = "lvl-stars";
      starSpan.textContent = unlocked && st > 0 ? "★".repeat(st) : "";
      btn.appendChild(numSpan);
      btn.appendChild(starSpan);
      btn.addEventListener("click", () => {
        Audio.unlock();
        Audio.click();
        startRun("level", i);
      });
      grid.appendChild(btn);
    }
    hideAllOverlays();
    document.getElementById("levelsOverlay").classList.remove("hidden");
    screen = "modal";
    SDK.gameplayStop();
  }

  function openThemes() {
    document.getElementById("themesCoins").textContent = String(save.coins);
    const grid = document.getElementById("themesGrid");
    grid.innerHTML = "";
    D.THEMES.forEach((th) => {
      const owned = save.unlockedThemes.includes(th.id);
      const active = save.theme === th.id;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "theme-card" + (active ? " active" : "");

      const prev = document.createElement("div");
      prev.className = "theme-preview";
      prev.style.background = th.previewBg;
      for (let i = 0; i < 4; i++) {
        const sw = document.createElement("span");
        sw.className = "theme-swatch";
        sw.style.background = `linear-gradient(135deg, ${th.blocks[i][0]}, ${th.blocks[i][1]})`;
        prev.appendChild(sw);
      }

      const nm = document.createElement("div");
      nm.className = "theme-name";
      nm.textContent = I18N.t(th.nameKey);

      const st = document.createElement("div");
      st.className = "theme-status";
      if (active) {
        st.textContent = I18N.t("themeEquipped");
      } else if (owned) {
        st.textContent = I18N.t("themeOwned");
      } else if (th.price > 0) {
        const dot = document.createElement("span");
        dot.className = "coin-dot coin-dot-sm";
        st.appendChild(dot);
        st.appendChild(document.createTextNode(String(th.price)));
      } else {
        st.textContent = I18N.t("free");
      }

      card.appendChild(prev);
      card.appendChild(nm);
      card.appendChild(st);

      card.addEventListener("click", () => {
        Audio.unlock();
        if (owned) {
          applyTheme(th.id);
          Audio.click();
          openThemes();
          updateHUD();
        } else if (save.coins >= th.price) {
          save.coins -= th.price;
          save.unlockedThemes.push(th.id);
          applyTheme(th.id);
          Audio.coin();
          persistSave();
          openThemes();
          updateHUD();
        } else {
          Audio.invalid();
          showToast(I18N.t("noCoins"));
        }
      });

      grid.appendChild(card);
    });
    hideAllOverlays();
    document.getElementById("themesOverlay").classList.remove("hidden");
    screen = "modal";
    SDK.gameplayStop();
  }

  // ===== Boosters =====
  function openRefillModal(boosterKey) {
    pendingRefillBooster = boosterKey;
    const price = D.BOOSTER_PRICE[boosterKey];
    const descKey = boosterKey === "bomb" ? "refillBombDesc" : boosterKey === "rotate" ? "refillRotateDesc" : "refillRerollDesc";
    document.getElementById("refillDesc").textContent = I18N.t(descKey);
    document.getElementById("refillCoinsLabel").textContent = I18N.t("buyFor", { price });
    document.getElementById("btnRefillAd").classList.toggle("hidden", !SDK.canShowRewarded());
    document.getElementById("refillOverlay").classList.remove("hidden");
    screen = "modal";
    SDK.gameplayStop();
  }

  function closeSubModal() {
    document.getElementById("refillOverlay").classList.add("hidden");
    document.getElementById("themesOverlay").classList.add("hidden");
    document.getElementById("levelsOverlay").classList.add("hidden");
    if (document.getElementById("menuOverlay").classList.contains("hidden") &&
        document.getElementById("resultOverlay").classList.contains("hidden")) {
      screen = "playing";
      SDK.gameplayStart();
    } else if (!document.getElementById("menuOverlay").classList.contains("hidden")) {
      screen = "menu";
    } else {
      screen = "result";
    }
  }

  function useBombButton() {
    Audio.unlock();
    if (screen !== "playing") return;
    if ((save.boosters.bomb || 0) <= 0) {
      openRefillModal("bomb");
      return;
    }
    bombMode = !bombMode;
    selectedSlot = -1;
    hoverCell = null;
    Audio.click();
    showToast(I18N.t(bombMode ? "bombHint" : "bombCancel"));
    updateHUD();
  }

  function useRotateButton() {
    Audio.unlock();
    if (screen !== "playing") return;
    if ((save.boosters.rotate || 0) <= 0) {
      openRefillModal("rotate");
      return;
    }
    let changed = false;
    tray.forEach((p) => {
      if (!p) return;
      const before = D.shapeSignature(p.cells);
      const rot = D.rotateCellsCW(p.cells);
      const after = D.shapeSignature(rot.cells);
      if (before !== after) {
        p.cells = rot.cells;
        p.rows = rot.rows;
        p.cols = rot.cols;
        p.popAt = performance.now();
        changed = true;
      }
    });
    if (!changed) {
      Audio.invalid();
      showToast(I18N.t("rotateNone"));
      return;
    }
    save.boosters.rotate = Math.max(0, save.boosters.rotate - 1);
    bombMode = false;
    Audio.booster();
    showToast(I18N.t("rotated"));
    persistSave();
    updateHUD();
  }

  function useRerollButton() {
    Audio.unlock();
    if (screen !== "playing") return;
    if ((save.boosters.reroll || 0) <= 0) {
      openRefillModal("reroll");
      return;
    }
    save.boosters.reroll = Math.max(0, save.boosters.reroll - 1);
    bombMode = false;
    generateTray(true);
    Audio.booster();
    showToast(I18N.t("rerolled"));
    persistSave();
    updateHUD();
  }

  // ===== Canvas Sizing & Input =====
  function startRenderLoop() {
    requestAnimationFrame(render);
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width));
    const h = Math.max(300, Math.floor(rect.height));
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padX = Math.max(6, Math.floor(w * 0.025));
    const padV = Math.max(6, Math.floor(h * 0.015));
    const gap = Math.max(10, Math.floor(h * 0.025));
    const maxBoardByH = (h - padV * 2 - gap) / 1.33;
    const rawBoard = Math.floor(Math.min(w - padX * 2, maxBoardByH));
    const cell = Math.max(24, Math.floor(rawBoard / N));
    const boardPx = cell * N;
    const trayH = Math.max(82, Math.floor(Math.min(h - padV * 2 - boardPx - gap, cell * 2.75)));
    const totalH = boardPx + gap + trayH;

    geo = {
      w, h,
      boardX: Math.floor((w - boardPx) / 2),
      boardY: Math.floor((h - totalH) / 2),
      boardPx, cell,
      trayX: Math.floor((w - boardPx) / 2),
      trayY: Math.floor((h - totalH) / 2) + boardPx + gap,
      trayW: boardPx,
      trayH,
      slotW: boardPx / 3
    };
    drawScene(performance.now(), 0);
  }

  function pointerToCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function slotAtPoint(x, y) {
    if (y < geo.trayY - 12 || y > geo.trayY + geo.trayH + 18) return -1;
    if (x < geo.trayX - 12 || x > geo.trayX + geo.trayW + 12) return -1;
    const idx = Math.floor((x - geo.trayX) / geo.slotW);
    if (idx >= 0 && idx < 3 && tray[idx]) return idx;
    return -1;
  }

  function boardCellAt(x, y) {
    const c = Math.floor((x - geo.boardX) / geo.cell);
    const r = Math.floor((y - geo.boardY) / geo.cell);
    if (r >= 0 && r < N && c >= 0 && c < N) return { r, c };
    return null;
  }

  function computeDragGrid(d) {
    const p = tray[d.slot];
    if (!p) { d.valid = false; return; }
    const liftY = d.isTouch ? geo.cell * 2.05 : 0;
    const cx = d.x;
    const cy = d.y - liftY;
    const left = cx - (p.cols * geo.cell) / 2;
    const top = cy - (p.rows * geo.cell) / 2;
    const c0 = Math.round((left - geo.boardX) / geo.cell);
    const r0 = Math.round((top - geo.boardY) / geo.cell);
    d.drawX = cx;
    d.drawY = cy;
    d.gridR = r0;
    d.gridC = c0;
    d.valid = canPlace(p.cells, r0, c0);
  }

  canvas.addEventListener("pointerdown", (e) => {
    Audio.unlock();
    if (screen !== "playing" || adBusy) return;
    const pt = pointerToCanvas(e);

    if (bombMode) {
      const bc = boardCellAt(pt.x, pt.y);
      if (bc) {
        triggerBombAt(bc.r, bc.c);
      } else {
        bombMode = false;
        showToast(I18N.t("bombCancel"));
        updateHUD();
      }
      return;
    }

    const slot = slotAtPoint(pt.x, pt.y);
    if (slot >= 0) {
      canvas.setPointerCapture?.(e.pointerId);
      drag = {
        slot,
        pointerId: e.pointerId,
        x: pt.x, y: pt.y,
        startX: pt.x, startY: pt.y,
        startTime: performance.now(),
        isTouch: e.pointerType === "touch",
        drawX: pt.x, drawY: pt.y,
        gridR: -1, gridC: -1, valid: false
      };
      computeDragGrid(drag);
      Audio.pickup();
      return;
    }

    // Tap-to-place fallback if a tray piece is selected
    if (selectedSlot >= 0 && tray[selectedSlot]) {
      const bc = boardCellAt(pt.x, pt.y);
      if (bc) {
        const p = tray[selectedSlot];
        const r0 = bc.r - Math.floor(p.rows / 2);
        const c0 = bc.c - Math.floor(p.cols / 2);
        if (canPlace(p.cells, r0, c0)) {
          placePieceAt(selectedSlot, r0, c0);
        } else if (canPlace(p.cells, bc.r, bc.c)) {
          placePieceAt(selectedSlot, bc.r, bc.c);
        } else {
          Audio.invalid();
        }
      } else {
        selectedSlot = -1;
      }
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const pt = pointerToCanvas(e);
    if (bombMode) {
      hoverCell = boardCellAt(pt.x, pt.y);
      return;
    }
    if (drag && e.pointerId === drag.pointerId) {
      drag.x = pt.x;
      drag.y = pt.y;
      computeDragGrid(drag);
      return;
    }
    if (selectedSlot >= 0 && tray[selectedSlot]) {
      hoverCell = boardCellAt(pt.x, pt.y);
    } else {
      hoverCell = null;
    }
  });

  function finishDrag(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    const dist = Math.hypot(d.x - d.startX, d.y - d.startY);
    const dt = performance.now() - d.startTime;

    if (dist < 12 && dt < 290) {
      // Treat as tap-to-select toggle
      selectedSlot = selectedSlot === d.slot ? -1 : d.slot;
      return;
    }

    if (d.valid && tray[d.slot]) {
      placePieceAt(d.slot, d.gridR, d.gridC);
    } else {
      Audio.invalid();
    }
  }

  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", (e) => {
    if (drag && e.pointerId === drag.pointerId) drag = null;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ===== Drawing =====
  function roundRect(x, y, w, h, r) {
    if (w <= 0 || h <= 0) {
      ctx.beginPath();
      return;
    }
    const rr = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawGemOverlay(x, y, size) {
    const cx = x + size / 2;
    const cy = y + size / 2;
    const r = size * 0.28;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.15);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r * 1.15);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.shadowColor = "rgba(255, 255, 255, 0.9)";
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(80, 220, 255, 0.6)";
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.55);
    ctx.lineTo(cx + r * 0.45, cy);
    ctx.lineTo(cx, cy + r * 0.55);
    ctx.lineTo(cx - r * 0.45, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPrismBlock(x, y, size, colorIdx, alpha, isGem, glowBoost) {
    if (size <= 3) return;
    const theme = getTheme();
    const pal = theme.blocks[colorIdx] || theme.blocks[0];
    const pad = Math.min(size * 0.25, Math.max(1.5, size * 0.055));
    const bx = x + pad;
    const by = y + pad;
    const bs = size - pad * 2;
    if (bs <= 2) return;
    const rad = Math.min(bs / 2, Math.max(2, bs * 0.2));

    ctx.save();
    if (alpha !== undefined && alpha < 1) ctx.globalAlpha = alpha;

    if (glowBoost) {
      ctx.shadowColor = pal[3];
      ctx.shadowBlur = 14;
    }

    // Main glossy body
    const g = ctx.createLinearGradient(bx, by, bx + bs, by + bs);
    g.addColorStop(0, pal[0]);
    g.addColorStop(0.45, pal[1]);
    g.addColorStop(1, pal[2]);
    roundRect(bx, by, bs, bs, rad);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Inner beveled facet
    const inset = bs * 0.14;
    roundRect(bx + inset, by + inset, bs - inset * 2, bs - inset * 2, Math.max(2, rad * 0.55));
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fill();

    // Top specular sheen
    const sg = ctx.createLinearGradient(bx, by, bx, by + bs * 0.48);
    sg.addColorStop(0, "rgba(255, 255, 255, 0.42)");
    sg.addColorStop(1, "rgba(255, 255, 255, 0)");
    roundRect(bx + 1.5, by + 1.5, bs - 3, bs * 0.46, Math.max(2, rad * 0.7));
    ctx.fillStyle = sg;
    ctx.fill();

    // Crisp rim
    roundRect(bx + 0.5, by + 0.5, bs - 1, bs - 1, rad);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 1;
    ctx.stroke();

    if (isGem) drawGemOverlay(bx, by, bs);
    ctx.restore();
  }

  function render(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;
    drawScene(now, dt);
    requestAnimationFrame(render);
  }

  function drawScene(now, dt) {
    ctx.clearRect(0, 0, geo.w, geo.h);

    let ox = 0, oy = 0;
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      const power = shakeMag * (shakeTime / 0.28);
      ox = (Math.random() - 0.5) * power * 2;
      oy = (Math.random() - 0.5) * power * 2;
    }

    ctx.save();
    ctx.translate(ox, oy);

    const theme = getTheme();

    // 1. Board outer frame
    roundRect(geo.boardX - 8, geo.boardY - 8, geo.boardPx + 16, geo.boardPx + 16, 18);
    ctx.fillStyle = theme.boardBg;
    ctx.fill();
    ctx.strokeStyle = theme.boardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 2. Empty cells
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const cx = geo.boardX + c * geo.cell + 2;
        const cy = geo.boardY + r * geo.cell + 2;
        const cs = geo.cell - 4;
        roundRect(cx, cy, cs, cs, Math.max(4, geo.cell * 0.16));
        ctx.fillStyle = theme.cellBg;
        ctx.fill();
        ctx.strokeStyle = theme.cellBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // 3. Preview line clears when dragging / hovering selected
    let previewClears = { rows: [], cols: [] };
    if (drag && drag.valid && tray[drag.slot]) {
      previewClears = getPreviewClears(tray[drag.slot], drag.gridR, drag.gridC);
    }

    // Highlight threatened clear rows/cols softly
    const pulse = 0.22 + 0.1 * Math.sin(now / 120);
    for (const r of previewClears.rows) {
      roundRect(geo.boardX, geo.boardY + r * geo.cell, geo.boardPx, geo.cell, 8);
      ctx.fillStyle = `rgba(255, 255, 255, ${pulse})`;
      ctx.fill();
    }
    for (const c of previewClears.cols) {
      roundRect(geo.boardX + c * geo.cell, geo.boardY, geo.cell, geo.boardPx, 8);
      ctx.fillStyle = `rgba(255, 255, 255, ${pulse})`;
      ctx.fill();
    }

    // 4. Placed blocks
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        const highlighted = previewClears.rows.includes(r) || previewClears.cols.includes(c);
        drawPrismBlock(
          geo.boardX + c * geo.cell,
          geo.boardY + r * geo.cell,
          geo.cell,
          cell.color,
          1,
          cell.gem,
          highlighted
        );
      }
    }

    // Placement flash fade
    placedFlash = placedFlash.filter((f) => {
      const age = (now - f.t) / 220;
      if (age >= 1) return false;
      ctx.save();
      roundRect(geo.boardX + f.c * geo.cell + 2, geo.boardY + f.r * geo.cell + 2, geo.cell - 4, geo.cell - 4, 8);
      ctx.fillStyle = `rgba(255, 255, 255, ${(1 - age) * 0.45})`;
      ctx.fill();
      ctx.restore();
      return true;
    });

    // 5. Ghost piece preview on board
    if (drag && drag.valid && tray[drag.slot]) {
      const p = tray[drag.slot];
      for (const [dr, dc] of p.cells) {
        drawPrismBlock(
          geo.boardX + (drag.gridC + dc) * geo.cell,
          geo.boardY + (drag.gridR + dr) * geo.cell,
          geo.cell,
          p.color,
          0.42,
          false,
          false
        );
      }
    } else if (selectedSlot >= 0 && hoverCell && tray[selectedSlot]) {
      const p = tray[selectedSlot];
      const r0 = hoverCell.r - Math.floor(p.rows / 2);
      const c0 = hoverCell.c - Math.floor(p.cols / 2);
      const ok = canPlace(p.cells, r0, c0);
      if (ok) {
        for (const [dr, dc] of p.cells) {
          drawPrismBlock(
            geo.boardX + (c0 + dc) * geo.cell,
            geo.boardY + (r0 + dr) * geo.cell,
            geo.cell,
            p.color,
            0.38,
            false,
            false
          );
        }
      }
    }

    // 6. Bomb 3x3 target reticle
    if (bombMode && hoverCell) {
      const rMin = Math.max(0, hoverCell.r - 1);
      const rMax = Math.min(N - 1, hoverCell.r + 1);
      const cMin = Math.max(0, hoverCell.c - 1);
      const cMax = Math.min(N - 1, hoverCell.c + 1);
      const rx = geo.boardX + cMin * geo.cell;
      const ry = geo.boardY + rMin * geo.cell;
      const rw = (cMax - cMin + 1) * geo.cell;
      const rh = (rMax - rMin + 1) * geo.cell;
      ctx.save();
      roundRect(rx + 2, ry + 2, rw - 4, rh - 4, 12);
      ctx.fillStyle = "rgba(255, 207, 74, 0.22)";
      ctx.fill();
      ctx.strokeStyle = "#ffcf4a";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Line-clear beams
    beams = beams.filter((b) => {
      b.life += dt;
      if (b.life >= b.maxLife) return false;
      const k = 1 - b.life / b.maxLife;
      ctx.save();
      ctx.globalAlpha = k * 0.85;
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 18;
      if (b.kind === "row") {
        const bh = geo.cell * k * 0.9;
        const by = geo.boardY + b.idx * geo.cell + (geo.cell - bh) / 2;
        roundRect(geo.boardX, by, geo.boardPx, bh, bh / 2);
      } else {
        const bw = geo.cell * k * 0.9;
        const bx = geo.boardX + b.idx * geo.cell + (geo.cell - bw) / 2;
        roundRect(bx, geo.boardY, bw, geo.boardPx, bw / 2);
      }
      ctx.fill();
      ctx.restore();
      return true;
    });

    // 8. Shockwave rings
    rings = rings.filter((rg) => {
      rg.life += dt;
      if (rg.life >= rg.maxLife) return false;
      const p = rg.life / rg.maxLife;
      const rr = rg.r + (rg.maxR - rg.r) * (1 - Math.pow(1 - p, 3));
      ctx.save();
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rr, 0, Math.PI * 2);
      ctx.strokeStyle = rg.color;
      ctx.globalAlpha = (1 - p) * 0.75;
      ctx.lineWidth = 4 * (1 - p) + 1;
      ctx.stroke();
      ctx.restore();
      return true;
    });

    // 9. Tray panel
    roundRect(geo.trayX - 8, geo.trayY - 6, geo.trayW + 16, geo.trayH + 12, 16);
    ctx.fillStyle = theme.trayBg;
    ctx.fill();
    ctx.strokeStyle = theme.trayBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const sx = geo.trayX + i * geo.slotW;
      const piece = tray[i];
      if (!piece) continue;
      const isDragged = drag && drag.slot === i;
      const isSelected = selectedSlot === i;
      const canFit = pieceFitsAnywhere(piece);

      if (isSelected && !isDragged) {
        roundRect(sx + 6, geo.trayY + 4, geo.slotW - 12, geo.trayH - 8, 12);
        ctx.fillStyle = "rgba(56, 232, 255, 0.14)";
        ctx.fill();
        ctx.strokeStyle = "rgba(56, 232, 255, 0.65)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      const age = Math.min(1, (now - (piece.popAt || 0)) / 240);
      const easePop = 1 - Math.pow(1 - age, 3);
      const maxDimW = (geo.slotW - 20) / Math.max(piece.cols, 1);
      const maxDimH = (geo.trayH - 20) / Math.max(piece.rows, 1);
      const tCell = Math.min(geo.cell * 0.56, maxDimW, maxDimH) * (0.4 + 0.6 * easePop);

      const pw = piece.cols * tCell;
      const ph = piece.rows * tCell;
      const oxSlot = sx + (geo.slotW - pw) / 2;
      const oySlot = geo.trayY + (geo.trayH - ph) / 2;
      const alpha = isDragged ? 0.2 : canFit ? 1 : 0.42;

      for (const [dr, dc] of piece.cells) {
        drawPrismBlock(oxSlot + dc * tCell, oySlot + dr * tCell, tCell, piece.color, alpha, false, isSelected);
      }
    }

    // 10. Particles
    particles = particles.filter((pt) => {
      pt.life += dt;
      if (pt.life >= pt.maxLife) return false;
      pt.vy += 420 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
      const k = 1 - pt.life / pt.maxLife;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.globalAlpha = k;
      ctx.fillStyle = pt.color;
      roundRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size, 2);
      ctx.fill();
      ctx.restore();
      return true;
    });

    // 11. Floating score texts
    floats = floats.filter((fl) => {
      fl.life += dt;
      if (fl.life >= fl.maxLife) return false;
      fl.y += fl.vy * dt;
      fl.vy *= 0.94;
      const k = 1 - fl.life / fl.maxLife;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.font = `900 ${Math.round(22 * fl.scale)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(0,0,0,0.6)";
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.restore();
      return true;
    });

    // 12. Active dragged piece rendered on top
    if (drag && tray[drag.slot]) {
      const p = tray[drag.slot];
      const pw = p.cols * geo.cell;
      const ph = p.rows * geo.cell;
      const px = drag.drawX - pw / 2;
      const py = drag.drawY - ph / 2;
      for (const [dr, dc] of p.cells) {
        drawPrismBlock(px + dc * geo.cell, py + dr * geo.cell, geo.cell, p.color, 0.96, false, true);
      }
    }

    ctx.restore();
  }

  // ===== Button Wiring =====
  function wireUI() {
    document.getElementById("btnPlayClassic").addEventListener("click", () => {
      Audio.unlock(); Audio.click();
      startRun("classic");
    });
    document.getElementById("btnOpenLevels").addEventListener("click", () => {
      Audio.unlock(); Audio.click();
      openLevels();
    });
    document.getElementById("btnPlayDaily").addEventListener("click", () => {
      Audio.unlock(); Audio.click();
      startRun("daily");
    });
    document.getElementById("btnHome").addEventListener("click", () => {
      Audio.unlock(); Audio.click();
      openMenu();
    });
    document.getElementById("btnRestart").addEventListener("click", async () => {
      if (adBusy) return;
      Audio.unlock(); Audio.click();
      adBusy = true;
      await SDK.showInterstitial();
      adBusy = false;
      if (mode === "level") {
        startRun("level", currentLevel);
      } else {
        startRun(mode);
      }
    });

    const toggleLang = () => {
      Audio.unlock(); Audio.click();
      const next = I18N.getLang() === "ru" ? "en" : "ru";
      save.lang = next;
      I18N.setLang(next);
      persistSave();
      updateHUD();
    };
    document.getElementById("btnLang").addEventListener("click", toggleLang);
    document.getElementById("btnMenuLang").addEventListener("click", toggleLang);

    const toggleSound = () => {
      save.sound = !save.sound;
      Audio.setEnabled(save.sound);
      if (save.sound) Audio.click();
      persistSave();
      updateHUD();
    };
    document.getElementById("btnSound").addEventListener("click", toggleSound);
    document.getElementById("btnMenuSound").addEventListener("click", toggleSound);

    document.getElementById("btnThemes").addEventListener("click", () => { Audio.unlock(); Audio.click(); openThemes(); });
    document.getElementById("btnMenuThemes").addEventListener("click", () => { Audio.unlock(); Audio.click(); openThemes(); });
    document.getElementById("btnCloseThemes").addEventListener("click", () => { Audio.click(); closeSubModal(); });
    document.getElementById("btnCloseLevels").addEventListener("click", () => { Audio.click(); closeSubModal(); });
    document.getElementById("btnCloseRefill").addEventListener("click", () => { Audio.click(); closeSubModal(); });

    document.getElementById("boostBomb").addEventListener("click", useBombButton);
    document.getElementById("boostRotate").addEventListener("click", useRotateButton);
    document.getElementById("boostReroll").addEventListener("click", useRerollButton);

    document.getElementById("btnRefillCoins").addEventListener("click", () => {
      if (!pendingRefillBooster) return;
      const price = D.BOOSTER_PRICE[pendingRefillBooster];
      if (save.coins >= price) {
        save.coins -= price;
        save.boosters[pendingRefillBooster] = (save.boosters[pendingRefillBooster] || 0) + 1;
        Audio.coin();
        persistSave();
        updateHUD();
        closeSubModal();
        showToast(I18N.t("adRewarded"));
      } else {
        Audio.invalid();
        showToast(I18N.t("noCoins"));
      }
    });

    document.getElementById("btnRefillAd").addEventListener("click", async () => {
      if (!pendingRefillBooster || adBusy) return;
      adBusy = true;
      const ok = await SDK.showRewarded();
      adBusy = false;
      if (ok) {
        save.boosters[pendingRefillBooster] = (save.boosters[pendingRefillBooster] || 0) + 1;
        Audio.coin();
        persistSave();
        updateHUD();
        closeSubModal();
        showToast(I18N.t("adRewarded"));
      } else {
        showToast(I18N.t("adUnavailable"));
      }
    });

    document.getElementById("btnReviveAd").addEventListener("click", async () => {
      if (adBusy || reviveUsed) return;
      adBusy = true;
      const ok = await SDK.showRewarded();
      adBusy = false;
      if (ok) {
        reviveUsed = true;
        // Clear center 4x4 + deal fresh guaranteed tray
        for (let r = 2; r <= 5; r++) {
          for (let c = 2; c <= 5; c++) {
            if (board[r][c]) {
              spawnShards(r, c, board[r][c].color, 5, 1.1);
              board[r][c] = null;
            }
          }
        }
        generateTray(true);
        document.getElementById("resultOverlay").classList.add("hidden");
        screen = "playing";
        Audio.allClear();
        showToast(I18N.t("revivedToast"));
        SDK.gameplayStart();
        updateHUD();
      } else {
        showToast(I18N.t("adUnavailable"));
      }
    });

    document.getElementById("btnDoubleCoinsAd").addEventListener("click", async () => {
      if (adBusy || coinsDoubled) return;
      adBusy = true;
      const ok = await SDK.showRewarded();
      adBusy = false;
      if (ok) {
        coinsDoubled = true;
        const extra = Math.max(0, runCoins);
        save.coins += extra;
        runCoins += extra;
        document.getElementById("resCoins").textContent = `+${runCoins}`;
        document.getElementById("btnDoubleCoinsAd").classList.add("hidden");
        Audio.coin();
        persistSave();
        updateHUD();
        showToast(I18N.t("coinDoubled"));
      } else {
        showToast(I18N.t("adUnavailable"));
      }
    });

    document.getElementById("btnResultPrimary").addEventListener("click", async () => {
      if (adBusy) return;
      Audio.unlock(); Audio.click();
      adBusy = true;
      await SDK.showInterstitial();
      adBusy = false;
      if (gameOverResult && gameOverResult.won && mode === "level" && currentLevel < D.TOTAL_LEVELS) {
        startRun("level", currentLevel + 1);
      } else if (mode === "level") {
        startRun("level", currentLevel);
      } else {
        startRun(mode);
      }
    });

    document.getElementById("btnResultMenu").addEventListener("click", async () => {
      if (adBusy) return;
      Audio.unlock(); Audio.click();
      adBusy = true;
      await SDK.showInterstitial();
      adBusy = false;
      openMenu();
    });

    global.addEventListener("resize", resizeCanvas);
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(resizeCanvas).observe(canvas.parentElement);
    }
  }

  async function boot() {
    const { langHint } = await SDK.init();
    loadSave();
    const initialLang = save.lang || I18N.detectLang(langHint);
    I18N.setLang(initialLang);
    Audio.setEnabled(save.sound !== false);
    applyTheme(save.theme || "obsidian");
    wireUI();
    resizeCanvas();
    // Draw a friendly live preview board behind the menu
    board = D.getLevelConfig(1).board;
    generateTray(true);
    updateHUD();
    SDK.loadingReady();
    startRenderLoop();
  }

  boot();
})(window);
