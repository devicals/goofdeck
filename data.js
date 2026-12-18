let uidCounter = 1;

function makeCard(id, level = 1) {
  return { uid: uidCounter++, id, level };
}

function hasRelic(player, relicId) {
  return Boolean(player && player.relics && player.relics.includes(relicId));
}

function previewAtk(player, baseDmg, target, isModal, ignoreEmbarrassed = false) {
  if (isModal || !player) return { val: baseDmg, base: baseDmg };
  let val = baseDmg + (player.statuses ? player.statuses.annoyedAtk : 0);
  if (hasRelic(player, "brass_knuckles")) val += 2;
  if (player.fightPowers && player.fightPowers.pyramidScheme > 0) {
    val += player.fightPowers.pyramidScheme;
  }
  if (!ignoreEmbarrassed && player.statuses && player.statuses.embarrassed > 0) {
    if (player.classId === "drunkard") val += 3;
    else val -= 1;
  }
  val = Math.max(0, val);
  if (target && target.hp > 0 && target.statuses && target.statuses.oiled > 0 && val > 0) {
    val += hasRelic(player, "greasy_pan") ? 4 : 2;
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

const ACT_THEMES = [
  {
    act: 1,
    name: "2AM CARPARK",
    subtitle: "behind the coles",
    bgImage: "webp/bg_stage1.webp",
    themeClass: "theme-act1"
  },
  {
    act: 2,
    name: "MALL FOOD COURT",
    subtitle: "peak lunch chaos",
    bgImage: "webp/bg_stage2.webp",
    themeClass: "theme-act2"
  },
  {
    act: 3,
    name: "THE TAX OFFICE",
    subtitle: "audit pending...",
    bgImage: "webp/bg_stage3.webp",
    themeClass: "theme-act3"
  },
  {
    act: 4,
    name: "ENDLESS FEVER DREAM",
    subtitle: "how are u still alive",
    bgImage: "webp/bg_stage3.webp",
    themeClass: "theme-act4"
  }
];

function getActInfo(waveNum) {
  const actNum = Math.floor((Math.max(1, waveNum) - 1) / 7) + 1;
  const idx = Math.min(ACT_THEMES.length - 1, actNum - 1);
  return { ...ACT_THEMES[idx], act: actNum };
}

const CLASS_LIBRARY = {
  goofball: {
    id: "goofball",
    name: "The Goofball",
    emoji: "🤪",
    portrait: "webp/class_goofball.webp",
    hp: 40,
    bux: 30,
    bullets: 1,
    desc: "balanced starter deck, 1 bullet loaded & 1 random relic.",
    passiveName: "Beginner's Luck",
    passiveDesc: "every 3rd fight won randomly upgrades (+1) a card in your deck.",
    debuff: "",
    deck: ["stick", "stick", "punch", "punch", "slap", "stone", "shield", "shield", "bandaids"],
    relic: null,
    randomRelic: true
  },
  gunslinger: {
    id: "gunslinger",
    name: "The Gunslinger",
    emoji: "🤠",
    portrait: "webp/class_gunslinger.webp",
    hp: 26,
    bux: 15,
    bullets: 2,
    desc: "2 bullets loaded & Speedloader relic.",
    passiveName: "Quickdraw",
    passiveDesc: "landing a gun shot grants +5 block & 30% chance to keep the bullet.",
    debuff: "fragile: only 26 max HP & no starter heal.",
    deck: ["stick", "punch", "slap", "slap", "pocket_lint", "shield", "shield", "trash_lid"],
    relic: "speedloader",
    randomRelic: false
  },
  scammer: {
    id: "scammer",
    name: "The Scammer",
    emoji: "🕶️",
    portrait: "webp/class_scammer.webp",
    hp: 32,
    bux: 55,
    bullets: 0,
    desc: "55 le coin, Coupon Book, fake ID, fake bill & tax evasion.",
    passiveName: "Side Hustle",
    passiveDesc: "gain +4 le coin whenever you stun, poison, or oil an enemy.",
    debuff: "wanted: 0 bullets, weak attacks & enemies start annoyed.",
    deck: ["slap", "slap", "fake_employee_id", "fake_bill", "wallet", "tax_evasion", "shield", "shield", "bandaids"],
    relic: "vip_card",
    randomRelic: false
  },
  gremlin: {
    id: "gremlin",
    name: "The Gremlin",
    emoji: "👺",
    portrait: "webp/class_gremlin.webp",
    hp: 32,
    bux: 20,
    bullets: 1,
    desc: "Leaky Battery, onions, poison, oilrina & matchstick.",
    passiveName: "Chaos Goblin",
    passiveDesc: "whenever a card vanishes or hurts you, deal 4 dmg to a random enemy.",
    debuff: "chaotic: 2x hot potato in deck & no starter heal.",
    deck: ["slap", "slap", "onion", "onion", "poison", "oilrina", "matchstick", "hot_potato", "hot_potato"],
    relic: "toxic_barrel",
    randomRelic: false
  },
  drunkard: {
    id: "drunkard",
    name: "The Drunkard",
    emoji: "🍺",
    portrait: "webp/class_drunkard.webp",
    hp: 44,
    bux: 15,
    bullets: 0,
    desc: "44 max HP, Backup Grip, vodka, tea, energy drink & kebab.",
    passiveName: "Liquid Courage",
    passiveDesc: "while embarrassed, your attacks deal +3 bonus dmg instead of -1.",
    debuff: "hungover: 0 bullets & start every fight embarrassed.",
    deck: ["punch", "punch", "vodka", "drink", "british_tea", "mystery_kebab", "trash_lid", "shield", "bandaids"],
    relic: "hollow_points",
    randomRelic: false
  }
};

const ENEMY_VARIANTS = {
  normal: {
    id: "normal",
    label: "",
    hpMult: 1,
    startBlock: 0,
    startAnnoyed: 0,
    startOiled: 0,
    bonusBux: 0,
    attacksBonus: 0,
    poisonOnHit: false,
    cssClass: "",
    desc: ""
  },
  angry: {
    id: "angry",
    label: "ANGRY",
    hpMult: 0.9,
    startBlock: 0,
    startAnnoyed: 2,
    startOiled: 0,
    bonusBux: 5,
    attacksBonus: 0,
    poisonOnHit: false,
    cssClass: "var-angry",
    desc: "ANGRY: starts with 2 annoyed (+1 atk every turn!)."
  },
  beefy: {
    id: "beefy",
    label: "BEEFY",
    hpMult: 1.35,
    startBlock: 6,
    startAnnoyed: 0,
    startOiled: 0,
    bonusBux: 8,
    attacksBonus: 0,
    poisonOnHit: false,
    cssClass: "var-beefy",
    desc: "BEEFY: +35% HP and starts with +6 block."
  },
  greasy: {
    id: "greasy",
    label: "GREASY",
    hpMult: 1.15,
    startBlock: 0,
    startAnnoyed: 0,
    startOiled: 3,
    bonusBux: 6,
    attacksBonus: 0,
    poisonOnHit: false,
    cssClass: "var-greasy",
    desc: "GREASY: slippery! starts with 3 oiled."
  },
  rich: {
    id: "rich",
    label: "RICH",
    hpMult: 1.2,
    startBlock: 2,
    startAnnoyed: 0,
    startOiled: 0,
    bonusBux: 25,
    attacksBonus: 0,
    poisonOnHit: false,
    cssClass: "var-rich",
    desc: "RICH: drops +25 bonus le coin when defeated!"
  },
  tiny: {
    id: "tiny",
    label: "TINY",
    hpMult: 0.7,
    startBlock: 0,
    startAnnoyed: 0,
    startOiled: 0,
    bonusBux: 5,
    attacksBonus: 1,
    poisonOnHit: false,
    cssClass: "var-tiny",
    desc: "TINY: lower HP, but attacks +1 extra time per turn!"
  },
  toxic: {
    id: "toxic",
    label: "TOXIC",
    hpMult: 1.1,
    startBlock: 0,
    startAnnoyed: 0,
    startOiled: 0,
    bonusBux: 8,
    attacksBonus: 0,
    poisonOnHit: true,
    cssClass: "var-toxic",
    desc: "TOXIC: unblocked attacks inflict 1 poison on you!"
  }
};

const RELIC_LIBRARY = {
  speedloader: {
    id: "speedloader",
    name: "Speedloader",
    boss: false,
    desc: "first time you pull the gun trigger each fight costs 0 nrg (and clicks dont drain nrg)."
  },
  hollow_points: {
    id: "hollow_points",
    name: "Backup Grip",
    boss: false,
    desc: "whenever your gun goes *click*, gain 4 block."
  },
  brass_knuckles: {
    id: "brass_knuckles",
    name: "Brass Knuckles",
    boss: false,
    desc: "all attack cards deal +2 bonus damage."
  },
  cardboard_box: {
    id: "cardboard_box",
    name: "Cardboard Armor",
    boss: false,
    desc: "gain +2 block at the start of every turn."
  },
  lucky_coin: {
    id: "lucky_coin",
    name: "Lucky Quarter",
    boss: false,
    desc: "gain +30% more le coin after every fight."
  },
  bandaid_box: {
    id: "bandaid_box",
    name: "First Aid Kit",
    boss: false,
    desc: "heal +5 extra hp after winning a fight."
  },
  vip_card: {
    id: "vip_card",
    name: "Coupon Book",
    boss: false,
    desc: "everything at the merchant costs 25% less le coin."
  },
  oily_rags: {
    id: "oily_rags",
    name: "Oily Rags",
    boss: false,
    desc: "all enemies start every fight with 1 oiled."
  },
  toxic_barrel: {
    id: "toxic_barrel",
    name: "Leaky Battery",
    boss: false,
    desc: "whenever you apply poison, apply +1 extra stack."
  },
  rubber_gloves: {
    id: "rubber_gloves",
    name: "Rubber Gloves",
    boss: false,
    desc: "immune to stunned and embarrassed."
  },
  onion_ring: {
    id: "onion_ring",
    name: "Pocket Onion",
    boss: false,
    desc: "start every fight with 1 extra onions card in your hand."
  },
  greasy_pan: {
    id: "greasy_pan",
    name: "Greasy Frying Pan",
    boss: false,
    desc: "your hits against oiled enemies deal +4 bonus dmg instead of +2."
  },
  piggy_bank: {
    id: "piggy_bank",
    name: "Smug Piggy Bank",
    boss: false,
    desc: "win a fight without taking unblocked dmg to gain +25 bonus le coin."
  },
  pocket_sand: {
    id: "pocket_sand",
    name: "Pocket Sand",
    boss: false,
    desc: "start every fight with +6 block & apply 2 poison to a random enemy."
  },
  recycling_bin: {
    id: "recycling_bin",
    name: "Recycling Bin",
    boss: false,
    desc: "whenever you trash a card at a shop or campfire, heal +10 hp & gain +15 le coin."
  },
  duct_tape_roll: {
    id: "duct_tape_roll",
    name: "Spare Tape Roll",
    boss: false,
    desc: "at the start of every fight, upgrade 1 random card in your starting hand (+1 for that fight)."
  },
  espresso: {
    id: "espresso",
    name: "Double Espresso",
    boss: true,
    desc: "BOSS RELIC: permanently gain +1 max nrg every turn."
  },
  extra_pocket: {
    id: "extra_pocket",
    name: "Cargo Shorts",
    boss: true,
    desc: "BOSS RELIC: draw 6 cards per turn instead of 5."
  },
  loaded_dice: {
    id: "loaded_dice",
    name: "Loaded Chamber",
    boss: true,
    desc: "BOSS RELIC: start every fight with +1 extra bullet loaded in the gun (max 6)."
  },
  infinite_coffee: {
    id: "infinite_coffee",
    name: "Suspicious Cold Brew",
    boss: true,
    desc: "BOSS RELIC: every 3rd card you play in a turn gives +1 nrg & draws 1 card."
  }
};

const CARD_LIBRARY = {
  gun: {
    id: "gun",
    name: "the gun",
    cost: 1,
    rarity: "special",
    retain: true,
    fallbackEmoji: "🔫",
    getImage: (player) => {
      if (player.gunBluePos > 0 && player.gunBullets > 0) {
        return `webp/gun_${player.gunBullets}b${player.gunBluePos}.webp`;
      }
      return `webp/gun_${player.gunBullets}.webp`;
    },
    getDesc: (lvl, p) => {
      if (!p) {
        return "pull trigger for a chance to one-shot. stays in hand unless thrown.";
      }
      const bullets = p.gunBullets || 0;
      if (bullets <= 0) {
        return "[0/6 EMPTY] click drops nrg to 1 & embarrasses u. throwable for 3 dmg.";
      }
      if (p.gunBluePos > 0) {
        return `[${bullets}/6, BLUE #${p.gunBluePos}] normal one-shots 1, BLUE one-shots ALL! drains nrg on hit.`;
      }
      return `[${bullets}/6 loaded] ${bullets}/6 chance to one-shot 1 enemy (drains nrg on hit).`;
    }
  },

  gun_ammo: {
    id: "gun_ammo",
    name: "1 single bullet",
    cost: 0,
    rarity: "rare",
    image: "webp/gun_ammo.webp",
    fallbackEmoji: "🟡",
    getDesc: (lvl) => `RARE: loads +${lvl} bullet into the gun. consumed on use.`
  },

  gun_ammo_blue: {
    id: "gun_ammo_blue",
    name: "blue bullet",
    cost: 2,
    rarity: "rare",
    image: "webp/gun_ammo_blue.webp",
    fallbackEmoji: "🔵",
    getDesc: () => "ULTRA RARE: loads 1 blue bullet (max 1 in gun). if fired, one-shots ALL enemies!"
  },

  slap: {
    id: "slap",
    name: "slap",
    cost: 0,
    rarity: "common",
    image: "webp/slap.webp",
    damage: 2,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 2 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} damage.`;
    }
  },

  punch: {
    id: "punch",
    name: "punch",
    cost: 1,
    rarity: "common",
    image: "webp/punch.webp",
    damage: 4,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 4 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} dmg (breaks +${3 * lvl} extra block).`;
    }
  },

  stick: {
    id: "stick",
    name: "stick",
    cost: 1,
    rarity: "common",
    image: "webp/stick.webp",
    damage: 5,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 5 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} damage.`;
    }
  },

  stone: {
    id: "stone",
    name: "stone",
    cost: 1,
    rarity: "common",
    image: "webp/stone.webp",
    damage: 7,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 7 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} dmg. if it kills, gain +${6 * lvl} le coin.`;
    }
  },

  baton: {
    id: "baton",
    name: "baton",
    cost: 1,
    rarity: "common",
    image: "webp/baton.webp",
    damage: 6,
    getDesc: (lvl, p, ctx = {}) => {
      const bonus = !ctx.isModal && ctx.target && ctx.target.statuses && ctx.target.statuses.stunned > 0 ? 3 * lvl : 0;
      const s = previewAtk(p, 6 * lvl + bonus, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} dmg (+${3 * lvl} if enemy stunned).`;
    }
  },

  brick: {
    id: "brick",
    name: "brick",
    cost: 1,
    rarity: "common",
    image: "webp/brick.webp",
    damage: 8,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 8 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} dmg. 25% chance to stun enemy for ${lvl} turn.`;
    }
  },

  crowbar: {
    id: "crowbar",
    name: "crowbar",
    cost: 1,
    rarity: "common",
    image: "webp/crowbar.webp",
    damage: 5,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 5 * lvl, ctx.target, ctx.isModal);
      return `removes ALL enemy block, then deals ${fmtStat(s, ctx.html)} dmg.`;
    }
  },

  matchstick: {
    id: "matchstick",
    name: "matchstick",
    cost: 1,
    rarity: "uncommon",
    image: "webp/matchstick.webp",
    damage: 5,
    getDesc: (lvl, p, ctx = {}) => {
      const isOiled = !ctx.isModal && ctx.target && ctx.target.statuses && ctx.target.statuses.oiled > 0;
      const s = previewAtk(p, (5 + (isOiled ? 12 : 0)) * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} dmg. if enemy is oiled, IGNITE (+${12 * lvl} dmg & clear oil)!`;
    }
  },

  slipper: {
    id: "slipper",
    name: "slipper",
    cost: 1,
    rarity: "uncommon",
    image: "webp/slipper.webp",
    damage: 7,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 7 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} dmg. 50% chance to bounce back into your hand.`;
    }
  },

  pocket_lint: {
    id: "pocket_lint",
    name: "pocket lint",
    cost: 0,
    rarity: "common",
    image: "webp/pocket_lint.webp",
    damage: 1,
    getDesc: (lvl, p, ctx = {}) => {
      const dmg = previewAtk(p, 1 * lvl, ctx.target, ctx.isModal);
      const blk = previewBlk(p, 2 * lvl, ctx.isModal);
      return `deal ${fmtStat(dmg, ctx.html)} dmg, gain ${fmtStat(blk, ctx.html)} block & draw 1.`;
    }
  },

  adrenaline: {
    id: "adrenaline",
    name: "adrenaline shot",
    cost: 0,
    rarity: "uncommon",
    vanish: true,
    image: "webp/adrenaline.webp",
    getDesc: (lvl) => `gain +${lvl} nrg & draw ${1 + lvl} cards. vanishes for this fight.`
  },

  card_trick: {
    id: "card_trick",
    name: "card trick",
    cost: 1,
    rarity: "uncommon",
    damage: 4,
    image: "webp/card_trick.webp",
    getDesc: (lvl, p, ctx = {}) => {
      const zeroCount = !ctx.isModal && p && p.hand ? p.hand.filter((c) => getEffectiveCardCost(p, c) === 0).length : 0;
      const perHit = previewAtk(p, 4 * lvl, ctx.target, ctx.isModal);
      return !ctx.isModal && p
        ? `draw 2 cards, then deal ${fmtStat(perHit, ctx.html)} dmg per 0-cost card in hand (${zeroCount} now).`
        : `draw 2 cards, then deal ${4 * lvl} dmg per 0-cost card in hand.`;
    }
  },

  tax_evasion: {
    id: "tax_evasion",
    name: "tax evasion",
    cost: 1,
    rarity: "uncommon",
    vanish: true,
    image: "webp/tax_evasion.webp",
    block: 4,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 4 * lvl, ctx.isModal);
      return `gain +${15 * lvl} le coin & ${fmtStat(s, ctx.html)} block. vanishes for this fight.`;
    }
  },

  uno_reverse: {
    id: "uno_reverse",
    name: "reverse card",
    cost: 1,
    rarity: "rare",
    image: "webp/uno_reverse.webp",
    getDesc: (lvl, p, ctx = {}) => {
      const inc = !ctx.isModal && ctx.target && ctx.target.nextMoves && ctx.target.nextMoves[0] && !ctx.target.nextMoves[0].isTaxBill
        ? (ctx.target.nextMoves[0].dmg + ctx.target.statuses.annoyedAtk) * (ctx.target.doubleNextAttack ? 2 : 1)
        : 6;
      const s = previewBlk(p, inc * lvl, ctx.isModal);
      return !ctx.isModal && ctx.target
        ? `gain block equal to enemy's attack (${fmtStat(s, ctx.html)} blk) & draw 1.`
        : `gain block equal to target enemy's incoming attack & draw 1 card.`;
    }
  },

  trash_lid: {
    id: "trash_lid",
    name: "trash can lid",
    cost: 1,
    rarity: "common",
    image: "webp/trash_lid.webp",
    block: 9,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 9 * lvl, ctx.isModal);
      return `gain ${fmtStat(s, ctx.html)} block & draw 1, but become embarrassed for 1 turn.`;
    }
  },

  flashbang: {
    id: "flashbang",
    name: "flashbang",
    cost: 1,
    rarity: "uncommon",
    aoe: true,
    vanish: true,
    image: "webp/flashbang.webp",
    getDesc: (lvl) => `stun ALL enemies for ${lvl} turn, but become embarrassed for 1 turn. vanishes for this fight.`
  },

  biohazard: {
    id: "biohazard",
    name: "biohazard",
    cost: 2,
    rarity: "rare",
    image: "webp/biohazard.webp",
    damage: 4,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 4 * lvl, ctx.target, ctx.isModal);
      return `RARE: double target enemy's poison stacks & deal ${fmtStat(s, ctx.html)} dmg.`;
    }
  },

  curse_of_ra: {
    id: "curse_of_ra",
    name: "curse of ra",
    cost: 1,
    rarity: "rare",
    image: "webp/curse_of_ra.webp",
    getDesc: (lvl) => `RARE: apply ${3 * lvl} oiled & ${3 * lvl} poison to target enemy.`
  },

  tap_water: {
    id: "tap_water",
    name: "tap water",
    cost: 1,
    rarity: "common",
    image: "webp/tap_water.webp",
    heal: 4,
    getDesc: (lvl) => `heal ${4 * lvl} hp & cure poison.`
  },

  ice_pack: {
    id: "ice_pack",
    name: "ice pack",
    cost: 1,
    rarity: "common",
    image: "webp/ice_pack.webp",
    heal: 5,
    block: 4,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 4 * lvl, ctx.isModal);
      return `heal ${5 * lvl} hp & gain ${fmtStat(s, ctx.html)} block.`;
    }
  },

  mystery_kebab: {
    id: "mystery_kebab",
    name: "mystery kebab",
    cost: 1,
    rarity: "uncommon",
    image: "webp/mystery_kebab.webp",
    heal: 11,
    getDesc: (lvl) => `heal ${11 * lvl} hp, 25% chance to get poisoned for 2 turns.`
  },

  pizza_slice: {
    id: "pizza_slice",
    name: "pizza slice",
    cost: 1,
    rarity: "uncommon",
    image: "webp/pizza_slice.webp",
    heal: 6,
    block: 3,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 3 * lvl, ctx.isModal);
      return `heal ${6 * lvl} hp & gain ${fmtStat(s, ctx.html)} block (multiplayer: also heals a hurt teammate +3 hp).`;
    }
  },

  taser: {
    id: "taser",
    name: "taser",
    cost: 1,
    rarity: "uncommon",
    image: "webp/taser.webp",
    damage: 4,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 4 * lvl, ctx.target, ctx.isModal);
      return `deal ${fmtStat(s, ctx.html)} dmg & stun enemy for ${lvl} turn.`;
    }
  },

  poison: {
    id: "poison",
    name: "suspicious vial",
    cost: 1,
    rarity: "uncommon",
    image: "webp/poison.webp",
    getDesc: (lvl) => `apply ${3 * lvl} poison to enemy (deals 2 dmg per turn).`
  },

  smoke_grenade: {
    id: "smoke_grenade",
    name: "smoke grenade",
    cost: 1,
    rarity: "uncommon",
    image: "webp/smoke_grenade.webp",
    block: 7,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 7 * lvl, ctx.isModal);
      return `gain ${fmtStat(s, ctx.html)} block & draw ${lvl} card.`;
    }
  },

  rocket_launcher: {
    id: "rocket_launcher",
    name: "rocket launcher",
    cost: 3,
    rarity: "rare",
    aoe: true,
    image: "webp/rocket_launcher.webp",
    damage: 18,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 18 * lvl, getAoePreviewTarget(ctx), ctx.isModal);
      return `RARE: deal ${fmtStat(s, ctx.html)} damage to ALL enemies.`;
    }
  },

  shield: {
    id: "shield",
    name: "shield",
    cost: 1,
    rarity: "common",
    image: "webp/shield.webp",
    block: 7,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 7 * lvl, ctx.isModal);
      return `gain ${fmtStat(s, ctx.html)} block.`;
    }
  },

  bandaids: {
    id: "bandaids",
    name: "expired band-aids",
    cost: 1,
    rarity: "common",
    image: "webp/bandaid.webp",
    heal: 5,
    getDesc: (lvl) => `heal ${5 * lvl} hp.`
  },

  toilet_paper: {
    id: "toilet_paper",
    name: "bulk toilet paper",
    cost: 1,
    rarity: "uncommon",
    image: "webp/toilet_paper.webp",
    heal: 3,
    getDesc: (lvl, p, ctx = {}) => {
      if (!ctx.isModal && p && p.hand) {
        const total = p.hand.length * lvl;
        return `heal ${lvl} hp per card in hand (${total} hp now).`;
      }
      return `heal ${lvl} hp for every card in your hand.`;
    }
  },

  giveteam_toilet_paper_pack: {
    id: "giveteam_toilet_paper_pack",
    name: "team toilet paper pack",
    cost: 2,
    rarity: "uncommon",
    image: "webp/giveteam_toilet_paper_pack.webp",
    heal: 5,
    getDesc: (lvl, p, ctx = {}) => {
      const amt = !ctx.isModal && p && p.hand ? (3 + p.hand.length) * lvl : 5 * lvl;
      return `heal ALL players for ${amt} hp (3 + hand size).`;
    }
  },

  lunchbox: {
    id: "lunchbox",
    name: "stolen lunch",
    cost: 1,
    rarity: "uncommon",
    image: "webp/lunchbox.webp",
    heal: 7,
    getDesc: (lvl) => `heal ${7 * lvl} hp. in multiplayer, 25% chance a teammate steals it and heals instead.`
  },

  giveteammate_heal_potion: {
    id: "giveteammate_heal_potion",
    name: "share heal potion",
    cost: 1,
    rarity: "uncommon",
    image: "webp/giveteammate_heal_potion.webp",
    heal: 9,
    getDesc: (lvl) => `heal a teammate for ${9 * lvl} hp (or yourself ${7 * lvl} hp in solo).`
  },

  ultra_comfy_bed: {
    id: "ultra_comfy_bed",
    name: "ultra comfy bed",
    cost: 2,
    rarity: "uncommon",
    image: "webp/ultra_comfy_bed.webp",
    heal: 12,
    getDesc: (lvl) => `heal ${12 * lvl} hp, but become stunned for 1 turn.`
  },

  british_tea: {
    id: "british_tea",
    name: "british tea",
    cost: 1,
    rarity: "uncommon",
    image: "webp/british_tea.webp",
    heal: 7,
    getDesc: (lvl) => `heal ${7 * lvl} hp & draw ${lvl} card, but become embarrassed for 1 turn.`
  },

  tape: {
    id: "tape",
    name: "duct tape",
    cost: 1,
    rarity: "uncommon",
    image: "webp/tape.webp",
    getDesc: (lvl) => `combine 2 of the same non-taped card in hand into 1 upgraded (+${lvl}) card in your draw deck.`
  },

  drink: {
    id: "drink",
    name: "expired energy drink",
    cost: 0,
    rarity: "uncommon",
    image: "webp/energy_drink.webp",
    getDesc: (lvl) => `gain ${1 + lvl} nrg now & +1 max nrg this fight. take 2 dmg, -3 nrg next turn, poisoned 1.`
  },

  giveteammate_energy_drink: {
    id: "giveteammate_energy_drink",
    name: "share energy drink",
    cost: 0,
    rarity: "uncommon",
    image: "webp/giveteammate_energy_drink.webp",
    getDesc: (lvl) => `give a teammate +${1 + lvl} nrg next turn & draw 1 (solo: +${1 + lvl} nrg now, -1 next).`
  },

  vodka: {
    id: "vodka",
    name: "cheap vodka",
    cost: 1,
    rarity: "uncommon",
    image: "webp/vodka.webp",
    block: 6,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 6 * lvl, ctx.isModal);
      return `gain ${fmtStat(s, ctx.html)} block & gain annoyed for ${2 * lvl} turns (+1 atk per turn).`;
    }
  },

  giveteam_6pack_vodka: {
    id: "giveteam_6pack_vodka",
    name: "6-pack vodka",
    cost: 2,
    rarity: "rare",
    image: "webp/giveteam_6pack_vodka.webp",
    block: 6,
    getDesc: (lvl) => `give ALL players +${5 * lvl} block & annoyed for ${2 * lvl} turns.`
  },

  fake_employee_id: {
    id: "fake_employee_id",
    name: "fake employee id",
    cost: 1,
    rarity: "uncommon",
    image: "webp/fake_employee_id.webp",
    block: 5,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 5 * lvl, ctx.isModal);
      return `gain ${fmtStat(s, ctx.html)} block & gain +${8 * lvl} le coin.`;
    }
  },

  fake_bill: {
    id: "fake_bill",
    name: "counterfeit $100 bill",
    cost: 1,
    rarity: "uncommon",
    image: "webp/fake_bill.webp",
    getDesc: (lvl) => `enemy skips ${lvl} turn (rare chance to leave). 3 turns later they get 2x next atk.`
  },

  wallet: {
    id: "wallet",
    name: "stolen wallet",
    cost: 1,
    rarity: "uncommon",
    image: "webp/wallet.webp",
    getDesc: (lvl) => `draw ${lvl} card. if common, gain annoyed for 2 turns (+1 atk each turn).`
  },

  hot_potato: {
    id: "hot_potato",
    name: "hot potato",
    cost: 1,
    rarity: "uncommon",
    retain: true,
    image: "webp/hot_potato.webp",
    getDesc: (lvl) => `stays in hand; take ${2 * lvl} dmg at turn end if held. play to pass it to enemy.`
  },

  snatch: {
    id: "snatch",
    name: "snatch",
    cost: 2,
    rarity: "rare",
    image: "webp/snatch.webp",
    getDesc: (lvl, player) => {
      const base = player ? Math.max(1, 55 - player.snatchUsesThisFight * 5) : 55;
      const pct = Math.min(100, base + (lvl - 1) * 15);
      return `${pct}% chance to steal a random card from enemy (-5% each use this fight, min 1%).`;
    }
  },

  onion: {
    id: "onion",
    name: "onions",
    cost: 1,
    rarity: "common",
    image: "webp/onion.webp",
    damage: 4,
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 4 * lvl, ctx.target, ctx.isModal);
      return `onions. deal ${fmtStat(s, ctx.html)} dmg. 35% chance to add another onions to your hand.`;
    }
  },

  sunscreen: {
    id: "sunscreen",
    name: "forgot the sunscreen",
    cost: 1,
    rarity: "uncommon",
    damage: 4,
    image: "webp/sunscreen.webp",
    getDesc: (lvl, p, ctx = {}) => {
      const blk = previewBlk(p, 7 * lvl, ctx.isModal, true);
      const dmg = previewAtk(p, 4 * lvl, ctx.target, ctx.isModal, true);
      return `cures embarrassed & poison, gain ${fmtStat(blk, ctx.html)} block, deal ${fmtStat(dmg, ctx.html)} dmg.`;
    }
  },

  oilrina: {
    id: "oilrina",
    name: "oilrina",
    cost: 1,
    rarity: "uncommon",
    image: "webp/oilrina.webp",
    getDesc: (lvl) => `cover enemy in oil for ${2 * lvl} turns (+2 dmg taken per hit). draw 1 card.`
  },

  bald: {
    id: "bald",
    name: "very bald",
    cost: 1,
    rarity: "uncommon",
    damage: 3,
    image: "webp/bald.webp",
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 3 * lvl, ctx.target, ctx.isModal);
      return `blinding glare. stun enemy for ${lvl} turn and deal ${fmtStat(s, ctx.html)} dmg.`;
    }
  },

  impersonate: {
    id: "impersonate",
    name: "mirror mask",
    cost: 1,
    rarity: "uncommon",
    image: "webp/impersonate.webp",
    getDesc: (lvl) => `copy ${lvl} random non-gun card in hand (or draw 1 if empty).`
  },

  owner_10s: {
    id: "owner_10s",
    name: "admin for 10 seconds",
    cost: 2,
    rarity: "rare",
    aoe: true,
    vanish: true,
    damage: 10,
    image: "webp/owner_10s.webp",
    getDesc: (lvl, p, ctx = {}) => {
      const dmg = previewAtk(p, 10 * lvl, getAoePreviewTarget(ctx), ctx.isModal);
      const blk = previewBlk(p, 7 * lvl, ctx.isModal);
      return `deal ${fmtStat(dmg, ctx.html)} dmg to ALL enemies & gain ${fmtStat(blk, ctx.html)} block. vanishes for this fight.`;
    }
  },

  polycule: {
    id: "polycule",
    name: "the squad",
    cost: 2,
    rarity: "rare",
    damage: 3,
    image: "webp/polycule.webp",
    getDesc: (lvl, p, ctx = {}) => {
      const hit = previewAtk(p, 3 * lvl, ctx.target, ctx.isModal);
      const total = { val: hit.val * 5, base: hit.base * 5 };
      return `5-person jump! 5 hits of ${fmtStat(hit, ctx.html)} dmg (${fmtStat(total, ctx.html)} total).`;
    }
  },

  vc_killer: {
    id: "vc_killer",
    name: "vibe killer",
    cost: 1,
    rarity: "rare",
    aoe: true,
    damage: 5,
    image: "webp/vc_killer.webp",
    getDesc: (lvl, p, ctx = {}) => {
      const dmg = previewAtk(p, 5 * lvl, getAoePreviewTarget(ctx), ctx.isModal);
      return `deal ${fmtStat(dmg, ctx.html)} dmg to ALL enemies. chance for enemies to instantly dip (higher if low hp).`;
    }
  },

  bunnings_snag: {
    id: "bunnings_snag",
    name: "bunnings snag",
    cost: 1,
    rarity: "uncommon",
    power: true,
    vanish: true,
    heal: 4,
    image: "webp/bunnings_snag.webp",
    fallbackEmoji: "🌭",
    getDesc: (lvl) => `POWER: heal ${4 * lvl} hp. for this fight, whenever you heal in combat deal ${4 * lvl} dmg to a random enemy.`
  },

  tinfoil_hat: {
    id: "tinfoil_hat",
    name: "tin foil hat",
    cost: 1,
    rarity: "uncommon",
    power: true,
    vanish: true,
    image: "webp/tinfoil_hat.webp",
    fallbackEmoji: "🛸",
    getDesc: (lvl) => `POWER: for this fight, gain +${3 * lvl} block at turn end & immune to stunned/embarrassed.`
  },

  pyramid_scheme: {
    id: "pyramid_scheme",
    name: "pyramid scheme",
    cost: 1,
    rarity: "rare",
    power: true,
    vanish: true,
    image: "webp/pyramid_scheme.webp",
    fallbackEmoji: "🔺",
    getDesc: (lvl) => `RARE POWER: for this fight, all attacks gain +${lvl} dmg and +${3 * lvl} le coin on play.`
  },

  bribe: {
    id: "bribe",
    name: "bribe",
    cost: 1,
    rarity: "uncommon",
    damage: 14,
    image: "webp/bribe.webp",
    fallbackEmoji: "💵",
    getDesc: (lvl, p, ctx = {}) => {
      const canPay = !p || p.bux >= 15;
      const base = canPay ? 14 * lvl : 4 * lvl;
      const s = previewAtk(p, base, ctx.target, ctx.isModal);
      return `spend 15 le coin to deal ${fmtStat(s, ctx.html)} dmg & stun ${lvl} turn (if broke, ${4 * lvl} dmg).`;
    }
  },

  clown_makeup: {
    id: "clown_makeup",
    name: "clown makeup",
    cost: 1,
    rarity: "uncommon",
    block: 8,
    image: "webp/clown_makeup.webp",
    fallbackEmoji: "🤡",
    getDesc: (lvl, p, ctx = {}) => {
      const blk = previewBlk(p, 8 * lvl, ctx.isModal);
      return `become embarrassed, draw 2 cards, gain ${fmtStat(blk, ctx.html)} block & ${2 * lvl} annoyed.`;
    }
  },

  shopping_cart: {
    id: "shopping_cart",
    name: "runaway trolley",
    cost: 2,
    rarity: "rare",
    aoe: true,
    damage: 12,
    image: "webp/shopping_cart.webp",
    fallbackEmoji: "🛒",
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewAtk(p, 12 * lvl, getAoePreviewTarget(ctx), ctx.isModal);
      return `RARE: strip ${6 * lvl} block & deal ${fmtStat(s, ctx.html)} dmg to ALL enemies.`;
    }
  },

  fire_extinguisher: {
    id: "fire_extinguisher",
    name: "fire extinguisher",
    cost: 1,
    rarity: "common",
    block: 8,
    image: "webp/fire_extinguisher.webp",
    fallbackEmoji: "🧯",
    getDesc: (lvl, p, ctx = {}) => {
      const s = previewBlk(p, 8 * lvl, ctx.isModal, true);
      return `gain ${fmtStat(s, ctx.html)} block & cure poison/embarrassed. if enemy is oiled, stun ${lvl} turn.`;
    }
  },

  parking_ticket: {
    id: "parking_ticket",
    name: "parking ticket",
    cost: 1,
    rarity: "curse",
    curse: true,
    retain: true,
    vanish: true,
    image: "webp/parking_ticket.webp",
    fallbackEmoji: "🎫",
    getDesc: () => "CURSE: stays in hand. if unplayed at turn end, lose 5 le coin (or 3 hp if broke). play to pay off & vanish."
  },

  spam_call: {
    id: "spam_call",
    name: "spam call",
    cost: 1,
    rarity: "curse",
    curse: true,
    retain: true,
    vanish: true,
    image: "webp/spam_call.webp",
    fallbackEmoji: "📵",
    getDesc: () => "CURSE: stays in hand. if unplayed at turn end, take 2 dmg & become embarrassed. play to hang up & vanish."
  },

  fighter_jet: {
    id: "fighter_jet",
    name: "fighter jet",
    cost: 3,
    rarity: "rare",
    aoe: true,
    vanish: true,
    damage: 20,
    image: "webp/fighter_jet.webp",
    fallbackEmoji: "✈️",
    getDesc: (lvl, p, ctx = {}) => {
      const aoe = previewAtk(p, 20 * lvl, getAoePreviewTarget(ctx), ctx.isModal);
      const crash = previewAtk(p, 12 * lvl, ctx.target, ctx.isModal);
      return `RARE: ADMM barrage strips ALL block, deals ${fmtStat(aoe, ctx.html)} dmg & stuns ALL, then THROWS THE ENTIRE JET at target for +${fmtStat(crash, ctx.html)} dmg! vanishes.`;
    }
  }
};

const DROP_BY_RARITY = {
  common: [
    "slap",
    "punch",
    "stick",
    "stone",
    "baton",
    "trash_lid",
    "tap_water",
    "ice_pack",
    "shield",
    "bandaids",
    "onion",
    "fire_extinguisher",
    "lunchbox",
    "toilet_paper",
    "mystery_kebab",
    "fake_employee_id",
    "wallet",
    "vodka",
    "smoke_grenade"
  ],
  uncommon: [
    "brick",
    "crowbar",
    "pocket_lint",
    "taser",
    "poison",
    "matchstick",
    "slipper",
    "card_trick",
    "tax_evasion",
    "pizza_slice",
    "giveteam_toilet_paper_pack",
    "giveteammate_heal_potion",
    "ultra_comfy_bed",
    "british_tea",
    "tape",
    "drink",
    "giveteammate_energy_drink",
    "giveteam_6pack_vodka",
    "fake_bill",
    "hot_potato",
    "sunscreen",
    "oilrina",
    "bald",
    "impersonate",
    "bunnings_snag",
    "bribe",
    "clown_makeup",
    "snatch"
  ],
  rare: [
    "adrenaline",
    "flashbang",
    "tinfoil_hat",
    "rocket_launcher",
    "owner_10s",
    "polycule",
    "vc_killer",
    "uno_reverse",
    "biohazard",
    "curse_of_ra",
    "pyramid_scheme",
    "shopping_cart",
    "fighter_jet"
  ]
};

const LATE_GAME_RARES = new Set(["fighter_jet", "owner_10s", "rocket_launcher", "curse_of_ra"]);

["common", "uncommon", "rare"].forEach((rar) => {
  DROP_BY_RARITY[rar].forEach((id) => {
    if (CARD_LIBRARY[id]) CARD_LIBRARY[id].rarity = rar;
  });
});

const ENEMY_TYPES = {
  burglar: {
    id: "burglar",
    name: "Burglar",
    emoji: "🥷",
    tier: 1,
    maxHp: 12,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.10,
    trait: "burglar: pickpocket steals up to 5 le coin if unblocked.",
    image: "webp/enemy_burglar.webp",
    introLines: ["hand over le coin", "nice deck u got there", "onions", "empty your pockets"],
    hurtLines: ["ow wtf", "bro chill", "my loot sack!!"],
    moves: [
      { id: "sack", label: "loot sack", min: 4, max: 6, line: "smacked u with a loot sack" },
      { id: "yoink", label: "pickpocket (-5$)", min: 3, max: 4, stealBux: 5, line: "yoinked ur le coin!!" }
    ]
  },

  racoon: {
    id: "racoon",
    name: "Racoon",
    emoji: "🦝",
    tier: 1,
    maxHp: 10,
    startBlock: 0,
    attacksPerPlayer: 2,
    leaveChance: 0.14,
    trait: "racoon: attacks twice per turn. 10% chance per hit to steal a card.",
    image: "webp/enemy_racoon.webp",
    introLines: ["*hisses in trash*", "*rummages loudly*", "give me ur shinies", "onions"],
    hurtLines: ["*angry chittering*", "HISS", "hey!!"],
    moves: [
      { id: "trash", label: "trash throw", min: 2, max: 3, line: "threw garbage at u" },
      { id: "bite", label: "rabid bite", min: 2, max: 4, line: "bit your ankle" }
    ]
  },

  drunkguy: {
    id: "drunkguy",
    name: "Drunk Guy",
    emoji: "🍻",
    tier: 1,
    maxHp: 15,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.12,
    hitChance: 0.50,
    tripChance: 0.15,
    trait: "drunk guy: 50% hit chance, 15% chance to trip (-3 hp).",
    image: "webp/enemy_drunkguy.webp",
    introLines: ["*hic* i love u guys", "u lookin at me bro??", "hold my beer"],
    hurtLines: ["woah hey *hic*", "i barely felt that", "ouch bro"],
    moves: [
      { id: "punch", label: "sloppy punch (50%)", min: 5, max: 6, line: "threw a wild punch" },
      { id: "bottle", label: "beer bottle (50%)", min: 6, max: 8, line: "smacked u with a bottle" }
    ]
  },

  goose: {
    id: "goose",
    name: "Goose",
    emoji: "🪿",
    tier: 1,
    maxHp: 13,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.15,
    trait: "goose: honks embarrass u & bread swipe can steal a card.",
    image: "webp/enemy_goose.webp",
    introLines: ["HONK", "*flaps aggressively*", "peace was never an option"],
    hurtLines: ["HISS", "*angry honking*", "HONK?!"],
    moves: [
      { id: "peck", label: "ankle peck", min: 4, max: 6, line: "pecked your shin" },
      { id: "honk", label: "menacing honk", min: 2, max: 4, embarrass: true, sfx: "honk", line: "HONKED loudly (embarrassed!)" },
      { id: "bread", label: "bread swipe", min: 3, max: 4, stealCardChance: 0.35, line: "charged for your cards!" }
    ]
  },

  pigeon: {
    id: "pigeon",
    name: "Pigeon",
    emoji: "🐦",
    tier: 1,
    maxHp: 11,
    startBlock: 0,
    attacksPerPlayer: 2,
    hitChance: 0.50,
    leaveChance: 0.16,
    trait: "pigeon: attacks twice per turn with 50% miss chance. poop bomb embarrasses u.",
    image: "webp/enemy_pigeon.webp",
    introLines: ["*coo*", "*stares blankly*", "got any crumbs?"],
    hurtLines: ["*frantic flapping*", "COO!", "*drops feather*"],
    moves: [
      { id: "flap", label: "wing flap (50%)", min: 2, max: 3, line: "flapped in your face" },
      { id: "poop", label: "poop bomb (50%)", min: 3, max: 4, embarrass: true, line: "bombed your shoulder (embarrassed!)" }
    ]
  },

  binchicken: {
    id: "binchicken",
    name: "Bin Chicken",
    emoji: "🦩",
    tier: 1,
    maxHp: 14,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.14,
    trait: "bin chicken: raids your lunch (heals itself) & swipes cards.",
    image: "webp/enemy_binchicken.webp",
    introLines: ["*raids your coles bag*", "got any hot chips??", "*bin juice drips*"],
    hurtLines: ["SQUAWK!!", "my bin juice!!", "*drops chip*"],
    moves: [
      { id: "chip", label: "chip heist (+3 hp)", min: 3, max: 5, selfHeal: 3, line: "stole a hot chip (+3 hp)" },
      { id: "binraid", label: "bin raid", min: 4, max: 5, stealCardChance: 0.3, line: "rummaged through your deck!" }
    ]
  },

  mallcop: {
    id: "mallcop",
    name: "Mall Cop",
    emoji: "👮",
    tier: 2,
    maxHp: 22,
    startBlock: 5,
    attacksPerPlayer: 1,
    leaveChance: 0.05,
    trait: "mall cop: starts with block. taser stuns u (2-turn cooldown).",
    image: "webp/enemy_mallcop.webp",
    introLines: ["no running in the food court", "show me some id", "segway engaged"],
    hurtLines: ["assaulting an officer!!", "backup!!", "ow my badge"],
    moves: [
      { id: "baton", label: "baton whack", min: 5, max: 7, line: "whacked u with a baton" },
      { id: "taser", label: "taser (stun!)", min: 3, max: 4, stun: 1, line: "tased u (stunned!)" }
    ]
  },

  karen: {
    id: "karen",
    name: "Karen",
    emoji: "💇‍♀️",
    tier: 2,
    maxHp: 21,
    startBlock: 3,
    attacksPerPlayer: 1,
    leaveChance: 0.03,
    trait: "karen: embarrasses u, gains annoyed atk & shields up.",
    image: "webp/enemy_karen.webp",
    introLines: ["WHERE IS THE MANAGER", "i know the owner!!", "this is illegal!!"],
    hurtLines: ["IM CALLING CORPORATE", "ASSAULT!!", "YOURE FIRED"],
    moves: [
      { id: "complaint", label: "loud complaint", min: 4, max: 6, embarrass: true, line: "screamed at u (embarrassed!)" },
      { id: "review", label: "1-star review", min: 3, max: 5, selfAnnoy: 2, line: "left a 1-star review (+annoyed)" },
      { id: "manager", label: "demand refund", min: 4, max: 5, selfBlock: 5, line: "demanded a refund (+5 blk)" }
    ]
  },

  landlord: {
    id: "landlord",
    name: "The Landlord",
    emoji: "🔑",
    tier: 2,
    maxHp: 24,
    startBlock: 4,
    attacksPerPlayer: 1,
    leaveChance: 0.04,
    trait: "landlord: Rent Due steals 8 le coin, or deals +4 bonus dmg if you're broke (<10$).",
    image: "webp/enemy_landlord.webp",
    introLines: ["rent's up 40% btw", "no pets, no joy", "tip your landlord"],
    hurtLines: ["that's coming out of your bond!", "EVICTED!!", "my investment property!!"],
    moves: [
      { id: "rent", label: "rent due (-8$/+4)", min: 4, max: 6, rentCheck: true, line: "collected rent" },
      { id: "inspect", label: "surprise inspection", min: 5, max: 7, selfBlock: 4, line: "inspected your baseboards (+4 blk)" }
    ]
  },

  cryptobro: {
    id: "cryptobro",
    name: "Crypto Bro",
    emoji: "📉",
    tier: 2,
    maxHp: 22,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.08,
    trait: "crypto bro: 50% TO THE MOON (+6 blk & annoyed) / 50% RUG PULLED (loses blk & -4 hp).",
    image: "webp/enemy_cryptobro.webp",
    introLines: ["buy my jpeg bro", "have fun staying poor", "WAGMI bro trust me"],
    hurtLines: ["FUD!!", "this is good for bitcoin", "my apes!!"],
    moves: [
      { id: "shill", label: "crypto pitch", min: 5, max: 7, line: "pitched a rugpull coin" },
      { id: "moon", label: "50% moon / rugpull", min: 3, max: 5, cryptoGamble: true, line: "checked the charts" }
    ]
  },

  floridaman: {
    id: "floridaman",
    name: "Florida Man",
    emoji: "🐊",
    tier: 3,
    maxHp: 30,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.05,
    trait: "florida man: heavy gator throws, poison copper wire & wild buffs.",
    image: "webp/enemy_floridaman.webp",
    introLines: ["hold my gator", "watch this bro", "i just drank pool water"],
    hurtLines: ["barely a scratch", "that all u got??", "my gator!!"],
    moves: [
      { id: "gator", label: "alligator toss", min: 7, max: 9, line: "threw an entire alligator" },
      { id: "wire", label: "spicy wire (psn)", min: 5, max: 6, poison: 1, line: "zapped u with rusty wire (+psn)" },
      { id: "chaos", label: "swamp rage", min: 4, max: 6, selfAnnoy: 2, selfBlock: 4, line: "powered up in the swamp" }
    ]
  },

  emu: {
    id: "emu",
    name: "Rogue Emu",
    emoji: "🦩",
    tier: 3,
    maxHp: 26,
    startBlock: 0,
    startEvade: 1,
    attacksPerPlayer: 1,
    leaveChance: 0.04,
    trait: "rogue emu: won a war! dodges the 1st regular attack hit every turn.",
    image: "webp/enemy_emu.webp",
    introLines: ["*won the 1932 war*", "*menacing drum sound*", "*stares dead-eyed*"],
    hurtLines: ["*sprints sideways*", "*angry booming*", "NOT AGAIN"],
    moves: [
      { id: "kick", label: "war kick", min: 7, max: 9, line: "dropkicked you like 1932" },
      { id: "sprint", label: "feint dash", min: 5, max: 7, selfAnnoy: 1, line: "zig-zagged menacingly (+annoyed)" }
    ]
  },

  taxauditor: {
    id: "taxauditor",
    name: "Tax Auditor",
    emoji: "🧾",
    tier: 3,
    maxHp: 35,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.02,
    trait: "tax auditor: tax bill deals +1 dmg per 3 non-gun cards in your deck.",
    image: "webp/enemy_taxauditor.webp",
    introLines: ["did u claim those cards?", "your receipts please", "audit time"],
    hurtLines: ["thats a penalty fee", "noted in your file", "unprofessional"],
    moves: [
      { id: "clipboard", label: "clipboard smack", min: 5, max: 7, line: "smacked u with a clipboard" },
      { id: "papers", label: "binded papers", min: 6, max: 8, line: "threw binded paper at u" },
      { id: "taxbill", label: "tax bill (+1/3 cards)", base: 2, isTaxBill: true, line: "handed u a tax bill" }
    ]
  },

  boss_megagoose: {
    id: "boss_megagoose",
    name: "THE MEGA GOOSE",
    emoji: "👑🪿",
    tier: 4,
    bossOnly: true,
    maxHp: 34,
    startBlock: 4,
    attacksPerPlayer: 1,
    leaveChance: 0,
    trait: "ACT 1 BOSS: steals cards, honks to embarrass u, and goes BERSERK (+2 atk) below 50% HP!",
    image: "webp/enemy_boss_megagoose.webp",
    fallbackImage: "webp/enemy_goose.webp",
    introLines: ["THE CARPARK IS MINE!!", "H O N K ! !", "EMPTY YOUR BREAD POCKETS"],
    hurtLines: ["ULTRA HONK!!", "YOU DARE?!", "*deafening flapping*"],
    moves: [
      { id: "megahonk", label: "SUPREME HONK", min: 5, max: 7, embarrass: true, sfx: "honk", line: "UNLEASHED THE SUPREME HONK!!" },
      { id: "heist", label: "grand bread heist", min: 6, max: 8, stealCardChance: 0.5, line: "mugged you for a card!!" },
      { id: "wings", label: "wing hurricane", min: 7, max: 9, selfBlock: 5, line: "flapped like a helicopter (+5 blk)" }
    ]
  },

  boss_manager: {
    id: "boss_manager",
    name: "THE FINAL MANAGER",
    emoji: "👔🔥",
    tier: 4,
    bossOnly: true,
    maxHp: 38,
    startBlock: 10,
    attacksPerPlayer: 1,
    leaveChance: 0,
    trait: "ACT 2 BOSS: gains +1 permanent ATK every time you play a 0-cost card! Heavy shields.",
    image: "webp/enemy_boss_manager.webp",
    fallbackImage: "webp/enemy_karen.webp",
    introLines: ["I AM THE MANAGER.", "NO REFUNDS. EVER.", "SECURITY!!"],
    hurtLines: ["THAT'S A WRITE-UP!", "BANNED FROM THE FOOD COURT!", "CHECK THE POLICY!!"],
    moves: [
      { id: "policy", label: "store policy", min: 7, max: 9, selfBlock: 7, line: "cited store policy (+7 blk)" },
      { id: "writeup", label: "formal write-up", min: 6, max: 8, embarrass: true, addCurse: "spam_call", line: "filed a complaint (+spam call!)" },
      { id: "security", label: "call security", min: 8, max: 11, selfAnnoy: 2, line: "called mall security (+annoyed)" }
    ]
  },

  boss_irs: {
    id: "boss_irs",
    name: "SUPREME TAX AUDITOR",
    emoji: "🤖🧾",
    tier: 4,
    bossOnly: true,
    maxHp: 44,
    startBlock: 8,
    attacksPerPlayer: 1,
    leaveChance: 0,
    trait: "ACT 3 BOSS: shoves Parking Ticket & Spam Call curses into your deck & hits with Mega Audit!",
    image: "webp/enemy_boss_irs.webp",
    fallbackImage: "webp/enemy_taxauditor.webp",
    introLines: ["YOUR DEDUCTIONS ARE FRAUD.", "AUDIT PROTOCOL ENGAGED.", "PAY UP."],
    hurtLines: ["PENALTY INTEREST APPLIED!", "NON-DEDUCTIBLE!!", "SYSTEM OVERRIDE!"],
    moves: [
      { id: "mega_audit", label: "MEGA AUDIT (+1/3 cards)", base: 4, isTaxBill: true, line: "served a MEGA AUDIT BILL!!" },
      { id: "fine", label: "parking fine (+curse)", min: 7, max: 9, addCurse: "parking_ticket", stealBux: 8, line: "slapped a parking ticket on u!" },
      { id: "garnish", label: "wage garnish", min: 9, max: 12, selfBlock: 6, line: "garnished your wages (+6 blk)" }
    ]
  },

  boss_merchant: {
    id: "boss_merchant",
    name: "THE COLES MERCHANT",
    emoji: "🛒🔫",
    tier: 5,
    bossOnly: true,
    isMerchant: true,
    maxHp: 10000000,
    startBlock: 25,
    attacksPerPlayer: 1,
    leaveChance: 0,
    trait: "SECRET BOSS: 10,000,000 HP at Lv1 (scales steeply per level!), carries a Revolver & INFINITE ammo cards (Snatchable, gun is NOT!).",
    image: "webp/merchant.webp",
    fallbackImage: "webp/shop.webp",
    introLines: ["DOWN DOWN, YOUR HP IS DOWN!!", "NO SHOPLIFTING IN MY COLES!!", "I GOT 10 MILLION HP AND INFINITE AMMO KID!!"],
    hurtLines: ["BARELY A SCRATCH!!", "THAT'S GOING ON YOUR TAB!!", "CLEANUP ON AISLE YOU!!"],
    moves: [
      { id: "merchant_shoot", label: "REVOLVER SHOT", min: 16, max: 20, merchantShoot: true, line: "pulled the trigger!!" },
      { id: "merchant_reload", label: "INFINITE AMMO RELOAD", min: 0, max: 0, merchantReload: true, line: "loaded fresh ammo from his infinite apron!!" },
      { id: "merchant_pricecheck", label: "PRICE CHECK (-10$)", min: 10, max: 13, stealBux: 10, selfBlock: 12, line: "scanned your forehead (-10$ & +12 blk)" },
      { id: "merchant_checkout", label: "REGISTER SLAM (+ticket)", min: 13, max: 16, addCurse: "parking_ticket", line: "slammed the cash register on u (+receipt!)" }
    ]
  }
};

const GOOF_TRIVIA_BANK = [
  {
    id: "emu_war",
    q: "Which bird canonically won a military war against Australia in 1932?",
    options: [
      { id: "emu", label: "The Rogue Emu", outcome: "best", note: "CORRECT! 1932 legends never lose. +40 le coin & +6 hp!" },
      { id: "goose", label: "The Mega Goose", outcome: "ok", note: "Close vibe, wrong bird. +10 le coin for effort." },
      { id: "binchicken", label: "The Bin Chicken", outcome: "bad", note: "WRONG! A bin chicken stole your chips (-6 dmg)!" },
      { id: "pigeon", label: "A Street Pigeon", outcome: "ambush", ambushEnemies: [{ typeId: "pigeon" }, { typeId: "binchicken" }], note: "WRONG! A Pigeon and Bin Chicken swooped straight into the cab!! FIGHT!!" }
    ]
  },
  {
    id: "empty_gun",
    q: "In GOOFDECK, what happens if you pull the trigger on an EMPTY gun (0/6)?",
    options: [
      { id: "click", label: "Embarrassed & NRG drops to 1", outcome: "best", note: "DING DING DING! Pure humiliation knowledge! +35 le coin & +1 random uncommon card!" },
      { id: "dmg", label: "Deals 5 blunt dmg anyway", outcome: "bad", note: "NOPE! Trapdoor! (-7 dmg)" },
      { id: "reload", label: "Auto-loads 1 bullet", outcome: "bad", note: "BRO WISHES! (-7 dmg & spam call!)" },
      { id: "win", label: "Enemy dies of laughter", outcome: "ok", note: "Honestly fair guess lol. +10 le coin." }
    ]
  },
  {
    id: "oil_ignite",
    q: "What happens when you hit an OILED enemy with a Matchstick?",
    options: [
      { id: "ignite", label: "IGNITE (+12 bonus dmg & clears oil!)", outcome: "best", note: "CERTIFIED ARSONIST! +40 le coin & +1 free Matchstick!" },
      { id: "psn", label: "Applies 4 Poison", outcome: "bad", note: "WRONG! You burned your own fingers (-6 dmg)!" },
      { id: "slip", label: "Makes them flee immediately", outcome: "bad", note: "NOPE! Host threw a brick at you (-7 dmg)!" },
      { id: "heal", label: "Cooks a Bunnings Snag", outcome: "ok", note: "Delicious wrong answer. +5 hp!" }
    ]
  },
  {
    id: "ac_bonus",
    q: "LIGHTNING ROUND: What does the 'A' in CFA-44 Nosferatu stand for?",
    options: [
      { id: "estovakia", label: "ADMM / Estovakian Superfighter", outcome: "best", note: "TRUE ACE PILOT! +45 le coin & +1 rare card!" },
      { id: "armored", label: "Armored Core", outcome: "awful", note: "WRONG FRANCHISE AGAIN!! Double trapdoor! (-10 dmg & Parking Ticket!)" },
      { id: "aircon", label: "Air Conditioner", outcome: "bad", note: "COOL GUESS, STILL WRONG (-6 dmg)!" },
      { id: "aussie", label: "Australian Magpie", outcome: "ok", note: "Honestly just as dangerous. +10 le coin." }
    ]
  },
  {
    id: "drunkard_passive",
    q: "What does becoming EMBARRASSED do when you play The Drunkard?",
    options: [
      { id: "buff", label: "Liquid Courage: +3 bonus ATK instead of -1!", outcome: "best", note: "EXPERT GOOFOLOGIST! +40 le coin & +1 Cheap Vodka!" },
      { id: "stun", label: "Stuns you for 2 turns", outcome: "bad", note: "WRONG! Drunk Guy stumbled into the cab!! FIGHT!!", outcomeOverride: "ambush" },
      { id: "heal", label: "Heals 10 HP", outcome: "bad", note: "Nope! (-6 dmg)" },
      { id: "nothing", label: "Nothing at all", outcome: "ok", note: "Half-credit for guessing. +10 le coin." }
    ]
  },
  {
    id: "tax_bill",
    q: "How does the Tax Auditor's 'Tax Bill' attack scale its damage?",
    options: [
      { id: "deck", label: "+1 dmg per 3 non-gun cards in your deck", outcome: "best", note: "ATO CERTIFIED! +40 le coin & +1 Tax Evasion!" },
      { id: "bux", label: "Takes half your le coin", outcome: "ok", note: "Don't give them ideas lol. +10 le coin." },
      { id: "wave", label: "Deals your current Wave x10", outcome: "bad", note: "NOPE! (-6 dmg)" },
      { id: "audit", label: "It never deals damage", outcome: "ambush", ambushEnemies: [{ typeId: "taxauditor" }], note: "WRONG! A Tax Auditor just stepped out of the trunk!! FIGHT!!" }
    ]
  },
  {
    id: "blue_bullet",
    q: "What makes a BLUE BULLET different from a normal bullet in your revolver?",
    options: [
      { id: "aoe", label: "Hits ALL enemies at once (max 1 in gun)", outcome: "best", note: "DEADEYE KNOWLEDGE! +45 le coin & +1 Single Bullet!" },
      { id: "freeze", label: "Freezes enemies for 3 turns", outcome: "bad", note: "Wrong game! (-6 dmg)" },
      { id: "heal", label: "Heals your whole party", outcome: "ok", note: "Friendly fire healer? Funny guess, +10 le coin." },
      { id: "nothing", label: "It's purely cosmetic", outcome: "bad", note: "BRUH! (-7 dmg & Spam Call)" }
    ]
  },
  {
    id: "manager_boss",
    q: "What triggers THE FINAL MANAGER (Act 2 Boss) to permanently gain +1 ATK?",
    options: [
      { id: "zero", label: "Playing any 0-cost card (other than the gun)", outcome: "best", note: "EMPLOYEE OF THE MONTH! +45 le coin & +1 uncommon card!" },
      { id: "heal", label: "Healing above 50% HP", outcome: "bad", note: "NOPE! (-6 dmg)" },
      { id: "block", label: "Gaining more than 10 Block", outcome: "ok", note: "Close guess! +10 le coin." },
      { id: "karen", label: "Asking for a refund", outcome: "ambush", ambushEnemies: [{ typeId: "karen" }], note: "WRONG! A Karen overheard you and opened the cab door!! FIGHT!!" }
    ]
  },
  {
    id: "bunnings_lore",
    q: "CRITICAL AUSSIE SAFETY QUESTION: Where do the onions go on a Bunnings Snag?",
    options: [
      { id: "under", label: "UNDER the sausage (official safety ruling)", outcome: "best", note: "OH&S LEGEND!! +35 le coin & +1 Bunnings Snag!" },
      { id: "top", label: "On top like a reckless rebel", outcome: "ok", note: "Living dangerously! +15 le coin." },
      { id: "none", label: "No onions at all", outcome: "bad", note: "UN-AUSTRALIAN!! (-6 dmg)" },
      { id: "raw", label: "Eat the raw onion whole", outcome: "ok", note: "Tony Abbott style! +1 Onions card & +5 HP." }
    ]
  },
  {
    id: "landlord_rent",
    q: "What happens if The Landlord uses 'Rent Due' when you have less than 8 le coin?",
    options: [
      { id: "bonus", label: "Deals +4 bonus damage instead!", outcome: "best", note: "TENANT RIGHTS EXPERT! +40 le coin!" },
      { id: "forgive", label: "He politely waives rent for the month", outcome: "ambush", ambushEnemies: [{ typeId: "landlord" }], note: "HAHAHA AS IF!! A Landlord kicked open the cab door!! FIGHT!!" },
      { id: "card", label: "Steals your highest rarity card", outcome: "bad", note: "Nope! (-6 dmg)" },
      { id: "sleep", label: "He falls asleep", outcome: "ok", note: "Wishful thinking. +10 le coin." }
    ]
  }
];

const GAMESHOW_BANKS = {
  ac_gameshow: [
    {
      title: "GOOFY GAMESHOW: BEST AC GAME?",
      text: "\"WELCOME BACK TO WHO WANTS TO KEEP THEIR KNEECAPS!! Answer right for FAT LOOT. Get it wrong and we drop the trapdoor! QUESTION: What is the BEST AC game?!\"",
      choices: [
        { id: "ac6", label: "Ace Combat 6: Fires of Liberation", cost: 0 },
        { id: "ac7", label: "Ace Combat 7: Skies Unknown", cost: 0 },
        { id: "armored_core", label: "Armored Core VI", cost: 0 },
        { id: "animal_crossing", label: "Animal Crossing", cost: 0 }
      ]
    },
    {
      title: "GOOFY GAMESHOW: BEST WAY TO PAY RENT?",
      text: "\"WELCOME TO FINANCIAL LITERACY NIGHTMARE!! QUESTION: Rent is due in 10 minutes and you have 3 le coin. What do you do?!\"",
      choices: [
        { id: "tax_evade", label: "Move your assets to the Cayman Carpark", cost: 0 },
        { id: "tip_landlord", label: "Politely tip your landlord 20%", cost: 0 },
        { id: "buy_jpeg", label: "Put the 3 le coin into a 1000x Rugpull Coin", cost: 0 },
        { id: "squat", label: "Declare Squatter's Rights inside Coles", cost: 0 }
      ]
    },
    {
      title: "GOOFY GAMESHOW: 2AM SURVIVAL MEAL?",
      text: "\"HOST: It's 2:14 AM behind Coles and you're on 4 HP. Which meal saves your life?!\"",
      choices: [
        { id: "snag", label: "A Fresh Bunnings Snag (Onions Underneath)", cost: 0 },
        { id: "kebab", label: "Sketchy Garlic-Sauce Mystery Kebab", cost: 0 },
        { id: "bin_juice", label: "Dumpster Bin Juice Straight From the Source", cost: 0 },
        { id: "expired_drink", label: "2014 Glowing Energy Drink", cost: 0 }
      ]
    },
    {
      title: "GOOFY GAMESHOW: CARPARK 1V1 CHAMPION?",
      text: "\"HOST: Final round! Put 100 le coin on the undisputed heavyweight king of Australia!!\"",
      choices: [
        { id: "emu", label: "1932 War-Veteran Rogue Emu", cost: 0 },
        { id: "goose", label: "Unstoppable Honking Goose", cost: 0 },
        { id: "florida", label: "Shirtless Florida Man + Service Gator", cost: 0 },
        { id: "mallcop", label: "Westfield Mall Cop on a Segway", cost: 0 }
      ]
    },
    {
      title: "GOOFY GAMESHOW: LEGAL SELF-DEFENSE?",
      text: "\"HOST: A Burglar corners you in Aisle 7. Which of these is 100% street-legal?!\"",
      choices: [
        { id: "cardboard", label: "Cardboard Box Armor + Expired Band-Aids", cost: 0 },
        { id: "cfa44", label: "Throwing an Entire 30-Ton CFA-44 Fighter Jet", cost: 0 },
        { id: "fake100", label: "Handing Him a Wet Counterfeit $100 Bill", cost: 0 },
        { id: "taser_mall", label: "Unlicensed 50,000-Volt Taser", cost: 0 }
      ]
    }
  ],
  briefcase_pools: [
    {
      subtitle: "One has a Relic + 45 le coin, one has 20 le coin + snacks, and one has an ANGRY GOOSE ready to fight!",
      cases: ["jackpot", "cash", "goose_fight"]
    },
    {
      subtitle: "One has a Rare Card + 50 le coin, one has a Free Bullet, and one has a DUMPSTER DUO ambush!",
      cases: ["rare_vault", "bullet_case", "dumpster_fight"]
    },
    {
      subtitle: "One has a Random Relic, one has 35 le coin, and one is an ATO AUDIT TRAP (instant fight)!",
      cases: ["relic_only", "cash_big", "audit_fight"]
    }
  ],
  price_is_wrong: [
    {
      item: "A 24-Pack of 2020 Panic-Buyer Toilet Paper",
      realPrice: "$35",
      options: [
        { id: "exact", label: "35 le coin (Spot On!)", outcome: "best" },
        { id: "close", label: "25 le coin", outcome: "ok" },
        { id: "wild", label: "900 le coin (Crypto Valuation)", outcome: "ambush", ambushEnemies: [{ typeId: "cryptobro" }] }
      ]
    },
    {
      item: "One Slightly-Used CFA-44 Nosferatu Fighter Jet",
      realPrice: "$55 (Coles Clearance)",
      options: [
        { id: "exact", label: "55 le coin (Down Down Prices Are Down!)", outcome: "best" },
        { id: "close", label: "100 le coin", outcome: "ok" },
        { id: "wild", label: "Free if you scan it as Brown Onions", outcome: "ambush", ambushEnemies: [{ typeId: "mallcop" }, { typeId: "karen" }] }
      ]
    },
    {
      item: "An Authentic Bunnings Sausage Sizzle (With Onions)",
      realPrice: "$3.50",
      options: [
        { id: "exact", label: "$3.50 (Sacred National Standard)", outcome: "best" },
        { id: "close", label: "$2.50 (2018 Nostalgia Price)", outcome: "ok" },
        { id: "wild", label: "$24.99 Artisan Brioche Experience", outcome: "ambush", ambushEnemies: [{ typeId: "goose" }, { typeId: "binchicken" }] }
      ]
    },
    {
      item: "One Glowing Blue Bullet From a Shady Trench Coat",
      realPrice: "175 le coin",
      options: [
        { id: "exact", label: "175 le coin (Shop Sticker Price)", outcome: "best" },
        { id: "close", label: "120 le coin (With Coupon Book)", outcome: "ok" },
        { id: "wild", label: "5 le coin & a Firm Handshake", outcome: "ambush", ambushEnemies: [{ typeId: "burglar" }, { typeId: "drunkguy" }] }
      ]
    },
    {
      item: "One Studio Apartment (Literally a Cardboard Box)",
      realPrice: "$650/week + Bond",
      options: [
        { id: "exact", label: "$650/week (Australian Housing Market)", outcome: "best" },
        { id: "close", label: "$300/week", outcome: "ok" },
        { id: "wild", label: "Rent Should Be Affordable", outcome: "ambush", ambushEnemies: [{ typeId: "landlord" }] }
      ]
    }
  ],
  three_doors: [
    {
      intro: "\"BEHIND DOOR #1, #2, AND #3: One hides a Relic Vault, one hides a Duct-Tape Station (+2 Upgrades), and one hides an ANGRY FLORIDA MAN!\"",
      doors: ["relic_vault", "upgrade_room", "florida_ambush"]
    },
    {
      intro: "\"THREE SKETCHY BACK-ALLEY DOORS: One hides 60 Le Coin + Rare Card, one hides a Free Heal + Bullet, and one hides a GOOSE SQUAD!\"",
      doors: ["cash_rare", "heal_ammo", "goose_squad_ambush"]
    },
    {
      intro: "\"PICK A DOOR BEHIND COLES: One hides a Random Relic + 25$, one hides a Secret Stash of 2 Uncommon Cards, and one is a MALL COP STING!\"",
      doors: ["relic_cash", "card_stash", "cop_sting_ambush"]
    }
  ],
  family_brawl: [
    {
      q: "WE SURVEYED 100 PEOPLE AT 2AM: Top thing stolen from a Coles Carpark?",
      options: [
        { id: "top", label: "#1: A Wobbly Shopping Trolley", outcome: "best", note: "SURVEY SAYS #1 (64 POINTS)!! +45 le coin & +1 Runaway Trolley!" },
        { id: "mid", label: "#2: Someone's Hot Chips", outcome: "ok", note: "SURVEY SAYS #2 (22 POINTS)! +20 le coin & +6 hp." },
        { id: "strike", label: "X: Your Dignity", outcome: "ambush", ambushEnemies: [{ typeId: "burglar" }, { typeId: "racoon" }], note: "XXX STRIKE OUT!! The studio audience jumped the stage!! FIGHT!!" }
      ]
    },
    {
      q: "WE SURVEYED 100 PEOPLE: Worst thing to hear behind you in a dark alley?",
      options: [
        { id: "top", label: "#1: A Loud Aggressive 'HONK'", outcome: "best", note: "NUMBER ONE ANSWER (71 POINTS)!! +40 le coin & +1 Random Relic!" },
        { id: "mid", label: "#2: 'Hey Bro Want To Buy My NFT?'", outcome: "ok", note: "SURVEY SAYS #2 (19 POINTS)! +22 le coin." },
        { id: "strike", label: "X: Polite Jazz Music", outcome: "ambush", ambushEnemies: [{ typeId: "goose" }, { typeId: "drunkguy" }], note: "XXX WRONG!! An Angry Goose & Drunk Guy ruined the broadcast!! FIGHT!!" }
      ]
    },
    {
      q: "WE SURVEYED 100 ACCOUNTANTS: Fastest way to trigger an ATO Audit?",
      options: [
        { id: "top", label: "#1: Claiming a Fighter Jet as a Work Commute", outcome: "best", note: "DING DING #1 ANSWER!! +50 le coin & +1 Rare Card!" },
        { id: "mid", label: "#2: Paying Taxes in Counterfeit $100s", outcome: "ok", note: "SURVEY SAYS #2! +20 le coin & +1 Fake Bill." },
        { id: "strike", label: "X: Filing Honestly On Time", outcome: "ambush", ambushEnemies: [{ typeId: "taxauditor" }], note: "XXX BORING ANSWER!! The ATO Studio Auditor is fighting you!! FIGHT!!" }
      ]
    },
    {
      q: "WE SURVEYED 100 BIRDS: Best snack in the entire known universe?",
      options: [
        { id: "top", label: "#1: Stolen Coles Hot Chips & Bin Juice", outcome: "best", note: "UNANIMOUS #1 (98 BIRDS AGREED)!! +40 le coin & +10 HP!" },
        { id: "mid", label: "#2: Soggy White Sausage Bread", outcome: "ok", note: "SURVEY SAYS #2! +20 le coin." },
        { id: "strike", label: "X: Plain Dry Lettuce", outcome: "ambush", ambushEnemies: [{ typeId: "binchicken" }, { typeId: "pigeon" }], note: "XXX OFFENSIVE TO BIRDS!! Bin Chicken & Pigeon rushed the podium!! FIGHT!!" }
      ]
    }
  ]
};

const MYSTERY_EVENTS = [
  {
    id: "ac_gameshow",
    host: "🎙️ QUIZMASTER",
    badge: "GAMESHOW",
    title: "GOOFY GAMESHOW",
    text: "\"WELCOME BACK TO WHO WANTS TO KEEP THEIR KNEECAPS!!\"",
    isGameshow: true,
    choices: []
  },
  {
    id: "cash_cab",
    host: "🚕 2AM CABBIE",
    badge: "TRIVIA",
    title: "CASH CAB: CARPARK EDITION",
    text: "\"hop in mate, answer this before the meter runs out and i'll hook u up:\"",
    isGameshow: true,
    isTrivia: true,
    choices: []
  },
  {
    id: "briefcase_deal",
    host: "💼 SUIT GUY",
    badge: "GAMESHOW",
    title: "DEAL OR NO DEAL (ALLEYWAY)",
    text: "\"Three briefcases on a milk crate. Pick a case — careful, one of them is a live ambush!!\"",
    isGameshow: true,
    choices: [
      { id: "case_0", label: "Open Briefcase #1", cost: 0 },
      { id: "case_1", label: "Open Briefcase #2", cost: 0 },
      { id: "case_2", label: "Open Briefcase #3", cost: 0 },
      { id: "banker", label: "Take the Banker's safe offer (+20 le coin)", cost: 0 }
    ]
  },
  {
    id: "price_is_wrong",
    host: "🏷️ BOB BARKER CLONE",
    badge: "GAMESHOW",
    title: "THE PRICE IS WRONG!",
    text: "\"COME ON DOWN!! Guess the real price of this genuine carpark treasure — guess terribly and face the studio bouncers!!\"",
    isGameshow: true,
    choices: []
  },
  {
    id: "three_doors",
    host: "🚪 SKETCHY HOST",
    badge: "GAMESHOW",
    title: "LET'S MAKE A BAD DEAL",
    text: "\"Pick one of three ominous doors behind Coles — riches or a surprise street fight!\"",
    isGameshow: true,
    choices: [
      { id: "door_0", label: "Open Door #1 (Painted Red)", cost: 0 },
      { id: "door_1", label: "Open Door #2 (Suspiciously Damp)", cost: 0 },
      { id: "door_2", label: "Open Door #3 (Made of Cardboard)", cost: 0 },
      { id: "walk", label: "Walk away safely (+7 hp)", cost: 0 }
    ]
  },
  {
    id: "family_brawl",
    host: "📺 STEVE HARVEY WIG",
    badge: "GAMESHOW",
    title: "CARPARK FEUD!",
    text: "\"TOP ANSWER ON THE BOARD WINS BIG!! Strike out and the audience jumps you!!\"",
    isGameshow: true,
    choices: []
  },
  {
    id: "wheel_of_chaos",
    host: "🎡 CARNIE",
    badge: "WHEEL",
    title: "WHEEL OF POOR DECISIONS",
    text: "\"step right up!! spin the rusty wheel for glory, guns, or a surprise ambush!!\"",
    isGameshow: true,
    choices: [
      { id: "spin_free", label: "Spin the Wheel (FREE - huge loot OR whammy battle!)", cost: 0 },
      { id: "spin_rigged", label: "Bribe Carnie for Lucky Spin (25 le coin - NO bad outcomes!)", cost: 25 },
      { id: "leave", label: "Walk away (+6 hp)", cost: 0 }
    ]
  },
  {
    id: "coles_checkout",
    host: "🛒 SELF-CHECKOUT",
    badge: "2AM COLES",
    title: "COLES SELF-CHECKOUT",
    text: "\"UNEXPECTED ITEM IN BAGGING AREA. PLEASE WAIT FOR ASSISTANCE.\"",
    choices: [
      { id: "honest", label: "Pay honestly (15 le coin -> +14 hp & remove a curse)", cost: 15 },
      { id: "onions", label: "Scan a Rare Card as 'Brown Onions' (60% steal / 40% MALL COP AMBUSH!)", cost: 0 },
      { id: "snag", label: "Grab a sneaky Bunnings Snag outside (+15 le coin & Bunnings Snag)", cost: 0 }
    ]
  },
  {
    id: "fight_club",
    host: "🥊 BOOKIE",
    badge: "FIGHT CLUB",
    title: "CARPARK UNDERGROUND RING",
    text: "Behind the dumpsters, a Goose and a Florida Man are squaring up in a chalk circle.",
    choices: [
      { id: "bet_goose", label: "Bet 20 le coin on THE GOOSE (55% win 55 le coin)", cost: 20 },
      { id: "jump_in", label: "Jump into the ring & FIGHT them (Elite Fight -> Relic + Loot!)", cost: 0 },
      { id: "watch", label: "Just watch & stretch (+7 hp)", cost: 0 }
    ]
  },
  {
    id: "arms_dealer",
    host: "🧥 SKETCHY GUY",
    badge: "BLACK MARKET",
    title: "sketchy trench coat guy",
    text: "\"psst... wanna upgrade that revolver? fell off a truck i swear.\"",
    choices: [
      { id: "buy_bullet", label: "buy 1 bullet (40 le coin)", cost: 40 },
      { id: "gamble_blue", label: "30% blue bullet / 70% take 9 dmg", cost: 0 },
      { id: "leave", label: "ignore him (+5 hp)", cost: 0 }
    ]
  },
  {
    id: "shady_doctor",
    host: "🩺 CHIROPRACTOR",
    badge: "BACK ALLEY",
    title: "back-alley chiropractor",
    text: "\"i have a folding table and zero medical license. hop on.\"",
    choices: [
      { id: "full_heal", label: "crack everything (heal to FULL hp for 30 le coin)", cost: 30 },
      { id: "relic_trade", label: "experimental surgery (-6 max hp, get random relic)", cost: 0 },
      { id: "leave", label: "sprint away (+4 hp)", cost: 0 }
    ]
  },
  {
    id: "cursed_altar",
    host: "☢️ MICROWAVE",
    badge: "CURSED",
    title: "glowing sidewalk microwave",
    text: "it hums ominously with a tiny green light inside. your deck is vibrating.",
    choices: [
      { id: "nuke", label: "microwave your deck (upgrade 2 random cards, take 6 dmg & gain hot potato)", cost: 0 },
      { id: "coins", label: "scrape loose change off top (+25 le coin)", cost: 0 },
      { id: "leave", label: "unplug it (+6 hp)", cost: 0 }
    ]
  }
];

const ENEMY_COMMON_LINES = {
  click: ["LMAO IT WAS EMPTY", "nice click idiot", "bro forgot to load it", "awkward..."],
  thrown: ["DID U JUST THROW A GUN AT ME", "ow?? why throw that", "free gun lol"]
};

function getCardDesc(cardObj, playerRef, isModal = true, html = false) {
  const def = CARD_LIBRARY[cardObj.id];
  const lvl = cardObj.level || 1;
  const target = isModal ? null : getTargetEnemy();
  return def.getDesc(lvl, playerRef, { target, isModal, html });
}

Object.assign(RELIC_LIBRARY, {
  instaloader: {
    id: "instaloader",
    name: "Instaloader",
    boss: false,
    devOnly: true,
    desc: "DEV RELIC: draw 1 free bullet (25% blue) every turn. the gun costs 0 nrg, never drains nrg & fires unlimited times/turn."
  },
  god_mode: {
    id: "god_mode",
    name: "Plot Armor",
    boss: false,
    devOnly: true,
    desc: "DEV RELIC: immune to ALL damage, stun, poison & embarrassment."
  },
  infinite_money: {
    id: "infinite_money",
    name: "Money Printer",
    boss: false,
    devOnly: true,
    desc: "DEV RELIC: gain +100 le coin every turn & everything at the merchant is FREE."
  },
  air_superiority: {
    id: "air_superiority",
    name: "Air Superiority",
    boss: false,
    devOnly: true,
    desc: "DEV RELIC: start every fight with a CFA-44 Fighter Jet in hand & +3 max nrg."
  },
  nuclear_dice: {
    id: "nuclear_dice",
    name: "Rigged Chamber",
    boss: false,
    devOnly: true,
    desc: "DEV RELIC: if the gun has ammo, it ALWAYS hits (prioritizing blue) & never consumes bullets."
  }
});

function getEnemyVariants(enemy) {
  if (!enemy) return [];
  if (Array.isArray(enemy.variants)) {
    return enemy.variants.filter((v) => v && v !== "normal" && ENEMY_VARIANTS[v]);
  }
  if (enemy.variantId && enemy.variantId !== "normal" && ENEMY_VARIANTS[enemy.variantId]) {
    return [enemy.variantId];
  }
  return [];
}

function getEffectiveCardCost(p, cardObj) {
  if (cardObj.id === "gun" && (hasRelic(p, "instaloader") || (hasRelic(p, "speedloader") && !p.usedSpeedloader))) {
    return 0;
  }
  return CARD_LIBRARY[cardObj.id].cost;
}