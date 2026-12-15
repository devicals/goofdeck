const resolvedImages = new Map();
const pendingImageCallbacks = new Map();
const missingImages = new Set();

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
  stageMap: null,
  enemies: [],
  targetEnemyIdx: 0,
  battleLog: "your turn",
  pendingClassPick: null,
  pendingTape: null,
  pendingAllyPick: null,
  pendingRelicPick: null,
  pendingReward: null,
  pendingPath: null,
  pendingShop: null,
  pendingCampfire: null,
  pendingEvent: null,
  lastRelicsGained: [],
  gameOver: null,
  modalMode: null,
  mapPeekOpen: false,
  mapMinimized: false,
  busy: false
};

const els = {
  screenFx: document.getElementById("screen-fx"),
  gameContainer: document.getElementById("game-container"),
  floatLayer: document.getElementById("float-layer"),
  enemiesRow: document.getElementById("enemies-row"),
  arenaNode: document.getElementById("arena-node"),
  relicsBar: document.getElementById("relics-bar"),
  remoteHoverBar: document.getElementById("remote-hover-bar"),
  partyBar: document.getElementById("party-bar"),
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
const bgFailedImages = new Set();
const bgPreloadQueue = [];

function getAltCasePath(imgPath) {
  if (!imgPath) return null;
  if (imgPath.endsWith(".png")) return imgPath.slice(0, -4) + ".PNG";
  if (imgPath.endsWith(".PNG")) return imgPath.slice(0, -4) + ".png";
  return null;
}

function loadArt(imgPath, onReady, isBg = false, onFail = null) {
  if (!imgPath) {
    if (onFail) onFail();
    return;
  }
  if (resolvedImages.has(imgPath)) {
    if (onReady) onReady(resolvedImages.get(imgPath));
    return;
  }
  if (isBg && bgFailedImages.has(imgPath)) {
    if (onFail) onFail();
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

  const candidates = [imgPath];
  const altPath = getAltCasePath(imgPath);
  if (altPath) candidates.push(altPath);

  let candIdx = 0;
  let retryRound = 0;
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
    bgFailedImages.delete(imgPath);
    resolvedImages.set(imgPath, workingUrl);
    const cbs = pendingImageCallbacks.get(imgPath) || [];
    pendingImageCallbacks.delete(imgPath);
    pendingImageFails.delete(imgPath);
    cbs.forEach((fn) => fn(workingUrl));
    pumpPreloadQueue();
  };

  const finishFail = () => {
    cleanupSlot();
    if (countedAsBg) bgFailedImages.add(imgPath);
    const failCbs = pendingImageFails.get(imgPath) || [];
    pendingImageCallbacks.delete(imgPath);
    pendingImageFails.delete(imgPath);
    failCbs.forEach((fn) => fn());
    pumpPreloadQueue();
  };

  const startAttempt = () => {
    let settled = false;
    const baseUrl = candidates[candIdx];
    const reqUrl = retryRound > 0 ? `${baseUrl}?r=${retryRound}` : baseUrl;
    const loader = new Image();
    activeLoaders.set(imgPath, loader);
    loader.decoding = "async";
    if (!countedAsBg) loader.fetchPriority = "high";

    const handleError = () => {
      clearTimeout(timer);
      if (candIdx + 1 < candidates.length) {
        candIdx += 1;
        startAttempt();
        return;
      }
      const hasVisibleWaiters = (pendingImageCallbacks.get(imgPath) || []).length > 0;
      if (hasVisibleWaiters && retryRound < 1) {
        retryRound += 1;
        candIdx = 0;
        setTimeout(startAttempt, 600);
      } else {
        finishFail();
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      loader.onload = null;
      loader.onerror = null;
      handleError();
    }, 10000);

    loader.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      finishSuccess(reqUrl);
    };
    loader.onerror = () => {
      if (settled) return;
      settled = true;
      handleError();
    };
    loader.src = reqUrl;
  };

  startAttempt();
}

function pumpPreloadQueue() {
  if (activeVisibleLoads > 0) return;
  while (activeBgLoads < 1 && bgPreloadQueue.length > 0) {
    const nextPath = bgPreloadQueue.shift();
    if (!resolvedImages.has(nextPath) && !bgFailedImages.has(nextPath) && !pendingImageCallbacks.has(nextPath)) {
      loadArt(nextPath, null, true);
    }
  }
}

function queueBgArt(path) {
  if (path && !bgPreloadQueue.includes(path)) bgPreloadQueue.push(path);
}

function preloadAllArt() {
  queueBgArt("images/coin.png");
  queueBgArt("images/gun_0.png");
  queueBgArt("images/gun_1.png");
  queueBgArt("images/gun_1b1.png");
  Object.values(ENEMY_TYPES).forEach((e) => queueBgArt(e.image));
  queueBgArt("images/merchant.png");
  queueBgArt("images/campfire.png");
  Object.values(CARD_LIBRARY).forEach((def) => queueBgArt(def.image));
  setTimeout(pumpPreloadQueue, 800);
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

  while (els.pingLayer.children.length >= 40) {
    els.pingLayer.firstElementChild.remove();
  }

  const marker = document.createElement("div");
  marker.className = "ping-marker";
  marker.style.left = `${Math.round(x)}px`;
  marker.style.top = `${Math.round(y)}px`;

  const ring1 = document.createElement("div");
  ring1.className = "ping-ring";
  marker.appendChild(ring1);

  const ring2 = document.createElement("div");
  ring2.className = "ping-ring ping-ring-2";
  marker.appendChild(ring2);

  const icon = document.createElement("div");
  icon.className = "ping-icon";
  icon.innerHTML = `<svg viewBox="0 0 44 44" width="42" height="42" aria-hidden="true">
    <polygon points="22,2 42,22 22,42 2,22" fill="#ffe600" stroke="#000" stroke-width="3.5" stroke-linejoin="round"/>
    <polygon points="22,7.5 36.5,22 22,36.5 7.5,22" fill="#ff2e2e" stroke="#000" stroke-width="2" stroke-linejoin="round"/>
    <path d="M22 13 L22 24.5" stroke="#fffef0" stroke-width="4.4" stroke-linecap="round"/>
    <circle cx="22" cy="30.2" r="2.4" fill="#fffef0"/>
  </svg>`;
  marker.appendChild(icon);

  if (data.playerName) {
    const who = document.createElement("div");
    who.className = "ping-who";
    who.textContent = data.playerName;
    marker.appendChild(who);
  }

  els.pingLayer.appendChild(marker);
  playSfx("ping", false);
  setTimeout(() => marker.remove(), 1800);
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
    els.gameContainer.classList.remove("screen-shake", "screen-shake-hard", "screen-wobble");
    void els.gameContainer.offsetWidth;
    els.gameContainer.classList.add(shakeType);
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
  if (state.busy || state.gameOver) return false;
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

function log(msg) {
  state.battleLog = msg;
  els.battleLog.textContent = msg;
}

function showBanner(text, type, broadcast = true) {
  if (els.effectBanner) {
    els.effectBanner.textContent = text;
    els.effectBanner.className = `effect-banner ${type}`;
    setTimeout(() => {
      if (els.effectBanner) els.effectBanner.classList.add("hidden");
    }, 1050);
  }
  if (broadcast && net.mode === "host") broadcastToClients({ type: "banner", text, bannerType: type });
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

function rollEnemyVariant(fightNum, nodeType) {
  const threat = getPartyThreatBonus();
  const baseChance = fightNum === 1 ? 0.35 : nodeType === "boss" ? 0.6 : 0.48;
  const chance = Math.min(0.85, baseChance + threat * 0.08);
  if (Math.random() >= chance) return "normal";
  return randomFrom(["angry", "beefy", "greasy", "rich", "tiny", "toxic"]);
}

function createEnemy(typeId, idx, fightNum, nodeType = "fight") {
  const tmpl = ENEMY_TYPES[typeId];
  const level = rollEnemyLevel(fightNum, nodeType);
  const variantId = rollEnemyVariant(fightNum, nodeType);
  const varDef = ENEMY_VARIANTS[variantId];

  const playerCount = Math.max(1, livingPlayers().length || state.players.length);
  let levelHp = Math.round(tmpl.maxHp * (1 + (level - 1) * 0.2));
  if (nodeType === "elite") levelHp = Math.round(levelHp * 1.2);
  if (nodeType === "boss") levelHp = Math.round(levelHp * 1.45);
  const playerHpMult = 1 + (playerCount - 1) * 0.6;
  const hp = Math.max(8, Math.round(levelHp * playerHpMult * varDef.hpMult));
  const startBlk = (tmpl.startBlock > 0 ? tmpl.startBlock + (level - 1) * 2 : 0) + varDef.startBlock;

  const hiddenCards = [];
  if (typeId === "burglar" && Math.random() < 0.4) {
    hiddenCards.push(makeCard(randomFrom(["wallet", "stone", "stick", "slap", "onion", "bandaids"])));
  }

  const enemy = {
    uid: uidCounter++,
    typeId,
    variantId,
    level,
    rank: nodeType,
    hp,
    maxHp: hp,
    block: startBlk,
    attacksPerPlayer: (tmpl.attacksPerPlayer || 1) + varDef.attacksBonus,
    taserCooldown: 0,
    image: tmpl.image,
    dialog: randomFrom(tmpl.introLines),
    intentText: "",
    nextMoves: [],
    cards: hiddenCards,
    statuses: {
      stunned: 0,
      poisoned: 0,
      annoyed: varDef.startAnnoyed,
      annoyedAtk: varDef.startAnnoyed > 0 ? 1 : 0,
      oiled: varDef.startOiled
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
  const allowed = enemy.taserCooldown > 0 ? tmpl.moves.filter((m) => !m.stun) : tmpl.moves;
  const pool = allowed.length > 0 ? allowed : tmpl.moves;
  return randomFrom(pool);
}

function rollEnemyMoves(enemy) {
  const move = pickAllowedEnemyMove(enemy);
  const lvlBonus = enemy.level - 1 + (enemy.rank === "boss" ? 1 : 0);
  const dmg = move.isTaxBill ? move.base + lvlBonus : randomInt(move.min, move.max) + lvlBonus;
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

  if (move.isTaxBill) {
    enemy.intentText = `${move.label}${mult > 1 ? " [2X]" : ""}${xTag}`;
  } else {
    const shown = (dmg + bonus) * mult;
    enemy.intentText = `${move.label}: ${shown}${xTag}`;
  }
}

function spawnWaveEnemies(waveNum, nodeType) {
  const tier1 = ["burglar", "racoon", "drunkguy", "goose", "pigeon"];
  const tier12 = ["burglar", "racoon", "drunkguy", "goose", "pigeon", "mallcop", "karen"];
  const list = [];
  const f = Math.max(1, state.fightsWon + 1);

  if (nodeType === "boss") {
    const bossPool = ["taxauditor", "mallcop", "karen", "floridaman"];
    const mainBoss = bossPool[(Math.floor(waveNum / 7) - 1) % bossPool.length];
    list.push(createEnemy(mainBoss, 0, f, "boss"));
    if (waveNum >= 14) list.push(createEnemy(randomFrom(tier1), 1, f, "fight"));
    return list;
  }

  if (nodeType === "elite") {
    const elitePick = f <= 2 ? randomFrom(["mallcop", "karen"]) : randomFrom(["mallcop", "karen", "taxauditor", "floridaman"]);
    list.push(createEnemy(elitePick, 0, f, "elite"));
    if (f >= 5) list.push(createEnemy(randomFrom(tier1), 1, f, "fight"));
    return list;
  }

  if (f === 1) {
    list.push(createEnemy(randomFrom(tier1), 0, f, "fight"));
  } else if (f === 2) {
    if (Math.random() < 0.35) {
      list.push(createEnemy(randomFrom(["mallcop", "karen"]), 0, f, "fight"));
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
      if (t3Count < maxT3 && Math.random() < 0.24) {
        pick = randomFrom(["taxauditor", "floridaman"]);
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
  state.wave = 1;
  state.fightsWon = 0;
  state.nodeType = "fight";
  state.stageMap = null;
  state.players = names.map((n) => createPlayer(n));
  state.activePlayerIdx = 0;
  state.pendingClassPick = { donePlayers: {} };
  state.pendingTape = null;
  state.pendingAllyPick = null;
  state.pendingRelicPick = null;
  state.pendingReward = null;
  state.pendingPath = null;
  state.pendingShop = null;
  state.pendingCampfire = null;
  state.pendingEvent = null;
  state.lastRelicsGained = [];
  state.gameOver = null;
  state.mapPeekOpen = false;
  state.mapMinimized = false;
  net.hoverStates = {};
  closeModal();
  if (typeof closeMapOverlay === "function") closeMapOverlay();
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

function startBattle(waveNum, nodeType = "fight") {
  state.wave = waveNum;
  state.nodeType = nodeType;
  state.busy = false;
  if (!state.stageMap && typeof generateStageMap === "function") {
    state.stageMap = generateStageMap(waveNum);
  }
  state.pendingClassPick = null;
  state.pendingTape = null;
  state.pendingAllyPick = null;
  state.pendingRelicPick = null;
  state.pendingReward = null;
  state.pendingPath = null;
  state.pendingShop = null;
  state.pendingCampfire = null;
  state.pendingEvent = null;
  state.lastRelicsGained = [];
  state.mapPeekOpen = false;
  state.mapMinimized = false;
  if (typeof closeMapOverlay === "function") closeMapOverlay();
  net.hoverStates = {};

  state.enemies = spawnWaveEnemies(waveNum, nodeType);
  state.targetEnemyIdx = 0;

  let anyScammer = false;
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
    p.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 };
    if (hasRelic(p, "loaded_dice") && p.hasGun && p.gunBullets < 6) {
      p.gunBullets = Math.min(6, p.gunBullets + 1);
    }
    p.drawPile = shuffle(p.masterDeck.map((c) => makeCard(c.id, c.level)));
    p.discardPile = [];
    p.hand = p.hasGun ? [makeCard("gun", 1)] : [];
    if (p.hp > 0 && hasRelic(p, "onion_ring")) p.hand.push(makeCard("onion", 1));
    if (p.hp > 0) drawCards(p, Math.max(0, getDrawTarget(p) - p.hand.length));
    if (p.hp > 0 && hasRelic(p, "duct_tape_roll")) {
      const nonGun = p.hand.filter((c) => c.id !== "gun");
      if (nonGun.length > 0) randomFrom(nonGun).level += 1;
    }
    if (p.hp > 0 && hasRelic(p, "pocket_sand")) {
      p.block += 6;
      const aliveE = livingEnemies();
      if (aliveE.length > 0) randomFrom(aliveE).statuses.poisoned += 2 + (hasRelic(p, "toxic_barrel") ? 1 : 0);
    }
    if (hasRelic(p, "oily_rags")) {
      state.enemies.forEach((e) => { e.statuses.oiled += 1; });
    }
  });

  if (anyScammer) {
    state.enemies.forEach((e) => {
      e.statuses.annoyed += 1;
      if (e.statuses.annoyedAtk === 0) e.statuses.annoyedAtk = 1;
      rollEnemyMoves(e);
    });
  }

  const firstAlive = state.players.findIndex((p) => p.hp > 0 && !p.disconnected);
  state.activePlayerIdx = firstAlive === -1 ? 0 : firstAlive;
  const tag = nodeType === "boss" ? "BOSS WAVE" : nodeType === "elite" ? "ELITE WAVE" : `wave ${state.wave}`;
  const threat = getPartyThreatBonus();
  const threatMsg = threat > 0 ? ` • threat +${threat} (enemies scaled up!)` : "";
  log(`${tag} started!${threatMsg}`);
  beginPlayerTurn();
  if (typeof autoSaveRun === "function") autoSaveRun(true);
}

function getEffectiveMaxEnergy(p) {
  return p.baseMaxEnergy + p.fightMaxEnergyBonus + (hasRelic(p, "espresso") ? 1 : 0);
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

  if (p.hangoverPending) {
    p.hangoverPending = false;
    p.statuses.embarrassed = hasRelic(p, "rubber_gloves") ? 0 : 1;
  } else {
    p.statuses.embarrassed = 0;
  }
  p.cardsPlayedThisTurn = 0;

  if (hasRelic(p, "cardboard_box")) p.block += 2;

  if (p.statuses.poisoned > 0) {
    p.hp = Math.max(0, p.hp - 2);
    p.statuses.poisoned -= 1;
    playSfx("poison");
    triggerScreenFx("fx-poison", "screen-shake");
    spawnFloatText(`${p.name} -2 PSN`, "fp-dmg", true, { kind: "player" });
    log(`${p.name} took 2 poison dmg`);
    if (p.hp <= 0) {
      checkPlayersDead();
      return;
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

  if (p.statuses.stunned > 0) {
    p.statuses.stunned -= 1;
    state.busy = true;
    playSfx("stun");
    triggerScreenFx("fx-stun", "screen-shake");
    showBanner(`${p.name} STUNNED!`, "banner-click");
    log(`${p.name} is stunned and skips their turn!`);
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
  return drawn;
}

function countNonGunCards(p) {
  return [...p.hand, ...p.drawPile, ...p.discardPile].filter((c) => c.id !== "gun").length;
}

function computePlayerAttack(p, baseDmg) {
  let dmg = baseDmg + p.statuses.annoyedAtk;
  if (hasRelic(p, "brass_knuckles")) dmg += 2;
  if (p.statuses.embarrassed > 0) dmg -= 1;
  return Math.max(0, dmg);
}

function computePlayerBlockGain(p, baseBlk) {
  let blk = baseBlk;
  if (p.statuses.embarrassed > 0) blk -= 1;
  return Math.max(0, blk);
}

function healPlayer(p, amount) {
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + amount);
  return p.hp - before;
}

function damageEnemy(enemy, amount, ignoreBlock = false, attacker = null) {
  if (!enemy || enemy.hp <= 0) return 0;
  let dmg = amount;
  if (!ignoreBlock && enemy.statuses.oiled > 0 && dmg > 0) {
    dmg += attacker && hasRelic(attacker, "greasy_pan") ? 4 : 2;
  }
  const dealt = dmg;
  if (!ignoreBlock && enemy.block > 0) {
    const blocked = Math.min(enemy.block, dmg);
    enemy.block -= blocked;
    dmg -= blocked;
  }
  enemy.hp = Math.max(0, enemy.hp - dmg);
  enemy.shakeNow = true;
  enemy.hurtNow = true;
  enemy.dialog = enemy.hp > 0 ? randomFrom(ENEMY_TYPES[enemy.typeId].hurtLines) : "x_x";
  return dealt;
}

function triggerInfiniteCoffee(p) {
  if (!p || !hasRelic(p, "infinite_coffee")) return;
  p.cardsPlayedThisTurn += 1;
  if (p.cardsPlayedThisTurn % 3 === 0) {
    p.energy += 1;
    drawCards(p, 1);
    spawnFloatText("COLD BREW +1/+1", "fp-warn", true, { kind: "player" });
  }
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

  if (cardObj.id === "gun") {
    if (p.gunFiredThisTurn) {
      log("already pulled the trigger this turn");
      syncOnline();
      return;
    }
    if (!target) return;
    p.gunFiredThisTurn = true;
    const freeSpeedload = hasRelic(p, "speedloader") && !p.usedSpeedloader;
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

  if (
    (cardObj.id === "giveteammate_energy_drink" || cardObj.id === "giveteammate_heal_potion") &&
    livingPlayers().filter((pl) => pl !== p).length > 0
  ) {
    playSfx("card");
    p.energy -= cost;
    p.hand.splice(handIndex, 1);
    p.discardPile.push(cardObj);
    triggerInfiniteCoffee(p);
    state.pendingAllyPick = { playerIdx, cardId: cardObj.id, level: cardObj.level };
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }

  p.energy -= cost;
  p.hand.splice(handIndex, 1);
  triggerInfiniteCoffee(p);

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
      dealt = damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p);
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
      dealt = damageEnemy(target, computePlayerAttack(p, 6 * cardObj.level + stunBonus), false, p);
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
      dealt = damageEnemy(target, computePlayerAttack(p, 7 * cardObj.level), false, p);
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
      dealt = damageEnemy(target, computePlayerAttack(p, 8 * cardObj.level), false, p);
      if (target.hp > 0 && Math.random() < 0.25) {
        target.statuses.stunned += cardObj.level;
        rollEnemyMoves(target);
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
      target.block = 0;
      dealt = damageEnemy(target, computePlayerAttack(p, 5 * cardObj.level), false, p);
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
      dealt = damageEnemy(target, computePlayerAttack(p, base), false, p);
      if (ignited) target.statuses.oiled = 0;
    }
    playSfx(ignited ? "bang" : "hit");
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
    if (target) dealt = damageEnemy(target, computePlayerAttack(p, 7 * cardObj.level), false, p);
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
    if (target) dealt = damageEnemy(target, computePlayerAttack(p, 1 * cardObj.level), false, p);
    const blk = computePlayerBlockGain(p, 2 * cardObj.level);
    p.block += blk;
    drawCards(p, 1);
    playSfx("card");
    spawnFloatText(`-${dealt} / +${blk} BLK`, "fp-info", true, enemyAnchor);
    log(`${p.name} used pocket lint (-${dealt} dmg, +${blk} blk, drew 1)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "adrenaline") {
    p.energy += cardObj.level;
    drawCards(p, 1 + cardObj.level);
    playSfx("gulp");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${cardObj.level} NRG!`, "fp-warn", true, { kind: "player" });
    log(`${p.name} popped adrenaline (+${cardObj.level} nrg, drew ${1 + cardObj.level})`);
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
        total += damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p);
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
    const coin = 15 * cardObj.level;
    p.bux += coin;
    playSfx("coin");
    triggerScreenFx("fx-block");
    spawnFloatText(`+${coin}$ / +${blk} BLK`, "fp-warn", true, { kind: "player" });
    log(`${p.name} committed tax evasion (+${coin} le coin, +${blk} blk)`);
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
    drawCards(p, 1);
    playSfx("block");
    triggerScreenFx("fx-block");
    spawnFloatText(`REVERSE +${blk} BLK`, "fp-blk", true, { kind: "player" });
    log(`${p.name} played reverse card (+${blk} blk, drew 1)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "trash_lid") {
    p.discardPile.push(cardObj);
    const blk = computePlayerBlockGain(p, 9 * cardObj.level);
    p.block += blk;
    drawCards(p, 1);
    if (!hasRelic(p, "rubber_gloves")) {
      p.statuses.embarrassed = 1;
      p.block = Math.max(0, p.block - 1);
    }
    playSfx("block");
    triggerScreenFx("fx-block");
    spawnFloatText(`+${blk} BLK`, "fp-blk", true, { kind: "player" });
    log(`${p.name} blocked with trash lid (+${blk} blk, drew 1, embarrassed)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "flashbang") {
    state.enemies.forEach((e, idx) => {
      if (e.hp <= 0) return;
      e.statuses.stunned += cardObj.level;
      e.dialog = "BLIND!!";
      rollEnemyMoves(e);
      spawnFloatText("STUNNED!", "fp-warn", true, { kind: "enemy", idx });
    });
    if (!hasRelic(p, "rubber_gloves")) {
      p.statuses.embarrassed = 1;
      p.block = Math.max(0, p.block - 1);
    }
    playSfx("stun");
    triggerScreenFx("fx-bang", "screen-shake");
    showBanner("FLASHBANG!!", "banner-bang");
    log(`${p.name} threw a flashbang (ALL enemies stunned!)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "biohazard") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      target.statuses.poisoned = target.statuses.poisoned * 2;
      dealt = damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p);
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
    if (target) {
      target.statuses.oiled += 3 * cardObj.level;
      target.statuses.poisoned += stacks;
      target.dialog = "CURSE OF RA!!";
    }
    playSfx("poison");
    triggerScreenFx("fx-poison");
    spawnFloatText("CURSED!", "fp-warn", true, enemyAnchor);
    log(`${p.name} cast curse of ra (+${3 * cardObj.level} oil, +${stacks} psn)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "tap_water") {
    p.discardPile.push(cardObj);
    p.statuses.poisoned = 0;
    const amt = 4 * cardObj.level;
    healPlayer(p, amt);
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP / CURED`, "fp-heal", true, { kind: "player" });
    log(`${p.name} drank tap water (+${amt} hp, cured poison)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "ice_pack") {
    p.discardPile.push(cardObj);
    const amt = 5 * cardObj.level;
    healPlayer(p, amt);
    const blk = computePlayerBlockGain(p, 4 * cardObj.level);
    p.block += blk;
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP / +${blk} BLK`, "fp-heal", true, { kind: "player" });
    log(`${p.name} applied ice pack (+${amt} hp, +${blk} blk)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "mystery_kebab") {
    p.discardPile.push(cardObj);
    const amt = 11 * cardObj.level;
    healPlayer(p, amt);
    const sick = Math.random() < 0.25;
    if (sick) p.statuses.poisoned += 2 + (hasRelic(p, "toxic_barrel") ? 1 : 0);
    playSfx(sick ? "poison" : "heal");
    triggerScreenFx(sick ? "fx-poison" : "fx-heal");
    spawnFloatText(sick ? `+${amt} HP (PSN!)` : `+${amt} HP`, sick ? "fp-warn" : "fp-heal", true, { kind: "player" });
    log(`${p.name} ate mystery kebab (+${amt} hp${sick ? ", got poisoned!" : ""})`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "pizza_slice") {
    p.discardPile.push(cardObj);
    const amt = 6 * cardObj.level;
    healPlayer(p, amt);
    const blk = computePlayerBlockGain(p, 3 * cardObj.level);
    p.block += blk;
    const allies = livingPlayers().filter((pl) => pl !== p);
    if (allies.length > 0) {
      const hurt = allies.filter((pl) => pl.hp < pl.maxHp);
      const ally = randomFrom(hurt.length > 0 ? hurt : allies);
      healPlayer(ally, 3 * cardObj.level);
    }
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP / +${blk} BLK`, "fp-heal", true, { kind: "player" });
    log(`${p.name} ate pizza slice (+${amt} hp, +${blk} blk)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "taser") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      dealt = damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p);
      target.statuses.stunned += cardObj.level;
      target.dialog = "BZZZT!!";
      rollEnemyMoves(target);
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
    if (target) {
      target.statuses.poisoned += stacks;
      target.dialog = "*cough* wtf was in that";
    }
    playSfx("poison");
    triggerScreenFx("fx-poison");
    spawnFloatText(`+${stacks} PSN`, "fp-heal", true, enemyAnchor);
    log(`${p.name} poisoned enemy (${stacks} turns)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "smoke_grenade") {
    p.discardPile.push(cardObj);
    const blk = computePlayerBlockGain(p, 7 * cardObj.level);
    p.block += blk;
    drawCards(p, cardObj.level);
    playSfx("smoke");
    triggerScreenFx("fx-smoke");
    spawnFloatText(`+${blk} BLK`, "fp-blk", true, { kind: "player" });
    log(`${p.name} popped smoke (+${blk} blk, drew ${cardObj.level})`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "rocket_launcher") {
    p.discardPile.push(cardObj);
    const dmg = computePlayerAttack(p, 18 * cardObj.level);
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        const d = damageEnemy(e, dmg, false, p);
        spawnFloatText(`-${d}`, "fp-dmg", true, { kind: "enemy", idx });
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

  if (cardObj.id === "vodka") {
    p.discardPile.push(cardObj);
    const blk = computePlayerBlockGain(p, 6 * cardObj.level);
    p.block += blk;
    p.statuses.annoyed += 2 * cardObj.level;
    if (p.statuses.annoyedAtk === 0) p.statuses.annoyedAtk = 1;
    playSfx("gulp");
    triggerScreenFx("fx-drunk", "screen-wobble");
    spawnFloatText(`+${blk} BLK / ANNOYED`, "fp-blk", true, { kind: "player" });
    log(`${p.name} drank cheap vodka (+${blk} blk, annoyed)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "giveteam_6pack_vodka") {
    p.discardPile.push(cardObj);
    const targets = livingPlayers();
    const blkAmt = targets.length === 1 ? 8 * cardObj.level : 5 * cardObj.level;
    targets.forEach((pl) => {
      pl.block += computePlayerBlockGain(pl, blkAmt);
      pl.statuses.annoyed += 2 * cardObj.level;
      if (pl.statuses.annoyedAtk === 0) pl.statuses.annoyedAtk = 1;
    });
    playSfx("gulp");
    triggerScreenFx("fx-drunk", "screen-wobble");
    spawnFloatText(`TEAM +${blkAmt} BLK!`, "fp-blk", true, { kind: "player" });
    log(`${p.name} shared a 6-pack of vodka with everyone!`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "fake_employee_id") {
    p.discardPile.push(cardObj);
    const blk = computePlayerBlockGain(p, 5 * cardObj.level);
    p.block += blk;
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

  if (cardObj.id === "giveteammate_energy_drink") {
    p.discardPile.push(cardObj);
    const gainE = 1 + cardObj.level;
    p.energy += gainE;
    p.nextTurnEnergyPenalty += 1;
    playSfx("gulp");
    spawnFloatText(`+${gainE} NRG`, "fp-warn", true, { kind: "player" });
    log(`${p.name} drank share energy drink (+${gainE} nrg, -1 next)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "giveteammate_heal_potion") {
    p.discardPile.push(cardObj);
    const amt = 7 * cardObj.level;
    healPlayer(p, amt);
    playSfx("gulp");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP`, "fp-heal", true, { kind: "player" });
    log(`${p.name} drank heal potion (+${amt} hp)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "bandaids") {
    p.discardPile.push(cardObj);
    const amt = 5 * cardObj.level;
    healPlayer(p, amt);
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP`, "fp-heal", true, { kind: "player" });
    log(`${p.name} slapped on expired band-aids (+${amt} hp)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "toilet_paper") {
    p.discardPile.push(cardObj);
    const amt = (p.hand.length + 1) * cardObj.level;
    healPlayer(p, amt);
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP`, "fp-heal", true, { kind: "player" });
    log(`${p.name} wrapped in bulk toilet paper (+${amt} hp)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "giveteam_toilet_paper_pack") {
    p.discardPile.push(cardObj);
    const amt = (3 + p.hand.length + 1) * cardObj.level;
    livingPlayers().forEach((pl) => healPlayer(pl, amt));
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`TEAM +${amt} HP`, "fp-heal", true, { kind: "player" });
    log(`${p.name} shared toilet paper pack (everyone +${amt} hp)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "lunchbox") {
    p.discardPile.push(cardObj);
    const amt = 7 * cardObj.level;
    const others = livingPlayers().filter((pl) => pl !== p);
    if (others.length > 0 && Math.random() < 0.25) {
      const thief = randomFrom(others);
      healPlayer(thief, amt);
      playSfx("snatch");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${thief.name} +${amt} HP`, "fp-heal", true, { kind: "player" });
      log(`${thief.name} stole ${p.name}'s lunch (+${amt} hp)!`);
    } else {
      healPlayer(p, amt);
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`+${amt} HP`, "fp-heal", true, { kind: "player" });
      log(`${p.name} ate stolen lunch (+${amt} hp)`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "ultra_comfy_bed") {
    p.discardPile.push(cardObj);
    const amt = 12 * cardObj.level;
    healPlayer(p, amt);
    if (!hasRelic(p, "rubber_gloves")) p.statuses.stunned += 1;
    playSfx("heal");
    triggerScreenFx("fx-sleep");
    spawnFloatText(`+${amt} HP (ZZZ)`, "fp-heal", true, { kind: "player" });
    log(`${p.name} napped in ultra comfy bed (+${amt} hp)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "british_tea") {
    p.discardPile.push(cardObj);
    const amt = 7 * cardObj.level;
    healPlayer(p, amt);
    drawCards(p, cardObj.level);
    if (!hasRelic(p, "rubber_gloves")) {
      p.statuses.embarrassed = 1;
      p.block = Math.max(0, p.block - 1);
    }
    playSfx("gulp");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP (BRI'ISH)`, "fp-heal", true, { kind: "player" });
    log(`${p.name} drank british tea (+${amt} hp, drew ${cardObj.level})`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "drink") {
    const gainE = 1 + cardObj.level;
    p.energy += gainE;
    p.fightMaxEnergyBonus += 1;
    p.nextTurnEnergyPenalty += 3;
    p.statuses.poisoned += 1 + (hasRelic(p, "toxic_barrel") ? 1 : 0);
    p.hp = Math.max(0, p.hp - 2);
    p.discardPile.push(cardObj);
    playSfx("gulp");
    triggerScreenFx("fx-poison", "screen-shake");
    spawnFloatText(`+${gainE} NRG / -2 HP`, "fp-warn", true, { kind: "player" });
    log(`${p.name} chugged expired drink: +${gainE} nrg, +1 max nrg, -2 hp, poisoned`);
    if (p.hp <= 0) {
      checkPlayersDead();
      return;
    }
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
        target.dialog = "ooh $100!! bye lol";
        playSfx("win");
        triggerScreenFx("fx-heal");
        showBanner("LEFT THE FIGHT!!", "banner-bang");
        log("enemy took the fake $100 and literally left");
      } else {
        target.statuses.stunned += cardObj.level;
        target.fakeBillTimers.push(3);
        target.dialog = "yo free $100??";
        rollEnemyMoves(target);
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
      target.dialog = "HOT HOT HOT";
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
    if (target && target.cards.length > 0 && Math.random() * 100 < finalChance) {
      const stealIdx = Math.floor(Math.random() * target.cards.length);
      const stolen = target.cards.splice(stealIdx, 1)[0];
      p.hand.push(stolen);
      target.dialog = "HEY GIVE THAT BACK";
      playSfx("snatch");
      showBanner("SNATCHED!", "banner-bang");
      log(`${p.name} snatched ${CARD_LIBRARY[stolen.id].name} from enemy!`);
    } else {
      playSfx("click");
      spawnFloatText("SNATCH MISSED", "fp-info", true, enemyAnchor);
      log(`${p.name}'s snatch failed (${finalChance}% chance)`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "onion") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      dealt = damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p);
      target.dialog = "onions??";
    }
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

  if (cardObj.id === "sunscreen") {
    p.discardPile.push(cardObj);
    p.statuses.embarrassed = 0;
    p.statuses.poisoned = 0;
    const blk = computePlayerBlockGain(p, 7 * cardObj.level);
    p.block += blk;
    let dealt = 0;
    if (target) dealt = damageEnemy(target, computePlayerAttack(p, 4 * cardObj.level), false, p);
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${blk} BLK / -${dealt}`, "fp-heal", true, enemyAnchor);
    log(`${p.name} applied sunscreen (cured statuses, +${blk} blk, -${dealt} dmg)`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "oilrina") {
    p.discardPile.push(cardObj);
    if (target) {
      target.statuses.oiled += 2 * cardObj.level;
      target.dialog = "why am i covered in oil";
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
      dealt = damageEnemy(target, computePlayerAttack(p, 3 * cardObj.level), false, p);
      target.statuses.stunned += cardObj.level;
      target.dialog = "MY EYES!! SO BALD!!";
      rollEnemyMoves(target);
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
    const dmg = computePlayerAttack(p, 10 * cardObj.level);
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        const d = damageEnemy(e, dmg, false, p);
        spawnFloatText(`-${d}`, "fp-dmg", true, { kind: "enemy", idx });
      }
    });
    playSfx("bang");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("ADMIN ABUSE!", "banner-bang");
    log(`${p.name} used admin powers (${dmg} dmg to all, +${blk} blk)`);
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
        total += damageEnemy(target, computePlayerAttack(p, 3 * cardObj.level), false, p);
      }
      target.dialog = "WHY ARE THERE 5 OF THEM";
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
      const d = damageEnemy(e, dmg, false, p);
      spawnFloatText(`-${d}`, "fp-dmg", true, { kind: "enemy", idx });
      if (e.hp > 0 && e.rank !== "boss") {
        const dipChance = e.hp <= e.maxHp * 0.5 ? 0.30 : 0.12;
        if (Math.random() < dipChance) {
          e.hp = 0;
          e.dialog = "*dipped*";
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
    const dealt = damageEnemy(target, computePlayerAttack(p, def.damage * cardObj.level), false, p);
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(`-${dealt}`, "fp-dmg", true, enemyAnchor);
    effects.push(`${dealt} dmg`);
  }
  if (def.block) {
    const blk = computePlayerBlockGain(p, def.block * cardObj.level);
    p.block += blk;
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
  if (p.gunBullets <= 0) {
    if (!freeSpeedload) p.energy = p.energy <= 1 ? 0 : 1;
    if (!hasRelic(p, "rubber_gloves")) {
      p.statuses.embarrassed = 1;
      p.block = Math.max(0, p.block - 1);
    }
    if (hasRelic(p, "hollow_points")) p.block += 4;
    playSfx("click");
    triggerScreenFx("fx-click", "screen-shake");
    showBanner("*click*", "banner-click");
    target.dialog = randomFrom(ENEMY_COMMON_LINES.click);
    log(`${p.name} fired an empty gun... embarrassed`);
    return;
  }

  const chamber = randomInt(1, 6);
  if (chamber === p.gunBluePos) {
    p.gunBullets -= 1;
    p.gunBluePos = 0;
    p.energy = freeSpeedload ? p.energy : 0;
    playSfx("bang");
    triggerScreenFx("fx-blue-bang", "screen-shake-hard");
    showBanner("BLUE SHOT!! ALL DEAD!!", "banner-blue");
    state.enemies.forEach((e, idx) => {
      if (e.hp > 0) {
        damageEnemy(e, 9999, true, p);
        spawnFloatText("OBLITERATED!", "fp-blk", true, { kind: "enemy", idx });
      }
    });
    log(`${p.name}: BLUE BULLET!! obliterated EVERY enemy!`);
  } else if (chamber <= p.gunBullets) {
    p.gunBullets -= 1;
    if (p.gunBluePos > chamber) p.gunBluePos -= 1;
    p.energy = freeSpeedload ? p.energy : 0;
    playSfx("bang");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("BANG!!", "banner-bang");
    damageEnemy(target, 9999, true, p);
    spawnFloatText("BANG!!", "fp-dmg", true, enemyAnchor);
    log(`${p.name}: BANG!! instant one-shot`);
  } else {
    if (!freeSpeedload) p.energy = p.energy <= 1 ? 0 : 1;
    if (hasRelic(p, "hollow_points")) p.block += 4;
    playSfx("click");
    triggerScreenFx("fx-click");
    showBanner("*click*", "banner-click");
    target.dialog = randomFrom(ENEMY_COMMON_LINES.click);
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

  p.hand.splice(handIndex, 1);
  p.hasGun = false;
  p.gunBullets = 0;
  p.gunBluePos = 0;

  const dealt = damageEnemy(target, computePlayerAttack(p, 3), false, p);
  playSfx("yeet");
  triggerScreenFx("", "screen-shake");
  spawnFloatText(`-${dealt} YEET`, "fp-dmg", true, eIdx >= 0 ? { kind: "enemy", idx: eIdx } : null);
  showBanner(`YEET (${dealt} dmg)`, "banner-click");
  target.dialog = target.hp > 0 ? randomFrom(ENEMY_COMMON_LINES.thrown) : "bro killed me by throwing a gun";
  log(`${p.name} threw the gun for ${dealt} dmg. never getting another one.`);
  checkBattleEnd();
  syncOnline();
  render();
}

function getTapeablePairsInHand(p, excludeUid) {
  const pool = p.hand.filter((c) => c.uid !== excludeUid && c.id !== "gun" && c.level === 1);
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
    const potatoes = p.hand.filter((c) => c.id === "hot_potato");
    if (potatoes.length > 0) {
      let burn = 0;
      potatoes.forEach((c) => { burn += 2 * c.level; });
      p.hp = Math.max(0, p.hp - burn);
      playSfx("playerHurt");
      triggerScreenFx("fx-hurt", "screen-shake");
      spawnFloatText(`${p.name} -${burn} POTATO`, "fp-dmg", true, { kind: "player" });
      log(`${p.name} got burned by hot potato for ${burn} dmg!`);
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
    setTimeout(() => {
      if (g !== runGen) return;
      runEnemyPhase();
    }, 340);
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

    const varDef = ENEMY_VARIANTS[enemy.variantId || "normal"];
    const enemyAnchor = { kind: "enemy", idx: eIdx };
    let usedTaserThisTurn = false;

    if (enemy.fakeBillTimers.length > 0) {
      const remaining = [];
      for (const t of enemy.fakeBillTimers) {
        if (t - 1 <= 0) {
          enemy.doubleNextAttack = true;
          enemy.dialog = "WAIT THIS $100 IS FAKE?!";
          extraEvents.push("enemy realized $100 is fake (2x next!)");
        } else {
          remaining.push(t - 1);
        }
      }
      enemy.fakeBillTimers = remaining;
    }

    if (enemy.statuses.poisoned > 0) {
      damageEnemy(enemy, 2, true);
      enemy.statuses.poisoned -= 1;
      playSfx("poison");
      spawnFloatText("-2 PSN", "fp-heal", true, enemyAnchor);
      extraEvents.push("enemy took 2 poison dmg");
      log("enemy took 2 poison dmg");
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
      enemy.cards.filter((c) => c.id === "hot_potato").forEach((c) => {
        damageEnemy(enemy, 2 * c.level, true);
        spawnFloatText(`-${2 * c.level} POTATO`, "fp-warn", true, enemyAnchor);
        extraEvents.push(`stunned enemy burned -${2 * c.level}`);
      });
      if (enemy.statuses.oiled > 0) enemy.statuses.oiled -= 1;
      if (enemy.taserCooldown > 0) enemy.taserCooldown -= 1;
      syncOnline();
      render();
      continue;
    }

    const potatoIdx = enemy.cards.findIndex((c) => c.id === "hot_potato");
    if (potatoIdx !== -1) {
      const aliveP = livingPlayers();
      if (aliveP.length > 0) {
        const potato = enemy.cards.splice(potatoIdx, 1)[0];
        const victim = randomFrom(aliveP);
        victim.hand.push(potato);
        enemy.dialog = "catch!!";
        extraEvents.push(`hot potato -> ${victim.name}`);
      }
    }

    const tmpl = ENEMY_TYPES[enemy.typeId];
    for (const p of livingPlayers()) {
      for (let a = 0; a < enemy.attacksPerPlayer; a++) {
        if (g !== runGen) return;
        if (enemy.hp <= 0 || p.hp <= 0 || p.disconnected) break;
        enemy.attackingNow = true;

        if (enemy.cards.length > 0 && Math.random() < 0.35) {
          const idx = Math.floor(Math.random() * enemy.cards.length);
          const stolen = enemy.cards.splice(idx, 1)[0];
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
          log(enemy.dialog);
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
            enemy.dialog = "*yoink*";
            playSfx("snatch");
            spawnFloatText("YOINK!", "fp-warn", true, enemyAnchor);
            const msg = `racoon stole ${CARD_LIBRARY[stolen.id].name} from ${p.name}`;
            extraEvents.push(msg);
            log(msg);
            syncOnline();
            render();
            await waitMs(380);
            enemy.attackingNow = false;
            continue;
          }
        }

        if (tmpl.tripChance && Math.random() < tmpl.tripChance) {
          damageEnemy(enemy, 3, true);
          enemy.dialog = "WHOA *crash*";
          playSfx("hit");
          spawnFloatText("TRIPPED -3", "fp-warn", true, enemyAnchor);
          extraEvents.push(`${enemy.typeId} tripped (-3 hp)`);
          log(`${enemy.typeId} tripped (-3 hp)`);
          syncOnline();
          render();
          await waitMs(380);
          enemy.attackingNow = false;
          continue;
        }

        if (tmpl.hitChance && Math.random() >= tmpl.hitChance) {
          enemy.dialog = "*whiff*";
          spawnFloatText("MISS!", "fp-info", true, { kind: "player" });
          extraEvents.push(`${enemy.typeId} missed ${p.name}`);
          log(`${enemy.typeId} missed ${p.name}`);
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

        const lvlBonus = enemy.level - 1 + (enemy.rank === "boss" ? 1 : 0);
        let rawDmg = move.isTaxBill
          ? move.base + lvlBonus + Math.floor(countNonGunCards(p) / 3)
          : move.dmg !== undefined && !move.stun
          ? move.dmg
          : randomInt(move.min, move.max) + lvlBonus;

        rawDmg += enemy.statuses.annoyedAtk;
        if (enemy.doubleNextAttack) {
          rawDmg *= 2;
          enemy.doubleNextAttack = false;
        }

        const blocked = Math.min(p.block, rawDmg);
        const unblocked = rawDmg - blocked;
        p.block -= blocked;
        p.hp = Math.max(0, p.hp - unblocked);
        enemy.dialog = move.line;

        if (move.selfAnnoy) {
          enemy.statuses.annoyed += move.selfAnnoy;
          if (enemy.statuses.annoyedAtk === 0) enemy.statuses.annoyedAtk = 1;
        }
        if (move.selfBlock) enemy.block += move.selfBlock;

        if (unblocked > 0) {
          p.tookUnblockedDmgThisFight = true;
          if (varDef.poisonOnHit) {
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
              extraEvents.push(`${enemy.typeId} swiped ${CARD_LIBRARY[stolen.id].name}`);
            }
          }
        }

        if (move.embarrass && !hasRelic(p, "rubber_gloves")) {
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
        if (move.stun && !hasRelic(p, "rubber_gloves")) {
          p.statuses.stunned += move.stun;
          playerTotals[p.name].stunned = true;
          enemy.taserCooldown = 2;
          usedTaserThisTurn = true;
          gotStunned = true;
        }

        if (gotStunned) {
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

        log(`${enemy.typeId} ${move.line}`);
        syncOnline();
        render();
        await waitMs(400);
        if (g !== runGen) return;
        enemy.attackingNow = false;

        if (livingPlayers().length === 0) {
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
  if (combined.length > 0) log(combined.join(" | "));

  if (livingPlayers().length === 0) {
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
  state.activePlayerIdx = state.players.findIndex((p) => p.hp > 0 && !p.disconnected);
  beginPlayerTurn();
}

function stealPlayerCard(p) {
  for (const pile of [p.hand, p.drawPile, p.discardPile]) {
    const valid = pile.filter((c) => c.id !== "gun");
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
    const blocked = Math.min(targetPlayer.block, dmg);
    const unblocked = dmg - blocked;
    targetPlayer.block -= blocked;
    targetPlayer.hp = Math.max(0, targetPlayer.hp - unblocked);
    enemy.dialog = `used your ${def.name}!!`;
    extraEvents.push(`enemy used stolen ${def.name}`);
    return { unblocked, blocked };
  }
  if (def.block) {
    enemy.block += def.block * cardObj.level;
    enemy.dialog = `my ${def.name} now`;
    extraEvents.push(`enemy used stolen ${def.name} (+${def.block * cardObj.level} blk)`);
    return { unblocked: 0, blocked: 0 };
  }
  if (def.heal) {
    const amt = def.heal * cardObj.level;
    enemy.hp = Math.min(enemy.maxHp, enemy.hp + amt);
    enemy.dialog = `thanks for the ${def.name}`;
    extraEvents.push(`enemy healed with stolen ${def.name} (+${amt} hp)`);
    return { unblocked: 0, blocked: 0 };
  }
  enemy.dialog = `ate your ${def.name}`;
  extraEvents.push(`enemy used stolen ${def.name}`);
  return { unblocked: 0, blocked: 0 };
}

function checkPlayersDead() {
  if (livingPlayers().length === 0) {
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
  if (livingEnemies().length === 0 && !state.pendingReward && !state.pendingRelicPick) {
    state.busy = true;
    state.fightsWon += 1;
    playSfx("win");

    let variantBonusBux = 0;
    state.enemies.forEach((e) => {
      const v = ENEMY_VARIANTS[e.variantId || "normal"];
      if (v) variantBonusBux += v.bonusBux;
    });

    const baseBux =
      (state.nodeType === "boss"
        ? randomInt(75, 100)
        : state.nodeType === "elite"
        ? randomInt(45, 60)
        : randomInt(25, 35)) + variantBonusBux;

    const bonusNotes = [];
    state.players.forEach((p) => {
      if (p.disconnected) return;
      if (p.hp <= 0) {
        p.hp = Math.ceil(p.maxHp * 0.4);
      } else {
        healPlayer(p, 8 + (hasRelic(p, "bandaid_box") ? 5 : 0));
      }
      const mult = hasRelic(p, "lucky_coin") ? 1.3 : 1;
      let earned = Math.round(baseBux * mult);
      if (hasRelic(p, "piggy_bank") && !p.tookUnblockedDmgThisFight) {
        earned += 25;
        bonusNotes.push(`${p.name} +25$ piggy bank`);
      }
      p.bux += earned;
    });

    state.lastRelicsGained = [];
    const extraMsg = bonusNotes.length > 0 ? ` • ${bonusNotes.join(", ")}` : "";
    log(`victory! +${baseBux} le coin, +8 hp${extraMsg}`);
    syncOnline();
    render();

    const g = runGen;
    setTimeout(() => {
      if (g !== runGen) return;
      if (state.nodeType === "elite" || state.nodeType === "boss") {
        startRelicQueue(0, state.nodeType === "boss");
      } else {
        startRewardQueue(0);
      }
    }, 650);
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
  if (statuses.embarrassed > 0) add("st-embarrassed", "embarrassed", "embarrassed: -1 atk and -1 block gained for 1 turn (also dropped block by 1). does not stack.");
  if (statuses.oiled > 0) add("st-oiled", `oiled ${statuses.oiled}`, `oiled: slippery! takes bonus dmg from every hit for ${statuses.oiled} turn(s). stackable.`);
  if (extra.doubleNextAttack) add("st-double", "2x next atk", "realized the $100 bill is fake! next attack deals 2x damage.");
  if (extra.fakeBillTimers && extra.fakeBillTimers.length > 0) {
    const soonest = Math.min(...extra.fakeBillTimers);
    add("st-fake", `fake $100 (${soonest})`, `holding a counterfeit $100 bill. in ${soonest} turn(s) they get 2x next attack.`);
  }
  return frag;
}

function previewHoverTarget(cardObj, playerRef) {
  const units = els.enemiesRow.querySelectorAll(".enemy-unit");
  units.forEach((u) => u.classList.remove("aoe-target"));
  if (!cardObj) return;
  const def = CARD_LIBRARY[cardObj.id];
  const isAoe = Boolean(def && def.aoe) || (cardObj.id === "gun" && playerRef && playerRef.gunBluePos > 0);
  if (isAoe) {
    units.forEach((u, i) => {
      if (state.enemies[i] && state.enemies[i].hp > 0) u.classList.add("aoe-target");
    });
  }
}

function buildCardElement(cardObj, handIndex, isModalCard = false, tiltDeg = 0, playerRef = null) {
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
  div._cardObj = cardObj;
  div._ownerRef = p;
  if (!isModalCard) div.dataset.handIdx = String(handIndex);
  if (def.rarity === "rare") div.classList.add("rarity-rare");

  const cantAfford = !isModalCard && p.energy < cost;
  const gunSpent = !isModalCard && cardObj.id === "gun" && p.gunFiredThisTurn;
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
  }

  const fallbackBody = document.createElement("div");
  fallbackBody.className = "card-fallback-body";
  fallbackBody.innerHTML = `
    <div class="card-header"><span class="card-name">${def.name}${plus}</span><span class="card-cost">${cost}</span></div>
    <div class="card-art">${def.name}${plus}</div>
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
  const multi = state.enemies.length > 1;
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
  const multi = count > 1;
  const es = count <= 3 ? 1 : count === 4 ? 0.86 : count === 5 ? 0.74 : count === 6 ? 0.64 : 0.54;
  els.enemiesRow.style.setProperty("--es", String(es));
  els.enemiesRow.classList.toggle("many-enemies", count >= 7);

  state.enemies.forEach((enemy, idx) => {
    const tmpl = ENEMY_TYPES[enemy.typeId];
    const varDef = ENEMY_VARIANTS[enemy.variantId || "normal"];
    const unit = document.createElement("div");
    unit.className = "enemy-unit";
    if (enemy.hp <= 0) unit.classList.add("dead");
    if (multi && idx === state.targetEnemyIdx && enemy.hp > 0) unit.classList.add("targeted");

    unit.onclick = () => {
      if (enemy.hp > 0) {
        state.targetEnemyIdx = idx;
        updateEnemyTargetClasses();
      }
    };

    const topBars = document.createElement("div");
    topBars.className = "enemy-top-bars";

    if (varDef && varDef.label) {
      const vb = document.createElement("div");
      vb.className = `enemy-var-badge ${varDef.cssClass}`;
      vb.textContent = varDef.label;
      const vTip = document.createElement("span");
      vTip.className = "status-tip";
      vTip.textContent = varDef.desc;
      vb.appendChild(vTip);
      topBars.appendChild(vb);
    }

    const lv = document.createElement("div");
    lv.className = "enemy-lv-badge";
    if (enemy.rank === "elite") {
      lv.classList.add("elite");
      lv.textContent = `ELITE ${enemy.level || 1}`;
    } else if (enemy.rank === "boss") {
      lv.classList.add("boss");
      lv.textContent = `BOSS ${enemy.level || 1}`;
    } else {
      lv.textContent = `LV ${enemy.level || 1}`;
    }
    if (tmpl && tmpl.trait) {
      const tip = document.createElement("span");
      tip.className = "status-tip";
      tip.textContent = tmpl.trait;
      lv.appendChild(tip);
    }
    topBars.appendChild(lv);

    const hpBar = document.createElement("div");
    hpBar.className = "enemy-hp-bar";
    const pct = Math.max(0, (enemy.hp / enemy.maxHp) * 100);
    hpBar.innerHTML = `<div class="enemy-hp-fill" style="width:${pct}%"></div><span class="enemy-hp-text">${enemy.hp} / ${enemy.maxHp}</span>`;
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
    statusStrip.appendChild(buildStatusTags(enemy.statuses, { doubleNextAttack: enemy.doubleNextAttack, fakeBillTimers: enemy.fakeBillTimers }));
    if (statusStrip.childNodes.length > 0) unit.appendChild(statusStrip);

    const cardWrap = document.createElement("div");
    cardWrap.className = "enemy-card-wrap";
    if (varDef && varDef.cssClass) cardWrap.classList.add(varDef.cssClass);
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

    const imgClip = document.createElement("div");
    imgClip.className = "enemy-img-clip hidden";
    const img = document.createElement("img");
    img.className = "enemy-img";
    img.alt = "enemy";
    const fallback = document.createElement("div");
    fallback.className = "enemy-fallback";
    fallback.textContent = enemy.typeId;
    imgClip.appendChild(img);
    cardWrap.appendChild(imgClip);
    cardWrap.appendChild(fallback);
    unit.appendChild(cardWrap);

    loadArt(enemy.image, (workingUrl) => {
      img.src = workingUrl;
      imgClip.classList.remove("hidden");
      fallback.classList.add("hidden");
    });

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
    if (r.boss) pill.classList.add("boss-relic");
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

function render() {
  const p = viewedPlayer();
  const handPlayer = displayedPlayer();
  if (!p || !handPlayer) return;

  hideFloatingCardTip();

  const inNode = Boolean(
    state.pendingClassPick || state.pendingShop || state.pendingCampfire || state.pendingEvent
  );
  const hideCombatUi = inNode || Boolean(state.pendingPath);
  els.enemiesRow.classList.toggle("hidden", hideCombatUi);
  els.arenaNode.classList.toggle("hidden", !inNode);
  els.handScroll.classList.toggle("hidden", hideCombatUi);
  els.endTurnBtn.classList.toggle("hidden", hideCombatUi);

  if (els.mapBtn) {
    const canShowMap = Boolean(state.stageMap) && !state.pendingClassPick;
    els.mapBtn.classList.toggle("hidden", !canShowMap);
    const needsPick = Boolean(state.pendingPath);
    els.mapBtn.classList.toggle("map-btn-alert", needsPick && state.mapMinimized);
    els.mapBtn.textContent = needsPick && state.mapMinimized ? "MAP (!)" : "MAP";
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
  els.playerStatuses.appendChild(buildStatusTags(p.statuses));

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
    const tiltStep = count <= 5 ? 1.5 : Math.max(0.25, 4.5 / count);
    handPlayer.hand.forEach((cardObj, idx) => {
      els.hand.appendChild(buildCardElement(cardObj, idx, false, (idx - mid) * tiltStep, handPlayer));
    });
  }

  renderRemoteHovers();
}

window.addEventListener("resize", () => {
  hideFloatingCardTip();
  if (state.players.length > 0) render();
  if (els.mapOverlay && !els.mapOverlay.classList.contains("hidden") && typeof renderMapOverlay === "function") {
    renderMapOverlay();
  }
});

window.addEventListener("scroll", hideFloatingCardTip, true);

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
    if (state.modalMode === "viewer") closeModal();
    else showDevModal();
    return;
  }

  if (e.key === "Escape") {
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

  if ((e.key === "m" || e.key === "M") && state.stageMap && !state.pendingClassPick && !net.inLobby) {
    e.preventDefault();
    toggleMapOverlay();
    return;
  }

  if (state.modalMode) return;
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

  if (e.key >= "1" && e.key <= "9") {
    const idx = Number(e.key) - 1;
    const p = displayedPlayer();
    if (isMyTurn() && p && p.hand[idx]) playCard(idx);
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
  toggleMapOverlay();
};

els.mapOverlay.onclick = (e) => {
  if (e.target === els.mapOverlay) {
    if (state.pendingPath) state.mapMinimized = true;
    closeMapOverlay();
    render();
  }
};

els.settingsBtn.onclick = () => {
  accountState.statusMsg = "";
  showSettingsModal();
};

els.devBtn.onclick = () => {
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
  net.statusMsg = "";
  showOnlineModal();
};
els.modalOverlay.onclick = (e) => {
  if (e.target === els.modalOverlay && state.modalMode === "viewer" && !net.inLobby) closeModal();
};

preloadAllArt();
bootGameWithSaves();