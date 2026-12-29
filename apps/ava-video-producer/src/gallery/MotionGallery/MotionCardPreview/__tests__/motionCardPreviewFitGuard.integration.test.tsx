/**
 * Integration tests verifying that MotionCard thumbnails guard against
 * text-fit failures (such as switching primary font to JetBrains Mono or
 * mounting a preset with copy that fails in a studio theme) instead
 * of throwing an uncaught `parseStockInput` error during React render.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { noop } from "@avandar/utils";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { stockContracts } from "../../../../stock/registry/stockContracts";
import { FontHostProvider } from "../../../../textMetrics/loading/FontHostProvider";
import { makeResolvedVideoThemeFromLibrary } from "../../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
  type ThemeDraft,
} from "../../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { GalleryVideoThemeContext } from "../../../GalleryVideoTheme/GalleryVideoThemeContext";
import { LiveMotionCardGraphic } from "../LiveMotionCardGraphic";
import type { StockRequest } from "../../../../stock/contracts/StockContract.types";
import type {
  FontFaceLike,
  FontFetchLike,
  FontHostConfig,
} from "../../../../textMetrics/loading/fontReadiness.types";
import type { GalleryVideoThemeValue } from "../../../GalleryVideoTheme/GalleryVideoThemeContext";

const APP_ROOT = fileURLToPath(new URL("../../../../..", import.meta.url));
const PUBLIC_ROOT = path.join(APP_ROOT, "public");
const GLOBAL_KEYS = [
  "window",
  "document",
  "location",
  "fetch",
  "FontFace",
  "IS_REACT_ACT_ENVIRONMENT",
] as const;

const CLASS_NAMES = {
  still: "card-still",
  stale: "card-stale",
  fitBlocked: "card-fit-blocked",
} as const;

type SavedDescriptor = readonly [string, PropertyDescriptor | undefined];

function _createFakeFontFaceClass(): typeof FontFace {
  // oxlint-disable-next-line avandar/class-declarations -- Needs a constructor.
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
  return FakeFontFace as typeof FontFace;
}

function _createLocalFontFetch(): FontFetchLike {
  return async (url) => {
    const relativePath = url.replace(/^\/+/, "");
    const bytes = await fs.readFile(path.join(PUBLIC_ROOT, relativePath));
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => {
        return bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        );
      },
    };
  };
}

function _createGalleryValue(
  options: Readonly<{ themeId: string; draft: ThemeDraft }>,
): GalleryVideoThemeValue {
  const { themeId, draft } = options;
  const theme = makeResolvedVideoThemeFromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  return {
    themes: [],
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    isBuiltIn: true,
    draft,
    isDirty: !ThemeDrafts.isThemeDraftEmpty(draft),
    isChangedOnDisk: false,
    status: { kind: "idle" },
    copyStatus: "idle",
    selectTheme: noop,
    setDraft: noop,
    save: async () => {},
    saveAsNew: async () => {
      return false;
    },
    discard: noop,
    keepDraft: noop,
    rebaseDraft: noop,
    reloadTheme: async () => {
      return false;
    },
    setCopyStatus: noop,
    validDraft: draft,
    galleryTheme: theme,
    hasIssues: false,
    copyThemeJson: async () => {},
  };
}

async function _waitForCardToSettle(container: HTMLElement): Promise<void> {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline && container.querySelector(".card-still")) {
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
    });
  }
}

function _installCardDomGlobals(browser: JSDOM): void {
  const addedFaces: FontFaceLike[] = [];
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
  const globals: Record<string, unknown> = {
    window: browser.window,
    document: browser.window.document,
    location: browser.window.location,
    fetch: _createLocalFontFetch(),
    FontFace: _createFakeFontFaceClass(),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  Object.entries(globals).forEach(([key, value]) => {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  });
}

function _createRenderCard({
  root,
  container,
  hostConfig,
}: Readonly<{
  root: Root;
  container: HTMLElement;
  hostConfig: FontHostConfig;
}>) {
  return async (
    options: Readonly<{
      themeId: string;
      draft: ThemeDraft;
      request: StockRequest;
    }>,
  ) => {
    const value = _createGalleryValue({
      themeId: options.themeId,
      draft: options.draft,
    });
    await act(async () => {
      const provider = createElement(
        GalleryVideoThemeContext.Provider,
        { value },
        createElement(LiveMotionCardGraphic, {
          presetId: options.request.preset,
          request: options.request,
          frame: 45,
          classNames: CLASS_NAMES,
        }),
      );
      root.render(
        createElement(FontHostProvider, {
          config: hostConfig,
          children: provider,
        }),
      );
    });
    await _waitForCardToSettle(container);
  };
}

function _createCardHarness() {
  const browser = new JSDOM("<div id='root'></div>", {
    url: "http://127.0.0.1/",
  });
  const saved: SavedDescriptor[] = GLOBAL_KEYS.map((key) => {
    return [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const;
  });
  _installCardDomGlobals(browser);
  const container = browser.window.document.getElementById("root")!;
  const root = createRoot(container);
  const hostConfig: FontHostConfig = {
    mode: "browser",
    urlForAsset: (asset) => {
      return `/${asset.publicPath}`;
    },
    loadBundledLegacyFonts: false,
  };
  return {
    container,
    renderCard: _createRenderCard({ root, container, hostConfig }),
    cleanup: async () => {
      await act(async () => {
        root.unmount();
      });
      saved.forEach(([key, descriptor]) => {
        if (descriptor) {
          Object.defineProperty(globalThis, key, descriptor);
        } else {
          Reflect.deleteProperty(globalThis, key);
        }
      });
      browser.window.close();
    },
  };
}

test("LiveMotionCardGraphic keeps the last valid network-graph SVG instead of crashing when primary font switches to JetBrains Mono", async () => {
  const harness = _createCardHarness();
  try {
    const request: StockRequest = {
      preset: "network-graph",
      schemaVersion: 1,
    };
    await harness.renderCard({
      themeId: "figtree-studio",
      draft: EMPTY_THEME_DRAFT,
      request,
    });
    assert.ok(
      Boolean(harness.container.querySelector("svg")),
      "initial fitting render should paint the network-graph SVG",
    );
    assert.equal(
      Boolean(harness.container.querySelector('[data-card-fit-stale="true"]')),
      false,
    );
    const overflowingDraft = ThemeDrafts.setTokenInDraft({
      draft: EMPTY_THEME_DRAFT,
      scope: { kind: "theme" },
      tokenPath: "atomic.fontFamily.primary",
      value: "jetbrainsMono",
    });
    await harness.renderCard({
      themeId: "figtree-studio",
      draft: overflowingDraft,
      request,
    });
    assert.ok(
      Boolean(harness.container.querySelector("svg")),
      "stale preview should retain the prior valid SVG without throwing",
    );
    assert.ok(
      Boolean(harness.container.querySelector('[data-card-fit-stale="true"]')),
      "stale preview should mark the card stale when fit fails",
    );
  } finally {
    await harness.cleanup();
  }
});

test("LiveMotionCardGraphic paints the default Argument Bridge under Figtree Studio", async () => {
  const harness = _createCardHarness();
  try {
    await harness.renderCard({
      themeId: "figtree-studio",
      draft: EMPTY_THEME_DRAFT,
      request: { preset: "argument-bridge", schemaVersion: 1 },
    });
    assert.equal(Boolean(harness.container.querySelector("svg")), true);
    assert.equal(
      Boolean(harness.container.querySelector('[data-card-fit-error="true"]')),
      false,
    );
  } finally {
    await harness.cleanup();
  }
});

test("LiveMotionCardGraphic shows a fit-blocked state when dense Argument Bridge first mounts", async () => {
  const harness = _createCardHarness();
  try {
    const dense = stockContracts["argument-bridge"].fixtures.find(({ id }) => {
      return id === "dense";
    });
    assert.ok(dense, "Argument Bridge has a dense fixture");
    await harness.renderCard({
      themeId: "figtree-studio",
      draft: EMPTY_THEME_DRAFT,
      request: {
        preset: "argument-bridge",
        schemaVersion: 1,
        input: dense.input,
      },
    });
    assert.equal(Boolean(harness.container.querySelector("svg")), false);
    assert.equal(
      Boolean(harness.container.querySelector('[data-card-fit-error="true"]')),
      true,
    );
  } finally {
    await harness.cleanup();
  }
});

test("LiveMotionCardGraphic updates rendered SVG font-family on avandar when atomic.fontFamily.arial changes to Inter", async () => {
  const harness = _createCardHarness();
  try {
    const request: StockRequest = {
      preset: "network-graph",
      schemaVersion: 1,
    };
    const interDraft = ThemeDrafts.setTokenInDraft({
      draft: EMPTY_THEME_DRAFT,
      scope: { kind: "theme" },
      tokenPath: "atomic.fontFamily.arial",
      value: "inter",
    });
    await harness.renderCard({
      themeId: "avandar",
      draft: interDraft,
      request,
    });
    const textFonts = Array.from(
      harness.container.querySelectorAll("svg text"),
    ).map((node) => {
      return `${node.getAttribute("style") ?? ""} ${node.getAttribute("font-family") ?? ""}`;
    });
    assert.ok(
      textFonts.some((family) => {
        return family.includes("Avandar Screen");
      }),
      `expected Inter ('Avandar Screen') in rendered SVG text, got: ${JSON.stringify(textFonts.slice(0, 5))} | html=${harness.container.innerHTML.slice(0, 300)}`,
    );
  } finally {
    await harness.cleanup();
  }
});
