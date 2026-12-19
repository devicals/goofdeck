const DevicalsClient = (() => {
  const API_BASE = "https://devicals-api.3rr0r-d3v.workers.dev";
  const SESSION_KEY = "custom_auth_session";

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.token || !parsed.user || !parsed.user.id || parsed.user.is_banned) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveSession(user, token) {
    if (!user || !token || user.is_banned) return clearSession();
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
    } catch (e) {}
  }

  function clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function getIdentity() {
    const s = getSession();
    if (!s) return { user: null, token: null, isOwner: false, isAdmin: false, username: null };
    const name = (s.user.username || "").trim().toLowerCase();
    const isOwner = s.user.is_owner === true || name === "error dev";
    const isAdmin = s.user.is_admin === true || isOwner;
    return { user: s.user, token: s.token, isOwner, isAdmin, username: s.user.username || null };
  }

  async function api(path, opts = {}) {
    const method = opts.method || "GET";
    const reqHeaders = { ...(opts.headers || {}) };
    const authToken = opts.token !== undefined ? opts.token : (getSession() ? getSession().token : null);
    if (authToken && !reqHeaders["Authorization"]) {
      reqHeaders["Authorization"] = `Bearer ${authToken}`;
    }

    let payload = opts.body;
    if (payload !== undefined && typeof payload !== "string") {
      reqHeaders["Content-Type"] = "application/json";
      payload = JSON.stringify(payload);
    }

    const res = await fetch(API_BASE + path, { method, headers: reqHeaders, body: payload });
    const txt = await res.text();
    let data = null;
    if (txt) {
      try {
        data = JSON.parse(txt);
      } catch (e) {
        data = { error: txt };
      }
    }

    if (!res.ok) {
      if (res.status === 401 || (res.status === 403 && data && data.banned)) {
        clearSession();
      }
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function login(username, password) {
    const res = await api("/auth/login", { method: "POST", token: null, body: { username, password } });
    saveSession(res.user, res.token);
    return res;
  }

  async function signup(username, password, initialSettings = {}) {
    if (username.includes("@")) throw new Error("Username cannot contain '@'.");
    const res = await api("/auth/signup", { method: "POST", token: null, body: { username, password, settings: initialSettings } });
    saveSession(res.user, res.token);
    return res;
  }

  async function verifySession() {
    const s = getSession();
    if (!s) return null;
    const res = await api("/auth/me", { token: s.token });
    if (!res || !res.user) {
      clearSession();
      return null;
    }
    saveSession(res.user, res.token || s.token);
    return res.user;
  }

  function logout() {
    clearSession();
  }

  async function getUserAppData(namespace, fallback = null) {
    const user = await verifySession();
    if (!user || !user.settings || user.settings[namespace] === undefined) return fallback;
    return user.settings[namespace];
  }

  async function saveUserAppData(namespace, appData) {
    const s = getSession();
    if (!s) throw new Error("Not logged in");
    const latest = await verifySession();
    if (!latest) throw new Error("Session expired");
    const mergedSettings = { ...(latest.settings || {}), [namespace]: appData };
    const res = await api("/auth/profile", { method: "PATCH", body: { settings: mergedSettings } });
    if (res && res.user) saveSession(res.user, s.token);
    return res && res.user && res.user.settings ? res.user.settings[namespace] : appData;
  }

  async function getContent(key) {
    const res = await api("/content/" + encodeURIComponent(key));
    return res ? res.data : null;
  }

  async function saveContent(key, data) {
    const res = await api("/content/" + encodeURIComponent(key), { method: "PUT", body: { data } });
    return res ? res.data : data;
  }

  return {
    api,
    getIdentity,
    login,
    signup,
    verifySession,
    logout,
    getUserAppData,
    saveUserAppData,
    getContent,
    saveContent
  };
})();

const LOCAL_SAVE_KEY = "goofdeck_local_save";
const SAVE_SLOTS_KEY = "goofdeck_save_slots";
const CLOUD_NAMESPACE = "goofdeck";
const SLOT_IDS = ["1", "2", "3"];

const accountState = {
  verified: false,
  verifiedOwner: false,
  activeSlot: "1",
  cloudSlots: null,
  statusMsg: "",
  settingsTab: "general",
  devTab: "play",
  devPlayerIdx: 0,
  devPileTab: "hand",
  savingCloud: false
};

function isErrorDev() {
  const id = DevicalsClient.getIdentity();
  return Boolean(accountState.verifiedOwner && id.user && id.isOwner);
}

function getForcedUsername() {
  const id = DevicalsClient.getIdentity();
  return id.username ? id.username.trim().slice(0, 14) : null;
}

function getDefaultSoloName() {
  return getForcedUsername() || "P1";
}

function enforceAccountName() {
  const forced = getForcedUsername();
  if (!forced) return;
  net.myName = forced;
  if (net.mode === "solo" && state.players && state.players[0]) {
    state.players[0].name = forced;
  }
}

function updateDevButtonVisibility() {
  if (!els.devBtn) return;
  els.devBtn.classList.toggle("hidden", !isErrorDev());
}

function isValidSavePayload(payload) {
  return Boolean(
    payload &&
      payload.snapshot &&
      Array.isArray(payload.snapshot.players) &&
      payload.snapshot.players.length > 0
  );
}

function normalizeSlotsStore(raw) {
  const store = { activeSlot: "1", slots: { "1": null, "2": null, "3": null } };
  if (raw && typeof raw === "object") {
    if (SLOT_IDS.includes(String(raw.activeSlot))) store.activeSlot = String(raw.activeSlot);
    if (raw.slots && typeof raw.slots === "object") {
      SLOT_IDS.forEach((sid) => {
        if (isValidSavePayload(raw.slots[sid])) store.slots[sid] = raw.slots[sid];
      });
    } else if (isValidSavePayload(raw.savedRun)) {
      store.slots["1"] = raw.savedRun;
    }
  }
  return store;
}

function getLocalSlotsStore() {
  try {
    const raw = localStorage.getItem(SAVE_SLOTS_KEY);
    if (raw) return normalizeSlotsStore(JSON.parse(raw));
    const legacy = localStorage.getItem(LOCAL_SAVE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      const store = normalizeSlotsStore({ activeSlot: "1", savedRun: parsed });
      localStorage.setItem(SAVE_SLOTS_KEY, JSON.stringify(store));
      localStorage.removeItem(LOCAL_SAVE_KEY);
      return store;
    }
  } catch (e) {}
  return normalizeSlotsStore(null);
}

function writeLocalSlotsStore(store) {
  try {
    localStorage.setItem(SAVE_SLOTS_KEY, JSON.stringify(store));
  } catch (e) {}
}

function buildSavePayload() {
  const p0 = state.players && state.players[0] ? state.players[0] : null;
  const isOnline = net.mode !== "solo";
  const isMulti = Boolean(state.players && state.players.length > 1);
  return {
    version: 3,
    savedAt: Date.now(),
    isOnline,
    isMultiplayer: isMulti,
    playerNames: (state.players || []).map((pl) => pl.name),
    wave: state.wave,
    classId: p0 ? p0.classId || "goofball" : "goofball",
    hp: p0 ? p0.hp : 0,
    maxHp: p0 ? p0.maxHp : 40,
    bux: p0 ? p0.bux : 0,
    uidCounter,
    snapshot: getSnapshot()
  };
}

function saveSlotLocal(slotId, payload) {
  const sid = SLOT_IDS.includes(String(slotId)) ? String(slotId) : accountState.activeSlot;
  const store = getLocalSlotsStore();
  store.activeSlot = sid;
  store.slots[sid] = payload;
  accountState.activeSlot = sid;
  writeLocalSlotsStore(store);
  return store;
}

function clearLocalSave(slotId = null) {
  const sid = slotId && SLOT_IDS.includes(String(slotId)) ? String(slotId) : accountState.activeSlot;
  const store = getLocalSlotsStore();
  store.slots[sid] = null;
  writeLocalSlotsStore(store);
  if (DevicalsClient.getIdentity().user) {
    syncCloudSlots(store);
  }
}

async function syncCloudSlots(storeOverride = null) {
  const id = DevicalsClient.getIdentity();
  if (!id.user || accountState.savingCloud) return false;
  accountState.savingCloud = true;
  try {
    const store = storeOverride || getLocalSlotsStore();
    await DevicalsClient.saveUserAppData(CLOUD_NAMESPACE, {
      activeSlot: store.activeSlot,
      slots: store.slots,
      updatedAt: Date.now()
    });
    accountState.cloudSlots = store.slots;
    return true;
  } catch (e) {
    return false;
  } finally {
    accountState.savingCloud = false;
  }
}

function autoSaveRun(alsoCloud = true) {
  if (net.mode === "client") return;
  if (net.mode === "host" && net.inLobby) return;
  if (state.gameOver || state.pendingClassPick || !state.players || state.players.length === 0) return;
  const payload = buildSavePayload();
  const store = saveSlotLocal(accountState.activeSlot, payload);
  if (alsoCloud && DevicalsClient.getIdentity().user) {
    syncCloudSlots(store);
  }
}

function restoreRunFromPayload(payload, persistSlotId = null) {
  if (!isValidSavePayload(payload)) return false;
  if (payload.snapshot.players.length > 1 || payload.isMultiplayer) {
    if (typeof hostResumeSaveRoom === "function") {
      hostResumeSaveRoom(payload, persistSlotId || accountState.activeSlot);
      return true;
    }
    return false;
  }
  runGen += 1;
  if (payload.uidCounter && payload.uidCounter > uidCounter) {
    uidCounter = payload.uidCounter;
  }
  const snap = JSON.parse(JSON.stringify(payload.snapshot));
  snap.busy = false;
  snap.gameOver = null;
  const forced = getForcedUsername();
  if (forced && net.mode === "solo" && snap.players[0]) {
    snap.players[0].name = forced;
  }
  if (persistSlotId && SLOT_IDS.includes(String(persistSlotId))) {
    accountState.activeSlot = String(persistSlotId);
  }
  closeModal();
  applySnapshot(snap);
  if (persistSlotId) {
    saveSlotLocal(accountState.activeSlot, buildSavePayload());
  }
  log(`loaded slot ${accountState.activeSlot} (wave ${state.wave})`);
  return true;
}

function exportSaveFile(slotId = null) {
  const sid = slotId && SLOT_IDS.includes(String(slotId)) ? String(slotId) : accountState.activeSlot;
  const store = getLocalSlotsStore();
  let payload = store.slots[sid];
  if (!payload && sid === accountState.activeSlot && net.mode !== "client" && !state.pendingClassPick && !state.gameOver) {
    payload = buildSavePayload();
  }
  if (!payload) {
    accountState.statusMsg = `slot ${sid} is empty`;
    showSettingsModal(accountState.settingsTab);
    return;
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `goofdeck-slot${sid}-wave${payload.wave || 1}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  accountState.statusMsg = `exported slot ${sid}!`;
  showSettingsModal(accountState.settingsTab);
}

function importSaveFile(file, slotId = null) {
  if (!file) return;
  const sid = slotId && SLOT_IDS.includes(String(slotId)) ? String(slotId) : accountState.activeSlot;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      if (!isValidSavePayload(parsed)) {
        accountState.statusMsg = "invalid save file format";
        showSettingsModal("saves");
        return;
      }
      if (net.mode === "client") {
        accountState.statusMsg = "only the host can import saves in an online room";
        showSettingsModal("saves");
        return;
      }
      if (parsed.snapshot.players.length > 1 || parsed.isMultiplayer) {
        saveSlotLocal(sid, parsed);
        if (DevicalsClient.getIdentity().user) syncCloudSlots();
        accountState.statusMsg = `imported co-op save into slot ${sid}! click 'Host Co-op' to resume it.`;
        playSfx("win", false);
        showSettingsModal("saves");
        return;
      }
      if (net.mode !== "solo") {
        accountState.statusMsg = "leave online room before importing a solo save";
        showSettingsModal("saves");
        return;
      }
      if (!restoreRunFromPayload(parsed, sid)) {
        accountState.statusMsg = "invalid save file format";
        showSettingsModal("saves");
        return;
      }
      if (DevicalsClient.getIdentity().user) {
        syncCloudSlots();
      }
      playSfx("win", false);
    } catch (e) {
      accountState.statusMsg = "could not read save file";
      showSettingsModal("saves");
    }
  };
  reader.readAsText(file);
}

function fmtSaveTime(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleString();
  } catch (e) {
    return "";
  }
}

function describeSlot(payload) {
  if (!isValidSavePayload(payload)) return "empty slot";
  const pls = payload.snapshot.players;
  const p0 = pls[0];
  const cls = CLASS_LIBRARY[payload.classId || (p0 && p0.classId) || "goofball"];
  const clsName = cls ? cls.name : "Goofball";
  if (pls.length > 1 || payload.isMultiplayer) {
    const names = pls.map((pl) => `${pl.name}${pl.disconnected ? "(dc)" : ""}`).join(", ");
    return `Wave ${payload.wave || payload.snapshot.wave || 1} • ${pls.length}P CO-OP [${names}]`;
  }
  const hp = p0 ? `${p0.hp}/${p0.maxHp} HP` : "";
  const bux = p0 ? `${p0.bux} le coin` : "";
  return `Wave ${payload.wave || payload.snapshot.wave || 1} • ${clsName} • ${hp} • ${bux}`;
}

function mergeCloudIntoLocal(cloudData) {
  const cloudStore = normalizeSlotsStore(cloudData);
  const localStore = getLocalSlotsStore();
  let mergedAny = false;
  SLOT_IDS.forEach((sid) => {
    const c = cloudStore.slots[sid];
    const l = localStore.slots[sid];
    if (c && (!l || (c.savedAt || 0) > (l.savedAt || 0))) {
      localStore.slots[sid] = c;
      mergedAny = true;
    }
  });
  if (mergedAny) writeLocalSlotsStore(localStore);
  accountState.cloudSlots = cloudStore.slots;
  return { localStore, cloudStore };
}

async function refreshAccountSession(autoResumeCloud = false) {
  try {
    const user = await DevicalsClient.verifySession();
    accountState.verified = true;
    const id = DevicalsClient.getIdentity();
    accountState.verifiedOwner = Boolean(user && id.isOwner);
    enforceAccountName();
    updateDevButtonVisibility();
    if (user && user.settings && user.settings[CLOUD_NAMESPACE]) {
      mergeCloudIntoLocal(user.settings[CLOUD_NAMESPACE]);
    } else {
      accountState.cloudSlots = null;
    }
    if (state.onTitleScreen && typeof showTitleScreen === "function") {
      showTitleScreen();
    } else {
      render();
    }
  } catch (e) {
    accountState.verified = true;
    accountState.verifiedOwner = false;
    accountState.cloudSlots = null;
    updateDevButtonVisibility();
  }
}

function bootGameWithSaves() {
  const store = getLocalSlotsStore();
  accountState.activeSlot = store.activeSlot || "1";
  state.players = [createPlayer(getDefaultSoloName())];
  state.onTitleScreen = true;
  if (typeof showTitleScreen === "function") {
    showTitleScreen();
  } else {
    startNewRun();
  }
  refreshAccountSession(false);
}

function showSettingsModal(tab = null) {
  if (tab) accountState.settingsTab = tab;
  state.modalMode = "viewer";
  els.modalTitle.textContent = "settings";
  els.modalSubtitle.textContent = "";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const tabs = document.createElement("div");
  tabs.className = "tab-bar";
  [
    { id: "general", label: "Audio & Game" },
    { id: "saves", label: "Save Slots" },
    { id: "account", label: "Account" }
  ].forEach((t) => {
    const b = document.createElement("button");
    b.className = `tab-btn${accountState.settingsTab === t.id ? " active" : ""}`;
    b.textContent = t.label;
    b.onclick = () => {
      accountState.statusMsg = "";
      showSettingsModal(t.id);
    };
    tabs.appendChild(b);
  });
  els.modalCustom.appendChild(tabs);

  const panel = document.createElement("div");
  panel.className = "settings-panel";

  if (accountState.settingsTab === "general") {
    const audioRow = document.createElement("div");
    audioRow.className = "settings-row";

    const muteBtn = document.createElement("button");
    muteBtn.className = `dev-mini-btn${!sfxEnabled || sfxVolume <= 0 ? " dev-btn-red" : " dev-btn-green"}`;
    muteBtn.textContent = !sfxEnabled || sfxVolume <= 0 ? "SFX: MUTED" : `SFX: ${Math.round(sfxVolume * 100)}%`;
    muteBtn.onclick = () => {
      sfxEnabled = !sfxEnabled;
      if (sfxEnabled && sfxVolume <= 0) sfxVolume = 0.5;
      if (typeof SFX !== "undefined" && SFX.setVolume) SFX.setVolume(sfxEnabled ? sfxVolume : 0);
      try { localStorage.setItem("goofdeck_sfx_vol", String(sfxEnabled ? sfxVolume : 0)); } catch (e) {}
      if (sfxEnabled) playSfx("block", false);
      showSettingsModal("general");
    };

    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "100";
    slider.className = "sfx-slider settings-slider";
    slider.value = String(Math.round((sfxEnabled ? sfxVolume : 0) * 100));
    slider.oninput = () => {
      const val = Math.max(0, Math.min(1, Number(slider.value) / 100));
      sfxVolume = val;
      sfxEnabled = val > 0;
      if (typeof SFX !== "undefined" && SFX.setVolume) SFX.setVolume(val);
      try { localStorage.setItem("goofdeck_sfx_vol", String(val)); } catch (e) {}
      muteBtn.textContent = !sfxEnabled || sfxVolume <= 0 ? "SFX: MUTED" : `SFX: ${Math.round(sfxVolume * 100)}%`;
      muteBtn.className = `dev-mini-btn${!sfxEnabled || sfxVolume <= 0 ? " dev-btn-red" : " dev-btn-green"}`;
    };

    audioRow.appendChild(muteBtn);
    audioRow.appendChild(slider);
    panel.appendChild(audioRow);

    const keysBox = document.createElement("div");
    keysBox.className = "settings-info";
    keysBox.textContent = "Tab target | Space / E end turn | M map | Right-click ping";
    panel.appendChild(keysBox);

    if (net.mode === "solo") {
      const row = document.createElement("div");
      row.className = "settings-row";
      const newRunBtn = document.createElement("button");
      newRunBtn.className = "dev-mini-btn dev-btn-red";
      newRunBtn.textContent = `restart slot ${accountState.activeSlot}`;
      newRunBtn.onclick = () => {
        clearLocalSave(accountState.activeSlot);
        closeModal();
        startNewRun();
      };
      row.appendChild(newRunBtn);
      panel.appendChild(row);
    }
  } else if (accountState.settingsTab === "saves") {
    if (net.mode === "client") {
      const note = document.createElement("div");
      note.className = "settings-info";
      note.textContent = "Only the room Host can save or resume online runs.";
      panel.appendChild(note);
    }

    const store = getLocalSlotsStore();
    SLOT_IDS.forEach((sid) => {
      const saved = store.slots[sid];
      const isAct = sid === accountState.activeSlot;
      const isCoopSave = Boolean(
        saved && saved.snapshot && (saved.isMultiplayer || saved.isOnline || saved.snapshot.players.length > 1)
      );

      const card = document.createElement("div");
      card.className = `save-slot-card${isAct ? " active" : ""}`;

      const infoCol = document.createElement("div");
      infoCol.className = "save-slot-info";
      const title = document.createElement("strong");
      title.innerHTML = `Slot ${sid}${isAct ? " [ACTIVE]" : ""}${isCoopSave ? '<span class="save-badge-coop">CO-OP</span>' : ""}`;
      const desc = document.createElement("span");
      desc.textContent = describeSlot(saved);
      infoCol.appendChild(title);
      infoCol.appendChild(desc);
      if (saved && saved.savedAt) {
        const ts = document.createElement("small");
        ts.textContent = fmtSaveTime(saved.savedAt);
        infoCol.appendChild(ts);
      }

      const btns = document.createElement("div");
      btns.className = "dev-row";

      const canSaveHere =
        net.mode !== "client" &&
        !(net.mode === "host" && net.inLobby) &&
        !state.onTitleScreen &&
        !state.pendingClassPick &&
        !state.gameOver;

      const saveBtn = document.createElement("button");
      saveBtn.className = "dev-mini-btn dev-btn-green";
      saveBtn.textContent = net.mode === "host" ? "Save Co-op" : "Save";
      saveBtn.disabled = !canSaveHere;
      saveBtn.onclick = async () => {
        const payload = buildSavePayload();
        const st = saveSlotLocal(sid, payload);
        if (DevicalsClient.getIdentity().user) {
          accountState.statusMsg = `saving slot ${sid}...`;
          showSettingsModal("saves");
          const ok = await syncCloudSlots(st);
          accountState.statusMsg = ok ? `saved slot ${sid}` : `saved slot ${sid} locally`;
        } else {
          accountState.statusMsg = `saved slot ${sid}`;
        }
        showSettingsModal("saves");
      };

      const loadBtn = document.createElement("button");
      loadBtn.className = isCoopSave ? "dev-mini-btn dev-btn-blue" : "dev-mini-btn";
      loadBtn.textContent = isCoopSave ? "Host Co-op" : "Load";
      loadBtn.disabled = !saved || net.mode === "client" || (!isCoopSave && net.mode !== "solo");
      loadBtn.onclick = () => {
        if (!saved) return;
        const st = getLocalSlotsStore();
        st.activeSlot = sid;
        writeLocalSlotsStore(st);
        accountState.activeSlot = sid;
        if (isCoopSave) {
          closeModal();
          if (typeof hostResumeSaveRoom === "function") hostResumeSaveRoom(saved, sid);
        } else {
          restoreRunFromPayload(saved, null);
        }
      };

      const newBtn = document.createElement("button");
      newBtn.className = "dev-mini-btn dev-btn-blue";
      newBtn.textContent = "New";
      newBtn.disabled = net.mode !== "solo";
      newBtn.onclick = () => {
        const st = getLocalSlotsStore();
        st.activeSlot = sid;
        st.slots[sid] = null;
        accountState.activeSlot = sid;
        writeLocalSlotsStore(st);
        if (DevicalsClient.getIdentity().user) syncCloudSlots(st);
        closeModal();
        startNewRun();
      };

      const expBtn = document.createElement("button");
      expBtn.className = "dev-mini-btn dev-btn-muted";
      expBtn.textContent = "Export";
      expBtn.disabled = !saved;
      expBtn.onclick = () => exportSaveFile(sid);

      const fileInp = document.createElement("input");
      fileInp.type = "file";
      fileInp.accept = ".json,application/json";
      fileInp.className = "hidden";
      fileInp.onchange = () => {
        if (fileInp.files && fileInp.files[0]) importSaveFile(fileInp.files[0], sid);
      };

      const impBtn = document.createElement("button");
      impBtn.className = "dev-mini-btn dev-btn-muted";
      impBtn.textContent = "Import";
      impBtn.disabled = net.mode === "client";
      impBtn.onclick = () => fileInp.click();

      const delBtn = document.createElement("button");
      delBtn.className = "dev-mini-btn dev-btn-red";
      delBtn.textContent = "X";
      delBtn.disabled = !saved || net.mode === "client";
      delBtn.onclick = () => {
        clearLocalSave(sid);
        accountState.statusMsg = `deleted slot ${sid}`;
        showSettingsModal("saves");
      };

      [saveBtn, loadBtn, newBtn, expBtn, fileInp, impBtn, delBtn].forEach((el) => btns.appendChild(el));
      card.appendChild(infoCol);
      card.appendChild(btns);
      panel.appendChild(card);
    });
  } else {
    const id = DevicalsClient.getIdentity();
    if (!id.user) {
      const uInput = document.createElement("input");
      uInput.className = "lobby-input";
      uInput.placeholder = "username";
      uInput.maxLength = 24;

      const pInput = document.createElement("input");
      pInput.className = "lobby-input";
      pInput.type = "password";
      pInput.placeholder = "password";

      const inputsRow = document.createElement("div");
      inputsRow.className = "settings-row";
      inputsRow.appendChild(uInput);
      inputsRow.appendChild(pInput);
      panel.appendChild(inputsRow);

      const btnRow = document.createElement("div");
      btnRow.className = "settings-row";

      const loginBtn = document.createElement("button");
      loginBtn.className = "dev-mini-btn dev-btn-green";
      loginBtn.textContent = "log in";
      loginBtn.onclick = async () => {
        const u = uInput.value.trim();
        const pw = pInput.value;
        if (!u || !pw) {
          accountState.statusMsg = "enter username and password";
          showSettingsModal("account");
          return;
        }
        accountState.statusMsg = "logging in...";
        showSettingsModal("account");
        try {
          await DevicalsClient.login(u, pw);
          await refreshAccountSession(false);
          accountState.statusMsg = `logged in as ${DevicalsClient.getIdentity().username}`;
          playSfx("win", false);
        } catch (err) {
          accountState.statusMsg = err.message || "login failed";
        }
        showSettingsModal("account");
      };

      const signupBtn = document.createElement("button");
      signupBtn.className = "dev-mini-btn";
      signupBtn.textContent = "sign up";
      signupBtn.onclick = async () => {
        const u = uInput.value.trim();
        const pw = pInput.value;
        if (!u || !pw) {
          accountState.statusMsg = "enter username and password";
          showSettingsModal("account");
          return;
        }
        accountState.statusMsg = "creating account...";
        showSettingsModal("account");
        try {
          await DevicalsClient.signup(u, pw);
          await refreshAccountSession(false);
          accountState.statusMsg = `logged in as ${DevicalsClient.getIdentity().username}`;
          playSfx("win", false);
        } catch (err) {
          accountState.statusMsg = err.message || "signup failed";
        }
        showSettingsModal("account");
      };

      btnRow.appendChild(loginBtn);
      btnRow.appendChild(signupBtn);
      panel.appendChild(btnRow);
    } else {
      const roleTag = id.isOwner ? " [OWNER]" : id.isAdmin ? " [ADMIN]" : "";
      const head = document.createElement("div");
      head.className = "settings-info";
      head.textContent = `${id.username}${roleTag}`;
      panel.appendChild(head);

      const cs = accountState.cloudSlots;
      const summary = cs
        ? SLOT_IDS.map((sid) => `Slot ${sid}: ${cs[sid] ? `W${cs[sid].wave || 1}` : "Empty"}`).join(" | ")
        : "no cloud saves";
      const cloudInfo = document.createElement("div");
      cloudInfo.className = "settings-info";
      cloudInfo.textContent = `cloud: ${summary}`;
      panel.appendChild(cloudInfo);

      const row = document.createElement("div");
      row.className = "settings-row";

      const pushBtn = document.createElement("button");
      pushBtn.className = "dev-mini-btn dev-btn-green";
      pushBtn.textContent = "sync to cloud";
      pushBtn.onclick = async () => {
        accountState.statusMsg = "syncing...";
        showSettingsModal("account");
        if (net.mode !== "client" && !(net.mode === "host" && net.inLobby) && !state.pendingClassPick && !state.gameOver) {
          saveSlotLocal(accountState.activeSlot, buildSavePayload());
        }
        const ok = await syncCloudSlots();
        accountState.statusMsg = ok ? "synced to cloud" : "cloud sync failed";
        showSettingsModal("account");
      };
      row.appendChild(pushBtn);

      const pullBtn = document.createElement("button");
      pullBtn.className = "dev-mini-btn dev-btn-blue";
      pullBtn.textContent = "pull cloud saves";
      pullBtn.disabled = net.mode !== "solo";
      pullBtn.onclick = async () => {
        accountState.statusMsg = "fetching...";
        showSettingsModal("account");
        try {
          const data = await DevicalsClient.getUserAppData(CLOUD_NAMESPACE, null);
          if (data) {
            mergeCloudIntoLocal(data);
            accountState.statusMsg = "cloud saves merged";
            playSfx("win", false);
          } else {
            accountState.statusMsg = "no cloud saves found";
          }
        } catch (err) {
          accountState.statusMsg = err.message || "fetch failed";
        }
        showSettingsModal("account");
      };
      row.appendChild(pullBtn);

      const logoutBtn = document.createElement("button");
      logoutBtn.className = "dev-mini-btn dev-btn-red";
      logoutBtn.textContent = "log out";
      logoutBtn.onclick = () => {
        DevicalsClient.logout();
        accountState.verifiedOwner = false;
        accountState.cloudSlots = null;
        accountState.statusMsg = "logged out";
        updateDevButtonVisibility();
        render();
        showSettingsModal("account");
      };
      row.appendChild(logoutBtn);
      panel.appendChild(row);
    }
  }

  if (accountState.statusMsg) {
    const st = document.createElement("div");
    st.className = "lobby-status";
    st.textContent = accountState.statusMsg;
    panel.appendChild(st);
  }

  els.modalCustom.appendChild(panel);

  const closeBtn = document.createElement("button");
  closeBtn.className = "modal-btn";
  closeBtn.textContent = "close";
  closeBtn.onclick = closeModal;
  els.modalActions.appendChild(closeBtn);
  els.modalOverlay.classList.remove("hidden");
}

function isDevModalOpen() {
  const ov = document.getElementById("dev-overlay");
  return Boolean(ov && !ov.classList.contains("hidden"));
}

function closeDevModal() {
  if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
  const ov = document.getElementById("dev-overlay");
  if (ov) ov.classList.add("hidden");
}

function showDevTip(anchorEl, title, bodyHtml) {
  if (!els.floatingCardTip || !anchorEl) return;
  els.floatingCardTip.innerHTML = `<strong>${title}</strong><div>${bodyHtml}</div>`;
  els.floatingCardTip.classList.remove("hidden");
  const rect = anchorEl.getBoundingClientRect();
  const tipRect = els.floatingCardTip.getBoundingClientRect();
  let left = rect.left + rect.width / 2 - tipRect.width / 2;
  left = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, left));
  let top = rect.top - tipRect.height - 10;
  if (top < 8) {
    top = Math.min(window.innerHeight - tipRect.height - 8, rect.bottom + 10);
  }
  els.floatingCardTip.style.left = `${Math.round(left)}px`;
  els.floatingCardTip.style.top = `${Math.round(top)}px`;
}

function attachDevTip(el, title, bodyHtml) {
  el.addEventListener("mouseenter", () => showDevTip(el, title, bodyHtml));
  el.addEventListener("mouseleave", () => {
    if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
  });
}

function showDevToast(msg) {
  const toast = document.getElementById("dev-toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.add("hidden"), 1500);
}

function devCommit(reopen = true, toastMsg = "") {
  syncOnline();
  render();
  if (reopen && isDevModalOpen()) {
    showDevModal(accountState.devTab);
  }
  if (toastMsg) showDevToast(toastMsg);
}

function devReviveAll() {
  state.gameOver = null;
  state.busy = false;
  state.players.forEach((pl) => {
    pl.hp = pl.maxHp;
    pl.energy = Math.max(pl.energy, getEffectiveMaxEnergy(pl));
    pl.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 };
  });
  if (state.modalMode === "gameover") closeModal();
  if (state.onTitleScreen && typeof hideTitleScreen === "function") hideTitleScreen();
  playSfx("heal", false);
  devCommit(true, "Revived party & cleared Game Over");
}

function ensureDevState() {
  if (!accountState.devTab) accountState.devTab = "play";
  const tabMap = { progress: "play", scene: "play", dialogue: "world", addcards: "cards", piles: "cards" };
  if (tabMap[accountState.devTab]) accountState.devTab = tabMap[accountState.devTab];
  if (!accountState.devPlaySub) accountState.devPlaySub = "jump";
  if (accountState.devPlayerIdx >= state.players.length) accountState.devPlayerIdx = 0;
  if (accountState.devApplyAll === undefined) accountState.devApplyAll = false;
  if (!accountState.devPileTab) accountState.devPileTab = "hand";
  if (!accountState.devAddLv) accountState.devAddLv = 1;
  if (!accountState.devAddQty) accountState.devAddQty = 1;
  if (!accountState.devAddRarity) accountState.devAddRarity = "all";
  if (accountState.devAddAlsoDeck === undefined) accountState.devAddAlsoDeck = true;
  if (!accountState.devRelicFilter) accountState.devRelicFilter = "all";
  if (!accountState.devRelicSort) accountState.devRelicSort = "cat";
  if (!Array.isArray(accountState.devSpawnVars)) accountState.devSpawnVars = [];
  if (!accountState.devSpawnRank) accountState.devSpawnRank = "fight";
  if (!accountState.devSpawnLv) accountState.devSpawnLv = 1;
  if (!accountState.devSpawnQty) accountState.devSpawnQty = 1;
  if (!accountState.devEnemyRealm) accountState.devEnemyRealm = "all";
  if (accountState.devSyncFights === undefined) accountState.devSyncFights = true;
  if (!accountState.devGramMood) accountState.devGramMood = "cocky";
  if (!accountState.devGramTier) accountState.devGramTier = "even";
  if (!accountState.devDlgTarget) accountState.devDlgTarget = "random";
  if (!accountState.devDlgCat) accountState.devDlgCat = "card played";
  if (!accountState.devWorldSub) accountState.devWorldSub = "flags";
  if (!Array.isArray(window._devRecent)) window._devRecent = [];
}

function recordDevAction(key, label, fn) {
  if (!Array.isArray(window._devRecent)) window._devRecent = [];
  window._devRecent = window._devRecent.filter((x) => x.key !== key);
  window._devRecent.unshift({ key, label, fn });
  if (window._devRecent.length > 5) window._devRecent.pop();
}

function devTargetPlayers() {
  if (accountState.devApplyAll && state.players.length > 1) {
    return state.players.filter((pl) => pl && !pl.disconnected);
  }
  const single = state.players[accountState.devPlayerIdx] || state.players[0];
  return single ? [single] : [];
}

function devSyncGunCards(pl) {
  if (!pl) return;
  ensurePlayerGuns(pl);
  pl.hand = pl.hand.filter((c) => c.id !== "gun" && c.id !== "gun_mag");
  pl.guns.forEach((g) => {
    pl.hand.unshift(makeCard("gun", 1, { gunId: g.id }));
    if (g.hasMag) pl.hand.unshift(makeCard("gun_mag", 1, { gunId: g.id }));
  });
  syncLegacyGunFields(pl);
}

function devClearAllPending() {
  if (typeof hideTitleScreen === "function") hideTitleScreen();
  state.busy = false;
  state.pendingClassPick = null;
  state.pendingTape = null;
  state.pendingAllyPick = null;
  state.pendingSupportPick = null;
  state.pendingSurrender = null;
  state.pendingRelicPick = null;
  state.pendingReward = null;
  state.pendingPath = null;
  state.pendingShop = null;
  state.pendingGunsmith = null;
  state.pendingGunPick = null;
  state.pendingCampfire = null;
  state.pendingEvent = null;
  state.pendingVictory = null;
  state.isMerchantFight = false;
  state.isGunsmithFight = false;
  state.merchantParticipants = null;
  state.merchantSpectators = {};
  state.gameOver = null;
  closeModal();
  if (typeof closeMapOverlay === "function") closeMapOverlay();
}

function devJumpToWave(targetWave, mode = "fight", closeAfter = true) {
  const w = Math.max(1, Math.round(Number(targetWave) || 1));
  const stageStart = Math.floor((w - 1) / 7) * 7 + 1;
  const colInStage = (w - 1) % 7;
  devClearAllPending();
  if (closeAfter) closeDevModal();
  state.wave = w;
  if (accountState.devSyncFights) state.fightsWon = Math.max(0, w - 1);
  state.stageMap = generateStageMap(stageStart);
  if (mode === "map") {
    state.stageMap.currentCol = colInStage - 1;
    state.stageMap.currentIdx = colInStage > 0 ? 0 : -1;
    state.stageMap.visited = [];
    for (let c = 0; c < colInStage; c++) state.stageMap.visited.push(`${c}-0`);
    const clickableIds = getClickableMapNodeIds(state.stageMap);
    state.pendingPath = { nextWave: w, clickableIds, votes: {}, confirmed: {} };
    state.mapMinimized = false;
    state.mapPeekOpen = false;
    syncOnline();
    render();
    syncModalsFromState();
    return;
  }
  state.stageMap.currentCol = colInStage;
  state.stageMap.currentIdx = 0;
  state.stageMap.visited = [];
  for (let c = 0; c <= colInStage; c++) state.stageMap.visited.push(`${c}-0`);
  const nodeType = mode === "boss" || colInStage === 6 ? "boss" : mode === "elite" ? "elite" : "fight";
  startBattle(w, nodeType);
}

function devLaunchEvent(evId) {
  const ev = MYSTERY_EVENTS.find((m) => m.id === evId);
  if (!ev) return;
  devClearAllPending();
  closeDevModal();
  let variantIdx = 0;
  let briefcases = null;
  let doors = null;
  if (ev.id === "ac_gameshow") variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.ac_gameshow.length);
  else if (ev.id === "cash_cab") variantIdx = Math.floor(Math.random() * GOOF_TRIVIA_BANK.length);
  else if (ev.id === "briefcase_deal") {
    variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.briefcase_pools.length);
    briefcases = shuffle(GAMESHOW_BANKS.briefcase_pools[variantIdx].cases);
  } else if (ev.id === "price_is_wrong") variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.price_is_wrong.length);
  else if (ev.id === "three_doors") {
    variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.three_doors.length);
    doors = shuffle(GAMESHOW_BANKS.three_doors[variantIdx].doors);
  } else if (ev.id === "family_brawl") variantIdx = Math.floor(Math.random() * GAMESHOW_BANKS.family_brawl.length);
  state.pendingEvent = { eventId: ev.id, variantIdx, triviaIdx: ev.id === "cash_cab" ? variantIdx : 0, briefcases, doors, pendingAmbush: null, results: {}, donePlayers: {} };
  syncOnline();
  render();
  syncModalsFromState();
}

function devSaveSnapshot() {
  try {
    window._devSnapshot = JSON.parse(JSON.stringify(getSnapshot()));
    window._devSnapshotMeta = { wave: state.wave, ts: Date.now(), uid: uidCounter };
    showDevModal(accountState.devTab);
    showDevToast(`saved w${state.wave}`);
  } catch (e) {
    showDevToast("save failed");
  }
}

function devRestoreSnapshot() {
  if (!window._devSnapshot) return showDevToast("no snap");
  try {
    const snap = JSON.parse(JSON.stringify(window._devSnapshot));
    if (window._devSnapshotMeta && window._devSnapshotMeta.uid > uidCounter) {
      uidCounter = window._devSnapshotMeta.uid;
    }
    snap.busy = false;
    closeModal();
    if (typeof closeMapOverlay === "function") closeMapOverlay();
    applySnapshot(snap);
    showDevModal(accountState.devTab);
    showDevToast(`loaded w${state.wave}`);
  } catch (e) {
    showDevToast("load failed");
  }
}

function devBindHotkeys() {
  if (window._devKeysBound) return;
  window._devKeysBound = true;
  window.addEventListener("keydown", (e) => {
    if (!isDevModalOpen()) return;
    const tag = document.activeElement ? document.activeElement.tagName : "";
    const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      const inp = document.getElementById("dc-cmd-input");
      if (inp) { inp.focus(); inp.select(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      devSaveSnapshot();
      return;
    }
    if (inInput) return;
    if (e.key === "/") {
      e.preventDefault();
      const inp = document.getElementById("dc-cmd-input");
      if (inp) { inp.focus(); inp.select(); }
      return;
    }
    const numTabs = { "1": "play", "2": "player", "3": "cards", "4": "relics", "5": "arena", "6": "world" };
    if (numTabs[e.key]) {
      e.preventDefault();
      showDevModal(numTabs[e.key]);
    }
  });
}

function devBuildCommands(p, targets, act) {
  const cmds = [];
  const add = (group, label, keywords, fn) => {
    cmds.push({ group, label, keywords: `${label} ${keywords || ""}`.toLowerCase(), fn });
  };

  add("act", "full heal + revive", "hp revive heal alive", () => {
    state.gameOver = null; state.busy = false;
    targets.forEach((pl) => { pl.hp = pl.maxHp; pl.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 }; });
    devCommit(true, "healed");
  });
  add("act", "kill all", "win wipe clear kill", () => {
    state.enemies.forEach((en) => { en.hp = 0; en.dialog = "x_x"; en.deathStamp = "DEV'D!"; });
    closeDevModal(); checkBattleEnd(); syncOnline(); render();
  });
  add("act", "all enemies 1 hp", "weak low hp", () => {
    state.enemies.forEach((en) => { if (en.hp > 0) en.hp = 1; });
    devCommit(true, "1 hp");
  });
  add("act", "+1m coin", "gold cash money bux coin", () => {
    targets.forEach((pl) => { pl.bux += 1000000; });
    devCommit(true, "+1m coin");
  });
  add("act", "refill nrg + guns", "nrg energy reload gun fire", () => {
    targets.forEach((pl) => {
      pl.energy = Math.max(pl.energy, getEffectiveMaxEnergy(pl));
      ensurePlayerGuns(pl).forEach((g) => { g.firedThisTurn = false; g.firesThisTurn = 0; });
    });
    devCommit(true, "refilled");
  });
  add("act", "god mode preset", "op cheat immortal plot armor", () => {
    targets.forEach((pl) => {
      pl.maxHp = Math.max(pl.maxHp, 99999); pl.hp = pl.maxHp; pl.bux = Math.max(pl.bux, 9999999);
      pl.baseMaxEnergy = Math.max(pl.baseMaxEnergy, 20); pl.energy = pl.baseMaxEnergy;
      ["god_mode", "instaloader", "dual_wield_god", "nuclear_dice", "one_punch", "forge_heart", "molten_trigger", "necromancer_ring"].forEach((id) => {
        if (!pl.relics.includes(id)) pl.relics.push(id);
      });
    });
    devCommit(true, "god mode");
  });
  add("act", "open map (any node)", "map teleport warp node", () => {
    accountState.devFreeMap = true;
    if (!state.stageMap) state.stageMap = generateStageMap((act.act - 1) * 7 + 1);
    closeDevModal(); openMapOverlay(true);
  });
  add("act", "open shop", "merchant buy coles", () => { devClearAllPending(); closeDevModal(); openShopNode(); });
  add("act", "open gunsmith", "forge upgrade mag grip", () => { devClearAllPending(); closeDevModal(); openGunsmithNode(); });
  add("act", "open campfire", "rest heal camp", () => { devClearAllPending(); closeDevModal(); openCampfireNode(); });
  add("act", "save snap", "checkpoint backup undo", devSaveSnapshot);
  add("act", "load snap", "restore undo retry", devRestoreSnapshot);

  [
    { label: "mega goose (s1)", id: "boss_megagoose", w: 7 },
    { label: "final manager (s2)", id: "boss_manager", w: 14 },
    { label: "tax auditor (s3)", id: "boss_irs", w: 21 },
    { label: "satan (s4)", id: "boss_satan", w: 28 },
    { label: "god (s5)", id: "boss_god", w: 35 },
    { label: "coles merchant", id: "boss_merchant", w: state.wave, merch: true },
    { label: "gunsmith", id: "boss_gunsmith", w: state.wave, smith: true }
  ].forEach((bs) => {
    add("boss", bs.label, `boss ${bs.id}`, () => {
      devClearAllPending(); closeDevModal();
      startCustomBattle(bs.w, {
        enemies: [{ typeId: bs.id, rank: "boss", variants: [] }],
        nodeType: "boss",
        bannerText: `${bs.label.toUpperCase()}!!`,
        isMerchantFight: Boolean(bs.merch),
        isGunsmithFight: Boolean(bs.smith),
        participants: [accountState.devPlayerIdx]
      });
    });
  });

  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 21, 50, 100].forEach((s) => {
    const w = (s - 1) * 7 + 1;
    const inf = getActInfo(w);
    add("stage", `s${s}: ${inf.name.toLowerCase()} (w${w})`, `stage s${s} w${w} ${inf.name}`, () => devJumpToWave(w, "fight", true));
  });

  Object.values(CARD_LIBRARY).forEach((def) => {
    add("card", `${def.name} (lv${accountState.devAddLv})`, `card ${def.id} ${def.rarity}`, () => {
      targets.forEach((pl) => {
        pl[accountState.devPileTab].push(makeCard(def.id, accountState.devAddLv));
        if (accountState.devAddAlsoDeck && accountState.devPileTab !== "masterDeck" && def.id !== "gun" && def.id !== "gun_mag") {
          pl.masterDeck.push(makeCard(def.id, accountState.devAddLv));
        }
      });
      playSfx("card", false);
      devCommit(true, `+${def.name}`);
    });
  });

  Object.values(RELIC_LIBRARY).forEach((r) => {
    add("relic", `+1 ${r.name}`, `relic ${r.id} ${r.desc}`, () => {
      targets.forEach((pl) => pl.relics.push(r.id));
      devCommit(true, `+1 ${r.name}`);
    });
  });

  Object.values(ENEMY_TYPES).forEach((et) => {
    add("spawn", `${et.name || et.id}`, `enemy ${et.id} ${et.realm || ""}`, () => {
      const ne = createEnemy(et.id, state.enemies.length, Math.max(1, state.fightsWon + 1), accountState.devSpawnRank, [...accountState.devSpawnVars]);
      ne.level = Math.max(1, accountState.devSpawnLv || 1);
      rollEnemyMoves(ne);
      state.enemies.push(ne);
      playSfx("card", false);
      devCommit(true, `+${et.name || et.id}`);
    });
  });

  MYSTERY_EVENTS.forEach((ev) => {
    add("event", `${ev.title}`, `mystery ${ev.id} ${ev.badge || ""}`, () => devLaunchEvent(ev.id));
  });

  return cmds;
}

function showDevModal(tab = null) {
  if (!isErrorDev()) return;
  if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
  ensureDevState();
  devBindHotkeys();
  if (tab) accountState.devTab = tab;

  const overlay = document.getElementById("dev-overlay");
  const shell = document.getElementById("dev-shell");
  if (!overlay || !shell) return;

  const prevBody = shell.querySelector(".dc-body");
  const prevScroll = prevBody && accountState._devLastTab === accountState.devTab ? prevBody.scrollTop : 0;
  accountState._devLastTab = accountState.devTab;

  overlay.classList.add("dc-theme");
  overlay.onclick = (e) => {
    if (e.target === overlay) closeDevModal();
  };

  const p = state.players[accountState.devPlayerIdx] || state.players[0];
  const targets = devTargetPlayers();
  const act = typeof getActInfo === "function" ? getActInfo(state.wave || 1) : { act: 1, name: "2AM CARPARK", loop: 1 };
  const threat = typeof getPartyThreatBonus === "function" ? getPartyThreatBonus() : 0;
  const pTier = typeof window.getPowerTier === "function" ? window.getPowerTier(p, livingEnemies()[0] || null).toUpperCase() : "STD";
  const repTitle = p && typeof getPlayerRepTitle === "function" ? getPlayerRepTitle(p) : "NOBODY";

  const softRefreshGame = () => {
    syncOnline();
    render();
  };

  const runTracked = (key, label, fn) => {
    recordDevAction(key, label, fn);
    fn();
  };

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  };

  const btn = (label, cls, fn, tipTitle, tipBody) => {
    const b = el("button", `dc-btn${cls ? " " + cls : ""}`, label);
    b.type = "button";
    b.onclick = fn;
    if (tipTitle) attachDevTip(b, tipTitle, tipBody || "");
    return b;
  };

  const section = (title, rightEl = null) => {
    const card = el("div", "dc-card");
    const head = el("div", "dc-card-head");
    head.appendChild(el("span", "dc-card-title", title));
    if (rightEl) head.appendChild(rightEl);
    card.appendChild(head);
    const content = el("div", "dc-card-body");
    card.appendChild(content);
    return { card, body: content };
  };

  const numRow = (label, val, min, max, onChange, chips = null) => {
    const wrap = el("div", "dc-stat");
    wrap.appendChild(el("span", "dc-stat-lbl", label));
    const ctrl = el("div", "dc-stat-ctrl");
    const inp = document.createElement("input");
    inp.type = "number";
    inp.className = "dc-num";
    if (min !== null && min !== undefined && min !== -Infinity) inp.min = String(min);
    const hasMax = max !== null && max !== undefined && max !== Infinity;
    if (hasMax) inp.max = String(max);
    inp.value = String(val);
    const applyVal = (raw) => {
      let n = Number(raw);
      if (Number.isNaN(n)) n = 0;
      if (min !== null && min !== undefined && min !== -Infinity) n = Math.max(min, n);
      if (hasMax) n = Math.min(max, n);
      inp.value = String(n);
      onChange(n);
    };
    inp.onchange = () => applyVal(inp.value);
    ctrl.appendChild(inp);
    if (Array.isArray(chips) && chips.length > 0) {
      const chipWrap = el("div", "dc-step-chips");
      chips.forEach((c) => {
        const cb = el("button", "dc-chip", c.l);
        cb.type = "button";
        cb.onclick = () => {
          const next = c.set !== undefined ? c.set : (Number(inp.value) || 0) + (c.d || 0);
          applyVal(next);
          softRefreshGame();
        };
        chipWrap.appendChild(cb);
      });
      ctrl.appendChild(chipWrap);
    }
    wrap.appendChild(ctrl);
    return wrap;
  };

  const miniNum = (label, val, min, max, onChange) => {
    const w = el("label", "dc-mini-field");
    w.appendChild(el("span", "dc-mini-lbl", label));
    const inp = document.createElement("input");
    inp.type = "number";
    inp.className = "dc-num dc-num-sm";
    if (min !== null && min !== undefined && min !== -Infinity) inp.min = String(min);
    if (max !== null && max !== undefined && max !== Infinity) inp.max = String(max);
    inp.value = String(val);
    inp.onchange = () => {
      let n = Number(inp.value) || 0;
      if (min !== null && min !== undefined && min !== -Infinity) n = Math.max(min, n);
      if (max !== null && max !== undefined && max !== Infinity) n = Math.min(max, n);
      inp.value = String(n);
      onChange(n);
    };
    w.appendChild(inp);
    return w;
  };

  shell.innerHTML = "";
  shell.className = "dev-shell dc-shell";

  const sidebar = el("aside", "dc-sidebar");
  const brand = el("div", "dc-brand");
  brand.appendChild(el("div", "dc-brand-title", "DEV"));
  brand.appendChild(el("div", "dc-brand-sub", `W${state.wave} · S${act.act} L${act.loop || 1}`));
  brand.appendChild(el("div", "dc-brand-tag", `${act.name}`));
  sidebar.appendChild(brand);

  const nav = el("nav", "dc-nav");
  const navRelicCount = p ? new Set(p.relics).size : 0;
  [
    { id: "play", key: "1", label: "play" },
    { id: "player", key: "2", label: "player" },
    { id: "cards", key: "3", label: "cards" },
    { id: "relics", key: "4", label: "relics", count: navRelicCount },
    { id: "arena", key: "5", label: "arena", count: state.enemies.length },
    { id: "world", key: "6", label: "world" }
  ].forEach((t) => {
    const b = el("button", `dc-nav-btn${accountState.devTab === t.id ? " active" : ""}`);
    b.type = "button";
    const cHtml = t.count !== undefined ? `<span class="dc-nav-cnt">${t.count}</span>` : "";
    b.innerHTML = `<span class="dc-nav-lbl">${escapeHtml(t.label)}${cHtml}</span><kbd>${t.key}</kbd>`;
    b.onclick = () => showDevModal(t.id);
    nav.appendChild(b);
  });
  sidebar.appendChild(nav);

  const sideQuick = el("div", "dc-side-quick");
  sideQuick.appendChild(el("div", "dc-side-title", "quick"));
  sideQuick.appendChild(btn("revive + heal", "dc-green dc-full", () => runTracked("revive", "revive", devReviveAll)));
  sideQuick.appendChild(btn("refill nrg/guns", "dc-blue dc-full", () => runTracked("refill", "refill", () => {
    targets.forEach((pl) => {
      pl.energy = Math.max(pl.energy, getEffectiveMaxEnergy(pl));
      ensurePlayerGuns(pl).forEach((g) => { g.firedThisTurn = false; g.firesThisTurn = 0; });
    });
    softRefreshGame();
    showDevToast("refilled");
  })));
  sideQuick.appendChild(btn("kill all", "dc-red dc-full", () => {
    state.enemies.forEach((en) => { en.hp = 0; en.dialog = "x_x"; en.deathStamp = "DEV'D!"; });
    closeDevModal(); checkBattleEnd(); syncOnline(); render();
  }));
  sideQuick.appendChild(btn("free map", "dc-amber dc-full", () => {
    accountState.devFreeMap = true;
    if (!state.stageMap) state.stageMap = generateStageMap((act.act - 1) * 7 + 1);
    closeDevModal(); openMapOverlay(true);
  }));
  sideQuick.appendChild(btn("unstick", "dc-ghost dc-full", () => {
    state.busy = false; state.gameOver = null; softRefreshGame(); showDevToast("unstuck");
  }));
  sidebar.appendChild(sideQuick);

  const snapMeta = window._devSnapshotMeta;
  const sideSnap = el("div", "dc-side-quick");
  sideSnap.appendChild(el("div", "dc-side-title", "snap"));
  const snapRow = el("div", "dc-row-tight");
  snapRow.appendChild(btn("save", "dc-ghost dc-grow", devSaveSnapshot, "save snap", "ctrl+s"));
  const rstBtn = btn(snapMeta ? `w${snapMeta.wave}` : "load", "dc-amber dc-grow", devRestoreSnapshot, "load snap", "revert run");
  rstBtn.disabled = !window._devSnapshot;
  snapRow.appendChild(rstBtn);
  sideSnap.appendChild(snapRow);
  sidebar.appendChild(sideSnap);
  shell.appendChild(sidebar);

  const main = el("div", "dc-main");
  const topbar = el("header", "dc-topbar");

  const cmdWrap = el("div", "dc-cmd-wrap");
  const cmdInp = document.createElement("input");
  cmdInp.id = "dc-cmd-input";
  cmdInp.className = "dc-cmd-input";
  cmdInp.placeholder = "search / jump... (ctrl+k)";
  cmdWrap.appendChild(cmdInp);
  const cmdDrop = el("div", "dc-cmd-drop hidden");
  cmdWrap.appendChild(cmdDrop);
  topbar.appendChild(cmdWrap);

  const topCtrls = el("div", "dc-top-ctrls");
  if (state.players.length > 1) {
    const pSel = el("select", "dc-select");
    state.players.forEach((pl, i) => {
      const o = document.createElement("option");
      o.value = String(i);
      o.textContent = pl.name;
      if (i === accountState.devPlayerIdx) o.selected = true;
      pSel.appendChild(o);
    });
    pSel.onchange = () => { accountState.devPlayerIdx = Number(pSel.value); showDevModal(accountState.devTab); };
    topCtrls.appendChild(pSel);
    topCtrls.appendChild(btn(accountState.devApplyAll ? "all players" : "target: 1", accountState.devApplyAll ? "dc-accent" : "dc-ghost", () => {
      accountState.devApplyAll = !accountState.devApplyAll;
      showDevModal(accountState.devTab);
    }));
  }
  const toast = el("div", "dc-toast hidden");
  toast.id = "dev-toast";
  topCtrls.appendChild(toast);
  topCtrls.appendChild(btn("✕", "dc-close", closeDevModal, "close", "f9 / esc"));
  topbar.appendChild(topCtrls);
  main.appendChild(topbar);

  let cachedCmds = null;
  let activeCmds = [];
  const renderCmds = () => {
    const raw = (cmdInp.value || "").trim().toLowerCase();
    if (!raw) { cmdDrop.classList.add("hidden"); cmdDrop.innerHTML = ""; activeCmds = []; return; }
    if (!cachedCmds) cachedCmds = devBuildCommands(p, targets, act);
    activeCmds = [];
    const wMatch = raw.match(/^w(\d+)$/);
    if (wMatch) {
      const wn = Number(wMatch[1]);
      activeCmds.push({ group: "jump", label: `wave ${wn} (fight)`, fn: () => devJumpToWave(wn, "fight", true) });
      activeCmds.push({ group: "jump", label: `wave ${wn} (map)`, fn: () => devJumpToWave(wn, "map", true) });
    }
    const sMatch = raw.match(/^s(\d+)$/);
    if (sMatch) {
      const sn = Number(sMatch[1]);
      const wn = (sn - 1) * 7 + 1;
      activeCmds.push({ group: "jump", label: `stage ${sn} (w${wn})`, fn: () => devJumpToWave(wn, "fight", true) });
    }
    for (let i = 0; i < cachedCmds.length && activeCmds.length < 12; i++) {
      if (cachedCmds[i].keywords.includes(raw)) activeCmds.push(cachedCmds[i]);
    }
    cmdDrop.innerHTML = "";
    if (activeCmds.length === 0) {
      cmdDrop.appendChild(el("div", "dc-cmd-empty", "nothing found"));
    } else {
      activeCmds.forEach((c, idx) => {
        const row = el("button", `dc-cmd-item${idx === 0 ? " is-first" : ""}`);
        row.type = "button";
        row.innerHTML = `<span class="dc-cmd-grp">${escapeHtml(c.group)}</span><span>${escapeHtml(c.label)}</span>`;
        row.onmousedown = (ev) => {
          ev.preventDefault();
          cmdInp.value = "";
          cmdDrop.classList.add("hidden");
          c.fn();
        };
        cmdDrop.appendChild(row);
      });
    }
    cmdDrop.classList.remove("hidden");
  };
  cmdInp.oninput = renderCmds;
  cmdInp.onkeydown = (ev) => {
    if (ev.key === "Enter" && activeCmds.length > 0) {
      ev.preventDefault();
      cmdInp.value = "";
      cmdDrop.classList.add("hidden");
      activeCmds[0].fn();
    } else if (ev.key === "Escape") {
      ev.stopPropagation();
      cmdInp.value = "";
      cmdDrop.classList.add("hidden");
      cmdInp.blur();
    }
  };
  cmdInp.onblur = () => setTimeout(() => cmdDrop.classList.add("hidden"), 150);

  const infoStrip = el("div", "dc-info-strip");
  const statsSpan = el("div", "dc-info-pills");
  [
    repTitle,
    `tier ${pTier}`,
    `threat +${threat}`,
    `risk ${(state.nodeRisk || "normal").toUpperCase()}`,
    `anom ${(state.stageAnomaly || "none").toUpperCase()}`,
    `lines ${typeof getAllDialogueCatalog === "function" ? Object.values(getAllDialogueCatalog()).reduce((s, a) => s + a.length, 0) : 0}`
  ].forEach((txt) => statsSpan.appendChild(el("span", "dc-info-pill", txt)));
  infoStrip.appendChild(statsSpan);
  if (window._devRecent.length > 0) {
    const rec = el("div", "dc-recent");
    rec.appendChild(el("span", "dc-recent-lbl", "recent:"));
    window._devRecent.forEach((r) => rec.appendChild(btn(r.label, "dc-chip-btn", () => r.fn())));
    infoStrip.appendChild(rec);
  }
  main.appendChild(infoStrip);

  const body = el("div", "dc-body");
  main.appendChild(body);
  shell.appendChild(main);

  if (accountState.devTab === "play") {
    const subRow = el("div", "dc-subtabs");
    [
      { id: "jump", label: "jump + map" },
      { id: "bosses", label: "bosses + scenes" },
      { id: "mods", label: "mods + events" }
    ].forEach((st) => {
      subRow.appendChild(btn(st.label, accountState.devPlaySub === st.id ? "dc-amber" : "dc-ghost", () => {
        accountState.devPlaySub = st.id;
        showDevModal("play");
      }));
    });
    body.appendChild(subRow);

    if (accountState.devPlaySub === "jump") {
      const stageSec = section("wave / stage");
      const jRow1 = el("div", "dc-grid-4");
      let jumpW = state.wave;
      let jumpS = act.act;
      jRow1.appendChild(miniNum("wave", state.wave, 1, Infinity, (v) => {
        jumpW = v; state.wave = v;
        const stStart = Math.floor((v - 1) / 7) * 7 + 1;
        const col = (v - 1) % 7;
        if (!state.stageMap || state.stageMap.startWave !== stStart) state.stageMap = generateStageMap(stStart);
        state.stageMap.currentCol = col; state.stageMap.currentIdx = 0;
        state.stageMap.visited = []; for (let c = 0; c <= col; c++) state.stageMap.visited.push(`${c}-0`);
        softRefreshGame();
      }));
      jRow1.appendChild(miniNum("stage", act.act, 1, Infinity, (v) => {
        jumpS = v; const w = (v - 1) * 7 + 1; jumpW = w;
        state.wave = w;
        if (accountState.devSyncFights) state.fightsWon = Math.max(0, w - 1);
        state.stageMap = generateStageMap(w);
        state.stageMap.currentCol = 0; state.stageMap.currentIdx = 0; state.stageMap.visited = ["0-0"];
        devCommit(true, `stage ${v}`);
      }));
      jRow1.appendChild(miniNum("fights", state.fightsWon, 0, Infinity, (v) => { state.fightsWon = v; softRefreshGame(); }));
      jRow1.appendChild(btn(`sync: ${accountState.devSyncFights ? "on" : "off"}`, accountState.devSyncFights ? "dc-green" : "dc-ghost", () => {
        accountState.devSyncFights = !accountState.devSyncFights; showDevModal("play");
      }));
      stageSec.body.appendChild(jRow1);

      const jRow2 = el("div", "dc-grid-5");
      jRow2.appendChild(btn("-1 stage", "dc-ghost", () => devJumpToWave(Math.max(1, (act.act - 2) * 7 + 1), "fight")));
      jRow2.appendChild(btn("+1 stage", "dc-blue", () => devJumpToWave(act.act * 7 + 1, "fight")));
      jRow2.appendChild(btn("+5 stages", "dc-accent", () => devJumpToWave((act.act + 4) * 7 + 1, "fight")));
      jRow2.appendChild(btn("fight", "dc-green", () => devJumpToWave(jumpW, "fight")));
      jRow2.appendChild(btn("boss", "dc-red", () => devJumpToWave(jumpS * 7, "boss")));
      stageSec.body.appendChild(jRow2);

      const realmGrid = el("div", "dc-grid-btns dc-grid-wide");
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 21, 50, 100].forEach((s) => {
        const w = (s - 1) * 7 + 1;
        const inf = getActInfo(w);
        realmGrid.appendChild(btn(
          `S${s}: ${inf.name}`,
          act.act === s ? "dc-amber" : inf.stageSlot === 4 ? "dc-red-soft" : inf.stageSlot === 5 ? "dc-amber-soft" : "dc-ghost",
          (e) => devJumpToWave(w, e && e.shiftKey ? "map" : "fight"),
          `s${s} (w${w}-${w + 6})`,
          "click: fight | shift+click: map"
        ));
      });
      stageSec.body.appendChild(realmGrid);
      body.appendChild(stageSec.card);

      const mapSec = section("map jump", btn("open full map", "dc-amber", () => {
        accountState.devFreeMap = true;
        if (!state.stageMap) state.stageMap = generateStageMap((act.act - 1) * 7 + 1);
        closeDevModal(); openMapOverlay(true);
      }));
      const curMap = state.stageMap || generateStageMap((act.act - 1) * 7 + 1);
      if (!state.stageMap) state.stageMap = curMap;
      const mm = el("div", "dc-minimap");
      curMap.cols.forEach((colNodes, cIdx) => {
        const col = el("div", "dc-mm-col");
        col.appendChild(el("div", `dc-mm-head${cIdx === 6 ? " is-boss" : ""}`, `W${curMap.startWave + cIdx}`));
        colNodes.forEach((nd, nIdx) => {
          const isHere = curMap.currentCol === cIdx && curMap.currentIdx === nIdx;
          const nCls = isHere ? "dc-amber" : nd.type === "boss" ? "dc-red" : nd.type === "gunsmith" ? "dc-accent" : nd.type === "shop" || nd.type === "campfire" ? "dc-green-soft" : nd.type === "elite" ? "dc-blue-soft" : "dc-ghost";
          col.appendChild(btn(nd.title, `${nCls} dc-mm-node`, () => {
            if (typeof devJumpToMapNode === "function") devJumpToMapNode(cIdx, nIdx);
            else devJumpToWave(curMap.startWave + cIdx, nd.type === "boss" ? "boss" : "fight");
          }));
        });
        mm.appendChild(col);
      });
      mapSec.body.appendChild(mm);

      const mapTools = el("div", "dc-row");
      mapTools.appendChild(btn("regen map", "dc-blue", () => { state.stageMap = generateStageMap((act.act - 1) * 7 + 1); devCommit(true, "regen'd"); }));
      ["gunsmith", "shop", "campfire", "event", "elite"].forEach((nt) => {
        mapTools.appendChild(btn(`next: ${nt}`, "dc-ghost", () => {
          const nc = Math.min(5, Math.max(0, curMap.currentCol + 1));
          curMap.cols[nc] = curMap.cols[nc].map((n, i) => {
            const m = makeMapNode(nt, nc, i, curMap.cols[nc].length);
            m.next = n.next;
            return m;
          });
          devCommit(true, `w${curMap.startWave + nc} -> ${nt}`);
        }));
      });
      mapSec.body.appendChild(mapTools);
      body.appendChild(mapSec.card);
    } else if (accountState.devPlaySub === "bosses") {
      const bossSec = section("bosses");
      const bGrid = el("div", "dc-grid-btns dc-grid-wide");
      [
        { label: "mega goose (s1)", fn: () => { devClearAllPending(); closeDevModal(); startCustomBattle(7, { enemies: [{ typeId: "boss_megagoose", rank: "boss", variants: [] }], nodeType: "boss", bannerText: "MEGA GOOSE!!" }); }, cls: "dc-amber-soft" },
        { label: "final manager (s2)", fn: () => { devClearAllPending(); closeDevModal(); startCustomBattle(14, { enemies: [{ typeId: "boss_manager", rank: "boss", variants: [] }], nodeType: "boss", bannerText: "FINAL MANAGER!!" }); }, cls: "dc-blue-soft" },
        { label: "tax auditor (s3)", fn: () => { devClearAllPending(); closeDevModal(); startCustomBattle(21, { enemies: [{ typeId: "boss_irs", rank: "boss", variants: [] }], nodeType: "boss", bannerText: "SUPREME TAX AUDITOR!!" }); }, cls: "dc-ghost" },
        { label: "satan (s4)", fn: () => { devClearAllPending(); closeDevModal(); startCustomBattle(28, { enemies: [{ typeId: "boss_satan", rank: "boss", variants: [] }], nodeType: "boss", bannerText: "SATAN!!" }); }, cls: "dc-red" },
        { label: "god (s5)", fn: () => { devClearAllPending(); closeDevModal(); startCustomBattle(35, { enemies: [{ typeId: "boss_god", rank: "boss", variants: [] }], nodeType: "boss", bannerText: "GOD!!" }); }, cls: "dc-amber" },
        { label: "coles merchant (10m+)", fn: () => { devClearAllPending(); closeDevModal(); startCustomBattle(state.wave, { enemies: [{ typeId: "boss_merchant", rank: "boss", variants: [] }], nodeType: "boss", bannerText: "COLES MERCHANT!!", isMerchantFight: true, participants: [accountState.devPlayerIdx] }); }, cls: "dc-red" },
        { label: "gunsmith (250m+)", fn: () => { devClearAllPending(); closeDevModal(); startCustomBattle(state.wave, { enemies: [{ typeId: "boss_gunsmith", rank: "boss", variants: [] }], nodeType: "boss", bannerText: "THE GUNSMITH!!", isGunsmithFight: true, participants: [accountState.devPlayerIdx] }); }, cls: "dc-accent" }
      ].forEach((x) => bGrid.appendChild(btn(x.label, x.cls, x.fn)));
      bossSec.body.appendChild(bGrid);
      body.appendChild(bossSec.card);

      const scSec = section("scenes + drafts");
      const sGrid = el("div", "dc-grid-btns dc-grid-wide");
      [
        { label: "shop", fn: () => { devClearAllPending(); closeDevModal(); openShopNode(); }, cls: "dc-green-soft" },
        { label: "gunsmith forge", fn: () => { devClearAllPending(); closeDevModal(); openGunsmithNode(); }, cls: "dc-amber-soft" },
        { label: "campfire", fn: () => { devClearAllPending(); closeDevModal(); openCampfireNode(); }, cls: "dc-blue-soft" },
        { label: "card reward", fn: () => { devClearAllPending(); closeDevModal(); startRewardQueue(0); }, cls: "dc-ghost" },
        { label: "relic draft", fn: () => { devClearAllPending(); closeDevModal(); startRelicQueue(0, false, false, false); }, cls: "dc-ghost" },
        { label: "boss relic draft", fn: () => { devClearAllPending(); closeDevModal(); startRelicQueue(0, true, false, false); }, cls: "dc-amber-soft" },
        { label: "merchant relic draft", fn: () => { devClearAllPending(); closeDevModal(); startRelicQueue(0, true, true, false); }, cls: "dc-red-soft" },
        { label: "gunsmith relic draft", fn: () => { devClearAllPending(); closeDevModal(); startRelicQueue(0, true, false, true); }, cls: "dc-accent" },
        { label: "class picker", fn: () => { devClearAllPending(); closeDevModal(); state.pendingClassPick = { donePlayers: {} }; syncOnline(); render(); syncModalsFromState(); }, cls: "dc-ghost" },
        { label: "victory screen", fn: () => { devClearAllPending(); closeDevModal(); state.pendingVictory = true; syncOnline(); render(); syncModalsFromState(); }, cls: "dc-green-soft" },
        { label: "title screen", fn: () => { devClearAllPending(); closeDevModal(); showTitleScreen(); }, cls: "dc-ghost" }
      ].forEach((x) => sGrid.appendChild(btn(x.label, x.cls, x.fn)));
      scSec.body.appendChild(sGrid);
      body.appendChild(scSec.card);
    } else {
      const modSec = section("risk / anomaly / presets");
      const rRow = el("div", "dc-row");
      ["easy", "normal", "hard"].forEach((rk) => {
        rRow.appendChild(btn(`risk: ${rk}`, (state.nodeRisk || "normal") === rk ? "dc-amber" : "dc-ghost", () => {
          state.nodeRisk = rk; devCommit(true, `risk -> ${rk}`);
        }));
      });
      modSec.body.appendChild(rRow);
      const aRow = el("div", "dc-row");
      Object.values(STAGE_ANOMALIES || { none: { id: "none", label: "none", desc: "" } }).forEach((an) => {
        aRow.appendChild(btn((an.label || "none").toLowerCase(), (state.stageAnomaly || "none") === an.id ? "dc-accent" : "dc-ghost", () => {
          state.stageAnomaly = an.id; devCommit(true, an.label || "none");
        }, an.label || "none", an.desc));
      });
      modSec.body.appendChild(aRow);
      const pRow = el("div", "dc-row");
      pRow.appendChild(btn("normal reset", "dc-ghost", () => {
        targets.forEach((pl) => {
          pl.maxHp = 40; pl.hp = 40; pl.block = 0; pl.bux = 30; pl.baseMaxEnergy = 3; pl.energy = 3; pl.relics = [];
          pl.guns = [createGun({ bullets: 1 })]; devSyncGunCards(pl);
        });
        devCommit(true, "reset");
      }));
      pRow.appendChild(btn("endgame build", "dc-blue", () => {
        targets.forEach((pl) => {
          pl.maxHp = 120; pl.hp = 120; pl.bux = 500; pl.baseMaxEnergy = 5; pl.energy = 5;
          ["speedloader", "brass_knuckles", "espresso", "extra_pocket", "greasy_pan", "angel_wings", "devils_pitchfork"].forEach((id) => { if (!pl.relics.includes(id)) pl.relics.push(id); });
          pl.guns = [createGun({ hasMag: true, grip: true, maxBullets: 30, maxBlue: 3, magNormal: 18, magBlue: 2, bulletDmgTier: 1 })];
          devSyncGunCards(pl);
        });
        devCommit(true, "endgame");
      }));
      pRow.appendChild(btn("boss hunter", "dc-red", () => {
        targets.forEach((pl) => {
          pl.maxHp = 5000; pl.hp = 5000; pl.bux = 250000; pl.baseMaxEnergy = 10; pl.energy = 10;
          ["forge_heart", "eternal_blueprint", "molten_trigger", "smith_apron", "coles_manager_key", "infinite_apron", "loyalty_platinum", "slag_furnace"].forEach((id) => { if (!pl.relics.includes(id)) pl.relics.push(id); });
          pl.guns = [createGun({ hasMag: true, grip: true, maxBullets: 99, maxBlue: 99, magNormal: 99, magBlue: 99, bulletDmgTier: 8 })];
          devSyncGunCards(pl);
        });
        devCommit(true, "boss hunter");
      }));
      pRow.appendChild(btn("god mode", "dc-accent", () => {
        targets.forEach((pl) => {
          pl.maxHp = 99999; pl.hp = 99999; pl.bux = 9999999; pl.baseMaxEnergy = 20; pl.energy = 20;
          ["god_mode", "instaloader", "dual_wield_god", "nuclear_dice", "one_punch", "forge_heart", "molten_trigger", "necromancer_ring"].forEach((id) => { if (!pl.relics.includes(id)) pl.relics.push(id); });
        });
        devCommit(true, "god mode");
      }));
      pRow.appendChild(btn("force save", "dc-green-soft", () => { if (typeof autoSaveRun === "function") autoSaveRun(true); showDevToast("saved"); }));
      pRow.appendChild(btn("export json", "dc-ghost", () => { if (typeof exportSaveFile === "function") exportSaveFile(accountState.activeSlot); }));
      modSec.body.appendChild(pRow);
      body.appendChild(modSec.card);

      const evSec = section(`events (${MYSTERY_EVENTS.length})`);
      const evGrid = el("div", "dc-grid-btns dc-grid-wide");
      [...MYSTERY_EVENTS].sort((a, b) => a.title.localeCompare(b.title)).forEach((ev) => {
        evGrid.appendChild(btn(ev.title, "dc-ghost", () => devLaunchEvent(ev.id), ev.title, ev.text));
      });
      evSec.body.appendChild(evGrid);
      body.appendChild(evSec.card);
    }
  } else if (accountState.devTab === "player" && p) {
    const clsSec = section(`class (${(CLASS_LIBRARY[p.classId] || {}).name || p.classId})`, btn("load starter deck", "dc-blue", () => {
      const cls = CLASS_LIBRARY[p.classId] || CLASS_LIBRARY.goofball;
      targets.forEach((pl) => {
        pl.masterDeck = cls.deck.map((id) => makeCard(id, 1));
        pl.drawPile = shuffle(pl.masterDeck.map((c) => makeCard(c.id, c.level)));
        pl.discardPile = [];
      });
      devCommit(true, `loaded ${cls.name}`);
    }));
    const clsRow = el("div", "dc-row");
    Object.values(CLASS_LIBRARY).sort((a, b) => a.name.localeCompare(b.name)).forEach((cls) => {
      clsRow.appendChild(btn(`${cls.name}`, p.classId === cls.id ? "dc-amber" : "dc-ghost", () => {
        targets.forEach((pl) => { pl.classId = cls.id; });
        devCommit(true, cls.name);
      }, cls.name, `${cls.passiveName}: ${cls.passiveDesc}`));
    });
    clsSec.body.appendChild(clsRow);
    body.appendChild(clsSec.card);

    const stSec = section("stats");
    const stList = el("div", "dc-stat-list");
    stList.appendChild(numRow("hp", p.hp, 0, Infinity, (v) => { targets.forEach((pl) => { if (v > pl.maxHp) pl.maxHp = v; pl.hp = v; }); softRefreshGame(); }, [{ l: "1", set: 1 }, { l: "40", set: 40 }, { l: "1k", set: 1000 }, { l: "1m", set: 1e6 }, { l: "max", set: p.maxHp }]));
    stList.appendChild(numRow("max hp", p.maxHp, 1, Infinity, (v) => { targets.forEach((pl) => { pl.maxHp = v; pl.hp = Math.min(pl.hp, v); }); softRefreshGame(); }, [{ l: "40", set: 40 }, { l: "1k", set: 1000 }, { l: "1m", set: 1e6 }, { l: "1b", set: 1e9 }, { l: "10qi", set: 1e19 }]));
    stList.appendChild(numRow("block", p.block, 0, Infinity, (v) => { targets.forEach((pl) => { pl.block = v; }); softRefreshGame(); }, [{ l: "0", set: 0 }, { l: "+50", d: 50 }, { l: "+1k", d: 1000 }, { l: "+1m", d: 1e6 }]));
    stList.appendChild(numRow("nrg", p.energy, 0, Infinity, (v) => { targets.forEach((pl) => { pl.energy = v; }); softRefreshGame(); }, [{ l: "0", set: 0 }, { l: "+3", d: 3 }, { l: "+10", d: 10 }, { l: "+100", d: 100 }]));
    stList.appendChild(numRow("max nrg", p.baseMaxEnergy, 1, Infinity, (v) => { targets.forEach((pl) => { pl.baseMaxEnergy = v; }); softRefreshGame(); }, [{ l: "3", set: 3 }, { l: "6", set: 6 }, { l: "10", set: 10 }, { l: "50", set: 50 }]));
    stList.appendChild(numRow("le coin", p.bux, 0, Infinity, (v) => { targets.forEach((pl) => { pl.bux = v; }); softRefreshGame(); }, [{ l: "0", set: 0 }, { l: "+1k", d: 1000 }, { l: "+1m", d: 1e6 }, { l: "1t", set: 1e12 }]));
    stList.appendChild(numRow("hand cap+", p.bonusMaxHandSize || 0, -5, 50, (v) => { targets.forEach((pl) => { pl.bonusMaxHandSize = v; }); softRefreshGame(); }, [{ l: "0", set: 0 }, { l: "+5", d: 5 }, { l: "+20", d: 20 }]));
    stSec.body.appendChild(stList);

    if (!p.fightPowers) p.fightPowers = { bunningsSnag: 0, tinfoilHat: 0, pyramidScheme: 0 };
    const statusGrid = el("div", "dc-grid-4");
    [
      miniNum("evd", p.evadeCharges || 0, 0, 99, (v) => { targets.forEach((pl) => { pl.evadeCharges = v; }); softRefreshGame(); }),
      miniNum("stun", p.statuses.stunned, 0, 99, (v) => { targets.forEach((pl) => { pl.statuses.stunned = v; }); softRefreshGame(); }),
      miniNum("psn", p.statuses.poisoned, 0, 99, (v) => { targets.forEach((pl) => { pl.statuses.poisoned = v; }); softRefreshGame(); }),
      miniNum("annoy", p.statuses.annoyed, 0, 9999, (v) => { targets.forEach((pl) => { pl.statuses.annoyed = v; }); softRefreshGame(); }),
      miniNum("atk+", p.statuses.annoyedAtk, 0, Infinity, (v) => { targets.forEach((pl) => { pl.statuses.annoyedAtk = v; }); softRefreshGame(); }),
      miniNum("snag", p.fightPowers.bunningsSnag || 0, 0, Infinity, (v) => { targets.forEach((pl) => { if (!pl.fightPowers) pl.fightPowers = {}; pl.fightPowers.bunningsSnag = v; }); softRefreshGame(); }),
      miniNum("foil", p.fightPowers.tinfoilHat || 0, 0, Infinity, (v) => { targets.forEach((pl) => { if (!pl.fightPowers) pl.fightPowers = {}; pl.fightPowers.tinfoilHat = v; }); softRefreshGame(); }),
      miniNum("pyra", p.fightPowers.pyramidScheme || 0, 0, Infinity, (v) => { targets.forEach((pl) => { if (!pl.fightPowers) pl.fightPowers = {}; pl.fightPowers.pyramidScheme = v; }); softRefreshGame(); })
    ].forEach((x) => statusGrid.appendChild(x));
    stSec.body.appendChild(statusGrid);

    const statusBtns = el("div", "dc-row");
    statusBtns.appendChild(btn(`cringe: ${p.statuses.embarrassed > 0 ? "on" : "off"}`, p.statuses.embarrassed > 0 ? "dc-red" : "dc-ghost", () => {
      const next = p.statuses.embarrassed > 0 ? 0 : 1;
      targets.forEach((pl) => { pl.statuses.embarrassed = next; });
      devCommit();
    }));
    statusBtns.appendChild(btn("clear statuses", "dc-red-soft", () => {
      targets.forEach((pl) => { pl.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 }; });
      devCommit(true, "cleared");
    }));
    stSec.body.appendChild(statusBtns);
    body.appendChild(stSec.card);

    const gunBar = el("div", "dc-row-tight");
    gunBar.appendChild(btn("+ rev", "dc-green-soft", () => { p.guns.push(createGun({ bullets: 1 })); devSyncGunCards(p); devCommit(true, "+rev"); }));
    gunBar.appendChild(btn("+ mag 30/3", "dc-blue-soft", () => { p.guns.push(createGun({ hasMag: true, grip: true, maxBullets: 30, maxBlue: 3, magNormal: 15, magBlue: 2 })); devSyncGunCards(p); devCommit(true, "+mag"); }));
    gunBar.appendChild(btn("+ god mag", "dc-accent", () => { p.guns.push(createGun({ hasMag: true, grip: true, maxBullets: 99, maxBlue: 99, magNormal: 99, magBlue: 99, bulletDmgTier: 8 })); devSyncGunCards(p); devCommit(true, "+god mag"); }));
    gunBar.appendChild(btn("max all", "dc-amber", () => {
      p.guns.forEach((g) => {
        g.grip = true; g.firedThisTurn = false; g.firesThisTurn = 0;
        if (g.hasMag) { g.maxBullets = 99; g.maxBlue = 99; g.magNormal = 99; g.magBlue = 99; }
        else { g.bullets = 6; g.maxBlue = 2; g.bluePositions = [1, 2]; }
      });
      devSyncGunCards(p); devCommit(true, "maxed");
    }));
    gunBar.appendChild(btn("clear", "dc-red-soft", () => { p.guns = []; devSyncGunCards(p); devCommit(true, "cleared"); }));
    const gunSec = section(`guns (${ensurePlayerGuns(p).length})`, gunBar);

    p.guns.forEach((g, gIdx) => {
      const gCard = el("div", "dc-gun-row");
      const imgs = el("div", "dc-gun-imgs");
      const gi = document.createElement("img"); gi.loading = "lazy"; gi.decoding = "async";
      gi.src = toWebpPath(getGunImagePath(p, g));
      imgs.appendChild(gi);
      if (g.hasMag) {
        const mi = document.createElement("img"); mi.loading = "lazy"; mi.decoding = "async";
        mi.src = toWebpPath(getMagImagePath(g));
        imgs.appendChild(mi);
      }
      gCard.appendChild(imgs);

      const gInfo = el("div", "dc-gun-info");
      if (g.hasMag) {
        const mRow = el("div", "dc-grid-num");
        mRow.appendChild(miniNum("norm", g.magNormal, 0, 99, (v) => { g.magNormal = v; syncLegacyGunFields(p); softRefreshGame(); }));
        mRow.appendChild(miniNum("blue", g.magBlue, 0, 99, (v) => { g.magBlue = v; syncLegacyGunFields(p); softRefreshGame(); }));
        mRow.appendChild(miniNum("cap n", g.maxBullets, 1, 99, (v) => { g.maxBullets = v; softRefreshGame(); }));
        mRow.appendChild(miniNum("cap b", g.maxBlue, 1, 99, (v) => { g.maxBlue = v; softRefreshGame(); }));
        gInfo.appendChild(mRow);
      } else {
        const chRow = el("div", "dc-row-tight");
        for (let i = 1; i <= 6; i++) {
          const isLoaded = i <= g.bullets;
          const isBlue = g.bluePositions.includes(i) && isLoaded;
          const cb = btn(String(i), isBlue ? "dc-blue" : isLoaded ? "dc-amber" : "dc-ghost", () => {
            if (!isLoaded) g.bullets = i;
            else if (isBlue) g.bluePositions = g.bluePositions.filter((x) => x !== i);
            else if (g.bluePositions.length < 2) g.bluePositions = [...g.bluePositions, i].sort((a, b) => a - b);
            else g.bluePositions = [g.bluePositions[1], i].sort((a, b) => a - b);
            if (g.bluePositions.length > g.maxBlue) g.maxBlue = g.bluePositions.length;
            syncLegacyGunFields(p); devCommit();
          });
          cb.style.width = "32px";
          chRow.appendChild(cb);
        }
        gInfo.appendChild(chRow);
      }
      const gRow = el("div", "dc-row");
      gRow.appendChild(btn(`#${gIdx + 1} grip:${g.grip ? "on" : "off"}`, g.grip ? "dc-green" : "dc-ghost", () => { g.grip = !g.grip; devCommit(); }));
      gRow.appendChild(btn(g.hasMag ? "mag" : "rev", g.hasMag ? "dc-blue" : "dc-amber", () => {
        g.hasMag = !g.hasMag;
        if (g.hasMag) { g.maxBullets = 30; g.maxBlue = 3; g.magNormal = g.bullets || 0; g.magBlue = g.bluePositions.length; }
        else { g.maxBullets = 6; g.maxBlue = 2; g.bullets = Math.min(6, g.magNormal + g.magBlue); g.bluePositions = g.magBlue > 0 ? [1] : []; }
        devSyncGunCards(p); devCommit();
      }));
      if (g.hasMag) gRow.appendChild(btn("99/99", "dc-amber", () => { g.maxBullets = 99; g.maxBlue = 99; g.magNormal = 99; g.magBlue = 99; syncLegacyGunFields(p); devCommit(true); }));
      gRow.appendChild(miniNum(`dmg(${fmtBigNum(getGunBulletDamage(p, g))})`, g.bulletDmgTier || 0, 0, 18, (v) => { g.bulletDmgTier = v; devCommit(true); }));
      [0, 1, 4, 8, 12, 18].forEach((dt) => gRow.appendChild(btn(`t${dt}`, (g.bulletDmgTier || 0) === dt ? "dc-accent" : "dc-chip-btn", () => { g.bulletDmgTier = dt; devCommit(true); })));
      gRow.appendChild(btn(g.firedThisTurn ? "spent" : "ready", g.firedThisTurn ? "dc-red-soft" : "dc-green-soft", () => { g.firedThisTurn = !g.firedThisTurn; g.firesThisTurn = g.firedThisTurn ? 99 : 0; devCommit(); }));
      gRow.appendChild(btn("del", "dc-red-soft", () => { p.guns.splice(gIdx, 1); devSyncGunCards(p); devCommit(); }));
      gInfo.appendChild(gRow);
      gCard.appendChild(gInfo);
      gunSec.body.appendChild(gCard);
    });
    body.appendChild(gunSec.card);
  } else if (accountState.devTab === "cards" && p) {
    const pileMeta = [
      { id: "hand", label: "hand" },
      { id: "drawPile", label: "draw" },
      { id: "discardPile", label: "disc" },
      { id: "masterDeck", label: "deck" }
    ];
    const pileSec = section("piles");
    const pileTabs = el("div", "dc-grid-4");
    const pileBtnMap = {};
    pileMeta.forEach((pt) => {
      const pb = btn(`${pt.label} (${p[pt.id].length})`, accountState.devPileTab === pt.id ? "dc-amber" : "dc-ghost", () => {
        accountState.devPileTab = pt.id; showDevModal("cards");
      });
      pileBtnMap[pt.id] = pb;
      pileTabs.appendChild(pb);
    });
    pileSec.body.appendChild(pileTabs);

    const pileActs = el("div", "dc-grid-9");
    pileActs.appendChild(btn("draw 1", "dc-blue-soft", () => { drawCards(p, 1); devCommit(true, "drew 1"); }));
    pileActs.appendChild(btn("draw 5", "dc-blue-soft", () => { drawCards(p, 5); devCommit(true, "drew 5"); }));
    pileActs.appendChild(btn("disc->draw", "dc-ghost", () => { p.drawPile = shuffle([...p.drawPile, ...p.discardPile]); p.discardPile = []; devCommit(true, "shuffled"); }));
    pileActs.appendChild(btn("all +1", "dc-green-soft", () => { p[accountState.devPileTab].forEach((c) => { if (c.id !== "gun" && c.id !== "gun_mag") c.level = (c.level || 1) + 1; }); devCommit(true, "+1"); }));
    pileActs.appendChild(btn("all +10", "dc-green-soft", () => { p[accountState.devPileTab].forEach((c) => { if (c.id !== "gun" && c.id !== "gun_mag") c.level = (c.level || 1) + 10; }); devCommit(true, "+10"); }));
    pileActs.appendChild(btn("all +100", "dc-accent", () => { p[accountState.devPileTab].forEach((c) => { if (c.id !== "gun" && c.id !== "gun_mag") c.level = (c.level || 1) + 100; }); devCommit(true, "+100"); }));
    pileActs.appendChild(btn("merge", "dc-amber-soft", () => {
      const arr = p[accountState.devPileTab] || [];
      const groups = {}; const kept = [];
      arr.forEach((c) => {
        if (c.id === "gun" || c.id === "gun_mag") { kept.push(c); return; }
        if (!groups[c.id]) groups[c.id] = [];
        groups[c.id].push(c);
      });
      Object.keys(groups).forEach((cid) => kept.push(makeCard(cid, groups[cid].reduce((s, x) => s + (x.level || 1), 0))));
      p[accountState.devPileTab] = kept;
      devCommit(true, "merged");
    }));
    pileActs.appendChild(btn("no curses", "dc-blue-soft", () => {
      ["hand", "drawPile", "discardPile", "masterDeck"].forEach((k) => { p[k] = (p[k] || []).filter((c) => !(CARD_LIBRARY[c.id] && CARD_LIBRARY[c.id].curse)); });
      devCommit(true, "purged");
    }));
    pileActs.appendChild(btn("clear", "dc-red-soft", () => { p[accountState.devPileTab] = []; devCommit(true, "cleared"); }));
    pileSec.body.appendChild(pileActs);

    const pileGrid = el("div", "dc-pile-grid dc-scroll-sm");
    const renderPileGrid = () => {
      pileMeta.forEach((pt) => { if (pileBtnMap[pt.id]) pileBtnMap[pt.id].textContent = `${pt.label} (${p[pt.id].length})`; });
      pileGrid.innerHTML = "";
      const pileArr = p[accountState.devPileTab] || [];
      if (pileArr.length === 0) {
        pileGrid.appendChild(el("div", "dc-empty", "empty."));
        return;
      }
      pileArr.forEach((c, idx) => {
        const def = CARD_LIBRARY[c.id];
        const tile = el("div", "dc-pile-tile");
        const top = el("div", "dc-pile-top");
        const thumb = el("div", "dc-thumb", (def && def.fallbackEmoji) || "🃏");
        const imgPath = def ? (def.getImage ? def.getImage(p, c) : def.image) : null;
        if (imgPath) loadArt(imgPath, (url) => { thumb.innerHTML = `<img src="${url}" loading="lazy" decoding="async" alt="" />`; });
        const meta = el("div", "dc-tile-meta");
        const lvSpan = el("span", "dc-lv-pill", `lv ${fmtBigNum(c.level || 1)}`);
        meta.appendChild(el("strong", "", def ? def.name : c.id));
        meta.appendChild(lvSpan);
        top.appendChild(thumb);
        top.appendChild(meta);
        const acts = el("div", "dc-pile-acts");
        acts.appendChild(btn("-1", "dc-chip-btn", () => { c.level = Math.max(1, (c.level || 1) - 1); lvSpan.textContent = `lv ${fmtBigNum(c.level)}`; softRefreshGame(); }));
        acts.appendChild(btn("+1", "dc-chip-btn dc-green-soft", () => { c.level = (c.level || 1) + 1; lvSpan.textContent = `lv ${fmtBigNum(c.level)}`; softRefreshGame(); }));
        acts.appendChild(btn("+10", "dc-chip-btn dc-blue-soft", () => { c.level = (c.level || 1) + 10; lvSpan.textContent = `lv ${fmtBigNum(c.level)}`; softRefreshGame(); }));
        acts.appendChild(btn("✕", "dc-chip-btn dc-red-soft", () => { pileArr.splice(idx, 1); renderPileGrid(); softRefreshGame(); }));
        tile.appendChild(top);
        tile.appendChild(acts);
        pileGrid.appendChild(tile);
      });
    };
    renderPileGrid();
    pileSec.body.appendChild(pileGrid);
    body.appendChild(pileSec.card);

    const sticky = el("div", "dc-sticky-bar");
    const aRow1 = el("div", "dc-row");
    aRow1.appendChild(el("span", "dc-muted-lbl", `add -> ${pileMeta.find((x) => x.id === accountState.devPileTab).label}`));
    aRow1.appendChild(miniNum("lv", accountState.devAddLv, 1, Infinity, (v) => { accountState.devAddLv = v; }));
    [1, 2, 5, 10, 50, 100, 1000, 100000].forEach((lv) => {
      aRow1.appendChild(btn(fmtBigNum(lv), accountState.devAddLv === lv ? "dc-amber" : "dc-chip-btn", () => { accountState.devAddLv = lv; showDevModal("cards"); }));
    });
    aRow1.appendChild(el("span", "dc-vsep", ""));
    [1, 2, 5, 10].forEach((q) => aRow1.appendChild(btn(`x${q}`, accountState.devAddQty === q ? "dc-blue" : "dc-chip-btn", () => { accountState.devAddQty = q; showDevModal("cards"); })));
    aRow1.appendChild(btn(`+deck: ${accountState.devAddAlsoDeck ? "on" : "off"}`, accountState.devAddAlsoDeck ? "dc-green-soft" : "dc-ghost", () => { accountState.devAddAlsoDeck = !accountState.devAddAlsoDeck; showDevModal("cards"); }));
    sticky.appendChild(aRow1);

    const aRow2 = el("div", "dc-row");
    const cSearch = el("input", "dc-input dc-grow");
    cSearch.placeholder = "filter cards...";
    cSearch.value = accountState.devCardFilter || "";
    aRow2.appendChild(cSearch);
    const rarOrder = ["common", "uncommon", "rare", "special", "curse"];
    const allCards = Object.values(CARD_LIBRARY);
    aRow2.appendChild(btn(`all (${allCards.length})`, accountState.devAddRarity === "all" ? "dc-accent" : "dc-ghost", () => { accountState.devAddRarity = "all"; showDevModal("cards"); }));
    rarOrder.forEach((rk) => {
      const cnt = allCards.filter((c) => c.rarity === rk).length;
      aRow2.appendChild(btn(`${rk} (${cnt})`, accountState.devAddRarity === rk ? "dc-accent" : "dc-ghost", () => { accountState.devAddRarity = rk; showDevModal("cards"); }));
    });
    sticky.appendChild(aRow2);
    body.appendChild(sticky);

    const cardsWrap = el("div", "dc-groups");
    const makeCardTile = (def) => {
      const tile = el("button", `dc-item-tile dc-click rar-${def.rarity}`);
      tile.type = "button";
      const thumb = el("div", "dc-thumb", def.fallbackEmoji || "🃏");
      const imgPath = def.getImage ? def.getImage(p) : def.image;
      if (imgPath) loadArt(imgPath, (url) => { thumb.innerHTML = `<img src="${url}" loading="lazy" decoding="async" alt="" />`; });
      const meta = el("div", "dc-tile-meta");
      meta.innerHTML = `<strong>${escapeHtml(def.name)}</strong><span>${def.cost} nrg · ${escapeHtml(def.rarity)}</span>`;
      tile.appendChild(thumb); tile.appendChild(meta);
      tile.onclick = () => runTracked(`card_${def.id}`, `+${def.name}`, () => {
        const qty = accountState.devAddQty || 1;
        targets.forEach((pl) => {
          for (let i = 0; i < qty; i++) {
            pl[accountState.devPileTab].push(makeCard(def.id, accountState.devAddLv));
            if (accountState.devAddAlsoDeck && accountState.devPileTab !== "masterDeck" && def.id !== "gun" && def.id !== "gun_mag") {
              pl.masterDeck.push(makeCard(def.id, accountState.devAddLv));
            }
          }
        });
        playSfx("card", false);
        renderPileGrid();
        softRefreshGame();
        showDevToast(`+${qty} ${def.name}`);
      });
      return tile;
    };

    const fillCards = () => {
      const q = (cSearch.value || "").trim().toLowerCase();
      accountState.devCardFilter = cSearch.value;
      cardsWrap.innerHTML = "";
      const sortCards = (arr) => arr.sort((a, b) => (a.cost - b.cost) || a.name.localeCompare(b.name));
      if (accountState.devAddRarity === "all" && !q) {
        rarOrder.forEach((rk) => {
          const list = sortCards(allCards.filter((c) => c.rarity === rk));
          if (list.length === 0) return;
          const sec = section(`${rk} (${list.length})`);
          const g = el("div", "dc-item-grid");
          list.forEach((def) => g.appendChild(makeCardTile(def)));
          sec.body.appendChild(g);
          cardsWrap.appendChild(sec.card);
        });
      } else {
        const filtered = sortCards(
          allCards
            .filter((c) => accountState.devAddRarity === "all" || c.rarity === accountState.devAddRarity)
            .filter((c) => !q || c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
        );
        const g = el("div", "dc-item-grid");
        if (filtered.length === 0) g.appendChild(el("div", "dc-empty", "no matching cards"));
        else filtered.forEach((def) => g.appendChild(makeCardTile(def)));
        cardsWrap.appendChild(g);
      }
    };
    cSearch.oninput = fillCards;
    fillCards();
    body.appendChild(cardsWrap);
  } else if (accountState.devTab === "relics" && p) {
    const allRelics = Object.values(RELIC_LIBRARY);
    const catOrder = ["normal", "boss", "merchant", "gunsmith", "dev"];
    const catRank = { normal: 0, boss: 1, merchant: 2, gunsmith: 3, dev: 4 };
    const getRelCat = (r) => r.devOnly ? "dev" : r.gunsmith ? "gunsmith" : r.merchant ? "merchant" : r.boss ? "boss" : "normal";
    const sortRelics = (arr) => {
      const mode = accountState.devRelicSort || "cat";
      return [...arr].sort((a, b) => {
        if (mode === "az") return a.name.localeCompare(b.name);
        if (mode === "owned") {
          const oa = countRelic(p, a.id);
          const ob = countRelic(p, b.id);
          if (ob !== oa) return ob - oa;
          return (catRank[getRelCat(a)] - catRank[getRelCat(b)]) || a.name.localeCompare(b.name);
        }
        return (catRank[getRelCat(a)] - catRank[getRelCat(b)]) || a.name.localeCompare(b.name);
      });
    };
    const filterFn = (r) => {
      const f = accountState.devRelicFilter;
      if (f === "owned") return p.relics.includes(r.id);
      if (f !== "all" && getRelCat(r) !== f) return false;
      const q = (accountState.devRelicQuery || "").trim().toLowerCase();
      return !q || r.name.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q) || r.id.toLowerCase().includes(q);
    };

    const sticky = el("div", "dc-sticky-bar");
    const rTop = el("div", "dc-row");
    const rSearch = el("input", "dc-input dc-grow");
    rSearch.placeholder = "filter relics...";
    rSearch.value = accountState.devRelicQuery || "";
    rTop.appendChild(rSearch);
    const sortLbl = { cat: "sort: cat", az: "sort: a-z", owned: "sort: owned" };
    rTop.appendChild(btn(sortLbl[accountState.devRelicSort] || "sort: cat", "dc-blue-soft", () => {
      const next = { cat: "az", az: "owned", owned: "cat" }[accountState.devRelicSort] || "cat";
      accountState.devRelicSort = next;
      showDevModal("relics");
    }));
    rTop.appendChild(btn("give shown", "dc-green-soft", () => {
      const shown = allRelics.filter(filterFn);
      targets.forEach((pl) => shown.forEach((r) => { if (!pl.relics.includes(r.id)) pl.relics.push(r.id); }));
      devCommit(true, `+${shown.length}`);
    }));
    rTop.appendChild(btn("clear all", "dc-red-soft", () => {
      targets.forEach((pl) => { pl.relics = []; });
      devCommit(true, "cleared");
    }));
    sticky.appendChild(rTop);

    const fRow = el("div", "dc-row-tight");
    const ownedUnique = new Set(p.relics).size;
    fRow.appendChild(btn(`all (${allRelics.length})`, accountState.devRelicFilter === "all" ? "dc-accent" : "dc-ghost dc-chip-btn", () => { accountState.devRelicFilter = "all"; showDevModal("relics"); }));
    fRow.appendChild(btn(`owned (${ownedUnique})`, accountState.devRelicFilter === "owned" ? "dc-accent" : "dc-ghost dc-chip-btn", () => { accountState.devRelicFilter = "owned"; showDevModal("relics"); }));
    catOrder.forEach((fk) => {
      const cnt = allRelics.filter((r) => getRelCat(r) === fk).length;
      fRow.appendChild(btn(`${fk} (${cnt})`, accountState.devRelicFilter === fk ? "dc-accent" : "dc-ghost dc-chip-btn", () => { accountState.devRelicFilter = fk; showDevModal("relics"); }));
    });
    sticky.appendChild(fRow);
    body.appendChild(sticky);

    const makeRelicTile = (r) => {
      let cnt = countRelic(p, r.id);
      const cat = getRelCat(r);
      const card = el("div", `dc-relic-tile${cnt > 0 ? " is-owned" : ""} cat-${cat}`);
      const topLine = el("div", "dc-relic-top");
      topLine.appendChild(el("strong", "dc-relic-name", r.name));
      topLine.appendChild(el("em", `dc-tag tag-${cat}`, cat));
      const desc = el("p", "dc-relic-desc", r.desc);
      const botLine = el("div", "dc-relic-bot");
      const cntEl = el("span", "dc-relic-cnt", String(cnt));
      const syncTile = () => {
        cnt = countRelic(p, r.id);
        cntEl.textContent = String(cnt);
        sub.disabled = cnt <= 0;
        card.classList.toggle("is-owned", cnt > 0);
        softRefreshGame();
      };
      const sub = btn("-", "dc-relic-act dc-red-soft", () => {
        targets.forEach((pl) => { const idx = pl.relics.indexOf(r.id); if (idx !== -1) pl.relics.splice(idx, 1); });
        syncTile();
      });
      sub.disabled = cnt <= 0;
      const add1 = btn("+", "dc-relic-act dc-green-soft", () => { targets.forEach((pl) => pl.relics.push(r.id)); syncTile(); });
      const add5 = btn("+5", "dc-relic-act dc-blue-soft", () => { targets.forEach((pl) => { for (let i = 0; i < 5; i++) pl.relics.push(r.id); }); syncTile(); });
      botLine.appendChild(sub);
      botLine.appendChild(cntEl);
      botLine.appendChild(add1);
      botLine.appendChild(add5);
      card.appendChild(topLine);
      card.appendChild(desc);
      card.appendChild(botLine);
      return card;
    };

    const rGroups = el("div", "dc-groups");
    const fillRelics = () => {
      accountState.devRelicQuery = rSearch.value;
      const q = (rSearch.value || "").trim().toLowerCase();
      rGroups.innerHTML = "";
      if (accountState.devRelicFilter === "all" && accountState.devRelicSort === "cat" && !q) {
        catOrder.forEach((cat) => {
          const list = sortRelics(allRelics.filter((r) => getRelCat(r) === cat));
          if (list.length === 0) return;
          const ownCnt = list.filter((r) => p.relics.includes(r.id)).length;
          const giveBtn = btn(`give ${cat}`, "dc-green-soft dc-chip-btn", () => {
            targets.forEach((pl) => list.forEach((r) => { if (!pl.relics.includes(r.id)) pl.relics.push(r.id); }));
            devCommit(true, `+all ${cat}`);
          });
          const sec = section(`${cat} (${ownCnt}/${list.length})`, giveBtn);
          const g = el("div", "dc-relic-grid");
          list.forEach((r) => g.appendChild(makeRelicTile(r)));
          sec.body.appendChild(g);
          rGroups.appendChild(sec.card);
        });
      } else {
        const list = sortRelics(allRelics.filter(filterFn));
        const g = el("div", "dc-relic-grid");
        if (list.length === 0) g.appendChild(el("div", "dc-empty", "no matching relics"));
        else list.forEach((r) => g.appendChild(makeRelicTile(r)));
        rGroups.appendChild(g);
      }
    };
    rSearch.oninput = fillRelics;
    fillRelics();
    body.appendChild(rGroups);
  } else if (accountState.devTab === "arena") {
    const turnSec = section("combat & bulk");
    const tRow = el("div", "dc-grid-7");
    tRow.appendChild(btn("enemy turn", "dc-amber", () => { closeDevModal(); finishPlayerTurn(false); }));
    tRow.appendChild(btn("reset turn", "dc-blue", () => { closeDevModal(); beginPlayerTurn(); }));
    tRow.appendChild(btn("fresh wave", "dc-green-soft", () => { closeDevModal(); startBattle(state.wave, state.nodeType || "fight"); }));
    tRow.appendChild(btn("reroll", "dc-ghost", () => { state.enemies.forEach((en) => { if (en.hp > 0) rollEnemyMoves(en); }); softRefreshGame(); showDevToast("rerolled"); }));
    tRow.appendChild(btn("beef", "dc-accent", () => {
      if (typeof tryTriggerEnemyBeef === "function" && tryTriggerEnemyBeef(true)) { syncOnline(); showDevToast("beef"); }
      else showDevToast("need 2+");
    }));
    tRow.appendChild(btn("all 1 hp", "dc-amber-soft", () => { state.enemies.forEach((en) => { if (en.hp > 0) en.hp = 1; }); devCommit(true, "1 hp"); }));
    tRow.appendChild(btn("heal all", "dc-green-soft", () => { state.enemies.forEach((en) => { if (en.hp > 0) en.hp = en.maxHp; }); devCommit(true, "healed"); }));
    tRow.appendChild(btn("hp x10", "dc-red-soft", () => { state.enemies.forEach((en) => { if (en.hp > 0) { en.maxHp *= 10; en.hp *= 10; } }); devCommit(true, "x10"); }));
    tRow.appendChild(btn("hp /10", "dc-ghost", () => { state.enemies.forEach((en) => { if (en.hp > 0) { en.maxHp = Math.max(1, Math.floor(en.maxHp / 10)); en.hp = Math.max(1, Math.min(en.maxHp, Math.floor(en.hp / 10))); } }); devCommit(true, "/10"); }));
    tRow.appendChild(btn("lv +10", "dc-blue-soft", () => { state.enemies.forEach((en) => { if (en.hp > 0) { en.level = (en.level || 1) + 10; rollEnemyMoves(en); } }); devCommit(true, "+10 lv"); }));
    tRow.appendChild(btn("stun all", "dc-amber-soft", () => { state.enemies.forEach((en) => { if (en.hp > 0) { en.statuses.stunned += 1; rollEnemyMoves(en); } }); devCommit(true, "stunned"); }));
    tRow.appendChild(btn("oil all", "dc-amber-soft", () => { state.enemies.forEach((en) => { if (en.hp > 0) en.statuses.oiled += 3; }); devCommit(true, "oiled"); }));
    tRow.appendChild(btn("no blk", "dc-ghost", () => { state.enemies.forEach((en) => { en.block = 0; }); devCommit(true, "stripped"); }));
    tRow.appendChild(btn("clear", "dc-red-soft", () => { state.enemies = []; devCommit(true, "cleared"); }));
    turnSec.body.appendChild(tRow);
    body.appendChild(turnSec.card);

    const spSec = section("spawn");
    const sRow1 = el("div", "dc-row");
    const rkSel = el("select", "dc-select");
    ["fight", "elite", "boss"].forEach((rk) => { const o = document.createElement("option"); o.value = rk; o.textContent = `rank: ${rk}`; if (accountState.devSpawnRank === rk) o.selected = true; rkSel.appendChild(o); });
    rkSel.onchange = () => { accountState.devSpawnRank = rkSel.value; };
    sRow1.appendChild(rkSel);
    sRow1.appendChild(miniNum("lv", accountState.devSpawnLv, 1, Infinity, (v) => { accountState.devSpawnLv = v; }));
    [1, 2, 3].forEach((q) => sRow1.appendChild(btn(`x${q}`, accountState.devSpawnQty === q ? "dc-blue" : "dc-chip-btn", () => { accountState.devSpawnQty = q; showDevModal("arena"); })));
    sRow1.appendChild(el("span", "dc-vsep", ""));
    ["all", "street", "hell", "heaven", "boss"].forEach((rm) => sRow1.appendChild(btn(rm, accountState.devEnemyRealm === rm ? "dc-accent" : "dc-ghost", () => { accountState.devEnemyRealm = rm; showDevModal("arena"); })));
    spSec.body.appendChild(sRow1);

    const vRow = el("div", "dc-row");
    vRow.appendChild(el("span", "dc-muted-lbl", "variants:"));
    Object.keys(ENEMY_VARIANTS).filter((vk) => vk !== "normal").sort().forEach((vk) => {
      const active = accountState.devSpawnVars.includes(vk);
      vRow.appendChild(btn(vk, active ? "dc-amber" : "dc-chip-btn", () => {
        accountState.devSpawnVars = active ? accountState.devSpawnVars.filter((x) => x !== vk) : [...accountState.devSpawnVars, vk];
        showDevModal("arena");
      }));
    });
    spSec.body.appendChild(vRow);

    const enemySortRank = (et) => et.isGunsmith ? 5 : et.isMerchant ? 4 : et.bossOnly ? 3 : et.realm === "heaven" ? 2 : et.realm === "hell" ? 1 : 0;
    const picker = el("div", "dc-spawn-grid");
    Object.values(ENEMY_TYPES)
      .filter((et) => accountState.devEnemyRealm === "all" ? true : accountState.devEnemyRealm === "boss" ? Boolean(et.bossOnly) : accountState.devEnemyRealm === "hell" ? et.realm === "hell" : accountState.devEnemyRealm === "heaven" ? et.realm === "heaven" : !et.realm && !et.bossOnly)
      .sort((a, b) => (enemySortRank(a) - enemySortRank(b)) || ((a.tier || 1) - (b.tier || 1)) || (a.name || a.id).localeCompare(b.name || b.id))
      .forEach((et) => {
        const tile = el("button", `dc-spawn-tile${et.bossOnly ? " is-boss" : ""}`);
        tile.type = "button";
        const th = el("div", "dc-spawn-thumb", et.emoji || "💀");
        loadArt(et.image, (url) => { th.innerHTML = `<img src="${url}" loading="lazy" decoding="async" alt="" />`; }, false, () => {
          if (et.fallbackImage) loadArt(et.fallbackImage, (url) => { th.innerHTML = `<img src="${url}" loading="lazy" decoding="async" alt="" />`; });
        });
        tile.appendChild(th);
        tile.appendChild(el("span", "", et.name || et.id));
        tile.onclick = () => runTracked(`sp_${et.id}`, `+${et.name || et.id}`, () => {
          const qty = accountState.devSpawnQty || 1;
          for (let i = 0; i < qty; i++) {
            const ne = createEnemy(et.id, state.enemies.length, Math.max(1, state.fightsWon + 1), accountState.devSpawnRank, [...accountState.devSpawnVars]);
            ne.level = Math.max(1, accountState.devSpawnLv || 1);
            rollEnemyMoves(ne);
            state.enemies.push(ne);
          }
          playSfx("card", false);
          devCommit(true, `+${qty} ${et.name || et.id}`);
        });
        picker.appendChild(tile);
      });
    spSec.body.appendChild(picker);
    body.appendChild(spSec.card);

    const actSec = section(`enemies (${state.enemies.length})`);
    if (state.enemies.length === 0) {
      actSec.body.appendChild(el("div", "dc-empty", "empty."));
    } else {
      state.enemies.forEach((en, idx) => {
        const tmpl = ENEMY_TYPES[en.typeId] || {};
        const enVars = getEnemyVariants(en);
        const fear = typeof computeEnemyFear === "function" ? computeEnemyFear(en) : 0;
        const ec = el("div", "dc-en-row");
        const head = el("div", "dc-en-head");
        head.appendChild(el("strong", "dc-en-name", `#${idx + 1} ${tmpl.name || en.typeId}`));
        head.appendChild(el("span", "dc-tag", `fear ${fear}%`));
        ec.appendChild(head);

        const statsG = el("div", "dc-grid-num");
        statsG.appendChild(miniNum("hp", en.hp, 0, Infinity, (v) => { if (v > en.maxHp) en.maxHp = v; en.hp = v; softRefreshGame(); }));
        statsG.appendChild(miniNum("max", en.maxHp, 1, Infinity, (v) => { en.maxHp = v; en.hp = Math.min(en.hp, v); softRefreshGame(); }));
        statsG.appendChild(miniNum("blk", en.block, 0, Infinity, (v) => { en.block = v; softRefreshGame(); }));
        statsG.appendChild(miniNum("lv", en.level || 1, 1, Infinity, (v) => { en.level = v; rollEnemyMoves(en); softRefreshGame(); }));
        statsG.appendChild(miniNum("evd", en.evade || 0, 0, 99, (v) => { en.evade = v; softRefreshGame(); }));
        statsG.appendChild(miniNum("stun", en.statuses.stunned, 0, 99, (v) => { en.statuses.stunned = v; rollEnemyMoves(en); softRefreshGame(); }));
        statsG.appendChild(miniNum("psn", en.statuses.poisoned, 0, 99, (v) => { en.statuses.poisoned = v; softRefreshGame(); }));
        statsG.appendChild(miniNum("annoy", en.statuses.annoyed, 0, 99, (v) => { en.statuses.annoyed = v; rollEnemyMoves(en); softRefreshGame(); }));
        statsG.appendChild(miniNum("oil", en.statuses.oiled, 0, 99, (v) => { en.statuses.oiled = v; softRefreshGame(); }));
        if (en.typeId === "boss_merchant") statsG.appendChild(miniNum("shells", en.gunBullets || 0, 0, 6, (v) => { en.gunBullets = v; rollEnemyMoves(en); softRefreshGame(); }));
        if (en.typeId === "boss_gunsmith") {
          statsG.appendChild(miniNum("magN", en.magNormal || 0, 0, 30, (v) => { en.magNormal = v; softRefreshGame(); }));
          statsG.appendChild(miniNum("magB", en.magBlue || 0, 0, 3, (v) => { en.magBlue = v; softRefreshGame(); }));
        }
        ec.appendChild(statsG);

        const row2 = el("div", "dc-row-tight");
        row2.appendChild(btn(en.doubleNextAttack ? "2x on" : "2x off", en.doubleNextAttack ? "dc-red dc-chip-btn" : "dc-chip-btn", () => { en.doubleNextAttack = !en.doubleNextAttack; rollEnemyMoves(en); devCommit(); }));
        row2.appendChild(btn(en.enraged ? "p2 on" : "p2 off", en.enraged ? "dc-red dc-chip-btn" : "dc-chip-btn", () => { en.enraged = !en.enraged; devCommit(); }));
        row2.appendChild(btn("surrender", "dc-accent dc-chip-btn", () => { closeDevModal(); triggerEnemySurrender(idx, null); }));
        row2.appendChild(btn("flee", "dc-blue-soft dc-chip-btn", () => { closeDevModal(); attemptEnemyFlee(en, idx); checkBattleEnd(); syncOnline(); render(); }));
        row2.appendChild(btn("kill", "dc-red-soft dc-chip-btn", () => { en.hp = 0; en.dialog = "x_x"; en.deathStamp = "DEV'D!"; devCommit(); }));
        row2.appendChild(btn("del", "dc-ghost dc-chip-btn", () => { state.enemies.splice(idx, 1); devCommit(); }));
        ec.appendChild(row2);

        const row3 = el("div", "dc-row-tight");
        Object.keys(ENEMY_VARIANTS).filter((vk) => vk !== "normal").sort().forEach((vk) => {
          const hasV = enVars.includes(vk);
          row3.appendChild(btn(vk, hasV ? "dc-amber dc-chip-btn" : "dc-chip-btn", () => {
            const cur = getEnemyVariants(en);
            en.variants = hasV ? cur.filter((x) => x !== vk) : [...cur, vk];
            en.variantId = en.variants[0] || "normal";
            let atkBonus = 0;
            en.variants.forEach((v) => { atkBonus += ENEMY_VARIANTS[v].attacksBonus || 0; });
            en.attacksPerPlayer = (tmpl.attacksPerPlayer || 1) + atkBonus;
            rollEnemyMoves(en); devCommit();
          }));
        });
        ec.appendChild(row3);
        actSec.body.appendChild(ec);
      });
    }
    body.appendChild(actSec.card);
  } else if (accountState.devTab === "world") {
    const subRow = el("div", "dc-subtabs");
    subRow.appendChild(btn("flags + rep", accountState.devWorldSub === "flags" ? "dc-amber" : "dc-ghost", () => { accountState.devWorldSub = "flags"; showDevModal("world"); }));
    subRow.appendChild(btn("dialogue", accountState.devWorldSub === "dialogue" ? "dc-amber" : "dc-ghost", () => { accountState.devWorldSub = "dialogue"; showDevModal("world"); }));
    body.appendChild(subRow);

    if (accountState.devWorldSub === "flags") {
      const bmSec = section("boss flags");
      const bmRow = el("div", "dc-row");
      bmRow.appendChild(btn(`merchant: ${state.merchantDefeated ? "dead" : "alive"}`, state.merchantDefeated ? "dc-red" : "dc-green-soft", () => { state.merchantDefeated = !state.merchantDefeated; devCommit(); }));
      bmRow.appendChild(btn(`gunsmith: ${state.gunsmithDefeated ? "dead" : "alive"}`, state.gunsmithDefeated ? "dc-red" : "dc-green-soft", () => { state.gunsmithDefeated = !state.gunsmithDefeated; devCommit(); }));
      bmRow.appendChild(btn(`fought superboss: ${state.foughtSuperBoss ? "yes" : "no"}`, state.foughtSuperBoss ? "dc-amber" : "dc-ghost", () => { state.foughtSuperBoss = !state.foughtSuperBoss; devCommit(); }));
      const revM = btn("revive merchant", "dc-accent", () => { if (state.merchantDefeated && typeof applyBlackMagicRevive === "function") applyBlackMagicRevive(accountState.devPlayerIdx, "merchant", true); devCommit(true, "revived"); });
      revM.disabled = !state.merchantDefeated;
      const revG = btn("revive gunsmith", "dc-accent", () => { if (state.gunsmithDefeated && typeof applyBlackMagicRevive === "function") applyBlackMagicRevive(accountState.devPlayerIdx, "gunsmith", true); devCommit(true, "revived"); });
      revG.disabled = !state.gunsmithDefeated;
      bmRow.appendChild(revM); bmRow.appendChild(revG);
      bmRow.appendChild(btn("clear grudges", "dc-green-soft", () => { state.merchantGrudge = {}; state.gunsmithGrudge = {}; devCommit(true, "cleared"); }));
      bmSec.body.appendChild(bmRow);

      const gRow = el("div", "dc-grid-num");
      const pKey = p ? (p.name || "").toLowerCase() : "p1";
      gRow.appendChild(miniNum("m.rev", state.merchantRevived || 0, 0, 99, (v) => { state.merchantRevived = v; softRefreshGame(); }));
      gRow.appendChild(miniNum("g.rev", state.gunsmithRevived || 0, 0, 99, (v) => { state.gunsmithRevived = v; softRefreshGame(); }));
      gRow.appendChild(miniNum("m.grudge", (state.merchantGrudge && state.merchantGrudge[pKey]) || 0, 0, 20, (v) => { if (!state.merchantGrudge) state.merchantGrudge = {}; state.merchantGrudge[pKey] = v; softRefreshGame(); }));
      gRow.appendChild(miniNum("g.grudge", (state.gunsmithGrudge && state.gunsmithGrudge[pKey]) || 0, 0, 20, (v) => { if (!state.gunsmithGrudge) state.gunsmithGrudge = {}; state.gunsmithGrudge[pKey] = v; softRefreshGame(); }));
      gRow.appendChild(miniNum("jobs", p ? (p.gunsmithPurchases || 0) : 0, 0, 99, (v) => { if (p) p.gunsmithPurchases = v; softRefreshGame(); }));
      bmSec.body.appendChild(gRow);
      body.appendChild(bmSec.card);

      const rep = ensureReputation();
      const okBar = Boolean(p && isPlayerBossBarEligible(p) && (p.maxHp || 0) >= 1000);
      const okW = (state.wave || 1) >= 1000;
      const okG = (rep.godKills || 0) >= 3;
      const okS = (rep.satanKills || 0) >= 1;
      const okGs = (rep.gunsmithKills || 0) >= 3;
      const okM = (rep.merchantKills || 0) >= 3;

      const godBtn = btn("become god.", "dc-accent", () => {
        if (p) { p.maxHp = Math.max(1000, p.maxHp || 40); p.hp = Math.max(1000, p.hp || 40); }
        if ((state.wave || 1) < 1000) {
          state.wave = 1000;
          state.stageMap = generateStageMap(Math.floor(999 / 7) * 7 + 1);
          state.stageMap.currentCol = 999 % 7; state.stageMap.currentIdx = 0;
        }
        rep.godKills = Math.max(3, rep.godKills || 0);
        rep.satanKills = Math.max(1, rep.satanKills || 0);
        rep.gunsmithKills = Math.max(3, rep.gunsmithKills || 0);
        rep.merchantKills = Math.max(3, rep.merchantKills || 0);
        devCommit(true, "god.");
      });
      const repSec = section(`rep (${repTitle})`, godBtn);

      const chk = el("div", "dc-checklist");
      [
        [okBar, `boss bar + 1k hp (${p ? fmtBigNum(p.maxHp) : 0})`],
        [okW, `w1000+ (w${state.wave})`],
        [okG, `god ${rep.godKills || 0}/3`],
        [okS, `satan ${rep.satanKills || 0}/1`],
        [okGs, `gunsmith ${rep.gunsmithKills || 0}/3`],
        [okM, `merchant ${rep.merchantKills || 0}/3`]
      ].forEach(([ok, txt]) => chk.appendChild(el("span", `dc-chk ${ok ? "is-ok" : "is-no"}`, `${ok ? "✓" : "✕"} ${txt}`)));
      repSec.body.appendChild(chk);

      const repGrid = el("div", "dc-grid-num");
      [["kills", "kills"], ["gun", "gunKills"], ["nuke", "nukeKills"], ["slap", "slapKills"], ["bosses", "bossesKilled"], ["elites", "elitesKilled"], ["merchant", "merchantKills"], ["gunsmith", "gunsmithKills"], ["satan", "satanKills"], ["god", "godKills"], ["spared", "spared"], ["fled", "fled"]].forEach(([lbl, k]) => {
        repGrid.appendChild(miniNum(lbl, rep[k] || 0, 0, Infinity, (v) => { rep[k] = v; softRefreshGame(); }));
      });
      repSec.body.appendChild(repGrid);
      body.appendChild(repSec.card);

      const dxSec = section("data");
      const dxRow = el("div", "dc-row");
      dxRow.appendChild(btn("unlock goofdex", "dc-green-soft", () => {
        try { localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify({ cards: Object.keys(CARD_LIBRARY), enemies: Object.keys(ENEMY_TYPES), relics: Object.keys(RELIC_LIBRARY), events: MYSTERY_EVENTS.map((e) => e.id) })); } catch (e) {}
        showDevToast("unlocked");
      }));
      dxRow.appendChild(btn("reset goofdex", "dc-red-soft", () => { try { localStorage.removeItem(CODEX_STORAGE_KEY); } catch (e) {} showDevToast("reset"); }));
      dxRow.appendChild(btn("clear chat", "dc-ghost", () => { state.chatLog = []; renderHistoryLog(); showDevToast("cleared"); }));
      dxRow.appendChild(btn("reset memory", "dc-ghost", () => { state.waveMemory = createWaveMemory(); showDevToast("reset"); }));
      dxSec.body.appendChild(dxRow);
      body.appendChild(dxSec.card);
    } else {
      const applyRaw = (rawText) => {
        const alive = livingEnemies();
        let tgts = [];
        if (accountState.devDlgTarget === "random") {
          if (alive.length > 0) tgts = [randomFrom(alive)];
        } else if (accountState.devDlgTarget === "all") {
          tgts = alive;
        } else {
          const picked = state.enemies[Number(accountState.devDlgTarget)];
          if (picked && picked.hp > 0) tgts = [picked];
          else if (alive.length > 0) tgts = [randomFrom(alive)];
        }
        if (tgts.length === 0) {
          showDevToast("no enemies");
          return;
        }
        tgts.forEach((en) => {
          const ctx = getDialogueCtx(p, en);
          setEnemyRawDialog(en, rawText, true, true, ctx);
        });
        syncOnline();
        showDevToast(tgts.length === 1 ? "spoke" : `spoke (${tgts.length})`);
      };

      const saySec = section("speak & fakes");
      const sRow = el("div", "dc-row");
      const tgtSel = el("select", "dc-select");
      const rOpt = document.createElement("option"); rOpt.value = "random"; rOpt.textContent = "target: random"; if (accountState.devDlgTarget === "random") rOpt.selected = true; tgtSel.appendChild(rOpt);
      const aOpt = document.createElement("option"); aOpt.value = "all"; aOpt.textContent = "target: all"; if (accountState.devDlgTarget === "all") aOpt.selected = true; tgtSel.appendChild(aOpt);
      state.enemies.forEach((en, i) => {
        const o = document.createElement("option"); o.value = String(i);
        o.textContent = `#${i + 1} ${(ENEMY_TYPES[en.typeId] || {}).name || en.typeId}`;
        if (accountState.devDlgTarget === String(i)) o.selected = true;
        tgtSel.appendChild(o);
      });
      tgtSel.onchange = () => { accountState.devDlgTarget = tgtSel.value; };
      sRow.appendChild(tgtSel);
      const cInp = el("input", "dc-input dc-grow");
      cInp.placeholder = "type line...";
      sRow.appendChild(cInp);
      sRow.appendChild(btn("speak", "dc-accent", () => { if (cInp.value.trim()) applyRaw(cInp.value.trim()); }));
      sRow.appendChild(btn("beef", "dc-amber", () => { if (typeof tryTriggerEnemyBeef === "function" && tryTriggerEnemyBeef(true)) { syncOnline(); showDevToast("beef"); } else showDevToast("need 2+"); }));
      saySec.body.appendChild(sRow);

      if (!Array.isArray(state.fakePlayers)) state.fakePlayers = [];
      const fRow = el("div", "dc-row");
      const fInp = el("input", "dc-input"); fInp.placeholder = "fake name..."; fInp.maxLength = 14;
      fRow.appendChild(fInp);
      fRow.appendChild(btn("+ fake", "dc-green-soft", () => { state.fakePlayers.push(fInp.value.trim().slice(0, 14) || randomFrom(["Bob", "Timmy", "Goober", "Dave"])); devCommit(true, "+fake"); }));
      fRow.appendChild(btn("clear", "dc-red-soft", () => { state.fakePlayers = []; devCommit(true, "cleared"); }));
      state.fakePlayers.forEach((nm, i) => fRow.appendChild(btn(`${nm} ✕`, "dc-chip-btn", () => { state.fakePlayers.splice(i, 1); devCommit(); })));
      saySec.body.appendChild(fRow);
      body.appendChild(saySec.card);

      if (window.GOOF_GRAMMAR) {
        const genSec = section("random line gen");
        const gRow = el("div", "dc-row");
        const mSel = document.createElement("select"); mSel.className = "dc-select";
        ["cocky", "panicking", "salty", "unhinged", "respectful", "existential", "pitying"].forEach((m) => { const o = document.createElement("option"); o.value = m; o.textContent = m; if (accountState.devGramMood === m) o.selected = true; mSel.appendChild(o); });
        const tSel = document.createElement("select"); tSel.className = "dc-select";
        ["god", "overwhelming", "even", "underdog", "doomed"].forEach((t) => { const o = document.createElement("option"); o.value = t; o.textContent = t; if (accountState.devGramTier === t) o.selected = true; tSel.appendChild(o); });
        const preview = el("div", "dc-preview", "roll to preview");
        const rollLine = () => {
          const sampleEn = livingEnemies()[0] || null;
          return window.GOOF_GRAMMAR.build(mSel.value, tSel.value, getDialogueCtx(p, sampleEn));
        };
        mSel.onchange = () => { accountState.devGramMood = mSel.value; preview.textContent = `"${rollLine()}"`; };
        tSel.onchange = () => { accountState.devGramTier = tSel.value; preview.textContent = `"${rollLine()}"`; };
        gRow.appendChild(mSel); gRow.appendChild(tSel);
        gRow.appendChild(btn("roll", "dc-ghost", () => { preview.textContent = `"${rollLine()}"`; }));
        gRow.appendChild(btn("speak", "dc-accent", () => { const ln = rollLine(); preview.textContent = `"${ln}"`; applyRaw(ln); }));
        genSec.body.appendChild(gRow);
        genSec.body.appendChild(preview);
        body.appendChild(genSec.card);
      }

      const catalog = typeof getAllDialogueCatalog === "function" ? getAllDialogueCatalog() : {};
      const catKeys = Object.keys(catalog).sort();
      if (!catalog[accountState.devDlgCat] && catKeys.length > 0) accountState.devDlgCat = catKeys[0];
      const brSec = section("line browser");
      const bRow = el("div", "dc-row");
      const cSel = document.createElement("select"); cSel.className = "dc-select";
      catKeys.forEach((ck) => { const o = document.createElement("option"); o.value = ck; o.textContent = `${ck} (${catalog[ck].length})`; if (accountState.devDlgCat === ck) o.selected = true; cSel.appendChild(o); });
      cSel.onchange = () => { accountState.devDlgCat = cSel.value; showDevModal("world"); };
      const dSearch = el("input", "dc-input dc-grow"); dSearch.placeholder = "filter..."; dSearch.value = accountState.devDlgFilter || "";
      bRow.appendChild(cSel); bRow.appendChild(dSearch);
      brSec.body.appendChild(bRow);
      const dList = el("div", "dc-dlg-list");
      const fillDlg = () => {
        const q = (dSearch.value || "").trim().toLowerCase();
        accountState.devDlgFilter = dSearch.value;
        dList.innerHTML = "";
        (catalog[accountState.devDlgCat] || [])
          .filter((it) => !q || it.line.toLowerCase().includes(q) || it.tag.toLowerCase().includes(q))
          .slice(0, 120)
          .forEach((it) => {
            const row = el("button", "dc-dlg-row"); row.type = "button";
            row.innerHTML = `<span class="dc-tag">${escapeHtml(it.tag)}</span><span>"${escapeHtml(it.line)}"</span>`;
            row.onclick = () => applyRaw(it.line);
            dList.appendChild(row);
          });
      };
      dSearch.oninput = fillDlg;
      fillDlg();
      brSec.body.appendChild(dList);
      body.appendChild(brSec.card);
    }
  }

  overlay.classList.remove("hidden");
  if (prevScroll > 0) body.scrollTop = prevScroll;
}
