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
  if (!ignoreEmbarrassed && player.statuses && player.statuses.embarrassed > 0) {
    val -= 1;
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

const CLASS_LIBRARY = {
  goofball: {
    id: "goofball",
    name: "The Goofball",
    hp: 40,
    bux: 30,
    bullets: 1,
    desc: "balanced starter deck, 1 bullet loaded & 1 random relic.",
    debuff: "",
    deck: ["stick", "stick", "punch", "punch", "slap", "stone", "shield", "shield", "bandaids"],
    relic: null,
    randomRelic: true
  },
  gunslinger: {
    id: "gunslinger",
    name: "The Gunslinger",
    hp: 26,
    bux: 15,
    bullets: 2,
    desc: "2 bullets loaded & Speedloader relic.",
    debuff: "fragile: only 26 max HP & no starter heal.",
    deck: ["stick", "punch", "slap", "slap", "pocket_lint", "shield", "shield", "trash_lid"],
    relic: "speedloader",
    randomRelic: false
  },
  scammer: {
    id: "scammer",
    name: "The Scammer",
    hp: 32,
    bux: 55,
    bullets: 0,
    desc: "55 le coin, Coupon Book, fake ID, fake bill & tax evasion.",
    debuff: "wanted: 0 bullets, weak attacks & enemies start annoyed.",
    deck: ["slap", "slap", "fake_employee_id", "fake_bill", "wallet", "tax_evasion", "shield", "shield", "bandaids"],
    relic: "vip_card",
    randomRelic: false
  },
  gremlin: {
    id: "gremlin",
    name: "The Gremlin",
    hp: 32,
    bux: 20,
    bullets: 1,
    desc: "Leaky Battery, onions, poison, oilrina & matchstick.",
    debuff: "chaotic: 2x hot potato in deck & no starter heal.",
    deck: ["slap", "slap", "onion", "onion", "poison", "oilrina", "matchstick", "hot_potato", "hot_potato"],
    relic: "toxic_barrel",
    randomRelic: false
  },
  drunkard: {
    id: "drunkard",
    name: "The Drunkard",
    hp: 44,
    bux: 15,
    bullets: 0,
    desc: "44 max HP, Backup Grip, vodka, tea, energy drink & kebab.",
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
    getImage: (player) => {
      if (player.gunBluePos > 0 && player.gunBullets > 0) {
        return `images/gun_${player.gunBullets}b${player.gunBluePos}.png`;
      }
      return `images/gun_${player.gunBullets}.png`;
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
    image: "images/gun_ammo.png",
    getDesc: (lvl) => `RARE: loads +${lvl} bullet into the gun. consumed on use.`
  },

  gun_ammo_blue: {
    id: "gun_ammo_blue",
    name: "blue bullet",
    cost: 2,
    rarity: "rare",
    image: "images/gun_ammo_blue.png",
    getDesc: () => "ULTRA RARE: loads 1 blue bullet (max 1 in gun). if fired, one-shots ALL enemies!"
  },

  slap: {
    id: "slap",
    name: "slap",
    cost: 0,
    rarity: "common",
    image: "images/slap.png",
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
    image: "images/punch.png",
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
    image: "images/stick.png",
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
    image: "images/stone.png",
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
    image: "images/baton.png",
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
    image: "images/brick.png",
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
    image: "images/crowbar.png",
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
    image: "images/matchstick.png",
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
    image: "images/slipper.png",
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
    image: "images/pocket_lint.png",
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
    image: "images/adrenaline.png",
    getDesc: (lvl) => `gain +${lvl} nrg & draw ${1 + lvl} cards. vanishes for this fight.`
  },

  card_trick: {
    id: "card_trick",
    name: "card trick",
    cost: 1,
    rarity: "uncommon",
    image: "images/card_trick.png",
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
    image: "images/tax_evasion.png",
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
    image: "images/uno_reverse.png",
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
    image: "images/trash_lid.png",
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
    image: "images/flashbang.png",
    getDesc: (lvl) => `stun ALL enemies for ${lvl} turn, but become embarrassed for 1 turn. vanishes for this fight.`
  },

  biohazard: {
    id: "biohazard",
    name: "biohazard",
    cost: 2,
    rarity: "rare",
    image: "images/biohazard.png",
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
    image: "images/curse_of_ra.png",
    getDesc: (lvl) => `RARE: apply ${3 * lvl} oiled & ${3 * lvl} poison to target enemy.`
  },

  tap_water: {
    id: "tap_water",
    name: "tap water",
    cost: 1,
    rarity: "common",
    image: "images/tap_water.png",
    heal: 4,
    getDesc: (lvl) => `heal ${4 * lvl} hp & cure poison.`
  },

  ice_pack: {
    id: "ice_pack",
    name: "ice pack",
    cost: 1,
    rarity: "common",
    image: "images/ice_pack.png",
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
    image: "images/mystery_kebab.png",
    heal: 11,
    getDesc: (lvl) => `heal ${11 * lvl} hp, 25% chance to get poisoned for 2 turns.`
  },

  pizza_slice: {
    id: "pizza_slice",
    name: "pizza slice",
    cost: 1,
    rarity: "uncommon",
    image: "images/pizza_slice.png",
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
    image: "images/taser.png",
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
    image: "images/poison.png",
    getDesc: (lvl) => `apply ${3 * lvl} poison to enemy (deals 2 dmg per turn).`
  },

  smoke_grenade: {
    id: "smoke_grenade",
    name: "smoke grenade",
    cost: 1,
    rarity: "uncommon",
    image: "images/smoke_grenade.png",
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
    image: "images/rocket_launcher.png",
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
    image: "images/shield.png",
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
    image: "images/bandaid.png",
    heal: 5,
    getDesc: (lvl) => `heal ${5 * lvl} hp.`
  },

  toilet_paper: {
    id: "toilet_paper",
    name: "bulk toilet paper",
    cost: 1,
    rarity: "uncommon",
    image: "images/toilet_paper.png",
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
    image: "images/giveteam_toilet_paper_pack.png",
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
    image: "images/lunchbox.png",
    heal: 7,
    getDesc: (lvl) => `heal ${7 * lvl} hp. in multiplayer, 25% chance a teammate steals it and heals instead.`
  },

  giveteammate_heal_potion: {
    id: "giveteammate_heal_potion",
    name: "share heal potion",
    cost: 1,
    rarity: "uncommon",
    image: "images/giveteammate_heal_potion.png",
    heal: 9,
    getDesc: (lvl) => `heal a teammate for ${9 * lvl} hp (or yourself ${7 * lvl} hp in solo).`
  },

  ultra_comfy_bed: {
    id: "ultra_comfy_bed",
    name: "ultra comfy bed",
    cost: 2,
    rarity: "uncommon",
    image: "images/ultra_comfy_bed.png",
    heal: 12,
    getDesc: (lvl) => `heal ${12 * lvl} hp, but become stunned for 1 turn.`
  },

  british_tea: {
    id: "british_tea",
    name: "british tea",
    cost: 1,
    rarity: "uncommon",
    image: "images/british_tea.png",
    heal: 7,
    getDesc: (lvl) => `heal ${7 * lvl} hp & draw ${lvl} card, but become embarrassed for 1 turn.`
  },

  tape: {
    id: "tape",
    name: "duct tape",
    cost: 1,
    rarity: "uncommon",
    image: "images/tape.png",
    getDesc: (lvl) => `combine 2 of the same non-taped card in hand into 1 upgraded (+${lvl}) card in your draw deck.`
  },

  drink: {
    id: "drink",
    name: "expired energy drink",
    cost: 0,
    rarity: "uncommon",
    image: "images/energy_drink.png",
    getDesc: (lvl) => `gain ${1 + lvl} nrg now & +1 max nrg this fight. take 2 dmg, -3 nrg next turn, poisoned 1.`
  },

  giveteammate_energy_drink: {
    id: "giveteammate_energy_drink",
    name: "share energy drink",
    cost: 0,
    rarity: "uncommon",
    image: "images/giveteammate_energy_drink.png",
    getDesc: (lvl) => `give a teammate +${1 + lvl} nrg next turn & draw 1 (solo: +${1 + lvl} nrg now, -1 next).`
  },

  vodka: {
    id: "vodka",
    name: "cheap vodka",
    cost: 1,
    rarity: "uncommon",
    image: "images/vodka.png",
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
    image: "images/giveteam_6pack_vodka.png",
    block: 6,
    getDesc: (lvl) => `give ALL players +${5 * lvl} block & annoyed for ${2 * lvl} turns.`
  },

  fake_employee_id: {
    id: "fake_employee_id",
    name: "fake employee id",
    cost: 1,
    rarity: "uncommon",
    image: "images/fake_employee_id.png",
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
    image: "images/fake_bill.png",
    getDesc: (lvl) => `enemy skips ${lvl} turn (rare chance to leave). 3 turns later they get 2x next atk.`
  },

  wallet: {
    id: "wallet",
    name: "stolen wallet",
    cost: 1,
    rarity: "uncommon",
    image: "images/wallet.png",
    getDesc: (lvl) => `draw ${lvl} card. if common, gain annoyed for 2 turns (+1 atk each turn).`
  },

  hot_potato: {
    id: "hot_potato",
    name: "hot potato",
    cost: 1,
    rarity: "uncommon",
    retain: true,
    image: "images/hot_potato.png",
    getDesc: (lvl) => `stays in hand; take ${2 * lvl} dmg at turn end if held. play to pass it to enemy.`
  },

  snatch: {
    id: "snatch",
    name: "snatch",
    cost: 2,
    rarity: "rare",
    image: "images/snatch.png",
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
    image: "images/onion.png",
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
    image: "images/sunscreen.png",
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
    image: "images/oilrina.png",
    getDesc: (lvl) => `cover enemy in oil for ${2 * lvl} turns (+2 dmg taken per hit). draw 1 card.`
  },

  bald: {
    id: "bald",
    name: "very bald",
    cost: 1,
    rarity: "uncommon",
    image: "images/bald.png",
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
    image: "images/impersonate.png",
    getDesc: (lvl) => `copy ${lvl} random non-gun card in hand (or draw 1 if empty).`
  },

  owner_10s: {
    id: "owner_10s",
    name: "admin for 10 seconds",
    cost: 2,
    rarity: "rare",
    aoe: true,
    image: "images/owner_10s.png",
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
    image: "images/polycule.png",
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
    image: "images/vc_killer.png",
    getDesc: (lvl, p, ctx = {}) => {
      const dmg = previewAtk(p, 5 * lvl, getAoePreviewTarget(ctx), ctx.isModal);
      return `deal ${fmtStat(dmg, ctx.html)} dmg to ALL enemies. chance for enemies to instantly dip (higher if low hp).`;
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
    "brick",
    "crowbar",
    "pocket_lint",
    "trash_lid",
    "tap_water",
    "ice_pack",
    "shield",
    "bandaids",
    "onion"
  ],
  uncommon: [
    "taser",
    "poison",
    "smoke_grenade",
    "matchstick",
    "slipper",
    "adrenaline",
    "card_trick",
    "tax_evasion",
    "flashbang",
    "mystery_kebab",
    "pizza_slice",
    "toilet_paper",
    "giveteam_toilet_paper_pack",
    "lunchbox",
    "giveteammate_heal_potion",
    "ultra_comfy_bed",
    "british_tea",
    "tape",
    "drink",
    "giveteammate_energy_drink",
    "vodka",
    "fake_employee_id",
    "fake_bill",
    "wallet",
    "hot_potato",
    "sunscreen",
    "oilrina",
    "bald",
    "impersonate"
  ],
  rare: [
    "rocket_launcher",
    "giveteam_6pack_vodka",
    "snatch",
    "owner_10s",
    "polycule",
    "vc_killer",
    "uno_reverse",
    "biohazard",
    "curse_of_ra"
  ]
};

const ENEMY_TYPES = {
  burglar: {
    id: "burglar",
    tier: 1,
    maxHp: 12,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.10,
    trait: "burglar: pickpocket steals up to 5 le coin if unblocked.",
    image: "images/enemy_burglar.png",
    introLines: ["hand over le coin", "nice deck u got there", "onions", "empty your pockets"],
    hurtLines: ["ow wtf", "bro chill", "my loot sack!!"],
    moves: [
      { id: "sack", label: "loot sack", min: 4, max: 6, line: "smacked u with a loot sack" },
      { id: "yoink", label: "pickpocket (-5$)", min: 3, max: 4, stealBux: 5, line: "yoinked ur le coin!!" }
    ]
  },

  racoon: {
    id: "racoon",
    tier: 1,
    maxHp: 10,
    startBlock: 0,
    attacksPerPlayer: 2,
    leaveChance: 0.14,
    trait: "racoon: attacks twice per turn. 10% chance per hit to steal a card.",
    image: "images/enemy_racoon.png",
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
    trait: "drunk guy: 50% hit chance, 15% chance to trip (-3 hp).",
    image: "images/enemy_drunkguy.png",
    introLines: ["*hic* i love u guys", "u lookin at me bro??", "hold my beer"],
    hurtLines: ["woah hey *hic*", "i barely felt that", "ouch bro"],
    moves: [
      { id: "punch", label: "sloppy punch (50%)", min: 5, max: 6, line: "threw a wild punch" },
      { id: "bottle", label: "beer bottle (50%)", min: 6, max: 8, line: "smacked u with a bottle" }
    ]
  },

  goose: {
    id: "goose",
    tier: 1,
    maxHp: 13,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.15,
    trait: "goose: honks embarrass u & bread swipe can steal a card.",
    image: "images/enemy_goose.png",
    introLines: ["HONK", "*flaps aggressively*", "peace was never an option"],
    hurtLines: ["HISS", "*angry honking*", "HONK?!"],
    moves: [
      { id: "peck", label: "ankle peck", min: 4, max: 6, line: "pecked your shin" },
      { id: "honk", label: "menacing honk", min: 2, max: 4, embarrass: true, line: "HONKED loudly (embarrassed!)" },
      { id: "bread", label: "bread swipe", min: 3, max: 4, stealCardChance: 0.35, line: "charged for your cards!" }
    ]
  },

  pigeon: {
    id: "pigeon",
    tier: 1,
    maxHp: 11,
    startBlock: 0,
    attacksPerPlayer: 2,
    hitChance: 0.50,
    leaveChance: 0.16,
    trait: "pigeon: attacks twice per turn with 50% miss chance. poop bomb embarrasses u.",
    image: "images/enemy_pigeon.png",
    introLines: ["*coo*", "*stares blankly*", "got any crumbs?"],
    hurtLines: ["*frantic flapping*", "COO!", "*drops feather*"],
    moves: [
      { id: "flap", label: "wing flap (50%)", min: 2, max: 3, line: "flapped in your face" },
      { id: "poop", label: "poop bomb (50%)", min: 3, max: 4, embarrass: true, line: "bombed your shoulder (embarrassed!)" }
    ]
  },

  mallcop: {
    id: "mallcop",
    tier: 2,
    maxHp: 22,
    startBlock: 5,
    attacksPerPlayer: 1,
    leaveChance: 0.05,
    trait: "mall cop: starts with block. taser stuns u (2-turn cooldown).",
    image: "images/enemy_mallcop.png",
    introLines: ["no running in the food court", "show me some id", "segway engaged"],
    hurtLines: ["assaulting an officer!!", "backup!!", "ow my badge"],
    moves: [
      { id: "baton", label: "baton whack", min: 5, max: 7, line: "whacked u with a baton" },
      { id: "taser", label: "taser (stun!)", min: 3, max: 4, stun: 1, line: "tased u (stunned!)" }
    ]
  },

  karen: {
    id: "karen",
    tier: 2,
    maxHp: 21,
    startBlock: 3,
    attacksPerPlayer: 1,
    leaveChance: 0.03,
    trait: "karen: embarrasses u, gains annoyed atk & shields up.",
    image: "images/enemy_karen.png",
    introLines: ["WHERE IS THE MANAGER", "i know the owner!!", "this is illegal!!"],
    hurtLines: ["IM CALLING CORPORATE", "ASSAULT!!", "YOURE FIRED"],
    moves: [
      { id: "complaint", label: "loud complaint", min: 4, max: 6, embarrass: true, line: "screamed at u (embarrassed!)" },
      { id: "review", label: "1-star review", min: 3, max: 5, selfAnnoy: 2, line: "left a 1-star review (+annoyed)" },
      { id: "manager", label: "demand refund", min: 4, max: 5, selfBlock: 5, line: "demanded a refund (+5 blk)" }
    ]
  },

  floridaman: {
    id: "floridaman",
    tier: 3,
    maxHp: 30,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.05,
    trait: "florida man: heavy gator throws, poison copper wire & wild buffs.",
    image: "images/enemy_floridaman.png",
    introLines: ["hold my gator", "watch this bro", "i just drank pool water"],
    hurtLines: ["barely a scratch", "that all u got??", "my gator!!"],
    moves: [
      { id: "gator", label: "alligator toss", min: 7, max: 9, line: "threw an entire alligator" },
      { id: "wire", label: "spicy wire (psn)", min: 5, max: 6, poison: 1, line: "zapped u with rusty wire (+psn)" },
      { id: "chaos", label: "swamp rage", min: 4, max: 6, selfAnnoy: 2, selfBlock: 4, line: "powered up in the swamp" }
    ]
  },

  taxauditor: {
    id: "taxauditor",
    tier: 3,
    maxHp: 35,
    startBlock: 0,
    attacksPerPlayer: 1,
    leaveChance: 0.02,
    trait: "tax auditor: tax bill deals +1 dmg per 3 non-gun cards in your deck.",
    image: "images/enemy_taxauditor.png",
    introLines: ["did u claim those cards?", "your receipts please", "audit time"],
    hurtLines: ["thats a penalty fee", "noted in your file", "unprofessional"],
    moves: [
      { id: "clipboard", label: "clipboard smack", min: 5, max: 7, line: "smacked u with a clipboard" },
      { id: "papers", label: "binded papers", min: 6, max: 8, line: "threw binded paper at u" },
      { id: "taxbill", label: "tax bill (+1/3 cards)", base: 2, isTaxBill: true, line: "handed u a tax bill" }
    ]
  }
};

const MYSTERY_EVENTS = [
  {
    id: "vending",
    title: "abandoned vending machine",
    text: "a busted vending machine hums in the corner. the glass is cracked.",
    choices: [
      { id: "kick", label: "kick it (50% rare card / 50% take 5 dmg)", cost: 0 },
      { id: "pay", label: "insert 20 le coin (get uncommon card)", cost: 20 },
      { id: "leave", label: "walk away (+5 hp)", cost: 0 }
    ]
  },
  {
    id: "arms_dealer",
    title: "sketchy trench coat guy",
    text: "\"psst... wanna upgrade that revolver?\"",
    choices: [
      { id: "buy_bullet", label: "buy 1 bullet (45 le coin)", cost: 45 },
      { id: "gamble_blue", label: "25% blue bullet / 75% take 10 dmg", cost: 0 },
      { id: "leave", label: "ignore him (+4 hp)", cost: 0 }
    ]
  },
  {
    id: "pawn_shop",
    title: "24-hour pawn shop",
    text: "the clerk offers quick deals on your junk.",
    choices: [
      { id: "sell", label: "remove 1 random common (+30 le coin)", cost: 0 },
      { id: "tape", label: "upgrade 1 random card (30 le coin)", cost: 30 },
      { id: "leave", label: "browse & leave (+10 le coin)", cost: 0 }
    ]
  },
  {
    id: "sample_stand",
    title: "free sample stand",
    text: "suspiciously warm food samples sitting out under a heat lamp.",
    choices: [
      { id: "eat", label: "eat sample (+10 hp)", cost: 0 },
      { id: "rob", label: "steal the tip jar (+30 le coin, gain hot potato)", cost: 0 },
      { id: "leave", label: "pass (+3 hp)", cost: 0 }
    ]
  },
  {
    id: "treasure",
    title: "pile of loose change",
    text: "there's shiny stuff glinting inside a suspiciously dark drain.",
    choices: [
      { id: "grab", label: "grab easy coins (+25 le coin)", cost: 0 },
      { id: "deep", label: "reach deeper (55% random relic / 45% take 7 dmg)", cost: 0 },
      { id: "leave", label: "not worth it (+4 hp)", cost: 0 }
    ]
  },
  {
    id: "duplicator",
    title: "office photocopier",
    text: "a working photocopier sits unplugged on the sidewalk.",
    choices: [
      { id: "dupe", label: "copy 1 random card in your deck (25 le coin)", cost: 25 },
      { id: "heal", label: "take a breather behind it (+8 hp)", cost: 0 }
    ]
  },
  {
    id: "shady_doctor",
    title: "back-alley chiropractor",
    text: "\"i have a folding table and zero medical license. hop on.\"",
    choices: [
      { id: "full_heal", label: "crack everything (heal to FULL hp for 35 le coin)", cost: 35 },
      { id: "relic_trade", label: "experimental surgery (-6 max hp, get random relic)", cost: 0 },
      { id: "leave", label: "run away (+3 hp)", cost: 0 }
    ]
  },
  {
    id: "gambling_alley",
    title: "cardboard casino",
    text: "a guy on an upside-down milk crate shuffles three cups.",
    choices: [
      { id: "bet", label: "bet 25 le coin (50% win 65 le coin)", cost: 25 },
      { id: "roulette", label: "gamble ammo (50% +2 bullets / 50% take 8 dmg)", cost: 0 },
      { id: "leave", label: "keep your money (+10 le coin found on ground)", cost: 0 }
    ]
  },
  {
    id: "abandoned_gym",
    title: "2am basement gym",
    text: "rusty dumbbells and expired pre-workout tubs everywhere.",
    choices: [
      { id: "lift", label: "max out (+6 max hp, take 4 dmg)", cost: 0 },
      { id: "scoop", label: "dry-scoop powder (gain adrenaline shot card)", cost: 0 },
      { id: "leave", label: "stretch & leave (+4 hp)", cost: 0 }
    ]
  },
  {
    id: "cursed_altar",
    title: "glowing sidewalk microwave",
    text: "it hums ominously with a tiny green light inside.",
    choices: [
      { id: "nuke", label: "microwave your deck (upgrade 2 random cards, take 6 dmg & gain hot potato)", cost: 0 },
      { id: "coins", label: "scrape loose change off top (+25 le coin)", cost: 0 },
      { id: "leave", label: "unplug it (+5 hp)", cost: 0 }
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

function getEffectiveCardCost(p, cardObj) {
  if (cardObj.id === "gun" && hasRelic(p, "speedloader") && !p.usedSpeedloader) {
    return 0;
  }
  return CARD_LIBRARY[cardObj.id].cost;
}