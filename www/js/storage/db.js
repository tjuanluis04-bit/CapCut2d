(function () {
  const DB_NAME = "capacut2d_db";
  const DB_VERSION = 1;
  const STORE_PROJECTS = "projects";
  const STORE_LAYERS = "layers";

  function openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          const projectStore = db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
          projectStore.createIndex("updatedAt", "updatedAt", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_LAYERS)) {
          const layerStore = db.createObjectStore(STORE_LAYERS, { keyPath: "id" });
          layerStore.createIndex("projectId", "projectId", { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("No se pudo abrir IndexedDB"));
    });
  }

  function txDone(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("Error en transacción IndexedDB"));
      tx.onabort = () => reject(tx.error || new Error("Transacción abortada"));
    });
  }

  async function listProjects() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getProject(projectId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).get(projectId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveProject(project) {
    const db = await openDB();
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    tx.objectStore(STORE_PROJECTS).put({
      ...project,
      updatedAt: Date.now()
    });
    await txDone(tx);
  }

  async function deleteProject(projectId) {
    const db = await openDB();
    const tx = db.transaction([STORE_PROJECTS, STORE_LAYERS], "readwrite");
    tx.objectStore(STORE_PROJECTS).delete(projectId);

    const layerStore = tx.objectStore(STORE_LAYERS);
    const index = layerStore.index("projectId");
    const req = index.getAllKeys(projectId);
    req.onsuccess = () => {
      (req.result || []).forEach((key) => layerStore.delete(key));
    };
    await txDone(tx);
  }

  async function getLayersByProject(projectId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_LAYERS, "readonly");
      const index = tx.objectStore(STORE_LAYERS).index("projectId");
      const req = index.getAll(projectId);
      req.onsuccess = () => {
        const layers = (req.result || []).sort((a, b) => a.order - b.order);
        resolve(layers);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function saveLayers(projectId, layers) {
    const db = await openDB();
    const tx = db.transaction(STORE_LAYERS, "readwrite");
    const store = tx.objectStore(STORE_LAYERS);
    const index = store.index("projectId");

    const existingKeysReq = index.getAllKeys(projectId);
    existingKeysReq.onsuccess = () => {
      const existingKeys = new Set(existingKeysReq.result || []);
      const nextIds = new Set(layers.map((l) => l.id));
      existingKeys.forEach((key) => {
        if (!nextIds.has(key)) store.delete(key);
      });
      layers.forEach((layer, idx) => {
        store.put({
          id: layer.id,
          projectId,
          name: layer.name,
          order: idx,
          visible: layer.visible !== false,
          pivotX: typeof layer.pivotX === "number" ? layer.pivotX : 0.5,
          pivotY: typeof layer.pivotY === "number" ? layer.pivotY : 0.5,
          blob: layer.blob
        });
      });
    };

    await txDone(tx);
  }

  window.CapaCutDB = {
    listProjects,
    getProject,
    saveProject,
    deleteProject,
    getLayersByProject,
    saveLayers
  };
})();
