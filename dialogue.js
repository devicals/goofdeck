const D = (s) => String(s).split("|").filter(Boolean);

const CARD_IMPORTANCE = {
  fighter_jet: 10, gun_blue: 9.8, gun_full: 9.2, owner_10s: 9, rocket_launcher: 8.5,
  polycule: 8, gun_ammo_blue: 7.8, curse_of_ra: 7.5, shopping_cart: 7.2, gun_loaded: 7,
  giveteam_6pack_vodka: 6.5, biohazard: 6.2, vc_killer: 6, uno_reverse: 5.8, bunnings_snag: 5.5,
  pyramid_scheme: 5.5, tinfoil_hat: 5.2, snatch: 5.2, bribe: 5.2, clown_makeup: 5.2,
  tax_evasion: 5.2, gun_ammo: 5, flashbang: 4.8, hot_potato: 4.6, fake_bill: 4.6,
  ultra_comfy_bed: 4.5, taser: 4.4, oilrina: 4.3, matchstick: 4.3, bald: 4.2,
  smoke_grenade: 4, impersonate: 4, adrenaline: 4, card_trick: 4, fire_extinguisher: 3.8,
  brick: 3.8, slipper: 3.8, crowbar: 3.8, vodka: 3.8, poison: 3.8, drink: 3.6,
  mystery_kebab: 3.5, british_tea: 3.5, tape: 3.5, gun_one: 3.4, onion: 3.3, trash_lid: 3.2,
  fake_employee_id: 3.2, wallet: 3.2, sunscreen: 3.2, pizza_slice: 3, toilet_paper: 3,
  giveteam_toilet_paper_pack: 3, lunchbox: 3, giveteammate_heal_potion: 3,
  giveteammate_energy_drink: 3, gun_empty: 2.8, baton: 2.8, parking_ticket: 2.6,
  spam_call: 2.6, ice_pack: 2.4, tap_water: 2.2, pocket_lint: 2.2, punch: 2, slap: 2,
  shield: 1.8, bandaids: 1.8, stick: 1.6, stone: 1.6
};

const CARD_COMBO_REACTIONS = [
  { id: "combo_multi_jet", importance: 11.2, test: (p) => p.hand.filter((c) => c.id === "fighter_jet").length >= 2, lines: D("WHY DOES {player} HAVE MULTIPLE FIGHTER JETS?!|BRO BROUGHT A WHOLE AIR FORCE SQUADRON|HOW DO TWO CFA-44S EVEN FIT IN YOUR HAND?!") },
  { id: "combo_napoleon_jet", importance: 10.8, test: (p) => p.hand.some((c) => c.id === "owner_10s") && p.hand.some((c) => c.id === "fighter_jet"), lines: D("NAPOLEON WITH AIR SUPPORT?! HISTORY IS COOKED!!|{player} gave napoleon a stealth fighter jet") },
  { id: "combo_impersonate_jet", importance: 10.6, test: (p) => p.hand.some((c) => c.id === "impersonate") && p.hand.some((c) => c.id === "fighter_jet"), lines: D("DO NOT CLONE THE FIGHTER JET WITH THAT MASK!!|WAIT IS {player} ABOUT TO COPY A CFA-44?!") },
  { id: "combo_warzone", importance: 10.5, test: (p) => p.hand.some((c) => c.id === "fighter_jet") && p.hand.some((c) => c.id === "rocket_launcher"), lines: D("A FIGHTER JET AND A BAZOOKA?!|{player} brought the entire military industrial complex|im just a guy in a carpark chill!!") },
  { id: "combo_napoleon_squad", importance: 9.8, test: (p) => p.hand.some((c) => c.id === "owner_10s") && p.hand.some((c) => c.id === "polycule"), lines: D("NAPOLEON, FREDDY FAZBEAR, LENIN AND THE BEATLES?!|what crossover episode is this?!") },
  { id: "combo_ammo_depot", importance: 9.6, test: (p) => p.hand.some((c) => c.id === "gun_ammo") && p.hand.some((c) => c.id === "gun_ammo_blue"), lines: D("{player} is carrying a whole ammo depot|normal AND blue bullets?! calm down!!|please do not load both of those...") },
  { id: "combo_ra_ignite", importance: 9.5, test: (p) => p.hand.some((c) => c.id === "curse_of_ra") && p.hand.some((c) => c.id === "matchstick"), lines: D("PHARAOH OIL + MATCHSTICK?! OH NO!!|{player} is about to ignite the curse of ra on me") },
  { id: "combo_ra_bio", importance: 9.4, test: (p) => p.hand.some((c) => c.id === "curse_of_ra") && p.hand.some((c) => c.id === "biohazard"), lines: D("CURSE OF RA + BIOHAZARD?! MY ORGANS!!|mixing ancient egyptian curses with bio-weapons is wild") },
  { id: "combo_ignite", importance: 9.2, test: (p) => p.hand.some((c) => c.id === "oilrina") && p.hand.some((c) => c.id === "matchstick"), lines: D("WAIT DO NOT OIL AND LIGHT ME ON FIRE|{player} is holding oil AND a matchstick??|thats literal arson bro stop") },
  { id: "combo_bio", importance: 8.8, test: (p) => p.hand.some((c) => c.id === "poison") && p.hand.some((c) => c.id === "biohazard"), lines: D("oh god {player} is about to double my poison|poison + biohazard is a war crime|put the suspicious chemicals down bro") },
  { id: "combo_aussie", importance: 8.5, test: (p) => p.hand.some((c) => c.id === "shopping_cart") && p.hand.some((c) => c.id === "bunnings_snag"), lines: D("coles trolley AND a bunnings snag?! peak australia|{player} brought the ultimate aussie saturday loadout") },
  { id: "combo_booze", importance: 8.2, test: (p) => p.hand.some((c) => c.id === "vodka") && p.hand.some((c) => c.id === "giveteam_6pack_vodka"), lines: D("how much vodka does {player} actually need?!|bro is speedrunning liver failure mid-fight|save a bottle for me at least") },
  { id: "combo_stimulants", importance: 8, test: (p) => p.hand.some((c) => c.id === "adrenaline") && p.hand.some((c) => c.id === "drink"), lines: D("adrenaline AND expired energy drink?! your heart is gonna explode|{player}'s BPM is hitting 300 right now") },
  { id: "combo_crime", importance: 8, test: (p) => p.hand.some((c) => c.id === "tax_evasion") && p.hand.some((c) => c.id === "fake_bill"), lines: D("counterfeit cash AND tax evasion? calling the feds|{player} is committing every white-collar felony at once") },
  { id: "combo_fraud", importance: 7.8, test: (p) => p.hand.some((c) => c.id === "fake_employee_id") && p.hand.some((c) => c.id === "tax_evasion"), lines: D("fake ID AND tax evasion?! straight to jail {player}|who even are u, John Smithon?!") },
  { id: "combo_bribe_fake", importance: 7.8, test: (p) => p.hand.some((c) => c.id === "bribe") && p.hand.some((c) => c.id === "fake_bill"), lines: D("wait are u trying to bribe me with counterfeit $100s?!|let me inspect those bills first {player}") },
  { id: "combo_stun_baton", importance: 7.8, test: (p) => p.hand.some((c) => c.id === "baton") && p.hand.some((c) => c.id === "taser" || c.id === "flashbang" || c.id === "bald"), lines: D("oh great {player} is gonna stun me AND whack me with the baton|stop setting up the stun + baton combo!!") },
  { id: "combo_thief", importance: 7.6, test: (p) => p.hand.some((c) => c.id === "snatch") && p.hand.some((c) => c.id === "wallet"), lines: D("stolen wallet AND snatch?! professional pickpocket|im holding onto my pockets with both hands") },
  { id: "combo_oil_extinguish", importance: 7.5, test: (p) => p.hand.some((c) => c.id === "oilrina") && p.hand.some((c) => c.id === "fire_extinguisher"), lines: D("wait are u gonna oil me AND fire-extinguish me?!|oil + foam stun combo is diabolical") },
  { id: "combo_buffet", importance: 7.4, test: (p) => p.hand.some((c) => c.id === "bunnings_snag") && p.hand.some((c) => c.id === "pizza_slice" || c.id === "mystery_kebab"), lines: D("why did {player} bring a whole buffet to a fight|snag AND takeaway? share some bro") },
  { id: "combo_clown_drunk", importance: 7.4, test: (p) => p.hand.some((c) => c.id === "clown_makeup") && p.hand.some((c) => c.id === "vodka" || c.id === "british_tea"), lines: D("drunk clown build is actually insane|{player} is stacking embarrassment on purpose?!") },
  { id: "combo_clown_vibe", importance: 7.3, test: (p) => p.hand.some((c) => c.id === "clown_makeup") && p.hand.some((c) => c.id === "vc_killer"), lines: D("clown makeup + vibe killer? certified menace|going for maximum awkwardness huh {player}") },
  { id: "combo_cringe_shield", importance: 7.2, test: (p) => p.hand.some((c) => c.id === "clown_makeup") && p.hand.some((c) => c.id === "trash_lid"), lines: D("clown makeup AND a trash lid?! peak hobo knight") },
  { id: "combo_tea_sunscreen", importance: 7.2, test: (p) => p.hand.some((c) => c.id === "british_tea") && p.hand.some((c) => c.id === "sunscreen"), lines: D("drinking british tea then curing the cringe with sunscreen is smart ngl") },
  { id: "combo_zero_spam", importance: 7.2, test: (p) => p.hand.some((c) => c.id === "card_trick") && p.hand.filter((c) => getEffectiveCardCost(p, c) === 0).length >= 2, lines: D("0-cost card trick spammer detected|stop hoarding 0-cost cards for card trick {player}!!") },
  { id: "combo_demolition", importance: 7.2, test: (p) => p.hand.some((c) => c.id === "brick") && p.hand.some((c) => c.id === "crowbar"), lines: D("brick AND crowbar? {player} is a whole demolition crew") },
  { id: "combo_sticks_stones", importance: 7, test: (p) => p.hand.some((c) => c.id === "stick") && p.hand.some((c) => c.id === "stone"), lines: D("sticks and stones may break my bones...|{player} really pulled up with stick AND stone") },
  { id: "combo_onions", importance: 7, test: (p) => p.hand.filter((c) => c.id === "onion").length >= 2, lines: D("why is your entire hand just onions?!|{player} smells like a whole onion farm|stop hoarding onions!!") },
  { id: "combo_nap_potato", importance: 7, test: (p) => p.hand.some((c) => c.id === "ultra_comfy_bed") && p.hand.some((c) => c.id === "hot_potato"), lines: D("taking a nap while holding a hot potato is bold|dont fall asleep with that potato {player}") },
  { id: "combo_conspiracy", importance: 7.2, test: (p) => p.hand.some((c) => c.id === "tinfoil_hat") && p.hand.some((c) => c.id === "curse_of_ra"), lines: D("tinfoil hat AND ancient pharaoh curses? pick a lane|{player} is deep in the conspiracy lore") },
  { id: "combo_tp_hoarder", importance: 6.8, test: (p) => p.hand.some((c) => c.id === "toilet_paper") && p.hand.some((c) => c.id === "giveteam_toilet_paper_pack"), lines: D("2020 called, they want their toilet paper hoard back") },
  { id: "combo_curses", importance: 7.2, test: (p) => p.hand.some((c) => c.id === "parking_ticket") && p.hand.some((c) => c.id === "spam_call"), lines: D("parking ticket AND spam call in hand? rough day {player}|lmaooo your hand is pure adult stress") },
  { id: "combo_blind_duo", importance: 7.6, test: (p) => p.hand.some((c) => c.id === "flashbang") && p.hand.some((c) => c.id === "bald"), lines: D("flashbang AND very bald?! my corneas dont stand a chance") },
  { id: "combo_lint_trick", importance: 6.8, test: (p) => p.hand.some((c) => c.id === "pocket_lint") && p.hand.some((c) => c.id === "card_trick"), lines: D("using pocket lint to boost card trick is diabolical") }
];

const ENEMY_CARD_BIAS = {
  drunkguy: ["vodka", "giveteam_6pack_vodka", "drink", "mystery_kebab", "combo_booze", "combo_clown_drunk", "combo_stimulants"],
  taxauditor: ["tax_evasion", "fake_bill", "bribe", "pyramid_scheme", "fake_employee_id", "combo_crime", "combo_fraud"],
  boss_irs: ["tax_evasion", "fake_bill", "bribe", "pyramid_scheme", "parking_ticket", "combo_crime", "combo_fraud", "combo_curses"],
  karen: ["fake_employee_id", "shopping_cart", "owner_10s", "clown_makeup", "vc_killer", "british_tea", "combo_aussie"],
  boss_manager: ["fake_employee_id", "shopping_cart", "owner_10s", "bribe", "tax_evasion", "combo_zero_spam", "combo_fraud"],
  goose: ["bunnings_snag", "pizza_slice", "lunchbox", "onion", "hot_potato", "combo_buffet", "combo_aussie"],
  boss_megagoose: ["bunnings_snag", "fighter_jet", "owner_10s", "pizza_slice", "gun_blue", "combo_napoleon_jet", "combo_multi_jet"],
  binchicken: ["bunnings_snag", "pizza_slice", "lunchbox", "mystery_kebab", "trash_lid", "combo_buffet", "combo_aussie"],
  mallcop: ["taser", "baton", "flashbang", "shopping_cart", "gun_loaded", "gun_full", "fake_employee_id", "combo_stun_baton"],
  burglar: ["wallet", "snatch", "bribe", "fake_bill", "crowbar", "pocket_lint", "combo_thief", "combo_bribe_fake"],
  racoon: ["trash_lid", "pocket_lint", "lunchbox", "pizza_slice", "mystery_kebab", "toilet_paper", "combo_cringe_shield"],
  cryptobro: ["pyramid_scheme", "tax_evasion", "bribe", "fake_bill", "owner_10s", "combo_crime", "combo_bribe_fake"],
  landlord: ["tax_evasion", "bribe", "fake_bill", "ultra_comfy_bed", "pyramid_scheme", "parking_ticket", "combo_curses"],
  floridaman: ["fighter_jet", "rocket_launcher", "matchstick", "oilrina", "vodka", "combo_ignite", "combo_warzone", "combo_ra_ignite"],
  emu: ["fighter_jet", "rocket_launcher", "gun_loaded", "gun_full", "gun_blue", "combo_warzone", "combo_multi_jet"],
  pigeon: ["bunnings_snag", "pizza_slice", "lunchbox", "onion", "bald", "sunscreen", "combo_blind_duo"]
};

const ENEMY_BEEF = [
  { a: "karen", b: "mallcop", linesA: D("OFFICER ARREST {player} RIGHT NOW!!|WHY ARE YOU JUST STANDING THERE?!"), linesB: D("ma'am please lower your voice in the food court|i dont get paid enough for this...") },
  { a: "karen", b: "boss_manager", linesA: D("FINALLY!! THE MANAGER!!"), linesB: D("ma'am we are literally on the same side right now") },
  { a: "racoon", b: "binchicken", linesA: D("GET OUT OF MY DUMPSTER LONG-BEAK!!|*hisses at bin chicken*"), linesB: D("THIS BIN IS MINE TRASH PANDAA!!|SQUAWK BACK OFF MY BIN JUICE!!") },
  { a: "goose", b: "emu", linesA: D("HONK!! IM THE TOP BIRD HERE!!"), linesB: D("talk to me when you win a military war mate") },
  { a: "goose", b: "pigeon", linesA: D("HONK!! HANDS OFF MY CRUMBS PIGEON!!"), linesB: D("*coo* bro share the bread please") },
  { a: "taxauditor", b: "burglar", linesA: D("did u declare that loot sack on your return?"), linesB: D("bro we are fighting {player}, audit me later!!") },
  { a: "taxauditor", b: "cryptobro", linesA: D("your NFT losses are NOT deductible"), linesB: D("IT WAS A DECENTRALIZED BUSINESS EXPENSE BRO!!") },
  { a: "taxauditor", b: "landlord", linesA: D("negative gearing audit coming up next btw"), linesB: D("hey leave my 14 investment properties out of this") },
  { a: "landlord", b: "cryptobro", linesA: D("your rent is overdue btw"), linesB: D("bro can i pay rent in jpeg coins?!") },
  { a: "mallcop", b: "burglar", linesA: D("wait... why am i teaming up with a burglar?!"), linesB: D("shhh focus on {player}, officer") },
  { a: "mallcop", b: "drunkguy", linesA: D("sir u cant bring an open bottle in here"), linesB: D("*hic* chill officer im helping u fight {player}") },
  { a: "floridaman", b: "goose", linesA: D("yo after this fight im wrestling that goose"), linesB: D("HONK TRY ME FLORIDA BOY!!") },
  { a: "floridaman", b: "emu", linesA: D("finally a worthy opponent after {player}"), linesB: D("*stares dead-eyed at florida man*") },
  { a: "drunkguy", b: "karen", linesA: D("*hic* woah lady why u yelling so loud"), linesB: D("STOP BREATHING VODKA ON ME!!") },
  { a: "burglar", b: "racoon", linesA: D("yo raccoon stop eyeing my loot sack"), linesB: D("*chitters greedily at the loot sack*") },
  { a: "same", b: "same", linesA: D("bro stop copying my fit|wait which one of us is the clone?"), linesB: D("i wore it first bro|two of us, one shared braincell") }
];

const ENEMY_REACTIONS = {
  bigHand: {
    fighter_jet: D("IS THAT A WHOLE CFA-44 FIGHTER JET?!|HOW IS {player} HOLDING A 30-TON STEALTH JET?!|bro is about to throw a literal fighter jet at us|why is there a CFA-44 in your hand?!"),
    rocket_launcher: D("WAIT PUT THE ROCKET LAUNCHER DOWN {player}|bro brought an RPG to a street fight|is that bazooka even street legal?!"),
    shopping_cart: D("watch where u aim that coles trolley {player}|NOT THE RUNAWAY TROLLEY|bro stole a trolley for this"),
    giveteam_6pack_vodka: D("{player} brought a whole 6-pack of vodka to fight me?|bro share one of those vodkas|six bottles?! u good bro?"),
    owner_10s: D("IS THAT LITERALLY NAPOLEON BONAPARTE?!|why does {player} have napoleon on a horse in hand|bro summoned the emperor of france...|there is nothing we can do..."),
    polycule: D("why is freddy fazbear in your hand {player}|oh god not the whole squad card...|is that baldi and the beatles?!"),
    curse_of_ra: D("keep that pharaoh curse away from me {player}|NO NOT THE EGYPTIAN SAND|bro is holding ancient sorcery"),
    gun_blue: D("WAIT IS THAT A BLUE BULLET IN THAT GUN?!|oh hell nah thats a glowing blue shell|dont spin that cylinder {player}, i see the blue one"),
    gun_full: D("ALL SIX CHAMBERS LOADED?! THATS NOT EVEN ROULETTE ANYMORE!!|bro literally filled the entire cylinder!!|six bullets in a six-shooter?! chill {player}!!"),
    gun_loaded: D("{b} bullets already loaded?! ok chill {player}|why is that revolver packed with {b} rounds?!|can we talk this out without the gun {player}?"),
    gun_one: D("only one bullet in there huh... feeling lucky {player}?|five empty chambers, i like my odds"),
    gun_empty: D("lmao your gun is completely empty {player}|bro is bluffing with zero bullets"),
    gun_ammo_blue: D("WAIT IS THAT A BLUE BULLET CARD?!|DO NOT LOAD THAT BLUE BULLET {player}|keep that glowing blue shell away from the gun!!"),
    gun_ammo: D("hey dont load another bullet {player}|keep that spare ammo in your pocket bro|your gun already has enough bullets chill!!"),
    bunnings_snag: D("yo is that a bunnings snag?!|{player} got a sausage sizzle mid-fight"),
    pyramid_scheme: D("im not joining your pyramid scheme {player}|bro is holding a whole MLM pitch"),
    tinfoil_hat: D("why do u have a tinfoil hat in hand {player}|bro thinks the wifi is reading his deck"),
    bribe: D("wait how much is that bribe {player}??|i might accept cash actually..."),
    clown_makeup: D("put the clown makeup on {player} do it|already got the clown kit ready huh"),
    tax_evasion: D("sir is that tax evasion in your hand?|the ATO would like a word with {player}"),
    biohazard: D("{player} is carrying a literal biohazard|where did u even get that vial?!"),
    uno_reverse: D("oh come on not a reverse card|dont u dare reverse my attack {player}"),
    flashbang: D("hey no flashbangs in here!|wait let me grab sunglasses first"),
    smoke_grenade: D("{player} got a tactical smoke grenade ready|dont hotbox the arena with smoke bro"),
    taser: D("put that taser away {player}|no zapping allowed!!"),
    bald: D("that bald head is blinding me from over here|please put a hat on that card"),
    oilrina: D("why do u have a bottle of oil in your hand?!|stay away from me with that oil {player}"),
    matchstick: D("hey no open flames in the carpark|put that matchstick out bro"),
    poison: D("what even IS in that suspicious vial?|dont splash that green stuff on me"),
    ultra_comfy_bed: D("did {player} bring a whole mattress to a fight?!|bro really packed a bed in his deck"),
    hot_potato: D("haha your hands must be burning from that potato {player}|keep that hot potato to yourself!!"),
    fake_bill: D("wait is that a $100 bill?! ...looks kinda fake|dont try passing me Monopoly money {player}"),
    snatch: D("hey keep your hands out of my pockets {player}|dont u dare snatch my stuff"),
    vc_killer: D("uh oh the vibe killer dog is in your hand|please dont ruin the vibe {player}"),
    brick: D("{player} is just casually holding a whole house brick|where did u even find a loose brick?!"),
    slipper: D("NOT THE FLIP FLOP!!|put the slipper away {player} im sorry"),
    crowbar: D("gordon freeman over here with a crowbar|my block is in danger..."),
    vodka: D("{player} brought cheap vodka to a brawl|u gonna fight or pre-game?"),
    drink: D("that energy drink expired in 2014 {player}|dont drink that, it's glowing"),
    mystery_kebab: D("that kebab looks sketchy as hell ngl|2am mystery kebab in your hand is brave"),
    british_tea: D("oi u got a cuppa in your hand {player}?|british tea mid-fight is wild"),
    tape: D("{player} brought duct tape to craft cards mid-fight|duct tape fixes everything huh"),
    impersonate: D("hey no cloning cards!!|that mirror mask is creepy bro"),
    adrenaline: D("{player} is about to pop an adrenaline shot|chill on the stimulants bro"),
    card_trick: D("oh great, a street magician|pick a card? no thanks"),
    fire_extinguisher: D("{player} stole a fire extinguisher off the wall|safety first i guess?"),
    onion: D("why are u carrying raw onions {player}?!|my eyes are already watering"),
    trash_lid: D("nice bin lid shield bro|did u steal that off a dumpster?"),
    fake_employee_id: D("that employee ID says 'John Smithon'...|u definitely dont work here {player}"),
    wallet: D("wait... is that MY wallet in your hand?!|whose wallet is that?!"),
    sunscreen: D("{player} remembered the sunscreen this time|SPF 50 against embarrassment huh"),
    pizza_slice: D("yo pass a slice of that pizza {player}|that pepperoni slice looks good ngl"),
    toilet_paper: D("why do u have bulk toilet paper in hand?!|2020 panic-buyer energy"),
    giveteam_toilet_paper_pack: D("a whole family pack of toilet paper?!"),
    lunchbox: D("whose lunchbox did u steal {player}?|is there a sandwich in there?"),
    giveteammate_heal_potion: D("bro brought a minecraft potion to share"),
    giveteammate_energy_drink: D("sharing energy drinks with the team huh"),
    parking_ticket: D("lmaooo {player} got a parking ticket|pay your fine citizen!!"),
    spam_call: D("answer your phone {player} its definitely not a scam|your car's extended warranty is calling"),
    baton: D("is that a police baton?!|where'd u get a baton bro"),
    shield: D("medieval wooden shield in a carpark huh"),
    bandaids: D("those band-aids expired ages ago {player}"),
    ice_pack: D("school nurse ice pack on standby"),
    tap_water: D("just holding a cup of raw tap water"),
    pocket_lint: D("{player} actually put pocket lint in his deck"),
    slap: D("really keeping a slap on deck"),
    punch: D("{player} is balling his fist up"),
    stick: D("found a nice stick on the ground huh"),
    stone: D("casually holding a big rock")
  },
  cardHover: {
    fighter_jet: D("WAIT ARE U ABOUT TO THROW THAT ENTIRE JET AT US?!|DONT HURL A CFA-44 AT MY HEAD {player}!!|NO NOT THE MISSILES AND THE WHOLE PLANE!!|PUT THE 30-TON FIGHTER JET DOWN {player}!!"),
    rocket_launcher: D("PUT THE BAZOOKA DOWN {player}!!|BRO DO NOT FIRE THAT|OH GOD HES AIMING THE RPG|WHOA CHILL WITH THE ROCKET!!"),
    owner_10s: D("NO NOT NAPOLEON!!|WAIT DONT UNLEASH FRANCE ON ME {player}|there is nothing we can do...|NAPOLEON STAY ON THE CARD!!"),
    polycule: D("DONT CALL THE WHOLE SQUAD ON ME|NOT FREDDY FAZBEAR AND BALDI|5 HITS?! PLEASE NO {player}!!"),
    curse_of_ra: D("NO NOT THE SAND CURSE!!|KEEP THAT PHARAOH AWAY FROM MY EYES|I HATE SAND {player} STOP!!"),
    shopping_cart: D("WATCH MY SHINS!!|DONT PUSH THAT TROLLEY AT ME {player}|NOT THE COLES CART!!"),
    gun_blue: D("OH HELL NAH NOT THE BLUE BULLET!!|IF THAT BLUE ONE FIRES WE'RE ALL DEAD!!|STOP HOVERING OVER THE BLUE SHELL {player}!!"),
    gun_full: D("ALL SIX CHAMBERS ARE FULL!! STOP HOVERING OVER IT!!|SIX BULLETS?! IM GUARANTEED DEAD!!|THATS NOT ROULETTE THATS AN EXECUTION!!"),
    gun_loaded: D("WHOA {b} BULLETS LOADED?! POINT THAT SOMEWHERE ELSE {player}!!|HEY FINGER OFF THE TRIGGER!!|I DO NOT LIKE MY ODDS AGAINST {b} BULLETS!!"),
    gun_one: D("one bullet in there... surely it clicks right?|{player} really betting on a single round|five empty chambers... come on click..."),
    gun_empty: D("go ahead pull the empty trigger lol|do it {player}, click an empty gun, embarrass yourself|we both know there's zero bullets in there"),
    gun_ammo: D("dont u dare load another bullet {player}!!|keep that ammo out of the cylinder!!|STOP MAKING THE ODDS WORSE!!"),
    gun_ammo_blue: D("DO NOT LOAD THAT BLUE BULLET {player}!!|STOP!! NOT THE BLUE SHELL!!|IF U LOAD THAT WE'RE ALL COOKED!!"),
    matchstick_oiled: D("WAIT IM COVERED IN OIL PUT THAT MATCH DOWN!!|BRO IM LITERALLY FLAMMABLE RN!!|NOT THE OIL IGNITE {player}!!"),
    matchstick: D("dont poke me with a lit match {player}|watch where u wave that fire"),
    fire_extinguisher_oiled: D("WAIT DONT FOAM-STUN ME IM OILED!!|NOT THE OIL EXTINGUISHER COMBO!!"),
    fire_extinguisher: D("hey dont spray that foam over here|safety inspection huh?"),
    biohazard_poisoned: D("DONT DOUBLE MY POISON {player}!!|MY STOMACH ALREADY HURTS!!"),
    biohazard: D("keep that biohazard away from me!|thats gotta violate the geneva convention"),
    crowbar_blocked: D("hey leave my block alone {player}!!|not my precious shield!!"),
    crowbar: D("easy with the crowbar bro|dont pry me open"),
    baton_stunned: D("OW DONT BATON ME WHILE IM STUNNED!!|thats extra damage bro chill!!"),
    baton: D("put the baton down officer|hey no whacking"),
    brick: D("bro put the brick down|aim that brick somewhere else|dont stun me with a brick {player}!!"),
    slipper: D("NO NOT THE SLIPPER!!|please not the chancla!!"),
    taser: D("hey no tasing!!|not the spicy zapper"),
    flashbang: D("WAIT LEMME CLOSE MY EYES FIRST|DONT FLASHBANG ME {player}!!|MY RETINAS!!"),
    smoke_grenade: D("dont pop smoke i have asthma|tactical smoke in a carpark?"),
    bald: D("MY EYES ARE ALREADY HURTING|dont blind me with that dome"),
    oilrina: D("NO DONT POUR OIL ON ME!!|i just showered bro please"),
    poison: D("dont splash that mystery vial on me!|that looks toxic as hell"),
    snatch: D("keep your hands off my pockets!!|dont steal my stuff {player}"),
    bribe: D("wait how much cash we talking {player}?|i mean... 15 le coin is 15 le coin..."),
    fake_bill: D("ooh is that a crisp $100?!|wait lemme check the watermark on that $100"),
    hot_potato: D("DONT PASS THAT POTATO TO ME!!|KEEP IT!!"),
    vc_killer: D("dont kill the vibe {player} we were chilling|no not the awkward silence dog"),
    uno_reverse: D("hey dont reverse my hard work!|put that UNO card away"),
    tax_evasion: D("SIR DO NOT COMMIT TAX EVASION IN FRONT OF ME|thats illegal {player}"),
    fake_employee_id: D("i know thats a fake badge {player}|u dont even work here"),
    clown_makeup: D("yes put on the clown makeup lmao|do it clown"),
    bunnings_snag: D("wait can i have a bite of that snag {player}?|onions on top or bottom?"),
    tinfoil_hat: D("putting on the conspiracy hat huh|dont tell me youre immune to stun now"),
    pyramid_scheme: D("no i do NOT want to be my own boss|keep your pyramid scheme"),
    vodka: D("{player} is eyeing the cheap vodka|dont drink and fight bro"),
    giveteam_6pack_vodka: D("sharing a whole 6-pack mid-battle?!|bro pass one over here"),
    drink: D("dont drink that expired energy drink bro|u know thats gonna poison u right?"),
    adrenaline: D("uh oh {player} is reaching for the adrenaline|chill bro slow down"),
    card_trick: D("wait how many 0-cost cards u got?!|no magic tricks allowed!"),
    tape: D("hey no duct taping cards mid-fight!|stop upgrading your deck!!"),
    impersonate: D("dont clone your best card {player}...|put the mirror mask down"),
    wallet: D("hey put that stolen wallet away|is there even anything good in there?"),
    shield: D("blocking up like a coward huh|hide behind your little shield"),
    trash_lid: D("using a bin lid? embarrassing ngl|that bin lid smells crazy"),
    sunscreen: D("mid-fight skincare routine?|applying sunscreen right now??"),
    bandaids: D("those band-aids are expired {player}|healing up huh"),
    tap_water: D("sipping tap water mid-brawl?|hydration check"),
    ice_pack: D("school nurse ice pack huh|ice pack fixes everything"),
    mystery_kebab: D("gambling on that sketchy kebab?|bold kebab choice {player}"),
    pizza_slice: D("share a slice {player}|eating pizza right in front of me?!"),
    toilet_paper: D("wrapping up in toilet paper?|mummy strats?"),
    giveteam_toilet_paper_pack: D("healing the whole squad with TP?!"),
    lunchbox: D("stealing lunch mid-fight?|hope {ally} steals it lol"),
    giveteammate_heal_potion: D("healing your buddy huh"),
    giveteammate_energy_drink: D("passing caffeine to your teammate?"),
    ultra_comfy_bed: D("dont take a whole nap right now bro!|wait are u gonna put ME in that bed?!"),
    british_tea: D("pinky up innit?|dont drink tea in front of me"),
    onion: D("no not the onions!!|dont make me cry bro"),
    pocket_lint: D("ew keep your pocket lint|literally 1 damage bro"),
    parking_ticket: D("go ahead pay your parking fine lol"),
    spam_call: D("hang up on the scammer {player}"),
    slap: D("really? a slap?|{player} is really thinking about slapping me"),
    stick: D("oh nooo a twig, im shaking|really gonna poke me with a stick?"),
    stone: D("classic rock throw huh|dont chuck that rock at my head"),
    punch: D("square up then {player}|ooh scary fist")
  },
  throwGunHover: D("WAIT ARE U ABOUT TO THROW A WHOLE GUN AT ME?!|WHO YEETS A REVOLVER?!|dont throw that at my head {player}!!|bro u never get another gun if u throw it lol"),
  endTurnHover: D("yeah end your turn coward|finally my turn!!|oh boy here i come {player}|go ahead, click END TURN...|done already {player}?"),
  enemyHover: {
    normal: D("stop pointing that cursor at me {player}|hey personal space bro|why u hovering over me|go click the other guy|dont even think about it|i can literally see your mouse|hover somewhere else bro|u gonna click or just stare?"),
    lowHp: D("please spare me {player}|im literally 1 hit away chill|have mercy on my hp bar|dont finish me like this"),
    oiled: D("im slippery dont click me|why am i still covered in oil"),
    stunned: D("ugh... seeing stars...|cant even dodge your cursor rn")
  },
  cardPlayed: {
    fighter_jet: D("DID {player} JUST THROW A WHOLE FIGHTER JET AT US?!|WHY DID A CFA-44 JUST CRASH INTO THE CARPARK?!|BRO LAUNCHED THE MISSILES AND YEETED THE PLANE!!|HOW AM I STILL ALIVE AFTER A JET CRASHED ON ME?!"),
    rocket_launcher: D("BRO THAT WAS A ROCKET LAUNCHER|im literally crispy rn|overkill much {player}?!"),
    shopping_cart: D("MY ANKLES!!|CLEANUP ON AISLE ME|WHO LEFT THAT TROLLEY THERE"),
    giveteam_6pack_vodka: D("{player} is drinking a whole 6-pack mid-fight|thats not gonna help ur aim"),
    vodka: D("drinking on the job??|{player} took a swig mid fight|did u just chug cheap vodka?!"),
    owner_10s: D("THERE IS NOTHING WE CAN DO...|{player} JUST SENT NAPOLEON AFTER ME!!|WHY IS NAPOLEON CROSSING THE CARPARK?!"),
    polycule: D("WHY WERE THERE 5 OF THEM?!|I JUST GOT JUMPED BY FREDDY AND BALDI"),
    curse_of_ra: D("MY EYES!! SO MUCH SAND!!|WHY IS THERE SAND IN MY MOUTH?!|NOT THE EGYPTIAN SAND CURSE!!|COUGH COUGH PHARAOH SAND!!"),
    biohazard: D("MY POISON JUST DOUBLED?!|BRO THAT IS A BIO-WEAPON|I DONT FEEL SO GOOD..."),
    poison: D("was that expired mountain dew?!|{player} just threw mystery sludge at me|my stomach feels weird..."),
    oilrina: D("why am i glistening rn|gross why am i covered in oil|i am way too slippery now"),
    matchstick: D("HOT HOT HOT!!|{player} TRIED TO LIGHT ME UP|OW FIRE!!"),
    brick: D("WHO THROWS A WHOLE BRICK?!|ow my skull!!"),
    slipper: D("NOT THE SLIPPER|pure emotional damage|why did it bounce back?!"),
    crowbar: D("MY BLOCK!! GONE!!|where did u even get a crowbar|rip my armor"),
    baton: D("ow!! stop whacking me!!|hey thats mall cop property"),
    taser: D("BZZZT!! MY NERVES!!|STOP TASING ME|cant... feel... legs..."),
    flashbang: D("MY RETINAS!!|WHO THROWS A FLASHBANG IN A CARPARK?!|ALL I SEE IS WHITE!!"),
    bald: D("THE GLARE!! IT BURNS!!|SO SHINY!! MY EYES!!"),
    slap: D("did {player} just slap me?!|the disrespect!!|ow that actually stung"),
    punch: D("hey no punching the face!|solid hook ngl|ow right in the jaw"),
    stick: D("sticks and stones may break my bones...|{player} really poked me with a twig|ow splinter!!"),
    stone: D("sticks and stones may break my bones...|who chucks a whole rock?!|ow my forehead"),
    onion: D("why do u have so many onions {player}|stop throwing produce at me|im literally crying from onions"),
    pocket_lint: D("ew why did u flick pocket lint at me|gross bro keep your lint"),
    card_trick: D("wait how did u do that trick?|is {player} a street magician?!"),
    tax_evasion: D("im calling the ATO on u {player}|thats literally a felony|hey pay your taxes!!"),
    fake_employee_id: D("wait u dont even work here!|that badge is drawn in crayon"),
    bribe: D("hey wait... cash?!|pleasure doing business (ow)"),
    clown_makeup: D("{player} put on clown makeup mid fight|honk honk lmao"),
    bunnings_snag: D("{player} brought a bunnings snag?? save me one|onions on top or bottom?"),
    tinfoil_hat: D("nice tinfoil hat weirdo|{player} thinks the 5G is after him"),
    pyramid_scheme: D("{player} is running a pyramid scheme on us|stop pitching your MLM!!"),
    gun_ammo: D("WAIT DID {player} JUST LOAD ANOTHER BULLET?!|STOP LOADING THAT THING!!|great, {b} bullets in there now, totally fine..."),
    gun_ammo_blue: D("WAIT WAS THAT A BLUE BULLET?!|EVERYONE DUCK!! HE LOADED THE BLUE ONE!!|WE ARE SO COOKED!!"),
    shield: D("hiding behind a shield huh {player}|coward move|nice wooden shield bro"),
    trash_lid: D("a literal bin lid?!|bro raided the raccoon's house"),
    smoke_grenade: D("cough cough cant see anything|{player} popped smoke in a street fight|my lungs!!"),
    uno_reverse: D("WAIT NO U CANT REVERSE THAT|illegal move!!|{player} really pulled an UNO reverse"),
    fire_extinguisher: D("hey dont spray that foam in here!|cold!!|why am i covered in fire foam"),
    sunscreen: D("{player} stopped to put on sunscreen?!|SPF 50 mid-fight is wild"),
    bandaids: D("those band-aids expired in 2009|stop healing {player}"),
    tap_water: D("hydration check mid-fight?|just raw tap water??"),
    ice_pack: D("school nurse ice pack huh|that fixes everything apparently"),
    mystery_kebab: D("brave move eating a 2am kebab {player}|that kebab smells sketchy"),
    pizza_slice: D("hey share a slice {player}|eating pizza mid-brawl is crazy"),
    toilet_paper: D("why are u wrapping yourself in TP?!|mummy cosplay mid-fight"),
    giveteam_toilet_paper_pack: D("who buys bulk toilet paper for a fight?!"),
    lunchbox: D("is that someone else's lunch?!|snack break?!"),
    giveteammate_heal_potion: D("hey no healing your friends!"),
    ultra_comfy_bed: D("{player} LITERALLY TOOK A NAP MID-FIGHT|wake up coward!!"),
    british_tea: D("oi u got a loicence for that tea?|pinky up mid-brawl"),
    tape: D("did {player} just duct tape two cards together?!|thats gotta be against the rules"),
    drink: D("{player} just chugged expired battery acid|your heart rate looks crazy rn"),
    giveteammate_energy_drink: D("stop buffing your teammates!"),
    adrenaline: D("woah chill with the adrenaline {player}|why is he moving so fast?!"),
    wallet: D("hey is that MY wallet?!|put the wallet down"),
    impersonate: D("wait why are there two of that card?!|copycat!!"),
    snatch: D("keep your grubby hands off my cards!!|HEY MY STUFF!!"),
    vc_killer: D("{player} just killed the entire vibe|awkward silence..."),
    hot_potato: D("HOT HOT HOT!!|EW WHY DID U PASS ME THIS?!|MY HANDS ARE BURNING!!"),
    parking_ticket: D("haha paid your fine like a good citizen {player}"),
    spam_call: D("{player} really hung up on my telemarketer")
  },
  enemyHelpedFood: D("BRO STOP PLAYING WITH YOUR FOOD {player}!!|DID {player} JUST HEAL ME TO TORTURE ME LONGER?!|JUST FINISH ME ALREADY {player}!!|OH GOD HE'S FARMING ME FOR CLIPS!!|WHY ARE U BUFFING ME WHEN U COULD NUKE ME?!"),
  enemyHelpedStupid: D("LMAOOO {player} MISCLICKED AND HELPED ME!!|bro are u stupid?? thanks i guess!!|friendly fire?! {player} forgot which team hes on|free buffs!! thanks idiot!!|brain.exe stopped working huh {player}?"),
  enemyHelpedTroll: D("WAIT A MINUTE THAT BED STUNNED ME?!|TRICKERY!! {player} FED ME A TRAP!!|OH COME ON THAT WAS RIGGED!!|WHY DID I TRUST {player}?!"),
  enemySpecificCard: {
    emu: { fighter_jet: D("nice jet, still won the 1932 war|air support? pathetic"), gun_ammo: D("bullets didnt work in 1932 either"), gun_ammo_blue: D("blue bullet? still dodged worse in '32"), rocket_launcher: D("still faster than a rocket mate") },
    taxauditor: { tax_evasion: D("THAT IS AUDITABLE OFFENSE #47!!|NOT ON MY WATCH {player}!!"), bribe: D("bribery is NOT tax deductible!!"), pyramid_scheme: D("unreported income!! noted in your file!!") },
    boss_irs: { tax_evasion: D("PENALTY INTEREST TRIPLED!!|YOU CANNOT EVADE THE IRS {player}!!"), parking_ticket: D("thank you for your prompt municipal payment") },
    drunkguy: { vodka: D("AYYY *hic* POUR ME ONE {player}!!|now thats my kinda move *hic*"), giveteam_6pack_vodka: D("SIX PACK?! *hic* BEST FIGHT EVER!!"), mystery_kebab: D("broooo save me half that kebab *hic*"), fighter_jet: D("*hic* ooh shiny bird!!|woah loud plane *hic*") },
    karen: { fake_employee_id: D("YOU DONT WORK HERE!! IM CALLING CORPORATE!!"), shopping_cart: D("WATCH MY HAIR WITH THAT TROLLEY!!"), owner_10s: D("I DEMAND TO SPEAK TO NAPOLEON'S MANAGER!!") },
    boss_manager: { fake_employee_id: D("YOU ARE NOT ON MY ROSTER!!"), owner_10s: D("NAPOLEON DOES NOT HAVE CORPORATE CLEARANCE!!") },
    goose: { bunnings_snag: D("HONK!! GIVE ME THAT SAUSAGE!!"), pizza_slice: D("HONK!! DROP THE CRUST!!") },
    binchicken: { bunnings_snag: D("SQUAWK!! DROP THAT SNAG!!"), mystery_kebab: D("MMMH BIN-GRADE KEBAB!!") },
    mallcop: { taser: D("HEY ONLY I GET TO USE THE TASER!!"), baton: D("THATS POLICE PROPERTY!!"), flashbang: D("NO FLASHBANGS IN THE FOOD COURT!!") },
    burglar: { wallet: D("hey stealing wallets is MY job!!"), snatch: D("yo dont reverse-pickpocket me!!") },
    racoon: { trash_lid: D("HEY THAT WAS MY ROOF!!"), pocket_lint: D("ooh shiny lint!!") },
    cryptobro: { pyramid_scheme: D("WAIT THATS MY WHITEPAPER!!|bro copied my tokenomics!!") },
    landlord: { ultra_comfy_bed: D("sleeping? thats a $50 convenience fee"), bribe: D("i accept rent tips!!") },
    floridaman: { matchstick: D("FIRE?! BRO WATCH THIS!!"), rocket_launcher: D("HELL YEAH BROTHER!! (ow)") }
  },
  relicComments: {
    speedloader: D("free first gun pull?! speedloader is busted"),
    hollow_points: D("{player} gains block even when he MISSES his gun?!"),
    brass_knuckles: D("hey take those brass knuckles off {player}!"),
    cardboard_box: D("bro is wearing literal cardboard armor"),
    lucky_coin: D("lucky quarter? stop farming le coin off us"),
    bandaid_box: D("got a whole first aid kit strapped to u huh"),
    vip_card: D("coupon book?! {player} gets 25% off at coles"),
    oily_rags: D("why did i start this fight covered in oil?!"),
    toxic_barrel: D("that leaky battery is making your poison nasty"),
    rubber_gloves: D("stupid rubber gloves making u immune to stun..."),
    onion_ring: D("u literally start every fight with a pocket onion?!"),
    greasy_pan: D("extra dmg when im oiled?! put that frying pan away"),
    piggy_bank: D("{player} is trying to no-hit us for piggy bank money"),
    pocket_sand: D("POCKET SAND AT START OF FIGHT?! MY EYES!!"),
    recycling_bin: D("bro gets paid AND healed for trashing cards"),
    duct_tape_roll: D("free upgraded card every fight?! rigged"),
    espresso: D("{player} had a double espresso, chill on the energy"),
    extra_pocket: D("cargo shorts?! 6 cards a turn is greedy"),
    loaded_dice: D("loaded chamber?! stop starting with free bullets"),
    infinite_coffee: D("suspicious cold brew draw loop is disgusting"),
    instaloader: D("WHERE ARE ALL THESE BULLETS COMING FROM?!|ZERO COST UNLIMITED GUN?! {player} IS CHEATING!!"),
    god_mode: D("WHY IS {player} TAKING ZERO DAMAGE?!|bro turned on literal plot armor!!"),
    infinite_money: D("{player} is literally printing le coin!!|inflation is crazy rn"),
    air_superiority: D("WHO GAVE {player} AN AIRBASE?!|why do u start every fight with a jet?!"),
    nuclear_dice: D("THAT REVOLVER IS 100% RIGGED!!|how did {player} not miss OR lose a bullet?!")
  },
  classComments: {
    goofball: D("just a classic goofball huh|watch out for beginner's luck"),
    gunslinger: D("uh oh, {player} is a Gunslinger who actually reloads|only 26 max hp? easy target (if he misses)"),
    scammer: D("great, The Scammer made us all annoyed already|watch your wallets, its {player}"),
    gremlin: D("why did a chaos gremlin pull up|this gremlin is gonna poison and blow us up"),
    drunkard: D("WAIT EMBARRASSMENT MAKES THE DRUNKARD STRONGER?!|dont embarrass {player} bro!!")
  },
  powerComments: {
    bunningsSnag: D("STOP HEALING IT KEEPS ZAPPING US WITH SNAG ENERGY!!|why does a sausage sizzle shoot lightning?!"),
    tinfoilHat: D("that tinfoil hat is blocking ALL our stuns!!|free block every turn from tinfoil?!"),
    pyramidScheme: D("{player} IS LITERALLY PROFITING EVERY TIME HE HITS US!!|stop recruiting us into your pyramid scheme!!")
  },
  deckMeta: {
    hugeDeck: D("WAIT DOES {player} HAVE {deck} CARDS IN THAT DECK?!|BRO BROUGHT A WHOLE ARCHIVE ({deck} CARDS)|HOW ARE U EVEN SHUFFLING {deck} CARDS?!"),
    bigDeck: D("why is your deck {deck} cards thick?!|tax auditor is salivating at your {deck}-card deck"),
    thinDeck: D("trimmed your deck down to {deck} cards? sweat alert|only {deck} cards in the whole deck?!"),
    fullHand: D("WHY IS {player} HOLDING {hand} CARDS AT ONCE?!|bro's hand is literally overflowing|how big are your pockets?!"),
    emptyHand: D("out of cards huh {player}?|looking kinda empty-handed bro"),
    hoardCard: D("WHY DOES {player} HAVE {dupCount} COPIES OF {dupName}?!|bro is hoarding {dupName} like its 2020|WHO NEEDS {dupCount} {dupName}S?!"),
    superTaped: D("WHY IS THAT {tapedName} TAPED +{tapedPlus}?!|how many rolls of duct tape did u use on {tapedName}?!|that {tapedName} +{tapedPlus} is NOT street legal"),
    allRelics: D("{player} LITERALLY HAS {rc} RELICS?!|ok dev menu abuser ({rc} relics)|how are u even carrying {rc} relics?!"),
    manyRelics: D("{player} is dripped out in {rc} relics|stop hoarding relics!!"),
    highWave: D("HOW ARE WE ON WAVE {wave} ALREADY?!|{player} refuses to close the tab"),
    highEnergy: D("HOW DO YOU HAVE {nrg} ENERGY RIGHT NOW {player}?!|save some turns for us bro"),
    hugeHp: D("why do u have {maxHp} max HP?! boss healthbar over here")
  },
  memoryLines: {
    rememberKills: D("i still remember what {player} did to {deadName}...|u already took out {kills} of us, chill!!|im NOT ending up like {deadName}"),
    rememberBigHit: D("{player} literally just hit for {maxHit} dmg earlier!!|how am i supposed to block {maxHit} damage?!"),
    rememberDraw: D("bro has drawn {drawn} cards this fight, stop shuffling!!|how many cards can {player} play in one fight?!"),
    rememberSpam: D("{player} played {played} cards already, give me a turn!!"),
    rememberHealedUs: D("still confused why {player} healed us earlier tbh|is {player} gonna heal me again or nuke me?")
  },
  fleeSuccess: D("NOPE IM OUTTA HERE!!|SCREW THIS {player}, IM GONE!!|I DO NOT GET PAID ENOUGH FOR THIS!!|PEACE OUT {player}!!"),
  fleeFail: D("WAIT THE EXIT IS BLOCKED?!|MY SHOELACE!! CANT RUN!!|TRAPPED WITH {player} AND {ally}?!|NOOO MY ESCAPE ROUTE!!"),
  surrenderPlea: D("WAIT {player}!! I SURRENDER!! PLEASE LET ME GO!!|I GIVE UP!! TAKE 12 LE COIN AND LET ME WALK!!|MERCY {player}!! I HAVE A FAMILY!!|STOP!! I SURRENDER!! DONT NUKE ME!!"),
  surrenderSpared: D("THANK YOU {player}!! ILL NEVER DO CRIME AGAIN!!|BLESS YOU {player}, BYE!!|IM FREE!! NEVER COMING BACK HERE!!"),
  surrenderDenied: D("NO MERCY?! FINE IM GOING DOWN SWINGING!!|HEARTLESS {player}!! YOU ASKED FOR IT!!|OK THEN!! FIGHT TO THE DEATH!!"),
  drunkOblivious: D("*hic* did someone drop a bottle?|woah nice fireworks bro|wait where'd he go *hic*|*hic* i love u guys|whoa the room is spinning *hic*"),
  teammateShotOne: D("NO WAY {player} HIT THAT WITH ONLY ONE BULLET!!|ONE BULLET AND U HIT IT?! RIGGED!!|BRO WON RUSSIAN ROULETTE AGAINST HIM!!"),
  teammateShotFull: D("WELL YEAH THAT CYLINDER WAS PACKED!!|WHO LOADS THAT MANY BULLETS?!|{player} turned roulette into a firing squad!!"),
  teammateShot: D("BRO {player} JUST SHOT HIM?!|WAIT THAT GUN WAS ACTUALLY LOADED?!|HE HAD A FAMILY!!|uhhh i think i left my stove on...|STOP SPINNING THAT REVOLVER!!"),
  teammateNuked: D("HE'S LITERALLY VAPORIZED!!|bro got deleted from the DOM|IM NEXT ARENT I|WHAT WAS THAT DAMAGE {player}?!|he turned into pixels!!"),
  teammateDead: D("NOOO NOT {name}!!|{name} owed me 5 bucks!!|{name} just got cooked omg|ok maybe i should leave...|rip {name}, couldnt be me"),
  nukedLastWords: D("vaporized|deleted from the DOM|alt+f4'd|sent to the shadow realm|cooked beyond repair"),
  situationalPlayer: {
    lowHp: D("{player} is hanging on by a thread|one sneeze and u're done {player}|looking kinda low hp there"),
    oneHp: D("{player} IS LITERALLY ON 1 HP!! SOMEBODY BLINK AT HIM!!|HOW ARE U STANDING ON 1 HP {player}?!"),
    embarrassed: D("lmaooo {player} is embarrassed|cringe alert!!|u look kinda awkward rn"),
    drunkardEmbarrassed: D("WAIT WHY DID EMBARRASSMENT MAKE {player} STRONGER?!|OH NO HES DRUNK AND EMBARRASSED!!"),
    annoyed: D("uh oh {player} is getting annoyed|chill out bro why so mad"),
    poisoned: D("haha enjoy that poison damage {player}|looking kinda green there bro"),
    highBlock: D("stop stacking {blk} block coward|how much armor do u have {player}?!"),
    megaBlock: D("HOW DOES {player} HAVE {blk} BLOCK?! ARE YOU A BUNKER?!|BRO BUILT THE GREAT WALL OUT OF CARDBOARD ({blk} BLK)!!"),
    rich: D("{player} is loaded with {bux} le coin|spare some change?|flexing all that le coin huh"),
    broke: D("lmaooo 0 le coin, broke boy|not even 1 le coin to your name {player}")
  },
  situationalEnemy: {
    multiVar: D("i have {vc} variants {player} u cant stop me|built different ({vc} stacked variants)"),
    poisoned: D("ugh this poison tastes awful|still taking poison dmg..."),
    heavyPoison: D("MY BLOOD IS 90% GREEN SLUDGE ({epsn} PSN)!!|SOMEBODY CALL POISON CONTROL!!"),
    oiled: D("someone get me a towel im so oily|please dont pull out a matchstick"),
    doubleNext: D("OH IM ABOUT TO HIT {player} FOR 2X FOR THAT FAKE $100!!"),
    highBlock: D("good luck getting through my {eblk} block {player}"),
    evade: D("try hitting me {player}, bet u miss"),
    annoyed: D("IM SO ANNOYED RIGHT NOW!!"),
    barelyAlive: D("IM LITERALLY ON {ehp} HP CHILL!!|ONE STIFF BREEZE AND IM COOKED ({ehp} HP)!!")
  },
  multiTwo: D("oh great, {player} AND {ally}|2v1? cowards|{player} brought {ally} along huh"),
  multiMany: D("WAIT WHY ARE THERE {n} OF YOU?!|{player} and {ally} jumping me with {n} people is crazy|bro brought the whole discord server|this is NOT a fair 1v{n}"),
  fourthWall: D("why am i a stock photo on a powerpoint slide|why can i see a watermark on my own face|wait this is a browser game isnt it|my hp bar is literally red CSS|who coded my AI like this|why is everything in comic sans|are u gonna end your turn or stare at me {player}|wait why is my card tilted slightly|did {player} really open the dev menu earlier?")
};

const GENERIC_ENEMY_BEEF = [
  { linesA: D("bro stop standing so close to me {other}|move over {other}, you're in my personal space"), linesB: D("i was standing here first {other}!!|dont tell me where to stand {other}") },
  { linesA: D("im NOT splitting le coin with {other}!!|we are NOT sharing the loot {other}"), linesB: D("bold of u to assume {other} is doing any work here|im carrying this whole fight {other}") },
  { linesA: D("why did they pair me up with {other}?!|bro {other} is literally useless in this fight"), linesB: D("shut up {other}, at least i hit {player}!!|look at who's talking {other}") },
  { linesA: D("hey {other}, stop hogging all the block!!|you're blocking terribly {other}"), linesB: D("do it yourself then {other}!!|focus on {player} instead of crying {other}") },
  { linesA: D("if we lose to {player} im blaming {other}|this is 100% {other}'s fault already"), linesB: D("if anyone's getting cooked first its u {other}!!|keep my name out of your speech bubble {other}") },
  { linesA: D("why is {other} breathing so loud?!|ugh why does {other} smell like that"), linesB: D("thats literally just you {other}|mind your own hp bar {other}!!") }
];

const REPUTATION_REACTIONS = {
  warCriminal: D("OH GOD ITS {player}, THE WAR CRIMINAL ({totalKills} KILLS)!!|WE HEARD WHAT {player} DID IN EARLIER WAVES!!|PLEASE {player}, WE HAVE FAMILIES!!"),
  serialKiller: D("WAIT THATS {player}!! THEY'VE DROPPED {totalKills} OF US ALREADY!!|oh no {player} is literally on a rampage ({totalKills} kills)|dont become kill #{totalKills}..."),
  triggerHappy: D("{player} IS FAMOUS FOR ONE-SHOTTING EVERYONE WITH THAT GUN!!|dont look at {player}'s revolver, just pray it clicks..."),
  bossSlayer: D("WAIT {player} ALREADY KILLED {bossName}?!|WE ARE JUST STREET GUYS WHY ARE WE FIGHTING THE PERSON WHO BEAT {bossName}?!"),
  billionaire: D("HOLD ON THATS {player} THE BILLIONAIRE ({bux} LE COIN)!!|yo {player} u got {bux} le coin, drop a tip and let us go?!"),
  relicMonster: D("LOOK AT ALL THOSE RELICS ON {player} ({rc})!! WE ARE COOKED!!|bro is literally a walking museum of {rc} relics"),
  pacifist: D("wait its {player}, they actually spared people earlier!!|heard {player} lets enemies surrender sometimes..."),
  foodHealer: D("WAIT {player} IS THE WEIRDO WHO HEALS ENEMIES FOR FUN!!|oh god {player} likes playing with their food..."),
  taxTarget: D("ATTENTION ALL UNITS: {player} IS TOP PRIORITY FOR AUDIT!!|word around the office is {player}'s deck is {deck} cards thick!!"),
  bossHp: D("OH MY GOD WHY DOES {player} HAVE A BOSS HEALTH BAR AT THE TOP OF THE SCREEN?!|EVERYONE LOOK AT THE TOP OF THE SCREEN!! {maxHp} HP?!|ARE WE THE MINIONS AND {player} IS THE FINAL BOSS?!|WHO GAVE THE PLAYER A DARK SOULS BOSS BAR?!")
};

const EXTRA_DIALOGUE = {
  snatchFail: D("LMAOOO NICE TRY PICKPOCKET ({player})!!|hands off my pockets {player}!!|missed me lol, keep your greasy hands away|snatch failed!! awkward..."),
  spamCard: {
    slap: D("BRO STOP SLAPPING ME ({hitCount} TIMES ALREADY)!!|MY CHEEK IS LITERALLY RED FROM {hitCount} SLAPS!!|STOP WITH THE SLAP SPAM {player}!!|ARE U JUST GONNA SLAP ME TO DEATH?!"),
    punch: D("STOP PUNCHING MY FACE ({hitCount}X)!!|BRO THINKS THIS IS STREET FIGHTER!!"),
    stone: D("STOP THROWING ROCKS AT MY HEAD ({hitCount}X)!!|WHERE ARE U GETTING ALL THESE STONES?!"),
    stick: D("QUIT POKING ME WITH STICKS ({hitCount}X)!!|BRO IS A CAVEMAN WITH A TWIG!!"),
    onion: D("WHY DO U KEEP THROWING ONIONS ({hitCount}X)?!|MY EYES ARE WATERING SO BAD!!"),
    brick: D("ANOTHER BRICK?! THATS {hitCount} BRICKS NOW!!|MY SKULL IS CONCAVE!!"),
    taser: D("STOP TASING ME ({hitCount}X)!! MY NERVES ARE FRIED!!"),
    poison: D("MORE POISON?! THATS {hitCount} TIMES NOW!!"),
    slipper: D("HOW MANY TIMES ARE YOU GONNA THROW THAT SAME SLIPPER ({hitCount}X)?!"),
    pocket_lint: D("STOP FLICKING POCKET LINT AT ME ({hitCount}X)!! HOW DEEP ARE YOUR POCKETS?!"),
    default: D("STOP SPAMMING {lastCard} AT ME ({hitCount} TIMES)!!|DO YOU KNOW ANY OTHER CARDS BESIDES {lastCard}?!")
  },
  spamEscalated: {
    tier2: D("BRO THATS {hitCount} {lastCard}S ON ME ALREADY!!|HAVE SOME VARIETY {player} ({hitCount}X {lastCard})!!|IM BEGGING YOU PLAY A DIFFERENT CARD ({hitCount}X)!!"),
    tier3: D("{hitCount} TIMES?! ARE WE DOING A BIT?!|{player} IS ACTUALLY TRYING TO {lastCard} ME A MILLION TIMES ({hitCount}X)!!|MY HP BAR IS BEGGING FOR A REAL ATTACK INSTEAD OF {hitCount} {lastCard}S!!"),
    tier4: D("OKAY {hitCount} {lastCard}S IS GENUINELY PSYCHOTIC BEHAVIOUR {player}!!|AT {hitCount} HITS THIS IS NO LONGER A FIGHT IT'S A WORKPLACE HAZARD!!|HOW DO YOU EVEN HAVE THE ENERGY FOR {hitCount} {lastCard}S?!")
  },
  spamEnemySpecial: {
    karen: D("THATS ASSAULT #{hitCount}!! IM CALLING CORPORATE!!|STOP HITTING A PAYING CUSTOMER ({hitCount}X)!!|MANAGER!! {player} HIT ME {hitCount} TIMES!!|AT {hitCount} TIMES IM SUING YOU, YOUR DECK, AND THE CARPARK!!"),
    mallcop: D("THATS {hitCount} COUNTS OF RESISTING SEGWAY ARREST!!|DISPATCH SEND SWAT {player} HIT ME {hitCount} TIMES!!"),
    taxauditor: D("PENALTY FEE #{hitCount} ADDED TO YOUR TAX RETURN!!|THAT'S {hitCount} NON-DEDUCTIBLE ASSAULTS {player}!!"),
    goose: D("HONK!! ({hitCount}X!!) *FURIOUS WING FLAPPING*|STOP TOUCHING THE GOOSE ({hitCount}X)!!"),
    drunkguy: D("*hic* wait did u hit me {hitCount} times or am i seeing double??|bro i lost count after hit 4 *hic* ({hitCount}x)"),
    landlord: D("EVERY HIT IS +$50 ON YOUR RENT ({hitCount}X)!!|THAT'S COMING OUT OF YOUR BOND {player}!!"),
    boss: D("STOP PESTERING A BOSS WITH {hitCount} {lastCard}S!!|DOES {hitCount} {lastCard}S EVEN SCRATCH MY BOSS BAR?!")
  },
  followUp: {
    afterTaunt: D("OK OK I TAKE IT BACK {player}!!|I DIDNT MEAN IT CHILL!!|WAIT WHY DID THAT ACTUALLY HURT?!|REGRETTING MY TRASH TALK RN!!"),
    afterBeef: D("SEE {other}?! {player} JUST HIT ME WHILE WE WERE ARGUING!!|THIS IS YOUR FAULT {other}!!|PAUSE THE BEEF {other}, {player} IS COOKING ME!!"),
    afterBeefTargetHit: D("HAHA NICE ONE {player}!! COOK {other} AGAIN!!|YEAH GET {other}, TELL HIM WHO'S BOSS {player}!!"),
    afterSurrenderDenied: D("I BEGGED FOR MERCY AND U STILL HIT ME?!|HEARTLESS MONSTER {player}!!"),
    afterAllyHeal: D("oh nice, {player} healed {healedAlly} with {healCard} again|stop healing {healedAlly} with {healCard}, fight fair!!"),
    afterDrawSpam: D("{player} JUST DREW {drawn} CARDS AND WON'T STOP!!|PUT {lastDrawn} AWAY BRO!!"),
    afterBeefKill: D("WAIT {other} ACTUALLY DIED?! WHO AM I SUPPOSED TO BEEF WITH NOW?!"),
    afterHoverBeg: D("I LITERALLY JUST BEGGED YOU NOT TO PLAY {lastCard} {player}!!|YOU LOOKED ME IN THE EYE AND PLAYED IT ANYWAY!!|NOOO YOU ACTUALLY CLICKED {lastCard}!!"),
    afterEmptyGunReload: D("WAIT YOU ACTUALLY HAD BULLETS IN YOUR POCKET?!|I TAKE BACK EVERYTHING I SAID ABOUT YOUR EMPTY GUN!!|OH NO HE ACTUALLY RELOADED AFTER I MOCKED HIM!!"),
    afterOilWarn: D("MY EYEBROWS!! I LITERALLY JUST SAID NOT TO LIGHT ME!!|WHO LIGHTS SOMEONE RIGHT AFTER THEY BEGGED?!"),
    afterWeakTauntSmash: D("OKAY SORRY FOR CALLING YOUR {prevCard} WEAK!!|WHERE DID {maxHit} DMG COME FROM AFTER THAT?!"),
    afterBlockBragBreak: D("MY BEAUTIFUL BLOCK!! I LITERALLY JUST BRAGGED ABOUT IT!!|BRO DELETED MY ARMOR RIGHT AFTER I FLEXED IT!!"),
    afterEvadeBragHit: D("HEY YOU'RE NOT SUPPOSED TO HIT THROUGH MY DODGE!!|MY 1932 RECORD!!"),
    afterEndTurnBait: D("WAIT I THOUGHT YOU WERE ENDING YOUR TURN?!|STOP BAITING THE END TURN BUTTON {player}!!"),
    afterThrowGunTaunt: D("YOU ACTUALLY THREW THE WHOLE REVOLVER AT MY FOREHEAD?!|I WAS JOKING WHEN I DARED YOU TO THROW IT!!"),
    afterHealedThenHit: D("WAIT WHY DID YOU HEAL ME JUST TO HIT ME RIGHT AFTER?!|TOXIC RELATIONSHIP FR {player}!!|WE WERE FRIENDS 2 SECONDS AGO!!"),
    afterLowHpHeal: D("HOW DID YOU JUST HEAL ALL THAT BACK?!|I LITERALLY JUST SAID YOU WERE 1 SHOT AWAY!!")
  },
  gameplayEvents: {
    cardSpamTurn: D("BRO PLAYED {cardsThisTurn} CARDS IN ONE TURN?!|IS THIS SOLITAIRE OR A FIGHT {player}?!|SAVE SOME CARDS FOR NEXT TURN!!"),
    zeroEnergyLeft: D("out of energy huh {player}?|0 NRG left with {hand} cards staring at you lol"),
    enemyMultiStun: D("STOP STUNNING ME!! LET ME PLAY THE GAME!!|I HAVENT HAD A TURN IN AGES {player}!!"),
    bossBarActivated: D("OH MY GOD {player} JUST GOT A BOSS HEALTH BAR!!|EVERYONE PANIC!! WHY IS {player}'S HP BAR AT THE TOP OF THE SCREEN?!")
  },
  memoryDeep: {
    whoKilled: D("{player} literally wiped out {deadName} earlier!!|i saw {whoKilledWho} in cold blood..."),
    killedTypePast: D("wait {player} already knocked out {killedTypeCount} of us earlier in this run!!|rip to the fallen homies..."),
    whatPlayed: D("{player} already dropped {lastPlayed} this fight!!|still recovering from {lastPlayed}..."),
    whatDrawn: D("i saw {player} draw {lastDrawn} into hand...|how did {player} draw {drawn} cards this fight?!"),
    whoHealed: D("{healer} gave {healedAlly} {healAmt} with {healCard}?! rigged!!|stop feeding {healedAlly} {healCard} ({healAmt}) {healer}!!"),
    cardHistory: D("{player} already played {lastCard} {cardCount} times this fight!!|stop spamming {lastCard} {player}!!"),
    teammateActions: D("{ally} has been super quiet while {player} does everything|watch out for {player} AND {ally}!!"),
    enemyBeefMem: D("still mad at {beefTarget} tbh|me and {beefTarget} are NOT cool after earlier"),
    eventPast: D("heard {player} {eventNote} earlier lol|we heard about that {eventNote} stunt earlier")
  }
};

function formatDialogueLine(line, ctx = {}) {
  if (!line) return "";
  const map = {
    player: String(ctx.player || "bro"),
    ally: String(ctx.ally || "your buddy"),
    other: String(ctx.other || "this guy"),
    beefTarget: String(ctx.beefTarget || ctx.other || "that guy"),
    rep: String(ctx.rep || "NOBODY"),
    totalKills: String(ctx.totalKills !== undefined ? ctx.totalKills : 0),
    b: String(ctx.b !== undefined ? ctx.b : 0),
    blue: String(ctx.blue !== undefined ? ctx.blue : 1),
    n: String(ctx.n !== undefined ? ctx.n : 1),
    name: String(ctx.name || "buddy"),
    deadName: String(ctx.deadName || "my friend"),
    whoKilledWho: String(ctx.whoKilledWho || "that murder"),
    killedTypeCount: String(ctx.killedTypeCount !== undefined ? ctx.killedTypeCount : 1),
    bossName: String(ctx.bossName || "the boss"),
    eventNote: String(ctx.eventNote || "did something wild"),
    healer: String(ctx.healer || ctx.player || "bro"),
    healedAlly: String(ctx.healedAlly || "someone"),
    healCard: String(ctx.healCard || "healing"),
    healAmt: String(ctx.healAmt || "HP"),
    lastCard: String(ctx.lastCard || "that card"),
    lastPlayed: String(ctx.lastPlayed || ctx.lastCard || "that card"),
    prevCard: String(ctx.prevCard || "stick"),
    lastDrawn: String(ctx.lastDrawn || "a card"),
    cardCount: String(ctx.cardCount !== undefined ? ctx.cardCount : 2),
    hitCount: String(ctx.hitCount !== undefined ? ctx.hitCount : 3),
    cardsThisTurn: String(ctx.cardsThisTurn !== undefined ? ctx.cardsThisTurn : 5),
    kills: String(ctx.kills !== undefined ? ctx.kills : 1),
    maxHit: String(ctx.maxHit !== undefined ? ctx.maxHit : 20),
    drawn: String(ctx.drawn !== undefined ? ctx.drawn : 10),
    played: String(ctx.played !== undefined ? ctx.played : 10),
    hp: String(ctx.hp !== undefined ? ctx.hp : 0),
    maxHp: String(ctx.maxHp !== undefined ? ctx.maxHp : 40),
    blk: String(ctx.blk !== undefined ? ctx.blk : 0),
    nrg: String(ctx.nrg !== undefined ? ctx.nrg : 0),
    patk: String(ctx.patk !== undefined ? ctx.patk : 0),
    bux: String(ctx.bux !== undefined ? ctx.bux : 0),
    deck: String(ctx.deck !== undefined ? ctx.deck : 0),
    hand: String(ctx.hand !== undefined ? ctx.hand : 0),
    rc: String(ctx.rc !== undefined ? ctx.rc : 0),
    wave: String(ctx.wave !== undefined ? ctx.wave : 1),
    vc: ctx.vc !== undefined ? String(ctx.vc) : "2",
    ehp: String(ctx.ehp !== undefined ? ctx.ehp : 0),
    eblk: String(ctx.eblk !== undefined ? ctx.eblk : 0),
    epsn: String(ctx.epsn !== undefined ? ctx.epsn : 0),
    eatk: String(ctx.eatk !== undefined ? ctx.eatk : 0),
    dupCount: String(ctx.dupCount !== undefined ? ctx.dupCount : 3),
    dupName: String(ctx.dupName || "card"),
    tapedName: String(ctx.tapedName || "card"),
    tapedPlus: String(ctx.tapedPlus !== undefined ? ctx.tapedPlus : 2)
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

function getAllDialogueCatalog() {
  const cat = {};
  const addMap = (group, obj) => {
    cat[group] = [];
    Object.keys(obj).forEach((k) => {
      (obj[k] || []).forEach((line) => cat[group].push({ tag: k, line }));
    });
  };
  addMap("Card Played", ENEMY_REACTIONS.cardPlayed);
  addMap("Card Hover", ENEMY_REACTIONS.cardHover);
  addMap("Hand Notice", ENEMY_REACTIONS.bigHand);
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
  addMap("Powers & Classes", { ...ENEMY_REACTIONS.powerComments, ...ENEMY_REACTIONS.classComments });
  addMap("Deck & Meta", ENEMY_REACTIONS.deckMeta);
  addMap("Memory & Gameplay", { ...ENEMY_REACTIONS.memoryLines, ...EXTRA_DIALOGUE.memoryDeep, ...EXTRA_DIALOGUE.gameplayEvents });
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
    ...ENEMY_REACTIONS.drunkOblivious.map((line) => ({ tag: "drunkguy", line }))
  ];
  addMap("Situational", { ...ENEMY_REACTIONS.situationalPlayer, ...ENEMY_REACTIONS.situationalEnemy, ...ENEMY_REACTIONS.enemyHover });
  cat["4th Wall & Squad"] = [
    ...ENEMY_REACTIONS.fourthWall.map((line) => ({ tag: "4th wall", line })),
    ...ENEMY_REACTIONS.multiTwo.map((line) => ({ tag: "2 players", line })),
    ...ENEMY_REACTIONS.multiMany.map((line) => ({ tag: "3+ players", line })),
    ...ENEMY_REACTIONS.throwGunHover.map((line) => ({ tag: "throw gun", line })),
    ...ENEMY_REACTIONS.endTurnHover.map((line) => ({ tag: "end turn", line }))
  ];
  return cat;
}