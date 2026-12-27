/** Above every layer of the app, so no other element reacts to the drag. */
const SHIELD_CSS = "position:fixed;inset:0;z-index:10000;touch-action:none";

type WindowListeners = {
  [Name in keyof WindowEventMap]?: (event: WindowEventMap[Name]) => void;
};

/** Listens before the editor does, which has its own use for Escape. */
function _listen(options: {
  listeners: WindowListeners;
  signal: AbortSignal;
}): void {
  const { listeners, signal } = options;
  Object.entries(listeners).forEach(([name, listener]) => {
    window.addEventListener(name, listener as EventListener, {
      signal,
      capture: true,
    });
  });
}

function _addShield(cursor: string): HTMLElement {
  const shield = document.createElement("div");
  shield.style.cssText = `${SHIELD_CSS};cursor:${cursor}`;
  document.body.appendChild(shield);
  return shield;
}

function _createWindowListeners(options: {
  pointerId: number;
  onMove: (event: PointerEvent) => void;
  end: (isCanceled: boolean) => void;
}): WindowListeners {
  const { pointerId, onMove, end } = options;
  const isSamePointer = (pointerEvent: PointerEvent) => {
    return pointerEvent.pointerId === pointerId;
  };
  return {
    pointermove: (moveEvent) => {
      if (isSamePointer(moveEvent)) {
        onMove(moveEvent);
      }
    },
    pointerup: (upEvent) => {
      if (isSamePointer(upEvent)) {
        end(false);
      }
    },
    pointercancel: (cancelEvent) => {
      if (isSamePointer(cancelEvent)) {
        end(true);
      }
    },
    blur: (blurEvent) => {
      // Elements losing focus pass through here too.
      if (blurEvent.target === window) {
        end(true);
      }
    },
    keydown: (keyEvent) => {
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        keyEvent.stopPropagation();
        end(true);
      }
    },
  };
}

/**
 * Follows a pointer from the press that starts a drag until it is released,
 * wherever it goes, showing `cursor` all the way. Escape and losing the
 * window cancel. Use it for anything dragged on a page, such as a block, a
 * column edge, or a canvas item. Returns a function that cancels the gesture.
 */
export function trackPointer(
  options: Readonly<{
    event: PointerEvent;
    cursor: string;
    onMove: (event: PointerEvent) => void;
    onEnd: (options: { isCanceled: boolean }) => void;
  }>,
): () => void {
  const { event, cursor, onMove, onEnd } = options;
  const controller = new AbortController();
  const shield = _addShield(cursor);
  let isEnded = false;
  const end = (isCanceled: boolean) => {
    if (isEnded) {
      return;
    }
    isEnded = true;
    controller.abort();
    shield.remove();
    onEnd({ isCanceled });
  };
  const listeners = _createWindowListeners({
    pointerId: event.pointerId,
    onMove,
    end,
  });
  _listen({ listeners, signal: controller.signal });
  return () => {
    end(true);
  };
}
