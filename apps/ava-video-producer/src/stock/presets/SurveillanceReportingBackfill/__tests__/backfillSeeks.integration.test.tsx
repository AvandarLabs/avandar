import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import { BACKFILL_INPUTS } from "./backfillInputs";
import { backfillStage } from "./backfillStage";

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
  // The frames stand on both sides of the accent, of landings, of the last
  // report that leaves the tray, and of the revised total.
  const frames = [0, 39, 50, 62, 70, 78, 85, 91, 97, 104, 109, 150];
  assert.equal(
    new Set(
      frames.map((frame) => {
        return backfillStage.draw({ frame });
      }),
    ).size,
    // Nothing changes from f0 to f39, or from f109 to f150.
    frames.length - 2,
  );
  await [BACKFILL_INPUTS.default, BACKFILL_INPUTS.oneColumn].reduce(
    async (done, input) => {
      await done;
      const mounted = window.document.createElementNS(SVG, "svg");
      const player = createRoot(mounted);
      await [
        ...frames,
        ...[...frames].reverse(),
        77.75,
        11.75,
        103.5,
        66.25,
      ].reduce(async (pending, frame) => {
        await pending;
        const fresh = window.document.createElementNS(SVG, "svg");
        const reference = createRoot(fresh);
        const element = backfillStage.makeElement({ input, frame });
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
    },
    Promise.resolve(),
  );
});
