import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { useActiveThemeId } from "./useActiveThemeId";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";

[false, true].forEach((manual) => {
  const title =
    "Atlas choices adopt a late custom URL unless manually selected";
  test(`${title}: ${manual}`, async (context) => {
    const { dom, root } = _createTestRoot(context);
    let current = "";
    let select = (_id: string) => {};
    function Harness({ library }: { library: VideoThemeLibrary }) {
      [current, select] = useActiveThemeId({
        library,
        storage: dom.window.localStorage,
      });
      return null;
    }
    await act(() => {
      root.render(<Harness library={BUILT_IN_VIDEO_THEMES} />);
    });
    assert.equal(current, "avandar-daylight");
    if (manual) {
      await act(() => {
        select("folio");
      });
    }
    const library = new Map(BUILT_IN_VIDEO_THEMES);
    library.set("warm", {
      ...BUILT_IN_VIDEO_THEMES.get("classic")!,
      id: "warm",
      label: "Warm",
    });
    await act(() => {
      root.render(<Harness library={library} />);
    });
    assert.equal(current, manual ? "folio" : "warm");
    assert.equal(
      dom.window.location.search,
      manual ? "?theme=folio" : "?theme=warm",
    );
  });
});

function _installTestGlobals(window: JSDOM["window"]): () => void {
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  const testGlobals = {
    window,
    document: window.document,
    location: window.location,
    history: window.history,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  Object.assign(globalThis, testGlobals);
  return () => {
    Object.keys(testGlobals).forEach((key) => {
      const descriptor = previous[key];
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    });
  };
}

function _createTestRoot(context: TestContext) {
  const dom = new JSDOM("<div id='root'></div>", {
    url: "https://gallery.example/?theme=warm",
  });
  const restoreGlobals = _installTestGlobals(dom.window);
  const root = createRoot(dom.window.document.getElementById("root")!);
  context.after(async () => {
    await act(() => {
      root.unmount();
    });
    restoreGlobals();
    dom.window.close();
  });
  return { dom, root };
}
