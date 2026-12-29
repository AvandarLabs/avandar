import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { STORMWATER_INPUTS, stormwaterStage } from "./stormwaterStage";

const SVG = "http://www.w3.org/2000/svg";

test("seeking in one mounted player matches a fresh player", async (context) => {
  const { window } = new JSDOM();
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  const globals = { window, IS_REACT_ACT_ENVIRONMENT: true };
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
  const frames = [
    0, 27, 33, 40, 47, 56, 60, 68, 77, 85, 92, 100, 103, 111, 150,
  ];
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
    const element = stormwaterStage.makeElement({
      input: STORMWATER_INPUTS.default,
      frame,
    });
    await act(() => {
      player.render(element);
      reference.render(element);
    });
    assert.ok(mounted.isEqualNode(fresh), `f${frame}`);
    await act(() => {
      reference.unmount();
    });
  }, Promise.resolve());
  await act(() => {
    player.unmount();
  });
});
