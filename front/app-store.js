(() => {
  const storageKey = "fusca80-app-state-v1";
  const validStatuses = new Set(["operational", "inspection", "failed"]);
  const isLocalServer = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const useBackend = window.location.protocol === "http:" && isLocalServer;
  let backendConnected = false;
  let localStateInvalid = false;
  let storageMode = useBackend ? "CONECTANDO AO BACKEND" : "SALVO NESTE NAVEGADOR";

  function emptyState() {
    return { parts: {}, services: [], reminders: [], currentOdometer: "", pending: [] };
  }

  function normalizePart(value) {
    const part = value && typeof value === "object" ? value : {};
    return {
      status: validStatuses.has(part.status) ? part.status : "operational",
      note: typeof part.note === "string" ? part.note : "",
      reference: typeof part.reference === "string" ? part.reference : "",
      quantity: typeof part.quantity === "string" || typeof part.quantity === "number" ? String(part.quantity) : "",
      unitCost: typeof part.unitCost === "string" || typeof part.unitCost === "number" ? String(part.unitCost) : "",
      inventoryNote: typeof part.inventoryNote === "string" ? part.inventoryNote : ""
    };
  }

  function normalizeState(value) {
    const source = value && typeof value === "object" ? value : {};
    const result = emptyState();
    if (source.parts && typeof source.parts === "object") {
      Object.entries(source.parts).forEach(([id, part]) => { result.parts[id] = normalizePart(part); });
    }
    if (Array.isArray(source.services)) {
      result.services = source.services.filter(item => item && typeof item === "object").map(item => ({
        id: String(item.id || ""),
        date: String(item.date || ""),
        odometer: String(item.odometer || ""),
        description: String(item.description || "")
      }));
    }
    if (Array.isArray(source.reminders)) {
      result.reminders = source.reminders.filter(item => item && typeof item === "object").map(item => ({
        id: String(item.id || ""),
        title: String(item.title || ""),
        partId: String(item.partId || ""),
        dueDate: String(item.dueDate || ""),
        dueOdometer: String(item.dueOdometer || ""),
        done: item.done === true
      }));
    }
    result.currentOdometer = source.currentOdometer == null ? "" : String(source.currentOdometer);
    if (Array.isArray(source.pending)) {
      result.pending = source.pending.filter(item => item && typeof item.path === "string" && typeof item.method === "string")
        .map(item => {
          const values = {};
          if (item.values && typeof item.values === "object") {
            Object.entries(item.values).forEach(([key, value]) => { values[key] = String(value); });
          }
          return {
            path: item.path,
            method: item.method,
            values: Object.keys(values).length ? values : null
          };
        });
    }
    return result;
  }

  function readLocalState() {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        return normalizeState(JSON.parse(saved));
      } catch (error) {
        console.error("Não foi possível ler os dados locais do Fusca 80.", error);
        localStateInvalid = true;
        storageMode = "DADOS LOCAIS INVÁLIDOS";
        return emptyState();
      }
    }

    const migrated = emptyState();
    if (window.FUSCA_DATA && Array.isArray(window.FUSCA_DATA.rawParts)) {
      window.FUSCA_DATA.rawParts.forEach(([id]) => {
        if (localStorage.getItem(`fusca80-part-${id}`) === "off") {
          migrated.parts[id] = normalizePart({ status: "failed" });
        }
      });
    }
    return migrated;
  }

  let state = readLocalState();

  function setStorageMode(mode) {
    storageMode = mode;
    document.querySelectorAll("[data-storage-mode]").forEach(element => {
      element.textContent = mode;
      element.dataset.mode = backendConnected ? "connected" : "local";
    });
  }

  function saveLocal() {
    if (localStateInvalid) {
      setStorageMode("DADOS LOCAIS INVÁLIDOS");
      return false;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      return true;
    } catch (error) {
      console.error("Falha ao salvar os dados do Fusca 80 neste navegador.", error);
      setStorageMode("ERRO AO SALVAR");
      return false;
    }
  }

  async function request(path, method, values) {
    const options = { method: method || "GET", headers: {} };
    if (values) {
      options.headers["Content-Type"] = "application/x-www-form-urlencoded;charset=UTF-8";
      options.body = new URLSearchParams(values).toString();
    }
    const response = await fetch(path, options);
    if (!response.ok) {
      const detail = await response.text();
      const error = new Error(`API ${path}: HTTP ${response.status}${detail ? ` • ${detail}` : ""}`);
      error.status = response.status;
      throw error;
    }
    return response.status === 204 ? null : response.json();
  }

  async function syncRequest(path, method, values) {
    if (!useBackend) return true;
    const operation = { path, method: method || "GET", values: values ? { ...values } : null };
    if (!backendConnected || state.pending.length) {
      state.pending.push(operation);
      saveLocal();
      if (backendConnected) return flushPending();
      return false;
    }
    try {
      await request(path, method, values);
      return true;
    } catch (error) {
      state.pending.push(operation);
      saveLocal();
      backendConnected = false;
      setStorageMode(error.status && error.status < 500
        ? "ERRO DE SINCRONIZAÇÃO • DADOS LOCAIS"
        : "BACKEND INDISPONÍVEL • DADOS LOCAIS");
      console.error("A alteração foi mantida localmente, mas não sincronizada com o backend.", error);
      return false;
    }
  }

  async function flushPending() {
    while (state.pending.length) {
      const operation = state.pending[0];
      try {
        await request(operation.path, operation.method, operation.values);
        state.pending.shift();
        if (!saveLocal()) return false;
      } catch (error) {
        if (!error.status || error.status >= 500) backendConnected = false;
        setStorageMode(error.status && error.status < 500
          ? "ERRO DE SINCRONIZAÇÃO • DADOS LOCAIS"
          : "BACKEND INDISPONÍVEL • DADOS LOCAIS");
        console.error("Há alterações locais aguardando sincronização com o backend.", error);
        return false;
      }
    }
    return true;
  }

  function hasLocalData() {
    return Object.values(state.parts).some(part =>
      part.status !== "operational" || part.note || part.reference || part.quantity || part.unitCost || part.inventoryNote
    ) || state.services.length > 0 || state.reminders.length > 0 || Boolean(state.currentOdometer);
  }

  function queueLocalMigration() {
    const partEntries = Object.entries(state.parts).filter(([, part]) =>
      part.status !== "operational" || part.note || part.reference || part.quantity || part.unitCost || part.inventoryNote
    );
    partEntries.forEach(([id, part]) => state.pending.push({
      path: `/api/parts/${encodeURIComponent(id)}`, method: "POST", values: { ...part }
    }));
    state.services.forEach(service => state.pending.push({ path: "/api/services", method: "POST", values: { ...service } }));
    state.reminders.forEach(reminder => state.pending.push({ path: "/api/reminders", method: "POST", values: { ...reminder } }));
    if (state.currentOdometer) {
      state.pending.push({ path: "/api/odometer", method: "POST", values: { value: state.currentOdometer } });
    }
  }

  const ready = (async () => {
    if (!useBackend) {
      if (saveLocal()) setStorageMode("SALVO NESTE NAVEGADOR");
      return;
    }
    try {
      const remote = normalizeState(await request("/api/state"));
      const remoteHasData = Object.keys(remote.parts).length > 0 || remote.services.length > 0 ||
        remote.reminders.length > 0 || Boolean(remote.currentOdometer);
      if (localStateInvalid && !remoteHasData) {
        setStorageMode("DADOS LOCAIS INVÁLIDOS");
        return;
      }
      if (localStateInvalid && remoteHasData) {
        console.error("O estado local estava inválido; foi recuperado o estado disponível no backend.");
        localStateInvalid = false;
      }
      backendConnected = true;
      let hasQueuedChanges = state.pending.length > 0;
      if (!remoteHasData && hasLocalData() && !state.pending.length) {
        queueLocalMigration();
        hasQueuedChanges = state.pending.length > 0;
        if (!saveLocal()) {
          backendConnected = false;
          setStorageMode("ERRO AO SALVAR DADOS LOCAIS");
          return;
        }
      }
      if (!(await flushPending())) return;
      if (hasQueuedChanges) {
        try {
          state = normalizeState(await request("/api/state"));
        } catch (error) {
          backendConnected = false;
          setStorageMode("BACKEND INDISPONÍVEL • DADOS LOCAIS");
          console.error("As alterações foram enviadas, mas não foi possível confirmar o estado do backend.", error);
          saveLocal();
          return;
        }
      } else {
        state = remote;
      }
      saveLocal();
      setStorageMode("BACKEND LOCAL CONECTADO");
    } catch (error) {
      backendConnected = false;
      setStorageMode("BACKEND INDISPONÍVEL • DADOS LOCAIS");
      console.error("Não foi possível conectar ao backend local do Fusca 80.", error);
      saveLocal();
    }
  })();

  function getPart(id) {
    return normalizePart(state.parts[id]);
  }

  function updatePart(id, changes) {
    const current = getPart(id);
    const next = normalizePart({ ...current, ...changes });
    state.parts[id] = next;
    if (!saveLocal()) return Promise.resolve(false);
    return syncRequest(`/api/parts/${encodeURIComponent(id)}`, "POST", next).then(() => true);
  }

  function setPartStatus(id, status) {
    if (!validStatuses.has(status)) return Promise.resolve(false);
    return updatePart(id, { status });
  }

  function restoreParts(ids) {
    return Promise.all(ids.map(id => updatePart(id, { status: "operational" })));
  }

  function makeId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function addService(service) {
    const entry = { id: makeId(), ...service };
    state.services.push(entry);
    if (!saveLocal()) return Promise.resolve(false);
    return syncRequest("/api/services", "POST", entry).then(() => true);
  }

  function deleteService(id) {
    state.services = state.services.filter(item => item.id !== id);
    if (!saveLocal()) return Promise.resolve(false);
    return syncRequest(`/api/services/${encodeURIComponent(id)}`, "DELETE").then(() => true);
  }

  function addReminder(reminder) {
    const entry = { id: makeId(), done: false, ...reminder };
    state.reminders.push(entry);
    if (!saveLocal()) return Promise.resolve(false);
    return syncRequest("/api/reminders", "POST", entry).then(() => true);
  }

  function updateReminder(id, changes) {
    const reminder = state.reminders.find(item => item.id === id);
    if (!reminder) return Promise.resolve(false);
    Object.assign(reminder, changes);
    if (!saveLocal()) return Promise.resolve(false);
    return syncRequest(`/api/reminders/${encodeURIComponent(id)}`, "POST", reminder).then(() => true);
  }

  function deleteReminder(id) {
    state.reminders = state.reminders.filter(item => item.id !== id);
    if (!saveLocal()) return Promise.resolve(false);
    return syncRequest(`/api/reminders/${encodeURIComponent(id)}`, "DELETE").then(() => true);
  }

  function setCurrentOdometer(value) {
    state.currentOdometer = String(value || "");
    if (!saveLocal()) return Promise.resolve(false);
    return syncRequest("/api/odometer", "POST", { value: state.currentOdometer }).then(() => true);
  }

  window.FUSCA_STORAGE = {
    ready,
    getTheme() {
      return localStorage.getItem("fusca80-theme") === "dark" ? "dark" : "light";
    },
    setTheme(theme) {
      localStorage.setItem("fusca80-theme", theme);
    },
    getPart,
    setPartStatus,
    updatePart,
    restoreParts,
    getServices: () => [...state.services],
    addService,
    deleteService,
    getReminders: () => [...state.reminders],
    addReminder,
    updateReminder,
    deleteReminder,
    getCurrentOdometer: () => state.currentOdometer,
    setCurrentOdometer,
    getStorageMode: () => storageMode
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setStorageMode(storageMode), { once: true });
  } else {
    setStorageMode(storageMode);
  }
})();
