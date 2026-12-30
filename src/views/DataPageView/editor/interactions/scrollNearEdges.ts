/** How close to the edge of the page's view dragging starts to scroll. */
const EDGE_PX = 56;
const MAX_STEP_PX = 14;

function _findScrollParent(element: HTMLElement): HTMLElement | undefined {
  const parent = element.parentElement;
  if (!parent) {
    return undefined;
  }
  return /auto|scroll/.test(getComputedStyle(parent).overflowY)
    ? parent
    : _findScrollParent(parent);
}

function _getStep(options: { rect: DOMRect; y: number }): number {
  const { rect, y } = options;
  const depth =
    y < rect.top + EDGE_PX
      ? y - (rect.top + EDGE_PX)
      : Math.max(0, y - (rect.bottom - EDGE_PX));
  const share = Math.max(-1, Math.min(1, depth / EDGE_PX));
  return Math.round(share * MAX_STEP_PX);
}

/**
 * Scrolls a page while something is dragged near the top or bottom of its
 * view, so a block can be dropped anywhere on a long page. Returns a stop
 * function. `onScroll` runs after each step, because everything under the
 * pointer has moved.
 */
export function scrollNearEdges(
  options: Readonly<{
    element: HTMLElement;
    getPointerY: () => number;
    onScroll: () => void;
  }>,
): () => void {
  const { element, getPointerY, onScroll } = options;
  const scrollParent = _findScrollParent(element);
  let frame = 0;
  let isStopped = false;
  const tick = () => {
    if (scrollParent) {
      const { scrollTop } = scrollParent;
      scrollParent.scrollTop += _getStep({
        rect: scrollParent.getBoundingClientRect(),
        y: getPointerY(),
      });
      if (scrollParent.scrollTop !== scrollTop) {
        onScroll();
      }
    }
    if (!isStopped) {
      frame = requestAnimationFrame(tick);
    }
  };
  frame = requestAnimationFrame(tick);
  return () => {
    isStopped = true;
    cancelAnimationFrame(frame);
  };
}
