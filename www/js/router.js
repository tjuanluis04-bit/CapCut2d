(function () {
  const VIEW_MAP = {
    projects: "view-projects",
    editor: "view-editor",
    settings: "view-settings"
  };

  function navigateTo(routeName) {
    const targetId = VIEW_MAP[routeName] || VIEW_MAP.projects;
    Object.values(VIEW_MAP).forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("is-active", id === targetId);
    });
  }

  function bindNavigation() {
    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.addEventListener("click", () => {
        navigateTo(el.dataset.nav);
      });
    });
  }

  window.CapaCutRouter = { navigateTo, bindNavigation };
})();
