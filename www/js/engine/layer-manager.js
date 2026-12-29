(function () {
  function uid(prefix = "layer") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function createCanvas(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function canvasToPngBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("No se pudo generar el blob PNG"));
      }, "image/png");
    });
  }

  function blobToImage(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("No se pudo decodificar la imagen"));
      };
      img.src = url;
    });
  }

  function createLayerManager(width, height) {
    let layers = [];
    let activeId = null;

    function buildLayerRecord({ id, name, visible = true, pivotX = 0.5, pivotY = 0.5, sourceCanvas = null }) {
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (sourceCanvas) {
        ctx.drawImage(sourceCanvas, 0, 0);
      }
      return {
        id: id || uid("layer"),
        name,
        visible,
        pivotX,
        pivotY,
        canvas,
        ctx
      };
    }

    async function loadFromRecords(records, fallbackImage = null) {
      layers = [];
      if (Array.isArray(records) && records.length > 0) {
        for (const rec of records) {
          const temp = createCanvas(width, height);
          const tctx = temp.getContext("2d");
          if (rec.blob) {
            const img = await blobToImage(rec.blob);
            tctx.drawImage(img, 0, 0, width, height);
          }
          layers.push(
            buildLayerRecord({
              id: rec.id,
              name: rec.name || "Capa",
              visible: rec.visible !== false,
              pivotX: typeof rec.pivotX === "number" ? rec.pivotX : 0.5,
              pivotY: typeof rec.pivotY === "number" ? rec.pivotY : 0.5,
              sourceCanvas: temp
            })
          );
        }
      } else {
        const base = buildLayerRecord({ name: "Base" });
        if (fallbackImage) {
          base.ctx.drawImage(fallbackImage, 0, 0, width, height);
        }
        layers.push(base);
      }
      activeId = layers[layers.length - 1]?.id || null;
    }

    function getLayers() {
      return layers;
    }

    function getActiveLayer() {
      return layers.find((l) => l.id === activeId) || layers[0] || null;
    }

    function setActiveLayer(id) {
      if (layers.some((l) => l.id === id)) {
        activeId = id;
        return true;
      }
      return false;
    }

    function addLayer(name) {
      const layer = buildLayerRecord({
        name: name || `Capa ${layers.length + 1}`
      });
      layers.push(layer);
      activeId = layer.id;
      return layer;
    }

    function duplicateActiveLayer() {
      const current = getActiveLayer();
      if (!current) return null;
      const copy = buildLayerRecord({
        name: `${current.name} copia`,
        visible: current.visible,
        pivotX: current.pivotX,
        pivotY: current.pivotY,
        sourceCanvas: current.canvas
      });
      layers.push(copy);
      activeId = copy.id;
      return copy;
    }

    function removeActiveLayer() {
      if (layers.length <= 1) return false;
      const idx = layers.findIndex((l) => l.id === activeId);
      if (idx === -1) return false;
      layers.splice(idx, 1);
      activeId = layers[Math.max(0, idx - 1)].id;
      return true;
    }

    function toggleVisibility(id) {
      const layer = layers.find((l) => l.id === id);
      if (!layer) return false;
      layer.visible = !layer.visible;
      return layer.visible;
    }

    function moveLayer(id, direction) {
      const idx = layers.findIndex((l) => l.id === id);
      if (idx === -1) return false;
      const targetIdx = direction === "up" ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= layers.length) return false;
      const [item] = layers.splice(idx, 1);
      layers.splice(targetIdx, 0, item);
      return true;
    }

    function updatePivot(id, pivotX, pivotY) {
      const layer = layers.find((l) => l.id === id);
      if (!layer) return false;
      layer.pivotX = Math.max(0, Math.min(1, Number(pivotX)));
      layer.pivotY = Math.max(0, Math.min(1, Number(pivotY)));
      return true;
    }

    async function serializeLayers() {
      const result = [];
      for (let i = 0; i < layers.length; i += 1) {
        const layer = layers[i];
        const blob = await canvasToPngBlob(layer.canvas);
        result.push({
          id: layer.id,
          name: layer.name,
          order: i,
          visible: layer.visible,
          pivotX: layer.pivotX,
          pivotY: layer.pivotY,
          blob
        });
      }
      return result;
    }

    return {
      width,
      height,
      loadFromRecords,
      getLayers,
      getActiveLayer,
      setActiveLayer,
      addLayer,
      duplicateActiveLayer,
      removeActiveLayer,
      toggleVisibility,
      moveLayer,
      updatePivot,
      serializeLayers,
      canvasToPngBlob
    };
  }

  window.CapaCutLayers = { create: createLayerManager, uid };
})();
