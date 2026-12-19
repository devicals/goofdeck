const D = (s) => String(s).split("|").map((x) => x.trim()).filter(Boolean);

const DialogueLib = (() => {
  const catalogHooks = [];

  function pushMany(arr, pipeStr) {
    if (!Array.isArray(arr) || !pipeStr) return arr;
    const seen = new Set(arr);
    D(pipeStr).forEach((line) => {
      if (!seen.has(line)) {
        arr.push(line);
        seen.add(line);
      }
    });
    return arr;
  }

  function ensureArr(obj, key) {
    if (!Array.isArray(obj[key])) obj[key] = [];
    return obj[key];
  }

  function ensureObj(obj, key) {
    if (!obj[key] || typeof obj[key] !== "object") obj[key] = {};
    return obj[key];
  }

  function addSpec(enType, cardId, pipeStr) {
    return pushMany(ensureArr(ensureObj(ENEMY_REACTIONS.enemySpecificCard, enType), cardId), pipeStr);
  }

  function addBeef(a, b, linesA, linesB) {
    ENEMY_BEEF.push({ a, b, linesA: D(linesA), linesB: D(linesB) });
  }

  function addGenBeef(linesA, linesB) {
    GENERIC_ENEMY_BEEF.push({ linesA: D(linesA), linesB: D(linesB) });
  }

  function registerCatalog(fn) {
    if (typeof fn === "function") catalogHooks.push(fn);
  }

  return { pushMany, ensureArr, ensureObj, addSpec, addBeef, addGenBeef, registerCatalog, catalogHooks };
})();

window.DialogueLib = DialogueLib;

const CARD_IMPORTANCE = {};
const ENEMY_CARD_BIAS = {};
const CARD_COMBO_REACTIONS = [];
const ENEMY_BEEF = [];
const GENERIC_ENEMY_BEEF = [];
const REPUTATION_REACTIONS = {};

const ENEMY_REACTIONS = {
  bigHand: {},
  cardHover: {},
  cardHoverUnplayable: { noEnergy: [], gunSpent: [] },
  throwGunHover: [],
  endTurnHover: [],
  enemyHover: {},
  cardPlayed: {},
  enemyHelpedFood: [],
  enemyHelpedStupid: [],
  enemyHelpedTroll: [],
  enemySpecificCard: {},
  relicComments: {},
  classComments: {},
  powerComments: {},
  actComments: {},
  variantComments: {},
  anomalyComments: {},
  deckMeta: {},
  memoryLines: {},
  fleeSuccess: [],
  fleeFail: [],
  surrenderPlea: [],
  surrenderSpared: [],
  surrenderDenied: [],
  drunkOblivious: [],
  teammateShotOne: [],
  teammateShotFull: [],
  teammateShot: [],
  teammateNuked: [],
  teammateDead: [],
  slapKillWitness: [],
  nukedLastWords: [],
  situationalPlayer: {},
  situationalEnemy: {},
  multiTwo: [],
  multiMany: [],
  fourthWall: [],
  tapedCard: { mild: [], crazy: [], cosmic: [] },
  beefSlap: [],
  merchantSpecial: {},
  gunsmithSpecial: {},
  blackMagic: {},
  bossPhase2: {},
  bossRelicQuips: {},
  bossAmbient: {},
  bossCardFallback: {},
  bossRepComments: {},
  powerGap: { godVsMortalByType: {} },
  newSystems: {},
  replyToAlly: {},
  playerTauntReply: {},
  literalGodByType: {},
  literalGodMoments: {},
  literalGodHugeHp: []
};

const EXTRA_DIALOGUE = {
  snatchFail: [],
  spamCard: {},
  spamEscalated: { tier2: [], tier3: [], tier4: [] },
  spamEnemySpecial: {},
  followUp: {},
  gameplayEvents: {},
  memoryDeep: {}
};

function formatDialogueLine(line, ctx = {}) {
  if (!line) return "";
  const safeCtx = ctx || {};
  const fNum = (v) => (typeof fmtBigNum === "function" ? fmtBigNum(v) : String(v));
  const map = {
    player: String(safeCtx.player || "bro"),
    ally: String(safeCtx.ally || "your buddy"),
    other: String(safeCtx.other || "this guy"),
    aName: String(safeCtx.aName || safeCtx.other || "buddy"),
    enemy: String(safeCtx.enemy || safeCtx.target || "bro"),
    beefTarget: String(safeCtx.beefTarget || safeCtx.other || "that guy"),
    rep: String(safeCtx.rep || "NOBODY"),
    totalKills: String(safeCtx.totalKills !== undefined ? safeCtx.totalKills : 0),
    slapKills: String(safeCtx.slapKills !== undefined ? safeCtx.slapKills : 0),
    b: String(safeCtx.b !== undefined ? safeCtx.b : 0),
    blue: String(safeCtx.blue !== undefined ? safeCtx.blue : 1),
    n: String(safeCtx.n !== undefined ? safeCtx.n : 1),
    name: String(safeCtx.name || "buddy"),
    deadName: String(safeCtx.deadName || "my friend"),
    whoKilledWho: String(safeCtx.whoKilledWho || "that knockout"),
    killedTypeCount: String(safeCtx.killedTypeCount !== undefined ? safeCtx.killedTypeCount : 1),
    bossName: String(safeCtx.bossName || "the boss"),
    eventNote: String(safeCtx.eventNote || "did something wild"),
    shopNote: String(safeCtx.shopNote || "shopped at Coles"),
    campNote: String(safeCtx.campNote || "rested at a campfire"),
    actName: String(safeCtx.actName || "2AM CARPARK"),
    healer: String(safeCtx.healer || safeCtx.player || "bro"),
    healedAlly: String(safeCtx.healedAlly || "someone"),
    healCard: String(safeCtx.healCard || "healing"),
    healAmt: String(safeCtx.healAmt || "HP"),
    lastCard: String(safeCtx.lastCard || "that card"),
    lastPlayed: String(safeCtx.lastPlayed || safeCtx.lastCard || "that card"),
    prevCard: String(safeCtx.prevCard || "stick"),
    lastDrawn: String(safeCtx.lastDrawn || "a card"),
    cardCount: String(safeCtx.cardCount !== undefined ? safeCtx.cardCount : 2),
    hitCount: String(safeCtx.hitCount !== undefined ? safeCtx.hitCount : 3),
    cardsThisTurn: String(safeCtx.cardsThisTurn !== undefined ? safeCtx.cardsThisTurn : 5),
    kills: String(safeCtx.kills !== undefined ? safeCtx.kills : 1),
    maxHit: fNum(safeCtx.maxHit !== undefined ? safeCtx.maxHit : 20),
    drawn: fNum(safeCtx.drawn !== undefined ? safeCtx.drawn : 10),
    played: fNum(safeCtx.played !== undefined ? safeCtx.played : 10),
    hp: fNum(safeCtx.hp !== undefined ? safeCtx.hp : 0),
    maxHp: fNum(safeCtx.maxHp !== undefined ? safeCtx.maxHp : 40),
    blk: fNum(safeCtx.blk !== undefined ? safeCtx.blk : 0),
    nrg: fNum(safeCtx.nrg !== undefined ? safeCtx.nrg : 0),
    cost: fNum(safeCtx.cost !== undefined ? safeCtx.cost : 1),
    dmg: fNum(safeCtx.dmg !== undefined ? safeCtx.dmg : 0),
    patk: fNum(safeCtx.patk !== undefined ? safeCtx.patk : 0),
    bux: fNum(safeCtx.bux !== undefined ? safeCtx.bux : 0),
    deck: String(safeCtx.deck !== undefined ? safeCtx.deck : 0),
    hand: String(safeCtx.hand !== undefined ? safeCtx.hand : 0),
    rc: String(safeCtx.rc !== undefined ? safeCtx.rc : 0),
    wave: String(safeCtx.wave !== undefined ? safeCtx.wave : 1),
    vc: safeCtx.vc !== undefined ? String(safeCtx.vc) : "2",
    ehp: fNum(safeCtx.ehp !== undefined ? safeCtx.ehp : 0),
    ehpStr: fNum(safeCtx.ehpStr !== undefined ? safeCtx.ehpStr : (safeCtx.ehp !== undefined ? safeCtx.ehp : 0)),
    emaxHpStr: String(safeCtx.emaxHpStr !== undefined ? safeCtx.emaxHpStr : 0),
    dmgStr: String(safeCtx.dmgStr !== undefined ? safeCtx.dmgStr : (safeCtx.dmg !== undefined ? safeCtx.dmg : 0)),
    buxStr: String(safeCtx.buxStr !== undefined ? safeCtx.buxStr : (safeCtx.bux !== undefined ? safeCtx.bux : 0)),
    target: String(safeCtx.target || "bro"),
    gunCount: String(safeCtx.gunCount !== undefined ? safeCtx.gunCount : 1),
    magNorm: String(safeCtx.magNorm !== undefined ? safeCtx.magNorm : 0),
    magBlue: String(safeCtx.magBlue !== undefined ? safeCtx.magBlue : 0),
    magTotal: String(safeCtx.magTotal !== undefined ? safeCtx.magTotal : 0),
    blueCount: String(safeCtx.blueCount !== undefined ? safeCtx.blueCount : 0),
    threat: String(safeCtx.threat !== undefined ? safeCtx.threat : 0),
    grudgePct: String(safeCtx.grudgePct !== undefined ? safeCtx.grudgePct : 0),
    gunsmithVisits: String(safeCtx.gunsmithVisits !== undefined ? safeCtx.gunsmithVisits : 0),
    stage: String(safeCtx.stage !== undefined ? safeCtx.stage : Math.floor((Math.max(1, Number(safeCtx.wave) || 1) - 1) / 7) + 1),
    risk: String(safeCtx.risk || "normal"),
    eblk: String(safeCtx.eblk !== undefined ? safeCtx.eblk : 0),
    epsn: String(safeCtx.epsn !== undefined ? safeCtx.epsn : 0),
    eatk: String(safeCtx.eatk !== undefined ? safeCtx.eatk : 0),
    dupCount: String(safeCtx.dupCount !== undefined ? safeCtx.dupCount : 3),
    dupName: String(safeCtx.dupName || "card"),
    tapedName: String(safeCtx.tapedName || "card"),
    tapedPlus: String(safeCtx.tapedPlus !== undefined ? safeCtx.tapedPlus : 2)
  };

  const stripGodLiteral = (s) => String(s || "").replace(/'?god\.?'?/gi, "");
  const isSentenceEnd = (str, i) => {
    const ch = str[i];
    if (ch === "!" || ch === "?") return true;
    if (ch === ".") {
      if (i >= 3 && str.slice(i - 3, i).toLowerCase() === "god" && (i < 4 || !/[a-z]/i.test(str[i - 4]))) return false;
      if (i > 0 && /\d/.test(str[i - 1]) && i + 1 < str.length && /\d/.test(str[i + 1])) return false;
      if (str.slice(i, i + 5).toLowerCase() === ".webp") return false;
      return true;
    }
    return false;
  };

  const wholeClean = stripGodLiteral(line.replace(/\{[a-zA-Z0-9_]+\}/g, ""));
  const wholeUp = (wholeClean.match(/[A-Z]/g) || []).length;
  const wholeLo = (wholeClean.match(/[a-z]/g) || []).length;
  const lineIsShout = wholeUp > 0 && wholeUp >= wholeLo * 2;

  const out = line.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key, offset) => {
    if (map[key] === undefined) return match;
    const val = map[key];
    if ((key === "player" || key === "rep") && val === "god.") return "god.";

    let start = 0;
    for (let i = offset - 1; i >= 0; i--) {
      if (isSentenceEnd(line, i)) {
        start = i + 1;
        break;
      }
    }
    let end = line.length;
    for (let i = offset + match.length; i < line.length; i++) {
      if (isSentenceEnd(line, i)) {
        end = i;
        break;
      }
    }
    const segClean = stripGodLiteral(line.slice(start, end).replace(/\{[a-zA-Z0-9_]+\}/g, ""));
    const segUp = (segClean.match(/[A-Z]/g) || []).length;
    const segLo = (segClean.match(/[a-z]/g) || []).length;
    const shouldUpper = segUp + segLo > 0 ? segUp > 0 && segUp >= segLo * 2 : lineIsShout;
    return shouldUpper ? val.toUpperCase() : val;
  });

  return out
    .replace(/\bgod\.'([sS])\b/g, "god's")
    .replace(/'god\.'([sS])\b/g, "'god's")
    .replace(/\bgod\.([!?.:,;]+)/g, "god$1")
    .replace(/([!?])\1{2,}/g, "$1$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function getAllDialogueCatalog() {
  const cat = {};
  const addMap = (group, obj) => {
    if (!cat[group]) cat[group] = [];
    Object.keys(obj || {}).forEach((k) => {
      const val = obj[k];
      if (Array.isArray(val)) val.forEach((line) => cat[group].push({ tag: k, line }));
    });
  };

  addMap("card played", ENEMY_REACTIONS.cardPlayed);
  addMap("card hover", { ...ENEMY_REACTIONS.cardHover, ...ENEMY_REACTIONS.cardHoverUnplayable });
  addMap("hand notice", ENEMY_REACTIONS.bigHand);
  addMap("taped cards", ENEMY_REACTIONS.tapedCard);

  cat["combos"] = [];
  CARD_COMBO_REACTIONS.forEach((c) => c.lines.forEach((line) => cat["combos"].push({ tag: c.id, line })));

  cat["enemy cards"] = [];
  Object.keys(ENEMY_REACTIONS.enemySpecificCard).forEach((enType) => {
    const map = ENEMY_REACTIONS.enemySpecificCard[enType] || {};
    Object.keys(map).forEach((cardId) => {
      (map[cardId] || []).forEach((line) => cat["enemy cards"].push({ tag: `${enType}:${cardId}`, line }));
    });
  });

  cat["beef"] = [];
  ENEMY_BEEF.forEach((b) => {
    b.linesA.forEach((line) => cat["beef"].push({ tag: `${b.a}->${b.b}`, line }));
    b.linesB.forEach((line) => cat["beef"].push({ tag: `${b.b}->${b.a}`, line }));
  });
  GENERIC_ENEMY_BEEF.forEach((b) => {
    b.linesA.forEach((line) => cat["beef"].push({ tag: "any", line }));
    b.linesB.forEach((line) => cat["beef"].push({ tag: "any", line }));
  });

  addMap("ally chime-ins", ENEMY_REACTIONS.replyToAlly);
  addMap("follow-ups", EXTRA_DIALOGUE.followUp);
  addMap("boss ambient", ENEMY_REACTIONS.bossAmbient);
  addMap("boss fallbacks", ENEMY_REACTIONS.bossCardFallback);
  addMap("boss phase 2", ENEMY_REACTIONS.bossPhase2);
  addMap("boss rep", ENEMY_REACTIONS.bossRepComments);
  addMap("merchant", ENEMY_REACTIONS.merchantSpecial);
  addMap("gunsmith", ENEMY_REACTIONS.gunsmithSpecial);
  addMap("black magic", ENEMY_REACTIONS.blackMagic);
  addMap("reputation", REPUTATION_REACTIONS);
  addMap("god. lines", { ...ENEMY_REACTIONS.literalGodMoments, hugeHp: ENEMY_REACTIONS.literalGodHugeHp });
  addMap("god. by enemy", ENEMY_REACTIONS.literalGodByType);
  addMap("relics", ENEMY_REACTIONS.relicComments);
  addMap("acts & variants", { ...ENEMY_REACTIONS.actComments, ...ENEMY_REACTIONS.variantComments });
  addMap("anomalies", ENEMY_REACTIONS.anomalyComments);
  addMap("powers & classes", { ...ENEMY_REACTIONS.powerComments, ...ENEMY_REACTIONS.classComments });
  addMap("deck & meta", ENEMY_REACTIONS.deckMeta);
  addMap("memory", { ...ENEMY_REACTIONS.memoryLines, ...EXTRA_DIALOGUE.memoryDeep, ...EXTRA_DIALOGUE.gameplayEvents });
  addMap("systems", ENEMY_REACTIONS.newSystems);
  addMap("spam", { ...EXTRA_DIALOGUE.spamCard, ...EXTRA_DIALOGUE.spamEscalated, ...EXTRA_DIALOGUE.spamEnemySpecial, snatchFail: EXTRA_DIALOGUE.snatchFail });
  addMap("situational", { ...ENEMY_REACTIONS.situationalPlayer, ...ENEMY_REACTIONS.situationalEnemy, ...ENEMY_REACTIONS.enemyHover });
  addMap("taunt replies", ENEMY_REACTIONS.playerTauntReply);

  cat["healed enemy"] = [
    ...ENEMY_REACTIONS.enemyHelpedFood.map((line) => ({ tag: "food", line })),
    ...ENEMY_REACTIONS.enemyHelpedStupid.map((line) => ({ tag: "misclick", line })),
    ...ENEMY_REACTIONS.enemyHelpedTroll.map((line) => ({ tag: "trap", line }))
  ];
  cat["surrender & flee"] = [
    ...ENEMY_REACTIONS.surrenderPlea.map((line) => ({ tag: "plea", line })),
    ...ENEMY_REACTIONS.surrenderSpared.map((line) => ({ tag: "spared", line })),
    ...ENEMY_REACTIONS.surrenderDenied.map((line) => ({ tag: "denied", line })),
    ...ENEMY_REACTIONS.fleeSuccess.map((line) => ({ tag: "fled", line })),
    ...ENEMY_REACTIONS.fleeFail.map((line) => ({ tag: "flee fail", line }))
  ];
  cat["deaths"] = [
    ...ENEMY_REACTIONS.teammateShotOne.map((line) => ({ tag: "shot 1/6", line })),
    ...ENEMY_REACTIONS.teammateShotFull.map((line) => ({ tag: "shot full", line })),
    ...ENEMY_REACTIONS.teammateShot.map((line) => ({ tag: "shot", line })),
    ...ENEMY_REACTIONS.teammateNuked.map((line) => ({ tag: "nuked", line })),
    ...ENEMY_REACTIONS.teammateDead.map((line) => ({ tag: "ally dead", line })),
    ...ENEMY_REACTIONS.slapKillWitness.map((line) => ({ tag: "slap kill", line })),
    ...ENEMY_REACTIONS.nukedLastWords.map((line) => ({ tag: "last words", line })),
    ...ENEMY_REACTIONS.drunkOblivious.map((line) => ({ tag: "drunkguy", line }))
  ];
  cat["4th wall"] = [
    ...ENEMY_REACTIONS.fourthWall.map((line) => ({ tag: "4th wall", line })),
    ...ENEMY_REACTIONS.multiTwo.map((line) => ({ tag: "2p", line })),
    ...ENEMY_REACTIONS.multiMany.map((line) => ({ tag: "3p+", line })),
    ...ENEMY_REACTIONS.throwGunHover.map((line) => ({ tag: "throw gun", line })),
    ...ENEMY_REACTIONS.endTurnHover.map((line) => ({ tag: "end turn", line }))
  ];

  DialogueLib.catalogHooks.forEach((fn) => fn(cat, addMap));
  return cat;
}
