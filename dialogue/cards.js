(function () {
  const { pushMany, ensureArr } = window.DialogueLib;

  Object.assign(CARD_IMPORTANCE, {
    fighter_jet: 10.6, rapture: 10.5, gun_blue: 10.2, gun_full: 9.5, owner_10s: 9.2,
    rocket_launcher: 8.9, smite: 8.5, polycule: 8.3, gun_ammo_blue: 8.2, curse_of_ra: 7.8,
    shopping_cart: 7.5, gun_mag: 7.4, gun_loaded: 7.2, giveteam_6pack_vodka: 6.8,
    brimmstone: 6.7, biohazard: 6.6, vc_killer: 6.3, deal_with_devil: 6.2, uno_reverse: 6.1,
    hellfire_pepper: 6.0, bunnings_snag: 5.9, pyramid_scheme: 5.8, tinfoil_hat: 5.5,
    snatch: 5.5, bribe: 5.4, clown_makeup: 5.4, tax_evasion: 5.4, gun_ammo: 5.2,
    flashbang: 5.1, gun: 5.0, hot_potato: 4.9, fake_bill: 4.9, ultra_comfy_bed: 4.7,
    taser: 4.6, oilrina: 4.5, matchstick: 4.5, bald: 4.4, holy_water: 4.3, pitchfork: 4.2,
    smoke_grenade: 4.2, impersonate: 4.2, adrenaline: 4.2, card_trick: 4.1,
    fire_extinguisher: 4.0, brick: 4.0, slipper: 4.0, crowbar: 4.0, vodka: 4.0, poison: 4.0,
    drink: 3.8, mystery_kebab: 3.7, british_tea: 3.7, tape: 3.7, gun_one: 3.6, onion: 3.5,
    trash_lid: 3.4, fake_employee_id: 3.4, wallet: 3.4, sunscreen: 3.4, pizza_slice: 3.2,
    toilet_paper: 3.2, giveteam_toilet_paper_pack: 3.2, lunchbox: 3.2,
    giveteammate_heal_potion: 3.2, giveteammate_energy_drink: 3.2, gun_empty: 3.0, baton: 3.0,
    parking_ticket: 2.8, spam_call: 2.8, ice_pack: 2.6, tap_water: 2.4, pocket_lint: 2.4,
    punch: 2.2, slap: 2.2, shield: 2.0, bandaids: 2.0, stick: 1.8, stone: 1.8
  });

  Object.assign(ENEMY_CARD_BIAS, {
    drunkguy: ["vodka", "giveteam_6pack_vodka", "drink", "mystery_kebab", "pizza_slice", "british_tea", "clown_makeup"],
    taxauditor: ["tax_evasion", "fake_bill", "bribe", "pyramid_scheme", "fake_employee_id", "parking_ticket", "wallet"],
    boss_irs: ["tax_evasion", "fake_bill", "bribe", "pyramid_scheme", "parking_ticket", "spam_call", "fighter_jet"],
    karen: ["fake_employee_id", "shopping_cart", "owner_10s", "clown_makeup", "vc_killer", "british_tea", "bribe", "spam_call"],
    boss_manager: ["fake_employee_id", "shopping_cart", "owner_10s", "bribe", "tax_evasion", "taser", "baton"],
    goose: ["bunnings_snag", "pizza_slice", "lunchbox", "onion", "hot_potato", "mystery_kebab", "slipper"],
    boss_megagoose: ["bunnings_snag", "fighter_jet", "owner_10s", "pizza_slice", "gun_blue", "rocket_launcher", "lunchbox"],
    binchicken: ["bunnings_snag", "pizza_slice", "lunchbox", "mystery_kebab", "trash_lid", "onion", "pocket_lint"],
    mallcop: ["taser", "baton", "flashbang", "shopping_cart", "gun_loaded", "gun_full", "fake_employee_id", "brick"],
    burglar: ["wallet", "snatch", "bribe", "fake_bill", "crowbar", "pocket_lint", "tax_evasion", "gun_ammo"],
    racoon: ["trash_lid", "pocket_lint", "lunchbox", "pizza_slice", "mystery_kebab", "toilet_paper", "snatch", "wallet"],
    cryptobro: ["pyramid_scheme", "tax_evasion", "bribe", "fake_bill", "owner_10s", "spam_call", "adrenaline"],
    landlord: ["tax_evasion", "bribe", "fake_bill", "ultra_comfy_bed", "pyramid_scheme", "parking_ticket", "wallet"],
    floridaman: ["fighter_jet", "rocket_launcher", "matchstick", "oilrina", "vodka", "brick", "taser", "hot_potato"],
    emu: ["fighter_jet", "rocket_launcher", "gun_loaded", "gun_full", "gun_blue", "gun_ammo", "gun_ammo_blue", "bunnings_snag"],
    pigeon: ["bunnings_snag", "pizza_slice", "lunchbox", "onion", "bald", "sunscreen", "flashbang"],
    boss_merchant: ["snatch", "tax_evasion", "bribe", "fake_bill", "shopping_cart", "gun_ammo", "gun_ammo_blue", "gun_full", "gun_blue"],
    boss_gunsmith: ["gun", "gun_mag", "gun_ammo", "gun_ammo_blue", "gun_full", "gun_blue", "crowbar", "matchstick", "rocket_launcher", "fighter_jet"],
    hell_imp: ["hot_potato", "matchstick", "oilrina", "brimmstone", "hellfire_pepper", "pitchfork", "deal_with_devil"],
    hell_lawyer: ["tax_evasion", "fake_bill", "bribe", "deal_with_devil", "pyramid_scheme", "parking_ticket"],
    hell_cerberus: ["bunnings_snag", "mystery_kebab", "pizza_slice", "lunchbox", "pitchfork", "trash_lid", "hot_potato"],
    boss_satan: ["deal_with_devil", "brimmstone", "hellfire_pepper", "holy_water", "smite", "rapture", "fighter_jet"],
    angel_bouncer: ["fake_employee_id", "bribe", "holy_water", "smite", "taser", "baton"],
    biblical_wheel: ["flashbang", "bald", "smite", "rapture", "curse_of_ra", "fighter_jet"],
    cloud_karen: ["holy_water", "clown_makeup", "vc_killer", "fake_employee_id", "spam_call", "british_tea", "rapture"],
    boss_god: ["smite", "rapture", "holy_water", "deal_with_devil", "tax_evasion", "fighter_jet", "gun_blue"]
  });

  const P = ENEMY_REACTIONS.cardPlayed;
  const H = ENEMY_REACTIONS.cardHover;
  const B = ENEMY_REACTIONS.bigHand;
  const addC = (id, played, hover, hand) => {
    P[id] = D(played);
    H[id] = D(hover);
    B[id] = D(hand);
  };

  addC("gun",
    "WHOA EASY WITH THAT HARDWARE!!|MY EARS!! SO LOUD!!|did {player} just fan a revolver in {actName}?!|that muzzle flash woke up Brisbane|WAIT DID THAT GUN ACTUALLY GO OFF?!|put the iron away {player}!!|loud steel for zero reason|my ringing ears hate {player}",
    "WHOA EASY WITH THAT TRIGGER {player}!!|point that somewhere else!!|finger off the trigger {player}|don't pull that in {actName}!!|chill on the barrel {player}|let's keep it fists only maybe?",
    "{player} is holding a literal revolver|why does {player} have a gun in {actName}?!|can this stay fists only?|that revolver looks way too real|ominous steel sitting in {player}'s hand|not loving that gun icon"
  );
  addC("gun_mag",
    "WHO CONVERTED A REVOLVER TO A MAG?!|{magNorm}N/{magBlue}B in one mag is illegal|that magazine violates physics|not a six-shooter anymore huh|reload rig in {actName}?!|who authorized a detachable mag?!|brass everywhere thanks to {player}|mag-fed nonsense!",
    "put that {magNorm}N/{magBlue}B mag down!!|stop hovering that {magTotal}-round mag!|a mag-fed revolver?! back off!|that ain't a six-shooter {player}|don't even look at that mag|keep that brass clipped away!",
    "{player} has a {magTotal}-round mag in hand!|{magNorm} normal and {magBlue} blue in one mag?!|full reload rig in {actName}!|non-chamber mag-fed crime spotted|bro brought a stapler of lead|who let the Gunsmith cook?"
  );
  addC("gun_ammo",
    "STOP LOADING THAT THING!!|great, {b} bullets now, totally fine|did {player} just feed another round?!|stop chambering shells in {actName}!|another bullet?! chill out John Wick|my odds just got worse|stop stacking the cylinder!|okay stop counting up!",
    "step away from that bullet {player}|keep that ammo in your pocket!|don't make my odds worse!|put that round back!|you have enough shells already!|no more reloading!!",
    "don't load that bullet {player}|spare ammo sitting right in hand|one single bullet... ominous|your gun already has enough lead|hate seeing ammo cards in {actName}|put the brass away bro"
  );
  addC("gun_ammo_blue",
    "DUCK!! {player} LOADED A BLUE SHELL!!|CHAMBER #{blue} IS ARMED!!|MY HP BAR IS SO COOKED!!|a glowing blue bullet in {actName}?!|that's basically a pocket nuke|who sells glowing blue rounds?!|well I had a good run|BLUE SHELL LOADED - PANIC!!",
    "PUT THE BLUE SHELL BACK!!|DON'T LOAD THAT {player}!!|2 NRG TO WIPE {actName}?!|NOT THE GLOWING BLUE ONE!!|keep that blue round away!!|DO NOT TOUCH THAT CARD!!",
    "IS THAT A BLUE BULLET CARD?!|keep that glowing blue shell out of the gun!|if that goes in, {actName} is cooked|blue ammo spotted in hand - dread|illegal glowing brass right there|one blue card ruined my mood"
  );
  addC("slap",
    "did {player} just slap me?!|the disrespect!!|zero cost, maximum insult|my cheekbone is stinging|HOW CAN {player} SLAP?!|echoed across {actName}|my ancestor felt that slap|open-handed humiliation!",
    "really? a slap?|thinking about slapping me huh|ooh 2 dmg, terrified|keep your palm down {player}|don't disrespect my cheek|cheap 0-cost slap hover",
    "keeping a slap on deck huh|open-handed disrespect ready|0-cost slap energy in {actName}|not scared of a slap (okay maybe)|slap card looking real smug|classic pub opener"
  );
  addC("punch",
    "right in the jaw!!|my dentist is gonna hear about this|solid hook ngl (ow)|cracked my block clean|caught a knuckle sandwich in {actName}|rudest punch today|jaw clicked in 3 languages|no hitting the face!!",
    "square up then {player}|ooh scary fist|watch my block!!|keep those knuckles tucked|don't break my shield with that|swinging fists in {actName}?",
    "{player} is balling up a fist|classic knuckle sandwich waiting|basic punch energy|block-breaking punch on standby|brawler card spotted|old-school fist ready"
  );
  addC("stick",
    "poked with a literal twig|ow splinter!!|who raids a gum tree for combat?!|landscaping complaint incoming|tree-branch diplomacy in {actName}|caveman warfare right here|embarrassed to bleed to a stick|where'd u even find that?!",
    "oh nooo a twig, shaking|don't poke me with that|5 dmg stick hover?|drop the bush branch {player}|going caveman on me?|not the garden debris!",
    "found a nice stick huh|peak caveman weaponry|literally a twig in hand|woodland starter card vibes|watch out for splinters|humble stick energy"
  );
  addC("stone",
    "who chucks a whole rock?!|ow my forehead|caveman aim right there|driveway gravel straight to the temple|biblical projectile in {actName}|landscaping assault!|don't farm me for 6 coin!|stones beat skulls apparently",
    "don't chuck that rock!|classic stone throw huh|keep that cobblestone down|don't cash me in for 6$|going Stone Age on me?|watch my forehead!",
    "casually holding a big rock|prehistoric ranged attack ready|coin-bounty rock in hand|dont test my skull with gravel|solid driveway masonry spotted|stone card on deck"
  );
  addC("baton",
    "ow stop whacking me!|BONK straight to bruise city|not the discount police stick|my kneecap!!|mall security is missing their stick|excessive bonking in {actName}|bonked me silly|ow my shin!!",
    "put the baton down|no whacking allowed!|don't bonk my skull|security stick hover detected|keep that baton holstered|bad mood with a stick huh",
    "is that a police baton?|Westfield security lost their stick|baton ready in hand|don't stun-combo that baton|solid bonking tool spotted|security energy right there"
  );
  addC("brick",
    "WHO THROWS A WHOLE BRICK?!|ow my skull!!|solid masonry {player}!!|concussion and zero dental|free home reno on my face|brick definitely had mortar left|masonry isn't a martial art!|my head is ringing!!",
    "put the brick down {player}|aim that somewhere else!|8 dmg AND a stun chance?!|don't crack my skull with masonry|keep the red brick tucked|housing material is NOT a card!",
    "casually holding a house brick|where'd u find a loose brick?!|masonry spotted in {actName}|red brick waiting to ruin my day|solid clay menace in hand|construction-site loadout huh"
  );
  addC("crowbar",
    "MY BLOCK!! GONE!!|opened me like a tin of beans|pried my whole shield off!|Gordon Freeman chill!!|rip my carefully built block|zero respect for armor!|clang! goodbye shield!|stealing my defense budget!",
    "easy with the crowbar bro|don't pry my block off!|leave my shield alone!|Half-Life menace hovering|prybar aimed right at my blk|step back with that steel",
    "Gordon Freeman over here|my block is in danger|prybar spotted in hand|anti-armor crowbar ready|no block stays safe now|hardware menace on deck"
  );
  addC("matchstick",
    "HOT HOT HOT!!|OW FIRE!!|stop drop and roll!!|casual arson in {actName}?!|smells like burnt eyebrows|don't grill me like a snag!|call the firies!!|lit match straight to my pixels!",
    "don't poke me with a lit match|watch where u wave that fire|keep flames out of {actName}!|matchstick hover makes me nervous|good thing I'm dry... right?|no arson today please",
    "no open flames in {actName}!|arsonist vibes from {player}|matchstick sitting ready in hand|hope nobody gets oiled first|tiny stick of fire danger|don't pair that with oil!"
  );
  addC("slipper",
    "NOT THE SLIPPER!!|pure emotional damage|IT BOUNCED BACK?!|Aussie mum crit my soul!|childhood trauma in card form|aerodynamic thong straight to my face|why does footwear hit this hard?!|boomerang sandal menace!",
    "NO NOT THE CHANCLA!!|put the slipper away I'm sorry|Aussie mum energy hovering|don't let it bounce back!|keep that thong on your foot|pure psychological threat!",
    "NOT THE FLIP FLOP!!|Aussie mum energy in hand|that thong looks aerodynamic|weaponized footwear spotted|50% bounce-back dread|slipper ready to launch"
  );
  addC("pocket_lint",
    "ew keep your lint!|psychologically hurt more than physically|grey bellybutton fluff?!|1 dmg of pure disrespect|did u dig that from your jeans?|dusty pocket attack!|zero cost, zero dignity|lint straight to my face!",
    "ew keep your pocket lint|literally 1 dmg bro|don't flick dryer fluff at me|clean your pockets instead|free card spam incoming|tiny grey ball of insult",
    "{player} actually keeps lint in deck|dryer fluff as a weapon?!|1 dmg of disrespect ready|dusty jeans energy|0-cost filler spotted|suspiciously fuzzy card"
  );
  addC("adrenaline",
    "woah chill with the syringe!|heartbeat sounds like a lawnmower|0-cost panic juice!!|pupils huge as dinner plates|slow down before u clip through the floor|too much energy too fast!|stimulant speedrun in {actName}|free nrg AND draw?!",
    "reaching for the adrenaline huh|chill bro slow down|0-cost draw AND nrg?! busted|don't juice up right now!|panic syringe hover spotted|about to play 9 cards huh",
    "about to pop adrenaline|0-cost stimulant in hand|heart rate risk detected|combo enabler sitting ready|don't pair that with a nuke|juiced turn incoming"
  );
  addC("card_trick",
    "okay David Blaine chill!|sleight of hand machine gun!|stop throwing 0-cost magic|street magic shouldn't hurt this bad|drawn cards turned into shrapnel!|how many free cards u got?!|rigged deck shuffle!|put the cards back in your sleeve!",
    "wait how many 0-cost cards u got?|no magic tricks allowed!|don't draw 2 and beam me!|sleight-of-hand hover detected|0-cost deck check panic|put the deck down magician",
    "oh great, a street magician|0-cost magic show in hand|card trick ready to pop off|hope your hand isn't all freebies|sleight of hand threat spotted|tricky deck vibes"
  );
  addC("tax_evasion",
    "calling the ATO on u!!|literally a white-collar felony|hey pay your taxes!!|laundered 15 coin in {actName}|Cayman offshore energy!|my accountant just fainted|free cash AND block?!|illegal write-off right there!",
    "SIR DO NOT COMMIT TAX EVASION|that's illegal {player}!|15 free coin?! ATO is watching|keep your shell company away|don't dodge taxes in {actName}|offshore hover spotted",
    "holding a federal felony in hand|ATO would like a word|Cayman account card spotted|15 free le coin waiting|tax fraud energy on deck|crime pays apparently"
  );
  addC("uno_reverse",
    "WAIT IS THAT LEGAL?!|stole my whole turn's math|my attack became your shield!|invalidating my intent with cardboard|next is a Draw 4 huh|tabletop nonsense in {actName}!|reversed my best swing!|turned my job against me!",
    "don't reverse my attack!|put that UNO card away!|illegal in 42 realms!|my big swing turned into your blk?!|don't touch my intent math|cardboard counter-play hover",
    "holding an UNO reverse|don't u dare reverse me|tabletop card in a real fight|intent counter sitting ready|scary red/blue cardboard spotted|my turn is already ruined"
  );
  addC("trash_lid",
    "literal bin lid shield?!|Captain Dumpster reporting|smells like Tuesday bin night|raided a racoon's roof|9 block for pure cringe|galvanized shame shield|loud metallic clang!|embarrassing shield choice",
    "using a bin lid? cringe|that lid smells crazy|9 blk for public shame huh|don't turtle behind garbage|racoon wants that lid back|clangy shield hover",
    "nice bin lid shield bro|stole that off a dumpster?|garbage-can Captain vibes|9-blk lid waiting in hand|smells like bin juice|budget shield on deck"
  );
  addC("flashbang",
    "MY RETINAS!!|ALL I SEE IS WHITE!!|EEEEEEEEEE MY EARS!!|WHO FLASHBANGS {actName}?!|tinnitus simulator 2026!|tactical stun grenade?!|blinded AND deafened!|cs:go utility in a card game!",
    "lemme close my eyes first!|DON'T FLASHBANG ME!!|my corneas can't take it!|u'll embarrass yourself too u know|don't throw Dust 2 utility!|bright white fear hovering",
    "no flashbangs allowed!|tactical stun grenade in hand|bro thinks this is Mirage A-site|retinas trembling already|stun-all utility spotted|keep sunglasses handy"
  );
  addC("biohazard",
    "MY POISON JUST DOUBLED?!|literal bio-weapon!!|CDC is dispatching a chopper|violates 12 treaties!|radioactive green sludge!|my liver just resigned|stomach glowing neon green!|quarantine {actName} right now!",
    "keep that biohazard away!|Geneva Convention violation!|don't double my poison!|green skull icon dread|my stomach's already bubbling|2-nrg war crime hovering",
    "carrying a literal biohazard|where'd u even get that vial?!|poison-doubler sitting in hand|nuclear green symbol spotted|don't combo that with Ra|hazmat alert in {actName}"
  );
  addC("curse_of_ra",
    "MY EYES!! SO MUCH SAND!!|sand in my socks AND mouth|Egyptian plagues in {actName}?!|RETURN THE SLAB {player}!|4000-year-old arson fuel!|oiled AND poisoned by a pharaoh|sinuses are 100% pyramid dust|ancient curse overkill!",
    "NO NOT THE SAND CURSE!!|keep that pharaoh away!|I hate sand {player}!!|oil AND poison?! drop it!|don't curse my bloodline!|Egypt wasn't in the forecast",
    "pharaoh curse sitting in hand|no Egyptian sand please|ancient sorcery spotted|oil + poison double whammy|hieroglyphics screaming at me|don't pair with a matchstick"
  );
  addC("tap_water",
    "hydration check mid-brawl|raw sink water?! unhinged|curing poison with hose water|at least stay hydrated|4 hp from a bathroom tap|refreshing I guess?|fluoride buff active|free cure off the faucet",
    "sipping tap water mid-fight?|hydration check incoming|cure poison with sink water?|mild heal hover detected|keep the cuppa clean|tap water? bold",
    "just holding raw tap water|straight from the sink huh|poison cure sitting ready|budget hydration card|bathroom faucet vibes|humble healing cup"
  );
  addC("ice_pack",
    "school nurse tech unlocked|blue gel cures broken ribs!|playground medicine mid-fight|heal AND block? rude|wrapped in wet paper towel|classic primary sick bay|5 hp and 4 blk off frostbite|chilled out too fast",
    "school nurse ice pack huh|ice pack fixes everything|heal AND block hovering|frosty little comfort card|annoying sustain play|cold gel incoming",
    "school nurse ice pack ready|classic sick-bay remedy|heal + blk hybrid in hand|blue gel pack spotted|playground first aid vibes|modest sustain card"
  );
  addC("mystery_kebab",
    "brave 2am garlic sauce gamble|75% tasty, 25% hospital|smells sketchy from here|watch u get poisoned lol|mystery meat energy|garlic sauce dripping on cards|midnight stomach roulette|food poisoning waiting to hit",
    "gambling on a sketchy kebab?|bold stomach choice {player}|praying for that 25% psn|garlic sauce danger hovering|check the meat expiry first|risky heal card!",
    "kebab looks sketchy ngl|2am mystery meat in hand|garlic sauce dripping everywhere|75/25 stomach gamble spotted|risky big heal waiting|hope u packed toilet paper"
  );
  addC("pizza_slice",
    "share a slice {player}!|cold pepperoni hits different|eating mid-brawl is wild|save me the crust!|healing allies too? rude|greasy slice power-up|cheesy sustain right there|delivery arrived in {actName}!",
    "pass a slice over!|eating pizza right in front of me?|don't heal your buddy too!|pepperoni hover distracts me|block AND heal slice|saving crust for later?",
    "cold pizza slice in hand|looks good ngl|team-snack card spotted|greasy cardboard sustain|pepperoni vibes mid-fight|don't drop cheese on the deck"
  );
  addC("taser",
    "BZZZT!! MY NERVES!!|STOP TASING ME!!|skeleton lit up yellow!|50,000 volts wasn't in my contract|hair turned into a triangle!|can't feel my legs|free defibrillator (ow)|unlicensed zapper!",
    "hey no tasing!|not the spicy zapper!|don't make me skip my turn!|prongs too close {player}!|50,000 volts hovering|keep that voltage tucked",
    "put that taser away!|no zapping allowed|50,000 volts sitting in hand|stun threat spotted|hate getting tased bro|electric hazard on deck"
  );
  addC("poison",
    "looks like 2007 Mountain Dew|mystery sludge straight to the chest|my stomach's making dial-up noises|definitely not FDA approved|immune system just clocked out|ew what IS in that vial?!|3 stacks of regret|green goo incoming!",
    "don't splash that vial on me!|looks toxic as hell|my stomach can't take sludge|poison hover detected|keep that cork shut!|green goo panic",
    "what even IS in that vial?|don't splash green sludge|definitely not TGA approved|poison stacker in hand|looks like forgotten shaker milk|toxic card spotted"
  );
  addC("smoke_grenade",
    "cough cough my asthma!|vape-nation smoke bomb|rushing B in {actName}?!|can't see my own intent|hotboxed the entire arena|tactical smoke AND draw|ninja vanish wannabe|wheezing in grey mist",
    "don't pop smoke, asthma!|tactical smoke in {actName}?|blk AND draw is rude|don't hotbox the room|grey canister hovering|keep the pin in bro",
    "smoke grenade ready|don't hotbox {actName}|ninja smoke vibes|blk + card draw in hand|tactical utility spotted|pin looks loose"
  );
  addC("rocket_launcher",
    "WHO FIRES AN RPG POINT BLANK?!|my eyebrows migrated postcodes|anti-tank ordnance in {actName}?!|literal crater where I stood|insurance company just fainted|crispy beyond repair!|KABOOM overkill!!|no RPGs inside!!",
    "PUT THE BAZOOKA DOWN!!|DO NOT FIRE THAT {player}!!|HP bar isn't explosion-proof!|stop aiming that RPG!|3-nrg war crime hovering!|abort!! rocket alert!!",
    "brought an RPG to {actName}?!|anti-tank weapon casually in hand|not street-legal ordnance|rocket launcher dread spotted|one big boom waiting to drop|overkill energy"
  );
  addC("shield",
    "hiding behind plank wood huh|medieval street fighting|basic shield energy|7 block turtle mode|oak planks in {actName}|classic defense play|fine hide behind your wood|boring smart block",
    "blocking up like a coward?|hiding behind a little shield|7 blk? cute|going turtle mode huh|basic wooden defense hover|cowardly block check",
    "wooden shield in hand|LARPing in {actName} huh|classic 7-blk card|solid basic defense|nothing fancy just wood|shield ready"
  );
  addC("bandaids",
    "expired since 2009|barely sticky anymore|patchwork HP bar|5 hp off rusty tin|school-trip first aid|peeling at the edges|band-aid won't stop my next swing|mild sustain spam",
    "those band-aids are expired|healing up huh|5 hp won't save u!|peeling sticky strips hover|tiny patch-job incoming|still swinging next turn",
    "expired band-aids on deck|2004 first-aid tin vibes|modest 5-hp heal ready|sticky side is dead|humble heal card|patchwork sustain"
  );
  addC("toilet_paper",
    "mummy cosplay mid-brawl|2020 panic-buying energy|waste of good 3-ply|wrapping bruises in paper?!|hand-sized heal is unfair!|Coles aisle empty because of u|soft quilted sustain|weirdest heal ever",
    "wrapping up in TP?|mummy strats incoming?|big hand makes that busted!|stop hoarding 3-ply!|2020 flashback hover|quilted sustain alert",
    "bulk toilet paper in hand|2020 panic-buyer energy|3-ply healing strats|hand-scaling heal spotted|why pack loo roll to a fight?|quilted menace"
  );
  addC("giveteam_toilet_paper_pack",
    "Costco-sized TP healing!|whole squad wrapped like mummies|cleared the entire paper aisle|team 3-ply sustain!|why 24 rolls mid-brawl?!|party-wide panic-buying!|extra soft team heal|save some rolls for humanity",
    "healing the squad with TP?!|leave some rolls for the store!|bulk pack heal hovering|big hand = giant team heal|2020 squad vibes|don't drop that pack!",
    "whole family pack of TP?!|24-roll mega pack in pocket|Costco healing ready|party sustain threat spotted|excessive 3-ply hoarding|giant paper pack"
  );
  addC("lunchbox",
    "recess bandit energy|snack break mid-brawl?|hope it's soggy ham|stole someone's lunchbox!|7 hp out of a plastic tub|muesli-bar sustain|classic primary school heist|did u wash your hands?",
    "stealing lunch mid-fight?|hope {ally} steals it lol|snacking mid-brawl is rude|plastic lunchbox hover|recess heal incoming|watch out for lunch thieves",
    "whose lunchbox is that?|is there a sandwich inside?|recess thief energy|7-hp lunch gamble in hand|soggy ham vibes|snack card ready"
  );
  addC("giveteammate_heal_potion",
    "pocket medic detected!|no healing your friends!|glowing red juice sharing|Minecraft potion mid-fight!|stop topping off HP bars|support carry alert|splash potion vibes|cheat-healing the squad",
    "healing your buddy huh|no pocket healers allowed!|glowing potion hover|support card spotted|keep that cork on|stop undoing my work!",
    "brought a Minecraft potion|glowing red juice to share|pocket-medic card in hand|squad healer alert|support energy spotted|9-hp friend heal ready"
  );
  addC("ultra_comfy_bed",
    "literally napped mid-fight!|wake up coward!|snoring in {actName} is insane|memory-foam time-out|12 hp AND a snooze|tucked in mid-brawl!|don't put ME in that bed!|bold sleeping mid-swing",
    "don't take a nap right now!|putting ME in that bed?|12 hp AND a stun?!|king-size hover detected|bold sleep strat {player}|keep the mattress folded!",
    "packed a whole mattress?!|king-size memory foam in deck|power-nap heal in hand|12-hp stun trade spotted|sleepover energy in {actName}|suspiciously cozy card"
  );
  addC("british_tea",
    "pinky up innit?|got a loicence for that tea?|cuppa mid-brawl is wild|Earl Grey embarrassment!|slightly posh sustain|crumpet energy in {actName}|7 hp and public cringe|proper steep right there",
    "pinky up innit?|don't sip tea in front of me|get embarrassed over a cuppa|crumpet hover detected|draw + heal + cringe|lukewarm tea incoming",
    "got a cuppa in hand {player}?|British tea mid-fight is wild|pinky-out energy spotted|tea heal ready|cringe-buff fuel for drunkards|spot of Earl Grey"
  );
  addC("tape",
    "duct-taped two cards together!|illegal hardware fusion!|super-taping mid-combat!|patch-job card crafting|against every tabletop law|Bunnings engineering mid-brawl|permanent +1? rude!|stop gluing your deck!",
    "no duct taping cards!|stop upgrading mid-fight!|put the silver roll down!|I see that matching pair!|illegal fusion hovering|don't make a +1 monster!",
    "brought duct tape to craft|duct tape fixes terrible decks|card-fusion tool in hand|hope u don't have a pair|silver tape menace spotted|permanent scaling alert"
  );
  addC("drink",
    "chugged expired battery acid!|heart rate looks illegal|enjoy the poison crash|radiator fluid for nrg!|kidneys just screamed|expired before I was born|glowing neon caffeine|3-nrg crash coming next turn!",
    "don't drink that sludge!|it's literally glowing|2 self-dmg for nrg lol|battery-acid hover detected|crash next turn is brutal|heart palpitation alert",
    "expired in 2014 {player}|battery acid in a can|0-cost panic caffeine|poison-for-nrg trade spotted|heart filing a complaint|neon energy drink"
  );
  addC("giveteammate_energy_drink",
    "caffeine smuggling in progress!|stop buffing {ally}!|squad heart rate hitting 240|sharing contraband juice|next-turn turbo incoming|passing jitter-juice!|energy mule detected|hyperactive co-op vibes",
    "passing caffeine to {ally}?|stop juicing your teammate!|0-cost energy share hover|next-turn turbo threat|keep that can closed|squad speed boost alert",
    "sharing energy drinks huh|passing pure caffeine|squad jitter juice in hand|0-cost support spotted|next-turn combo fuel|turbo team card"
  );
  addC("vodka",
    "drinking on the job?!|bottom-shelf plastic ethanol|smells like paint thinner|drunk AND annoyed!|6 blk off warm spirits|pre-gaming mid-combat|liquid courage in {actName}|no breathalyzer in sight",
    "eyeing the cheap vodka huh|don't drink and fight!|great, drunk AND annoyed|bottom-shelf hover detected|6 blk + scaling atk|skip the warm ethanol!",
    "cheap vodka ready in hand|fighting or pre-gaming?|plastic-bottle spirits spotted|annoyed-scaling fuel|smells like ethanol from here|liquid rage card"
  );
  addC("giveteam_6pack_vodka",
    "whole 6-pack mid-fight?!|pass one over here!|squad pre-gaming in {actName}|zero breathalyzers in sight|six bottles of chaos|team annoyed scaling!|rowdy party energy|save liver capacity!",
    "sharing a whole 6-pack?!|pass one over here!|whole squad getting annoyed!|party-buff hover detected|too many spirits at once|6-pack chaos incoming!",
    "whole 6-pack of vodka?!|six bottles?! u good bro?|squad pre-game ready|massive annoyed scaling|plastic-wrapped chaos|Friday night energy"
  );
  addC("fake_employee_id",
    "who is John Smithon?!|crayon signature laminated!|printed at Officeworks huh|u don't even work here!|fraudulent 8 le coin!|security check on that badge|5 blk from fake lanyard|corporate cosplay card",
    "know that's a fake badge|u don't even work here|fake ID giving 8$?! scam|crooked lamination hover|don't flash that lanyard!|Officeworks fraud incoming",
    "badge says John Smithon|printed at Officeworks huh|fake employee ID in hand|free coin + blk fraud|crayon signature spotted|not on any roster"
  );
  addC("fake_bill",
    "ooh crisp $100... wait|face on the bill is winking!|ink feels slightly damp|surely legit right?!|Monopoly money vibes|spending this on kebabs later|counterfeit cash check!|free turn counting money!",
    "ooh crisp $100?!|lemme check the watermark|if fake I'm hitting 2X!|sketchy bill hovering|damp Epson ink vibes|don't scam me with paper!",
    "looks kinda fake {player}|ink still wet on that $100|counterfeit cash spotted|2X rage trap waiting|Monopoly money in hand|sketchy banknote alert"
  );
  addC("wallet",
    "is that MY wallet?!|rifling through pockets|finding loose receipts huh|check for Flybuys points!|common draw = annoyed rage|stolen leather goods|pickpocket evidence!|keep your hands outta wallets",
    "put that stolen wallet away|anything good inside?|hope u draw a common|empty receipt hover|annoyed coin-flip card|keep your fingers home!",
    "wait whose wallet is that?!|casually holding stolen leather|draw-and-rage card in hand|Flybuys check ready|sticky-fingers evidence|sketchy wallet spotted"
  );
  addC("hot_potato",
    "HOT HOT HOT!!|MY HANDS ARE BURNING!!|starch-based arson!|why is it 900 degrees?!|DON'T PASS ME THAT|baked in a nuclear microwave|burnt fingertips incoming|juggling fiery produce!",
    "DON'T PASS THAT TO ME!!|keep your burning spud!|let it roast your hand!|NO CATCH! NO CATCH!|hot potato hovering danger|crispy fingers alert!",
    "hands burning yet {player}?|keep that hot potato!|smells like scorched fingers|retain-burn hazard in hand|don't toss that over here|spicy carb threat"
  );
  addC("snatch",
    "MY POCKETS! HANDS OFF!|swiper STOP swiping!|give my stuff back!|sticky fingers detected!|pickpocket robbery in {actName}|stealing cards mid-brawl!|don't check my apron!|reverse mugging right here!",
    "keep hands off my pockets!|bet your snatch misses lol|don't steal my loot!|pickpocket hover alert|hands to yourself {player}|zipping pockets shut!",
    "hands out of my pockets!|swiper no swiping|pickpocket card in hand|watching your fingers closely|snatch threat spotted|hide my spare cards"
  );
  addC("onion",
    "MY EYES ARE BURNING|onions are breeding!|stop throwing produce!|Shrek deck confirmed!|WHY DID IT MULTIPLY?!|crying in {actName} rn|raw veggie assault|who packs loose onions?!",
    "no not the onions!|don't make me cry!|don't duplicate another one!|raw produce hovering|eye-watering threat!|keep veggies tucked!",
    "carrying raw onions?!|eyes already watering|Shrek deck spotted|35% mitosis produce|loose veggie menace|why smell like a pantry?"
  );
  addC("sunscreen",
    "mid-fight skincare routine|SPF 50 against cringe!|zinc cream warpaint|washed off poison AND shame|UV index safety check|slip slop slap mid-brawl|cures everything apparently|smelling like coconut",
    "mid-fight skincare?|sunscreen right now?|cures poison AND hits me!|SPF 50 hover detected|zinc cream incoming|no more embarrassment huh",
    "remembered sunscreen!|SPF 50 anti-cringe card|slip slop slap ready|poison cleanse + dmg|zinc nose stripe vibes|skincare meta spotted"
  );
  addC("oilrina",
    "gross why am I glistening?!|turned into a sliding hazard|no matches please!|extra-virgin canola coat|squeaking like wet shoes|deep-fryer prep in {actName}!|taking +2 per hit now!|get me a towel!!",
    "don't pour oil on me!|just showered please!|don't grease me up!|flammable dread hovering|oil bottle too close!|keep that canola capped!",
    "why a bottle of oil?!|stay away with that oil!|cooking oil in a brawl|slippery debuff ready|matchstick combo alert|greasy threat in hand"
  );
  addC("bald",
    "MY CORNEAS!!|SO SHINY IT BURNS!!|specular reflection crit!|wear a beanie!!|blinding glare in {actName}!|free laser stun off a scalp|eyes turned to ash|albedo of a supernova!",
    "eyes already hurting!|don't blind me with that dome!|put a beanie on!|specular glare hovering|sun-tier forehead threat|keep that hat ON!",
    "bald head blinding from here|put a hat on that card|shiny dome safety hazard|glare-stun waiting in hand|sunlight weaponized|my retinas tremble"
  );
  addC("impersonate",
    "copycat!! no cloning!|Ctrl+C mid-fight is cheating|identity theft isn't a joke!|why are there two of that?!|photocopying weapons!|mirror-mask sorcery|copyright strike incoming|no duplicating rares!",
    "don't clone your best card!|put the mirror mask down!|what's getting copied?!|creepy mask hovering|no rare duplication!|copyright alarm!",
    "that mirror mask is creepy|no cloning cards {player}!|identity theft card spotted|combo multiplier in hand|don't photocopy a nuke|double-trouble waiting"
  );
  addC("owner_10s",
    "THERE IS NOTHING I CAN DO...|SENT NAPOLEON INTO {actName}?!|1812 artillery charge!|French history in 2026!|vive l'empereur? NO STOP|didn't even invade Russia!|horse cavalry mid-brawl!|Waterloo energy right there!",
    "NO NOT NAPOLEON!!|keep France off my HP!|there is nothing I can do...|imperial cavalry hovering|don't summon Bonaparte!|2-nrg history nuke!",
    "is that Napoleon Bonaparte?!|French military history in hand|there is nothing I can do...|emperor riding a horse in {actName}|aoe + blk nuke spotted|Waterloo flashbacks"
  );
  addC("polycule",
    "JUMPED BY FIVE MEMES!!|Freddy Fazbear elbow drop!|5 hits is uncalled for!|2014 YouTube wombo combo|why is Baldi slapping me?!|Lenin AND the Beatles?!|whole Discord server jumped me|five copyright strikes at once!",
    "DON'T CALL THE SQUAD!!|NOT FREDDY AND BALDI!!|5 hits?! please no!|multi-hit jumping hovering|oil bonus nightmare!|five memes aiming at me!",
    "why is Freddy Fazbear there?!|whole squad card in hand|Baldi and the Beatles spotted|5-hit jumping waiting|multi-hit synergy alert|2014 fever dream card"
  );
  addC("vc_killer",
    "killed the entire vibe...|awkward silence hurts worse|air got 40% heavier|kinda wanna go home now|posted cringe in {actName}|crickets chirping loud|mood evaporated instantly|even my intent feels sad",
    "don't kill the vibe!|not the awkward silence dog!|I might actually dip!|mood-killer hover dread|no cringe dog please|vibe check panic",
    "vibe killer dog in hand|don't ruin the mood!|staring straight into my soul|awkward silence card spotted|low-hp flee trigger!|depressing dog energy"
  );
  addC("bunnings_snag",
    "save one with onions under!|glowing hardware sausage!|sausage lightning power?!|electrocuted by a snag!|peak Aussie buff right there|if onions on top I riot|Saturday BBQ energy!|every heal zaps me now!",
    "save me a bite of that snag|onions underneath or top?|healing-zap power hovering|sausage lightning incoming|Saturday morning buff|don't burn the bread!",
    "yo is that a Bunnings snag?|smell the grilled onions|sausage sizzle in hand|heal-zap power spotted|peak Aussie energy|onions underneath law!"
  );
  addC("tinfoil_hat",
    "shiny hat, still swinging|Dr. Conspiracy logged in|5G stun immunity?!|kitchen foil armor!|free block from alfoil!|crinkly skull protection|stop blocking my debuffs!|tin-hat energy maxed",
    "putting on conspiracy foil?|immune to stun now?|alfoil block hovering|keep the foil in the drawer|stop nullifying my moves!|shiny cone alert",
    "tinfoil hat in hand|wifi isn't reading your deck|aluminium armor ready|stun/cringe immunity spotted|conspiracy deck confirmed|crinkly power card"
  );
  addC("pyramid_scheme",
    "not joining your downline!|ACCC is on line 1!|monetizing hitting my face!|sounds like a trapezoid!|no I won't be my own boss|scaling atk AND cash?!|MLM pitch mid-brawl!|shut down this scam!",
    "don't recruit me {player}!|no MLM pitches in {actName}|attack scaling + cash hover|keep your funnel chart|don't monetize my bruises|LinkedIn scammer alert!",
    "holding a whole MLM pitch|not joining your pyramid scheme|passive-income violence ready|scaling power card spotted|trapezoid business vibes|ACCC notified"
  );
  addC("bribe",
    "cash? wait OW!|paid me AND hit me?!|mixed signals (keeping cash)|15$? respectable in 2026|pleasure doing shady biz|bribed into a concussion|economy is rough ok|stunned by loose notes",
    "how much cash we talking?|15$ is tempting ngl|don't stun me with cash|check your wallet first|shady payout hovering|let's negotiate first!",
    "is that 15 le coin ready?|bribery in THIS economy?|cash-stun card in hand|tell me more about that 15$|shady deal spotted|watch out if broke"
  );
  addC("clown_makeup",
    "honk honk certified circus|fearless cringe commitment|put the wig on mid-fight!|free draw for dignity loss|8 blk + 2 annoyed + nose|full Joker arc in {actName}|bold greasepaint play|honking through the pain",
    "do it clown, put it on|honk honk embarrass yourself|free draw for cringe huh|red nose hovering|drunkard bait detected|circus arc incoming!",
    "clown kit ready in hand|circus headliner vibes|greasepaint on deck|embarrass-for-draw card|honk honk energy|brave self-roast card"
  );
  addC("shopping_cart",
    "MY ANKLES!!|cleanup on aisle me!|wobbly front wheel screech!|Coles express to my shins!|block AND shins destroyed|who left that trolley loose?!|drifted around the corner!|trolley bay violence!",
    "WATCH MY SHINS!!|don't aim that trolley here!|my block! my ankles!|wobbly wheel dread!|2-nrg trolley hovering!|park that cart back!",
    "watch that Coles trolley|runaway cart in hand|one wheel definitely screams|aoe block-stripper spotted|steel basket menace|trolley-return violation"
  );
  addC("fire_extinguisher",
    "cold CO2 foam in my eyes!|OH&S violation to the face|washed off oil AND dignity|foam-stunned? rude!|workplace safety weaponized|can't breathe in white mist|cleanly extinguished|stole that off the wall!",
    "don't spray foam over here!|safety inspection huh?|washing off your cringe?|CO2 nozzle hovering|cleanse + blk play|hope I'm not oiled!",
    "stole a fire extinguisher?|OH&S weaponized in hand|foam-stun threat if oiled|cleanse + 8 blk ready|red canister spotted|safety first I guess"
  );
  addC("parking_ticket",
    "good citizen paying fines!|council ranger got an assist|shoulda used the 2hr zone|wasted 1 nrg on bureaucracy|city council wins again|receipt of pure pain|still funnier unplayed|fine paid, thanks!",
    "go ahead pay your fine lol|1 nrg for council tax lmao|wasting a turn on paper!|stuck curse hovering|pay up citizen!|council ranger smiles",
    "{player} got a parking ticket|pay your fine citizen!|curse eating your hand slot|2hr zone victim spotted|adult stress card|loose coin drain waiting"
  );
  addC("spam_call",
    "hung up on tech support!|warranty caller is crying|only guy who rings u lol|1 nrg just to decline|robocall defeated!|rude, he wanted to chat|blocked unknown number|telemarketer silenced",
    "hang up on the scammer!|extended warranty calling!|1 nrg to decline a call lmao|buzzing phone hover|answer it coward!|unknown caller mocking u",
    "answer your phone {player}!|warranty is calling|scam call clogging your hand|Microsoft support waiting|annoying ringtone vibes|curse sitting rent-free"
  );
  addC("fighter_jet",
    "WHO BROUGHT A CFA-44?!|ADMM missiles in {actName}?!|THREW THE WHOLE AIRFRAME!!|ears bleeding jet fuel!|Estovakian air support!|30-ton stealth crash!|violates 9 airspace laws|how am I still alive?!",
    "PUT THE 30-TON JET DOWN!!|ABORT! LOCKED ON!!|NOT THE WHOLE PLANE!!|ADMM barrage hovering!|don't hurl a CFA-44!|my HP isn't jet-rated!",
    "IS THAT A CFA-44 JET?!|how does a jet fit in hand?!|defense budget spotted!|air-force nuke waiting|Strigon vibes in {actName}|do NOT clone that jet!"
  );
  addC("pitchfork",
    "watch the three prongs!|underworld garden tool!|stabbed with a literal fork|ouch oiled fork bonus!|farmyard demon vibes|hay-bale weapon in {actName}!|triple-stabbed!|pointy steel straight in!",
    "point those prongs elsewhere!|don't stab me oiled!|sharp garden fork hovering|demon utensil alert|keep that trident lowered|pitchfork danger!",
    "holding a literal pitchfork|underworld farm tool ready|oiled-bonus stabber in hand|three shiny prongs spotted|mob-riot energy|devil's spare cutlery"
  );
  addC("brimmstone",
    "raining lava and oil!!|smells like sulphur & arson|hellfire shower in {actName}!|10 dmg + oil to all?!|boiled in brimmstone vibes|flaming floor tiles!|who ordered magma rain?!|instant deep-fry prep!",
    "not the sulphur shower!|put Brimmstone down!|aoe + oil?! unfair!|magma card hovering|don't grease the room!|hellfire rain incoming!",
    "smells like sulphur here|Brimmstone waiting in hand|aoe oil rain spotted|hellfire setup card|matchstick synergy alert|volcanic menace"
  );
  addC("hellfire_pepper",
    "5 million Scoville!!|mouth AND eyes burning!|Carolina Reaper from Hell!|instant inferno if oiled!|tasted pure regret!|sweating molten lava|annoyed spice buff!|my soul is spicy now!",
    "don't feed me that pepper!|keep that reaper away!|if oiled I'm charcoal!|glowing chili hovering|too spicy for {actName}!|don't ignite me with food!",
    "that pepper is glowing orange|hellfire chili in hand|ignite-combo snack spotted|annoyed + arson fuel|5M Scoville hazard|spicy nuke waiting"
  );
  addC("deal_with_devil",
    "sold 6 hp for cash & nrg!|signed in blood mid-fight|zero self-preservation!|hellish payday loan|2 nrg + 2 draw + 25$?!|fine print is brutal!|devil loves repeat clients|turbo blood contract!",
    "go ahead sign it, lose 6 hp|hell contract hovering|blood-for-power gamble|read clause 666 first!|worth the 6 hp {player}?|0-cost temptation card",
    "glowing devil contract in hand|parchment smells like smoke|0-cost blood-deal spotted|combo-starter from Hell|2 nrg/2 draw threat|signing away HP huh"
  );
  addC("holy_water",
    "splashed blessed sink water|exorcism hydration check|hiss! too pure!|cured poison AND cringe|holy 8 hp + 5 blk!|church faucet tech|sanctified sustain!|sparkling bless buff!",
    "keep blessed water off me!|exorcism spray hovering|cleanse + heal + blk?!|hiss! too holy!|put the flask down!|church-grade sustain!",
    "bottled holy water huh|blessed flask in hand|anti-curse cleanse ready|heal + blk + cure spotted|church sink energy|sparkling aura card"
  );
  addC("smite",
    "MY BLOCK AND EVADE?!|lightning from the ceiling!|bypassed my dodge!!|nervous system fried!|instant block wipe + stun|unfair sky laser!|divine brutality in {actName}|crispy AND stunned!",
    "ignores blk AND evade?!|PUT THE SMITE DOWN!!|sky-lightning dread hovering|no counterplay to smite!|don't zap my dodge away!|storm clouds forming!",
    "DIVINE SMITE IN HAND?!|block & evade both trembling|unblockable stunner spotted|ceiling lightning ready|2-nrg judgment card|heavenly nuke alert"
  );
  addC("rapture",
    "sky opened and deleted HP!|beam AND team heal?!|report to Heaven HR!|golden laser apocalypse!|24 aoe + 10 team heal?!|blinding ascent beam!|evaporated in choir chords|too bright too bright!!",
    "NO NOT THE RAPTURE!!|my {ehpStr} HP can't take it!|clouds parting over me!|3-nrg sky beam hovering!|keep Heaven closed {player}|full-wipe beam alert!",
    "THE RAPTURE IN HAND?!|clouds parting over {actName}|24 aoe + heal nuke spotted|golden doom laser ready|3-nrg end-credits card|divine wipe incoming"
  );

  Object.assign(ENEMY_REACTIONS.cardHoverUnplayable, {
    noEnergy: D("can't even afford {lastCard} ({cost} nrg)!|check your nrg first ({nrg} left)|window-shopping {lastCard} on {nrg} nrg lol|hovering {lastCard} won't mint {cost} nrg!|nice {lastCard} - shame u only got {nrg} nrg"),
    gunSpent: D("already fired that gun this turn!|cooldown says nope {player}|holstered till next turn bro|trigger's spent, end turn|no double-shooting without relic cheese")
  });

  Object.assign(H, {
    gun_blue: D("CHAMBER #{blue} IS GLOWING BLUE!!|PUT THE BLUE SHELL DOWN {player}!!|ONE PULL VAPORIZES {actName}!!|stop hovering that blue chamber!|Chernobyl-tier bullet right there|no blue roulette please!"),
    gun_full: D("ALL 6 CHAMBERS LOADED?!|that's an execution not roulette!|zero empty slots!! drop it!|6/6 loaded?! stop hovering!|guaranteed hit incoming - panic!|unfair cylinder odds!"),
    gun_loaded: D("{b} rounds loaded... bad odds|stop hovering {b} bullets {player}|spin it somewhere else!|please click empty, please click|finger off the trigger!|nervous about {b}/6 loaded"),
    gun_one: D("only 1 round in 6... brave?|five empty chambers, surely clicks|16.6% odds? pull it coward|betting the turn on 1 shell|one bullet gamble hovering|please click empty!"),
    gun_empty: D("0/6 loaded lol pull it coward|click an empty gun, turn bright red|nice steel paperweight {player}|zero bullets in there and u know it|go ahead embarrass yourself|empty-cylinder bluffing!"),
    matchstick_oiled: D("I'M DRIPPING OIL, STEP BACK!!|NOT THE OIL IGNITE!!|don't deep-fry me {player}!!|literally flammable right now!|keep that match 10 metres away!|human BBQ hover alert!"),
    fire_extinguisher_oiled: D("foam-stunning me cuz I'm oily?!|keep CO2 off my oil coat!|dirty oil-foam stun combo!|no fair, slippery means stunned?!|put that red nozzle down!|don't extinguish my turn!"),
    biohazard_poisoned: D("DON'T DOUBLE {epsn} POISON!!|my liver is waving white flags!|double {epsn} psn is a war crime!|stomach already bubbling, stop!|biohazard nuke hovering!|I'm gonna melt into sludge!"),
    crowbar_blocked: D("leave my {eblk} block alone!!|worked hard for {eblk} blk!|one click deletes my whole shield!|step back from my armor!|prybar aimed at {eblk} blk!|no block-shatter please!"),
    baton_stunned: D("hitting a stunned guy for bonus?!|don't bonk me while dizzy!|low blow hitting stunned targets!|rude bonus dmg incoming!|put that baton down!|let me see straight first!"),
    bribe_broke: D("only {bux}$?! can't afford a bribe!|broke bribe = 4 dmg lol|come back with 15$ broke boy|check pockets first ({bux}$)!|no cash no stun {player}|embarrassing bribe hover"),
    snatch_pocket: D("stop eyeing my stolen cards!|hands off my pocket loot!|finders keepers {player}!|my pocket stash stays mine!|don't snatch my cards back!|zipping pocket shut!"),
    vc_killer_lowhp: D("below half hp - don't kill the vibe!|one dog card and I'm dipping!|I'm fragile, no awkward silence!|catching the bus if u click!|don't push my flee button!|low-hp vibe check panic!"),
    tape_ready: D("I SEE THAT MATCHING PAIR!!|put the duct tape down!|stop crafting +1 monsters!|don't fuse those mid-brawl!|illegal hardware upgrade hover!|no permanent scaling please!"),
    stone_lethal: D("don't cash me in for 6$!!|worth more than 6 le coin!|not a driveway-rock bounty kill!|finishing me with gravel?! rude!|spare me the coin-kill!|6$ rock execution alert!"),
    uno_reverse_big: D("don't reverse my best intent!|my big swing into your blk?!|illegal cardboard counter!|put down the reverse card!|worked hard on that roll!|cheesy shield steal hover!")
  });

  Object.assign(B, {
    gun_blue: D("CHAMBER #{blue} IS GLOWING BLUE IN HAND!|oh hell nah glowing blue shell|don't spin that cylinder!|blue bullet sitting ready!|no fair, blue chamber armed!|dread level max at blue shell"),
    gun_full: D("6/6 LOADED?! THAT'S JUST A REGULAR GUN!|all six chambers packed!|not even roulette anymore!|full cylinder dread in {actName}|six rounds ready to delete!|why is it fully packed?!"),
    gun_loaded: D("{b} bullets loaded already?!|{b}/6 full... hate those odds|can we talk without the gun?|packed revolver sitting in hand|stressful amount of brass|keep counting chambers nervously"),
    gun_one: D("only 1 bullet? feeling lucky?|five empty slots, decent odds|1/6 roulette energy|surely it clicks right?|one lonely round in hand|brave single-shell gamble"),
    gun_empty: D("0/6 loaded lol nice paperweight|bluffing with zero bullets|empty gun sitting smug|don't throw that paperweight|zero shells spotted|empty cylinder vibes")
  });

  Object.assign(ENEMY_REACTIONS.tapedCard, {
    mild: D("taped {lastCard} +{tapedPlus} for {dmgStr} dmg?!|put the silver roll down!|+{tapedPlus} {lastCard} hitting {dmgStr}?!|homemade {lastCard} +{tapedPlus} incoming!"),
    crazy: D("{lastCard} +{tapedPlus} doing {dmgStr} dmg?!|illegal in 47 realms ({dmgStr} dmg)!|how many tape rolls made {dmgStr} dmg?!|stop super-taping {lastCard}!!"),
    cosmic: D("{lastCard} +{tapedPlus} FOR {dmgStr} DMG?!|MY .WEBP JUST CRACKED IN HALF!!|{dmgStr} DMG OFF {lastCard}?! CALL ADMIN!!|even the sky flinched at {dmgStr} dmg!")
  });

  const addCombo = (id, importance, test, lines) => {
    CARD_COMBO_REACTIONS.push({ id, importance, test, lines: D(lines) });
  };
  const hHas = (p, id) => Boolean(p && Array.isArray(p.hand) && p.hand.some((c) => c.id === id));
  const hCnt = (p, id) => (p && Array.isArray(p.hand) ? p.hand.filter((c) => c.id === id).length : 0);
  const gArr = (p) => (p && Array.isArray(p.guns) ? p.guns : []);

  addCombo("combo_litgod_slap", 12.2, (p) => p && typeof getPlayerRepTitle === "function" && getPlayerRepTitle(p) === "god." && hHas(p, "slap"), "literal 'god.' holding a 0-cost slap?!|maximum humiliation from 'god.'");
  addCombo("combo_quad_guns", 12.0, (p) => gArr(p).length >= 4, "{gunCount} guns at once?! how many arms?!|floating gun shop in {actName}!");
  addCombo("combo_triple_blue", 11.8, (p) => gArr(p).some((g) => g.hasMag && g.magBlue >= 3), "THREE BLUE BULLETS IN ONE MAG?!|clocking out immediately, triple blue!");
  addCombo("combo_tri_mag", 11.7, (p) => gArr(p).filter((g) => g.hasMag).length >= 3, "three+ mag-fed guns?! walking arms dealer!|nobody needs {gunCount} mag-fed guns!");
  addCombo("combo_dual_mag", 11.6, (p) => gArr(p).filter((g) => g.hasMag).length >= 2, "multiple mag-fed revolvers?!|who let the Gunsmith cook this hard?!");
  addCombo("combo_multi_jet", 11.5, (p) => hCnt(p, "fighter_jet") >= 2, "multiple CFA-44s in one hand?!|brought a whole air force to {actName}!");
  addCombo("combo_double_blue", 11.4, (p) => gArr(p).some((g) => (g.hasMag ? g.magBlue >= 2 : (g.bluePositions || []).length >= 2)), "TWO blue bullets in one gun?!|double blue shells? pick one apocalypse!");
  addCombo("combo_high_caliber", 11.3, (p) => gArr(p).some((g) => (g.bulletDmgTier || 0) >= 1), "high-caliber forge barrel?!|built for superbosses, not me!");
  addCombo("combo_dual_guns", 11.2, (p) => gArr(p).length >= 2, "dual-wielding {gunCount} guns?!|one revolver was already illegal!");
  addCombo("combo_napoleon_jet", 11.1, (p) => hHas(p, "owner_10s") && hHas(p, "fighter_jet"), "Napoleon WITH air support?!|Waterloo goes way different with a CFA-44");
  addCombo("combo_molten_gun", 11.1, (p) => p && hasRelic(p, "molten_trigger") && p.hasGun && p.gunBullets >= 1, "Molten Trigger on a loaded gun?!|oiling {actName} off one trigger pull!");
  addCombo("combo_rapture_jet", 11.0, (p) => hHas(p, "rapture") && hHas(p, "fighter_jet"), "The Rapture AND a CFA-44?!|Heaven's air force just deployed!");
  addCombo("combo_gunslinger_mag", 10.9, (p) => p && p.classId === "gunslinger" && gArr(p).some((g) => g.hasMag), "Quickdraw Gunslinger with a mag?!|30% keep-shell on a {magTotal}-round mag?!");
  addCombo("combo_impersonate_jet", 10.9, (p) => hHas(p, "impersonate") && hHas(p, "fighter_jet"), "do NOT clone the fighter jet!|can't photocopy a 30-ton jet {player}!");
  addCombo("combo_mag_gun", 10.8, (p) => gArr(p).some((g) => g.hasMag), "mag-fed revolver ({magNorm}N/{magBlue}B) spotted!|Gunsmith should be jailed for that!");
  addCombo("combo_warzone", 10.7, (p) => hHas(p, "fighter_jet") && hHas(p, "rocket_launcher"), "a jet AND a bazooka in {actName}?!|who gave {player} a defense budget?!");
  addCombo("combo_jet_blue", 10.6, (p) => hHas(p, "fighter_jet") && p.hasGun && p.gunBluePos > 0 && p.gunBullets > 0, "blue bullet AND a fighter jet?!|pick one apocalypse button {player}!");
  addCombo("combo_triple_aoe", 10.5, (p) => p && Array.isArray(p.hand) && p.hand.filter((c) => CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].aoe).length >= 3, "three screen-wipes in one hand?!|{actName} is about to vaporize!");
  addCombo("combo_grip_mag", 10.4, (p) => gArr(p).some((g) => g.grip && g.hasMag), "grip AND mag conversion?!|funded the Gunsmith's retirement!");
  addCombo("combo_gun_loaded_jet", 10.4, (p) => hHas(p, "fighter_jet") && p.hasGun && p.gunBullets >= 3, "{b} bullets AND a stealth jet?!|overkill much {player}?!");
  addCombo("combo_blue_impersonate", 10.3, (p) => hHas(p, "impersonate") && hHas(p, "gun_ammo_blue"), "do NOT clone the blue bullet!|one blue shell is already a felony!");
  addCombo("combo_multi_nuke", 10.2, (p) => hCnt(p, "rocket_launcher") >= 2 || (hHas(p, "rocket_launcher") && hHas(p, "owner_10s")), "dual-wielding high explosives!|RIP {actName}'s floor!");
  addCombo("combo_slag_oil", 10.2, (p) => p && hasRelic(p, "slag_furnace") && (hHas(p, "oilrina") || hHas(p, "polycule")), "Slag Furnace + oil + multi-hit?!|melting HP bars with forge slag!");
  addCombo("combo_mirror_nuke", 10.1, (p) => hHas(p, "impersonate") && (hHas(p, "rocket_launcher") || hHas(p, "owner_10s") || hHas(p, "curse_of_ra")), "Mirror Mask + rare nuke?!|don't duplicate war crimes {player}!");
  addCombo("combo_adrenaline_nuke", 10.0, (p) => hHas(p, "adrenaline") && (hHas(p, "fighter_jet") || hHas(p, "rocket_launcher") || hHas(p, "rapture")), "adrenaline into a 3-cost nuke?!|juicing up to flatten {actName}!");
  addCombo("combo_napoleon_squad", 9.9, (p) => hHas(p, "owner_10s") && hHas(p, "polycule"), "Napoleon, Freddy, Lenin & Beatles?!|weirdest crossover ever!");
  addCombo("combo_one_punch_slap", 9.9, (p) => p && hasRelic(p, "one_punch") && (hHas(p, "slap") || hHas(p, "pocket_lint")), "One Punch Glove on 0-cost lint/slap?!|10x disrespect incoming!");
  addCombo("combo_angel_rapture", 9.8, (p) => p && hasRelic(p, "angel_wings") && (hHas(p, "rapture") || hHas(p, "smite")), "Angel Wings + Smite/Rapture?!|roleplaying as Heaven's air force!");
  addCombo("combo_taped_monster", 9.8, (p) => p && Array.isArray(p.hand) && p.hand.some((c) => (c.level || 1) >= 6), "{tapedName} taped to +{tapedPlus}?!|90% duct tape by weight!");
  addCombo("combo_bio_ra_poison", 9.7, (p) => hHas(p, "poison") && hHas(p, "curse_of_ra") && hHas(p, "biohazard"), "vial + Ra + biohazard?!|brewing super-plague in {actName}!");
  addCombo("combo_gun_loaded_rocket", 9.7, (p) => hHas(p, "rocket_launcher") && p.hasGun && p.gunBullets >= 3, "packed revolver AND rocket launcher?!|straight-to-DVD action villain!");
  addCombo("combo_speedloader_packed", 9.6, (p) => p && hasRelic(p, "speedloader") && p.hasGun && p.gunBullets >= 4, "Speedloader on a {b}/6 gun?!|free turn-one execution!");
  addCombo("combo_ammo_depot", 9.6, (p) => hHas(p, "gun_ammo") && hHas(p, "gun_ammo_blue"), "normal AND blue bullets in hand?!|whole ammo depot in {actName}!");
  addCombo("combo_ra_ignite", 9.5, (p) => hHas(p, "curse_of_ra") && hHas(p, "matchstick"), "pharaoh oil + matchstick?!|ancient Egyptian arson!");
  addCombo("combo_ra_bio", 9.4, (p) => hHas(p, "curse_of_ra") && hHas(p, "biohazard"), "Curse of Ra + biohazard?!|6 stacks of pharaoh poison!");
  addCombo("combo_pitchfork_brimm", 9.4, (p) => p && hasRelic(p, "devils_pitchfork") && (hHas(p, "brimmstone") || hHas(p, "hellfire_pepper")), "Devil's Pitchfork + Brimmstone?!|splash damage hell BBQ!");
  addCombo("combo_hell_heaven", 9.3, (p) => (hHas(p, "brimmstone") || hHas(p, "deal_with_devil")) && (hHas(p, "smite") || hHas(p, "rapture")), "Brimmstone AND Smite/Rapture?!|Heaven and Hell teamed up on me!");
  addCombo("combo_double_ammo", 9.3, (p) => hCnt(p, "gun_ammo") + hCnt(p, "gun_ammo_blue") >= 2, "hoarding ammo cards in hand!|that cylinder is about to overflow!");
  addCombo("combo_hell_credit_deal", 9.2, (p) => p && hasRelic(p, "hell_credit") && hHas(p, "deal_with_devil"), "Hell Credit + Deal with Devil?!|maxing underworld APR mid-fight!");
  addCombo("combo_tax_devil_pyr", 9.2, (p) => hHas(p, "deal_with_devil") && (hHas(p, "pyramid_scheme") || hHas(p, "tax_evasion")), "devil deals, MLM & tax fraud?!|speedrunning Hell's boardroom!");
  addCombo("combo_ignite", 9.2, (p) => hHas(p, "oilrina") && hHas(p, "matchstick"), "do NOT oil and ignite me!|literal arson in {actName}!");
  addCombo("combo_greasy_skillet", 9.1, (p) => p && hasRelic(p, "greasy_pan") && (hHas(p, "oilrina") || hHas(p, "curse_of_ra")), "Greasy Pan + oil in hand?!|not trying to be a hashbrown!");
  addCombo("combo_pepper_brimm", 9.1, (p) => hHas(p, "brimmstone") && (hHas(p, "hellfire_pepper") || hHas(p, "pitchfork")), "Brimmstone + Hellfire/Pitchfork?!|underworld BBQ combo!");
  addCombo("combo_smite_crowbar", 9.0, (p) => hHas(p, "smite") && hHas(p, "crowbar"), "Smite AND crowbar?!|deleting block twice over!");
  addCombo("combo_toxic_bio", 9.0, (p) => p && hasRelic(p, "toxic_barrel") && hHas(p, "biohazard"), "Leaky Battery + biohazard?!|radioactive poison flood!");
  addCombo("combo_pepper_oil", 8.9, (p) => hHas(p, "hellfire_pepper") && hHas(p, "oilrina"), "oil + 5M Scoville pepper?!|spicy deep-fry incoming!");
  addCombo("combo_bio", 8.9, (p) => hHas(p, "poison") && hHas(p, "biohazard"), "poison + biohazard?!|war-crime potion brewing!");
  addCombo("combo_knuckles_poly", 8.9, (p) => p && hasRelic(p, "brass_knuckles") && hHas(p, "polycule"), "Brass Knuckles on The Squad?!|+10 free bonus dmg across 5 hits!");
  addCombo("combo_drunk_clown_vodka", 8.8, (p) => p && p.classId === "drunkard" && hHas(p, "clown_makeup") && (hHas(p, "vodka") || hHas(p, "giveteam_6pack_vodka")), "Drunkard + clown kit + vodka?!|Liquid Courage +3 atk incoming!");
  addCombo("combo_coldbrew_zeros", 8.8, (p) => p && hasRelic(p, "infinite_coffee") && Array.isArray(p.hand) && p.hand.filter((c) => c.id !== "gun" && getEffectiveCardCost(p, c) === 0).length >= 2, "Cold Brew + 0-cost spam?!|going infinite in {actName}!");
  addCombo("combo_gremlin_chaos", 8.7, (p) => p && p.classId === "gremlin" && hHas(p, "hot_potato") && (hHas(p, "drink") || hHas(p, "adrenaline")), "Gremlin burning self for free zaps!|stop hurting yourself to hurt me!");
  addCombo("combo_gun_empty_ammo", 8.7, (p) => p && p.hasGun && p.gunBullets === 0 && (hHas(p, "gun_ammo") || hHas(p, "gun_ammo_blue")), "mocked the 0/6 gun... has ammo!|do NOT reload that thing!");
  addCombo("combo_scammer_bounty", 8.6, (p) => p && p.classId === "scammer" && (hHas(p, "oilrina") || hHas(p, "taser") || hHas(p, "poison")) && (hHas(p, "tax_evasion") || hHas(p, "fake_employee_id")), "Scammer printing coin off debuffs!|status + fraud hustle!");
  addCombo("combo_smite_baton", 8.6, (p) => hHas(p, "smite") && hHas(p, "baton"), "heavenly stun into baton?!|divine police brutality!");
  addCombo("combo_aussie", 8.6, (p) => hHas(p, "shopping_cart") && hHas(p, "bunnings_snag"), "Coles trolley AND Bunnings snag!|peak Aussie Saturday loadout!");
  addCombo("combo_clown_gun", 8.6, (p) => hHas(p, "clown_makeup") && hHas(p, "gun"), "clown with a revolver?!|honk honk BANG energy!");
  addCombo("combo_oil_taser_baton", 8.5, (p) => hHas(p, "oilrina") && hHas(p, "taser") && hHas(p, "baton"), "oil + taser + baton?!|running a stun-lock torture room!");
  addCombo("combo_halo_clown", 8.5, (p) => p && hasRelic(p, "halo_ring") && hHas(p, "clown_makeup"), "Plastic Halo blocking clown cringe?!|saintly clown cheese!");
  addCombo("combo_pyramid_multi", 8.5, (p) => hHas(p, "pyramid_scheme") && (hHas(p, "polycule") || hHas(p, "card_trick")), "MLM + multi-hit?!|printing le coin off my face!");
  addCombo("combo_snag_holy", 8.4, (p) => hHas(p, "bunnings_snag") && hHas(p, "holy_water"), "sacred Bunnings snag combo!|healing, cleansing, and zapping!");
  addCombo("combo_snag_heal_loop", 8.4, (p) => hHas(p, "bunnings_snag") && Array.isArray(p.hand) && p.hand.filter((c) => CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].heal && c.id !== "bunnings_snag").length >= 2, "Bunnings snag + pharmacy of heals?!|sausage lightning nonstop!");
  addCombo("combo_aussie_picnic", 8.4, (p) => hHas(p, "bunnings_snag") && hHas(p, "slipper") && hHas(p, "sunscreen"), "snag, thong, and sunscreen!|peak Aussie summer loadout!");
  addCombo("combo_ra_extinguish", 8.4, (p) => hHas(p, "curse_of_ra") && hHas(p, "fire_extinguisher"), "pharaoh oil + foam stun?!|inventing new war crimes!");
  addCombo("combo_voodoo_poison", 8.4, (p) => p && hasRelic(p, "voodoo_doll") && (hHas(p, "poison") || hHas(p, "curse_of_ra")), "Voodoo Doll + poison?!|creepy pin-splash combo!");
  addCombo("combo_devil_vodka", 8.3, (p) => hHas(p, "deal_with_devil") && (hHas(p, "vodka") || hHas(p, "giveteam_6pack_vodka")), "devil pact + cheap vodka?!|peak 2am decision making!");
  addCombo("combo_booze", 8.3, (p) => hHas(p, "vodka") && hHas(p, "giveteam_6pack_vodka"), "seven bottles of vodka in hand!|speedrunning liver failure!");
  addCombo("combo_double_snatch", 8.2, (p) => hCnt(p, "snatch") >= 2, "two snatch cards in hand!|sewing my pockets shut!");
  addCombo("combo_tinfoil_debuff", 8.2, (p) => hHas(p, "tinfoil_hat") && (hHas(p, "ultra_comfy_bed") || hHas(p, "flashbang") || hHas(p, "trash_lid") || hHas(p, "british_tea")), "tinfoil hat dodging own debuffs!|conspiracy big-brain strat!");
  addCombo("combo_drunk_debuff", 8.2, (p) => p && p.classId === "drunkard" && (hHas(p, "clown_makeup") || hHas(p, "trash_lid") || hHas(p, "british_tea") || hHas(p, "flashbang")), "Drunkard stacking cringe for +3 atk!|don't let {player} get embarrassed!");
  addCombo("combo_piggy_fortress", 8.2, (p) => p && hasRelic(p, "piggy_bank") && (p.block || 0) >= 15, "{blk} blk protecting that piggy bank!|blocking my +25$ denial!");
  addCombo("combo_stimulants", 8.1, (p) => hHas(p, "adrenaline") && hHas(p, "drink"), "adrenaline AND expired energy drink?!|heart hitting 300 BPM!");
  addCombo("combo_no_gun_rich", 8.1, (p) => p && !p.hasGun && (p.bux || 0) >= 150, "{buxStr}$ le coin and zero guns?!|pacifist billionaire build!");
  addCombo("combo_crime", 8.1, (p) => hHas(p, "tax_evasion") && hHas(p, "fake_bill"), "counterfeit cash AND tax evasion!|calling the feds right now!");
  addCombo("combo_power_stack", 8.0, (p) => p && Array.isArray(p.hand) && p.hand.filter((c) => CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].power).length >= 2, "multiple powers in one hand!|building an RPG skill tree mid-fight!");
  addCombo("combo_rich_bribe", 8.0, (p) => hHas(p, "bribe") && (p.bux || 0) >= 150, "has {buxStr}$ and still offers 15$ bribes?!|cheapskate {player}!");
  addCombo("combo_holy_kebab", 7.9, (p) => hHas(p, "holy_water") && hHas(p, "mystery_kebab"), "blessing a 2am kebab with holy water!|smart food-poisoning prep!");
  addCombo("combo_ammo_no_gun", 7.9, (p) => p && !p.hasGun && (hHas(p, "gun_ammo") || hHas(p, "gun_ammo_blue")), "holding loose bullets with no gun!|gonna flick that brass at me?!");
  addCombo("combo_fraud", 7.9, (p) => hHas(p, "fake_employee_id") && hHas(p, "tax_evasion"), "fake ID AND tax evasion?!|corporate fraud speedrun!");
  addCombo("combo_mlm_fraud", 7.9, (p) => hHas(p, "pyramid_scheme") && (hHas(p, "tax_evasion") || hHas(p, "fake_employee_id")), "MLM AND tax fraud?!|whole LinkedIn scammer in hand!");
  addCombo("combo_bribe_fake", 7.9, (p) => hHas(p, "bribe") && hHas(p, "fake_bill"), "bribing with fake $100s?!|Monopoly money bribe!");
  addCombo("combo_stun_baton", 7.9, (p) => hHas(p, "baton") && (hHas(p, "taser") || hHas(p, "flashbang") || hHas(p, "bald")), "stun into baton combo!|excessive force {player}!");
  addCombo("combo_sleep_caffeine", 7.8, (p) => hHas(p, "ultra_comfy_bed") && (hHas(p, "adrenaline") || hHas(p, "drink")), "comfy bed AND stimulants?!|napping on 400mg caffeine!");
  addCombo("combo_wallet_bribe", 7.8, (p) => hHas(p, "wallet") && hHas(p, "bribe"), "bribing me with my own wallet?!|pure audacity {player}!");
  addCombo("combo_taser_police", 7.8, (p) => hHas(p, "taser") && hHas(p, "baton") && hHas(p, "fake_employee_id"), "cosplaying as a whole mall cop!|stop impersonating security!");
  addCombo("combo_crowbar_trolley", 7.8, (p) => hHas(p, "crowbar") && hHas(p, "shopping_cart"), "crowbar AND trolley?!|RIP my block bar!");
  addCombo("combo_triple_curse", 7.8, (p) => hCnt(p, "parking_ticket") + hCnt(p, "spam_call") + hCnt(p, "hot_potato") >= 3, "hand is pure curses & spuds!|bricked by adult stress!");
  addCombo("combo_snatch_copy", 7.7, (p) => hHas(p, "snatch") && hHas(p, "impersonate"), "stealing AND cloning cards?!|IP theft {player}!");
  addCombo("combo_thief", 7.7, (p) => hHas(p, "snatch") && hHas(p, "wallet"), "stolen wallet AND snatch!|professional pickpocket!");
  addCombo("combo_brick_slipper", 7.7, (p) => hHas(p, "brick") && hHas(p, "slipper"), "brick AND boomerang thong!|head-trauma loadout!");
  addCombo("combo_oil_extinguish", 7.6, (p) => hHas(p, "oilrina") && hHas(p, "fire_extinguisher"), "oil + foam stun?!|slippery AND concussed!");
  addCombo("combo_blind_duo", 7.6, (p) => hHas(p, "flashbang") && hHas(p, "bald"), "flashbang AND very bald?!|welding goggles needed!");
  addCombo("combo_oil_multi", 7.6, (p) => hHas(p, "oilrina") && hHas(p, "polycule"), "oil me then 5-hit jump?!|5x oil bonus is unfair!");
  addCombo("combo_british_fraud", 7.6, (p) => hHas(p, "british_tea") && hHas(p, "tax_evasion"), "tea AND tax evasion?!|Boston Harbour remix!");
  addCombo("combo_smoke_flash", 7.5, (p) => hHas(p, "smoke_grenade") && hHas(p, "flashbang"), "smoke AND flashbang?!|bro thinks this is Dust 2!");
  addCombo("combo_kebab_tp", 7.5, (p) => hHas(p, "mystery_kebab") && (hHas(p, "toilet_paper") || hHas(p, "giveteam_toilet_paper_pack")), "toilet paper ready for that kebab!|smart aftermath planning!");
  addCombo("combo_buffet", 7.5, (p) => hHas(p, "bunnings_snag") && (hHas(p, "pizza_slice") || hHas(p, "mystery_kebab")), "2am mukbang mid-brawl!|whole buffet in hand!");
  addCombo("combo_clown_drunk", 7.5, (p) => hHas(p, "clown_makeup") && (hHas(p, "vodka") || hHas(p, "british_tea")), "drunk clown arc engaged!|honk honk + booze!");
  addCombo("combo_crowbar_punch", 7.5, (p) => hHas(p, "crowbar") && hHas(p, "punch"), "crowbar AND punch?!|block filed for protection!");
  addCombo("combo_all_zero", 7.3, (p) => p && Array.isArray(p.hand) && p.hand.filter((c) => c.id !== "gun" && getEffectiveCardCost(p, c) === 0).length >= 3, "why are all your cards free?!|0-cost deck spammer!");
  addCombo("combo_sticks_stones", 7.0, (p) => hHas(p, "stick") && hHas(p, "stone"), "sticks and stones huh|caveman deck energy!");
  addCombo("combo_onions_hoard", 7.0, (p) => hCnt(p, "onion") >= 2, "hand is just onions!|eyes watering from here!");
  addCombo("combo_slap_punch", 6.2, (p) => hHas(p, "slap") && hHas(p, "punch"), "classic slap-into-punch combo!|pub fisticuffs in {actName}!");

  pushMany(ensureArr(H, "gun_mag"), "no non-chamber mag-fed crimes!");
  pushMany(ensureArr(P, "slap"), "minimal nrg, maximum disrespect");
})();
