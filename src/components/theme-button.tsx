"use client";

import { useSyncExternalStore } from "react";
import { THEME_COOKIE } from "@/lib/theme";
import { MoonIcon, SunIcon } from "./icons";

const YEAR_IN_SECONDS = 365 * 24 * 60 * 60;

const isDark = () => document.documentElement.dataset.theme === "dark";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function toggle() {
  const theme = isDark() ? "light" : "dark";
  // The layout reads this cookie, so the next page arrives in the right colours.
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${YEAR_IN_SECONDS}; samesite=lax`;
  const apply = () => {
    document.documentElement.dataset.theme = theme;
  };
  // Fades the whole page at once. Older browsers, and reduced motion, change straight away.
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !("startViewTransition" in document)) apply();
  else document.startViewTransition(apply);
}

export function ThemeButton() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      onClick={toggle}
      className="-my-2 grid size-11 cursor-pointer place-items-center last:-mr-[14px]"
    >
      <span className="theme-icon theme-icon-moon">
        <MoonIcon />
      </span>
      <span className="theme-icon theme-icon-sun">
        <SunIcon />
      </span>
    </button>
  );
}
