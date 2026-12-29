(function () {
  const PREFS_KEY = "capacut2d.prefs";
  const TOOL_LABELS = {
    erase: "Pincel cortar",
    restore: "Pincel restaurar",
    lasso: "Lazo cortar",
    mask: "Vista máscara"
  };

  const state = {
    projects: [],
    currentProject: null,
    layerManager: null,
    brushEngine: null,
    history: window.CapaCutHistory.create(20),
    activeTool: "erase",
    maskOverlayEnabled: false,
    brush: { size: 28, softness: 20, opacity: 100 },
    zoom: 1,
    panX: 0,
    panY: 0,
    isDrawing: false,
    lastPt: null,
    lassoPoints: [],
    activePointers: new Map(),
    lastPinchDist: null,
    loupeEnabled: true,
    loupeLastUpdate: 0,
    loupeCachedUrl: ""
  };

  let toastTimer = null;

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      const prefs = JSON.parse(raw);
      if (prefs.historyLimit) {
        state.history.setLimit(Number(prefs.historyLimit));
        const sel = document.getElementById("setting-history-limit");
        if (sel) sel.value = String(prefs.historyLimit);
      }
      if (typeof prefs.loupeEnabled === "boolean") {
        state.loupeEnabled = prefs.loupeEnabled;
        const chk = document.getElementById("setting-loupe");
        if (chk) chk.checked = prefs.loupeEnabled;
      }
    } catch (_) {
      // Ignorar errores de almacenamiento.
    }
  }

  function savePrefs() {
    try {
      const sel = document.getElementById("setting-history-limit");
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          historyLimit: Number(sel?.value || 20),
          loupeEnabled: state.loupeEnabled
        })
      );
    } catch (_) {
      // Ignorar errores de almacenamiento.
    }
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2200);
  }

  function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = false;
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = true;
  }

  function bindModals() {
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.hidden = true;
      });
    });
  }

  function updateTransform() {
    const layer = document.getElementById("canvas-transform-layer");
    const zoomBtn = document.getElementById("btn-reset-zoom");
    if (layer) {
      layer.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
    }
    if (zoomBtn) {
      zoomBtn.textContent = `${Math.round(state.zoom * 100)}%`;
    }
  }

  function clientToCanvasPoint(clientX, clientY) {
    const canvas = document.getElementById("editor-canvas");
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    return { x, y };
  }

  function updateLoupe(clientX, clientY, visible, forceRefresh = false) {
    const loupe = document.getElementById("loupe-indicator");
    const viewport = document.getElementById("canvas-viewport");
    const canvas = document.getElementById("editor-canvas");
    if (!loupe || !viewport || !canvas) return;

    if (!visible || !state.loupeEnabled) {
      loupe.style.display = "none";
      return;
    }

    const vRect = viewport.getBoundingClientRect();
    const x = clientX - vRect.left;
    const y = clientY - vRect.top;
    const pt = clientToCanvasPoint(clientX, clientY);

    loupe.style.display = "block";
    loupe.style.left = `${Math.max(8, Math.min(vRect.width - 100, x - 46))}px`;
    loupe.style.top = `${Math.max(8, Math.min(vRect.height - 100, y - 118))}px`;

    const now = performance.now();
    if (forceRefresh || !state.loupeCachedUrl || now - state.loupeLastUpdate > 65) {
      state.loupeCachedUrl = canvas.toDataURL("image/png");
      state.loupeLastUpdate = now;
    }

    const zoomFactor = 2.2;
    const bgW = canvas.getBoundingClientRect().width * zoomFactor;
    const bgH = canvas.getBoundingClientRect().height * zoomFactor;
    const offsetX = -(pt.x / canvas.width) * bgW + 46;
    const offsetY = -(pt.y / canvas.height) * bgH + 46;

    loupe.style.backgroundImage = `url(${state.loupeCachedUrl})`;
    loupe.style.backgroundSize = `${bgW}px ${bgH}px`;
    loupe.style.backgroundPosition = `${offsetX}px ${offsetY}px`;
    loupe.style.backgroundRepeat = "no-repeat";
  }

  function renderCompositeCanvas() {
    const canvas = document.getElementById("editor-canvas");
    if (!canvas || !state.layerManager) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const layers = state.layerManager.getLayers();
    const active = state.layerManager.getActiveLayer();

    layers.forEach((layer) => {
      if (!layer.visible) return;
      ctx.drawImage(layer.canvas, 0, 0);
    });

    if (state.maskOverlayEnabled && active) {
      ctx.save();
      ctx.fillStyle = "rgba(255, 79, 109, 0.24)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    if (state.activeTool === "lasso" && state.lassoPoints.length > 1) {
      ctx.save();
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(state.lassoPoints[0].x, state.lassoPoints[0].y);
      for (let i = 1; i < state.lassoPoints.length; i += 1) {
        ctx.lineTo(state.lassoPoints[i].x, state.lassoPoints[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (active) {
      const px = active.pivotX * canvas.width;
      const py = active.pivotY * canvas.height;
      ctx.save();
      ctx.strokeStyle = "#7c8cff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - 10, py);
      ctx.lineTo(px + 10, py);
      ctx.moveTo(px, py - 10);
      ctx.lineTo(px, py + 10);
      ctx.stroke();
      ctx.restore();
    }
  }

  function updateUndoRedoButtons() {
    const active = state.layerManager?.getActiveLayer();
    const undoBtn = document.getElementById("btn-undo");
    const redoBtn = document.getElementById("btn-redo");
    if (undoBtn) undoBtn.disabled = !active || !state.history.canUndo(active.id);
    if (redoBtn) redoBtn.disabled = !active || !state.history.canRedo(active.id);
  }

  function renderLayersList() {
    const list = document.getElementById("layers-list");
    const countEl = document.getElementById("layers-count");
    if (!list || !state.layerManager) return;

    const layers = state.layerManager.getLayers();
    const active = state.layerManager.getActiveLayer();
    if (countEl) countEl.textContent = String(layers.length);

    list.innerHTML = "";
    [...layers].reverse().forEach((layer) => {
      const li = document.createElement("li");
      li.className = `layer-item ${active && layer.id === active.id ? "is-active" : ""}`;

      const row = document.createElement("div");
      row.className = "layer-item__row";

      const nameBtn = document.createElement("button");
      nameBtn.type = "button";
      nameBtn.className = "layer-item__name";
      nameBtn.textContent = layer.name;
      nameBtn.addEventListener("click", () => {
        state.layerManager.setActiveLayer(layer.id);
        renderLayersList();
        renderCompositeCanvas();
        updateUndoRedoButtons();
      });

      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "chip-btn chip-btn--sm";
      upBtn.textContent = "↑";
      upBtn.setAttribute("aria-label", "Subir capa");
      upBtn.addEventListener("click", async () => {
        if (state.layerManager.moveLayer(layer.id, "up")) {
          renderLayersList();
          renderCompositeCanvas();
          await persistCurrentProject();
        }
      });

      const downBtn = document.createElement("button");
      downBtn.type = "button";
      downBtn.className = "chip-btn chip-btn--sm";
      downBtn.textContent = "↓";
      downBtn.setAttribute("aria-label", "Bajar capa");
      downBtn.addEventListener("click", async () => {
        if (state.layerManager.moveLayer(layer.id, "down")) {
          renderLayersList();
          renderCompositeCanvas();
          await persistCurrentProject();
        }
      });

      const visBtn = document.createElement("button");
      visBtn.type = "button";
      visBtn.className = "chip-btn chip-btn--sm";
      visBtn.textContent = layer.visible ? "Visible" : "Oculta";
      visBtn.addEventListener("click", () => {
        state.layerManager.toggleVisibility(layer.id);
        renderLayersList();
        renderCompositeCanvas();
      });

      row.appendChild(nameBtn);
      row.appendChild(upBtn);
      row.appendChild(downBtn);
      row.appendChild(visBtn);

      const pivots = document.createElement("div");
      pivots.className = "layer-item__pivots";

      const pxLabel = document.createElement("label");
      const pxText = document.createElement("span");
      const pxVal = Math.round(layer.pivotX * 100);
      pxText.textContent = `X ${pxVal}%`;
      const pxInput = document.createElement("input");
      pxInput.type = "range";
      pxInput.min = "0";
      pxInput.max = "100";
      pxInput.value = String(pxVal);
      pxInput.addEventListener("input", () => {
        const nextX = Number(pxInput.value);
        pxText.textContent = `X ${nextX}%`;
        state.layerManager.updatePivot(layer.id, nextX / 100, layer.pivotY);
        renderCompositeCanvas();
      });
      pxInput.addEventListener("change", () => persistCurrentProject());
      pxLabel.append(pxText, pxInput);

      const pyLabel = document.createElement("label");
      const pyText = document.createElement("span");
      const pyVal = Math.round(layer.pivotY * 100);
      pyText.textContent = `Y ${pyVal}%`;
      const pyInput = document.createElement("input");
      pyInput.type = "range";
      pyInput.min = "0";
      pyInput.max = "100";
      pyInput.value = String(pyVal);
      pyInput.addEventListener("input", () => {
        const nextY = Number(pyInput.value);
        pyText.textContent = `Y ${nextY}%`;
        state.layerManager.updatePivot(layer.id, layer.pivotX, nextY / 100);
        renderCompositeCanvas();
      });
      pyInput.addEventListener("change", () => persistCurrentProject());
      pyLabel.append(pyText, pyInput);

      pivots.appendChild(pxLabel);
      pivots.appendChild(pyLabel);

      li.appendChild(row);
      li.appendChild(pivots);
      list.appendChild(li);
    });

    const meta = document.getElementById("editor-meta");
    if (meta && state.currentProject) {
      meta.textContent = `${state.currentProject.width}×${state.currentProject.height} · ${layers.length} capas`;
    }
  }

  async function persistCurrentProject(thumbnailCanvas = null) {
    if (!state.currentProject || !state.layerManager) return;
    const serialized = await state.layerManager.serializeLayers();
    await window.CapaCutDB.saveLayers(state.currentProject.id, serialized);

    let thumbDataUrl = state.currentProject.thumb || "";
    if (thumbnailCanvas) {
      const thumb = document.createElement("canvas");
      thumb.width = 240;
      thumb.height = 180;
      const tctx = thumb.getContext("2d");
      tctx.drawImage(thumbnailCanvas, 0, 0, thumb.width, thumb.height);
      thumbDataUrl = thumb.toDataURL("image/png");
    }

    state.currentProject.layerCount = serialized.length;
    state.currentProject.thumb = thumbDataUrl;
    await window.CapaCutDB.saveProject(state.currentProject);
  }

  async function renderProjectsList() {
    state.projects = await window.CapaCutDB.listProjects();
    const emptyEl = document.getElementById("projects-empty");
    const gridEl = document.getElementById("projects-grid");
    if (!emptyEl || !gridEl) return;

    if (state.projects.length === 0) {
      emptyEl.hidden = false;
      gridEl.hidden = true;
      return;
    }

    emptyEl.hidden = true;
    gridEl.hidden = false;
    gridEl.innerHTML = "";

    state.projects.forEach((proj) => {
      const card = document.createElement("article");
      card.className = "project-card";

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "project-card__open";

      const img = document.createElement("img");
      img.className = "project-card__thumb checker-bg";
      img.alt = proj.name;
      if (proj.thumb) img.src = proj.thumb;

      const body = document.createElement("div");
      body.className = "project-card__body";
      body.innerHTML = `<p class="project-card__title">${proj.name}</p><span class="project-card__meta">${proj.width}×${proj.height} · ${proj.layerCount || 1} capas</span>`;

      openBtn.appendChild(img);
      openBtn.appendChild(body);
      openBtn.addEventListener("click", () => openProject(proj.id));

      const actions = document.createElement("div");
      actions.className = "project-card__actions";

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "project-card__action";
      renameBtn.textContent = "Renombrar";
      renameBtn.addEventListener("click", async () => {
        const nextName = window.prompt("Nuevo nombre del proyecto:", proj.name);
        if (!nextName || !nextName.trim()) return;
        proj.name = nextName.trim().slice(0, 60);
        await window.CapaCutDB.saveProject(proj);
        await renderProjectsList();
        showToast("Proyecto renombrado.");
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "project-card__action project-card__action--danger";
      delBtn.textContent = "Borrar";
      delBtn.addEventListener("click", async () => {
        const confirmed = window.confirm(`¿Eliminar "${proj.name}" y todas sus capas?`);
        if (!confirmed) return;
        await window.CapaCutDB.deleteProject(proj.id);
        if (state.currentProject?.id === proj.id) {
          state.currentProject = null;
          state.layerManager = null;
        }
        await renderProjectsList();
        showToast("Proyecto eliminado.");
      });

      actions.appendChild(renameBtn);
      actions.appendChild(delBtn);

      card.appendChild(openBtn);
      card.appendChild(actions);
      gridEl.appendChild(card);
    });
  }

  function fitCanvasToViewport(width, height) {
    const viewport = document.getElementById("canvas-viewport");
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const scaleW = (rect.width - 28) / width;
    const scaleH = (rect.height - 28) / height;
    state.zoom = Math.max(0.25, Math.min(2, Math.min(scaleW, scaleH) || 1));
    state.panX = 0;
    state.panY = 0;
    updateTransform();
  }

  async function openProject(projectId) {
    const proj = await window.CapaCutDB.getProject(projectId);
    if (!proj) return;
    const records = await window.CapaCutDB.getLayersByProject(projectId);

    const maxDim = 1024;
    const width = Math.min(proj.width || 512, maxDim);
    const height = Math.min(proj.height || 512, maxDim);

    const canvas = document.getElementById("editor-canvas");
    canvas.width = width;
    canvas.height = height;

    state.currentProject = proj;
    state.lassoPoints = [];
    state.loupeCachedUrl = "";
    state.history.clearAll();
    state.layerManager = window.CapaCutLayers.create(width, height);
    await state.layerManager.loadFromRecords(records);

    const baseLayer = state.layerManager.getLayers()[0];
    state.brushEngine = window.CapaCutBrush.create(width, height, baseLayer?.canvas || null);

    document.getElementById("editor-project-name").textContent = proj.name;
    window.CapaCutRouter.navigateTo("editor");
    fitCanvasToViewport(width, height);
    renderLayersList();
    renderCompositeCanvas();
    updateUndoRedoButtons();
  }

  function createProjectFromFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const maxSide = 1024;
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(64, Math.round(img.width * ratio));
        const height = Math.max(64, Math.round(img.height * ratio));

        const temp = document.createElement("canvas");
        temp.width = width;
        temp.height = height;
        temp.getContext("2d").drawImage(img, 0, 0, width, height);

        const blob = await new Promise((resolve) => temp.toBlob(resolve, "image/png"));
        const projectId = `proj_${Date.now().toString(36)}`;
        const cleanName = file.name.replace(/\.[^.]+$/, "") || "Proyecto 2D";

        const project = {
          id: projectId,
          name: cleanName,
          width,
          height,
          layerCount: 1,
          thumb: temp.toDataURL("image/png"),
          createdAt: Date.now(),
          updatedAt: Date.now()
        };

        await window.CapaCutDB.saveProject(project);
        await window.CapaCutDB.saveLayers(projectId, [
          {
            id: window.CapaCutLayers.uid("layer"),
            name: "Base",
            order: 0,
            visible: true,
            pivotX: 0.5,
            pivotY: 0.5,
            blob
          }
        ]);

        await renderProjectsList();
        await openProject(projectId);
        showToast("Proyecto creado en almacenamiento local.");
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  async function importBackupFile(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (parsed.format !== "capacut2d.backup.v1" || !parsed.project || !Array.isArray(parsed.layers)) {
      throw new Error("Archivo de respaldo no válido para CapaCut 2D.");
    }

    const newProjectId = `proj_${Date.now().toString(36)}`;
    const width = Math.max(64, Math.min(1024, Number(parsed.project.width) || 512));
    const height = Math.max(64, Math.min(1024, Number(parsed.project.height) || 512));
    const name = `${parsed.project.name || "Proyecto"} (restaurado)`.slice(0, 60);

    const layersToSave = [];
    for (let i = 0; i < parsed.layers.length; i += 1) {
      const l = parsed.layers[i];
      let blob = null;
      if (typeof l.pngDataUrl === "string" && l.pngDataUrl.startsWith("data:image/")) {
        const res = await fetch(l.pngDataUrl);
        blob = await res.blob();
      }
      layersToSave.push({
        id: window.CapaCutLayers.uid("layer"),
        name: l.name || `Capa ${i + 1}`,
        order: i,
        visible: l.visible !== false,
        pivotX: typeof l.pivotX === "number" ? l.pivotX : 0.5,
        pivotY: typeof l.pivotY === "number" ? l.pivotY : 0.5,
        blob
      });
    }

    const project = {
      id: newProjectId,
      name,
      width,
      height,
      layerCount: layersToSave.length,
      thumb: parsed.project.thumb || "",
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    await window.CapaCutDB.saveProject(project);
    await window.CapaCutDB.saveLayers(newProjectId, layersToSave);
    await renderProjectsList();
    showToast(`Respaldo restaurado: ${name}`);
  }

  function applyLassoCut(layer, points) {
    if (!layer || points.length < 3) return;
    const ctx = layer.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function trimLayerEdge(layer, canvas) {
    if (!layer || !canvas) return;
    const snapshot = layer.ctx.getImageData(0, 0, canvas.width, canvas.height);
    state.history.pushSnapshot(layer.id, snapshot);

    const temp = document.createElement("canvas");
    temp.width = canvas.width;
    temp.height = canvas.height;
    const tctx = temp.getContext("2d");
    tctx.drawImage(layer.canvas, 0, 0);

    layer.ctx.save();
    layer.ctx.globalCompositeOperation = "destination-out";
    layer.ctx.filter = "blur(1.2px)";
    layer.ctx.drawImage(temp, 0, 0);
    layer.ctx.restore();
  }

  function bindCanvasInteractions() {
    const viewport = document.getElementById("canvas-viewport");
    const canvas = document.getElementById("editor-canvas");
    if (!viewport || !canvas) return;

    viewport.addEventListener("pointerdown", (e) => {
      if (!state.layerManager || !state.brushEngine) return;
      state.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (state.activePointers.size >= 2) {
        state.isDrawing = false;
        state.lassoPoints = [];
        updateLoupe(0, 0, false);
        const pts = [...state.activePointers.values()];
        state.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        return;
      }

      const active = state.layerManager.getActiveLayer();
      if (!active || !active.visible) return;

      const snapshot = active.ctx.getImageData(0, 0, canvas.width, canvas.height);
      state.history.pushSnapshot(active.id, snapshot);

      const pt = clientToCanvasPoint(e.clientX, e.clientY);
      state.isDrawing = true;

      if (state.activeTool === "lasso") {
        state.lassoPoints = [pt];
        renderCompositeCanvas();
        return;
      }

      state.lastPt = pt;
      const mode = state.activeTool === "restore" ? "restore" : "erase";
      state.brushEngine.applySegment(active, state.lastPt, state.lastPt, state.brush, mode);
      renderCompositeCanvas();
      updateLoupe(e.clientX, e.clientY, true, true);
      updateUndoRedoButtons();
    });

    viewport.addEventListener("pointermove", (e) => {
      if (!state.activePointers.has(e.pointerId)) return;
      const prev = state.activePointers.get(e.pointerId);
      state.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (state.activePointers.size >= 2) {
        const pts = [...state.activePointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (state.lastPinchDist) {
          const factor = dist / state.lastPinchDist;
          state.zoom = Math.max(0.3, Math.min(5, state.zoom * factor));
        }
        state.lastPinchDist = dist;
        state.panX += (e.clientX - prev.x) * 0.5;
        state.panY += (e.clientY - prev.y) * 0.5;
        updateTransform();
        return;
      }

      if (!state.isDrawing || !state.layerManager || !state.brushEngine) return;
      const active = state.layerManager.getActiveLayer();
      if (!active || !active.visible) return;

      const pt = clientToCanvasPoint(e.clientX, e.clientY);

      if (state.activeTool === "lasso") {
        state.lassoPoints.push(pt);
        renderCompositeCanvas();
        return;
      }

      const mode = state.activeTool === "restore" ? "restore" : "erase";
      state.brushEngine.applySegment(active, state.lastPt, pt, state.brush, mode);
      state.lastPt = pt;
      renderCompositeCanvas();
      updateLoupe(e.clientX, e.clientY, true);
    });

    const finishPointer = async (e) => {
      state.activePointers.delete(e.pointerId);
      if (state.activePointers.size < 2) state.lastPinchDist = null;
      updateLoupe(0, 0, false);

      if (state.isDrawing) {
        const active = state.layerManager?.getActiveLayer();
        if (state.activeTool === "lasso" && active && state.lassoPoints.length >= 3) {
          applyLassoCut(active, state.lassoPoints);
          renderCompositeCanvas();
          updateUndoRedoButtons();
        }
        state.isDrawing = false;
        state.lastPt = null;
        state.lassoPoints = [];
        await persistCurrentProject(canvas);
        await renderProjectsList();
      }
    };

    viewport.addEventListener("pointerup", finishPointer);
    viewport.addEventListener("pointercancel", finishPointer);
  }

  function bindEditorShell() {
    document.getElementById("btn-back-projects")?.addEventListener("click", async () => {
      const canvas = document.getElementById("editor-canvas");
      if (state.currentProject && state.layerManager) {
        await persistCurrentProject(canvas);
        await renderProjectsList();
      }
    });

    document.getElementById("btn-reset-zoom")?.addEventListener("click", () => {
      if (!state.currentProject) return;
      fitCanvasToViewport(state.currentProject.width, state.currentProject.height);
      showToast("Encuadre restablecido.");
    });

    const hudTool = document.getElementById("hud-tool");
    document.querySelectorAll(".tool-btn[data-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tool = btn.dataset.tool;
        if (tool === "mask") {
          state.maskOverlayEnabled = !state.maskOverlayEnabled;
          btn.classList.toggle("is-active", state.maskOverlayEnabled);
          renderCompositeCanvas();
          showToast(state.maskOverlayEnabled ? "Máscara activada" : "Máscara oculta");
          return;
        }
        state.activeTool = tool;
        state.lassoPoints = [];
        document.querySelectorAll(".tool-btn[data-tool]").forEach((b) => {
          if (b.dataset.tool !== "mask") b.classList.remove("is-active");
        });
        btn.classList.add("is-active");
        if (hudTool) hudTool.textContent = TOOL_LABELS[tool] || "Herramienta";
        renderCompositeCanvas();
      });
    });

    document.getElementById("btn-brush-settings")?.addEventListener("click", () => openModal("brush-modal"));
    document.getElementById("btn-open-export")?.addEventListener("click", () => openModal("export-modal"));

    const sheet = document.getElementById("layers-sheet");
    document.getElementById("btn-toggle-layers")?.addEventListener("click", () => {
      sheet?.classList.toggle("is-collapsed");
    });

    document.getElementById("btn-add-layer")?.addEventListener("click", async () => {
      if (!state.layerManager) return;
      state.layerManager.addLayer();
      renderLayersList();
      renderCompositeCanvas();
      await persistCurrentProject();
    });

    document.getElementById("btn-dup-layer")?.addEventListener("click", async () => {
      if (!state.layerManager) return;
      state.layerManager.duplicateActiveLayer();
      renderLayersList();
      renderCompositeCanvas();
      await persistCurrentProject();
    });

    document.getElementById("btn-trim-edge")?.addEventListener("click", async () => {
      const active = state.layerManager?.getActiveLayer();
      const canvas = document.getElementById("editor-canvas");
      if (!active || !canvas) return;
      trimLayerEdge(active, canvas);
      renderCompositeCanvas();
      updateUndoRedoButtons();
      await persistCurrentProject(canvas);
      showToast("Borde refinado en la capa activa.");
    });

    document.getElementById("btn-del-layer")?.addEventListener("click", async () => {
      if (!state.layerManager) return;
      const ok = state.layerManager.removeActiveLayer();
      if (!ok) {
        showToast("Debe quedar al menos una capa.");
        return;
      }
      renderLayersList();
      renderCompositeCanvas();
      await persistCurrentProject();
    });

    document.getElementById("btn-undo")?.addEventListener("click", async () => {
      const active = state.layerManager?.getActiveLayer();
      const canvas = document.getElementById("editor-canvas");
      if (!active || !canvas) return;
      const current = active.ctx.getImageData(0, 0, canvas.width, canvas.height);
      const prev = state.history.undo(active.id, current);
      if (!prev) return;
      active.ctx.putImageData(prev, 0, 0);
      renderCompositeCanvas();
      updateUndoRedoButtons();
      await persistCurrentProject(canvas);
    });

    document.getElementById("btn-redo")?.addEventListener("click", async () => {
      const active = state.layerManager?.getActiveLayer();
      const canvas = document.getElementById("editor-canvas");
      if (!active || !canvas) return;
      const current = active.ctx.getImageData(0, 0, canvas.width, canvas.height);
      const next = state.history.redo(active.id, current);
      if (!next) return;
      active.ctx.putImageData(next, 0, 0);
      renderCompositeCanvas();
      updateUndoRedoButtons();
      await persistCurrentProject(canvas);
    });

    const sizeInput = document.getElementById("brush-size");
    const softInput = document.getElementById("brush-soft");
    const opacityInput = document.getElementById("brush-opacity");
    sizeInput?.addEventListener("input", () => {
      state.brush.size = Number(sizeInput.value);
      document.getElementById("brush-size-val").textContent = `${state.brush.size} px`;
    });
    softInput?.addEventListener("input", () => {
      state.brush.softness = Number(softInput.value);
      document.getElementById("brush-soft-val").textContent = `${state.brush.softness} %`;
    });
    opacityInput?.addEventListener("input", () => {
      state.brush.opacity = Number(opacityInput.value);
      document.getElementById("brush-opacity-val").textContent = `${state.brush.opacity} %`;
    });

    document.getElementById("setting-history-limit")?.addEventListener("change", (e) => {
      state.history.setLimit(Number(e.target.value));
      savePrefs();
      showToast("Límite de historial guardado.");
    });

    document.getElementById("setting-loupe")?.addEventListener("change", (e) => {
      state.loupeEnabled = Boolean(e.target.checked);
      if (!state.loupeEnabled) updateLoupe(0, 0, false);
      savePrefs();
      showToast(state.loupeEnabled ? "Lupa activada." : "Lupa desactivada.");
    });

    const statusEl = document.getElementById("export-status");

    document.getElementById("btn-export-active-png")?.addEventListener("click", async () => {
      try {
        const name = await window.CapaCutExporter.exportActiveLayerPng(
          state.layerManager,
          state.currentProject?.name
        );
        if (statusEl) statusEl.textContent = `Exportado: ${name}`;
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
      }
    });

    document.getElementById("btn-export-all-png")?.addEventListener("click", async () => {
      try {
        const files = await window.CapaCutExporter.exportAllVisibleLayers(
          state.layerManager,
          state.currentProject?.name,
          (done, total) => {
            if (statusEl) statusEl.textContent = `Exportando capas ${done}/${total}...`;
          }
        );
        if (statusEl) statusEl.textContent = `Exportadas ${files.length} capas PNG.`;
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
      }
    });

    document.getElementById("btn-export-pivots-json")?.addEventListener("click", () => {
      try {
        const name = window.CapaCutExporter.exportPivotsJson(state.currentProject, state.layerManager);
        if (statusEl) statusEl.textContent = `Exportado: ${name}`;
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
      }
    });

    document.getElementById("btn-export-backup")?.addEventListener("click", async () => {
      try {
        const name = await window.CapaCutExporter.exportProjectBackup(state.currentProject, state.layerManager);
        if (statusEl) statusEl.textContent = `Respaldo generado: ${name}`;
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
      }
    });

    const fileInput = document.getElementById("file-project-input");
    const triggerCreate = () => fileInput && fileInput.click();
    document.getElementById("btn-new-project-fab")?.addEventListener("click", triggerCreate);
    document.getElementById("btn-empty-create")?.addEventListener("click", triggerCreate);
    fileInput?.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      if (file) {
        createProjectFromFile(file);
        fileInput.value = "";
      }
    });

    const backupInput = document.getElementById("file-backup-input");
    const triggerBackup = () => backupInput && backupInput.click();
    document.getElementById("btn-import-backup")?.addEventListener("click", triggerBackup);
    document.getElementById("btn-empty-import")?.addEventListener("click", triggerBackup);
    backupInput?.addEventListener("change", async () => {
      const file = backupInput.files && backupInput.files[0];
      if (!file) return;
      try {
        await importBackupFile(file);
      } catch (err) {
        showToast(err.message || "No se pudo importar el respaldo.");
      } finally {
        backupInput.value = "";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    window.CapaCutTheme?.init();
    loadPrefs();
    window.CapaCutRouter?.bindNavigation();
    bindModals();
    bindEditorShell();
    bindCanvasInteractions();
    await renderProjectsList();
    window.CapaCutRouter?.navigateTo("projects");
  });

  window.CapaCutUI = { showToast, openModal, closeModal };
})();
