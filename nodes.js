function hideTitleScreen() {
  state.onTitleScreen = false;
  if (els.titleScreen) els.titleScreen.classList.add("hidden");
}

function showTitleScreen() {
  state.onTitleScreen = true;
  if (!els.titleScreen) return;
  if (typeof applyArenaTheme === "function") applyArenaTheme();
  loadArt("webp/curtains.webp", (url) => {
    if (els.titleScreen) {
      els.titleScreen.style.backgroundImage = `radial-gradient(circle at 50% 44%, rgba(0,0,0,0.18), rgba(0,0,0,0.72)), url("${url}")`;
      els.titleScreen.style.backgroundSize = "cover";
      els.titleScreen.style.backgroundPosition = "center";
      els.titleScreen.style.backgroundRepeat = "no-repeat";
    }
  });

  const actions = document.getElementById("title-actions");
  if (!actions) return;
  actions.innerHTML = "";

  const store = typeof getLocalSlotsStore === "function" ? getLocalSlotsStore() : null;
  const activeSid = (typeof accountState !== "undefined" && accountState.activeSlot) || "1";
  const activeSave = store && store.slots ? store.slots[activeSid] : null;
  const canResume = Boolean(
    activeSave &&
      activeSave.snapshot &&
      !activeSave.snapshot.gameOver &&
      !activeSave.snapshot.pendingClassPick
  );

  if (canResume) {
    const cls = CLASS_LIBRARY[activeSave.classId || "goofball"];
    const pCount = activeSave.snapshot.players.length;
    const isCoopSave = Boolean(activeSave.isMultiplayer || activeSave.isOnline || pCount > 1);
    const contBtn = document.createElement("button");
    contBtn.className = "modal-btn modal-btn-green title-big-btn";
    contBtn.textContent = isCoopSave
      ? `HOST SAVED CO-OP SLOT ${activeSid} (W${activeSave.wave || 1} • ${pCount}P)`
      : `CONTINUE SLOT ${activeSid} (W${activeSave.wave || 1} • ${cls ? cls.name : "Goofball"})`;
    contBtn.onclick = () => {
      playSfx("card", false);
      if (isCoopSave && typeof hostResumeSaveRoom === "function") {
        hideTitleScreen();
        hostResumeSaveRoom(activeSave, activeSid);
      } else {
        hideTitleScreen();
        restoreRunFromPayload(activeSave, null);
      }
    };
    actions.appendChild(contBtn);
  }

  const playBtn = document.createElement("button");
  playBtn.className = `modal-btn ${canResume ? "" : "modal-btn-green "}title-big-btn`;
  playBtn.textContent = canResume ? "NEW SOLO RUN" : "PLAY SOLO";
  playBtn.onclick = () => {
    playSfx("card", false);
    hideTitleScreen();
    startNewRun();
  };
  actions.appendChild(playBtn);

  const row = document.createElement("div");
  row.className = "title-sub-row";

  const onlineBtn = document.createElement("button");
  onlineBtn.className = "modal-btn modal-btn-blue";
  onlineBtn.textContent = "ONLINE CO-OP";
  onlineBtn.onclick = () => {
    playSfx("card", false);
    net.statusMsg = "";
    showOnlineModal();
  };
  row.appendChild(onlineBtn);

  const dexBtn = document.createElement("button");
  dexBtn.className = "modal-btn";
  dexBtn.textContent = "GOOFDEX";
  dexBtn.onclick = () => {
    playSfx("card", false);
    showGoofdexModal("cards");
  };
  row.appendChild(dexBtn);

  const setBtn = document.createElement("button");
  setBtn.className = "modal-btn";
  setBtn.textContent = "SETTINGS / SAVES";
  setBtn.onclick = () => {
    playSfx("card", false);
    accountState.statusMsg = "";
    showSettingsModal("general");
  };
  row.appendChild(setBtn);

  actions.appendChild(row);
  els.titleScreen.classList.remove("hidden");
}

let dexCardRarity = "all";

function showGoofdexModal(tab = "cards") {
  state.modalMode = "viewer";
  const box = els.modalOverlay.querySelector(".modal-box");
  if (box) {
    box.classList.add("dex-modal-map");
    loadArt("webp/bg_map.webp", (url) => {
      if (box.classList.contains("dex-modal-map")) {
        box.style.backgroundImage = `linear-gradient(rgba(248,241,216,0.78), rgba(248,241,216,0.84)), url("${url}")`;
        box.style.backgroundSize = "cover";
        box.style.backgroundPosition = "center";
      }
    });
  }
  els.modalTitle.textContent = "GOOFDEX";
  els.modalSubtitle.textContent = "cards, enemies, relics & classes";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  if (typeof codexMark === "function") {
    const curP = viewedPlayer();
    if (curP) {
      (curP.relics || []).forEach((rid) => codexMark("relics", rid));
      (curP.masterDeck || []).forEach((c) => codexMark("cards", c.id));
      (curP.hand || []).forEach((c) => codexMark("cards", c.id));
      if (curP.hasGun) codexMark("cards", "gun");
      if (Array.isArray(curP.guns) && curP.guns.some((g) => g.hasMag)) codexMark("cards", "gun_mag");
    }
    (state.enemies || []).forEach((en) => codexMark("enemies", en.typeId));
  }
  const codex = typeof getCodexData === "function" ? getCodexData() : { cards: [], enemies: [], relics: [], events: [] };
  const canSeeDev = typeof isErrorDev === "function" && isErrorDev();
  const visibleRelicsTotal = Object.values(RELIC_LIBRARY).filter((r) => !r.devOnly || canSeeDev).length;
  const seenCardsCount = codex.cards.filter((id) => CARD_LIBRARY[id]).length;
  const seenEnemiesCount = codex.enemies.filter((id) => ENEMY_TYPES[id]).length;
  const seenRelicsCount = codex.relics.filter((id) => RELIC_LIBRARY[id] && (!RELIC_LIBRARY[id].devOnly || canSeeDev)).length;

  const tabs = document.createElement("div");
  tabs.className = "tab-bar";
  [
    { id: "cards", label: `Cards (${seenCardsCount}/${Object.keys(CARD_LIBRARY).length})` },
    { id: "enemies", label: `Enemies (${seenEnemiesCount}/${Object.keys(ENEMY_TYPES).length})` },
    { id: "relics", label: `Relics (${seenRelicsCount}/${visibleRelicsTotal})` },
    { id: "classes", label: `Classes (${Object.keys(CLASS_LIBRARY).length})` }
  ].forEach((t) => {
    const b = document.createElement("button");
    b.className = `tab-btn${tab === t.id ? " active" : ""}`;
    b.textContent = t.label;
    b.onclick = () => showGoofdexModal(t.id);
    tabs.appendChild(b);
  });
  els.modalCustom.appendChild(tabs);

  if (tab === "cards") {
    const p = viewedPlayer() || createPlayer("P1");
    const filterBar = document.createElement("div");
    filterBar.className = "dex-filter-bar";
    ["all", "common", "uncommon", "rare", "curse", "special"].forEach((r) => {
      const fb = document.createElement("button");
      fb.className = `dev-mini-btn${dexCardRarity === r ? "" : " dev-btn-muted"}`;
      fb.textContent = r.toUpperCase();
      fb.onclick = () => {
        dexCardRarity = r;
        showGoofdexModal("cards");
      };
      filterBar.appendChild(fb);
    });
    els.modalCustom.appendChild(filterBar);

    const grid = document.createElement("div");
    grid.className = "dex-grid";

    const rarRank = { common: 0, uncommon: 1, rare: 2, special: 3, curse: 4 };
    Object.values(CARD_LIBRARY)
      .filter((c) => dexCardRarity === "all" || c.rarity === dexCardRarity)
      .sort((a, b) => {
        const ra = rarRank[a.rarity] !== undefined ? rarRank[a.rarity] : 9;
        const rb = rarRank[b.rarity] !== undefined ? rarRank[b.rarity] : 9;
        if (ra !== rb) return ra - rb;
        return a.name.localeCompare(b.name);
      })
      .forEach((def) => {
        const isSeen = codex.cards.includes(def.id);
        const cardObj = makeCard(def.id, 1);
        const box = document.createElement("div");
        box.className = isSeen
          ? `dex-item${def.rarity === "rare" ? " dex-boss" : def.curse ? " dex-curse" : ""}`
          : "dex-item dex-locked";

        const thumb = document.createElement("div");
        thumb.className = "dex-thumb";
        thumb.textContent = def.fallbackEmoji || "🃏";

        const imgPath = def.getImage ? def.getImage(p) : def.image;
        if (imgPath) {
          loadArt(imgPath, (url) => {
            const im = document.createElement("img");
            im.src = url;
            im.loading = "lazy";
            im.alt = isSeen ? def.name : "???";
            if (!isSeen) im.draggable = false;
            thumb.innerHTML = "";
            thumb.appendChild(im);
          });
        }

        const info = document.createElement("div");
        info.className = "dex-info";
        if (isSeen) {
          const badgeTxt = def.power ? "POWER" : def.curse ? "CURSE" : def.rarity.toUpperCase();
          info.innerHTML = `<strong>${escapeHtml(def.name)} <span class="dex-badge rar-${def.rarity}">${badgeTxt}</span> <span class="dex-seen-tag is-seen">SEEN</span></strong>
            <div class="dex-sub">Cost: ${def.cost} NRG</div>
            <div class="dex-desc">${escapeHtml(getCardDesc(cardObj, p, true, false))}</div>`;
        } else {
          info.innerHTML = `<strong>??? <span class="dex-seen-tag is-locked">LOCKED</span></strong>
            <div class="dex-sub">Cost: ? NRG</div>
            <div class="dex-desc">Encounter this card to reveal.</div>`;
        }

        box.appendChild(thumb);
        box.appendChild(info);
        grid.appendChild(box);
      });

    els.modalCustom.appendChild(grid);
  } else if (tab === "enemies") {
    const grid = document.createElement("div");
    grid.className = "dex-grid";
    Object.values(ENEMY_TYPES)
      .sort((a, b) => {
        const ta = a.bossOnly ? 99 : a.tier || 1;
        const tb = b.bossOnly ? 99 : b.tier || 1;
        if (ta !== tb) return ta - tb;
        return (a.name || a.id).localeCompare(b.name || b.id);
      })
      .forEach((et) => {
        const isSeen = codex.enemies.includes(et.id);
        const box = document.createElement("div");
        box.className = isSeen ? `dex-item${et.bossOnly ? " dex-boss" : ""}` : "dex-item dex-locked";
        const thumb = document.createElement("div");
        thumb.className = "dex-thumb";
        thumb.textContent = et.emoji || "💀";
        const setThumb = (url) => {
          const im = document.createElement("img");
          im.src = url;
          im.loading = "lazy";
          im.alt = isSeen ? (et.name || et.id) : "???";
          if (!isSeen) im.draggable = false;
          thumb.innerHTML = "";
          thumb.appendChild(im);
        };
        loadArt(et.image, setThumb, false, () => {
          if (et.fallbackImage) loadArt(et.fallbackImage, setThumb);
        });
        const info = document.createElement("div");
        info.className = "dex-info";
        if (isSeen) {
          const tierTxt = et.isGunsmith ? "SUPERBOSS" : et.isMerchant ? "SECRET BOSS" : et.bossOnly ? "BOSS" : `TIER ${et.tier}`;
          const hpDisp = typeof fmtBigNum === "function" ? fmtBigNum(et.maxHp) : String(et.maxHp);
          info.innerHTML = `<strong>${escapeHtml(et.name || et.id)} <span class="dex-badge">${tierTxt}</span> <span class="dex-seen-tag is-seen">SEEN</span></strong>
            <div class="dex-sub">Base HP: ${hpDisp}${et.startBlock ? ` • Start BLK: ${et.startBlock}` : ""}</div>
            <div class="dex-desc">${escapeHtml(et.trait)}</div>`;
        } else {
          info.innerHTML = `<strong>??? <span class="dex-seen-tag is-locked">LOCKED</span></strong>
            <div class="dex-sub">Base HP: ???</div>
            <div class="dex-desc">Encounter this enemy to reveal.</div>`;
        }
        box.appendChild(thumb);
        box.appendChild(info);
        grid.appendChild(box);
      });
    els.modalCustom.appendChild(grid);
  } else if (tab === "relics") {
    const grid = document.createElement("div");
    grid.className = "dex-grid";
    Object.values(RELIC_LIBRARY)
      .filter((r) => !r.devOnly || canSeeDev)
      .sort((a, b) => {
        const ra = a.devOnly ? 2 : a.boss ? 1 : 0;
        const rb = b.devOnly ? 2 : b.boss ? 1 : 0;
        if (ra !== rb) return ra - rb;
        return a.name.localeCompare(b.name);
      })
      .forEach((r) => {
        const isSeen = codex.relics.includes(r.id);
        const box = document.createElement("div");
        if (isSeen) {
          const tag = r.devOnly ? ' <span class="dex-badge">DEV</span>' : r.gunsmith ? ' <span class="dex-badge badge-smith">GUNSMITH</span>' : r.merchant ? ' <span class="dex-badge badge-merch">MERCHANT</span>' : r.boss ? ' <span class="dex-badge">BOSS</span>' : "";
          box.className = `dex-item${r.devOnly ? " dex-dev" : r.gunsmith ? " dex-gunsmith" : r.merchant ? " dex-merchant" : r.boss ? " dex-boss" : ""}`;
          box.innerHTML = `<div class="dex-info">
            <strong>${escapeHtml(r.name)}${tag} <span class="dex-seen-tag is-seen">SEEN</span></strong>
            <div class="dex-desc">${escapeHtml(r.desc)}</div>
          </div>`;
        } else {
          box.className = "dex-item dex-locked";
          box.innerHTML = `<div class="dex-locked-icon">?</div>
            <div class="dex-info">
              <strong>??? <span class="dex-seen-tag is-locked">LOCKED</span></strong>
              <div class="dex-desc">Discover this relic to reveal.</div>
            </div>`;
        }
        grid.appendChild(box);
      });
    els.modalCustom.appendChild(grid);
  } else {
    const grid = document.createElement("div");
    grid.className = "dex-grid";
    Object.values(CLASS_LIBRARY)
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((cls) => {
        const box = document.createElement("div");
        box.className = "dex-item dex-class-item";
        const thumb = document.createElement("div");
        thumb.className = "dex-thumb dex-class-thumb";
        thumb.textContent = cls.emoji || "🤪";
        if (cls.portrait) {
          loadArt(cls.portrait, (url) => {
            thumb.innerHTML = `<img src="${url}" alt="${cls.name}" />`;
          });
        }
        const info = document.createElement("div");
        info.className = "dex-info";
        info.innerHTML = `<strong>${cls.name}</strong>
          <div class="dex-sub">${cls.hp} HP • ${cls.bux} le coin • ${cls.bullets} bullet${cls.bullets === 1 ? "" : "s"}</div>
          <div class="dex-passive-line"><strong>${cls.passiveName}:</strong> ${cls.passiveDesc}</div>
          <div class="dex-desc">${cls.desc}</div>
          ${cls.debuff ? `<div class="dex-debuff-line">${cls.debuff}</div>` : ""}`;
        box.appendChild(thumb);
        box.appendChild(info);
        grid.appendChild(box);
      });
    els.modalCustom.appendChild(grid);
  }

  const closeBtn = document.createElement("button");
  closeBtn.className = "modal-btn";
  closeBtn.textContent = "close";
  closeBtn.onclick = closeModal;
  els.modalActions.appendChild(closeBtn);
  els.modalOverlay.classList.remove("hidden");
}

function applyClassChoice(playerIdx, classId) {
  if (!state.pendingClassPick || state.pendingClassPick.donePlayers[playerIdx]) return;
  const p = state.players[playerIdx];
  const cls = CLASS_LIBRARY[classId];
  if (!p || !cls) return;

  p.classId = cls.id;
  p.hp = cls.hp;
  p.maxHp = cls.hp;
  p.bux = cls.bux;
  p.gunBullets = cls.bullets;
  p.gunBluePos = 0;
  p.guns = [createGun({ bullets: cls.bullets })];
  p.masterDeck = cls.deck.map((id) => makeCard(id));
  p.relics = [];
  if (cls.relic) {
    p.relics.push(cls.relic);
  } else if (cls.randomRelic) {
    giveRandomRelic(p, false);
  }

  state.pendingClassPick.donePlayers[playerIdx] = true;
  playSfx("card");
  checkClassPickComplete();
}

function checkClassPickComplete() {
  if (!state.pendingClassPick) return;
  const connected = activeConnectedPlayers();
  const allDone = connected.every(
    (pl) => state.pendingClassPick.donePlayers[state.players.indexOf(pl)]
  );
  if (allDone) {
    state.pendingClassPick = null;
    startBattle(1, "fight");
  } else {
    syncOnline();
    render();
    syncModalsFromState();
  }
}

function showClassPickModal() {
  hideTitleScreen();
  if (state.modalMode && state.modalMode !== "viewer") {
    closeModal();
  }
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const isDone = Boolean(state.pendingClassPick.donePlayers[myIdx]);

  els.arenaNode.innerHTML = "";

  const titleBar = document.createElement("div");
  titleBar.className = "arena-title-bar";
  titleBar.innerHTML = `<h2>choose your goofball</h2><p>${
    isDone ? "waiting for teammates to pick..." : "each class has a unique passive & starting loadout"
  }</p>`;
  els.arenaNode.appendChild(titleBar);

  if (isDone) return;

  const grid = document.createElement("div");
  grid.className = "class-grid";

  Object.values(CLASS_LIBRARY).forEach((cls) => {
    const card = document.createElement("div");
    card.className = "class-card";

    const relicText = cls.relic
      ? `Relic: ${RELIC_LIBRARY[cls.relic].name}`
      : cls.randomRelic
      ? "Relic: 1 Random"
      : "Relic: None";
    const debuffHtml = cls.debuff ? `<div class="class-debuff">${cls.debuff}</div>` : "";

    const faceWrap = document.createElement("div");
    faceWrap.className = "class-emoji";
    faceWrap.textContent = cls.emoji || "🤪";
    if (cls.portrait) {
      loadArt(cls.portrait, (url) => {
        faceWrap.innerHTML = `<img src="${url}" class="class-portrait-img" alt="${cls.name}" />`;
      });
    }

    card.appendChild(faceWrap);

    const body = document.createElement("div");
    body.className = "class-card-body";
    body.innerHTML = `
      <h3>${cls.name}</h3>
      <div class="class-stats">${cls.hp} HP • ${cls.bux} le coin • ${cls.bullets} bullet${cls.bullets === 1 ? "" : "s"}</div>
      <div class="class-passive"><strong>${cls.passiveName}:</strong> ${cls.passiveDesc}</div>
      <div class="class-desc">${cls.desc}</div>
      ${debuffHtml}
      <div class="class-stats">${relicText}</div>
    `;
    card.appendChild(body);

    card.onclick = () => {
      if (net.mode === "client") {
        sendClientAction({ action: "pickClass", classId: cls.id });
      } else {
        applyClassChoice(myIdx, cls.id);
      }
    };
    grid.appendChild(card);
  });

  els.arenaNode.appendChild(grid);

  const randBtn = document.createElement("button");
  randBtn.className = "modal-btn";
  randBtn.textContent = "pick random";
  randBtn.onclick = () => {
    const pick = randomFrom(Object.values(CLASS_LIBRARY)).id;
    if (net.mode === "client") {
      sendClientAction({ action: "pickClass", classId: pick });
    } else {
      applyClassChoice(myIdx, pick);
    }
  };
  els.arenaNode.appendChild(randBtn);
  log("pick your starting loadout");
}

function giveRandomRelic(p, includeBoss = false) {
  const pool = Object.values(RELIC_LIBRARY).filter(
    (r) => !r.devOnly && !r.merchant && !r.gunsmith && (!r.boss || includeBoss)
  );
  if (pool.length === 0) return null;
  const pick = randomFrom(pool);
  p.relics.push(pick.id);
  if (typeof codexMark === "function") codexMark("relics", pick.id);
  return pick;
}

function rollRelicChoices(p, isBoss) {
  let pool = Object.values(RELIC_LIBRARY).filter(
    (r) => !r.devOnly && !r.merchant && !r.gunsmith && (isBoss ? r.boss : !r.boss)
  );
  if (pool.length === 0) {
    pool = Object.values(RELIC_LIBRARY).filter((r) => !r.devOnly && !r.merchant && !r.gunsmith);
  }
  return shuffle(pool).slice(0, 3).map((r) => r.id);
}

function getEligibleDraftPlayers() {
  const list = Array.isArray(state.lastRelicEligible) ? state.lastRelicEligible : null;
  return state.players
    .map((pl, i) => ({ pl, i }))
    .filter(({ pl, i }) => !pl.disconnected && pl.hp > 0 && (!list || list.includes(i)))
    .map(({ i }) => i);
}

function getSlotConflicts(picksObj, eligible) {
  const counts = {};
  eligible.forEach((idx) => {
    const slot = picksObj[idx];
    if (slot !== undefined && slot !== null && slot !== "skip") {
      counts[slot] = (counts[slot] || 0) + 1;
    }
  });
  return counts;
}

function startRelicQueue(startIdx, isBoss, isMerchant = false, isGunsmith = false) {
  state.busy = false;
  if (els.effectBanner) {
    if (typeof bannerTimeoutTimer !== "undefined") clearTimeout(bannerTimeoutTimer);
    els.effectBanner.classList.add("hidden");
  }
  const eligible = getEligibleDraftPlayers();
  if (eligible.length === 0) {
    state.pendingRelicPick = null;
    state.lastRelicEligible = null;
    startRewardQueue(0);
    return;
  }
  const targetCount = Math.max(3, eligible.length + 1);
  let pool;
  if (isGunsmith) {
    pool = shuffle(Object.values(RELIC_LIBRARY).filter((r) => r.gunsmith));
    if (pool.length < targetCount) {
      const extra = shuffle(Object.values(RELIC_LIBRARY).filter((r) => r.merchant && !pool.includes(r)));
      pool = [...pool, ...extra];
    }
  } else if (isMerchant) {
    pool = shuffle(Object.values(RELIC_LIBRARY).filter((r) => r.merchant));
    if (pool.length < targetCount) {
      const extra = shuffle(Object.values(RELIC_LIBRARY).filter((r) => r.boss && !pool.includes(r)));
      pool = [...pool, ...extra];
    }
  } else {
    pool = shuffle(Object.values(RELIC_LIBRARY).filter((r) => !r.devOnly && !r.merchant && !r.gunsmith && (isBoss ? r.boss : !r.boss)));
    if (pool.length < targetCount) {
      const extra = shuffle(Object.values(RELIC_LIBRARY).filter((r) => !r.devOnly && !r.merchant && !r.gunsmith && !pool.includes(r)));
      pool = [...pool, ...extra];
    }
  }
  const choices = pool.slice(0, targetCount).map((r) => r.id);
  if (choices.length === 0) {
    state.pendingRelicPick = null;
    startRewardQueue(0);
    return;
  }
  state.pendingRelicPick = {
    shared: true,
    isBoss: Boolean(isBoss),
    isMerchant: Boolean(isMerchant),
    isGunsmith: Boolean(isGunsmith),
    eligible,
    choices,
    picks: {},
    confirmed: {}
  };
  syncOnline();
  render();
  syncModalsFromState();
}

function applySharedRelicPick(playerIdx, slot) {
  const pr = state.pendingRelicPick;
  if (!pr || !pr.eligible.includes(playerIdx)) return;
  const activeElig = pr.eligible.filter((i) => state.players[i] && !state.players[i].disconnected && state.players[i].hp > 0);
  if (activeElig.length <= 1) {
    pr.picks[playerIdx] = slot;
    pr.confirmed[playerIdx] = true;
    playSfx("card");
    checkSharedRelicComplete();
    return;
  }
  if (pr.picks[playerIdx] === slot) {
    delete pr.picks[playerIdx];
    delete pr.confirmed[playerIdx];
  } else {
    pr.picks[playerIdx] = slot;
    delete pr.confirmed[playerIdx];
  }
  playSfx("card");
  syncOnline();
  render();
  syncModalsFromState();
}

function applySharedRelicConfirm(playerIdx) {
  const pr = state.pendingRelicPick;
  if (!pr || !pr.eligible.includes(playerIdx)) return;
  if (pr.confirmed[playerIdx]) {
    delete pr.confirmed[playerIdx];
    playSfx("card");
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }
  const slot = pr.picks[playerIdx];
  if (slot === undefined || slot === null) return;
  const counts = getSlotConflicts(pr.picks, pr.eligible);
  if (slot !== "skip" && counts[slot] > 1) return;
  pr.confirmed[playerIdx] = true;
  playSfx("card");
  checkSharedRelicComplete();
}

function checkSharedRelicComplete() {
  const pr = state.pendingRelicPick;
  if (!pr) return;
  const activeElig = pr.eligible.filter((i) => state.players[i] && !state.players[i].disconnected && state.players[i].hp > 0);
  const counts = getSlotConflicts(pr.picks, activeElig);
  const allDone = activeElig.every((i) => pr.confirmed[i] && pr.picks[i] !== undefined && (pr.picks[i] === "skip" || counts[pr.picks[i]] === 1));
  if (!allDone) {
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }
  activeElig.forEach((i) => {
    const pl = state.players[i];
    const slot = pr.picks[i];
    if (slot === "skip") {
      pl.bux += pr.isMerchant ? 200 : 30;
      log(`${pl.name} skipped relic (+${pr.isMerchant ? 200 : 30} le coin)`);
      return;
    }
    const rid = pr.choices[slot];
    const r = RELIC_LIBRARY[rid];
    if (r) {
      pl.relics.push(rid);
      if (rid === "protein_bucket") {
        pl.maxHp += 35;
        pl.hp += 35;
      }
      const cnt = countRelic(pl, rid);
      if (typeof codexMark === "function") codexMark("relics", rid);
      state.lastRelicsGained.push({ playerName: pl.name, relicId: rid });
      log(`${pl.name} took relic: ${r.name}${cnt > 1 ? ` (x${cnt})` : ""}${rid === "protein_bucket" ? " (+35 MaxHP!)" : ""}`);
    }
  });
  playSfx("win");
  state.pendingRelicPick = null;
  state.lastRelicEligible = null;
  startRewardQueue(0);
}

function showRelicPickModal() {
  const pr = state.pendingRelicPick;
  if (!pr) return;
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const isElig = pr.eligible.includes(myIdx);
  const myPick = pr.picks[myIdx];
  const myConfirmed = Boolean(pr.confirmed[myIdx]);
  const activeElig = pr.eligible.filter((i) => state.players[i] && !state.players[i].disconnected && state.players[i].hp > 0);
  const counts = getSlotConflicts(pr.picks, activeElig);
  const hasConflict = myPick !== undefined && myPick !== "skip" && counts[myPick] > 1;

  state.modalMode = "relic";
  els.modalTitle.textContent = pr.isGunsmith ? "GUNSMITH RELIC DRAFT" : pr.isMerchant ? "MERCHANT RELIC DRAFT" : pr.isBoss ? "BOSS RELIC DRAFT" : "ELITE RELIC DRAFT";
  els.modalSubtitle.textContent = activeElig.length > 1
    ? "pick a unique relic (can't confirm if someone else picked the same one!) & press CONFIRM"
    : "click a relic to take it (relics stack!)";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const grid = document.createElement("div");
  grid.className = "relic-pick-grid";

  pr.choices.forEach((relicId, slotIdx) => {
    const r = RELIC_LIBRARY[relicId];
    if (!r) return;
    const pickers = activeElig.filter((i) => pr.picks[i] === slotIdx);
    const conflict = pickers.length > 1;
    const card = document.createElement("div");
    card.className = `relic-pick-card${r.gunsmith ? " gunsmith" : r.merchant ? " merchant" : r.boss ? " boss" : ""}`;
    if (myPick === slotIdx) card.classList.add("is-picked-mine");
    else if (pickers.length > 0) card.classList.add("is-picked-other");
    if (conflict) card.classList.add("is-conflict");
    if (!isElig) card.classList.add("view-only");
    card.innerHTML = `<strong>${escapeHtml(r.name)}${r.gunsmith ? ' <span class="dex-badge badge-smith">GUNSMITH</span>' : r.merchant ? ' <span class="dex-badge badge-merch">MERCHANT</span>' : ""}</strong><span class="class-desc">${escapeHtml(r.desc)}</span>`;

    if (pickers.length > 0) {
      const tags = document.createElement("div");
      tags.className = "path-votes";
      pickers.forEach((i) => {
        const tg = document.createElement("span");
        tg.className = `vote-tag${pr.confirmed[i] ? " tag-confirmed" : ""}`;
        tg.textContent = `${state.players[i].name}${pr.confirmed[i] ? " ✓" : ""}`;
        tags.appendChild(tg);
      });
      if (conflict) {
        const cf = document.createElement("span");
        cf.className = "vote-tag vote-conflict";
        cf.textContent = "CONFLICT!";
        tags.appendChild(cf);
      }
      card.appendChild(tags);
    }

    if (isElig) {
      card.onclick = () => {
        if (net.mode === "client") sendClientAction({ action: "pickRelicSlot", slot: slotIdx });
        else applySharedRelicPick(myIdx, slotIdx);
      };
    }
    grid.appendChild(card);
  });

  els.modalCustom.appendChild(grid);
  if ((pr.isBoss || pr.isMerchant) && typeof buildRunSummaryElement === "function") {
    const rsTitle = document.createElement("div");
    rsTitle.className = "shop-section-title";
    rsTitle.textContent = "run summary so far";
    els.modalCustom.appendChild(rsTitle);
    els.modalCustom.appendChild(buildRunSummaryElement());
  }

  if (isElig) {
    const skipBtn = document.createElement("button");
    skipBtn.className = `modal-btn${myPick === "skip" ? " vote-picked" : ""}`;
    skipBtn.textContent = `SKIP (+${pr.isMerchant ? 200 : 30}$)`;
    skipBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "pickRelicSlot", slot: "skip" });
      else applySharedRelicPick(myIdx, "skip");
    };
    els.modalActions.appendChild(skipBtn);

    const confBtn = document.createElement("button");
    confBtn.className = `modal-btn modal-btn-green${myConfirmed ? " vote-picked" : ""}`;
    confBtn.disabled = myPick === undefined || hasConflict;
    confBtn.textContent = hasConflict
      ? "CONFLICT - PICK ANOTHER"
      : myConfirmed
      ? "UNCONFIRM ✓"
      : "CONFIRM CHOICE";
    confBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "confirmRelic" });
      else applySharedRelicConfirm(myIdx);
    };
    if (activeElig.length > 1) els.modalActions.appendChild(confBtn);
  }
  els.modalOverlay.classList.remove("hidden");
}

function rollCardByRarity(nodeType) {
  const w = state.wave || 1;
  const r = Math.random();
  let rareCut;
  let uncommonCut;

  const risk = state.nodeRisk || "normal";
  const rabbitMax = state.players.reduce((m, pl) => (!pl.disconnected ? Math.max(m, countRelic(pl, "lucky_rabbit")) : m), 0);
  const rabbitBoost = rabbitMax * 0.10 + (state.stageAnomaly === "clearance_rush" ? 0.08 : 0);
  const riskRareBoost = (risk === "hard" ? 0.10 : risk === "easy" ? -0.04 : 0) + rabbitBoost;
  if (nodeType === "boss") {
    rareCut = 0.40;
    uncommonCut = 0.85;
  } else if (nodeType === "elite") {
    rareCut = Math.max(0.08, (w <= 2 ? 0.18 : 0.26) + riskRareBoost);
    uncommonCut = Math.min(0.95, rareCut + 0.46);
  } else if (w <= 2) {
    rareCut = Math.max(0.02, 0.06 + riskRareBoost);
    uncommonCut = Math.min(0.85, rareCut + 0.28);
  } else if (w <= 6) {
    rareCut = Math.max(0.05, 0.11 + riskRareBoost);
    uncommonCut = Math.min(0.88, rareCut + 0.36);
  } else {
    rareCut = Math.max(0.08, 0.17 + riskRareBoost);
    uncommonCut = Math.min(0.92, rareCut + 0.42);
  }

  const ai = getActInfo(w);
  const slot = ai.stageSlot || 1;
  if (slot === 4 && Math.random() < 0.34) {
    return randomFrom(["pitchfork", "brimmstone", "hellfire_pepper", "deal_with_devil"]);
  }
  if (slot === 5 && Math.random() < 0.34) {
    return randomFrom(["holy_water", "smite", "rapture"]);
  }
  if (r < rareCut) {
    const rarePool =
      w <= 2 && nodeType === "fight"
        ? DROP_BY_RARITY.rare.filter((id) => typeof LATE_GAME_RARES === "undefined" || !LATE_GAME_RARES.has(id))
        : DROP_BY_RARITY.rare;
    return randomFrom(rarePool.length > 0 ? rarePool : DROP_BY_RARITY.rare);
  }
  if (r < uncommonCut) return randomFrom(DROP_BY_RARITY.uncommon);
  return randomFrom(DROP_BY_RARITY.common);
}

function rollRewardChoices(nodeType) {
  const choices = [];
  const usedIds = new Set();
  const w = state.wave || 1;
  const ammoChance = nodeType === "boss" ? 0.25 : nodeType === "elite" ? 0.16 : w >= 3 ? 0.08 : 0.04;
  const risk = state.nodeRisk || "normal";
  const riskUpgBoost = risk === "hard" ? 0.16 : risk === "easy" ? -0.08 : 0;
  const upgChance = Math.max(
    0,
    Math.min(
      0.85,
      (nodeType === "boss" ? 0.45 : nodeType === "elite" ? 0.28 : w >= 5 ? 0.20 : w >= 3 ? 0.10 : 0) + riskUpgBoost
    )
  );

  if (Math.random() < ammoChance) {
    const canBlue = nodeType === "boss" || (nodeType === "elite" && w >= 4) || w >= 6;
    const ammoId = canBlue && Math.random() < 0.12 ? "gun_ammo_blue" : "gun_ammo";
    usedIds.add(ammoId);
    choices.push({ id: ammoId, level: 1 });
  }
  while (choices.length < 3) {
    const pick = rollCardByRarity(nodeType);
    if (!usedIds.has(pick)) {
      usedIds.add(pick);
      const loop = getActInfo(w).loop || 1;
      const baseLv = loop >= 3 ? 2 : 1;
      const lvl = Math.random() < upgChance ? baseLv + 1 : baseLv;
      choices.push({ id: pick, level: lvl });
    }
  }
  return choices;
}

function startRewardQueue() {
  state.busy = false;
  if (els.effectBanner) {
    if (typeof bannerTimeoutTimer !== "undefined") clearTimeout(bannerTimeoutTimer);
    els.effectBanner.classList.add("hidden");
  }
  const eligible = state.players.map((pl, i) => ({ pl, i })).filter(({ pl }) => !pl.disconnected && pl.hp > 0).map(({ i }) => i);
  if (eligible.length === 0) {
    state.pendingReward = null;
    openPathChoices();
    return;
  }
  const poolSize = Math.max(3, eligible.length + 2);
  const choices = [];
  const used = new Set();
  const base = rollRewardChoices(state.nodeType);
  base.forEach((c) => { used.add(c.id); choices.push(c); });
  let guard = 0;
  while (choices.length < poolSize && guard < 60) {
    guard += 1;
    const pick = rollCardByRarity(state.nodeType);
    if (!used.has(pick) || choices.length >= 3) {
      used.add(pick);
      choices.push({ id: pick, level: 1 });
    }
  }
  state.pendingReward = {
    shared: true,
    eligible,
    choices,
    picks: {},
    confirmed: {}
  };
  syncOnline();
  render();
  syncModalsFromState();
}

function applySharedRewardPick(playerIdx, slot) {
  const pr = state.pendingReward;
  if (!pr || !pr.eligible.includes(playerIdx)) return;
  const activeElig = pr.eligible.filter((i) => state.players[i] && !state.players[i].disconnected && state.players[i].hp > 0);
  if (activeElig.length <= 1) {
    pr.picks[playerIdx] = slot;
    pr.confirmed[playerIdx] = true;
    playSfx("card");
    checkSharedRewardComplete();
    return;
  }
  if (pr.picks[playerIdx] === slot) {
    delete pr.picks[playerIdx];
    delete pr.confirmed[playerIdx];
  } else {
    pr.picks[playerIdx] = slot;
    delete pr.confirmed[playerIdx];
  }
  playSfx("card");
  syncOnline();
  render();
  syncModalsFromState();
}

function applySharedRewardConfirm(playerIdx) {
  const pr = state.pendingReward;
  if (!pr || !pr.eligible.includes(playerIdx)) return;
  if (pr.confirmed[playerIdx]) {
    delete pr.confirmed[playerIdx];
    playSfx("card");
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }
  const slot = pr.picks[playerIdx];
  if (slot === undefined || slot === null) return;
  const counts = getSlotConflicts(pr.picks, pr.eligible);
  if (slot !== "skip" && counts[slot] > 1) return;
  pr.confirmed[playerIdx] = true;
  playSfx("card");
  checkSharedRewardComplete();
}

function checkSharedRewardComplete() {
  const pr = state.pendingReward;
  if (!pr) return;
  const activeElig = pr.eligible.filter((i) => state.players[i] && !state.players[i].disconnected && state.players[i].hp > 0);
  const counts = getSlotConflicts(pr.picks, activeElig);
  const allDone = activeElig.every((i) => pr.confirmed[i] && pr.picks[i] !== undefined && (pr.picks[i] === "skip" || counts[pr.picks[i]] === 1));
  if (!allDone) {
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }
  activeElig.forEach((i) => {
    const pl = state.players[i];
    const slot = pr.picks[i];
    if (slot === "skip") {
      pl.maxHp += 2;
      healPlayer(pl, 7);
      log(`${pl.name} skipped card reward (+2 MaxHP, +7 hp)`);
    } else {
      const chosen = pr.choices[slot];
      if (chosen) {
        const cid = chosen.id || chosen;
        const lvl = chosen.level || 1;
        pl.masterDeck.push(makeCard(cid, lvl));
        if (typeof codexMark === "function") codexMark("cards", cid);
        log(`${pl.name} drafted ${CARD_LIBRARY[cid].name}${lvl > 1 ? ` +${lvl - 1}` : ""}`);
      }
    }
  });
  playSfx("card");
  emitHover(null);
  state.pendingReward = null;
  openPathChoices();
}

function showVictoryModal() {
  state.modalMode = "victory";
  playSfx("win", false);
  els.modalTitle.textContent = "YOU BEAT GOOFDECK!!";
  els.modalSubtitle.textContent = "u survived the carpark, the food court, the tax office, HELL, AND HEAVEN.";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const box = document.createElement("div");
  box.className = "victory-box";
  box.innerHTML = `
    <div class="victory-trophy">🏆</div>
    <p>All 5 Stages cleared! Keep pushing into <strong>BEYOND HEAVEN</strong> or start a fresh run.</p>
  `;
  els.modalCustom.appendChild(box);
  els.modalCustom.appendChild(buildRunSummaryElement());

  if (net.mode === "client") {
    const waitMsg = document.createElement("div");
    waitMsg.className = "empty-pile-msg";
    waitMsg.textContent = "waiting for host to pick Endless or New Run...";
    els.modalCustom.appendChild(waitMsg);
  } else {
    const endlessBtn = document.createElement("button");
    endlessBtn.className = "modal-btn modal-btn-green";
    endlessBtn.textContent = "CONTINUE INTO ENDLESS";
    endlessBtn.onclick = () => {
      state.endlessMode = true;
      state.pendingVictory = null;
      closeModal();
      openPathChoices();
    };
    els.modalActions.appendChild(endlessBtn);

    const newBtn = document.createElement("button");
    newBtn.className = "modal-btn";
    newBtn.textContent = "NEW RUN";
    newBtn.onclick = () => {
      state.pendingVictory = null;
      startNewRun();
    };
    els.modalActions.appendChild(newBtn);
  }

  els.modalOverlay.classList.remove("hidden");
}

function applyRewardChoice(playerIdx, cardId) {
  if (!state.pendingReward || state.pendingReward.playerIdx !== playerIdx) return;
  const p = state.players[playerIdx];
  const found = state.pendingReward.choices.find((c) => (c.id || c) === cardId);
  const lvl = found && found.level ? found.level : 1;
  p.masterDeck.push(makeCard(cardId, lvl));
  if (typeof codexMark === "function") codexMark("cards", cardId);
  playSfx("card");
  emitHover(null);
  advanceRewardTurn();
}

function advanceRewardTurn() {
  if (!state.pendingReward) return;
  startRewardQueue(state.pendingReward.playerIdx + 1);
}

function showRewardModal() {
  const pr = state.pendingReward;
  if (!pr) return;
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const p = state.players[myIdx] || state.players[0];
  const isElig = pr.eligible.includes(myIdx);
  const myPick = pr.picks[myIdx];
  const myConfirmed = Boolean(pr.confirmed[myIdx]);
  const activeElig = pr.eligible.filter((i) => state.players[i] && !state.players[i].disconnected && state.players[i].hp > 0);
  const counts = getSlotConflicts(pr.picks, activeElig);
  const hasConflict = myPick !== undefined && myPick !== "skip" && counts[myPick] > 1;

  state.modalMode = "reward";
  els.modalTitle.textContent = `wave ${state.wave} cleared`;
  els.modalSubtitle.textContent = activeElig.length > 1
    ? "shared draft: everyone picks a unique card & clicks CONFIRM"
    : "pick 1 card for your deck (+8 hp & le coin earned)";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  if (state.lastRelicsGained && state.lastRelicsGained.length > 0) {
    const relicWrap = document.createElement("div");
    relicWrap.className = "relic-banner-box";
    state.lastRelicsGained.forEach((entry) => {
      const r = RELIC_LIBRARY[entry.relicId];
      if (!r) return;
      const line = document.createElement("div");
      line.innerHTML = `<strong>NEW RELIC (${escapeHtml(entry.playerName)}): ${escapeHtml(r.name)}</strong> - ${escapeHtml(r.desc)}`;
      relicWrap.appendChild(line);
    });
    els.modalCustom.appendChild(relicWrap);
  }

  pr.choices.forEach((entry, idx) => {
    const cardId = entry.id || entry;
    const lvl = entry.level || 1;
    const def = CARD_LIBRARY[cardId];
    const cardObj = makeCard(cardId, lvl);
    const pickers = activeElig.filter((i) => pr.picks[i] === idx);
    const conflict = pickers.length > 1;
    const wrap = document.createElement("div");
    wrap.className = "reward-wrap";

    const cardEl = buildCardElement(cardObj, -1, true, 0, p);
    cardEl.dataset.modalIdx = String(idx);
    if (myPick === idx) cardEl.classList.add("is-picked-mine");
    else if (pickers.length > 0) cardEl.classList.add("is-picked-other");
    if (conflict) cardEl.classList.add("is-conflict");

    if (!isElig) {
      cardEl.classList.add("view-only");
    } else {
      cardEl.onmouseenter = () => emitHover({ scope: "reward", cardId, level: lvl, index: idx });
      cardEl.onmouseleave = () => emitHover(null);
      cardEl.onclick = () => {
        emitHover(null);
        if (net.mode === "client") sendClientAction({ action: "pickRewardSlot", slot: idx });
        else applySharedRewardPick(myIdx, idx);
      };
    }

    const rarTag = document.createElement("div");
    rarTag.className = `rarity-tag rar-${def.rarity}`;
    rarTag.textContent = def.power ? "POWER" : def.rarity.toUpperCase();

    const plus = lvl > 1 ? ` +${lvl - 1}` : "";
    const caption = document.createElement("div");
    caption.className = "reward-caption";
    caption.textContent = `${def.name}${plus} - ${getCardDesc(cardObj, p, true, false)}`;

    wrap.appendChild(cardEl);
    wrap.appendChild(rarTag);
    if (pickers.length > 0) {
      const tags = document.createElement("div");
      tags.className = "path-votes";
      pickers.forEach((i) => {
        const tg = document.createElement("span");
        tg.className = `vote-tag${pr.confirmed[i] ? " tag-confirmed" : ""}`;
        tg.textContent = `${state.players[i].name}${pr.confirmed[i] ? " ✓" : ""}`;
        tags.appendChild(tg);
      });
      if (conflict) {
        const cf = document.createElement("span");
        cf.className = "vote-tag vote-conflict";
        cf.textContent = "CONFLICT!";
        tags.appendChild(cf);
      }
      wrap.appendChild(tags);
    }
    wrap.appendChild(caption);
    els.modalCards.appendChild(wrap);
  });

  if (isElig) {
    const skipBtn = document.createElement("button");
    skipBtn.className = `modal-btn${myPick === "skip" ? " vote-picked" : ""}`;
    skipBtn.textContent = "SKIP (+2 MaxHP, +7 HP)";
    skipBtn.onclick = () => {
      emitHover(null);
      if (net.mode === "client") sendClientAction({ action: "pickRewardSlot", slot: "skip" });
      else applySharedRewardPick(myIdx, "skip");
    };
    els.modalActions.appendChild(skipBtn);

    const confBtn = document.createElement("button");
    confBtn.className = `modal-btn modal-btn-green${myConfirmed ? " vote-picked" : ""}`;
    confBtn.disabled = myPick === undefined || hasConflict;
    confBtn.textContent = hasConflict
      ? "CONFLICT - PICK ANOTHER"
      : myConfirmed
      ? "UNCONFIRM ✓"
      : "CONFIRM CHOICE";
    confBtn.onclick = () => {
      emitHover(null);
      if (net.mode === "client") sendClientAction({ action: "confirmReward" });
      else applySharedRewardConfirm(myIdx);
    };
    if (activeElig.length > 1) els.modalActions.appendChild(confBtn);
  }

  els.modalOverlay.classList.remove("hidden");
  renderRemoteHovers();
}

const MAP_NODE_META = {
  fight: {
    title: "FIGHT",
    image: "webp/map_fight.webp",
    cls: "mn-fight"
  },
  elite: {
    title: "ELITE",
    image: "webp/map_elite.webp",
    cls: "mn-elite"
  },
  boss: {
    title: "BOSS",
    image: "webp/map_boss.webp",
    cls: "mn-boss"
  },
  shop: {
    title: "SHOP",
    image: "webp/map_shop.webp",
    cls: "mn-shop"
  },
  campfire: {
    title: "CAMP",
    image: "webp/map_campfire.webp",
    cls: "mn-campfire"
  },
  event: {
    title: "MYSTERY",
    image: "webp/map_event.webp",
    cls: "mn-event"
  },
  gunsmith: {
    title: "GUNSMITH",
    image: "webp/gunsmith.webp",
    cls: "mn-gunsmith"
  }
};

function getMapNodeArt(node) {
  const meta = MAP_NODE_META[node.type] || MAP_NODE_META.event;
  return node.image || meta.image;
}

function rollRouteRisk(type, col, idx, totalInCol) {
  if (type !== "fight" && type !== "elite") return "normal";
  if (col === 0 && totalInCol === 1) return "normal";
  const r = Math.random();
  if (totalInCol >= 2 && idx === 0) {
    return r < 0.62 ? "easy" : "normal";
  }
  if (totalInCol >= 2 && idx === totalInCol - 1) {
    return r < 0.65 ? "hard" : "normal";
  }
  if (r < 0.25) return "easy";
  if (r < 0.55) return "hard";
  return "normal";
}

function makeMapNode(type, col, idx, totalInCol = 1) {
  const ny = Math.round((Math.random() - 0.5) * 10);
  const meta = MAP_NODE_META[type] || MAP_NODE_META.event;
  return {
    id: `${col}-${idx}`,
    type,
    risk: rollRouteRisk(type, col, idx, totalInCol),
    title: meta.title,
    ny,
    image: meta.image,
    next: []
  };
}

function getNodeTooltipText(type, waveNum = 1, risk = "normal") {
  const riskNote =
    risk === "easy"
      ? " [EASY: weaker enemies, -15% coin]"
      : risk === "hard"
      ? " [HARD: tougher enemies, +45% coin & better loot!]"
      : "";
  if (type === "fight") return `street fight: cards, le coin & +8 hp${riskNote}`;
  if (type === "elite") return `ELITE: tough fight + RELIC CHOICE & big le coin!${riskNote}`;
  if (type === "boss") {
    const ai = getActInfo(waveNum);
    const act = ai.act;
    const bossNames = ["THE MEGA GOOSE", "THE FINAL MANAGER", "SUPREME TAX AUDITOR", "SATAN (REGIONAL MANAGER)", "GOD"];
    const bossName = bossNames[(act - 1) % bossNames.length];
    const loopTag = ai.loop > 1 ? ` [LOOP ${ai.loop}]` : "";
    return `STAGE ${act} BOSS (${bossName})${loopTag}: BOSS RELIC CHOICE!`;
  }
  if (type === "shop") return "coles merchant: buy cards, relics, heals, upgrades... or punch him!";
  if (type === "campfire") return "campfire: heal 40%, upgrade a card, trash a card, or revive ally";
  if (type === "gunsmith") return "RARE GUNSMITH: expensive gun upgrades (grip, double-blue, magazine, buy extra gun)!";
  return "mystery event / gameshow: big prizes or surprise ambushes!";
}

function pickDistinctRowTypes(pool, count) {
  const picked = [];
  const shuffled = shuffle(pool);
  for (const t of shuffled) {
    if (picked.length < count && !picked.includes(t)) picked.push(t);
  }
  while (picked.length < count) picked.push(randomFrom(pool));
  return picked;
}

function generateStageMap(startWave) {
  const cols = [];
  const isFirstStage = startWave === 1;

  if (isFirstStage) {
    cols.push([makeMapNode("fight", 0, 0, 1)]);
  } else {
    const t0 = pickDistinctRowTypes(["fight", "shop", "event", "campfire"], 3);
    cols.push(t0.map((t, i) => makeMapNode(t, 0, i, t0.length)));
  }

  const t1 = pickDistinctRowTypes(["fight", "event", "campfire", "shop"], 3);
  if (!t1.includes("fight")) t1[0] = "fight";
  cols.push(t1.map((t, i) => makeMapNode(t, 1, i, t1.length)));

  const t2 = pickDistinctRowTypes(["fight", "shop", "event", "campfire"], 2);
  cols.push(t2.map((t, i) => makeMapNode(t, 2, i, t2.length)));

  const t3 = pickDistinctRowTypes(["elite", "fight", "event", "shop"], 3);
  if (!t3.includes("elite")) t3[0] = "elite";
  cols.push(t3.map((t, i) => makeMapNode(t, 3, i, t3.length)));

  const t4 = pickDistinctRowTypes(["fight", "campfire", "event", "shop"], 3);
  cols.push(t4.map((t, i) => makeMapNode(t, 4, i, t4.length)));

  const t5 = pickDistinctRowTypes(["campfire", "shop", "fight"], 3);
  if (!t5.includes("campfire")) t5[0] = "campfire";
  if (!t5.includes("shop")) t5[1] = "shop";
  cols.push(t5.map((t, i) => makeMapNode(t, 5, i, t5.length)));

  const mapStageNum = getActInfo(startWave).act;
  const smithChance = mapStageNum >= 15 ? 0.22 : mapStageNum > 10 ? 0.16 : 0;
  if (smithChance > 0 && Math.random() < smithChance) {
    const gCols = shuffle([2, 3, 4, 5]);
    let placed = false;
    for (const gCol of gCols) {
      const gCandidates = cols[gCol]
        .map((n, i) => {
          if (n.type === "event") return i;
          if (gCol !== 5 && n.type === "shop") return i;
          return -1;
        })
        .filter((i) => i !== -1);
      if (gCandidates.length > 0) {
        const gi = randomFrom(gCandidates);
        cols[gCol][gi] = makeMapNode("gunsmith", gCol, gi, cols[gCol].length);
        placed = true;
        break;
      }
    }
    if (!placed) {
      const gi = cols[2].findIndex((n) => n.type !== "boss" && n.type !== "elite");
      if (gi !== -1) cols[2][gi] = makeMapNode("gunsmith", 2, gi, cols[2].length);
    }
  }

  cols.push([makeMapNode("boss", 6, 0, 1)]);

  for (let c = 0; c < cols.length - 1; c++) {
    const cur = cols[c];
    const nxt = cols[c + 1];
    const incoming = new Set();

    cur.forEach((node, i) => {
      const allowedIdx = nxt
        .map((n, j) => (node.type === "shop" && n.type === "shop" ? -1 : j))
        .filter((j) => j !== -1);
      const targets = allowedIdx.length > 0 ? allowedIdx : nxt.map((_, j) => j);

      if (cur.length === 1) {
        node.next = [...targets];
      } else if (nxt.length === 1) {
        node.next = [0];
      } else {
        const primary = targets.reduce(
          (best, j) => (Math.abs(j - i) < Math.abs(best - i) ? j : best),
          targets[0]
        );
        node.next.push(primary);
        if (Math.random() < 0.55 && targets.length > 1) {
          const others = targets.filter((j) => j !== primary);
          const alt = others.reduce(
            (best, j) => (Math.abs(j - primary) < Math.abs(best - primary) ? j : best),
            others[0]
          );
          if (!node.next.includes(alt)) node.next.push(alt);
        }
      }
      node.next.forEach((j) => incoming.add(j));
    });

    nxt.forEach((nextNode, j) => {
      if (!incoming.has(j)) {
        const validSources = cur
          .map((n, i) => (nextNode.type === "shop" && n.type === "shop" ? -1 : i))
          .filter((i) => i !== -1);
        const pool = validSources.length > 0 ? validSources : cur.map((_, i) => i);
        const srcIdx = pool.reduce(
          (best, i) => (Math.abs(i - j) < Math.abs(best - j) ? i : best),
          pool[0]
        );
        if (!cur[srcIdx].next.includes(j)) cur[srcIdx].next.push(j);
      }
    });
  }

  return {
    startWave,
    cols,
    currentCol: isFirstStage ? 0 : -1,
    currentIdx: isFirstStage ? 0 : -1,
    visited: isFirstStage ? ["0-0"] : []
  };
}

function getClickableMapNodeIds(map) {
  const nextCol = map.currentCol + 1;
  if (nextCol >= map.cols.length) return [];
  if (map.currentCol < 0) return map.cols[0].map((n) => n.id);
  const curNode = map.cols[map.currentCol][map.currentIdx];
  if (!curNode) return [];
  return curNode.next.map((idx) => `${nextCol}-${idx}`);
}

function openPathChoices() {
  hideTitleScreen();
  if (!state.stageMap || state.wave === 1 || state.stageMap.currentCol >= 6) {
    if (!state.stageMap || state.wave === 1) {
      state.stageMap = generateStageMap(1);
      state.stageAnomaly = "none";
    } else {
      const nextStageStart = state.stageMap && state.stageMap.startWave ? state.stageMap.startWave + 7 : state.wave + 1;
      state.stageMap = generateStageMap(nextStageStart);
      const anomPool = Object.keys(STAGE_ANOMALIES || {}).filter((k) => k !== "none");
      state.stageAnomaly = anomPool.length > 0 ? randomFrom(anomPool) : "none";
    }
  }

  const nextWave = state.stageMap.startWave + state.stageMap.currentCol + 1;
  const clickableIds = getClickableMapNodeIds(state.stageMap);

  state.mapMinimized = false;
  state.mapPeekOpen = false;
  state.pendingPath = { nextWave, clickableIds, votes: {}, confirmed: {} };
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  if (typeof autoSaveRun === "function") autoSaveRun(true);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyPathVote(playerIdx, choiceId) {
  if (!state.pendingPath || !state.pendingPath.clickableIds.includes(choiceId)) return;
  if (!state.pendingPath.confirmed) state.pendingPath.confirmed = {};
  const connected = activeConnectedPlayers();
  if (connected.length <= 1 || state.pendingPath.clickableIds.length === 1) {
    state.pendingPath.votes[playerIdx] = choiceId;
    state.pendingPath.confirmed[playerIdx] = true;
    playSfx("card");
    checkPathVoteComplete();
    return;
  }
  if (state.pendingPath.votes[playerIdx] === choiceId) {
    delete state.pendingPath.votes[playerIdx];
    delete state.pendingPath.confirmed[playerIdx];
  } else {
    state.pendingPath.votes[playerIdx] = choiceId;
    delete state.pendingPath.confirmed[playerIdx];
  }
  playSfx("card");
  syncOnline();
  render();
  syncModalsFromState();
}

function applyPathConfirm(playerIdx) {
  if (!state.pendingPath) return;
  if (!state.pendingPath.confirmed) state.pendingPath.confirmed = {};
  if (state.pendingPath.confirmed[playerIdx]) {
    delete state.pendingPath.confirmed[playerIdx];
    playSfx("card");
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }
  if (!state.pendingPath.votes[playerIdx]) return;
  state.pendingPath.confirmed[playerIdx] = true;
  playSfx("card");
  checkPathVoteComplete();
}

function checkPathVoteComplete() {
  if (!state.pendingPath) return;
  if (!state.pendingPath.confirmed) state.pendingPath.confirmed = {};
  const connected = activeConnectedPlayers();
  const allVoted = connected.every((pl) => {
    const idx = state.players.indexOf(pl);
    return state.pendingPath.votes[idx] !== undefined && Boolean(state.pendingPath.confirmed[idx]);
  });

  if (!allVoted) {
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }

  const tally = {};
  Object.keys(state.pendingPath.votes).forEach((pIdxStr) => {
    const pIdx = Number(pIdxStr);
    const pl = state.players[pIdx];
    if (!pl || pl.disconnected) return;
    const nodeId = state.pendingPath.votes[pIdxStr];
    tally[nodeId] = (tally[nodeId] || 0) + (pIdx === 0 ? 2 : 1);
  });

  let bestCount = -1;
  let tied = [];
  Object.keys(tally).forEach((k) => {
    if (tally[k] > bestCount) {
      bestCount = tally[k];
      tied = [k];
    } else if (tally[k] === bestCount) {
      tied.push(k);
    }
  });
  const bestId = tied.length > 0 ? randomFrom(tied) : state.pendingPath.clickableIds[0];

  const parts = bestId.split("-");
  const col = Number(parts[0]);
  const idx = Number(parts[1]);
  const chosenNode = state.stageMap.cols[col][idx];

  state.stageMap.currentCol = col;
  state.stageMap.currentIdx = idx;
  if (!state.stageMap.visited.includes(bestId)) state.stageMap.visited.push(bestId);

  const nextWave = state.pendingPath.nextWave;
  state.pendingPath = null;
  state.mapMinimized = false;
  state.mapPeekOpen = false;
  closeMapOverlay();
  enterNode(nextWave, chosenNode.type, chosenNode.risk || "normal");
}

function enterNode(waveNum, type, risk = "normal") {
  state.wave = waveNum;
  state.nodeType = type;
  state.nodeRisk = risk || "normal";

  if (type === "fight" || type === "elite" || type === "boss") {
    closeModal();
    startBattle(waveNum, type);
    return;
  }
  if (type === "shop") {
    openShopNode();
    if (typeof autoSaveRun === "function") autoSaveRun(true);
    return;
  }
  if (type === "gunsmith") {
    openGunsmithNode();
    if (typeof autoSaveRun === "function") autoSaveRun(true);
    return;
  }
  if (type === "campfire") {
    openCampfireNode();
    if (typeof autoSaveRun === "function") autoSaveRun(true);
    return;
  }
  openEventNode();
  if (typeof autoSaveRun === "function") autoSaveRun(true);
}

function drawMapLines(mapBody, svgEl, map, clickable = []) {
  if (!mapBody.isConnected) return;
  const bodyRect = mapBody.getBoundingClientRect();
  const w = Math.max(mapBody.scrollWidth, bodyRect.width);
  const h = Math.max(mapBody.scrollHeight, bodyRect.height);
  svgEl.setAttribute("width", String(w));
  svgEl.setAttribute("height", String(h));
  svgEl.innerHTML = "";

  const currentId =
    map.currentCol >= 0 && map.cols[map.currentCol] && map.cols[map.currentCol][map.currentIdx]
      ? map.cols[map.currentCol][map.currentIdx].id
      : null;

  for (let c = 0; c < map.cols.length - 1; c++) {
    map.cols[c].forEach((node) => {
      const iconA = mapBody.querySelector(`.map-node[data-node-id="${node.id}"] .map-node-icon`);
      if (!iconA) return;
      const rA = iconA.getBoundingClientRect();
      const x1 = rA.left - bodyRect.left + rA.width / 2;
      const y1 = rA.top - bodyRect.top + rA.height / 2;

      node.next.forEach((nextIdx) => {
        const targetId = `${c + 1}-${nextIdx}`;
        const iconB = mapBody.querySelector(`.map-node[data-node-id="${targetId}"] .map-node-icon`);
        if (!iconB) return;
        const rB = iconB.getBoundingClientRect();
        const x2 = rB.left - bodyRect.left + rB.width / 2;
        const y2 = rB.top - bodyRect.top + rB.height / 2;

        const targetNode = map.cols[c + 1] && map.cols[c + 1][nextIdx];
        const bothVisited = map.visited.includes(node.id) && map.visited.includes(targetId);
        const isActiveEdge = node.id === currentId && clickable.includes(targetId);
        const isHardEdge = node.risk === "hard" || (targetNode && targetNode.risk === "hard");

        const midX = (x1 + x2) / 2;
        const curveOffset = ((c + nextIdx) % 2 === 0 ? 1 : -1) * 14;
        const midY = (y1 + y2) / 2 + curveOffset;
        const d = `M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`;

        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", d);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke-linecap", "round");

        if (bothVisited) {
          path.setAttribute("stroke", "#15803d");
          path.setAttribute("stroke-width", "5");
        } else if (isActiveEdge) {
          path.setAttribute("stroke", isHardEdge ? "#dc2626" : "#d97706");
          path.setAttribute("stroke-width", "4.5");
          path.setAttribute("stroke-dasharray", "10 7");
          path.classList.add("map-edge-active");
        } else if (isHardEdge) {
          path.setAttribute("stroke", "rgba(220, 38, 38, 0.72)");
          path.setAttribute("stroke-width", "3.5");
          path.setAttribute("stroke-dasharray", "7 6");
        } else {
          path.setAttribute("stroke", "rgba(30, 30, 30, 0.38)");
          path.setAttribute("stroke-width", "3");
          path.setAttribute("stroke-dasharray", "6 6");
        }
        svgEl.appendChild(path);
      });
    });
  }
}

function closeMapOverlay() {
  if (!els.mapOverlay) return;
  els.mapOverlay.classList.add("hidden");
  state.mapPeekOpen = false;
}

function openMapOverlay(isPeek = false) {
  if (!state.stageMap || !els.mapOverlay) return;
  if (isPeek) {
    state.mapPeekOpen = true;
    state.mapMinimized = false;
  }
  renderMapOverlay();
}

function toggleMapOverlay() {
  if (!state.stageMap || !els.mapOverlay) return;
  const isOpen = !els.mapOverlay.classList.contains("hidden");
  if (isOpen) {
    if (state.pendingPath) {
      state.mapMinimized = true;
    }
    closeMapOverlay();
    render();
  } else {
    state.mapMinimized = false;
    openMapOverlay(!state.pendingPath);
    render();
  }
}

function devJumpToMapNode(col, idx) {
  if (!state.stageMap || !state.stageMap.cols[col] || !state.stageMap.cols[col][idx]) return;
  const node = state.stageMap.cols[col][idx];
  const targetWave = state.stageMap.startWave + col;
  state.stageMap.currentCol = col;
  state.stageMap.currentIdx = idx;
  if (!state.stageMap.visited.includes(node.id)) state.stageMap.visited.push(node.id);
  state.pendingPath = null;
  state.pendingShop = null;
  state.pendingGunsmith = null;
  state.pendingCampfire = null;
  state.pendingEvent = null;
  state.pendingReward = null;
  state.pendingRelicPick = null;
  state.pendingVictory = null;
  state.pendingClassPick = null;
  state.pendingTape = null;
  state.pendingAllyPick = null;
  state.pendingSupportPick = null;
  state.pendingSurrender = null;
  state.pendingGunPick = null;
  state.isMerchantFight = false;
  state.isGunsmithFight = false;
  state.merchantParticipants = null;
  state.merchantSpectators = {};
  state.gameOver = null;
  state.busy = false;
  state.mapMinimized = false;
  state.mapPeekOpen = false;
  closeModal();
  closeMapOverlay();
  if (typeof closeDevModal === "function") closeDevModal();
  playSfx("card", false);
  enterNode(targetWave, node.type, node.risk || "normal");
}

function renderMapOverlay() {
  const map = state.stageMap;
  if (!map || !els.mapOverlay) return;

  const isChoosing = Boolean(state.pendingPath);
  const clickable = isChoosing ? state.pendingPath.clickableIds : [];
  const previewNext = !isChoosing ? getClickableMapNodeIds(map) : [];
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const myVote = isChoosing ? state.pendingPath.votes[myIdx] : null;
  const actInfo = getActInfo(map.startWave);

  els.mapTitle.textContent = `STAGE ${actInfo.act}: ${actInfo.name}`;
  els.mapSubtitle.textContent = isChoosing
    ? state.players.length > 1
      ? `wave ${state.pendingPath.nextWave} • all players vote (host = 2x) • click again to unchoose`
      : `wave ${state.pendingPath.nextWave} • pick your next stop`
    : `${actInfo.subtitle} • press M or close to return`;
  els.mapContent.innerHTML = "";
  els.mapActions.innerHTML = "";

  const mapWrap = document.createElement("div");
  mapWrap.className = `map-wrap map-act-${actInfo.mapTheme || actInfo.stageSlot || (((actInfo.act - 1) % 5) + 1)}`;
  loadArt("webp/bg_map.webp", (url) => {
    mapWrap.style.backgroundImage = `linear-gradient(rgba(248,241,216,0.72), rgba(248,241,216,0.72)), url("${url}")`;
    mapWrap.style.backgroundSize = "cover";
    mapWrap.style.backgroundPosition = "center";
  });

  const headers = document.createElement("div");
  headers.className = "map-headers";
  map.cols.forEach((_, c) => {
    const lbl = document.createElement("div");
    lbl.className = `map-col-label${c === 6 ? " map-col-boss" : ""}`;
    lbl.textContent = c === 6 ? `BOSS W${map.startWave + c}` : `W${map.startWave + c}`;
    headers.appendChild(lbl);
  });
  mapWrap.appendChild(headers);

  const mapBody = document.createElement("div");
  mapBody.className = "map-body";

  const svgEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svgEl.classList.add("map-lines");
  mapBody.appendChild(svgEl);

  const colsEl = document.createElement("div");
  colsEl.className = "map-cols";
  mapBody.appendChild(colsEl);
  mapWrap.appendChild(mapBody);
  els.mapContent.appendChild(mapWrap);

  map.cols.forEach((colNodes, c) => {
    const colEl = document.createElement("div");
    colEl.className = "map-col";
    colsEl.appendChild(colEl);

    colNodes.forEach((node) => {
      const meta = MAP_NODE_META[node.type] || MAP_NODE_META.event;
      const isCurrent = map.currentCol === c && map.cols[c][map.currentIdx]?.id === node.id;
      const isVisited = map.visited.includes(node.id);
      const isNext = clickable.includes(node.id);
      const isPreviewNext = previewNext.includes(node.id);

      const nodeRisk = node.risk || "normal";
      const nodeEl = document.createElement("div");
      nodeEl.className = `map-node ${meta.cls}${nodeRisk !== "normal" ? ` risk-${nodeRisk}` : ""}`;
      nodeEl.dataset.nodeId = node.id;
      nodeEl.style.setProperty("--ny", `${Math.max(-8, Math.min(8, node.ny || 0))}px`);

      if (isCurrent) nodeEl.classList.add("current");
      else if (isVisited) nodeEl.classList.add("done");
      else if (isNext) nodeEl.classList.add("next");
      else if (isPreviewNext) nodeEl.classList.add("preview-next");
      else nodeEl.classList.add("locked");

      if (myVote === node.id) nodeEl.classList.add("voted");

      if (isCurrent) {
        const pin = document.createElement("div");
        pin.className = "map-player-pin";
        pin.textContent = "YOU";
        nodeEl.appendChild(pin);
      } else if (isVisited) {
        const badge = document.createElement("div");
        badge.className = "map-node-badge";
        badge.textContent = "OK";
        nodeEl.appendChild(badge);
      } else if (nodeRisk === "easy" || nodeRisk === "hard") {
        const rBadge = document.createElement("div");
        rBadge.className = `map-node-risk risk-${nodeRisk}`;
        rBadge.textContent = nodeRisk.toUpperCase();
        nodeEl.appendChild(rBadge);
      }

      const iconDiv = document.createElement("div");
      iconDiv.className = "map-node-icon";
      iconDiv.textContent = meta.title;
      nodeEl.appendChild(iconDiv);

      const label = document.createElement("div");
      label.className = "map-node-label";
      label.textContent = node.title;
      nodeEl.appendChild(label);

      const tip = document.createElement("div");
      tip.className = "map-node-tip";
      const baseTip = getNodeTooltipText(node.type, map.startWave + c, nodeRisk);
      tip.textContent = myVote === node.id ? `${baseTip} (click again to unchoose)` : baseTip;
      nodeEl.appendChild(tip);

      if (isChoosing) {
        const votesDiv = document.createElement("div");
        votesDiv.className = "path-votes";
        Object.keys(state.pendingPath.votes).forEach((pIdxStr) => {
          if (state.pendingPath.votes[pIdxStr] === node.id) {
            const pIdx = Number(pIdxStr);
            const pl = state.players[pIdx];
            if (pl && !pl.disconnected) {
              const v = document.createElement("span");
              v.className = "vote-tag";
              v.textContent = pIdx === 0 && state.players.length > 1 ? `${pl.name} (2x)` : pl.name;
              votesDiv.appendChild(v);
            }
          }
        });
        if (votesDiv.children.length > 0) nodeEl.appendChild(votesDiv);
      }

      const devFreeNav = Boolean(typeof isErrorDev === "function" && isErrorDev() && typeof accountState !== "undefined" && accountState.devFreeMap);
      if (devFreeNav) {
        nodeEl.classList.add("dev-clickable-node");
        nodeEl.onclick = () => devJumpToMapNode(c, colNodes.indexOf(node));
      } else if (isNext) {
        nodeEl.onclick = () => {
          if (net.mode === "client") sendClientAction({ action: "votePath", choiceIdx: node.id });
          else applyPathVote(0, node.id);
        };
      }

      colEl.appendChild(nodeEl);

      const artPath = getMapNodeArt(node);
      loadArt(artPath, (url) => {
        iconDiv.textContent = "";
        const img = document.createElement("img");
        img.src = url;
        img.alt = meta.title;
        iconDiv.appendChild(img);
      });
    });
  });

  if (isChoosing && activeConnectedPlayers().length > 1 && clickable.length > 1) {
    const myConfirmed = Boolean(state.pendingPath.confirmed && state.pendingPath.confirmed[myIdx]);
    const confBtn = document.createElement("button");
    confBtn.className = `modal-btn modal-btn-green${myConfirmed ? " vote-picked" : ""}`;
    confBtn.disabled = !myVote;
    confBtn.textContent = myConfirmed ? "UNCONFIRM ✓" : "CONFIRM ROUTE";
    confBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "confirmPath" });
      else applyPathConfirm(myIdx);
    };
    els.mapActions.appendChild(confBtn);
  }

  if (typeof isErrorDev === "function" && isErrorDev() && typeof accountState !== "undefined") {
    const freeOn = Boolean(accountState.devFreeMap);
    const devFreeBtn = document.createElement("button");
    devFreeBtn.className = `modal-btn ${freeOn ? "modal-btn-purple" : ""}`;
    devFreeBtn.textContent = freeOn ? "DEV TELEPORT ANY NODE: ON" : "DEV TELEPORT ANY NODE: OFF";
    devFreeBtn.onclick = () => {
      accountState.devFreeMap = !accountState.devFreeMap;
      renderMapOverlay();
    };
    els.mapActions.appendChild(devFreeBtn);
  }

  const actionBtn = document.createElement("button");
  actionBtn.className = "modal-btn";
  actionBtn.textContent = isChoosing ? "hide map" : "close";
  actionBtn.onclick = () => {
    if (isChoosing) state.mapMinimized = true;
    closeMapOverlay();
    render();
  };
  els.mapActions.appendChild(actionBtn);

  els.mapOverlay.classList.remove("hidden");
  if (isChoosing) log(`wave ${state.pendingPath.nextWave}: pick a node on the map`);
  requestAnimationFrame(() => drawMapLines(mapBody, svgEl, map, clickable));
}

function showPathModal() {
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  if (state.mapMinimized) {
    closeMapOverlay();
    return;
  }
  renderMapOverlay();
}

function getCardPrice(cardId) {
  if (cardId === "gun_ammo") return 55;
  if (cardId === "gun_ammo_blue") return 175;
  const rar = CARD_LIBRARY[cardId].rarity;
  if (rar === "rare") return 60;
  if (rar === "uncommon") return 34;
  return 18;
}

function getPlayerMerchantGrudge(p) {
  if (!p || !state.merchantGrudge) return 0;
  return state.merchantGrudge[(p.name || "").toLowerCase()] || 0;
}

function applyBlackMagicRevive(playerIdx, target, free = false) {
  const p = state.players[playerIdx];
  if (!p) return;
  if (target === "merchant") {
    if (!state.merchantDefeated) return;
    if (!free) {
      if (p.bux < 150 || p.maxHp - 5 < 10 || p.hp - 10 < 1) {
        log("not enough coin/HP for the revival ritual!");
        return;
      }
      p.bux -= 150;
      p.maxHp = Math.max(10, p.maxHp - 5);
      p.hp = Math.max(1, Math.min(p.maxHp, p.hp - 10));
    }
    state.merchantDefeated = false;
    state.merchantRevived = (state.merchantRevived || 0) + 1;
    if (!state.merchantGrudge) state.merchantGrudge = {};
    state.players.forEach((pl) => {
      if (!pl.disconnected) {
        const k = (pl.name || "").toLowerCase();
        state.merchantGrudge[k] = (state.merchantGrudge[k] || 0) + 2;
      }
    });
    playSfx("vine_boom");
    showBanner("MERCHANT REVIVED!", "banner-bang");
    log(`${p.name} used Black Magic to revive THE COLES MERCHANT (+50% ADDCOUNT)!`);
    if (state.pendingShop) openShopNode();
    else { syncOnline(); render(); }
    return;
  }
  if (target === "gunsmith") {
    if (!state.gunsmithDefeated) return;
    if (!free) {
      if (p.bux < 300 || p.maxHp - 8 < 10 || p.hp - 15 < 1) {
        log("not enough coin/HP for the forge revival ritual!");
        return;
      }
      p.bux -= 300;
      p.maxHp = Math.max(10, p.maxHp - 8);
      p.hp = Math.max(1, Math.min(p.maxHp, p.hp - 15));
    }
    state.gunsmithDefeated = false;
    state.gunsmithRevived = (state.gunsmithRevived || 0) + 1;
    if (!state.gunsmithGrudge) state.gunsmithGrudge = {};
    state.players.forEach((pl) => {
      if (!pl.disconnected) {
        const k = (pl.name || "").toLowerCase();
        state.gunsmithGrudge[k] = (state.gunsmithGrudge[k] || 0) + 2;
      }
    });
    playSfx("vine_boom");
    showBanner("GUNSMITH REVIVED!", "banner-bang");
    log(`${p.name} used Black Magic to revive THE GUNSMITH (+100% ADDCOUNT)!`);
    if (state.pendingGunsmith) { syncOnline(); render(); syncModalsFromState(); }
    else { syncOnline(); render(); }
  }
}

function getDiscountedPrice(p, basePrice) {
  if (state.merchantDefeated) return 0;
  if (hasRelic(p, "infinite_money")) return 0;
  let mult = 1;
  mult *= Math.pow(0.75, countRelic(p, "vip_card"));
  mult *= Math.pow(0.7, countRelic(p, "black_credit_card"));
  if (state.stageAnomaly === "inflation") mult *= 1.2;
  let price = Math.max(1, Math.round(basePrice * mult));
  const grudge = getPlayerMerchantGrudge(p);
  if (grudge > 0) {
    const markup = Math.min(3.5, 1 + grudge * 0.25);
    price = Math.round(price * markup);
  }
  return price;
}

function openShopNode() {
  hideTitleScreen();
  const w = state.wave || 1;
  const looted = Boolean(state.merchantDefeated);
  const cardsStock = [];
  const pickUnique = (pool) => {
    const filtered = pool.filter((id) => !cardsStock.some((s) => s.cardId === id));
    return filtered.length > 0 ? randomFrom(filtered) : null;
  };

  if (looted) {
    const c1 = pickUnique(DROP_BY_RARITY.common);
    if (c1) cardsStock.push({ cardId: c1, basePrice: 0, boughtBy: [] });
    const c2 = pickUnique([...DROP_BY_RARITY.common, ...DROP_BY_RARITY.uncommon]);
    if (c2) cardsStock.push({ cardId: c2, basePrice: 0, boughtBy: [] });
  } else {
    const ammoId = w >= 4 && Math.random() < 0.12 ? "gun_ammo_blue" : "gun_ammo";
    cardsStock.push({ cardId: ammoId, basePrice: getCardPrice(ammoId), boughtBy: [] });

    const c1 = pickUnique(DROP_BY_RARITY.common);
    if (c1) cardsStock.push({ cardId: c1, basePrice: getCardPrice(c1), boughtBy: [] });
    const u1 = pickUnique(DROP_BY_RARITY.uncommon);
    if (u1) cardsStock.push({ cardId: u1, basePrice: getCardPrice(u1), boughtBy: [] });

    const rarePool =
      w <= 2
        ? DROP_BY_RARITY.rare.filter((id) => typeof LATE_GAME_RARES === "undefined" || !LATE_GAME_RARES.has(id))
        : DROP_BY_RARITY.rare;
    const slot4Pool = w >= 3 || Math.random() < 0.45 ? rarePool : DROP_BY_RARITY.uncommon;
    const r1 = pickUnique(slot4Pool) || pickUnique(DROP_BY_RARITY.uncommon);
    const shopLoop = getActInfo(w).loop || 1;
    const r1Lv = shopLoop >= 3 ? 2 : shopLoop === 2 && Math.random() < 0.5 ? 2 : 1;
    if (r1) cardsStock.push({ cardId: r1, level: r1Lv, basePrice: getCardPrice(r1) + (r1Lv - 1) * 20, boughtBy: [] });
  }

  const relicsStock = [];
  if (!looted) {
    const relicPool = Object.values(RELIC_LIBRARY).filter((r) => !r.boss && !r.devOnly && !r.merchant);
    const shuffledRelics = shuffle(relicPool);
    for (let i = 0; i < 2 && i < shuffledRelics.length; i++) {
      relicsStock.push({ relicId: shuffledRelics[i].id, basePrice: 65, boughtBy: [] });
    }
  }

  state.players.forEach((pl) => { if (!pl.disconnected && hasRelic(pl, "coupon_stash")) pl.bux += 15; });
  state.pendingShop = {
    looted,
    cards: cardsStock,
    relics: relicsStock,
    healedBy: [],
    maxHpBoughtBy: [],
    removedBy: [],
    upgradedBy: [],
    fightVotes: {},
    donePlayers: {}
  };
  state.shopSubMode = null;
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  syncOnline();
  render();
  syncModalsFromState();
}

function applyShopBuyCard(playerIdx, slotIdx) {
  if (!state.pendingShop) return;
  const p = state.players[playerIdx];
  const item = state.pendingShop.cards[slotIdx];
  if (!p || !item || item.boughtBy.includes(playerIdx)) return;
  const price = getDiscountedPrice(p, item.basePrice);
  if (p.bux < price) return;

  p.bux -= price;
  p.masterDeck.push(makeCard(item.cardId, item.level || 1));
  if (typeof codexMark === "function") codexMark("cards", item.cardId);
  item.boughtBy.push(playerIdx);
  if (state.runMemory) {
    state.runMemory.shopNotes.push(`bought ${CARD_LIBRARY[item.cardId].name} at coles`);
  }
  playSfx("cash");
  log(`${p.name} bought ${CARD_LIBRARY[item.cardId].name}`);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyShopBuyRelic(playerIdx, slotIdx) {
  if (!state.pendingShop) return;
  const p = state.players[playerIdx];
  const item = state.pendingShop.relics[slotIdx];
  if (!p || !item || item.boughtBy.includes(playerIdx)) return;
  const price = getDiscountedPrice(p, item.basePrice);
  if (p.bux < price) return;

  p.bux -= price;
  p.relics.push(item.relicId);
  if (typeof codexMark === "function") codexMark("relics", item.relicId);
  item.boughtBy.push(playerIdx);
  if (state.runMemory) {
    state.runMemory.shopNotes.push(`bought ${RELIC_LIBRARY[item.relicId].name} at the shop`);
  }
  playSfx("cash");
  log(`${p.name} bought ${RELIC_LIBRARY[item.relicId].name}`);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyShopHeal(playerIdx) {
  if (!state.pendingShop) return;
  const p = state.players[playerIdx];
  if (!p || state.pendingShop.healedBy.includes(playerIdx) || p.hp >= p.maxHp) return;
  const price = getDiscountedPrice(p, 20);
  if (p.bux < price) return;

  p.bux -= price;
  healPlayer(p, state.pendingShop.looted ? 8 : 15);
  state.pendingShop.healedBy.push(playerIdx);
  playSfx("heal");
  log(`${p.name} healed +${state.pendingShop.looted ? 8 : 15} hp at shop`);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyShopMaxHp(playerIdx) {
  if (!state.pendingShop) return;
  if (!Array.isArray(state.pendingShop.maxHpBoughtBy)) state.pendingShop.maxHpBoughtBy = [];
  const p = state.players[playerIdx];
  if (!p || state.pendingShop.maxHpBoughtBy.includes(playerIdx)) return;
  const price = getDiscountedPrice(p, 45);
  if (p.bux < price) return;

  const gain = state.pendingShop.looted ? 4 : 8;
  p.bux -= price;
  p.maxHp += gain;
  p.hp = Math.min(p.maxHp, p.hp + gain);
  state.pendingShop.maxHpBoughtBy.push(playerIdx);
  playSfx("heal");
  log(`${p.name} bought protein tub (+${gain} MaxHP)`);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyShopRemoveCard(playerIdx, deckIdx) {
  if (!state.pendingShop) return;
  const p = state.players[playerIdx];
  if (!p || state.pendingShop.removedBy.includes(playerIdx)) return;
  if (deckIdx < 0 || deckIdx >= p.masterDeck.length) return;
  const price = getDiscountedPrice(p, 30);
  if (p.bux < price) return;

  p.bux -= price;
  const rem = p.masterDeck.splice(deckIdx, 1)[0];
  state.pendingShop.removedBy.push(playerIdx);
  if (state.runMemory) {
    state.runMemory.shopNotes.push(`trashed ${CARD_LIBRARY[rem.id].name}`);
  }
  let extra = "";
  const rbCnt = countRelic(p, "recycling_bin");
  if (rbCnt > 0) {
    healPlayer(p, 10 * rbCnt);
    p.bux += 15 * rbCnt;
    extra = ` (+${10 * rbCnt} hp & +${15 * rbCnt}$ recycling bin!)`;
  }
  playSfx("yeet");
  log(`${p.name} trashed ${CARD_LIBRARY[rem.id].name}${extra}`);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyShopUpgradeCard(playerIdx, deckIdx) {
  if (!state.pendingShop) return;
  const p = state.players[playerIdx];
  if (!p || state.pendingShop.upgradedBy.includes(playerIdx)) return;
  const card = p.masterDeck[deckIdx];
  if (!card) return;
  const price = getDiscountedPrice(p, 35);
  if (p.bux < price) return;

  p.bux -= price;
  card.level += 1;
  state.pendingShop.upgradedBy.push(playerIdx);
  if (state.runMemory) {
    state.runMemory.shopNotes.push(`taped ${CARD_LIBRARY[card.id].name} at shop`);
  }
  playSfx("tape");
  log(`${p.name} upgraded ${CARD_LIBRARY[card.id].name}`);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyShopFightMerchant(playerIdx) {
  if (!state.pendingShop) return;
  const attacker = state.players[playerIdx];
  if (!attacker || attacker.disconnected) return;
  if (attacker.hp <= 0) attacker.hp = 1;
  state.pendingShop = null;
  state.shopSubMode = null;
  if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
  startCustomBattle(state.wave, {
    enemies: [{ typeId: "boss_merchant", rank: "boss", variants: [] }],
    nodeType: "boss",
    bannerText: `${attacker.name.toUpperCase()} PUNCHED THE MERCHANT!!`,
    logText: `${attacker.name} swung at THE COLES MERCHANT - he locked the doors and pulled a revolver!`,
    isMerchantFight: true,
    participants: [playerIdx]
  });
}

function applyShopLeave(playerIdx) {
  if (!state.pendingShop) return;
  state.pendingShop.donePlayers[playerIdx] = true;
  playSfx("card");
  checkShopComplete();
}

function checkShopComplete() {
  if (!state.pendingShop) return;
  const connected = activeConnectedPlayers();
  const allDone = connected.every((pl) => state.pendingShop.donePlayers[state.players.indexOf(pl)]);
  if (allDone) {
    state.pendingShop = null;
    state.shopSubMode = null;
    openPathChoices();
  } else {
    syncOnline();
    render();
    syncModalsFromState();
  }
}

function showShopModal() {
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const p = state.players[myIdx];
  const isDone = Boolean(state.pendingShop.donePlayers[myIdx]);

  els.arenaNode.innerHTML = "";

  const npcRow = document.createElement("div");
  npcRow.className = "arena-npc-row";

  const art = document.createElement("div");
  art.className = "shop-art";
  npcRow.appendChild(art);

  const infoCol = document.createElement("div");
  infoCol.className = "arena-node";
  infoCol.style.width = "auto";

  const quote = document.createElement("div");
  quote.className = "arena-quote";
  const voteCount = state.pendingShop.fightVotes ? Object.keys(state.pendingShop.fightVotes).length : 0;
  const myGrudge = getPlayerMerchantGrudge(p);
  const grudgePct = myGrudge > 0 ? Math.min(150, myGrudge * 25) : 0;
  quote.textContent = state.pendingShop.looted
    ? "(empty register & raided shelves - grab whatever scraps are left for FREE)"
    : myGrudge > 0
    ? `"oh it's YOU again... ADDCOUNT +${grudgePct}%!!"`
    : isDone
    ? '"waiting on ur slow friends..."'
    : '"down down, prices are down (mostly)"';
  infoCol.appendChild(quote);

  const coinIconHtml = `<img src="webp/coin.webp" class="coin-icon" alt="$" />`;
  const buxPill = document.createElement("div");
  buxPill.className = "shop-bux-pill";
  buxPill.innerHTML = `${coinIconHtml} <span>${fmtBigNum(p.bux)} LE COIN</span>`;
  infoCol.appendChild(buxPill);

  npcRow.appendChild(infoCol);
  els.arenaNode.appendChild(npcRow);

  if (state.pendingShop.looted) {
    art.innerHTML = '<div class="looted-empty-shop">EMPTY REGISTER<br/>CLOSED</div>';
  } else {
    loadArt("webp/merchant.webp", (url) => {
      const img = document.createElement("img");
      img.src = url;
      img.alt = "merchant";
      art.appendChild(img);
    });
  }

  if (isDone) {
    if (voteCount > 0) {
      const joinFightBtn = document.createElement("button");
      joinFightBtn.className = "modal-btn modal-btn-red";
      joinFightBtn.textContent = `JOIN FIGHT MERCHANT VOTE 🔫 (${voteCount})`;
      joinFightBtn.onclick = () => {
        if (net.mode === "client") sendClientAction({ action: "shopFightMerchant" });
        else applyShopFightMerchant(myIdx);
      };
      els.arenaNode.appendChild(joinFightBtn);
    }
    return;
  }

  const panel = document.createElement("div");
  panel.className = "arena-panel";
  els.arenaNode.appendChild(panel);

  if (state.shopSubMode === "remove" || state.shopSubMode === "upgrade") {
    const isRem = state.shopSubMode === "remove";
    const subTitle = document.createElement("div");
    subTitle.className = "shop-section-title";
    subTitle.textContent = isRem ? "pick a card from your deck to trash" : "pick a card from your deck to upgrade (+1)";
    panel.appendChild(subTitle);

    const deckRow = document.createElement("div");
    deckRow.className = "shop-cards-row";

    p.masterDeck.forEach((cardObj, deckIdx) => {
      const def = CARD_LIBRARY[cardObj.id];
      const wrap = document.createElement("div");
      wrap.className = "reward-wrap";
      const cardEl = buildCardElement(cardObj, -1, true, 0, p);
      attachFloatingCardTip(cardEl, cardObj, p, !isRem);
      cardEl.onclick = () => {
        hideFloatingCardTip();
        state.shopSubMode = null;
        if (net.mode === "client") sendClientAction({ action: isRem ? "shopRemoveCard" : "shopUpgradeCard", deckIdx });
        else if (isRem) applyShopRemoveCard(myIdx, deckIdx);
        else applyShopUpgradeCard(myIdx, deckIdx);
      };
      const caption = document.createElement("div");
      caption.className = "reward-caption";
      const plus = cardObj.level > 1 ? ` +${cardObj.level - 1}` : "";
      caption.textContent = `${def.name}${plus}`;
      wrap.appendChild(cardEl);
      wrap.appendChild(caption);
      deckRow.appendChild(wrap);
    });
    panel.appendChild(deckRow);

    const backBtn = document.createElement("button");
    backBtn.className = "modal-btn";
    backBtn.textContent = "back to shop";
    backBtn.onclick = () => {
      hideFloatingCardTip();
      state.shopSubMode = null;
      showShopModal();
    };
    panel.appendChild(backBtn);
    return;
  }

  const cardTitle = document.createElement("div");
  cardTitle.className = "shop-section-title";
  cardTitle.textContent = "cards for sale";
  panel.appendChild(cardTitle);

  const cardsRow = document.createElement("div");
  cardsRow.className = "shop-cards-row";

  state.pendingShop.cards.forEach((item, slotIdx) => {
    const bought = item.boughtBy.includes(myIdx);
    const price = getDiscountedPrice(p, item.basePrice);
    const def = CARD_LIBRARY[item.cardId];
    const cardObj = makeCard(item.cardId, item.level || 1);

    const wrap = document.createElement("div");
    wrap.className = "reward-wrap";

    const cardEl = buildCardElement(cardObj, -1, true, 0, p);
    cardEl.classList.add("view-only");
    if (bought) cardEl.style.opacity = "0.35";
    attachFloatingCardTip(cardEl, cardObj, p, false);

    const caption = document.createElement("div");
    caption.className = "reward-caption";
    caption.textContent = `${def.name} - ${getCardDesc(cardObj, p, true, false)}`;

    const buyBtn = document.createElement("button");
    buyBtn.className = "price-btn";
    buyBtn.disabled = bought || p.bux < price;
    buyBtn.innerHTML = bought ? "SOLD" : price === 0 ? "FREE" : `${coinIconHtml} ${price}`;
    buyBtn.onclick = () => {
      hideFloatingCardTip();
      if (net.mode === "client") sendClientAction({ action: "shopBuyCard", slotIdx });
      else applyShopBuyCard(myIdx, slotIdx);
    };

    wrap.appendChild(cardEl);
    wrap.appendChild(caption);
    wrap.appendChild(buyBtn);
    cardsRow.appendChild(wrap);
  });
  panel.appendChild(cardsRow);

  const relicTitle = document.createElement("div");
  relicTitle.className = "shop-section-title";
  relicTitle.textContent = "relics & services";
  panel.appendChild(relicTitle);

  const extraGrid = document.createElement("div");
  extraGrid.className = "node-grid";

  state.pendingShop.relics.forEach((item, slotIdx) => {
    const r = RELIC_LIBRARY[item.relicId];
    const bought = item.boughtBy.includes(myIdx);
    const ownCnt = countRelic(p, item.relicId);
    const price = getDiscountedPrice(p, item.basePrice);

    const box = document.createElement("div");
    box.className = "shop-item-box";
    box.innerHTML = `<strong>${r.name}${ownCnt > 0 ? ` (x${ownCnt})` : ""}</strong><span class="reward-caption">${r.desc}</span>`;

    const btn = document.createElement("button");
    btn.className = "price-btn";
    btn.disabled = bought || p.bux < price;
    btn.innerHTML = bought ? "OWNED" : `${coinIconHtml} ${price}`;
    btn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "shopBuyRelic", slotIdx });
      else applyShopBuyRelic(myIdx, slotIdx);
    };
    box.appendChild(btn);
    extraGrid.appendChild(box);
  });

  const healUsed = state.pendingShop.healedBy.includes(myIdx);
  const healPrice = getDiscountedPrice(p, 20);
  const healBox = document.createElement("div");
  healBox.className = "shop-item-box";
  const hAmt = state.pendingShop.looted ? 8 : 15;
  healBox.innerHTML = `<strong>${state.pendingShop.looted ? "dusty bandage" : "bandage bundle"}</strong><span class="reward-caption">heal ${hAmt} hp (${fmtBigNum(p.hp)}/${fmtBigNum(p.maxHp)})</span>`;
  const healBtn = document.createElement("button");
  healBtn.className = "price-btn";
  healBtn.disabled = healUsed || p.hp >= p.maxHp || p.bux < healPrice;
  healBtn.innerHTML = healUsed ? "USED" : healPrice === 0 ? "FREE" : `${coinIconHtml} ${healPrice}`;
  healBtn.onclick = () => {
    if (net.mode === "client") sendClientAction({ action: "shopHeal" });
    else applyShopHeal(myIdx);
  };
  healBox.appendChild(healBtn);
  extraGrid.appendChild(healBox);

  if (!Array.isArray(state.pendingShop.maxHpBoughtBy)) state.pendingShop.maxHpBoughtBy = [];
  const mhUsed = state.pendingShop.maxHpBoughtBy.includes(myIdx);
  const mhPrice = getDiscountedPrice(p, 45);
  const mhAmt = state.pendingShop.looted ? 4 : 8;
  const mhBox = document.createElement("div");
  mhBox.className = "shop-item-box";
  mhBox.innerHTML = `<strong>${state.pendingShop.looted ? "half-empty protein" : "protein tub"}</strong><span class="reward-caption">+${mhAmt} MaxHP & heal ${mhAmt} (${fmtBigNum(p.maxHp)})</span>`;
  const mhBtn = document.createElement("button");
  mhBtn.className = "price-btn";
  mhBtn.disabled = mhUsed || p.bux < mhPrice;
  mhBtn.innerHTML = mhUsed ? "USED" : mhPrice === 0 ? "FREE" : `${coinIconHtml} ${mhPrice}`;
  mhBtn.onclick = () => {
    if (net.mode === "client") sendClientAction({ action: "shopMaxHp" });
    else applyShopMaxHp(myIdx);
  };
  mhBox.appendChild(mhBtn);
  extraGrid.appendChild(mhBox);

  const remUsed = state.pendingShop.removedBy.includes(myIdx);
  const remPrice = getDiscountedPrice(p, 30);
  const remBox = document.createElement("div");
  remBox.className = "shop-item-box";
  remBox.innerHTML = `<strong>trash a card</strong><span class="reward-caption">remove 1 card from deck</span>`;
  const remBtn = document.createElement("button");
  remBtn.className = "price-btn";
  remBtn.disabled = remUsed || p.masterDeck.length === 0 || p.bux < remPrice;
  remBtn.innerHTML = remUsed ? "USED" : remPrice === 0 ? "FREE" : `${coinIconHtml} ${remPrice}`;
  remBtn.onclick = () => {
    state.shopSubMode = "remove";
    showShopModal();
  };
  remBox.appendChild(remBtn);
  extraGrid.appendChild(remBox);

  const upgUsed = state.pendingShop.upgradedBy.includes(myIdx);
  const upgPrice = getDiscountedPrice(p, 35);
  const upgBox = document.createElement("div");
  upgBox.className = "shop-item-box";
  upgBox.innerHTML = `<strong>tape service</strong><span class="reward-caption">upgrade (+1) any card</span>`;
  const upgBtn = document.createElement("button");
  upgBtn.className = "price-btn";
  upgBtn.disabled = upgUsed || p.masterDeck.length === 0 || p.bux < upgPrice;
  upgBtn.innerHTML = upgUsed ? "USED" : upgPrice === 0 ? "FREE" : `${coinIconHtml} ${upgPrice}`;
  upgBtn.onclick = () => {
    state.shopSubMode = "upgrade";
    showShopModal();
  };
  upgBox.appendChild(upgBtn);
  extraGrid.appendChild(upgBox);

  panel.appendChild(extraGrid);

  const bottomRow = document.createElement("div");
  bottomRow.className = "shop-bottom-actions";

  const leaveBtn = document.createElement("button");
  leaveBtn.className = "modal-btn";
  leaveBtn.textContent = "leave shop";
  leaveBtn.onclick = () => {
    hideFloatingCardTip();
    if (net.mode === "client") sendClientAction({ action: "shopLeave" });
    else applyShopLeave(myIdx);
  };
  bottomRow.appendChild(leaveBtn);

  if (!state.pendingShop.looted) {
    const fightBtn = document.createElement("button");
    fightBtn.className = "modal-btn modal-btn-red";
    fightBtn.textContent =
      activeConnectedPlayers().length > 1
        ? "PUNCH MERCHANT 🔫 (PULLS YOU IN)"
        : "FIGHT MERCHANT 🔫 (10M HP)";
    fightBtn.onclick = () => {
      hideFloatingCardTip();
      if (net.mode === "client") sendClientAction({ action: "shopFightMerchant" });
      else applyShopFightMerchant(myIdx);
    };
    bottomRow.appendChild(fightBtn);
  } else {
    const revMerchBtn = document.createElement("button");
    revMerchBtn.className = "modal-btn modal-btn-purple";
    const canRev = p.bux >= 150 && p.maxHp - 5 >= 10 && p.hp - 10 >= 1;
    revMerchBtn.disabled = !canRev;
    revMerchBtn.textContent = "🕯️ BLACK MAGIC: REVIVE MERCHANT (150$ -5 MaxHP -10 HP • +50% ADDCOUNT)";
    revMerchBtn.onclick = () => {
      hideFloatingCardTip();
      if (net.mode === "client") sendClientAction({ action: "blackMagicRevive", target: "merchant" });
      else applyBlackMagicRevive(myIdx, "merchant", false);
    };
    bottomRow.appendChild(revMerchBtn);
  }

  els.arenaNode.appendChild(bottomRow);
}

const GUNSMITH_COSTS = {
  grip: { coin: 120, maxHp: 3, hp: 5 },
  doubleBlue: { coin: 180, maxHp: 4, hp: 6 },
  convertMag: { coin: 220, maxHp: 5, hp: 8 },
  extendMag: { coin: 140, maxHp: 2, hp: 5 },
  expandBlueMag: { coin: 200, maxHp: 3, hp: 6 },
  buyGun: { coin: 260, maxHp: 6, hp: 10 },
  bulletDmg: { coin: 300, maxHp: 5, hp: 8 },
  mergeAll: { coin: 350, maxHp: 6, hp: 10 }
};

function hasFoughtSuperBoss() {
  const rep = state.reputation || {};
  return Boolean(
    state.foughtSuperBoss ||
      state.merchantDefeated ||
      state.gunsmithDefeated ||
      (rep.merchantKills || 0) > 0 ||
      (rep.gunsmithKills || 0) > 0 ||
      Object.keys(state.merchantGrudge || {}).length > 0 ||
      Object.keys(state.gunsmithGrudge || {}).length > 0
  );
}

function getPlayerGunsmithGrudge(p) {
  if (!p || !state.gunsmithGrudge) return 0;
  return state.gunsmithGrudge[(p.name || "").toLowerCase()] || 0;
}

function getGunsmithCost(p, upgradeId) {
  if (state.gunsmithDefeated) return { coin: 0, maxHp: 0, hp: 0, isScrap: true };
  const base = GUNSMITH_COSTS[upgradeId];
  if (!base) return null;
  const n = Math.max(0, (p && p.gunsmithPurchases) || 0);
  const grudge = getPlayerGunsmithGrudge(p);
  const mult = Math.pow(1.45, n) * Math.min(3.5, 1 + grudge * 0.5);
  return {
    coin: Math.round(base.coin * mult),
    maxHp: base.maxHp + n,
    hp: base.hp + Math.floor(n * 1.5)
  };
}

function applyGunsmithFight(playerIdx) {
  if (!state.pendingGunsmith) return;
  const attacker = state.players[playerIdx];
  if (!attacker || attacker.disconnected) return;
  if (attacker.hp <= 0) attacker.hp = 1;
  state.pendingGunsmith = null;
  if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
  startCustomBattle(state.wave, {
    enemies: [{ typeId: "boss_gunsmith", rank: "boss", variants: [] }],
    nodeType: "boss",
    bannerText: `${attacker.name.toUpperCase()} CHALLENGED THE GUNSMITH!!`,
    logText: `${attacker.name} swung at THE GUNSMITH - 250M+ HP, MAG-FED, AND 2X ATTACKS!!`,
    isGunsmithFight: true,
    participants: [playerIdx]
  });
}

function openGunsmithNode() {
  hideTitleScreen();
  state.pendingGunsmith = { donePlayers: {}, selectedGunIdx: {}, scrapsTaken: {} };
  state.players.forEach((pl) => {
    if (!pl.disconnected) pl.gunsmithVisits = (pl.gunsmithVisits || 0) + 1;
  });
  log("the gunsmith's back-alley workshop");
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  syncOnline();
  render();
  syncModalsFromState();
}

function canAffordGunsmith(p, cost) {
  return p && p.bux >= cost.coin && p.maxHp - cost.maxHp >= 10 && p.hp - cost.hp >= 1;
}

function payGunsmith(p, cost) {
  p.bux -= cost.coin;
  p.maxHp = Math.max(10, p.maxHp - cost.maxHp);
  p.hp = Math.max(1, Math.min(p.maxHp, p.hp - cost.hp));
}

function applyGunsmithUpgrade(playerIdx, gunIdx, upgradeId) {
  if (!state.pendingGunsmith || state.pendingGunsmith.donePlayers[playerIdx]) return;
  const p = state.players[playerIdx];
  if (!p) return;
  ensurePlayerGuns(p);
  const cost = getGunsmithCost(p, upgradeId);
  if (!cost || !canAffordGunsmith(p, cost)) {
    log("can't afford that gunsmith work!");
    return;
  }
  if (state.gunsmithDefeated) {
    if (!state.pendingGunsmith.scrapsTaken) state.pendingGunsmith.scrapsTaken = {};
    if (upgradeId === "buyGun" || state.pendingGunsmith.scrapsTaken[playerIdx]) {
      log(upgradeId === "buyGun" ? "can't buy new guns from an empty forge!" : "already took your 1 free scrap from this forge!");
      return;
    }
    state.pendingGunsmith.scrapsTaken[playerIdx] = true;
  }
  if (upgradeId === "mergeAll") {
    if (state.gunsmithDefeated) {
      log("can't mass-merge at an empty forge!");
      return;
    }
    const groups = {};
    const kept = [];
    p.masterDeck.forEach((c) => {
      if (c.id === "gun" || c.id === "gun_mag" || (CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].curse)) {
        kept.push(c);
        return;
      }
      if (!groups[c.id]) groups[c.id] = [];
      groups[c.id].push(c);
    });
    let mergedGroups = 0;
    let cardsRemoved = 0;
    Object.keys(groups).forEach((cid) => {
      const arr = groups[cid];
      if (arr.length <= 1) {
        kept.push(arr[0]);
        return;
      }
      const totalLv = arr.reduce((sum, c) => sum + (c.level || 1), 0);
      kept.push(makeCard(cid, totalLv));
      mergedGroups += 1;
      cardsRemoved += arr.length - 1;
    });
    if (mergedGroups === 0) {
      log("no duplicate cards to merge!");
      return;
    }
    payGunsmith(p, cost);
    p.gunsmithPurchases = (p.gunsmithPurchases || 0) + 1;
    p.masterDeck = kept;
    playSfx("tape");
    showBanner(`MERGED ${cardsRemoved} CARDS!`, "banner-bang");
    log(`${p.name} merged ${cardsRemoved} duplicate card(s) across ${mergedGroups} type(s) at the Gunsmith!`);
  } else if (upgradeId === "buyGun") {
    payGunsmith(p, cost);
    p.gunsmithPurchases = (p.gunsmithPurchases || 0) + 1;
    p.guns.push(createGun({ bullets: 1 }));
    syncLegacyGunFields(p);
    playSfx("reload");
    log(`${p.name} bought a fresh base revolver from the Gunsmith! (prices rose!)`);
  } else {
    const g = p.guns[gunIdx];
    if (!g) return;
    if (upgradeId === "grip" && !g.grip) {
      payGunsmith(p, cost);
      p.gunsmithPurchases = (p.gunsmithPurchases || 0) + 1;
      g.grip = true;
      playSfx("tape");
      log(`${p.name} upgraded Gun #${gunIdx + 1} Grip (1 hand slot)! (prices rose!)`);
    } else if (upgradeId === "doubleBlue" && !g.hasMag && g.maxBlue < 2) {
      payGunsmith(p, cost);
      p.gunsmithPurchases = (p.gunsmithPurchases || 0) + 1;
      g.maxBlue = 2;
      playSfx("reload");
      log(`${p.name} unlocked DOUBLE BLUE chambers on Gun #${gunIdx + 1}! (prices rose!)`);
    } else if (upgradeId === "convertMag" && !g.hasMag) {
      payGunsmith(p, cost);
      p.gunsmithPurchases = (p.gunsmithPurchases || 0) + 1;
      g.hasMag = true;
      g.maxBullets = 12;
      g.maxBlue = 2;
      g.magNormal = g.bullets || 0;
      g.magBlue = (g.bluePositions || []).length;
      g.bullets = 0;
      g.bluePositions = [];
      playSfx("reload");
      log(`${p.name} converted Gun #${gunIdx + 1} to a MAG-FED weapon! (prices rose!)`);
    } else if (upgradeId === "extendMag" && g.hasMag && g.maxBullets < 30) {
      payGunsmith(p, cost);
      p.gunsmithPurchases = (p.gunsmithPurchases || 0) + 1;
      g.maxBullets = Math.min(30, g.maxBullets + 6);
      playSfx("tape");
      log(`${p.name} extended Gun #${gunIdx + 1} mag to ${g.maxBullets} bullets! (prices rose!)`);
    } else if (upgradeId === "expandBlueMag" && g.hasMag && g.maxBlue < 3) {
      payGunsmith(p, cost);
      p.gunsmithPurchases = (p.gunsmithPurchases || 0) + 1;
      g.maxBlue = 3;
      playSfx("reload");
      log(`${p.name} unlocked 3 blue bullet mag slots on Gun #${gunIdx + 1}! (prices rose!)`);
    } else if (upgradeId === "bulletDmg" && hasFoughtSuperBoss() && (g.bulletDmgTier || 0) < 8) {
      payGunsmith(p, cost);
      p.gunsmithPurchases = (p.gunsmithPurchases || 0) + 1;
      g.bulletDmgTier = (g.bulletDmgTier || 0) + 1;
      playSfx("bang");
      log(`${p.name} forged High-Caliber Barrel Lv${g.bulletDmgTier} on Gun #${gunIdx + 1} (${fmtBigNum(getGunBulletDamage(p, g))} dmg/shot)!`);
    } else {
      return;
    }
    syncLegacyGunFields(p);
  }
  syncOnline();
  render();
  syncModalsFromState();
}

function applyGunsmithLeave(playerIdx) {
  if (!state.pendingGunsmith) return;
  state.pendingGunsmith.donePlayers[playerIdx] = true;
  playSfx("card");
  checkGunsmithComplete();
}

function checkGunsmithComplete() {
  if (!state.pendingGunsmith) return;
  const connected = activeConnectedPlayers();
  if (connected.every((pl) => state.pendingGunsmith.donePlayers[state.players.indexOf(pl)])) {
    state.pendingGunsmith = null;
    openPathChoices();
  } else {
    syncOnline();
    render();
    syncModalsFromState();
  }
}

function showGunsmithModal() {
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const p = state.players[myIdx];
  ensurePlayerGuns(p);
  const isDone = Boolean(state.pendingGunsmith.donePlayers[myIdx]);

  els.arenaNode.innerHTML = "";
  const npcRow = document.createElement("div");
  npcRow.className = "arena-npc-row";
  const art = document.createElement("div");
  art.className = "shop-art";
  if (state.gunsmithDefeated) {
    art.innerHTML = '<div class="empty-forge-sign">EMPTY FORGE<br/>LOOTED</div>';
  } else {
    loadArt("webp/gunsmith.webp", (url) => {
      const img = document.createElement("img");
      img.src = url;
      img.alt = "gunsmith";
      art.appendChild(img);
    });
  }
  npcRow.appendChild(art);

  const quoteBox = document.createElement("div");
  quoteBox.className = "arena-quote";
  quoteBox.textContent = isDone
    ? '"waiting for your squad to finish..."'
    : '"custom steel ain\'t cheap - coin, blood, and permanent max HP."';
  const gsGrudge = getPlayerGunsmithGrudge(p);
  const scrapUsed = Boolean(state.pendingGunsmith.scrapsTaken && state.pendingGunsmith.scrapsTaken[myIdx]);
  if (state.gunsmithDefeated) {
    quoteBox.textContent = scrapUsed
      ? "(empty forge - you already took your 1 free leftover scrap)"
      : "(empty forge - take ONE free leftover upgrade scrap, no new guns)";
  } else if (gsGrudge > 0) {
    quoteBox.textContent = `"oh it's the runner... +${Math.min(250, gsGrudge * 50)}% FORGE ADDCOUNT!!"`;
  }
  npcRow.appendChild(quoteBox);
  els.arenaNode.appendChild(npcRow);

  if (isDone) return;

  const panel = document.createElement("div");
  panel.className = "arena-panel";
  const jobsDone = p.gunsmithPurchases || 0;
  const statStrip = document.createElement("div");
  statStrip.className = "shop-bux-pill";
  statStrip.textContent = `${fmtBigNum(p.bux)} LE COIN • ${fmtBigNum(p.hp)}/${fmtBigNum(p.maxHp)} HP • ${p.guns.length} GUN(S)${jobsDone > 0 ? ` • ${jobsDone} JOB(S) (+${Math.round((Math.pow(1.45, jobsDone) - 1) * 100)}%)` : ""}`;
  panel.appendChild(statStrip);

  const selIdx = Math.min(Math.max(0, state.pendingGunsmith.selectedGunIdx[myIdx] || 0), Math.max(0, p.guns.length - 1));
  state.pendingGunsmith.selectedGunIdx[myIdx] = selIdx;

  if (p.guns.length > 0) {
    const tabRow = document.createElement("div");
    tabRow.className = "tab-bar";
    p.guns.forEach((g, idx) => {
      const b = document.createElement("button");
      b.className = `tab-btn${idx === selIdx ? " active" : ""}`;
      b.textContent = `Gun #${idx + 1} (${g.hasMag ? `MAG ${g.magNormal}N/${g.magBlue}B` : `${g.bullets}/6`}${g.grip ? " • GRIP" : ""})`;
      b.onclick = () => {
        state.pendingGunsmith.selectedGunIdx[myIdx] = idx;
        showGunsmithModal();
      };
      tabRow.appendChild(b);
    });
    panel.appendChild(tabRow);
  }

  const grid = document.createElement("div");
  grid.className = "gunsmith-grid";
  const makeOpt = (title, desc, upgradeId, blockedReason = "") => {
    const cost = getGunsmithCost(p, upgradeId);
    const scrapBlocked = state.gunsmithDefeated && state.pendingGunsmith.scrapsTaken && state.pendingGunsmith.scrapsTaken[myIdx] ? "LOOTED" : "";
    const reason = blockedReason || scrapBlocked;
    const ok = !reason && canAffordGunsmith(p, cost);
    const card = document.createElement("div");
    card.className = "shop-item-box gunsmith-card";
    const costText = cost.isScrap ? (scrapBlocked ? "1/1 USED" : "1 FREE SCRAP") : `${fmtBigNum(cost.coin)}$ • -${cost.maxHp} MaxHP • -${cost.hp} HP`;
    card.innerHTML = `<strong>${title}</strong><span class="reward-caption">${desc}</span><div class="gs-cost">${costText}</div>`;
    blockedReason = reason;
    const btn = document.createElement("button");
    btn.className = "price-btn";
    btn.disabled = !ok;
    btn.textContent = blockedReason || (ok ? "UPGRADE" : "CAN'T AFFORD");
    btn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "gunsmithBuy", gunIdx: selIdx, upgradeId });
      else applyGunsmithUpgrade(myIdx, selIdx, upgradeId);
    };
    card.appendChild(btn);
    grid.appendChild(card);
  };

  const g = p.guns[selIdx];
  if (g) {
    makeOpt("Ergonomic Grip", "Makes THIS gun take 1 hand slot instead of 2.", "grip", g.grip ? "OWNED" : "");
    if (hasFoughtSuperBoss()) {
      const curTier = g.bulletDmgTier || 0;
      const curDmg = fmtBigNum(getGunBulletDamage(p, g));
      const nextDmg = fmtBigNum(getGunBulletDamage(p, { ...g, bulletDmgTier: curTier + 1 }));
      makeOpt(
        `High-Caliber Barrel (Lv${curTier})`,
        `5x bullet damage per level (${curDmg} -> ${nextDmg} dmg/shot).`,
        "bulletDmg",
        curTier >= 8 ? "MAX LV8" : ""
      );
    }
    if (!g.hasMag) {
      makeOpt("Double Blue Chambers", "Allows up to 2 BLUE bullets in THIS revolver.", "doubleBlue", g.maxBlue >= 2 ? "MAXED" : "");
      makeOpt("Convert to Magazine", "Splits gun into Non-Chamber + Mag card (cap 12N / 2B).", "convertMag");
    } else {
      makeOpt("Extend Magazine", "+6 normal bullet cap (limit 30).", "extendMag", g.maxBullets >= 30 ? "MAX 30" : "");
      makeOpt("Triple Blue Mag", "Allows up to 3 BLUE bullets in THIS magazine.", "expandBlueMag", g.maxBlue >= 3 ? "MAX 3" : "");
    }
  } else {
    const emptyMsg = document.createElement("div");
    emptyMsg.className = "empty-pile-msg";
    emptyMsg.textContent = "no guns to upgrade - buy a fresh revolver below!";
    grid.appendChild(emptyMsg);
  }
  panel.appendChild(grid);

  const bottomRow = document.createElement("div");
  bottomRow.className = "shop-bottom-actions";

  if (!state.gunsmithDefeated) {
    const buyCost = getGunsmithCost(p, "buyGun");
    const canBuyGun = canAffordGunsmith(p, buyCost);
    const buyGunBtn = document.createElement("button");
    buyGunBtn.className = "modal-btn modal-btn-blue";
    buyGunBtn.disabled = !canBuyGun;
    buyGunBtn.textContent = `BUY ANOTHER GUN (${fmtBigNum(buyCost.coin)}$ • -${buyCost.maxHp} MaxHP • -${buyCost.hp} HP)`;
    buyGunBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "gunsmithBuy", gunIdx: -1, upgradeId: "buyGun" });
      else applyGunsmithUpgrade(myIdx, -1, "buyGun");
    };
    bottomRow.appendChild(buyGunBtn);

    const dupeCounts = {};
    p.masterDeck.forEach((c) => {
      if (c.id === "gun" || c.id === "gun_mag" || (CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].curse)) return;
      dupeCounts[c.id] = (dupeCounts[c.id] || 0) + 1;
    });
    const mergeableCount = Object.values(dupeCounts).reduce((s, n) => s + Math.max(0, n - 1), 0);
    const mergeCost = getGunsmithCost(p, "mergeAll");
    const mergeBtn = document.createElement("button");
    mergeBtn.className = "modal-btn modal-btn-green";
    mergeBtn.disabled = mergeableCount === 0 || !canAffordGunsmith(p, mergeCost);
    mergeBtn.textContent = mergeableCount > 0
      ? `MERGE ALL DUPES (-${mergeableCount} cards • ${fmtBigNum(mergeCost.coin)}$ • -${mergeCost.maxHp} MaxHP • -${mergeCost.hp} HP)`
      : "MERGE ALL DUPES (NO DUPES)";
    mergeBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "gunsmithBuy", gunIdx: -1, upgradeId: "mergeAll" });
      else applyGunsmithUpgrade(myIdx, -1, "mergeAll");
    };
    bottomRow.appendChild(mergeBtn);
  } else {
    const revGsBtn = document.createElement("button");
    revGsBtn.className = "modal-btn modal-btn-purple";
    const canRev = p.bux >= 300 && p.maxHp - 8 >= 10 && p.hp - 15 >= 1;
    revGsBtn.disabled = !canRev;
    revGsBtn.textContent = "🕯️ BLACK MAGIC: REVIVE GUNSMITH (300$ -8 MaxHP -15 HP • +100% ADDCOUNT)";
    revGsBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "blackMagicRevive", target: "gunsmith" });
      else applyBlackMagicRevive(myIdx, "gunsmith", false);
    };
    bottomRow.appendChild(revGsBtn);
  }

  if (!state.gunsmithDefeated) {
    const fightGsBtn = document.createElement("button");
    fightGsBtn.className = "modal-btn modal-btn-red";
    fightGsBtn.textContent =
      activeConnectedPlayers().length > 1
        ? "FIGHT GUNSMITH 🔫 (250M+ HP • SOLO)"
        : "FIGHT GUNSMITH 🔫 (250M+ HP)";
    fightGsBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "gunsmithFight" });
      else applyGunsmithFight(myIdx);
    };
    bottomRow.appendChild(fightGsBtn);
  }

  const leaveBtn = document.createElement("button");
  leaveBtn.className = "modal-btn";
  leaveBtn.textContent = "leave gunsmith";
  leaveBtn.onclick = () => {
    if (net.mode === "client") sendClientAction({ action: "gunsmithLeave" });
    else applyGunsmithLeave(myIdx);
  };
  bottomRow.appendChild(leaveBtn);

  panel.appendChild(bottomRow);
  els.arenaNode.appendChild(panel);
}

function openCampfireNode() {
  hideTitleScreen();
  state.players.forEach((pl) => { if (!pl.disconnected && hasRelic(pl, "coupon_stash")) pl.bux += 15; });
  state.pendingCampfire = { donePlayers: {} };
  state.campfireSubMode = null;
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  syncOnline();
  render();
  syncModalsFromState();
}

function applyCampfireAction(playerIdx, choice, targetIdx = 0) {
  if (!state.pendingCampfire || state.pendingCampfire.donePlayers[playerIdx]) return;
  const p = state.players[playerIdx];
  if (!p) return;

  if (choice === "heal") {
    const amt = Math.ceil(p.maxHp * 0.4);
    const gained = healPlayer(p, amt);
    if (state.runMemory) state.runMemory.campfireNotes.push("slept at a campfire");
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${gained} HP`, "fp-heal", true, { kind: "player" });
    log(`${p.name} rested at the campfire (+${gained} hp)`);
  } else if (choice === "maxhp") {
    p.maxHp += 10;
    p.hp = Math.min(p.maxHp, p.hp + 10);
    if (state.runMemory) state.runMemory.campfireNotes.push("bulked up at a campfire");
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText("+10 MAX HP", "fp-heal", true, { kind: "player" });
    log(`${p.name} bulked up at the campfire (+10 MaxHP, +10 hp)`);
  } else if (choice === "upgrade") {
    const card = p.masterDeck[targetIdx];
    if (card) {
      card.level += 1;
      if (state.runMemory) state.runMemory.campfireNotes.push(`upgraded ${CARD_LIBRARY[card.id].name}`);
      playSfx("tape");
      spawnFloatText(`+1 ${CARD_LIBRARY[card.id].name}`, "fp-warn", true, { kind: "player" });
      log(`${p.name} upgraded ${CARD_LIBRARY[card.id].name}`);
    }
  } else if (choice === "remove") {
    if (targetIdx >= 0 && targetIdx < p.masterDeck.length) {
      const rem = p.masterDeck.splice(targetIdx, 1)[0];
      let extra = "";
      if (hasRelic(p, "recycling_bin")) {
        healPlayer(p, 10);
        p.bux += 15;
        extra = " (+10 hp & +15$ recycling bin!)";
      }
      if (state.runMemory) state.runMemory.campfireNotes.push(`burned ${CARD_LIBRARY[rem.id].name}`);
      playSfx("yeet");
      log(`${p.name} trashed ${CARD_LIBRARY[rem.id].name}${extra}`);
    }
  } else if (choice === "revive") {
    const deadAlly = state.players[targetIdx];
    if (deadAlly && deadAlly.hp <= 0 && !deadAlly.disconnected) {
      deadAlly.hp = Math.ceil(deadAlly.maxHp * 0.5);
      playSfx("heal");
      triggerScreenFx("fx-heal");
      spawnFloatText(`REVIVED ${deadAlly.name}`, "fp-heal", true, { kind: "player" });
      log(`${p.name} revived ${deadAlly.name}!`);
    }
  }

  state.pendingCampfire.donePlayers[playerIdx] = true;
  render();
  checkCampfireComplete();
}

function checkCampfireComplete() {
  if (!state.pendingCampfire) return;
  const connected = activeConnectedPlayers();
  const allDone = connected.every(
    (pl) => state.pendingCampfire.donePlayers[state.players.indexOf(pl)]
  );
  if (allDone) {
    state.pendingCampfire = null;
    state.campfireSubMode = null;
    openPathChoices();
  } else {
    syncOnline();
    render();
    syncModalsFromState();
  }
}

function showCampfireModal() {
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const p = state.players[myIdx];
  const isDone = Boolean(state.pendingCampfire.donePlayers[myIdx]);

  els.arenaNode.innerHTML = "";

  const titleBar = document.createElement("div");
  titleBar.className = "arena-title-bar";
  titleBar.innerHTML = `<h2>campfire</h2><p>${
    isDone ? "waiting for teammates at the campfire..." : `choose 1 action (${p.hp}/${p.maxHp} HP)`
  }</p>`;
  els.arenaNode.appendChild(titleBar);

  if (!state.campfireSubMode) {
    const npcImg = document.createElement("img");
    npcImg.className = "arena-npc-img hidden";
    npcImg.alt = "campfire";
    els.arenaNode.appendChild(npcImg);

    loadArt("webp/campfire.webp", (url) => {
      npcImg.src = url;
      npcImg.classList.remove("hidden");
    });
  }

  if (isDone) return;

  if (state.campfireSubMode === "upgrade" || state.campfireSubMode === "remove") {
    const isRem = state.campfireSubMode === "remove";
    const panel = document.createElement("div");
    panel.className = "arena-panel";

    const subTitle = document.createElement("div");
    subTitle.className = "shop-section-title";
    subTitle.textContent = isRem ? "pick a card to permanently remove" : "pick a card to permanently upgrade (+1)";
    panel.appendChild(subTitle);

    const deckRow = document.createElement("div");
    deckRow.className = "shop-cards-row";

    p.masterDeck.forEach((cardObj, deckIdx) => {
      const def = CARD_LIBRARY[cardObj.id];
      const wrap = document.createElement("div");
      wrap.className = "reward-wrap";
      const cardEl = buildCardElement(cardObj, -1, true, 0, p);
      attachFloatingCardTip(cardEl, cardObj, p, !isRem);
      cardEl.onclick = () => {
        hideFloatingCardTip();
        state.campfireSubMode = null;
        if (net.mode === "client") {
          sendClientAction({ action: "campfireAction", choice: isRem ? "remove" : "upgrade", targetIdx: deckIdx });
        } else {
          applyCampfireAction(myIdx, isRem ? "remove" : "upgrade", deckIdx);
        }
      };
      const caption = document.createElement("div");
      caption.className = "reward-caption";
      const plus = cardObj.level > 1 ? ` +${cardObj.level - 1}` : "";
      caption.textContent = `${def.name}${plus}`;
      wrap.appendChild(cardEl);
      wrap.appendChild(caption);
      deckRow.appendChild(wrap);
    });
    panel.appendChild(deckRow);

    const backBtn = document.createElement("button");
    backBtn.className = "modal-btn";
    backBtn.textContent = "back";
    backBtn.onclick = () => {
      hideFloatingCardTip();
      state.campfireSubMode = null;
      showCampfireModal();
    };
    panel.appendChild(backBtn);
    els.arenaNode.appendChild(panel);
    return;
  }

  const actions = document.createElement("div");
  actions.className = "arena-actions";

  const healAmt = Math.ceil(p.maxHp * 0.4);
  const restBtn = document.createElement("button");
  restBtn.className = "modal-btn modal-btn-green";
  restBtn.textContent = `rest (+${healAmt} HP)`;
  restBtn.onclick = () => {
    if (net.mode === "client") sendClientAction({ action: "campfireAction", choice: "heal", targetIdx: 0 });
    else applyCampfireAction(myIdx, "heal", 0);
  };
  actions.appendChild(restBtn);

  const maxHpBtn = document.createElement("button");
  maxHpBtn.className = "modal-btn modal-btn-green";
  maxHpBtn.textContent = "bulk up (+10 MaxHP)";
  maxHpBtn.onclick = () => {
    if (net.mode === "client") sendClientAction({ action: "campfireAction", choice: "maxhp", targetIdx: 0 });
    else applyCampfireAction(myIdx, "maxhp", 0);
  };
  actions.appendChild(maxHpBtn);

  const upgBtn = document.createElement("button");
  upgBtn.className = "modal-btn";
  upgBtn.textContent = "upgrade a card (+1)";
  upgBtn.disabled = p.masterDeck.length === 0;
  upgBtn.onclick = () => {
    state.campfireSubMode = "upgrade";
    showCampfireModal();
  };
  actions.appendChild(upgBtn);

  const remBtn = document.createElement("button");
  remBtn.className = "modal-btn modal-btn-red";
  remBtn.textContent = "trash a card";
  remBtn.disabled = p.masterDeck.length === 0;
  remBtn.onclick = () => {
    state.campfireSubMode = "remove";
    showCampfireModal();
  };
  actions.appendChild(remBtn);

  state.players.forEach((ally, idx) => {
    if (ally.hp <= 0 && !ally.disconnected) {
      const revBtn = document.createElement("button");
      revBtn.className = "modal-btn modal-btn-blue";
      revBtn.textContent = `revive ${ally.name} (50% HP)`;
      revBtn.onclick = () => {
        if (net.mode === "client") sendClientAction({ action: "campfireAction", choice: "revive", targetIdx: idx });
        else applyCampfireAction(myIdx, "revive", idx);
      };
      actions.appendChild(revBtn);
    }
  });

  if (state.merchantDefeated) {
    const rmb = document.createElement("button");
    rmb.className = "modal-btn modal-btn-purple";
    rmb.disabled = p.bux < 150 || p.maxHp - 5 < 10 || p.hp - 10 < 1;
    rmb.textContent = "🕯️ revive merchant (150$ -5MaxHP)";
    rmb.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "blackMagicRevive", target: "merchant" });
      else applyBlackMagicRevive(myIdx, "merchant", false);
    };
    actions.appendChild(rmb);
  }
  if (state.gunsmithDefeated) {
    const rgb = document.createElement("button");
    rgb.className = "modal-btn modal-btn-purple";
    rgb.disabled = p.bux < 300 || p.maxHp - 8 < 10 || p.hp - 15 < 1;
    rgb.textContent = "🕯️ revive gunsmith (300$ -8MaxHP)";
    rgb.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "blackMagicRevive", target: "gunsmith" });
      else applyBlackMagicRevive(myIdx, "gunsmith", false);
    };
    actions.appendChild(rgb);
  }

  els.arenaNode.appendChild(actions);
}

function openEventNode() {
  hideTitleScreen();
  const nonRepeatPool = MYSTERY_EVENTS.filter((e) => e.id !== state.lastEventId);
  const gameshows = nonRepeatPool.filter((e) => e.isGameshow);
  const allPool = nonRepeatPool.length > 0 ? nonRepeatPool : MYSTERY_EVENTS;
  const ev = Math.random() < 0.65 && gameshows.length > 0 ? randomFrom(gameshows) : randomFrom(allPool);
  state.lastEventId = ev.id;
  if (typeof codexMark === "function") codexMark("events", ev.id);
  let variantIdx = 0;
  let briefcases = null;
  let doors = null;

  if (ev.id === "ac_gameshow") {
    variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.ac_gameshow.length);
  } else if (ev.id === "cash_cab") {
    variantIdx = Math.floor(Math.random() * GOOF_TRIVIA_BANK.length);
  } else if (ev.id === "briefcase_deal") {
    variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.briefcase_pools.length);
    briefcases = shuffle(GAMESHOW_BANKS.briefcase_pools[variantIdx].cases);
  } else if (ev.id === "price_is_wrong") {
    variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.price_is_wrong.length);
  } else if (ev.id === "three_doors") {
    variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.three_doors.length);
    doors = shuffle(GAMESHOW_BANKS.three_doors[variantIdx].doors);
  } else if (ev.id === "family_brawl") {
    variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.family_brawl.length);
  }

  state.pendingEvent = {
    eventId: ev.id,
    variantIdx,
    triviaIdx: ev.id === "cash_cab" ? variantIdx : 0,
    briefcases,
    doors,
    pendingAmbush: null,
    results: {},
    donePlayers: {}
  };
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  syncOnline();
  render();
  syncModalsFromState();
}

function recordEventNote(note) {
  if (!note) return;
  if (!state.runMemory && typeof createRunMemory === "function") state.runMemory = createRunMemory();
  if (state.runMemory) {
    state.runMemory.eventNotes.push(note);
    if (state.runMemory.eventNotes.length > 10) state.runMemory.eventNotes.shift();
  }
}

function queueEventAmbush(enemies, bannerText, logText, nodeType = "fight") {
  if (!state.pendingEvent) return;
  if (!state.pendingEvent.pendingAmbush) {
    state.pendingEvent.pendingAmbush = {
      enemies: [...enemies],
      nodeType,
      bannerText: bannerText || "AMBUSH!!",
      logText: logText || "SURPRISE BATTLE!!"
    };
  }
}

function applyEventChoice(playerIdx, choiceId) {
  if (!state.pendingEvent || state.pendingEvent.results[playerIdx] || state.pendingEvent.donePlayers[playerIdx]) return;
  const p = state.players[playerIdx];
  const evId = state.pendingEvent.eventId;
  const vIdx = state.pendingEvent.variantIdx || 0;
  let resultMsg = "nothing happened.";
  let tone = "info";
  let badge = "DONE";
  let triggeredBattle = false;

  if (evId === "ac_gameshow") {
    if (choiceId === "ac6") {
      p.bux += 50;
      const cardId = randomFrom(DROP_BY_RARITY.rare);
      p.masterDeck.push(makeCard(cardId, 1));
      playSfx("win");
      tone = "good";
      badge = "JACKPOT!";
      resultMsg = `HOST: "GO DANCE WITH THE ANGELS!! CORRECT!! AC6 IS PEAK!!" (+50 le coin & rare card: ${CARD_LIBRARY[cardId].name}!)`;
      recordEventNote("aced the AC6 gameshow");
    } else if (choiceId === "ac7") {
      p.bux += 18;
      playSfx("cash");
      tone = "ok";
      badge = "DECENT";
      resultMsg = `HOST: "Good taste, Trigger's cool, still no Allied Attack though. Have a consolation prize!" (+18 le coin)`;
      recordEventNote("picked AC7 on the gameshow");
    } else if (choiceId === "armored_core") {
      playSfx("trombone");
      tone = "bad";
      badge = "TRAPDOOR AMBUSH!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "mallcop" }, { typeId: "burglar" }], "TRAPDOOR AMBUSH!!", "You fell through the gameshow trapdoor into a basement brawl!");
      resultMsg = `HOST: "THAT'S A MECH GAME NOT FIGHTER JETS!! WRONG AC!!" *TRAPDOOR DROPS YOU INTO BATTLE!!*`;
      recordEventNote("fell through the AC gameshow trapdoor");
    } else if (choiceId === "animal_crossing") {
      p.masterDeck.push(makeCard("spam_call", 1));
      playSfx("honk");
      tone = "bad";
      badge = "WRONG GENRE!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "goose", variants: ["angry"] }], "HONK AMBUSH!!", "Tom Nook sent an ANGRY GOOSE to collect your kneecaps!!");
      resultMsg = `HOST: "ANIMAL CROSSING?! TOM NOOK SENT AN ANGRY GOOSE TO FIGHT YOU!!" (+Spam Call & FIGHT!)`;
      recordEventNote("answered Animal Crossing on an Ace Combat gameshow");
    } else if (choiceId === "tax_evade") {
      p.bux += 45;
      p.masterDeck.push(makeCard("tax_evasion", 1));
      playSfx("win");
      tone = "good";
      badge = "GENIUS!";
      resultMsg = `HOST: "CAYMAN CARPARK APPROVED!!" (+45 le coin & Tax Evasion card!)`;
      recordEventNote("won the rent gameshow with tax evasion");
    } else if (choiceId === "tip_landlord") {
      p.bux += 15;
      playSfx("cash");
      tone = "ok";
      badge = "BOOTLICKER";
      resultMsg = `HOST: "Weird flex tipping your landlord, here's 15 le coin."`;
    } else if (choiceId === "buy_jpeg") {
      playSfx("trombone");
      tone = "bad";
      badge = "RUGPULLED!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "cryptobro" }], "CRYPTO AMBUSH!!", "A Crypto Bro jumped on stage to shill his coin by force!!");
      resultMsg = `HOST: "WRONG!! A CRYPTO BRO JUST RUSHED THE STAGE!!" (PREPARE TO FIGHT!)`;
    } else if (choiceId === "squat") {
      playSfx("hit");
      tone = "bad";
      badge = "EVICTION FIGHT!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "landlord" }], "LANDLORD AMBUSH!!", "Your Landlord burst through the gameshow curtain!!");
      resultMsg = `HOST: "OH NO!! YOUR LANDLORD WAS IN THE AUDIENCE!!" (PREPARE TO FIGHT!)`;
    } else if (choiceId === "snag") {
      healPlayer(p, 10);
      p.bux += 35;
      p.masterDeck.push(makeCard("bunnings_snag", 1));
      playSfx("win");
      tone = "good";
      badge = "AUSSIE ICON!";
      resultMsg = `HOST: "CORRECT!! ONIONS UNDERNEATH SAVES LIVES!!" (+35 le coin, +10 hp & Bunnings Snag!)`;
    } else if (choiceId === "kebab") {
      healPlayer(p, 8);
      p.bux += 18;
      playSfx("heal");
      tone = "ok";
      badge = "SOLID 2AM!";
      resultMsg = `HOST: "Respectable 2am choice! +18 le coin & +8 hp."`;
    } else if (choiceId === "bin_juice") {
      playSfx("honk");
      tone = "bad";
      badge = "IBIS DUEL!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "binchicken" }, { typeId: "racoon" }], "BIN JUICE AMBUSH!!", "Bin Chicken & Racoon heard you mention bin juice!!");
      resultMsg = `HOST: "YOU SUMMONED A BIN CHICKEN AND RACCOON!!" (PREPARE TO FIGHT!)`;
    } else if (choiceId === "expired_drink") {
      p.hp = Math.max(1, p.hp - 6);
      p.masterDeck.push(makeCard("drink", 1));
      playSfx("poison");
      tone = "bad";
      badge = "ZAPPED!";
      resultMsg = `HOST: "That can was from 2014! Took 6 dmg, kept the Energy Drink."`;
    } else if (choiceId === "emu") {
      p.bux += 45;
      const r = giveRandomRelic(p, false);
      playSfx("win");
      tone = "good";
      badge = "1932 CHAMP!";
      resultMsg = r ? `HOST: "UNDEFEATED SINCE 1932!! +45 le coin & relic: ${r.name}!"` : `HOST: "1932 CHAMP!! +75 le coin!"`;
      if (!r) p.bux += 30;
    } else if (choiceId === "goose") {
      playSfx("honk");
      tone = "bad";
      badge = "HONK OFF!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "goose" }, { typeId: "emu" }], "BIRD WAR!!", "A Goose & Rogue Emu are fighting YOU to settle the debate!!");
      resultMsg = `HOST: "AN EMU TOOK THAT PERSONALLY - BOTH BIRDS ARE FIGHTING YOU!!"`;
    } else if (choiceId === "florida") {
      p.bux += 20;
      playSfx("cash");
      tone = "ok";
      badge = "FAIR BET!";
      resultMsg = `HOST: "Strong contender! +20 le coin."`;
    } else if (choiceId === "mallcop") {
      playSfx("stun");
      tone = "bad";
      badge = "SEGWAY SQUAD!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "mallcop" }], "MALL COP AMBUSH!!", "The Mall Cop thinks you're mocking his segway!!");
      resultMsg = `HOST: "THE MALL COP IN THE CROWD TOOK OFFENSE!! FIGHT!!"`;
    } else if (choiceId === "cardboard") {
      p.bux += 35;
      healPlayer(p, 8);
      playSfx("win");
      tone = "good";
      badge = "LEGAL!";
      resultMsg = `HOST: "100% STREET LEGAL!! +35 le coin & +8 hp!"`;
    } else if (choiceId === "cfa44") {
      p.bux += 50;
      p.masterDeck.push(makeCard(randomFrom(DROP_BY_RARITY.rare), 1));
      playSfx("win");
      tone = "good";
      badge = "BASED!";
      resultMsg = `HOST: "TECHNICALLY NOT BANNED IN THE COLES BYLAWS!! +50 le coin & +1 Rare Card!"`;
    } else if (choiceId === "fake100") {
      playSfx("trombone");
      tone = "bad";
      badge = "AUDITED!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "taxauditor" }], "ATO AMBUSH!!", "A Tax Auditor burst onto the gameshow stage!!");
      resultMsg = `HOST: "AN ATO AUDITOR HEARD THAT!! PREPARE TO FIGHT!!"`;
    } else {
      playSfx("stun");
      tone = "bad";
      badge = "ARRESTED!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "mallcop" }], "SECURITY AMBUSH!!", "Westfield security tackled you on live TV!!");
      resultMsg = `HOST: "UNLICENSED VOLTAGE!! MALL COP AMBUSH!!"`;
    }
  } else if (evId === "cash_cab") {
    const qObj = GOOF_TRIVIA_BANK[state.pendingEvent.triviaIdx || vIdx || 0] || GOOF_TRIVIA_BANK[0];
    const picked = qObj.options.find((o) => o.id === choiceId) || qObj.options[0];
    resultMsg = picked.note;
    const effOutcome = picked.outcomeOverride || picked.outcome;
    if (effOutcome === "best") {
      tone = "good";
      badge = "CORRECT!";
      playSfx("win");
      if (qObj.id === "emu_war") {
        p.bux += 40;
        healPlayer(p, 6);
      } else if (qObj.id === "empty_gun") {
        p.bux += 35;
        p.masterDeck.push(makeCard(randomFrom(DROP_BY_RARITY.uncommon), 1));
      } else if (qObj.id === "oil_ignite") {
        p.bux += 40;
        p.masterDeck.push(makeCard("matchstick", 1));
      } else if (qObj.id === "drunkard_passive") {
        p.bux += 40;
        p.masterDeck.push(makeCard("vodka", 1));
      } else if (qObj.id === "tax_bill") {
        p.bux += 40;
        p.masterDeck.push(makeCard("tax_evasion", 1));
      } else if (qObj.id === "blue_bullet") {
        p.bux += 45;
        p.masterDeck.push(makeCard("gun_ammo", 1));
      } else if (qObj.id === "manager_boss") {
        p.bux += 45;
        p.masterDeck.push(makeCard(randomFrom(DROP_BY_RARITY.uncommon), 1));
      } else if (qObj.id === "bunnings_lore") {
        p.bux += 35;
        p.masterDeck.push(makeCard("bunnings_snag", 1));
      } else if (qObj.id === "landlord_rent") {
        p.bux += 40;
      } else {
        p.bux += 45;
        p.masterDeck.push(makeCard(randomFrom(DROP_BY_RARITY.rare), 1));
      }
      recordEventNote("won Cash Cab trivia");
    } else if (effOutcome === "ok") {
      tone = "ok";
      badge = "MEH";
      playSfx("cash");
      if (qObj.id === "oil_ignite") healPlayer(p, 5);
      else if (qObj.id === "bunnings_lore" && choiceId === "raw") {
        p.masterDeck.push(makeCard("onion", 1));
        healPlayer(p, 5);
      } else p.bux += 12;
    } else if (effOutcome === "ambush") {
      tone = "bad";
      badge = "CAB AMBUSH!";
      triggeredBattle = true;
      const ambEn = picked.ambushEnemies || [{ typeId: "drunkguy" }];
      queueEventAmbush(ambEn, "CASH CAB AMBUSH!!", "You got kicked out of the Cash Cab straight into a fight!!");
      playSfx("honk");
      recordEventNote("got ambushed in Cash Cab");
    } else if (effOutcome === "awful") {
      tone = "bad";
      badge = "EJECTED!";
      p.hp = Math.max(1, p.hp - 10);
      p.masterDeck.push(makeCard("parking_ticket", 1));
      playSfx("trombone");
      triggerScreenFx("fx-hurt", "screen-shake");
      recordEventNote("got ejected from Cash Cab");
    } else {
      tone = "bad";
      badge = "WRONG!";
      p.hp = Math.max(1, p.hp - (qObj.id === "empty_gun" ? 7 : 6));
      if (qObj.id === "empty_gun" && choiceId === "reload") p.masterDeck.push(makeCard("spam_call", 1));
      playSfx("playerHurt");
      triggerScreenFx("fx-hurt", "screen-shake");
      recordEventNote("failed Cash Cab trivia");
    }
  } else if (evId === "briefcase_deal") {
    if (choiceId === "banker") {
      p.bux += 20;
      playSfx("cash");
      tone = "ok";
      badge = "DEAL!";
      resultMsg = "You took the Banker's safe offer and walked away with +20 le coin.";
    } else {
      const idx = Number(choiceId.split("_")[1]) || 0;
      const pool = GAMESHOW_BANKS.briefcase_pools[vIdx] || GAMESHOW_BANKS.briefcase_pools[0];
      const cases = state.pendingEvent.briefcases || pool.cases;
      const inside = cases[idx] || "cash";
      if (inside === "jackpot") {
        p.bux += 45;
        const r = giveRandomRelic(p, false);
        playSfx("win");
        tone = "good";
        badge = "JACKPOT!";
        resultMsg = r ? `BRIEFCASE #${idx + 1} HAD THE JACKPOT!! +45 le coin & relic: ${r.name}!` : `BRIEFCASE #${idx + 1} HAD +75 LE COIN!!`;
        if (!r) p.bux += 30;
        recordEventNote("hit the Briefcase jackpot");
      } else if (inside === "rare_vault") {
        p.bux += 50;
        const cid = randomFrom(DROP_BY_RARITY.rare);
        p.masterDeck.push(makeCard(cid, 1));
        playSfx("win");
        tone = "good";
        badge = "MEGA VAULT!";
        resultMsg = `BRIEFCASE #${idx + 1} HAD +50 LE COIN & RARE CARD: ${CARD_LIBRARY[cid].name}!!`;
      } else if (inside === "relic_only") {
        const r = giveRandomRelic(p, false);
        playSfx("win");
        tone = "good";
        badge = "RELIC!";
        resultMsg = r ? `BRIEFCASE #${idx + 1} HAD A RELIC: ${r.name}!!` : `BRIEFCASE #${idx + 1} HAD +55 LE COIN!!`;
        if (!r) p.bux += 55;
      } else if (inside === "bullet_case") {
        if (p.hasGun && p.gunBullets < 6) {
          p.gunBullets += 1;
          playSfx("reload");
          resultMsg = `Briefcase #${idx + 1} had a live bullet - loaded straight into your gun!`;
        } else {
          p.masterDeck.push(makeCard("gun_ammo", 1));
          playSfx("card");
          resultMsg = `Briefcase #${idx + 1} had 1 Single Bullet card!`;
        }
        tone = "good";
        badge = "AMMO!";
      } else if (inside === "cash_big") {
        p.bux += 35;
        playSfx("cash");
        tone = "ok";
        badge = "+35$!";
        resultMsg = `Briefcase #${idx + 1} had a neat stack of +35 le coin!`;
      } else if (inside === "cash") {
        p.bux += 20;
        healPlayer(p, 5);
        playSfx("cash");
        tone = "ok";
        badge = "NOT BAD";
        resultMsg = `Briefcase #${idx + 1} had a sandwich and +20 le coin (+5 hp).`;
      } else if (inside === "dumpster_fight") {
        playSfx("honk");
        tone = "bad";
        badge = "AMBUSH!!";
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "racoon" }, { typeId: "binchicken" }], "BRIEFCASE AMBUSH!!", "A Raccoon & Bin Chicken burst out of Briefcase #" + (idx + 1) + "!!");
        resultMsg = `BRIEFCASE #${idx + 1} WAS FULL OF TRASH - A RACCOON & BIN CHICKEN JUMPED OUT!! PREPARE TO FIGHT!!`;
        recordEventNote("opened a briefcase full of trash animals");
      } else if (inside === "audit_fight") {
        playSfx("vine_boom");
        tone = "bad";
        badge = "AUDIT TRAP!!";
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "taxauditor" }], "AUDIT AMBUSH!!", "A Tax Auditor climbed out of Briefcase #" + (idx + 1) + "!!");
        resultMsg = `BRIEFCASE #${idx + 1} WAS AN ATO STING!! A TAX AUDITOR IS FIGHTING YOU!!`;
        recordEventNote("opened a Tax Auditor briefcase");
      } else {
        playSfx("honk");
        tone = "bad";
        badge = "GOOSE BATTLE!!";
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "goose", variants: ["angry"] }], "BRIEFCASE GOOSE!!", "An ANGRY GOOSE burst out of Briefcase #" + (idx + 1) + "!!");
        resultMsg = `AN ANGRY GOOSE FLEW OUT OF BRIEFCASE #${idx + 1}!! HONK!! IT WANTS HANDS - PREPARE TO FIGHT!!`;
        recordEventNote("got ambushed by a briefcase goose");
      }
    }
  } else if (evId === "price_is_wrong") {
    const item = GAMESHOW_BANKS.price_is_wrong[vIdx] || GAMESHOW_BANKS.price_is_wrong[0];
    const picked = item.options.find((o) => o.id === choiceId) || item.options[0];
    if (picked.outcome === "best") {
      p.bux += 45;
      const cid = randomFrom(DROP_BY_RARITY.rare);
      p.masterDeck.push(makeCard(cid, 1));
      playSfx("win");
      tone = "good";
      badge = "EXACT PRICE!!";
      resultMsg = `DING DING!! Actual price: ${item.realPrice}!! You win +45 le coin & ${CARD_LIBRARY[cid].name}!`;
      recordEventNote("nailed The Price Is Wrong");
    } else if (picked.outcome === "ok") {
      p.bux += 20;
      playSfx("cash");
      tone = "ok";
      badge = "CLOSE!";
      resultMsg = `Actual price: ${item.realPrice}. Close enough! +20 le coin.`;
    } else {
      playSfx("trombone");
      tone = "bad";
      badge = "WAY OFF!!";
      triggeredBattle = true;
      queueEventAmbush(picked.ambushEnemies || [{ typeId: "karen" }], "STUDIO BOUNCERS!!", "Your terrible price guess enraged the studio!!");
      resultMsg = `BUZZER!! Actual price was ${item.realPrice}!! THE STUDIO BOUNCERS ARE JUMPING YOU!!`;
      recordEventNote("got jumped on The Price Is Wrong");
    }
  } else if (evId === "three_doors") {
    if (choiceId === "walk") {
      healPlayer(p, 7);
      playSfx("heal");
      tone = "ok";
      badge = "SAFE";
      resultMsg = "You left all 3 suspicious doors shut and stretched (+7 hp).";
    } else {
      const idx = Number(choiceId.split("_")[1]) || 0;
      const pool = GAMESHOW_BANKS.three_doors[vIdx] || GAMESHOW_BANKS.three_doors[0];
      const doors = state.pendingEvent.doors || pool.doors;
      const behind = doors[idx] || "upgrade_room";
      if (behind === "relic_vault") {
        const r = giveRandomRelic(p, false);
        playSfx("win");
        tone = "good";
        badge = "RELIC VAULT!";
        resultMsg = r ? `DOOR #${idx + 1} OPENED TO A RELIC VAULT: ${r.name}!!` : `DOOR #${idx + 1} HAD +60 LE COIN!!`;
        if (!r) p.bux += 60;
      } else if (behind === "upgrade_room") {
        for (let i = 0; i < 2 && p.masterDeck.length > 0; i++) randomFrom(p.masterDeck).level += 1;
        playSfx("tape");
        tone = "good";
        badge = "2X UPGRADE!";
        resultMsg = `DOOR #${idx + 1} HAD A DUCT TAPE BENCH!! Upgraded 2 random cards in your deck!`;
      } else if (behind === "cash_rare") {
        p.bux += 55;
        const cid = randomFrom(DROP_BY_RARITY.rare);
        p.masterDeck.push(makeCard(cid, 1));
        playSfx("win");
        tone = "good";
        badge = "BIG LOOT!";
        resultMsg = `DOOR #${idx + 1} HAD +55 LE COIN & ${CARD_LIBRARY[cid].name}!!`;
      } else if (behind === "heal_ammo") {
        healPlayer(p, 12);
        if (p.hasGun && p.gunBullets < 6) p.gunBullets += 1;
        else p.masterDeck.push(makeCard("gun_ammo", 1));
        playSfx("reload");
        tone = "good";
        badge = "REST & AMMO!";
        resultMsg = `DOOR #${idx + 1} HAD A MEDKIT & AMMO (+12 hp & +1 bullet)!`;
      } else if (behind === "relic_cash") {
        p.bux += 25;
        const r = giveRandomRelic(p, false);
        playSfx("win");
        tone = "good";
        badge = "JACKPOT!";
        resultMsg = r ? `DOOR #${idx + 1} HAD +25 LE COIN & RELIC: ${r.name}!` : `DOOR #${idx + 1} HAD +65 LE COIN!`;
        if (!r) p.bux += 40;
      } else if (behind === "card_stash") {
        const c1 = randomFrom(DROP_BY_RARITY.uncommon);
        const c2 = randomFrom(DROP_BY_RARITY.uncommon);
        p.masterDeck.push(makeCard(c1, 1), makeCard(c2, 1));
        playSfx("card");
        tone = "good";
        badge = "CARD STASH!";
        resultMsg = `DOOR #${idx + 1} HAD A SECRET STASH: ${CARD_LIBRARY[c1].name} & ${CARD_LIBRARY[c2].name}!`;
      } else if (behind === "florida_ambush") {
        playSfx("vine_boom");
        tone = "bad";
        badge = "DOOR AMBUSH!!";
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "floridaman" }], "FLORIDA MAN!!", "Florida Man kicked Door #" + (idx + 1) + " off its hinges!!");
        resultMsg = `DOOR #${idx + 1} HID AN ANGRY FLORIDA MAN WITH A GATOR!! FIGHT!!`;
        recordEventNote("opened the Florida Man door");
      } else if (behind === "goose_squad_ambush") {
        playSfx("honk");
        tone = "bad";
        badge = "HONK SQUAD!!";
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "goose" }, { typeId: "goose" }], "DOUBLE GOOSE!!", "TWO GEESE CHARGED OUT OF DOOR #" + (idx + 1) + "!!");
        resultMsg = `DOOR #${idx + 1} WAS A GOOSE NEST!! TWO GEESE ARE ATTACKING!!`;
      } else {
        playSfx("stun");
        tone = "bad";
        badge = "STING OP!!";
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "mallcop" }, { typeId: "burglar" }], "MALL STING!!", "You walked straight into a carpark sting operation!!");
        resultMsg = `DOOR #${idx + 1} WAS A MALL COP STING!! PREPARE TO FIGHT!!`;
      }
    }
  } else if (evId === "family_brawl") {
    const qObj = GAMESHOW_BANKS.family_brawl[vIdx] || GAMESHOW_BANKS.family_brawl[0];
    const picked = qObj.options.find((o) => o.id === choiceId) || qObj.options[0];
    resultMsg = picked.note;
    if (picked.outcome === "best") {
      tone = "good";
      badge = "#1 ANSWER!!";
      playSfx("win");
      p.bux += 45;
      if (vIdx === 0) p.masterDeck.push(makeCard("shopping_cart", 1));
      else if (vIdx === 1) giveRandomRelic(p, false);
      else if (vIdx === 2) p.masterDeck.push(makeCard(randomFrom(DROP_BY_RARITY.rare), 1));
      else healPlayer(p, 10);
      recordEventNote("swept Carpark Feud");
    } else if (picked.outcome === "ok") {
      tone = "ok";
      badge = "#2 ANSWER";
      playSfx("cash");
      p.bux += 20;
      if (vIdx === 0) healPlayer(p, 6);
      if (vIdx === 2) p.masterDeck.push(makeCard("fake_bill", 1));
    } else {
      tone = "bad";
      badge = "STRIKE OUT!!";
      triggeredBattle = true;
      queueEventAmbush(picked.ambushEnemies || [{ typeId: "burglar" }], "FEUD BRAWL!!", "Carpark Feud turned into an actual brawl!!");
      playSfx("trombone");
      recordEventNote("started a brawl on Carpark Feud");
    }
  } else if (evId === "wheel_of_chaos") {
    if (choiceId === "leave") {
      healPlayer(p, 6);
      playSfx("heal");
      tone = "ok";
      badge = "SMART";
      resultMsg = "You ignored the sketchy wheel and stretched (+6 hp).";
    } else {
      const rigged = choiceId === "spin_rigged" && p.bux >= 25;
      if (rigged) p.bux -= 25;
      const goodOutcomes = ["mega_cash", "relic", "bullet", "upgrade"];
      const allOutcomes = [...goodOutcomes, "whammy_fight", "ticket"];
      const roll = randomFrom(rigged ? goodOutcomes : allOutcomes);
      if (roll === "mega_cash") {
        p.bux += 75;
        playSfx("win");
        tone = "good";
        badge = "75 LE COIN!";
        resultMsg = "WHEEL LANDED ON GOLD!! +75 le coin!";
        recordEventNote("won 75 le coin on the Wheel");
      } else if (roll === "relic") {
        const r = giveRandomRelic(p, false);
        playSfx("win");
        tone = "good";
        badge = "RELIC!";
        resultMsg = r ? `WHEEL LANDED ON RELIC: ${r.name}!` : "Already own every relic (+50 le coin)!";
        if (!r) p.bux += 50;
      } else if (roll === "bullet") {
        if (p.hasGun && p.gunBullets < 6) {
          p.gunBullets = Math.min(6, p.gunBullets + 2);
          playSfx("reload");
          resultMsg = "WHEEL LANDED ON AMMO!! Loaded +2 bullets straight into your gun!";
        } else {
          p.masterDeck.push(makeCard("gun_ammo", 1));
          playSfx("card");
          resultMsg = "WHEEL LANDED ON AMMO!! Added 1 single bullet to your deck!";
        }
        tone = "good";
        badge = "AMMO!";
      } else if (roll === "upgrade") {
        for (let i = 0; i < 2 && p.masterDeck.length > 0; i++) randomFrom(p.masterDeck).level += 1;
        playSfx("tape");
        tone = "good";
        badge = "UPGRADE x2!";
        resultMsg = "WHEEL LANDED ON DUCT TAPE!! Upgraded 2 random cards in your deck!";
      } else if (roll === "whammy_fight") {
        playSfx("vine_boom");
        tone = "bad";
        badge = "WHAMMY BATTLE!!";
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "drunkguy" }, { typeId: "burglar" }], "WHEEL WHAMMY!!", "The Carnie unleashed his carpark goons on you!!");
        resultMsg = "WHEEL LANDED ON 'JUMPED BY CARNIES'!! PREPARE TO FIGHT!!";
        recordEventNote("spun a Whammy Fight on the Wheel");
      } else {
        p.bux += 35;
        p.masterDeck.push(makeCard("parking_ticket", 1));
        playSfx("cash");
        tone = "bad";
        badge = "AUDIT!";
        resultMsg = "WHEEL LANDED ON 'TAX REFUND + PARKING TICKET' (+35 le coin & Parking Ticket curse)!";
      }
    }
  } else if (evId === "coles_checkout") {
    if (choiceId === "honest" && p.bux >= 15) {
      p.bux -= 15;
      healPlayer(p, 14);
      const cIdx = p.masterDeck.findIndex((c) => CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].curse);
      const cured = cIdx !== -1 ? p.masterDeck.splice(cIdx, 1)[0] : null;
      playSfx("heal");
      tone = "good";
      badge = "RECEIPT OK";
      resultMsg = `Paid honestly (+14 hp${cured ? ` & trashed ${CARD_LIBRARY[cured.id].name}` : ""})!`;
    } else if (choiceId === "onions") {
      if (Math.random() < 0.6) {
        const cardId = randomFrom(DROP_BY_RARITY.rare);
        p.masterDeck.push(makeCard(cardId, 1));
        playSfx("snatch");
        tone = "good";
        badge = "STOLEN!";
        resultMsg = `Scanned a ${CARD_LIBRARY[cardId].name} as Brown Onions ($0.40) and walked right out!`;
        recordEventNote("scanned a rare card as brown onions at Coles");
      } else {
        p.masterDeck.push(makeCard("parking_ticket", 1));
        playSfx("stun");
        tone = "bad";
        badge = "ALARM AMBUSH!!";
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "mallcop" }], "SHOPLIFTING ALARM!!", "Red light flashing! Mall Cop blocked the Coles exit!!");
        resultMsg = "RED LIGHT FLASHING!! MALL COP BLOCKED THE EXIT!! (+Parking Ticket & FIGHT!)";
        recordEventNote("got busted at Coles self-checkout");
      }
    } else if (choiceId === "snag") {
      p.bux += 15;
      p.masterDeck.push(makeCard("bunnings_snag", 1));
      playSfx("cash");
      tone = "good";
      badge = "SNAG!";
      resultMsg = "Grabbed +15 le coin and a hot Bunnings Snag card!";
    }
  } else if (evId === "fight_club") {
    if (choiceId === "bet_goose" && p.bux >= 20) {
      p.bux -= 20;
      if (Math.random() < 0.55) {
        p.bux += 55;
        playSfx("honk");
        tone = "good";
        badge = "GOOSE WINS!";
        resultMsg = "THE GOOSE SUPLEXED FLORIDA MAN!! You won 55 le coin!";
        recordEventNote("bet on a goose in fight club");
      } else {
        playSfx("trombone");
        tone = "bad";
        badge = "LOST BET";
        resultMsg = "Florida Man pulled out an alligator... you lost 20 le coin.";
      }
    } else if (choiceId === "jump_in") {
      playSfx("vine_boom");
      tone = "bad";
      badge = "RING FIGHT!!";
      triggeredBattle = true;
      queueEventAmbush([{ typeId: "goose", rank: "elite" }, { typeId: "floridaman" }], "FIGHT CLUB!!", "You hopped into the chalk circle! Win for an Elite Relic!", "elite");
      resultMsg = "YOU STEPPED INTO THE CHALK CIRCLE!! Beat the Goose & Florida Man for an ELITE RELIC!!";
      recordEventNote("jumped into carpark fight club");
    } else {
      healPlayer(p, 7);
      playSfx("heal");
      tone = "ok";
      badge = "CHILL";
      resultMsg = "Watched from the sidelines and stretched (+7 hp).";
    }
  } else if (evId === "arms_dealer") {
    if (choiceId === "buy_bullet" && p.bux >= 40) {
      p.bux -= 40;
      if (p.hasGun && p.gunBullets < 6) {
        p.gunBullets += 1;
        playSfx("reload");
        resultMsg = "loaded +1 bullet straight into your gun!";
      } else {
        p.masterDeck.push(makeCard("gun_ammo", 1));
        playSfx("card");
        resultMsg = "added 1 single bullet to your deck!";
      }
      tone = "good";
      badge = "LOADED";
    } else if (choiceId === "gamble_blue") {
      if (Math.random() < 0.30) {
        if (p.hasGun && p.gunBluePos === 0 && p.gunBullets < 6) {
          p.gunBullets += 1;
          p.gunBluePos = p.gunBullets;
          playSfx("reload");
          resultMsg = "loaded a BLUE BULLET into your gun!!";
        } else {
          p.masterDeck.push(makeCard("gun_ammo_blue", 1));
          playSfx("win");
          resultMsg = "got a blue bullet card in your deck!";
        }
        tone = "good";
        badge = "BLUE SHELL!";
        recordEventNote("scored a blue bullet in an alley");
      } else {
        p.hp = Math.max(1, p.hp - 9);
        playSfx("playerHurt");
        triggerScreenFx("fx-hurt", "screen-shake");
        tone = "bad";
        badge = "MISFIRE!";
        resultMsg = "it misfired in your hand! took 9 dmg.";
      }
    } else if (choiceId === "leave") {
      healPlayer(p, 5);
      playSfx("heal");
      tone = "ok";
      badge = "PEACE";
      resultMsg = "walked away (+5 hp).";
    }
  } else if (evId === "shady_doctor") {
    if (choiceId === "full_heal" && p.bux >= 30) {
      p.bux -= 30;
      healPlayer(p, p.maxHp);
      playSfx("heal");
      tone = "good";
      badge = "FULL HP!";
      resultMsg = "cracked your spine! healed to FULL HP!";
    } else if (choiceId === "relic_trade") {
      p.maxHp = Math.max(10, p.maxHp - 6);
      p.hp = Math.min(p.hp, p.maxHp);
      const r = giveRandomRelic(p, false);
      playSfx("win");
      tone = "good";
      badge = "SURGERY";
      resultMsg = r ? `lost 6 max HP, got relic: ${r.name}!` : "already own every relic (+30 le coin)!";
      if (!r) p.bux += 30;
    } else if (choiceId === "leave") {
      healPlayer(p, 4);
      playSfx("heal");
      tone = "ok";
      badge = "ESCAPED";
      resultMsg = "sprinted away (+4 hp).";
    }
  } else if (evId === "gun_range") {
    if (choiceId === "visit_smith" && p.bux >= 40) {
      if (getActInfo(state.wave).act <= 10) {
        p.masterDeck.push(makeCard("gun_ammo", 1));
        tone = "info";
        badge = "CLOSED TILL S11";
        resultMsg = "The Gunsmith won't open until after Stage 10! Kept your 40$ & grabbed 1 bullet.";
        playSfx("click");
      } else {
        p.bux -= 40;
        state.pendingEvent.openGunsmithAfter = true;
        tone = "good";
        badge = "SHED UNLOCKED";
        resultMsg = "Guard pocketed your 40 le coin and unlocked the Gunsmith's shed!";
        playSfx("reload");
      }
    } else if (choiceId === "scavenge") {
      p.masterDeck.push(makeCard("gun_ammo", 1));
      playSfx("card");
      tone = "good";
      badge = "AMMO!";
      resultMsg = "Scooped up a live bullet - +1 Single Bullet card!";
    } else {
      healPlayer(p, 6);
      playSfx("heal");
      tone = "ok";
      badge = "SAFE";
      resultMsg = "Stepped away from the firing line (+6 hp).";
    }
  } else if (evId === "scratch_off") {
    if (choiceId === "big_ticket" && p.bux >= 25) {
      p.bux -= 25;
      const roll = Math.random();
      if (roll < 0.25) {
        p.bux += 120;
        playSfx("win");
        tone = "good";
        badge = "JACKPOT!";
        resultMsg = "TRIPLE GOOSE!! Won +120 le coin!!";
      } else if (roll < 0.55) {
        const r = giveRandomRelic(p, false);
        playSfx("win");
        tone = "good";
        badge = "WINNER!";
        resultMsg = r ? `Won a relic: ${r.name}!` : "Won +60 le coin!";
        if (!r) p.bux += 60;
      } else {
        playSfx("trombone");
        tone = "bad";
        badge = "DUD";
        resultMsg = "All losing symbols. Better luck next servo.";
      }
    } else if (choiceId === "cheap_ticket" && p.bux >= 10) {
      p.bux -= 10;
      if (Math.random() < 0.55) {
        p.bux += 30;
        playSfx("coin");
        tone = "good";
        badge = "WIN!";
        resultMsg = "Matched 3 coins! +30 le coin!";
      } else {
        playSfx("click");
        tone = "bad";
        badge = "LOSE";
        resultMsg = "Blank scratchie. Out 10 le coin.";
      }
    } else if (choiceId === "slurpee" && p.bux >= 4) {
      p.bux -= 4;
      healPlayer(p, 10);
      playSfx("gulp");
      tone = "ok";
      badge = "REFRESHING";
      resultMsg = "Brain freeze worth it (+10 hp).";
    }
  } else if (evId === "dumpster_dive") {
    if (choiceId === "dive") {
      const cid = randomFrom(Math.random() < 0.45 ? DROP_BY_RARITY.rare : DROP_BY_RARITY.uncommon);
      p.masterDeck.push(makeCard(cid, 1));
      if (Math.random() < 0.4) {
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "racoon" }, { typeId: "binchicken" }], "DUMPSTER AMBUSH!!", "You disturbed the dumpster landlords!!");
        tone = "bad";
        badge = "LOOT + AMBUSH!";
        resultMsg = `Found ${CARD_LIBRARY[cid].name}, but Raccoon & Bin Chicken jumped out!!`;
        playSfx("honk");
      } else {
        tone = "good";
        badge = "SCORE!";
        resultMsg = `Found a pristine ${CARD_LIBRARY[cid].name} in the dumpster!`;
        playSfx("snatch");
      }
    } else if (choiceId === "trade_snack") {
      p.bux += 30;
      playSfx("coin");
      tone = "ok";
      badge = "TRADED";
      resultMsg = "Raccoon handed you +30 le coin in shiny quarters!";
    } else {
      healPlayer(p, 5);
      playSfx("heal");
      tone = "ok";
      badge = "CLEAN";
      resultMsg = "Walked past the dumpster (+5 hp).";
    }
  } else if (evId === "crypto_pitch") {
    if (choiceId === "invest" && p.bux >= 30) {
      p.bux -= 30;
      if (Math.random() < 0.5) {
        p.bux += 90;
        playSfx("win");
        tone = "good";
        badge = "TO THE MOON!";
        resultMsg = "GooseCoin pumped before the rug! +90 le coin!";
      } else {
        playSfx("trombone");
        tone = "bad";
        badge = "RUGGED!";
        resultMsg = "Dev deleted the Discord. Lost 30 le coin.";
      }
    } else if (choiceId === "steal_laptop") {
      p.bux += 35;
      if (Math.random() < 0.4) {
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "cryptobro" }], "CRYPTO BRO MAD!", "He wants his display laptop back!!");
        tone = "bad";
        badge = "STOLEN + FIGHT!";
        resultMsg = "Grabbed +35 le coin, but Crypto Bro chased you!!";
        playSfx("hit");
      } else {
        tone = "good";
        badge = "YOINK!";
        resultMsg = "Sold his laptop on Marketplace for +35 le coin!";
        playSfx("snatch");
      }
    } else {
      healPlayer(p, 10);
      playSfx("heal");
      tone = "ok";
      badge = "CIVIC DUTY";
      resultMsg = "Mall security shut him down (+10 hp).";
    }
  } else if (evId === "bunnings_raffle") {
    if (choiceId === "ticket" && p.bux >= 15) {
      p.bux -= 15;
      if (Math.random() < 0.45) {
        const r = giveRandomRelic(p, false);
        playSfx("win");
        tone = "good";
        badge = "RAFFLE WIN!";
        resultMsg = r ? `WON THE RAFFLE: ${r.name}!` : "Won +65 le coin!";
        if (!r) p.bux += 65;
      } else {
        const cid = randomFrom(DROP_BY_RARITY.rare);
        p.masterDeck.push(makeCard(cid, 1));
        playSfx("card");
        tone = "good";
        badge = "2ND PRIZE";
        resultMsg = `Won 2nd prize: ${CARD_LIBRARY[cid].name}!`;
      }
    } else if (choiceId === "double_snag") {
      healPlayer(p, 12);
      p.masterDeck.push(makeCard("bunnings_snag", 1));
      playSfx("heal");
      tone = "ok";
      badge = "SNAGS!";
      resultMsg = "+12 hp and a hot Bunnings Snag card!";
    } else {
      healPlayer(p, 5);
      playSfx("heal");
      tone = "ok";
      badge = "CHILL";
      resultMsg = "Walked past the BBQ (+5 hp).";
    }
  } else if (evId === "black_magic") {
    if (choiceId === "revive_merchant") {
      if (!state.merchantDefeated) {
        tone = "info";
        badge = "STILL ALIVE";
        resultMsg = "The Merchant isn't even dead yet! Take +20$ for the effort.";
        p.bux += 20;
      } else if (p.maxHp - 6 < 10) {
        tone = "bad";
        badge = "TOO FRAGILE";
        resultMsg = "Not enough Max HP left for the ritual.";
      } else {
        p.maxHp -= 6;
        p.hp = Math.min(p.hp, p.maxHp);
        applyBlackMagicRevive(playerIdx, "merchant", true);
        tone = "good";
        badge = "REVIVED!";
        resultMsg = "THE COLES MERCHANT clawed his way back (+50% ADDCOUNT on all players)!";
      }
    } else if (choiceId === "revive_gunsmith") {
      if (!state.gunsmithDefeated) {
        tone = "info";
        badge = "STILL ALIVE";
        resultMsg = "The Gunsmith isn't even dead yet! Take +25$ for the effort.";
        p.bux += 25;
      } else if (p.maxHp - 8 < 10) {
        tone = "bad";
        badge = "TOO FRAGILE";
        resultMsg = "Not enough Max HP left for the forge ritual.";
      } else {
        p.maxHp -= 8;
        p.hp = Math.min(p.hp, p.maxHp);
        applyBlackMagicRevive(playerIdx, "gunsmith", true);
        tone = "good";
        badge = "REVIVED!";
        resultMsg = "THE GUNSMITH climbed out of the forge (+100% ADDCOUNT on all players)!";
      }
    } else if (choiceId === "blood_pact") {
      if (p.maxHp - 5 < 10) {
        tone = "bad";
        badge = "TOO FRAGILE";
        resultMsg = "Your body can't spare 5 Max HP right now.";
      } else {
        p.maxHp -= 5;
        p.hp = Math.min(p.hp, p.maxHp);
        p.bux += 120;
        const r = giveRandomRelic(p, false);
        playSfx("win");
        tone = "good";
        badge = "BLOOD PACT!";
        resultMsg = r ? `+120 le coin & relic: ${r.name}!` : "+170 le coin!";
        if (!r) p.bux += 50;
      }
    } else if (choiceId === "purge_curse") {
      const cIdx = p.masterDeck.findIndex((c) => CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].curse);
      const removed = cIdx !== -1 ? p.masterDeck.splice(cIdx, 1)[0] : null;
      healPlayer(p, 15);
      playSfx("heal");
      tone = "good";
      badge = "PURGED!";
      resultMsg = removed ? `Exorcised ${CARD_LIBRARY[removed.id].name} & healed +15 hp!` : "No curses found - healed +15 hp anyway!";
    } else {
      healPlayer(p, 8);
      playSfx("heal");
      tone = "ok";
      badge = "NOPE";
      resultMsg = "Stepped away from the chalk circle (+8 hp).";
    }
  } else if (evId === "bounty_board") {
    if (choiceId === "hunt_bounty") {
      triggeredBattle = true;
      queueEventAmbush([{ typeId: randomFrom(["floridaman", "emu", "taxauditor"]), rank: "elite", variants: ["armored", "angry"] }], "BOUNTY TARGET!", "Slay this armored bounty for +100$ & an Elite Relic!", "elite");
      p.bux += 100;
      playSfx("vine_boom");
      tone = "bad";
      badge = "BOUNTY!";
      resultMsg = "Accepted the bounty (+100$ advance)! Prepare to fight!";
    } else if (choiceId === "claim_rep") {
      const kills = (state.reputation && state.reputation.kills) || 0;
      if (kills >= 5) {
        p.bux += 55;
        playSfx("coin");
        tone = "good";
        badge = "PAID!";
        resultMsg = `Claimed +55 le coin for your ${kills} kills!`;
      } else {
        playSfx("click");
        tone = "ok";
        badge = "NOT FAMOUS";
        resultMsg = "Need 5+ kills to cash in notoriety.";
      }
    } else {
      healPlayer(p, 6);
      playSfx("heal");
      tone = "ok";
      badge = "CHILL";
      resultMsg = "Left the posters flapping (+6 hp).";
    }
  } else if (evId === "vending_machine") {
    if (choiceId === "buy_mystery" && p.bux >= 15) {
      p.bux -= 15;
      const cid = Math.random() < 0.25 ? "gun_ammo" : randomFrom(DROP_BY_RARITY.rare);
      p.masterDeck.push(makeCard(cid, 1));
      playSfx("coin");
      tone = "good";
      badge = "DISPENSED!";
      resultMsg = `Machine spat out ${CARD_LIBRARY[cid].name}!`;
    } else if (choiceId === "kick") {
      if (Math.random() < 0.6) {
        p.bux += 35;
        healPlayer(p, 10);
        playSfx("win");
        tone = "good";
        badge = "JACKPOT!";
        resultMsg = "Coins & drinks poured out (+35$ & +10 hp)!";
      } else {
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "mallcop", variants: ["speedy"] }], "VENDING ALARM!", "A speedy Mall Cop sprinted over!");
        playSfx("stun");
        tone = "bad";
        badge = "CAUGHT!";
        resultMsg = "Alarm went off! Speedy Mall Cop inbound!";
      }
    } else {
      healPlayer(p, 6);
      playSfx("heal");
      tone = "ok";
      badge = "LEFT";
      resultMsg = "Walked past the sparks (+6 hp).";
    }
  } else if (evId === "devil_crossroads") {
    if (choiceId === "sell_hp") {
      if (p.maxHp - 6 < 10) {
        tone = "bad";
        badge = "TOO FRAGILE";
        resultMsg = "Not enough Max HP to sign in blood.";
      } else {
        p.maxHp -= 6;
        p.hp = Math.min(p.hp, p.maxHp);
        p.bux += 90;
        const cid = randomFrom(["deal_with_devil", "brimmstone", "hellfire_pepper", "smite", "rapture"]);
        p.masterDeck.push(makeCard(cid, 1));
        playSfx("win");
        tone = "good";
        badge = "SIGNED!";
        resultMsg = `Signed in blood (-6 MaxHP) -> +90 le coin & ${CARD_LIBRARY[cid].name}!`;
        recordEventNote("signed a devil's bargain table deal");
      }
    } else if (choiceId === "gamble_relic") {
      if (Math.random() < 0.5) {
        const r = giveRandomRelic(p, true);
        playSfx("win");
        tone = "good";
        badge = "JACKPOT!";
        resultMsg = r ? `Rolled snake eyes in Hell - won relic: ${r.name}!` : "Won +120 le coin!";
        if (!r) p.bux += 120;
      } else {
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "hell_imp" }, { typeId: "hell_lawyer" }], "HELL AMBUSH!!", "You lost the infernal dice roll - Carpark Imp & Demon Lawyer want your soul!!");
        playSfx("vine_boom");
        tone = "bad";
        badge = "AMBUSH!!";
        resultMsg = "LOST THE ROLL!! A Carpark Imp & Demon Lawyer vaulted over the table!!";
      }
    } else {
      healPlayer(p, 8);
      playSfx("heal");
      tone = "ok";
      badge = "WISE";
      resultMsg = "Kept your soul intact (+8 hp).";
    }
  } else if (evId === "pearly_gates_audit") {
    if (choiceId === "check_vibe") {
      const kills = (state.reputation && state.reputation.kills) || 0;
      if (kills <= 8) {
        healPlayer(p, p.maxHp);
        const r = giveRandomRelic(p, false);
        playSfx("win");
        tone = "good";
        badge = "VIBE PASSED!";
        resultMsg = r ? `Only ${kills} kills - VIP Heaven Blessing!! Full HP & relic: ${r.name}!` : "Vibe passed! Full HP & +60 le coin!";
        if (!r) p.bux += 60;
      } else {
        triggeredBattle = true;
        queueEventAmbush([{ typeId: "angel_bouncer" }, { typeId: "biblical_wheel" }], "HEAVEN BOUNCERS!!", `St. Peter saw your ${kills} kills and called Heaven security!!`, "elite");
        playSfx("vine_boom");
        tone = "bad";
        badge = "DENIED ENTRY!!";
        resultMsg = `St. Peter saw ${kills} KILLS on your record!! Pearly Gates Bouncer & Biblically Accurate Wheel inbound!!`;
      }
    } else if (choiceId === "donate" && p.bux >= 45) {
      p.bux -= 45;
      healPlayer(p, 12);
      p.masterDeck.push(makeCard("holy_water", 1));
      playSfx("heal");
      tone = "good";
      badge = "BLESSED";
      resultMsg = "Donated 45 le coin (+12 hp & Holy Water card)!";
    } else {
      healPlayer(p, 7);
      playSfx("heal");
      tone = "ok";
      badge = "SNEAKY";
      resultMsg = "Tiptoed back down the golden stairs (+7 hp).";
    }
  } else if (evId === "cursed_altar") {
    if (choiceId === "nuke") {
      for (let i = 0; i < 2 && p.masterDeck.length > 0; i++) {
        randomFrom(p.masterDeck).level += 1;
      }
      p.hp = Math.max(1, p.hp - 6);
      p.masterDeck.push(makeCard("hot_potato", 1));
      playSfx("tape");
      tone = "ok";
      badge = "ZAPPED!";
      resultMsg = "upgraded 2 random cards! took 6 dmg & got a hot potato.";
      recordEventNote("microwaved their deck");
    } else if (choiceId === "coins") {
      p.bux += 25;
      playSfx("cash");
      tone = "ok";
      badge = "+25$";
      resultMsg = "scraped +25 le coin off the microwave!";
    } else if (choiceId === "leave") {
      healPlayer(p, 6);
      playSfx("heal");
      tone = "ok";
      badge = "UNPLUGGED";
      resultMsg = "unplugged it (+6 hp).";
    }
  }

  state.pendingEvent.results[playerIdx] = { msg: resultMsg, tone, badge, triggeredBattle };
  log(`${p.name}: ${resultMsg}`);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyEventContinue(playerIdx) {
  if (!state.pendingEvent || state.pendingEvent.donePlayers[playerIdx]) return;
  state.pendingEvent.donePlayers[playerIdx] = true;
  playSfx("card");
  checkEventComplete();
}

function checkEventComplete() {
  if (!state.pendingEvent) return;
  const connected = activeConnectedPlayers();
  const allDone = connected.every((pl) => state.pendingEvent.donePlayers[state.players.indexOf(pl)]);
  if (allDone) {
    const ambush = state.pendingEvent.pendingAmbush;
    const goSmith = Boolean(state.pendingEvent.openGunsmithAfter);
    state.pendingEvent = null;
    if (ambush && ambush.enemies && ambush.enemies.length > 0) {
      startCustomBattle(state.wave, ambush);
    } else if (goSmith) {
      openGunsmithNode();
    } else {
      openPathChoices();
    }
  } else {
    syncOnline();
    render();
    syncModalsFromState();
  }
}

function showEventModal() {
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const p = state.players[myIdx];
  const ev = MYSTERY_EVENTS.find((m) => m.id === state.pendingEvent.eventId) || MYSTERY_EVENTS[0];
  const vIdx = state.pendingEvent.variantIdx || 0;
  const res = state.pendingEvent.results[myIdx];
  const isDone = Boolean(state.pendingEvent.donePlayers[myIdx]);

  let dynamicTitle = ev.title;
  if (ev.id === "ac_gameshow") {
    const round = GAMESHOW_BANKS.ac_gameshow[vIdx] || GAMESHOW_BANKS.ac_gameshow[0];
    dynamicTitle = round.title;
  }

  els.arenaNode.innerHTML = "";

  const titleBar = document.createElement("div");
  titleBar.className = "arena-title-bar";
  titleBar.innerHTML = `<h2>${dynamicTitle}</h2><p>${
    isDone
      ? "waiting for teammates..."
      : `your le coin: ${p.bux} • your hp: ${p.hp}/${p.maxHp}`
  }</p>`;
  els.arenaNode.appendChild(titleBar);

  const npcRow = document.createElement("div");
  npcRow.className = "arena-npc-row";

  const evImg = document.createElement("img");
  evImg.className = "arena-npc-img hidden";
  evImg.alt = dynamicTitle;
  loadArt("webp/event.webp", (url) => {
    evImg.src = url;
    evImg.classList.remove("hidden");
  });
  npcRow.appendChild(evImg);

  const box = document.createElement("div");
  box.className = "event-box event-box-rich";

  const hostRow = document.createElement("div");
  hostRow.className = "event-host-row";
  hostRow.innerHTML = `<span class="event-badge">${ev.badge || "MYSTERY"}</span><span class="event-host-name">${ev.host || "❓ ENCOUNTER"}</span>`;
  box.appendChild(hostRow);

  if (res) {
    const hasAmbush = Boolean(state.pendingEvent.pendingAmbush);
    const resBanner = document.createElement("div");
    resBanner.className = `event-result-box res-${res.tone || "info"}`;
    resBanner.innerHTML = `<div class="event-res-badge">${res.badge || "RESULT"}</div>
      <div class="event-res-msg">${res.msg}</div>
      ${hasAmbush ? `<div class="event-ambush-tag">⚔️ BATTLE INCOMING!</div>` : ""}`;
    box.appendChild(resBanner);
    npcRow.appendChild(box);
    els.arenaNode.appendChild(npcRow);

    if (!isDone) {
      const actions = document.createElement("div");
      actions.className = "arena-actions";
      const contBtn = document.createElement("button");
      contBtn.className = `modal-btn ${hasAmbush ? "modal-btn-red" : "modal-btn-green"}`;
      contBtn.textContent = hasAmbush ? "⚔️ START BATTLE ->" : "continue ->";
      contBtn.onclick = () => {
        if (net.mode === "client") sendClientAction({ action: "eventContinue" });
        else applyEventContinue(myIdx);
      };
      actions.appendChild(contBtn);
      els.arenaNode.appendChild(actions);
    }
    return;
  }

  let choices = ev.choices;
  if (ev.id === "ac_gameshow") {
    const round = GAMESHOW_BANKS.ac_gameshow[vIdx] || GAMESHOW_BANKS.ac_gameshow[0];
    const prompt = document.createElement("div");
    prompt.className = "event-prompt-text";
    prompt.textContent = round.text;
    box.appendChild(prompt);
    choices = round.choices;
  } else if (ev.id === "cash_cab") {
    const qObj = GOOF_TRIVIA_BANK[state.pendingEvent.triviaIdx || vIdx || 0] || GOOF_TRIVIA_BANK[0];
    const prompt = document.createElement("div");
    prompt.className = "event-prompt-text";
    prompt.innerHTML = `${ev.text}<div class="event-quiz-q">${qObj.q}</div>`;
    box.appendChild(prompt);
    choices = qObj.options.map((o) => ({ id: o.id, label: o.label, cost: 0 }));
  } else if (ev.id === "briefcase_deal") {
    const pool = GAMESHOW_BANKS.briefcase_pools[vIdx] || GAMESHOW_BANKS.briefcase_pools[0];
    const prompt = document.createElement("div");
    prompt.className = "event-prompt-text";
    prompt.textContent = `"Three briefcases on a milk crate. ${pool.subtitle}"`;
    box.appendChild(prompt);
  } else if (ev.id === "price_is_wrong") {
    const item = GAMESHOW_BANKS.price_is_wrong[vIdx] || GAMESHOW_BANKS.price_is_wrong[0];
    const prompt = document.createElement("div");
    prompt.className = "event-prompt-text";
    prompt.innerHTML = `${ev.text}<div class="event-quiz-q">ITEM: ${item.item}</div>`;
    box.appendChild(prompt);
    choices = item.options.map((o) => ({ id: o.id, label: o.label, cost: 0 }));
  } else if (ev.id === "three_doors") {
    const pool = GAMESHOW_BANKS.three_doors[vIdx] || GAMESHOW_BANKS.three_doors[0];
    const prompt = document.createElement("div");
    prompt.className = "event-prompt-text";
    prompt.textContent = pool.intro;
    box.appendChild(prompt);
  } else if (ev.id === "family_brawl") {
    const qObj = GAMESHOW_BANKS.family_brawl[vIdx] || GAMESHOW_BANKS.family_brawl[0];
    const prompt = document.createElement("div");
    prompt.className = "event-prompt-text";
    prompt.innerHTML = `${ev.text}<div class="event-quiz-q">${qObj.q}</div>`;
    box.appendChild(prompt);
    choices = qObj.options.map((o) => ({ id: o.id, label: o.label, cost: 0 }));
  } else {
    const prompt = document.createElement("div");
    prompt.className = "event-prompt-text";
    prompt.textContent = ev.text;
    box.appendChild(prompt);
  }

  npcRow.appendChild(box);
  els.arenaNode.appendChild(npcRow);

  const actions = document.createElement("div");
  actions.className = "arena-actions";
  choices.forEach((ch) => {
    const btn = document.createElement("button");
    btn.className = "modal-btn";
    btn.textContent = ch.label;
    btn.disabled = ch.cost > 0 && p.bux < ch.cost;
    btn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "eventChoice", choiceId: ch.id });
      else applyEventChoice(myIdx, ch.id);
    };
    actions.appendChild(btn);
  });
  els.arenaNode.appendChild(actions);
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
  p.drawPile.push(makeCard(cardId, newLevel));
  p.drawPile = shuffle(p.drawPile);
  removeFromMasterDeck(p, cardId, 2, true);
  p.masterDeck.push(makeCard(cardId, newLevel));

  playSfx("tape");
  spawnFloatText(`TAPED +${newLevel - 1}!`, "fp-warn", true, { kind: "player" });
  state.pendingTape = null;
  emitHover(null);
  log(`${p.name} duct taped 2x ${def.name} -> ${def.name} +${newLevel - 1} in draw deck`);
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
        if (net.mode === "client") sendClientAction({ action: "pickTape", cardId });
        else applyDuctTapeChoice(state.pendingTape.playerIdx, cardId);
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

function applyAllyPick(playerIdx, targetPlayerIdx) {
  if (!state.pendingAllyPick || state.pendingAllyPick.playerIdx !== playerIdx) return;
  const p = state.players[playerIdx];
  const ally = state.players[targetPlayerIdx];
  const { cardId, level } = state.pendingAllyPick;
  state.pendingAllyPick = null;

  if (ally && ally.hp > 0 && !ally.disconnected) {
    if (cardId === "giveteammate_energy_drink") {
      const gainE = 1 + level;
      ally.nextTurnEnergyBonus += gainE;
      drawCards(ally, 1);
      playSfx("gulp");
      spawnFloatText(`${ally.name} +${gainE} NRG!`, "fp-warn", true, { kind: "player" });
      log(`${p.name} tossed energy drink to ${ally.name} (+${gainE} nrg next turn & +1 card)`);
    } else if (cardId === "giveteammate_heal_potion") {
      const amt = 9 * level;
      healPlayer(ally, amt);
      playSfx("gulp");
      triggerScreenFx("fx-heal");
      spawnFloatText(`${ally.name} +${amt} HP!`, "fp-heal", true, { kind: "player" });
      log(`${p.name} healed ${ally.name} for +${amt} hp!`);
    }
  }

  closeModal();
  syncOnline();
  render();
}

function openAllyPickModal(p, cardId, level, canPick) {
  state.modalMode = "ally";
  const def = CARD_LIBRARY[cardId];
  els.modalTitle.textContent = canPick ? def.name : `${p.name} is picking a teammate...`;
  els.modalSubtitle.textContent = canPick ? "pick which teammate gets this boost" : `watching ${p.name} pick a teammate`;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const list = document.createElement("div");
  list.className = "lobby-list";

  state.players.forEach((pl, idx) => {
    if (pl.hp <= 0 || pl.disconnected) return;
    const btn = document.createElement("button");
    btn.className = "modal-btn modal-btn-green";
    btn.textContent = `${pl.name} (${pl.hp}/${pl.maxHp} HP)`;
    if (!canPick) {
      btn.disabled = true;
    } else {
      btn.onclick = () => {
        if (net.mode === "client") sendClientAction({ action: "pickAlly", targetPlayerIdx: idx });
        else applyAllyPick(state.pendingAllyPick.playerIdx, idx);
      };
    }
    list.appendChild(btn);
  });

  els.modalCustom.appendChild(list);
  els.modalOverlay.classList.remove("hidden");
}

function buildRunSummaryElement() {
  const rep = state.reputation || {};
  const rmem = state.runMemory || {};
  const p = viewedPlayer() || state.players[0];
  const repTitle = typeof getPlayerRepTitle === "function" ? getPlayerRepTitle(p) : "NOBODY";
  const playedEntries = Object.entries(rmem.cardsPlayedCounts || {}).sort((a, b) => b[1] - a[1]);
  const favCard = playedEntries.length > 0 ? `${playedEntries[0][0]} x${fmtBigNum(playedEntries[0][1])}` : "none";
  const rawDmg = rep.totalDmgDealt || 0;
  const wrap = document.createElement("div");
  wrap.className = "run-summary-grid";
  const stats = [
    ["Reputation", repTitle, "", repTitle],
    ["Wave", `${state.wave || 1}`, `${state.fightsWon || 0} wins`, `Wave ${state.wave || 1} • ${state.fightsWon || 0} fights won`],
    [
      "Kills",
      fmtBigNum(rep.kills || 0),
      `🔫${rep.gunKills || 0} 💥${rep.nukeKills || 0} 👋${rep.slapKills || 0}`,
      `Gun: ${rep.gunKills || 0} • Nuke: ${rep.nukeKills || 0} • Slap: ${rep.slapKills || 0}`
    ],
    ["Boss / Elite", `${rep.bossesKilled || 0} / ${rep.elitesKilled || 0}`, "", ""],
    ["Spared / Fled", `${rep.spared || 0} / ${rep.fled || 0}`, "", ""],
    ["Dmg Dealt", fmtBigNum(rawDmg), "", rawDmg.toLocaleString()],
    [
      "Heal / Blk",
      `+${fmtBigNum(rep.totalHpHealed || 0)} / +${fmtBigNum(rep.totalBlkGiven || 0)}`,
      "",
      `Healed: +${(rep.totalHpHealed || 0).toLocaleString()} • Block: +${(rep.totalBlkGiven || 0).toLocaleString()}`
    ],
    ["Fav Card", favCard, `${p && p.relics ? p.relics.length : 0} relics`, favCard]
  ];
  stats.forEach(([k, v, sub, tip]) => {
    const cell = document.createElement("div");
    cell.className = "rs-stat";
    if (tip) cell.title = tip;
    cell.innerHTML =
      `<span class="rs-k">${escapeHtml(k)}</span>` +
      `<strong class="rs-v">${escapeHtml(v)}</strong>` +
      (sub ? `<span class="rs-sub">${escapeHtml(sub)}</span>` : "");
    wrap.appendChild(cell);
  });
  return wrap;
}

function showEndModal(title, subtitle) {
  state.modalMode = "gameover";
  els.modalTitle.textContent = title;
  els.modalSubtitle.textContent = subtitle;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";
  els.modalCustom.appendChild(buildRunSummaryElement());

  if (net.mode === "client") {
    const waitMsg = document.createElement("div");
    waitMsg.className = "empty-pile-msg";
    waitMsg.textContent = "waiting for host to restart...";
    els.modalCustom.appendChild(waitMsg);
  } else {
    const restartBtn = document.createElement("button");
    restartBtn.className = "modal-btn modal-btn-green";
    restartBtn.textContent = "go again";
    restartBtn.onclick = startNewRun;
    els.modalActions.appendChild(restartBtn);

    if (net.mode === "solo") {
      const menuBtn = document.createElement("button");
      menuBtn.className = "modal-btn";
      menuBtn.textContent = "title menu";
      menuBtn.onclick = () => {
        closeModal();
        showTitleScreen();
      };
      els.modalActions.appendChild(menuBtn);
    }
  }

  els.modalOverlay.classList.remove("hidden");
}

function showSupportPickModal() {
  const sp = state.pendingSupportPick;
  if (!sp) return;
  const p = state.players[sp.playerIdx];
  const cardObj = p && p.hand ? p.hand[sp.handIndex] : null;
  if (!p || !cardObj) {
    state.pendingSupportPick = null;
    closeModal();
    return;
  }
  const canPick = net.mode === "solo" || sp.playerIdx === net.myPlayerIdx;
  const def = CARD_LIBRARY[cardObj.id];
  const lvl = cardObj.level || 1;
  const plus = lvl > 1 ? ` +${lvl - 1}` : "";

  state.modalMode = "support";
  const box = els.modalOverlay.querySelector(".modal-box");
  if (box) box.classList.add("dual-split");

  els.modalTitle.textContent = "";
  els.modalSubtitle.textContent = "";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const wrap = document.createElement("div");
  wrap.className = "dual-modal-stack";

  const allyBox = document.createElement("div");
  allyBox.className = "support-ally-modal";
  allyBox.innerHTML = `<h2>${def.name}${plus}</h2>
    <p>${canPick ? "pick who receives this effect:" : `watching ${p.name} choose a target...`}</p>`;

  const allyRow = document.createElement("div");
  allyRow.className = "lobby-list";
  state.players.forEach((pl, idx) => {
    if (pl.hp <= 0 || pl.disconnected) return;
    const isSelf = idx === sp.playerIdx;
    const btn = document.createElement("button");
    btn.className = `modal-btn ${isSelf ? "modal-btn-green" : "modal-btn-blue"}`;
    btn.textContent = `${pl.name}${isSelf ? " (you)" : ""} • ${pl.hp}/${pl.maxHp} HP`;
    if (!canPick) btn.disabled = true;
    else {
      btn.onclick = () => {
        if (net.mode === "client") sendClientAction({ action: "pickSupportTarget", side: "player", targetIdx: idx });
        else applySupportTarget(sp.playerIdx, "player", idx);
      };
    }
    allyRow.appendChild(btn);
  });
  allyBox.appendChild(allyRow);

  if (canPick) {
    const cancelWrap = document.createElement("div");
    cancelWrap.className = "support-cancel-row";
    const cancelBtn = document.createElement("button");
    cancelBtn.className = "modal-btn";
    cancelBtn.textContent = "cancel";
    cancelBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "cancelSupportPick" });
      else cancelSupportPick(sp.playerIdx);
    };
    cancelWrap.appendChild(cancelBtn);
    allyBox.appendChild(cancelWrap);
  }
  wrap.appendChild(allyBox);

  const aliveE = state.enemies.map((e, i) => ({ e, i })).filter((x) => x.e.hp > 0);
  if (aliveE.length > 0) {
    const enBox = document.createElement("div");
    enBox.className = "support-enemy-modal";
    enBox.innerHTML = `<h3>...or use it on an enemy?</h3>`;
    const enRow = document.createElement("div");
    enRow.className = "lobby-list";
    aliveE.forEach(({ e, i }) => {
      const tmpl = ENEMY_TYPES[e.typeId] || {};
      const btn = document.createElement("button");
      btn.className = "modal-btn modal-btn-red support-en-btn";
      btn.textContent = `${tmpl.name || e.typeId} (${fmtBigNum(e.hp)}/${fmtBigNum(e.maxHp)} HP)`;
      if (!canPick) btn.disabled = true;
      else {
        btn.onclick = () => {
          if (net.mode === "client") sendClientAction({ action: "pickSupportTarget", side: "enemy", targetIdx: i });
          else applySupportTarget(sp.playerIdx, "enemy", i);
        };
      }
      enRow.appendChild(btn);
    });
    enBox.appendChild(enRow);
    wrap.appendChild(enBox);
  }

  els.modalCustom.appendChild(wrap);
  els.modalOverlay.classList.remove("hidden");
}

function showSurrenderModal() {
  const sr = state.pendingSurrender;
  if (!sr) return;
  if (!sr.confirmed) sr.confirmed = {};
  const enemy = state.enemies[sr.enemyIdx];
  const tmpl = enemy ? ENEMY_TYPES[enemy.typeId] || {} : {};
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const myVote = sr.votes[myIdx];
  const myConfirmed = Boolean(sr.confirmed[myIdx]);

  state.modalMode = "surrender";
  const box = els.modalOverlay.querySelector(".modal-box");
  if (box) box.classList.remove("dual-split");

  els.modalTitle.textContent = `${(tmpl.name || "ENEMY").toUpperCase()} SURRENDERS!`;
  els.modalSubtitle.textContent =
    state.players.length > 1
      ? "majority vote decides (host = 2 votes)"
      : "let them run away (+12 le coin) or show no mercy?";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const card = document.createElement("div");
  card.className = "surrender-box";
  card.innerHTML = `<div class="surrender-plea">"${sr.plea}"</div>
    <div class="surrender-meta">${tmpl.name || "Enemy"} • ${enemy ? `${fmtBigNum(enemy.hp)}/${fmtBigNum(enemy.maxHp)} HP` : ""}</div>`;

  const voteRow = document.createElement("div");
  voteRow.className = "lobby-list";
  Object.keys(sr.votes).forEach((k) => {
    const idx = Number(k);
    const pl = state.players[idx];
    if (!pl || pl.disconnected) return;
    const tag = document.createElement("span");
    tag.className = "vote-tag";
    const w = idx === 0 && state.players.length > 1 ? " (2x)" : "";
    tag.textContent = `${pl.name}${w}: ${sr.votes[k] === "spare" ? "SPARE" : "NO MERCY"}`;
    voteRow.appendChild(tag);
  });
  if (voteRow.children.length > 0) card.appendChild(voteRow);
  els.modalCustom.appendChild(card);

  const spareBtn = document.createElement("button");
  spareBtn.className = `modal-btn modal-btn-green${myVote === "spare" ? " vote-picked" : ""}`;
  spareBtn.textContent = "SPARE THEM (+12 le coin)";
  spareBtn.onclick = () => {
    if (net.mode === "client") sendClientAction({ action: "voteSurrender", vote: "spare" });
    else applySurrenderVote(myIdx, "spare");
  };

  const fightBtn = document.createElement("button");
  fightBtn.className = `modal-btn modal-btn-red${myVote === "fight" ? " vote-picked" : ""}`;
  fightBtn.textContent = "NO MERCY";
  fightBtn.onclick = () => {
    if (net.mode === "client") sendClientAction({ action: "voteSurrender", vote: "fight" });
    else applySurrenderVote(myIdx, "fight");
  };

  els.modalActions.appendChild(spareBtn);
  els.modalActions.appendChild(fightBtn);
  if (activeConnectedPlayers().length > 1) {
    const srConfBtn = document.createElement("button");
    srConfBtn.className = `modal-btn modal-btn-green${myConfirmed ? " vote-picked" : ""}`;
    srConfBtn.disabled = !myVote;
    srConfBtn.textContent = myConfirmed ? "UNCONFIRM ✓" : "CONFIRM VOTE";
    srConfBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "confirmSurrender" });
      else applySurrenderConfirm(myIdx);
    };
    els.modalActions.appendChild(srConfBtn);
  }
  els.modalOverlay.classList.remove("hidden");
}

function showStatsModal() {
  const p = viewedPlayer() || state.players[0];
  if (!p) return;
  state.modalMode = "viewer";
  els.modalTitle.textContent = (typeof getPlayerRepTitle === "function" && getPlayerRepTitle(p) === "god.") ? "god." : `${p.name} - STATS`;
  const cls = CLASS_LIBRARY[p.classId || "goofball"] || CLASS_LIBRARY.goofball;
  const grudge = typeof getPlayerMerchantGrudge === "function" ? getPlayerMerchantGrudge(p) : 0;
  els.modalSubtitle.textContent = `${cls.name} • ${cls.passiveName}: ${cls.passiveDesc}`;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const liveGrid = document.createElement("div");
  liveGrid.className = "run-summary-grid";
  const liveStats = [
    ["HP", `${fmtBigNum(p.hp)} / ${fmtBigNum(p.maxHp)}`],
    ["Block", fmtBigNum(p.block)],
    ["Energy", `${fmtBigNum(p.energy)} / ${fmtBigNum(getEffectiveMaxEnergy(p))}`],
    ["Le Coin", fmtBigNum(p.bux)],
    ["Hand / Max", `${p.hand.length} / ${getMaxHandSize(p)}`],
    ["Deck Size", String(p.masterDeck.length + (p.hasGun ? 1 : 0))],
    ["Threat Bonus", `+${typeof getPartyThreatBonus === "function" ? getPartyThreatBonus() : 0}`],
    ["Shop Status", state.merchantDefeated ? "LOOTED (FREE)" : grudge > 0 ? `ADDCOUNT +${Math.min(150, grudge * 25)}%` : "Normal"]
  ];
  liveStats.forEach(([k, v]) => {
    const cell = document.createElement("div");
    cell.className = "rs-stat";
    cell.innerHTML = `<span class="rs-k">${escapeHtml(k)}</span><strong class="rs-v">${escapeHtml(v)}</strong>`;
    liveGrid.appendChild(cell);
  });
  els.modalCustom.appendChild(liveGrid);

  const rsHead = document.createElement("div");
  rsHead.className = "shop-section-title";
  rsHead.textContent = "run stats";
  els.modalCustom.appendChild(rsHead);
  els.modalCustom.appendChild(buildRunSummaryElement());

  const relHead = document.createElement("div");
  relHead.className = "shop-section-title";
  relHead.textContent = `relics (${(p.relics || []).length})`;
  els.modalCustom.appendChild(relHead);
  const relWrap = document.createElement("div");
  relWrap.className = "lobby-list";
  if (!p.relics || p.relics.length === 0) {
    relWrap.textContent = "none yet";
  } else {
    const seenRel = new Set();
    p.relics.forEach((rid) => {
      if (seenRel.has(rid)) return;
      seenRel.add(rid);
      const r = RELIC_LIBRARY[rid];
      if (!r) return;
      const cnt = countRelic(p, rid);
      const chip = document.createElement("span");
      chip.className = `relic-pill${r.devOnly ? " dev-relic" : r.gunsmith ? " gunsmith-relic" : r.merchant ? " merchant-relic" : r.boss ? " boss-relic" : ""}`;
      chip.textContent = cnt > 1 ? `${r.name} x${cnt}` : r.name;
      chip.title = r.desc;
      relWrap.appendChild(chip);
    });
  }
  els.modalCustom.appendChild(relWrap);

  const closeBtn = document.createElement("button");
  closeBtn.className = "modal-btn";
  closeBtn.textContent = "close";
  closeBtn.onclick = closeModal;
  els.modalActions.appendChild(closeBtn);
  els.modalOverlay.classList.remove("hidden");
}

let tauntActiveTab = "roast";

function showTauntModal(tabOverride = null) {
  if (state.onTitleScreen || state.pendingClassPick) return;
  const p = viewedPlayer() || state.players[0];
  const aliveE = livingEnemies();
  if (!p || aliveE.length === 0) {
    log("no enemies around to taunt!");
    return;
  }
  const target = getTargetEnemy() || aliveE[0];
  const others = aliveE.filter((e) => e !== target);
  const other = others.length > 0 ? others[0] : null;
  const tName = (ENEMY_TYPES[target.typeId] && ENEMY_TYPES[target.typeId].name) || target.typeId;
  const oName = other ? ((ENEMY_TYPES[other.typeId] && ENEMY_TYPES[other.typeId].name) || other.typeId) : "that guy";
  const presets = window.PLAYER_TAUNT_PRESETS || {};
  const vsPool = (presets.vsEnemy && presets.vsEnemy[target.typeId]) || [];

  if (tabOverride) tauntActiveTab = tabOverride;
  if (tauntActiveTab === "beef" && aliveE.length < 2) tauntActiveTab = "roast";
  if (tauntActiveTab === "vsEnemy" && vsPool.length === 0) tauntActiveTab = "roast";

  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const sendSay = (mode, presetIdx = -1) => {
    closeModal();
    if (net.mode === "client") sendClientAction({ action: "playerSay", mode, presetIdx });
    else if (typeof applyPlayerSay === "function") applyPlayerSay(myIdx, mode, presetIdx);
  };

  state.modalMode = "viewer";
  els.modalTitle.textContent = "TALK SMACK / STIR BEEF";
  els.modalSubtitle.textContent = `target: ${tName}${other ? ` • rival: ${oName}` : ""} • pick a line!`;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const tabDefs = [
    { id: "roast", label: "Roasts" },
    { id: "beef", label: "Stir Beef", disabled: aliveE.length < 2 },
    { id: "hype", label: "Flex / Hype" },
    { id: "mindgames", label: "Mindgames" },
    { id: "weapon", label: "Weapon" },
    { id: "absurd", label: "Absurd" },
    { id: "squad", label: "Squad" },
    { id: "godFlex", label: "God Flex" },
    { id: "desperate", label: "Desperate" },
    { id: "vsEnemy", label: `vs ${tName}`, disabled: vsPool.length === 0 }
  ];

  const tabs = document.createElement("div");
  tabs.className = "tab-bar";
  tabDefs.forEach((td) => {
    const b = document.createElement("button");
    b.className = `tab-btn${tauntActiveTab === td.id ? " active" : ""}`;
    b.textContent = td.label;
    b.disabled = Boolean(td.disabled);
    b.onclick = () => showTauntModal(td.id);
    tabs.appendChild(b);
  });
  els.modalCustom.appendChild(tabs);

  const pool = tauntActiveTab === "vsEnemy" ? vsPool : (presets[tauntActiveTab] || []);
  const previewCtx = getDialogueCtx(p, target, { target: tName, other: oName });

  const randBtn = document.createElement("button");
  randBtn.className = `modal-btn ${tauntActiveTab === "beef" ? "modal-btn-blue" : tauntActiveTab === "hype" || tauntActiveTab === "squad" ? "modal-btn-green" : "modal-btn-red"}`;
  randBtn.textContent = `🎲 RANDOM ${tauntActiveTab.toUpperCase()} (${pool.length} lines)`;
  randBtn.onclick = () => sendSay(tauntActiveTab, -1);
  els.modalCustom.appendChild(randBtn);

  const list = document.createElement("div");
  list.className = "taunt-preset-list";
  pool.forEach((rawLine, idx) => {
    const btn = document.createElement("button");
    btn.className = "taunt-preset-btn";
    btn.textContent = `"${formatDialogueLine(rawLine, previewCtx)}"`;
    btn.onclick = () => sendSay(tauntActiveTab, idx);
    list.appendChild(btn);
  });
  els.modalCustom.appendChild(list);

  const closeBtn = document.createElement("button");
  closeBtn.className = "modal-btn";
  closeBtn.textContent = "close";
  closeBtn.onclick = closeModal;
  els.modalActions.appendChild(closeBtn);
  els.modalOverlay.classList.remove("hidden");
}

function showGunPickModal() {
  const pg = state.pendingGunPick;
  if (!pg) return;
  const p = state.players[pg.playerIdx];
  if (!p) {
    state.pendingGunPick = null;
    closeModal();
    return;
  }
  const canPick = net.mode === "solo" || pg.playerIdx === net.myPlayerIdx;
  const isBlue = pg.cardId === "gun_ammo_blue";
  const guns = ensurePlayerGuns(p);

  state.modalMode = "gunpick";
  els.modalTitle.textContent = isBlue ? "LOAD BLUE BULLET" : "LOAD BULLET";
  els.modalSubtitle.textContent = canPick
    ? "pick which gun to load:"
    : `watching ${p.name} pick a gun to load...`;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const grid = document.createElement("div");
  grid.className = "relic-pick-grid";

  pg.eligibleIdxs.forEach((gIdx) => {
    const g = guns[gIdx];
    if (!g) return;
    const card = document.createElement("div");
    card.className = `relic-pick-card${!canPick ? " view-only" : ""}`;
    const thumb = document.createElement("img");
    thumb.className = "dev-gun-img";
    thumb.alt = `gun ${gIdx + 1}`;
    loadArt(getGunImagePath(p, g), (url) => { thumb.src = url; });
    card.appendChild(thumb);
    const label = g.hasMag
      ? `MAG: ${g.magNormal}N / ${g.magBlue}B (cap ${g.maxBullets}N/${g.maxBlue}B)`
      : `CHAMBER: ${g.bullets}/6 (${g.bluePositions.length}/${g.maxBlue}B)`;
    const info = document.createElement("div");
    info.innerHTML = `<strong>Gun #${gIdx + 1}${g.grip ? " • GRIP" : ""}</strong><div class="class-desc">${label}</div>`;
    card.appendChild(info);
    if (canPick) {
      card.onclick = () => {
        if (net.mode === "client") sendClientAction({ action: "pickGunTarget", gunIdx: gIdx });
        else if (typeof applyGunAmmoPick === "function") applyGunAmmoPick(pg.playerIdx, gIdx);
      };
    }
    grid.appendChild(card);
  });

  els.modalCustom.appendChild(grid);
  if (canPick) {
    const cancelBtn = document.createElement("button");
    cancelBtn.className = "modal-btn";
    cancelBtn.textContent = "cancel";
    cancelBtn.onclick = () => {
      if (net.mode === "client") sendClientAction({ action: "cancelGunPick" });
      else if (typeof cancelGunAmmoPick === "function") cancelGunAmmoPick(pg.playerIdx);
    };
    els.modalActions.appendChild(cancelBtn);
  }
  els.modalOverlay.classList.remove("hidden");
}

function closeModal() {
  state.modalMode = null;
  const box = els.modalOverlay.querySelector(".modal-box");
  if (box) {
    box.classList.remove("dual-split", "dex-modal-map");
    box.style.backgroundImage = "";
    box.style.backgroundSize = "";
    box.style.backgroundPosition = "";
  }
  els.modalOverlay.classList.add("hidden");
  emitHover(null);
}