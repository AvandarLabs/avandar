import assert from "node:assert/strict";
import test from "node:test";
/**
 * Integration tests for `useDocumentFontReadiness`, `FontReadinessGate`,
 * Remotion `delayRender` handle lifecycle, cold-load play attachment, `Demo`
 * derived `appBody` weights, and separate product font readiness.
 */
import { prop } from "@avandar/utils";
import { createElement, createRef, useImperativeHandle } from "react";
import { getFontDependenciesFromFixedComposition } from "../../../showcase/fontDependencies/hostFontDependencyHelpers";
import { postToParentGallery } from "../../../showcase/postToParentGallery";
import { usePlayerPlayListener } from "../../../showcase/usePlayerPlayListener";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { VideoFontSet } from "../../../videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { areFontAssetsLoadedInDocument } from "../fontCacheHelpers";
import { waitForProductFontReadiness } from "../waitForProductFontReadiness";
import { createFontGateHarness } from "./fontReadinessGateTestHarness";
import type { FontFaceLike } from "../fontReadiness.types";
import type { PlayerRef } from "@remotion/player";
import type { ReactNode, RefObject } from "react";

type FakePlayerHandle = {
  listeners: Map<string, Set<() => void>>;
  triggerPlay: () => void;
};

type GatedPlayerProbeProps = {
  player: RefObject<PlayerRef | null>;
  handle: FakePlayerHandle;
  onPlay: () => void;
};

function _createFakePlayerHandle(): FakePlayerHandle {
  const listeners = new Map<string, Set<() => void>>();
  return {
    listeners,
    triggerPlay: () => {
      listeners.get("play")?.forEach((listener) => {
        listener();
      });
    },
  };
}

function GatedPlayerProbe({
  player,
  handle,
  onPlay,
}: Readonly<GatedPlayerProbeProps>): ReactNode {
  useImperativeHandle(player, () => {
    // Minimal PlayerRef test double: usePlayerPlayListener only calls
    // addEventListener and removeEventListener on the ref.
    return {
      addEventListener: (event: string, listener: () => void) => {
        const set = handle.listeners.get(event) ?? new Set();
        set.add(listener);
        handle.listeners.set(event, set);
      },
      removeEventListener: (event: string, listener: () => void) => {
        handle.listeners.get(event)?.delete(listener);
      },
    } as PlayerRef;
  }, [handle]);
  usePlayerPlayListener({ player, onPlay });
  return createElement("div", null, "mounted-player");
}

const CURATED_ASSETS = VideoFontSet.getHostAssets({
  loadBundledLegacyFonts: false,
});

test("a browser font error fetches each face once and does not retry on re-renders", async () => {
  const harness = createFontGateHarness();
  harness.setFetchBehavior({ status: 404 });
  try {
    await harness.renderGate();
    await harness.settleUntil(() => {
      return /HTTP 404/.test(harness.container.textContent ?? "");
    });
    assert.match(harness.container.textContent ?? "", /HTTP 404/);
    assert.equal(harness.fetchCount(), CURATED_ASSETS.length);
    await harness.renderGate();
    await harness.renderGate();
    assert.equal(harness.fetchCount(), CURATED_ASSETS.length);
  } finally {
    await harness.cleanup();
  }
});

test("a corrupt curated file stops the browser gate with a named digest error", async () => {
  const harness = createFontGateHarness();
  harness.setFetchBehavior({ corruptPublicPath: "fonts/inter/500.woff2" });
  try {
    await harness.renderGate();
    await harness.settleUntil(() => {
      return /digest mismatch/i.test(harness.container.textContent ?? "");
    });
    assert.match(
      harness.container.textContent ?? "",
      /SHA-256 digest mismatch for inter\/500/,
    );
  } finally {
    await harness.cleanup();
  }
});

test("parent re-renders while loading do not restart the in-flight fetches", async () => {
  const harness = createFontGateHarness();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ gate });
  try {
    await harness.renderGate();
    await harness.renderGate();
    assert.equal(harness.fetchCount(), CURATED_ASSETS.length);
    release();
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready-frame";
    });
    assert.equal(harness.container.textContent, "ready-frame");
    assert.equal(harness.fetchCount(), CURATED_ASSETS.length);
  } finally {
    await harness.cleanup();
  }
});

test("the Remotion handle stays single across a product-wait toggle and releases once fonts load", async () => {
  const harness = createFontGateHarness();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ gate });
  const remotion = { mode: "remotion", waitForProductFonts: true } as const;
  try {
    await harness.renderGate({ ...remotion, needsProductFonts: false });
    assert.equal(harness.getHandles().length, 1);
    await harness.renderGate({ ...remotion, needsProductFonts: true });
    assert.equal(harness.getHandles().length, 1);
    release();
    await harness.settleUntil(() => {
      return harness.getHandles().length === 0;
    });
    assert.equal(harness.getHandles().length, 0);
  } finally {
    await harness.cleanup();
  }
});

test("a ready settlement without the product wait does not mark a product-wait gate ready", async () => {
  const harness = createFontGateHarness();
  let releaseProduct = () => {};
  harness.addProductFace(
    new Promise<void>((done) => {
      releaseProduct = done;
    }),
  );
  const browser = { waitForProductFonts: true } as const;
  try {
    await harness.renderGate({ ...browser, needsProductFonts: false });
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready-frame";
    });
    await harness.renderGate({ ...browser, needsProductFonts: true });
    assert.equal(harness.container.textContent, "Loading local fonts...");
    releaseProduct();
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready-frame";
    });
    assert.equal(harness.container.textContent, "ready-frame");
  } finally {
    await harness.cleanup();
  }
});

test("play listener attaches after cold FontReadinessGate load and posts film-playing", async () => {
  const harness = createFontGateHarness();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ gate });
  const player = createRef<PlayerRef | null>();
  const handle = _createFakePlayerHandle();
  const posted: unknown[] = [];
  Object.defineProperty(window, "parent", {
    configurable: true,
    value: {
      postMessage: (message: unknown) => {
        posted.push(message);
      },
    },
  });
  const child = createElement(GatedPlayerProbe, {
    player,
    handle,
    onPlay: () => {
      postToParentGallery({ type: "film-playing", id: "title-study" });
    },
  });
  try {
    await harness.renderGate({ child });
    assert.equal(player.current, null);
    release();
    await harness.settleUntil(() => {
      return player.current !== null;
    });
    handle.triggerPlay();
    assert.deepEqual(posted, [{ type: "film-playing", id: "title-study" }]);
  } finally {
    await harness.cleanup();
  }
});

test("Demo fixed composition collects derived appBody semibold and bold weights", () => {
  const source = VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: "demo-inter-test",
      documents: [
        {
          schemaVersion: 1,
          id: "demo-inter-test",
          label: "Demo Inter Test",
          extends: "classic",
          other: {
            video: {
              atomic: { fontFamily: { primary: "inter" } },
              semantic: {
                text: {
                  stage: {
                    appBody: { family: "$atomic.fontFamily.primary" },
                  },
                },
              },
            },
          },
        },
      ],
      patches: [],
    },
    overrideIds: ["demo"],
  });
  const dependencies = getFontDependenciesFromFixedComposition({
    kind: "demo",
    source,
  });
  const scopes = dependencies.bindings.map(prop("scopePath"));
  const instances = dependencies.assets.map((asset) => {
    return `${asset.fontId}/${asset.instanceId}`;
  });
  assert.ok(scopes.includes("composition:demo:semibold"));
  assert.ok(scopes.includes("composition:demo:bold"));
  assert.ok(instances.includes("inter/600"));
  assert.ok(instances.includes("inter/700"));
});

test("waitForProductFontReadiness awaits Figtree Variable separately", async () => {
  let productLoads = 0;
  const face: FontFaceLike = {
    family: '"Figtree Variable"',
    load: async () => {
      productLoads += 1;
      return face;
    },
  };
  await waitForProductFontReadiness({
    fonts: {
      add: () => {},
      [Symbol.iterator]: () => {
        return [face][Symbol.iterator]();
      },
    },
  });
  assert.equal(productLoads, 1);
});

test("document readiness stays false until every verified face loads into the document", async () => {
  const harness = createFontGateHarness();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ gate });
  try {
    await harness.renderGate();
    const check = { document, assets: CURATED_ASSETS };
    assert.equal(areFontAssetsLoadedInDocument(check), false);
    assert.equal(harness.container.textContent, "Loading local fonts...");
    release();
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready-frame";
    });
    assert.equal(areFontAssetsLoadedInDocument(check), true);
  } finally {
    await harness.cleanup();
  }
});

test("Remotion mode keeps children mounted while delayRender holds frame capture until fonts load", async () => {
  const harness = createFontGateHarness();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ gate });
  try {
    await harness.renderGate({ mode: "remotion" });
    assert.equal(harness.getHandles().length, 1);
    assert.equal(harness.container.textContent, "ready-frame");
    release();
    await harness.settleUntil(() => {
      return harness.getHandles().length === 0;
    });
    assert.equal(harness.getHandles().length, 0);
  } finally {
    await harness.cleanup();
  }
});

test("importing src/fonts exports registry stacks without fetching or registering fonts", async () => {
  const harness = createFontGateHarness();
  try {
    const fonts = await import("../../../fonts");
    assert.equal(fonts.FACE, "Figtree");
    assert.equal(fonts.TYPE, VIDEO_FONT_REGISTRY.figtree.stack);
    assert.equal(fonts.MONO, VIDEO_FONT_REGISTRY.systemMono.stack);
    assert.equal(harness.fetchCount(), 0);
    assert.deepEqual(harness.getHandles(), []);
    assert.deepEqual(Array.from(document.fonts), []);
  } finally {
    await harness.cleanup();
  }
});
