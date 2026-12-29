import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import { RetailShelfReplenishment } from "../RetailShelfReplenishment";
import { DENSE_INPUT } from "../RetailShelfReplenishment.fixtures";
import { inputSchema } from "../RetailShelfReplenishment.schema";

const SVG = "http://www.w3.org/2000/svg";

test("seeking in one mounted player matches a fresh player at each cue", async (context) => {
  const { window } = new JSDOM();
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  const globals = { window };
  Object.assign(globalThis, globals);
  context.after(() => {
    Object.keys(globals).forEach((key) => {
      if (previous[key]) {
        Object.defineProperty(globalThis, key, previous[key]);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    });
    window.close();
  });
  const mounted = window.document.createElementNS(SVG, "svg");
  const player = createRoot(mounted);
  const input = inputSchema.parse(DENSE_INPUT);
  await [
    0, 24, 34, 53, 54.5, 56, 81, 88, 92, 94.25, 116, 150, 116, 94.25, 92, 88,
    81, 56, 54.5, 53, 34, 24, 0, 150, 11.75, 57.5, 15.75, 110, 40,
  ].reduce(async (pending, frame) => {
    await pending;
    const fresh = window.document.createElementNS(SVG, "svg");
    const reference = createRoot(fresh);
    const element = createElement(RetailShelfReplenishment, {
      input,
      frame,
      accent: "#51a7ff",
      id: "stage",
    });
    await commitReact(() => {
      player.render(element);
      reference.render(element);
    });
    assert.ok(mounted.isEqualNode(fresh), `f${frame}`);
    await commitReact(() => {
      reference.unmount();
    });
  }, Promise.resolve());
  await commitReact(() => {
    player.unmount();
  });
});
