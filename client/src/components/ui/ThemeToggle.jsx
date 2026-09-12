import { useState, useEffect } from "react";
import { Sun, Moon } from "lucide-react";
import { Button } from "./button";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  function applyTheme(isDark) {
    // Temporarily suppress all CSS transitions to avoid theme morphing / UI fluctuation
    const css = document.createElement("style");
    css.appendChild(
      document.createTextNode(
        "*, *::before, *::after { -webkit-transition: none !important; -moz-transition: none !important; -o-transition: none !important; -ms-transition: none !important; transition: none !important; }"
      )
    );
    document.head.appendChild(css);

    document.documentElement.classList.toggle("dark", isDark);

    // Force layout recalculation so the theme applies instantly
    window.getComputedStyle(document.body);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (document.head.contains(css)) {
          document.head.removeChild(css);
        }
      });
    });
  }

  useEffect(() => {
    const saved = localStorage.getItem("theme");
    const isDark = saved === "dark";
    setDark(isDark);
    applyTheme(isDark);
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    localStorage.setItem("theme", next ? "dark" : "light");
    applyTheme(next);
  }

  return (
    <Button
      variant="ghost"
      size="iconSm"
      onClick={toggle}
      className="text-muted-foreground hover:text-foreground"
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </Button>
  );
}
