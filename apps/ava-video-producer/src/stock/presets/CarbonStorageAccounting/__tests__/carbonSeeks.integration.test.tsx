import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import { CARBON_INPUTS, carbonStage } from "./carbonStage";

const SVG = "http://www.w3.org/2000/svg";

test("seeking in one mounted player matches a fresh player", async (context) => {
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
  const frames = [0, 40, 54, 63, 77, 81, 91, 99, 106, 112, 150];
  await [
    ...frames,
    ...[...frames].reverse(),
    105.75,
    11.75,
    118.5,
    64.25,
  ].reduce(async (pending, frame) => {
    await pending;
    const fresh = window.document.createElementNS(SVG, "svg");
    const reference = createRoot(fresh);
    const element = carbonStage.makeElement({
      input: CARBON_INPUTS.dense,
      frame,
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
