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
  return {
    version: 2,
    savedAt: Date.now(),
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
  if (net.mode !== "solo") return;
  if (state.gameOver || state.pendingClassPick || !state.players || state.players.length === 0) return;
  const payload = buildSavePayload();
  const store = saveSlotLocal(accountState.activeSlot, payload);
  if (alsoCloud && DevicalsClient.getIdentity().user) {
    syncCloudSlots(store);
  }
}

function restoreRunFromPayload(payload, persistSlotId = null) {
  if (!isValidSavePayload(payload)) return false;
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
  if (!payload && sid === accountState.activeSlot && net.mode === "solo" && !state.pendingClassPick && !state.gameOver) {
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
  const p0 = payload.snapshot.players[0];
  const cls = CLASS_LIBRARY[payload.classId || (p0 && p0.classId) || "goofball"];
  const clsName = cls ? cls.name : "Goofball";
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
      const { localStore } = mergeCloudIntoLocal(user.settings[CLOUD_NAMESPACE]);
      if (autoResumeCloud && net.mode === "solo" && state.pendingClassPick) {
        const pickSlot = localStore.slots[accountState.activeSlot]
          ? accountState.activeSlot
          : SLOT_IDS.find((sid) => localStore.slots[sid]);
        if (pickSlot && localStore.slots[pickSlot]) {
          restoreRunFromPayload(localStore.slots[pickSlot], pickSlot);
        }
      }
    } else {
      accountState.cloudSlots = null;
    }
    render();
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
  const activeSave = store.slots[accountState.activeSlot];
  if (activeSave && !activeSave.snapshot.gameOver && !activeSave.snapshot.pendingClassPick) {
    restoreRunFromPayload(activeSave, null);
  } else {
    startNewRun();
  }
  refreshAccountSession(true);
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
    keysBox.textContent = "1-9 play card | Tab target | Space / E end turn | A / D scroll hand";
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
    const store = getLocalSlotsStore();
    SLOT_IDS.forEach((sid) => {
      const saved = store.slots[sid];
      const isAct = sid === accountState.activeSlot;

      const card = document.createElement("div");
      card.className = `save-slot-card${isAct ? " active" : ""}`;

      const infoCol = document.createElement("div");
      infoCol.className = "save-slot-info";
      const title = document.createElement("strong");
      title.textContent = `Slot ${sid}${isAct ? " [ACTIVE]" : ""}`;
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

      const saveBtn = document.createElement("button");
      saveBtn.className = "dev-mini-btn dev-btn-green";
      saveBtn.textContent = "Save";
      saveBtn.disabled = net.mode !== "solo" || Boolean(state.pendingClassPick) || Boolean(state.gameOver);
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
      loadBtn.className = "dev-mini-btn";
      loadBtn.textContent = "Load";
      loadBtn.disabled = !saved || net.mode !== "solo";
      loadBtn.onclick = () => {
        if (!saved) return;
        const st = getLocalSlotsStore();
        st.activeSlot = sid;
        writeLocalSlotsStore(st);
        accountState.activeSlot = sid;
        restoreRunFromPayload(saved, null);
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
      impBtn.disabled = net.mode !== "solo";
      impBtn.onclick = () => fileInp.click();

      const delBtn = document.createElement("button");
      delBtn.className = "dev-mini-btn dev-btn-red";
      delBtn.textContent = "X";
      delBtn.disabled = !saved;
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
        if (net.mode === "solo" && !state.pendingClassPick && !state.gameOver) {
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

function devCommit(reopen = true) {
  syncOnline();
  render();
  if (reopen && state.modalMode === "viewer") {
    showDevModal(accountState.devTab);
  }
}

function showDevModal(tab = null) {
  if (!isErrorDev()) return;
  if (tab) accountState.devTab = tab;
  if (accountState.devPlayerIdx >= state.players.length) accountState.devPlayerIdx = 0;
  if (!accountState.devAddDest) accountState.devAddDest = "hand";
  if (!accountState.devAddLv) accountState.devAddLv = 1;
  if (!accountState.devSpawnVar) accountState.devSpawnVar = "normal";
  if (!accountState.devSpawnRank) accountState.devSpawnRank = "fight";
  if (!accountState.devSpawnLv) accountState.devSpawnLv = 1;

  state.modalMode = "viewer";
  els.modalTitle.textContent = "DEV MENU";
  els.modalSubtitle.textContent = "";
  els.modalCustom.innerHTML = "";
  els.modalCards.innerHTML = "";
  els.modalActions.innerHTML = "";

  const tabs = document.createElement("div");
  tabs.className = "tab-bar";
  [
    { id: "player", label: "Player & Gun" },
    { id: "addcards", label: "Add Cards" },
    { id: "piles", label: "Edit Piles" },
    { id: "enemies", label: "Enemies" },
    { id: "scene", label: "Scenes" }
  ].forEach((t) => {
    const b = document.createElement("button");
    b.className = `tab-btn${accountState.devTab === t.id ? " active" : ""}`;
    b.textContent = t.label;
    b.onclick = () => showDevModal(t.id);
    tabs.appendChild(b);
  });
  els.modalCustom.appendChild(tabs);

  const panel = document.createElement("div");
  panel.className = "dev-panel";

  const makeSection = (title) => {
    const sec = document.createElement("div");
    sec.className = "dev-section";
    const h = document.createElement("div");
    h.className = "dev-section-title";
    h.textContent = title;
    sec.appendChild(h);
    return sec;
  };

  const makeBtn = (label, cls, fn) => {
    const b = document.createElement("button");
    b.className = `dev-mini-btn${cls ? " " + cls : ""}`;
    b.textContent = label;
    b.onclick = fn;
    return b;
  };

  const makeLiveNum = (label, val, min, max, onChange) => {
    const wrap = document.createElement("label");
    wrap.className = "dev-field";
    wrap.textContent = label;
    const inp = document.createElement("input");
    inp.type = "number";
    inp.className = "dev-num";
    inp.min = String(min);
    inp.max = String(max);
    inp.value = String(val);
    inp.onchange = () => {
      const n = Math.max(min, Math.min(max, Number(inp.value) || 0));
      inp.value = String(n);
      onChange(n);
    };
    wrap.appendChild(inp);
    return { wrap, inp };
  };

  const makePlayerRow = () => {
    const row = document.createElement("div");
    row.className = "dev-row";
    const sel = document.createElement("select");
    sel.className = "dev-select";
    state.players.forEach((pl, i) => {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = `${pl.name} (${pl.hp}/${pl.maxHp} HP)`;
      if (i === accountState.devPlayerIdx) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.onchange = () => {
      accountState.devPlayerIdx = Number(sel.value);
      showDevModal(accountState.devTab);
    };
    row.appendChild(sel);
    return row;
  };

  const p = state.players[accountState.devPlayerIdx] || state.players[0];

  if (accountState.devTab === "player" && p) {
    const statSec = makeSection("Stats");
    const topRow = makePlayerRow();
    topRow.appendChild(makeBtn("Full Heal", "dev-btn-green", () => { p.hp = p.maxHp; devCommit(); }));
    topRow.appendChild(makeBtn("+10 NRG", "dev-btn-blue", () => { p.energy += 10; devCommit(); }));
    topRow.appendChild(makeBtn("+500 Le Coin", "", () => { p.bux += 500; devCommit(); }));
    topRow.appendChild(makeBtn("+50 BLK", "dev-btn-blue", () => { p.block += 50; devCommit(); }));
    statSec.appendChild(topRow);

    const numRow = document.createElement("div");
    numRow.className = "dev-row";
    [
      makeLiveNum("HP", p.hp, 0, 9999, (v) => { p.hp = Math.min(p.maxHp, v); devCommit(false); }).wrap,
      makeLiveNum("MaxHP", p.maxHp, 1, 9999, (v) => { p.maxHp = v; p.hp = Math.min(p.hp, v); devCommit(false); }).wrap,
      makeLiveNum("BLK", p.block, 0, 9999, (v) => { p.block = v; devCommit(false); }).wrap,
      makeLiveNum("NRG", p.energy, 0, 999, (v) => { p.energy = v; devCommit(false); }).wrap,
      makeLiveNum("MaxNRG", p.baseMaxEnergy, 1, 999, (v) => { p.baseMaxEnergy = v; devCommit(false); }).wrap,
      makeLiveNum("LeCoin", p.bux, 0, 99999, (v) => { p.bux = v; devCommit(false); }).wrap
    ].forEach((el) => numRow.appendChild(el));
    statSec.appendChild(numRow);
    panel.appendChild(statSec);

    const gunSec = makeSection("The Gun");
    const gunWrap = document.createElement("div");
    gunWrap.className = "dev-gun-box";

    const gunImg = document.createElement("img");
    gunImg.className = "dev-gun-preview";
    gunImg.alt = "gun";
    loadArt(CARD_LIBRARY.gun.getImage(p), (url) => { gunImg.src = url; });
    gunWrap.appendChild(gunImg);

    const gunControls = document.createElement("div");
    gunControls.className = "dev-gun-controls";

    const gRow1 = document.createElement("div");
    gRow1.className = "dev-row";
    gRow1.appendChild(makeBtn(`Has Gun: ${p.hasGun ? "ON" : "OFF"}`, p.hasGun ? "dev-btn-green" : "dev-btn-muted", () => {
      p.hasGun = !p.hasGun;
      if (p.hasGun && !p.hand.some((c) => c.id === "gun")) p.hand.unshift(makeCard("gun", 1));
      if (!p.hasGun) p.hand = p.hand.filter((c) => c.id !== "gun");
      devCommit();
    }));
    gRow1.appendChild(makeBtn(`Gun Fired: ${p.gunFiredThisTurn ? "YES" : "NO"}`, p.gunFiredThisTurn ? "dev-btn-red" : "dev-btn-green", () => {
      p.gunFiredThisTurn = !p.gunFiredThisTurn;
      devCommit();
    }));
    gRow1.appendChild(makeBtn(`Speedloader: ${p.usedSpeedloader ? "USED" : "READY"}`, p.usedSpeedloader ? "dev-btn-muted" : "dev-btn-green", () => {
      p.usedSpeedloader = !p.usedSpeedloader;
      devCommit();
    }));
    gunControls.appendChild(gRow1);

    const gRow2 = document.createElement("div");
    gRow2.className = "dev-row";
    gRow2.appendChild(makeBtn("- Bullet", "dev-btn-muted", () => {
      p.gunBullets = Math.max(0, p.gunBullets - 1);
      if (p.gunBluePos > p.gunBullets) p.gunBluePos = 0;
      devCommit();
    }));
    gRow2.appendChild(makeBtn(`Bullets: ${p.gunBullets}/6`, "", () => {
      p.gunBullets = p.gunBullets >= 6 ? 0 : p.gunBullets + 1;
      if (p.gunBluePos > p.gunBullets) p.gunBluePos = 0;
      devCommit();
    }));
    gRow2.appendChild(makeBtn("+ Bullet", "dev-btn-green", () => {
      p.hasGun = true;
      p.gunBullets = Math.min(6, p.gunBullets + 1);
      devCommit();
    }));
    gRow2.appendChild(makeBtn(`Blue: ${p.gunBluePos ? "#" + p.gunBluePos : "OFF"}`, p.gunBluePos ? "dev-btn-blue" : "dev-btn-muted", () => {
      if (p.gunBullets === 0) {
        p.gunBullets = 1;
        p.gunBluePos = 1;
      } else {
        p.gunBluePos = p.gunBluePos >= p.gunBullets ? 0 : p.gunBluePos + 1;
      }
      devCommit();
    }));
    gRow2.appendChild(makeBtn("Full + Blue", "dev-btn-blue", () => {
      p.hasGun = true;
      p.gunBullets = 6;
      p.gunBluePos = 1;
      p.gunFiredThisTurn = false;
      if (!p.hand.some((c) => c.id === "gun")) p.hand.unshift(makeCard("gun", 1));
      devCommit();
    }));
    gunControls.appendChild(gRow2);

    gunWrap.appendChild(gunControls);
    gunSec.appendChild(gunWrap);
    panel.appendChild(gunSec);

    const stSec = makeSection("Statuses");
    const stRow = document.createElement("div");
    stRow.className = "dev-row";
    [
      makeLiveNum("Stun", p.statuses.stunned, 0, 99, (v) => { p.statuses.stunned = v; devCommit(false); }).wrap,
      makeLiveNum("Poison", p.statuses.poisoned, 0, 99, (v) => { p.statuses.poisoned = v; devCommit(false); }).wrap,
      makeLiveNum("Annoy", p.statuses.annoyed, 0, 99, (v) => { p.statuses.annoyed = v; devCommit(false); }).wrap,
      makeLiveNum("AnnoyAtk", p.statuses.annoyedAtk, 0, 99, (v) => { p.statuses.annoyedAtk = v; devCommit(false); }).wrap,
      makeBtn(`Embarrassed: ${p.statuses.embarrassed > 0 ? "YES" : "NO"}`, p.statuses.embarrassed > 0 ? "dev-btn-red" : "dev-btn-muted", () => {
        p.statuses.embarrassed = p.statuses.embarrassed > 0 ? 0 : 1;
        devCommit();
      }),
      makeBtn("Clear", "dev-btn-red", () => {
        p.statuses = { stunned: 0, poisoned: 0, annoyed: 0, annoyedAtk: 0, embarrassed: 0 };
        devCommit();
      })
    ].forEach((el) => stRow.appendChild(el));
    stSec.appendChild(stRow);
    panel.appendChild(stSec);

    const relSec = makeSection("Relics (click to toggle)");
    const rTop = document.createElement("div");
    rTop.className = "dev-row";
    rTop.appendChild(makeBtn("Give All", "dev-btn-green", () => {
      p.relics = Object.keys(RELIC_LIBRARY);
      devCommit();
    }));
    rTop.appendChild(makeBtn("Clear All", "dev-btn-red", () => {
      p.relics = [];
      devCommit();
    }));
    relSec.appendChild(rTop);

    const rGrid = document.createElement("div");
    rGrid.className = "dev-row";
    Object.values(RELIC_LIBRARY).forEach((r) => {
      const owned = p.relics.includes(r.id);
      const cls = owned ? (r.boss ? "" : "dev-btn-green") : "dev-btn-muted";
      const btn = makeBtn(r.name, cls, () => {
        if (owned) p.relics = p.relics.filter((id) => id !== r.id);
        else p.relics.push(r.id);
        devCommit();
      });
      btn.title = r.desc;
      rGrid.appendChild(btn);
    });
    relSec.appendChild(rGrid);
    panel.appendChild(relSec);
  } else if (accountState.devTab === "addcards" && p) {
    const topSec = makeSection("Click any card below to add it");
    const ctrlRow = makePlayerRow();

    [
      { id: "hand", label: `Hand (${p.hand.length})` },
      { id: "drawPile", label: `Draw (${p.drawPile.length})` },
      { id: "discardPile", label: `Disc (${p.discardPile.length})` },
      { id: "masterDeck", label: `Deck (${p.masterDeck.length})` }
    ].forEach((dest) => {
      const b = document.createElement("button");
      b.className = `tab-btn${accountState.devAddDest === dest.id ? " active" : ""}`;
      b.textContent = dest.label;
      b.onclick = () => {
        accountState.devAddDest = dest.id;
        showDevModal("addcards");
      };
      ctrlRow.appendChild(b);
    });

    ctrlRow.appendChild(makeLiveNum("Lv", accountState.devAddLv, 1, 20, (v) => {
      accountState.devAddLv = v;
    }).wrap);

    const searchInp = document.createElement("input");
    searchInp.className = "dev-text";
    searchInp.placeholder = "search card...";
    searchInp.value = accountState.devCardFilter || "";
    ctrlRow.appendChild(searchInp);
    topSec.appendChild(ctrlRow);
    panel.appendChild(topSec);

    const grid = document.createElement("div");
    grid.className = "dev-card-grid";

    const fillCards = () => {
      const q = (searchInp.value || "").trim().toLowerCase();
      accountState.devCardFilter = searchInp.value;
      grid.innerHTML = "";
      Object.values(CARD_LIBRARY)
        .filter((c) => !q || c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
        .sort((a, b) => a.name.localeCompare(b.name))
        .forEach((def) => {
          const slot = document.createElement("div");
          slot.className = "dev-card-slot";
          const preview = makeCard(def.id, accountState.devAddLv);
          const cardEl = buildCardElement(preview, -1, true, 0, p);
          cardEl.title = `${def.name}: ${getCardDesc(preview, p, true, false)}`;
          cardEl.onclick = () => {
            p[accountState.devAddDest].push(makeCard(def.id, accountState.devAddLv));
            playSfx("card", false);
            devCommit();
          };
          const cap = document.createElement("div");
          cap.className = "dev-card-cap";
          cap.textContent = def.name;
          slot.appendChild(cardEl);
          slot.appendChild(cap);
          grid.appendChild(slot);
        });
    };
    searchInp.oninput = fillCards;
    fillCards();
    panel.appendChild(grid);
  } else if (accountState.devTab === "piles" && p) {
    const pileSec = makeSection("Active Piles");
    const pTabs = makePlayerRow();
    [
      { id: "hand", label: `Hand (${p.hand.length})` },
      { id: "drawPile", label: `Draw (${p.drawPile.length})` },
      { id: "discardPile", label: `Disc (${p.discardPile.length})` },
      { id: "masterDeck", label: `Deck (${p.masterDeck.length})` }
    ].forEach((pt) => {
      const b = document.createElement("button");
      b.className = `tab-btn${accountState.devPileTab === pt.id ? " active" : ""}`;
      b.textContent = pt.label;
      b.onclick = () => {
        accountState.devPileTab = pt.id;
        showDevModal("piles");
      };
      pTabs.appendChild(b);
    });
    const pileArr = p[accountState.devPileTab] || [];
    pTabs.appendChild(makeBtn("Draw 1", "dev-btn-blue", () => { drawCards(p, 1); devCommit(); }));
    pTabs.appendChild(makeBtn("All +1", "dev-btn-green", () => { pileArr.forEach((c) => { if (c.id !== "gun") c.level = (c.level || 1) + 1; }); devCommit(); }));
    pTabs.appendChild(makeBtn("Clear", "dev-btn-red", () => { p[accountState.devPileTab] = []; devCommit(); }));
    pileSec.appendChild(pTabs);
    panel.appendChild(pileSec);

    const grid = document.createElement("div");
    grid.className = "dev-card-grid";
    if (pileArr.length === 0) {
      const emp = document.createElement("div");
      emp.className = "settings-info";
      emp.textContent = "pile is empty";
      grid.appendChild(emp);
    } else {
      pileArr.forEach((c, idx) => {
        const def = CARD_LIBRARY[c.id];
        const slot = document.createElement("div");
        slot.className = "dev-card-slot";
        const cardEl = buildCardElement(c, -1, true, 0, p);
        cardEl.classList.add("view-only");
        cardEl.title = `${def ? def.name : c.id} Lv ${c.level || 1}`;

        const cap = document.createElement("div");
        cap.className = "dev-card-cap";
        cap.textContent = `${def ? def.name : c.id} (Lv ${c.level || 1})`;

        const btns = document.createElement("div");
        btns.className = "dev-card-btns";
        btns.appendChild(makeBtn("+1", "dev-btn-green", () => { c.level = (c.level || 1) + 1; devCommit(); }));
        btns.appendChild(makeBtn("-1", "dev-btn-muted", () => { c.level = Math.max(1, (c.level || 1) - 1); devCommit(); }));
        btns.appendChild(makeBtn("X", "dev-btn-red", () => { pileArr.splice(idx, 1); devCommit(); }));

        slot.appendChild(cardEl);
        slot.appendChild(cap);
        slot.appendChild(btns);
        grid.appendChild(slot);
      });
    }
    panel.appendChild(grid);
  } else if (accountState.devTab === "enemies") {
    const spSec = makeSection("Click an enemy to spawn");
    const optRow = document.createElement("div");
    optRow.className = "dev-row";

    const vSel = document.createElement("select");
    vSel.className = "dev-select";
    Object.keys(ENEMY_VARIANTS).forEach((vk) => {
      const opt = document.createElement("option");
      opt.value = vk;
      opt.textContent = `Variant: ${vk}`;
      if (accountState.devSpawnVar === vk) opt.selected = true;
      vSel.appendChild(opt);
    });
    vSel.onchange = () => { accountState.devSpawnVar = vSel.value; };

    const rkSel = document.createElement("select");
    rkSel.className = "dev-select";
    ["fight", "elite", "boss"].forEach((rk) => {
      const opt = document.createElement("option");
      opt.value = rk;
      opt.textContent = `Rank: ${rk}`;
      if (accountState.devSpawnRank === rk) opt.selected = true;
      rkSel.appendChild(opt);
    });
    rkSel.onchange = () => { accountState.devSpawnRank = rkSel.value; };

    const lvF = makeLiveNum("Lv", accountState.devSpawnLv, 1, 99, (v) => { accountState.devSpawnLv = v; });

    optRow.appendChild(vSel);
    optRow.appendChild(rkSel);
    optRow.appendChild(lvF.wrap);
    optRow.appendChild(makeBtn("Reroll Intents", "dev-btn-blue", () => {
      state.enemies.forEach((en) => { if (en.hp > 0) rollEnemyMoves(en); });
      devCommit();
    }));
    optRow.appendChild(makeBtn("Kill All", "dev-btn-red", () => {
      state.enemies.forEach((en) => { en.hp = 0; en.dialog = "x_x"; });
      closeModal();
      checkBattleEnd();
      syncOnline();
      render();
    }));
    spSec.appendChild(optRow);

    const picker = document.createElement("div");
    picker.className = "dev-enemy-picker";
    Object.values(ENEMY_TYPES).forEach((et) => {
      const tile = document.createElement("div");
      tile.className = "dev-enemy-tile";
      const img = document.createElement("img");
      img.alt = et.id;
      loadArt(et.image, (url) => { img.src = url; });
      const lbl = document.createElement("span");
      lbl.textContent = et.id;
      tile.appendChild(img);
      tile.appendChild(lbl);
      tile.onclick = () => {
        const ne = createEnemy(et.id, state.enemies.length, Math.max(1, state.fightsWon + 1), accountState.devSpawnRank);
        ne.level = Math.max(1, accountState.devSpawnLv || 1);
        ne.variantId = accountState.devSpawnVar;
        const vd = ENEMY_VARIANTS[accountState.devSpawnVar];
        if (vd) {
          ne.block += vd.startBlock;
          ne.statuses.annoyed = vd.startAnnoyed;
          ne.statuses.annoyedAtk = vd.startAnnoyed > 0 ? 1 : 0;
          ne.statuses.oiled = vd.startOiled;
        }
        rollEnemyMoves(ne);
        state.enemies.push(ne);
        playSfx("card", false);
        devCommit();
      };
      picker.appendChild(tile);
    });
    spSec.appendChild(picker);
    panel.appendChild(spSec);

    const actSec = makeSection(`Active Enemies (${state.enemies.length})`);
    const eList = document.createElement("div");
    eList.className = "dev-list";
    if (state.enemies.length === 0) {
      const emp = document.createElement("div");
      emp.className = "settings-info";
      emp.textContent = "no enemies in arena";
      eList.appendChild(emp);
    } else {
      state.enemies.forEach((en, idx) => {
        const box = document.createElement("div");
        box.className = "dev-enemy-card";

        const wrap = document.createElement("div");
        wrap.className = "dev-enemy-row";

        const thumb = document.createElement("img");
        thumb.className = "dev-enemy-thumb";
        thumb.alt = en.typeId;
        loadArt(en.image, (url) => { thumb.src = url; });
        wrap.appendChild(thumb);

        const cols = document.createElement("div");
        cols.className = "dev-gun-controls";

        const r1 = document.createElement("div");
        r1.className = "dev-row";
        const head = document.createElement("span");
        head.className = "dev-label";
        head.textContent = `#${idx + 1} ${en.typeId}`;
        r1.appendChild(head);
        r1.appendChild(makeLiveNum("HP", en.hp, 0, 9999, (v) => { en.hp = Math.min(en.maxHp, v); devCommit(false); }).wrap);
        r1.appendChild(makeLiveNum("Max", en.maxHp, 1, 9999, (v) => { en.maxHp = v; en.hp = Math.min(en.hp, v); devCommit(false); }).wrap);
        r1.appendChild(makeLiveNum("BLK", en.block, 0, 9999, (v) => { en.block = v; devCommit(false); }).wrap);
        r1.appendChild(makeLiveNum("LV", en.level || 1, 1, 99, (v) => { en.level = v; rollEnemyMoves(en); devCommit(false); }).wrap);

        const evSel = document.createElement("select");
        evSel.className = "dev-select";
        Object.keys(ENEMY_VARIANTS).forEach((vk) => {
          const o = document.createElement("option");
          o.value = vk;
          o.textContent = vk;
          if ((en.variantId || "normal") === vk) o.selected = true;
          evSel.appendChild(o);
        });
        evSel.onchange = () => { en.variantId = evSel.value; devCommit(); };
        r1.appendChild(evSel);
        cols.appendChild(r1);

        const r2 = document.createElement("div");
        r2.className = "dev-row";
        r2.appendChild(makeLiveNum("Stun", en.statuses.stunned, 0, 99, (v) => { en.statuses.stunned = v; rollEnemyMoves(en); devCommit(false); }).wrap);
        r2.appendChild(makeLiveNum("Psn", en.statuses.poisoned, 0, 99, (v) => { en.statuses.poisoned = v; devCommit(false); }).wrap);
        r2.appendChild(makeLiveNum("Annoy", en.statuses.annoyed, 0, 99, (v) => { en.statuses.annoyed = v; rollEnemyMoves(en); devCommit(false); }).wrap);
        r2.appendChild(makeLiveNum("Oil", en.statuses.oiled, 0, 99, (v) => { en.statuses.oiled = v; devCommit(false); }).wrap);
        r2.appendChild(makeBtn(`2x Atk: ${en.doubleNextAttack ? "ON" : "OFF"}`, en.doubleNextAttack ? "dev-btn-red" : "dev-btn-muted", () => {
          en.doubleNextAttack = !en.doubleNextAttack;
          rollEnemyMoves(en);
          devCommit();
        }));
        r2.appendChild(makeBtn("Kill", "dev-btn-red", () => { en.hp = 0; en.dialog = "x_x"; devCommit(); }));
        r2.appendChild(makeBtn("Remove", "dev-btn-red", () => { state.enemies.splice(idx, 1); devCommit(); }));
        cols.appendChild(r2);

        wrap.appendChild(cols);
        box.appendChild(wrap);
        eList.appendChild(box);
      });
    }
    actSec.appendChild(eList);
    panel.appendChild(actSec);
  } else {
    const progSec = makeSection("Progress");
    const pRow = document.createElement("div");
    pRow.className = "dev-row";
    pRow.appendChild(makeLiveNum("Wave", state.wave, 1, 999, (v) => { state.wave = v; devCommit(false); }).wrap);
    pRow.appendChild(makeLiveNum("FightsWon", state.fightsWon, 0, 999, (v) => { state.fightsWon = v; devCommit(false); }).wrap);
    const ntSel = document.createElement("select");
    ntSel.className = "dev-select";
    ["fight", "elite", "boss"].forEach((nt) => {
      const o = document.createElement("option");
      o.value = nt;
      o.textContent = nt;
      if (state.nodeType === nt) o.selected = true;
      ntSel.appendChild(o);
    });
    ntSel.onchange = () => { state.nodeType = ntSel.value; devCommit(false); };
    pRow.appendChild(ntSel);
    progSec.appendChild(pRow);
    panel.appendChild(progSec);

    const clearAllPending = () => {
      state.pendingClassPick = null;
      state.pendingTape = null;
      state.pendingAllyPick = null;
      state.pendingRelicPick = null;
      state.pendingReward = null;
      state.pendingPath = null;
      state.pendingShop = null;
      state.pendingCampfire = null;
      state.pendingEvent = null;
      state.gameOver = null;
      closeModal();
    };

    const sceneSec = makeSection("Jump to Scene");
    const sRow = document.createElement("div");
    sRow.className = "dev-row";
    [
      { label: "Class Picker", cls: "", fn: () => { clearAllPending(); state.pendingClassPick = { donePlayers: {} }; syncOnline(); render(); syncModalsFromState(); } },
      { label: "Fight", cls: "dev-btn-green", fn: () => { clearAllPending(); startBattle(state.wave, "fight"); } },
      { label: "Elite Fight", cls: "dev-btn-green", fn: () => { clearAllPending(); startBattle(state.wave, "elite"); } },
      { label: "Boss Fight", cls: "dev-btn-red", fn: () => { clearAllPending(); startBattle(state.wave, "boss"); } },
      { label: "Stage Map", cls: "dev-btn-blue", fn: () => { clearAllPending(); openPathChoices(); } },
      { label: "Merchant Shop", cls: "dev-btn-blue", fn: () => { clearAllPending(); openShopNode(); } },
      { label: "Campfire", cls: "dev-btn-blue", fn: () => { clearAllPending(); openCampfireNode(); } },
      { label: "Relic Draft", cls: "", fn: () => { clearAllPending(); startRelicQueue(0, false); } },
      { label: "Boss Relic Draft", cls: "", fn: () => { clearAllPending(); startRelicQueue(0, true); } },
      { label: "Card Reward", cls: "", fn: () => { clearAllPending(); startRewardQueue(0); } },
      { label: "Game Over", cls: "dev-btn-red", fn: () => { clearAllPending(); state.gameOver = { title: "dev game over", subtitle: `wave ${state.wave}` }; syncOnline(); render(); syncModalsFromState(); } }
    ].forEach((b) => sRow.appendChild(makeBtn(b.label, b.cls, b.fn)));
    sceneSec.appendChild(sRow);
    panel.appendChild(sceneSec);

    const evSec = makeSection("Mystery Events");
    const evRow = document.createElement("div");
    evRow.className = "dev-row";
    MYSTERY_EVENTS.forEach((ev) => {
      evRow.appendChild(makeBtn(ev.title, "dev-btn-muted", () => {
        clearAllPending();
        state.pendingEvent = { eventId: ev.id, results: {}, donePlayers: {} };
        syncOnline();
        render();
        syncModalsFromState();
      }));
    });
    evSec.appendChild(evRow);
    panel.appendChild(evSec);
  }

  els.modalCustom.appendChild(panel);

  const closeBtn = document.createElement("button");
  closeBtn.className = "modal-btn";
  closeBtn.textContent = "close";
  closeBtn.onclick = closeModal;
  els.modalActions.appendChild(closeBtn);
  els.modalOverlay.classList.remove("hidden");
}