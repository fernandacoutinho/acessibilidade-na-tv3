import { useEffect } from "react";

const shortcutFeatures = {
  "2": "cc",
  "3": "cwi",
  "4": "ad",
};

// hook para atalhos de acessibilidade
export function useAccessibilityShortcuts(onShortcut, enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    function handleKeyDown(event) {
      const feature = shortcutFeatures[event.key];

      if (
        !feature ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.defaultPrevented ||
        event.repeat
      ) {
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [role='textbox']"))
      ) {
        return;
      }

      event.preventDefault();
      onShortcut(feature);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, onShortcut]);
}
