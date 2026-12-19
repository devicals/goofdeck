const RELAY_URL = "https://goofdeck.3rr0r-d3v.workers.dev";
const MAX_ROOM_PLAYERS = 8;
const RECONNECT_MS = 5 * 60 * 1000;

function getClientToken() {
  try {
    let tok = localStorage.getItem("goofdeck_client_token");
    if (!tok) {
      tok = Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("goofdeck_client_token", tok);
    }
    return tok;
  } catch (e) {
    return "tok_" + Math.random().toString(36).slice(2);
  }
}

const MY_CLIENT_TOKEN = getClientToken();

const net = {
  mode: "solo",
  ws: null,
  pingTimer: null,
  staleTimer: null,
  roomCode: "",
  myName: "goofball",
  myPlayerIdx: 0,
  clients: [],
  lobbyPlayers: [],
  reconnectSlots: {},
  resumeSave: null,
  resumeSlotId: null,
  resumeRoster: null,
  inLobby: false,
  statusMsg: "",
  hoverStates: {},
  lastSentHover: ""
};

function saveReconnectInfo(roomCode, name) {
  try {
    localStorage.setItem(
      "goofdeck_reconnect",
      JSON.stringify({
        roomCode,
        name,
        token: MY_CLIENT_TOKEN,
        expiresAt: Date.now() + RECONNECT_MS
      })
    );
  } catch (e) {}
}

function getSavedReconnect() {
  try {
    const raw = localStorage.getItem("goofdeck_reconnect");
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !data.roomCode || !data.name || Date.now() > data.expiresAt) {
      localStorage.removeItem("goofdeck_reconnect");
      return null;
    }
    return data;
  } catch (e) {
    return null;
  }
}

function clearReconnectInfo() {
  try {
    localStorage.removeItem("goofdeck_reconnect");
  } catch (e) {}
}

function getRelayWsBase() {
  return RELAY_URL.trim().replace(/\/+$/, "").replace(/^http/i, "ws");
}

function wsSend(payload) {
  if (net.ws && net.ws.readyState === WebSocket.OPEN) {
    net.ws.send(JSON.stringify(payload));
  }
}

function sendToClient(clientId, payload) {
  if (net.mode === "host") {
    wsSend({ ...payload, _to: clientId });
  }
}

function broadcastToClients(payload) {
  if (net.mode === "host") {
    wsSend(payload);
  }
}

function emitHover(hoverData) {
  if (net.mode === "solo") return;
  const serialized = JSON.stringify(hoverData || null);
  if (serialized === net.lastSentHover) return;
  net.lastSentHover = serialized;

  if (net.mode === "host") {
    if (hoverData) {
      net.hoverStates[0] = hoverData;
    } else {
      delete net.hoverStates[0];
    }
    broadcastToClients({ type: "hover", playerIdx: 0, hover: hoverData || null });
    renderRemoteHovers();
  } else if (net.mode === "client") {
    wsSend({ type: "hover", hover: hoverData || null });
  }
}

function sendHoverReact(payload) {
  if (net.mode === "client") {
    wsSend({ type: "hoverReact", ...payload });
  }
}

function sendPingMarker(scope, rx, ry) {
  const me = viewedPlayer();
  const myName = net.mode === "solo" ? (me ? me.name : "P1") : net.myName;
  const localPayload = {
    playerIdx: net.myPlayerIdx,
    playerName: myName,
    scope,
    rx,
    ry
  };
  if (typeof renderPingMarker === "function") renderPingMarker(localPayload);

  if (net.mode === "host") {
    broadcastToClients({ type: "pingMarker", ...localPayload });
  } else if (net.mode === "client") {
    wsSend({ type: "pingMarker", scope, rx, ry });
  }
}

function renderRemoteHovers() {
  if (net.mode === "solo") {
    els.remoteHoverBar.classList.add("hidden");
    return;
  }

  els.remoteHoverBar.innerHTML = "";
  const shownHandIdx = displayedPlayerIdx();
  const inBattle =
    !state.pendingClassPick &&
    !state.pendingPath &&
    !state.pendingShop &&
    !state.pendingGunsmith &&
    !state.pendingCampfire &&
    !state.pendingEvent &&
    !state.gameOver;

  if (inBattle && state.players.length > 1) {
    if (shownHandIdx !== net.myPlayerIdx) {
      const watchingPl = state.players[shownHandIdx];
      if (watchingPl) {
        const watchTag = document.createElement("div");
        watchTag.className = "watching-hand-tag turn-banner-wait";
        watchTag.textContent = `${watchingPl.name}'s TURN • watching their hand`;
        els.remoteHoverBar.appendChild(watchTag);
      }
    } else if (isMyTurn()) {
      const yourTag = document.createElement("div");
      yourTag.className = "watching-hand-tag turn-banner-you";
      yourTag.textContent = "YOUR TURN!";
      els.remoteHoverBar.appendChild(yourTag);
    }
  }

  Object.keys(net.hoverStates).forEach((key) => {
    const pIdx = Number(key);
    if (pIdx === net.myPlayerIdx || pIdx === shownHandIdx) return;
    const h = net.hoverStates[pIdx];
    const p = state.players[pIdx];
    if (!h || !p || h.scope !== "hand") return;

    const def = CARD_LIBRARY[h.cardId];
    if (!def) return;

    const chip = document.createElement("div");
    chip.className = "remote-hover-chip";

    const mini = document.createElement("div");
    mini.className = "remote-mini-card";
    mini.textContent = def.name;

    const plus = h.level > 1 ? ` +${h.level - 1}` : "";
    const txt = document.createElement("span");
    txt.textContent = `${p.name} hovering: ${def.name}${plus}`;

    chip.appendChild(mini);
    chip.appendChild(txt);
    els.remoteHoverBar.appendChild(chip);

    const imgPath = def.getImage ? def.getImage(p) : def.image;
    if (imgPath) {
      loadArt(imgPath, (workingUrl) => {
        if (!mini.isConnected) return;
        mini.textContent = "";
        const img = document.createElement("img");
        img.src = workingUrl;
        img.alt = def.name;
        mini.appendChild(img);
      });
    }
  });

  if (els.remoteHoverBar.children.length > 0) {
    els.remoteHoverBar.classList.remove("hidden");
  } else {
    els.remoteHoverBar.classList.add("hidden");
  }

  const handCardEls = els.hand.querySelectorAll(".card[data-hand-idx]");
  handCardEls.forEach((el) => {
    el.classList.remove("remote-hovered");
    el.querySelectorAll(".remote-picker-tag").forEach((t) => t.remove());
  });

  const modalCardEls = els.modalCards.querySelectorAll(".card[data-modal-idx]");
  modalCardEls.forEach((el) => {
    el.classList.remove("remote-hovered");
    el.querySelectorAll(".remote-picker-tag").forEach((t) => t.remove());
  });

  Object.keys(net.hoverStates).forEach((key) => {
    const pIdx = Number(key);
    if (pIdx === net.myPlayerIdx) return;
    const h = net.hoverStates[pIdx];
    const p = state.players[pIdx];
    if (!h || !p) return;

    if (h.scope === "hand" && pIdx === shownHandIdx && typeof h.index === "number") {
      const targetEl = els.hand.querySelector(`.card[data-hand-idx="${h.index}"]`);
      if (targetEl) {
        targetEl.classList.add("remote-hovered");
        const tag = document.createElement("div");
        tag.className = "remote-picker-tag";
        tag.textContent = p.name;
        targetEl.appendChild(tag);
      }
      return;
    }

    if (h.scope === "reward" || h.scope === "tape") {
      const targetEl = els.modalCards.querySelector(`.card[data-modal-idx="${h.index}"]`);
      if (targetEl) {
        targetEl.classList.add("remote-hovered");
        const tag = document.createElement("div");
        tag.className = "remote-picker-tag";
        tag.textContent = p.name;
        targetEl.appendChild(tag);
      }
    }
  });
}

function getSnapshot() {
  return {
    players: state.players,
    fakePlayers: state.fakePlayers || [],
    waveMemory: state.waveMemory || null,
    runMemory: state.runMemory || null,
    reputation: state.reputation || null,
    chatLog: state.chatLog || [],
    activePlayerIdx: state.activePlayerIdx,
    wave: state.wave,
    fightsWon: state.fightsWon,
    nodeType: state.nodeType,
    nodeRisk: state.nodeRisk || "normal",
    isMerchantFight: Boolean(state.isMerchantFight),
    isGunsmithFight: Boolean(state.isGunsmithFight),
    merchantDefeated: Boolean(state.merchantDefeated),
    merchantGrudge: state.merchantGrudge || {},
    gunsmithDefeated: Boolean(state.gunsmithDefeated),
    foughtSuperBoss: Boolean(state.foughtSuperBoss),
    merchantRevived: state.merchantRevived || 0,
    gunsmithRevived: state.gunsmithRevived || 0,
    stageAnomaly: state.stageAnomaly || "none",
    gunsmithGrudge: state.gunsmithGrudge || {},
    merchantParticipants: Array.isArray(state.merchantParticipants) ? state.merchantParticipants : null,
    merchantSpectators: state.merchantSpectators || {},
    lastEventId: state.lastEventId || null,
    lastRelicEligible: Array.isArray(state.lastRelicEligible) ? state.lastRelicEligible : null,
    endlessMode: Boolean(state.endlessMode),
    stageMap: state.stageMap,
    enemies: state.enemies,
    battleLog: state.battleLog,
    pendingClassPick: state.pendingClassPick,
    pendingTape: state.pendingTape,
    pendingAllyPick: state.pendingAllyPick,
    pendingSupportPick: state.pendingSupportPick || null,
    pendingSurrender: state.pendingSurrender || null,
    pendingRelicPick: state.pendingRelicPick,
    pendingReward: state.pendingReward,
    pendingPath: state.pendingPath,
    pendingShop: state.pendingShop,
    pendingGunsmith: state.pendingGunsmith || null,
    pendingGunPick: state.pendingGunPick || null,
    pendingCampfire: state.pendingCampfire,
    pendingEvent: state.pendingEvent,
    pendingVictory: state.pendingVictory || null,
    lastRelicsGained: state.lastRelicsGained,
    gameOver: state.gameOver,
    busy: state.busy
  };
}

function syncOnline() {
  if (net.mode === "host") {
    broadcastToClients({ type: "sync", snapshot: getSnapshot() });
  }
}

function applySnapshot(snap) {
  const wasPath = Boolean(state.pendingPath);
  state.onTitleScreen = false;
  if (typeof hideTitleScreen === "function") hideTitleScreen();
  state.players = snap.players;
  state.fakePlayers = snap.fakePlayers || [];
  state.waveMemory = snap.waveMemory || createWaveMemory();
  state.runMemory = snap.runMemory || createRunMemory();
  state.reputation = snap.reputation || createReputation();
  state.chatLog = snap.chatLog || [];
  state.activePlayerIdx = snap.activePlayerIdx;
  state.wave = snap.wave;
  state.fightsWon = snap.fightsWon || 0;
  state.nodeType = snap.nodeType || "fight";
  state.nodeRisk = snap.nodeRisk || "normal";
  state.isMerchantFight = Boolean(snap.isMerchantFight);
  state.isGunsmithFight = Boolean(snap.isGunsmithFight);
  state.merchantDefeated = Boolean(snap.merchantDefeated);
  state.merchantGrudge = snap.merchantGrudge || {};
  state.gunsmithDefeated = Boolean(snap.gunsmithDefeated);
  state.foughtSuperBoss = Boolean(snap.foughtSuperBoss);
  state.merchantRevived = snap.merchantRevived || 0;
  state.gunsmithRevived = snap.gunsmithRevived || 0;
  state.stageAnomaly = snap.stageAnomaly || "none";
  state.gunsmithGrudge = snap.gunsmithGrudge || {};
  state.merchantParticipants = Array.isArray(snap.merchantParticipants) ? snap.merchantParticipants : null;
  state.merchantSpectators = snap.merchantSpectators || {};
  state.lastEventId = snap.lastEventId || null;
  state.lastRelicEligible = Array.isArray(snap.lastRelicEligible) ? snap.lastRelicEligible : null;
  state.endlessMode = Boolean(snap.endlessMode);
  state.stageMap = snap.stageMap || null;
  state.enemies = snap.enemies;
  state.battleLog = snap.battleLog;
  state.pendingClassPick = snap.pendingClassPick || null;
  state.pendingTape = snap.pendingTape;
  state.pendingAllyPick = snap.pendingAllyPick;
  state.pendingSupportPick = snap.pendingSupportPick || null;
  state.pendingSurrender = snap.pendingSurrender || null;
  state.pendingRelicPick = snap.pendingRelicPick || null;
  state.pendingReward = snap.pendingReward;
  state.pendingPath = snap.pendingPath;
  state.pendingShop = snap.pendingShop;
  state.pendingGunsmith = snap.pendingGunsmith || null;
  state.pendingGunPick = snap.pendingGunPick || null;
  state.pendingCampfire = snap.pendingCampfire;
  state.pendingEvent = snap.pendingEvent;
  state.pendingVictory = snap.pendingVictory || null;
  state.lastRelicsGained = snap.lastRelicsGained || [];
  state.gameOver = snap.gameOver;
  state.busy = snap.busy;

  if (!wasPath && state.pendingPath) {
    state.mapMinimized = false;
    state.mapPeekOpen = false;
  } else if (wasPath && !state.pendingPath) {
    state.mapMinimized = false;
    if (!state.mapPeekOpen && typeof closeMapOverlay === "function") closeMapOverlay();
  }

  els.battleLog.textContent = state.battleLog;
  if (typeof ensureAmbientDialogTimer === "function") ensureAmbientDialogTimer();
  if (typeof renderHistoryLog === "function") renderHistoryLog();
  render();
  syncModalsFromState();
  renderRemoteHovers();
}

function syncModalsFromState() {
  if (net.inLobby) return;

  if (!state.pendingPath && !state.mapPeekOpen && typeof closeMapOverlay === "function") {
    closeMapOverlay();
  } else if (state.mapPeekOpen && state.stageMap && typeof renderMapOverlay === "function") {
    renderMapOverlay();
  }

  if (state.gameOver) {
    showEndModal(state.gameOver.title, state.gameOver.subtitle);
    return;
  }

  if (state.pendingVictory) {
    showVictoryModal();
    return;
  }

  if (state.pendingClassPick) {
    showClassPickModal();
    return;
  }

  if (state.pendingSurrender) {
    showSurrenderModal();
    return;
  }

  if (state.pendingSupportPick) {
    showSupportPickModal();
    return;
  }

  if (state.pendingGunPick) {
    showGunPickModal();
    return;
  }

  if (state.pendingTape) {
    const canPick = net.mode === "solo" || state.pendingTape.playerIdx === net.myPlayerIdx;
    openDuctTapeModal(
      state.players[state.pendingTape.playerIdx],
      state.pendingTape.tapeLevel,
      state.pendingTape.pairIds,
      canPick
    );
    return;
  }

  if (state.pendingAllyPick) {
    const canPick = net.mode === "solo" || state.pendingAllyPick.playerIdx === net.myPlayerIdx;
    openAllyPickModal(
      state.players[state.pendingAllyPick.playerIdx],
      state.pendingAllyPick.cardId,
      state.pendingAllyPick.level,
      canPick
    );
    return;
  }

  if (state.pendingRelicPick) {
    showRelicPickModal();
    return;
  }

  if (state.pendingReward) {
    showRewardModal();
    return;
  }

  if (state.pendingPath) {
    showPathModal();
    return;
  }

  if (state.pendingShop) {
    showShopModal();
    return;
  }

  if (state.pendingGunsmith) {
    showGunsmithModal();
    return;
  }

  if (state.pendingCampfire) {
    showCampfireModal();
    return;
  }

  if (state.pendingEvent) {
    showEventModal();
    return;
  }

  if (state.modalMode && state.modalMode !== "viewer") {
    closeModal();
  }
}

function updateReconnectBtn() {
  if (!els.reconnectBtn) return;
  const saved = getSavedReconnect();
  if (net.mode === "solo" && saved) {
    els.reconnectBtn.textContent = `RECONNECT (${saved.roomCode})`;
    els.reconnectBtn.classList.remove("hidden");
  } else {
    els.reconnectBtn.classList.add("hidden");
  }
}

function destroyNet(keepStatusMsg = false) {
  const prevStatus = keepStatusMsg ? net.statusMsg : "";
  if (net.pingTimer) {
    clearInterval(net.pingTimer);
    net.pingTimer = null;
  }
  if (net.staleTimer) {
    clearInterval(net.staleTimer);
    net.staleTimer = null;
  }
  if (net.ws) {
    const oldWs = net.ws;
    net.ws = null;
    oldWs.onopen = null;
    oldWs.onmessage = null;
    oldWs.onclose = null;
    oldWs.onerror = null;
    try { oldWs.close(); } catch (e) {}
  }
  net.mode = "solo";
  net.roomCode = "";
  net.myPlayerIdx = 0;
  net.clients = [];
  net.lobbyPlayers = [];
  net.reconnectSlots = {};
  net.resumeSave = null;
  net.resumeSlotId = null;
  net.resumeRoster = null;
  net.inLobby = false;
  net.statusMsg = prevStatus;
  net.hoverStates = {};
  net.lastSentHover = "";
  updateReconnectBtn();
}

function startClientKeepalive() {
  if (net.pingTimer) clearInterval(net.pingTimer);
  net.pingTimer = setInterval(() => {
    wsSend({ type: "heartbeat" });
  }, 10000);
}

function startHostMaintenance() {
  if (net.pingTimer) clearInterval(net.pingTimer);
  net.pingTimer = setInterval(() => {
    wsSend({ type: "ping" });
  }, 25000);

  if (net.staleTimer) clearInterval(net.staleTimer);
  net.staleTimer = setInterval(() => {
    const now = Date.now();
    Object.keys(net.reconnectSlots).forEach((tok) => {
      if (now > net.reconnectSlots[tok].expiresAt) {
        delete net.reconnectSlots[tok];
      }
    });
    const staleClients = net.clients.filter((c) => now - c.lastSeen > 32000);
    staleClients.forEach((c) => {
      sendToClient(c.clientId, { type: "joinError", msg: "timed out", _close: true });
      handleHostClientDisconnect(c.clientId);
    });
  }, 8000);
}

function pruneExpiredReconnectSlots() {
  const now = Date.now();
  Object.keys(net.reconnectSlots).forEach((tok) => {
    if (now > net.reconnectSlots[tok].expiresAt) {
      delete net.reconnectSlots[tok];
    }
  });
}

function buildLobbyPayload() {
  if (net.resumeSave && net.resumeRoster) {
    return {
      type: "lobby",
      roomCode: net.roomCode,
      isResume: true,
      wave: net.resumeSave.wave || 1,
      roster: net.resumeRoster.map((r) => ({
        playerIdx: r.playerIdx,
        name: r.name,
        isHost: r.isHost,
        present: r.present,
        kicked: r.kicked
      })),
      players: net.resumeRoster
        .filter((r) => r.present && !r.kicked)
        .map((r) => ({ name: r.name, isHost: r.isHost }))
    };
  }
  return {
    type: "lobby",
    roomCode: net.roomCode,
    isResume: false,
    players: net.lobbyPlayers
  };
}

function handleHostClientDisconnect(clientId) {
  const idx = net.clients.findIndex((c) => c.clientId === clientId);
  if (idx === -1) return;
  const dropped = net.clients[idx];
  net.clients.splice(idx, 1);
  delete net.hoverStates[dropped.playerIdx];
  broadcastToClients({ type: "hover", playerIdx: dropped.playerIdx, hover: null });

  if (net.inLobby) {
    if (net.resumeSave && net.resumeRoster) {
      const slot = net.resumeRoster.find((r) => r.playerIdx === dropped.playerIdx);
      if (slot) {
        slot.present = false;
        slot.clientId = null;
      }
      broadcastToClients(buildLobbyPayload());
      showOnlineModal();
      return;
    }

    net.lobbyPlayers = net.lobbyPlayers.filter((lp) => lp.clientId !== clientId);
    net.clients.forEach((c, i) => {
      c.playerIdx = i + 1;
    });
    if (dropped.token) {
      net.reconnectSlots[dropped.token] = {
        inLobby: true,
        name: dropped.name,
        expiresAt: Date.now() + RECONNECT_MS
      };
    }
    broadcastToClients(buildLobbyPayload());
    showOnlineModal();
    return;
  }

  const p = state.players[dropped.playerIdx];
  if (!p) return;

  p.disconnected = true;
  if (dropped.token) {
    net.reconnectSlots[dropped.token] = {
      inLobby: false,
      playerIdx: dropped.playerIdx,
      name: p.name,
      wave: state.wave,
      expiresAt: Date.now() + RECONNECT_MS
    };
  }

  state.enemies.forEach((e) => {
    if (e.hp > 0) rollEnemyMoves(e);
  });

  log(`${p.name} left the room (can reconnect for 5m)`);

  unblockDisconnectedPlayer(dropped.playerIdx);
}

function unblockDisconnectedPlayer(playerIdx) {
  if (state.pendingClassPick) {
    checkClassPickComplete();
    return;
  }
  if (state.pendingSurrender) {
    checkSurrenderComplete();
    return;
  }
  if (state.pendingPath) {
    checkPathVoteComplete();
    return;
  }
  if (state.pendingShop) {
    checkShopComplete();
    return;
  }
  if (state.pendingGunsmith) {
    checkGunsmithComplete();
    return;
  }
  if (state.pendingCampfire) {
    checkCampfireComplete();
    return;
  }
  if (state.pendingEvent) {
    checkEventComplete();
    return;
  }

  if (livingPlayers().length === 0) {
    syncOnline();
    render();
    return;
  }

  if ((state.isMerchantFight || state.isGunsmithFight) && typeof battlePlayers === "function" && battlePlayers().length === 0) {
    if (typeof endMerchantFightToMap === "function") endMerchantFightToMap("merchant fighters disconnected - brawl ended!");
    return;
  }

  if (state.pendingSupportPick && state.pendingSupportPick.playerIdx === playerIdx) {
    state.pendingSupportPick = null;
  }

  if (state.pendingGunPick && state.pendingGunPick.playerIdx === playerIdx) {
    state.pendingGunPick = null;
  }

  if (state.pendingTape && state.pendingTape.playerIdx === playerIdx) {
    state.pendingTape = null;
  }

  if (state.pendingAllyPick && state.pendingAllyPick.playerIdx === playerIdx) {
    state.pendingAllyPick = null;
  }

  if (state.pendingRelicPick) {
    if (state.pendingRelicPick.shared) {
      if (state.pendingRelicPick.picks) delete state.pendingRelicPick.picks[playerIdx];
      if (state.pendingRelicPick.confirmed) delete state.pendingRelicPick.confirmed[playerIdx];
      checkSharedRelicComplete();
      return;
    }
    if (state.pendingRelicPick.playerIdx === playerIdx) {
      startRelicQueue(playerIdx + 1, state.pendingRelicPick.isBoss, Boolean(state.pendingRelicPick.isMerchant));
      return;
    }
  }

  if (state.pendingReward) {
    if (state.pendingReward.shared) {
      if (state.pendingReward.picks) delete state.pendingReward.picks[playerIdx];
      if (state.pendingReward.confirmed) delete state.pendingReward.confirmed[playerIdx];
      checkSharedRewardComplete();
      return;
    }
    if (state.pendingReward.playerIdx === playerIdx) {
      advanceRewardTurn();
      return;
    }
  }

  if (state.activePlayerIdx === playerIdx) {
    advanceTurn();
    return;
  }

  syncOnline();
  render();
}

function hostOnlineRoom(playerName, resumePayload = null, resumeSlotId = null) {
  if (!RELAY_URL || RELAY_URL.includes("YOUR-SUBDOMAIN")) {
    net.statusMsg = "set RELAY_URL in net.js to your Cloudflare Worker URL first";
    showOnlineModal();
    return;
  }

  let cleanHost = (playerName || "").trim().slice(0, 14);
  if (resumePayload && resumePayload.snapshot && resumePayload.snapshot.players[0]) {
    const savedHostName = resumePayload.snapshot.players[0].name;
    const forced = typeof getForcedUsername === "function" ? getForcedUsername() : null;
    if (forced && forced.toLowerCase() !== savedHostName.toLowerCase()) {
      net.statusMsg = `this saved co-op run belongs to host "${savedHostName}" (logged in as "${forced}")`;
      showOnlineModal();
      return;
    }
    cleanHost = savedHostName;
  }

  if (!cleanHost) {
    net.statusMsg = "enter a name first";
    showOnlineModal();
    return;
  }

  destroyNet();
  net.myName = cleanHost;
  net.roomCode = makeRoomCode();
  net.mode = "host";
  net.myPlayerIdx = 0;
  net.inLobby = true;
  net.statusMsg = "opening room...";

  if (resumePayload && resumePayload.snapshot && Array.isArray(resumePayload.snapshot.players)) {
    net.resumeSave = JSON.parse(JSON.stringify(resumePayload));
    net.resumeSlotId = resumeSlotId || null;
    net.resumeRoster = net.resumeSave.snapshot.players.map((pl, idx) => ({
      playerIdx: idx,
      name: pl.name,
      isHost: idx === 0,
      present: idx === 0,
      kicked: idx !== 0 && Boolean(pl.disconnected),
      clientId: idx === 0 ? "host" : null,
      token: idx === 0 ? MY_CLIENT_TOKEN : null
    }));
    net.lobbyPlayers = [{ name: net.myName, isHost: true, clientId: "host", token: MY_CLIENT_TOKEN }];
  } else {
    net.resumeSave = null;
    net.resumeSlotId = null;
    net.resumeRoster = null;
    net.lobbyPlayers = [{ name: net.myName, isHost: true, clientId: "host", token: MY_CLIENT_TOKEN }];
  }

  showOnlineModal();

  const wsUrl = `${getRelayWsBase()}/room/${net.roomCode}?role=host`;
  const ws = new WebSocket(wsUrl);
  net.ws = ws;

  ws.onopen = () => {
    net.statusMsg = "";
    startHostMaintenance();
    showOnlineModal();
  };

  ws.onmessage = (evt) => {
    let data;
    try {
      data = JSON.parse(evt.data);
    } catch (e) {
      return;
    }
    if (!data || !data.type) return;

    const existingClient = data._from ? net.clients.find((c) => c.clientId === data._from) : null;
    if (existingClient) {
      existingClient.lastSeen = Date.now();
    }

    if (data.type === "heartbeat") return;

    if (data.type === "leaving") {
      if (data._from) handleHostClientDisconnect(data._from);
      return;
    }

    if (data.type === "join") {
      const cid = data._from;
      if (!cid) return;
      pruneExpiredReconnectSlots();

      const tok = data.token || "";
      const cleanName = (data.name || "").trim().slice(0, 14);
      if (!cleanName) {
        sendToClient(cid, { type: "joinError", msg: "enter a name first", _close: true });
        return;
      }

      if (tok) {
        const activeDup = net.clients.find((c) => c.token === tok);
        if (activeDup) {
          const oldCid = activeDup.clientId;
          activeDup.clientId = cid;
          activeDup.lastSeen = Date.now();
          sendToClient(oldCid, { type: "replaced", _close: true });

          if (net.inLobby) {
            if (net.resumeSave && net.resumeRoster) {
              const rSlot = net.resumeRoster.find((r) => r.playerIdx === activeDup.playerIdx);
              if (rSlot) rSlot.clientId = cid;
            } else {
              const lp = net.lobbyPlayers.find((item) => item.clientId === oldCid);
              if (lp) lp.clientId = cid;
            }
            broadcastToClients(buildLobbyPayload());
            showOnlineModal();
          } else {
            sendToClient(cid, {
              type: "start",
              playerIdx: activeDup.playerIdx,
              snapshot: getSnapshot()
            });
          }
          return;
        }
      }

      if (net.inLobby && net.resumeSave && net.resumeRoster) {
        const matchSlot = net.resumeRoster.find(
          (r) => r.name.toLowerCase() === cleanName.toLowerCase()
        );
        if (!matchSlot) {
          sendToClient(cid, {
            type: "joinError",
            msg: "cannot join: this saved run has already started (no new players allowed)",
            _close: true
          });
          return;
        }
        if (matchSlot.isHost) {
          sendToClient(cid, {
            type: "joinError",
            msg: `name "${matchSlot.name}" belongs to the host!`,
            _close: true
          });
          return;
        }
        if (matchSlot.kicked) {
          sendToClient(cid, {
            type: "joinError",
            msg: "you were kicked from this saved run by the host",
            _close: true
          });
          return;
        }
        if (matchSlot.present) {
          sendToClient(cid, {
            type: "joinError",
            msg: `player "${matchSlot.name}" is already in this lobby!`,
            _close: true
          });
          return;
        }

        matchSlot.present = true;
        matchSlot.clientId = cid;
        matchSlot.token = tok;
        net.clients.push({
          clientId: cid,
          playerIdx: matchSlot.playerIdx,
          name: matchSlot.name,
          token: tok,
          lastSeen: Date.now()
        });
        broadcastToClients(buildLobbyPayload());
        playSfx("heal", false);
        showOnlineModal();
        return;
      }

      const savedSlot = tok ? net.reconnectSlots[tok] : null;
      if (savedSlot) {
        delete net.reconnectSlots[tok];

        if (!net.inLobby && !savedSlot.inLobby && typeof savedSlot.playerIdx === "number") {
          const p = state.players[savedSlot.playerIdx];
          if (p) {
            p.disconnected = false;
            if (savedSlot.wave !== state.wave) {
              if (p.hp <= 0) p.hp = Math.ceil(p.maxHp * 0.5);
              p.block = 0;
              p.fightMaxEnergyBonus = 0;
              p.nextTurnEnergyPenalty = 0;
              p.nextTurnEnergyBonus = 0;
              p.energy = getEffectiveMaxEnergy(p);
              p.snatchUsesThisFight = 0;
              p.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 };
              p.drawPile = shuffle(p.masterDeck.map((c) => makeCard(c.id, c.level)));
              p.discardPile = [];
              p.hand = p.hasGun ? [makeCard("gun", 1)] : [];
              drawCards(p, Math.max(0, getDrawTarget(p) - p.hand.length));
            }
            net.clients.push({
              clientId: cid,
              playerIdx: savedSlot.playerIdx,
              name: p.name,
              token: tok,
              lastSeen: Date.now()
            });
            state.enemies.forEach((e) => {
              if (e.hp > 0) rollEnemyMoves(e);
            });
            log(`${p.name} reconnected!`);
            playSfx("heal");
            sendToClient(cid, {
              type: "start",
              playerIdx: savedSlot.playerIdx,
              snapshot: getSnapshot()
            });
            syncOnline();
            render();
            return;
          }
        }
      }

      if (data.reconnect && !net.inLobby) {
        sendToClient(cid, { type: "joinError", msg: "reconnect window expired (5 mins)", _close: true });
        return;
      }

      if (!net.inLobby || net.lobbyPlayers.length >= MAX_ROOM_PLAYERS) {
        sendToClient(cid, { type: "joinError", msg: "room is full or already started (no new players allowed)", _close: true });
        return;
      }

      const duplicate = net.lobbyPlayers.some(
        (lp) => lp.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (duplicate) {
        sendToClient(cid, { type: "joinError", msg: `name "${cleanName}" is already taken! pick another`, _close: true });
        return;
      }

      const pIdx = net.lobbyPlayers.length;
      net.clients.push({
        clientId: cid,
        playerIdx: pIdx,
        name: cleanName,
        token: tok,
        lastSeen: Date.now()
      });
      net.lobbyPlayers.push({ name: cleanName, isHost: false, clientId: cid, token: tok });
      broadcastToClients(buildLobbyPayload());
      playSfx("heal", false);
      showOnlineModal();
      return;
    }

    if (data.type === "hover") {
      if (!existingClient) return;
      if (data.hover) {
        net.hoverStates[existingClient.playerIdx] = data.hover;
      } else {
        delete net.hoverStates[existingClient.playerIdx];
      }
      broadcastToClients({
        type: "hover",
        playerIdx: existingClient.playerIdx,
        hover: data.hover || null
      });
      renderRemoteHovers();
      return;
    }

    if (data.type === "hoverReact") {
      if (!existingClient) return;
      if (typeof handleRemoteHoverReact === "function") {
        handleRemoteHoverReact(existingClient.playerIdx, data);
      }
      return;
    }

    if (data.type === "pingMarker") {
      if (!existingClient) return;
      const payload = {
        type: "pingMarker",
        playerIdx: existingClient.playerIdx,
        playerName: existingClient.name,
        scope: data.scope || "game",
        rx: Math.max(0, Math.min(1, Number(data.rx) || 0.5)),
        ry: Math.max(0, Math.min(1, Number(data.ry) || 0.5))
      };
      broadcastToClients(payload);
      if (typeof renderPingMarker === "function") renderPingMarker(payload);
      return;
    }

    if (data.type === "action") {
      if (!existingClient) return;
      handleOnlineClientAction(existingClient.playerIdx, data);
      return;
    }

    if (data.type === "clientLeft") {
      if (data._from) handleHostClientDisconnect(data._from);
    }
  };

  ws.onerror = () => {
    net.statusMsg = "could not connect to relay worker";
    destroyNet(true);
    showOnlineModal();
  };

  ws.onclose = () => {
    if (net.mode === "host") {
      net.statusMsg = "room connection closed";
      destroyNet(true);
      showOnlineModal();
    }
  };
}

function hostResumeSaveRoom(payload, slotId = null) {
  if (!payload || !payload.snapshot || !Array.isArray(payload.snapshot.players)) return;
  const hostName = payload.snapshot.players[0] ? payload.snapshot.players[0].name : net.myName;
  hostOnlineRoom(hostName, payload, slotId);
}

function kickResumePlayer(playerIdx) {
  if (net.mode !== "host" || !net.resumeRoster) return;
  const slot = net.resumeRoster.find((r) => r.playerIdx === playerIdx);
  if (!slot || slot.isHost) return;
  slot.kicked = true;
  slot.present = false;
  if (slot.clientId) {
    const cid = slot.clientId;
    slot.clientId = null;
    net.clients = net.clients.filter((c) => c.clientId !== cid);
    sendToClient(cid, { type: "joinError", msg: "you were kicked from this saved run by the host", _close: true });
  }
  playSfx("yeet", false);
  broadcastToClients(buildLobbyPayload());
  showOnlineModal();
}

function unkickResumePlayer(playerIdx) {
  if (net.mode !== "host" || !net.resumeRoster) return;
  const slot = net.resumeRoster.find((r) => r.playerIdx === playerIdx);
  if (!slot || slot.isHost) return;
  slot.kicked = false;
  playSfx("card", false);
  broadcastToClients(buildLobbyPayload());
  showOnlineModal();
}

function kickActivePlayer(playerIdx) {
  if (net.mode !== "host" || net.inLobby || playerIdx === 0) return;
  const p = state.players[playerIdx];
  if (!p || p.disconnected) return;
  const client = net.clients.find((c) => c.playerIdx === playerIdx);
  if (client) {
    net.clients = net.clients.filter((c) => c.playerIdx !== playerIdx);
    delete net.hoverStates[playerIdx];
    broadcastToClients({ type: "hover", playerIdx, hover: null });
    sendToClient(client.clientId, { type: "joinError", msg: "you were kicked by the host", _close: true });
  }
  p.disconnected = true;
  state.enemies.forEach((e) => {
    if (e.hp > 0) rollEnemyMoves(e);
  });
  log(`${p.name} was kicked by the host`);
  unblockDisconnectedPlayer(playerIdx);
  if (state.modalMode === "viewer") showOnlineModal();
}

function joinOnlineRoom(playerName, rawCode, isReconnect = false) {
  if (!RELAY_URL || RELAY_URL.includes("YOUR-SUBDOMAIN")) {
    net.statusMsg = "set RELAY_URL in net.js to your Cloudflare Worker URL first";
    showOnlineModal();
    return;
  }

  const cleanName = (playerName || "").trim().slice(0, 14);
  if (!cleanName) {
    net.statusMsg = "enter a name first";
    showOnlineModal();
    return;
  }

  const code = (rawCode || "").trim().toUpperCase();
  if (code.length < 4) {
    net.statusMsg = "enter the 5-letter room code";
    showOnlineModal();
    return;
  }

  destroyNet();
  net.myName = cleanName;
  net.roomCode = code;
  net.mode = "client";
  net.inLobby = true;
  net.statusMsg = isReconnect ? `reconnecting to ${code}...` : `connecting to ${code}...`;
  showOnlineModal();

  const wsUrl = `${getRelayWsBase()}/room/${code}?role=client`;
  const ws = new WebSocket(wsUrl);
  net.ws = ws;

  ws.onopen = () => {
    startClientKeepalive();
    wsSend({
      type: "join",
      name: net.myName,
      token: MY_CLIENT_TOKEN,
      reconnect: isReconnect
    });
  };

  ws.onmessage = (evt) => {
    let data;
    try {
      data = JSON.parse(evt.data);
    } catch (e) {
      return;
    }
    if (!data || !data.type) return;

    if (data.type === "replaced") {
      net.statusMsg = "connected on another tab";
      destroyNet(true);
      startRunWithNames(["P1"]);
      return;
    }

    if (data.type === "joinError") {
      if (
        data.msg === "room not found" ||
        data.msg === "reconnect window expired (5 mins)"
      ) {
        clearReconnectInfo();
      }
      net.statusMsg = data.msg;
      destroyNet(true);
      showOnlineModal();
      return;
    }

    if (data.type === "hostLeft") {
      clearReconnectInfo();
      net.statusMsg = "host closed the room";
      destroyNet(true);
      showOnlineModal();
      return;
    }

    if (data.type === "lobby") {
      net.roomCode = data.roomCode;
      net.lobbyPlayers = data.players || [];
      net.resumeRoster = data.isResume ? (data.roster || []) : null;
      net.resumeSave = data.isResume ? { wave: data.wave || 1 } : null;
      net.statusMsg = "";
      saveReconnectInfo(net.roomCode, net.myName);
      showOnlineModal();
      return;
    }

    if (data.type === "start") {
      net.myPlayerIdx = data.playerIdx;
      net.inLobby = false;
      net.resumeSave = null;
      net.resumeRoster = null;
      net.hoverStates = {};
      saveReconnectInfo(net.roomCode, net.myName);
      closeModal();
      applySnapshot(data.snapshot);
      return;
    }

    if (data.type === "sync") {
      applySnapshot(data.snapshot);
      return;
    }

    if (data.type === "hover") {
      if (data.playerIdx === net.myPlayerIdx) return;
      if (data.hover) {
        net.hoverStates[data.playerIdx] = data.hover;
      } else {
        delete net.hoverStates[data.playerIdx];
      }
      renderRemoteHovers();
      return;
    }

    if (data.type === "enemyDialogs") {
      if (typeof applyRemoteEnemyDialogs === "function") {
        applyRemoteEnemyDialogs(data);
      }
      return;
    }

    if (data.type === "pingMarker") {
      if (data.playerIdx === net.myPlayerIdx) return;
      if (typeof renderPingMarker === "function") renderPingMarker(data);
      return;
    }

    if (data.type === "banner") {
      showBanner(data.text, data.bannerType, false);
      return;
    }

    if (data.type === "sfx") {
      playSfx(data.name, false);
      return;
    }

    if (data.type === "fx") {
      triggerScreenFx(data.fxClass, data.shakeType, false);
      return;
    }

    if (data.type === "float") {
      spawnFloatText(data.text, data.styleClass, false, data.anchor || null);
    }
  };

  ws.onerror = () => {
    net.statusMsg = "connection failed";
    destroyNet(true);
    showOnlineModal();
  };

  ws.onclose = () => {
    if (net.mode === "client") {
      net.statusMsg = "disconnected from room";
      destroyNet(true);
      showOnlineModal();
    }
  };
}

function reconnectOnlineRoom() {
  const saved = getSavedReconnect();
  if (!saved) {
    updateReconnectBtn();
    showOnlineModal();
    return;
  }
  joinOnlineRoom(saved.name, saved.roomCode, true);
}

function sendClientAction(payload) {
  if (net.mode === "client") {
    wsSend({ type: "action", ...payload });
  }
}

function handleOnlineClientAction(playerIdx, data) {
  if (data.action === "pickClass") {
    applyClassChoice(playerIdx, data.classId);
    return;
  }

  if (data.action === "voteSurrender") {
    applySurrenderVote(playerIdx, data.vote);
    return;
  }

  if (data.action === "pickSupportTarget") {
    if (state.pendingSupportPick && state.pendingSupportPick.playerIdx === playerIdx) {
      applySupportTarget(playerIdx, data.side, data.targetIdx);
    }
    return;
  }

  if (data.action === "cancelSupportPick") {
    if (state.pendingSupportPick && state.pendingSupportPick.playerIdx === playerIdx) {
      cancelSupportPick(playerIdx);
    }
    return;
  }

  if (data.action === "pickTape") {
    if (state.pendingTape && state.pendingTape.playerIdx === playerIdx) {
      applyDuctTapeChoice(playerIdx, data.cardId);
    }
    return;
  }

  if (data.action === "pickAlly") {
    if (state.pendingAllyPick && state.pendingAllyPick.playerIdx === playerIdx) {
      applyAllyPick(playerIdx, data.targetPlayerIdx);
    }
    return;
  }

  if (data.action === "pickRelic") {
    if (state.pendingRelicPick && state.pendingRelicPick.playerIdx === playerIdx) {
      applyRelicChoice(playerIdx, data.relicId);
    }
    return;
  }

  if (data.action === "pickReward") {
    if (state.pendingReward && state.pendingReward.playerIdx === playerIdx) {
      applyRewardChoice(playerIdx, data.cardId);
    }
    return;
  }

  if (data.action === "skipReward") {
    if (state.pendingReward && state.pendingReward.playerIdx === playerIdx) {
      healPlayer(state.players[playerIdx], 5);
      advanceRewardTurn();
    }
    return;
  }

  if (data.action === "votePath") {
    applyPathVote(playerIdx, data.choiceIdx);
    return;
  }

  if (data.action === "confirmPath") {
    applyPathConfirm(playerIdx);
    return;
  }

  if (data.action === "confirmSurrender") {
    applySurrenderConfirm(playerIdx);
    return;
  }

  if (data.action === "pickRelicSlot") {
    applySharedRelicPick(playerIdx, data.slot);
    return;
  }

  if (data.action === "confirmRelic") {
    applySharedRelicConfirm(playerIdx);
    return;
  }

  if (data.action === "pickRewardSlot") {
    applySharedRewardPick(playerIdx, data.slot);
    return;
  }

  if (data.action === "confirmReward") {
    applySharedRewardConfirm(playerIdx);
    return;
  }

  if (data.action === "gunsmithBuy") {
    applyGunsmithUpgrade(playerIdx, data.gunIdx, data.upgradeId);
    return;
  }

  if (data.action === "gunsmithLeave") {
    applyGunsmithLeave(playerIdx);
    return;
  }

  if (data.action === "gunsmithFight") {
    if (typeof applyGunsmithFight === "function") applyGunsmithFight(playerIdx);
    return;
  }

  if (data.action === "blackMagicRevive") {
    if (typeof applyBlackMagicRevive === "function") applyBlackMagicRevive(playerIdx, data.target, false);
    return;
  }

  if (data.action === "pickGunTarget") {
    applyGunAmmoPick(playerIdx, data.gunIdx);
    return;
  }

  if (data.action === "cancelGunPick") {
    if (typeof cancelGunAmmoPick === "function") cancelGunAmmoPick(playerIdx);
    return;
  }

  if (data.action === "shopBuyCard") {
    applyShopBuyCard(playerIdx, data.slotIdx);
    return;
  }

  if (data.action === "shopBuyRelic") {
    applyShopBuyRelic(playerIdx, data.slotIdx);
    return;
  }

  if (data.action === "shopHeal") {
    applyShopHeal(playerIdx);
    return;
  }

  if (data.action === "shopMaxHp") {
    applyShopMaxHp(playerIdx);
    return;
  }

  if (data.action === "shopRemoveCard") {
    applyShopRemoveCard(playerIdx, data.deckIdx);
    return;
  }

  if (data.action === "shopUpgradeCard") {
    applyShopUpgradeCard(playerIdx, data.deckIdx);
    return;
  }

  if (data.action === "shopLeave") {
    applyShopLeave(playerIdx);
    return;
  }

  if (data.action === "shopFightMerchant") {
    applyShopFightMerchant(playerIdx);
    return;
  }

  if (data.action === "merchantJoin") {
    if (typeof applyMerchantJoin === "function") applyMerchantJoin(playerIdx);
    return;
  }

  if (data.action === "merchantSpectate") {
    if (typeof applyMerchantSpectate === "function") applyMerchantSpectate(playerIdx);
    return;
  }

  if (data.action === "merchantEscape") {
    if (typeof applyMerchantEscape === "function") applyMerchantEscape(playerIdx, data.method);
    return;
  }

  if (data.action === "playerSay") {
    if (typeof applyPlayerSay === "function") applyPlayerSay(playerIdx, data.mode, data.presetIdx !== undefined ? data.presetIdx : -1);
    return;
  }

  if (data.action === "campfireAction") {
    applyCampfireAction(playerIdx, data.choice, data.targetIdx);
    return;
  }

  if (data.action === "eventChoice") {
    applyEventChoice(playerIdx, data.choiceId);
    return;
  }

  if (data.action === "eventContinue") {
    applyEventContinue(playerIdx);
    return;
  }

  if (state.busy || state.activePlayerIdx !== playerIdx) return;

  if (typeof data.targetEnemyIdx === "number") {
    state.targetEnemyIdx = data.targetEnemyIdx;
  }

  if (data.action === "playCard") {
    executePlayCard(playerIdx, data.handIndex, data.targetEnemyIdx);
  } else if (data.action === "throwGun") {
    executeThrowGun(playerIdx, data.handIndex, data.targetEnemyIdx);
  } else if (data.action === "endTurn") {
    finishPlayerTurn(false);
  }
}

function startOnlineRunFromHost() {
  if (net.mode !== "host") return;
  net.inLobby = false;
  net.hoverStates = {};
  net.reconnectSlots = {};
  net.resumeSave = null;
  net.resumeRoster = null;
  const names = net.lobbyPlayers.map((lp) => lp.name);
  startRunWithNames(names);

  const snap = getSnapshot();
  net.clients.forEach((c) => {
    sendToClient(c.clientId, {
      type: "start",
      playerIdx: c.playerIdx,
      snapshot: snap
    });
  });
}

function startResumedRunFromHost() {
  if (net.mode !== "host" || !net.resumeSave || !net.resumeRoster) return;
  const allReady = net.resumeRoster.every((r) => r.kicked || r.present);
  if (!allReady) return;

  const payload = net.resumeSave;
  const roster = net.resumeRoster;
  const slotId = net.resumeSlotId;

  net.inLobby = false;
  net.hoverStates = {};
  net.reconnectSlots = {};
  net.resumeSave = null;
  net.resumeRoster = null;
  net.resumeSlotId = null;

  runGen += 1;
  if (payload.uidCounter && payload.uidCounter > uidCounter) {
    uidCounter = payload.uidCounter;
  }
  if (slotId && typeof accountState !== "undefined") {
    accountState.activeSlot = slotId;
  }

  const snap = JSON.parse(JSON.stringify(payload.snapshot));
  snap.busy = false;
  snap.gameOver = null;
  roster.forEach((r) => {
    if (snap.players[r.playerIdx]) {
      snap.players[r.playerIdx].disconnected = Boolean(r.kicked);
    }
  });

  closeModal();
  applySnapshot(snap);

  const kickedIdxs = roster.filter((r) => r.kicked).map((r) => r.playerIdx);
  kickedIdxs.forEach((idx) => unblockDisconnectedPlayer(idx));

  state.enemies.forEach((e) => {
    if (e.hp > 0) rollEnemyMoves(e);
  });

  log(`resumed co-op save (wave ${state.wave})!`);
  const finalSnap = getSnapshot();
  net.clients.forEach((c) => {
    sendToClient(c.clientId, {
      type: "start",
      playerIdx: c.playerIdx,
      snapshot: finalSnap
    });
  });
  if (typeof autoSaveRun === "function") autoSaveRun(true);
}

function returnToLobby() {
  if (net.mode !== "host") return;
  emitHover(null);
  net.hoverStates = {};
  net.reconnectSlots = {};
  net.resumeSave = null;
  net.resumeRoster = null;
  state.busy = true;
  state.pendingClassPick = null;
  state.pendingTape = null;
  state.pendingAllyPick = null;
  state.pendingRelicPick = null;
  state.pendingReward = null;
  state.pendingPath = null;
  state.pendingShop = null;
  state.pendingGunsmith = null;
  state.pendingGunPick = null;
  state.pendingCampfire = null;
  state.pendingEvent = null;
  state.pendingSupportPick = null;
  state.pendingSurrender = null;
  state.pendingVictory = null;
  state.isMerchantFight = false;
  state.isGunsmithFight = false;
  state.merchantParticipants = null;
  state.merchantSpectators = {};
  state.lastRelicEligible = null;
  state.nodeRisk = "normal";
  state.gameOver = null;
  log("host returned to lobby (waiting to start...)");
  syncOnline();
  showBanner("BACK TO LOBBY", "banner-click");

  net.inLobby = true;
  net.clients.forEach((c, i) => {
    c.playerIdx = i + 1;
  });
  net.lobbyPlayers = [
    { name: net.myName, isHost: true, clientId: "host", token: MY_CLIENT_TOKEN },
    ...net.clients.map((c) => ({ name: c.name, isHost: false, clientId: c.clientId, token: c.token }))
  ];
  broadcastToClients(buildLobbyPayload());
  showOnlineModal();
}

function showOnlineModal() {
  state.modalMode = "viewer";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  if (net.mode !== "solo" && !net.inLobby) {
    if (
      net.mode === "client" &&
      state.busy &&
      state.battleLog === "host returned to lobby (waiting to start...)"
    ) {
      els.modalTitle.textContent = `room ${net.roomCode}`;
      els.modalSubtitle.textContent = "host is restarting - waiting for host to start...";

      const list = document.createElement("div");
      list.className = "lobby-list";
      net.lobbyPlayers.forEach((lp) => {
        const pill = document.createElement("div");
        pill.className = "lobby-player-pill";
        pill.textContent = `${lp.name}${lp.isHost ? " (host)" : ""}`;
        list.appendChild(pill);
      });
      els.modalCustom.appendChild(list);

      const leaveBtn = document.createElement("button");
      leaveBtn.className = "modal-btn modal-btn-red";
      leaveBtn.textContent = "leave room (back to solo)";
      leaveBtn.onclick = () => {
        saveReconnectInfo(net.roomCode, net.myName);
        wsSend({ type: "leaving" });
        destroyNet();
        startRunWithNames(["P1"]);
      };
      els.modalActions.appendChild(leaveBtn);

      els.modalOverlay.classList.remove("hidden");
      return;
    }

    els.modalTitle.textContent = `online room: ${net.roomCode}`;
    els.modalSubtitle.textContent =
      net.mode === "host" ? "you are hosting this game (no new players can join)" : "connected to host";

    const list = document.createElement("div");
    list.className = "lobby-list";
    state.players.forEach((p, idx) => {
      const pill = document.createElement("div");
      pill.className = "lobby-player-pill";
      const dcTag = p.disconnected ? " (dc/kicked)" : "";
      pill.textContent = `${p.name}${idx === net.myPlayerIdx ? " (you)" : ""}${dcTag}`;
      if (net.mode === "host" && idx > 0 && !p.disconnected) {
        const kBtn = document.createElement("button");
        kBtn.className = "dev-mini-btn dev-btn-red";
        kBtn.style.marginLeft = "6px";
        kBtn.style.height = "22px";
        kBtn.textContent = "Kick";
        kBtn.onclick = () => kickActivePlayer(idx);
        pill.appendChild(kBtn);
      }
      list.appendChild(pill);
    });
    els.modalCustom.appendChild(list);

    if (net.mode === "host") {
      const lobbyBtn = document.createElement("button");
      lobbyBtn.className = "modal-btn modal-btn-green";
      lobbyBtn.textContent = "restart / back to lobby (invite more)";
      lobbyBtn.onclick = returnToLobby;
      els.modalActions.appendChild(lobbyBtn);
    }

    const leaveBtn = document.createElement("button");
    leaveBtn.className = "modal-btn modal-btn-red";
    leaveBtn.textContent = "leave room (back to solo)";
    leaveBtn.onclick = () => {
      if (net.mode === "client") {
        saveReconnectInfo(net.roomCode, net.myName);
        wsSend({ type: "leaving" });
      }
      destroyNet();
      startRunWithNames(["P1"]);
    };
    els.modalActions.appendChild(leaveBtn);

    const closeBtn = document.createElement("button");
    closeBtn.className = "modal-btn";
    closeBtn.textContent = "close";
    closeBtn.onclick = closeModal;
    els.modalActions.appendChild(closeBtn);

    els.modalOverlay.classList.remove("hidden");
    return;
  }

  if (net.inLobby && net.mode === "host" && net.resumeSave && net.resumeRoster) {
    els.modalTitle.textContent = `resuming saved co-op (wave ${net.resumeSave.wave || 1})`;
    els.modalSubtitle.textContent = "all non-kicked saved players with exact names must join (no new players allowed):";

    const codeBox = document.createElement("div");
    codeBox.className = "lobby-code-box";
    codeBox.textContent = net.roomCode;
    els.modalCustom.appendChild(codeBox);

    const copyBtn = document.createElement("button");
    copyBtn.className = "modal-btn";
    copyBtn.textContent = "copy join code";
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(net.roomCode);
      copyBtn.textContent = "copied!";
      setTimeout(() => { copyBtn.textContent = "copy join code"; }, 1200);
    };
    els.modalCustom.appendChild(copyBtn);

    const rosterDiv = document.createElement("div");
    rosterDiv.className = "resume-roster";
    const missingNames = [];

    net.resumeRoster.forEach((r) => {
      const row = document.createElement("div");
      row.className = `resume-row ${r.kicked ? "is-kicked" : r.present ? "is-present" : "is-waiting"}`;

      const info = document.createElement("div");
      info.className = "resume-row-info";
      const badge = document.createElement("span");
      badge.className = "resume-state-badge";
      badge.textContent = r.isHost ? "HOST" : r.kicked ? "KICKED" : r.present ? "READY" : "WAITING...";
      const nm = document.createElement("span");
      nm.textContent = r.name;
      info.appendChild(badge);
      info.appendChild(nm);
      row.appendChild(info);

      if (!r.isHost) {
        if (!r.kicked && !r.present) missingNames.push(r.name);
        const btn = document.createElement("button");
        btn.className = `dev-mini-btn ${r.kicked ? "dev-btn-blue" : "dev-btn-red"}`;
        btn.textContent = r.kicked ? "Allow Back" : "Kick";
        btn.onclick = () => {
          if (r.kicked) unkickResumePlayer(r.playerIdx);
          else kickResumePlayer(r.playerIdx);
        };
        row.appendChild(btn);
      }
      rosterDiv.appendChild(row);
    });
    els.modalCustom.appendChild(rosterDiv);

    if (net.statusMsg) {
      const st = document.createElement("div");
      st.className = "lobby-status";
      st.textContent = net.statusMsg;
      els.modalCustom.appendChild(st);
    }

    const startBtn = document.createElement("button");
    startBtn.className = "modal-btn modal-btn-green";
    startBtn.disabled = missingNames.length > 0;
    startBtn.textContent =
      missingNames.length > 0
        ? `waiting for: ${missingNames.join(", ")}`
        : `resume saved run (wave ${net.resumeSave.wave || 1})`;
    startBtn.onclick = startResumedRunFromHost;
    els.modalActions.appendChild(startBtn);

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "modal-btn modal-btn-red";
    cancelBtn.textContent = "close room";
    cancelBtn.onclick = () => {
      destroyNet();
      closeModal();
      if (state.onTitleScreen && typeof showTitleScreen === "function") showTitleScreen();
      else render();
    };
    els.modalActions.appendChild(cancelBtn);

    els.modalOverlay.classList.remove("hidden");
    return;
  }

  if (net.inLobby && net.mode === "host") {
    els.modalTitle.textContent = "hosting online room";
    els.modalSubtitle.textContent = `send this join code to your friends (up to ${MAX_ROOM_PLAYERS} players):`;

    const codeBox = document.createElement("div");
    codeBox.className = "lobby-code-box";
    codeBox.textContent = net.roomCode;
    els.modalCustom.appendChild(codeBox);

    const copyBtn = document.createElement("button");
    copyBtn.className = "modal-btn";
    copyBtn.textContent = "copy join code";
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(net.roomCode);
      copyBtn.textContent = "copied!";
      setTimeout(() => { copyBtn.textContent = "copy join code"; }, 1200);
    };
    els.modalCustom.appendChild(copyBtn);

    const list = document.createElement("div");
    list.className = "lobby-list";
    net.lobbyPlayers.forEach((lp) => {
      const pill = document.createElement("div");
      pill.className = "lobby-player-pill";
      pill.textContent = `${lp.name}${lp.isHost ? " (host)" : ""}`;
      list.appendChild(pill);
    });
    els.modalCustom.appendChild(list);

    if (net.statusMsg) {
      const st = document.createElement("div");
      st.className = "lobby-status";
      st.textContent = net.statusMsg;
      els.modalCustom.appendChild(st);
    }

    const startBtn = document.createElement("button");
    startBtn.className = "modal-btn modal-btn-green";
    startBtn.textContent = `start game (${net.lobbyPlayers.length} player${net.lobbyPlayers.length > 1 ? "s" : ""})`;
    startBtn.onclick = startOnlineRunFromHost;
    els.modalActions.appendChild(startBtn);

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "modal-btn modal-btn-red";
    cancelBtn.textContent = "close room";
    cancelBtn.onclick = () => {
      destroyNet();
      if (state.busy) {
        startRunWithNames(["P1"]);
      } else {
        closeModal();
        render();
      }
    };
    els.modalActions.appendChild(cancelBtn);

    els.modalOverlay.classList.remove("hidden");
    return;
  }

  if (net.inLobby && net.mode === "client") {
    els.modalTitle.textContent = `room ${net.roomCode}`;
    els.modalSubtitle.textContent = net.resumeSave
      ? `resuming saved co-op (wave ${net.resumeSave.wave || 1}) - waiting for host...`
      : "waiting for host to start the game...";

    if (net.resumeRoster && net.resumeRoster.length > 0) {
      const rosterDiv = document.createElement("div");
      rosterDiv.className = "resume-roster";
      net.resumeRoster.forEach((r) => {
        const row = document.createElement("div");
        row.className = `resume-row ${r.kicked ? "is-kicked" : r.present ? "is-present" : "is-waiting"}`;
        row.innerHTML = `<div class="resume-row-info"><span class="resume-state-badge">${r.isHost ? "HOST" : r.kicked ? "KICKED" : r.present ? "READY" : "WAITING..."}</span><span>${escapeHtml(r.name)}</span></div>`;
        rosterDiv.appendChild(row);
      });
      els.modalCustom.appendChild(rosterDiv);
    } else {
      const list = document.createElement("div");
      list.className = "lobby-list";
      net.lobbyPlayers.forEach((lp) => {
        const pill = document.createElement("div");
        pill.className = "lobby-player-pill";
        pill.textContent = `${lp.name}${lp.isHost ? " (host)" : ""}`;
        list.appendChild(pill);
      });
      els.modalCustom.appendChild(list);
    }

    if (net.statusMsg) {
      const st = document.createElement("div");
      st.className = "lobby-status";
      st.textContent = net.statusMsg;
      els.modalCustom.appendChild(st);
    }

    const leaveBtn = document.createElement("button");
    leaveBtn.className = "modal-btn modal-btn-red";
    leaveBtn.textContent = "cancel";
    leaveBtn.onclick = () => {
      saveReconnectInfo(net.roomCode, net.myName);
      wsSend({ type: "leaving" });
      destroyNet();
      closeModal();
      render();
    };
    els.modalActions.appendChild(leaveBtn);

    els.modalOverlay.classList.remove("hidden");
    return;
  }

  els.modalTitle.textContent = "online multiplayer";
  els.modalSubtitle.textContent = "host a room for a join code, or join a friend's code";

  const saved = getSavedReconnect();
  if (saved) {
    const minsLeft = Math.max(1, Math.ceil((saved.expiresAt - Date.now()) / 60000));
    const recBtn = document.createElement("button");
    recBtn.className = "modal-btn modal-btn-green";
    recBtn.textContent = `reconnect to ${saved.roomCode} as ${saved.name} (${minsLeft}m left)`;
    recBtn.onclick = reconnectOnlineRoom;
    els.modalCustom.appendChild(recBtn);
  }

  const forcedName = typeof getForcedUsername === "function" ? getForcedUsername() : null;
  if (forcedName) {
    net.myName = forcedName;
  } else {
    try {
      const savedGuest = localStorage.getItem("goofdeck_guest_name");
      if (savedGuest && savedGuest.trim()) net.myName = savedGuest.trim().slice(0, 14);
    } catch (e) {}
  }

  const nameWrap = document.createElement("div");
  nameWrap.className = "lobby-name-wrap";

  const nameLabel = document.createElement("label");
  nameLabel.className = "lobby-label";
  nameLabel.htmlFor = "lobby-name-input";
  nameLabel.textContent = forcedName
    ? "your name (from account):"
    : "your name (type here to rename yourself):";
  nameWrap.appendChild(nameLabel);

  const nameRow = document.createElement("div");
  nameRow.className = "lobby-row";
  const nameInput = document.createElement("input");
  nameInput.id = "lobby-name-input";
  nameInput.className = "lobby-input";
  nameInput.placeholder = "enter your name";
  nameInput.value = forcedName || net.myName;
  nameInput.maxLength = 14;
  if (forcedName) {
    nameInput.disabled = true;
  } else {
    nameInput.oninput = () => {
      const clean = nameInput.value.trim().slice(0, 14);
      if (clean) {
        net.myName = clean;
        try { localStorage.setItem("goofdeck_guest_name", clean); } catch (e) {}
      }
    };
  }
  nameRow.appendChild(nameInput);
  nameWrap.appendChild(nameRow);
  els.modalCustom.appendChild(nameWrap);

  const hostBtn = document.createElement("button");
  hostBtn.className = "modal-btn modal-btn-green";
  hostBtn.textContent = "host new room (get join code)";
  hostBtn.onclick = () => hostOnlineRoom(forcedName || nameInput.value);
  els.modalCustom.appendChild(hostBtn);

  if (typeof getLocalSlotsStore === "function" && typeof SLOT_IDS !== "undefined") {
    const store = getLocalSlotsStore();
    const coopSaves = SLOT_IDS.map((sid) => ({ sid, data: store.slots[sid] })).filter(
      (x) => x.data && x.data.snapshot && (x.data.isMultiplayer || x.data.isOnline || x.data.snapshot.players.length > 1)
    );
    if (coopSaves.length > 0) {
      const rBox = document.createElement("div");
      rBox.className = "resume-saves-box";
      const rTitle = document.createElement("div");
      rTitle.className = "resume-saves-title";
      rTitle.textContent = "resume saved co-op run (host)";
      rBox.appendChild(rTitle);
      coopSaves.forEach(({ sid, data }) => {
        const names = data.snapshot.players.map((pl) => pl.name).join(", ");
        const b = document.createElement("button");
        b.className = "modal-btn modal-btn-blue";
        b.textContent = `Slot ${sid} • Wave ${data.wave || 1} • [${names}]`;
        b.onclick = () => hostResumeSaveRoom(data, sid);
        rBox.appendChild(b);
      });
      els.modalCustom.appendChild(rBox);
    }
  }

  const joinRow = document.createElement("div");
  joinRow.className = "lobby-row";
  const codeInput = document.createElement("input");
  codeInput.className = "lobby-input lobby-code-input";
  codeInput.placeholder = "CODE";
  codeInput.maxLength = 6;
  const joinBtn = document.createElement("button");
  joinBtn.className = "modal-btn";
  joinBtn.textContent = "join room";
  joinBtn.onclick = () => joinOnlineRoom(forcedName || nameInput.value, codeInput.value, false);
  joinRow.appendChild(codeInput);
  joinRow.appendChild(joinBtn);
  els.modalCustom.appendChild(joinRow);

  if (net.statusMsg) {
    const st = document.createElement("div");
    st.className = "lobby-status";
    st.textContent = net.statusMsg;
    els.modalCustom.appendChild(st);
  }

  const closeBtn = document.createElement("button");
  closeBtn.className = "modal-btn";
  closeBtn.textContent = "close";
  closeBtn.onclick = closeModal;
  els.modalActions.appendChild(closeBtn);

  els.modalOverlay.classList.remove("hidden");
}

function handleTabClose() {
  if (net.mode === "client" && net.ws && net.ws.readyState === WebSocket.OPEN) {
    saveReconnectInfo(net.roomCode, net.myName);
    wsSend({ type: "leaving" });
    try { net.ws.close(1000, "tab closed"); } catch (e) {}
  } else if (net.mode === "host" && net.ws && net.ws.readyState === WebSocket.OPEN) {
    try { net.ws.close(1000, "host closed"); } catch (e) {}
  }
}

window.addEventListener("pagehide", handleTabClose);
window.addEventListener("beforeunload", handleTabClose);
window.addEventListener("storage", (e) => {
  if (e.key === "goofdeck_reconnect") {
    updateReconnectBtn();
  }
});