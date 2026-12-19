const resolvedImages = new Map();
const pendingImageCallbacks = new Map();
const missingImages = new Set();

const DEATH_STAMPS = ["COOKED!", "RATIO'D!", "EVICTED!", "BANNED!", "L + BOZO!", "REKT!"];

let runGen = 0;
let sfxEnabled = true;
let sfxVolume = 0.5;
try {
  const savedVol = localStorage.getItem("goofdeck_sfx_vol");
  if (savedVol !== null && !Number.isNaN(Number(savedVol))) {
    sfxVolume = Math.max(0, Math.min(1, Number(savedVol)));
    if (sfxVolume === 0) sfxEnabled = false;
  }
} catch (e) {}

const state = {
  players: [],
  activePlayerIdx: 0,
  wave: 1,
  fightsWon: 0,
  nodeType: "fight",
  nodeRisk: "normal",
  isMerchantFight: false,
  isGunsmithFight: false,
  merchantDefeated: false,
  merchantGrudge: {},
  gunsmithDefeated: false,
  gunsmithGrudge: {},
  foughtSuperBoss: false,
  merchantRevived: 0,
  gunsmithRevived: 0,
  stageAnomaly: "none",
  merchantParticipants: null,
  merchantSpectators: {},
  lastEventId: null,
  lastRelicEligible: null,
  endlessMode: false,
  onTitleScreen: false,
  stageMap: null,
  enemies: [],
  targetEnemyIdx: 0,
  battleLog: "your turn",
  runMemory: null,
  pendingClassPick: null,
  pendingTape: null,
  pendingAllyPick: null,
  pendingRelicPick: null,
  pendingReward: null,
  pendingPath: null,
  pendingShop: null,
  pendingGunsmith: null,
  pendingGunPick: null,
  pendingCampfire: null,
  pendingEvent: null,
  pendingVictory: null,
  lastRelicsGained: [],
  gameOver: null,
  modalMode: null,
  mapPeekOpen: false,
  mapMinimized: false,
  busy: false
};

const els = {
  screenFx: document.getElementById("screen-fx"),
  titleScreen: document.getElementById("title-screen"),
  waveCorner: document.getElementById("wave-corner"),
  waveActTag: document.getElementById("wave-act-tag"),
  fxBurstLayer: document.getElementById("fx-burst-layer"),
  gameContainer: document.getElementById("game-container"),
  floatLayer: document.getElementById("float-layer"),
  enemiesRow: document.getElementById("enemies-row"),
  arenaNode: document.getElementById("arena-node"),
  relicsBar: document.getElementById("relics-bar"),
  remoteHoverBar: document.getElementById("remote-hover-bar"),
  partyBar: document.getElementById("party-bar"),
  playerAvatarBox: document.getElementById("player-avatar-box"),
  playerAvatarFace: document.getElementById("player-avatar-face"),
  playerClassName: document.getElementById("player-class-name"),
  playerPassiveTip: document.getElementById("player-passive-tip"),
  activePlayerTag: document.getElementById("active-player-tag"),
  waveNum: document.getElementById("wave-num"),
  playerHpFill: document.getElementById("player-hp-fill"),
  playerHpText: document.getElementById("player-hp-text"),
  playerBlock: document.getElementById("player-block"),
  playerBux: document.getElementById("player-bux"),
  playerStatuses: document.getElementById("player-statuses"),
  drawPileBtn: document.getElementById("draw-pile-btn"),
  discardPileBtn: document.getElementById("discard-pile-btn"),
  deckBtn: document.getElementById("deck-btn"),
  mapBtn: document.getElementById("map-btn"),
  hudMenuBtn: document.getElementById("hud-menu-btn"),
  hudMenuPop: document.getElementById("hud-menu-pop"),
  menuTitleBtn: document.getElementById("menu-title-btn"),
  dexBtn: document.getElementById("dex-btn"),
  settingsBtn: document.getElementById("settings-btn"),
  devBtn: document.getElementById("dev-btn"),
  reconnectBtn: document.getElementById("reconnect-btn"),
  onlineBtn: document.getElementById("online-btn"),
  effectBanner: document.getElementById("effect-banner"),
  battleLog: document.getElementById("battle-log"),
  drawCount: document.getElementById("draw-count"),
  discardCount: document.getElementById("discard-count"),
  deckCount: document.getElementById("deck-count"),
  energyNum: document.getElementById("energy-num"),
  maxEnergyNum: document.getElementById("max-energy-num"),
  endTurnBtn: document.getElementById("end-turn-btn"),
  handScroll: document.getElementById("hand-scroll"),
  hand: document.getElementById("hand"),
  modalOverlay: document.getElementById("modal-overlay"),
  modalTitle: document.getElementById("modal-title"),
  modalSubtitle: document.getElementById("modal-subtitle"),
  modalCustom: document.getElementById("modal-custom"),
  modalCards: document.getElementById("modal-cards"),
  modalActions: document.getElementById("modal-actions"),
  mapOverlay: document.getElementById("map-overlay"),
  mapTitle: document.getElementById("map-title"),
  mapSubtitle: document.getElementById("map-subtitle"),
  mapContent: document.getElementById("map-content"),
  mapActions: document.getElementById("map-actions"),
  floatingCardTip: document.getElementById("floating-card-tip"),
  pingLayer: document.getElementById("ping-layer")
};

if (typeof SFX !== "undefined" && SFX.setVolume) SFX.setVolume(sfxVolume);

let activeVisibleLoads = 0;
let activeBgLoads = 0;
const activeLoaders = new Map();
const pendingImageFails = new Map();
const bgPreloadQueue = [];

function fmtBigNum(n) {
  const num = Number(n) || 0;
  const abs = Math.abs(num);
  const fmt = (val, suf) => `${(val).toFixed(1).replace(/\.0$/, "")}${suf}`;
  if (abs >= 1e21) return num.toExponential(1);
  if (abs >= 1e18) return fmt(num / 1e18, "Qi");
  if (abs >= 1e15) return fmt(num / 1e15, "Qa");
  if (abs >= 1e12) return fmt(num / 1e12, "T");
  if (abs >= 1e9) return fmt(num / 1e9, "B");
  if (abs >= 1e6) return fmt(num / 1e6, "M");
  if (abs >= 1e4) return fmt(num / 1e3, "K");
  return String(num);
}

function toWebpPath(imgPath) {
  if (!imgPath) return "";
  let p = imgPath.trim();
  if (p.startsWith("images_webp/")) p = "webp/" + p.slice(12);
  else if (p.startsWith("images/")) p = "webp/" + p.slice(7);
  if (p.toLowerCase().endsWith(".png")) p = p.slice(0, -4) + ".webp";
  return p;
}

function tryLoadOptionalArt(imgPath, onReady) {
  loadArt(imgPath, onReady, false);
}

function loadArt(rawPath, onReady, isBg = false, onFail = null) {
  const imgPath = toWebpPath(rawPath);
  if (!imgPath || missingImages.has(imgPath)) {
    if (onFail) onFail();
    return;
  }
  if (resolvedImages.has(imgPath)) {
    if (onReady) onReady(resolvedImages.get(imgPath));
    return;
  }
  if (pendingImageCallbacks.has(imgPath)) {
    if (onReady) pendingImageCallbacks.get(imgPath).push(onReady);
    if (onFail) {
      if (!pendingImageFails.has(imgPath)) pendingImageFails.set(imgPath, []);
      pendingImageFails.get(imgPath).push(onFail);
    }
    return;
  }

  pendingImageCallbacks.set(imgPath, onReady ? [onReady] : []);
  if (onFail) pendingImageFails.set(imgPath, [onFail]);

  const countedAsBg = isBg;
  if (countedAsBg) activeBgLoads += 1;
  else activeVisibleLoads += 1;

  const cleanupSlot = () => {
    activeLoaders.delete(imgPath);
    if (countedAsBg) activeBgLoads = Math.max(0, activeBgLoads - 1);
    else activeVisibleLoads = Math.max(0, activeVisibleLoads - 1);
  };

  const finishSuccess = (workingUrl) => {
    cleanupSlot();
    resolvedImages.set(imgPath, workingUrl);
    const cbs = pendingImageCallbacks.get(imgPath) || [];
    pendingImageCallbacks.delete(imgPath);
    pendingImageFails.delete(imgPath);
    cbs.forEach((fn) => fn(workingUrl));
    pumpPreloadQueue();
  };

  const finishFail = () => {
    cleanupSlot();
    missingImages.add(imgPath);
    const failCbs = pendingImageFails.get(imgPath) || [];
    pendingImageCallbacks.delete(imgPath);
    pendingImageFails.delete(imgPath);
    failCbs.forEach((fn) => fn());
    pumpPreloadQueue();
  };

  let settled = false;
  const fallbackImageLoad = () => {
    const loader = new Image();
    activeLoaders.set(imgPath, loader);
    if (!countedAsBg) loader.fetchPriority = "high";
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      loader.onload = null;
      loader.onerror = null;
      finishFail();
    }, 4000);
    loader.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      finishSuccess(imgPath);
    };
    loader.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      finishFail();
    };
    loader.src = imgPath;
  };

  if (location.protocol === "file:" || typeof fetch !== "function" || typeof URL === "undefined" || !URL.createObjectURL) {
    fallbackImageLoad();
    return;
  }

  activeLoaders.set(imgPath, true);
  fetch(imgPath)
    .then((res) => {
      if (!res.ok) throw new Error("missing");
      return res.blob();
    })
    .then((blob) => {
      if (settled) return;
      settled = true;
      const blobUrl = URL.createObjectURL(blob);
      finishSuccess(blobUrl);
    })
    .catch((err) => {
      if (settled) return;
      if (err && err.message === "missing") {
        settled = true;
        finishFail();
      } else {
        fallbackImageLoad();
      }
    });
}

function pumpPreloadQueue() {
  const maxBg = 2;
  if (activeVisibleLoads > 0) return;
  while (activeBgLoads < maxBg && bgPreloadQueue.length > 0) {
    const nextPath = bgPreloadQueue.shift();
    if (!resolvedImages.has(nextPath) && !missingImages.has(nextPath) && !pendingImageCallbacks.has(nextPath)) {
      loadArt(nextPath, null, true);
    }
  }
}

function queueBgArt(rawPath, urgent = false) {
  const path = toWebpPath(rawPath);
  if (!path || resolvedImages.has(path) || missingImages.has(path)) return;
  const idx = bgPreloadQueue.indexOf(path);
  if (idx !== -1) {
    if (!urgent) return;
    bgPreloadQueue.splice(idx, 1);
  }
  if (urgent) bgPreloadQueue.unshift(path);
  else bgPreloadQueue.push(path);
}

function priorityPreloadForBattle() {
  const p = viewedPlayer();
  if (p) {
    if (p.hasGun) queueBgArt(CARD_LIBRARY.gun.getImage(p), true);
    [...(p.hand || []), ...(p.masterDeck || [])].forEach((c) => {
      const def = CARD_LIBRARY[c.id];
      if (def && def.image) queueBgArt(def.image, true);
    });
  }
  (state.enemies || []).forEach((e) => {
    if (e.image) queueBgArt(e.image, true);
  });
  pumpPreloadQueue();
}

function preloadAllArt() {
  queueBgArt("webp/coin.webp");
  queueBgArt("webp/bg_stage1.webp");
  queueBgArt("webp/merchant.webp");
  queueBgArt("webp/campfire.webp");
  queueBgArt("webp/forge.webp");
  queueBgArt("webp/event.webp");
  queueBgArt("webp/bg_map.webp");
  queueBgArt("webp/gun_0.webp");
  queueBgArt("webp/gun_1.webp");
  setTimeout(pumpPreloadQueue, 1800);
}

function applyArenaTheme() {
  const body = document.body;
  body.classList.remove("theme-act1", "theme-act2", "theme-act3", "theme-act4", "theme-act5", "theme-act6", "theme-shop", "theme-campfire", "theme-event");
  const act = getActInfo(state.wave);

  let bgPath = act.bgImage;
  let themeCls = act.themeClass;

  if (state.onTitleScreen) {
    themeCls = "theme-act1";
  } else if (state.pendingGunsmith || state.isGunsmithFight) {
    themeCls = "theme-campfire";
    bgPath = "webp/forge.webp";
  } else if (state.pendingShop || state.isMerchantFight) {
    themeCls = "theme-shop";
    bgPath = "webp/bg_shop.webp";
  } else if (state.pendingCampfire) {
    themeCls = "theme-campfire";
    bgPath = "webp/bg_campfire.webp";
  } else if (state.pendingEvent) {
    themeCls = "theme-event";
  }

  body.classList.add(themeCls);
  body.classList.toggle("on-title-screen", Boolean(state.onTitleScreen));
  if (els.waveCorner) {
    els.waveCorner.classList.toggle("hidden", Boolean(state.onTitleScreen || state.pendingClassPick));
  }
  if (els.waveActTag) {
    els.waveActTag.textContent = state.isMerchantFight ? "COLES BOSS FIGHT" : `STAGE ${act.act} • ${act.name}`;
  }
  const threatTag = document.getElementById("wave-threat-tag");
  if (threatTag) {
    const threat = typeof getPartyThreatBonus === "function" ? getPartyThreatBonus() : 0;
    const risk = state.nodeRisk || "normal";
    const showRisk = !state.isMerchantFight && !state.onTitleScreen && !state.pendingClassPick && (risk === "easy" || risk === "hard");
    const show = !state.onTitleScreen && !state.pendingClassPick && (threat > 0 || showRisk);
    threatTag.classList.toggle("hidden", !show);
    threatTag.classList.toggle("wc-risk-easy", showRisk && risk === "easy");
    threatTag.classList.toggle("wc-risk-hard", showRisk && risk === "hard");
    const parts = [];
    const anom = state.stageAnomaly && STAGE_ANOMALIES && STAGE_ANOMALIES[state.stageAnomaly];
    if (showRisk) parts.push(`${risk.toUpperCase()} ROUTE`);
    if (threat > 0) parts.push(`THREAT +${threat}`);
    if (anom && anom.label && !state.onTitleScreen && !state.pendingClassPick) parts.push(anom.label);
    threatTag.classList.toggle("hidden", parts.length === 0);
    threatTag.textContent = parts.join(" • ");
    threatTag.title = anom && anom.desc ? `${anom.label}: ${anom.desc}` : "";
  }

  const bgKey = `${themeCls}|${bgPath || ""}`;
  if (body.dataset.stageBgKey !== bgKey) {
    body.dataset.stageBgKey = bgKey;
    if (!bgPath) {
      body.style.removeProperty("--stage-bg-img");
      body.classList.remove("has-stage-bg");
    } else {
      const cached = resolvedImages.get(toWebpPath(bgPath));
      if (cached) {
        body.style.setProperty("--stage-bg-img", `url("${cached}")`);
        body.classList.add("has-stage-bg");
      } else {
        body.style.removeProperty("--stage-bg-img");
        body.classList.remove("has-stage-bg");
        loadArt(bgPath, (url) => {
          if (body.dataset.stageBgKey === bgKey) {
            body.style.setProperty("--stage-bg-img", `url("${url}")`);
            body.classList.add("has-stage-bg");
          }
        });
      }
    }
  }
}

function closeHudMenu() {
  if (els.hudMenuPop) els.hudMenuPop.classList.add("hidden");
}

const SUPPORT_CARD_IDS = new Set([
  "bandaids",
  "tap_water",
  "ice_pack",
  "mystery_kebab",
  "pizza_slice",
  "toilet_paper",
  "giveteam_toilet_paper_pack",
  "lunchbox",
  "giveteammate_heal_potion",
  "ultra_comfy_bed",
  "british_tea",
  "adrenaline",
  "drink",
  "giveteammate_energy_drink",
  "shield",
  "smoke_grenade",
  "trash_lid",
  "vodka",
  "giveteam_6pack_vodka",
  "sunscreen",
  "fire_extinguisher",
  "bunnings_snag",
  "holy_water"
]);

let ambientDialogStarted = false;
let lastCardHoverReactTs = 0;
let lastCardHoverUid = null;
let lastEnemyHoverReactTs = 0;
let lastEnemyHoverIdx = -1;
let lastEndTurnHoverTs = 0;
let lastThrowGunHoverTs = 0;
let lastSpeakerUid = null;
let allyDiedThisPlay = false;
let pendingSurrenderResolver = null;
let dialogueLockUntil = 0;
let currentActionMeta = null;
let historyEntryCounter = 1;

function createRunMemory() {
  return {
    killedHistory: [],
    killedTypeCounts: {},
    sparedHistory: [],
    fledHistory: [],
    bossesDefeated: [],
    cardsPlayedCounts: {},
    cardsDrawnCounts: {},
    supportHistory: [],
    beefHistory: [],
    shopNotes: [],
    campfireNotes: [],
    eventNotes: []
  };
}

function createWaveMemory() {
  return {
    alliesKilled: 0,
    deadNames: [],
    killRecords: [],
    playedHistory: [],
    playedByPlayer: {},
    drawnByPlayer: {},
    drawnCounts: {},
    playerStats: {},
    enemyActions: [],
    gunShotsFired: 0,
    emptyClicks: 0,
    maxSingleHit: 0,
    totalDmgDealt: 0,
    totalBlockGained: 0,
    totalCardsPlayed: 0,
    totalCardsDrawn: 0,
    drawnHistory: [],
    cardCounts: {},
    lastCardName: "",
    lastCardCount: 0,
    healEvents: [],
    beefPairs: [],
    playerHealedEnemies: 0,
    nukesUsed: 0,
    stunsLanded: 0,
    poisonsLanded: 0,
    oilsLanded: 0,
    snatchAttempts: 0,
    snatchSuccesses: 0,
    bossModeTriggered: false,
    relicsTriggered: []
  };
}

function createReputation() {
  return {
    kills: 0,
    nukeKills: 0,
    gunKills: 0,
    slapKills: 0,
    merchantKills: 0,
    gunsmithKills: 0,
    satanKills: 0,
    godKills: 0,
    spared: 0,
    fled: 0,
    healedEnemies: 0,
    blockedEnemies: 0,
    healedAllies: 0,
    blockedAllies: 0,
    totalHpHealed: 0,
    totalBlkGiven: 0,
    bossesKilled: 0,
    elitesKilled: 0,
    totalDmgDealt: 0,
    cardsPlayedTotal: 0,
    killedByType: {}
  };
}

function isPlayerBossBarEligible(pl) {
  return Boolean(
    pl &&
      !pl.disconnected &&
      pl.hp > 0 &&
      (pl.maxHp >= 75 ||
        pl.hp >= 75 ||
        pl.hp + (pl.block || 0) >= 95 ||
        (pl.relics && pl.relics.length >= 10))
  );
}

function getGlobalBossBarPlayer() {
  const me = viewedPlayer();
  if (isPlayerBossBarEligible(me)) return me;
  return state.players.find((pl) => isPlayerBossBarEligible(pl)) || null;
}

function getPlayerRepTitle(p) {
  const rep = state.reputation || createReputation();
  const pl = p || viewedPlayer() || state.players[0];
  const w = state.wave || 1;
  const gKills = rep.godKills || 0;
  const sKills = rep.satanKills || 0;
  const gsKills = rep.gunsmithKills || 0;
  const mKills = rep.merchantKills || 0;
  const hasBossBar1k = Boolean(pl && isPlayerBossBarEligible(pl) && (pl.maxHp || 0) >= 1000);
  if (hasBossBar1k && w >= 1000 && gKills >= 3 && sKills >= 1 && gsKills >= 3 && mKills >= 3) {
    return "god.";
  }
  if (w >= 1000) return "MILLENNIUM ANOMALY";
  if (w >= 500) return "TIME BREAKER";
  if (w >= 200) return "ETERNAL ANOMALY";
  if (gKills >= 1 && sKills >= 1) return "USURPER OF CREATION";
  if (gKills >= 1) return "GODSLAYER";
  if (sKills >= 1 && gsKills >= 1) return "HELLFORGE EMPEROR";
  if (gsKills >= 1 && mKills >= 1) return "RETAIL & FORGE TYRANT";
  if (gsKills >= 1) return "GUNSMITH SLAYER";
  if (sKills >= 1) return "HELL'S NEW MANAGER";
  if (mKills >= 1) return "MERCHANT SLAYER";
  if (w >= 100) return "CENTURY MENACE";
  if (w >= 71) return "BEYOND HEAVEN WALKER";
  if (w >= 36) return "AFTERLIFE VETERAN";
  if (w >= 29) return "HEAVEN CRASHER";
  if (w >= 22) return "HELLWALKER";
  if (isPlayerBossBarEligible(pl)) return "WALKING BOSS";
  if ((rep.bossesKilled || 0) >= 1 && (rep.kills || 0) >= 6) return "BOSS SLAYER";
  if ((rep.slapKills || 0) >= 3) return "SLAP MASTER";
  if ((rep.nukeKills || 0) >= 4) return "WAR CRIMINAL";
  if ((rep.gunKills || 0) >= 5) return "TRIGGER HAPPY";
  if ((rep.kills || 0) >= 12) return "SERIAL MENACE";
  if (pl && (pl.relics || []).length >= 10) return "RELIC MONSTER";
  if (pl && pl.bux >= 200) return "BILLIONAIRE";
  if ((rep.spared || 0) >= 2 && (rep.kills || 0) <= Math.max(4, (rep.spared || 0) * 2)) return "MERCIFUL SAINT";
  if ((rep.healedEnemies || 0) >= 2) return "PLAYING WITH FOOD";
  if (pl && (pl.masterDeck || []).length >= 22) return "TAX TARGET";
  if ((rep.kills || 0) >= 3) return "LOCAL MENACE";
  return "NOBODY";
}

function pushHistoryEntry(entry) {
  if (!Array.isArray(state.chatLog)) state.chatLog = [];
  const last = state.chatLog[state.chatLog.length - 1];
  if (last && last.kind === entry.kind && last.actor === entry.actor && last.text === entry.text) return;
  state.chatLog.push({ _hid: historyEntryCounter++, ...entry });
  if (state.chatLog.length > 50) state.chatLog.shift();
  renderHistoryLog();
}

function renderHistoryLog() {
  const box = document.getElementById("history-log");
  const list = document.getElementById("history-list");
  if (!box || !list) return;

  const shouldHide =
    Boolean(state.onTitleScreen) ||
    Boolean(state.pendingClassPick) ||
    !Array.isArray(state.chatLog) ||
    state.chatLog.length === 0;
  box.classList.toggle("hidden", shouldHide);
  if (shouldHide) return;

  const first = state.chatLog[0];
  const last = state.chatLog[state.chatLog.length - 1];
  const firstId = String(first ? first._hid || first.text : "");
  const lastId = Number(last && last._hid ? last._hid : 0);
  const key = `${state.chatLog.length}|${firstId}|${lastId || (last ? last.text : "")}`;
  if (list.dataset.renderKey === key) return;
  const userHovering = box.matches(":hover");
  const prevFirstId = list.dataset.firstHid || "";
  const prevLastHid = Number(list.dataset.lastHid || 0);
  const canAppend = prevFirstId === firstId && prevLastHid > 0 && lastId >= prevLastHid && list.children.length > 0;
  list.dataset.renderKey = key;
  list.dataset.firstHid = firstId;
  list.dataset.lastHid = String(lastId);

  const entriesToRender = canAppend
    ? state.chatLog.filter((en) => (en._hid || 0) > prevLastHid)
    : state.chatLog;
  if (!canAppend) list.innerHTML = "";
  const pRef = viewedPlayer() || state.players[0];

  entriesToRender.forEach((entry) => {
    if (entry.kind === "wave") {
      const div = document.createElement("div");
      div.className = "hl-wave";
      div.textContent = entry.text;
      list.appendChild(div);
      return;
    }

    const row = document.createElement("div");
    row.className = `hl-row hl-${entry.kind || "sys"}`;

    const icon = document.createElement("div");
    icon.className = "hl-icon";

    const fillIconEl = (el, url, altTxt) => {
      const im = document.createElement("img");
      im.decoding = "sync";
      im.alt = altTxt;
      im.src = url;
      el.textContent = "";
      el.appendChild(im);
    };
    const backfillIcons = (artKey, url, altTxt) => {
      list.querySelectorAll(".hl-icon").forEach((el) => {
        if (el.dataset.artKey === artKey) fillIconEl(el, url, altTxt);
      });
    };
    if (entry.cardId && CARD_LIBRARY[entry.cardId]) {
      const def = CARD_LIBRARY[entry.cardId];
      icon.textContent = def.fallbackEmoji || "🃏";
      const imgPath = def.getImage && pRef ? def.getImage(pRef) : def.image;
      if (imgPath) {
        const key = toWebpPath(imgPath);
        icon.dataset.artKey = key;
        if (resolvedImages.has(key)) fillIconEl(icon, resolvedImages.get(key), def.name);
        else loadArt(imgPath, (url) => backfillIcons(key, url, def.name));
      }
    } else if (entry.enemyType && ENEMY_TYPES[entry.enemyType]) {
      const et = ENEMY_TYPES[entry.enemyType];
      icon.textContent = (et.emoji || "💀").slice(0, 2);
      const key = toWebpPath(et.image);
      icon.dataset.artKey = key;
      if (resolvedImages.has(key)) {
        fillIconEl(icon, resolvedImages.get(key), et.name || et.id);
      } else {
        loadArt(et.image, (url) => backfillIcons(key, url, et.name || et.id), false, () => {
          if (et.fallbackImage) loadArt(et.fallbackImage, (url) => backfillIcons(key, url, et.name || et.id));
        });
      }
    } else {
      icon.textContent = entry.kind === "dialog" ? "💬" : entry.kind === "player" ? "⚡" : "•";
    }

    const body = document.createElement("div");
    body.className = "hl-body";
    if (entry.actor) {
      const actSpan = document.createElement("span");
      actSpan.className = "hl-actor";
      actSpan.textContent = `${entry.actor}: `;
      body.appendChild(actSpan);
    }
    const txtSpan = document.createElement("span");
    txtSpan.textContent = entry.text;
    body.appendChild(txtSpan);

    row.appendChild(icon);
    row.appendChild(body);
    list.appendChild(row);
  });

  if (!userHovering) {
    list.scrollTop = list.scrollHeight;
  }
}

function triggerWalkingBossReaction(bossP) {
  if (!state.waveMemory) state.waveMemory = createWaveMemory();
  state.waveMemory.bossModeTriggered = true;
  const inBattle =
    !state.onTitleScreen &&
    !state.pendingClassPick &&
    !state.pendingPath &&
    !state.pendingShop &&
    !state.pendingGunsmith &&
    !state.pendingCampfire &&
    !state.pendingEvent &&
    livingEnemies().length > 0;
  if (!inBattle) return;

  playSfx("vine_boom", false);
  showBanner(`${bossP.name.toUpperCase()} IS A BOSS!!`, "banner-bang", false);
  if (net.mode === "client") return;
  const isLitGod = getPlayerRepTitle(bossP) === "god.";
  livingEnemies().forEach((en) => {
    if (en.typeId === "boss_merchant" || en.typeId === "boss_gunsmith") return;
    if (en.typeId === "boss_god") {
      if (isLitGod && ENEMY_REACTIONS.literalGodByType && ENEMY_REACTIONS.literalGodByType.boss_god) {
        setEnemyDialog(en, ENEMY_REACTIONS.literalGodByType.boss_god, true, getDialogueCtx(bossP, en), true);
      }
      return;
    }
    const pool = isLitGod && typeof window.pickLiteralGodPool === "function"
      ? window.pickLiteralGodPool(bossP, en, REPUTATION_REACTIONS.literalGod)
      : [...EXTRA_DIALOGUE.gameplayEvents.bossBarActivated, ...REPUTATION_REACTIONS.bossHp];
    setEnemyDialog(en, pool, true, getDialogueCtx(bossP, en), true);
  });
}

function updateBossHpBar(viewedP) {
  const bossEl = document.getElementById("player-boss-hp");
  const enemyBossEl = document.getElementById("enemy-boss-hp");
  const hudHp = document.getElementById("hud-hp-box");
  const inNode = Boolean(
    state.onTitleScreen || state.pendingClassPick || state.pendingPath || state.pendingShop || state.pendingGunsmith || state.pendingCampfire || state.pendingEvent
  );

  const bossP = !state.onTitleScreen && !state.pendingClassPick ? getGlobalBossBarPlayer() : null;
  const moveMineUp = Boolean(bossP && viewedP && bossP === viewedP);

  const merchBoss = !inNode ? state.enemies.find((e) => e.hp > 0 && (e.typeId === "boss_merchant" || e.typeId === "boss_gunsmith")) : null;

  if (hudHp) hudHp.classList.toggle("hidden", moveMineUp);

  if (bossEl) {
    bossEl.classList.toggle("hidden", !bossP);
    bossEl.classList.toggle("pbh-teammate", Boolean(bossP && !moveMineUp));
    document.documentElement.style.setProperty("--pbh-offset", bossP ? (getPlayerRepTitle(bossP) === "god." ? "78px" : "66px") : "12px");
    if (bossP) {
      const titleEl = document.getElementById("pbh-title");
      const fillEl = document.getElementById("pbh-fill");
      const textEl = document.getElementById("pbh-text");
      const blkEl = document.getElementById("pbh-blk");
      const cls = CLASS_LIBRARY[bossP.classId || "goofball"] || CLASS_LIBRARY.goofball;
      const repTitle = getPlayerRepTitle(bossP);
      const isLiteralGod = repTitle === "god.";
      bossEl.classList.toggle("pbh-literal-god", isLiteralGod);
      if (titleEl) {
        titleEl.textContent = isLiteralGod
          ? "god."
          : `${bossP.name.toUpperCase()}, ${cls.name.toUpperCase()} • ${repTitle}`;
      }
      if (fillEl) fillEl.style.width = `${Math.max(0, Math.min(100, (bossP.hp / Math.max(1, bossP.maxHp)) * 100))}%`;
      if (textEl) textEl.textContent = `${bossP.hp} / ${bossP.maxHp}`;
      if (blkEl) {
        blkEl.classList.toggle("hidden", !(bossP.block > 0));
        blkEl.textContent = `BLK ${bossP.block}`;
      }
      if (state.waveMemory && !state.waveMemory.bossModeTriggered) {
        triggerWalkingBossReaction(bossP);
      }
    }
  }

  if (enemyBossEl) {
    enemyBossEl.classList.toggle("hidden", !merchBoss);
    enemyBossEl.classList.toggle("below-player-boss", Boolean(merchBoss && bossP));
    if (merchBoss) {
      const eTitle = document.getElementById("ebh-title");
      const eFill = document.getElementById("ebh-fill");
      const eText = document.getElementById("ebh-text");
      const eBlk = document.getElementById("ebh-blk");
      const isGs = merchBoss.typeId === "boss_gunsmith";
      enemyBossEl.classList.toggle("ebh-gunsmith", isGs);
      if (isGs) {
        if (eTitle) eTitle.textContent = `THE GUNSMITH • LV ${merchBoss.level || 1} • MAG [${merchBoss.magNormal || 0}N/${merchBoss.magBlue || 0}B] • 2X ATK`;
      } else {
        const blueTag = merchBoss.gunBluePos > 0 ? " BLUE!" : "";
        if (eTitle) eTitle.textContent = `THE COLES MERCHANT • LV ${merchBoss.level || 1} • GUN [${merchBoss.gunBullets || 0}/6${blueTag}] • ∞ AMMO`;
      }
      if (eFill) eFill.style.width = `${Math.max(0, Math.min(100, (merchBoss.hp / Math.max(1, merchBoss.maxHp)) * 100))}%`;
      if (eText) eText.textContent = `${merchBoss.hp.toLocaleString()} / ${merchBoss.maxHp.toLocaleString()}`;
      if (eBlk) {
        eBlk.classList.toggle("hidden", !(merchBoss.block > 0));
        eBlk.textContent = `BLK ${merchBoss.block}`;
      }
    }
  }

  if (els.battleLog) {
    const both = Boolean(bossP && merchBoss);
    const single = Boolean(bossP || merchBoss) && !both;
    els.battleLog.classList.toggle("under-boss-hp", single);
    els.battleLog.classList.toggle("under-both-boss-hp", both);
  }
}

function ensureRunMemory() {
  if (!state.runMemory) state.runMemory = createRunMemory();
  if (!state.runMemory.killedHistory) state.runMemory.killedHistory = [];
  if (!state.runMemory.killedTypeCounts) state.runMemory.killedTypeCounts = {};
  if (!state.runMemory.sparedHistory) state.runMemory.sparedHistory = [];
  if (!state.runMemory.fledHistory) state.runMemory.fledHistory = [];
  if (!state.runMemory.bossesDefeated) state.runMemory.bossesDefeated = [];
  if (!state.runMemory.cardsPlayedCounts) state.runMemory.cardsPlayedCounts = {};
  if (!state.runMemory.cardsDrawnCounts) state.runMemory.cardsDrawnCounts = {};
  if (!state.runMemory.supportHistory) state.runMemory.supportHistory = [];
  if (!state.runMemory.beefHistory) state.runMemory.beefHistory = [];
  if (!state.runMemory.shopNotes) state.runMemory.shopNotes = [];
  if (!state.runMemory.campfireNotes) state.runMemory.campfireNotes = [];
  if (!state.runMemory.eventNotes) state.runMemory.eventNotes = [];
  return state.runMemory;
}

function ensureReputation() {
  if (!state.reputation) state.reputation = createReputation();
  if (!state.reputation.killedByType) state.reputation.killedByType = {};
  return state.reputation;
}

function ensureWaveMemory() {
  if (!state.waveMemory) state.waveMemory = createWaveMemory();
  if (!state.waveMemory.deadNames) state.waveMemory.deadNames = [];
  if (!state.waveMemory.killRecords) state.waveMemory.killRecords = [];
  if (!state.waveMemory.playedHistory) state.waveMemory.playedHistory = [];
  if (!state.waveMemory.playedByPlayer) state.waveMemory.playedByPlayer = {};
  if (!state.waveMemory.drawnByPlayer) state.waveMemory.drawnByPlayer = {};
  if (!state.waveMemory.drawnCounts) state.waveMemory.drawnCounts = {};
  if (!state.waveMemory.playerStats) state.waveMemory.playerStats = {};
  if (!state.waveMemory.enemyActions) state.waveMemory.enemyActions = [];
  if (!state.waveMemory.drawnHistory) state.waveMemory.drawnHistory = [];
  if (!state.waveMemory.cardCounts) state.waveMemory.cardCounts = {};
  if (!state.waveMemory.healEvents) state.waveMemory.healEvents = [];
  if (!state.waveMemory.beefPairs) state.waveMemory.beefPairs = [];
  if (!state.waveMemory.relicsTriggered) state.waveMemory.relicsTriggered = [];
  return state.waveMemory;
}

function recordPlayerWaveAction(p, kind, detail = {}) {
  if (!p) return;
  if (!state.waveMemory) state.waveMemory = createWaveMemory();
  if (!state.runMemory) state.runMemory = createRunMemory();
  if (!state.waveMemory.playerStats) state.waveMemory.playerStats = {};
  if (!state.waveMemory.playerStats[p.name]) {
    state.waveMemory.playerStats[p.name] = {
      cardsPlayed: 0,
      dmgDealt: 0,
      healsGiven: 0,
      blocksGiven: 0,
      kills: 0,
      lastCard: ""
    };
  }
  const ps = state.waveMemory.playerStats[p.name];
  if (kind === "card") {
    const cName = detail.cardName || detail.cardId || "";
    ps.cardsPlayed += 1;
    ps.lastCard = cName;
    if (!Array.isArray(state.waveMemory.playedHistory)) state.waveMemory.playedHistory = [];
    state.waveMemory.playedHistory.push({
      actor: p.name,
      cardId: detail.cardId,
      cardName: cName,
      targetName: detail.targetName || ""
    });
    if (state.waveMemory.playedHistory.length > 40) state.waveMemory.playedHistory.shift();
    if (!state.waveMemory.playedByPlayer) state.waveMemory.playedByPlayer = {};
    if (!state.waveMemory.playedByPlayer[p.name]) state.waveMemory.playedByPlayer[p.name] = {};
    state.waveMemory.playedByPlayer[p.name][cName] = (state.waveMemory.playedByPlayer[p.name][cName] || 0) + 1;
    if (!state.runMemory.cardsPlayedCounts) state.runMemory.cardsPlayedCounts = {};
    state.runMemory.cardsPlayedCounts[cName] = (state.runMemory.cardsPlayedCounts[cName] || 0) + 1;
    if (!state.reputation) state.reputation = createReputation();
    state.reputation.cardsPlayedTotal = (state.reputation.cardsPlayedTotal || 0) + 1;
  } else if (kind === "dmg") {
    const amt = detail.amount || 0;
    ps.dmgDealt += amt;
    state.waveMemory.totalDmgDealt = (state.waveMemory.totalDmgDealt || 0) + amt;
    if (state.reputation) state.reputation.totalDmgDealt = (state.reputation.totalDmgDealt || 0) + amt;
  } else if (kind === "heal") {
    ps.healsGiven += 1;
  } else if (kind === "block") {
    ps.blocksGiven = (ps.blocksGiven || 0) + 1;
  } else if (kind === "kill") {
    ps.kills += 1;
  }
}

function recordSupportEvent(actorName, targetName, targetSide, kind, cardName, amount) {
  if (!actorName || !targetName || !amount) return;
  if (!state.waveMemory) state.waveMemory = createWaveMemory();
  if (!state.runMemory) state.runMemory = createRunMemory();
  if (!state.reputation) state.reputation = createReputation();
  if (!Array.isArray(state.waveMemory.healEvents)) state.waveMemory.healEvents = [];
  if (!Array.isArray(state.runMemory.supportHistory)) state.runMemory.supportHistory = [];

  const ev = {
    wave: state.wave,
    healer: actorName,
    ally: targetName,
    targetSide: targetSide || "ally",
    kind: kind || "HP",
    card: cardName || "healing",
    amount
  };
  state.waveMemory.healEvents.push(ev);
  if (state.waveMemory.healEvents.length > 25) state.waveMemory.healEvents.shift();
  state.runMemory.supportHistory.push(ev);
  if (state.runMemory.supportHistory.length > 50) state.runMemory.supportHistory.shift();

  if (kind === "BLK") {
    state.waveMemory.totalBlockGained = (state.waveMemory.totalBlockGained || 0) + amount;
    state.reputation.totalBlkGiven = (state.reputation.totalBlkGiven || 0) + amount;
    if (targetSide === "enemy") state.reputation.blockedEnemies = (state.reputation.blockedEnemies || 0) + 1;
    else state.reputation.blockedAllies = (state.reputation.blockedAllies || 0) + 1;
  } else {
    state.reputation.totalHpHealed = (state.reputation.totalHpHealed || 0) + amount;
    if (targetSide === "enemy") state.reputation.healedEnemies = (state.reputation.healedEnemies || 0) + 1;
    else state.reputation.healedAllies = (state.reputation.healedAllies || 0) + 1;
  }
}

function recordWaveHealEvent(healer, ally, cardName, amount) {
  if (!healer || !ally) return;
  const side = healer === ally ? "self" : "ally";
  recordSupportEvent(healer.name, ally.name, side, "HP", cardName || "healing", amount || 0);
  recordPlayerWaveAction(healer, "heal");
}

function recordEnemyAction(enemy, actionText, targetName = "", extra = {}) {
  if (!enemy || !actionText) return;
  if (!state.waveMemory) state.waveMemory = createWaveMemory();
  if (!Array.isArray(state.waveMemory.enemyActions)) state.waveMemory.enemyActions = [];
  const tmpl = ENEMY_TYPES[enemy.typeId] || {};
  state.waveMemory.enemyActions.push({
    enemyName: tmpl.name || enemy.typeId,
    enemyType: enemy.typeId,
    action: actionText,
    targetName,
    ...extra
  });
  if (state.waveMemory.enemyActions.length > 35) state.waveMemory.enemyActions.shift();
}

function recordRelicTrigger(relicId, p = null, reactChance = 0.45) {
  if (!relicId) return;
  if (!state.waveMemory) state.waveMemory = createWaveMemory();
  if (!state.waveMemory.relicsTriggered.includes(relicId)) {
    state.waveMemory.relicsTriggered.push(relicId);
  }
  if (Date.now() < dialogueLockUntil) return;
  if (Math.random() > reactChance) return;
  const alive = livingEnemies().filter((e) => e.statuses.stunned <= 0);
  if (alive.length === 0) return;
  const speaker = pickNextSpeaker(alive);
  const bq = ENEMY_REACTIONS.bossRelicQuips;
  let lines = null;
  if (speaker.typeId === "boss_gunsmith" && bq && bq.boss_gunsmith) {
    lines = bq.boss_gunsmith[relicId] || bq.boss_gunsmith.default;
  } else if (speaker.typeId === "boss_merchant" && bq && bq.boss_merchant) {
    lines = bq.boss_merchant[relicId] || bq.boss_merchant.default;
  } else if (speaker.rank === "boss" && bq && bq.genericBoss) {
    lines = bq.genericBoss;
  } else {
    lines = ENEMY_REACTIONS.relicComments[relicId];
  }
  if (!lines) return;
  setEnemyDialog(speaker, lines, true, getDialogueCtx(p || displayedPlayer(), speaker), true);
}

function updateEnemyDialogDom(enemy) {
  const idx = state.enemies.indexOf(enemy);
  if (idx < 0 || !els.enemiesRow) return;
  const unit = els.enemiesRow.children[idx];
  if (!unit) return;
  const dEl = unit.querySelector(".enemy-dialog");
  if (dEl) dEl.textContent = `"${enemy.dialog}"`;
}

function broadcastEnemyDialogUpdate(enemy, logEntry = null) {
  if (net.mode !== "host" || !enemy) return;
  const idx = state.enemies.indexOf(enemy);
  if (idx < 0) return;
  broadcastToClients({
    type: "enemyDialogs",
    updates: [
      {
        idx,
        dialog: enemy.dialog,
        _lastDialog: enemy._lastDialog || null,
        _dialogLockUntil: enemy._dialogLockUntil || 0
      }
    ],
    logEntries: logEntry ? [logEntry] : []
  });
}

function applyRemoteEnemyDialogs(data) {
  if (!data || !Array.isArray(data.updates)) return;
  data.updates.forEach((u) => {
    const en = state.enemies[u.idx];
    if (!en) return;
    en.dialog = u.dialog;
    if (u._lastDialog !== undefined) en._lastDialog = u._lastDialog;
    if (u._dialogLockUntil !== undefined) {
      en._dialogLockUntil = u._dialogLockUntil;
      if (u._dialogLockUntil > dialogueLockUntil) dialogueLockUntil = u._dialogLockUntil;
    }
    updateEnemyDialogDom(en);
  });
  if (Array.isArray(data.logEntries)) {
    data.logEntries.forEach((entry) => pushHistoryEntry(entry));
  }
}

function handleRemoteHoverReact(playerIdx, data) {
  if (net.mode !== "host") return;
  const p = state.players[playerIdx];
  if (!p) return;
  if (data.kind === "enemy") {
    onHoverEnemyReaction(data.enemyIdx, playerIdx);
  } else if (data.kind === "card") {
    if (state.activePlayerIdx !== playerIdx) return;
    const cardObj = p.hand && p.hand[data.handIndex];
    if (cardObj) onHoverCardReaction(cardObj, p, true, data.targetEnemyIdx);
  } else if (data.kind === "endTurn") {
    if (state.activePlayerIdx !== playerIdx) return;
    onHoverEndTurnReaction(true);
  } else if (data.kind === "throwGun") {
    if (state.activePlayerIdx !== playerIdx) return;
    onHoverThrowGunReaction(true);
  }
}

function pickNextSpeaker(pool) {
  if (!pool || pool.length === 0) return null;
  if (pool.length === 1) {
    lastSpeakerUid = pool[0].uid;
    return pool[0];
  }
  const others = pool.filter((e) => e.uid !== lastSpeakerUid);
  const chosen = randomFrom(others.length > 0 ? others : pool);
  lastSpeakerUid = chosen.uid;
  return chosen;
}

function getAllNamesForDialogue(p) {
  const mainName = (p && p.name) || (viewedPlayer() && viewedPlayer().name) || "bro";
  const allOther = [
    ...state.players.filter((pl) => pl && !pl.disconnected && pl.name !== mainName).map((pl) => pl.name),
    ...(Array.isArray(state.fakePlayers) ? state.fakePlayers : [])
  ].filter(Boolean);
  const allyName = allOther.length > 0 ? randomFrom(allOther) : "your buddy";
  const totalCount = Math.max(1, livingPlayers().length + (Array.isArray(state.fakePlayers) ? state.fakePlayers.length : 0));
  return { player: mainName, ally: allyName, totalCount };
}

function inspectPlayerDeckMeta(p) {
  const meta = {
    deck: 0,
    hand: 0,
    rc: 0,
    dupCount: 0,
    dupName: "",
    tapedName: "",
    tapedPlus: 0
  };
  if (!p) return meta;
  const all = [...(p.hand || []), ...(p.drawPile || []), ...(p.discardPile || [])];
  meta.deck = all.length || (p.masterDeck ? p.masterDeck.length : 0);
  meta.hand = p.hand ? p.hand.length : 0;
  meta.rc = p.relics ? p.relics.length : 0;

  const counts = {};
  (p.hand || []).forEach((c) => {
    if (c.id === "gun") return;
    counts[c.id] = (counts[c.id] || 0) + 1;
    if ((c.level || 1) - 1 > meta.tapedPlus) {
      meta.tapedPlus = (c.level || 1) - 1;
      const d = CARD_LIBRARY[c.id];
      meta.tapedName = d ? d.name : c.id;
    }
  });
  Object.keys(counts).forEach((id) => {
    if (counts[id] >= 3 && counts[id] > meta.dupCount) {
      meta.dupCount = counts[id];
      const d = CARD_LIBRARY[id];
      meta.dupName = d ? d.name : id;
    }
  });
  if (meta.dupCount === 0) {
    const deckCounts = {};
    all.forEach((c) => {
      if (c.id === "gun") return;
      deckCounts[c.id] = (deckCounts[c.id] || 0) + 1;
    });
    Object.keys(deckCounts).forEach((id) => {
      if (deckCounts[id] >= 5 && deckCounts[id] > meta.dupCount) {
        meta.dupCount = deckCounts[id];
        const d = CARD_LIBRARY[id];
        meta.dupName = d ? d.name : id;
      }
    });
  }
  return meta;
}

function getDialogueCtx(p, enemy = null, extra = {}) {
  const pl = p || displayedPlayer() || state.players[0];
  const dm = inspectPlayerDeckMeta(pl);
  const names = getAllNamesForDialogue(pl);
  const mem = state.waveMemory || createWaveMemory();
  const rmem = state.runMemory || createRunMemory();
  const rep = state.reputation || createReputation();
  const actInfo = typeof getActInfo === "function" ? getActInfo(state.wave || 1) : { act: 1, name: "2AM CARPARK" };
  const lastHeal = Array.isArray(mem.healEvents) && mem.healEvents.length > 0 ? mem.healEvents[mem.healEvents.length - 1] : null;
  const lastBeef = Array.isArray(mem.beefPairs) && mem.beefPairs.length > 0 ? mem.beefPairs[mem.beefPairs.length - 1] : null;
  const lastPlayedObj = Array.isArray(mem.playedHistory) && mem.playedHistory.length > 0 ? mem.playedHistory[mem.playedHistory.length - 1] : null;
  const enemyTypeCount = enemy && rmem.killedTypeCounts ? (rmem.killedTypeCounts[enemy.typeId] || 0) : 0;
  const lastBoss = rmem.bossesDefeated && rmem.bossesDefeated.length > 0 ? rmem.bossesDefeated[rmem.bossesDefeated.length - 1] : "the boss";
  const lastEvt = rmem.eventNotes && rmem.eventNotes.length > 0 ? rmem.eventNotes[rmem.eventNotes.length - 1] : "did something sketchy";
  const lastShop = rmem.shopNotes && rmem.shopNotes.length > 0 ? rmem.shopNotes[rmem.shopNotes.length - 1] : "shopped at coles";
  const lastCamp = rmem.campfireNotes && rmem.campfireNotes.length > 0 ? rmem.campfireNotes[rmem.campfireNotes.length - 1] : "rested at a campfire";

  const repTitleCtx = getPlayerRepTitle(pl);
  const isLitGodCtx = repTitleCtx === "god.";

  return {
    player: isLitGodCtx ? "god." : names.player,
    ally: names.ally,
    rep: repTitleCtx,
    totalKills: rep.kills || 0,
    slapKills: rep.slapKills || 0,
    b: pl ? pl.gunBullets || 0 : 0,
    blue: pl ? pl.gunBluePos || 1 : 1,
    hp: pl ? pl.hp : 0,
    maxHp: pl ? pl.maxHp : 40,
    blk: pl ? pl.block : 0,
    nrg: pl ? pl.energy : 0,
    patk: pl && pl.statuses ? pl.statuses.annoyedAtk : 0,
    bux: pl ? pl.bux || 0 : 0,
    n: names.totalCount,
    wave: state.wave || 1,
    stage: actInfo.act || 1,
    risk: state.nodeRisk || "normal",
    actName: actInfo.name || "2AM CARPARK",
    vc: enemy ? getEnemyVariants(enemy).length : 0,
    ehp: enemy ? enemy.hp : 0,
    ehpStr: enemy ? fmtBigNum(enemy.hp) : "0",
    emaxHpStr: enemy ? fmtBigNum(enemy.maxHp) : "0",
    buxStr: pl ? fmtBigNum(pl.bux || 0) : "0",
    target: enemy && ENEMY_TYPES[enemy.typeId] ? ENEMY_TYPES[enemy.typeId].name : "bro",
    gunCount: pl && Array.isArray(pl.guns) ? pl.guns.length : (pl && pl.hasGun ? 1 : 0),
    hasMag: Boolean(pl && Array.isArray(pl.guns) && pl.guns.some((g) => g.hasMag)),
    hasGrip: Boolean(pl && Array.isArray(pl.guns) && pl.guns.some((g) => g.grip)),
    magNorm: pl && Array.isArray(pl.guns) && pl.guns.find((g) => g.hasMag) ? pl.guns.find((g) => g.hasMag).magNormal : 0,
    magBlue: pl && Array.isArray(pl.guns) && pl.guns.find((g) => g.hasMag) ? pl.guns.find((g) => g.hasMag).magBlue : 0,
    magTotal: pl && Array.isArray(pl.guns) && pl.guns.find((g) => g.hasMag) ? (pl.guns.find((g) => g.hasMag).magNormal + pl.guns.find((g) => g.hasMag).magBlue) : 0,
    blueCount: pl && Array.isArray(pl.guns) ? pl.guns.reduce((s, g) => s + (g.hasMag ? g.magBlue : (g.bluePositions || []).length), 0) : 0,
    threat: typeof getPartyThreatBonus === "function" ? getPartyThreatBonus() : 0,
    grudgePct: pl && typeof getPlayerMerchantGrudge === "function" ? Math.min(150, getPlayerMerchantGrudge(pl) * 25) : 0,
    gunsmithVisits: pl ? (pl.gunsmithVisits || 0) : 0,
    eblk: enemy ? enemy.block : 0,
    epsn: enemy && enemy.statuses ? enemy.statuses.poisoned : 0,
    eatk: enemy && enemy.statuses ? enemy.statuses.annoyedAtk : 0,
    kills: mem.alliesKilled,
    deadName: mem.deadNames && mem.deadNames.length > 0 ? mem.deadNames[mem.deadNames.length - 1] : "my friend",
    whoKilledWho: mem.killRecords && mem.killRecords.length > 0 ? mem.killRecords[mem.killRecords.length - 1] : `${names.player} cooked someone`,
    killedTypeCount: enemyTypeCount,
    bossName: lastBoss,
    eventNote: lastEvt,
    shopNote: lastShop,
    campNote: lastCamp,
    healer: lastHeal ? lastHeal.healer : names.player,
    healedAlly: lastHeal ? lastHeal.ally : names.ally,
    healCard: lastHeal ? lastHeal.card : "band-aids",
    healAmt: lastHeal ? `+${lastHeal.amount || 0} ${lastHeal.kind || "HP"}` : "HP",
    lastCard: mem.lastCardName || "that card",
    lastPlayed: lastPlayedObj ? lastPlayedObj.cardName : mem.lastCardName || "that card",
    prevCard: enemy && enemy._lastDialog && enemy._lastDialog.prevCard ? enemy._lastDialog.prevCard : "stick",
    cardCount: mem.lastCardCount || 2,
    cardsThisTurn: pl ? pl.cardsPlayedThisTurn || 0 : 0,
    lastDrawn: mem.drawnHistory && mem.drawnHistory.length > 0 ? mem.drawnHistory[mem.drawnHistory.length - 1] : "a card",
    beefTarget: lastBeef ? (enemy && lastBeef.aUid === enemy.uid ? lastBeef.bName : lastBeef.aName) : "that guy",
    maxHit: mem.maxSingleHit,
    drawn: mem.totalCardsDrawn,
    played: mem.totalCardsPlayed,
    ...dm,
    ...extra
  };
}

function getGunStateKey(p) {
  if (!p || !p.hasGun) return null;
  if (p.gunBluePos > 0 && p.gunBullets > 0) return "gun_blue";
  if (p.gunBullets >= 6) return "gun_full";
  if (p.gunBullets >= 2) return "gun_loaded";
  if (p.gunBullets === 1) return "gun_one";
  return "gun_empty";
}

function setEnemyDialog(enemy, candidates, updateDom = false, ctx = null, logToHistory = false) {
  if (!enemy || !Array.isArray(candidates) || candidates.length === 0) return false;
  const dCtx = ctx || getDialogueCtx(displayedPlayer(), enemy);
  const formatted = candidates.map((l) => formatDialogueLine(l, dCtx)).filter(Boolean);

  const usedOnScreen = new Set(
    state.enemies
      .filter((e) => e !== enemy && e.hp > 0 && e.dialog)
      .map((e) => e.dialog)
  );
  const recent = new Set(enemy._recentDialogs || []);

  let pool = formatted.filter((line) => !usedOnScreen.has(line) && !recent.has(line));
  if (pool.length === 0) pool = formatted.filter((line) => !usedOnScreen.has(line));
  if (pool.length === 0) {
    const tmpl = ENEMY_TYPES[enemy.typeId];
    const backup = [...(tmpl ? tmpl.introLines : []), ...ENEMY_REACTIONS.fourthWall].map((l) => formatDialogueLine(l, dCtx));
    pool = backup.filter((line) => line && !usedOnScreen.has(line) && !recent.has(line));
    if (pool.length === 0) pool = backup.filter((line) => line && !usedOnScreen.has(line));
  }
  if (pool.length === 0) return false;

  const chosen = randomFrom(pool);
  enemy.dialog = chosen;
  if (!Array.isArray(enemy._recentDialogs)) enemy._recentDialogs = [];
  enemy._recentDialogs.push(chosen);
  if (enemy._recentDialogs.length > 10) enemy._recentDialogs.shift();
  if (logToHistory) enemy._dialogLockUntil = Date.now() + 2400;
  if (updateDom) updateEnemyDialogDom(enemy);
  let logEntry = null;
  if (logToHistory) {
    const tmpl = ENEMY_TYPES[enemy.typeId] || {};
    logEntry = {
      kind: "dialog",
      enemyType: enemy.typeId,
      actor: tmpl.name || enemy.typeId,
      text: `"${chosen}"`
    };
    pushHistoryEntry(logEntry);
  }
  if (typeof window.updateEnemyMood === "function") window.updateEnemyMood(enemy);
  if (updateDom) {
    broadcastEnemyDialogUpdate(enemy, logEntry);
  }
  if (logToHistory && !enemy._skipChime && typeof window.maybeAllyChimeIn === "function") {
    const isPanic = /COOKED|DEAD|BLUE|JET|NUKE|VAPORIZED|SCARED|MERCY/i.test(chosen);
    window.maybeAllyChimeIn(enemy, dCtx, isPanic);
  }
  return true;
}

function setEnemyRawDialog(enemy, rawText, updateDom = false, logToHistory = true, ctx = null) {
  if (!enemy || !rawText) return;
  const formatted = formatDialogueLine(rawText, ctx || getDialogueCtx(displayedPlayer(), enemy));
  enemy.dialog = formatted;
  if (!Array.isArray(enemy._recentDialogs)) enemy._recentDialogs = [];
  enemy._recentDialogs.push(formatted);
  if (enemy._recentDialogs.length > 10) enemy._recentDialogs.shift();
  if (updateDom) updateEnemyDialogDom(enemy);
  let logEntry = null;
  if (logToHistory) {
    const tmpl = ENEMY_TYPES[enemy.typeId] || {};
    logEntry = {
      kind: "dialog",
      enemyType: enemy.typeId,
      actor: tmpl.name || enemy.typeId,
      text: `"${formatted}"`
    };
    pushHistoryEntry(logEntry);
  }
  if (updateDom) {
    broadcastEnemyDialogUpdate(enemy, logEntry);
  }
}

function hasMajorThreatInHand(p) {
  if (!p || !p.hand) return false;
  if (p.hasGun && (p.gunBluePos > 0 || p.gunBullets >= 4)) return true;
  return p.hand.some((c) => ["fighter_jet", "rocket_launcher", "owner_10s", "polycule", "curse_of_ra"].includes(c.id));
}

function tryTriggerEnemyBeef(force = false) {
  const alive = livingEnemies().filter((e) => force || e.statuses.stunned <= 0);
  if (alive.length < 2) return false;
  const p = displayedPlayer();
  const mem = state.waveMemory || createWaveMemory();
  if (!force && (hasMajorThreatInHand(p) || mem.alliesKilled > 0 || mem.maxSingleHit >= 20) && Math.random() < 0.45) {
    return false;
  }

  const pairs = [];
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const ea = alive[i];
      const eb = alive[j];
      ENEMY_BEEF.forEach((b) => {
        if (b.a === "same" && ea.typeId === eb.typeId) {
          pairs.push({ ea, eb, b, swap: false });
        } else if (ea.typeId === b.a && eb.typeId === b.b) {
          pairs.push({ ea, eb, b, swap: false });
        } else if (ea.typeId === b.b && eb.typeId === b.a) {
          pairs.push({ ea, eb, b, swap: true });
        }
      });
    }
  }

  let ea = null;
  let eb = null;
  let lA = null;
  let lB = null;

  if (pairs.length > 0) {
    const pick = randomFrom(pairs);
    ea = pick.ea;
    eb = pick.eb;
    lA = pick.swap ? pick.b.linesB : pick.b.linesA;
    lB = pick.swap ? pick.b.linesA : pick.b.linesB;
  } else if (typeof GENERIC_ENEMY_BEEF !== "undefined" && GENERIC_ENEMY_BEEF.length > 0) {
    const shuffled = shuffle(alive);
    ea = shuffled[0];
    eb = shuffled[1];
    const pick = randomFrom(GENERIC_ENEMY_BEEF);
    lA = pick.linesA;
    lB = pick.linesB;
  }

  if (!ea || !eb) return false;
  const nameA = (ENEMY_TYPES[ea.typeId] && ENEMY_TYPES[ea.typeId].name) || ea.typeId;
  const nameB = (ENEMY_TYPES[eb.typeId] && ENEMY_TYPES[eb.typeId].name) || eb.typeId;

  ea.beefTargetUid = eb.uid;
  eb.beefTargetUid = ea.uid;
  ea._lastDialog = { kind: "beef", other: nameB, otherUid: eb.uid, ts: Date.now() };
  eb._lastDialog = { kind: "beef", other: nameA, otherUid: ea.uid, ts: Date.now() };

  setEnemyDialog(ea, lA, true, getDialogueCtx(p, ea, { other: nameB }), true);
  setEnemyDialog(eb, lB, true, getDialogueCtx(p, eb, { other: nameA }), true);

  const beefEntry = {
    wave: state.wave,
    aUid: ea.uid,
    bUid: eb.uid,
    aName: nameA,
    bName: nameB,
    aType: ea.typeId,
    bType: eb.typeId
  };
  if (state.waveMemory) {
    if (!Array.isArray(state.waveMemory.beefPairs)) state.waveMemory.beefPairs = [];
    state.waveMemory.beefPairs.push(beefEntry);
  }
  if (!state.runMemory) state.runMemory = createRunMemory();
  if (!Array.isArray(state.runMemory.beefHistory)) state.runMemory.beefHistory = [];
  state.runMemory.beefHistory.push(beefEntry);
  if (state.runMemory.beefHistory.length > 20) state.runMemory.beefHistory.shift();
  return true;
}

function pickWeightedTopicForEnemy(enemy, p, claimedTopics = null) {
  if (!enemy || !p || !p.hand) return null;
  if (enemy.typeId === "boss_gunsmith") {
    const rep = state.reputation || createReputation();
    if ((rep.merchantKills || 0) >= 1 && ENEMY_REACTIONS.gunsmithSpecial && Math.random() < 0.35) {
      return ENEMY_REACTIONS.gunsmithSpecial.killedMerchant;
    }
    if (ENEMY_REACTIONS.bossAmbient && ENEMY_REACTIONS.bossAmbient.boss_gunsmith) {
      return ENEMY_REACTIONS.bossAmbient.boss_gunsmith;
    }
  }
  if (enemy.typeId === "boss_merchant") {
    if (ENEMY_REACTIONS.bossAmbient && ENEMY_REACTIONS.bossAmbient.boss_merchant) {
      return ENEMY_REACTIONS.bossAmbient.boss_merchant;
    }
  }
  if (enemy.rank === "boss" && ENEMY_REACTIONS.bossAmbient && ENEMY_REACTIONS.bossAmbient[enemy.typeId] && Math.random() < 0.6) {
    return ENEMY_REACTIONS.bossAmbient[enemy.typeId];
  }
  const bias = ENEMY_CARD_BIAS[enemy.typeId] || [];
  const dm = inspectPlayerDeckMeta(p);
  const mem = state.waveMemory || createWaveMemory();
  const rmem = state.runMemory || createRunMemory();
  const rep = state.reputation || createReputation();
  const options = [];

  const pushOpt = (key, lines, baseWeight) => {
    if (!lines || lines.length === 0) return;
    let w = baseWeight + (bias.includes(key) ? 5 : 0);
    if (claimedTopics && claimedTopics.has(key)) w *= 0.08;
    options.push({ key, lines, weight: w });
  };

  const isAnyBoss = enemy.rank === "boss" || enemy.typeId === "boss_merchant" || enemy.typeId === "boss_gunsmith";
  const bRep = ENEMY_REACTIONS.bossRepComments || {};
  const curRepTitle = getPlayerRepTitle(p);
  if (curRepTitle === "god.") {
    const gPool = typeof window.pickLiteralGodPool === "function" ? window.pickLiteralGodPool(p, enemy, REPUTATION_REACTIONS.literalGod) : REPUTATION_REACTIONS.literalGod;
    const isSuperOrGod = enemy.typeId === "boss_god" || enemy.typeId === "boss_merchant" || enemy.typeId === "boss_gunsmith";
    if (!isSuperOrGod && gPool) return gPool;
    if (gPool) pushOpt("rep_litgod", gPool, 22.0);
  }
  if (!isAnyBoss) {
    if ((rep.godKills || 0) >= 1 && (rep.satanKills || 0) >= 1 && REPUTATION_REACTIONS.usurper) pushOpt("rep_usurper", REPUTATION_REACTIONS.usurper, 13.5);
    else if ((rep.godKills || 0) >= 1 && REPUTATION_REACTIONS.godSlayer) pushOpt("rep_godslayer", REPUTATION_REACTIONS.godSlayer, 13.0);
    else if ((rep.satanKills || 0) >= 1 && REPUTATION_REACTIONS.satanSlayer) pushOpt("rep_satanslayer", REPUTATION_REACTIONS.satanSlayer, 12.5);
    if ((state.wave || 1) >= 100 && REPUTATION_REACTIONS.absurdWave) pushOpt("rep_abswave", REPUTATION_REACTIONS.absurdWave, 11.0);
    if ((rep.gunsmithKills || 0) >= 1 && REPUTATION_REACTIONS.gunsmithSlayer) pushOpt("rep_gsslayer", REPUTATION_REACTIONS.gunsmithSlayer, 12.2);
    if ((rep.merchantKills || 0) >= 1 && REPUTATION_REACTIONS.merchantSlayer) pushOpt("rep_merchslayer", REPUTATION_REACTIONS.merchantSlayer, 11.4);
    if (isPlayerBossBarEligible(p)) pushOpt("rep_bosshp", REPUTATION_REACTIONS.bossHp, 11.2);
  } else if (enemy.typeId !== "boss_merchant" && enemy.typeId !== "boss_gunsmith") {
    if ((rep.merchantKills || 0) >= 1 && bRep.merchantSlayer) pushOpt("rep_merchslayer", bRep.merchantSlayer, 9.0);
  }
  if ((state.wave || 1) >= 22 && REPUTATION_REACTIONS.endlessLegend) pushOpt("rep_endless", REPUTATION_REACTIONS.endlessLegend, 9.4);
  if ((rep.bossesKilled || 0) >= 1) pushOpt("rep_bossslayer", isAnyBoss ? (bRep.bossSlayer || REPUTATION_REACTIONS.bossSlayer) : REPUTATION_REACTIONS.bossSlayer, isAnyBoss ? 5.5 : 9.2);
  if ((rep.slapKills || 0) >= 3 && REPUTATION_REACTIONS.slapMaster) pushOpt("rep_slap", REPUTATION_REACTIONS.slapMaster, 8.8);
  if (rep.nukeKills >= 4) pushOpt("rep_warcrim", REPUTATION_REACTIONS.warCriminal, 9.6);
  else if (rep.kills >= 8) pushOpt("rep_killer", REPUTATION_REACTIONS.serialKiller, 8.6);
  if (rep.gunKills >= 4) pushOpt("rep_gun", REPUTATION_REACTIONS.triggerHappy, 8.2);
  if (p.bux >= 200) pushOpt("rep_rich", REPUTATION_REACTIONS.billionaire, 7.6);
  else if (p.bux === 0 && (state.wave || 1) >= 4 && REPUTATION_REACTIONS.brokeHero) pushOpt("rep_broke", REPUTATION_REACTIONS.brokeHero, 6.4);
  if (dm.rc >= 10) pushOpt("rep_rel", REPUTATION_REACTIONS.relicMonster, 8.4);
  if (rep.spared >= 2 && rep.kills <= Math.max(4, rep.spared * 2)) pushOpt("rep_saint", REPUTATION_REACTIONS.pacifist, 6.8);
  if (rep.healedEnemies >= 2) pushOpt("rep_food", REPUTATION_REACTIONS.foodHealer, 7.4);
  if ((enemy.typeId === "taxauditor" || enemy.typeId === "boss_irs") && dm.deck >= 20) {
    pushOpt("rep_tax", REPUTATION_REACTIONS.taxTarget, 9.2);
  }

  CARD_COMBO_REACTIONS.forEach((combo) => {
    if (combo.test(p)) pushOpt(combo.id, combo.lines, combo.importance);
  });

  if (mem.alliesKilled > 0) {
    pushOpt("mem_kills", ENEMY_REACTIONS.memoryLines.rememberKills, 8.4);
    if (mem.killRecords && mem.killRecords.length > 0) pushOpt("mem_whokill", EXTRA_DIALOGUE.memoryDeep.whoKilled, 8.2);
  }
  if (rmem.killedTypeCounts && (rmem.killedTypeCounts[enemy.typeId] || 0) >= 2) {
    pushOpt("mem_pasttype", EXTRA_DIALOGUE.memoryDeep.killedTypePast, 8.4);
  }
  if (rmem.eventNotes && rmem.eventNotes.length > 0) {
    pushOpt("mem_event", EXTRA_DIALOGUE.memoryDeep.eventPast, 6.4);
  }
  if (rmem.shopNotes && rmem.shopNotes.length > 0 && ENEMY_REACTIONS.memoryLines.shopMemory) {
    pushOpt("mem_shop", ENEMY_REACTIONS.memoryLines.shopMemory, 5.8);
  }
  if (rmem.campfireNotes && rmem.campfireNotes.length > 0 && ENEMY_REACTIONS.memoryLines.campMemory) {
    pushOpt("mem_camp", ENEMY_REACTIONS.memoryLines.campMemory, 5.6);
  }
  if (mem.playedHistory && mem.playedHistory.length > 0) {
    pushOpt("mem_whatplay", EXTRA_DIALOGUE.memoryDeep.whatPlayed, 6.6);
  }
  if (mem.maxSingleHit >= 16) pushOpt("mem_hit", ENEMY_REACTIONS.memoryLines.rememberBigHit, 7.6);
  if (mem.totalCardsDrawn >= 10) {
    pushOpt("mem_draw", ENEMY_REACTIONS.memoryLines.rememberDraw, 6.2);
    pushOpt("mem_whatdraw", EXTRA_DIALOGUE.memoryDeep.whatDrawn, 6.4);
  }
  if (mem.totalCardsPlayed >= 8) pushOpt("mem_spam", ENEMY_REACTIONS.memoryLines.rememberSpam, 5.8);
  if (mem.lastCardCount >= 3) pushOpt("mem_cardhist", EXTRA_DIALOGUE.memoryDeep.cardHistory, 7.8);
  if (mem.healEvents && mem.healEvents.length > 0) pushOpt("mem_whoheal", EXTRA_DIALOGUE.memoryDeep.whoHealed, 6.8);
  if (mem.playerHealedEnemies > 0) pushOpt("mem_healed", ENEMY_REACTIONS.memoryLines.rememberHealedUs, 6.5);
  if (mem.beefPairs && mem.beefPairs.length > 0) pushOpt("mem_beefmem", EXTRA_DIALOGUE.memoryDeep.enemyBeefMem, 5.4);
  if (livingPlayers().length > 1 || (Array.isArray(state.fakePlayers) && state.fakePlayers.length > 0)) {
    pushOpt("mem_team", EXTRA_DIALOGUE.memoryDeep.teammateActions, 4.6);
  }

  if (!p.hasGun && ENEMY_REACTIONS.situationalPlayer.noGun) {
    pushOpt("sit_nogun", ENEMY_REACTIONS.situationalPlayer.noGun, 7.4);
  }
  if (state.players.length > 1 && state.players.some((pl) => pl.hp <= 0 && !pl.disconnected) && ENEMY_REACTIONS.situationalPlayer.teammateDown) {
    pushOpt("sit_teamdown", ENEMY_REACTIONS.situationalPlayer.teammateDown, 7.2);
  }
  if (state.enemies.length >= 2 && livingEnemies().length === 1 && ENEMY_REACTIONS.situationalEnemy.lastStanding) {
    pushOpt("sit_laststand", ENEMY_REACTIONS.situationalEnemy.lastStanding, 7.6);
  }
  if (enemy.cards && enemy.cards.length > 0 && ENEMY_REACTIONS.situationalEnemy.holdingCards) {
    pushOpt("sit_pocket", ENEMY_REACTIONS.situationalEnemy.holdingCards, 6.4);
  }
  if ((mem.totalCardsPlayed >= 18 || (mem.enemyActions && mem.enemyActions.length >= 8)) && ENEMY_REACTIONS.situationalEnemy.longFight) {
    pushOpt("sit_longfight", ENEMY_REACTIONS.situationalEnemy.longFight, 6.2);
  }

  const enVars = getEnemyVariants(enemy);
  if (enVars.length > 0 && ENEMY_REACTIONS.variantComments) {
    const vKey = randomFrom(enVars);
    if (ENEMY_REACTIONS.variantComments[vKey]) {
      pushOpt("var_" + vKey, ENEMY_REACTIONS.variantComments[vKey], 5.4);
    }
  }
  if (ENEMY_REACTIONS.actComments && typeof getActInfo === "function") {
    const ai = getActInfo(state.wave || 1);
    const slot = ai.stageSlot || (((Math.max(1, ai.act) - 1) % 5) + 1);
    const key = ai.loop >= 3 && ENEMY_REACTIONS.actComments.act7
      ? (Math.random() < 0.65 ? "act7" : "act" + slot)
      : ai.loop === 2 && ENEMY_REACTIONS.actComments.act6
      ? (Math.random() < 0.6 ? "act6" : "act" + slot)
      : "act" + slot;
    pushOpt("act_" + key, ENEMY_REACTIONS.actComments[key], 4.6);
  }

  if (dm.dupCount >= 3) pushOpt("meta_hoard", ENEMY_REACTIONS.deckMeta.hoardCard, 8.8);
  if (dm.tapedPlus >= 2) pushOpt("meta_taped", ENEMY_REACTIONS.deckMeta.superTaped, 7.6);
  if (dm.deck >= 50) pushOpt("meta_hugedeck", ENEMY_REACTIONS.deckMeta.hugeDeck, 9);
  else if (dm.deck >= 28) pushOpt("meta_bigdeck", ENEMY_REACTIONS.deckMeta.bigDeck, enemy.typeId === "taxauditor" || enemy.typeId === "boss_irs" ? 9.5 : 5.5);
  else if (dm.deck > 0 && dm.deck <= 5) pushOpt("meta_thindeck", ENEMY_REACTIONS.deckMeta.thinDeck, 5.5);
  if (dm.hand >= 10) pushOpt("meta_fullhand", ENEMY_REACTIONS.deckMeta.fullHand, 8);
  if (dm.rc >= 14) pushOpt("meta_allrelics", ENEMY_REACTIONS.deckMeta.allRelics, 9.2);
  else if (dm.rc >= 6) pushOpt("meta_manyrelics", ENEMY_REACTIONS.deckMeta.manyRelics, 5.2);
  if (p.energy >= 8) pushOpt("meta_nrg", ENEMY_REACTIONS.deckMeta.highEnergy, 7.5);
  if (p.maxHp >= 75 && p.maxHp < 100) pushOpt("meta_hp", ENEMY_REACTIONS.deckMeta.hugeHp, 6.2);
  if (state.wave >= 20) pushOpt("meta_wave", ENEMY_REACTIONS.deckMeta.highWave, 5.8);

  if (p.fightPowers) {
    if (p.fightPowers.bunningsSnag > 0) pushOpt("pwr_snag", ENEMY_REACTIONS.powerComments.bunningsSnag, 7.2);
    if (p.fightPowers.tinfoilHat > 0) pushOpt("pwr_foil", ENEMY_REACTIONS.powerComments.tinfoilHat, 6.8);
    if (p.fightPowers.pyramidScheme > 0) pushOpt("pwr_pyr", ENEMY_REACTIONS.powerComments.pyramidScheme, 7.2);
  }

  if (p.classId && ENEMY_REACTIONS.classComments[p.classId]) {
    pushOpt("cls_" + p.classId, ENEMY_REACTIONS.classComments[p.classId], 3.8);
  }
  if (typeof window.getPowerTier === "function" && ENEMY_REACTIONS.powerGap) {
    const tier = window.getPowerTier(p, enemy);
    const pg = ENEMY_REACTIONS.powerGap;
    if (tier === "god") {
      pushOpt("pg_god", pg.godVsMortalByType[enemy.typeId] || pg.godVsMortal, 14.0);
    } else if (tier === "doomed") {
      pushOpt("pg_doomed", pg.mortalVsGod, 13.0);
    } else if (tier === "underdog") {
      pushOpt("pg_low", pg.pityingLowHp, 10.5);
    }
    if (p.hp === 1 && enemy.hp === 1) pushOpt("pg_1v1", pg.bothOneHp, 15.0);
    if (p.block >= enemy.maxHp * 5 && p.block >= 25) pushOpt("pg_blk", pg.zeroDmgFortress, 10.2);
    if (p.statuses && p.statuses.annoyedAtk >= 100) pushOpt("pg_annoy", pg.massiveAnnoyed, 11.5);
    if ((p.bux || 0) >= 100000) pushOpt("pg_rich", pg.highCoinShock, 9.8);
    if (Array.isArray(p.guns) && p.guns.some((g) => g.hasMag && (g.magNormal >= 50 || g.magBlue >= 10))) pushOpt("pg_magdev", pg.magDevAbuse, 11.0);
    if (Array.isArray(p.guns) && p.guns.some((g) => g.hasMag && g.magNormal + g.magBlue === 0)) pushOpt("pg_magemp", pg.magEmpty, 9.2);
  }
  if (ENEMY_REACTIONS.newSystems) {
    const ns = ENEMY_REACTIONS.newSystems;
    if (Array.isArray(p.guns) && p.guns.length >= 2) pushOpt("ns_dual", ns.dualGuns, 8.8);
    if (Array.isArray(p.guns) && p.guns.some((g) => g.hasMag)) {
      const mg = p.guns.find((g) => g.hasMag);
      pushOpt("ns_mag", (mg.magNormal + mg.magBlue) >= 20 ? ns.magHuge : ns.magGun, 8.6);
    }
    if (Array.isArray(p.guns) && p.guns.some((g) => (g.hasMag ? g.magBlue >= 2 : (g.bluePositions || []).length >= 2))) {
      pushOpt("ns_2blue", ns.doubleBlue, 9.4);
    }
    if ((p.gunsmithVisits || 0) > 0) pushOpt("ns_smith", ns.gunsmithScars, 5.2);
    if (state.merchantDefeated && enemy.typeId !== "boss_merchant") pushOpt("ns_looted", ns.lootedShop, 8.5);
    if (!state.merchantDefeated && enemy.typeId !== "boss_merchant" && typeof getPlayerMerchantGrudge === "function" && getPlayerMerchantGrudge(p) > 0) {
      pushOpt("ns_grudge", ns.merchantGrudge, 7.0);
    }
    if (state.nodeRisk === "hard") pushOpt("ns_hard", ns.hardRoute, 6.4);
    else if (state.nodeRisk === "easy") pushOpt("ns_easy", ns.easyRoute, 5.4);
    if (typeof getPartyThreatBonus === "function" && getPartyThreatBonus() >= 6) pushOpt("ns_threat", ns.highThreat, 6.8);
    if (state.wave >= 25) pushOpt("ns_stage", ns.highStage, 6.2);
  }

  const seenCardIds = new Set();
  p.hand.forEach((c) => {
    const key = c.id === "gun" ? getGunStateKey(p) : c.id;
    if (!key || seenCardIds.has(key) || !ENEMY_REACTIONS.bigHand[key]) return;
    seenCardIds.add(key);
    pushOpt(key, ENEMY_REACTIONS.bigHand[key], CARD_IMPORTANCE[key] || 3);
  });

  (p.relics || []).forEach((rid) => {
    if (ENEMY_REACTIONS.relicComments[rid]) {
      const w = RELIC_LIBRARY[rid] && RELIC_LIBRARY[rid].devOnly ? 9 : 4.8;
      pushOpt("rel_" + rid, ENEMY_REACTIONS.relicComments[rid], w);
    }
  });

  if (options.length === 0) return null;
  let total = 0;
  options.forEach((o) => {
    o.score = Math.pow(Math.max(0.1, o.weight), 2.1);
    total += o.score;
  });
  let r = Math.random() * total;
  for (const o of options) {
    r -= o.score;
    if (r <= 0) {
      if (claimedTopics) claimedTopics.add(o.key);
      return o.lines;
    }
  }
  const last = options[options.length - 1];
  if (claimedTopics) claimedTopics.add(last.key);
  return last.lines;
}

function onHoverThrowGunReaction(fromRemote = false) {
  const now = Date.now();
  if (now < dialogueLockUntil) return;
  if (!fromRemote && now - lastThrowGunHoverTs < 1000) return;
  if (net.mode === "client") {
    if (!isMyTurn()) return;
    lastThrowGunHoverTs = now;
    sendHoverReact({ kind: "throwGun" });
    return;
  }
  const alive = livingEnemies().filter((e) => e.statuses.stunned <= 0);
  if (alive.length === 0) return;
  lastThrowGunHoverTs = now;
  const speaker = pickNextSpeaker(alive);
  speaker._lastDialog = { kind: "throwGunTaunt", ts: now };
  const dp = displayedPlayer();
  const tgPool =
    dp && isLiteralGodPlayer(dp) && typeof window.pickLiteralGodPool === "function"
      ? window.pickLiteralGodPool(dp, speaker, ENEMY_REACTIONS.literalGodMoments.throwGun || ENEMY_REACTIONS.throwGunHover)
      : ENEMY_REACTIONS.throwGunHover;
  setEnemyDialog(speaker, tgPool, true, getDialogueCtx(dp, speaker), false);
}

function onHoverEndTurnReaction(fromRemote = false) {
  if (!fromRemote && !isMyTurn()) return;
  const now = Date.now();
  if (now < dialogueLockUntil) return;
  if (!fromRemote && now - lastEndTurnHoverTs < 3500) return;
  if (net.mode === "client") {
    lastEndTurnHoverTs = now;
    sendHoverReact({ kind: "endTurn" });
    return;
  }
  const alive = livingEnemies().filter((e) => e.statuses.stunned <= 0);
  if (alive.length === 0) return;
  lastEndTurnHoverTs = now;
  const speaker = pickNextSpeaker(alive);
  speaker._lastDialog = { kind: "endTurnTaunt", ts: now };
  const dp = displayedPlayer();
  const etPool =
    dp && isLiteralGodPlayer(dp) && typeof window.pickLiteralGodPool === "function"
      ? window.pickLiteralGodPool(dp, speaker, ENEMY_REACTIONS.literalGodMoments.endTurn || ENEMY_REACTIONS.endTurnHover)
      : ENEMY_REACTIONS.endTurnHover;
  setEnemyDialog(speaker, etPool, true, getDialogueCtx(dp, speaker), false);
}

function ensureAmbientDialogTimer() {
  if (ambientDialogStarted) return;
  ambientDialogStarted = true;

  if (els.endTurnBtn) {
    els.endTurnBtn.addEventListener("mouseenter", () => onHoverEndTurnReaction(false));
  }
  if (els.hand) {
    els.hand.addEventListener("mouseover", (e) => {
      if (e.target && e.target.closest && e.target.closest(".throw-gun-btn")) {
        onHoverThrowGunReaction(false);
      }
    });
  }

  setInterval(() => {
    if (net.mode === "client") return;
    if (
      state.busy ||
      state.gameOver ||
      state.onTitleScreen ||
      state.modalMode ||
      state.pendingPath ||
      state.pendingShop ||
      state.pendingGunsmith ||
      state.pendingCampfire ||
      state.pendingEvent ||
      state.pendingClassPick ||
      state.pendingSurrender ||
      state.pendingSupportPick
    ) {
      return;
    }
    if (Date.now() < dialogueLockUntil) return;
    if (els.mapOverlay && !els.mapOverlay.classList.contains("hidden")) return;
    if (typeof isDevModalOpen === "function" && isDevModalOpen()) return;
    if (Math.random() > 0.78) return;

    const pAmb = displayedPlayer();
    const ambGod = isLiteralGodPlayer(pAmb);
    if (!ambGod && Math.random() < 0.42 && tryTriggerEnemyBeef(false)) return;

    const candidates = livingEnemies().filter((e) => e.statuses.stunned <= 0);
    if (candidates.length === 0) return;
    const enemy = pickNextSpeaker(candidates);
    const p = pAmb;
    const ctx = getDialogueCtx(p, enemy);
    if (ambGod) {
      const gIntro = (ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.intro) || REPUTATION_REACTIONS.literalGod;
      if (window.GOOF_GRAMMAR && enemy.typeId !== "boss_god" && enemy.typeId !== "boss_merchant" && enemy.typeId !== "boss_gunsmith" && Math.random() < 0.22) {
        setEnemyRawDialog(enemy, window.GOOF_GRAMMAR.build("existential", "god", ctx), true, true, ctx);
        return;
      }
      const gPool = typeof window.pickLiteralGodPool === "function" ? window.pickLiteralGodPool(pAmb, enemy, gIntro) : gIntro;
      if (gPool) {
        setEnemyDialog(enemy, gPool, true, ctx, true);
        return;
      }
    }
    const mem = state.waveMemory || createWaveMemory();
    const roll = Math.random();

    if (p && roll < 0.56) {
      const lines = pickWeightedTopicForEnemy(enemy, p, null);
      if (lines && setEnemyDialog(enemy, lines, true, ctx, true)) return;
    }

    if (p && roll < 0.90) {
      const sit = [];
      if (p.hp === 1) {
        enemy._lastDialog = { kind: "lowHpTaunt", ts: Date.now() };
        sit.push(...ENEMY_REACTIONS.situationalPlayer.oneHp);
      } else if (p.hp > 0 && p.hp <= p.maxHp * 0.35) {
        enemy._lastDialog = { kind: "lowHpTaunt", ts: Date.now() };
        sit.push(...ENEMY_REACTIONS.situationalPlayer.lowHp);
      } else if (p.hp >= p.maxHp && (mem.totalCardsPlayed >= 8 || (mem.enemyActions && mem.enemyActions.length >= 4)) && ENEMY_REACTIONS.situationalPlayer.fullHpLate) {
        sit.push(...ENEMY_REACTIONS.situationalPlayer.fullHpLate);
      }
      if (!p.hasGun && ENEMY_REACTIONS.situationalPlayer.noGun) {
        sit.push(...ENEMY_REACTIONS.situationalPlayer.noGun);
      }
      if (state.players.length > 1 && state.players.some((pl) => pl.hp <= 0 && !pl.disconnected) && ENEMY_REACTIONS.situationalPlayer.teammateDown) {
        sit.push(...ENEMY_REACTIONS.situationalPlayer.teammateDown);
      }
      if (p.hand && p.hand.some((c) => CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].curse) && ENEMY_REACTIONS.situationalPlayer.cursedHand) {
        sit.push(...ENEMY_REACTIONS.situationalPlayer.cursedHand);
      }
      if (p.statuses && p.statuses.embarrassed > 0) {
        sit.push(...(p.classId === "drunkard" ? ENEMY_REACTIONS.situationalPlayer.drunkardEmbarrassed : ENEMY_REACTIONS.situationalPlayer.embarrassed));
      }
      if (p.statuses && p.statuses.annoyedAtk >= 4 && ENEMY_REACTIONS.situationalPlayer.highAnnoyed) {
        sit.push(...ENEMY_REACTIONS.situationalPlayer.highAnnoyed);
      } else if (p.statuses && p.statuses.annoyedAtk >= 2) {
        sit.push(...ENEMY_REACTIONS.situationalPlayer.annoyed);
      }
      if (p.statuses && p.statuses.poisoned > 0) sit.push(...ENEMY_REACTIONS.situationalPlayer.poisoned);
      if (p.block >= 30) sit.push(...ENEMY_REACTIONS.situationalPlayer.megaBlock);
      else if (p.block >= 12) sit.push(...ENEMY_REACTIONS.situationalPlayer.highBlock);
      if (p.bux >= 120) sit.push(...ENEMY_REACTIONS.situationalPlayer.rich);
      if (p.bux === 0) sit.push(...ENEMY_REACTIONS.situationalPlayer.broke);
      if (p.hand && p.hand.length <= 1) sit.push(...ENEMY_REACTIONS.deckMeta.emptyHand);
      if (p.energy === 0 && p.hand && p.hand.length >= 3) sit.push(...EXTRA_DIALOGUE.gameplayEvents.zeroEnergyLeft);
      if (enemy.hp === 1 && ENEMY_REACTIONS.situationalEnemy.oneHp) sit.push(...ENEMY_REACTIONS.situationalEnemy.oneHp);
      else if (enemy.hp > 0 && enemy.hp <= 3) sit.push(...ENEMY_REACTIONS.situationalEnemy.barelyAlive);
      else if (enemy.hp <= enemy.maxHp * 0.3) sit.push(...ENEMY_REACTIONS.enemyHover.lowHp);
      if (enemy.block >= 10) {
        enemy._lastDialog = { kind: "blockBrag", ts: Date.now() };
        sit.push(...ENEMY_REACTIONS.situationalEnemy.highBlock);
      }
      if (enemy.evade > 0) {
        enemy._lastDialog = { kind: "evadeBrag", ts: Date.now() };
        sit.push(...ENEMY_REACTIONS.situationalEnemy.evade);
      }
      if (enemy.enraged && ENEMY_REACTIONS.situationalEnemy.enragedBoss) {
        sit.push(...ENEMY_REACTIONS.situationalEnemy.enragedBoss);
      }
      if (state.enemies.length >= 2 && livingEnemies().length === 1 && ENEMY_REACTIONS.situationalEnemy.lastStanding) {
        sit.push(...ENEMY_REACTIONS.situationalEnemy.lastStanding);
      }
      if (enemy.cards && enemy.cards.length > 0 && ENEMY_REACTIONS.situationalEnemy.holdingCards) {
        sit.push(...ENEMY_REACTIONS.situationalEnemy.holdingCards);
      }
      if (enemy.statuses.oiled > 0) sit.push(...ENEMY_REACTIONS.situationalEnemy.oiled);
      if (enemy.statuses.poisoned >= 6) sit.push(...ENEMY_REACTIONS.situationalEnemy.heavyPoison);
      else if (enemy.statuses.poisoned > 0) sit.push(...ENEMY_REACTIONS.situationalEnemy.poisoned);
      if (enemy.statuses.annoyedAtk >= 3) sit.push(...ENEMY_REACTIONS.situationalEnemy.annoyed);
      if (enemy.doubleNextAttack) sit.push(...ENEMY_REACTIONS.situationalEnemy.doubleNext);
      if (getEnemyVariants(enemy).length >= 2) sit.push(...ENEMY_REACTIONS.situationalEnemy.multiVar);
      if (sit.length > 0 && setEnemyDialog(enemy, sit, true, ctx, true)) return;
    }

    if (
      window.GOOF_GRAMMAR &&
      enemy.typeId !== "boss_merchant" &&
      enemy.typeId !== "boss_gunsmith" &&
      Math.random() < 0.28
    ) {
      const tier = typeof window.getPowerTier === "function" ? window.getPowerTier(p, enemy) : "even";
      const mood = typeof window.updateEnemyMood === "function" ? window.updateEnemyMood(enemy) : "cocky";
      const synth = window.GOOF_GRAMMAR.build(mood, tier, ctx);
      if (synth) {
        setEnemyRawDialog(enemy, synth, true, true, ctx);
        return;
      }
    }
    const tmpl = ENEMY_TYPES[enemy.typeId];
    const pool = Math.random() < 0.28 ? ENEMY_REACTIONS.fourthWall : (tmpl ? tmpl.introLines : ENEMY_REACTIONS.fourthWall);
    setEnemyDialog(enemy, pool, true, ctx, true);
  }, 7500);
}

function applyEnvironmentalIntro() {
  ensureAmbientDialogTimer();
  const aliveE = livingEnemies();
  const aliveP = livingPlayers();
  if (aliveE.length === 0 || aliveP.length === 0) return;

  const p0 = aliveP[0];
  const p0IsGod = isLiteralGodPlayer(p0);
  const beefTriggered = !p0IsGod && !hasMajorThreatInHand(p0) && Math.random() < 0.28 ? tryTriggerEnemyBeef(false) : false;

  const claimedTopics = new Set();
  aliveE.forEach((enemy, i) => {
    if (beefTriggered && i < 2) return;
    const p = aliveP[i % aliveP.length];
    const ctx = getDialogueCtx(p, enemy);
    if (isLiteralGodPlayer(p)) {
      const gIntro = (ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.intro) || REPUTATION_REACTIONS.literalGod;
      const gPool = typeof window.pickLiteralGodPool === "function" ? window.pickLiteralGodPool(p, enemy, gIntro) : gIntro;
      if (gPool) {
        setEnemyDialog(enemy, gPool, false, ctx, true);
        return;
      }
    }
    if (enemy.typeId === "boss_gunsmith") {
      const rep = state.reputation || createReputation();
      const gsPool = (state.gunsmithRevived || 0) > 0 && ENEMY_REACTIONS.blackMagic
        ? ENEMY_REACTIONS.blackMagic.gunsmithRevived
        : (rep.merchantKills || 0) >= 1 && ENEMY_REACTIONS.gunsmithSpecial && Math.random() < 0.45
        ? ENEMY_REACTIONS.gunsmithSpecial.killedMerchant
        : ((ENEMY_REACTIONS.gunsmithSpecial && ENEMY_REACTIONS.gunsmithSpecial.intro) || ENEMY_TYPES.boss_gunsmith.introLines);
      setEnemyDialog(enemy, gsPool, false, ctx, true);
      return;
    }
    if (enemy.typeId === "boss_merchant") {
      const mPool = (state.merchantRevived || 0) > 0 && ENEMY_REACTIONS.blackMagic
        ? ENEMY_REACTIONS.blackMagic.merchantRevived
        : ENEMY_TYPES.boss_merchant.introLines;
      setEnemyDialog(enemy, mPool, false, ctx, true);
      return;
    }
    if (i === 0 && ((state.merchantRevived || 0) > 0 || (state.gunsmithRevived || 0) > 0) && ENEMY_REACTIONS.blackMagic && Math.random() < 0.45) {
      if (setEnemyDialog(enemy, ENEMY_REACTIONS.blackMagic.witnessRevive, false, ctx, true)) return;
    }
    if (i === 0 && state.stageAnomaly && state.stageAnomaly !== "none" && ENEMY_REACTIONS.anomalyComments && ENEMY_REACTIONS.anomalyComments[state.stageAnomaly] && Math.random() < 0.4) {
      if (setEnemyDialog(enemy, ENEMY_REACTIONS.anomalyComments[state.stageAnomaly], false, ctx, true)) return;
    }
    if (enemy.rank === "boss" && ENEMY_REACTIONS.bossAmbient && ENEMY_REACTIONS.bossAmbient[enemy.typeId]) {
      setEnemyDialog(enemy, ENEMY_TYPES[enemy.typeId].introLines, false, ctx, true);
      return;
    }
    if (i === 0 && ctx.n >= 3 && Math.random() < 0.55) {
      if (setEnemyDialog(enemy, ENEMY_REACTIONS.multiMany, false, ctx, true)) return;
    }
    if (i === 0 && ctx.n === 2 && Math.random() < 0.35) {
      if (setEnemyDialog(enemy, ENEMY_REACTIONS.multiTwo, false, ctx, true)) return;
    }
    const topicLines = pickWeightedTopicForEnemy(enemy, p, claimedTopics);
    if (topicLines && Math.random() < 0.88) {
      if (setEnemyDialog(enemy, topicLines, false, ctx, true)) return;
    }
    if (Math.random() < 0.14) {
      if (setEnemyDialog(enemy, ENEMY_REACTIONS.fourthWall, false, ctx, true)) return;
    }
    const tmpl = ENEMY_TYPES[enemy.typeId];
    setEnemyDialog(enemy, tmpl ? tmpl.introLines : ["..."], false, ctx, true);
  });
}

function maybeEnemyNoticeHand(p) {
  if (Date.now() < dialogueLockUntil) return;
  const aliveE = livingEnemies().filter((e) => e.statuses.stunned <= 0);
  if (aliveE.length === 0 || !p) return;
  const claimed = new Set();
  const speaker = pickNextSpeaker(aliveE);
  const ctx = getDialogueCtx(p, speaker);
  if (isLiteralGodPlayer(p) && typeof window.pickLiteralGodPool === "function") {
    const gIntro = (ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.intro) || REPUTATION_REACTIONS.literalGod;
    setEnemyDialog(speaker, window.pickLiteralGodPool(p, speaker, gIntro), false, ctx, true);
    return;
  }
  const lines = pickWeightedTopicForEnemy(speaker, p, claimed);
  if (lines && Math.random() < 0.68) {
    setEnemyDialog(speaker, lines, false, ctx, true);
    return;
  }
  if (Math.random() < 0.14) {
    setEnemyDialog(speaker, ENEMY_REACTIONS.fourthWall, false, ctx, true);
  }
}

function onHoverEnemyReaction(enemyIdx, actorIdx = null) {
  const now = Date.now();
  if (now < dialogueLockUntil) return;
  const same = enemyIdx === lastEnemyHoverIdx;
  if (actorIdx === null && now - lastEnemyHoverReactTs < (same ? 2200 : 280)) return;
  const enemy = state.enemies[enemyIdx];
  if (!enemy || enemy.hp <= 0) return;
  lastEnemyHoverReactTs = now;
  lastEnemyHoverIdx = enemyIdx;
  if (net.mode === "client") {
    sendHoverReact({ kind: "enemy", enemyIdx });
    return;
  }
  const actor = actorIdx !== null ? state.players[actorIdx] : viewedPlayer();
  const ctx = getDialogueCtx(actor || displayedPlayer(), enemy);

  if (enemy.statuses.stunned > 0) {
    setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.stunned, true, ctx, false);
    return;
  }
  if (actor && isLiteralGodPlayer(actor)) {
    const gHov = (ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.enemyHover) || REPUTATION_REACTIONS.literalGod;
    const isSuperOrGod = enemy.typeId === "boss_god" || enemy.typeId === "boss_merchant" || enemy.typeId === "boss_gunsmith";
    const gPool = typeof window.pickLiteralGodPool === "function" ? window.pickLiteralGodPool(actor, enemy, gHov) : gHov;
    if (gPool && (!isSuperOrGod || Math.random() < 0.85)) {
      setEnemyDialog(enemy, gPool, true, ctx, false);
      return;
    }
  }
  if (enemy.hp === 1 && ENEMY_REACTIONS.enemyHover.oneHp) {
    setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.oneHp, true, ctx, false);
    return;
  }
  if (enemy.hp <= enemy.maxHp * 0.3) {
    setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.lowHp, true, ctx, false);
    return;
  }
  if (enemy.doubleNextAttack && ENEMY_REACTIONS.enemyHover.doubleNext && Math.random() < 0.7) {
    setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.doubleNext, true, ctx, false);
    return;
  }
  if (enemy.statuses.oiled > 0 && Math.random() < 0.65) {
    setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.oiled, true, ctx, false);
    return;
  }
  if (enemy.statuses.poisoned >= 3 && ENEMY_REACTIONS.enemyHover.poisoned && Math.random() < 0.6) {
    setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.poisoned, true, ctx, false);
    return;
  }
  if (enemy.block >= 10 && ENEMY_REACTIONS.enemyHover.highBlock && Math.random() < 0.6) {
    enemy._lastDialog = { kind: "blockBrag", ts: now };
    setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.highBlock, true, ctx, false);
    return;
  }
  if (enemy.statuses.annoyedAtk >= 2 && ENEMY_REACTIONS.enemyHover.annoyed && Math.random() < 0.55) {
    setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.annoyed, true, ctx, false);
    return;
  }
  if (enemy.rank === "boss" && ENEMY_REACTIONS.enemyHover.boss && Math.random() < 0.5) {
    setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.boss, true, ctx, false);
    return;
  }
  enemy._lastDialog = { kind: "taunt", ts: now };
  setEnemyDialog(enemy, ENEMY_REACTIONS.enemyHover.normal, true, ctx, false);
}

function onHoverCardReaction(cardObj, p, fromRemote = false, preferredTargetIdx = null) {
  if (!cardObj || !p) return;
  const now = Date.now();
  if (now < dialogueLockUntil) return;
  const sameCard = cardObj.uid === lastCardHoverUid;
  if (!fromRemote && now - lastCardHoverReactTs < (sameCard ? 2000 : 220)) return;

  if (net.mode === "client") {
    const handIndex = p.hand ? p.hand.indexOf(cardObj) : -1;
    if (handIndex < 0) return;
    lastCardHoverReactTs = now;
    lastCardHoverUid = cardObj.uid;
    sendHoverReact({ kind: "card", handIndex, targetEnemyIdx: state.targetEnemyIdx });
    return;
  }

  const alive = livingEnemies().filter((e) => e.statuses.stunned <= 0);
  if (alive.length === 0) return;

  const def = CARD_LIBRARY[cardObj.id];
  const cost = getEffectiveCardCost(p, cardObj);
  const isTurnOwner = state.players[state.activePlayerIdx] === p;
  const gunSpent = isTurnOwner && cardObj.id === "gun" && p.gunFiredThisTurn && !hasRelic(p, "instaloader");
  const cantAfford = isTurnOwner && p.energy < cost;

  if ((gunSpent || cantAfford) && ENEMY_REACTIONS.cardHoverUnplayable) {
    lastCardHoverReactTs = now;
    lastCardHoverUid = cardObj.uid;
    const spk = pickNextSpeaker(alive);
    const pool = gunSpent ? ENEMY_REACTIONS.cardHoverUnplayable.gunSpent : ENEMY_REACTIONS.cardHoverUnplayable.noEnergy;
    if (cantAfford) spk._lastDialog = { kind: "unplayableMock", cardId: cardObj.id, ts: now };
    setEnemyDialog(spk, pool, true, getDialogueCtx(p, spk, { lastCard: def ? def.name : cardObj.id, cost }), false);
    return;
  }

  if (isLiteralGodPlayer(p) && ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.cardHover) {
    lastCardHoverReactTs = now;
    lastCardHoverUid = cardObj.uid;
    const spk = pickNextSpeaker(alive);
    const gPool = typeof window.pickLiteralGodPool === "function" ? window.pickLiteralGodPool(p, spk, ENEMY_REACTIONS.literalGodMoments.cardHover) : ENEMY_REACTIONS.literalGodMoments.cardHover;
    setEnemyDialog(spk, gPool, true, getDialogueCtx(p, spk, { lastCard: def ? def.name : cardObj.id }), false);
    return;
  }

  const isMassiveAoe =
    Boolean(def && def.aoe) || (cardObj.id === "gun" && p.gunBluePos > 0 && p.gunBullets > 0);

  const getKeyFor = (en) => {
    if (cardObj.id === "gun") return getGunStateKey(p);
    if (cardObj.id === "matchstick" && en.statuses.oiled > 0) return "matchstick_oiled";
    if (cardObj.id === "fire_extinguisher" && en.statuses.oiled > 0) return "fire_extinguisher_oiled";
    if (cardObj.id === "biohazard" && en.statuses.poisoned > 0) return "biohazard_poisoned";
    if (cardObj.id === "crowbar" && en.block > 0) return "crowbar_blocked";
    if (cardObj.id === "baton" && en.statuses.stunned > 0) return "baton_stunned";
    if (cardObj.id === "bribe" && p.bux < 15 && ENEMY_REACTIONS.cardHover.bribe_broke) return "bribe_broke";
    if (cardObj.id === "snatch" && en.cards && en.cards.length > 0 && ENEMY_REACTIONS.cardHover.snatch_pocket) return "snatch_pocket";
    if (cardObj.id === "vc_killer" && en.hp <= en.maxHp * 0.5 && en.rank !== "boss" && ENEMY_REACTIONS.cardHover.vc_killer_lowhp) return "vc_killer_lowhp";
    if (cardObj.id === "tape" && typeof getTapeablePairsInHand === "function" && getTapeablePairsInHand(p, cardObj.uid).length > 0 && ENEMY_REACTIONS.cardHover.tape_ready) return "tape_ready";
    if (cardObj.id === "stone" && ENEMY_REACTIONS.cardHover.stone_lethal) {
      const est = previewAtk(p, 7 * (cardObj.level || 1), en, false).val;
      if (en.hp + en.block <= est) return "stone_lethal";
    }
    if (cardObj.id === "uno_reverse" && en.nextMoves && en.nextMoves[0] && !en.nextMoves[0].isTaxBill && ENEMY_REACTIONS.cardHover.uno_reverse_big) {
      const inc = (en.nextMoves[0].dmg + en.statuses.annoyedAtk) * (en.doubleNextAttack ? 2 : 1);
      if (inc >= 10) return "uno_reverse_big";
    }
    return cardObj.id;
  };

  const tagHoverContext = (en, hKey) => {
    if (["fighter_jet", "rocket_launcher", "owner_10s", "polycule", "curse_of_ra", "gun_blue", "gun_full", "gun_ammo_blue", "biohazard_poisoned"].includes(hKey)) {
      en._lastDialog = { kind: "hoverBeg", cardId: cardObj.id, ts: now };
    } else if (hKey === "matchstick_oiled") {
      en._lastDialog = { kind: "oilWarn", cardId: cardObj.id, ts: now };
    } else if (hKey === "gun_empty") {
      en._lastDialog = { kind: "emptyGunTaunt", ts: now };
    } else if (hKey === "bribe_broke") {
      en._lastDialog = { kind: "brokeBribeMock", ts: now };
    } else if (hKey === "slap" || hKey === "stick" || hKey === "pocket_lint" || hKey === "stone") {
      en._lastDialog = { kind: "weakTaunt", prevCard: def ? def.name : cardObj.id, ts: now };
    }
  };

  lastCardHoverReactTs = now;
  lastCardHoverUid = cardObj.uid;

  if (isMassiveAoe) {
    alive.forEach((en) => {
      const key = getKeyFor(en);
      if (en.typeId === "drunkguy" && Math.random() < 0.6) {
        const dLines = ENEMY_REACTIONS.enemySpecificCard.drunkguy[cardObj.id] || ENEMY_REACTIONS.drunkOblivious;
        setEnemyDialog(en, dLines, true, getDialogueCtx(p, en), false);
        return;
      }
      const lines =
        ENEMY_REACTIONS.enemySpecificCard[en.typeId]?.[cardObj.id] ||
        ENEMY_REACTIONS.cardHover[key] ||
        ENEMY_REACTIONS.bigHand[key];
      if (lines) {
        tagHoverContext(en, key);
        setEnemyDialog(en, lines, true, getDialogueCtx(p, en), false);
      }
    });
    return;
  }

  const targeted = getTargetEnemy(preferredTargetIdx);
  const isSingleTargetHover = Boolean(
    targeted && targeted.hp > 0 && targeted.statuses.stunned <= 0 &&
    ["slap", "punch", "stick", "stone", "baton", "brick", "crowbar", "matchstick", "slipper", "pocket_lint", "taser", "poison", "biohazard", "curse_of_ra", "onion", "oilrina", "bald", "bribe", "polycule", "fake_bill", "snatch", "gun", "pitchfork", "hellfire_pepper", "smite"].includes(cardObj.id)
  );
  const biasedPool = alive.filter((e) => (ENEMY_CARD_BIAS[e.typeId] || []).includes(cardObj.id) || ENEMY_REACTIONS.enemySpecificCard[e.typeId]?.[cardObj.id]);
  const speaker = isSingleTargetHover
    ? targeted
    : pickNextSpeaker(biasedPool.length > 0 && Math.random() < 0.65 ? biasedPool : alive);
  const hoverKey = getKeyFor(speaker);
  const lvl = cardObj.level || 1;
  const estDmg = def && def.damage ? previewAtk(p, def.damage * lvl, speaker, false).val : 0;
  const extraCtx = {
    lastCard: def ? def.name : cardObj.id,
    tapedPlus: fmtBigNum(Math.max(0, lvl - 1)),
    dmgStr: fmtBigNum(estDmg)
  };
  let lines = null;
  if (lvl >= 3 && def && def.damage && ENEMY_REACTIONS.tapedCard) {
    lines = estDmg >= 1000 ? ENEMY_REACTIONS.tapedCard.cosmic : estDmg >= 40 ? ENEMY_REACTIONS.tapedCard.crazy : ENEMY_REACTIONS.tapedCard.mild;
  } else {
    lines =
      ENEMY_REACTIONS.enemySpecificCard[speaker.typeId]?.[cardObj.id] ||
      ENEMY_REACTIONS.cardHover[hoverKey] ||
      ENEMY_REACTIONS.bigHand[hoverKey];
  }
  if (!lines) return;

  tagHoverContext(speaker, hoverKey);
  setEnemyDialog(speaker, lines, true, getDialogueCtx(p, speaker, extraCtx), false);
}

function tryDialogueFollowUp(speaker, p, cardId, info = {}) {
  if (!speaker || speaker.hp <= 0) return false;
  const now = Date.now();
  const prev = speaker._lastDialog;

  if (prev && now - prev.ts < 14000) {
    if (prev.kind === "surrenderDenied") {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterSurrenderDenied, false, getDialogueCtx(p, speaker), true);
    }
    if (prev.kind === "oilWarn" && cardId === "matchstick" && info.ignited) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterOilWarn, false, getDialogueCtx(p, speaker), true);
    }
    if (prev.kind === "hoverBeg" && prev.cardId === cardId) {
      speaker._lastDialog = null;
      const def = CARD_LIBRARY[cardId];
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterHoverBeg, false, getDialogueCtx(p, speaker, { lastCard: def ? def.name : cardId }), true);
    }
    if (prev.kind === "unplayableMock" && prev.cardId === cardId && EXTRA_DIALOGUE.followUp.afterUnplayableMock) {
      speaker._lastDialog = null;
      const def = CARD_LIBRARY[cardId];
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterUnplayableMock, false, getDialogueCtx(p, speaker, { lastCard: def ? def.name : cardId }), true);
    }
    if (prev.kind === "brokeBribeMock" && cardId === "bribe" && p && p.bux < 15 && EXTRA_DIALOGUE.followUp.afterBrokeBribe) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterBrokeBribe, false, getDialogueCtx(p, speaker), true);
    }
    if (prev.kind === "emptyGunTaunt" && (cardId === "gun_ammo" || cardId === "gun_ammo_blue")) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterEmptyGunReload, false, getDialogueCtx(p, speaker), true);
    }
    if (prev.kind === "blockBrag" && (info.brokeBlock || cardId === "crowbar")) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterBlockBragBreak, false, getDialogueCtx(p, speaker), true);
    }
    if (prev.kind === "evadeBrag" && (info.dealt || 0) > 0 && EXTRA_DIALOGUE.followUp.afterEvadeBragHit) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterEvadeBragHit, false, getDialogueCtx(p, speaker), true);
    }
    if (prev.kind === "weakTaunt" && (info.dealt || 0) >= 12) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterWeakTauntSmash, false, getDialogueCtx(p, speaker, { prevCard: prev.prevCard, maxHit: info.dealt }), true);
    }
    if (prev.kind === "helpedMe" && (info.dealt || 0) > 0) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterHealedThenHit, false, getDialogueCtx(p, speaker), true);
    }
    if (prev.kind === "beef" && Math.random() < 0.72) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterBeef, false, getDialogueCtx(p, speaker, { other: prev.other }), true);
    }
    if (prev.kind === "playerTaunt" && EXTRA_DIALOGUE.followUp.afterPlayerTauntHit) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterPlayerTauntHit, false, getDialogueCtx(p, speaker), true);
    }
    if (prev.kind === "whiff" && EXTRA_DIALOGUE.followUp.afterWhiffTaunt) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterWhiffTaunt, false, getDialogueCtx(p, speaker), true);
    }
    if (prev.kind === "taunt" && Math.random() < 0.65) {
      speaker._lastDialog = null;
      return setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterTaunt, false, getDialogueCtx(p, speaker), true);
    }
  }

  if (info.isHeal && info.healedAlly) {
    const mockers = livingEnemies().filter((e) => e._lastDialog && e._lastDialog.kind === "lowHpTaunt" && now - e._lastDialog.ts < 14000);
    if (mockers.length > 0 && Math.random() < 0.75) {
      const m = mockers[0];
      m._lastDialog = null;
      return setEnemyDialog(m, EXTRA_DIALOGUE.followUp.afterLowHpHeal, false, getDialogueCtx(p, m), true);
    }
  }

  const endBaiters = livingEnemies().filter((e) => e._lastDialog && e._lastDialog.kind === "endTurnTaunt" && now - e._lastDialog.ts < 10000);
  if (endBaiters.length > 0 && Math.random() < 0.55) {
    const eb = endBaiters[0];
    eb._lastDialog = null;
    return setEnemyDialog(eb, EXTRA_DIALOGUE.followUp.afterEndTurnBait, false, getDialogueCtx(p, eb), true);
  }

  return false;
}

function reactEnemiesToCard(cardId, p = null, preferredTarget = null, info = {}) {
  const alive = livingEnemies();
  if (alive.length === 0) return;

  const def = CARD_LIBRARY[cardId];
  const isSingleTarget = Boolean(
    preferredTarget &&
      preferredTarget.hp > 0 &&
      !(def && def.aoe) &&
      ["slap", "punch", "stick", "stone", "baton", "brick", "crowbar", "matchstick", "slipper", "pocket_lint", "taser", "poison", "biohazard", "curse_of_ra", "onion", "oilrina", "bald", "bribe", "polycule", "fake_bill", "snatch", "pitchfork", "hellfire_pepper", "smite"].includes(cardId)
  );

  if (isSingleTarget && preferredTarget) {
    const rival = alive.find((e) => e !== preferredTarget && e._lastDialog && e._lastDialog.kind === "beef" && e._lastDialog.otherUid === preferredTarget.uid && Date.now() - e._lastDialog.ts < 15000);
    if (rival && Math.random() < 0.65) {
      const tName = (ENEMY_TYPES[preferredTarget.typeId] && ENEMY_TYPES[preferredTarget.typeId].name) || preferredTarget.typeId;
      rival._lastDialog = null;
      setEnemyDialog(rival, EXTRA_DIALOGUE.followUp.afterBeefTargetHit, false, getDialogueCtx(p, rival, { other: tName }), true);
    }
  }

  let speaker = null;
  if (isSingleTarget) {
    speaker = preferredTarget;
  } else {
    const biasPool = alive.filter((e) => (ENEMY_CARD_BIAS[e.typeId] || []).includes(cardId) || ENEMY_REACTIONS.enemySpecificCard[e.typeId]?.[cardId]);
    if (biasPool.length > 0 && Math.random() < 0.7) speaker = pickNextSpeaker(biasPool);
    else speaker = pickNextSpeaker(alive);
  }
  if (!speaker || speaker.hp <= 0) return;

  if (!speaker.hitCountByCard) speaker.hitCountByCard = {};
  if (isSingleTarget) {
    speaker.hitCountByCard[cardId] = (speaker.hitCountByCard[cardId] || 0) + 1;
    speaker.totalHitsTaken = (speaker.totalHitsTaken || 0) + 1;
  }
  const hitCount = speaker.hitCountByCard[cardId] || 1;
  const ctx = getDialogueCtx(p, speaker, {
    hitCount,
    lastCard: def ? def.name : cardId,
    other: speaker._lastDialog ? speaker._lastDialog.other : undefined
  });

  if (isSingleTarget && speaker.hp === 1 && (info.dealt || 0) > 0 && EXTRA_DIALOGUE.gameplayEvents.survivedOneHp) {
    setEnemyDialog(speaker, EXTRA_DIALOGUE.gameplayEvents.survivedOneHp, false, ctx, true);
    return;
  }

  if (isSingleTarget && hitCount >= 22) {
    speaker._lastDialog = null;
    setEnemyDialog(speaker, EXTRA_DIALOGUE.spamEscalated.tier4, false, ctx, true);
    return;
  }
  if (isSingleTarget && hitCount >= 12) {
    speaker._lastDialog = null;
    const spKey = speaker.typeId === "boss_merchant" ? "boss_merchant" : speaker.rank === "boss" ? "boss" : speaker.typeId;
    const pool = EXTRA_DIALOGUE.spamEnemySpecial[spKey] || EXTRA_DIALOGUE.spamEscalated.tier3;
    setEnemyDialog(speaker, pool, false, ctx, true);
    return;
  }
  if (isSingleTarget && hitCount >= 6) {
    speaker._lastDialog = null;
    const spKey = speaker.typeId === "boss_merchant" ? "boss_merchant" : speaker.rank === "boss" ? "boss" : speaker.typeId;
    const pool = EXTRA_DIALOGUE.spamEnemySpecial[spKey] || EXTRA_DIALOGUE.spamEscalated.tier2;
    setEnemyDialog(speaker, pool, false, ctx, true);
    return;
  }

  if (isSingleTarget && speaker.typeId === "karen" && (hitCount >= 3 || (speaker.totalHitsTaken >= 4 && (cardId === "slap" || cardId === "punch")))) {
    speaker._lastDialog = null;
    setEnemyDialog(speaker, EXTRA_DIALOGUE.spamEnemySpecial.karen, false, ctx, true);
    return;
  }

  if (isSingleTarget && hitCount >= 3) {
    speaker._lastDialog = null;
    const spamPool = EXTRA_DIALOGUE.spamCard[cardId] || EXTRA_DIALOGUE.spamCard.default;
    setEnemyDialog(speaker, spamPool, false, ctx, true);
    return;
  }

  if (tryDialogueFollowUp(speaker, p, cardId, info)) return;

  if (p && p.cardsPlayedThisTurn >= 6 && Math.random() < 0.42) {
    setEnemyDialog(speaker, EXTRA_DIALOGUE.gameplayEvents.cardSpamTurn, false, ctx, true);
    return;
  }

  if ((cardId === "adrenaline" || cardId === "card_trick") && state.waveMemory && state.waveMemory.totalCardsDrawn >= 10 && Math.random() < 0.45) {
    setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterDrawSpam, false, ctx, true);
    return;
  }

  if (speaker.hp > 0 && speaker.hp <= 3 && Math.random() < 0.55) {
    setEnemyDialog(speaker, ENEMY_REACTIONS.situationalEnemy.barelyAlive, false, ctx, true);
    return;
  }

  const dealtVal = info.dealt || 0;
  const cardPlus = info.cardLevel ? info.cardLevel - 1 : 0;
  const enrichedCtx = {
    ...ctx,
    tapedPlus: fmtBigNum(Math.max(0, cardPlus)),
    dmgStr: fmtBigNum(dealtVal)
  };
  const isSuperBoss = speaker.typeId === "boss_gunsmith" || speaker.typeId === "boss_merchant";
  if (cardPlus >= 2 && dealtVal >= 20 && (!isSuperBoss || dealtVal >= speaker.maxHp * 0.1) && ENEMY_REACTIONS.tapedCard) {
    const tPool = dealtVal >= 1000 ? ENEMY_REACTIONS.tapedCard.cosmic : dealtVal >= 45 ? ENEMY_REACTIONS.tapedCard.crazy : ENEMY_REACTIONS.tapedCard.mild;
    setEnemyDialog(speaker, tPool, false, enrichedCtx, true);
    return;
  }

  if (isLiteralGodPlayer(p) && ENEMY_REACTIONS.literalGodMoments) {
    const isSuperOrGod = speaker.typeId === "boss_god" || speaker.typeId === "boss_merchant" || speaker.typeId === "boss_gunsmith";
    if (!isSuperOrGod) {
      const gFallback = dealtVal >= 500 && ENEMY_REACTIONS.literalGodMoments.opCard ? ENEMY_REACTIONS.literalGodMoments.opCard : ENEMY_REACTIONS.literalGodMoments.cardPlayed;
      const gPool = dealtVal >= 500 ? gFallback : (typeof window.pickLiteralGodPool === "function" ? window.pickLiteralGodPool(p, speaker, gFallback) : gFallback);
      if (gPool) {
        setEnemyDialog(speaker, gPool, false, enrichedCtx, true);
        return;
      }
    } else if (ENEMY_REACTIONS.literalGodByType && ENEMY_REACTIONS.literalGodByType[speaker.typeId] && Math.random() < 0.35) {
      setEnemyDialog(speaker, ENEMY_REACTIONS.literalGodByType[speaker.typeId], false, enrichedCtx, true);
      return;
    }
  }

  const specific = ENEMY_REACTIONS.enemySpecificCard[speaker.typeId]?.[cardId];
  if (specific) {
    setEnemyDialog(speaker, specific, false, enrichedCtx, true);
    return;
  }

  if (
    (speaker.typeId === "boss_gunsmith" || speaker.typeId === "boss_merchant") &&
    dealtVal < speaker.maxHp * 0.25 &&
    ENEMY_REACTIONS.bossCardFallback &&
    ENEMY_REACTIONS.bossCardFallback[speaker.typeId]
  ) {
    setEnemyDialog(speaker, ENEMY_REACTIONS.bossCardFallback[speaker.typeId], false, enrichedCtx, true);
    return;
  }

  const lines = ENEMY_REACTIONS.cardPlayed[cardId];
  if (!lines) return;
  setEnemyDialog(speaker, lines, false, enrichedCtx, true);
}

function reactEnemiesToAllyDeath(deadEnemy, killMethod = "normal") {
  allyDiedThisPlay = true;
  dialogueLockUntil = Date.now() + 2800;
  const survivors = livingEnemies();
  if (survivors.length === 0) {
    if (killMethod === "nuke" || killMethod === "shot") {
      setEnemyRawDialog(deadEnemy, randomFrom(ENEMY_REACTIONS.nukedLastWords), false, true);
    }
    return;
  }
  const ap = activePlayer();
  const tmpl = ENEMY_TYPES[deadEnemy.typeId];
  const deadName = (tmpl && tmpl.name ? tmpl.name : deadEnemy.typeId).toLowerCase();
  const lastKill =
    state.runMemory && Array.isArray(state.runMemory.killedHistory) && state.runMemory.killedHistory.length > 0
      ? state.runMemory.killedHistory[state.runMemory.killedHistory.length - 1]
      : null;
  const wasSlapKill = Boolean(lastKill && lastKill.card === "slap");

  survivors.forEach((speaker) => {
    const ctx = getDialogueCtx(ap, speaker, { name: deadName, other: deadName });
    if (speaker.typeId === "drunkguy") {
      setEnemyDialog(speaker, ENEMY_REACTIONS.drunkOblivious, false, ctx, true);
      return;
    }
    if (speaker._lastDialog && speaker._lastDialog.kind === "beef" && speaker._lastDialog.otherUid === deadEnemy.uid) {
      speaker._lastDialog = null;
      setEnemyDialog(speaker, EXTRA_DIALOGUE.followUp.afterBeefKill, false, ctx, true);
      return;
    }
    if (
      ap &&
      isLiteralGodPlayer(ap) &&
      speaker.typeId !== "boss_god" &&
      speaker.typeId !== "boss_merchant" &&
      speaker.typeId !== "boss_gunsmith" &&
      ENEMY_REACTIONS.literalGodMoments &&
      ENEMY_REACTIONS.literalGodMoments.allyDied
    ) {
      setEnemyDialog(speaker, ENEMY_REACTIONS.literalGodMoments.allyDied, false, ctx, true);
    } else if (deadEnemy.isSummoned && speaker.rank === "boss" && ENEMY_REACTIONS.newSystems && ENEMY_REACTIONS.newSystems.minionDied) {
      setEnemyDialog(speaker, ENEMY_REACTIONS.newSystems.minionDied, false, ctx, true);
    } else if (wasSlapKill && ENEMY_REACTIONS.slapKillWitness) {
      setEnemyDialog(speaker, ENEMY_REACTIONS.slapKillWitness, false, ctx, true);
    } else if (killMethod === "shot") {
      const bAfter = ap ? ap.gunBullets : 0;
      const pool = bAfter === 0 ? ENEMY_REACTIONS.teammateShotOne : bAfter >= 4 ? ENEMY_REACTIONS.teammateShotFull : ENEMY_REACTIONS.teammateShot;
      setEnemyDialog(speaker, pool, false, ctx, true);
    } else if (killMethod === "nuke") {
      setEnemyDialog(speaker, ENEMY_REACTIONS.teammateNuked, false, ctx, true);
    } else if (survivors.length === 1 && state.enemies.length >= 2 && ENEMY_REACTIONS.situationalEnemy.lastStanding && Math.random() < 0.45) {
      setEnemyDialog(speaker, ENEMY_REACTIONS.situationalEnemy.lastStanding, false, ctx, true);
    } else {
      setEnemyDialog(speaker, ENEMY_REACTIONS.teammateDead, false, ctx, true);
    }
  });
}

function showFloatingCardTip(anchorEl, cardObj, playerRef, isUpgradePreview = false) {
  if (!els.floatingCardTip || !anchorEl || !cardObj) return;
  const def = CARD_LIBRARY[cardObj.id];
  if (!def) return;
  const lvl = cardObj.level || 1;
  const plus = lvl > 1 ? ` +${lvl - 1}` : "";

  if (isUpgradePreview) {
    const nextCard = { ...cardObj, level: lvl + 1 };
    const nowDesc = getCardDesc(cardObj, playerRef, true, true);
    const nextDesc = getCardDesc(nextCard, playerRef, true, true);
    els.floatingCardTip.innerHTML = `
      <strong>${escapeHtml(def.name)}${plus} &rarr; +${lvl}</strong>
      <div class="tip-upg-now"><span>Now:</span> ${nowDesc}</div>
      <div class="tip-upg-next"><span>After +1:</span> ${nextDesc}</div>
    `;
  } else {
    const descHtml = getCardDesc(cardObj, playerRef, true, true);
    els.floatingCardTip.innerHTML = `<strong>${escapeHtml(def.name)}${plus}</strong><div>${descHtml}</div>`;
  }

  els.floatingCardTip.classList.remove("hidden");
  const rect = anchorEl.getBoundingClientRect();
  const tipRect = els.floatingCardTip.getBoundingClientRect();

  let left = rect.left + rect.width / 2 - tipRect.width / 2;
  left = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, left));

  let top = rect.top - tipRect.height - 10;
  if (top < 8) {
    top = Math.min(window.innerHeight - tipRect.height - 8, rect.bottom + 10);
  }

  els.floatingCardTip.style.left = `${Math.round(left)}px`;
  els.floatingCardTip.style.top = `${Math.round(top)}px`;
}

function hideFloatingCardTip() {
  if (els.floatingCardTip) els.floatingCardTip.classList.add("hidden");
}

function attachFloatingCardTip(cardEl, cardObj, playerRef, isUpgradePreview = false) {
  cardEl.addEventListener("mouseenter", () => showFloatingCardTip(cardEl, cardObj, playerRef, isUpgradePreview));
  cardEl.addEventListener("mouseleave", hideFloatingCardTip);
}

function getPingContainer(scope) {
  if (scope === "map" && els.mapOverlay && !els.mapOverlay.classList.contains("hidden")) {
    return els.mapOverlay.querySelector(".map-overlay-box") || els.gameContainer;
  }
  if (scope === "modal" && els.modalOverlay && !els.modalOverlay.classList.contains("hidden")) {
    return els.modalOverlay.querySelector(".modal-box") || els.gameContainer;
  }
  return els.gameContainer;
}

function renderPingMarker(data) {
  if (!els.pingLayer || !data) return;
  const container = getPingContainer(data.scope || "game");
  if (!container) return;
  const rect = container.getBoundingClientRect();
  const x = rect.left + Math.max(0, Math.min(1, Number(data.rx) || 0.5)) * rect.width;
  const y = rect.top + Math.max(0, Math.min(1, Number(data.ry) || 0.5)) * rect.height;

  while (els.pingLayer.children.length >= 25) {
    els.pingLayer.firstElementChild.remove();
  }

  const marker = document.createElement("div");
  marker.className = "ping-marker";
  marker.style.left = `${Math.round(x)}px`;
  marker.style.top = `${Math.round(y)}px`;

  const ring = document.createElement("div");
  ring.className = "ping-ring";
  marker.appendChild(ring);

  const pin = document.createElement("div");
  pin.className = "ping-icon";
  pin.innerHTML = `<svg viewBox="0 0 28 34" width="24" height="30" aria-hidden="true">
    <path d="M14 32 L5 18 A10.5 10.5 0 1 1 23 18 Z" fill="#ff3b3b" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="14" cy="12.5" r="4" fill="#fff"/>
  </svg>`;
  marker.appendChild(pin);

  if (data.playerName) {
    const who = document.createElement("div");
    who.className = "ping-who";
    who.textContent = data.playerName;
    marker.appendChild(who);
  }

  els.pingLayer.appendChild(marker);
  playSfx("ping", false);
  setTimeout(() => marker.remove(), 1450);
}

function playSfx(name, broadcast = true) {
  if (broadcast && net.mode === "host") broadcastToClients({ type: "sfx", name });
  if (sfxEnabled && sfxVolume > 0 && typeof SFX !== "undefined") SFX.play(name);
}

function triggerScreenFx(fxClass, shakeType = "", broadcast = true) {
  if (broadcast && net.mode === "host") broadcastToClients({ type: "fx", fxClass, shakeType });
  if (fxClass) {
    els.screenFx.className = "screen-fx";
    void els.screenFx.offsetWidth;
    els.screenFx.classList.add(fxClass);
  }
  if (shakeType) {
    const arenaEl = document.querySelector(".arena") || els.gameContainer;
    arenaEl.classList.remove("screen-shake", "screen-shake-hard", "screen-wobble");
    void arenaEl.offsetWidth;
    arenaEl.classList.add(shakeType);
    setTimeout(() => {
      arenaEl.classList.remove("screen-shake", "screen-shake-hard", "screen-wobble");
    }, 500);
  }
}

function getAnchorCoords(anchor) {
  const layerRect = els.floatLayer.getBoundingClientRect();
  if (!layerRect.width || !layerRect.height) return null;
  if (anchor && anchor.kind === "enemy" && typeof anchor.idx === "number") {
    const enemyEl = els.enemiesRow.children[anchor.idx];
    if (enemyEl) {
      const r = enemyEl.getBoundingClientRect();
      return { x: r.left - layerRect.left + r.width / 2, y: r.top - layerRect.top + r.height * 0.42 };
    }
  }
  if (anchor && anchor.kind === "player") {
    return { x: layerRect.width / 2, y: layerRect.height * 0.88 };
  }
  return null;
}

function spawnFloatText(text, styleClass = "fp-dmg", broadcast = true, anchor = null) {
  if (broadcast && net.mode === "host") broadcastToClients({ type: "float", text, styleClass, anchor });
  const el = document.createElement("div");
  el.className = `float-pop ${styleClass}`;
  el.textContent = text;
  el.style.setProperty("--fx", `${Math.round((Math.random() - 0.5) * 44)}px`);
  el.style.setProperty("--fr", `${Math.round((Math.random() - 0.5) * 12)}deg`);
  const pos = getAnchorCoords(anchor);
  if (pos) {
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
  }
  els.floatLayer.appendChild(el);
  setTimeout(() => el.remove(), 880);
}

function spawnExplosionFx(anchor = null, label = "BOOM!") {
  if (!els.fxBurstLayer) return;
  const burst = document.createElement("div");
  burst.className = "fx-burst";
  const pos = getAnchorCoords(anchor);
  if (pos) {
    burst.style.left = `${pos.x}px`;
    burst.style.top = `${pos.y}px`;
  } else {
    burst.style.left = "50%";
    burst.style.top = "45%";
  }

  burst.innerHTML = `<svg viewBox="0 0 120 120" class="fx-burst-svg" aria-hidden="true">
    <polygon points="60,4 74,34 108,20 88,50 116,66 84,78 96,112 64,90 42,116 40,82 6,78 32,54 14,24 46,38" fill="#ffe600" stroke="#000" stroke-width="5" stroke-linejoin="round"/>
    <polygon points="60,20 70,42 94,34 80,54 100,66 76,74 84,96 62,80 46,98 46,74 22,70 40,56 28,36 50,46" fill="#ff2e2e" stroke="#000" stroke-width="3"/>
  </svg><span class="fx-burst-lbl">${label}</span>`;

  els.fxBurstLayer.appendChild(burst);

  tryLoadOptionalArt("webp/fx_explosion.webp", (url) => {
    if (burst.isConnected) {
      burst.innerHTML = `<img src="${url}" class="fx-burst-img" alt="boom" /><span class="fx-burst-lbl">${label}</span>`;
    }
  });
  setTimeout(() => burst.remove(), 560);
}

function waitMs(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

function randomFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function activePlayer() {
  return state.players[state.activePlayerIdx];
}

function viewedPlayer() {
  if (net.mode === "solo") return state.players[0];
  return state.players[net.myPlayerIdx] || state.players[0];
}

function displayedPlayerIdx() {
  if (net.mode === "solo") return 0;
  if (state.activePlayerIdx >= 0 && state.activePlayerIdx < state.players.length) return state.activePlayerIdx;
  return net.myPlayerIdx;
}

function displayedPlayer() {
  return state.players[displayedPlayerIdx()] || viewedPlayer();
}

function isMyTurn() {
  if (state.busy || state.gameOver || state.onTitleScreen) return false;
  if (net.mode === "solo") return true;
  if ((state.isMerchantFight || state.isGunsmithFight) && Array.isArray(state.merchantParticipants) && !state.merchantParticipants.includes(net.myPlayerIdx)) return false;
  return state.activePlayerIdx === net.myPlayerIdx;
}

function livingPlayers() {
  return state.players.filter((p) => p.hp > 0 && !p.disconnected);
}

function isPlayerInFight(p) {
  if (!p) return false;
  if ((!state.isMerchantFight && !state.isGunsmithFight) || !Array.isArray(state.merchantParticipants)) return true;
  const idx = state.players.indexOf(p);
  return state.merchantParticipants.includes(idx);
}

function battlePlayers() {
  const alive = livingPlayers();
  if ((!state.isMerchantFight && !state.isGunsmithFight) || !Array.isArray(state.merchantParticipants)) return alive;
  return alive.filter((p) => state.merchantParticipants.includes(state.players.indexOf(p)));
}

function initPlayerForBattle(p) {
  p.block = 0;
  p.fightMaxEnergyBonus = 0;
  p.nextTurnEnergyPenalty = 0;
  p.nextTurnEnergyBonus = 0;
  p.energy = getEffectiveMaxEnergy(p);
  p.usedSpeedloader = false;
  p.snatchUsesThisFight = 0;
  p.cardsPlayedThisTurn = 0;
  p.tookUnblockedDmgThisFight = false;
  p.hangoverPending = p.classId === "drunkard";
  p.fightPowers = { bunningsSnag: 0, tinfoilHat: 0, pyramidScheme: 0 };
  p.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 };
  p.drawPile = shuffle(p.masterDeck.map((c) => makeCard(c.id, c.level)));
  ensurePlayerGuns(p);
  p.hand = [];
  p.guns.forEach((g) => {
    g.firedThisTurn = false;
    g.usedSpeedloader = false;
    p.hand.push(makeCard("gun", 1, { gunId: g.id }));
    if (g.hasMag) p.hand.push(makeCard("gun_mag", 1, { gunId: g.id }));
  });
  if (p.hp > 0 && hasRelic(p, "onion_ring")) p.hand.push(makeCard("onion", 1));
  if (p.hp > 0 && hasRelic(p, "air_superiority")) p.hand.push(makeCard("fighter_jet", 1));
  if (p.hp > 0) drawCards(p, Math.max(0, getDrawTarget(p) - p.hand.length));
}

function applyMerchantJoin(playerIdx) {
  if (!state.isMerchantFight && !state.isGunsmithFight) return;
  const p = state.players[playerIdx];
  if (!p || p.disconnected || p.hp <= 0) return;
  if (!Array.isArray(state.merchantParticipants)) state.merchantParticipants = [];
  if (state.merchantParticipants.includes(playerIdx)) return;
  state.merchantParticipants.push(playerIdx);
  if (state.merchantSpectators) delete state.merchantSpectators[playerIdx];
  initPlayerForBattle(p);
  state.enemies.forEach((e) => {
    if (e.hp > 0) {
      rollEnemyMoves(e);
      const jLabel = isLiteralGodPlayer(p) ? "god." : p.name.toUpperCase();
      setEnemyRawDialog(e, `OH, ${jLabel} WANTS SMOKE TOO?!`, false, true);
    }
  });
  playSfx("reload");
  showBanner(`${p.name.toUpperCase()} JOINED!`, "banner-bang");
  log(`${p.name} jumped into the Merchant fight!`);
  syncOnline();
  render();
}

function applyMerchantSpectate(playerIdx) {
  if (!state.isMerchantFight && !state.isGunsmithFight) return;
  if (!state.merchantSpectators) state.merchantSpectators = {};
  state.merchantSpectators[playerIdx] = true;
  playSfx("card", false);
  log(`${state.players[playerIdx] ? state.players[playerIdx].name : "player"} chose to spectate the Merchant fight.`);
  syncOnline();
  render();
}

function bumpMerchantGrudgeForParticipants() {
  const isGs = Boolean(state.isGunsmithFight);
  const store = isGs ? (state.gunsmithGrudge || (state.gunsmithGrudge = {})) : (state.merchantGrudge || (state.merchantGrudge = {}));
  const parts = Array.isArray(state.merchantParticipants) ? state.merchantParticipants : [0];
  parts.forEach((idx) => {
    const pl = state.players[idx];
    if (!pl) return;
    const key = (pl.name || "").toLowerCase();
    store[key] = (store[key] || 0) + 1;
  });
}

function applyMerchantEscape(playerIdx, method) {
  if ((!state.isMerchantFight && !state.isGunsmithFight) || state.busy) return;
  const p = state.players[playerIdx];
  const merch = state.enemies.find((e) => e.hp > 0 && (e.typeId === "boss_merchant" || e.typeId === "boss_gunsmith"));
  if (!p || !merch) return;
  const isGs = merch.typeId === "boss_gunsmith";
  const eIdx = state.enemies.indexOf(merch);
  const finishEscape = (note) => {
    bumpMerchantGrudgeForParticipants();
    state.isMerchantFight = false;
    state.isGunsmithFight = false;
    state.merchantParticipants = null;
    state.merchantSpectators = {};
    state.lastRelicEligible = null;
    state.enemies = [];
    state.busy = false;
    playSfx("yeet");
    showBanner(isGs ? "ESCAPED FORGE!" : "ESCAPED COLES!", "banner-click");
    log(`${note} (${isGs ? "Gunsmith remembers - +50% ADDCOUNT next forge!" : "Merchant remembers - ADDCOUNT next shop!"})`);
    openPathChoices();
  };

  if (method === "bribe") {
    if (p.bux < 40) {
      log(isGs ? "need 40 le coin to toss a distraction at the anvil!" : "need 40 le coin to toss a decoy receipt!");
      return;
    }
    p.bux -= 40;
    finishEscape(isGs ? `${p.name} threw 40 le coin at the anvil and bolted!` : `${p.name} threw 40 le coin at the register and bolted!`);
  } else if (method === "smoke") {
    const sIdx = p.hand.findIndex((c) => ["smoke_grenade", "flashbang", "fire_extinguisher"].includes(c.id));
    if (sIdx === -1) {
      log("need smoke grenade, flashbang, or fire extinguisher in hand!");
      return;
    }
    const used = p.hand.splice(sIdx, 1)[0];
    p.discardPile.push(used);
    finishEscape(isGs ? `${p.name} popped ${CARD_LIBRARY[used.id].name} and slipped out the forge shutter!` : `${p.name} popped ${CARD_LIBRARY[used.id].name} and escaped through Aisle 3!`);
  } else if (method === "talk") {
    const chance = p.classId === "scammer" ? 0.7 : 0.4;
    if (Math.random() < chance) {
      finishEscape(isGs ? `${p.name} smooth-talked the Gunsmith and backed out of the forge!` : `${p.name} smooth-talked the Merchant and slipped out!`);
    } else {
      merch.statuses.annoyed += 1;
      merch.statuses.annoyedAtk += 1;
      rollEnemyMoves(merch);
      setEnemyRawDialog(merch, isGs ? "NICE TRY, PAY THE FORGE TOLL!!" : "NICE TRY, NO REFUNDS!!", false, true);
      playSfx("click");
      spawnFloatText("FAILED! +ANNOYED", "fp-dmg", true, eIdx >= 0 ? { kind: "enemy", idx: eIdx } : null);
      log(`${p.name} failed to smooth-talk ${isGs ? "the Gunsmith" : "the Merchant"} (+annoyed)!`);
      syncOnline();
      render();
    }
  } else {
    const chance = merch.statuses.stunned > 0 || merch.statuses.oiled > 0 ? 1 : 0.55;
    if (Math.random() < chance) {
      finishEscape(isGs ? `${p.name} sprinted out the back-alley forge!` : `${p.name} sprinted out the automatic doors!`);
    } else {
      if (!hasRelic(p, "god_mode")) p.hp = Math.max(0, p.hp - 8);
      playSfx("playerHurt");
      triggerScreenFx("fx-hurt", "screen-shake");
      spawnFloatText("-8 TRIPPED!", "fp-dmg", true, { kind: "player" });
      log(isGs ? `${p.name} tripped over a hot anvil trying to run (-8 hp)!` : `${p.name} slipped on a wet-floor sign trying to run (-8 hp)!`);
      if (p.hp <= 0) checkPlayersDead();
      else {
        syncOnline();
        render();
      }
    }
  }
}

function applyPlayerSay(playerIdx, mode, presetIdx = -1) {
  const p = state.players[playerIdx];
  const alive = livingEnemies();
  if (!p || alive.length === 0) return;
  const target = getTargetEnemy() || alive[0];
  const others = alive.filter((e) => e !== target);
  const other = others.length > 0 ? others[0] : null;
  const targetName = (ENEMY_TYPES[target.typeId] && ENEMY_TYPES[target.typeId].name) || target.typeId;
  const otherName = other ? ((ENEMY_TYPES[other.typeId] && ENEMY_TYPES[other.typeId].name) || other.typeId) : "that guy";
  const dCtx = getDialogueCtx(p, target, { target: targetName, other: otherName, aName: targetName });
  const presets = window.PLAYER_TAUNT_PRESETS || {};
  const pickFrom = (arr) => {
    if (!Array.isArray(arr) || arr.length === 0) return "square up {target}";
    const i = typeof presetIdx === "number" && presetIdx >= 0 && presetIdx < arr.length ? presetIdx : Math.floor(Math.random() * arr.length);
    return arr[i];
  };

  const pool = mode === "vsEnemy"
    ? ((presets.vsEnemy && presets.vsEnemy[target.typeId]) || presets.roast || [])
    : (presets[mode] || presets.roast || []);
  const line = formatDialogueLine(pickFrom(pool), dCtx);
  log(`"${line}"`, { kind: "player", actor: p.name });

  if (mode === "beef" && other) {
    target.beefTargetUid = other.uid;
    other.beefTargetUid = target.uid;
    target._lastDialog = { kind: "beef", other: otherName, otherUid: other.uid, ts: Date.now() };
    other._lastDialog = { kind: "beef", other: targetName, otherUid: target.uid, ts: Date.now() };
    setEnemyRawDialog(target, `HOLD ON ${otherName.toUpperCase()}, DID U SAY THAT?!`, true, true, dCtx);
    const pLabel = isLiteralGodPlayer(p) ? "god." : p.name.toUpperCase();
    setEnemyRawDialog(other, `WHO, ME?! ${targetName.toUpperCase()} STOP BELIEVING ${pLabel}!!`, true, true, dCtx);
    playSfx("vine_boom");
  } else if (mode === "roast" || mode === "vsEnemy" || mode === "mindgames") {
    if (!target._tauntedThisWave && (mode === "roast" || mode === "vsEnemy")) {
      target._tauntedThisWave = true;
      target.statuses.annoyed += 1;
      if (target.statuses.annoyedAtk === 0) target.statuses.annoyedAtk = 1;
      rollEnemyMoves(target);
    }
    target._lastDialog = { kind: "playerTaunt", ts: Date.now() };
    const pTier = typeof window.getPowerTier === "function" ? window.getPowerTier(p, target) : "even";
    const isLitGod = getPlayerRepTitle(p) === "god.";
    const tMood = target.typeId === "boss_gunsmith"
      ? "gunsmithCocky"
      : target.typeId === "boss_merchant"
      ? "merchantCocky"
      : isLitGod && ENEMY_REACTIONS.playerTauntReply && ENEMY_REACTIONS.playerTauntReply.literalGod
      ? "literalGod"
      : pTier === "god"
      ? "existential"
      : pTier === "doomed"
      ? "pitying"
      : mode === "mindgames"
      ? "panicking"
      : (typeof window.updateEnemyMood === "function" ? window.updateEnemyMood(target) : "salty");
    const tPool = (ENEMY_REACTIONS.playerTauntReply && ENEMY_REACTIONS.playerTauntReply[tMood]) || ["WHO DO U THINK U ARE TALKING TO?!"];
    setEnemyDialog(target, tPool, true, dCtx, true);
    playSfx(mode === "mindgames" ? "click" : "honk");
  } else {
    target._lastDialog = { kind: "playerTaunt", ts: Date.now() };
    const tMood = typeof window.updateEnemyMood === "function" ? window.updateEnemyMood(target) : "cocky";
    const tPool = (ENEMY_REACTIONS.playerTauntReply && ENEMY_REACTIONS.playerTauntReply[tMood]) || ["talk less, play a card {player}!"];
    setEnemyDialog(target, tPool, true, dCtx, true);
    playSfx("card");
  }
  syncOnline();
  render();
}

function endMerchantFightToMap(msg) {
  state.players.forEach((pl, idx) => {
    if (!pl.disconnected && pl.hp <= 0 && Array.isArray(state.merchantParticipants) && state.merchantParticipants.includes(idx)) {
      pl.hp = Math.max(1, Math.ceil(pl.maxHp * 0.2));
    }
  });
  state.isMerchantFight = false;
  state.isGunsmithFight = false;
  state.merchantParticipants = null;
  state.merchantSpectators = {};
  state.lastRelicEligible = null;
  state.enemies = [];
  state.busy = false;
  playSfx("lose");
  showBanner("CLEANUP COMPLETE!", "banner-click");
  log(msg || "THE MERCHANT WIPED THE ATTACKERS AND LEFT!");
  openPathChoices();
}

function activeConnectedPlayers() {
  return state.players.filter((p) => !p.disconnected);
}

function livingEnemies() {
  return state.enemies.filter((e) => e.hp > 0);
}

function getTargetEnemy(preferredIdx = null) {
  const idxToUse = preferredIdx !== null ? preferredIdx : state.targetEnemyIdx;
  const chosen = state.enemies[idxToUse];
  if (chosen && chosen.hp > 0) return chosen;
  const idx = state.enemies.findIndex((e) => e.hp > 0);
  if (idx !== -1) {
    state.targetEnemyIdx = idx;
    return state.enemies[idx];
  }
  return null;
}

function log(msg, metaOverride = null) {
  state.battleLog = msg;
  if (els.battleLog) els.battleLog.textContent = msg;
  const meta = metaOverride || currentActionMeta;
  if (msg && !state.onTitleScreen && !state.pendingClassPick) {
    pushHistoryEntry({
      kind: meta ? meta.kind || "player" : "sys",
      cardId: meta ? meta.cardId : null,
      enemyType: meta ? meta.enemyType : null,
      actor: meta ? meta.actor : null,
      text: msg
    });
  }
}

let bannerTimeoutTimer = null;
function showBanner(text, type, broadcast = true) {
  if (els.effectBanner) {
    clearTimeout(bannerTimeoutTimer);
    els.effectBanner.textContent = text;
    els.effectBanner.className = `effect-banner ${type}`;
    bannerTimeoutTimer = setTimeout(() => {
      if (els.effectBanner) els.effectBanner.classList.add("hidden");
    }, 1200);
  }
  if (broadcast && net.mode === "host") broadcastToClients({ type: "banner", text, bannerType: type });
}

function isImmuneToControl(p) {
  return hasRelic(p, "rubber_gloves") || hasRelic(p, "god_mode") || hasRelic(p, "smith_apron") || Boolean(p && p.fightPowers && p.fightPowers.tinfoilHat > 0);
}

function createPlayer(name) {
  return {
    name,
    classId: "goofball",
    hp: 40,
    maxHp: 40,
    block: 0,
    bux: 30,
    energy: 3,
    baseMaxEnergy: 3,
    fightMaxEnergyBonus: 0,
    nextTurnEnergyPenalty: 0,
    nextTurnEnergyBonus: 0,
    hasGun: true,
    gunBullets: 1,
    gunBluePos: 0,
    guns: [createGun({ bullets: 1 })],
    gunFiredThisTurn: false,
    usedSpeedloader: false,
    snatchUsesThisFight: 0,
    cardsPlayedThisTurn: 0,
    tookUnblockedDmgThisFight: false,
    hangoverPending: false,
    disconnected: false,
    relics: [],
    fightPowers: { bunningsSnag: 0, tinfoilHat: 0, pyramidScheme: 0 },
    statuses: { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 },
    masterDeck: CLASS_LIBRARY.goofball.deck.map((id) => makeCard(id)),
    drawPile: [],
    hand: [],
    discardPile: []
  };
}

function getPartyThreatBonus() {
  const alive = livingPlayers();
  if (alive.length === 0) return 0;
  let totalScore = 0;
  alive.forEach((p) => {
    let s = 0;
    (p.relics || []).forEach((rid) => {
      const r = RELIC_LIBRARY[rid];
      s += r && r.boss ? 2.2 : 1;
    });
    (p.masterDeck || []).forEach((c) => {
      if ((c.level || 1) > 1) s += (c.level - 1) * 0.9;
      const def = CARD_LIBRARY[c.id];
      if (def && def.rarity === "rare") s += 0.8;
    });
    s += Math.max(0, (p.gunBullets || 0) - 1) * 0.7;
    if (p.gunBluePos > 0) s += 1.5;
    totalScore += s;
  });
  const avg = totalScore / alive.length;
  return Math.max(0, Math.floor((avg - 2.5) / 2.6));
}

function rollEnemyLevel(fightNum, nodeType) {
  let base = 1 + Math.floor(fightNum / 3);
  if (fightNum <= 2) base = 1;
  if (nodeType === "elite") base += 1;
  if (nodeType === "boss") base += 1;
  if (nodeType !== "boss") {
    if (state.nodeRisk === "easy") base -= 1;
    else if (state.nodeRisk === "hard") base += 1;
  }
  base += getPartyThreatBonus();
  return Math.max(1, base + (Math.random() < 0.2 ? 1 : 0));
}

function rollEnemyVariants(fightNum, nodeType) {
  if (nodeType === "boss") return [];
  const threat = getPartyThreatBonus();
  const loop = typeof getActInfo === "function" ? (getActInfo(state.wave || 1).loop || 1) : 1;
  const loopBoost = Math.max(0, loop - 1) * 0.16;
  const riskBoost = state.nodeRisk === "hard" ? 0.22 : state.nodeRisk === "easy" ? -0.2 : 0;
  const pool = ["angry", "beefy", "greasy", "rich", "tiny", "toxic", "cursed", "armored", "speedy"];
  const picked = [];
  const firstChance = Math.max(0.1, Math.min(0.96, (fightNum === 1 ? 0.35 : 0.5) + threat * 0.08 + riskBoost + loopBoost));
  if (Math.random() < firstChance) {
    picked.push(randomFrom(pool));
    const secondChance = Math.min(0.78, (nodeType === "elite" ? 0.35 : fightNum >= 4 ? 0.22 : 0.08) + threat * 0.06 + loopBoost);
    if (Math.random() < secondChance) {
      const rest = pool.filter((v) => !picked.includes(v) && !(picked.includes("beefy") && v === "tiny") && !(picked.includes("tiny") && v === "beefy"));
      if (rest.length > 0) picked.push(randomFrom(rest));
      const thirdChance = Math.min(0.45, 0.14 + Math.max(0, loop - 1) * 0.12);
      if ((fightNum >= 8 || loop >= 2) && Math.random() < thirdChance) {
        const rest2 = rest.filter((v) => !picked.includes(v));
        if (rest2.length > 0) picked.push(randomFrom(rest2));
      }
    }
  }
  return picked;
}

function buildEnemyActionDeck(typeId) {
  const tmpl = ENEMY_TYPES[typeId];
  if (!tmpl || !tmpl.moves) return [];
  const deck = [];
  tmpl.moves.forEach((m) => {
    deck.push(m.id);
    if (!m.stun && !m.addCurse && !m.merchantReload) deck.push(m.id);
  });
  return shuffle(deck);
}

function createEnemy(typeId, idx, fightNum, nodeType = "fight", forcedVariants = null) {
  const tmpl = ENEMY_TYPES[typeId];
  const isMerchant = Boolean(tmpl && tmpl.isMerchant);
  const isGunsmith = Boolean(tmpl && tmpl.isGunsmith);
  const isSuper = isMerchant || isGunsmith;
  const revBonus = isGunsmith ? (state.gunsmithRevived || 0) * 2 : isMerchant ? (state.merchantRevived || 0) * 2 : 0;
  const level = isSuper
    ? Math.max(1, 1 + Math.floor(Math.max(0, fightNum - 1) / 3) + getPartyThreatBonus() + revBonus)
    : rollEnemyLevel(fightNum, nodeType);
  const variants = isSuper
    ? []
    : Array.isArray(forcedVariants)
    ? forcedVariants.filter((v) => v && v !== "normal" && ENEMY_VARIANTS[v])
    : rollEnemyVariants(fightNum, nodeType);

  let hpMult = 1;
  let varBlock = 0;
  let varAnnoy = 0;
  let varOil = 0;
  let varPoison = 0;
  let varEvade = 0;
  let varAtkBonus = 0;
  variants.forEach((vk) => {
    const vd = ENEMY_VARIANTS[vk];
    if (!vd) return;
    hpMult *= vd.hpMult;
    varBlock += vd.startBlock;
    varAnnoy += vd.startAnnoyed;
    varOil += vd.startOiled;
    varPoison += vd.startPoison || 0;
    varEvade += vd.startEvade || 0;
    varAtkBonus += vd.attacksBonus;
  });
  hpMult = Math.max(0.5, hpMult);

  const playerCount = Math.max(1, livingPlayers().length || state.players.length);
  let hp;
  let startBlk;
  if (isGunsmith) {
    const rawGsHp = Math.round(
      250000000 * Math.pow(1.85, Math.max(0, level - 1)) * (1 + (playerCount - 1) * 0.5)
    );
    hp = Math.min(1e16, Math.max(250000000, rawGsHp));
    startBlk = 120 + (level - 1) * 40;
  } else if (isMerchant) {
    const rawMerchantHp = Math.round(
      10000000 * Math.pow(1.65, Math.max(0, level - 1)) * (1 + (playerCount - 1) * 0.5)
    );
    hp = Math.min(1e15, Math.max(10000000, rawMerchantHp));
    startBlk = 25 + (level - 1) * 15;
  } else {
    let levelHp = Math.round(tmpl.maxHp * (1 + (level - 1) * 0.2));
    if (nodeType === "elite") levelHp = Math.round(levelHp * 1.2);
    if (nodeType === "boss" && !tmpl.bossOnly) levelHp = Math.round(levelHp * 1.45);
    const playerHpMult = 1 + (playerCount - 1) * 0.6;
    hp = Math.max(8, Math.round(levelHp * playerHpMult * hpMult));
    startBlk = (tmpl.startBlock > 0 ? tmpl.startBlock + (level - 1) * 2 : 0) + varBlock;
  }

  const hiddenCards = [];
  if (isMerchant) {
    hiddenCards.push(makeCard("gun_ammo", 1), makeCard("gun_ammo", 1), makeCard("gun_ammo", 1));
  } else if (typeId === "burglar" && Math.random() < 0.4) {
    hiddenCards.push(makeCard(randomFrom(["wallet", "stone", "stick", "slap", "onion", "bandaids"])));
  }

  const enemy = {
    uid: uidCounter++,
    typeId,
    isMerchant,
    isGunsmith,
    hasMerchantGun: isMerchant,
    gunBullets: isMerchant ? 2 : 0,
    gunBluePos: 0,
    magNormal: isGunsmith ? 12 : 0,
    magBlue: isGunsmith ? 2 : 0,
    maxMagBullets: 30,
    variantId: variants[0] || "normal",
    variants,
    level,
    rank: isMerchant ? "boss" : nodeType,
    hp,
    maxHp: hp,
    block: startBlk,
    evade: (tmpl.startEvade || 0) + varEvade,
    enraged: false,
    deathStamp: null,
    attacksPerPlayer: (tmpl.attacksPerPlayer || 1) + varAtkBonus,
    taserCooldown: 0,
    image: tmpl.image,
    fallbackImage: tmpl.fallbackImage || null,
    dialog: randomFrom(tmpl.introLines),
    intentText: "",
    nextMoves: [],
    cards: hiddenCards,
    actionDeck: buildEnemyActionDeck(typeId),
    actionDiscard: [],
    hitCountByCard: {},
    totalHitsTaken: 0,
    timesStunned: 0,
    _askedSurrender: false,
    _dialogLockUntil: 0,
    statuses: {
      stunned: 0,
      poisoned: varPoison,
      annoyed: varAnnoy,
      annoyedAtk: varAnnoy > 0 ? 1 : 0,
      oiled: varOil
    },
    fakeBillTimers: [],
    doubleNextAttack: false,
    tilt: idx % 2 === 0 ? -1.4 : 1.4,
    shakeNow: false,
    hurtNow: false,
    attackingNow: false
  };

  rollEnemyMoves(enemy);
  return enemy;
}

function pickAllowedEnemyMove(enemy) {
  const tmpl = ENEMY_TYPES[enemy.typeId];
  if (enemy.typeId === "boss_merchant" && (enemy.gunBullets || 0) <= 0) {
    const reloadMove = tmpl.moves.find((m) => m.merchantReload);
    if (reloadMove) return reloadMove;
  }

  if (!Array.isArray(enemy.actionDeck)) enemy.actionDeck = buildEnemyActionDeck(enemy.typeId);
  if (!Array.isArray(enemy.actionDiscard)) enemy.actionDiscard = [];

  if (enemy.actionDeck.length === 0) {
    enemy.actionDeck = enemy.actionDiscard.length > 0 ? shuffle(enemy.actionDiscard) : buildEnemyActionDeck(enemy.typeId);
    enemy.actionDiscard = [];
  }

  const p = activePlayer() || viewedPlayer();
  const rep = state.reputation || createReputation();
  const fear = computeEnemyFear(enemy);
  const canUse = (m) => {
    if (enemy.taserCooldown > 0 && m.stun) return false;
    if (m.summonType && (livingEnemies().length >= 3 || (enemy.summonCooldown || 0) > 0)) return false;
    if (enemy.typeId === "boss_merchant" && m.merchantReload && (enemy.gunBullets || 0) >= 6) return false;
    return true;
  };

  const pickMatchingFromDeck = (pred, chance) => {
    if (Math.random() >= chance) return null;
    const idx = enemy.actionDeck.findIndex((id) => {
      const m = tmpl.moves.find((x) => x.id === id);
      return m && canUse(m) && pred(m);
    });
    if (idx === -1) return null;
    const id = enemy.actionDeck.splice(idx, 1)[0];
    enemy.actionDiscard.push(id);
    return tmpl.moves.find((x) => x.id === id);
  };

  if (isPlayerBossBarEligible(p) || (rep.nukeKills || 0) >= 4 || (rep.bossesKilled || 0) >= 1) {
    const panicPick = pickMatchingFromDeck((m) => m.stun || m.selfBlock || m.selfHeal || m.embarrass, 0.78);
    if (panicPick) return panicPick;
  }

  if (p && (p.bux >= 150 || ((p.relics || []).length >= 8) || (p.masterDeck && p.masterDeck.length >= 22))) {
    const greedPick = pickMatchingFromDeck((m) => m.stealBux || m.rentCheck || m.isTaxBill || m.stealCardChance || m.addCurse, 0.76);
    if (greedPick) return greedPick;
  }

  if ((rep.spared || 0) >= 2 && (enemy.typeId === "burglar" || enemy.typeId === "landlord" || enemy.typeId === "racoon")) {
    const exploitPick = pickMatchingFromDeck((m) => m.stealBux || m.rentCheck || m.stealCardChance, 0.7);
    if (exploitPick) return exploitPick;
  }

  if (livingEnemies().length < 2 && (enemy.summonCooldown || 0) <= 0) {
    const sumPick = pickMatchingFromDeck((m) => Boolean(m.summonType), 0.55);
    if (sumPick) return sumPick;
  }

  if (p && p.hp > 0 && p.hp <= p.maxHp * 0.35) {
    const lethalPick = pickMatchingFromDeck((m) => (m.max || 0) >= 6 || m.merchantShoot, 0.72);
    if (lethalPick) return lethalPick;
  }

  if (p && p.block >= 8) {
    const stunPick = pickMatchingFromDeck((m) => m.stun, 0.65);
    if (stunPick) return stunPick;
  }

  if (fear >= 35 || enemy.hp <= enemy.maxHp * 0.4) {
    const defPick = pickMatchingFromDeck((m) => m.selfBlock || m.selfHeal || m.stun, 0.62);
    if (defPick) return defPick;
  }

  for (let i = 0; i < enemy.actionDeck.length; i++) {
    const id = enemy.actionDeck[i];
    const m = tmpl.moves.find((x) => x.id === id);
    if (m && canUse(m)) {
      enemy.actionDeck.splice(i, 1);
      enemy.actionDiscard.push(id);
      return m;
    }
  }

  const allowed = tmpl.moves.filter(canUse);
  return randomFrom(allowed.length > 0 ? allowed : tmpl.moves);
}

function rollEnemyMoves(enemy) {
  const move = pickAllowedEnemyMove(enemy);
  const lvlBonus = enemy.typeId === "boss_merchant"
    ? (enemy.level - 1) * 4
    : enemy.level - 1 + (enemy.rank === "boss" ? 1 : 0);
  const dmg = move.isTaxBill || move.isSinsBill
    ? move.base + lvlBonus
    : move.merchantReload
    ? 0
    : randomInt(move.min, move.max) + lvlBonus;
  enemy.nextMoves = [{ ...move, dmg }];

  if (enemy.statuses.stunned > 0) {
    enemy.intentText = "STUNNED";
    return;
  }

  const mult = enemy.doubleNextAttack ? 2 : 1;
  const bonus = enemy.statuses.annoyedAtk;
  const totalPlayers = battlePlayers().length || 1;
  const times = enemy.attacksPerPlayer * totalPlayers;
  const xTag = times > 1 ? ` x${times}` : "";
  const riders = [];
  if (move.stun) riders.push("⚡STUN");
  if (move.poison) riders.push(`☠PSN+${move.poison}`);
  if (move.embarrass) riders.push("😳CRINGE");
  if (move.stealBux) riders.push(`💰-${move.stealBux}$`);
  if (move.stealCardChance) riders.push("🤏STEAL");
  if (move.selfBlock) riders.push(`🛡+${move.selfBlock}`);
  if (move.selfHeal) riders.push(`💚+${move.selfHeal}`);
  if (move.addCurse) riders.push("🎫CURSE");
  const riderStr = riders.length > 0 ? ` [${riders.join(" ")}]` : "";

  if (move.merchantReload) {
    const blkGain = 15 + (enemy.level - 1) * 5;
    enemy.intentText = `∞ AMMO RELOAD (+2, +${blkGain} BLK)`;
  } else if (move.merchantShoot) {
    const b = enemy.gunBullets || 0;
    const blueTag = enemy.gunBluePos > 0 ? " BLUE!" : "";
    const shown = (dmg + bonus) * mult;
    enemy.intentText = `REVOLVER [${b}/6${blueTag}]: ${shown}${xTag}`;
  } else if (move.isTaxBill || move.isSinsBill) {
    enemy.intentText = `${move.label}${mult > 1 ? " [2X]" : ""}${xTag}${riderStr}`;
  } else {
    const shown = (dmg + bonus) * mult;
    enemy.intentText = `${move.label}: ${shown}${xTag}${riderStr}`;
  }
}

function computeEnemyFear(enemy) {
  if (!enemy || enemy.hp <= 0) return 0;
  const tmpl = ENEMY_TYPES[enemy.typeId];
  if (enemy.rank === "boss" || (tmpl && tmpl.bossOnly)) return 0;

  const mem = state.waveMemory || createWaveMemory();
  const rep = state.reputation || createReputation();
  const p = activePlayer() || viewedPlayer();
  let fear = 0;

  const hpPct = enemy.hp / Math.max(1, enemy.maxHp);
  if (hpPct <= 0.25) fear += 40;
  else if (hpPct <= 0.45) fear += 20;

  fear += mem.alliesKilled * 18;
  fear += Math.min(28, (rep.kills || 0) * 1.8);
  fear += Math.min(20, (rep.nukeKills || 0) * 3.2);
  fear += Math.min(18, (rep.bossesKilled || 0) * 9);
  if ((rep.spared || 0) >= 2 && hpPct <= 0.65) fear += 18;
  if (mem.maxSingleHit >= 30) fear += 22;
  else if (mem.maxSingleHit >= 18) fear += 12;
  if (mem.nukesUsed > 0) fear += 12;

  if (p) {
    if (isPlayerBossBarEligible(p)) fear += 28;
    if ((p.relics || []).length >= 8) fear += 12;
    if (p.hasGun && (p.gunBluePos > 0 || p.gunBullets >= 4)) fear += 16;
    if (hasMajorThreatInHand(p)) fear += 16;
  }
  fear += Math.max(0, livingPlayers().length - 1) * 7;

  if (enemy.typeId === "drunkguy") fear = hpPct <= 0.15 ? Math.round(fear * 0.4) : 0;
  if (enemy.typeId === "emu") fear = Math.round(fear * 0.5);

  return Math.max(0, Math.min(100, fear));
}

function recordEnemyDeparture(enemy, kind = "fled") {
  if (!enemy) return;
  const tmpl = ENEMY_TYPES[enemy.typeId] || {};
  const eName = (tmpl.name || enemy.typeId).toLowerCase();
  if (!state.runMemory) state.runMemory = createRunMemory();
  if (!state.reputation) state.reputation = createReputation();
  if (kind === "spared") {
    state.reputation.spared += 1;
    state.runMemory.sparedHistory.push({ wave: state.wave, name: eName });
  } else {
    state.reputation.fled += 1;
    state.runMemory.fledHistory.push({ wave: state.wave, name: eName });
  }
  if (state.waveMemory) {
    state.waveMemory.alliesKilled += 1;
    state.waveMemory.deadNames.push(eName);
    if (!Array.isArray(state.waveMemory.killRecords)) state.waveMemory.killRecords = [];
    state.waveMemory.killRecords.push(`${eName} ${kind === "spared" ? "got spared" : "bailed"}`);
  }
}

function attemptEnemyFlee(enemy, eIdx) {
  if (!enemy || enemy.hp <= 0) return false;
  const p = activePlayer() || viewedPlayer();
  const escapeChance = Math.max(0.15, Math.min(0.75, 0.72 - (livingPlayers().length - 1) * 0.16));
  const tmpl = ENEMY_TYPES[enemy.typeId] || {};
  const ctx = getDialogueCtx(p, enemy);

  if (Math.random() < escapeChance) {
    enemy.hp = 0;
    enemy.deathStamp = "FLED!";
    recordEnemyDeparture(enemy, "fled");
    recordEnemyAction(enemy, "fled the fight");
    setEnemyDialog(enemy, ENEMY_REACTIONS.fleeSuccess, false, ctx, true);
    playSfx("yeet");
    spawnFloatText("RAN AWAY!", "fp-warn", true, { kind: "enemy", idx: eIdx });
    log(`${tmpl.name || enemy.typeId} panicked and ran away!`, { kind: "enemy", enemyType: enemy.typeId });
    return true;
  }
  recordEnemyAction(enemy, "tried to flee & failed");
  setEnemyDialog(enemy, ENEMY_REACTIONS.fleeFail, false, ctx, true);
  playSfx("click");
  spawnFloatText("FLEE FAILED!", "fp-info", true, { kind: "enemy", idx: eIdx });
  log(`${tmpl.name || enemy.typeId} tried to run away but got trapped!`, { kind: "enemy", enemyType: enemy.typeId });
  return false;
}

function triggerEnemySurrender(eIdx) {
  const enemy = state.enemies[eIdx];
  if (!enemy || enemy.hp <= 0) return;
  enemy._askedSurrender = true;
  recordEnemyAction(enemy, "begged to surrender");
  const p = activePlayer() || viewedPlayer();
  const ctx = getDialogueCtx(p, enemy);
  setEnemyDialog(enemy, ENEMY_REACTIONS.surrenderPlea, false, ctx, true);
  state.pendingSurrender = {
    enemyIdx: eIdx,
    plea: enemy.dialog,
    votes: {}
  };
  playSfx("click");
  syncOnline();
  render();
  syncModalsFromState();
}

function applySurrenderVote(playerIdx, vote) {
  if (!state.pendingSurrender) return;
  if (!state.pendingSurrender.confirmed) state.pendingSurrender.confirmed = {};
  if (vote !== "spare" && vote !== "fight") return;
  if (activeConnectedPlayers().length <= 1) {
    state.pendingSurrender.votes[playerIdx] = vote;
    state.pendingSurrender.confirmed[playerIdx] = true;
    playSfx("card");
    checkSurrenderComplete();
    return;
  }
  if (state.pendingSurrender.votes[playerIdx] === vote) {
    delete state.pendingSurrender.votes[playerIdx];
    delete state.pendingSurrender.confirmed[playerIdx];
  } else {
    state.pendingSurrender.votes[playerIdx] = vote;
    delete state.pendingSurrender.confirmed[playerIdx];
  }
  playSfx("card");
  syncOnline();
  render();
  syncModalsFromState();
}

function applySurrenderConfirm(playerIdx) {
  if (!state.pendingSurrender) return;
  if (!state.pendingSurrender.confirmed) state.pendingSurrender.confirmed = {};
  if (state.pendingSurrender.confirmed[playerIdx]) {
    delete state.pendingSurrender.confirmed[playerIdx];
    playSfx("card");
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }
  if (!state.pendingSurrender.votes[playerIdx]) return;
  state.pendingSurrender.confirmed[playerIdx] = true;
  playSfx("card");
  checkSurrenderComplete();
}

function checkSurrenderComplete() {
  if (!state.pendingSurrender) return;
  if (!state.pendingSurrender.confirmed) state.pendingSurrender.confirmed = {};
  const connected = activeConnectedPlayers();
  const allVoted = connected.every((pl) => {
    const i = state.players.indexOf(pl);
    return state.pendingSurrender.votes[i] !== undefined && Boolean(state.pendingSurrender.confirmed[i]);
  });
  if (!allVoted) {
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }

  let spareWeight = 0;
  let fightWeight = 0;
  Object.keys(state.pendingSurrender.votes).forEach((k) => {
    const idx = Number(k);
    const pl = state.players[idx];
    if (!pl || pl.disconnected) return;
    const w = idx === 0 && state.players.length > 1 ? 2 : 1;
    if (state.pendingSurrender.votes[k] === "spare") spareWeight += w;
    else fightWeight += w;
  });

  const sr = state.pendingSurrender;
  state.pendingSurrender = null;
  closeModal();

  const enemy = state.enemies[sr.enemyIdx];
  const p = activePlayer() || viewedPlayer();
  const tmpl = enemy ? ENEMY_TYPES[enemy.typeId] || {} : {};
  const ctx = getDialogueCtx(p, enemy);

  if (enemy && enemy.hp > 0) {
    if (spareWeight > fightWeight) {
      enemy.hp = 0;
      enemy.deathStamp = "SPARED!";
      recordEnemyDeparture(enemy, "spared");
      recordEnemyAction(enemy, "was spared (+12 le coin)");
      setEnemyDialog(enemy, ENEMY_REACTIONS.surrenderSpared, false, ctx, true);
      livingPlayers().forEach((pl) => { pl.bux += 12; });
      playSfx("cash");
      spawnFloatText("SPARED +12$", "fp-warn", true, { kind: "enemy", idx: sr.enemyIdx });
      log(`${tmpl.name || enemy.typeId} surrendered and left (+12 le coin)!`, { kind: "enemy", enemyType: enemy.typeId });
    } else {
      enemy.statuses.annoyed += 1;
      enemy.statuses.annoyedAtk += 1;
      enemy._lastDialog = { kind: "surrenderDenied", ts: Date.now() };
      recordEnemyAction(enemy, "had surrender denied (+annoyed)");
      setEnemyDialog(enemy, ENEMY_REACTIONS.surrenderDenied, false, ctx, true);
      rollEnemyMoves(enemy);
      playSfx("hit");
      spawnFloatText("NO MERCY!", "fp-dmg", true, { kind: "enemy", idx: sr.enemyIdx });
      log(`you refused ${tmpl.name || enemy.typeId}'s surrender!`, { kind: "enemy", enemyType: enemy.typeId });
    }
  }

  if (pendingSurrenderResolver) {
    const res = pendingSurrenderResolver;
    pendingSurrenderResolver = null;
    syncOnline();
    render();
    res();
  } else {
    checkBattleEnd();
    syncOnline();
    render();
  }
}

function spawnWaveEnemies(waveNum, nodeType) {
  const tier1 = ["burglar", "racoon", "drunkguy", "goose", "pigeon", "binchicken"];
  const tier2 = ["mallcop", "karen", "landlord", "cryptobro"];
  const tier3 = ["taxauditor", "floridaman", "emu"];
  const hellPool = ["hell_imp", "hell_lawyer", "hell_cerberus"];
  const heavenPool = ["angel_bouncer", "biblical_wheel", "cloud_karen"];
  const cosmicPool = [...hellPool, ...heavenPool, ...tier3];
  const list = [];
  const f = Math.max(1, state.fightsWon + 1);
  const mapWaveRef = state.stageMap && state.stageMap.startWave ? state.stageMap.startWave : waveNum;
  const ai = getActInfo(nodeType === "boss" ? mapWaveRef : waveNum);
  const stageSlot = ai.stageSlot || 1;
  const loop = ai.loop || 1;

  if (nodeType === "boss") {
    const bossOrder = ["boss_megagoose", "boss_manager", "boss_irs", "boss_satan", "boss_god"];
    const mainBoss = bossOrder[stageSlot - 1];
    list.push(createEnemy(mainBoss, 0, f, "boss"));
    if (loop >= 2) {
      const sidekickPool =
        stageSlot === 4
          ? hellPool
          : stageSlot === 5
          ? heavenPool
          : loop >= 3
          ? [...hellPool, ...heavenPool]
          : [...tier2, ...hellPool];
      list.push(createEnemy(randomFrom(sidekickPool), 1, f, loop >= 3 ? "elite" : "fight"));
    }
    return list;
  }

  if (loop >= 3) {
    const primary =
      stageSlot === 4
        ? hellPool
        : stageSlot === 5
        ? heavenPool
        : stageSlot === 3
        ? ["taxauditor", "hell_lawyer", "biblical_wheel", "emu"]
        : stageSlot === 2
        ? ["mallcop", "karen", "angel_bouncer", "cloud_karen", "hell_imp"]
        : cosmicPool;
    if (nodeType === "elite") {
      list.push(createEnemy(randomFrom(primary), 0, f, "elite"));
      list.push(createEnemy(randomFrom(cosmicPool), 1, f, "elite"));
      return list;
    }
    const cnt = Math.random() < 0.55 ? 3 : 2;
    for (let i = 0; i < cnt; i++) {
      list.push(createEnemy(i === 0 ? randomFrom(primary) : randomFrom(cosmicPool), i, f, "fight"));
    }
    return list;
  }

  if (stageSlot === 4) {
    if (nodeType === "elite") {
      list.push(createEnemy(randomFrom(hellPool), 0, f, "elite"));
      list.push(createEnemy(loop >= 2 ? randomFrom(hellPool) : "hell_imp", 1, f, "fight"));
      return list;
    }
    const cnt = (loop >= 2 || f >= 9) && Math.random() < 0.45 ? 3 : 2;
    const hellMix = [...hellPool, ...hellPool, "landlord", "taxauditor", "karen"];
    for (let i = 0; i < cnt; i++) {
      list.push(createEnemy(i === 0 ? randomFrom(hellPool) : randomFrom(hellMix), i, f, "fight"));
    }
    return list;
  }

  if (stageSlot === 5) {
    if (nodeType === "elite") {
      list.push(createEnemy(randomFrom(heavenPool), 0, f, "elite"));
      list.push(createEnemy(randomFrom(heavenPool), 1, f, "fight"));
      return list;
    }
    const cnt = (loop >= 2 || f >= 9) && Math.random() < 0.45 ? 3 : 2;
    for (let i = 0; i < cnt; i++) {
      list.push(createEnemy(randomFrom(heavenPool), i, f, "fight"));
    }
    return list;
  }

  if (loop === 2) {
    const purgatory =
      stageSlot === 1
        ? [...tier1, ...hellPool, "angel_bouncer"]
        : stageSlot === 2
        ? [...tier2, ...heavenPool, "hell_imp"]
        : [...tier3, "hell_lawyer", "biblical_wheel", "cloud_karen"];
    if (nodeType === "elite") {
      list.push(createEnemy(randomFrom(cosmicPool), 0, f, "elite"));
      list.push(createEnemy(randomFrom(purgatory), 1, f, "fight"));
      return list;
    }
    const cnt = Math.random() < 0.5 ? 3 : 2;
    for (let i = 0; i < cnt; i++) {
      list.push(createEnemy(i === 0 ? randomFrom([...hellPool, ...heavenPool, ...tier3]) : randomFrom(purgatory), i, f, "fight"));
    }
    return list;
  }

  if (stageSlot === 3) {
    if (nodeType === "elite") {
      list.push(createEnemy(randomFrom(tier3), 0, f, "elite"));
      list.push(createEnemy(randomFrom(tier2), 1, f, "fight"));
      return list;
    }
    const cnt = Math.random() < 0.35 ? 3 : 2;
    const atoMix = [...tier3, ...tier3, "landlord", "karen", "cryptobro"];
    for (let i = 0; i < cnt; i++) {
      list.push(createEnemy(i === 0 ? randomFrom(tier3) : randomFrom(atoMix), i, f, "fight"));
    }
    return list;
  }

  if (stageSlot === 2) {
    if (nodeType === "elite") {
      list.push(createEnemy(randomFrom([...tier2, ...tier3]), 0, f, "elite"));
      list.push(createEnemy(randomFrom([...tier1, ...tier2]), 1, f, "fight"));
      return list;
    }
    const mallMix = [...tier2, ...tier2, "goose", "binchicken", "floridaman"];
    list.push(createEnemy(randomFrom(tier2), 0, f, "fight"));
    list.push(createEnemy(randomFrom(mallMix), 1, f, "fight"));
    return list;
  }

  if (nodeType === "elite") {
    list.push(createEnemy(randomFrom(tier2), 0, f, "elite"));
    if (f >= 4) list.push(createEnemy(randomFrom(tier1), 1, f, "fight"));
    return list;
  }

  if (f === 1) {
    list.push(createEnemy(randomFrom(tier1), 0, f, "fight"));
  } else if (f === 2) {
    if (Math.random() < 0.3) {
      list.push(createEnemy(randomFrom(tier2), 0, f, "fight"));
    } else {
      list.push(createEnemy(randomFrom(tier1), 0, f, "fight"));
      if (Math.random() < 0.55) list.push(createEnemy(randomFrom(tier1), 1, f, "fight"));
    }
  } else {
    list.push(createEnemy(randomFrom(tier1), 0, f, "fight"));
    list.push(createEnemy(randomFrom([...tier1, ...tier2]), 1, f, "fight"));
  }
  return list;
}

function startRunWithNames(names) {
  runGen += 1;
  pendingSurrenderResolver = null;
  dialogueLockUntil = 0;
  state.onTitleScreen = false;
  if (typeof hideTitleScreen === "function") hideTitleScreen();
  state.wave = 1;
  state.fightsWon = 0;
  state.nodeType = "fight";
  state.nodeRisk = "normal";
  state.isMerchantFight = false;
  state.isGunsmithFight = false;
  state.merchantDefeated = false;
  state.merchantGrudge = {};
  state.gunsmithDefeated = false;
  state.gunsmithGrudge = {};
  state.foughtSuperBoss = false;
  state.merchantRevived = 0;
  state.gunsmithRevived = 0;
  state.stageAnomaly = "none";
  state.merchantParticipants = null;
  state.merchantSpectators = {};
  state.lastEventId = null;
  state.lastRelicEligible = null;
  state.endlessMode = false;
  state.stageMap = null;
  if (!Array.isArray(state.fakePlayers)) state.fakePlayers = [];
  state.waveMemory = createWaveMemory();
  state.runMemory = createRunMemory();
  state.reputation = createReputation();
  state.chatLog = [];
  state.players = names.map((n) => createPlayer(n));
  state.activePlayerIdx = 0;
  state.pendingClassPick = { donePlayers: {} };
  state.pendingTape = null;
  state.pendingAllyPick = null;
  state.pendingSupportPick = null;
  state.pendingSurrender = null;
  state.pendingRelicPick = null;
  state.pendingReward = null;
  state.pendingPath = null;
  state.pendingShop = null;
  state.pendingCampfire = null;
  state.pendingEvent = null;
  state.pendingVictory = null;
  state.lastRelicsGained = [];
  state.gameOver = null;
  state.mapPeekOpen = false;
  state.mapMinimized = false;
  net.hoverStates = {};
  closeModal();
  if (typeof closeMapOverlay === "function") closeMapOverlay();
  renderHistoryLog();
  syncOnline();
  render();
  syncModalsFromState();
}

function startNewRun() {
  if (net.mode === "host") {
    const keepNames = state.players.filter((p) => !p.disconnected).map((p) => p.name);
    startRunWithNames(keepNames.length > 0 ? keepNames : [net.myName]);
    syncOnline();
    return;
  }
  const soloName = typeof getDefaultSoloName === "function" ? getDefaultSoloName() : "P1";
  startRunWithNames([soloName]);
}

function initBattlePlayersAndStart(waveNum, nodeType, enemiesList, opts = {}) {
  if (typeof hideTitleScreen === "function") hideTitleScreen();
  pendingSurrenderResolver = null;
  dialogueLockUntil = Date.now() + 2600;
  state.wave = waveNum;
  state.nodeType = nodeType;
  state.isMerchantFight = Boolean(opts.isMerchantFight);
  state.isGunsmithFight = Boolean(opts.isGunsmithFight);
  if (state.isMerchantFight || state.isGunsmithFight) state.foughtSuperBoss = true;
  state.merchantParticipants = (state.isMerchantFight || state.isGunsmithFight)
    ? (Array.isArray(opts.participants) && opts.participants.length > 0 ? [...opts.participants] : [0])
    : null;
  state.merchantSpectators = {};
  state.lastRelicEligible = null;
  state.busy = false;
  if (typeof codexMark === "function") {
    enemiesList.forEach((en) => codexMark("enemies", en.typeId));
  }
  if (!state.stageMap && typeof generateStageMap === "function") {
    state.stageMap = generateStageMap(waveNum);
  }
  if (!state.reputation) state.reputation = createReputation();
  if (!state.runMemory) state.runMemory = createRunMemory();
  state.waveMemory = createWaveMemory();
  const waveHeader = opts.isMerchantFight
    ? `SECRET BOSS: THE COLES MERCHANT (W${waveNum})`
    : `WAVE ${waveNum}${nodeType === "boss" ? " (BOSS)" : nodeType === "elite" ? " (ELITE)" : ""}`;
  state.chatLog = [{ _hid: historyEntryCounter++, kind: "wave", text: waveHeader }];
  state.pendingClassPick = null;
  state.pendingTape = null;
  state.pendingAllyPick = null;
  state.pendingSupportPick = null;
  state.pendingSurrender = null;
  state.pendingRelicPick = null;
  state.pendingReward = null;
  state.pendingPath = null;
  state.pendingShop = null;
  state.pendingCampfire = null;
  state.pendingEvent = null;
  state.pendingVictory = null;
  state.lastRelicsGained = [];
  state.mapPeekOpen = false;
  state.mapMinimized = false;
  if (typeof closeMapOverlay === "function") closeMapOverlay();
  net.hoverStates = {};

  state.enemies = enemiesList;
  state.targetEnemyIdx = 0;

  let anyScammer = false;
  const triggeredStartRelics = [];
  state.players.forEach((p) => {
    if (p.disconnected) return;
    if (p.hp > 0 && p.classId === "scammer") anyScammer = true;
    p.block = 0;
    p.fightMaxEnergyBonus = 0;
    p.nextTurnEnergyPenalty = 0;
    p.nextTurnEnergyBonus = 0;
    p.energy = getEffectiveMaxEnergy(p);
    p.usedSpeedloader = false;
    p.snatchUsesThisFight = 0;
    p.cardsPlayedThisTurn = 0;
    p.tookUnblockedDmgThisFight = false;
    p.hangoverPending = p.classId === "drunkard";
    p.fightPowers = { bunningsSnag: 0, tinfoilHat: 0, pyramidScheme: 0 };
    p.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 };
    const ldCnt = countRelic(p, "loaded_dice");
    if (ldCnt > 0 && p.hasGun && p.gunBullets < 6) {
      p.gunBullets = Math.min(6, p.gunBullets + ldCnt);
      triggeredStartRelics.push("loaded_dice");
    }
    ensurePlayerGuns(p);
    p.drawPile = shuffle(p.masterDeck.map((c) => makeCard(c.id, c.level)));
    p.discardPile = [];
    p.hand = [];
    p.guns.forEach((g) => {
      g.firedThisTurn = false;
      g.usedSpeedloader = false;
      p.hand.push(makeCard("gun", 1, { gunId: g.id }));
      if (g.hasMag) p.hand.push(makeCard("gun_mag", 1, { gunId: g.id }));
    });
    if (p.hp > 0 && hasRelic(p, "onion_ring")) {
      p.hand.push(makeCard("onion", 1));
      triggeredStartRelics.push("onion_ring");
    }
    if (p.hp > 0 && hasRelic(p, "lucky_rabbit")) {
      drawCards(p, 1);
      triggeredStartRelics.push("lucky_rabbit");
    }
    if (p.hp > 0 && hasRelic(p, "air_superiority")) {
      p.hand.push(makeCard("fighter_jet", 1));
      triggeredStartRelics.push("air_superiority");
    }
    if (p.hp > 0 && hasRelic(p, "infinite_apron")) {
      p.hand.push(makeCard(Math.random() < 0.2 ? "gun_ammo_blue" : "gun_ammo", 1));
    }
    if (p.hp > 0) drawCards(p, Math.max(0, getDrawTarget(p) - p.hand.length));
    if (p.hp > 0 && hasRelic(p, "duct_tape_roll")) {
      const nonGun = p.hand.filter((c) => c.id !== "gun");
      if (nonGun.length > 0) randomFrom(nonGun).level += 1;
      triggeredStartRelics.push("duct_tape_roll");
    }
    const psCnt = countRelic(p, "pocket_sand");
    if (p.hp > 0 && psCnt > 0) {
      p.block += 6 * psCnt;
      recordSupportEvent(p.name, p.name, "self", "BLK", "Pocket Sand", 6 * psCnt);
      const aliveE = livingEnemies();
      if (aliveE.length > 0) randomFrom(aliveE).statuses.poisoned += 2 * psCnt + countRelic(p, "toxic_barrel");
      triggeredStartRelics.push("pocket_sand");
    }
    p.evadeCharges = countRelic(p, "rusty_horseshoe") + countRelic(p, "angel_wings");
    p.wingsTurnCounter = 0;
    const hrCnt = countRelic(p, "halo_ring");
    if (p.hp > 0 && hrCnt > 0) {
      p.block += 6 * hrCnt;
      triggeredStartRelics.push("halo_ring");
    }
    const hcCnt = countRelic(p, "hell_credit");
    if (p.hp > 0 && hcCnt > 0 && !hasRelic(p, "god_mode")) {
      p.hp = Math.max(1, p.hp - 2 * hcCnt);
      triggeredStartRelics.push("hell_credit");
    }
    if (p.hp > 0 && state.stageAnomaly === "tax_season") drawCards(p, 1);
    if (p.hp > 0 && state.stageAnomaly === "divine_audit") {
      p.block += 6;
      drawCards(p, 1);
    }
    if (p.hp > 0 && state.stageAnomaly === "happy_hour") {
      p.statuses.annoyed += 1;
      if (p.statuses.annoyedAtk === 0) p.statuses.annoyedAtk = 1;
    }
    const orCnt = countRelic(p, "oily_rags");
    if (orCnt > 0) {
      state.enemies.forEach((e) => { e.statuses.oiled += orCnt; });
      triggeredStartRelics.push("oily_rags");
    }
  });

  if (state.stageAnomaly === "grease_week" || state.stageAnomaly === "brimstone_rain") {
    state.enemies.forEach((e) => { e.statuses.oiled += 1; });
  }
  if (state.stageAnomaly === "clearance_rush") {
    state.enemies.forEach((e) => { e.block += 3; });
  }
  if (state.stageAnomaly === "divine_audit") {
    state.enemies.forEach((e) => { e.evade = (e.evade || 0) + 1; });
  }

  if (anyScammer) {
    state.enemies.forEach((e) => {
      e.statuses.annoyed += 1;
      if (e.statuses.annoyedAtk === 0) e.statuses.annoyedAtk = 1;
      rollEnemyMoves(e);
    });
  }

  applyEnvironmentalIntro();
  if (triggeredStartRelics.length > 0 && !opts.isMerchantFight && !opts.isGunsmithFight && !state.enemies.some((e) => e.rank === "boss")) {
    recordRelicTrigger(randomFrom(triggeredStartRelics), state.players[0], 0.85);
  }

  if (typeof codexMark === "function") {
    state.players.forEach((pl) => {
      if (pl.disconnected) return;
      (pl.relics || []).forEach((rid) => codexMark("relics", rid));
      (pl.masterDeck || []).forEach((c) => codexMark("cards", c.id));
      if (pl.hasGun) codexMark("cards", "gun");
    });
  }
  const firstAlive = state.players.findIndex(
    (p, idx) =>
      p.hp > 0 &&
      !p.disconnected &&
      (!state.isMerchantFight || !Array.isArray(state.merchantParticipants) || state.merchantParticipants.includes(idx))
  );
  state.activePlayerIdx = firstAlive === -1 ? 0 : firstAlive;
  const tag = nodeType === "boss" ? "BOSS WAVE" : nodeType === "elite" ? "ELITE WAVE" : `wave ${state.wave}`;
  const threat = getPartyThreatBonus();
  const threatMsg = threat > 0 ? ` • threat +${threat} (enemies scaled up!)` : "";
  if (opts.bannerText) {
    playSfx("vine_boom");
    showBanner(opts.bannerText, "banner-bang");
  } else if (nodeType === "boss" && state.enemies[0]) {
    playSfx("vine_boom");
    showBanner(`${ENEMY_TYPES[state.enemies[0].typeId].name}!!`, "banner-bang");
  }
  log(opts.logText || `${tag} started!${threatMsg}`, { kind: "sys" });
  renderHistoryLog();
  priorityPreloadForBattle();
  beginPlayerTurn();
  if (typeof autoSaveRun === "function") autoSaveRun(true);
}

function startBattle(waveNum, nodeType = "fight") {
  const enemiesList = spawnWaveEnemies(waveNum, nodeType);
  initBattlePlayersAndStart(waveNum, nodeType, enemiesList, {});
}

function startCustomBattle(waveNum, config = {}) {
  const f = Math.max(1, state.fightsWon + 1);
  const nodeType = config.nodeType || "fight";
  const specs = Array.isArray(config.enemies) && config.enemies.length > 0 ? config.enemies : [{ typeId: "goose" }];
  const enemiesList = specs.map((spec, idx) =>
    createEnemy(
      spec.typeId,
      idx,
      f,
      spec.rank || nodeType,
      Array.isArray(spec.variants) ? spec.variants : null
    )
  );
  initBattlePlayersAndStart(waveNum, nodeType, enemiesList, {
    bannerText: config.bannerText || "AMBUSH!!",
    logText: config.logText || "surprise ambush battle!",
    isMerchantFight: Boolean(config.isMerchantFight)
  });
}

function getEffectiveMaxEnergy(p) {
  return (
    p.baseMaxEnergy +
    p.fightMaxEnergyBonus +
    countRelic(p, "espresso") +
    countRelic(p, "hell_credit") +
    countRelic(p, "loyalty_platinum") +
    2 * countRelic(p, "smith_apron") +
    3 * countRelic(p, "air_superiority")
  );
}

function getDrawTarget(p) {
  if (hasRelic(p, "bottomless_deck")) return Math.min(getMaxHandSize(p), 9);
  return 5 + countRelic(p, "extra_pocket") + countRelic(p, "mega_pockets");
}

function beginPlayerTurn() {
  const p = activePlayer();
  if (!p || p.hp <= 0 || p.disconnected) {
    advanceTurn();
    return;
  }
  if (!p.fightPowers) p.fightPowers = { bunningsSnag: 0, tinfoilHat: 0, pyramidScheme: 0 };

  if (p.hangoverPending) {
    p.hangoverPending = false;
    p.statuses.embarrassed = isImmuneToControl(p) || hasRelic(p, "halo_ring") ? 0 : 1;
  } else {
    p.statuses.embarrassed = 0;
  }
  const awCnt = countRelic(p, "angel_wings");
  if (awCnt > 0) {
    p.wingsTurnCounter = (p.wingsTurnCounter || 0) + 1;
    if (p.wingsTurnCounter % 2 === 0) {
      p.evadeCharges = Math.max(p.evadeCharges || 0, awCnt);
      spawnFloatText("ANGEL WINGS!", "fp-info", true, { kind: "player" });
    }
  }
  p.cardsPlayedThisTurn = 0;
  p.usedOnePunchThisTurn = false;
  p.usedDownDownThisTurn = false;
  p.usedSpicySauceThisTurn = false;
  ensurePlayerGuns(p).forEach((g) => { g.firedThisTurn = false; g.firesThisTurn = 0; });

  const tpCnt = countRelic(p, "coles_trolley_pass");
  if (tpCnt > 0) p.bux += 15 * tpCnt;

  const saCnt = countRelic(p, "smith_apron");
  if (saCnt > 0) {
    p.block += 25 * saCnt;
    recordSupportEvent(p.name, p.name, "self", "BLK", "Blacksmith's Lead Apron", 25 * saCnt);
  }

  if (hasRelic(p, "eternal_blueprint")) {
    const guns = ensurePlayerGuns(p);
    if (guns.length > 0) {
      if (!guns[0].hasMag) { guns[0].hasMag = true; guns[0].maxBullets = 30; guns[0].maxBlue = 3; guns[0].magNormal = guns[0].bullets || 0; guns[0].magBlue = guns[0].bluePositions.length; }
      guns.forEach((g) => {
        if (g.hasMag) { g.magNormal = Math.min(99, g.magNormal + 2); g.magBlue = Math.min(99, g.magBlue + 1); }
        else { g.bullets = Math.min(6, g.bullets + 1); }
      });
      syncLegacyGunFields(p);
    }
  }

  if (hasRelic(p, "dual_wield_god")) {
    ensurePlayerGuns(p).forEach((g) => {
      if (g.hasMag) g.magBlue = Math.min(99, g.magBlue + 1);
      else if (g.bullets < 6) {
        g.bullets += 1;
        if (!g.bluePositions.includes(g.bullets)) g.bluePositions.push(g.bullets);
      }
    });
    syncLegacyGunFields(p);
  }

  const lpCnt = countRelic(p, "loyalty_platinum");
  if (lpCnt > 0) {
    p.block += 10 * lpCnt;
    recordSupportEvent(p.name, p.name, "self", "BLK", "Flybuys Platinum", 10 * lpCnt);
  }

  const cbCnt = countRelic(p, "cardboard_box");
  if (cbCnt > 0) {
    p.block += 2 * cbCnt;
    recordSupportEvent(p.name, p.name, "self", "BLK", "Cardboard Armor", 2 * cbCnt);
    recordRelicTrigger("cardboard_box", p, 0.25);
  }
  const imCnt = countRelic(p, "infinite_money");
  if (imCnt > 0) {
    p.bux += 100 * imCnt;
    recordRelicTrigger("infinite_money", p, 0.55);
  }

  if (p.statuses.poisoned > 0) {
    if (hasRelic(p, "god_mode")) {
      p.statuses.poisoned = 0;
      recordRelicTrigger("god_mode", p, 0.7);
    } else {
      p.hp = Math.max(0, p.hp - 2);
      p.statuses.poisoned -= 1;
      playSfx("poison");
      triggerScreenFx("fx-poison", "screen-shake");
      spawnFloatText(`${p.name} -2 PSN`, "fp-dmg", true, { kind: "player" });
      log(`${p.name} took 2 poison dmg`, { kind: "sys", actor: p.name });
      if (p.hp <= 0) {
        checkPlayersDead();
        return;
      }
    }
  }

  if (p.statuses.annoyed > 0) {
    p.statuses.annoyedAtk += 1;
    p.statuses.annoyed -= 1;
  } else {
    p.statuses.annoyedAtk = 0;
  }

  const maxE = getEffectiveMaxEnergy(p);
  p.energy = Math.max(0, maxE - p.nextTurnEnergyPenalty + p.nextTurnEnergyBonus);
  p.nextTurnEnergyPenalty = 0;
  p.nextTurnEnergyBonus = 0;
  p.gunFiredThisTurn = false;

  const targetHand = getDrawTarget(p);
  if (p.hand.length < targetHand) drawCards(p, targetHand - p.hand.length);

  if (hasRelic(p, "instaloader") && p.hand.length < getMaxHandSize(p)) {
    const ammoId = Math.random() < 0.25 ? "gun_ammo_blue" : "gun_ammo";
    p.hand.push(makeCard(ammoId, 1));
    recordRelicTrigger("instaloader", p, 0.65);
  }

  maybeEnemyNoticeHand(p);

  if (p.statuses.stunned > 0) {
    p.statuses.stunned -= 1;
    state.busy = true;
    playSfx("stun");
    triggerScreenFx("fx-stun", "screen-shake");
    showBanner(`${p.name} STUNNED!`, "banner-click");
    log(`${p.name} is stunned and skips their turn!`, { kind: "sys", actor: p.name });
    syncOnline();
    render();
    const g = runGen;
    setTimeout(() => {
      if (g !== runGen) return;
      finishPlayerTurn(true);
    }, 850);
    return;
  }

  state.busy = false;
  syncOnline();
  render();
  syncModalsFromState();
}

function drawCards(p, count) {
  const drawn = [];
  const maxHand = getMaxHandSize(p);
  for (let i = 0; i < count; i++) {
    if (getHandSlotsUsed(p) >= maxHand) break;
    if (p.drawPile.length === 0) {
      if (p.discardPile.length === 0) break;
      p.drawPile = shuffle(p.discardPile);
      p.discardPile = [];
    }
    const card = p.drawPile.pop();
    p.hand.push(card);
    if (typeof codexMark === "function") codexMark("cards", card.id);
    drawn.push(card);
  }
  if (drawn.length > 0) {
    if (!state.waveMemory) state.waveMemory = createWaveMemory();
    if (!state.runMemory) state.runMemory = createRunMemory();
    state.waveMemory.totalCardsDrawn += drawn.length;
    if (!Array.isArray(state.waveMemory.drawnHistory)) state.waveMemory.drawnHistory = [];
    if (!state.waveMemory.drawnByPlayer) state.waveMemory.drawnByPlayer = {};
    if (!state.waveMemory.drawnByPlayer[p.name]) state.waveMemory.drawnByPlayer[p.name] = [];
    if (!state.waveMemory.drawnCounts) state.waveMemory.drawnCounts = {};
    if (!state.runMemory.cardsDrawnCounts) state.runMemory.cardsDrawnCounts = {};

    drawn.forEach((c) => {
      const def = CARD_LIBRARY[c.id];
      const cName = def ? def.name : c.id;
      state.waveMemory.drawnHistory.push(cName);
      state.waveMemory.drawnByPlayer[p.name].push(cName);
      state.waveMemory.drawnCounts[cName] = (state.waveMemory.drawnCounts[cName] || 0) + 1;
      state.runMemory.cardsDrawnCounts[cName] = (state.runMemory.cardsDrawnCounts[cName] || 0) + 1;
    });
    if (state.waveMemory.drawnHistory.length > 30) {
      state.waveMemory.drawnHistory.splice(0, state.waveMemory.drawnHistory.length - 30);
    }
  }
  return drawn;
}

function countNonGunCards(p) {
  return [...p.hand, ...p.drawPile, ...p.discardPile].filter((c) => c.id !== "gun").length;
}

function computePlayerAttack(p, baseDmg) {
  let dmg = baseDmg + p.statuses.annoyedAtk;
  dmg += 2 * countRelic(p, "brass_knuckles") + 6 * countRelic(p, "coles_manager_key") + (state.stageAnomaly === "brimstone_rain" ? 2 : 0);
  if (p.fightPowers && p.fightPowers.pyramidScheme > 0) dmg += p.fightPowers.pyramidScheme;
  if (p.statuses.embarrassed > 0) {
    if (p.classId === "drunkard") dmg += 3;
    else dmg -= 1;
  }
  const finalDmg = Math.max(0, dmg);
  return isLiteralGodPlayer(p) && finalDmg > 0 ? Math.round(finalDmg * 1000) : finalDmg;
}

function computePlayerBlockGain(p, baseBlk) {
  let blk = baseBlk;
  if (p.statuses.embarrassed > 0) blk -= 1;
  const finalBlk = Math.max(0, blk);
  return isLiteralGodPlayer(p) && finalBlk > 0 ? Math.round(finalBlk * 100) : finalBlk;
}

function healPlayer(p, amount, healer = null, cardName = null) {
  const effAmt = amount > 0 && (isLiteralGodPlayer(p) || isLiteralGodPlayer(healer)) ? Math.round(amount * 25) : amount;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + effAmt);
  const gained = p.hp - before;
  if (effAmt > 0 && cardName && (healer || p)) {
    recordWaveHealEvent(healer || p, p, cardName, effAmt);
  }
  if (
    amount > 0 &&
    p.fightPowers &&
    p.fightPowers.bunningsSnag > 0 &&
    !state.pendingShop &&
    !state.pendingGunsmith &&
    !state.pendingCampfire &&
    !state.pendingEvent &&
    !state.pendingReward &&
    livingEnemies().length > 0
  ) {
    const randE = randomFrom(livingEnemies());
    const idx = state.enemies.indexOf(randE);
    const dealt = damageEnemy(randE, p.fightPowers.bunningsSnag, false, p);
    spawnFloatText(`SNAG -${dealt}`, "fp-warn", true, { kind: "enemy", idx });
  }
  return gained;
}

function triggerGremlinPassive(p) {
  if (!p || p.classId !== "gremlin") return;
  const alive = livingEnemies();
  if (alive.length === 0) return;
  const e = randomFrom(alive);
  const idx = state.enemies.indexOf(e);
  const dealt = damageEnemy(e, 4, true, p);
  spawnFloatText(`GREMLIN -${dealt}`, "fp-warn", true, { kind: "enemy", idx });
}

function triggerScammerPassive(p) {
  if (!p || p.classId !== "scammer") return;
  p.bux += 4;
  playSfx("coin");
  spawnFloatText("+4$ HUSTLE", "fp-warn", true, { kind: "player" });
}

function damageEnemy(enemy, amount, ignoreBlock = false, attacker = null, killMethod = "normal", cardId = null) {
  if (!enemy || enemy.hp <= 0) return 0;
  if (!ignoreBlock && enemy.evade > 0 && amount > 0) {
    enemy.evade -= 1;
    enemy._lastDialog = { kind: "evadeBrag", ts: Date.now() };
    recordEnemyAction(enemy, "dodged attack");
    setEnemyRawDialog(enemy, "TOO SLOW!!", false, true);
    const eIdx = state.enemies.indexOf(enemy);
    playSfx("yeet");
    spawnFloatText("DODGED!", "fp-info", true, eIdx >= 0 ? { kind: "enemy", idx: eIdx } : null);
    return 0;
  }
  let dmg = amount;
  if (!ignoreBlock && attacker && hasRelic(attacker, "one_punch") && !attacker.usedOnePunchThisTurn && dmg > 0) {
    attacker.usedOnePunchThisTurn = true;
    enemy.block = 0;
    dmg *= 10;
    spawnFloatText("ONE PUNCH x10!", "fp-warn", true, { kind: "player" });
  }
  if (!ignoreBlock && attacker && hasRelic(attacker, "spicy_sauce") && !attacker.usedSpicySauceThisTurn && dmg > 0) {
    attacker.usedSpicySauceThisTurn = true;
    enemy.statuses.oiled += 1;
  }
  const sfCnt = attacker ? countRelic(attacker, "slag_furnace") : 0;
  if (!ignoreBlock && sfCnt > 0 && enemy.statuses.oiled > 0 && dmg > 0 && cardId !== "gun") {
    dmg += 10 * sfCnt;
    state.enemies.forEach((o) => { if (o !== enemy && o.hp > 0) o.statuses.oiled += sfCnt; });
  }
  if (attacker && hasRelic(attacker, "necromancer_ring") && (enemy.typeId === "boss_merchant" || enemy.typeId === "boss_gunsmith") && enemy.hp <= enemy.maxHp * 0.5 && dmg > 0) {
    dmg *= 3;
  }
  if (!ignoreBlock && attacker && hasRelic(attacker, "coles_manager_key") && enemy.block > 0 && dmg > 0) {
    enemy.block = Math.floor(enemy.block * 0.5);
  }
  if (!ignoreBlock && enemy.statuses.oiled > 0 && dmg > 0) {
    const gpCnt = attacker ? countRelic(attacker, "greasy_pan") : 0;
    if (gpCnt > 0) {
      dmg += 2 + 2 * gpCnt;
      recordRelicTrigger("greasy_pan", attacker, 0.35);
    } else {
      dmg += 2;
    }
  }
  const dealt = dmg;
  if (state.waveMemory && dealt < 9000 && dealt > state.waveMemory.maxSingleHit) {
    state.waveMemory.maxSingleHit = dealt;
  }
  if (attacker && dealt > 0) {
    recordPlayerWaveAction(attacker, "dmg", { amount: Math.min(dealt, enemy.hp + enemy.block) });
  }

  let brokeBlock = false;
  if (!ignoreBlock && enemy.block > 0) {
    const blocked = Math.min(enemy.block, dmg);
    enemy.block -= blocked;
    dmg -= blocked;
    if (enemy.block === 0 && blocked > 0) brokeBlock = true;
  }
  const scsCnt = attacker ? countRelic(attacker, "self_checkout_scanner") : 0;
  if (scsCnt > 0 && dmg >= 15) {
    attacker.bux += 4 * scsCnt;
  }
  enemy.hp = Math.max(0, enemy.hp - dmg);
  if (attacker && hasRelic(attacker, "necromancer_ring") && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5 && enemy.typeId !== "boss_merchant" && enemy.typeId !== "boss_gunsmith") {
    enemy.hp = 0;
  }
  enemy.shakeNow = true;
  enemy.hurtNow = true;
  if (brokeBlock) playSfx("shatter");

  if (enemy.hp > 0 && enemy.typeId === "boss_megagoose" && !enemy.enraged && enemy.hp <= enemy.maxHp * 0.5) {
    enemy.enraged = true;
    enemy.statuses.annoyedAtk += 2;
    recordEnemyAction(enemy, "went BERSERK (+2 atk)");
    setEnemyRawDialog(enemy, "MEGA HONK MODE ACTIVATED!!", false, true);
    playSfx("honk");
    rollEnemyMoves(enemy);
    const eIdx = state.enemies.indexOf(enemy);
    spawnFloatText("BERSERK +2 ATK!", "fp-dmg", true, eIdx >= 0 ? { kind: "enemy", idx: eIdx } : null);
  } else if (enemy.hp > 0 && !enemy.enraged && enemy.hp <= enemy.maxHp * 0.5 && ENEMY_REACTIONS.bossPhase2 && ENEMY_REACTIONS.bossPhase2[enemy.typeId]) {
    enemy.enraged = true;
    if (enemy.typeId === "boss_manager") { enemy.statuses.annoyedAtk += 3; enemy.block += 15; }
    else if (enemy.typeId === "boss_irs") { enemy.block += 20; const tp = battlePlayers()[0]; if (tp) tp.discardPile.push(makeCard("parking_ticket", 1)); }
    else if (enemy.typeId === "boss_merchant") { enemy.block += 60; enemy.gunBullets = Math.min(6, (enemy.gunBullets || 0) + 2); if (enemy.gunBluePos === 0) enemy.gunBluePos = enemy.gunBullets; }
    else if (enemy.typeId === "boss_gunsmith") { enemy.block += 150; enemy.magNormal = Math.min(30, (enemy.magNormal || 0) + 8); enemy.magBlue = Math.min(3, (enemy.magBlue || 0) + 2); }
    else if (enemy.typeId === "boss_satan") { enemy.block += 25; enemy.statuses.annoyedAtk += 2; const tp = battlePlayers()[0]; if (tp) tp.discardPile.push(makeCard("hot_potato", 1)); }
    else if (enemy.typeId === "boss_god") { enemy.block += 30; enemy.evade = (enemy.evade || 0) + 2; enemy.statuses.annoyedAtk += 2; }
    setEnemyDialog(enemy, ENEMY_REACTIONS.bossPhase2[enemy.typeId], false, getDialogueCtx(attacker || displayedPlayer(), enemy), true);
    playSfx("vine_boom");
    rollEnemyMoves(enemy);
    const eIdx = state.enemies.indexOf(enemy);
    spawnFloatText("PHASE 2!", "fp-dmg", true, eIdx >= 0 ? { kind: "enemy", idx: eIdx } : null);
  } else if (enemy.hp > 0) {
    setEnemyDialog(enemy, ENEMY_TYPES[enemy.typeId].hurtLines, false);
  } else {
    enemy.dialog = "x_x";
  }

  if (enemy.hp <= 0 && !enemy.deathStamp) {
    enemy.deathStamp = randomFrom(DEATH_STAMPS);
    ensureReputation();
    ensureRunMemory();
    ensureWaveMemory();
    state.reputation.kills += 1;
    state.reputation.killedByType[enemy.typeId] = (state.reputation.killedByType[enemy.typeId] || 0) + 1;
    if (enemy.typeId === "boss_merchant") state.reputation.merchantKills = (state.reputation.merchantKills || 0) + 1;
    if (enemy.typeId === "boss_gunsmith") state.reputation.gunsmithKills = (state.reputation.gunsmithKills || 0) + 1;
    if (enemy.typeId === "boss_satan") state.reputation.satanKills = (state.reputation.satanKills || 0) + 1;
    if (enemy.typeId === "boss_god") state.reputation.godKills = (state.reputation.godKills || 0) + 1;
    if (enemy.rank === "boss") state.reputation.bossesKilled += 1;
    if (enemy.rank === "elite") state.reputation.elitesKilled += 1;
    if (cardId === "slap") state.reputation.slapKills = (state.reputation.slapKills || 0) + 1;

    const finalMethod = killMethod !== "normal" ? killMethod : dealt >= 18 ? "nuke" : "normal";
    if (finalMethod === "nuke") state.reputation.nukeKills += 1;
    if (finalMethod === "shot") state.reputation.gunKills += 1;

    const tmpl = ENEMY_TYPES[enemy.typeId] || {};
    const eName = (tmpl.name ? tmpl.name : enemy.typeId).toLowerCase();
    const killerName = attacker ? attacker.name : (activePlayer() && activePlayer().name) || "status";
    const cardLabel = cardId && CARD_LIBRARY[cardId] ? ` (${CARD_LIBRARY[cardId].name})` : "";

    state.runMemory.killedTypeCounts[enemy.typeId] = (state.runMemory.killedTypeCounts[enemy.typeId] || 0) + 1;
    state.runMemory.killedHistory.push({ wave: state.wave, typeId: enemy.typeId, name: eName, killer: killerName, method: finalMethod, card: cardId || "" });
    if (state.runMemory.killedHistory.length > 35) state.runMemory.killedHistory.shift();
    if (enemy.rank === "boss" && !state.runMemory.bossesDefeated.includes(tmpl.name || eName)) {
      state.runMemory.bossesDefeated.push(tmpl.name || eName);
    }

    if (attacker) recordPlayerWaveAction(attacker, "kill");

    state.waveMemory.alliesKilled += 1;
    state.waveMemory.deadNames.push(eName);
    state.waveMemory.killRecords.push(`${killerName} ${finalMethod === "shot" ? "shot" : finalMethod === "nuke" ? "nuked" : finalMethod === "poison" ? "poisoned" : finalMethod === "burn" ? "burned" : "cooked"} ${eName}${cardLabel}`);

    try {
      reactEnemiesToAllyDeath(enemy, finalMethod);
    } catch (e) {
      console.warn("reactEnemiesToAllyDeath suppressed:", e);
    }

    if (dealt >= 15 && finalMethod !== "shot" && finalMethod !== "nuke") {
      playSfx("vine_boom");
      const eIdx = state.enemies.indexOf(enemy);
      spawnExplosionFx(eIdx >= 0 ? { kind: "enemy", idx: eIdx } : null, "COOKED!");
    }
  }
  return dealt;
}

function triggerInfiniteCoffee(p) {
  if (!p || !hasRelic(p, "infinite_coffee")) return;
  p.cardsPlayedThisTurn += 1;
  if (p.cardsPlayedThisTurn % 3 === 0) {
    p.energy += 1;
    drawCards(p, 1);
    spawnFloatText("COLD BREW +1/+1", "fp-warn", true, { kind: "player" });
    recordRelicTrigger("infinite_coffee", p, 0.7);
  }
}

function classifyEnemyHelpReaction(p, enemy, isTroll) {
  if (isTroll) return "troll";
  if (
    p.hp >= p.maxHp * 0.55 ||
    hasMajorThreatInHand(p) ||
    enemy.hp <= enemy.maxHp * 0.5 ||
    (state.waveMemory && state.waveMemory.alliesKilled > 0)
  ) {
    return "food";
  }
  return "stupid";
}

function applySupportTarget(playerIdx, side, targetIdx) {
  const sp = state.pendingSupportPick;
  if (!sp || sp.playerIdx !== playerIdx) return;
  const p = state.players[playerIdx];
  const cardObj = p && p.hand ? p.hand[sp.handIndex] : null;
  state.pendingSupportPick = null;
  closeModal();

  if (!p || !cardObj) {
    syncOnline();
    render();
    return;
  }

  const def = CARD_LIBRARY[cardObj.id];
  const cost = getEffectiveCardCost(p, cardObj);
  if (p.energy < cost) {
    playSfx("click");
    log("not enough energy");
    syncOnline();
    render();
    return;
  }

  p.energy -= cost;
  p.hand.splice(sp.handIndex, 1);
  if (!def.vanish) p.discardPile.push(cardObj);
  if (state.waveMemory) {
    state.waveMemory.totalCardsPlayed += 1;
    if (!state.waveMemory.cardCounts) state.waveMemory.cardCounts = {};
    state.waveMemory.cardCounts[cardObj.id] = (state.waveMemory.cardCounts[cardObj.id] || 0) + 1;
    state.waveMemory.lastCardName = def.name;
    state.waveMemory.lastCardCount = state.waveMemory.cardCounts[cardObj.id];
  }
  dialogueLockUntil = Date.now() + 2800;
  currentActionMeta = { kind: "player", cardId: cardObj.id, actor: p.name };
  triggerInfiniteCoffee(p);

  const lvl = cardObj.level || 1;
  const id = cardObj.id;

  if (side === "player") {
    const ally = state.players[targetIdx];
    const isSelf = targetIdx === playerIdx;
    const tSide = isSelf ? "self" : "ally";
    if (!ally || ally.hp <= 0 || ally.disconnected) {
      currentActionMeta = null;
      syncOnline();
      render();
      return;
    }

    recordPlayerWaveAction(p, "card", { cardId: cardObj.id, cardName: def.name, targetName: ally.name });

    let didHeal = false;
    if (id === "bandaids") {
      const amt = 5 * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP`, "fp-heal", true, { kind: "player" });
      log(`${p.name} patched ${ally.name} (+${amt} hp)`);
    } else if (id === "tap_water") {
      ally.statuses.poisoned = 0;
      const amt = 4 * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP / CURED`, "fp-heal", true, { kind: "player" });
      log(`${p.name} gave ${ally.name} tap water (+${amt} hp, cured poison)`);
    } else if (id === "ice_pack") {
      const amt = 5 * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      const blk = computePlayerBlockGain(ally, 4 * lvl);
      ally.block += blk;
      recordSupportEvent(p.name, ally.name, tSide, "BLK", def.name, blk);
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP / +${blk} BLK`, "fp-heal", true, { kind: "player" });
      log(`${p.name} gave ${ally.name} ice pack (+${amt} hp, +${blk} blk)`);
    } else if (id === "mystery_kebab") {
      const amt = 11 * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      const sick = !hasRelic(ally, "god_mode") && Math.random() < 0.25;
      if (sick) ally.statuses.poisoned += 2 + (hasRelic(p, "toxic_barrel") ? 1 : 0);
      playSfx(sick ? "poison" : "heal");
      triggerScreenFx(sick ? "fx-poison" : "fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP${sick ? " (PSN!)" : ""}`, sick ? "fp-warn" : "fp-heal", true, { kind: "player" });
      log(`${p.name} fed ${ally.name} mystery kebab (+${amt} hp${sick ? ", got poisoned!" : ""})`);
    } else if (id === "pizza_slice") {
      const amt = 6 * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      const blk = computePlayerBlockGain(ally, 3 * lvl);
      ally.block += blk;
      recordSupportEvent(p.name, ally.name, tSide, "BLK", def.name, blk);
      const others = livingPlayers().filter((pl) => pl !== ally);
      if (others.length > 0) {
        const hurt = others.filter((pl) => pl.hp < pl.maxHp);
        healPlayer(randomFrom(hurt.length > 0 ? hurt : others), 3 * lvl, p, def.name);
      }
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP / +${blk} BLK`, "fp-heal", true, { kind: "player" });
      log(`${p.name} shared pizza slice with ${ally.name} (+${amt} hp, +${blk} blk)`);
    } else if (id === "toilet_paper") {
      const amt = (p.hand.length + 1) * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP`, "fp-heal", true, { kind: "player" });
      log(`${p.name} wrapped ${ally.name} in TP (+${amt} hp)`);
    } else if (id === "giveteam_toilet_paper_pack") {
      const amt = (3 + p.hand.length + 1) * lvl;
      livingPlayers().forEach((pl) => healPlayer(pl, amt, p, def.name));
      didHeal = true;
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`TEAM +${amt} HP`, "fp-heal", true, { kind: "player" });
      log(`${p.name} shared toilet paper pack (everyone +${amt} hp)`);
    } else if (id === "lunchbox") {
      const amt = 7 * lvl;
      const others = livingPlayers().filter((pl) => pl !== ally);
      if (others.length > 0 && Math.random() < 0.25) {
        const thief = randomFrom(others);
        healPlayer(thief, amt, p, def.name);
        didHeal = true;
        playSfx("snatch");
        triggerScreenFx("fx-heal");
        spawnFloatText(`${thief.name} +${amt} HP`, "fp-heal", true, { kind: "player" });
        log(`${thief.name} stole ${ally.name}'s lunch (+${amt} hp)!`);
      } else {
        healPlayer(ally, amt, p, def.name);
        didHeal = true;
        playSfx("heal");
        triggerScreenFx("fx-heal");
        spawnFloatText(`${ally.name} +${amt} HP`, "fp-heal", true, { kind: "player" });
        log(`${p.name} gave ${ally.name} stolen lunch (+${amt} hp)`);
      }
    } else if (id === "giveteammate_heal_potion") {
      const amt = (isSelf ? 7 : 9) * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      playSfx("gulp");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP`, "fp-heal", true, { kind: "player" });
      log(`${p.name} healed ${ally.name} for +${amt} hp`);
    } else if (id === "ultra_comfy_bed") {
      const amt = 12 * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      if (!isImmuneToControl(ally)) ally.statuses.stunned += 1;
      playSfx("heal");
      triggerScreenFx("fx-sleep");
      spawnFloatText(`${ally.name} +${amt} HP (ZZZ)`, "fp-heal", true, { kind: "player" });
      log(`${ally.name} napped in ultra comfy bed (+${amt} hp)`);
    } else if (id === "british_tea") {
      const amt = 7 * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      drawCards(ally, lvl);
      if (!isImmuneToControl(ally)) {
        ally.statuses.embarrassed = 1;
        ally.block = Math.max(0, ally.block - 1);
      }
      playSfx("gulp");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP`, "fp-heal", true, { kind: "player" });
      log(`${p.name} poured ${ally.name} british tea (+${amt} hp, drew ${lvl})`);
    } else if (id === "adrenaline") {
      if (isSelf) p.energy += lvl;
      else ally.nextTurnEnergyBonus += lvl;
      drawCards(ally, 1 + lvl);
      triggerGremlinPassive(p);
      playSfx("gulp");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${lvl} NRG!`, "fp-warn", true, { kind: "player" });
      log(`${p.name} gave ${ally.name} adrenaline (+${lvl} nrg, drew ${1 + lvl})`);
    } else if (id === "drink") {
      const gainE = 1 + lvl;
      if (isSelf) {
        p.energy += gainE;
        p.fightMaxEnergyBonus += 1;
        p.nextTurnEnergyPenalty += 3;
      } else {
        ally.nextTurnEnergyBonus += gainE;
      }
      if (!hasRelic(ally, "god_mode")) {
        ally.statuses.poisoned += 1 + (hasRelic(p, "toxic_barrel") ? 1 : 0);
        ally.hp = Math.max(0, ally.hp - 2);
      }
      triggerGremlinPassive(p);
      playSfx("gulp");
      triggerScreenFx("fx-poison", "screen-shake");
      spawnFloatText(`${ally.name} +${gainE} NRG`, "fp-warn", true, { kind: "player" });
      log(`${p.name} gave ${ally.name} expired energy drink`);
      if (ally.hp <= 0) {
        currentActionMeta = null;
        checkPlayersDead();
        return;
      }
    } else if (id === "giveteammate_energy_drink") {
      const gainE = 1 + lvl;
      if (isSelf) {
        p.energy += gainE;
        p.nextTurnEnergyPenalty += 1;
      } else {
        ally.nextTurnEnergyBonus += gainE;
        drawCards(ally, 1);
      }
      playSfx("gulp");
      spawnFloatText(`${ally.name} +${gainE} NRG`, "fp-warn", true, { kind: "player" });
      log(`${p.name} tossed energy drink to ${ally.name} (+${gainE} nrg)`);
    } else if (id === "shield") {
      const blk = computePlayerBlockGain(ally, 7 * lvl);
      ally.block += blk;
      recordSupportEvent(p.name, ally.name, tSide, "BLK", def.name, blk);
      recordPlayerWaveAction(p, "block");
      playSfx("block");
      triggerScreenFx("fx-block");
      spawnFloatText(`${ally.name} +${blk} BLK`, "fp-blk", true, { kind: "player" });
      log(`${p.name} shielded ${ally.name} (+${blk} blk)`);
    } else if (id === "smoke_grenade") {
      const blk = computePlayerBlockGain(ally, 7 * lvl);
      ally.block += blk;
      recordSupportEvent(p.name, ally.name, tSide, "BLK", def.name, blk);
      recordPlayerWaveAction(p, "block");
      drawCards(ally, lvl);
      playSfx("smoke");
      triggerScreenFx("fx-smoke");
      spawnFloatText(`${ally.name} +${blk} BLK`, "fp-blk", true, { kind: "player" });
      log(`${p.name} smoked ${ally.name} (+${blk} blk, drew ${lvl})`);
    } else if (id === "trash_lid") {
      const blk = computePlayerBlockGain(ally, 9 * lvl);
      ally.block += blk;
      recordSupportEvent(p.name, ally.name, tSide, "BLK", def.name, blk);
      recordPlayerWaveAction(p, "block");
      drawCards(ally, 1);
      if (!isImmuneToControl(ally)) {
        ally.statuses.embarrassed = 1;
        ally.block = Math.max(0, ally.block - 1);
      }
      playSfx("block");
      triggerScreenFx("fx-block");
      spawnFloatText(`${ally.name} +${blk} BLK`, "fp-blk", true, { kind: "player" });
      log(`${p.name} gave ${ally.name} trash lid (+${blk} blk, drew 1)`);
    } else if (id === "vodka") {
      const blk = computePlayerBlockGain(ally, 6 * lvl);
      ally.block += blk;
      recordSupportEvent(p.name, ally.name, tSide, "BLK", def.name, blk);
      recordPlayerWaveAction(p, "block");
      ally.statuses.annoyed += 2 * lvl;
      if (ally.statuses.annoyedAtk === 0) ally.statuses.annoyedAtk = 1;
      playSfx("gulp");
      triggerScreenFx("fx-drunk", "screen-wobble");
      spawnFloatText(`${ally.name} +${blk} BLK`, "fp-blk", true, { kind: "player" });
      log(`${p.name} poured ${ally.name} cheap vodka (+${blk} blk, annoyed)`);
    } else if (id === "giveteam_6pack_vodka") {
      const targets = livingPlayers();
      const blkAmt = targets.length === 1 ? 8 * lvl : 5 * lvl;
      targets.forEach((pl) => {
        const blk = computePlayerBlockGain(pl, blkAmt);
        pl.block += blk;
        recordSupportEvent(p.name, pl.name, pl === p ? "self" : "ally", "BLK", def.name, blk);
        pl.statuses.annoyed += 2 * lvl;
        if (pl.statuses.annoyedAtk === 0) pl.statuses.annoyedAtk = 1;
      });
      recordPlayerWaveAction(p, "block");
      playSfx("gulp");
      triggerScreenFx("fx-drunk", "screen-wobble");
      spawnFloatText(`TEAM +${blkAmt} BLK!`, "fp-blk", true, { kind: "player" });
      log(`${p.name} shared 6-pack vodka with everyone!`);
    } else if (id === "sunscreen") {
      ally.statuses.embarrassed = 0;
      ally.statuses.poisoned = 0;
      const blk = computePlayerBlockGain(ally, 7 * lvl);
      ally.block += blk;
      recordSupportEvent(p.name, ally.name, tSide, "BLK", def.name, blk);
      recordPlayerWaveAction(p, "block");
      const tEnemy = getTargetEnemy();
      let dealt = 0;
      if (tEnemy) dealt = damageEnemy(tEnemy, computePlayerAttack(p, 4 * lvl), false, p, "normal", "sunscreen");
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${blk} BLK`, "fp-heal", true, { kind: "player" });
      log(`${p.name} put sunscreen on ${ally.name} (+${blk} blk${dealt ? `, -${dealt} dmg` : ""})`);
    } else if (id === "holy_water") {
      ally.statuses.poisoned = 0;
      ally.statuses.embarrassed = 0;
      const amt = 8 * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      const blk = computePlayerBlockGain(ally, 5 * lvl);
      ally.block += blk;
      recordSupportEvent(p.name, ally.name, tSide, "BLK", def.name, blk);
      recordPlayerWaveAction(p, "block");
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP / +${blk} BLK`, "fp-heal", true, { kind: "player" });
      log(`${p.name} blessed ${ally.name} with holy water (+${amt} hp, +${blk} blk, cleansed!)`);
    } else if (id === "fire_extinguisher") {
      ally.statuses.poisoned = 0;
      ally.statuses.embarrassed = 0;
      const blk = computePlayerBlockGain(ally, 8 * lvl);
      ally.block += blk;
      recordSupportEvent(p.name, ally.name, tSide, "BLK", def.name, blk);
      recordPlayerWaveAction(p, "block");
      const tEnemy = getTargetEnemy();
      let stunned = false;
      if (tEnemy && tEnemy.statuses.oiled > 0) {
        tEnemy.statuses.oiled = 0;
        tEnemy.statuses.stunned += lvl;
        tEnemy.timesStunned = (tEnemy.timesStunned || 0) + 1;
        rollEnemyMoves(tEnemy);
        triggerScammerPassive(p);
        stunned = true;
      }
      playSfx(stunned ? "stun" : "smoke");
      triggerScreenFx("fx-smoke");
      spawnFloatText(`${ally.name} +${blk} BLK`, "fp-blk", true, { kind: "player" });
      log(`${p.name} sprayed fire extinguisher on ${ally.name} (+${blk} blk${stunned ? ", stunned oiled enemy!" : ""})`);
    } else if (id === "bunnings_snag") {
      p.fightPowers.bunningsSnag += 4 * lvl;
      const amt = 4 * lvl;
      healPlayer(ally, amt, p, def.name);
      didHeal = true;
      triggerGremlinPassive(p);
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP / SNAG`, "fp-heal", true, { kind: "player" });
      log(`${p.name} fed ${ally.name} a Bunnings Snag (+${amt} hp & snag power!)`);
    }

    currentActionMeta = null;
    if (!allyDiedThisPlay) {
      if (didHeal && state.waveMemory && state.waveMemory.healEvents.length >= 2 && livingEnemies().length > 0 && Math.random() < 0.55) {
        const spk = pickNextSpeaker(livingEnemies());
        setEnemyDialog(spk, EXTRA_DIALOGUE.followUp.afterAllyHeal, false, getDialogueCtx(p, spk), true);
      } else {
        reactEnemiesToCard(id, p, null, { isHeal: didHeal, healedAlly: ally.name });
      }
    }
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  const enemy = state.enemies[targetIdx];
  if (!enemy || enemy.hp <= 0) {
    currentActionMeta = null;
    syncOnline();
    render();
    return;
  }
  const enemyAnchor = { kind: "enemy", idx: targetIdx };
  const tmpl = ENEMY_TYPES[enemy.typeId] || {};
  const enemyName = tmpl.name || enemy.typeId;
  recordPlayerWaveAction(p, "card", { cardId: cardObj.id, cardName: def.name, targetName: enemyName });
  if (state.waveMemory) state.waveMemory.playerHealedEnemies += 1;

  let isTroll = false;
  if (id === "ultra_comfy_bed") {
    const amt = 12 * lvl;
    enemy.hp = Math.min(enemy.maxHp, enemy.hp + amt);
    recordSupportEvent(p.name, enemyName, "enemy", "HP", def.name, amt);
    enemy.statuses.stunned += 1;
    enemy.timesStunned = (enemy.timesStunned || 0) + 1;
    rollEnemyMoves(enemy);
    triggerScammerPassive(p);
    isTroll = true;
    playSfx("stun");
    spawnFloatText(`+${amt} HP / STUN!`, "fp-warn", true, enemyAnchor);
    log(`${p.name} tucked ${enemyName} into bed (+${amt} hp, STUNNED!)`);
  } else if (id === "drink") {
    const stacks = 1 + (hasRelic(p, "toxic_barrel") ? 1 : 0);
    enemy.statuses.poisoned += stacks;
    damageEnemy(enemy, 2, true, p, "poison", "drink");
    isTroll = true;
    playSfx("poison");
    spawnFloatText(`-2 HP / +${stacks} PSN`, "fp-warn", true, enemyAnchor);
    log(`${p.name} forced ${enemyName} to drink expired energy drink!`);
  } else if (id === "fire_extinguisher" && enemy.statuses.oiled > 0) {
    enemy.statuses.oiled = 0;
    enemy.statuses.stunned += lvl;
    enemy.timesStunned = (enemy.timesStunned || 0) + 1;
    rollEnemyMoves(enemy);
    triggerScammerPassive(p);
    isTroll = true;
    playSfx("stun");
    spawnFloatText("FOAM STUN!", "fp-warn", true, enemyAnchor);
    log(`${p.name} foam-stunned oiled ${enemyName}!`);
  } else if (def.heal) {
    const amt = def.heal * lvl;
    enemy.hp = Math.min(enemy.maxHp, enemy.hp + amt);
    recordSupportEvent(p.name, enemyName, "enemy", "HP", def.name, amt);
    if (id === "tap_water" || id === "sunscreen") enemy.statuses.poisoned = 0;
    if (def.block) {
      const blk = def.block * lvl;
      enemy.block += blk;
      recordSupportEvent(p.name, enemyName, "enemy", "BLK", def.name, blk);
    }
    playSfx("heal");
    spawnFloatText(`+${amt} HP?!`, "fp-heal", true, enemyAnchor);
    log(`${p.name} literally healed ${enemyName} for +${amt} HP!`);
  } else if (def.block || id === "smoke_grenade" || id === "trash_lid" || id === "vodka" || id === "giveteam_6pack_vodka" || id === "sunscreen" || id === "fire_extinguisher") {
    const blk = (def.block || 7) * lvl;
    enemy.block += blk;
    recordSupportEvent(p.name, enemyName, "enemy", "BLK", def.name, blk);
    if (id === "vodka" || id === "giveteam_6pack_vodka") {
      enemy.statuses.annoyed += 2 * lvl;
      if (enemy.statuses.annoyedAtk === 0) enemy.statuses.annoyedAtk = 1;
    }
    playSfx("block");
    spawnFloatText(`+${blk} BLK?!`, "fp-blk", true, enemyAnchor);
    log(`${p.name} gave ${enemyName} +${blk} block!`);
  } else {
    enemy.statuses.annoyed += 1;
    if (enemy.statuses.annoyedAtk === 0) enemy.statuses.annoyedAtk = 1;
    recordSupportEvent(p.name, enemyName, "enemy", "BUFF", def.name, 1);
    playSfx("gulp");
    spawnFloatText("BUFFED ENEMY?!", "fp-warn", true, enemyAnchor);
    log(`${p.name} buffed ${enemyName}!`);
  }
  currentActionMeta = null;

  if (enemy.hp > 0) {
    enemy._lastDialog = { kind: isTroll ? "taunt" : "helpedMe", ts: Date.now() };
    const isSuperOrGod = enemy.typeId === "boss_god" || enemy.typeId === "boss_merchant" || enemy.typeId === "boss_gunsmith";
    if (!isTroll && !isSuperOrGod && isLiteralGodPlayer(p) && ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.healEnemy) {
      setEnemyDialog(enemy, ENEMY_REACTIONS.literalGodMoments.healEnemy, false, getDialogueCtx(p, enemy), true);
    } else {
      const mode = classifyEnemyHelpReaction(p, enemy, isTroll);
      const pool =
        mode === "troll"
          ? ENEMY_REACTIONS.enemyHelpedTroll
          : mode === "food"
          ? ENEMY_REACTIONS.enemyHelpedFood
          : ENEMY_REACTIONS.enemyHelpedStupid;
      setEnemyDialog(enemy, pool, false, getDialogueCtx(p, enemy), true);
    }
  }

  checkBattleEnd();
  syncOnline();
  render();
}

function cancelSupportPick(playerIdx) {
  if (!state.pendingSupportPick || state.pendingSupportPick.playerIdx !== playerIdx) return;
  state.pendingSupportPick = null;
  closeModal();
  syncOnline();
  render();
}

function playCard(handIndex, evt = null) {
  if (!isMyTurn()) return;
  const forceModal = Boolean(evt && evt.shiftKey);
  emitHover(null);
  previewHoverTarget(null, null);
  if (net.mode === "client") {
    sendClientAction({ action: "playCard", handIndex, targetEnemyIdx: state.targetEnemyIdx });
    return;
  }
  executePlayCard(state.activePlayerIdx, handIndex, state.targetEnemyIdx, forceModal);
}

function executePlayCard(playerIdx, handIndex, targetIdx, forceModal = false) {
  if (state.busy) return;
  const p = state.players[playerIdx];
  const cardObj = p && p.hand ? p.hand[handIndex] : null;
  if (!cardObj) return;
  const cardId = cardObj.id;

  if (SUPPORT_CARD_IDS.has(cardId)) {
    const cost = getEffectiveCardCost(p, cardObj);
    if (p.energy < cost) {
      playSfx("click");
      log("not enough energy");
      syncOnline();
      return;
    }
    if (net.mode === "solo" && !forceModal) {
      state.pendingSupportPick = { playerIdx, handIndex };
      applySupportTarget(playerIdx, "player", playerIdx);
      return;
    }
    playSfx("card");
    state.pendingSupportPick = { playerIdx, handIndex };
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }

  const target = getTargetEnemy(targetIdx);
  const prevLen = p.hand.length;
  const prevE = p.energy;
  const prevTargetHp = target ? target.hp : 0;
  const prevTargetBlk = target ? target.block : 0;
  const prevTargetOil = target && target.statuses ? target.statuses.oiled : 0;
  const prevCardLevel = cardObj.level || 1;
  allyDiedThisPlay = false;
  currentActionMeta = { kind: "player", cardId, actor: p.name };

  try {
    executePlayCardCore(playerIdx, handIndex, targetIdx);
  } catch (err) {
    console.error("Card play error caught:", err);
  } finally {
    currentActionMeta = null;
    syncOnline();
    render();
  }

  const cardWasPlayed = p.hand.length !== prevLen || p.energy !== prevE || cardId === "gun";
  if (cardWasPlayed) {
    dialogueLockUntil = Date.now() + 2800;
    const def = CARD_LIBRARY[cardId];
    const tName = target && ENEMY_TYPES[target.typeId] ? ENEMY_TYPES[target.typeId].name : "";
    recordPlayerWaveAction(p, "card", { cardId, cardName: def ? def.name : cardId, targetName: tName });
    if (state.waveMemory) {
      state.waveMemory.totalCardsPlayed += 1;
      if (!state.waveMemory.cardCounts) state.waveMemory.cardCounts = {};
      state.waveMemory.cardCounts[cardId] = (state.waveMemory.cardCounts[cardId] || 0) + 1;
      state.waveMemory.lastCardName = def ? def.name : cardId;
      state.waveMemory.lastCardCount = state.waveMemory.cardCounts[cardId];
      if (["fighter_jet", "rocket_launcher", "owner_10s", "shopping_cart"].includes(cardId)) {
        state.waveMemory.nukesUsed += 1;
      }
    }
    const dealtAmt = target ? Math.max(0, prevTargetHp - target.hp) : 0;
    const brokeBlk = Boolean(target && prevTargetBlk > 0 && target.block === 0);
    const ignited = Boolean(cardId === "matchstick" && prevTargetOil > 0);
    if (
      !allyDiedThisPlay &&
      cardId !== "gun" &&
      cardId !== "fake_bill" &&
      cardId !== "hot_potato" &&
      cardId !== "snatch" &&
      livingEnemies().length > 0
    ) {
      try {
        reactEnemiesToCard(cardId, p, target, { dealt: dealtAmt, brokeBlock: brokeBlk, ignited, cardLevel: prevCardLevel });
      } catch (e) {
        console.warn("reactEnemiesToCard error:", e);
      }
      syncOnline();
      render();
    }
  }
}

function executePlayCardCore(playerIdx, handIndex, targetIdx) {
  if (state.busy) return;
  const p = state.players[playerIdx];
  if (!p.fightPowers) p.fightPowers = { bunningsSnag: 0, tinfoilHat: 0, pyramidScheme: 0 };
  const cardObj = p.hand[handIndex];
  if (!cardObj) return;
  const def = CARD_LIBRARY[cardObj.id];
  const cost = getEffectiveCardCost(p, cardObj);
  const target = getTargetEnemy(targetIdx);
  const eIdx = target ? state.enemies.indexOf(target) : -1;
  const enemyAnchor = eIdx >= 0 ? { kind: "enemy", idx: eIdx } : null;

  if (p.energy < cost) {
    playSfx("click");
    log("not enough energy");
    syncOnline();
    return;
  }

  if (cost === 0 && cardObj.id !== "gun") {
    state.enemies.forEach((en, i) => {
      if (en.hp > 0 && en.typeId === "boss_manager") {
        en.statuses.annoyedAtk += 1;
        setEnemyRawDialog(en, "ZERO COST?! CALLING SECURITY!!", false, true);
        rollEnemyMoves(en);
        spawnFloatText("MANAGER +1 ATK!", "fp-warn", true, { kind: "enemy", idx: i });
      }
    });
  }

  if (cardObj.id === "gun_mag") {
    const g = getGunForCard(p, cardObj);
    if (g) log(`MAG: ${g.magNormal} normal / ${g.magBlue} blue (cap ${g.maxBullets}N/${g.maxBlue}B)`);
    playSfx("card", false);
    return;
  }

  if (cardObj.id === "gun") {
    const g = getGunForCard(p, cardObj);
    if (!g) return;
    const unlimitedGun = hasRelic(p, "instaloader") || hasRelic(p, "dual_wield_god") || isLiteralGodPlayer(p);
    const maxFires = hasRelic(p, "forge_heart") ? 2 : 1;
    g.firesThisTurn = g.firesThisTurn || (g.firedThisTurn ? 1 : 0);
    if (g.firesThisTurn >= maxFires && !unlimitedGun) {
      log("this gun already fired all its shots this turn!");
      syncOnline();
      return;
    }
    if (!target) return;
    g.firesThisTurn += 1;
    if (!unlimitedGun && g.firesThisTurn >= maxFires) g.firedThisTurn = true;
    const freeSpeedload = unlimitedGun || hasRelic(p, "forge_heart") || hasRelic(p, "gold_trigger") || (hasRelic(p, "speedloader") && !g.usedSpeedloader);
    if (hasRelic(p, "speedloader") && !g.usedSpeedloader && !unlimitedGun) {
      recordRelicTrigger("speedloader", p, 0.55);
    }
    g.usedSpeedloader = true;
    fireGun(p, target, freeSpeedload, enemyAnchor, g);
    syncLegacyGunFields(p);
    triggerInfiniteCoffee(p);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "gun_ammo" || cardObj.id === "gun_ammo_blue") {
    const guns = ensurePlayerGuns(p);
    if (guns.length === 0) {
      playSfx("click");
      log("u threw ur guns away - nothing to load!");
      syncOnline();
      return;
    }
    const isBlue = cardObj.id === "gun_ammo_blue";
    const eligibleIdxs = guns
      .map((g, i) => {
        if (g.hasMag) {
          return isBlue ? (g.magBlue < g.maxBlue ? i : -1) : (g.magNormal < g.maxBullets ? i : -1);
        }
        if (isBlue) return g.bluePositions.length < g.maxBlue && g.bullets < 6 ? i : -1;
        return g.bullets < 6 ? i : -1;
      })
      .filter((i) => i !== -1);
    if (eligibleIdxs.length === 0) {
      playSfx("click");
      log(isBlue ? "all guns are maxed on blue bullets!" : "all guns are full!");
      syncOnline();
      return;
    }
    if (eligibleIdxs.length > 1) {
      state.pendingGunPick = { playerIdx, handIndex, cardId: cardObj.id, level: cardObj.level || 1, eligibleIdxs };
      playSfx("card");
      syncOnline();
      render();
      syncModalsFromState();
      return;
    }
    state.pendingGunPick = { playerIdx, handIndex, cardId: cardObj.id, level: cardObj.level || 1, eligibleIdxs };
    applyGunAmmoPick(playerIdx, eligibleIdxs[0]);
    return;
  }

  if (cardObj.id === "tape") {
    const pairs = getTapeablePairsInHand(p, cardObj.uid);
    if (pairs.length === 0) {
      playSfx("click");
      log("u need 2 of the same non-taped card in hand");
      syncOnline();
      return;
    }
    playSfx("card");
    p.energy -= cost;
    p.hand.splice(handIndex, 1);
    p.discardPile.push(cardObj);
    triggerInfiniteCoffee(p);
    state.pendingTape = { playerIdx, tapeLevel: cardObj.level, pairIds: pairs };
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }

  p.energy -= cost;
  p.hand.splice(handIndex, 1);
  if (hasRelic(p, "down_down_stamp") && !p.usedDownDownThisTurn) {
    p.usedDownDownThisTurn = true;
    state.enemies.forEach((en) => { if (en.hp > 0) en.statuses.oiled += 2; });
    spawnFloatText("DOWN-DOWN OIL!", "fp-warn", true, { kind: "player" });
  }
  if (hasRelic(p, "copy_machine") && cardObj.id !== "gun" && cardObj.id !== "gun_ammo" && cardObj.id !== "gun_ammo_blue" && p.hand.length < getMaxHandSize(p)) {
    p.hand.push(makeCard(cardObj.id, cardObj.level));
  }
  triggerInfiniteCoffee(p);

  if (def.damage && p.fightPowers.pyramidScheme > 0) {
    p.bux += 3 * p.fightPowers.pyramidScheme;
  }

  if (cardObj.id === "fighter_jet") {
    const aoeDmg = computePlayerAttack(p, 20 * cardObj.level);
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        e.block = 0;
        const d = damageEnemy(e, aoeDmg, false, p, "nuke", "fighter_jet");
        if (e.hp > 0) {
          e.statuses.stunned += 1;
          e.timesStunned = (e.timesStunned || 0) + 1;
          rollEnemyMoves(e);
        }
        spawnFloatText(`-${d}`, "fp-dmg", true, { kind: "enemy", idx });
        spawnExplosionFx({ kind: "enemy", idx }, "BOOM!");
      }
    });
    const crashTarget = target && target.hp > 0 ? target : livingEnemies()[0] || null;
    let crashDmg = 0;
    if (crashTarget) {
      const cIdx = state.enemies.indexOf(crashTarget);
      crashDmg = damageEnemy(crashTarget, computePlayerAttack(p, 12 * cardObj.level), false, p, "nuke", "fighter_jet");
      spawnFloatText(`-${crashDmg} JET CRASH!`, "fp-warn", true, cIdx >= 0 ? { kind: "enemy", idx: cIdx } : null);
    }
    triggerScammerPassive(p);
    triggerGremlinPassive(p);
    playSfx("yeet");
    playSfx("bang");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("CFA-44 YEETED!!", "banner-bang");
    log(`${p.name} launched ADMM (${aoeDmg} to all) & THREW THE ENTIRE CFA-44 (+${crashDmg} dmg)!`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  const triggerDevilsPitchfork = () => {
    const dpCnt = countRelic(p, "devils_pitchfork");
    if (dpCnt <= 0) return;
    state.enemies.forEach((en, idx) => {
      if (en.hp > 0 && en.statuses && en.statuses.oiled > 0) {
        const sd = damageEnemy(en, 4 * dpCnt, true, p, "normal", "pitchfork");
        spawnFloatText(`PITCHFORK -${sd}`, "fp-warn", true, { kind: "enemy", idx });
      }
    });
  };

  if (cardObj.id === "pitchfork") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    let oiledBonus = false;
    if (target) {
      oiledBonus = target.statuses.oiled > 0;
      dealt = damageEnemy(target, computePlayerAttack(p, (7 + (oiledBonus ? 5 : 0)) * cardObj.level), false, p, "normal", "pitchfork");
      if (oiledBonus && target.hp > 0) {
        target.statuses.poisoned += 2 * cardObj.level + countRelic(p, "toxic_barrel");
        triggerDevilsPitchfork();
      }
    }
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(oiledBonus ? `-${dealt} +PSN!` : `-${dealt}`, oiledBonus ? "fp-warn" : "fp-dmg", true, enemyAnchor);
    log(`${p.name} jabbed with pitchfork (-${dealt} dmg${oiledBonus ? ", oiled bonus +psn!" : ""})`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "brimmstone") {
    p.discardPile.push(cardObj);
    const dmg = computePlayerAttack(p, 10 * cardObj.level);
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        e.statuses.oiled += 2 * cardObj.level;
        const d = damageEnemy(e, dmg, false, p, "nuke", "brimmstone");
        spawnFloatText(`-${d} OIL`, "fp-warn", true, { kind: "enemy", idx });
      }
    });
    triggerDevilsPitchfork();
    triggerScammerPassive(p);
    playSfx("bang");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("BRIMMSTONE!!", "banner-bang");
    log(`${p.name} rained brimmstone (${dmg} dmg & +${2 * cardObj.level} oil to ALL!)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "hellfire_pepper") {
    p.discardPile.push(cardObj);
    p.statuses.annoyed += 2 * cardObj.level;
    if (p.statuses.annoyedAtk === 0) p.statuses.annoyedAtk = 1;
    let dealt = 0;
    let ignited = false;
    if (target) {
      ignited = target.statuses.oiled > 0;
      dealt = damageEnemy(target, computePlayerAttack(p, (6 + (ignited ? 14 : 0)) * cardObj.level), false, p, ignited ? "nuke" : "normal", "hellfire_pepper");
      if (ignited) {
        triggerDevilsPitchfork();
        target.statuses.oiled = 0;
      }
    }
    playSfx(ignited ? "bang" : "hit");
    if (ignited) spawnExplosionFx(enemyAnchor, "HELLFIRE!");
    triggerScreenFx(ignited ? "fx-bang" : "", ignited ? "screen-shake-hard" : "screen-shake");
    spawnFloatText(ignited ? `IGNITE -${dealt}!` : `-${dealt} +ANNOY`, "fp-warn", true, enemyAnchor);
    log(`${p.name} used hellfire pepper (-${dealt} dmg${ignited ? ", IGNITED!" : ""})`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "deal_with_devil") {
    if (!hasRelic(p, "god_mode")) p.hp = Math.max(1, p.hp - 6);
    p.energy += 2 * cardObj.level;
    p.bux += 25 * cardObj.level;
    drawCards(p, 2 * cardObj.level);
    triggerGremlinPassive(p);
    playSfx("cash");
    triggerScreenFx("fx-hurt", "screen-shake");
    spawnFloatText(`+${2 * cardObj.level} NRG / +${25 * cardObj.level}$`, "fp-warn", true, { kind: "player" });
    log(`${p.name} made a Deal with the Devil (-6 hp, +${2 * cardObj.level} nrg, drew ${2 * cardObj.level}, +${25 * cardObj.level}$)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "smite") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      if (target.block > 0) playSfx("shatter");
      target.block = 0;
      target.evade = 0;
      dealt = damageEnemy(target, computePlayerAttack(p, 16 * cardObj.level), true, p, "nuke", "smite");
      if (target.hp > 0) {
        target.statuses.stunned += cardObj.level;
        target.timesStunned = (target.timesStunned || 0) + 1;
        rollEnemyMoves(target);
        triggerScammerPassive(p);
      }
    }
    playSfx("stun");
    spawnExplosionFx(enemyAnchor, "SMITE!");
    triggerScreenFx("fx-blue-bang", "screen-shake-hard");
    spawnFloatText(`SMITE -${dealt}!`, "fp-warn", true, enemyAnchor);
    log(`${p.name} called Divine Smite (stripped block/evade, -${dealt} dmg & stunned!)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "rapture") {
    const dmg = computePlayerAttack(p, 24 * cardObj.level);
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        const d = damageEnemy(e, dmg, false, p, "nuke", "rapture");
        spawnFloatText(`-${d}`, "fp-dmg", true, { kind: "enemy", idx });
        spawnExplosionFx({ kind: "enemy", idx }, "RAPTURE!");
      }
    });
    const healAmt = 10 * cardObj.level;
    livingPlayers().forEach((pl) => healPlayer(pl, healAmt, p, def.name));
    triggerGremlinPassive(p);
    playSfx("bang");
    triggerScreenFx("fx-blue-bang", "screen-shake-hard");
    showBanner("THE RAPTURE!!", "banner-blue");
    log(`${p.name} unleashed The Rapture (${dmg} dmg to ALL & healed team +${healAmt} hp!)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "parking_ticket") {
    playSfx("card");
    triggerGremlinPassive(p);
    spawnFloatText("PAID FINE!", "fp-info", true, { kind: "player" });
    log(`${p.name} paid off the parking ticket (vanished)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "spam_call") {
    playSfx("card");
    triggerGremlinPassive(p);
    spawnFloatText("HUNG UP!", "fp-info", true, { kind: "player" });
    log(`${p.name} hung up on the spam call (vanished)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "tinfoil_hat") {
    p.fightPowers.tinfoilHat += 3 * cardObj.level;
    p.statuses.embarrassed = 0;
    triggerGremlinPassive(p);
    playSfx("block");
    triggerScreenFx("fx-block");
    spawnFloatText("TINFOIL ON!", "fp-blk", true, { kind: "player" });
    log(`${p.name} put on a Tin Foil Hat (+${3 * cardObj.level} blk/turn & control immunity!)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "pyramid_scheme") {
    p.fightPowers.pyramidScheme += cardObj.level;
    triggerGremlinPassive(p);
    playSfx("cash");
    triggerScreenFx("fx-heal");
    spawnFloatText("PYRAMID SCHEME!", "fp-warn", true, { kind: "player" });
    log(`${p.name} launched a Pyramid Scheme (+${cardObj.level} atk & +${3 * cardObj.level}$ per attack!)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "bribe") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    const paid = p.bux >= 15;
    if (paid) p.bux -= 15;
    if (target) {
      dealt = damageEnemy(target, computePlayerAttack(p, (paid ? 14 : 4) * cardObj.level), false, p, "normal", "bribe");
      if (paid && target.hp > 0) {
        target.statuses.stunned += cardObj.level;
        target.timesStunned = (target.timesStunned || 0) + 1;
        rollEnemyMoves(target);
        triggerScammerPassive(p);
      }
    }
    playSfx(paid ? "cash" : "hit");
    triggerScreenFx(paid ? "fx-stun" : "", "screen-shake");
    spawnFloatText(paid ? `BRIBED -${dealt}!` : `BROKE -${dealt}`, paid ? "fp-warn" : "fp-dmg", true, enemyAnchor);
    log(`${p.name} used bribe (${paid ? `-15$, -${dealt} dmg & stunned` : `broke! -${dealt} dmg`})`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "clown_makeup") {
    p.discardPile.push(cardObj);
    const blk = computePlayerBlockGain(p, 8 * cardObj.level);
    p.block += blk;
    recordSupportEvent(p.name, p.name, "self", "BLK", def.name, blk);
    p.statuses.annoyed += 2 * cardObj.level;
    if (p.statuses.annoyedAtk === 0) p.statuses.annoyedAtk = 1;
    if (!isImmuneToControl(p)) p.statuses.embarrassed = 1;
    drawCards(p, 2);
    playSfx("honk");
    triggerScreenFx("fx-block");
    spawnFloatText(`HONK! +${blk} BLK`, "fp-warn", true, { kind: "player" });
    log(`${p.name} put on clown makeup (embarrassed, drew 2, +${blk} blk, +annoyed)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "shopping_cart") {
    p.discardPile.push(cardObj);
    const dmg = computePlayerAttack(p, 12 * cardObj.level);
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        e.block = Math.max(0, e.block - 6 * cardObj.level);
        const d = damageEnemy(e, dmg, false, p, "nuke", "shopping_cart");
        spawnFloatText(`-${d}`, "fp-dmg", true, { kind: "enemy", idx });
      }
    });
    playSfx("vine_boom");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("RUNAWAY TROLLEY!!", "banner-bang");
    log(`${p.name} launched a runaway trolley (${dmg} dmg & stripped block from ALL!)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "gun_ammo") {
    removeFromMasterDeck(p, "gun_ammo", 1, false);
    if (!p.hasGun) {
      playSfx("click");
      log("u threw ur gun away so u dropped the bullet");
    } else if (p.gunBullets >= 6) {
      playSfx("click");
      log("gun is already full lol");
    } else {
      p.gunBullets = Math.min(6, p.gunBullets + cardObj.level);
      playSfx("reload");
      spawnFloatText("+1 BULLET", "fp-warn", true, { kind: "player" });
      log(`${p.name} loaded a bullet into the gun`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "gun_ammo_blue") {
    removeFromMasterDeck(p, "gun_ammo_blue", 1, false);
    if (!p.hasGun) {
      playSfx("click");
      log("u threw ur gun away so u dropped the blue bullet");
    } else {
      p.gunBullets = Math.min(6, p.gunBullets + 1);
      p.gunBluePos = p.gunBullets;
      playSfx("reload");
      spawnFloatText("+BLUE BULLET!", "fp-blk", true, { kind: "player" });
      log(`${p.name} loaded a BLUE BULLET into chamber ${p.gunBluePos}!`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "punch") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      if (target.block > 0) target.block = Math.max(0, target.block - 3 * cardObj.level);
      dealt = damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p, "normal", "punch");
    }
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(`-${dealt}`, "fp-dmg", true, enemyAnchor);
    log(`${p.name} punched enemy (-${dealt} dmg)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "baton") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      const stunBonus = target.statuses.stunned > 0 ? 3 * cardObj.level : 0;
      dealt = damageEnemy(target, computePlayerAttack(p, 6 * cardObj.level + stunBonus), false, p, "normal", "baton");
    }
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(`-${dealt}`, "fp-dmg", true, enemyAnchor);
    log(`${p.name} used baton (-${dealt} dmg)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "stone") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    let killed = false;
    if (target) {
      const wasAlive = target.hp > 0;
      dealt = damageEnemy(target, computePlayerAttack(p, 7 * cardObj.level), false, p, "normal", "stone");
      killed = wasAlive && target.hp <= 0;
      if (killed) p.bux += 6 * cardObj.level;
    }
    playSfx(killed ? "coin" : "hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(killed ? `-${dealt} (+${6 * cardObj.level}$)` : `-${dealt}`, killed ? "fp-warn" : "fp-dmg", true, enemyAnchor);
    log(`${p.name} threw stone (-${dealt} dmg${killed ? `, +${6 * cardObj.level} le coin!` : ""})`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "brick") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    let stunned = false;
    if (target) {
      dealt = damageEnemy(target, computePlayerAttack(p, 8 * cardObj.level), false, p, "normal", "brick");
      if (target.hp > 0 && Math.random() < 0.25) {
        target.statuses.stunned += cardObj.level;
        target.timesStunned = (target.timesStunned || 0) + 1;
        rollEnemyMoves(target);
        triggerScammerPassive(p);
        stunned = true;
      }
    }
    playSfx(stunned ? "stun" : "hit");
    triggerScreenFx(stunned ? "fx-stun" : "", "screen-shake");
    spawnFloatText(stunned ? `-${dealt} STUN!` : `-${dealt}`, stunned ? "fp-warn" : "fp-dmg", true, enemyAnchor);
    log(`${p.name} threw a brick (-${dealt} dmg${stunned ? ", STUNNED!" : ""})`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "crowbar") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      if (target.block > 0) playSfx("shatter");
      target.block = 0;
      dealt = damageEnemy(target, computePlayerAttack(p, 5 * cardObj.level), false, p, "normal", "crowbar");
    }
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(`SHATTER -${dealt}`, "fp-warn", true, enemyAnchor);
    log(`${p.name} crowbarred enemy block & dealt ${dealt} dmg`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "matchstick") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    let ignited = false;
    if (target) {
      ignited = target.statuses.oiled > 0;
      const base = (5 + (ignited ? 12 : 0)) * cardObj.level;
      dealt = damageEnemy(target, computePlayerAttack(p, base), false, p, ignited ? "nuke" : "normal", "matchstick");
      if (ignited) {
        triggerDevilsPitchfork();
        target.statuses.oiled = 0;
      }
    }
    playSfx(ignited ? "bang" : "hit");
    if (ignited) spawnExplosionFx(enemyAnchor, "IGNITE!");
    triggerScreenFx(ignited ? "fx-bang" : "", ignited ? "screen-shake-hard" : "screen-shake");
    spawnFloatText(ignited ? `IGNITE -${dealt}!` : `-${dealt}`, ignited ? "fp-warn" : "fp-dmg", true, enemyAnchor);
    log(`${p.name} used matchstick (-${dealt} dmg${ignited ? ", IGNITED OIL!" : ""})`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "slipper") {
    let dealt = 0;
    if (target) dealt = damageEnemy(target, computePlayerAttack(p, 7 * cardObj.level), false, p, "normal", "slipper");
    const bounced = Math.random() < 0.5 && p.hand.length < getMaxHandSize(p);
    if (bounced) p.hand.push(cardObj);
    else p.discardPile.push(cardObj);
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(bounced ? `-${dealt} BOUNCE!` : `-${dealt}`, bounced ? "fp-warn" : "fp-dmg", true, enemyAnchor);
    log(`${p.name} threw slipper (-${dealt} dmg${bounced ? ", bounced back!" : ""})`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "pocket_lint") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) dealt = damageEnemy(target, computePlayerAttack(p, 1 * cardObj.level), false, p, "normal", "pocket_lint");
    const blk = computePlayerBlockGain(p, 2 * cardObj.level);
    p.block += blk;
    recordSupportEvent(p.name, p.name, "self", "BLK", def.name, blk);
    drawCards(p, 1);
    playSfx("card");
    spawnFloatText(`-${dealt} / +${blk} BLK`, "fp-info", true, enemyAnchor);
    log(`${p.name} used pocket lint (-${dealt} dmg, +${blk} blk, drew 1)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "card_trick") {
    p.discardPile.push(cardObj);
    drawCards(p, 2);
    const zeroCount = p.hand.filter((c) => getEffectiveCardCost(p, c) === 0).length;
    let total = 0;
    if (target && zeroCount > 0) {
      for (let i = 0; i < zeroCount; i++) {
        if (target.hp <= 0) break;
        total += damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p, "normal", "card_trick");
      }
    }
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(total > 0 ? `-${total} (${zeroCount}x)` : "DREW 2", total > 0 ? "fp-dmg" : "fp-info", true, enemyAnchor);
    log(`${p.name} used card trick (drew 2, ${zeroCount} zero-cost -> ${total} dmg)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "tax_evasion") {
    const blk = computePlayerBlockGain(p, 4 * cardObj.level);
    p.block += blk;
    recordSupportEvent(p.name, p.name, "self", "BLK", def.name, blk);
    const coin = 15 * cardObj.level;
    p.bux += coin;
    triggerGremlinPassive(p);
    playSfx("cash");
    triggerScreenFx("fx-block");
    spawnFloatText(`+${coin}$ / +${blk} BLK`, "fp-warn", true, { kind: "player" });
    log(`${p.name} committed tax evasion (+${coin} le coin, +${blk} blk)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "uno_reverse") {
    p.discardPile.push(cardObj);
    let inc = 6;
    if (target && target.nextMoves && target.nextMoves[0]) {
      const m = target.nextMoves[0];
      if (!m.isTaxBill) {
        inc = (m.dmg + target.statuses.annoyedAtk) * (target.doubleNextAttack ? 2 : 1);
      } else {
        inc = (m.base + (target.level - 1) + Math.floor(countNonGunCards(p) / 3) + target.statuses.annoyedAtk) * (target.doubleNextAttack ? 2 : 1);
      }
    }
    const blk = computePlayerBlockGain(p, inc * cardObj.level);
    p.block += blk;
    recordSupportEvent(p.name, p.name, "self", "BLK", def.name, blk);
    drawCards(p, 1);
    playSfx("block");
    triggerScreenFx("fx-block");
    spawnFloatText(`REVERSE +${blk} BLK`, "fp-blk", true, { kind: "player" });
    log(`${p.name} played reverse card (+${blk} blk, drew 1)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "flashbang") {
    state.enemies.forEach((e, idx) => {
      if (e.hp <= 0) return;
      e.statuses.stunned += cardObj.level;
      e.timesStunned = (e.timesStunned || 0) + 1;
      rollEnemyMoves(e);
      spawnFloatText("STUNNED!", "fp-warn", true, { kind: "enemy", idx });
    });
    triggerScammerPassive(p);
    triggerGremlinPassive(p);
    if (!isImmuneToControl(p)) {
      p.statuses.embarrassed = 1;
      p.block = Math.max(0, p.block - 1);
    }
    playSfx("stun");
    triggerScreenFx("fx-bang", "screen-shake");
    showBanner("FLASHBANG!!", "banner-bang");
    log(`${p.name} threw a flashbang (ALL enemies stunned!)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "biohazard") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      target.statuses.poisoned = target.statuses.poisoned * 2;
      dealt = damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p, "normal", "biohazard");
    }
    playSfx("poison");
    triggerScreenFx("fx-poison", "screen-shake");
    spawnFloatText(`2X PSN / -${dealt}`, "fp-heal", true, enemyAnchor);
    log(`${p.name} used biohazard (doubled poison, -${dealt} dmg)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "curse_of_ra") {
    p.discardPile.push(cardObj);
    const stacks = 3 * cardObj.level + (hasRelic(p, "toxic_barrel") ? 1 : 0);
    if (hasRelic(p, "toxic_barrel")) recordRelicTrigger("toxic_barrel", p, 0.4);
    if (target) {
      target.statuses.oiled += 3 * cardObj.level;
      target.statuses.poisoned += stacks;
      triggerScammerPassive(p);
      triggerDevilsPitchfork();
    }
    playSfx("vine_boom");
    triggerScreenFx("fx-poison");
    spawnFloatText("CURSED!", "fp-warn", true, enemyAnchor);
    log(`${p.name} cast curse of ra (+${3 * cardObj.level} oil, +${stacks} psn)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "taser") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      dealt = damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p, "normal", "taser");
      target.statuses.stunned += cardObj.level;
      target.timesStunned = (target.timesStunned || 0) + 1;
      rollEnemyMoves(target);
      triggerScammerPassive(p);
    }
    playSfx("stun");
    triggerScreenFx("fx-stun", "screen-shake");
    spawnFloatText(`-${dealt} STUN!`, "fp-warn", true, enemyAnchor);
    log(`${p.name} tased enemy (-${dealt} dmg, stunned)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "poison") {
    p.discardPile.push(cardObj);
    const stacks = 3 * cardObj.level + (hasRelic(p, "toxic_barrel") ? 1 : 0);
    if (hasRelic(p, "toxic_barrel")) recordRelicTrigger("toxic_barrel", p, 0.4);
    if (target) {
      target.statuses.poisoned += stacks;
      triggerScammerPassive(p);
    }
    playSfx("poison");
    triggerScreenFx("fx-poison");
    spawnFloatText(`+${stacks} PSN`, "fp-heal", true, enemyAnchor);
    log(`${p.name} poisoned enemy (${stacks} turns)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "rocket_launcher") {
    p.discardPile.push(cardObj);
    const dmg = computePlayerAttack(p, 18 * cardObj.level);
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        const d = damageEnemy(e, dmg, false, p, "nuke", "rocket_launcher");
        spawnFloatText(`-${d}`, "fp-dmg", true, { kind: "enemy", idx });
        spawnExplosionFx({ kind: "enemy", idx }, "KABOOM!");
      }
    });
    playSfx("bang");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("KABOOM!!", "banner-bang");
    log(`${p.name} fired rocket launcher (${dmg} dmg to ALL enemies!)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "fake_employee_id") {
    p.discardPile.push(cardObj);
    const blk = computePlayerBlockGain(p, 5 * cardObj.level);
    p.block += blk;
    recordSupportEvent(p.name, p.name, "self", "BLK", def.name, blk);
    const gainBux = 8 * cardObj.level;
    p.bux += gainBux;
    playSfx("coin");
    triggerScreenFx("fx-block");
    spawnFloatText(`+${blk} BLK / +${gainBux}$`, "fp-warn", true, { kind: "player" });
    log(`${p.name} flashed fake employee id (+${blk} blk, +${gainBux} le coin)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "fake_bill") {
    p.discardPile.push(cardObj);
    if (target) {
      const tmpl = ENEMY_TYPES[target.typeId];
      const levelScale = Math.max(0.25, 1 - (target.level - 1) * 0.2);
      const leaveChance = Math.min(0.8, tmpl.leaveChance * levelScale + (cardObj.level - 1) * 0.08);
      if (target.rank !== "boss" && Math.random() < leaveChance) {
        target.hp = 0;
        target.deathStamp = "SCAMMED!";
        recordEnemyDeparture(target, "fled");
        recordEnemyAction(target, "left after taking fake $100");
        setEnemyRawDialog(target, "ooh $100!! bye lol", false, true);
        reactEnemiesToAllyDeath(target, "normal");
        playSfx("win");
        triggerScreenFx("fx-heal");
        showBanner("LEFT THE FIGHT!!", "banner-bang");
        log("enemy took the fake $100 and literally left");
      } else {
        target.statuses.stunned += cardObj.level;
        target.timesStunned = (target.timesStunned || 0) + 1;
        target.fakeBillTimers.push(3);
        setEnemyRawDialog(target, "yo free $100??", false, true);
        rollEnemyMoves(target);
        triggerScammerPassive(p);
        playSfx("card");
        spawnFloatText("SKIPPED!", "fp-warn", true, enemyAnchor);
        log("enemy skipped turn counting the fake $100...");
      }
    }
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "wallet") {
    p.discardPile.push(cardObj);
    playSfx("card");
    const drawn = drawCards(p, cardObj.level);
    const gotCommon = drawn.some((c) => CARD_LIBRARY[c.id].rarity === "common");
    if (gotCommon) {
      p.statuses.annoyed += 2;
      if (p.statuses.annoyedAtk === 0) p.statuses.annoyedAtk = 1;
      spawnFloatText("ANNOYED!", "fp-warn", true, { kind: "player" });
      log(`${p.name} drew common -> annoyed for 2 turns`);
    } else {
      log(`${p.name} used stolen wallet (drew ${drawn.length})`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "hot_potato") {
    playSfx("yeet");
    if (target) {
      target.cards.push(cardObj);
      setEnemyRawDialog(target, "HOT HOT HOT", false, true);
      spawnFloatText("HOT POTATO!", "fp-warn", true, enemyAnchor);
      log(`${p.name} passed the hot potato to enemy!`);
    } else {
      p.hand.push(cardObj);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "snatch") {
    p.discardPile.push(cardObj);
    const baseChance = Math.max(1, 55 - p.snatchUsesThisFight * 5);
    const finalChance = Math.min(100, baseChance + (cardObj.level - 1) * 15);
    p.snatchUsesThisFight += 1;
    if (state.waveMemory) state.waveMemory.snatchAttempts += 1;
    if (target && Math.random() * 100 < finalChance) {
      if (state.waveMemory) state.waveMemory.snatchSuccesses += 1;
      if (target.typeId === "boss_merchant") {
        const ammoIdx = target.cards.findIndex((c) => c.id === "gun_ammo" || c.id === "gun_ammo_blue");
        const stolen =
          ammoIdx !== -1
            ? target.cards.splice(ammoIdx, 1)[0]
            : makeCard(Math.random() < 0.12 ? "gun_ammo_blue" : "gun_ammo", 1);
        target.cards.push(makeCard(Math.random() < 0.12 ? "gun_ammo_blue" : "gun_ammo", 1));
        if (p.hand.length < getMaxHandSize(p)) p.hand.push(stolen);
        else p.discardPile.push(stolen);
        const mLines = (ENEMY_REACTIONS.merchantSpecial && ENEMY_REACTIONS.merchantSpecial.snatchedAmmo) || ENEMY_REACTIONS.cardPlayed.snatch;
        setEnemyDialog(target, mLines, false, getDialogueCtx(p, target), true);
        playSfx("snatch");
        showBanner("SNATCHED AMMO!", "banner-bang");
        log(`${p.name} snatched ${CARD_LIBRARY[stolen.id].name} from Merchant's infinite ammo apron!`);
      } else if (target.cards.length > 0) {
        const stealIdx = Math.floor(Math.random() * target.cards.length);
        const stolen = target.cards.splice(stealIdx, 1)[0];
        if (p.hand.length < getMaxHandSize(p)) p.hand.push(stolen);
        else p.discardPile.push(stolen);
        setEnemyDialog(target, ENEMY_REACTIONS.cardPlayed.snatch, false, getDialogueCtx(p, target), true);
        playSfx("snatch");
        showBanner("SNATCHED!", "banner-bang");
        log(`${p.name} snatched ${CARD_LIBRARY[stolen.id].name} from enemy!`);
      } else if (p.hand.length < getMaxHandSize(p)) {
        const pocketLoot = randomFrom(["slap", "stone", "onion", "pocket_lint", "bandaids", "wallet"]);
        p.hand.push(makeCard(pocketLoot, 1));
        setEnemyDialog(target, ENEMY_REACTIONS.cardPlayed.snatch, false, getDialogueCtx(p, target), true);
        playSfx("snatch");
        showBanner("SNATCHED!", "banner-bang");
        log(`${p.name} pickpocketed ${CARD_LIBRARY[pocketLoot].name} from enemy's pocket!`);
      } else {
        p.bux += 12;
        setEnemyDialog(target, ENEMY_REACTIONS.cardPlayed.snatch, false, getDialogueCtx(p, target), true);
        playSfx("cash");
        log(`${p.name} pickpocketed +12 le coin from enemy!`);
      }
    } else {
      playSfx("click");
      spawnFloatText("SNATCH MISSED", "fp-info", true, enemyAnchor);
      if (target && target.hp > 0) {
        setEnemyDialog(target, EXTRA_DIALOGUE.snatchFail, false, getDialogueCtx(p, target), true);
      }
      log(`${p.name}'s snatch failed (${finalChance}% chance)`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "onion") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) dealt = damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p, "normal", "onion");
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(`-${dealt} ONIONS`, "fp-dmg", true, enemyAnchor);
    if (Math.random() < 0.35 && p.hand.length < getMaxHandSize(p)) {
      p.hand.push(makeCard("onion", 1));
      log(`${p.name}: onions (-${dealt} dmg + another onions)`);
    } else {
      log(`${p.name}: onions (-${dealt} dmg)`);
    }
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "oilrina") {
    p.discardPile.push(cardObj);
    if (target) {
      target.statuses.oiled += 2 * cardObj.level;
      triggerScammerPassive(p);
      triggerDevilsPitchfork();
    }
    drawCards(p, 1);
    playSfx("card");
    spawnFloatText("OILED!", "fp-warn", true, enemyAnchor);
    log(`${p.name} oiled the enemy (+2 dmg per hit) and drew 1`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "bald") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      dealt = damageEnemy(target, computePlayerAttack(p, 3 * cardObj.level), false, p, "normal", "bald");
      target.statuses.stunned += cardObj.level;
      target.timesStunned = (target.timesStunned || 0) + 1;
      rollEnemyMoves(target);
      triggerScammerPassive(p);
    }
    playSfx("stun");
    triggerScreenFx("fx-bang", "screen-shake");
    spawnFloatText("BLINDED!", "fp-warn", true, enemyAnchor);
    log(`${p.name} blinded enemy with bald glare (-${dealt} dmg, stunned)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "impersonate") {
    p.discardPile.push(cardObj);
    playSfx("snatch");
    const copyable = p.hand.filter((c) => c.id !== "gun");
    if (copyable.length > 0) {
      const copiedNames = [];
      for (let i = 0; i < cardObj.level && p.hand.length < getMaxHandSize(p); i++) {
        const pick = randomFrom(copyable);
        p.hand.push(makeCard(pick.id, pick.level));
        copiedNames.push(CARD_LIBRARY[pick.id].name);
      }
      spawnFloatText("COPIED!", "fp-info", true, { kind: "player" });
      log(`${p.name} copied ${copiedNames.join(", ")}`);
    } else {
      drawCards(p, 1);
      log(`${p.name} used mirror mask (drew 1)`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "owner_10s") {
    const blk = computePlayerBlockGain(p, 7 * cardObj.level);
    p.block += blk;
    recordSupportEvent(p.name, p.name, "self", "BLK", def.name, blk);
    const dmg = computePlayerAttack(p, 10 * cardObj.level);
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        const d = damageEnemy(e, dmg, false, p, "nuke", "owner_10s");
        spawnFloatText(`-${d}`, "fp-dmg", true, { kind: "enemy", idx });
      }
    });
    triggerGremlinPassive(p);
    playSfx("vine_boom");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("NAPOLEON CHARGE!", "banner-bang");
    log(`${p.name} unleashed Napoleon (${dmg} dmg to all, +${blk} blk)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "polycule") {
    p.discardPile.push(cardObj);
    let total = 0;
    if (target) {
      for (let i = 0; i < 5; i++) {
        if (target.hp <= 0) break;
        total += damageEnemy(target, computePlayerAttack(p, 3 * cardObj.level), false, p, "normal", "polycule");
      }
    }
    playSfx("hit");
    triggerScreenFx("", "screen-shake-hard");
    spawnFloatText(`-${total} (5 HITS!)`, "fp-dmg", true, enemyAnchor);
    log(`${p.name}'s squad jumped enemy for ${total} total dmg!`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "vc_killer") {
    p.discardPile.push(cardObj);
    const dmg = computePlayerAttack(p, 5 * cardObj.level);
    let dipped = 0;
    state.enemies.forEach((e, idx) => {
      if (e.hp <= 0) return;
      const d = damageEnemy(e, dmg, false, p, "normal", "vc_killer");
      spawnFloatText(`-${d}`, "fp-dmg", true, { kind: "enemy", idx });
      if (e.hp > 0 && e.rank !== "boss") {
        const dipChance = e.hp <= e.maxHp * 0.5 ? 0.30 : 0.12;
        if (Math.random() < dipChance) {
          e.hp = 0;
          e.deathStamp = "DIPPED!";
          recordEnemyDeparture(e, "fled");
          recordEnemyAction(e, "dipped from vibe killer");
          setEnemyRawDialog(e, "*dipped*", false, true);
          reactEnemiesToAllyDeath(e, "normal");
          dipped += 1;
        }
      }
    });
    playSfx("hit");
    triggerScreenFx("fx-click", "screen-shake");
    if (dipped > 0) {
      showBanner("KILLED THE VIBE!", "banner-bang");
      log(`${p.name} killed the vibe: ${dmg} dmg to all & ${dipped} dipped!`);
    } else {
      log(`${p.name} used vibe killer: ${dmg} dmg to all enemies`);
    }
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  const effects = [];
  if (def.damage && target) {
    const dealt = damageEnemy(target, computePlayerAttack(p, def.damage * cardObj.level), false, p, "normal", cardObj.id);
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(`-${dealt}`, "fp-dmg", true, enemyAnchor);
    effects.push(`${dealt} dmg`);
  }
  if (def.block) {
    const blk = computePlayerBlockGain(p, def.block * cardObj.level);
    p.block += blk;
    recordSupportEvent(p.name, p.name, "self", "BLK", def.name, blk);
    playSfx("block");
    triggerScreenFx("fx-block");
    spawnFloatText(`+${blk} BLK`, "fp-blk", true, { kind: "player" });
    effects.push(`+${blk} block`);
  }
  if (effects.length > 0) log(`${p.name} used ${def.name}: ${effects.join(", ")}`);

  p.discardPile.push(cardObj);
  checkBattleEnd();
  syncOnline();
  render();
}

function applyGunAmmoPick(playerIdx, gunIdx) {
  const pg = state.pendingGunPick;
  if (!pg || pg.playerIdx !== playerIdx) return;
  const p = state.players[playerIdx];
  const cardObj = p && p.hand ? p.hand[pg.handIndex] : null;
  state.pendingGunPick = null;
  closeModal();
  if (!p || !cardObj || cardObj.id !== pg.cardId) {
    syncOnline();
    render();
    return;
  }
  const guns = ensurePlayerGuns(p);
  const g = guns[gunIdx];
  if (!g) {
    syncOnline();
    render();
    return;
  }
  const cost = getEffectiveCardCost(p, cardObj);
  if (p.energy < cost) {
    playSfx("click");
    log("not enough energy");
    syncOnline();
    render();
    return;
  }
  const isBlue = pg.cardId === "gun_ammo_blue";
  const lvl = pg.level || 1;
  p.energy -= cost;
  p.hand.splice(pg.handIndex, 1);
  removeFromMasterDeck(p, cardObj.id, 1, false);
  if (g.hasMag) {
    if (isBlue) g.magBlue = Math.min(g.maxBlue, g.magBlue + 1);
    else g.magNormal = Math.min(g.maxBullets, g.magNormal + lvl);
  } else if (isBlue) {
    g.bullets = Math.min(6, g.bullets + 1);
    if (!g.bluePositions.includes(g.bullets)) {
      g.bluePositions.push(g.bullets);
      g.bluePositions.sort((a, b) => a - b);
    }
  } else {
    g.bullets = Math.min(6, g.bullets + lvl);
  }
  syncLegacyGunFields(p);
  playSfx("reload");
  spawnFloatText(isBlue ? "+BLUE BULLET!" : `+${lvl} BULLET`, isBlue ? "fp-blk" : "fp-warn", true, { kind: "player" });
  log(`${p.name} loaded ${isBlue ? "a BLUE BULLET" : `+${lvl} bullet`} into Gun #${gunIdx + 1}!`);
  syncOnline();
  render();
}

function cancelGunAmmoPick(playerIdx) {
  if (!state.pendingGunPick || state.pendingGunPick.playerIdx !== playerIdx) return;
  state.pendingGunPick = null;
  closeModal();
  syncOnline();
  render();
}

function fireGun(p, target, freeSpeedload = false, enemyAnchor = null, gunObj = null) {
  const g = gunObj || getGunForCard(p, null);
  if (!g) return;
  if (state.waveMemory) state.waveMemory.gunShotsFired += 1;
  const shotDmgAmt = getGunBulletDamage(p, g);
  if (hasRelic(p, "molten_trigger")) {
    state.enemies.forEach((en) => { if (en.hp > 0) en.statuses.oiled += 3; });
  }
  const totalLoaded = g.hasMag ? (g.magNormal || 0) + (g.magBlue || 0) : (g.bullets || 0);
  if (totalLoaded <= 0) {
    if (state.waveMemory) state.waveMemory.emptyClicks += 1;
    if (!freeSpeedload) p.energy = p.energy <= 1 ? 0 : 1;
    if (!isImmuneToControl(p)) {
      p.statuses.embarrassed = 1;
      p.block = Math.max(0, p.block - 1);
    }
    if (hasRelic(p, "hollow_points")) {
      p.block += 4;
      recordSupportEvent(p.name, p.name, "self", "BLK", "Backup Grip", 4);
      recordRelicTrigger("hollow_points", p, 0.55);
    }
    playSfx("trombone");
    triggerScreenFx("fx-click", "screen-shake");
    showBanner("*click*", "banner-click");
    target._lastDialog = { kind: "emptyGunTaunt", ts: Date.now() };
    const ecPool = isLiteralGodPlayer(p) && target.typeId !== "boss_merchant" && target.typeId !== "boss_gunsmith" && target.typeId !== "boss_god" && ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.gunClick ? ENEMY_REACTIONS.literalGodMoments.gunClick : ENEMY_COMMON_LINES.click;
    setEnemyDialog(target, ecPool, false, getDialogueCtx(p, target), true);
    log(`${isLiteralGodPlayer(p) ? "god." : p.name} fired an empty gun... embarrassed`);
    return;
  }

  const rigged = hasRelic(p, "nuclear_dice") || hasRelic(p, "dual_wield_god");
  if (rigged) recordRelicTrigger("nuclear_dice", p, 0.7);
  const keepChance =
    0.50 * countRelic(p, "infinite_apron") +
    0.25 * countRelic(p, "gold_trigger") +
    (p.classId === "gunslinger" ? 0.30 : 0);
  const keepBullet = rigged || Math.random() < Math.min(0.95, keepChance);

  let isBlueHit = false;
  let isNormalHit = false;
  let hitChamber = 0;

  if (g.hasMag) {
    const denom = Math.max(totalLoaded, g.maxBullets || 6);
    const hitRoll = rigged ? 1 : randomInt(1, denom);
    if (hitRoll <= totalLoaded) {
      const pickBlue = rigged ? g.magBlue > 0 : Math.random() < g.magBlue / totalLoaded;
      if (pickBlue && g.magBlue > 0) {
        isBlueHit = true;
        if (!keepBullet) g.magBlue -= 1;
      } else {
        isNormalHit = true;
        if (!keepBullet) g.magNormal = Math.max(0, g.magNormal - 1);
      }
    }
  } else {
    hitChamber = rigged ? (g.bluePositions.length > 0 ? g.bluePositions[0] : 1) : randomInt(1, 6);
    if (g.bluePositions.includes(hitChamber)) {
      isBlueHit = true;
      if (!keepBullet) {
        g.bullets = Math.max(0, g.bullets - 1);
        g.bluePositions = g.bluePositions.filter((bp) => bp !== hitChamber).map((bp) => (bp > hitChamber ? bp - 1 : bp));
      }
    } else if (hitChamber <= g.bullets) {
      isNormalHit = true;
      if (!keepBullet) {
        g.bullets = Math.max(0, g.bullets - 1);
        g.bluePositions = g.bluePositions.map((bp) => (bp > hitChamber ? bp - 1 : bp));
      }
    }
  }

  if (isBlueHit) {
    if (p.classId === "gunslinger") {
      p.block += 5;
      recordSupportEvent(p.name, p.name, "self", "BLK", "Quickdraw", 5);
    }
    p.energy = freeSpeedload ? p.energy : 0;
    playSfx("bang");
    triggerScreenFx("fx-blue-bang", "screen-shake-hard");
    showBanner("BLUE SHOT!!", "banner-blue");
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        damageEnemy(e, shotDmgAmt, true, p, "nuke", "gun");
        spawnExplosionFx({ kind: "enemy", idx }, "BLUE!");
        spawnFloatText(e.hp > 0 ? `-${fmtBigNum(shotDmgAmt)}!!` : "OBLITERATED!", "fp-blk", true, { kind: "enemy", idx });
        if (e.hp > 0 && e.typeId === "boss_merchant" && ENEMY_REACTIONS.merchantSpecial) {
          setEnemyDialog(e, ENEMY_REACTIONS.merchantSpecial.surviveGun, false, getDialogueCtx(p, e, { dmgStr: fmtBigNum(shotDmgAmt) }), true);
        } else if (e.hp > 0 && e.typeId === "boss_gunsmith" && ENEMY_REACTIONS.gunsmithSpecial) {
          setEnemyDialog(e, g.hasMag || g.grip ? ENEMY_REACTIONS.gunsmithSpecial.usingMyGun : ENEMY_REACTIONS.gunsmithSpecial.surviveGun, false, getDialogueCtx(p, e, { dmgStr: fmtBigNum(shotDmgAmt) }), true);
        } else if (e.hp > 0 && isLiteralGodPlayer(p) && e.typeId !== "boss_god" && ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.gunShot) {
          setEnemyDialog(e, ENEMY_REACTIONS.literalGodMoments.gunShot, false, getDialogueCtx(p, e, { dmgStr: fmtBigNum(shotDmgAmt) }), true);
        }
      }
    });
    log(`${p.name}: BLUE BULLET!! blasted EVERY enemy for ${fmtBigNum(shotDmgAmt)} dmg!${keepBullet ? " (kept shell!)" : ""}`);
  } else if (isNormalHit) {
    if (p.classId === "gunslinger") {
      p.block += 5;
      recordSupportEvent(p.name, p.name, "self", "BLK", "Quickdraw", 5);
    }
    p.energy = freeSpeedload ? p.energy : 0;
    playSfx("bang");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("BANG!!", "banner-bang");
    damageEnemy(target, shotDmgAmt, true, p, "shot", "gun");
    spawnExplosionFx(enemyAnchor, "BANG!");
    spawnFloatText(target.hp > 0 ? `-${fmtBigNum(shotDmgAmt)}!!` : keepBullet ? "BANG! KEPT SHELL!" : "BANG!!", "fp-dmg", true, enemyAnchor);
    if (target.hp > 0 && target.typeId === "boss_merchant" && ENEMY_REACTIONS.merchantSpecial) {
      setEnemyDialog(target, ENEMY_REACTIONS.merchantSpecial.surviveGun, false, getDialogueCtx(p, target, { dmgStr: fmtBigNum(shotDmgAmt) }), true);
    } else if (target.hp > 0 && target.typeId === "boss_gunsmith" && ENEMY_REACTIONS.gunsmithSpecial) {
      setEnemyDialog(target, g.hasMag || g.grip ? ENEMY_REACTIONS.gunsmithSpecial.usingMyGun : ENEMY_REACTIONS.gunsmithSpecial.surviveGun, false, getDialogueCtx(p, target, { dmgStr: fmtBigNum(shotDmgAmt) }), true);
    } else if (target.hp > 0 && isLiteralGodPlayer(p) && target.typeId !== "boss_god" && ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.gunShot) {
      setEnemyDialog(target, ENEMY_REACTIONS.literalGodMoments.gunShot, false, getDialogueCtx(p, target, { dmgStr: fmtBigNum(shotDmgAmt) }), true);
    }
    log(`${p.name}: BANG!! ${fmtBigNum(shotDmgAmt)} dmg${keepBullet ? " (kept bullet!)" : ""}`);
  } else {
    if (!freeSpeedload) p.energy = p.energy <= 1 ? 0 : 1;
    if (hasRelic(p, "hollow_points")) {
      p.block += 4;
      recordSupportEvent(p.name, p.name, "self", "BLK", "Backup Grip", 4);
      recordRelicTrigger("hollow_points", p, 0.55);
    }
    playSfx("click");
    triggerScreenFx("fx-click");
    showBanner("*click*", "banner-click");
    target._lastDialog = { kind: "emptyGunTaunt", ts: Date.now() };
    const mcPool = isLiteralGodPlayer(p) && target.typeId !== "boss_merchant" && target.typeId !== "boss_gunsmith" && target.typeId !== "boss_god" && ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.gunClick ? ENEMY_REACTIONS.literalGodMoments.gunClick : ENEMY_COMMON_LINES.click;
    setEnemyDialog(target, mcPool, false, getDialogueCtx(p, target), true);
    log(`${p.name}: *click*... missed`);
  }
  syncLegacyGunFields(p);
}

function throwGun(handIndex, event) {
  event.stopPropagation();
  if (!isMyTurn()) return;
  emitHover(null);
  previewHoverTarget(null, null);
  if (net.mode === "client") {
    sendClientAction({ action: "throwGun", handIndex, targetEnemyIdx: state.targetEnemyIdx });
    return;
  }
  executeThrowGun(state.activePlayerIdx, handIndex, state.targetEnemyIdx);
}

function executeThrowGun(playerIdx, handIndex, targetIdx) {
  if (state.busy) return;
  const p = state.players[playerIdx];
  const target = getTargetEnemy(targetIdx);
  if (!target) return;
  const eIdx = state.enemies.indexOf(target);

  dialogueLockUntil = Date.now() + 2800;
  currentActionMeta = { kind: "player", cardId: "gun", actor: p.name };
  const thrownCard = p.hand.splice(handIndex, 1)[0];
  ensurePlayerGuns(p);
  const gIdx = p.guns.findIndex((g) => thrownCard && g.id === thrownCard.gunId);
  if (gIdx !== -1) {
    const removedGun = p.guns.splice(gIdx, 1)[0];
    p.hand = p.hand.filter((c) => !(c.id === "gun_mag" && c.gunId === removedGun.id));
  } else if (p.guns.length > 0) {
    const removedGun = p.guns.shift();
    p.hand = p.hand.filter((c) => !(c.id === "gun_mag" && c.gunId === removedGun.id));
  }
  syncLegacyGunFields(p);

  const tmpl = ENEMY_TYPES[target.typeId] || {};
  recordPlayerWaveAction(p, "card", { cardId: "gun", cardName: "threw the gun", targetName: tmpl.name || target.typeId });
  if (state.waveMemory) state.waveMemory.totalCardsPlayed += 1;

  const hadThrowTaunt = Boolean(
    target._lastDialog && target._lastDialog.kind === "throwGunTaunt" && Date.now() - target._lastDialog.ts < 12000
  );
  const dealt = damageEnemy(target, computePlayerAttack(p, 3), false, p, "normal", "gun");
  playSfx("yeet");
  triggerScreenFx("", "screen-shake");
  spawnFloatText(`-${dealt} YEET`, "fp-dmg", true, eIdx >= 0 ? { kind: "enemy", idx: eIdx } : null);
  showBanner(`YEET (${dealt} dmg)`, "banner-click");
  if (target.hp > 0) {
    if (p.guns.length > 0 && ENEMY_REACTIONS.newSystems && ENEMY_REACTIONS.newSystems.backupGun) {
      setEnemyDialog(target, ENEMY_REACTIONS.newSystems.backupGun, false, getDialogueCtx(p, target), true);
    } else if (hadThrowTaunt) {
      target._lastDialog = null;
      setEnemyDialog(target, EXTRA_DIALOGUE.followUp.afterThrowGunTaunt, false, getDialogueCtx(p, target), true);
    } else {
      setEnemyDialog(target, ENEMY_COMMON_LINES.thrown, false, null, true);
    }
  } else {
    setEnemyRawDialog(target, "bro killed me by throwing a gun", false, true);
  }
  log(`${p.name} threw the gun for ${dealt} dmg. never getting another one.`);
  currentActionMeta = null;
  checkBattleEnd();
  syncOnline();
  render();
}

function getTapeablePairsInHand(p, excludeUid) {
  const pool = p.hand.filter((c) => c.uid !== excludeUid && c.id !== "gun" && !CARD_LIBRARY[c.id].curse && c.level === 1);
  const counts = {};
  pool.forEach((c) => { counts[c.id] = (counts[c.id] || 0) + 1; });
  return Object.keys(counts).filter((id) => counts[id] >= 2);
}

function removeNonTapedPairFromHand(p, cardId) {
  const removed = [];
  for (let i = p.hand.length - 1; i >= 0 && removed.length < 2; i--) {
    if (p.hand[i].id === cardId && p.hand[i].level === 1) removed.push(p.hand.splice(i, 1)[0]);
  }
  return removed;
}

function removeFromMasterDeck(p, cardId, count, onlyNonTaped = false) {
  let removed = 0;
  for (let i = p.masterDeck.length - 1; i >= 0 && removed < count; i--) {
    const matchLevel = !onlyNonTaped || p.masterDeck[i].level === 1;
    if (p.masterDeck[i].id === cardId && matchLevel) {
      p.masterDeck.splice(i, 1);
      removed += 1;
    }
  }
}

function finishPlayerTurn(wasStunned = false) {
  const p = activePlayer();
  if (!wasStunned && p && p.hp > 0 && !p.disconnected) {
    if (p.fightPowers && p.fightPowers.tinfoilHat > 0) {
      p.block += p.fightPowers.tinfoilHat;
      recordSupportEvent(p.name, p.name, "self", "BLK", "Tin Foil Hat", p.fightPowers.tinfoilHat);
      spawnFloatText(`TINFOIL +${p.fightPowers.tinfoilHat} BLK`, "fp-blk", true, { kind: "player" });
    }

    const god = hasRelic(p, "god_mode");
    const potatoes = p.hand.filter((c) => c.id === "hot_potato");
    if (potatoes.length > 0 && !god) {
      let burn = 0;
      potatoes.forEach((c) => { burn += 2 * c.level; });
      p.hp = Math.max(0, p.hp - burn);
      triggerGremlinPassive(p);
      playSfx("playerHurt");
      triggerScreenFx("fx-hurt", "screen-shake");
      spawnFloatText(`${p.name} -${burn} POTATO`, "fp-dmg", true, { kind: "player" });
      log(`${p.name} got burned by hot potato for ${burn} dmg!`, { kind: "sys", cardId: "hot_potato", actor: p.name });
      if (p.hp <= 0) {
        checkPlayersDead();
        return;
      }
    }

    const tickets = p.hand.filter((c) => c.id === "parking_ticket");
    if (tickets.length > 0) {
      tickets.forEach(() => {
        if (p.bux >= 5) {
          p.bux -= 5;
          spawnFloatText("-5$ TICKET", "fp-warn", true, { kind: "player" });
        } else if (!god) {
          p.hp = Math.max(0, p.hp - 3);
          spawnFloatText("-3 HP TICKET", "fp-dmg", true, { kind: "player" });
        }
      });
      if (p.hp <= 0) {
        checkPlayersDead();
        return;
      }
    }

    const spams = p.hand.filter((c) => c.id === "spam_call");
    if (spams.length > 0 && !god) {
      p.hp = Math.max(0, p.hp - 2 * spams.length);
      if (!isImmuneToControl(p) && !hasRelic(p, "halo_ring")) p.statuses.embarrassed = 1;
      spawnFloatText(`-${2 * spams.length} SPAM`, "fp-dmg", true, { kind: "player" });
      if (p.hp <= 0) {
        checkPlayersDead();
        return;
      }
    }
  }

  if (p && p.hp > 0 && !p.disconnected) {
    const kept = [];
    for (const c of p.hand) {
      if (CARD_LIBRARY[c.id].retain) kept.push(c);
      else p.discardPile.push(c);
    }
    p.hand = kept;
    drawCards(p, Math.max(0, getDrawTarget(p) - p.hand.length));
  }

  checkBattleEnd();
  if (livingEnemies().length === 0) return;

  syncOnline();
  render();
  advanceTurn();
}

function advanceTurn() {
  let nextIdx = state.activePlayerIdx + 1;
  while (
    nextIdx < state.players.length &&
    (state.players[nextIdx].hp <= 0 ||
      state.players[nextIdx].disconnected ||
      (state.isMerchantFight && Array.isArray(state.merchantParticipants) && !state.merchantParticipants.includes(nextIdx)))
  ) {
    nextIdx += 1;
  }
  if (nextIdx < state.players.length) {
    state.activePlayerIdx = nextIdx;
    beginPlayerTurn();
  } else {
    state.busy = true;
    syncOnline();
    render();
    const g = runGen;
    const lockWait = Math.max(0, dialogueLockUntil - Date.now());
    const phaseDelay = Math.min(1150, 360 + Math.round(lockWait * 0.32));
    setTimeout(() => {
      if (g !== runGen) return;
      runEnemyPhase();
    }, phaseDelay);
  }
}

async function runEnemyPhase() {
  const g = runGen;
  const extraEvents = [];
  const playerTotals = {};
  state.players.forEach((p) => {
    playerTotals[p.name] = { dmg: 0, blocked: 0, stunned: false, touched: false };
  });
  state.enemies.forEach((e) => { e.attackingNow = false; });

  for (let eIdx = 0; eIdx < state.enemies.length; eIdx++) {
    if (g !== runGen) return;
    const enemy = state.enemies[eIdx];
    if (enemy.hp <= 0) continue;

    const tmpl = ENEMY_TYPES[enemy.typeId];
    const enVars = getEnemyVariants(enemy);
    const hasToxicVar = enVars.some((v) => ENEMY_VARIANTS[v] && ENEMY_VARIANTS[v].poisonOnHit);
    const enemyAnchor = { kind: "enemy", idx: eIdx };
    let usedTaserThisTurn = false;

    if (tmpl.startEvade) enemy.evade = tmpl.startEvade;

    if (enemy.fakeBillTimers.length > 0) {
      const remaining = [];
      for (const t of enemy.fakeBillTimers) {
        if (t - 1 <= 0) {
          enemy.doubleNextAttack = true;
          recordEnemyAction(enemy, "noticed fake $100 (2x next atk)");
          setEnemyRawDialog(enemy, "WAIT THIS $100 IS FAKE?!", false, true);
          extraEvents.push("enemy realized $100 is fake (2x next!)");
        } else {
          remaining.push(t - 1);
        }
      }
      enemy.fakeBillTimers = remaining;
    }

    if (battlePlayers().some((pl) => hasRelic(pl, "time_freeze")) && enemy.statuses.stunned <= 0) {
      enemy.statuses.stunned = 1;
      spawnFloatText("ZA WARUDO!", "fp-warn", true, enemyAnchor);
    }

    if (enemy.summonCooldown > 0) enemy.summonCooldown -= 1;

    if (enemy.beefTargetUid && enemy.statuses.stunned <= 0 && Math.random() < 0.25) {
      const rival = state.enemies.find((e) => e.uid === enemy.beefTargetUid && e.hp > 0 && e !== enemy);
      if (rival) {
        const rIdx = state.enemies.indexOf(rival);
        const rName = (ENEMY_TYPES[rival.typeId] && ENEMY_TYPES[rival.typeId].name) || rival.typeId;
        const bDmg = damageEnemy(rival, randomInt(3, 5), true);
        setEnemyDialog(enemy, ENEMY_REACTIONS.beefSlap || ["oops!"], false, getDialogueCtx(activePlayer() || viewedPlayer(), enemy, { other: rName }), true);
        spawnFloatText(`BEEF -${bDmg}`, "fp-warn", true, { kind: "enemy", idx: rIdx });
        log(`${tmpl.name || enemy.typeId} petty-slapped ${rName} for ${bDmg} dmg during beef!`);
        syncOnline();
        render();
        await waitMs(320);
        if (g !== runGen) return;
      }
    }

    if (getEnemyVariants(enemy).includes("armored")) {
      enemy.block += 4;
      spawnFloatText("+4 ARMOR", "fp-blk", true, enemyAnchor);
    }

    if (enemy.statuses.poisoned > 0) {
      damageEnemy(enemy, 2, true, null, "poison", "poison");
      const vdTotal = battlePlayers().reduce((s, pl) => s + countRelic(pl, "voodoo_doll"), 0);
      if (vdTotal > 0) {
        const others = livingEnemies().filter((o) => o !== enemy);
        if (others.length > 0) {
          const splash = randomFrom(others);
          damageEnemy(splash, 2 * vdTotal, true, null, "poison", "poison");
          spawnFloatText(`VOODOO -${2 * vdTotal}`, "fp-heal", true, { kind: "enemy", idx: state.enemies.indexOf(splash) });
        }
      }
      enemy.statuses.poisoned -= 1;
      playSfx("poison");
      spawnFloatText("-2 PSN", "fp-heal", true, enemyAnchor);
      extraEvents.push("enemy took 2 poison dmg");
      log("enemy took 2 poison dmg", { kind: "enemy", enemyType: enemy.typeId });
      syncOnline();
      render();
      await waitMs(300);
      if (g !== runGen) return;
      if (enemy.hp <= 0) continue;
    }

    if (enemy.statuses.annoyed > 0) {
      enemy.statuses.annoyedAtk += 1;
      enemy.statuses.annoyed -= 1;
    } else {
      enemy.statuses.annoyedAtk = 0;
    }

    if (enemy.statuses.stunned > 0) {
      enemy.statuses.stunned -= 1;
      recordEnemyAction(enemy, "skipped turn (stunned)");
      enemy.cards.filter((c) => c.id === "hot_potato").forEach((c) => {
        damageEnemy(enemy, 2 * c.level, true, null, "burn", "hot_potato");
        spawnFloatText(`-${2 * c.level} POTATO`, "fp-warn", true, enemyAnchor);
        extraEvents.push(`stunned enemy burned -${2 * c.level}`);
      });
      if ((enemy.timesStunned || 0) >= 3 && enemy.hp > 0) {
        setEnemyDialog(enemy, EXTRA_DIALOGUE.gameplayEvents.enemyMultiStun, false, getDialogueCtx(activePlayer() || viewedPlayer(), enemy), true);
      }
      if (enemy.statuses.oiled > 0) enemy.statuses.oiled -= 1;
      if (enemy.taserCooldown > 0) enemy.taserCooldown -= 1;
      syncOnline();
      render();
      continue;
    }

    const fear = computeEnemyFear(enemy);
    if (fear >= 62 && Math.random() < 0.24) {
      const fled = attemptEnemyFlee(enemy, eIdx);
      syncOnline();
      render();
      await waitMs(380);
      if (g !== runGen) return;
      if (fled) {
        if (livingEnemies().length === 0) {
          checkBattleEnd();
          return;
        }
        continue;
      }
    } else if (fear >= 48 && !enemy._askedSurrender && !state.pendingSurrender && Math.random() < 0.28) {
      triggerEnemySurrender(eIdx);
      await new Promise((resolve) => { pendingSurrenderResolver = resolve; });
      if (g !== runGen) return;
      if (livingEnemies().length === 0) {
        checkBattleEnd();
        return;
      }
      if (enemy.hp <= 0) continue;
    }

    const potatoIdx = enemy.cards.findIndex((c) => c.id === "hot_potato");
    if (potatoIdx !== -1) {
      const aliveP = livingPlayers();
      if (aliveP.length > 0) {
        const potato = enemy.cards.splice(potatoIdx, 1)[0];
        const victim = randomFrom(aliveP);
        victim.hand.push(potato);
        recordEnemyAction(enemy, "passed hot potato", victim.name);
        setEnemyRawDialog(enemy, "catch!!", false, true);
        extraEvents.push(`hot potato -> ${victim.name}`);
      }
    }

    if (enemy.typeId === "boss_merchant") {
      while (enemy.cards.filter((c) => c.id === "gun_ammo" || c.id === "gun_ammo_blue").length < 3) {
        enemy.cards.push(makeCard(Math.random() < 0.12 ? "gun_ammo_blue" : "gun_ammo", 1));
      }
      const firstMove = enemy.nextMoves[0] || pickAllowedEnemyMove(enemy);
      if (firstMove && firstMove.merchantReload) {
        enemy.attackingNow = true;
        const added = Math.min(2, 6 - (enemy.gunBullets || 0));
        enemy.gunBullets = Math.min(6, (enemy.gunBullets || 0) + 2);
        let gotBlue = false;
        if (enemy.gunBluePos === 0 && enemy.gunBullets > 0 && Math.random() < 0.18) {
          enemy.gunBluePos = enemy.gunBullets;
          gotBlue = true;
        }
        const blkGain = 15 + (enemy.level - 1) * 5;
        enemy.block += blkGain;
        playSfx("reload");
        spawnFloatText(gotBlue ? `+${added} BLUE AMMO / +${blkGain} BLK` : `+${added} AMMO / +${blkGain} BLK`, "fp-warn", true, enemyAnchor);
        if (ENEMY_REACTIONS.merchantSpecial) {
          setEnemyDialog(enemy, ENEMY_REACTIONS.merchantSpecial.reload, false, getDialogueCtx(activePlayer() || viewedPlayer(), enemy), true);
        }
        recordEnemyAction(enemy, `reloaded gun [${enemy.gunBullets}/6${gotBlue ? " BLUE" : ""}] (+${blkGain} blk)`);
        log(`THE COLES MERCHANT reloaded from his infinite ammo apron ([${enemy.gunBullets}/6] & +${blkGain} blk)!`, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name });
        syncOnline();
        render();
        await waitMs(450);
        if (g !== runGen) return;
        enemy.attackingNow = false;
        if (enemy.statuses.oiled > 0) enemy.statuses.oiled -= 1;
        continue;
      }
    }

    for (const p of battlePlayers()) {
      for (let a = 0; a < enemy.attacksPerPlayer; a++) {
        if (g !== runGen) return;
        if (enemy.hp <= 0 || p.hp <= 0 || p.disconnected) break;
        enemy.attackingNow = true;

        const nonAmmoCards = enemy.cards.filter((c) => c.id !== "gun_ammo" && c.id !== "gun_ammo_blue");
        if (nonAmmoCards.length > 0 && Math.random() < 0.35) {
          const stolen = randomFrom(nonAmmoCards);
          enemy.cards.splice(enemy.cards.indexOf(stolen), 1);
          const res = useEnemyStolenCard(enemy, stolen, p, extraEvents);
          if (res.unblocked > 0) {
            p.tookUnblockedDmgThisFight = true;
            playerTotals[p.name].dmg += res.unblocked;
            playerTotals[p.name].touched = true;
            playSfx("playerHurt");
            triggerScreenFx("fx-hurt", "screen-shake");
            spawnFloatText(`-${res.unblocked}`, "fp-dmg", true, { kind: "player" });
          } else if (res.blocked > 0) {
            playerTotals[p.name].blocked += res.blocked;
            playerTotals[p.name].touched = true;
            playSfx("block");
            triggerScreenFx("fx-block");
            spawnFloatText(`BLOCKED ${res.blocked}`, "fp-blk", true, { kind: "player" });
          } else {
            playSfx("card");
          }
          log(enemy.dialog, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name || enemy.typeId });
          syncOnline();
          render();
          await waitMs(380);
          enemy.attackingNow = false;
          continue;
        }

        if (enemy.typeId === "racoon" && Math.random() < 0.10) {
          const stolen = stealPlayerCard(p);
          if (stolen) {
            enemy.cards.push(stolen);
            recordEnemyAction(enemy, `stole ${CARD_LIBRARY[stolen.id].name}`, p.name);
            setEnemyRawDialog(enemy, "*yoink*", false, true);
            playSfx("snatch");
            spawnFloatText("YOINK!", "fp-warn", true, enemyAnchor);
            const msg = `racoon stole ${CARD_LIBRARY[stolen.id].name} from ${p.name}`;
            extraEvents.push(msg);
            log(msg, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name || enemy.typeId });
            syncOnline();
            render();
            await waitMs(380);
            enemy.attackingNow = false;
            continue;
          }
        }

        if (tmpl.tripChance && Math.random() < tmpl.tripChance) {
          damageEnemy(enemy, 3, true);
          recordEnemyAction(enemy, "tripped (-3 hp)");
          setEnemyRawDialog(enemy, "WHOA *crash*", false, true);
          playSfx("hit");
          spawnFloatText("TRIPPED -3", "fp-warn", true, enemyAnchor);
          extraEvents.push(`${tmpl.name || enemy.typeId} tripped (-3 hp)`);
          log(`${tmpl.name || enemy.typeId} tripped (-3 hp)`, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name || enemy.typeId });
          syncOnline();
          render();
          await waitMs(380);
          enemy.attackingNow = false;
          continue;
        }

        if (tmpl.hitChance && Math.random() >= tmpl.hitChance) {
          recordEnemyAction(enemy, "missed", p.name);
          enemy._lastDialog = { kind: "whiff", ts: Date.now() };
          if (ENEMY_REACTIONS.newSystems && ENEMY_REACTIONS.newSystems.whiffShame) {
            setEnemyDialog(enemy, ENEMY_REACTIONS.newSystems.whiffShame, false, getDialogueCtx(p, enemy), true);
          } else {
            setEnemyRawDialog(enemy, "*whiff*", false, true);
          }
          spawnFloatText("MISS!", "fp-info", true, { kind: "player" });
          extraEvents.push(`${tmpl.name || enemy.typeId} missed ${p.name}`);
          log(`${tmpl.name || enemy.typeId} missed ${p.name}`, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name || enemy.typeId });
          syncOnline();
          render();
          await waitMs(340);
          enemy.attackingNow = false;
          continue;
        }

        let move = a === 0 && enemy.nextMoves[0] ? enemy.nextMoves[0] : pickAllowedEnemyMove(enemy);
        if (move.stun && (usedTaserThisTurn || enemy.taserCooldown > 0)) {
          move = pickAllowedEnemyMove({ ...enemy, taserCooldown: 2 });
        }

        if (move.merchantShoot) {
          if ((enemy.gunBullets || 0) <= 0) {
            enemy.gunBullets = 2;
            playSfx("reload");
            spawnFloatText("+2 AMMO!", "fp-warn", true, enemyAnchor);
            setEnemyRawDialog(enemy, "OUTTA BULLETS?! *CLACK CLACK* +2 LOADED!!", false, true);
            log("THE COLES MERCHANT auto-reloaded +2 bullets!", { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name });
            syncOnline();
            render();
            await waitMs(380);
            enemy.attackingNow = false;
            continue;
          }

          const chamber = randomInt(1, 6);
          if (chamber === enemy.gunBluePos) {
            enemy.gunBullets -= 1;
            enemy.gunBluePos = 0;
            let blueDmg = 24 + (enemy.level - 1) * 5 + enemy.statuses.annoyedAtk;
            if (enemy.doubleNextAttack) {
              blueDmg *= 2;
              enemy.doubleNextAttack = false;
            }
            playSfx("bang");
            triggerScreenFx("fx-blue-bang", "screen-shake-hard");
            showBanner("MERCHANT BLUE SHOT!!", "banner-blue");
            if (ENEMY_REACTIONS.merchantSpecial) {
              setEnemyDialog(enemy, ENEMY_REACTIONS.merchantSpecial.shootBlue, false, getDialogueCtx(p, enemy), true);
            }
            battlePlayers().forEach((pl) => {
              const god = hasRelic(pl, "god_mode");
              const blk = god ? blueDmg : Math.min(pl.block, blueDmg);
              const unblk = god ? 0 : blueDmg - blk;
              if (!god) {
                pl.block -= blk;
                pl.hp = Math.max(0, pl.hp - unblk);
                if (unblk > 0) pl.tookUnblockedDmgThisFight = true;
              }
              playerTotals[pl.name].dmg += unblk;
              playerTotals[pl.name].blocked += blk;
              playerTotals[pl.name].touched = true;
            });
            spawnFloatText(`BLUE SHOT -${blueDmg} ALL!`, "fp-dmg", true, { kind: "player" });
            recordEnemyAction(enemy, `fired BLUE BULLET (${blueDmg} ALL)`);
            log(`THE COLES MERCHANT fired a BLUE BULLET (${blueDmg} dmg to ALL players)!`, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name });
          } else if (chamber <= enemy.gunBullets) {
            enemy.gunBullets -= 1;
            if (enemy.gunBluePos > chamber) enemy.gunBluePos -= 1;
            let shotDmg = (move.dmg || 18) + enemy.statuses.annoyedAtk;
            if (enemy.doubleNextAttack) {
              shotDmg *= 2;
              enemy.doubleNextAttack = false;
            }
            const god = hasRelic(p, "god_mode");
            const blk = god ? shotDmg : Math.min(p.block, shotDmg);
            const unblk = god ? 0 : shotDmg - blk;
            if (!god) {
              p.block -= blk;
              p.hp = Math.max(0, p.hp - unblk);
              if (unblk > 0) p.tookUnblockedDmgThisFight = true;
            }
            playerTotals[p.name].dmg += unblk;
            playerTotals[p.name].blocked += blk;
            playerTotals[p.name].touched = true;
            playSfx("bang");
            triggerScreenFx(god ? "fx-block" : "fx-bang", "screen-shake-hard");
            showBanner("MERCHANT BANG!!", "banner-bang");
            if (ENEMY_REACTIONS.merchantSpecial) {
              setEnemyDialog(enemy, ENEMY_REACTIONS.merchantSpecial.shootHit, false, getDialogueCtx(p, enemy), true);
            }
            spawnFloatText(god ? "PLOT ARMOR!" : unblk > 0 ? `${p.name} -${unblk} BANG!` : `BLOCKED ${blk}`, god ? "fp-blk" : unblk > 0 ? "fp-dmg" : "fp-blk", true, { kind: "player" });
            recordEnemyAction(enemy, `shot revolver (-${unblk}hp)`, p.name);
            log(`THE COLES MERCHANT shot ${p.name} for ${shotDmg} dmg!`, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name });
          } else {
            playSfx("click");
            triggerScreenFx("fx-click");
            showBanner("MERCHANT *click*", "banner-click");
            if (ENEMY_REACTIONS.merchantSpecial) {
              setEnemyDialog(enemy, ENEMY_REACTIONS.merchantSpecial.shootClick, false, getDialogueCtx(p, enemy), true);
            }
            spawnFloatText("*click* MISSED!", "fp-info", true, enemyAnchor);
            recordEnemyAction(enemy, "gun went *click*");
            log(`THE COLES MERCHANT pulled the trigger... *click*!`, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name });
          }
          syncOnline();
          render();
          await waitMs(460);
          if (g !== runGen) return;
          enemy.attackingNow = false;
          if (battlePlayers().length === 0) {
            if (livingPlayers().length > 0) {
              endMerchantFightToMap("THE MERCHANT KNOCKED OUT THE ATTACKER(S)!");
              return;
            }
            playSfx("lose");
            state.gameOver = { title: "cleaned up on aisle 4", subtitle: `the coles merchant got u on wave ${state.wave}` };
            if (net.mode === "solo" && typeof clearLocalSave === "function") clearLocalSave();
            syncOnline();
            render();
            syncModalsFromState();
            return;
          }
          continue;
        }

        if (move.summonType) {
          if (livingEnemies().length < 3) {
            const minion = createEnemy(move.summonType, state.enemies.length, Math.max(1, state.fightsWon + 1), "fight");
            minion.isSummoned = true;
            if (ENEMY_REACTIONS.newSystems && ENEMY_REACTIONS.newSystems.minionArrives) {
              setEnemyDialog(minion, ENEMY_REACTIONS.newSystems.minionArrives, false, getDialogueCtx(activePlayer() || viewedPlayer(), minion), true);
            }
            state.enemies.push(minion);
            enemy.summonCooldown = 3;
            setEnemyRawDialog(enemy, move.line, false, true);
            playSfx("honk");
            spawnFloatText("BACKUP!", "fp-warn", true, enemyAnchor);
            log(`${tmpl.name || enemy.typeId} summoned a ${ENEMY_TYPES[move.summonType].name}!`, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name });
          } else {
            enemy.block += 6;
            log(`${tmpl.name || enemy.typeId} tried calling backup (arena full, +6 blk)`);
          }
          syncOnline();
          render();
          await waitMs(380);
          enemy.attackingNow = false;
          break;
        }

        if (move.gsForgeReload) {
          enemy.magNormal = Math.min(30, (enemy.magNormal || 0) + 6);
          enemy.magBlue = Math.min(3, (enemy.magBlue || 0) + 1);
          const blkGain = 60 + (enemy.level - 1) * 20;
          enemy.block += blkGain;
          playSfx("reload");
          spawnFloatText(`+6N/+1B • +${blkGain} BLK`, "fp-warn", true, enemyAnchor);
          if (ENEMY_REACTIONS.gunsmithSpecial) setEnemyDialog(enemy, ENEMY_REACTIONS.gunsmithSpecial.reload, false, getDialogueCtx(p, enemy), true);
          log(`THE GUNSMITH reloaded [${enemy.magNormal}N/${enemy.magBlue}B] & gained +${blkGain} blk!`);
          syncOnline();
          render();
          await waitMs(400);
          enemy.attackingNow = false;
          continue;
        }

        if (move.gsMagBurst || move.gsBlueRain) {
          const shots = move.gsMagBurst ? 3 : 1;
          if (move.gsBlueRain) enemy.magBlue = Math.min(3, (enemy.magBlue || 0) + 1);
          for (let s = 0; s < shots; s++) {
            const total = (enemy.magNormal || 0) + (enemy.magBlue || 0);
            if (total <= 0) {
              enemy.magNormal = 6;
              playSfx("reload");
              break;
            }
            const isBlue = move.gsBlueRain || Math.random() < (enemy.magBlue || 0) / total;
            if (isBlue && enemy.magBlue > 0) enemy.magBlue -= 1;
            else enemy.magNormal = Math.max(0, enemy.magNormal - 1);
            let sDmg = (isBlue ? 32 : 22) + (enemy.level - 1) * 6 + enemy.statuses.annoyedAtk;
            if (enemy.doubleNextAttack) { sDmg *= 2; enemy.doubleNextAttack = false; }
            const targets = isBlue ? battlePlayers() : [p];
            targets.forEach((pl) => {
              const god = hasRelic(pl, "god_mode");
              const blk = god ? sDmg : Math.min(pl.block, sDmg);
              const unblk = god ? 0 : sDmg - blk;
              if (!god) { pl.block -= blk; pl.hp = Math.max(0, pl.hp - unblk); if (unblk > 0) pl.tookUnblockedDmgThisFight = true; }
              playerTotals[pl.name].dmg += unblk;
              playerTotals[pl.name].blocked += blk;
              playerTotals[pl.name].touched = true;
            });
            playSfx("bang");
            triggerScreenFx(isBlue ? "fx-blue-bang" : "fx-bang", "screen-shake-hard");
            spawnFloatText(isBlue ? `BLUE -${sDmg} ALL!` : `-${sDmg}`, isBlue ? "fp-blk" : "fp-dmg", true, { kind: "player" });
            syncOnline();
            render();
            await waitMs(220);
          }
          if (ENEMY_REACTIONS.gunsmithSpecial) {
            setEnemyDialog(enemy, move.gsBlueRain ? ENEMY_REACTIONS.gunsmithSpecial.blueBarrage : ENEMY_REACTIONS.gunsmithSpecial.magDump, false, getDialogueCtx(p, enemy), true);
          }
          enemy.attackingNow = false;
          if (battlePlayers().length === 0) {
            if (livingPlayers().length > 0) { endMerchantFightToMap("THE GUNSMITH WIPED THE ATTACKERS!"); return; }
            playSfx("lose");
            state.gameOver = { title: "forged into scrap", subtitle: `the gunsmith smoked u on wave ${state.wave}` };
            syncOnline();
            render();
            syncModalsFromState();
            return;
          }
          continue;
        }

        if (move.gsAnvilSlam) {
          p.block = Math.floor(p.block * 0.5);
        }

        if (move.cryptoGamble) {
          if (Math.random() < 0.5) {
            enemy.block += 6;
            enemy.statuses.annoyed += 2;
            if (enemy.statuses.annoyedAtk === 0) enemy.statuses.annoyedAtk = 1;
            recordEnemyAction(enemy, "TO THE MOON (+6 blk, +annoyed)");
            setEnemyRawDialog(enemy, "TO THE MOON!!", false, true);
            playSfx("cash");
            spawnFloatText("TO THE MOON!", "fp-warn", true, enemyAnchor);
            extraEvents.push("crypto bro went TO THE MOON (+6 blk & annoyed)");
          } else {
            enemy.block = 0;
            damageEnemy(enemy, 4, true);
            recordEnemyAction(enemy, "got RUG PULLED (-4 hp)");
            setEnemyRawDialog(enemy, "NOOO I GOT RUG PULLED!!", false, true);
            playSfx("trombone");
            spawnFloatText("RUG PULLED -4!", "fp-dmg", true, enemyAnchor);
            extraEvents.push("crypto bro got RUG PULLED (-4 hp & lost blk)");
          }
          log(enemy.dialog, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name || enemy.typeId });
          syncOnline();
          render();
          await waitMs(380);
          enemy.attackingNow = false;
          continue;
        }

        const lvlBonus = enemy.typeId === "boss_merchant"
          ? (enemy.level - 1) * 4
          : enemy.level - 1 + (enemy.rank === "boss" ? 1 : 0);
        let rawDmg = move.isTaxBill
          ? move.base + lvlBonus + Math.floor(countNonGunCards(p) / 3)
          : move.isSinsBill
          ? move.base + lvlBonus + Math.min(20, Math.floor(((state.reputation && state.reputation.kills) || 0) / 3))
          : move.dmg !== undefined && !move.stun
          ? move.dmg
          : randomInt(move.min, move.max) + lvlBonus;

        if (move.rentCheck) {
          if (p.bux >= 8) {
            p.bux -= 8;
            extraEvents.push(`${p.name} paid 8$ rent`);
          } else {
            rawDmg += 4;
            extraEvents.push(`${p.name} couldn't pay rent (+4 dmg!)`);
          }
        }

        rawDmg += enemy.statuses.annoyedAtk + (state.stageAnomaly === "tax_season" ? 1 : 0);
        if (enemy.doubleNextAttack) {
          rawDmg *= 2;
          enemy.doubleNextAttack = false;
        }

        if (p.evadeCharges > 0 && rawDmg > 0) {
          p.evadeCharges -= 1;
          playSfx("yeet");
          spawnFloatText("HORSESHOE DODGE!", "fp-info", true, { kind: "player" });
          log(`${p.name}'s Rusty Horseshoe dodged the attack!`);
          syncOnline();
          render();
          await waitMs(320);
          enemy.attackingNow = false;
          continue;
        }

        const god = hasRelic(p, "god_mode");
        const blocked = god ? rawDmg : Math.min(p.block, rawDmg);
        const unblocked = god ? 0 : rawDmg - blocked;
        if (!god) {
          p.block -= blocked;
          p.hp = Math.max(0, p.hp - unblocked);
        }
        if (Date.now() >= (enemy._dialogLockUntil || 0)) {
          setEnemyRawDialog(enemy, move.line, false, false);
        }

        if (move.selfAnnoy) {
          enemy.statuses.annoyed += move.selfAnnoy;
          if (enemy.statuses.annoyedAtk === 0) enemy.statuses.annoyedAtk = 1;
        }
        if (move.selfBlock) enemy.block += move.selfBlock;
        if (move.selfHeal) enemy.hp = Math.min(enemy.maxHp, enemy.hp + move.selfHeal);
        if (move.healTeam) {
          livingEnemies().forEach((al) => { al.hp = Math.min(al.maxHp, al.hp + move.healTeam); });
        }
        if (move.addCurse) {
          p.discardPile.push(makeCard(move.addCurse, 1));
          extraEvents.push(`${p.name} got ${CARD_LIBRARY[move.addCurse].name}!`);
        }

        if (unblocked > 0) {
          p.tookUnblockedDmgThisFight = true;
          if (hasToxicVar) {
            p.statuses.poisoned += 1;
            extraEvents.push(`${p.name} poisoned by toxic enemy`);
          }
          if (enVars.includes("cursed")) {
            p.discardPile.push(makeCard("parking_ticket", 1));
            extraEvents.push(`${p.name} cursed with a parking ticket!`);
          }
          if (move.poison) {
            p.statuses.poisoned += move.poison;
            extraEvents.push(`${p.name} +${move.poison} poison`);
          }
          if (move.stealCardChance && Math.random() < move.stealCardChance) {
            const stolen = stealPlayerCard(p);
            if (stolen) {
              enemy.cards.push(stolen);
              spawnFloatText("SWIPED!", "fp-warn", true, enemyAnchor);
              extraEvents.push(`${tmpl.name || enemy.typeId} swiped ${CARD_LIBRARY[stolen.id].name}`);
            }
          }
        }

        if (move.embarrass && !isImmuneToControl(p) && !hasRelic(p, "halo_ring")) {
          p.statuses.embarrassed = 1;
          p.block = Math.max(0, p.block - 1);
          extraEvents.push(`${p.name} embarrassed`);
        }

        playerTotals[p.name].dmg += unblocked;
        playerTotals[p.name].blocked += blocked;
        playerTotals[p.name].touched = true;

        let stoleAmt = 0;
        if (move.stealBux && unblocked > 0 && p.bux > 0) {
          stoleAmt = Math.min(p.bux, move.stealBux);
          p.bux -= stoleAmt;
          extraEvents.push(`${p.name} lost ${stoleAmt} le coin`);
        }

        let gotStunned = false;
        if (move.stun && !isImmuneToControl(p)) {
          p.statuses.stunned += move.stun;
          playerTotals[p.name].stunned = true;
          enemy.taserCooldown = 2;
          usedTaserThisTurn = true;
          gotStunned = true;
        }

        recordEnemyAction(enemy, `${move.label} (-${unblocked}hp${blocked ? `/blk ${blocked}` : ""}${gotStunned ? " STUN" : ""})`, p.name);

        if (move.sfx) playSfx(move.sfx);

        if (god) {
          playSfx("block");
          spawnFloatText("PLOT ARMOR!", "fp-blk", true, { kind: "player" });
          if (isLiteralGodPlayer(p) && enemy.typeId !== "boss_merchant" && enemy.typeId !== "boss_gunsmith" && enemy.typeId !== "boss_god" && ENEMY_REACTIONS.literalGodMoments && ENEMY_REACTIONS.literalGodMoments.takeZeroDmg && Math.random() < 0.7) {
            setEnemyDialog(enemy, ENEMY_REACTIONS.literalGodMoments.takeZeroDmg, false, getDialogueCtx(p, enemy), true);
          } else {
            recordRelicTrigger("god_mode", p, 0.75);
          }
        } else if (gotStunned) {
          playSfx("stun");
          triggerScreenFx("fx-stun", "screen-shake");
          spawnFloatText(`${p.name} -${unblocked} STUN!`, "fp-warn", true, { kind: "player" });
        } else if (unblocked > 0) {
          playSfx("playerHurt");
          triggerScreenFx("fx-hurt", "screen-shake");
          const coinTag = stoleAmt > 0 ? ` (-${stoleAmt}$)` : "";
          spawnFloatText(`${p.name} -${unblocked}${coinTag}`, "fp-dmg", true, { kind: "player" });
        } else if (blocked > 0) {
          playSfx("block");
          triggerScreenFx("fx-block");
          spawnFloatText(`BLOCKED ${blocked}`, "fp-blk", true, { kind: "player" });
        }

        log(`${tmpl.name || enemy.typeId} ${move.line}`, { kind: "enemy", enemyType: enemy.typeId, actor: tmpl.name || enemy.typeId });
        syncOnline();
        render();
        await waitMs(400);
        if (g !== runGen) return;
        enemy.attackingNow = false;

        if (battlePlayers().length === 0) {
          if (state.isMerchantFight && livingPlayers().length > 0) {
            endMerchantFightToMap("THE MERCHANT KNOCKED OUT THE ATTACKER(S)!");
            return;
          }
          playSfx("lose");
          state.gameOver = { title: "u died lol", subtitle: `u made it to wave ${state.wave}` };
          if (net.mode === "solo" && typeof clearLocalSave === "function") clearLocalSave();
          syncOnline();
          render();
          syncModalsFromState();
          return;
        }
      }
    }

    if (!usedTaserThisTurn && enemy.taserCooldown > 0) enemy.taserCooldown -= 1;
    if (enemy.statuses.oiled > 0) enemy.statuses.oiled -= 1;
  }

  if (g !== runGen) return;

  const logParts = [];
  state.players.forEach((p) => {
    const t = playerTotals[p.name];
    if (!t || !t.touched) return;
    let line = "";
    if (t.dmg > 0 && t.blocked > 0) line = `${p.name} took ${t.dmg} dmg (blocked ${t.blocked})`;
    else if (t.dmg > 0) line = `${p.name} took ${t.dmg} dmg`;
    else if (t.blocked > 0) line = `${p.name} blocked ${t.blocked} dmg`;
    if (t.stunned) line = line ? `${line} & STUNNED` : `${p.name} STUNNED`;
    if (line) logParts.push(line);
  });

  const combined = [...logParts, ...extraEvents];
  if (combined.length > 0) log(combined.join(" | "), { kind: "sys" });

  if (battlePlayers().length === 0) {
    if (state.isMerchantFight && livingPlayers().length > 0) {
      endMerchantFightToMap("THE MERCHANT KNOCKED OUT THE ATTACKER(S)!");
      return;
    }
    playSfx("lose");
    state.gameOver = { title: "u died lol", subtitle: `u made it to wave ${state.wave}` };
    if (net.mode === "solo" && typeof clearLocalSave === "function") clearLocalSave();
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }

  if (livingEnemies().length === 0) {
    syncOnline();
    render();
    checkBattleEnd();
    return;
  }

  state.enemies.forEach((e) => { if (e.hp > 0) rollEnemyMoves(e); });
  const nextTurnIdx = state.players.findIndex(
    (p, idx) =>
      p.hp > 0 &&
      !p.disconnected &&
      (!state.isMerchantFight || !Array.isArray(state.merchantParticipants) || state.merchantParticipants.includes(idx))
  );
  state.activePlayerIdx = nextTurnIdx === -1 ? 0 : nextTurnIdx;
  beginPlayerTurn();
}

function stealPlayerCard(p) {
  for (const pile of [p.hand, p.drawPile, p.discardPile]) {
    const valid = pile.filter((c) => c.id !== "gun" && !CARD_LIBRARY[c.id].curse);
    if (valid.length > 0) {
      const pick = randomFrom(valid);
      pile.splice(pile.indexOf(pick), 1);
      return pick;
    }
  }
  return null;
}

function useEnemyStolenCard(enemy, cardObj, targetPlayer, extraEvents) {
  const def = CARD_LIBRARY[cardObj.id];
  if (def.damage) {
    let dmg = def.damage * cardObj.level + enemy.statuses.annoyedAtk;
    if (enemy.doubleNextAttack) {
      dmg *= 2;
      enemy.doubleNextAttack = false;
    }
    if (hasRelic(targetPlayer, "god_mode")) {
      recordEnemyAction(enemy, `used stolen ${def.name} (Plot Armor)`, targetPlayer.name);
      setEnemyRawDialog(enemy, `used your ${def.name}!! (0 dmg?!)`, false, true);
      extraEvents.push(`enemy used stolen ${def.name} (Plot Armor!)`);
      return { unblocked: 0, blocked: dmg };
    }
    const blocked = Math.min(targetPlayer.block, dmg);
    const unblocked = dmg - blocked;
    targetPlayer.block -= blocked;
    targetPlayer.hp = Math.max(0, targetPlayer.hp - unblocked);
    recordEnemyAction(enemy, `used stolen ${def.name} (-${unblocked}hp)`, targetPlayer.name);
    setEnemyRawDialog(enemy, `used your ${def.name}!!`, false, true);
    extraEvents.push(`enemy used stolen ${def.name}`);
    return { unblocked, blocked };
  }
  if (def.block) {
    enemy.block += def.block * cardObj.level;
    recordEnemyAction(enemy, `used stolen ${def.name} (+${def.block * cardObj.level} blk)`);
    setEnemyRawDialog(enemy, `my ${def.name} now`, false, true);
    extraEvents.push(`enemy used stolen ${def.name} (+${def.block * cardObj.level} blk)`);
    return { unblocked: 0, blocked: 0 };
  }
  if (def.heal) {
    const amt = def.heal * cardObj.level;
    enemy.hp = Math.min(enemy.maxHp, enemy.hp + amt);
    recordEnemyAction(enemy, `healed w/ stolen ${def.name} (+${amt} hp)`);
    setEnemyRawDialog(enemy, `thanks for the ${def.name}`, false, true);
    extraEvents.push(`enemy healed with stolen ${def.name} (+${amt} hp)`);
    return { unblocked: 0, blocked: 0 };
  }
  recordEnemyAction(enemy, `ate stolen ${def.name}`);
  setEnemyRawDialog(enemy, `ate your ${def.name}`, false, true);
  extraEvents.push(`enemy used stolen ${def.name}`);
  return { unblocked: 0, blocked: 0 };
}

function checkPlayersDead() {
  if (battlePlayers().length === 0) {
    if (state.isMerchantFight && livingPlayers().length > 0) {
      endMerchantFightToMap("THE MERCHANT KNOCKED OUT THE ATTACKER(S)!");
      return;
    }
    playSfx("lose");
    state.gameOver = { title: "u died lol", subtitle: `u made it to wave ${state.wave}` };
    if (net.mode === "solo" && typeof clearLocalSave === "function") clearLocalSave();
    syncOnline();
    render();
    syncModalsFromState();
  } else {
    syncOnline();
    render();
    advanceTurn();
  }
}

function checkBattleEnd() {
  const aliveNow = livingEnemies();
  if (aliveNow.length === 0 && !state.pendingReward && !state.pendingRelicPick && !state.pendingVictory && !state.gameOver) {
    state.busy = true;
    state.fightsWon += 1;
    playSfx("win");

    const wasGunsmith = Boolean(state.isGunsmithFight || state.enemies.some((e) => e.typeId === "boss_gunsmith"));
    const wasMerchant = !wasGunsmith && Boolean(state.isMerchantFight || state.enemies.some((e) => e.typeId === "boss_merchant"));
    const merchantEligible = (wasMerchant || wasGunsmith) && Array.isArray(state.merchantParticipants) ? [...state.merchantParticipants] : null;
    state.isMerchantFight = false;
    state.isGunsmithFight = false;
    state.merchantParticipants = null;
    state.merchantSpectators = {};
    state.lastRelicEligible = merchantEligible;

    let variantBonusBux = 0;
    state.enemies.forEach((e) => {
      getEnemyVariants(e).forEach((vk) => {
        const v = ENEMY_VARIANTS[vk];
        if (v) variantBonusBux += v.bonusBux;
      });
    });

    const riskMult = wasMerchant ? 1 : state.nodeRisk === "hard" ? 1.45 : state.nodeRisk === "easy" ? 0.85 : 1;
    const rawBaseBux =
      (wasGunsmith
        ? 2500
        : wasMerchant
        ? 500
        : state.nodeType === "boss"
        ? randomInt(75, 100)
        : state.nodeType === "elite"
        ? randomInt(45, 60)
        : randomInt(25, 35)) + variantBonusBux;
    const anomCoinMult = state.stageAnomaly === "inflation" ? 1.35 : 1;
    const loopCoinMult = 1 + Math.max(0, (getActInfo(state.wave || 1).loop || 1) - 1) * 0.35;
    const baseBux = Math.round(rawBaseBux * riskMult * anomCoinMult * loopCoinMult);

    const bonusNotes = [];
    state.lastRelicsGained = [];
    state.players.forEach((p, idx) => {
      if (p.disconnected) return;
      if (merchantEligible && !merchantEligible.includes(idx)) return;
      if (wasMerchant) state.merchantDefeated = true;
      if (wasGunsmith) {
        state.gunsmithDefeated = true;
        ensurePlayerGuns(p).push(createGun({ hasMag: true, grip: true, maxBullets: 30, maxBlue: 3, magNormal: 15, magBlue: 2 }));
        syncLegacyGunFields(p);
      }
      const maxHpGain =
        (wasGunsmith ? 40 : wasMerchant ? 20 : state.nodeType === "boss" ? 8 : state.nodeType === "elite" ? 3 : 0) +
        5 * countRelic(p, "gym_membership");
      if (maxHpGain > 0) {
        p.maxHp += maxHpGain;
        bonusNotes.push(`${p.name} +${maxHpGain} MaxHP`);
      }
      if (p.hp <= 0) {
        p.hp = Math.ceil(p.maxHp * 0.4);
      } else {
        const before = p.hp;
        const healGain = wasMerchant || wasGunsmith
          ? p.maxHp
          : 8 +
            maxHpGain +
            5 * countRelic(p, "bandaid_box") +
            10 * countRelic(p, "angel_wings") +
            15 * countRelic(p, "loyalty_platinum") +
            20 * countRelic(p, "protein_bucket");
        p.hp = Math.min(p.maxHp, before + healGain);
      }
      const mult = 1 + 0.3 * countRelic(p, "lucky_coin") + 0.4 * countRelic(p, "hell_credit");
      let earned = Math.round(baseBux * mult);
      const pbCnt = countRelic(p, "piggy_bank");
      if (pbCnt > 0 && !p.tookUnblockedDmgThisFight) {
        earned += 25 * pbCnt;
        bonusNotes.push(`${p.name} +${25 * pbCnt}$ piggy bank`);
      }
      p.bux += earned + 25 * countRelic(p, "black_credit_card");
      const ctCnt = countRelic(p, "coles_trolley_pass");
      for (let ti = 0; ti < ctCnt && p.masterDeck.length > 0; ti++) {
        const upT = randomFrom(p.masterDeck);
        upT.level += 1;
        bonusNotes.push(`${p.name} trolley upgrade: ${CARD_LIBRARY[upT.id].name} +1!`);
      }
      if (p.classId === "goofball" && state.fightsWon % 3 === 0 && p.masterDeck.length > 0) {
        const up = randomFrom(p.masterDeck);
        up.level += 1;
        bonusNotes.push(`${p.name} lucky upgrade: ${CARD_LIBRARY[up.id].name} +1!`);
      }
    });

    const extraMsg = bonusNotes.length > 0 ? ` • ${bonusNotes.join(", ")}` : "";
    if (wasMerchant) {
      showBanner("MERCHANT DEFEATED!!", "banner-bang");
      log(`UNBELIEVABLE!! YOU ACTUALLY KILLED THE COLES MERCHANT!! +${baseBux} le coin & FULL HEAL!${extraMsg}`, { kind: "sys" });
    } else {
      log(`victory! +${baseBux} le coin, +8 hp${extraMsg}`, { kind: "sys" });
    }
    syncOnline();
    render();

    const g = runGen;
    setTimeout(() => {
      if (g !== runGen) return;
      if (wasGunsmith) {
        startRelicQueue(0, true, false, true);
      } else if (wasMerchant) {
        startRelicQueue(0, true, true, false);
      } else if (state.nodeType === "elite" || state.nodeType === "boss") {
        startRelicQueue(0, state.nodeType === "boss", false);
      } else {
        startRewardQueue(0);
      }
    }, 1850);
  }
}

function buildStatusTags(statuses, extra = {}) {
  const frag = document.createDocumentFragment();
  const add = (cls, text, tip) => {
    const span = document.createElement("span");
    span.className = `status-tag ${cls}`;
    span.textContent = text;
    const tipEl = document.createElement("span");
    tipEl.className = "status-tip";
    tipEl.textContent = tip;
    span.appendChild(tipEl);
    frag.appendChild(span);
  };

  if (statuses.stunned > 0) add("st-stun", `stun ${statuses.stunned}`, `stunned: skips next ${statuses.stunned} turn(s). stackable.`);
  if (statuses.poisoned > 0) add("st-poison", `psn ${statuses.poisoned}`, `poisoned: takes 2 dmg at the start of each turn for ${statuses.poisoned} turn(s). stackable.`);
  if (statuses.annoyed > 0) add("st-annoyed", `annoyed ${fmtBigNum(statuses.annoyed)} (+${fmtBigNum(statuses.annoyedAtk)})`, `annoyed: gains +1 atk each turn while active (currently +${statuses.annoyedAtk.toLocaleString()} atk, ${statuses.annoyed.toLocaleString()} turn(s) left). stackable.`);
  if (statuses.embarrassed > 0) add("st-embarrassed", "embarrassed", "embarrassed: -1 atk (or +3 atk for Drunkard!) & -1 block gained for 1 turn.");
  if (statuses.oiled > 0) add("st-oiled", `oiled ${statuses.oiled}`, `oiled: slippery! takes bonus dmg from every hit for ${statuses.oiled} turn(s). stackable.`);
  if (extra.evade > 0) add("st-evade", `evade ${extra.evade}`, "dodges the next regular attack hit this turn!");
  if (extra.fightPowers) {
    if (extra.fightPowers.tinfoilHat > 0) add("st-power", `tinfoil +${extra.fightPowers.tinfoilHat}`, `Tin Foil Hat: +${extra.fightPowers.tinfoilHat} blk at turn end & immune to stun/embarrassed.`);
    if (extra.fightPowers.bunningsSnag > 0) add("st-power", `snag ${extra.fightPowers.bunningsSnag}`, `Bunnings Snag: healing in combat zaps a random enemy for ${extra.fightPowers.bunningsSnag} dmg.`);
    if (extra.fightPowers.pyramidScheme > 0) add("st-power", `pyramid +${extra.fightPowers.pyramidScheme}`, `Pyramid Scheme: attacks gain +${extra.fightPowers.pyramidScheme} dmg & +${3 * extra.fightPowers.pyramidScheme} le coin.`);
  }
  if (extra.doubleNextAttack) add("st-double", "2x next atk", "realized the $100 bill is fake! next attack deals 2x damage.");
  if (extra.fakeBillTimers && extra.fakeBillTimers.length > 0) {
    const soonest = Math.min(...extra.fakeBillTimers);
    add("st-fake", `fake $100 (${soonest})`, `holding a counterfeit $100 bill. in ${soonest} turn(s) they get 2x next attack.`);
  }
  return frag;
}

function previewHoverTarget(cardObj, playerRef) {
  const units = els.enemiesRow.querySelectorAll(".enemy-unit");
  units.forEach((u) => {
    u.classList.remove("aoe-target", "single-target-hover");
  });
  if (!cardObj) return;
  const def = CARD_LIBRARY[cardObj.id];
  const isAoe = Boolean(def && def.aoe) || (cardObj.id === "gun" && playerRef && playerRef.gunBluePos > 0);
  if (isAoe) {
    units.forEach((u, i) => {
      if (state.enemies[i] && state.enemies[i].hp > 0) u.classList.add("aoe-target");
    });
    return;
  }
  const isSingleTarget = Boolean(
    def &&
      (def.damage ||
        ["taser", "poison", "biohazard", "curse_of_ra", "oilrina", "bald", "bribe", "polycule", "fake_bill", "snatch", "hot_potato", "gun"].includes(cardObj.id))
  );
  if (isSingleTarget && livingEnemies().length > 1) {
    getTargetEnemy();
    const tUnit = units[state.targetEnemyIdx];
    if (tUnit && state.enemies[state.targetEnemyIdx] && state.enemies[state.targetEnemyIdx].hp > 0) {
      tUnit.classList.add("single-target-hover");
    }
  }
}

function highlightCardKeywords(html) {
  return String(html || "")
    .replace(/\b(stun(?:ned)?|STUN)\b/g, '<span class="kw-stun">$1</span>')
    .replace(/\b(poison(?:ed)?|POISON|psn)\b/gi, '<span class="kw-psn">$1</span>')
    .replace(/\b(oiled?|OIL|IGNITE)\b/gi, '<span class="kw-oil">$1</span>')
    .replace(/\b(vanishes?|VANISH)\b/gi, '<span class="kw-vanish">$1</span>')
    .replace(/\b(POWER)\b/g, '<span class="kw-power">$1</span>')
    .replace(/\b(CURSE)\b/g, '<span class="kw-curse">$1</span>')
    .replace(/\b(embarrassed)\b/gi, '<span class="kw-emb">$1</span>')
    .replace(/\b(annoyed)\b/gi, '<span class="kw-annoy">$1</span>');
}

function buildCardBadges(cardObj, p, isModalCard = false) {
  const def = CARD_LIBRARY[cardObj.id];
  if (!def) return [];
  const lvl = cardObj.level || 1;
  const target = isModalCard ? null : getTargetEnemy();
  const badges = [];
  if (def.damage) {
    const stat = previewAtk(p, def.damage * lvl, target, isModalCard);
    badges.push({ cls: "cmb-dmg", text: `${stat.val}${def.aoe ? " ALL" : ""} DMG` });
  }
  if (def.block) {
    const stat = previewBlk(p, def.block * lvl, isModalCard);
    badges.push({ cls: "cmb-blk", text: `${stat.val} BLK` });
  }
  if (def.heal) badges.push({ cls: "cmb-heal", text: `+${def.heal * lvl} HP` });
  if (def.power) badges.push({ cls: "cmb-pwr", text: "PWR" });
  if (def.vanish && !def.power && !def.curse) badges.push({ cls: "cmb-vanish", text: "VANISH" });
  if (def.curse) badges.push({ cls: "cmb-curse", text: "CURSE" });
  if (["taser", "flashbang", "bald"].includes(cardObj.id)) badges.push({ cls: "cmb-stun", text: "STUN" });
  if (["poison", "curse_of_ra", "biohazard"].includes(cardObj.id)) badges.push({ cls: "cmb-psn", text: "PSN" });
  if (cardObj.id === "oilrina") badges.push({ cls: "cmb-oil", text: "OIL" });
  return badges.slice(0, 2);
}

function getSupportTipHint() {
  return net.mode === "solo"
    ? '<div class="tip-hint">Click: use on self • Shift+Click: target enemy/options</div>'
    : '<div class="tip-hint">Click: pick ally or enemy</div>';
}

function buildCardElement(cardObj, handIndex, isModalCard = false, tiltDeg = 0, playerRef = null, arcY = 0) {
  const p = playerRef || viewedPlayer();
  const def = CARD_LIBRARY[cardObj.id];
  const lvl = cardObj.level || 1;
  const plus = lvl > 1 ? ` +${lvl - 1}` : "";
  const descHtml = highlightCardKeywords(getCardDesc(cardObj, p, isModalCard, true));
  const cost = isModalCard ? def.cost : getEffectiveCardCost(p, cardObj);
  const watchingOther = !isModalCard && net.mode !== "solo" && displayedPlayerIdx() !== net.myPlayerIdx;

  const div = document.createElement("div");
  div.className = "card";
  div.style.setProperty("--tilt", `${tiltDeg}deg`);
  div.style.setProperty("--arc-y", `${arcY}px`);
  div._cardObj = cardObj;
  div._ownerRef = p;
  if (!isModalCard) div.dataset.handIdx = String(handIndex);
  if (def.rarity === "rare") div.classList.add("rarity-rare");
  if (def.curse) div.classList.add("card-curse");
  if (def.power) div.classList.add("card-power");
  if (!isModalCard && isLiteralGodPlayer(p)) div.classList.add("is-god-card");

  const cantAfford = !isModalCard && p.energy < cost;
  const cardGun = (cardObj.id === "gun" || cardObj.id === "gun_mag") ? getGunForCard(p, cardObj) : null;
  const gunSpent = !isModalCard && cardObj.id === "gun" && cardGun && cardGun.firedThisTurn && !hasRelic(p, "instaloader") && !hasRelic(p, "dual_wield_god");
  const gunsList = ensurePlayerGuns(p);
  const ammoBlocked =
    !isModalCard &&
    (cardObj.id === "gun_ammo" || cardObj.id === "gun_ammo_blue") &&
    (gunsList.length === 0 ||
      !gunsList.some((g) => {
        const isBlue = cardObj.id === "gun_ammo_blue";
        if (g.hasMag) return isBlue ? g.magBlue < g.maxBlue : g.magNormal < g.maxBullets;
        if (isBlue) return g.bluePositions.length < g.maxBlue && g.bullets < 6;
        return g.bullets < 6;
      }));
  const notTurn = !isModalCard && !isMyTurn();
  if (notTurn) {
    div.classList.add("not-your-turn");
  } else if (cantAfford || gunSpent || ammoBlocked) {
    div.classList.add("unplayable");
  } else if (!isModalCard && !watchingOther) {
    div.classList.add("playable");
  }
  if (watchingOther) div.classList.add("view-only");

  const plusStr = lvl > 1 ? ` +${fmtBigNum(lvl - 1)}` : "";
  if (lvl > 1) {
    div.classList.add("has-tape");
    const tapeTag = document.createElement("div");
    tapeTag.className = "card-upgrade-tape";
    tapeTag.textContent = `TAPED +${fmtBigNum(lvl - 1)}`;
    div.appendChild(tapeTag);
  }

  const floatCost = document.createElement("div");
  floatCost.className = "card-cost-float";
  if (cost < def.cost) floatCost.classList.add("cost-free");
  floatCost.textContent = cost;
  div.appendChild(floatCost);

  if (!isModalCard) {
    const miniBadges = buildCardBadges(cardObj, p, false);
    if (miniBadges.length > 0) {
      const strip = document.createElement("div");
      strip.className = "card-mini-badges";
      miniBadges.forEach((b) => {
        const pill = document.createElement("span");
        pill.className = `cmb-pill ${b.cls}`;
        pill.textContent = b.text;
        strip.appendChild(pill);
      });
      div.appendChild(strip);
    }
  }

  const nameTape = document.createElement("div");
  nameTape.className = "card-name-tape";
  nameTape.textContent =
    cardObj.id === "gun" && cardGun
      ? cardGun.hasMag
        ? `GUN (MAG ${cardGun.magNormal}/${cardGun.magBlue}B)`
        : `GUN (${cardGun.bullets}/6${cardGun.bluePositions.length ? ` • ${cardGun.bluePositions.length}B` : ""})`
      : cardObj.id === "gun_mag" && cardGun
      ? `MAG ${cardGun.magNormal}N/${cardGun.magBlue}B`
      : `${def.name}${plusStr}`;
  div.appendChild(nameTape);

  const supportHint = !isModalCard && SUPPORT_CARD_IDS.has(cardObj.id) ? getSupportTipHint() : "";
  const tooltip = document.createElement("div");
  tooltip.className = "card-tooltip";
  tooltip.innerHTML = `<strong>${escapeHtml(def.name)}${plusStr}</strong>${descHtml}${supportHint}`;
  div.appendChild(tooltip);

  const imgPath = def.getImage ? def.getImage(p, cardObj) : def.image;
  if (imgPath) {
    const webpUrl = toWebpPath(imgPath);
    if (!missingImages.has(webpUrl)) {
      const imgClip = document.createElement("div");
      imgClip.className = "card-img-clip";
      const fullImg = document.createElement("img");
      fullImg.className = "card-full-img";
      fullImg.alt = def.name;
      fullImg.decoding = "sync";
      imgClip.appendChild(fullImg);
      div.appendChild(imgClip);
      if (resolvedImages.has(webpUrl)) {
        fullImg.src = resolvedImages.get(webpUrl);
        div.classList.add("has-full-art");
      } else {
        loadArt(imgPath, (blobUrl) => {
          fullImg.src = blobUrl;
          div.classList.add("has-full-art");
        });
      }
      div._boundArtPath = imgPath;
    }
  }

  const fallbackBody = document.createElement("div");
  fallbackBody.className = "card-fallback-body";
  const artDisplay = def.fallbackEmoji ? `<span class="card-fallback-emoji">${def.fallbackEmoji}</span>` : `${def.name}${plus}`;
  fallbackBody.innerHTML = `
    <div class="card-header"><span class="card-name">${def.name}${plus}</span><span class="card-cost">${cost}</span></div>
    <div class="card-art">${artDisplay}</div>
    <div class="card-desc">${descHtml}</div>
  `;
  div.appendChild(fallbackBody);

  if (cardObj.id === "gun" && !isModalCard && !watchingOther) {
    const throwStat = previewAtk(p, 3, getTargetEnemy(), false);
    const throwBtn = document.createElement("button");
    throwBtn.className = "throw-gun-btn";
    throwBtn.textContent = `throw gun (${throwStat.val} dmg)`;
    throwBtn.onclick = (e) => throwGun(handIndex, e);
    div.appendChild(throwBtn);
  }

  if (!isModalCard && !watchingOther) {
    div.onclick = (e) => playCard(handIndex, e);
    div.onmouseenter = () => {
      emitHover({ scope: "hand", cardId: cardObj.id, level: lvl, index: handIndex });
      previewHoverTarget(cardObj, p);
      onHoverCardReaction(cardObj, p);
    };
    div.onmouseleave = () => {
      emitHover(null);
      previewHoverTarget(null, null);
    };
  }

  return div;
}

function refreshHandCardTexts() {
  const target = getTargetEnemy();
  els.hand.querySelectorAll(".card").forEach((div) => {
    const cardObj = div._cardObj;
    const p = div._ownerRef || displayedPlayer();
    if (!cardObj || !p) return;
    const def = CARD_LIBRARY[cardObj.id];
    const lvl = cardObj.level || 1;
    const plus = lvl > 1 ? ` +${lvl - 1}` : "";
    const descHtml = highlightCardKeywords(getCardDesc(cardObj, p, false, true));
    const supportHint = SUPPORT_CARD_IDS.has(cardObj.id) ? getSupportTipHint() : "";
    const tip = div.querySelector(".card-tooltip");
    const plusShort = lvl > 1 ? ` +${fmtBigNum(lvl - 1)}` : "";
    if (tip) tip.innerHTML = `<strong>${escapeHtml(def.name)}${plusShort}</strong>${descHtml}${supportHint}`;
    const desc = div.querySelector(".card-desc");
    if (desc) desc.innerHTML = descHtml;
    if (cardObj.id === "gun") {
      const throwBtn = div.querySelector(".throw-gun-btn");
      if (throwBtn) throwBtn.textContent = `throw gun (${previewAtk(p, 3, target, false).val} dmg)`;
    }
  });
}

function updateEnemyTargetClasses() {
  const units = els.enemiesRow.querySelectorAll(".enemy-unit");
  const multi = livingEnemies().length > 1;
  units.forEach((u, i) => {
    const enemy = state.enemies[i];
    if (multi && enemy && enemy.hp > 0 && i === state.targetEnemyIdx) u.classList.add("targeted");
    else u.classList.remove("targeted");
  });
  refreshHandCardTexts();
}

function renderEnemies() {
  getTargetEnemy();
  const count = state.enemies.length;
  const multi = livingEnemies().length > 1;
  const countEs = count <= 3 ? 1 : count === 4 ? 0.86 : count === 5 ? 0.74 : count === 6 ? 0.64 : 0.54;
  const arenaEl = els.enemiesRow.parentElement;
  let fitEs = 1;
  if (arenaEl && arenaEl.clientHeight > 0) {
    const cs = window.getComputedStyle(arenaEl);
    const padT = parseFloat(cs.paddingTop) || 0;
    const padB = parseFloat(cs.paddingBottom) || 0;
    const availH = Math.max(180, arenaEl.clientHeight - padT - padB - 8);
    const maxDiag = state.enemies.reduce((m, en) => Math.max(m, String(en.dialog || "").length), 0);
    const estFullH = maxDiag > 50 ? 415 : 382;
    fitEs = Math.max(0.56, Math.min(1, availH / estFullH));
  }
  const es = Number(Math.min(countEs, fitEs).toFixed(3));
  els.enemiesRow.style.setProperty("--es", String(es));
  els.enemiesRow.classList.toggle("many-enemies", count >= 7);

  const existingByUid = new Map();
  Array.from(els.enemiesRow.children).forEach((ch) => {
    if (ch.dataset && ch.dataset.enemyUid) existingByUid.set(ch.dataset.enemyUid, ch);
  });
  const desiredUnits = [];

  state.enemies.forEach((enemy, idx) => {
    const uidKey = String(enemy.uid);
    const eKey = `${toWebpPath(enemy.image)}|${enemy.hp <= 0 ? 1 : 0}`;
    const prevUnit = existingByUid.get(uidKey);
    if (prevUnit && prevUnit._boundEKey === eKey) {
      const tmpl = ENEMY_TYPES[enemy.typeId] || { name: enemy.typeId, emoji: "💀", trait: "" };
      const isMerch = enemy.typeId === "boss_merchant";
      prevUnit.classList.toggle("dead", enemy.hp <= 0);
      prevUnit.classList.toggle("is-boss", enemy.rank === "boss");
      prevUnit.classList.toggle("targeted", multi && idx === state.targetEnemyIdx && enemy.hp > 0);
      prevUnit.onclick = () => {
        if (enemy.hp > 0) {
          state.targetEnemyIdx = idx;
          updateEnemyTargetClasses();
        }
      };
      prevUnit.onmouseenter = () => onHoverEnemyReaction(idx);

      const hpFill = prevUnit.querySelector(".enemy-hp-fill");
      const hpText = prevUnit.querySelector(".enemy-hp-text");
      if (hpFill) hpFill.style.width = `${Math.max(0, (enemy.hp / Math.max(1, enemy.maxHp)) * 100)}%`;
      if (hpText) hpText.textContent = `${fmtBigNum(enemy.hp)} / ${fmtBigNum(enemy.maxHp)}`;

      const topBars = prevUnit.querySelector(".enemy-top-bars");
      if (topBars) {
        let blkEl = topBars.querySelector(".enemy-blk-badge");
        if (enemy.block > 0) {
          if (!blkEl) {
            blkEl = document.createElement("div");
            blkEl.className = "enemy-blk-badge";
            topBars.appendChild(blkEl);
          }
          blkEl.textContent = `BLK ${enemy.block}`;
        } else if (blkEl) {
          blkEl.remove();
        }
      }

      const pkTag = prevUnit.querySelector(".enemy-pocket-tag");
      if (pkTag && isMerch && enemy.hp > 0) {
        pkTag.firstChild.textContent = `🔫 ${enemy.gunBullets || 0}/6 • ∞ AMMO`;
      } else if (pkTag && enemy.cards && enemy.cards.length > 0 && enemy.hp > 0) {
        pkTag.firstChild.textContent = `🃏 x${enemy.cards.length}`;
      }

      const stFrag = buildStatusTags(enemy.statuses, {
        doubleNextAttack: enemy.doubleNextAttack,
        fakeBillTimers: enemy.fakeBillTimers,
        evade: enemy.evade || 0
      });
      let stStrip = prevUnit.querySelector(".status-strip");
      if (stFrag.childNodes.length > 0) {
        if (!stStrip) {
          stStrip = document.createElement("div");
          stStrip.className = "status-strip";
          prevUnit.insertBefore(stStrip, prevUnit.querySelector(".enemy-card-wrap"));
        }
        stStrip.innerHTML = "";
        stStrip.appendChild(stFrag);
      } else if (stStrip) {
        stStrip.remove();
      }

      const cw = prevUnit.querySelector(".enemy-card-wrap");
      if (cw) {
        if (enemy.shakeNow) {
          cw.classList.remove("shake");
          void cw.offsetWidth;
          cw.classList.add("shake");
          enemy.shakeNow = false;
        }
        if (enemy.hurtNow) {
          cw.classList.remove("hurt-flash");
          void cw.offsetWidth;
          cw.classList.add("hurt-flash");
          enemy.hurtNow = false;
        }
        cw.classList.toggle("lunge", Boolean(enemy.attackingNow));
      }

      const dEl = prevUnit.querySelector(".enemy-dialog");
      if (dEl) dEl.textContent = `"${enemy.dialog}"`;
      const iEl = prevUnit.querySelector(".enemy-intent");
      if (iEl) iEl.textContent = enemy.hp <= 0 ? "ded" : enemy.intentText;
      desiredUnits.push(prevUnit);
      return;
    }
    const tmpl = ENEMY_TYPES[enemy.typeId] || { name: enemy.typeId, emoji: "💀", trait: "" };
    const enVars = getEnemyVariants(enemy);
    const unit = document.createElement("div");
    unit.className = "enemy-unit";
    if (enemy.hp <= 0) unit.classList.add("dead");
    if (enemy.rank === "boss") unit.classList.add("is-boss");
    if (multi && idx === state.targetEnemyIdx && enemy.hp > 0) unit.classList.add("targeted");

    unit.onclick = () => {
      if (enemy.hp > 0) {
        state.targetEnemyIdx = idx;
        updateEnemyTargetClasses();
      }
    };
    unit.onmouseenter = () => onHoverEnemyReaction(idx);

    const isMerch = enemy.typeId === "boss_merchant";
    if (enVars.length > 0 || (enemy.cards && enemy.cards.length > 0) || isMerch) {
      const varStrip = document.createElement("div");
      varStrip.className = "enemy-var-strip";
      enVars.forEach((vk) => {
        const vd = ENEMY_VARIANTS[vk];
        if (!vd || !vd.label) return;
        const vb = document.createElement("div");
        vb.className = `enemy-var-badge ${vd.cssClass}`;
        vb.textContent = vd.label;
        const vTip = document.createElement("span");
        vTip.className = "status-tip";
        vTip.textContent = vd.desc;
        vb.appendChild(vTip);
        varStrip.appendChild(vb);
      });
      if (isMerch && enemy.hp > 0) {
        const gTag = document.createElement("div");
        gTag.className = "enemy-pocket-tag";
        gTag.textContent = `🔫 ${enemy.gunBullets || 0}/6 • ∞ AMMO`;
        const gTip = document.createElement("span");
        gTip.className = "status-tip";
        gTip.textContent = "Merchant carries a loaded revolver & infinite ammo cards (Snatch can steal ammo, NOT his gun!).";
        gTag.appendChild(gTip);
        varStrip.appendChild(gTag);
      } else if (enemy.cards && enemy.cards.length > 0 && enemy.hp > 0) {
        const pk = document.createElement("div");
        pk.className = "enemy-pocket-tag";
        pk.textContent = `🃏 x${enemy.cards.length}`;
        const pkTip = document.createElement("span");
        pkTip.className = "status-tip";
        pkTip.textContent = `Holding ${enemy.cards.length} card(s) in pocket (Snatchable!).`;
        pk.appendChild(pkTip);
        varStrip.appendChild(pk);
      }
      unit.appendChild(varStrip);
    }

    const topBars = document.createElement("div");
    topBars.className = "enemy-top-bars";

    const lv = document.createElement("div");
    lv.className = "enemy-lv-badge";
    if (enemy.rank === "elite") {
      lv.classList.add("elite");
      lv.textContent = `ELITE ${enemy.level || 1}`;
    } else if (enemy.rank === "boss") {
      lv.classList.add("boss");
      lv.textContent = isMerch ? `🛒 LV ${enemy.level || 1}` : `👑 ${tmpl.name || "BOSS"}`;
    } else {
      lv.textContent = `LV ${enemy.level || 1}`;
    }
    if (tmpl.trait) {
      const tip = document.createElement("span");
      tip.className = "status-tip";
      tip.textContent = tmpl.trait;
      lv.appendChild(tip);
    }
    topBars.appendChild(lv);

    const hpBar = document.createElement("div");
    hpBar.className = "enemy-hp-bar";
    const pct = Math.max(0, (enemy.hp / Math.max(1, enemy.maxHp)) * 100);
    hpBar.innerHTML = `<div class="enemy-hp-fill" style="width:${pct}%"></div><span class="enemy-hp-text">${fmtBigNum(enemy.hp)} / ${fmtBigNum(enemy.maxHp)}</span>`;
    topBars.appendChild(hpBar);

    if (enemy.block > 0) {
      const blk = document.createElement("div");
      blk.className = "enemy-blk-badge";
      blk.textContent = `BLK ${enemy.block}`;
      topBars.appendChild(blk);
    }
    unit.appendChild(topBars);

    const statusStrip = document.createElement("div");
    statusStrip.className = "status-strip";
    statusStrip.appendChild(
      buildStatusTags(enemy.statuses, {
        doubleNextAttack: enemy.doubleNextAttack,
        fakeBillTimers: enemy.fakeBillTimers,
        evade: enemy.evade || 0
      })
    );
    if (statusStrip.childNodes.length > 0) unit.appendChild(statusStrip);

    const cardWrap = document.createElement("div");
    cardWrap.className = "enemy-card-wrap";
    enVars.forEach((vk) => {
      const vd = ENEMY_VARIANTS[vk];
      if (vd && vd.cssClass) cardWrap.classList.add(vd.cssClass);
    });
    cardWrap.style.setProperty("--etilt", `${enemy.tilt}deg`);
    if (enemy.shakeNow) {
      cardWrap.classList.add("shake");
      enemy.shakeNow = false;
    }
    if (enemy.hurtNow) {
      cardWrap.classList.add("hurt-flash");
      enemy.hurtNow = false;
    }
    if (enemy.attackingNow) cardWrap.classList.add("lunge");

    if (enemy.hp > 0) {
      const tBadge = document.createElement("div");
      tBadge.className = "enemy-target-tag";
      tBadge.textContent = "TARGET";
      cardWrap.appendChild(tBadge);
    }

    const imgClip = document.createElement("div");
    imgClip.className = "enemy-img-clip hidden";
    const img = document.createElement("img");
    img.className = "enemy-img";
    img.alt = tmpl.name || enemy.typeId;
    const fallback = document.createElement("div");
    fallback.className = "enemy-fallback";
    fallback.innerHTML = `<span class="enemy-fb-emoji">${tmpl.emoji || "💀"}</span><span class="enemy-fb-name">${tmpl.name || enemy.typeId}</span>`;
    imgClip.appendChild(img);
    cardWrap.appendChild(imgClip);
    cardWrap.appendChild(fallback);

    if (enemy.hp <= 0) {
      const stamp = document.createElement("div");
      stamp.className = "death-stamp";
      stamp.textContent = enemy.deathStamp || "COOKED!";
      cardWrap.appendChild(stamp);
    }

    unit.appendChild(cardWrap);

    const eUrl = toWebpPath(enemy.image);
    const fbRaw = enemy.fallbackImage || tmpl.fallbackImage;
    const fbUrl = fbRaw ? toWebpPath(fbRaw) : "";
    img.decoding = "sync";
    const showImg = (url) => {
      img.src = url;
      imgClip.classList.remove("hidden");
      fallback.classList.add("hidden");
    };
    if (resolvedImages.has(eUrl)) {
      showImg(resolvedImages.get(eUrl));
    } else if (!missingImages.has(eUrl)) {
      loadArt(enemy.image, showImg, false, () => {
        if (fbRaw) loadArt(fbRaw, showImg);
      });
    } else if (fbUrl && resolvedImages.has(fbUrl)) {
      showImg(resolvedImages.get(fbUrl));
    } else if (fbRaw && !missingImages.has(fbUrl)) {
      loadArt(fbRaw, showImg);
    }

    const dialog = document.createElement("div");
    dialog.className = "enemy-dialog";
    dialog.textContent = `"${enemy.dialog}"`;
    unit.appendChild(dialog);

    const intent = document.createElement("div");
    intent.className = "enemy-intent";
    intent.textContent = enemy.hp <= 0 ? "ded" : enemy.intentText;
    unit.appendChild(intent);

    unit.dataset.enemyUid = uidKey;
    unit._boundEKey = eKey;
    desiredUnits.push(unit);
  });

  const desiredSet = new Set(desiredUnits);
  Array.from(els.enemiesRow.children).forEach((ch) => {
    if (!desiredSet.has(ch)) ch.remove();
  });
  desiredUnits.forEach((u, idx) => {
    if (els.enemiesRow.children[idx] !== u) {
      els.enemiesRow.insertBefore(u, els.enemiesRow.children[idx] || null);
    }
  });
}

function renderRelicsBar() {
  const p = viewedPlayer();
  if (!p || !p.relics || p.relics.length === 0) {
    els.relicsBar.classList.add("hidden");
    els.relicsBar.innerHTML = "";
    return;
  }
  els.relicsBar.classList.remove("hidden");
  els.relicsBar.innerHTML = "";
  const seen = new Set();
  p.relics.forEach((rid) => {
    if (seen.has(rid)) return;
    seen.add(rid);
    const r = RELIC_LIBRARY[rid];
    if (!r) return;
    const cnt = countRelic(p, rid);
    const pill = document.createElement("div");
    pill.className = "relic-pill";
    if (r.devOnly) pill.classList.add("dev-relic");
    else if (r.gunsmith) pill.classList.add("gunsmith-relic");
    else if (r.merchant) pill.classList.add("merchant-relic");
    else if (r.boss) pill.classList.add("boss-relic");
    pill.textContent = r.name;
    if (cnt > 1) {
      const cntTag = document.createElement("span");
      cntTag.className = "relic-count-tag";
      cntTag.textContent = `x${cnt}`;
      pill.appendChild(cntTag);
    }
    const tip = document.createElement("span");
    tip.className = "status-tip";
    tip.textContent = cnt > 1 ? `${r.desc} (x${cnt} stacked!)` : r.desc;
    pill.appendChild(tip);
    els.relicsBar.appendChild(pill);
  });
}

function renderPartyBar() {
  if (state.players.length <= 1) {
    els.partyBar.classList.add("hidden");
    els.activePlayerTag.classList.add("hidden");
    return;
  }
  const me = viewedPlayer();
  els.partyBar.classList.remove("hidden");
  els.activePlayerTag.classList.remove("hidden");
  els.activePlayerTag.textContent = me.name;
  els.partyBar.innerHTML = "";
  state.players.forEach((p, idx) => {
    const chip = document.createElement("div");
    chip.className = "party-chip";
    if (idx === state.activePlayerIdx && !p.disconnected) chip.classList.add("active");
    if (p.hp <= 0) chip.classList.add("dead");
    if (p.disconnected) chip.classList.add("dc");
    const youTag = net.mode !== "solo" && idx === net.myPlayerIdx ? " (you)" : "";
    const statusText = p.disconnected ? "left (can reconnect)" : `${p.hp}/${p.maxHp} HP • ${p.block} BLK • ${p.bux} le coin`;
    chip.textContent = `${p.name}${youTag}: ${statusText}`;
    els.partyBar.appendChild(chip);
  });
}

function renderPlayerAvatar(p) {
  if (!els.playerAvatarBox || !p) return;
  const cls = CLASS_LIBRARY[p.classId || "goofball"] || CLASS_LIBRARY.goofball;
  const repTitle = getPlayerRepTitle(p);
  const isLitGod = repTitle === "god.";
  if (typeof SFX !== "undefined" && SFX.setGodMode) {
    SFX.setGodMode(isLitGod);
  }
  els.playerClassName.textContent = isLitGod ? "god." : cls.name.replace(/^The\s+/i, "");
  if (els.playerPassiveTip) {
    els.playerPassiveTip.textContent = isLitGod
      ? "god."
      : `${cls.passiveName}: ${cls.passiveDesc} | Reputation: ${repTitle}`;
  }
  els.playerAvatarBox.classList.toggle("av-literal-god", isLitGod);
  els.playerAvatarBox.classList.toggle("av-poisoned", !isLitGod && Boolean(p.statuses && p.statuses.poisoned > 0));
  els.playerAvatarBox.classList.toggle("av-embarrassed", !isLitGod && Boolean(p.statuses && p.statuses.embarrassed > 0));
  els.playerAvatarBox.classList.toggle("av-lowhp", !isLitGod && p.hp > 0 && p.hp <= p.maxHp * 0.3);
  els.playerAvatarFace.classList.toggle("is-god-crop", isLitGod);

  const desiredKey = isLitGod ? "literal_god" : cls.id;
  if (els.playerAvatarFace.dataset.clsId !== desiredKey) {
    els.playerAvatarFace.dataset.clsId = desiredKey;
    els.playerAvatarFace.textContent = isLitGod ? "☀️" : cls.emoji || "🤪";
    const portraitPath = isLitGod ? "webp/enemy_god.webp" : cls.portrait;
    if (portraitPath) {
      tryLoadOptionalArt(portraitPath, (url) => {
        if (els.playerAvatarFace.dataset.clsId === desiredKey) {
          els.playerAvatarFace.innerHTML = `<img src="${url}" alt="${isLitGod ? "god." : cls.name}" />`;
        }
      });
    }
  }
}

function render() {
  applyArenaTheme();
  const p = viewedPlayer();
  const handPlayer = displayedPlayer();
  if (!p || !handPlayer) return;

  hideFloatingCardTip();
  renderPlayerAvatar(p);
  updateBossHpBar(p);
  renderHistoryLog();

  const inNode = Boolean(
    state.pendingClassPick || state.pendingShop || state.pendingGunsmith || state.pendingCampfire || state.pendingEvent
  );
  const hideCombatUi = inNode || Boolean(state.pendingPath) || Boolean(state.onTitleScreen);
  els.enemiesRow.classList.toggle("hidden", hideCombatUi);
  els.arenaNode.classList.toggle("hidden", !inNode || Boolean(state.onTitleScreen));
  els.handScroll.classList.toggle("hidden", hideCombatUi);
  els.endTurnBtn.classList.toggle("hidden", hideCombatUi);

  const escBar = document.getElementById("merchant-escape-bar");
  if (escBar) {
    const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
    const inMerch =
      Boolean(state.isMerchantFight || state.isGunsmithFight) &&
      !state.gameOver &&
      !state.busy &&
      Array.isArray(state.merchantParticipants) &&
      state.merchantParticipants.includes(myIdx) &&
      p.hp > 0;
    escBar.classList.toggle("hidden", !inMerch);
    if (inMerch) {
      escBar.innerHTML = "";
      const hasSmoke = p.hand.some((c) => ["smoke_grenade", "flashbang", "fire_extinguisher"].includes(c.id));
      const doEsc = (method) => {
        if (net.mode === "client") sendClientAction({ action: "merchantEscape", method });
        else applyMerchantEscape(myIdx, method);
      };
      const lbl = document.createElement("span");
      lbl.textContent = "ESCAPE:";
      escBar.appendChild(lbl);
      const bRun = document.createElement("button");
      bRun.className = "dev-mini-btn";
      bRun.textContent = "Sprint (55% / 100% stunned)";
      bRun.disabled = !isMyTurn();
      bRun.onclick = () => doEsc("run");
      const bBribe = document.createElement("button");
      bBribe.className = "dev-mini-btn dev-btn-blue";
      bBribe.textContent = "Toss 40$ Decoy";
      bBribe.disabled = !isMyTurn() || p.bux < 40;
      bBribe.onclick = () => doEsc("bribe");
      const bTalk = document.createElement("button");
      bTalk.className = "dev-mini-btn dev-btn-green";
      bTalk.textContent = p.classId === "scammer" ? "Smooth-Talk (70%)" : "Smooth-Talk (40%)";
      bTalk.disabled = !isMyTurn();
      bTalk.onclick = () => doEsc("talk");
      escBar.appendChild(bRun);
      escBar.appendChild(bBribe);
      escBar.appendChild(bTalk);
      if (hasSmoke) {
        const bSmoke = document.createElement("button");
        bSmoke.className = "dev-mini-btn dev-btn-muted";
        bSmoke.textContent = "Smoke Out (100%)";
        bSmoke.disabled = !isMyTurn();
        bSmoke.onclick = () => doEsc("smoke");
        escBar.appendChild(bSmoke);
      }
    }
  }

  if (els.mapBtn) {
    const canShowMap = Boolean(state.stageMap) && !state.pendingClassPick && !state.onTitleScreen;
    els.mapBtn.classList.toggle("hidden", !canShowMap);
    const needsPick = Boolean(state.pendingPath);
    els.mapBtn.classList.toggle("map-btn-alert", needsPick && state.mapMinimized);
    els.mapBtn.textContent = needsPick && state.mapMinimized ? "MAP (!)" : "MAP";
  }

  if (els.menuTitleBtn) {
    els.menuTitleBtn.disabled = net.mode !== "solo";
  }

  if (!hideCombatUi) renderEnemies();
  renderRelicsBar();
  renderPartyBar();
  updateReconnectBtn();
  if (typeof updateDevButtonVisibility === "function") updateDevButtonVisibility();

  els.waveNum.textContent = state.wave;

  if (net.mode === "solo") {
    els.onlineBtn.textContent = "ONLINE";
    els.onlineBtn.classList.remove("connected");
  } else {
    els.onlineBtn.textContent = `ROOM ${net.roomCode}`;
    els.onlineBtn.classList.add("connected");
  }

  const myTurnNow = isMyTurn();
  const curTurnPlayer = activePlayer();
  els.endTurnBtn.disabled = !myTurnNow;
  els.endTurnBtn.textContent = myTurnNow || net.mode === "solo" ? "END TURN" : `WAIT (${curTurnPlayer ? curTurnPlayer.name : "..."})`;

  const hpPct = Math.max(0, (p.hp / Math.max(1, p.maxHp)) * 100);
  const maxE = getEffectiveMaxEnergy(p);
  els.playerHpFill.style.width = `${hpPct}%`;
  els.playerHpText.textContent = `${fmtBigNum(p.hp)}/${fmtBigNum(p.maxHp)}`;
  els.playerHpText.title = `${p.hp.toLocaleString()} / ${p.maxHp.toLocaleString()}`;
  els.playerBlock.textContent = fmtBigNum(p.block);
  els.playerBlock.title = p.block.toLocaleString();
  els.playerBux.textContent = fmtBigNum(p.bux);
  els.playerBux.title = p.bux.toLocaleString();

  els.playerStatuses.innerHTML = "";
  els.playerStatuses.appendChild(buildStatusTags(p.statuses, { fightPowers: p.fightPowers }));

  els.drawCount.textContent = fmtBigNum(p.drawPile.length);
  els.discardCount.textContent = fmtBigNum(p.discardPile.length);
  els.deckCount.textContent = fmtBigNum(p.masterDeck.length + (p.hasGun ? 1 : 0));
  els.energyNum.textContent = fmtBigNum(p.energy);
  els.energyNum.title = p.energy.toLocaleString();
  els.maxEnergyNum.textContent = fmtBigNum(maxE);
  els.maxEnergyNum.title = maxE.toLocaleString();
  const handSizeEl = document.getElementById("hand-size-text");
  if (handSizeEl) {
    const slotsUsed = getHandSlotsUsed(p);
    handSizeEl.textContent = `${slotsUsed}/${getMaxHandSize(p)}`;
    handSizeEl.title = `${p.hand.length} card(s) using ${slotsUsed}/${getMaxHandSize(p)} hand slots (guns use 2 unless grip-upgraded)`;
  }

  const merchBar = document.getElementById("merchant-choice-bar");
  if (merchBar) {
    const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
    const showMerchBar =
      net.mode !== "solo" &&
      Boolean(state.isMerchantFight || state.isGunsmithFight) &&
      Array.isArray(state.merchantParticipants) &&
      !state.merchantParticipants.includes(myIdx) &&
      p.hp > 0 &&
      !p.disconnected &&
      !state.gameOver;
    merchBar.classList.toggle("hidden", !showMerchBar);
    if (showMerchBar) {
      const isSpec = Boolean(state.merchantSpectators && state.merchantSpectators[myIdx]);
      merchBar.innerHTML = "";
      const txt = document.createElement("span");
      txt.textContent = isSpec
        ? "Spectating the Merchant fight!"
        : "Teammate punched THE COLES MERCHANT!";
      merchBar.appendChild(txt);

      const joinBtn = document.createElement("button");
      joinBtn.className = "dev-mini-btn dev-btn-red";
      joinBtn.textContent = isSpec ? "JUMP IN 🔫" : "JOIN FIGHT 🔫";
      joinBtn.onclick = () => {
        if (net.mode === "client") sendClientAction({ action: "merchantJoin" });
        else applyMerchantJoin(myIdx);
      };
      merchBar.appendChild(joinBtn);

      if (!isSpec) {
        const specBtn = document.createElement("button");
        specBtn.className = "dev-mini-btn dev-btn-muted";
        specBtn.textContent = "SPECTATE 👀";
        specBtn.onclick = () => {
          if (net.mode === "client") sendClientAction({ action: "merchantSpectate" });
          else applyMerchantSpectate(myIdx);
        };
        merchBar.appendChild(specBtn);
      }
    }
  }

  if (!hideCombatUi) {
    els.hand.classList.toggle("not-my-turn", !myTurnNow && net.mode !== "solo");
    const count = handPlayer.hand.length;
    const availW = Math.max(320, (els.handScroll.clientWidth || window.innerWidth) - 48);
    const cardW = 158;
    const idealGap = count <= 1 ? 14 : Math.floor((availW - cardW) / (count - 1)) - cardW;
    const handGap = Math.min(14, Math.max(-124, idealGap));
    els.hand.style.setProperty("--hand-gap", `${handGap}px`);
    const mid = (count - 1) / 2;
    const tiltStep = count <= 5 ? 2.1 : Math.max(0.45, 7 / count);
    const ownerIdx = displayedPlayerIdx();
    const watchingOther = net.mode !== "solo" && ownerIdx !== net.myPlayerIdx;
    const notTurnNow = !isMyTurn();
    const existingByUid = new Map();
    Array.from(els.hand.children).forEach((ch) => {
      if (ch.dataset && ch.dataset.cardUid) existingByUid.set(ch.dataset.cardUid, ch);
    });
    const desiredEls = [];
    const gunsList = ensurePlayerGuns(handPlayer);
    const targetNow = getTargetEnemy();

    handPlayer.hand.forEach((cardObj, idx) => {
      const dist = idx - mid;
      const tiltDeg = dist * tiltStep;
      const arcY = Math.round(Math.min(22, dist * dist * (count <= 6 ? 2.4 : 0.9)));
      const def = CARD_LIBRARY[cardObj.id];
      const imgPath = def.getImage ? def.getImage(handPlayer, cardObj) : def.image;
      const webpKey = imgPath ? toWebpPath(imgPath) : "";
      const cardGun = (cardObj.id === "gun" || cardObj.id === "gun_mag") ? getGunForCard(handPlayer, cardObj) : null;
      const gunKey = cardGun
        ? `${cardGun.id}|${cardGun.grip ? 1 : 0}|${cardGun.hasMag ? 1 : 0}|${cardGun.bullets}|${cardGun.magNormal}|${cardGun.magBlue}|${cardGun.bulletDmgTier || 0}|${(cardGun.bluePositions || []).join(",")}`
        : "";
      const uidKey = String(cardObj.uid);
      const prevEl = existingByUid.get(uidKey);

      if (
        prevEl &&
        prevEl._boundWebpKey === webpKey &&
        prevEl._boundLevel === (cardObj.level || 1) &&
        prevEl._boundOwnerIdx === ownerIdx &&
        prevEl._boundGunKey === gunKey
      ) {
        prevEl.style.setProperty("--tilt", `${tiltDeg}deg`);
        prevEl.style.setProperty("--arc-y", `${arcY}px`);
        prevEl.dataset.handIdx = String(idx);
        prevEl._cardObj = cardObj;
        prevEl._ownerRef = handPlayer;

        const cost = getEffectiveCardCost(handPlayer, cardObj);
        const cantAfford = handPlayer.energy < cost;
        const gunSpent = cardObj.id === "gun" && cardGun && cardGun.firedThisTurn && !hasRelic(handPlayer, "instaloader") && !hasRelic(handPlayer, "dual_wield_god");
        const ammoBlocked =
          (cardObj.id === "gun_ammo" || cardObj.id === "gun_ammo_blue") &&
          (gunsList.length === 0 ||
            !gunsList.some((g) => {
              const isBlue = cardObj.id === "gun_ammo_blue";
              if (g.hasMag) return isBlue ? g.magBlue < g.maxBlue : g.magNormal < g.maxBullets;
              if (isBlue) return g.bluePositions.length < g.maxBlue && g.bullets < 6;
              return g.bullets < 6;
            }));

        prevEl.classList.toggle("not-your-turn", notTurnNow);
        prevEl.classList.toggle("unplayable", !notTurnNow && (cantAfford || gunSpent || ammoBlocked));
        prevEl.classList.toggle("playable", !notTurnNow && !(cantAfford || gunSpent || ammoBlocked) && !watchingOther);
        prevEl.classList.toggle("view-only", watchingOther);
        prevEl.classList.toggle("is-god-card", isLiteralGodPlayer(handPlayer));

        const floatCost = prevEl.querySelector(".card-cost-float");
        if (floatCost) {
          floatCost.textContent = cost;
          floatCost.classList.toggle("cost-free", cost < def.cost);
        }

        const badgeStrip = prevEl.querySelector(".card-mini-badges");
        if (badgeStrip) {
          const miniBadges = buildCardBadges(cardObj, handPlayer, false);
          const bKey = miniBadges.map((b) => `${b.cls}:${b.text}`).join("|");
          if (badgeStrip.dataset.bKey !== bKey) {
            badgeStrip.dataset.bKey = bKey;
            badgeStrip.innerHTML = "";
            miniBadges.forEach((b) => {
              const pill = document.createElement("span");
              pill.className = `cmb-pill ${b.cls}`;
              pill.textContent = b.text;
              badgeStrip.appendChild(pill);
            });
          }
        }

        const throwBtn = prevEl.querySelector(".throw-gun-btn");
        if (throwBtn && !watchingOther) {
          throwBtn.textContent = `throw gun (${previewAtk(handPlayer, 3, targetNow, false).val} dmg)`;
          throwBtn.onclick = (e) => throwGun(idx, e);
        }

        if (!watchingOther) {
          prevEl.onclick = (e) => playCard(idx, e);
          prevEl.onmouseenter = () => {
            emitHover({ scope: "hand", cardId: cardObj.id, level: cardObj.level || 1, index: idx });
            previewHoverTarget(cardObj, handPlayer);
            onHoverCardReaction(cardObj, handPlayer);
          };
          prevEl.onmouseleave = () => {
            emitHover(null);
            previewHoverTarget(null, null);
          };
        }
        desiredEls.push(prevEl);
      } else {
        const fresh = buildCardElement(cardObj, idx, false, tiltDeg, handPlayer, arcY);
        fresh.dataset.cardUid = uidKey;
        fresh._boundWebpKey = webpKey;
        fresh._boundLevel = cardObj.level || 1;
        fresh._boundOwnerIdx = ownerIdx;
        fresh._boundGunKey = gunKey;
        desiredEls.push(fresh);
      }
    });

    const desiredSet = new Set(desiredEls);
    Array.from(els.hand.children).forEach((ch) => {
      if (!desiredSet.has(ch)) ch.remove();
    });
    desiredEls.forEach((el, idx) => {
      if (els.hand.children[idx] !== el) {
        els.hand.insertBefore(el, els.hand.children[idx] || null);
      }
    });
    refreshHandCardTexts();
  }

  renderRemoteHovers();
}

window.addEventListener("resize", () => {
  hideFloatingCardTip();
  if (state.players.length > 0 && !state.onTitleScreen) render();
  if (els.mapOverlay && !els.mapOverlay.classList.contains("hidden") && typeof renderMapOverlay === "function") {
    renderMapOverlay();
  }
});

window.addEventListener("scroll", hideFloatingCardTip, true);

window.addEventListener("click", (e) => {
  if (els.hudMenuPop && !els.hudMenuPop.classList.contains("hidden")) {
    const wrap = els.hudMenuBtn ? els.hudMenuBtn.closest(".hud-menu-wrap") : null;
    if (wrap && !wrap.contains(e.target)) closeHudMenu();
  }
});

window.addEventListener("contextmenu", (e) => {
  const tag = e.target && e.target.tagName ? e.target.tagName : "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  e.preventDefault();

  let scope = "game";
  if (els.mapOverlay && !els.mapOverlay.classList.contains("hidden")) {
    const mapBox = els.mapOverlay.querySelector(".map-overlay-box");
    if (mapBox && mapBox.contains(e.target)) scope = "map";
  } else if (els.modalOverlay && !els.modalOverlay.classList.contains("hidden")) {
    const modBox = els.modalOverlay.querySelector(".modal-box");
    if (modBox && modBox.contains(e.target)) scope = "modal";
  }

  const container = getPingContainer(scope);
  if (!container) return;
  const rect = container.getBoundingClientRect();
  const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
  const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
  if (typeof sendPingMarker === "function") sendPingMarker(scope, rx, ry);
});

window.addEventListener("keydown", (e) => {
  const tag = document.activeElement ? document.activeElement.tagName : "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;

  if (e.key === "F9" && typeof isErrorDev === "function" && isErrorDev()) {
    e.preventDefault();
    closeHudMenu();
    if (typeof isDevModalOpen === "function" && isDevModalOpen()) closeDevModal();
    else showDevModal();
    return;
  }

  if (e.key === "Escape") {
    closeHudMenu();
    if (typeof isDevModalOpen === "function" && isDevModalOpen()) {
      closeDevModal();
      return;
    }
    if (els.mapOverlay && !els.mapOverlay.classList.contains("hidden")) {
      if (state.pendingPath) state.mapMinimized = true;
      closeMapOverlay();
      render();
      return;
    }
    if (state.modalMode === "viewer" && !net.inLobby) {
      closeModal();
      return;
    }
  }

  if (typeof isDevModalOpen === "function" && isDevModalOpen()) return;

  if ((e.key === "c" || e.key === "C") && !state.pendingClassPick && !state.onTitleScreen && !net.inLobby) {
    e.preventDefault();
    if (typeof showStatsModal === "function") showStatsModal();
    return;
  }

  if ((e.key === "t" || e.key === "T") && !state.pendingClassPick && !state.onTitleScreen && !net.inLobby) {
    e.preventDefault();
    if (typeof showTauntModal === "function") showTauntModal();
    return;
  }

  if ((e.key === "m" || e.key === "M") && state.stageMap && !state.pendingClassPick && !state.onTitleScreen && !net.inLobby) {
    e.preventDefault();
    toggleMapOverlay();
    return;
  }

  if (state.modalMode || state.onTitleScreen) return;
  if (els.mapOverlay && !els.mapOverlay.classList.contains("hidden")) return;

  const inNode = Boolean(
    state.pendingClassPick || state.pendingPath || state.pendingShop || state.pendingGunsmith || state.pendingCampfire || state.pendingEvent
  );
  if (inNode) return;

  if (e.key === "Tab") {
    e.preventDefault();
    const aliveIdxs = state.enemies.map((en, i) => (en.hp > 0 ? i : -1)).filter((i) => i !== -1);
    if (aliveIdxs.length > 1) {
      state.targetEnemyIdx = aliveIdxs[(aliveIdxs.indexOf(state.targetEnemyIdx) + 1) % aliveIdxs.length];
      updateEnemyTargetClasses();
    }
    return;
  }

  if (e.key === "e" || e.key === "E" || e.key === " ") {
    if (isMyTurn()) {
      e.preventDefault();
      els.endTurnBtn.click();
    }
  }
});

els.endTurnBtn.onclick = () => {
  if (!isMyTurn()) return;
  playSfx("card", false);
  emitHover(null);
  previewHoverTarget(null, null);
  if (net.mode === "client") {
    sendClientAction({ action: "endTurn" });
    return;
  }
  finishPlayerTurn(false);
};

els.mapBtn.onclick = () => {
  playSfx("card", false);
  closeHudMenu();
  toggleMapOverlay();
};

if (els.hudMenuBtn) {
  els.hudMenuBtn.onclick = (e) => {
    e.stopPropagation();
    playSfx("card", false);
    if (els.hudMenuPop) els.hudMenuPop.classList.toggle("hidden");
  };
}

const statsBtnEl = document.getElementById("stats-btn");
if (statsBtnEl) {
  statsBtnEl.onclick = () => {
    playSfx("card", false);
    closeHudMenu();
    showStatsModal();
  };
}

const tauntBtnEl = document.getElementById("taunt-btn");
if (tauntBtnEl) {
  tauntBtnEl.onclick = () => {
    playSfx("card", false);
    showTauntModal();
  };
}

if (els.dexBtn) {
  els.dexBtn.onclick = () => {
    playSfx("card", false);
    closeHudMenu();
    showGoofdexModal("cards");
  };
}

if (els.menuTitleBtn) {
  els.menuTitleBtn.onclick = () => {
    if (net.mode !== "solo") return;
    playSfx("card", false);
    closeHudMenu();
    if (typeof autoSaveRun === "function") autoSaveRun(false);
    showTitleScreen();
  };
}

els.mapOverlay.onclick = (e) => {
  if (e.target === els.mapOverlay) {
    if (state.pendingPath) state.mapMinimized = true;
    closeMapOverlay();
    render();
  }
};

els.settingsBtn.onclick = () => {
  closeHudMenu();
  accountState.statusMsg = "";
  showSettingsModal();
};

els.devBtn.onclick = () => {
  closeHudMenu();
  showDevModal();
};

els.drawPileBtn.onclick = () => {
  playSfx("card", false);
  const p = viewedPlayer();
  showPileViewer(`${p.name} draw pile (${p.drawPile.length})`, "cards left to draw (shown sorted, not in draw order)", [...p.drawPile].sort((a, b) => a.id.localeCompare(b.id)));
};

els.discardPileBtn.onclick = () => {
  playSfx("card", false);
  const p = viewedPlayer();
  showPileViewer(`${p.name} discard pile (${p.discardPile.length})`, "cards waiting to be reshuffled back into draw", [...p.discardPile]);
};

els.deckBtn.onclick = () => {
  playSfx("card", false);
  const p = viewedPlayer();
  const fullDeck = p.hasGun ? [makeCard("gun", 1), ...p.masterDeck] : [...p.masterDeck];
  showPileViewer(`${p.name} full deck (${fullDeck.length})`, "every card currently in your run", fullDeck);
};

els.reconnectBtn.onclick = reconnectOnlineRoom;
els.onlineBtn.onclick = () => {
  closeHudMenu();
  net.statusMsg = "";
  showOnlineModal();
};
els.modalOverlay.onclick = (e) => {
  if (e.target === els.modalOverlay && state.modalMode === "viewer" && !net.inLobby) closeModal();
};

preloadAllArt();
bootGameWithSaves();