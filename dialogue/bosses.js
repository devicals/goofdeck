(function () {
  const { pushMany, ensureArr } = window.DialogueLib;

  Object.assign(ENEMY_REACTIONS.bossAmbient, {
    boss_megagoose: D("HONK! bow before carpark crown!|asphalt, trolleys, bread - all mine!|none out-honk the Mega Goose!|wings blot out Coles neon!|wait till half HP for TRUE honk!|surrender sandwiches maybe spare!"),
    boss_manager: D("stop 0-cost cards or +1 atk!|I am corporate, HR, and policy!|no refunds, no exchanges, no wins|every click is a write-up!|dealt with 10,000 Karens!|food court security on speed-dial!"),
    boss_irs: D("every card in {deck} itemized.|zero deductions, max penalty.|claim that {buxStr}$ coin?|resisting adds +1 ticket.|compliance mandatory.|final notice printing 3.. 2.. 1.."),
    boss_satan: D("stage {stage} Hell: zero aircon!|transferred straight from ATO!|lanyard says Eternal Boss!|every landlord reports to me!|lava parking is forever!|enjoy the downstairs shift!"),
    boss_god: D("reviewing {totalKills} kills {player}.|check sin count, be afraid!|cleared Coles, ATO, Hell - now me.|every slap logged on clipboard.|{deck} cards in Heaven? bold.|final judgment clocked in."),
    boss_merchant: D("prices down, HP down faster!|no shoplifting, no mercy aisle 4!|10M+ HP scaling, still swinging?|infinite stock, ammo, receipts!|cleanup on aisle YOU {player}!|Flybuys doesn't stop lead!|self-checkout locked!|running earns ADDCOUNT!"),
    boss_gunsmith: D("250M+ HP starts, 30-mag ends.|hear the anvil humming?|built every gun here, kept best.|grip costs maxHP, fight costs run.|{gunCount} gun(s) vs my shed? bold.|testing {ehpStr} HP - swing harder!|2X attacks, steel, zero discount.|addcounts grow when u run!")
  });

  Object.assign(ENEMY_REACTIONS.bossCardFallback, {
    boss_megagoose: D("HONK! barely ruffled plumage!|crown laughs at that {player}!|tickle vs carpark monarch!|royal feathers shrug it off!|crown didn't even budge!"),
    boss_manager: D("noted in HR file: unimpressive!|violates subsection 4!|no refunds for weak plays!|not impressed by that!|logged as warning!"),
    boss_irs: D("transaction logged. minimal wear.|audit continues on schedule.|zero deductible value detected.|chassis nominal. continuing.|insufficient damage."),
    boss_satan: D("barely warmer than coffee!|horns didn't scratch {player}!|management rejects that dmg!|nice try, still burning!|cute hit, my turn!"),
    boss_god: D("noted under weak swings.|halo absorbed that cleanly.|heaven remains unimpressed.|clouds barely stirred.|try harder, mortal."),
    boss_merchant: D("added to receipt {player}!|barely touched {ehpStr} HP!|still no refunds!|doesn't scan in my aisle!|CCTV loved that move!"),
    boss_gunsmith: D("barely chipped the furnace.|anvil didn't even blink.|forge something heavier.|{ehpStr} HP left, need more.|respectable, still my shed.")
  });

  Object.assign(ENEMY_REACTIONS.bossPhase2, {
    boss_megagoose: D("below half? ROYAL OVERDRIVE! HONK!|true wrath of Tip-Top crown!|feathers ablaze, zero mercy!|full waterfowl berserk!"),
    boss_manager: D("full corporate rage engaged!|calling district management!|Black Friday food-court mode!|no breaks, total lockdown!"),
    boss_irs: D("50% breached. max audit!|deductions revoked. ticket queued!|EOFY annihilation engaged.|penalty interest maximized."),
    boss_satan: D("thermostat cranked to 666!|executive rage +25 blk & spuds!|no polite onboarding left!|feel pure brimmstone!"),
    boss_god: D("biblically accurate overdrive!|+30 blk, +2 evade - judgment day!|you dare scratch the Almighty?!|maximum smite protocol!"),
    boss_merchant: D("double-checkout mode! +60 blk!|night-shift clearance special!|price check went nuclear!|register 7 opened for pain!"),
    boss_gunsmith: D("furnace turned to maximum!|+8N/+2B and +150 anvil guard!|nobody raids the forge free!|blast furnace wide open!")
  });

  Object.assign(ENEMY_REACTIONS.bossRelicQuips, {
    boss_gunsmith: {
      instaloader: D("cute autoloader vs 30-mag!|free shells? bring free HP!"),
      speedloader: D("I sell better triggers back room!"),
      hollow_points: D("amateur wood vs forge grip."),
      brass_knuckles: D("scrap metal vs tempered steel?"),
      cardboard_box: D("cardboard in a forge? crispy!"),
      duct_tape_roll: D("tape hurts my blacksmith soul."),
      lucky_coin: D("collect coins for my addcounts."),
      bandaid_box: D("band-aid won't patch an anvil!"),
      vip_card: D("Coles coupons void here!"),
      oily_rags: D("oil inside a forge? rookie!"),
      toxic_barrel: D("keep acid off my anvil!"),
      rubber_gloves: D("skip stun, break HP instead."),
      espresso: D("caffeine won't dent steel."),
      extra_pocket: D("still 2-slot guns unless paid."),
      loaded_dice: D("extra round? I got 30."),
      infinite_coffee: D("draw loops crack {ehpStr} HP?"),
      god_mode: D("admin shield? stress-testing it!"),
      infinite_money: D("good, mods aren't cheap!"),
      air_superiority: D("jet in backyard forge? respect."),
      nuclear_dice: D("tampered pin! I know steel."),
      one_punch: D("cute glove vs tempered steel."),
      copy_machine: D("craftsmen forge, not photocopy!"),
      time_freeze: D("freezing time in forge? cheeky."),
      bottomless_deck: D("library won't out-shoot my mag."),
      dual_wield_god: D("admin armory? test my steel!"),
      gold_trigger: D("gold's soft; I prefer iron."),
      mega_pockets: D("apron holds 30 forged rounds."),
      voodoo_doll: D("creepy doll away from anvil!"),
      rusty_horseshoe: D("I'd re-forge that better."),
      black_credit_card: D("Coles card dead in smithy!"),
      self_checkout_scanner: D("stole Coles scanner too? busy!"),
      coles_manager_key: D("beat Merchant? getting serious!"),
      infinite_apron: D("Merchant's apron! where is he?"),
      loyalty_platinum: D("Flybuys buys zero steel here."),
      down_down_stamp: D("Coles gimmicks at the door!"),
      coles_trolley_pass: D("cute trophy vs {ehpStr} HP."),
      forge_heart: D("WHERE'D U GET MY FORGE HEART?!"),
      eternal_blueprint: D("HEY! MY BLUEPRINT! back!"),
      molten_trigger: D("molten trigger? u smith well."),
      smith_apron: D("my own lead apron? cheeky!"),
      slag_furnace: D("my slag design in my shed?!"),
      necromancer_ring: D("takes more than magic for {ehpStr}."),
      default: D("nice trinket, won't dent {emaxHpStr}!|test shiny gear vs 2X steel!")
    },
    boss_merchant: {
      instaloader: D("unlicensed rig! head office!"),
      vip_card: D("coupon void while punching me!"),
      infinite_money: D("register rejects fake Flybuys!"),
      duct_tape_roll: D("aisle 9 tape won't save u!"),
      god_mode: D("shoplift still goes on file!"),
      coles_manager_key: D("HOW HAVE MY REGISTER KEY?!"),
      infinite_apron: D("THIEF! THAT'S MY APRON!"),
      lucky_coin: D("no bonus for hitting staff!"),
      speedloader: D("fancy trick, still locked in!"),
      one_punch: D("away from deli glass!"),
      copy_machine: D("photocopying coupons? fraud!"),
      time_freeze: D("checkout alarm never freezes!"),
      black_credit_card: D("declined - punched the owner!"),
      self_checkout_scanner: D("put aisle 2 scanner back!"),
      forge_heart: D("raided Gunsmith too?! insane!"),
      molten_trigger: D("away from frozen peas!"),
      necromancer_ring: D("still need firepower aisle 4!"),
      default: D("cute relic, still inside Coles!|no Flybuys for hitting staff!")
    },
    boss_megagoose: { default: D("HONK! trinkets mean nothing!|keep relics, drop bread!") },
    boss_manager: {
      vip_card: D("coupon expired & confiscated!"),
      default: D("unauthorised relic! write-up!|nice trinket, still fired!")
    },
    boss_irs: {
      lucky_coin: D("extra coin raises tax bracket."),
      infinite_money: D("unreported minting. max fine."),
      default: D("undeclared artifact logged.|relic added to taxable income.")
    },
    boss_satan: {
      hell_credit: D("my own credit card? respect!"),
      devils_pitchfork: D("hey my spare pitchfork!"),
      angel_wings: D("feathers out of my basement!"),
      default: D("shiny trinket, still burning!|relics don't break Hell leases!")
    },
    boss_god: {
      angel_wings: D("unauthorised flight gear."),
      halo_ring: D("plastic halo grants zero VIP."),
      hell_credit: D("Hell card in Heaven? audit!"),
      default: D("mortal trinkets fade before me.|logged as material greed.")
    },
    genericBoss: D("cute relic vs a boss!|fancy gear won't save u!|trinket vs stage {stage} boss?")
  });

  Object.assign(ENEMY_REACTIONS.bossRepComments, {
    bossSlayer: D("beat {bossName}? warm-up.|{bossName} got sloppy, not me."),
    merchantSlayer: D("cleared Coles guy? no holding back.|10M+ HP down earned brief respect."),
    gunsmithSlayer: D("beat GUNSMITH?! sweating a bit.|250M+ HP felled - real fight now."),
    warCriminal: D("war crime deck? let's test it.|many notches - add one loss."),
    billionaire: D("{buxStr}$ coin? spend before I take.|rich foes make best brawls."),
    slapMaster: D("slap people dead? try slapping me."),
    endlessLegend: D("wave {wave} vet? hate rookies."),
    pacifist: D("spared mobs? no mercy back."),
    foodHealer: D("heal foes for clips? try healing ME.")
  });

  Object.assign(ENEMY_REACTIONS.merchantSpecial, {
    surviveGun: D("{dmgStr} dmg?! barely a scratch!|cute iron kid, check mine!|need way more than {dmgStr}!|millions left in stock!"),
    reload: D("infinite ammo stocked! *clack*|down down, bullets loaded!|restocking cylinder, no refund!|fresh shells from aisle 9!"),
    shootHit: D("price check: PAIN!|thanks for shopping Coles!|receipt printed in lead!|down down, HP down!"),
    shootBlue: D("blue-light clearance! everyone duck!|aisle-wide blue shell special!|party discount on lead!"),
    shootClick: D("*click* out of stock chamber!|empty slot, next has your name!|raincheck on that round!"),
    snatchedAmmo: D("hey my bullet! infinite stock!|free sample, need a miracle!|thousands more in back!")
  });

  Object.assign(ENEMY_REACTIONS.gunsmithSpecial, {
    intro: D("step to the anvil {player}!|pry forge off {emaxHpStr} HP!|forged revolvers - watch mine!|thought Merchant was tough?"),
    hurt: D("barely dented anvil!|still {ehpStr} HP left!|good temper on that hit!|anvil guard holding!"),
    surviveGun: D("{dmgStr}?! I BUILD those guns!|shot {emaxHpStr} with a revolver?!|cute shell vs 30-round mag!"),
    usingMyGun: D("shooting me with MY upgrade?!|should've charged more maxHP!|audacity using my steel on me!"),
    killedMerchant: D("dropped Merchant? I avenge him!|raided Coles, survive the forge!"),
    magDump: D("3 rounds, zero hesitation!|full-auto forged justice!|count past 6 {player}!"),
    blueBarrage: D("blue-hot forge barrage!|straight from blue flame!"),
    reload: D("fresh mag + anvil guard!|clack-clack! fresh brass!|never dry in my own shed!"),
    anvilSlam: D("200kg anvil meets skull!|half block gone + STUN!"),
    forgeToll: D("workshop fee -25$ + spud!|oil up, turn ain't done!"),
    escaped: D("run! +50% addcount next grip!|never forget forge runners!"),
    slap: D("{dmgStr} slap vs {emaxHpStr} HP? bold!")
  });

  Object.assign(ENEMY_REACTIONS.blackMagic, {
    merchantRevived: D("killed me, necromanced, want deals?! +50%!|dragged from Coles heaven?! markup!|necromancy breaks store policy!|back on shift? paying double!"),
    gunsmithRevived: D("necromanced {emaxHpStr} HP for grips?! +100%!|dug me up? prices doubled!|anvil hot and so am I!|chalk-circle revival = double blood!"),
    witnessRevive: D("revived a boss just to shop?!|necromancy behind Coles is wild!|summoned dead for gun grips lol|even occultist thinks that's unhinged")
  });

  pushMany(ensureArr(ENEMY_REACTIONS.bossAmbient, "boss_satan"), "bring your best brimmstone proof!");
})();
