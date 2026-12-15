const SFX = (() => {
  const ALIASES = {
    playerHurt: "hurt",
    poison: "hurt"
  };

  const FALLBACKS = {
    coin: "snatch",
    gulp: "heal",
    smoke: "block"
  };

  const OUTPUT_SCALE = 0.52;

  const VOLUMES = {
    card: 0.5,
    hit: 0.62,
    hurt: 0.62,
    block: 0.58,
    click: 0.58,
    bang: 0.72,
    reload: 0.58,
    yeet: 0.62,
    stun: 0.62,
    heal: 0.55,
    tape: 0.62,
    snatch: 0.62,
    win: 0.62,
    lose: 0.68,
    coin: 0.58,
    gulp: 0.58,
    smoke: 0.58
  };

  const SOUND_NAMES = Object.keys(VOLUMES);
  const rawBytes = {};
  const buffers = {};
  const trimOffsets = {};
  const fetching = new Set();
  const playOnFetch = new Set();
  const decoding = new Set();
  const missing = new Set();
  const htmlFallback = {};
  const preloadQueue = [...SOUND_NAMES];
  let activeFetches = 0;
  let ctx = null;
  let masterVolume = 0.5;

  function scaledGain(baseVol) {
    if (masterVolume <= 0) return 0;
    const curved = Math.pow(masterVolume, 2);
    return Math.max(0, Math.min(1, baseVol * curved * OUTPUT_SCALE));
  }

  function getCtx() {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      ctx = new Ctx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function findTrimOffset(audioBuffer) {
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
    const len = ch0.length;
    const threshold = 0.015;
    let firstIdx = 0;

    for (let i = 0; i < len; i++) {
      const amp = ch1 ? Math.max(Math.abs(ch0[i]), Math.abs(ch1[i])) : Math.abs(ch0[i]);
      if (amp >= threshold) {
        firstIdx = i;
        break;
      }
    }

    const offsetSec = Math.max(0, firstIdx / audioBuffer.sampleRate - 0.005);
    if (offsetSec >= audioBuffer.duration - 0.05) return 0;
    return offsetSec;
  }

  function decodeOne(name, playAfter = false) {
    if (buffers[name] || decoding.has(name) || !rawBytes[name]) return;
    const c = getCtx();
    if (!c) return;

    decoding.add(name);
    const copy = rawBytes[name].slice(0);
    delete rawBytes[name];

    c.decodeAudioData(copy)
      .then((buf) => {
        buffers[name] = buf;
        trimOffsets[name] = findTrimOffset(buf);
        decoding.delete(name);
        if (playAfter) playBuffer(name);
      })
      .catch(() => {
        decoding.delete(name);
        missing.add(name);
      });
  }

  function playBuffer(name) {
    const c = getCtx();
    const buf = buffers[name];
    if (!c || !buf || masterVolume <= 0) return;

    const src = c.createBufferSource();
    src.buffer = buf;

    const gain = c.createGain();
    const baseVol = VOLUMES[name] !== undefined ? VOLUMES[name] : 0.6;
    gain.gain.value = scaledGain(baseVol);

    src.connect(gain);
    gain.connect(c.destination);
    src.start(0, trimOffsets[name] || 0);
  }

  function playSynthPing() {
    const c = getCtx();
    if (!c || masterVolume <= 0) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    const peak = scaledGain(0.36);
    if (peak <= 0) return;

    const pitch = 0.95 + Math.random() * 0.16;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(880 * pitch, now);
    osc.frequency.setValueAtTime(1240 * pitch, now + 0.05);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  function initHtmlFallback(name, playAfter = false) {
    const a = new Audio(`sounds/${name}.mp3`);
    a.preload = "auto";
    a.volume = VOLUMES[name] !== undefined ? VOLUMES[name] : 0.6;
    a.onerror = () => {
      missing.add(name);
      delete htmlFallback[name];
    };
    htmlFallback[name] = a;
    if (playAfter && masterVolume > 0) {
      const clone = a.cloneNode(true);
      clone.volume = scaledGain(a.volume);
      clone.play().catch(() => {});
    }
  }

  function fetchSound(name, wantPlay = false) {
    if (wantPlay) playOnFetch.add(name);
    if (buffers[name] || rawBytes[name] || fetching.has(name) || missing.has(name)) return;

    const qIdx = preloadQueue.indexOf(name);
    if (qIdx !== -1) preloadQueue.splice(qIdx, 1);

    fetching.add(name);
    activeFetches += 1;

    fetch(`sounds/${name}.mp3`)
      .then((res) => {
        if (!res.ok) throw new Error("missing");
        return res.arrayBuffer();
      })
      .then((ab) => {
        fetching.delete(name);
        activeFetches = Math.max(0, activeFetches - 1);
        rawBytes[name] = ab;
        const shouldPlay = playOnFetch.has(name);
        playOnFetch.delete(name);
        if (ctx || shouldPlay) decodeOne(name, shouldPlay);
        pumpSoundQueue();
      })
      .catch(() => {
        fetching.delete(name);
        activeFetches = Math.max(0, activeFetches - 1);
        const shouldPlay = playOnFetch.has(name);
        playOnFetch.delete(name);
        if (location.protocol === "file:") {
          initHtmlFallback(name, shouldPlay);
        } else {
          missing.add(name);
        }
        pumpSoundQueue();
      });
  }

  function pumpSoundQueue() {
    while (activeFetches < 2 && preloadQueue.length > 0) {
      const next = preloadQueue.shift();
      fetchSound(next, false);
    }
  }

  function unlockAll() {
    const c = getCtx();
    if (!c) return;
    SOUND_NAMES.forEach((name) => {
      if (rawBytes[name]) decodeOne(name, false);
    });
  }

  window.addEventListener("pointerdown", unlockAll, { once: true });
  window.addEventListener("keydown", unlockAll, { once: true });
  setTimeout(pumpSoundQueue, 350);

  return {
    setVolume(v) {
      const n = Number(v);
      if (!Number.isNaN(n)) {
        masterVolume = Math.max(0, Math.min(1, n));
      }
    },

    getVolume() {
      return masterVolume;
    },

    play(rawName) {
      if (masterVolume <= 0) return;
      if (rawName === "ping") {
        playSynthPing();
        return;
      }
      let name = ALIASES[rawName] || rawName;
      if (missing.has(name) && FALLBACKS[name]) {
        name = FALLBACKS[name];
      }
      if (!name || missing.has(name)) return;

      if (buffers[name]) {
        playBuffer(name);
        return;
      }

      if (rawBytes[name]) {
        decodeOne(name, true);
        return;
      }

      if (htmlFallback[name]) {
        const clone = htmlFallback[name].cloneNode(true);
        clone.volume = scaledGain(htmlFallback[name].volume);
        clone.play().catch(() => {});
        return;
      }

      fetchSound(name, true);
    }
  };
})();