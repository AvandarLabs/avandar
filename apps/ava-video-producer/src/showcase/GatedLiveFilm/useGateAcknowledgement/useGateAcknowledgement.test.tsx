import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import {
  useGateAcknowledgement,
  type GateAcknowledgementOptions,
} from "./useGateAcknowledgement";

function GateHarness(props: GateAcknowledgementOptions) {
  useGateAcknowledgement(props);
  return null;
}

const ERROR_CASES = [
  { label: "fit error", fitOk: false, fontStatus: "ready" },
  { label: "font error", fitOk: true, fontStatus: "error" },
] as const;

ERROR_CASES.forEach(({ label, fitOk, fontStatus }) => {
  test(`reposts a ${label} after a theme change and deduplicates consecutive repeats`, async (context) => {
    const { root, post } = _mountGate(context);
    const options = {
      filmId: "film",
      requestKey: "same-request",
      filmFontSignature: "same-faces",
      fitOk,
      fontStatus,
      shouldPostToParent: true,
    };
    const renderTheme = (themeHash: string) => {
      return act(() => {
        root.render(
          <GateHarness {...options} themeHash={themeHash} fitIssues={[]} />,
        );
      });
    };
    await renderTheme("first-theme");
    assert.equal(post.mock.callCount(), 1);
    await renderTheme("first-theme");
    assert.equal(post.mock.callCount(), 1, "unchanged key");
    await renderTheme("second-theme");
    assert.equal(post.mock.callCount(), 2, "changed theme hash");
    await renderTheme("second-theme");
    assert.equal(post.mock.callCount(), 2, "unchanged key");
    await renderTheme("first-theme");
    assert.equal(post.mock.callCount(), 3, "returned to the first theme");
  });
});

function _mountGate(context: TestContext) {
  const dom = new JSDOM("<div id='root'></div>", {
    url: "https://gallery.example",
  });
  const globals = {
    window: dom.window,
    location: dom.window.location,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previousGlobals = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  const root = createRoot(dom.window.document.getElementById("root")!);
  context.after(async () => {
    await act(() => {
      root.unmount();
    });
    Object.keys(globals).forEach((key) => {
      const descriptor = previousGlobals[key];
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    });
    dom.window.close();
  });
  const post = context.mock.method(dom.window, "postMessage", () => {});
  return { root, post };
}
