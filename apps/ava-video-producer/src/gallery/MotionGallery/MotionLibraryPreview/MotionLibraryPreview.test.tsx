import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { ContentDraftModule } from "../ContentControls/ContentDraftModule/ContentDraftModule";
import { findMotionPreset } from "../findMotionPreset";
import type { Props as PreviewProps } from "../PreviewDialog/PreviewDialogContent/PreviewDialogContent";
import type { MotionGalleryState } from "../useMotionGalleryState/useMotionGalleryState.types";

registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier === "../PreviewDialog/PreviewDialog" &&
      context.parentURL?.includes("MotionLibraryPreview.tsx")
    ) {
      return {
        url: "data:text/javascript,export%20function%20PreviewDialog(props)%20%7BglobalThis.__previewProps%3Dprops%3Breturn%20null%7D",
        shortCircuit: true,
      };
    }
    return next(specifier, context);
  },
});
test("opening an example selects its preset and loads its fixture input", async () => {
  const dom = new JSDOM("<div id=root></div>");
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { MotionLibraryPreview } = await import("./MotionLibraryPreview");
  const initial = findMotionPreset("network-graph")!;
  const target = findMotionPreset("decision-fork")!;
  const fixture = stockContracts["decision-fork"].fixtures[0];
  let selected = initial;
  const state = {
    selected,
    saved: [],
    playing: false,
    contentState: ContentDraftModule.fromPreset(initial.id),
    onOpen: (preset: typeof initial) => {
      selected = preset;
    },
    onClose: () => {},
    onSave: () => {},
    onCopy: async () => {},
    updateContent: () => {},
    notice: "",
  } as unknown as MotionGalleryState;
  const root = createRoot(document.getElementById("root")!);
  const render = () => {
    return root.render(
      <MotionLibraryPreview
        state={{ ...state, selected }}
        accent="#000"
        background="#fff"
        selectedColors={undefined}
      />,
    );
  };
  await act(async () => {
    render();
  });
  const getProps = () => {
    return (globalThis as typeof globalThis & { __previewProps: PreviewProps })
      .__previewProps;
  };
  await act(async () => {
    getProps().onOpenExample!(target.id, fixture.id);
  });
  await act(async () => {
    render();
  });
  assert.equal(getProps().preset.id, target.id);
  assert.deepEqual(getProps().contentState.resolvedInput, fixture.input);
  await act(async () => {
    root.unmount();
  });
  dom.window.close();
});
