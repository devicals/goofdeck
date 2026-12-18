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
  devTab: "player",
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

function showDevModal(tab = null) {
  if (!isErrorDev()) return;
  if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
  if (tab) accountState.devTab = tab;
  if (accountState.devTab === "addcards" || accountState.devTab === "piles") accountState.devTab = "cards";
  if (accountState.devPlayerIdx >= state.players.length) accountState.devPlayerIdx = 0;
  if (!accountState.devPileTab) accountState.devPileTab = "hand";
  if (!accountState.devAddLv) accountState.devAddLv = 1;
  if (!accountState.devAddRarity) accountState.devAddRarity = "all";
  if (!Array.isArray(accountState.devSpawnVars)) accountState.devSpawnVars = [];
  if (!accountState.devSpawnRank) accountState.devSpawnRank = "fight";
  if (!accountState.devSpawnLv) accountState.devSpawnLv = 1;

  const overlay = document.getElementById("dev-overlay");
  const shell = document.getElementById("dev-shell");
  if (!overlay || !shell) return;

  overlay.onclick = (e) => {
    if (e.target === overlay) closeDevModal();
  };

  shell.innerHTML = "";

  const sidebar = document.createElement("aside");
  sidebar.className = "dev-sidebar";

  const brand = document.createElement("div");
  brand.className = "dev-brand";
  const act = typeof getActInfo === "function" ? getActInfo(state.wave) : { act: 1, name: "" };
  brand.innerHTML = `<div class="dev-brand-title">DEV MENU</div>
    <div class="dev-brand-sub">W${state.wave} • ACT ${act.act} • ${net.mode.toUpperCase()}</div>`;
  sidebar.appendChild(brand);

  const nav = document.createElement("div");
  nav.className = "dev-nav";
  [
    { id: "player", label: "Player & Gun" },
    { id: "cards", label: "Cards & Piles" },
    { id: "enemies", label: "Enemies" },
    { id: "dialogue", label: "Dialogue & AI" },
    { id: "scene", label: "Scenes" }
  ].forEach((t) => {
    const b = document.createElement("button");
    b.className = `dev-nav-btn${accountState.devTab === t.id ? " active" : ""}`;
    b.textContent = t.label;
    b.onclick = () => showDevModal(t.id);
    nav.appendChild(b);
  });
  sidebar.appendChild(nav);

  const quick = document.createElement("div");
  quick.className = "dev-quick-box";
  const qTitle = document.createElement("div");
  qTitle.className = "dev-quick-title";
  qTitle.textContent = "QUICK ACTIONS";
  quick.appendChild(qTitle);

  const makeQBtn = (label, cls, fn) => {
    const b = document.createElement("button");
    b.className = `dev-q-btn${cls ? " " + cls : ""}`;
    b.textContent = label;
    b.onclick = fn;
    return b;
  };

  const p = state.players[accountState.devPlayerIdx] || state.players[0];

  quick.appendChild(makeQBtn("Revive / Un-Die", "dq-green", devReviveAll));
  quick.appendChild(makeQBtn("+500 Le Coin", "dq-gold", () => {
    if (!p) return;
    p.bux += 500;
    devCommit(true, "+500 le coin");
  }));
  quick.appendChild(makeQBtn("+10 NRG", "dq-blue", () => {
    if (!p) return;
    p.energy += 10;
    devCommit(true, "+10 NRG");
  }));
  quick.appendChild(makeQBtn("Kill All Enemies", "dq-red", () => {
    state.enemies.forEach((en) => { en.hp = 0; en.dialog = "x_x"; en.deathStamp = "DEV'D!"; });
    closeDevModal();
    checkBattleEnd();
    syncOnline();
    render();
  }));
  sidebar.appendChild(quick);
  shell.appendChild(sidebar);

  const main = document.createElement("div");
  main.className = "dev-main";

  const topbar = document.createElement("div");
  topbar.className = "dev-topbar";

  const topLeft = document.createElement("div");
  topLeft.className = "dev-top-left";
  const tabNames = {
    player: "Player, Gun & Relics",
    cards: "Cards & Piles",
    enemies: "Enemies & Variants",
    dialogue: "Dialogue, AI Brain & Fake Players",
    scene: "Scenes & Events"
  };
  const heading = document.createElement("h3");
  heading.textContent = tabNames[accountState.devTab] || "DEV";
  topLeft.appendChild(heading);

  if (state.players.length > 1) {
    const pSel = document.createElement("select");
    pSel.className = "dev-d-select";
    state.players.forEach((pl, i) => {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = `${pl.name} (${pl.hp}/${pl.maxHp})`;
      if (i === accountState.devPlayerIdx) opt.selected = true;
      pSel.appendChild(opt);
    });
    pSel.onchange = () => {
      accountState.devPlayerIdx = Number(pSel.value);
      showDevModal(accountState.devTab);
    };
    topLeft.appendChild(pSel);
  }
  topbar.appendChild(topLeft);

  const topRight = document.createElement("div");
  topRight.className = "dev-top-right";

  const toast = document.createElement("div");
  toast.id = "dev-toast";
  toast.className = "dev-toast hidden";
  topRight.appendChild(toast);

  const closeX = document.createElement("button");
  closeX.className = "dev-close-x";
  closeX.textContent = "✕";
  closeX.onclick = closeDevModal;
  attachDevTip(closeX, "Close Dev Menu", "Shortcut: F9 or Escape");
  topRight.appendChild(closeX);

  topbar.appendChild(topRight);
  main.appendChild(topbar);

  const body = document.createElement("div");
  body.className = "dev-body";
  main.appendChild(body);
  shell.appendChild(main);

  const makeCardBox = (title) => {
    const box = document.createElement("div");
    box.className = "dev-box";
    const h = document.createElement("div");
    h.className = "dev-box-title";
    h.textContent = title;
    box.appendChild(h);
    return box;
  };

  const makeBtn = (label, cls, fn) => {
    const b = document.createElement("button");
    b.className = `dev-d-btn${cls ? " " + cls : ""}`;
    b.textContent = label;
    b.onclick = fn;
    return b;
  };

  const makeNumField = (label, val, min, max, onChange) => {
    const wrap = document.createElement("div");
    wrap.className = "dev-d-field";
    const lbl = document.createElement("span");
    lbl.textContent = label;
    const inp = document.createElement("input");
    inp.type = "number";
    inp.className = "dev-d-num";
    if (min !== null && min !== undefined && min !== -Infinity) {
      inp.min = String(min);
    }
    const hasMax = max !== null && max !== undefined && max !== Infinity;
    if (hasMax) inp.max = String(max);
    inp.value = String(val);
    inp.onchange = () => {
      let n = Number(inp.value) || 0;
      if (min !== null && min !== undefined && min !== -Infinity) n = Math.max(min, n);
      if (hasMax) n = Math.min(max, n);
      inp.value = String(n);
      onChange(n);
    };
    wrap.appendChild(lbl);
    wrap.appendChild(inp);
    return wrap;
  };

  if (accountState.devTab === "player" && p) {
    const split = document.createElement("div");
    split.className = "dev-two-col";

    const statBox = makeCardBox("Stats & Statuses");
    const sGrid = document.createElement("div");
    sGrid.className = "dev-field-grid";
    [
      makeNumField("HP", p.hp, 0, Infinity, (v) => { if (v > p.maxHp) p.maxHp = v; p.hp = v; devCommit(false); }),
      makeNumField("Max HP", p.maxHp, 1, Infinity, (v) => { p.maxHp = v; p.hp = Math.min(p.hp, v); devCommit(false); }),
      makeNumField("Block", p.block, 0, Infinity, (v) => { p.block = v; devCommit(false); }),
      makeNumField("NRG", p.energy, 0, Infinity, (v) => { p.energy = v; devCommit(false); }),
      makeNumField("Max NRG", p.baseMaxEnergy, 1, Infinity, (v) => { p.baseMaxEnergy = v; devCommit(false); }),
      makeNumField("Le Coin", p.bux, 0, Infinity, (v) => { p.bux = v; devCommit(false); }),
      makeNumField("Stun", p.statuses.stunned, 0, 99, (v) => { p.statuses.stunned = v; devCommit(false); }),
      makeNumField("Poison", p.statuses.poisoned, 0, 99, (v) => { p.statuses.poisoned = v; devCommit(false); }),
      makeNumField("Annoy", p.statuses.annoyed, 0, 99, (v) => { p.statuses.annoyed = v; devCommit(false); }),
      makeNumField("AnnoyAtk", p.statuses.annoyedAtk, 0, 99, (v) => { p.statuses.annoyedAtk = v; devCommit(false); })
    ].forEach((el) => sGrid.appendChild(el));
    statBox.appendChild(sGrid);

    const sBtns = document.createElement("div");
    sBtns.className = "dev-d-row";
    sBtns.appendChild(makeBtn("Full Heal", "db-green", () => { p.hp = p.maxHp; devCommit(true, "Full HP"); }));
    sBtns.appendChild(makeBtn("+50 BLK", "db-blue", () => { p.block += 50; devCommit(true, "+50 BLK"); }));
    sBtns.appendChild(makeBtn(`Embarrassed: ${p.statuses.embarrassed > 0 ? "ON" : "OFF"}`, p.statuses.embarrassed > 0 ? "db-red" : "db-muted", () => {
      p.statuses.embarrassed = p.statuses.embarrassed > 0 ? 0 : 1;
      devCommit();
    }));
    sBtns.appendChild(makeBtn("Clear Statuses", "db-red", () => {
      p.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 };
      devCommit(true, "Cleared statuses");
    }));
    statBox.appendChild(sBtns);
    split.appendChild(statBox);

    const gunBox = makeCardBox("The Gun");
    const gunTop = document.createElement("div");
    gunTop.className = "dev-gun-stage";

    const gunImg = document.createElement("img");
    gunImg.className = "dev-gun-img";
    gunImg.alt = "gun";
    loadArt(CARD_LIBRARY.gun.getImage(p), (url) => { gunImg.src = url; });
    gunTop.appendChild(gunImg);

    const gMeta = document.createElement("div");
    gMeta.className = "dev-gun-meta";

    const chambers = document.createElement("div");
    chambers.className = "dev-chambers";
    for (let i = 1; i <= 6; i++) {
      const ch = document.createElement("button");
      const isLoaded = i <= p.gunBullets;
      const isBlue = i === p.gunBluePos && isLoaded;
      ch.className = `dev-chamber${isBlue ? " ch-blue" : isLoaded ? " ch-gold" : ""}`;
      ch.textContent = String(i);
      const chDesc = isBlue
        ? "Blue bullet loaded here — click to clear blue."
        : isLoaded
        ? "Normal bullet loaded — click to make this chamber the Blue bullet."
        : `Empty chamber — click to load ${i}/6 bullets.`;
      attachDevTip(ch, `Chamber #${i}`, chDesc);
      ch.onclick = () => {
        p.hasGun = true;
        if (!isLoaded) p.gunBullets = i;
        else if (isBlue) p.gunBluePos = 0;
        else p.gunBluePos = i;
        if (!p.hand.some((c) => c.id === "gun")) p.hand.unshift(makeCard("gun", 1));
        devCommit();
      };
      chambers.appendChild(ch);
    }
    gMeta.appendChild(chambers);

    const gRow = document.createElement("div");
    gRow.className = "dev-d-row";
    gRow.appendChild(makeBtn(`Gun: ${p.hasGun ? "ON" : "OFF"}`, p.hasGun ? "db-green" : "db-muted", () => {
      p.hasGun = !p.hasGun;
      if (p.hasGun && !p.hand.some((c) => c.id === "gun")) p.hand.unshift(makeCard("gun", 1));
      if (!p.hasGun) p.hand = p.hand.filter((c) => c.id !== "gun");
      devCommit();
    }));
    gRow.appendChild(makeBtn(`Fired: ${p.gunFiredThisTurn ? "YES" : "NO"}`, p.gunFiredThisTurn ? "db-red" : "db-green", () => {
      p.gunFiredThisTurn = !p.gunFiredThisTurn;
      devCommit();
    }));
    gRow.appendChild(makeBtn("Empty", "db-muted", () => {
      p.gunBullets = 0;
      p.gunBluePos = 0;
      devCommit();
    }));
    gRow.appendChild(makeBtn("Full + Blue", "db-blue", () => {
      p.hasGun = true;
      p.gunBullets = 6;
      p.gunBluePos = 1;
      p.gunFiredThisTurn = false;
      if (!p.hand.some((c) => c.id === "gun")) p.hand.unshift(makeCard("gun", 1));
      devCommit(true, "Loaded 6/6 + Blue");
    }));
    gMeta.appendChild(gRow);
    gunTop.appendChild(gMeta);
    gunBox.appendChild(gunTop);
    split.appendChild(gunBox);
    body.appendChild(split);

    const devRelBox = makeCardBox("DEV-ONLY RELICS");
    const devRelGrid = document.createElement("div");
    devRelGrid.className = "dev-chip-grid";
    Object.values(RELIC_LIBRARY)
      .filter((r) => r.devOnly)
      .forEach((r) => {
        const owned = p.relics.includes(r.id);
        const btn = makeBtn(r.name, owned ? "db-purple" : "db-muted", () => {
          if (owned) p.relics = p.relics.filter((id) => id !== r.id);
          else p.relics.push(r.id);
          devCommit(true, `${owned ? "Removed" : "Added"} ${r.name}`);
        });
        attachDevTip(btn, `${r.name} [DEV]`, r.desc);
        devRelGrid.appendChild(btn);
      });
    devRelBox.appendChild(devRelGrid);
    body.appendChild(devRelBox);

    const normalRelics = Object.values(RELIC_LIBRARY).filter((r) => !r.devOnly);
    const relBox = makeCardBox(`Normal & Boss Relics (${p.relics.filter((id) => RELIC_LIBRARY[id] && !RELIC_LIBRARY[id].devOnly).length}/${normalRelics.length})`);
    const rAct = document.createElement("div");
    rAct.className = "dev-d-row";
    rAct.appendChild(makeBtn("Give All Normal", "db-green", () => {
      const devOwned = p.relics.filter((id) => RELIC_LIBRARY[id] && RELIC_LIBRARY[id].devOnly);
      p.relics = [...normalRelics.map((r) => r.id), ...devOwned];
      devCommit(true, "Added all normal/boss relics");
    }));
    rAct.appendChild(makeBtn("Clear All Relics", "db-red", () => { p.relics = []; devCommit(true, "Cleared all relics"); }));
    relBox.appendChild(rAct);

    const rGrid = document.createElement("div");
    rGrid.className = "dev-chip-grid";
    normalRelics.forEach((r) => {
      const owned = p.relics.includes(r.id);
      const cls = owned ? (r.boss ? "db-gold" : "db-green") : "db-muted";
      const btn = makeBtn(r.name, cls, () => {
        if (owned) p.relics = p.relics.filter((id) => id !== r.id);
        else p.relics.push(r.id);
        devCommit();
      });
      attachDevTip(btn, `${r.name}${r.boss ? " [BOSS]" : ""}`, r.desc);
      rGrid.appendChild(btn);
    });
    relBox.appendChild(rGrid);
    body.appendChild(relBox);
  } else if (accountState.devTab === "cards" && p) {
    const pileBtns = {};
    const bar = document.createElement("div");
    bar.className = "dev-toolbar";
    const pileMeta = [
      { id: "hand", label: "Hand" },
      { id: "drawPile", label: "Draw" },
      { id: "discardPile", label: "Disc" },
      { id: "masterDeck", label: "Deck" }
    ];
    pileMeta.forEach((pt) => {
      const b = makeBtn(`${pt.label} (${p[pt.id].length})`, accountState.devPileTab === pt.id ? "db-gold" : "db-muted", () => {
        accountState.devPileTab = pt.id;
        showDevModal("cards");
      });
      pileBtns[pt.id] = b;
      bar.appendChild(b);
    });
    bar.appendChild(makeBtn("Draw 1", "db-blue", () => { drawCards(p, 1); devCommit(true, "Drew 1"); }));
    bar.appendChild(makeBtn("All +1", "db-green", () => {
      (p[accountState.devPileTab] || []).forEach((c) => { if (c.id !== "gun") c.level = (c.level || 1) + 1; });
      devCommit(true, "Upgraded pile");
    }));
    bar.appendChild(makeBtn("Clear Pile", "db-red", () => {
      p[accountState.devPileTab] = [];
      devCommit(true, "Cleared pile");
    }));
    body.appendChild(bar);

    const curLabel = { hand: "Hand", drawPile: "Draw Pile", discardPile: "Discard Pile", masterDeck: "Master Deck" }[accountState.devPileTab] || "Pile";
    const pileBox = makeCardBox(`Current ${curLabel}`);
    const pileGrid = document.createElement("div");
    pileGrid.className = "dev-add-grid dev-pile-scroll";
    pileBox.appendChild(pileGrid);
    body.appendChild(pileBox);

    const renderCurrentPile = () => {
      if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
      const pileArr = p[accountState.devPileTab] || [];
      pileMeta.forEach((pt) => {
        if (pileBtns[pt.id]) pileBtns[pt.id].textContent = `${pt.label} (${p[pt.id].length})`;
      });
      pileGrid.innerHTML = "";
      if (pileArr.length === 0) {
        const emp = document.createElement("div");
        emp.className = "dev-empty";
        emp.textContent = "This pile is empty.";
        pileGrid.appendChild(emp);
        return;
      }
      pileArr.forEach((c, idx) => {
        const def = CARD_LIBRARY[c.id];
        const tile = document.createElement("div");
        tile.className = "dev-pile-tile";

        const thumb = document.createElement("div");
        thumb.className = "dev-add-thumb";
        thumb.textContent = (def && def.fallbackEmoji) || "🃏";
        const imgPath = def ? (def.getImage ? def.getImage(p) : def.image) : null;
        if (imgPath) {
          loadArt(imgPath, (url) => {
            thumb.innerHTML = `<img src="${url}" loading="lazy" alt="${def.name}" />`;
          });
        }

        const mid = document.createElement("div");
        mid.className = "dev-add-info";
        mid.innerHTML = `<strong>${def ? def.name : c.id}</strong><span>Lv ${c.level || 1}</span>`;

        const btns = document.createElement("div");
        btns.className = "dev-pile-btns";
        btns.appendChild(makeBtn("+1", "db-green", () => { c.level = (c.level || 1) + 1; renderCurrentPile(); devCommit(false); }));
        btns.appendChild(makeBtn("-1", "db-muted", () => { c.level = Math.max(1, (c.level || 1) - 1); renderCurrentPile(); devCommit(false); }));
        btns.appendChild(makeBtn("✕", "db-red", () => { pileArr.splice(idx, 1); renderCurrentPile(); devCommit(false); }));

        tile.appendChild(thumb);
        tile.appendChild(mid);
        tile.appendChild(btns);
        if (typeof attachFloatingCardTip === "function") attachFloatingCardTip(tile, c, p, false);
        pileGrid.appendChild(tile);
      });
    };
    renderCurrentPile();

    const addBox = makeCardBox(`Add Card into ${curLabel}`);
    const addBar = document.createElement("div");
    addBar.className = "dev-toolbar";
    addBar.appendChild(makeNumField("Add Lv", accountState.devAddLv, 1, Infinity, (v) => { accountState.devAddLv = v; }));

    const searchInp = document.createElement("input");
    searchInp.className = "dev-d-search";
    searchInp.placeholder = "search card...";
    searchInp.value = accountState.devCardFilter || "";
    addBar.appendChild(searchInp);

    ["all", "common", "uncommon", "rare", "curse", "special"].forEach((rk) => {
      addBar.appendChild(makeBtn(rk.toUpperCase(), accountState.devAddRarity === rk ? "db-purple" : "db-muted", () => {
        accountState.devAddRarity = rk;
        showDevModal("cards");
      }));
    });
    addBox.appendChild(addBar);

    const addGrid = document.createElement("div");
    addGrid.className = "dev-add-grid";
    addBox.appendChild(addGrid);
    body.appendChild(addBox);

    const rarRank = { common: 0, uncommon: 1, rare: 2, special: 3, curse: 4 };
    const fillCards = () => {
      const q = (searchInp.value || "").trim().toLowerCase();
      accountState.devCardFilter = searchInp.value;
      addGrid.innerHTML = "";
      Object.values(CARD_LIBRARY)
        .filter((c) => accountState.devAddRarity === "all" || c.rarity === accountState.devAddRarity)
        .filter((c) => !q || c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
        .sort((a, b) => {
          const ra = rarRank[a.rarity] !== undefined ? rarRank[a.rarity] : 9;
          const rb = rarRank[b.rarity] !== undefined ? rarRank[b.rarity] : 9;
          if (ra !== rb) return ra - rb;
          return a.name.localeCompare(b.name);
        })
        .forEach((def) => {
          const tile = document.createElement("button");
          tile.className = `dev-add-tile rar-border-${def.rarity}`;

          const thumb = document.createElement("div");
          thumb.className = "dev-add-thumb";
          thumb.textContent = def.fallbackEmoji || "🃏";
          const imgPath = def.getImage ? def.getImage(p) : def.image;
          if (imgPath) {
            loadArt(imgPath, (url) => {
              thumb.innerHTML = `<img src="${url}" loading="lazy" alt="${def.name}" />`;
            });
          }

          const info = document.createElement("div");
          info.className = "dev-add-info";
          info.innerHTML = `<strong>${def.name}</strong><span>${def.cost} NRG • ${def.rarity}</span>`;

          tile.appendChild(thumb);
          tile.appendChild(info);
          tile.addEventListener("mouseenter", () => {
            if (typeof showFloatingCardTip === "function") showFloatingCardTip(tile, makeCard(def.id, accountState.devAddLv), p, false);
          });
          tile.addEventListener("mouseleave", () => {
            if (typeof hideFloatingCardTip === "function") hideFloatingCardTip();
          });
          tile.onclick = () => {
            p[accountState.devPileTab].push(makeCard(def.id, accountState.devAddLv));
            playSfx("card", false);
            renderCurrentPile();
            devCommit(false, `+1 ${def.name} (Lv${accountState.devAddLv}) -> ${curLabel}`);
          };
          addGrid.appendChild(tile);
        });
    };
    searchInp.oninput = fillCards;
    fillCards();
  } else if (accountState.devTab === "enemies") {
    const spBox = makeCardBox("Spawn Enemy (Click multiple variants to stack!)");
    const optRow = document.createElement("div");
    optRow.className = "dev-d-row";

    const rkSel = document.createElement("select");
    rkSel.className = "dev-d-select";
    ["fight", "elite", "boss"].forEach((rk) => {
      const opt = document.createElement("option");
      opt.value = rk;
      opt.textContent = `Rank: ${rk}`;
      if (accountState.devSpawnRank === rk) opt.selected = true;
      rkSel.appendChild(opt);
    });
    rkSel.onchange = () => { accountState.devSpawnRank = rkSel.value; };

    optRow.appendChild(rkSel);
    optRow.appendChild(makeNumField("Lv", accountState.devSpawnLv, 1, Infinity, (v) => { accountState.devSpawnLv = v; }));

    Object.keys(ENEMY_VARIANTS)
      .filter((vk) => vk !== "normal")
      .forEach((vk) => {
        const vd = ENEMY_VARIANTS[vk];
        const active = accountState.devSpawnVars.includes(vk);
        const vb = makeBtn(vk.toUpperCase(), active ? "db-gold" : "db-muted", () => {
          if (active) accountState.devSpawnVars = accountState.devSpawnVars.filter((x) => x !== vk);
          else accountState.devSpawnVars.push(vk);
          showDevModal("enemies");
        });
        if (vd && vd.desc) attachDevTip(vb, vd.label, vd.desc);
        optRow.appendChild(vb);
      });

    optRow.appendChild(makeBtn("Reroll Intents", "db-blue", () => {
      state.enemies.forEach((en) => { if (en.hp > 0) rollEnemyMoves(en); });
      devCommit(true, "Rerolled enemy intents");
    }));
    optRow.appendChild(makeBtn("Trigger Beef", "db-purple", () => {
      if (typeof tryTriggerEnemyBeef === "function" && tryTriggerEnemyBeef(true)) {
        syncOnline();
        showDevToast("Triggered enemy beef!");
      } else {
        showDevToast("Need 2+ living enemies!");
      }
    }));
    spBox.appendChild(optRow);

    const picker = document.createElement("div");
    picker.className = "dev-spawn-grid";
    Object.values(ENEMY_TYPES).forEach((et) => {
      const tile = document.createElement("button");
      tile.className = `dev-spawn-tile${et.bossOnly ? " sp-boss" : ""}`;
      const thumb = document.createElement("div");
      thumb.className = "dev-spawn-thumb";
      thumb.textContent = et.emoji || "💀";
      loadArt(et.image, (url) => { thumb.innerHTML = `<img src="${url}" alt="${et.id}" />`; }, false, () => {
        if (et.fallbackImage) loadArt(et.fallbackImage, (url) => { thumb.innerHTML = `<img src="${url}" alt="${et.id}" />`; });
      });
      const lbl = document.createElement("span");
      lbl.textContent = et.name || et.id;
      tile.appendChild(thumb);
      tile.appendChild(lbl);
      attachDevTip(tile, `${et.name || et.id} (Base ${et.maxHp} HP)`, et.trait || "Click to spawn");
      tile.onclick = () => {
        const ne = createEnemy(et.id, state.enemies.length, Math.max(1, state.fightsWon + 1), accountState.devSpawnRank, [...accountState.devSpawnVars]);
        ne.level = Math.max(1, accountState.devSpawnLv || 1);
        rollEnemyMoves(ne);
        state.enemies.push(ne);
        playSfx("card", false);
        devCommit(true, `Spawned ${et.name || et.id}`);
      };
      picker.appendChild(tile);
    });
    spBox.appendChild(picker);
    body.appendChild(spBox);

    const actBox = makeCardBox(`Active Enemies (${state.enemies.length})`);
    if (state.enemies.length === 0) {
      const emp = document.createElement("div");
      emp.className = "dev-empty";
      emp.textContent = "No enemies currently in the arena.";
      actBox.appendChild(emp);
    } else {
      const list = document.createElement("div");
      list.className = "dev-active-enemies";
      state.enemies.forEach((en, idx) => {
        const tmpl = ENEMY_TYPES[en.typeId] || {};
        const enVars = getEnemyVariants(en);
        const fear = typeof computeEnemyFear === "function" ? computeEnemyFear(en) : 0;
        const row = document.createElement("div");
        row.className = "dev-en-card";

        const head = document.createElement("div");
        head.className = "dev-d-row";
        const name = document.createElement("strong");
        name.textContent = `#${idx + 1} ${tmpl.name || en.typeId} (Fear ${fear}%)`;
        head.appendChild(name);
        head.appendChild(makeNumField("HP", en.hp, 0, Infinity, (v) => { if (v > en.maxHp) en.maxHp = v; en.hp = v; devCommit(false); }));
        head.appendChild(makeNumField("Max", en.maxHp, 1, Infinity, (v) => { en.maxHp = v; en.hp = Math.min(en.hp, v); devCommit(false); }));
        head.appendChild(makeNumField("BLK", en.block, 0, Infinity, (v) => { en.block = v; devCommit(false); }));
        head.appendChild(makeNumField("LV", en.level || 1, 1, Infinity, (v) => { en.level = v; rollEnemyMoves(en); devCommit(false); }));
        row.appendChild(head);

        const vRow = document.createElement("div");
        vRow.className = "dev-d-row";
        Object.keys(ENEMY_VARIANTS)
          .filter((vk) => vk !== "normal")
          .forEach((vk) => {
            const vd = ENEMY_VARIANTS[vk];
            const hasV = enVars.includes(vk);
            const vb = makeBtn(vk.toUpperCase(), hasV ? "db-gold" : "db-muted", () => {
              const cur = getEnemyVariants(en);
              en.variants = hasV ? cur.filter((x) => x !== vk) : [...cur, vk];
              en.variantId = en.variants[0] || "normal";
              const baseAttacks = tmpl.attacksPerPlayer || 1;
              let atkBonus = 0;
              en.variants.forEach((v) => { atkBonus += ENEMY_VARIANTS[v].attacksBonus || 0; });
              en.attacksPerPlayer = baseAttacks + atkBonus;
              rollEnemyMoves(en);
              devCommit();
            });
            if (vd && vd.desc) attachDevTip(vb, vd.label, vd.desc);
            vRow.appendChild(vb);
          });
        row.appendChild(vRow);

        const row2 = document.createElement("div");
        row2.className = "dev-d-row";
        row2.appendChild(makeNumField("Stun", en.statuses.stunned, 0, 99, (v) => { en.statuses.stunned = v; rollEnemyMoves(en); devCommit(false); }));
        row2.appendChild(makeNumField("Psn", en.statuses.poisoned, 0, 99, (v) => { en.statuses.poisoned = v; devCommit(false); }));
        row2.appendChild(makeNumField("Annoy", en.statuses.annoyed, 0, 99, (v) => { en.statuses.annoyed = v; rollEnemyMoves(en); devCommit(false); }));
        row2.appendChild(makeNumField("Oil", en.statuses.oiled, 0, 99, (v) => { en.statuses.oiled = v; devCommit(false); }));
        row2.appendChild(makeBtn(`2x Atk: ${en.doubleNextAttack ? "ON" : "OFF"}`, en.doubleNextAttack ? "db-red" : "db-muted", () => {
          en.doubleNextAttack = !en.doubleNextAttack;
          rollEnemyMoves(en);
          devCommit();
        }));
        row2.appendChild(makeBtn("Force Surrender", "db-purple", () => {
          closeDevModal();
          triggerEnemySurrender(idx, null);
        }));
        row2.appendChild(makeBtn("Force Flee", "db-blue", () => {
          closeDevModal();
          attemptEnemyFlee(en, idx);
          checkBattleEnd();
          syncOnline();
          render();
        }));
        row2.appendChild(makeBtn("Kill", "db-red", () => { en.hp = 0; en.dialog = "x_x"; en.deathStamp = "DEV'D!"; devCommit(); }));
        row2.appendChild(makeBtn("Remove", "db-red", () => { state.enemies.splice(idx, 1); devCommit(); }));
        row.appendChild(row2);
        list.appendChild(row);
      });
      actBox.appendChild(list);
    }
    body.appendChild(actBox);
  } else if (accountState.devTab === "dialogue") {
    if (!Array.isArray(state.fakePlayers)) state.fakePlayers = [];
    if (!accountState.devDlgTarget) accountState.devDlgTarget = "all";
    if (!accountState.devDlgCat) accountState.devDlgCat = "Card Played";

    const fakeBox = makeCardBox(`Fake Players (Dialogue Only: ${state.fakePlayers.length})`);
    const fakeRow = document.createElement("div");
    fakeRow.className = "dev-d-row";
    const fInp = document.createElement("input");
    fInp.className = "dev-d-search";
    fInp.placeholder = "fake teammate name...";
    fInp.maxLength = 14;
    fakeRow.appendChild(fInp);
    fakeRow.appendChild(makeBtn("+ Add Fake", "db-green", () => {
      const nm = fInp.value.trim().slice(0, 14) || randomFrom(["Bob", "Timmy", "Goober", "Dave", "Steve", "Greg"]);
      state.fakePlayers.push(nm);
      devCommit(true, `Added fake player: ${nm}`);
    }));
    fakeRow.appendChild(makeBtn("+3 Random", "db-blue", () => {
      ["Bob", "Goober", "Timmy"].forEach((nm) => state.fakePlayers.push(nm));
      devCommit(true, "Added 3 fake players");
    }));
    fakeRow.appendChild(makeBtn("Clear Fakes", "db-red", () => {
      state.fakePlayers = [];
      devCommit(true, "Cleared fake players");
    }));
    fakeBox.appendChild(fakeRow);

    if (state.fakePlayers.length > 0) {
      const fChips = document.createElement("div");
      fChips.className = "dev-chip-grid";
      state.fakePlayers.forEach((nm, idx) => {
        fChips.appendChild(makeBtn(`${nm} ✕`, "db-gold", () => {
          state.fakePlayers.splice(idx, 1);
          devCommit();
        }));
      });
      fakeBox.appendChild(fChips);
    }
    body.appendChild(fakeBox);

    const mem = state.waveMemory || {};
    const rmem = state.runMemory || {};
    const rep = state.reputation || {};
    const repLbl = typeof getPlayerRepTitle === "function" ? getPlayerRepTitle(p) : "NOBODY";
    const memBox = makeCardBox("Reputation, Full AI Memory & Custom Dialog");

    const memInfo = document.createElement("div");
    memInfo.className = "dev-mem-strip";
    memInfo.textContent = `REP: ${repLbl} | Kills:${rep.kills || 0} Spared:${rep.spared || 0} Fled:${rep.fled || 0} Bosses:${rep.bossesKilled || 0} | Healed Allies:${rep.healedAllies || 0} (+${rep.totalHpHealed || 0}HP / +${rep.totalBlkGiven || 0}BLK) | Healed/Buffed Enemies:${rep.healedEnemies || 0}/${rep.blockedEnemies || 0} | TotalDMG:${rep.totalDmgDealt || 0}`;
    memBox.appendChild(memInfo);

    const memGrid = document.createElement("div");
    memGrid.className = "dev-mem-grid";

    const addMemCard = (title, lines) => {
      const mc = document.createElement("div");
      mc.className = "dev-mem-card";
      const st = document.createElement("strong");
      st.textContent = title;
      const bodyDiv = document.createElement("div");
      bodyDiv.className = "dev-mem-lines";
      if (!lines || lines.length === 0) {
        const emp = document.createElement("span");
        emp.className = "dev-mem-empty";
        emp.textContent = "none recorded yet";
        bodyDiv.appendChild(emp);
      } else {
        lines.forEach((txt) => {
          const d = document.createElement("div");
          d.textContent = txt;
          bodyDiv.appendChild(d);
        });
      }
      mc.appendChild(st);
      mc.appendChild(bodyDiv);
      memGrid.appendChild(mc);
    };

    const killLines = [
      ...(mem.killRecords || []).map((k) => `[W${state.wave}] ${k}`),
      ...(rmem.killedHistory || []).slice(-8).reverse().map((k) => `[W${k.wave}] ${k.killer} ${k.method} ${k.name}`)
    ];
    addMemCard(`Kills (${rep.kills || 0})`, killLines.slice(0, 12));

    const playedCounts = Object.entries(rmem.cardsPlayedCounts || {}).map(([k, v]) => `${k} x${v}`);
    const drawnCounts = Object.entries(rmem.cardsDrawnCounts || {}).map(([k, v]) => `${k} x${v}`);
    const cardMemLines = [
      `Wave Played (${mem.totalCardsPlayed || 0}): ${(mem.playedHistory || []).slice(-8).map((x) => `${x.actor}:${x.cardName}`).join(", ") || "none"}`,
      `Wave Drawn (${mem.totalCardsDrawn || 0}): ${(mem.drawnHistory || []).slice(-10).join(", ") || "none"}`,
      `Run Played: ${playedCounts.slice(0, 10).join(", ") || "none"}`,
      `Run Drawn: ${drawnCounts.slice(0, 10).join(", ") || "none"}`
    ];
    addMemCard("Cards Played & Drawn", cardMemLines);

    const healLines = [...(mem.healEvents || []), ...(rmem.supportHistory || []).slice(-8)]
      .reverse()
      .slice(0, 12)
      .map((h) => `${h.healer} -> ${h.ally} [${(h.targetSide || "ally").toUpperCase()}] +${h.amount || 0} ${h.kind || "HP"} (${h.card})`);
    addMemCard("Heals & Block Given (HP/BLK)", healLines);

    const beefLines = [
      ...(mem.beefPairs || []).map((b) => `BEEF: ${b.aName} <-> ${b.bName}`),
      ...(mem.enemyActions || []).slice(-8).reverse().map((a) => `${a.enemyName}: ${a.action}${a.targetName ? ` -> ${a.targetName}` : ""}`)
    ];
    addMemCard("Enemy Beefs & Actions", beefLines);

    memBox.appendChild(memGrid);

    const customRow = document.createElement("div");
    customRow.className = "dev-d-row";

    const tgtSel = document.createElement("select");
    tgtSel.className = "dev-d-select";
    const allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "Target: ALL Enemies";
    tgtSel.appendChild(allOpt);
    state.enemies.forEach((en, i) => {
      const tmpl = ENEMY_TYPES[en.typeId] || {};
      const o = document.createElement("option");
      o.value = String(i);
      o.textContent = `#${i + 1} ${tmpl.name || en.typeId}`;
      if (accountState.devDlgTarget === String(i)) o.selected = true;
      tgtSel.appendChild(o);
    });
    tgtSel.onchange = () => { accountState.devDlgTarget = tgtSel.value; };
    customRow.appendChild(tgtSel);

    const applyCustomLine = (rawText) => {
      const targets =
        accountState.devDlgTarget === "all"
          ? livingEnemies()
          : [state.enemies[Number(accountState.devDlgTarget)]].filter(Boolean);
      targets.forEach((en) => {
        const ctx = getDialogueCtx(p, en);
        if (typeof setEnemyRawDialog === "function") setEnemyRawDialog(en, rawText, true, true, ctx);
        else {
          en.dialog = formatDialogueLine(rawText, ctx);
          if (typeof updateEnemyDialogDom === "function") updateEnemyDialogDom(en);
        }
      });
      syncOnline();
      showDevToast("Updated enemy dialog!");
    };

    const cInp = document.createElement("input");
    cInp.className = "dev-d-search";
    cInp.placeholder = "type ANY custom dialog ({player}, {ally}, {b} supported)...";
    customRow.appendChild(cInp);
    customRow.appendChild(makeBtn("Set Custom", "db-purple", () => {
      if (!cInp.value.trim()) return;
      applyCustomLine(cInp.value.trim());
    }));
    customRow.appendChild(makeBtn("Trigger Beef", "db-gold", () => {
      if (typeof tryTriggerEnemyBeef === "function" && tryTriggerEnemyBeef(true)) {
        syncOnline();
        showDevToast("Triggered enemy beef!");
      } else {
        showDevToast("Need 2+ living enemies!");
      }
    }));
    memBox.appendChild(customRow);
    body.appendChild(memBox);

    const catalog = typeof getAllDialogueCatalog === "function" ? getAllDialogueCatalog() : {};
    const catKeys = Object.keys(catalog);
    if (!catalog[accountState.devDlgCat] && catKeys.length > 0) accountState.devDlgCat = catKeys[0];

    const browseBox = makeCardBox("All Dialogue Lines (Click any line to make enemy say it!)");
    const bBar = document.createElement("div");
    bBar.className = "dev-d-row";

    const catSel = document.createElement("select");
    catSel.className = "dev-d-select";
    catKeys.forEach((ck) => {
      const o = document.createElement("option");
      o.value = ck;
      o.textContent = `${ck} (${catalog[ck].length})`;
      if (accountState.devDlgCat === ck) o.selected = true;
      catSel.appendChild(o);
    });
    catSel.onchange = () => {
      accountState.devDlgCat = catSel.value;
      showDevModal("dialogue");
    };
    bBar.appendChild(catSel);

    const dSearch = document.createElement("input");
    dSearch.className = "dev-d-search";
    dSearch.placeholder = "filter dialogue...";
    dSearch.value = accountState.devDlgFilter || "";
    bBar.appendChild(dSearch);
    browseBox.appendChild(bBar);

    const dList = document.createElement("div");
    dList.className = "dev-dlg-list";
    browseBox.appendChild(dList);
    body.appendChild(browseBox);

    const fillDlg = () => {
      const q = (dSearch.value || "").trim().toLowerCase();
      accountState.devDlgFilter = dSearch.value;
      dList.innerHTML = "";
      const items = catalog[accountState.devDlgCat] || [];
      items
        .filter((it) => !q || it.line.toLowerCase().includes(q) || it.tag.toLowerCase().includes(q))
        .forEach((it) => {
          const row = document.createElement("button");
          row.className = "dev-dlg-item";
          row.innerHTML = `<span class="dev-dlg-tag">${it.tag}</span><span class="dev-dlg-txt">"${it.line}"</span>`;
          row.onclick = () => applyCustomLine(it.line);
          dList.appendChild(row);
        });
    };
    dSearch.oninput = fillDlg;
    fillDlg();
  } else {
    const progBox = makeCardBox("Run Progress");
    const pRow = document.createElement("div");
    pRow.className = "dev-d-row";
    pRow.appendChild(makeNumField("Wave", state.wave, 1, Infinity, (v) => { state.wave = v; devCommit(false); }));
    pRow.appendChild(makeNumField("FightsWon", state.fightsWon, 0, Infinity, (v) => { state.fightsWon = v; devCommit(false); }));
    const ntSel = document.createElement("select");
    ntSel.className = "dev-d-select";
    ["fight", "elite", "boss"].forEach((nt) => {
      const o = document.createElement("option");
      o.value = nt;
      o.textContent = `Node: ${nt}`;
      if (state.nodeType === nt) o.selected = true;
      ntSel.appendChild(o);
    });
    ntSel.onchange = () => { state.nodeType = ntSel.value; devCommit(false); };
    pRow.appendChild(ntSel);
    progBox.appendChild(pRow);
    body.appendChild(progBox);

    const clearAllPending = () => {
      if (typeof hideTitleScreen === "function") hideTitleScreen();
      state.pendingClassPick = null;
      state.pendingTape = null;
      state.pendingAllyPick = null;
      state.pendingSupportPick = null;
      state.pendingSurrender = null;
      state.pendingRelicPick = null;
      state.pendingReward = null;
      state.pendingPath = null;
      state.pendingShop = null;
      state.pendingCampfire = null;
      state.pendingEvent = null;
      state.pendingVictory = null;
      state.gameOver = null;
      closeModal();
      if (typeof closeMapOverlay === "function") closeMapOverlay();
      closeDevModal();
    };

    const scBox = makeCardBox("Jump to Scene");
    const sRow = document.createElement("div");
    sRow.className = "dev-chip-grid";
    [
      { label: "Title Screen", cls: "db-muted", fn: () => { clearAllPending(); showTitleScreen(); } },
      { label: "Class Picker", cls: "db-purple", fn: () => { clearAllPending(); state.pendingClassPick = { donePlayers: {} }; syncOnline(); render(); syncModalsFromState(); } },
      { label: "Fight", cls: "db-green", fn: () => { clearAllPending(); startBattle(state.wave, "fight"); } },
      { label: "Elite Fight", cls: "db-gold", fn: () => { clearAllPending(); startBattle(state.wave, "elite"); } },
      { label: "Boss Fight", cls: "db-red", fn: () => { clearAllPending(); startBattle(state.wave, "boss"); } },
      { label: "Stage Map", cls: "db-blue", fn: () => { clearAllPending(); openPathChoices(); } },
      { label: "Merchant Shop", cls: "db-blue", fn: () => { clearAllPending(); openShopNode(); } },
      { label: "Campfire", cls: "db-blue", fn: () => { clearAllPending(); openCampfireNode(); } },
      { label: "Relic Draft", cls: "db-gold", fn: () => { clearAllPending(); startRelicQueue(0, false); } },
      { label: "Boss Relic Draft", cls: "db-gold", fn: () => { clearAllPending(); startRelicQueue(0, true); } },
      { label: "Card Reward", cls: "db-gold", fn: () => { clearAllPending(); startRewardQueue(0); } },
      { label: "Game Over", cls: "db-red", fn: () => { clearAllPending(); state.gameOver = { title: "dev game over", subtitle: `wave ${state.wave}` }; syncOnline(); render(); syncModalsFromState(); } }
    ].forEach((b) => sRow.appendChild(makeBtn(b.label, b.cls, b.fn)));
    scBox.appendChild(sRow);
    body.appendChild(scBox);

    const evBox = makeCardBox("Mystery Events");
    const evRow = document.createElement("div");
    evRow.className = "dev-chip-grid";
    MYSTERY_EVENTS.forEach((ev) => {
      const eb = makeBtn(ev.title, "db-muted", () => {
        clearAllPending();
        const triviaIdx = ev.id === "cash_cab" ? Math.floor(Math.random() * GOOF_TRIVIA_BANK.length) : 0;
        const briefcases = ev.id === "briefcase_deal" ? shuffle(["jackpot", "cash", "goose"]) : null;
        state.pendingEvent = { eventId: ev.id, triviaIdx, briefcases, results: {}, donePlayers: {} };
        syncOnline();
        render();
        syncModalsFromState();
      });
      attachDevTip(eb, ev.title, ev.text);
      evRow.appendChild(eb);
    });
    evBox.appendChild(evRow);
    body.appendChild(evBox);
  }

  overlay.classList.remove("hidden");
}