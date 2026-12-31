/**
 * Whether the window has more room below an element or above it, for a popover
 * whose content arrives after it is placed.
 */
export function getRoomierSide(element: Element): "bottom" | "top" {
  const { top, bottom } = element.getBoundingClientRect();
  return window.innerHeight - bottom >= top ? "bottom" : "top";
}
