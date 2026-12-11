(() => {
  "use strict";

  // DEVILISH - 20 Trials of Flame & Steel
  // HTML5 Canvas + Web Audio API platformer with visible hazards, persistent level order, & Hand Cam.

  const State = { TITLE: 0, PLAY: 1, DEAD: 2, WON: 3, END: 4, BOSS: 5, SCENE: 6, EDITOR: 7 };

  const TS = 32;
  const COLS = 40;
  const ROWS = 22;
  const W = 1280.0;
  const H = 704.0;
  const LEVEL_COUNT = 20;
  const STORAGE_TLIMIT_KEY = "devilish_time_limit";
  let TIME_LIMIT = Math.max(60, Number(localStorage.getItem(STORAGE_TLIMIT_KEY)) || 600.0); // default 10 minutes (changeable from main menu)
  const LOCK_PASSCODE = "0000";
  const PLAY_PASSCODE = "0000";

  const STORAGE_TIME_KEY = "devilish_session_time";
  const STORAGE_LOCK_KEY = "devilish_session_locked";
  const STORAGE_ORDER_KEY = "devilish_level_order";
  const STORAGE_CLOAK_KEY = "devilish_cloak_idx";
  const STORAGE_MUTE_KEY = "devilish_muted";
  const STORAGE_CLEARS_KEY = "devilish_clears";

  // Gesture controls (Webcam + MediaPipe HandLandmarker + low-latency local fallback)
  const GESTURE_RAMP = 0.045;
  const GESTURE_HOLD_GRACE = 0.10;
  const GESTURE_TIMEOUT = 0.35;
  const GESTURE_ALPHA = 0.94;
  const GESTURE_LEAD = 0.045; // seconds of look-ahead used to hide camera/inference delay
  const PALM_RELEASE_FRAMES = 2; // closed-hand frames needed before the jump re-arms (stops flicker double-jumps)

  // Player tuning (bigger hero + consistent full-height jump on every tap)
  const PW = 25.0;
  const PH = 35.0;
  const PLAYER_SCALE = 1.25;
  const RUN = 240.0;
  const ACC_G = 2800.0;
  const ACC_A = 1900.0;
  const FRIC_G = 3200.0;
  const FRIC_A = 700.0;
  const GRAV = 1700.0;
  const MAX_FALL = 900.0;
  const JUMP_V = -685.0;
  const SPRING_V = -960.0;

  // Crumbling platform timings (clearly telegraphed, never instant)
  const CRUMBLE_DELAY = 0.75;
  const CRUMBLE_RESPAWN = 1.8;

  const CLOAK_THEMES = [
    { name: "Crimson", cloak: [0.86, 0.22, 0.34], trim: [1.0, 0.82, 0.35], visor: [0.38, 0.95, 1.0], armor: [0.22, 0.28, 0.46] },
    { name: "Abyssal Cyan", cloak: [0.12, 0.68, 0.88], trim: [0.75, 0.96, 1.0], visor: [1.0, 0.82, 0.35], armor: [0.16, 0.22, 0.36] },
    { name: "Royal Gold", cloak: [0.92, 0.68, 0.16], trim: [1.0, 0.96, 0.72], visor: [1.0, 0.35, 0.45], armor: [0.26, 0.18, 0.36] },
    { name: "Shadow Violet", cloak: [0.56, 0.26, 0.88], trim: [0.92, 0.65, 1.0], visor: [0.35, 1.0, 0.65], armor: [0.18, 0.14, 0.30] },
  ];

  const canvas = document.getElementById("game");
  const stage = document.getElementById("stage");
  const ctx = canvas.getContext("2d", { alpha: false });

  const mainMenu = document.getElementById("main-menu");
  const playBtn = document.getElementById("play-btn");
  const settingsOpenBtn = document.getElementById("settings-open-btn");
  const controlsOpenBtn = document.getElementById("controls-open-btn");
  const menuCamBtn = document.getElementById("menu-cam-btn");
  const menuOrderSummary = document.getElementById("menu-order-summary");
  const menuCloakSummary = document.getElementById("menu-cloak-summary");
  const menuClearsSummary = document.getElementById("menu-clears-summary");
  const menuTimeSummary = document.getElementById("menu-time-summary");

  const timerOpenBtn = document.getElementById("timer-open-btn");
  const timerOverlay = document.getElementById("timer-overlay");
  const timerValue = document.getElementById("timer-value");
  const timerMsg = document.getElementById("timer-msg");
  const shiftOverlay = document.getElementById("shift-overlay");
  const shiftCurrent = document.getElementById("shift-current");
  const pauseBtn = document.getElementById("pause-btn");
  const pauseOverlay = document.getElementById("pause-overlay");
  const pauseResumeBtn = document.getElementById("pause-resume-btn");
  const pauseRestartBtn = document.getElementById("pause-restart-btn");
  const pauseMenuBtn = document.getElementById("pause-menu-btn");

  const playPassOverlay = document.getElementById("play-pass-overlay");
  const playPassInput = document.getElementById("play-pass-input");
  const playPassCancel = document.getElementById("play-pass-cancel");
  const playPassSubmit = document.getElementById("play-pass-submit");
  const playPassError = document.getElementById("play-pass-error");

  const lockOverlay = document.getElementById("lock-overlay");
  const passcodeInput = document.getElementById("passcode-input");
  const unlockBtn = document.getElementById("unlock-btn");
  const lockError = document.getElementById("lock-error");

  const orderOverlay = document.getElementById("order-overlay");
  const orderGrid = document.getElementById("order-grid");
  const orderPreview = document.getElementById("order-preview");
  const orderInput = document.getElementById("order-input");
  const orderClearBtn = document.getElementById("order-clear-btn");
  const orderResetBtn = document.getElementById("order-reset-btn");
  const orderCloseBtn = document.getElementById("order-close-btn");
  const orderPlayBtn = document.getElementById("order-play-btn");
  const orderError = document.getElementById("order-error");

  const settingsOverlay = document.getElementById("settings-overlay");
  const settingsOrderSub = document.getElementById("settings-order-sub");
  const settingsEditOrder = document.getElementById("settings-edit-order");
  const settingsCloakSub = document.getElementById("settings-cloak-sub");
  const settingsCloakBtn = document.getElementById("settings-cloak-btn");
  const settingsSoundSub = document.getElementById("settings-sound-sub");
  const settingsSoundBtn = document.getElementById("settings-sound-btn");
  const settingsResetStats = document.getElementById("settings-reset-stats");
  const settingsCloseBtn = document.getElementById("settings-close-btn");
  const musicOpenBtn = document.getElementById("music-open-btn");
  const musicOverlay = document.getElementById("music-overlay");
  const musicLevelTab = document.getElementById("music-level-tab");
  const musicBossTab = document.getElementById("music-boss-tab");
  const musicTrackSelect = document.getElementById("music-track");
  const musicStartInput = document.getElementById("music-start");
  const musicEndInput = document.getElementById("music-end");
  const musicStartValue = document.getElementById("music-start-value");
  const musicEndValue = document.getElementById("music-end-value");
  const musicVolumeInput = document.getElementById("music-volume");
  const musicVolumeValue = document.getElementById("music-volume-value");
  const musicPreviewBtn = document.getElementById("music-preview-btn");
  const musicStopBtn = document.getElementById("music-stop-btn");
  const musicCloseBtn = document.getElementById("music-close-btn");
  const musicStatus = document.getElementById("music-status");

  const controlsOverlay = document.getElementById("controls-overlay");
  const controlsCloseBtn = document.getElementById("controls-close-btn");

  const camPreview = document.getElementById("cam-preview");
  const camCtx = camPreview.getContext("2d", { alpha: false });
  const camBtn = document.getElementById("cam-btn");
  const camVideo = document.getElementById("cam-video");

  // --------------------------------------------------------------------------
  // Math / Color helpers
  // --------------------------------------------------------------------------
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const randRange = (lo, hi) => lo + Math.random() * (hi - lo);
  const moveToward = (cur, target, maxDelta) => {
    if (Math.abs(target - cur) <= maxDelta) return target;
    return cur + Math.sign(target - cur) * maxDelta;
  };
  const cellKey = (x, y) => `${x},${y}`;
  const rgba = (r, g, b, a = 1) =>
    `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${clamp(a, 0, 1)})`;
  const lerpColor = (c1, c2, t, a = 1) =>
    rgba(lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t), a);

  function fmtTime(t) {
    const mins = Math.floor(t / 60.0);
    const secs = Math.floor(t) % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  }

  function loadSavedOrder() {
    try {
      const raw = localStorage.getItem(STORAGE_ORDER_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length > 0 && arr.every((n) => Number.isInteger(n) && n >= 0 && n < LEVEL_COUNT)) {
          return arr;
        }
      }
    } catch (_) {}
    return Array.from({ length: LEVEL_COUNT }, (_, idx) => idx);
  }

  function saveOrder(arr) {
    try {
      localStorage.setItem(STORAGE_ORDER_KEY, JSON.stringify(arr));
    } catch (_) {}
  }

  let state = State.TITLE;
  let levelOrder = loadSavedOrder();
  let orderPos = 0;
  let levelIdx = 0;
  let level = null;
  let grid = [];
  let startCell = { x: 2, y: 19 };
  let crumbles = new Map();
  let ents = [];
  let springAnim = new Map();
  let standingPlat = null;

  let pos = { x: 0, y: 0 };
  let vel = { x: 0, y: 0 };
  let onGround = false;
  let coyote = 0.0;
  let jumpBuf = 0.0;
  let face = 1;
  let squash = { x: 1, y: 1 };
  let animT = 0.0;

  let deaths = 0;
  let totalTime = 0.0;
  let limitTime = Number(localStorage.getItem(STORAGE_TIME_KEY)) || 0.0;
  let isLocked = localStorage.getItem(STORAGE_LOCK_KEY) === "1" || limitTime >= TIME_LIMIT;
  let cloakIdx = clamp(parseInt(localStorage.getItem(STORAGE_CLOAK_KEY) || "0", 10) || 0, 0, CLOAK_THEMES.length - 1);
  let isMuted = localStorage.getItem(STORAGE_MUTE_KEY) === "1";
  let totalClears = parseInt(localStorage.getItem(STORAGE_CLEARS_KEY) || "0", 10) || 0;

  let savedLimitTime = limitTime;
  function saveSessionTime() {
    savedLimitTime = limitTime;
    localStorage.setItem(STORAGE_TIME_KEY, limitTime.toFixed(2));
  }

  let gDeadzone = 0.055;
  let speedMul = 1;
  let jumpMul = 1;

  let isPaused = false;
  let lockShown = false;
  let playPassOpen = false;
  let orderModalOpen = false;
  let orderContext = "play"; // "play" | "settings"
  let settingsModalOpen = false;
  let musicModalOpen = false;
  let controlsModalOpen = false;
  let tuningOverlay = null;
  let timerModalOpen = false;
  let shiftModalOpen = false;
  let shiftPos = 0;

  let levelTime = 0.0;
  let shake = 0.0;
  let flash = 0.0;
  let stateT = 0.0;
  let bannerT = 0.0;
  let fadeIn = 0.0;
  let clock = 0.0;
  let taunt = "";
  let camOff = { x: 0, y: 0 };

  let fpsFrames = 0;
  let fpsTimer = 0.0;
  let fpsValue = 60;

  let gEnabled = false;
  let gCamActive = false;
  let gCamStarting = false;
  let gHand = false;
  let gX = 0.5;
  let gCenter = 0.5;
  let gPalm = false;
  let gPrevPalm = false;
  let gAge = 999.0;
  let gJumpCooldown = 0.0;
  let gSmoothedX = null;
  let gVx = 0.0; // hand x velocity (screen widths / second)
  let gLastResultAt = 0;
  let gPalmMiss = 0;
  let gMoving = false; // zone hysteresis
  let gSendAt = 0;
  let gLatencyMs = 0;
  let gLastLms = null;
  let gLastVideoTime = -1;
  let gLastPreviewVideoTime = -1;
  let gLastDetectVideoTime = -1;
  let gLastFrameAdvanceAt = 0;
  let gLastDetectAt = 0;
  let gLastDetectTs = 0;
  let gDetectErrors = 0;
  let gForceCpu = false;
  let gFallbackMode = false;
  let gFallbackY = 0.6;
  let gPrevGrayFrame = null;
  let gRecreatingLandmarker = false;
  let gRestartingCam = false;
  let gPumpRafId = 0;
  let gVfcId = 0;
  let handLandmarker = null;
  let visionFileset = null;
  let visionModule = null;
  let camStream = null;
  const camProcCanvas = document.createElement("canvas");
  camProcCanvas.width = 192;
  camProcCanvas.height = 144;
  const camProcCtx = camProcCanvas.getContext("2d", { willReadFrequently: true });
  const camSendCanvas = document.createElement("canvas");
  camSendCanvas.width = 192;
  camSendCanvas.height = 144;
  const camSendCtx = camSendCanvas.getContext("2d", { alpha: false });

  let parts = [];
  let embers = [];

  const taunts = [
    "Ouch! Watch your step.",
    "Too hot to handle!",
    "Mind the steel!",
    "So close!",
    "Almost had it!",
    "Sharp landing.",
    "Try again!",
    "Timing is everything.",
    "Steady now...",
    "Dust off your cloak!",
  ];

  // --------------------------------------------------------------------------
  // Audio (synthesized via Web Audio API)
  // --------------------------------------------------------------------------
  let audioCtx = null;
  let masterGain = null;
  let compressor = null;
  const sfxBuffers = {};

  function makeSfxBuffer(ac, f0, f1, dur, vol, wave, noise) {
    const rate = 22050;
    const n = Math.floor(rate * dur);
    const buf = ac.createBuffer(1, n, rate);
    const ch = buf.getChannelData(0);
    let phase = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const f = lerp(f0, f1, t);
      phase += f / rate;
      let s = 0.0;
      if (wave === 0) {
        s = Math.sign(Math.sin(Math.PI * 2 * phase));
      } else if (wave === 1) {
        s = Math.sin(Math.PI * 2 * phase);
      } else {
        s = 2.0 * (phase - Math.floor(phase + 0.5));
      }
      s = s * (1.0 - noise) + (Math.random() * 2 - 1) * noise;
      const env = (1.0 - t) * Math.min(1.0, t * 40.0);
      ch[i] = clamp(s * env * vol, -1.0, 1.0);
    }
    return buf;
  }

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.15;
      compressor.connect(audioCtx.destination);

      masterGain = audioCtx.createGain();
      masterGain.gain.value = isMuted ? 0.0 : 0.65;
      masterGain.connect(compressor);

      sfxBuffers.jump = makeSfxBuffer(audioCtx, 260, 620, 0.14, 0.28, 0, 0.0);
      sfxBuffers.land = makeSfxBuffer(audioCtx, 120, 60, 0.06, 0.3, 1, 0.5);
      sfxBuffers.die = makeSfxBuffer(audioCtx, 520, 40, 0.45, 0.5, 2, 0.35);
      sfxBuffers.win = makeSfxBuffer(audioCtx, 440, 1320, 0.45, 0.35, 1, 0.0);
      sfxBuffers.boing = makeSfxBuffer(audioCtx, 180, 900, 0.3, 0.35, 1, 0.0);
      sfxBuffers.vanish = makeSfxBuffer(audioCtx, 300, 90, 0.15, 0.25, 1, 0.6);
      sfxBuffers.respawn = makeSfxBuffer(audioCtx, 420, 760, 0.14, 0.2, 1, 0.0);
      startMusic();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  // Unlock audio automatically on first pointer interaction anywhere
  window.addEventListener("pointerdown", () => {
    ensureAudio();
  }, { passive: true });

  // --------------------------------------------------------------------------
  // Procedural music: intense boss fights, 4 distinct level themes, & animations
  // --------------------------------------------------------------------------
  const music = { gain: null, timer: null, mode: null, step: 0, nextT: 0, noise: null };

  function mFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }
  function mTone(midi, t, dur, type, vol, lp, detune = 0) {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.value = mFreq(midi);
    if (detune) o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = o;
    if (lp) {
      const f = audioCtx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      o.connect(f);
      out = f;
    }
    out.connect(g);
    g.connect(music.gain);
    o.start(t);
    o.stop(t + dur + 0.04);
  }
  function mKick(t, vol, punch = 165) {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.setValueAtTime(punch, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.13);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    o.connect(g);
    g.connect(music.gain);
    o.start(t);
    o.stop(t + 0.21);
  }
  function mSnare(t, vol) {
    mTone(56, t, 0.07, "triangle", vol * 0.45, 700);
    mNoise(t, 0.13, vol, 1400);
  }
  function mNoise(t, dur, vol, hp) {
    if (!music.noise) {
      const len = audioCtx.sampleRate;
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      music.noise = buf;
    }
    const s = audioCtx.createBufferSource();
    s.buffer = music.noise;
    const f = audioCtx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = hp;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(music.gain);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  function musicMode() {
    if (isLocked || lockShown) return null;
    if (state === State.BOSS) return boss && boss.num === 2 ? "boss2" : "boss1";
    if (state === State.SCENE) {
      return scene && scene.slides === OUTRO ? "scene_outro" : "scene_intro";
    }
    if (state === State.TITLE) return "title";
    if (state === State.END) return "end";
    if (state === State.PLAY || state === State.DEAD || state === State.WON) {
      const themeIdx = levelIdx >= 0 ? levelIdx % 4 : 0;
      return `level${themeIdx}`;
    }
    return null;
  }

  function bossIntensity() {
    if (!boss) return 0.0;
    const prog = clamp(boss.dodged / Math.max(1, boss.total), 0, 1);
    const lost = clamp(3 - (boss.hearts || 0), 0, 3) * 0.1;
    return clamp(prog + lost, 0, 1);
  }

  // One 16th-note step of procedural music
  function musicStep(mode, s, t) {
    const bar = Math.floor(s / 16) % 4;
    const st = s % 16;

    if (mode === "boss1" || mode === "boss2") {
      // Intense, fast-paced boss battle music
      const k = bossIntensity();
      const finalBoost = mode === "boss2" ? 0.25 : 0.0;
      const intensity = clamp(k + finalBoost, 0, 1);
      const r = (mode === "boss2" ? 29 : 31) + [0, 1, 3, 6][bar]; // Phrygian dominant + tritone tension

      // Relentless driving bass (double-layered sawtooth)
      const bassNote = r + (st % 4 === 2 ? 12 : st % 8 === 7 ? 1 : 0);
      mTone(bassNote, t, 0.11, "sawtooth", 0.24, 950 + intensity * 1200);
      mTone(bassNote - 12, t, 0.11, "square", 0.13, 350);

      // Heavy double-kick + thunderous snare + rapid fills
      if (st % 4 === 0 || (intensity > 0.2 && (st === 6 || st === 10)) || (intensity > 0.55 && st % 2 === 0 && st >= 12)) {
        mKick(t, 0.85, 190);
      }
      if (st === 4 || st === 12) mSnare(t, 0.42);
      if (bar === 3 && st >= 10 && st % 2 === (intensity > 0.5 ? 0 : 1)) {
        mSnare(t, 0.22 + (st - 10) * 0.04);
      }
      mNoise(t, 0.03, 0.11 + intensity * 0.09, 7500);

      // Aggressive power chord stabs
      if (st === 0 || st === 6 || st === 10) {
        mTone(r + 12, t, 0.18, "sawtooth", 0.11, 2200, -7);
        mTone(r + 19, t, 0.18, "sawtooth", 0.10, 2200, 7);
      }

      // Urgent Devil-throne lead melody
      const bossMel = [24, -1, 25, 24, 27, -1, 24, 22, 24, -1, 30, 29, 27, 25, 24, 19];
      const mOff = bossMel[st];
      if (mOff >= 0) {
        mTone(r + mOff, t, 0.13, "sawtooth", 0.12 + intensity * 0.06, 3400);
        if (intensity > 0.45) {
          mTone(r + mOff + 12, t, 0.08, "square", 0.05, 4200);
        }
      }
      return;
    }

    if (mode === "level0") {
      // Castle Hall Theme (A minor, crisp chiptune-synth adventure march)
      const r = 45 + [0, -2, -4, -5][bar];
      if ([0, 2, 4, 6, 8, 10, 12, 14].includes(st)) {
        mTone(r - 12 + (st % 4 === 2 ? 12 : 0), t, 0.13, "sawtooth", 0.19, 650);
      }
      if (st === 0 || st === 8 || st === 10) mKick(t, 0.62);
      if (st === 4 || st === 12) mSnare(t, 0.25);
      if (st % 2 === 1) mNoise(t, 0.03, 0.08, 7000);
      const mel = [12, -1, 15, -1, 19, 17, 15, -1, 14, -1, 15, 17, 19, -1, 12, -1];
      if (mel[st] >= 0) mTone(r + mel[st], t, 0.17, "square", 0.09, 2600);
      return;
    }

    if (mode === "level1") {
      // Molten Cavern Theme (E minor, syncopated industrial groove)
      const r = 40 + [0, 3, 5, 2][bar];
      if ([0, 3, 6, 8, 11, 14].includes(st)) {
        mTone(r - 12, t, 0.15, "sawtooth", 0.22, 520 + (st % 6) * 60);
      }
      if (st === 0 || st === 3 || st === 8) mKick(t, 0.66, 145);
      if (st === 4 || st === 12 || (bar === 3 && st === 15)) mSnare(t, 0.28);
      if (st % 2 === 0) mNoise(t, 0.035, 0.07, 6200);
      const arp = [12, 15, 19, 24, 19, 15, 14, 15];
      if (st % 2 === 0) mTone(r + arp[(st >> 1) % 8], t, 0.12, "triangle", 0.12, 2200);
      return;
    }

    if (mode === "level2") {
      // Clockwork Spire Theme (D minor, fast baroque arpeggios & driving pulse)
      const r = 38 + [0, 5, 3, 7][bar];
      if (st % 4 === 0) mKick(t, 0.58);
      if (st === 4 || st === 12) mSnare(t, 0.22);
      if (st % 2 === 1) mNoise(t, 0.025, 0.09, 8500);
      mTone(r + (st % 2 === 0 ? 0 : 12), t, 0.1, "triangle", 0.18, 900);
      const baroq = [12, 19, 15, 19, 24, 19, 15, 19, 14, 21, 17, 21, 26, 21, 17, 14];
      mTone(r + baroq[st], t, 0.09, "square", 0.075, 2800);
      return;
    }

    if (mode === "level3") {
      // Crimson Ascent Theme (C# minor, urgent high-energy finale climb)
      const r = 37 + [0, 8, 5, 7][bar];
      if (st % 2 === 0) mTone(r + (st % 4 === 2 ? 12 : 0), t, 0.11, "sawtooth", 0.20, 900);
      if (st === 0 || st === 6 || st === 8) mKick(t, 0.68);
      if (st === 4 || st === 12) mSnare(t, 0.30);
      mNoise(t, 0.02, 0.07, 7800);
      const lead = [24, -1, 24, 27, 29, -1, 27, 24, 23, -1, 24, 27, 31, -1, 29, 27];
      if (lead[st] >= 0) mTone(r + lead[st], t, 0.14, "sawtooth", 0.10, 3100);
      return;
    }

    if (mode === "scene_intro") {
      // Cutscene Intro Animation: mysterious music-box + dark story tension
      const r = 41 + [0, 3, 1, -2][bar]; // F minor
      if (st === 0) {
        for (const off of [0, 3, 7]) mTone(r + off, t, 16 * music.sixteenth * 1.04, "triangle", 0.12, 1100);
        mTone(r - 12, t, 16 * music.sixteenth, "sine", 0.18, 380);
      }
      const box = [12, -1, 19, -1, 15, -1, 24, -1, 22, -1, 19, -1, 15, -1, 14, -1];
      if (box[st] >= 0) mTone(r + 12 + box[st], t, 0.55, "sine", 0.10, 3400);
      if (st === 0 || st === 8) mKick(t, 0.28, 120);
      if (scene && scene.i >= 1 && st === 12) mTone(r + 1, t, 0.4, "sawtooth", 0.07, 650);
      return;
    }

    if (mode === "scene_outro") {
      // Cutscene Outro Animation: warm, emotional reunion theme
      const r = 41 + [0, 5, 7, 0][bar]; // F major
      if (st === 0) {
        for (const off of [0, 4, 7, 11]) mTone(r + off, t, 16 * music.sixteenth * 1.05, "triangle", 0.11, 1600);
        mTone(r - 12, t, 16 * music.sixteenth, "sine", 0.18, 420);
      }
      const chimes = [12, -1, 16, -1, 19, -1, 24, -1, 21, -1, 19, -1, 16, -1, 14, -1];
      if (chimes[st] >= 0) mTone(r + 12 + chimes[st], t, 0.6, "sine", 0.11, 3800);
      if (st === 0 || st === 10) mKick(t, 0.24, 110);
      return;
    }

    if (mode === "title") {
      // Main Menu: moody dark-castle atmosphere
      const r = 45 + [0, 5, 3, 2][bar];
      if (st === 0) {
        for (const off of [0, 3, 7]) mTone(r + off, t, 16 * music.sixteenth * 1.05, "triangle", 0.10, 1000);
        mTone(r - 12, t, 16 * music.sixteenth, "sine", 0.16, 360);
      }
      if ([0, 6, 10, 14].includes(st)) {
        const sc = [12, 15, 19, 22, 19, 15];
        mTone(r + sc[(s + st) % sc.length], t, 0.5, "sine", 0.09, 2600);
      }
      if (st === 0 || st === 8) mKick(t, 0.26, 120);
      return;
    }

    if (mode === "end") {
      // Victory Screen: triumphant fanfare
      const r = 48 + [0, 5, 7, 0][bar];
      if (st === 0) {
        for (const off of [0, 4, 7]) mTone(r + off, t, 12 * music.sixteenth, "triangle", 0.12, 1800);
      }
      if (st % 4 === 0) mKick(t, 0.45);
      if (st === 4 || st === 12) mSnare(t, 0.20);
      const fanfare = [12, -1, 16, 19, 24, -1, 19, -1, 21, -1, 19, 16, 19, -1, 24, -1];
      if (fanfare[st] >= 0) mTone(r + fanfare[st], t, 0.22, "square", 0.08, 2800);
    }
  }

  function musicTick() {
    // Keep the HTML audio soundtrack in sync even if Web Audio is unavailable.
    syncCustomMusicToGame();
    if (!audioCtx || audioCtx.state !== "running") return;
    const mode = musicMode();
    const now = audioCtx.currentTime;
    const isBoss = mode === "boss1" || mode === "boss2";
    const customTrackActive = customMusicGroup !== null && !customMusicAudio.paused;
    const customMusicOwnsThisState = customMusicSessionActive && (
      state === State.PLAY || state === State.DEAD || state === State.WON ||
      state === State.BOSS || state === State.END ||
      (state === State.SCENE && scene && scene.slides === OUTRO)
    );
    const target = (customTrackActive || customMusicOwnsThisState) ? 0.0 : !mode ? 0.0 : isPaused ? 0.08 : isAnyModalOpen() ? 0.18 : isBoss ? 0.65 : mode.startsWith("level") ? 0.50 : mode.startsWith("scene") ? 0.48 : 0.36;
    music.gain.gain.setTargetAtTime(target, now, 0.12);
    if (mode !== music.mode) {
      music.mode = mode;
      music.step = 0;
      music.nextT = now + 0.04;
    }
    if (!mode || customMusicOwnsThisState) return;
    if (music.nextT < now - 0.4) music.nextT = now + 0.04;
    while (music.nextT < now + 0.2) {
      let bpm = 90;
      if (mode === "boss1") bpm = 162 + bossIntensity() * 32;
      else if (mode === "boss2") bpm = 172 + bossIntensity() * 30;
      else if (mode === "level0") bpm = 126;
      else if (mode === "level1") bpm = 134;
      else if (mode === "level2") bpm = 140;
      else if (mode === "level3") bpm = 146;
      else if (mode === "scene_intro") bpm = 78;
      else if (mode === "scene_outro") bpm = 86;
      else if (mode === "title") bpm = 92;
      else if (mode === "end") bpm = 116;

      music.sixteenth = 60 / bpm / 4;
      musicStep(mode, music.step, music.nextT);
      music.nextT += music.sixteenth;
      music.step += 1;
    }
  }

  function startMusic() {
    if (music.timer) return;
    music.gain = audioCtx.createGain();
    music.gain.gain.value = 0.0;
    music.gain.connect(masterGain);
    music.sixteenth = 0.12;
    music.timer = setInterval(musicTick, 30);
  }

  // User-selectable MP3 soundtrack. Level and boss settings are stored separately.
  const CUSTOM_TRACKS = {
    "01. Vitality.mp3": { title: "01. Vitality", duration: 227.239 },
    "02. Apropos.mp3": { title: "02. Apropos", duration: 326.296 },
    "03. Epitomize.mp3": { title: "03. Epitomize", duration: 260.624 },
  };
  const CUSTOM_MUSIC_KEY = "devilish_custom_music_v1";
  const customMusicAudio = new Audio();
  customMusicAudio.preload = "auto";
  customMusicAudio.loop = false;
  let customMusicSettings = loadCustomMusicSettings();
  let customMusicGroup = null;
  let customMusicPreview = false;
  let customMusicLastGroup = null;
  let customMusicFadeLevel = 0;
  let customMusicFadeTimer = null;
  let customMusicFadeToken = 0;
  let customMusicTransitionToken = 0;
  let customMusicTransitionTarget = null;
  let customMusicSessionActive = false;
  customMusicAudio.volume = 0;

  function defaultCustomMusicSettings() {
    return {
      levels: { track: "01. Vitality.mp3", start: 0, end: 227.239 },
      boss: { track: "03. Epitomize.mp3", start: 0, end: 260.624 },
      volume: 0.75,
    };
  }

  function loadCustomMusicSettings() {
    const defaults = defaultCustomMusicSettings();
    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOM_MUSIC_KEY) || "null");
      if (!saved || typeof saved !== "object") return defaults;
      for (const group of ["levels", "boss"]) {
        const value = saved[group] || {};
        const track = CUSTOM_TRACKS[value.track] ? value.track : defaults[group].track;
        const duration = CUSTOM_TRACKS[track].duration;
        const start = clamp(Number(value.start) || 0, 0, duration - 1);
        const end = clamp(Number(value.end) || duration, start + 1, duration);
        defaults[group] = { track, start, end };
      }
      defaults.volume = clamp(Number(saved.volume ?? defaults.volume), 0, 1);
    } catch (_) {}
    return defaults;
  }

  function saveCustomMusicSettings() {
    try { localStorage.setItem(CUSTOM_MUSIC_KEY, JSON.stringify(customMusicSettings)); } catch (_) {}
  }

  function customMusicConfig(group) {
    return customMusicSettings[group === "boss" ? "boss" : "levels"];
  }

  // Smooth sequential fades: fade the current song to silence, then start the
  // next song at zero and raise it to the user's selected music volume.
  const CUSTOM_MUSIC_FADE_OUT_SECONDS = 1.25;
  const CUSTOM_MUSIC_FADE_IN_SECONDS = 1.8;
  const CUSTOM_MUSIC_END_FADE_SECONDS = 2.2;

  function applyCustomMusicVolume() {
    const muteFactor = isMuted ? 0 : 1;
    customMusicAudio.volume = clamp(
      customMusicSettings.volume * customMusicFadeLevel * muteFactor,
      0,
      1
    );
  }

  function cancelCustomMusicFade() {
    customMusicFadeToken += 1;
    if (customMusicFadeTimer !== null) {
      clearInterval(customMusicFadeTimer);
      customMusicFadeTimer = null;
    }
  }

  function fadeCustomMusicTo(targetLevel, seconds, onComplete) {
    cancelCustomMusicFade();
    const token = customMusicFadeToken;
    const from = customMusicFadeLevel;
    const to = clamp(targetLevel, 0, 1);
    const durationMs = Math.max(0, seconds * 1000);

    if (durationMs === 0 || Math.abs(from - to) < 0.001) {
      customMusicFadeLevel = to;
      applyCustomMusicVolume();
      if (onComplete) onComplete();
      return;
    }

    const startedAt = performance.now();
    customMusicFadeTimer = setInterval(() => {
      if (token !== customMusicFadeToken) return;
      const progress = clamp((performance.now() - startedAt) / durationMs, 0, 1);
      // Smoothstep easing makes both the start and finish of the fade gentle.
      const eased = progress * progress * (3 - 2 * progress);
      customMusicFadeLevel = from + (to - from) * eased;
      applyCustomMusicVolume();

      if (progress >= 1) {
        clearInterval(customMusicFadeTimer);
        customMusicFadeTimer = null;
        customMusicFadeLevel = to;
        applyCustomMusicVolume();
        if (onComplete) onComplete();
      }
    }, 24);
  }

  function stopCustomMusic() {
    customMusicTransitionToken += 1;
    customMusicTransitionTarget = null;
    cancelCustomMusicFade();
    customMusicAudio.pause();
    try { customMusicAudio.currentTime = 0; } catch (_) {}
    customMusicGroup = null;
    customMusicPreview = false;
    customMusicFadeLevel = 0;
    applyCustomMusicVolume();
  }

  function startCustomMusicAtConfiguredPoint(group, preview, restart, requestToken) {
    if (requestToken !== customMusicTransitionToken) return;
    const config = customMusicConfig(group);
    if (!config || !CUSTOM_TRACKS[config.track]) return;

    const src = "audio/" + encodeURIComponent(config.track);
    const previousSrc = customMusicAudio.getAttribute("src");
    const sourceChanged = previousSrc !== src;
    if (sourceChanged) {
      customMusicAudio.src = src;
      customMusicAudio.load();
    }

    const shouldSeek = restart || sourceChanged || customMusicGroup !== group || customMusicPreview !== preview;
    customMusicGroup = group;
    customMusicPreview = preview;
    customMusicFadeLevel = 0;
    applyCustomMusicVolume();

    let playbackStarted = false;
    const beginPlayback = () => {
      if (playbackStarted || requestToken !== customMusicTransitionToken) return;
      playbackStarted = true;
      if (shouldSeek) {
        try { customMusicAudio.currentTime = config.start; } catch (_) {}
      }

      customMusicAudio.ontimeupdate = () => {
        const activeConfig = customMusicConfig(customMusicGroup);
        if (activeConfig && customMusicAudio.currentTime >= activeConfig.end - 0.04) {
          try { customMusicAudio.currentTime = activeConfig.start; } catch (_) {}
        }
      };

      customMusicAudio.play().then(() => {
        if (requestToken !== customMusicTransitionToken) return;
        fadeCustomMusicTo(1, CUSTOM_MUSIC_FADE_IN_SECONDS, () => {
          if (requestToken === customMusicTransitionToken) {
            customMusicTransitionTarget = `${group}:${preview ? "preview" : "game"}`;
          }
        });
      }).catch(() => {
        if (musicStatus) {
          musicStatus.textContent = "Tap Preview or start the game to allow browser audio playback.";
        }
      });
    };

    if (customMusicAudio.readyState >= 1) {
      beginPlayback();
    } else {
      customMusicAudio.addEventListener("loadedmetadata", beginPlayback, { once: true });
      // If metadata was already cached while the event listener was attached,
      // the readyState check on the next task still lets playback begin.
      setTimeout(() => {
        if (requestToken === customMusicTransitionToken && customMusicAudio.readyState >= 1) {
          beginPlayback();
        }
      }, 0);
    }
  }

  function transitionCustomMusic(group, restart = false, preview = false) {
    const config = customMusicConfig(group);
    if (!config) return;
    const targetKey = `${group}:${preview ? "preview" : "game"}`;
    const wantedSrc = "audio/" + encodeURIComponent(config.track);
    const sourceChanged = customMusicAudio.getAttribute("src") !== wantedSrc;

    // The target stays reserved through fade-out, source loading, and fade-in.
    // This prevents the 30 ms game music tick from restarting a transition.
    if (customMusicTransitionTarget === targetKey) return;

    if (
      !sourceChanged && customMusicGroup === group &&
      customMusicPreview === preview && !customMusicAudio.paused &&
      !restart && customMusicFadeLevel >= 0.999
    ) {
      customMusicTransitionTarget = targetKey;
      return;
    }

    const requestToken = ++customMusicTransitionToken;
    customMusicTransitionTarget = targetKey;

    const startNextTrack = () => {
      if (requestToken !== customMusicTransitionToken) return;
      customMusicAudio.pause();
      startCustomMusicAtConfiguredPoint(group, preview, restart, requestToken);
    };

    const shouldFadeOldTrack = !customMusicAudio.paused && customMusicGroup !== null;
    if (shouldFadeOldTrack) {
      fadeCustomMusicTo(0, CUSTOM_MUSIC_FADE_OUT_SECONDS, startNextTrack);
    } else {
      // A paused track resumes from its current position, but always fades up.
      startNextTrack();
    }
  }

  function fadeOutAndStopCustomMusic(seconds = CUSTOM_MUSIC_END_FADE_SECONDS) {
    if (customMusicTransitionTarget === "stop") return;
    const requestToken = ++customMusicTransitionToken;
    customMusicTransitionTarget = "stop";

    if (customMusicAudio.paused && customMusicFadeLevel <= 0.001) {
      customMusicGroup = null;
      customMusicPreview = false;
      customMusicFadeLevel = 0;
      applyCustomMusicVolume();
      return;
    }

    fadeCustomMusicTo(0, seconds, () => {
      if (requestToken !== customMusicTransitionToken) return;
      customMusicAudio.pause();
      try { customMusicAudio.currentTime = 0; } catch (_) {}
      customMusicGroup = null;
      customMusicPreview = false;
      customMusicFadeLevel = 0;
      applyCustomMusicVolume();
    });
  }

  function playCustomMusic(group, restart = false, preview = false) {
    transitionCustomMusic(group, restart, preview);
  }

  function syncCustomMusicToGame() {
    if (customMusicPreview) return;

    // The ending cinematic returns to the Level soundtrack before the final
    // screen; the final screen itself fades that soundtrack completely out.
    const isOutroScene = state === State.SCENE && scene && scene.slides === OUTRO;
    const desiredGroup = state === State.BOSS ? "boss" :
      (state === State.PLAY || state === State.DEAD || state === State.WON || isOutroScene)
        ? "levels" : null;

    if (isPaused || isLocked || lockShown) {
      cancelCustomMusicFade();
      customMusicTransitionToken += 1;
      customMusicTransitionTarget = null;
      if (!customMusicAudio.paused) customMusicAudio.pause();
      customMusicFadeLevel = 0;
      applyCustomMusicVolume();
      return;
    }

    if (!desiredGroup) {
      if (customMusicGroup !== null || !customMusicAudio.paused || customMusicFadeLevel > 0.001) {
        fadeOutAndStopCustomMusic();
      }
      return;
    }

    const config = customMusicConfig(desiredGroup);
    const wantedSrc = "audio/" + encodeURIComponent(config.track);
    if (
      desiredGroup !== customMusicGroup ||
      customMusicPreview ||
      customMusicAudio.getAttribute("src") !== wantedSrc ||
      customMusicAudio.paused
    ) {
      const restart = desiredGroup !== customMusicGroup ||
        customMusicAudio.getAttribute("src") !== wantedSrc;
      transitionCustomMusic(desiredGroup, restart, false);
    }
  }

  function formatMusicTime(seconds) {
    const value = Math.max(0, Math.floor(Number(seconds) || 0));
    return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
  }

  function currentMusicTab() {
    return musicBossTab.classList.contains("primary") ? "boss" : "levels";
  }

  function refreshMusicEditor() {
    const group = currentMusicTab();
    const config = customMusicConfig(group);
    const duration = CUSTOM_TRACKS[config.track].duration;
    musicTrackSelect.value = config.track;
    musicStartInput.max = String(Math.floor(duration));
    musicEndInput.max = String(Math.floor(duration));
    musicStartInput.value = String(Math.floor(config.start));
    musicEndInput.value = String(Math.max(Math.floor(config.start) + 1, Math.floor(config.end)));
    musicVolumeInput.value = String(Math.round(customMusicSettings.volume * 100));
    musicStartValue.textContent = formatMusicTime(musicStartInput.value);
    musicEndValue.textContent = formatMusicTime(musicEndInput.value);
    musicVolumeValue.textContent = `${musicVolumeInput.value}%`;
    musicStatus.textContent = "";
  }

  function openMusicSettings() {
    ensureAudio();
    musicModalOpen = true;
    customMusicPreview = false;
    refreshMusicEditor();
    musicOverlay.classList.add("active");
    syncMenuChrome();
  }

  function closeMusicSettings() {
    musicModalOpen = false;
    musicOverlay.classList.remove("active");
    customMusicPreview = false;
    syncCustomMusicToGame();
    syncMenuChrome();
  }

  function updateMusicEditorFromControls() {
    const group = currentMusicTab();
    const track = musicTrackSelect.value;
    const duration = CUSTOM_TRACKS[track].duration;
    let start = clamp(Number(musicStartInput.value), 0, duration - 1);
    let end = clamp(Number(musicEndInput.value), start + 1, duration);
    if (end <= start) end = Math.min(duration, start + 1);
    customMusicSettings[group] = { track, start, end };
    customMusicSettings.volume = clamp(Number(musicVolumeInput.value) / 100, 0, 1);
    musicStartValue.textContent = formatMusicTime(start);
    musicEndValue.textContent = formatMusicTime(end);
    musicVolumeValue.textContent = `${Math.round(customMusicSettings.volume * 100)}%`;
    saveCustomMusicSettings();
    applyCustomMusicVolume();
  }

  musicOpenBtn.addEventListener("click", openMusicSettings);
  musicCloseBtn.addEventListener("click", closeMusicSettings);
  musicLevelTab.addEventListener("click", () => {
    musicLevelTab.classList.add("primary");
    musicBossTab.classList.remove("primary");
    refreshMusicEditor();
  });
  musicBossTab.addEventListener("click", () => {
    musicBossTab.classList.add("primary");
    musicLevelTab.classList.remove("primary");
    refreshMusicEditor();
  });
  musicTrackSelect.addEventListener("change", () => {
    const group = currentMusicTab();
    const track = musicTrackSelect.value;
    const duration = CUSTOM_TRACKS[track].duration;
    customMusicSettings[group] = { track, start: 0, end: duration };
    refreshMusicEditor();
    saveCustomMusicSettings();
  });
  [musicStartInput, musicEndInput, musicVolumeInput].forEach((input) => {
    input.addEventListener("input", updateMusicEditorFromControls);
    input.addEventListener("change", updateMusicEditorFromControls);
  });
  musicPreviewBtn.addEventListener("click", () => {
    updateMusicEditorFromControls();
    ensureAudio();
    playCustomMusic(currentMusicTab(), true, true);
    musicStatus.textContent = "Previewing the selected section on repeat.";
  });
  musicStopBtn.addEventListener("click", () => {
    stopCustomMusic();
    musicStatus.textContent = "Music stopped.";
  });

  function playSfx(name) {
    if (isMuted || !audioCtx || !sfxBuffers[name]) return;
    const src = audioCtx.createBufferSource();
    src.buffer = sfxBuffers[name];
    src.connect(masterGain);
    src.start();
  }

  // --------------------------------------------------------------------------
  // Level building helpers
  // --------------------------------------------------------------------------
  function blankGrid() {
    const g = [];
    for (let y = 0; y < ROWS; y++) {
      g.push(new Array(COLS).fill("."));
    }
    return g;
  }

  function rectTile(g, ch, x, y, w = 1, h = 1) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (xx >= 0 && xx < COLS && yy >= 0 && yy < ROWS) {
          g[yy][xx] = ch;
        }
      }
    }
  }

  function hSaw(x0, x1, y, speed = 90, startT = 0.0) {
    const minX = Math.min(x0, x1) * TS + 16;
    const maxX = Math.max(x0, x1) * TS + 16;
    return {
      type: "saw",
      axis: "x",
      min: minX,
      max: maxX,
      x: lerp(minX, maxX, startT),
      y: y * TS + 16,
      speed,
      dir: 1,
      rot: 0.0,
    };
  }

  function vSaw(x, y0, y1, speed = 85, startT = 0.0) {
    const minY = Math.min(y0, y1) * TS + 16;
    const maxY = Math.max(y0, y1) * TS + 16;
    return {
      type: "saw",
      axis: "y",
      min: minY,
      max: maxY,
      x: x * TS + 16,
      y: lerp(minY, maxY, startT),
      speed,
      dir: 1,
      rot: 0.0,
    };
  }

  function mPlat(x0, y0, x1, y1, tilesW = 3, speed = 85) {
    return {
      type: "plat",
      x0: x0 * TS,
      y0: y0 * TS,
      x1: x1 * TS,
      y1: y1 * TS,
      x: x0 * TS,
      y: y0 * TS,
      dx: 0,
      dy: 0,
      w: tilesW * TS,
      h: 18,
      speed,
      t: 0.0,
      dir: 1,
    };
  }

  // --------------------------------------------------------------------------
  // 20 Progressive Levels (Level 1 = Tutorial -> Level 20 = Hardest)
  // --------------------------------------------------------------------------
  function makeLevel(i) {
    if (i === -1) return buildCustomLevel(customLevels[edIndex]);
    const builders = [
      lvl1, lvl2, lvl3, lvl4, lvl5,
      lvl6, lvl7, lvl8, lvl9, lvl10,
      lvl11, lvl12, lvl13, lvl14, lvl15,
      lvl16, lvl17, lvl18, lvl19, lvl20,
    ];
    return (builders[i] || lvl1)();
  }

  function lvl1() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 40, 2);
    rectTile(g, "^", 12, 19, 1, 1);
    rectTile(g, "#", 18, 19, 4, 1);
    rectTile(g, "^", 27, 19, 1, 1);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Entrance Hall",
      sub: "Room 1: you slip inside the Devil's castle",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Jump over each spike, hop onto the stone step, and enter the golden portal!"],
    };
  }

  function lvl2() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 11, 2);
    rectTile(g, "~", 11, 21, 3, 1);
    rectTile(g, "#", 14, 20, 9, 2);
    rectTile(g, "^", 18, 19, 1, 1);
    rectTile(g, "~", 23, 21, 5, 1);
    rectTile(g, "#", 24, 19, 3, 1);
    rectTile(g, "#", 28, 20, 12, 2);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Flooded Cellar",
      sub: "Room 2: lava has filled the cellar",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Leap across the glowing lava pits and land on the middle stone island!"],
    };
  }

  function lvl3() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 25, 1);
    rectTile(g, "#", 9, 18, 4, 1);
    rectTile(g, "#", 15, 16, 4, 1);
    rectTile(g, "#", 21, 17, 4, 1);
    rectTile(g, "#", 27, 18, 4, 1);
    rectTile(g, "#", 32, 20, 8, 2);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Lava Gallery",
      sub: "Room 3: your brother's scarf lies across the lake",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: [],
    };
  }

  function lvl4() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 14, 2);
    rectTile(g, "~", 14, 21, 14, 1);
    rectTile(g, "=", 11, 19);
    rectTile(g, "#", 16, 14, 7, 1);
    rectTile(g, "^", 20, 13, 1, 1);
    rectTile(g, "#", 25, 16, 4, 1);
    rectTile(g, "#", 28, 18, 12, 4);
    rectTile(g, "E", 36, 17);
    return {
      name: "The Watchtower",
      sub: "Room 4: climb up and look for him",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Touch the cyan spring pad to launch up to the high ledge!"],
    };
  }

  function lvl5() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 8, 2);
    rectTile(g, "~", 8, 21, 23, 1);
    rectTile(g, "#", 10, 19, 3, 1);
    rectTile(g, "f", 15, 18, 3, 1);
    rectTile(g, "#", 20, 17, 4, 1);
    rectTile(g, "f", 26, 18, 3, 1);
    rectTile(g, "#", 31, 19, 9, 3);
    rectTile(g, "E", 36, 18);
    return {
      name: "The Cracked Library",
      sub: "Room 5: the old floors are giving way",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Cracked amber stone shakes for 0.75s before breaking, then reforms!"],
    };
  }

  function lvl6() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 40, 2);
    rectTile(g, "#", 10, 17, 12, 1);
    rectTile(g, "^", 27, 19, 2, 1);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Sawmill",
      sub: "Room 6: the Devil's traps wake up",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [hSaw(11, 20.5, 16, 75, 0.5)],
      tips: [],
    };
  }

  function lvl7() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 40, 2);
    rectTile(g, "#", 9, 13, 10, 1);
    rectTile(g, "v", 11, 14, 6, 1);
    rectTile(g, "#", 22, 18, 4, 1);
    rectTile(g, "^", 29, 19, 2, 1);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Spiked Passage",
      sub: "Room 7: stay low and keep moving",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Run calmly right beneath the ceiling spikes — save your jump for after!"],
    };
  }

  function lvl8() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 25, 1);
    rectTile(g, "#", 19, 18, 4, 4);
    rectTile(g, "#", 32, 19, 8, 3);
    rectTile(g, "E", 36, 18);
    return {
      name: "The Boiler Room",
      sub: "Room 8: ride across the furnace",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(8, 19, 14, 19, 4, 75),
        mPlat(24, 18, 28, 18, 4, 80),
      ],
      tips: ["Ride the moving obsidian platforms across the magma!"],
    };
  }

  function lvl9() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 9, 2);
    rectTile(g, "~", 9, 21, 24, 1);
    rectTile(g, "#", 16, 13, 7, 1);
    rectTile(g, "^", 19, 12, 1, 1);
    rectTile(g, "f", 25, 15, 3, 1);
    rectTile(g, "#", 30, 17, 3, 1);
    rectTile(g, "#", 33, 19, 7, 3);
    rectTile(g, "E", 36, 18);
    return {
      name: "The Old Lift Shaft",
      sub: "Room 9: you hear your brother calling",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [mPlat(10, 19, 10, 13, 4, 75)],
      tips: [],
    };
  }

  function lvl10() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 12, 2);
    rectTile(g, "~", 12, 21, 14, 1);
    rectTile(g, "f", 14, 18, 3, 1);
    rectTile(g, "f", 19, 17, 3, 1);
    rectTile(g, "#", 26, 18, 14, 4);
    rectTile(g, "E", 36, 17);
    return {
      name: "The Throne Gate",
      sub: "Room 10: the Devil waits beyond this door",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        hSaw(5, 10.5, 19, 85, 0.2),
        hSaw(27, 33, 17, 90, 0.7),
      ],
      tips: [],
    };
  }

  function lvl11() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 8, 2);
    rectTile(g, "~", 8, 21, 24, 1);
    rectTile(g, "#", 10, 18, 4, 1);
    rectTile(g, "#", 17, 17, 5, 1);
    rectTile(g, "#", 25, 16, 5, 1);
    rectTile(g, "#", 32, 18, 8, 4);
    rectTile(g, "E", 36, 17);
    return {
      name: "The Escape Tunnel",
      sub: "Room 11: chase the Devil as he flees",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        vSaw(15.5, 13, 19, 85, 0.0),
        vSaw(23.5, 12, 18, 90, 0.5),
      ],
      tips: [],
    };
  }

  function lvl12() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 26, 1);
    rectTile(g, "#", 9, 18, 4, 1);
    rectTile(g, "#", 15, 15, 5, 1);
    rectTile(g, "^", 17, 14, 1, 1);
    rectTile(g, "#", 22, 17, 4, 1);
    rectTile(g, "=", 24, 16);
    rectTile(g, "#", 27, 11, 5, 1);
    rectTile(g, "#", 33, 13, 7, 9);
    rectTile(g, "E", 36, 12);
    return {
      name: "The Burning Stairs",
      sub: "Room 12: follow his trail upward",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: [],
    };
  }

  function lvl13() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 6, 2);
    rectTile(g, "~", 6, 21, 28, 1);
    rectTile(g, "f", 8, 19, 3, 1);
    rectTile(g, "f", 13, 17, 3, 1);
    rectTile(g, "#", 18, 16, 5, 1);
    rectTile(g, "f", 25, 15, 3, 1);
    rectTile(g, "f", 30, 17, 3, 1);
    rectTile(g, "#", 34, 19, 6, 3);
    rectTile(g, "E", 37, 18);
    return {
      name: "The Broken Bridge",
      sub: "Room 13: he smashed the bridge behind him",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [hSaw(18.5, 22, 15, 85, 0.5)],
      tips: [],
    };
  }

  function lvl14() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 8, 2);
    rectTile(g, "~", 8, 21, 26, 1);
    rectTile(g, "=", 6, 19);
    rectTile(g, "#", 10, 13, 5, 1);
    rectTile(g, "#", 28, 13, 5, 1);
    rectTile(g, "#", 34, 15, 6, 7);
    rectTile(g, "E", 37, 14);
    return {
      name: "The Bell Tower",
      sub: "Room 14: leap high to catch up",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(17, 13, 22, 13, 3, 90),
        vSaw(26.5, 8, 15, 90, 0.3),
      ],
      tips: [],
    };
  }

  function lvl15() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 11, 2);
    rectTile(g, "#", 6, 14, 4, 1);
    rectTile(g, "v", 6, 15, 4, 1);
    rectTile(g, "~", 11, 21, 4, 1);
    rectTile(g, "#", 15, 20, 10, 2);
    rectTile(g, "~", 25, 21, 4, 1);
    rectTile(g, "#", 29, 20, 11, 2);
    rectTile(g, "#", 31, 14, 3, 1);
    rectTile(g, "v", 31, 15, 3, 1);
    rectTile(g, "E", 37, 19);
    return {
      name: "The Iron Hall",
      sub: "Room 15: his deadliest corridor yet",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [hSaw(16, 23.5, 19, 95, 0.4)],
      tips: [],
    };
  }

  function lvl16() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 27, 1);
    rectTile(g, "#", 9, 18, 4, 1);
    rectTile(g, "f", 16, 17, 3, 1);
    rectTile(g, "#", 22, 16, 5, 1);
    rectTile(g, "^", 24, 15, 1, 1);
    rectTile(g, "f", 30, 17, 3, 1);
    rectTile(g, "#", 34, 18, 6, 4);
    rectTile(g, "E", 37, 17);
    return {
      name: "The Clock Room",
      sub: "Room 16: time your every step",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        vSaw(14.5, 11, 19, 95, 0.0),
        vSaw(20.5, 10, 18, 100, 0.6),
        vSaw(28.5, 11, 18, 100, 0.2),
      ],
      tips: [],
    };
  }

  function lvl17() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 11, 2);
    rectTile(g, "~", 11, 21, 28, 1);
    rectTile(g, "#", 12, 18, 4, 1);
    rectTile(g, "=", 14, 17);
    rectTile(g, "#", 6, 12, 5, 1);
    rectTile(g, "^", 8, 11, 1, 1);
    rectTile(g, "#", 22, 11, 5, 1);
    rectTile(g, "=", 25, 10);
    rectTile(g, "#", 28, 7, 11, 1);
    rectTile(g, "E", 36, 6);
    return {
      name: "The Black Spire",
      sub: "Room 17: climb to the top of the castle",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(12, 11, 18, 11, 3, 95),
        hSaw(28.6, 34, 6, 105, 0.0),
      ],
      tips: [],
    };
  }

  function lvl18() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 27, 1);
    rectTile(g, "#", 13, 13, 5, 1);
    rectTile(g, "f", 20, 14, 3, 1);
    rectTile(g, "#", 30, 11, 4, 1);
    rectTile(g, "#", 35, 13, 5, 9);
    rectTile(g, "E", 37, 12);
    return {
      name: "The Deep Furnace",
      sub: "Room 18: down into the heart of fire",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(8, 19, 8, 13, 3, 95),
        hSaw(13.5, 17.5, 12, 95, 0.3),
        mPlat(25, 16, 25, 10, 3, 100),
      ],
      tips: [],
    };
  }

  function lvl19() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 6, 2);
    rectTile(g, "~", 6, 21, 28, 1);
    rectTile(g, "f", 7, 19, 3, 1);
    rectTile(g, "f", 12, 18, 3, 1);
    rectTile(g, "#", 17, 18, 3, 4);
    rectTile(g, "=", 18, 17);
    rectTile(g, "#", 27, 11, 6, 1);
    rectTile(g, "#", 34, 14, 6, 8);
    rectTile(g, "E", 37, 13);
    return {
      name: "The Ash Prison",
      sub: "Room 19: empty cells... he is near",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        vSaw(21.5, 8, 16, 105, 0.2),
        mPlat(23, 15, 23, 10, 3, 95),
        hSaw(27.6, 32.4, 10, 110, 0.6),
      ],
      tips: [],
    };
  }

  function lvl20() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 6, 2);
    rectTile(g, "~", 6, 21, 28, 1);
    rectTile(g, "f", 7, 18, 2, 1);
    rectTile(g, "#", 11, 16, 4, 1);
    rectTile(g, "=", 13, 15);
    rectTile(g, "#", 24, 12, 5, 1);
    rectTile(g, "f", 30, 13, 2, 1);
    rectTile(g, "#", 34, 11, 6, 11);
    rectTile(g, "E", 37, 10);
    return {
      name: "The Devil's Door",
      sub: "Room 20: one last room before the final fight",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(16, 11, 21, 11, 3, 110),
        vSaw(19.5, 6, 15, 115, 0.4),
        hSaw(24.6, 28.4, 11, 120, 0.0),
        vSaw(32.8, 7, 14, 110, 0.2),
      ],
      tips: ["Final trial! Cross the moving lift, blades, and amber stone to the portal!"],
    };
  }

  // --------------------------------------------------------------------------
  // UI & Overlay Helpers
  // --------------------------------------------------------------------------
  function isAnyModalOpen() {
    return lockShown || isPaused || playPassOpen || orderModalOpen || settingsModalOpen || musicModalOpen || controlsModalOpen || timerModalOpen || shiftModalOpen || tuningOverlay !== null;
  }

  function isDefaultOrder() {
    if (levelOrder.length !== LEVEL_COUNT) return false;
    for (let i = 0; i < LEVEL_COUNT; i++) {
      if (levelOrder[i] !== i) return false;
    }
    return true;
  }

  function formatOrderShort(arr) {
    if (arr.length === LEVEL_COUNT && arr.every((v, i) => v === i)) return "1 - 20";
    const s = arr.map((i) => i + 1).join(" → ");
    return s.length > 28 ? `${arr.length} levels (${arr[0] + 1}→...→${arr[arr.length - 1] + 1})` : s;
  }

  function syncMenuChrome() {
    const showMenu = state === State.TITLE && !isAnyModalOpen();
    mainMenu.classList.toggle("active", showMenu);

    const inGame = state === State.PLAY || state === State.DEAD || state === State.WON || state === State.BOSS;
    pauseBtn.classList.toggle("visible", inGame && !isLocked);

    menuOrderSummary.textContent = formatOrderShort(levelOrder);
    menuCloakSummary.textContent = CLOAK_THEMES[cloakIdx].name;
    menuClearsSummary.textContent = String(totalClears);
    menuTimeSummary.textContent = fmtTime(Math.ceil(Math.max(0.0, TIME_LIMIT - limitTime)));

    settingsOrderSub.textContent = formatOrderShort(levelOrder);
    settingsCloakSub.textContent = CLOAK_THEMES[cloakIdx].name;
    settingsSoundSub.textContent = isMuted ? "Muted" : "Enabled";
  }

  // --------------------------------------------------------------------------
  // Level loading & Custom Level Order
  // --------------------------------------------------------------------------
  function loadLevel(i, keepStats = false) {
    levelIdx = i;
    level = makeLevel(i);
    if (!keepStats) {
      bannerT = 2.4;
      levelTime = 0.0;
    }
    grid = level.grid;
    for (let y = 0; y < ROWS; y++) {
      grid[y][0] = "#";
      grid[y][COLS - 1] = "#";
    }
    for (let x = 0; x < COLS; x++) {
      grid[0][x] = "#";
    }
    startCell = level.start;
    blocksDirty = true;
    crumbles.clear();
    ents = [];
    springAnim.clear();
    standingPlat = null;

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] === "f") {
          crumbles.set(cellKey(x, y), { x, y, state: 0, t: 0.0 });
        }
      }
    }
    for (const e of level.entities) {
      ents.push({ ...e });
    }

    pos = { x: startCell.x * TS + TS / 2.0, y: (startCell.y + 1) * TS };
    vel = { x: 0, y: 0 };
  }

  function beginPlay() {
    state = State.PLAY;
    isPaused = false;
    fadeIn = 1.0;
    jumpBuf = 0.0;
    coyote = 0.0;
    onGround = false;
    standingPlat = null;
    squash = { x: 1, y: 1 };
    face = 1;
    syncMenuChrome();
  }

  function startRunFromOrder() {
    // A new run always begins the selected level soundtrack at its saved start point.
    stopCustomMusic();
    customMusicLastGroup = null;
    customMusicSessionActive = true;
    // fresh session timer every time a run starts from the main menu
    if (!isLocked) {
      limitTime = 0.0;
      saveSessionTime();
    }
    deaths = 0;
    totalTime = 0.0;
    orderPos = 0;
    rescued = false;
    boss = null;
    startScene(INTRO, () => {
      loadLevel(levelOrder[0]);
      beginPlay();
    });
  }

  function nextLevel() {
    if (levelIdx === -1) openEditor();
    else if (levelIdx === 9) startBoss(1);
    else if (levelIdx === LEVEL_COUNT - 1) startBoss(2);
    else advanceOrder();
  }

  function advanceOrder() {
    orderPos += 1;
    if (orderPos >= levelOrder.length) {
      state = State.END;
      stateT = 0.0;
      totalClears += 1;
      localStorage.setItem(STORAGE_CLEARS_KEY, String(totalClears));
      playSfx("win");
      syncMenuChrome();
    } else {
      loadLevel(levelOrder[orderPos]);
      beginPlay();
    }
  }

  // --------------------------------------------------------------------------
  // Play Flow: Play -> Passcode (0000) -> Level Order (saved) -> Start
  // --------------------------------------------------------------------------
  function openPlayPassGate() {
    if (isLocked) {
      showLock();
      return;
    }
    playPassOpen = true;
    keys.clear();
    playPassError.textContent = "";
    playPassInput.value = "";
    playPassOverlay.classList.add("active");
    syncMenuChrome();
    setTimeout(() => playPassInput.focus(), 0);
  }

  function closePlayPassGate() {
    playPassOpen = false;
    playPassOverlay.classList.remove("active");
    syncMenuChrome();
  }

  function submitPlayPasscode() {
    if (playPassInput.value.trim() === PLAY_PASSCODE) {
      closePlayPassGate();
      openOrderModal("play");
    } else {
      playPassError.textContent = "Incorrect passcode.";
      playPassInput.value = "";
      playPassInput.focus();
    }
  }

  playBtn.addEventListener("click", () => {
    ensureAudio();
    openPlayPassGate();
    playBtn.blur();
  });
  playPassCancel.addEventListener("click", closePlayPassGate);
  playPassSubmit.addEventListener("click", submitPlayPasscode);
  playPassInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") submitPlayPasscode();
    else if (e.key === "Escape") closePlayPassGate();
  });

  // --------------------------------------------------------------------------
  // Level Reorder Modal
  // --------------------------------------------------------------------------
  function formatOrderText(arr) {
    return arr.map((idx) => idx + 1).join(", ");
  }

  function parseOrderText(raw) {
    const partsList = raw
      .split(/[\s,;>→-]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (partsList.length === 0) {
      return { ok: false, error: "Pick at least one level (1 to 20)." };
    }
    const parsed = [];
    for (const token of partsList) {
      if (!/^\d+$/.test(token)) {
        return { ok: false, error: `"${token}" is not a valid level number (1-20).` };
      }
      const num = parseInt(token, 10);
      if (num < 1 || num > LEVEL_COUNT) {
        return { ok: false, error: `Level ${num} is out of range (1-${LEVEL_COUNT}).` };
      }
      parsed.push(num - 1);
    }
    return { ok: true, order: parsed };
  }

  function refreshOrderPreview() {
    const res = parseOrderText(orderInput.value);
    if (!res.ok) {
      orderPreview.textContent = "Queue: (none)";
      orderError.textContent = orderInput.value.trim() === "" ? "" : res.error;
      return;
    }
    orderError.textContent = "";
    orderPreview.textContent = `Queue (${res.order.length}): ${res.order.map((i) => i + 1).join(" → ")}`;
  }

  function openOrderModal(context = "play") {
    if (isLocked && context === "play") return;
    orderContext = context;
    orderModalOpen = true;
    keys.clear();
    orderInput.value = formatOrderText(levelOrder);
    orderPlayBtn.textContent = context === "settings" ? "Save Order" : "Start Playing";
    refreshOrderPreview();
    orderOverlay.classList.add("active");
    syncMenuChrome();
    setTimeout(() => orderInput.focus(), 0);
  }

  function closeOrderModal() {
    orderModalOpen = false;
    orderOverlay.classList.remove("active");
    syncMenuChrome();
    canvas.focus();
  }

  function buildOrderGrid() {
    orderGrid.innerHTML = "";
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const info = makeLevel(i);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lvl-pick-btn";
      btn.innerHTML = `<span class="num">${i + 1}.</span>${info.name}<span class="nm">${info.sub}</span>`;
      btn.addEventListener("click", () => {
        const cur = orderInput.value.trim();
        orderInput.value = cur ? `${cur}, ${i + 1}` : `${i + 1}`;
        refreshOrderPreview();
      });
      orderGrid.appendChild(btn);
    }
  }

  buildOrderGrid();
  orderInput.addEventListener("input", refreshOrderPreview);
  orderInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      orderPlayBtn.click();
    } else if (e.key === "Escape") {
      closeOrderModal();
    }
  });
  orderClearBtn.addEventListener("click", () => {
    orderInput.value = "";
    refreshOrderPreview();
    orderInput.focus();
  });
  orderResetBtn.addEventListener("click", () => {
    orderInput.value = Array.from({ length: LEVEL_COUNT }, (_, idx) => idx + 1).join(", ");
    refreshOrderPreview();
  });
  orderCloseBtn.addEventListener("click", closeOrderModal);
  orderPlayBtn.addEventListener("click", () => {
    const res = parseOrderText(orderInput.value);
    if (!res.ok) {
      orderError.textContent = res.error;
      return;
    }
    levelOrder = res.order;
    saveOrder(levelOrder);
    const shouldStart = orderContext === "play";
    closeOrderModal();
    if (shouldStart) {
      startRunFromOrder();
    }
  });

  // --------------------------------------------------------------------------
  // Settings & Controls Modals
  // --------------------------------------------------------------------------
  function openSettings() {
    settingsModalOpen = true;
    syncMenuChrome();
    settingsOverlay.classList.add("active");
  }

  function closeSettings() {
    settingsModalOpen = false;
    settingsOverlay.classList.remove("active");
    syncMenuChrome();
  }

  settingsOpenBtn.addEventListener("click", () => {
    ensureAudio();
    openSettings();
    settingsOpenBtn.blur();
  });
  settingsCloseBtn.addEventListener("click", closeSettings);
  settingsEditOrder.addEventListener("click", () => {
    closeSettings();
    openOrderModal("settings");
  });
  settingsCloakBtn.addEventListener("click", () => {
    cloakIdx = (cloakIdx + 1) % CLOAK_THEMES.length;
    localStorage.setItem(STORAGE_CLOAK_KEY, String(cloakIdx));
    syncMenuChrome();
  });
  settingsSoundBtn.addEventListener("click", () => {
    isMuted = !isMuted;
    localStorage.setItem(STORAGE_MUTE_KEY, isMuted ? "1" : "0");
    if (masterGain) masterGain.gain.value = isMuted ? 0.0 : 0.65;
    applyCustomMusicVolume();
    syncMenuChrome();
  });
  settingsResetStats.addEventListener("click", () => {
    totalClears = 0;
    localStorage.setItem(STORAGE_CLEARS_KEY, "0");
    syncMenuChrome();
  });

  function openControls() {
    controlsModalOpen = true;
    syncMenuChrome();
    controlsOverlay.classList.add("active");
  }

  function closeControls() {
    controlsModalOpen = false;
    controlsOverlay.classList.remove("active");
    syncMenuChrome();
  }

  controlsOpenBtn.addEventListener("click", () => {
    ensureAudio();
    openControls();
    controlsOpenBtn.blur();
  });
  controlsCloseBtn.addEventListener("click", closeControls);

  // --------------------------------------------------------------------------
  // Timer Changer (main menu)
  // --------------------------------------------------------------------------
  function refreshTimerModal() {
    timerValue.textContent = fmtTime(TIME_LIMIT);
  }
  function setTimeLimit(minutes) {
    if (isLocked) {
      timerMsg.textContent = "Game is locked. Unlock it first to change the timer.";
      return;
    }
    const mins = clamp(Math.round(minutes), 1, 240);
    TIME_LIMIT = mins * 60.0;
    localStorage.setItem(STORAGE_TLIMIT_KEY, String(TIME_LIMIT));
    // if the new limit is already used up, give a fresh session instead of instantly locking
    if (limitTime >= TIME_LIMIT) {
      limitTime = 0.0;
      saveSessionTime();
    }
    timerMsg.textContent = "";
    refreshTimerModal();
    syncMenuChrome();
  }
  function openTimerModal() {
    timerModalOpen = true;
    timerMsg.textContent = "";
    refreshTimerModal();
    timerOverlay.classList.add("active");
    syncMenuChrome();
  }
  function closeTimerModal() {
    timerModalOpen = false;
    timerOverlay.classList.remove("active");
    syncMenuChrome();
  }
  timerOpenBtn.addEventListener("click", () => {
    ensureAudio();
    openTimerModal();
    timerOpenBtn.blur();
  });
  document.getElementById("timer-done").addEventListener("click", closeTimerModal);
  document.getElementById("timer-minus").addEventListener("click", () => setTimeLimit(TIME_LIMIT / 60 - 1));
  document.getElementById("timer-plus").addEventListener("click", () => setTimeLimit(TIME_LIMIT / 60 + 1));
  document.querySelectorAll(".timer-preset").forEach((b) => {
    b.addEventListener("click", () => setTimeLimit(Number(b.dataset.min)));
  });

  // --------------------------------------------------------------------------
  // Level Shifter (press N while playing): jump back / forward in level order
  // --------------------------------------------------------------------------
  function refreshShiftModal() {
    const lv = levelOrder[shiftPos];
    shiftCurrent.textContent = `Level ${lv + 1}  (${shiftPos + 1} of ${levelOrder.length})`;
  }
  function openShiftModal() {
    if (isLocked || levelIdx === -1) return;
    shiftPos = clamp(orderPos, 0, levelOrder.length - 1);
    shiftModalOpen = true;
    keys.clear();
    refreshShiftModal();
    shiftOverlay.classList.add("active");
    syncMenuChrome();
  }
  function closeShiftModal() {
    shiftModalOpen = false;
    shiftOverlay.classList.remove("active");
    keys.clear();
    syncMenuChrome();
  }
  function shiftBy(d) {
    shiftPos = clamp(shiftPos + d, 0, levelOrder.length - 1);
    refreshShiftModal();
  }
  function shiftGo() {
    const target = shiftPos;
    closeShiftModal();
    if (target === orderPos && state === State.PLAY) return;
    orderPos = target;
    boss = null;
    loadLevel(levelOrder[orderPos]);
    beginPlay();
  }
  document.getElementById("shift-back").addEventListener("click", () => shiftBy(-1));
  document.getElementById("shift-fwd").addEventListener("click", () => shiftBy(1));
  document.getElementById("shift-go").addEventListener("click", shiftGo);
  document.getElementById("shift-close").addEventListener("click", closeShiftModal);

  menuCamBtn.addEventListener("click", () => {
    ensureAudio();
    toggleHandCam();
    menuCamBtn.blur();
  });

  // --------------------------------------------------------------------------
  // Camera Control & Player Control
  // --------------------------------------------------------------------------
  function bindSlider(id, key, fallback, apply) {
    const input = document.getElementById(`${id}-slider`);
    const output = document.getElementById(`${id}-value`);
    const set = (v) => {
      input.value = v; // the slider clamps to its own min / max
      output.textContent = `${input.value}%`;
      apply(Number(input.value));
      localStorage.setItem(key, input.value);
    };
    input.addEventListener("input", () => set(input.value));
    set(Number(localStorage.getItem(key)) || fallback);
    return () => set(fallback);
  }

  const resetZone = bindSlider("zone", "devilish_zone", 11, (v) => {
    gDeadzone = v / 200; // the slider is the full centre width, this is half of it
    document.getElementById("zone-center").style.width = `${v}%`;
  });
  const resetSpeed = bindSlider("speed", "devilish_speed", 100, (v) => {
    speedMul = v / 100;
  });
  const resetJump = bindSlider("jump", "devilish_jump", 100, (v) => {
    jumpMul = Math.sqrt(v / 100); // height grows with velocity squared
  });

  const camctlOverlay = document.getElementById("camctl-overlay");
  const playerOverlay = document.getElementById("player-overlay");

  function openTuning(overlay) {
    ensureAudio();
    tuningOverlay = overlay;
    overlay.classList.add("active");
    // keep the live camera preview visible while adjusting the centre
    document.getElementById("cam-panel").classList.toggle("on-top", overlay === camctlOverlay);
    syncMenuChrome();
  }

  function closeTuning() {
    if (!tuningOverlay) return;
    tuningOverlay.classList.remove("active");
    tuningOverlay = null;
    document.getElementById("cam-panel").classList.remove("on-top");
    syncMenuChrome();
  }

  document.getElementById("camctl-open-btn").addEventListener("click", (e) => {
    e.currentTarget.blur();
    openTuning(camctlOverlay);
  });
  document.getElementById("player-open-btn").addEventListener("click", (e) => {
    e.currentTarget.blur();
    openTuning(playerOverlay);
  });
  document.getElementById("camctl-close-btn").addEventListener("click", closeTuning);
  document.getElementById("player-close-btn").addEventListener("click", closeTuning);
  document.getElementById("camctl-reset-btn").addEventListener("click", resetZone);
  document.getElementById("player-reset-btn").addEventListener("click", () => {
    resetSpeed();
    resetJump();
  });

  // --------------------------------------------------------------------------
  // Emergency Pause (Pauses gameplay AND session timer)
  // --------------------------------------------------------------------------
  function togglePause() {
    if (isLocked || (state !== State.PLAY && state !== State.DEAD && state !== State.WON && state !== State.BOSS)) return;
    isPaused = !isPaused;
    saveSessionTime();
    keys.clear();
    pauseOverlay.classList.toggle("active", isPaused);
    if (isPaused) {
      cancelCustomMusicFade();
      customMusicTransitionToken += 1;
      customMusicTransitionTarget = null;
      customMusicAudio.pause();
      customMusicFadeLevel = 0;
      applyCustomMusicVolume();
    } else {
      syncCustomMusicToGame();
    }
    syncMenuChrome();
  }

  pauseBtn.addEventListener("click", () => {
    togglePause();
    pauseBtn.blur();
  });
  pauseResumeBtn.addEventListener("click", togglePause);
  pauseRestartBtn.addEventListener("click", () => {
    isPaused = false;
    pauseOverlay.classList.remove("active");
    if (state === State.BOSS) {
      startBoss(boss.num);
    } else {
      loadLevel(levelIdx, true);
      beginPlay();
    }
  });
  pauseMenuBtn.addEventListener("click", () => {
    isPaused = false;
    pauseOverlay.classList.remove("active");
    state = State.TITLE;
    syncMenuChrome();
  });

  // --------------------------------------------------------------------------
  // Session Limit Lock & Passcode Unlock
  // --------------------------------------------------------------------------
  function lockGame() {
    isLocked = true;
    isPaused = false;
    limitTime = TIME_LIMIT;
    keys.clear();
    pauseOverlay.classList.remove("active");
    if (playPassOpen) closePlayPassGate();
    if (orderModalOpen) closeOrderModal();
    if (settingsModalOpen) closeSettings();
    if (controlsModalOpen) closeControls();
    if (timerModalOpen) closeTimerModal();
    if (shiftModalOpen) closeShiftModal();
    closeTuning();
    localStorage.setItem(STORAGE_TIME_KEY, String(limitTime));
    localStorage.setItem(STORAGE_LOCK_KEY, "1");
    showLock();
  }

  // The lock screen can be left for the main menu; playing stays locked
  function showLock() {
    lockShown = true;
    keys.clear();
    lockError.textContent = "";
    passcodeInput.value = "";
    lockOverlay.classList.add("active");
    syncMenuChrome();
    setTimeout(() => passcodeInput.focus(), 0);
  }

  document.getElementById("lock-menu-btn").addEventListener("click", () => {
    lockShown = false;
    lockOverlay.classList.remove("active");
    if (state !== State.EDITOR) {
      state = State.TITLE;
      boss = null;
      scene = null;
    }
    syncMenuChrome();
  });

  function tryUnlock() {
    if (passcodeInput.value.trim() === LOCK_PASSCODE) {
      isLocked = false;
      lockShown = false;
      limitTime = 0.0;
      localStorage.setItem(STORAGE_TIME_KEY, "0");
      localStorage.setItem(STORAGE_LOCK_KEY, "0");
      lockError.textContent = "";
      passcodeInput.value = "";
      lockOverlay.classList.remove("active");
      syncMenuChrome();
      canvas.focus();
    } else {
      lockError.textContent = "Incorrect passcode.";
      passcodeInput.value = "";
      passcodeInput.focus();
    }
  }

  unlockBtn.addEventListener("click", tryUnlock);
  passcodeInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      tryUnlock();
    }
  });

  // --------------------------------------------------------------------------
  // Hand Cam (Low-Latency Browser MediaPipe Hands + Resilient Motion Fallback)
  // --------------------------------------------------------------------------
  const FINGER_JOINTS = [[8, 6, 5], [12, 10, 9], [16, 14, 13], [20, 18, 17]];
  const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
  ];

  function lmDist(a, b, aspect = 1.0) {
    return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
  }

  function isOpenPalm(lms) {
    const aspect = camSendCanvas.height > 0 ? camSendCanvas.width / camSendCanvas.height : 1.0;
    const wrist = lms[0];
    if (lmDist(wrist, lms[9], aspect) < 0.04) return false;
    let extended = 0;
    for (const [tipIdx, pipIdx, mcpIdx] of FINGER_JOINTS) {
      const dTip = lmDist(wrist, lms[tipIdx], aspect);
      const dPip = lmDist(wrist, lms[pipIdx], aspect);
      const dMcp = lmDist(wrist, lms[mcpIdx], aspect);
      if (dTip > dPip * 0.98 && dTip > dMcp * 1.03) {
        extended += 1;
      }
    }
    return extended >= 3;
  }

  function drawCamPreview(lms) {
    const pw = camPreview.width;
    const ph = camPreview.height;
    camCtx.save();
    camCtx.translate(pw, 0);
    camCtx.scale(-1, 1);
    camCtx.drawImage(camVideo, 0, 0, pw, ph);
    camCtx.restore();

    const dzL = clamp((gCenter - gDeadzone) * pw, 0, pw);
    const dzR = clamp((gCenter + gDeadzone) * pw, 0, pw);
    camCtx.strokeStyle = "rgba(180, 180, 220, 0.45)";
    camCtx.lineWidth = 1;
    camCtx.strokeRect(dzL, 0, dzR - dzL, ph);
    camCtx.beginPath();
    camCtx.moveTo(clamp(gCenter * pw, 0, pw), 0);
    camCtx.lineTo(clamp(gCenter * pw, 0, pw), ph);
    camCtx.stroke();

    if (lms) {
      const pts = lms.map((lm) => [(1.0 - lm.x) * pw, lm.y * ph]);
      camCtx.strokeStyle = "rgba(180, 120, 255, 0.85)";
      camCtx.lineWidth = 1.5;
      for (const [a, b] of HAND_CONNECTIONS) {
        camCtx.beginPath();
        camCtx.moveTo(pts[a][0], pts[a][1]);
        camCtx.lineTo(pts[b][0], pts[b][1]);
        camCtx.stroke();
      }
      camCtx.fillStyle = "#00ffb4";
      camCtx.beginPath();
      camCtx.arc(pts[9][0], pts[9][1], 3.5, 0, Math.PI * 2);
      camCtx.fill();
    } else if (gFallbackMode && gHand) {
      camCtx.fillStyle = gPalm ? "#50ff78" : "#00ffb4";
      camCtx.beginPath();
      camCtx.arc(gX * pw, gFallbackY * ph, 6, 0, Math.PI * 2);
      camCtx.fill();
    }

    let label = "NO HAND";
    let col = "#ff5a5a";
    if (gHand) {
      if (gPalm) {
        label = "PALM - JUMP";
        col = "#50ff78";
      } else if (gX < gCenter - gDeadzone) {
        label = "LEFT";
        col = "#ffc850";
      } else if (gX > gCenter + gDeadzone) {
        label = "RIGHT";
        col = "#ffc850";
      } else {
        label = "CENTER";
        col = "#dce0ff";
      }
    }
    camCtx.font = "bold 11px system-ui, sans-serif";
    camCtx.fillStyle = "rgba(0,0,0,0.65)";
    camCtx.fillText(label, 7, 16);
    camCtx.fillStyle = col;
    camCtx.fillText(label, 6, 15);

    camCtx.font = "10px system-ui, sans-serif";
    camCtx.fillStyle = "rgba(255,255,255,0.75)";
    camCtx.fillText("Click or C: recenter", 6, ph - 6);
  }

  function processLandmarks(lms) {
    if (lms) {
      const lostFor = gAge;
      gLastLms = lms;
      gAge = 0.0;
      const rawX = 1.0 - (lms[9].x + lms[0].x) * 0.5;
      // Hand came back after a gap: snap to it instead of sliding in from the stale position.
      if (lostFor > 0.25) {
        gSmoothedX = null;
        gVx = 0.0;
      }
      const prevX = gSmoothedX;
      gSmoothedX = gSmoothedX === null ? rawX : GESTURE_ALPHA * rawX + (1.0 - GESTURE_ALPHA) * gSmoothedX;
      gX = clamp(gSmoothedX, 0.0, 1.0);
      const nowMs = performance.now();
      if (prevX !== null && gLastResultAt > 0) {
        const dtS = clamp((nowMs - gLastResultAt) / 1000.0, 0.012, 0.1);
        gVx = 0.6 * gVx + 0.4 * ((gSmoothedX - prevX) / dtS);
      }
      gLastResultAt = nowMs;
      gHand = true;
      // Open palm switches on instantly; it only switches off after a couple of closed frames.
      if (isOpenPalm(lms)) {
        gPalmMiss = 0;
        gPalm = true;
      } else {
        gPalmMiss += 1;
        if (gPalmMiss >= PALM_RELEASE_FRAMES) gPalm = false;
      }
      if (gPalm && !gPrevPalm && gJumpCooldown <= 0.0 && !isPaused && !isAnyModalOpen() && gEnabled && gCamActive) {
        if (state === State.PLAY || state === State.DEAD || state === State.BOSS) {
          pressJump(0.18);
          gJumpCooldown = 0.10;
        }
      }
      gPrevPalm = gPalm;
    } else {
      gLastLms = null;
      if (gAge > GESTURE_HOLD_GRACE) {
        gHand = false;
        gPalm = false;
        gPrevPalm = false;
      }
    }
  }

  function fallbackDetectHand() {
    const w = camProcCanvas.width;
    const h = camProcCanvas.height;
    camProcCtx.drawImage(camVideo, 0, 0, w, h);
    const img = camProcCtx.getImageData(0, 0, w, h).data;
    const step = 4;
    const cols = Math.floor(w / step);
    const rows = Math.floor(h / step);
    const gray = new Float32Array(cols * rows);

    let sumX = 0;
    let sumY = 0;
    let count = 0;
    let idx = 0;

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const p = (gy * step * w + gx * step) * 4;
        const lum = img[p] * 0.299 + img[p + 1] * 0.587 + img[p + 2] * 0.114;
        gray[idx] = lum;
        if (gPrevGrayFrame && gPrevGrayFrame.length === gray.length && Math.abs(lum - gPrevGrayFrame[idx]) > 20) {
          sumX += 1.0 - gx / cols;
          sumY += gy / rows;
          count += 1;
        }
        idx += 1;
      }
    }
    gPrevGrayFrame = gray;

    if (count >= 12) {
      const mx = sumX / count;
      const my = sumY / count;
      gSmoothedX = gSmoothedX === null ? mx : GESTURE_ALPHA * mx + (1.0 - GESTURE_ALPHA) * gSmoothedX;
      gX = clamp(gSmoothedX, 0.0, 1.0);
      gVx = 0.0;
      gFallbackY = lerp(gFallbackY, my, 0.45);
      gHand = true;
      gAge = 0.0;
      gPalm = gFallbackY < 0.38;
      if (gPalm && !gPrevPalm && gJumpCooldown <= 0.0 && !isPaused && !isAnyModalOpen() && gEnabled && gCamActive) {
        if (state === State.PLAY || state === State.DEAD || state === State.BOSS) {
          pressJump(0.18);
          gJumpCooldown = 0.10;
        }
      }
      gPrevPalm = gPalm;
    } else if (gAge > GESTURE_HOLD_GRACE) {
      gPalm = false;
      gPrevPalm = false;
    }
  }

  async function initLandmarker(forceCpu = false) {
    if (!visionModule) {
      visionModule = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs");
    }
    if (!visionFileset) {
      visionFileset = await visionModule.FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
      );
    }
    if (handLandmarker) {
      try {
        handLandmarker.close();
      } catch (_) {}
      handLandmarker = null;
    }
    const modelUrl =
      "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
    const baseOpts = {
      runningMode: "VIDEO",
      numHands: 1,
      minHandDetectionConfidence: 0.30,
      minHandPresenceConfidence: 0.30,
      minTrackingConfidence: 0.30,
    };

    if (!forceCpu && !gForceCpu) {
      try {
        handLandmarker = await visionModule.HandLandmarker.createFromOptions(visionFileset, {
          ...baseOpts,
          baseOptions: { modelAssetPath: modelUrl, delegate: "GPU" },
        });
        return;
      } catch (_) {
        gForceCpu = true;
      }
    }

    handLandmarker = await visionModule.HandLandmarker.createFromOptions(visionFileset, {
      ...baseOpts,
      baseOptions: { modelAssetPath: modelUrl, delegate: "CPU" },
    });
  }

  // Hand AI runs in a background thread so detection never stalls the game
  const VISION_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
  const MODEL_URL =
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
  const HAND_WORKER_SRC = `
    let vision = null;
    let fileset = null;
    let landmarker = null;
    let usingGpu = false;
    let initArgs = null;

    async function buildLandmarker(delegate) {
      return await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: initArgs.model, delegate },
        runningMode: "VIDEO",
        numHands: 1,
        minHandDetectionConfidence: 0.30,
        minHandPresenceConfidence: 0.30,
        minTrackingConfidence: 0.30,
      });
    }

    onmessage = async (e) => {
      const m = e.data;
      if (m.type === "init") {
        initArgs = m;
        try {
          vision = await import(m.base + "/vision_bundle.mjs");
          fileset = await vision.FilesetResolver.forVisionTasks(m.base + "/wasm");
          try {
            landmarker = await buildLandmarker("GPU");
            usingGpu = true;
          } catch (_) {
            landmarker = await buildLandmarker("CPU");
            usingGpu = false;
          }
          postMessage({ type: "ready" });
        } catch (err) {
          postMessage({ type: "fail", error: String(err) });
        }
        return;
      }
      let hand = null;
      let ok = true;
      try {
        hand = landmarker.detectForVideo(m.frame, m.ts).landmarks[0] || null;
      } catch (_) {
        if (usingGpu) {
          try {
            landmarker.close();
          } catch (_) {}
          try {
            landmarker = await buildLandmarker("CPU");
            usingGpu = false;
            hand = landmarker.detectForVideo(m.frame, m.ts).landmarks[0] || null;
          } catch (_) {
            ok = false;
          }
        } else {
          ok = false;
        }
      }
      m.frame.close();
      postMessage({ type: "result", hand, ok });
    };
  `;
  let handWorker = null;
  let workerBusy = false;
  let workerErrors = 0;

  function dropHandWorker() {
    if (handWorker) handWorker.terminate();
    handWorker = null;
    workerBusy = false;
  }

  function useMotionMode() {
    dropHandWorker();
    gFallbackMode = true;
    gLastLms = null;
    camBtn.textContent = "Hand Cam: Motion (G)";
  }

  function startHandWorker() {
    if (handWorker) return Promise.resolve(true);
    return new Promise((resolve) => {
      let worker;
      try {
        const url = URL.createObjectURL(new Blob([HAND_WORKER_SRC], { type: "text/javascript" }));
        worker = new Worker(url);
      } catch (_) {
        resolve(false);
        return;
      }
      const fail = () => {
        clearTimeout(timer);
        worker.terminate();
        resolve(false);
      };
      const timer = setTimeout(fail, 30000);
      worker.onerror = fail;
      worker.onmessage = (e) => {
        if (e.data.type !== "ready") {
          fail();
          return;
        }
        clearTimeout(timer);
        handWorker = worker;
        workerBusy = false;
        workerErrors = 0;
        worker.onerror = useMotionMode;
        worker.onmessage = (ev) => {
          workerBusy = false;
          gLatencyMs = lerp(gLatencyMs, performance.now() - gSendAt, 0.2);
          workerErrors = ev.data.ok ? 0 : workerErrors + 1;
          if (workerErrors >= 3) useMotionMode();
          else if (ev.data.ok && gEnabled) processLandmarks(ev.data.hand);
        };
        resolve(true);
      };
      worker.postMessage({ type: "init", base: VISION_URL, model: MODEL_URL });
    });
  }

  function sendFrameToWorker(ts, targetW, targetH) {
    const worker = handWorker;
    workerBusy = true;
    gSendAt = performance.now();
    let bitmapPromise;
    try {
      bitmapPromise = createImageBitmap(camVideo, { resizeWidth: targetW, resizeHeight: targetH, resizeQuality: "low" });
    } catch (_) {
      camSendCtx.drawImage(camVideo, 0, 0, targetW, targetH);
      bitmapPromise = createImageBitmap(camSendCanvas);
    }
    bitmapPromise
      .then((frame) => {
        if (worker === handWorker) worker.postMessage({ type: "frame", frame, ts }, [frame]);
        else frame.close();
      })
      .catch(() => {
        workerBusy = false;
      });
  }

  async function openCameraStream() {
    if (camStream) {
      for (const t of camStream.getTracks()) t.stop();
      camStream = null;
    }
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 60 }, facingMode: "user" },
        audio: false,
      });
    } catch (_) {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    }
    const track = camStream.getVideoTracks()[0];
    if (track) {
      track.onended = () => {
        if (!gCamActive || gRestartingCam) return;
        restartCameraStream();
      };
    }
    camVideo.srcObject = camStream;
    await camVideo.play();
    gLastVideoTime = -1;
    gLastPreviewVideoTime = -1;
    gLastDetectVideoTime = -1;
    gLastFrameAdvanceAt = performance.now();
  }

  async function restartCameraStream() {
    if (gRestartingCam || !gCamActive) return;
    gRestartingCam = true;
    try {
      await openCameraStream();
    } catch (_) {
      gCamActive = false;
      gEnabled = false;
      gHand = false;
      gPalm = false;
      gPrevPalm = false;
      camPreview.classList.remove("active");
      camBtn.textContent = "Cam Lost - Click (G)";
    } finally {
      gRestartingCam = false;
    }
  }

  async function recreateLandmarker() {
    if (gRecreatingLandmarker) return;
    gRecreatingLandmarker = true;
    gForceCpu = true;
    try {
      await initLandmarker(true);
      gDetectErrors = 0;
    } catch (_) {
      gFallbackMode = true;
      camBtn.textContent = "Hand Cam: Motion (G)";
    } finally {
      gRecreatingLandmarker = false;
    }
  }

  const hasVideoFrameCallback = typeof HTMLVideoElement !== "undefined" && "requestVideoFrameCallback" in HTMLVideoElement.prototype;

  function scheduleCamPump() {
    if (gPumpRafId) cancelAnimationFrame(gPumpRafId);
    gPumpRafId = requestAnimationFrame(pumpCamFrame);
    if (hasVideoFrameCallback && !gVfcId && gCamActive && gEnabled) {
      gVfcId = camVideo.requestVideoFrameCallback(onVideoFrameReady);
    }
  }

  function onVideoFrameReady() {
    gVfcId = 0;
    if (!gCamActive || !gEnabled) return;
    processCamStep(performance.now());
    if (hasVideoFrameCallback && gCamActive && gEnabled) {
      gVfcId = camVideo.requestVideoFrameCallback(onVideoFrameReady);
    }
  }

  function processCamStep(now) {
    if (camVideo.paused && camStream && camStream.active) {
      camVideo.play().catch(() => {});
    }

    if (camVideo.readyState >= 2 && camVideo.videoWidth > 0 && camVideo.videoHeight > 0) {
      if (camVideo.currentTime !== gLastVideoTime) {
        gLastVideoTime = camVideo.currentTime;
        gLastFrameAdvanceAt = now;
      } else if (!document.hidden && now - gLastFrameAdvanceAt > 6000 && !gRestartingCam) {
        gLastFrameAdvanceAt = now;
        restartCameraStream();
        return;
      }

      // Draw preview immediately whenever a new camera frame arrives (no stutter when worker is busy)
      if (camVideo.currentTime !== gLastPreviewVideoTime) {
        gLastPreviewVideoTime = camVideo.currentTime;
        drawCamPreview(gLastLms);
      }

      const isNewFrame = camVideo.currentTime !== gLastDetectVideoTime;
      // Zero artificial interval when running on the background worker or fast motion fallback
      const interval = handWorker || gFallbackMode ? 0 : 28;
      if (isNewFrame && !workerBusy && now - gLastDetectAt >= interval) {
        gLastDetectAt = now;
        gLastDetectVideoTime = camVideo.currentTime;

        const targetW = 192;
        const targetH = Math.max(108, Math.round((targetW * camVideo.videoHeight) / camVideo.videoWidth));
        if (camProcCanvas.width !== targetW || camProcCanvas.height !== targetH) {
          camProcCanvas.width = targetW;
          camProcCanvas.height = targetH;
          camSendCanvas.width = targetW;
          camSendCanvas.height = targetH;
          gPrevGrayFrame = null;
        }

        if (gFallbackMode) {
          fallbackDetectHand();
        } else if (handWorker) {
          gLastDetectTs = Math.max(gLastDetectTs + 1, Math.round(now));
          sendFrameToWorker(gLastDetectTs, targetW, targetH);
        } else if (handLandmarker && !gRecreatingLandmarker) {
          camSendCtx.drawImage(camVideo, 0, 0, targetW, targetH);
          const detectTs = Math.max(gLastDetectTs + 1, Math.round(now));
          gLastDetectTs = detectTs;
          try {
            const res = handLandmarker.detectForVideo(camSendCanvas, detectTs);
            gDetectErrors = 0;
            const lms = res && res.landmarks && res.landmarks[0];
            processLandmarks(lms || null);
          } catch (_) {
            gDetectErrors += 1;
            if (gDetectErrors >= 3) {
              recreateLandmarker();
            }
          }
        }
      }
    }
  }

  function pumpCamFrame() {
    gPumpRafId = 0;
    if (!gCamActive) return;
    scheduleCamPump();
    if (!gEnabled) return;
    processCamStep(performance.now());
  }

  async function startHandCam() {
    if (gCamActive || gCamStarting) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      camBtn.textContent = "No Camera API";
      return;
    }
    gCamStarting = true;
    gFallbackMode = false;
    camBtn.textContent = "Starting Cam...";
    try {
      await openCameraStream();
      camBtn.textContent = "Loading Hand AI...";
      try {
        if (!(await startHandWorker())) await initLandmarker(gForceCpu);
        camBtn.textContent = "Hand Cam: ON (G)";
      } catch (_) {
        gFallbackMode = true;
        camBtn.textContent = "Hand Cam: Motion (G)";
      }

      gCamActive = true;
      gEnabled = true;
      gDetectErrors = 0;
      gLastDetectAt = 0;
      gLastVideoTime = camVideo.currentTime;
      gLastPreviewVideoTime = -1;
      gLastDetectVideoTime = -1;
      gLastFrameAdvanceAt = performance.now();
      camPreview.classList.add("active");
      scheduleCamPump();
    } catch (err) {
      const msg = err && err.name === "NotAllowedError" ? "Cam Permission Denied" : "No Camera Found";
      camBtn.textContent = `${msg} (G)`;
      gEnabled = false;
      gCamActive = false;
    } finally {
      gCamStarting = false;
    }
  }

  function toggleHandCam() {
    if (!gCamActive) {
      startHandCam();
      return;
    }
    gEnabled = !gEnabled;
    if (gEnabled) {
      gLastFrameAdvanceAt = performance.now();
      gLastVideoTime = camVideo.currentTime;
      gLastPreviewVideoTime = -1;
      gLastDetectVideoTime = -1;
      camPreview.classList.add("active");
      camBtn.textContent = gFallbackMode ? "Hand Cam: Motion (G)" : "Hand Cam: ON (G)";
      scheduleCamPump();
    } else {
      if (gVfcId && camVideo.cancelVideoFrameCallback) {
        camVideo.cancelVideoFrameCallback(gVfcId);
        gVfcId = 0;
      }
      camPreview.classList.remove("active");
      camBtn.textContent = "Hand Cam: OFF (G)";
      gHand = false;
      gPalm = false;
      gPrevPalm = false;
    }
  }

  camBtn.addEventListener("click", () => {
    ensureAudio();
    toggleHandCam();
    camBtn.blur();
  });

  camPreview.addEventListener("click", () => {
    if (gHand) gCenter = gX;
  });

  function pollGesture(dt) {
    gJumpCooldown = Math.max(0.0, gJumpCooldown - dt);
    if (!gEnabled || !gCamActive || isAnyModalOpen()) {
      gHand = false;
      gPalm = false;
      gPrevPalm = false;
      return;
    }
    gAge += dt;
    if (gAge > GESTURE_TIMEOUT) {
      gHand = false;
      gPalm = false;
      gPrevPalm = false;
      return;
    }
    if (!gHand) return;
    if (gPalm && !gPrevPalm && gJumpCooldown <= 0.0 && (state === State.PLAY || state === State.DEAD || state === State.BOSS)) {
      pressJump(0.18);
      gJumpCooldown = 0.10;
    }
    gPrevPalm = gPalm;
  }

  // --------------------------------------------------------------------------
  // Story: opening, two devil boss fights, ending
  // --------------------------------------------------------------------------
  const FLOOR_Y = 20 * TS;
  const BOSS_X = 1090;
  const BROTHER_THEME = CLOAK_THEMES.length > 1 ? 1 : 0;
  let boss = null;
  let scene = null;
  let rescued = false;

  document.querySelector(".menu-logo p").textContent = "Rescue your brother from the Devil";

  function brotherTheme() {
    return CLOAK_THEMES[cloakIdx === BROTHER_THEME ? 2 : BROTHER_THEME];
  }

  function hero(x, y, size, face, walking, theme) {
    drawHero({ x, y }, { x: size, y: size }, face, clock * 11.0, walking, false, 0, theme);
  }

  // Small drawing helpers for the boss art
  function poly(pts, fill) {
    ctx.beginPath();
    for (const p of pts) ctx.lineTo(p[0], p[1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function disc(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function glow(x, y, r, rgb, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    disc(x, y, r, g);
  }
  function limb(pts, w, col) {
    ctx.lineCap = ctx.lineJoin = "round";
    for (const [width, c] of [[w + 4, "#25040c"], [w, col]]) {
      ctx.beginPath();
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.lineWidth = width;
      ctx.strokeStyle = c;
      ctx.stroke();
    }
  }

  function drawDevil(x, y, size, opts = {}) {
    const dead = !!opts.dead;
    const rage = !!opts.rage;
    const wind = opts.wind || 0;     // 0..1 while charging a throw
    const recoil = opts.recoil || 0; // 1..0 just after a throw
    const breathe = dead ? 0 : Math.sin(clock * 2.6) * 2;
    const flap = dead ? 0.35 : Math.sin(clock * 4.5) * 0.22 - wind * 0.25;
    ctx.save();
    ctx.translate(x, y);
    if (dead) {
      ctx.translate(0, -26 * size);
      ctx.rotate(Math.PI / 2);
    }
    ctx.scale(size, size);
    if (!dead) glow(0, -75, 105 + Math.sin(clock * 5) * 6, rage ? "255,90,20" : "220,30,90", 0.35);

    // wings with bone ribs
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 18, -72 + breathe);
      ctx.scale(side, 1);
      ctx.rotate(flap);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(25, -55, 82, -48);
      ctx.quadraticCurveTo(62, -28, 74, 4);
      ctx.quadraticCurveTo(52, -6, 48, 28);
      ctx.quadraticCurveTo(32, 8, 20, 34);
      ctx.lineTo(0, 18);
      ctx.closePath();
      ctx.fillStyle = rage ? "#6b1410" : "#3d0a24";
      ctx.fill();
      ctx.strokeStyle = "#a8263f";
      ctx.lineWidth = 3;
      ctx.stroke();
      for (const [ex, ey] of [[74, 4], [48, 28], [20, 34]]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(28, -34, ex, ey);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // swishing tail
    const sw = dead ? 0 : Math.sin(clock * 3) * 12;
    ctx.beginPath();
    ctx.moveTo(10, -28);
    ctx.bezierCurveTo(45, -5, 62, -20 + sw, 55, -48 + sw);
    ctx.strokeStyle = "#8f1024";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.stroke();
    poly([[55, -66 + sw], [66, -46 + sw], [55, -51 + sw], [45, -45 + sw]], "#e0314a");

    // legs and hooves
    for (const side of [-1, 1]) {
      limb([[side * 11, -30], [side * 20, -16], [side * 15, -5]], 11, "#8f1024");
      poly([[side * 7, -9], [side * 24, -9], [side * 27, 0], [side * 6, 0]], "#1b0308");
    }

    ctx.save();
    ctx.translate(recoil * -6, breathe);
    // back arm
    limb([[23, -68], [40, -52], [34, -34 + wind * -8]], 11, "#9c1228");
    // torso, muscles, belt
    const body = ctx.createLinearGradient(-30, -80, 30, -25);
    body.addColorStop(0, "#ef3b4f");
    body.addColorStop(1, "#7a0c20");
    poly([[-32, -77], [32, -77], [19, -28], [-19, -28]], body);
    ctx.strokeStyle = "#5e0818";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, -62);
    ctx.quadraticCurveTo(-8, -54, 0, -62);
    ctx.quadraticCurveTo(8, -54, 18, -62);
    ctx.moveTo(0, -62);
    ctx.lineTo(0, -38);
    ctx.stroke();
    poly([[-21, -36], [21, -36], [14, -16], [0, -26], [-14, -16]], "#24101f");
    disc(0, -33, 5, "#ffc94a");

    // throwing arm: raises while charging, snaps forward on release
    const hx = -37 + wind * 4 + recoil * -20;
    const hy = -40 - wind * 49 - recoil * 30;
    limb([[-24, -68], [-45, -62 - wind * 12], [hx, hy]], 12, "#c91d36");
    disc(hx, hy, 8, "#e0314a");
    if (wind > 0) {
      glow(hx, hy, 14 + wind * 26, "255,150,30", 0.9);
      for (let i = 0; i < 5; i++) {
        const a = clock * 9 + i * 1.26;
        const d = 30 - wind * 18;
        disc(hx + Math.cos(a) * d, hy + Math.sin(a) * d, 2.5, "#ffe06b");
      }
    }

    // head
    ctx.save();
    ctx.translate(-recoil * 4, -98);
    ctx.rotate(dead ? 0 : Math.sin(clock * 2) * 0.04 - recoil * 0.15);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 9, -20);
      ctx.bezierCurveTo(side * 40, -22, side * 45, -40, side * 33, -58);
      ctx.bezierCurveTo(side * 31, -38, side * 24, -34, side * 21, -12);
      ctx.fillStyle = "#f2e3c2";
      ctx.fill();
      ctx.strokeStyle = "#8a6a45";
      ctx.lineWidth = 2;
      ctx.stroke();
      poly([[side * 22, -8], [side * 42, -16], [side * 25, 7]], "#b3162b");
    }
    poly([[-26, -10], [-16, -25], [16, -25], [26, -10], [19, 15], [0, 29], [-19, 15]], "#d6213b");
    poly([[-7, 22], [7, 22], [0, 40]], "#1b0308"); // beard
    if (dead) {
      ctx.strokeStyle = "#1b0308";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const ex of [-11, 11]) {
        ctx.moveTo(ex - 5, -9);
        ctx.lineTo(ex + 5, 1);
        ctx.moveTo(ex + 5, -9);
        ctx.lineTo(ex - 5, 1);
      }
      ctx.stroke();
    } else {
      const blink = clock % 3.4 < 0.12;
      for (const side of [-1, 1]) {
        glow(side * 11, -3, 13, "255,200,40", 0.7);
        poly([[side * 4, -2], [side * 19, -10], [side * 16, blink ? -8 : 2]], "#ffe45c");
      }
    }
    poly([[-21, -14], [-3, -6], [-4, -2], [-21, -10]], "#4a0612");
    poly([[21, -14], [3, -6], [4, -2], [21, -10]], "#4a0612");
    const open = dead ? 3 : 4 + wind * 4 + recoil * 8;
    poly([[-14, 9], [14, 9], [8, 10 + open], [-8, 10 + open]], "#1b0308");
    for (const fx of [-10, 6]) poly([[fx, 9], [fx + 4, 9], [fx + 2, 15]], "#fff4dc");
    ctx.restore();
    ctx.restore();
    ctx.restore();
  }

  function drawFireball(s) {
    const r = s.r;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.globalCompositeOperation = "lighter";
    glow(0, 0, r * 3, "255,90,10", 0.55);
    // flickering flame tail
    for (const [len, wid, col] of [[5.2, 1.15, "rgba(200,30,10,0.6)"], [3.8, 0.9, "rgba(255,100,10,0.75)"], [2.4, 0.6, "rgba(255,200,50,0.85)"]]) {
      const f = Math.sin(clock * 23 + len * 7) * r * 0.45;
      ctx.beginPath();
      ctx.moveTo(0, -r * wid);
      ctx.quadraticCurveTo(r * len * 0.5, -r * wid - f, r * len + f, f * 0.5);
      ctx.quadraticCurveTo(r * len * 0.5, r * wid - f, 0, r * wid);
      ctx.fillStyle = col;
      ctx.fill();
    }
    // sparks streaming behind
    for (let i = 0; i < 8; i++) {
      const k = (clock * 2.4 + i / 8) % 1;
      disc(r + k * r * 6, Math.sin(i * 4.7 + k * 6) * r * (0.4 + k), 3.5 * (1 - k), "#ffb52e");
    }
    disc(0, 0, r * (1 + Math.sin(clock * 28) * 0.07), "#ff6a1a");
    glow(-3, 0, r, "255,245,180", 1);
    disc(-4, 0, r * 0.4, "#fff6c8");
    ctx.restore();
  }

  function drawRock(s) {
    const r = s.r;
    const grounded = s.y >= FLOOR_Y - r - 1;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(s.x, FLOOR_Y, r * 1.1, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (grounded) { // dust kicked up while rolling
      for (let i = 0; i < 6; i++) {
        const k = (clock * 2 + i / 6) % 1;
        disc(s.x + r * 0.6 + k * 55, FLOOR_Y - 4 - k * (10 + (i % 3) * 7), 3 + k * 7, `rgba(190,165,180,${0.45 * (1 - k)})`);
      }
    }
    ctx.translate(s.x, s.y);
    ctx.rotate(-s.spin);
    const pts = [1.08, 0.9, 1.05, 0.86, 1.1, 0.93, 1.02, 0.88, 1.0].map((m, i, a) => {
      const t = (i / a.length) * Math.PI * 2;
      return [Math.cos(t) * r * m, Math.sin(t) * r * m];
    });
    const g = ctx.createRadialGradient(-r * 0.4, -r * 0.4, 1, 0, 0, r * 1.3);
    g.addColorStop(0, "#b9adc2");
    g.addColorStop(0.55, "#6f6479");
    g.addColorStop(1, "#332b3d");
    poly(pts, g);
    ctx.strokeStyle = "#1d1724";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // glowing lava cracks
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, -r * 0.2);
    ctx.lineTo(-r * 0.2, 0);
    ctx.lineTo(r * 0.1, -r * 0.45);
    ctx.lineTo(r * 0.6, -r * 0.55);
    ctx.moveTo(-r * 0.2, 0);
    ctx.lineTo(r * 0.15, r * 0.4);
    ctx.lineTo(0, r * 0.8);
    ctx.strokeStyle = `rgba(255,120,30,${0.75 + Math.sin(clock * 10) * 0.25})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    disc(r * 0.42, r * 0.28, r * 0.16, "#3d3447");
    ctx.restore();
  }

  function drawFloor() {
    ctx.drawImage(blockLayer, 0, 0);
  }

  // ---- Boss fights ----------------------------------------------------------
  function startBoss(num) {
    const final = num === 2;
    level = {
      name: final ? "The Devil's Last Stand" : "The Devil's Throne",
      sub: "",
      palette: final ? 1 : 0,
      tips: [],
      entities: [],
    };
    grid = blankGrid();
    rectTile(grid, "#", 0, 20, COLS, 2);
    rectTile(grid, "#", 0, 0, 1, ROWS);
    rectTile(grid, "#", COLS - 1, 0, 1, ROWS);
    rectTile(grid, "#", 0, 0, COLS, 1);
    crumbles.clear();
    springAnim.clear();
    ents = [];
    parts = [];
    standingPlat = null;
    blocksDirty = true;
    pos = { x: 220, y: FLOOR_Y };
    vel = { x: 0, y: 0 };

    boss = {
      num,
      total: final ? 18 : 12,
      dodged: 0,
      hearts: 3,
      shots: [],
      wait: 2.2,
      hurt: 0,
      lastArrival: 0,
      time: 0,
      endT: -1,
      threwAt: -9,
    };
    state = State.BOSS;
    stateT = 0.0;
    fadeIn = 1.0;
    jumpBuf = 0.0;
    face = 1;
    squash = { x: 1, y: 1 };
    syncMenuChrome();
  }

  function throwShot() {
    const final = boss.num === 2;
    const fire = Math.random() < 0.5;
    const speed = fire ? (final ? 500 : 400) : (final ? 390 : 310);
    // never let two attacks arrive too close together to jump both
    const gap = final ? 1.0 : 1.2;
    const arrival = boss.time + (BOSS_X - 60 - pos.x) / speed;
    if (arrival < boss.lastArrival + gap) {
      boss.wait = boss.lastArrival + gap - arrival;
      return;
    }
    boss.lastArrival = arrival;
    boss.threwAt = boss.time;
    burst({ x: BOSS_X - 60, y: FLOOR_Y - 130 }, 14, [[1, 0.5, 0.1], [1, 0.85, 0.3]], 170, 100, 0.4, 4.5);
    const r = fire ? 14 : 18;
    boss.shots.push({ fire, r, speed, x: BOSS_X - 60, y: FLOOR_Y - 130, spin: 0 });
    boss.wait = (final ? 0.9 : 1.25) + Math.random() * 0.5;
    playSfx("vanish");
  }

  function updateBoss(dt) {
    if (boss.endT >= 0) {
      boss.endT += dt;
      if (boss.endT >= 3.6) {
        const num = boss.num;
        boss = null;
        if (num === 1) advanceOrder();
        else startScene(OUTRO, () => {
          rescued = true;
          advanceOrder();
        });
      }
      return;
    }

    boss.time += dt;
    boss.hurt = Math.max(0, boss.hurt - dt);
    totalTime += dt;
    updatePlayer(dt);
    pos.x = clamp(pos.x, 60, 640);

    boss.wait -= dt;
    if (boss.wait <= 0 && boss.dodged + boss.shots.length < boss.total) throwShot();

    const body = { x: pos.x - PW / 2 + 3, y: pos.y - PH + 4, w: PW - 6, h: PH - 6 };
    for (let i = boss.shots.length - 1; i >= 0; i--) {
      const s = boss.shots[i];
      s.x -= s.speed * dt;
      s.y = Math.min(FLOOR_Y - s.r, s.y + 520 * dt);
      s.spin += dt * 9;
      if (!s.fire && !s.landed && s.y >= FLOOR_Y - s.r) {
        s.landed = true;
        shake = Math.max(shake, 5);
        burst({ x: s.x, y: FLOOR_Y - 4 }, 18, [[0.65, 0.58, 0.68], [0.4, 0.34, 0.45]], 190, 500, 0.6, 6);
      }
      if (boss.hurt <= 0 && circleHitsRect(s.x, s.y, s.r - 3, body)) {
        boss.shots.splice(i, 1);
        boss.hearts -= 1;
        burst({ x: s.x, y: s.y }, 28, s.fire ? [[1, 0.4, 0.1], [1, 0.85, 0.3]] : [[0.65, 0.58, 0.68], [0.4, 0.34, 0.45]], 280, 450, 0.7, 6);
        boss.hurt = 1.2;
        shake = 12;
        flash = 0.3;
        playSfx("die");
        if (boss.hearts <= 0) {
          deaths += 1;
          startBoss(boss.num);
          return;
        }
      } else if (s.x < -40) {
        boss.shots.splice(i, 1);
        boss.dodged += 1;
      }
    }

    if (boss.dodged >= boss.total) {
      boss.endT = 0;
      shake = 16;
      playSfx("win");
      burst({ x: BOSS_X, y: FLOOR_Y - 80 }, 60, [[1, 0.4, 0.2], [1, 0.85, 0.3]], 360, 500, 1.1, 5.5);
    }
  }

  function drawBoss() {
    drawFloor();
    const final = boss.num === 2;
    const t = boss.endT;
    if (t < 0) {
      const more = boss.dodged + boss.shots.length < boss.total;
      drawDevil(BOSS_X, FLOOR_Y - 4 + Math.sin(clock * 2.5) * 5, 1.5, {
        wind: more ? clamp(1 - boss.wait / 0.5, 0, 1) : 0,
        recoil: clamp(1 - (boss.time - boss.threwAt) / 0.3, 0, 1),
        rage: final,
      });
    } else if (final) {
      drawDevil(t > 0.8 ? BOSS_X - 150 : BOSS_X, FLOOR_Y, 1.5, { dead: t > 0.8 });
    } else {
      drawDevil(BOSS_X + t * t * 40, FLOOR_Y - t * t * 70, 1.5);
    }

    for (const s of boss.shots) {
      if (s.fire) drawFireball(s);
      else drawRock(s);
    }

    if (boss.hurt <= 0 || Math.floor(clock * 12) % 2 === 0) {
      drawHero(pos, { x: squash.x * PLAYER_SCALE, y: squash.y * PLAYER_SCALE }, face, animT * 18.0,
        onGround && Math.abs(vel.x) > 30.0, !onGround, vel.y);
    }
    resetTf();
    for (const pt of parts) {
      ctx.fillStyle = rgba(pt.c[0], pt.c[1], pt.c[2], clamp(pt.l / pt.m, 0, 1));
      ctx.fillRect(pt.x - pt.s / 2, pt.y - pt.s / 2, pt.s, pt.s);
    }

    drawText(level.name.toUpperCase(), 0, 54, 30, [1, 0.55, 0.55], "center", W);
    drawText("JUMP over the fire and rocks!", 0, 84, 19, [1, 0.92, 0.62], "center", W);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(W / 2 - 200, 100, 400, 12);
    ctx.fillStyle = "#ff3b48";
    ctx.fillRect(W / 2 - 200, 100, 400 * (1 - boss.dodged / boss.total), 12);
    drawText(`LIVES: ${"♥".repeat(boss.hearts)}`, 0, 54, 22, [1, 0.5, 0.6], "right", W - 240);
    drawText(fmtTime(Math.ceil(Math.max(0, TIME_LIMIT - limitTime))), 0, 82, 16, [0.92, 0.92, 1], "right", W - 240);
    if (t >= 0) {
      drawText(final ? "The Devil is defeated!" : "The Devil escapes!", 0, 280, 52, [1, 0.88, 0.5], "center", W);
      drawText(final ? "Your brother must be close..." : "\"Catch me if you can! Your brother stays with me!\"",
        0, 325, 24, [0.95, 0.85, 1], "center", W);
    }
    drawTopLeftInfo(22);
  }

  // ---- Cutscenes (compact framing, no skip prompt text) ----------------------
  const SLIDE_TIME = 4.0;
  const ease = (t) => clamp(t, 0, 1);

  const INTRO = [
    {
      text: "You and your little brother lived a quiet life...",
      draw: () => {
        hero(580, FLOOR_Y, 2.15, 1, false);
        hero(700, FLOOR_Y, 1.6, -1, false, brotherTheme());
      },
    },
    {
      text: "Until one night, the Devil came.",
      draw: (t) => {
        hero(580, FLOOR_Y, 2.15, 1, false);
        hero(700, FLOOR_Y, 1.6, 1, false, brotherTheme());
        drawDevil(1340 - 450 * ease(t / 2.5), FLOOR_Y - 45, 1.25);
      },
    },
    {
      text: "He grabbed your brother and flew to his castle!",
      draw: (t) => {
        const x = 820 + t * 155;
        const y = FLOOR_Y - 45 - t * 80;
        drawDevil(x, y, 1.25);
        hero(x - 45, y + 16, 1.15, -1, false, brotherTheme());
        hero(580, FLOOR_Y, 2.15, 1, false);
      },
    },
    {
      text: "Escape all 20 rooms of the castle. Bring him home.",
      draw: (t) => {
        hero(340 + t * 175, FLOOR_Y, 2.15, 1, true);
      },
    },
  ];

  function drawCage(x, open) {
    ctx.strokeStyle = "#c9c2d8";
    ctx.lineWidth = 4;
    const size = 104;
    const lift = open * 165;
    ctx.strokeRect(x - size / 2, FLOOR_Y - size - lift, size, size);
    for (let i = -34; i <= 34; i += 17) {
      ctx.beginPath();
      ctx.moveTo(x + i, FLOOR_Y - size - lift);
      ctx.lineTo(x + i, FLOOR_Y - lift);
      ctx.stroke();
    }
  }

  const OUTRO = [
    {
      text: "The Devil has fallen. Beyond him is the last room.",
      draw: (t) => {
        drawDevil(680, FLOOR_Y, 1.15, { dead: true });
        hero(240 + t * 85, FLOOR_Y, 2.15, 1, true);
      },
    },
    {
      text: "\"Brother! You came for me!\"",
      draw: (t) => {
        hero(840, FLOOR_Y, 1.6, -1, false, brotherTheme());
        drawCage(840, ease((t - 1.2) / 1.5));
        hero(520, FLOOR_Y, 2.15, 1, false);
      },
    },
    {
      text: "At last, the two of you are together again.",
      draw: (t) => {
        const k = ease(t / 2);
        hero(520 + 85 * k, FLOOR_Y, 2.15, 1, k < 1);
        hero(840 - 150 * k, FLOOR_Y, 1.6, -1, k < 1, brotherTheme());
        if (k >= 1) drawText("♥", 0, FLOOR_Y - 115 - Math.sin(clock * 3) * 6, 44, [1, 0.4, 0.55], "center", W);
      },
    },
    {
      text: "And so you walked home, side by side.  THE END",
      draw: (t) => {
        hero(450 + t * 140, FLOOR_Y, 2.15, 1, true);
        hero(370 + t * 140, FLOOR_Y, 1.6, 1, true, brotherTheme());
      },
    },
  ];

  function startScene(slides, done) {
    level = { name: "", sub: "", palette: slides === INTRO ? 2 : 1, tips: [], entities: [] };
    grid = blankGrid();
    rectTile(grid, "#", 0, 20, COLS, 2);
    crumbles.clear();
    ents = [];
    parts = [];
    blocksDirty = true;
    scene = { slides, i: 0, t: 0, done };
    state = State.SCENE;
    fadeIn = 1.0;
    keys.clear();
    syncMenuChrome();
  }

  function advanceScene() {
    scene.i += 1;
    scene.t = 0;
    fadeIn = 1.0;
    if (scene.i >= scene.slides.length) {
      const done = scene.done;
      scene = null;
      done();
    }
  }

  function updateScene(dt) {
    scene.t += dt;
    if (scene.t >= SLIDE_TIME) advanceScene();
  }

  function drawScene() {
    const slide = scene.slides[scene.i];
    drawFloor();
    slide.draw(scene.t);
    resetTf();
    drawText(slide.text, 0, 120, 28, [1, 0.94, 0.85], "center", W);
  }

  canvas.addEventListener("click", () => {
    if (state === State.SCENE && !isAnyModalOpen()) advanceScene();
  });

  // --------------------------------------------------------------------------
  // Level Editor (levels are saved in this browser)
  // --------------------------------------------------------------------------
  const STORAGE_CUSTOM_KEY = "devilish_custom_levels";
  const editorBar = document.getElementById("editor-bar");
  const edSelect = document.getElementById("ed-select");
  const edName = document.getElementById("ed-name");
  const edMessage = document.getElementById("ed-message");
  const edLabel = document.getElementById("ed-label");
  const edStatus = document.getElementById("ed-status");
  const edTools = document.getElementById("ed-tools");
  const TOOLS = [
    ["#", "Block"], ["^", "Spikes"], ["v", "Top spikes"], ["~", "Lava"], ["f", "Crumble"], ["=", "Spring"],
    ["sawx", "Saw ↔"], ["sawy", "Saw ↕"], ["platx", "Platform ↔"], ["platy", "Lift ↕"],
    ["text", "Text"], ["start", "Start"], ["E", "Exit"], [".", "Erase"],
  ];
  let customLevels = [];
  let edIndex = 0;
  let edTool = "#";
  let edHover = null;
  let edPainting = false;

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_CUSTOM_KEY) || "[]");
    if (Array.isArray(saved)) customLevels = saved.filter((l) => l && Array.isArray(l.rows) && l.rows.length === ROWS);
  } catch (_) {}

  function newCustomLevel() {
    const rows = [];
    for (let y = 0; y < ROWS; y++) rows.push((y >= 20 ? "#" : ".").repeat(COLS));
    rows[19] = ".".repeat(36) + "E" + ".".repeat(3);
    return {
      name: `My Level ${customLevels.length + 1}`,
      message: "",
      rows,
      start: { x: 2, y: 19 },
      items: [],
    };
  }

  function saveCustomLevels() {
    try {
      localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(customLevels));
      edStatus.textContent = "Saved";
    } catch (_) {
      edStatus.textContent = "Could not save in this browser";
    }
  }

  function buildCustomLevel(def) {
    const entities = [];
    const texts = [];
    for (const it of def.items) {
      if (it.type === "sawx") entities.push(hSaw(Math.max(1, it.x - 3), Math.min(COLS - 2, it.x + 3), it.y, 90, 0.5));
      else if (it.type === "sawy") entities.push(vSaw(it.x, Math.max(1, it.y - 3), Math.min(ROWS - 3, it.y + 3), 85, 0.5));
      else if (it.type === "platx") entities.push(mPlat(it.x, it.y, Math.min(COLS - 4, it.x + 6), it.y, 3, 80));
      else if (it.type === "platy") entities.push(mPlat(it.x, it.y, it.x, Math.max(2, it.y - 6), 3, 80));
      else if (it.type === "text") texts.push(it);
    }
    return {
      name: def.name || "Untitled",
      sub: def.message || "",
      palette: 0,
      grid: def.rows.map((r) => r.split("")),
      start: { ...def.start },
      entities,
      texts,
      tips: def.message ? [def.message] : [],
    };
  }

  function drawLevelTexts() {
    if (!level.texts) return;
    for (const t of level.texts) {
      drawText(t.text, t.x * TS + TS / 2, t.y * TS + 23, 20, [1, 0.94, 0.75], "center");
    }
  }

  function showEditorLevel() {
    const def = customLevels[edIndex];
    levelIdx = -1;
    loadLevel(-1, true);
    parts = [];
    pos = { x: def.start.x * TS + TS / 2, y: (def.start.y + 1) * TS };
  }

  function refreshEditorFields() {
    edSelect.textContent = "";
    customLevels.forEach((l, i) => {
      const o = document.createElement("option");
      o.value = i;
      o.textContent = `${i + 1}. ${l.name || "Untitled"}`;
      edSelect.appendChild(o);
    });
    edSelect.value = edIndex;
    edName.value = customLevels[edIndex].name;
    edMessage.value = customLevels[edIndex].message;
  }

  function openEditor() {
    if (!customLevels.length) customLevels.push(newCustomLevel());
    edIndex = clamp(edIndex, 0, customLevels.length - 1);
    state = State.EDITOR;
    shake = 0;
    flash = 0;
    fadeIn = 0;
    keys.clear();
    editorBar.classList.add("active");
    stage.classList.add("editing");
    showEditorLevel();
    refreshEditorFields();
    syncMenuChrome();
  }

  function leaveEditorScreen() {
    edPainting = false;
    edHover = null;
    editorBar.classList.remove("active");
    stage.classList.remove("editing");
  }

  function closeEditor() {
    leaveEditorScreen();
    state = State.TITLE;
    syncMenuChrome();
  }

  function editorCell(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: Math.floor(((e.clientX - r.left) / r.width) * COLS),
      y: Math.floor(((e.clientY - r.top) / r.height) * ROWS),
    };
  }

  function setTile(def, x, y, ch) {
    def.rows[y] = def.rows[y].slice(0, x) + ch + def.rows[y].slice(x + 1);
  }

  function paintAt(cell) {
    const { x, y } = cell;
    // the outer wall and ceiling are fixed
    if (x < 1 || x > COLS - 2 || y < 1 || y > ROWS - 1) return;
    const def = customLevels[edIndex];
    const removeItems = () => {
      def.items = def.items.filter((it) => it.x !== x || it.y !== y);
    };

    if (edTool === ".") {
      setTile(def, x, y, ".");
      removeItems();
    } else if (edTool === "start") {
      setTile(def, x, y, ".");
      def.start = { x, y };
    } else if (edTool === "text") {
      const text = edLabel.value.trim();
      if (!text) {
        edStatus.textContent = "Type your words in the Text box first";
        return;
      }
      removeItems();
      def.items.push({ type: "text", x, y, text });
    } else if (edTool.length > 1) {
      setTile(def, x, y, ".");
      removeItems();
      def.items.push({ type: edTool, x, y });
    } else {
      if (edTool === "E") def.rows = def.rows.map((r) => r.replace(/E/g, "."));
      removeItems();
      setTile(def, x, y, edTool);
    }
    saveCustomLevels();
    showEditorLevel();
  }

  function playCustomLevel() {
    const def = customLevels[edIndex];
    if (!def.rows.some((r) => r.includes("E"))) {
      edStatus.textContent = "Place an Exit first";
      return;
    }
    if (isLocked) {
      showLock();
      return;
    }
    ensureAudio();
    leaveEditorScreen();
    deaths = 0;
    totalTime = 0;
    loadLevel(-1);
    beginPlay();
    document.activeElement.blur();
  }

  function drawEditor() {
    drawTiles();
    drawEnts();
    drawLevelTexts();
    const def = customLevels[edIndex];
    drawHero(pos, { x: PLAYER_SCALE, y: PLAYER_SCALE }, 1, 0, false, false, 0);
    resetTf();
    drawText("START", def.start.x * TS + TS / 2, def.start.y * TS - 14, 12, [0.45, 0.96, 0.55], "center");
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = TS; x < W; x += TS) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
    }
    for (let y = TS; y < H; y += TS) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
    }
    ctx.stroke();
    if (edHover) {
      ctx.strokeStyle = "#ffd35c";
      ctx.lineWidth = 2;
      ctx.strokeRect(edHover.x * TS + 1, edHover.y * TS + 1, TS - 2, TS - 2);
    }
  }

  for (const [id, label] of TOOLS) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.className = id === edTool ? "ed-btn selected" : "ed-btn";
    b.addEventListener("click", () => {
      edTool = id;
      for (const other of edTools.children) other.classList.toggle("selected", other === b);
      if (id === "text") edLabel.focus();
      else b.blur();
    });
    edTools.appendChild(b);
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (state !== State.EDITOR || isAnyModalOpen()) return;
    e.preventDefault();
    // dragging paints tiles; saws, platforms and text are placed one click at a time
    edPainting = edTool.length === 1 && edTool !== "E";
    paintAt(editorCell(e));
  });
  canvas.addEventListener("pointermove", (e) => {
    if (state !== State.EDITOR) return;
    edHover = editorCell(e);
    if (edPainting && e.buttons & 1) paintAt(edHover);
  });
  window.addEventListener("pointerup", () => {
    edPainting = false;
  });

  for (const input of [edName, edMessage, edLabel, edSelect]) {
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" || e.key === "Escape") input.blur();
    });
  }
  edName.addEventListener("input", () => {
    customLevels[edIndex].name = edName.value;
    edSelect.options[edIndex].textContent = `${edIndex + 1}. ${edName.value || "Untitled"}`;
    saveCustomLevels();
    showEditorLevel();
  });
  edMessage.addEventListener("input", () => {
    customLevels[edIndex].message = edMessage.value;
    saveCustomLevels();
  });
  edSelect.addEventListener("change", () => {
    edIndex = Number(edSelect.value);
    showEditorLevel();
    refreshEditorFields();
    edSelect.blur();
  });
  document.getElementById("ed-new").addEventListener("click", () => {
    customLevels.push(newCustomLevel());
    edIndex = customLevels.length - 1;
    saveCustomLevels();
    showEditorLevel();
    refreshEditorFields();
  });
  document.getElementById("ed-delete").addEventListener("click", () => {
    if (!window.confirm(`Delete "${customLevels[edIndex].name}"?`)) return;
    customLevels.splice(edIndex, 1);
    if (!customLevels.length) customLevels.push(newCustomLevel());
    edIndex = Math.max(0, edIndex - 1);
    saveCustomLevels();
    showEditorLevel();
    refreshEditorFields();
  });
  document.getElementById("ed-play").addEventListener("click", playCustomLevel);
  document.getElementById("ed-menu").addEventListener("click", closeEditor);
  document.getElementById("editor-open-btn").addEventListener("click", (e) => {
    e.currentTarget.blur();
    openEditor();
  });

  // --------------------------------------------------------------------------
  // Input
  // --------------------------------------------------------------------------
  const keys = new Set();

  function pressJump(bufTime = 0.12) {
    if (state === State.TITLE) {
      openPlayPassGate();
    } else if (state === State.END) {
      startRunFromOrder();
    } else if (state === State.SCENE) {
      advanceScene();
    } else {
      jumpBuf = Math.max(jumpBuf, bufTime);
    }
  }

  window.addEventListener("keydown", (e) => {
    if (lockShown) return;

    if (state === State.EDITOR) {
      if (e.code === "Escape") closeEditor();
      return;
    }

    if (e.code === "KeyP" && (state === State.PLAY || state === State.DEAD || state === State.WON || state === State.BOSS) && !playPassOpen && !orderModalOpen && !settingsModalOpen && !musicModalOpen && !controlsModalOpen && !timerModalOpen && !shiftModalOpen) {
      e.preventDefault();
      togglePause();
      return;
    }

    if (shiftModalOpen) {
      e.preventDefault();
      if (e.code === "ArrowLeft" || e.code === "KeyA") shiftBy(-1);
      else if (e.code === "ArrowRight" || e.code === "KeyD") shiftBy(1);
      else if (e.code === "Enter") shiftGo();
      else if (e.code === "Escape" || e.code === "KeyN") closeShiftModal();
      return;
    }

    if (isAnyModalOpen()) {
      if (e.code === "Escape") {
        if (timerModalOpen) { closeTimerModal(); return; }
        if (isPaused) togglePause();
        else if (playPassOpen) closePlayPassGate();
        else if (orderModalOpen) closeOrderModal();
        else if (settingsModalOpen) closeSettings();
        else if (musicModalOpen) closeMusicSettings();
        else if (controlsModalOpen) closeControls();
        else closeTuning();
      }
      return;
    }

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    ensureAudio();
    if (e.repeat) return;
    keys.add(e.code);

    const isJump = e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW" || e.code === "KeyZ";
    if (isJump) {
      pressJump();
    } else if (e.code === "KeyG") {
      toggleHandCam();
      return;
    } else if (e.code === "KeyC") {
      gCenter = gX;
      return;
    }

    if (state === State.TITLE || state === State.END) {
      if (e.code === "Enter") {
        if (state === State.TITLE) openPlayPassGate();
        else startRunFromOrder();
      }
    } else if (state === State.SCENE || state === State.BOSS) {
      if (e.code === "Enter" && state === State.SCENE) {
        advanceScene();
      } else if (e.code === "KeyR" && state === State.BOSS) {
        startBoss(boss.num);
      } else if (e.code === "Escape") {
        state = State.TITLE;
        syncMenuChrome();
      }
    } else if (state === State.PLAY || state === State.DEAD) {
      if (e.code === "KeyR") {
        loadLevel(levelIdx, true);
        beginPlay();
      } else if (e.code === "KeyN") {
        if (levelIdx === -1) nextLevel();
        else openShiftModal();
      } else if (e.code === "Escape") {
        state = State.TITLE;
        syncMenuChrome();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
  });

  // --------------------------------------------------------------------------
  // Physics & World Update
  // --------------------------------------------------------------------------
  function isSolid(cx, cy) {
    if (cx < 0 || cx >= COLS || cy < 0) return true;
    if (cy >= ROWS) return false;
    const c = grid[cy][cx];
    return c === "#" || c === "f";
  }

  function resolveX() {
    const l = Math.floor((pos.x - PW / 2.0) / TS);
    const r = Math.floor((pos.x + PW / 2.0 - 0.01) / TS);
    const t = Math.floor((pos.y - PH) / TS);
    const b = Math.floor((pos.y - 0.01) / TS);
    for (let cy = t; cy <= b; cy++) {
      for (let cx = l; cx <= r; cx++) {
        if (isSolid(cx, cy)) {
          if (cx * TS + TS / 2.0 > pos.x) {
            pos.x = cx * TS - PW / 2.0;
          } else {
            pos.x = (cx + 1) * TS + PW / 2.0;
          }
          vel.x = 0.0;
          return;
        }
      }
    }
  }

  function resolveY(prevY) {
    const l = Math.floor((pos.x - PW / 2.0 + 0.01) / TS);
    const r = Math.floor((pos.x + PW / 2.0 - 0.01) / TS);
    const t = Math.floor((pos.y - PH) / TS);
    const b = Math.floor((pos.y - 0.01) / TS);
    for (let cy = t; cy <= b; cy++) {
      for (let cx = l; cx <= r; cx++) {
        if (isSolid(cx, cy)) {
          if (cy * TS + TS / 2.0 > pos.y - PH / 2.0) {
            pos.y = cy * TS;
            onGround = true;
          } else {
            pos.y = (cy + 1) * TS + PH;
          }
          vel.y = 0.0;
          return;
        }
      }
    }

    if (vel.y >= 0.0) {
      const pL = pos.x - PW / 2.0 + 2.0;
      const pR = pos.x + PW / 2.0 - 2.0;
      for (const e of ents) {
        if (e.type !== "plat") continue;
        if (pR > e.x && pL < e.x + e.w) {
          const prevPlatY = e.y - e.dy;
          if (prevY <= prevPlatY + 6.0 && pos.y >= e.y) {
            pos.y = e.y;
            vel.y = 0.0;
            onGround = true;
            standingPlat = e;
            return;
          }
        }
      }
    }
  }

  function updateMovingEntities(dt) {
    for (const e of ents) {
      if (e.type === "saw") {
        const prev = e.axis === "x" ? e.x : e.y;
        let next = prev + e.dir * e.speed * dt;
        if (next >= e.max) {
          next = e.max;
          e.dir = -1;
        } else if (next <= e.min) {
          next = e.min;
          e.dir = 1;
        }
        if (e.axis === "x") e.x = next;
        else e.y = next;
        e.rot += dt * 13.0 * (e.dir || 1);
      } else if (e.type === "plat") {
        const dist = Math.hypot(e.x1 - e.x0, e.y1 - e.y0);
        if (dist > 0.1) {
          const oldX = e.x;
          const oldY = e.y;
          e.t += (e.dir * e.speed * dt) / dist;
          if (e.t >= 1.0) {
            e.t = 1.0;
            e.dir = -1;
          } else if (e.t <= 0.0) {
            e.t = 0.0;
            e.dir = 1;
          }
          const eased = 0.5 - 0.5 * Math.cos(e.t * Math.PI);
          e.x = lerp(e.x0, e.x1, eased);
          e.y = lerp(e.y0, e.y1, eased);
          e.dx = e.x - oldX;
          e.dy = e.y - oldY;
        }
      }
    }
  }

  function updateCrumbleBlocks(dt, playing) {
    for (const f of crumbles.values()) {
      const ccx = f.x * TS + TS / 2.0;
      if (f.state === 0) {
        if (
          playing &&
          onGround &&
          Math.abs(f.y * TS - pos.y) < 2.0 &&
          Math.abs(ccx - pos.x) < TS / 2.0 + PW / 2.0 - 2.0
        ) {
          f.state = 1;
          f.t = CRUMBLE_DELAY;
        }
      } else if (f.state === 1) {
        f.t -= dt;
        if (Math.random() < dt * 16) {
          burst(
            { x: ccx + randRange(-10, 10), y: f.y * TS + TS },
            1,
            [[1.0, 0.65, 0.25]],
            40.0,
            280.0,
            0.35,
            3.0
          );
        }
        if (f.t <= 0.0) {
          f.state = 2;
          f.t = CRUMBLE_RESPAWN;
          grid[f.y][f.x] = ".";
          blocksDirty = true;
          playSfx("vanish");
          burst(
            { x: ccx, y: f.y * TS + 16 },
            10,
            [[0.85, 0.45, 0.2], [0.4, 0.2, 0.35]],
            130.0,
            900.0,
            0.6,
            5.5
          );
        }
      } else if (f.state === 2) {
        f.t -= dt;
        if (f.t <= 0.0) {
          const pr = { x: pos.x - PW / 2.0, y: pos.y - PH, w: PW, h: PH };
          const br = { x: f.x * TS, y: f.y * TS, w: TS, h: TS };
          if (!rectsIntersect(pr, br)) {
            f.state = 0;
            f.t = 0.0;
            grid[f.y][f.x] = "f";
            blocksDirty = true;
            playSfx("respawn");
            burst({ x: ccx, y: f.y * TS + 16 }, 6, [[1.0, 0.78, 0.35]], 60.0, -40.0, 0.35, 3.0);
          } else {
            f.t = 0.15;
          }
        }
      }
    }
  }

  function updatePlayer(dt) {
    if (standingPlat) {
      pos.x += standingPlat.dx;
      pos.y += standingPlat.dy;
    }

    let dir = 0.0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) dir -= 1.0;
    if (keys.has("ArrowRight") || keys.has("KeyD")) dir += 1.0;
    if (dir === 0.0 && gEnabled && gHand) {
      // Look ahead along the hand's velocity to cancel camera + inference delay.
      const lead = gAge < 0.08 ? clamp(gVx * GESTURE_LEAD, -0.03, 0.03) : 0.0;
      const off = gX + lead - gCenter;
      const mag = Math.abs(off);
      // Hysteresis: easier to keep moving than to start, so the zone edge doesn't flicker.
      const thr = gMoving ? gDeadzone * 0.8 : gDeadzone;
      if (mag > thr) {
        gMoving = true;
        const norm = clamp((mag - gDeadzone) / GESTURE_RAMP, 0.0, 1.0);
        dir = Math.sign(off) * (0.75 + 0.25 * norm);
      } else {
        gMoving = false;
      }
    } else {
      gMoving = false;
    }

    if (dir !== 0.0) face = dir > 0.0 ? 1 : -1;
    let acc = onGround ? ACC_G : ACC_A;
    if (dir === 0.0) acc = onGround ? FRIC_G : FRIC_A;
    vel.x = moveToward(vel.x, dir * RUN * speedMul, acc * speedMul * dt);

    jumpBuf -= dt;
    coyote -= dt;
    if (onGround) coyote = 0.11;

    // Consistent full-height jump on every tap or hold
    if (jumpBuf > 0.0 && coyote > 0.0) {
      vel.y = JUMP_V * jumpMul;
      jumpBuf = 0.0;
      coyote = 0.0;
      onGround = false;
      standingPlat = null;
      squash = { x: 0.72, y: 1.28 };
      playSfx("jump");
      burst(pos, 6, [[0.35, 0.9, 1.0, 0.8]], 75.0, 100.0, 0.3, 3.2);
    }
    vel.y = Math.min(vel.y + GRAV * dt, MAX_FALL);

    const wasGround = onGround;
    const impact = vel.y;
    const prevY = pos.y;
    pos.x += vel.x * dt;
    resolveX();
    pos.y += vel.y * dt;
    onGround = false;
    standingPlat = null;
    resolveY(prevY);

    if (onGround && !wasGround && impact > 240.0) {
      squash = { x: 1.28, y: 0.72 };
      playSfx("land");
      burst(pos, 6, [[0.85, 0.85, 1.0, 0.7]], 85.0, 100.0, 0.3, 3.2);
    }

    const sLerp = Math.min(1.0, dt * 14.0);
    squash.x = lerp(squash.x, 1.0, sLerp);
    squash.y = lerp(squash.y, 1.0, sLerp);

    if (onGround && Math.abs(vel.x) > 15.0) {
      animT += dt * Math.abs(vel.x) / RUN;
      if (Math.abs(vel.x) > 120 && Math.random() < dt * 12) {
        burst(pos, 1, [[0.55, 0.85, 1.0, 0.45]], 35.0, 20.0, 0.25, 2.5);
      }
    }
    if (pos.y > H + 40.0) {
      die("Fell into the abyss!");
    }
  }

  function rectsIntersect(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function circleHitsRect(cx, cy, rad, r) {
    const nx = clamp(cx, r.x, r.x + r.w);
    const ny = clamp(cy, r.y, r.y + r.h);
    return Math.hypot(nx - cx, ny - cy) < rad;
  }

  function checkHazards() {
    const pr = { x: pos.x - PW / 2.0 + 3.0, y: pos.y - PH + 4.0, w: PW - 6.0, h: PH - 6.0 };
    const l = clamp(Math.floor(pr.x / TS), 0, COLS - 1);
    const r = clamp(Math.floor((pr.x + pr.w) / TS), 0, COLS - 1);
    const t = clamp(Math.floor(pr.y / TS), 0, ROWS - 1);
    const b = clamp(Math.floor((pr.y + pr.h) / TS), 0, ROWS - 1);

    for (let cy = t; cy <= b; cy++) {
      for (let cx = l; cx <= r; cx++) {
        const c = grid[cy][cx];
        const px = cx * TS;
        const py = cy * TS;
        if (c === "^") {
          if (rectsIntersect(pr, { x: px + 5, y: py + 13, w: 22, h: 19 })) {
            die("");
            return;
          }
        } else if (c === "v") {
          if (rectsIntersect(pr, { x: px + 5, y: py, w: 22, h: 19 })) {
            die("");
            return;
          }
        } else if (c === "~") {
          if (rectsIntersect(pr, { x: px + 2, y: py + 8, w: 28, h: 24 })) {
            die("Melted in molten lava!");
            return;
          }
        } else if (c === "E") {
          if (rectsIntersect(pr, { x: px + 5, y: py + 2, w: 22, h: 30 })) {
            win({ x: px + 16, y: py + 16 });
            return;
          }
        } else if (c === "=") {
          if (rectsIntersect(pr, { x: px + 2, y: py + 16, w: 28, h: 16 }) && vel.y >= -50.0) {
            vel.y = SPRING_V;
            onGround = false;
            standingPlat = null;
            coyote = 0.0;
            squash = { x: 0.7, y: 1.35 };
            springAnim.set(cellKey(cx, cy), 0.32);
            playSfx("boing");
            burst({ x: px + 16, y: py + 18 }, 10, [[0.35, 0.95, 1.0], [1.0, 0.9, 0.4]], 140.0, 180.0, 0.4, 3.5);
          }
        }
      }
    }

    for (const e of ents) {
      if (e.type === "saw") {
        if (circleHitsRect(e.x, e.y, 13.0, pr)) {
          die("Sliced by a sawblade!");
          return;
        }
      }
    }
  }

  function die(msg) {
    if (state !== State.PLAY) return;
    state = State.DEAD;
    stateT = 0.0;
    deaths += 1;
    shake = 14.0;
    flash = 0.35;
    taunt = msg !== "" ? msg : taunts[Math.floor(Math.random() * taunts.length)];
    burst(
      { x: pos.x, y: pos.y - PH * 0.5 },
      52,
      [[0.3, 0.88, 1.0], [1.0, 0.75, 0.3], [0.95, 0.3, 0.4]],
      330.0,
      900.0,
      0.9,
      5.5
    );
    playSfx("die");
  }

  function win(at) {
    if (state !== State.PLAY) return;
    state = State.WON;
    stateT = 0.0;
    playSfx("win");
    burst(
      at,
      70,
      [[1, 0.85, 0.3], [1, 0.45, 0.55], [0.6, 0.92, 1.0], [1, 1, 1]],
      400.0,
      700.0,
      1.1,
      5.5
    );
  }

  // --------------------------------------------------------------------------
  // Particles & Embers
  // --------------------------------------------------------------------------
  function burst(p, n, cols, spd, grav, life, size) {
    if (gEnabled) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = randRange(0.3, 1.0) * spd;
      parts.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        l: life * randRange(0.6, 1.0),
        m: life,
        c: cols[Math.floor(Math.random() * cols.length)],
        s: size * randRange(0.6, 1.2),
        g: grav,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const pt = parts[i];
      pt.l -= dt;
      if (pt.l <= 0.0) {
        parts.splice(i, 1);
        continue;
      }
      pt.vy += pt.g * dt;
      pt.vx *= 1.0 - 1.2 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  function updateEmbers(dt) {
    for (const e of embers) {
      e.y -= e.s * dt;
      e.x += Math.sin(clock + e.ph) * 14.0 * dt;
      if (e.y < -12.0) {
        e.y = H + 12.0;
        e.x = randRange(0.0, W);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Drawing
  // --------------------------------------------------------------------------
  const PALETTES = [
    { top: [0.09, 0.04, 0.16], mid: [0.16, 0.05, 0.18], bot: [0.30, 0.06, 0.14], trim: [0.88, 0.28, 0.65], spire: [0.06, 0.02, 0.11] },
    { top: [0.12, 0.04, 0.14], mid: [0.22, 0.06, 0.14], bot: [0.38, 0.09, 0.09], trim: [1.0, 0.42, 0.25], spire: [0.08, 0.02, 0.09] },
    { top: [0.07, 0.05, 0.18], mid: [0.14, 0.07, 0.24], bot: [0.26, 0.08, 0.20], trim: [0.68, 0.42, 1.0], spire: [0.05, 0.03, 0.12] },
  ];

  function resetTf() {
    ctx.setTransform(1, 0, 0, 1, camOff.x, camOff.y);
  }

  function drawText(s, x, y, size, col, align = "left", width = -1) {
    ctx.font = `bold ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.textBaseline = "alphabetic";
    let drawX = x;
    if (align === "center") {
      ctx.textAlign = "center";
      drawX = x + (width > 0 ? width / 2.0 : 0);
    } else if (align === "right") {
      ctx.textAlign = "right";
      drawX = x + (width > 0 ? width : 0);
    } else {
      ctx.textAlign = "left";
    }
    const alpha = col[3] !== undefined ? col[3] : 1.0;
    ctx.fillStyle = rgba(0, 0, 0, alpha * 0.65);
    ctx.fillText(s, drawX + 2, y + 2);
    ctx.fillStyle = rgba(col[0], col[1], col[2], alpha);
    ctx.fillText(s, drawX, y);
  }

  // Static art is painted once to offscreen canvases and then copied each frame
  const PAD = 20; // margin so screen shake never shows an edge
  const bgCache = [];
  const blockLayer = document.createElement("canvas");
  blockLayer.width = W;
  blockLayer.height = H;
  const blockCtx = blockLayer.getContext("2d");
  let blocksDirty = true;
  let dynTiles = [];

  const doorGlowSprite = (() => {
    const c = document.createElement("canvas");
    c.width = 96;
    c.height = 96;
    const gctx = c.getContext("2d");
    const grad = gctx.createRadialGradient(48, 48, 4, 48, 48, 44);
    grad.addColorStop(0, rgba(1.0, 0.85, 0.35, 0.45));
    grad.addColorStop(1, rgba(1.0, 0.6, 0.15, 0));
    gctx.fillStyle = grad;
    gctx.beginPath();
    gctx.arc(48, 48, 44, 0, Math.PI * 2);
    gctx.fill();
    return c;
  })();

  function paintBackdrop(pal) {
    const c = document.createElement("canvas");
    c.width = W + PAD * 2;
    c.height = H + PAD * 2;
    const bctx = c.getContext("2d", { alpha: false });
    bctx.translate(PAD, PAD);
    const grad = bctx.createLinearGradient(0, -20, 0, H + 20);
    grad.addColorStop(0, rgba(pal.top[0], pal.top[1], pal.top[2]));
    grad.addColorStop(0.55, rgba(pal.mid[0], pal.mid[1], pal.mid[2]));
    grad.addColorStop(1, rgba(pal.bot[0], pal.bot[1], pal.bot[2]));
    bctx.fillStyle = grad;
    bctx.fillRect(-20, -20, W + 40, H + 40);

    const moonX = W * 0.78;
    const moonY = 148;
    const moonGlow = bctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 170);
    moonGlow.addColorStop(0, rgba(1.0, 0.35, 0.28, 0.24));
    moonGlow.addColorStop(0.5, rgba(0.8, 0.18, 0.35, 0.08));
    moonGlow.addColorStop(1, rgba(0, 0, 0, 0));
    bctx.fillStyle = moonGlow;
    bctx.beginPath();
    bctx.arc(moonX, moonY, 170, 0, Math.PI * 2);
    bctx.fill();

    bctx.fillStyle = rgba(1.0, 0.45, 0.35, 0.22);
    bctx.beginPath();
    bctx.arc(moonX, moonY, 44, 0, Math.PI * 2);
    bctx.fill();

    bctx.fillStyle = rgba(pal.spire[0], pal.spire[1], pal.spire[2], 0.52);
    for (let i = 0; i < 14; i++) {
      const x = i * 96 - 12;
      const hh = 150 + ((i * 67) % 190);
      bctx.fillRect(x, H - hh, 68, hh);
      bctx.beginPath();
      bctx.moveTo(x + 12, H - hh);
      bctx.lineTo(x + 34, H - hh - 42);
      bctx.lineTo(x + 56, H - hh);
      bctx.closePath();
      bctx.fill();

      if (i % 2 === 0) {
        bctx.fillStyle = rgba(1.0, 0.55, 0.25, 0.16);
        bctx.fillRect(x + 29, H - hh + 28, 10, 22);
        bctx.fillStyle = rgba(pal.spire[0], pal.spire[1], pal.spire[2], 0.52);
      }
    }
    return c;
  }

  function drawBg() {
    const idx = level ? level.palette % PALETTES.length : 0;
    if (!bgCache[idx]) bgCache[idx] = paintBackdrop(PALETTES[idx]);
    ctx.drawImage(bgCache[idx], -PAD, -PAD);

    // Background dots are switched off while the hand cam is running
    for (const e of gEnabled ? [] : embers) {
      const a = 0.28 + 0.24 * Math.sin(clock * 2.2 + e.ph);
      ctx.fillStyle = rgba(1.0, 0.45, 0.18, a * 0.35);
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(1.0, 0.72, 0.32, a);
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function solidVis(x, y) {
    if (x < 0 || x >= COLS || y < 0) return true;
    if (y >= ROWS) return false;
    const c = grid[y][x];
    return c === "#" || c === "f";
  }

  function drawBlock(bctx, px, py, x, y) {
    const pal = level ? PALETTES[level.palette % PALETTES.length] : PALETTES[0];
    bctx.fillStyle = rgba(0.16, 0.11, 0.25);
    bctx.fillRect(px, py, TS, TS);

    bctx.fillStyle = rgba(0.22, 0.15, 0.33, 0.65);
    bctx.fillRect(px + 1, py + 1, TS - 2, TS - 2);

    bctx.strokeStyle = rgba(0.09, 0.06, 0.15);
    bctx.lineWidth = 1.0;
    bctx.beginPath();
    bctx.moveTo(px, py + 15.5);
    bctx.lineTo(px + TS, py + 15.5);
    const vx = y % 2 === 0 ? 8.0 : 24.0;
    bctx.moveTo(px + vx, py);
    bctx.lineTo(px + vx, py + 15.5);
    bctx.moveTo(px + TS - vx, py + 15.5);
    bctx.lineTo(px + TS - vx, py + TS);
    bctx.stroke();

    if (!solidVis(x, y - 1)) {
      bctx.fillStyle = rgba(pal.trim[0], pal.trim[1], pal.trim[2], 0.92);
      bctx.fillRect(px, py, TS, 4);
      bctx.fillStyle = rgba(pal.trim[0] * 0.6, pal.trim[1] * 0.6, pal.trim[2] * 0.6, 0.8);
      bctx.fillRect(px, py + 4, TS, 2);
    }
    if (!solidVis(x, y + 1)) {
      bctx.fillStyle = rgba(0.07, 0.04, 0.12);
      bctx.fillRect(px, py + TS - 3, TS, 3);
    }
  }

  function drawCrumble(px, py, f) {
    if (f.state === 2) {
      ctx.save();
      ctx.strokeStyle = rgba(1.0, 0.68, 0.25, 0.32);
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 2, py + 2, TS - 4, TS - 4);
      ctx.restore();
      return;
    }

    let jx = 0;
    let jy = 0;
    let pulse = 0.0;
    if (f.state === 1) {
      jx = randRange(-2.0, 2.0);
      jy = randRange(-1.5, 1.5);
      pulse = 1.0 - clamp(f.t / CRUMBLE_DELAY, 0, 1);
    }

    const x = px + jx;
    const y = py + jy;
    ctx.fillStyle = rgba(0.24, 0.15, 0.22);
    ctx.fillRect(x, y, TS, TS);

    ctx.fillStyle = lerpColor([0.95, 0.58, 0.18], [1.0, 0.9, 0.45], pulse);
    ctx.fillRect(x, y, TS, 4);

    ctx.strokeStyle = lerpColor([1.0, 0.55, 0.18], [1.0, 0.95, 0.65], pulse, 0.9);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 5);
    ctx.lineTo(x + 14, y + 14);
    ctx.lineTo(x + 11, y + 24);
    ctx.moveTo(x + 14, y + 14);
    ctx.lineTo(x + 25, y + 19);
    ctx.moveTo(x + 22, y + 6);
    ctx.lineTo(x + 18, y + 12);
    ctx.stroke();

    ctx.strokeStyle = rgba(0.08, 0.04, 0.1, 0.8);
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, TS - 1, TS - 1);
  }

  const lavaGradient = ctx.createLinearGradient(0, 0, 0, TS);
  lavaGradient.addColorStop(0, rgba(1.0, 0.72, 0.2));
  lavaGradient.addColorStop(0.35, rgba(0.98, 0.32, 0.1));
  lavaGradient.addColorStop(1, rgba(0.65, 0.08, 0.05));

  function drawLava(px, py, cx) {
    ctx.fillStyle = rgba(1.0, 0.35, 0.1, 0.18);
    ctx.fillRect(px, py - 10, TS, 12);

    const wave = Math.sin(clock * 4.5 + cx * 0.9) * 2.0;
    ctx.translate(0, py);
    ctx.fillStyle = lavaGradient;
    ctx.fillRect(px, 4 + wave * 0.4, TS, TS - 4);
    ctx.translate(0, -py);

    ctx.fillStyle = rgba(1.0, 0.92, 0.45, 0.85);
    ctx.fillRect(px, py + 3 + wave * 0.5, TS, 3);
  }

  function drawSpike(px, py, dir) {
    ctx.fillStyle = rgba(1.0, 0.15, 0.25, 0.18);
    if (dir === 0) {
      ctx.fillRect(px + 1, py + 12, TS - 2, 20);
    } else {
      ctx.fillRect(px + 1, py, TS - 2, 20);
    }

    for (let k = 0; k < 2; k++) {
      const bx = px + k * 16.0;
      let p0, p1, p2, mid;
      if (dir === 0) {
        p0 = [bx + 1, py + 32];
        p1 = [bx + 15, py + 32];
        p2 = [bx + 8, py + 10];
        mid = [bx + 8, py + 32];
      } else {
        p0 = [bx + 1, py];
        p1 = [bx + 15, py];
        p2 = [bx + 8, py + 22];
        mid = [bx + 8, py];
      }

      ctx.fillStyle = rgba(0.96, 0.96, 1.0);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(mid[0], mid[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = rgba(0.66, 0.68, 0.78);
      ctx.beginPath();
      ctx.moveTo(mid[0], mid[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = rgba(1.0, 0.2, 0.3);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();
    }
  }

  function drawDoor(px, py) {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 3.5);
    const glowRad = 36 + pulse * 6;
    ctx.drawImage(doorGlowSprite, px + 16 - glowRad, py + 16 - glowRad, glowRad * 2, glowRad * 2);

    ctx.fillStyle = rgba(0.32, 0.19, 0.14);
    ctx.beginPath();
    ctx.roundRect(px + 2, py - 4, 28, 36, [12, 12, 2, 2]);
    ctx.fill();

    ctx.fillStyle = lerpColor([1.0, 0.72, 0.22], [1.0, 0.96, 0.7], pulse * 0.65);
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 1, 20, 31, [9, 9, 0, 0]);
    ctx.fill();

    ctx.fillStyle = rgba(1.0, 0.98, 0.86, 0.75 + pulse * 0.25);
    ctx.beginPath();
    ctx.ellipse(px + 16, py + 17, 5 + pulse * 1.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSpring(px, py, key) {
    const k = springAnim.get(key) || 0.0;
    const hh = 12.0 + 10.0 * (k / 0.32);
    const top = py + 30.0 - hh;

    ctx.fillStyle = rgba(0.35, 0.38, 0.5);
    ctx.fillRect(px + 3, py + 28, 26, 4);

    ctx.strokeStyle = rgba(0.85, 0.9, 1.0);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const yy = py + 28.0 - hh * (i / 6.0);
      const xx = px + (i % 2 === 0 ? 8.0 : 24.0);
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.stroke();

    ctx.fillStyle = rgba(0.25, 0.92, 1.0);
    ctx.fillRect(px + 2, top - 5, 28, 5);
    ctx.fillStyle = rgba(1.0, 1.0, 1.0, 0.65);
    ctx.fillRect(px + 4, top - 5, 24, 2);
  }

  function drawSaw(e) {
    const cx = e.x;
    const cy = e.y;

    ctx.save();
    ctx.strokeStyle = rgba(1.0, 0.28, 0.35, 0.42);
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    if (e.axis === "x") {
      ctx.moveTo(e.min, cy);
      ctx.lineTo(e.max, cy);
    } else {
      ctx.moveTo(cx, e.min);
      ctx.lineTo(cx, e.max);
    }
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(1.0, 0.35, 0.4, 0.6);
    if (e.axis === "x") {
      ctx.fillRect(e.min - 3, cy - 3, 6, 6);
      ctx.fillRect(e.max - 3, cy - 3, 6, 6);
    } else {
      ctx.fillRect(cx - 3, e.min - 3, 6, 6);
      ctx.fillRect(cx - 3, e.max - 3, 6, 6);
    }

    ctx.fillStyle = rgba(1.0, 0.2, 0.28, 0.2);
    ctx.beginPath();
    ctx.arc(cx, cy, 22.0, 0, Math.PI * 2);
    ctx.fill();

    const n = 14;
    ctx.fillStyle = rgba(0.88, 0.9, 0.96);
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = e.rot + (i * Math.PI) / n;
      const rr = i % 2 === 0 ? 16.0 : 10.5;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(1.0, 0.24, 0.34, 0.75);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = rgba(0.28, 0.08, 0.16);
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(1.0, 0.28, 0.34);
    ctx.beginPath();
    ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlatform(e) {
    ctx.save();
    ctx.strokeStyle = rgba(0.45, 0.85, 1.0, 0.32);
    ctx.lineWidth = 2.0;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(e.x0 + e.w * 0.5, e.y0 + 9);
    ctx.lineTo(e.x1 + e.w * 0.5, e.y1 + 9);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(0.16, 0.18, 0.32);
    ctx.beginPath();
    ctx.roundRect(e.x, e.y, e.w, e.h, 5);
    ctx.fill();

    ctx.fillStyle = rgba(0.35, 0.88, 1.0);
    ctx.fillRect(e.x + 2, e.y, e.w - 4, 4);

    const pulse = 0.6 + 0.4 * Math.sin(clock * 4.0);
    ctx.fillStyle = rgba(0.4, 0.92, 1.0, pulse);
    ctx.fillRect(e.x + e.w * 0.5 - 10, e.y + 8, 20, 4);

    ctx.strokeStyle = rgba(0.65, 0.9, 1.0, 0.45);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.roundRect(e.x + 0.5, e.y + 0.5, e.w - 1, e.h - 1, 5);
    ctx.stroke();
  }

  function paintBlocks() {
    blockCtx.clearRect(0, 0, W, H);
    dynTiles = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = grid[y][x];
        const px = x * TS;
        const py = y * TS;
        if (c === "#") {
          drawBlock(blockCtx, px, py, x, y);
        } else if (c === "^" || c === "v" || c === "~" || c === "E" || c === "=") {
          dynTiles.push({ x, y, c, px, py, key: cellKey(x, y) });
        }
      }
    }
    blocksDirty = false;
  }

  function drawTiles() {
    if (blocksDirty) paintBlocks();
    ctx.drawImage(blockLayer, 0, 0);
    for (let i = 0; i < dynTiles.length; i++) {
      const t = dynTiles[i];
      if (t.c === "^") drawSpike(t.px, t.py, 0);
      else if (t.c === "v") drawSpike(t.px, t.py, 1);
      else if (t.c === "~") drawLava(t.px, t.py, t.x);
      else if (t.c === "E") drawDoor(t.px, t.py);
      else if (t.c === "=") drawSpring(t.px, t.py, t.key);
    }
    for (const f of crumbles.values()) {
      drawCrumble(f.x * TS, f.y * TS, f);
    }
  }

  function drawEnts() {
    for (const e of ents) {
      if (e.type === "plat") drawPlatform(e);
    }
    for (const e of ents) {
      if (e.type === "saw") drawSaw(e);
    }
  }

  // Hooded Arcane Knight with Idle, Moving, Air animations & customizable Cloak Theme
  function drawHero(at, sc, fc, phase, moving, airborne, airVy, look) {
    const theme = look || CLOAK_THEMES[cloakIdx] || CLOAK_THEMES[0];
    ctx.setTransform(sc.x, 0, 0, sc.y, at.x + camOff.x, at.y + camOff.y);
    const f = fc;

    const idleBob = !moving && !airborne ? Math.sin(clock * 3.4) * 1.1 : 0.0;
    const runBob = moving && !airborne ? Math.abs(Math.sin(phase)) * 2.3 : 0.0;
    const lean = moving ? f * 0.14 : (airborne ? f * 0.06 : 0.0);

    if (!airborne) {
      ctx.fillStyle = rgba(0, 0, 0, 0.28);
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(0, -runBob);
    ctx.rotate(lean);

    const capeWave = moving
      ? Math.sin(phase * 1.4) * 3.5 - f * 8.0
      : (airborne ? clamp(airVy * 0.012, -5, 7) - f * 5.0 : Math.sin(clock * 4.2) * 2.2 - f * 2.5);
    const capeTailY = moving ? -10.0 : (airborne ? -12.0 + clamp(airVy * 0.01, -4, 6) : -7.0 + idleBob);
    ctx.fillStyle = rgba(theme.cloak[0], theme.cloak[1], theme.cloak[2]);
    ctx.beginPath();
    ctx.moveTo(-f * 4.0, -20.0 + idleBob);
    ctx.quadraticCurveTo(-f * 14.0, -18.0 + capeWave * 0.5, -f * 17.5 + capeWave * 0.4, capeTailY);
    ctx.lineTo(-f * 8.0, -9.0 + idleBob);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(theme.trim[0], theme.trim[1], theme.trim[2], 0.85);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-f * 4.0, -20.0 + idleBob);
    ctx.quadraticCurveTo(-f * 13.0, -18.0 + capeWave * 0.5, -f * 17.5 + capeWave * 0.4, capeTailY);
    ctx.stroke();

    ctx.fillStyle = rgba(0.14, 0.16, 0.28);
    if (airborne) {
      const tuck = airVy < 0 ? 3.5 : 1.0;
      ctx.fillRect(-7, -6 - tuck, 5.5, 6);
      ctx.fillRect(2, -5 - tuck, 5.5, 6);
    } else if (moving) {
      const stride = Math.sin(phase) * 5.0;
      const liftA = Math.max(0, Math.cos(phase)) * 3.0;
      const liftB = Math.max(0, -Math.cos(phase)) * 3.0;
      ctx.fillRect(-4 + stride, -5 - liftA, 5.5, 5 + liftA * 0.4);
      ctx.fillRect(-2 - stride, -5 - liftB, 5.5, 5 + liftB * 0.4);
    } else {
      ctx.fillRect(-7, -5, 5.5, 5);
      ctx.fillRect(1.5, -5, 5.5, 5);
    }

    ctx.fillStyle = rgba(theme.armor[0], theme.armor[1], theme.armor[2]);
    ctx.beginPath();
    ctx.roundRect(-8.5, -21 + idleBob, 17, 16, 4);
    ctx.fill();

    ctx.fillStyle = rgba(theme.visor[0], theme.visor[1], theme.visor[2], 0.9);
    ctx.fillRect(-2 + f * 1.5, -17 + idleBob, 4, 4);
    ctx.fillStyle = rgba(theme.trim[0], theme.trim[1], theme.trim[2]);
    ctx.fillRect(-8.5, -9 + idleBob, 17, 2.5);

    const armSwing = moving ? -Math.sin(phase) * 4.5 : (airborne ? -4.0 : Math.sin(clock * 3.4) * 1.2);
    ctx.fillStyle = rgba(theme.armor[0] + 0.12, theme.armor[1] + 0.14, theme.armor[2] + 0.18);
    ctx.beginPath();
    ctx.roundRect(-2 + f * 3.0 + armSwing * 0.4, -18 + idleBob + Math.abs(armSwing) * 0.2, 5, 8, 2);
    ctx.fill();

    ctx.fillStyle = rgba(theme.armor[0] - 0.04, theme.armor[1] - 0.04, theme.armor[2] - 0.06);
    ctx.beginPath();
    ctx.roundRect(-9.5, -31 + idleBob, 19, 13, 6);
    ctx.fill();

    ctx.fillStyle = rgba(theme.armor[0] + 0.14, theme.armor[1] + 0.18, theme.armor[2] + 0.24);
    ctx.beginPath();
    ctx.roundRect(-8, -30.5 + idleBob, 16, 4, 3);
    ctx.fill();

    const plumeSway = moving ? -f * 4.0 : Math.sin(clock * 4.0) * 1.5;
    ctx.fillStyle = rgba(theme.visor[0], theme.visor[1], theme.visor[2], 0.9);
    ctx.beginPath();
    ctx.moveTo(-f * 2, -30 + idleBob);
    ctx.quadraticCurveTo(-f * 7 + plumeSway, -36 + idleBob, -f * 10 + plumeSway, -32 + idleBob);
    ctx.quadraticCurveTo(-f * 5, -29 + idleBob, -f * 2, -30 + idleBob);
    ctx.fill();

    ctx.fillStyle = rgba(0.05, 0.04, 0.1);
    ctx.beginPath();
    ctx.roundRect(-6.5 + f * 1.8, -26.5 + idleBob, 13, 6.5, 2.5);
    ctx.fill();

    const blink = !moving && !airborne && (clock % 3.6) > 3.45;
    ctx.fillStyle = rgba(theme.visor[0], theme.visor[1], theme.visor[2]);
    if (blink) {
      ctx.fillRect(-4.5 + f * 2.2, -23.5 + idleBob, 3.2, 1.0);
      ctx.fillRect(1.5 + f * 2.2, -23.5 + idleBob, 3.2, 1.0);
    } else {
      ctx.beginPath();
      ctx.arc(-3.0 + f * 2.4, -23.3 + idleBob, 2.0, 0, Math.PI * 2);
      ctx.arc(3.2 + f * 2.4, -23.3 + idleBob, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    resetTf();
  }

  // Top-left telemetry block (FPS + Hand controls) shared by menu & gameplay
  function drawTopLeftInfo(startY) {
    const fpsCol = fpsValue >= 50 ? [0.45, 0.96, 0.55] : (fpsValue >= 30 ? [1.0, 0.85, 0.35] : [1.0, 0.4, 0.4]);
    drawText(`FPS: ${fpsValue}`, 14, startY, 13, fpsCol);

    let gLabel = "HAND: OFF";
    let gCol = [0.65, 0.65, 0.72];
    if (gEnabled) {
      if (gHand) {
        gLabel = gFallbackMode ? "HAND: MOTION" : `HAND: ON ${Math.round(gLatencyMs)}ms`;
        gCol = [0.35, 0.95, 0.45];
      } else {
        gLabel = "HAND: SHOW HAND";
        gCol = [1.0, 0.58, 0.4];
      }
    }
    drawText(gLabel, 14, startY + 19, 13, gCol);

    const barX = 14.0;
    const barY = startY + 26.0;
    const barW = 104.0;
    ctx.fillStyle = rgba(0, 0, 0, 0.58);
    ctx.fillRect(barX, barY, barW, 6);
    ctx.strokeStyle = rgba(1, 1, 1, 0.38);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(barX + barW * 0.5, barY - 1);
    ctx.lineTo(barX + barW * 0.5, barY + 7);
    ctx.stroke();

    if (gEnabled && gHand) {
      const normOff = clamp((gX - gCenter) / (gDeadzone + GESTURE_RAMP), -1.0, 1.0);
      const mx = barX + barW * 0.5 + normOff * (barW * 0.5 - 3.0);
      ctx.fillStyle = rgba(gCol[0], gCol[1], gCol[2]);
      ctx.fillRect(mx - 2.0, barY - 1.0, 4.0, 8.0);
    }

    ctx.fillStyle = (gEnabled && gHand && gPalm)
      ? rgba(0.35, 0.95, 0.45)
      : rgba(0.38, 0.38, 0.45, 0.65);
    ctx.beginPath();
    ctx.arc(barX + barW + 12.0, barY + 3.0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHud() {
    ctx.fillStyle = rgba(0.04, 0.02, 0.08, 0.78);
    ctx.fillRect(0, 0, W, 34);
    ctx.fillStyle = rgba(1.0, 0.25, 0.38, 0.35);
    ctx.fillRect(0, 33, W, 1);

    const custom = levelIdx === -1;
    const queueLabel = custom
      ? "MY LEVEL"
      : isDefaultOrder()
      ? `LEVEL ${levelIdx + 1}/${LEVEL_COUNT}`
      : `LEVEL ${levelIdx + 1} (${orderPos + 1}/${levelOrder.length})`;
    drawText(`${queueLabel}  -  ${level.name}`, 14, 23, 16, [1, 0.84, 0.88]);

    const pipCount = custom ? 0 : levelOrder.length;
    const pipStep = pipCount <= 12 ? 15 : 11;
    const pipW = pipCount <= 12 ? 10 : 8;
    const pipStartX = 355;
    for (let i = 0; i < pipCount; i++) {
      const px = pipStartX + i * pipStep;
      if (px > 590) break;
      if (i < orderPos) ctx.fillStyle = rgba(0.35, 0.95, 0.55);
      else if (i === orderPos) ctx.fillStyle = rgba(1.0, 0.82, 0.3);
      else ctx.fillStyle = rgba(1, 1, 1, 0.2);
      ctx.fillRect(px, 13, pipW, 8);
    }

    const remaining = Math.max(0.0, TIME_LIMIT - limitTime);
    const timeCol = remaining <= 60.0 ? [1, 0.4, 0.4] : [0.92, 0.92, 1.0];
    drawText(fmtTime(Math.ceil(remaining)), 0, 23, 16, timeCol, "center", W);
    drawText(`DEATHS: ${deaths}`, 0, 23, 16, [1, 0.48, 0.54], "right", W - 120.0);

    // Top-left FPS & Hand Control Telemetry
    drawTopLeftInfo(52);

    // Bigger Top Hint Banner for instructional level callouts
    if (level.tips && level.tips.length > 0 && state === State.PLAY) {
      const tipText = level.tips[0];
      ctx.font = 'bold 22px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const tw = Math.min(820, Math.max(420, ctx.measureText(tipText).width + 48));
      const tx = W * 0.5 - tw * 0.5;
      ctx.fillStyle = rgba(0.08, 0.04, 0.14, 0.82);
      ctx.beginPath();
      ctx.roundRect(tx, 48, tw, 44, 10);
      ctx.fill();
      ctx.strokeStyle = rgba(1.0, 0.78, 0.28, 0.55);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawText(tipText, 0, 77, 22, [1.0, 0.92, 0.62], "center", W);
    }

    if (bannerT > 0.0 && state === State.PLAY) {
      const a = Math.min(clamp(bannerT / 0.6, 0.0, 1.0), clamp((2.4 - bannerT) / 0.3, 0.0, 1.0));
      ctx.fillStyle = rgba(0.05, 0.02, 0.1, 0.72 * a);
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - 310, 118, 620, 132, 14);
      ctx.fill();
      ctx.strokeStyle = rgba(1.0, 0.4, 0.5, 0.35 * a);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const bannerHeading = levelIdx === -1
        ? "MY LEVEL"
        : isDefaultOrder()
        ? `LEVEL ${levelIdx + 1} OF ${LEVEL_COUNT}`
        : `LEVEL ${levelIdx + 1}  (${orderPos + 1} OF ${levelOrder.length})`;
      drawText(bannerHeading, 0, 148, 22, [1, 0.62, 0.62, a], "center", W);
      drawText(level.name, 0, 198, 50, [1, 1, 1, a], "center", W);
      drawText(level.sub, 0, 232, 21, [0.92, 0.82, 1, a], "center", W);
    }

    if (state === State.DEAD) {
      const a2 = clamp(stateT * 6.0, 0.0, 1.0);
      drawText(taunt, 0, H / 2.0 - 40.0, 40, [1, 0.85, 0.85, a2], "center", W);
    }
  }

  function drawGame() {
    drawTiles();
    drawEnts();
    drawLevelTexts();
    if (state === State.PLAY) {
      drawHero(
        pos,
        { x: squash.x * PLAYER_SCALE, y: squash.y * PLAYER_SCALE },
        face,
        animT * 18.0,
        onGround && Math.abs(vel.x) > 30.0,
        !onGround,
        vel.y
      );
    }
    resetTf();
    for (const pt of parts) {
      const baseA = pt.c[3] !== undefined ? pt.c[3] : 1.0;
      const a = baseA * clamp(pt.l / pt.m, 0.0, 1.0);
      ctx.fillStyle = rgba(pt.c[0], pt.c[1], pt.c[2], a);
      ctx.fillRect(pt.x - pt.s / 2.0, pt.y - pt.s / 2.0, pt.s, pt.s);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawHud();
  }

  function drawTitle() {
    // Glowing obsidian showcase pedestal under hero in center of main menu
    const pedX = W / 2.0;
    const pedY = 536.0;
    const glowGrad = ctx.createRadialGradient(pedX, pedY - 35, 10, pedX, pedY - 35, 150);
    glowGrad.addColorStop(0, rgba(0.45, 0.85, 1.0, 0.18));
    glowGrad.addColorStop(1, rgba(0, 0, 0, 0));
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(pedX, pedY - 35, 150, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(0.14, 0.08, 0.24, 0.9);
    ctx.beginPath();
    ctx.roundRect(pedX - 96, pedY, 192, 22, 8);
    ctx.fill();
    ctx.fillStyle = rgba(0.88, 0.28, 0.65, 0.9);
    ctx.fillRect(pedX - 94, pedY, 188, 4);

    drawHero(
      { x: pedX, y: pedY },
      { x: 3.4, y: 3.4 },
      1,
      clock * 8.0,
      false,
      false,
      0
    );

    resetTf();
    drawTopLeftInfo(22);
  }

  function drawEnd() {
    drawText("VICTORY!", 0, 210, 98, [1.0, 0.85, 0.3], "center", W);
    const sub = rescued
      ? "You rescued your brother!"
      : isDefaultOrder()
      ? "All 20 rooms escaped!"
      : `Completed custom order: ${levelOrder.map((i) => i + 1).join(" → ")}`;
    drawText(sub, 0, 270, 24, [0.92, 0.84, 1.0], "center", W);
    drawText(`Deaths: ${deaths}     Time: ${fmtTime(totalTime)}`, 0, 380, 36, [1, 1, 1], "center", W);
    if (clock % 1.2 < 0.85) {
      drawText("Press SPACE to play again (or ESC for Main Menu)", 0, 520, 26, [1, 1, 1], "center", W);
    }
    drawTopLeftInfo(22);
  }

  function render() {
    camOff = { x: 0, y: 0 };
    if (shake > 0.0) {
      camOff = { x: randRange(-1.0, 1.0) * shake, y: randRange(-1.0, 1.0) * shake };
    }
    resetTf();
    drawBg();
    if (state === State.TITLE) {
      drawTitle();
    } else if (state === State.END) {
      drawEnd();
    } else if (state === State.EDITOR) {
      drawEditor();
    } else if (state === State.BOSS || state === State.SCENE) {
      if (blocksDirty) paintBlocks();
      if (state === State.BOSS) drawBoss();
      else drawScene();
    } else {
      drawGame();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (flash > 0.0) {
      ctx.fillStyle = rgba(1, 0.9, 0.9, flash);
      ctx.fillRect(0, 0, W, H);
    }
    let fa = 0.0;
    if (state === State.WON) {
      fa = clamp(stateT / 0.8, 0.0, 1.0);
    } else if (fadeIn > 0.0) {
      fa = fadeIn;
    }
    if (fa > 0.0) {
      ctx.fillStyle = rgba(0, 0, 0, fa);
      ctx.fillRect(0, 0, W, H);
    }
  }

  // --------------------------------------------------------------------------
  // Main loop (targets smooth 60+ FPS with no artificial cap)
  // --------------------------------------------------------------------------
  let lastTs = performance.now();

  function tick(ts) {
    const rawDt = (ts - lastTs) / 1000.0;
    lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0), 1.0 / 30.0);

    // Rolling FPS calculation
    fpsFrames += 1;
    fpsTimer += rawDt;
    if (fpsTimer >= 0.4) {
      fpsValue = Math.round(fpsFrames / fpsTimer);
      fpsFrames = 0;
      fpsTimer = 0.0;
    }

    pollGesture(dt);
    clock += dt;

    if (!isPaused) {
      updateEmbers(dt);
      updateParticles(dt);
      shake = Math.max(0.0, shake - dt * 30.0);
      flash = Math.max(0.0, flash - dt * 1.5);
      bannerT = Math.max(0.0, bannerT - dt);
      fadeIn = Math.max(0.0, fadeIn - dt * 2.5);

      for (const [k, v] of springAnim.entries()) {
        const nv = Math.max(0.0, v - dt);
        if (nv === 0.0) springAnim.delete(k);
        else springAnim.set(k, nv);
      }

      if (!isAnyModalOpen()) {
        // Timer only runs in normal levels; it is frozen during boss fights and cutscenes.
        if (state === State.PLAY || state === State.DEAD || state === State.WON) {
          if (limitTime < TIME_LIMIT) limitTime = Math.min(TIME_LIMIT, limitTime + dt);
          if (Math.abs(limitTime - savedLimitTime) >= 1.0) saveSessionTime();
          // If time ran out right before a boss fight, let the boss + animation finish first.
          const bossNext = state === State.WON && (levelIdx === 9 || levelIdx === LEVEL_COUNT - 1);
          if (limitTime >= TIME_LIMIT && !bossNext) {
            lockGame();
          }
        }
        if (!isLocked) {
          if (state === State.PLAY) {
            levelTime += dt;
            totalTime += dt;
            updateMovingEntities(dt);
            updatePlayer(dt);
            updateCrumbleBlocks(dt, true);
            if (state === State.PLAY) {
              checkHazards();
            }
          } else if (state === State.DEAD) {
            stateT += dt;
            updateMovingEntities(dt);
            updateCrumbleBlocks(dt, false);
            if (stateT > 0.85) {
              loadLevel(levelIdx, true);
              beginPlay();
            }
          } else if (state === State.BOSS) {
            updateBoss(dt);
          } else if (state === State.SCENE) {
            updateScene(dt);
          } else if (state === State.WON) {
            stateT += dt;
            if (stateT >= 0.9) {
              nextLevel();
            }
          }
        }
      }
    }

    if (state === State.TITLE) {
      menuTimeSummary.textContent = fmtTime(Math.ceil(Math.max(0.0, TIME_LIMIT - limitTime)));
    }

    render();
    requestAnimationFrame(tick);
  }

  // Don't lose the last second of play time on tab close / reload
  window.addEventListener("pagehide", saveSessionTime);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) saveSessionTime();
  });

  // Init
  for (let i = 0; i < 24; i++) {
    embers.push({
      x: randRange(0.0, W),
      y: randRange(0.0, H),
      s: randRange(14.0, 44.0),
      r: randRange(1.2, 2.8),
      ph: Math.random() * Math.PI * 2,
    });
  }
  loadLevel(levelOrder[0]);
  state = State.TITLE;
  syncMenuChrome();
  if (isLocked) {
    lockGame();
  }
  requestAnimationFrame(tick);
})();
