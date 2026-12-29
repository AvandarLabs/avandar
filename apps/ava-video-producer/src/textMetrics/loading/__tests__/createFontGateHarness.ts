import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sleep } from "@avandar/utils";
import { JSDOM } from "jsdom";
import { act, createElement, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { FontHostProvider } from "../FontHostProvider";
import { FontReadinessGate } from "../FontReadinessGate";
import type {
  FontFaceLike,
  FontFetchLike,
  FontHostConfig,
  FontHostMode,
} from "../fontReadiness.types";

/** Response behavior of the harness's fake fetch. */
export type FetchBehavior = {
  status?: number;
  gate?: Promise<void>;
  /**
   * Public path, such as `fonts/inter/500.woff2`, served with a flipped
   * byte.
   */
  corruptPublicPath?: string;
};

/** Host settings and children for one gate render. */
export type RenderGateOptions = {
  mode?: FontHostMode;
  loadBundledLegacyFonts?: boolean;
  waitForProductFonts?: boolean;
  needsProductFonts?: boolean;
  child?: ReactElement;
};

/** One face present in the fake document's font set. */
export type RegisteredFace = { family: string; weight: string; status: string };

/** DOM harness around `FontHostProvider` and `FontReadinessGate`. */
export type GateHarness = {
  container: HTMLElement;
  secondContainer: HTMLElement;
  getHandles: () => readonly number[];
  fetchCount: () => number;
  listFaces: () => RegisteredFace[];
  setFetchBehavior: (behavior: Readonly<FetchBehavior>) => void;
  addProductFace: (gate: Promise<void>) => void;
  renderGate: (options?: Readonly<RenderGateOptions>) => Promise<void>;
  renderSecondGate: (options?: Readonly<RenderGateOptions>) => Promise<void>;
  renderInHost: (
    options: Readonly<{ element: ReactElement; config?: RenderGateOptions }>,
  ) => Promise<void>;
  settleUntil: (isDone: () => boolean) => Promise<void>;
  cleanup: () => Promise<void>;
};

const PUBLIC_ROOT = fileURLToPath(
  new URL("../../../../public", import.meta.url),
);
const GLOBAL_KEYS = [
  "window",
  "document",
  "location",
  "fetch",
  "FontFace",
  "IS_REACT_ACT_ENVIRONMENT",
] as const;
const SETTLE_TRIES = 150;

type SavedDescriptor = readonly [string, PropertyDescriptor | undefined];
type HarnessRoot = ReturnType<typeof createRoot>;

/**
 * A minimal stand-in for the DOM `FontFace` constructor. The loader reads
 * family, weight and style and calls load(), so the double provides those
 * and reports `loaded` once load() resolves.
 */
function FakeFontFace(
  family: string,
  _source: ArrayBuffer,
  descriptors?: FontFaceDescriptors,
): FontFaceLike {
  const face: FontFaceLike = {
    family,
    weight: descriptors?.weight ?? "normal",
    style: descriptors?.style ?? "normal",
    status: "unloaded",
    load: async () => {
      face.status = "loaded";
      return face;
    },
  };
  return face;
}

async function _readServedBytes(
  options: Readonly<{ publicPath: string; corruptPublicPath?: string }>,
): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(
    await readFile(path.join(PUBLIC_ROOT, options.publicPath)),
  );
  if (options.publicPath === options.corruptPublicPath) {
    bytes[0] = bytes[0] ^ 0xff;
  }
  return Uint8Array.from(bytes).buffer;
}

function _makeFetchController(): {
  fetchStub: FontFetchLike;
  fetchCount: () => number;
  setFetchBehavior: (behavior: Readonly<FetchBehavior>) => void;
} {
  let fetchCallCount = 0;
  let behavior: FetchBehavior = {};
  const fetchStub: FontFetchLike = async (url) => {
    fetchCallCount += 1;
    const currentBehavior = behavior;
    if (currentBehavior.gate) {
      await currentBehavior.gate;
    }
    const status = currentBehavior.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      arrayBuffer: () => {
        return _readServedBytes({
          publicPath: url.replace(/^\//, ""),
          corruptPublicPath: currentBehavior.corruptPublicPath,
        });
      },
    };
  };
  return {
    fetchStub,
    fetchCount: () => {
      return fetchCallCount;
    },
    setFetchBehavior: (nextBehavior) => {
      behavior = nextBehavior;
    },
  };
}

/**
 * Installs the JSDOM window and document, the fake fetch and the fake
 * `FontFace` as globals for `createFontGateHarness`. Returns the faces the
 * fake `document.fonts` holds and a reader for the live Remotion
 * delay-render handles.
 */
function _installDomGlobals(
  options: Readonly<{ browser: JSDOM; fetchStub: FontFetchLike }>,
): { faces: FontFaceLike[]; getHandles: () => readonly number[] } {
  const { browser, fetchStub } = options;
  const faces: FontFaceLike[] = [];
  const handles: number[] = [];
  const remotionScope = Object.assign(browser.window, {
    remotion_delayRenderHandles: handles,
    remotion_delayRenderTimeouts: {},
  });
  Object.defineProperty(browser.window.document, "fonts", {
    configurable: true,
    value: {
      add: (face: FontFaceLike) => {
        faces.push(face);
      },
      [Symbol.iterator]: () => {
        return faces[Symbol.iterator]();
      },
    },
  });
  const values: Record<string, unknown> = {
    window: browser.window,
    document: browser.window.document,
    location: browser.window.location,
    fetch: fetchStub,
    FontFace: FakeFontFace,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  Object.entries(values).forEach(([key, value]) => {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  });
  return {
    faces,
    // `continueRender` replaces `remotion_delayRenderHandles` with a filtered
    // copy, so read the window property on every call, not the initial array.
    getHandles: () => {
      return remotionScope.remotion_delayRenderHandles;
    },
  };
}

function _restoreGlobalDescriptors(saved: readonly SavedDescriptor[]): void {
  saved.forEach(([key, descriptor]) => {
    if (descriptor) {
      Object.defineProperty(globalThis, key, descriptor);
    } else {
      Reflect.deleteProperty(globalThis, key);
    }
  });
}

function _makeConfig({
  mode = "browser",
  loadBundledLegacyFonts = false,
  waitForProductFonts = false,
}: Readonly<RenderGateOptions>): FontHostConfig {
  return {
    mode,
    loadBundledLegacyFonts,
    waitForProductFonts,
    urlForAsset: (asset) => {
      return `/${asset.publicPath}`;
    },
  };
}

function _renderInRoot(
  options: Readonly<{
    root: HarnessRoot;
    config: FontHostConfig;
    element: ReactElement;
  }>,
): Promise<void> {
  return act(async () => {
    options.root.render(
      createElement(FontHostProvider, {
        config: options.config,
        children: options.element,
      }),
    );
    await Promise.resolve();
  });
}

function _makeGateElement({
  needsProductFonts,
  child = createElement("span", null, "ready-frame"),
}: Readonly<RenderGateOptions>): ReactElement {
  return createElement(FontReadinessGate, {
    needsProductFonts,
    children: child,
  });
}

async function _settleUntil(
  options: Readonly<{ isDone: () => boolean; remainingTries: number }>,
): Promise<void> {
  await act(async () => {
    await sleep(20);
  });
  if (options.isDone() || options.remainingTries <= 0) {
    return;
  }
  await _settleUntil({
    ...options,
    remainingTries: options.remainingTries - 1,
  });
}

function _listFaces(faces: readonly FontFaceLike[]): RegisteredFace[] {
  return faces.map((face) => {
    return {
      family: (face.family ?? "").replace(/^['"]|['"]$/g, ""),
      weight: face.weight ?? "normal",
      status: face.status ?? "unloaded",
    };
  });
}

function _makeProductFace(gate: Promise<void>): FontFaceLike {
  const face: FontFaceLike = {
    family: '"Figtree Variable"',
    load: async () => {
      await gate;
      return face;
    },
  };
  return face;
}

function _makeRenderMembers(
  roots: readonly [HarnessRoot, HarnessRoot],
): Pick<GateHarness, "renderGate" | "renderSecondGate" | "renderInHost"> {
  const [firstRoot, secondRoot] = roots;
  return {
    renderGate: (renderOptions = {}) => {
      return _renderInRoot({
        root: firstRoot,
        config: _makeConfig(renderOptions),
        element: _makeGateElement(renderOptions),
      });
    },
    renderSecondGate: (renderOptions = {}) => {
      return _renderInRoot({
        root: secondRoot,
        config: _makeConfig(renderOptions),
        element: _makeGateElement(renderOptions),
      });
    },
    renderInHost: ({ element, config = {} }) => {
      return _renderInRoot({
        root: firstRoot,
        config: _makeConfig(config),
        element,
      });
    },
  };
}

/**
 * Creates a JSDOM document with two React roots for testing
 * `FontReadinessGate`, `useDocumentFontReadiness` and the host hooks built on
 * it. Its fake fetch serves the real bytes under `public/` for each requested
 * font URL and can hold, fail or corrupt a response, and its fake
 * `document.fonts` records every face the loader registers.
 */
export function createFontGateHarness(): GateHarness {
  const browser = new JSDOM("<div id='root'></div><div id='second'></div>", {
    url: "http://127.0.0.1/",
  });
  const saved: SavedDescriptor[] = GLOBAL_KEYS.map((key) => {
    return [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const;
  });
  const controller = _makeFetchController();
  const domGlobals = _installDomGlobals({
    browser,
    fetchStub: controller.fetchStub,
  });
  const container = browser.window.document.getElementById("root")!;
  const secondContainer = browser.window.document.getElementById("second")!;
  const roots = [createRoot(container), createRoot(secondContainer)] as const;
  return {
    container,
    secondContainer,
    getHandles: domGlobals.getHandles,
    fetchCount: controller.fetchCount,
    listFaces: () => {
      return _listFaces(domGlobals.faces);
    },
    setFetchBehavior: controller.setFetchBehavior,
    addProductFace: (gate) => {
      domGlobals.faces.push(_makeProductFace(gate));
    },
    ..._makeRenderMembers(roots),
    settleUntil: (isDone) => {
      return _settleUntil({ isDone, remainingTries: SETTLE_TRIES });
    },
    cleanup: async () => {
      await act(async () => {
        roots.forEach((root) => {
          root.unmount();
        });
      });
      _restoreGlobalDescriptors(saved);
      browser.window.close();
    },
  };
}
