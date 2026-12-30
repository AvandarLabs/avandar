// A just-large-enough page for running the overlay script in `node:vm`, so
// overlay tests assert what it draws instead of what its source says.
import vm from "node:vm";
import {
  createFakeElement,
  FakeElement,
  FakeShadowRoot,
  FakeStyle,
} from "./fake-element.mjs";

const VIEWPORT = { width: 1600, height: 1000 };

function _getComputedStyle(element, pseudo) {
  return new FakeStyle(
    pseudo
      ? { content: "none", ...element.pseudoStyles[pseudo] }
      : { display: "block", ...element.computed },
  );
}

/** Session storage that lists every access in `accesses`. */
function _createStorageSpy(accesses) {
  return new Proxy(
    {},
    {
      get: (_target, name) => {
        accesses.push(String(name));
        return () => null;
      },
      set: (_target, name) => {
        accesses.push(String(name));
        return true;
      },
    },
  );
}

function _createFakeDocument({
  body,
  isLoading,
  hasPopovers,
  drawnSize,
  loadListeners,
}) {
  const popoverSupport = hasPopovers ? {} : { showPopover: undefined };
  const rect = { x: 0, y: 0, ...drawnSize };
  return {
    readyState: isLoading ? "loading" : "complete",
    body: isLoading ? null : body,
    addEventListener: (_type, listener) => {
      loadListeners.push(listener);
    },
    createElement: (tagName) => {
      return createFakeElement({ tagName, rect, ...popoverSupport });
    },
    createElementNS: (namespaceURI, tagName) => {
      return createFakeElement({ tagName, namespaceURI });
    },
  };
}

/** Creates a `MutationObserver` that is in `observers` while it observes. */
function _createFakeMutationObserverClass(observers) {
  return class {
    constructor(onChange) {
      this.onChange = onChange;
    }

    observe() {
      observers.add(this);
    }

    disconnect() {
      observers.delete(this);
    }
  };
}

/**
 * Sends an event to the `listeners` for its type. `path` is what the event's
 * `composedPath()` returns.
 */
function _dispatchEvent({ listeners, type, path }) {
  listeners
    .filter((entry) => entry.type === type)
    .forEach(({ listener }) => {
      listener({ type, composedPath: () => path });
    });
}

/** Creates the ways a test reads what the overlay drew in `body`. */
function _createOverlayReaders(body) {
  const getHost = () => body.children.find((node) => node.shadow);
  const getNodes = (id) => {
    return getHost()?.shadow.querySelectorAll(`[data-vc="${id}"]`) ?? [];
  };
  return {
    /** Returns the element the overlay is in now, if it has drawn. */
    getHost,
    /** Lists what is drawn under an annotation ID such as "caption". */
    getNodes,
    /** Returns the shadow root that holds one zoom's copy. */
    getZoomScope: (id) => {
      const [frame] = getNodes(id);
      return frame.getDescendants().find((node) => node.shadow)?.shadow;
    },
  };
}

/** Creates the ways a test changes the page around a running overlay. */
function _createPageControls({
  pageGlobals,
  body,
  observers,
  windowListeners,
  loadListeners,
  timers,
}) {
  const { window, document } = pageGlobals;
  const notifyObservers = () => {
    observers.forEach((observer) => {
      observer.onChange();
    });
  };
  return {
    /** Gives a page that is loading its body, with the recorder's new seed. */
    addBody: (lateSeed) => {
      window.__videoCaptureSeed = lateSeed;
      document.body = body;
      notifyObservers();
    },
    /** Call after changing the body. */
    notifyObservers,
    /** Sends an event that reaches the page's window. */
    dispatchWindowEvent: ({ type, path = [] }) => {
      _dispatchEvent({ listeners: windowListeners, type, path });
    },
    /** Sends an event that stays in a shadow root. */
    dispatchRootEvent: ({ shadowRoot, type, path = [shadowRoot] }) => {
      _dispatchEvent({ listeners: shadowRoot.listeners, type, path });
    },
    /** Empties the page the way `document.open()` does. */
    reopenDocument: () => {
      windowListeners.length = 0;
      body.children.forEach((child) => {
        child.remove();
      });
    },
    /** Replaces the page's clock with one that never moves on. */
    pauseClock: () => {
      pageGlobals.requestAnimationFrame = () => {};
      pageGlobals.setTimeout = () => {};
    },
    /** Lets enough real time pass for every timer the browser holds. */
    runTimers: () => {
      timers.splice(0).forEach((run) => {
        run();
      });
    },
    /** Ends the load of a page that started with `isLoading`. */
    finishLoading: () => {
      document.readyState = "interactive";
      loadListeners.forEach((listener) => {
        listener();
      });
    },
  };
}

/**
 * Runs an overlay script in a new fake page, seeded with the recorder's `seed`
 * if there is one. With `isLoading`, the page has no body until `addBody` is
 * called. `hasPopovers: false` stands for an older browser, and `drawnSize` is
 * the size of everything the overlay draws. Returns the overlay's API with the
 * ways to read what it drew and to change the page around it.
 */
export function runOverlayInFakePage(
  overlayScript,
  {
    seed,
    isLoading = false,
    hasPopovers = true,
    drawnSize = { width: 10, height: 10 },
  } = {},
) {
  const body = new FakeElement({ tagName: "body" });
  const loadListeners = [];
  const windowListeners = [];
  const observers = new Set();
  const timers = [];
  const storageAccesses = [];
  const sessionStorage = _createStorageSpy(storageAccesses);
  const window = {
    __videoCaptureSeed: seed,
    sessionStorage,
    addEventListener: (type, listener) => {
      windowListeners.push({ type, listener });
    },
  };
  window.self = window;
  window.top = window;
  const document = _createFakeDocument({
    body,
    isLoading,
    hasPopovers,
    drawnSize,
    loadListeners,
  });
  const pageGlobals = {
    window,
    sessionStorage,
    document,
    MutationObserver: _createFakeMutationObserverClass(observers),
    innerWidth: VIEWPORT.width,
    innerHeight: VIEWPORT.height,
    getComputedStyle: _getComputedStyle,
    setTimeout: (run) => {
      timers.push(run);
    },
    requestAnimationFrame: (run) => run(),
    ShadowRoot: FakeShadowRoot,
  };
  vm.runInNewContext(overlayScript, pageGlobals);
  const overlayReaders = _createOverlayReaders(body);
  return {
    overlay: window.__videoCapture,
    host: overlayReaders.getHost(),
    body,
    storageAccesses,
    ...overlayReaders,
    ..._createPageControls({
      pageGlobals,
      body,
      observers,
      windowListeners,
      loadListeners,
      timers,
    }),
  };
}
