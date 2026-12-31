/** A ref for a button that takes the place of the one a person just pressed. */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}
