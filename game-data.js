(function (global) {
  const GRID_SIZE = 8;

  // Color indices 0..6 map into each theme's glossy jewel gradients [topLight, mid, deepBottom, glow]
  const THEMES = [
    {
      id: "obsidian",
      nameKey: "themeObsidian",
      price: 0,
      boardBg: "#0d1326",
      boardBorder: "rgba(130, 170, 255, 0.25)",
      cellBg: "rgba(255, 255, 255, 0.045)",
      cellBorder: "rgba(255, 255, 255, 0.055)",
      trayBg: "rgba(14, 21, 42, 0.65)",
      trayBorder: "rgba(130, 170, 255, 0.16)",
      previewBg: "linear-gradient(135deg, #0b1021, #192447)",
      blocks: [
        ["#7df9ff", "#1cd2f5", "#0977bd", "rgba(56,232,255,0.65)"],   // Cyan
        ["#ff9eb5", "#ff537d", "#b81d4f", "rgba(255,83,125,0.65)"],   // Coral Pink
        ["#ffe680", "#ffb42e", "#bd6808", "rgba(255,180,46,0.65)"],   // Amber Gold
        ["#c59cff", "#8354ff", "#4920ba", "rgba(131,84,255,0.65)"],   // Violet
        ["#80ffcb", "#18d890", "#088558", "rgba(24,216,144,0.65)"],   // Emerald
        ["#ffba85", "#ff7438", "#b3380d", "rgba(255,116,56,0.65)"],   // Tangerine
        ["#a3ccff", "#478cff", "#1e4bbd", "rgba(71,140,255,0.65)"]    // Royal Blue
      ]
    },
    {
      id: "sunset",
      nameKey: "themeSunset",
      price: 180,
      boardBg: "#210e24",
      boardBorder: "rgba(255, 168, 145, 0.28)",
      cellBg: "rgba(255, 224, 200, 0.05)",
      cellBorder: "rgba(255, 190, 170, 0.06)",
      trayBg: "rgba(38, 16, 42, 0.68)",
      trayBorder: "rgba(255, 168, 145, 0.18)",
      previewBg: "linear-gradient(135deg, #241026, #522042)",
      blocks: [
        ["#ffd19a", "#ff8e53", "#b8451e", "rgba(255,142,83,0.65)"],
        ["#ff9ec4", "#ff4f8b", "#a8194e", "rgba(255,79,139,0.65)"],
        ["#fff099", "#ffc642", "#b87a00", "rgba(255,198,66,0.65)"],
        ["#8af5e2", "#2bc9b8", "#0c7870", "rgba(43,201,184,0.65)"],
        ["#d9a5ff", "#a155ff", "#5c1eb5", "rgba(161,85,255,0.65)"],
        ["#ffc2a1", "#ff725e", "#b52d24", "rgba(255,114,94,0.65)"],
        ["#9fd4ff", "#4f9eff", "#2155b5", "rgba(79,158,255,0.65)"]
      ]
    },
    {
      id: "jade",
      nameKey: "themeJade",
      price: 320,
      boardBg: "#081c18",
      boardBorder: "rgba(110, 240, 198, 0.26)",
      cellBg: "rgba(180, 255, 228, 0.045)",
      cellBorder: "rgba(140, 240, 204, 0.055)",
      trayBg: "rgba(10, 32, 28, 0.7)",
      trayBorder: "rgba(110, 240, 198, 0.16)",
      previewBg: "linear-gradient(135deg, #071916, #144036)",
      blocks: [
        ["#9dffda", "#2ee5a8", "#09855e", "rgba(46,229,168,0.65)"],
        ["#ffe899", "#f4be42", "#a66f0c", "rgba(244,190,66,0.65)"],
        ["#ffb294", "#ea6e4d", "#9e3319", "rgba(234,110,77,0.65)"],
        ["#94f2ff", "#2ec5e5", "#0c7491", "rgba(46,197,229,0.65)"],
        ["#dcffe3", "#7de09b", "#2d8a4e", "rgba(125,224,155,0.65)"],
        ["#ffe0f2", "#e884b8", "#943568", "rgba(232,132,184,0.65)"],
        ["#c9d6ff", "#7291f0", "#32499e", "rgba(114,145,240,0.65)"]
      ]
    },
    {
      id: "arctic",
      nameKey: "themeArctic",
      price: 500,
      boardBg: "#0d1b2d",
      boardBorder: "rgba(186, 228, 255, 0.3)",
      cellBg: "rgba(210, 238, 255, 0.055)",
      cellBorder: "rgba(186, 224, 255, 0.07)",
      trayBg: "rgba(16, 34, 58, 0.68)",
      trayBorder: "rgba(186, 228, 255, 0.2)",
      previewBg: "linear-gradient(135deg, #0d1d33, #234770)",
      blocks: [
        ["#c8f4ff", "#61dcff", "#1c89b8", "rgba(97,220,255,0.65)"],
        ["#c7dfff", "#5d9bff", "#2454b5", "rgba(93,155,255,0.65)"],
        ["#b5ffec", "#4be8c8", "#10947d", "rgba(75,232,200,0.65)"],
        ["#e0cbff", "#9b7bff", "#5035b5", "rgba(155,123,255,0.65)"],
        ["#ffefd1", "#ffd078", "#ba7a14", "rgba(255,208,120,0.65)"],
        ["#ffd1df", "#ff7ea8", "#b3305e", "rgba(255,126,168,0.65)"],
        ["#ffffff", "#b8d0e8", "#6584a3", "rgba(184,208,232,0.65)"]
      ]
    }
  ];

  // Piece library with weight tiers (1=small/friendly, 2=medium, 3=large)
  const PIECES = [
    // Singles & Dominoes
    { id: "dot", cells: [[0, 0]], tier: 1, weight: 8 },
    { id: "h2", cells: [[0, 0], [0, 1]], tier: 1, weight: 10 },
    { id: "v2", cells: [[0, 0], [1, 0]], tier: 1, weight: 10 },
    // Triominoes
    { id: "h3", cells: [[0, 0], [0, 1], [0, 2]], tier: 1, weight: 11 },
    { id: "v3", cells: [[0, 0], [1, 0], [2, 0]], tier: 1, weight: 11 },
    { id: "c2a", cells: [[0, 0], [1, 0], [1, 1]], tier: 1, weight: 9 },
    { id: "c2b", cells: [[0, 0], [0, 1], [1, 0]], tier: 1, weight: 9 },
    { id: "c2c", cells: [[0, 0], [0, 1], [1, 1]], tier: 1, weight: 9 },
    { id: "c2d", cells: [[0, 1], [1, 0], [1, 1]], tier: 1, weight: 9 },
    // Squares
    { id: "sq2", cells: [[0, 0], [0, 1], [1, 0], [1, 1]], tier: 2, weight: 12 },
    { id: "sq3", cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]], tier: 3, weight: 5 },
    // Bars 4 & 5
    { id: "h4", cells: [[0, 0], [0, 1], [0, 2], [0, 3]], tier: 2, weight: 8 },
    { id: "v4", cells: [[0, 0], [1, 0], [2, 0], [3, 0]], tier: 2, weight: 8 },
    { id: "h5", cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], tier: 3, weight: 4 },
    { id: "v5", cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], tier: 3, weight: 4 },
    // T-shapes
    { id: "t1", cells: [[0, 0], [0, 1], [0, 2], [1, 1]], tier: 2, weight: 8 },
    { id: "t2", cells: [[0, 1], [1, 0], [1, 1], [1, 2]], tier: 2, weight: 8 },
    { id: "t3", cells: [[0, 0], [1, 0], [2, 0], [1, 1]], tier: 2, weight: 7 },
    { id: "t4", cells: [[0, 1], [1, 0], [1, 1], [2, 1]], tier: 2, weight: 7 },
    // L & J shapes
    { id: "l1", cells: [[0, 0], [1, 0], [2, 0], [2, 1]], tier: 2, weight: 7 },
    { id: "l2", cells: [[0, 1], [1, 1], [2, 1], [2, 0]], tier: 2, weight: 7 },
    { id: "l3", cells: [[0, 0], [0, 1], [0, 2], [1, 0]], tier: 2, weight: 7 },
    { id: "l4", cells: [[0, 0], [0, 1], [0, 2], [1, 2]], tier: 2, weight: 7 },
    // Big Corners 3x3
    { id: "bl1", cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], tier: 3, weight: 5 },
    { id: "bl2", cells: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], tier: 3, weight: 5 },
    { id: "bl3", cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], tier: 3, weight: 5 },
    { id: "bl4", cells: [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]], tier: 3, weight: 5 },
    // S / Z
    { id: "s1", cells: [[0, 1], [0, 2], [1, 0], [1, 1]], tier: 2, weight: 6 },
    { id: "z1", cells: [[0, 0], [0, 1], [1, 1], [1, 2]], tier: 2, weight: 6 },
    { id: "s2", cells: [[0, 0], [1, 0], [1, 1], [2, 1]], tier: 2, weight: 6 },
    { id: "z2", cells: [[0, 1], [1, 0], [1, 1], [2, 0]], tier: 2, weight: 6 },
    // Rectangles 2x3 / 3x2
    { id: "r23", cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], tier: 3, weight: 3 },
    { id: "r32", cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]], tier: 3, weight: 3 }
  ];

  // Deterministic PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function getTodayKey() {
    const d = new Date();
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function normalizeCells(cells) {
    let minR = Infinity, minC = Infinity;
    for (const [r, c] of cells) {
      if (r < minR) minR = r;
      if (c < minC) minC = c;
    }
    const norm = cells.map(([r, c]) => [r - minR, c - minC]);
    let maxR = 0, maxC = 0;
    for (const [r, c] of norm) {
      if (r > maxR) maxR = r;
      if (c > maxC) maxC = c;
    }
    return { cells: norm, rows: maxR + 1, cols: maxC + 1 };
  }

  function rotateCellsCW(cells) {
    const rotated = cells.map(([r, c]) => [c, -r]);
    return normalizeCells(rotated);
  }

  function shapeSignature(cells) {
    return cells.map(([r, c]) => `${r},${c}`).sort().join("|");
  }

  // Build 36 varied, attractive, fair levels
  function makeEmptyBoard() {
    return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  }

  function createPattern(idx, rng) {
    const board = makeEmptyBoard();
    const type = idx % 6;
    const baseColor = idx % 7;
    const altColor = (idx + 2) % 7;

    const place = (r, c, color, gem) => {
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
        board[r][c] = { color, gem: !!gem };
      }
    };

    if (type === 0) {
      // Corner diamonds
      [[0, 0], [0, 1], [1, 0], [0, 6], [0, 7], [1, 7], [6, 0], [7, 0], [7, 1], [6, 7], [7, 6], [7, 7]]
        .forEach(([r, c], i) => place(r, c, i % 2 === 0 ? baseColor : altColor, i % 3 === 0));
    } else if (type === 1) {
      // Center cross leaving open outer lanes
      [[2, 3], [2, 4], [3, 2], [3, 3], [3, 4], [3, 5], [4, 2], [4, 3], [4, 4], [4, 5], [5, 3], [5, 4]]
        .forEach(([r, c], i) => place(r, c, i % 2 === 0 ? baseColor : altColor, (r === 3 || r === 4) && (c === 3 || c === 4)));
    } else if (type === 2) {
      // Diagonal ribbon
      for (let i = 1; i < 7; i++) {
        place(i, i, (baseColor + (i % 3)) % 7, i % 2 === 1);
        if (i < 6) place(i, i + 1, altColor, false);
      }
    } else if (type === 3) {
      // Twin pillars
      for (let r = 1; r <= 6; r++) {
        place(r, 2, baseColor, r === 2 || r === 5);
        place(r, 5, altColor, r === 2 || r === 5);
      }
    } else if (type === 4) {
      // Hollow frame corners + center dots
      for (let i = 1; i <= 6; i++) {
        if (i !== 3 && i !== 4) {
          place(1, i, baseColor, i === 1 || i === 6);
          place(6, i, baseColor, i === 1 || i === 6);
          place(i, 1, altColor, false);
          place(i, 6, altColor, false);
        }
      }
      place(3, 3, (baseColor + 3) % 7, true);
      place(4, 4, (baseColor + 3) % 7, true);
    } else {
      // Checker islands
      for (let r = 1; r < 7; r += 2) {
        for (let c = 1; c < 7; c += 2) {
          place(r, c, (baseColor + ((r + c) >> 1)) % 7, rng() < 0.55);
          if (rng() < 0.45) place(r, c + 1, altColor, false);
        }
      }
    }
    return board;
  }

  function getLevelConfig(levelNum) {
    const idx = Math.max(0, Math.min(35, levelNum - 1));
    const rng = mulberry32(10007 + levelNum * 7919);
    const board = createPattern(idx, rng);

    let gemCount = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (board[r][c] && board[r][c].gem) gemCount++;
      }
    }

    const goal = {};
    if (levelNum <= 4) {
      goal.score = 260 + levelNum * 110;
    } else if (levelNum % 3 === 1) {
      goal.lines = 4 + Math.floor(levelNum / 4);
      goal.score = 350 + levelNum * 65;
    } else if (levelNum % 3 === 2) {
      if (gemCount < 3) {
        board[3][3] = { color: idx % 7, gem: true };
        board[4][4] = { color: (idx + 3) % 7, gem: true };
        board[2][5] = { color: (idx + 5) % 7, gem: true };
        gemCount += 3;
      }
      goal.gems = gemCount;
      goal.lines = 3 + Math.floor(levelNum / 6);
    } else {
      goal.score = 450 + levelNum * 85;
      goal.gems = Math.max(2, gemCount);
    }

    const reward = 25 + Math.floor(levelNum * 3.5);
    return { levelNum, board, goal, reward, seed: 10007 + levelNum * 7919 };
  }

  function getDailyConfig() {
    const key = getTodayKey();
    const seed = hashString("prism-daily-" + key);
    const rng = mulberry32(seed);
    const board = createPattern(seed % 6, rng);
    let gemCount = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (board[r][c] && board[r][c].gem) gemCount++;
      }
    }
    if (gemCount < 4) {
      [[1, 3], [3, 6], [6, 4], [4, 1]].forEach(([r, c], i) => {
        board[r][c] = { color: i % 7, gem: true };
        gemCount++;
      });
    }
    return {
      key,
      seed,
      board,
      goal: { score: 850, lines: 8, gems: gemCount },
      reward: 90
    };
  }

  global.PrismData = {
    GRID_SIZE,
    TOTAL_LEVELS: 36,
    THEMES,
    PIECES,
    BOOSTER_PRICE: { bomb: 70, rotate: 45, reroll: 55 },
    mulberry32,
    getTodayKey,
    normalizeCells,
    rotateCellsCW,
    shapeSignature,
    makeEmptyBoard,
    getLevelConfig,
    getDailyConfig
  };
})(window);
