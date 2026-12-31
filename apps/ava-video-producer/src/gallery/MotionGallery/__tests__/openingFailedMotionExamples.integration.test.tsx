import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { useMotionGalleryState } from "../useMotionGalleryState/useMotionGalleryState";
import type { Props as PreviewProps } from "../PreviewDialog/PreviewDialogContent/PreviewDialogContent";

/**
 * A stand-in for the browser `EventSource`. It is a function rather than an
 * arrow so that `new EventSource(url)` still constructs an object with close().
 */
function FakeEventSource() {
  return {
    close: () => {},
  };
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier === "../PreviewDialog/PreviewDialog" &&
      context.parentURL?.includes("MotionLibraryPreview.tsx")
    ) {
      return {
        url: "data:text/javascript,export%20function%20PreviewDialog(props)%20%7BglobalThis.__previewProps%3Dprops%3Breturn%20null%7D",
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});
test("opening an example selects its preset and loads its fixture input", async () => {
  const dom = new JSDOM("<div id=root></div>", {
    url: "http://localhost/motion.html",
  });
  Object.assign(dom.window, {
    matchMedia: () => {
      return {
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      };
    },
  });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    localStorage: dom.window.localStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
    EventSource: FakeEventSource,
  });
  const { MotionLibraryPreview } =
    await import("../MotionLibraryPreview/MotionLibraryPreview");
  const targetId = "decision-fork";
  const fixture = stockContracts[targetId].fixtures.find(
    propEq("id", "minimum"),
  );
  assert.ok(fixture);
  assert.notDeepEqual(fixture.input, stockContracts[targetId].defaultInput);
  let openExample: ReturnType<typeof useMotionGalleryState>["onOpenExample"];
  function Harness() {
    const state = useMotionGalleryState();
    openExample = state.onOpenExample;
    return (
      <MotionLibraryPreview
        state={state}
        accent="#000"
        background="#fff"
        selectedColors={undefined}
      />
    );
  }
  const root = createRoot(document.getElementById("root")!);
  try {
    await act(async () => {
      root.render(<Harness />);
    });
    await act(async () => {
      openExample(targetId, fixture.id);
    });
    const props = (
      globalThis as typeof globalThis & { __previewProps: PreviewProps }
    ).__previewProps;
    assert.equal(props.preset.id, targetId);
    assert.deepEqual(props.contentState.resolvedInput, fixture.input);
    assert.equal(window.location.hash, `#${targetId}`);
    await act(async () => {
      await new Promise<void>((resolve) => {
        window.addEventListener(
          "popstate",
          () => {
            resolve();
          },
          { once: true },
        );
        window.history.back();
      });
    });
    assert.equal(window.location.hash, "");
    await act(async () => {
      await new Promise<void>((resolve) => {
        window.addEventListener(
          "popstate",
          () => {
            resolve();
          },
          { once: true },
        );
        window.history.forward();
      });
    });
    const restored = (
      globalThis as typeof globalThis & { __previewProps: PreviewProps }
    ).__previewProps;
    assert.equal(restored.preset.id, targetId);
    assert.deepEqual(restored.contentState.resolvedInput, fixture.input);
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.window.close();
  }
});
