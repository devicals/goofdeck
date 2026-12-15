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
  if (state.modalMode && state.modalMode !== "viewer") {
    closeModal();
  }
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const isDone = Boolean(state.pendingClassPick.donePlayers[myIdx]);

  els.arenaNode.innerHTML = "";

  const titleBar = document.createElement("div");
  titleBar.className = "arena-title-bar";
  titleBar.innerHTML = `<h2>choose your goofball</h2><p>${
    isDone ? "waiting for teammates to pick..." : "pick a starting loadout for this run"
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

    card.innerHTML = `
      <h3>${cls.name}</h3>
      <div class="class-stats">${cls.hp} HP • ${cls.bux} le coin • ${cls.bullets} bullet${cls.bullets === 1 ? "" : "s"}</div>
      <div class="class-desc">${cls.desc}</div>
      ${debuffHtml}
      <div class="class-stats">${relicText}</div>
    `;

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
    (r) => (!r.boss || includeBoss) && !hasRelic(p, r.id)
  );
  if (pool.length === 0) return null;
  const pick = randomFrom(pool);
  p.relics.push(pick.id);
  return pick;
}

function rollRelicChoices(p, isBoss) {
  let pool = Object.values(RELIC_LIBRARY).filter(
    (r) => (isBoss ? r.boss : !r.boss) && !hasRelic(p, r.id)
  );
  if (pool.length === 0) {
    pool = Object.values(RELIC_LIBRARY).filter((r) => !hasRelic(p, r.id));
  }
  return shuffle(pool).slice(0, 3).map((r) => r.id);
}

function startRelicQueue(startIdx, isBoss) {
  let idx = startIdx;
  while (
    idx < state.players.length &&
    (state.players[idx].hp <= 0 || state.players[idx].disconnected)
  ) {
    idx += 1;
  }

  if (idx >= state.players.length) {
    state.pendingRelicPick = null;
    startRewardQueue(0);
    return;
  }

  const choices = rollRelicChoices(state.players[idx], isBoss);
  if (choices.length === 0) {
    startRelicQueue(idx + 1, isBoss);
    return;
  }

  state.pendingRelicPick = {
    playerIdx: idx,
    isBoss,
    choices
  };
  syncOnline();
  render();
  syncModalsFromState();
}

function applyRelicChoice(playerIdx, relicId) {
  if (!state.pendingRelicPick || state.pendingRelicPick.playerIdx !== playerIdx) return;
  const p = state.players[playerIdx];
  const r = RELIC_LIBRARY[relicId];
  if (p && r && !hasRelic(p, relicId)) {
    p.relics.push(relicId);
    state.lastRelicsGained.push({ playerName: p.name, relicId });
    log(`${p.name} took relic: ${r.name}`);
  }
  playSfx("win");
  const isBoss = state.pendingRelicPick.isBoss;
  startRelicQueue(playerIdx + 1, isBoss);
}

function showRelicPickModal(p, choices, isBoss, canPick) {
  state.modalMode = "relic";
  els.modalTitle.textContent = isBoss ? `BOSS RELIC - ${p.name}` : `ELITE RELIC - ${p.name}`;
  els.modalSubtitle.textContent = canPick
    ? "pick 1 relic to keep for this run"
    : `watching ${p.name} pick a relic...`;
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const grid = document.createElement("div");
  grid.className = "relic-pick-grid";

  choices.forEach((relicId) => {
    const r = RELIC_LIBRARY[relicId];
    if (!r) return;
    const card = document.createElement("div");
    card.className = "relic-pick-card";
    if (r.boss) card.classList.add("boss");
    if (!canPick) card.classList.add("view-only");
    card.innerHTML = `<strong>${r.name}</strong><span class="class-desc">${r.desc}</span>`;

    if (canPick) {
      card.onclick = () => {
        if (net.mode === "client") {
          sendClientAction({ action: "pickRelic", relicId });
        } else {
          applyRelicChoice(state.pendingRelicPick.playerIdx, relicId);
        }
      };
    }
    grid.appendChild(card);
  });

  els.modalCustom.appendChild(grid);
  els.modalOverlay.classList.remove("hidden");
}

function rollCardByRarity(nodeType) {
  const r = Math.random();
  const rareCut = nodeType === "boss" ? 0.35 : nodeType === "elite" ? 0.22 : 0.12;
  const uncommonCut = rareCut + (nodeType === "boss" ? 0.45 : nodeType === "elite" ? 0.43 : 0.35);

  if (r < rareCut) return randomFrom(DROP_BY_RARITY.rare);
  if (r < uncommonCut) return randomFrom(DROP_BY_RARITY.uncommon);
  return randomFrom(DROP_BY_RARITY.common);
}

function rollRewardChoices(nodeType) {
  const choices = [];
  const usedIds = new Set();
  const ammoChance = nodeType === "boss" ? 0.25 : nodeType === "elite" ? 0.16 : 0.07;
  const upgChance =
    nodeType === "boss" ? 0.45 : nodeType === "elite" ? 0.30 : state.wave >= 3 ? 0.18 : 0;

  if (Math.random() < ammoChance) {
    const canBlue = nodeType === "boss" || nodeType === "elite" || state.wave >= 4;
    const ammoId = canBlue && Math.random() < 0.12 ? "gun_ammo_blue" : "gun_ammo";
    usedIds.add(ammoId);
    choices.push({ id: ammoId, level: 1 });
  }
  while (choices.length < 3) {
    const pick = rollCardByRarity(nodeType);
    if (!usedIds.has(pick)) {
      usedIds.add(pick);
      const lvl = Math.random() < upgChance ? 2 : 1;
      choices.push({ id: pick, level: lvl });
    }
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
    openPathChoices();
    return;
  }

  state.pendingReward = {
    playerIdx: idx,
    choices: rollRewardChoices(state.nodeType)
  };
  syncOnline();
  render();
  syncModalsFromState();
}

function applyRewardChoice(playerIdx, cardId) {
  if (!state.pendingReward || state.pendingReward.playerIdx !== playerIdx) return;
  const p = state.players[playerIdx];
  const found = state.pendingReward.choices.find((c) => (c.id || c) === cardId);
  const lvl = found && found.level ? found.level : 1;
  p.masterDeck.push(makeCard(cardId, lvl));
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
      ? `wave ${state.wave} cleared - ${p.name}`
      : `wave ${state.wave} cleared`;
  els.modalSubtitle.textContent = canPick
    ? "pick 1 card for your deck (+8 hp & le coin earned)"
    : `watching ${p.name} pick a card...`;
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
      line.innerHTML = `<strong>NEW RELIC (${entry.playerName}): ${r.name}</strong> - ${r.desc}`;
      relicWrap.appendChild(line);
    });
    els.modalCustom.appendChild(relicWrap);
  }

  choices.forEach((entry, idx) => {
    const cardId = entry.id || entry;
    const lvl = entry.level || 1;
    const def = CARD_LIBRARY[cardId];
    const cardObj = makeCard(cardId, lvl);
    const wrap = document.createElement("div");
    wrap.className = "reward-wrap";

    const cardEl = buildCardElement(cardObj, -1, true, 0, p);
    cardEl.dataset.modalIdx = String(idx);

    if (!canPick) {
      cardEl.classList.add("view-only");
    } else {
      cardEl.onmouseenter = () => emitHover({ scope: "reward", cardId, level: lvl, index: idx });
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

    const rarTag = document.createElement("div");
    rarTag.className = `rarity-tag rar-${def.rarity}`;
    rarTag.textContent = def.rarity.toUpperCase();

    const plus = lvl > 1 ? ` +${lvl - 1}` : "";
    const caption = document.createElement("div");
    caption.className = "reward-caption";
    caption.textContent = `${def.name}${plus} - ${getCardDesc(cardObj, p, true, false)}`;

    wrap.appendChild(cardEl);
    wrap.appendChild(rarTag);
    wrap.appendChild(caption);
    els.modalCards.appendChild(wrap);
  });

  if (canPick) {
    const skipBtn = document.createElement("button");
    skipBtn.className = "modal-btn";
    skipBtn.textContent = "skip (+5 hp)";
    skipBtn.onclick = () => {
      emitHover(null);
      if (net.mode === "client") {
        sendClientAction({ action: "skipReward" });
      } else {
        healPlayer(p, 5);
        advanceRewardTurn();
      }
    };
    els.modalActions.appendChild(skipBtn);
  }

  els.modalOverlay.classList.remove("hidden");
  renderRemoteHovers();
}

function makeMapNode(type, col, idx) {
  const ny = Math.round((Math.random() - 0.5) * 18);
  if (type === "fight") {
    return {
      id: `${col}-${idx}`,
      type: "fight",
      title: "fight",
      ny,
      image: randomFrom([
        "images/enemy_burglar.png",
        "images/enemy_racoon.png",
        "images/enemy_drunkguy.png",
        "images/enemy_goose.png",
        "images/enemy_pigeon.png"
      ]),
      fallbackImage: null,
      fallbackText: "FIGHT",
      next: []
    };
  }
  if (type === "elite") {
    return {
      id: `${col}-${idx}`,
      type: "elite",
      title: "ELITE",
      ny,
      image: randomFrom([
        "images/enemy_taxauditor.png",
        "images/enemy_karen.png",
        "images/enemy_floridaman.png"
      ]),
      fallbackImage: null,
      fallbackText: "ELITE",
      next: []
    };
  }
  if (type === "boss") {
    return {
      id: `${col}-${idx}`,
      type: "boss",
      title: "BOSS",
      ny: 0,
      image: randomFrom([
        "images/enemy_mallcop.png",
        "images/enemy_karen.png",
        "images/enemy_floridaman.png"
      ]),
      fallbackImage: null,
      fallbackText: "BOSS",
      next: []
    };
  }
  if (type === "shop") {
    return {
      id: `${col}-${idx}`,
      type: "shop",
      title: "shop",
      ny,
      image: "images/shop.png",
      fallbackImage: "images/merchant.png",
      fallbackText: "SHOP",
      next: []
    };
  }
  if (type === "campfire") {
    return {
      id: `${col}-${idx}`,
      type: "campfire",
      title: "campfire",
      ny,
      image: "images/campfire.png",
      fallbackImage: null,
      fallbackText: "REST",
      next: []
    };
  }
  return {
    id: `${col}-${idx}`,
    type: "event",
    title: "mystery",
    ny,
    image: "images/event.png",
    fallbackImage: "images/card_blank.png",
    fallbackText: "?",
    next: []
  };
}

function getNodeTooltipText(type) {
  if (type === "fight") return "fight enemies for cards, le coin & +8 hp";
  if (type === "elite") return "ELITE: tough fight + RELIC CHOICE & big le coin!";
  if (type === "boss") return "BOSS: stage boss + BOSS RELIC CHOICE!";
  if (type === "shop") return "merchant: spend le coin on cards, relics, heals, upgrades or trashing";
  if (type === "campfire") return "campfire: heal 40%, upgrade a card, trash a card, or revive an ally";
  return "mystery event: random street encounter with choices";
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
    cols.push([makeMapNode("fight", 0, 0)]);
  } else {
    const t0 = pickDistinctRowTypes(["fight", "shop", "event", "campfire"], 3);
    cols.push(t0.map((t, i) => makeMapNode(t, 0, i)));
  }

  const t1 = pickDistinctRowTypes(["fight", "event", "campfire", "shop"], 3);
  if (!t1.includes("fight")) t1[0] = "fight";
  cols.push(t1.map((t, i) => makeMapNode(t, 1, i)));

  const t2 = pickDistinctRowTypes(["fight", "shop", "event", "campfire"], 2);
  cols.push(t2.map((t, i) => makeMapNode(t, 2, i)));

  const t3 = pickDistinctRowTypes(["elite", "fight", "event", "shop"], 3);
  if (!t3.includes("elite")) t3[0] = "elite";
  cols.push(t3.map((t, i) => makeMapNode(t, 3, i)));

  const t4 = pickDistinctRowTypes(["fight", "campfire", "event", "shop"], 3);
  cols.push(t4.map((t, i) => makeMapNode(t, 4, i)));

  const t5 = pickDistinctRowTypes(["campfire", "shop", "fight"], 3);
  if (!t5.includes("campfire")) t5[0] = "campfire";
  if (!t5.includes("shop")) t5[1] = "shop";
  cols.push(t5.map((t, i) => makeMapNode(t, 5, i)));

  cols.push([makeMapNode("boss", 6, 0)]);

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
  if (!state.stageMap || state.wave === 1 || state.stageMap.currentCol >= 6) {
    if (!state.stageMap || state.wave === 1) {
      state.stageMap = generateStageMap(1);
    } else {
      state.stageMap = generateStageMap(state.wave + 1);
    }
  }

  const nextWave = state.wave + 1;
  const clickableIds = getClickableMapNodeIds(state.stageMap);

  state.mapMinimized = false;
  state.mapPeekOpen = false;
  state.pendingPath = { nextWave, clickableIds, votes: {} };
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  if (typeof autoSaveRun === "function") autoSaveRun(true);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyPathVote(playerIdx, choiceId) {
  if (!state.pendingPath || !state.pendingPath.clickableIds.includes(choiceId)) return;
  if (state.pendingPath.votes[playerIdx] === choiceId) {
    delete state.pendingPath.votes[playerIdx];
    playSfx("card");
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }
  state.pendingPath.votes[playerIdx] = choiceId;
  playSfx("card");
  checkPathVoteComplete();
}

function checkPathVoteComplete() {
  if (!state.pendingPath) return;
  const connected = activeConnectedPlayers();
  const allVoted = connected.every((pl) => state.pendingPath.votes[state.players.indexOf(pl)] !== undefined);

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
  enterNode(nextWave, chosenNode.type);
}

function enterNode(waveNum, type) {
  state.wave = waveNum;
  state.nodeType = type;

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
  if (type === "campfire") {
    openCampfireNode();
    if (typeof autoSaveRun === "function") autoSaveRun(true);
    return;
  }
  openEventNode();
  if (typeof autoSaveRun === "function") autoSaveRun(true);
}

function loadMapIcon(container, primaryUrl, fallbackUrl, fallbackText) {
  container.textContent = fallbackText;
  if (!primaryUrl) return;
  loadArt(
    primaryUrl,
    (url) => {
      container.textContent = "";
      const img = document.createElement("img");
      img.src = url;
      img.alt = fallbackText;
      container.appendChild(img);
    },
    false,
    () => {
      if (!fallbackUrl || container.querySelector("img")) return;
      loadArt(fallbackUrl, (url) => {
        container.textContent = "";
        const img = document.createElement("img");
        img.src = url;
        img.alt = fallbackText;
        container.appendChild(img);
      });
    }
  );
}

function drawMapLines(mapBody, svgEl, map) {
  if (!mapBody.isConnected) return;
  const bodyRect = mapBody.getBoundingClientRect();
  const w = Math.max(mapBody.scrollWidth, bodyRect.width);
  const h = Math.max(mapBody.scrollHeight, bodyRect.height);
  svgEl.setAttribute("width", String(w));
  svgEl.setAttribute("height", String(h));
  svgEl.innerHTML = "";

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

        const bothVisited = map.visited.includes(node.id) && map.visited.includes(targetId);
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", String(x1));
        line.setAttribute("y1", String(y1));
        line.setAttribute("x2", String(x2));
        line.setAttribute("y2", String(y2));
        line.setAttribute("stroke", bothVisited ? "#15803d" : "#111");
        line.setAttribute("stroke-width", bothVisited ? "4" : "2.5");
        if (!bothVisited) line.setAttribute("stroke-dasharray", "7 5");
        svgEl.appendChild(line);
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

function renderMapOverlay() {
  const map = state.stageMap;
  if (!map || !els.mapOverlay) return;

  const isChoosing = Boolean(state.pendingPath);
  const clickable = isChoosing ? state.pendingPath.clickableIds : [];
  const previewNext = !isChoosing ? getClickableMapNodeIds(map) : [];
  const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
  const myVote = isChoosing ? state.pendingPath.votes[myIdx] : null;

  els.mapTitle.textContent = isChoosing
    ? `map - wave ${state.pendingPath.nextWave}`
    : `stage map (wave ${state.wave})`;
  els.mapSubtitle.textContent = isChoosing
    ? state.players.length > 1
      ? "all players must vote (host = 2 votes) • click your choice again to unchoose"
      : "pick where to go next"
    : "viewing current stage progress (press M or close to return)";
  els.mapContent.innerHTML = "";
  els.mapActions.innerHTML = "";

  const mapWrap = document.createElement("div");
  mapWrap.className = "map-wrap";

  const headers = document.createElement("div");
  headers.className = "map-headers";
  map.cols.forEach((_, c) => {
    const lbl = document.createElement("div");
    lbl.className = "map-col-label";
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

    colNodes.forEach((node) => {
      const isCurrent = map.currentCol === c && map.cols[c][map.currentIdx]?.id === node.id;
      const isVisited = map.visited.includes(node.id);
      const isNext = clickable.includes(node.id);
      const isPreviewNext = previewNext.includes(node.id);

      const nodeEl = document.createElement("div");
      nodeEl.className = "map-node";
      nodeEl.dataset.nodeId = node.id;
      nodeEl.style.setProperty("--ny", `${node.ny || 0}px`);

      if (isCurrent) nodeEl.classList.add("current");
      else if (isVisited) nodeEl.classList.add("done");
      else if (isNext) nodeEl.classList.add("next");
      else if (isPreviewNext) nodeEl.classList.add("preview-next");
      else nodeEl.classList.add("locked");

      if (myVote === node.id) nodeEl.classList.add("voted");

      if (isCurrent) {
        const badge = document.createElement("div");
        badge.className = "map-node-badge";
        badge.textContent = "YOU";
        nodeEl.appendChild(badge);
      } else if (isVisited) {
        const badge = document.createElement("div");
        badge.className = "map-node-badge";
        badge.textContent = "OK";
        nodeEl.appendChild(badge);
      }

      const iconDiv = document.createElement("div");
      iconDiv.className = "map-node-icon";
      nodeEl.appendChild(iconDiv);

      const label = document.createElement("div");
      label.className = "map-node-label";
      label.textContent = node.title;
      nodeEl.appendChild(label);

      const tip = document.createElement("div");
      tip.className = "map-node-tip";
      tip.textContent = myVote === node.id
        ? `${getNodeTooltipText(node.type)} (click again to unchoose)`
        : getNodeTooltipText(node.type);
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

      if (isNext) {
        nodeEl.onclick = () => {
          if (net.mode === "client") sendClientAction({ action: "votePath", choiceIdx: node.id });
          else applyPathVote(0, node.id);
        };
      }

      colEl.appendChild(nodeEl);
      loadMapIcon(iconDiv, node.image, node.fallbackImage, node.fallbackText);
    });

    colsEl.appendChild(colEl);
  });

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
  requestAnimationFrame(() => drawMapLines(mapBody, svgEl, map));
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
  if (rar === "rare") return 55;
  if (rar === "uncommon") return 35;
  return 20;
}

function getDiscountedPrice(p, basePrice) {
  return hasRelic(p, "vip_card") ? Math.max(1, Math.round(basePrice * 0.75)) : basePrice;
}

function openShopNode() {
  const cardsStock = [];
  const ammoId = Math.random() < 0.10 ? "gun_ammo_blue" : "gun_ammo";
  cardsStock.push({ cardId: ammoId, basePrice: getCardPrice(ammoId), boughtBy: [] });

  const pool = [...DROP_BY_RARITY.common, ...DROP_BY_RARITY.uncommon, ...DROP_BY_RARITY.rare];
  while (cardsStock.length < 4) {
    const pick = randomFrom(pool);
    if (!cardsStock.some((s) => s.cardId === pick)) {
      cardsStock.push({ cardId: pick, basePrice: getCardPrice(pick), boughtBy: [] });
    }
  }

  const relicPool = Object.values(RELIC_LIBRARY).filter((r) => !r.boss);
  const relicsStock = [];
  const shuffledRelics = shuffle(relicPool);
  for (let i = 0; i < 2 && i < shuffledRelics.length; i++) {
    relicsStock.push({ relicId: shuffledRelics[i].id, basePrice: 65, boughtBy: [] });
  }

  state.pendingShop = {
    cards: cardsStock,
    relics: relicsStock,
    healedBy: [],
    removedBy: [],
    upgradedBy: [],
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
  p.masterDeck.push(makeCard(item.cardId, 1));
  item.boughtBy.push(playerIdx);
  playSfx("coin");
  log(`${p.name} bought ${CARD_LIBRARY[item.cardId].name}`);
  syncOnline();
  render();
  syncModalsFromState();
}

function applyShopBuyRelic(playerIdx, slotIdx) {
  if (!state.pendingShop) return;
  const p = state.players[playerIdx];
  const item = state.pendingShop.relics[slotIdx];
  if (!p || !item || item.boughtBy.includes(playerIdx) || hasRelic(p, item.relicId)) return;
  const price = getDiscountedPrice(p, item.basePrice);
  if (p.bux < price) return;

  p.bux -= price;
  p.relics.push(item.relicId);
  item.boughtBy.push(playerIdx);
  playSfx("coin");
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
  healPlayer(p, 15);
  state.pendingShop.healedBy.push(playerIdx);
  playSfx("heal");
  log(`${p.name} healed +15 hp at shop`);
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
  let extra = "";
  if (hasRelic(p, "recycling_bin")) {
    healPlayer(p, 10);
    p.bux += 15;
    extra = " (+10 hp & +15$ recycling bin!)";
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
  playSfx("tape");
  log(`${p.name} upgraded ${CARD_LIBRARY[card.id].name}`);
  syncOnline();
  render();
  syncModalsFromState();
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
  quote.textContent = isDone ? '"waiting on ur slow friends..."' : '"got some real good garbage today"';
  infoCol.appendChild(quote);

  const buxPill = document.createElement("div");
  buxPill.className = "shop-bux-pill";
  buxPill.innerHTML = `<img src="images/coin.png" class="coin-icon" alt="$" onerror="this.style.display='none'" /> <span>${p.bux} LE COIN</span>`;
  infoCol.appendChild(buxPill);

  npcRow.appendChild(infoCol);
  els.arenaNode.appendChild(npcRow);

  loadArt("images/merchant.png", (url) => {
    const img = document.createElement("img");
    img.src = url;
    img.alt = "merchant";
    art.appendChild(img);
  });

  if (isDone) return;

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
    const cardObj = makeCard(item.cardId, 1);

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
    buyBtn.innerHTML = bought
      ? "SOLD"
      : `<img src="images/coin.png" class="coin-icon" alt="$" onerror="this.style.display='none'" /> ${price}`;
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
    const bought = item.boughtBy.includes(myIdx) || hasRelic(p, item.relicId);
    const price = getDiscountedPrice(p, item.basePrice);

    const box = document.createElement("div");
    box.className = "shop-item-box";
    box.innerHTML = `<strong>${r.name}</strong><span class="reward-caption">${r.desc}</span>`;

    const btn = document.createElement("button");
    btn.className = "price-btn";
    btn.disabled = bought || p.bux < price;
    btn.innerHTML = bought
      ? "OWNED"
      : `<img src="images/coin.png" class="coin-icon" alt="$" onerror="this.style.display='none'" /> ${price}`;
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
  healBox.innerHTML = `<strong>bandage bundle</strong><span class="reward-caption">heal 15 hp (${p.hp}/${p.maxHp})</span>`;
  const healBtn = document.createElement("button");
  healBtn.className = "price-btn";
  healBtn.disabled = healUsed || p.hp >= p.maxHp || p.bux < healPrice;
  healBtn.innerHTML = healUsed
    ? "USED"
    : `<img src="images/coin.png" class="coin-icon" alt="$" onerror="this.style.display='none'" /> ${healPrice}`;
  healBtn.onclick = () => {
    if (net.mode === "client") sendClientAction({ action: "shopHeal" });
    else applyShopHeal(myIdx);
  };
  healBox.appendChild(healBtn);
  extraGrid.appendChild(healBox);

  const remUsed = state.pendingShop.removedBy.includes(myIdx);
  const remPrice = getDiscountedPrice(p, 30);
  const remBox = document.createElement("div");
  remBox.className = "shop-item-box";
  remBox.innerHTML = `<strong>trash a card</strong><span class="reward-caption">remove 1 card from deck</span>`;
  const remBtn = document.createElement("button");
  remBtn.className = "price-btn";
  remBtn.disabled = remUsed || p.masterDeck.length === 0 || p.bux < remPrice;
  remBtn.innerHTML = remUsed
    ? "USED"
    : `<img src="images/coin.png" class="coin-icon" alt="$" onerror="this.style.display='none'" /> ${remPrice}`;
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
  upgBtn.innerHTML = upgUsed
    ? "USED"
    : `<img src="images/coin.png" class="coin-icon" alt="$" onerror="this.style.display='none'" /> ${upgPrice}`;
  upgBtn.onclick = () => {
    state.shopSubMode = "upgrade";
    showShopModal();
  };
  upgBox.appendChild(upgBtn);
  extraGrid.appendChild(upgBox);

  panel.appendChild(extraGrid);

  const leaveBtn = document.createElement("button");
  leaveBtn.className = "modal-btn";
  leaveBtn.textContent = "leave shop";
  leaveBtn.onclick = () => {
    hideFloatingCardTip();
    if (net.mode === "client") sendClientAction({ action: "shopLeave" });
    else applyShopLeave(myIdx);
  };
  els.arenaNode.appendChild(leaveBtn);
}

function openCampfireNode() {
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
    playSfx("heal");
    triggerScreenFx("fx-heal");
    spawnFloatText(`+${gained} HP`, "fp-heal", true, { kind: "player" });
    log(`${p.name} rested at the campfire (+${gained} hp)`);
  } else if (choice === "upgrade") {
    const card = p.masterDeck[targetIdx];
    if (card) {
      card.level += 1;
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

    loadArt("images/campfire.png", (url) => {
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

  els.arenaNode.appendChild(actions);
}

function openEventNode() {
  const ev = randomFrom(MYSTERY_EVENTS);
  state.pendingEvent = { eventId: ev.id, results: {}, donePlayers: {} };
  if (state.modalMode && state.modalMode !== "viewer") closeModal();
  syncOnline();
  render();
  syncModalsFromState();
}

function applyEventChoice(playerIdx, choiceId) {
  if (!state.pendingEvent || state.pendingEvent.donePlayers[playerIdx]) return;
  const p = state.players[playerIdx];
  const evId = state.pendingEvent.eventId;
  let resultMsg = "nothing happened.";

  if (evId === "vending") {
    if (choiceId === "kick") {
      if (Math.random() < 0.5) {
        const cardId = randomFrom(DROP_BY_RARITY.rare);
        p.masterDeck.push(makeCard(cardId, 1));
        playSfx("win");
        resultMsg = `got rare card: ${CARD_LIBRARY[cardId].name}!`;
      } else {
        p.hp = Math.max(1, p.hp - 5);
        playSfx("playerHurt");
        resultMsg = "stubbed your toe! took 5 dmg.";
      }
    } else if (choiceId === "pay" && p.bux >= 20) {
      p.bux -= 20;
      const cardId = randomFrom(DROP_BY_RARITY.uncommon);
      p.masterDeck.push(makeCard(cardId, 1));
      playSfx("card");
      resultMsg = `bought ${CARD_LIBRARY[cardId].name}!`;
    } else if (choiceId === "leave") {
      healPlayer(p, 5);
      playSfx("heal");
      resultMsg = "walked away peacefully (+5 hp).";
    }
  } else if (evId === "arms_dealer") {
    if (choiceId === "buy_bullet" && p.bux >= 45) {
      p.bux -= 45;
      if (p.hasGun && p.gunBullets < 6) {
        p.gunBullets += 1;
        playSfx("reload");
        resultMsg = "loaded +1 bullet straight into your gun!";
      } else {
        p.masterDeck.push(makeCard("gun_ammo", 1));
        playSfx("card");
        resultMsg = "added 1 single bullet to your deck!";
      }
    } else if (choiceId === "gamble_blue") {
      if (Math.random() < 0.25) {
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
      } else {
        p.hp = Math.max(1, p.hp - 10);
        playSfx("playerHurt");
        resultMsg = "it misfired in your hand! took 10 dmg.";
      }
    } else if (choiceId === "leave") {
      healPlayer(p, 4);
      playSfx("heal");
      resultMsg = "walked away (+4 hp).";
    }
  } else if (evId === "pawn_shop") {
    if (choiceId === "sell") {
      const idx = p.masterDeck.findIndex((c) => CARD_LIBRARY[c.id].rarity === "common");
      if (idx !== -1) {
        const rem = p.masterDeck.splice(idx, 1)[0];
        p.bux += 30;
        playSfx("coin");
        resultMsg = `sold ${CARD_LIBRARY[rem.id].name} for +30 le coin!`;
      } else {
        p.bux += 10;
        resultMsg = "no common cards to sell (+10 le coin pity tip).";
      }
    } else if (choiceId === "tape" && p.bux >= 30 && p.masterDeck.length > 0) {
      p.bux -= 30;
      const pick = randomFrom(p.masterDeck);
      pick.level += 1;
      playSfx("tape");
      resultMsg = `upgraded ${CARD_LIBRARY[pick.id].name}!`;
    } else if (choiceId === "leave") {
      p.bux += 10;
      resultMsg = "found +10 le coin on the counter.";
    }
  } else if (evId === "sample_stand") {
    if (choiceId === "eat") {
      healPlayer(p, 10);
      playSfx("heal");
      resultMsg = "tasted weird but healed +10 hp!";
    } else if (choiceId === "rob") {
      p.bux += 30;
      p.masterDeck.push(makeCard("hot_potato", 1));
      playSfx("coin");
      resultMsg = "stole +30 le coin (and a hot potato slipped into your deck)!";
    } else if (choiceId === "leave") {
      healPlayer(p, 3);
      playSfx("heal");
      resultMsg = "kept walking (+3 hp).";
    }
  } else if (evId === "treasure") {
    if (choiceId === "grab") {
      p.bux += 25;
      playSfx("coin");
      resultMsg = "grabbed +25 le coin!";
    } else if (choiceId === "deep") {
      if (Math.random() < 0.55) {
        const r = giveRandomRelic(p, false);
        playSfx("win");
        resultMsg = r ? `found a relic: ${r.name}!` : "already have every relic (+30 le coin)!";
        if (!r) p.bux += 30;
      } else {
        p.hp = Math.max(1, p.hp - 7);
        playSfx("playerHurt");
        resultMsg = "something bit your hand! took 7 dmg.";
      }
    } else if (choiceId === "leave") {
      healPlayer(p, 4);
      playSfx("heal");
      resultMsg = "walked away (+4 hp).";
    }
  } else if (evId === "duplicator") {
    if (choiceId === "dupe" && p.bux >= 25 && p.masterDeck.length > 0) {
      p.bux -= 25;
      const pick = randomFrom(p.masterDeck);
      p.masterDeck.push(makeCard(pick.id, pick.level));
      playSfx("card");
      resultMsg = `copied ${CARD_LIBRARY[pick.id].name} into your deck!`;
    } else if (choiceId === "heal") {
      healPlayer(p, 8);
      playSfx("heal");
      resultMsg = "took a quick nap (+8 hp).";
    }
  } else if (evId === "shady_doctor") {
    if (choiceId === "full_heal" && p.bux >= 35) {
      p.bux -= 35;
      healPlayer(p, p.maxHp);
      playSfx("heal");
      resultMsg = "cracked your spine! healed to FULL HP!";
    } else if (choiceId === "relic_trade") {
      p.maxHp = Math.max(10, p.maxHp - 6);
      p.hp = Math.min(p.hp, p.maxHp);
      const r = giveRandomRelic(p, false);
      playSfx("win");
      resultMsg = r ? `lost 6 max HP, got relic: ${r.name}!` : "already own every relic (+30 le coin)!";
      if (!r) p.bux += 30;
    } else if (choiceId === "leave") {
      healPlayer(p, 3);
      playSfx("heal");
      resultMsg = "sprinted away (+3 hp).";
    }
  } else if (evId === "gambling_alley") {
    if (choiceId === "bet" && p.bux >= 25) {
      p.bux -= 25;
      if (Math.random() < 0.5) {
        p.bux += 65;
        playSfx("coin");
        resultMsg = "won 65 le coin!";
      } else {
        playSfx("click");
        resultMsg = "lost your 25 le coin lol.";
      }
    } else if (choiceId === "roulette") {
      if (Math.random() < 0.5) {
        if (p.hasGun && p.gunBullets < 6) {
          p.gunBullets = Math.min(6, p.gunBullets + 2);
          playSfx("reload");
          resultMsg = "won +2 bullets loaded in your gun!";
        } else {
          p.masterDeck.push(makeCard("gun_ammo", 1));
          playSfx("card");
          resultMsg = "won a 1 single bullet card!";
        }
      } else {
        p.hp = Math.max(1, p.hp - 8);
        playSfx("playerHurt");
        resultMsg = "ouch! took 8 dmg.";
      }
    } else if (choiceId === "leave") {
      p.bux += 10;
      playSfx("coin");
      resultMsg = "found +10 le coin on the ground.";
    }
  } else if (evId === "abandoned_gym") {
    if (choiceId === "lift") {
      p.maxHp += 6;
      p.hp = Math.max(1, p.hp - 4);
      playSfx("hit");
      resultMsg = "gains!! +6 max HP, took 4 dmg.";
    } else if (choiceId === "scoop") {
      p.masterDeck.push(makeCard("adrenaline", 1));
      playSfx("card");
      resultMsg = "added adrenaline shot to your deck!";
    } else if (choiceId === "leave") {
      healPlayer(p, 4);
      playSfx("heal");
      resultMsg = "stretched & left (+4 hp).";
    }
  } else if (evId === "cursed_altar") {
    if (choiceId === "nuke") {
      for (let i = 0; i < 2 && p.masterDeck.length > 0; i++) {
        randomFrom(p.masterDeck).level += 1;
      }
      p.hp = Math.max(1, p.hp - 6);
      p.masterDeck.push(makeCard("hot_potato", 1));
      playSfx("tape");
      resultMsg = "upgraded 2 random cards! took 6 dmg & got a hot potato.";
    } else if (choiceId === "coins") {
      p.bux += 25;
      playSfx("coin");
      resultMsg = "scraped +25 le coin off the microwave!";
    } else if (choiceId === "leave") {
      healPlayer(p, 5);
      playSfx("heal");
      resultMsg = "unplugged it (+5 hp).";
    }
  }

  state.pendingEvent.results[playerIdx] = resultMsg;
  state.pendingEvent.donePlayers[playerIdx] = true;
  render();
  checkEventComplete();
}

function checkEventComplete() {
  if (!state.pendingEvent) return;
  const connected = activeConnectedPlayers();
  const allDone = connected.every((pl) => state.pendingEvent.donePlayers[state.players.indexOf(pl)]);
  if (allDone) {
    const myIdx = net.mode === "solo" ? 0 : net.myPlayerIdx;
    log(state.pendingEvent.results[myIdx] || "event finished");
    state.pendingEvent = null;
    openPathChoices();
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
  const isDone = Boolean(state.pendingEvent.donePlayers[myIdx]);

  els.arenaNode.innerHTML = "";

  const titleBar = document.createElement("div");
  titleBar.className = "arena-title-bar";
  titleBar.innerHTML = `<h2>${ev.title}</h2><p>${
    isDone ? "waiting for teammates..." : `your le coin: ${p.bux} • your hp: ${p.hp}/${p.maxHp}`
  }</p>`;
  els.arenaNode.appendChild(titleBar);

  const box = document.createElement("div");
  box.className = "event-box";
  box.textContent = isDone ? state.pendingEvent.results[myIdx] : ev.text;
  els.arenaNode.appendChild(box);

  if (!isDone) {
    const actions = document.createElement("div");
    actions.className = "arena-actions";
    ev.choices.forEach((ch) => {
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