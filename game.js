let uidCounter = 1;
const resolvedImages = new Map();
const pendingImageCallbacks = new Map();
const missingImages = new Set();
const RELAY_URL = "https://goofdeck.3rr0r-d3v.workers.dev";
const MAX_ROOM_PLAYERS = 8;
const RECONNECT_MS = 5 * 60 * 1000;

function getClientToken() {
  try {
    let tok = localStorage.getItem("goofdeck_client_token");
    if (!tok) {
      tok = Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("goofdeck_client_token", tok);
    }
    return tok;
  } catch (e) {
    return "tok_" + Math.random().toString(36).slice(2);
  }
}

const MY_CLIENT_TOKEN = getClientToken();

function saveReconnectInfo(roomCode, name) {
  try {
    localStorage.setItem(
      "goofdeck_reconnect",
      JSON.stringify({
        roomCode,
        name,
        token: MY_CLIENT_TOKEN,
        expiresAt: Date.now() + RECONNECT_MS
      })
    );
  } catch (e) {}
}

function getSavedReconnect() {
  try {
    const raw = localStorage.getItem("goofdeck_reconnect");
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !data.roomCode || !data.name || Date.now() > data.expiresAt) {
      localStorage.removeItem("goofdeck_reconnect");
      return null;
    }
    return data;
  } catch (e) {
    return null;
  }
}

function clearReconnectInfo() {
  try {
    localStorage.removeItem("goofdeck_reconnect");
  } catch (e) {}
}

let sfxEnabled = true;
let sfxVolume = 0.75;
try {
  const savedVol = localStorage.getItem("goofdeck_sfx_vol");
  if (savedVol !== null && !Number.isNaN(Number(savedVol))) {
    sfxVolume = Math.max(0, Math.min(1, Number(savedVol)));
    if (sfxVolume === 0) sfxEnabled = false;
  }
} catch (e) {}

function getRelayWsBase() {
  return RELAY_URL.trim().replace(/\/+$/, "").replace(/^http/i, "ws");
}

function loadArt(imgPath, onReady) {
  if (!imgPath) return;
  if (resolvedImages.has(imgPath)) {
    if (onReady) onReady(resolvedImages.get(imgPath));
    return;
  }
  if (missingImages.has(imgPath)) return;

  if (pendingImageCallbacks.has(imgPath)) {
    if (onReady) pendingImageCallbacks.get(imgPath).push(onReady);
    return;
  }

  pendingImageCallbacks.set(imgPath, onReady ? [onReady] : []);

  const altPath = imgPath.endsWith(".PNG")
    ? imgPath.slice(0, -4) + ".png"
    : imgPath.endsWith(".png")
    ? imgPath.slice(0, -4) + ".PNG"
    : null;

  const finishSuccess = (workingUrl) => {
    resolvedImages.set(imgPath, workingUrl);
    const cbs = pendingImageCallbacks.get(imgPath) || [];
    pendingImageCallbacks.delete(imgPath);
    cbs.forEach((fn) => fn(workingUrl));
  };

  const finishFail = () => {
    missingImages.add(imgPath);
    pendingImageCallbacks.delete(imgPath);
  };

  const tryUrl = (url, fallbackUrl) => {
    const loader = new Image();
    loader.onload = () => finishSuccess(url);
    loader.onerror = () => {
      if (fallbackUrl) {
        tryUrl(fallbackUrl, null);
      } else {
        finishFail();
      }
    };
    loader.src = url;
  };

  tryUrl(imgPath, altPath);
}

function playSfx(name, broadcast = true) {
  if (broadcast && net.mode === "host") {
    broadcastToClients({ type: "sfx", name });
  }
  if (sfxEnabled && sfxVolume > 0 && typeof SFX !== "undefined") {
    SFX.play(name);
  }
}

function triggerScreenFx(fxClass, shakeType = "", broadcast = true) {
  if (broadcast && net.mode === "host") {
    broadcastToClients({ type: "fx", fxClass, shakeType });
  }
  if (fxClass) {
    els.screenFx.className = "screen-fx";
    void els.screenFx.offsetWidth;
    els.screenFx.classList.add(fxClass);
  }
  if (shakeType) {
    els.gameContainer.classList.remove("screen-shake", "screen-shake-hard");
    void els.gameContainer.offsetWidth;
    els.gameContainer.classList.add(shakeType);
  }
}

function spawnFloatText(text, styleClass = "fp-dmg", broadcast = true) {
  if (broadcast && net.mode === "host") {
    broadcastToClients({ type: "float", text, styleClass });
  }
  const el = document.createElement("div");
  el.className = `float-pop ${styleClass}`;
  el.textContent = text;
  const rx = Math.round((Math.random() - 0.5) * 140);
  const rr = Math.round((Math.random() - 0.5) * 14);
  el.style.setProperty("--fx", `${rx}px`);
  el.style.setProperty("--fr", `${rr}deg`);
  els.floatLayer.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 880);
}

function makeCard(id, level = 1) {
  return { uid: uidCounter++, id, level };
}

function previewAtk(player, baseDmg, target, isModal, ignoreEmbarrassed = false) {
  if (isModal || !player) return { val: baseDmg, base: baseDmg };
  let val = baseDmg + (player.statuses ? player.statuses.annoyedAtk : 0);
  if (!ignoreEmbarrassed && player.statuses && player.statuses.embarrassed > 0) {
    val -= 1;
  }
  val = Math.max(0, val);
  if (target && target.hp > 0 && target.statuses && target.statuses.oiled > 0 && val > 0) {
    val += 2;
  }
  return { val, base: baseDmg };
}

function previewBlk(player, baseBlk, isModal, ignoreEmbarrassed = false) {
  if (isModal || !player) return { val: baseBlk, base: baseBlk };
  let val = baseBlk;
  if (!ignoreEmbarrassed && player.statuses && player.statuses.embarrassed > 0) {
    val -= 1;
  }
  return { val: Math.max(0, val), base: baseBlk };
}

function fmtStat(stat, html) {
  if (!html) return String(stat.val);
  if (stat.val > stat.base) return `<span class="stat-up">${stat.val}</span>`;
  if (stat.val < stat.base) return `<span class="stat-down">${stat.val}</span>`;
  return String(stat.val);
}

function getAoePreviewTarget(ctx) {
  if (!ctx || ctx.isModal) return null;
  const alive = livingEnemies();
  if (alive.length > 0 && alive.every((e) => e.statuses && e.statuses.oiled > 0)) {
    return alive[0];
  }
  return null;
}

const CARD_LIBRARY = {
  gun: {
    id: "gun",
    name: "the gun",
    cost: 1,
    rarity: "special",
    retain: true,
    getImage: (player) => `images/gun_${player.gunBullets}.PNG`,
    getDesc: () => "pull trigger for a chance to one-shot. stays in hand unless thrown."
  },

  gun_ammo: {
    id: "gun_ammo",
    name: "1 single bullet",
    cost: 1,
    rarity: "rare",
    image: "images/gun_ammo.PNG",
    getDesc: (lvl) => `RARE: loads +${lvl} bullet into the gun. consumed on use.`
  },

  stick: {
    id: "stick",
    name: "stick",
    cost: 1,
    rarity: "common",
    image: "images/stick.PNG",
    damage: 3,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 3 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} damage.`;
    }
  },

  stone: {
    id: "stone",
    name: "stone",
    cost: 1,
    rarity: "common",
    image: "images/stone.PNG",
    damage: 5,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 5 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} damage.`;
    }
  },

  slap: {
    id: "slap",
    name: "slap",
    cost: 1,
    rarity: "common",
    image: "images/slap.PNG",
    damage: 1,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 1 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} damage.`;
    }
  },

  punch: {
    id: "punch",
    name: "punch",
    cost: 1,
    rarity: "common",
    image: "images/punch.PNG",
    damage: 2,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 2 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} damage.`;
    }
  },

  shield: {
    id: "shield",
    name: "shield",
    cost: 1,
    rarity: "common",
    image: "images/shield.PNG",
    block: 5,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 5 * lvl, ctx.isModal);
      return `gain ${fmtStat(s, ctx.html)} block.`;
    }
  },

  bandaids: {
    id: "bandaids",
    name: "expired band-aids",
    cost: 1,
    rarity: "common",
    image: "images/bandaids.PNG",
    heal: 4,
    getDesc: (lvl) => `heal ${4 * lvl} hp.`
  },

  toilet_paper: {
    id: "toilet_paper",
    name: "bulk toilet paper",
    cost: 1,
    rarity: "uncommon",
    image: "images/toilet_paper.PNG",
    heal: 3,
    getDesc: (lvl, p, ctx = {}) => {
      if (!ctx.isModal && p && p.hand) {
        const total = p.hand.length * lvl;
        return `heal ${lvl} hp per card in hand (${total} hp now).`;
      }
      return `heal ${lvl} hp for every card in your hand.`;
    }
  },

  lunchbox: {
    id: "lunchbox",
    name: "stolen lunch",
    cost: 1,
    rarity: "uncommon",
    image: "images/lunchbox.PNG",
    heal: 6,
    getDesc: (lvl) => `heal ${6 * lvl} hp. in multiplayer, 25% chance a teammate steals it and heals instead.`
  },

  ultra_comfy_bed: {
    id: "ultra_comfy_bed",
    name: "ultra comfy bed",
    cost: 2,
    rarity: "uncommon",
    image: "images/ultra_comfy_bed.PNG",
    heal: 10,
    getDesc: (lvl) => `heal ${10 * lvl} hp, but become stunned for 1 turn.`
  },

  british_tea: {
    id: "british_tea",
    name: "british tea",
    cost: 1,
    rarity: "uncommon",
    image: "images/british_tea.PNG",
    heal: 7,
    getDesc: (lvl) => `heal ${7 * lvl} hp & draw ${lvl} card, but become embarrassed for 1 turn.`
  },

  tape: {
    id: "tape",
    name: "duct tape",
    cost: 1,
    rarity: "uncommon",
    image: "images/tape.PNG",
    getDesc: (lvl) => `combine 2 of the same non-taped card in hand into 1 upgraded (+${lvl}) card in your draw deck.`
  },

  drink: {
    id: "drink",
    name: "expired energy drink",
    cost: 0,
    rarity: "uncommon",
    image: "images/drink.PNG",
    getDesc: (lvl) => `gain ${1 + lvl} nrg now & +1 max nrg this fight. take 2 dmg, -3 nrg next turn, poisoned 1.`
  },

  fake_bill: {
    id: "fake_bill",
    name: "counterfeit $100 bill",
    cost: 1,
    rarity: "uncommon",
    image: "images/fake_bill.PNG",
    getDesc: (lvl) => `enemy skips ${lvl} turn (super rare chance to leave). 3 turns later they get 2x next atk.`
  },

  wallet: {
    id: "wallet",
    name: "stolen wallet",
    cost: 1,
    rarity: "uncommon",
    image: "images/wallet.PNG",
    getDesc: (lvl) => `draw ${lvl} card. if common, gain annoyed for 2 turns (+1 atk each turn).`
  },

  hot_potato: {
    id: "hot_potato",
    name: "hot potato",
    cost: 1,
    rarity: "uncommon",
    retain: true,
    image: "images/hot_potato.PNG",
    getDesc: (lvl) => `stays in hand; take ${2 * lvl} dmg at turn end if held. play to pass it to enemy.`
  },

  snatch: {
    id: "snatch",
    name: "snatch",
    cost: 2,
    rarity: "rare",
    image: "images/snatch.PNG",
    getDesc: (lvl, player) => {
      const base = player ? Math.max(1, 50 - player.snatchUsesThisFight * 5) : 50;
      const pct = Math.min(100, base + (lvl - 1) * 15);
      return `${pct}% chance to steal a random card from enemy (-5% each use this fight, min 1%).`;
    }
  },

  onion: {
    id: "onion",
    name: "onions",
    cost: 1,
    rarity: "common",
    image: "images/onion.PNG",
    damage: 3,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 3 * lvl, ctx.target, ctx.isModal);
      return `onions. deal ${fmtStat(s, ctx.html)} dmg. 35% chance to add another onions to your hand.`;
    }
  },

  sunscreen: {
    id: "sunscreen",
    name: "forgot the sunscreen",
    cost: 1,
    rarity: "uncommon",
    image: "images/sunscreen.PNG",
    getDesc: (lvl, p, ctx = {}) => {
      const blk = previewBlk(p, 6 * lvl, ctx.isModal, true);
      const dmg = previewAtk(p, 3 * lvl, ctx.target, ctx.isModal, true);
      return `i wasnt blushing!! cures embarrassed & poison, gain ${fmtStat(blk, ctx.html)} block, deal ${fmtStat(dmg, ctx.html)} dmg.`;
    }
  },

  oilrina: {
    id: "oilrina",
    name: "oilrina",
    cost: 1,
    rarity: "uncommon",
    image: "images/oilrina.PNG",
    getDesc: (lvl) => `cover enemy in oil for ${2 * lvl} turns (+2 dmg taken per hit). draw 1 card.`
  },

  bald: {
    id: "bald",
    name: "very bald",
    cost: 1,
    rarity: "uncommon",
    image: "images/bald.PNG",
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 2 * lvl, ctx.target, ctx.isModal);
      return `blinding glare. stun enemy for ${lvl} turn and deal ${fmtStat(s, ctx.html)} dmg.`;
    }
  },

  impersonate: {
    id: "impersonate",
    name: "yellow pfp",
    cost: 1,
    rarity: "uncommon",
    image: "images/impersonate.PNG",
    getDesc: (lvl) => `impersonation rules are just a suggestion. copy ${lvl} random non-gun card in hand.`
  },

  owner_10s: {
    id: "owner_10s",
    name: "owner for 10 seconds",
    cost: 2,
    rarity: "rare",
    image: "images/owner_10s.PNG",
    getDesc: (lvl, p, ctx = {}) => {
      const dmg = previewAtk(p, 8 * lvl, getAoePreviewTarget(ctx), ctx.isModal);
      const blk = previewBlk(p, 5 * lvl, ctx.isModal);
      return `deal ${fmtStat(dmg, ctx.html)} dmg to ALL enemies & gain ${fmtStat(blk, ctx.html)} block. vanishes for this fight.`;
    }
  },

  polycule: {
    id: "polycule",
    name: "the polycule",
    cost: 2,
    rarity: "rare",
    image: "images/polycule.PNG",
    getDesc: (lvl, p, ctx = {}) => {
      const hit = previewAtk(p, 2 * lvl, ctx.target, ctx.isModal);
      const total = { val: hit.val * 5, base: hit.base * 5 };
      return `siren head, baldi, beatles, freddy & lenin jump enemy for 5 hits of ${fmtStat(hit, ctx.html)} dmg (${fmtStat(total, ctx.html)} total).`;
    }
  },

  vc_killer: {
    id: "vc_killer",
    name: "joined the vc",
    cost: 1,
    rarity: "rare",
    image: "images/vc_killer.PNG",
    getDesc: (lvl, p, ctx = {}) => {
      const dmg = previewAtk(p, 4 * lvl, getAoePreviewTarget(ctx), ctx.isModal);
      return `deal ${fmtStat(dmg, ctx.html)} dmg to ALL enemies. chance for enemies to instantly dip (higher if low hp).`;
    }
  }
};

const REWARD_POOL = [
  "stick",
  "stone",
  "slap",
  "punch",
  "shield",
  "bandaids",
  "toilet_paper",
  "lunchbox",
  "ultra_comfy_bed",
  "british_tea",
  "tape",
  "drink",
  "fake_bill",
  "wallet",
  "hot_potato",
  "snatch",
  "onion",
  "sunscreen",
  "oilrina",
  "bald",
  "impersonate",
  "owner_10s",
  "polycule",
  "vc_killer"
];

const ENEMY_TYPES = {
  burglar: {
    id: "burglar",
    tier: 1,
    maxHp: 12,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.10,
    image: "images/enemy_burglar.PNG",
    introLines: ["hand over the goofballs", "nice deck u got there", "buhs", "onions", "sam is a liar"],
    hurtLines: ["ow wtf", "bro chill", "my sack!!", "not ram vaultman!!"],
    moves: [
      { id: "sack", label: "loot sack", min: 4, max: 6, line: "smacked u with a loot sack" }
    ]
  },

  racoon: {
    id: "racoon",
    tier: 1,
    maxHp: 10,
    startBlock: 0,
    attacksPerPlayer: 2,
    leaveChance: 0.14,
    image: "images/enemy_racoon.PNG",
    introLines: ["*hisses in trash*", "*rummages loudly*", "give me ur shinies", "onions"],
    hurtLines: ["*angry chittering*", "HISS", "hey!!"],
    moves: [
      { id: "trash", label: "trash throw", min: 2, max: 3, line: "threw garbage at u" },
      { id: "bite", label: "rabid bite", min: 2, max: 4, line: "bit your ankle" }
    ]
  },

  drunkguy: {
    id: "drunkguy",
    tier: 1,
    maxHp: 15,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.12,
    hitChance: 0.50,
    tripChance: 0.15,
    image: "images/enemy_drunkguy.PNG",
    introLines: ["*hic* i love u guys", "u lookin at me bro??", "hold my beer", "vo hasnt even played zato"],
    hurtLines: ["woah hey *hic*", "i barely felt that", "ouch bro"],
    moves: [
      { id: "punch", label: "sloppy punch (50%)", min: 5, max: 6, line: "threw a wild punch" },
      { id: "bottle", label: "beer bottle (50%)", min: 6, max: 8, line: "smacked u with a bottle" }
    ]
  },

  mallcop: {
    id: "mallcop",
    tier: 2,
    maxHp: 22,
    startBlock: 5,
    attacksPerPlayer: 1,
    leaveChance: 0.05,
    image: "images/enemy_mallcop.PNG",
    introLines: ["no running in the food court", "show me some id", "segway engaged", "267"],
    hurtLines: ["assaulting an officer!!", "backup!!", "ow my badge"],
    moves: [
      { id: "baton", label: "baton whack", min: 5, max: 7, line: "whacked u with a baton" },
      { id: "taser", label: "taser (stun!)", min: 3, max: 4, stun: 1, line: "tased u (stunned!)" }
    ]
  },

  taxauditor: {
    id: "taxauditor",
    tier: 3,
    maxHp: 35,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.02,
    image: "images/enemy_taxauditor.PNG",
    introLines: ["did u claim those cards?", "your receipts please", "audit time", "papa's special boy"],
    hurtLines: ["thats a penalty fee", "noted in your file", "unprofessional"],
    moves: [
      { id: "clipboard", label: "clipboard smack", min: 5, max: 7, line: "smacked u with a clipboard" },
      { id: "papers", label: "binded papers", min: 6, max: 8, line: "threw binded paper at u" },
      { id: "taxbill", label: "tax bill (+1/card)", base: 1, isTaxBill: true, line: "handed u a tax bill" }
    ]
  }
};

const ENEMY_COMMON_LINES = {
  click: ["LMAO IT WAS EMPTY", "nice click idiot", "bro forgot to load it", "awkward..."],
  thrown: ["DID U JUST THROW A GUN AT ME", "ow?? why throw that", "free gun lol"]
};

const net = {
  mode: "solo",
  ws: null,
  pingTimer: null,
  staleTimer: null,
  roomCode: "",
  myName: "goofball",
  myPlayerIdx: 0,
  clients: [],
  lobbyPlayers: [],
  reconnectSlots: {},
  inLobby: false,
  statusMsg: "",
  hoverStates: {},
  lastSentHover: ""
};

const state = {
  players: [],
  activePlayerIdx: 0,
  wave: 1,
  enemies: [],
  targetEnemyIdx: 0,
  battleLog: "your turn",
  pendingTape: null,
  pendingReward: null,
  gameOver: null,
  modalMode: null,
  busy: false
};

const els = {
  screenFx: document.getElementById("screen-fx"),
  gameContainer: document.getElementById("game-container"),
  floatLayer: document.getElementById("float-layer"),
  enemiesRow: document.getElementById("enemies-row"),
  remoteHoverBar: document.getElementById("remote-hover-bar"),
  partyBar: document.getElementById("party-bar"),
  activePlayerTag: document.getElementById("active-player-tag"),
  waveNum: document.getElementById("wave-num"),
  playerHpFill: document.getElementById("player-hp-fill"),
  playerHpText: document.getElementById("player-hp-text"),
  playerBlock: document.getElementById("player-block"),
  playerStatuses: document.getElementById("player-statuses"),
  drawPileBtn: document.getElementById("draw-pile-btn"),
  discardPileBtn: document.getElementById("discard-pile-btn"),
  deckBtn: document.getElementById("deck-btn"),
  sfxWrap: document.getElementById("sfx-wrap"),
  sfxBtn: document.getElementById("sfx-btn"),
  sfxVol: document.getElementById("sfx-vol"),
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
  modalActions: document.getElementById("modal-actions")
};

if (typeof SFX !== "undefined" && SFX.setVolume) {
  SFX.setVolume(sfxVolume);
}

function preloadAllArt() {
  for (let i = 0; i <= 6; i++) {
    loadArt(`images/gun_${i}.PNG`);
  }
  Object.values(CARD_LIBRARY).forEach((def) => {
    if (def.image) loadArt(def.image);
  });
  Object.values(ENEMY_TYPES).forEach((e) => {
    if (e.image) loadArt(e.image);
  });
  loadArt("images/card_blank.PNG", (workingUrl) => {
    document.querySelectorAll(".pile-card-bg").forEach((el) => {
      el.src = workingUrl;
      el.style.display = "";
    });
  });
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
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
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
  if (state.activePlayerIdx >= 0 && state.activePlayerIdx < state.players.length) {
    return state.activePlayerIdx;
  }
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

function getCardDesc(cardObj, playerRef, isModal = true, html = false) {
  const def = CARD_LIBRARY[cardObj.id];
  const lvl = cardObj.level || 1;
  const target = isModal ? null : getTargetEnemy();
  return def.getDesc(lvl, playerRef, { target, isModal, html });
}

function log(msg) {
  state.battleLog = msg;
  els.battleLog.textContent = msg;
}

function showBanner(text, type, broadcast = true) {
  els.effectBanner.textContent = text;
  els.effectBanner.className = `effect-banner ${type}`;
  setTimeout(() => {
    els.effectBanner.classList.add("hidden");
  }, 1050);

  if (broadcast && net.mode === "host") {
    broadcastToClients({ type: "banner", text, bannerType: type });
  }
}

function wsSend(payload) {
  if (net.ws && net.ws.readyState === WebSocket.OPEN) {
    net.ws.send(JSON.stringify(payload));
  }
}

function sendToClient(clientId, payload) {
  if (net.mode === "host") {
    wsSend({ ...payload, _to: clientId });
  }
}

function broadcastToClients(payload) {
  if (net.mode === "host") {
    wsSend(payload);
  }
}

function emitHover(hoverData) {
  if (net.mode === "solo") return;
  const serialized = JSON.stringify(hoverData || null);
  if (serialized === net.lastSentHover) return;
  net.lastSentHover = serialized;

  if (net.mode === "host") {
    if (hoverData) {
      net.hoverStates[0] = hoverData;
    } else {
      delete net.hoverStates[0];
    }
    broadcastToClients({ type: "hover", playerIdx: 0, hover: hoverData || null });
    renderRemoteHovers();
  } else if (net.mode === "client") {
    wsSend({ type: "hover", hover: hoverData || null });
  }
}

function renderRemoteHovers() {
  if (net.mode === "solo") {
    els.remoteHoverBar.classList.add("hidden");
    return;
  }

  els.remoteHoverBar.innerHTML = "";
  const shownHandIdx = displayedPlayerIdx();

  if (shownHandIdx !== net.myPlayerIdx) {
    const watchingPl = state.players[shownHandIdx];
    if (watchingPl) {
      const watchTag = document.createElement("div");
      watchTag.className = "watching-hand-tag";
      watchTag.textContent = `watching ${watchingPl.name}'s hand`;
      els.remoteHoverBar.appendChild(watchTag);
    }
  }

  Object.keys(net.hoverStates).forEach((key) => {
    const pIdx = Number(key);
    if (pIdx === net.myPlayerIdx || pIdx === shownHandIdx) return;
    const h = net.hoverStates[pIdx];
    const p = state.players[pIdx];
    if (!h || !p || h.scope !== "hand") return;

    const def = CARD_LIBRARY[h.cardId];
    if (!def) return;

    const chip = document.createElement("div");
    chip.className = "remote-hover-chip";

    const mini = document.createElement("div");
    mini.className = "remote-mini-card";
    mini.textContent = def.name;

    const plus = h.level > 1 ? ` +${h.level - 1}` : "";
    const txt = document.createElement("span");
    txt.textContent = `${p.name} hovering: ${def.name}${plus}`;

    chip.appendChild(mini);
    chip.appendChild(txt);
    els.remoteHoverBar.appendChild(chip);

    const imgPath = def.getImage ? def.getImage(p) : def.image;
    if (imgPath) {
      loadArt(imgPath, (workingUrl) => {
        if (!mini.isConnected) return;
        mini.textContent = "";
        const img = document.createElement("img");
        img.src = workingUrl;
        img.alt = def.name;
        mini.appendChild(img);
      });
    }
  });

  if (els.remoteHoverBar.children.length > 0) {
    els.remoteHoverBar.classList.remove("hidden");
  } else {
    els.remoteHoverBar.classList.add("hidden");
  }

  const handCardEls = els.hand.querySelectorAll(".card[data-hand-idx]");
  handCardEls.forEach((el) => {
    el.classList.remove("remote-hovered");
    el.querySelectorAll(".remote-picker-tag").forEach((t) => t.remove());
  });

  const modalCardEls = els.modalCards.querySelectorAll(".card[data-modal-idx]");
  modalCardEls.forEach((el) => {
    el.classList.remove("remote-hovered");
    el.querySelectorAll(".remote-picker-tag").forEach((t) => t.remove());
  });

  Object.keys(net.hoverStates).forEach((key) => {
    const pIdx = Number(key);
    if (pIdx === net.myPlayerIdx) return;
    const h = net.hoverStates[pIdx];
    const p = state.players[pIdx];
    if (!h || !p) return;

    if (h.scope === "hand" && pIdx === shownHandIdx && typeof h.index === "number") {
      const targetEl = els.hand.querySelector(`.card[data-hand-idx="${h.index}"]`);
      if (targetEl) {
        targetEl.classList.add("remote-hovered");
        const tag = document.createElement("div");
        tag.className = "remote-picker-tag";
        tag.textContent = p.name;
        targetEl.appendChild(tag);
      }
      return;
    }

    if (h.scope === "reward" || h.scope === "tape") {
      const targetEl = els.modalCards.querySelector(`.card[data-modal-idx="${h.index}"]`);
      if (targetEl) {
        targetEl.classList.add("remote-hovered");
        const tag = document.createElement("div");
        tag.className = "remote-picker-tag";
        tag.textContent = p.name;
        targetEl.appendChild(tag);
      }
    }
  });
}

function getSnapshot() {
  return {
    players: state.players,
    activePlayerIdx: state.activePlayerIdx,
    wave: state.wave,
    enemies: state.enemies,
    battleLog: state.battleLog,
    pendingTape: state.pendingTape,
    pendingReward: state.pendingReward,
    gameOver: state.gameOver,
    busy: state.busy
  };
}

function syncOnline() {
  if (net.mode === "host") {
    broadcastToClients({ type: "sync", snapshot: getSnapshot() });
  }
}

function applySnapshot(snap) {
  state.players = snap.players;
  state.activePlayerIdx = snap.activePlayerIdx;
  state.wave = snap.wave;
  state.enemies = snap.enemies;
  state.battleLog = snap.battleLog;
  state.pendingTape = snap.pendingTape;
  state.pendingReward = snap.pendingReward;
  state.gameOver = snap.gameOver;
  state.busy = snap.busy;

  els.battleLog.textContent = state.battleLog;
  render();
  syncModalsFromState();
  renderRemoteHovers();
}

function syncModalsFromState() {
  if (net.inLobby) return;

  if (state.gameOver) {
    showEndModal(state.gameOver.title, state.gameOver.subtitle);
    return;
  }

  if (state.pendingTape) {
    const canPick = net.mode === "solo" || state.pendingTape.playerIdx === net.myPlayerIdx;
    openDuctTapeModal(
      state.players[state.pendingTape.playerIdx],
      state.pendingTape.tapeLevel,
      state.pendingTape.pairIds,
      canPick
    );
    return;
  }

  if (state.pendingReward) {
    const canPick = net.mode === "solo" || state.pendingReward.playerIdx === net.myPlayerIdx;
    showRewardModal(
      state.players[state.pendingReward.playerIdx],
      state.pendingReward.choices,
      canPick
    );
    return;
  }

  if (state.modalMode && state.modalMode !== "viewer") {
    closeModal();
  }
}

function updateReconnectBtn() {
  if (!els.reconnectBtn) return;
  const saved = getSavedReconnect();
  if (net.mode === "solo" && saved) {
    els.reconnectBtn.textContent = `RECONNECT (${saved.roomCode})`;
    els.reconnectBtn.classList.remove("hidden");
  } else {
    els.reconnectBtn.classList.add("hidden");
  }
}

function destroyNet(keepStatusMsg = false) {
  const prevStatus = keepStatusMsg ? net.statusMsg : "";
  if (net.pingTimer) {
    clearInterval(net.pingTimer);
    net.pingTimer = null;
  }
  if (net.staleTimer) {
    clearInterval(net.staleTimer);
    net.staleTimer = null;
  }
  if (net.ws) {
    const oldWs = net.ws;
    net.ws = null;
    oldWs.onopen = null;
    oldWs.onmessage = null;
    oldWs.onclose = null;
    oldWs.onerror = null;
    try { oldWs.close(); } catch (e) {}
  }
  net.mode = "solo";
  net.roomCode = "";
  net.myPlayerIdx = 0;
  net.clients = [];
  net.lobbyPlayers = [];
  net.reconnectSlots = {};
  net.inLobby = false;
  net.statusMsg = prevStatus;
  net.hoverStates = {};
  net.lastSentHover = "";
  updateReconnectBtn();
}

function startClientKeepalive() {
  if (net.pingTimer) clearInterval(net.pingTimer);
  net.pingTimer = setInterval(() => {
    wsSend({ type: "heartbeat" });
  }, 10000);
}

function startHostMaintenance() {
  if (net.pingTimer) clearInterval(net.pingTimer);
  net.pingTimer = setInterval(() => {
    wsSend({ type: "ping" });
  }, 25000);

  if (net.staleTimer) clearInterval(net.staleTimer);
  net.staleTimer = setInterval(() => {
    const now = Date.now();
    Object.keys(net.reconnectSlots).forEach((tok) => {
      if (now > net.reconnectSlots[tok].expiresAt) {
        delete net.reconnectSlots[tok];
      }
    });
    const staleClients = net.clients.filter((c) => now - c.lastSeen > 32000);
    staleClients.forEach((c) => {
      sendToClient(c.clientId, { type: "joinError", msg: "timed out", _close: true });
      handleHostClientDisconnect(c.clientId);
    });
  }, 8000);
}

function pruneExpiredReconnectSlots() {
  const now = Date.now();
  Object.keys(net.reconnectSlots).forEach((tok) => {
    if (now > net.reconnectSlots[tok].expiresAt) {
      delete net.reconnectSlots[tok];
    }
  });
}

function handleHostClientDisconnect(clientId) {
  const idx = net.clients.findIndex((c) => c.clientId === clientId);
  if (idx === -1) return;
  const dropped = net.clients[idx];
  net.clients.splice(idx, 1);
  delete net.hoverStates[dropped.playerIdx];
  broadcastToClients({ type: "hover", playerIdx: dropped.playerIdx, hover: null });

  if (net.inLobby) {
    net.lobbyPlayers = net.lobbyPlayers.filter((lp) => lp.clientId !== clientId);
    net.clients.forEach((c, i) => {
      c.playerIdx = i + 1;
    });
    if (dropped.token) {
      net.reconnectSlots[dropped.token] = {
        inLobby: true,
        name: dropped.name,
        expiresAt: Date.now() + RECONNECT_MS
      };
    }
    broadcastToClients({
      type: "lobby",
      roomCode: net.roomCode,
      players: net.lobbyPlayers
    });
    showOnlineModal();
    return;
  }

  const p = state.players[dropped.playerIdx];
  if (!p) return;

  p.disconnected = true;
  if (dropped.token) {
    net.reconnectSlots[dropped.token] = {
      inLobby: false,
      playerIdx: dropped.playerIdx,
      name: p.name,
      wave: state.wave,
      expiresAt: Date.now() + RECONNECT_MS
    };
  }

  state.enemies.forEach((e) => {
    if (e.hp > 0) rollEnemyMoves(e);
  });

  log(`${p.name} left the room (can reconnect for 5m)`);

  if (livingPlayers().length === 0) {
    syncOnline();
    render();
    return;
  }

  if (state.pendingTape && state.pendingTape.playerIdx === dropped.playerIdx) {
    state.pendingTape = null;
  }

  if (state.pendingReward && state.pendingReward.playerIdx === dropped.playerIdx) {
    advanceRewardTurn();
    return;
  }

  if (state.activePlayerIdx === dropped.playerIdx) {
    advanceTurn();
    return;
  }

  syncOnline();
  render();
}

function hostOnlineRoom(playerName) {
  if (!RELAY_URL || RELAY_URL.includes("YOUR-SUBDOMAIN")) {
    net.statusMsg = "set RELAY_URL at the top of game.js to your Cloudflare Worker URL first";
    showOnlineModal();
    return;
  }

  const cleanHost = (playerName || "").trim().slice(0, 14);
  if (!cleanHost) {
    net.statusMsg = "enter a name first";
    showOnlineModal();
    return;
  }

  destroyNet();
  net.myName = cleanHost;
  net.roomCode = makeRoomCode();
  net.mode = "host";
  net.myPlayerIdx = 0;
  net.inLobby = true;
  net.statusMsg = "opening room...";
  net.lobbyPlayers = [{ name: net.myName, isHost: true, clientId: "host", token: MY_CLIENT_TOKEN }];
  showOnlineModal();

  const wsUrl = `${getRelayWsBase()}/room/${net.roomCode}?role=host`;
  const ws = new WebSocket(wsUrl);
  net.ws = ws;

  ws.onopen = () => {
    net.statusMsg = "";
    startHostMaintenance();
    showOnlineModal();
  };

  ws.onmessage = (evt) => {
    let data;
    try {
      data = JSON.parse(evt.data);
    } catch (e) {
      return;
    }
    if (!data || !data.type) return;

    const existingClient = data._from ? net.clients.find((c) => c.clientId === data._from) : null;
    if (existingClient) {
      existingClient.lastSeen = Date.now();
    }

    if (data.type === "heartbeat") return;

    if (data.type === "leaving") {
      if (data._from) handleHostClientDisconnect(data._from);
      return;
    }

    if (data.type === "join") {
      const cid = data._from;
      if (!cid) return;
      pruneExpiredReconnectSlots();

      const tok = data.token || "";
      const cleanName = (data.name || "").trim().slice(0, 14);
      if (!cleanName) {
        sendToClient(cid, { type: "joinError", msg: "enter a name first", _close: true });
        return;
      }

      if (tok) {
        const activeDup = net.clients.find((c) => c.token === tok);
        if (activeDup) {
          const oldCid = activeDup.clientId;
          activeDup.clientId = cid;
          activeDup.lastSeen = Date.now();
          sendToClient(oldCid, { type: "replaced", _close: true });

          if (net.inLobby) {
            const lp = net.lobbyPlayers.find((item) => item.clientId === oldCid);
            if (lp) lp.clientId = cid;
            broadcastToClients({
              type: "lobby",
              roomCode: net.roomCode,
              players: net.lobbyPlayers
            });
            showOnlineModal();
          } else {
            sendToClient(cid, {
              type: "start",
              playerIdx: activeDup.playerIdx,
              snapshot: getSnapshot()
            });
          }
          return;
        }
      }

      const savedSlot = tok ? net.reconnectSlots[tok] : null;
      if (savedSlot) {
        delete net.reconnectSlots[tok];

        if (!net.inLobby && !savedSlot.inLobby && typeof savedSlot.playerIdx === "number") {
          const p = state.players[savedSlot.playerIdx];
          if (p) {
            p.disconnected = false;
            if (savedSlot.wave !== state.wave && p.hp > 0) {
              p.hp = p.maxHp;
              p.block = 0;
              p.fightMaxEnergyBonus = 0;
              p.nextTurnEnergyPenalty = 0;
              p.energy = p.baseMaxEnergy;
              p.snatchUsesThisFight = 0;
              p.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 };
              p.drawPile = shuffle(p.masterDeck.map((c) => makeCard(c.id, c.level)));
              p.discardPile = [];
              p.hand = p.hasGun ? [makeCard("gun", 1)] : [];
              drawCards(p, Math.max(0, 5 - p.hand.length));
            }
            net.clients.push({
              clientId: cid,
              playerIdx: savedSlot.playerIdx,
              name: p.name,
              token: tok,
              lastSeen: Date.now()
            });
            state.enemies.forEach((e) => {
              if (e.hp > 0) rollEnemyMoves(e);
            });
            log(`${p.name} reconnected!`);
            playSfx("heal");
            sendToClient(cid, {
              type: "start",
              playerIdx: savedSlot.playerIdx,
              snapshot: getSnapshot()
            });
            syncOnline();
            render();
            return;
          }
        }
      }

      if (data.reconnect && !net.inLobby) {
        sendToClient(cid, { type: "joinError", msg: "reconnect window expired (5 mins)", _close: true });
        return;
      }

      if (!net.inLobby || net.lobbyPlayers.length >= MAX_ROOM_PLAYERS) {
        sendToClient(cid, { type: "joinError", msg: "room is full or already started", _close: true });
        return;
      }

      const duplicate = net.lobbyPlayers.some(
        (lp) => lp.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (duplicate) {
        sendToClient(cid, { type: "joinError", msg: `name "${cleanName}" is already taken! pick another`, _close: true });
        return;
      }

      const pIdx = net.lobbyPlayers.length;
      net.clients.push({
        clientId: cid,
        playerIdx: pIdx,
        name: cleanName,
        token: tok,
        lastSeen: Date.now()
      });
      net.lobbyPlayers.push({ name: cleanName, isHost: false, clientId: cid, token: tok });
      broadcastToClients({
        type: "lobby",
        roomCode: net.roomCode,
        players: net.lobbyPlayers
      });
      playSfx("heal", false);
      showOnlineModal();
      return;
    }

    if (data.type === "hover") {
      if (!existingClient) return;
      if (data.hover) {
        net.hoverStates[existingClient.playerIdx] = data.hover;
      } else {
        delete net.hoverStates[existingClient.playerIdx];
      }
      broadcastToClients({
        type: "hover",
        playerIdx: existingClient.playerIdx,
        hover: data.hover || null
      });
      renderRemoteHovers();
      return;
    }

    if (data.type === "action") {
      if (!existingClient) return;
      handleOnlineClientAction(existingClient.playerIdx, data);
      return;
    }

    if (data.type === "clientLeft") {
      if (data._from) handleHostClientDisconnect(data._from);
    }
  };

  ws.onerror = () => {
    net.statusMsg = "could not connect to relay worker";
    destroyNet(true);
    showOnlineModal();
  };

  ws.onclose = () => {
    if (net.mode === "host") {
      net.statusMsg = "room connection closed";
      destroyNet(true);
      showOnlineModal();
    }
  };
}

function joinOnlineRoom(playerName, rawCode, isReconnect = false) {
  if (!RELAY_URL || RELAY_URL.includes("YOUR-SUBDOMAIN")) {
    net.statusMsg = "set RELAY_URL at the top of game.js to your Cloudflare Worker URL first";
    showOnlineModal();
    return;
  }

  const cleanName = (playerName || "").trim().slice(0, 14);
  if (!cleanName) {
    net.statusMsg = "enter a name first";
    showOnlineModal();
    return;
  }

  const code = (rawCode || "").trim().toUpperCase();
  if (code.length < 4) {
    net.statusMsg = "enter the 5-letter room code";
    showOnlineModal();
    return;
  }

  destroyNet();
  net.myName = cleanName;
  net.roomCode = code;
  net.mode = "client";
  net.inLobby = true;
  net.statusMsg = isReconnect ? `reconnecting to ${code}...` : `connecting to ${code}...`;
  showOnlineModal();

  const wsUrl = `${getRelayWsBase()}/room/${code}?role=client`;
  const ws = new WebSocket(wsUrl);
  net.ws = ws;

  ws.onopen = () => {
    startClientKeepalive();
    wsSend({
      type: "join",
      name: net.myName,
      token: MY_CLIENT_TOKEN,
      reconnect: isReconnect
    });
  };

  ws.onmessage = (evt) => {
    let data;
    try {
      data = JSON.parse(evt.data);
    } catch (e) {
      return;
    }
    if (!data || !data.type) return;

    if (data.type === "replaced") {
      net.statusMsg = "connected on another tab";
      destroyNet(true);
      startRunWithNames(["P1"]);
      return;
    }

    if (data.type === "joinError") {
      if (
        data.msg === "room not found" ||
        data.msg === "reconnect window expired (5 mins)"
      ) {
        clearReconnectInfo();
      }
      net.statusMsg = data.msg;
      destroyNet(true);
      showOnlineModal();
      return;
    }

    if (data.type === "hostLeft") {
      clearReconnectInfo();
      net.statusMsg = "host closed the room";
      destroyNet(true);
      showOnlineModal();
      return;
    }

    if (data.type === "lobby") {
      net.roomCode = data.roomCode;
      net.lobbyPlayers = data.players;
      net.statusMsg = "";
      saveReconnectInfo(net.roomCode, net.myName);
      showOnlineModal();
      return;
    }

    if (data.type === "start") {
      net.myPlayerIdx = data.playerIdx;
      net.inLobby = false;
      net.hoverStates = {};
      saveReconnectInfo(net.roomCode, net.myName);
      closeModal();
      applySnapshot(data.snapshot);
      return;
    }

    if (data.type === "sync") {
      applySnapshot(data.snapshot);
      return;
    }

    if (data.type === "hover") {
      if (data.playerIdx === net.myPlayerIdx) return;
      if (data.hover) {
        net.hoverStates[data.playerIdx] = data.hover;
      } else {
        delete net.hoverStates[data.playerIdx];
      }
      renderRemoteHovers();
      return;
    }

    if (data.type === "banner") {
      showBanner(data.text, data.bannerType, false);
      return;
    }

    if (data.type === "sfx") {
      playSfx(data.name, false);
      return;
    }

    if (data.type === "fx") {
      triggerScreenFx(data.fxClass, data.shakeType, false);
      return;
    }

    if (data.type === "float") {
      spawnFloatText(data.text, data.styleClass, false);
    }
  };

  ws.onerror = () => {
    net.statusMsg = "connection failed";
    destroyNet(true);
    showOnlineModal();
  };

  ws.onclose = () => {
    if (net.mode === "client") {
      net.statusMsg = "disconnected from room";
      destroyNet(true);
      showOnlineModal();
    }
  };
}

function reconnectOnlineRoom() {
  const saved = getSavedReconnect();
  if (!saved) {
    updateReconnectBtn();
    showOnlineModal();
    return;
  }
  joinOnlineRoom(saved.name, saved.roomCode, true);
}

function sendClientAction(payload) {
  if (net.mode === "client") {
    wsSend({ type: "action", ...payload });
  }
}

function handleOnlineClientAction(playerIdx, data) {
  if (data.action === "pickTape") {
    if (state.pendingTape && state.pendingTape.playerIdx === playerIdx) {
      applyDuctTapeChoice(playerIdx, data.cardId);
    }
    return;
  }

  if (data.action === "pickReward") {
    if (state.pendingReward && state.pendingReward.playerIdx === playerIdx) {
      applyRewardChoice(playerIdx, data.cardId);
    }
    return;
  }

  if (data.action === "skipReward") {
    if (state.pendingReward && state.pendingReward.playerIdx === playerIdx) {
      advanceRewardTurn();
    }
    return;
  }

  if (state.busy || state.activePlayerIdx !== playerIdx) return;

  if (typeof data.targetEnemyIdx === "number") {
    state.targetEnemyIdx = data.targetEnemyIdx;
  }

  if (data.action === "playCard") {
    executePlayCard(playerIdx, data.handIndex, data.targetEnemyIdx);
  } else if (data.action === "throwGun") {
    executeThrowGun(playerIdx, data.handIndex, data.targetEnemyIdx);
  } else if (data.action === "endTurn") {
    finishPlayerTurn(false);
  }
}

function startOnlineRunFromHost() {
  if (net.mode !== "host") return;
  net.inLobby = false;
  net.hoverStates = {};
  net.reconnectSlots = {};
  const names = net.lobbyPlayers.map((lp) => lp.name);
  startRunWithNames(names);

  const snap = getSnapshot();
  net.clients.forEach((c) => {
    sendToClient(c.clientId, {
      type: "start",
      playerIdx: c.playerIdx,
      snapshot: snap
    });
  });
}

function createPlayer(name) {
  return {
    name,
    hp: 40,
    maxHp: 40,
    block: 0,
    energy: 3,
    baseMaxEnergy: 3,
    fightMaxEnergyBonus: 0,
    nextTurnEnergyPenalty: 0,
    hasGun: true,
    gunBullets: 0,
    gunFiredThisTurn: false,
    snatchUsesThisFight: 0,
    disconnected: false,
    statuses: {
      stunned: 0,
      poisoned: 0,
      annoyed: 0,
      annoyedAtk: 0,
      embarrassed: 0
    },
    masterDeck: [
      makeCard("stick"),
      makeCard("stick"),
      makeCard("punch"),
      makeCard("punch"),
      makeCard("slap"),
      makeCard("stone"),
      makeCard("shield"),
      makeCard("shield"),
      makeCard("bandaids")
    ],
    drawPile: [],
    hand: [],
    discardPile: []
  };
}

function rollEnemyLevel(waveNum) {
  if (waveNum <= 2) return 1;
  const base = 1 + Math.floor((waveNum - 1) / 3);
  return Math.max(1, base + (Math.random() < 0.25 ? 1 : 0));
}

function createEnemy(typeId, idx, waveNum) {
  const tmpl = ENEMY_TYPES[typeId];
  const level = rollEnemyLevel(waveNum);
  const playerCount = Math.max(1, livingPlayers().length || state.players.length);
  const levelHp = Math.round(tmpl.maxHp * (1 + (level - 1) * 0.25));
  const playerHpMult = 1 + (playerCount - 1) * 0.8;
  const hp = Math.max(10, Math.round(levelHp * playerHpMult));
  const startBlk = tmpl.startBlock > 0 ? tmpl.startBlock + (level - 1) * 2 : 0;

  const hiddenCards = [];
  if (typeId === "burglar" && Math.random() < 0.4) {
    hiddenCards.push(makeCard(randomFrom(["wallet", "stone", "stick", "slap", "onion", "bandaids"])));
  }

  const enemy = {
    uid: uidCounter++,
    typeId,
    level,
    hp,
    maxHp: hp,
    block: startBlk,
    attacksPerPlayer: tmpl.attacksPerPlayer || 1,
    taserCooldown: 0,
    image: tmpl.image,
    dialog: randomFrom(tmpl.introLines),
    intentText: "",
    nextMoves: [],
    cards: hiddenCards,
    statuses: {
      stunned: 0,
      poisoned: 0,
      annoyed: 0,
      annoyedAtk: 0,
      oiled: 0
    },
    fakeBillTimers: [],
    doubleNextAttack: false,
    tilt: idx % 2 === 0 ? -1.4 : 1.4,
    shakeNow: false
  };

  rollEnemyMoves(enemy);
  return enemy;
}

function pickAllowedEnemyMove(enemy) {
  const tmpl = ENEMY_TYPES[enemy.typeId];
  const allowed =
    enemy.taserCooldown > 0
      ? tmpl.moves.filter((m) => !m.stun)
      : tmpl.moves;
  const pool = allowed.length > 0 ? allowed : tmpl.moves;
  return randomFrom(pool);
}

function rollEnemyMoves(enemy) {
  const move = pickAllowedEnemyMove(enemy);
  const lvlBonus = enemy.level - 1;
  const dmg = move.isTaxBill
    ? move.base + lvlBonus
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

  if (move.isTaxBill) {
    enemy.intentText = `tax bill (+1/card)${mult > 1 ? " [2X]" : ""}${xTag}`;
  } else {
    const shown = (dmg + bonus) * mult;
    enemy.intentText = `${move.label}: ${shown}${xTag}`;
  }
}

function spawnWaveEnemies(waveNum) {
  const tier1 = ["burglar", "racoon", "drunkguy"];
  const tier12 = ["burglar", "racoon", "drunkguy", "mallcop"];
  const list = [];

  if (waveNum === 1) {
    list.push(createEnemy(randomFrom(tier1), 0, waveNum));
  } else if (waveNum === 2) {
    if (Math.random() < 0.4) {
      list.push(createEnemy("mallcop", 0, waveNum));
    } else {
      list.push(createEnemy(randomFrom(tier1), 0, waveNum));
      if (Math.random() < 0.5) list.push(createEnemy(randomFrom(tier1), 1, waveNum));
    }
  } else if (waveNum === 3) {
    list.push(createEnemy(randomFrom(tier12), 0, waveNum));
    list.push(createEnemy(randomFrom(tier1), 1, waveNum));
  } else if (waveNum === 4) {
    if (Math.random() < 0.35) {
      list.push(createEnemy("taxauditor", 0, waveNum));
    } else {
      list.push(createEnemy(randomFrom(tier12), 0, waveNum));
      list.push(createEnemy(randomFrom(tier12), 1, waveNum));
    }
  } else {
    const count = waveNum >= 7 && Math.random() < 0.45 ? 3 : 2;
    let auditorCount = 0;
    const maxAuditors = waveNum >= 12 ? 2 : 1;

    for (let i = 0; i < count; i++) {
      let pick;
      if (auditorCount < maxAuditors && Math.random() < 0.22) {
        pick = "taxauditor";
        auditorCount += 1;
      } else if (auditorCount > 0 && waveNum < 8) {
        pick = randomFrom(tier1);
      } else {
        pick = randomFrom(tier12);
      }
      list.push(createEnemy(pick, i, waveNum));
    }
  }

  return list;
}

function startRunWithNames(names) {
  state.wave = 1;
  state.players = names.map((n) => createPlayer(n));
  state.activePlayerIdx = 0;
  state.pendingTape = null;
  state.pendingReward = null;
  state.gameOver = null;
  net.hoverStates = {};
  closeModal();
  startBattle(1);
}

function startNewRun() {
  if (net.mode === "host") {
    const keepNames = state.players.filter((p) => !p.disconnected).map((p) => p.name);
    startRunWithNames(keepNames.length > 0 ? keepNames : [net.myName]);
    syncOnline();
    return;
  }
  startRunWithNames(["P1"]);
}

function startBattle(waveNum) {
  state.wave = waveNum;
  state.busy = false;
  state.pendingTape = null;
  state.pendingReward = null;
  net.hoverStates = {};

  state.players.forEach((p) => {
    if (p.disconnected) return;
    p.hp = p.maxHp;
    p.block = 0;
    p.fightMaxEnergyBonus = 0;
    p.nextTurnEnergyPenalty = 0;
    p.energy = p.baseMaxEnergy;
    p.snatchUsesThisFight = 0;
    p.statuses = {
      stunned: 0,
      poisoned: 0,
      annoyed: 0,
      annoyedAtk: 0,
      embarrassed: 0
    };
    p.drawPile = shuffle(p.masterDeck.map((c) => makeCard(c.id, c.level)));
    p.discardPile = [];
    p.hand = p.hasGun ? [makeCard("gun", 1)] : [];
    if (p.hp > 0) {
      drawCards(p, Math.max(0, 5 - p.hand.length));
    }
  });

  state.enemies = spawnWaveEnemies(waveNum);
  state.targetEnemyIdx = 0;

  const firstAlive = state.players.findIndex((p) => p.hp > 0 && !p.disconnected);
  state.activePlayerIdx = firstAlive === -1 ? 0 : firstAlive;
  log(`wave ${state.wave} started`);
  beginPlayerTurn();
}

function getEffectiveMaxEnergy(p) {
  return p.baseMaxEnergy + p.fightMaxEnergyBonus;
}

function beginPlayerTurn() {
  const p = activePlayer();
  if (!p || p.hp <= 0 || p.disconnected) {
    advanceTurn();
    return;
  }

  p.statuses.embarrassed = 0;

  if (p.statuses.poisoned > 0) {
    p.hp = Math.max(0, p.hp - 2);
    p.statuses.poisoned -= 1;
    playSfx("poison");
    triggerScreenFx("fx-poison", "screen-shake");
    spawnFloatText(`${p.name} -2 PSN`, "fp-dmg");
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
  p.energy = Math.max(0, maxE - p.nextTurnEnergyPenalty);
  p.nextTurnEnergyPenalty = 0;
  p.gunFiredThisTurn = false;

  if (p.hand.length < 5) {
    drawCards(p, 5 - p.hand.length);
  }

  if (p.statuses.stunned > 0) {
    p.statuses.stunned -= 1;
    state.busy = true;
    playSfx("stun");
    triggerScreenFx("fx-stun", "screen-shake");
    showBanner(`${p.name} STUNNED!`, "banner-click");
    log(`${p.name} is stunned and skips their turn!`);
    syncOnline();
    render();
    setTimeout(() => {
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
  const all = [...p.hand, ...p.drawPile, ...p.discardPile];
  return all.filter((c) => c.id !== "gun").length;
}

function computePlayerAttack(p, baseDmg) {
  let dmg = baseDmg + p.statuses.annoyedAtk;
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

function damageEnemy(enemy, amount, ignoreBlock = false) {
  if (!enemy || enemy.hp <= 0) return 0;
  let dmg = amount;
  if (!ignoreBlock && enemy.statuses.oiled > 0 && dmg > 0) {
    dmg += 2;
  }
  const dealt = dmg;
  if (!ignoreBlock && enemy.block > 0) {
    const blocked = Math.min(enemy.block, dmg);
    enemy.block -= blocked;
    dmg -= blocked;
  }
  enemy.hp = Math.max(0, enemy.hp - dmg);
  enemy.shakeNow = true;
  if (enemy.hp > 0) {
    const tmpl = ENEMY_TYPES[enemy.typeId];
    enemy.dialog = randomFrom(tmpl.hurtLines);
  } else {
    enemy.dialog = "x_x";
  }
  return dealt;
}

function playCard(handIndex) {
  if (!isMyTurn()) return;
  emitHover(null);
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
  const target = getTargetEnemy(targetIdx);

  if (p.energy < def.cost) {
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
    fireGun(p, target);
    checkBattleEnd();
    syncOnline();
    render();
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
    p.energy -= def.cost;
    p.hand.splice(handIndex, 1);
    p.discardPile.push(cardObj);
    state.pendingTape = { playerIdx, tapeLevel: cardObj.level, pairIds: pairs };
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }

  p.energy -= def.cost;
  p.hand.splice(handIndex, 1);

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
      spawnFloatText("+1 BULLET", "fp-warn");
      log(`${p.name} loaded a bullet into the gun`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "bandaids") {
    p.discardPile.push(cardObj);
    const amt = 4 * cardObj.level;
    healPlayer(p, amt);
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP`, "fp-heal");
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
    spawnFloatText(`+${amt} HP`, "fp-heal");
    log(`${p.name} wrapped in bulk toilet paper (+${amt} hp)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "lunchbox") {
    p.discardPile.push(cardObj);
    const amt = 6 * cardObj.level;
    const others = livingPlayers().filter((pl) => pl !== p);
    if (others.length > 0 && Math.random() < 0.25) {
      const thief = randomFrom(others);
      healPlayer(thief, amt);
      playSfx("snatch");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${thief.name} +${amt} HP`, "fp-heal");
      log(`${thief.name} stole ${p.name}'s lunch (+${amt} hp)!`);
    } else {
      healPlayer(p, amt);
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`+${amt} HP`, "fp-heal");
      log(`${p.name} ate stolen lunch (+${amt} hp)`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "ultra_comfy_bed") {
    p.discardPile.push(cardObj);
    const amt = 10 * cardObj.level;
    healPlayer(p, amt);
    p.statuses.stunned += 1;
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP (ZZZ)`, "fp-heal");
    log(`${p.name} napped in ultra comfy bed (+${amt} hp, stunned 1 turn)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "british_tea") {
    p.discardPile.push(cardObj);
    const amt = 7 * cardObj.level;
    healPlayer(p, amt);
    drawCards(p, cardObj.level);
    p.statuses.embarrassed = 1;
    p.block = Math.max(0, p.block - 1);
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${amt} HP (BRI'ISH)`, "fp-heal");
    log(`${p.name} drank british tea (+${amt} hp, drew ${cardObj.level}, embarrassed)`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "drink") {
    const gainE = 1 + cardObj.level;
    p.energy += gainE;
    p.fightMaxEnergyBonus += 1;
    p.nextTurnEnergyPenalty += 3;
    p.statuses.poisoned += 1;
    p.hp = Math.max(0, p.hp - 2);
    p.discardPile.push(cardObj);
    playSfx("poison");
    triggerScreenFx("fx-poison", "screen-shake");
    spawnFloatText(`+${gainE} NRG / -2 HP`, "fp-warn");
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
      if (Math.random() < leaveChance) {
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
        spawnFloatText("SKIPPED!", "fp-warn");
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
      spawnFloatText("ANNOYED!", "fp-warn");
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
      spawnFloatText("HOT POTATO!", "fp-warn");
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
    const baseChance = Math.max(1, 50 - p.snatchUsesThisFight * 5);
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
      spawnFloatText("SNATCH MISSED", "fp-info");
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
      dealt = damageEnemy(target, computePlayerAttack(p, 3 * cardObj.level), false);
      target.dialog = "onions??";
    }
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(`-${dealt} ONIONS`, "fp-dmg");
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
    const blk = computePlayerBlockGain(p, 6 * cardObj.level);
    p.block += blk;
    let dealt = 0;
    if (target) {
      dealt = damageEnemy(target, computePlayerAttack(p, 3 * cardObj.level), false);
    }
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${blk} BLK / -${dealt}`, "fp-heal");
    log(`${p.name} wasnt blushing (cured statuses, +${blk} blk, -${dealt} dmg)`);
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
    spawnFloatText("OILED!", "fp-warn");
    log(`${p.name} oiled the enemy (+2 dmg per hit) and drew 1`);
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "bald") {
    p.discardPile.push(cardObj);
    let dealt = 0;
    if (target) {
      dealt = damageEnemy(target, computePlayerAttack(p, 2 * cardObj.level), false);
      target.statuses.stunned += cardObj.level;
      target.dialog = "MY EYES!! SO BALD!!";
      rollEnemyMoves(target);
    }
    playSfx("stun");
    triggerScreenFx("fx-bang", "screen-shake");
    spawnFloatText("BLINDED!", "fp-warn");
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
      spawnFloatText("IMPERSONATED!", "fp-info");
      log(`${p.name} copied ${copiedNames.join(", ")} with yellow pfp`);
    } else {
      drawCards(p, 1);
      log(`${p.name} used yellow pfp (nothing to copy, drew 1)`);
    }
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "owner_10s") {
    const blk = computePlayerBlockGain(p, 5 * cardObj.level);
    p.block += blk;
    const dmg = computePlayerAttack(p, 8 * cardObj.level);
    livingEnemies().forEach((e) => {
      damageEnemy(e, dmg, false);
    });
    playSfx("bang");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("OWNER ABUSE!", "banner-bang");
    log(`${p.name} held owner for 10 seconds (${dmg} dmg to all, +${blk} blk)`);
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
        total += damageEnemy(target, computePlayerAttack(p, 2 * cardObj.level), false);
      }
      target.dialog = "WHY IS FREDY FAZBEAR HERE";
    }
    playSfx("hit");
    triggerScreenFx("", "screen-shake-hard");
    spawnFloatText(`-${total} (5 HITS!)`, "fp-dmg");
    log(`${p.name}'s polycule jumped enemy for ${total} total dmg!`);
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  if (cardObj.id === "vc_killer") {
    p.discardPile.push(cardObj);
    const dmg = computePlayerAttack(p, 4 * cardObj.level);
    let dipped = 0;
    livingEnemies().forEach((e) => {
      damageEnemy(e, dmg, false);
      if (e.hp > 0) {
        const dipChance = e.hp <= e.maxHp * 0.5 ? 0.30 : 0.12;
        if (Math.random() < dipChance) {
          e.hp = 0;
          e.dialog = "*left the vc*";
          dipped += 1;
        }
      }
    });
    playSfx("hit");
    triggerScreenFx("fx-click", "screen-shake");
    if (dipped > 0) {
      showBanner("KILLED THE VC!", "banner-bang");
      log(`${p.name} joined the vc: ${dmg} dmg to all & ${dipped} instantly dipped!`);
    } else {
      spawnFloatText(`-${dmg} ALL`, "fp-dmg");
      log(`${p.name} joined the vc: ${dmg} dmg to all enemies`);
    }
    checkBattleEnd();
    syncOnline();
    render();
    return;
  }

  const effects = [];
  if (def.damage && target) {
    const dealt = damageEnemy(target, computePlayerAttack(p, def.damage * cardObj.level), false);
    playSfx("hit");
    triggerScreenFx("", "screen-shake");
    spawnFloatText(`-${dealt}`, "fp-dmg");
    effects.push(`${dealt} dmg`);
  }
  if (def.block) {
    const blk = computePlayerBlockGain(p, def.block * cardObj.level);
    p.block += blk;
    playSfx("block");
    triggerScreenFx("fx-block");
    spawnFloatText(`+${blk} BLK`, "fp-blk");
    effects.push(`+${blk} block`);
  }
  if (effects.length > 0) {
    log(`${p.name} used ${def.name}: ${effects.join(", ")}`);
  }

  p.discardPile.push(cardObj);
  checkBattleEnd();
  syncOnline();
  render();
}

function fireGun(p, target) {
  if (p.gunBullets <= 0) {
    p.energy = p.energy <= 1 ? 0 : 1;
    p.statuses.embarrassed = 1;
    p.block = Math.max(0, p.block - 1);
    playSfx("click");
    triggerScreenFx("fx-click", "screen-shake");
    showBanner("*click*", "banner-click");
    target.dialog = randomFrom(ENEMY_COMMON_LINES.click);
    log(`${p.name} fired an empty gun... embarrassed (-1 blk, -1 atk)`);
    return;
  }

  const roll = Math.floor(Math.random() * 6);
  if (roll < p.gunBullets) {
    p.gunBullets -= 1;
    p.energy = 0;
    playSfx("bang");
    triggerScreenFx("fx-bang", "screen-shake-hard");
    showBanner("BANG!!", "banner-bang");
    damageEnemy(target, 9999, true);
    log(`${p.name}: BANG!! instant one-shot`);
  } else {
    p.energy = p.energy <= 1 ? 0 : 1;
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

  p.hand.splice(handIndex, 1);
  p.hasGun = false;
  p.gunBullets = 0;

  const dealt = damageEnemy(target, computePlayerAttack(p, 3), false);
  playSfx("yeet");
  triggerScreenFx("", "screen-shake");
  spawnFloatText(`-${dealt} YEET`, "fp-dmg");
  showBanner(`YEET (${dealt} dmg)`, "banner-click");
  if (target.hp > 0) {
    target.dialog = randomFrom(ENEMY_COMMON_LINES.thrown);
  } else {
    target.dialog = "bro killed me by throwing a gun";
  }
  log(`${p.name} threw the gun for ${dealt} dmg. never getting another one.`);
  checkBattleEnd();
  syncOnline();
  render();
}

function getTapeablePairsInHand(p, excludeUid) {
  const pool = p.hand.filter(
    (c) => c.uid !== excludeUid && c.id !== "gun" && c.level === 1
  );
  const counts = {};
  pool.forEach((c) => {
    counts[c.id] = (counts[c.id] || 0) + 1;
  });
  return Object.keys(counts).filter((id) => counts[id] >= 2);
}

function removeNonTapedPairFromHand(p, cardId) {
  const removed = [];
  for (let i = p.hand.length - 1; i >= 0 && removed.length < 2; i--) {
    if (p.hand[i].id === cardId && p.hand[i].level === 1) {
      removed.push(p.hand.splice(i, 1)[0]);
    }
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

function applyDuctTapeChoice(playerIdx, cardId) {
  if (!state.pendingTape || state.pendingTape.playerIdx !== playerIdx) return;
  const p = state.players[playerIdx];
  const tapeLevel = state.pendingTape.tapeLevel;
  const def = CARD_LIBRARY[cardId];

  const removed = removeNonTapedPairFromHand(p, cardId);
  if (removed.length < 2) {
    state.pendingTape = null;
    closeModal();
    syncOnline();
    render();
    return;
  }

  const newLevel = 1 + tapeLevel;
  const upgraded = makeCard(cardId, newLevel);

  p.drawPile.push(upgraded);
  p.drawPile = shuffle(p.drawPile);

  removeFromMasterDeck(p, cardId, 2, true);
  p.masterDeck.push(makeCard(cardId, newLevel));

  playSfx("tape");
  spawnFloatText(`TAPED +${newLevel - 1}!`, "fp-warn");
  state.pendingTape = null;
  emitHover(null);
  log(`${p.name} duct taped 2x ${def.name} from hand -> ${def.name} +${newLevel - 1} in draw deck`);
  closeModal();
  syncOnline();
  render();
}

function openDuctTapeModal(p, tapeLevel, pairIds, canPick) {
  state.modalMode = "tape";
  els.modalTitle.textContent = canPick ? "duct tape" : `${p.name} is duct taping...`;
  els.modalSubtitle.textContent = canPick
    ? "pick a non-taped pair from your hand to combine into 1 upgraded card"
    : `watching ${p.name} pick which cards to tape`;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  pairIds.forEach((cardId, idx) => {
    const def = CARD_LIBRARY[cardId];
    const previewCard = makeCard(cardId, 1 + tapeLevel);
    const wrap = document.createElement("div");
    wrap.className = "reward-wrap";

    const cardEl = buildCardElement(previewCard, -1, true, 0, p);
    cardEl.dataset.modalIdx = String(idx);
    if (!canPick) {
      cardEl.classList.add("view-only");
    } else {
      cardEl.onmouseenter = () => emitHover({ scope: "tape", cardId, level: 1 + tapeLevel, index: idx });
      cardEl.onmouseleave = () => emitHover(null);
      cardEl.onclick = () => {
        emitHover(null);
        if (net.mode === "client") {
          sendClientAction({ action: "pickTape", cardId });
        } else {
          applyDuctTapeChoice(state.pendingTape.playerIdx, cardId);
        }
      };
    }

    const caption = document.createElement("div");
    caption.className = "reward-caption";
    caption.textContent = `2x ${def.name} -> ${def.name} +${tapeLevel}`;

    wrap.appendChild(cardEl);
    wrap.appendChild(caption);
    els.modalCards.appendChild(wrap);
  });

  els.modalOverlay.classList.remove("hidden");
  renderRemoteHovers();
}

function finishPlayerTurn(wasStunned = false) {
  const p = activePlayer();
  if (!wasStunned && p && p.hp > 0 && !p.disconnected) {
    const potatoes = p.hand.filter((c) => c.id === "hot_potato");
    if (potatoes.length > 0) {
      let burn = 0;
      potatoes.forEach((c) => {
        burn += 2 * c.level;
      });
      p.hp = Math.max(0, p.hp - burn);
      playSfx("playerHurt");
      triggerScreenFx("fx-hurt", "screen-shake");
      spawnFloatText(`${p.name} -${burn} POTATO`, "fp-dmg");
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
      if (CARD_LIBRARY[c.id].retain) {
        kept.push(c);
      } else {
        p.discardPile.push(c);
      }
    }
    p.hand = kept;
    drawCards(p, Math.max(0, 5 - p.hand.length));
  }

  syncOnline();
  render();
  advanceTurn();
}

function advanceTurn() {
  let nextIdx = state.activePlayerIdx + 1;
  while (
    nextIdx < state.players.length &&
    (state.players[nextIdx].hp <= 0 || state.players[nextIdx].disconnected)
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
    setTimeout(() => {
      runEnemyPhase();
    }, 400);
  }
}

function runEnemyPhase() {
  const extraEvents = [];
  const playerTotals = {};
  state.players.forEach((p) => {
    playerTotals[p.name] = { dmg: 0, blocked: 0, stunned: false, touched: false };
  });

  let anyHurt = false;
  let anyBlock = false;
  let anyStun = false;

  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;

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
      extraEvents.push("enemy took 2 poison dmg");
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
      const heldPotatoes = enemy.cards.filter((c) => c.id === "hot_potato");
      heldPotatoes.forEach((c) => {
        damageEnemy(enemy, 2 * c.level, true);
        extraEvents.push(`stunned enemy burned -${2 * c.level}`);
      });
      if (enemy.statuses.oiled > 0) enemy.statuses.oiled -= 1;
      if (enemy.taserCooldown > 0) enemy.taserCooldown -= 1;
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
        if (enemy.hp <= 0 || p.hp <= 0 || p.disconnected) break;

        if (enemy.cards.length > 0 && Math.random() < 0.35) {
          const idx = Math.floor(Math.random() * enemy.cards.length);
          const stolen = enemy.cards.splice(idx, 1)[0];
          const res = useEnemyStolenCard(enemy, stolen, p, extraEvents);
          if (res.unblocked > 0) {
            playerTotals[p.name].dmg += res.unblocked;
            playerTotals[p.name].touched = true;
            anyHurt = true;
          }
          if (res.blocked > 0) {
            playerTotals[p.name].blocked += res.blocked;
            playerTotals[p.name].touched = true;
            anyBlock = true;
          }
          continue;
        }

        if (enemy.typeId === "racoon" && Math.random() < 0.10) {
          const stolen = stealPlayerCard(p);
          if (stolen) {
            enemy.cards.push(stolen);
            enemy.dialog = "*yoink*";
            playSfx("snatch");
            extraEvents.push(`racoon stole ${CARD_LIBRARY[stolen.id].name} from ${p.name}`);
            continue;
          }
        }

        if (enemy.typeId === "drunkguy") {
          if (Math.random() < tmpl.tripChance) {
            damageEnemy(enemy, 3, true);
            enemy.dialog = "WHOA *crash*";
            playSfx("hit");
            spawnFloatText("TRIPPED -3", "fp-warn");
            extraEvents.push("drunk guy tripped (-3 hp)");
            continue;
          }
          if (Math.random() >= tmpl.hitChance) {
            enemy.dialog = "*whiff*";
            spawnFloatText("MISS!", "fp-info");
            extraEvents.push(`drunk guy missed ${p.name}`);
            continue;
          }
        }

        let move = a === 0 && enemy.nextMoves[0] ? enemy.nextMoves[0] : pickAllowedEnemyMove(enemy);
        if (move.stun && (usedTaserThisTurn || enemy.taserCooldown > 0)) {
          move = pickAllowedEnemyMove({ ...enemy, taserCooldown: 2 });
        }

        const lvlBonus = enemy.level - 1;
        let rawDmg = move.isTaxBill
          ? move.base + lvlBonus + countNonGunCards(p)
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

        playerTotals[p.name].dmg += unblocked;
        playerTotals[p.name].blocked += blocked;
        playerTotals[p.name].touched = true;

        if (unblocked > 0) anyHurt = true;
        else if (blocked > 0) anyBlock = true;

        if (move.stun) {
          p.statuses.stunned += move.stun;
          playerTotals[p.name].stunned = true;
          enemy.taserCooldown = 2;
          usedTaserThisTurn = true;
          anyStun = true;
        }
      }
    }

    if (!usedTaserThisTurn && enemy.taserCooldown > 0) {
      enemy.taserCooldown -= 1;
    }
    if (enemy.statuses.oiled > 0) {
      enemy.statuses.oiled -= 1;
    }
  }

  if (anyStun) {
    playSfx("stun");
    triggerScreenFx("fx-stun", "screen-shake");
  } else if (anyHurt) {
    playSfx("playerHurt");
    triggerScreenFx("fx-hurt", "screen-shake");
  } else if (anyBlock) {
    playSfx("block");
    triggerScreenFx("fx-block");
  }

  const logParts = [];
  state.players.forEach((p) => {
    const t = playerTotals[p.name];
    if (!t || !t.touched) return;
    let line = "";
    if (t.dmg > 0 && t.blocked > 0) {
      line = `${p.name} took ${t.dmg} dmg (blocked ${t.blocked})`;
    } else if (t.dmg > 0) {
      line = `${p.name} took ${t.dmg} dmg`;
    } else if (t.blocked > 0) {
      line = `${p.name} blocked ${t.blocked} dmg`;
    }
    if (t.stunned) {
      line = line ? `${line} & STUNNED` : `${p.name} STUNNED`;
    }
    if (line) logParts.push(line);
  });

  const combined = [...logParts, ...extraEvents];
  if (combined.length > 0) {
    log(combined.join(" | "));
  }

  if (livingPlayers().length === 0) {
    playSfx("lose");
    state.gameOver = { title: "u died lol", subtitle: `u made it to wave ${state.wave}` };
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

  state.enemies.forEach((e) => {
    if (e.hp > 0) rollEnemyMoves(e);
  });

  const firstAlive = state.players.findIndex((p) => p.hp > 0 && !p.disconnected);
  state.activePlayerIdx = firstAlive;
  beginPlayerTurn();
}

function stealPlayerCard(p) {
  const piles = [p.hand, p.drawPile, p.discardPile];
  for (const pile of piles) {
    const valid = pile.filter((c) => c.id !== "gun");
    if (valid.length > 0) {
      const pick = randomFrom(valid);
      const idx = pile.indexOf(pick);
      pile.splice(idx, 1);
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
  if (livingEnemies().length === 0 && !state.pendingReward) {
    state.busy = true;
    playSfx("win");
    syncOnline();
    setTimeout(() => {
      startRewardQueue(0);
    }, 650);
  }
}

function rollRewardChoices() {
  const choices = [];
  if (Math.random() < 0.06) {
    choices.push("gun_ammo");
  }
  while (choices.length < 3) {
    const pick = randomFrom(REWARD_POOL);
    if (!choices.includes(pick)) choices.push(pick);
  }
  return choices;
}

function startRewardQueue(startIdx) {
  let idx = startIdx;
  while (
    idx < state.players.length &&
    (state.players[idx].hp <= 0 || state.players[idx].disconnected)
  ) {
    idx += 1;
  }

  if (idx >= state.players.length) {
    state.pendingReward = null;
    closeModal();
    startBattle(state.wave + 1);
    return;
  }

  state.pendingReward = {
    playerIdx: idx,
    choices: rollRewardChoices()
  };
  syncOnline();
  syncModalsFromState();
}

function applyRewardChoice(playerIdx, cardId) {
  if (!state.pendingReward || state.pendingReward.playerIdx !== playerIdx) return;
  const p = state.players[playerIdx];
  p.masterDeck.push(makeCard(cardId, 1));
  playSfx("card");
  emitHover(null);
  advanceRewardTurn();
}

function advanceRewardTurn() {
  if (!state.pendingReward) return;
  startRewardQueue(state.pendingReward.playerIdx + 1);
}

function showRewardModal(p, choices, canPick) {
  state.modalMode = "reward";
  els.modalTitle.textContent =
    state.players.length > 1
      ? `wave ${state.wave} cleared — ${p.name}`
      : `wave ${state.wave} cleared`;
  els.modalSubtitle.textContent = canPick
    ? "pick 1 card for your deck"
    : `watching ${p.name} pick a card...`;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  choices.forEach((cardId, idx) => {
    const def = CARD_LIBRARY[cardId];
    const cardObj = makeCard(cardId, 1);
    const wrap = document.createElement("div");
    wrap.className = "reward-wrap";

    const cardEl = buildCardElement(cardObj, -1, true, 0, p);
    cardEl.dataset.modalIdx = String(idx);

    if (!canPick) {
      cardEl.classList.add("view-only");
    } else {
      cardEl.onmouseenter = () => emitHover({ scope: "reward", cardId, level: 1, index: idx });
      cardEl.onmouseleave = () => emitHover(null);
      cardEl.onclick = () => {
        emitHover(null);
        if (net.mode === "client") {
          sendClientAction({ action: "pickReward", cardId });
        } else {
          applyRewardChoice(state.pendingReward.playerIdx, cardId);
        }
      };
    }

    const caption = document.createElement("div");
    caption.className = "reward-caption";
    caption.textContent = `${def.name} - ${getCardDesc(cardObj, p, true, false)}`;

    wrap.appendChild(cardEl);
    wrap.appendChild(caption);
    els.modalCards.appendChild(wrap);
  });

  if (canPick) {
    const skipBtn = document.createElement("button");
    skipBtn.className = "modal-btn";
    skipBtn.textContent = "skip";
    skipBtn.onclick = () => {
      emitHover(null);
      if (net.mode === "client") {
        sendClientAction({ action: "skipReward" });
      } else {
        advanceRewardTurn();
      }
    };
    els.modalActions.appendChild(skipBtn);
  }

  els.modalOverlay.classList.remove("hidden");
  renderRemoteHovers();
}

function showPileViewer(title, subtitle, cardList) {
  if (state.modalMode && state.modalMode !== "viewer") return;
  const p = viewedPlayer();

  state.modalMode = "viewer";
  els.modalTitle.textContent = title;
  els.modalSubtitle.textContent = subtitle;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  if (cardList.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-pile-msg";
    empty.textContent = "nothing in here";
    els.modalCards.appendChild(empty);
  } else {
    cardList.forEach((cardObj) => {
      const def = CARD_LIBRARY[cardObj.id];
      const wrap = document.createElement("div");
      wrap.className = "reward-wrap";

      const cardEl = buildCardElement(cardObj, -1, true, 0, p);
      cardEl.classList.add("view-only");

      const caption = document.createElement("div");
      caption.className = "reward-caption";
      const plus = cardObj.level > 1 ? ` +${cardObj.level - 1}` : "";
      caption.textContent = `${def.name}${plus} - ${getCardDesc(cardObj, p, true, false)}`;

      wrap.appendChild(cardEl);
      wrap.appendChild(caption);
      els.modalCards.appendChild(wrap);
    });
  }

  const closeBtn = document.createElement("button");
  closeBtn.className = "modal-btn";
  closeBtn.textContent = "close";
  closeBtn.onclick = closeModal;
  els.modalActions.appendChild(closeBtn);

  els.modalOverlay.classList.remove("hidden");
}

function returnToLobby() {
  if (net.mode !== "host") return;
  emitHover(null);
  net.hoverStates = {};
  net.reconnectSlots = {};
  state.busy = true;
  state.pendingTape = null;
  state.pendingReward = null;
  state.gameOver = null;
  log("host returned to lobby (waiting to start...)");
  syncOnline();
  showBanner("BACK TO LOBBY", "banner-click");

  net.inLobby = true;
  net.clients.forEach((c, i) => {
    c.playerIdx = i + 1;
  });
  net.lobbyPlayers = [
    { name: net.myName, isHost: true, clientId: "host", token: MY_CLIENT_TOKEN },
    ...net.clients.map((c) => ({ name: c.name, isHost: false, clientId: c.clientId, token: c.token }))
  ];
  broadcastToClients({
    type: "lobby",
    roomCode: net.roomCode,
    players: net.lobbyPlayers
  });
  showOnlineModal();
}

function showOnlineModal() {
  state.modalMode = "viewer";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  if (net.mode !== "solo" && !net.inLobby) {
    if (
      net.mode === "client" &&
      state.busy &&
      state.battleLog === "host returned to lobby (waiting to start...)"
    ) {
      els.modalTitle.textContent = `room ${net.roomCode}`;
      els.modalSubtitle.textContent = "host is restarting — waiting for host to start...";

      const list = document.createElement("div");
      list.className = "lobby-list";
      net.lobbyPlayers.forEach((lp) => {
        const pill = document.createElement("div");
        pill.className = "lobby-player-pill";
        pill.textContent = `${lp.name}${lp.isHost ? " (host)" : ""}`;
        list.appendChild(pill);
      });
      els.modalCustom.appendChild(list);

      const leaveBtn = document.createElement("button");
      leaveBtn.className = "modal-btn modal-btn-red";
      leaveBtn.textContent = "leave room (back to solo)";
      leaveBtn.onclick = () => {
        saveReconnectInfo(net.roomCode, net.myName);
        wsSend({ type: "leaving" });
        destroyNet();
        startRunWithNames(["P1"]);
      };
      els.modalActions.appendChild(leaveBtn);

      els.modalOverlay.classList.remove("hidden");
      return;
    }

    els.modalTitle.textContent = `online room: ${net.roomCode}`;
    els.modalSubtitle.textContent =
      net.mode === "host" ? "you are hosting this game" : "connected to host";

    const list = document.createElement("div");
    list.className = "lobby-list";
    state.players.forEach((p, idx) => {
      const pill = document.createElement("div");
      pill.className = "lobby-player-pill";
      const dcTag = p.disconnected ? " (dc)" : "";
      pill.textContent = `${p.name}${idx === net.myPlayerIdx ? " (you)" : ""}${dcTag}`;
      list.appendChild(pill);
    });
    els.modalCustom.appendChild(list);

    if (net.mode === "host") {
      const lobbyBtn = document.createElement("button");
      lobbyBtn.className = "modal-btn modal-btn-green";
      lobbyBtn.textContent = "restart / back to lobby (invite more)";
      lobbyBtn.onclick = returnToLobby;
      els.modalActions.appendChild(lobbyBtn);
    }

    const leaveBtn = document.createElement("button");
    leaveBtn.className = "modal-btn modal-btn-red";
    leaveBtn.textContent = "leave room (back to solo)";
    leaveBtn.onclick = () => {
      if (net.mode === "client") {
        saveReconnectInfo(net.roomCode, net.myName);
        wsSend({ type: "leaving" });
      }
      destroyNet();
      startRunWithNames(["P1"]);
    };
    els.modalActions.appendChild(leaveBtn);

    const closeBtn = document.createElement("button");
    closeBtn.className = "modal-btn";
    closeBtn.textContent = "close";
    closeBtn.onclick = closeModal;
    els.modalActions.appendChild(closeBtn);

    els.modalOverlay.classList.remove("hidden");
    return;
  }

  if (net.inLobby && net.mode === "host") {
    els.modalTitle.textContent = "hosting online room";
    els.modalSubtitle.textContent = `send this join code to your friends (up to ${MAX_ROOM_PLAYERS} players):`;

    const codeBox = document.createElement("div");
    codeBox.className = "lobby-code-box";
    codeBox.textContent = net.roomCode;
    els.modalCustom.appendChild(codeBox);

    const copyBtn = document.createElement("button");
    copyBtn.className = "modal-btn";
    copyBtn.textContent = "copy join code";
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(net.roomCode);
      copyBtn.textContent = "copied!";
      setTimeout(() => { copyBtn.textContent = "copy join code"; }, 1200);
    };
    els.modalCustom.appendChild(copyBtn);

    const list = document.createElement("div");
    list.className = "lobby-list";
    net.lobbyPlayers.forEach((lp) => {
      const pill = document.createElement("div");
      pill.className = "lobby-player-pill";
      pill.textContent = `${lp.name}${lp.isHost ? " (host)" : ""}`;
      list.appendChild(pill);
    });
    els.modalCustom.appendChild(list);

    if (net.statusMsg) {
      const st = document.createElement("div");
      st.className = "lobby-status";
      st.textContent = net.statusMsg;
      els.modalCustom.appendChild(st);
    }

    const startBtn = document.createElement("button");
    startBtn.className = "modal-btn modal-btn-green";
    startBtn.textContent = `start game (${net.lobbyPlayers.length} player${net.lobbyPlayers.length > 1 ? "s" : ""})`;
    startBtn.onclick = startOnlineRunFromHost;
    els.modalActions.appendChild(startBtn);

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "modal-btn modal-btn-red";
    cancelBtn.textContent = "close room";
    cancelBtn.onclick = () => {
      destroyNet();
      if (state.busy) {
        startRunWithNames(["P1"]);
      } else {
        closeModal();
        render();
      }
    };
    els.modalActions.appendChild(cancelBtn);

    els.modalOverlay.classList.remove("hidden");
    return;
  }

  if (net.inLobby && net.mode === "client") {
    els.modalTitle.textContent = `room ${net.roomCode}`;
    els.modalSubtitle.textContent = "waiting for host to start the game...";

    const list = document.createElement("div");
    list.className = "lobby-list";
    net.lobbyPlayers.forEach((lp) => {
      const pill = document.createElement("div");
      pill.className = "lobby-player-pill";
      pill.textContent = `${lp.name}${lp.isHost ? " (host)" : ""}`;
      list.appendChild(pill);
    });
    els.modalCustom.appendChild(list);

    if (net.statusMsg) {
      const st = document.createElement("div");
      st.className = "lobby-status";
      st.textContent = net.statusMsg;
      els.modalCustom.appendChild(st);
    }

    const leaveBtn = document.createElement("button");
    leaveBtn.className = "modal-btn modal-btn-red";
    leaveBtn.textContent = "cancel";
    leaveBtn.onclick = () => {
      saveReconnectInfo(net.roomCode, net.myName);
      wsSend({ type: "leaving" });
      destroyNet();
      closeModal();
      render();
    };
    els.modalActions.appendChild(leaveBtn);

    els.modalOverlay.classList.remove("hidden");
    return;
  }

  els.modalTitle.textContent = "online multiplayer";
  els.modalSubtitle.textContent = "host a room for a join code, or join a friend's code";

  const saved = getSavedReconnect();
  if (saved) {
    const minsLeft = Math.max(1, Math.ceil((saved.expiresAt - Date.now()) / 60000));
    const recBtn = document.createElement("button");
    recBtn.className = "modal-btn modal-btn-green";
    recBtn.textContent = `reconnect to ${saved.roomCode} as ${saved.name} (${minsLeft}m left)`;
    recBtn.onclick = reconnectOnlineRoom;
    els.modalCustom.appendChild(recBtn);
  }

  const nameRow = document.createElement("div");
  nameRow.className = "lobby-row";
  const nameInput = document.createElement("input");
  nameInput.className = "lobby-input";
  nameInput.placeholder = "your name";
  nameInput.value = net.myName;
  nameInput.maxLength = 14;
  nameRow.appendChild(nameInput);
  els.modalCustom.appendChild(nameRow);

  const hostBtn = document.createElement("button");
  hostBtn.className = "modal-btn modal-btn-green";
  hostBtn.textContent = "host room (get join code)";
  hostBtn.onclick = () => hostOnlineRoom(nameInput.value);
  els.modalCustom.appendChild(hostBtn);

  const joinRow = document.createElement("div");
  joinRow.className = "lobby-row";
  const codeInput = document.createElement("input");
  codeInput.className = "lobby-input lobby-code-input";
  codeInput.placeholder = "CODE";
  codeInput.maxLength = 6;
  const joinBtn = document.createElement("button");
  joinBtn.className = "modal-btn";
  joinBtn.textContent = "join room";
  joinBtn.onclick = () => joinOnlineRoom(nameInput.value, codeInput.value, false);
  joinRow.appendChild(codeInput);
  joinRow.appendChild(joinBtn);
  els.modalCustom.appendChild(joinRow);

  if (net.statusMsg) {
    const st = document.createElement("div");
    st.className = "lobby-status";
    st.textContent = net.statusMsg;
    els.modalCustom.appendChild(st);
  }

  const closeBtn = document.createElement("button");
  closeBtn.className = "modal-btn";
  closeBtn.textContent = "close";
  closeBtn.onclick = closeModal;
  els.modalActions.appendChild(closeBtn);

  els.modalOverlay.classList.remove("hidden");
}

function showEndModal(title, subtitle) {
  state.modalMode = "gameover";
  els.modalTitle.textContent = title;
  els.modalSubtitle.textContent = subtitle;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  if (net.mode === "client") {
    const waitMsg = document.createElement("div");
    waitMsg.className = "empty-pile-msg";
    waitMsg.textContent = "waiting for host to restart...";
    els.modalCustom.appendChild(waitMsg);
  } else {
    const restartBtn = document.createElement("button");
    restartBtn.className = "modal-btn";
    restartBtn.textContent = "go again";
    restartBtn.onclick = startNewRun;
    els.modalActions.appendChild(restartBtn);
  }

  els.modalOverlay.classList.remove("hidden");
}

function closeModal() {
  state.modalMode = null;
  els.modalOverlay.classList.add("hidden");
  emitHover(null);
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

  if (statuses.stunned > 0) {
    add("st-stun", `stun ${statuses.stunned}`, `stunned: skips next ${statuses.stunned} turn(s). stackable.`);
  }
  if (statuses.poisoned > 0) {
    add("st-poison", `psn ${statuses.poisoned}`, `poisoned: takes 2 dmg at the start of each turn for ${statuses.poisoned} turn(s). stackable.`);
  }
  if (statuses.annoyed > 0) {
    add(
      "st-annoyed",
      `annoyed ${statuses.annoyed} (+${statuses.annoyedAtk})`,
      `annoyed: gains +1 atk each turn while active (currently +${statuses.annoyedAtk} atk, ${statuses.annoyed} turn(s) left). stackable.`
    );
  }
  if (statuses.embarrassed > 0) {
    add(
      "st-embarrassed",
      "embarrassed",
      "embarrassed: -1 atk and -1 block gained for 1 turn (also dropped block by 1). does not stack."
    );
  }
  if (statuses.oiled > 0) {
    add(
      "st-oiled",
      `oiled ${statuses.oiled}`,
      `oiled: slippery from oilrina! takes +2 bonus dmg from every hit for ${statuses.oiled} turn(s). stackable.`
    );
  }
  if (extra.doubleNextAttack) {
    add("st-double", "2x next atk", "realized the $100 bill is fake! next attack deals 2x damage.");
  }
  if (extra.fakeBillTimers && extra.fakeBillTimers.length > 0) {
    const soonest = Math.min(...extra.fakeBillTimers);
    add("st-fake", `fake $100 (${soonest})`, `holding a counterfeit $100 bill. in ${soonest} turn(s) they realize it's fake and get 2x next attack.`);
  }
  return frag;
}

function buildCardElement(cardObj, handIndex, isModalCard = false, tiltDeg = 0, playerRef = null) {
  const p = playerRef || viewedPlayer();
  const def = CARD_LIBRARY[cardObj.id];
  const lvl = cardObj.level || 1;
  const plus = lvl > 1 ? ` +${lvl - 1}` : "";
  const descHtml = getCardDesc(cardObj, p, isModalCard, true);
  const watchingOther =
    !isModalCard && net.mode !== "solo" && displayedPlayerIdx() !== net.myPlayerIdx;

  const div = document.createElement("div");
  div.className = "card";
  div.style.setProperty("--tilt", `${tiltDeg}deg`);
  div._cardObj = cardObj;
  div._ownerRef = p;
  if (!isModalCard) div.dataset.handIdx = String(handIndex);

  if (def.rarity === "rare") div.classList.add("rarity-rare");

  const cantAfford = !isModalCard && p.energy < def.cost;
  const gunSpent = !isModalCard && cardObj.id === "gun" && p.gunFiredThisTurn;
  const notTurn = !isModalCard && !isMyTurn();
  if (cantAfford || gunSpent || (notTurn && !watchingOther)) {
    div.classList.add("unplayable");
  }
  if (watchingOther) {
    div.classList.add("view-only");
  }

  if (lvl > 1) {
    const tapeTag = document.createElement("div");
    tapeTag.className = "card-upgrade-tape";
    tapeTag.textContent = `TAPED +${lvl - 1}`;
    div.appendChild(tapeTag);
  }

  const floatCost = document.createElement("div");
  floatCost.className = "card-cost-float";
  floatCost.textContent = def.cost;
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

  const header = document.createElement("div");
  header.className = "card-header";
  header.innerHTML = `
    <span class="card-name">${def.name}${plus}</span>
    <span class="card-cost">${def.cost}</span>
  `;
  fallbackBody.appendChild(header);

  const artWrap = document.createElement("div");
  artWrap.className = "card-art";
  artWrap.textContent = `${def.name}${plus}`;
  fallbackBody.appendChild(artWrap);

  const desc = document.createElement("div");
  desc.className = "card-desc";
  desc.innerHTML = descHtml;
  fallbackBody.appendChild(desc);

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
    div.onmouseenter = () => emitHover({ scope: "hand", cardId: cardObj.id, level: lvl, index: handIndex });
    div.onmouseleave = () => emitHover(null);
  }

  return div;
}

function refreshHandCardTexts() {
  const target = getTargetEnemy();
  const cards = els.hand.querySelectorAll(".card");
  cards.forEach((div) => {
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
      if (throwBtn) {
        const throwStat = previewAtk(p, 3, target, false);
        throwBtn.textContent = `throw gun (${throwStat.val} dmg)`;
      }
    }
  });
}

function updateEnemyTargetClasses() {
  const units = els.enemiesRow.querySelectorAll(".enemy-unit");
  const multi = state.enemies.length > 1;
  units.forEach((u, i) => {
    const enemy = state.enemies[i];
    if (multi && enemy && enemy.hp > 0 && i === state.targetEnemyIdx) {
      u.classList.add("targeted");
    } else {
      u.classList.remove("targeted");
    }
  });
  refreshHandCardTexts();
}

function renderEnemies() {
  getTargetEnemy();
  els.enemiesRow.innerHTML = "";
  const multi = state.enemies.length > 1;

  state.enemies.forEach((enemy, idx) => {
    const unit = document.createElement("div");
    unit.className = "enemy-unit";
    if (enemy.hp <= 0) unit.classList.add("dead");
    if (multi && idx === state.targetEnemyIdx && enemy.hp > 0) {
      unit.classList.add("targeted");
    }

    unit.onclick = () => {
      if (enemy.hp > 0) {
        state.targetEnemyIdx = idx;
        updateEnemyTargetClasses();
      }
    };

    const topBars = document.createElement("div");
    topBars.className = "enemy-top-bars";

    const lv = document.createElement("div");
    lv.className = "enemy-lv-badge";
    lv.textContent = `LV ${enemy.level || 1}`;
    topBars.appendChild(lv);

    const hpBar = document.createElement("div");
    hpBar.className = "enemy-hp-bar";
    const pct = Math.max(0, (enemy.hp / enemy.maxHp) * 100);
    hpBar.innerHTML = `
      <div class="enemy-hp-fill" style="width:${pct}%"></div>
      <span class="enemy-hp-text">${enemy.hp} / ${enemy.maxHp}</span>
    `;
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
        fakeBillTimers: enemy.fakeBillTimers
      })
    );
    if (statusStrip.childNodes.length > 0) {
      unit.appendChild(statusStrip);
    }

    const cardWrap = document.createElement("div");
    cardWrap.className = "enemy-card-wrap";
    cardWrap.style.setProperty("--etilt", `${enemy.tilt}deg`);
    if (enemy.shakeNow) {
      cardWrap.classList.add("shake");
      enemy.shakeNow = false;
    }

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
    const statusText = p.disconnected
      ? "left (can reconnect)"
      : `${p.hp}/${p.maxHp} HP • ${p.block} BLK`;
    chip.textContent = `${p.name}${youTag}: ${statusText}`;
    els.partyBar.appendChild(chip);
  });
}

function updateSfxUi() {
  const muted = !sfxEnabled || sfxVolume <= 0;
  els.sfxBtn.textContent = muted ? "SFX: OFF" : "SFX";
  els.sfxBtn.classList.toggle("muted", muted);
  els.sfxWrap.classList.toggle("muted", muted);
  els.sfxVol.value = String(Math.round((sfxEnabled ? sfxVolume : 0) * 100));
}

function render() {
  const p = viewedPlayer();
  const handPlayer = displayedPlayer();
  if (!p || !handPlayer) return;

  renderEnemies();
  renderPartyBar();
  updateReconnectBtn();

  els.waveNum.textContent = state.wave;
  updateSfxUi();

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
  els.endTurnBtn.textContent =
    myTurnNow || net.mode === "solo"
      ? "END TURN"
      : `WAIT (${curTurnPlayer ? curTurnPlayer.name : "..."})`;

  const hpPct = Math.max(0, (p.hp / p.maxHp) * 100);
  els.playerHpFill.style.width = `${hpPct}%`;
  els.playerHpText.textContent = `${p.hp}/${p.maxHp}`;
  els.playerBlock.textContent = p.block;

  els.playerStatuses.innerHTML = "";
  els.playerStatuses.appendChild(buildStatusTags(p.statuses));

  els.drawCount.textContent = p.drawPile.length;
  els.discardCount.textContent = p.discardPile.length;
  els.deckCount.textContent = p.masterDeck.length + (p.hasGun ? 1 : 0);
  els.energyNum.textContent = p.energy;
  els.maxEnergyNum.textContent = getEffectiveMaxEnergy(p);

  const prevScroll = els.handScroll.scrollLeft;
  els.hand.innerHTML = "";
  const count = handPlayer.hand.length;
  const handGap = count <= 5 ? 14 : Math.max(-56, -((count - 5) * 16 + 4));
  els.hand.style.setProperty("--hand-gap", `${handGap}px`);

  const mid = (count - 1) / 2;
  const tiltStep = count <= 5 ? 1.5 : Math.max(0.35, 6 / count);
  handPlayer.hand.forEach((cardObj, idx) => {
    const tilt = (idx - mid) * tiltStep;
    els.hand.appendChild(buildCardElement(cardObj, idx, false, tilt, handPlayer));
  });
  els.handScroll.scrollLeft = prevScroll;

  renderRemoteHovers();
}

function handleTabClose() {
  if (net.mode === "client" && net.ws && net.ws.readyState === WebSocket.OPEN) {
    saveReconnectInfo(net.roomCode, net.myName);
    wsSend({ type: "leaving" });
    try { net.ws.close(1000, "tab closed"); } catch (e) {}
  } else if (net.mode === "host" && net.ws && net.ws.readyState === WebSocket.OPEN) {
    try { net.ws.close(1000, "host closed"); } catch (e) {}
  }
}

window.addEventListener("pagehide", handleTabClose);
window.addEventListener("beforeunload", handleTabClose);
window.addEventListener("storage", (e) => {
  if (e.key === "goofdeck_reconnect") {
    updateReconnectBtn();
  }
});

window.addEventListener("keydown", (e) => {
  const tag = document.activeElement ? document.activeElement.tagName : "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  if (state.modalMode) return;

  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    els.handScroll.scrollBy({ left: -220, behavior: "smooth" });
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    els.handScroll.scrollBy({ left: 220, behavior: "smooth" });
  }
});

els.handScroll.addEventListener(
  "wheel",
  (e) => {
    if (els.handScroll.scrollWidth > els.handScroll.clientWidth) {
      e.preventDefault();
      els.handScroll.scrollLeft += e.deltaY;
    }
  },
  { passive: false }
);

els.endTurnBtn.onclick = () => {
  if (!isMyTurn()) return;
  playSfx("card", false);
  emitHover(null);
  if (net.mode === "client") {
    sendClientAction({ action: "endTurn" });
    return;
  }
  finishPlayerTurn(false);
};

els.sfxBtn.onclick = () => {
  sfxEnabled = !sfxEnabled;
  if (sfxEnabled && sfxVolume <= 0) {
    sfxVolume = 0.5;
  }
  if (typeof SFX !== "undefined" && SFX.setVolume) {
    SFX.setVolume(sfxEnabled ? sfxVolume : 0);
  }
  try { localStorage.setItem("goofdeck_sfx_vol", String(sfxEnabled ? sfxVolume : 0)); } catch (e) {}
  updateSfxUi();
  if (sfxEnabled) playSfx("block", false);
};

els.sfxVol.oninput = () => {
  const val = Math.max(0, Math.min(1, Number(els.sfxVol.value) / 100));
  sfxVolume = val;
  sfxEnabled = val > 0;
  if (typeof SFX !== "undefined" && SFX.setVolume) {
    SFX.setVolume(val);
  }
  try { localStorage.setItem("goofdeck_sfx_vol", String(val)); } catch (e) {}
  updateSfxUi();
};

els.drawPileBtn.onclick = () => {
  playSfx("card", false);
  const p = viewedPlayer();
  const sortedDraw = [...p.drawPile].sort((a, b) => a.id.localeCompare(b.id));
  showPileViewer(
    `${p.name} draw pile (${sortedDraw.length})`,
    "cards left to draw (shown sorted, not in draw order)",
    sortedDraw
  );
};

els.discardPileBtn.onclick = () => {
  playSfx("card", false);
  const p = viewedPlayer();
  showPileViewer(
    `${p.name} discard pile (${p.discardPile.length})`,
    "cards waiting to be reshuffled back into draw",
    [...p.discardPile]
  );
};

els.deckBtn.onclick = () => {
  playSfx("card", false);
  const p = viewedPlayer();
  const fullDeck = p.hasGun ? [makeCard("gun", 1), ...p.masterDeck] : [...p.masterDeck];
  showPileViewer(
    `${p.name} full deck (${fullDeck.length})`,
    "every card currently in your run",
    fullDeck
  );
};

els.reconnectBtn.onclick = reconnectOnlineRoom;

els.onlineBtn.onclick = () => {
  net.statusMsg = "";
  showOnlineModal();
};

els.modalOverlay.onclick = (e) => {
  if (e.target === els.modalOverlay && state.modalMode === "viewer" && !net.inLobby) {
    closeModal();
  }
};

preloadAllArt();
startNewRun();