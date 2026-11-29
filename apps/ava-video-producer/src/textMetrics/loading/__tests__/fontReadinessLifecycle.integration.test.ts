import assert from "node:assert/strict";
import test from "node:test";
/**
 * Integration tests for `useDocumentFontReadiness`, `FontReadinessGate`,
 * Remotion `delayRender` handle lifecycle, cold-load play attachment, `Demo`
 * derived `appBody` weights, and separate product font readiness.
 */
import { prop } from "@avandar/utils";
import { act, createElement, createRef, useImperativeHandle } from "react";
import { getFontDependenciesFromFixedComposition } from "../../../showcase/fontDependencies/hostFontDependencyHelpers";
import { postToParentGallery } from "../../../showcase/postToParentGallery";
import { usePlayerPlayListener } from "../../../showcase/usePlayerPlayListener";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { areFontAssetsLoadedInDocument } from "../fontCacheHelpers";
import { waitForProductFontReadiness } from "../waitForProductFontReadiness";
import {
  createFontGateHarness,
  makeTestFontAsset,
} from "./fontReadinessGateTestHarness";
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

function _flushMicrotasks(): Promise<void> {
  return act(async () => {
    await new Promise((done) => {
      setTimeout(done, 10);
    });
  });
}

test("browser font error triggers one fetch and does not retry on re-renders", async () => {
  const harness = createFontGateHarness();
  const asset = makeTestFontAsset();
  harness.setFetchBehavior({ status: 404 });
  try {
    await harness.renderGate({ assets: [asset], requestKey: "err-key" });
    assert.equal(harness.fetchCount(), 1);
    assert.match(harness.container.textContent ?? "", /HTTP 404/);
    await harness.renderGate({ assets: [{ ...asset }], requestKey: "err-key" });
    await harness.renderGate({ assets: [{ ...asset }], requestKey: "err-key" });
    assert.equal(harness.fetchCount(), 1);
  } finally {
    await harness.cleanup();
  }
});

test("parent re-renders while loading do not cancel or restart in-flight fetch", async () => {
  const harness = createFontGateHarness();
  const asset = makeTestFontAsset();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ status: 200, gate });
  try {
    await harness.renderGate({ assets: [asset], requestKey: "live-key" });
    await harness.renderGate({
      assets: [{ ...asset }],
      requestKey: "live-key",
    });
    assert.equal(harness.fetchCount(), 1);
    release();
    await _flushMicrotasks();
    assert.equal(harness.container.textContent, "ready-frame");
  } finally {
    await harness.cleanup();
  }
});

test("Remotion delayRender handle releases on loading-to-cached key switch", async () => {
  const harness = createFontGateHarness();
  const asset = makeTestFontAsset();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ status: 200, gate });
  try {
    await harness.renderGate({
      mode: "remotion",
      assets: [asset],
      requestKey: "unloaded-k1",
    });
    assert.equal(harness.getHandles().length, 1);
    await harness.renderGate({
      mode: "remotion",
      assets: [],
      requestKey: "cached-k2",
    });
    assert.equal(harness.getHandles().length, 0);
    release();
  } finally {
    await harness.cleanup();
  }
});

test("play listener attaches after cold FontReadinessGate load and posts film-playing", async () => {
  const harness = createFontGateHarness();
  const asset = makeTestFontAsset();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ status: 200, gate });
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
    await harness.renderGate({
      assets: [asset],
      requestKey: "cold-film",
      child,
    });
    assert.equal(player.current, null);
    release();
    await _flushMicrotasks();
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

test("document readiness stays false until verified face loads into document", async () => {
  const harness = createFontGateHarness();
  const asset = makeTestFontAsset();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ status: 200, gate });
  try {
    await harness.renderGate({ assets: [asset], requestKey: "pending-key" });
    const check = { document, assets: [asset] };
    assert.equal(areFontAssetsLoadedInDocument(check), false);
    assert.equal(harness.container.textContent, "Loading local fonts...");
    release();
    await _flushMicrotasks();
    assert.equal(areFontAssetsLoadedInDocument(check), true);
    assert.equal(harness.container.textContent, "ready-frame");
  } finally {
    await harness.cleanup();
  }
});

test("Remotion mode keeps children mounted while delayRender holds frame capture until fonts load", async () => {
  const harness = createFontGateHarness();
  const asset = makeTestFontAsset();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ status: 200, gate });
  try {
    await harness.renderGate({
      mode: "remotion",
      assets: [asset],
      requestKey: "remotion-sync-mount",
    });
    assert.equal(harness.getHandles().length, 1);
    assert.equal(harness.container.textContent, "ready-frame");
    release();
    await _flushMicrotasks();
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
