const SFX = (() => {
  const ALIASES = {
    playerHurt: "hurt",
    poison: "hurt",
    explosion: "bang"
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
    smoke: 0.58,
    vine_boom: 0.72,
    trombone: 0.55,
    shatter: 0.6,
    honk: 0.58,
    cash: 0.55
  };

  const SYNTH_BACKUPS = new Set(["vine_boom", "trombone", "shatter", "honk", "cash"]);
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
  let godMode = false;
  let dryBus = null;
  let wetBus = null;
  let reverbNode = null;
  let reverbFilter = null;
  let outComp = null;

  function makeImpulseResponse(c, seconds = 2.6, decay = 2.8) {
    const len = Math.max(1, Math.floor(c.sampleRate * seconds));
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return buf;
  }

  let wetDelay = null;
  let wetHighpass = null;

  function ensureAudioBuses(c) {
    if (dryBus) return;
    dryBus = c.createGain();
    dryBus.gain.value = 1;
    dryBus.connect(c.destination);

    wetDelay = c.createDelay(0.1);
    wetDelay.delayTime.value = 0.016;

    wetHighpass = c.createBiquadFilter();
    wetHighpass.type = "highpass";
    wetHighpass.frequency.value = 200;

    reverbNode = c.createConvolver();
    reverbNode.buffer = makeImpulseResponse(c, 1.45, 3.2);

    reverbFilter = c.createBiquadFilter();
    reverbFilter.type = "lowpass";
    reverbFilter.frequency.value = 2600;

    outComp = c.createDynamicsCompressor();
    outComp.threshold.value = -14;
    outComp.knee.value = 12;
    outComp.ratio.value = 4;
    outComp.attack.value = 0.003;
    outComp.release.value = 0.12;

    wetBus = c.createGain();
    wetBus.gain.value = godMode ? 0.48 : 0;

    wetDelay.connect(wetHighpass);
    wetHighpass.connect(reverbNode);
    reverbNode.connect(reverbFilter);
    reverbFilter.connect(outComp);
    outComp.connect(wetBus);
    wetBus.connect(c.destination);
  }

  function routeOut(c, node) {
    ensureAudioBuses(c);
    node.connect(dryBus);
    if (godMode && wetDelay) {
      node.connect(wetDelay);
    }
  }

  function applyGodBusMix() {
    if (!ctx || !wetBus || !dryBus) return;
    const t = ctx.currentTime;
    dryBus.gain.setTargetAtTime(1, t, 0.015);
    wetBus.gain.setTargetAtTime(godMode ? 0.48 : 0, t, 0.03);
  }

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
        if (playAfter && SYNTH_BACKUPS.has(name)) playSynth(name);
      });
  }

  function playBuffer(name) {
    const c = getCtx();
    const buf = buffers[name];
    if (!c || !buf || masterVolume <= 0) return;
    const src = c.createBufferSource();
    src.buffer = buf;
    if (godMode && (name === "bang" || name === "vine_boom" || name === "shatter" || name === "lose")) {
      src.playbackRate.value = 0.94;
    }
    const gain = c.createGain();
    const baseVol = VOLUMES[name] !== undefined ? VOLUMES[name] : 0.6;
    gain.gain.value = scaledGain(baseVol);
    src.connect(gain);
    routeOut(c, gain);
    src.start(0, trimOffsets[name] || 0);
  }

  function playNoiseBurst(c, duration, peak, lpFreq = 1800, hpFreq = 0) {
    const sampleCount = Math.max(1, Math.floor(c.sampleRate * duration));
    const buf = c.createBuffer(1, sampleCount, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 1.4);
    const src = c.createBufferSource();
    src.buffer = buf;
    let node = src;
    if (lpFreq > 0) {
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = lpFreq;
      node.connect(lp);
      node = lp;
    }
    if (hpFreq > 0) {
      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = hpFreq;
      node.connect(hp);
      node = hp;
    }
    const g = c.createGain();
    g.gain.setValueAtTime(peak, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
    node.connect(g);
    routeOut(c, g);
    src.start(c.currentTime);
  }

  function playSynth(name) {
    const c = getCtx();
    if (!c || masterVolume <= 0) return;
    const now = c.currentTime;

    if (name === "ping") {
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
      routeOut(c, gain);
      osc.start(now);
      osc.stop(now + 0.15);
      return;
    }

    if (name === "vine_boom") {
      const peak = scaledGain(0.85);
      if (peak <= 0) return;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.42);
      g.gain.setValueAtTime(peak, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      osc.connect(g);
      routeOut(c, g);
      osc.start(now);
      osc.stop(now + 0.54);
      playNoiseBurst(c, 0.18, peak * 0.4, 320);
      return;
    }

    if (name === "trombone") {
      const peak = scaledGain(0.42);
      if (peak <= 0) return;
      const notes = [293.66, 277.18, 261.63, 246.94];
      notes.forEach((freq, i) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        const t = now + i * 0.17;
        const dur = i === 3 ? 0.36 : 0.15;
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, t);
        if (i === 3) osc.frequency.linearRampToValueAtTime(freq * 0.88, t + dur);
        const filt = c.createBiquadFilter();
        filt.type = "lowpass";
        filt.frequency.value = 900;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(filt);
        filt.connect(g);
        routeOut(c, g);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
      return;
    }

    if (name === "honk") {
      const peak = scaledGain(0.46);
      if (peak <= 0) return;
      [340, 515].forEach((f) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.linearRampToValueAtTime(f * 0.9, now + 0.19);
        const bp = c.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1100;
        bp.Q.value = 2.2;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peak * 0.65, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
        osc.connect(bp);
        bp.connect(g);
        routeOut(c, g);
        osc.start(now);
        osc.stop(now + 0.22);
      });
      return;
    }

    if (name === "shatter") {
      const peak = scaledGain(0.55);
      if (peak <= 0) return;
      playNoiseBurst(c, 0.22, peak * 0.8, 6000, 1400);
      [1900, 2600, 3400].forEach((f, idx) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        const t = now + idx * 0.025;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(peak * 0.35, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        osc.connect(g);
        routeOut(c, g);
        osc.start(t);
        osc.stop(t + 0.13);
      });
      return;
    }

    if (name === "cash") {
      const peak = scaledGain(0.45);
      if (peak <= 0) return;
      [1318.5, 1760].forEach((f, idx) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        const t = now + idx * 0.07;
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(peak, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(g);
        routeOut(c, g);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }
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
          if (shouldPlay && SYNTH_BACKUPS.has(name)) playSynth(name);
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
    ensureAudioBuses(c);
    SOUND_NAMES.forEach((name) => {
      if (rawBytes[name]) decodeOne(name, false);
    });
  }

  window.addEventListener("pointerdown", unlockAll, { once: true });
  window.addEventListener("keydown", unlockAll, { once: true });
  setTimeout(pumpSoundQueue, 1500);

  return {
    setVolume(v) {
      const n = Number(v);
      if (!Number.isNaN(n)) masterVolume = Math.max(0, Math.min(1, n));
    },

    getVolume() {
      return masterVolume;
    },

    setGodMode(active) {
      const next = Boolean(active);
      if (next === godMode) return;
      godMode = next;
      applyGodBusMix();
    },

    isGodMode() {
      return godMode;
    },

    play(rawName) {
      if (masterVolume <= 0) return;
      if (rawName === "ping") {
        playSynth("ping");
        return;
      }

      let name = ALIASES[rawName] || rawName;
      if (missing.has(name) && FALLBACKS[name]) name = FALLBACKS[name];
      if (!name || missing.has(name)) {
        if (SYNTH_BACKUPS.has(name)) playSynth(name);
        return;
      }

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