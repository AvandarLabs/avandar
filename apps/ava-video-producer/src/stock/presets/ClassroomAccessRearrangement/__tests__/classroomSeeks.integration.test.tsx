import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import { CLASSROOM_INPUTS, classroomStage } from "./classroomStage";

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
  const forward = [
    0, 14, 33, 40.5, 53, 58, 65, 69.75, 70, 76, 82, 96.25, 119, 150,
  ];
  const mixed = [101.75, 20, 70, 61.25, 110];
  await [...forward, ...[...forward].reverse(), ...mixed].reduce(
    async (pending, frame) => {
      await pending;
      const fresh = window.document.createElementNS(SVG, "svg");
      const reference = createRoot(fresh);
      const element = classroomStage.makeElement({
        input: CLASSROOM_INPUTS.wheeledFirstHorseshoe,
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
