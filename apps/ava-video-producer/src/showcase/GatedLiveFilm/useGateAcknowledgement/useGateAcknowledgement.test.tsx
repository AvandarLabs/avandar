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

test("posts the ready acknowledgement echoing the request key when fit passes and fonts are ready", async (context) => {
  const { root, post } = _mountGate(context);
  await act(() => {
    root.render(
      <GateHarness
        filmId="helper-film"
        themeHash="hash-1"
        requestKey="request-1"
        fitOk
        fitIssues={[]}
        fontStatus="ready"
        shouldPostToParent
      />,
    );
  });
  assert.equal(post.mock.callCount(), 1);
  assert.deepEqual(post.mock.calls[0].arguments[0], {
    type: "film-theme",
    id: "helper-film",
    hash: "hash-1",
    requestKey: "request-1",
    fitOk: true,
    fontsReady: true,
  });
});

test("posts font-load-failed echoing the request key when fonts fail", async (context) => {
  const { root, post } = _mountGate(context);
  await act(() => {
    root.render(
      <GateHarness
        filmId="helper-film"
        themeHash="hash-1"
        requestKey="request-1"
        fitOk
        fitIssues={[]}
        fontStatus="error"
        shouldPostToParent
      />,
    );
  });
  const message = post.mock.calls[0].arguments[0] as Record<string, unknown>;
  assert.equal(message.type, "film-theme-error");
  assert.equal(message.requestKey, "request-1");
  assert.deepEqual(message.issues, [{ path: "", message: "font-load-failed" }]);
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
