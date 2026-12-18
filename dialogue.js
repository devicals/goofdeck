const D = (s) => String(s).split("|").filter(Boolean);

const CARD_IMPORTANCE = {
  fighter_jet: 10.6,
  gun_blue: 10.1,
  gun_full: 9.5,
  owner_10s: 9.2,
  rocket_launcher: 8.9,
  polycule: 8.3,
  gun_ammo_blue: 8.1,
  curse_of_ra: 7.8,
  shopping_cart: 7.5,
  gun_loaded: 7.2,
  giveteam_6pack_vodka: 6.8,
  biohazard: 6.6,
  vc_killer: 6.3,
  uno_reverse: 6.1,
  bunnings_snag: 5.9,
  pyramid_scheme: 5.8,
  tinfoil_hat: 5.5,
  snatch: 5.5,
  bribe: 5.4,
  clown_makeup: 5.4,
  tax_evasion: 5.4,
  gun_ammo: 5.2,
  flashbang: 5.1,
  hot_potato: 4.9,
  fake_bill: 4.9,
  ultra_comfy_bed: 4.7,
  taser: 4.6,
  oilrina: 4.5,
  matchstick: 4.5,
  bald: 4.4,
  smoke_grenade: 4.2,
  impersonate: 4.2,
  adrenaline: 4.2,
  card_trick: 4.1,
  fire_extinguisher: 4.0,
  brick: 4.0,
  slipper: 4.0,
  crowbar: 4.0,
  vodka: 4.0,
  poison: 4.0,
  drink: 3.8,
  mystery_kebab: 3.7,
  british_tea: 3.7,
  tape: 3.7,
  gun_one: 3.6,
  onion: 3.5,
  trash_lid: 3.4,
  fake_employee_id: 3.4,
  wallet: 3.4,
  sunscreen: 3.4,
  pizza_slice: 3.2,
  toilet_paper: 3.2,
  giveteam_toilet_paper_pack: 3.2,
  lunchbox: 3.2,
  giveteammate_heal_potion: 3.2,
  giveteammate_energy_drink: 3.2,
  gun_empty: 3.0,
  gun: 5.0,
  baton: 3.0,
  parking_ticket: 2.8,
  spam_call: 2.8,
  ice_pack: 2.6,
  tap_water: 2.4,
  pocket_lint: 2.4,
  punch: 2.2,
  slap: 2.2,
  shield: 2.0,
  bandaids: 2.0,
  stick: 1.8,
  stone: 1.8
};

const CARD_COMBO_REACTIONS = [
  {
    id: "combo_multi_jet",
    importance: 11.5,
    test: (p) => p.hand.filter((c) => c.id === "fighter_jet").length >= 2,
    lines: D("WHY DOES {player} HAVE MULTIPLE FIGHTER JETS?!|BRO BROUGHT A WHOLE AIR FORCE SQUADRON TO A CARPARK|HOW DO TWO CFA-44S EVEN FIT IN YOUR HAND?!|WE ARE GETTING CARPET BOMBED BEHIND COLES!!|STRIGON TEAM JUST PULLED UP IN {player}'S HAND!!")
  },
  {
    id: "combo_napoleon_jet",
    importance: 11.1,
    test: (p) => p.hand.some((c) => c.id === "owner_10s") && p.hand.some((c) => c.id === "fighter_jet"),
    lines: D("NAPOLEON WITH AIR SUPPORT?! HISTORY IS COOKED!!|{player} gave napoleon a stealth fighter jet|WATERLOO WOULD HAVE GONE WAY DIFFERENT WITH A CFA-44|EMPEROR OF FRANCE WITH ADMM MISSILES?! IM OUT!!")
  },
  {
    id: "combo_impersonate_jet",
    importance: 10.9,
    test: (p) => p.hand.some((c) => c.id === "impersonate") && p.hand.some((c) => c.id === "fighter_jet"),
    lines: D("DO NOT CLONE THE FIGHTER JET WITH THAT MASK!!|WAIT IS {player} ABOUT TO COPY A CFA-44?!|YOU CANT JUST PHOTOCOPY A 30-TON STEALTH JET {player}!!|IF THAT MASK CLONES THE JET IM UNINSTALLING MYSELF!!")
  },
  {
    id: "combo_warzone",
    importance: 10.7,
    test: (p) => p.hand.some((c) => c.id === "fighter_jet") && p.hand.some((c) => c.id === "rocket_launcher"),
    lines: D("A FIGHTER JET AND A BAZOOKA?!|{player} brought the entire military industrial complex|im just a guy in a carpark chill!!|WHO GAVE {player} A DEFENSE BUDGET?!")
  },
  {
    id: "combo_jet_blue",
    importance: 10.6,
    test: (p) => p.hand.some((c) => c.id === "fighter_jet") && p.hasGun && p.gunBluePos > 0 && p.gunBullets > 0,
    lines: D("A BLUE BULLET AND A FIGHTER JET?! PICK ONE WAY TO ERASE US!!|{player} is holding two different apocalypse buttons|MY HP BAR IS SHAKING RN")
  },
  {
    id: "combo_gun_loaded_jet",
    importance: 10.4,
    test: (p) => p.hand.some((c) => c.id === "fighter_jet") && p.hasGun && p.gunBullets >= 3,
    lines: D("{b} BULLETS AND A STEALTH FIGHTER?! OVERKILL MUCH {player}?!|bro brought a loaded revolver AND a CFA-44 to fight us")
  },
  {
    id: "combo_blue_ammo_impersonate",
    importance: 10.3,
    test: (p) => p.hand.some((c) => c.id === "impersonate") && p.hand.some((c) => c.id === "gun_ammo_blue"),
    lines: D("WAIT DO NOT CLONE THE BLUE BULLET WITH MIRROR MASK!!|STOP!! ONE BLUE BULLET IS ALREADY A WAR CRIME {player}!!")
  },
  {
    id: "combo_multi_nuke",
    importance: 10.2,
    test: (p) => p.hand.filter((c) => c.id === "rocket_launcher").length >= 2 || (p.hand.some((c) => c.id === "rocket_launcher") && p.hand.some((c) => c.id === "owner_10s")),
    lines: D("HOW MANY HIGH-EXPLOSIVES ARE IN YOUR POCKETS {player}?!|BRO IS DUAL-WIELDING WAR CRIMES!!|THE CARPARK PAVEMENT DOESNT STAND A CHANCE!!")
  },
  {
    id: "combo_adrenaline_nuke",
    importance: 10.0,
    test: (p) => p.hand.some((c) => c.id === "adrenaline") && (p.hand.some((c) => c.id === "fighter_jet") || p.hand.some((c) => c.id === "rocket_launcher")),
    lines: D("POPPING ADRENALINE TO PLAY A 3-COST NUKE?! CHEATING!!|uh oh {player} is about to juice up and blow up the carpark!!")
  },
  {
    id: "combo_napoleon_squad",
    importance: 9.9,
    test: (p) => p.hand.some((c) => c.id === "owner_10s") && p.hand.some((c) => c.id === "polycule"),
    lines: D("NAPOLEON, FREDDY FAZBEAR, LENIN AND THE BEATLES?!|what crossover episode is this?!|{player} assembled the weirdest avengers team ever|GETTING JUMPED BY ALL OF HISTORY AND 2014 YOUTUBE!!")
  },
  {
    id: "combo_gun_loaded_rocket",
    importance: 9.7,
    test: (p) => p.hand.some((c) => c.id === "rocket_launcher") && p.hasGun && p.gunBullets >= 3,
    lines: D("packed revolver AND a rocket launcher?! what kind of carpark is this?!|{player} is armed like an action movie villain")
  },
  {
    id: "combo_ammo_depot",
    importance: 9.6,
    test: (p) => p.hand.some((c) => c.id === "gun_ammo") && p.hand.some((c) => c.id === "gun_ammo_blue"),
    lines: D("{player} is carrying a whole ammo depot|normal AND blue bullets?! calm down!!|please do not load both of those...|SIR THIS IS A CARPARK NOT A GUN RANGE!!")
  },
  {
    id: "combo_double_ammo",
    importance: 9.3,
    test: (p) => p.hand.filter((c) => c.id === "gun_ammo" || c.id === "gun_ammo_blue").length >= 2,
    lines: D("STOP HOARDING BULLETS IN YOUR HAND {player}!!|MULTIPLE AMMO CARDS?! THAT CYLINDER IS ABOUT TO BE FULL!!")
  },
  {
    id: "combo_ra_ignite",
    importance: 9.5,
    test: (p) => p.hand.some((c) => c.id === "curse_of_ra") && p.hand.some((c) => c.id === "matchstick"),
    lines: D("PHARAOH OIL + MATCHSTICK?! OH NO!!|{player} is about to ignite the curse of ra on me|ANCIENT EGYPTIAN ARSON?! NOT IN MY CARPARK!!|SAND, POISON, OIL, AND FIRE?! PICK A STRUGGLE {player}!!")
  },
  {
    id: "combo_ra_bio",
    importance: 9.4,
    test: (p) => p.hand.some((c) => c.id === "curse_of_ra") && p.hand.some((c) => c.id === "biohazard"),
    lines: D("CURSE OF RA + BIOHAZARD?! MY ORGANS!!|mixing ancient egyptian curses with bio-weapons is wild|6 STACKS OF PHARAOH POISON?! IM MELTING ALREADY!!")
  },
  {
    id: "combo_ignite",
    importance: 9.2,
    test: (p) => p.hand.some((c) => c.id === "oilrina") && p.hand.some((c) => c.id === "matchstick"),
    lines: D("WAIT DO NOT OIL AND LIGHT ME ON FIRE|{player} is holding oil AND a matchstick??|thats literal arson bro stop|I AM NOT TRYING TO GET DEEP FRIED BEHIND COLES {player}!!")
  },
  {
    id: "combo_bio",
    importance: 8.9,
    test: (p) => p.hand.some((c) => c.id === "poison") && p.hand.some((c) => c.id === "biohazard"),
    lines: D("oh god {player} is about to double my poison|poison + biohazard is a war crime|put the suspicious chemicals down bro|CALL HAZMAT {player} IS COOKING GREEN SLUDGE!!")
  },
  {
    id: "combo_gun_empty_ammo",
    importance: 8.7,
    test: (p) => p.hasGun && p.gunBullets === 0 && p.hand.some((c) => c.id === "gun_ammo" || c.id === "gun_ammo_blue"),
    lines: D("oh laugh at the empty gun they said... HE HAS AMMO IN HAND!!|wait stop dont reload that 0/6 revolver {player}!!")
  },
  {
    id: "combo_aussie",
    importance: 8.6,
    test: (p) => p.hand.some((c) => c.id === "shopping_cart") && p.hand.some((c) => c.id === "bunnings_snag"),
    lines: D("coles trolley AND a bunnings snag?! peak australia|{player} brought the ultimate aussie saturday loadout|ONIONS ON BOTTOM OR TOP BEFORE U RAM ME WITH THAT TROLLEY?!")
  },
  {
    id: "combo_pyramid_multi",
    importance: 8.5,
    test: (p) => p.hand.some((c) => c.id === "pyramid_scheme") && (p.hand.some((c) => c.id === "polycule") || p.hand.some((c) => c.id === "card_trick")),
    lines: D("PYRAMID SCHEME + MULTI-HIT?! STOP PRINTING LE COIN OFF MY FACE!!|bro is about to turn a 5-person jumping into a business venture")
  },
  {
    id: "combo_snag_heal_loop",
    importance: 8.4,
    test: (p) => p.hand.some((c) => c.id === "bunnings_snag") && p.hand.filter((c) => CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].heal && c.id !== "bunnings_snag").length >= 2,
    lines: D("BUNNINGS SNAG PLUS A WHOLE PHARMACY OF HEALS?!|every time {player} snacks we're gonna get zapped by sausage lightning!!")
  },
  {
    id: "combo_booze",
    importance: 8.3,
    test: (p) => p.hand.some((c) => c.id === "vodka") && p.hand.some((c) => c.id === "giveteam_6pack_vodka"),
    lines: D("how much vodka does {player} actually need?!|bro is speedrunning liver failure mid-fight|save a bottle for me at least|SEVEN BOTTLES OF CHEAP VODKA IN ONE HAND IS CRAZY")
  },
  {
    id: "combo_tinfoil_selfdebuff",
    importance: 8.2,
    test: (p) => p.hand.some((c) => c.id === "tinfoil_hat") && p.hand.some((c) => ["ultra_comfy_bed", "flashbang", "trash_lid", "british_tea"].includes(c.id)),
    lines: D("PUTTING ON A TINFOIL HAT TO DODGE YOUR OWN STUN/CRINGE?!|that's big-brain conspiracy strats ngl {player}")
  },
  {
    id: "combo_drunk_selfdebuff",
    importance: 8.2,
    test: (p) => p.classId === "drunkard" && p.hand.some((c) => ["clown_makeup", "trash_lid", "british_tea", "flashbang"].includes(c.id)),
    lines: D("OH NO THE DRUNKARD IS ABOUT TO EMBARRASS HIMSELF FOR +3 ATK!!|dont let {player} get cringe-buffed!!")
  },
  {
    id: "combo_stimulants",
    importance: 8.1,
    test: (p) => p.hand.some((c) => c.id === "adrenaline") && p.hand.some((c) => c.id === "drink"),
    lines: D("adrenaline AND expired energy drink?! your heart is gonna explode|{player}'s BPM is hitting 300 right now|bro can literally hear colors with that combo")
  },
  {
    id: "combo_crime",
    importance: 8.1,
    test: (p) => p.hand.some((c) => c.id === "tax_evasion") && p.hand.some((c) => c.id === "fake_bill"),
    lines: D("counterfeit cash AND tax evasion? calling the feds|{player} is committing every white-collar felony at once|the ATO is triangulating your exact coordinates rn")
  },
  {
    id: "combo_all_power_hand",
    importance: 8.0,
    test: (p) => p.hand.filter((c) => CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].power).length >= 2,
    lines: D("MULTIPLE POWER CARDS IN ONE HAND?! STOP SCALING {player}!!|bro is building a whole RPG skill tree mid-fight!!")
  },
  {
    id: "combo_fraud",
    importance: 7.9,
    test: (p) => p.hand.some((c) => c.id === "fake_employee_id") && p.hand.some((c) => c.id === "tax_evasion"),
    lines: D("fake ID AND tax evasion?! straight to jail {player}|who even are u, John Smithon?!|corporate fraud speedrun any% in {player}'s hand")
  },
  {
    id: "combo_mlm_fraud",
    importance: 7.9,
    test: (p) => p.hand.some((c) => c.id === "pyramid_scheme") && (p.hand.some((c) => c.id === "tax_evasion") || p.hand.some((c) => c.id === "fake_employee_id")),
    lines: D("pyramid scheme AND tax fraud?! bro is a whole LinkedIn scammer|ACCC is gonna kick down the carpark gate any second {player}")
  },
  {
    id: "combo_bribe_fake",
    importance: 7.9,
    test: (p) => p.hand.some((c) => c.id === "bribe") && p.hand.some((c) => c.id === "fake_bill"),
    lines: D("wait are u trying to bribe me with counterfeit $100s?!|let me inspect those bills first {player}|bro printed monopoly money and called it a bribe")
  },
  {
    id: "combo_wallet_bribe",
    importance: 7.8,
    test: (p) => p.hand.some((c) => c.id === "wallet") && p.hand.some((c) => c.id === "bribe"),
    lines: D("WAIT ARE U TRYING TO BRIBE ME WITH MY OWN STOLEN WALLET?!|the sheer audacity of {player}!!")
  },
  {
    id: "combo_stun_baton",
    importance: 7.9,
    test: (p) => p.hand.some((c) => c.id === "baton") && p.hand.some((c) => c.id === "taser" || c.id === "flashbang" || c.id === "bald"),
    lines: D("oh great {player} is gonna stun me AND whack me with the baton|stop setting up the stun + baton combo!!|THAT IS EXCESSIVE FORCE {player}!!")
  },
  {
    id: "combo_taser_police",
    importance: 7.8,
    test: (p) => p.hand.some((c) => c.id === "taser") && p.hand.some((c) => c.id === "baton") && p.hand.some((c) => c.id === "fake_employee_id"),
    lines: D("taser, baton, AND fake ID?! {player} is cosplaying as a whole mall cop!!|stop impersonating Westfield security!!")
  },
  {
    id: "combo_crowbar_trolley",
    importance: 7.8,
    test: (p) => p.hand.some((c) => c.id === "crowbar") && p.hand.some((c) => c.id === "shopping_cart"),
    lines: D("crowbar AND runaway trolley?! RIP our block bars|bro hates enemy shields with a passion")
  },
  {
    id: "combo_snatch_impersonate",
    importance: 7.7,
    test: (p) => p.hand.some((c) => c.id === "snatch") && p.hand.some((c) => c.id === "impersonate"),
    lines: D("stealing our cards AND cloning them with mirror mask?!|intellectual property theft {player}!!")
  },
  {
    id: "combo_thief",
    importance: 7.7,
    test: (p) => p.hand.some((c) => c.id === "snatch") && p.hand.some((c) => c.id === "wallet"),
    lines: D("stolen wallet AND snatch?! professional pickpocket|im holding onto my pockets with both hands|hide your cards, {player} has sticky fingers")
  },
  {
    id: "combo_oil_extinguish",
    importance: 7.6,
    test: (p) => p.hand.some((c) => c.id === "oilrina") && p.hand.some((c) => c.id === "fire_extinguisher"),
    lines: D("wait are u gonna oil me AND fire-extinguish me?!|oil + foam stun combo is diabolical|slippery AND concussed?! rude {player}")
  },
  {
    id: "combo_blind_duo",
    importance: 7.6,
    test: (p) => p.hand.some((c) => c.id === "flashbang") && p.hand.some((c) => c.id === "bald"),
    lines: D("flashbang AND very bald?! my corneas dont stand a chance|DOUBLE RETINA DESTRUCTION IN {player}'S HAND|SOMEONE HAND ME WELDING GOGGLES!!")
  },
  {
    id: "combo_smoke_flash",
    importance: 7.5,
    test: (p) => p.hand.some((c) => c.id === "smoke_grenade") && p.hand.some((c) => c.id === "flashbang"),
    lines: D("smoke AND flashbang?! {player} thinks we're rushing B in Counter-Strike|tactical utility in a Coles carpark is crazy")
  },
  {
    id: "combo_oil_multi",
    importance: 7.6,
    test: (p) => p.hand.some((c) => c.id === "oilrina") && p.hand.some((c) => c.id === "polycule"),
    lines: D("OIL ME UP THEN JUMP ME 5 TIMES?!|5x OIL BONUS DMG?! OH HELL NAH {player}!!|thats mathematically unfair stop!!")
  },
  {
    id: "combo_vibe_fakebill",
    importance: 7.5,
    test: (p) => p.hand.some((c) => c.id === "vc_killer") && p.hand.some((c) => c.id === "fake_bill"),
    lines: D("vibe killer AND fake $100?! bro is trying to make us leave without fighting!!|pacifist scammer build detected")
  },
  {
    id: "combo_buffet",
    importance: 7.5,
    test: (p) => p.hand.some((c) => c.id === "bunnings_snag") && p.hand.some((c) => c.id === "pizza_slice" || c.id === "mystery_kebab"),
    lines: D("why did {player} bring a whole buffet to a fight|snag AND takeaway? share some bro|bro is having a 2am mukbang mid-brawl")
  },
  {
    id: "combo_kebab_tp",
    importance: 7.5,
    test: (p) => p.hand.some((c) => c.id === "mystery_kebab") && (p.hand.some((c) => c.id === "toilet_paper") || p.hand.some((c) => c.id === "giveteam_toilet_paper_pack")),
    lines: D("smart move bringing bulk toilet paper alongside a 2am mystery kebab {player}|bro planned ahead for the aftermath of that kebab")
  },
  {
    id: "combo_pizza_vodka",
    importance: 7.4,
    test: (p) => p.hand.some((c) => c.id === "pizza_slice") && (p.hand.some((c) => c.id === "vodka") || p.hand.some((c) => c.id === "giveteam_6pack_vodka")),
    lines: D("pizza and cheap vodka? Friday night in the Coles carpark huh {player}|save me a slice and a shot bro")
  },
  {
    id: "combo_tea_kebab",
    importance: 7.3,
    test: (p) => p.hand.some((c) => c.id === "british_tea") && p.hand.some((c) => c.id === "mystery_kebab"),
    lines: D("british tea AND a 2am mystery kebab?! proper innit {player}|peak UK high street at 3am energy")
  },
  {
    id: "combo_poison_kebab",
    importance: 7.4,
    test: (p) => p.hand.some((c) => c.id === "poison") && p.hand.some((c) => c.id === "mystery_kebab"),
    lines: D("suspicious vial AND mystery kebab? honestly which one is more toxic?!|dont mix those two up {player}!!")
  },
  {
    id: "combo_clown_drunk",
    importance: 7.5,
    test: (p) => p.hand.some((c) => c.id === "clown_makeup") && p.hand.some((c) => c.id === "vodka" || c.id === "british_tea"),
    lines: D("drunk clown build is actually insane|{player} is stacking embarrassment on purpose?!|honk honk + booze = pure carpark menace")
  },
  {
    id: "combo_clown_vibe",
    importance: 7.4,
    test: (p) => p.hand.some((c) => c.id === "clown_makeup") && p.hand.some((c) => c.id === "vc_killer"),
    lines: D("clown makeup + vibe killer? certified menace|going for maximum awkwardness huh {player}|bro is weaponizing second-hand embarrassment")
  },
  {
    id: "combo_cringe_shield",
    importance: 7.3,
    test: (p) => p.hand.some((c) => c.id === "clown_makeup") && p.hand.some((c) => c.id === "trash_lid"),
    lines: D("clown makeup AND a trash lid?! peak hobo knight|Sir Honks-a-Lot reporting for carpark duty")
  },
  {
    id: "combo_tea_sunscreen",
    importance: 7.3,
    test: (p) => p.hand.some((c) => c.id === "british_tea") && p.hand.some((c) => c.id === "sunscreen"),
    lines: D("drinking british tea then curing the cringe with sunscreen is smart ngl|SPF 50 straight over a cuppa? diabolical")
  },
  {
    id: "combo_bald_sunscreen",
    importance: 7.3,
    test: (p) => p.hand.some((c) => c.id === "bald") && p.hand.some((c) => c.id === "sunscreen"),
    lines: D("good call putting sunscreen on that bald head, UV index is crazy today|greasing up the dome for extra glare huh {player}")
  },
  {
    id: "combo_fire_and_ice",
    importance: 7.2,
    test: (p) => p.hand.some((c) => c.id === "matchstick") && p.hand.some((c) => c.id === "ice_pack"),
    lines: D("matchstick AND an ice pack? gonna burn me then treat my blisters?!|A Song of Ice and Carpark Arson")
  },
  {
    id: "combo_fire_and_water",
    importance: 7.2,
    test: (p) => p.hand.some((c) => c.id === "matchstick") && (p.hand.some((c) => c.id === "fire_extinguisher") || p.hand.some((c) => c.id === "tap_water")),
    lines: D("arsonist AND firefighter in the same hand? pick a side {player}|starting fires just to put them out huh")
  },
  {
    id: "combo_zero_spam",
    importance: 7.3,
    test: (p) => p.hand.some((c) => c.id === "card_trick") && p.hand.filter((c) => getEffectiveCardCost(p, c) === 0).length >= 2,
    lines: D("0-cost card trick spammer detected|stop hoarding 0-cost cards for card trick {player}!!|street magic shouldnt deal that much damage!!")
  },
  {
    id: "combo_all_zero_hand",
    importance: 7.1,
    test: (p) => p.hand.filter((c) => c.id !== "gun" && getEffectiveCardCost(p, c) === 0).length >= 3,
    lines: D("WHY ARE ALL YOUR CARDS FREE?!|0-cost deck spammer!! play a real energy card {player}!!")
  },
  {
    id: "combo_demolition",
    importance: 7.2,
    test: (p) => p.hand.some((c) => c.id === "brick") && p.hand.some((c) => c.id === "crowbar"),
    lines: D("brick AND crowbar? {player} is a whole demolition crew|my block and my skull are both in danger rn")
  },
  {
    id: "combo_double_brick",
    importance: 7.2,
    test: (p) => p.hand.filter((c) => c.id === "brick").length >= 2,
    lines: D("DUAL-WIELDING HOUSE BRICKS?!|who carries multiple red bricks in their pockets {player}?!|are u building a patio on my forehead?!")
  },
  {
    id: "combo_conspiracy",
    importance: 7.2,
    test: (p) => p.hand.some((c) => c.id === "tinfoil_hat") && p.hand.some((c) => c.id === "curse_of_ra"),
    lines: D("tinfoil hat AND ancient pharaoh curses? pick a lane|{player} is deep in the conspiracy lore|bro thinks the pyramids were 5G towers")
  },
  {
    id: "combo_curses",
    importance: 7.2,
    test: (p) => p.hand.some((c) => c.id === "parking_ticket") && p.hand.some((c) => c.id === "spam_call"),
    lines: D("parking ticket AND spam call in hand? rough day {player}|lmaooo your hand is pure adult stress|average Tuesday afternoon in {player}'s hand")
  },
  {
    id: "combo_potato_farm",
    importance: 7.2,
    test: (p) => p.hand.filter((c) => c.id === "hot_potato").length >= 2,
    lines: D("JUGGLING MULTIPLE HOT POTATOES?! LMAO RIP YOUR HANDS {player}|bro's fingers are crispy right now!!")
  },
  {
    id: "combo_tape_ready",
    importance: 7.1,
    test: (p) => p.hand.some((c) => c.id === "tape") && p.hand.some((c) => c.id !== "gun" && c.id !== "tape" && (c.level || 1) === 1 && p.hand.filter((x) => x.id === c.id && (x.level || 1) === 1).length >= 2),
    lines: D("WAIT {player} HAS DUCT TAPE AND A MATCHING PAIR!!|STOP CRAFTING SUPER CARDS MID-FIGHT!!|put the duct tape down before u fuse those two!!")
  },
  {
    id: "combo_sticks_stones",
    importance: 7.0,
    test: (p) => p.hand.some((c) => c.id === "stick") && p.hand.some((c) => c.id === "stone"),
    lines: D("sticks and stones may break my bones...|{player} really pulled up with stick AND stone|ooga booga caveman deck over here")
  },
  {
    id: "combo_onions",
    importance: 7.0,
    test: (p) => p.hand.filter((c) => c.id === "onion").length >= 2,
    lines: D("why is your entire hand just onions?!|{player} smells like a whole onion farm|stop hoarding onions!!|MY EYES ARE ALREADY BURNING FROM OVER HERE")
  },
  {
    id: "combo_slipper_onion",
    importance: 6.9,
    test: (p) => p.hand.some((c) => c.id === "slipper") && p.hand.some((c) => c.id === "onion"),
    lines: D("a slipper AND raw onions? angry mom cooking dinner energy|please dont hit me with the kitchen combo {player}")
  },
  {
    id: "combo_nap_potato",
    importance: 7.0,
    test: (p) => p.hand.some((c) => c.id === "ultra_comfy_bed") && p.hand.some((c) => c.id === "hot_potato"),
    lines: D("taking a nap while holding a hot potato is bold|dont fall asleep with that potato {player}|bro is gonna set his own mattress on fire")
  },
  {
    id: "combo_bed_tea",
    importance: 6.9,
    test: (p) => p.hand.some((c) => c.id === "ultra_comfy_bed") && p.hand.some((c) => c.id === "british_tea"),
    lines: D("tea AND a comfy bed? are we fighting or having a sleepover {player}?!|bedtime routine mid-brawl is wild")
  },
  {
    id: "combo_tp_hoarder",
    importance: 6.9,
    test: (p) => p.hand.some((c) => c.id === "toilet_paper") && p.hand.some((c) => c.id === "giveteam_toilet_paper_pack"),
    lines: D("2020 called, they want their toilet paper hoard back|WHY DO U HAVE SO MUCH TOILET PAPER {player}?!|bro cleared out the whole coles aisle")
  },
  {
    id: "combo_lint_trick",
    importance: 6.8,
    test: (p) => p.hand.some((c) => c.id === "pocket_lint") && p.hand.some((c) => c.id === "card_trick"),
    lines: D("using pocket lint to boost card trick is diabolical|weaponized bellybutton fluff + street magic")
  },
  {
    id: "combo_lint_hoard",
    importance: 6.7,
    test: (p) => p.hand.filter((c) => c.id === "pocket_lint").length >= 2,
    lines: D("multiple balls of pocket lint?! clean out your jeans {player}|how dusty are your pockets bro?!")
  },
  {
    id: "combo_toxic_diet",
    importance: 6.8,
    test: (p) => p.hand.some((c) => c.id === "mystery_kebab") && p.hand.some((c) => c.id === "drink"),
    lines: D("2am mystery kebab AND expired energy drink?!|your stomach lining is made of titanium {player}|bro is actively trying to get food poisoning")
  },
  {
    id: "combo_school_nurse",
    importance: 6.6,
    test: (p) => p.hand.some((c) => c.id === "ice_pack") && p.hand.some((c) => c.id === "bandaids") && p.hand.some((c) => c.id === "tap_water"),
    lines: D("ice pack, expired band-aids, and tap water? literal school nurse loadout|{player} brought the entire primary school sick bay")
  },
  {
    id: "combo_team_party",
    importance: 6.8,
    test: (p) => p.hand.some((c) => c.id === "giveteam_6pack_vodka") && (p.hand.some((c) => c.id === "giveteammate_heal_potion") || p.hand.some((c) => c.id === "giveteammate_energy_drink") || p.hand.some((c) => c.id === "pizza_slice")),
    lines: D("vodka, pizza, and potions? are u fighting us or throwing a house party?!|hey invite me to the party {player}!!")
  },
  {
    id: "combo_slippery_brick",
    importance: 7.1,
    test: (p) => p.hand.some((c) => c.id === "oilrina") && (p.hand.some((c) => c.id === "brick") || p.hand.some((c) => c.id === "slipper")),
    lines: D("greasing me up before chucking a brick is evil|oiled AND concussed? not cool {player}")
  },
  {
    id: "combo_troll_sleep",
    importance: 7.0,
    test: (p) => p.hand.some((c) => c.id === "ultra_comfy_bed") && p.hand.some((c) => c.id === "taser" || c.id === "flashbang"),
    lines: D("bed AND taser?! bro wants me unconscious one way or another|let me take a turn please {player}!!")
  },
  {
    id: "combo_reverse_clown",
    importance: 7.0,
    test: (p) => p.hand.some((c) => c.id === "uno_reverse") && p.hand.some((c) => c.id === "clown_makeup"),
    lines: D("UNO reverse AND clown makeup? pure internet troll deck|bro thinks this is a Discord argument")
  },
  {
    id: "combo_uno_wall",
    importance: 6.8,
    test: (p) => p.hand.some((c) => c.id === "uno_reverse") && (p.hand.some((c) => c.id === "shield") || p.hand.some((c) => c.id === "smoke_grenade") || p.hand.some((c) => c.id === "trash_lid")),
    lines: D("UNO reverse AND shields?! guess my attack is doing 0 damage this turn|fortress builder {player} over here")
  },
  {
    id: "combo_slap_punch",
    importance: 6.2,
    test: (p) => p.hand.some((c) => c.id === "slap") && p.hand.some((c) => c.id === "punch"),
    lines: D("the classic slap-into-punch pub combo|old-fashioned carpark fisticuffs huh {player}")
  },
  {
    id: "combo_all_attack_hand",
    importance: 6.7,
    test: (p) => {
      const nonGun = p.hand.filter((c) => c.id !== "gun");
      return nonGun.length >= 4 && nonGun.every((c) => CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].damage);
    },
    lines: D("ALL ATTACKS AND ZERO BLOCK?! {player} woke up and chose violence!!|no defense, just pure aggression huh {player}")
  },
  {
    id: "combo_all_defense_hand",
    importance: 6.6,
    test: (p) => {
      const nonGun = p.hand.filter((c) => c.id !== "gun");
      return nonGun.length >= 3 && nonGun.every((c) => CARD_LIBRARY[c.id] && (CARD_LIBRARY[c.id].block || CARD_LIBRARY[c.id].heal) && !CARD_LIBRARY[c.id].damage);
    },
    lines: D("brick hand of pure heals and shields lmao|no attacks in hand {player}?! turtle mode engaged!!")
  },
  {
    id: "combo_curse_flood",
    importance: 7.4,
    test: (p) => p.hand.filter((c) => c.id === "parking_ticket" || c.id === "spam_call" || c.id === "hot_potato").length >= 3,
    lines: D("LMAOOO YOUR WHOLE HAND IS CURSES AND HOT POTATOES!!|bricked by bureaucracy and burnt fingers {player}!!")
  }
];

const ENEMY_CARD_BIAS = {
  drunkguy: ["vodka", "giveteam_6pack_vodka", "drink", "mystery_kebab", "pizza_slice", "british_tea", "clown_makeup", "combo_booze", "combo_clown_drunk", "combo_stimulants", "combo_toxic_diet", "combo_pizza_vodka"],
  taxauditor: ["tax_evasion", "fake_bill", "bribe", "pyramid_scheme", "fake_employee_id", "parking_ticket", "wallet", "combo_crime", "combo_fraud", "combo_mlm_fraud", "combo_curses", "combo_pyramid_multi"],
  boss_irs: ["tax_evasion", "fake_bill", "bribe", "pyramid_scheme", "parking_ticket", "spam_call", "fighter_jet", "combo_crime", "combo_fraud", "combo_mlm_fraud", "combo_curses"],
  karen: ["fake_employee_id", "shopping_cart", "owner_10s", "clown_makeup", "vc_killer", "british_tea", "bribe", "spam_call", "combo_aussie", "combo_fraud", "combo_taser_police"],
  boss_manager: ["fake_employee_id", "shopping_cart", "owner_10s", "bribe", "tax_evasion", "taser", "baton", "combo_zero_spam", "combo_fraud", "combo_aussie", "combo_all_zero_hand"],
  goose: ["bunnings_snag", "pizza_slice", "lunchbox", "onion", "hot_potato", "mystery_kebab", "slipper", "combo_buffet", "combo_aussie", "combo_onions", "combo_snag_heal_loop"],
  boss_megagoose: ["bunnings_snag", "fighter_jet", "owner_10s", "pizza_slice", "gun_blue", "rocket_launcher", "lunchbox", "combo_napoleon_jet", "combo_multi_jet", "combo_buffet", "combo_jet_blue"],
  binchicken: ["bunnings_snag", "pizza_slice", "lunchbox", "mystery_kebab", "trash_lid", "onion", "pocket_lint", "combo_buffet", "combo_aussie", "combo_toxic_diet", "combo_kebab_tp"],
  mallcop: ["taser", "baton", "flashbang", "shopping_cart", "gun_loaded", "gun_full", "fake_employee_id", "brick", "combo_stun_baton", "combo_demolition", "combo_taser_police", "combo_smoke_flash"],
  burglar: ["wallet", "snatch", "bribe", "fake_bill", "crowbar", "pocket_lint", "tax_evasion", "gun_ammo", "combo_thief", "combo_bribe_fake", "combo_wallet_bribe", "combo_snatch_impersonate"],
  racoon: ["trash_lid", "pocket_lint", "lunchbox", "pizza_slice", "mystery_kebab", "toilet_paper", "snatch", "wallet", "combo_cringe_shield", "combo_buffet", "combo_lint_hoard"],
  cryptobro: ["pyramid_scheme", "tax_evasion", "bribe", "fake_bill", "owner_10s", "spam_call", "adrenaline", "combo_crime", "combo_bribe_fake", "combo_mlm_fraud", "combo_pyramid_multi"],
  landlord: ["tax_evasion", "bribe", "fake_bill", "ultra_comfy_bed", "pyramid_scheme", "parking_ticket", "wallet", "combo_curses", "combo_bribe_fake", "combo_bed_tea"],
  floridaman: ["fighter_jet", "rocket_launcher", "matchstick", "oilrina", "vodka", "brick", "taser", "hot_potato", "combo_ignite", "combo_warzone", "combo_ra_ignite", "combo_double_brick"],
  emu: ["fighter_jet", "rocket_launcher", "gun_loaded", "gun_full", "gun_blue", "gun_ammo", "gun_ammo_blue", "bunnings_snag", "combo_warzone", "combo_multi_jet", "combo_jet_blue", "combo_gun_loaded_jet"],
  pigeon: ["bunnings_snag", "pizza_slice", "lunchbox", "onion", "bald", "sunscreen", "flashbang", "combo_blind_duo", "combo_buffet", "combo_bald_sunscreen"]
};

const ENEMY_BEEF = [
  {
    a: "karen",
    b: "mallcop",
    linesA: D("OFFICER ARREST {player} RIGHT NOW!!|WHY ARE YOU JUST STANDING THERE ON YOUR SEGWAY?!|MY TAX DOLLARS PAY YOUR FOOD COURT SALARY!!"),
    linesB: D("ma'am please lower your voice in the food court|i dont get paid enough for this...|ma'am stop poking my badge we're on the same team")
  },
  {
    a: "karen",
    b: "boss_manager",
    linesA: D("FINALLY!! THE MANAGER!! FIRE {player} IMMEDIATELY!!|I HAVE BEEN WAITING 45 MINUTES TO SPEAK TO YOU!!"),
    linesB: D("ma'am we are literally on the same side right now|please step back behind the velvet rope ma'am|NO REFUNDS EVEN FOR YOU KAREN!!")
  },
  {
    a: "karen",
    b: "landlord",
    linesA: D("MY AIRCON HAS BEEN BROKEN FOR SIX MONTHS!!|DO YOU EVEN KNOW WHO MY HOA PRESIDENT IS?!"),
    linesB: D("yelling at your landlord is a $120 noise surcharge|focus on {player} or your rent goes up 25%")
  },
  {
    a: "karen",
    b: "taxauditor",
    linesA: D("EXCUSE ME MY MLM CANDLE BUSINESS IS A LEGITIMATE DEDUCTION!!|I WANT TO SPEAK TO THE HEAD OF THE ATO!!"),
    linesB: D("ma'am essential oils are not a business expense|please lower your tone, I am auditing {player} right now")
  },
  {
    a: "karen",
    b: "cryptobro",
    linesA: D("STOP TRYING TO SELL ME MONKEY PICTURES IN THE MIDDLE OF A FIGHT!!|IS THIS SOME KIND OF PYRAMID SCAM?!"),
    linesB: D("its a decentralized utility token lady u wouldnt get it|boomer FUD!! focus on {player}!!")
  },
  {
    a: "karen",
    b: "goose",
    linesA: D("SHOO!! GET THIS FILTHY BIRD OUT OF MY CARPARK!!|IS THIS AN EMOTIONAL SUPPORT GOOSE?!"),
    linesB: D("HONK!! *BITES KAREN'S HANDBAG*|HONK!! PEACE WAS NEVER AN OPTION LADY!!")
  },
  {
    a: "karen",
    b: "floridaman",
    linesA: D("SIR PUT A SHIRT ON AND PUT THAT ALLIGATOR ON A LEASH!!|THIS IS A FAMILY CARPARK!!"),
    linesB: D("chill out lady, Dale the gator is friendly!!|hold my beer imma jump over your minivan after this")
  },
  {
    a: "karen",
    b: "binchicken",
    linesA: D("GET YOUR FILTHY BEAK AWAY FROM MY ORGANIC KALE SALAD!!"),
    linesB: D("SQUAWK!! EVEN I WOULDNT EAT KALE LADY!! WHERE ARE THE CHIPS?!")
  },
  {
    a: "karen",
    b: "burglar",
    linesA: D("EXCUSE ME SIR DID YOU PAY FOR EVERYTHING IN THAT SACK?!"),
    linesB: D("lady im literally wearing a ski mask, take a wild guess")
  },
  {
    a: "racoon",
    b: "binchicken",
    linesA: D("GET OUT OF MY DUMPSTER LONG-BEAK!!|*hisses furiously at bin chicken*|THOSE COLES DUMPSTER CHIPS ARE MINE!!"),
    linesB: D("THIS BIN IS MINE TRASH PANDA!!|SQUAWK BACK OFF MY BIN JUICE!!|*stabs raccoon with beak*")
  },
  {
    a: "racoon",
    b: "burglar",
    linesA: D("*chitters greedily at the loot sack*|GIMME THE SHINY COINS FROM THAT BAG!!"),
    linesB: D("yo raccoon stop eyeing my loot sack|hands off my stolen goods trash bandit!!")
  },
  {
    a: "racoon",
    b: "pigeon",
    linesA: D("back off sky-rat, dumpster duty is my turf|stop pooping on my trash lid!!"),
    linesB: D("*coo* u got any stale fries in there?|*stares blankly at raccoon*")
  },
  {
    a: "racoon",
    b: "goose",
    linesA: D("*hisses* stay away from my shiny trash!!|i am NOT scared of a giant duck!!"),
    linesB: D("HONK!! *CHASING RACCOON AROUND THE BIN*|CALL ME A DUCK AGAIN TRASH CAT!!")
  },
  {
    a: "racoon",
    b: "landlord",
    linesA: D("*hisses* IM NOT PAYING RENT FOR THIS DUMPSTER!!"),
    linesB: D("cozy 1-bed open-plan steel studio? $480 a week trash panda!!")
  },
  {
    a: "goose",
    b: "emu",
    linesA: D("HONK!! IM THE TOP BIRD HERE!!|BOW TO THE CARPARK HONK!!"),
    linesB: D("talk to me when you win a military war mate|you chase toddlers, I beat machine guns")
  },
  {
    a: "goose",
    b: "pigeon",
    linesA: D("HONK!! HANDS OFF MY CRUMBS PIGEON!!|OUT OF MY AIRSPACE PEASANT!!"),
    linesB: D("*coo* bro share the bread please|*blinks one eye at a time* coo?")
  },
  {
    a: "goose",
    b: "binchicken",
    linesA: D("HONK!! DROP THAT HOT CHIP IBIS!!|THE COLES CARPARK BELONGS TO ME!!"),
    linesB: D("SQUAWK!! FINDERS KEEPERS HONK-BOY!!|MY BEAK IS TWICE AS LONG MATE BACK UP!!")
  },
  {
    a: "goose",
    b: "boss_megagoose",
    linesA: D("HONK?! FATHER?!|WAIT ARE WE DOING DOUBLE HONK FORMATION?!"),
    linesB: D("SILENCE SMALL ONE!! WATCH A MASTER AT WORK!!|HONK!! FOLLOW MY LEAD MINION!!")
  },
  {
    a: "emu",
    b: "boss_megagoose",
    linesA: D("big wings, zero military medals mate|lets see u survive a Lewis gun"),
    linesB: D("H O N K !! I AM THE SUPREME WATERFOWL!!|RESPECT THE CROWN LONG-LEGS!!")
  },
  {
    a: "emu",
    b: "mallcop",
    linesA: D("a segway? mate I outran army trucks in '32|dont make me start a second war officer"),
    linesB: D("sir no running birds in the mall!!|dispatch we have an unlicensed ostrich in Sector 4!!")
  },
  {
    a: "emu",
    b: "binchicken",
    linesA: D("u eat out of bins mate, have some Aussie bird pride"),
    linesB: D("SQUAWK!! NOT EVERYONE CAN LIVE OFF 1932 CLOUT LONG-LEGS!!")
  },
  {
    a: "taxauditor",
    b: "burglar",
    linesA: D("did u declare that loot sack on your return?|illegal income is still taxable income sir"),
    linesB: D("bro we are fighting {player}, audit me later!!|im literally a burglar why would i file taxes?!")
  },
  {
    a: "taxauditor",
    b: "cryptobro",
    linesA: D("your NFT losses are NOT deductible|every JPEG swap is a capital gains event sir"),
    linesB: D("IT WAS A DECENTRALIZED BUSINESS EXPENSE BRO!!|YOU CANT TAX THE BLOCKCHAIN MAN!!")
  },
  {
    a: "taxauditor",
    b: "landlord",
    linesA: D("negative gearing audit coming up next btw|those 'repairs' look suspiciously like a boat"),
    linesB: D("hey leave my 14 investment properties out of this|my accountant said the jet ski was a property inspection vehicle!!")
  },
  {
    a: "taxauditor",
    b: "boss_irs",
    linesA: D("sir I brought the 2026 compliance binders!!|ready for joint audit protocol boss!!"),
    linesB: D("ADEQUATE WORK INTERN. DO NOT EMBARRASS THE DEPARTMENT.|AUDIT {player} FIRST, REVIEW YOUR TIMESHEET SECOND.")
  },
  {
    a: "taxauditor",
    b: "floridaman",
    linesA: D("sir did you claim an alligator as a dependent?|swamp moonshine requires an excise license"),
    linesB: D("Dale IS my dependent bro look at him!!|youll never take my copper wire tax man!!")
  },
  {
    a: "landlord",
    b: "cryptobro",
    linesA: D("your rent is overdue btw|tip is mandatory on the 1st of the month"),
    linesB: D("bro can i pay rent in jpeg coins?!|my rugpull coin is about to 100x trust me!!")
  },
  {
    a: "landlord",
    b: "burglar",
    linesA: D("if u break into my rental unit that's coming out of the tenant's bond|steal from {player} not my copper pipes"),
    linesB: D("bro even I think your rent prices are criminal|u rob people way harder than I do")
  },
  {
    a: "landlord",
    b: "drunkguy",
    linesA: D("spilling beer on the pavement is a $200 cleaning fee|im keeping your whole security deposit"),
    linesB: D("*hic* i dont even live in your building bro!!|woah u look like my ex-landlord *hic*")
  },
  {
    a: "mallcop",
    b: "burglar",
    linesA: D("wait... why am i teaming up with a burglar?!|after we beat {player} you're under citizen's arrest"),
    linesB: D("shhh focus on {player}, officer|u cant catch me on that 8mph segway anyway")
  },
  {
    a: "mallcop",
    b: "drunkguy",
    linesA: D("sir u cant bring an open bottle in here|step away from the food court fountain sir"),
    linesB: D("*hic* chill officer im helping u fight {player}|wanna try my beer? *hic*")
  },
  {
    a: "mallcop",
    b: "floridaman",
    linesA: D("sir no live reptiles inside the shopping center!!|put the alligator down immediately!!"),
    linesB: D("hes a service gator officer chill!!|bet I can drift your segway into the fountain")
  },
  {
    a: "mallcop",
    b: "boss_manager",
    linesA: D("reporting for duty sir!! segway fully charged!!|shall I tase {player} first boss?!"),
    linesB: D("GOOD. IF {player} GETS A REFUND YOU'RE FIRED.|STOP POLISHING YOUR BADGE AND HIT THEM!!")
  },
  {
    a: "floridaman",
    b: "goose",
    linesA: D("yo after this fight im wrestling that goose|bet I can put that bird in a headlock"),
    linesB: D("HONK TRY ME FLORIDA BOY!!|*FLAPS AT 900 RPM*")
  },
  {
    a: "floridaman",
    b: "emu",
    linesA: D("finally a worthy opponent after {player}|that's one big swamp chicken right there"),
    linesB: D("*stares dead-eyed at florida man*|try wrestling me mate, see what happens")
  },
  {
    a: "floridaman",
    b: "drunkguy",
    linesA: D("AYYY pass that bottle brother lets jump {player}!!|u ever fight a raccoon at 3am bro?!"),
    linesB: D("*hic* THIS GUY GETS IT!! BEST TEAMMATE EVER!!|hold my beer while I hold your gator *hic*")
  },
  {
    a: "floridaman",
    b: "cryptobro",
    linesA: D("tf is a blockchain bro can u eat it?|sounds fake, hold this gator instead"),
    linesB: D("bro imagine minting your alligator as a 1-of-1 NFT!!|stop calling web3 fake man!!")
  },
  {
    a: "drunkguy",
    b: "karen",
    linesA: D("*hic* woah lady why u yelling so loud|chilllll have a sip *hic*"),
    linesB: D("STOP BREATHING VODKA ON ME!!|YOU ARE DISGUSTING AND SMELL LIKE A CARPARK!!")
  },
  {
    a: "binchicken",
    b: "pigeon",
    linesA: D("SQUAWK!! stay off my bin lid little bro|leave the big bin juice to the professionals"),
    linesB: D("*coo* why is your beak shaped like a banana|*stares blankly*")
  },
  {
    a: "boss_irs",
    b: "cryptobro",
    linesA: D("STAKING REWARDS ARE ORDINARY INCOME. AUDIT QUEUED."),
    linesB: D("BRO WE ARE ON THE SAME SIDE RIGHT NOW CHILL!!|NOT MY COLD WALLET!!")
  },
  {
    a: "boss_irs",
    b: "landlord",
    linesA: D("UNDECLARED CASH RENT DETECTED. PREPARE RECEIPTS."),
    linesB: D("uhhh those were voluntary birthday gifts from my tenants!!")
  },
  {
    a: "same",
    b: "same",
    linesA: D("bro stop copying my fit|wait which one of us is the clone?|I WAS SPAWNED FIRST!!|stop mirroring my tilt angle bro|one of us has to go home and change"),
    linesB: D("i wore it first bro|two of us, one shared braincell|mom said its my turn to hit {player}|nah YOU are the duplicate asset|spider-man pointing meme rn")
  }
];

const GENERIC_ENEMY_BEEF = [
  {
    linesA: D("bro stop standing so close to me {other}|move over {other}, you're in my personal space|your elbow is in my hitbox {other}"),
    linesB: D("i was standing here first {other}!!|dont tell me where to stand {other}|there's plenty of room in this carpark {other}!!")
  },
  {
    linesA: D("im NOT splitting le coin with {other}!!|we are NOT sharing the loot {other}|dibs on {player}'s wallet, back off {other}"),
    linesB: D("bold of u to assume {other} is doing any work here|im carrying this whole fight {other}|you've missed half your hits {other}!!")
  },
  {
    linesA: D("why did they pair me up with {other}?!|bro {other} is literally useless in this fight|who let {other} join this wave?!"),
    linesB: D("shut up {other}, at least i hit {player}!!|look at who's talking {other}|your intent is literally pathetic {other}")
  },
  {
    linesA: D("hey {other}, stop hogging all the block!!|you're blocking terribly {other}|why arent u tanking for me {other}?!"),
    linesB: D("do it yourself then {other}!!|focus on {player} instead of crying {other}|im not your human shield {other}!!")
  },
  {
    linesA: D("if we lose to {player} im blaming {other}|this is 100% {other}'s fault already|watching {other} throw this fight in real time"),
    linesB: D("if anyone's getting cooked first its u {other}!!|keep my name out of your speech bubble {other}|bet {player} targets u first {other}!!")
  },
  {
    linesA: D("why is {other} breathing so loud?!|ugh why does {other} smell like that|did {other} even shower before this wave?!"),
    linesB: D("thats literally just you {other}|mind your own hp bar {other}!!|bold critique from someone standing in a carpark {other}")
  },
  {
    linesA: D("hey {other} stop stealing my dialogue lines!!|let ME talk to {player} for once {other}!!"),
    linesB: D("maybe say something funnier then {other}|nobody asked for your monologue {other}")
  },
  {
    linesA: D("yo {other}, u see {player}'s hand? we're cooked because of u|u told me {player} was an easy wave {other}!!"),
    linesB: D("HOW WAS I SUPPOSED TO KNOW THEY HAD THAT DECK {other}?!|stop panicking {other} we got this (maybe)")
  },
  {
    linesA: D("stop tilting your card like that {other} you're blocking my view|your PNG is overlapping mine {other}"),
    linesB: D("im standing completely still {other}!!|cry about CSS somewhere else {other}")
  },
  {
    linesA: D("hey {other} why do u have less HP than me? embarrassing|stay behind me {other} u look fragile"),
    linesB: D("im agile {other}, not fragile!!|watch your own HP bar {other}!!")
  },
  {
    linesA: D("bro {other} stop making eye contact with {player}'s revolver!!|you're making {player} angry {other}!!"),
    linesB: D("IM NOT EVEN LOOKING AT IT {other}!!|YOU'RE THE ONE TAUNTING THEM {other}!!")
  },
  {
    linesA: D("yo {other} lend me 5 le coin after this wave|did u steal my lunch from the breakroom {other}?!"),
    linesB: D("im broke too {other}, jump {player} first!!|no idea what u mean {other} *wipes crumbs*")
  },
  {
    linesA: D("why did {other} roll such a weak attack intent?!|step it up {other}, {player} is laughing at us!!"),
    linesB: D("RNG screwed me {other}!!|lets see YOU roll better next turn {other}!!")
  },
  {
    linesA: D("hey {other}, if {player} pulls out a jet im tripping u and running|dibs on the exit door {other}!!"),
    linesB: D("wow great team spirit {other}!!|bold of u to assume I wont run faster {other}!!")
  }
];

const ENEMY_REACTIONS = {
  bigHand: {
    fighter_jet: D("IS THAT A WHOLE CFA-44 FIGHTER JET?!|HOW IS {player} HOLDING A 30-TON STEALTH JET?!|bro is about to throw a literal fighter jet at us|why is there a CFA-44 in your hand?!|WHO LET {player} BRING AIR SUPPORT TO A CARPARK?!"),
    rocket_launcher: D("WAIT PUT THE ROCKET LAUNCHER DOWN {player}|bro brought an RPG to a street fight|is that bazooka even street legal?!|casual anti-tank weapon sitting in {player}'s hand..."),
    shopping_cart: D("watch where u aim that coles trolley {player}|NOT THE RUNAWAY TROLLEY|bro stole a trolley for this|one of those wheels is definitely wobbly and loud"),
    giveteam_6pack_vodka: D("{player} brought a whole 6-pack of vodka to fight me?|bro share one of those vodkas|six bottles?! u good bro?|pre-gaming mid-combat with a 6-pack is wild"),
    owner_10s: D("IS THAT LITERALLY NAPOLEON BONAPARTE?!|why does {player} have napoleon on a horse in hand|bro summoned the emperor of france...|there is nothing we can do...|why is French military history in your hand {player}?!"),
    polycule: D("why is freddy fazbear in your hand {player}|oh god not the whole squad card...|is that baldi and the beatles?!|five separate memes waiting to jump me in one card..."),
    curse_of_ra: D("keep that pharaoh curse away from me {player}|NO NOT THE EGYPTIAN SAND|bro is holding ancient sorcery|i can already hear the hieroglyphics screaming"),
    gun_blue: D("WAIT IS THAT A BLUE BULLET IN THAT GUN?!|oh hell nah thats a glowing blue shell|dont spin that cylinder {player}, i see the blue one|WHY IS CHAMBER #{blue} GLOWING BLUE?!"),
    gun_full: D("ALL SIX CHAMBERS LOADED?! THATS NOT EVEN ROULETTE ANYMORE!!|bro literally filled the entire cylinder!!|six bullets in a six-shooter?! chill {player}!!|6/6 LOADED?! THAT IS JUST A REGULAR GUN NOW!!"),
    gun_loaded: D("{b} bullets already loaded?! ok chill {player}|why is that revolver packed with {b} rounds?!|can we talk this out without the gun {player}?|{b} out of 6 chambers full... i hate those odds"),
    gun_one: D("only one bullet in there huh... feeling lucky {player}?|five empty chambers, i like my odds|1 in 6? surely it clicks right?"),
    gun_empty: D("lmao your gun is completely empty {player}|bro is bluffing with zero bullets|0/6 loaded lol nice paperweight|u gonna click an empty gun at me {player}?"),
    gun: D("uhhh {player} is literally holding a revolver|can we keep this fists only {player}?|why does everyone in this carpark have a gun?!"),
    gun_ammo_blue: D("WAIT IS THAT A BLUE BULLET CARD?!|DO NOT LOAD THAT BLUE BULLET {player}|keep that glowing blue shell away from the gun!!|IF THAT GOES IN THE CYLINDER WE'RE ALL COOKED!!"),
    gun_ammo: D("hey dont load another bullet {player}|keep that spare ammo in your pocket bro|your gun already has enough bullets chill!!|just one single bullet sitting in {player}'s hand... ominous"),
    bunnings_snag: D("yo is that a bunnings snag?!|{player} got a sausage sizzle mid-fight|i can smell the grilled onions from here|bro stopped by Bunnings before fighting us"),
    pyramid_scheme: D("im not joining your pyramid scheme {player}|bro is holding a whole MLM pitch|no i do NOT want to be my own boss|please dont recruit me into your downline"),
    tinfoil_hat: D("why do u have a tinfoil hat in hand {player}|bro thinks the wifi is reading his deck|aluminum foil armor? really {player}?|ready to block the 5G stun rays huh"),
    bribe: D("wait how much is that bribe {player}??|i might accept cash actually...|is that 15 le coin in your hand? tempting...|bribery? in THIS economy? tell me more"),
    clown_makeup: D("put the clown makeup on {player} do it|already got the clown kit ready huh|the circus is in town and {player} is the headliner|bro brought greasepaint to a street brawl"),
    tax_evasion: D("sir is that tax evasion in your hand?|the ATO would like a word with {player}|bro is holding an offshore Cayman account card|casually holding a federal felony in hand"),
    biohazard: D("{player} is carrying a literal biohazard|where did u even get that vial?!|pretty sure that violates the Geneva Convention|that green symbol does NOT look friendly"),
    uno_reverse: D("oh come on not a reverse card|dont u dare reverse my attack {player}|bro really brought a tabletop card to a fistfight|thats illegal in 42 carparks"),
    flashbang: D("hey no flashbangs in here!|wait let me grab sunglasses first|tactical stun grenade in a Coles carpark is crazy|bro thinks this is Dust 2"),
    smoke_grenade: D("{player} got a tactical smoke grenade ready|dont hotbox the arena with smoke bro|bro thinks he's a ninja with that smoke can"),
    taser: D("put that taser away {player}|no zapping allowed!!|50,000 volts sitting right there in your hand...|i hate getting tased bro chill"),
    bald: D("that bald head is blinding me from over here|please put a hat on that card|the glare off that dome is a safety hazard|too shiny!! cover it up {player}!!"),
    oilrina: D("why do u have a bottle of oil in your hand?!|stay away from me with that oil {player}|bro brought cooking oil to a brawl|do NOT make me slippery {player}"),
    matchstick: D("hey no open flames in the carpark|put that matchstick out bro|arsonist vibes from {player} rn|dont wave fire around near me"),
    poison: D("what even IS in that suspicious vial?|dont splash that green stuff on me|that looks like 2007 Mountain Dew|definitely not FDA approved"),
    ultra_comfy_bed: D("did {player} bring a whole mattress to a fight?!|bro really packed a bed in his deck|king-size memory foam in your pocket huh|thats gonna put somebody straight to sleep"),
    hot_potato: D("haha your hands must be burning from that potato {player}|keep that hot potato to yourself!!|dont u dare toss that scorcher over here|smells like burnt fingers {player}"),
    fake_bill: D("wait is that a $100 bill?! ...looks kinda fake|dont try passing me Monopoly money {player}|the ink is literally still wet on that $100|counterfeit cash in plain sight huh"),
    snatch: D("hey keep your hands out of my pockets {player}|dont u dare snatch my stuff|swiper no swiping {player}|watching your hands real close rn"),
    vc_killer: D("uh oh the vibe killer dog is in your hand|please dont ruin the vibe {player}|that dog is staring straight into my soul|not the awkward silence card!!"),
    brick: D("{player} is just casually holding a whole house brick|where did u even find a loose brick?!|masonry is NOT a martial art {player}|put the red brick down bro"),
    slipper: D("NOT THE FLIP FLOP!!|put the slipper away {player} im sorry|aussie mom energy radiating from {player}'s hand|that thong looks aerodynamic as hell"),
    crowbar: D("gordon freeman over here with a crowbar|my block is in danger...|put the prybar away {player}|Half-Life 3 confirmed in {player}'s hand"),
    vodka: D("{player} brought cheap vodka to a brawl|u gonna fight or pre-game?|bottom-shelf plastic bottle vodka? classy|that stuff smells like paint thinner"),
    drink: D("that energy drink expired in 2014 {player}|dont drink that, it's glowing|battery acid in a can right there|ur heart is gonna file a restraining order"),
    mystery_kebab: D("that kebab looks sketchy as hell ngl|2am mystery kebab in your hand is brave|75% delicious, 25% hospital trip|garlic sauce dripping all over your cards"),
    british_tea: D("oi u got a cuppa in your hand {player}?|british tea mid-fight is wild|pinky out in a carpark brawl is bold|spot of tea before catching hands huh"),
    tape: D("{player} brought duct tape to craft cards mid-fight|duct tape fixes everything huh|stop taping cards together thats cheating|hardware store engineering mid-battle"),
    impersonate: D("hey no cloning cards!!|that mirror mask is creepy bro|identity theft is not a joke {player}|dont duplicate your strongest card!!"),
    adrenaline: D("{player} is about to pop an adrenaline shot|chill on the stimulants bro|0-cost panic syringe in hand...|bro's pupils are about to be huge"),
    card_trick: D("oh great, a street magician|pick a card? no thanks|bro is about to do sleight of hand for lethal|not the 0-cost magic show"),
    fire_extinguisher: D("{player} stole a fire extinguisher off the wall|safety first i guess?|dont spray CO2 foam in my face bro|workplace health and safety weaponized"),
    onion: D("why are u carrying raw onions {player}?!|my eyes are already watering|Shrek deck confirmed|who brings loose produce to a fight?!"),
    trash_lid: D("nice bin lid shield bro|did u steal that off a dumpster?|garbage-can Captain America over here|smells like Tuesday bin night"),
    fake_employee_id: D("that employee ID says 'John Smithon'...|u definitely dont work here {player}|did u print that badge at Officeworks?|crayon signature on a laminated card lmao"),
    wallet: D("wait... is that MY wallet in your hand?!|whose wallet is that?!|bro is casually rummaging through a stolen wallet|checking for loose receipts huh"),
    sunscreen: D("{player} remembered the sunscreen this time|SPF 50 against embarrassment huh|slip slop slap mid-combat|zinc cream warpaint ready"),
    pizza_slice: D("yo pass a slice of that pizza {player}|that pepperoni slice looks good ngl|cold carpark pizza hits different|fighting on an empty stomach? nah"),
    toilet_paper: D("why do u have bulk toilet paper in hand?!|2020 panic-buyer energy|3-ply healing strats huh|wrapping yourself like a mummy?"),
    giveteam_toilet_paper_pack: D("a whole family pack of toilet paper?!|24-roll mega pack in your pocket is wild|costco-sized healing ready to drop"),
    lunchbox: D("whose lunchbox did u steal {player}?|is there a sandwich in there?|hope {ally} yoinks your lunchbox lol|recess thief energy"),
    giveteammate_heal_potion: D("bro brought a minecraft potion to share|splash potion of healing in hand huh|supporting the squad with glowing red juice"),
    giveteammate_energy_drink: D("sharing energy drinks with the team huh|passing pure caffeine to {ally}|squad heart palpitations incoming"),
    parking_ticket: D("lmaooo {player} got a parking ticket|pay your fine citizen!!|council ranger got u good huh {player}|shoulda parked in the 2-hour zone lol"),
    spam_call: D("answer your phone {player} its definitely not a scam|your car's extended warranty is calling|hello this is Microsoft tech support calling {player}|decline that call bro its annoying even me"),
    baton: D("is that a police baton?!|where'd u get a baton bro|mall security is missing their stick|dont bonk me with that"),
    shield: D("medieval wooden shield in a carpark huh|LARPing mid-street fight|basic shield energy"),
    bandaids: D("those band-aids expired ages ago {player}|sticky side doesn't even stick anymore|first aid from 2004"),
    ice_pack: D("school nurse ice pack on standby|that blue gel fixes literally any fracture|classic playground medicine"),
    tap_water: D("just holding a cup of raw tap water|straight from the bathroom sink huh|hydration check ready"),
    pocket_lint: D("{player} actually put pocket lint in his deck|gray bellybutton fluff as a weapon?!|1 damage of pure disrespect"),
    slap: D("really keeping a slap on deck|open-handed disrespect ready to go|0-cost slap energy"),
    punch: D("{player} is balling his fist up|classic knuckle sandwich incoming|ooh big scary punch"),
    stick: D("found a nice stick on the ground huh|peak caveman weaponry|literally a twig from the bushes"),
    stone: D("casually holding a big rock|prehistoric ranged attack ready|dont chuck that cobblestone at me")
  },
  cardHover: {
    fighter_jet: D("WAIT ARE U ABOUT TO THROW THAT ENTIRE JET AT US?!|DONT HURL A CFA-44 AT MY HEAD {player}!!|NO NOT THE MISSILES AND THE WHOLE PLANE!!|PUT THE 30-TON FIGHTER JET DOWN {player}!!|ABORT!! ABORT!! {player} HAS LOCKED ON!!"),
    rocket_launcher: D("PUT THE BAZOOKA DOWN {player}!!|BRO DO NOT FIRE THAT|OH GOD HES AIMING THE RPG|WHOA CHILL WITH THE ROCKET!!|MY HEALTHBAR IS NOT EXPLOSION-PROOF!!"),
    owner_10s: D("NO NOT NAPOLEON!!|WAIT DONT UNLEASH FRANCE ON ME {player}|there is nothing we can do...|NAPOLEON STAY ON THE CARD!!|NOT THE IMPERIAL CAVALRY!!"),
    polycule: D("DONT CALL THE WHOLE SQUAD ON ME|NOT FREDDY FAZBEAR AND BALDI|5 HITS?! PLEASE NO {player}!!|I CANNOT SURVIVE A 5-PERSON JUMPING!!"),
    curse_of_ra: D("NO NOT THE SAND CURSE!!|KEEP THAT PHARAOH AWAY FROM MY EYES|I HATE SAND {player} STOP!!|DONT CURSE MY BLOODLINE WITH OIL AND POISON!!"),
    shopping_cart: D("WATCH MY SHINS!!|DONT PUSH THAT TROLLEY AT ME {player}|NOT THE COLES CART!!|MY BLOCK!! MY ANKLES!! NOOO!!"),
    gun_blue: D("OH HELL NAH NOT THE BLUE BULLET!!|IF THAT BLUE ONE FIRES WE'RE ALL DEAD!!|STOP HOVERING OVER THE BLUE SHELL {player}!!|CHAMBER #{blue} IS GLOWING!! DONT PULL IT!!"),
    gun_full: D("ALL SIX CHAMBERS ARE FULL!! STOP HOVERING OVER IT!!|SIX BULLETS?! IM GUARANTEED DEAD!!|THATS NOT ROULETTE THATS AN EXECUTION!!|6/6?! PUT THE REVOLVER DOWN {player}!!"),
    gun_loaded: D("WHOA {b} BULLETS LOADED?! POINT THAT SOMEWHERE ELSE {player}!!|HEY FINGER OFF THE TRIGGER!!|I DO NOT LIKE MY ODDS AGAINST {b} BULLETS!!|PLEASE CLICK... PLEASE CLICK..."),
    gun_one: D("one bullet in there... surely it clicks right?|{player} really betting on a single round|five empty chambers... come on click...|16.6% chance? I'll take those odds"),
    gun_empty: D("go ahead pull the empty trigger lol|do it {player}, click an empty gun, embarrass yourself|we both know there's zero bullets in there|0/6 chambers loaded lmao pull it coward"),
    gun: D("WHOA EASY WITH THAT TRIGGER FINGER {player}!!|POINT THAT SOMEWHERE ELSE!!"),
    gun_ammo: D("dont u dare load another bullet {player}!!|keep that ammo out of the cylinder!!|STOP MAKING THE ODDS WORSE!!|put that round back in your pocket!!"),
    gun_ammo_blue: D("DO NOT LOAD THAT BLUE BULLET {player}!!|STOP!! NOT THE BLUE SHELL!!|IF U LOAD THAT WE'RE ALL COOKED!!|2 ENERGY TO RUIN OUR WHOLE DAY?! DONT DO IT!!"),
    matchstick_oiled: D("WAIT IM COVERED IN OIL PUT THAT MATCH DOWN!!|BRO IM LITERALLY FLAMMABLE RN!!|NOT THE OIL IGNITE {player}!!|STOP!! IM ABOUT TO TURN INTO A HUMAN BARBECUE!!"),
    matchstick: D("dont poke me with a lit match {player}|watch where u wave that fire|good thing im not oiled right now... right?"),
    fire_extinguisher_oiled: D("WAIT DONT FOAM-STUN ME IM OILED!!|NOT THE OIL EXTINGUISHER COMBO!!|OH COME ON THAT STUNS ME BECAUSE IM GREASY?!"),
    fire_extinguisher: D("hey dont spray that foam over here|safety inspection huh?|trying to wash off your embarrassment?"),
    biohazard_poisoned: D("DONT DOUBLE MY POISON {player}!!|MY STOMACH ALREADY HURTS!!|DOUBLE {epsn} POISON?! IM GONNA MELT!!"),
    biohazard: D("keep that biohazard away from me!|thats gotta violate the geneva convention|my poison is 0 anyway lol waste of 2 energy"),
    crowbar_blocked: D("hey leave my block alone {player}!!|not my precious shield!!|I WORKED HARD FOR THAT {eblk} BLOCK!!"),
    crowbar: D("easy with the crowbar bro|dont pry me open|i barely have any block to break anyway"),
    baton_stunned: D("OW DONT BATON ME WHILE IM STUNNED!!|thats extra damage bro chill!!|hitting a stunned guy with a baton is foul!!"),
    baton: D("put the baton down officer|hey no whacking|dont bonk my skull"),
    stone_lethal: D("WAIT DONT FINISH ME WITH A ROCK FOR 6 LE COIN!!|IM WORTH MORE THAN 6 LE COIN {player}!!|NOT THE STONE BOUNTY KILL!!"),
    bribe_broke: D("lmaooo u dont even have 15 le coin to bribe me!!|broke bribe incoming (4 dmg lol)|check your pockets first {player}, u only have {bux}$!!"),
    snatch_pocket: D("WAIT STOP LOOKING AT MY POCKET CARDS!!|DONT U DARE SNATCH WHAT I STOLE {player}!!|HANDS OFF MY LOOT!!"),
    vc_killer_lowhp: D("WAIT IM BELOW HALF HP DONT KILL THE VIBE!!|IF U PLAY THAT DOG IM ACTUALLY DIPPING!!"),
    tape_ready: D("NOOO DONT DUCT TAPE THOSE TWO CARDS TOGETHER!!|STOP UPGRADING MID-COMBAT {player}!!"),
    uno_reverse_big: D("HEY DONT REVERSE MY MASSIVE ATTACK!!|THAT WAS MY BEST MOVE {player}!!"),
    brick: D("bro put the brick down|aim that brick somewhere else|dont stun me with a brick {player}!!|8 damage AND a 25% concussion?! chill!!"),
    slipper: D("NO NOT THE SLIPPER!!|please not the chancla!!|dont let it bounce back into your hand!!|pure childhood trauma in card form"),
    taser: D("hey no tasing!!|not the spicy zapper|i do NOT wanna skip my turn!!|keep those prongs away from me"),
    flashbang: D("WAIT LEMME CLOSE MY EYES FIRST|DONT FLASHBANG ME {player}!!|MY RETINAS!!|YOU'RE GONNA EMBARRASS YOURSELF TOO U KNOW!!"),
    smoke_grenade: D("dont pop smoke i have asthma|tactical smoke in a carpark?|hiding behind smoke AND drawing a card? rude"),
    bald: D("MY EYES ARE ALREADY HURTING|dont blind me with that dome|SO MUCH SPECULAR REFLECTION!!|PUT A BEANIE ON THAT HEAD!!"),
    oilrina: D("NO DONT POUR OIL ON ME!!|i just showered bro please|im gonna take +2 dmg from everything!!|dont grease me up {player}!!"),
    poison: D("dont splash that mystery vial on me!|that looks toxic as hell|my stomach cant handle green sludge right now"),
    snatch: D("keep your hands off my pockets!!|dont steal my stuff {player}|bet your snatch misses lol|hands to yourself pickpocket!!"),
    bribe: D("wait how much cash we talking {player}?|i mean... 15 le coin is 15 le coin...|dont stun me with cash bro (actually maybe do)"),
    fake_bill: D("ooh is that a crisp $100?!|wait lemme check the watermark on that $100|if that's fake im hitting u for DOUBLE later!!"),
    hot_potato: D("DONT PASS THAT POTATO TO ME!!|KEEP IT!!|LET IT BURN YOUR OWN HAND {player}!!|NO CATCH!! NO CATCH!!"),
    vc_killer: D("dont kill the vibe {player} we were chilling|no not the awkward silence dog|if u play that I might actually leave"),
    uno_reverse: D("hey dont reverse my hard work!|put that UNO card away|my big attack turned into YOUR block?! scam!!"),
    tax_evasion: D("SIR DO NOT COMMIT TAX EVASION IN FRONT OF ME|thats illegal {player}|15 free le coin?! the ATO is watching!!"),
    fake_employee_id: D("i know thats a fake badge {player}|u dont even work here|how does a fake ID give u 8 le coin?!"),
    clown_makeup: D("yes put on the clown makeup lmao|do it clown|honk honk embarrass yourself {player}"),
    bunnings_snag: D("wait can i have a bite of that snag {player}?|onions on top or bottom?|oh no not the healing-zap sausage power"),
    tinfoil_hat: D("putting on the conspiracy hat huh|dont tell me youre immune to stun now|block every turn from kitchen foil?!"),
    pyramid_scheme: D("no i do NOT want to be my own boss|keep your pyramid scheme|stop scaling your attack damage with an MLM!!"),
    vodka: D("{player} is eyeing the cheap vodka|dont drink and fight bro|oh great, drunk AND annoyed"),
    giveteam_6pack_vodka: D("sharing a whole 6-pack mid-battle?!|bro pass one over here|whole squad about to get annoyed!!"),
    drink: D("dont drink that expired energy drink bro|u know thats gonna poison u right?|watch him take 2 self-damage for energy lol"),
    adrenaline: D("uh oh {player} is reaching for the adrenaline|chill bro slow down|0 energy draw AND energy?! busted!!"),
    card_trick: D("wait how many 0-cost cards u got?!|no magic tricks allowed!|dont draw 2 and machine-gun me!!"),
    tape: D("hey no duct taping cards mid-fight!|stop upgrading your deck!!|put the hardware tape down {player}"),
    impersonate: D("dont clone your best card {player}...|put the mirror mask down|oh god what is he about to duplicate?!"),
    wallet: D("hey put that stolen wallet away|is there even anything good in there?|hope u draw a common and get annoyed lol"),
    shield: D("blocking up like a coward huh|hide behind your little shield|7 block? cute"),
    trash_lid: D("using a bin lid? embarrassing ngl|that bin lid smells crazy|9 block for public humiliation huh"),
    sunscreen: D("mid-fight skincare routine?|applying sunscreen right now??|dont cure your poison AND hit me!!"),
    bandaids: D("those band-aids are expired {player}|healing up huh|5 hp wont save u!!"),
    tap_water: D("sipping tap water mid-brawl?|hydration check|curing poison with sink water? wild"),
    ice_pack: D("school nurse ice pack huh|ice pack fixes everything|heal AND block? annoying"),
    mystery_kebab: D("gambling on that sketchy kebab?|bold kebab choice {player}|praying for that 25% food poisoning rn"),
    pizza_slice: D("share a slice {player}|eating pizza right in front of me?!|dont heal your teammate too!!"),
    toilet_paper: D("wrapping up in toilet paper?|mummy strats?|bro's hand is huge thats too much healing!!"),
    giveteam_toilet_paper_pack: D("healing the whole squad with TP?!|leave some rolls for the rest of us!!"),
    lunchbox: D("stealing lunch mid-fight?|hope {ally} steals it lol|snacking during a brawl is disrespectful"),
    giveteammate_heal_potion: D("healing your buddy huh|no pocket-healers allowed!!"),
    giveteammate_energy_drink: D("passing caffeine to your teammate?|stop buffing {ally}!!"),
    ultra_comfy_bed: D("dont take a whole nap right now bro!|wait are u gonna put ME in that bed?!|12 hp AND a nap?!"),
    british_tea: D("pinky up innit?|dont drink tea in front of me|get embarrassed over a cuppa lol"),
    onion: D("no not the onions!!|dont make me cry bro|if it duplicates into another onion im screaming"),
    pocket_lint: D("ew keep your pocket lint|literally 1 damage bro|dont flick dryer lint at me"),
    parking_ticket: D("go ahead pay your parking fine lol|wasting 1 energy on a council ticket lmao"),
    spam_call: D("hang up on the scammer {player}|1 energy just to decline a phone call lmao"),
    slap: D("really? a slap?|{player} is really thinking about slapping me|ooh 2 damage, im terrified"),
    stick: D("oh nooo a twig, im shaking|really gonna poke me with a stick?|5 dmg twig attack incoming"),
    stone: D("classic rock throw huh|dont chuck that rock at my head|dont finish me for 6 le coin bro!!"),
    punch: D("square up then {player}|ooh scary fist|hey watch my block!!")
  },
  cardHoverUnplayable: {
    noEnergy: D("lmaooo u cant even afford {lastCard} ({cost} NRG)!!|check your energy bar first {player} ({nrg} NRG left)|nice {lastCard} — shame u only have {nrg} NRG lol|hovering {lastCard} with {nrg} NRG like it'll magically become free"),
    gunSpent: D("u already pulled the trigger this turn {player}!!|gun's on cooldown bro, put it away|try shooting me twice without Instaloader lol")
  },
  throwGunHover: D("WAIT ARE U ABOUT TO THROW A WHOLE GUN AT ME?!|WHO YEETS A REVOLVER?!|dont throw that at my head {player}!!|bro u never get another gun if u throw it lol|DO IT!! THROW YOUR ONLY GUN FOR 3 DMG COWARD!!|throwing a whole revolver is peak brainrot"),
  endTurnHover: D("yeah end your turn coward|finally my turn!!|oh boy here i come {player}|go ahead, click END TURN...|done already {player}?|YES!! PRESS IT!! MY TURN!!|hovering End Turn? u scared {player}?"),
  enemyHover: {
    normal: D("stop pointing that cursor at me {player}|hey personal space bro|why u hovering over me|go click the other guy|dont even think about it|i can literally see your mouse|hover somewhere else bro|u gonna click or just stare?|your mouse pointer is tickling my hitbox|target literally anyone else please"),
    oneHp: D("IM AT LITERALLY 1 HP GET YOUR MOUSE OFF ME!!|DO NOT BREATHE ON MY LAST 1 HP {player}!!|1 HP!! HAVE A HEART {player}!!"),
    lowHp: D("please spare me {player}|im literally 1 hit away chill|have mercy on my hp bar|dont finish me like this|i have {ehp} HP bro pick on someone your own size|get that cursor off my {ehp} HP!!"),
    oiled: D("im slippery dont click me|why am i still covered in oil|dont touch me im greasy|cursor's gonna slide right off me"),
    poisoned: D("bro im already dying of {epsn} poison leave me alone|my stomach hurts get that mouse away from me|let the poison do its job stop clicking me!!"),
    highBlock: D("go ahead target me, I got {eblk} block!!|my {eblk} block laughs at your mouse cursor {player}"),
    annoyed: D("OH YEAH KEEP HOVERING OVER ME, IM ALREADY ANNOYED (+{eatk} ATK)!!|CLICK ME I DARE U {player}!!"),
    doubleNext: D("HOVER ALL U WANT {player}, IM HITTING FOR 2X NEXT TURN!!|STILL MAD ABOUT THAT FAKE $100!!"),
    boss: D("YOU DARE POINT YOUR MORTAL CURSOR AT A BOSS?!|TARGET ME ALL YOU WANT {player}, YOU CANNOT STOP ME!!"),
    stunned: D("ugh... seeing stars...|cant even dodge your cursor rn|stop poking me while im dizzy...|*unintelligible stunned noises*")
  },
  cardPlayed: {
    fighter_jet: D("DID {player} JUST THROW A WHOLE FIGHTER JET AT US?!|WHY DID A CFA-44 JUST CRASH INTO THE CARPARK?!|BRO LAUNCHED THE MISSILES AND YEETED THE PLANE!!|HOW AM I STILL ALIVE AFTER A JET CRASHED ON ME?!|MY EARS ARE RINGING AND THERE'S JET FUEL EVERYWHERE!!"),
    rocket_launcher: D("BRO THAT WAS A ROCKET LAUNCHER|im literally crispy rn|overkill much {player}?!|WHO FIRES AN RPG AT POINT BLANK?!|my eyebrows are GONE!!"),
    shopping_cart: D("MY ANKLES!!|CLEANUP ON AISLE ME|WHO LEFT THAT TROLLEY THERE|COLES EXPRESS STRAIGHT TO MY SHINS!!"),
    giveteam_6pack_vodka: D("{player} is drinking a whole 6-pack mid-fight|thats not gonna help ur aim|whole party getting rowdy off cheap vodka!!"),
    vodka: D("drinking on the job??|{player} took a swig mid fight|did u just chug cheap vodka?!|i can smell the ethanol from here"),
    owner_10s: D("THERE IS NOTHING WE CAN DO...|{player} JUST SENT NAPOLEON AFTER ME!!|WHY IS NAPOLEON CROSSING THE CARPARK?!|VIVE L'EMPEREUR?! NO STOP!!"),
    polycule: D("WHY WERE THERE 5 OF THEM?!|I JUST GOT JUMPED BY FREDDY AND BALDI|WAS THAT LENIN AND PAUL MCCARTNEY?!|5 HITS IN ONE CARD IS UNCALLED FOR!!"),
    curse_of_ra: D("MY EYES!! SO MUCH SAND!!|WHY IS THERE SAND IN MY MOUTH?!|NOT THE EGYPTIAN SAND CURSE!!|COUGH COUGH PHARAOH SAND!!|IM OILED AND POISONED BY A 4000-YEAR-OLD CURSE!!"),
    biohazard: D("MY POISON JUST DOUBLED?!|BRO THAT IS A BIO-WEAPON|I DONT FEEL SO GOOD...|MY STOMACH IS GLOWING RADIOACTIVE GREEN!!"),
    poison: D("was that expired mountain dew?!|{player} just threw mystery sludge at me|my stomach feels weird...|ew what is in this vial?!"),
    oilrina: D("why am i glistening rn|gross why am i covered in oil|i am way too slippery now|great now every slap hurts more!!"),
    matchstick: D("HOT HOT HOT!!|{player} TRIED TO LIGHT ME UP|OW FIRE!!|STOP DROP AND ROLL!!"),
    brick: D("WHO THROWS A WHOLE BRICK?!|ow my skull!!|THAT WAS SOLID MASONRY {player}!!|my head is ringing!!"),
    slipper: D("NOT THE SLIPPER|pure emotional damage|why did it bounce back?!|THE AUSSIE THONG CRIT MY SOUL!!"),
    crowbar: D("MY BLOCK!! GONE!!|where did u even get a crowbar|rip my armor|bro pried my whole shield off!!"),
    baton: D("ow!! stop whacking me!!|hey thats mall cop property|police brutality!!"),
    taser: D("BZZZT!! MY NERVES!!|STOP TASING ME|cant... feel... legs...|ZZZZT OW!!"),
    flashbang: D("MY RETINAS!!|WHO THROWS A FLASHBANG IN A CARPARK?!|ALL I SEE IS WHITE!!|EEEEEEEEEEEEE MY EARS!!"),
    bald: D("THE GLARE!! IT BURNS!!|SO SHINY!! MY EYES!!|MY CORNEAS JUST VAPORIZED!!"),
    slap: D("did {player} just slap me?!|the disrespect!!|ow that actually stung|how can {player} slap?!"),
    punch: D("hey no punching the face!|solid hook ngl|ow right in the jaw|my block cracked!!"),
    stick: D("sticks and stones may break my bones...|{player} really poked me with a twig|ow splinter!!|bro hit me with a tree branch"),
    stone: D("sticks and stones may break my bones...|who chucks a whole rock?!|ow my forehead|caveman aim right there"),
    onion: D("why do u have so many onions {player}|stop throwing produce at me|im literally crying from onions|WHY DID IT MULTIPLY?!"),
    pocket_lint: D("ew why did u flick pocket lint at me|gross bro keep your lint|that didnt hurt physically it hurt my pride"),
    card_trick: D("wait how did u do that trick?|is {player} a street magician?!|stop throwing 0-cost cards out of your sleeve!!"),
    tax_evasion: D("im calling the ATO on u {player}|thats literally a felony|hey pay your taxes!!|just laundered 15 le coin right in front of me!!"),
    fake_employee_id: D("wait u dont even work here!|that badge is drawn in crayon|who is John Smithon and why did he get paid?!"),
    bribe: D("hey wait... cash?!|pleasure doing business (ow)|wait u paid me AND hit me?!"),
    clown_makeup: D("{player} put on clown makeup mid fight|honk honk lmao|certified circus moment"),
    bunnings_snag: D("{player} brought a bunnings snag?? save me one|onions on top or bottom?|why is that sausage glowing with power?!"),
    tinfoil_hat: D("nice tinfoil hat weirdo|{player} thinks the 5G is after him|great now we cant even stun him"),
    pyramid_scheme: D("{player} is running a pyramid scheme on us|stop pitching your MLM!!|bro is monetizing beating us up!!"),
    gun: D("WAIT DID THAT GUN JUST GO OFF?!|WHOA!!"),
    gun_ammo: D("WAIT DID {player} JUST LOAD ANOTHER BULLET?!|STOP LOADING THAT THING!!|great, {b} bullets in there now, totally fine...|PLEASE STOP PUTTING ROUNDS IN THAT REVOLVER!!"),
    gun_ammo_blue: D("WAIT WAS THAT A BLUE BULLET?!|EVERYONE DUCK!! HE LOADED THE BLUE ONE!!|WE ARE SO COOKED!!|CHAMBER #{blue} IS ARMED!!"),
    shield: D("hiding behind a shield huh {player}|coward move|nice wooden shield bro"),
    trash_lid: D("a literal bin lid?!|bro raided the raccoon's house|embarrassing shield choice ngl"),
    smoke_grenade: D("cough cough cant see anything|{player} popped smoke in a street fight|my lungs!!"),
    uno_reverse: D("WAIT NO U CANT REVERSE THAT|illegal move!!|{player} really pulled an UNO reverse|stole my whole attack value for block?!"),
    fire_extinguisher: D("hey dont spray that foam in here!|cold!!|why am i covered in fire foam"),
    sunscreen: D("{player} stopped to put on sunscreen?!|SPF 50 mid-fight is wild|no more sunburn or poison huh"),
    bandaids: D("those band-aids expired in 2009|stop healing {player}|patchwork hp bar"),
    tap_water: D("hydration check mid-fight?|just raw tap water??|bro drank from a carpark tap"),
    ice_pack: D("school nurse ice pack huh|that fixes everything apparently|broken ribs? put ice on it"),
    mystery_kebab: D("brave move eating a 2am kebab {player}|that kebab smells sketchy|watch him regret that garlic sauce"),
    pizza_slice: D("hey share a slice {player}|eating pizza mid-brawl is crazy|save me the crust at least!!"),
    toilet_paper: D("why are u wrapping yourself in TP?!|mummy cosplay mid-fight|waste of good 3-ply"),
    giveteam_toilet_paper_pack: D("who buys bulk toilet paper for a fight?!|whole squad wrapped in Coles 3-ply"),
    lunchbox: D("is that someone else's lunch?!|snack break?!|hope it's soggy ham"),
    giveteammate_heal_potion: D("hey no healing your friends!|pocket medic detected!!"),
    ultra_comfy_bed: D("{player} LITERALLY TOOK A NAP MID-FIGHT|wake up coward!!|snoring in a carpark brawl is insane"),
    british_tea: D("oi u got a loicence for that tea?|pinky up mid-brawl|cuppa tea? bit cringe innit"),
    tape: D("did {player} just duct tape two cards together?!|thats gotta be against the rules|illegal card fusion!!"),
    drink: D("{player} just chugged expired battery acid|your heart rate looks crazy rn|enjoy that poison and energy crash"),
    giveteammate_energy_drink: D("stop buffing your teammates!|caffeine smuggling in progress!!"),
    adrenaline: D("woah chill with the adrenaline {player}|why is he moving so fast?!|zero cost crackhead energy!!"),
    wallet: D("hey is that MY wallet?!|put the wallet down|stop rifling through pockets"),
    impersonate: D("wait why are there two of that card?!|copycat!!|stop cloning your deck!!"),
    snatch: D("keep your grubby hands off my cards!!|HEY MY STUFF!!|GIVE THAT BACK {player}!!"),
    vc_killer: D("{player} just killed the entire vibe|awkward silence...|why is it so quiet in here now..."),
    hot_potato: D("HOT HOT HOT!!|EW WHY DID U PASS ME THIS?!|MY HANDS ARE BURNING!!"),
    parking_ticket: D("haha paid your fine like a good citizen {player}|council thanks u for your donation"),
    spam_call: D("{player} really hung up on my telemarketer|rude, he just wanted to discuss your warranty")
  },
  enemyHelpedFood: D("BRO STOP PLAYING WITH YOUR FOOD {player}!!|DID {player} JUST HEAL ME TO TORTURE ME LONGER?!|JUST FINISH ME ALREADY {player}!!|OH GOD HE'S FARMING ME FOR CLIPS!!|WHY ARE U BUFFING ME WHEN U COULD NUKE ME?!|THIS IS PSYCHOLOGICAL WARFARE {player}!!|HEALING ME JUST TO BEAT ME UP AGAIN IS INSANE!!"),
  enemyHelpedStupid: D("LMAOOO {player} MISCLICKED AND HELPED ME!!|bro are u stupid?? thanks i guess!!|friendly fire?! {player} forgot which team hes on|free buffs!! thanks idiot!!|brain.exe stopped working huh {player}?|WAIT U ACTUALLY CLICKED MY NAME?! LMAO THANKS!!|best teammate I ever had is literally {player}!!"),
  enemyHelpedTroll: D("WAIT A MINUTE THAT BED STUNNED ME?!|TRICKERY!! {player} FED ME A TRAP!!|OH COME ON THAT WAS RIGGED!!|WHY DID I TRUST {player}?!|POISONED ENERGY DRINK?! THAT'S FOUL!!|I THOUGHT WE WERE COOL {player}!!"),
  enemySpecificCard: {
    burglar: {
      wallet: D("hey stealing wallets is MY job!!|amateur pickpocket technique ngl"),
      snatch: D("yo dont reverse-pickpocket me!!|HEY THATS MY OWN MOVE!!"),
      crowbar: D("ooh nice crowbar, mind if I borrow it later?|hey that's standard burglar equipment!!"),
      fake_bill: D("WAIT A MINUTE I PRINTED THOSE LAST WEEK!!|nice try, I know a fake $100 when I see one"),
      bribe: D("ooh cash!! wait why did u hit me too?!"),
      tax_evasion: D("respect, I also never pay taxes"),
      gun_full: D("WHOA CHILL MAN TAKE MY LOOT SACK JUST DONT SHOOT!!"),
      pocket_lint: D("hey I only rob wallets with actual cash, keep your lint")
    },
    racoon: {
      trash_lid: D("HEY THAT WAS MY ROOF!!|GIVE MY DUMPSTER LID BACK!!"),
      pocket_lint: D("ooh shiny lint!! *chitters*|wait that's kinda nice actually"),
      lunchbox: D("*frantic rummaging* GIMME THAT SANDWICH!!"),
      pizza_slice: D("*hisses greedily* DROP THE PEPPERONI!!"),
      mystery_kebab: D("2AM FLOOR KEBAB?! MY FAVORITE!!"),
      toilet_paper: D("ooh nesting material!! *grabby paws*"),
      snatch: D("HEY ONLY TRASH PANDAS GET TO YOINK THINGS!!"),
      wallet: D("*chitters* shiny coins inside?!")
    },
    drunkguy: {
      vodka: D("AYYY *hic* POUR ME ONE {player}!!|now thats my kinda move *hic*"),
      giveteam_6pack_vodka: D("SIX PACK?! *hic* BEST FIGHT EVER!!|PASS A COLD ONE BRO!!"),
      mystery_kebab: D("broooo save me half that kebab *hic*|2am kebab hits SO good right now"),
      pizza_slice: D("ooooh pizza!! *hic* u guys are the best"),
      drink: D("vodka redbull? *hic* lets goooo"),
      fighter_jet: D("*hic* ooh shiny bird!!|woah loud plane *hic*|nice fireworks bro!!"),
      rocket_launcher: D("WHOA BIG FIREWORK!! *hic*"),
      british_tea: D("tea?? *hic* wheres the rum in it bro?"),
      clown_makeup: D("*hic* woah bro why u look like my ex?!")
    },
    goose: {
      bunnings_snag: D("HONK!! GIVE ME THAT SAUSAGE!!|HONK!! DROP THE BREAD!!"),
      pizza_slice: D("HONK!! DROP THE CRUST!!"),
      lunchbox: D("HONK!! YOUR LUNCH IS MINE NOW!!"),
      onion: D("HONK?! NO ONIONS ONLY BREAD!!"),
      slipper: D("HONK!! YOU DARE THROW FOOTWEAR AT ME?!"),
      fighter_jet: D("HONK!! BIG METAL BIRD!! I WILL FIGHT IT!!"),
      hot_potato: D("HONK!! HOT BREAD?! OW!!"),
      vc_killer: D("HONK!! YOU CANNOT KILL MY VIBE, ONLY RAGE!!")
    },
    pigeon: {
      bunnings_snag: D("*coo* drop a crumb of that white bread pls|*stares intensely at sausage bread*"),
      pizza_slice: D("*coo* crust?! CRUST?!"),
      lunchbox: D("*coo* is there a muesli bar in there?"),
      bald: D("*coo* shiny landing pad!!|ooh smooth head to poop on!!"),
      sunscreen: D("*coo* hey no washing off my poop bomb!!"),
      flashbang: D("*coo*?! WHO TURNED ON THE SUN?!"),
      fighter_jet: D("*coo* big grey pigeon"),
      onion: D("*coo* ew not crumbs")
    },
    binchicken: {
      bunnings_snag: D("SQUAWK!! DROP THAT SNAG!!|I WILL DIVEBOMB THAT SAUSAGE!!"),
      mystery_kebab: D("MMMH BIN-GRADE KEBAB!!|SQUAWK!! GARLIC SAUCE!!"),
      pizza_slice: D("SQUAWK!! COLD CARPARK PIZZA IS MY BIRTHRIGHT!!"),
      lunchbox: D("SQUAWK!! PRIMARY SCHOOL LUNCHBOX RAID!!"),
      trash_lid: D("SQUAWK!! OPEN THAT BIN BACK UP!!"),
      shopping_cart: D("SQUAWK!! CHECK THE TROLLEY FOR STRAY CHIPS!!"),
      onion: D("SQUAWK!! EVEN I WONT EAT RAW ONIONS!!"),
      toilet_paper: D("SQUAWK!! CANT EAT THAT MATE")
    },
    mallcop: {
      taser: D("HEY ONLY I GET TO USE THE TASER!!|THAT'S UNLICENSED VOLTAGE CITIZEN!!"),
      baton: D("THATS POLICE PROPERTY!!|DROP THE BATON SIR!!"),
      flashbang: D("NO FLASHBANGS IN THE FOOD COURT!!|CODE RED!! BLINDED ON MY SEGWAY!!"),
      fake_employee_id: D("WAIT A SECOND... THAT LAMINATION IS CROOKED!!|IMPERSONATING MALL STAFF IS A CITATION!!"),
      shopping_cart: D("NO TROLLEY RACING IN THE CONCOURSE!!"),
      gun_loaded: D("DISPATCH!! SUSPECT HAS A FIREARM NEAR BOOST JUICE!!"),
      brick: D("NO MASONRY INSIDE WESTFIELD!!"),
      parking_ticket: D("AHA!! JUSTICE SERVED BY MUNICIPAL PARKING ENFORCEMENT!!")
    },
    karen: {
      fake_employee_id: D("YOU DONT WORK HERE!! IM CALLING CORPORATE!!|LET ME SEE YOUR MANAGER RIGHT NOW!!"),
      shopping_cart: D("WATCH MY HAIR WITH THAT TROLLEY!!|THAT'S A LAWSUIT!!"),
      owner_10s: D("I DEMAND TO SPEAK TO NAPOLEON'S MANAGER!!"),
      vc_killer: D("HOW RUDE!! IM LEAVING A 1-STAR YELP REVIEW!!"),
      clown_makeup: D("UNPROFESSIONAL ATTIRE!! YOURE FIRED!!"),
      bribe: D("IS THAT A STORE CREDIT VOUCHER?! NOT ENOUGH!!"),
      spam_call: D("HOW DARE YOU HANG UP ON ME?!"),
      slap: D("ASSAULT!! CALL 000!! CALL CORPORATE!!"),
      british_tea: D("EXCUSE ME THIS TEA IS LUKEWARM!! REMAKE IT!!")
    },
    landlord: {
      ultra_comfy_bed: D("sleeping? thats a $50 convenience fee|no unapproved furniture in the carpark!!"),
      bribe: D("i accept rent tips!!|15 le coin? barely covers my morning latte"),
      tax_evasion: D("ah, a fellow negative-gearing enthusiast"),
      fake_bill: D("IF THIS RENT CHECK BOUNCES YOU'RE EVICTED!!"),
      parking_ticket: D("no free parking on my driveway either!!"),
      pyramid_scheme: D("clever, reminds me of the housing market"),
      brick: D("IF YOU SCRATCH MY INVESTMENT PAINT THAT'S YOUR WHOLE BOND!!"),
      tap_water: D("running water? adding $40 utility surcharge!!")
    },
    cryptobro: {
      pyramid_scheme: D("WAIT THATS MY WHITEPAPER!!|bro copied my tokenomics!!|hey thats not a pyramid its a decentralized funnel!!"),
      tax_evasion: D("BASED!! tax is centralized FUD anyway bro!!"),
      fake_bill: D("fiat currency is fake anyway bro, buy my coin!!"),
      bribe: D("can u pay that bribe in Solana instead bro?"),
      spam_call: D("bro that was my Discord alpha group calling u!!"),
      owner_10s: D("bro is that a 1-of-1 Napoleon NFT?! floor price?!"),
      fighter_jet: D("bearish for my healthbar ngl..."),
      wallet: D("not your keys not your wallet bro!!")
    },
    floridaman: {
      matchstick: D("FIRE?! BRO WATCH THIS!!|I'VE SET MYSELF ON FIRE FOR LESS!!"),
      rocket_launcher: D("HELL YEAH BROTHER!! (ow)|NOW THAT'S A 4TH OF JULY!!"),
      fighter_jet: D("HOLD MY GATOR IMMA TRY TO CATCH THAT JET!!|WOOOOO AIR SHOW!!"),
      vodka: D("tastes like swamp water, I love it!!"),
      taser: D("jokes on u I got struck by lightning twice last summer!!"),
      oilrina: D("bro greased me up like a county fair pig!!"),
      hot_potato: D("YUM SPICY POTATO!!"),
      brick: D("NICE THROW BROTHER, STILL NOT AS HARD AS DALE'S TAIL!!")
    },
    emu: {
      fighter_jet: D("nice jet, still won the 1932 war|air support? pathetic|dodged bullets before jets existed mate"),
      gun_ammo: D("bullets didnt work in 1932 either|load all 6, still wont save u"),
      gun_ammo_blue: D("blue bullet? still dodged worse in '32"),
      gun_full: D("six rounds? the Australian Army brought 10,000 and lost"),
      rocket_launcher: D("still faster than a rocket mate"),
      bunnings_snag: D("respectable aussie cuisine, still kicking u"),
      shopping_cart: D("a coles trolley? amateur hour"),
      taser: D("modern tech? still undefeated since '32")
    },
    taxauditor: {
      tax_evasion: D("THAT IS AUDITABLE OFFENSE #47!!|NOT ON MY WATCH {player}!!|FREEZE!! ATO COMPLIANCE UNIT!!"),
      bribe: D("bribery is NOT tax deductible!!|adding section 84 penalty!!"),
      pyramid_scheme: D("unreported income!! noted in your file!!"),
      fake_employee_id: D("fraudulent TFN declaration detected!!"),
      fake_bill: D("counterfeit currency AND undeclared cash?! jackpot for my KPIs!!"),
      parking_ticket: D("ah yes, civic penalties. love to see it."),
      wallet: D("do you have itemized receipts for the contents of that wallet?"),
      fighter_jet: D("is that CFA-44 registered as a work vehicle?!")
    },
    boss_megagoose: {
      bunnings_snag: D("H O N K !! OFFER THE SACRED SAUSAGE TO YOUR KING!!"),
      fighter_jet: D("ONLY ONE CREATURE RULES THE SKIES OF THIS CARPARK — ME!!"),
      owner_10s: D("NAPOLEON KNEELS BEFORE THE MEGA GOOSE!!"),
      pizza_slice: D("TRIBUTE ACCEPTED. STILL HONKING YOU!!"),
      gun_blue: D("H O N K ?! EVEN THE CROWN FEARS THE BLUE SHELL!!"),
      rocket_launcher: D("MY FEATHERS ARE FORGED IN COLES CARPARK CHAOS!!")
    },
    boss_manager: {
      fake_employee_id: D("YOU ARE NOT ON MY ROSTER!! SECURITY!!"),
      owner_10s: D("NAPOLEON DOES NOT HAVE CORPORATE CLEARANCE!!"),
      bribe: D("I CANNOT BE BOUGHT!! STORE CREDIT ONLY!!"),
      shopping_cart: D("GET MY TROLLEY OFF THE SALES FLOOR!!"),
      tax_evasion: D("HR AND ACCOUNTING ARE BOTH HEARING ABOUT THIS!!"),
      slap: D("ZERO COST?! AND ASSAULT?! DOUBLE WRITE-UP!!"),
      pocket_lint: D("0-COST LINT?! THANKS FOR THE +1 PERMANENT ATTACK!!")
    },
    boss_irs: {
      tax_evasion: D("PENALTY INTEREST TRIPLED!!|YOU CANNOT EVADE THE SUPREME AUDITOR {player}!!"),
      parking_ticket: D("THANK YOU FOR YOUR PROMPT MUNICIPAL PAYMENT."),
      bribe: D("BRIBERY DETECTED. AUDITING YOUR ENTIRE BLOODLINE."),
      pyramid_scheme: D("UNREPORTED MLM REVENUE LOGGED. SEIZING DECK."),
      fighter_jet: D("DID YOU CLAIM DEPRECIATION ON THAT FIGHTER JET?!"),
      spam_call: D("DO NOT HANG UP ON THE AUTOMATED TAX HOTLINE!!")
    }
  },
  relicComments: {
    speedloader: D("free first gun pull?! speedloader is busted|0 energy gun turn 1 is criminal {player}|stop fanning that hammer with Speedloader!!"),
    hollow_points: D("{player} gains block even when he MISSES his gun?!|rewarding missed shots with 4 block is rigged!!|Backup Grip carrying your aim rn"),
    brass_knuckles: D("hey take those brass knuckles off {player}!|+2 dmg on EVERY attack?! illegal street gear!!|those brass knuckles hurt bro chill"),
    cardboard_box: D("bro is wearing literal cardboard armor|how does a Coles delivery box block 2 dmg every turn?!|cardboard knight over here"),
    lucky_coin: D("lucky quarter? stop farming le coin off us|+30% more le coin?! capitalist menace {player}|leave some change for us!!"),
    bandaid_box: D("got a whole first aid kit strapped to u huh|healing +13 hp after every fight is unfair|ambulance in a backpack"),
    vip_card: D("coupon book?! {player} gets 25% off at coles|extreme couponer detected!!|flybuys points maxed out huh"),
    oily_rags: D("why did i start this fight covered in oil?!|who threw oily rags at us before turn 1?!|I AM PRE-GREASED AND I HATE IT!!"),
    toxic_barrel: D("that leaky battery is making your poison nasty|+1 extra poison stack?! EPA needs to arrest {player}|battery acid relic is foul"),
    rubber_gloves: D("stupid rubber gloves making u immune to stun...|cant stun, cant embarrass... take the washing-up gloves off {player}!!"),
    onion_ring: D("u literally start every fight with a pocket onion?!|why do your pockets smell like produce?!|pocket onion meta is real"),
    greasy_pan: D("extra dmg when im oiled?! put that frying pan away|+4 bonus dmg on oiled targets?! STOP FRYING ME!!"),
    piggy_bank: D("{player} is trying to no-hit us for piggy bank money|SOMEBODY DEAL 1 UNBLOCKED DMG TO BREAK THAT PIGGY BANK!!|smug little piggy bank mocking us"),
    pocket_sand: D("POCKET SAND AT START OF FIGHT?! MY EYES!!|SHA-SHA-SHA!! +6 block AND 2 poison turn 1?!|cheapest opening move in history"),
    recycling_bin: D("bro gets paid AND healed for trashing cards|eco-friendly deck thinning?! rigged|save the planet somewhere else {player}"),
    duct_tape_roll: D("free upgraded card every fight?! rigged|spare tape roll carrying your starting hand|how much duct tape do u own {player}?!"),
    espresso: D("{player} had a double espresso, chill on the energy|4 base energy?! bro is vibrating!!|too much caffeine in this carpark"),
    extra_pocket: D("cargo shorts?! 6 cards a turn is greedy|how many pockets are on those shorts {player}?!|dad-fashion draw power"),
    loaded_dice: D("loaded chamber?! stop starting with free bullets|free revolver ammo every fight is busted!!|who gave {player} a Loaded Chamber?!"),
    infinite_coffee: D("suspicious cold brew draw loop is disgusting|every 3rd card gives energy AND draw?! STOP GOING INFINITE!!|that cold brew is definitely illegal"),
    instaloader: D("WHERE ARE ALL THESE BULLETS COMING FROM?!|ZERO COST UNLIMITED GUN?! {player} IS CHEATING!!|DEV RELIC SPOTTED!! CALL THE ADMINS!!|HE'S SHOOTING 6 TIMES A TURN FOR FREE!!"),
    god_mode: D("WHY IS {player} TAKING ZERO DAMAGE?!|bro turned on literal plot armor!!|MY ATTACKS ARE BOUNCING OFF DEV MODE!!|UNFAIR!! TURN OFF PLOT ARMOR COWARD!!"),
    infinite_money: D("{player} is literally printing le coin!!|inflation is crazy rn|+100 le coin a turn?! the economy is in shambles!!|FREE COLES SHOPPING?!"),
    air_superiority: D("WHO GAVE {player} AN AIRBASE?!|why do u start every fight with a jet?!|TURN 1 CFA-44 + 3 ENERGY?! WE ARE COOKED!!"),
    nuclear_dice: D("THAT REVOLVER IS 100% RIGGED!!|how did {player} not miss OR lose a bullet?!|RIGGED CHAMBER!! THATS NOT ROULETTE THATS A LASER!!")
  },
  classComments: {
    goofball: D("just a classic goofball huh|watch out for beginner's luck|bro picked the default skin and is still cooking us"),
    gunslinger: D("uh oh, {player} is a Gunslinger who actually reloads|only 26 max hp? easy target (if he misses)|STOP KEEPING BULLETS AND GAINING BLOCK!!"),
    scammer: D("great, The Scammer made us all annoyed already|watch your wallets, its {player}|getting paid 4 le coin every time u stun us?! scam!!"),
    gremlin: D("why did a chaos gremlin pull up|this gremlin is gonna poison and blow us up|every time he hurts himself he hits US for 4?!"),
    drunkard: D("WAIT EMBARRASSMENT MAKES THE DRUNKARD STRONGER?!|dont embarrass {player} bro!!|liquid courage +3 dmg is terrifying!!")
  },
  powerComments: {
    bunningsSnag: D("STOP HEALING IT KEEPS ZAPPING US WITH SNAG ENERGY!!|why does a sausage sizzle shoot lightning?!|WE'RE GETTING ELECTROCUTED BY A BUNNINGS SAUSAGE!!"),
    tinfoilHat: D("that tinfoil hat is blocking ALL our stuns!!|free block every turn from tinfoil?!|take off the conspiracy foil {player}!!"),
    pyramidScheme: D("{player} IS LITERALLY PROFITING EVERY TIME HE HITS US!!|stop recruiting us into your pyramid scheme!!|scaling dmg AND le coin?! shut down this MLM!!")
  },
  actComments: {
    act1: D("welcome to the 2am Coles carpark {player}|nothing good ever happens behind Coles at 2am|watch out for loose trolleys out here in {actName}|the fluorescent carpark lights are flickering again..."),
    act2: D("NO FIGHTING IN THE MALL FOOD COURT {player}!!|somebody dropped their Boost Juice over there|peak lunch hour chaos in {actName}!!|watch the slippery tiles near KFC!!"),
    act3: D("take a number and wait in line at {actName} {player}|fluorescent office lighting and existential dread...|hope u brought your receipts to {actName}!!|the ATO printer is jammed AND we're mad!!"),
    act4: D("WAVE {wave}?! HOW ARE WE IN THE ENDLESS FEVER DREAM?!|reality is breaking down out here in {actName}!!|u beat the whole game and STILL came back to bully us?!")
  },
  variantComments: {
    angry: D("IM ALREADY ANGRY AND MY ATTACK GROWS EVERY TURN!!|DONT TEST MY TEMPER {player}!!"),
    beefy: D("LOOK AT THESE GAINS {player} (+35% HP & BLOCK)!!|BUILT LIKE A BRICK HOUSE!!"),
    greasy: D("I HATE BEING THE GREASY VARIANT, WHY DO I START OILED?!|IM SLIPPERY BUT AT WHAT COST?!"),
    rich: D("YES IM RICH, NO YOU CANNOT HAVE MY +25 BONUS LE COIN!!|STOP STARING AT MY GOLDEN AURA {player}!!"),
    tiny: D("STOP LAUGHING AT MY HEIGHT, I ATTACK TWICE AS FAST!!|TINY HITBOX, DOUBLE HANDS!!"),
    toxic: D("ONE UNBLOCKED HIT AND YOU'RE POISONED {player}!!|TOUCH ME AND GET TOXIC!!")
  },
  deckMeta: {
    hugeDeck: D("WAIT DOES {player} HAVE {deck} CARDS IN THAT DECK?!|BRO BROUGHT A WHOLE ARCHIVE ({deck} CARDS)|HOW ARE U EVEN SHUFFLING {deck} CARDS?!|A {deck}-CARD DECK IS A HAZARD TO PUBLIC SAFETY!!"),
    bigDeck: D("why is your deck {deck} cards thick?!|tax auditor is salivating at your {deck}-card deck|ever heard of trashing cards at a campfire {player}?"),
    thinDeck: D("trimmed your deck down to {deck} cards? sweat alert|only {deck} cards in the whole deck?!|minimalist tryhard build spotted ({deck} cards)"),
    fullHand: D("WHY IS {player} HOLDING {hand} CARDS AT ONCE?!|bro's hand is literally overflowing|how big are your pockets?!|{hand} cards fanned out like a peacock!!"),
    emptyHand: D("out of cards huh {player}?|looking kinda empty-handed bro|nothing left to play {player}? my turn!!"),
    hoardCard: D("WHY DOES {player} HAVE {dupCount} COPIES OF {dupName}?!|bro is hoarding {dupName} like its 2020|WHO NEEDS {dupCount} {dupName}S?!|the {dupName} factory called, they're out of stock!!"),
    superTaped: D("WHY IS THAT {tapedName} TAPED +{tapedPlus}?!|how many rolls of duct tape did u use on {tapedName}?!|that {tapedName} +{tapedPlus} is NOT street legal|structural integrity of {tapedName} +{tapedPlus} is terrifying"),
    allRelics: D("{player} LITERALLY HAS {rc} RELICS?!|ok dev menu abuser ({rc} relics)|how are u even carrying {rc} relics?!|your pockets must jingle from 3 blocks away ({rc} relics)!!"),
    manyRelics: D("{player} is dripped out in {rc} relics|stop hoarding relics!!|blinged out with {rc} relics in a carpark"),
    highWave: D("HOW ARE WE ON WAVE {wave} ALREADY?!|{player} refuses to close the tab|wave {wave}?! go touch grass {player}!!"),
    highEnergy: D("HOW DO YOU HAVE {nrg} ENERGY RIGHT NOW {player}?!|save some turns for us bro|{nrg} NRG?! bro is vibrating through space-time!!"),
    hugeHp: D("why do u have {maxHp} max HP?! boss healthbar over here|{maxHp} HP?! how many chiropractors did u visit?!")
  },
  memoryLines: {
    rememberKills: D("i still remember what {player} did to {deadName}...|u already took out {kills} of us, chill!!|im NOT ending up like {deadName}|rip {deadName}, gone too soon..."),
    rememberBigHit: D("{player} literally just hit for {maxHit} dmg earlier!!|how am i supposed to block {maxHit} damage?!|{maxHit} dmg in one shot is genuinely illegal"),
    rememberDraw: D("bro has drawn {drawn} cards this fight, stop shuffling!!|how many cards can {player} play in one fight?!|{drawn} cards drawn?! your deck is smoking!!"),
    rememberSpam: D("{player} played {played} cards already, give me a turn!!|{played} cards in one battle?! solitaire simulator!!"),
    rememberHealedUs: D("still confused why {player} healed us earlier tbh|is {player} gonna heal me again or nuke me?|weirdest kindness I ever received mid-brawl"),
    shopMemory: D("heard {player} {shopNote} earlier lol|nice Coles receipt — {shopNote} huh {player}?"),
    campMemory: D("smells like smoke — {player} {campNote} at the campfire huh|saw u chilling at the campfire ({campNote}) earlier {player}")
  },
  fleeSuccess: D("NOPE IM OUTTA HERE!!|SCREW THIS {player}, IM GONE!!|I DO NOT GET PAID ENOUGH FOR THIS!!|PEACE OUT {player}!!|TELL MY FAMILY I QUIT THIS CARPARK!!|YEAH NOPE!! *SPRINTS AWAY*"),
  fleeFail: D("WAIT THE EXIT IS BLOCKED?!|MY SHOELACE!! CANT RUN!!|TRAPPED WITH {player} AND {ally}?!|NOOO MY ESCAPE ROUTE!!|WHO LOCKED THE COLES CARPARK BOOM GATE?!|TRIPPED OVER A SPEEDBUMP!! NOOO!!"),
  surrenderPlea: D("WAIT {player}!! I SURRENDER!! PLEASE LET ME GO!!|I GIVE UP!! TAKE 12 LE COIN AND LET ME WALK!!|MERCY {player}!! I HAVE A FAMILY!!|STOP!! I SURRENDER!! DONT NUKE ME!!|HERE'S 12 LE COIN!! PRETEND YOU NEVER SAW ME!!|I QUIT!! IM GOING HOME TO MY MOM!!"),
  surrenderSpared: D("THANK YOU {player}!! ILL NEVER DO CRIME AGAIN!!|BLESS YOU {player}, BYE!!|IM FREE!! NEVER COMING BACK HERE!!|YOU'RE A REAL ONE {player}, PEACE!!|KEEP THE 12 LE COIN, IM MOVING TO TASMANIA!!"),
  surrenderDenied: D("NO MERCY?! FINE IM GOING DOWN SWINGING!!|HEARTLESS {player}!! YOU ASKED FOR IT!!|OK THEN!! FIGHT TO THE DEATH!!|COLD BLOODED!! ALRIGHT SQUARE UP {player}!!|YOU REFUSED 12 FREE LE COIN?! PSYCHOPATH!!"),
  drunkOblivious: D("*hic* did someone drop a bottle?|woah nice fireworks bro|wait where'd he go *hic*|*hic* i love u guys|whoa the room is spinning *hic*|*hic* did we win yet?|hey nice magic trick where'd my buddy go? *hic*"),
  teammateShotOne: D("NO WAY {player} HIT THAT WITH ONLY ONE BULLET!!|ONE BULLET AND U HIT IT?! RIGGED!!|BRO WON RUSSIAN ROULETTE AGAINST HIM!!|16% CHANCE AND HE HIT?! CALL THE DEVS!!"),
  teammateShotFull: D("WELL YEAH THAT CYLINDER WAS PACKED!!|WHO LOADS THAT MANY BULLETS?!|{player} turned roulette into a firing squad!!|6/6 LOADED?! HE NEVER STOOD A CHANCE!!"),
  teammateShot: D("BRO {player} JUST SHOT HIM?!|WAIT THAT GUN WAS ACTUALLY LOADED?!|HE HAD A FAMILY!!|uhhh i think i left my stove on...|STOP SPINNING THAT REVOLVER!!|MY EARS!! HE LITERALLY JUST ONE-SHOTTED HIM!!"),
  teammateNuked: D("HE'S LITERALLY VAPORIZED!!|bro got deleted from the DOM|IM NEXT ARENT I|WHAT WAS THAT DAMAGE {player}?!|he turned into pixels!!|THERE'S NOTHING LEFT BUT A SHADOW ON THE ASPHALT!!"),
  teammateDead: D("NOOO NOT {name}!!|{name} owed me 5 bucks!!|{name} just got cooked omg|ok maybe i should leave...|rip {name}, couldnt be me|NOT {name}!! WE WERE GONNA GET KEBABS AFTER THIS!!"),
  slapKillWitness: D("WAIT {name} ACTUALLY DIED TO A SLAP?! LMAOOO!!|EMBARRASSING!! {player} LITERALLY SLAPPED {name} OUT OF THE GAME!!|RIP {name}, KILLED BY 2 DMG OF PURE DISRESPECT!!"),
  nukedLastWords: D("vaporized|deleted from the DOM|alt+f4'd|sent to the shadow realm|cooked beyond repair|turned into pure CSS|disintegrated|evicted from reality"),
  situationalPlayer: {
    lowHp: D("{player} is hanging on by a thread|one sneeze and u're done {player}|looking kinda low hp there ({hp} HP)|just {hp} HP left? easy clap!!"),
    oneHp: D("{player} IS LITERALLY ON 1 HP!! SOMEBODY BLINK AT HIM!!|HOW ARE U STANDING ON 1 HP {player}?!|1 HP AND A DREAM?! NOT FOR LONG!!|ONE STRONG GUST OF WIND AND {player} IS COOKED!!"),
    fullHpLate: D("HOW IS {player} STILL AT FULL HP ({hp}/{maxHp})?!|ARE WE EVEN HITTING THIS GUY?!|BRO HASNT TAKEN A SCRATCH YET!!"),
    noGun: D("LMAOOO {player} ACTUALLY THREW THEIR ONLY GUN AWAY!!|no revolver huh {player}? bold strategy!!|still cant believe u yeeted your gun for 3 dmg lol"),
    teammateDown: D("HAHA ONE OF YOUR SQUAD IS DOWN ALREADY!!|looks like {player} has to carry solo now!!|your teammate is taking a permanent nap lol"),
    cursedHand: D("enjoying those curses clogging your hand {player}?!|parking tickets and spam calls eating your draw lol"),
    embarrassed: D("lmaooo {player} is embarrassed|cringe alert!!|u look kinda awkward rn|blushing in the carpark lol (-1 atk & blk)"),
    drunkardEmbarrassed: D("WAIT WHY DID EMBARRASSMENT MAKE {player} STRONGER?!|OH NO HES DRUNK AND EMBARRASSED!!|STOP MAKING HIM CRINGE HE GETS +3 DMG!!"),
    annoyed: D("uh oh {player} is getting annoyed|chill out bro why so mad|+{patk} annoyed atk?! calm down {player}!!"),
    highAnnoyed: D("WHY DOES {player} HAVE +{patk} ANNOYED ATTACK?!|BRO IS FUMING!! EVERY SLAP IS A NUKE NOW!!"),
    poisoned: D("haha enjoy that poison damage {player}|looking kinda green there bro|tick tock goes the poison bar"),
    highBlock: D("stop stacking {blk} block coward|how much armor do u have {player}?!|hiding behind {blk} block like a turtle"),
    megaBlock: D("HOW DOES {player} HAVE {blk} BLOCK?! ARE YOU A BUNKER?!|BRO BUILT THE GREAT WALL OUT OF CARDBOARD ({blk} BLK)!!|NOT EVEN A TROLLEY CAN DENT {blk} BLOCK!!"),
    rich: D("{player} is loaded with {bux} le coin|spare some change?|flexing all that le coin huh ({bux}$)|bro bought the whole Coles aisle"),
    broke: D("lmaooo 0 le coin, broke boy|not even 1 le coin to your name {player}|checked your pockets and found dust lol")
  },
  situationalEnemy: {
    multiVar: D("i have {vc} variants {player} u cant stop me|built different ({vc} stacked variants)|{vc} mutations and counting, fear me {player}!!"),
    poisoned: D("ugh this poison tastes awful|still taking poison dmg...|only {epsn} turns of stomachache left..."),
    heavyPoison: D("MY BLOOD IS 90% GREEN SLUDGE ({epsn} PSN)!!|SOMEBODY CALL POISON CONTROL!!|{epsn} STACKS OF POISON?! IM A WALKING TOXIC BARREL!!"),
    oiled: D("someone get me a towel im so oily|please dont pull out a matchstick|why am i so slippery rn"),
    doubleNext: D("OH IM ABOUT TO HIT {player} FOR 2X FOR THAT FAKE $100!!|DOUBLE DAMAGE CHARGED!! YOU SCAMMED THE WRONG GUY!!"),
    highBlock: D("good luck getting through my {eblk} block {player}|try cracking {eblk} armor loser!!|im practically invincible with {eblk} block!!"),
    evade: D("try hitting me {player}, bet u miss|1932 dodge reflexes engaged!!|you cant touch me on the first hit!!"),
    annoyed: D("IM SO ANNOYED RIGHT NOW!! (+{eatk} ATK)|YOU REALLY PUSHED MY BUTTONS {player}!!"),
    oneHp: D("SURVIVED ON LITERALLY 1 HP!! NOT EVEN CLOSE {player}!!|1 HP AND STILL STANDING!! TRY HARDER!!|YOU MISSED LETHAL BY ONE SINGLE POINT {player}!!"),
    barelyAlive: D("IM LITERALLY ON {ehp} HP CHILL!!|ONE STIFF BREEZE AND IM COOKED ({ehp} HP)!!|SPARE MY LAST {ehp} HP PLEASE!!"),
    lastStanding: D("WAIT IM THE ONLY ONE LEFT?!|ALL MY TEAMMATES ARE GONE... JUST ME AND {player}...|OK MAYBE I SHOULD HAVE CALLED IN SICK TODAY!!"),
    holdingCards: D("hehe still got your stolen card in my pocket {player}!!|bet u want your card back huh {player}?"),
    enragedBoss: D("YOU PUSHED A BOSS BELOW HALF HP!! NOW FEEL TRUE CHAOS!!|PHASE TWO ACTIVATED!! NO MERCY {player}!!"),
    longFight: D("bro how long has this fight been going?!|my feet hurt standing in this carpark {player}|can one of us just win already im tired")
  },
  multiTwo: D("oh great, {player} AND {ally}|2v1? cowards|{player} brought {ally} along huh|double trouble in the carpark"),
  multiMany: D("WAIT WHY ARE THERE {n} OF YOU?!|{player} and {ally} jumping me with {n} people is crazy|bro brought the whole discord server|this is NOT a fair 1v{n}|{n} PLAYERS?! WHO INVITED THE ENTIRE GROUP CHAT?!"),
  fourthWall: D("why am i a stock photo on a powerpoint slide|why can i see a watermark on my own face|wait this is a browser game isnt it|my hp bar is literally red CSS|who coded my AI like this|why is everything in comic sans|are u gonna end your turn or stare at me {player}|wait why is my card tilted slightly|did {player} really open the dev menu earlier?|stop reading the log box in the top right and play|wait why am i saved as a .webp file|my speech bubble has a 2.5px black border...|am I just an object inside state.enemies?!|right-click ping me again {player} I dare u")
};

const REPUTATION_REACTIONS = {
  warCriminal: D("OH GOD ITS {player}, THE WAR CRIMINAL ({totalKills} KILLS)!!|WE HEARD WHAT {player} DID IN EARLIER WAVES!!|PLEASE {player}, WE HAVE FAMILIES!!|GENEVA CONVENTION VIOLATOR SPOTTED IN THE CARPARK!!"),
  serialKiller: D("WAIT THATS {player}!! THEY'VE DROPPED {totalKills} OF US ALREADY!!|oh no {player} is literally on a rampage ({totalKills} kills)|dont become kill #{totalKills}...|EVERYBODY BACK UP, ITS THE LOCAL MENACE!!"),
  triggerHappy: D("{player} IS FAMOUS FOR ONE-SHOTTING EVERYONE WITH THAT GUN!!|dont look at {player}'s revolver, just pray it clicks...|THE QUICKDRAW MENACE OF WAVE {wave}!!"),
  slapMaster: D("WAIT {player} HAS SLAPPED {slapKills} PEOPLE TO DEATH ALREADY?!|WATCH YOUR CHEEKS!! ITS THE SLAP MASTER!!|DO NOT LET {player} FINISH U WITH A SLAP!!"),
  bossSlayer: D("WAIT {player} ALREADY KILLED {bossName}?!|WE ARE JUST STREET GUYS WHY ARE WE FIGHTING THE PERSON WHO BEAT {bossName}?!|THEY TOOK OUT {bossName} AND YOU SENT US?!"),
  endlessLegend: D("WAVE {wave}?! {player} ALREADY BEAT ALL 3 ACTS AND KEPT GOING!!|AN ENDLESS MODE VETERAN IN OUR CARPARK?! WE'RE DOOMED!!"),
  billionaire: D("HOLD ON THATS {player} THE BILLIONAIRE ({bux} LE COIN)!!|yo {player} u got {bux} le coin, drop a tip and let us go?!|BRO OWNS HALF OF COLES WITH {bux} LE COIN!!"),
  brokeHero: D("wait u made it to wave {wave} with ZERO le coin?!|respect the broke grind {player} (still robbing u though)"),
  relicMonster: D("LOOK AT ALL THOSE RELICS ON {player} ({rc})!! WE ARE COOKED!!|bro is literally a walking museum of {rc} relics|HOW DO YOU EVEN FUNCTION WITH {rc} RELICS?!"),
  pacifist: D("wait its {player}, they actually spared people earlier!!|heard {player} lets enemies surrender sometimes...|maybe if I beg nicely {player} will let me walk..."),
  foodHealer: D("WAIT {player} IS THE WEIRDO WHO HEALS ENEMIES FOR FUN!!|oh god {player} likes playing with their food...|are u gonna heal me or obliterate me {player}?!"),
  taxTarget: D("ATTENTION ALL UNITS: {player} IS TOP PRIORITY FOR AUDIT!!|word around the office is {player}'s deck is {deck} cards thick!!|MAXIMUM TAX BILL INCOMING FOR {player}!!"),
  bossHp: D("OH MY GOD WHY DOES {player} HAVE A BOSS HEALTH BAR AT THE TOP OF THE SCREEN?!|EVERYONE LOOK AT THE TOP OF THE SCREEN!! {maxHp} HP?!|ARE WE THE MINIONS AND {player} IS THE FINAL BOSS?!|WHO GAVE THE PLAYER A DARK SOULS BOSS BAR?!|WHY DO I HEAR BOSS MUSIC FOR {player}?!")
};

const EXTRA_DIALOGUE = {
  snatchFail: D("LMAOOO NICE TRY PICKPOCKET ({player})!!|hands off my pockets {player}!!|missed me lol, keep your greasy hands away|snatch failed!! awkward...|better luck next 5% drop {player}!!|YOU THOUGHT U COULD YOINK ME? LOL"),
  spamCard: {
    slap: D("BRO STOP SLAPPING ME ({hitCount} TIMES ALREADY)!!|MY CHEEK IS LITERALLY RED FROM {hitCount} SLAPS!!|STOP WITH THE SLAP SPAM {player}!!|ARE U JUST GONNA SLAP ME TO DEATH?!|HOW CAN {player} SLAP {hitCount} TIMES?!"),
    punch: D("STOP PUNCHING MY FACE ({hitCount}X)!!|BRO THINKS THIS IS STREET FIGHTER!!|{hitCount} KNUCKLE SANDWICHES IS ENOUGH!!"),
    stone: D("STOP THROWING ROCKS AT MY HEAD ({hitCount}X)!!|WHERE ARE U GETTING ALL THESE STONES?!|BRO IS RUNNING A QUARRY ({hitCount} ROCKS)!!"),
    stick: D("QUIT POKING ME WITH STICKS ({hitCount}X)!!|BRO IS A CAVEMAN WITH A TWIG!!|I AM COVERED IN SPLINTERS ({hitCount}X)!!"),
    onion: D("WHY DO U KEEP THROWING ONIONS ({hitCount}X)?!|MY EYES ARE WATERING SO BAD!!|STOP THE ONION BARRAGE ({hitCount}X)!!"),
    brick: D("ANOTHER BRICK?! THATS {hitCount} BRICKS NOW!!|MY SKULL IS CONCAVE!!|YOU COULD BUILD A HOUSE WITH THOSE {hitCount} BRICKS!!"),
    taser: D("STOP TASING ME ({hitCount}X)!! MY NERVES ARE FRIED!!|MY HAIR IS STANDING STRAIGHT UP ({hitCount}X)!!"),
    poison: D("MORE POISON?! THATS {hitCount} TIMES NOW!!|MY LIVER HAS FILED FOR BANKRUPTCY ({hitCount}X)!!"),
    slipper: D("HOW MANY TIMES ARE YOU GONNA THROW THAT SAME SLIPPER ({hitCount}X)?!|STOP BOUNCING THAT THONG OFF MY HEAD ({hitCount}X)!!"),
    pocket_lint: D("STOP FLICKING POCKET LINT AT ME ({hitCount}X)!! HOW DEEP ARE YOUR POCKETS?!|IM COVERED IN DRYER FLUFF ({hitCount}X)!!"),
    baton: D("STOP BONKING ME WITH THAT BATON ({hitCount}X)!!|THATS {hitCount} COUNTS OF BONK BRUTALITY!!"),
    crowbar: D("STOP PRYING ME WITH THAT CROWBAR ({hitCount}X)!!|I DONT EVEN HAVE BLOCK LEFT!!"),
    matchstick: D("STOP LIGHTING ME ON FIRE ({hitCount}X)!!|PUT THE MATCHBOOK DOWN ARSONIST!!"),
    oilrina: D("WHY ARE U POURING {hitCount} BOTTLES OF OIL ON ME?!|IM A SLIP-N-SLIDE NOW!!"),
    bald: D("MY EYES ARE ASHES FROM {hitCount} BALD GLARES!!|WEAR A HAT!!"),
    bribe: D("STOP THROWING BRIBES AT MY FACE ({hitCount}X)!! (WAIT KEEP THE CASH THOUGH)"),
    polycule: D("THE WHOLE SQUAD JUMPED ME {hitCount} TIMES?!|CALL AN AMBULANCE!!"),
    curse_of_ra: D("ANOTHER PHARAOH CURSE ({hitCount}X)?! IM HALF SAND NOW!!"),
    biohazard: D("STOP DOUBLING MY POISON ({hitCount}X)!! THIS IS A WAR CRIME!!"),
    card_trick: D("HOW MANY SLEIGHT OF HAND TRICKS DO U KNOW ({hitCount}X)?!"),
    fake_bill: D("ANOTHER COUNTERFEIT $100 ({hitCount}X)?! IM NOT FALLING FOR IT!!"),
    snatch: D("GET OUT OF MY POCKETS ({hitCount}X)!! THEY'RE EMPTY!!"),
    default: D("STOP SPAMMING {lastCard} AT ME ({hitCount} TIMES)!!|DO YOU KNOW ANY OTHER CARDS BESIDES {lastCard}?!|{hitCount} {lastCard}S IN A ROW IS ACTUALLY INSANE!!")
  },
  spamEscalated: {
    tier2: D("BRO THATS {hitCount} {lastCard}S ON ME ALREADY!!|HAVE SOME VARIETY {player} ({hitCount}X {lastCard})!!|IM BEGGING YOU PLAY A DIFFERENT CARD ({hitCount}X)!!|IS YOUR ENTIRE DECK JUST {lastCard}?! ({hitCount}X)"),
    tier3: D("{hitCount} TIMES?! ARE WE DOING A BIT?!|{player} IS ACTUALLY TRYING TO {lastCard} ME A MILLION TIMES ({hitCount}X)!!|MY HP BAR IS BEGGING FOR A REAL ATTACK INSTEAD OF {hitCount} {lastCard}S!!|TWELVE PLUS {lastCard}S?! SEEK THERAPY {player}!!"),
    tier4: D("OKAY {hitCount} {lastCard}S IS GENUINELY PSYCHOTIC BEHAVIOUR {player}!!|AT {hitCount} HITS THIS IS NO LONGER A FIGHT IT'S A WORKPLACE HAZARD!!|HOW DO YOU EVEN HAVE THE ENERGY FOR {hitCount} {lastCard}S?!|GUINNESS WORLD RECORD FOR {lastCard} SPAM ({hitCount}X)!!")
  },
  spamEnemySpecial: {
    karen: D("THATS ASSAULT #{hitCount}!! IM CALLING CORPORATE!!|STOP HITTING A PAYING CUSTOMER ({hitCount}X)!!|MANAGER!! {player} HIT ME {hitCount} TIMES!!|AT {hitCount} TIMES IM SUING YOU, YOUR DECK, AND THE CARPARK!!"),
    mallcop: D("THATS {hitCount} COUNTS OF RESISTING SEGWAY ARREST!!|DISPATCH SEND SWAT {player} HIT ME {hitCount} TIMES!!|STOP VIOLATING FOOD COURT BYLAW #{hitCount}!!"),
    taxauditor: D("PENALTY FEE #{hitCount} ADDED TO YOUR TAX RETURN!!|THAT'S {hitCount} NON-DEDUCTIBLE ASSAULTS {player}!!|LOGGING INCIDENT #{hitCount} IN YOUR ATO DOSSIER!!"),
    goose: D("HONK!! ({hitCount}X!!) *FURIOUS WING FLAPPING*|STOP TOUCHING THE GOOSE ({hitCount}X)!!|H O N K !! ({hitCount} COUNTS OF TREASON!!)"),
    drunkguy: D("*hic* wait did u hit me {hitCount} times or am i seeing double??|bro i lost count after hit 4 *hic* ({hitCount}x)|*hic* why are there {hitCount} of u {player}?!"),
    landlord: D("EVERY HIT IS +$50 ON YOUR RENT ({hitCount}X)!!|THAT'S COMING OUT OF YOUR BOND {player}!!|EVICTION NOTICE #{hitCount} SERVED!!"),
    burglar: D("HEY STOP MUGGING THE MUGGER ({hitCount}X)!!|MY LOOT SACK IS BRUISED ({hitCount}X)!!"),
    racoon: D("*ANGRY TRASH HISSING x{hitCount}*|STOP BONKING THE TRASH PANDA ({hitCount}X)!!"),
    pigeon: D("*FRANTIC COOING x{hitCount}*|FEATHERS EVERYWHERE ({hitCount}X)!!"),
    binchicken: D("SQUAWK!! ({hitCount}X!!) DROP MY BIN JUICE ALONE!!"),
    cryptobro: D("STOP SHORTING MY HEALTHBAR ({hitCount}X)!!|PURE FUD ({hitCount}X)!! IM STILL BULLISH!!"),
    floridaman: D("HAHA HIT #{hitCount} BARELY TICKLED BROTHER!!|MY GATOR HITS HARDER THAN {hitCount} {lastCard}S!!"),
    emu: D("THE ARMY TRIED SPAMMING TOO IN 1932 ({hitCount}X)|{hitCount} HITS AND IM STILL STANDING MATE!!"),
    boss: D("STOP PESTERING A BOSS WITH {hitCount} {lastCard}S!!|DOES {hitCount} {lastCard}S EVEN SCRATCH MY BOSS BAR?!|INSOLENT MORTAL ({hitCount}X {lastCard})!!")
  },
  followUp: {
    afterTaunt: D("OK OK I TAKE IT BACK {player}!!|I DIDNT MEAN IT CHILL!!|WAIT WHY DID THAT ACTUALLY HURT?!|REGRETTING MY TRASH TALK RN!!"),
    afterBeef: D("SEE {other}?! {player} JUST HIT ME WHILE WE WERE ARGUING!!|THIS IS YOUR FAULT {other}!!|PAUSE THE BEEF {other}, {player} IS COOKING ME!!"),
    afterBeefTargetHit: D("HAHA NICE ONE {player}!! COOK {other} AGAIN!!|YEAH GET {other}, TELL HIM WHO'S BOSS {player}!!|DESERVED!! HIT {other} ONE MORE TIME!!"),
    afterSurrenderDenied: D("I BEGGED FOR MERCY AND U STILL HIT ME?!|HEARTLESS MONSTER {player}!!|COLD-BLOODED!! NOT EVEN A WARNING!!"),
    afterAllyHeal: D("oh nice, {player} healed {healedAlly} with {healCard} again|stop healing {healedAlly} with {healCard}, fight fair!!|pocket-healing {healedAlly} with {healCard} is cowardly!!"),
    afterDrawSpam: D("{player} JUST DREW {drawn} CARDS AND WON'T STOP!!|PUT {lastDrawn} AWAY BRO!!|HOW BIG IS YOUR DECK?!"),
    afterBeefKill: D("WAIT {other} ACTUALLY DIED?! WHO AM I SUPPOSED TO BEEF WITH NOW?!|RIP {other}, HE WAS ANNOYING BUT HE WAS MY TEAMMATE!!"),
    afterHoverBeg: D("I LITERALLY JUST BEGGED YOU NOT TO PLAY {lastCard} {player}!!|YOU LOOKED ME IN THE EYE AND PLAYED IT ANYWAY!!|NOOO YOU ACTUALLY CLICKED {lastCard}!!"),
    afterEmptyGunReload: D("WAIT YOU ACTUALLY HAD BULLETS IN YOUR POCKET?!|I TAKE BACK EVERYTHING I SAID ABOUT YOUR EMPTY GUN!!|OH NO HE ACTUALLY RELOADED AFTER I MOCKED HIM!!"),
    afterOilWarn: D("MY EYEBROWS!! I LITERALLY JUST SAID NOT TO LIGHT ME!!|WHO LIGHTS SOMEONE RIGHT AFTER THEY BEGGED?!|CRISPY!! EXTRA CRISPY!!"),
    afterWeakTauntSmash: D("OKAY SORRY FOR CALLING YOUR {prevCard} WEAK!!|WHERE DID {maxHit} DMG COME FROM AFTER THAT?!|I APOLOGIZE TO YOUR {prevCard}!!"),
    afterBlockBragBreak: D("MY BEAUTIFUL BLOCK!! I LITERALLY JUST BRAGGED ABOUT IT!!|BRO DELETED MY ARMOR RIGHT AFTER I FLEXED IT!!"),
    afterEvadeBragHit: D("HEY YOU'RE NOT SUPPOSED TO HIT THROUGH MY DODGE!!|MY 1932 RECORD!!|OKAY FAIR PLAY, NICE SECOND HIT!!"),
    afterUnplayableMock: D("WAIT HOW DID YOU SUDDENLY AFFORD {lastCard}?!|I LITERALLY JUST LAUGHED AT YOUR ENERGY BAR!!"),
    afterBrokeBribe: D("WAIT U ACTUALLY TRIED TO BRIBE ME WHILE BROKE?! LOL 4 DMG!!|NO CASH NO STUN {player}!!"),
    afterEndTurnBait: D("WAIT I THOUGHT YOU WERE ENDING YOUR TURN?!|STOP BAITING THE END TURN BUTTON {player}!!|FAKE-OUT!! LET ME PLAY MY TURN!!"),
    afterThrowGunTaunt: D("YOU ACTUALLY THREW THE WHOLE REVOLVER AT MY FOREHEAD?!|I WAS JOKING WHEN I DARED YOU TO THROW IT!!|BRO ACTUALLY CHUCKED HIS ONLY GUN FOR 3 DMG!!"),
    afterHealedThenHit: D("WAIT WHY DID YOU HEAL ME JUST TO HIT ME RIGHT AFTER?!|TOXIC RELATIONSHIP FR {player}!!|WE WERE FRIENDS 2 SECONDS AGO!!"),
    afterLowHpHeal: D("HOW DID YOU JUST HEAL ALL THAT BACK?!|I LITERALLY JUST SAID YOU WERE 1 SHOT AWAY!!|UNFAIR!! PUT THAT HP BACK!!")
  },
  gameplayEvents: {
    cardSpamTurn: D("BRO PLAYED {cardsThisTurn} CARDS IN ONE TURN?!|IS THIS SOLITAIRE OR A FIGHT {player}?!|SAVE SOME CARDS FOR NEXT TURN!!|{cardsThisTurn} CARDS IN ONE TURN?! DO U EVER RUN OUT OF ENERGY?!"),
    zeroEnergyLeft: D("out of energy huh {player}?|0 NRG left with {hand} cards staring at you lol|gonna end your turn now or stare at your 0 NRG?"),
    enemyMultiStun: D("STOP STUNNING ME!! LET ME PLAY THE GAME!!|I HAVENT HAD A TURN IN AGES {player}!!|STUN-LOCKED IN A COLES CARPARK!!"),
    bossBarActivated: D("OH MY GOD {player} JUST GOT A BOSS HEALTH BAR!!|EVERYONE PANIC!! WHY IS {player}'S HP BAR AT THE TOP OF THE SCREEN?!|WAIT WHY DOES {player} HAVE A DARK SOULS HEALTH BAR NOW?!"),
    survivedOneHp: D("LMAOOO 1 HP!! NOT DEAD YET {player}!!|MISSED LETHAL BY ONE SINGLE HP!!|STILL STANDING ON 1 HP BABY!!")
  },
  memoryDeep: {
    whoKilled: D("{player} literally wiped out {deadName} earlier!!|i saw {whoKilledWho} in cold blood...|still traumatized from when {whoKilledWho}..."),
    killedTypePast: D("wait {player} already knocked out {killedTypeCount} of us earlier in this run!!|rip to the fallen homies...|{killedTypeCount} of my cousins already fell to {player}!!"),
    whatPlayed: D("{player} already dropped {lastPlayed} this fight!!|still recovering from {lastPlayed}...|flashbacks to that {lastPlayed} earlier..."),
    whatDrawn: D("i saw {player} draw {lastDrawn} into hand...|how did {player} draw {drawn} cards this fight?!|hide {lastDrawn}, i saw it slide into your hand!!"),
    whoHealed: D("{healer} gave {healedAlly} {healAmt} with {healCard}?! rigged!!|stop feeding {healedAlly} {healCard} ({healAmt}) {healer}!!|i saw {healer} slide {healCard} to {healedAlly}!!"),
    cardHistory: D("{player} already played {lastCard} {cardCount} times this fight!!|stop spamming {lastCard} {player}!!|{cardCount} copies of {lastCard} played already?!"),
    teammateActions: D("{ally} has been super quiet while {player} does everything|watch out for {player} AND {ally}!!|yo {ally} carry your weight lol"),
    enemyBeefMem: D("still mad at {beefTarget} tbh|me and {beefTarget} are NOT cool after earlier|if {beefTarget} steals my kill im raging"),
    eventPast: D("heard {player} {eventNote} earlier lol|we heard about that {eventNote} stunt earlier|word travels fast in the carpark — {player} {eventNote}!!")
  }
};

function formatDialogueLine(line, ctx = {}) {
  if (!line) return "";
  const safeCtx = ctx || {};
  const map = {
    player: String(safeCtx.player || "bro"),
    ally: String(safeCtx.ally || "your buddy"),
    other: String(safeCtx.other || "this guy"),
    beefTarget: String(safeCtx.beefTarget || safeCtx.other || "that guy"),
    rep: String(safeCtx.rep || "NOBODY"),
    totalKills: String(safeCtx.totalKills !== undefined ? safeCtx.totalKills : 0),
    slapKills: String(safeCtx.slapKills !== undefined ? safeCtx.slapKills : 0),
    b: String(safeCtx.b !== undefined ? safeCtx.b : 0),
    blue: String(safeCtx.blue !== undefined ? safeCtx.blue : 1),
    n: String(safeCtx.n !== undefined ? safeCtx.n : 1),
    name: String(safeCtx.name || "buddy"),
    deadName: String(safeCtx.deadName || "my friend"),
    whoKilledWho: String(safeCtx.whoKilledWho || "that murder"),
    killedTypeCount: String(safeCtx.killedTypeCount !== undefined ? safeCtx.killedTypeCount : 1),
    bossName: String(safeCtx.bossName || "the boss"),
    eventNote: String(safeCtx.eventNote || "did something wild"),
    shopNote: String(safeCtx.shopNote || "shopped at coles"),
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
    maxHit: String(safeCtx.maxHit !== undefined ? safeCtx.maxHit : 20),
    drawn: String(safeCtx.drawn !== undefined ? safeCtx.drawn : 10),
    played: String(safeCtx.played !== undefined ? safeCtx.played : 10),
    hp: String(safeCtx.hp !== undefined ? safeCtx.hp : 0),
    maxHp: String(safeCtx.maxHp !== undefined ? safeCtx.maxHp : 40),
    blk: String(safeCtx.blk !== undefined ? safeCtx.blk : 0),
    nrg: String(safeCtx.nrg !== undefined ? safeCtx.nrg : 0),
    cost: String(safeCtx.cost !== undefined ? safeCtx.cost : 1),
    dmg: String(safeCtx.dmg !== undefined ? safeCtx.dmg : 0),
    patk: String(safeCtx.patk !== undefined ? safeCtx.patk : 0),
    bux: String(safeCtx.bux !== undefined ? safeCtx.bux : 0),
    deck: String(safeCtx.deck !== undefined ? safeCtx.deck : 0),
    hand: String(safeCtx.hand !== undefined ? safeCtx.hand : 0),
    rc: String(safeCtx.rc !== undefined ? safeCtx.rc : 0),
    wave: String(safeCtx.wave !== undefined ? safeCtx.wave : 1),
    vc: safeCtx.vc !== undefined ? String(safeCtx.vc) : "2",
    ehp: String(safeCtx.ehp !== undefined ? safeCtx.ehp : 0),
    eblk: String(safeCtx.eblk !== undefined ? safeCtx.eblk : 0),
    epsn: String(safeCtx.epsn !== undefined ? safeCtx.epsn : 0),
    eatk: String(safeCtx.eatk !== undefined ? safeCtx.eatk : 0),
    dupCount: String(safeCtx.dupCount !== undefined ? safeCtx.dupCount : 3),
    dupName: String(safeCtx.dupName || "card"),
    tapedName: String(safeCtx.tapedName || "card"),
    tapedPlus: String(safeCtx.tapedPlus !== undefined ? safeCtx.tapedPlus : 2)
  };

  const lineText = line.replace(/\{[a-zA-Z0-9_]+\}/g, "");
  const lineIsShout = /[A-Z]/.test(lineText) && !/[a-z]/.test(lineText);

  return line.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key, offset) => {
    if (map[key] === undefined) return match;
    const val = map[key];
    let start = 0;
    for (let i = offset - 1; i >= 0; i--) {
      if (line[i] === "!" || line[i] === "?" || line[i] === ".") {
        start = i + 1;
        break;
      }
    }
    let end = line.length;
    for (let i = offset + match.length; i < line.length; i++) {
      if (line[i] === "!" || line[i] === "?" || line[i] === ".") {
        end = i;
        break;
      }
    }
    const segText = line.slice(start, end).replace(/\{[a-zA-Z0-9_]+\}/g, "");
    const hasAlpha = /[a-zA-Z]/.test(segText);
    const shouldUpper = hasAlpha ? !/[a-z]/.test(segText) : lineIsShout;
    return shouldUpper ? val.toUpperCase() : val;
  });
}

ENEMY_CARD_BIAS.boss_merchant = [
  "snatch", "tax_evasion", "bribe", "fake_bill", "shopping_cart", "gun_ammo",
  "gun_ammo_blue", "gun_full", "gun_blue", "fighter_jet", "combo_crime", "combo_ammo_depot"
];

ENEMY_REACTIONS.enemySpecificCard.boss_merchant = {
  snatch: D("HEY!! KEEP YOUR HANDS OUT OF MY AMMO APRON!!|STOP PICKPOCKETING MY INFINITE BULLETS!!|I HAVE 10,000 MORE ROUNDS WHERE THAT CAME FROM {player}!!"),
  bribe: D("YOU'RE TRYING TO BRIBE THE SHOPKEEPER WITH 15 LE COIN?!|NO DISCOUNTS AFTER YOU ATTACKED ME!!"),
  fake_bill: D("I CHECK EVERY $100 UNDER UV LIGHT KID!!|COUNTERFEIT CASH IN MY STORE?! BIG MISTAKE!!"),
  tax_evasion: D("MY PRICES ALREADY INCLUDE GST!! PAY UP!!"),
  shopping_cart: D("THAT IS MY OWN COLES TROLLEY!! GIVE IT BACK!!"),
  gun_ammo: D("OH CUTE, ONE BULLET. LOOK AT MY INFINITE POCKETS!!"),
  gun_ammo_blue: D("HEY!! DID U JUST SNATCH ONE OF MY BLUE SHELLS?!"),
  fighter_jet: D("NICE 30-TON JET!! STILL BARELY SCRATCHED MY 10 MILLION HP!!"),
  rocket_launcher: D("CLEANUP ON AISLE 4!! MY HP BAR DIDNT EVEN MOVE!!"),
  slap: D("A 2 DMG SLAP AGAINST 10,000,000 HP?! BOLD STRATEGY {player}!!")
};

EXTRA_DIALOGUE.spamEnemySpecial.boss_merchant = D(
  "ONLY {hitCount} HITS?! AT THIS RATE YOU'LL KILL ME IN THE YEAR 3099!!|KEEP HITTING ME ({hitCount}X), MY 10M HP BAR ISN'T EVEN BLINKING!!|SHOPLIFTING CHARGE #{hitCount} ADDED TO YOUR RECEIPT!!"
);

REPUTATION_REACTIONS.merchantSlayer = D(
  "WAIT {player} ACTUALLY KILLED THE COLES MERCHANT?!|TEN MILLION HP AND {player} STILL DROPPED HIM?! WE ARE COOKED!!|THE LEGEND WHO ROBBED AND DEFEATED THE MERCHANT!!"
);

ENEMY_REACTIONS.merchantSpecial = {
  surviveGun: D("9,999 DMG?! HAHA BARELY A SCRATCH ON MY HEALTH BAR!!|CUTE REVOLVER {player}, NOW CHECK OUT MINE!!|ONLY 9,999?! YOU'RE GONNA NEED A THOUSAND MORE BULLETS!!"),
  reload: D("INFINITE AMMO IN STOCK!! *CLACK CLACK*|DOWN DOWN, BULLETS ARE LOADED!!|RESTOCKING THE CYLINDER — NO REFUNDS!!"),
  shootHit: D("PRICE CHECK: PAIN!!|THANK YOU FOR SHOPPING AT COLES!!|RECEIPT PRINTED IN LEAD!!"),
  shootBlue: D("SPECIAL BLUE-LIGHT CLEARANCE SALE!! EVERYBODY DOWN!!|AISLE-WIDE BLUE BULLET SPECIAL!!"),
  shootClick: D("*click* — OUT OF STOCK ON THAT CHAMBER!!|TCH... EMPTY CHAMBER!! NEXT ONE'S GOT YOUR NAME ON IT!!"),
  snatchedAmmo: D("HEY MY BULLET!! WHATEVER, I'VE GOT INFINITE STOCK!!|FREE SAMPLE OF AMMO?! YOU'LL STILL NEED A MIRACLE!!")
};

function getAllDialogueCatalog() {
  const cat = {};
  const addMap = (group, obj) => {
    cat[group] = [];
    Object.keys(obj).forEach((k) => {
      (obj[k] || []).forEach((line) => cat[group].push({ tag: k, line }));
    });
  };
  addMap("Card Played", ENEMY_REACTIONS.cardPlayed);
  addMap("Card Hover", { ...ENEMY_REACTIONS.cardHover, ...ENEMY_REACTIONS.cardHoverUnplayable });
  addMap("Hand Notice", ENEMY_REACTIONS.bigHand);
  cat["Enemy Specific Cards"] = [];
  Object.keys(ENEMY_REACTIONS.enemySpecificCard).forEach((enType) => {
    const map = ENEMY_REACTIONS.enemySpecificCard[enType] || {};
    Object.keys(map).forEach((cardId) => {
      (map[cardId] || []).forEach((line) =>
        cat["Enemy Specific Cards"].push({ tag: `${enType}:${cardId}`, line })
      );
    });
  });
  cat["Combos"] = [];
  CARD_COMBO_REACTIONS.forEach((c) => c.lines.forEach((line) => cat["Combos"].push({ tag: c.id, line })));
  cat["Enemy Beef"] = [];
  ENEMY_BEEF.forEach((b) => {
    b.linesA.forEach((line) => cat["Enemy Beef"].push({ tag: `${b.a}->${b.b}`, line }));
    b.linesB.forEach((line) => cat["Enemy Beef"].push({ tag: `${b.b}->${b.a}`, line }));
  });
  GENERIC_ENEMY_BEEF.forEach((b) => {
    b.linesA.forEach((line) => cat["Enemy Beef"].push({ tag: "any", line }));
    b.linesB.forEach((line) => cat["Enemy Beef"].push({ tag: "any", line }));
  });
  addMap("Reputation & Boss HP", REPUTATION_REACTIONS);
  addMap("Relics", ENEMY_REACTIONS.relicComments);
  addMap("Acts & Variants", { ...ENEMY_REACTIONS.actComments, ...ENEMY_REACTIONS.variantComments });
  addMap("Merchant Boss", ENEMY_REACTIONS.merchantSpecial);
  addMap("Powers & Classes", { ...ENEMY_REACTIONS.powerComments, ...ENEMY_REACTIONS.classComments });
  addMap("Deck & Meta", ENEMY_REACTIONS.deckMeta);
  addMap("Memory & Gameplay", {
    ...ENEMY_REACTIONS.memoryLines,
    ...EXTRA_DIALOGUE.memoryDeep,
    ...EXTRA_DIALOGUE.gameplayEvents
  });
  addMap("Spam & Follow-ups", {
    ...EXTRA_DIALOGUE.spamCard,
    ...EXTRA_DIALOGUE.spamEscalated,
    ...EXTRA_DIALOGUE.spamEnemySpecial,
    ...EXTRA_DIALOGUE.followUp,
    snatchFail: EXTRA_DIALOGUE.snatchFail
  });
  cat["Healed Enemy"] = [
    ...ENEMY_REACTIONS.enemyHelpedFood.map((line) => ({ tag: "playing with food", line })),
    ...ENEMY_REACTIONS.enemyHelpedStupid.map((line) => ({ tag: "u stupid", line })),
    ...ENEMY_REACTIONS.enemyHelpedTroll.map((line) => ({ tag: "troll trap", line }))
  ];
  cat["Surrender & Flee"] = [
    ...ENEMY_REACTIONS.surrenderPlea.map((line) => ({ tag: "plea", line })),
    ...ENEMY_REACTIONS.surrenderSpared.map((line) => ({ tag: "spared", line })),
    ...ENEMY_REACTIONS.surrenderDenied.map((line) => ({ tag: "denied", line })),
    ...ENEMY_REACTIONS.fleeSuccess.map((line) => ({ tag: "fled", line })),
    ...ENEMY_REACTIONS.fleeFail.map((line) => ({ tag: "flee fail", line }))
  ];
  cat["Deaths & Panic"] = [
    ...ENEMY_REACTIONS.teammateShotOne.map((line) => ({ tag: "shot 1/6", line })),
    ...ENEMY_REACTIONS.teammateShotFull.map((line) => ({ tag: "shot full", line })),
    ...ENEMY_REACTIONS.teammateShot.map((line) => ({ tag: "shot", line })),
    ...ENEMY_REACTIONS.teammateNuked.map((line) => ({ tag: "nuked", line })),
    ...ENEMY_REACTIONS.teammateDead.map((line) => ({ tag: "ally dead", line })),
    ...ENEMY_REACTIONS.slapKillWitness.map((line) => ({ tag: "slap kill", line })),
    ...ENEMY_REACTIONS.nukedLastWords.map((line) => ({ tag: "last words", line })),
    ...ENEMY_REACTIONS.drunkOblivious.map((line) => ({ tag: "drunkguy", line }))
  ];
  addMap("Situational", {
    ...ENEMY_REACTIONS.situationalPlayer,
    ...ENEMY_REACTIONS.situationalEnemy,
    ...ENEMY_REACTIONS.enemyHover
  });
  cat["4th Wall & Squad"] = [
    ...ENEMY_REACTIONS.fourthWall.map((line) => ({ tag: "4th wall", line })),
    ...ENEMY_REACTIONS.multiTwo.map((line) => ({ tag: "2 players", line })),
    ...ENEMY_REACTIONS.multiMany.map((line) => ({ tag: "3+ players", line })),
    ...ENEMY_REACTIONS.throwGunHover.map((line) => ({ tag: "throw gun", line })),
    ...ENEMY_REACTIONS.endTurnHover.map((line) => ({ tag: "end turn", line }))
  ];
  return cat;
}