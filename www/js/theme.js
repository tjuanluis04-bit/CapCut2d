(function () {
  const STORAGE_KEY = "capacut2d.theme";
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

  function resolveTheme(mode) {
    if (mode === "light" || mode === "dark") return mode;
    return mediaQuery.matches ? "dark" : "light";
  }

  function applyTheme(mode) {
    const validMode = ["system", "dark", "light"].includes(mode) ? mode : "system";
    const resolved = resolveTheme(validMode);
    document.documentElement.setAttribute("data-theme", validMode);
    document.documentElement.dataset.resolvedTheme = resolved;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", resolved === "dark" ? "#121318" : "#f4f5f9");
    }

    document.querySelectorAll("[data-theme-value]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeValue === validMode);
    });
  }

  function setTheme(mode) {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch (_) {
      // Ignorar restricciones de almacenamiento en contextos limitados.
    }
    applyTheme(mode);
  }

  function initTheme() {
    let saved = "system";
    try {
      saved = localStorage.getItem(STORAGE_KEY) || "system";
    } catch (_) {
      saved = "system";
    }
    applyTheme(saved);

    mediaQuery.addEventListener("change", () => {
      const current = document.documentElement.getAttribute("data-theme") || "system";
      if (current === "system") applyTheme("system");
    });

    document.querySelectorAll("[data-theme-value]").forEach((btn) => {
      btn.addEventListener("click", () => setTheme(btn.dataset.themeValue));
    });
  }

  window.CapaCutTheme = { init: initTheme, setTheme };
})();
