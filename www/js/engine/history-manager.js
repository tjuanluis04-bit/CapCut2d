(function () {
  function createHistoryManager(initialLimit = 20) {
    let limit = Math.max(5, Math.min(50, Number(initialLimit) || 20));
    const stacks = new Map();

    function ensureStack(layerId) {
      if (!stacks.has(layerId)) {
        stacks.set(layerId, { undo: [], redo: [] });
      }
      return stacks.get(layerId);
    }

    function cloneImageData(imgData) {
      return new ImageData(new Uint8ClampedArray(imgData.data), imgData.width, imgData.height);
    }

    function pushSnapshot(layerId, imageData) {
      if (!layerId || !imageData) return;
      const entry = ensureStack(layerId);
      entry.undo.push(cloneImageData(imageData));
      if (entry.undo.length > limit) {
        entry.undo.shift();
      }
      entry.redo = [];
    }

    function canUndo(layerId) {
      const entry = stacks.get(layerId);
      return Boolean(entry && entry.undo.length > 0);
    }

    function canRedo(layerId) {
      const entry = stacks.get(layerId);
      return Boolean(entry && entry.redo.length > 0);
    }

    function undo(layerId, currentImageData) {
      const entry = stacks.get(layerId);
      if (!entry || entry.undo.length === 0) return null;
      if (currentImageData) {
        entry.redo.push(cloneImageData(currentImageData));
      }
      return entry.undo.pop();
    }

    function redo(layerId, currentImageData) {
      const entry = stacks.get(layerId);
      if (!entry || entry.redo.length === 0) return null;
      if (currentImageData) {
        entry.undo.push(cloneImageData(currentImageData));
      }
      return entry.redo.pop();
    }

    function clearLayer(layerId) {
      stacks.delete(layerId);
    }

    function clearAll() {
      stacks.clear();
    }

    function setLimit(nextLimit) {
      limit = Math.max(5, Math.min(50, Number(nextLimit) || 20));
      stacks.forEach((entry) => {
        while (entry.undo.length > limit) {
          entry.undo.shift();
        }
      });
    }

    return {
      pushSnapshot,
      canUndo,
      canRedo,
      undo,
      redo,
      clearLayer,
      clearAll,
      setLimit
    };
  }

  window.CapaCutHistory = { create: createHistoryManager };
})();
