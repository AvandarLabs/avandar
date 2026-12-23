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

/**
 * Runs an overlay script in a new fake page, seeded with the recorder's `seed`
 * if there is one. With `isLoading`, the page has no body until `addBody(seed)`
 * is called, and `finishLoading()` ends the load. Call `notifyObservers()`
 * after changing the body, `dispatchWindowEvent(type, path)` for an event that
 * reaches its window, and `dispatchRootEvent(shadowRoot, type, path)` for one
 * that stays in a shadow root. `reopenDocument()` empties the page the way
 * `document.open()` does, and `pauseClock()` stops its animation frames.
 * `hasPopovers: false` stands for an older browser, and `drawnSize` is the size
 * of everything the overlay draws. In the result, `getHost()` is the overlay's
 * element, `getNodes(id)` lists what is drawn under an annotation ID such as
 * "caption", and `getZoomScope(id)` is the shadow root that holds one zoom's
 * copy.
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
    setTimeout: () => {},
    requestAnimationFrame: (run) => run(),
    ShadowRoot: FakeShadowRoot,
  };
  vm.runInNewContext(overlayScript, pageGlobals);
  const getHost = () => body.children.find((node) => node.shadow);
  const getNodes = (id) => {
    return getHost()?.shadow.querySelectorAll(`[data-vc="${id}"]`) ?? [];
  };
  const notifyObservers = () => {
    observers.forEach((observer) => {
      observer.onChange();
    });
  };
  return {
    overlay: window.__videoCapture,
    host: getHost(),
    getHost,
    body,
    addBody: (lateSeed) => {
      window.__videoCaptureSeed = lateSeed;
      document.body = body;
      notifyObservers();
    },
    notifyObservers,
    dispatchWindowEvent: (type, path = []) => {
      _dispatchEvent({ listeners: windowListeners, type, path });
    },
    dispatchRootEvent: (shadowRoot, type, path = [shadowRoot]) => {
      _dispatchEvent({ listeners: shadowRoot.listeners, type, path });
    },
    reopenDocument: () => {
      windowListeners.length = 0;
      body.children.forEach((child) => {
        child.remove();
      });
    },
    pauseClock: () => {
      pageGlobals.requestAnimationFrame = () => {};
    },
    finishLoading: () => {
      document.readyState = "interactive";
      loadListeners.forEach((listener) => {
        listener();
      });
    },
    storageAccesses,
    getNodes,
    getZoomScope: (id) => {
      const [frame] = getNodes(id);
      return frame.getDescendants().find((node) => node.shadow)?.shadow;
    },
  };
}
