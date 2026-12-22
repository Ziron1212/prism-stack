(function (global) {
  let ctx = null;
  let userEnabled = true;
  let tempMuted = false;

  // Pentatonic C-major crystal scale across 2 octaves (warm, uplifting, never harsh)
  const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  function ensureContext() {
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended" && !tempMuted && userEnabled) {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function isActive() {
    return userEnabled && !tempMuted;
  }

  function setEnabled(flag) {
    userEnabled = !!flag;
    if (!userEnabled && ctx && ctx.state === "running") {
      ctx.suspend().catch(() => {});
    } else if (userEnabled && !tempMuted) {
      ensureContext();
    }
  }

  function setTempMuted(flag) {
    tempMuted = !!flag;
    if (!ctx) return;
    if (tempMuted && ctx.state === "running") {
      ctx.suspend().catch(() => {});
    } else if (!tempMuted && userEnabled && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  }

  function tone(freq, dur, type, gainPeak, delay, endFreq) {
    if (!isActive()) return;
    const ac = ensureContext();
    if (!ac) return;
    const t0 = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || "triangle";
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak || 0.14, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function playNoise(dur, gainPeak, filterFreq, delay) {
    if (!isActive()) return;
    const ac = ensureContext();
    if (!ac) return;
    const t0 = ac.currentTime + (delay || 0);
    const sampleCount = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, sampleCount, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterFreq || 900, t0);
    const g = ac.createGain();
    g.gain.setValueAtTime(gainPeak || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    src.start(t0);
  }

  const AudioFX = {
    unlock() {
      ensureContext();
    },
    setEnabled,
    isEnabled() { return userEnabled; },
    setTempMuted,
    pickup() {
      tone(420, 0.06, "sine", 0.07, 0, 560);
    },
    place() {
      tone(190, 0.09, "triangle", 0.16, 0, 110);
      tone(520, 0.055, "sine", 0.06, 0.008, 620);
    },
    invalid() {
      tone(175, 0.11, "sawtooth", 0.045, 0, 125);
    },
    clear(linesCount, combo) {
      const baseIdx = Math.min(SCALE.length - 4, Math.max(0, combo - 1));
      const notes = Math.min(4, 1 + linesCount);
      for (let i = 0; i < notes; i++) {
        const f = SCALE[Math.min(SCALE.length - 1, baseIdx + i)];
        tone(f, 0.28 + i * 0.05, "triangle", 0.13, i * 0.045);
        tone(f * 2, 0.18, "sine", 0.045, i * 0.045);
      }
      if (linesCount >= 2 || combo >= 3) {
        playNoise(0.18, 0.06, 2200, 0.02);
      }
    },
    allClear() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        tone(f, 0.42, "triangle", 0.14, i * 0.055);
      });
    },
    bomb() {
      tone(120, 0.32, "sine", 0.26, 0, 38);
      playNoise(0.32, 0.19, 680, 0);
    },
    booster() {
      tone(587.33, 0.09, "sine", 0.09, 0, 783.99);
      tone(880, 0.12, "triangle", 0.08, 0.05);
    },
    win() {
      [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(f, 0.38, "triangle", 0.14, i * 0.075);
      });
    },
    gameOver() {
      [392.0, 329.63, 293.66, 220.0].forEach((f, i) => {
        tone(f, 0.28, "triangle", 0.11, i * 0.11);
      });
    },
    coin() {
      tone(987.77, 0.08, "sine", 0.07, 0);
      tone(1318.5, 0.14, "sine", 0.07, 0.05);
    },
    click() {
      tone(660, 0.04, "sine", 0.05, 0, 720);
    }
  };

  document.addEventListener("visibilitychange", () => {
    setTempMuted(document.hidden);
  });

  global.PrismAudio = AudioFX;
})(window);
