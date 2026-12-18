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
  isMerchantFight: false,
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
  if (num >= 1e12) return `${(num / 1e12).toFixed(1)}T`;
  if (num >= 1e9) return `${(num / 1e9).toFixed(1)}B`;
  if (num >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
  if (num >= 10000) return `${(num / 1e3).toFixed(1)}K`;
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
  const loader = new Image();
  activeLoaders.set(imgPath, loader);
  loader.decoding = "async";
  if (!countedAsBg) loader.fetchPriority = "high";

  const timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    loader.onload = null;
    loader.onerror = null;
    finishFail();
  }, 9000);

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
}

function pumpPreloadQueue() {
  const maxBg = 6;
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
  queueBgArt("webp/gun_0.webp");
  queueBgArt("webp/gun_1.webp");
  queueBgArt("webp/gun_1b1.webp");
  queueBgArt("webp/campfire.webp");
  queueBgArt("webp/event.webp");
  queueBgArt("webp/merchant.webp");
  queueBgArt("webp/fx_explosion.webp");
  queueBgArt("webp/bg_map.webp");
  queueBgArt("webp/bg_stage1.webp");
  Object.values(ENEMY_TYPES).forEach((e) => {
    if (!e.bossOnly && !["binchicken", "landlord", "cryptobro", "emu"].includes(e.id)) {
      queueBgArt(e.image);
    }
  });
  Object.values(CARD_LIBRARY).forEach((def) => {
    if (def.image) queueBgArt(def.image);
  });
  setTimeout(pumpPreloadQueue, 400);
}

function applyArenaTheme() {
  const body = document.body;
  body.classList.remove("theme-act1", "theme-act2", "theme-act3", "theme-act4", "theme-shop", "theme-campfire", "theme-event");
  const act = getActInfo(state.wave);

  let bgPath = act.bgImage;
  let themeCls = act.themeClass;

  if (state.onTitleScreen) {
    themeCls = "theme-act1";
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
  if (els.waveCorner) {
    els.waveCorner.classList.toggle("hidden", Boolean(state.onTitleScreen || state.pendingClassPick));
  }
  if (els.waveActTag) {
    els.waveActTag.textContent = state.isMerchantFight ? "COLES BOSS FIGHT" : `ACT ${act.act} • ${act.name}`;
  }

  body.style.removeProperty("--stage-bg-img");
  body.classList.remove("has-stage-bg");
  if (bgPath) {
    loadArt(bgPath, (url) => {
      if (document.body.classList.contains(themeCls)) {
        body.style.setProperty("--stage-bg-img", `url("${url}")`);
        body.classList.add("has-stage-bg");
      }
    });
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
  "bunnings_snag"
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
  if ((rep.merchantKills || 0) >= 1) return "MERCHANT SLAYER";
  if (isPlayerBossBarEligible(pl)) return "WALKING BOSS";
  if ((state.wave || 1) >= 22) return "ENDLESS LEGEND";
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
  const key = `${state.chatLog.length}|${first ? first._hid || first.text : ""}|${last ? last._hid || last.text : ""}`;
  if (list.dataset.renderKey === key) return;
  list.dataset.renderKey = key;

  const userHovering = box.matches(":hover");
  list.innerHTML = "";
  const pRef = viewedPlayer() || state.players[0];

  state.chatLog.forEach((entry) => {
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

    if (entry.cardId && CARD_LIBRARY[entry.cardId]) {
      const def = CARD_LIBRARY[entry.cardId];
      icon.textContent = def.fallbackEmoji || "🃏";
      const imgPath = def.getImage && pRef ? def.getImage(pRef) : def.image;
      if (imgPath) {
        loadArt(imgPath, (url) => {
          if (icon.isConnected) icon.innerHTML = `<img src="${url}" alt="${def.name}" />`;
        });
      }
    } else if (entry.enemyType && ENEMY_TYPES[entry.enemyType]) {
      const et = ENEMY_TYPES[entry.enemyType];
      icon.textContent = et.emoji || "💀";
      loadArt(
        et.image,
        (url) => {
          if (icon.isConnected) icon.innerHTML = `<img src="${url}" alt="${et.name || et.id}" />`;
        },
        false,
        () => {
          if (et.fallbackImage) {
            loadArt(et.fallbackImage, (url) => {
              if (icon.isConnected) icon.innerHTML = `<img src="${url}" alt="${et.name || et.id}" />`;
            });
          }
        }
      );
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
    !state.pendingCampfire &&
    !state.pendingEvent &&
    livingEnemies().length > 0;
  if (!inBattle) return;

  playSfx("vine_boom", false);
  showBanner(`${bossP.name.toUpperCase()} IS A BOSS!!`, "banner-bang", false);
  if (net.mode === "client") return;
  livingEnemies().forEach((en) => {
    setEnemyDialog(
      en,
      [...EXTRA_DIALOGUE.gameplayEvents.bossBarActivated, ...REPUTATION_REACTIONS.bossHp],
      true,
      getDialogueCtx(bossP, en),
      true
    );
  });
}

function updateBossHpBar(viewedP) {
  const bossEl = document.getElementById("player-boss-hp");
  const enemyBossEl = document.getElementById("enemy-boss-hp");
  const hudHp = document.getElementById("hud-hp-box");
  const inNode = Boolean(
    state.onTitleScreen || state.pendingClassPick || state.pendingPath || state.pendingShop || state.pendingCampfire || state.pendingEvent
  );

  const bossP = !state.onTitleScreen && !state.pendingClassPick ? getGlobalBossBarPlayer() : null;
  const moveMineUp = Boolean(bossP && viewedP && bossP === viewedP);

  const merchBoss = !inNode ? state.enemies.find((e) => e.hp > 0 && e.typeId === "boss_merchant") : null;

  if (hudHp) hudHp.classList.toggle("hidden", moveMineUp);

  if (bossEl) {
    bossEl.classList.toggle("hidden", !bossP);
    if (bossP) {
      const titleEl = document.getElementById("pbh-title");
      const fillEl = document.getElementById("pbh-fill");
      const textEl = document.getElementById("pbh-text");
      const blkEl = document.getElementById("pbh-blk");
      const cls = CLASS_LIBRARY[bossP.classId || "goofball"] || CLASS_LIBRARY.goofball;
      const repTitle = getPlayerRepTitle(bossP);
      if (titleEl) titleEl.textContent = `${bossP.name.toUpperCase()}, ${cls.name.toUpperCase()} • ${repTitle}`;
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
      const blueTag = merchBoss.gunBluePos > 0 ? " BLUE!" : "";
      if (eTitle) eTitle.textContent = `THE COLES MERCHANT • LV ${merchBoss.level || 1} • GUN [${merchBoss.gunBullets || 0}/6${blueTag}] • ∞ AMMO`;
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
  const lines = ENEMY_REACTIONS.relicComments[relicId];
  if (!lines || Math.random() > reactChance) return;
  const alive = livingEnemies().filter((e) => e.statuses.stunned <= 0);
  if (alive.length === 0) return;
  const speaker = pickNextSpeaker(alive);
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

  return {
    player: names.player,
    ally: names.ally,
    rep: getPlayerRepTitle(pl),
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
    actName: actInfo.name || "2AM CARPARK",
    vc: enemy ? getEnemyVariants(enemy).length : 0,
    ehp: enemy ? enemy.hp : 0,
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
  if (updateDom) {
    broadcastEnemyDialogUpdate(enemy, logEntry);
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
  if (!force && (hasMajorThreatInHand(p) || mem.alliesKilled > 0 || mem.maxSingleHit >= 20) && Math.random() < 0.72) {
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

  if ((rep.merchantKills || 0) >= 1 && REPUTATION_REACTIONS.merchantSlayer) pushOpt("rep_merchslayer", REPUTATION_REACTIONS.merchantSlayer, 11.4);
  if (isPlayerBossBarEligible(p)) pushOpt("rep_bosshp", REPUTATION_REACTIONS.bossHp, 11.2);
  if ((state.wave || 1) >= 22 && REPUTATION_REACTIONS.endlessLegend) pushOpt("rep_endless", REPUTATION_REACTIONS.endlessLegend, 9.4);
  if ((rep.bossesKilled || 0) >= 1) pushOpt("rep_bossslayer", REPUTATION_REACTIONS.bossSlayer, 9.2);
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
    const actNum = Math.min(4, Math.max(1, getActInfo(state.wave || 1).act));
    pushOpt("act_" + actNum, ENEMY_REACTIONS.actComments["act" + actNum], 4.2);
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
  setEnemyDialog(speaker, ENEMY_REACTIONS.throwGunHover, true, getDialogueCtx(displayedPlayer(), speaker), false);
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
  setEnemyDialog(speaker, ENEMY_REACTIONS.endTurnHover, true, getDialogueCtx(displayedPlayer(), speaker), false);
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

    if (Math.random() < 0.22 && tryTriggerEnemyBeef(false)) return;

    const candidates = livingEnemies().filter((e) => e.statuses.stunned <= 0);
    if (candidates.length === 0) return;
    const enemy = pickNextSpeaker(candidates);
    const p = displayedPlayer();
    const ctx = getDialogueCtx(p, enemy);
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
  const beefTriggered = !hasMajorThreatInHand(p0) && Math.random() < 0.28 ? tryTriggerEnemyBeef(false) : false;

  const claimedTopics = new Set();
  aliveE.forEach((enemy, i) => {
    if (beefTriggered && i < 2) return;
    const p = aliveP[i % aliveP.length];
    const ctx = getDialogueCtx(p, enemy);
    if (enemy.typeId === "boss_merchant") {
      setEnemyDialog(enemy, ENEMY_TYPES.boss_merchant.introLines, false, ctx, true);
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
    ["slap", "punch", "stick", "stone", "baton", "brick", "crowbar", "matchstick", "slipper", "pocket_lint", "taser", "poison", "biohazard", "curse_of_ra", "onion", "oilrina", "bald", "bribe", "polycule", "fake_bill", "snatch", "gun"].includes(cardObj.id)
  );
  const biasedPool = alive.filter((e) => (ENEMY_CARD_BIAS[e.typeId] || []).includes(cardObj.id) || ENEMY_REACTIONS.enemySpecificCard[e.typeId]?.[cardObj.id]);
  const speaker = isSingleTargetHover
    ? targeted
    : pickNextSpeaker(biasedPool.length > 0 && Math.random() < 0.65 ? biasedPool : alive);
  const hoverKey = getKeyFor(speaker);
  const lines =
    ENEMY_REACTIONS.enemySpecificCard[speaker.typeId]?.[cardObj.id] ||
    ENEMY_REACTIONS.cardHover[hoverKey] ||
    ENEMY_REACTIONS.bigHand[hoverKey];
  if (!lines) return;

  tagHoverContext(speaker, hoverKey);
  setEnemyDialog(speaker, lines, true, getDialogueCtx(p, speaker), false);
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
      ["slap", "punch", "stick", "stone", "baton", "brick", "crowbar", "matchstick", "slipper", "pocket_lint", "taser", "poison", "biohazard", "curse_of_ra", "onion", "oilrina", "bald", "bribe", "polycule", "fake_bill", "snatch"].includes(cardId)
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

  const specific = ENEMY_REACTIONS.enemySpecificCard[speaker.typeId]?.[cardId];
  if (specific) {
    setEnemyDialog(speaker, specific, false, ctx, true);
    return;
  }

  const lines = ENEMY_REACTIONS.cardPlayed[cardId];
  if (!lines) return;
  setEnemyDialog(speaker, lines, false, ctx, true);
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
    if (wasSlapKill && ENEMY_REACTIONS.slapKillWitness) {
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
      <strong>${def.name}${plus} &rarr; +${lvl}</strong>
      <div class="tip-upg-now"><span>Now:</span> ${nowDesc}</div>
      <div class="tip-upg-next"><span>After +1:</span> ${nextDesc}</div>
    `;
  } else {
    const descHtml = getCardDesc(cardObj, playerRef, true, true);
    els.floatingCardTip.innerHTML = `<strong>${def.name}${plus}</strong><div>${descHtml}</div>`;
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
  return state.activePlayerIdx === net.myPlayerIdx;
}

function livingPlayers() {
  return state.players.filter((p) => p.hp > 0 && !p.disconnected);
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
  return hasRelic(p, "rubber_gloves") || hasRelic(p, "god_mode") || Boolean(p && p.fightPowers && p.fightPowers.tinfoilHat > 0);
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
  base += getPartyThreatBonus();
  return Math.max(1, base + (Math.random() < 0.2 ? 1 : 0));
}

function rollEnemyVariants(fightNum, nodeType) {
  if (nodeType === "boss") return [];
  const threat = getPartyThreatBonus();
  const pool = ["angry", "beefy", "greasy", "rich", "tiny", "toxic"];
  const picked = [];
  const firstChance = Math.min(0.85, (fightNum === 1 ? 0.35 : 0.5) + threat * 0.08);
  if (Math.random() < firstChance) {
    picked.push(randomFrom(pool));
    const secondChance = Math.min(0.55, (nodeType === "elite" ? 0.35 : fightNum >= 4 ? 0.22 : 0.08) + threat * 0.06);
    if (Math.random() < secondChance) {
      const rest = pool.filter((v) => !picked.includes(v) && !(picked.includes("beefy") && v === "tiny") && !(picked.includes("tiny") && v === "beefy"));
      if (rest.length > 0) picked.push(randomFrom(rest));
      if (fightNum >= 8 && Math.random() < 0.14) {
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
  const level = isMerchant
    ? Math.max(1, 1 + Math.floor(Math.max(0, fightNum - 1) / 3) + getPartyThreatBonus())
    : rollEnemyLevel(fightNum, nodeType);
  const variants = isMerchant
    ? []
    : Array.isArray(forcedVariants)
    ? forcedVariants.filter((v) => v && v !== "normal" && ENEMY_VARIANTS[v])
    : rollEnemyVariants(fightNum, nodeType);

  let hpMult = 1;
  let varBlock = 0;
  let varAnnoy = 0;
  let varOil = 0;
  let varAtkBonus = 0;
  variants.forEach((vk) => {
    const vd = ENEMY_VARIANTS[vk];
    if (!vd) return;
    hpMult *= vd.hpMult;
    varBlock += vd.startBlock;
    varAnnoy += vd.startAnnoyed;
    varOil += vd.startOiled;
    varAtkBonus += vd.attacksBonus;
  });
  hpMult = Math.max(0.5, hpMult);

  const playerCount = Math.max(1, livingPlayers().length || state.players.length);
  let hp;
  let startBlk;
  if (isMerchant) {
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
    hasMerchantGun: isMerchant,
    gunBullets: isMerchant ? 2 : 0,
    gunBluePos: 0,
    variantId: variants[0] || "normal",
    variants,
    level,
    rank: isMerchant ? "boss" : nodeType,
    hp,
    maxHp: hp,
    block: startBlk,
    evade: tmpl.startEvade || 0,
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
      poisoned: 0,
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
  const dmg = move.isTaxBill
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
  const totalPlayers = livingPlayers().length || 1;
  const times = enemy.attacksPerPlayer * totalPlayers;
  const xTag = times > 1 ? ` x${times}` : "";

  if (move.merchantReload) {
    const blkGain = 15 + (enemy.level - 1) * 5;
    enemy.intentText = `∞ AMMO RELOAD (+2, +${blkGain} BLK)`;
  } else if (move.merchantShoot) {
    const b = enemy.gunBullets || 0;
    const blueTag = enemy.gunBluePos > 0 ? " BLUE!" : "";
    const shown = (dmg + bonus) * mult;
    enemy.intentText = `REVOLVER [${b}/6${blueTag}]: ${shown}${xTag}`;
  } else if (move.isTaxBill) {
    enemy.intentText = `${move.label}${mult > 1 ? " [2X]" : ""}${xTag}`;
  } else {
    const shown = (dmg + bonus) * mult;
    enemy.intentText = `${move.label}: ${shown}${xTag}`;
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
  if (vote !== "spare" && vote !== "fight") return;
  state.pendingSurrender.votes[playerIdx] = vote;
  playSfx("card");
  checkSurrenderComplete();
}

function checkSurrenderComplete() {
  if (!state.pendingSurrender) return;
  const connected = activeConnectedPlayers();
  const allVoted = connected.every((pl) => state.pendingSurrender.votes[state.players.indexOf(pl)] !== undefined);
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
  const tier12 = [...tier1, ...tier2];
  const list = [];
  const f = Math.max(1, state.fightsWon + 1);

  if (nodeType === "boss") {
    const bossOrder = ["boss_megagoose", "boss_manager", "boss_irs"];
    const actIdx = Math.max(0, Math.floor((waveNum - 1) / 7));
    const mainBoss = bossOrder[actIdx % bossOrder.length];
    list.push(createEnemy(mainBoss, 0, f, "boss"));
    if (waveNum >= 28) list.push(createEnemy(randomFrom(tier1), 1, f, "fight"));
    return list;
  }

  if (nodeType === "elite") {
    const elitePick = f <= 2 ? randomFrom(tier2) : randomFrom([...tier2, ...tier3]);
    list.push(createEnemy(elitePick, 0, f, "elite"));
    if (f >= 5) list.push(createEnemy(randomFrom(tier1), 1, f, "fight"));
    return list;
  }

  if (f === 1) {
    list.push(createEnemy(randomFrom(tier1), 0, f, "fight"));
  } else if (f === 2) {
    if (Math.random() < 0.35) {
      list.push(createEnemy(randomFrom(tier2), 0, f, "fight"));
    } else {
      list.push(createEnemy(randomFrom(tier1), 0, f, "fight"));
      if (Math.random() < 0.5) list.push(createEnemy(randomFrom(tier1), 1, f, "fight"));
    }
  } else if (f === 3) {
    list.push(createEnemy(randomFrom(tier12), 0, f, "fight"));
    list.push(createEnemy(randomFrom(tier1), 1, f, "fight"));
  } else {
    const count = f >= 7 && Math.random() < 0.4 ? 3 : 2;
    let t3Count = 0;
    const maxT3 = f >= 10 ? 2 : 1;

    for (let i = 0; i < count; i++) {
      let pick;
      if (t3Count < maxT3 && Math.random() < 0.26) {
        pick = randomFrom(tier3);
        t3Count += 1;
      } else if (t3Count > 0 && f < 8) {
        pick = randomFrom(tier1);
      } else {
        pick = randomFrom(tier12);
      }
      list.push(createEnemy(pick, i, f, "fight"));
    }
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
  state.isMerchantFight = false;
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
  state.busy = false;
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
    if (hasRelic(p, "loaded_dice") && p.hasGun && p.gunBullets < 6) {
      p.gunBullets = Math.min(6, p.gunBullets + 1);
      triggeredStartRelics.push("loaded_dice");
    }
    p.drawPile = shuffle(p.masterDeck.map((c) => makeCard(c.id, c.level)));
    p.discardPile = [];
    p.hand = p.hasGun ? [makeCard("gun", 1)] : [];
    if (p.hp > 0 && hasRelic(p, "onion_ring")) {
      p.hand.push(makeCard("onion", 1));
      triggeredStartRelics.push("onion_ring");
    }
    if (p.hp > 0 && hasRelic(p, "air_superiority")) {
      p.hand.push(makeCard("fighter_jet", 1));
      triggeredStartRelics.push("air_superiority");
    }
    if (p.hp > 0) drawCards(p, Math.max(0, getDrawTarget(p) - p.hand.length));
    if (p.hp > 0 && hasRelic(p, "duct_tape_roll")) {
      const nonGun = p.hand.filter((c) => c.id !== "gun");
      if (nonGun.length > 0) randomFrom(nonGun).level += 1;
      triggeredStartRelics.push("duct_tape_roll");
    }
    if (p.hp > 0 && hasRelic(p, "pocket_sand")) {
      p.block += 6;
      recordSupportEvent(p.name, p.name, "self", "BLK", "Pocket Sand", 6);
      const aliveE = livingEnemies();
      if (aliveE.length > 0) randomFrom(aliveE).statuses.poisoned += 2 + (hasRelic(p, "toxic_barrel") ? 1 : 0);
      triggeredStartRelics.push("pocket_sand");
    }
    if (hasRelic(p, "oily_rags")) {
      state.enemies.forEach((e) => { e.statuses.oiled += 1; });
      triggeredStartRelics.push("oily_rags");
    }
  });

  if (anyScammer) {
    state.enemies.forEach((e) => {
      e.statuses.annoyed += 1;
      if (e.statuses.annoyedAtk === 0) e.statuses.annoyedAtk = 1;
      rollEnemyMoves(e);
    });
  }

  applyEnvironmentalIntro();
  if (triggeredStartRelics.length > 0 && !opts.isMerchantFight) {
    recordRelicTrigger(randomFrom(triggeredStartRelics), state.players[0], 0.85);
  }

  const firstAlive = state.players.findIndex((p) => p.hp > 0 && !p.disconnected);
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
  return p.baseMaxEnergy + p.fightMaxEnergyBonus + (hasRelic(p, "espresso") ? 1 : 0) + (hasRelic(p, "air_superiority") ? 3 : 0);
}

function getDrawTarget(p) {
  return hasRelic(p, "extra_pocket") ? 6 : 5;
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
    p.statuses.embarrassed = isImmuneToControl(p) ? 0 : 1;
  } else {
    p.statuses.embarrassed = 0;
  }
  p.cardsPlayedThisTurn = 0;

  if (hasRelic(p, "cardboard_box")) {
    p.block += 2;
    recordSupportEvent(p.name, p.name, "self", "BLK", "Cardboard Armor", 2);
    recordRelicTrigger("cardboard_box", p, 0.25);
  }
  if (hasRelic(p, "infinite_money")) {
    p.bux += 100;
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

  if (hasRelic(p, "instaloader") && p.hand.length < 12) {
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
  for (let i = 0; i < count; i++) {
    if (p.hand.length >= 12) break;
    if (p.drawPile.length === 0) {
      if (p.discardPile.length === 0) break;
      p.drawPile = shuffle(p.discardPile);
      p.discardPile = [];
    }
    const card = p.drawPile.pop();
    p.hand.push(card);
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
  if (hasRelic(p, "brass_knuckles")) dmg += 2;
  if (p.fightPowers && p.fightPowers.pyramidScheme > 0) dmg += p.fightPowers.pyramidScheme;
  if (p.statuses.embarrassed > 0) {
    if (p.classId === "drunkard") dmg += 3;
    else dmg -= 1;
  }
  return Math.max(0, dmg);
}

function computePlayerBlockGain(p, baseBlk) {
  let blk = baseBlk;
  if (p.statuses.embarrassed > 0) blk -= 1;
  return Math.max(0, blk);
}

function healPlayer(p, amount, healer = null, cardName = null) {
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + amount);
  const gained = p.hp - before;
  if (amount > 0 && cardName && (healer || p)) {
    recordWaveHealEvent(healer || p, p, cardName, amount);
  }
  if (
    amount > 0 &&
    p.fightPowers &&
    p.fightPowers.bunningsSnag > 0 &&
    !state.pendingShop &&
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
  if (!ignoreBlock && enemy.statuses.oiled > 0 && dmg > 0) {
    if (attacker && hasRelic(attacker, "greasy_pan")) {
      dmg += 4;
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
  enemy.hp = Math.max(0, enemy.hp - dmg);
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
    enemy.hp = Math.max(0, enemy.hp - 2);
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
    const mode = classifyEnemyHelpReaction(p, enemy, isTroll);
    const pool =
      mode === "troll"
        ? ENEMY_REACTIONS.enemyHelpedTroll
        : mode === "food"
        ? ENEMY_REACTIONS.enemyHelpedFood
        : ENEMY_REACTIONS.enemyHelpedStupid;
    setEnemyDialog(enemy, pool, false, getDialogueCtx(p, enemy), true);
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

function playCard(handIndex) {
  if (!isMyTurn()) return;
  emitHover(null);
  previewHoverTarget(null, null);
  if (net.mode === "client") {
    sendClientAction({ action: "playCard", handIndex, targetEnemyIdx: state.targetEnemyIdx });
    return;
  }
  executePlayCard(state.activePlayerIdx, handIndex, state.targetEnemyIdx);
}

function executePlayCard(playerIdx, handIndex, targetIdx) {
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
        reactEnemiesToCard(cardId, p, target, { dealt: dealtAmt, brokeBlock: brokeBlk, ignited });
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

  if (cardObj.id === "gun") {
    const unlimitedGun = hasRelic(p, "instaloader");
    if (p.gunFiredThisTurn && !unlimitedGun) {
      log("already pulled the trigger this turn");
      syncOnline();
      return;
    }
    if (!target) return;
    if (!unlimitedGun) p.gunFiredThisTurn = true;
    const freeSpeedload = unlimitedGun || (hasRelic(p, "speedloader") && !p.usedSpeedloader);
    if (hasRelic(p, "speedloader") && !p.usedSpeedloader && !unlimitedGun) {
      recordRelicTrigger("speedloader", p, 0.55);
    }
    p.usedSpeedloader = true;
    fireGun(p, target, freeSpeedload, enemyAnchor);
    triggerInfiniteCoffee(p);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "gun_ammo_blue") {
    if (p.hasGun && p.gunBluePos > 0) {
      playSfx("click");
      log("gun already has 1 blue bullet!");
      syncOnline();
      return;
    }
    if (p.hasGun && p.gunBullets >= 6) {
      playSfx("click");
      log("gun is full!");
      syncOnline();
      return;
    }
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
      p.gunBullets += 1;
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
    playSfx(killed ? "cash" : "hit");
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
      if (ignited) target.statuses.oiled = 0;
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
    const bounced = Math.random() < 0.5 && p.hand.length < 12;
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
    playSfx("cash");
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
        if (p.hand.length < 12) p.hand.push(stolen);
        else p.discardPile.push(stolen);
        const mLines = (ENEMY_REACTIONS.merchantSpecial && ENEMY_REACTIONS.merchantSpecial.snatchedAmmo) || ENEMY_REACTIONS.cardPlayed.snatch;
        setEnemyDialog(target, mLines, false, getDialogueCtx(p, target), true);
        playSfx("snatch");
        showBanner("SNATCHED AMMO!", "banner-bang");
        log(`${p.name} snatched ${CARD_LIBRARY[stolen.id].name} from Merchant's infinite ammo apron!`);
      } else if (target.cards.length > 0) {
        const stealIdx = Math.floor(Math.random() * target.cards.length);
        const stolen = target.cards.splice(stealIdx, 1)[0];
        if (p.hand.length < 12) p.hand.push(stolen);
        else p.discardPile.push(stolen);
        setEnemyDialog(target, ENEMY_REACTIONS.cardPlayed.snatch, false, getDialogueCtx(p, target), true);
        playSfx("snatch");
        showBanner("SNATCHED!", "banner-bang");
        log(`${p.name} snatched ${CARD_LIBRARY[stolen.id].name} from enemy!`);
      } else if (p.hand.length < 12) {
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
    if (Math.random() < 0.35 && p.hand.length < 12) {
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
      for (let i = 0; i < cardObj.level && p.hand.length < 12; i++) {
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

function fireGun(p, target, freeSpeedload = false, enemyAnchor = null) {
  if (state.waveMemory) state.waveMemory.gunShotsFired += 1;
  if (p.gunBullets <= 0) {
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
    setEnemyDialog(target, ENEMY_COMMON_LINES.click, false, null, true);
    log(`${p.name} fired an empty gun... embarrassed`);
    return;
  }

  const rigged = hasRelic(p, "nuclear_dice");
  if (rigged) recordRelicTrigger("nuclear_dice", p, 0.7);
  const chamber = rigged ? (p.gunBluePos > 0 ? p.gunBluePos : 1) : randomInt(1, 6);
  const keepBullet = rigged || (p.classId === "gunslinger" && Math.random() < 0.30);
  if (chamber === p.gunBluePos) {
    if (!keepBullet) {
      p.gunBullets -= 1;
      p.gunBluePos = 0;
    }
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
        damageEnemy(e, 9999, true, p, "nuke", "gun");
        spawnExplosionFx({ kind: "enemy", idx }, "BLUE!");
        spawnFloatText(e.hp > 0 ? "-9,999!!" : "OBLITERATED!", "fp-blk", true, { kind: "enemy", idx });
        if (e.hp > 0 && e.typeId === "boss_merchant" && ENEMY_REACTIONS.merchantSpecial) {
          setEnemyDialog(e, ENEMY_REACTIONS.merchantSpecial.surviveGun, false, getDialogueCtx(p, e), true);
        }
      }
    });
    log(`${p.name}: BLUE BULLET!! blasted EVERY enemy for 9,999 dmg!${keepBullet ? " (kept shell!)" : ""}`);
  } else if (chamber <= p.gunBullets) {
    if (!keepBullet) {
      p.gunBullets -= 1;
      if (p.gunBluePos > chamber) p.gunBluePos -= 1;
    }
    if (p.classId === "gunslinger") {
      p.block += 5;
      recordSupportEvent(p.name, p.name, "self", "BLK", "Quickdraw", 5);
    }
    p.energy = freeSpeedload ? p.energy : 0;
    playSfx("bang");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("BANG!!", "banner-bang");
    damageEnemy(target, 9999, true, p, "shot", "gun");
    spawnExplosionFx(enemyAnchor, "BANG!");
    spawnFloatText(
      target.hp > 0 ? "-9,999!!" : keepBullet ? "BANG! KEPT SHELL!" : "BANG!!",
      "fp-dmg",
      true,
      enemyAnchor
    );
    if (target.hp > 0 && target.typeId === "boss_merchant" && ENEMY_REACTIONS.merchantSpecial) {
      setEnemyDialog(target, ENEMY_REACTIONS.merchantSpecial.surviveGun, false, getDialogueCtx(p, target), true);
    }
    log(`${p.name}: BANG!! 9,999 dmg${keepBullet ? " (kept bullet!)" : ""}`);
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
    setEnemyDialog(target, ENEMY_COMMON_LINES.click, false, null, true);
    log(`${p.name}: *click*... missed`);
  }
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
  p.hand.splice(handIndex, 1);
  p.hasGun = false;
  p.gunBullets = 0;
  p.gunBluePos = 0;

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
    if (hadThrowTaunt) {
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
      if (!isImmuneToControl(p)) p.statuses.embarrassed = 1;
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
  while (nextIdx < state.players.length && (state.players[nextIdx].hp <= 0 || state.players[nextIdx].disconnected)) {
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

    if (enemy.statuses.poisoned > 0) {
      damageEnemy(enemy, 2, true, null, "poison", "poison");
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

    for (const p of livingPlayers()) {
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
          setEnemyRawDialog(enemy, "*whiff*", false, true);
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
            livingPlayers().forEach((pl) => {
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
          if (livingPlayers().length === 0) {
            playSfx("trombone");
            state.gameOver = { title: "cleaned up on aisle 4", subtitle: `the coles merchant got u on wave ${state.wave}` };
            if (net.mode === "solo" && typeof clearLocalSave === "function") clearLocalSave();
            syncOnline();
            render();
            syncModalsFromState();
            return;
          }
          continue;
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

        rawDmg += enemy.statuses.annoyedAtk;
        if (enemy.doubleNextAttack) {
          rawDmg *= 2;
          enemy.doubleNextAttack = false;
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

        if (move.embarrass && !isImmuneToControl(p)) {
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
          recordRelicTrigger("god_mode", p, 0.75);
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

        if (livingPlayers().length === 0) {
          playSfx("trombone");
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

  if (livingPlayers().length === 0) {
    playSfx("trombone");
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
  state.activePlayerIdx = state.players.findIndex((p) => p.hp > 0 && !p.disconnected);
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
  if (livingPlayers().length === 0) {
    playSfx("trombone");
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

    const wasMerchant = Boolean(state.isMerchantFight || state.enemies.some((e) => e.typeId === "boss_merchant"));
    state.isMerchantFight = false;

    let variantBonusBux = 0;
    state.enemies.forEach((e) => {
      getEnemyVariants(e).forEach((vk) => {
        const v = ENEMY_VARIANTS[vk];
        if (v) variantBonusBux += v.bonusBux;
      });
    });

    const baseBux =
      (wasMerchant
        ? 500
        : state.nodeType === "boss"
        ? randomInt(75, 100)
        : state.nodeType === "elite"
        ? randomInt(45, 60)
        : randomInt(25, 35)) + variantBonusBux;

    const bonusNotes = [];
    state.lastRelicsGained = [];
    state.players.forEach((p) => {
      if (p.disconnected) return;
      if (p.hp <= 0) {
        p.hp = Math.ceil(p.maxHp * 0.4);
      } else {
        const before = p.hp;
        p.hp = Math.min(p.maxHp, before + (wasMerchant ? p.maxHp : 8 + (hasRelic(p, "bandaid_box") ? 5 : 0)));
      }
      const mult = hasRelic(p, "lucky_coin") ? 1.3 : 1;
      let earned = Math.round(baseBux * mult);
      if (hasRelic(p, "piggy_bank") && !p.tookUnblockedDmgThisFight) {
        earned += 25;
        bonusNotes.push(`${p.name} +25$ piggy bank`);
      }
      p.bux += earned;
      if (wasMerchant) {
        const bonusRel = giveRandomRelic(p, true);
        if (bonusRel) state.lastRelicsGained.push({ playerName: p.name, relicId: bonusRel.id });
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
      if (wasMerchant || state.nodeType === "elite" || state.nodeType === "boss") {
        startRelicQueue(0, wasMerchant || state.nodeType === "boss");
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
  if (statuses.annoyed > 0) add("st-annoyed", `annoyed ${statuses.annoyed} (+${statuses.annoyedAtk})`, `annoyed: gains +1 atk each turn while active (currently +${statuses.annoyedAtk} atk, ${statuses.annoyed} turn(s) left). stackable.`);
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

function buildCardElement(cardObj, handIndex, isModalCard = false, tiltDeg = 0, playerRef = null, arcY = 0) {
  const p = playerRef || viewedPlayer();
  const def = CARD_LIBRARY[cardObj.id];
  const lvl = cardObj.level || 1;
  const plus = lvl > 1 ? ` +${lvl - 1}` : "";
  const descHtml = getCardDesc(cardObj, p, isModalCard, true);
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

  const cantAfford = !isModalCard && p.energy < cost;
  const gunSpent = !isModalCard && cardObj.id === "gun" && p.gunFiredThisTurn && !hasRelic(p, "instaloader");
  const notTurn = !isModalCard && !isMyTurn();
  if (notTurn) {
    div.classList.add("not-your-turn");
  } else if (cantAfford || gunSpent) {
    div.classList.add("unplayable");
  } else if (!isModalCard && !watchingOther) {
    div.classList.add("playable");
  }
  if (watchingOther) div.classList.add("view-only");

  if (lvl > 1) {
    const tapeTag = document.createElement("div");
    tapeTag.className = "card-upgrade-tape";
    tapeTag.textContent = `TAPED +${lvl - 1}`;
    div.appendChild(tapeTag);
  }

  const floatCost = document.createElement("div");
  floatCost.className = "card-cost-float";
  if (cost < def.cost) floatCost.classList.add("cost-free");
  floatCost.textContent = cost;
  div.appendChild(floatCost);

  const nameTape = document.createElement("div");
  nameTape.className = "card-name-tape";
  nameTape.textContent = cardObj.id === "gun" ? `GUN (${p.gunBullets}/6)` : `${def.name}${plus}`;
  div.appendChild(nameTape);

  const tooltip = document.createElement("div");
  tooltip.className = "card-tooltip";
  tooltip.innerHTML = `<strong>${def.name}${plus}</strong>${descHtml}`;
  div.appendChild(tooltip);

  const imgPath = def.getImage ? def.getImage(p) : def.image;
  if (imgPath) {
    const imgClip = document.createElement("div");
    imgClip.className = "card-img-clip";
    const fullImg = document.createElement("img");
    fullImg.className = "card-full-img";
    fullImg.alt = def.name;
    imgClip.appendChild(fullImg);
    div.appendChild(imgClip);
    loadArt(imgPath, (workingUrl) => {
      fullImg.src = workingUrl;
      div.classList.add("has-full-art");
    });
    div._boundArtPath = imgPath;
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
    div.onclick = () => playCard(handIndex);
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
    const descHtml = getCardDesc(cardObj, p, false, true);
    const tip = div.querySelector(".card-tooltip");
    if (tip) tip.innerHTML = `<strong>${def.name}${plus}</strong>${descHtml}`;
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
  els.enemiesRow.innerHTML = "";
  const count = state.enemies.length;
  const multi = livingEnemies().length > 1;
  const es = count <= 3 ? 1 : count === 4 ? 0.86 : count === 5 ? 0.74 : count === 6 ? 0.64 : 0.54;
  els.enemiesRow.style.setProperty("--es", String(es));
  els.enemiesRow.classList.toggle("many-enemies", count >= 7);

  state.enemies.forEach((enemy, idx) => {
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

    loadArt(
      enemy.image,
      (workingUrl) => {
        img.src = workingUrl;
        imgClip.classList.remove("hidden");
        fallback.classList.add("hidden");
      },
      false,
      () => {
        const fbImg = enemy.fallbackImage || tmpl.fallbackImage;
        if (fbImg) {
          loadArt(fbImg, (workingUrl) => {
            img.src = workingUrl;
            imgClip.classList.remove("hidden");
            fallback.classList.add("hidden");
          });
        }
      }
    );

    const dialog = document.createElement("div");
    dialog.className = "enemy-dialog";
    dialog.textContent = `"${enemy.dialog}"`;
    unit.appendChild(dialog);

    const intent = document.createElement("div");
    intent.className = "enemy-intent";
    intent.textContent = enemy.hp <= 0 ? "ded" : enemy.intentText;
    unit.appendChild(intent);

    els.enemiesRow.appendChild(unit);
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
  p.relics.forEach((rid) => {
    const r = RELIC_LIBRARY[rid];
    if (!r) return;
    const pill = document.createElement("div");
    pill.className = "relic-pill";
    if (r.devOnly) pill.classList.add("dev-relic");
    else if (r.boss) pill.classList.add("boss-relic");
    pill.textContent = r.name;
    const tip = document.createElement("span");
    tip.className = "status-tip";
    tip.textContent = r.desc;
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
  els.playerClassName.textContent = cls.name.replace(/^The\s+/i, "");
  if (els.playerPassiveTip) {
    els.playerPassiveTip.textContent = `${cls.passiveName}: ${cls.passiveDesc} | Reputation: ${repTitle}`;
  }
  els.playerAvatarBox.classList.toggle("av-poisoned", Boolean(p.statuses && p.statuses.poisoned > 0));
  els.playerAvatarBox.classList.toggle("av-embarrassed", Boolean(p.statuses && p.statuses.embarrassed > 0));
  els.playerAvatarBox.classList.toggle("av-lowhp", p.hp > 0 && p.hp <= p.maxHp * 0.3);

  if (els.playerAvatarFace.dataset.clsId !== cls.id) {
    els.playerAvatarFace.dataset.clsId = cls.id;
    els.playerAvatarFace.textContent = cls.emoji || "🤪";
    if (cls.portrait) {
      tryLoadOptionalArt(cls.portrait, (url) => {
        if (els.playerAvatarFace.dataset.clsId === cls.id) {
          els.playerAvatarFace.innerHTML = `<img src="${url}" alt="${cls.name}" />`;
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
    state.pendingClassPick || state.pendingShop || state.pendingCampfire || state.pendingEvent
  );
  const hideCombatUi = inNode || Boolean(state.pendingPath) || Boolean(state.onTitleScreen);
  els.enemiesRow.classList.toggle("hidden", hideCombatUi);
  els.arenaNode.classList.toggle("hidden", !inNode || Boolean(state.onTitleScreen));
  els.handScroll.classList.toggle("hidden", hideCombatUi);
  els.endTurnBtn.classList.toggle("hidden", hideCombatUi);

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

  const hpPct = Math.max(0, (p.hp / p.maxHp) * 100);
  els.playerHpFill.style.width = `${hpPct}%`;
  els.playerHpText.textContent = `${p.hp}/${p.maxHp}`;
  els.playerBlock.textContent = p.block;
  els.playerBux.textContent = p.bux;

  els.playerStatuses.innerHTML = "";
  els.playerStatuses.appendChild(buildStatusTags(p.statuses, { fightPowers: p.fightPowers }));

  els.drawCount.textContent = p.drawPile.length;
  els.discardCount.textContent = p.discardPile.length;
  els.deckCount.textContent = p.masterDeck.length + (p.hasGun ? 1 : 0);
  els.energyNum.textContent = p.energy;
  els.maxEnergyNum.textContent = getEffectiveMaxEnergy(p);

  if (!hideCombatUi) {
    els.hand.innerHTML = "";
    els.hand.classList.toggle("not-my-turn", !myTurnNow && net.mode !== "solo");
    const count = handPlayer.hand.length;
    const availW = Math.max(320, (els.handScroll.clientWidth || window.innerWidth) - 48);
    const cardW = 158;
    const idealGap = count <= 1 ? 14 : Math.floor((availW - cardW) / (count - 1)) - cardW;
    const handGap = Math.min(14, Math.max(-124, idealGap));
    els.hand.style.setProperty("--hand-gap", `${handGap}px`);
    const mid = (count - 1) / 2;
    const tiltStep = count <= 5 ? 2.1 : Math.max(0.45, 7 / count);
    handPlayer.hand.forEach((cardObj, idx) => {
      const dist = idx - mid;
      const arcY = Math.round(Math.min(22, dist * dist * (count <= 6 ? 2.4 : 0.9)));
      els.hand.appendChild(buildCardElement(cardObj, idx, false, dist * tiltStep, handPlayer, arcY));
    });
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

  if ((e.key === "m" || e.key === "M") && state.stageMap && !state.pendingClassPick && !state.onTitleScreen && !net.inLobby) {
    e.preventDefault();
    toggleMapOverlay();
    return;
  }

  if (state.modalMode || state.onTitleScreen) return;
  if (els.mapOverlay && !els.mapOverlay.classList.contains("hidden")) return;

  const inNode = Boolean(
    state.pendingClassPick || state.pendingPath || state.pendingShop || state.pendingCampfire || state.pendingEvent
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