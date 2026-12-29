(function () {
  function sanitizeName(name, fallback = "capa") {
    const clean = String(name || fallback)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/gi, "_")
      .replace(/^_+|_+$/g, "");
    return clean || fallback;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function exportActiveLayerPng(layerManager, projectName = "proyecto") {
    const active = layerManager?.getActiveLayer();
    if (!active) throw new Error("No hay capa activa para exportar.");
    const blob = await layerManager.canvasToPngBlob(active.canvas);
    const filename = `${sanitizeName(projectName)}_${sanitizeName(active.name)}.png`;
    triggerDownload(blob, filename);
    return filename;
  }

  async function exportAllVisibleLayers(layerManager, projectName = "proyecto", onProgress = null) {
    const layers = layerManager?.getLayers() || [];
    const visibleLayers = layers.filter((l) => l.visible !== false);
    if (visibleLayers.length === 0) {
      throw new Error("No hay capas visibles para exportar.");
    }

    const exported = [];
    for (let i = 0; i < visibleLayers.length; i += 1) {
      const layer = visibleLayers[i];
      const blob = await layerManager.canvasToPngBlob(layer.canvas);
      const indexTag = String(i + 1).padStart(2, "0");
      const filename = `${sanitizeName(projectName)}_${indexTag}_${sanitizeName(layer.name)}.png`;
      triggerDownload(blob, filename);
      exported.push(filename);
      if (typeof onProgress === "function") {
        onProgress(i + 1, visibleLayers.length, filename);
      }
      await new Promise((resolve) => setTimeout(resolve, 180));
    }
    return exported;
  }

  function buildRigManifest(project, layerManager) {
    const layers = layerManager?.getLayers() || [];
    return {
      schema: "capacut2d.rig.v1",
      exportedAt: new Date().toISOString(),
      project: {
        id: project.id,
        name: project.name,
        width: project.width,
        height: project.height
      },
      layers: layers.map((layer, index) => ({
        id: layer.id,
        order: index,
        name: layer.name,
        visible: layer.visible !== false,
        pivot: {
          x: Number(layer.pivotX.toFixed(4)),
          y: Number(layer.pivotY.toFixed(4)),
          px: Math.round(layer.pivotX * project.width),
          py: Math.round(layer.pivotY * project.height)
        }
      }))
    };
  }

  function exportPivotsJson(project, layerManager) {
    if (!project || !layerManager) throw new Error("Proyecto no cargado.");
    const manifest = buildRigManifest(project, layerManager);
    const filename = `${sanitizeName(project.name)}_pivots.json`;
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    triggerDownload(blob, filename);
    return filename;
  }

  async function buildBackupPayload(project, layerManager) {
    const serialized = await layerManager.serializeLayers();
    const layersData = [];

    for (const item of serialized) {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Error al codificar capa para respaldo."));
        reader.readAsDataURL(item.blob);
      });
      layersData.push({
        id: item.id,
        name: item.name,
        order: item.order,
        visible: item.visible,
        pivotX: item.pivotX,
        pivotY: item.pivotY,
        pngDataUrl: dataUrl
      });
    }

    return {
      format: "capacut2d.backup.v1",
      exportedAt: new Date().toISOString(),
      project: {
        id: project.id,
        name: project.name,
        width: project.width,
        height: project.height,
        thumb: project.thumb || ""
      },
      layers: layersData
    };
  }

  async function exportProjectBackup(project, layerManager) {
    const payload = await buildBackupPayload(project, layerManager);
    const filename = `${sanitizeName(project.name)}.capacut.json`;
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    triggerDownload(blob, filename);
    return filename;
  }

  window.CapaCutExporter = {
    exportActiveLayerPng,
    exportAllVisibleLayers,
    exportPivotsJson,
    exportProjectBackup
  };
})();
