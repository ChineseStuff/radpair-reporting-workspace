/**
 * Marks <html data-input="keyboard|pointer"> with how the user last interacted.
 * Radix calls focus() from code after a click, which browsers sometimes treat as keyboard focus
 * (:focus-visible). The `keyboard:` variant in theme.css uses this attribute instead, so focus
 * rings show for keyboard users only.
 */
export function trackInputModality() {
  const root = document.documentElement;
  root.dataset.input = "pointer";

  window.addEventListener(
    "keydown",
    (event) => {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) root.dataset.input = "keyboard";
    },
    true,
  );
  window.addEventListener(
    "pointerdown",
    () => {
      root.dataset.input = "pointer";
    },
    true,
  );
}
