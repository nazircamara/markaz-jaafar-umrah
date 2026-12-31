(() => {
  const root = document.documentElement;
  const storedTheme = localStorage.getItem("mj_theme");
  root.dataset.theme = storedTheme === "light" ? "light" : "dark";

  const updateThemeToggle = () => {
    const button = document.getElementById("themeToggle");
    if (!button) return;

    const label = root.dataset.theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
    button.setAttribute("aria-label", label);
    button.title = label;
  };

  const initializeThemeToggle = () => {
    const button = document.getElementById("themeToggle");
    if (!button) return;

    updateThemeToggle();
    button.addEventListener("click", () => {
      const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = nextTheme;
      localStorage.setItem("mj_theme", nextTheme);
      updateThemeToggle();
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeThemeToggle, { once: true });
  } else {
    initializeThemeToggle();
  }
})();
