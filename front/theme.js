(() => {
  const root = document.documentElement;
  const themeKey = "fusca80-theme";
  const partStatusKey = id => `fusca80-part-${id}`;
  const getTheme = () => localStorage.getItem(themeKey) === "dark" ? "dark" : "light";
  const setTheme = theme => localStorage.setItem(themeKey, theme);
  window.FUSCA_STORAGE = {
    getTheme,
    setTheme,
    isPartOk: id => localStorage.getItem(partStatusKey(id)) !== "off",
    setPartOk(id, isOk) {
      if (isOk) localStorage.removeItem(partStatusKey(id));
      else localStorage.setItem(partStatusKey(id), "off");
    },
    restoreParts(ids) {
      ids.forEach(id => localStorage.removeItem(partStatusKey(id)));
    }
  };
  root.dataset.theme = getTheme();

  function bindThemeToggle() {
    const toggle = document.getElementById("themeToggle");
    const themeColor = document.querySelector('meta[name="theme-color"]');

    function updateToggle() {
      const isLight = root.dataset.theme === "light";
      if (toggle) {
        toggle.textContent = isLight ? "◐ MODO ESCURO" : "☼ MODO CLARO";
        toggle.setAttribute("aria-label", isLight ? "Ativar modo escuro" : "Ativar modo claro");
        toggle.setAttribute("aria-pressed", String(isLight));
      }
      if (themeColor) themeColor.content = isLight ? "#f3f5ef" : "#07100b";
    }

    updateToggle();
    if (toggle) {
      toggle.addEventListener("click", () => {
        const nextTheme = root.dataset.theme === "light" ? "dark" : "light";
        root.dataset.theme = nextTheme;
        setTheme(nextTheme);
        updateToggle();
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindThemeToggle, { once: true });
  } else {
    bindThemeToggle();
  }
})();
