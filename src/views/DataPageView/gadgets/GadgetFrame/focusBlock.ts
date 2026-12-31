/**
 * Moves focus to the block around a button that goes away when pressed, so
 * that the keyboard does not lose its place.
 */
export function focusBlock(button: HTMLElement): void {
  button.closest("section")?.focus();
}
