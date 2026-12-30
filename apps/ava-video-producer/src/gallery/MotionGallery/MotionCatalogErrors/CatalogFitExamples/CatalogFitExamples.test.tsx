import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

const cssHooks = registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return {
        format: "module",
        shortCircuit: true,
        source: "export default {}",
      };
    }
    return nextLoad(url, context);
  },
});

test.after(() => {
  cssHooks.deregister();
});

test("shows all failing examples and opens each exact fixture", async () => {
  const { CatalogFitExamples } = await import("./CatalogFitExamples");
  const issue = {
    item: "motion",
    scopePath: "stock:motion",
    field: "input.nodes.0.label",
    slotId: "title",
    tokenPath: "text.graphic.title",
    fontId: "figtreeStudio",
    instanceId: "500",
    reason: "word-overflow",
    message: "Too wide",
    required: 200,
    available: 100,
    fieldPath: [],
  } satisfies import("../../../../showcase/textFit/filmTextFit.types").FilmTextFitIssue;
  const failedExamples = Array.from({ length: 7 }, (_, index) => {
    return {
      id: `motion:${index}`,
      presetId: "motion",
      fixtureId: `${index}`,
      label: `Motion (${index})`,
      issues: [issue],
    };
  });
  const opened: string[][] = [];
  const props = {
    failures: failedExamples,
    onOpenExample: (preset: string, fixture: string) => {
      opened.push([preset, fixture]);
    },
  };
  const dom = new JSDOM("<div id=root></div>");
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const mount = dom.window.document.getElementById("root")!;
  const root = createRoot(mount);
  try {
    await act(async () => {
      root.render(<CatalogFitExamples {...props} />);
    });
    assert.match(mount.textContent ?? "", /Motion \(6\)/);
    assert.doesNotMatch(mount.textContent ?? "", /input\.nodes/);
    assert.match(
      mount.textContent ?? "",
      /needs 200 px of width, only 100 px available/,
    );
    assert.equal(mount.querySelectorAll("button").length, 7);
    const lastButton = mount.querySelector<HTMLButtonElement>(
      '[aria-label="Open Motion (6)"]',
    );
    assert.ok(lastButton);
    await act(async () => {
      lastButton.click();
    });
    assert.deepEqual(opened, [["motion", "6"]]);
  } finally {
    await act(async () => {
      root.unmount();
    });
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      IS_REACT_ACT_ENVIRONMENT: undefined,
    });
    dom.window.close();
  }
});
