import type { KeyboardEvent } from "react";

/** Steps through the buttons of a toolbar with the arrow keys, visually. */
export function moveToolbarFocus(event: KeyboardEvent<HTMLElement>): void {
  const { key, target, currentTarget } = event;
  const isArrow = key === "ArrowRight" || key === "ArrowLeft";
  if (!isArrow || !(target instanceof HTMLButtonElement)) {
    return;
  }
  const buttons = [
    ...currentTarget.querySelectorAll<HTMLButtonElement>(
      "button:not([data-menu-item]):not(:disabled)",
    ),
  ];
  const isRtl = getComputedStyle(currentTarget).direction === "rtl";
  const step = (key === "ArrowRight") === isRtl ? -1 : 1;
  const index = buttons.indexOf(target);
  if (index !== -1) {
    event.preventDefault();
    buttons.at((index + step) % buttons.length)?.focus();
  }
}
