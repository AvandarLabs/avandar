import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import { COORDINATION_STAGE, getCoordinationInput } from "./coordinationStage";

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
  const [dense, occupied] = ["dense", "occupied-target"].map((id) => {
    return getCoordinationInput(id);
  });
  await [
    0, 27, 33, 40.5, 48, 49, 77.25, 104, 105, 106, 115, 150, 115, 106, 105, 104,
    77.25, 49, 48, 40.5, 33, 27, 0, 150, 60, 104.75, 30, 111.5, 48.25,
  ].reduce(async (pending, frame, step) => {
    await pending;
    const fresh = window.document.createElementNS(SVG, "svg");
    const reference = createRoot(fresh);
    // The input changes as well, so no plan of an earlier one may stay.
    const element = COORDINATION_STAGE.makeElement({
      input: step % 5 === 4 ? occupied : dense,
      frame,
    });
    await commitReact(() => {
      player.render(element);
      reference.render(createElement("g", {}, element));
    });
    assert.equal(
      mounted.innerHTML,
      fresh.firstElementChild?.innerHTML,
      `f${frame}`,
    );
    await commitReact(() => {
      reference.unmount();
    });
  }, Promise.resolve());
  await commitReact(() => {
    player.unmount();
  });
});
