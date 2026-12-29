(function () {
  function createBrushEngine(width, height, referenceImage) {
    const refCanvas = document.createElement("canvas");
    refCanvas.width = width;
    refCanvas.height = height;
    const refCtx = refCanvas.getContext("2d");
    if (referenceImage) {
      refCtx.drawImage(referenceImage, 0, 0, width, height);
    }

    const stampCanvas = document.createElement("canvas");
    const stampCtx = stampCanvas.getContext("2d");

    function buildStamp(size, softness, opacity, mode) {
      const radius = Math.max(1, size / 2);
      const dim = Math.ceil(radius * 2);
      stampCanvas.width = dim;
      stampCanvas.height = dim;
      stampCtx.clearRect(0, 0, dim, dim);

      const softRatio = Math.max(0, Math.min(1, softness / 100));
      const innerStop = Math.max(0, 1 - softRatio * 0.85);
      const alpha = Math.max(0.05, Math.min(1, opacity / 100));

      const grad = stampCtx.createRadialGradient(radius, radius, radius * innerStop, radius, radius, radius);
      if (mode === "erase") {
        grad.addColorStop(0, `rgba(0, 0, 0, ${alpha})`);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      } else {
        grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      }

      stampCtx.fillStyle = grad;
      stampCtx.fillRect(0, 0, dim, dim);
      return { stampCanvas, radius };
    }

    function applySegment(targetLayer, fromPt, toPt, brushConfig, mode) {
      if (!targetLayer || !targetLayer.ctx) return;
      const { size = 28, softness = 20, opacity = 100 } = brushConfig;
      const { stampCanvas: stamp, radius } = buildStamp(size, softness, opacity, mode);

      const dx = toPt.x - fromPt.x;
      const dy = toPt.y - fromPt.y;
      const dist = Math.hypot(dx, dy);
      const step = Math.max(1, radius * 0.28);
      const steps = Math.max(1, Math.ceil(dist / step));

      const ctx = targetLayer.ctx;
      ctx.save();

      if (mode === "erase") {
        ctx.globalCompositeOperation = "destination-out";
        for (let i = 0; i <= steps; i += 1) {
          const t = i / steps;
          const x = fromPt.x + dx * t;
          const y = fromPt.y + dy * t;
          ctx.drawImage(stamp, x - radius, y - radius);
        }
      } else {
        // Restaurar desde la imagen de referencia usando el sello como máscara alfa.
        const temp = document.createElement("canvas");
        temp.width = width;
        temp.height = height;
        const tctx = temp.getContext("2d");

        for (let i = 0; i <= steps; i += 1) {
          const t = i / steps;
          const x = fromPt.x + dx * t;
          const y = fromPt.y + dy * t;
          tctx.drawImage(stamp, x - radius, y - radius);
        }
        tctx.globalCompositeOperation = "source-in";
        tctx.drawImage(refCanvas, 0, 0);

        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(temp, 0, 0);
      }

      ctx.restore();
    }

    return { applySegment };
  }

  window.CapaCutBrush = { create: createBrushEngine };
})();
