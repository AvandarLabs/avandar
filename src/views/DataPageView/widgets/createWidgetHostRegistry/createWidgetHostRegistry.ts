import { objectKeys } from "@avandar/utils";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

/** One gadget's live widget: the element it is drawn in, and its block. */
export type WidgetHost = {
  element: HTMLElement;
  block: DataPageDocument.GadgetBlock;
};

/**
 * Keeps one DOM element per gadget block for as long as the block exists,
 * outside the editor's own DOM. The editor redraws a block whenever it
 * moves, and a map or table drawn inside that DOM would restart and lose its
 * zoom or scroll. The gadget node view attaches the element here instead,
 * and `WidgetHostLayer` draws each widget into it.
 */
export type WidgetHostRegistry = {
  /** Puts a gadget's element inside `parent`, creating it the first time. */
  attach: (
    options: Readonly<{
      block: DataPageDocument.GadgetBlock;
      parent: HTMLElement;
    }>,
  ) => HTMLElement;

  /** Passes a gadget's changed block on to its widget. */
  update: (block: Readonly<DataPageDocument.GadgetBlock>) => void;

  /**
   * Sets a gadget's element aside when `parent` is removed. It does nothing
   * if the element has already moved to another parent.
   */
  detach: (options: Readonly<{ id: string; parent: HTMLElement }>) => void;

  /** Every gadget with a live widget, including ones set aside. */
  getSnapshot: () => readonly WidgetHost[];

  /** Calls back whenever the snapshot changes. Returns an unsubscribe. */
  subscribe: (listener: () => void) => () => void;

  /**
   * Drops every gadget set aside. Once a page has closed, that is all of them.
   */
  clearParked: () => void;
};

/** Off-screen but full-sized, so a widget set aside keeps its layout. */
const PARKING_LOT_CSS =
  "position:fixed;inset-block-start:0;left:-9999px;width:600px;height:400px";

function _createParkingLot(): HTMLElement {
  const parkingLot = document.createElement("div");
  parkingLot.style.cssText = PARKING_LOT_CSS;
  parkingLot.inert = true;
  parkingLot.setAttribute("aria-hidden", "true");
  document.body.appendChild(parkingLot);
  return parkingLot;
}

function _createHostElement(id: string): HTMLElement {
  const element = document.createElement("div");
  element.dataset.gadgetHost = id;
  // Focusable, so a click on a chart or number takes key presses away from
  // the page text and typing there cannot edit the page.
  element.tabIndex = -1;
  return element;
}

/**
 * Whether nothing about a gadget changed. The editor keeps the same objects
 * for fields an edit did not touch, so comparing them by identity is enough
 * and stays fast while someone types.
 */
function _isSameBlock(options: {
  before: DataPageDocument.GadgetBlock;
  after: DataPageDocument.GadgetBlock;
}): boolean {
  const { before, after } = options;
  const names = new Set([...objectKeys(before), ...objectKeys(after)]);
  return [...names].every((key) => {
    return before[key] === after[key];
  });
}

type RegistryState = {
  hosts: Map<string, WidgetHost>;
  /** Ids set aside, the longest ago first. */
  parkedIds: Set<string>;
  listeners: Set<() => void>;
  snapshot: readonly WidgetHost[];
  parkingLot: HTMLElement | undefined;
  isEmitQueued: boolean;
  maxParkedHosts: number;
};

function _dropOldestParked(options: {
  state: RegistryState;
  maxParkedHosts: number;
}): boolean {
  const { state, maxParkedHosts } = options;
  const excessCount = Math.max(0, state.parkedIds.size - maxParkedHosts);
  [...state.parkedIds].slice(0, excessCount).forEach((id) => {
    state.hosts.get(id)?.element.remove();
    state.hosts.delete(id);
    state.parkedIds.delete(id);
  });
  return excessCount > 0;
}

/**
 * Tells subscribers about a change once the current work finishes, because
 * the editor creates and removes node views while React may be rendering.
 */
function _queueEmit(state: RegistryState): void {
  state.snapshot = [...state.hosts.values()];
  if (state.isEmitQueued) {
    return;
  }
  state.isEmitQueued = true;
  queueMicrotask(() => {
    state.isEmitQueued = false;
    if (_dropOldestParked({ state, maxParkedHosts: state.maxParkedHosts })) {
      state.snapshot = [...state.hosts.values()];
    }
    state.listeners.forEach((listener) => {
      listener();
    });
  });
}

/**
 * Runs `move`, which reattaches `element`, then scrolls everything inside it
 * back to where it was. The browser resets scrolling on reattached elements.
 */
function _keepScroll(options: {
  element: HTMLElement;
  move: () => void;
}): void {
  const scrolled = [...options.element.querySelectorAll("*")].flatMap(
    (child) => {
      const { scrollLeft, scrollTop } = child;
      return scrollLeft || scrollTop ? [{ child, scrollLeft, scrollTop }] : [];
    },
  );
  options.move();
  if (scrolled.length > 0) {
    // The editor puts the new parent on the page after this returns.
    queueMicrotask(() => {
      scrolled.forEach(({ child, scrollLeft, scrollTop }) => {
        child.scrollTo({ left: scrollLeft, top: scrollTop });
      });
    });
  }
}

function _attach(options: {
  state: RegistryState;
  block: DataPageDocument.GadgetBlock;
  parent: HTMLElement;
}): HTMLElement {
  const { state, block, parent } = options;
  const host = state.hosts.get(block.id);
  const element = host?.element ?? _createHostElement(block.id);
  state.parkedIds.delete(block.id);
  _keepScroll({
    element,
    move: () => {
      parent.appendChild(element);
    },
  });
  if (!host || !_isSameBlock({ before: host.block, after: block })) {
    state.hosts.set(block.id, { element, block });
    _queueEmit(state);
  }
  return element;
}

function _detach(options: {
  state: RegistryState;
  id: string;
  parent: HTMLElement;
}): void {
  const { state, id, parent } = options;
  const element = state.hosts.get(id)?.element;
  if (element?.parentElement !== parent) {
    return;
  }
  const parkingLot = state.parkingLot ?? _createParkingLot();
  state.parkingLot = parkingLot;
  _keepScroll({
    element,
    move: () => {
      parkingLot.appendChild(element);
    },
  });
  state.parkedIds.add(id);
  _queueEmit(state);
}

function _createState(maxParkedHosts: number): RegistryState {
  return {
    hosts: new Map(),
    parkedIds: new Set(),
    listeners: new Set(),
    snapshot: [],
    parkingLot: undefined,
    isEmitQueued: false,
    maxParkedHosts,
  };
}

/**
 * Creates the widget registry for one open page. The newest
 * `maxParkedHosts` deleted gadgets stay alive, so undoing a delete brings
 * back the same map without letting deleted maps pile up.
 */
export function createWidgetHostRegistry(
  options: Readonly<{ maxParkedHosts?: number }> = {},
): WidgetHostRegistry {
  const state = _createState(options.maxParkedHosts ?? 5);
  return {
    attach: ({ block, parent }) => {
      return _attach({ state, block, parent });
    },
    update: (block) => {
      const host = state.hosts.get(block.id);
      if (host && !_isSameBlock({ before: host.block, after: block })) {
        state.hosts.set(block.id, { element: host.element, block });
        _queueEmit(state);
      }
    },
    detach: ({ id, parent }) => {
      _detach({ state, id, parent });
    },
    getSnapshot: () => {
      return state.snapshot;
    },
    subscribe: (listener) => {
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    clearParked: () => {
      _dropOldestParked({ state, maxParkedHosts: 0 });
      state.parkingLot?.remove();
      state.parkingLot = undefined;
      _queueEmit(state);
    },
  };
}
