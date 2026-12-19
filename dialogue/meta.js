(function () {
  const { pushMany, ensureArr } = window.DialogueLib;

  window.getPowerTier = function (p, enemy) {
    if (!p) return "even";
    const pHp = Math.max(0, Number(p.hp) || 0);
    const pMax = Math.max(1, Number(p.maxHp) || 40);
    const pBlk = Math.max(0, Number(p.block) || 0);
    const pEff = pHp + pBlk;
    const eMax = enemy ? Math.max(1, Number(enemy.maxHp) || 10) : 20;
    const eHp = enemy ? Math.max(0, Number(enemy.hp) || 0) : 20;
    const hasGodRelic = ["god_mode", "one_punch", "dual_wield_god", "forge_heart", "bottomless_deck", "time_freeze", "copy_machine"].some((r) => hasRelic(p, r));
    const hasAbsurdCard = Array.isArray(p.hand) && p.hand.some((c) => (c.level || 1) >= 50);

    if (enemy && (enemy.typeId === "boss_gunsmith" || enemy.typeId === "boss_merchant")) {
      if (hasGodRelic && (pEff >= eMax * 0.5 || hasAbsurdCard)) return "even";
      if (hasAbsurdCard || pEff >= eMax * 5) return "overwhelming";
      if (pEff * 20 < eMax) return "doomed";
      if (pEff * 3 < eMax) return "underdog";
      return "even";
    }
    if (hasAbsurdCard || pEff >= eMax * 25 || (pMax >= 1000 && eMax < 10000) || (hasRelic(p, "god_mode") && hasRelic(p, "dual_wield_god"))) {
      return "god";
    }
    if (hasGodRelic || pEff >= eMax * 4 || (p.statuses && p.statuses.annoyedAtk >= 50)) {
      return "overwhelming";
    }
    if (pHp <= Math.max(4, pMax * 0.2) && eHp >= eMax * 0.6) {
      return "underdog";
    }
    if (enemy && eMax >= pEff * 4) return "doomed";
    return "even";
  };

  window.pickLiteralGodPool = function (p, enemy, fallback) {
    const byType = enemy && ENEMY_REACTIONS.literalGodByType ? ENEMY_REACTIONS.literalGodByType[enemy.typeId] : null;
    if (enemy && (enemy.typeId === "boss_god" || enemy.typeId === "boss_merchant" || enemy.typeId === "boss_gunsmith")) {
      return byType || fallback || REPUTATION_REACTIONS.literalGod;
    }
    if (p && (Number(p.maxHp) || 0) >= 1e9 && ENEMY_REACTIONS.literalGodHugeHp.length > 0 && Math.random() < 0.35) {
      return ENEMY_REACTIONS.literalGodHugeHp;
    }
    if (byType && Math.random() < 0.52) return byType;
    return fallback || REPUTATION_REACTIONS.literalGod;
  };

  ENEMY_REACTIONS.literalGodHugeHp = D(
    "HOW MANY ZEROES ON {maxHp} HP?!|MY BROWSER IS BENDING AT {maxHp} HP!|MULTI-DIGIT DEITY {maxHp} HP! ABORT!|COSMIC {maxHp}-HP MONSTER IN {actName}!|NOT EVEN 10,000 TURNS DENT {maxHp} HP!|MY {ehpStr} HP IS 0% OF {maxHp}!|{maxHp} HP BREAKS EVERY CALCULATOR!|WHO PUT {maxHp} HP ON A MORTAL BAR?!"
  );

  Object.assign(ENEMY_REACTIONS.literalGodMoments, {
    intro: D("why does top bar say 'god.'?!|name vanished, just 'god.' with period!|didn't clock in to fight 'god.'!|lowercase 'god.' is terrifying!|soul buffered reading 'god.'!|drop everything, it's 'god.'!"),
    enemyHover: D("OH NO 'god.' pointed at me!|cursor away please 'god.'!|praying 'god.' doesn't click!|terrified 'god.' picked my hitbox!|don't look at {ehpStr} HP 'god.'!|.webp shaking under 'god.'s mouse!"),
    cardHover: D("please move off {lastCard}, 'god.'!|audio went reverb hovering {lastCard}!|choir warming up behind {lastCard}!|if 'god.' clicks {lastCard}, tell mum!|begging 'god.' to put {lastCard} back!|air pressure dropped over {lastCard}!"),
    cardPlayed: D("why'd {lastCard} echo in {actName}?!|cathedral reverb on {lastCard}?!|speakers shaking from {lastCard}, 'god.'!|mortal plays {lastCard}; 'god.' plays reality|felt {lastCard} in next save slot!|bubble can't hold reverb from {lastCard}!"),
    opCard: D("{lastCard} just dealt {dmgStr} dmg?!|how {lastCard} hit {dmgStr}?! oh right 'god.'|basic {lastCard} breaking sound for {dmgStr}!|evaporating to {dmgStr}-dmg {lastCard}!|who gave 'god.' a {dmgStr} {lastCard}?!|{dmgStr} dmg?! supposed to do 2!"),
    allyDied: D("{name} just got erased by 'god.'!|no reboot saves {name} from 'god.'!|'god.' flicked {name} out of {actName}|I'm next. 'god.' didn't even blink.|{name} barely registered against 'god.'!"),
    endTurn: D("'god.' letting me take a turn?! thx!|end turn 'god.', I'll miss on purpose!|skip my turn please 'god.'!|if I swing at 'god.', am I banned?|hovering End Turn? mercy 'god.'!"),
    throwGun: D("did 'god.' almost throw a gun?!|yes throw it, better than {lastCard}!|forehead unready for reverb yeet 'god.'!|only 'god.' frisbees a firearm!"),
    gunShot: D("reverb bang straight off {dmgStr}?!|survived a shot from 'god.'?!|ears ringing in cathedral echo!|holy recoil 'god.' ({dmgStr})!|how am I alive post-'god.' shot?!"),
    gunClick: D("even 'god.'s click has reverb!|silent awe at 'god.' clicking empty|not even laughing at 'god.'s click!|quiet church click... still terrified|pretending I didn't hear *click* 'god.'"),
    healEnemy: D("'god.' just blessed my HP bar?!|is this mercy or torment 'god.'?!|kneeling while 'god.' heals me|confused terror at divine heal!|keeping me alive for reverb clips?!"),
    takeZeroDmg: D("ZERO dmg against 'god.'?! unsurprised!|my swing bowed before 'god.'!|phase right through 'god.' at 0 dmg|didn't expect to scratch 'god.' anyway|0 dmg echoed straight back at me!")
  });

  Object.assign(ENEMY_REACTIONS.literalGodByType, {
    burglar: D("retiring from crime for 'god.'!|keep crowbar, socks, suburb 'god.'!|not pickpocketing lowercase 'god.'!"),
    racoon: D("*bows and offers pristine fry to 'god.'*|*pulls bin lid shut forever*|*places shiny coins around 'god.'*"),
    drunkguy: D("*hic* church reverb on your name?!|sobered in 0.2s seeing 'god.'!|dropped VB and started praying!"),
    goose: D("*bows neck flat* ...zero honks, 'god.'|*offers uncut Wonder White to 'god.'*|even geese don't honk at 'god.'"),
    pigeon: D("*coo* kneels both tiny feet|*forgets how to blink near 'god.'*|*ascends respectfully off screen*"),
    binchicken: D("*sets hot chips at 'god.'s feet*|apologizes for every picnic 'god.'|spare ibis beak, 'god.'!"),
    mallcop: D("cancelling dispatch - 'god.' passed Boost!|handing segway & badge to 'god.'!|saluting lowercase 'god.' today!"),
    karen: D("dissolving HOA in honour of 'god.'!|100-star review, no manager needed!|deleting Nextdoor forever 'god.'!"),
    landlord: D("all 14 houses free forever 'god.'!|refunding bond + cardigan 'god.'!|moving into shed, spare me 'god.'!"),
    cryptobro: D("burning rugpulls as offering to 'god.'!|cold wallet knelt before 'god.'!|zero FUD, pure reverence 'god.'!"),
    floridaman: D("Dale just crossed himself seeing 'god.'!|hanging flip-flops - not boxing 'god.'!|Dale humming gospel at 'god.'!"),
    emu: D("won '32, not challenging 'god.'|saluting 'god.' from outback paddock|zero shame bowing to 'god.' mate"),
    taxauditor: D("Section 0: 'god.' pays zero GST!|shredding audit binder for 'god.'!|deleting all files on 'god.'!"),
    boss_megagoose: D("royal crown melted seeing 'god.'!|carpark throne belongs to 'god.'! *quiet honk*"),
    boss_manager: D("no longer final manager - 'god.' owns mall!|handing Westfield keys & tie to 'god.'!"),
    boss_irs: D("fatal error: cannot audit 'god.'.|shutting mainframe down out of respect."),
    boss_merchant: D("10M+ HP salutes 'god.' - still open!|'god.' shopping aisle 4? revolver hot!|even 'god.' pays retail here!"),
    boss_gunsmith: D("forged a thousand guns, met 'god.'!|lowercase 'god.'? test my 30-mag!|show me 'god.' earned my steel!"),
    hell_imp: D("*sinks nose-deep in lava near 'god.'*|Satan didn't warn about 'god.'!"),
    hell_lawyer: D("motion to vanish near 'god.' granted!|nobody sues lowercase 'god.'!"),
    hell_cerberus: D("*3 heads offer flaming ball to 'god.'*|*6 eyes shut tight under paws*"),
    boss_satan: D("took His name, face, AND reverb?!|even Hell's manager sweats at 'god.'!|so THAT's why SFX echoes now!"),
    angel_bouncer: D("opening all 12 gates for 'god.'!|golden carpet straight to throne 'god.'!"),
    biblical_wheel: D("*400 eyes closed in awe of 'god.'*|be not afraid? I'm terrified of 'god.'!"),
    cloud_karen: D("cloud HOA dissolved for 'god.'!|apologizing for every cloud notice 'god.'!"),
    boss_god: D("MY portrait cropped in your PFP?!|stole my title, lowercased, added period?!|MY face, reverb, AND full stop? rude!|only one God here - my font's bigger!")
  });

  Object.assign(REPUTATION_REACTIONS, {
    literalGod: D("top bar just says 'god.' lowercase!|no name, no class, just 'god.'!|lowercase 'god.' with full stop scares me|pixels dissolving reading 'god.'!"),
    godSlayer: D("killed GOD on stage 5?!|godslayer walked into {actName}!|how {ehpStr} HP stop a godslayer?!"),
    satanSlayer: D("beat Satan, took his lanyard?!|Hell's new manager in {actName}!|Satan fell, how do I survive?!"),
    usurper: D("killed BOTH Satan and GOD?!|Heaven and Hell both vacant!|usurper spotted in {actName}!"),
    absurdWave: D("wave {wave}?! close tab {player}!|stage {stage}, wave {wave} - time broke!|drink water at wave {wave} {player}!"),
    warCriminal: D("war criminal ({totalKills} kills)!!|Geneva violator in {actName}!|spare me {totalKills}-kill menace!"),
    serialKiller: D("dropped {totalKills} already!|local menace on rampage!|backing away slowly..."),
    triggerHappy: D("famous for one-shotting with gun!|quickdraw menace of wave {wave}!|pray that cylinder clicks!"),
    slapMaster: D("slapped {slapKills} dead already?!|cover cheeks, slap master!|don't become slap-kill #{slapKills}!"),
    bossSlayer: D("already killed {bossName}?!|why fight who beat {bossName}?!|they dropped {bossName} and I'm next?!"),
    endlessLegend: D("wave {wave} endless veteran!|cleared Coles, ATO, Hell, Heaven!|ascended vet in {actName}!"),
    billionaire: D("billionaire ({buxStr}$ coin)!|drop a tip and walk?|owns half of Coles ({buxStr}$)!"),
    brokeHero: D("wave {wave} with 0 le coin?!|respect the broke grind {player}"),
    relicMonster: D("museum of {rc} relics!|HP cooked by {rc} relics!|how function carrying {rc} relics?!"),
    pacifist: D("spared people earlier huh?|merciful saint might spare me...|beg nicely maybe walk free"),
    foodHealer: D("heals enemies for fun?!|playing with food again?!|heal me or delete me?"),
    taxTarget: D("ATO top priority target!|{deck}-card audit jackpot!|max tax bill incoming!"),
    bossHp: D("DARK SOULS BOSS BAR UP TOP?!|{maxHp} HP?! am I tutorial mob?!|hearing boss music for {player}!"),
    merchantSlayer: D("KILLED THE 10M-HP MERCHANT?!|dropped shopkeeper, I'm doomed!|robbing Coles by force is wild!"),
    gunsmithSlayer: D("KILLED THE 250M-HP GUNSMITH?!|dropped the gun-maker! done!|nobody safe past that kill!")
  });

  Object.assign(ENEMY_REACTIONS.powerGap, {
    godVsMortal: D("WAIT {hp}/{maxHp} HP vs my {ehpStr}?!|not fighting {maxHp} HP for 30$!|{hp} HP, {blk} blk, {buxStr}$ - I'm an ant!|matchmaker put me vs a raid boss!|forgive whatever u did, spare me!|one sneeze deletes my .webp!|should've called sick before {maxHp} HP!|whole bloodline < {blk} blk!"),
    godVsMortalByType: {
      burglar: D("take MY loot sack, retiring!|don't mug {maxHp}-HP gods!"),
      racoon: D("*drops shinies and plays dead*|take whole bin, {maxHp} HP owns it!"),
      drunkguy: D("*sobers up* {hp} HP?! cooked *hic*|take my last VB, spare me!"),
      goose: D("*tiny terrified honk*|maybe peace IS option vs {hp}!"),
      pigeon: D("*coo?* *walks backward off screen*"),
      binchicken: D("SQUAWK! take all chips, spare beak!"),
      mallcop: D("cancel dispatch, call Avengers!|honorary security head, pass!"),
      karen: D("5 stars! no manager needed!|deleting Nextdoor, spare bob!"),
      landlord: D("live FREE forever {player}!|I'm tipping YOU this month!"),
      cryptobro: D("selling all apes, spare me!|bearish vs {maxHp} HP!"),
      floridaman: D("Dale hid behind ME seeing {hp}!|above my paygrade brother!"),
      emu: D("beat '32, not beating {maxHp} HP|tactical outback retreat mate"),
      taxauditor: D("system error on {maxHp} HP! waived!|ripping binder, tax-exempt god!"),
      hell_imp: D("*dives back into lava crack*|even Satan warned about {maxHp}!"),
      hell_lawyer: D("out-of-court settle: keep soul!"),
      hell_cerberus: D("*3 heads show belly to {maxHp}*"),
      angel_bouncer: D("unhooking rope, VIP straight in!"),
      biblical_wheel: D("*400 eyes blink panic* afraid!"),
      cloud_karen: D("5-star cloud HOA, bless {maxHp}!"),
      boss_megagoose: D("crown fell off at {maxHp} HP!"),
      boss_manager: D("you're CEO now, I quit!"),
      boss_irs: D("integer limit exceeded. mercy."),
      boss_satan: D("congrats CEO of Hell, taking PTO!"),
      boss_god: D("{maxHp} HP?! pressed F9 on creation?"),
      boss_merchant: D("{maxHp}-HP spender? still no freebies!"),
      boss_gunsmith: D("{maxHp} HP?! worthy forge challenge!")
    },
    mortalVsGod: D("brought {hp}/{maxHp} HP vs {emaxHpStr}?!|cute {hp} HP bar {player}|one sneeze sends {hp} to wave 1!|brave or lost facing {emaxHpStr}?|check top bar vs {hp} HP!"),
    playerVeryLowHp: D("{hp} HP?! one breeze ends run!|running on vibes and {hp} HP!|hear Run Summary warming up ({hp})!|barely {hp} HP - skipped campfire?"),
    bothOneHp: D("1 HP VS 1 HP STANDOFF!!|blink first loses all {player}!|1 pixel each, shaking!|first 1-dmg lint wins!"),
    zeroDmgFortress: D("{blk} blk?! inside a bank vault?!|attack bounced off {blk} blk!|Great Wall of {blk} blk!|crowbar snaps on {blk} blk!"),
    massiveAnnoyed: D("+{patk} annoyed atk?! calm down!|lint becomes nuke at +{patk}!|chamomile tea before +{patk} hits!|road rage maxed (+{patk} atk)!"),
    plotArmorBounced: D("ZERO dmg?! turn off Plot Armor!|admin perms blocking fists!|punched a dev-mode wall!|0 dmg again? why roll intent?!"),
    pityingLowHp: D("feel rough hitting {hp} HP... anyway|need a nap & snag at {hp} HP|skipped campfire on {hp}? bold|almost want to pass a band-aid"),
    stunnedPlayerMock: D("stunned? free turn baby!|snooze while I swing {player}!|enjoy spectator seat!|seeing stars? catch next intent!"),
    highCoinShock: D("{buxStr}$ coin?! more than Coles GDP!|heavy pockets carrying {buxStr}$!|could bribe all of stage {stage}!|robbed Reserve Bank for {buxStr}$?!"),
    magEmpty: D("paid maxHP for 0-round mag lol|empty mag paperweight {player}!|forgot ammo for conversion huh?"),
    magFull: D("{magTotal} rounds in one mag? LMG!|revolver storing {magNorm}N/{magBlue}B?!|counting {magTotal} rounds, writing will!"),
    magDevAbuse: D("{magNorm}N/{magBlue}B?! broke cap w/ F9!|ammo factory stapled to pistol!|stop flexing {magTotal}-round dev mag!"),
    hugeDeck50: D("{deck} cards needs a forklift!|shuffling {deck} takes all day!|own gravity at {deck} cards!")
  });

  Object.assign(ENEMY_REACTIONS.relicComments, {
    speedloader: D("free first gun pull? busted!|0-nrg trigger is shameless!"),
    hollow_points: D("4 blk on a *click*?! rigged!|rewarded for missing huh"),
    brass_knuckles: D("street-illegal +2 on every hit!|take iron off your fists!"),
    cardboard_box: D("damp Coles box blocking 2/turn?!|Solid Snake behind bins!"),
    lucky_coin: D("+30% coin off my bruises?!|capitalist quarter menace!"),
    bandaid_box: D("+13 hp post-fight? ambulance!|damage won't even stick!"),
    vip_card: D("25% off Coles couponer!|Flybuys maxed out huh"),
    oily_rags: D("started pre-greased! foul!|who threw rags pre-turn 1?!"),
    toxic_barrel: D("+1 psn stack? EPA alert!|acid dripping on deck!"),
    rubber_gloves: D("dish gloves block tasers?!|take Marigolds off {player}!"),
    onion_ring: D("pocket onion every fight? wild|pockets smell like produce!"),
    greasy_pan: D("+4 dmg oiled skillet crime!|I'm not a hashbrown!"),
    piggy_bank: D("one unblocked hit pops piggy!|no-hit +25$ denied soon!"),
    pocket_sand: D("SHA-SHA pocket sand turn 1!|+6 blk & 2 psn cheapest open!"),
    recycling_bin: D("paid & healed trashing cards!|eco-friendly deck scam!"),
    duct_tape_roll: D("free fight upgrade? rigged!|grey Bunnings tape deck!"),
    spare_magazine: D("+2 hand slots just for guns!|tactical waistband menace"),
    coupon_stash: D("+15$ per shop? passive income!|Flybuys hoarder vibes"),
    spicy_sauce: D("Sriracha on hit 1? my eyes!|hot-sauce oil scaling!"),
    lucky_rabbit: D("turn 1 draw +10% rare RNG!|sketchy rabbit foot!"),
    voodoo_doll: D("stop poking poison splash doll!|hexing bystanders rudely!"),
    rusty_horseshoe: D("tetanus luck dodged hit 1!|clanged off a horseshoe!"),
    devils_pitchfork: D("4 splash on every oil?! foul!|underworld fork relic!"),
    halo_ring: D("plastic halo stops cringe?!|cheap angel tech!"),
    gym_membership: D("+5 maxHP every win? natty?!|bulk-mode relic spotted!"),
    espresso: D("4+ nrg caffeine doping!|vibrating at 120Hz!"),
    extra_pocket: D("cargo shorts draw 6?! dad meta!|how many Velcro pockets?!"),
    loaded_dice: D("free turn-1 shells? busted!|spawning brass from air!"),
    infinite_coffee: D("every 3rd card +1/+1?! infinite!|solitaire cold brew loop!"),
    gold_trigger: D("0-cost gun +25% keep? flashy!|gold-plated carpark iron!"),
    mega_pockets: D("trench coat +3 hand +1 draw!|sketchy coat in {actName}!"),
    black_credit_card: D("30% off Coles +25$/fight!|rich-kid card in {actName}!"),
    angel_wings: D("free evade every 2nd turn?!|flying cheater!"),
    hell_credit: D("+1 nrg +40% coin for 2 HP?!|sold soul for value!"),
    protein_bucket: D("+35 maxHP & +20 heal?! tubbed!|protein menace detected!"),
    coles_manager_key: D("stole Merchant key for +6 atk?!|halving block trophy!"),
    infinite_apron: D("Merchant's infinite apron?! filth!|50% bullet keep!"),
    loyalty_platinum: D("+1 nrg +10 blk +15 heal?! scam!|Flybuys Platinum busted!"),
    down_down_stamp: D("big red hand free card + oil!|Coles marketing weaponized!"),
    coles_trolley_pass: D("+15$/turn + free upgrade?!|golden trolley token!"),
    self_checkout_scanner: D("+4$ per 15+ hit?! beep!|forehead is a barcode!"),
    forge_heart: D("0-slot double-fire guns?! done!|beat Gunsmith for that!"),
    eternal_blueprint: D("+2N/+1B every turn?! sorcery!|auto mag-fed blueprint!"),
    molten_trigger: D("3x gun dmg + oil all?! help!|Gunsmith trigger pointed here!"),
    smith_apron: D("+25 blk +2 nrg + immune?!|lead apron unfair!"),
    slag_furnace: D("+10 dmg vs oiled + splash?!|portable furnace in pocket!"),
    instaloader: D("free bullet + unlimited 0-nrg gun!|dev relic spotted!"),
    god_mode: D("Plot Armor taking zero dmg?!|turn off dev mode coward!"),
    infinite_money: D("printing +100$ every turn?!|inflation ruins {actName}!"),
    air_superiority: D("turn 1 CFA-44 +3 nrg?! airbase!|HP bar cooked!"),
    nuclear_dice: D("rigged chamber never misses!|laser not roulette!"),
    one_punch: D("10x first hit + shatter?! run!|take red glove off!"),
    copy_machine: D("Ctrl+C Ctrl+V whole hand?!|infinite spam alert!"),
    time_freeze: D("ZA WARUDO freezing every turn?!|let me move!"),
    bottomless_deck: D("drawing 9 cards/turn?!|whole deck in hand!"),
    dual_wield_god: D("0-slot unlimited guns?! admin!|infinite armory abuse!"),
    necromancer_ring: D("execute at 50% HP?! cheating!|half my bar deleted!")
  });

  Object.assign(ENEMY_REACTIONS.classComments, {
    goofball: D("classic Goofball skin!|random upgrades every 3 wins|Beginner's Luck carrying"),
    gunslinger: D("26 maxHP glass cannon|Quickdraw +5 blk & 30% keep|don't click on 26 HP!"),
    scammer: D("started me annoyed, rude!|+4$ per stun/psn/oil hustle!|white-collar energy"),
    gremlin: D("zap 4 per vanish/self-dmg!|onion + poison chaos|hot-potato menace"),
    drunkard: D("cringe = +3 atk?! no honks!|44 maxHP on vodka & kebabs|hungover power")
  });

  Object.assign(ENEMY_REACTIONS.powerComments, {
    bunningsSnag: D("sausage lightning on every heal!|stop snacking, zapping me!|Bunnings artifact active!"),
    tinfoilHat: D("foil blocking all stuns!|free blk from alfoil?!|take hat off {player}!"),
    pyramidScheme: D("profiting off hitting me!|shut down this MLM!|scaling atk + cash!")
  });

  Object.assign(ENEMY_REACTIONS.actComments, {
    act1: D("welcome to 2am Coles carpark!|nothing good past 2am here|loose trolleys in {actName}|flickering carpark neon..."),
    act2: D("no brawling in food court!|Boost Juice spilled nearby|peak lunch chaos in {actName}!|slippery tiles by KFC!"),
    act3: D("take a number in {actName}!|fluorescent office dread...|bring receipts to {actName}!|printer jammed & mad!"),
    act4: D("welcome to HELL below ATO!|900 degrees, zero parking!|flaming trolleys in {actName}|aircon broke in 1998!"),
    act5: D("wipe shoes on cloud mat!|marble & strict HOA bylaws!|vibe-checked at Pearly Gates!|no running on golden clouds!"),
    act6: D("Loop 2 in {actName}! purgatory!|stage {stage}: afterlife loop!|Hell & Heaven bleeding together!|no normal carpark anymore!"),
    act7: D("stage {stage}: {actName}! beyond!|past Heaven, Gunsmith realm!|reality left stages ago!|cosmic fever dream!")
  });

  Object.assign(ENEMY_REACTIONS.variantComments, {
    angry: D("already steaming turn 1!|angry scaling every turn!|don't test my temper!"),
    beefy: D("extra protein +35% HP!|built like brick house!|beefy gains in {actName}!"),
    greasy: D("greasy variant! no matches!|slipping on own border!|pre-oiled unfortunately"),
    rich: D("gold border +25$ if u win!|stop eyeing rich aura!|flexing variant cash"),
    tiny: D("small sprite, double swings!|tiny hitbox, 2x hands!|don't laugh at height!"),
    toxic: D("unblocked = free poison!|green glow means toxic!|keep block up {player}!"),
    cursed: D("cursed: oil, psn, & tickets!|touch me, catch council fine!|cursed variant chaos!"),
    armored: D("+4 blk every turn!|built like bank vault!|good luck cracking shell!"),
    speedy: D("+1 atk & turn-1 dodge!|too fast for your deck!|speedy variant energy!")
  });

  Object.assign(ENEMY_REACTIONS.anomalyComments, {
    inflation: D("inflation: +35% drops, +20% shop!|cost-of-living hit stage {stage}!|Coles hiked 20% classic"),
    grease_week: D("Grease Week: oil everywhere!|40 drums of fryer oil spilled!|don't pull out a match!"),
    tax_season: D("Tax Season: +1 dmg swings!|June 30 energy in {actName}!|extra draw, extra pain!"),
    happy_hour: D("Happy Hour: free annoyance!|vodka in the sprinklers!|rigged stage {stage} scaling!"),
    clearance_rush: D("Clearance Rush: +3 free blk!|stacked rare odds + armor!|half-price madness!"),
    brimstone_rain: D("Brimmstone Rain: oil & +2 atk!|flaming oil from ceiling!|spicy stage {stage} weather!"),
    divine_audit: D("Divine Audit: +1 free evade!|blessed start in {actName}!|try hitting past dodge!")
  });

  Object.assign(ENEMY_REACTIONS.newSystems, {
    dualGuns: D("{gunCount} guns?! Max Payne mode!|carrying {gunCount} firearms?!|who licensed {gunCount} guns?!"),
    magGun: D("mag-fed {magNorm}N/{magBlue}B?! illegal!|Gunsmith broke physics!|six-shooter turned LMG!"),
    magHuge: D("{magTotal} rounds in one mag?!|drum mag on a revolver!|firing squad not roulette!"),
    doubleBlue: D("{blueCount} blue shells loaded!|evacuate {actName}!|multi-blue ban worthy!"),
    gunsmithScars: D("traded maxHP to Gunsmith ({gunsmithVisits}x)|smell molten steel on deck|blood for custom iron!"),
    lootedShop: D("robbed Coles shelves bare?!|10M HP dropped for freebies!|empty register legend!"),
    merchantGrudge: D("+{grudgePct}% ADDCOUNT on face!|Flybuys permanently flagged!|shouldn't run from Coles!"),
    hardRoute: D("picked red HARD route (+45%)!|greedy lane gambler!|hard path meets hard hands!"),
    easyRoute: D("safe green EASY lane? cute!|kiddie pool route {player}?|ducked red lane for -15%!"),
    highThreat: D("THREAT +{threat}?! scaler scared!|wave balancer sweating!|raid-tier THREAT +{threat}!"),
    highStage: D("stage {stage}, wave {wave}?! sleep!|deep endless fever dream!|past normal realms in {actName}!"),
    backupGun: D("threw gun & pulled #2?!|cartoon pockets of spare iron!|supposed to disarm u!"),
    minionArrives: D("paged off lunch break?!|fighting THREAT +{threat}?!|penalty rates for this?"),
    minionDied: D("intern lasted half second!|HR paperwork incoming!|good help's hard to find!"),
    whiffShame: D("sun was in my eyes!|400ms IRL ping!|tactical warning shot!|who waxed {actName}?!")
  });

  Object.assign(ENEMY_REACTIONS.deckMeta, {
    hugeDeck: D("{deck} cards? whole archive!|how shuffle {deck} cards?!|Tax Auditor drooling at {deck}!"),
    bigDeck: D("why {deck} cards thick?!|ever trash cards at camp?|big {deck}-card stack!"),
    thinDeck: D("only {deck} cards? tryhard!|minimalist infinite build!|speedrunner {deck}-card trim!"),
    fullHand: D("holding {hand} cards at once?!|pockets overflowing ({hand})!|fanned out like peacock!"),
    emptyHand: D("empty-handed? end turn!|zero cards left to save u!|nothing left to play!"),
    hoardCard: D("{dupCount} copies of {dupName}?!|factory out of {dupName}!|one joke, full commit!"),
    superTaped: D("{tapedName} taped +{tapedPlus}?!|80% silver tape by weight!|OSHA check on {tapedName}!"),
    allRelics: D("jingling with {rc} relics?!|walking museum ({rc} relics)|F9 relic abuser ({rc})!"),
    manyRelics: D("dripped in {rc} relics!|save loot for stage {stage}|flexing {rc} relics smh"),
    highWave: D("wave {wave}?! touch grass!|sun came up at wave {wave}!|refuses to close tab!"),
    highEnergy: D("{nrg} nrg? turbo speed!|vibrating past space-time!|spend {nrg} nrg how?!"),
    hugeHp: D("{maxHp} maxHP? boss bar!|ate twelve chiropractors?!|bigger HP than elites!")
  });

  Object.assign(ENEMY_REACTIONS.memoryLines, {
    rememberKills: D("remember {deadName}...|{kills} already down, chill!|not ending like {deadName}!"),
    rememberBigHit: D("hit {maxHit} dmg earlier!|flashbacks to {maxHit} hit!|illegal {maxHit}-dmg swing!"),
    rememberDraw: D("drawn {drawn} cards! dizzy!|stop shuffling ({drawn})!|{drawn} draws = cardio!"),
    rememberSpam: D("{played} cards played? solitaire!|let me play too ({played})!|turn never ends ({played})!"),
    rememberHealedUs: D("why heal an enemy earlier?!|weird support mindgames!|heal or nuke me next?"),
    shopMemory: D("heard u {shopNote} earlier!|nice receipt: {shopNote}!|Coles gossip travels fast!"),
    campMemory: D("smell smoke: {campNote}|cozy break ({campNote}) over!|heard u {campNote}!")
  });

  Object.assign(EXTRA_DIALOGUE.memoryDeep, {
    whoKilled: D("saw {whoKilledWho} cold!|still spooked by {whoKilledWho}!|watched {whoKilledWho} live!"),
    killedTypePast: D("{killedTypeCount} of my kind fell!|avenge mode for {killedTypeCount}!|not becoming #{killedTypeCount}!"),
    whatPlayed: D("still bruised from {lastPlayed}!|not {lastPlayed} again!|flashbacks to {lastPlayed}!"),
    whatDrawn: D("saw {lastDrawn} slide in!|topdecked {lastDrawn} post-{drawn}!|hide {lastDrawn}!"),
    whoHealed: D("{healer} gave {healedAlly} {healAmt} ({healCard})!|pocket medic {healer}!|saw {healCard} slide to {healedAlly}!"),
    cardHistory: D("{lastCard} x{cardCount} already!|new favourite besides {lastCard}?|face shaped like {lastCard}!"),
    teammateActions: D("{ally} letting {player} carry!|watching {player} & {ally}!|yo {ally} help out lol"),
    enemyBeefMem: D("still mad at {beefTarget}|not covering {beefTarget}!|if {beefTarget} steals KO, raging!"),
    eventPast: D("heard u {eventNote}!|word travels: {eventNote}!|still laughing: {eventNote}!")
  });

  Object.assign(EXTRA_DIALOGUE.gameplayEvents, {
    cardSpamTurn: D("{cardsThisTurn} cards in 1 turn?!|solitaire or fight?!|save cards for next turn!"),
    zeroEnergyLeft: D("0 nrg w/ {hand} stuck lol|tapped out! end turn!|staring at 0 nrg huh?"),
    enemyMultiStun: D("stun-locked! let me move!|no turn in ages!|stop stunning me {player}!"),
    bossBarActivated: D("player got a boss bar?!|why boss music playing?!|Dark Souls bar up top!"),
    survivedOneHp: D("1 HP miracle! missed lethal!|still standing on 1 HP!|1 HP payback incoming!")
  });

  Object.assign(ENEMY_REACTIONS.situationalPlayer, {
    lowHp: D("hanging by thread ({hp} HP)|just {hp} HP? easy!|campfire too far ({hp} HP)"),
    oneHp: D("literal 1 HP! don't blink!|1 HP and a dream!|gust of wind ends run!"),
    fullHpLate: D("still full {hp}/{maxHp} HP?!|nothing even sticking!|zero scratches yet?"),
    noGun: D("threw only gun away lol|unarmed in stage {stage}!|yeeted iron for 3 dmg!"),
    teammateDown: D("squadmate down already!|carrying solo now {player}!|need campfire revive!"),
    cursedHand: D("curses squatting rent-free!|tickets eating draw slots!|pure adult stress hand"),
    embarrassed: D("bright red cringe (-1)!|awkward in {actName} lol|second-hand cringe!"),
    drunkardEmbarrassed: D("cringe buffed drunkard (+3)!|stop embarrassing {player}!|liquid rage active!"),
    annoyed: D("+{patk} annoyed atk! chill!|veins popping (+{patk})!|deep breaths {player}!"),
    highAnnoyed: D("+{patk} annoyed?! who cut u off?!|slaps are artillery (+{patk})!|pure fuming (+{patk})!"),
    poisoned: D("looking green there bro|tick-tock goes psn!|enjoy stomachache!"),
    highBlock: D("turtling behind {blk} blk!|cowardly {blk} armor|swing bounces off {blk}!"),
    megaBlock: D("{blk} blk concrete bunker!|trolley won't dent {blk}!|Great Wall ({blk} blk)!"),
    rich: D("{buxStr}$ jingling! mug time|loaded in {actName} ({buxStr}$)|spare some change?"),
    broke: D("0 le coin! broke boy|not enough for a snag!|pure pocket lint (0$)")
  });

  Object.assign(ENEMY_REACTIONS.situationalEnemy, {
    multiVar: D("{vc} stacked variants!|mutated {vc}x in {actName}!|walking boss ({vc} vars)!"),
    poisoned: D("poison tastes awful...|{epsn} turns stomachache|still ticking psn..."),
    heavyPoison: D("blood 90% sludge ({epsn})!|radioactive glowstick ({epsn})!|call poison control!"),
    oiled: D("need a towel, oily!|keep matches away!|slipping on own feet!"),
    doubleNext: D("2X for that fake $100!|double dmg locked!|scammed the wrong guy!"),
    highBlock: D("crack {eblk} blk loser!|{eblk} armor firm!|invincible at {eblk} blk!"),
    evade: D("first hit whiffs! try me|dodge reflexes on!|can't touch hit 1!"),
    annoyed: D("fuming (+{eatk} atk)!|pushed my buttons (+{eatk})!|so annoyed right now!"),
    oneHp: D("survived on 1 HP!|missed lethal by 1!|1 HP clutch!"),
    barelyAlive: D("on {ehp} HP chill!|one breeze cooks {ehp}!|spare last {ehp} HP!"),
    lastStanding: D("only one left?! solo panic!|should've called sick!|all allies gone..."),
    holdingCards: D("stolen card still cosy!|want it back? snatch!|nice pocket loot!"),
    enragedBoss: D("below half! Phase 2 chaos!|no mercy now {player}!|full overdrive engaged!"),
    longFight: D("feet hurt standing here|longer than a Coles shift!|someone win already!")
  });

  ENEMY_REACTIONS.multiTwo = D("oh great, {player} & {ally}|2v1? cowards|double trouble in {actName}|brought plus-one {ally}!");
  ENEMY_REACTIONS.multiMany = D("{n} players?! whole Discord?!|1v{n} jumping is bullying!|{player}, {ally}, & the crew?!|who pinged @everyone?!");
  ENEMY_REACTIONS.fourthWall = D("stock photo on PowerPoint?|browser game isn't it?|HP bar is literally CSS|why Comic Sans?!|saved as a .webp file|bubble has 2.5px border|object inside state.enemies|stop reading top-right log|opened F9 dev menu again?|right-click ping forehead|press M mid-fight huh|brightness(2.4) hit flash|flexbox row life|Ctrl+K inside a card game!|core.js keeps me sentient|pack files got cleaned up!|10,000 gun_mag webps exist|reverb on a mouse click?!");
  ENEMY_REACTIONS.throwGunHover = D("throwing a whole gun?!|WHO YEETS A REVOLVER?!|do it for 3 dmg coward!|never getting another gun!|firearm boomerang IQ!|toss it at my head dare u!|peak brainrot gun yeet!");
  ENEMY_REACTIONS.endTurnHover = D("yeah end turn coward!|finally my turn!|click the blue button!|done already {player}?|hovering like it owes u!|yes! press it! my turn!|scared of my intent?");
  ENEMY_REACTIONS.enemyHelpedFood = D("playing with your food?!|healing just to torture?!|finish me already!|farming me for clips!|why buff prey?! mindgames!|extend the clip huh?!");
  ENEMY_REACTIONS.enemyHelpedStupid = D("misclicked & helped me lol|thanks idiot free buffs!|brain.exe stopped huh|best teammate is {player}!|forgot which side u're on!|Shift+Clicked me by mistake!");
  ENEMY_REACTIONS.enemyHelpedTroll = D("that bed stunned me! trap!|poisoned energy drink? foul!|thought we were cool!|rigged nap scam!|never trusting your gifts!|dirty trap buff!");
  EXTRA_DIALOGUE.snatchFail = D("nice try swiper ({player})!|pockets stay zipped!|missed snatch! awkward!|-5% odds and still missed!|hands off my stuff lol|swing and a miss pickpocket!");

  Object.assign(ENEMY_REACTIONS.playerTauntReply, {
    cocky: D("big talk at {hp}/{maxHp} HP|cute taunt, didn't ask|weak banter, strong ego|let deck back that up|my turn is next!|talk less, play a card"),
    panicking: D("please stop bullying {ehpStr}!|already scared chill!|I'll leave just stop!|mercy saint where?!"),
    salty: D("now I'm annoyed!|say that to my intent!|adding insult to tax!|personal insults now? bet!"),
    unhinged: D("YELL LOUDER {player}!!|bubble vibrating rn!|roast me harder! +1 atk!|hold my gator, round 2!"),
    respectful: D("fair critique ngl|solid roast, earned it|ouch, emotional crit|respect after wave {wave}"),
    existential: D("yes {player}, sorry for {ehpStr}!|agree with everything!|spare my PNG {maxHp} HP!|u win banter AND fight!"),
    pitying: D("big words on {hp}/{maxHp} HP|let it slide, looking rough|sure wanna taunt {emaxHpStr}?|heal first, trash-talk later"),
    gunsmithCocky: D("cute roast vs {ehpStr} & 30-mag|dodge my anvil slam!|bold inside my forge!"),
    merchantCocky: D("extra receipt in lead!|loud customer in aisle 4!|survive next price check!"),
    literalGod: D("yes 'god.', spare my .webp!|not clapping back at 'god.'!|100% correct lowercase 'god.'!|please don't click a card 'god.'!")
  });

  window.PLAYER_TAUNT_PRESETS = {
    roast: D("intent looks pathetic {target}|nice {eblk} blk {target}, shame if gone|skipped leg & deck day {target}|losing to {player} live!|clearance bin mascot {target}|toaster has more blk {target}|scans avocados as onions {target}|wet cardboard tougher {target}|filler content between camps {target}|soggy baguette dmg {target}"),
    beef: D("{other} carrying this wave {target}|{other} called your blk cardboard {target}|{other} called dibs on loot {target}|{other} laughed when u whiffed {target}|{other} ditching if jet drops {target}|{other} eats dry Weet-Bix {target}|{other} took your chips {target}|{other} belongs on easy lane {target}|{other} whispered focus u first {target}|{other} hates your badge {target}"),
    hype: D("easy clap right {ally}?|hand is illegal rn|clip this wave {ally}|not even worth blue shell|THREAT +{threat} still cruising|wave {wave} is free cardio|hold my drink {ally}|speedrunning stage {stage}|zero panic in {actName}|say cheese for Run Summary!"),
    mindgames: D("playing with my food rn|maybe spare... psych no|check pockets for Snatch!|guess if next shell's blue|end wave in 1 card if wanted|surrender while {ehpStr} remains|taped cards only get worse|{totalKills} before u felt brave|blink if u regret wave {wave}|choosing funniest lethal first"),
    weapon: D("{gunCount} gun(s) and zero chill|hello {magTotal}-round mag {target}|count blue shells ({blueCount})!|paid maxHP for this iron|custom grip, your name on it|got spares if I throw it|earplugs ready for CFA-44?|slap hits harder than u|whole defense budget here|roulette turned weather report"),
    absurd: D("onions UNDER sausage, fight me|lawyer is a bin chicken|legally own this trolley|came from behind bins 2am|can't hear u over Flybuys|tax-exempt in 14 realms|here for a $3.50 snag|unexpected item bagging area|ratio + L + evicted|microwaving my deck brb"),
    squad: D("{ally}, see these clowns?|carrying this fight {ally}!|clip next shot {ally}!|dibs rare drop {ally}?|avenge my wallet {ally}|teamwork dreams {ally}|finish before kebabs cool!|watch {target} panic {ally}!"),
    godFlex: D("{hp}/{maxHp} HP - give up {target}!|{blk} blk has own postcode|{buxStr}$ buys whole {actName}!|just built different stage {stage}|slap hits harder than boss|check top bar: I'm the boss|name's gone, just 'god.'|reverb on every click {target}|beat Satan, GOD, & stage {stage}|even Super Hell flinches!"),
    desperate: D("chill I'm on {hp} HP!|spare me, got a dog & 0$!|talk like civil citizens?|look behind u! *points*|time out forgot to heal!|buy u a snag to whiff!|draw?! please call draw!|don't look at {hp} HP!"),
    vsEnemy: {
      burglar: D("empty YOUR sack {target}!|mask to Cash Converters!|5$ theft is amateur {target}|stealing your HP bar!"),
      racoon: D("back in wheelie bin {target}!|no shinies, only hands!|washed hands in puddle & missed|put Coles bag down!"),
      drunkguy: D("seeing two of me {target}!|50/50 whiff champion!|drink tap water {target}|sleep behind RSL!"),
      goose: D("bread revoked {target}!|peace off? catch brick!|roast duck range {target}|big honk, slap range!"),
      pigeon: D("back to statue roof {target}|zero crumbs today!|missed twice called it flapping|two braincells fighting for 3rd"),
      binchicken: D("leave hot chips {target}!|bin juice smell 3 tiles away|even racoon laughs at u|squawk louder, call corporate!"),
      mallcop: D("8mph ain't catching me!|run straight past block!|badge faker than ID!|Boost Juice lost a cone!"),
      karen: D("plot twist: I AM manager!|no refunds, no mercy!|1-star from shadow realm|corporate on hold too!"),
      landlord: D("no tip, only eviction!|$650/wk for carpark? crazy|bond stays in my pocket!|fix own baseboards now!"),
      cryptobro: D("coin rugged itself {target}!|watching HP dip is fun!|right-clicked your NFT!|zero utility, getting cooked!"),
      floridaman: D("drop gator before jet hits|hold MY beer {target}|not top 5 crazy behind Coles|swamp magic vs blue shell!"),
      emu: D("not 1932, brought a jet!|dodge works once a turn!|brought taped slaps vs war!|history ends long-legs!"),
      taxauditor: D("Cayman account stays hidden!|punches are charity write-off|claimed jet as commute!|binders don't scare me!"),
      boss_megagoose: D("crown fits my shelf!|supreme honk = supreme L|biggest bird, biggest target|feathers flying all over!"),
      boss_manager: D("0-cost cards just to tease!|closing whole store!|security can't save shift!|policy says catch hands!"),
      boss_irs: D("still not paying taxes!|mega slap vs mega audit!|reboot your printer first!|file under total defeat!"),
      boss_merchant: D("down down HP goes!|looting aisle 4 now!|apron won't save forever!|cleanup on aisle YOU!"),
      boss_gunsmith: D("stay behind the anvil!|paid maxHP, taking {ehpStr}!|testing grip on your skull!|raiding forge free!"),
      hell_imp: D("back in lava puddle!|spuds aren't even spicy!|tiny intern energy!|even Satan skips u!"),
      hell_lawyer: D("shredding paperwork live!|can't out-scam {player}!|objection overruled by brick!|retainer is zero!"),
      hell_cerberus: D("3 heads, 0 braincells!|sit! catch this brick!|bad dog, off the bin!|triple L incoming!"),
      boss_satan: D("nice lanyard, taking Hell!|ATO worse than Hell!|fix the aircon boss!|666 degrees is mild!"),
      angel_bouncer: D("walking past velvet rope!|{player} owns stage {stage}!|shades cracked soon!|not on list? I AM list!"),
      biblical_wheel: D("400 eyes missed this slap!|I'm not afraid, u are!|spinning straight to 0 HP!|blink faster wheel!"),
      cloud_karen: D("HOA even in Heaven?!|take 1-star to purgatory!|lawn's fine, catch hands!|harp practice cancelled!"),
      boss_god: D("ignore {totalKills} kills, square up!|beat Hell, u're next!|font size won't save u!|no mercy from judgment!")
    }
  };

  window.GOOF_GRAMMAR = {
    openers: {
      cocky: D("easy work,|cute deck,|watch this,|not sweating,|bold move,|zero chance,|too slow,|nice try,"),
      panicking: D("WAIT,|OH GOD,|ABORT,|NO NO NO,|STOP {player},|CALL UBER,|HP SHAKING,|EMERGENCY,"),
      salty: D("seriously?!|oh come on,|pure cheese,|rigged RNG,|so foul,|zero skill,|cheap move,|robbery,"),
      unhinged: D("AHAHAHA!!|LET'S GO!!|MORE CHAOS!!|FULL SEND!!|NO BRAKES!!|CRANK IT!!|ZERO FEAR!!|BRING IT!!"),
      respectful: D("fair play,|respect,|clean play,|decent combo,|solid craft,|not bad,|sharp move,|earned that,"),
      existential: D("PLEASE SPARE ME,|I APOLOGIZE,|I SURRENDER,|I QUIT {actName},|.webp trembling,|FORGIVE ME,|NOPE,|MERCY,"),
      pitying: D("oof rough,|feel bad,|bless u,|yikes mate,|looking crispy,|awkward HP,|tough scene,|oh buddy,"),
      god: D("literal ant here,|mercy on {ehpStr} HP,|laying weapon down,|matchmaker hates me,"),
      overwhelming: D("uh oh,|bad odds,|sweating bullets,|illegal deck,|need backup,"),
      even: D("alright {player},|fair scrap,|square up,|here we go,|my turn soon,"),
      underdog: D("thread-hanging HP,|one sneeze away,|fragile vibes,|don't blink,"),
      doomed: D("misclicked boss?!|bold on {hp} HP,|check {emaxHpStr} HP,|smoke grenade ready?")
    },
    reactions: {
      cocky: D("hand won't crack {eblk} blk|next intent folds {player}|stage {stage} is mine|draw pile crying|tickled my pixels"),
      panicking: D("{ehpStr} HP unready for {lastCard}|red stamp hovering|THREAT +{threat} menace here|knees knocking hard|should've called sick"),
      salty: D("combo banned everywhere|of course topdecked it|{rc} relics = pay-to-win|stop hiding behind {blk} blk|pure rigged RNG"),
      unhinged: D("throw a jet, I dare u|chaos meter maxed in {actName}|every scratch wakes rage|bubble vibrating off screen|2am rules don't apply"),
      respectful: D("wave {wave} w/ {deck} takes grit|nasty {lastCard} setup|earned that {rep} title|clean {rc}-relic synergy|real scrap tonight"),
      existential: D("{hp}/{maxHp} HP vs my {ehpStr}|above my paygrade in {actName}|swings bounce off {blk} blk|leave .webp unharmed|{nrg} nrg breaks logic"),
      pitying: D("{hp}/{maxHp} HP looks crispy|skipped campfire on {hp}?|one tap to Run Summary|pocket change vs {emaxHpStr}|grab band-aids quick"),
      god: D("{hp} HP and {blk} blk break rules|cannot scratch {maxHp} HP|apologizing in advance"),
      overwhelming: D("rolling w/ {totalKills} kills|{rc} relics & {buxStr}$ stacked|facing {rep} on wave {wave}"),
      even: D("wave {wave} in {actName} close|card for card scrap|{ehpStr} vs {hp}/{maxHp}"),
      underdog: D("{hp} HP pure drama|one swing ends run|out of blk on wave {wave}"),
      doomed: D("{hp} HP vs {emaxHpStr} HP comedy|check {emaxHpStr} again!")
    },
    subjects: {
      aussieSetting: D("inside {actName}|on stage {stage}|in the middle of {actName}|right here in {actName}"),
      carparkSetting: D("behind Coles at 2am|by the trolley return|outside Bunnings"),
      carparkProp: D("a soggy Bunnings snag|a wobbly trolley|a lukewarm 2am kebab|a fake $100|a bouncing thong|a 30-ton jet|a glowing blue shell"),
      deckRoast: D("that {deck}-card pile|your {hand}-card circus|that {lastCard} nonsense|your {rc}-relic loadout"),
      statHorror: D("{hp}/{maxHp} HP|{blk} blk|{buxStr}$ coin|{nrg} nrg|{rc} relics"),
      cocky: D("zero threat|free coin|stage {stage} warmup"),
      panicking: D("max danger|DOM deletion|exit needed"),
      salty: D("cheese strat|deck abuse|pure robbery"),
      unhinged: D("2am adrenaline|zero safety|full mayhem"),
      respectful: D("high-level play|stage {stage} grit|sharp craft"),
      existential: D("tiny HP tragedy|hopeless odds|instant retirement"),
      pitying: D("{hp}-HP struggle|campfire regret|one-tap zone")
    },
    closers: {
      cocky: D("end turn and catch hands!|see u on Run Summary!|watch my intent!|still standing on {ehpStr} HP!"),
      panicking: D("please click empty!|no blue shells pls!|spare {ehpStr} HP!|open the exit!"),
      salty: D("absolute scam!|play fair once!|reporting to HR!|patch this!"),
      unhinged: D("SWING HARDER!|NO MERCY IN {actName}!|FULL CHAOS!|BRING THE JETS!"),
      respectful: D("show next move {player}.|block next swing.|good brawl so far.|see who blinks."),
      existential: D("take coin, walk past!|spare a humble PNG!|I yield! I yield!|mercy {player}!"),
      pitying: D("rest at next camp?|hope u drew heals.|watch my next hit!|try not to trip."),
      god: D("retiring forever!|spare my .webp!|just walk past me!"),
      overwhelming: D("send help to {actName}!|need a bigger shield!|go easy on {ehpStr} HP!"),
      even: D("bring next turn!|game on!|don't whiff now!"),
      underdog: D("one clean shot ends this!|don't blink on {hp} HP!"),
      doomed: D("smoke grenade still open!|good luck vs {emaxHpStr} HP!")
    },
    templates: {
      cocky: D("#opener# #reaction# - #closer#|#opener# fighting #deckRoast# #setting#? #closer#|#reaction# #setting#, #closer#"),
      panicking: D("#opener# #reaction#! #closer#|#opener# #subject# #setting# - #closer#|#opener# u brought #carparkProp# #setting#?! #closer#"),
      salty: D("#opener# #reaction# - #closer#|#opener# #deckRoast# #setting# is #subject#! #closer#"),
      unhinged: D("#opener# #reaction#! #closer#|#opener# #subject# #setting#! #closer#"),
      respectful: D("#opener# #reaction#. #closer#|#opener# #subject# #setting# - #closer#"),
      existential: D("#opener# #reaction#! #closer#|#opener# #statHorror# #setting#?! #closer#"),
      pitying: D("#opener# #reaction# - #closer#|#opener# #subject# #setting#... #closer#")
    },
    build: function (mood, powerTier, ctx) {
      const m = this.templates[mood] ? mood : "cocky";
      const t = this.openers[powerTier] ? powerTier : "even";
      const pick = (arr) => (Array.isArray(arr) && arr.length > 0 ? arr[Math.floor(Math.random() * arr.length)] : "");
      const safeCtx = ctx || {};
      const stageNum = Math.max(1, Number(safeCtx.stage) || Math.floor((Math.max(1, Number(safeCtx.wave) || 1) - 1) / 7) + 1);
      const isStage1Carpark = stageNum === 1;
      const choosePool = (bucket) => {
        const b = this[bucket];
        if (!b) return [];
        if (powerTier === "god" && b.god && Math.random() < 0.55) return b.god;
        if (powerTier === "doomed" && b.doomed && Math.random() < 0.55) return b.doomed;
        return b[m] || b[t] || b.cocky || [];
      };
      let out = pick(this.templates[m]);
      for (let depth = 0; depth < 4; depth++) {
        if (!out.includes("#")) break;
        out = out.replace(/#([a-zA-Z0-9_]+)#/g, (_, tok) => {
          if (tok === "opener") return pick(choosePool("openers"));
          if (tok === "reaction") return pick(choosePool("reactions"));
          if (tok === "closer") return pick(choosePool("closers"));
          if (tok === "setting") return pick(isStage1Carpark ? this.subjects.carparkSetting : this.subjects.aussieSetting);
          if (tok === "subject") return pick(this.subjects[m] || this.subjects.cocky);
          if (this.subjects[tok]) return pick(this.subjects[tok]);
          return "";
        });
      }
      out = out.replace(/\s+/g, " ").trim();
      return typeof formatDialogueLine === "function" ? formatDialogueLine(out, safeCtx) : out;
    }
  };

  window.updateEnemyMood = function (enemy) {
    if (!enemy || enemy.hp <= 0) return "cocky";
    const p = (typeof activePlayer === "function" ? activePlayer() : null) || (typeof viewedPlayer === "function" ? viewedPlayer() : null);
    const tier = window.getPowerTier(p, enemy);
    const hpPct = enemy.hp / Math.max(1, enemy.maxHp);
    const mem = state.waveMemory || {};
    if (enemy.typeId === "boss_gunsmith") {
      enemy._mood = tier === "god" ? "unhinged" : hpPct < 0.7 ? "unhinged" : "cocky";
      return enemy._mood;
    }
    if (enemy.typeId === "boss_merchant") {
      enemy._mood = tier === "god" ? "unhinged" : hpPct < 0.75 ? "unhinged" : enemy.statuses.annoyedAtk >= 2 ? "salty" : "cocky";
      return enemy._mood;
    }
    if (tier === "god") {
      enemy._mood = "existential";
      return enemy._mood;
    }
    if (tier === "overwhelming") {
      enemy._mood = enemy.typeId === "emu" ? "respectful" : "panicking";
      return enemy._mood;
    }
    if (tier === "doomed") {
      enemy._mood = "pitying";
      return enemy._mood;
    }
    if (enemy.statuses.annoyedAtk >= 3 || (enemy.totalHitsTaken || 0) >= 6) enemy._mood = "salty";
    else if (hpPct <= 0.25 || (mem.alliesKilled || 0) >= 2) enemy._mood = enemy.typeId === "emu" ? "respectful" : "panicking";
    else if (enemy.enraged || enemy.doubleNextAttack) enemy._mood = "unhinged";
    else enemy._mood = "cocky";
    return enemy._mood;
  };

  let lastChimeTs = 0;
  window.maybeAllyChimeIn = function (speaker, ctx = null, isPanic = false) {
    if (net.mode === "client") return;
    if (state.onTitleScreen || state.gameOver || state.pendingShop || state.pendingGunsmith || state.pendingCampfire || state.pendingEvent) return;
    const now = Date.now();
    if (now - lastChimeTs < 3000) return;
    const peers = livingEnemies().filter((e) => e !== speaker && e.statuses.stunned <= 0);
    if (peers.length === 0) return;
    if (Math.random() > (isPanic ? 0.6 : 0.38)) return;
    lastChimeTs = now;
    const genSnap = runGen;
    const peer = randomFrom(peers);
    const sTmpl = ENEMY_TYPES[speaker.typeId] || {};
    const baseAName = sTmpl.name || speaker.typeId;
    const samePeers = livingEnemies().filter((e) => e.typeId === speaker.typeId);
    const sameIdx = samePeers.indexOf(speaker);
    const aName = samePeers.length > 1 && sameIdx >= 0 ? `${baseAName} #${sameIdx + 1}` : baseAName;
    const spoken = String(speaker.dialog || "");
    setTimeout(() => {
      if (genSnap !== runGen) return;
      if (!peer || peer.hp <= 0 || !livingEnemies().includes(peer)) return;
      if (Date.now() < (peer._dialogLockUntil || 0)) return;
      if (state.busy || state.gameOver || state.pendingShop || state.pendingGunsmith || state.pendingCampfire || state.pendingEvent) return;
      const p = displayedPlayer();
      const isSuperPeer = peer.typeId === "boss_gunsmith" || peer.typeId === "boss_merchant";
      const tier = window.getPowerTier(p, peer);
      const mood = window.updateEnemyMood(peer);
      let pool;
      if (isSuperPeer) pool = ENEMY_REACTIONS.replyToAlly.superboss;
      else if (typeof getPlayerRepTitle === "function" && getPlayerRepTitle(p) === "god." && ENEMY_REACTIONS.replyToAlly.literalGod && Math.random() < 0.72) pool = ENEMY_REACTIONS.replyToAlly.literalGod;
      else if (tier === "god" || mood === "existential") pool = ENEMY_REACTIONS.replyToAlly.existential;
      else if (tier === "doomed" || mood === "pitying") pool = ENEMY_REACTIONS.replyToAlly.pity;
      else if (/GUNSMITH/i.test(spoken)) pool = ENEMY_REACTIONS.replyToAlly.gunsmith;
      else if (/BOSS BAR|DARK SOULS|BOSS MUSIC|TOP OF THE SCREEN/i.test(spoken)) pool = ENEMY_REACTIONS.replyToAlly.bossBar;
      else if (/GUN|REVOLVER|MAG|BLUE|CHAMBER|BULLET/i.test(spoken)) pool = ENEMY_REACTIONS.replyToAlly.gun;
      else if (/SLAP/i.test(spoken)) pool = ENEMY_REACTIONS.replyToAlly.slap;
      else if (isPanic || mood === "panicking") pool = ENEMY_REACTIONS.replyToAlly.panic;
      else if (mood === "salty") pool = ENEMY_REACTIONS.replyToAlly.beef;
      else if (mood === "cocky") pool = ENEMY_REACTIONS.replyToAlly.cocky;
      else pool = ENEMY_REACTIONS.replyToAlly.general;
      peer._skipChime = true;
      setEnemyDialog(peer, pool, true, getDialogueCtx(p, peer, { ...(ctx || {}), aName, other: aName }), true);
      peer._skipChime = false;
    }, 650);
  };

  window.DialogueLib.registerCatalog((cat, addMap) => {
    addMap("power gap", {
      godVsMortal: ENEMY_REACTIONS.powerGap.godVsMortal,
      mortalVsGod: ENEMY_REACTIONS.powerGap.mortalVsGod,
      playerVeryLowHp: ENEMY_REACTIONS.powerGap.playerVeryLowHp,
      bothOneHp: ENEMY_REACTIONS.powerGap.bothOneHp,
      zeroDmgFortress: ENEMY_REACTIONS.powerGap.zeroDmgFortress,
      massiveAnnoyed: ENEMY_REACTIONS.powerGap.massiveAnnoyed,
      plotArmorBounced: ENEMY_REACTIONS.powerGap.plotArmorBounced,
      pityingLowHp: ENEMY_REACTIONS.powerGap.pityingLowHp,
      stunnedPlayerMock: ENEMY_REACTIONS.powerGap.stunnedPlayerMock,
      highCoinShock: ENEMY_REACTIONS.powerGap.highCoinShock,
      magEmpty: ENEMY_REACTIONS.powerGap.magEmpty,
      magFull: ENEMY_REACTIONS.powerGap.magFull,
      magDevAbuse: ENEMY_REACTIONS.powerGap.magDevAbuse,
      hugeDeck50: ENEMY_REACTIONS.powerGap.hugeDeck50
    });
    addMap("taunts", window.PLAYER_TAUNT_PRESETS);
    const samples = [];
    ["cocky", "panicking", "salty", "unhinged", "respectful", "existential", "pitying"].forEach((mood) => {
      for (let i = 0; i < 3; i++) {
        samples.push({ tag: mood, line: window.GOOF_GRAMMAR.build(mood, mood === "existential" ? "god" : "even", null) });
      }
    });
    cat["grammar samples"] = samples;
  });
})();
