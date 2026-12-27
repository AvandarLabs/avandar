/**
 * Creates a handle to drag inside one of the page's node views, such as a
 * column's edge. It is hidden from assistive technology, because the block
 * menu offers everything a handle does.
 */
export function createDragHandle(
  options: Readonly<{
    className: string | undefined;
    onPress: (event: PointerEvent) => void;
  }>,
): HTMLElement {
  const handle = document.createElement("div");
  handle.className = options.className ?? "";
  handle.contentEditable = "false";
  handle.setAttribute("aria-hidden", "true");
  handle.addEventListener("pointerdown", (event) => {
    if (event.button === 0) {
      event.stopPropagation();
      options.onPress(event);
    }
  });
  // Without this the browser moves the caret to the handle.
  handle.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  return handle;
}
