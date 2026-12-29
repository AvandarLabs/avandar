import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import { MATERIAL_INPUTS, materialStage } from "./materialStage";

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
  const frames = [0, 14, 24, 31, 34.5, 45, 51, 56, 70, 83, 98, 107, 109, 150];
  await [...frames, ...[...frames].reverse(), 108.75, 20, 36.25, 101].reduce(
    async (pending, frame) => {
      await pending;
      const fresh = window.document.createElementNS(SVG, "svg");
      const reference = createRoot(fresh);
      const element = materialStage.makeElement({
        input: MATERIAL_INPUTS.allRepaired,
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
    },
    Promise.resolve(),
  );
  await commitReact(() => {
    player.unmount();
  });
});
