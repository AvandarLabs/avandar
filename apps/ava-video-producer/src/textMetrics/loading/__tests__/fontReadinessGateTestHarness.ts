/**
 * JSDOM harness for testing `FontReadinessGate`, `useDocumentFontReadiness`,
 * Remotion `delayRender` handle management, and cold-load player mounting.
 */
import { createHash } from "node:crypto";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { FontHostProvider } from "../FontHostProvider";
import { FontReadinessGate } from "../FontReadinessGate";
import type { FontAssetDependency } from "../../../videoTheme/typographyDependencies.types";
import type {
  FontFaceLike,
  FontFetchLike,
  FontHostConfig,
  FontHostMode,
} from "../fontReadiness.types";

/** Configurable fake fetch response behavior for gate lifecycle tests. */
export type FetchBehavior = { status?: number; gate?: Promise<void> };

/** Props passed to `GateHarness.renderGate`. */
export type RenderGateOptions = {
  mode?: FontHostMode;
  assets: readonly FontAssetDependency[];
  requestKey: string;
  child?: ReturnType<typeof createElement>;
};

/** DOM harness wrapping `FontHostProvider` and `FontReadinessGate`. */
export type GateHarness = {
  container: HTMLElement;
  getHandles: () => readonly number[];
  fetchCount: () => number;
  setFetchBehavior: (behavior: Readonly<FetchBehavior>) => void;
  renderGate: (options: Readonly<RenderGateOptions>) => Promise<void>;
  cleanup: () => Promise<void>;
};

const BYTES = new Uint8Array([119, 79, 70, 50, 7, 8, 9, 10]);
const SHA256 = createHash("sha256").update(BYTES).digest("hex");
const GLOBAL_KEYS = [
  "window",
  "document",
  "location",
  "fetch",
  "FontFace",
  "IS_REACT_ACT_ENVIRONMENT",
] as const;

type SavedDescriptor = readonly [string, PropertyDescriptor | undefined];

/** Builds a valid curated font asset matching the harness's fake bytes. */
export function makeTestFontAsset(
  overrides: Readonly<Partial<FontAssetDependency>> = {},
): FontAssetDependency {
  return {
    fontId: "figtreeStudio",
    instanceId: "400",
    source: "curated",
    assetPath: "public/fonts/figtreeStudio/400.woff2",
    publicPath: "fonts/figtreeStudio/400.woff2",
    assetSha256: SHA256,
    metricsSha256: "0".repeat(64),
    weight: 400,
    style: "normal",
    cssFamily: "Avandar Grove",
    algorithmVersion: "glyph-advances-v1",
    ...overrides,
  };
}

function _createFakeFontFaceClass(): typeof FontFace {
  class FakeFontFace {
    family: string;
    weight: string;
    style: string;
    constructor(
      family: string,
      _source: ArrayBuffer,
      descriptors?: FontFaceDescriptors,
    ) {
      this.family = family;
      this.weight = descriptors?.weight ?? "normal";
      this.style = descriptors?.style ?? "normal";
    }
    async load(): Promise<this> {
      return this;
    }
  }
  // Minimal JSDOM test double: the loader only reads family, weight, style,
  // and load() rather than the full DOM FontFace interface.
  return FakeFontFace as typeof FontFace;
}

function _installDomGlobals(
  options: Readonly<{
    browser: JSDOM;
    fetchStub: FontFetchLike;
  }>,
): { remotion_delayRenderHandles: number[] } {
  const { browser, fetchStub } = options;
  const addedFaces: FontFaceLike[] = [];
  const delayRenderHandles: number[] = [];
  const scope = Object.assign(browser.window, {
    remotion_delayRenderHandles: delayRenderHandles,
    remotion_delayRenderTimeouts: {},
  });
  Object.defineProperty(browser.window.document, "fonts", {
    configurable: true,
    value: {
      add: (face: FontFaceLike) => {
        addedFaces.push(face);
      },
      [Symbol.iterator]: () => {
        return addedFaces[Symbol.iterator]();
      },
    },
  });
  const values: Record<string, unknown> = {
    window: browser.window,
    document: browser.window.document,
    location: browser.window.location,
    fetch: fetchStub,
    FontFace: _createFakeFontFaceClass(),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  Object.entries(values).forEach(([key, value]) => {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  });
  return scope;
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

function _makeRenderGate(
  root: ReturnType<typeof createRoot>,
): GateHarness["renderGate"] {
  return async (options) => {
    const config: FontHostConfig = {
      mode: options.mode ?? "browser",
      loadBundledLegacyFonts: false,
      waitForProductFonts: false,
      urlForAsset: (asset) => {
        return `/${asset.publicPath}`;
      },
    };
    await act(async () => {
      const gateElement = createElement(FontReadinessGate, {
        assets: options.assets,
        requestKey: options.requestKey,
        children: options.child ?? createElement("span", null, "ready-frame"),
      });
      root.render(
        createElement(FontHostProvider, { config, children: gateElement }),
      );
      await Promise.resolve();
    });
  };
}

function _makeFetchController(): {
  fetchStub: FontFetchLike;
  fetchCount: () => number;
  setFetchBehavior: (behavior: Readonly<FetchBehavior>) => void;
} {
  let count = 0;
  let behavior: FetchBehavior = { status: 200 };
  const fetchStub: FontFetchLike = async () => {
    count += 1;
    if (behavior.gate) {
      await behavior.gate;
    }
    const status = behavior.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      arrayBuffer: async () => {
        return BYTES.slice().buffer;
      },
    };
  };
  return {
    fetchStub,
    fetchCount: () => {
      return count;
    },
    setFetchBehavior: (nextBehavior) => {
      behavior = nextBehavior;
    },
  };
}

/** Creates a JSDOM harness for `FontReadinessGate` lifecycle tests. */
export function createFontGateHarness(): GateHarness {
  const browser = new JSDOM("<div id='root'></div>", {
    url: "http://127.0.0.1/",
  });
  const saved: SavedDescriptor[] = GLOBAL_KEYS.map((key) => {
    return [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const;
  });
  const controller = _makeFetchController();
  const scope = _installDomGlobals({
    browser,
    fetchStub: controller.fetchStub,
  });
  const container = browser.window.document.getElementById("root")!;
  const root = createRoot(container);
  return {
    container,
    getHandles: () => {
      return scope.remotion_delayRenderHandles;
    },
    fetchCount: controller.fetchCount,
    setFetchBehavior: controller.setFetchBehavior,
    renderGate: _makeRenderGate(root),
    cleanup: async () => {
      await act(async () => {
        root.unmount();
      });
      _restoreGlobalDescriptors(saved);
      browser.window.close();
    },
  };
}
